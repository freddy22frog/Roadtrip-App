import { parseRadarTime, probeUrl, RADAR_META, radarFrames } from '../domain/radar';
import { fetchJson, ServiceError } from './http';

const NAME = 'the radar service';

/** The time of the newest radar picture. Throws unless its pictures can be fetched too. */
export async function radarTime(signal?: AbortSignal): Promise<number> {
  const time = parseRadarTime(await fetchJson(NAME, `${RADAR_META}?at=${Math.floor(Date.now() / 60000)}`, {}, 10000, signal));
  if (time === null) throw new ServiceError('data', NAME);
  // A map layer says nothing when its pictures fail, and an empty layer would look like clear skies
  const ok = await fetch(probeUrl(radarFrames(time)[11].url), { signal }).then((r) => r.ok, () => false);
  if (!ok) throw new ServiceError('server', NAME);
  return time;
}
