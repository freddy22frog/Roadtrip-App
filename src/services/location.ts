import * as Location from 'expo-location';
import { STATE_NAMES } from '../domain/states';
import { regionAt, townNear } from '../domain/towns';
import type { LngLat, Place } from '../domain/types';

export type Where = { at: LngLat } | { problem: 'denied' | 'blocked' | 'off' | 'slow' };

export const WHERE_PROBLEM = {
  denied: 'Location was not allowed.',
  blocked: 'Location is turned off for this app. You can allow it in Android settings.',
  off: "This phone's location is turned off.",
  slow: "Your location couldn't be found. Try again with a clearer view of the sky.",
};

/** A start point at this exact spot, named after the closest town. null outside the US and Canada. */
export function placeHere(at: LngLat): Place | null {
  const town = townNear(at, 15) ?? townNear(at, 90);
  const region = regionAt(at);
  if (!town || !region) return null;
  return { name: `Near ${town}`, region: STATE_NAMES[region]?.name ?? region, lat: at[1], lng: at[0], timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone };
}

/** Asks once, while the app is open. This saves and sends nothing itself. */
export async function whereAmI(): Promise<Where> {
  try {
    const p = await Location.requestForegroundPermissionsAsync();
    if (!p.granted) return { problem: p.canAskAgain ? 'denied' : 'blocked' };
    if (!(await Location.hasServicesEnabledAsync())) return { problem: 'off' };
    const recent = await Location.getLastKnownPositionAsync({ maxAge: 60_000, requiredAccuracy: 1500 });
    const found = recent ?? await Promise.race([
      Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced }),
      new Promise<null>((done) => { setTimeout(() => done(null), 15000); }),
    ]);
    return found ? { at: [found.coords.longitude, found.coords.latitude] } : { problem: 'slow' };
  } catch {
    return { problem: 'slow' };
  }
}
