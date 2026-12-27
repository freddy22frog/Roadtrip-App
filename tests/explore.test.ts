import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import osm from './fixtures/overpass-denver-laramie.json';
import visits from './fixtures/overpass-sample-visits.json';
import valhalla from './fixtures/valhalla-denver-slc.json';
import { markOf, markPoints, nearest } from '../src/components/marks';
import { alongRoute, makeMatcher, searchLine, sections, uncovered } from '../src/domain/corridor';
import { areaPrice, areasFor } from '../src/domain/fuelAreas';
import { distanceMi } from '../src/domain/geo';
import { hoursText, openAt, parseHours } from '../src/domain/hours';
import { googleTrip, rateLinks, wazeDirections } from '../src/domain/links';
import { mergePlaces, placeName, readPlace, readPlaces } from '../src/domain/places';
import { restroomsAhead } from '../src/domain/restrooms';
import { atHour, dayNumber, dayText, fromWall, isoDay } from '../src/domain/time';
import { buildTimeline, mileAt, timeAt } from '../src/domain/timeline';
import { regionAt, townsAlong } from '../src/domain/towns';
import type { LngLat, Route } from '../src/domain/types';
import { parseEia } from '../src/services/fuel';
import { ServiceError } from '../src/services/http';
import { filterText } from '../src/domain/filters';
import { placeHere } from '../src/services/location';
import { addStop } from '../src/domain/trips';
import { clearServers, roadQuery, search } from '../src/services/overpass';
import { parseRoutes, type ValhallaResponse } from '../src/services/routing';

vi.mock('expo-location', () => ({}));
const Z = 'America/Denver';
const slc = parseRoutes(valhalla as unknown as ValhallaResponse)[0];
const match = makeMatcher(slc);
const found = readPlaces(osm.elements);
const line = (coords: LngLat[]): Route => {
  const mi = [0];
  for (let i = 1; i < coords.length; i++) mi.push(mi[i - 1] + distanceMi(coords[i - 1], coords[i]));
  const miles = mi[mi.length - 1];
  return { id: 'x', name: 'x', coords, mi, sec: mi.map((m) => m * 60), miles, seconds: miles * 60, roads: [], stopMi: [] };
};
const fuel = (id: number, at: LngLat, tags: Record<string, string> = {}) => readPlace({ type: 'node', id, lat: at[1], lon: at[0], tags: { amenity: 'fuel', ...tags } })!;

describe('places along a real route', () => {
  const all = alongRoute(slc, match, found);
  it('finds truck stops with their exits, once each', () => {
    expect(all.map((x) => x.mi)).toEqual([...all.map((x) => x.mi)].sort((a, b) => a - b));
    const cheyenne = all.filter((x) => x.mi > 85 && x.mi < 110 && ["Love's", 'Flying J'].includes(x.place.brand ?? ''));
    expect(cheyenne.filter((x) => x.place.brand === 'Flying J')).toHaveLength(1);
    for (const x of cheyenne) {
      expect(x.place.truckStop).toBe(true);
      expect(x.exit).toMatch(/exit \d/i);
    }
    const summit = all.find((x) => /Summit Rest Area/.test(x.place.name))!;
    expect(summit.place).toMatchObject({ kind: 'rest', toilets: true, hours: '24/7' });
    expect(all.filter((x) => x.place.kind !== 'stay').every((x) => x.off <= 2)).toBe(true);
  });
  it('lists a place twice when the road is driven twice, once at a turnaround', () => {
    const r = line([[-105, 40], [-104.8, 40], [-104.6, 40], [-104.8, 40], [-105, 40]]);
    const hits = makeMatcher(r)([-104.9, 40.01], 2);
    expect(hits).toHaveLength(2);
    expect(hits[0].off).toBeCloseTo(0.69, 1);
    expect(hits[0].mi + hits[1].mi).toBeCloseTo(r.miles, 1);
    expect(makeMatcher(r)([-104.6, 40.01], 2)).toHaveLength(1);
  });
  it('searches only new road', () => {
    expect(uncovered(slc, [])).toEqual([[0, expect.closeTo(slc.miles, 5)]]);
    const parts = sections(uncovered(slc, []), 75);
    expect(parts.length).toBe(Math.ceil(slc.miles / 75));
    const rest = uncovered(slc, [searchLine(slc, parts[0]), searchLine(slc, parts[2])]);
    expect(rest).toHaveLength(2);
    expect(rest[0][0]).toBeCloseTo(parts[1][0], -0.5);
    expect(uncovered(slc, parts.map((p) => searchLine(slc, p)))).toEqual([]);
  });
  it('spreads towns out and knows states', () => {
    const towns = townsAlong(match, slc.miles);
    expect(towns.map((x) => x.name)).toEqual(expect.arrayContaining(['Laramie', 'Rawlins', 'Rock Springs', 'Evanston']));
    expect(regionAt([-105.6, 41.3])).toBe('WY');
  });
});

