export type VehicleKind = 'sedan' | 'suv' | 'truck' | 'van' | 'rv' | 'moto' | 'custom';
export type FuelKind = 'regular' | 'mid' | 'premium' | 'diesel' | 'hybrid' | 'ev';

export type Vehicle = {
  id: string;
  name: string;
  kind: VehicleKind;
  fuel: FuelKind;
  /** Miles per gallon, or miles per kWh when electric */
  economy: number;
  /** Gallons, or kWh when electric */
  tank: number;
  /** Price per gallon or kWh. null until you enter one. */
  price: number | null;
  windSensitive: boolean;
};

export const KINDS: Record<VehicleKind, { name: string; mpg: number; tank: number; wind?: boolean }> = {
  sedan: { name: 'Sedan', mpg: 32, tank: 13 },
  suv: { name: 'SUV or crossover', mpg: 27, tank: 14.5 },
  truck: { name: 'Pickup', mpg: 20, tank: 26 },
  van: { name: 'Minivan', mpg: 25, tank: 19 },
  rv: { name: 'RV or towing', mpg: 10, tank: 55, wind: true },
  moto: { name: 'Motorcycle', mpg: 48, tank: 4.5, wind: true },
  custom: { name: 'Custom', mpg: 25, tank: 15 },
};
export const FUELS: Record<FuelKind, string> = { regular: 'Regular', mid: 'Mid-grade', premium: 'Premium', diesel: 'Diesel', hybrid: 'Hybrid', ev: 'Electric' };

/** Typical starting numbers for a vehicle type and fuel. They're estimates to edit, not your car's rating. */
export function preset(kind: VehicleKind, fuel: FuelKind): Pick<Vehicle, 'economy' | 'tank' | 'windSensitive'> {
  const k = KINDS[kind];
  const windSensitive = !!k.wind;
  if (fuel === 'ev') return { economy: Math.round((k.mpg / 8.5) * 10) / 10, tank: kind === 'truck' || kind === 'rv' ? 130 : kind === 'moto' ? 15 : 80, windSensitive };
  return { economy: Math.round(k.mpg * (fuel === 'hybrid' ? 1.4 : 1)), tank: k.tank, windSensitive };
}

export const DEFAULT_VEHICLE: Vehicle = { id: 'default', name: KINDS.suv.name, kind: 'suv', fuel: 'regular', price: null, ...preset('suv', 'regular') };

export function fuelFor(v: Vehicle, miles: number) {
  const used = miles / v.economy;
  return { used, unit: v.fuel === 'ev' ? 'kWh' : 'gal', cost: v.price === null ? null : used * v.price, range: v.economy * v.tank };
}

/** Part of a tank kept in hand before filling up again */
const RESERVE = 0.2;
/** Fill-ups the drive needs, leaving with a full tank */
export const gasStops = (v: Vehicle, miles: number) => Math.max(0, Math.ceil(miles / (fuelFor(v, 0).range * (1 - RESERVE)) - 1e-9) - 1);

export const validVehicle = (v: Vehicle) =>
  v.name.trim().length > 0 && v.economy > 0 && v.tank > 0 && (v.price === null || v.price >= 0) && [v.economy, v.tank, v.price ?? 0].every(Number.isFinite);

export const describe = (v: Vehicle) => `${FUELS[v.fuel]}, ${v.economy} ${v.fuel === 'ev' ? 'mi per kWh' : 'mpg'}, about ${Math.round(v.economy * v.tank)} mi range`;
