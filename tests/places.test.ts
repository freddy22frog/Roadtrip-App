import { afterEach, describe, expect, it, vi } from 'vitest';
import { completeAddress, looksLikeAddress, parseAddress } from '../src/domain/address';
import { settle, step } from '../src/domain/panel';
import { searchTowns } from '../src/domain/towns';
import { isTrip } from '../src/domain/trips';
import { zoneFor } from '../src/domain/zones';
import { parseCensus, parsePhoton, searchPlaces, withTimeZone } from '../src/services/places';

// Answers are made up in the shape each service documents. Nothing here calls a real server.
afterEach(() => vi.unstubAllGlobals());

const feature = (properties: object, lng = -95.93, lat = 41.26) => ({ geometry: { coordinates: [lng, lat] as [number, number] }, properties: { countrycode: 'US', state: 'Nebraska', ...properties } });
const house = feature({ type: 'house', housenumber: '123', street: 'Main Street', city: 'Omaha', postcode: '68102' });
const street = feature({ type: 'street', name: 'Main Street', city: 'Omaha', postcode: '68102', osm_value: 'residential' });
const town = feature({ type: 'city', name: 'Moab', state: 'Utah', osm_value: 'town' }, -109.55, 38.57);
const census = { result: { addressMatches: [{ matchedAddress: '123 NE MAIN ST, OMAHA, NE, 68102', coordinates: { x: -95.94, y: 41.25 }, addressComponents: { city: 'OMAHA', state: 'NE', zip: '68102' } }] } };

/** Answers each service by its address. An Error stands for no signal. */
function services(answers: { photon?: unknown; census?: unknown; zone?: unknown }) {
  const f = vi.fn(async (url: string, _i?: RequestInit) => {
    const a = url.includes('photon') ? answers.photon : url.includes('census') ? answers.census : answers.zone;
    if (a === undefined || a instanceof Error) throw new TypeError('network');
    return new Response(JSON.stringify(a));
  });
  vi.stubGlobal('fetch', f);
  return { f, urls: () => f.mock.calls.map((c) => c[0]) };
}

describe('reading an address', () => {
  it('splits a full street address', () => {
    expect(parseAddress('123 Main St, Omaha, NE 68102')).toEqual({ number: '123', street: 'Main St', city: 'Omaha', state: 'NE', zip: '68102' });
    expect(parseAddress('123 Main St, Omaha, Nebraska')).toMatchObject({ city: 'Omaha', state: 'NE', zip: null });
    expect(parseAddress('123 Main St, Omaha NE 68102-1234, USA')).toMatchObject({ city: 'Omaha', state: 'NE', zip: '68102' });
    expect(parseAddress('123 Main St, Omaha')).toMatchObject({ city: 'Omaha', state: null });
    expect(parseAddress('5 Oak Ave, Kansas City, MO')).toMatchObject({ city: 'Kansas City', state: 'MO' });
    expect(parseAddress('5 Oak Ave, Wheeling West Virginia')).toMatchObject({ city: 'Wheeling', state: 'WV' });
  });
  it('leaves towns and place names alone', () => {
    for (const q of ['Denver', 'Denver, CO', 'Omaha, NE 68102', 'Mount Rushmore', '68102']) expect(looksLikeAddress(q), q).toBe(false);
    for (const q of ['123 Main St', '123 Main St, Omaha, NE', '4600 Silver Hill Rd 20233']) expect(looksLikeAddress(q), q).toBe(true);
  });
});

describe('Photon results', () => {
  it('shows the street or name first and the town, state and ZIP second', () => {
    const cafe = feature({ type: 'house', name: 'Sample Cafe', housenumber: '9', street: 'Elm Street', city: 'Omaha', postcode: '68102', osm_value: 'cafe' });
    expect(parsePhoton({ features: [house, cafe, town] }).map((p) => [p.name, p.detail])).toEqual([
      ['123 Main Street', 'Omaha, NE 68102'], ['Sample Cafe', '9 Elm Street, Omaha, NE 68102'], ['Moab', 'Utah'],
    ]);
    expect(parsePhoton({ features: [house] })[0]).toMatchObject({ lat: 41.26, lng: -95.93, region: 'Nebraska', city: 'Omaha', timeZone: 'America/Chicago' });
  });
  it('drops other countries, whole states and repeats', () => {
    const list = parsePhoton({ features: [feature({ name: 'Denver', countrycode: 'GB' }), feature({ name: 'Nebraska', type: 'state' }), street, street] });
    expect(list.map((p) => p.name)).toEqual(['Main Street']);
  });
});

