/**
 * 570차: 서로 이어진 옆면 홈(src/convert/joins.ts)과 바닥이 둥근 홈·한쪽만 둥글고 두 끝이 막힌 홈(slots.ts) — 저마다 옆면에서 잰 길이·폭·깊이를 손셈과 견주고, DXF는 따로 쓴 읽개(tests/dxfread)로 다시 읽는다.
 * (ㄱ) 가구에서 흔한 꼴의 손셈표: 토막 수·좌표 반올림·선으로 나눈 면·두 형식에서 같은 값
 * (ㄴ) 나누는 법이 하나로 정해지지 않거나 옆면에서 곧게 팔 수 없는 것은 있다고만
 * (ㄷ) 돌리고 뒤집은 것은 같은 부품, 둥근 쪽이 다르면 다른 부품, DXF의 도면층과 재단 배치에서 뒤집기
 * (ㄹ) 무작위: 네모뿐인 것은 칸을 모두 세어 찾은 답(tests/joinents)과, 둥근 것이 든 것은 지을 때 정한 값과 견준다
 */
import { describe, expect, it } from 'vitest';
import { createDoc } from '../../src/app/doc';
import { exportScope } from '../../src/app/exportparts';
import type { MeshResult, PlateList, PlateRow } from '../../src/app/protocol';
import { nestSteps } from '../../src/convert/nest';
import { nestDxfSteps } from '../../src/convert/nestdxf';
import { sceneToPlates } from '../../src/convert/platesjob';
import { skpToScene } from '../../src/index';
import { readDxf, type DxfFile } from '../dxfread';
import { boxesOf, cutsOf, joinedBoard, nameOf, nestedBoard, SIZE } from '../joinents';
import { bored, halfslot, I, MIRROR, spin, T, type Bite, type P2, type Tube } from '../plateents';
import { mfcOf, vffOf, type Ents, type Model } from '../twowriters';

