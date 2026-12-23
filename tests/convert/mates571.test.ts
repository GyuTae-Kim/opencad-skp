/**
 * 571차: 맞닿는 판과 구멍 맞춤(src/convert/mates.ts) — 손으로 셈한 표와 견준다.
 * 붙는 자리는 모두 평면 x = 0이고 가는 오른쪽, 나는 왼쪽에 있다. 표의 줄마다 가와 나의 구멍, 칸마다 붙는 꼴이다
 */
import { describe, expect, it } from 'vitest';
import { createDoc } from '../../src/app/doc';
import { exportScope } from '../../src/app/exportparts';
import type { PlateJoin, PlateList, PlateMouth, PlatePair } from '../../src/app/protocol';
import { common, Soup, touching } from '../../src/convert/mates';
import { sceneToPlates } from '../../src/convert/platesjob';
import { skpToScene } from '../../src/index';
import { drilled, mateCase, mateDiff, mateSaid, moved, scene, type Drill } from '../mateents';
import { bored, MIRROR, spin, T, type P2 } from '../plateents';
import { mfcOf, vffOf, type Ents, type Model, type V } from '../twowriters';

function made(m: Model, of: (m: Model) => Uint8Array = vffOf): PlateList {
  const b = of(m);
  const d = createDoc('m.skp', b.length, { scene: skpToScene(b, { name: 'm.skp', outline: true, extras: true, smooth: true }), ms: 1 });
  const r = sceneToPlates(d.scene, 'm.skp', { ...exportScope(d, { sel: null, pictures: false, edges: false }), plates: { label: '{0}개 · 두께 {1}', guess: true } }).plates;
  if (typeof r !== 'object') throw new Error('목록이 없음');
  return r;
}
const n = (v: number): number => +v.toFixed(2);
const mouth = (m?: PlateMouth): string => (m ? `${n(m.d)}${m.len ? `~${n(m.len)}` : ''}×${n(m.depth)}${m.through ? '관통' : ''}` : '-');
const pair = (p: PlatePair): string => `${p.what} ${mouth(p.a)} ${mouth(p.b)}${p.by ? ` ${p.by.map(n)}` : ''}`;
/** 가(row 0)와 나(row 1)의 이름으로: 꼴, 네모, 축, 떨어짐이나 파고듦, 구멍의 짝 */
const say = (l: PlateList, j: PlateJoin): string => {
  const name = ([r, k]: [number, number]): string => l.rows[r]!.names[l.rows[r]!.who?.[k] ?? 0]!;
  return `${j.kind} ${name(j.a)}→${name(j.b)} ${j.size.map(n).join('×')} ${j.axes.join('')}${j.gap === undefined ? '' : ` 떨어짐 ${n(j.gap)}`}${j.bite === undefined ? '' : ` 파고듦 ${n(j.bite)}`}${j.dim ? ' 모름' : ''}`;
};
const all = (l: PlateList): { joins: string[]; pairs: string[][]; lone: string[] } => ({
  joins: (l.joins ?? []).map((j) => say(l, j)),
  pairs: (l.joins ?? []).map((j) => j.pairs.map(pair)),
  lone: (l.lone ?? []).flatMap((x) => x.holes.map(mouth)),
});

