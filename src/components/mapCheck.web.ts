import { fetchJson } from '../services/http';

/** The browser preview draws OpenFreeMap */
export const mapReachable = () => fetchJson('the map', 'https://tiles.openfreemap.org/planet', {}, 15000).then(() => true, () => false);
