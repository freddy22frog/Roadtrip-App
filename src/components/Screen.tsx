import { useRouter } from 'expo-router';
import type { ReactNode } from 'react';
import { KeyboardAvoidingView, ScrollView, StyleSheet, TextInput, type TextInputProps, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTheme } from '../theme';
import { IconBtn, Txt } from './ui';

export function useBack() {
  const router = useRouter();
  return () => (router.canGoBack() ? router.back() : router.replace('/'));
}

/** `tab` is for the bottom tabs, which have no Back button and already sit above Android's buttons */
export function Screen({ title, children, footer, tab, action }: { title: string; children: ReactNode; footer?: ReactNode; tab?: boolean; action?: ReactNode }) {
  const t = useTheme();
  const inset = useSafeAreaInsets();
  const back = useBack();
  return (
    // The keyboard view sets its own bottom padding, so the space for Android's buttons goes inside it
    <KeyboardAvoidingView behavior="padding" style={{ flex: 1, backgroundColor: t.sheet }}>
      <View style={{ flex: 1, paddingTop: inset.top + 8, paddingBottom: tab ? 0 : inset.bottom }}>
      <View style={s.head}>
        {tab ? null : <IconBtn name="back" label="Back" onPress={back} />}
        <Txt size={22} weight={800} accessibilityRole="header" style={{ flex: 1 }}>{title}</Txt>
        {action}
      </View>
      <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={s.body}>{children}</ScrollView>
      {footer ? <View style={[s.foot, { borderColor: t.line }]}>{footer}</View> : null}
      </View>
    </KeyboardAvoidingView>
  );
}

export function Input({ label, ...rest }: TextInputProps & { label: string }) {
  const t = useTheme();
  return (
    <View style={{ gap: 4, flex: 1 }}>
      <Txt size={14} muted>{label}</Txt>
      <TextInput accessibilityLabel={label} placeholderTextColor={t.mut} {...rest}
        style={[s.input, { color: t.ink, borderColor: t.line, backgroundColor: t.raise }]} />
    </View>
  );
}
const s = StyleSheet.create({
  head: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 16, paddingBottom: 8 },
  body: { padding: 16, gap: 20, paddingBottom: 32 },
  foot: { padding: 12, borderTopWidth: 1 },
  input: { minHeight: 50, borderRadius: 12, borderWidth: 1, paddingHorizontal: 12, fontSize: 16, fontFamily: 'Overpass_600SemiBold' },
});
