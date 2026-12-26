import * as SecureStore from 'expo-secure-store';
import { createContext, type ReactNode, useContext, useEffect, useMemo, useState } from 'react';
import { useColorScheme } from 'react-native';
import type { RiskLevel } from './domain/types';

const day = {
  night: false,
  sheet: '#fbfcfb', raise: '#eef2f1', ink: '#12242c', mut: '#50636b', line: '#cfd9d8', act: '#1d4f9c', onAct: '#ffffff',
  risk: ['#3f9d6a', '#efc22f', '#ee7a1c', '#c8202f'], riskSoft: ['#e0f0e6', '#fbf0c6', '#fde2cb', '#f8d8d9'],
  unknown: '#8a989d', unknownSoft: '#e3e8e8', halo: '#fbfcfb', border: '#8fa3a2',
  map: 'https://tiles.openfreemap.org/styles/liberty',
};
const night: typeof day = {
  night: true,
  sheet: '#15212a', raise: '#1f2e38', ink: '#e6edee', mut: '#9fb0b6', line: '#2e404b', act: '#8ab6f5', onAct: '#0b1a2e',
  risk: ['#46a874', '#e8bd35', '#f0852f', '#e0404a'], riskSoft: ['#173528', '#3b3413', '#432a16', '#451d23'],
  unknown: '#7d8d94', unknownSoft: '#2a3942', halo: '#15212a', border: '#54707a',
  map: 'https://tiles.openfreemap.org/styles/dark',
};
export type Theme = typeof day;
export type ThemeMode = 'auto' | 'day' | 'night';

export const riskColor = (t: Theme, l: RiskLevel) => (l === null ? t.unknown : t.risk[l]);
export const riskSoft = (t: Theme, l: RiskLevel) => (l === null ? t.unknownSoft : t.riskSoft[l]);

const Ctx = createContext<{ theme: Theme; mode: ThemeMode; setMode: (m: ThemeMode) => void }>({ theme: day, mode: 'auto', setMode: () => {} });

export function ThemeProvider({ children }: { children: ReactNode }) {
  const system = useColorScheme();
  const [mode, set] = useState<ThemeMode>('auto');
  useEffect(() => {
    SecureStore.getItemAsync('theme')
      .then((m) => { if (m === 'day' || m === 'night') set(m); })
      .catch(() => {});
  }, []);
  const value = useMemo(() => ({
    theme: mode === 'night' || (mode === 'auto' && system === 'dark') ? night : day,
    mode,
    setMode: (m: ThemeMode) => {
      set(m);
      SecureStore.setItemAsync('theme', m).catch(() => {});
    },
  }), [mode, system]);
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}
export const useTheme = () => useContext(Ctx).theme;
export const useThemeMode = () => useContext(Ctx);
