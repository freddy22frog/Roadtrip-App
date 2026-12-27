import { Section } from '../../components/checks';
import { SwitchRow } from '../../components/explore/parts';
import { Screen } from '../../components/Screen';
import { BRANDS } from '../../domain/places';
import { REWARDS } from '../../domain/setup';
import { useChoices } from '../../explore';

export default function Gas() {
  const [{ stars, members, rewards, preferMembers }, choose] = useChoices();
  const toggle = (list: string[], name: string) => (list.includes(name) ? list.filter((x) => x !== name) : [...list, name]);
  return (
    <Screen title="Gas brands">
      <Section title="Memberships" note="Members-only gas stays hidden in Explore until you turn it on.">
        {BRANDS.filter((b) => b.member).map((b) => <SwitchRow key={b.name} label={b.name} value={members.includes(b.name)} onChange={() => choose({ members: toggle(members, b.name) })} />)}
      </Section>
      <Section title="Rewards programs" note="Their stations get a star in Explore.">
        {REWARDS.map((r) => <SwitchRow key={r.name} label={r.name} note={r.note} value={rewards.includes(r.name)} onChange={() => choose({ rewards: toggle(rewards, r.name) })} />)}
        <SwitchRow label="Put my membership stations first" note="If they're within about 2 miles of the route" value={preferMembers} onChange={(v) => choose({ preferMembers: v })} />
      </Section>
      <Section title="Favorite brands" note="Listed first at each exit. To see only these, use Filters in Explore.">
        {BRANDS.filter((b) => !b.member || members.includes(b.name)).map((b) => <SwitchRow key={b.name} label={b.name} note={b.truck ? 'Truck stop' : undefined} value={stars.includes(b.name)} onChange={() => choose({ stars: toggle(stars, b.name) })} />)}
      </Section>
    </Screen>
  );
}
