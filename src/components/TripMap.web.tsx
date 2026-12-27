// Browser preview only, so the screens can be checked without a phone. The Android app uses TripMap.tsx.
import * as maplibregl from 'maplibre-gl';
import 'maplibre-gl/dist/maplibre-gl.css';
import { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { boundsOf, slice } from '../domain/geo';
import { alternates, CLUSTER, markPoints, pickPins, riskLines, type TripMapProps } from './mapData';
import { Pin } from './Pin';

maplibregl.setWorkerUrl('/maplibre-gl-worker.mjs');

export function TripMap(p: TripMapProps) {
  const box = useRef<HTMLDivElement>(null);
  const latest = useRef(p);
  const [map, setMap] = useState<maplibregl.Map | null>(null);
  const route = p.routes[p.selected];
  const seg = p.focus === null ? null : p.segments[p.focus];
  const from = seg?.fromMi ?? 0;
  const to = seg?.toMi ?? route?.miles ?? 0;
  const { top, bottom } = p.padding;
  useEffect(() => { latest.current = p; });

  useEffect(() => {
    const m = new maplibregl.Map({ container: box.current!, style: p.theme.map, bounds: [-124, 26, -68, 49], attributionControl: false });
    m.on('error', (e) => { console.warn('map', e.error?.message); if (!m.isStyleLoaded()) latest.current.onMapError(); });
    m.addControl(new maplibregl.AttributionControl({ compact: true }), 'top-right');
    m.on('load', () => {
      const empty = { type: 'FeatureCollection', features: [] } as GeoJSON.FeatureCollection;
      for (const id of ['alternates', 'risk']) m.addSource(id, { type: 'geojson', data: empty });
      const add = (id: string, source: string, color: unknown, width: number) =>
        m.addLayer({ id, source, type: 'line', layout: { 'line-join': 'round' }, paint: { 'line-color': color as string, 'line-width': width } });
      add('alt-case', 'alternates', p.theme.sheet, 8);
      add('alt-line', 'alternates', p.theme.mut, 4.5);
      add('risk-case', 'risk', p.theme.ink, 11);
      add('risk-line', 'risk', ['get', 'color'], 7);
      m.addSource('marks', { type: 'geojson', data: empty, cluster: true, clusterRadius: CLUSTER.radius, clusterMaxZoom: CLUSTER.maxZoom });
      m.addLayer({ id: 'marks-dot', source: 'marks', type: 'circle', paint: {
        'circle-radius': ['case', ['has', 'point_count'], 9, ['get', 'on'], 11, 7],
        'circle-color': ['case', ['boolean', ['get', 'on'], false], p.theme.act, p.theme.sheet], 'circle-stroke-width': 2.500,
        'circle-stroke-color': ['case', ['boolean', ['get', 'on'], false], p.theme.halo, p.theme.ink] } });
      m.on('click', 'marks-dot', (e) => { const k = e.features![0].properties.key; if (k) latest.current.onPickMark?.(k); });
      m.on('click', 'risk-case', (e) => latest.current.onPickSegment(e.features![0].properties.index));
      m.on('click', 'alt-case', (e) => latest.current.onPickRoute(e.features![0].properties.index));
      setMap(m);
    });
    return () => { setMap(null); m.remove(); };
  }, [p.theme]);

  useEffect(() => {
    if (!map || !route) return;
    (map.getSource('alternates') as maplibregl.GeoJSONSource).setData(alternates(p.routes, p.selected));
    (map.getSource('risk') as maplibregl.GeoJSONSource).setData(riskLines(route, p.segments, p.theme));
  }, [map, route, p.routes, p.selected, p.segments, p.theme]);
  useEffect(() => {
    if (!map || !route || p.look) return;
    const b = boundsOf(from === 0 && to === route.miles ? p.routes.flatMap((r) => r.coords) : slice(route, from, to));
    map.fitBounds(b, { duration: 0, padding: { top: top + 36, bottom: bottom + 36, left: 48, right: 48 } });
  }, [map, route, p.routes, from, to, top, bottom, p.look]);

  useEffect(() => { if (map) (map.getSource('marks') as maplibregl.GeoJSONSource).setData(markPoints(p.marks ?? [])); }, [map, p.marks]);
  useEffect(() => { if (map && p.look) map.jumpTo({ center: p.look, zoom: 12.5 }); }, [map, p.look]);
  const pins = useMemo(() => (p.marks ? [] : pickPins(p.pieces, from, to)), [p.marks, p.pieces, from, to]);
  const els = useMemo(() => pins.map(() => document.createElement('div')), [pins]);
  useEffect(() => {
    if (!map) return;
    const ms = pins.map((x, i) => new maplibregl.Marker({ element: els[i], anchor: 'bottom', offset: [0, -8] }).setLngLat(x.at).addTo(map));
    return () => ms.forEach((m) => m.remove());
  }, [map, pins, els]);
  useEffect(() => {
    if (!map) return;
    const ms = p.stops.map((at) => {
      const e = document.createElement('div');
      e.style.cssText = `width:9px;height:9px;border-radius:9px;border:4px solid ${p.theme.ink};background:${p.theme.sheet}`;
      return new maplibregl.Marker({ element: e }).setLngLat(at).addTo(map);
    });
    return () => ms.forEach((m) => m.remove());
  }, [map, p.stops, p.theme]);
  return <><div ref={box} style={{ position: 'absolute', inset: 0, zIndex: 0, isolation: 'isolate' }} />{pins.map((x, i) => createPortal(<Pin piece={x} />, els[i]))}</>;
}
