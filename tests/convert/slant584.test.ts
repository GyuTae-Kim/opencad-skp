/**
 * 584차: 비스듬히 자른 끝으로 트인 홈(src/convert/slots.ts · carves.ts의 pullOf)과, 주먹장 홈에 끼운 혀의 여유(src/convert/doves.ts). 답은 지은 이의 표다.
 * 전에는 연귀로 자른 끝까지 간 옆면 홈을 넓은 면의 깊은 홈으로 적고 DXF에도 넣었고, 같은 판의 V홈은 아무 말이 없었다
 */
import { describe, expect, it } from 'vitest';
import type { PlateDove, PlateList } from '../../src/app/protocol';
import { openingScope, sceneToPlates } from '../../src/convert/platesjob';
import { skpToScene } from '../../src/index';
import { prism } from '../carveents';
import { boxed, type Half, half, hewn, veeCut } from '../cutents';
import { spin, T } from '../plateents';
import { type Ents, vffOf } from '../twowriters';
import { shuffled } from '../pegents';
import { scene } from '../versusents';

function read(parts: Parameters<typeof scene>[0]) {
  const s = skpToScene(vffOf(scene(parts)), { name: 'a.skp', outline: true, extras: true, smooth: true, fine: true });
  const r = sceneToPlates(s, 'a.skp', { ...openingScope(s), plates: { label: '{0}', bar: '{0}', guess: true } });
  return { list: r.plates as PlateList, layers: r.shapes!.map((l) => l.map((x) => x.layer).join(' ')) };
}
const f = (v: number): number => +v.toFixed(1);

const open = (s: Half[], ...ends: Half[]): Half[] => [...s.filter(([n]) => n[0] === 0), ...ends];
const box = boxed([0, 0, 0, 500, 300, 18]);
/** 오른쪽 끝: 45° 연귀(앞면이 짧음 · 뒷면이 짧음), 비스듬히 자른 것. 왼쪽 끝은 곧거나 연귀 */
const LEFT: Half = [[-1, 0, 0], 0], MITER = half([1, 0, 1], 500), UNDER = half([1, 0, -1], 482), SAWN = half([1, 0.3, 0], 500);
const side = boxed([-1, -1, 6, 600, 10, 12]), rebate = boxed([-1, -1, 10, 600, 10, 19]);
const dove = (wide: number, foot: number, deep: number, at = 150, top = 18): Half[] => {
  const k = (foot - wide) / 2 / deep;
  return [...[1, -1].map((s): Half => half([0, s, k], s * at + wide / 2 + k * top)), [[0, 0, -1], deep - top], [[0, 0, 1], top + 1], [[-1, 0, 0], 1], [[1, 0, 0], 600]];
};
const vee = veeCut([-9, 150], [600, 150], 18, 6, 3, { ends: 'square' });

