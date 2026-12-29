import type { Forecast, LngLat } from '../domain/types';
import { fetchJson, ServiceError } from './http';

// Open-Meteo. Free for non-commercial use: 600 calls a minute and 10,000 a day. A point counts as
// (fields x models / 10) calls, at least 1, so ten fields from three models make 3.
const NAME = 'the weather service';
const FIELDS = 'temperature_2m,soil_temperature_0cm,rain,showers,snowfall,weather_code,visibility,wind_gusts_10m,cape,freezing_level_height';
const BATCH = 45;
export const MAX_DAYS = 16;

/**
 * NOAA's two finest US models, and Open-Meteo's own pick for everywhere and everything else.
 * The US models cover about 3 to 11 days and only around the lower 48. Asked alone, one point outside them fails the whole batch.
 */
const NBM = 'ncep_nbm_conus';
const RRFS = 'ncep_rrfs_conus';
const MODELS = `${NBM},${RRFS},best_match`;
const SHARP_COST = 3;
/** Kept under the 600 a minute. Past it, a very long trip's other routes use the default models at 1 a point. */
const SHARP_PER_MINUTE = 450;
let spent: { at: number; cost: number }[] = [];
/** NBM is tuned against what was measured, so it leads for temperature and wind. RRFS leads for storms, snow and fog. */
const CALIBRATED = [NBM, RRFS, 'best_match'];
const DETAILED = [RRFS, NBM, 'best_match'];

type Nums = (number | null)[];
type Block = { time: number[] } & Record<string, Nums>;
export type OpenMeteoPoint = {
  timezone: string;
  /** Meters */
  elevation?: number;
  hourly_units: Record<string, string>;
  hourly: Block;
};

/** With several models answering, columns are named "snowfall_ncep_rrfs_conus". With one, just "snowfall". */
function column(block: Block, key: string, order: string[]): Nums {
  const from = [...order.map((m) => block[`${key}_${m}`]), block[key]].filter(Boolean);
  return block.time.map((_, i) => from.find((c) => c[i] !== null && c[i] !== undefined)?.[i] ?? null);
}
const unitOf = (units: Record<string, string>, key: string) => units[key] ?? DETAILED.map((m) => units[`${key}_${m}`]).find((u) => u && u !== 'undefined');

export function parsePoint(p: OpenMeteoPoint): Forecast {
  const h = p.hourly;
  if (!h?.time?.length) throw new ServiceError('data', NAME);
  const col = (k: string, order = DETAILED) => column(h, k, order);
  const unit = unitOf(p.hourly_units, 'visibility');
  const perMile = unit === 'ft' ? 5280 : unit === 'm' ? 1609.34 : null;
  const perFoot = unitOf(p.hourly_units, 'freezing_level_height') === 'm' ? 3.281 : 1;
  const showers = col('showers');
  // Showers are reported apart from steady rain
  const rain = col('rain').map((r, i) => (r === null ? null : r + (showers[i] ?? 0)));
  const snow = col('snowfall');
  return {
    timeZone: p.timezone,
    time: h.time,
    temp: col('temperature_2m', CALIBRATED),
    soil: col('soil_temperature_0cm'),
    rain,
    snow,
    // Only used to tell whether anything is falling
    precip: rain.map((r, i) => (r === null ? null : r + (snow[i] ?? 0))),
    code: col('weather_code'),
    vis: col('visibility').map((v) => (v === null || perMile === null ? null : v / perMile)),
    gust: col('wind_gusts_10m', CALIBRATED),
    cape: col('cape'),
    freeze: col('freezing_level_height').map((v) => (v === null ? null : v * perFoot)),
    ...(p.elevation === undefined ? {} : { elev: p.elevation * 3.281 }),
  };
}

/** One point answers with an object, several with a list */
export async function fetchPoints(points: LngLat[], days: number, signal?: AbortSignal): Promise<Forecast[]> {
  const q = [
    `latitude=${points.map((p) => p[1].toFixed(3)).join(',')}`,
    `longitude=${points.map((p) => p[0].toFixed(3)).join(',')}`,
    `hourly=${FIELDS}`,
    'temperature_unit=fahrenheit&wind_speed_unit=mph&precipitation_unit=inch&timeformat=unixtime&timezone=auto',
    `past_days=1&forecast_days=${days}`,
  ].join('&');
  const get = (models: string) => fetchJson<OpenMeteoPoint | OpenMeteoPoint[]>(NAME, `https://api.open-meteo.com/v1/forecast?${q}${models}`, {}, 30000, signal);
  spent = spent.filter((s) => Date.now() - s.at < 60_000);
  const cost = points.length * SHARP_COST;
  let r: OpenMeteoPoint | OpenMeteoPoint[] | undefined;
  if (spent.reduce((a, s) => a + s.cost, 0) + cost <= SHARP_PER_MINUTE) {
    spent.push({ at: Date.now(), cost });
    try {
      r = await get(`&models=${MODELS}`);
    } catch (e) {
      // A model that's renamed or retired is refused. The default models still give a forecast.
      if (!(e instanceof ServiceError && e.status === 400)) throw e;
    }
  }
  r ??= await get('');
  const list = Array.isArray(r) ? r : [r];
  if (list.length !== points.length) throw new ServiceError('data', NAME);
  return list.map(parsePoint);
}

/** Forecasts are reused for 30 minutes and shared by points within about 4 miles, to stay well under the daily limit. */
const MAX_AGE_MS = 30 * 60 * 1000;
const cache = new Map<string, { at: number; days: number; f: Forecast }>();
const cell = (p: LngLat) => `${Math.round(p[1] * 20)},${Math.round(p[0] * 20)}`;
export const clearForecasts = () => { cache.clear(); spent = []; };

export async function getForecasts(points: LngLat[], days: number, signal?: AbortSignal): Promise<Forecast[]> {
  const want = Math.max(1, Math.min(MAX_DAYS, days));
  const fresh = (p: LngLat) => {
    const c = cache.get(cell(p));
    return c && c.days >= want && Date.now() - c.at < MAX_AGE_MS ? c.f : null;
  };
  const missing = [...new Map(points.filter((p) => !fresh(p)).map((p) => [cell(p), p])).values()];
  // One batch at a time: the service refuses parallel requests
  for (let i = 0; i < missing.length; i += BATCH) {
    const b = missing.slice(i, i + BATCH);
    (await fetchPoints(b, want, signal)).forEach((f, k) => cache.set(cell(b[k]), { at: Date.now(), days: want, f }));
  }
  return points.map((p) => {
    const c = cache.get(cell(p));
    if (!c) throw new ServiceError('data', NAME);
    return c.f;
  });
}
