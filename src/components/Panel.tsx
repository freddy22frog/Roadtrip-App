import { type ReactNode, useEffect, useRef, useState } from 'react';
import { Animated, PanResponder, type StyleProp, StyleSheet, View, type ViewStyle } from 'react-native';
import { settle, step } from '../domain/panel';
import { useTheme } from '../theme';

type Props = {
  height: number;
  /** Heights it settles on. The smallest and largest are how far it can be dragged. */
  presets: number[];
  onChange: (height: number) => void;
  onDrag?: (dragging: boolean) => void;
  /** What a screen reader calls the bar */
  label: string;
  style?: StyleProp<ViewStyle>;
  children: ReactNode;
};

/** A bottom panel with a bar to drag it taller or shorter. Tapping the bar goes to the next preset. */
export function Panel(p: Props) {
  const t = useTheme();
  // Dragging moves this value only, so the screen behind isn't redrawn for every pixel
  const [anim] = useState(() => new Animated.Value(p.height));
  const now = useRef(p);
  useEffect(() => { now.current = p; });
  const start = useRef(p.height);
  const slide = (to: number) => Animated.timing(anim, { toValue: to, duration: 160, useNativeDriver: false }).start();
  useEffect(() => { Animated.timing(anim, { toValue: p.height, duration: 160, useNativeDriver: false }).start(); }, [anim, p.height]);
  const go = (to: number) => { slide(to); now.current.onChange(to); };
  const within = (h: number) => Math.max(Math.min(...now.current.presets), Math.min(Math.max(...now.current.presets), h));

  // The handlers read refs when a finger moves, not while drawing
  // eslint-disable-next-line react-hooks/refs
  const [pan] = useState(() => PanResponder.create({
    onStartShouldSetPanResponder: () => true,
    onPanResponderTerminationRequest: () => false,
    onPanResponderGrant: () => { start.current = now.current.height; now.current.onDrag?.(true); },
    onPanResponderMove: (_e, g) => anim.setValue(within(start.current - g.dy)),
    onPanResponderRelease: (_e, g) => {
      now.current.onDrag?.(false);
      go(Math.abs(g.dy) < 6 ? step(start.current, now.current.presets) : settle(start.current - g.dy, now.current.presets));
    },
    onPanResponderTerminate: () => { now.current.onDrag?.(false); slide(now.current.height); },
  }));

  return (
    <Animated.View style={[p.style, s.panel as ViewStyle, { height: anim }]}>
      <View {...pan.panHandlers} accessible accessibilityRole="adjustable" accessibilityLabel={p.label}
        accessibilityHint="Drag up or down, or tap for the next size"
        accessibilityActions={[{ name: 'increment' }, { name: 'decrement' }, { name: 'activate' }]}
        onAccessibilityAction={(e) => go(step(p.height, p.presets, e.nativeEvent.actionName === 'decrement' ? -1 : 1))}
        style={s.bar}>
        <View style={[s.pill, { backgroundColor: t.mut }]} />
      </View>
      {p.children}
    </Animated.View>
  );
}
/** The bar's own height, for working out the smallest panel */
export const BAR = 32;
const s = StyleSheet.create({
  // In a browser, a drag would otherwise select the text it passes over
  panel: { userSelect: 'none' },
  bar: { height: BAR, alignItems: 'center', justifyContent: 'center', cursor: 'pointer' },
  pill: { width: 52, height: 6, borderRadius: 3, opacity: 0.55 },
});
