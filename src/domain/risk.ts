import type { Conditions, Hazard, Risk } from './types';

export const LEVEL_NAMES = ['Low', 'Caution', 'High', 'Severe'] as const;

/**
 * Approved "balanced" thresholds. `windSensitive` (tall, towed, motorcycle) warns 10 mph sooner.
 * Known hazards still show when some data is missing, but missing data is never scored Low.
 */
export function scoreRisk(c: Conditions, windSensitive = false, extra: Hazard[] = []): Risk {
  const h: Hazard[] = [...extra];
  const { vis, gust, temp } = c;
  const rain = c.rain ?? 0;
  const snow = c.snow ?? 0;

  if (c.hail) h.push({ level: 3, label: 'Hail and severe storms', kind: 'hail' });
  else if (c.storm === 'forecast') h.push({ level: 2, label: 'Thunderstorms', kind: 'storm' });
  else if (c.storm === 'possible') h.push({ level: 1, label: 'Storms possible', kind: 'storm' });

  if (c.ice) h.push({ level: 2, label: 'Likely ice', kind: 'ice' });

  if (vis !== null) {
    if (vis < 0.25) h.push({ level: 3, label: snow >= 0.05 ? 'Whiteout' : 'Dense fog', kind: 'fog' });
    else if (vis < 1) h.push({ level: 2, label: 'Very low visibility', kind: 'fog' });
    else if (vis < 2) h.push({ level: 1, label: 'Low visibility', kind: 'fog' });
  }

  if (gust !== null) {
    const k = windSensitive ? 10 : 0;
    const level = gust >= 60 - k ? 3 : gust >= 45 - k ? 2 : gust >= 30 - k ? 1 : 0;
    if (level) h.push({ level, label: `Gusts ${Math.round(gust)} mph`, kind: 'wind' });
  }

  if (snow >= 0.01) h.push({ level: 1, label: snow >= 0.3 ? 'Heavy snow' : 'Snow', kind: 'snow' });

  // Heavy-rain cutoffs are our estimates
  if (rain >= 0.8) h.push({ level: 2, label: 'Very heavy rain', kind: 'rain' });
  else if (rain >= 0.3) h.push({ level: 1, label: 'Heavy rain', kind: 'rain' });

  if (temp !== null && temp >= 100) {
    h.push({ level: temp >= 110 ? 2 : 1, label: `Heat ${Math.round(temp)}°`, kind: 'heat' });
  }

  h.sort((a, b) => b.level - a.level);
  if (h.length) return { level: h[0].level, headline: h[0].label, hazards: h };
  if (c.incomplete) return { level: null, headline: 'No forecast yet', hazards: [] };
  return { level: 0, headline: 'No hazards forecast', hazards: [] };
}