const model = (defs: [string, Ents, number[][]?][]): Model => ({
  defs: defs.map(([name, ents]) => ({ name, kind: 'component', ents })),
  root: { insts: defs.flatMap(([, , ms], def) => (ms ?? [T(I, 0, 2000 * def)]).map((m) => ({ kind: 'component' as const, def, m }))) },
  options: [['UnitsOptions', [['LengthUnit', { i32: 2 }]]]],
});
type Made = MeshResult & { list: PlateList; dxf: DxfFile };
function make(m: Model, of: (m: Model) => Uint8Array = vffOf): Made {
  const b = of(m);
  const d = createDoc('m.skp', b.length, { scene: skpToScene(b, { name: 'm.skp', outline: true, extras: true, smooth: true }), ms: 1 });
  const r = sceneToPlates(d.scene, 'm.skp', { ...exportScope(d, { sel: null, pictures: false, edges: false }), plates: { label: '{0}개 · 두께 {1}', guess: true } });
  if (typeof r.plates !== 'object') throw new Error('목록이 없음');
  const dxf = readDxf(new TextDecoder().decode(r.data));
  expect(dxf.gap).toBeLessThan(1e-9);
  return { ...r, list: r.plates, dxf };
}
const f1 = (v: number): number => +v.toFixed(1) || 0;
const KIND = { undefined: '네모', true: '두끝', end: '한끝', floor: '바닥' } as const;
const WAY = '왼오위아빗';
/** 갈래(둥근 끝) · 변 · 끝에서 · 앞면에서 · 길이 × 폭 × 깊이 · 트인 끝. 구멍은 가운데와 지름 × 깊이. 이어지지 않은 것은 「홀로」 */
const brief = ({ slots = [], bores = [] }: Pick<PlateRow, 'slots' | 'bores'>): string[] => [
  ...slots.map((x) => `${KIND[String(x.round) as keyof typeof KIND]}${x.tip ?? ''} ${WAY[x.side]} ${f1(x.at)} ${f1(x.z)} ${[x.len, x.wide, x.depth].map(f1).join('×')}${['', ' 끝에서', ' 맞은 끝에서', ' 끝까지'][x.open ?? 0]}${x.through ? ' 관통' : ''}${x.joined ? '' : ' 홀로'}`),
  ...bores.map((x) => `구멍 ${WAY[x.side]} ${f1(x.at)} ${f1(x.z)} ${f1(x.d)}×${f1(x.depth)}${x.through ? ' 관통' : ''}${x.joined ? '' : ' 홀로'}`),
];
/** 부품 하나짜리: 적힌 것, 모르는 것이 있으면 끝에 「옆」(속에 가려졌으면 「속」) */
function one(ents: Ents, of?: (m: Model) => Uint8Array): string[] {
  const { rows, other } = make(model([['가', ents]]), of).list;
  if (rows.length !== 1) return other.map((x) => x.why);
  return [...brief(rows[0]!), ...(rows[0]!.side ? [rows[0]!.hidden ? '속' : '옆'] : [])];
}
/** 도면층의 고리를 두른 네모(윤곽의 왼쪽 아래에서, mm) */
const boxes = (d: DxfFile): string[] => {
  const at = (pts: readonly P2[]): number[] => [Math.min, Math.max].flatMap((f) => [0, 1].map((c) => pts.map((p) => p[c as 0]).reduce((x, y) => f(x, y))));
  const [x0, y0] = at(d.rings.find((r) => r.layer === 'OUTLINE')!.pts!);
  return d.rings.filter((r) => /_/.test(r.layer) && r.pts).map((r) => [r.layer, ...at(r.pts!).map((v, i) => f1(v - (i % 2 ? y0! : x0!)))].join(' ')).sort();
};
const run = <A>(g: Generator<void, A>): A => {
  for (;;) {
    const x = g.next();
    if (x.done) return x.value;
  }
};
const tube = (cx: number, cz: number, r: number, y1: number, s = 0, n = 24, y0 = 0): Tube => ({ cx, s, cz, r, y0, y1, n });
/** 아래쪽 변에서 끝에서 끝까지 판 홈 */
const along = (z0: number, z1: number, d: number): Bite => [0, 0, z0, 500, d, z1];
/** 이름 · 둥근 것(원의 토막 수를 받는다) · 상자 · 손셈 */
type Case = [string, (n: number) => Tube[], Bite[], string[]];
const none = (): Tube[] => [];
const CASES: Case[] = [
  ['자물쇠: 앞판 자리와 몸통', none, [[100, 0, 3, 335, 3, 15], [130, 0, 5, 300, 80, 13]], ['네모 아 100 3 235×12×3', '네모 아 130 5 170×8×80']],
  ['길이로 두 깊이', none, [[100, 0, 5, 240, 10, 13], [130, 0, 5, 170, 30, 13]], ['네모 아 100 5 140×8×10', '네모 아 130 5 40×8×30']],
  ['끝에서 끝까지 두 겹', none, [along(4, 14, 4), along(7, 11, 10)], ['네모 아 0 4 500×10×4 끝까지', '네모 아 0 7 500×4×10 끝까지']],
  ['제혀 자리와 장부 구멍(같은 폭)', none, [along(6, 12, 8), [20, 0, 6, 80, 40, 12], [420, 0, 6, 480, 40, 12]], ['네모 아 0 6 500×6×8 끝까지', '네모 아 20 6 60×6×40', '네모 아 420 6 60×6×40']],
  ['제혀 자리와 더 넓은 장부 구멍', none, [along(6, 12, 8), [20, 0, 4, 80, 40, 14]], ['네모 아 0 6 500×6×8 끝까지', '네모 아 20 4 60×10×40']],
  ['모퉁이: 두 변', none, [along(7, 11, 8), [492, 0, 7, 500, 300, 11]], ['네모 오 0 7 300×4×8 끝까지', '네모 아 0 7 500×4×8 끝까지']],
  ['모퉁이: 네 변', none, [along(7, 11, 8), [492, 0, 7, 500, 300, 11], [0, 292, 7, 500, 300, 11], [0, 0, 7, 8, 300, 11]], ['네모 왼 0 7 300×4×8 끝까지', '네모 오 0 7 300×4×8 끝까지', '네모 위 0 7 500×4×8 끝까지', '네모 아 0 7 500×4×8 끝까지']],
  ['모퉁이: 두 변에서 멈춘 것', none, [[200, 0, 7, 500, 8, 11], [490, 0, 7, 500, 120, 11]], ['네모 오 0 7 120×4×10 끝에서', '네모 아 200 7 300×4×8 맞은 끝에서']],
  ['가운데를 남기고 둘레만 판 것', none, [[100, 0, 4, 300, 10, 6], [100, 0, 12, 300, 10, 14], [100, 0, 6, 140, 10, 12], [260, 0, 6, 300, 10, 12]], ['네모 아 100 4 40×10×10', '네모 아 260 4 40×10×10', '네모 아 100 4 200×2×10', '네모 아 100 12 200×2×10']],
  ['숨은 경첩: 끝이 둥근 겉과 둥근 구멍 둘', (n) => [tube(200, 9, 6, 3, 30, n), tube(180, 9, 5, 25, 0, n), tube(220, 9, 5, 25, 0, n)], [], ['두끝 아 164 3 72×12×3', '구멍 아 180 9 10×25', '구멍 아 220 9 10×25']],
  ['숨은 경첩: 끝이 둥근 겉과 안', (n) => [tube(200, 9, 6, 3, 40, n), tube(200, 9, 6, 25, 20, n)], [], ['두끝 아 154 3 92×12×3', '두끝 아 174 3 52×12×25']],
  ['머리 자리가 있는 구멍', (n) => [tube(200, 9, 6, 8, 0, n), tube(200, 9, 3, 60, 0, n)], [], ['구멍 아 200 9 12×8', '구멍 아 200 9 6×60']],
  ['홈 바닥의 둥근 구멍', (n) => [tube(100, 9, 2, 30, 0, n), tube(400, 9, 2, 30, 0, n)], [along(6, 12, 8)], ['네모 아 0 6 500×6×8 끝까지', '구멍 아 100 9 4×30', '구멍 아 400 9 4×30']],
  ['홈과 끝이 둥근 장부 구멍', (n) => [tube(60, 9, 3, 40, 20, n)], [along(6, 12, 8)], ['네모 아 0 6 500×6×8 끝까지', '두끝 아 37 6 46×6×40']],
  ['한쪽만 둥글고 두 끝이 막힘', (n) => [tube(200, 9, 4, 20, 30, n)], [[166, 0, 5, 200, 20, 13]], ['한끝2 아 166 5 68×8×20 홀로']],
  ['바닥이 둥근 홈: 끝에서 끝까지', (n) => [tube(-10, 9, 4, 300, 20, n)], [], ['바닥 왼 0 5 300×8×14 끝까지 홀로']],
  ['바닥이 둥근 홈: 두 끝이 막힘', (n) => [tube(-10, 9, 4, 200, 20, n, 100)], [], ['바닥 왼 100 5 100×8×14 홀로']],
];

