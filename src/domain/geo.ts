import type { LngLat, Route } from './types';

const R = 3958.8;
const rad = (d: number) => (d * Math.PI) / 180;

export function distanceMi(a: LngLat, b: LngLat): number {
  const dLat = rad(b[1] - a[1]);
  const dLng = rad(b[0] - a[0]);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a[1])) * Math.cos(rad(b[1])) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.min(1, Math.sqrt(h)));
}

/** Decodes a Google-style polyline. Valhalla uses 6 decimal places. */
export function decodePolyline(s: string, precision = 6): LngLat[] {
  const f = 10 ** precision;
  const out: LngLat[] = [];
  let i = 0;
  let lat = 0;
  let lng = 0;
  const next = () => {
    let shift = 0;
    let result = 0;
    let b: number;
    do {
      if (i >= s.length) throw new Error('Polyline ended early');
      b = s.charCodeAt(i++) - 63;
      result |= (b & 31) << shift;
      shift += 5;
    } while (b >= 32);
    return result & 1 ? ~(result >> 1) : result >> 1;
  };
  while (i < s.length) {
    lat += next();
    lng += next();
    out.push([lng / f, lat / f]);
  }
  return out;
}

/** Indexes to keep so the line stays within `tolMi` of the original (Douglas-Peucker). */
export function simplifyIndexes(c: LngLat[], tolMi: number): number[] {
  if (c.length < 3) return c.map((_, i) => i);
  const keep = new Uint8Array(c.length);
  keep[0] = keep[c.length - 1] = 1;
  const stack: [number, number][] = [[0, c.length - 1]];
  const kx = 69.17 * Math.cos(rad(c[0][1]));
  const ky = 69;
  while (stack.length) {
    const [a, b] = stack.pop()!;
    const ax = c[a][0] * kx;
    const ay = c[a][1] * ky;
    const dx = c[b][0] * kx - ax;
    const dy = c[b][1] * ky - ay;
    const len2 = dx * dx + dy * dy;
    let worst = 0;
    let at = -1;
    for (let i = a + 1; i < b; i++) {
      const px = c[i][0] * kx - ax;
      const py = c[i][1] * ky - ay;
      const t = len2 ? Math.max(0, Math.min(1, (px * dx + py * dy) / len2)) : 0;
      const d = Math.hypot(px - t * dx, py - t * dy);
      if (d > worst) {
        worst = d;
        at = i;
      }
    }
    if (at > 0 && worst > tolMi) {
      keep[at] = 1;
      stack.push([a, at], [at, b]);
    }
  }
  return c.map((_, i) => i).filter((i) => keep[i]);
}

/** Linear lookup: value of `ys` where `xs` reaches x. xs must not decrease. */
export function interpolate(xs: number[], ys: number[], x: number): number {
  const n = xs.length;
  if (x <= xs[0]) return ys[0];
  if (x >= xs[n - 1]) return ys[n - 1];
  let lo = 0;
  let hi = n - 1;
  while (hi - lo > 1) {
    const mid = (lo + hi) >> 1;
    if (xs[mid] <= x) lo = mid;
    else hi = mid;
  }
  const span = xs[hi] - xs[lo];
  return span ? ys[lo] + ((ys[hi] - ys[lo]) * (x - xs[lo])) / span : ys[lo];
}

export function pointAt(route: Route, mi: number): LngLat {
  const lng = interpolate(route.mi, route.coords.map((c) => c[0]), mi);
  const lat = interpolate(route.mi, route.coords.map((c) => c[1]), mi);
  return [lng, lat];
}

/** The part of the route line between two mile marks. */
export function slice(route: Route, fromMi: number, toMi: number): LngLat[] {
  const inside = route.coords.filter((_, i) => route.mi[i] > fromMi && route.mi[i] < toMi);
  return [pointAt(route, fromMi), ...inside, pointAt(route, toMi)];
}

export function boundsOf(coords: LngLat[]): [number, number, number, number] {
  let [w, s, e, n] = [Infinity, Infinity, -Infinity, -Infinity];
  for (const [x, y] of coords) {
    w = Math.min(w, x);
    e = Math.max(e, x);
    s = Math.min(s, y);
    n = Math.max(n, y);
  }
  return [w, s, e, n];
}
