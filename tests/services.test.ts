import { conditionsAt } from '../src/domain/weather';
import { activeAlerts } from '../src/domain/alerts';
import { afterEach, describe, expect, it, vi } from 'vitest';
import meteo from './fixtures/open-meteo.json';
import batch from './fixtures/open-meteo-batch.json';
import valhalla from './fixtures/valhalla-denver-slc.json';
import { clearAlerts, getAlerts, parseAlerts } from '../src/services/alerts';
import { matchStations, parseGoogle, parseHere } from '../src/services/fuel';
import { explain, fetchJson, ServiceError } from '../src/services/http';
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

describe('US forecast models', () => {
  const points: [number, number][] = [[-105.588, 41.305], [-0.13, 51.51]];
  const urls = (f: { mock: { calls: unknown[][] } }) => f.mock.calls.map((c) => c[0] as string);

  it('asks for every point in one request and reads a list answer', async () => {
    clearForecasts();
    const f = reply(batch);
    vi.stubGlobal('fetch', f);
    const [us, uk] = await getForecasts(points, 1);
    expect(urls(f)).toHaveLength(1);
    expect(urls(f)[0]).toContain('latitude=41.305,51.510&longitude=-105.588,-0.130');
    expect(urls(f)[0]).toContain('models=ncep_nbm_conus,ncep_rrfs_conus,best_match');
    for (const x of [us, uk]) {
      for (const k of ['temp', 'rain', 'snow', 'code', 'vis', 'gust', 'freeze'] as const) expect(x[k]!.every((v) => v !== null)).toBe(true);
    }
    expect(us.elev).toBeGreaterThan(6000);
  });
  it('takes temperature from NBM and snow from RRFS, filling gaps from the default model', () => {
    const p = {
      timezone: 'America/Denver', elevation: 1000,
      hourly_units: { visibility_ncep_rrfs_conus: 'ft', freezing_level_height_ncep_rrfs_conus: 'ft', visibility_ncep_nbm_conus: 'undefined' },
      hourly: {
        time: [0, 3600],
        temperature_2m_ncep_nbm_conus: [30, null], temperature_2m_ncep_rrfs_conus: [33, 34], temperature_2m_best_match: [36, 37],
        snowfall_ncep_nbm_conus: [0.1, 0.1], snowfall_ncep_rrfs_conus: [0.4, null], snowfall_best_match: [0, 0],
        visibility_ncep_rrfs_conus: [5280, null], visibility_best_match: [52800, 26400],
      },
    };
    const f = parsePoint(p as unknown as OpenMeteoPoint);
    expect(f.temp).toEqual([30, 34]);
    expect(f.snow).toEqual([0.4, 0.1]);
    expect(f.vis).toEqual([1, 5]);
    expect(f.gust).toEqual([null, null]);
  });
  it('reads a single point answered as an object', async () => {
    clearForecasts();
    vi.stubGlobal('fetch', reply((batch as unknown[])[0]));
    const [f] = await getForecasts([points[0]], 1);
    const c = conditionsAt(f, f.time[3]);
    expect(c.incomplete).toBe(false);
    expect([c.temp, c.gust, c.vis, c.snow].every((v) => typeof v === 'number')).toBe(true);
  });
  it('falls back to the default models if a US model is refused', async () => {
    clearForecasts();
    const f = vi.fn(async (u: string) => (u.includes('models=') ? new Response('{"error":true}', { status: 400 }) : new Response(JSON.stringify(meteo[0]))));
    vi.stubGlobal('fetch', f);
    expect(await getForecasts([points[0]], 3)).toHaveLength(1);
    expect(urls(f)).toHaveLength(2);
    expect(urls(f)[1]).not.toContain('models=');
  });
  it('splits long routes and drops to the default models to stay under the minute limit', async () => {
    clearForecasts();
    const f = vi.fn(async (u: string) => {
      const n = new URL(u).searchParams.get('latitude')!.split(',').length;
      return new Response(JSON.stringify(Array(n).fill(meteo[0])));
    });
    vi.stubGlobal('fetch', f);
    const long = Array.from({ length: 200 }, (_, i): [number, number] => [-120 + i * 0.2, 40]);
    expect(await getForecasts(long, 3)).toHaveLength(200);
    expect(urls(f).map((u) => [new URL(u).searchParams.get('latitude')!.split(',').length, u.includes('models=')])).toEqual([[45, true], [45, true], [45, true], [45, false], [20, false]]);
  });
});

describe('official alerts along a route', () => {
  const props = { id: 'x', event: 'Winter Storm Warning', severity: 'Severe', status: 'Actual', ends: '2099-01-01T00:00:00Z', geocode: { UGC: ['WYZ001'] } };
  const json = (features: object[]) => new Response(JSON.stringify({ features }));
  const laramie: [number, number] = [-105.59, 41.31];
  const kansas: [number, number] = [-98.3, 38.5];

  it('asks the states once and then only the points in a state with a road alert', async () => {
    clearAlerts();
    const f = vi.fn(async (u: string, _init?: RequestInit) => json(u.includes('area=') || u.includes('point=41') ? [{ properties: props }] : []));
    vi.stubGlobal('fetch', f);
    const found = await getAlerts([laramie, kansas]);
    expect(found[0]?.map((a) => a.event)).toEqual(['Winter Storm Warning']);
    expect(found[1]).toEqual([]);
    expect(f.mock.calls.map((c) => c[0]!.split('?')[1])).toEqual([expect.stringMatching(/^area=.*KS.*WY/), 'point=41.3100,-105.5900']);
    expect((f.mock.calls[0][1]?.headers as Record<string, string>)['User-Agent']).toContain('RoadTripWeatherApp');
    await getAlerts([laramie, kansas]);
    expect(f).toHaveBeenCalledTimes(2);
  });
  it('checks each point when the state request fails', async () => {
    clearAlerts();
    const f = vi.fn(async (u: string) => (u.includes('area=') ? new Response('{}', { status: 500 }) : json([])));
    vi.stubGlobal('fetch', f);
    expect(await getAlerts([laramie, kansas])).toEqual([[], []]);
    expect(f).toHaveBeenCalledTimes(3);
  });
  it('drops repeats and cancellations, keeps area and short headline, and ends on time', () => {
    const feature = (p: object) => ({ properties: { ...props, ...p } });
    const list = parseAlerts({ features: [
      feature({ areaDesc: 'Laramie Valley', parameters: { NWSheadline: ['WINTER STORM WARNING IN EFFECT'] }, onset: '2098-12-31T00:00:00Z' }),
      feature({}), feature({ id: 'y', messageType: 'Cancel' }), feature({ id: 'z', event: 'Freeze Warning' }),
    ] });
    expect(list).toHaveLength(1);
    expect(list[0]).toMatchObject({ area: 'Laramie Valley', headline: 'WINTER STORM WARNING IN EFFECT' });
    expect(activeAlerts([...list, { ...list[0], id: 'w' }], list[0].start)).toHaveLength(1);
    expect(activeAlerts(list, list[0].end)).toEqual([]);
  });
});

it('counts air freezing at the ground as ice risk only where ground temperature is missing', () => {
  const f = parsePoint({ timezone: 'America/Denver', elevation: 2000, hourly_units: { freezing_level_height: 'ft' }, hourly: { time: [0, 3600], temperature_2m: [34, 34], rain: [0.05, 0.05], freezing_level_height: [6000, 6000] } } as unknown as OpenMeteoPoint);
  expect(conditionsAt(f, 1800).ice).toBe(true);
  expect(conditionsAt({ ...f, soil: [40, 40] }, 1800).ice).toBe(false);
});
