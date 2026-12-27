import type { DriveTime } from './setup';
import { dayNumber } from './time';
import type { RiskLevel, Timeline } from './types';

const STEP = 1800;

export type Departure = {
  at: number;
  arrive: number;
  /** Worst risk you'd meet. null when the forecast doesn't cover the whole drive. */
  worst: RiskLevel;
  /** Miles at high or severe risk, and at moderate risk */
  badMi: number;
  fairMi: number;
  weatherSec: number;
};

/** Every half hour of the day `on` falls on, from `first` onward */
export function dayTimes(first: number, on: number, zone: string): number[] {
  const day = dayNumber(on, zone);
  let t = on;
  while (t - STEP >= first && dayNumber(t - STEP, zone) === day) t -= STEP;
  const out: number[] = [];
  for (; dayNumber(t, zone) === day; t += STEP) out.push(t);
  return out;
}

export function rateDeparture(timeline: Timeline): Departure {
  const miles = (test: (level: number) => boolean) => timeline.pieces.reduce((a, p) => (p.risk.level !== null && test(p.risk.level) ? a + p.toMi - p.fromMi : a), 0);
  return {
    at: timeline.depart,
    arrive: timeline.arrive,
    worst: timeline.unknownMi >= 1 ? null : (Math.max(0, ...timeline.pieces.map((p) => p.risk.level ?? 0)) as RiskLevel),
    badMi: miles((l) => l >= 2),
    fairMi: miles((l) => l === 1),
    weatherSec: timeline.weatherSec,
  };
}

/** Hours people usually set out, so the suggestion isn't 2 in the morning */
export const BEST_FROM = 5;
export const BEST_TO = 20;

/** Daytime drivers like to be there by this hour */
export const ARRIVE_BY = 19;

/** The calmest time for how someone likes to drive, and words saying which times were looked at */
export function suggestDeparture(list: Departure[], hourOf: (t: number) => number, sameDay: (d: Departure) => boolean, prefer: DriveTime, arriveHour = hourOf): { best: Departure | null; looked: string } {
  if (prefer === 'night') return { best: bestDeparture(list, hourOf, (h) => h >= 19 || h < 3), looked: 'Looks at 7 PM to 3 AM.' };
  if (prefer === 'day') {
    const early = list.filter((d) => sameDay(d) && arriveHour(d.arrive) < ARRIVE_BY);
    const best = bestDeparture(early, hourOf);
    if (best) return { best, looked: 'Looks for arrival by 7 PM.' };
    return { best: bestDeparture(list, hourOf, (h) => h >= BEST_FROM && h < 10), looked: 'Too long to arrive by 7 PM, so it looks at 5 to 10 AM.' };
  }
  return { best: bestDeparture(list, hourOf), looked: 'Looks at 5 AM to 8 PM.' };
}

/**
 * The calmest time to leave: the lowest worst risk, then the fewest miles of it, then the least delay.
 * Small differences don't count, so the earliest of equals wins. Times with no full forecast are left out.
 */
export function bestDeparture(list: Departure[], hourOf: (t: number) => number, usual: (hour: number) => boolean = (h) => h >= BEST_FROM && h < BEST_TO): Departure | null {
  const rank = (d: Departure) => [d.worst!, Math.round(d.badMi / 10), Math.round(d.fairMi / 30), Math.round(d.weatherSec / 600)];
  const better = (a: Departure, b: Departure) => {
    const [x, y] = [rank(a), rank(b)];
    const i = x.findIndex((v, k) => v !== y[k]);
    return i >= 0 && x[i] < y[i];
  };
  return list.filter((d) => d.worst !== null && usual(hourOf(d.at)))
    .reduce<Departure | null>((a, b) => (!a || better(b, a) ? b : a), null);
}
