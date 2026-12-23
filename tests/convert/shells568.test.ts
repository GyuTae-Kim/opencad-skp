/**
 * 568차: 속이 막힌 빈 데의 벽(src/convert/shells.ts · plates.ts) — 닫힌 상자들을 겹쳐 넣은 합성 모형을, 만든 상자의 수와 크기로 견준다.
 * (ㄱ) 빈 데의 벽은 부품이 아니다: 두 형식, 자세·거울, 반올림, 면 뒤집힘(일부·모두), 빈 데 둘, 빈 데 속의 물건, 0.1 mm로 가까운 껍데기
 * (ㄴ) 진짜 판은 그대로 판이다: 열린 상자 속, 빈 데 속, 두께 없는 상자 속, 뒤집힌 방 속, 뒤집힌 면에 칠한 것, 벽을 뚫거나 벽에 닿은 것
 * (ㄷ) 속이 빈 판은 바깥 치수의 판 하나이고, 빈 데가 다르면 다른 부품이다
 * (ㄹ) 무작위로 겹쳐 넣은 상자·기둥·꺾인 덩이에서 만든 것만 나온다
 */
import { describe, expect, it } from 'vitest';
import { createDoc } from '../../src/app/doc';
import { exportScope } from '../../src/app/exportparts';
import type { PlateList } from '../../src/app/protocol';
import { sceneToPlates } from '../../src/convert/platesjob';
import { skpToScene } from '../../src/index';
import { carved, I, join, MIRROR, spin, T, type P2 } from '../plateents';
import { mfcOf, vffOf, type Ents, type FaceSpec, type Model, type V } from '../twowriters';

const model = (defs: [string, Ents, number[][]?][], o: Partial<Model> = {}): Model => ({
  defs: defs.map(([name, ents]) => ({ name, kind: 'component', ents })),
  root: { insts: defs.flatMap(([, , ms], def) => (ms ?? [T(I, 0, 5000 * def)]).map((m) => ({ kind: 'component' as const, def, m }))) },
  options: [['UnitsOptions', [['LengthUnit', { i32: 2 }]]]],
  ...o,
});
function make(m: Model, of: (m: Model) => Uint8Array = vffOf): PlateList {
  const b = of(m);
  const d = createDoc('m.skp', b.length, { scene: skpToScene(b, { name: 'm.skp', outline: true, extras: true, smooth: true }), ms: 1 });
  const r = sceneToPlates(d.scene, 'm.skp', { ...exportScope(d, { sel: null, pictures: false, edges: false }), plates: { label: '{0}개 · 두께 {1}', guess: false } });
  if (typeof r.plates !== 'object') throw new Error('목록이 없음');
  return r.plates;
}
const f1 = (v: number): number => +v.toFixed(1);
/** 판마다 [개수, 치수, 빈 데], 판이 아닌 것은 까닭마다 수 */
const said = ({ rows, other }: PlateList): [string[], Record<string, number>] => [rows.map((r) => `${r.count} ${r.size.map(f1).join('×')}${r.cavity ? ' 빈' : ''}`).sort(), Object.fromEntries(other.map((o) => [o.why, o.count]).sort())];

interface Look {
  /** 면을 뒤집나(면의 차례마다) */
  flip?: (i: number) => boolean;
  mat?: number;
  back?: number;
  digits?: number;
  turn?: (p: V) => V;
}
/** 밑면(반시계)을 z0에서 z1까지 세운 기둥 */
function prism(base: P2[], z0: number, z1: number, o: Look = {}): Ents {
  const n = base.length;
  const pts = [z0, z1].flatMap((z) => base.map(([x, y]) => (o.turn ?? ((p: V): V => p))([x, y, z]).map((v) => (o.digits === undefined ? v / 25.4 : +(v / 25.4).toFixed(o.digits))) as V));
  const loops = [base.map((_, k) => n - 1 - k), base.map((_, k) => n + k), ...base.map((_, k) => [k, (k + 1) % n, n + ((k + 1) % n), n + k])];
  return { pts, faces: loops.map((l, i): FaceSpec => ({ loops: [o.flip?.(i) ? [...l].reverse() : l], ...(o.mat === undefined ? {} : { mat: o.mat }), ...(o.back === undefined ? {} : { back: o.back }) })), edge: () => ({}) };
}
type Box = [x0: number, y0: number, z0: number, x1: number, y1: number, z1: number];
const box = ([x0, y0, z0, x1, y1, z1]: Box, o?: Look): Ents => prism([[x0, y0], [x1, y0], [x1, y1], [x0, y1]], z0, z1, o);
const inward = (): boolean => true;
/** 빈 데의 벽: 면의 앞이 속을 본다 */
const hole = (b: Box, o: Look = {}): Ents => box(b, { flip: inward, ...o });
const all = (...l: Ents[]): Ents => join(...l.map((e): [Ents, V] => [e, [0, 0, 0]]));
const one = (e: Ents, of?: (m: Model) => Uint8Array, m?: number[]): ReturnType<typeof said> => said(make(model([['가', e, ...(m ? [[m]] : [])] as [string, Ents, number[][]?]]), of));
/** 공간에서 아무렇게나 돌린다 */
const tilt = (a: number, b: number): ((p: V) => V) => {
  const [c, s, d, t] = [Math.cos(a), Math.sin(a), Math.cos(b), Math.sin(b)];
  return ([x, y, z]) => { const [u, v] = [x * c - y * s, x * s + y * c]; return [u, v * d - z * t, v * t + z * d]; };
};

