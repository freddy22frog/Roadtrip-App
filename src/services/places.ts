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

const STATES: Record<string, string> = Object.fromEntries(
  'AL Alabama|AK Alaska|AZ Arizona|AR Arkansas|CA California|CO Colorado|CT Connecticut|DE Delaware|DC District of Columbia|FL Florida|GA Georgia|HI Hawaii|ID Idaho|IL Illinois|IN Indiana|IA Iowa|KS Kansas|KY Kentucky|LA Louisiana|ME Maine|MD Maryland|MA Massachusetts|MI Michigan|MN Minnesota|MS Mississippi|MO Missouri|MT Montana|NE Nebraska|NV Nevada|NH New Hampshire|NJ New Jersey|NM New Mexico|NY New York|NC North Carolina|ND North Dakota|OH Ohio|OK Oklahoma|OR Oregon|PA Pennsylvania|RI Rhode Island|SC South Carolina|SD South Dakota|TN Tennessee|TX Texas|UT Utah|VT Vermont|VA Virginia|WA Washington|WV West Virginia|WI Wisconsin|WY Wyoming'
    .split('|').map((s) => [s.slice(0, 2).toLowerCase(), s.slice(3).toLowerCase()]),
);

export function filterPlaces(r: Result, region: string): Place[] {
  const want = STATES[region] ?? region;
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
