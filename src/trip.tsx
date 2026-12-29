import { createContext, type ReactNode, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { addShared, addVehicle, arrival, makeShare, restoreBackup, type TripFile, type TripForecast, tripSeconds } from './domain/share';
import { freshDepart, mergeTrips, newId, samePlan, type SavedTrip, type TripPlan } from './domain/trips';
import { nextHalfHour } from './domain/time';
import { buildTimeline, planPieces, toSegments } from './domain/timeline';
import type { OfficialAlert, Place, Stop } from './domain/types';
import { DEFAULT_VEHICLE, type Vehicle } from './domain/vehicle';
import { clearAlerts, getAlerts } from './services/alerts';
import { getKey } from './services/keys';
import { daysNeeded, fetchPlan, fetchWeather, type PlannedRoute } from './services/plan';
import { load, remove, save } from './services/store';
import { googleDelay, googlePosition } from './services/google';
import { forgetPlan, planExpired } from './domain/googlePlaces';
import { getTraffic } from './services/traffic';

const nowSec = () => Math.floor(Date.now() / 1000);
const WEEK = 7 * 86400;
const STALE = 30 * 60;

type Loaded = { key: string; routes: PlannedRoute[]; days: number; fetchedAt: number };
type AlertSet = { key: string; at: number; byRoute: (OfficialAlert[] | null)[][] };
type Snapshot = { loaded: Loaded; alerts: AlertSet | null };
export type TrafficState =
  | { state: 'off' } | { state: 'left' } | { state: 'loading' } | { state: 'error'; error: unknown } | { state: 'ok'; delaySec: number };
export type AlertState = { state: 'loading' | 'ok' | 'error' | 'early'; at: number | null };

const placesKey = (list: (Place | null)[]) => list.map((p) => (p ? `${p.lat},${p.lng}` : '-')).join(';');
const stopSeconds = (stops: Stop[]) => stops.reduce((a, s) => a + s.minutes * 60, 0);
const quiet = (p: Promise<unknown>) => { p.catch(() => {}); };

type Draft = Omit<TripPlan, 'from' | 'to'> & { from: Place | null; to: Place | null };
const complete = (d: Draft): d is TripPlan => !!d.from && !!d.to;

function useTripState() {
  const [ready, setReady] = useState(false);
  const [plan, setPlan] = useState<Draft>(() => ({ from: null, to: null, stops: [], depart: nextHalfHour(nowSec()), routeIndex: 0, vehicleId: DEFAULT_VEHICLE.id }));
  const [openId, setOpenId] = useState<string | null>(null);
  const [trips, setTrips] = useState<SavedTrip[]>([]);
  const [vehicles, setVehicles] = useState<Vehicle[]>([DEFAULT_VEHICLE]);
  const [loaded, setLoaded] = useState<Loaded | null>(null);
  const [alerts, setAlerts] = useState<AlertSet | null>(null);
  const [alertsFailed, setAlertsFailed] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<unknown>(null);
  const [saveFailed, setSaveFailed] = useState(false);
  const [traffic, setTraffic] = useState<{ key: string; value: TrafficState } | null>(null);
  const [trafficCheck, setTrafficCheck] = useState(0);
  const job = useRef<AbortController | null>(null);

  const start = useCallback(async (work: (signal: AbortSignal) => Promise<Loaded>) => {
    job.current?.abort();
    const ctl = new AbortController();
    job.current = ctl;
    setLoading(true);
    setError(null);
    try {
      const next = await work(ctl.signal);
      if (!ctl.signal.aborted) setLoaded(next);
    } catch (e) {
      if (!ctl.signal.aborted) setError(e);
    } finally {
      if (job.current === ctl) setLoading(false);
    }
  }, []);
  useEffect(() => () => job.current?.abort(), []);

  const longest = (r: PlannedRoute[]) => Math.max(...r.map((x) => x.route.seconds));

  const fetchAll = useCallback((p: TripPlan) => {
    setLoaded(null);
    return start(async (signal) => {
      const now = nowSec();
      const places = [p.from, ...p.stops.map((s) => s.place), p.to];
      const routes = await fetchPlan(places, p.depart, stopSeconds(p.stops), now, signal);
      return { key: placesKey(places), routes, days: daysNeeded(now, p.depart, longest(routes), stopSeconds(p.stops)), fetchedAt: now };
    });
  }, [start]);

  /** Keeps the last forecast when a refresh fails, so a trip still opens without signal. */
  const refresh = useCallback((l: Loaded, p: TripPlan) => start(async (signal) => {
    const now = nowSec();
    const fresh = await fetchWeather(l.routes.map((r) => r.route), p.depart, stopSeconds(p.stops), now, signal);
    const failed = fresh.some((r) => r.weatherError);
    return {
      ...l,
      routes: fresh.map((r, i) => (r.weatherError ? { ...r, forecasts: l.routes[i].forecasts } : r)),
      days: failed ? l.days : daysNeeded(now, p.depart, longest(l.routes), stopSeconds(p.stops)),
      fetchedAt: failed ? l.fetchedAt : now,
    };
  }), [start]);

  /** Applies a change and fetches only what that change needs. */
  const apply = useCallback((next: Draft, have: Loaded | null) => {
    setPlan(next);
    // A position Google gave too long ago can't be routed with until it's looked up again
    if (!complete(next) || planExpired(next, nowSec())) {
      job.current?.abort();
      setLoading(false);
      setLoaded(null);
      setError(null);
      return;
    }
    const key = placesKey([next.from, ...next.stops.map((s) => s.place), next.to]);
    if (!have || have.key !== key) quiet(fetchAll(next));
    else if (nowSec() - have.fetchedAt > STALE || daysNeeded(nowSec(), next.depart, longest(have.routes), stopSeconds(next.stops)) > have.days) quiet(refresh(have, next));
  }, [fetchAll, refresh]);

  const show = useCallback((p: TripPlan, snap: Snapshot | null) => {
    job.current?.abort();
    setLoading(false);
    const key = placesKey([p.from, ...p.stops.map((s) => s.place), p.to]);
    const have = snap?.loaded.key === key ? snap.loaded : null;
    setLoaded(have);
    setAlerts(have ? snap!.alerts : null);
    setError(null);
    const lasts = tripSeconds(p, have?.routes[Math.min(p.routeIndex, have.routes.length - 1)]?.route.seconds);
    apply({ ...p, depart: freshDepart(p.depart, nowSec(), p.from.timeZone, lasts) }, have);
  }, [apply]);

  // Bring back saved trips, vehicles and whatever was on screen last time
  useEffect(() => {
    let live = true;
    void (async () => {
      const [t, v, c, s] = await Promise.all([
        load<SavedTrip[]>('trips'), load<Vehicle[]>('vehicles'), load<{ plan: Draft; openId: string | null }>('current'), load<Snapshot>('snap:current'),
      ]);
      if (!live) return;
      // Positions Google gave more than 30 days ago are dropped, with the routes made from them
      const now = nowSec();
      if (t) {
        const kept = t.map((x) => forgetPlan(x, now));
        setTrips(kept);
        const old = kept.filter((x, i) => x !== t[i]);
        if (old.length) {
          quiet(save('trips', kept));
          for (const x of old) quiet(remove(`snap:${x.id}`));
        }
      }
      if (v?.length) setVehicles(v);
      if (c) {
        setOpenId(c.openId);
        const mine = forgetPlan(c.plan, now);
        if (mine !== c.plan) quiet(remove('snap:current'));
        if (complete(mine)) show(mine, mine === c.plan ? s : null);
        else setPlan((p) => ({ ...mine, depart: Math.max(mine.depart, p.depart) }));
      }
      setReady(true);
    })();
    return () => { live = false; };
  }, [show]);

  const open = trips.find((t) => t.id === openId) ?? null;
  const dirty = !!open && complete(plan) && !samePlan(open, plan);

  useEffect(() => { if (ready) quiet(save('current', { plan, openId })); }, [ready, plan, openId]);
  useEffect(() => {
    if (!ready || !loaded || loaded.routes.some((r) => r.weatherError)) return;
    const snap: Snapshot = { loaded, alerts: alerts?.key === loaded.key ? alerts : null };
    quiet(save('snap:current', snap));
    if (openId && !dirty) quiet(save(`snap:${openId}`, snap));
  }, [ready, loaded, alerts, openId, dirty]);

  const index = Math.min(plan.routeIndex, (loaded?.routes.length ?? 1) - 1);
  const route = loaded?.routes[index]?.route ?? null;

  // Official alerts are issued only a few days ahead
  const [checkedNow] = useState(nowSec);
  const early = plan.depart - (loaded?.fetchedAt ?? checkedNow) > WEEK;
  useEffect(() => {
    if (!loaded || early) return;
    const ctl = new AbortController();
    void (async () => {
      try {
        const byRoute: AlertSet['byRoute'] = [];
        for (const r of loaded.routes) byRoute.push(await getAlerts(planPieces(r.route).map((p) => p.at), ctl.signal));
        if (ctl.signal.aborted) return;
        setAlerts({ key: loaded.key, at: nowSec(), byRoute });
        setAlertsFailed(false);
      } catch {
        if (!ctl.signal.aborted) setAlertsFailed(true);
      }
    })();
    return () => ctl.abort();
  }, [loaded, early]);
  const known = loaded && alerts?.key === loaded.key ? alerts : null;
  const alertState: AlertState = { state: early ? 'early' : alertsFailed ? 'error' : known ? 'ok' : 'loading', at: known?.at ?? null };

  const trafficKey = route && loaded ? `${loaded.key}/${loaded.fetchedAt}/${route.id}/${plan.depart}/${trafficCheck}` : '';
  // Traffic is optional, and waits for the departure time to settle so changing it doesn't use up requests
  useEffect(() => {
    if (!route || !trafficKey) return;
    const ctl = new AbortController();
    const timer = setTimeout(async () => {
      const done = (value: TrafficState) => { if (!ctl.signal.aborted) setTraffic({ key: trafficKey, value }); };
      const [google, tomtom] = await Promise.all([getKey('google'), getKey('tomtom')]);
      if (!google && !tomtom) return done({ state: 'off' });
      // Both only answer for departures that haven't happened
      if (plan.depart < nowSec()) return done({ state: 'left' });
      try {
        // Google when there's a Google key, with TomTom to fall back on once its daily limit is used up
        const delaySec = google
          ? await googleDelay(route, plan.depart, google, ctl.signal).catch(async (e) => {
            if (!tomtom) throw e;
            return (await getTraffic(route, plan.depart, tomtom, ctl.signal)).delaySec;
          })
          : (await getTraffic(route, plan.depart, tomtom!, ctl.signal)).delaySec;
        done({ state: 'ok', delaySec });
      } catch (e) {
        done({ state: 'error', error: e });
      }
    }, 700);
    return () => { clearTimeout(timer); ctl.abort(); };
  }, [route, trafficKey, plan.depart]);
  const trafficNow: TrafficState = useMemo(
    () => (traffic?.key === trafficKey ? traffic.value : traffic?.value.state === 'off' ? traffic.value : { state: 'loading' }),
    [traffic, trafficKey],
  );
  const delay = trafficNow.state === 'ok' ? trafficNow.delaySec : null;

  const vehicle = vehicles.find((v) => v.id === plan.vehicleId) ?? vehicles[0];
  const { depart, stops } = plan;
  const zone = plan.from?.timeZone;
  const options = useMemo(() => (loaded?.routes ?? []).map((r, i) => {
    /** The same drive leaving at another time, for when you're running early or late */
    const leaving = (at: number) => buildTimeline(r.route, r.forecasts, at, {
      trafficSec: i === index ? delay : null, fallbackZone: zone ?? 'America/Denver', windSensitive: vehicle.windSensitive,
      stopMinutes: stops.map((s) => s.minutes), alerts: early ? undefined : known?.byRoute[i],
    });
    const timeline = leaving(depart);
    return { ...r, timeline, leaving, segments: toSegments(timeline.pieces) };
  }), [loaded, depart, index, delay, zone, vehicle.windSensitive, stops, known, early]);
  const routes = useMemo(() => (loaded?.routes ?? []).map((r) => r.route), [loaded]);

  /** Shows the change right away and reports it if the phone couldn't store it. */
  const store = (key: string, value: unknown) => {
    save(key, value).then(() => setSaveFailed(false), () => setSaveFailed(true));
  };
  const snapNow = (): Snapshot | null => (loaded ? { loaded, alerts: known } : null);
  const openWith = (t: SavedTrip, snap: Snapshot | null) => {
    setOpenId(t.id);
    const { from, to, stops: s, depart: d, routeIndex, vehicleId } = t;
    show({ from, to, stops: s, depart: d, routeIndex, vehicleId }, snap);
  };
  const putTrips = (list: SavedTrip[]) => { setTrips(list); store('trips', list); };
  const putVehicles = (list: Vehicle[]) => { setVehicles(list); store('vehicles', list); };

  return {
    ready, plan, vehicle, vehicles, trips, open, dirty, saveFailed,
    /** A place Google found is over 30 days old, so there's no route until it's looked up again */
    expired: planExpired(plan, checkedNow),
    /** Looks those places up again by their IDs. False without a key. */
    refreshPlaces: async (): Promise<boolean> => {
      const key = await getKey('google');
      if (!key || !complete(plan)) return false;
      const again = async (p: Place): Promise<Place> => {
        if (!p.google) return p;
        const [lng, lat] = await googlePosition(p.google.id, key);
        return { ...p, lat, lng, google: { id: p.google.id, at: nowSec() } };
      };
      const next: TripPlan = {
        ...plan, from: await again(plan.from), to: await again(plan.to),
        stops: await Promise.all(plan.stops.map(async (x) => ({ ...x, place: await again(x.place) }))),
      };
      if (open) putTrips(trips.map((x) => (x.id === open.id ? { ...x, from: next.from, to: next.to, stops: next.stops, updatedAt: nowSec() } : x)));
      apply(next, null);
      return true;
    },
    loading, error, options, routes, index, traffic: trafficNow, alerts: alertState,
    fetchedAt: loaded?.fetchedAt ?? null,
    setPlaces: (from: Place | null, to: Place | null, list = plan.stops) => apply({ ...plan, from, to, stops: list, routeIndex: 0 }, loaded),
    setStops: (list: Stop[]) => apply({ ...plan, stops: list, routeIndex: list.length === plan.stops.length ? plan.routeIndex : 0 }, loaded),
    setDepart: (t: number) => apply({ ...plan, depart: t }, loaded),
    select: (i: number) => setPlan({ ...plan, routeIndex: i }),
    retry: () => {
      if (!complete(plan)) return;
      clearAlerts();
      quiet(loaded ? refresh(loaded, plan) : fetchAll(plan));
    },
    recheckTraffic: useCallback(() => setTrafficCheck((n) => n + 1), []),
    startNew: () => {
      setOpenId(null);
      apply({ from: null, to: null, stops: [], depart: nextHalfHour(nowSec()), routeIndex: 0, vehicleId: vehicles[0].id }, null);
    },

    /** Saves changes, or a new trip when a name is given */
    saveTrip: (name?: string): SavedTrip | null => {
      if (!complete(plan)) return null;
      if (open && name === undefined) {
        const saved = { ...open, ...plan, updatedAt: nowSec() };
        putTrips(trips.map((t) => (t.id === open.id ? saved : t)));
        return saved;
      }
      const saved = { ...plan, id: newId(), name: name?.trim() || `${plan.from.name} to ${plan.to.name}`, updatedAt: nowSec() };
      putTrips([saved, ...trips]);
      setOpenId(saved.id);
      return saved;
    },
    /** The file to send for one saved trip, with the route and forecast it was last seen with */
    tripFile: async (t: SavedTrip): Promise<string> => {
      const onScreen = complete(plan) && loaded && !loaded.routes.some((r) => r.weatherError) && samePlan(t, plan);
      const snap = onScreen ? snapNow() : await load<Snapshot>(`snap:${t.id}`);
      const i = Math.min(t.routeIndex, (snap?.loaded.routes.length ?? 1) - 1);
      const r = snap?.loaded.key === placesKey([t.from, ...t.stops.map((s) => s.place), t.to]) ? snap.loaded.routes[i] : null;
      const forecast: TripForecast | null = snap && r ? {
        route: r.route, forecasts: r.forecasts, days: snap.loaded.days, fetchedAt: snap.loaded.fetchedAt,
        alerts: snap.alerts ? { at: snap.alerts.at, pieces: snap.alerts.byRoute[i] } : null,
      } : null;
      return makeShare(t, vehicles.find((v) => v.id === t.vehicleId) ?? vehicles[0], forecast, nowSec());
    },
    /** Adds or updates a trip someone sent, then opens it with their route and forecast */
    receiveTrip: async (f: Extract<TripFile, { kind: 'trip' }>) => {
      const { action } = arrival(trips, f.trip);
      const { trips: list, trip: t } = addShared(trips, f.trip, '');
      const have = await load<Snapshot>(`snap:${t.id}`);
      const key = placesKey([t.from, ...t.stops.map((s) => s.place), t.to]);
      const sent: Snapshot | null = f.forecast ? {
        loaded: { key, routes: [{ route: f.forecast.route, forecasts: f.forecast.forecasts, weatherError: null }], days: f.forecast.days, fetchedAt: f.forecast.fetchedAt },
        alerts: f.forecast.alerts ? { key, at: f.forecast.alerts.at, byRoute: [f.forecast.alerts.pieces] } : null,
      } : null;
      if (action === 'older' || (action === 'same' && (t.received === undefined || !sent || (have && have.loaded.fetchedAt >= sent.loaded.fetchedAt)))) return openWith(t, have);
      let mine = t;
      if (action !== 'same') {
        const v = addVehicle(vehicles, f.vehicle);
        if (v.vehicles !== vehicles) putVehicles(v.vehicles);
        mine = { ...t, vehicleId: v.id };
        putTrips(list.map((x) => (x.id === t.id ? mine : x)));
      }
      if (sent) await save(`snap:${t.id}`, sent).catch(() => setSaveFailed(true));
      else await remove(`snap:${t.id}`).catch(() => {});
      openWith(mine, sent);
    },
    openTrip: async (t: SavedTrip) => {
      openWith(t, await load<Snapshot>(`snap:${t.id}`));
    },
    renameTrip: (id: string, name: string) => putTrips(trips.map((t) => (t.id === id ? { ...t, name: name.trim() || t.name, updatedAt: nowSec() } : t))),
    duplicateTrip: ({ received: _r, origin: _o, ...t }: SavedTrip) => {
      const id = newId();
      putTrips([{ ...t, id, name: `${t.name} (copy)`, updatedAt: nowSec() }, ...trips]);
      void load(`snap:${t.id}`).then((s) => { if (s) quiet(save(`snap:${id}`, s)); });
    },
    deleteTrip: (id: string) => { putTrips(trips.filter((t) => t.id !== id)); },
    restoreTrip: (t: SavedTrip) => putTrips(mergeTrips(trips, [t])),
    /** Call once an undo is no longer offered */
    forgetSnapshot: useCallback((id: string) => quiet(remove(`snap:${id}`)), []),
    importTrips: (t: SavedTrip[], v: Vehicle[]) => {
      const r = restoreBackup(trips, vehicles, { trips: t, vehicles: v });
      putTrips(r.trips);
      putVehicles(r.vehicles);
    },

    useVehicle: (id: string) => setPlan({ ...plan, vehicleId: id }),
    /** The first vehicle in the list is the default for new trips */
    saveVehicle: (v: Vehicle, asDefault: boolean) => {
      const rest = vehicles.filter((x) => x.id !== v.id);
      const i = vehicles.findIndex((x) => x.id === v.id);
      putVehicles(asDefault || i === 0 ? [v, ...rest] : i > 0 ? vehicles.map((x) => (x.id === v.id ? v : x)) : [...vehicles, v]);
      setPlan({ ...plan, vehicleId: v.id });
    },
    deleteVehicle: (id: string) => {
      const rest = vehicles.filter((x) => x.id !== id);
      if (!rest.length) return;
      putVehicles(rest);
      if (plan.vehicleId === id) setPlan({ ...plan, vehicleId: rest[0].id });
    },
  };
}

export type Trip = ReturnType<typeof useTripState>;
export type Option = Trip['options'][number];
const Ctx = createContext<Trip | null>(null);
export function TripProvider({ children }: { children: ReactNode }) {
  return <Ctx.Provider value={useTripState()}>{children}</Ctx.Provider>;
}
export function useTrip(): Trip {
  const t = useContext(Ctx);
  if (!t) throw new Error('useTrip needs TripProvider');
  return t;
}
