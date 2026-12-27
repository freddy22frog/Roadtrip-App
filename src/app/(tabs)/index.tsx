import { useFocusEffect, useRouter } from 'expo-router';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, BackHandler, KeyboardAvoidingView, Modal, Pressable, ScrollView, StyleSheet, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { DepartPicker } from '../../components/DepartPicker';
import { StartTrip } from '../../components/StartTrip';
import { PlacePicker } from '../../components/PlacePicker';
import { TripMap } from '../../components/TripMap';
import { Input } from '../../components/Screen';
import { Btn, Icon, IconBtn, levelName, Notice, RiskIcon, RiskStrip, RiskTag, Txt } from '../../components/ui';
import { clock, dayNumber, duration, monthDay, weekday, zoneName } from '../../domain/time';
import { worstOf, zoneAt } from '../../domain/timeline';
import { townNear } from '../../domain/towns';
import type { Place, Segment } from '../../domain/types';
import { explain, fetchJson, ServiceError } from '../../services/http';
import { useTheme } from '../../theme';
import { addStop, suggestStops, newId } from '../../domain/trips';
import { fileName } from '../../domain/share';
import type { SavedTrip } from '../../domain/trips';
import { fuelFor } from '../../domain/vehicle';
import { sendFile } from '../../services/files';
import { type Option, type Trip, useTrip } from '../../trip';

const label = (p: Place) => (p.region ? `${p.name}, ${p.region}` : p.name);

function whereIs(s: Segment, roads: { name: string; fromMi: number; toMi: number }[]): string {
  const a = townNear(s.pieces[0].at);
  const b = townNear(s.pieces[s.pieces.length - 1].at);
  if (a && b) return a === b ? `Near ${a}` : `${a} to ${b}`;
  const mid = (s.fromMi + s.toMi) / 2;
  const road = roads.find((r) => r.fromMi <= mid && r.toMi >= mid)?.name;
  const near = a ?? b;
  return near ? `Near ${near}` : road ? `On ${road}` : `Mile ${Math.round(s.fromMi)} to ${Math.round(s.toMi)}`;
}

