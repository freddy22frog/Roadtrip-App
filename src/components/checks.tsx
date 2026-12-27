import { type ReactNode, useState } from 'react';
import { View } from 'react-native';
import type { Place } from '../domain/types';
import { explain } from '../services/http';
import { Notice, Txt } from './ui';

/** Fixed test trip, so a check never sends where you're going */
export const DENVER: Place = { name: 'Denver', region: 'Colorado', lat: 39.739, lng: -104.985, timeZone: 'America/Denver' };
export const SPRINGS: Place = { name: 'Colorado Springs', region: 'Colorado', lat: 38.834, lng: -104.821, timeZone: 'America/Denver' };

export function Section({ title, note, children }: { title: string; note?: string; children: ReactNode }) {
  return (
    <View style={{ gap: 10 }}>
      <Txt size={19} weight={800} accessibilityRole="header">{title}</Txt>
      {note ? <Txt size={15} muted>{note}</Txt> : null}
      {children}
    </View>
  );
}

export type Result = { ok: boolean; text: string };
/** Runs one check at a time and always ends with a readable result. */
export function useCheck() {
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
export const Results = ({ items }: { items: Result[] }) => <>{items.map((r) => <Notice key={r.text} level={r.ok ? 0 : 2}>{r.text}</Notice>)}</>;