describe('570차: 이어진 옆면 홈의 손셈표', () => {
  it.each(CASES)('%s', (_, tubes, bites, want) => {
    const round = tubes(24).length > 0;
    let seen = 0;
    for (const [k, n] of (round ? [26, 24, 96] : [24, 24]).entries()) {
      // 선: 홈의 벽과 바닥을 지나는 것
      const lines: [0 | 1, number][] = k === 1 ? [[0, 172], [0, 203.5], [0, 497], [1, 2], [1, 150]] : [];
      expect([n, k, one(bored(SIZE, tubes(n), bites, { digits: [4, 3, undefined][k]!, lines }), k % 2 ? mfcOf : vffOf).sort()]).toEqual([n, k, [...want].sort()]);
      seen++;
    }
    expect(seen).toBe(round ? 3 : 2);
  });
  it('두 끝이 막히고 한쪽만 둥근 홈은 반원의 토막이 홀수여도, 곡선 번호가 있으면 성겨도 같다', () => {
    let seen = 0;
    for (const [arcs, list] of [[true, [6, 7, 12, 25, 48]], [false, [12, 13, 25, 48]]] as const)
      for (const n of list) {
        expect([arcs, n, one(halfslot(SIZE, 60, 5, 8, 20, { n, arcs, blind: 20, digits: n < 25 ? 3 : 4 }), n % 2 ? mfcOf : vffOf)]).toEqual([arcs, n, ['한끝2 아 20 5 40×8×20 홀로']]);
        seen++;
      }
    expect(seen).toBe(9);
  });
  it('맞은편까지 뚫린 한쪽만 둥근 구멍은 뚫렸다고 적고, 두 변의 어느 쪽에서 적든 길이·폭과 둥근 끝이 맞다', () => {
    expect(one(bored(SIZE, [tube(200, 9, 4, 300, 30)], [[166, 0, 5, 200, 300, 13]]))).toEqual([expect.stringMatching(/^한끝2 [위아] 166 5 68×8×300 관통 홀로$/)]);
    expect(one(bored(SIZE, [tube(200, 9, 4, 300, 30)], [[200, 0, 5, 234, 300, 13]]))).toEqual([expect.stringMatching(/^한끝1 [위아] 166 5 68×8×300 관통 홀로$/)]);
  });
  it('이어진 것과 따로 떨어진 것이 한 판에 있으면 이어진 것에만 표시한다', () => {
    expect(one(bored(SIZE, [tube(450, 9, 4, 30)], [[20, 0, 6, 60, 10, 12], [100, 0, 5, 240, 10, 13], [130, 0, 5, 170, 30, 13]]))).toEqual(['네모 아 20 6 40×6×10 홀로', '네모 아 100 5 140×8×10', '네모 아 130 5 40×8×30', '구멍 아 450 9 8×30 홀로']);
  });
});

