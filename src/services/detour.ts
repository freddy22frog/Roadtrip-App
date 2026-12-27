import { interpolate, pointAt } from '../domain/geo';
import type { LngLat, Route } from '../domain/types';
import { fetchJson, ServiceError } from './http';

const BEFORE_AFTER_MI = 4;
const known = new Map<string, number>();

/** Direction of travel in degrees, so the route service picks the correct side of a divided road */
function heading(route: Route, mi: number): number {
  const [a, b] = [pointAt(route, Math.max(0, mi - 0.1)), pointAt(route, Math.min(route.miles, mi + 0.1))];
  const x = (b[0] - a[0]) * Math.cos((a[1] * Math.PI) / 180);
  return Math.round(((Math.atan2(x, b[1] - a[1]) * 180) / Math.PI + 360) % 360);
}

/** Extra driving seconds to visit a place and return to the route. null when the answer makes no sense. */
export async function detourSec(route: Route, mi: number, at: LngLat, signal?: AbortSignal): Promise<number | null> {
  const id = `${route.miles.toFixed(1)}/${mi.toFixed(1)}/${at}`;
  if (known.has(id)) return known.get(id)!;
  const [a, b] = [Math.max(0, mi - BEFORE_AFTER_MI), Math.min(route.miles, mi + BEFORE_AFTER_MI)];
  const end = (m: number) => { const [lon, lat] = pointAt(route, m); return { lat, lon, heading: heading(route, m), heading_tolerance: 45 }; };
  const r = await fetchJson<{ trip?: { summary?: { time?: number } } }>('the route service', 'https://valhalla1.openstreetmap.de/route', {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ locations: [end(a), { lat: at[1], lon: at[0] }, end(b)], costing: 'auto', units: 'miles', directions_type: 'none' }),
  }, 20000, signal);
  const via = r.trip?.summary?.time;
  if (typeof via !== 'number') throw new ServiceError('data', 'the route service');
  const extra = via - (interpolate(route.mi, route.sec, b) - interpolate(route.mi, route.sec, a));
  if (extra < -60 || extra > 3600) return null;
  known.set(id, Math.max(0, extra));
  return Math.max(0, extra);
}
