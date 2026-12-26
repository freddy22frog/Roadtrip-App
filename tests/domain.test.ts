import { describe, expect, it } from 'vitest';
import { activeAlerts, alertLevel } from '../src/domain/alerts';
import { freshDepart, insertStop, makeBackup, mergeTrips, move, type SavedTrip, suggestStops } from '../src/domain/trips';
import { DEFAULT_VEHICLE, fuelFor, preset } from '../src/domain/vehicle';
import { readTripFile } from '../src/domain/share';
import { scoreRisk } from '../src/domain/risk';
import { addDays, clock, dayNumber, duration, fromWall, zoneName } from '../src/domain/time';
import { buildTimeline, planPieces, toSegments, worstOf } from '../src/domain/timeline';
import { distanceMi } from '../src/domain/geo';
import { tidyRoad } from '../src/domain/roads';
import { townNear } from '../src/domain/towns';
import type { Conditions, Forecast, Route } from '../src/domain/types';
import { conditionsAt, NO_DATA, slowdown } from '../src/domain/weather';

const calm: Conditions = { temp: 60, rain: 0, snow: 0, vis: 10, gust: 8, storm: 'none', hail: false, ice: false, incomplete: false };
const c = (x: Partial<Conditions>): Conditions => ({ ...calm, ...x });
const T0 = 1_800_000_000;
const forecast = (over: Partial<Record<keyof Forecast, (i: number) => number | null>> = {}, hours = 72): Forecast => {
  const mk = (k: keyof Forecast, d: number) => Array.from({ length: hours }, (_, i) => (over[k] ? over[k]!(i) : d));
  return {
    timeZone: 'America/Denver', time: Array.from({ length: hours }, (_, i) => T0 + i * 3600),
    temp: mk('temp', 60), soil: mk('soil', 60), rain: mk('rain', 0), snow: mk('snow', 0), precip: mk('precip', 0),
    code: mk('code', 0), vis: mk('vis', 10), gust: mk('gust', 8), cape: mk('cape', 0),
  };
};
const route = (miles: number, mph = 60): Route => ({
  id: '0', name: 'Test', coords: [[-105, 40], [-105 - miles / 53, 40]], mi: [0, miles], sec: [0, (miles / mph) * 3600],
  miles, seconds: (miles / mph) * 3600, roads: [], stopMi: [],
});
const run = (r: Route, f: (i: number) => Forecast | null, depart = T0, trafficSec: number | null = null) =>
  buildTimeline(r, planPieces(r).map((_, i) => f(i)), depart, { trafficSec, fallbackZone: 'America/Denver' });

describe('risk thresholds', () => {
  it.each([[29, 0], [30, 1], [44, 1], [45, 2], [59, 2], [60, 3]])('gust %i is level %i', (gust, l) =>
    expect(scoreRisk(c({ gust })).level).toBe(l));
  it.each([[19, 0], [20, 1], [35, 2], [50, 3]])('wind-sensitive gust %i is level %i', (gust, l) =>
    expect(scoreRisk(c({ gust }), true).level).toBe(l));
  it.each([[2, 0], [1.9, 1], [1, 1], [0.9, 2], [0.25, 2], [0.2, 3]])('visibility %f is level %i', (vis, l) =>
    expect(scoreRisk(c({ vis })).level).toBe(l));
  it('snow is caution, ice is at least high', () => {
    expect(scoreRisk(c({ snow: 0.1 })).level).toBe(1);
    expect(scoreRisk(c({ snow: 0.1, ice: true }))).toMatchObject({ level: 2, headline: 'Likely ice' });
  });
  it('storms: possible 1, forecast 2, hail 3', () => {
    expect(scoreRisk(c({ storm: 'possible' })).level).toBe(1);
    expect(scoreRisk(c({ storm: 'forecast' })).level).toBe(2);
    expect(scoreRisk(c({ storm: 'forecast', hail: true })).level).toBe(3);
  });
  it('missing data is never Low, and known hazards still show', () => {
    expect(scoreRisk(NO_DATA).level).toBeNull();
    expect(scoreRisk(c({ vis: null, incomplete: true })).level).toBeNull();
    expect(scoreRisk(c({ vis: null, gust: 50, incomplete: true })).level).toBe(2);
  });
});

