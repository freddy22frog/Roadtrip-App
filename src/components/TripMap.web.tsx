// Browser preview only, so the screens can be checked without a phone. The Android app uses TripMap.tsx.
import * as maplibregl from 'maplibre-gl';
import 'maplibre-gl/dist/maplibre-gl.css';
import { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Image } from 'react-native';
import { boundsOf, slice } from '../domain/geo';
import { RADAR_MAX_ZOOM } from '../domain/radar';
import { alternates, CLUSTER, frameBounds, ICON_ZOOM, LOOK_ZOOM, MAP_FONT, pickPins, RADAR_OPACITY, riskLines, type TripMapProps } from './mapData';
import { MARK_ICONS } from './mapIcons';
import { markPoints, nearest } from './marks';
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
  // The route is only framed again if you haven't moved the map since, so resizing keeps your place
  const fitted = useRef('');
  const moved = useRef(false);
  const held = useRef(false);
  useEffect(() => { held.current = !!p.hold; }, [p.hold]);
  const { view = '' } = p;

  useEffect(() => {
    const m = new maplibregl.Map({ container: box.current!, style: p.theme.map, bounds: [-124, 26, -68, 49], attributionControl: false });
    m.on('error', (e) => { console.warn('map', e.error?.message); if (!m.isStyleLoaded()) latest.current.onMapError(); });
    m.addControl(new maplibregl.AttributionControl({ compact: true }), 'bottom-right');
    m.once('idle', () => { const a = box.current?.querySelector('.maplibregl-ctrl-attrib'); a?.classList.remove('maplibregl-compact-show'); a?.removeAttribute('open'); });
    m.on('load', () => {
      const empty = { type: 'FeatureCollection', features: [] } as GeoJSON.FeatureCollection;
      for (const id of ['alternates', 'risk']) m.addSource(id, { type: 'geojson', data: empty });
      const add = (id: string, source: string, color: unknown, width: number) =>
        m.addLayer({ id, source, type: 'line', layout: { 'line-join': 'round' }, paint: { 'line-color': color as string, 'line-width': width } });
      add('alt-case', 'alternates', p.theme.sheet, 8);
      add('alt-line', 'alternates', p.theme.mut, 4.5);
      add('risk-case', 'risk', p.theme.ink, 11);
      add('risk-line', 'risk', ['get', 'color'], 7);
      const [ink, paper] = p.theme.night ? ['light', 'dark'] : ['dark', 'light'];
      for (const [name, file] of Object.entries(MARK_ICONS)) void m.loadImage(Image.resolveAssetSource?.(file)?.uri ?? (file as { uri?: string }).uri ?? String(file)).then((i) => m.addImage(name, i.data, { pixelRatio: 4 })).catch(() => {});
      m.addSource('marks', { type: 'geojson', data: empty, cluster: true, clusterRadius: CLUSTER.radius, clusterMaxZoom: CLUSTER.maxZoom });
      m.addSource('chosen', { type: 'geojson', data: empty });
      m.addLayer({ id: 'marks-dot', source: 'marks', type: 'circle', paint: {
        'circle-radius': ['step', ['zoom'], ['case', ['has', 'point_count'], 12, 7], ICON_ZOOM, 12],
        'circle-color': p.theme.sheet, 'circle-stroke-width': 2.500, 'circle-stroke-color': p.theme.ink } });
      const above = { 'text-allow-overlap': true, 'text-ignore-placement': true, 'icon-allow-overlap': true, 'icon-ignore-placement': true, 'text-font': MAP_FONT };
      m.addLayer({ id: 'marks-count', source: 'marks', type: 'symbol', filter: ['has', 'point_count'], layout: { ...above, 'text-field': ['get', 'point_count_abbreviated'], 'text-size': 13 }, paint: { 'text-color': p.theme.ink } });
      m.addLayer({ id: 'marks-icon', source: 'marks', type: 'symbol', minzoom: ICON_ZOOM, filter: ['!', ['has', 'point_count']], layout: { ...above, 'icon-image': ['concat', ['get', 'icon'], `-${ink}`] } });
      m.addLayer({ id: 'chosen-dot', source: 'chosen', type: 'circle', paint: { 'circle-radius': 16, 'circle-color': p.theme.act, 'circle-stroke-width': 3, 'circle-stroke-color': p.theme.halo } });
      m.addLayer({ id: 'chosen-name', source: 'chosen', type: 'symbol', layout: { ...above, 'icon-image': ['concat', ['get', 'icon'], `-${paper}`], 'text-field': ['get', 'name'], 'text-size': 16, 'text-anchor': 'left', 'text-justify': 'left', 'text-offset': [1.4, 0], 'text-max-width': 8 },
        paint: { 'text-color': p.theme.ink, 'text-halo-color': p.theme.sheet, 'text-halo-width': 2.500 } });
      m.on('moveend', (e) => { if ((e as { originalEvent?: unknown }).originalEvent) moved.current = true; });
      m.on('click', (e) => {
        latest.current.onPressMap?.();
        const near = m.queryRenderedFeatures([[e.point.x - 26, e.point.y - 26], [e.point.x + 26, e.point.y + 26]], { layers: ['marks-dot', 'chosen-dot'] });
        const f = nearest(near, [e.lngLat.lng, e.lngLat.lat]);
        if (f?.properties.key) latest.current.onPickMark?.(f.properties.key);
        else if (f?.geometry.type === 'Point') {
          const center = f.geometry.coordinates as [number, number];
          void (m.getSource('marks') as maplibregl.GeoJSONSource).getClusterExpansionZoom(f.properties.cluster_id).then((zoom) => m.jumpTo({ center, zoom: zoom + 0.2, padding: { ...latest.current.padding, left: 0, right: 0 } }));
        }
      });
      // A right click here, or a held finger on a phone's browser
      m.on('contextmenu', (e) => latest.current.onHold?.([e.lngLat.lng, e.lngLat.lat]));
      // Lets the browser checks find where a dot is on screen
      if (typeof window !== 'undefined') (window as { testMap?: unknown }).testMap = m;
      m.on('click', 'risk-case', (e) => latest.current.onPickSegment(e.features![0].properties.index));
      m.on('click', 'alt-case', (e) => latest.current.onPickRoute(e.features![0].properties.index));
      setMap(m);
    });
    return () => { setMap(null); m.remove(); };
  }, [p.theme]);

  const { radar } = p;
  const drawn = useRef(new Set<string>());
  useEffect(() => {
    if (!map) { drawn.current.clear(); return; }
    const want = new Map((radar ?? []).map((r) => [r.url, r.shown]));
    for (const url of drawn.current) if (!want.has(url)) { map.removeLayer(url); map.removeSource(url); drawn.current.delete(url); }
    for (const [url, shown] of want) {
      if (!drawn.current.has(url)) {
        map.addSource(url, { type: 'raster', tiles: [url], tileSize: 256, maxzoom: RADAR_MAX_ZOOM });
        // Under the route and everything drawn on it
        map.addLayer({ id: url, source: url, type: 'raster' }, 'alt-case');
        drawn.current.add(url);
      }
      map.setPaintProperty(url, 'raster-opacity', shown ? RADAR_OPACITY : 0);
    }
  }, [map, radar]);
  useEffect(() => {
    if (!map || !route) return;
    (map.getSource('alternates') as maplibregl.GeoJSONSource).setData(alternates(p.routes, p.selected));
    (map.getSource('risk') as maplibregl.GeoJSONSource).setData(riskLines(route, p.segments, p.theme));
  }, [map, route, p.routes, p.selected, p.segments, p.theme]);
  // Compared as text, so a redraw or new forecast for the same route leaves the map where you moved it
  const area = useMemo(() => (route ? boundsOf(from === 0 && to === route.miles ? p.routes.flatMap((r) => r.coords) : slice(route, from, to)).join() : ''), [route, p.routes, from, to]);
  const { look } = p;
  const framed = p.frame?.length ? frameBounds(p.frame).join() : '';
  const lastFrame = useRef('');
  useEffect(() => {
    if (!map || look) return;
    const same = lastFrame.current === framed;
    lastFrame.current = framed;
    if (!framed || (same && moved.current)) return;
    moved.current = false;
    map.setPadding({ top: 0, bottom: 0, left: 0, right: 0 });
    map.fitBounds(framed.split(',').map(Number) as [number, number, number, number], { duration: 0, padding: { top: top + 24, bottom: bottom + 24, left: 40, right: 40 } });
  }, [map, framed, top, bottom, look]);
  const { pin } = p;
  useEffect(() => {
    if (!map || !pin) return;
    const e = document.createElement('div');
    e.setAttribute('aria-label', 'Held spot');
    e.style.cssText = `width:18px;height:18px;border-radius:18px;border:6px solid ${p.theme.act};background:#fff`;
    const m = new maplibregl.Marker({ element: e }).setLngLat(pin).addTo(map);
    return () => { m.remove(); };
  }, [map, pin, p.theme]);
  useEffect(() => {
    if (!map) return;
    const key = `${view}|${area}`;
    const same = fitted.current === key;
    fitted.current = key;
    if (look) moved.current = false;
    if (!area || look || framed || (same && (moved.current || held.current))) return;
    moved.current = false;
    const b = area.split(',').map(Number) as [number, number, number, number];
    map.setPadding({ top: 0, bottom: 0, left: 0, right: 0 });
    map.fitBounds(b, { duration: 0, padding: { top: top + 36, bottom: bottom + 36, left: 56, right: 56 } });
  }, [map, area, view, top, bottom, look, framed]);

  useEffect(() => { if (map) for (const id of ['marks', 'chosen']) (map.getSource(id) as maplibregl.GeoJSONSource).setData(markPoints(p.marks ?? [], id === 'chosen')); }, [map, p.marks]);
  useEffect(() => { if (map && look) map.jumpTo({ center: look, zoom: Math.max(LOOK_ZOOM, map.getZoom()), padding: { top, bottom, left: 0, right: 0 } }); }, [map, look, top, bottom]);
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
