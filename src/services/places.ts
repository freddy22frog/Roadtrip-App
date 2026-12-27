import { STATE_NAMES, stateCode } from '../domain/states';
import { zoneFor } from '../domain/zones';
import { looksLikeAddress, parseAddress, parseTown, squash } from '../domain/address';
import { distanceMi } from '../domain/geo';
import { regionAt, searchTowns, townNear } from '../domain/towns';
import type { LngLat, Place } from '../domain/types';
import { fetchJson } from './http';

/** A search result. `detail` is the second line: "Omaha, NE 68102", or the state for a town. */
export type Found = Place & {
  detail: string;
  /** For an address, "123 Main" style, so a match can be told from a near miss */
  house?: string;
};

/**
 * A geocoding service. To add one with a free key (Geocodio, LocationIQ), write another of these and
 * point `suggestFrom` or `addressFrom` at it.
 */
export type Geocoder = { name: string; search: (q: string, near: LngLat | null, signal?: AbortSignal) => Promise<Found[]> };

export const MIN_QUERY = 3;
const COUNTRIES = ['US', 'CA'];

type PhotonFeature = {
  geometry?: { coordinates?: [number, number] };
  properties?: {
    name?: string; housenumber?: string; street?: string; city?: string; district?: string; county?: string;
    state?: string; postcode?: string; countrycode?: string; type?: string; osm_value?: string;
  };
};

const TOWNS = ['city', 'town', 'village', 'hamlet'];

export function parsePhoton(r: { features?: PhotonFeature[] }): Found[] {
  const out = (r.features ?? []).flatMap((f): Found[] => {
    const p = f.properties;
    const at = f.geometry?.coordinates;
    if (!p || !at || !at.every(Number.isFinite) || !COUNTRIES.includes(p.countrycode ?? '')) return [];
    // A whole state or country isn't somewhere you can drive to
    if (p.type === 'state' || p.type === 'country') return [];
    const street = [p.housenumber, p.street].filter(Boolean).join(' ');
    const name = p.name ?? (street || null);
    if (!name) return [];
    const [lng, lat] = at;
    const code = p.state ? stateCode(p.state) : null;
    const region = p.state ?? '';
    const place = { name, lat, lng, region, timeZone: zoneFor(code, lng) };
    if (TOWNS.includes(p.osm_value ?? '') && !p.housenumber) return [{ ...place, detail: region }];
    const city = p.city ?? p.district ?? p.county;
    const where = [city, [code ?? p.state, p.postcode].filter(Boolean).join(' ')].filter(Boolean).join(', ');
    return [{
      ...place, city, house: p.housenumber,
      // A named place keeps its street address on the second line
      detail: p.name && street ? `${street}, ${where}` : where,
    }];
  });
  return unique(out).slice(0, 8);
}

/** The map lists one street in several pieces */
const unique = (list: Found[]) => [...new Map(list.map((p) => [`${p.name}|${p.detail}`.toLowerCase(), p])).values()];

export const photon: Geocoder = {
  name: 'address search',
  async search(q, near, signal) {
    // Rounded, since a nearby area is enough to put close matches first
    const bias = near ? `&lat=${near[1].toFixed(1)}&lon=${near[0].toFixed(1)}` : '';
    return parsePhoton(await fetchJson(this.name, `https://photon.komoot.io/api/?q=${encodeURIComponent(q)}&limit=15&lang=en${bias}`, {}, 8000, signal));
  },
};

type CensusMatch = {
  matchedAddress?: string;
  coordinates?: { x?: number; y?: number };
  addressComponents?: { city?: string; state?: string; zip?: string };
};

const title = (s: string) => s.toLowerCase().replace(/\b[a-z]/g, (c) => c.toUpperCase()).replace(/\b(Ne|Nw|Se|Sw|Po)\b/g, (d) => d.toUpperCase());

