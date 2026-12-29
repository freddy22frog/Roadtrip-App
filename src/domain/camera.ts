import type { LngLat } from './types';

/** The part of the world a map shows, as react-native-maps reports it */
export type Region = { latitude: number; longitude: number; latitudeDelta: number; longitudeDelta: number };

/** Google counts zoom with 256-point squares and MapLibre with 512, so the same view is one step higher on Google. */
export const GOOGLE_ZOOM = 1;

/** MapLibre-style zoom of a region drawn this wide in screen points */
export const zoomOf = (r: Region, width: number) => Math.log2((360 * width) / (512 * Math.abs(r.longitudeDelta)));

export const corners = ([w, s, e, n]: [number, number, number, number]): LngLat[] => [[w, s], [e, n]];
export const latLng = ([longitude, latitude]: LngLat) => ({ latitude, longitude });
export const lngLat = (p: { latitude: number; longitude: number }): LngLat => [p.longitude, p.latitude];

/** Nearby places join into one dot until you zoom in */
export const CLUSTER = { radius: 26, maxZoom: 11 };