export default function TripScreen() {
  const t = useTheme();
  const inset = useSafeAreaInsets();
  const router = useRouter();
  const { height } = useWindowDimensions();
  const trip = useTrip();
  const [picking, setPicking] = useState<'from' | 'to' | 'stop' | null>(null);
  const [timing, setTiming] = useState(false);
  const [starting, setStarting] = useState(false);
  const [open, setOpen] = useState(false);
  const [focus, setFocus] = useState<number | null>(null);
  const [mapFailed, setMapFailed] = useState(false);
  const [topH, setTopH] = useState(150);

  const [naming, setNaming] = useState<string | null>(null);
  const [sending, setSending] = useState(false);
  const [shareFailed, setShareFailed] = useState(false);
  const { options, index, traffic, recheckTraffic } = trip;
  const { from, to, depart, stops } = trip.plan;
  const option = options[index];
  const zone = from?.timeZone ?? Intl.DateTimeFormat().resolvedOptions().timeZone;
  const segments = option?.segments ?? [];
  const seg = focus === null ? null : segments[focus] ?? null;
  const sheetH = !option ? 0 : Math.round((height - inset.bottom) * (open ? 0.68 : 0.4));
  const [hintH, setHintH] = useState(230);
  const covered = option ? sheetH : hintH + 40;
  const stopPoints = useMemo(() => stops.map((x): [number, number] => [x.place.lng, x.place.lat]), [stops]);
  const padding = useMemo(() => ({ top: topH, bottom: covered }), [topH, covered]);

  // A key may have been added on the services screen
  useFocusEffect(recheckTraffic);
  const back = useCallback(() => {
    if (focus === null && !open) return;
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      if (focus !== null) setFocus(null);
      else setOpen(false);
      return true;
    });
    return () => sub.remove();
  }, [focus, open]);
  useFocusEffect(back);

  // The map library stays silent when it has no signal, so ask its server directly
  const share = async (saved: SavedTrip | null) => {
    if (!saved) return;
    setShareFailed(false);
    try {
      await sendFile(fileName(saved.name), await trip.tripFile(saved), 'Share road trip');
    } catch {
      setShareFailed(true);
    }
  };
  // A trip file opened from another app shows its own screen, so nothing may cover it
  useFocusEffect(useCallback(() => () => { setPicking(null); setTiming(false); setStarting(false); setNaming(null); }, []));

  const checkMap = useCallback(() => {
    fetchJson('the map', 'https://tiles.openfreemap.org/planet', {}, 15000).then(() => setMapFailed(false), () => setMapFailed(true));
  }, []);
  useEffect(checkMap, [checkMap]);

  const tooFar = trip.error instanceof ServiceError && trip.error.kind === 'toofar';
  const splits = tooFar && from && to ? suggestStops([from, ...stops.map((x) => x.place), to]) : [];
  const addSplits = () => {
    const list = stops.map((x) => ({ after: -1, stop: x }));
    const out = [];
    for (let i = 0; i <= list.length; i++) {
      out.push(...splits.filter((x) => x.after === i).map((x) => ({ id: newId(), place: x.place, minutes: 30 })));
      if (list[i]) out.push(list[i].stop);
    }
    trip.setStops(out);
  };

  const change = (f: () => void) => { setFocus(null); f(); };
  const leaveText = `${weekday(depart, zone)}, ${monthDay(depart, zone)}, ${clock(depart, zone)}`;

  return (
    <View style={{ flex: 1, backgroundColor: t.raise }}>
      <TripMap theme={t} routes={trip.routes} selected={index} segments={segments} pieces={option?.timeline.pieces ?? NONE} focus={seg ? focus : null} stops={stopPoints}
        padding={padding}
        onPickRoute={(i) => change(() => trip.select(i))}
        onPickSegment={(i) => setFocus(i)}
        onMapError={() => setMapFailed(true)} />

      <View style={[s.top, { top: inset.top + 8 }]} pointerEvents="box-none" onLayout={(e) => setTopH(inset.top + 8 + e.nativeEvent.layout.height)}>
        <View style={[s.card, { backgroundColor: t.sheet }]}>
          <View style={{ flex: 1 }}>
            <Field label="From" value={from ? label(from) : 'Choose start'} onPress={() => setPicking('from')} empty={!from} />
            <View style={{ height: 1, backgroundColor: t.line }} />
            <Field label="Stops" value={stops.length ? stops.map((x) => x.place.name).join(', ') : 'Add a stop'} onPress={() => (stops.length ? router.push('/stops') : setPicking('stop'))} empty={!stops.length} action={stops.length ? 'Edit' : undefined} />
            <View style={{ height: 1, backgroundColor: t.line }} />
            <Field label="To" value={to ? label(to) : 'Choose destination'} onPress={() => setPicking('to')} empty={!to} />
            <View style={{ height: 1, backgroundColor: t.line }} />
            <Field label="Leave" value={leaveText} onPress={() => setTiming(true)} action="Change" />
          </View>
          <View style={{ gap: 8 }}>
            <IconBtn name="gear" label="Services and display" onPress={() => router.push('/services')} />
            {from && to ? <IconBtn name="swap" label="Swap start and destination" onPress={() => change(() => trip.setPlaces(to, from, [...stops].reverse()))} /> : null}
          </View>
        </View>
        {trip.loading ? (
          <View style={[s.status, { backgroundColor: t.sheet }]} accessibilityLiveRegion="polite">
            <ActivityIndicator color={t.act} />
            <Txt weight={600}>{option ? 'Updating forecast' : 'Finding routes and forecasts'}</Txt>
          </View>
        ) : null}
        {trip.error ? (
          <Notice level={2}><Txt>{explain(trip.error)}</Txt>{splits.length ? <Btn label={`Add ${splits.length === 1 ? 'a stop' : 'stops'} in ${splits.map((x) => x.place.name).join(', ')}`} onPress={addSplits} /> : tooFar ? null : <Btn quiet label="Try again" onPress={trip.retry} />}</Notice>
        ) : null}
        {trip.saveFailed ? <Notice level={2}>Your last change couldn&apos;t be saved on this phone. Check that it has free space.</Notice> : null}
        {mapFailed ? (
          <Notice><Txt>The map background can&apos;t load right now. Saved routes and forecasts still show.</Txt><View style={{ flexDirection: 'row', gap: 8 }}><Btn quiet label="Hide" style={{ flex: 1 }} onPress={() => setMapFailed(false)} /><Btn quiet label="Try again" style={{ flex: 1 }} onPress={checkMap} /></View></Notice>
        ) : null}
      </View>

      {option ? (
        <View style={[s.sheet, { height: sheetH, backgroundColor: t.sheet }]}>
          <Pressable accessibilityRole="button" accessibilityLabel={open ? 'Show less' : 'Show more'} onPress={() => setOpen(!open)} style={s.grab}>
            <Icon name={open ? 'down' : 'up'} color={t.mut} />
          </Pressable>
          <ScrollView key={seg ? `s${focus}` : 'all'} contentContainerStyle={{ paddingHorizontal: 16, paddingBottom: 20, gap: 14 }}>
            {seg ? <SegmentDetail seg={seg} alerts={trip.alerts} place={whereIs(seg, option.route.roads)} onBack={() => setFocus(null)} /> : (
              <>
                <Summary option={option} depart={depart} zone={to?.timeZone ?? zone} startZone={zone} />
                <View style={{ flexDirection: 'row', gap: 8 }}>
                  <Btn label="Start trip" style={{ flex: 1, paddingHorizontal: 8 }} onPress={() => setStarting(true)} />
                  <Btn quiet label="Change departure" style={{ flex: 1.3, paddingHorizontal: 8 }} onPress={() => setTiming(true)} />
                </View>
                {trip.open && !trip.dirty ? <Txt muted>{`Saved as ${trip.open.name}`}</Txt> : (
                  <View style={{ flexDirection: 'row', gap: 8 }}>
                    {trip.open ? <Btn quiet label="Save changes" style={{ flex: 1 }} onPress={() => trip.saveTrip()} /> : null}
                    <Btn quiet label={trip.open ? 'Save as new' : 'Save road trip'} style={{ flex: 1 }} onPress={() => { setSending(false); setNaming(`${from?.name} to ${to?.name}`); }} />
                  </View>
                )}
                <Btn quiet label={trip.open && !trip.dirty ? 'Share road trip' : trip.open ? 'Save changes and share' : 'Save and share'}
                  onPress={() => {
                    if (!trip.open) { setSending(true); setNaming(`${from?.name} to ${to?.name}`); } else void share(trip.dirty ? trip.saveTrip() : trip.open);
                  }} />
                {shareFailed ? <Notice level={2}>The trip file couldn&apos;t be made. Check that this phone has free space, then try again.</Notice> : null}
                <AlertNote alerts={trip.alerts} option={option} zone={zone} onRetry={trip.retry} />
                {option.weatherError ? <Notice level={null}><Txt>{`${explain(option.weatherError)}${option.forecasts.some(Boolean) ? ` Showing the forecast from ${weekday(trip.fetchedAt ?? depart, zone)} at ${clock(trip.fetchedAt ?? depart, zone)}.` : ''}`}</Txt><Btn quiet busy={trip.loading} label="Get forecast again" onPress={trip.retry} /></Notice>
                  : option.timeline.unknownMi > 0 ? <Notice level={null}>{`${Math.round(option.timeline.unknownMi)} miles have no complete forecast. They're gray on the map, and their delays aren't counted.`}</Notice> : null}
                {options.length > 1 ? (
                  <View style={{ gap: 8 }}>
                    {options.map((o, i) => {
                      const w = worstOf(o.segments);
                      const on = i === index;
                      return (
                        <Pressable key={o.route.id} accessibilityRole="button" accessibilityState={{ selected: on }} onPress={() => change(() => trip.select(i))}
                          style={[s.choice, { borderColor: on ? t.act : t.line }]}>
                          <View style={{ flex: 1 }}>
                            <Txt weight={700}>{o.route.name}</Txt>
                            <Txt size={14} muted>{`${duration(o.timeline.driveSec + o.timeline.weatherSec)} before traffic, ${Math.round(o.route.miles)} mi`}</Txt>
                          </View>
                          <RiskTag level={w?.level ?? null} />
                        </Pressable>
                      );
                    })}
                  </View>
                ) : null}
                <Times option={option} traffic={traffic} onServices={() => router.push('/services')} />
                <Stops trip={trip} option={option} onEdit={() => router.push('/stops')} />
                <Fuel trip={trip} miles={option.route.miles} onPress={() => router.push('/vehicles')} />
                <View>
                  <Txt size={18} weight={700} accessibilityRole="header" style={{ marginBottom: 4 }}>Along the way</Txt>
                  {segments.map((x, i) => (
                    <Pressable key={x.fromMi} accessibilityRole="button" onPress={() => { setFocus(i); setOpen(false); }}
                      style={({ pressed }) => [s.seg, { borderColor: t.line, backgroundColor: pressed ? t.raise : undefined }]}>
                      <RiskIcon level={x.level} size={22} />
                      <View style={{ flex: 1 }}>
                        <Txt weight={700}>{x.headline}</Txt>
                        <Txt size={14} muted>{`${whereIs(x, option.route.roads)}, ${Math.max(1, Math.round(x.toMi - x.fromMi))} mi`}</Txt>
                      </View>
                      <Txt size={14} muted>{clock(x.pieces[0].eta, x.pieces[0].timeZone)}</Txt>
                    </Pressable>
                  ))}
                </View>
                <View style={{ gap: 8 }}>
                  <Txt size={14} muted>{`Forecast from ${weekday(trip.fetchedAt ?? depart, zone)} ${clock(trip.fetchedAt ?? depart, zone)}. This is an estimate, not a road report. Road closures aren't included, so check 511 before you go.`}</Txt>
                </View>
              </>
            )}
          </ScrollView>
        </View>
      ) : !trip.loading && !trip.error && !(from && to) ? (
        <View onLayout={(e) => setHintH(e.nativeEvent.layout.height)} style={[s.hint, { backgroundColor: t.sheet, bottom: 40 }]}>
          <Txt size={18} weight={700}>See the weather when you&apos;ll get there</Txt>
          <Txt muted>Choose a start and a destination. The route is colored by the forecast at the time you&apos;d reach each part.</Txt>
          {trip.trips.length ? <Btn quiet label="Open a saved trip" onPress={() => router.navigate('/trips')} /> : null}
          <Btn label={from ? 'Choose destination' : 'Choose start'} onPress={() => setPicking(from ? 'to' : 'from')} />
        </View>
      ) : null}

      {picking ? (
        <PlacePicker title={picking === 'from' ? 'Start' : picking === 'to' ? 'Destination' : 'Add a stop'} here={picking === 'from'} onClose={() => setPicking(null)}
          onPick={(p) => {
            if (picking === 'stop') {
              change(() => trip.setStops(addStop(from, to, stops, p)));
              return setPicking(null);
            }
            const first = picking === 'from' && !to;
            change(() => trip.setPlaces(picking === 'from' ? p : from, picking === 'to' ? p : to));
            setPicking(first ? 'to' : null);
          }} key={picking} />
      ) : null}
      {naming !== null ? (
        <Modal visible transparent animationType="fade" onRequestClose={() => setNaming(null)} statusBarTranslucent navigationBarTranslucent>
          <KeyboardAvoidingView behavior="padding" style={{ flex: 1, justifyContent: 'flex-end', backgroundColor: '#0009' }}>
            <View style={[s.panel, { backgroundColor: t.sheet, paddingBottom: inset.bottom + 16 }]}>
              <Txt size={22} weight={800} accessibilityRole="header">Save road trip</Txt>
              <View style={{ flexDirection: 'row' }}><Input label="Name" value={naming} onChangeText={setNaming} maxLength={60} /></View>
              <Txt size={14} muted>Keeps your route, stops, departure and latest forecast on this phone.</Txt>
              <View style={{ flexDirection: 'row', gap: 8 }}>
                <Btn quiet label="Cancel" style={{ flex: 1 }} onPress={() => setNaming(null)} />
                <Btn label={sending ? 'Save and share' : 'Save'} style={{ flex: 1 }} onPress={() => { const saved = trip.saveTrip(naming); setNaming(null); if (sending) void share(saved); }} />
              </View>
            </View>
          </KeyboardAvoidingView>
        </Modal>
      ) : null}
      {starting && option && to ? (
        <StartTrip to={to} stops={stops} stopEta={option.timeline.stopEta} depart={depart} arrive={option.timeline.arrive} zone={zone} onClose={() => setStarting(false)}
          onLeaveNow={() => change(() => trip.setDepart(Math.floor(Date.now() / 1000)))} key={depart} />
      ) : null}
      {timing ? <DepartPicker value={depart} timeZone={zone} onClose={() => setTiming(false)} onDone={(v) => { setTiming(false); change(() => trip.setDepart(v)); }} /> : null}
    </View>
  );
}
const NONE: never[] = [];


