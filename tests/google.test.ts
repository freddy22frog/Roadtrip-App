import { describe, expect, it } from 'vitest';
import { parseDelay, parsePlace, viaPoints } from '../src/services/google';

describe('google', () => {
  it('takes the delay from the two durations', () => {
    expect(parseDelay({ routes: [{ duration: '3900s', staticDuration: '3600s' }] })).toBe(300);
    expect(parseDelay({ routes: [{ duration: '3500s', staticDuration: '3600s' }] })).toBe(0);
    expect(parseDelay({ routes: [{ duration: '3900s' }] })).toBeNull();
    expect(parseDelay({})).toBeNull();
  });
  it('sends no more than ten points along a route', () => {
    const zig = Array.from({ length: 400 }, (_, i): [number, number] => [-110 + i * 0.02, 40 + (i % 7) * 0.05]);
    const via = viaPoints(zig);
    expect(via).toHaveLength(10);
    expect(viaPoints([[0, 0], [1, 1]])).toEqual([]);
  });
  it('only takes a place at the same spot, and never guesses what is missing', () => {
    const far = { displayName: { text: 'Far' }, location: { latitude: 41, longitude: -105 } };
    const near = { displayName: { text: 'Near' }, location: { latitude: 40.001, longitude: -105 } };
    expect(parsePlace({ places: [far] }, [-105, 40])).toBeNull();
    expect(parsePlace({ places: [far, near] }, [-105, 40])).toMatchObject({ name: 'Near', openNow: null, rating: null, closed: false });
  });
});
