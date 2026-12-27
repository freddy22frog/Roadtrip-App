// Creating formatters is slow on phones, so each one is made once.
const made = new Map<string, Intl.DateTimeFormat>();
function formatter(o: Intl.DateTimeFormatOptions): Intl.DateTimeFormat {
  const key = JSON.stringify(o);
  let f = made.get(key);
  if (!f) made.set(key, (f = new Intl.DateTimeFormat('en-US', o)));
  return f;
}

type Wall = { y: number; mo: number; d: number; h: number; mi: number };

function wallParts(t: number, timeZone: string): Wall {
  const p = Object.fromEntries(
    formatter({
      timeZone, hourCycle: 'h23', year: 'numeric', month: 'numeric', day: 'numeric', hour: 'numeric', minute: 'numeric',
    }).formatToParts(new Date(t * 1000)).map((x) => [x.type, x.value]),
  );
  return { y: +p.year, mo: +p.month, d: +p.day, h: +p.hour % 24, mi: +p.minute };
}

/** Unix seconds for a clock time in a time zone. Handles daylight saving changes. */
export function fromWall(w: Wall, timeZone: string): number {
  const target = Date.UTC(w.y, w.mo - 1, w.d, w.h, w.mi) / 1000;
  let t = target;
  for (let i = 0; i < 3; i++) {
    const g = wallParts(t, timeZone);
    t += target - Date.UTC(g.y, g.mo - 1, g.d, g.h, g.mi) / 1000;
  }
  return t;
}

/** Same clock time, n days later. */
export function addDays(t: number, n: number, timeZone: string): number {
  const w = wallParts(t, timeZone);
  return fromWall({ ...w, d: w.d + n }, timeZone);
}

export function dayNumber(t: number, timeZone: string): number {
  const w = wallParts(t, timeZone);
  return Math.round(Date.UTC(w.y, w.mo - 1, w.d) / 86400000);
}

/** 0 to 23 on the clock there */
export const hourOf = (t: number, timeZone: string): number => wallParts(t, timeZone).h;
export const nextHalfHour = (now: number) => Math.ceil((now + 1) / 1800) * 1800;

const cap = (s: string) => s.replace(/\u202f/g, ' ');

export const clock = (t: number, timeZone: string) =>
  cap(formatter({ timeZone, hour: 'numeric', minute: '2-digit' }).format(new Date(t * 1000)));

export const weekday = (t: number, timeZone: string) =>
  formatter({ timeZone, weekday: 'short' }).format(new Date(t * 1000));

export const monthDay = (t: number, timeZone: string) =>
  formatter({ timeZone, month: 'short', day: 'numeric' }).format(new Date(t * 1000));

export const zoneName = (t: number, timeZone: string) =>
  formatter({ timeZone, timeZoneName: 'short' })
    .formatToParts(new Date(t * 1000)).find((p) => p.type === 'timeZoneName')?.value ?? '';

export function duration(sec: number): string {
  const m = Math.round(sec / 60);
  if (m < 60) return `${m} min`;
  return m % 60 ? `${Math.floor(m / 60)} h ${m % 60} min` : `${Math.floor(m / 60)} h`;
}

/** Minutes past midnight on the local clock */
export function wallMinutes(t: number, timeZone: string): number {
  const w = wallParts(t, timeZone);
  return w.h * 60 + w.mi;
}

/** Unix seconds for a clock hour on a day counted by dayNumber */
/** Arriving after midnight still belongs to the night before, so hotels are searched for the right date. */
export function bedtime(arrive: number, zone: string): { arrive: number; checkIn: number } {
  const day = dayNumber(arrive, zone);
  return { arrive, checkIn: arrive < atHour(day, 5, zone) ? day - 1 : day };
}
export const atHour = (day: number, hour: number, timeZone: string): number => {
  const d = new Date(day * 86400000);
  return fromWall({ y: d.getUTCFullYear(), mo: d.getUTCMonth() + 1, d: d.getUTCDate(), h: hour, mi: 0 }, timeZone);
};
/** 2026-12-24 for a day counted by dayNumber */
export const isoDay = (day: number): string => new Date(day * 86400000).toISOString().slice(0, 10);
export const dayText = (day: number): string => formatter({ timeZone: 'UTC', weekday: 'short', month: 'short', day: 'numeric' }).format(new Date(day * 86400000));
