import { distanceMi } from './geo';
import { dayNumber } from './time';
import { newId } from './trips';
import type { LngLat, Place, Route, Stop } from './types';

/** A scenic road, as points to drive through in order */
export type Byway = { id: string; name: string; road: string; about: string; winter: boolean; via: LngLat[] };
export type Nearby = {
  byway: Byway;
  /** The points in the order you'd drive them */
  via: LngLat[];
  /** Miles along the route where you'd leave it and come back */
  from: number;
  to: number;
  taken: boolean;
};

/** How far from the route either end of a byway may be */
const REACH_MI = 30;
/** A road closer than this all the way is just the route itself */
const APART_MI = 3;

export function nearestMi(route: Route, at: LngLat): { mi: number; off: number } {
  let best = { mi: 0, off: Infinity };
  route.coords.forEach((c, i) => {
    // A degree of latitude is about 69 miles, so far points are skipped without the slower math
    if (Math.abs(c[1] - at[1]) * 69 >= best.off) return;
    const off = distanceMi(c, at);
    if (off < best.off) best = { mi: route.mi[i], off };
  });
  return best;
}

/** Byways you could leave this route for, in driving order. Ones already on the trip are always listed. */
export function nearbyByways(route: Route, byways: Byway[], stops: Stop[]): Nearby[] {
  return byways.flatMap((byway) => {
    const taken = stops.some((s) => s.detour === byway.id);
    const a = nearestMi(route, byway.via[0]);
    const b = nearestMi(route, byway.via[byway.via.length - 1]);
    if (!taken && (a.off > REACH_MI || b.off > REACH_MI || !byway.via.some((p) => nearestMi(route, p).off > APART_MI))) return [];
    const back = a.mi > b.mi;
    return [{ byway, via: back ? [...byway.via].reverse() : byway.via, from: back ? b.mi : a.mi, to: back ? a.mi : b.mi, taken }];
  }).sort((x, y) => x.from - y.from);
}

/**
 * The trip's stops with this byway added as short stops of no length, which pull the route onto it.
 * Stops on the stretch it replaces are dropped, along with the whole of any detour they belonged to.
 */
export function takeDetour(stops: Stop[], stopMi: number[], d: Nearby, place: (at: LngLat, name: string) => Place): { stops: Stop[]; dropped: string[] } {
  // Before the new route has loaded there are no miles to go by, so nothing is judged to be on the stretch
  const inside = stops.filter((_, i) => stopMi[i] !== undefined && stopMi[i] > d.from && stopMi[i] < d.to);
  const gone = new Set(inside.flatMap((s) => s.detour ?? []));
  const out = stops.filter((s) => !inside.includes(s) && !(s.detour && gone.has(s.detour)));
  const at = out.filter((s) => (stopMi[stops.indexOf(s)] ?? 0) <= d.from).length;
  const add = d.via.map((p, i): Stop => ({ id: newId(), minutes: 0, detour: d.byway.id, place: place(p, `${d.byway.name} (${i + 1} of ${d.via.length})`) }));
  return { stops: [...out.slice(0, at), ...add, ...out.slice(at)], dropped: stops.filter((s) => !out.includes(s) && !s.detour).map((s) => s.place.name) };
}

export const removeDetour = (stops: Stop[], id: string) => stops.filter((s) => s.detour !== id);

/** Your stops as you'd list them: a detour's points count as one entry */
export function groupStops(stops: Stop[]): Stop[][] {
  const out: Stop[][] = [];
  for (const s of stops) {
    const last = out[out.length - 1];
    if (last && s.detour && last[0].detour === s.detour) last.push(s);
    else out.push([s]);
  }
  return out;
}

export const stopName = (s: Stop) => (s.detour ? s.place.name.replace(/ \(\d+ of \d+\)$/, '') : s.place.name);

/** High roads usually close from November into late May. The real dates follow the snow. */
export function winterShut(byway: Byway, at: number, zone: string): boolean {
  const month = new Date(dayNumber(at, zone) * 86400000).getUTCMonth() + 1;
  return byway.winter && (month >= 11 || month <= 5);
}

