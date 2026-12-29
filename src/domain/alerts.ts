import type { OfficialAlert } from './types';

/** Alerts that don't affect driving */
const NOT_ROAD = /marine|surf|rip current|craft|gale|seas\b|beach|tsunami|air quality|fire weather|red flag|spray|low water|hydrologic|\btest\b|\bfreeze (warning|watch)\b|\bfrost advisory\b/i;
const RED = /^(tornado|severe thunderstorm|flash flood) warning$|emergency/i;

/** Red for the approved list and anything the Weather Service marks extreme. The rest is our mapping. */
export function alertLevel(event: string, severity: string): 1 | 2 | 3 | null {
  if (NOT_ROAD.test(event)) return null;
  if (RED.test(event) || (/warning$/i.test(event) && severity === 'Extreme')) return 3;
  if (/warning$/i.test(event)) return 2;
  if (/(watch|advisory)$/i.test(event) || ['Moderate', 'Severe', 'Extreme'].includes(severity)) return 1;
  return null;
}

/** Alerts in effect at time t, strongest first, one per kind of event. */
export function activeAlerts(alerts: OfficialAlert[], t: number): OfficialAlert[] {
  const seen = new Set<string>();
  return alerts
    .filter((a) => a.start <= t && t < a.end)
    .sort((a, b) => b.level - a.level)
    .filter((a) => !seen.has(a.event) && seen.add(a.event));
}
