import { View } from 'react-native';
import { Section } from '../../components/checks';
import { Screen } from '../../components/Screen';
import { Choice } from '../../components/setup/Choice';
import { Chip } from '../../components/ui';
import { DRIVE_HOURS, DRIVE_TIMES, hoursName } from '../../domain/setup';
import { useChoices } from '../../explore';

export default function Driving() {
  const [{ maxDriveHours, driveTime }, choose] = useChoices();
  return (
    <Screen title="Driving habits">
      <Section title="Most driving in one day" note="Longer trips suggest where to stop for the night.">
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
          {DRIVE_HOURS.map((h) => <Chip key={h} label={hoursName(h)} on={maxDriveHours === h} onPress={() => choose({ maxDriveHours: h })} />)}
        </View>
      </Section>
      <Section title="When you like to drive" note="Used for the suggested time to leave.">
        {DRIVE_TIMES.map((d) => <Choice key={d.id} label={d.name} note={d.note} on={driveTime === d.id} onPress={() => choose({ driveTime: d.id })} />)}
      </Section>
    </Screen>
  );
}
