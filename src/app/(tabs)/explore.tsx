import { useFocusEffect, useIsFocused, useRouter } from 'expo-router';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, BackHandler, FlatList, Pressable, ScrollView, StyleSheet, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { BYWAYS, DetourCard, withDetour } from '../../components/explore/Detours';
import { Filters } from '../../components/explore/Filters';
import { Flash, miles, NavSheet, PlaceRow, useLinks } from '../../components/explore/parts';
import { SpotPanel, useSpot } from '../../components/SpotPanel';
import { BAR, Panel } from '../../components/Panel';
import { Potty } from '../../components/explore/Potty';
import { Rates } from '../../components/explore/Rates';
import { Sheet } from '../../components/Sheet';
import { markOf, placeIcon } from '../../components/marks';
import { GoogleDetails } from '../../components/GoogleDetails';
import { TripMap } from '../../components/TripMap';
import { Btn, Chip, Icon, IconBtn, Notice, Tab, Txt } from '../../components/ui';
import type { Along } from '../../domain/corridor';
import { type Nearby, nearbyByways, removeDetour } from '../../domain/detours';
import { areaPrice, gradeFor, GRADES } from '../../domain/fuelAreas';
import { filterText } from '../../domain/filters';
import { pointAt } from '../../domain/geo';
import { hoursText } from '../../domain/hours';
import { googleSearch, livePrice } from '../../domain/links';
import { rewardBrands } from '../../domain/setup';
import { brandInfo, type FoundPlace, isMemberOnly, placeName } from '../../domain/places';
import { BREAK_MIN, planBreaks } from '../../domain/breaks';
import { type Restroom, restroomsAhead } from '../../domain/restrooms';
import { atHour, bedtime, clock, dayNumber, dayText, duration, weekday } from '../../domain/time';
import { pieceAt, timeAt } from '../../domain/timeline';
import { regionAt, townNear } from '../../domain/towns';
import type { LngLat, Stop } from '../../domain/types';
import { fuelFor } from '../../domain/vehicle';
import {
  driveSec, type Hotel, pastRange, samePoint, useAreaPrices, useChoices, useHotels, usePosition, useRoadPlaces, useShownOption, useTowns, withStop,
} from '../../explore';
import { detourSec } from '../../services/detour';
import { explain } from '../../services/http';
import { useTheme } from '../../theme';
import { type Option, useTrip } from '../../trip';

const TABS = [['fuel', 'Fuel', 'fuel'], ['stay', 'Stay', 'stay'], ['food', 'Food', 'food'], ['sights', 'Sights', 'sight'], ['detours', 'Detours', 'scenic'], ['rest', 'Rest Areas', 'rest']] as const;
type TabKey = (typeof TABS)[number][0];
const STOP_MIN = { fuel: 10, charge: 30, rest: 15, toilet: 10, stay: 600, food: 45, sight: 30, exit: 0 } as const;
const stopMin = (p: FoundPlace) => (p.type === 'Museum' || p.type === 'Zoo' || p.type === 'Aquarium' || p.type === 'Theme park' ? 60 : p.type === 'Viewpoint' ? 20 : STOP_MIN[p.kind]);
const OVERNIGHT_MIN = 300;
const PER_GROUP = 3;

type Row =
  | { t: 'area'; key: string; text: string; price: string | null }
  | { t: 'head'; key: string; text: string }
  | { t: 'place'; key: string; x: Along }
  | { t: 'more'; key: string; group: string; n: number }
  | { t: 'gap'; key: string; from: number; to: number }
  | { t: 'hotel'; key: string; h: Hotel }
  | { t: 'detour'; key: string; d: Nearby };
/** What the last tap did, so it can be explained and undone */
type Done = { text: string; before: Stop[]; route: string; leave?: number; zone?: string };

