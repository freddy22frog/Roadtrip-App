// Google's Places and Routes, only with a services key typed into Settings. That key is never built into the app.
// What comes back is shown and then forgotten: nothing from Google is written to the phone's storage.
import { distanceMi } from '../domain/geo';
import type { LngLat, Route } from '../domain/types';
import { fetchJson, ServiceError } from './http';

/** The key only works for this app, and Google checks these two headers to tell. Neither is secret. */
export const ANDROID_APP = {
  'X-Android-Package': 'app.roadtrip.weather',
  'X-Android-Cert': 'AC8E4E08757902A80447AFE64B11E5DDBAB50ACF',
};
export const googleHeaders = (key: string, fields: string) => ({
  'Content-Type': 'application/json', 'X-Goog-Api-Key': key, 'X-Goog-FieldMask': fields, ...ANDROID_APP,
});

/** Answers are kept in memory for a while, since each kind of request has a small daily limit */
function remember<T>(ms: number) {
  const kept = new Map<string, { at: number; value: T }>();
  return {
    get: (k: string) => { const x = kept.get(k); return x && Date.now() - x.at < ms ? x.value : undefined; },
    set: (k: string, value: T) => { kept.set(k, { at: Date.now(), value }); },
  };
}

/** Ten points spread along the route, which is as many as the cheaper price tier takes */
export function viaPoints(coords: LngLat[]): LngLat[] {
  const n = Math.min(10, coords.length - 2);
  return Array.from({ length: Math.max(0, n) }, (_, i) => coords[Math.round(((i + 1) * (coords.length - 1)) / (n + 1))]);
}

const seconds = (v: unknown) => (typeof v === 'string' && /^\d+(\.\d+)?s$/.test(v) ? Number(v.slice(0, -1)) : null);
export function parseDelay(r: { routes?: { duration?: string; staticDuration?: string }[] }): number | null {
  const a = seconds(r.routes?.[0]?.duration);
  const b = seconds(r.routes?.[0]?.staticDuration);
  return a === null || b === null ? null : Math.max(0, Math.round(a - b));
}

const delays = remember<number>(15 * 60000);

/** Expected traffic delay along our route for one departure */
export async function googleDelay(route: Route, depart: number, key: string, signal?: AbortSignal): Promise<number> {
  const id = `${route.id}/${Math.round(depart / 300)}`;
  const known = delays.get(id);
  if (known !== undefined) return known;
  const point = ([longitude, latitude]: LngLat) => ({ location: { latLng: { latitude, longitude } } });
  const r = await fetchJson<Parameters<typeof parseDelay>[0]>('Google', 'https://routes.googleapis.com/directions/v2:computeRoutes', {
    method: 'POST',
    headers: googleHeaders(key, 'routes.duration,routes.staticDuration'),
    body: JSON.stringify({
      origin: point(route.coords[0]),
      destination: point(route.coords[route.coords.length - 1]),
      // Passing through these keeps Google on the roads we drew
      intermediates: viaPoints(route.coords).map((c) => ({ via: true, ...point(c) })),
      travelMode: 'DRIVE',
      routingPreference: 'TRAFFIC_AWARE',
      // Google refuses a time that has passed, and takes none to mean now
      ...(depart * 1000 > Date.now() + 60000 ? { departureTime: new Date(depart * 1000).toISOString() } : {}),
    }),
  }, 20000, signal);
  const delay = parseDelay(r);
  if (delay === null) throw new ServiceError('data', 'Google');
  delays.set(id, delay);
  return delay;
}

export type PlaceInfo = {
  name: string;
  address: string | null;
  /** null when Google doesn't say */
  openNow: boolean | null;
  hours: string[];
  rating: number | null;
  ratings: number | null;
  phone: string | null;
  website: string | null;
  closed: boolean;
};

type GooglePlace = {
  displayName?: { text?: string };
  formattedAddress?: string;
  location?: { latitude?: number; longitude?: number };
  currentOpeningHours?: { openNow?: boolean; weekdayDescriptions?: string[] };
  rating?: number;
  userRatingCount?: number;
  nationalPhoneNumber?: string;
  websiteUri?: string;
  businessStatus?: string;
};

