import { useEffect, useRef, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { PlacePicker } from '../components/PlacePicker';
import { Screen, useBack } from '../components/Screen';
import { Btn, IconBtn, Txt } from '../components/ui';
import { groupStops, stopName } from '../domain/detours';
import { duration } from '../domain/time';
import { addStop, move } from '../domain/trips';
import type { Stop } from '../domain/types';
import { useTheme } from '../theme';
import { useTrip } from '../trip';

const TIMES = [15, 30, 60, 120, 600];

export default function Stops() {
  const t = useTheme();
  const trip = useTrip();
  const back = useBack();
  const { from, to } = trip.plan;
  const [stops, setStops] = useState<Stop[]>(trip.plan.stops);
  const [adding, setAdding] = useState(false);

  // Changes apply when you leave, however you leave, so several edits fetch one new route
  const leave = useRef(() => {});
  useEffect(() => { leave.current = () => { if (JSON.stringify(stops) !== JSON.stringify(trip.plan.stops)) trip.setStops(stops); }; });
  useEffect(() => () => leave.current(), []);

  const change = (id: string, minutes: number) => setStops((l) => l.map((s) => (s.id === id ? { ...s, minutes: Math.max(0, minutes) } : s)));
  return (
    <Screen title="Stops" footer={<Btn label="Done" onPress={back} />}>
      <Txt muted>{from ? `Start: ${from.name}` : 'Start not chosen yet'}</Txt>
      {groupStops(stops).map((group, i, groups) => {
        const x = group[0];
        const name = stopName(x);
        const shift = (to: number) => setStops(move(groups, i, to).flat());
        return (
        <View key={x.id} style={[s.stop, { borderColor: t.line }]}>
          <View style={s.row}>
            <View style={{ flex: 1 }}>
              <Txt size={18} weight={700}>{name}</Txt>
              <Txt size={14} muted>{x.detour ? 'Scenic detour' : `${x.place.detail ? `${x.place.detail}, ` : x.place.region ? `${x.place.region}, ` : ''}${x.minutes ? `stay ${duration(x.minutes * 60)}` : 'no stay'}`}</Txt>
            </View>
            <IconBtn name="up" label={`Move ${name} earlier`} disabled={i === 0} onPress={() => shift(i - 1)} />
            <IconBtn name="down" label={`Move ${name} later`} disabled={i === groups.length - 1} onPress={() => shift(i + 1)} />
            <IconBtn name="trash" label={`Remove ${name}`} onPress={() => setStops((l) => l.filter((y) => !group.includes(y)))} />
          </View>
          {x.detour ? null : (
          <>
          <View style={[s.row, { flexWrap: 'wrap' }]}>
            {TIMES.map((m) => {
              const on = m === x.minutes;
              return (
                <Pressable key={m} accessibilityRole="button" accessibilityState={{ selected: on }} onPress={() => change(x.id, m)}
                  style={[s.chip, { backgroundColor: on ? t.act : t.raise, borderColor: on ? t.act : t.line }]}>
                  <Txt size={15} weight={600} color={on ? t.onAct : t.ink}>{m === 600 ? 'Overnight' : duration(m * 60)}</Txt>
                </Pressable>
              );
            })}
          </View>
          <View style={s.row}>
            <Btn quiet label="-15 min" onPress={() => change(x.id, x.minutes - 15)} style={{ flex: 1 }} />
            <Btn quiet label="+15 min" onPress={() => change(x.id, x.minutes + 15)} style={{ flex: 1 }} />
          </View>
          </>
          )}
        </View>
        );
      })}
      <Btn quiet label="Add a stop" onPress={() => setAdding(true)} />
      {from && to ? <Btn quiet label="Reverse the whole trip" onPress={() => { const flipped = [...stops].reverse(); setStops(flipped); trip.setPlaces(to, from, flipped); }} /> : null}
      <Txt muted>{to ? `Destination: ${to.name}` : 'Destination not chosen yet'}</Txt>
      {stops.length ? <Txt size={14} muted>Trips with stops show one route. Overnight counts as 10 hours.</Txt> : null}
      {adding ? (
        <PlacePicker title="Add a stop" near={from} onClose={() => setAdding(false)}
          onPick={(place) => { setStops((l) => addStop(from, to, l, place)); setAdding(false); }} />
      ) : null}
    </Screen>
  );
}
const s = StyleSheet.create({
  stop: { borderWidth: 1, borderRadius: 14, padding: 12, gap: 10 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  chip: { minHeight: 48, borderRadius: 10, borderWidth: 1, paddingHorizontal: 12, justifyContent: 'center' },
});
