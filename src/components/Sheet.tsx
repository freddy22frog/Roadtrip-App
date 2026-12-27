import type { ReactNode } from 'react';
import { Modal, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTheme } from '../theme';
import { IconBtn, Txt } from './ui';

/** A panel that slides over the bottom of the screen */
export function Sheet({ title, onClose, children }: { title: string; onClose: () => void; children: ReactNode }) {
  const t = useTheme();
  const inset = useSafeAreaInsets();
  return (
    <Modal visible transparent animationType="fade" onRequestClose={onClose} statusBarTranslucent navigationBarTranslucent>
      <View style={{ flex: 1, justifyContent: 'flex-end', paddingTop: inset.top + 24 }}>
        <Pressable accessibilityLabel="Close" style={[StyleSheet.absoluteFill, { backgroundColor: '#0009' }]} onPress={onClose} />
        <View style={[s.panel, { backgroundColor: t.sheet }]}>
          <View style={s.head}>
            <Txt size={22} weight={800} style={{ flex: 1 }} accessibilityRole="header">{title}</Txt>
            <IconBtn name="close" label="Close" onPress={onClose} />
          </View>
          <ScrollView contentContainerStyle={{ paddingHorizontal: 16, paddingBottom: inset.bottom + 20, gap: 14 }}>{children}</ScrollView>
        </View>
      </View>
    </Modal>
  );
}
const s = StyleSheet.create({
  panel: { borderTopLeftRadius: 20, borderTopRightRadius: 20, flexShrink: 1 },
  head: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 16, paddingBottom: 12 },
});
