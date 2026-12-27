import { expect, it } from 'vitest';
import { bestDeparture, type Departure, dayTimes } from '../src/domain/departure';
import { hourOf } from '../src/domain/time';

const zone = 'America/Denver';
// Dec 27, 2026, 10:00 in Denver
const ten = Date.UTC(2026, 11, 27, 17) / 1000;
const at = (hours: number, over: Partial<Departure> = {}): Departure => ({ at: ten + hours * 3600, arrive: 0, worst: 0, badMi: 0, fairMi: 0, weatherSec: 0, ...over });
const hour = (t: number) => hourOf(t, zone);

it('lists the rest of today, and all of a later day', () => {
  const today = dayTimes(ten, ten, zone);
  expect([today.length, hour(today[0]), hour(today[today.length - 1])]).toEqual([28, 10, 23]);
  const next = dayTimes(ten, ten + 86400, zone);
  expect([next.length, hour(next[0])]).toEqual([48, 0]);
});

it('picks the calmest daytime departure, the earliest of equals', () => {
  expect(bestDeparture([at(0, { worst: 3, badMi: 60 }), at(1, { worst: 1 }), at(2), at(3)], hour)?.at).toBe(ten + 7200);
  // Fewer bad miles beats less delay, and a few minutes make no difference
  expect(bestDeparture([at(0, { worst: 2, badMi: 90 }), at(1, { worst: 2, badMi: 20, weatherSec: 900 })], hour)?.at).toBe(ten + 3600);
  expect(bestDeparture([at(0, { weatherSec: 120 }), at(1)], hour)?.at).toBe(ten);
});

it('leaves out the small hours and times with no full forecast', () => {
  expect(bestDeparture([at(13), at(0, { worst: null })], hour)).toBeNull();
});
