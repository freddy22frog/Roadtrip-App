import { alertLevel } from '../domain/alerts';
import type { LngLat, OfficialAlert } from '../domain/types';
import { fetchJson, ServiceError } from './http';

// US National Weather Service. Free, no key. US only.
const NAME = 'the National Weather Service';
const MAX_AGE_MS = 10 * 60 * 1000;
const AT_ONCE = 4;

type Feature = {
  properties?: {
    id?: string; event?: string; severity?: string; status?: string; headline?: string | null; instruction?: string | null;
    onset?: string | null; effective?: string | null; ends?: string | null; expires?: string | null;
  };
};

export function parseAlerts(r: { features?: Feature[] }): OfficialAlert[] {
  if (!Array.isArray(r.features)) throw new ServiceError('data', NAME);
  return r.features.flatMap(({ properties: p }) => {
    if (!p?.event || (p.status && p.status !== 'Actual')) return [];
    const level = alertLevel(p.event, p.severity ?? '');
    const start = Date.parse(p.onset ?? p.effective ?? '') / 1000;
    const end = Date.parse(p.ends ?? p.expires ?? '') / 1000;
    if (!level || !Number.isFinite(end)) return [];
    return [{
      id: p.id ?? `${p.event}${start}`, event: p.event, level, end,
      start: Number.isFinite(start) ? start : 0,
      headline: p.headline ?? p.event, instruction: p.instruction ?? '',
    }];
  });
}

const cache = new Map<string, { at: number; alerts: OfficialAlert[] | null }>();
const cell = (p: LngLat) => `${Math.round(p[1] * 20)},${Math.round(p[0] * 20)}`;
export const clearAlerts = () => cache.clear();

/** Alerts at each point. null marks places the service doesn't cover, such as Canada. */
export async function getAlerts(points: LngLat[], signal?: AbortSignal): Promise<(OfficialAlert[] | null)[]> {
  const old = (p: LngLat) => Date.now() - (cache.get(cell(p))?.at ?? 0) > MAX_AGE_MS;
  const todo = [...new Map(points.filter(old).map((p) => [cell(p), p])).values()];
  const work = async () => {
    for (let p = todo.shift(); p; p = todo.shift()) {
      try {
        const r = await fetchJson<{ features?: Feature[] }>(NAME, `https://api.weather.gov/alerts/active?point=${p[1].toFixed(4)},${p[0].toFixed(4)}`,
          { headers: { Accept: 'application/geo+json', 'User-Agent': 'RoadTripWeatherApp' } }, 15000, signal);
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