const CRATE: Box = [0, 0, 0, 600, 500, 120], ROOM: Box = [12, 12, 12, 588, 488, 108];
const DOOR: Box = [0, 0, 0, 600, 400, 36], CORE: Box = [40, 40, 4, 560, 360, 32];

describe('568차: 속이 막힌 빈 데의 벽은 부품이 아니다', () => {
  for (const [name, of] of [['2021 이후 꼴', vffOf], ['2020 이하 꼴', mfcOf]] as const)
    it(`상자와 문짝 — ${name}`, () => {
      expect(one(all(box(CRATE), hole(ROOM)), of)).toEqual([[], { block: 1, void: 1 }]);
      expect(one(all(box(DOOR), hole(CORE)), of)).toEqual([['1 600×400×36 빈'], { void: 1 }]);
    });
  it('자세·거울·반올림이 달라도 같다', () => {
    for (const m of [T(spin(33), 700, 90, 40), T(MIRROR, 300), T([0, 0, 1, 1, 0, 0, 0, 1, 0]), T(I, 2_000_000, 0, 0)]) expect(one(all(box(DOOR), hole(CORE)), vffOf, m)).toEqual([['1 600×400×36 빈'], { void: 1 }]);
    const o = { digits: 3, turn: tilt(0.7, 1.1) };
    expect(one(all(box(DOOR, o), hole(CORE, o)))).toEqual([['1 600×400×36 빈'], { void: 1 }]);
  });
  it('면이 뒤집혀도: 일부만, 그룹을 통째로', () => {
    // 넓은 면 하나와 옆면 하나
    const some = (i: number): boolean => i === 1 || i === 3;
    expect(one(all(box(DOOR, { flip: some }), hole(CORE)))).toEqual([['1 600×400×36 빈'], { void: 1 }]);
    expect(one(all(box(DOOR), box(CORE, { flip: (i) => !some(i) })))).toEqual([['1 600×400×36 빈'], { void: 1 }]);
    expect(one(all(box(DOOR, { flip: inward }), box(CORE)))).toEqual([['1 600×400×36 빈'], { void: 1 }]);
    expect(one(all(box(CRATE, { flip: inward }), box(ROOM)))).toEqual([[], { block: 1, void: 1 }]);
  });
  it('빈 데가 둘이어도, 빈 데 안에 물건이 있어도, 그 물건도 속이 비었어도 만든 것만 센다', () => {
    const two = all(box(DOOR), hole([40, 40, 4, 280, 360, 32]), hole([320, 40, 4, 560, 360, 32]));
    expect(one(two)).toEqual([['1 600×400×36 빈'], { void: 2 }]);
    const shelf: Box = [50, 50, 40, 450, 350, 58];
    for (const flip of [undefined, inward]) expect(one(all(box(CRATE), hole(ROOM), box(shelf, { flip })))).toEqual([['1 400×300×18'], { block: 1, void: 1 }]);
    expect(one(all(box(CRATE), hole(ROOM), box(shelf), hole([60, 60, 44, 440, 340, 54])))).toEqual([['1 400×300×18 빈'], { block: 1, void: 2 }]);
    // 통째로 뒤집힌 것도
    expect(one(all(box(CRATE, { flip: inward }), box(ROOM), box(shelf, { flip: inward }), box([60, 60, 44, 440, 340, 54])))).toEqual([['1 400×300×18 빈'], { block: 1, void: 2 }]);
  });
  it('0.1 mm로 가까운 껍데기, 판 속의 작은 자석 자리', () => {
    for (const digits of [undefined, 3]) expect(one(all(box(DOOR, { digits }), hole([0.1, 0.1, 0.1, 599.9, 399.9, 35.9], { digits })))).toEqual([['1 600×400×36 빈'], { void: 1 }]);
    expect(one(all(box([0, 0, 0, 500, 300, 18]), hole([20, 20, 5, 32, 32, 8])))).toEqual([['1 500×300×18 빈'], { void: 1 }]);
  });
  it('둥근 빈 데와, 그룹에 넣지 않은 것', () => {
    const round = (n: number, r: number): P2[] => Array.from({ length: n }, (_, k): P2 => [300 + r * Math.cos((2 * Math.PI * k) / n), 200 + r * Math.sin((2 * Math.PI * k) / n)]);
    for (const n of [12, 96]) expect(one(all(box(DOOR), prism(round(n, 150), 5, 30, { flip: inward })))).toEqual([['1 600×400×36 빈'], { void: 1 }]);
    const l = make(model([], { root: all(box(DOOR), hole(CORE)) }));
    expect(said(l)).toEqual([['1 600×400×36 빈'], { void: 1 }]);
    expect([l.rows[0]!.nodes, l.rows[0]!.bits!.map((b) => b.node), l.other[0]!.bits!.length]).toEqual([[], [-1], 1]);
  });
  it('속이 빈 판 하나뿐인 그룹은 그룹째 그 줄이다', () => {
    const l = make(model([['문', all(box(DOOR), hole(CORE))]]));
    expect([l.rows[0]!.nodes.length, l.rows[0]!.bits, l.other[0]!.nodes, l.other[0]!.bits!.length]).toEqual([1, undefined, [], 1]);
  });
});

