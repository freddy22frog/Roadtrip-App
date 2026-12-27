import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, View } from 'react-native';
import { distanceMi } from '../domain/geo';
import { googleDirections, googleSearch } from '../domain/links';
import { type FoundPlace, placeName } from '../domain/places';
import { STATE_NAMES } from '../domain/states';
import { regionAt, townNear } from '../domain/towns';
import { addStop } from '../domain/trips';
import type { LngLat, Place } from '../domain/types';
import { zoneFor } from '../domain/zones';
import { explain } from '../services/http';
import { search, type SpotKind, spotQuery } from '../services/overpass';
import { withTimeZone } from '../services/places';
import { useTheme } from '../theme';
import { useTrip } from '../trip';
import { useLinks } from './explore/parts';
import { Sheet } from './Sheet';
import { Btn, Chip, Notice, Txt } from './ui';

const KINDS: [SpotKind, string, string][] = [['fuel', 'Gas', 'gas stations'], ['food', 'Food', 'restaurants'], ['stay', 'Stay', 'hotels'], ['restroom', 'Restrooms', 'public restrooms'], ['sights', 'Sights', 'attractions']];
/** Searches made this session, so tapping back and forth doesn't ask the free server again */
const seen = new Map<string, FoundPlace[]>();

/** What you can do with a spot you held your finger on */
export function SpotSheet({ at, onClose }: { at: LngLat; onClose: () => void }) {
  const t = useTheme();
  const trip = useTrip();
  const { go, notice } = useLinks();
  const [kind, setKind] = useState<SpotKind | null>(null);
  const [result, setResult] = useState<{ key: string; places?: FoundPlace[]; error?: unknown } | null>(null);
  const [adding, setAdding] = useState(false);
  const [tries, setTries] = useState(0);
  const open = useRef(true);
  useEffect(() => { open.current = true; return () => { open.current = false; }; }, []);

  const code = regionAt(at);
  const town = townNear(at, 15);
  const title = town ? `Near ${town}, ${code}` : code ? `A spot in ${STATE_NAMES[code]?.name ?? code}` : 'This spot';
  const { from, to, stops } = trip.plan;

  const key = kind ? `${kind}/${at}` : '';
  useEffect(() => {
    if (!kind) return;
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
  const nearest = found?.places?.map((p) => ({ p, mi: distanceMi(at, p.at) })).sort((a, b) => a.mi - b.mi).slice(0, 8);

  /** Adds a stop, or fills in whichever end of the trip is missing */
  const use = async (spot: LngLat, name: string) => {
    if (adding) return;
    setAdding(true);
    const region = regionAt(spot);
    const place: Place = await withTimeZone({
      name, region: (region && STATE_NAMES[region]?.name) ?? '', detail: (region && STATE_NAMES[region]?.name) ?? '',
      lng: spot[0], lat: spot[1], timeZone: zoneFor(region, spot[0]),
    });
    if (!open.current) return;
    if (from && to) trip.setStops(addStop(from, to, stops, place));
    else if (from) trip.setPlaces(from, place);
    else trip.setPlaces(place, to);
    onClose();
  };
  const action = from && to ? 'Add stop' : from ? 'Go here' : 'Start here';

  return (
    <Sheet title={title} onClose={onClose}>
      {!code ? <Notice level={null}>Routes only cover the US and Canada.</Notice> : (
        <>
          <Btn busy={adding} label={from && to ? 'Add stop here' : action} onPress={() => void use(at, town ? `Pin near ${town}` : 'Dropped pin')} />
          <Txt weight={700}>Search around here</Txt>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
            {KINDS.map(([k, label]) => <Chip key={k} label={label} on={k === kind} onPress={() => setKind(k)} />)}
          </View>
          {kind && !found ? <View style={{ flexDirection: 'row', gap: 10, alignItems: 'center' }}><ActivityIndicator color={t.act} /><Txt>Searching</Txt></View> : null}
          {found?.error ? <Notice level={2}><Txt>{explain(found.error)}</Txt><Btn quiet label="Try again" onPress={() => { setResult(null); setTries(tries + 1); }} /></Notice> : null}
          {nearest?.length === 0 ? <Txt muted>None are listed close to this spot.</Txt> : null}
          {nearest?.map(({ p, mi }) => (
            <View key={p.id} style={{ flexDirection: 'row', alignItems: 'center', gap: 10, borderTopWidth: 1, borderColor: t.line, paddingTop: 10 }}>
              <View style={{ flex: 1 }}>
                <Txt weight={700}>{placeName(p)}</Txt>
                <Txt size={14} muted>{`${mi < 0.1 ? 'Right here' : `${mi.toFixed(1)} mi away`}${p.type ? `, ${p.type}` : ''}`}</Txt>
              </View>
              <Btn quiet label="Directions" onPress={() => go(googleDirections(p.at))} />
              <Btn quiet label={action} onPress={() => void use(p.at, placeName(p))} />
            </View>
          ))}
          {kind ? <Btn quiet icon="open" label="Search Google Maps here" onPress={() => go(googleSearch(`${KINDS.find(([k]) => k === kind)![2]} near ${at[1].toFixed(4)},${at[0].toFixed(4)}`))} /> : null}
          {notice}
          <Txt size={13} muted>Places from OpenStreetMap. Some are missing or out of date.</Txt>
        </>
      )}
    </Sheet>
  );
}
