import { decodePolyline, distanceMi, simplifyIndexes } from '../domain/geo';
import { pickRoad, routeName, uniqueNames } from '../domain/roads';
import type { Place, RoadStretch, Route } from '../domain/types';
import { fetchJson, ServiceError } from './http';

// Public Valhalla server run by FOSSGIS. Free, about 1 request a second, no uptime promise.
const URL_ = 'https://valhalla1.openstreetmap.de/route';
const NAME = 'the route service';
/** The server refuses trips over 1,500 km in a straight line. */
const MAX_STRAIGHT_MI = 930;

type Maneuver = { street_names?: string[]; time: number; begin_shape_index: number; end_shape_index: number };
type Trip = { legs: { shape: string; maneuvers: Maneuver[] }[]; summary: { time: number; length: number } };
export type ValhallaResponse = { trip?: Trip; alternates?: { trip: Trip }[] };

export function parseTrip(trip: Trip, id: string): Route {
  const leg = trip.legs[0];
  const full = decodePolyline(leg.shape);
  const raw: number[] = [0];
  for (let i = 1; i < full.length; i++) raw.push(raw[i - 1] + distanceMi(full[i - 1], full[i]));
  const total = raw[raw.length - 1];
  if (!(total > 0)) throw new ServiceError('noroute', NAME);
  const scale = trip.summary.length / total;
  const mi = raw.map((x) => x * scale);

  // Each maneuver gives a time; share it over that maneuver's distance.
  const sec = new Array<number>(full.length).fill(0);
  const roads: RoadStretch[] = [];
  let t = 0;
  for (const m of leg.maneuvers) {
    const a = m.begin_shape_index;
    const b = m.end_shape_index;
    const span = mi[b] - mi[a];
    for (let i = a + 1; i <= b; i++) sec[i] = t + (span > 0 ? (m.time * (mi[i] - mi[a])) / span : m.time);
    t += m.time;
    if (b > a) roads.push({ name: pickRoad(m.street_names), fromMi: mi[a], toMi: mi[b] });
  }
  const keep = simplifyIndexes(full, 0.02);
  return {
    id,
    name: routeName(roads, trip.summary.length),
    coords: keep.map((i) => full[i]),
    mi: keep.map((i) => mi[i]),
    sec: keep.map((i) => sec[i]),
    miles: trip.summary.length,
    seconds: t,
    roads,
    stopMi: [],
  };
}

/** Joins separately routed legs into one route, remembering where each stop falls. */
export function joinLegs(legs: Route[]): Route {
  const out: Route = { ...legs[0], coords: [...legs[0].coords], mi: [...legs[0].mi], sec: [...legs[0].sec], roads: [...legs[0].roads], stopMi: [] };
  for (const leg of legs.slice(1)) {
    out.stopMi.push(out.miles);
    const { miles, seconds } = out;
    for (let i = 1; i < leg.coords.length; i++) {
      out.coords.push(leg.coords[i]);
      out.mi.push(leg.mi[i] + miles);
      out.sec.push(leg.sec[i] + seconds);
    }
    out.roads.push(...leg.roads.map((r) => ({ ...r, fromMi: r.fromMi + miles, toMi: r.toMi + miles })));
    out.miles += leg.miles;
    out.seconds += leg.seconds;
  }
  out.name = routeName(out.roads, out.miles);
  return out;
}

export function parseRoutes(r: ValhallaResponse): Route[] {
  if (!r.trip?.legs?.[0]) throw new ServiceError('data', NAME);
  return uniqueNames([r.trip, ...(r.alternates ?? []).map((a) => a.trip)].map((t, i) => parseTrip(t, String(i))));
}

const legs = new Map<string, Route[]>();
const key = (a: Place, b: Place, n: number) => [a.lat, a.lng, b.lat, b.lng, n].join();
const pause = (ms: number) => new Promise((r) => setTimeout(r, ms));

/**
 * With no stops, returns up to three alternates. With stops, each leg is routed on its own, so a long
 * trip works as long as no single leg passes the server's limit.
 */
export async function getRoutes(places: Place[], signal?: AbortSignal): Promise<Route[]> {
  const alternates = places.length === 2 ? 2 : 0;
  const parts: Route[][] = [];
  let asked = false;
  for (let i = 1; i < places.length; i++) {
    const k = key(places[i - 1], places[i], alternates);
    let r = legs.get(k);
    if (!r) {
      // The free server asks for about one request a second
      if (asked) await pause(1000);
      if (signal?.aborted) throw new ServiceError('offline', NAME);
      r = await askLeg(places[i - 1], places[i], alternates, signal);
      asked = true;
      legs.set(k, r);
    }
    parts.push(r);
  }
  return parts.length === 1 ? parts[0] : [joinLegs(parts.map((p) => p[0]))];
}

async function askLeg(from: Place, to: Place, alternates: number, signal?: AbortSignal): Promise<Route[]> {
  if (distanceMi([from.lng, from.lat], [to.lng, to.lat]) > MAX_STRAIGHT_MI) throw new ServiceError('toofar', NAME);
  try {
    return parseRoutes(await fetchJson<ValhallaResponse>(NAME, URL_, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        locations: [{ lat: from.lat, lon: from.lng }, { lat: to.lat, lon: to.lng }],
        costing: 'auto',
        units: 'miles',
        alternates,
      }),
    }, 45000, signal));
  } catch (e) {
    if (!(e instanceof ServiceError)) throw e;
    const code = (e.body as { error_code?: number } | undefined)?.error_code;
    if (code === 154) throw new ServiceError('toofar', NAME, e.status);
    if (code === 442 || code === 171 || code === 170) throw new ServiceError('noroute', NAME, e.status);
    throw e;
  }
}