const dow = (on: Drill['on'], at: P2, r = 4, depth = 12): Drill => ({ on, at, r, depth });
/** 붙는 꼴마다: 가의 구멍과 나의 구멍(자리는 y와, 붙는 띠의 아래에서 z) → 두 판 */
type Spot = Omit<Drill, 'on' | 'at'> & { y: number; z: number };
const on = (l: Spot[], side: Drill['on'], z0: number): Drill[] => l.map(({ y, z, ...o }) => ({ ...o, on: side, at: [y, z + z0] }));
const KINDS: Record<string, { said: string; deep?: number; build: (a: Spot[], b: Spot[]) => [Ents, V, Ents, V] }> = {
  '옆면을 넓은 면에': { said: 'edge 가→나 200×18 YZ', build: (a, b) => [drilled([300, 200, 18], on(a, 'x-', 0)), [0, 0, 0], drilled([18, 200, 310], on(b, 'x+', 141)), [-18, 0, -141]] },
  '넓은 면에 옆면을': { said: 'edge 나→가 200×18 YZ', deep: 300, build: (a, b) => [drilled([18, 200, 310], on(a, 'x-', 141)), [0, 0, -141], drilled([300, 200, 18], on(b, 'x+', 0)), [-300, 0, 0]] },
  옆면끼리: { said: 'ends 가→나 200×18 YZ', deep: 250, build: (a, b) => [drilled([300, 200, 18], on(a, 'x-', 0)), [0, 0, 0], drilled([250, 200, 18], on(b, 'x+', 0)), [-250, 0, 0]] },
  '넓은 면끼리': { said: 'faces 가→나 310×200 ZY', build: (a, b) => [drilled([18, 200, 330], on(a, 'x-', 151)), [0, 0, -151], drilled([18, 200, 310], on(b, 'x+', 141)), [-18, 0, -141]] },
  // 나의 넓은 면에 폭 18·깊이 5의 홈을 파고 그 바닥에 구멍을 낸다: 홈의 바닥이 x = 0
  '홈에 끼움': {
    said: 'groove 가→나 200×18 YZ',
    build: (a, b) => [
      drilled([300, 200, 18], on(a, 'x-', 0)),
      [0, 0, 0],
      moved(bored([310, 23, 200], b.map((s) => ({ cx: 169 - s.z, cz: s.y, y0: 5, y1: 5 + (s.depth ?? 18), r: s.r, s: 0 })), [[151, 0, 0, 169, 5, 200]]), ([x, y, z]) => [23 - y, z, 310 - x]),
      [-18, 0, -141],
    ],
  },
};
/** depth가 0이면 뚫린 구멍 */
const H = (y: number, z = 9, r = 4, depth = 12, half = 0): Spot => ({ y, z, r, ...(depth ? { depth } : {}), ...(half ? { half } : {}) });
/** 표: 구멍의 꼴 → 가, 나, 짝(맞음 · 나사 자리 · 크기가 다름 · 어긋남 · 한쪽만) */
const HOLES: [name: string, a: Spot[], b: Spot[], said: string[]][] = [
  ['구멍 없음', [], [], []],
  ['같은 자리·같은 지름', [H(50)], [H(50, 9, 4, 10)], ['fit 8×12 8×10']],
  ['어긋남', [H(50)], [H(53, 8.5)], ['off 8×12 8×12 3,0.5']],
  ['멀리 떨어진 둘', [H(50)], [H(60.5)], ['only 8×12 -', 'only - 8×12']],
  ['지름이 다름', [H(50)], [H(50, 9, 5)], ['size 8×12 10×12']],
  ['뚫린 구멍과 가는 막힌 구멍', [H(50, 9, 1.5, 15)], [H(50, 9, 2.5, 0)], ['screw 3×15 5×18관통']],
  ['뚫린 구멍이 더 가늚', [H(50, 9, 4, 15)], [H(50, 9, 2.5, 0)], ['size 8×15 5×18관통']],
  ['뚫린 구멍이 두 배보다 굵음', [H(50, 9, 1.5, 15)], [H(50, 9, 3.5, 0)], ['size 3×15 7×18관통']],
  ['가에만', [H(50)], [], ['only 8×12 -']],
  ['나에만', [], [H(50)], ['only - 8×12']],
  ['셋 가운데 하나가 어긋나고 하나가 빠짐', [H(30), H(100), H(170)], [H(30), H(101)], ['fit 8×12 8×12', 'off 8×12 8×12 1,0', 'only 8×12 -']],
];
const DOMINO: typeof HOLES = [
  ['도미노', [H(50, 9, 4, 14, 9)], [H(50, 9, 4, 15, 9)], ['fit 8~26×14 8~26×15']],
  ['한쪽이 긴 도미노', [H(50, 9, 4, 14, 9)], [H(50, 9, 4, 15, 12)], ['size 8~26×14 8~32×15']],
  ['도미노와 둥근 구멍', [H(50, 9, 4, 14, 9)], [H(50)], ['size 8~26×14 8×12']],
];

