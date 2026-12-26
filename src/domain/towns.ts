import data from '../data/towns.json';
import { distanceMi } from './geo';
import type { LngLat } from './types';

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

/** Largest town within `maxMi`, for suggesting a place to break up a long drive. */
export function biggestTown(at: LngLat, maxMi: number): { name: string; region: string; lat: number; lng: number } | null {
  let best: Row | null = null;
  for (const r of rows) {
    if (Math.abs(r[2] - at[1]) > maxMi / 69 || (best && r[4] <= best[4])) continue;
    if (distanceMi(at, [r[3], r[2]]) <= maxMi) best = r;
  }
  return best && { name: best[0], region: best[1], lat: best[2], lng: best[3] };
}
