import { Section } from '../../components/checks';
import { SwitchRow } from '../../components/explore/parts';
import { Screen } from '../../components/Screen';
import { BRANDS } from '../../domain/places';
import { useChoices } from '../../explore';

export default function Gas() {
  const [{ stars, members }, choose] = useChoices();
  const toggle = (list: string[], name: string) => (list.includes(name) ? list.filter((x) => x !== name) : [...list, name]);
  return (
    <Screen title="Gas brands">
      <Section title="Memberships" note="Members-only gas stays hidden in Explore until you turn it on.">
        {BRANDS.filter((b) => b.member).map((b) => <SwitchRow key={b.name} label={b.name} value={members.includes(b.name)} onChange={() => choose({ members: toggle(members, b.name) })} />)}
      </Section>
      <Section title="Favorite brands" note="Listed first at each exit. To see only these, use Filters in Explore.">
        {BRANDS.filter((b) => !b.member).map((b) => <SwitchRow key={b.name} label={b.name} note={b.truck ? 'Truck stop' : undefined} value={stars.includes(b.name)} onChange={() => choose({ stars: toggle(stars, b.name) })} />)}
      </Section>
    </Screen>
  );
}