function Field({ label: l, value, onPress, empty, action }: { label: string; value: string; onPress: () => void; empty?: boolean; action?: string }) {
  const t = useTheme();
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={`${l}: ${value}`} onPress={onPress} style={({ pressed }) => [s.field, { opacity: pressed ? 0.6 : 1 }]}>
      <Txt size={14} muted style={{ width: 46 }}>{l}</Txt>
      <Txt weight={700} color={empty ? t.act : t.ink} numberOfLines={1} style={{ flex: 1 }}>{value}</Txt>
      {action ? <Txt size={14} weight={600} color={t.act}>{action}</Txt> : null}
    </Pressable>
  );
}

function Summary({ option, depart, zone, startZone }: { option: Option; depart: number; zone: string; startZone: string }) {
  const { arrive } = option.timeline;
  const worst = worstOf(option.segments);
  const days = dayNumber(arrive, zone) - dayNumber(depart, startZone);
  const otherZone = zoneName(arrive, zone) !== zoneName(depart, startZone);
  return (
    <View style={{ gap: 10 }}>
      <View style={{ flexDirection: 'row', alignItems: 'flex-end', gap: 12 }}>
        <View style={{ flex: 1 }}>
          <Txt size={14} muted>{`Arrive about${days > 0 ? ` (${weekday(arrive, zone)})` : ''}`}</Txt>
          <Txt size={32} weight={800}>{clock(arrive, zone)}</Txt>
          {otherZone ? <Txt size={14} muted>{`${zoneName(arrive, zone)}, your destination's time`}</Txt> : null}
        </View>
        <RiskTag level={worst?.level ?? null} label={worst?.level ? worst.headline.split(',')[0] : worst?.level === 0 && option.timeline.unknownMi > 0 ? 'Partly unknown' : worst?.headline} />
      </View>
      <RiskStrip segments={option.segments} miles={option.route.miles} />
    </View>
  );
}

