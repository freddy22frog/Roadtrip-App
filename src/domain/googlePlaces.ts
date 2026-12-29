import { regionAt, townNear } from './towns';
import { STATE_NAMES } from './states';
import { zoneFor } from './zones';
import type { TripPlan } from './trips';
import type { LngLat, Place } from './types';

// What Google allows keeping: a place's ID for good, its position for 30 days, and none of its names.
// So a place Google found is named from what you typed, and its position is dropped after 30 days.

export const GOOGLE_KEEP_SEC = 30 * 86400;

export const expired = (p: Place | null, now: number) => !!p?.google && now - p.google.at > GOOGLE_KEEP_SEC;
export const planExpired = (p: { from: Place | null; to: Place | null; stops: TripPlan['stops'] }, now: number) =>
  [p.from, p.to, ...p.stops.map((s) => s.place)].some((x) => expired(x, now));

/** The same place without a position, once it's too old to keep */
export const forget = <P extends Place | null>(p: P, now: number): P => (p && expired(p, now) ? { ...p, lat: 0, lng: 0 } : p);
export const forgetPlan = <T extends { from: Place | null; to: Place | null; stops: TripPlan['stops'] }>(p: T, now: number): T =>
  planExpired(p, now) ? { ...p, from: forget(p.from, now), to: forget(p.to, now), stops: p.stops.map((s) => ({ ...s, place: forget(s.place, now) })) } : p;

/** A place to keep, named by your own words and the town it's in. null outside the US and Canada. */
export function googlePick(typed: string, id: string, at: LngLat, now: number): Place | null {
  const code = regionAt(at);
  if (!code) return null;
  const name = typed.trim().replace(/(^|\s)([a-z])/g, (_m, a: string, b: string) => a + b.toUpperCase());
  const town = townNear(at, 15);
  return {
    name, region: STATE_NAMES[code]?.name ?? code, lat: at[1], lng: at[0], timeZone: zoneFor(code, at[0]),
    ...(town && !name.toLowerCase().includes(town.toLowerCase()) ? { city: town } : {}),
    google: { id, at: now },
  };
}