describe('weather', () => {
  it('uses the worst slowdown and does not stack', () => {
    expect(slowdown(calm)).toBe(0);
    expect(slowdown(c({ rain: 0.1 }))).toBe(0.05);
    expect(slowdown(c({ rain: 0.4, storm: 'forecast', gust: 50 }))).toBe(0.15);
    expect(slowdown(c({ snow: 0.4 }))).toBe(0.25);
    expect(slowdown(c({ snow: 0.4, vis: 0.1, ice: true }))).toBe(0.4);
    expect(slowdown(NO_DATA)).toBe(0);
  });
  it('is unknown outside the forecast', () => {
    expect(conditionsAt(forecast(), T0 - 1).incomplete).toBe(true);
    expect(conditionsAt(forecast(), T0 + 72 * 3600).incomplete).toBe(true);
  });
  it('one missing field marks it incomplete', () =>
    expect(conditionsAt(forecast({ gust: () => null }), T0 + 5000).incomplete).toBe(true));
  it('reads rain from the end of the hour', () =>
    expect(conditionsAt(forecast({ rain: (i) => (i === 3 ? 0.5 : 0) }), T0 + 2.5 * 3600).rain).toBe(0.5));
  it('finds ice after earlier wet weather, and falls back to air temperature', () => {
    const f = { temp: () => 25, rain: (i: number) => (i === 4 ? 0.1 : 0) };
    expect(conditionsAt(forecast({ ...f, soil: () => 30 }), T0 + 7 * 3600).ice).toBe(true);
    expect(conditionsAt(forecast({ ...f, soil: () => null }), T0 + 7 * 3600)).toMatchObject({ ice: true, incomplete: false });
    expect(conditionsAt(forecast({ ...f, soil: () => 40 }), T0 + 7 * 3600).ice).toBe(false);
    expect(conditionsAt(forecast({ ...f, soil: () => 30 }), T0 + 20 * 3600).ice).toBe(false);
  });
  it('freezing rain codes mean ice', () =>
    expect(conditionsAt(forecast({ code: () => 66 }), T0 + 5000).ice).toBe(true));
});

describe('timeline', () => {
  it('calm trip takes normal time', () => {
    const t = run(route(300), () => forecast());
    expect(t.arrive - t.depart).toBeCloseTo(5 * 3600);
    expect(t.weatherSec).toBe(0);
    expect(t.pieces).toHaveLength(20);
    expect(t.pieces[10].eta).toBeCloseTo(T0 + 10.5 * 900);
  });
  it('drive + weather + traffic always equals the total', () => {
    const t = run(route(500), (i) => forecast({ snow: () => (i % 2 ? 0.5 : 0) }), T0, 1800);
    expect(t.weatherSec).toBeGreaterThan(0);
    expect(t.driveSec + t.weatherSec + t.trafficSec!).toBeCloseTo(t.arrive - t.depart);
  });
  it('unchecked traffic stays null', () => expect(run(route(50), () => forecast()).trafficSec).toBeNull());
  it('weather is read at arrival time: a storm that ends first is missed', () => {
    const f = () => forecast({ code: (i) => (i < 3 ? 95 : 0) });
    const t = run(route(600), f);
    expect(t.pieces[0].risk.level).toBe(2);
    expect(t.pieces[t.pieces.length - 1].risk.level).toBe(0);
    expect(run(route(600), f, T0 + 5 * 3600).pieces.every((p) => p.risk.level === 0)).toBe(true);
  });
  it('no forecast is gray, and overnight drives keep going past midnight', () => {
    const t = run(route(900), (i) => (i < 5 ? null : forecast()), T0 + 15 * 3600);
    expect(t.pieces[0].risk.level).toBeNull();
    expect(t.unknownMi).toBeCloseTo(75);
    expect(dayNumber(t.arrive, 'America/Denver')).toBeGreaterThan(dayNumber(t.depart, 'America/Denver'));
  });
  it('segments cover the route with no gaps and pick the strongest gust', () => {
    const t = run(route(300), (i) => forecast({ gust: () => (i > 5 && i < 9 ? 45 + i : 10) }));
    const s = toSegments(t.pieces);
    expect(s).toHaveLength(3);
    expect(s[0].toMi).toBe(s[1].fromMi);
    expect(s[2].toMi).toBeCloseTo(300);
    expect(s[1].headline).toBe('Gusts 53 mph');
    expect(worstOf(s)).toBe(s[1]);
  });
  it('caps forecast points on very long routes', () => expect(planPieces(route(3000))).toHaveLength(90));
  it('handles a very short trip', () => expect(planPieces(route(2))).toHaveLength(1));
});

describe('time zones', () => {
  const ny = 'America/New_York';
  it('round-trips clock times and keeps them across daylight saving', () => {
    const t = fromWall({ y: 2027, mo: 3, d: 13, h: 8, mi: 30 }, ny);
    expect(clock(t, ny)).toBe('8:30 AM');
    const next = addDays(t, 1, ny);
    expect(clock(next, ny)).toBe('8:30 AM');
    expect(next - t).toBe(23 * 3600);
  });
  it('shows the same moment in each zone', () => {
    const t = fromWall({ y: 2027, mo: 1, d: 5, h: 23, mi: 30 }, 'America/Denver');
    expect(clock(t, 'America/Chicago')).toBe('12:30 AM');
    expect(zoneName(t, 'America/Chicago')).toBe('CST');
  });
  it('formats durations', () => {
    expect(duration(3599)).toBe('1 h');
    expect(duration(5400)).toBe('1 h 30 min');
    expect(duration(600)).toBe('10 min');
  });
});

