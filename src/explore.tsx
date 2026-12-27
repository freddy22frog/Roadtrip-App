import { useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useMemo, useState, useSyncExternalStore } from 'react';
import { type Along, alongRoute, makeMatcher, sections, searchLine, type Span, uncovered } from './domain/corridor';
import { type AreaPrice, type Grade } from './domain/fuelAreas';
import { distanceMi, interpolate } from './domain/geo';
import { type FoundPlace, mergePlaces, placeName } from './domain/places';
import { nightStop, OVERNIGHT_MIN } from './domain/overnight';
import type { DriveTime } from './domain/setup';
import { newId } from './domain/trips';
import { regionAt, townNear, townsAlong } from './domain/towns';
import { STATE_NAMES, stateCode } from './domain/states';
import { mileAt, timeAt, zoneAt } from './domain/timeline';
import type { LngLat, Place, Stop } from './domain/types';
import { addArea, type Area, loadAreas, loadPlaces, loadTown, saveTown, type Town, townId } from './services/areas';
import { eiaPrices } from './services/fuel';
import { ServiceError } from './services/http';
import { getKey } from './services/keys';
import { whereAmI, type Where } from './services/location';
import { roadQuery, search, type SearchKind, stayQuery } from './services/overpass';
import { load, save } from './services/store';
import type { Option, Trip } from './trip';

const nowSec = () => Math.floor(Date.now() / 1000);
const DAY = 86400;
/** Searches older than this are repeated when there's signal */
const FRESH = 60 * DAY;
const SECTION_MI = 75;

export type Choices = {
  stars: string[]; members: string[]; truckStops: boolean; onlyStars: boolean;
  /** null follows the vehicle */
  large: boolean | null; grade: Grade | null; adults: number; children: number;
  /** Longest drive between breaks with kids aboard, in minutes. null when they aren't. */
  kids: number | null;
  /** Rewards programs, and whether their stations and members-only ones are listed first */
  rewards: string[]; preferMembers: boolean;
  /** 0 is no limit */
  maxDriveHours: number; driveTime: DriveTime;
};
const DEFAULTS: Choices = { stars: [], members: [], truckStops: false, onlyStars: false, large: null, grade: null, adults: 2, children: 0, kids: null, rewards: [], preferMembers: false, maxDriveHours: 0, driveTime: 'any' };

let chosen = DEFAULTS;
let edits: Partial<Choices> = {};
let reading: Promise<void> | null = null;
const watchers = new Set<() => void>();
const show = (next: Choices) => { chosen = next; watchers.forEach((f) => f()); };
/** Anything changed before the saved choices arrive is kept on top of them */
const read = () => (reading ??= load<Partial<Choices>>('explore').catch(() => null).then((c) => { if (c) show({ ...DEFAULTS, ...c, ...edits }); }));
const watch = (f: () => void) => { watchers.add(f); void read(); return () => { watchers.delete(f); }; };
const choose = (c: Partial<Choices>) => {
  edits = { ...edits, ...c };
  show({ ...chosen, ...c });
  void read().then(() => save('explore', chosen)).catch(() => {});
};
/** Shared, so a change in Settings shows in Explore right away */
export const useChoices = () => [useSyncExternalStore(watch, () => chosen, () => chosen), choose] as const;

/** The trip on screen. While a new stop is being routed, the last route stays up so the list doesn't vanish. */
export function useShownOption(trip: Trip): Option | null {
  const { from, to } = trip.plan;
  const id = from && to ? [from.lat, from.lng, to.lat, to.lng].join() : '';
  const option = trip.options[trip.index] ?? null;
  const [last, setLast] = useState<{ id: string; option: Option } | null>(null);
  if (option && last?.option !== option) setLast({ id, option });
  return option ?? (last?.id === id && (trip.loading || trip.error) ? last.option : null);
}

type Loaded = { area: Area; places: FoundPlace[] };
const NONE: FoundPlace[] = [];