describe('568차: 진짜 판은 그대로 판이다', () => {
  const shelf: Box = [20, 20, 40, 580, 380, 58];
  const SHELF = '1 560×360×18';
  it('열린 상자(서랍) 속의 판은 면이 뒤집혔어도 판이다', () => {
    const drawer = carved([600, 400, 150], [[12, 12, 12, 588, 388, 150]]);
    for (const flip of [undefined, inward]) expect(one(all(drawer, box(shelf, { flip })))[0]).toEqual([SHELF]);
  });
  it('두께 없이 그린 닫힌 상자 속의 판', () => {
    const body: Box = [0, 0, 0, 600, 400, 700];
    expect(one(all(box(body), box(shelf), box([20, 20, 300, 580, 380, 318])))).toEqual([['2 560×360×18'], { block: 1 }]);
    // 안에서 보려고 면을 뒤집은 방에 떠 있는 판
    expect(one(all(box([-900, -900, -900, 1500, 1500, 1500], { flip: inward }), box(shelf)))).toEqual([[SHELF], { block: 1 }]);
    // 뒤집힌 면에 재질을 칠한 판: 칠한 쪽이 바깥이다
    const materials = [{ name: '나무', rgb: [120, 80, 40] as V }];
    const paint = (o: Look): PlateList => make(model([['가', all(box(body), box(shelf, { flip: inward, ...o }))]], { materials }));
    expect(said(paint({ back: 0 }))).toEqual([[SHELF], { block: 1 }]);
    // 앞에도 칠했으면 앞이 보이는 쪽이라 빈 데의 벽이다
    expect(said(paint({ mat: 0, back: 0 }))).toEqual([[], { block: 1, void: 1 }]);
    expect(said(paint({}))).toEqual([[], { block: 1, void: 1 }]);
  });
  it('빈 데의 벽에 꼭 맞거나 바닥에 놓인 판', () => {
    for (const flip of [undefined, inward])
      for (const b of [[12, 12, 40, 588, 488, 58], [100, 100, 12, 400, 300, 30]] as Box[])
        for (const digits of [undefined, 3])
          expect(one(all(box(CRATE, { digits }), hole(ROOM, { digits }), box(b, { flip, digits })))).toEqual([[`1 ${b[3] - b[0]}×${b[4] - b[1]}×18`], { block: 1, void: 1 }]);
  });
  it('벽을 뚫고 나간 판과, 꺾인 덩이의 우묵한 데를 건너는 판은 속에 든 것이 아니다', () => {
    expect(one(all(box([0, 0, 0, 600, 400, 700]), box([300, 20, 40, 900, 380, 58], { flip: inward })))).toEqual([['1 600×360×18'], { block: 1 }]);
    // ㄷ자 덩이: 꼭짓점은 모두 두 다리 안에 있다
    const u: P2[] = [[0, 0], [900, 0], [900, 600], [600, 600], [600, 200], [300, 200], [300, 600], [0, 600]];
    expect(one(all(prism(u, 0, 400), box([50, 400, 100, 850, 560, 118], { flip: inward })))[0]).toEqual(['1 800×160×18']);
    // 가운데가 뚫린 덩이: 판의 변은 모두 속에 있고 구멍의 벽이 판을 지난다
    expect(one(all(carved([900, 600, 400], [[400, 250, 0, 500, 350, 400]]), box([50, 50, 100, 850, 550, 118], { flip: inward })))[0]).toEqual(['1 800×500×18']);
  });
  it('따로 묶은 그룹에 든 판', () => {
    const m = model([['속', box(shelf, { flip: inward }), []], ['겉', box([0, 0, 0, 600, 400, 700])]]);
    m.defs![1]!.ents.insts = [{ kind: 'group', def: 0, m: T(I) }];
    expect(said(make(m))).toEqual([[SHELF], { block: 1 }]);
  });
});

