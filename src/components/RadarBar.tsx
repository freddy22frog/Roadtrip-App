import { useCallback, useEffect, useMemo, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { isCurrent, radarFrames } from '../domain/radar';
import { clock } from '../domain/time';
import { radarTime } from '../services/radar';
import { useTheme } from '../theme';
import type { RadarLayer } from './mapData';
import { IconBtn, Txt } from './ui';

/** Asks again this often while radar is showing */
const EVERY_MS = 60000;
const STEP_MS = 500;
const NONE: RadarLayer[] = [];

/** Radar on the map: what to draw, and the time bar that goes with it */
export function useRadar(active: boolean) {
  const [on, setOn] = useState(false);
  const [state, setState] = useState<{ time: number | null; failed: boolean; now: number }>({ time: null, failed: false, now: 0 });
  /** null shows the newest */
  const [picked, setPicked] = useState<number | null>(null);
  const [playing, setPlaying] = useState(false);
  const live = on && active;

  const refresh = useCallback(async (signal: AbortSignal) => {
    try {
      const time = await radarTime(signal);
      if (!signal.aborted) setState({ time, failed: false, now: Date.now() / 1000 });
    } catch {
      // The last pictures stay until they're too old to call current
      if (!signal.aborted) setState((s) => ({ ...s, failed: true, now: Date.now() / 1000 }));
    }
  }, []);
  useEffect(() => {
    if (!live) return;
    const ctl = new AbortController();
    const first = setTimeout(() => void refresh(ctl.signal), 0);
    const timer = setInterval(() => { setState((s) => ({ ...s, now: Date.now() / 1000 })); void refresh(ctl.signal); }, EVERY_MS);
    return () => { clearTimeout(first); clearInterval(timer); ctl.abort(); };
  }, [live, refresh]);

  const current = state.time !== null && isCurrent(state.time, state.now);
  const frames = useMemo(() => (state.time === null ? [] : radarFrames(state.time)), [state.time]);
  const frame = picked ?? 11;
  const running = playing && live && current;
  useEffect(() => {
    if (!running) return;
    // A longer look at the newest before starting over
    const timer = setTimeout(() => setPicked((frame + 1) % 12), frame === 11 ? STEP_MS * 3 : STEP_MS);
    return () => clearTimeout(timer);
  }, [running, frame]);

  // The older pictures are only fetched once you look at the past hour
  const loop = running || picked !== null;
  const layers = useMemo(() => (!live || !current ? NONE : frames.flatMap((f, i) => (loop || i === 11 ? [{ url: f.url, shown: i === frame }] : []))), [live, current, frames, loop, frame]);

  const toggle = () => { setOn(!on); setPicked(null); setPlaying(false); setState({ time: null, failed: false, now: 0 }); };
  const bar = !live ? null : (
    <Bar frames={frames.map((f) => f.time)} frame={frame} current={current} waiting={state.time === null && !state.failed} failed={state.failed}
      latest={state.time} playing={running} onPlay={() => setPlaying(!running)} onPick={(i) => { setPlaying(false); setPicked(i); }} onClose={toggle} />
  );
  return { on, toggle, layers, bar };
}

function Bar(p: {
  frames: number[]; frame: number; latest: number | null; current: boolean; waiting: boolean; failed: boolean; playing: boolean;
  onPlay: () => void; onPick: (i: number) => void; onClose: () => void;
}) {
  const t = useTheme();
  const zone = Intl.DateTimeFormat().resolvedOptions().timeZone;
  const text = p.current ? `Radar ${clock(p.frames[p.frame], zone)}${p.frame === 11 ? ', newest' : ''}`
    : p.waiting ? 'Getting radar'
      : p.latest === null ? "Radar can't be reached. Nothing is shown."
        : `Radar is old (${clock(p.latest, zone)}), so it's hidden.`;
  return (
    <View style={[s.bar, { backgroundColor: t.sheet }]}>
      <View style={s.row}>
        {p.current ? <IconBtn name={p.playing ? 'pause' : 'play'} label={p.playing ? 'Pause radar' : 'Play the last hour'} onPress={p.onPlay} /> : null}
        <View style={{ flex: 1 }}>
          <Txt weight={700} accessibilityLiveRegion={p.playing ? 'none' : 'polite'}>{text}</Txt>
          <Txt size={12} muted>{p.current && p.failed ? "Couldn't check for a newer picture." : 'Lower 48 only. Iowa Environmental Mesonet.'}</Txt>
        </View>
        <IconBtn name="close" label="Hide radar" onPress={p.onClose} />
      </View>
      {p.current ? (
        <View style={s.ticks}>
          {p.frames.map((time, i) => (
            <Pressable key={time} accessibilityRole="button" accessibilityLabel={`Radar at ${clock(time, zone)}`} accessibilityState={{ selected: i === p.frame }} onPress={() => p.onPick(i)} style={s.tick}>
              <View style={[s.mark, { backgroundColor: i === p.frame ? t.act : t.line, height: i === p.frame ? 14 : 6 }]} />
            </Pressable>
          ))}
        </View>
      ) : null}
    </View>
  );
}
const s = StyleSheet.create({
  bar: { borderRadius: 16, padding: 8, gap: 2, elevation: 4 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  ticks: { flexDirection: 'row' },
  tick: { flex: 1, height: 30, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 1.5 },
  mark: { alignSelf: 'stretch', borderRadius: 3 },
});
