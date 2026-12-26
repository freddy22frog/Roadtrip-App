import { describe, expect, it } from 'vitest';
import { addShared, addVehicle, arrival, fileName, makeShare, MAX_FILE_CHARS, readTripFile, restoreBackup, type TripFile, type TripForecast, tripSeconds } from '../src/domain/share';
import { buildTimeline, planPieces, zoneAt } from '../src/domain/timeline';
import { makeBackup, type SavedTrip } from '../src/domain/trips';
import type { Forecast, OfficialAlert, Route } from '../src/domain/types';
import { DEFAULT_VEHICLE, type Vehicle } from '../src/domain/vehicle';

const denver = { name: 'Denver', region: 'Colorado', lat: 39.74, lng: -104.98, timeZone: 'America/Denver' };
const cheyenne = { name: 'Cheyenne', region: 'Wyoming', lat: 41.14, lng: -104.82, timeZone: 'America/Denver' };
const trip = (o: Partial<SavedTrip> = {}): SavedTrip => ({
  id: 'a', name: 'Family visit', from: denver, to: cheyenne, stops: [{ id: 's', place: { ...denver, name: 'Fort Collins', lat: 40.58 }, minutes: 30 }],
  depart: 1.8e9, routeIndex: 2, vehicleId: 'default', updatedAt: 100, ...o,
});
const n = 50;
const route: Route = {
  id: 'r1', name: 'Via I-25', miles: 100, seconds: 6000, stopMi: [58], roads: [{ name: 'I-25', fromMi: 0, toMi: 100 }],
  coords: Array.from({ length: n }, (_, i) => [-104.98 + (0.16 * i) / (n - 1), 39.74 + (1.4 * i) / (n - 1)]),
  mi: Array.from({ length: n }, (_, i) => (100 * i) / (n - 1)), sec: Array.from({ length: n }, (_, i) => (6000 * i) / (n - 1)),
};
const col = (x: number | null) => [x, x, x];
const weather: Forecast = { timeZone: 'America/Denver', time: [1.8e9, 1.8e9 + 3600, 1.8e9 + 7200], temp: col(20.123456), soil: col(null), rain: col(0), snow: col(0), precip: col(0), code: col(3), vis: col(10), gust: col(12), cape: col(0) };
const alert: OfficialAlert = { id: 'x', event: 'Winter Storm Warning', level: 2, start: 1, end: 2e9, headline: 'h', instruction: '' };
const pieces = planPieces(route).length;
const forecast: TripForecast = { route, forecasts: Array(pieces).fill(weather), days: 3, fetchedAt: 1.79e9, alerts: { at: 1.79e9, pieces: Array(pieces).fill([alert]) } };
const file = (o: Partial<SavedTrip> = {}, f: TripForecast | null = forecast, v: Vehicle = DEFAULT_VEHICLE) => makeShare(trip(o), v, f, 5);
type Shared = Extract<TripFile, { kind: 'trip' }>;
const read = (text: string) => readTripFile(text) as Shared;
/** Changes a file the way damage or tampering might */
const change = (fn: (b: any) => void) => {
  const b = JSON.parse(file());
  fn(b);
  return readTripFile(JSON.stringify(b));
};

describe('trip files', () => {
  it('a shared trip arrives with its route, forecast and alerts', () => {
    const r = read(file());
    expect(r).toMatchObject({ kind: 'trip', trip: { ...trip(), routeIndex: 0 }, vehicle: DEFAULT_VEHICLE, lostForecast: false });
    expect(r.forecast?.route.miles).toBe(100);
    expect(r.forecast?.forecasts).toHaveLength(pieces);
    expect(r.forecast?.forecasts[0]?.temp[0]).toBeCloseTo(20.123, 3);
    expect(r.forecast?.alerts?.pieces[0]).toEqual([alert]);
    expect(planPieces(r.forecast!.route)).toHaveLength(pieces);
  });
  it('works without a forecast, and keeps the chosen route', () => {
    expect(read(file({}, null))).toMatchObject({ forecast: null, lostForecast: false, trip: { routeIndex: 2 } });
  });
  it('holds only the trip', () => {
    const b = JSON.parse(file({ received: 5, origin: 'q' }));
    expect(Object.keys(b).sort()).toEqual(['app', 'forecast', 'kind', 'savedAt', 'trips', 'vehicles', 'version']);
    expect(b.trips).toHaveLength(1);
    expect(b.trips[0]).not.toHaveProperty('received');
    expect(b.trips[0]).not.toHaveProperty('origin');
  });
  it('explains files it cannot use', () => {
    const why = (s: string) => readTripFile(s);
    expect(why('hello')).toEqual({ kind: 'bad', why: 'other' });
    expect(why('null')).toEqual({ kind: 'bad', why: 'other' });
    expect(why('{"trips":[]}')).toEqual({ kind: 'bad', why: 'other' });
    expect(why(file().slice(0, 900))).toEqual({ kind: 'bad', why: 'damaged' });
    expect(why(' '.repeat(MAX_FILE_CHARS + 1))).toEqual({ kind: 'bad', why: 'big' });
    expect(change((b) => { b.version = 2; })).toEqual({ kind: 'bad', why: 'newer' });
    expect(change((b) => { b.kind = 'album'; })).toEqual({ kind: 'bad', why: 'newer' });
    expect(change((b) => { b.trips[0].from.lat = 'north'; })).toEqual({ kind: 'bad', why: 'damaged' });
    expect(change((b) => { b.vehicles = []; })).toEqual({ kind: 'bad', why: 'damaged' });
  });
  it.each<[string, (b: any) => void]>([
    ['short column', (b) => b.forecast.forecasts[0].gust.pop()], ['text reading', (b) => { b.forecast.forecasts[0].gust[0] = 'x'; }],
    ['missing piece', (b) => b.forecast.forecasts.pop()], ['backward miles', (b) => { b.forecast.route.mi[5] = 0; }],
    ['wrong stop count', (b) => { b.forecast.route.stopMi = []; }], ['another place', (b) => b.forecast.route.coords.forEach((c: number[]) => { c[1] -= 5; })],
    ['bad zone', (b) => { b.forecast.forecasts[0].timeZone = 'Mars/Base'; }], ['no roads', (b) => { delete b.forecast.route.roads; }],
  ])('drops a forecast with %s but keeps the trip', (_, fn) => {
    expect(change(fn)).toMatchObject({ kind: 'trip', forecast: null, lostForecast: true, trip: { name: 'Family visit' } });
  });
  it('drops only bad alerts, so they read as unchecked', () => {
    expect((change((b) => { b.forecast.alerts.pieces[0][0].level = 9; }) as Shared).forecast?.alerts).toBeNull();
  });
  it('makes safe file names', () => {
    expect(fileName('Family visit: Denver/SLC')).toBe('family-visit-denver-slc-road-trip.json');
    expect(fileName('../..')).toBe('trip-road-trip.json');
  });
});

