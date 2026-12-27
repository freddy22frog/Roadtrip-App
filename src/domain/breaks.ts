import type { Restroom } from './restrooms';
import type { Span } from './corridor';

export const BREAK_LIMITS = [60, 90, 120] as const;
export const BREAK_MIN = 15;
/** Arriving a few minutes over the limit isn't worth another stop */
const SLACK_MIN = 5;

export type BreakPlan = {
  /** Where to stop, in driving order */
  breaks: Restroom[];
  /** Stretches longer than the limit with nothing listed, in driving minutes */
  gaps: { fromMi: number; minutes: number }[];
  /** Stretches longer than the limit that haven't been searched, so nothing is planned on them */
  unknown: number;
};

/**
 * Picks restrooms so no stretch of driving is longer than the limit. Each time it takes the farthest good
 * one inside the limit, preferring gas and a listed restroom. Your own stops restart the clock.
 */
export function planBreaks(list: Restroom[], opts: {
  from: number; miles: number; stops: number[]; limitMin: number; missing: Span[];
  /** Driving minutes between two miles */
  minutes: (from: number, to: number) => number;
}): BreakPlan {
  const { from, miles, limitMin, minutes, missing } = opts;
  const out: BreakPlan = { breaks: [], gaps: [], unknown: 0 };
  let last = from;
  for (const target of [...opts.stops.filter((m) => m > from && m < miles).sort((a, b) => a - b), miles]) {
    while (minutes(last, target) > limitMin + SLACK_MIN) {
      const reach = list.filter((r) => r.mi > last + 1 && r.mi < target && minutes(last, r.mi) <= limitMin);
      // A break minutes after the last one helps nobody, unless there's nothing farther
      const score = (r: Restroom) => minutes(last, r.mi) + (r.confirmed ? 10 : 0) + (r.place.kind === 'fuel' ? 5 : 0) - r.off * 2;
      let pick = reach.length ? reach.reduce((a, b) => (score(b) > score(a) ? b : a)) : null;
      if (!pick) {
        const next = list.find((r) => r.mi > last + 1 && r.mi < target);
        const end = next?.mi ?? target;
        if (missing.some(([a, b]) => a < end && b > last)) out.unknown++;
        else out.gaps.push({ fromMi: last, minutes: Math.round(minutes(last, end)) });
        if (!next) break;
        pick = next;
      }
      out.breaks.push(pick);
      last = pick.mi;
    }
    last = target;
  }
  return out;
}
