import { useEffect, useRef, useState } from 'react';
import { PanResponder, StyleSheet, View } from 'react-native';
import type { RiskLevel } from '../domain/types';
import { riskColor, useTheme } from '../theme';

/** A track to drag a finger along, colored by the risk of leaving at each step */
export function TimeSlider({ levels, index, onChange, label, value }: {
  levels: RiskLevel[]; index: number; onChange: (i: number) => void; label: string; value: string;
}) {
  const t = useTheme();
  const [width, setWidth] = useState(0);
  const now = useRef({ width, index, count: levels.length, onChange });
  useEffect(() => { now.current = { width, index, count: levels.length, onChange }; });
  const from = useRef(0);
  const go = (i: number) => {
    const { count, index: at } = now.current;
    const next = Math.max(0, Math.min(count - 1, i));
    if (next !== at) now.current.onChange(next);
  };
  const at = (x: number) => go(Math.floor((x / (now.current.width || 1)) * now.current.count));

  // The handlers read refs when a finger moves, not while drawing
  // eslint-disable-next-line react-hooks/refs
  const [pan] = useState(() => PanResponder.create({
    onStartShouldSetPanResponder: () => true,
    onPanResponderTerminationRequest: () => false,
    onPanResponderGrant: (e) => { from.current = e.nativeEvent.locationX; at(from.current); },
    onPanResponderMove: (_e, g) => at(from.current + g.dx),
  }));
  const thumb = levels.length ? ((index + 0.5) / levels.length) * width : 0;

  return (
    <View {...pan.panHandlers} accessible accessibilityRole="adjustable" accessibilityLabel={label} accessibilityValue={{ text: value }} aria-valuetext={value}
      accessibilityActions={[{ name: 'increment' }, { name: 'decrement' }]}
      onAccessibilityAction={(e) => go(index + (e.nativeEvent.actionName === 'decrement' ? -1 : 1))}
      onLayout={(e) => setWidth(e.nativeEvent.layout.width)} style={s.box}>
      {/* Touches land on the box, so their position is measured from its left edge */}
      <View pointerEvents="none" style={s.track}>
        {levels.map((l, i) => <View key={i} style={{ flex: 1, backgroundColor: riskColor(t, l) }} />)}
      </View>
      {width ? <View pointerEvents="none" style={[s.thumb, { left: thumb - 17, backgroundColor: t.sheet, borderColor: t.ink }]} /> : null}
    </View>
  );
}
const s = StyleSheet.create({
  box: { height: 56, justifyContent: 'center', cursor: 'pointer', userSelect: 'none' },
  track: { flexDirection: 'row', height: 18, borderRadius: 9, overflow: 'hidden' },
  thumb: { position: 'absolute', top: 11, width: 34, height: 34, borderRadius: 17, borderWidth: 4, elevation: 4 },
});
