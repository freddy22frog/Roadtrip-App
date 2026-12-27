import { type FoundPlace, readPlaces } from '../domain/places';
import type { LngLat } from '../domain/types';
import { fetchJson, ServiceError } from './http';

// OpenStreetMap data through free, shared Overpass servers. Their rules: say which app is asking, send
// one search at a time, and wait when told to.
const NAME = 'the map data server';
const SERVERS = ['https://overpass.private.coffee/api/interpreter', 'https://overpass-api.de/api/interpreter'];
const HEADERS = { 'Content-Type': 'application/x-www-form-urlencoded', 'User-Agent': 'RoadTripWeatherApp/0.4' };
const REST_SEC = 30;

/** road: stations, rest areas, restrooms and exits. ev: fast chargers. food: places to eat. sights: attractions. */
export type SearchKind = 'road' | 'ev' | 'food' | 'sights';

const near = (type: string, meters: number, line: string, tag: string) => `${type}(around:${meters},${line})[${tag}];`;
const wrap = (body: string) => `[out:json][timeout:50];(${body});out center tags qt;`;
export function roadQuery(kind: SearchKind, points: LngLat[]): string {
  const line = points.map(([lng, lat]) => `${lat},${lng}`).join(',');
  if (kind === 'food') return wrap(near('nwr', 800, line, 'amenity~"^(restaurant|fast_food|cafe)$"][name'));
  if (kind === 'sights') return wrap(near('nwr', 8000, line, 'tourism~"^(attraction|museum|viewpoint|zoo|aquarium|theme_park)$"][name')
    + near('nwr', 8000, line, 'historic~"^(fort|monument|ruins|archaeological_site|battlefield)$"][name'));
  return wrap(kind === 'ev'
    ? ['"socket:tesla_supercharger"', '"socket:nacs"', '"socket:type1_combo"', '"socket:chademo"'].map((s) => near('nwr', 3300, line, `amenity=charging_station][${s}`)).join('')
    : [near('nwr', 3300, line, 'amenity=fuel'), near('nwr', 1700, line, 'highway=rest_area'), near('nwr', 1700, line, 'highway=services'),
      near('nwr', 600, line, 'amenity=toilets'), near('node', 350, line, 'highway=motorway_junction')].join(''));
}
export type SpotKind = 'fuel' | 'food' | 'stay' | 'restroom' | 'sights';
/** Places around one spot, for a finger held on the map */
export function spotQuery(kind: SpotKind, [lng, lat]: LngLat): string {
  const at = `${lat.toFixed(4)},${lng.toFixed(4)}`;
  if (kind === 'stay') return stayQuery([lng, lat]);
  if (kind === 'fuel') return wrap(near('nwr', 8000, at, 'amenity=fuel'));
  if (kind === 'food') return wrap(near('nwr', 3000, at, 'amenity~"^(restaurant|fast_food|cafe)$"][name'));
  if (kind === 'restroom') return wrap(near('nwr', 5000, at, 'amenity=toilets') + near('nwr', 8000, at, 'highway=rest_area'));
  return roadQuery('sights', [[lng, lat]]);
}
export const stayQuery = ([lng, lat]: LngLat) => wrap(['hotel', 'motel'].map((k) => near('nwr', 8000, `${lat.toFixed(4)},${lng.toFixed(4)}`, `tourism=${k}`)).join(''));

const resting = new Map<string, number>();
export const clearServers = () => resting.clear();
const pause = (ms: number, signal?: AbortSignal) => new Promise<void>((done) => {
  const t = setTimeout(done, ms);
  signal?.addEventListener('abort', () => { clearTimeout(t); done(); });
});

type Answer = { elements?: unknown[]; remark?: string };

let queue: Promise<unknown> = Promise.resolve();
/** Runs searches one at a time. */
export function search(query: string, signal?: AbortSignal): Promise<FoundPlace[]> {
  const mine = queue.then(() => ask(query, signal));
  queue = mine.catch(() => {});
  return mine;
}

async function ask(query: string, signal?: AbortSignal): Promise<FoundPlace[]> {
  let problem: ServiceError | null = null;
  for (let round = 0; round < 2; round++) {
    for (const url of SERVERS) {
      if (signal?.aborted) throw new ServiceError('offline', NAME);
      if ((resting.get(url) ?? 0) > Date.now()) continue;
      try {
        const r = await fetchJson<Answer>(NAME, url, { method: 'POST', headers: HEADERS, body: `data=${encodeURIComponent(query)}` }, 65000, signal);
        // A search that ran out of time looks like an ordinary answer with nothing in it
        if (r.remark && /error|timed out|out of memory/i.test(r.remark)) throw new ServiceError('timeout', NAME);
        if (!Array.isArray(r.elements)) throw new ServiceError('data', NAME);
        return readPlaces(r.elements);
      } catch (e) {
        if (!(e instanceof ServiceError)) throw e;
        if (signal?.aborted) throw e;
        // Too big for the server: the caller asks for a shorter stretch instead
        if (e.kind === 'timeout') throw e;
        if (!problem || problem.kind === 'offline') problem = e;
        if (e.kind !== 'offline') resting.set(url, Date.now() + Math.max(REST_SEC, e.retryAfterSec ?? 0) * 1000);
      }
    }
    if (problem?.kind === 'offline') break;
    const wait = Math.min(...SERVERS.map((u) => resting.get(u) ?? 0)) - Date.now();
    // A long block is respected: the screen says so and offers to try again later
    if (round === 1 || wait > (REST_SEC + 5) * 1000) break;
    await pause(Math.max(0, wait) + 500, signal);
  }
  throw problem ?? new ServiceError('limit', NAME);
}