export default function Explore() {
  const t = useTheme();
  const inset = useSafeAreaInsets();
  const { height } = useWindowDimensions();
  const router = useRouter();
  const focused = useIsFocused();
  const trip = useTrip();
  const [choices, choose] = useChoices();
  const [tab, setTab] = useState<TabKey>('fuel');
  const [picked, setPicked] = useState<string | null>(null);
  /** Counts dots tapped on the map. 0 when the place was picked from the list. */
  const [tapped, setTapped] = useState(0);
  const list = useRef<FlatList<Row>>(null);
  /** The map has the list's space. The list keeps its size out of sight, so it comes back where you left it. */
  /** How tall the panel was left. null is the usual size. */
  const [dragged, setDragged] = useState<number | null>(null);
  const [dragging, setDragging] = useState(false);
  const [rootH, setRootH] = useState(0);
  const [tabsH, setTabsH] = useState(58);
  const [footH, setFootH] = useState(66);
  // Smallest leaves only the tabs and Potty Break, largest reaches the top of the screen
  const space = rootH || height - inset.bottom - 60;
  const smallest = BAR + tabsH + footH;
  const usual = space - Math.round(height * 0.24) - inset.top;
  const largest = space - inset.top;
  const sheetH = Math.min(dragged ?? usual, largest);
  const full = !dragging && sheetH <= smallest + 30;
  const spot = useSpot(space, inset.top);
  const [listH, setListH] = useState(0);
  const [cardH, setCardH] = useState(0);
  const [opened, setOpened] = useState<string[]>([]);
  const [left, setLeft] = useState<number | null>(null);
  const [sheet, setSheet] = useState<'potty' | 'filters' | 'towns' | null>(null);
  const [nav, setNav] = useState<{ name: string; at: LngLat } | null>(null);
  const [rates, setRates] = useState<{ hotel: FoundPlace | null } | null>(null);
  const [townPick, setTownPick] = useState<string | null>(null);
  const [family, setFamily] = useState<string | null>(null);
  const [done, setDone] = useState<Done | null>(null);
  const { go, notice: linkNotice } = useLinks();

  const option = useShownOption(trip);
  const { position, timeline, locate, busy: locating, now } = usePosition(option);
  const { vehicle, plan } = trip;
  const ev = vehicle.fuel === 'ev';
  // One search at a time: chargers wait until the road search for restrooms has caught up
  const settled = focused && !trip.loading && !!option;
  const road = useRoadPlaces(option, 'road', position.mi, settled);
  const chargers = useRoadPlaces(option, 'ev', position.mi, settled && ev && tab === 'fuel');
  const food = useRoadPlaces(option, 'food', position.mi, settled && tab === 'food', road.exits);
  const sights = useRoadPlaces(option, 'sights', position.mi, settled && tab === 'sights', road.exits);
  const source = tab === 'food' ? food : tab === 'sights' ? sights : ev && tab === 'fuel' ? chargers : road;
  const { towns, first } = useTowns(trip, option, road.match);
  const town = towns.find((x) => x.id === townPick) ?? first;
  const stay = useHotels(town, road.match, settled && tab === 'stay');
  const prices = useAreaPrices(focused && !ev);

  const large = choices.large ?? vehicle.kind === 'rv';
  const grade = choices.grade ?? gradeFor(vehicle.fuel);
  const { stops } = plan;
  const isStop = (at: LngLat) => stops.some((s) => samePoint(s.place, at));

  const detours = useMemo(() => (option && tab === 'detours' ? nearbyByways(option.route, BYWAYS, stops).filter((d) => d.taken || d.to > position.mi) : []), [option, tab, stops, position.mi]);
  /** Lists that come from the map servers */
  const searched = tab !== 'stay' && tab !== 'detours';

  const visible = useMemo(() => {
    if (!searched) return [];
    const ahead = source.all.filter((x) => x.mi > position.mi - 0.5);
    if (tab === 'rest') return ahead.filter((x) => x.place.kind === 'rest' || x.place.kind === 'toilet');
    if (tab === 'food') return ahead.filter((x) => x.place.kind === 'food');
    if (tab === 'sights') return ahead.filter((x) => x.place.kind === 'sight');
    if (ev) return ahead.filter((x) => x.place.kind === 'charge');
    return ahead.filter(({ place: p }) => p.kind === 'fuel' && (!isMemberOnly(p) || choices.members.includes(p.brand!))
      && (!choices.truckStops || p.truckStop) && (!choices.onlyStars || choices.stars.includes(p.brand ?? '')) && (!large || (p.truckStop && p.trucks !== false) || p.trucks === true)
      && (grade !== 'diesel' || p.diesel !== false || p.truckStop));
  }, [tab, searched, source.all, position.mi, ev, choices, large, grade]);

  const missing = useMemo(() => (searched && source.ready ? source.missing.filter(([, b]) => b > position.mi) : []), [searched, source.ready, source.missing, position.mi]);
  // Favorites and rewards brands are starred. Members-only brands join them at the top when asked to.
  const starred = useMemo(() => [...choices.stars, ...rewardBrands(choices.rewards)], [choices.stars, choices.rewards]);
  const ranked = useMemo(() => (choices.preferMembers ? [...starred, ...choices.members] : choices.stars), [starred, choices.preferMembers, choices.members, choices.stars]);
  const rows = useMemo(() => (option ? buildRows(visible, missing, option, opened, ranked, tab === 'fuel' && !ev && prices.state === 'ok' ? { grade, rows: prices.rows } : null) : []),
    [visible, missing, option, opened, ranked, tab, ev, prices, grade]);

  const hotels = useMemo(() => stay.hotels.filter((h) => !family || (family === 'Independent' ? !h.place.brand : h.place.brand === family)), [stay.hotels, family]);
  const families = useMemo(() => [...new Set(stay.hotels.map((h) => h.place.brand ?? 'Independent'))].sort((a, b) => Number(a === 'Independent') - Number(b === 'Independent') || a.localeCompare(b)), [stay.hotels]);
  const middle = (d: Nearby) => d.via[Math.floor(d.via.length / 2)];
  const marks = useMemo(() => (tab === 'detours' ? detours.map((d) => ({ key: d.byway.id, at: middle(d), on: d.byway.id === picked, name: d.byway.name, icon: 'scenic' as const })) : tab === 'stay' ? hotels.map((h) => markOf(h.place.id, h.place, picked)) : visible.map((x) => markOf(x.key, x.place, picked))), [tab, hotels, visible, detours, picked]);
  const chosenDetour = detours.find((d) => d.byway.id === picked);
  const look = tab === 'detours' ? (chosenDetour ? middle(chosenDetour) : null) : tab === 'stay' ? hotels.find((h) => h.place.id === picked)?.place.at ?? town?.at ?? null : visible.find((x) => x.key === picked)?.place.at ?? null;
  const stopPoints = useMemo(() => stops.map((x): LngLat => [x.place.lng, x.place.lat]), [stops]);
  // The map keeps some room to work in even under a tall panel
  const under = Math.min(spot.at ? spot.height : sheetH, Math.round(space * 0.72));
  const padding = useMemo(() => ({ top: inset.top, bottom: under + (full && tapped && picked ? cardH : 0) }), [inset.top, under, full, tapped, picked, cardH]);
  useFocusEffect(useCallback(() => {
    if (!full) return;
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      if (tapped) { setPicked(null); setTapped(0); } else setDragged(null);
      return true;
    });
    return () => sub.remove();
  }, [full, tapped]));

  if (!option || !timeline) {
    const planned = !!plan.from && !!plan.to;
    return (
      <View style={[s.empty, { backgroundColor: t.sheet, paddingTop: inset.top + 24 }]}>
        <Txt size={26} weight={800} accessibilityRole="header">Explore</Txt>
        {trip.loading || !trip.ready ? <View style={s.line}><ActivityIndicator color={t.act} /><Txt weight={600}>{trip.ready ? 'Finding your route' : 'Opening your trip'}</Txt></View> : (
          <>
            <Txt muted>{planned ? 'Your route hasn\'t loaded, so there\'s nothing to search along yet.' : 'Plan a route first. Then find gas, places to stay and restrooms along it, with the weather when you\'d arrive.'}</Txt>
            {trip.error ? <Notice level={2}>{explain(trip.error)}</Notice> : null}
            <Btn label={planned ? 'Try again' : 'Plan a route'} onPress={() => (planned ? trip.retry() : router.navigate('/'))} />
          </>
        )}
        <Btn quiet icon="potty" label="Find a restroom near me" onPress={() => go('https://www.google.com/maps/search/?api=1&query=public%20restroom%20near%20me')} />
        {linkNotice}
      </View>
    );
  }

  const zone = (mi: number) => pieceAt(timeline, mi).timeZone;
  const noWeather = !!option.weatherError && !option.forecasts.some(Boolean);
  const days = dayNumber(timeline.arrive, zone(option.route.miles)) !== dayNumber(timeline.depart, zone(0));
  const range = fuelFor(vehicle, 0).range;
  const fillUps = option.route.stopMi.filter((_, i) => stops[i] && source.all.some((x) => (x.place.kind === 'fuel' || x.place.kind === 'charge') && samePoint(stops[i].place, x.place.at)));

  const change = (list: Stop[], text: string, extra: Partial<Done> = {}) => {
    setDone({ text, before: stops, route: option.route.name, ...extra });
    trip.setStops(list);
  };
  const toggleStop = (x: { place: FoundPlace; mi: number }) => {
    const name = placeName(x.place);
    if (isStop(x.place.at)) change(stops.filter((y) => !samePoint(y.place, x.place.at)), `${name} removed.`);
    else change(withStop(option, stops, x.place, x.mi, stopMin(x.place)), `${name} added.`);
  };
  const night = town ? bedtime(timeAt(timeline, Math.max(0, town.mi - 0.2)), zone(town.mi)) : null;
  const stayHere = (h: Hotel) => {
    if (!town || !night) return;
    if (isStop(h.place.at)) return toggleStop(h);
    const z = zone(h.mi);
    const rest = stops.filter((y, i) => !(y.minutes >= OVERNIGHT_MIN && Math.abs((option.route.stopMi[i] ?? 0) - town.mi) < 25));
    const base = { ...option, route: { ...option.route, stopMi: option.route.stopMi.filter((_, i) => rest.includes(stops[i])) } };
    const leave = atHour(night.checkIn + 1, 8, z);
    const minutes = Math.max(300, Math.round((leave - night.arrive) / 60));
    change(withStop(base, rest, h.place, h.mi, minutes), `Staying at ${placeName(h.place)}.`, { leave: night.arrive + minutes * 60, zone: z });
  };

  const here = townNear(pointAt(option.route, position.mi), 25) ?? plan.from?.name ?? '';
  const restrooms = sheet === 'potty' ? restroomsAhead(road.all, { mi: position.mi, miles: option.route.miles, now, drive: (mi) => driveSec(option, position.mi, mi), zone, missing: road.missing }) : [];
  const ahead = road.missing.find(([, b]) => b > position.mi);
  /** Your own stops, without breaks planned earlier. Their miles are those of the route as it is now. */
  const kept = stops.filter((x) => !x.kids);
  const kids = sheet === 'potty' && choices.kids && road.ready ? planBreaks(restrooms, {
    from: position.mi, miles: option.route.miles, limitMin: choices.kids, missing: road.missing,
    stops: stops.flatMap((x, i) => (!x.kids && x.minutes > 0 && option.route.stopMi[i] !== undefined ? [option.route.stopMi[i]] : [])),
    minutes: (a, b) => driveSec(option, a, b) / 60,
  }) : null;
  const setBreaks = (add: Restroom[]) => {
    let list = kept;
    let miles = option.route.stopMi.filter((_, i) => stops[i] && !stops[i].kids);
    for (const r of add) {
      list = withStop({ ...option, route: { ...option.route, stopMi: miles } }, list, r.place, r.mi, BREAK_MIN).map((x) => (list.includes(x) ? x : { ...x, kids: true }));
      miles = [...miles, r.mi].sort((a, b) => a - b);
    }
    setSheet(null);
    change(list, add.length ? `${add.length} ${add.length === 1 ? 'break' : 'breaks'} added.` : 'Planned breaks removed.');
  };
  const openPotty = () => { setSheet('potty'); if (position.how !== 'gps') void locate(); };

  const count = tab === 'detours' ? detours.length : tab === 'stay' ? hotels.length : visible.length;
  const noun = tab === 'detours' ? ['scenic detour near your route', 'scenic detours near your route'] : tab === 'stay' ? ['place to stay', 'places to stay'] : tab === 'food' ? ['place to eat ahead', 'places to eat ahead'] : tab === 'sights' ? ['sight ahead', 'sights ahead'] : tab === 'rest' ? ['rest stop ahead', 'rest stops ahead'] : ev ? ['fast charger ahead', 'fast chargers ahead'] : ['station ahead', 'stations ahead'];
  const countText = tab === 'stay' && stay.loading ? 'Looking for hotels' : searched && !source.ready ? 'Opening saved places' : `${count} ${noun[count === 1 ? 0 : 1]}${missing.length ? ' so far' : ''}`;
  const end = `Arrive ${days ? `${weekday(timeline.arrive, zone(option.route.miles))} ` : ''}${clock(timeline.arrive, zone(option.route.miles))}`;
  const starsEmpty = tab === 'fuel' && choices.onlyStars && !choices.stars.length;
  const filtered = tab === 'fuel' && !ev && (choices.onlyStars || choices.truckStops || large);

  const filters = filterText({ ev, grade: GRADES.find((g) => g.id === grade)!.name, truckStops: choices.truckStops, onlyStars: choices.onlyStars, large, leftMi: left === null ? null : left * range });
  const where = position.away !== null ? `You're about ${Math.round(position.away)} miles from this route` : position.how === 'gps' ? `From near ${here}, your location` : position.how === 'estimate' ? `From near ${here}, going by your departure time` : `From your start in ${here}`;

  const header = (
    <View style={{ gap: 10, paddingBottom: 4 }}>
      {option.weatherError && !trip.loading && !done ? <Notice level={2}><Txt size={15}>{`${noWeather ? "The forecast didn't load, so times leave out any weather delay." : 'Times use an older saved forecast.'} ${explain(option.weatherError)}`}</Txt><Btn quiet label="Get forecast again" onPress={trip.retry} /></Notice> : null}
      {tab === 'stay' && town && night ? (
        <>
          <Pressable accessibilityRole="button" accessibilityLabel={`Stay near ${town.name}. Change town`} onPress={() => setSheet('towns')} style={({ pressed }) => [s.town, { backgroundColor: t.raise, opacity: pressed ? 0.7 : 1 }]}>
            <View style={{ flex: 1 }}><Txt size={14} muted>Stay near</Txt><Txt size={18} weight={700}>{`${town.name}, ${town.region}`}</Txt>
              <Txt size={14} muted>{`Arrive ${weekday(night.arrive, zone(town.mi))} ${clock(night.arrive, zone(town.mi))}, ${duration(night.arrive - timeline.depart)} after you leave`}</Txt></View>
            <Txt weight={600} color={t.act}>Change</Txt>
          </Pressable>
          <Btn label={`Check rates in ${town.name}`} onPress={() => setRates({ hotel: null })} />
          {families.length > 1 ? <FlatList horizontal data={['All', ...families]} keyExtractor={(x) => x} showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }} style={{ marginHorizontal: -16, paddingHorizontal: 16 }}
            renderItem={({ item }) => <Chip label={item} on={(family ?? 'All') === item} onPress={() => setFamily(item === 'All' ? null : item)} />} /> : null}
        </>
      ) : null}
      <View style={s.line}>
        <View style={{ flex: 1 }}>
          <Txt size={17} weight={700}>{countText}</Txt>
          <Txt size={14} muted>{tab === 'stay' ? end : `${where}. ${end}`}</Txt>
        </View>
        {!searched ? null : locating && sheet !== 'potty' ? <View accessible accessibilityLabel="Finding your location" style={s.busy}><ActivityIndicator color={t.act} /></View>
          : <IconBtn name="locate" label="Use my location" onPress={() => void locate()} />}
      </View>
      {tab === 'fuel' ? (
        <Pressable accessibilityRole="button" accessibilityLabel={`Filters: ${filters}`} onPress={() => setSheet('filters')} style={({ pressed }) => [s.filter, { backgroundColor: t.raise, borderColor: t.line, opacity: pressed ? 0.7 : 1 }]}>
          <Icon name="filter" size={20} /><Txt size={15} weight={600} style={{ flex: 1 }}>{filters}</Txt><Txt size={15} weight={600} color={t.act}>Filters</Txt>
        </Pressable>
      ) : null}
      {position.problem && !sheet && searched ? <Notice level={null}>{{ denied: 'Location was not allowed, so your position is a guess.', blocked: 'Location is turned off for this app. You can allow it in Android settings.', off: "This phone's location is turned off.", slow: "Your location couldn't be found. Try again with a clearer view of the sky." }[position.problem]}</Notice> : null}
      {searched && source.searching ? <View style={s.line}><ActivityIndicator color={t.act} /><Txt size={14} style={{ flex: 1 }}>{`Searching mile ${Math.round(source.searching[0])} to ${Math.round(source.searching[1])}. The free map server can take a while.`}</Txt></View> : null}
      {searched && source.error ? <Notice level={2}><Txt size={15}>{explain(source.error)}</Txt>{source.all.length ? <Txt size={15}>What&apos;s already saved still shows.</Txt> : null}<Btn quiet label="Try again" onPress={source.retry} /></Notice> : null}
      {tab === 'stay' && stay.error ? <Notice level={2}><Txt size={15}>{explain(stay.error)}</Txt><Txt size={15}>Check rates still works for this town.</Txt><Btn quiet label="Try again" onPress={stay.retry} /></Notice> : null}
      {tab === 'fuel' && !ev && prices.state === 'error' ? <Txt size={14} muted>Area price averages couldn&apos;t load.</Txt> : null}
      {linkNotice}
    </View>
  );

  const pickRow = (key: string | null) => { setPicked(key); setTapped(0); };
  const toTop = () => list.current?.scrollToOffset({ offset: 0, animated: true });
  const pickDot = (key: string) => {
    setPicked(key);
    setTapped(tapped + 1);
    if (!full) toTop();
  };
  const resize = (h: number) => {
    setDragged(h);
    // The chosen place's card is at the top of the list
    if (full && h > smallest + 30 && tapped) toTop();
  };
  const cardStyle = (on: boolean) => [s.card, on ? [s.chosen, { borderColor: t.act }] : { borderColor: t.line }];

  /** One hotel, in the list or in the card at the top */
  const hotelCard = (h: Hotel) => {
    const on = isStop(h.place.at);
    return (
      <>
        <PlaceRow icon="stay" title={placeName(h.place)} sub={[h.place.brand && !placeName(h.place).includes(h.place.brand) ? h.place.brand : null, miles(h.off)].filter(Boolean).join(', ')} piece={null} eta={null} zone="" days={false} on={on} selected={h.place.id === picked} onPress={() => pickRow(h.place.id)} />
        <View style={s.chips}>
          <Btn quiet label="Check rates" style={{ flex: 1 }} onPress={() => setRates({ hotel: h.place })} />
          <Btn quiet label={on ? 'Remove stay' : 'Stay here'} style={{ flex: 1 }} onPress={() => stayHere(h)} />
        </View>
        {h.place.id === picked ? <GoogleDetails key={h.place.id} name={placeName(h.place)} at={h.place.at} /> : null}
      </>
    );
  };
  /** One station or rest stop. `open` adds its details and buttons. */
  const stopCard = (x: Along, open: boolean, onPress: () => void) => {
    const p = x.place;
    const eta = timeAt(timeline, x.mi);
    const z = zone(x.mi);
    const far = tab === 'fuel' && left !== null && pastRange(x.mi, position.mi, left, range, fillUps);
    return (
      <>
        <PlaceRow icon={placeIcon(p)} title={placeName(p)} sub={p.type ? `${p.type}, ${miles(x.off)}` : miles(x.off)} note={far ? `Past your range on this ${ev ? 'charge' : 'tank'}` : null}
          piece={pieceAt(timeline, x.mi)} eta={eta} zone={z} days={days} on={isStop(p.at)} star={!!p.brand && starred.includes(p.brand)} expanded={open} selected={x.key === picked} onPress={onPress} />
        {open ? <Details x={x} eta={eta} zone={z} option={option} on={isStop(p.at)} diesel={grade === 'diesel' && !ev} busy={trip.loading} onStop={() => toggleStop(x)} onNav={() => setNav({ name: placeName(p), at: p.at })} go={go} /> : null}
      </>
    );
  };
  const tappedHotel = tapped && tab === 'stay' ? hotels.find((h) => h.place.id === picked) : undefined;
  const tappedDetour = tapped && tab === 'detours' ? chosenDetour : undefined;
  const tappedStop = tapped && searched ? visible.find((x) => x.key === picked) : undefined;
  const detourCard = (d: Nearby, open: boolean, onPress: () => void) => (
    <DetourCard d={d} option={option} trip={trip} open={open} selected={d.byway.id === picked} onPress={onPress}
      onTake={() => change(withDetour(option, stops, d).stops, `${d.byway.name} added.`)} onRemove={() => change(removeDetour(stops, d.byway.id), `${d.byway.name} removed.`)} />
  );
  const topName = tappedHotel ? placeName(tappedHotel.place) : tappedStop ? placeName(tappedStop.place) : tappedDetour?.byway.name;
  const topCard = topName ? (
    <View style={full ? undefined : { paddingBottom: 14 }}>
      <Flash key={tapped} name={topName}>
        <View style={[s.line, { justifyContent: 'space-between' }]}>
          <Txt size={14} weight={700} color={t.act}>{`Selected on map${tappedStop?.exit ? `, ${tappedStop.exit}` : ''}`}</Txt>
          <IconBtn name="close" label="Close selected place" onPress={() => pickRow(null)} />
        </View>
        {tappedHotel ? hotelCard(tappedHotel) : tappedStop ? stopCard(tappedStop, true, () => pickRow(null)) : tappedDetour ? detourCard(tappedDetour, true, () => pickRow(null)) : null}
      </Flash>
    </View>
  ) : null;

  const render = ({ item: r }: { item: Row }) => {
    if (r.t === 'area') return <View style={[s.area, { backgroundColor: t.raise }]}><Txt size={15} style={{ flex: 1 }}>{r.text}</Txt>{r.price ? <Txt weight={700}>{r.price}</Txt> : null}</View>;
    if (r.t === 'head') return <Txt size={15} weight={700} accessibilityRole="header" style={{ paddingTop: 14 }}>{r.text}</Txt>;
    if (r.t === 'more') return <Btn quiet label={`Show ${r.n} more here`} style={{ marginVertical: 8 }} onPress={() => setOpened([...opened, r.group])} />;
    if (r.t === 'gap') return <View style={{ marginVertical: 8 }}><Notice level={null}>{`Mile ${Math.round(r.from)} to ${Math.round(r.to)} hasn't been searched yet`}</Notice></View>;
    if (r.t === 'hotel') return <View style={cardStyle(r.h.place.id === picked)}>{hotelCard(r.h)}</View>;
    if (r.t === 'detour') {
      const on = r.d.byway.id === picked;
      return <View style={cardStyle(on)}>{detourCard(r.d, on && !tapped, () => pickRow(on && !tapped ? null : r.d.byway.id))}</View>;
    }
    const { key } = r.x;
    const on = key === picked;
    // Its details are already open in the card at the top
    return <View style={cardStyle(on)}>{stopCard(r.x, on && !tapped, () => pickRow(on && !tapped ? null : key))}</View>;
  };

  const data: Row[] = tab === 'detours' ? detours.map((d) => ({ t: 'detour', key: d.byway.id, d })) : tab === 'stay' ? hotels.map((h) => ({ t: 'hotel', key: h.place.id, h })) : rows;
  return (
    <View style={{ flex: 1, backgroundColor: t.sheet }} onLayout={(e) => setRootH(e.nativeEvent.layout.height)}>
      <View style={StyleSheet.absoluteFill}>
        <TripMap theme={t} routes={trip.routes.length ? [option.route] : NO_ROUTES} selected={0} segments={option.segments} pieces={timeline.pieces} focus={null} stops={stopPoints} padding={padding}
          marks={marks} look={look} hold={full} view={tab} me={position.how === 'gps' ? pointAt(option.route, position.mi) : null} onPickRoute={noop} onPickSegment={noop} onMapError={noop}
          {...spot.map} onHold={spot.open} onPickMark={spot.at ? spot.onPickMark : pickDot} />
        {spot.at ? null : full && tab === 'stay' && town ? (
          <Pressable accessibilityRole="button" accessibilityLabel={`Stay near ${town.name}. ${countText}. Change town`} onPress={() => setSheet('towns')} style={({ pressed }) => [s.pill, s.townPill, { top: inset.top + 8, backgroundColor: t.sheet, opacity: pressed ? 0.8 : 1 }]}>
            <View style={{ flexShrink: 1 }}><Txt size={15} weight={700} numberOfLines={1}>{`Near ${town.name}, ${town.region}`}</Txt><Txt size={14} muted>{countText}</Txt></View>
            <Txt size={14} weight={600} color={t.act}>Change</Txt>
          </Pressable>
        ) : full ? <View pointerEvents="none" accessibilityLiveRegion="polite" style={[s.pill, { top: inset.top + 12, backgroundColor: t.sheet }]}><Txt size={15} weight={600}>{countText}</Txt></View> : null}
        {full && topCard && !spot.at ? <ScrollView style={[s.over, { bottom: sheetH + 8 }]} onLayout={(e) => setCardH(e.nativeEvent.layout.height)}>{topCard}</ScrollView> : null}
      </View>
      <Panel label="List panel height" height={sheetH} presets={[smallest, usual, largest]} onChange={resize} onDrag={setDragging} style={[s.panel, { backgroundColor: t.sheet }, spot.at ? s.gone : null]} head={
        <View accessibilityRole="tablist" style={s.tabs} onLayout={(e) => setTabsH(e.nativeEvent.layout.height)}>
          {TABS.map(([k, l, icon]) => <Tab key={k} icon={icon} label={l} on={k === tab} onPress={() => { setTab(k); pickRow(null); }} />)}
        </View>
      }>
      {done ? <DoneNote done={done} loading={trip.loading} error={trip.error} route={trip.options[trip.index]?.route.name} end={end} noWeather={noWeather} onUndo={() => { trip.setStops(done.before); setDone(null); }} onClose={() => setDone(null)} /> : null}
      <View style={full ? { height: 0, overflow: 'hidden' } : { flex: 1 }} onLayout={(e) => { if (!full && !dragging) setListH(e.nativeEvent.layout.height); }} importantForAccessibility={full ? 'no-hide-descendants' : 'auto'} aria-hidden={full}>
      <FlatList ref={list} key={tab} data={data} keyExtractor={(r) => r.key} renderItem={render} ListHeaderComponent={<>{full ? null : topCard}{header}</>} initialNumToRender={12} windowSize={9} style={full ? { height: listH, flexGrow: 0 } : dragging ? { flex: 1, minHeight: listH } : { flex: 1 }} contentContainerStyle={{ paddingHorizontal: 16, paddingBottom: 20 }}
        ListEmptyComponent={(tab === 'detours' ? undefined : tab === 'stay' ? stay.loading || stay.error : source.searching || !source.ready || missing.length) ? undefined : (
          <View style={{ gap: 12, paddingVertical: 20 }}>
            <Txt muted style={{ textAlign: 'center' }}>{starsEmpty ? 'No favorite brands yet.' : filtered ? 'No stations match these filters ahead of you.' : tab === 'detours' ? 'None of the built-in scenic byways is near the rest of this route.' : tab === 'stay' ? 'No hotels are listed here. Check rates still searches the whole town.' : 'Nothing is listed ahead on this route.'}</Txt>
            {filtered ? <Btn quiet label={starsEmpty ? 'Choose favorites' : 'Clear filters'} onPress={() => (starsEmpty ? router.push('/settings/gas') : choose({ onlyStars: false, truckStops: false, large: false }))} /> : null}
          </View>
        )}
        ListFooterComponent={data.length ? <Txt size={13} muted style={{ paddingTop: 14 }}>{`${tab === 'fuel' && !ev && prices.state === 'ok' ? 'Averages come from the US Energy Information Administration. The pump price will differ. ' : ''}${tab === 'detours' ? 'A short built-in list of well-known byways, mostly in the West.' : 'Places from OpenStreetMap. Some are missing or out of date.'}`}</Txt> : undefined} />
      </View>
      <View style={[s.foot, { borderColor: t.line }]} onLayout={(e) => setFootH(e.nativeEvent.layout.height)}><Btn icon="potty" label="Potty Break" onPress={openPotty} /></View>
      </Panel>

      {sheet === 'potty' ? <Potty list={restrooms} position={position} place={here} zone={zone} locating={locating} searching={!!road.searching || !road.ready} missingAhead={ahead ? Math.max(ahead[0], position.mi) : null}
        error={road.error ? explain(road.error) : null} onRetry={road.retry} onLocate={() => void locate()} onClose={() => setSheet(null)}
        kids={{ limit: choices.kids, onLimit: (m) => choose({ kids: m }), plan: kids, planned: stops.length - kept.length, onPlan: setBreaks, busy: trip.loading }} /> : null}
      {spot.panel ? <SpotPanel key={spot.panel.at.join()} {...spot.panel} /> : null}
      {sheet === 'filters' ? <Filters choices={choices} large={large} grade={grade} ev={ev} left={left} range={range} onLeft={setLeft} onChange={choose} onBrands={() => { setSheet(null); router.push('/settings/gas'); }} onClose={() => setSheet(null)} /> : null}
      {sheet === 'towns' ? (
        <Sheet title="Stay near" onClose={() => setSheet(null)}>
          <View>
            {towns.map((x) => {
              const at = timeAt(timeline, Math.max(0, x.mi - 0.2));
              return (
                <Pressable key={x.id} accessibilityRole="button" accessibilityState={{ selected: x.id === town?.id }} onPress={() => { setTownPick(x.id); setFamily(null); pickRow(null); setSheet(null); }} style={[s.townRow, { borderColor: t.line }]}>
                  <View style={{ flex: 1 }}><Txt size={17} weight={700}>{`${x.name}, ${x.region}`}</Txt><Txt size={14} muted>{`${x.overnight ? 'Your overnight stop. ' : ''}Arrive ${weekday(at, zone(x.mi))} ${clock(at, zone(x.mi))}`}</Txt></View>
                  {x.id === town?.id ? <Icon name="check" color={t.act} /> : null}
                </Pressable>
              );
            })}
          </View>
        </Sheet>
      ) : null}
      {nav ? <NavSheet {...nav} onClose={() => setNav(null)} /> : null}
      {rates && town && night ? <Rates town={town} hotel={rates.hotel} night={night.checkIn} arrive={night.arrive} zone={zone(town.mi)} today={dayNumber(now, zone(town.mi))} choices={choices} onChange={choose} onClose={() => setRates(null)} /> : null}
    </View>
  );
}
const noop = () => {};
const NO_ROUTES: never[] = [];

