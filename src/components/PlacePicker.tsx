import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, FlatList, KeyboardAvoidingView, Modal, Pressable, StyleSheet, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import type { Place } from '../domain/types';
import { explain } from '../services/http';
import { placeHere, WHERE_PROBLEM, whereAmI } from '../services/location';
import { searchPlaces } from '../services/places';
import { useTheme } from '../theme';
import { Btn, IconBtn, Notice, Txt } from './ui';

type Answer = { q: string; places: Place[]; error: string | null };

export function PlacePicker({ title, here, onPick, onClose }: { title: string; here?: boolean; onPick: (p: Place) => void; onClose: () => void }) {
  const t = useTheme();
  const inset = useSafeAreaInsets();
  const [text, setText] = useState('');
  const [answer, setAnswer] = useState<Answer | null>(null);
  const [locating, setLocating] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const q = text.trim();
  // A slow answer must not change the trip after this closes
  const shown = useRef(true);
  useEffect(() => { shown.current = true; return () => { shown.current = false; }; }, []);
  const locate = async () => {
    setLocating(true);
    setProblem(null);
    const w = await whereAmI();
    if (!shown.current) return;
    setLocating(false);
    const place = 'at' in w ? placeHere(w.at) : null;
    if (place) onPick(place);
    else setProblem('problem' in w ? WHERE_PROBLEM[w.problem] : "You're outside the US and Canada, so routes can't start here.");
  };

  useEffect(() => {
    if (q.length < 2) return;
    const ctl = new AbortController();
    const timer = setTimeout(async () => {
      try {
        const places = await searchPlaces(q, ctl.signal);
        if (!ctl.signal.aborted) setAnswer({ q, places, error: null });
      } catch (e) {
        if (!ctl.signal.aborted) setAnswer({ q, places: [], error: explain(e) });
      }
    }, 350);
    return () => { clearTimeout(timer); ctl.abort(); };
  }, [q]);

  const active = q.length >= 2;
  const waiting = active && answer?.q !== q;
  return (
    <Modal visible animationType="slide" onRequestClose={onClose} statusBarTranslucent navigationBarTranslucent>
      <KeyboardAvoidingView behavior="padding" style={{ flex: 1, backgroundColor: t.sheet, paddingTop: inset.top + 12 }}>
        <View style={s.head}>
          <Txt size={22} weight={800} style={{ flex: 1 }} accessibilityRole="header">{title}</Txt>
          <IconBtn name="close" label="Close" onPress={onClose} />
        </View>
        <TextInput
          autoFocus autoCorrect={false} value={text} onChangeText={setText}
          accessibilityLabel="City or town" placeholder="City or town, like Moab, UT" placeholderTextColor={t.mut}
          style={[s.input, { color: t.ink, borderColor: t.line, backgroundColor: t.raise }]}
        />
        {here ? (
          <View style={{ paddingHorizontal: 16, paddingTop: 12, gap: 8 }}>
            <Btn quiet busy={locating} icon="locate" label={locating ? 'Finding your location' : 'Use my location'} onPress={() => void locate()} />
            {problem ? <Notice level={2}>{problem}</Notice> : <Txt size={14} muted>This spot is saved as the trip&apos;s start, and is included if you share the trip.</Txt>}
          </View>
        ) : null}
        <FlatList
          data={active && answer ? answer.places : []}
          keyExtractor={(p) => `${p.lat},${p.lng}`}
          keyboardShouldPersistTaps="handled"
          contentContainerStyle={{ padding: 16, paddingBottom: inset.bottom + 16 }}
          ListHeaderComponent={waiting ? <ActivityIndicator color={t.act} style={{ padding: 12 }} /> : undefined}
          ListEmptyComponent={!active || waiting ? undefined : answer?.error ? <Notice level={2}>{answer.error}</Notice>
            : <Txt muted>{`No US or Canadian town matches "${q}". Check the spelling, or search by town name only.`}</Txt>}
          renderItem={({ item }) => (
            <Pressable accessibilityRole="button" onPress={() => onPick(item)}
              style={({ pressed }) => [s.item, { borderColor: t.line, backgroundColor: pressed ? t.raise : undefined }]}>
              <Txt size={17} weight={700}>{item.name}</Txt>
              <Txt size={15} muted>{item.region}</Txt>
            </Pressable>
          )}
        />
      </KeyboardAvoidingView>
    </Modal>
  );
}
const s = StyleSheet.create({
  head: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 16, paddingBottom: 12 },
  input: { marginHorizontal: 16, height: 54, borderRadius: 12, borderWidth: 1, paddingHorizontal: 14, fontSize: 18, fontFamily: 'Overpass_600SemiBold' },
  item: { paddingVertical: 12, borderBottomWidth: 1, minHeight: 60, justifyContent: 'center' },
});
