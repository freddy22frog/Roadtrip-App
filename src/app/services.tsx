import { useRouter } from 'expo-router';
import { type ReactNode, useEffect, useState } from 'react';
import { KeyboardAvoidingView, Linking, Pressable, ScrollView, StyleSheet, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { PlacePicker } from '../components/PlacePicker';
import { Btn, IconBtn, Notice, RiskIcon, levelName, Txt } from '../components/ui';
import { addDays, dayNumber, duration, fromWall, monthDay, weekday } from '../domain/time';
import type { Place, RiskLevel } from '../domain/types';
import { areaPrice } from '../domain/fuelAreas';
import { eiaPrices, type FuelMatch, type FuelResult, type FuelStation, googleStations, hereStations, matchStations } from '../services/fuel';
import { explain } from '../services/http';
import { getKey, type KeyName, setKey } from '../services/keys';
import { searchPlaces } from '../services/places';
import { getRoutes } from '../services/routing';
import { getTraffic } from '../services/traffic';
import { clearAlerts, getAlerts } from '../services/alerts';
import { clearForecasts, getForecasts } from '../services/weather';
import { type ThemeMode, useTheme, useThemeMode } from '../theme';

const DENVER: Place = { name: 'Denver', region: 'Colorado', lat: 39.739, lng: -104.985, timeZone: 'America/Denver' };
const SPRINGS: Place = { name: 'Colorado Springs', region: 'Colorado', lat: 38.834, lng: -104.821, timeZone: 'America/Denver' };

export default function Services() {
  const t = useTheme();
  const inset = useSafeAreaInsets();
  const router = useRouter();
  const { mode, setMode } = useThemeMode();
  return (
    <KeyboardAvoidingView behavior="padding" style={{ flex: 1, backgroundColor: t.sheet, paddingTop: inset.top + 8 }}>
      <View style={s.head}>
        <IconBtn name="back" label="Back" onPress={() => (router.canGoBack() ? router.back() : router.replace('/'))} />
        <Txt size={22} weight={800} accessibilityRole="header">Services and display</Txt>
      </View>
      <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ padding: 16, gap: 28, paddingBottom: inset.bottom + 32 }}>
        <Section title="Display">
          <View style={{ flexDirection: 'row', gap: 8 }}>
            {(['auto', 'day', 'night'] as ThemeMode[]).map((m) => (
              <Pressable key={m} accessibilityRole="button" accessibilityState={{ selected: mode === m }} onPress={() => setMode(m)}
                style={[s.seg, { backgroundColor: mode === m ? t.act : t.raise, borderColor: mode === m ? t.act : t.line }]}>
                <Txt weight={700} color={mode === m ? t.onAct : t.ink}>{{ auto: 'Match phone', day: 'Day', night: 'Night' }[m]}</Txt>
              </Pressable>
            ))}
          </View>
        </Section>
        <FreeCheck />
        <TrafficCheck />
        <GasCheck />
        <AreaCheck />
        <Section title="Risk colors">
          {([0, 1, 2, 3, null] as RiskLevel[]).map((l) => (
            <View key={String(l)} style={{ flexDirection: 'row', gap: 10, alignItems: 'center' }}><RiskIcon level={l} /><Txt>{l === null ? 'Unknown, no complete forecast' : levelName(l)}</Txt></View>
          ))}
        </Section>
        <Section title="Where the data comes from">
          <Source name="Map: OpenFreeMap, OpenMapTiles, OpenStreetMap contributors" url="https://www.openstreetmap.org/copyright" />
          <Source name="Routes: Valhalla, hosted by FOSSGIS" url="https://valhalla.openstreetmap.de" />
          <Source name="Weather and city search: Open-Meteo (CC BY 4.0)" url="https://open-meteo.com" />
          <Source name="Official alerts: US National Weather Service" url="https://www.weather.gov" />
          <Source name="Town names: GeoNames (CC BY 4.0)" url="https://www.geonames.org" />
          <Txt size={14} muted>The places and times you search are sent to these services. The app has no account. Your location is used only when you tap Potty Break, Near me or Use my location. Only Use my location keeps it, as the start of that trip, which is sent to the services above and included if you share the trip. Checking how long a stop adds sends that stop to the route service, not where you are.</Txt>
        </Section>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

function Section({ title, note, children }: { title: string; note?: string; children: ReactNode }) {
  return (
    <View style={{ gap: 10 }}>
      <Txt size={19} weight={800} accessibilityRole="header">{title}</Txt>
      {note ? <Txt size={15} muted>{note}</Txt> : null}
      {children}
    </View>
  );
}
function Source({ name, url }: { name: string; url: string }) {
  const t = useTheme();
  return <Pressable accessibilityRole="link" onPress={() => Linking.openURL(url).catch(() => {})} style={{ minHeight: 44, justifyContent: 'center' }}><Txt color={t.act} weight={600}>{name}</Txt></Pressable>;
}

type Result = { ok: boolean; text: string };
/** Runs one check at a time and always ends with a readable result. */
function useCheck() {
  const [busy, setBusy] = useState(false);
  const [results, setResults] = useState<Result[]>([]);
  const run = async (work: () => Promise<Result[]>) => {
    setBusy(true);
    setResults([]);
    try {
      setResults(await work());
    } catch (e) {
      setResults([{ ok: false, text: explain(e) }]);
    } finally {
      setBusy(false);
    }
  };
  return { busy, results, run };
}
const Results = ({ items }: { items: Result[] }) => <>{items.map((r) => <Notice key={r.text} level={r.ok ? 0 : 2}>{r.text}</Notice>)}</>;

function KeyField({ name, label, onChange }: { name: KeyName; label: string; onChange?: () => void }) {
  const t = useTheme();
  const [saved, setSaved] = useState<boolean | null>(null);
  const [text, setText] = useState('');
  const [failed, setFailed] = useState(false);
  useEffect(() => { void getKey(name).then((k) => setSaved(!!k)); }, [name]);
  const store = async (v: string) => {
    try {
      await setKey(name, v);
      setSaved(!!v);
      setText('');
      setFailed(false);
      onChange?.();
    } catch {
      setFailed(true);
    }
  };
  if (saved === null) return null;
  return (
    <View style={{ gap: 8 }}>
      {saved ? (
        <View style={s.row}><Txt weight={600} style={{ flex: 1 }}>{`${label} saved on this phone`}</Txt><Btn quiet label="Remove" onPress={() => void store('')} /></View>
      ) : (
        <View style={s.row}>
          <TextInput value={text} onChangeText={setText} secureTextEntry autoCorrect={false} autoCapitalize="none" autoComplete="off"
            accessibilityLabel={label} placeholder={label} placeholderTextColor={t.mut}
            style={[s.input, { color: t.ink, borderColor: t.line, backgroundColor: t.raise }]} />
          <Btn label="Save" disabled={!text.trim()} onPress={() => void store(text.trim())} />
        </View>
      )}
      {failed ? <Notice level={2}>The key couldn&apos;t be saved on this phone. Try again.</Notice> : null}
    </View>
  );
}

function FreeCheck() {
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
      one('City search', async () => `${(await searchPlaces('Denver, CO')).length} found`),
      one('Routes', async () => { const r = await getRoutes([DENVER, SPRINGS]); return `${r.length} route${r.length === 1 ? '' : 's'}, ${Math.round(r[0].miles)} mi`; }),
      one('Weather', async () => `${(await getForecasts([[DENVER.lng, DENVER.lat]], 2))[0].time.length} hours of forecast`),
      one('Official alerts', async () => { const n = (await getAlerts([[DENVER.lng, DENVER.lat]]))[0]?.length ?? 0; return `${n} road alert${n === 1 ? '' : 's'} near Denver`; }),
    ]);
  });
  return (
    <Section title="Free services" note="No key needed.">
      <Btn quiet label="Test free services" busy={c.busy} onPress={check} />
      <Results items={c.results} />
    </Section>
  );
}

