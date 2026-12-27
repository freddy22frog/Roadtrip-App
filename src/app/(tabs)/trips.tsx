import { useFocusEffect, useRouter } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { Input, Screen } from '../../components/Screen';
import { Btn, Notice, Txt } from '../../components/ui';
import { clock, monthDay, weekday } from '../../domain/time';
import { makeBackup, type SavedTrip } from '../../domain/trips';
import { fileName } from '../../domain/share';
import { pickFile, saveFile, sendFile } from '../../services/files';
import { fileRoute } from '../../services/incoming';
import { load, save } from '../../services/store';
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
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);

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

  const [made, setMade] = useState<number | null>(null);
  useEffect(() => { void load<number>('backupMade').then(setMade); }, []);
  const zone = Intl.DateTimeFormat().resolvedOptions().timeZone;
  const openFile = async () => {
    try {
      const uri = await pickFile();
      if (uri) router.push(fileRoute(uri));
    } catch {
      setMessage({ ok: false, text: "The file couldn't be opened. Your trips haven't changed." });
    }
  };
  const share = (x: SavedTrip) => trip.tripFile(x).then((text) => sendFile(fileName(x.name), text, 'Share road trip'))
    .catch(() => setMessage({ ok: false, text: "The trip file couldn't be made. Check that this phone has free space, then try again." }));
  const backup = async (to: 'folder' | 'app') => {
    const now = Math.floor(Date.now() / 1000);
    const text = JSON.stringify(makeBackup(trip.trips, trip.vehicles, now));
    const file = `road-trip-backup-${new Date().toISOString().slice(0, 10)}.json`;
    setMessage(null);
    try {
      if (to === 'folder') {
        if (!(await saveFile(file, text))) return;
        setMessage({ ok: true, text: 'Backup saved' });
      } else await sendFile(file, text, 'Send backup');
      setMade(now);
      await save('backupMade', now);
    } catch {
      setMessage({ ok: false, text: to === 'folder' ? "The backup couldn't be saved there. Try another folder." : "The backup file couldn't be made. Try again." });
    }
  };

  return (
    <Screen title="My trips" tab>
      <Btn quiet label="Start a new trip" onPress={() => { trip.startNew(); back(); }} />
      <Btn quiet label="Open a shared trip" onPress={openFile} />
      {gone ? <Notice level={null}><Txt>{`${gone.name} deleted`}</Txt><Btn quiet label="Undo" onPress={() => { trip.restoreTrip(gone); setGone(null); }} /></Notice> : null}
      {trip.trips.length === 0 ? <Txt muted>No saved trips yet. Plan a route, then tap Save road trip.</Txt> : null}
      {trip.trips.map((x) => {
        const zone = x.from.timeZone;
        const more = expanded === x.id;
        return (
          <View key={x.id} style={[s.card, { borderColor: trip.open?.id === x.id ? t.act : t.line }]}>
            <View style={s.row}>
              <Pressable accessibilityRole="button" accessibilityLabel={`Open ${x.name}`} style={{ flex: 1 }} onPress={() => { void trip.openTrip(x); back(); }}>
                <Txt size={18} weight={700}>{x.name}</Txt>
                <Txt size={14} muted>{`${x.from.name} to ${x.to.name}${x.stops.length ? `, ${plural(x.stops.length, 'stop')}` : ''}`}</Txt>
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
      <View style={{ gap: 10 }}>
        <Txt size={19} weight={800} accessibilityRole="header">Backup</Txt>
        <Txt size={15} muted>Trips are stored only on this phone. To change phones, save a backup file, move it to the new phone, then restore it there. It includes trips and vehicles, not service keys. When Android asks for a folder, pick Documents.</Txt>
        <Txt size={15} muted>{made ? `Last backup made ${weekday(made, zone)}, ${monthDay(made, zone)}` : 'No backup made yet'}</Txt>
        <Btn quiet label="Save backup to a folder" disabled={!trip.trips.length} onPress={() => backup('folder')} />
        <Btn quiet label="Send backup" disabled={!trip.trips.length} onPress={() => backup('app')} />
        <Btn quiet label="Restore from a file" onPress={openFile} />
        {message ? <Notice level={message.ok ? 0 : 2}>{message.text}</Notice> : null}
      </View>
    </Screen>
  );
}
const s = StyleSheet.create({
  card: { borderWidth: 2, borderRadius: 14, padding: 12, gap: 12 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 10 },
});
