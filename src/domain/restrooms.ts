import type { Along, Span } from './corridor';
import { openAt } from './hours';
import { isMemberOnly } from './places';

export type Restroom = Along & {
  /** Driving minutes from where you are, with the detour */
  minutes: number;
  arrive: number;
  confirmed: boolean;
  open: boolean | null;
  /** Driving minutes from this one to the next, when that whole stretch has been searched */
  gap: number | null;
  /** True when nothing more is listed before the destination */
  last: boolean;
};

const OFF_LIMIT = { fuel: 1, charge: 0, rest: 1, toilet: 0.5, stay: 0, food: 0, sight: 0, exit: 0 } as const;
/** Rough minutes to leave the road and reach a place */
const detour = (off: number) => 1 + off * 2;

export type Drive = {
  /** Where you are now */
  mi: number;
  miles: number;
  now: number;
  /** Driving seconds from where you are, without stops */
  drive: (mi: number) => number;
  zone: (mi: number) => string;
  /** Stretches not searched yet */
  missing: Span[];
};

/** Restrooms ahead in driving order, one for each spot. Places listed as closed or without one are left out. */
export function restroomsAhead(list: Along[], d: Drive): Restroom[] {
  const all = list.filter((x) => x.mi > d.mi && x.off <= OFF_LIMIT[x.place.kind] && x.place.toilets !== false && !isMemberOnly(x.place)
    // A rest area with no restroom listed may be only a parking lot
    && (x.place.kind === 'fuel' || x.place.toilets === true)).flatMap((x) => {
    const minutes = d.drive(x.mi) / 60 + detour(x.off);
    const arrive = d.now + minutes * 60;
    const open = openAt(x.place.hours, arrive, d.zone(x.mi));
    return open === false ? [] : [{ ...x, minutes: Math.max(1, Math.round(minutes)), arrive, confirmed: x.place.toilets === true, open, gap: null, last: false }];
  });
  const score = (r: Restroom) => (r.confirmed ? 2 : 0) + (r.open ? 1 : 0) - r.off;
  const out: Restroom[] = [];
  let start = -Infinity;
  for (const r of all) {
    if (r.mi - start > 1) { out.push(r); start = r.mi; } else if (score(r) > score(out[out.length - 1])) out[out.length - 1] = r;
  }
  const searched = (a: number, b: number) => !d.missing.some(([x, y]) => x < b && y > a);
  return out.map((r, i) => {
    const next = out[i + 1];
    const to = next?.mi ?? d.miles;
    return { ...r, last: !next && searched(r.mi, to), gap: searched(r.mi, to) ? Math.round((d.drive(to) - d.drive(r.mi)) / 60) : null };
  });
}

/** Warn when the next chance is this many minutes later */
export const LONG_GAP = 35;
