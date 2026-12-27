import { View } from 'react-native';
import { Stepper } from '../../components/explore/parts';
import { Screen } from '../../components/Screen';
import { Txt } from '../../components/ui';
import { useChoices } from '../../explore';

export default function Travelers() {
  const [{ adults, children }, choose] = useChoices();
  return (
    <Screen title="Travelers">
      <Txt muted>Used when you check hotel rates. You can still change it there.</Txt>
      <View>
        <Stepper label="Adults" value={String(adults)} less="Fewer adults" more="More adults" lowest={adults <= 1} onLess={() => choose({ adults: adults - 1 })} onMore={() => choose({ adults: Math.min(16, adults + 1) })} />
        <Stepper label="Children" value={String(children)} less="Fewer children" more="More children" lowest={children <= 0} onLess={() => choose({ children: children - 1 })} onMore={() => choose({ children: Math.min(10, children + 1) })} />
      </View>
    </Screen>
  );
}