describe('571차: 붙는 꼴 × 구멍의 꼴', () => {
  for (const [kind, { said, deep = 18, build }] of Object.entries(KINDS))
    it(kind, () => {
      const got: [string, unknown][] = [], want: [string, unknown][] = [];
      for (const [name, a, b, pairs] of [...HOLES, ...(kind === '홈에 끼움' ? [] : DOMINO)]) {
        const [ea, at, eb, bt] = build(a, b);
        const r = all(made(scene([['가', ea, at], ['나', eb, bt]])));
        got.push([name, [r.joins, r.pairs[0]?.sort(), r.lone]]);
        // 나의 옆면을 가의 넓은 면에 댄 것은 옆면을 댄 나가 앞이고, 넓은 면끼리는 긴 쪽이 z다
        const swap = (s: string): string => s.replace(/^(\w+) (\S+) (\S+)/, '$1 $3 $2');
        const turn = (s: string): string => s.replace(/(\S+),(\S+)$/, '$2,$1');
        want.push([name, [[said], pairs.map((s) => s.replace('18관통', `${deep}관통`)).map((s) => (said.includes('나→가') ? swap(s) : said.endsWith('ZY') ? turn(s) : s)).sort(), []]]);
      }
      expect(got).toEqual(want);
    });

  it('비스듬히 자른 면끼리(연귀): 붙는 폭은 두께의 √2배, 거기에 낸 구멍은 읽지 못했다고 적는다', () => {
    const slant = (e: Ents): Ents => moved(e, ([x, y, z]) => [x + z * (1 - x / 300), y, z]);
    // 나는 가를 45° 평면으로 뒤집은 것: (x, z) → (z, x)
    const other = (e: Ents): Ents => moved(slant(e), ([x, y, z]) => [z, 200 - y, x]);
    const mitre = (d: Drill[]): ReturnType<typeof all> => all(made(scene([['가', slant(drilled([300, 200, 18], d)), [0, 0, 0]], ['나', other(drilled([300, 200, 18])), [0, 0, 0]]])));
    expect(mitre([])).toEqual({ joins: [`bevel 가→나 200×${n(18 * Math.SQRT2)} Y`], pairs: [[]], lone: [] });
    expect(mitre([dow('x-', [100, 9])]).joins).toEqual([`bevel 가→나 200×${n(18 * Math.SQRT2)} Y 모름`]);
  });
});

/** 옆판 하나에 선반 하나. d: 선반을 옆판에서 뗀 거리, up: 선반의 구멍을 올린 거리 */
const shelf = (d = 0, up = 0, o: { w?: number; over?: number } = {}): Model =>
  scene([['가', drilled([300, 200, 18], [dow('x-', [50, 9 + up])]), [d, o.over ?? 0, 0]], ['나', drilled([18, 200, 300], [dow('x+', [50, 150])]), [-18, 0, -141]]]);