function Times({ option, traffic, onServices }: { option: Option; traffic: Trip['traffic']; onServices: () => void }) {
  const t = useTheme();
  const tl = option.timeline;
  const noWeather = tl.pieces.every((p) => p.risk.level === null);
  const rows: [string, string][] = [
    ['Driving', duration(tl.driveSec)],
    ...(tl.stopSec ? [['Stops', `+${duration(tl.stopSec)}`] as [string, string]] : []),
    ['Weather delay', noWeather ? 'Unknown' : tl.weatherSec < 30 ? 'None expected' : `+${duration(tl.weatherSec)}`],
    ['Traffic delay', traffic.state === 'ok' ? `+${duration(traffic.delaySec)}` : traffic.state === 'loading' ? 'Checking' : traffic.state === 'error' ? "Couldn't check" : traffic.state === 'left' ? 'Not checked after leaving' : 'Not connected'],
  ];
  return (
    <View style={[s.times, { backgroundColor: t.raise }]}>
      <View style={s.line}><Txt weight={700}>{traffic.state === 'ok' ? 'Estimated trip time' : 'Estimated, without traffic'}</Txt><Txt weight={800} size={18}>{duration(tl.arrive - tl.depart)}</Txt></View>
      {rows.map(([a, b]) => <View key={a} style={s.line}><Txt muted>{a}</Txt><Txt weight={600}>{b}</Txt></View>)}
      {traffic.state === 'off' ? <Btn quiet label="Connect traffic" onPress={onServices} /> : null}
      {traffic.state === 'error' ? <Txt size={14} muted>{explain(traffic.error)}</Txt> : null}
    </View>
  );
}

