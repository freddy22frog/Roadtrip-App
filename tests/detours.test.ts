import { describe, expect, it } from 'vitest';
import byways from '../src/data/byways.json';
import { type Byway, groupStops, nearbyByways, removeDetour, stopName, takeDetour, winterShut } from '../src/domain/detours';
import { distanceMi } from '../src/domain/geo';
import { fromWall } from '../src/domain/time';
import type { LngLat, Place, Route, Stop } from '../src/domain/types';

const Z = 'America/Denver';
// A made-up straight road running east, about 52 miles to the degree here
const coords = Array.from({ length: 101 }, (_, i): LngLat => [-107 + i * 0.02, 41]);
const mi = coords.map((c) => distanceMi(coords[0], c));
const route = { id: '0', name: '', coords, mi, sec: mi.map((m) => m * 60), miles: mi[100], seconds: mi[100] * 60, roads: [], stopMi: [] } as Route;
const way = (id: string, via: LngLat[], winter = false): Byway => ({ id, name: id, road: 'X 1', about: 'x', winter, via });
const loop = way('loop', [[-106.6, 41], [-106.4, 41.2], [-106.2, 41]]);
const place = (at: LngLat, name: string): Place => ({ name, region: '', lng: at[0], lat: at[1], timeZone: Z });
const stop = (name: string, lng: number): Stop => ({ id: name, minutes: 30, place: place([lng, 41], name) });

describe('scenic byways', () => {
  it('lists roads that leave the route, turned to match the direction of travel', () => {
    const far = way('far', [[-106.6, 43], [-106.2, 43]]);
    const same = way('same', [[-106.6, 41], [-106.2, 41]]);
    const [d, ...rest] = nearbyByways(route, [far, same, way('loop', [...loop.via].reverse())], []);
    expect(rest).toEqual([]);
    expect(d.via).toEqual(loop.via);
    expect(d.from).toBeLessThan(d.to);
  });

  it('adds the road as stops of no length, replacing a stop on the skipped stretch', () => {
    const stops = [stop('Early', -106.8), stop('Skipped', -106.4), stop('Late', -105.5)];
    const [d] = nearbyByways(route, [loop], stops);
    const stopMi = stops.map((s) => distanceMi(coords[0], [s.place.lng, s.place.lat]));
    const next = takeDetour(stops, stopMi, d, place);
    expect(next.dropped).toEqual(['Skipped']);
    expect(groupStops(next.stops).map((g) => stopName(g[0]))).toEqual(['Early', 'loop', 'Late']);
    expect(next.stops.filter((s) => s.detour).map((s) => s.minutes)).toEqual([0, 0, 0]);
    expect(nearbyByways(route, [loop], next.stops)[0].taken).toBe(true);
    expect(removeDetour(next.stops, 'loop').map((s) => s.id)).toEqual(['Early', 'Late']);
  });

  it('warns about high roads in winter only', () => {
    const on = (mo: number) => fromWall({ y: 2027, mo, d: 15, h: 12, mi: 0 }, Z);
    expect(winterShut(way('a', loop.via, true), on(1), Z)).toBe(true);
    expect(winterShut(way('a', loop.via, true), on(7), Z)).toBe(false);
    expect(winterShut(loop, on(1), Z)).toBe(false);
  });

  it('has a sound built-in list', () => {
    const all = byways as unknown as Byway[];
    expect(new Set(all.map((b) => b.id)).size).toBe(all.length);
    for (const b of all) {
      expect(b.via.length, b.id).toBeGreaterThan(1);
      for (const [lng, lat] of b.via) expect(lng < -65 && lng > -125 && lat > 25 && lat < 50, b.id).toBe(true);
    }
  });
});
