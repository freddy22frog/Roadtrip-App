import { Overpass_400Regular } from '@expo-google-fonts/overpass/400Regular';
import { Overpass_600SemiBold } from '@expo-google-fonts/overpass/600SemiBold';
import { Overpass_700Bold } from '@expo-google-fonts/overpass/700Bold';
import { Overpass_800ExtraBold } from '@expo-google-fonts/overpass/800ExtraBold';
import { useFonts } from 'expo-font';
import { NavigationBar } from 'expo-navigation-bar';
import { Stack, usePathname, useRouter } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { useEffect, useState } from 'react';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { needsFirstRun } from '../services/firstRun';
import { TripProvider } from '../trip';
import { ThemeProvider, useTheme } from '../theme';

SplashScreen.preventAutoHideAsync().catch(() => {});

function Screens({ firstRun }: { firstRun: boolean }) {
  const t = useTheme();
  const router = useRouter();
  const [opening] = useState(usePathname());
  useEffect(() => {
    // A shared trip file that opened the app is shown first
    if (firstRun && opening === '/') router.replace('/onboarding');
  }, [firstRun, opening, router]);
  return (
    <>
      <StatusBar style={t.night ? 'light' : 'dark'} />
      <NavigationBar style={t.night ? 'light' : 'dark'} />
      <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: t.sheet } }} />
    </>
  );
}

export default function Layout() {
  const [ready, failed] = useFonts({ Overpass_400Regular, Overpass_600SemiBold, Overpass_700Bold, Overpass_800ExtraBold });
  const [firstRun, setFirstRun] = useState<boolean | null>(null);
  useEffect(() => { needsFirstRun().then(setFirstRun, () => setFirstRun(false)); }, []);
  const loaded = (ready || !!failed) && firstRun !== null;
  useEffect(() => {
    if (loaded) SplashScreen.hideAsync().catch(() => {});
  }, [loaded]);
  if (!loaded) return null;
  return (
    <SafeAreaProvider>
      <ThemeProvider><TripProvider><Screens firstRun={firstRun} /></TripProvider></ThemeProvider>
    </SafeAreaProvider>
  );
}
