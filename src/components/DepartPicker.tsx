import { useState } from 'react';
import { Modal, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { addDays, clock, dayNumber, monthDay, nextHalfHour, weekday, zoneName } from '../domain/time';
import { useTheme } from '../theme';
import { Btn, IconBtn, Txt } from './ui';

export function DepartPicker({ value, timeZone, onDone, onClose }: {
  value: number; timeZone: string; onDone: (t: number) => void; onClose: () => void;
}) {
  const t = useTheme();
  const inset = useSafeAreaInsets();
  const [first] = useState(() => nextHalfHour(Math.floor(Date.now() / 1000)));
  const [when, setWhen] = useState(Math.max(value, first));
  const today = dayNumber(first, timeZone);
  const picked = dayNumber(when, timeZone) - today;
  const shift = (sec: number) => setWhen((w) => Math.max(first, w + sec));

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
        <View style={{ alignItems: 'center', paddingVertical: 18 }} accessibilityLiveRegion="polite">
          <Txt size={40} weight={800}>{clock(when, timeZone)}</Txt>
          <Txt muted>{`${weekday(when, timeZone)}, ${monthDay(when, timeZone)} (${zoneName(when, timeZone)})`}</Txt>
        </View>
        <View style={s.steps}>
          {([[-10800, '-3 h', '3 hours earlier'], [-1800, '-30 min', '30 minutes earlier'], [1800, '+30 min', '30 minutes later'], [10800, '+3 h', '3 hours later']] as const).map(([d, label, a11y]) => (
            <Pressable key={d} accessibilityRole="button" accessibilityLabel={a11y} onPress={() => shift(d)}
              style={({ pressed }) => [s.step, { backgroundColor: t.raise, borderColor: t.line, opacity: pressed ? 0.7 : 1 }]}>
              <Txt weight={700} size={15}>{label}</Txt>
            </Pressable>
          ))}
        </View>
        <Btn label="Set departure" onPress={() => onDone(when)} style={{ marginHorizontal: 16 }} />
      </View>
    </Modal>
  );
}
const s = StyleSheet.create({
  shade: { flex: 1, backgroundColor: '#0009' },
  panel: { borderTopLeftRadius: 20, borderTopRightRadius: 20, paddingTop: 16 },
  head: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 16, paddingBottom: 12 },
  day: { minWidth: 76, minHeight: 58, borderRadius: 12, borderWidth: 1, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 10 },
  steps: { flexDirection: 'row', gap: 8, paddingHorizontal: 16, paddingBottom: 16 },
  step: { flex: 1, minHeight: 52, borderRadius: 12, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
});
