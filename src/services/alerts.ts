import { alertLevel } from '../domain/alerts';
import { STATE_NAMES } from '../domain/states';
import { regionAt } from '../domain/towns';
import type { LngLat, OfficialAlert } from '../domain/types';
import { fetchJson, ServiceError } from './http';

// US National Weather Service. Free, no key. US only.
const NAME = 'the National Weather Service';
const MAX_AGE_MS = 10 * 60 * 1000;
const AT_ONCE = 4;
// The service asks every client to name itself
const HEADERS = { Accept: 'application/geo+json', 'User-Agent': 'RoadTripWeatherApp (road trip forecast)' };

type Feature = {
  properties?: {
    id?: string; event?: string; severity?: string; status?: string; headline?: string | null; instruction?: string | null;
    onset?: string | null; effective?: string | null; ends?: string | null; expires?: string | null;
    messageType?: string; areaDesc?: string | null; parameters?: { NWSheadline?: string[] }; geocode?: { UGC?: string[] };
  };
};

export function parseAlerts(r: { features?: Feature[] }): OfficialAlert[] {
  if (!Array.isArray(r.features)) throw new ServiceError('data', NAME);
  const seen = new Set<string>();
  return r.features.flatMap(({ properties: p }) => {
    if (!p?.event || (p.status && p.status !== 'Actual') || p.messageType === 'Cancel' || (p.id && seen.has(p.id))) return [];
    if (p.id) seen.add(p.id);
    const level = alertLevel(p.event, p.severity ?? '');
    const start = Date.parse(p.onset ?? p.effective ?? '') / 1000;
    const end = Date.parse(p.ends ?? p.expires ?? '') / 1000;
    if (!level || !Number.isFinite(end)) return [];
    return [{
      id: p.id ?? `${p.event}${start}`, event: p.event, level, end,
      start: Number.isFinite(start) ? start : 0,
      headline: p.parameters?.NWSheadline?.[0] ?? p.headline ?? p.event, instruction: p.instruction ?? '',
      ...(p.areaDesc ? { area: p.areaDesc.slice(0, 300) } : {}),
    }];
  });
}

const cache = new Map<string, { at: number; alerts: OfficialAlert[] | null }>();
const cell = (p: LngLat) => `${Math.round(p[1] * 20)},${Math.round(p[0] * 20)}`;
const states = new Map<string, { at: number; hit: Set<string> }>();
export const clearAlerts = () => { cache.clear(); states.clear(); };

/** The states at and about 35 miles around a point, since the nearest town can be across a line. null if any isn't a US state. */
function statesNear([lng, lat]: LngLat): string[] | null {
  const around: LngLat[] = [[lng, lat], [lng + 0.6, lat], [lng - 0.6, lat], [lng, lat + 0.5], [lng, lat - 0.5]];
  const found = around.map(regionAt);
  return found.every((s): s is string => !!s && STATE_NAMES[s]?.canada === false) ? [...new Set(found)] : null;
}

/** Which of these states have an alert that matters on the road, from one request. null if it couldn't be asked. */
async function statesWithAlerts(list: string[], signal?: AbortSignal): Promise<Set<string> | null> {
  const key = [...list].sort().join(',');
  const have = states.get(key);
  if (have && Date.now() - have.at < MAX_AGE_MS) return have.hit;
  try {
    const r = await fetchJson<{ features?: Feature[] }>(NAME, `https://api.weather.gov/alerts/active?area=${key}`, { headers: HEADERS }, 15000, signal);
    if (!Array.isArray(r.features)) return null;
    const road = r.features.filter((f) => parseAlerts({ features: [f] }).length);
    // Zone codes start with the state: COZ033. One without codes could be anywhere asked about.
    const hit = new Set(road.flatMap((f) => f.properties?.geocode?.UGC?.map((c) => c.slice(0, 2)) ?? list));
    states.set(key, { at: Date.now(), hit });
    return hit;
  } catch {
    return null;
  }
}

/** Alerts at each point. null marks places the service doesn't cover, such as Canada. */
export async function getAlerts(points: LngLat[], signal?: AbortSignal): Promise<(OfficialAlert[] | null)[]> {
  const old = (p: LngLat) => Date.now() - (cache.get(cell(p))?.at ?? 0) > MAX_AGE_MS;
  let todo = [...new Map(points.filter(old).map((p) => [cell(p), p])).values()];
  // Most drives have no road alerts, which one request for the states on the way can show
  if (todo.length > 1) {
    const near = new Map(todo.map((p) => [p, statesNear(p)]));
    const ask = [...new Set([...near.values()].flatMap((s) => s ?? []))];
    const hit = ask.length ? await statesWithAlerts(ask, signal) : null;
    if (hit) {
      todo = todo.filter((p) => {
        const s = near.get(p);
        if (!s || s.some((x) => hit.has(x))) return true;
        cache.set(cell(p), { at: Date.now(), alerts: [] });
        return false;
      });
    }
  }
  const work = async () => {
    for (let p = todo.shift(); p; p = todo.shift()) {
      try {
        const r = await fetchJson<{ features?: Feature[] }>(NAME, `https://api.weather.gov/alerts/active?point=${p[1].toFixed(4)},${p[0].toFixed(4)}`,
          { headers: HEADERS }, 15000, signal);
        cache.set(cell(p), { at: Date.now(), alerts: parseAlerts(r) });
      } catch (e) {
        if (e instanceof ServiceError && (e.status === 400 || e.status === 404)) cache.set(cell(p), { at: Date.now(), alerts: null });
        else {
          todo.length = 0;
          throw e;
        }
      }
    }
  };
  await Promise.all(Array.from({ length: Math.min(AT_ONCE, todo.length) }, work));
  return points.map((p) => cache.get(cell(p))?.alerts ?? null);
}
