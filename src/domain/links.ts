import { brandInfo } from './places';
import { isoDay } from './time';
import { STATE_NAMES } from './states';
import type { LngLat } from './types';

const q = encodeURIComponent;
const point = ([lng, lat]: LngLat) => `${lat.toFixed(5)},${lng.toFixed(5)}`;

export const googleDirections = (at: LngLat) => `https://www.google.com/maps/dir/?api=1&destination=${q(point(at))}&travelmode=driving`;
export const wazeDirections = (at: LngLat) => `https://waze.com/ul?ll=${q(point(at))}&navigate=yes`;
export const googleSearch = (text: string) => `https://www.google.com/maps/search/?api=1&query=${q(text)}`;
/** Opens the station's area in Google Maps, which shows pump prices the app can't show for free. */
export const livePrice = (name: string, town: string | null, state: string | null, at: LngLat) =>
  googleSearch(town ? `${name} gas station near ${town}${state ? `, ${state}` : ''}` : `${name} gas station ${point(at)}`);

export type Stay = {
  town: string;
  /** Such as "WY" */
  region: string;
  at: LngLat;
  /** Days counted as in dayNumber */
  checkIn: number;
  nights: number;
  adults: number;
  children: number;
  hotel?: { name: string; brand: string | null; code?: string } | null;
};
export type RateLink = { name: string; note: string; url: string };

/** Places to compare prices. These formats aren't official, so each note says what to check there. */
export function rateLinks(s: Stay): RateLink[] {
  const [from, to] = [isoDay(s.checkIn), isoDay(s.checkIn + s.nights)];
  const state = STATE_NAMES[s.region];
  const country = state?.canada ? 'Canada' : 'United States';
  const region = state?.name ?? s.region;
  const [lng, lat] = s.at;
  const box = `ne_lat=${(lat + 0.12).toFixed(4)}&ne_lng=${(lng + 0.16).toFixed(4)}&sw_lat=${(lat - 0.12).toFixed(4)}&sw_lng=${(lng - 0.16).toFixed(4)}&search_by_map=true`;
  const slug = [s.town, region, country].filter(Boolean).map((x) => q(x.replace(/-/g, ' ')).replace(/%20/g, '-')).join('--');
  const out: RateLink[] = [
    { name: 'Airbnb', note: 'Town, dates and guests filled in',
      url: `https://www.airbnb.com/s/${slug}/homes?checkin=${from}&checkout=${to}&adults=${s.adults}&children=${s.children}&${box}` },
    { name: 'Vrbo', note: s.children ? 'Town, dates and adults filled in. Add the children there' : 'Town, dates and guests filled in',
      url: `https://www.vrbo.com/search?destination=${q([s.town, region, country === 'Canada' ? 'Canada' : 'United States of America'].filter(Boolean).join(', '))}&startDate=${from}&endDate=${to}&adults=${s.adults}` },
    { name: 'Google Hotels', note: 'Town filled in. Set your dates there',
      url: `https://www.google.com/travel/search?q=${q(`${s.hotel ? s.hotel.name : 'hotels'} in ${s.town}, ${s.region}`)}` },
  ];
  const brand = brandInfo(s.hotel?.brand ?? null);
  if (brand?.site) out.push(chainLink(s, brand.name, brand.site, from, to));
  return out;
}

/** The chain's own site, with the search filled in for the chains whose addresses are known */
function chainLink(s: Stay, name: string, site: string, from: string, to: string): RateLink {
  const country = STATE_NAMES[s.region]?.canada ? 'CA' : 'US';
  const where = `${s.town}, ${s.region}`;
  if (name === 'Hilton') {
    const guests = `room1NumAdults=${s.adults}${s.children ? `&room1NumChildren=${s.children}` : ''}`;
    const dates = `arrivalDate=${from}&departureDate=${to}`;
    return s.hotel?.code
      ? { name, note: 'This hotel, dates and guests filled in', url: `https://www.hilton.com/en/book/reservation/rooms/?ctyhocn=${q(s.hotel.code)}&${dates}&${guests}` }
      : { name, note: 'Should open a town search with your dates. Check them there', url: `https://www.hilton.com/en/search/?query=${q(where)}&${dates}&numRooms=1&${guests}` };
  }
  if (name === 'Marriott') {
    const day = (iso: string) => q(`${iso.slice(5, 7)}/${iso.slice(8)}/${iso.slice(0, 4)}`);
    return { name, note: `Should fill in the town, dates and adults${s.children ? '. Add the children there' : ''}`,
      url: `https://www.marriott.com/search/findHotels.mi?destinationAddress.city=${q(s.town)}&destinationAddress.stateProvince=${q(s.region)}&destinationAddress.country=${country}&fromDate=${day(from)}&toDate=${day(to)}&roomCount=1&numAdultsPerRoom=${s.adults}` };
  }
  if (name === 'IHG') {
    // IHG counts months from 0, so September is 08
    const month = (iso: string) => `${String(Number(iso.slice(5, 7)) - 1).padStart(2, '0')}${iso.slice(0, 4)}`;
    return { name, note: 'Town, dates and guests filled in',
      url: `https://www.ihg.com/hotels/us/en/find-hotels/hotel-search?qDest=${q(`${where}, ${country === 'CA' ? 'Canada' : 'United States'}`)}&qCiD=${Number(from.slice(8))}&qCiMy=${month(from)}&qCoD=${Number(to.slice(8))}&qCoMy=${month(to)}&qRms=1&qAdlt=${s.adults}&qChld=${s.children}` };
  }
  return { name, note: 'Opens their home page. Enter the town and dates there', url: site };
}

/** Google's limit on stops between the start and end of one link */
const MAX_BETWEEN = 9;
type Point = { lat: number; lng: number };
const pair = (p: Point) => point([p.lng, p.lat]);

/**
 * Directions from where you are, through `points`, ending at the last one. A trip with more stops than one
 * link can carry becomes several links in order, each starting where the one before ended.
 */
export function googleTrip(points: Point[]): string[] {
  const out: string[] = [];
  for (let i = 0; i < points.length; i += MAX_BETWEEN + 1) {
    const part = points.slice(i, i + MAX_BETWEEN + 1);
    const between = part.slice(0, -1);
    out.push(`https://www.google.com/maps/dir/?api=1${i ? `&origin=${q(pair(points[i - 1]))}` : ''}&destination=${q(pair(part[part.length - 1]))}${between.length ? `&waypoints=${q(between.map(pair).join('|'))}` : ''}&travelmode=driving${i ? '' : '&dir_action=navigate'}`);
  }
  return out;
}
