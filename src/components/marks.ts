import { distanceMi } from '../domain/geo';
import { type FoundPlace, placeName } from '../domain/places';
import type { LngLat } from '../domain/types';

export type MarkIcon = 'fuel' | 'stay' | 'rest' | 'potty' | 'food' | 'sight' | 'scenic';
export type Mark = { key: string; at: LngLat; on: boolean; name: string; icon: MarkIcon };

export const placeIcon = (p: FoundPlace): MarkIcon => (p.kind === 'stay' || p.kind === 'rest' || p.kind === 'food' || p.kind === 'sight' ? p.kind : p.kind === 'toilet' ? 'potty' : 'fuel');
export const markOf = (key: string, place: FoundPlace, picked: string | null): Mark => ({ key, at: place.at, on: key === picked, name: placeName(place), icon: placeIcon(place) });

/** The chosen place is drawn on its own, so it never disappears into a numbered dot. */
export const markPoints = (marks: Mark[], on: boolean): GeoJSON.FeatureCollection => ({
  type: 'FeatureCollection',
  features: marks.filter((m) => m.on === on).map(({ key, at, name, icon }) => ({ type: 'Feature', properties: { key, name, icon }, geometry: { type: 'Point', coordinates: at } })),
});
/** A finger covers several dots at once, so take the one closest to where it landed. */
export function nearest<T extends { geometry: GeoJSON.Geometry }>(list: T[], at: LngLat): T | undefined {
  const far = (f: T) => (f.geometry.type === 'Point' ? distanceMi(f.geometry.coordinates as LngLat, at) : Infinity);
  return [...list].sort((a, b) => far(a) - far(b))[0];
}
