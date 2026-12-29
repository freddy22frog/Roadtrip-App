// Radar pictures from the Iowa Environmental Mesonet: the NEXRAD mosaic of the lower 48, public domain, no key.
// The newest picture and the eleven before it, five minutes apart.

export const RADAR_HOST = 'https://mesonet.agron.iastate.edu';
export const RADAR_META = `${RADAR_HOST}/data/gis/images/4326/USCOMP/n0q_0.json`;
/** A new picture is made every five minutes and takes a few to arrive. Older than this isn't shown as current. */
export const RADAR_STALE_SEC = 20 * 60;
/** The mosaic is about half a mile to a pixel, which this zoom already shows */
export const RADAR_MAX_ZOOM = 8;

export type Frame = { time: number; url: string };

/** When the newest picture was taken, in seconds. null if the answer can't be read. */
export function parseRadarTime(r: unknown): number | null {
  const valid = (r as { meta?: { valid?: unknown } } | null)?.meta?.valid;
  const ms = typeof valid === 'string' ? Date.parse(valid) : NaN;
  return Number.isFinite(ms) ? Math.round(ms / 1000) : null;
}

export const isCurrent = (time: number, now: number) => now - time <= RADAR_STALE_SEC;

/** Oldest first. The newest picture's time is on the end of each address, so an old copy is never reused. */
export function radarFrames(latest: number): Frame[] {
  return Array.from({ length: 12 }, (_, i) => {
    const back = (11 - i) * 5;
    const layer = `nexrad-n0q-900913${back ? `-m${String(back).padStart(2, '0')}m` : ''}`;
    return { time: latest - back * 60, url: `${RADAR_HOST}/cache/tile.py/1.0.0/${layer}/{z}/{x}/{y}.png?t=${latest}` };
  });
}
/** One tile over the middle of the country, to learn whether pictures are being served at all */
export const probeUrl = (url: string) => url.replace('{z}', '4').replace('{x}', '3').replace('{y}', '6');