function AlertNote({ alerts, option, zone, onRetry }: { alerts: Trip['alerts']; option: Option; zone: string; onRetry: () => void }) {
  const { pieces } = option.timeline;
  const events = [...new Set(pieces.flatMap((p) => p.alerts ?? []).sort((a, b) => b.level - a.level).map((a) => a.event))];
  const missed = pieces.filter((p) => p.alerts === null).reduce((a, p) => a + p.toMi - p.fromMi, 0);
  const when = alerts.at ? ` as of ${weekday(alerts.at, zone)} ${clock(alerts.at, zone)}` : '';
  if (events.length) {
    const top = pieces.flatMap((p) => p.alerts ?? []).reduce((a, b) => (b.level > a.level ? b : a)).level;
    return <Notice level={top}><Txt weight={700}>{events.join(', ')}</Txt><Txt size={14}>{`Official alerts in effect when you'd be there${when && `, checked${when.replace(' as of', '')}`}. Tap that stretch for details.`}</Txt></Notice>;
  }
  const text = {
    early: 'Official alerts are only issued a few days ahead. Check again closer to your trip.',
    loading: 'Checking official weather alerts',
    error: "Couldn't check official weather alerts. Try again before you leave.",
    ok: missed > 0 ? `Official alerts weren't available for ${Math.round(missed)} miles. None found on the rest${when}.` : `No official road weather alerts for your times${when}.`,
  }[alerts.state];
  return alerts.state === 'error' ? <Notice level={null}><Txt>{text}</Txt><Btn quiet label="Try again" onPress={onRetry} /></Notice> : <Txt size={14} muted>{text}</Txt>;
}

