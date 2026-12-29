import { useFocusEffect, useIsFocused, useRouter } from 'expo-router';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, BackHandler, KeyboardAvoidingView, Modal, Pressable, ScrollView, StyleSheet, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { DepartPicker } from '../../components/DepartPicker';
import { StartTrip } from '../../components/StartTrip';
import { BAR, Panel } from '../../components/Panel';
import { SpotPanel, useSpot } from '../../components/SpotPanel';
import { PlacePicker } from '../../components/PlacePicker';
import { useRadar } from '../../components/RadarBar';
import { mapReachable } from '../../components/mapCheck';
import { TripMap } from '../../components/TripMap';
import { Input } from '../../components/Screen';
import { Btn, Icon, IconBtn, levelName, Notice, RiskIcon, RiskStrip, RiskTag, Txt } from '../../components/ui';
import { groupStops, stopName } from '../../domain/detours';
import { pointAt } from '../../domain/geo';
import { clock, dayNumber, duration, monthDay, weekday, zoneName } from '../../domain/time';
import { worstOf, zoneAt } from '../../domain/timeline';
import { regionAt, townNear } from '../../domain/towns';
import type { Place, Segment } from '../../domain/types';
import { explain, ServiceError } from '../../services/http';
import { useTheme } from '../../theme';
import { addStop, suggestStops, newId } from '../../domain/trips';
import { fileName } from '../../domain/share';
import type { SavedTrip } from '../../domain/trips';
import { nightStop } from '../../domain/overnight';
import { gradeFor, routePrice } from '../../domain/fuelAreas';
import { fuelFor, gasStops } from '../../domain/vehicle';
import { useAreaPrices, useChoices } from '../../explore';
import { sendFile } from '../../services/files';
import { type Option, type Trip, useTrip } from '../../trip';

/** For a saved trip whose Google places are too old to keep */
function RefreshRoute({ trip }: { trip: Trip }) {
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const go = () => {
    setBusy(true);
    setProblem(null);
    trip.refreshPlaces().then((ok) => { if (!ok) setProblem('Add your Google key in Settings, or choose the places again.'); }, (e) => setProblem(explain(e))).finally(() => setBusy(false));
  };
  return (
    <Notice level={null}>
      <Txt>This trip is over 30 days old, so its Google places need to be looked up again.</Txt>
      {problem ? <Txt>{problem}</Txt> : null}
      <Btn label="Refresh route" busy={busy} onPress={go} />
    </Notice>
  );
}