describe('570차: 있다고만 적는 것', () => {
  const wavy = (end: P2[]): Ents => halfslot(SIZE, 60, 5, 8, 20, { end, blind: 20 });
  const forms: [string, Ents][] = [
    // 양쪽으로 고르게 넓어지는 T홈은 읽는다(573차 — carves573 시험)
    ['속이 한쪽으로 더 넓은 홈: 끝에서 끝까지', bored(SIZE, [], [along(7, 11, 10), [0, 6, 5, 500, 10, 14]])],
    ['속이 한쪽으로 더 넓은 홈: 두 끝이 막힘', bored(SIZE, [], [[100, 0, 7, 300, 10, 11], [100, 6, 5, 300, 10, 14]])],
    ['속에서 옆으로 파고든 것', bored(SIZE, [], [[100, 0, 7, 140, 20, 11], [140, 10, 7, 180, 20, 11]])],
    ['옆면에서 보면 T꼴인 두 자리(왼쪽에서 재나 위에서 재나 답이 갈린다)', bored(SIZE, [], [[0, 290, 8, 30, 300, 10], [0, 290, 3, 36, 296, 15]])],
    ['비스듬한 끝', wavy([[4, 0], [0, 4], [4, 8]])],
    ['안으로 볼록한 끝', wavy(Array.from({ length: 13 }, (_, k): P2 => [4 * Math.sin((Math.PI * k) / 12), 4 - 4 * Math.cos((Math.PI * k) / 12)]))],
    ['홈 폭보다 큰 둥근 구멍이 홈의 벽을 먹은 것', bored(SIZE, [tube(200, 9, 5, 30)], [along(6, 12, 8)])],
    ['성긴 토막(육각)으로 단이 진 구멍', bored(SIZE, [tube(200, 9, 6, 8, 0, 6), tube(200, 9, 3, 60, 0, 6)], [])],
    ['넓은 면의 홈이 단이 진 홈을 뚫은 것', bored(SIZE, [], [[100, 0, 5, 240, 10, 13], [130, 0, 5, 170, 30, 13], [140, 15, 9, 160, 60, 18]])],
  ];
  it.each(forms)('%s', (_, ents) => {
    expect(one(ents)).toEqual(['옆']);
  });
});

