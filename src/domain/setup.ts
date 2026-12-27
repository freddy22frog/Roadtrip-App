/** Offered as stops only to people who belong */
const CLUB_STOPS = ['Costco', "Sam's Club", 'Murphy USA'];

/** The choices offered on first run, and how they turn into saved brand names. */
export const STOP_CHIPS: { name: string; brands: string[] }[] = [
  { name: "Love's", brands: ["Love's"] },
  { name: 'Pilot / Flying J', brands: ['Pilot', 'Flying J'] },
  { name: 'TA / Petro', brands: ['TA', 'Petro'] },
  ...["Buc-ee's", 'Maverik', 'QuikTrip', 'Kwik Trip', 'Wawa', 'Sheetz', "Casey's", 'Circle K', 'Shell', 'Chevron', ...CLUB_STOPS].map((n) => ({ name: n, brands: [n] })),
];

/** Free or paid rewards programs. Unlike Costco and Sam's Club, their pumps are open to everyone. */
export const REWARDS: { name: string; note: string; brands: string[] }[] = [
  { name: 'Walmart+', note: 'Marks Murphy USA', brands: ['Murphy USA'] },
  { name: "Love's Connect", note: "Marks Love's", brands: ["Love's"] },
  { name: 'Pilot / Flying J rewards', note: 'Marks Pilot and Flying J', brands: ['Pilot', 'Flying J'] },
];

export const rewardBrands = (rewards: string[]) => REWARDS.filter((r) => rewards.includes(r.name)).flatMap((r) => r.brands);

/** The stops that come with each membership or rewards program */
export const stopsFor = (membership: string): string[] => {
  const brands = REWARDS.find((r) => r.name === membership)?.brands ?? [membership];
  return STOP_CHIPS.filter((c) => c.brands.some((b) => brands.includes(b))).map((c) => c.name);
};

/** Stops to offer: club ones show for members, or when already picked */
export function offeredStops(memberships: string[], picked: string[]): string[] {
  const mine = memberships.flatMap(stopsFor);
  const list = STOP_CHIPS.map((c) => c.name).filter((n) => !CLUB_STOPS.includes(n) || mine.includes(n) || picked.includes(n));
  return [...list.filter((n) => mine.includes(n)), ...list.filter((n) => !mine.includes(n))];
}

export const chipsFor = (stars: string[]) => STOP_CHIPS.filter((c) => c.brands.every((b) => stars.includes(b))).map((c) => c.name);

/** The picked chips' brands, keeping favorites that have no chip here */
export function starsFrom(picked: string[], before: string[]): string[] {
  const offered = STOP_CHIPS.flatMap((c) => c.brands);
  const kept = before.filter((b) => !offered.includes(b) || STOP_CHIPS.some((c) => c.brands.includes(b) && !chipsFor(before).includes(c.name) && !picked.includes(c.name)));
  return [...new Set([...kept, ...STOP_CHIPS.filter((c) => picked.includes(c.name)).flatMap((c) => c.brands)])];
}

export const DRIVE_HOURS = [0, 4, 6, 8, 10, 12];
export const hoursName = (h: number) => (h ? `${h} hours` : 'No limit');

export type DriveTime = 'any' | 'day' | 'night';
export const DRIVE_TIMES: { id: DriveTime; name: string; note: string }[] = [
  { id: 'any', name: 'Anytime', note: 'No preference' },
  { id: 'day', name: 'Daytime', note: 'Arrive by 7 PM when the drive fits in a day' },
  { id: 'night', name: 'Nighttime', note: 'Set out in the evening or overnight' },
];
