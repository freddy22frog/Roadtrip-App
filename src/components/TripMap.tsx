import { Camera, type CameraRef, GeoJSONSource, Layer, Map, Marker } from '@maplibre/maplibre-react-native';
import { useEffect, useMemo, useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { boundsOf, slice } from '../domain/geo';
import type { LngLat } from '../domain/types';
import { alternates, CLUSTER, markPoints, pickPins, riskLines, type TripMapProps } from './mapData';
import { Pin } from './Pin';

const USA: [number, number, number, number] = [-124, 26, -68, 49];

export function TripMap(p: TripMapProps) {
  const camera = useRef<CameraRef>(null);
  const [ready, setReady] = useState(false);
  const route = p.routes[p.selected] as (typeof p.routes)[number] | undefined;
  const seg = p.focus === null ? null : p.segments[p.focus];
  const from = seg?.fromMi ?? 0;
  const to = seg?.toMi ?? route?.miles ?? 0;
  const { top, bottom } = p.padding;

  const { look } = p;
  useEffect(() => {
    if (!ready || !route || look) return;
    const bounds = boundsOf(from === 0 && to === route.miles ? p.routes.flatMap((r) => r.coords) : slice(route, from, to));
    camera.current?.fitBounds(bounds, { duration: 500, easing: 'ease', padding: { top: top + 36, bottom: bottom + 36, left: 48, right: 48 } });
  }, [ready, route, p.routes, from, to, top, bottom, look]);
  useEffect(() => {
    if (ready && !route) camera.current?.fitBounds(USA, { duration: 0, padding: { top, bottom, left: 12, right: 12 } });
  }, [ready, route, top, bottom]);

  useEffect(() => {
    if (ready && look) camera.current?.flyTo({ center: look, zoom: 12.5, duration: 500, padding: { top, bottom, left: 0, right: 0 } });
  }, [ready, look, top, bottom]);

  const others = useMemo(() => alternates(p.routes, p.selected), [p.routes, p.selected]);
  const colored = useMemo(() => (route ? riskLines(route, p.segments, p.theme) : null), [route, p.segments, p.theme]);
  const pins = useMemo(() => (p.marks ? [] : pickPins(p.pieces, from, to)), [p.marks, p.pieces, from, to]);
  const points = useMemo(() => markPoints(p.marks ?? []), [p.marks]);
  const round = { lineCap: 'round', lineJoin: 'round' } as const;

  return (
    <Map
      style={StyleSheet.absoluteFill}
      mapStyle={p.theme.map}
      androidView="texture"
      logo={false}
      compass={false}
      touchPitch={false}
      attribution
      attributionPosition={{ bottom: bottom + 6, right: 8 }}
      onDidFinishLoadingMap={() => setReady(true)}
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
          {p.marks ? (
            <GeoJSONSource id="marks" data={points} cluster clusterRadius={CLUSTER.radius} clusterMaxZoom={CLUSTER.maxZoom} onPress={(e) => {
              const k = e.nativeEvent.features[0]?.properties?.key;
              if (typeof k === 'string') p.onPickMark?.(k);
              else {
                const g = e.nativeEvent.features[0]?.geometry;
                if (g?.type === 'Point') camera.current?.flyTo({ center: g.coordinates as LngLat, zoom: CLUSTER.maxZoom, duration: 500 });
              }
            }}>
              <Layer id="marks-dot" type="circle" style={{ circleRadius: ['case', ['has', 'point_count'], 9, ['get', 'on'], 11, 7], circleColor: ['case', ['boolean', ['get', 'on'], false], p.theme.act, p.theme.sheet], circleStrokeWidth: 2.500, circleStrokeColor: ['case', ['boolean', ['get', 'on'], false], p.theme.halo, p.theme.ink] }} />
            </GeoJSONSource>
          ) : null}
          {p.me ? <Marker id="me" lngLat={p.me} anchor="center"><View accessibilityLabel="You are here" style={[s.dot, { backgroundColor: p.theme.act, borderColor: p.theme.halo, width: 24, height: 24, borderRadius: 12 }]} /></Marker> : null}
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
    </Map>
  );
}
const s = StyleSheet.create({ dot: { width: 20, height: 20, borderRadius: 10, borderWidth: 3 }, stop: { width: 17, height: 17, borderRadius: 9, borderWidth: 4 } });
