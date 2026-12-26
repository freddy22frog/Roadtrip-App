import { StyleSheet, View } from 'react-native';
import { clock } from '../domain/time';
import type { Piece } from '../domain/types';
import { useTheme } from '../theme';
import { RiskIcon, Txt } from './ui';

export function Pin({ piece }: { piece: Piece }) {
  const t = useTheme();
  const { temp } = piece.conditions;
  return (
    <View collapsable={false} style={[s.pin, { backgroundColor: t.sheet, borderColor: t.ink }]}>
      <View style={s.row}>
        <RiskIcon level={piece.risk.level} size={15} />
        <Txt size={15} weight={700} maxFontSizeMultiplier={1.2}>{temp === null ? '--' : `${Math.round(temp)}°`}</Txt>
      </View>
      <Txt size={12} maxFontSizeMultiplier={1.2}>{clock(piece.eta, piece.timeZone)}</Txt>
    </View>
  );
}
const s = StyleSheet.create({
  pin: { borderWidth: 1.300, borderRadius: 9, paddingHorizontal: 7, paddingVertical: 3, alignItems: 'center' },
  row: { flexDirection: 'row', alignItems: 'center', gap: 4 },
});
