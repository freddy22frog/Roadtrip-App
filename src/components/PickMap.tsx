import { Camera, type CameraRef, Map } from '@maplibre/maplibre-react-native';
import { useRef } from 'react';
import { StyleSheet } from 'react-native';
import type { LngLat } from '../domain/types';
import type { PickMapProps } from './pickMapData';

/** A plain map that reports what's at its middle. A tap moves there. */
export function PickMap(p: PickMapProps) {
  const camera = useRef<CameraRef>(null);
  return (
    <Map style={StyleSheet.absoluteFill} mapStyle={p.theme.map} androidView="texture" logo={false} compass={false} touchPitch={false} touchRotate={false} attribution
      onPress={(e) => camera.current?.easeTo({ center: e.nativeEvent.lngLat as LngLat, duration: 250 })}
      onRegionDidChange={(e) => p.onMove(e.nativeEvent.center as LngLat, e.nativeEvent.zoom)}>
      <Camera ref={camera} initialViewState={{ center: p.center, zoom: p.zoom }} />
    </Map>
  );
}