describe('568차: 속이 빈 판과 같은 부품', () => {
  const door = (core: Box, o?: Look): Ents => all(box(DOOR), hole(core, o));
  const rows = (...l: [Ents, number[]?][]): string[] => said(make(model(l.map(([e, m], i): [string, Ents, number[][]?] => [`가${i}`, e, ...(m ? [[m]] : [])] as [string, Ents, number[][]?]))))[0];
  it('빈 데까지 같으면 돌리고 뒤집어도 한 줄이고, 속이 찬 것이나 빈 데가 다른 것과는 다른 줄이다', () => {
    expect(rows([door(CORE)], [door(CORE), T(spin(90), 3000, 3000)], [door(CORE), T([1, 0, 0, 0, -1, 0, 0, 0, -1], 0, 9000)])).toEqual(['3 600×400×36 빈']);
    expect(rows([door(CORE)], [box(DOOR)])).toEqual(['1 600×400×36', '1 600×400×36 빈']);
    expect(rows([door(CORE)], [door([40, 40, 4, 560, 360, 31])])).toHaveLength(2);
    expect(rows([door([40, 40, 4, 300, 360, 32])], [door([60, 40, 4, 320, 360, 32])])).toHaveLength(2);
    // 왼쪽에 치우친 것과 오른쪽에 치우친 것은 돌리면 같다
    expect(rows([door([40, 40, 4, 300, 360, 32])], [door([300, 40, 4, 560, 360, 32])])).toEqual(['2 600×400×36 빈']);
  });
  it('빈 데의 벽을 선으로 나눠 그려도 같은 부품이다', () => {
    const [w, d, h] = [520, 320, 28];
    const lined = carved([w, d, h], [[-1, -1, -1, 0, 0, 0], [200, d, 0, 300, d + 1, h]], { lines: true });
    const inner: Ents = { ...lined, faces: lined.faces!.map((f) => ({ ...f, loops: f.loops.map((l) => [...l].reverse()) })) };
    expect(inner.faces!.length).toBeGreaterThan(6);
    expect(rows([door(CORE)], [join([box(DOOR), [0, 0, 0]], [inner, [40, 40, 4]])])).toEqual(['2 600×400×36 빈']);
  });
  it('거울로만 맞는 것은 서로를 가리킨다', () => {
    // 빈 데가 한 모퉁이로, 두께로도 치우쳤다
    const l = make(model([['가', door([40, 40, 4, 300, 200, 20])], ['나', door([300, 40, 4, 560, 200, 20])]]));
    expect(l.rows.map((r) => [r.count, r.twin])).toEqual([[1, 1], [1, 0]]);
  });
});

