import { Pressable, StyleSheet, View } from 'react-native';
import { GRADES, type Grade } from '../../domain/fuelAreas';
import type { Choices } from '../../explore';
import { Sheet } from '../Sheet';
import { Btn, Chip, Icon, Txt } from '../ui';
import { SwitchRow } from './parts';

const LEFT = [[0.25, '1/4'], [0.5, '1/2'], [0.75, '3/4'], [1, 'Full']] as const;

export function Filters({ choices, large, grade, ev, left, range, onLeft, onChange, onBrands, onClose }: {
  choices: Choices; large: boolean; grade: Grade; ev: boolean; left: number | null; range: number;
  onLeft: (v: number | null) => void; onChange: (c: Partial<Choices>) => void; onBrands: () => void; onClose: () => void;
}) {
  return (
    <Sheet title="Filters" onClose={onClose}>
      {ev ? null : (
        <View>
          <SwitchRow label="Truck stops only" value={choices.truckStops} onChange={(v) => onChange({ truckStops: v })} />
          <SwitchRow label="Favorite brands only" note={choices.stars.length ? choices.stars.join(', ') : 'None chosen yet'} value={choices.onlyStars} onChange={(v) => onChange({ onlyStars: v })} />
          <SwitchRow label="Large vehicle" note="Only places with truck access listed" value={large} onChange={(v) => onChange({ large: v })} />
        </View>
      )}
      <View style={{ gap: 6 }}>
        <Txt weight={700}>{`${ev ? 'Charge' : 'Fuel'} left`}</Txt>
        <Txt size={14} muted>{left === null ? `Marks what's past your range on this ${ev ? 'charge' : 'tank'}.` : `About ${Math.round(left * range)} miles. Tap again to clear.`}</Txt>
        <View style={s.chips}>{LEFT.map(([v, l]) => <Chip key={l} grow label={l} on={left === v} onPress={() => onLeft(left === v ? null : v)} />)}</View>
      </View>
      {ev ? null : (
        <>
          <View style={{ gap: 6 }}>
            <Txt weight={700}>Fuel grade</Txt>
            <View style={s.chips}>{GRADES.map((g) => <Chip key={g.id} grow label={g.name} on={g.id === grade} onPress={() => onChange({ grade: g.id })} />)}</View>
          </View>
          <Pressable accessibilityRole="button" onPress={onBrands} style={({ pressed }) => [s.link, { opacity: pressed ? 0.6 : 1 }]}>
            <View style={{ flex: 1 }}><Txt weight={700}>Favorite brands and memberships</Txt><Txt size={14} muted>In Settings</Txt></View>
            <Icon name="next" size={20} />
          </Pressable>
        </>
      )}
      <Btn label="Done" onPress={onClose} />
    </Sheet>
  );
}
const s = StyleSheet.create({ chips: { flexDirection: 'row', gap: 8 }, link: { flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 56 } });