/** Lays places out by exit, with area prices and any stretch still to be searched in between. */
function buildRows(list: Along[], missing: [number, number][], option: Option, opened: string[], stars: string[], prices: { grade: (typeof GRADES)[number]['id']; rows: Parameters<typeof areaPrice>[0] } | null): Row[] {
  const { route } = option;
  const memo = new Map<number, { town: string | null; state: string | null }>();
  const near = (mi: number) => {
    const k = Math.round(mi / 4);
    let v = memo.get(k);
    if (!v) { const at = pointAt(route, Math.min(route.miles, k * 4)); memo.set(k, (v = { town: townNear(at), state: prices ? regionAt(at) : null })); }
    return v;
  };
  const groups: { label: string; mi: number; list: Along[] }[] = [];
  for (const x of list) {
    const town = near(x.mi).town;
    const label = x.exit ?? (town ? `Near ${town}` : `Mile ${Math.round(x.mi)}`);
    const have = groups.slice(-6).find((g) => g.label === label && x.mi - g.mi < (x.exit ? 3 : 12));
    if (have) have.list.push(x);
    else groups.push({ label, mi: x.mi, list: [x] });
  }
  const out: Row[] = [];
  const gaps = [...missing];
  let area = '';
  for (const g of groups) {
    while (gaps.length && gaps[0][0] <= g.mi) { const [a, b] = gaps.shift()!; out.push({ t: 'gap', key: `gap${a}`, from: a, to: b }); }
    if (prices) {
      const p = areaPrice(prices.rows, near(g.mi).state, prices.grade);
      const text = p ? `${p.name} average, week of ${weekText(p.week)}` : 'No average for this area';
      if (text !== area) out.push({ t: 'area', key: `area${g.mi}`, text, price: p ? `${GRADES.find((x) => x.id === prices.grade)!.name} $${p.price.toFixed(2)}` : null });
      area = text;
    }
    const key = `${g.label}@${Math.round(g.mi)}`;
    out.push({ t: 'head', key, text: g.label });
    const star = (x: Along) => Number(stars.includes(x.place.brand ?? ''));
    const sorted = [...g.list].sort((a, b) => star(b) - star(a) || Number(b.place.truckStop) - Number(a.place.truckStop) || a.off - b.off);
    const show = opened.includes(key) || sorted.length === PER_GROUP + 1 ? sorted : sorted.slice(0, PER_GROUP);
    // The best few are picked first, then listed as you'd pass them
    out.push(...[...show].sort((a, b) => star(b) - star(a) || a.mi - b.mi).map((x): Row => ({ t: 'place', key: x.key, x })));
    if (show.length < sorted.length) out.push({ t: 'more', key: `more${key}`, group: key, n: sorted.length - show.length });
  }
  for (const [a, b] of gaps) out.push({ t: 'gap', key: `gap${a}`, from: a, to: b });
  return out;
}
const weekText = (iso: string) => dayText(Date.parse(`${iso}T00:00:00Z`) / 86400000).replace(/^\w+, /, '');

