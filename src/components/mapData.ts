import { CLUSTER } from '../domain/camera';
import { boundsOf, slice } from '../domain/geo';
import type { LngLat, Piece, Route, Segment } from '../domain/types';
import type { Theme } from '../theme';
import { riskColor } from '../theme';
import type { Mark } from './marks';

/** One radar picture's tiles. Hidden ones are fetched ahead for the loop. */
export type RadarLayer = { url: string; shown: boolean };
export const RADAR_OPACITY = 0.65;

export type TripMapProps = {
  theme: Theme;
  routes: Route[];
  selected: number;
  segments: Segment[];
  pieces: Piece[];
  focus: number | null;
  stops: LngLat[];
  /** Space covered by the top card and bottom sheet */
  padding: { top: number; bottom: number };
  onPickRoute: (i: number) => void;
  onPickSegment: (i: number) => void;
  onMapError: () => void;
  /** A finger held on the map */
  onHold?: (at: LngLat) => void;
  /** Any tap on the map, including on a route or dot */
  onPressMap?: () => void;
  /** Keeps the map where it is when the chosen place is closed */
  hold?: boolean;
  /** A new value shows the whole route again */
  view?: string;
  /** Found places. Weather labels are hidden while these show. */
  marks?: Mark[];
  onPickMark?: (key: string) => void;
  radar?: RadarLayer[];
  /** Point to center on, such as the chosen place */
  look?: LngLat | null;
  me?: LngLat | null;
  /** A spot you held, marked on the map */
  pin?: LngLat | null;
  /** Keeps these points in view instead of the route */
  frame?: LngLat[] | null;
};
/** Bounds around the points, never so tight that one spot fills the screen */
export function frameBounds(points: LngLat[]): [number, number, number, number] {
  const [w, s, e, n] = boundsOf(points);
  return [w - 0.008, s - 0.006, e + 0.008, n + 0.006];
}
export const MAP_FONT = ['Noto Sans Regular'];
/** Icons show once dots are far enough apart to read them */
export const ICON_ZOOM = 9;
/** How close the map comes to a chosen place */
export const LOOK_ZOOM = 12.5;
export { CLUSTER };

const line = (coordinates: [number, number][], properties: Record<string, unknown>): GeoJSON.Feature => ({
  type: 'Feature', properties, geometry: { type: 'LineString', coordinates },
});

export const alternates = (routes: Route[], selected: number): GeoJSON.FeatureCollection => ({
  type: 'FeatureCollection',
  features: routes.flatMap((r, i) => (i === selected ? [] : [line(r.coords, { index: i })])),
});

export const riskLines = (route: Route, segments: Segment[], theme: Theme): GeoJSON.FeatureCollection => ({
  type: 'FeatureCollection',
  features: segments.map((s, i) => line(slice(route, s.fromMi, s.toMi), { index: i, color: riskColor(theme, s.level) })),
});

/** Up to four weather labels, spread along the route, each taking the riskiest nearby spot. */
export function pickPins(pieces: Piece[], from: number, to: number): Piece[] {
  const range = pieces.filter((p) => p.midMi >= from && p.midMi <= to);
  const n = Math.min(4, range.length);
  return Array.from({ length: n }, (_, i) => {
    const part = range.slice(Math.floor((i * range.length) / n), Math.floor(((i + 1) * range.length) / n));
    const middle = part[Math.floor(part.length / 2)];
    return part.reduce((a, b) => ((b.risk.level ?? -1) > (a.risk.level ?? -1) ? b : a), middle);
  });
}
