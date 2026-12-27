import { planPieces } from '../domain/timeline';
import type { Forecast, Place, Route } from '../domain/types';
import { getRoutes } from './routing';
import { getForecasts, MAX_DAYS } from './weather';

export type PlannedRoute = { route: Route; forecasts: (Forecast | null)[]; weatherError: unknown };

/** Days of forecast to ask for: through arrival, with room for a slow trip. */
export function daysNeeded(now: number, depart: number, driveSec: number, stopSec = 0): number {
  return Math.min(MAX_DAYS, Math.max(2, Math.ceil((depart + driveSec * 1.7 + stopSec - now) / 86400) + 2));
}

/** Enough to compare departures on the next few days without asking again */
const MIN_DAYS = 5;

export async function fetchPlan(places: Place[], depart: number, stopSec: number, now: number, signal?: AbortSignal): Promise<PlannedRoute[]> {
  const routes = await getRoutes(places, signal);
  return fetchWeather(routes, depart, stopSec, now, signal);
}

/** A weather failure keeps the route: the map shows gray instead of nothing. */
export async function fetchWeather(routes: Route[], depart: number, stopSec: number, now: number, signal?: AbortSignal): Promise<PlannedRoute[]> {
  const out: PlannedRoute[] = [];
  for (const route of routes) {
    const at = planPieces(route).map((p) => p.at);
    try {
      out.push({ route, forecasts: await getForecasts(at, Math.max(MIN_DAYS, daysNeeded(now, depart, route.seconds, stopSec)), signal), weatherError: null });
    } catch (weatherError) {
      out.push({ route, forecasts: at.map(() => null), weatherError });
    }
  }
  return out;
}
