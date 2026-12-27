import * as Location from 'expo-location';
import type { LngLat } from '../domain/types';

export type Where = { at: LngLat } | { problem: 'denied' | 'blocked' | 'off' | 'slow' };

/** Asks once, while the app is open. Nothing is saved or sent anywhere. */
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