describe('570차: 같은 부품과 DXF', () => {
  const rows = (...list: [Ents, number[]?][]): [number, number | undefined][] => make(model(list.map(([e, m], k) => [`판${k}`, e, [m ?? T(I, 0, 2000 * k)]]))).list.rows.map((x) => [x.count, x.twin]);
  const lock = (d = 80): Ents => bored(SIZE, [], [[100, 0, 3, 335, 3, 15], [130, 0, 5, 300, d, 13]]);
  const flip = [1, 0, 0, 0, -1, 0, 0, 0, -1];
  it('돌리고 뒤집은 것은 같은 부품이고, 겹의 깊이나 한 겹이 다르면 다른 부품이다', () => {
    expect(rows([lock()], [lock(), T(spin(37), 900, 2000)], [lock(), T(flip, 0, 4300, 18)], [lock(81)])).toEqual([[3, undefined], [1, undefined]]);
    expect(rows([lock()], [bored(SIZE, [], [[100, 0, 3, 335, 3, 15]])])).toHaveLength(2);
  });
  it('길이와 깊이가 같은 겹도 어떻게 놓든 같은 값이다', () => {
    // 안쪽 겹이 12 × 12이고 바깥 겹과 옆으로 통한다: 자세의 소수 끝자리가 어느 쪽이 긴지를 정하면 안 된다
    const e = bored(SIZE, [], [[471, 215, 7, 500, 300, 13], [473, 288, 2, 485, 300, 8]]);
    const poses = Array.from({ length: 10 }, (_, k) => {
      const a = spin(31 + 73 * k);
      const [c, n] = spin(17 * k) as [number, number];
      // z축으로 돌린 것을 x축으로 한 번 더 돌린다
      const m = [0, 3, 6].flatMap((i) => [a[i]!, a[i + 1]! * c - a[i + 2]! * n, a[i + 1]! * n + a[i + 2]! * c]);
      return T(m, 700.3 * k, 61.7 * k, 13.1 * k);
    });
    const { rows: l } = make(model([['가', e, poses]])).list;
    expect(l.map((x) => [x.count, x.side, brief(x).map((v) => v.replace(/^네모 (.) \S+ \S+/, '$1')).sort()])).toEqual([[10, undefined, ['아 12×11×12', '왼 85×6×29 끝에서']]]);
  });
  it('둥근 쪽만 다른 것은 거울 모양이고, 바닥이 둥근 것과 네모난 것은 다른 부품이다', () => {
    const half = (x0: number, x1: number): Ents => bored(SIZE, [tube(250, 9, 4, 20, 30)], [[x0, 0, 5, x1, 20, 13]]);
    // 두께 가운데에 있어 뒤집으면 좌우가 바뀐다 → 앞뒤로 치우치게 둔 것과 견준다
    const low = (x0: number, x1: number): Ents => bored(SIZE, [tube(250, 7, 4, 20, 30)], [[x0, 0, 3, x1, 20, 11]]);
    expect(rows([half(216, 250)], [half(250, 284)])).toEqual([[2, undefined]]);
    expect(rows([low(216, 250)], [low(250, 284)])).toEqual([[1, 1], [1, 0]]);
    expect(rows([low(216, 250)], [low(216, 250), T(MIRROR, 500, 2000)])).toEqual([[1, 1], [1, 0]]);
    expect(rows([bored(SIZE, [tube(-10, 9, 4, 300, 20)], [])], [bored(SIZE, [], [[0, 0, 5, 14, 300, 13]])])).toHaveLength(2);
  });
  it('DXF에는 저마다 네모로 두고, 재단 배치에서 뒤집으면 반대쪽에서 센다', () => {
    const e = bored(SIZE, [tube(-10, 7, 4, 300, 20), tube(300, 7, 4, 20, 30)], [[100, 0, 3, 240, 10, 13], [130, 0, 5, 170, 30, 11], [266, 0, 3, 300, 20, 11]]);
    const r = make(model([['가', e]]));
    expect(boxes(r.dxf)).toEqual(['HALFROUND_7_W8 266 0 334 20', 'ROUNDBOTTOM_7_W8 0 0 14 300', 'SLOT_5_W10 100 0 240 10', 'SLOT_7_W6 130 0 170 30']);
    const plan = run(nestSteps(r.list.rows, { length: 1000, width: 1000, kerf: 4, trim: 10, turn: false }));
    const layers = (over: boolean): string[] => {
      plan.groups[0]!.over = new Set(over ? [0] : []);
      const d = readDxf(run(nestDxfSteps(plan, r.shapes!, r.list.rows.map((x) => x.size), r.list.unit, { names: ['가'], sheet: String })));
      return d.layers.filter((l) => /_/.test(l)).sort();
    };
    expect(layers(false)).toEqual(['HALFROUND_7_W8', 'ROUNDBOTTOM_7_W8', 'SLOT_5_W10', 'SLOT_7_W6']);
    // 두께 18: 18 − 7 − 8 = 3, 18 − 5 − 10 = 3, 18 − 7 − 6 = 5
    expect(layers(true)).toEqual(['HALFROUND_3_W8', 'ROUNDBOTTOM_3_W8', 'SLOT_3_W10', 'SLOT_5_W6']);
  });
});

