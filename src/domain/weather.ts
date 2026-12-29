import type { Conditions, Forecast } from './types';

const HOUR = 3600;
const THUNDER = [95, 96, 99];
const HAIL = [96, 99];
const FREEZING = [56, 57, 66, 67];
/** Storm energy (J/kg) that, with rain falling, we call "storms possible". Our estimate. */
const CAPE_POSSIBLE = 800;

export const NO_DATA: Conditions = {
  temp: null, rain: null, snow: null, vis: null, gust: null,
  storm: 'none', hail: false, ice: false, incomplete: true,
};

/**
 * Conditions at time t. Rain, snow and gusts are reported for the hour that just ended, so they
 * come from the end of the hour you're in. Visibility and storm codes use the worse end of it.
 */
export function conditionsAt(f: Forecast, t: number): Conditions {
  const n = f.time.length;
  if (!n || t < f.time[0] || t > f.time[n - 1]) return NO_DATA;
  let a = Math.floor((t - f.time[0]) / HOUR);
  a = Math.max(0, Math.min(n - 1, a));
  const b = Math.min(n - 1, a + 1);
  const u = Math.min(1, (t - f.time[a]) / HOUR);
  const mix = (v: (number | null)[]) => {
    const x = v[a] ?? null;
    const y = v[b] ?? null;
    return x === null || y === null ? null : x + (y - x) * u;
  };
  const end = (v: (number | null)[]) => v[b] ?? null;
  const temp = mix(f.temp);
  const rain = end(f.rain);
  const snow = end(f.snow);
  const gust = end(f.gust);
  const visA = f.vis[a] ?? null;
  const visB = f.vis[b] ?? null;
  const vis = visA === null || visB === null ? null : Math.min(visA, visB);
  const codeA = f.code[a] ?? null;
  const codeB = f.code[b] ?? null;
  const has = (list: number[]) => [codeA, codeB].some((c) => c !== null && list.includes(c));

  const storm = has(THUNDER)
    ? 'forecast'
    : (end(f.cape) ?? 0) >= CAPE_POSSIBLE && (end(f.precip) ?? 0) > 0 ? 'possible' : 'none';

  // Likely ice: freezing rain, or a freezing surface that got wet in the last 6 hours.
  // Ground temperature stops after about a week, so air temperature stands in for it.
  const surface = mix(f.soil) ?? temp;
  let wet = 0;
  let snowed = 0;
  for (let i = Math.max(0, b - 5); i <= b; i++) {
    wet += f.rain[i] ?? 0;
    snowed += f.snow[i] ?? 0;
  }
  // Past the days with a ground temperature, air that freezes at or below this ground counts too
  const frozenAir = mix(f.soil) === null && f.elev !== undefined && (f.freeze?.[b] ?? null) !== null && f.freeze![b]! <= f.elev;
  const ice = has(FREEZING) || (((surface !== null && surface <= 32) || frozenAir) && (wet >= 0.02 || snowed >= 0.5));

  return {
    temp, rain, snow, vis, gust, storm, hail: has(HAIL), ice,
    incomplete: [temp, rain, snow, vis, gust, codeA, codeB].some((v) => v === null),
  };
}

/** Share of speed lost to weather. The worst condition applies; they don't stack. */
export function slowdown(c: Conditions): number {
  const rain = c.rain ?? 0;
  const snow = c.snow ?? 0;
  const vis = c.vis ?? 10;
  const snowing = snow >= 0.05;
  return Math.max(
    0,
    c.hail || c.storm === 'forecast' ? 0.15 : 0,
    rain >= 0.3 ? 0.12 : rain >= 0.03 ? 0.05 : 0,
    vis < 0.25 && snowing ? 0.4 : vis < 2 ? 0.11 : 0,
    c.ice ? 0.3 : 0,
    snow >= 0.3 ? 0.25 : snowing ? 0.1 : 0,
    (c.gust ?? 0) >= 45 ? 0.05 : 0,
  );
}
