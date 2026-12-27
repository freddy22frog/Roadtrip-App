import { describe, expect, it } from 'vitest';
import { planBreaks } from '../src/domain/breaks';
import type { Restroom } from '../src/domain/restrooms';

// One mile a minute
const at = (mi: number, confirmed = true, kind = 'fuel') => ({ mi, off: 0, confirmed, place: { kind } }) as unknown as Restroom;
const plan = (list: Restroom[], more: Partial<Parameters<typeof planBreaks>[1]> = {}) =>
  planBreaks(list, { from: 0, miles: 300, stops: [], limitMin: 90, missing: [], minutes: (a, b) => b - a, ...more });

describe('breaks for kids', () => {
  it('takes the farthest good restroom inside the limit', () => {
    const p = plan([at(30), at(80), at(86, false), at(150), at(170), at(240)]);
    expect(p.breaks.map((r) => r.mi)).toEqual([80, 170, 240]);
    expect(p.gaps).toEqual([]);
  });

  it('restarts the clock at your own stops', () => {
    expect(plan([at(80), at(150), at(220)], { stops: [100, 190] }).breaks.map((r) => r.mi)).toEqual([80, 220]);
    expect(plan([at(80)], { miles: 170, stops: [85] }).breaks).toEqual([]);
  });

  it('says where nothing is listed, and doesn\'t guess where nothing was searched', () => {
    const p = plan([at(140), at(220)]);
    expect(p.gaps).toEqual([{ fromMi: 0, minutes: 140 }]);
    expect(p.breaks.map((r) => r.mi)).toEqual([140, 220]);
    const u = plan([], { missing: [[50, 300]] });
    expect(u).toEqual({ breaks: [], gaps: [], unknown: 1 });
  });
});
