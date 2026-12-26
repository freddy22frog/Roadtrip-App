import type { RoadStretch, Route } from './types';

/** "I 80 West" -> "I-80". Leaves ordinary street names alone. */
export function tidyRoad(name: string): string {
  return name
    .replace(/^(I|US|[A-Z]{2}) (\d+[A-Z]?)\b/, '$1-$2')
    .replace(/^((?:I|US|[A-Z]{2})-\d+[A-Z]?) (North|South|East|West)$/, '$1');
}

/** Prefers a highway number over a local street name. */
export function pickRoad(names: string[] | undefined): string {
  if (!names?.length) return '';
  const tidy = names.map(tidyRoad);
  return tidy.find((n) => /^I-\d/.test(n)) ?? tidy.find((n) => /^[A-Z]{1,2}-\d/.test(n)) ?? tidy[0];
}

export function routeName(roads: RoadStretch[], miles: number): string {
  const total = new Map<string, number>();
  for (const r of roads) if (r.name) total.set(r.name, (total.get(r.name) ?? 0) + r.toMi - r.fromMi);
  const top = [...total].sort((a, b) => b[1] - a[1]).filter(([, m], i) => i === 0 || m >= miles * 0.12).slice(0, 2).map(([n]) => n);
  return top.length ? `Via ${top.join(' and ')}` : 'Route';
}

/** Adds a number when two alternates would read the same. */
export function uniqueNames(routes: Route[]): Route[] {
  const seen = new Map<string, number>();
  return routes.map((r) => {
    const n = (seen.get(r.name) ?? 0) + 1;
    seen.set(r.name, n);
    return n > 1 ? { ...r, name: `${r.name} (${n})` } : r;
  });
}
