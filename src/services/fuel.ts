import { distanceMi } from '../domain/geo';
import type { LngLat } from '../domain/types';
import { fetchJson } from './http';

export type FuelStation = {
  name: string;
  at: LngLat;
  prices: { label: string; price: number; updated: string | null }[];
};
export type FuelResult = { stations: FuelStation[]; sample: string };

const RADIUS_M = 10000;

type HereStation = {
  name?: string; brand?: string; position?: { lat: number; lng: number };
  prices?: { price: number; fuelType: number | string; unit?: string; currency?: string; modified?: string }[];
};

export function parseHere(r: { stations?: HereStation[] }): FuelStation[] {
  return (r.stations ?? []).filter((s) => s.position).map((s) => ({
    name: s.name ?? s.brand ?? 'Unnamed station',
    at: [s.position!.lng, s.position!.lat],
    // Type numbers are shown as sent: HERE's US list hasn't been confirmed yet
    prices: (s.prices ?? []).map((p) => ({ label: `Type ${p.fuelType}`, price: p.price, updated: p.modified ?? null })),
  }));
}

export async function hereStations(at: LngLat, key: string): Promise<FuelResult> {
  const r = await fetchJson<{ stations?: HereStation[] }>('HERE',
    `https://fuel.hereapi.com/v3/stations?in=${encodeURIComponent(`circle:${at[1].toFixed(5)},${at[0].toFixed(5)};r=${RADIUS_M}`)}&limit=20&apiKey=${encodeURIComponent(key)}`);
  return { stations: parseHere(r), sample: JSON.stringify(r.stations?.[0] ?? r, null, 1).slice(0, 1500) };
}

type GooglePlace = {
  displayName?: { text: string }; location?: { latitude: number; longitude: number };
  fuelOptions?: { fuelPrices?: { type: string; price: { units?: string; nanos?: number }; updateTime?: string }[] };
};
const GOOGLE_LABEL: Record<string, string> = { REGULAR_UNLEADED: 'Regular', MIDGRADE: 'Mid', PREMIUM: 'Premium', DIESEL: 'Diesel' };

export function parseGoogle(r: { places?: GooglePlace[] }): FuelStation[] {
  return (r.places ?? []).filter((p) => p.location).map((p) => ({
    name: p.displayName?.text ?? 'Unnamed station',
    at: [p.location!.longitude, p.location!.latitude],
    prices: (p.fuelOptions?.fuelPrices ?? []).filter((f) => GOOGLE_LABEL[f.type]).map((f) => ({
      label: GOOGLE_LABEL[f.type],
      price: Number(f.price.units ?? 0) + (f.price.nanos ?? 0) / 1e9,
      updated: f.updateTime ?? null,
    })),
  }));
}

/** Google's terms: results may not be stored or drawn on our map, so they only appear in the test list. */
export async function googleStations(at: LngLat, key: string): Promise<FuelResult> {
  const r = await fetchJson<{ places?: GooglePlace[] }>('Google', 'https://places.googleapis.com/v1/places:searchNearby', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'X-Goog-Api-Key': key,
      'X-Goog-FieldMask': 'places.displayName,places.location,places.fuelOptions',
    },
    body: JSON.stringify({
      includedTypes: ['gas_station'],
      maxResultCount: 20,
      locationRestriction: { circle: { center: { latitude: at[1], longitude: at[0] }, radius: RADIUS_M } },
    }),
  });
  return { stations: parseGoogle(r), sample: JSON.stringify(r.places?.[0] ?? r, null, 1).slice(0, 1500) };
}

export type FuelMatch = { name: string; here: FuelStation | null; google: FuelStation | null };

/** Pairs stations from both services that sit within about 400 feet of each other. */
export function matchStations(here: FuelStation[], google: FuelStation[]): FuelMatch[] {
  const free = new Set(google);
  const rows: FuelMatch[] = here.map((h) => {
    let best: FuelStation | null = null;
    let d = 0.075;
    for (const g of free) {
      const x = distanceMi(h.at, g.at);
      if (x < d) {
        best = g;
        d = x;
      }
    }
    if (best) free.delete(best);
    return { name: h.name, here: h, google: best };
  });
  for (const g of free) rows.push({ name: g.name, here: null, google: g });
  return rows.sort((a, b) => Number(!!b.here && !!b.google) - Number(!!a.here && !!a.google));
}

/** Weekly average gas prices from the US Energy Information Administration. */
export async function eiaAreas(key: string): Promise<{ week: string; areas: { name: string; price: number }[] }> {
  const r = await fetchJson<{ response?: { data?: Record<string, string | number | null>[] } }>('EIA',
    `https://api.eia.gov/v2/petroleum/pri/gnd/data/?api_key=${encodeURIComponent(key)}&frequency=weekly&data[0]=value&facets[product][]=EPMR&sort[0][column]=period&sort[0][direction]=desc&length=60`);
  const rows = r.response?.data ?? [];
  const week = String(rows[0]?.period ?? '');
  const areas = rows.filter((x) => String(x.period) === week && x.value != null)
    .map((x) => ({ name: String(x['area-name'] ?? x.duoarea), price: Number(x.value) }));
  return { week, areas };
}
