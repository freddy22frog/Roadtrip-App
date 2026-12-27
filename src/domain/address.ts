import { stateCode } from './states';

export type Address = { number: string | null; street: string | null; city: string | null; state: string | null; zip: string | null };

const SUFFIX = /\b(st|street|ave|avenue|rd|road|dr|drive|blvd|boulevard|ln|lane|way|ct|court|cir|circle|pl|place|pkwy|parkway|hwy|highway|trl|trail|ter|terrace|sq|loop|route)\b\.?/i;

/** Reads "123 Main St, Omaha, NE 68102" and shorter forms of it. null for a plain town or place name. */
export function parseAddress(q: string): Address | null {
  const parts = q.split(',').map((s) => s.trim()).filter(Boolean);
  if (parts.length && /^(usa?|united states)$/i.test(parts[parts.length - 1])) parts.pop();
  const first = parts[0]?.match(/^(\d+[A-Za-z]?(?:-\d+)?)\s+(.*[A-Za-z].*)$/);
  if (!first) return null;
  let rest = parts.slice(1);
  let state: string | null = null;
  let zip: string | null = null;
  const last = rest[rest.length - 1];
  if (last) {
    const z = last.match(/(?:^|\s)(\d{5})(?:-\d{4})?$/);
    zip = z?.[1] ?? null;
    const words = (z ? last.slice(0, z.index) : last).split(/\s+/).filter(Boolean);
    // The longest ending that names a state, so "West Virginia" isn't read as "Virginia"
    for (let n = Math.min(3, words.length); n > 0 && !state; n--) {
      const tail = words.slice(-n).join(' ');
      state = stateCode(tail.length === 2 ? tail.toUpperCase() : tail);
      if (state) words.splice(-n);
    }
    rest = [...rest.slice(0, -1), ...(words.length ? [words.join(' ')] : [])];
  }
  // A ZIP typed straight after the street, with no commas
  const bare = !last ? first[2].match(/\s(\d{5})(?:-\d{4})?$/) : null;
  if (bare) zip = bare[1];
  return { number: first[1], street: bare ? first[2].slice(0, bare.index) : first[2], city: rest[rest.length - 1] ?? null, state, zip };
}

/** A house number and street, with enough around it to be worth an exact lookup in the US */
export function looksLikeAddress(q: string): boolean {
  const a = parseAddress(q);
  return !!a && !!(a.state || a.zip || a.city || SUFFIX.test(a.street!));
}

/** Spelled one way however it's typed: "Black Hawk" and "Blackhawk", "St. Paul" and "Saint Paul" */
export const squash = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
  .replace(/\bst\b\.?/g, 'saint').replace(/\bmt\b\.?/g, 'mount').replace(/\bft\b\.?/g, 'fort').replace(/[^a-z0-9]/g, '');

/** A town and state from "Moab", "Moab, UT", "Moab UT" or "Moab, Utah" */
export function parseTown(q: string): { name: string; state: string | null } {
  const [first, second = ''] = q.split(',').map((s) => s.trim());
  const typed = second.replace(/\s*\d{5}.*$/, '');
  if (typed) return { name: first, state: stateCode(typed.length === 2 ? typed.toUpperCase() : typed) };
  const words = first.split(/\s+/);
  const tail = words[words.length - 1].toUpperCase();
  return words.length > 1 && tail.length === 2 && stateCode(tail) ? { name: words.slice(0, -1).join(' '), state: tail } : { name: first, state: null };
}

/** Enough to find one building: a ZIP, or a town and state */
export function completeAddress(q: string): boolean {
  const a = parseAddress(q);
  return !!a && !!(a.zip || (a.city && a.state));
}
