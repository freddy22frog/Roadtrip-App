import { dayNumber, wallMinutes } from './time';

const DAYS = ['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa'];
type Rule = { days: number[]; spans: [number, number][] };

/** Reads the common opening-hours patterns. null for anything else, so the app never guesses. */
export function parseHours(text: string | null): Rule[] | null {
  if (!text) return null;
  const s = text.trim();
  if (/^24\/7$|^(Mo-Su )?0?0:00-24:00$/.test(s)) return [{ days: [0, 1, 2, 3, 4, 5, 6], spans: [[0, 1440]] }];
  const out: Rule[] = [];
  for (const part of s.split(';').map((x) => x.trim()).filter(Boolean)) {
    const m = /^(?:((?:Su|Mo|Tu|We|Th|Fr|Sa)(?:[-,](?:Su|Mo|Tu|We|Th|Fr|Sa))*) )?(off|closed|\d{1,2}:\d{2}-\d{1,2}:\d{2}(?:,\s?\d{1,2}:\d{2}-\d{1,2}:\d{2})*)$/.exec(part);
    if (!m) return null;
    const days = new Set<number>();
    if (!m[1]) DAYS.forEach((_, i) => days.add(i));
    else for (const bit of m[1].split(',')) {
      const [a, b] = bit.split('-').map((d) => DAYS.indexOf(d));
      for (let d = a; ; d = (d + 1) % 7) { days.add(d); if (d === (b ?? a)) break; }
    }
    const spans = /^(off|closed)$/.test(m[2]) ? [] : m[2].split(',').map((x): [number, number] => {
      const [a, b] = x.trim().split('-').map((c) => { const [h, n] = c.split(':').map(Number); return h * 60 + n; });
      return [a, b <= a ? b + 1440 : b];
    });
    if (spans.some(([a, b]) => a > 1440 || b > 2880)) return null;
    out.push({ days: [...days], spans });
  }
  return out.length ? out : null;
}

/** Open at that moment? null when the hours aren't listed or can't be read. */
export function openAt(text: string | null, t: number, timeZone: string): boolean | null {
  const rules = parseHours(text);
  if (!rules) return null;
  const day = (((dayNumber(t, timeZone) + 4) % 7) + 7) % 7;
  const min = wallMinutes(t, timeZone);
  // A later rule replaces an earlier one for the same day
  const spans = (d: number) => rules.reduce<[number, number][]>((a, r) => (r.days.includes(d) ? r.spans : a), []);
  return spans(day).some(([a, b]) => min >= a && min < b) || spans((day + 6) % 7).some(([, b]) => min + 1440 < b);
}

export function hoursText(text: string | null, t: number, timeZone: string): string {
  if (!text) return 'Hours not listed';
  if (/^24\/7$|^(Mo-Su )?0?0:00-24:00$/.test(text.trim())) return 'Listed as open 24 hours';
  const open = openAt(text, t, timeZone);
  return open === null ? `Listed hours: ${text}` : open ? 'Listed as open when you arrive' : 'Listed as closed when you arrive';
}