function TrafficCheck() {
  const c = useCheck();
  const check = () => c.run(async () => {
    const key = await getKey('tomtom');
    if (!key) return [{ ok: false, text: 'Save a TomTom key first.' }];
    const zone = DENVER.timeZone;
    const [route] = await getRoutes([DENVER, SPRINGS]);
    let day = addDays(Math.floor(Date.now() / 1000), 1, zone);
    while (weekday(day, zone) !== 'Tue') day = addDays(day, 1, zone);
    const d = new Date(dayNumber(day, zone) * 86400000);
    const at = (h: number) => fromWall({ y: d.getUTCFullYear(), mo: d.getUTCMonth() + 1, d: d.getUTCDate(), h, mi: 0 }, zone);
    const night = await getTraffic(route, at(3), key);
    const rush = await getTraffic(route, at(17), key);
    const differs = Math.abs(rush.delaySec - night.delaySec) >= 60;
    return [
      { ok: true, text: `Denver to Colorado Springs, ${weekday(day, zone)} ${monthDay(day, zone)}: 3 AM delay ${duration(night.delaySec)}, 5 PM delay ${duration(rush.delaySec)}.` },
      { ok: differs, text: differs ? 'Traffic changes with departure time, so the Depart screen can use it.' : 'Both times gave about the same delay, so TomTom may not predict traffic by departure time on this key.' },
    ];
  });
  return (
    <Section title="Traffic: TomTom" note="Adds expected traffic delay to your trip. Keys are stored only on this phone.">
      <KeyField name="tomtom" label="TomTom key" />
      <Btn quiet label="Test traffic" busy={c.busy} onPress={check} />
      <Results items={c.results} />
    </Section>
  );
}

