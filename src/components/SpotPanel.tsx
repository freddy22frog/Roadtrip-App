import { type ComponentRef, useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, BackHandler, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { distanceMi } from '../domain/geo';
import { googleDirections, googleSearch } from '../domain/links';
import { type FoundPlace, placeName } from '../domain/places';
import { STATE_NAMES } from '../domain/states';
import { bedtime, dayNumber } from '../domain/time';
import { regionAt, townNear } from '../domain/towns';
import { addStop } from '../domain/trips';
import type { LngLat } from '../domain/types';
import { zoneFor } from '../domain/zones';
import { useChoices } from '../explore';
import { explain } from '../services/http';
import { search, type SpotKind, spotQuery } from '../services/overpass';
import { pinAt, withTimeZone } from '../services/places';
import { useTheme } from '../theme';
import { useTrip } from '../trip';
import { useLinks } from './explore/parts';
import { Rates } from './explore/Rates';
import { markOf } from './marks';
import { BAR, Panel } from './Panel';
import { Btn, Chip, IconBtn, Notice, Txt } from './ui';

const KINDS: [SpotKind, string, string][] = [['fuel', 'Gas', 'gas stations'], ['food', 'Food', 'restaurants'], ['stay', 'Stay', 'hotels'], ['restroom', 'Restrooms', 'public restrooms'], ['sights', 'Sights', 'attractions']];
/** Searches made this session, so tapping back and forth doesn't ask the free server again */
const seen = new Map<string, FoundPlace[]>();
const HEAD = 64;

/**
 * What you can do with a spot you held your finger on: a panel you can drag out of the way,
 * with what it finds drawn on the map. `space` is the screen's height and `top` the room to leave above.
 */
export function useSpot(space: number, top: number) {
  const [at, setAt] = useState<LngLat | null>(null);
  const [kind, setKind] = useState<SpotKind | null>(null);
  const [picked, setPicked] = useState<string | null>(null);
  const [dragged, setDragged] = useState<number | null>(null);
  const [result, setResult] = useState<{ key: string; places?: FoundPlace[]; error?: unknown } | null>(null);
  const [tries, setTries] = useState(0);

  const key = at && kind ? `${kind}/${at}` : '';
  useEffect(() => {
    if (!at || !kind) return;
    const have = seen.get(key);
    const ctl = new AbortController();
    void (async () => {
      try {
        const places = have ?? await search(spotQuery(kind, at), ctl.signal);
        seen.set(key, places);
        if (!ctl.signal.aborted) setResult({ key, places });
      } catch (error) {
        if (!ctl.signal.aborted) setResult({ key, error });
      }
    })();
    return () => ctl.abort();
    // The key covers the spot and the kind
  }, [key, tries]); // eslint-disable-line react-hooks/exhaustive-deps
  const found = result?.key === key ? result : null;
  const nearest = at ? found?.places?.map((p) => ({ p, mi: distanceMi(at, p.at) })).sort((a, b) => a.mi - b.mi).slice(0, 8) : undefined;
  const chosen = nearest?.find((x) => x.p.id === picked) ?? null;

  const smallest = BAR + HEAD;
  const usual = Math.round(space * 0.45);
  const presets = [smallest, usual, space - top];
  const height = Math.min(dragged ?? usual, space - top);

  const open = (spot: LngLat | null) => { setAt(spot); setKind(null); setPicked(null); setDragged(null); setResult(null); };
  // Stays the same between redraws: the Trip screen runs it when you leave
  const close = useCallback(() => open(null), []);
  useEffect(() => {
    if (!at) return;
    const sub = BackHandler.addEventListener('hardwareBackPress', () => { if (picked) setPicked(null); else open(null); return true; });
    return () => sub.remove();
  }, [at, picked]);

  return {
    at,
    open,
    close,
    height,
    /** A dot tapped while the panel is out of the way brings it back far enough to read */
    onPickMark: (id: string) => { setPicked(id); if (height < usual) setDragged(usual); },
    map: at ? {
      pin: at,
      marks: nearest?.map((x) => markOf(x.p.id, x.p, picked)) ?? [],
      look: chosen?.p.at ?? null,
      frame: [at, ...(nearest?.map((x) => x.p.at) ?? [])],
    } : null,
    panel: at ? {
      at, kind, setKind: (k: SpotKind) => { setKind(k); setPicked(null); }, found, nearest, chosen, pick: setPicked, height, presets,
      onHeight: setDragged, close, retry: () => { setResult(null); setTries(tries + 1); },
    } : null,
  };
}

export function SpotPanel(p: NonNullable<ReturnType<typeof useSpot>['panel']>) {
  const t = useTheme();
  const trip = useTrip();
  const { go, notice } = useLinks();
  const [choices, choose] = useChoices();
  const [adding, setAdding] = useState(false);
  const [rates, setRates] = useState<{ at: LngLat; hotel: FoundPlace | null } | null>(null);
  const list = useRef<ComponentRef<typeof ScrollView>>(null);
  // The chosen place's buttons are at the top
  const id = p.chosen?.p.id;
  useEffect(() => { list.current?.scrollTo({ y: 0, animated: false }); }, [id]);
  const open = useRef(true);
  useEffect(() => { open.current = true; return () => { open.current = false; }; }, []);
  const [now] = useState(() => Math.floor(Date.now() / 1000));

  const { at, kind, chosen } = p;
  const code = regionAt(at);
  const town = townNear(at, 15);
  const title = chosen ? placeName(chosen.p) : town ? `Near ${town}, ${code}` : code ? `A spot in ${STATE_NAMES[code]?.name ?? code}` : 'This spot';
  const { from, to, stops, depart } = trip.plan;
  const action = from && to ? 'Add stop' : from ? 'Go here' : 'Start here';

  /** Adds a stop, or fills in whichever end of the trip is missing */
  const use = async (spot: LngLat, name?: string) => {
    const pin = pinAt(spot);
    if (adding || !pin) return;
    setAdding(true);
    const place = await withTimeZone({ ...pin, name: name ?? pin.name });
    if (!open.current) return;
    if (from && to) trip.setStops(addStop(from, to, stops, place));
    else if (from) trip.setPlaces(from, place);
    else trip.setPlaces(place, to);
    p.close();
  };

  // Check-in follows the forecast's arrival if the spot is near your route, and the departure day if not
  const rateTown = rates ? townNear(rates.at, 60) : null;
  const rateRegion = rates ? regionAt(rates.at) : null;
  const zone = rates ? zoneFor(rateRegion, rates.at[0]) : 'America/Denver';
  const passing = rates ? trip.options[trip.index]?.timeline.pieces.map((x) => ({ eta: x.eta, d: distanceMi(x.at, rates.at) })).sort((a, b) => a.d - b.d)[0] : undefined;
  const arrive = passing && passing.d < 30 ? passing.eta : 0;
  const night = bedtime(arrive || Math.max(depart, now), zone);
  const canRate = (spot: LngLat) => !!townNear(spot, 60) && !!regionAt(spot);

  const actions = (place: FoundPlace) => (
    <View style={s.row}>
      {place.kind === 'stay' && canRate(place.at) ? <Btn quiet label="Check rates" style={s.act} onPress={() => setRates({ at: place.at, hotel: place })} /> : null}
      <Btn label={action} busy={adding} style={s.act} onPress={() => void use(place.at, placeName(place))} />
      <Btn quiet label="Directions" style={s.act} onPress={() => go(googleDirections(place.at))} />
    </View>
  );
  const away = (mi: number, p2: FoundPlace) => `${mi < 0.1 ? 'Right here' : `${mi.toFixed(1)} mi from your spot`}${p2.type ? `, ${p2.type}` : ''}`;

  return (
    <>
      <Panel label="Spot panel height" height={p.height} presets={p.presets} onChange={p.onHeight} style={[s.panel, { backgroundColor: t.sheet }]} head={
        <View style={s.head}>
          <Txt size={20} weight={800} numberOfLines={1} style={{ flex: 1 }} accessibilityRole="header">{title}</Txt>
          <IconBtn name="close" label="Close spot" onPress={p.close} />
        </View>
      }>
        <ScrollView ref={list} contentContainerStyle={{ paddingHorizontal: 16, paddingBottom: 20, gap: 12 }}>
          {!code ? <Notice level={null}>Routes only cover the US and Canada.</Notice> : (
            <>
              {chosen ? (
                <View style={[s.card, { borderColor: t.act }]}>
                  <Txt size={14} muted>{away(chosen.mi, chosen.p)}</Txt>
                  {actions(chosen.p)}
                </View>
              ) : (
                <View style={s.row}>
                  <Btn busy={adding} label={from && to ? 'Add stop here' : action} style={s.act} onPress={() => void use(at)} />
                  {canRate(at) ? <Btn quiet label="Check rates here" style={s.act} onPress={() => setRates({ at, hotel: null })} /> : null}
                </View>
              )}
              <ScrollView horizontal showsHorizontalScrollIndicator={false} accessibilityLabel="Search around the spot" contentContainerStyle={{ gap: 8 }}>
                {KINDS.map(([k, label]) => <Chip key={k} label={label} on={k === kind} onPress={() => p.setKind(k)} />)}
              </ScrollView>
              {kind && !p.found ? <View style={{ flexDirection: 'row', gap: 10, alignItems: 'center' }}><ActivityIndicator color={t.act} /><Txt>Searching</Txt></View> : null}
              {p.found?.error ? <Notice level={2}><Txt>{explain(p.found.error)}</Txt><Btn quiet label="Try again" onPress={p.retry} /></Notice> : null}
              {p.nearest?.length === 0 ? <Txt muted>None are listed close to this spot.</Txt> : null}
              {p.nearest?.map(({ p: place, mi }) => (
                <Pressable key={place.id} accessibilityRole="button" accessibilityState={{ selected: place.id === chosen?.p.id }} accessibilityLabel={`${placeName(place)}, ${mi.toFixed(1)} mi`} onPress={() => p.pick(place.id)}
                  style={({ pressed }) => [s.item, { borderColor: t.line, backgroundColor: pressed || place.id === chosen?.p.id ? t.raise : undefined }]}>
                  <Txt weight={700} style={{ flex: 1 }}>{placeName(place)}</Txt>
                  <Txt size={14} muted>{`${mi.toFixed(1)} mi`}</Txt>
                </Pressable>
              ))}
              {kind ? <Btn quiet icon="open" label="Search Google Maps here" onPress={() => go(googleSearch(`${KINDS.find(([k]) => k === kind)![2]} near ${at[1].toFixed(4)},${at[0].toFixed(4)}`))} /> : null}
              {notice}
              <Txt size={13} muted>Places from OpenStreetMap. Some are missing or out of date.</Txt>
            </>
          )}
        </ScrollView>
      </Panel>
      {rates && rateTown && rateRegion ? (
        <Rates town={{ id: 'spot', name: rateTown, region: rateRegion, at: rates.at, mi: 0, overnight: false }} hotel={rates.hotel} night={night.checkIn} arrive={arrive}
          zone={zone} today={dayNumber(now, zone)} choices={choices} onChange={choose} onClose={() => setRates(null)} />
      ) : null}
    </>
  );
}
const s = StyleSheet.create({
  panel: { position: 'absolute', left: 0, right: 0, bottom: 0, borderTopLeftRadius: 20, borderTopRightRadius: 20, elevation: 12, zIndex: 2 },
  head: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 16, height: 64 },
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  act: { flexGrow: 1, paddingHorizontal: 10 },
  item: { flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 48, borderTopWidth: 1, paddingVertical: 8 },
  card: { borderWidth: 2, borderRadius: 14, padding: 12, gap: 10 },
});
