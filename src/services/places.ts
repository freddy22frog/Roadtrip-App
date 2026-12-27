import { STATE_NAMES } from '../domain/states';
import type { Place } from '../domain/types';
import { fetchJson } from './http';

type Result = {
  results?: { name: string; latitude: number; longitude: number; admin1?: string; country_code?: string; timezone?: string }[];
};

/** Splits "Denver, CO" into the part the service can search and the part we filter on. */
export function splitQuery(q: string): { name: string; region: string } {
  const [name, ...rest] = q.split(',');
  return { name: name.trim(), region: rest.join(',').trim().toLowerCase() };
}

export function filterPlaces(r: Result, region: string): Place[] {
  const want = STATE_NAMES[region.toUpperCase()]?.name.toLowerCase() ?? region;
  return (r.results ?? [])
    .filter((x) => x.country_code === 'US' || x.country_code === 'CA')
    .filter((x) => !want || (x.admin1 ?? '').toLowerCase().startsWith(want))
    .slice(0, 8)
    .map((x) => ({
      name: x.name,
      region: x.admin1 ?? '',
      lat: x.latitude,
      lng: x.longitude,
      timeZone: x.timezone ?? 'America/Denver',
    }));
}

export async function searchPlaces(q: string, signal?: AbortSignal): Promise<Place[]> {
  const { name, region } = splitQuery(q);
  if (name.length < 2) return [];
  const r = await fetchJson<Result>('city search',
    `https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(name)}&count=50&language=en&format=json`, {}, 12000, signal);
  return filterPlaces(r, region);
}
