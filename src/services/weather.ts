import type { Forecast, LngLat } from '../domain/types';
import { fetchJson, ServiceError } from './http';

// Open-Meteo. Free for non-commercial use, under 10,000 calls a day; each point counts as a call.
const NAME = 'the weather service';
const FIELDS = 'temperature_2m,soil_temperature_0cm,rain,showers,snowfall,precipitation,weather_code,visibility,wind_gusts_10m,cape';
const BATCH = 45;
export const MAX_DAYS = 16;

type Nums = (number | null)[];
export type OpenMeteoPoint = {
  timezone: string;
  hourly_units: Record<string, string>;
  hourly: { time: number[] } & Record<string, Nums>;
};

export function parsePoint(p: OpenMeteoPoint): Forecast {
  const h = p.hourly;
  if (!h?.time?.length) throw new ServiceError('data', NAME);
  const col = (k: string): Nums => h[k] ?? h.time.map(() => null);
  const unit = p.hourly_units.visibility;
  const perMile = unit === 'ft' ? 5280 : unit === 'm' ? 1609.34 : null;
  const showers = col('showers');
  return {
    timeZone: p.timezone,
    time: h.time,
    temp: col('temperature_2m'),
    soil: col('soil_temperature_0cm'),
    // Showers are reported apart from steady rain
    rain: col('rain').map((r, i) => (r === null ? null : r + (showers[i] ?? 0))),
    snow: col('snowfall'),
    precip: col('precipitation'),
    code: col('weather_code'),
    vis: col('visibility').map((v) => (v === null || perMile === null ? null : v / perMile)),
    gust: col('wind_gusts_10m'),
    cape: col('cape'),
  };
}

/** Forecasts are reused for 30 minutes and shared by points within about 4 miles, to stay well under the daily limit. */
const MAX_AGE_MS = 30 * 60 * 1000;
const cache = new Map<string, { at: number; days: number; f: Forecast }>();
const cell = (p: LngLat) => `${Math.round(p[1] * 20)},${Math.round(p[0] * 20)}`;
export const clearForecasts = () => cache.clear();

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
    const q = [
      `latitude=${b.map((p) => p[1].toFixed(3)).join(',')}`,
      `longitude=${b.map((p) => p[0].toFixed(3)).join(',')}`,
      `hourly=${FIELDS}`,
      'temperature_unit=fahrenheit&wind_speed_unit=mph&precipitation_unit=inch&timeformat=unixtime&timezone=auto',
      `past_days=1&forecast_days=${want}`,
    ].join('&');
    const r = await fetchJson<OpenMeteoPoint | OpenMeteoPoint[]>(NAME, `https://api.open-meteo.com/v1/forecast?${q}`, {}, 30000, signal);
    const list = Array.isArray(r) ? r : [r];
    if (list.length !== b.length) throw new ServiceError('data', NAME);
    list.forEach((x, k) => cache.set(cell(b[k]), { at: Date.now(), days: want, f: parsePoint(x) }));
  }
  return points.map((p) => {
    const c = cache.get(cell(p));
    if (!c) throw new ServiceError('data', NAME);
    return c.f;
  });
}
