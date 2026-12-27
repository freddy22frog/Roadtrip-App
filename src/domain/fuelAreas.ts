import type { FuelKind } from './vehicle';

export type Grade = 'regular' | 'mid' | 'premium' | 'diesel';
export const GRADES: { id: Grade; name: string; product: string }[] = [
  { id: 'regular', name: 'Regular', product: 'EPMR' },
  { id: 'mid', name: 'Mid', product: 'EPMM' },
  { id: 'premium', name: 'Premium', product: 'EPMP' },
  { id: 'diesel', name: 'Diesel', product: 'EPD2D' },
];
export const gradeFor = (f: FuelKind): Grade => (f === 'hybrid' || f === 'ev' ? 'regular' : f);

export type AreaPrice = { area: string; product: string; price: number; week: string };

const PADD: Record<string, string> = {
  R1X: 'CT ME MA NH RI VT', R1Y: 'DE DC MD NJ NY PA', R1Z: 'FL GA NC SC VA WV',
  R20: 'IL IN IA KS KY MI MN MO NE ND OH OK SD TN WI', R30: 'AL AR LA MS NM TX', R40: 'CO ID MT UT WY', R5XCA: 'AK AZ HI NV OR WA', R50: 'CA',
};
const NAMES: Record<string, string> = {
  SCA: 'California', SCO: 'Colorado', SFL: 'Florida', SMA: 'Massachusetts', SMN: 'Minnesota', SNY: 'New York', SOH: 'Ohio', STX: 'Texas', SWA: 'Washington',
  R1X: 'New England', R1Y: 'Central Atlantic', R1Z: 'Lower Atlantic', R10: 'East Coast', R20: 'Midwest', R30: 'Gulf Coast', R40: 'Rocky Mountain', R50: 'West Coast', R5XCA: 'West Coast', NUS: 'US',
};

/** EIA areas to try for a state, smallest first. EIA publishes only some states. Empty outside the US. */
export function areasFor(state: string): string[] {
  const region = Object.keys(PADD).find((k) => PADD[k].split(' ').includes(state));
  if (!region) return [];
  const wide = region.startsWith('R1') ? ['R10'] : region === 'R5XCA' ? ['R50'] : [];
  return [`S${state}`, region, ...wide, 'NUS'];
}

/** The average price over the places the route passes. null when none of them has one. */
export function routePrice(rows: AreaPrice[], states: (string | null)[], grade: Grade): number | null {
  const found = states.flatMap((s) => areaPrice(rows, s, grade)?.price ?? []);
  return found.length ? found.reduce((a, b) => a + b, 0) / found.length : null;
}

export function areaPrice(rows: AreaPrice[], state: string | null, grade: Grade): { name: string; price: number; week: string } | null {
  const product = GRADES.find((g) => g.id === grade)!.product;
  for (const area of state ? areasFor(state) : []) {
    const row = rows.find((r) => r.area === area && r.product === product);
    if (row) return { name: NAMES[area] ?? area, price: row.price, week: row.week };
  }
  return null;
}
