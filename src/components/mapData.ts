import { slice } from '../domain/geo';
import type { LngLat, Piece, Route, Segment } from '../domain/types';
import type { Theme } from '../theme';
import { riskColor } from '../theme';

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
  /** Found places. Weather labels are hidden while these show. */
  marks?: Mark[];
  onPickMark?: (key: string) => void;
  /** Point to center on, such as the chosen place */
  look?: LngLat | null;
  me?: LngLat | null;
};
export type Mark = { key: string; at: LngLat; on: boolean };

export const markPoints = (marks: Mark[]): GeoJSON.FeatureCollection => ({
  type: 'FeatureCollection',
  features: marks.map((m) => ({ type: 'Feature', properties: { key: m.key, on: m.on }, geometry: { type: 'Point', coordinates: m.at } })),
});
/** Nearby places join into one dot until you zoom in */
export const CLUSTER = { radius: 26, maxZoom: 11 };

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
