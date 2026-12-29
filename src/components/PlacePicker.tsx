import { useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, FlatList, Keyboard, KeyboardAvoidingView, Modal, Pressable, StyleSheet, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { completeAddress, looksLikeAddress } from '../domain/address';
import { expired, googlePick } from '../domain/googlePlaces';
import { newId } from '../domain/trips';
import { googlePosition, googleSuggest, type Suggestion } from '../services/google';
import { getKey } from '../services/keys';
import { distanceMi } from '../domain/geo';
import { explain } from '../services/http';
import { placeHere, WHERE_PROBLEM, whereAmI } from '../services/location';
import { type Found, MIN_QUERY, pinAt, savedTowns, searchPlaces, withTimeZone } from '../services/places';
import type { LngLat, Place } from '../domain/types';
import { load, save } from '../services/store';
import { useTheme } from '../theme';
import { useTrip } from '../trip';
import { PickMap } from './PickMap';
import { Btn, IconBtn, Notice, Txt } from './ui';

const nowSec = () => Math.floor(Date.now() / 1000);

/** Places picked before, newest first. They stay on this phone. */
const RECENT = 'recent';
const sameSpot = (a: Place, b: Place) => a.lat === b.lat && a.lng === b.lng;

type Answer = { q: string; submit: boolean; places: Found[]; note: string | null; error: string | null };

export function PlacePicker({ title, here, near, onPick, onClose }: {
  title: string; here?: boolean;
  /** Matches near here are listed first */
  near?: Place | null;
  onPick: (p: Place) => void; onClose: () => void;
}) {
  const t = useTheme();
  const inset = useSafeAreaInsets();
  const [text, setText] = useState('');
  const [answer, setAnswer] = useState<Answer | null>(null);
  const [locating, setLocating] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const q = text.trim();
  /** The map is showing in place of the search. Holds what's at its middle. */
  const [map, setMap] = useState<{ start: LngLat; zoom: number; at: LngLat; z: number } | null>(null);
  const { from } = useTrip().plan;
  const openMap = () => {
    const start = near ?? from;
    const at: LngLat = start ? [start.lng, start.lat] : [-98.5, 39.5];
    const zoom = start ? 10 : 3;
    Keyboard.dismiss();
    setMap({ start: at, zoom, at, z: zoom });
  };
  // Zoomed far out, the middle of the screen is only a guess
  const close = !!map && map.z >= 8;
  const pin = map ? pinAt(map.at) : null;
  /** The text the search key was last pressed on */
  const [sent, setSent] = useState('');
  const submit = sent === q;
  const [picking, setPicking] = useState(false);
  const [lng, lat] = [near?.lng, near?.lat];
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

  // With a services key in Settings, Google suggests places. The free search takes over if it can't.
  const [google, setGoogle] = useState<string | null>(null);
  useEffect(() => { void getKey('google').then((k) => { if (shown.current) setGoogle(k); }); }, []);
  const session = useRef('');
  const [suggested, setSuggested] = useState<{ q: string; list: Suggestion[]; failed: unknown } | null>(null);
  const useGoogle = !!google && suggested?.failed == null;
  useEffect(() => {
    if (!google || q.length < MIN_QUERY) return;
    const ctl = new AbortController();
    // A longer pause than the free search, since each of these counts toward a daily limit
    const timer = setTimeout(async () => {
      session.current ||= newId();
      try {
        const list = await googleSuggest(q, lng === undefined || lat === undefined ? null : [lng, lat], session.current, google, ctl.signal);
        if (!ctl.signal.aborted) setSuggested({ q, list, failed: null });
      } catch (e) {
        if (!ctl.signal.aborted) setSuggested({ q, list: [], failed: e });
      }
    }, 600);
    return () => { clearTimeout(timer); ctl.abort(); };
  }, [google, q, lng, lat]);
  const chooseSuggestion = async (s: Suggestion) => {
    if (picking || !google) return;
    setPicking(true);
    setProblem(null);
    try {
      const at = await googlePosition(s.placeId, google, session.current);
      session.current = '';
      const found = googlePick(q, s.placeId, at, nowSec());
      if (!found) throw new Error('outside');
      const place = await withTimeZone({ ...found, detail: found.region });
      void save(RECENT, [place, ...recent.filter((x) => !sameSpot(x, place))].slice(0, 5)).catch(() => {});
      if (shown.current) onPick(place);
    } catch (e) {
      if (!shown.current) return;
      setPicking(false);
      setProblem(e instanceof Error && e.message === 'outside' ? 'Routes only cover the US and Canada.' : explain(e));
    }
  };

  useEffect(() => {
    if (useGoogle || q.length < MIN_QUERY) return;
    const ctl = new AbortController();
    // Waits for a pause in typing, to keep requests to the free server few
    const timer = setTimeout(async () => {
      try {
        const r = await searchPlaces(q, { near: lng === undefined || lat === undefined ? null : [lng, lat], submit, signal: ctl.signal });
        if (!ctl.signal.aborted) setAnswer({ q, submit, ...r, error: null });
      } catch (e) {
        if (!ctl.signal.aborted) setAnswer({ q, submit, places: [], note: null, error: explain(e) });
      }
    }, submit ? 0 : 350);
    return () => { clearTimeout(timer); ctl.abort(); };
  }, [useGoogle, q, submit, lng, lat]);

  // A finished address is looked up after a longer pause, without needing the search key
  useEffect(() => {
    if (!completeAddress(q)) return;
    const timer = setTimeout(() => setSent(q), 1200);
    return () => clearTimeout(timer);
  }, [q]);

  const [recent, setRecent] = useState<Place[]>([]);
  useEffect(() => { void load<Place[]>(RECENT).then((l) => { if (shown.current && Array.isArray(l)) setRecent(l.filter((x) => !expired(x, nowSec()))); }); }, []);
  // Towns in the app answer at once, while the services are asked
  const local = useMemo(() => (q.length >= 2 && !looksLikeAddress(q) ? savedTowns(q) : []), [q]);

  const active = q.length >= MIN_QUERY;
  const waiting = active && (useGoogle ? suggested?.q !== q : answer?.q !== q || answer.submit !== submit);
  const suggestions = active && useGoogle && suggested ? suggested.list : null;
  const results: (Found | Place)[] = !q ? recent : answer?.q === q ? answer.places : local.length ? local : active ? answer?.places ?? [] : [];
  const choose = async (p: Found | Place) => {
    if (picking) return;
    setPicking(true);
    const place = recent.includes(p) ? p : await withTimeZone(p as Found);
    void save(RECENT, [place, ...recent.filter((x) => !sameSpot(x, place))].slice(0, 5)).catch(() => {});
    if (shown.current) onPick(place);
  };
  return (
    <Modal visible animationType="slide" onRequestClose={map ? () => setMap(null) : onClose} statusBarTranslucent navigationBarTranslucent>
      {map ? (
        <View style={{ flex: 1, backgroundColor: t.sheet, paddingTop: inset.top + 12 }}>
          <View style={s.head}>
            <IconBtn name="back" label="Back to search" onPress={() => setMap(null)} />
            <Txt size={22} weight={800} style={{ flex: 1 }} accessibilityRole="header">{title}</Txt>
          </View>
          <View style={{ flex: 1 }}>
            <PickMap theme={t} center={map.start} zoom={map.zoom} onMove={(at, z) => setMap((m) => m && { ...m, at, z })} />
            <View pointerEvents="none" style={s.middle}><View style={[s.ring, { borderColor: t.act }]}><View style={[s.dot, { backgroundColor: t.ink }]} /></View></View>
          </View>
          <View style={{ padding: 16, paddingBottom: inset.bottom + 16, gap: 10 }}>
            <Txt weight={700} accessibilityLiveRegion="polite">{!close ? 'Zoom in, then put the circle on the spot' : pin ? `${pin.name}, ${pin.region}` : 'Routes only cover the US and Canada'}</Txt>
            <Btn label="Use this spot" busy={picking} disabled={!close || !pin} onPress={() => { if (pin) void choose(pin); }} />
          </View>
        </View>
      ) : (
      <KeyboardAvoidingView behavior="padding" style={{ flex: 1, backgroundColor: t.sheet, paddingTop: inset.top + 12 }}>
        <View style={s.head}>
          <Txt size={22} weight={800} style={{ flex: 1 }} accessibilityRole="header">{title}</Txt>
          <IconBtn name="close" label="Close" onPress={onClose} />
        </View>
        <View style={[s.input, { borderColor: t.line, backgroundColor: t.raise }]}>
          <TextInput
            autoFocus autoCorrect={false} value={text} onChangeText={setText}
            returnKeyType="search" onSubmitEditing={() => setSent(q)} submitBehavior="submit"
            accessibilityLabel="Address, city or place" placeholder="Address, city or place" placeholderTextColor={t.mut}
            style={[s.text, { color: t.ink }]}
          />
          {waiting || picking ? <ActivityIndicator color={t.act} accessibilityLabel="Searching" /> : null}
          {text ? <IconBtn name="close" label="Clear" onPress={() => setText('')} /> : null}
        </View>
        <View style={{ paddingHorizontal: 16, paddingTop: 12 }}>
          <Btn quiet icon="route" label="Choose on map" onPress={openMap} />
        </View>
        {here ? (
          <View style={{ paddingHorizontal: 16, paddingTop: 12, gap: 8 }}>
            <Btn quiet busy={locating} icon="locate" label={locating ? 'Finding your location' : 'Use my location'} onPress={() => void locate()} />
            {problem ? <Notice level={2}>{problem}</Notice> : <Txt size={14} muted>This spot is saved as the trip&apos;s start, and is included if you share the trip.</Txt>}
          </View>
        ) : null}
        {problem && !here ? <View style={{ paddingHorizontal: 16, paddingTop: 12 }}><Notice level={2}>{problem}</Notice></View> : null}
        {suggestions ? (
          <FlatList
            data={suggestions}
            keyExtractor={(x) => x.placeId}
            keyboardShouldPersistTaps="handled"
            contentContainerStyle={{ padding: 16, paddingBottom: inset.bottom + 16 }}
            ListEmptyComponent={waiting ? undefined : <Txt muted>{`Nothing in the US or Canada matches "${q}".`}</Txt>}
            ListFooterComponent={<Txt size={13} muted style={{ paddingTop: 12 }}>Google Maps</Txt>}
            renderItem={({ item }) => (
              <Pressable accessibilityRole="button" onPress={() => void chooseSuggestion(item)}
                style={({ pressed }) => [s.item, { borderColor: t.line, backgroundColor: pressed ? t.raise : undefined }]}>
                <View style={{ flex: 1 }}>
                  <Txt size={17} weight={700}>{item.main}</Txt>
                  {item.secondary ? <Txt size={15} muted>{item.secondary}</Txt> : null}
                </View>
              </Pressable>
            )}
          />
        ) : <FlatList
          data={results}
          keyExtractor={(p, i) => `${p.lat},${p.lng},${i}`}
          keyboardShouldPersistTaps="handled"
          contentContainerStyle={{ padding: 16, paddingBottom: inset.bottom + 16 }}
          ListHeaderComponent={google && suggested?.failed != null ? <Notice level={null}>{`${explain(suggested.failed)} Using the free search instead.`}</Notice> : !q ? (recent.length ? <Txt size={15} weight={700} muted>Recent</Txt> : undefined)
            : answer?.q === q && answer.note ? <Notice level={null}>{answer.note}</Notice> : undefined}
          ListEmptyComponent={!active || waiting ? undefined : answer?.error ? <Notice level={2}>{answer.error}</Notice>
            : <Txt muted>{`Nothing in the US or Canada matches "${q}". Check the spelling, or add the town and state.`}</Txt>}
          ListFooterComponent={active ? <Txt size={13} muted style={{ paddingTop: 12 }}>Search by Open-Meteo, Photon and the US Census. Map data © OpenStreetMap.</Txt> : undefined}
          renderItem={({ item }) => {
            const detail = item.detail ?? item.region;
            return (
              <Pressable accessibilityRole="button" onPress={() => void choose(item)}
                style={({ pressed }) => [s.item, { borderColor: t.line, backgroundColor: pressed ? t.raise : undefined }]}>
                <View style={{ flex: 1 }}>
                  <Txt size={17} weight={700}>{item.name}</Txt>
                  {detail ? <Txt size={15} muted>{detail}</Txt> : null}
                </View>
                {near ? <Txt size={14} muted>{`${Math.round(distanceMi([near.lng, near.lat], [item.lng, item.lat]))} mi from start`}</Txt> : null}
              </Pressable>
            );
          }}
        />}
      </KeyboardAvoidingView>
      )}
    </Modal>
  );
}
const s = StyleSheet.create({
  head: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 16, paddingBottom: 12 },
  input: { marginHorizontal: 16, minHeight: 54, borderRadius: 12, borderWidth: 1, paddingLeft: 14, paddingRight: 3, flexDirection: 'row', alignItems: 'center', gap: 8 },
  text: { flex: 1, height: 52, fontSize: 18, fontFamily: 'Overpass_600SemiBold' },
  middle: { position: 'absolute', top: 0, right: 0, bottom: 0, left: 0, alignItems: 'center', justifyContent: 'center' },
  ring: { width: 40, height: 40, borderRadius: 20, borderWidth: 4, alignItems: 'center', justifyContent: 'center' },
  dot: { width: 6, height: 6, borderRadius: 3 },
  item: { paddingVertical: 12, borderBottomWidth: 1, minHeight: 60, flexDirection: 'row', alignItems: 'center', gap: 10 },
});
