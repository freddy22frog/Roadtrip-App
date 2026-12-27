import { Camera, type CameraRef, GeoJSONSource, type GeoJSONSourceRef, Images, Layer, Map, type MapRef, Marker } from '@maplibre/maplibre-react-native';
import { useEffect, useMemo, useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { boundsOf, slice } from '../domain/geo';
import type { LngLat } from '../domain/types';
import { alternates, CLUSTER, frameBounds, ICON_ZOOM, LOOK_ZOOM, MAP_FONT, pickPins, riskLines, type TripMapProps } from './mapData';
import { MARK_ICONS } from './mapIcons';
import { markPoints, nearest } from './marks';
import { Pin } from './Pin';

const USA: [number, number, number, number] = [-124, 26, -68, 49];

export function TripMap(p: TripMapProps) {
  const camera = useRef<CameraRef>(null);
  const map = useRef<MapRef>(null);
  const dots = useRef<GeoJSONSourceRef>(null);
  const [ready, setReady] = useState(false);
  const route = p.routes[p.selected] as (typeof p.routes)[number] | undefined;
  const seg = p.focus === null ? null : p.segments[p.focus];
  const from = seg?.fromMi ?? 0;
  const to = seg?.toMi ?? route?.miles ?? 0;
  const { top, bottom } = p.padding;

  const { look } = p;
  // Compared as text, so a redraw or new forecast for the same route leaves the map where you moved it
  const area = useMemo(() => (route ? boundsOf(from === 0 && to === route.miles ? p.routes.flatMap((r) => r.coords) : slice(route, from, to)).join() : ''), [route, p.routes, from, to]);
  // The route is only framed again if you haven't moved the map since, so resizing keeps your place
  const fitted = useRef('');
  const moved = useRef(false);
  const held = useRef(false);
  useEffect(() => { held.current = !!p.hold; }, [p.hold]);
  const { view = '' } = p;
  const framed = p.frame?.length ? frameBounds(p.frame).join() : '';
  const lastFrame = useRef('');
  useEffect(() => {
    if (!ready || look) return;
    const same = lastFrame.current === framed;
    lastFrame.current = framed;
    if (!framed || (same && moved.current)) return;
    moved.current = false;
    camera.current?.fitBounds(framed.split(',').map(Number) as [number, number, number, number], { duration: 500, easing: 'ease', padding: { top: top + 24, bottom: bottom + 24, left: 40, right: 40 } });
  }, [ready, framed, top, bottom, look]);
  useEffect(() => {
    if (!ready) return;
    const key = `${view}|${area}`;
    const same = fitted.current === key;
    fitted.current = key;
    if (look) moved.current = false;
    if (!area || look || framed || (same && (moved.current || held.current))) return;
    moved.current = false;
    const bounds = area.split(',').map(Number) as [number, number, number, number];
    camera.current?.fitBounds(bounds, { duration: 500, easing: 'ease', padding: { top: top + 36, bottom: bottom + 36, left: 56, right: 56 } });
  }, [ready, area, view, top, bottom, look, framed]);
  useEffect(() => {
    if (ready && !route && !look && !framed) camera.current?.fitBounds(USA, { duration: 0, padding: { top, bottom, left: 12, right: 12 } });
  }, [ready, route, top, bottom, look, framed]);

  useEffect(() => {
    if (!ready || !look) return;
    let live = true;
    // Never zooms back out from where you were looking
    void (map.current?.getZoom() ?? Promise.resolve(0)).catch(() => 0).then((z) => {
      if (live) camera.current?.flyTo({ center: look, zoom: Math.max(LOOK_ZOOM, z), duration: 500, padding: { top, bottom, left: 0, right: 0 } });
    });
    return () => { live = false; };
  }, [ready, look, top, bottom]);

  const others = useMemo(() => alternates(p.routes, p.selected), [p.routes, p.selected]);
  const colored = useMemo(() => (route ? riskLines(route, p.segments, p.theme) : null), [route, p.segments, p.theme]);
  const pins = useMemo(() => (p.marks ? [] : pickPins(p.pieces, from, to)), [p.marks, p.pieces, from, to]);
  const points = useMemo(() => markPoints(p.marks ?? [], false), [p.marks]);
  const chosen = useMemo(() => markPoints(p.marks ?? [], true), [p.marks]);
  const ink = p.theme.night ? 'light' : 'dark';
  const paper = p.theme.night ? 'dark' : 'light';
  const round = { lineCap: 'round', lineJoin: 'round' } as const;

  return (
    <Map
      ref={map}
      style={StyleSheet.absoluteFill}
      mapStyle={p.theme.map}
      androidView="texture"
      logo={false}
      compass={false}
      touchPitch={false}
      attribution
      attributionPosition={{ bottom: bottom + 6, right: 8 }}
      onDidFinishLoadingMap={() => setReady(true)}
      onPress={p.onPressMap}
      onLongPress={(e) => p.onHold?.(e.nativeEvent.lngLat as LngLat)}
      onRegionDidChange={(e) => { if (e.nativeEvent.userInteraction) moved.current = true; }}
      onDidFailLoadingMap={p.onMapError}
    >
      <Camera ref={camera} initialViewState={{ bounds: USA, padding: { top, bottom, left: 0, right: 0 } }} />
      {route && colored ? (
        <>
          <GeoJSONSource id="alternates" data={others} onPress={(e) => {
            const i = e.nativeEvent.features[0]?.properties?.index;
            if (typeof i === 'number') p.onPickRoute(i);
          }}>
            <Layer id="alt-case" type="line" style={{ ...round, lineColor: p.theme.sheet, lineWidth: 8 }} />
            <Layer id="alt-line" type="line" style={{ ...round, lineColor: p.theme.mut, lineWidth: 4.500 }} />
          </GeoJSONSource>
          <GeoJSONSource id="risk" data={colored} onPress={(e) => {
            const i = e.nativeEvent.features[0]?.properties?.index;
            if (typeof i === 'number') p.onPickSegment(i);
          }}>
            <Layer id="risk-case" type="line" style={{ ...round, lineColor: p.theme.ink, lineWidth: 11 }} />
            <Layer id="risk-line" type="line" style={{ lineJoin: 'round', lineColor: ['get', 'color'], lineWidth: 7 }} />
          </GeoJSONSource>
          {[route.coords[0], route.coords[route.coords.length - 1]].map((at: LngLat, i) => (
            <Marker key={i} id={`end-${i}`} lngLat={at} anchor="center">
              <View style={[s.dot, { backgroundColor: p.theme.act, borderColor: p.theme.halo }]} />
            </Marker>
          ))}
          {p.stops.map((at, i) => (
            <Marker key={`stop-${at.join()}-${i}`} id={`stop-${i}`} lngLat={at} anchor="center">
              <View style={[s.stop, { backgroundColor: p.theme.sheet, borderColor: p.theme.ink }]} />
            </Marker>
          ))}
          {pins.map((x) => (
            <Marker key={`${route.id}-${x.midMi}-${x.eta}-${p.theme.night}`} id={`pin-${x.midMi}`} lngLat={x.at} anchor="bottom" offset={[0, -8]}>
              <Pin piece={x} />
            </Marker>
          ))}
        </>
      ) : null}
      {p.marks ? (
        <>
          <Images images={MARK_ICONS} />
          <GeoJSONSource ref={dots} id="marks" data={points} cluster clusterRadius={CLUSTER.radius} clusterMaxZoom={CLUSTER.maxZoom} hitbox={TAP} onPress={(e) => {
            const f = nearest(e.nativeEvent.features, e.nativeEvent.lngLat);
            const { key, cluster_id: id } = f?.properties ?? {};
            if (typeof key === 'string') p.onPickMark?.(key);
            else if (typeof id === 'number' && f?.geometry.type === 'Point') {
              const center = f.geometry.coordinates as LngLat;
              void (dots.current?.getClusterExpansionZoom(id) ?? Promise.resolve(CLUSTER.maxZoom + 1)).catch(() => CLUSTER.maxZoom + 1)
                .then((zoom) => camera.current?.flyTo({ center, zoom: zoom + 0.2, duration: 500, padding: { top, bottom, left: 0, right: 0 } }));
            }
          }}>
            <Layer id="marks-dot" type="circle" style={{ circleRadius: ['step', ['zoom'], ['case', ['has', 'point_count'], 12, 7], ICON_ZOOM, 12], circleColor: p.theme.sheet, circleStrokeWidth: 2.500, circleStrokeColor: p.theme.ink }} />
            <Layer id="marks-count" type="symbol" filter={['has', 'point_count']} style={{ textField: ['get', 'point_count_abbreviated'], textFont: MAP_FONT, textSize: 13, textColor: p.theme.ink, textAllowOverlap: true, textIgnorePlacement: true }} />
            <Layer id="marks-icon" type="symbol" minzoom={ICON_ZOOM} filter={['!', ['has', 'point_count']]} style={{ iconImage: ['concat', ['get', 'icon'], `-${ink}`], iconAllowOverlap: true, iconIgnorePlacement: true }} />
          </GeoJSONSource>
          <GeoJSONSource id="chosen" data={chosen} hitbox={EXACT} onPress={(e) => {
            const key = e.nativeEvent.features[0]?.properties?.key;
            if (typeof key === 'string') p.onPickMark?.(key);
          }}>
            <Layer id="chosen-dot" type="circle" style={{ circleRadius: 16, circleColor: p.theme.act, circleStrokeWidth: 3, circleStrokeColor: p.theme.halo }} />
            <Layer id="chosen-name" type="symbol" style={{ iconImage: ['concat', ['get', 'icon'], `-${paper}`], iconAllowOverlap: true, iconIgnorePlacement: true, textField: ['get', 'name'], textFont: MAP_FONT, textSize: 16, textAnchor: 'left', textJustify: 'left', textOffset: [1.4, 0], textMaxWidth: 8, textColor: p.theme.ink, textHaloColor: p.theme.sheet, textHaloWidth: 2.500, textAllowOverlap: true, textIgnorePlacement: true }} />
          </GeoJSONSource>
        </>
      ) : null}
      {p.me ? <Marker id="me" lngLat={p.me} anchor="center"><View accessibilityLabel="You are here" style={[s.dot, { backgroundColor: p.theme.act, borderColor: p.theme.halo, width: 24, height: 24, borderRadius: 12 }]} /></Marker> : null}
      {p.pin ? <Marker id="pin" lngLat={p.pin} anchor="center"><View accessibilityLabel="Held spot" style={[s.held, { borderColor: p.theme.act }]} /></Marker> : null}
    </Map>
  );
}
/** Reach around a fingertip, in screen points */
const TAP = { top: 26, right: 26, bottom: 26, left: 26 };
/** The chosen dot is on top, so a wider reach would cover its neighbors */
const EXACT = { top: 1, right: 1, bottom: 1, left: 1 };
const s = StyleSheet.create({ dot: { width: 20, height: 20, borderRadius: 10, borderWidth: 3 }, stop: { width: 17, height: 17, borderRadius: 9, borderWidth: 4 }, held: { width: 30, height: 30, borderRadius: 15, borderWidth: 6, backgroundColor: '#fff' } });
