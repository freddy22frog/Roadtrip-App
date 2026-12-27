import { expect, it } from 'vitest';
import { suggestDeparture, type Departure } from '../src/domain/departure';
import { nightStop } from '../src/domain/overnight';
import { chipsFor, offeredStops, rewardBrands, starsFrom, stopsFor } from '../src/domain/setup';
import type { Stop, Timeline } from '../src/domain/types';

it('turns chips into brands and keeps favorites that have no chip', () => {
  expect(starsFrom(['Pilot / Flying J', 'Shell'], ['Exxon', "Love's"])).toEqual(['Exxon', 'Pilot', 'Flying J', 'Shell']);
  // Only half of a pair was a favorite: leaving the chip off doesn't drop it
  expect(starsFrom([], ['Pilot'])).toEqual(['Pilot']);
  expect(chipsFor(['Pilot', 'Flying J', 'TA'])).toEqual(['Pilot / Flying J']);
  expect(rewardBrands(["Love's Connect", 'Walmart+'])).toEqual(['Murphy USA', "Love's"]);
});

it('offers the stops that come with a membership first', () => {
  expect(stopsFor('Walmart+')).toEqual(['Murphy USA']);
  expect(stopsFor('Costco')).toEqual(['Costco']);
  expect(offeredStops([], [])).not.toContain('Costco');
  expect(offeredStops(['Costco', "Love's Connect"], [])[0]).toBe("Love's");
  expect(offeredStops(['Costco'], [])[0]).toBe('Costco');
});

// 20 hours of driving at 50 mph, leaving at time 0
const road = (stopSec = 0): Timeline => ({
  depart: 0, arrive: 72000 + stopSec, driveSec: 72000, weatherSec: 0,
  clockMi: stopSec ? [0, 100, 100, 1000] : [0, 1000], clockAt: stopSec ? [0, 7200, 7200 + stopSec, 72000 + stopSec] : [0, 72000],
}) as unknown as Timeline;
const stop = (minutes: number) => ({ id: 's', minutes, place: {} }) as unknown as Stop;

it('finds where the first day of driving ends', () => {
  expect(nightStop(road(), [], [], 8)).toEqual({ mi: 400, at: 28800, nights: 2 });
  // An hour parked isn't an hour driven
  expect(nightStop(road(3600), [100], [stop(60)], 8)?.mi).toBeCloseTo(400);
  expect(nightStop(road(), [], [], 0)).toBeNull();
  expect(nightStop(road(), [], [], 24)).toBeNull();
  expect(nightStop(road(), [500], [stop(600)], 8)).toBeNull();
});

const hour = (t: number) => Math.floor(t / 3600) % 24;
const leave = (h: number, drive = 4, worst: Departure['worst'] = 0): Departure => ({ at: h * 3600, arrive: (h + drive) * 3600, worst, badMi: 0, fairMi: 0, weatherSec: 0 });
const sameDay = (d: Departure) => d.arrive < 86400;

it('suggests a time that fits how you like to drive', () => {
  const list = [leave(2), leave(6, 4, 1), leave(9), leave(17), leave(21)];
  expect(suggestDeparture(list, hour, sameDay, 'any').best?.at).toBe(9 * 3600);
  expect(suggestDeparture(list, hour, sameDay, 'night').best?.at).toBe(2 * 3600);
  expect(suggestDeparture([leave(6, 4, 1), leave(17)], hour, sameDay, 'day').best?.at).toBe(6 * 3600);
  const far = suggestDeparture([leave(6, 20), leave(14, 20)], hour, sameDay, 'day');
  expect([far.best?.at, far.looked]).toEqual([6 * 3600, 'Too long to arrive by 7 PM, so it looks at 5 to 10 AM.']);
});
