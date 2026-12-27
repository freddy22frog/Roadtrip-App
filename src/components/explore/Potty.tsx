import { ActivityIndicator, Linking, View } from 'react-native';
import { googleDirections, googleSearch } from '../../domain/links';
import { BREAK_LIMITS, BREAK_MIN, type BreakPlan } from '../../domain/breaks';
import { hoursText } from '../../domain/hours';
import { placeName } from '../../domain/places';
import { LONG_GAP, type Restroom } from '../../domain/restrooms';
import { clock } from '../../domain/time';
import type { Position } from '../../explore';
import { useTheme } from '../../theme';
import { Sheet } from '../Sheet';
import { Btn, Chip, Icon, Notice, Txt } from '../ui';
import { SwitchRow, useLinks } from './parts';

export function Potty({ list, position, place, zone, locating, searching, missingAhead, error, onRetry, onLocate, onClose, kids }: {
  list: Restroom[]; position: Position | null; place: string; zone: (mi: number) => string; locating: boolean; searching: boolean;
  /** The first unsearched mile ahead, or null when everything is loaded */
  missingAhead: number | null; error: string | null; onRetry: () => void; onLocate: () => void; onClose: () => void; kids: Kids;
}) {
  const t = useTheme();
  const { go, notice } = useLinks();
  const shown = list.slice(0, 4);
  // Nothing beyond an unsearched stretch can be called the nearest
  const holdFirst = missingAhead !== null && position !== null && (!shown.length || missingAhead < shown[0].mi);
  const where = !position ? '' : position.how === 'gps' ? `Near ${place}, from your location`
    : position.how === 'estimate' ? `Near ${place}. This is a guess from your departure time.` : `From your start in ${place}`;
  const why = position && { denied: 'Location was not allowed.', blocked: 'Location is turned off for this app.', off: "This phone's location is turned off.", slow: "Your location couldn't be found." }[position.problem ?? 'slow'];
  return (
    <Sheet title="Next restrooms" onClose={onClose}>
      {locating ? <Wait text="Finding where you are" /> : (
        <>
          {where ? <Txt muted>{where}</Txt> : null}
          {position?.away != null ? <Notice>{`You're about ${Math.round(position.away)} miles from this route, so this list may not fit where you are.`}</Notice> : null}
          {position?.problem ? (
            <Notice level={null}><Txt>{why}</Txt>
              <Btn quiet label={position.problem === 'blocked' ? 'Open app settings' : 'Use my location'} onPress={() => (position.problem === 'blocked' ? void Linking.openSettings() : onLocate())} />
            </Notice>
          ) : null}
          {holdFirst ? (error ? <Notice level={2}><Txt>{`The road just ahead of you couldn't be searched. ${error}`}</Txt><Btn quiet label="Try again" onPress={onRetry} /></Notice>
            : searching ? <Wait text="Searching the road just ahead" /> : null) : null}
          {shown.map((r, i) => (
            <View key={r.key} style={{ gap: 9, paddingTop: 12, borderTopWidth: 1, borderColor: t.line }}>
              <View style={{ flexDirection: 'row', gap: 12 }}>
                <View style={{ width: 66 }}><Txt size={30} weight={800}>{r.minutes}</Txt><Txt size={13} muted>min away</Txt></View>
                <View style={{ flex: 1, gap: 2 }}>
                  <Txt size={17} weight={700}>{placeName(r.place)}</Txt>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5 }}><Icon name={r.confirmed ? 'check' : 'potty'} size={17} /><Txt size={14}>{r.confirmed ? 'Restroom listed' : 'Restroom likely'}</Txt></View>
                  <Txt size={14} muted>{[r.exit, r.place.kind === 'fuel' ? 'Gas here too' : null, r.place.changing ? 'Changing table' : null, hoursText(r.place.hours, r.arrive, zone(r.mi))].filter(Boolean).join('. ')}</Txt>
                </View>
              </View>
              {r.gap !== null && r.gap >= LONG_GAP ? (
                <Notice><Txt weight={700}>Last chance for a while</Txt><Txt size={14}>{r.last ? `No more listed before your destination, ${r.gap} min later.` : `The next one listed is ${r.gap} min later.`}</Txt></Notice>
              ) : null}
              <Btn quiet={i > 0 || holdFirst} icon="open" label={i === 0 && !holdFirst ? 'Go to the nearest' : 'Directions'} onPress={() => go(googleDirections(r.place.at))} />
            </View>
          ))}
          {!shown.length && !holdFirst ? <Txt>No restrooms are listed ahead on this route.</Txt> : null}
          <KidsAboard {...kids} list={list} zone={zone} />
          <Btn quiet icon="open" label="Search Google Maps near me" onPress={() => go(googleSearch('public restroom near me'))} />
          {notice}
          <Txt size={14} muted>{`${shown.length ? `Times are from ${clock(shown[0].arrive - shown[0].minutes * 60, zone(shown[0].mi))} and include the detour. ` : ''}"Likely" means a gas station with no restroom listed. Drivers: hand the phone to a passenger.`}</Txt>
        </>
      )}
    </Sheet>
  );
}
type Kids = {
  limit: number | null; onLimit: (minutes: number | null) => void; plan: BreakPlan | null;
  /** Breaks already on the trip */
  planned: number; onPlan: (breaks: Restroom[]) => void; busy: boolean;
};

