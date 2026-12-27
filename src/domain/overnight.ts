import { mileAt } from './timeline';
import type { Stop, Timeline } from './types';

/** A stop this long counts as staying the night */
export const OVERNIGHT_MIN = 300;

/**
 * Where the first day ends for someone who drives at most `hours` a day. null when the drive fits,
 * when there's no limit, or when an overnight stop is already planned.
 */
export function nightStop(timeline: Timeline, stopMi: number[], stops: Stop[], hours: number): { mi: number; at: number; nights: number } | null {
  const driving = timeline.driveSec + timeline.weatherSec;
  const limit = hours * 3600;
  if (!limit || driving <= limit || stops.some((s) => s.minutes >= OVERNIGHT_MIN)) return null;
  // Shorter stops along the way don't count as driving
  let at = timeline.depart + limit;
  stops.forEach((s, i) => { if (stopMi[i] !== undefined && stopMi[i] < mileAt(timeline, at)) at += s.minutes * 60; });
  return { mi: mileAt(timeline, at), at, nights: Math.ceil(driving / limit) - 1 };
}
