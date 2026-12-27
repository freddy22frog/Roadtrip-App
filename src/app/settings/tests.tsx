import { DENVER, type Result, Results, SPRINGS, useCheck } from '../../components/checks';
import { Screen } from '../../components/Screen';
import { Btn, Txt } from '../../components/ui';
import { clearAlerts, getAlerts } from '../../services/alerts';
import { explain } from '../../services/http';
import { census, photon } from '../../services/places';
import { getRoutes } from '../../services/routing';
import { clearForecasts, getForecasts } from '../../services/weather';

export default function Tests() {
  const c = useCheck();
  const check = () => c.run(async () => {
    const one = async (name: string, f: () => Promise<string>): Promise<Result> => {
      const t0 = Date.now();
      try {
        const text = await f();
        return { ok: true, text: `${name}: ${text} in ${((Date.now() - t0) / 1000).toFixed(1)} s` };
      } catch (e) {
        return { ok: false, text: `${name}: ${explain(e)}` };
      }
    };
    clearForecasts();
    clearAlerts();
    return Promise.all([
      one('Address search', async () => `${(await photon.search('Denver, CO', null)).length} found`),
      one('US address lookup', async () => `${(await census.search('4600 Silver Hill Rd, Washington, DC 20233', null)).length} found`),
      one('Routes', async () => { const r = await getRoutes([DENVER, SPRINGS]); return `${r.length} route${r.length === 1 ? '' : 's'}, ${Math.round(r[0].miles)} mi`; }),
      one('Weather', async () => `${(await getForecasts([[DENVER.lng, DENVER.lat]], 2))[0].time.length} hours of forecast`),
      one('Official alerts', async () => { const n = (await getAlerts([[DENVER.lng, DENVER.lat]]))[0]?.length ?? 0; return `${n} road alert${n === 1 ? '' : 's'} near Denver`; }),
    ]);
  });
  return (
    <Screen title="Test connections">
      <Txt muted>Checks the free services for city search, routes, weather and alerts, using Denver as the example.</Txt>
      <Btn quiet label="Test free services" busy={c.busy} onPress={check} />
      <Results items={c.results} />
    </Screen>
  );
}
