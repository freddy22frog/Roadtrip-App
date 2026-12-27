/** The choices offered on first run, and how they turn into saved brand names. */
export const STOP_CHIPS: { name: string; brands: string[] }[] = [
  { name: "Love's", brands: ["Love's"] },
  { name: 'Pilot / Flying J', brands: ['Pilot', 'Flying J'] },
  { name: 'TA / Petro', brands: ['TA', 'Petro'] },
  ...["Buc-ee's", 'Maverik', 'QuikTrip', 'Kwik Trip', 'Wawa', 'Sheetz', "Casey's", 'Circle K', 'Shell', 'Chevron'].map((n) => ({ name: n, brands: [n] })),
];

/** Free or paid rewards programs. Unlike Costco and Sam's Club, their pumps are open to everyone. */
export const REWARDS: { name: string; note: string; brands: string[] }[] = [
  { name: 'Walmart+', note: 'Marks Murphy USA', brands: ['Murphy USA'] },
  { name: "Love's Connect", note: "Marks Love's", brands: ["Love's"] },
  { name: 'Pilot / Flying J rewards', note: 'Marks Pilot and Flying J', brands: ['Pilot', 'Flying J'] },
];

export const rewardBrands = (rewards: string[]) => REWARDS.filter((r) => rewards.includes(r.name)).flatMap((r) => r.brands);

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