describe('571차: 어디까지를 붙은 것·맞는 것으로 보나', () => {
  it('떨어짐: 0.2 mm까지는 맞닿음, 1 mm까지는 얼마나 떨어졌는지, 그보다 멀면 붙은 것이 아니고 옆면 구멍이 남는다', () => {
    const at = (d: number): unknown[] => { const r = all(made(shelf(d))); return [r.joins, r.pairs, r.lone]; };
    expect(at(0.19)).toEqual([['edge 가→나 200×18 YZ'], [['fit 8×12 8×12']], []]);
    expect(at(0.21)).toEqual([['edge 가→나 200×18 YZ 떨어짐 0.21'], [['fit 8×12 8×12']], []]);
    expect(at(0.99)).toEqual([['edge 가→나 200×18 YZ 떨어짐 0.99'], [['fit 8×12 8×12']], []]);
    expect(at(1.01)).toEqual([[], [], ['8×12']]);
  });
  it('파고듦: 얇은 판의 두께까지. 다른 판을 아주 뚫고 지나가는 판은 적지 않는다', () => {
    const at = (d: number): string[] => all(made(shelf(-d))).joins;
    expect([at(0.19), at(0.21), at(5), at(17.9)]).toEqual([['edge 가→나 200×18 YZ'], ['edge 가→나 200×18 YZ 파고듦 0.21'], ['edge 가→나 200×18 YZ 파고듦 5'], ['edge 가→나 200×18 YZ 파고듦 17.9']]);
    expect(at(60)).toEqual([]);
  });
  it('구멍: 0.2 mm까지는 같은 자리, 10 mm까지는 어긋난 짝', () => {
    const at = (up: number): string[] => all(made(shelf(0, up))).pairs[0]!;
    expect([at(0.19), at(0.21), at(-3)]).toEqual([['fit 8×12 8×12'], ['off 8×12 8×12 0,0.21'], ['off 8×12 8×12 0,3']]);
    const far = (y: number): string[] => all(made(scene([['가', drilled([300, 200, 18], [dow('x-', [50, 9])]), [0, 0, 0]], ['나', drilled([18, 200, 300], [dow('x+', [50 + y, 150])]), [-18, 0, -141]]]))).pairs[0]!.sort();
    expect([far(9.9), far(10.1)]).toEqual([['off 8×12 8×12 9.9,0'], ['only - 8×12', 'only 8×12 -']]);
  });
  it('나사 자리: 뚫린 쪽이 막힌 쪽 지름의 두 배까지(0.2 mm는 봐준다)', () => {
    const at = (b: Drill[]): string[] => all(made(scene([['가', drilled([300, 200, 18], [dow('x-', [50, 9], 1.5, 15)]), [0, 0, 0]], ['나', drilled([18, 200, 300], b), [-18, 0, -141]]]))).pairs[0]!;
    const open = (r: number): Drill => ({ on: 'x+', at: [50, 150], r });
    expect([at([open(3)]), at([open(3.2)])]).toEqual([['screw 3×15 6×18관통'], ['size 3×15 6.4×18관통']]);
  });
  it('파고든 판에 난 굵은 구멍의 벽은 붙는 자리가 아니다', () => {
    // 가는 나의 속으로 6 mm 들어가고 나의 뚫린 구멍(지름 10)은 그 안에 있다
    const l = all(made(scene([['가', drilled([300, 200, 18], [dow('x-', [50, 9], 4, 30)]), [-6, 0, 0]], ['나', drilled([18, 200, 300], [{ on: 'x+', at: [50, 150], r: 5 }]), [-18, 0, -141]]])));
    expect(l).toEqual({ joins: ['edge 가→나 200×18 YZ 파고듦 6'], pairs: [['screw 8×30 10×18관통']], lone: [] });
  });
  it('두 겹 구멍은 붙는 쪽에서 보이는 지름과 깊이로 견준다', () => {
    // 나: 왼쪽 겉면에서 지름 10으로 6 mm, 나머지는 지름 5. 가를 오른쪽에 대면 가는 쪽, 왼쪽에 대면 굵은 쪽을 만난다
    const two = moved(bored([300, 18, 200], [{ cx: 150, cz: 50, y0: 0, y1: 12, r: 2.5, s: 0 }, { cx: 150, cz: 50, y0: 12, y1: 18, r: 5, s: 0 }], []), ([x, y, z]) => [18 - y, z, 300 - x]);
    const at = (to: 'x-' | 'x+'): string[] => all(made(scene([['가', drilled([300, 200, 18], [dow(to, [50, 9], 1.5, 30)]), [to === 'x-' ? 18 : -300, 0, 141]], ['나', two, [0, 0, 0]]]))).pairs[0]!;
    expect([at('x-'), at('x+')]).toEqual([['screw 3×30 5×12관통'], ['size 3×30 10×6']]);
  });
  it('도미노 조각은 두 판의 홈에 끼운 것이고, 판끼리는 구멍이 맞는다', () => {
    const l = all(made(scene([['가', drilled([300, 200, 18], [{ on: 'x-', at: [50, 9], r: 4, half: 9, depth: 30 }]), [0, 0, 0]], ['나', drilled([18, 200, 300], [{ on: 'x+', at: [50, 150], r: 4, half: 9, depth: 12 }]), [-18, 0, -141]], ['핀', drilled([42, 26, 8]), [-12, 37, 5]]])));
    expect([l.joins.map((j) => j.replace(/ \d.*/, '')), l.pairs.flat(), l.lone]).toEqual([['edge 가→나', 'groove 핀→가', 'groove 핀→나'], ['fit 8~26×30 8~26×12'], []]);
  });
  it('겹친 폭이 1 mm가 안 되면 모서리만 스친 것이다', () => {
    const at = (over: number): string[] => all(made(shelf(0, 0, { over: 200 - over }))).joins;
    expect([at(0.95), at(1.05), at(0), at(-1)]).toEqual([[], ['edge 가→나 18×1.05 ZY'], [], []]);
  });
  it('자리 밖으로 나간 상대의 구멍도 짝으로 보지만, 자리 밖의 구멍끼리는 말하지 않는다', () => {
    // 나의 구멍은 붙는 띠(z 0~18) 밖(z = 20), 가의 것은 안(z = 14)
    const at = (za: number | null): string[] => all(made(scene([['가', drilled([300, 200, 18], za === null ? [] : [dow('x-', [50, za], 2)]), [0, 0, 0]], ['나', drilled([18, 200, 300], [dow('x+', [50, 161], 2)]), [-18, 0, -141]]]))).pairs[0]!;
    expect([at(14), at(null)]).toEqual([['off 4×12 4×12 0,6'], []]);
  });
  it('홈에 끼운 뒤판은 홈의 벽과 바닥에 닿아도 한 자리이고, 여유가 있으면 얼마나 떨어졌는지 적는다', () => {
    const at = (thick: number, into: number): string[] =>
      all(made(scene([['뒤판', drilled([300, 200, thick]), [-into, 0, 0]], ['옆판', moved(bored([310, 18, 200], [], [[150, 0, 0, 156, 8, 200]]), ([x, y, z]) => [-y, z, 310 - x]), [0, 0, -154 - (6 - thick) / 2]]]))).joins;
    expect(at(6, 8)).toEqual(['groove 뒤판→옆판 200×8 YX']);
    expect(at(5.4, 7.5)).toEqual(['groove 뒤판→옆판 200×7.5 YX 떨어짐 0.3']);
  });
});