describe('receiving a trip', () => {
  const add = (mine: SavedTrip[], o: Partial<SavedTrip>) => addShared(mine, read(file(o)).trip, 'v');
  it('adds, updates in place, then recognizes the same or an older file', () => {
    const one = add([], {});
    expect(one.trip).toMatchObject({ id: 'a', vehicleId: 'v', received: 100 });
    expect(arrival(one.trips, trip()).action).toBe('same');
    const two = add(one.trips, { updatedAt: 200, name: 'New plan' });
    expect(two.trips).toHaveLength(1);
    expect(two.trip.name).toBe('New plan');
    expect(arrival(two.trips, trip()).action).toBe('older');
    expect(add(two.trips, {}).trips).toBe(two.trips);
  });
  it('keeps both when the copy here was edited, and later updates only the unedited one', () => {
    const edited = [{ ...add([], {}).trip, name: 'Mine', updatedAt: 150 }];
    const both = add(edited, { updatedAt: 200 });
    expect(both.trips.map((t) => t.name).sort()).toEqual(['Family visit (shared)', 'Mine']);
    const again = add(both.trips, { updatedAt: 300, name: 'Third' });
    expect(again.trips.map((t) => t.name).sort()).toEqual(['Mine', 'Third']);
  });
  it('never overwrites the original on the sender\'s own phone', () => {
    expect(arrival([trip()], trip()).action).toBe('same');
    expect(arrival([trip({ updatedAt: 300 })], trip()).action).toBe('both');
  });
});

describe('vehicles across phones', () => {
  const rv: Vehicle = { ...DEFAULT_VEHICLE, name: 'Our RV', economy: 10 };
  it('matches by details, not ID', () => {
    expect(addVehicle([DEFAULT_VEHICLE], DEFAULT_VEHICLE).id).toBe('default');
    const r = addVehicle([DEFAULT_VEHICLE], rv);
    expect(r.vehicles).toHaveLength(2);
    expect(r.id).not.toBe('default');
    expect(r.vehicles[0]).toBe(DEFAULT_VEHICLE);
    expect(addVehicle(r.vehicles, rv).vehicles).toBe(r.vehicles);
  });
  it('restoring on a new phone brings over an edited first vehicle and the default', () => {
    const truck = { ...rv, id: 't', name: 'Truck' };
    const r = restoreBackup([], [DEFAULT_VEHICLE], { trips: [trip()], vehicles: [truck, rv] });
    expect(r.vehicles).toEqual([truck, rv]);
    expect(r.trips[0].vehicleId).toBe('default');
  });
  it('restoring over a different first vehicle keeps both, and trips keep theirs', () => {
    const car = { ...DEFAULT_VEHICLE, name: 'My car' };
    const r = restoreBackup([], [car], { trips: [trip()], vehicles: [rv] });
    expect(r.vehicles[0]).toBe(car);
    expect(r.vehicles.find((v) => v.id === r.trips[0].vehicleId)?.name).toBe('Our RV');
  });
  it('restoring keeps newer trips here and removes nothing', () => {
    const r = restoreBackup([trip({ updatedAt: 500, name: 'Newer' }), trip({ id: 'mine' })], [DEFAULT_VEHICLE], { trips: [trip()], vehicles: [DEFAULT_VEHICLE] });
    expect(r.trips.map((t) => t.name)).toEqual(['Newer', 'Family visit']);
    expect(r.vehicles).toEqual([DEFAULT_VEHICLE]);
  });
  it('an old 0.2.0 backup still reads', () => {
    expect(readTripFile(JSON.stringify(makeBackup([trip()], [rv], 5)))).toMatchObject({ kind: 'backup', skipped: 0 });
  });
});
it('estimates how long a trip lasts with or without a route', () => {
  expect(tripSeconds(trip(), 6000)).toBe(6000 * 1.5 + 1800);
  expect(tripSeconds(trip())).toBeGreaterThan(2 * 3600);
});
it('shows a stop in the zone the forecast reports there', () => {
  const r = read(file());
  const tl = buildTimeline(r.forecast!.route, r.forecast!.forecasts.map((f, i) => (i > pieces / 2 && f ? { ...f, timeZone: 'America/Chicago' } : f)), 1.8e9, { trafficSec: null, fallbackZone: 'America/Denver', windSensitive: false, stopMinutes: [30] });
  expect(zoneAt(tl, 1)).toBe('America/Denver');
  expect(zoneAt(tl, 99)).toBe('America/Chicago');
  expect(zoneAt(tl, 5000)).toBe('America/Chicago');
});
