import type { ReactNode } from 'react';
import { ActivityIndicator, Pressable, type PressableProps, StyleSheet, Text, type TextProps, View, type ViewStyle } from 'react-native';
import Svg, { Circle, Path } from 'react-native-svg';
import { LEVEL_NAMES } from '../domain/risk';
import type { RiskLevel, Segment } from '../domain/types';
import { riskColor, riskSoft, useTheme } from '../theme';

const FONT = { 400: 'Overpass_400Regular', 600: 'Overpass_600SemiBold', 700: 'Overpass_700Bold', 800: 'Overpass_800ExtraBold' } as const;

type TxtProps = TextProps & { size?: number; weight?: keyof typeof FONT; muted?: boolean; color?: string };
export function Txt({ size = 16, weight = 400, muted, color, style, ...rest }: TxtProps) {
  const t = useTheme();
  return (
    <Text
      maxFontSizeMultiplier={1.6}
      {...rest}
      style={[{ fontFamily: FONT[weight], fontSize: size, lineHeight: Math.round(size * 1.32), color: color ?? (muted ? t.mut : t.ink), fontVariant: ['tabular-nums'] }, style]}
    />
  );
}

export function Btn({ label, onPress, quiet, busy, disabled, style, icon }: {
  label: string; onPress: () => void; quiet?: boolean; busy?: boolean; disabled?: boolean; style?: ViewStyle; icon?: keyof typeof ICONS;
}) {
  const t = useTheme();
  const ink = quiet ? t.ink : t.onAct;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ disabled: !!disabled || !!busy, busy: !!busy }}
      disabled={disabled || busy}
      onPress={onPress}
      style={({ pressed }) => [s.btn, { backgroundColor: quiet ? t.raise : t.act, borderColor: quiet ? t.line : t.act, opacity: disabled ? 0.5 : pressed ? 0.8 : 1 }, style]}
    >
      {busy ? <ActivityIndicator color={ink} /> : icon ? <Icon name={icon} size={20} color={ink} /> : null}
      <Txt weight={700} color={ink} style={{ textAlign: 'center' }}>{label}</Txt>
    </Pressable>
  );
}

