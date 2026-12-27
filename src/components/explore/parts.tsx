import { type ReactNode, useEffect, useState } from 'react';
import { AccessibilityInfo, Animated, Easing, Linking, Pressable, StyleSheet, Switch, View } from 'react-native';
import { googleDirections, wazeDirections } from '../../domain/links';
import { clock, weekday } from '../../domain/time';
import type { LngLat, Piece } from '../../domain/types';
import { useTheme } from '../../theme';
import { Sheet } from '../Sheet';
import { Btn, Icon, levelName, Notice, RiskIcon, Txt } from '../ui';

type IconName = Parameters<typeof Icon>[0]['name'];

export const miles = (off: number) => (off < 0.15 ? 'On the route' : `${off.toFixed(1)} mi off route`);

/** Opens another app or site, and says so if nothing on the phone can */
export function useLinks() {
  const [failed, setFailed] = useState(false);
  const go = (url: string) => { setFailed(false); Linking.openURL(url).catch(() => setFailed(true)); };
  return { go, notice: failed ? <Notice level={2}>That link couldn&apos;t open. Check that this phone has a web browser.</Notice> : null };
}

/** Blinks its background twice when it appears, unless the phone is set to reduce motion */
export function Flash({ name, children }: { name: string; children: ReactNode }) {
  const t = useTheme();
  const [glow] = useState(() => new Animated.Value(0));
  useEffect(() => {
    let live = true;
    AccessibilityInfo.announceForAccessibility(`${name} selected`);
    const to = (toValue: number) => Animated.timing(glow, { toValue, duration: 260, easing: Easing.inOut(Easing.ease), useNativeDriver: true });
    AccessibilityInfo.isReduceMotionEnabled().catch(() => false).then((still) => {
      if (live && !still) Animated.sequence([to(0.45), to(0), to(0.45), to(0)]).start();
    });
    return () => { live = false; glow.stopAnimation(); };
  }, [glow, name]);
  return (
    <View style={[s.flash, { backgroundColor: t.sheet, borderColor: t.act }]}>
      <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, { backgroundColor: t.act, opacity: glow }]} />
      {children}
    </View>
  );
}

export function PlaceRow({ icon, title, sub, note, piece, eta, zone, days, on, star, expanded, selected, onPress }: {
  icon: IconName; title: string; sub: string; note?: string | null; piece: Piece | null; eta: number | null; zone: string; days: boolean; on?: boolean; star?: boolean; expanded?: boolean; selected?: boolean; onPress?: () => void;
}) {
  const t = useTheme();
  const temp = piece?.conditions.temp ?? null;
  const when = eta === null ? '' : `${days ? `${weekday(eta, zone)} ` : ''}${clock(eta, zone)}, `;
  return (
    <Pressable accessibilityRole={onPress ? 'button' : undefined} accessibilityState={{ expanded, selected }} onPress={onPress} disabled={!onPress} style={({ pressed }) => [s.row, { opacity: pressed ? 0.7 : 1 }]}>
      <View style={[s.icon, { backgroundColor: on ? t.act : t.sheet, borderColor: on ? t.act : t.line }]}><Icon name={icon} size={22} color={on ? t.onAct : t.ink} /></View>
      <View style={{ flex: 1 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
          <Txt size={17} weight={700} style={{ flexShrink: 1 }}>{title}</Txt>
          {star ? <View accessible accessibilityLabel="Favorite brand"><Icon name="star" size={16} color={t.act} /></View> : null}
        </View>
        <Txt size={14} muted>{`${when}${sub}`}</Txt>
        {note ? <Txt size={14} weight={700}>{note}</Txt> : null}
      </View>
      {piece ? (
        <View style={{ alignItems: 'flex-end' }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5 }}><RiskIcon level={piece.risk.level} size={16} /><Txt weight={700}>{temp === null ? '--' : `${Math.round(temp)}°`}</Txt></View>
          <Txt size={13} muted>{levelName(piece.risk.level)}</Txt>
        </View>
      ) : null}
    </Pressable>
  );
}

export function NavSheet({ name, at, onClose }: { name: string; at: LngLat; onClose: () => void }) {
  const { go, notice } = useLinks();
  return (
    <Sheet title={`Navigate to ${name}`} onClose={onClose}>
      <Btn icon="open" label="Google Maps" onPress={() => go(googleDirections(at))} />
      <Btn quiet icon="open" label="Waze" onPress={() => go(wazeDirections(at))} />
      {notice}
    </Sheet>
  );
}

export function SwitchRow({ label, note, value, onChange }: { label: string; note?: string; value: boolean; onChange: (v: boolean) => void }) {
  const t = useTheme();
  return (
    <Pressable accessibilityRole="switch" accessibilityLabel={label} accessibilityState={{ checked: value }} onPress={() => onChange(!value)} style={s.row}>
      <View style={{ flex: 1 }}><Txt weight={700}>{label}</Txt>{note ? <Txt size={14} muted>{note}</Txt> : null}</View>
      <View pointerEvents="none" importantForAccessibility="no-hide-descendants"><Switch value={value} trackColor={{ true: t.act, false: t.line }} thumbColor={t.sheet} /></View>
    </Pressable>
  );
}

export function Stepper({ label, value, onLess, onMore, less, more, lowest }: { label: string; value: string; onLess: () => void; onMore: () => void; less: string; more: string; lowest?: boolean }) {
  const t = useTheme();
  const btn = (name: IconName, a11y: string, f: () => void, off?: boolean) => (
    <Pressable accessibilityRole="button" accessibilityLabel={a11y} accessibilityState={{ disabled: !!off }} disabled={off} onPress={f} style={({ pressed }) => [s.icon, { borderColor: t.line, backgroundColor: t.raise, opacity: off ? 0.35 : pressed ? 0.7 : 1 }]}><Icon name={name} size={20} /></Pressable>
  );
  return (
    <View style={s.row}>
      <Txt weight={700} style={{ flex: 1 }}>{label}</Txt>
      {btn('minus', less, onLess, lowest)}
      <Txt weight={700} style={{ minWidth: 92, textAlign: 'center' }}>{value}</Txt>
      {btn('plus', more, onMore)}
    </View>
  );
}
const s = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 11, minHeight: 56 },
  flash: { borderWidth: 2.5, borderRadius: 14, padding: 12, overflow: 'hidden' },
  icon: { width: 48, height: 48, borderRadius: 12, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
});
