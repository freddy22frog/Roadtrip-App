import { distanceMi } from './geo';
import { planPieces } from './timeline';
import { isTrip, isVehicle, makeBackup, newId, num, validZone, type SavedTrip, type TripPlan } from './trips';
import type { Forecast, LngLat, OfficialAlert, Route } from './types';
import { DEFAULT_VEHICLE, type Vehicle } from './vehicle';

/** The route and forecast a trip was last seen with, so it opens without signal. */
export type TripForecast = {
  route: Route;
  forecasts: (Forecast | null)[];
  days: number;
  fetchedAt: number;
  alerts: { at: number; pieces: (OfficialAlert[] | null)[] } | null;
};
export type TripFile =
  | { kind: 'trip'; savedAt: number; trip: SavedTrip; vehicle: Vehicle; forecast: TripForecast | null; lostForecast: boolean }
  | { kind: 'backup'; savedAt: number; trips: SavedTrip[]; vehicles: Vehicle[]; skipped: number }
  | { kind: 'bad'; why: 'other' | 'newer' | 'damaged' | 'big' };

export const MAX_FILE_CHARS = 25_000_000;
const COLUMNS = ['temp', 'soil', 'rain', 'snow', 'precip', 'code', 'vis', 'gust', 'cape'] as const;

const round = (n: number, places: number) => Math.round(n * 10 ** places) / 10 ** places;
const trim = <K extends string>(from: { [P in K]?: (number | null)[] }, keys: readonly K[]) =>
  Object.fromEntries(keys.map((k) => [k, from[k]!.map((n) => (n === null ? null : round(n, 3)))]));

/** One trip to send to someone. An older app version still reads it as a backup holding one trip. */
export function makeShare(trip: SavedTrip, vehicle: Vehicle, forecast: TripForecast | null, now: number): string {
  // Bookkeeping about where this copy came from stays on this phone
  const { received: _r, origin: _o, ...mine } = trip;
  const small = forecast && {
    ...forecast,
    route: { ...forecast.route, coords: forecast.route.coords.map(([x, y]) => [round(x, 5), round(y, 5)]), mi: forecast.route.mi.map((n) => round(n, 3)), sec: forecast.route.sec.map((n) => round(n, 1)) },
    forecasts: forecast.forecasts.map((f) => f && { ...f, ...trim(f, COLUMNS), ...(f.freeze ? trim(f, ['freeze']) : {}) }),
  };
  return JSON.stringify({ ...makeBackup([{ ...mine, routeIndex: forecast ? 0 : mine.routeIndex }], [vehicle], now), kind: 'trip', forecast: small });
}

const nums = (a: unknown, length: number): a is number[] => Array.isArray(a) && a.length === length && a.every(num);
const rising = (a: number[]) => a.every((n, i) => n >= 0 && (i === 0 || n >= a[i - 1]));

function readRoute(r: Route | undefined, stops: number): Route | null {
  const n = r?.coords?.length;
  if (!r || typeof r.name !== 'string' || !n || n < 2 || n > 300_000) return null;
  if (!r.coords.every((c) => nums(c, 2) && Math.abs(c[0]) <= 180 && Math.abs(c[1]) <= 90)) return null;
  if (!nums(r.mi, n) || !nums(r.sec, n) || !rising(r.mi) || !rising(r.sec) || !nums(r.stopMi, stops) || !rising(r.stopMi)) return null;
  if (!num(r.miles) || !num(r.seconds) || r.miles <= 0 || r.miles > 20_000 || r.seconds <= 0) return null;
  if (!Array.isArray(r.roads) || !r.roads.every((x) => typeof x?.name === 'string' && num(x.fromMi) && num(x.toMi))) return null;
  return { id: 'shared', name: r.name, coords: r.coords, mi: r.mi, sec: r.sec, miles: r.miles, seconds: r.seconds, stopMi: r.stopMi, roads: r.roads };
}

