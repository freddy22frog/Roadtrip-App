import * as maplibregl from 'maplibre-gl';
import { useEffect, useRef } from 'react';
import type { PickMapProps } from './pickMapData';

/** The browser preview's version of PickMap */
export function PickMap(p: PickMapProps) {
  const box = useRef<HTMLDivElement>(null);
  const latest = useRef(p);
  useEffect(() => { latest.current = p; });
  useEffect(() => {
    const { theme, center, zoom } = latest.current;
    const m = new maplibregl.Map({ container: box.current!, style: theme.map, center, zoom, dragRotate: false });
    m.on('click', (e) => m.jumpTo({ center: e.lngLat }));
    m.on('moveend', () => { const c = m.getCenter(); latest.current.onMove([c.lng, c.lat], m.getZoom()); });
    return () => m.remove();
  }, []);
  return <div ref={box} style={{ position: 'absolute', inset: 0 }} />;
}
