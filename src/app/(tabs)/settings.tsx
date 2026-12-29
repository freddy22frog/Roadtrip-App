import { type Href, useFocusEffect, useRouter } from 'expo-router';
import { useCallback, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { expo as app } from '../../../app.json';
import { Screen } from '../../components/Screen';
import { Icon, Txt } from '../../components/ui';
import { BRANDS } from '../../domain/places';
import { DRIVE_TIMES, hoursName } from '../../domain/setup';
import { monthDay, weekday } from '../../domain/time';
import { describe } from '../../domain/vehicle';
import { useChoices } from '../../explore';
import { getKey, type KeyName } from '../../services/keys';
import { load } from '../../services/store';
import { useTheme, useThemeMode } from '../../theme';
import { useTrip } from '../../trip';

const KEYS: [KeyName, string][] = [['tomtom', 'TomTom'], ['eia', 'EIA'], ['here', 'HERE'], ['google', 'Google']];
const count = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

export default function Settings() {
  const { vehicles } = useTrip();
  const [{ stars, members, rewards, adults, children, maxDriveHours, driveTime }] = useChoices();
  const { mode } = useThemeMode();
  const [keys, setKeys] = useState<string | null>(null);
  const [made, setMade] = useState<number | null>(null);
  // Both can change on the screens this one opens
  useFocusEffect(useCallback(() => {
    let live = true;
    void Promise.all(KEYS.map(([k]) => getKey(k))).then((all) => { if (live) setKeys(KEYS.filter((_, i) => all[i]).map(([, n]) => n).join(', ')); }).catch(() => {});
    void load<number>('backupMade').then((x) => { if (live) setMade(x); });
    return () => { live = false; };
  }, []));
  const zone = Intl.DateTimeFormat().resolvedOptions().timeZone;
  const joined = [...BRANDS.filter((b) => members.includes(b.name)).map((b) => b.name), ...rewards].join(', ');
  return (
    <Screen title="Settings" tab>
      <Group title="Your defaults">
        <Row to="/vehicles" name="Vehicle" now={`${vehicles[0].name}, ${describe(vehicles[0])}`} />
        <Row to="/settings/gas" name="Gas brands and memberships" now={`Favorites: ${stars.join(', ') || 'none'}. Memberships: ${joined || 'none'}`} />
        <Row to="/settings/driving" name="Driving habits" now={`${maxDriveHours ? `Up to ${hoursName(maxDriveHours)} a day` : 'No daily limit'}, ${DRIVE_TIMES.find((d) => d.id === driveTime)!.name.toLowerCase()}`} />
        <Row to="/settings/travelers" name="Travelers" now={`${count(adults, 'adult', 'adults')}${children ? `, ${count(children, 'child', 'children')}` : ''}, for hotel rates`} />
        <Row to="/settings/display" name="Display" now={{ auto: 'Matches phone', day: 'Day', night: 'Night' }[mode]} />
      </Group>
      <Group title="Connections">
        <Row to="/settings/keys" name="Google, traffic and gas price keys" now={keys === null ? '' : keys || 'None added'} />
        <Row to="/settings/backup" name="Backup and restore" now={made ? `Last made ${weekday(made, zone)}, ${monthDay(made, zone)}` : 'No backup made yet'} />
      </Group>
      <Group title="About">
        <Row to="/settings/colors" name="Risk colors" now="What each color means" />
        <Row to="/settings/about" name="Data sources and privacy" />
        <Row to="/settings/tests" name="Test connections" />
        <Row to="/onboarding" name="Replay setup" now="The welcome walkthrough and first choices" />
      </Group>
      <Txt size={14} muted style={{ textAlign: 'center' }}>{`Road Trip version ${app.version} (build ${app.android.versionCode})`}</Txt>
    </Screen>
  );
}

function Group({ title, children }: { title: string; children: React.ReactNode }) {
  const t = useTheme();
  return <View><Txt size={15} weight={700} color={t.act} accessibilityRole="header">{title}</Txt>{children}</View>;
}

function Row({ to, name, now }: { to: Href; name: string; now?: string }) {
  const t = useTheme();
  const router = useRouter();
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={now ? `${name}: ${now}` : name} onPress={() => router.push(to)} style={({ pressed }) => [s.row, { borderColor: t.line, backgroundColor: pressed ? t.raise : undefined }]}>
      <View style={{ flex: 1 }}><Txt size={17} weight={700}>{name}</Txt>{now ? <Txt size={14} muted numberOfLines={2}>{now}</Txt> : null}</View>
      <Icon name="next" size={20} color={t.mut} />
    </Pressable>
  );
}
const s = StyleSheet.create({ row: { flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 60, paddingVertical: 9, borderBottomWidth: 1 } });
