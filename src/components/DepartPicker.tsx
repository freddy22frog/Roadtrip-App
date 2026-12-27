import { useMemo, useState } from 'react';
import { Modal, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { type Departure, dayTimes, rateDeparture, suggestDeparture } from '../domain/departure';
import { addDays, clock, dayNumber, duration, hourOf, monthDay, nextHalfHour, weekday, zoneName } from '../domain/time';
import type { Timeline } from '../domain/types';
import { useChoices } from '../explore';
import { useTheme } from '../theme';
import { TimeSlider } from './TimeSlider';
import { Btn, IconBtn, levelName, RiskIcon, Txt } from './ui';

export function DepartPicker({ value, timeZone, leaving, arriveZone = timeZone, onDone, onClose }: {
  value: number; timeZone: string; onDone: (t: number) => void; onClose: () => void;
  /** Works out the drive leaving at another time, once there's a route and forecast */
  leaving?: (at: number) => Timeline;
  arriveZone?: string;
}) {
  const t = useTheme();
  const inset = useSafeAreaInsets();
  const [{ driveTime }] = useChoices();
  const [first] = useState(() => nextHalfHour(Math.floor(Date.now() / 1000)));
  const [when, setWhen] = useState(Math.max(value, first));
  const today = dayNumber(first, timeZone);
  const picked = dayNumber(when, timeZone) - today;
  const shift = (sec: number) => setWhen((w) => Math.max(first, w + sec));
  // The day's times only change when the day does
  const day = dayNumber(when, timeZone);
  const times = useMemo(() => dayTimes(first, Math.max(first, addDays(first, day - today, timeZone)), timeZone), [first, day, today, timeZone]);
  const rated = useMemo(() => (leaving ? times.map((x) => rateDeparture(leaving(x))) : null), [times, leaving]);
  const index = Math.max(0, times.findLastIndex((x) => x <= when));
  const mine = useMemo(() => (leaving ? rateDeparture(leaving(when)) : null), [leaving, when]);
  const { best, looked } = useMemo(() => (rated
    ? suggestDeparture(rated, (x) => hourOf(x, timeZone), (d) => dayNumber(d.arrive, arriveZone) === dayNumber(d.at, timeZone), driveTime, (x) => hourOf(x, arriveZone))
    : { best: null, looked: '' }), [rated, timeZone, arriveZone, driveTime]);
  const nudge = (by: number, label: string, says: string) => (
    <Pressable accessibilityRole="button" accessibilityLabel={says} onPress={() => shift(by)}
      style={({ pressed }) => [s.step, { backgroundColor: t.raise, borderColor: t.line, opacity: pressed ? 0.7 : 1 }]}>
      <Txt weight={700} size={16}>{label}</Txt>
    </Pressable>
  );
  const sums = (d: Departure) => `${d.worst ? `${levelName(d.worst)} risk` : 'No hazards'}, ${d.weatherSec < 60 ? 'no weather delay' : `weather adds ${duration(d.weatherSec)}`}`;

  return (
    <Modal visible transparent animationType="fade" onRequestClose={onClose} statusBarTranslucent navigationBarTranslucent>
      <Pressable accessibilityLabel="Close" style={s.shade} onPress={onClose} />
      <View style={[s.panel, { backgroundColor: t.sheet, paddingBottom: inset.bottom + 16 }]}>
        <View style={s.head}>
          <Txt size={22} weight={800} style={{ flex: 1 }} accessibilityRole="header">Leave</Txt>
          <IconBtn name="close" label="Close" onPress={onClose} />
        </View>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8, paddingHorizontal: 16 }}>
          {Array.from({ length: 15 }, (_, i) => {
            const d = addDays(first, i, timeZone);
            const on = i === picked;
            return (
              <Pressable key={i} accessibilityRole="button" accessibilityState={{ selected: on }}
                onPress={() => setWhen((w) => Math.max(first, addDays(w, i - picked, timeZone)))}
                style={[s.day, { backgroundColor: on ? t.act : t.raise, borderColor: on ? t.act : t.line }]}>
                <Txt weight={700} color={on ? t.onAct : t.ink}>{i === 0 ? 'Today' : weekday(d, timeZone)}</Txt>
                <Txt size={13} color={on ? t.onAct : t.mut}>{monthDay(d, timeZone)}</Txt>
              </Pressable>
            );
          })}
        </ScrollView>
        <View style={s.now}>
          {nudge(-1800, '-30', '30 minutes earlier')}
          <View style={{ flex: 1, alignItems: 'center' }} accessibilityLiveRegion="polite">
            <Txt size={36} weight={800}>{clock(when, timeZone)}</Txt>
            <Txt size={14} muted>{`${weekday(when, timeZone)}, ${monthDay(when, timeZone)} (${zoneName(when, timeZone)})`}</Txt>
          </View>
          {nudge(1800, '+30', '30 minutes later')}
        </View>
        <View style={{ paddingHorizontal: 16 }}>
          <TimeSlider levels={rated ? rated.map((d) => d.worst) : times.map(() => null)} index={index} label="Departure time" value={clock(when, timeZone)} onChange={(i) => setWhen(times[i])} />
          <View style={s.ends}>
            <Txt size={13} muted>{clock(times[0], timeZone)}</Txt>
            <Txt size={13} muted>{clock(times[times.length - 1], timeZone)}</Txt>
          </View>
        </View>
        {mine ? (
          <View style={s.facts}>
            {mine.worst === null ? <Txt muted>The forecast loaded so far doesn&apos;t cover this time. Set it to load more.</Txt> : (
              <View style={s.line}>
                <RiskIcon level={mine.worst} size={20} />
                <Txt weight={700} style={{ flex: 1 }}>{`Arrive ${dayNumber(mine.arrive, arriveZone) === day ? '' : `${weekday(mine.arrive, arriveZone)} `}${clock(mine.arrive, arriveZone)}. ${sums(mine)}.`}</Txt>
              </View>
            )}
            {best ? (
              <View style={[s.best, { borderColor: t.line }]}>
                <View style={{ flex: 1 }}>
                  <Txt weight={700}>{`Best time: ${clock(best.at, timeZone)}`}</Txt>
                  <Txt size={14} muted>{`${sums(best)}. ${looked}`}</Txt>
                </View>
                {best.at === when ? <Txt size={14} weight={700} color={t.act}>Chosen</Txt> : <Btn quiet label="Use it" onPress={() => setWhen(best.at)} />}
              </View>
            ) : null}
          </View>
        ) : null}
        <Btn label="Set departure" onPress={() => onDone(when)} style={{ marginHorizontal: 16, marginTop: 14 }} />
      </View>
    </Modal>
  );
}
const s = StyleSheet.create({
  shade: { flex: 1, backgroundColor: '#0009' },
  panel: { borderTopLeftRadius: 20, borderTopRightRadius: 20, paddingTop: 16 },
  head: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 16, paddingBottom: 12 },
  day: { minWidth: 76, minHeight: 58, borderRadius: 12, borderWidth: 1, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 10 },
  now: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 16, paddingTop: 14 },
  step: { width: 60, minHeight: 52, borderRadius: 12, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  ends: { flexDirection: 'row', justifyContent: 'space-between' },
  facts: { paddingHorizontal: 16, paddingTop: 12, gap: 10 },
  line: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  best: { flexDirection: 'row', alignItems: 'center', gap: 10, borderWidth: 1, borderRadius: 12, padding: 12 },
});
