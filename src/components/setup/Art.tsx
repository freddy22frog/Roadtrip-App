import { View } from 'react-native';
import Svg, { Circle, Path, Rect } from 'react-native-svg';
import { riskColor, useTheme } from '../../theme';
import { Icon, RiskIcon, Txt } from '../ui';

const W = 320;
const H = 220;

/** The pictures on the three welcome slides */
export function Art({ slide }: { slide: number }) {
  const t = useTheme();
  const road = (d: string, color: string, width = 9) => <Path d={d} fill="none" stroke={color} strokeWidth={width} strokeLinecap="round" />;
  const tag = (x: number, y: number, level: 0 | 1 | 2 | 3, temp: string) => (
    <View style={{ position: 'absolute', left: x, top: y, flexDirection: 'row', alignItems: 'center', gap: 4, backgroundColor: t.sheet, borderColor: t.ink, borderWidth: 1, borderRadius: 9, paddingHorizontal: 7, paddingVertical: 3 }}>
      <RiskIcon level={level} size={14} /><Txt size={14} weight={700} maxFontSizeMultiplier={1}>{temp}</Txt>
    </View>
  );
  const spot = (x: number, y: number, name: 'fuel' | 'stay' | 'potty' | 'food') => (
    <View style={{ position: 'absolute', left: x - 21, top: y - 21, width: 42, height: 42, borderRadius: 21, borderWidth: 2, borderColor: t.ink, backgroundColor: t.sheet, alignItems: 'center', justifyContent: 'center' }}>
      <Icon name={name} size={23} />
    </View>
  );
  return (
    <View accessible={false} importantForAccessibility="no-hide-descendants" aria-hidden style={{ alignItems: 'center', backgroundColor: t.raise, borderRadius: 16, overflow: 'hidden' }}>
      <View style={{ width: W, height: H }}>
        <Svg width={W} height={H}>
          {slide === 0 ? (
            <>
              {road('M24 196 C60 160 80 165 100 148', riskColor(t, 0))}
              {road('M100 148 S150 140 164 114', riskColor(t, 1))}
              {road('M164 114 S196 84 222 80', riskColor(t, 3))}
              {road('M222 80 S276 62 296 30', riskColor(t, 2))}
            </>
          ) : slide === 1 ? (
            <>
              <Rect x="24" y="100" width="272" height="18" rx="9" fill={riskColor(t, 0)} />
              <Rect x="128" y="100" width="60" height="18" fill={riskColor(t, 1)} />
              <Rect x="188" y="100" width="60" height="18" fill={riskColor(t, 3)} />
              <Rect x="248" y="100" width="28" height="18" fill={riskColor(t, 2)} />
              <Circle cx="86" cy="109" r="17" fill={t.sheet} stroke={t.ink} strokeWidth="4" />
            </>
          ) : road('M40 205 C85 160 55 135 116 112 S220 92 212 62 S262 28 290 16', riskColor(t, 0))}
        </Svg>
        {slide === 0 ? <>{tag(62, 170, 0, '38\u00b0')}{tag(120, 148, 1, '31\u00b0')}{tag(130, 50, 3, '24\u00b0')}{tag(226, 80, 2, '27\u00b0')}</> : null}
        {slide === 1 ? (
          <>
            <Txt size={34} weight={800} maxFontSizeMultiplier={1} style={{ position: 'absolute', top: 36, width: W, textAlign: 'center' }}>7:00 AM</Txt>
            <Txt weight={700} maxFontSizeMultiplier={1} style={{ position: 'absolute', top: 150, width: W, textAlign: 'center' }}>Best: 7:00 AM, no hazards</Txt>
          </>
        ) : null}
        {slide === 2 ? <>{spot(68, 154, 'fuel')}{spot(116, 112, 'stay')}{spot(204, 82, 'potty')}{spot(236, 42, 'food')}</> : null}
      </View>
    </View>
  );
}
