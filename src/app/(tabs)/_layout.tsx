import { Tabs } from 'expo-router/js-tabs';
import { Icon, Txt } from '../../components/ui';
import { useTheme } from '../../theme';

const TABS = [['index', 'Trip', 'route'], ['explore', 'Explore', 'explore'], ['trips', 'My trips', 'trips'], ['settings', 'Settings', 'gear']] as const;

export default function TabsLayout() {
  const t = useTheme();
  return (
    <Tabs screenOptions={{
      headerShown: false, tabBarActiveTintColor: t.act, tabBarInactiveTintColor: t.mut,
      tabBarStyle: { backgroundColor: t.sheet, borderTopColor: t.line }, sceneStyle: { backgroundColor: t.sheet },
    }}>
      {TABS.map(([name, title, icon]) => (
        <Tabs.Screen key={name} name={name} options={{
          title,
          tabBarIcon: ({ color }) => <Icon name={icon} color={String(color)} />,
          tabBarLabel: ({ color }) => <Txt size={13} weight={600} color={String(color)} maxFontSizeMultiplier={1.3}>{title}</Txt>,
        }} />
      ))}
    </Tabs>
  );
}
