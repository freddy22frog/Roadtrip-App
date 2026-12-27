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

/**
 * The calmest time to leave: the lowest worst risk, then the fewest miles of it, then the least delay.
 * Small differences don't count, so the earliest of equals wins. Times with no full forecast are left out.
 */
export function bestDeparture(list: Departure[], hourOf: (t: number) => number): Departure | null {
  const rank = (d: Departure) => [d.worst!, Math.round(d.badMi / 10), Math.round(d.fairMi / 30), Math.round(d.weatherSec / 600)];
  const better = (a: Departure, b: Departure) => {
    const [x, y] = [rank(a), rank(b)];
    const i = x.findIndex((v, k) => v !== y[k]);
    return i >= 0 && x[i] < y[i];
  };
  return list.filter((d) => d.worst !== null && hourOf(d.at) >= BEST_FROM && hourOf(d.at) < BEST_TO)
    .reduce<Departure | null>((a, b) => (!a || better(b, a) ? b : a), null);
}
