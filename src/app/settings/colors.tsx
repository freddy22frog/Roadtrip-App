import { View } from 'react-native';
import { Screen } from '../../components/Screen';
import { levelName, RiskIcon, Txt } from '../../components/ui';
import type { RiskLevel } from '../../domain/types';

export default function Colors() {
  return (
    <Screen title="Risk colors">
      <Txt muted>The route is colored by the forecast for when you&apos;d reach each part.</Txt>
      {([0, 1, 2, 3, null] as RiskLevel[]).map((l) => (
        <View key={String(l)} style={{ flexDirection: 'row', gap: 12, alignItems: 'center' }}><RiskIcon level={l} size={24} /><Txt size={17}>{l === null ? 'Unknown, no complete forecast' : levelName(l)}</Txt></View>
      ))}
    </Screen>
  );
}