function Details({ x, eta, zone, option, on, diesel, busy, onStop, onNav, go }: {
  x: Along; eta: number; zone: string; option: Option; on: boolean; diesel: boolean; busy: boolean; onStop: () => void; onNav: () => void; go: (url: string) => void;
}) {
  const p = x.place;
  const { route } = option;
  const [extra, setExtra] = useState<number | 'failed' | null>(null);
  const [lng, lat] = p.at;
  useEffect(() => {
    if (on) return;
    const ctl = new AbortController();
    const timer = setTimeout(() => {
      detourSec(route, x.mi, [lng, lat], ctl.signal).then((v) => { if (!ctl.signal.aborted) setExtra(v ?? 'failed'); }, () => { if (!ctl.signal.aborted) setExtra('failed'); });
    }, 400);
    return () => { clearTimeout(timer); ctl.abort(); };
  }, [route, x.mi, lng, lat, on]);
  const town = townNear(p.at, 15);
  const wait = stopMin(p);
  const has = [p.trucks || p.truckStop ? 'truck access' : '', p.truckDiesel ? 'truck diesel' : p.diesel ? 'diesel' : '', p.showers ? 'showers' : '', p.toilets ? 'restrooms' : '', p.changing ? 'changing table' : ''].filter(Boolean).join(', ');
  const unknown = [p.kind === 'fuel' && !p.trucks && !p.truckStop && p.trucks === null ? 'Truck access not listed.' : '', diesel && p.diesel === null && !p.truckDiesel ? 'Diesel not listed.' : '', p.kind === 'rest' && p.toilets === null ? 'Restrooms not listed. It may only be a parking area.' : '', p.kind === 'rest' && p.toilets === false ? 'No restrooms.' : ''].filter(Boolean).join(' ');
  const brand = brandInfo(p.brand);
  return (
    <View style={{ gap: 9, paddingTop: 4 }}>
      <Txt size={15}>{`${has ? `Listed: ${has}. ` : ''}${unknown ? `${unknown} ` : ''}${hoursText(p.hours, eta, zone)}.`}</Txt>
      <GoogleDetails key={x.key} name={placeName(p)} at={p.at} />
      {!on ? <Txt size={15}>{extra === null ? 'Checking how much time it adds' : extra === 'failed' ? `Added driving time couldn't be checked. A stop here also counts ${wait} min.` : `Adds about ${Math.max(1, Math.round(extra / 60))} min of driving, plus a ${wait} min stop.`}</Txt> : null}
      <Btn quiet={on} busy={busy} label={on ? 'Remove stop' : 'Add stop'} onPress={onStop} />
      <View style={[s.chips, { flexWrap: 'wrap' }]}>
        {p.kind === 'fuel' ? <Btn quiet icon="open" label="Live price" style={s.half} onPress={() => go(livePrice(placeName(p), town, regionAt(p.at), p.at))} /> : null}
        <Btn quiet label="Navigate" style={s.half} onPress={onNav} />
        {p.kind === 'food' || p.kind === 'sight' ? <Btn quiet icon="open" label="Reviews" style={s.half} onPress={() => go(googleSearch([placeName(p), town, regionAt(p.at)].filter(Boolean).join(', ')))} /> : null}
        {brand?.site ? <Btn quiet icon="open" label={`${brand.name} site`} style={s.half} onPress={() => go(brand.site!)} /> : null}
      </View>
    </View>
  );
}

