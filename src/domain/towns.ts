import data from '../data/towns.json';
import { distanceMi } from './geo';
import { parseTown, squash } from './address';
import type { LngLat } from './types';
import type { Matcher } from './corridor';

type Row = [name: string, region: string, lat: number, lng: number, population: number];
const rows = data as unknown as Row[];

/** Nearest town within `maxMi`, leaning toward bigger ones drivers will recognize. */
export function townNear(at: LngLat, maxMi = 30): string | null {
  const dLat = maxMi / 69;
  let lo = 0;
  let hi = rows.length;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if (rows[mid][2] < at[1] - dLat) lo = mid + 1;
    else hi = mid;
  }
  let best: Row | null = null;
  let bestScore = Infinity;
  for (let i = lo; i < rows.length && rows[i][2] <= at[1] + dLat; i++) {
    const r = rows[i];
    if (Math.abs(r[3] - at[0]) > dLat * 2) continue;
    const d = distanceMi(at, [r[3], r[2]]);
    if (d > maxMi) continue;
    const score = d - 5 * Math.log10(r[4] / 1000);
    if (score < bestScore) {
      best = r;
      bestScore = score;
    }
  }
  return best && best[0];
}

/** Towns whose names start with what was typed, exact names first, then biggest */
export function searchTowns(query: string, max = 8): { name: string; region: string; lat: number; lng: number }[] {
  const { name, state } = parseTown(query);
  const want = squash(name);
  if (want.length < 2) return [];
  return rows.filter((r) => (!state || r[1] === state) && squash(r[0]).startsWith(want))
    .sort((a, b) => Number(squash(b[0]) === want) - Number(squash(a[0]) === want) || b[4] - a[4])
    .slice(0, max).map((r) => ({ name: r[0], region: r[1], lat: r[2], lng: r[3] }));
}

/** Largest town within `maxMi`, for suggesting a place to break up a long drive. */
export function biggestTown(at: LngLat, maxMi: number): { name: string; region: string; lat: number; lng: number } | null {
  let best: Row | null = null;
  for (const r of rows) {
    if (Math.abs(r[2] - at[1]) > maxMi / 69 || (best && r[4] <= best[4])) continue;
    if (distanceMi(at, [r[3], r[2]]) <= maxMi) best = r;
  }
  return best && { name: best[0], region: best[1], lat: best[2], lng: best[3] };
}

/** State or province of the nearest town, such as "CO". Close to a border it can name the neighbor. */
export function regionAt(at: LngLat): string | null {
  let best: Row | null = null;
  let d = 90;
  for (const r of rows) {
    if (Math.abs(r[2] - at[1]) > d / 69) continue;
    const x = distanceMi(at, [r[3], r[2]]);
    if (x < d) { best = r; d = x; }
  }
  return best && best[1];
}

export type RouteTown = { name: string; region: string; at: LngLat; mi: number };
/** Towns on the route in driving order: the largest one in each stretch of about 25 miles. */
export function townsAlong(match: Matcher, miles: number, stretch = 25): RouteTown[] {
  const best = new Map<number, { row: Row; mi: number }>();
  for (const row of rows) {
    const mi = match([row[3], row[2]], 4)[0]?.mi;
    if (mi === undefined || mi < 15 || mi > miles - 15) continue;
    const k = Math.floor(mi / stretch);
    const have = best.get(k);
    if (!have || row[4] > have.row[4]) best.set(k, { row, mi });
  }
  return [...best.values()].sort((a, b) => a.mi - b.mi).map(({ row, mi }) => ({ name: row[0], region: row[1], at: [row[3], row[2]], mi }));
}
