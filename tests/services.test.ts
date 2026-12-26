import { afterEach, describe, expect, it, vi } from 'vitest';
import geocode from './fixtures/geocode.json';
import meteo from './fixtures/open-meteo.json';
import valhalla from './fixtures/valhalla-denver-slc.json';
import { clearAlerts, getAlerts, parseAlerts } from '../src/services/alerts';
import { matchStations, parseGoogle, parseHere } from '../src/services/fuel';
import { explain, fetchJson, ServiceError } from '../src/services/http';
import { filterPlaces, searchPlaces, splitQuery } from '../src/services/places';
import { daysNeeded, fetchPlan } from '../src/services/plan';
import { getRoutes, joinLegs, parseRoutes, type ValhallaResponse } from '../src/services/routing';
import { getTraffic } from '../src/services/traffic';
import { clearForecasts, getForecasts, parsePoint, type OpenMeteoPoint } from '../src/services/weather';

afterEach(() => { vi.unstubAllGlobals(); vi.useRealTimers(); });
const reply = (body: unknown, status = 200) => vi.fn(async (..._a: unknown[]) => new Response(typeof body === 'string' ? body : JSON.stringify(body), { status }));
const kind = (p: Promise<unknown>) => p.then(() => 'ok', (e) => (e instanceof ServiceError ? e.kind : String(e)));
const denver = { name: 'Denver', region: 'Colorado', lat: 39.74, lng: -104.99, timeZone: 'America/Denver' };

describe('routes', () => {
  const routes = parseRoutes(valhalla as unknown as ValhallaResponse);
  it('reads a real response with alternates', () => {
    expect(routes).toHaveLength(3);
    expect(routes[0].name).toBe('Via I-80 and I-25');
    expect(new Set(routes.map((r) => r.name)).size).toBe(3);
    for (const r of routes) {
      expect(r.mi[r.mi.length - 1]).toBeCloseTo(r.miles, 3);
      expect(r.sec[r.sec.length - 1]).toBeCloseTo(r.seconds, 0);
      for (let i = 1; i < r.mi.length; i++) {
        expect(r.mi[i] >= r.mi[i - 1] && r.sec[i] >= r.sec[i - 1]).toBe(true);
      }
      expect(r.coords.length).toBeLessThan(6000);
    }
  });
  it('explains no route and too far', async () => {
    vi.stubGlobal('fetch', reply({ error_code: 442 }, 400));
    expect(await kind(getRoutes([denver, denver]))).toBe('noroute');
    const f = reply({});
    vi.stubGlobal('fetch', f);
    expect(await kind(getRoutes([denver, { ...denver, lat: 25.77, lng: -80.19 }]))).toBe('toofar');
    expect(f).not.toHaveBeenCalled();
    vi.stubGlobal('fetch', reply({ error_code: 154 }, 400));
    expect(await kind(getRoutes([denver, denver]))).toBe('toofar');
  });
});

describe('failures', () => {
  it.each([[429, 'limit'], [403, 'auth'], [500, 'server']])('status %i is %s', async (status, k) => {
    vi.stubGlobal('fetch', reply({}, status));
    expect(await kind(fetchJson('x', 'https://x.test'))).toBe(k);
  });
  it('no signal, bad answer, timeout', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => { throw new TypeError('network'); }));
    expect(await kind(fetchJson('x', 'https://x.test'))).toBe('offline');
    vi.stubGlobal('fetch', reply('<html>'));
    expect(await kind(fetchJson('x', 'https://x.test'))).toBe('data');
    vi.stubGlobal('fetch', vi.fn((_u: string, i: RequestInit) => new Promise((_r, no) => i.signal!.addEventListener('abort', () => no(new Error('abort'))))));
    expect(await kind(fetchJson('x', 'https://x.test', {}, 20))).toBe('timeout');
  });
  it('messages never contain a key', async () => {
    vi.stubGlobal('fetch', reply({}, 403));
    const e = await fetchJson('HERE', 'https://x.test?apiKey=SECRET').catch((x: Error) => x) as Error;
    expect(explain(e) + e.message + e.stack).not.toContain('SECRET');
  });
  it('a weather failure keeps the route and marks it unknown', async () => {
    vi.stubGlobal('fetch', vi.fn(async (u: string) => (u.includes('valhalla') ? new Response(JSON.stringify(valhalla)) : new Response('{}', { status: 500 }))));
    const plan = await fetchPlan([denver, denver], 1.8e9, 0, 1.8e9);
    expect(plan).toHaveLength(3);
    expect(plan[0].forecasts.every((f) => f === null)).toBe(true);
    expect(explain(plan[0].weatherError)).toContain('weather service');
  });
});

