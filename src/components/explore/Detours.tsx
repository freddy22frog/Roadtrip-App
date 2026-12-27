import { useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, View } from 'react-native';
import byways from '../../data/byways.json';
import { type Byway, type Nearby, nearestMi, takeDetour, winterShut } from '../../domain/detours';
import { pointAt } from '../../domain/geo';
import { regionAt, townNear } from '../../domain/towns';
import { STATE_NAMES } from '../../domain/states';
import { duration } from '../../domain/time';
import { buildTimeline, timeAt, zoneAt } from '../../domain/timeline';
import type { Piece, RiskLevel, Stop, Timeline } from '../../domain/types';
import { explain } from '../../services/http';
import { fetchPlan } from '../../services/plan';
import { useTheme } from '../../theme';
import type { Option, Trip } from '../../trip';
import { Btn, Icon, levelName, RiskIcon, Txt } from '../ui';

export const BYWAYS = byways as unknown as Byway[];

/** The stops you'd have after taking it */
export const withDetour = (option: Option, stops: Stop[], d: Nearby) => takeDetour(stops, option.route.stopMi, d, (at, name) => {
  const region = regionAt(at);
  return { name, region: (region && STATE_NAMES[region]?.name) ?? '', lng: at[0], lat: at[1], timeZone: zoneAt(option.timeline, d.from) };
});

const worst = (pieces: Piece[], from: number, to: number): RiskLevel => {
  const levels = pieces.filter((p) => p.toMi >= from && p.fromMi <= to).map((p) => p.risk.level);
  const known = levels.filter((l) => l !== null);
  return known.length ? (Math.max(...known) as RiskLevel) : null;
};
type Compared = { seconds: number; miles: number; main: RiskLevel; detour: RiskLevel };

/** Routes and forecasts the trip both ways, leaving out traffic and official alerts so they're like for like */
function useCompare(on: boolean, d: Nearby, option: Option, trip: Trip) {
  const [result, setResult] = useState<{ key: string; value?: Compared; error?: unknown } | null>(null);
  const [tries, setTries] = useState(0);
  const { from, to, stops, depart } = trip.plan;
  const key = `${d.byway.id}/${option.route.miles.toFixed(1)}/${depart}/${trip.vehicle.windSensitive}/${tries}`;
  useEffect(() => {
    if (!on || !from || !to) return;
    const ctl = new AbortController();
    void (async () => {
      try {
        const next = withDetour(option, stops, d).stops;
        const wait = (l: Stop[]) => l.reduce((a, s) => a + s.minutes * 60, 0);
        const [plan] = await fetchPlan([from, ...next.map((s) => s.place), to], depart, wait(next), Math.floor(Date.now() / 1000), ctl.signal);
        const time = (route: typeof plan.route, forecasts: typeof plan.forecasts, list: Stop[]): Timeline =>
          buildTimeline(route, forecasts, depart, { trafficSec: null, fallbackZone: from.timeZone, windSensitive: trip.vehicle.windSensitive, stopMinutes: list.map((s) => s.minutes) });
        const before = time(option.route, option.forecasts, stops);
        const after = time(plan.route, plan.forecasts, next);
        // Where the new route covers the replaced stretch
        const own = next.flatMap((s, i) => (s.detour === d.byway.id ? [plan.route.stopMi[i]] : []));
        const meet = (mi: number) => nearestMi(plan.route, pointAt(option.route, mi)).mi;
        if (ctl.signal.aborted) return;
        setResult({ key, value: {
          seconds: after.arrive - after.depart - (before.arrive - before.depart), miles: plan.route.miles - option.route.miles,
          main: worst(before.pieces, d.from, d.to), detour: worst(after.pieces, Math.min(meet(d.from), ...own), Math.max(meet(d.to), ...own)),
        } });
      } catch (error) {
        if (!ctl.signal.aborted) setResult({ key, error });
      }
    })();
    return () => ctl.abort();
    // The key covers what the answer depends on
  }, [on, key]); // eslint-disable-line react-hooks/exhaustive-deps
  const have = result?.key === key ? result : null;
  return { value: have?.value, error: have?.error, retry: () => setTries((n) => n + 1) };
}