export function parseCensus(r: { result?: { addressMatches?: CensusMatch[] } }): Found[] {
  return (r.result?.addressMatches ?? []).flatMap((m): Found[] => {
    const { x, y } = m.coordinates ?? {};
    const c = m.addressComponents;
    const street = m.matchedAddress?.split(',')[0];
    if (!street || !c?.state || !Number.isFinite(x) || !Number.isFinite(y)) return [];
    const city = c.city ? title(c.city) : undefined;
    return [{
      name: title(street), region: STATE_NAMES[c.state]?.name ?? c.state, lat: y!, lng: x!, timeZone: zoneFor(c.state, x!),
      city, house: street.split(' ')[0], detail: [city, [c.state, c.zip].filter(Boolean).join(' ')].filter(Boolean).join(', '),
    }];
  }).slice(0, 5);
}

/** US street addresses only. It needs the city and state, or the ZIP. */
export const census: Geocoder = {
  name: 'US Census address lookup',
  async search(q, _near, signal) {
    return parseCensus(await fetchJson(this.name,
      `https://geocoding.geo.census.gov/geocoder/locations/onelineaddress?address=${encodeURIComponent(q)}&benchmark=Public_AR_Current&format=json`, {}, 15000, signal));
  },
};

type TownResult = {
  results?: { name: string; latitude: number; longitude: number; admin1?: string; country_code?: string; timezone?: string }[];
};

export function parseTowns(r: TownResult, state: string | null): Found[] {
  const want = state ? STATE_NAMES[state].name : null;
  return (r.results ?? [])
    .filter((x) => COUNTRIES.includes(x.country_code ?? '') && (!want || x.admin1 === want))
    .map((x) => ({
      name: x.name, region: x.admin1 ?? '', detail: x.admin1 ?? '', lat: x.latitude, lng: x.longitude,
      timeZone: x.timezone ?? zoneFor(x.admin1 ? stateCode(x.admin1) : null, x.longitude),
    }));
}

/** Town names and ZIP codes, including places too small for the built-in list */
export const towns: Geocoder = {
  name: 'town search',
  async search(q, _near, signal) {
    const { name, state } = parseTown(q);
    return parseTowns(await fetchJson(this.name,
      `https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(name)}&count=50&language=en&format=json`, {}, 8000, signal), state);
  },
};

const suggestFrom = photon;
const addressFrom = census;

/** Towns built into the app, for when there's no signal. For an address, the town it's in. */
export function savedTowns(q: string): Found[] {
  const a = parseAddress(q);
  const town = !a ? q : a.city ? [a.city, a.state].filter(Boolean).join(', ') : a.state ? STATE_NAMES[a.state].name : '';
  return searchTowns(town).map((t) => ({
    name: t.name, region: STATE_NAMES[t.region]?.name ?? t.region, detail: STATE_NAMES[t.region]?.name ?? t.region,
    lat: t.lat, lng: t.lng, timeZone: zoneFor(t.region, t.lng),
  }));
}

export type Search = {
  places: Found[];
  /** Said above the list when the results aren't what was asked for */
  note: string | null;
};

const sameSpot = (a: Found, b: Found) => squash(a.name) === squash(b.name) && distanceMi([a.lng, a.lat], [b.lng, b.lat]) < 15;
const withoutRepeats = (list: Found[]) => list.filter((p, i) => !list.slice(0, i).some((x) => sameSpot(x, p)));

/** Exact town names first, then addresses and named places, then towns that only start that way */
function merge(typed: string, townList: Found[], others: Found[]): Found[] {
  const want = squash(typed);
  const exact = townList.filter((t) => squash(t.name) === want);
  return withoutRepeats([...exact.slice(0, 5), ...others, ...townList]).slice(0, 10);
}