it('names roads and towns', () => {
  expect(tidyRoad('I 25 North')).toBe('I-25');
  expect(tidyRoad('US 89')).toBe('US-89');
  expect(tidyRoad('Main Street')).toBe('Main Street');
  expect(townNear([-107.24, 41.79])).toBe('Rawlins');
  expect(townNear([-105.59, 41.31])).toBe('Laramie');
  expect(townNear([-150, 30])).toBeNull();
});

describe('stops', () => {
  const withStops = (mi: number[]): Route => ({ ...route(300), stopMi: mi });
  it('push back everything after them and add up', () => {
    const r = withStops([100, 250]);
    const t = buildTimeline(r, planPieces(r).map(() => forecast()), T0, { fallbackZone: 'America/Denver', stopMinutes: [30, 600] });
    expect(t.stopSec).toBe(630 * 60);
    expect(t.stopEta[0]).toBeCloseTo(T0 + 100 * 60);
    expect(t.stopEta[1]).toBeCloseTo(T0 + 250 * 60 + 1800);
    expect(t.arrive - T0).toBeCloseTo(5 * 3600 + 630 * 60);
    expect(t.driveSec + t.weatherSec + t.stopSec).toBeCloseTo(t.arrive - t.depart);
    for (let i = 1; i < t.pieces.length; i++) expect(t.pieces[i].eta).toBeGreaterThan(t.pieces[i - 1].eta);
  });
  it('two stops in one piece, and one at the very end, all count', () => {
    const r = withStops([101, 102, 300]);
    const t = buildTimeline(r, planPieces(r).map(() => forecast()), T0, { fallbackZone: 'America/Denver', stopMinutes: [10, 20, 30] });
    expect(t.stopEta).toHaveLength(3);
    expect(t.stopSec).toBe(3600);
    expect(t.stopEta[1] - t.stopEta[0]).toBeCloseTo(660);
  });
  it('an overnight stop changes which weather you meet', () => {
    const r = withStops([150]);
    const f = planPieces(r).map(() => forecast({ code: (i) => (i >= 10 ? 95 : 0) }));
    const at = (m: number) => buildTimeline(r, f, T0, { fallbackZone: 'America/Denver', stopMinutes: [m] }).pieces;
    expect(at(0).every((p) => p.risk.level === 0)).toBe(true);
    expect(at(600)[15].risk.level).toBe(2);
    expect(at(600)[2].risk.level).toBe(0);
  });
});

describe('official alerts', () => {
  const a = (event: string, level: 1 | 2 | 3, start: number, end: number) => ({ id: event, event, level, start, end, headline: event, instruction: '' });
  it.each([['Tornado Warning', 'Extreme', 3], ['Severe Thunderstorm Warning', 'Severe', 3], ['Flash Flood Warning', 'Severe', 3], ['Winter Storm Warning', 'Severe', 2],
    ['High Wind Watch', 'Severe', 1], ['Wind Advisory', 'Moderate', 1], ['Special Weather Statement', 'Moderate', 1], ['Special Weather Statement', 'Minor', null],
    ['Rip Current Statement', 'Moderate', null], ['Small Craft Advisory', 'Minor', null], ['Test Message', 'Unknown', null]])('%s (%s) is %s', (e, s, l) => expect(alertLevel(e, s)).toBe(l));
  it('only counts alerts in effect when you are there', () => {
    const list = [a('Wind Advisory', 1, 100, 200), a('Tornado Warning', 3, 150, 180)];
    expect(activeAlerts(list, 160).map((x) => x.level)).toEqual([3, 1]);
    expect(activeAlerts(list, 190)).toHaveLength(1);
    expect(activeAlerts(list, 200)).toHaveLength(0);
  });
  it('raise the risk, and unchecked stays unchecked', () => {
    const r = route(300);
    const n = planPieces(r).length;
    const alerts = Array.from({ length: n }, (_, i) => (i < 10 ? [a('Winter Storm Warning', 2, T0, T0 + 3600)] : null));
    const t = buildTimeline(r, planPieces(r).map(() => forecast()), T0, { fallbackZone: 'America/Denver', alerts });
    expect(t.pieces[0].risk).toMatchObject({ level: 2, headline: 'Winter Storm Warning' });
    expect(t.pieces[6].risk.level).toBe(0);
    expect(t.pieces[15].alerts).toBeNull();
    expect(toSegments(t.pieces)[0].headline).toBe('Winter Storm Warning');
  });
});