/** 되풀이가 짧지 않은 난수(mulberry32) */
function dice(seed: number): () => number {
  let a = seed;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

describe('568차: 무작위', () => {
  it('겹쳐 넣은 상자·기둥·꺾인 덩이에서 만든 판과 빈 데만 나온다', () => {
    const r = dice(568);
    const from = (a: number, b: number): number => a + (b - a) * r();
    const any = <A>(l: readonly A[]): A => l[Math.floor(r() * l.length)]!;
    const seen: Record<string, number> = {};
    const note = (k: string): void => void (seen[k] = (seen[k] ?? 0) + 1);
    let [compared, dropped] = [0, 0];
    for (let k = 0; k < 48; k++) {
      const digits = any([undefined, 3]);
      const turn = k % 3 ? tilt(from(0, 6), from(0, 6)) : undefined;
      const inverted = r() < 0.2;
      const parts: Ents[] = [];
      const plates: string[] = [];
      let [solids, holes, small] = [0, 0, false];
      /** 밑면 base를 세운 껍데기. out: 앞이 바깥을 보나. 넓이의 45%까지는 뒤집힌 면을 섞는다 */
      const shell = (base: P2[], z0: number, z1: number, out: boolean): number => {
        const side = base.map(([x, y], i) => Math.hypot(base[(i + 1) % base.length]![0] - x, base[(i + 1) % base.length]![1] - y) * (z1 - z0));
        const cap = Math.abs(base.reduce((s, [x, y], i) => s + x * base[(i + 1) % base.length]![1] - y * base[(i + 1) % base.length]![0], 0)) / 2;
        const area = [cap, cap, ...side];
        let room = r() < 0.4 ? 0.45 * area.reduce((a, b) => a + b, 0) : 0;
        const odd = new Set<number>();
        if (room) note('면을 섞어 뒤집음');
        for (const i of area.map((_, j) => j).sort(() => r() - 0.5)) if (area[i]! < room) [room] = [room - area[i]!, odd.add(i)];
        parts.push(prism(base, z0, z1, { digits, turn, flip: (i) => odd.has(i) !== (out === inverted) }));
        return cap * (z1 - z0);
      };
      const rectOf = (x0: number, y0: number, x1: number, y1: number): P2[] => [[x0, y0], [x1, y0], [x1, y1], [x0, y1]];
      const size = (l: number, w: number, t: number, hollow = false): string => `1 ${[Math.max(l, w), Math.min(l, w), t].map(f1).join('×')}${hollow ? ' 빈' : ''}`;
      const [L, W] = [Math.round(from(560, 900)), Math.round(from(420, 550))];
      const gap = any([0.1, 0.4, 4, 15]);
      note(`틈 ${gap}`);
      if (r() < 0.4) {
        // 속이 빈 판: 빈 데 하나나 둘, 네모나 둥근 것
        note('속이 빈 판');
        const t = Math.round(from(32, 48));
        const whole = shell(rectOf(0, 0, L, W), 0, t, true);
        let hollow = 0;
        if (r() < 0.4) {
          const n = any([12, 16, 24, 48, 96]);
          note('둥근 빈 데');
          const rad = from(90, W / 2 - gap - 1);
          hollow += shell(Array.from({ length: n }, (_, i): P2 => [L / 2 + rad * Math.cos((2 * Math.PI * i) / n), W / 2 + rad * Math.sin((2 * Math.PI * i) / n)]), gap, t - gap, false);
          holes++;
        } else {
          const cut = r() < 0.5 ? [gap, L - gap] : [gap, from(0.3, 0.45) * L, from(0.55, 0.7) * L, L - gap];
          if (cut.length > 2) note('빈 데가 둘');
          for (let i = 0; i < cut.length; i += 2) {
            hollow += shell(rectOf(cut[i]!, gap, cut[i + 1]!, W - gap), gap, t - gap, false);
            holes++;
          }
        }
        small = hollow * 3 <= whole * 1.01;
        plates.push(size(L, W, t, true));
      } else {
        // 두꺼운 덩이(네모이거나 ㄴ자) 속의 빈 데와 물건, 또는 빈 데 없이 물건만
        const H = Math.round(from(230, 300));
        const kind = any(['네모난 덩이', 'ㄴ자 덩이', 'ㄷ자 덩이'] as const);
        note(kind);
        const bases = {
          '네모난 덩이': rectOf(0, 0, L, W),
          'ㄴ자 덩이': [[0, 0], [L + 200, 0], [L + 200, W * 0.6], [L, W * 0.6], [L, W], [0, W]] as P2[],
          // 우묵한 데는 덩이가 놓인 자리의 바깥(y < 0)에 있다
          'ㄷ자 덩이': [[0, -300], [0.3 * L, -300], [0.3 * L, 0], [0.7 * L, 0], [0.7 * L, -300], [L, -300], [L, W], [0, W]] as P2[],
        };
        const whole = shell(bases[kind], 0, H, true);
        solids++;
        if (kind === 'ㄷ자 덩이') {
          // 두 다리를 잇는 판: 꼭짓점은 모두 덩이 속이고 가운데만 밖이다
          note('우묵한 데를 건넘');
          shell(rectOf(20, -280, L - 20, -40), 100, 118, r() < 0.5);
          plates.push(size(L - 40, 240, 18));
        }
        const empty = r() < 0.7;
        if (empty) {
          small = shell(rectOf(gap, gap, L - gap, W - gap), gap, H - gap, false) * 3 <= whole * 1.01;
          holes++;
        } else note('빈 데 없이 든 물건');
        const n = Math.floor(from(empty ? 0 : 1, 3.99));
        for (let i = 0; i < n; i++) {
          const [l, w, t] = [Math.round(from(300, L - 60)), Math.round(from(140, W - 60)), Math.round(from(12, 26))];
          // 빈 데의 벽이나 바닥에 꼭 닿은 것, 벽을 뚫고 나간 것
          const how = r();
          const z = how < 0.2 && !i && empty ? gap : 50 + 50 * i;
          let x = how > 0.8 ? -from(5, 200) : how > 0.6 && empty ? gap : 20;
          if (how > 0.8) note('벽을 뚫고 나감');
          else if (z === gap || x === gap) note('벽이나 바닥에 닿음');
          if (x === gap && z === gap) x = 20;
          // 빈 데 안이나 벽을 뚫은 것은 뒤집혔어도 물건이다. 덩이 속에 통째로 든 뒤집힌 것은 빈 데의 벽과 가를 수 없어 만들지 않는다
          const upright = !empty && how <= 0.8 ? true : r() < 0.5;
          if (!upright) note('뒤집힌 물건');
          shell(rectOf(x, 20.5, x + l, 20.5 + w), z, z + t, upright);
          const core = r() < 0.3 && upright;
          if (core) {
            note('물건 속의 빈 데');
            shell(rectOf(x + 1, 21.5, x + l - 1, 19.5 + w), z + 1, z + t - 1, false);
            holes++;
          }
          plates.push(size(l, w, t, core));
        }
      }
      // 통째로 뒤집혔는데 빈 데가 작으면(1/3 안쪽), 안에서 보려고 뒤집은 방에 떠 있는 물건과 가를 수 없다(물건으로 센다)
      if (inverted && small) {
        dropped++;
        continue;
      }
      if (inverted) note('통째로 뒤집힘');
      compared++;
      // 같은 크기가 겹치면 줄이 합쳐지지 않게 하나씩 센다
      const l = make(model([['가', all(...parts)]]), k % 2 ? mfcOf : vffOf);
      const got = l.rows.flatMap((x) => Array.from({ length: x.count }, () => `1 ${x.size.map(f1).join('×')}${x.cavity ? ' 빈' : ''}`)).sort();
      const other = Object.fromEntries(l.other.map((o) => [o.why, o.count]));
      expect([k, got, other.void ?? 0, l.other.reduce((n, o) => n + (o.why === 'void' ? 0 : o.count), 0)]).toEqual([k, plates.sort(), holes, solids]);
    }
    // 바꾼 셈이 갈라지는 꼴이 모두 들었다
    expect({ 견줌: compared, 뺌: dropped, ...seen }).toEqual({
      견줌: 48, 뺌: 0,
      '네모난 덩이': 10, 'ㄴ자 덩이': 9, 'ㄷ자 덩이': 7, '속이 빈 판': 22, '둥근 빈 데': 2, '빈 데가 둘': 7,
      '틈 0.1': 15, '틈 0.4': 11, '틈 4': 8, '틈 15': 14, '면을 섞어 뒤집음': 72, '통째로 뒤집힘': 8,
      '빈 데 없이 든 물건': 7, '뒤집힌 물건': 20, '물건 속의 빈 데': 11, '벽이나 바닥에 닿음': 19, '벽을 뚫고 나감': 6, '우묵한 데를 건넘': 7,
    });
  });
});
