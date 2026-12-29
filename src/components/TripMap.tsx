import { useEffect, useMemo, useRef, useState } from 'react';
import { Image, StyleSheet, useWindowDimensions, View } from 'react-native';
import MapView, { Polyline, PROVIDER_GOOGLE, UrlTile } from 'react-native-maps';
import { corners, GOOGLE_ZOOM, latLng, lngLat, type Region, zoomOf } from '../domain/camera';
import { boundsOf, slice } from '../domain/geo';
import { RADAR_MAX_ZOOM } from '../domain/radar';
import type { LngLat } from '../domain/types';
import { riskColor, type Theme } from '../theme';
import { clusterer } from './clusters';
import { CLUSTER, frameBounds, ICON_ZOOM, LOOK_ZOOM, pickPins, RADAR_OPACITY, type TripMapProps } from './mapData';
import { MARK_ICONS } from './mapIcons';
import type { Mark } from './marks';
import { NIGHT_STYLE } from './nightStyle';
import { Pin } from './Pin';
import { Stamp } from './Stamp';
import { Txt } from './ui';

const USA: [number, number, number, number] = [-124, 26, -68, 49];
const START: Region = { latitude: 39.5, longitude: -96, latitudeDelta: 23, longitudeDelta: 56 };
const CENTER = { x: 0.5, y: 0.5 };