const ICONS = {
  gear: 'M4 7h9M17 7h3M4 17h3M11 17h9M15 5v4M9 15v4',
  close: 'M6 6l12 12M18 6L6 18',
  back: 'M15 5l-7 7 7 7',
  swap: 'M8 4v15M8 19l-4-4M8 19l4-4M16 20V5M16 5l-4 4M16 5l4 4',
  refresh: 'M20 12a8 8 0 1 1-2.500-5.800M20 4v4.500h-4.500',
  trips: 'M6 3h12v18l-6-4.500L6 21z',
  trash: 'M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13',
  up: 'M6 15l6-6 6 6',
  down: 'M6 9l6 6 6-6',
  route: 'M3.500 19a2.500 2.500 0 1 0 5 0a2.500 2.500 0 1 0-5 0M15.500 5a2.500 2.500 0 1 0 5 0a2.500 2.500 0 1 0-5 0M8.500 19H15a3.500 3.500 0 0 0 0-7H9a3.500 3.500 0 0 1 0-7h6.500',
  explore: 'M3 12a9 9 0 1 0 18 0a9 9 0 1 0-18 0M15.500 8.500l-2 5-5 2 2-5z',
  fuel: 'M4 21V5a2 2 0 0 1 2-2h6a2 2 0 0 1 2 2v16M3 21h12M7 7h4M14 12h2a2 2 0 0 1 2 2v3a1.500 1.500 0 0 0 3 0V9l-3-3',
  stay: 'M3 19V6M3 16h18v3M21 16v-3a3 3 0 0 0-3-3h-7v6M5.200 11a1.800 1.800 0 1 0 3.600 0a1.800 1.800 0 1 0-3.600 0',
  rest: 'M4 20V8M20 20V8M4 12h16M2 8h20M8 20v-4h8v4',
  scenic: 'M2 19l7-11 4 6 3-4 6 9z',
  food: 'M6 3v6a2 2 0 0 0 4 0V3M8 3v18M17 3c-2 1-3 4-3 8h3v10',
  sight: 'M4 8h3l2-3h6l2 3h3v11H4zM8.500 13a3.500 3.500 0 1 0 7 0a3.500 3.500 0 1 0-7 0',
  potty: 'M7 3v8h11a6 6 0 0 1-6 6H9.500L9 21h7M7 3H4v8h3l1.500 5',
  star: 'M12 3.500l2.600 5.400 5.900.8-4.300 4.100 1 5.900-5.200-2.800-5.200 2.800 1-5.900L3.500 9.700l5.900-.8z',
  open: 'M14 4h6v6M20 4l-9 9M18 14v6H4V6h6',
  minus: 'M5 12h14',
  plus: 'M12 5v14M5 12h14',
  next: 'M9 5l7 7-7 7',
  filter: 'M4 6h16M7 12h10M10 18h4',
  locate: 'M5 12a7 7 0 1 0 14 0a7 7 0 1 0-14 0M12 2v5M12 17v5M2 12h5M17 12h5',
  check: 'M5 12.500l4.500 4.500L19 7',
};
export function Icon({ name, size = 24, color }: { name: keyof typeof ICONS; size?: number; color?: string }) {
  const t = useTheme();
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24">
      <Path d={ICONS[name]} stroke={color ?? t.ink} strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" fill="none" />
    </Svg>
  );
}
export function IconBtn({ name, label, disabled, ...rest }: { name: keyof typeof ICONS; label: string } & Omit<PressableProps, 'style'>) {
  const t = useTheme();
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={label} disabled={disabled} {...rest}
      style={({ pressed }) => [s.icon, { backgroundColor: t.sheet, borderColor: t.line, opacity: disabled ? 0.35 : pressed ? 0.7 : 1 }]}>
      <Icon name={name} />
    </Pressable>
  );
}

/** Risk is always shape + color: circle, triangle, diamond, octagon. A ring means unknown. */
const SHAPES = ['', 'M0-8.500L9 7H-9z', 'M0-9.500L9.500 0 0 9.500-9.500 0z', 'M-3.700-9h7.400L9-3.700v7.400L3.700 9h-7.400L-9 3.700v-7.400z'];
export function RiskIcon({ level, size = 20 }: { level: RiskLevel; size?: number }) {
  const t = useTheme();
  const fill = riskColor(t, level);
  return (
    <Svg width={size} height={size} viewBox="-11 -11 22 22">
      {level === null ? <Circle r={6.500} fill="none" stroke={fill} strokeWidth={3} strokeDasharray="4 2.500" />
        : level === 0 ? <Circle r={7.500} fill={fill} />
        : <Path d={SHAPES[level]} fill={fill} strokeLinejoin="round" />}
    </Svg>
  );
}
export const levelName = (l: RiskLevel) => (l === null ? 'Unknown' : LEVEL_NAMES[l]);

export function RiskTag({ level, label }: { level: RiskLevel; label?: string }) {
  const t = useTheme();
  return (
    <View style={[s.tag, { backgroundColor: riskSoft(t, level) }]}>
      <RiskIcon level={level} size={17} />
      <Txt size={14} weight={600} numberOfLines={1} style={{ flexShrink: 1 }}>{label ?? levelName(level)}</Txt>
    </View>
  );
}

export function RiskStrip({ segments, miles }: { segments: Segment[]; miles: number }) {
  const t = useTheme();
  return (
    <View style={s.strip} accessible accessibilityRole="image"
      accessibilityLabel={`Risk along the route: ${segments.map((x) => `${levelName(x.level)} for ${Math.round(x.toMi - x.fromMi)} miles`).join(', ')}`}>
      {segments.map((x) => <View key={x.fromMi} style={{ flex: (x.toMi - x.fromMi) / miles, backgroundColor: riskColor(t, x.level) }} />)}
    </View>
  );
}