describe('571차: 놓인 자리마다', () => {
  /** 같은 옆판 둘(오른쪽은 거울)과 선반 하나: 왼쪽은 맞고 오른쪽은 1 mm 어긋난다 */
  const parts = (): [string, Ents][] => [
    ['옆판', drilled([18, 200, 300], [dow('x+', [50, 150]), dow('x+', [150, 150])])],
    ['선반', drilled([300, 200, 18], [dow('x-', [50, 9]), dow('x-', [150, 9]), dow('x+', [51, 9]), dow('x+', [150, 9])])],
  ];
  const insts = (): { kind: 'component'; def: number; m: number[] }[] => [
    { kind: 'component', def: 0, m: T([1, 0, 0, 0, 1, 0, 0, 0, 1], -18, 0, -141) },
    { kind: 'component', def: 0, m: T(MIRROR, 318, 0, -141) },
    { kind: 'component', def: 1, m: T([1, 0, 0, 0, 1, 0, 0, 0, 1]) },
  ];
  const nested = (...at: number[][]): Model => ({
    defs: [...parts().map(([name, ents]) => ({ name, kind: 'component' as const, ents })), { name: '몸통', kind: 'group' as const, ents: { insts: insts() } }],
    root: { insts: at.map((m) => ({ kind: 'group' as const, def: 2, m })) },
    options: [['UnitsOptions', [['LengthUnit', { i32: 2 }]]]],
  });
  const want = [['fit 8×12 8×12', 'fit 8×12 8×12'], ['fit 8×12 8×12', 'off 8×12 8×12 1,0']];
  const sorted = (l: PlateList): string[][] => (l.joins ?? []).map((j) => j.pairs.map(pair).sort()).sort();
  for (const [name, of, m] of [
    ['그대로', vffOf, T([1, 0, 0, 0, 1, 0, 0, 0, 1])],
    ['2020 이하 꼴', mfcOf, T([1, 0, 0, 0, 1, 0, 0, 0, 1], 900, 100, 50)],
    ['37° 돌림', vffOf, T(spin(37), 500, -300, 80)],
    ['거울', vffOf, T(MIRROR, 40, 30, 20)],
    ['누인 것', vffOf, T([1, 0, 0, 0, 0, 1, 0, -1, 0], 70)],
  ] as const)
    it(`그룹 안의 판: ${name}`, () => {
      const l = made(nested([...m]), of);
      expect([l.rows.map((r) => [r.names, r.count]), sorted(l), l.lone]).toEqual([[[['옆판'], 2], [['선반'], 1]], want, undefined]);
      expect((l.joins ?? []).map((j) => [j.kind, j.a, j.b, ...j.size.map(n)])).toEqual([['edge', [1, 0], [0, 0], 200, 18], ['edge', [1, 0], [0, 1], 200, 18]]);
    });
  it('그룹을 두 번 놓으면 자리마다 제 판끼리 붙는다', () => {
    const l = made(nested(T([1, 0, 0, 0, 1, 0, 0, 0, 1]), T(spin(90), 2000)));
    expect([l.rows.map((r) => r.count), (l.joins ?? []).map((j) => [j.a, j.b]), sorted(l)]).toEqual([[4, 2], [[[1, 0], [0, 0]], [[1, 0], [0, 1]], [[1, 1], [0, 2]], [[1, 1], [0, 3]]], [want[0], want[0], want[1], want[1]]]);
  });
  it('길이 쪽으로만 늘려 놓은 판도 놓인 크기로 잰다', () => {
    const m = scene([['가', drilled([150, 200, 18], [dow('x-', [50, 9], 4, 6)]), [2, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0, 1]], ['나', drilled([18, 200, 300], [dow('x+', [50, 150])]), [-18, 0, -141], [300, 0, -141]]]);
    const l = made(m);
    expect([l.rows[1]!.size, all(l).pairs]).toEqual([[300, 200, 18], [['fit 8×12 8×12'], []]]);
  });
  it('인치 문서도 값은 mm다', () => {
    const { defs, root } = shelf(0, 0.5);
    const l = made({ defs, root, options: [['UnitsOptions', [['LengthUnit', { i32: 0 }]]]] });
    expect([l.unit, all(l)]).toEqual(['in', { joins: ['edge 가→나 200×18 YZ'], pairs: [['off 8×12 8×12 0,0.5']], lone: [] }]);
  });
  it('같은 자리에 두 번 놓은 판은 두께만큼 파고든 것이다', () => {
    expect(all(made(scene([['가', drilled([300, 200, 18]), [0, 0, 0], [0, 0, 0]]]))).joins).toEqual(['faces 가→가 300×200 XY 파고듦 18']);
  });
  it('손가락 장부처럼 엇갈려 끼운 판은 파고들었다고 하지 않는다', () => {
    // 가의 왼쪽 끝과 나의 위쪽 끝에 너비 50의 이를 번갈아 낸다
    const teeth = (from: number): [number, number, number, number, number, number][] => [from, from + 100].map((y) => [0, y, 0, 18, y + 50, 18]);
    const a = bored([300, 200, 18], [], teeth(0)), b = moved(bored([300, 200, 18], [], teeth(50)), ([x, y, z]) => [18 - z, y, x]);
    const l = made(scene([['가', a, [0, 0, 0]], ['나', moved(b, ([x, y, z]) => [x, y, 18 - z]), [0, 0, 0]]]));
    expect((l.joins ?? []).map((j) => [j.bite, j.gap])).toEqual([[undefined, undefined]]);
  });
  it('붙은 것이 없으면 목록에 칸을 만들지 않는다', () => {
    const l = made(scene([['가', drilled([300, 200, 18]), [0, 0, 0]], ['나', drilled([300, 200, 18]), [0, 500, 0]]]));
    expect(['joins' in l, 'lone' in l]).toEqual([false, false]);
  });
});