describe('reading and joining places', () => {
  it('joins pumps, shop and restroom, keeps different brands apart', () => {
    const list = mergePlaces([
      fuel(1, [-105, 40], { brand: "Love's", hgv: 'no' }), fuel(2, [-105.001, 40], { brand: "Love's", hgv: 'yes' }), fuel(3, [-105.0005, 40]),
      readPlace({ type: 'node', id: 4, lat: 40, lon: -105.0003, tags: { amenity: 'toilets' } })!,
      fuel(5, [-105.001, 40.0003], { brand: 'Shell' }),
    ]);
    expect(list.map((p) => p.brand).sort()).toEqual(["Love's", 'Shell']);
    expect(list.find((p) => p.brand === "Love's")).toMatchObject({ trucks: true, toilets: true });
  });
  it('skips private and closed places, and never turns a missing tag into no', () => {
    expect(fuel(1, [-105, 40], { access: 'private' })).toBeNull();
    expect(readPlace({ tags: { amenity: 'fuel' } })).toBeNull();
    expect(fuel(1, [-105, 40])).toMatchObject({ toilets: null, trucks: null, diesel: null });
    expect(placeName(fuel(1, [-105, 40]))).toBe('Gas station');
    expect(readPlaces([null, 3, {}])).toEqual([]);
  });
  it('recognizes brands without false matches', () => {
    const b = (name: string) => fuel(1, [-105, 40], { name }).brand;
    expect([b('TA Express'), b('Pilot Travel Center'), b('Petro'), b('Petroleum Depot'), b('Costco Gasoline'), b('Glove Store'), b('Taos Gas')])
      .toEqual(['TA', 'Pilot', 'Petro', null, 'Costco', null, null]);
    const h = (name: string) => readPlace({ type: 'way', id: 1, center: { lat: 40, lon: -105 }, tags: { tourism: 'hotel', name } })!.brand;
    expect([h('Hampton Inn & Suites'), h('Fairfield Inn'), h('Holiday Inn Express'), h('Super 8'), h('Elk Lodge')]).toEqual(['Hilton', 'Marriott', 'IHG', 'Wyndham', null]);
  });
});

describe('opening hours', () => {
  const at = (h: number, d = 24) => fromWall({ y: 2026, mo: 12, d, h, mi: 0 }, Z); // Thursday the 24th
  it('reads common patterns and leaves the rest unknown', () => {
    expect(openAt('24/7', at(3), Z)).toBe(true);
    expect(openAt('Mo-Fr 08:00-17:00; Sa 09:00-12:00', at(9), Z)).toBe(true);
    expect(openAt('Mo-Fr 08:00-17:00; Sa 09:00-12:00', at(13, 26), Z)).toBe(false);
    expect(openAt('06:00-02:00', at(1), Z)).toBe(true);
    expect(openAt('06:00-02:00', at(3), Z)).toBe(false);
    expect(openAt('Fr-Mo 08:00-10:00', at(9, 27), Z)).toBe(true);
    expect(openAt('sunrise-sunset', at(9), Z)).toBeNull();
    expect(parseHours('Apr-Oct 08:00-17:00')).toBeNull();
    expect(hoursText(null, at(9), Z)).toBe('Hours not listed');
  });
});

describe('restrooms ahead', () => {
  const r = line([[-105, 40], [-103, 40], [-101, 40]]);
  const m = makeMatcher(r);
  const wc = (id: number, lng: number, tags = {}) => fuel(id, [lng, 40.001], { toilets: 'yes', ...tags });
  const run = (places: ReturnType<typeof fuel>[], over = {}) => restroomsAhead(alongRoute(r, m, places), { mi: 0, miles: r.miles, now: 0, drive: (x) => x * 60, zone: () => Z, missing: [], ...over });
  it('orders them, warns about gaps, and skips ones without a restroom', () => {
    const out = run([wc(1, -104.8), fuel(2, [-104.5, 40.001]), fuel(3, [-104.4, 40.001], { toilets: 'no' }), wc(4, -102.5), wc(5, -104.7, { brand: 'Costco' })]);
    expect(out.map((x) => [x.place.id, x.confirmed])).toEqual([['n1', true], ['n2', false], ['n4', true]]);
    expect(out[1].gap).toBeGreaterThan(90);
    expect(out[2].last).toBe(true);
  });
  it("makes no promise about road that hasn't been searched", () => {
    const out = run([wc(1, -104.8), wc(4, -102.5)], { missing: [[50, 100]] });
    expect(out[0].gap).toBeNull();
    expect(out[1].last).toBe(true);
  });
});