export function Notice({ children, level = 1 }: { children: ReactNode; level?: RiskLevel }) {
  const t = useTheme();
  return (
    <View accessibilityLiveRegion="polite" style={[s.notice, { backgroundColor: riskSoft(t, level) }]}>
      {typeof children === 'string' ? <Txt size={15}>{children}</Txt> : children}
    </View>
  );
}

export function Chip({ label, on, onPress, icon, grow, role = 'button' }: { label: string; on: boolean; onPress: () => void; icon?: keyof typeof ICONS; grow?: boolean; role?: 'button' | 'tab' }) {
  const t = useTheme();
  const ink = on ? t.onAct : t.ink;
  return (
    <Pressable accessibilityRole={role} accessibilityState={{ selected: on }} onPress={onPress}
      style={({ pressed }) => [s.chip, { backgroundColor: on ? t.act : t.raise, borderColor: on ? t.act : t.line, opacity: pressed ? 0.7 : 1 }, grow && { flex: 1, paddingHorizontal: 4 }]}>
      {icon ? <Icon name={icon} size={19} color={ink} /> : null}
      <Txt size={15} weight={700} color={ink} numberOfLines={1}>{label}</Txt>
    </Pressable>
  );
}

type Step = { label: string; onPress: () => void } | null;
/** The top edge of a panel, with the arrows that make it bigger or smaller */
export function Grip({ up, down }: { up: Step; down: Step }) {
  const t = useTheme();
  const arrow = (name: 'up' | 'down', step: Step) => (step ? (
    <Pressable accessibilityRole="button" accessibilityLabel={step.label} onPress={step.onPress} hitSlop={8} style={({ pressed }) => [s.arrow, { backgroundColor: pressed ? t.line : t.raise }]}>
      <Icon name={name} color={t.mut} />
    </Pressable>
  ) : null);
  return <View style={s.grip}>{arrow('down', down)}{arrow('up', up)}</View>;
}

/** An icon over its name, so several tabs fit side by side */
export function Tab({ label, on, onPress, icon }: { label: string; on: boolean; onPress: () => void; icon: keyof typeof ICONS }) {
  const t = useTheme();
  const ink = on ? t.onAct : t.ink;
  return (
    <Pressable accessibilityRole="tab" accessibilityState={{ selected: on }} onPress={onPress}
      style={({ pressed }) => [s.tab, { backgroundColor: on ? t.act : t.raise, borderColor: on ? t.act : t.line, opacity: pressed ? 0.7 : 1 }]}>
      <Icon name={icon} size={20} color={ink} />
      <Txt size={13} weight={700} color={ink} numberOfLines={1} maxFontSizeMultiplier={1.2}>{label}</Txt>
    </Pressable>
  );
}

const s = StyleSheet.create({
  grip: { flexDirection: 'row', justifyContent: 'center', gap: 16, paddingVertical: 3 },
  arrow: { width: 88, height: 30, borderRadius: 10, alignItems: 'center', justifyContent: 'center' },
  tab: { flexGrow: 1, flexBasis: 'auto', minHeight: 48, borderRadius: 12, borderWidth: 1, paddingHorizontal: 1, paddingVertical: 3, alignItems: 'center', justifyContent: 'center' },
  chip: { minHeight: 48, borderRadius: 12, borderWidth: 1, paddingHorizontal: 13, flexDirection: 'row', gap: 7, alignItems: 'center', justifyContent: 'center' },
  btn: { minHeight: 50, borderRadius: 12, borderWidth: 1, paddingHorizontal: 18, paddingVertical: 10, flexDirection: 'row', gap: 10, alignItems: 'center', justifyContent: 'center' },
  icon: { width: 48, height: 48, borderRadius: 12, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  tag: { flexDirection: 'row', alignItems: 'center', gap: 6, borderRadius: 7, paddingVertical: 4, paddingLeft: 6, paddingRight: 10, flexShrink: 1 },
  strip: { flexDirection: 'row', height: 14, borderRadius: 5, overflow: 'hidden' },
  notice: { borderRadius: 12, padding: 12, gap: 8 },
});