function Stops({ trip, option, onEdit }: { trip: Trip; option: Option; onEdit: () => void }) {
  const t = useTheme();
  const { route, timeline } = option;
  return (
    <View style={{ gap: 8 }}>
      <Txt size={18} weight={700} accessibilityRole="header">Stops</Txt>
      {trip.plan.stops.map((x, i) => {
        const mi = route.stopMi[i] ?? 0;
        const eta = timeline.stopEta[i];
        return (
          <View key={x.id} style={[s.seg, { borderColor: t.line }]}>
            <View style={{ flex: 1 }}>
              <Txt weight={700}>{x.place.name}</Txt>
              <Txt size={14} muted>{`Mile ${Math.round(mi)}${x.minutes ? `, stay ${duration(x.minutes * 60)}` : ''}`}</Txt>
            </View>
            {eta ? <Txt size={14} muted>{`${weekday(eta, zoneAt(timeline, mi))} ${clock(eta, zoneAt(timeline, mi))}`}</Txt> : null}
          </View>
        );
      })}
      <Btn quiet label={trip.plan.stops.length ? 'Edit stops' : 'Add a stop'} onPress={onEdit} />
    </View>
  );
}

function Fuel({ trip, miles, onPress }: { trip: Trip; miles: number; onPress: () => void }) {
  const t = useTheme();
  const v = trip.vehicle;
  const f = fuelFor(v, miles);
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={`Vehicle: ${v.name}. Change`} onPress={onPress} style={({ pressed }) => [s.times, { backgroundColor: t.raise, opacity: pressed ? 0.7 : 1 }]}>
      <View style={s.line}><Txt weight={700} style={{ flex: 1 }}>{v.name}</Txt><Txt weight={600} color={t.act}>Change</Txt></View>
      <Txt muted>{`About ${Math.round(f.used)} ${f.unit}${f.cost === null ? '' : `, $${Math.round(f.cost)}`}. Range on a full ${v.fuel === 'ev' ? 'charge' : 'tank'}: ${Math.round(f.range)} mi`}</Txt>
      {f.cost === null ? <Txt size={14} muted>Add a fuel price to see trip cost.</Txt> : null}
    </Pressable>
  );
}

