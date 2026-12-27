import { View } from 'react-native';
import { Screen } from '../../components/Screen';
import { Chip } from '../../components/ui';
import { useThemeMode } from '../../theme';

export default function Display() {
  const { mode, setMode } = useThemeMode();
  return (
    <Screen title="Display">
      <View style={{ flexDirection: 'row', gap: 8 }}>
        <Chip grow label="Match phone" on={mode === 'auto'} onPress={() => setMode('auto')} />
        <Chip grow label="Day" on={mode === 'day'} onPress={() => setMode('day')} />
        <Chip grow label="Night" on={mode === 'night'} onPress={() => setMode('night')} />
      </View>
    </Screen>
  );
}