export function TripMap(p: TripMapProps) {
  const map = useRef<MapView>(null);
  const screen = useWindowDimensions();
  const [size, setSize] = useState({ width: screen.width, height: screen.height });
  const [ready, setReady] = useState(false);
  const [zoom, setZoom] = useState(() => zoomOf(START, screen.width));
  const zoomNow = useRef(zoom);
  const route = p.routes[p.selected] as (typeof p.routes)[number] | undefined;
  const seg = p.focus === null ? null : p.segments[p.focus];
  const from = seg?.fromMi ?? 0;
  const to = seg?.toMi ?? route?.miles ?? 0;
  // Google's logo sits inside the padding, so it stays above the panel. Some map is always left to draw on.
  const top = Math.round(Math.min(p.padding.top, size.height * 0.35));
  const bottom = Math.round(Math.max(0, Math.min(p.padding.bottom, size.height - top - 180)));
  const mapPadding = useMemo(() => ({ top, bottom, left: 0, right: 0 }), [top, bottom]);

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
  const fit = (bounds: string, extra: number, side: number, animated = true) =>
    map.current?.fitToCoordinates(corners(bounds.split(',').map(Number) as [number, number, number, number]).map(latLng),
      { animated, edgePadding: { top: extra, bottom: extra, left: side, right: side } });
  useEffect(() => {
    if (!ready || look) return;
    const same = lastFrame.current === framed;
    lastFrame.current = framed;
    if (!framed || (same && moved.current)) return;
    moved.current = false;
    fit(framed, 24, 40);
  }, [ready, framed, top, bottom, look]);
  useEffect(() => {
    if (!ready) return;
    const key = `${view}|${area}`;
    const same = fitted.current === key;
    fitted.current = key;
    if (look) moved.current = false;
    if (!area || look || framed || (same && (moved.current || held.current))) return;
    moved.current = false;
    fit(area, 36, 56);
  }, [ready, area, view, top, bottom, look, framed]);
  useEffect(() => {
    if (ready && !route && !look && !framed) fit(USA.join(), 0, 12, false);
  }, [ready, route, top, bottom, look, framed]);

  useEffect(() => {
    // Never zooms back out from where you were looking
    if (ready && look) map.current?.animateCamera({ center: latLng(look), zoom: Math.max(LOOK_ZOOM, zoomNow.current) + GOOGLE_ZOOM }, { duration: 500 });
  }, [ready, look, top, bottom]);

  const lines = useMemo(() => p.routes.map((r) => r.coords.map(latLng)), [p.routes]);
  const colored = useMemo(() => (route ? p.segments.map((s) => ({ level: s.level, path: slice(route, s.fromMi, s.toMi).map(latLng) })) : []), [route, p.segments]);
  const pins = useMemo(() => (p.marks ? [] : pickPins(p.pieces, from, to)), [p.marks, p.pieces, from, to]);
  const cluster = useMemo(() => clusterer((p.marks ?? []).filter((m) => !m.on)), [p.marks]);
  const whole = Math.floor(zoom);
  const dots = useMemo(() => cluster(whole), [cluster, whole]);
  const chosen = useMemo(() => (p.marks ?? []).filter((m) => m.on), [p.marks]);
  const t = p.theme;

  const tapMark = (key: string) => { p.onPressMap?.(); p.onPickMark?.(key); };

  return (
    <View style={StyleSheet.absoluteFill} onLayout={(e) => setSize(e.nativeEvent.layout)}>
      <MapView
        ref={map}
        provider={PROVIDER_GOOGLE}
        style={StyleSheet.absoluteFill}
        initialRegion={START}
        mapPadding={mapPadding}
        customMapStyle={t.night ? NIGHT_STYLE : []}
        showsCompass={false}
        pitchEnabled={false}
        rotateEnabled={false}
        toolbarEnabled={false}
        showsIndoors={false}
        moveOnMarkerPress={false}
        onMapReady={() => setReady(true)}
        onPress={() => p.onPressMap?.()}
        onPoiClick={() => p.onPressMap?.()}
        onLongPress={(e) => p.onHold?.(lngLat(e.nativeEvent.coordinate))}
        onRegionChangeComplete={(region, details) => {
          zoomNow.current = zoomOf(region, size.width);
          setZoom(zoomNow.current);
          if (details?.isGesture) moved.current = true;
        }}
      >
        {p.radar?.map((r) => (
          <UrlTile key={r.url} urlTemplate={r.url} maximumNativeZ={RADAR_MAX_ZOOM} maximumZ={22} opacity={r.shown ? RADAR_OPACITY : 0} zIndex={0} />
        ))}
        {route ? lines.flatMap((path, i) => (i === p.selected ? [] : [
          <Polyline key={`alt-case-${i}`} coordinates={path} strokeColor={t.sheet} strokeWidth={8} zIndex={1} lineCap="round" lineJoin="round" />,
          <Polyline key={`alt-${i}`} coordinates={path} strokeColor={t.mut} strokeWidth={4.5} zIndex={2} lineCap="round" lineJoin="round" tappable onPress={() => p.onPickRoute(i)} />,
        ])) : null}
        {route ? <Polyline key="risk-case" coordinates={lines[p.selected]} strokeColor={t.ink} strokeWidth={11} zIndex={3} lineCap="round" lineJoin="round" /> : null}
        {colored.map((s, i) => (
          <Polyline key={`risk-${i}`} coordinates={s.path} strokeColor={riskColor(t, s.level)} strokeWidth={7} zIndex={4} lineJoin="round" tappable onPress={() => p.onPickSegment(i)} />
        ))}
        {route ? [route.coords[0], route.coords[route.coords.length - 1]].map((at: LngLat, i) => (
          <Stamp key={`end-${i}-${t.night}`} coordinate={latLng(at)} anchor={CENTER} zIndex={5}>
            <View style={[s.dot, { backgroundColor: t.act, borderColor: t.halo }]} />
          </Stamp>
        )) : null}
        {route ? p.stops.map((at, i) => (
          <Stamp key={`stop-${at.join()}-${i}-${t.night}`} coordinate={latLng(at)} anchor={CENTER} zIndex={5}>
            <View style={[s.stop, { backgroundColor: t.sheet, borderColor: t.ink }]} />
          </Stamp>
        )) : null}
        {route ? pins.map((x) => (
          <Stamp key={`${route.id}-${x.midMi}-${x.eta}-${x.conditions.temp}-${x.risk.level}-${t.night}`} coordinate={latLng(x.at)} anchor={{ x: 0.5, y: 1 }} zIndex={6}>
            <View collapsable={false} style={{ paddingBottom: 8 }}><Pin piece={x} /></View>
          </Stamp>
        )) : null}
        {dots.map((d) => ('mark' in d ? (
          <Dot key={`${d.mark.key}-${zoom >= ICON_ZOOM}-${t.night}`} mark={d.mark} theme={t} icon={zoom >= ICON_ZOOM} onPress={() => tapMark(d.mark.key)} />
        ) : (
          <Stamp key={`group-${d.id}-${d.count}-${t.night}`} coordinate={latLng(d.at)} anchor={CENTER} zIndex={7} onPress={() => {
            p.onPressMap?.();
            const next = Math.min(d.expand(), CLUSTER.maxZoom + 1) + 0.2;
            map.current?.animateCamera({ center: latLng(d.at), zoom: next + GOOGLE_ZOOM }, { duration: 500 });
          }}>
            <View style={s.reach}>
              <View style={[s.group, { backgroundColor: t.sheet, borderColor: t.ink }]}><Txt size={13} weight={800}>{d.count}</Txt></View>
            </View>
          </Stamp>
        )))}
        {chosen.map((m) => (
          <Stamp key={`chosen-${m.key}-${t.night}`} coordinate={latLng(m.at)} anchor={CENTER} zIndex={9} onPress={() => tapMark(m.key)}>
            <View style={[s.chosen, { backgroundColor: t.act, borderColor: t.halo }]}>
              <Image source={MARK_ICONS[`${m.icon}-${t.night ? 'dark' : 'light'}`]} style={s.icon} fadeDuration={0} />
            </View>
          </Stamp>
        ))}
        {chosen.map((m) => (
          <Stamp key={`name-${m.key}-${m.name}-${t.night}`} coordinate={latLng(m.at)} anchor={{ x: 0, y: 0.5 }} zIndex={8}>
            <View style={{ paddingLeft: 22 }}>
              <View style={[s.name, { backgroundColor: t.sheet }]}><Txt size={15} weight={800} numberOfLines={2} maxFontSizeMultiplier={1.2}>{m.name}</Txt></View>
            </View>
          </Stamp>
        ))}
        {p.me ? (
          <Stamp key={`me-${t.night}`} coordinate={latLng(p.me)} anchor={CENTER} zIndex={10}>
            <View accessibilityLabel="You are here" style={[s.dot, { backgroundColor: t.act, borderColor: t.halo, width: 24, height: 24, borderRadius: 12 }]} />
          </Stamp>
        ) : null}
        {p.pin ? (
          <Stamp key="pin" coordinate={latLng(p.pin)} anchor={CENTER} zIndex={10}>
            <View accessibilityLabel="Held spot" style={[s.held, { borderColor: t.act }]} />
          </Stamp>
        ) : null}
      </MapView>
      {/* The route and most places are OpenStreetMap data, which must be credited on any map */}
      <View pointerEvents="none" style={[s.credit, { bottom: bottom + 4, backgroundColor: t.sheet }]}>
        <Txt size={10} maxFontSizeMultiplier={1}>Routes, places © OpenStreetMap</Txt>
      </View>
    </View>
  );
}