function goodForecast(f: Forecast | null): boolean {
  if (f === null) return true;
  const n = f?.time?.length;
  const column = (v: unknown, length: number) => Array.isArray(v) && v.length === length && v.every((x) => x === null || num(x));
  return !!n && n <= 500 && validZone(f.timeZone) && nums(f.time, n)
    && COLUMNS.every((k) => column(f[k], n))
    && (f.freeze === undefined || column(f.freeze, n)) && (f.elev === undefined || num(f.elev));
}
const goodAlert = (a: OfficialAlert) =>
  !!a && [a.id, a.event, a.headline, a.instruction].every((x) => typeof x === 'string') && [1, 2, 3].includes(a.level) && num(a.start) && num(a.end) && (a.area === undefined || typeof a.area === 'string');

function readForecast(f: TripForecast | null | undefined, trip: SavedTrip): TripForecast | null {
  const route = readRoute(f?.route, trip.stops.length);
  if (!f || !route || !num(f.fetchedAt) || !num(f.days)) return null;
  // The route has to be this trip's route, not just any valid one
  const ends: [LngLat, LngLat][] = [[route.coords[0], [trip.from.lng, trip.from.lat]], [route.coords[route.coords.length - 1], [trip.to.lng, trip.to.lat]]];
  if (ends.some(([a, b]) => distanceMi(a, b) > 30)) return null;
  const n = planPieces(route).length;
  if (!Array.isArray(f.forecasts) || f.forecasts.length !== n || !f.forecasts.every(goodForecast)) return null;
  const a = f.alerts;
  const alerts = a && num(a.at) && Array.isArray(a.pieces) && a.pieces.length === n && a.pieces.every((p) => p === null || (Array.isArray(p) && p.every(goodAlert)))
    ? { at: a.at, pieces: a.pieces } : null;
  return { route, forecasts: f.forecasts, days: f.days, fetchedAt: f.fetchedAt, alerts };
}

/** Reads a shared trip or a backup. Anything could be in the file, so everything in it is checked. */
export function readTripFile(text: string): TripFile {
  if (text.length > MAX_FILE_CHARS) return { kind: 'bad', why: 'big' };
  let b: { app?: string; version?: number; kind?: string; savedAt?: number; trips?: SavedTrip[]; vehicles?: Vehicle[]; forecast?: TripForecast | null } | null;
  try {
    b = JSON.parse(text);
  } catch {
    return { kind: 'bad', why: text.includes('"roadtrip"') ? 'damaged' : 'other' };
  }
  if (b?.app !== 'roadtrip') return { kind: 'bad', why: 'other' };
  if (!num(b.version) || b.version > 1 || (b.kind !== undefined && b.kind !== 'trip')) return { kind: 'bad', why: 'newer' };
  if (!Array.isArray(b.trips) || !Array.isArray(b.vehicles)) return { kind: 'bad', why: 'damaged' };
  const keepsOrigin = b.kind !== 'trip';
  const trips = b.trips.filter(isTrip).map(({ received, origin, ...t }) => ({
    ...t, name: t.name.slice(0, 80), ...(keepsOrigin && num(received) && typeof origin === 'string' ? { received, origin } : {}),
  }));
  const vehicles = b.vehicles.filter(isVehicle);
  const savedAt = num(b.savedAt) ? b.savedAt : 0;
  if (b.kind !== 'trip') return { kind: 'backup', savedAt, trips, vehicles, skipped: b.trips.length - trips.length + b.vehicles.length - vehicles.length };
  if (trips.length !== 1 || vehicles.length !== 1) return { kind: 'bad', why: 'damaged' };
  const forecast = readForecast(b.forecast, trips[0]);
  return { kind: 'trip', savedAt, trip: trips[0], vehicle: vehicles[0], forecast, lostForecast: !!b.forecast && !forecast };
}

/**
 * What adding a shared trip would do here:
 * new: not on this phone. update: replaces the copy received before. same or older: nothing to change.
 * both: this phone's copy was edited, so the new one is added beside it.
 */
export type Arrival = { action: 'new' | 'update' | 'same' | 'older' | 'both'; have: SavedTrip | null };
export function arrival(mine: SavedTrip[], incoming: SavedTrip): Arrival {
  const copies = mine.filter((t) => (t.origin ?? t.id) === incoming.id);
  const same = copies.find((t) => (t.received ?? t.updatedAt) === incoming.updatedAt && t.updatedAt === incoming.updatedAt);
  if (same) return { action: 'same', have: same };
  const untouched = copies.find((t) => t.received !== undefined && t.received === t.updatedAt);
  if (untouched) return { action: untouched.updatedAt > incoming.updatedAt ? 'older' : 'update', have: untouched };
  return copies.length ? { action: 'both', have: copies[0] } : { action: 'new', have: null };
}