/** Everything found along the route so far, and what's still to search. Searches only while `on`. */
export function useRoadPlaces(option: Option | null, kind: SearchKind, from: number, on: boolean, exits: FoundPlace[] = NONE) {
  const route = option?.route ?? null;
  const [areas, setAreas] = useState<Area[] | null>(null);
  const [loaded, setLoaded] = useState<Loaded[]>([]);
  const [problem, setProblem] = useState<{ route: string; error: unknown } | null>(null);
  const [searching, setSearching] = useState<Span | null>(null);
  const [size, setSize] = useState(SECTION_MI);
  const match = useMemo(() => (route ? makeMatcher(route) : null), [route]);

  useEffect(() => { void loadAreas().then(setAreas); }, []);

  // Bring in saved searches that touch this route
  useEffect(() => {
    if (!areas || !match) return;
    let live = true;
    void (async () => {
      const want = areas.filter((a) => a.kind === kind && !loaded.some((l) => l.area.id === a.id) && a.line.some((p, i) => i % 5 === 0 && match(p, 0.75).length));
      if (!want.length) return;
      const got = await Promise.all(want.map(async (area) => ({ area, places: await loadPlaces(area.id) })));
      const good = got.filter((g): g is Loaded => !!g.places);
      if (!live) return;
      if (good.length) setLoaded((l) => [...l, ...good.filter((g) => !l.some((x) => x.area.id === g.area.id))]);
      const lost = got.filter((g) => !g.places).map((g) => g.area.id);
      if (lost.length) setAreas((a) => a && a.filter((x) => !lost.includes(x.id)));
    })();
    return () => { live = false; };
  }, [areas, match, loaded, kind]);

  const [checked] = useState(nowSec);
  const missing = useMemo(() => {
    if (!route || !areas) return [];
    const lines = loaded.filter((l) => l.area.kind === kind).map((l) => l.area.line);
    return uncovered(route, lines);
  }, [route, areas, loaded, kind]);
  // Old searches still show, but are repeated when possible
  const stale = useMemo(() => {
    if (!route || !areas) return [];
    return uncovered(route, loaded.filter((l) => l.area.kind === kind && checked - l.area.at < FRESH).map((l) => l.area.line));
  }, [route, areas, loaded, kind, checked]);

  const all = useMemo(() => (route && match ? alongRoute(route, match, [...loaded.flatMap((l) => l.places), ...exits]) : []), [route, match, loaded, exits]);
  // Only the road search finds exits, so the other lists borrow them from it
  const ownExits = useMemo(() => loaded.flatMap((l) => l.places).filter((p) => p.kind === 'exit'), [loaded]);

  // Saved searches must be read before asking the server for the same road
  const pending = !!areas && !!match && areas.some((a) => a.kind === kind && !loaded.some((l) => l.area.id === a.id) && a.line.some((p, i) => i % 5 === 0 && match(p, 0.75).length));
  const next = useMemo(() => {
    const todo = sections(stale, size);
    return todo.find(([, b]) => b > from) ?? todo[0] ?? null;
  }, [stale, size, from]);
  const failed = problem && problem.route === `${route?.id}/${route?.miles}` ? problem.error : null;
  const [a, b] = next ?? [0, 0];
  useEffect(() => {
    if (!on || !route || !areas || pending || !(b > a) || failed) return;
    const ctl = new AbortController();
    void (async () => {
      setSearching([a, b]);
      try {
        const line = searchLine(route, [a, b]);
        const places = await search(roadQuery(kind, line), ctl.signal);
        if (ctl.signal.aborted) return;
        const area: Area = { id: newId(), kind, line, at: nowSec(), used: nowSec() };
        // A full phone shouldn't hide what was just found
        const list = await addArea(areas, area, places).catch(() => [...areas, area]);
        if (ctl.signal.aborted) return;
        setLoaded((l) => [...l, { area, places }]);
        setAreas(list);
      } catch (error) {
        if (ctl.signal.aborted) return;
        if (error instanceof ServiceError && error.kind === 'timeout' && b - a > 20) setSize(Math.max(15, (b - a) / 2));
        else setProblem({ route: `${route.id}/${route.miles}`, error });
      } finally {
        if (!ctl.signal.aborted) setSearching(null);
      }
    })();
    return () => { ctl.abort(); setSearching(null); };
  }, [on, route, areas, pending, a, b, failed, kind]);

  return { all, exits: ownExits, missing, searching, ready: !!areas && !pending, error: failed, match, retry: useCallback(() => setProblem(null), []) };
}

export type Position = {
  mi: number;
  how: 'start' | 'estimate' | 'gps';
  /** Miles from the route, when GPS puts you well away from it */
  away: number | null;
  problem: Extract<Where, { problem: unknown }>['problem'] | null;
};

