import { distanceMi } from './geo';
import { addDays, dayNumber } from './time';
import { biggestTown } from './towns';
import type { Place, Stop } from './types';
import { FUELS, KINDS, type Vehicle, validVehicle } from './vehicle';

/** What you chose. Routes and forecasts are kept apart, since they can be fetched again. */
export type TripPlan = { from: Place; to: Place; stops: Stop[]; depart: number; routeIndex: number; vehicleId: string };
export type SavedTrip = TripPlan & {
  id: string;
  name: string;
  updatedAt: number;
  /** For a trip someone sent: the sender's ID for it, and its updatedAt on arrival. A later updatedAt means it was edited here. */
  origin?: string;
  received?: number;
};
export type Backup = { app: 'roadtrip'; version: 1; savedAt: number; trips: SavedTrip[]; vehicles: Vehicle[] };

export const newId = () => `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`;
export const samePlan = (a: TripPlan, b: TripPlan) => {
  const pick = (p: TripPlan) => JSON.stringify([p.from, p.to, p.stops.map((s) => [s.place, s.minutes]), p.depart, p.routeIndex, p.vehicleId]);
  return pick(a) === pick(b);
};

export function move<T>(list: T[], from: number, to: number): T[] {
  if (to < 0 || to >= list.length) return list;
  const out = [...list];
  out.splice(to, 0, ...out.splice(from, 1));
  return out;
}

/**
 * Moves a finished trip's departure to today or tomorrow, at the same clock time. A trip still under way
 * (`lastsSec` after leaving) keeps its real departure, so it opens correctly on the road.
 */
export function freshDepart(depart: number, now: number, timeZone: string, lastsSec = 0): number {
  if (depart + lastsSec >= now) return depart;
  const next = addDays(depart, dayNumber(now, timeZone) - dayNumber(depart, timeZone), timeZone);
  return next >= now ? next : addDays(next, 1, timeZone);
}

export const makeBackup = (trips: SavedTrip[], vehicles: Vehicle[], now: number): Backup => ({ app: 'roadtrip', version: 1, savedAt: now, trips, vehicles });

export const num = (x: unknown): x is number => typeof x === 'number' && Number.isFinite(x);
const isPlace = (p: Place | undefined) =>
  !!p && typeof p.name === 'string' && typeof p.region === 'string' && num(p.lat) && num(p.lng) && Math.abs(p.lat) <= 90 && Math.abs(p.lng) <= 180 && validZone(p.timeZone)
  && [p.city, p.detail].every((x) => x === undefined || typeof x === 'string')
  && (p.google === undefined || (typeof p.google?.id === 'string' && num(p.google.at)));
export function validZone(z: unknown): boolean {
  try {
    new Intl.DateTimeFormat('en-US', { timeZone: z as string });
    return typeof z === 'string';
  } catch {
    return false;
  }
}
export const isTrip = (t: SavedTrip) =>
  !!t && typeof t.id === 'string' && typeof t.name === 'string' && isPlace(t.from) && isPlace(t.to) && num(t.depart) && num(t.updatedAt) && num(t.routeIndex)
  && typeof t.vehicleId === 'string' && Array.isArray(t.stops) && t.stops.every((s) => typeof s?.id === 'string' && isPlace(s.place) && num(s.minutes) && s.minutes >= 0 && (s.detour === undefined || typeof s.detour === 'string') && (s.kids === undefined || typeof s.kids === 'boolean'));

export const isVehicle = (v: Vehicle) =>
  !!v && typeof v.id === 'string' && typeof v.name === 'string' && v.kind in KINDS && v.fuel in FUELS && typeof v.windSensitive === 'boolean' && num(v.economy) && num(v.tank) && validVehicle(v);

/** Adds what's new and keeps the newer copy of a trip both sides have. Never removes anything. */
export function mergeTrips(mine: SavedTrip[], theirs: SavedTrip[]): SavedTrip[] {
  const all = new Map(mine.map((t) => [t.id, t]));
  for (const t of theirs) if (!all.has(t.id) || all.get(t.id)!.updatedAt < t.updatedAt) all.set(t.id, t);
  return [...all.values()].sort((a, b) => b.updatedAt - a.updatedAt);
}

const at = (p: Place): [number, number] => [p.lng, p.lat];

/** Puts a new stop where it adds the least distance, so you rarely need to reorder. */
export function insertStop(from: Place, to: Place, stops: Stop[], add: Stop): Stop[] {
  const all = [from, ...stops.map((s) => s.place), to];
  let best = 0;
  let extra = Infinity;
  for (let i = 0; i < all.length - 1; i++) {
    const [a, b, p] = [at(all[i]), at(all[i + 1]), at(add.place)];
    const x = distanceMi(a, p) + distanceMi(p, b) - distanceMi(a, b);
    if (x < extra) {
      extra = x;
      best = i;
    }
  }
  return [...stops.slice(0, best), add, ...stops.slice(best)];
}

/** Towns that break up legs too long for the route server. Empty when it can't find any. */
export function suggestStops(places: Place[], maxMi = 800): { after: number; place: Place }[] {
  const out: { after: number; place: Place }[] = [];
  for (let i = 0; i < places.length - 1; i++) {
    const [a, b] = [places[i], places[i + 1]];
    const n = Math.ceil(distanceMi(at(a), at(b)) / maxMi);
    for (let k = 1; k < n; k++) {
      const u = k / n;
      const t = biggestTown([a.lng + (b.lng - a.lng) * u, a.lat + (b.lat - a.lat) * u], 110);
      if (!t) return [];
      // Times are shown in the zone the forecast reports, so this only needs to be a valid zone
      out.push({ after: i, place: { ...t, timeZone: u < 0.5 ? a.timeZone : b.timeZone } });
    }
  }
  return out;
}

/** Puts a new stop where it adds the least distance, or last while the start or destination is still open. */
export const addStop = (from: Place | null, to: Place | null, stops: Stop[], place: Place): Stop[] => {
  const stop = { id: newId(), place, minutes: 30 };
  return from && to ? insertStop(from, to, stops, stop) : [...stops, stop];
};