const label = (p: Place) => (p.city ? `${p.name}, ${p.city}` : p.region ? `${p.name}, ${p.region}` : p.name);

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
  /** How tall the panel was left. null is the usual size. */
  const [dragged, setDragged] = useState<number | null>(null);
  const [dragging, setDragging] = useState(false);
  const [rootH, setRootH] = useState(0);
  /** The full card is showing though there's a route */
  const [editing, setEditing] = useState(false);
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
  const [lineH, setLineH] = useState(52);
  const compact = !!option && !!from && !!to && !editing && !trip.error;
  // A changed route folds the card away once it's ready
  const [busy, setBusy] = useState(trip.loading);
  if (busy !== trip.loading) {
    setBusy(trip.loading);
    if (!trip.loading) setEditing(false);
  }
  // Smallest shows one line, largest reaches the top of the screen
  const space = rootH || height - inset.bottom - 60;
  const smallest = BAR + lineH;
  const usual = Math.round(space * 0.45);
  const presets = [smallest, usual, Math.round(space * 0.72), space - inset.top];
  const sheetH = !option ? 0 : Math.min(dragged ?? usual, space - inset.top);
  const spot = useSpot(space, inset.top);
  const radar = useRadar(useIsFocused());
  const closeSpot = spot.close;
  const small = !dragging && !seg && !!option && sheetH <= smallest + 30;
  const [hintH, setHintH] = useState(230);
  // The map keeps some room to frame the route even under a tall panel
  const covered = option ? Math.min(sheetH, Math.round(space * 0.72)) : hintH + 40;
  const stopPoints = useMemo(() => stops.map((x): [number, number] => [x.place.lng, x.place.lat]), [stops]);
  const under = spot.at ? Math.min(spot.height, Math.round(space * 0.72)) : covered;
  const [radarH, setRadarH] = useState(130);
  // The route is framed above the radar bar while it shows
  const barH = radar.on && !spot.at ? radarH : 0;
  const padding = useMemo(() => ({ top: topH, bottom: under + barH }), [topH, under, barH]);

  // A key may have been added in Settings
  useFocusEffect(recheckTraffic);
  const back = useCallback(() => {
    if (focus === null && !editing && dragged === null) return;
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      if (focus !== null) setFocus(null);
      else if (editing) setEditing(false);
      else setDragged(null);
      return true;
    });
    return () => sub.remove();
  }, [focus, editing, dragged]);
  useFocusEffect(back);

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
  useFocusEffect(useCallback(() => () => { setPicking(null); setTiming(false); setStarting(false); setNaming(null); closeSpot(); }, [closeSpot]));

  const checkMap = useCallback(() => {
    void mapReachable().then((ok) => setMapFailed(!ok));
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
  const nameIt = () => { setSending(false); setNaming(`${from?.name} to ${to?.name}`); };
  const groups = groupStops(stops);
  const own = groups.filter((g) => !g[0].detour).length;
  const scenic = groups.length - own;
  const stopCount = `${own ? `, ${own} ${own === 1 ? 'stop' : 'stops'}` : ''}${scenic ? `, ${scenic} ${scenic === 1 ? 'detour' : 'detours'}` : ''}`;
  const leaveText = `${weekday(depart, zone)}, ${monthDay(depart, zone)}, ${clock(depart, zone)}`;

  return (
    <View style={{ flex: 1, backgroundColor: t.raise }} onLayout={(e) => setRootH(e.nativeEvent.layout.height)}>
      <TripMap theme={t} routes={trip.routes} selected={index} segments={segments} pieces={option?.timeline.pieces ?? NONE} focus={seg ? focus : null} stops={stopPoints}
        padding={padding}
        onPickRoute={(i) => change(() => trip.select(i))}
        onPickSegment={(i) => setFocus(i)}
        onPressMap={() => setEditing(false)}
        onHold={spot.open}
        {...spot.map}
        onPickMark={spot.onPickMark}
        onMapError={() => setMapFailed(true)}
        radar={radar.layers} />

      <View style={[s.top, { top: inset.top + 8 }]} pointerEvents="box-none" onLayout={(e) => setTopH(inset.top + 8 + e.nativeEvent.layout.height)}>
        <View style={[s.card, { backgroundColor: t.sheet }]}>
          {compact ? (
            <Pressable accessibilityRole="button" accessibilityLabel={`${from.name} to ${to.name}. Leave ${leaveText}${stopCount}. Edit trip`} onPress={() => setEditing(true)} style={({ pressed }) => [s.bar, { opacity: pressed ? 0.6 : 1 }]}>
              <View style={{ flex: 1 }}>
                <Txt weight={700} numberOfLines={2}>{`${from.name} to ${to.name}`}</Txt>
                <Txt size={14} muted numberOfLines={1}>{`${leaveText}${stopCount}`}</Txt>
              </View>
              <Txt size={14} weight={600} color={t.act}>Edit</Txt>
            </Pressable>
          ) : <View style={{ flex: 1 }}>
            <Field label="From" value={from ? label(from) : 'Choose start'} onPress={() => setPicking('from')} empty={!from} />
            <View style={{ height: 1, backgroundColor: t.line }} />
            <Field label="Stops" value={stops.length ? groupStops(stops).map((g) => stopName(g[0])).join(', ') : 'Add a stop'} onPress={() => (stops.length ? router.push('/stops') : setPicking('stop'))} empty={!stops.length} action={stops.length ? 'Edit' : undefined} />
            <View style={{ height: 1, backgroundColor: t.line }} />
            <Field label="To" value={to ? label(to) : 'Choose destination'} onPress={() => setPicking('to')} empty={!to} />
            <View style={{ height: 1, backgroundColor: t.line }} />
            <Field label="Leave" value={leaveText} onPress={() => setTiming(true)} action="Edit" />
          </View>}
          {/* With stops, the order is the thing to change. Reversing the whole trip is on that screen. */}
          {from && to && !compact ? (stops.length
            ? <IconBtn name="swap" label="Reorder stops" onPress={() => router.push('/stops')} />
            : <IconBtn name="swap" label="Swap start and destination" onPress={() => change(() => trip.setPlaces(to, from, []))} />) : null}
        </View>
        {trip.loading ? (
          <View style={[s.status, { backgroundColor: t.sheet }]} accessibilityLiveRegion="polite">
            <ActivityIndicator color={t.act} />
            <Txt weight={600}>{option ? 'Updating forecast' : 'Finding routes and forecasts'}</Txt>
          </View>
        ) : null}
        {trip.expired ? <RefreshRoute trip={trip} /> : null}
        {trip.error ? (
          <Notice level={2}><Txt>{explain(trip.error)}</Txt>{splits.length ? <Btn label={`Add ${splits.length === 1 ? 'a stop' : 'stops'} in ${splits.map((x) => x.place.name).join(', ')}`} onPress={addSplits} /> : tooFar ? null : <Btn quiet label="Try again" onPress={trip.retry} />}</Notice>
        ) : null}
        {trip.saveFailed ? <Notice level={2}>Your last change couldn&apos;t be saved on this phone. Check that it has free space.</Notice> : null}
        {mapFailed ? (
          <Notice><Txt>The map background can&apos;t load right now. Saved routes and forecasts still show.</Txt><View style={{ flexDirection: 'row', gap: 8 }}><Btn quiet label="Hide" style={{ flex: 1 }} onPress={() => setMapFailed(false)} /><Btn quiet label="Try again" style={{ flex: 1 }} onPress={checkMap} /></View></Notice>
        ) : null}
      </View>

      {!spot.at && !radar.on ? (
        <View style={[s.tools, { top: topH + 8 }]}><IconBtn name="radar" label="Show radar" onPress={radar.toggle} /></View>
      ) : null}
      {!spot.at && radar.bar ? <View onLayout={(e) => setRadarH(e.nativeEvent.layout.height + 8)} style={[s.radar, { bottom: (option ? sheetH : hintH + 40) + 22 }]}>{radar.bar}</View> : null}

      {option ? (
        <Panel label="Trip panel height" height={sheetH} presets={presets} style={[s.sheet, { backgroundColor: t.sheet }, spot.at ? s.gone : null]} onDrag={setDragging}
          onChange={(h) => { setDragged(h); if (h <= smallest + 30) setEditing(false); }}>
          {small ? (
            <Pressable accessibilityRole="button" accessibilityLabel={`${arriveText(option, depart, to?.timeZone ?? zone, zone)}. ${levelName(worstOf(option.segments)?.level ?? null)} risk. Show trip`} onPress={() => setDragged(null)}
              onLayout={(e) => setLineH(e.nativeEvent.layout.height)} style={s.small}>
              <Txt size={17} weight={800} style={{ flex: 1 }}>{arriveText(option, depart, to?.timeZone ?? zone, zone)}</Txt>
              <RiskTag level={worstOf(option.segments)?.level ?? null} />
              <Icon name="up" color={t.mut} />
            </Pressable>
          ) : (
          <ScrollView key={seg ? `s${focus}` : 'all'} contentContainerStyle={{ paddingHorizontal: 16, paddingBottom: 20, gap: 14 }}>
            {seg ? <SegmentDetail seg={seg} alerts={trip.alerts} place={whereIs(seg, option.route.roads)} onBack={() => setFocus(null)} /> : (
              <>
                <Summary option={option} depart={depart} zone={to?.timeZone ?? zone} startZone={zone} />
                <View style={{ flexDirection: 'row', gap: 8 }}>
                  <Btn label="Send to Maps/Waze" style={{ flex: 1.1, paddingHorizontal: 4 }} onPress={() => setStarting(true)} />
                  <Btn quiet label="Change departure" style={{ flex: 1, paddingHorizontal: 4 }} onPress={() => setTiming(true)} />
                </View>
                <View style={{ flexDirection: 'row', gap: 8, alignItems: 'center' }}>
                  {trip.open && !trip.dirty ? <Txt muted numberOfLines={2} style={{ flex: 1 }}>{`Saved as ${trip.open.name}`}</Txt> : trip.open ? (
                    <><Btn quiet label="Save changes" style={{ flex: 1, paddingHorizontal: 6 }} onPress={() => trip.saveTrip()} /><Btn quiet label="Save as new" style={{ flex: 1, paddingHorizontal: 6 }} onPress={nameIt} /></>
                  ) : <Btn quiet icon="trips" label="Save" style={{ flex: 1 }} onPress={nameIt} />}
                  {trip.open && trip.dirty ? <IconBtn name="open" label="Save changes and share" onPress={() => void share(trip.saveTrip())} />
                    : <Btn quiet icon="open" label="Share" style={{ flex: 1 }} onPress={() => { if (trip.open) void share(trip.open); else { setSending(true); setNaming(`${from?.name} to ${to?.name}`); } }} />}
                </View>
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
                <Times option={option} traffic={traffic} />
                {stops.length ? <Stops trip={trip} option={option} /> : null}
                <Overnight trip={trip} option={option} />
                <Fuel trip={trip} option={option} onPress={() => router.push('/vehicles')} />
                <View>
                  <Txt size={18} weight={700} accessibilityRole="header" style={{ marginBottom: 4 }}>Along the way</Txt>
                  {segments.map((x, i) => (
                    <Pressable key={x.fromMi} accessibilityRole="button" onPress={() => { setFocus(i); setDragged(null); }}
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
          )}
        </Panel>
      ) : !trip.loading && !trip.error && !(from && to) && !spot.at ? (
        <View onLayout={(e) => setHintH(e.nativeEvent.layout.height)} style={[s.hint, { backgroundColor: t.sheet, bottom: 40 }]}>
          <Txt size={18} weight={700}>See the weather when you&apos;ll get there</Txt>
          <Txt muted>Choose a start and a destination. The route is colored by the forecast at the time you&apos;d reach each part.</Txt>
          {trip.trips.length ? <Btn quiet label="Open a saved trip" onPress={() => router.navigate('/trips')} /> : null}
          <Btn label={from ? 'Choose destination' : 'Choose start'} onPress={() => setPicking(from ? 'to' : 'from')} />
        </View>
      ) : null}

      {picking ? (
        <PlacePicker title={picking === 'from' ? 'Start' : picking === 'to' ? 'Destination' : 'Add a stop'} here={picking === 'from'} near={picking === 'from' ? null : from} onClose={() => setPicking(null)}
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
      {spot.panel ? <SpotPanel key={spot.panel.at.join()} {...spot.panel} /> : null}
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
      {timing ? <DepartPicker value={depart} timeZone={zone} leaving={option?.leaving} arriveZone={to?.timeZone ?? zone} onClose={() => setTiming(false)} onDone={(v) => { setTiming(false); change(() => trip.setDepart(v)); }} /> : null}
    </View>
  );
}
const NONE: never[] = [];

function arriveText(option: Option, depart: number, zone: string, startZone: string) {
  const { arrive } = option.timeline;
  return `Arrive ${dayNumber(arrive, zone) === dayNumber(depart, startZone) ? '' : `${weekday(arrive, zone)} `}${clock(arrive, zone)}`;
}

/** Shown when the drive is longer than the most you like to do in a day */
function Overnight({ trip, option }: { trip: Trip; option: Option }) {
  const t = useTheme();
  const [{ maxDriveHours }] = useChoices();
  const night = nightStop(option.timeline, option.route.stopMi, trip.plan.stops, maxDriveHours);
  if (!night) return null;
  const town = townNear(pointAt(option.route, night.mi));
  const zone = zoneAt(option.timeline, night.mi);
  return (
    <View style={[s.times, { backgroundColor: t.raise }]}>
      <Txt weight={700}>{night.nights === 1 ? 'Plan a night on the road' : `Plan about ${night.nights} nights on the road`}</Txt>
      <Txt size={14}>{`${maxDriveHours} hours of driving ends ${town ? `near ${town}` : `around mile ${Math.round(night.mi)}`}, about ${clock(night.at, zone)}. Look under Stay in Explore.`}</Txt>
    </View>
  );
}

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

function Times({ option, traffic }: { option: Option; traffic: Trip['traffic'] }) {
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

function Stops({ trip, option }: { trip: Trip; option: Option }) {
  const t = useTheme();
  const { route, timeline } = option;
  return (
    <View style={{ gap: 8 }}>
      <Txt size={18} weight={700} accessibilityRole="header">Stops</Txt>
      {groupStops(trip.plan.stops).map(([x]) => {
        const i = trip.plan.stops.indexOf(x);
        const mi = route.stopMi[i] ?? 0;
        const eta = timeline.stopEta[i];
        return (
          <View key={x.id} style={[s.seg, { borderColor: t.line }]}>
            <View style={{ flex: 1 }}>
              <Txt weight={700}>{stopName(x)}</Txt>
              <Txt size={14} muted>{`${x.detour ? 'Scenic detour. ' : ''}Mile ${Math.round(mi)}${x.minutes ? `, stay ${duration(x.minutes * 60)}` : ''}`}</Txt>
            </View>
            {eta ? <Txt size={14} muted>{`${weekday(eta, zoneAt(timeline, mi))} ${clock(eta, zoneAt(timeline, mi))}`}</Txt> : null}
          </View>
        );
      })}
    </View>
  );
}

function Fuel({ trip, option, onPress }: { trip: Trip; option: Option; onPress: () => void }) {
  const t = useTheme();
  const v = trip.vehicle;
  const ev = v.fuel === 'ev';
  const f = fuelFor(v, option.route.miles);
  const prices = useAreaPrices(!ev && v.price === null);
  // Your own price wins. Otherwise the averages along the route, where there's a key for them.
  const average = !ev && v.price === null && prices.state === 'ok'
    ? routePrice(prices.rows, option.timeline.pieces.map((p) => regionAt(p.at)), gradeFor(v.fuel)) : null;
  const cost = f.cost ?? (average === null ? null : f.used * average);
  const n = gasStops(v, option.route.miles);
  const rows: [string, string][] = [
    [ev ? 'Charging stops' : 'Gas stops', n ? `About ${n}` : 'None needed'],
    ['Fuel cost', cost === null ? 'Add a price' : `About $${Math.round(cost)}`],
  ];
  const price = f.cost === null ? average : v.price;
  const basis = cost === null || price === null ? '' : `, at ${f.cost === null ? 'a' : 'your'} $${price.toFixed(2)}${f.cost === null ? ' area average' : ''}`;
  const about = `${v.name}, ${Math.round(f.used)} ${f.unit}${basis}`;
  const note = n ? `Starting full and refilling with a fifth ${ev ? 'of the battery' : 'of a tank'} left. Time at ${ev ? 'chargers' : 'the pump'} isn't in the trip time.` : 'Starting full.';
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={`Vehicle: ${about}. ${rows.map((r) => r.join(': ')).join('. ')}. Change`} onPress={onPress} style={({ pressed }) => [s.times, { backgroundColor: t.raise, opacity: pressed ? 0.7 : 1 }]}>
      {rows.map(([name, value]) => <View key={name} style={s.line}><Txt weight={700}>{name}</Txt><Txt weight={800} size={18} color={value === 'Add a price' ? t.act : t.ink}>{value}</Txt></View>)}
      <View style={s.line}><Txt size={14} muted style={{ flex: 1 }}>{about}</Txt><Txt size={14} weight={600} color={t.act}>Change</Txt></View>
      <Txt size={13} muted>{note}</Txt>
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
          <Txt size={15}>{`National Weather Service, ${x.start ? `from ${weekday(x.start, first.timeZone)} ${clock(x.start, first.timeZone)} ` : ''}until ${weekday(x.end, first.timeZone)} ${clock(x.end, first.timeZone)}${x.end < last.eta ? ', before you finish this stretch' : ''}.`}</Txt>
          {x.headline !== x.event ? <Txt size={15} numberOfLines={3}>{x.headline}</Txt> : null}
          {x.area ? <Txt size={14} muted numberOfLines={3}>{x.area}</Txt> : null}
          {x.instruction ? <Txt size={15}>{x.instruction}</Txt> : null}
        </Notice>
      ))}
      {!official.length && alerts.state === 'ok' && seg.pieces.every((p) => p.alerts) ? <Txt size={14} muted>No official road weather alerts here for that time.</Txt> : null}
      <Btn quiet label="Whole route" onPress={onBack} />
    </>
  );
}

const s = StyleSheet.create({
  gone: { display: 'none' },
  top: { position: 'absolute', left: 12, right: 12, gap: 8 },
  card: { borderRadius: 16, paddingLeft: 14, paddingRight: 8, paddingVertical: 8, flexDirection: 'row', gap: 10, alignItems: 'center', elevation: 4, boxShadow: '0 2px 12px #0003' },
  field: { flexDirection: 'row', alignItems: 'center', minHeight: 48, gap: 6 },
  status: { flexDirection: 'row', gap: 10, alignItems: 'center', borderRadius: 12, padding: 12, elevation: 3 },
  tools: { position: 'absolute', right: 12 },
  radar: { position: 'absolute', left: 8, right: 8 },
  sheet: { position: 'absolute', left: 0, right: 0, bottom: 0, borderTopLeftRadius: 20, borderTopRightRadius: 20, elevation: 12, boxShadow: '0 -4px 20px #0002' },
  small: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 16, paddingBottom: 14 },
  bar: { flex: 1, minHeight: 48, flexDirection: 'row', alignItems: 'center', gap: 8 },
  choice: { flexDirection: 'row', alignItems: 'center', gap: 10, borderWidth: 2, borderRadius: 14, paddingHorizontal: 12, paddingVertical: 10, minHeight: 60 },
  seg: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 10, borderBottomWidth: 1, minHeight: 60 },
  times: { borderRadius: 14, padding: 14, gap: 8 },
  fuel: { flexDirection: 'row', alignItems: 'center', gap: 12, borderRadius: 14, paddingHorizontal: 14, paddingVertical: 10, minHeight: 50 },
  line: { flexDirection: 'row', justifyContent: 'space-between', gap: 12, alignItems: 'center' },
  panel: { borderTopLeftRadius: 20, borderTopRightRadius: 20, padding: 16, gap: 14 },
  hint: { position: 'absolute', left: 12, right: 12, borderRadius: 16, padding: 16, gap: 10, elevation: 4 },
});