function Dot({ mark, theme: t, icon, onPress }: { mark: Mark; theme: Theme; icon: boolean; onPress: () => void }) {
  return (
    <Stamp coordinate={latLng(mark.at)} anchor={CENTER} zIndex={7} onPress={onPress}>
      <View style={s.reach}>
        <View style={[icon ? s.large : s.small, { backgroundColor: t.sheet, borderColor: t.ink }]}>
          {icon ? <Image source={MARK_ICONS[`${mark.icon}-${t.night ? 'light' : 'dark'}`]} style={s.icon} fadeDuration={0} /> : null}
        </View>
      </View>
    </Stamp>
  );
}

const s = StyleSheet.create({
  dot: { width: 20, height: 20, borderRadius: 10, borderWidth: 3 },
  stop: { width: 17, height: 17, borderRadius: 9, borderWidth: 4 },
  held: { width: 30, height: 30, borderRadius: 15, borderWidth: 6, backgroundColor: '#fff' },
  /** Room for a fingertip around a small dot */
  reach: { width: 40, height: 40, alignItems: 'center', justifyContent: 'center' },
  small: { width: 16, height: 16, borderRadius: 8, borderWidth: 2.5 },
  large: { width: 27, height: 27, borderRadius: 14, borderWidth: 2.5, alignItems: 'center', justifyContent: 'center' },
  group: { width: 29, height: 29, borderRadius: 15, borderWidth: 2.5, alignItems: 'center', justifyContent: 'center' },
  chosen: { width: 35, height: 35, borderRadius: 18, borderWidth: 3, alignItems: 'center', justifyContent: 'center' },
  icon: { width: 18, height: 18 },
  name: { maxWidth: 170, borderRadius: 6, paddingHorizontal: 6, paddingVertical: 2 },
  credit: { position: 'absolute', right: 6, borderRadius: 4, paddingHorizontal: 4, opacity: 0.85 },
});
