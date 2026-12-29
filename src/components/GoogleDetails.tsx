import { useEffect, useRef, useState } from 'react';
import { Linking, View } from 'react-native';
import type { LngLat } from '../domain/types';
import { googlePlace, type PlaceInfo } from '../services/google';
import { explain } from '../services/http';
import { getKey } from '../services/keys';
import { Btn, Txt } from './ui';

type State = 'idle' | 'busy' | { info: PlaceInfo | null } | { error: unknown };

/** A button that asks Google about one place. Shows nothing without a services key in Settings. */
export function GoogleDetails({ name, at }: { name: string; at: LngLat }) {
  const [key, setKey] = useState<string | null>(null);
  const [state, setState] = useState<State>('idle');
  const shown = useRef(true);
  useEffect(() => {
    shown.current = true;
    void getKey('google').then((k) => { if (shown.current) setKey(k); });
    return () => { shown.current = false; };
  }, []);
  if (!key) return null;
  // Only on a tap: there are few of these requests a day
  const ask = async () => {
    setState('busy');
    const next: State = await googlePlace(name, at, key).then((info) => ({ info }), (error: unknown) => ({ error }));
    if (shown.current) setState(next);
  };
  if (state === 'idle' || state === 'busy') return <Btn quiet label="Google details" busy={state === 'busy'} onPress={() => void ask()} />;
  if ('error' in state) return <View style={{ gap: 6 }}><Txt size={15}>{explain(state.error)}</Txt><Btn quiet label="Try again" onPress={() => void ask()} /></View>;
  const p = state.info;
  if (!p) return <Txt size={15} muted>Google Maps lists nothing by this name at this spot.</Txt>;
  const open = (url: string) => Linking.openURL(url).catch(() => {});
  return (
    <View style={{ gap: 4 }}>
      <Txt size={15} weight={700}>{p.name}</Txt>
      {p.address ? <Txt size={14} muted>{p.address}</Txt> : null}
      <Txt size={15}>{[
        p.closed ? 'Listed as closed' : p.openNow === null ? 'Hours not listed' : p.openNow ? 'Open now' : 'Closed now',
        p.rating === null ? 'No rating listed' : `Rated ${p.rating.toFixed(1)}${p.ratings === null ? '' : ` by ${p.ratings.toLocaleString('en-US')}`}`,
      ].join('. ')}</Txt>
      {p.hours.map((h) => <Txt key={h} size={13} muted>{h}</Txt>)}
      <View style={{ flexDirection: 'row', gap: 8 }}>
        {p.phone ? <Btn quiet label="Call" style={{ flex: 1 }} onPress={() => open(`tel:${p.phone!.replace(/[^\d+]/g, '')}`)} /> : null}
        {p.website?.startsWith('http') ? <Btn quiet icon="open" label="Website" style={{ flex: 1 }} onPress={() => open(p.website!)} /> : null}
      </View>
      <Txt size={12} muted>Google Maps</Txt>
    </View>
  );
}
