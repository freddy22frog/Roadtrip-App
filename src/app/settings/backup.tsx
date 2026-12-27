import { useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import { Screen } from '../../components/Screen';
import { Btn, Notice, Txt } from '../../components/ui';
import { monthDay, weekday } from '../../domain/time';
import { makeBackup } from '../../domain/trips';
import { pickFile, saveFile, sendFile } from '../../services/files';
import { fileRoute } from '../../services/incoming';
import { load, save } from '../../services/store';
import { useTrip } from '../../trip';

export default function Backup() {
  const trip = useTrip();
  const router = useRouter();
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);
  const [made, setMade] = useState<number | null>(null);
  useEffect(() => { void load<number>('backupMade').then(setMade); }, []);
  const zone = Intl.DateTimeFormat().resolvedOptions().timeZone;
  const restore = async () => {
    try {
      const uri = await pickFile();
      if (uri) router.push(fileRoute(uri));
    } catch {
      setMessage({ ok: false, text: "The file couldn't be opened. Your trips haven't changed." });
    }
  };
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
    <Screen title="Backup and restore">
      <Txt muted>Trips are stored only on this phone. To change phones, save a backup file, move it to the new phone, then restore it there. It includes trips and vehicles, not service keys. When Android asks for a folder, pick Documents.</Txt>
      <Txt muted>{made ? `Last backup made ${weekday(made, zone)}, ${monthDay(made, zone)}` : 'No backup made yet'}</Txt>
      {trip.trips.length ? null : <Txt>Save a trip before making a backup.</Txt>}
      <Btn quiet label="Save backup to a folder" disabled={!trip.trips.length} onPress={() => backup('folder')} />
      <Btn quiet label="Send backup" disabled={!trip.trips.length} onPress={() => backup('app')} />
      <Btn quiet label="Restore from a file" onPress={() => void restore()} />
      {message ? <Notice level={message.ok ? 0 : 2}>{message.text}</Notice> : null}
    </Screen>
  );
}
