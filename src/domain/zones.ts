/**
 * The usual time zone of a state or province, used until the exact one can be asked. Where a state has
 * two, the longitude picks one, which is close but not exact near the line.
 */
const E = 'America/New_York', C = 'America/Chicago', M = 'America/Denver', P = 'America/Los_Angeles';
const ONE: Record<string, string> = {
  CT: E, DE: E, DC: E, GA: E, ME: E, MD: E, MA: E, NH: E, NJ: E, NY: E, NC: E, OH: E, PA: E, RI: E, SC: E, VT: E, VA: E, WV: E,
  AL: C, AR: C, IL: C, IA: C, LA: C, MN: C, MS: C, MO: C, OK: C, WI: C,
  CO: M, MT: M, NM: M, UT: M, WY: M, CA: P, NV: P, WA: P,
  AZ: 'America/Phoenix', AK: 'America/Anchorage', HI: 'Pacific/Honolulu',
  AB: 'America/Edmonton', BC: 'America/Vancouver', MB: 'America/Winnipeg', NB: 'America/Moncton', NL: 'America/St_Johns', NS: 'America/Halifax',
  NT: 'America/Yellowknife', NU: 'America/Iqaluit', ON: 'America/Toronto', PE: 'America/Halifax', QC: 'America/Toronto', SK: 'America/Regina', YT: 'America/Whitehorse',
};
/** [longitude of the line, zone to its west, zone to its east] */
const TWO: Record<string, [number, string, string]> = {
  FL: [-85, C, E], IN: [-87, C, E], KY: [-85.8, C, E], MI: [-88, C, E], TN: [-85.3, C, E],
  KS: [-101.5, M, C], NE: [-101, M, C], ND: [-101, M, C], SD: [-100.5, M, C], TX: [-105, M, C],
  ID: [-115, P, 'America/Boise'], OR: [-117.5, P, 'America/Boise'],
};

export function zoneFor(state: string | null, lng: number): string {
  const two = state ? TWO[state] : undefined;
  if (two) return lng < two[0] ? two[1] : two[2];
  return (state && ONE[state]) || (lng > -87 ? E : lng > -102 ? C : lng > -114 ? M : P);
}
