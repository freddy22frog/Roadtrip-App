import { interpolate, pointAt } from './geo';
import { scoreRisk } from './risk';
import { activeAlerts } from './alerts';
import type { Forecast, LngLat, OfficialAlert, Piece, Route, Segment, Timeline } from './types';
import { conditionsAt, NO_DATA, slowdown } from './weather';

const STEP_MI = 15;
const MAX_PIECES = 90;

/** Splits a route into equal pieces of about 15 miles. Very long routes use longer pieces. */
export function planPieces(route: Route): { fromMi: number; toMi: number; midMi: number; at: LngLat }[] {
  const n = Math.max(1, Math.min(MAX_PIECES, Math.round(route.miles / STEP_MI)));
  const step = route.miles / n;
  return Array.from({ length: n }, (_, i) => ({
    fromMi: i * step,
    toMi: (i + 1) * step,
    midMi: (i + 0.5) * step,
    at: pointAt(route, (i + 0.5) * step),
  }));
}

/**
 * Walks the route in time: each piece's weather is read when you'd reach it, and slow weather
 * pushes every later piece back. Traffic delay is spread evenly, because we only know the total.
 */
export function buildTimeline(
  route: Route,
  forecasts: (Forecast | null)[],
  depart: number,
  opts: {
    trafficSec?: number | null;
    windSensitive?: boolean;
    fallbackZone: string;
    /** Minutes at each of the route's stops */
    stopMinutes?: number[];
    /** Alerts for each piece. null where they weren't checked. */
    alerts?: (OfficialAlert[] | null)[];
  },
): Timeline {
  const trafficSec = opts.trafficSec ?? null;
  const stretch = route.seconds > 0 ? 1 + (trafficSec ?? 0) / route.seconds : 1;
  let t = depart;
  let weatherSec = 0;
  let unknownMi = 0;
  let stopSec = 0;
  const stops = route.stopMi.map((mi, i) => ({ mi, sec: (opts.stopMinutes?.[i] ?? 0) * 60 }));
  const stopEta: number[] = [];
  const clockMi = [0];
  const clockAt = [depart];

  const plan = planPieces(route);
  const lastPiece = plan.length - 1;
  const pieces = plan.map((p, i): Piece => {
    const base = interpolate(route.mi, route.sec, p.toMi) - interpolate(route.mi, route.sec, p.fromMi);
    const f = forecasts[i] ?? null;
    const last = i === lastPiece;
    const here = stops.filter((s) => s.mi >= p.fromMi && (s.mi < p.toMi || last));
    const eta = t + (base * stretch) / 2 + here.filter((s) => s.mi < p.midMi).reduce((a, s) => a + s.sec, 0);
    const conditions = f ? conditionsAt(f, eta) : NO_DATA;
    const lost = base * (1 / (1 - slowdown(conditions)) - 1);
    const found = opts.alerts?.[i] ?? null;
    const alerts = found && activeAlerts(found, eta);
    const risk = scoreRisk(conditions, opts.windSensitive, (alerts ?? []).map((a) => ({ level: a.level, label: a.event, kind: 'alert' })));
    if (risk.level === null) unknownMi += p.toMi - p.fromMi;
    weatherSec += lost;
    const moving = base * stretch + lost;
    let waited = 0;
    for (const s of here) {
      const reached = t + (moving * (s.mi - p.fromMi)) / (p.toMi - p.fromMi) + waited;
      stopEta.push(reached);
      clockMi.push(s.mi, s.mi);
      clockAt.push(reached, reached + s.sec);
      waited += s.sec;
    }
    stopSec += waited;
    t += moving + waited;
    clockMi.push(p.toMi);
    clockAt.push(t);
    return { ...p, eta, timeZone: f?.timeZone ?? opts.fallbackZone, conditions, risk, alerts };
  });

  return { depart, arrive: t, driveSec: route.seconds, weatherSec, trafficSec, stopSec, stopEta, clockMi, clockAt, pieces, unknownMi };
}

/** When you'd pass a mile. At a stop itself this is when you'd leave it. */
export const timeAt = (timeline: Timeline, mi: number): number => interpolate(timeline.clockMi, timeline.clockAt, mi);
/** The mile you'd be at. Before leaving it's 0. While stopped it's the stop. */
export const mileAt = (timeline: Timeline, t: number): number => interpolate(timeline.clockAt, timeline.clockMi, t);
export const pieceAt = (timeline: Timeline, mi: number): Piece => timeline.pieces.find((p) => mi < p.toMi) ?? timeline.pieces[timeline.pieces.length - 1];

/** The time zone the forecast reports at a mile. A stop's own zone can be a guess when the app suggested it. */
export const zoneAt = (timeline: Timeline, mi: number): string =>
  pieceAt(timeline, mi).timeZone;

/** Joins neighboring pieces with the same risk level. */
export function toSegments(pieces: Piece[]): Segment[] {
  const out: Segment[] = [];
  for (const p of pieces) {
    const last = out[out.length - 1];
    if (last && last.level === p.risk.level) {
      last.toMi = p.toMi;
      last.pieces.push(p);
    } else {
      out.push({ fromMi: p.fromMi, toMi: p.toMi, level: p.risk.level, headline: '', pieces: [p] });
    }
  }
  for (const s of out) s.headline = headlineFor(s);
  return out;
}

function headlineFor(s: Segment): string {
  if (!s.level) return s.pieces[0].risk.headline;
  const byKind = new Map<string, { label: string; size: number }>();
  for (const p of s.pieces) {
    for (const h of p.risk.hazards) {
      if (h.level !== s.level) continue;
      const size = h.kind === 'wind' ? p.conditions.gust ?? 0 : h.kind === 'heat' ? p.conditions.temp ?? 0 : 0;
      const key = h.kind === 'alert' ? h.label : h.kind;
      const seen = byKind.get(key);
      if (!seen || size > seen.size) byKind.set(key, { label: h.label, size });
    }
  }
  return [...byKind.values()]
    .slice(0, 2)
    .map((x, i) => (i ? x.label[0].toLowerCase() + x.label.slice(1) : x.label))
    .join(', ');
}

/** Worst known level. null only when nothing at all is known. */
export function worstOf(segments: Segment[]): Segment | null {
  return segments.reduce<Segment | null>((a, b) => (!a || (b.level ?? -1) > (a.level ?? -1) ? b : a), null);
}