it('reads a real forecast in miles and inches', () => {
  const f = parsePoint((meteo as unknown as OpenMeteoPoint[])[0]);
  expect(f.timeZone).toBe('America/Denver');
  expect(f.time).toHaveLength(96);
  expect(Math.max(...f.vis.map((v) => v ?? 0))).toBeLessThan(60);
  expect(f.rain.every((v) => v !== null)).toBe(true);
});
it('reuses recent forecasts and names the daily limit', async () => {
  clearForecasts();
  const f = reply(meteo);
  vi.stubGlobal('fetch', f);
  await getForecasts([[-105.59, 41.31], [-111.89, 40.76], [-105.591, 41.311]], 3);
  await getForecasts([[-105.59, 41.31]], 2);
  expect(f).toHaveBeenCalledTimes(1);
  clearForecasts();
  vi.stubGlobal('fetch', reply({ reason: 'Daily API request limit exceeded.' }, 429));
  expect(await kind(getForecasts([[-105.59, 41.31]], 2))).toBe('daily');
});
it('asks for enough forecast days, up to 16', () => {
  expect(daysNeeded(0, 3600, 8 * 3600)).toBe(3);
  expect(daysNeeded(0, 30 * 86400, 0)).toBe(16);
});
it('finds places by state name or code', async () => {
  expect(splitQuery('Springfield, MO')).toEqual({ name: 'Springfield', region: 'mo' });
  expect(filterPlaces(geocode, 'mo')[0].region).toBe('Missouri');
  expect(filterPlaces(geocode, 'illi')[0].region).toBe('Illinois');
  expect(await searchPlaces('a')).toEqual([]);
});
it('traffic without a comparison time is an error, not zero', async () => {
  const [route] = parseRoutes(valhalla as unknown as ValhallaResponse);
  vi.stubGlobal('fetch', reply({ routes: [{ summary: { travelTimeInSeconds: 100 } }] }));
  expect(await kind(getTraffic(route, 1.8e9, 'k'))).toBe('data');
  const ok = reply({ routes: [{ summary: { travelTimeInSeconds: 1000, noTrafficTravelTimeInSeconds: 700 } }] });
  vi.stubGlobal('fetch', ok);
  expect((await getTraffic(route, 1.8e9, 'k')).delaySec).toBe(300);
  const body = JSON.parse((ok.mock.calls[0][1] as RequestInit).body as string);
  expect(body.supportingPoints.length).toBeLessThanOrEqual(150);
});
it('pairs gas stations from both services by location', () => {
  const here = parseHere({ stations: [{ name: 'A', position: { lat: 40, lng: -105 }, prices: [{ price: 2.9, fuelType: 4, modified: '2026-12-26T00:00:00Z' }] }, { brand: 'B', position: { lat: 41, lng: -105 } }] });
  const google = parseGoogle({ places: [{ displayName: { text: 'A gas' }, location: { latitude: 40.0003, longitude: -105 }, fuelOptions: { fuelPrices: [{ type: 'REGULAR_UNLEADED', price: { units: '2', nanos: 890000000 } }] } }] });
  const m = matchStations(here, google);
  expect(m).toHaveLength(2);
  expect(m[0].google?.prices[0].price).toBeCloseTo(2.89);
  expect(m[1]).toMatchObject({ name: 'B', google: null });
});

it('joins legs into one route with stops at the right mile', () => {
  const [a, , b] = parseRoutes(valhalla as unknown as ValhallaResponse);
  const j = joinLegs([a, b, a]);
  expect(j.miles).toBeCloseTo(a.miles * 2 + b.miles);
  expect(j.stopMi).toEqual([a.miles, a.miles + b.miles]);
  expect(j.mi).toHaveLength(j.coords.length);
  expect(j.sec).toHaveLength(j.coords.length);
  expect(j.sec[j.sec.length - 1]).toBeCloseTo(j.seconds, 0);
  for (let i = 1; i < j.mi.length; i++) expect(j.mi[i] >= j.mi[i - 1] && j.sec[i] >= j.sec[i - 1]).toBe(true);
  expect(a.stopMi).toEqual([]);
});
describe('official alerts', () => {
  const feature = (p: object) => ({ properties: { id: 'x', event: 'Winter Storm Warning', severity: 'Severe', status: 'Actual', onset: '2026-12-26T05:00:00-07:00', ends: '2026-12-27T05:00:00-07:00', expires: '2026-12-26T09:00:00-07:00', ...p } });
  it('uses the end of the event, not the end of the message', () => {
    const [a] = parseAlerts({ features: [feature({})] });
    expect(a.end - a.start).toBe(86400);
    expect(parseAlerts({ features: [feature({ ends: null })] })[0].end - a.start).toBe(4 * 3600);
    expect(parseAlerts({ features: [feature({ status: 'Test' }), feature({ event: 'Beach Hazards Statement' }), feature({ ends: null, expires: null })] })).toEqual([]);
  });
  it('separates none, not covered and failed', async () => {
    clearAlerts();
    vi.stubGlobal('fetch', vi.fn(async (u: string) => (u.includes('point=51') ? new Response('{}', { status: 404 }) : new Response(JSON.stringify({ features: [] })))));
    expect(await getAlerts([[-105, 40], [-114, 51]])).toEqual([[], null]);
    clearAlerts();
    vi.stubGlobal('fetch', reply({}, 503));
    expect(await kind(getAlerts([[-105, 40]]))).toBe('server');
  });
});