type Compare = { place: string; rows: FuelMatch[]; samples: [string, string][] };
function GasCheck() {
  const t = useTheme();
  const c = useCheck();
  const [place, setPlace] = useState<Place>(DENVER);
  const [picking, setPicking] = useState(false);
  const [data, setData] = useState<Compare | null>(null);
  const [raw, setRaw] = useState(false);
  const check = () => {
    setData(null);
    void c.run(async () => {
      const [hk, gk] = await Promise.all([getKey('here'), getKey('google')]);
      if (!hk && !gk) return [{ ok: false, text: 'Save a HERE or Google key first.' }];
      const at: [number, number] = [place.lng, place.lat];
      const out: Result[] = [];
      const ask = async (name: string, key: string | null, f: (a: [number, number], k: string) => Promise<FuelResult>): Promise<FuelResult | null> => {
        if (!key) return null;
        try {
          const r = await f(at, key);
          const priced = r.stations.filter((x) => x.prices.length).length;
          out.push({ ok: priced > 0, text: `${name}: ${r.stations.length} stations, ${priced} with prices.` });
          return r;
        } catch (e) {
          out.push({ ok: false, text: explain(e) });
          return null;
        }
      };
      const [h, g] = await Promise.all([ask('HERE', hk, hereStations), ask('Google', gk, googleStations)]);
      const samples: [string, string][] = [];
      if (h) samples.push(['HERE', h.sample]);
      if (g) samples.push(['Google', g.sample]);
      setData({ place: place.name, rows: matchStations(h?.stations ?? [], g?.stations ?? []), samples });
      return out;
    });
  };
  return (
    <Section title="Station gas prices: HERE and Google" note="Compares stations within 6 miles of a town. Each test uses one request per service, which can count toward a paid limit.">
      <KeyField name="here" label="HERE key" />
      <KeyField name="google" label="Google key" />
      <View style={s.row}><Txt style={{ flex: 1 }}>{`Near ${place.name}`}</Txt><Btn quiet label="Change town" onPress={() => setPicking(true)} /></View>
      <Btn quiet label="Compare gas prices" busy={c.busy} onPress={check} />
      <Results items={c.results} />
      {data?.rows.map((r, i) => (
        <View key={i} style={[s.station, { borderColor: t.line }]}>
          <Txt weight={700}>{r.name}</Txt>
          <Prices from="HERE" x={r.here} />
          <Prices from="Google Maps" x={r.google} />
        </View>
      ))}
      {data?.samples.length ? <Btn quiet label={raw ? 'Hide raw answer' : 'Show raw answer'} onPress={() => setRaw(!raw)} /> : null}
      {raw ? data?.samples.map(([n, x]) => <Txt key={n} size={13} selectable>{`${n}\n${x}`}</Txt>) : null}
      {picking ? <PlacePicker title="Gas prices near" onClose={() => setPicking(false)} onPick={(p) => { setPlace(p); setPicking(false); setData(null); }} /> : null}
    </Section>
  );
}
function age(updated: string | null): string {
  const ms = updated ? Date.now() - Date.parse(updated) : NaN;
  if (!Number.isFinite(ms)) return 'age unknown';
  return ms < 48 * 3600000 ? `${duration(Math.max(60, ms / 1000))} old` : `${Math.round(ms / 86400000)} days old`;
}
function Prices({ from, x }: { from: string; x: FuelStation | null }) {
  if (!x) return null;
  return <Txt size={15} muted>{`${from}: ${x.prices.length ? x.prices.map((p) => `${p.label} $${p.price.toFixed(2)} (${age(p.updated)})`).join(', ') : 'no prices'}`}</Txt>;
}

function AreaCheck() {
  const c = useCheck();
  const check = () => c.run(async () => {
    const key = await getKey('eia');
    if (!key) return [{ ok: false, text: 'Save an EIA key first.' }];
    const r = await eiaPrices(key);
    const us = areaPrice(r, 'CO', 'regular');
    if (!r.length || !us) return [{ ok: false, text: 'EIA answered, but sent no prices.' }];
    return [{ ok: true, text: `Working. ${us.name} regular averaged $${us.price.toFixed(2)} in the week of ${us.week}.` }];
  });
  return (
    <Section title="Area gas averages: EIA" note="Weekly averages from the US Energy Information Administration, for planning ahead. The Fuel list in Explore uses them.">
      <KeyField name="eia" label="EIA key" />
      <Btn quiet label="Test area averages" busy={c.busy} onPress={check} />
      <Results items={c.results} />
    </Section>
  );
}

const s = StyleSheet.create({
  head: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 16, paddingBottom: 8 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  seg: { flex: 1, minHeight: 50, borderRadius: 12, borderWidth: 1, alignItems: 'center', justifyContent: 'center', padding: 6 },
  input: { flex: 1, minHeight: 50, borderRadius: 12, borderWidth: 1, paddingHorizontal: 12, fontSize: 16 },
  station: { borderTopWidth: 1, paddingTop: 10, gap: 2 },
});
