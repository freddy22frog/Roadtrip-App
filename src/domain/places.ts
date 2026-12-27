import { distanceMi } from './geo';
import type { LngLat } from './types';

export type PlaceKind = 'fuel' | 'charge' | 'rest' | 'toilet' | 'stay' | 'food' | 'sight' | 'exit';
/** Yes, no, or null when the map data doesn't say. A missing tag is never treated as "no". */
export type Known = boolean | null;

export type FoundPlace = {
  id: string;
  kind: PlaceKind;
  at: LngLat;
  name: string;
  /** One of BRANDS or HOTELS, when recognized */
  brand: string | null;
  /** Exit number, for exits */
  ref: string | null;
  truckStop: boolean;
  /** Listed as open to large trucks */
  trucks: Known;
  truckDiesel: Known;
  diesel: Known;
  showers: Known;
  toilets: Known;
  changing: Known;
  hours: string | null;
  /** The kind of food or sight, such as "Mexican" or "Museum" */
  type?: string | null;
  /** The chain's own code for a hotel, when its web address in the map data has one */
  code?: string;
};

type Brand = { name: string; is: RegExp; site: string | null; truck?: boolean; member?: boolean };
/** Order matters: the first match wins. */
export const BRANDS: Brand[] = [
  { name: "Love's", is: /\blove'?s\b/i, site: 'https://www.loves.com/', truck: true },
  { name: 'Flying J', is: /\bflying j\b/i, site: 'https://pilotflyingj.com/', truck: true },
  { name: 'Pilot', is: /\bpilot\b/i, site: 'https://pilotflyingj.com/', truck: true },
  { name: 'Petro', is: /\bpetro( stopping|$)/i, site: 'https://www.ta-petro.com/', truck: true },
  { name: 'TA', is: /^ta( express)?$|travelcenters? of america/i, site: 'https://www.ta-petro.com/', truck: true },
  { name: "Buc-ee's", is: /\bbuc-?ee'?s\b/i, site: 'https://buc-ees.com/' },
  { name: 'Costco', is: /\bcostco\b/i, site: 'https://www.costco.com/', member: true },
  { name: "Sam's Club", is: /\bsam'?s club\b/i, site: 'https://www.samsclub.com/', member: true },
  { name: 'Maverik', is: /\bmaverik\b/i, site: 'https://www.maverik.com/' },
  { name: 'QuikTrip', is: /\bquik ?trip\b|^qt$/i, site: 'https://www.quiktrip.com/' },
  { name: 'Kwik Trip', is: /\bkwik (trip|star)\b/i, site: 'https://www.kwiktrip.com/' },
  { name: 'Wawa', is: /\bwawa\b/i, site: 'https://www.wawa.com/' },
  { name: 'Sheetz', is: /\bsheetz\b/i, site: 'https://www.sheetz.com/' },
  { name: "Casey's", is: /\bcasey'?s\b/i, site: 'https://www.caseys.com/' },
  { name: 'Circle K', is: /\bcircle k\b/i, site: 'https://www.circlek.com/' },
  { name: '7-Eleven', is: /\b7[- ]?eleven\b/i, site: 'https://www.7-eleven.com/' },
  { name: 'Shell', is: /\bshell\b/i, site: 'https://www.shell.us/' },
  { name: 'Chevron', is: /\bchevron\b/i, site: 'https://www.chevronwithtechron.com/' },
  { name: 'Exxon', is: /\bexxon\b/i, site: 'https://www.exxon.com/' },
  { name: 'Mobil', is: /\bmobil\b/i, site: 'https://www.exxon.com/' },
  { name: 'BP', is: /^bp\b/i, site: 'https://www.bp.com/' },
  { name: 'Sinclair', is: /\bsinclair\b/i, site: 'https://www.sinclairoil.com/' },
  { name: 'Phillips 66', is: /\bphillips 66\b/i, site: 'https://www.phillips66gas.com/' },
  { name: 'Conoco', is: /\bconoco\b/i, site: 'https://www.conoco.com/' },
  { name: 'Texaco', is: /\btexaco\b/i, site: 'https://www.texaco.com/' },
  { name: 'Valero', is: /\bvalero\b/i, site: 'https://www.valero.com/' },
  { name: 'Marathon', is: /\bmarathon\b/i, site: 'https://www.marathonbrand.com/' },
  { name: 'Sunoco', is: /\bsunoco\b/i, site: 'https://www.sunoco.com/' },
  { name: 'Speedway', is: /\bspeedway\b/i, site: 'https://www.speedway.com/' },
  { name: 'Murphy USA', is: /\bmurphy (usa|express)\b/i, site: 'https://www.murphyusa.com/' },
  { name: 'King Soopers', is: /\bking soopers\b/i, site: 'https://www.kingsoopers.com/' },
  { name: 'Kroger', is: /\bkroger\b/i, site: 'https://www.kroger.com/' },
  { name: 'Safeway', is: /\bsafeway\b/i, site: 'https://www.safeway.com/' },
  { name: 'Cenex', is: /\bcenex\b/i, site: 'https://www.cenex.com/' },
];

export const HOTELS: Brand[] = [
  { name: 'Marriott', is: /marriott|courtyard|fairfield|residence inn|springhill|towneplace|\bsheraton|\bwestin|\baloft|four points|renaissance|\bac hotel|\bmoxy|delta hotels|ritz-carlton|\belement\b|st\.? regis|\bw hotel|gaylord|autograph|le m[eé]ridien/i, site: 'https://www.marriott.com/' },
  { name: 'Hilton', is: /hilton|hampton|homewood suites|home2|embassy suites|doubletree|\btru by|curio|canopy by|tapestry|waldorf|conrad\b/i, site: 'https://www.hilton.com/' },
  { name: 'IHG', is: /\bihg\b|holiday inn|staybridge|candlewood|crowne plaza|\bavid\b|hotel indigo|intercontinental|\bkimpton|even hotel/i, site: 'https://www.ihg.com/' },
  { name: 'Hyatt', is: /hyatt|hotel andaz|\bcaption by/i, site: 'https://www.hyatt.com/' },
  { name: 'Best Western', is: /best western|\bsurestay/i, site: 'https://www.bestwestern.com/' },
  { name: 'Choice', is: /comfort (inn|suites)|quality (inn|suites)|sleep inn|\bclarion|cambria|mainstay|woodspring|econo ?lodge|rodeway|radisson|country inn (&|and) suites|suburban (studios|extended)|park inn/i, site: 'https://www.choicehotels.com/' },
  { name: 'Wyndham', is: /wyndham|la quinta|days inn|super 8|ramada|microtel|baymont|howard johnson|travelodge|wingate|hawthorn suites|americinn|knights inn/i, site: 'https://www.wyndhamhotels.com/' },
  { name: 'Motel 6', is: /motel 6|studio 6/i, site: 'https://www.motel6.com/' },
  { name: 'Red Roof', is: /red roof|hometowne studios/i, site: 'https://www.redroof.com/' },
  { name: 'Drury', is: /\bdrury\b/i, site: 'https://www.druryhotels.com/' },
];
export const brandInfo = (name: string | null) => BRANDS.find((b) => b.name === name) ?? HOTELS.find((b) => b.name === name) ?? null;
export const isMemberOnly = (p: FoundPlace) => !!BRANDS.find((b) => b.name === p.brand)?.member;

/** Mapped as fuel, but not somewhere to fill up a car */
const NOT_GAS = /\bamerigas|propane|ferrellgas|suburban gas|\bryder\b|\bpenske\b|clean energy|\bcng\b|\blpg\b|marina|aviation/i;
const TRUCK_NAME = /truck ?(stop|plaza|center)|travel ?(center|centre|plaza|stop)|auto ?truck/i;

const EATS: Record<string, string> = { restaurant: 'Restaurant', fast_food: 'Fast food', cafe: 'Caf\u00e9' };
const SIGHTS: Record<string, string> = { attraction: 'Attraction', museum: 'Museum', viewpoint: 'Viewpoint', zoo: 'Zoo', aquarium: 'Aquarium', theme_park: 'Theme park' };
const HISTORIC: Record<string, string> = { fort: 'Historic fort', monument: 'Monument', ruins: 'Ruins', archaeological_site: 'Archaeological site', battlefield: 'Battlefield' };
/** "mexican;tex_mex" reads as "Mexican" */
const cuisine = (v: string | undefined) => {
  const first = v?.split(';')[0].replace(/_/g, ' ').trim().slice(0, 30);
  return first ? first[0].toUpperCase() + first.slice(1) : null;
};

/** Hilton's code for one hotel, from addresses such as hilton.com/en/hotels/rksrshx-hampton-inn/ */
export const hiltonCode = (url: string | undefined) => {
  const path = url?.match(/hilton\.com\/(?:[a-z]{2}\/)?hotels\/([^?#]+)/i)?.[1];
  if (!path) return null;
  // Newer addresses start with the code; older ones end the hotel's name with it
  const code = path.match(/^([a-z]{5,7})-/i)?.[1] ?? path.match(/-([A-Z]{5,7})(?:\/|$)/)?.[1];
  return code?.toUpperCase() ?? null;
};

type Element = { type?: string; id?: number; lat?: number; lon?: number; center?: { lat: number; lon: number }; tags?: Record<string, string> };

const known = (v: string | undefined): Known => (v === undefined ? null : /^(no|none)$/.test(v) ? false : /^(unknown|)$/.test(v) ? null : true);
const either = (a: Known, b: Known): Known => (a || b ? true : a === false || b === false ? false : null);

/** Reads one map feature. null for anything closed, private, or not something Explore shows. */
export function readPlace(e: Element): FoundPlace | null {
  const t = e?.tags;
  const lat = e?.lat ?? e?.center?.lat;
  const lng = e?.lon ?? e?.center?.lon;
  if (!t || typeof lat !== 'number' || typeof lng !== 'number' || !Number.isFinite(lat) || !Number.isFinite(lng)) return null;
  if (/^(private|no|employees|residents|permit)$/.test(t.access ?? '') || t.disused === 'yes' || t.abandoned === 'yes' || t.opening_hours === 'closed' || t.opening_hours === 'off') return null;
  const words = [t.brand, t.name, t.operator].filter(Boolean).join(' | ');
  const find = (list: Brand[]) => list.find((b) => [t.brand, t.name, t.operator].some((w) => w && b.is.test(w)))?.name ?? null;
  const hotel = /^(hotel|motel)$/.test(t.tourism ?? '');
  const brand = find(hotel ? HOTELS : BRANDS);
  const services = t.highway === 'services';
  const kind: PlaceKind | null = hotel ? 'stay'
    : t.highway === 'motorway_junction' ? 'exit'
    : t.amenity === 'charging_station' ? 'charge'
    : t.amenity === 'fuel' ? 'fuel'
    : services && (brand || TRUCK_NAME.test(words)) ? 'fuel'
    : services || t.highway === 'rest_area' ? 'rest'
    : t.amenity === 'toilets' ? 'toilet'
    // Food and sights with no name can't be told apart in a list
    : !t.name ? null
    : EATS[t.amenity ?? ''] ? 'food'
    : SIGHTS[t.tourism ?? ''] || HISTORIC[t.historic ?? ''] ? 'sight' : null;
  if (!kind || (kind === 'exit' && !t.ref) || (kind === 'fuel' && !brand && NOT_GAS.test(words))) return null;
  const visit = kind === 'food' || kind === 'sight';
  const type = kind === 'food' ? cuisine(t.cuisine) ?? EATS[t.amenity] : kind === 'sight' ? SIGHTS[t.tourism ?? ''] ?? HISTORIC[t.historic] : null;
  const code = hotel && brand === 'Hilton' ? hiltonCode(t.website ?? t['contact:website']) : null;
  return {
    ...(code ? { code } : null),
    ...(type ? { type } : null),
    id: `${(e.type ?? 'n')[0]}${e.id ?? `${lat},${lng}`}`,
    kind, at: [Math.round(lng * 1e5) / 1e5, Math.round(lat * 1e5) / 1e5], brand: visit ? null : brand,
    name: (t.name ?? t.brand ?? '').trim().slice(0, 80),
    ref: kind === 'exit' ? t.ref.split(/[;,]/)[0].trim().slice(0, 8) : null,
    truckStop: kind === 'fuel' && (!!BRANDS.find((b) => b.name === brand)?.truck || TRUCK_NAME.test(words)),
    trucks: known(t.hgv),
    truckDiesel: known(t['fuel:HGV_diesel']),
    diesel: known(t['fuel:diesel'] ?? t['fuel:HGV_diesel']),
    showers: known(t.shower ?? t.showers),
    toilets: kind === 'toilet' ? true : t.automated === 'yes' && !t.toilets ? false : known(t.toilets),
    changing: known(t.changing_table),
    hours: t.opening_hours?.slice(0, 120) || null,
  };
}

const RANK: Record<PlaceKind, number> = { rest: 3, fuel: 3, charge: 3, stay: 3, food: 3, sight: 3, toilet: 1, exit: 0 };
const detail = (p: FoundPlace) => (p.brand ? 4 : 0) + (p.name ? 2 : 0) + (p.hours ? 1 : 0);

/** How close two features must be to count as one place. null when they never merge. */
function reach(a: FoundPlace, b: FoundPlace): number | null {
  if (a.kind === 'exit' || b.kind === 'exit' || a.kind === 'charge' || b.kind === 'charge') return null;
  if (a.kind === 'toilet' && b.kind === 'toilet') return 0.12;
  if (a.kind === 'food' || a.kind === 'sight') return a.kind === b.kind && a.name === b.name ? (a.kind === 'food' ? 0.06 : 0.25) : null;
  if (b.kind === 'toilet') return a.kind === 'stay' ? null : a.kind === 'rest' ? 0.3 : 0.06;
  if (a.kind !== b.kind) return null;
  if (a.brand !== b.brand && a.brand && b.brand) return null;
  if (a.kind === 'stay') return a.name === b.name ? 0.1 : null;
  if (a.kind === 'rest') return a.name === b.name || !b.name ? 0.25 : null;
  if (a.brand && a.brand === b.brand) return a.truckStop ? 0.25 : 0.06;
  if (!b.name && !b.brand) return a.truckStop ? 0.15 : 0.06;
  return a.name === b.name ? 0.06 : null;
}

/** One station can be mapped as several pumps, a shop and a restroom. This joins them into one place. */
export function mergePlaces(list: FoundPlace[]): FoundPlace[] {
  const sorted = [...new Map(list.map((p) => [p.id, p])).values()].sort((a, b) => RANK[b.kind] - RANK[a.kind] || detail(b) - detail(a) || (a.id < b.id ? -1 : 1));
  const cells = new Map<string, FoundPlace[]>();
  const cell = (x: number, y: number) => `${x},${y}`;
  const out: FoundPlace[] = [];
  for (const p of sorted) {
    const [cx, cy] = [Math.floor(p.at[0] * 100), Math.floor(p.at[1] * 100)];
    let into: FoundPlace | null = null;
    let near = Infinity;
    for (let x = cx - 1; x <= cx + 1; x++) for (let y = cy - 1; y <= cy + 1; y++) for (const q of cells.get(cell(x, y)) ?? []) {
      const max = reach(q, p);
      if (max === null) continue;
      const d = distanceMi(q.at, p.at);
      if (d <= max && d < near) { into = q; near = d; }
    }
    if (into) {
      into.trucks = either(into.trucks, p.trucks);
      into.truckDiesel = either(into.truckDiesel, p.truckDiesel);
      into.diesel = either(into.diesel, p.diesel);
      into.showers = either(into.showers, p.showers);
      into.toilets = either(into.toilets, p.toilets);
      into.changing = either(into.changing, p.changing);
      if (p.kind === into.kind) into.hours ??= p.hours;
    } else {
      const own = { ...p };
      out.push(own);
      const k = cell(cx, cy);
      if (!cells.has(k)) cells.set(k, []);
      cells.get(k)!.push(own);
    }
  }
  return out;
}

const GENERIC: Record<PlaceKind, string> = { fuel: 'Gas station', charge: 'Fast charger', rest: 'Rest Area', toilet: 'Public restroom', stay: 'Hotel', food: 'Place to eat', sight: 'Sight', exit: 'Exit' };
export const placeName = (p: FoundPlace) => p.name || p.brand || GENERIC[p.kind];

/** Reads a server answer. Throws nothing: odd rows are skipped. */
export const readPlaces = (elements: unknown[]): FoundPlace[] => elements.flatMap((e) => readPlace(e as Element) ?? []);
