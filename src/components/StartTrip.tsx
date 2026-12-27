import { useState } from 'react';
import { groupStops } from '../domain/detours';
import { googleTrip, wazeDirections } from '../domain/links';
import { clock, monthDay, weekday } from '../domain/time';
import type { Place, Stop } from '../domain/types';
import { useLinks } from './explore/parts';
import { Sheet } from './Sheet';
import { Btn, Notice, Txt } from './ui';

const nowSec = () => Math.floor(Date.now() / 1000);

/** Hands the trip to a navigation app. Road Trip itself has no turn-by-turn directions. */
export function StartTrip({ to, stops, stopEta, depart, arrive, zone, onLeaveNow, onClose }: {
  to: Place; stops: Stop[]; stopEta: number[]; depart: number; arrive: number; zone: string; onLeaveNow: () => void; onClose: () => void;
}) {
  const { go, notice } = useLinks();
  const [now] = useState(nowSec);
  // On the road, stops you should already have left aren't sent, or the directions would turn you around
  const driving = depart < now && now < arrive;
  const left = stops.filter((s, i) => !driving || stopEta[i] === undefined || stopEta[i] + s.minutes * 60 > now);
  const skipped = stops.length - left.length;
  const places = [...left.map((s) => s.place), to];
  const parts = googleTrip(places);
  // A scenic detour is several points, but one thing you added
  const count = groupStops(left).length;
  return (
    <Sheet title="Send to Maps/Waze" onClose={onClose}>
      {Math.abs(depart - now) > 300 ? (
        <Notice level={null}>
          <Txt>{`This trip is planned to leave ${weekday(depart, zone)}, ${monthDay(depart, zone)} at ${clock(depart, zone)}. Forecasts and arrival times use that.`}</Txt>
          <Btn quiet label="I'm leaving now" onPress={onLeaveNow} />
        </Notice>
      ) : null}
      {parts.map((url, i) => <Btn key={url} quiet={i > 0} icon="open" label={parts.length > 1 ? `Google Maps, part ${i + 1} of ${parts.length}` : 'Google Maps'} onPress={() => go(url)} />)}
      <Txt size={14} muted>{`${left.length ? `Goes through your ${count === 1 ? 'stop' : `${count} stops`}, then ` : 'Goes '}to ${to.name}.${skipped ? ` Leaves out ${skipped === 1 ? 'a stop' : `${skipped} stops`} you should have passed by now. Not on the road yet? Tap I'm leaving now.` : ''}`}</Txt>
      {places.map((p, i) => <Btn key={`${i}${p.lat}`} quiet icon="open" label={`Waze to ${p.name}`} onPress={() => go(wazeDirections([p.lng, p.lat]))} />)}
      {notice}
      <Txt size={14} muted>{`${left.length ? 'Waze takes one place at a time, so come back here at each stop. ' : ''}These apps choose their own roads, which can differ from the route and weather shown here.`}</Txt>
    </Sheet>
  );
}
