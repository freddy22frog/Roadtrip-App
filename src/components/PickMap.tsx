import { useRef, useState } from 'react';
import { StyleSheet, useWindowDimensions, View } from 'react-native';
import MapView, { PROVIDER_GOOGLE } from 'react-native-maps';
import { GOOGLE_ZOOM, latLng, lngLat, zoomOf } from '../domain/camera';
import { NIGHT_STYLE } from './nightStyle';
import type { PickMapProps } from './pickMapData';

/** A plain map that reports what's at its middle. A tap moves there. */
export function PickMap(p: PickMapProps) {
  const map = useRef<MapView>(null);
  const [width, setWidth] = useState(useWindowDimensions().width);
  return (
    <View style={StyleSheet.absoluteFill} onLayout={(e) => setWidth(e.nativeEvent.layout.width)}>
      <MapView ref={map} provider={PROVIDER_GOOGLE} style={StyleSheet.absoluteFill} customMapStyle={p.theme.night ? NIGHT_STYLE : []}
        showsCompass={false} pitchEnabled={false} rotateEnabled={false} toolbarEnabled={false}
        initialCamera={{ center: latLng(p.center), zoom: p.zoom + GOOGLE_ZOOM, heading: 0, pitch: 0 }}
        onPress={(e) => map.current?.animateCamera({ center: e.nativeEvent.coordinate }, { duration: 250 })}
        onRegionChangeComplete={(r) => p.onMove(lngLat(r), zoomOf(r, width))} />
    </View>
  );
}