/** A quarter mile: further off than this is some other place with a similar name */
const SAME_PLACE_MI = 0.25;
export function parsePlace(r: { places?: GooglePlace[] }, at: LngLat): PlaceInfo | null {
  const p = r.places?.find((x) => {
    const { latitude, longitude } = x.location ?? {};
    return latitude !== undefined && longitude !== undefined && distanceMi(at, [longitude, latitude]) <= SAME_PLACE_MI;
  });
  if (!p?.displayName?.text) return null;
  return {
    name: p.displayName.text, address: p.formattedAddress ?? null,
    openNow: p.currentOpeningHours?.openNow ?? null, hours: p.currentOpeningHours?.weekdayDescriptions ?? [],
    rating: p.rating ?? null, ratings: p.userRatingCount ?? null,
    phone: p.nationalPhoneNumber ?? null, website: p.websiteUri ?? null,
    closed: p.businessStatus === 'CLOSED_PERMANENTLY' || p.businessStatus === 'CLOSED_TEMPORARILY',
  };
}

const FIELDS = ['displayName', 'formattedAddress', 'location', 'currentOpeningHours', 'rating', 'userRatingCount', 'nationalPhoneNumber', 'websiteUri', 'businessStatus']
  .map((f) => `places.${f}`).join(',');
const places = remember<PlaceInfo | null>(30 * 60000);

/** What Google knows about a place we found on OpenStreetMap. null when it has none by that name there. */
export async function googlePlace(name: string, at: LngLat, key: string, signal?: AbortSignal): Promise<PlaceInfo | null> {
  const id = `${name}@${at.join()}`;
  const known = places.get(id);
  if (known !== undefined) return known;
  const r = await fetchJson<{ places?: GooglePlace[] }>('Google', 'https://places.googleapis.com/v1/places:searchText', {
    method: 'POST',
    headers: googleHeaders(key, FIELDS),
    body: JSON.stringify({ textQuery: name, pageSize: 3, locationBias: { circle: { center: { latitude: at[1], longitude: at[0] }, radius: 300 } } }),
  }, 15000, signal);
  const info = parsePlace(r, at);
  places.set(id, info);
  return info;
}

export type Suggestion = { placeId: string; main: string; secondary: string };
type Prediction = { placePrediction?: { placeId?: string; structuredFormat?: { mainText?: { text?: string }; secondaryText?: { text?: string } } } };

export const parseSuggestions = (r: { suggestions?: Prediction[] }): Suggestion[] =>
  (r.suggestions ?? []).flatMap(({ placePrediction: p }) => {
    const main = p?.structuredFormat?.mainText?.text;
    return p?.placeId && main ? [{ placeId: p.placeId, main, secondary: p.structuredFormat?.secondaryText?.text ?? '' }] : [];
  });

/** Suggestions while typing. The session ties them to the one place then looked up, which Google bills as one search. */
export async function googleSuggest(input: string, near: LngLat | null, session: string, key: string, signal?: AbortSignal): Promise<Suggestion[]> {
  return parseSuggestions(await fetchJson('Google', 'https://places.googleapis.com/v1/places:autocomplete', {
    method: 'POST',
    headers: googleHeaders(key, 'suggestions.placePrediction.placeId,suggestions.placePrediction.structuredFormat'),
    body: JSON.stringify({
      input, sessionToken: session, includedRegionCodes: ['us', 'ca'],
      ...(near ? { locationBias: { circle: { center: { latitude: near[1], longitude: near[0] }, radius: 50000 } } } : {}),
    }),
  }, 8000, signal));
}

/** Where a place is now. Only its position is asked for, which is the cheapest request. */
export async function googlePosition(placeId: string, key: string, session?: string): Promise<LngLat> {
  const r = await fetchJson<{ location?: { latitude?: number; longitude?: number } }>('Google',
    `https://places.googleapis.com/v1/places/${encodeURIComponent(placeId)}${session ? `?sessionToken=${encodeURIComponent(session)}` : ''}`,
    { headers: googleHeaders(key, 'location') }, 10000);
  const { latitude, longitude } = r.location ?? {};
  if (latitude === undefined || longitude === undefined) throw new ServiceError('data', 'Google');
  return [longitude, latitude];
}