export function DetourCard({ d, option, trip, open, selected, onPress, onTake, onRemove }: {
  d: Nearby; option: Option; trip: Trip; open: boolean; selected: boolean; onPress: () => void; onTake: () => void; onRemove: () => void;
}) {
  const t = useTheme();
  const at = timeAt(option.timeline, d.from);
  const zone = zoneAt(option.timeline, d.from);
  const shut = winterShut(d.byway, at, zone);
  const c = useCompare(open && !d.taken && !shut, d, option, trip);
  const town = townNear(pointAt(option.route, d.from), 25);
  const dropped = open && !d.taken ? withDetour(option, trip.plan.stops, d).dropped : [];
  return (
    <View style={{ gap: 9 }}>
      <Pressable accessibilityRole="button" accessibilityState={{ expanded: open, selected }} onPress={onPress} style={({ pressed }) => [s.row, { opacity: pressed ? 0.7 : 1 }]}>
        <View style={[s.icon, { backgroundColor: d.taken ? t.act : t.sheet, borderColor: d.taken ? t.act : t.line }]}><Icon name="scenic" size={22} color={d.taken ? t.onAct : t.ink} /></View>
        <View style={{ flex: 1 }}>
          <Txt size={17} weight={700}>{d.byway.name}</Txt>
          <Txt size={14} muted>{`${d.byway.road}${d.taken ? '. On your trip' : `. Leave the route ${town ? `near ${town}` : `at mile ${Math.round(d.from)}`}`}`}</Txt>
          {shut ? <Txt size={14} weight={700}>Usually closed in winter</Txt> : null}
        </View>
      </Pressable>
      {open ? (
        <>
          <Txt size={15}>{`${d.byway.about}.`}</Txt>
          {d.taken || shut ? null : c.value ? (
            <View style={[s.table, { borderColor: t.line }]}>
              <Txt weight={700}>{`${c.value.seconds >= 60 ? `${duration(c.value.seconds)} longer` : c.value.seconds <= -60 ? `${duration(-c.value.seconds)} shorter` : 'About the same time'}, ${Math.abs(Math.round(c.value.miles))} mi ${c.value.miles < 0 ? 'less' : 'more'}`}</Txt>
              {([['Main road', c.value.main], ['Detour', c.value.detour]] as const).map(([name, level]) => (
                <View key={name} style={s.row}>
                  <Txt size={15} style={{ flex: 1 }}>{name}</Txt>
                  <RiskIcon level={level} size={16} /><Txt size={15} weight={600}>{level === null ? 'Not known' : `${levelName(level)} risk`}</Txt>
                </View>
              ))}
              <Txt size={13} muted>Forecast only, without traffic. Official alerts show once it&apos;s on your trip.</Txt>
            </View>
          ) : c.error ? (
            <View style={{ gap: 8 }}><Txt size={15}>{`The two couldn't be compared. ${explain(c.error)}`}</Txt><Btn quiet label="Compare again" onPress={c.retry} /></View>
          ) : <View style={s.row}><ActivityIndicator color={t.act} /><Txt size={14}>Comparing with the main road</Txt></View>}
          {dropped.length ? <Txt size={15} weight={700}>{`Removes your stop${dropped.length === 1 ? '' : 's'} on the skipped stretch: ${dropped.join(', ')}.`}</Txt> : null}
          {!d.taken && trip.index > 0 ? <Txt size={15} weight={700}>Taking it replans from the main route, not the alternate you picked.</Txt> : null}
          {d.taken ? <Btn quiet busy={trip.loading} label="Remove detour" onPress={onRemove} />
            : <Btn busy={trip.loading} disabled={shut} label={shut ? 'Not available this season' : 'Take this detour'} onPress={onTake} />}
          {shut ? null : <Txt size={13} muted>Check that the road is open before you go.</Txt>}
        </>
      ) : null}
    </View>
  );
}
const s = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 11 },
  icon: { width: 48, height: 48, borderRadius: 12, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  table: { borderWidth: 1, borderRadius: 12, padding: 12, gap: 8 },
});