describe('saved trips and vehicles', () => {
  const place = { name: 'Denver', region: 'Colorado', lat: 39.7, lng: -105, timeZone: 'America/Denver' };
  const trip = (id: string, updatedAt = 1): SavedTrip => ({ id, name: id, from: place, to: place, stops: [{ id: 's', place, minutes: 30 }], depart: T0, routeIndex: 0, vehicleId: 'default', updatedAt });
  it('backup survives a round trip, and damaged entries are skipped', () => {
    const text = JSON.stringify(makeBackup([trip('a')], [DEFAULT_VEHICLE], 5));
    expect(readTripFile(text)).toEqual({ kind: 'backup', savedAt: 5, trips: [trip('a')], vehicles: [DEFAULT_VEHICLE], skipped: 0 });
    const bad = JSON.parse(text);
    bad.trips.push({ id: 'x' }, null, { ...trip('z'), from: { ...place, timeZone: 'Mars/Base' } });
    bad.vehicles.push({ ...DEFAULT_VEHICLE, kind: 'boat' });
    expect(readTripFile(JSON.stringify(bad))).toMatchObject({ kind: 'backup', skipped: 4 });
  });
  it('merging keeps the newer copy and removes nothing', () => {
    const m = mergeTrips([trip('a', 5), trip('b', 1)], [trip('a', 3), { ...trip('b', 9), name: 'new b' }, trip('c', 2)]);
    expect(m.map((t) => t.id)).toEqual(['b', 'a', 'c']);
    expect(m[0].name).toBe('new b');
    expect(m[1].updatedAt).toBe(5);
  });
  it('a past departure moves to the same clock time, today or tomorrow', () => {
    const z = 'America/Denver';
    const d = fromWall({ y: 2027, mo: 1, d: 5, h: 9, mi: 0 }, z);
    expect(clock(freshDepart(d, d + 3 * 86400 - 3600, z), z)).toBe('9:00 AM');
    expect(freshDepart(d, d + 3 * 86400 - 3600, z)).toBe(d + 3 * 86400);
    expect(freshDepart(d, d + 3 * 86400 + 3600, z)).toBe(d + 4 * 86400);
    expect(freshDepart(d, d - 5, z)).toBe(d);
  });
  it('a trip under way keeps its departure', () => {
    const z = 'America/Denver';
    expect(freshDepart(T0, T0 + 4 * 3600, z, 10 * 3600)).toBe(T0);
    expect(freshDepart(T0, T0 + 11 * 3600, z, 10 * 3600)).toBeGreaterThan(T0);
  });
  it('reorders without losing anything', () => {
    expect(move([1, 2, 3], 0, 2)).toEqual([2, 3, 1]);
    expect(move([1, 2], 0, -1)).toEqual([1, 2]);
  });
  it('fuel use, cost and range', () => {
    expect(fuelFor(DEFAULT_VEHICLE, 270)).toMatchObject({ used: 10, unit: 'gal', cost: null });
    expect(fuelFor({ ...DEFAULT_VEHICLE, price: 3 }, 270).cost).toBe(30);
    expect(preset('rv', 'diesel').windSensitive).toBe(true);
    expect(fuelFor({ ...DEFAULT_VEHICLE, fuel: 'ev', ...preset('suv', 'ev') }, 32).unit).toBe('kWh');
  });
});

it('places new stops in a sensible order and splits long legs', () => {
  const p = (name: string, lng: number, lat: number) => ({ name, region: '', lat, lng, timeZone: 'America/Denver' });
  const [den, slc, lar, rs] = [p('Denver', -105, 39.7), p('SLC', -111.9, 40.8), p('Laramie', -105.6, 41.3), p('Rock Springs', -109.2, 41.6)];
  const stop = (x: ReturnType<typeof p>) => ({ id: x.name, place: x, minutes: 30 });
  expect(insertStop(den, slc, [stop(rs)], stop(lar)).map((s) => s.id)).toEqual(['Laramie', 'Rock Springs']);
  expect(insertStop(den, slc, [stop(lar)], stop(rs)).map((s) => s.id)).toEqual(['Laramie', 'Rock Springs']);
  expect(suggestStops([den, slc])).toEqual([]);
  const far = [p('Miami', -80.19, 25.77), p('Seattle', -122.33, 47.6)];
  const s = suggestStops(far);
  const all = [far[0], ...s.map((x) => x.place), far[1]];
  expect(s.length).toBeGreaterThanOrEqual(3);
  for (let i = 1; i < all.length; i++) expect(distanceMi([all[i - 1].lng, all[i - 1].lat], [all[i].lng, all[i].lat])).toBeLessThan(930);
});