describe('570차: 무작위', () => {
  const row = (ents: Ents, k: number): PlateRow => {
    const { rows } = make(model([['가', ents]]), k % 2 ? mfcOf : vffOf).list;
    expect(rows).toHaveLength(1);
    return rows[0]!;
  };
  it('네모뿐인 것: 칸을 모두 세어 찾은 답과 같거나, 답이 하나가 아닐 때만 있다고 적는다', () => {
    let seed = 570;
    const r = (): number => (seed = (seed * 48271) % 2147483647) / 2147483647;
    const tally = { 이어짐: 0, 하나: 0, '옆면에서 팔 수 없음': 0, 'T꼴이거나 깊이가 보이지 않음': 0 };
    const out: unknown[] = [];
    for (let i = 0; i < 60; i++) {
      const b = joinedBoard(r);
      const parts = cutsOf(SIZE, b.bites);
      const x = row(b.ents, i);
      // 덩이마다 통째로 적거나 적지 않는다. 적은 것이 어느 덩이들인지 찾는다(많이 적은 것부터)
      const got = nameOf(SIZE, boxesOf(x, SIZE));
      let hit = (1 << parts.length) - 1;
      while (hit >= 0 && !(parts.every((p, k) => p.only || !((hit >> k) & 1)) && nameOf(SIZE, parts.flatMap((p, k) => ((hit >> k) & 1 ? p.boxes : []))) === got)) hit--;
      const lost = parts.filter((_, k) => !((hit >> k) & 1));
      const joined = (x.slots ?? []).filter((s) => s.joined).length;
      if (hit < 0 || !!x.side !== lost.length > 0 || x.bores || joined !== parts.reduce((n, p, k) => n + ((hit >> k) & 1 && p.boxes.length > 1 ? p.boxes.length : 0), 0)) out.push([i, b.kind, b.bites, brief(x), x.side]);
      parts.forEach((p, k) => tally[(hit >> k) & 1 ? (p.boxes.length > 1 ? '이어짐' : '하나') : p.only ? 'T꼴이거나 깊이가 보이지 않음' : '옆면에서 팔 수 없음']++);
    }
    expect(out).toEqual([]);
    expect(tally).toEqual({ 이어짐: 40, 하나: 21, '옆면에서 팔 수 없음': 4, 'T꼴이거나 깊이가 보이지 않음': 9 });
  });
  it('둥근 것이 든 것: 지을 때 정한 겹들과 같다. 원으로 볼 수 없이 성긴 토막(반원에 12보다 적음)이면 있다고만', () => {
    let seed = 71;
    const r = (): number => (seed = (seed * 48271) % 2147483647) / 2147483647;
    const tally = { 맞음: 0, 성김: 0 };
    const out: unknown[] = [];
    for (let i = 0; i < 24; i++) {
      const b = nestedBoard(r);
      const x = row(b.ents, i);
      const got = brief(x).sort();
      const same = !x.side && JSON.stringify(got) === JSON.stringify(b.want);
      if (same) tally.맞음++;
      else if (b.n < 24 && x.side && !got.length) tally.성김++;
      else out.push([i, b.n, b.want, got, x.side]);
    }
    expect(out).toEqual([]);
    expect(tally).toEqual({ 맞음: 19, 성김: 5 });
  });
});