/** A town, ZIP or place name: town search and Photon are asked together */
async function searchNames(q: string, near: LngLat | null, signal?: AbortSignal): Promise<Search> {
  const { name, state } = parseTown(q);
  const region = state ? STATE_NAMES[state].name : null;
  // Photon reads "South Dakota" far better than "SD"
  const asked = region ? `${name}, ${region}` : q;
  const [t, p] = await Promise.allSettled([towns.search(q, near, signal), suggestFrom.search(asked, near, signal)]);
  if (signal?.aborted || (t.status === 'rejected' && p.status === 'rejected')) {
    const saved = savedTowns(q);
    if (signal?.aborted || !saved.length) throw t.status === 'rejected' ? t.reason : new Error('cancelled');
    return { places: saved, note: "Search couldn't be reached. These are towns saved in the app." };
  }
  const found = p.status === 'fulfilled' ? p.value : [];
  const inState = found.filter((x) => x.region === region);
  const places = merge(name, [...(t.status === 'fulfilled' ? t.value : []), ...savedTowns(q)], inState.length ? inState : found);
  // Nothing to show and one service didn't answer isn't the same as nothing there
  const failed = p.status === 'rejected' ? p.reason : t.status === 'rejected' ? t.reason : null;
  if (!places.length && failed) throw failed;
  const onlyTowns = p.status === 'rejected' && !places.some((x) => squash(x.name) === squash(name));
  return { places, note: onlyTowns ? "Only towns are showing. Address and place search couldn't be reached." : null };
}

/** A house number and street: Photon, then the Census once the address is finished */
async function searchAddress(q: string, near: LngLat | null, submit: boolean, signal?: AbortSignal): Promise<Search> {
  let places: Found[] = [];
  let failed: unknown = null;
  try {
    places = await suggestFrom.search(q, near, signal);
  } catch (e) {
    failed = e;
  }
  const a = parseAddress(q)!;
  const exact = places.some((p) => p.house === a.number);
  let note: string | null = null;
  if (submit && !exact && !signal?.aborted) {
    try {
      const found = await addressFrom.search(q, near, signal);
      if (found.length) return { places: unique([...found, ...places]), note: null };
      note = a.state || a.zip ? "That house number wasn't found. These are the closest matches." : 'Add the city and state or ZIP to look up a house number.';
    } catch {
      note = "The house number couldn't be looked up just now. These are the closest matches.";
    }
  }
  if (!failed) return { places, note: places.length ? note : null };
  if (signal?.aborted) throw failed;
  const saved = savedTowns(q);
  if (!saved.length) throw failed;
  return { places: saved, note: "Address search couldn't be reached. These are towns saved in the app, not exact addresses." };
}

/**
 * Suggestions while typing. `submit` means the address is finished (the search key, or a pause after a
 * complete one), which may also ask the Census for a house number the map doesn't have.
 */
export async function searchPlaces(q: string, { near = null, submit = false, signal }: { near?: LngLat | null; submit?: boolean; signal?: AbortSignal } = {}): Promise<Search> {
  const text = q.trim();
  if (text.length < MIN_QUERY) return { places: [], note: null };
  return looksLikeAddress(text) ? searchAddress(text, near, submit, signal) : searchNames(text, near, signal);
}

/** A spot picked on the map, named after the town it's by. null outside the US and Canada. */
export function pinAt(at: LngLat): Found | null {
  const code = regionAt(at);
  if (!code) return null;
  const region = STATE_NAMES[code]?.name ?? code;
  const town = townNear(at, 15);
  return { name: town ? `Pin near ${town}` : 'Dropped pin', region, detail: region, lng: at[0], lat: at[1], timeZone: zoneFor(code, at[0]) };
}

/** The exact time zone for a chosen place. Keeps the estimate when it can't be asked. */
export async function withTimeZone({ house: _h, ...found }: Found, signal?: AbortSignal): Promise<Place> {
  const { detail, ...rest } = found;
  // A town needs no second line beyond its state
  const place: Place = detail && detail !== rest.region ? { ...rest, detail } : rest;
  try {
    const r = await fetchJson<{ timezone?: string }>('weather service',
      `https://api.open-meteo.com/v1/forecast?latitude=${place.lat}&longitude=${place.lng}&timezone=auto&forecast_days=1`, {}, 4000, signal);
    return r.timezone && r.timezone !== 'GMT' ? { ...place, timeZone: r.timezone } : place;
  } catch {
    return place;
  }
}
