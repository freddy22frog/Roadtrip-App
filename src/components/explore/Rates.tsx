import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { rateLinks } from '../../domain/links';
import { placeName } from '../../domain/places';
import { clock, dayText } from '../../domain/time';
import type { FoundPlace } from '../../domain/places';
import type { Choices, StayTown } from '../../explore';
import { useTheme } from '../../theme';
import { Sheet } from '../Sheet';
import { Icon, Txt } from '../ui';
import { Stepper, useLinks } from './parts';

export function Rates({ town, hotel, night, arrive, zone, today, choices, onChange, onClose }: {
  town: StayTown; hotel: FoundPlace | null; night: number; arrive: number; zone: string; today: number;
  choices: Choices; onChange: (c: Partial<Choices>) => void; onClose: () => void;
}) {
  const t = useTheme();
  const { go, notice } = useLinks();
  const [checkIn, setCheckIn] = useState(night);
  const [nights, setNights] = useState(1);
  const { adults, children } = choices;
  const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;
  const links = rateLinks({ town: town.name, region: town.region, at: town.at, checkIn, nights, adults, children, hotel: hotel && { name: placeName(hotel), brand: hotel.brand, code: hotel.code } });
  return (
    <Sheet title="Check rates" onClose={onClose}>
      <Txt muted>{`${hotel ? `${placeName(hotel)}, ` : ''}${town.name}, ${town.region}`}</Txt>
      <View>
        <Stepper label="Check in" value={dayText(checkIn)} less="Earlier check-in" more="Later check-in" lowest={checkIn <= today} onLess={() => setCheckIn(checkIn - 1)} onMore={() => setCheckIn(checkIn + 1)} />
        <Stepper label="Nights" value={String(nights)} less="Fewer nights" more="More nights" lowest={nights <= 1} onLess={() => setNights(nights - 1)} onMore={() => setNights(Math.min(28, nights + 1))} />
        <Stepper label="Adults" value={String(adults)} less="Fewer adults" more="More adults" lowest={adults <= 1} onLess={() => onChange({ adults: adults - 1 })} onMore={() => onChange({ adults: Math.min(16, adults + 1) })} />
        <Stepper label="Children" value={String(children)} less="Fewer children" more="More children" lowest={children <= 0} onLess={() => onChange({ children: children - 1 })} onMore={() => onChange({ children: Math.min(10, children + 1) })} />
      </View>
      <Txt size={14} muted>{arrive ? `Check-in follows your arrival, ${dayText(night)} around ${clock(arrive, zone)}.` : 'Set the day you want to check in.'}</Txt>
      <Txt weight={700} accessibilityLiveRegion="polite">{`${dayText(checkIn)} to ${dayText(checkIn + nights)}, ${plural(adults, 'adult', 'adults')}${children ? `, ${plural(children, 'child', 'children')}` : ''}`}</Txt>
      {links.map((l) => (
        <Pressable key={l.name} accessibilityRole="link" onPress={() => go(l.url)} style={({ pressed }) => [s.link, { borderColor: t.line, backgroundColor: pressed ? t.raise : undefined }]}>
          <View style={{ flex: 1 }}><Txt weight={700}>{l.name}</Txt><Txt size={14} muted>{l.note}</Txt></View>
          <Icon name="open" size={20} />
        </Pressable>
      ))}
      {notice}
      <Txt size={14} muted>Check the dates again on each site before you book. Prices and booking happen there, not in this app.</Txt>
    </Sheet>
  );
}
const s = StyleSheet.create({ link: { flexDirection: 'row', alignItems: 'center', gap: 10, borderWidth: 1, borderRadius: 12, paddingHorizontal: 14, paddingVertical: 11, minHeight: 60 } });
