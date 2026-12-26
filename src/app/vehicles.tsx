import { useState } from 'react';
import { Pressable, StyleSheet, Switch, View } from 'react-native';
import { Input, Screen } from '../components/Screen';
import { Btn, Notice, Txt } from '../components/ui';
import { newId } from '../domain/trips';
import { FUELS, type FuelKind, KINDS, preset, validVehicle, type Vehicle, type VehicleKind } from '../domain/vehicle';
import { useTheme } from '../theme';
import { useTrip } from '../trip';

const describe = (v: Vehicle) => `${FUELS[v.fuel]}, ${v.economy} ${v.fuel === 'ev' ? 'mi per kWh' : 'mpg'}, about ${Math.round(v.economy * v.tank)} mi range`;

export default function Vehicles() {
  const t = useTheme();
  const trip = useTrip();
  const [edit, setEdit] = useState<Vehicle | null>(null);
  if (edit) return <Editor key={edit.id} start={edit} isDefault={trip.vehicles[0].id === edit.id} canDelete={trip.vehicles.length > 1 && trip.vehicles.some((v) => v.id === edit.id)} onClose={() => setEdit(null)} />;
  return (
    <Screen title="Vehicle">
      <Txt muted>Tap a vehicle to use it for this trip.</Txt>
      {trip.vehicles.map((v, i) => {
        const on = v.id === trip.vehicle.id;
        return (
          <View key={v.id} style={[s.card, { borderColor: on ? t.act : t.line }]}>
            <Pressable accessibilityRole="button" accessibilityState={{ selected: on }} onPress={() => trip.useVehicle(v.id)} style={{ flex: 1 }}>
              <Txt size={18} weight={700}>{v.name}</Txt>
              <Txt size={14} muted>{describe(v)}</Txt>
              <Txt size={14} muted>{[i === 0 ? 'Default' : '', on ? 'Used for this trip' : '', v.windSensitive ? 'Earlier wind warnings' : ''].filter(Boolean).join(', ')}</Txt>
            </Pressable>
            <Btn quiet label="Edit" onPress={() => setEdit(v)} />
          </View>
        );
      })}
      <Btn label="Add a vehicle" onPress={() => setEdit({ id: newId(), name: KINDS.sedan.name, kind: 'sedan', fuel: 'regular', price: null, ...preset('sedan', 'regular') })} />
    </Screen>
  );
}

function Editor({ start, isDefault, canDelete, onClose }: { start: Vehicle; isDefault: boolean; canDelete: boolean; onClose: () => void }) {
  const t = useTheme();
  const trip = useTrip();
  const [v, setV] = useState(start);
  const [text, setText] = useState({ economy: String(start.economy), tank: String(start.tank), price: start.price === null ? '' : String(start.price) });
  const [asDefault, setAsDefault] = useState(isDefault);
  const [bad, setBad] = useState(false);
  const ev = v.fuel === 'ev';

  const pick = (kind: VehicleKind, fuel: FuelKind) => {
    const p = preset(kind, fuel);
    // Keep a name you typed, but let a preset name follow the type
    const name = Object.values(KINDS).some((k) => k.name === v.name) ? KINDS[kind].name : v.name;
    setV({ ...v, kind, fuel, name, ...p });
    setText({ economy: String(p.economy), tank: String(p.tank), price: fuel === v.fuel ? text.price : '' });
  };
  const save = () => {
    const n = (x: string) => (x.trim() ? Number(x.replace(',', '.')) : NaN);
    const next = { ...v, name: v.name.trim(), economy: n(text.economy), tank: n(text.tank), price: text.price.trim() ? n(text.price) : null };
    if (!validVehicle(next)) return setBad(true);
    trip.saveVehicle(next, asDefault);
    onClose();
  };
  const chips = <K extends string>(items: [K, string][], now: K, set: (k: K) => void) => (
    <View style={s.chips}>
      {items.map(([k, name]) => (
        <Pressable key={k} accessibilityRole="button" accessibilityState={{ selected: k === now }} onPress={() => set(k)}
          style={[s.chip, { backgroundColor: k === now ? t.act : t.raise, borderColor: k === now ? t.act : t.line }]}>
          <Txt size={15} weight={600} color={k === now ? t.onAct : t.ink}>{name}</Txt>
        </Pressable>
      ))}
    </View>
  );
  return (
    <Screen title="Edit vehicle" footer={
      <View style={s.row}><Btn quiet label="Cancel" onPress={onClose} style={{ flex: 1 }} /><Btn label="Save vehicle" onPress={save} style={{ flex: 2 }} /></View>
    }>
      {bad ? <Notice level={2}>Enter a name, and numbers above zero for efficiency and tank size. Price can be blank.</Notice> : null}
      <Input label="Name" value={v.name} onChangeText={(name) => setV({ ...v, name })} maxLength={40} />
      {chips(Object.entries(KINDS).map(([k, x]) => [k as VehicleKind, x.name]), v.kind, (k) => pick(k, v.fuel))}
      {chips(Object.entries(FUELS) as [FuelKind, string][], v.fuel, (f) => pick(v.kind, f))}
      <View style={s.row}>
        <Input label={ev ? 'Miles per kWh' : 'Miles per gallon'} keyboardType="decimal-pad" value={text.economy} onChangeText={(economy) => setText({ ...text, economy })} />
        <Input label={ev ? 'Battery, kWh' : 'Tank, gallons'} keyboardType="decimal-pad" value={text.tank} onChangeText={(tank) => setText({ ...text, tank })} />
      </View>
      <Input label={`Price per ${ev ? 'kWh' : 'gallon'}, optional`} placeholder="Used for trip cost" keyboardType="decimal-pad" value={text.price} onChangeText={(price) => setText({ ...text, price })} />
      <Txt size={14} muted>Starting numbers are typical for the type. Change them to match your vehicle.</Txt>
      <Toggle label="Earlier wind warnings" note="Warns 10 mph sooner. Best for tall or towed vehicles and motorcycles." value={v.windSensitive} onChange={(windSensitive) => setV({ ...v, windSensitive })} />
      {isDefault ? <Txt muted>This is your default vehicle.</Txt> : <Toggle label="Make this my default" note="Used for new trips." value={asDefault} onChange={setAsDefault} />}
      {canDelete ? <Btn quiet label="Delete vehicle" onPress={() => { trip.deleteVehicle(v.id); onClose(); }} /> : null}
    </Screen>
  );
}
function Toggle({ label, note, value, onChange }: { label: string; note: string; value: boolean; onChange: (v: boolean) => void }) {
  const t = useTheme();
  return (
    <View style={s.row}>
      <View style={{ flex: 1 }}><Txt weight={700}>{label}</Txt><Txt size={14} muted>{note}</Txt></View>
      <Switch accessibilityLabel={label} value={value} onValueChange={onChange} trackColor={{ true: t.act, false: t.border }} thumbColor={t.sheet} />
    </View>
  );
}
const s = StyleSheet.create({
  card: { flexDirection: 'row', alignItems: 'center', gap: 10, borderWidth: 2, borderRadius: 14, padding: 12 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chip: { minHeight: 48, borderRadius: 10, borderWidth: 1, paddingHorizontal: 12, justifyContent: 'center' },
  row: { flexDirection: 'row', alignItems: 'center', gap: 10 },
});
