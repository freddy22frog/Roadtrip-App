import { describe, expect, it } from 'vitest';
import { isCurrent, parseRadarTime, probeUrl, radarFrames } from '../src/domain/radar';

describe('radar', () => {
  it('reads the newest picture time', () => {
    expect(parseRadarTime({ meta: { valid: '2026-12-29T06:15:00Z' } })).toBe(Date.UTC(2026, 11, 29, 6, 15) / 1000);
    expect(parseRadarTime({ meta: {} })).toBeNull();
    expect(parseRadarTime(null)).toBeNull();
  });
  it('stops calling a picture current after 20 minutes', () => {
    expect(isCurrent(1000, 1000 + 1200)).toBe(true);
    expect(isCurrent(1000, 1000 + 1201)).toBe(false);
  });
  it('lists an hour of pictures, oldest first', () => {
    const f = radarFrames(10000);
    expect(f).toHaveLength(12);
    expect(f[0]).toEqual({ time: 6700, url: 'https://mesonet.agron.iastate.edu/cache/tile.py/1.0.0/nexrad-n0q-900913-m55m/{z}/{x}/{y}.png?t=10000' });
    expect(f[10].url).toContain('-m05m/');
    expect(f[11].url).toContain('/nexrad-n0q-900913/{z}');
    expect(probeUrl(f[11].url)).toContain('/4/3/6.png');
  });
});
