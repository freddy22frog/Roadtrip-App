import type { FoundPlace } from '../domain/places';
import type { LngLat } from '../domain/types';
import type { SearchKind } from './overpass';
import { load, remove, save } from './store';

/** One finished search. Kept on the phone and shared by every trip on the same road. */
export type Area = { id: string; kind: SearchKind; line: LngLat[]; at: number; used: number };
export type Town = { id: string; at: number; places: FoundPlace[] };

/** About 6,000 miles of road, counting roads, chargers, food and sights separately */
const MAX_AREAS = 160;
const MAX_TOWNS = 60;

export const loadAreas = async (): Promise<Area[]> => (await load<Area[]>('areas')) ?? [];
export const loadPlaces = async (id: string): Promise<FoundPlace[] | null> => load<FoundPlace[]>(`area:${id}`);

let writing: Promise<unknown> = Promise.resolve();
/** Adds a search, dropping the least recently used ones past the limit. */
export function addArea(list: Area[], area: Area, places: FoundPlace[]): Promise<Area[]> {
  const mine = writing.then(() => keepArea(list, area, places));
  writing = mine.catch(() => {});
  return mine;
}

async function keepArea(list: Area[], area: Area, places: FoundPlace[]): Promise<Area[]> {
  // Other searches may have saved since this list was read
  const saved = await loadAreas();
  const known = new Set(saved.map((a) => a.id));
  const all = [...saved, ...list.filter((a) => !known.has(a.id)), area].sort((a, b) => b.used - a.used);
  await save(`area:${area.id}`, places);
  await save('areas', all.slice(0, MAX_AREAS));
  await Promise.all(all.slice(MAX_AREAS).map((a) => remove(`area:${a.id}`)));
  return all.slice(0, MAX_AREAS);
}

export const townId = ([lng, lat]: LngLat) => `${lat.toFixed(2)},${lng.toFixed(2)}`;
export const loadTown = (id: string) => load<Town>(`stay:${id}`);
export async function saveTown(t: Town): Promise<void> {
  await save(`stay:${t.id}`, t);
  const ids = [t.id, ...((await load<string[]>('stays')) ?? []).filter((x) => x !== t.id)];
  await save('stays', ids.slice(0, MAX_TOWNS));
  await Promise.all(ids.slice(MAX_TOWNS).map((x) => remove(`stay:${x}`)));
}