export function addShared(mine: SavedTrip[], incoming: SavedTrip, vehicleId: string): { trips: SavedTrip[]; trip: SavedTrip } {
  const { action, have } = arrival(mine, incoming);
  if (have && (action === 'same' || action === 'older')) return { trips: mine, trip: have };
  const base = { ...incoming, vehicleId, received: incoming.updatedAt, origin: incoming.id };
  if (have && action === 'update') {
    const trip = { ...base, id: have.id };
    return { trips: mine.map((t) => (t.id === have.id ? trip : t)), trip };
  }
  const trip = action === 'both' ? { ...base, id: newId(), name: `${incoming.name} (shared)` } : base;
  return { trips: [trip, ...mine], trip };
}

const facts = (v: Vehicle) => JSON.stringify([v.name, v.kind, v.fuel, v.economy, v.tank, v.price, v.windSensitive]);
export const sameVehicle = (a: Vehicle, b: Vehicle) => facts(a) === facts(b);

/** Finds a matching vehicle or adds this one. IDs alone don't match, since every phone's first vehicle is "default". */
export function addVehicle(mine: Vehicle[], v: Vehicle): { vehicles: Vehicle[]; id: string } {
  const match = mine.find((x) => sameVehicle(x, v));
  if (match) return { vehicles: mine, id: match.id };
  const id = mine.some((x) => x.id === v.id) || v.id === DEFAULT_VEHICLE.id ? newId() : v.id;
  return { vehicles: [...mine, { ...v, id }], id };
}

/** Combines a backup with what's here. Keeps the newer copy of each trip and never removes one. */
export function restoreBackup(trips: SavedTrip[], vehicles: Vehicle[], backup: { trips: SavedTrip[]; vehicles: Vehicle[] }): { trips: SavedTrip[]; vehicles: Vehicle[] } {
  const pristine = vehicles.find((v) => v.id === DEFAULT_VEHICLE.id && sameVehicle(v, DEFAULT_VEHICLE));
  const ids = new Map<string, string>();
  // A new phone takes over the backup's vehicles, default first
  let all = pristine && vehicles.length === 1 && backup.vehicles.length ? [] : vehicles;
  for (const v of backup.vehicles) {
    const mine = all.find((x) => x.id === v.id);
    if (!mine) all = [...all, v];
    else if (mine === pristine) all = all.map((x) => (x === pristine ? v : x));
    // Other IDs are unique, so the same ID is the same vehicle and this phone's version stays
    else if (v.id === DEFAULT_VEHICLE.id) {
      const added = addVehicle(all, v);
      all = added.vehicles;
      ids.set(v.id, added.id);
    }
  }
  const list = new Map(trips.map((t) => [t.id, t]));
  for (const t of backup.trips) {
    const mine = list.get(t.id);
    if (!mine || mine.updatedAt < t.updatedAt) list.set(t.id, { ...t, vehicleId: ids.get(t.vehicleId) ?? t.vehicleId });
  }
  return { trips: [...list.values()].sort((a, b) => b.updatedAt - a.updatedAt), vehicles: all };
}

/** Rough time until a trip is over, used to tell a trip under way from an old one. */
export function tripSeconds(p: TripPlan, routeSec?: number): number {
  const at = [p.from, ...p.stops.map((s) => s.place), p.to].map((x): LngLat => [x.lng, x.lat]);
  const miles = at.slice(1).reduce((a, x, i) => a + distanceMi(at[i], x), 0);
  return (routeSec ?? ((miles * 1.3) / 55) * 3600) * 1.5 + p.stops.reduce((a, s) => a + s.minutes * 60, 0);
}

export const fileName = (name: string) => `${name.normalize('NFKD').replace(/[^\w]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 50).toLowerCase() || 'trip'}-road-trip.json`;