describe('571차: 셈의 조각', () => {
  let seed = 571;
  const roll = (): number => (seed = (seed * 48271) % 2147483647) / 2147483647;
  it('함께 덮는 자리의 넓이는 점을 찍어 센 것과 같다', () => {
    const soup = (l: P2[]): Soup => new Soup(Float64Array.from(l.flatMap((p, k) => [...p, ...l[(k + 1) % l.length]!])));
    /** 가운데에서 반지름이 들쭉날쭉한 별꼴 */
    const star = (m: number): P2[] => { const [x, y] = [30 + 40 * roll(), 30 + 40 * roll()]; return Array.from({ length: m }, (_, k): P2 => { const [r, t] = [10 + 30 * roll(), (2 * Math.PI * (k + 0.3 * roll())) / m]; return [x + r * Math.cos(t), y + r * Math.sin(t)]; }); };
    let met = 0;
    for (const m of [3, 5, 9, 40]) {
      const [a, b] = [soup(star(m)), soup(star(m + 2))];
      const r = common(a, b, 1e-9);
      let hits = 0;
      for (let x = 0; x < 200; x++) for (let y = 0; y < 200; y++) { const p: P2 = [x / 2 + 0.2513, y / 2 + 0.2487]; if (a.has(p, 0) && b.has(p, 0)) hits++; }
      expect(Math.abs((r?.area ?? 0) - hits / 4)).toBeLessThan(12);
      if (!r) continue;
      met++;
      expect([a.has(r.mid, 0), b.has(r.mid, 0)]).toEqual([true, true]);
    }
    expect(met).toBeGreaterThan(2);
  });
  it('턱이 진 면을 좁은 띠가 가로지르면 턱까지만 덮는다(턱의 두 끝이 모두 띠 밖)', () => {
    const soup = (l: P2[], turn: boolean): Soup => new Soup(Float64Array.from(l.flatMap((p, k) => [p, l[(k + 1) % l.length]!].flatMap(([x, y]) => (turn ? [y, x] : [x, y])))));
    const strip = (x: number, y: number, w: number, h: number): P2[] => [[x, y], [x + w, y], [x + w, y + h], [x, y + h]];
    // 걸레받이 자리를 따낸 옆판: 오른쪽 위(500..560 × 100..720)가 빈다. 빗은 이가 셋
    const step: P2[] = [[0, 0], [560, 0], [560, 100], [500, 100], [500, 720], [0, 720]];
    const comb: P2[] = [[0, 0], [90, 0], [90, 50], [20, 50], [20, 80], [90, 80], [90, 130], [20, 130], [20, 160], [90, 160], [90, 200], [0, 200]];
    for (const turn of [false, true])
      expect([[step, strip(510, 20, 18, 300)], [step, strip(510, 90, 18, 300)], [comb, strip(40, -10, 12, 220)]].map(([a, b]) => common(soup(a!, turn), soup(b!, turn), 1e-6)?.area ?? 0)).toEqual([18 * 80, 18 * 10, 12 * 140]);
  });
  it('겹치는 상자의 짝을 하나도 빠뜨리지 않는다', () => {
    const boxes = Float64Array.from(Array.from({ length: 60 }, () => { const p = [0, 1, 2].map(() => Math.floor(30 * roll())); return [...p, ...p.map((v) => v + Math.floor(9 * roll()))]; }).flat());
    const want: string[] = [], got: string[] = [];
    for (let i = 0; i < 60; i++) for (let j = i + 1; j < 60; j++) if ([0, 1, 2].every((a) => boxes[6 * i + a]! <= boxes[6 * j + a + 3]! && boxes[6 * j + a]! <= boxes[6 * i + a + 3]!)) want.push(`${i},${j}`);
    touching(boxes, (i, j) => void got.push(`${i},${j}`));
    expect([got.sort(), want.length > 20]).toEqual([want.sort(), true]);
  });
});

