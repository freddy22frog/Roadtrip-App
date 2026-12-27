import { expect, it } from 'vitest';
import { routePrice } from '../src/domain/fuelAreas';
import { DEFAULT_VEHICLE, gasStops } from '../src/domain/vehicle';

const car = { ...DEFAULT_VEHICLE, economy: 25, tank: 16 }; // 400 mile range, 320 between fills

it('counts fill-ups after leaving with a full tank', () => {
  expect([0, 320, 321, 640, 641].map((mi) => gasStops(car, mi))).toEqual([0, 0, 1, 1, 2]);
});

it('averages area prices along the route, and says nothing without one', () => {
  const rows = [{ area: 'SCO', product: 'EPMR', price: 3, week: '' }, { area: 'R40', product: 'EPMR', price: 4, week: '' }];
  expect(routePrice(rows, ['CO', 'WY', null], 'regular')).toBe(3.5);
  expect(routePrice(rows, ['CO'], 'diesel')).toBeNull();
});