describe('clock along the route', () => {
  it('keeps a long stop from smearing nearby arrival times', () => {
    const r = { ...line([[-105, 40], [-103, 40], [-101, 40]]), stopMi: [100] };
    const tl = buildTimeline(r, [], 0, { fallbackZone: Z, stopMinutes: [600] });
    expect(timeAt(tl, 99)).toBeCloseTo(99 * 60, 0);
    expect(timeAt(tl, 101)).toBeCloseTo(101 * 60 + 36000, 0);
    expect(mileAt(tl, 100 * 60 + 18000)).toBeCloseTo(100, 3);
    expect(tl.clockAt[tl.clockAt.length - 1]).toBe(tl.arrive);
  });
  it('counts days and hours in local time', () => {
    const t = fromWall({ y: 2026, mo: 12, d: 25, h: 1, mi: 30 }, Z);
    const day = dayNumber(t, Z);
    expect(isoDay(day)).toBe('2026-12-25');
    expect(dayText(day)).toBe('Fri, Dec 25');
    expect(atHour(day, 5, Z) - t).toBe(3.5 * 3600);
  });
});

describe('area prices', () => {
  const rows = parseEia({ response: { data: [
    { period: '2026-12-21', duoarea: 'SCO', product: 'EPMR', value: '3.05' }, { period: '2026-12-14', duoarea: 'SCO', product: 'EPMR', value: '2.95' },
    { period: '2026-12-21', duoarea: 'R40', product: 'EPMR', value: 3.2 }, { period: '2026-12-21', duoarea: 'R40', product: 'EPD2D', value: 3.8 },
    { period: '2026-12-21', duoarea: 'NUS', product: 'EPMP', value: 4 }, { period: '2026-12-21', duoarea: 'SCO', product: 'EPD2D', value: null },
  ] } });
  it('uses the smallest area EIA covers', () => {
    expect(areaPrice(rows, 'CO', 'regular')).toEqual({ name: 'Colorado', price: 3.05, week: '2026-12-21' });
    expect(areaPrice(rows, 'CO', 'diesel')?.name).toBe('Rocky Mountain');
    expect(areaPrice(rows, 'WY', 'premium')?.name).toBe('US');
    expect(areaPrice(rows, 'AB', 'regular')).toBeNull();
    expect(areaPrice(rows, 'WY', 'mid')).toBeNull();
    for (const s of 'AL AK AZ AR CA CO CT DE DC FL GA HI ID IL IN IA KS KY LA ME MD MA MI MN MS MO MT NE NV NH NJ NM NY NC ND OH OK OR PA RI SC SD TN TX UT VT VA WA WV WI WY'.split(' ')) expect(areasFor(s).length).toBeGreaterThan(2);
  });
});

