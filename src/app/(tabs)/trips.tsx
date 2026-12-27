import { useFocusEffect, useRouter } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { Input, Screen } from '../../components/Screen';
import { Btn, IconBtn, Notice, Txt } from '../../components/ui';
import { clock, monthDay, weekday } from '../../domain/time';
import type { SavedTrip } from '../../domain/trips';
import { fileName } from '../../domain/share';
import { pickFile, sendFile } from '../../services/files';
import { fileRoute } from '../../services/incoming';
import { useTheme } from '../../theme';
import { useTrip } from '../../trip';

const plural = (n: number, one: string) => `${n} ${one}${n === 1 ? '' : 's'}`;

export default function Trips() {
  const t = useTheme();
  const trip = useTrip();
  const router = useRouter();
  const back = () => router.navigate('/');
  const [expanded, setExpanded] = useState<string | null>(null);
  const [name, setName] = useState('');
  const [gone, setGone] = useState<SavedTrip | null>(null);
  const [message, setMessage] = useState<string | null>(null);

  // The saved forecast is cleared only once Undo is no longer on offer
  const { forgetSnapshot } = trip;
  const last = useRef<SavedTrip | null>(null);
  useEffect(() => { last.current = gone; }, [gone]);
  useFocusEffect(useCallback(() => () => {
    if (last.current) forgetSnapshot(last.current.id);
    setGone(null);
    setExpanded(null);
    setMessage(null);
  }, [forgetSnapshot]));
  const drop = (x: SavedTrip) => {
    if (gone) forgetSnapshot(gone.id);
    trip.deleteTrip(x.id);
    setGone(x);
    setExpanded(null);
  };

  const openFile = async () => {
    try {
      const uri = await pickFile();
      if (uri) router.push(fileRoute(uri));
    } catch {
      setMessage("The file couldn't be opened. Your trips haven't changed.");
    }
  };
  const share = (x: SavedTrip) => trip.tripFile(x).then((text) => sendFile(fileName(x.name), text, 'Share road trip'))
    .catch(() => setMessage("The trip file couldn't be made. Check that this phone has free space, then try again."));
  return (
    <Screen title="My trips" tab action={<IconBtn name="gear" label="Settings" onPress={() => router.push('/settings')} />}>
      <Btn quiet label="Start a new trip" onPress={() => { trip.startNew(); back(); }} />
      <Btn quiet label="Open a shared trip" onPress={openFile} />
      {gone ? <Notice level={null}><Txt>{`${gone.name} deleted`}</Txt><Btn quiet label="Undo" onPress={() => { trip.restoreTrip(gone); setGone(null); }} /></Notice> : null}
      {trip.trips.length === 0 ? <Txt muted>No saved trips yet. Plan a route, then tap Save.</Txt> : null}
      {trip.trips.map((x) => {
        const zone = x.from.timeZone;
        const more = expanded === x.id;
        return (
          <View key={x.id} style={[s.card, { borderColor: trip.open?.id === x.id ? t.act : t.line }]}>
            <View style={s.row}>
              <Pressable accessibilityRole="button" accessibilityLabel={`Open ${x.name}`} style={{ flex: 1 }} onPress={() => { void trip.openTrip(x); back(); }}>
                <Txt size={18} weight={700}>{x.name}</Txt>
                <Txt size={14} muted>{`${x.from.name} to ${x.to.name}${x.stops.some((s) => !s.detour) ? `, ${plural(x.stops.filter((s) => !s.detour).length, 'stop')}` : ''}`}</Txt>
                <Txt size={14} muted>{`${weekday(x.depart, zone)}, ${monthDay(x.depart, zone)} at ${clock(x.depart, zone)}`}</Txt>
              </Pressable>
              <Btn quiet label={more ? 'Close' : 'More'} onPress={() => { setExpanded(more ? null : x.id); setName(x.name); }} />
            </View>
            {more ? (
              <>
                <View style={[s.row, { alignItems: 'flex-end' }]}>
                  <Input label="Name" value={name} onChangeText={setName} maxLength={60} />
                  <Btn label="Rename" disabled={!name.trim() || name.trim() === x.name} onPress={() => { trip.renameTrip(x.id, name); setExpanded(null); }} />
                </View>
                <Btn quiet label="Share" onPress={() => share(x)} />
                <View style={s.row}>
                  <Btn quiet label="Duplicate" style={{ flex: 1 }} onPress={() => { trip.duplicateTrip(x); setExpanded(null); }} />
                  <Btn quiet label="Delete" style={{ flex: 1 }} onPress={() => drop(x)} />
                </View>
              </>
            ) : null}
          </View>
        );
      })}
      {message ? <Notice level={2}>{message}</Notice> : null}
    </Screen>
  );
}
const s = StyleSheet.create({
  card: { borderWidth: 2, borderRadius: 14, padding: 12, gap: 12 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 10 },
});
