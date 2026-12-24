/**
 * 585차: 두께의 절반만 칠한 변(src/convert/rims.ts의 bands · src/app/edgewhole.ts) — 어느 쪽 절반을 칠했는지가 다른 판은, 다른 변을 「그 변 모두」로 정한 뒤에도 그대로인 부품이 아니다.
 * 전에는 그 다른 변도 앞 판과 달랐으면 「그대로인 부품」으로 적었다. 칠한 변에 선을 하나 더 그은 것만으로 재질의 자리가 다르다고 하던 것도 함께 본다
 */
import { afterEach, describe, expect, it } from 'vitest';
import { resetEdges, saveEdge, saveWhole } from '../../src/app/edgestore';
import { EdgeView } from '../../src/app/edgeview';
import { someEdges, taking } from '../../src/app/edgewhole';
import { mixText } from '../../src/app/i18n';
import type { PlateList } from '../../src/app/protocol';
import { DEFAULT_UNITS } from '../../src/app/units';
import { versusSay } from '../../src/app/versusview';
import { MIRROR, spin, T } from '../plateents';
import type { Model, V } from '../twowriters';
import { compared, scene } from '../versusents';
import { wholeEnts, type WholePart } from '../wholeents';

type Sides = WholePart['sides'];
const [W, B] = [1, 2];
const NONE = { cuts: [], mats: [[undefined, undefined]] } as Sides[number];
const all = (m: number): Sides[number] => ({ cuts: [], mats: [[m, m]] });
const LOW = { cuts: [], mats: [[B, undefined]] } as Sides[number], HIGH = { cuts: [], mats: [[undefined, B]] } as Sides[number];
const part = (t: number): Sides[number] => ({ cuts: [t], mats: [[W, W], [undefined, undefined]] });
/** 앞뒤로도 옆으로도 겹치지 않는 판(모퉁이 하나를 땄다) */
const build = (sides: Sides, m: number[]): Model =>
  scene([['P', wholeEnts({ corners: [[0, 0], [600, 0], [600, 260], [560, 300], [0, 300]], sides, thick: 18, tags: [] }, 0), m]], { materials: ['Oak', 'White', 'Black'].map((name) => ({ name, rgb: [180, 150, 100] as V })) });

/** 두 판을 저마다 다른 자세로. decide: 지금 판의 일부만 칠한 White를 「그 변 모두」로 */
async function told(was: Sides, now: Sides, decide = true, turn = spin(41)): Promise<string> {
  const v = await compared(build(was, T(spin(200), 900)), build(now, T(turn)));
  const list = { rows: v.now, unit: 'mm', other: [], rough: 0, guessed: 0, size: [0, 0] } as PlateList;
  resetEdges();
  saveEdge(null, 'White', true);
  if (decide) saveWhole(null, v.now.flatMap((r) => [...taking(someEdges(r.rims, r.size, new Set(['White']))).values()].map((x) => x.key)), []);
  const e = new EdgeView({ units: DEFAULT_UNITS } as never);
  e.set(list);
  const got = e.compared(v);
  const [x] = got.v.items;
  return [x!.what, ...versusSay(got.v, got.list, x!, DEFAULT_UNITS, { edging: e.edging(v.rows) }).diffs.map(mixText)].join(' | ');
}
afterEach(resetEdges);

describe('585차: 두께의 어느 쪽 절반을 칠했나', () => {
  it('정한 변은 같아졌어도 다른 변에서 칠한 쪽이 다르면 그대로가 아니다', async () => {
    expect(await told([part(0.3), NONE, NONE, NONE, LOW], [part(0.7), NONE, NONE, NONE, HIGH])).toBe('edge | 두께의 다른 쪽에 칠한 변이 있음');
    expect(await told([part(0.3), NONE, NONE, NONE, LOW], [part(0.7), NONE, NONE, NONE, LOW])).toBe('same');
    // 거울로 놓은 판은 뒤집어 포개므로 칠한 쪽도 뒤집힌다
    expect(await told([part(0.3), NONE, NONE, NONE, LOW], [part(0.7), NONE, NONE, NONE, HIGH], true, MIRROR)).toBe('same');
  });
  it('정한 변이 없으면 전처럼: 칠한 쪽만 달라도 다른 부품이고, 길이가 다르면 그 길이를 적는다', async () => {
    expect(await told([all(W), NONE, NONE, NONE, LOW], [all(W), NONE, NONE, NONE, HIGH], false)).toBe('edge | 두께의 다른 쪽에 칠한 변이 있음');
    expect(await told([part(0.3), NONE, NONE, NONE, LOW], [part(0.7), NONE, NONE, NONE, LOW], false)).toMatch(/^edge \| 엣지 White: [^|]*$/);
    // 둘 다 다르면 둘 다 적는다(전에는 길이만 적었다)
    expect(await told([part(0.3), NONE, NONE, NONE, LOW], [part(0.7), NONE, NONE, NONE, HIGH], false)).toMatch(/^edge \| 엣지 White: [^|]* \| 두께의 다른 쪽에 칠한 변이 있음$/);
    expect(await told([part(0.3), NONE, NONE, NONE, all(B)], [part(0.7), NONE, NONE, NONE, all(B)], false)).toMatch(/^edge \| 엣지 White: [^|]*$/);
  });
  it('칠한 변에 선을 하나 더 그은 것만으로는 달라진 것이 아니다', async () => {
    const split = (t: number): Sides[number] => ({ cuts: [t], mats: [[B, B], [B, B]] });
    expect(await told([all(B), NONE, split(0.4), NONE, NONE], [split(0.3), NONE, all(B), NONE, NONE], false)).toBe('same');
  });
});