describe('584차: 비스듬한 끝으로 트인 홈', () => {
  // 옆면의 홈: 변 · 트인 끝 · 길이 × 폭 × 깊이. 넓은 면의 홈: 길이 × 폭 × 깊이
  it.each<[string, Half[], Half[], string, string]>([
    ['앞면이 짧은 연귀, 옆면 홈', open(box, LEFT, MITER), side, '옆 끝에서 끝까지 494×6×10', 'OUTLINE SLOT_6_W6'],
    ['뒷면이 짧은 연귀, 옆면 홈', open(box, LEFT, UNDER), side, '옆 끝에서 끝까지 494×6×10', 'OUTLINE SLOT_6_W6'],
    ['두 끝이 연귀', open(box, half([-1, 0, 1], 0), MITER), side, '옆 끝에서 끝까지 488×6×10', 'OUTLINE SLOT_6_W6'],
    ['비스듬히 자른 판', open(box, LEFT, SAWN), side, '옆 끝에서 끝까지 500×6×10', 'OUTLINE SLOT_6_W6'],
    ['연귀에 닿지 않고 멈춘 홈', open(box, LEFT, MITER), boxed([-1, -1, 6, 300, 10, 12]), '옆 한쪽만 300×6×10', 'OUTLINE SLOT_6_W6'],
    ['연귀, V홈', open(box, LEFT, MITER), vee, '넓은 면 vee 482×6×3', 'OUTLINE VEE_3_A90'],
    ['비스듬히 자른 판, V홈은 가운데 줄의 길이', open(box, LEFT, SAWN), vee, '넓은 면 vee 455×6×3', 'OUTLINE VEE_3_A90'],
    ['연귀, 주먹장 홈', open(box, LEFT, MITER), dove(12, 20, 8), '넓은 면 dove 482×12×8', 'OUTLINE POCKET_8 DOVETAIL_8_W20'],
    ['연귀, 옆면의 V홈', open(box, LEFT, MITER), [[[-1, 0, 0], 1], [[1, 0, 0], 600], [[0, -1, 0], 1], half([0, 1, 1], 14), half([0, 1, -1], -4)], '옆 끝에서 끝까지 496×10×5', 'OUTLINE SLOTVEE_4_W10'],
    // 넓은 면에서 판 턱은 전처럼 그 면의 홈이다
    ['연귀, ㄴ자 턱', open(box, LEFT, MITER), rebate, '', 'OUTLINE POCKET_8'],
    // 비스듬한 면에 눕혀 판 홈은 옆면에 있다고만. 넓은 면의 홈이나 비스듬히 깎은 데라고 하지 않는다
    ['연귀 면에 눕혀 판 홈', open(box, LEFT, MITER), boxed([480, -1, 6, 600, 301, 12]), '있다고만', 'OUTLINE'],
  ])('%s', (_, solid, cut, want, layers) => {
    for (const turn of [spin(0), spin(33.3)]) {
      const { list: { rows: [row] }, layers: [got] } = read([['P', hewn(solid, [cut]), T(turn, 700, 300)]]);
      const said = [
        ...(row!.slots ?? []).map((x) => `옆 ${x.open === 3 ? '끝에서 끝까지' : '한쪽만'} ${f(x.len)}×${f(x.wide)}×${f(x.depth)}`),
        ...(row!.carves ?? []).map((x) => `넓은 면 ${x.shape!.form} ${f(x.len!)}×${f(x.wide!)}×${f(x.depth)}`),
        ...(row!.side ? ['있다고만'] : []), ...(row!.tilt ? ['비스듬히 깎인 데'] : []),
      ];
      expect([said.join(' + '), got]).toEqual([want, layers]);
      expect(row!.size.map(f)).toEqual([500, 300, 18]);
    }
  });
  it('두 판으로 만든 연귀 틀: 끝까지 간 홈에 끼운 알판의 여유를 말한다', () => {
    // 아래쪽 변(y = 0)의 홈에 두께 5.6의 알판을 9만큼 끼웠다
    const { list } = read([['틀', hewn(open(box, half([-1, 0, 1], 0), MITER), [side]), T(spin(0))], ['알판', hewn(boxed([30, -200, 6.2, 470, 9, 11.8]), []), T(spin(0))]]);
    const [t] = list.joins!.flatMap((x) => x.tenons ?? []);
    expect([t!.size[1], t!.room].flat().map((v) => (v === null ? v : f(v)))).toEqual([5.6, null, 0.4, 1]);
  });
});

/** 세운 판: 혀(목 a, 끝 b, 높이 h)와, 두께 th의 어깨 */
const tongue = (a: number, b: number, h: number, th = b + 6): Ents => prism(a === b && th === a ? [[-a / 2, -h], [a / 2, -h], [a / 2, 180], [-a / 2, 180]] : [[-b / 2, -h], [b / 2, -h], [a / 2, 0], [th / 2, 0], [th / 2, 180], [-th / 2, 180], [-th / 2, 0], [-a / 2, 0]], 500);
/** 홈이 난 판에 혀를 끼운다. by: 폭 쪽으로 옮긴 거리, up: 뜬 거리 */
function fitted(groove: Half[], peg: Ents, { by = 0, up = 0, turn = spin(0), swap = false }: { by?: number; up?: number; turn?: number[]; swap?: boolean } = {}) {
  const at = (y: number, z: number): number[] => T(turn, turn[1]! * y, turn[4]! * y, z);
  const two: Parameters<typeof scene>[0] = [['홈', hewn(box, [groove]), at(0, 0)], ['혀', peg, at(150 + by, 18 + up)]];
  const { list } = read(swap ? [...two].reverse() : two);
  const j = list.joins?.find((x) => x.doves);
  const d = j?.doves?.[0];
  return { d, kind: j?.kind, tongue: d && list.rows[j![d.of][0]]!.names[0] };
}

