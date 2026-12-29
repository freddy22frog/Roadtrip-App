import { useEffect, useState } from 'react';
import { type MapMarkerProps, Marker } from 'react-native-maps';

/**
 * A marker drawn from React views. Android redraws it from scratch for as long as it "tracks" them, which is
 * slow with many markers, so it stops once drawn. Change the key to draw it again.
 */
export function Stamp(p: MapMarkerProps) {
  const [fresh, setFresh] = useState(true);
  useEffect(() => {
    const timer = setTimeout(() => setFresh(false), 800);
    return () => clearTimeout(timer);
  }, []);
  return <Marker {...p} tracksViewChanges={fresh} />;
}
