import Supercluster from 'supercluster';
import { CLUSTER } from '../domain/camera';
import type { LngLat } from '../domain/types';
import type { Mark } from './marks';

export type Dot =
  | { at: LngLat; mark: Mark }
  | { at: LngLat; id: number; count: string; expand: () => number };

/** Joins dots that would overlap. Zoom is counted the way MapLibre does (see domain/camera.ts). */
export function clusterer(marks: Mark[]) {
  const index = new Supercluster<{ mark: Mark }>({ radius: CLUSTER.radius, maxZoom: CLUSTER.maxZoom, extent: 512 });
  index.load(marks.map((mark) => ({ type: 'Feature', properties: { mark }, geometry: { type: 'Point', coordinates: mark.at } })));
  return (zoom: number): Dot[] =>
    index.getClusters([-180, -85, 180, 85], Math.floor(zoom)).map((f) => {
      const at = f.geometry.coordinates as LngLat;
      if (!('cluster' in f.properties)) return { at, mark: f.properties.mark };
      const { cluster_id: id, point_count_abbreviated: count } = f.properties;
      return { at, id, count: String(count), expand: () => index.getClusterExpansionZoom(id) };
    });
}