describe('links', () => {
  const p = (n: number) => ({ lat: 40 + n, lng: -105 });
  it('starts the trip from where you are, through every stop', () => {
    const [one] = googleTrip([p(0)]).map((u) => new URL(u).searchParams);
    expect([one.get('origin'), one.get('destination'), one.get('waypoints'), one.get('dir_action')]).toEqual([null, '40.00000,-105.00000', null, 'navigate']);
    const three = new URL(googleTrip([p(0), p(1), p(2)])[0]).searchParams;
    expect(three.get('waypoints')).toBe('40.00000,-105.00000|41.00000,-105.00000');
    expect(three.get('destination')).toBe('42.00000,-105.00000');
  });
  it('splits a trip with too many stops without losing any', () => {
    const points = Array.from({ length: 14 }, (_, i) => p(i));
    const parts = googleTrip(points).map((u) => new URL(u).searchParams);
    expect(parts).toHaveLength(2);
    expect(parts[1].get('origin')).toBe(parts[0].get('destination'));
    expect(parts.flatMap((x) => [...(x.get('waypoints')?.split('|') ?? []), x.get('destination')])).toHaveLength(14);
    expect(wazeDirections([-105, 40])).toBe('https://waze.com/ul?ll=40.00000%2C-105.00000&navigate=yes');
  });
  it('fills rate searches with dates and guests', () => {
    const links = rateLinks({ town: 'Rock Springs', region: 'WY', at: [-109.2, 41.59], checkIn: dayNumber(fromWall({ y: 2026, mo: 12, d: 31, h: 18, mi: 0 }, Z), Z), nights: 1, adults: 2, children: 1, hotel: { name: 'Hampton Inn', brand: 'Hilton' } });
    expect(links.map((l) => l.name)).toEqual(['Airbnb', 'Vrbo', 'Google Hotels', 'Hilton']);
    const air = new URL(links[0].url);
    expect(air.pathname).toBe('/s/Rock-Springs--Wyoming--United-States/homes');
    expect([air.searchParams.get('checkin'), air.searchParams.get('checkout'), air.searchParams.get('adults'), air.searchParams.get('children')]).toEqual(['2026-12-31', '2027-01-01', '2', '1']);
    expect(new URL(links[1].url).searchParams.get('startDate')).toBe('2026-12-31');
  });

  const stay = (brand: string, code?: string) => rateLinks({ town: 'Rock Springs', region: 'WY', at: [-109.2, 41.59], checkIn: dayNumber(fromWall({ y: 2026, mo: 12, d: 31, h: 18, mi: 0 }, Z), Z), nights: 2, adults: 2, children: 1, hotel: { name: 'A hotel', brand, code } }).at(-1)!;
  const params = (url: string) => Object.fromEntries(new URL(url).searchParams);
  it('carries the search to Hilton, Marriott and IHG', () => {
    expect(params(stay('Hilton').url)).toMatchObject({ query: 'Rock Springs, WY', arrivalDate: '2026-12-31', departureDate: '2027-01-02', room1NumAdults: '2', room1NumChildren: '1' });
    expect(params(stay('Hilton', 'RKSRSHX').url)).toMatchObject({ ctyhocn: 'RKSRSHX', arrivalDate: '2026-12-31' });
    expect(params(stay('Marriott').url)).toMatchObject({ 'destinationAddress.city': 'Rock Springs', fromDate: '12/31/2026', toDate: '01/02/2027', numAdultsPerRoom: '2' });
    // December is month 11 to IHG, and January is 00
    expect(params(stay('IHG').url)).toMatchObject({ qCiD: '31', qCiMy: '112026', qCoD: '2', qCoMy: '002027', qAdlt: '2', qChld: '1' });
    expect(stay('Wyndham').url).toBe('https://www.wyndhamhotels.com/');
  });
  it('reads a Hilton hotel code from its web address', () => {
    const hotel = (website: string) => readPlace({ type: 'node', id: 1, lat: 41.6, lon: -109.2, tags: { tourism: 'hotel', name: 'Hampton Inn', website } })!.code;
    expect(hotel('https://www.hilton.com/en/hotels/rksrshx-hampton-inn-rock-springs/')).toBe('RKSRSHX');
    expect(hotel('https://www.hilton.com/en/hotels/wyoming/hampton-inn-rock-springs-RKSHPHX/index.html')).toBe('RKSHPHX');
    expect(hotel('https://www.hilton.com/en/hotels/')).toBeUndefined();
    expect(hotel('https://example.com/hotel')).toBeUndefined();
  });
});

describe('map data server', () => {
  beforeEach(() => { clearServers(); vi.useFakeTimers(); });
  afterEach(() => { vi.unstubAllGlobals(); vi.useRealTimers(); });
  const kind = (x: Promise<unknown>) => x.then(() => 'ok', (e) => (e instanceof ServiceError ? e.kind : String(e)));
  const answer = (...list: [number, unknown, Record<string, string>?][]) => {
    let i = 0;
    const f = vi.fn(async (..._a: unknown[]) => { const [status, body, headers] = list[Math.min(i++, list.length - 1)]; return new Response(JSON.stringify(body), { status, headers }); });
    vi.stubGlobal('fetch', f);
    return f;
  };
  it('treats a timed-out empty answer as not searched', async () => {
    answer([200, { elements: [], remark: 'runtime error: Query timed out in "query" at line 3 after 73 seconds.' }]);
    expect(await kind(search('q'))).toBe('timeout');
  });
  it('tries the second server, and says which app is asking', async () => {
    const f = answer([429, {}], [200, { elements: osm.elements.slice(0, 5) }]);
    expect((await search('q')).length).toBeGreaterThan(0);
    expect(f).toHaveBeenCalledTimes(2);
    expect(f.mock.calls[0][0]).not.toBe(f.mock.calls[1][0]);
    expect((f.mock.calls[0][1] as RequestInit).headers).toMatchObject({ 'User-Agent': expect.stringContaining('RoadTrip') });
  });
  it('stops asking while a server says to stay away', async () => {
    const f = answer([429, {}, { 'retry-after': '8000' }]);
    expect(await kind(search('q'))).toBe('limit');
    expect(await kind(search('q'))).toBe('limit');
    expect(f).toHaveBeenCalledTimes(2);
  });
  it('waits, then retries a short pause', async () => {
    const f = answer([504, {}], [504, {}], [200, { elements: [] }]);
    const p = search('q');
    await vi.advanceTimersByTimeAsync(32000);
    expect(await p).toEqual([]);
    expect(f).toHaveBeenCalledTimes(3);
  });
  it('builds a short query', () => expect(roadQuery('road', searchLine(slc, [0, 75])).length).toBeLessThan(12000));
});