/** Where you are on the route: GPS once you've asked for it, otherwise from the departure time. */
export function usePosition(option: Option | null) {
  const [gps, setGps] = useState<{ at: LngLat; time: number } | null>(null);
  const [problem, setProblem] = useState<Position['problem']>(null);
  const [busy, setBusy] = useState(false);
  const [now, setNow] = useState(nowSec);
  useEffect(() => {
    const t = setInterval(() => setNow(nowSec()), 60000);
    return () => clearInterval(t);
  }, []);
  const route = option?.route;
  const near = useMemo(() => {
    if (!route || !gps) return null;
    let best = { mi: 0, off: Infinity };
    route.coords.forEach((c, i) => {
      const off = distanceMi(c, gps.at);
      if (off < best.off) best = { mi: route.mi[i], off };
    });
    // Between two far-apart points on a straight road, the matcher is more exact
    return makeMatcher(route)(gps.at, 5).reduce((a, h) => (h.off < a.off ? h : a), best);
  }, [route, gps]);

  const position = useMemo((): Position => {
    const base = { away: null, problem };
    if (!option) return { ...base, mi: 0, how: 'start' };
    if (near && near.off <= 5) return { ...base, mi: near.mi, how: 'gps' };
    const { timeline } = option;
    const away = near ? near.off : null;
    if (now <= timeline.depart || now >= timeline.arrive) return { ...base, away, mi: 0, how: 'start' };
    return { ...base, away, mi: mileAt(timeline, now), how: 'estimate' };
  }, [option, near, now, problem]);

  /** Arrival times follow where you really are once the trip is under way */
  const timeline = useMemo(() => {
    if (!option) return null;
    if (position.how !== 'gps' || !gps || gps.time < option.timeline.depart - 7200) return option.timeline;
    const late = gps.time - timeAt(option.timeline, position.mi);
    return Math.abs(late) < 300 ? option.timeline : option.leaving(option.timeline.depart + late);
  }, [option, position, gps]);

  const locate = useCallback(async () => {
    setBusy(true);
    const w = await whereAmI();
    if ('at' in w) { setGps({ at: w.at, time: nowSec() }); setProblem(null); } else { setGps(null); setProblem(w.problem); }
    setNow(nowSec());
    setBusy(false);
  }, []);
  return { position, timeline, locate, busy, now };
}

export type StayTown = { id: string; name: string; region: string; at: LngLat; mi: number; overnight: boolean };

/** Towns you could sleep in: overnight stops, larger towns on the way, then the destination. */
export function useTowns(trip: Trip, option: Option | null, match: ReturnType<typeof makeMatcher> | null) {
  const { stops, to } = trip.plan;
  const [{ maxDriveHours }] = useChoices();
  return useMemo(() => {
    if (!option || !match || !to) return { towns: [] as StayTown[], first: null as StayTown | null };
    const { route, timeline } = option;
    const known = townsAlong(match, route.miles).map((t): StayTown => ({ id: townId(t.at), name: t.name, region: t.region, at: t.at, mi: t.mi, overnight: false }));
    const make = (p: Place, mi: number, overnight: boolean): StayTown => {
      const spot: LngLat = [p.lng, p.lat];
      // A hotel stop is listed under its town, so the search covers the whole town and isn't repeated
      const near = known.map((t) => ({ t, d: distanceMi(t.at, spot) })).sort((a, b) => a.d - b.d)[0];
      if (near && near.d < 8) return { ...near.t, mi, overnight };
      return { id: townId(spot), name: p.city ?? (p.name.includes(',') || p.detail ? townNear(spot, 15) ?? p.name : p.name), region: stateCode(p.region) ?? regionAt(spot) ?? p.region, at: spot, mi, overnight };
    };
    // A detour's points are only there to steer the route
    const own = stops.flatMap((s, i) => (s.detour ? [] : [make(s.place, route.stopMi[i] ?? 0, s.minutes >= OVERNIGHT_MIN)]));
    const end = make(to, route.miles, false);
    const others = known.filter((t) => ![...own, end].some((o) => o.name === t.name || Math.abs(o.mi - t.mi) < 5));
    const towns = [...own.filter((o, i) => own.findIndex((x) => x.name === o.name) === i), ...others].sort((a, b) => a.mi - b.mi).concat(own.some((o) => o.name === end.name) ? [] : [end]);
    // With a daily limit set, the search starts where that first day ends
    const night = nightStop(timeline, route.stopMi, stops, maxDriveHours);
    const long = maxDriveHours ? !!night : timeline.arrive - timeline.depart > 10 * 3600;
    const target = night?.at ?? timeline.depart + 8 * 3600;
    const first = towns.find((t) => t.overnight)
      ?? (long ? towns.reduce((x, y) => (Math.abs(timeAt(timeline, y.mi) - target) < Math.abs(timeAt(timeline, x.mi) - target) ? y : x)) : end);
    return { towns, first };
  }, [option, match, stops, to, maxDriveHours]);
}