describe('584차: 주먹장 홈과 혀의 여유', () => {
  type Want = [size: PlateDove['size'], room: PlateDove['room'], more?: Partial<PlateDove>];
  it.each<[string, Half[], Ents, { by?: number; up?: number }, Want]>([
    ['꼭 맞음', dove(12, 20, 8), tongue(12, 20, 8), {}, [[12, 20, 8], [0, 0, 0]]],
    ['폭 0.4', dove(12.4, 20.4, 8), tongue(12, 20, 8), {}, [[12, 20, 8], [0.4, 0.4, 0]]],
    // 깊이가 1 남으면 바닥이 더 넓어도 혀의 끝이 놓인 높이에서 잰 여유는 그대로다
    ['폭 0.4, 깊이 1', dove(12.4, 21.4, 9), tongue(12, 20, 8), {}, [[12, 20, 8], [0.4, 0.4, 1]]],
    ['벽의 각이 다름', dove(12, 20, 8), tongue(12, 18, 8), {}, [[12, 18, 8], [0, 2, 0]]],
    ['혀가 큼', dove(12, 20, 8), tongue(12.6, 20.6, 8), {}, [[12.6, 20.6, 8], [-0.6, -0.6, 0]]],
    ['혀가 김', dove(12, 20, 8), tongue(12, 21, 9), {}, [[12, 21, 9], [0, 0, -1]]],
    ['한쪽 벽을 넘음', dove(12.4, 20.4, 8), tongue(12, 20, 8), { by: 0.35 }, [[12, 20, 8], [0.4, 0.4, 0], { over: 0.15 }]],
    // 어깨가 떠 있으면 혀도 그만큼 덜 들었다
    ['덜 들어감', dove(14, 22, 8), tongue(12, 20, 8), { up: 1 }, [[13, 20, 7], [1, 1, 0], { up: 1 }]],
    ['곧은 판은 곧게 빠짐', dove(12, 20, 8), tongue(12, 12, 8, 12), {}, [[12, 12, 8], [0, 8, 0], { free: true }]],
  ])('%s', (_, groove, peg, where, [size, room, more = {}]) => {
    for (const o of [{}, { turn: spin(37.3), swap: true }]) {
      const { d, kind, tongue: name } = fitted(groove, peg, { ...where, ...o });
      expect({ ...d, size: d?.size.map(f), room: d?.room.map(f), of: '' }).toEqual({ of: '', size: size.map(f), room, ...more });
      expect([kind, name]).toEqual(['groove', '혀']);
    }
  });
  it('네모난 홈에 끼운 판과, 홈보다 훨씬 얇은 판은 말하지 않는다', () => {
    const slot = boxed([-1, 140, 10, 501, 160, 19]);
    expect(fitted(slot, tongue(20, 20, 8, 20)).d).toBeUndefined();
    expect(fitted(dove(12, 20, 8), tongue(6, 6, 8, 6)).d).toBeUndefined();
  });
});

describe('594차: 비스듬한 면을 선으로 나눠 그린 판', () => {
  it.each([['연귀', MITER], ['뒤가 짧은 연귀', UNDER], ['비스듬히 자른 끝', SAWN]] as const)('%s의 면을 둘로 나눠 그려도 한 줄의 같은 부품이다', (_, end) => {
    const whole = hewn(open(box, LEFT, end), []);
    const cut = shuffled(whole, () => 0, { split: true });
    expect(cut.faces!.length).toBeGreaterThan(whole.faces!.length);
    expect(read([['판', whole, T(spin(0))], ['판', cut, T(spin(37.3), 900, 200, 40)]]).list.rows.map((r) => r.count)).toEqual([2]);
  });
});
