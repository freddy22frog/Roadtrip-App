import { Pressable, StyleSheet, View } from 'react-native';
import { useTheme } from '../../theme';
import { Txt } from '../ui';

/** One of a set, shown as a round button */
export function Choice({ label, note, on, onPress }: { label: string; note: string; on: boolean; onPress: () => void }) {
  const t = useTheme();
  return (
    <Pressable accessibilityRole="radio" accessibilityLabel={label} accessibilityState={{ checked: on }} aria-checked={on} onPress={onPress} style={[s.row, { borderColor: t.line }]}>
      <View style={{ flex: 1 }}><Txt weight={700}>{label}</Txt><Txt size={14} muted>{note}</Txt></View>
      <View style={[s.dot, { borderColor: on ? t.act : t.border, borderWidth: on ? 7 : 2 }]} />
    </Pressable>
  );
}
const s = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 11, minHeight: 58, borderBottomWidth: 1 },
  dot: { width: 24, height: 24, borderRadius: 12 },
});