export type Hotel = { place: FoundPlace; mi: number; off: number };
export function useHotels(town: StayTown | null, match: ReturnType<typeof makeMatcher> | null, on: boolean) {
  const [found, setFound] = useState<Record<string, Town>>({});
  const [problem, setProblem] = useState<{ id: string; error: unknown } | null>(null);
  const id = town?.id ?? null;
  const have = id ? found[id] : undefined;
  const error = problem?.id === id ? problem?.error : null;
  const lng = town?.at[0] ?? 0;
  const lat = town?.at[1] ?? 0;
  useEffect(() => {
    if (!on || !id || have || error) return;
    const ctl = new AbortController();
    void (async () => {
      const saved = await loadTown(id);
      if (ctl.signal.aborted) return;
      if (saved && nowSec() - saved.at < FRESH) return setFound((f) => ({ ...f, [id]: saved }));
      try {
        const places = (await search(stayQuery([lng, lat]), ctl.signal)).filter((p) => p.kind === 'stay');
        if (ctl.signal.aborted) return;
        const next = { id, at: nowSec(), places };
        setFound((f) => ({ ...f, [id]: next }));
        saveTown(next).catch(() => {});
      } catch (e) {
        if (ctl.signal.aborted) return;
        if (saved) setFound((f) => ({ ...f, [id]: saved }));
        else setProblem({ id, error: e });
      }
    })();
    return () => ctl.abort();
  }, [on, id, have, error, lng, lat]);
  const mi = town?.mi ?? 0;
  const hotels = useMemo((): Hotel[] => mergePlaces(have?.places ?? []).flatMap((place) => {
    const hits = match?.(place.at, 8) ?? [];
    const hit = hits.reduce<(typeof hits)[number] | null>((a, h) => (!a || Math.abs(h.mi - mi) < Math.abs(a.mi - mi) ? h : a), null);
    return hit ? [{ place, ...hit }] : [];
  }).sort((a, b) => a.off - b.off), [have, match, mi]);
  return { hotels, loading: !!id && !have && !error, error, retry: () => setProblem(null) };
}

export type Prices = { state: 'loading' | 'nokey' | 'error' | 'ok'; rows: AreaPrice[] };
export function useAreaPrices(on: boolean): Prices {
  const [prices, setPrices] = useState<Prices>({ state: 'loading', rows: [] });
  // A key may have just been added in Settings
  useFocusEffect(useCallback(() => {
    if (!on) return;
    let live = true;
    const show = (p: Prices) => { if (live) setPrices(p); };
    void (async () => {
      const [key, saved] = await Promise.all([getKey('eia'), load<{ at: number; rows: AreaPrice[] }>('eia')]);
      if (saved) show({ state: 'ok', rows: saved.rows });
      if (!key) return saved ? undefined : show({ state: 'nokey', rows: [] });
      if (saved && nowSec() - saved.at < DAY / 2) return;
      try {
        const rows = await eiaPrices(key);
        show({ state: 'ok', rows });
        if (rows.length) await save('eia', { at: nowSec(), rows });
      } catch {
        if (!saved) show({ state: 'error', rows: [] });
      }
    })();
    return () => { live = false; };
  }, [on]));
  return prices;
}

export const samePoint = (p: Place, at: LngLat) => distanceMi([p.lng, p.lat], at) < 0.05;

/** Turns a found place into a stop, put where the route passes it. */
export function withStop(option: Option, stops: Stop[], place: FoundPlace, mi: number, minutes: number): Stop[] {
  const region = regionAt(place.at);
  const town = townNear(place.at, 15);
  const add: Stop = {
    id: newId(), minutes,
    place: {
      name: town ? `${placeName(place)}, ${town}` : placeName(place), region: (region && STATE_NAMES[region]?.name) ?? '',
      lng: place.at[0], lat: place.at[1], timeZone: zoneAt(option.timeline, mi),
    },
  };
  const i = option.route.stopMi.filter((m) => m <= mi).length;
  return [...stops.slice(0, i), add, ...stops.slice(i)];
}

/** Driving seconds between two miles, with forecast slowdowns and without waiting at stops */
export function driveSec(option: Option, from: number, to: number): number {
  const { route, timeline } = option;
  const base = interpolate(route.mi, route.sec, to) - interpolate(route.mi, route.sec, from);
  const moving = timeline.arrive - timeline.depart - timeline.stopSec;
  return route.seconds > 0 ? base * (moving / route.seconds) : base;
}

/** True when a place is farther than the fuel on board, counting fill-ups already planned. 20 miles are kept in reserve. */
export function pastRange(mi: number, from: number, left: number, fullRange: number, fillUps: number[]): boolean {
  let limit = from + left * fullRange - 20;
  for (const f of fillUps) if (f > from && f < mi && f <= limit) limit = f + fullRange - 20;
  return mi > limit;
}
export type { Along };
