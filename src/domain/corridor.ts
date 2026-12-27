import { distanceMi, simplifyIndexes, slice } from './geo';
import { type FoundPlace, mergePlaces } from './places';
import type { LngLat, Route } from './types';

export type Hit = { mi: number; off: number };
/** Where the route passes a point, in driving order. A road driven twice gives two hits. */
export type Matcher = (at: LngLat, maxMi: number) => Hit[];

const CELL = 0.1;

export function makeMatcher(route: Route): Matcher {
  const { coords, mi } = route;
  const cells = new Map<number, number[]>();
  const id = (x: number, y: number) => x * 10000 + y;
  const at = (v: number) => Math.floor(v / CELL);
  for (let i = 1; i < coords.length; i++) {
    const [a, b] = [coords[i - 1], coords[i]];
    for (let x = at(Math.min(a[0], b[0])); x <= at(Math.max(a[0], b[0])); x++) {
      for (let y = at(Math.min(a[1], b[1])); y <= at(Math.max(a[1], b[1])); y++) {
        const list = cells.get(id(x, y));
        if (list) list.push(i);
        else cells.set(id(x, y), [i]);
      }
    }
  }
  return (p, maxMi) => {
    const kx = 69.17 * Math.cos((p[1] * Math.PI) / 180);
    const ky = 69;
    const rx = Math.ceil(maxMi / (CELL * kx));
    const ry = Math.ceil(maxMi / (CELL * ky));
    const near = new Set<number>();
    for (let x = at(p[0]) - rx; x <= at(p[0]) + rx; x++) for (let y = at(p[1]) - ry; y <= at(p[1]) + ry; y++) cells.get(id(x, y))?.forEach((i) => near.add(i));
    const found: Hit[] = [];
    for (const i of near) {
      const [ax, ay] = [(coords[i - 1][0] - p[0]) * kx, (coords[i - 1][1] - p[1]) * ky];
      const [dx, dy] = [(coords[i][0] - coords[i - 1][0]) * kx, (coords[i][1] - coords[i - 1][1]) * ky];
      const len2 = dx * dx + dy * dy;
      const u = len2 ? Math.max(0, Math.min(1, -(ax * dx + ay * dy) / len2)) : 0;
      const off = Math.hypot(ax + u * dx, ay + u * dy);
      if (off <= maxMi) found.push({ mi: mi[i - 1] + u * (mi[i] - mi[i - 1]), off });
    }
    found.sort((a, b) => a.mi - b.mi);
    const out: Hit[] = [];
    let last = -Infinity;
    for (const h of found) {
      if (h.mi - last > 3) out.push(h);
      else if (h.off < out[out.length - 1].off) out[out.length - 1] = h;
      last = h.mi;
    }
    return out;
  };
}

/** A place along the route. The same place appears twice if the route passes it twice. */
export type Along = { key: string; place: FoundPlace; mi: number; off: number; exit: string | null };

/** Farthest a place may be from the route, in miles */
const LIMIT = { fuel: 2, charge: 2, rest: 1, toilet: 0.35, stay: 8, food: 0.5, sight: 5, exit: 0.15 } as const;
const roadAt = (route: Route, mi: number) => route.roads.find((r) => mi >= r.fromMi && mi < r.toMi)?.name ?? '';

/** Puts found places in driving order, with the exit to take when the map lists one. */
export function alongRoute(route: Route, match: Matcher, found: FoundPlace[]): Along[] {
  const exits = found.filter((p) => p.kind === 'exit').flatMap((p) => match(p.at, LIMIT.exit).map((h) => ({ ...h, place: p }))).sort((a, b) => a.mi - b.mi);
  const out: Along[] = [];
  for (const place of mergePlaces(found.filter((p) => p.kind !== 'exit'))) {
    match(place.at, LIMIT[place.kind]).forEach(({ mi, off }, n) => {
      let exit: string | null = null;
      if (place.kind !== 'rest' || off > 0.25) {
        let best = Math.max(0.8, off + 0.6);
        for (const x of exits) {
          if (x.mi < mi - 1.5) continue;
          if (x.mi > mi + 1.5) break;
          const d = distanceMi(x.place.at, place.at);
          if (d >= best) continue;
          best = d;
          const road = roadAt(route, x.mi);
          exit = /^[A-Z]{1,2}-\d/.test(road) ? `${road} exit ${x.place.ref}` : `Exit ${x.place.ref}`;
        }
      }
      out.push({ key: `${place.id}${n ? `/${n}` : ''}`, place, mi, off, exit });
    });
  }
  return out.sort((a, b) => a.mi - b.mi || a.off - b.off);
}

export type Span = [fromMi: number, toMi: number];

/** Stretches of the route no earlier search covered. */
export function uncovered(route: Route, lines: LngLat[][], from = 0): Span[] {
  const searched = lines.filter((l) => l.length > 1).map((coords) => {
    const mi = [0];
    for (let i = 1; i < coords.length; i++) mi.push(mi[i - 1] + distanceMi(coords[i - 1], coords[i]));
    const box = coords.reduce((b, [x, y]) => [Math.min(b[0], x), Math.min(b[1], y), Math.max(b[2], x), Math.max(b[3], y)], [180, 90, -180, -90]);
    return { box, match: makeMatcher({ ...route, coords, mi }) };
  });
  const out: Span[] = [];
  const n = Math.max(1, Math.ceil(route.miles - from));
  const step = (route.miles - from) / n;
  let k = 1;
  for (let i = 0; i < n; i++) {
    const mi = from + (i + 0.5) * step;
    while (k < route.mi.length - 1 && route.mi[k] < mi) k++;
    const u = route.mi[k] > route.mi[k - 1] ? (mi - route.mi[k - 1]) / (route.mi[k] - route.mi[k - 1]) : 0;
    const [a, b] = [route.coords[k - 1], route.coords[k]];
    const p: LngLat = [a[0] + (b[0] - a[0]) * u, a[1] + (b[1] - a[1]) * u];
    if (searched.some(({ box, match }) => p[0] > box[0] - 0.03 && p[0] < box[2] + 0.03 && p[1] > box[1] - 0.03 && p[1] < box[3] + 0.03 && match(p, 0.75).length)) continue;
    const last = out[out.length - 1];
    if (last && Math.abs(last[1] - (from + i * step)) < 1e-6) last[1] = from + (i + 1) * step;
    else out.push([from + i * step, from + (i + 1) * step]);
  }
  // Each search reaches 2 miles to the side, so a gap this short is already covered
  return out.filter(([a, b]) => b - a > 1.5);
}

/** Splits stretches into searches the server can handle, starting with what's ahead of you. */
export const sections = (spans: Span[], size = 100): Span[] => spans.flatMap(([a, b]) => {
  const n = Math.max(1, Math.ceil((b - a) / size));
  return Array.from({ length: n }, (_, i): Span => [a + ((b - a) * i) / n, a + ((b - a) * (i + 1)) / n]);
});

/** The route line for one search, thinned to within about 300 feet */
export function searchLine(route: Route, [a, b]: Span): LngLat[] {
  const line = slice(route, Math.max(0, a - 0.5), Math.min(route.miles, b + 0.5));
  return simplifyIndexes(line, 0.06).map((i) => [Math.round(line[i][0] * 1e4) / 1e4, Math.round(line[i][1] * 1e4) / 1e4]);
}