describe('571차: 무작위 모형', () => {
  it('넣은 수로 셈한 답과 같다: 허용치 앞뒤의 떨어짐·파고듦·어긋남, 여러 번 놓은 판, 거울·돌림·늘임, 그룹 속의 그룹, 인치', () => {
    let seed = 57;
    const roll = (): number => (seed = (seed * 48271) % 2147483647) / 2147483647;
    const count: Record<string, number> = {};
    const add = (k: string): void => void (count[k] = (count[k] ?? 0) + 1);
    const wrong: string[] = [];
    const N = 24;
    for (let k = 0; k < N; k++) {
      const from = seed;
      const { m, want, lone, tags } = mateCase(roll);
      const l = made(m, k % 2 ? mfcOf : vffOf);
      // 판으로 읽지 못하면 견줄 수 없다(지금은 하나도 없다)
      if (l.rows.reduce((s, r) => s + r.count, 0) !== (m.defs!.at(-2) as { ents: Ents }).ents.insts!.length) {
        add('뺌');
        continue;
      }
      const got = mateSaid(l);
      const why = mateDiff(got, { want, lone }, 0.08) || (got.dim ? '모름이 있음' : '');
      if (why) wrong.push(`씨 ${from} [${tags}] ${why}`);
      add('견줌');
      tags.forEach(add);
      for (const w of want) for (const p of w.pairs) add(p.what);
    }
    expect(wrong).toEqual([]);
    expect([count['견줌'], count['뺌']]).toEqual([N, undefined]);
    // 꼴마다 들어 있다
    for (const k of ['fit', 'screw', 'size', 'off', 'only', '맞닿음', '떨어짐', '파고듦', '붙지 않음', '넓은 면끼리', '같은 정의를 두 번', '늘여 놓음', '옆으로 내밈', '거울', '인치', '바로 놓음', '아무렇게나 돌림', '소수 3자리', '소수 4자리', '그대로 적은 좌표']) expect([k, (count[k] ?? 0) > 0]).toEqual([k, true]);
  });
});