function SegmentDetail({ seg, place, alerts, onBack }: { seg: Segment; alerts: Trip['alerts']; place: string; onBack: () => void }) {
  const t = useTheme();
  const range = (v: (number | null)[], unit: string, d = 0) => {
    const n = v.filter((x): x is number => x !== null);
    if (!n.length) return 'Unknown';
    const [a, b] = [Math.min(...n).toFixed(d), Math.max(...n).toFixed(d)];
    return a === b ? `${a}${unit}` : `${a} to ${b}${unit}`;
  };
  const c = seg.pieces.map((p) => p.conditions);
  const vis = c.map((x) => x.vis).filter((x): x is number => x !== null);
  const amount = (v: (number | null)[]) => {
    const n = v.filter((x): x is number => x !== null);
    return !n.length ? 'Unknown' : Math.max(...n) < 0.01 ? 'None' : `Up to ${Math.max(...n).toFixed(2)} in/hour`;
  };
  const first = seg.pieces[0];
  const last = seg.pieces[seg.pieces.length - 1];
  const [a, b] = [clock(first.eta, first.timeZone), clock(last.eta, last.timeZone)];
  const official = [...new Map(seg.pieces.flatMap((p) => p.alerts ?? []).map((x) => [x.event, x])).values()].sort((x, y) => y.level - x.level);
  const rows: [string, string][] = [
    ['You\'d be there', a === b ? `About ${a}` : `${a} to ${b}`],
    ['Temperature', range(c.map((x) => x.temp), '°F')],
    ['Strongest gusts', range(c.map((x) => x.gust), ' mph')],
    ['Visibility', !vis.length ? 'Unknown' : Math.min(...vis) >= 10 ? '10+ miles' : `As low as ${Math.min(...vis).toFixed(1)} miles`],
    ['Rain', amount(c.map((x) => x.rain))],
    ['Snow', amount(c.map((x) => x.snow))],
  ];
  return (
    <>
      <View style={{ flexDirection: 'row', gap: 10, alignItems: 'center' }}>
        <RiskIcon level={seg.level} size={28} />
        <View style={{ flex: 1 }}>
          <Txt size={19} weight={800}>{seg.headline}</Txt>
          <Txt muted>{`${levelName(seg.level)} risk. ${place}, ${Math.max(1, Math.round(seg.toMi - seg.fromMi))} mi`}</Txt>
        </View>
      </View>
      <View style={[s.times, { backgroundColor: t.raise }]}>
        {rows.map(([x, y]) => <View key={x} style={s.line}><Txt muted>{x}</Txt><Txt weight={600} style={{ flexShrink: 1, textAlign: 'right' }}>{y}</Txt></View>)}
      </View>
      {official.map((x) => (
        <Notice key={x.id} level={x.level}>
          <Txt weight={700}>{x.event}</Txt>
          <Txt size={15}>{`National Weather Service, until ${weekday(x.end, first.timeZone)} ${clock(x.end, first.timeZone)}${x.end < last.eta ? ', before you finish this stretch' : ''}.`}</Txt>
          {x.instruction ? <Txt size={15}>{x.instruction}</Txt> : null}
        </Notice>
      ))}
      {!official.length && alerts.state === 'ok' && seg.pieces.every((p) => p.alerts) ? <Txt size={14} muted>No official road weather alerts here for that time.</Txt> : null}
      <Btn quiet label="Whole route" onPress={onBack} />
    </>
  );
}

const s = StyleSheet.create({
  top: { position: 'absolute', left: 12, right: 12, gap: 8 },
  card: { borderRadius: 16, paddingLeft: 14, paddingRight: 8, paddingVertical: 8, flexDirection: 'row', gap: 10, alignItems: 'center', elevation: 4, boxShadow: '0 2px 12px #0003' },
  field: { flexDirection: 'row', alignItems: 'center', minHeight: 48, gap: 6 },
  status: { flexDirection: 'row', gap: 10, alignItems: 'center', borderRadius: 12, padding: 12, elevation: 3 },
  sheet: { position: 'absolute', left: 0, right: 0, bottom: 0, borderTopLeftRadius: 20, borderTopRightRadius: 20, elevation: 12, boxShadow: '0 -4px 20px #0002' },
  grab: { height: 48, alignItems: 'center', justifyContent: 'center' },
  choice: { flexDirection: 'row', alignItems: 'center', gap: 10, borderWidth: 2, borderRadius: 14, paddingHorizontal: 12, paddingVertical: 10, minHeight: 60 },
  seg: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 10, borderBottomWidth: 1, minHeight: 60 },
  times: { borderRadius: 14, padding: 14, gap: 8 },
  line: { flexDirection: 'row', justifyContent: 'space-between', gap: 12, alignItems: 'center' },
  panel: { borderTopLeftRadius: 20, borderTopRightRadius: 20, padding: 16, gap: 14 },
  hint: { position: 'absolute', left: 12, right: 12, borderRadius: 16, padding: 16, gap: 10, elevation: 4 },
});
