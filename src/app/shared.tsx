import { useLocalSearchParams, useRouter } from 'expo-router';
import { useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, StyleSheet, View } from 'react-native';
import { Screen } from '../components/Screen';
import { Btn, Notice, RiskTag, Txt } from '../components/ui';
import { groupStops, stopName } from '../domain/detours';
import { arrival, readTripFile, type TripFile } from '../domain/share';
import { clock, duration, monthDay, weekday } from '../domain/time';
import { buildTimeline, toSegments, worstOf, zoneAt } from '../domain/timeline';
import { pickFile, readFile } from '../services/files';
import { fileRoute, waitingFile } from '../services/incoming';
import { useTheme } from '../theme';
import { useTrip } from '../trip';

type Read = TripFile | { kind: 'reading' } | { kind: 'unreadable' };
const BAD = {
  other: "This file isn't a Road Trip file.",
  newer: 'This file was made by a newer version of Road Trip. Update the app on this phone, then open the file again.',
  damaged: 'This file is damaged or incomplete. Ask for it to be sent again.',
  big: 'This file is too big to be a road trip.',
};
const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;
const day = (t: number, zone: string) => `${weekday(t, zone)}, ${monthDay(t, zone)} at ${clock(t, zone)}`;

/** Preview of a trip or backup file. Nothing is saved until you say so. */
export default function Shared() {
  const { file } = useLocalSearchParams<{ file?: string }>();
  return <Preview key={file} uri={waitingFile(file)} />;
}

function Preview({ uri }: { uri?: string }) {
  const router = useRouter();
  const [file, setFile] = useState<Read>({ kind: uri ? 'reading' : 'unreadable' });
  useEffect(() => {
    if (!uri) return;
    let live = true;
    readFile(uri).then((text) => (text === null ? ({ kind: 'bad', why: 'big' } as const) : readTripFile(text)), () => ({ kind: 'unreadable' }) as const)
      .then((f) => { if (live) setFile(f); });
    return () => { live = false; };
  }, [uri]);
  const { ready } = useTrip();
  const again = async () => {
    const next = await pickFile().catch(() => null);
    if (next) router.replace(fileRoute(next));
  };

  if (file.kind === 'trip' && ready) return <TripPreview file={file} />;
  if (file.kind === 'backup' && ready) return <BackupPreview file={file} />;
  if (file.kind === 'bad' || file.kind === 'unreadable') return (
    <Screen title="Open a file">
      <Notice level={2}>{file.kind === 'bad' ? BAD[file.why] : "The file couldn't be opened. Save it to your phone first, then choose it here."}</Notice>
      <Txt muted>Your trips haven&apos;t changed.</Txt>
      <Btn label="Choose a file" onPress={again} />
    </Screen>
  );
  return <Screen title="Open a file"><ActivityIndicator accessibilityLabel="Opening file" /></Screen>;
}

