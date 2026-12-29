import { describe, expect, it } from 'vitest';
import { clusterer } from '../src/components/clusters';
import type { Mark } from '../src/components/marks';
import { corners, latLng, lngLat, zoomOf } from '../src/domain/camera';

const mark = (key: string, lng: number, lat: number): Mark => ({ key, at: [lng, lat], on: false, name: key, icon: 'fuel' });

describe('camera', () => {
  it('counts zoom from the width shown', () => {
    expect(zoomOf({ latitude: 0, longitude: 0, latitudeDelta: 1, longitudeDelta: 360 }, 512)).toBe(0);
    expect(zoomOf({ latitude: 0, longitude: 0, latitudeDelta: 1, longitudeDelta: 45 }, 512)).toBe(3);
  });
  it('turns points into latitude and longitude and back', () => {
    expect(latLng([-105, 40])).toEqual({ latitude: 40, longitude: -105 });
    expect(lngLat(latLng([-105, 40]))).toEqual([-105, 40]);
    expect(corners([1, 2, 3, 4])).toEqual([[1, 2], [3, 4]]);
  });
});

describe('clusterer', () => {
  const at = clusterer([mark('a', -105, 40), mark('b', -105.001, 40), mark('c', -100, 40)]);
  it('joins dots that would overlap', () => {
    const dots = at(6);
    expect(dots).toHaveLength(2);
    const group = dots.find((d) => !('mark' in d));
    expect(group && 'count' in group && group.count).toBe('2');
    expect(group && 'expand' in group && group.expand()).toBeGreaterThan(6);
  });
  it('shows every dot when zoomed in', () => {
    expect(at(14).map((d) => ('mark' in d ? d.mark.key : '')).sort()).toEqual(['a', 'b', 'c']);
  });
});