function DoneNote({ done, loading, error, route, end, noWeather, onUndo, onClose }: { done: Done; loading: boolean; error: unknown; route: string | undefined; end: string; noWeather: boolean; onUndo: () => void; onClose: () => void }) {
  const moved = route && route !== done.route ? ` Your route is now ${route.replace(/^Via/, 'via')}.` : '';
  const leave = done.leave && done.zone ? ` Leaving about ${weekday(done.leave, done.zone)} ${clock(Math.round(done.leave / 900) * 900, done.zone)}.` : '';
  return (
    <View style={{ paddingHorizontal: 16, paddingBottom: 8 }}>
      <Notice level={error ? 2 : null}>
        <Txt size={15}>{error ? `${done.text} The new route couldn't load. ${explain(error)}` : loading ? `${done.text} Updating your route` : `${done.text}${leave} ${end.replace('Arrive', 'You now arrive')}${noWeather ? ", not counting weather, because the forecast didn't load" : ''}.${moved}`}</Txt>
        <View style={s.chips}><Btn quiet label="Undo" style={{ flex: 1 }} onPress={onUndo} /><Btn quiet label="OK" style={{ flex: 1 }} onPress={onClose} /></View>
      </Notice>
    </View>
  );
}

const s = StyleSheet.create({
  gone: { display: 'none' },
  empty: { flex: 1, padding: 20, gap: 16 },
  line: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  busy: { width: 48, height: 48, alignItems: 'center', justifyContent: 'center' },
  filter: { flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 48, borderWidth: 1, borderRadius: 12, paddingHorizontal: 13, paddingVertical: 8 },
  chips: { flexDirection: 'row', gap: 8 },
  half: { flexGrow: 1, flexBasis: '45%', paddingHorizontal: 10 },
  town: { flexDirection: 'row', alignItems: 'center', gap: 10, borderRadius: 14, padding: 12 },
  townRow: { flexDirection: 'row', alignItems: 'center', gap: 10, borderBottomWidth: 1, paddingVertical: 11, minHeight: 60 },
  area: { flexDirection: 'row', alignItems: 'center', gap: 10, borderRadius: 10, paddingHorizontal: 12, paddingVertical: 10, marginTop: 10 },
  card: { borderBottomWidth: 1, paddingVertical: 8 },
  chosen: { borderWidth: 2, borderBottomWidth: 2, borderRadius: 14, paddingHorizontal: 10, marginVertical: 6 },
  tabs: { flexDirection: 'row', gap: 4, paddingHorizontal: 10, paddingBottom: 8 },
  pill: { position: 'absolute', left: 12, borderRadius: 10, paddingHorizontal: 12, paddingVertical: 9, elevation: 3, boxShadow: '0 1px 6px #0003' },
  townPill: { right: 12, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10, minHeight: 48, paddingVertical: 5 },
  over: { position: 'absolute', left: 12, right: 12, maxHeight: '55%', borderRadius: 14 },
  panel: { position: 'absolute', left: 0, right: 0, bottom: 0, borderTopLeftRadius: 18, borderTopRightRadius: 18, overflow: 'hidden', elevation: 8, boxShadow: '0 -1px 10px #0003' },
  foot: { paddingHorizontal: 16, paddingVertical: 8, borderTopWidth: 1 },
});