function TripPreview({ file }: { file: Extract<TripFile, { kind: 'trip' }> }) {
  const t = useTheme();
  const router = useRouter();
  const state = useTrip();
  const [busy, setBusy] = useState(false);
  // Kept from when the file was opened, so the text doesn't change while adding
  const [found] = useState(() => arrival(state.trips, file.trip));
  const { trip, vehicle, forecast } = file;
  const zone = trip.from.timeZone;
  const seen = useMemo(() => {
    if (!forecast) return null;
    const timeline = buildTimeline(forecast.route, forecast.forecasts, trip.depart, {
      trafficSec: null, fallbackZone: zone, windSensitive: vehicle.windSensitive, stopMinutes: trip.stops.map((s) => s.minutes), alerts: forecast.alerts?.pieces,
    });
    return { timeline, worst: worstOf(toSegments(timeline.pieces)) };
  }, [forecast, trip, vehicle, zone]);
  const { action, have } = found;
  const mine = have?.name === trip.name ? 'this trip' : `this trip, named ${have?.name}`;
  const note = {
    new: null,
    update: `You have an earlier copy of ${mine}. This one replaces it.`,
    same: have?.received === undefined ? `You already have ${mine}.` : `You already have ${mine}. The newer forecast is kept.`,
    older: `You already have a newer copy of ${mine}, so this file won't change it.`,
    both: `You already have ${mine}, with different changes. Both will be kept.`,
  }[action];
  const add = async () => {
    setBusy(true);
    await state.receiveTrip(file);
    router.dismissTo('/');
  };

  return (
    <Screen title="Shared road trip" footer={<Btn busy={busy} label={action === 'same' || action === 'older' ? 'Open trip' : action === 'update' ? 'Update my copy' : 'Add to my trips'} onPress={add} />}>
      <View style={{ gap: 4 }}>
        <Txt size={22} weight={800}>{trip.name}</Txt>
        <Txt muted>{`${trip.from.name} to ${trip.to.name}${forecast ? `, ${Math.round(forecast.route.miles)} mi ${forecast.route.name.replace(/^Via/, 'via')}` : ''}`}</Txt>
      </View>
      {note ? <Notice level={null}>{note}</Notice> : null}
      <View style={[s.box, { backgroundColor: t.raise }]}>
        <Line a="Leave" b={day(trip.depart, zone)} />
        {groupStops(trip.stops).map(([x]) => {
          const i = trip.stops.indexOf(x);
          const eta = seen?.timeline.stopEta[i];
          const there = seen && forecast ? zoneAt(seen.timeline, forecast.route.stopMi[i]) : zone;
          const stay = x.minutes ? `, stay ${duration(x.minutes * 60)}` : '';
          return <Line key={x.id} a={stopName(x)} b={eta ? `${weekday(eta, there)} ${clock(eta, there)}${stay}` : stay.slice(2) || 'Stop'} />;
        })}
        {seen ? <Line a="Arrive about" b={day(seen.timeline.arrive, trip.to.timeZone)} /> : null}
        <Line a="Vehicle" b={vehicle.name} />
      </View>
      {seen && forecast ? (
        <View style={{ gap: 8, alignItems: 'flex-start' }}>
          <RiskTag level={seen.worst?.level ?? null} label={seen.worst?.headline} />
          <Txt size={14} muted>{`Forecast from ${day(forecast.fetchedAt, zone)}. Times don't include traffic. It updates when this phone has signal.`}</Txt>
        </View>
      ) : (
        <Notice level={null}>{file.lostForecast ? "The route and forecast in this file couldn't be read. The app will look them up again, which needs signal." : 'This file has no saved route or forecast. The app will look them up, which needs signal.'}</Notice>
      )}
    </Screen>
  );
}

function BackupPreview({ file }: { file: Extract<TripFile, { kind: 'backup' }> }) {
  const router = useRouter();
  const state = useTrip();
  const [done, setDone] = useState(false);
  const zone = Intl.DateTimeFormat().resolvedOptions().timeZone;
  const empty = !file.trips.length && !file.vehicles.length;
  return (
    <Screen title="Restore a backup" footer={done ? <Btn label="See my trips" onPress={() => router.dismissTo('/trips')} /> : empty ? null : <Btn label="Restore" onPress={() => { state.importTrips(file.trips, file.vehicles); setDone(true); }} />}>
      <Txt size={20} weight={700}>{`${plural(file.trips.length, 'trip')} and ${plural(file.vehicles.length, 'vehicle')}`}</Txt>
      {file.savedAt ? <Txt muted>{`Made ${day(file.savedAt, zone)}`}</Txt> : null}
      <Txt>Nothing on this phone is deleted. If a trip is in both places, the newer one is kept.</Txt>
      <Txt muted>Service keys aren&apos;t in backups. Forecasts load when you open a trip.</Txt>
      {file.skipped ? <Notice level={2}>{`${plural(file.skipped, 'damaged entry', 'damaged entries')} in this file can't be restored.`}</Notice> : null}
      {done ? <Notice level={0}>Backup restored</Notice> : null}
    </Screen>
  );
}

function Line({ a, b }: { a: string; b: string }) {
  return <View style={s.line}><Txt muted style={{ flexShrink: 1 }}>{a}</Txt><Txt weight={600} style={{ flexShrink: 1, textAlign: 'right' }}>{b}</Txt></View>;
}
const s = StyleSheet.create({
  box: { borderRadius: 14, padding: 14, gap: 10 },
  line: { flexDirection: 'row', justifyContent: 'space-between', gap: 16 },
});
