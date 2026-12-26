import { simplifyIndexes } from '../domain/geo';
import type { Route } from '../domain/types';
import { fetchJson, ServiceError } from './http';

type Summary = Partial<Record<'travelTimeInSeconds' | 'noTrafficTravelTimeInSeconds' | 'historicTrafficTravelTimeInSeconds' | 'lengthInMeters', number>>;

/** Expected delay along our route for one departure, from TomTom. Throws if the answer has no comparison time. */
export async function getTraffic(route: Route, depart: number, key: string, signal?: AbortSignal) {
  // Supporting points keep TomTom on the same roads we drew.
  let tol = 0.1;
  let keep = simplifyIndexes(route.coords, tol);
  while (keep.length > 150) keep = simplifyIndexes(route.coords, (tol *= 1.6));
  const pts = keep.map((i) => route.coords[i]);
  const ends = [pts[0], pts[pts.length - 1]].map((p) => `${p[1].toFixed(5)},${p[0].toFixed(5)}`).join(':');
  const q = `key=${encodeURIComponent(key)}&traffic=true&computeTravelTimeFor=all&travelMode=car&departAt=${encodeURIComponent(new Date(depart * 1000).toISOString().slice(0, 19) + 'Z')}`;
  const r = await fetchJson<{ routes?: { summary?: Summary }[] }>('TomTom',
    `https://api.tomtom.com/routing/1/calculateRoute/${ends}/json?${q}`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ supportingPoints: pts.map(([longitude, latitude]) => ({ latitude, longitude })) }),
    }, 30000, signal);
  const s = r.routes?.[0]?.summary;
  if (s?.travelTimeInSeconds === undefined || s.noTrafficTravelTimeInSeconds === undefined) throw new ServiceError('data', 'TomTom');
  return { delaySec: Math.max(0, s.travelTimeInSeconds - s.noTrafficTravelTimeInSeconds), summary: s };
}
