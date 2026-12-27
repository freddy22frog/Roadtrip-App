import { View } from 'react-native';
import { BRANDS } from '../../domain/places';
import type { Along } from '../../domain/corridor';
import type { Choices } from '../../explore';
import { Sheet } from '../Sheet';
import { Btn, Txt } from '../ui';
import { SwitchRow } from './parts';

export function Filters({ all, choices, large, onChange, onClose }: { all: Along[]; choices: Choices; large: boolean; onChange: (c: Partial<Choices>) => void; onClose: () => void }) {
  const count = new Map<string, number>();
  for (const x of all) if (x.place.kind === 'fuel' && x.place.brand) count.set(x.place.brand, (count.get(x.place.brand) ?? 0) + 1);
  const toggle = (list: string[], name: string) => (list.includes(name) ? list.filter((x) => x !== name) : [...list, name]);
  const note = (b: (typeof BRANDS)[number]) => `${b.truck ? 'Truck stop, ' : ''}${count.has(b.name) ? `${count.get(b.name)} on this route` : b.truck ? 'none found on this route' : 'None found on this route'}`;
  const brands = BRANDS.filter((b) => !b.member && (b.truck || count.has(b.name) || choices.stars.includes(b.name)));
  return (
    <Sheet title="Brands and vehicle" onClose={onClose}>
      <View>
        <Txt size={18} weight={800} accessibilityRole="header">Vehicle</Txt>
        <SwitchRow label="Large vehicle" note="Only truck stops and stations with truck access listed" value={large} onChange={(v) => onChange({ large: v })} />
      </View>
      <View>
        <Txt size={18} weight={800} accessibilityRole="header">Memberships</Txt>
        {BRANDS.filter((b) => b.member).map((b) => <SwitchRow key={b.name} label={b.name} note="Members-only fuel, hidden until you turn it on" value={choices.members.includes(b.name)} onChange={() => onChange({ members: toggle(choices.members, b.name) })} />)}
      </View>
      <View>
        <Txt size={18} weight={800} accessibilityRole="header">Favorite brands</Txt>
        <Txt size={14} muted>Favorites are listed first at each exit. Tap Favorites to see only these.</Txt>
        {brands.map((b) => <SwitchRow key={b.name} label={b.name} note={note(b)} value={choices.stars.includes(b.name)} onChange={() => onChange({ stars: toggle(choices.stars, b.name) })} />)}
      </View>
      <Btn label="Done" onPress={onClose} />
    </Sheet>
  );
}
