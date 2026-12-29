import { useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import { BackHandler, KeyboardAvoidingView, PanResponder, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { SwitchRow } from '../components/explore/parts';
import { Input } from '../components/Screen';
import { Art } from '../components/setup/Art';
import { Choice } from '../components/setup/Choice';
import { Btn, Chip, Txt } from '../components/ui';
import { BRANDS } from '../domain/places';
import { chipsFor, DRIVE_HOURS, DRIVE_TIMES, hoursName, offeredStops, REWARDS, starsFrom, stopsFor } from '../domain/setup';
import { FUELS, type FuelKind, KINDS, preset, type Vehicle, type VehicleKind } from '../domain/vehicle';
import { type Choices, useChoices } from '../explore';
import { finishFirstRun } from '../services/firstRun';
import { useTheme } from '../theme';
import { useTrip } from '../trip';

const SLIDES = [
  ['Weather when you get there', 'The route is colored by the forecast for the time you\u2019d reach each part, not just where you start and end.'],
  ['Pick a better time to leave', 'Drag the departure slider to dodge snow, ice, storms and crosswinds. The app suggests the calmest time for weather. To avoid traffic, add a Google or free TomTom key in Settings: you\u2019ll see the expected delay for the time you set, so you can compare times.'],
  ['Explore along the way', 'Gas, hotels, food, sights and restrooms on your route, each with your arrival time. Road closures aren\u2019t included, so check 511 before you go.'],
];
const STEPS = ['Welcome', 'Your vehicle', 'Memberships', 'Gas stops', 'Driving habits', 'All set'];
const LAST = STEPS.length - 1;
const CLUBS = BRANDS.filter((b) => b.member).map((b) => b.name);
const toggle = (list: string[], name: string) => (list.includes(name) ? list.filter((x) => x !== name) : [...list, name]);
const amount = (s: string) => { const n = Number(s.replace(',', '.')); return n > 0 && Number.isFinite(n) ? n : null; };

export default function Onboarding() {
  const { ready, vehicles } = useTrip();
  const [choices, choose] = useChoices();
  // Saved answers have to be in hand before the form is filled from them
  return ready ? <Setup vehicle={vehicles[0]} choices={choices} choose={choose} /> : null;
}

function Setup({ vehicle, choices, choose }: { vehicle: Vehicle; choices: Choices; choose: (c: Partial<Choices>) => void }) {
  const t = useTheme();
  const inset = useSafeAreaInsets();
  const router = useRouter();
  const { saveVehicle } = useTrip();
  const [step, setStep] = useState(0);
  const [slide, setSlide] = useState(0);
  const [skipped, setSkipped] = useState(false);
  const [kind, setKind] = useState<VehicleKind>(vehicle.kind);
  const [fuel, setFuel] = useState<FuelKind>(vehicle.fuel);
  const [name, setName] = useState(vehicle.name === KINDS[vehicle.kind].name ? '' : vehicle.name);
  const [economy, setEconomy] = useState(String(vehicle.economy));
  const [tank, setTank] = useState(String(vehicle.tank));
  const [stops, setStops] = useState(() => chipsFor(choices.stars));
  const [members, setMembers] = useState(choices.members);
  const [rewards, setRewards] = useState(choices.rewards);
  const [preferMembers, setPreferMembers] = useState(choices.preferMembers);
  const [hours, setHours] = useState(choices.maxDriveHours);
  const [when, setWhen] = useState(choices.driveTime);

  /** Joining preselects its stops and lists them first. Leaving takes them off again. */
  const join = (name: string, mine: string[], set: (l: string[]) => void) => {
    const on = !mine.includes(name);
    set(toggle(mine, name));
    const kept = [...members, ...rewards].filter((x) => x !== name).flatMap(stopsFor);
    setStops((l) => (on ? [...new Set([...l, ...stopsFor(name)])] : l.filter((x) => !stopsFor(name).includes(x) || kept.includes(x))));
    if (on && !members.length && !rewards.length) setPreferMembers(true);
  };

  const ev = fuel === 'ev';
  const miles = amount(economy);
  const size = amount(tank);
  const range = miles && size ? Math.round(miles * size) : null;
  const called = name.trim() || KINDS[kind].name;
  const typical = (k: VehicleKind, f: FuelKind) => {
    setKind(k);
    setFuel(f);
    const p = preset(k, f);
    setEconomy(String(p.economy));
    setTank(String(p.tank));
  };

  const finish = () => {
    const same = kind === vehicle.kind && fuel === vehicle.fuel;
    const next: Vehicle = {
      ...vehicle, kind, fuel, name: called, economy: miles ?? vehicle.economy, tank: size ?? vehicle.tank,
      windSensitive: same ? vehicle.windSensitive : preset(kind, fuel).windSensitive,
      // A price for one fuel says nothing about another
      price: fuel === vehicle.fuel ? vehicle.price : null,
    };
    if (JSON.stringify(next) !== JSON.stringify(vehicle)) saveVehicle(next, true);
    choose({ stars: starsFrom(stops, choices.stars), members, rewards, preferMembers, maxDriveHours: hours, driveTime: when });
    finishFirstRun().catch(() => {});
    router.dismissTo('/');
  };
  const skip = () => {
    if (!range) typical(kind, fuel);
    setSkipped(true);
    setStep(LAST);
  };
  const next = () => {
    if (step === 0 && slide < SLIDES.length - 1) setSlide(slide + 1);
    else if (step === LAST) finish();
    else if (step !== 1 || range) setStep(step + 1);
  };
  const back = () => {
    if (step === 0) setSlide(Math.max(0, slide - 1));
    else setStep(step - 1);
  };
  const first = step === 0 && slide === 0;
  // Android's Back button goes back a step. On the first one it does what it usually does.
  useEffect(() => {
    if (first) return;
    const sub = BackHandler.addEventListener('hardwareBackPress', () => { back(); return true; });
    return () => sub.remove();
  });
  // A sideways swipe moves between steps
  const swipe = PanResponder.create({
    onMoveShouldSetPanResponder: (_, g) => Math.abs(g.dx) > 24 && Math.abs(g.dx) > Math.abs(g.dy) * 2,
    onPanResponderRelease: (_, g) => { if (g.dx < -60 && step < LAST) next(); else if (g.dx > 60) back(); },
  });

  const chips = { flexDirection: 'row', flexWrap: 'wrap', gap: 8 } as const;
  const heading = (title: string, note: string) => (
    <View style={{ gap: 6 }}><Txt size={25} weight={800} accessibilityRole="header">{title}</Txt><Txt muted>{note}</Txt></View>
  );
  const recap = (to: number, label: string, value: string) => (
    <Pressable key={label} accessibilityRole="button" accessibilityLabel={`${label}: ${value}. Change`} onPress={() => setStep(to)} style={[s.recap, { borderColor: t.line }]}>
      <View style={{ flex: 1 }}><Txt size={14} muted>{label}</Txt><Txt weight={700}>{value}</Txt></View>
      <Txt weight={700} color={t.act}>Change</Txt>
    </Pressable>
  );
  const joined = [...members, ...rewards];

  return (
    <KeyboardAvoidingView behavior="padding" style={{ flex: 1, backgroundColor: t.sheet }}>
      <View style={{ flex: 1, paddingTop: inset.top + 8, paddingBottom: inset.bottom }}>
        <View style={s.top}>
          <View style={s.progress} accessible accessibilityRole="progressbar" accessibilityLabel={`Step ${step + 1} of ${STEPS.length}, ${STEPS[step]}`}>
            {STEPS.map((x, i) => <View key={x} style={[s.bit, { backgroundColor: i <= step ? t.act : t.line }]} />)}
          </View>
          {step < LAST ? <Pressable accessibilityRole="button" onPress={skip} style={s.skip}><Txt weight={700} color={t.act}>Skip for now</Txt></Pressable> : <View style={s.skip} />}
        </View>
        <ScrollView key={step} keyboardShouldPersistTaps="handled" contentContainerStyle={s.body} {...swipe.panHandlers}>
          {step === 0 ? (
            <>
              <Art slide={slide} />
              {heading(SLIDES[slide][0], SLIDES[slide][1])}
              <View style={s.dots}>
                {SLIDES.map((x, i) => (
                  <Pressable key={x[0]} accessibilityRole="button" accessibilityLabel={`Highlight ${i + 1} of ${SLIDES.length}`} accessibilityState={{ selected: i === slide }} onPress={() => setSlide(i)} style={s.dotTap}>
                    <View style={{ width: i === slide ? 24 : 9, height: 9, borderRadius: 5, backgroundColor: i === slide ? t.act : t.border }} />
                  </Pressable>
                ))}
              </View>
            </>
          ) : step === 1 ? (
            <>
              {heading('What are you driving?', 'Used for range, gas stops, fuel cost and wind warnings.')}
              <View style={chips}>{(Object.keys(KINDS) as VehicleKind[]).map((k) => <Chip key={k} label={KINDS[k].name} on={k === kind} onPress={() => typical(k, fuel)} />)}</View>
              <View style={{ flexDirection: 'row' }}><Input label="Name, optional" value={name} onChangeText={setName} placeholder={KINDS[kind].name} maxLength={40} /></View>
              <Txt weight={700}>Fuel</Txt>
              <View style={chips}>{(Object.keys(FUELS) as FuelKind[]).map((f) => <Chip key={f} label={FUELS[f]} on={f === fuel} onPress={() => typical(kind, f)} />)}</View>
              <View style={{ flexDirection: 'row', gap: 10 }}>
                <Input label={ev ? 'Miles per kWh' : 'Miles per gallon, highway'} value={economy} onChangeText={setEconomy} keyboardType="decimal-pad" />
                <Input label={ev ? 'Battery, kWh' : 'Tank, gallons'} value={tank} onChangeText={setTank} keyboardType="decimal-pad" />
              </View>
              <View accessibilityLiveRegion="polite" style={[s.range, { borderColor: t.act }]}>
                <Txt size={14} muted>Estimated range</Txt>
                <Txt size={19} weight={700}>{range ? `${size} ${ev ? 'kWh' : 'gal'} \u00d7 ${miles} ${ev ? 'mi/kWh' : 'MPG'} = about ${range} mi` : 'Enter both numbers to see your range'}</Txt>
              </View>
              <Txt size={14} muted>Typical numbers for the type. Change them to match yours.</Txt>
            </>
          ) : step === 2 ? (
            <>
              {heading('Any memberships?', 'Nothing to sign in to. This only changes what Explore shows.')}
              <View>
                {CLUBS.map((n) => <SwitchRow key={n} label={n} note={`${n} pumps only show if this is on`} value={members.includes(n)} onChange={() => join(n, members, setMembers)} />)}
                {REWARDS.map((r) => <SwitchRow key={r.name} label={r.name} note={r.note} value={rewards.includes(r.name)} onChange={() => join(r.name, rewards, setRewards)} />)}
                <SwitchRow label="Put my membership stations first" note="If they're within about 2 miles of the route" value={preferMembers} onChange={setPreferMembers} />
              </View>
            </>
          ) : step === 3 ? (
            <>
              {heading('Where do you like to stop?', 'Your picks get a star in Explore. Ones from your memberships are already on.')}
              <View style={chips}>{offeredStops([...members, ...rewards], stops).map((n) => <Chip key={n} label={n} on={stops.includes(n)} onPress={() => setStops(toggle(stops, n))} />)}</View>
            </>
          ) : step === 4 ? (
            <>
              {heading('How do you like to drive?', 'Used to suggest when to leave and where to stop for the night.')}
              <Txt weight={700}>Most driving in one day</Txt>
              <View style={chips}>{DRIVE_HOURS.map((h) => <Chip key={h} label={hoursName(h)} on={h === hours} onPress={() => setHours(h)} />)}</View>
              <Txt weight={700}>When you like to drive</Txt>
              <View>{DRIVE_TIMES.map((d) => <Choice key={d.id} label={d.name} note={d.note} on={when === d.id} onPress={() => setWhen(d.id)} />)}</View>
            </>
          ) : (
            <>
              {heading('You\u2019re all set', skipped ? 'Using the usual starting choices for anything you skipped.' : 'Here\u2019s what will be saved.')}
              <View>
                {recap(1, 'Vehicle', called)}
                {recap(1, 'Fuel and range', `${FUELS[fuel]}, ${range ? `about ${range} mi` : 'range not set'}`)}
                {recap(2, 'Memberships', joined.join(', ') || 'None')}
                {recap(2, 'Membership stations first', preferMembers ? 'Yes' : 'No')}
                {recap(3, 'Favorite stops', stops.join(', ') || 'None')}
                {recap(4, 'Most driving in a day', hoursName(hours))}
                {recap(4, 'Time of day', DRIVE_TIMES.find((d) => d.id === when)!.name)}
              </View>
              <Txt size={14} muted>You can change all of this later in Settings.</Txt>
            </>
          )}
        </ScrollView>
        <View style={[s.foot, { borderColor: t.line }]}>
          {first ? null : <Btn quiet label="Back" onPress={back} style={{ flex: 1 }} />}
          <Btn label={step === LAST ? 'Start Planning' : 'Next'} onPress={next} disabled={step === 1 && !range} style={{ flex: 2 }} />
        </View>
      </View>
    </KeyboardAvoidingView>
  );
}
const s = StyleSheet.create({
  top: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 16 },
  progress: { flex: 1, flexDirection: 'row', gap: 5 },
  bit: { flex: 1, height: 6, borderRadius: 3 },
  skip: { minHeight: 48, justifyContent: 'center' },
  body: { padding: 16, gap: 14 },
  dots: { flexDirection: 'row', justifyContent: 'center' },
  dotTap: { width: 48, height: 40, alignItems: 'center', justifyContent: 'center' },
  range: { borderWidth: 2, borderRadius: 14, padding: 12 },
  recap: { flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 60, paddingVertical: 8, borderBottomWidth: 1 },
  foot: { flexDirection: 'row', gap: 8, padding: 12, borderTopWidth: 1 },
});