function KidsAboard({ limit, onLimit, plan, planned, onPlan, busy, zone }: Kids & { list: Restroom[]; zone: (mi: number) => string }) {
  const t = useTheme();
  const n = plan?.breaks.length ?? 0;
  return (
    <View style={{ gap: 9, paddingTop: 12, borderTopWidth: 1, borderColor: t.line }}>
      <SwitchRow label="Kids aboard" note="Plan breaks before anyone gets desperate" value={limit !== null} onChange={(v) => onLimit(v ? 90 : null)} />
      {limit === null ? null : (
        <>
          <Txt weight={700}>Longest time between breaks</Txt>
          <View style={{ flexDirection: 'row', gap: 8 }}>
            {BREAK_LIMITS.map((m) => <Chip key={m} label={`${m} min`} on={limit === m} onPress={() => onLimit(m)} />)}
          </View>
          {!plan ? <Wait text="Opening saved places" /> : (
            <>
              {plan.breaks.map((r) => <Txt key={r.key} size={15}>{`${clock(r.arrive, zone(r.mi))}  ${placeName(r.place)}${r.exit ? `, ${r.exit}` : ''}`}</Txt>)}
              {plan.gaps.map((g) => <Notice key={g.fromMi}><Txt>{`No restroom is listed for ${g.minutes} min of driving after mile ${Math.round(g.fromMi)}.`}</Txt></Notice>)}
              {plan.unknown ? <Notice level={null}>Part of the road hasn&apos;t been searched yet, so breaks aren&apos;t planned there.</Notice> : null}
              {!n && !plan.gaps.length && !plan.unknown ? <Txt>{`Your stops already keep every drive within ${limit} min.`}</Txt> : null}
              {n ? <Btn busy={busy} label={`${planned ? 'Replace with' : 'Add'} ${n} ${n === 1 ? 'break' : 'breaks'}`} onPress={() => onPlan(plan.breaks)} /> : null}
              {n ? <Txt size={13} muted>{`${BREAK_MIN} min each. Times don't count the breaks before them.`}</Txt> : null}
            </>
          )}
          {planned ? <Btn quiet busy={busy} label="Remove planned breaks" onPress={() => onPlan([])} /> : null}
        </>
      )}
    </View>
  );
}

function Wait({ text }: { text: string }) {
  const t = useTheme();
  return <View style={{ flexDirection: 'row', gap: 10, alignItems: 'center', minHeight: 48 }}><ActivityIndicator color={t.act} /><Txt weight={600}>{text}</Txt></View>;
}