describe('dots on the map', () => {
  const loves = fuel(1, [-105, 40], { brand: "Love's" });
  const wc = readPlace({ type: 'node', id: 2, lat: 40.001, lon: -105, tags: { amenity: 'toilets' } })!;
  const inn = readPlace({ type: 'node', id: 3, lat: 40.01, lon: -105, tags: { tourism: 'hotel', name: 'Quality Inn' } })!;
  const marks = [loves, wc, inn].map((p) => markOf(p.id, p, inn.id));
  it('carry a name and an icon, with the chosen one kept apart', () => {
    expect(marks.map((m) => [m.name, m.icon, m.on])).toEqual([["Love's", 'fuel', false], ['Public restroom', 'potty', false], ['Quality Inn', 'stay', true]]);
    expect(markPoints(marks, true).features.map((f) => f.properties!.key)).toEqual([inn.id]);
    expect(markPoints(marks, false).features).toHaveLength(2);
  });
  it('give the one closest to the tap', () => {
    expect(nearest(markPoints(marks, false).features, [-105, 40.0009])!.properties!.key).toBe(wc.id);
    expect(nearest([], [-105, 40])).toBeUndefined();
  });
});

describe('planning', () => {
  const p = (name: string, lng: number) => ({ name, region: '', lat: 40, lng, timeZone: Z });
  it('starts at the exact spot, named after the closest town', () => {
    expect(placeHere([-104.99, 40.4])).toMatchObject({ name: 'Near Loveland', region: 'Colorado', lat: 40.4, lng: -104.99 });
    expect(placeHere([2.35, 48.85])).toBeNull();
  });
  it('keeps stops in order until both ends are chosen, then places them along the way', () => {
    const names = (l: { place: { name: string } }[]) => l.map((x) => x.place.name);
    const two = addStop(null, null, addStop(p('A', -110), null, [], p('C', -100)), p('B', -105));
    expect(names(two)).toEqual(['C', 'B']);
    expect(names(addStop(p('A', -110), p('D', -90), [two[0]], p('B', -105)))).toEqual(['B', 'C']);
  });
});

describe('filter summary', () => {
  const none = { ev: false, grade: 'Regular', truckStops: false, onlyStars: false, large: false, leftMi: null };
  it('names every filter that hides stations', () => {
    expect(filterText(none)).toBe('Regular');
    expect(filterText({ ...none, truckStops: true, onlyStars: true, large: true, leftMi: 210.4 })).toBe('Regular, truck stops only, favorites only, large vehicle, 210 miles of fuel left');
    expect(filterText({ ...none, ev: true, truckStops: true, leftMi: 100 })).toBe('Fast chargers, 100 miles of charge left');
  });
});

describe('food and sights', () => {
  const sample = readPlaces(visits.elements);
  it('reads what each place is', () => {
    expect(sample.map((p) => [p.kind, p.type])).toEqual([
      ['food', 'Mexican'], ['food', 'Café'], ['food', 'Burger'], ['food', 'Restaurant'],
      ['sight', 'Museum'], ['sight', 'Historic fort'], ['sight', 'Viewpoint'], ['sight', 'Attraction'],
    ]);
  });
  it('leaves out places with no name', () => {
    expect(readPlace({ type: 'node', id: 1, lat: 40, lon: -105, tags: { amenity: 'restaurant' } })).toBeNull();
  });
  it('keeps sights farther from the road than food', () => {
    const along = alongRoute(slc, match, sample);
    // The route passes the fort twice, so it is listed twice
    expect(along).toHaveLength(9);
    expect(along.every((x) => x.off <= (x.place.kind === 'food' ? 0.5 : 5))).toBe(true);
  });
  it('asks only for what the tab shows', () => {
    const spot: LngLat[] = [[-105, 40], [-105, 40.1]];
    expect(roadQuery('food', spot)).toContain('fast_food');
    expect(roadQuery('food', spot)).not.toContain('historic');
    expect(roadQuery('sights', spot)).toContain('historic');
  });
});