describe('US Census results', () => {
  it('are turned into the same shape, with normal capitals', () => {
    expect(parseCensus(census)).toEqual([{ name: '123 NE Main St', detail: 'Omaha, NE 68102', city: 'Omaha', region: 'Nebraska', house: '123', lat: 41.25, lng: -95.94, timeZone: 'America/Chicago' }]);
    expect(parseCensus({ result: { addressMatches: [] } })).toEqual([]);
  });
  const full = '123 Main St, Omaha, NE 68102';
  it('are asked only after the search key, when the map lacks the house number', async () => {
    const typed = services({ photon: { features: [street] }, census });
    expect((await searchPlaces(full)).places.map((p) => p.name)).toEqual(['Main Street']);
    expect(typed.urls()).toHaveLength(1);
    const sent = services({ photon: { features: [street] }, census });
    expect((await searchPlaces(full, { submit: true })).places.map((p) => p.name)).toEqual(['123 NE Main St', 'Main Street']);
    expect(sent.urls()[1]).toContain('onelineaddress?address=123%20Main%20St%2C%20Omaha%2C%20NE%2068102&benchmark=Public_AR_Current');
    const exact = services({ photon: { features: [house] }, census });
    await searchPlaces(full, { submit: true });
    expect(exact.urls()).toHaveLength(1);
  });
  it('says so when the house number is nowhere', async () => {
    services({ photon: { features: [street] }, census: { result: { addressMatches: [] } } });
    expect((await searchPlaces(full, { submit: true })).note).toMatch(/wasn't found/);
    expect((await searchPlaces('123 Main St', { submit: true })).note).toMatch(/city and state/);
    services({ photon: { features: [street] } });
    expect((await searchPlaces(full, { submit: true })).note).toMatch(/couldn't be looked up/);
  });
  it('still answer when the autocomplete server is down', async () => {
    services({ census });
    expect((await searchPlaces(full, { submit: true })).places[0].name).toBe('123 NE Main St');
  });
});

describe('searching', () => {
  it('waits for three characters and leans toward a nearby spot, roughly', async () => {
    const s = services({ photon: { features: [town] } });
    expect((await searchPlaces('Mo')).places).toEqual([]);
    expect(s.urls()).toEqual([]);
    await searchPlaces('Moab', { near: [-104.985, 39.739] });
    expect(s.urls().find((u) => u.includes('photon'))).toContain('q=Moab&limit=15&lang=en&lat=39.7&lon=-105.0');
  });
  it('still finds city and state input', async () => {
    services({ photon: { features: [town] } });
    expect((await searchPlaces('Moab, UT')).places[0]).toMatchObject({ name: 'Moab', region: 'Utah', lat: expect.closeTo(38.57, 1) });
  });
  it('can be cancelled', async () => {
    const ctl = new AbortController();
    ctl.abort();
    services({ photon: new Error() });
    await expect(searchPlaces('Moab, UT', { signal: ctl.signal })).rejects.toThrow();
  });
});

describe('without signal', () => {
  it('finds towns saved in the app, however the state is typed', async () => {
    services({});
    for (const q of ['Moab', 'Moab, UT', 'Moab UT', 'moab, utah']) {
      const r = await searchPlaces(q);
      expect(r.places[0], q).toMatchObject({ name: 'Moab', region: 'Utah', timeZone: 'America/Denver' });
      expect(r.note).toMatch(/couldn't be reached/);
    }
  });
  it('offers the town of a street address, and says it is not the address', async () => {
    services({});
    const r = await searchPlaces('123 Main St, Omaha, NE 68102', { submit: true });
    expect(r.places[0].name).toBe('Omaha');
    expect(r.note).toMatch(/not exact addresses/);
  });
  it('reports the problem when no town matches', async () => {
    services({});
    await expect(searchPlaces('Zzyzzx Qqq')).rejects.toMatchObject({ kind: 'offline' });
    expect(searchTowns('Springfield, MO')[0].region).toBe('MO');
  });
});

describe('choosing a result', () => {
  const found = parsePhoton({ features: [house] })[0];
  it('asks for the exact time zone and keeps the estimate without it', async () => {
    services({ zone: { timezone: 'America/Denver' } });
    expect(await withTimeZone(found)).toEqual({ name: '123 Main Street', region: 'Nebraska', city: 'Omaha', detail: 'Omaha, NE 68102', lat: 41.26, lng: -95.93, timeZone: 'America/Denver' });
    services({});
    expect((await withTimeZone(found)).timeZone).toBe('America/Chicago');
  });
  it('picks a zone by state, and by side where a state has two', () => {
    expect([zoneFor('NE', -95.9), zoneFor('NE', -103), zoneFor('TX', -106.4), zoneFor('AZ', -112), zoneFor(null, -74)])
      .toEqual(['America/Chicago', 'America/Denver', 'America/Denver', 'America/Phoenix', 'America/New_York']);
  });
  it('makes a place a saved trip accepts', async () => {
    services({});
    const p = await withTimeZone(found);
    expect(isTrip({ id: 'a', name: 'b', from: p, to: p, stops: [], depart: 0, routeIndex: 0, vehicleId: 'v', updatedAt: 0 })).toBe(true);
  });
});

describe('small towns and spelling', () => {
  const answer = { results: [
    { name: 'Black Hawk', admin1: 'Colorado', country_code: 'US', latitude: 39.797, longitude: -105.494, timezone: 'America/Denver' },
    { name: 'Blackhawk', admin1: 'South Dakota', country_code: 'US', latitude: 44.151, longitude: -103.308, timezone: 'America/Denver' },
  ] };
  const both = (townsUp: boolean, photon: unknown) => vi.stubGlobal('fetch', vi.fn(async (url: string) => {
    const a = url.includes('photon') ? photon : townsUp ? answer : undefined;
    if (!a) throw new TypeError('network');
    return new Response(JSON.stringify(a));
  }));
  it.each(['Black Hawk SD', 'Black Hawk, SD', 'blackhawk, south dakota'])('finds %s however it is spelled', async (q) => {
    for (const up of [true, false]) {
      both(up, { features: [] });
      expect((await searchPlaces(q)).places.map((p) => [p.name, p.region])).toEqual([['Blackhawk', 'South Dakota']]);
    }
  });
  it('asks Photon with the state spelled out, and keeps other states out', async () => {
    const other = feature({ type: 'street', name: 'Black Hawk Road', state: 'Iowa' });
    const near = feature({ type: 'street', name: 'Black Hawk Road', state: 'South Dakota', city: 'Rapid City' }, -103.3, 44.1);
    both(true, { features: [other, near] });
    const r = await searchPlaces('Black Hawk, SD');
    expect(r.places.map((p) => p.name)).toEqual(['Blackhawk', 'Black Hawk Road']);
    expect(vi.mocked(fetch).mock.calls.map((c) => String(c[0])).join()).toContain('q=Black%20Hawk%2C%20South%20Dakota');
  });
  it('reads saint, mount and fort', () => {
    expect(searchTowns('St Paul, MN')[0].name).toBe('Saint Paul');
    expect(searchTowns('Ft Collins')[0].name).toBe('Fort Collins');
  });
  it('knows when an address is finished', () => {
    expect([completeAddress('123 Main St, Omaha, NE'), completeAddress('123 Main St 68102'), completeAddress('123 Main St'), completeAddress('Omaha, NE')]).toEqual([true, true, false, false]);
  });
});

describe('the drag bar', () => {
  const presets = [100, 400, 700];
  it('stays where it was left, or settles on a preset close by', () => {
    expect([settle(250, presets), settle(420, presets), settle(10, presets), settle(9999, presets)]).toEqual([250, 400, 100, 700]);
  });
  it('steps through the presets when tapped', () => {
    expect([step(100, presets), step(250, presets), step(700, presets), step(400, presets, -1)]).toEqual([400, 400, 100, 100]);
  });
});
