/**
 * 563차: 판 부품 목록과 한 장의 DXF(src/convert/plates.ts · platesjob.ts · dxf.ts). 합성한 가구를 손셈과 견주고, DXF는 따로 쓴 읽개(tests/dxfread)로 다시 읽는다.
 * (ㄱ) 장 하나: 옆판·선반·뒤판·문·홈 난 판·둥근 모서리·안에 든 그룹 — 이름·수·치수·재질·태그·구멍·홈 깊이·윤곽 넓이
 * (ㄴ) 같은 부품: 돌린 것·뒤집은 것·거울로 놓은 것·배율 준 것·재질이 다른 것·조금 다른 것, 소수 셋째 자리로 반올림한 좌표
 * (ㄷ) 판이 아닌 것과 그 까닭, 그룹에 넣지 않은 면, 숨긴 것
 * (ㄹ) DXF: 겹치지 않는 자리, 도면층, 한글·일본어·제어 글자 이름, 인치
 * (ㅁ) 다각형으로 남은 원·호
 */
import { describe, expect, it } from 'vitest';
import { createDoc, type SkpDoc } from '../../src/app/doc';
import { exportScope } from '../../src/app/exportparts';
import type { OutlineInfo, PlateList, PlateRow } from '../../src/app/protocol';
import { dxfString } from '../../src/convert/dxf';
import { sceneToOutline } from '../../src/convert/outlinejob';
import { sceneToPlates } from '../../src/convert/platesjob';
import { skpToScene } from '../../src/index';
import { readDxf, type DxfFile } from '../dxfread';
import { mfcOf, vffOf, type EdgeProps, type Ents, type FaceSpec, type Model, type V } from '../twowriters';

type P2 = [number, number];
interface Path {
  p: P2[];
  /** 그 점에서 다음 점으로 가는 변이 든 호의 번호 */
  arc: (number | undefined)[];
}
let arcs = 0;
const poly = (...p: P2[]): Path => ({ p, arc: p.map(() => undefined) });
const rect = (x0: number, y0: number, x1: number, y1: number): Path => poly([x0, y0], [x1, y0], [x1, y1], [x0, y1]);
/** 원(n토막). plain: 곡선 번호 없이 다각형으로만 */
const circle = (c: P2, r: number, n = 24, plain = false): Path => {
  const id = arcs++;
  return { p: Array.from({ length: n }, (_, k): P2 => [c[0] + r * Math.cos((2 * Math.PI * k) / n), c[1] + r * Math.sin((2 * Math.PI * k) / n)]), arc: Array.from({ length: n }, () => (plain ? undefined : id)) };
};
/** 모서리 넷을 반지름 r로 둥글린 네모(호마다 n토막) */
const rounded = (w: number, d: number, r: number, n = 6, plain = false): Path => {
  const out: Path = { p: [], arc: [] };
  ([[w - r, r, -90], [w - r, d - r, 0], [r, d - r, 90], [r, r, 180]] as const).forEach(([x, y, a0]) => {
    const id = arcs++;
    for (let k = 0; k <= n; k++) {
      const t = ((a0 + (90 * k) / n) * Math.PI) / 180;
      out.p.push([x + r * Math.cos(t), y + r * Math.sin(t)]);
      out.arc.push(k < n && !plain ? id : undefined);
    }
  });
  return out;
};
interface Dig {
  loop: Path;
  depth: number;
  low?: boolean;
}
interface Opt {
  digits?: number;
  holes?: Path[];
  digs?: Dig[];
  /** 면마다의 재질: 윗면·아랫면·옆면 */
  mat?: [number, number, number];
  /** 좌표를 두께 방향으로 옮김(모형 축에 눕히지 않은 판): x, y, z → */
  turn?: (p: V) => V;
}
/** 판: 바깥 윤곽(반시계) × 두께 h(mm)에 관통 구멍과 파낸 자리. 점은 자리로 하나로 한다 */
function panel(outer: Path, h: number, o: Opt = {}): Ents {
  const inch = (v: number): number => (o.digits === undefined ? v / 25.4 : +(v / 25.4).toFixed(o.digits));
  const pts: V[] = [];
  const ids = new Map<string, number>();
  const at = (x: number, y: number, z: number): number => {
    const p = (o.turn ?? ((q: V): V => q))([x, y, z]).map(inch) as V;
    const k = p.map((v) => v.toFixed(6)).join();
    let i = ids.get(k);
    if (i === undefined) ids.set(k, (i = pts.push(p) - 1));
    return i;
  };
  const faces: FaceSpec[] = [];
  const props = new Map<string, EdgeProps>();
  const key = (a: number, b: number): string => `${Math.min(a, b)},${Math.max(a, b)}`;
  const curves = new Map<string, number>();
  const [mt, mb, ms] = o.mat ?? [];
  const wall = (l: Path, z0: number, z1: number, out: boolean): void => {
    l.p.forEach((p, i) => {
      const q = l.p[(i + 1) % l.p.length]!;
      const f = [at(...p, z0), at(...q, z0), at(...q, z1), at(...p, z1)];
      faces.push({ loops: [out ? f : f.reverse()], ...(ms === undefined ? {} : { mat: ms }) });
      const c = l.arc[i];
      if (c !== undefined)
        for (const z of [z0, z1]) {
          let id = curves.get(`${c}/${z}`);
          if (id === undefined) curves.set(`${c}/${z}`, (id = curves.size));
          props.set(key(at(...p, z), at(...q, z)), { arc: id });
        }
      if (c !== undefined || l.arc[(i + l.p.length - 1) % l.p.length] !== undefined) props.set(key(at(...p, z0), at(...p, z1)), { soft: true, smooth: true });
    });
  };
  const loop = (l: Path, z: number, up: boolean): number[] => (up ? l.p : [...l.p].reverse()).map((p) => at(...p, z));
  wall(outer, 0, h, true);
  for (const l of o.holes ?? []) wall(l, 0, h, false);
  for (const d of o.digs ?? []) wall(d.loop, d.low ? 0 : h - d.depth, d.low ? d.depth : h, false);
  for (const up of [true, false]) {
    const z = up ? h : 0;
    const mine = (o.digs ?? []).filter((d) => !d.low === up);
    const m = up ? mt : mb;
    const paint = m === undefined ? {} : { mat: m };
    faces.push({ loops: [loop(outer, z, up), ...[...(o.holes ?? []), ...mine.map((d) => d.loop)].map((l) => loop(l, z, !up))], ...paint });
    for (const d of mine) faces.push({ loops: [loop(d.loop, up ? h - d.depth : d.depth, up)], ...paint });
  }
  return {
    pts,
    faces,
    edge: (a, b) => props.get(key(a, b)) ?? {},
    ...(curves.size ? { arcs: [...curves].map(() => ({ center: [0, 0, 0] as V, normal: [0, 0, 1] as V, xaxis: [1, 0, 0] as V, start: 0, end: 1 })) } : {}),
  };
}
const I = [1, 0, 0, 0, 1, 0, 0, 0, 1];
const MIRROR = [-1, 0, 0, 0, 1, 0, 0, 0, 1];
/** 눕힌 것을 세움: x → y, y → z, z → x */
const STAND = [0, 1, 0, 0, 0, 1, 1, 0, 0];
const spin = (deg: number): number[] => {
  const [c, s] = [Math.cos((deg * Math.PI) / 180), Math.sin((deg * Math.PI) / 180)];
  return [c, s, 0, -s, c, 0, 0, 0, 1];
};
const T = (m: number[], x = 0, y = 0, z = 0): number[] => [...m, x / 25.4, y / 25.4, z / 25.4, 1];
type Inst = NonNullable<Ents['insts']>[number];
type Def = NonNullable<Model['defs']>[number];
const comp = (name: string, ents: Ents): Def => ({ name, kind: 'component', ents });
const put = (def: number, m: number[] = T(I), o: Partial<Inst> = {}): Inst => ({ kind: 'component', def, m, ...o });
const model = (defs: Def[], insts: Inst[], o: Partial<Model> = {}, unit = 2): Model => ({ defs, root: { insts }, options: [['UnitsOptions', [['LengthUnit', { i32: unit }]]]], ...o });

const docOf = (m: Model, of: (m: Model) => Uint8Array = vffOf): SkpDoc => {
  const b = of(m);
  return createDoc('m.skp', b.length, { scene: skpToScene(b, { name: 'm.skp', outline: true, extras: true, smooth: true }), ms: 1 });
};
interface Made {
  list: PlateList;
  dxf: DxfFile | null;
  text: string;
}
function make(d: SkpDoc, o: { guess?: boolean; picked?: boolean } = {}): Made {
  const scope = { ...exportScope(d, { sel: o.picked ? d.selection : null, pictures: false, edges: false }), plates: { label: '{0}개 · 두께 {1}', guess: o.guess ?? false } };
  const r = sceneToPlates(d.scene, 'm.skp', scope);
  if (typeof r.plates !== 'object') throw new Error('목록이 없음');
  const text = new TextDecoder().decode(r.data);
  expect(!!text).toBe(r.plates.rows.length > 0);
  const dxf = text ? readDxf(text) : null;
  if (dxf) {
    expect(dxf.gap).toBeLessThan(1e-9);
    expect(dxf.handles.length).toBe(new Set(dxf.handles).size);
    // 부품마다 글 둘
    expect(dxf.texts).toHaveLength(2 * r.plates.rows.length);
  }
  return { list: r.plates, dxf, text };
}
const made = (m: Model, o?: { guess?: boolean }): Made => make(docOf(m), o);
/** 이름 · 수 · 길이×폭×두께 */
const brief = (l: PlateList): string[] => l.rows.map((r) => `${r.names.join('+')} ${r.count} ${r.size.map((v) => +v.toFixed(1)).join('×')}`);
const whys = (l: PlateList): Record<string, number> => Object.fromEntries(l.other.map((o) => [o.why, o.nodes.length]));
const row = (l: PlateList, name: string): PlateRow => l.rows.find((r) => r.names.includes(name))!;
const areas = (d: DxfFile, layer: string): number[] => d.rings.filter((r) => r.layer === layer).map((r) => r.area).sort((a, b) => a - b);

const HINGE: Dig[] = [{ loop: circle([22, 100], 17.5), depth: 13 }, { loop: circle([22, 600], 17.5), depth: 13 }];
/** 장 하나: 옆판 둘(홈), 선반 셋, 뒤판, 문 한 쌍(경첩 자리 — 거울), 상판(둥근 모서리), 서랍(안에 든 그룹), 다리(막대), 손잡이(휨), 쐐기 */
function cabinet(digits?: number): Model {
  const o = digits === undefined ? {} : { digits };
  const wedge: Ents = {
    pts: ([[0, 0, 0], [300, 0, 0], [300, 200, 0], [0, 200, 0], [0, 0, 30], [300, 0, 10], [300, 200, 10], [0, 200, 30]] as V[]).map((p) => p.map((v) => v / 25.4) as V),
    faces: [[3, 2, 1, 0], [4, 5, 6, 7], [0, 1, 5, 4], [1, 2, 6, 5], [2, 3, 7, 6], [3, 0, 4, 7]].map((l) => ({ loops: [l] })),
  };
  const defs: Def[] = [
    comp('옆판', panel(rect(0, 0, 560, 720), 18, { ...o, digs: [{ loop: rect(540, 0, 543, 720), depth: 8 }].map((d) => ({ ...d, loop: rect(540, 10, 543, 710) })), holes: [circle([37, 300], 2.5), circle([37, 332], 2.5)] })),
    comp('선반', panel(rect(0, 0, 764, 520), 18, o)),
    comp('뒤판', panel(rect(0, 0, 780, 710), 3, o)),
    comp('문', panel(rect(0, 0, 397, 720), 18, { ...o, digs: HINGE })),
    comp('상판', panel(rounded(800, 600, 50), 30, o)),
    comp('서랍 앞', panel(rect(0, 0, 700, 150), 18, o)),
    comp('서랍 밑', panel(rect(0, 0, 680, 450), 9, o)),
    { name: '서랍', kind: 'group', ents: { insts: [put(5, T(STAND, 0, 0, 0)), put(6, T(I, 0, 20, 10))] } },
    comp('다리', panel(rect(0, 0, 40, 40), 100, o)),
    comp('손잡이', panel(circle([0, 0], 8), 140, o)),
    comp('쐐기', wedge),
  ];
  return model(
    defs,
    [
      put(0, T(STAND, 0, 0, 0), { layer: 1, mat: 0 }),
      put(0, T(STAND, 782, 0, 0), { layer: 1, mat: 0 }),
      put(1, T(I, 18, 0, 100), { mat: 0 }),
      put(1, T(spin(180), 782, 520, 300), { mat: 0 }),
      put(1, T(I, 18, 0, 500), { mat: 0 }),
      put(2, T(I, 10, 0, 0), { mat: 1 }),
      put(3, T(I, 0, 0, -100), { mat: 1, name: '왼문' }),
      put(3, T(MIRROR, 800, 0, -100), { mat: 1, name: '오른문' }),
      put(4, T(I, 0, 0, 720)),
      { kind: 'group', def: 7, m: T(I, 0, 0, 1000) },
      { kind: 'group', def: 7, m: T(spin(30), 0, 900, 1000) },
      ...[0, 1, 2, 3].map((k) => put(8, T(I, 700 * (k & 1), 500 * (k >> 1), -200))),
      put(9, T(I, 0, -100, 0)),
      put(10, T(I, 0, -500, 0)),
    ],
    { materials: [{ name: '오크', rgb: [180, 140, 90] }, { name: '흰색', rgb: [250, 250, 250] }], layers: [{ name: 'Layer0' }, { name: '측판' }] },
  );
}

describe('563차: 판 부품 목록 — 장 하나', () => {
  for (const [name, of, digits] of [['2021 이후 꼴', vffOf, undefined], ['2020 이하 꼴', mfcOf, undefined], ['인치 소수 셋째 자리로 반올림', vffOf, 3]] as const)
    it(name, () => {
      const { list, dxf } = make(docOf(cabinet(digits), of));
      const near = digits === undefined ? 1 : 0;
      const want: [string, number, number, number, number][] = [
        ['상판', 1, 800, 600, 30],
        ['서랍 앞', 2, 700, 150, 18],
        ['선반', 3, 764, 520, 18],
        ['옆판', 2, 720, 560, 18],
        ['왼문', 1, 720, 397, 18],
        ['오른문', 1, 720, 397, 18],
        ['서랍 밑', 2, 680, 450, 9],
        ['뒤판', 1, 780, 710, 3],
      ];
      expect(list.rows).toHaveLength(want.length);
      for (const [n, count, ...size] of want) {
        const r = row(list, n);
        expect([n, r.count, r.nodes.length]).toEqual([n, count, count]);
        size.forEach((v, k) => expect(r.size[k]).toBeCloseTo(v, near));
      }
      // 두꺼운 판부터
      expect(list.rows.map((r) => Math.round(r.size[2]))).toEqual([30, 18, 18, 18, 18, 18, 9, 3]);
      expect(whys(list)).toEqual({ block: 4, sloped: 1, curved: 1 });
      expect(list.loose).toBe(0);
      expect([row(list, '옆판').holes, row(list, '옆판').depths]).toEqual([2, [8]]);
      expect([row(list, '왼문').holes, row(list, '왼문').depths]).toEqual([0, [13]]);
      expect([row(list, '옆판').mats, row(list, '옆판').tags, row(list, '뒤판').mats, row(list, '상판').mats]).toEqual([['오크'], ['측판'], ['흰색'], []]);
      // 도면층마다의 윤곽
      const d = dxf!;
      expect(d.layers).toEqual(expect.arrayContaining(['OUTLINE', 'HOLES', 'TEXT']));
      expect(areas(d, 'OUTLINE')).toHaveLength(8);
      const [w, h] = [800 * 600 - (4 - Math.PI) * 2500, 780 * 710];
      expect(areas(d, 'OUTLINE').at(-2)! / w).toBeCloseTo(1, 3);
      expect(areas(d, 'OUTLINE').at(-1)! / h).toBeCloseTo(1, 3);
      expect(d.circles.filter((c) => c.layer === 'HOLES').map((c) => c.r)).toEqual([expect.closeTo(2.5, 1), expect.closeTo(2.5, 1)]);
      expect(d.rings.filter((r) => /^(POCKET|BACK)_/.test(r.layer)).map((r) => `${r.layer.split('_')[0]} ${r.types}`).sort()).toEqual(['POCKET CIRCLE', 'POCKET CIRCLE', 'POCKET CIRCLE', 'POCKET CIRCLE', 'POCKET LWPOLYLINE']);
    });
  it('홈 도면층 이름은 깊이다', () => {
    expect(made(cabinet()).dxf!.layers.filter((l) => /_/.test(l)).sort()).toEqual(['POCKET_13', 'POCKET_8']);
  });
});

describe('563차: 같은 부품', () => {
  const holes = (): Path[] => [circle([50, 40], 10), circle([400, 60], 10)];
  /** 서로 대칭이 아닌 판 */
  const lop = (o: Opt = {}): Ents => panel(poly([0, 0], [500, 0], [500, 200], [300, 200], [300, 300], [0, 300]), 18, o);
  const both = (a: Ents, b: Ents, m = T(I, 900), other: Partial<Inst> = {}): string[] => brief(made(model([comp('가', a), comp('나', b)], [put(0), put(1, m, other)], { materials: [{ name: '오크', rgb: [9, 9, 9] }, { name: '흰색', rgb: [250, 250, 250] }] })).list);
  const one = ['가+나 2 500×300×18'];
  it('돌린 것·눕히고 세운 것은 같다', () => {
    for (const m of [T(spin(90), 900), T(spin(37), 900), T(STAND, 900), T(spin(180), 1500, 700, 50)]) expect(both(lop({ holes: holes() }), lop({ holes: holes() }), m)).toEqual(one);
  });
  it('관통 구멍뿐이면 거울로 놓은 것도 같다(뒤집으면 그 모양이다)', () => {
    expect(both(lop({ holes: holes() }), lop({ holes: holes() }), T(MIRROR, 1500))).toEqual(one);
  });
  it('막힌 구멍이 있으면 거울은 다르고, 뒤집어 놓은 것은 같다', () => {
    const dig = (): Ents => lop({ digs: [{ loop: circle([50, 40], 10), depth: 12 }] });
    expect(both(dig(), dig(), T(MIRROR, 1500))).toHaveLength(2);
    // 서로 거울인 줄을 가리킨다. 거울도 아닌 것은 가리키지 않는다
    const far = (): Ents => lop({ digs: [{ loop: circle([60, 40], 10), depth: 12 }] });
    const l = made(model([comp('가', dig()), comp('나', far())], [put(1), put(0, T(I, 0, 900)), put(0, T(MIRROR, 1500))])).list;
    expect(l.rows.map((r) => [r.names[0], r.twin])).toEqual([['나', undefined], ['가', 2], ['가', 1]]);
    // x축으로 180도: 막힌 구멍이 아래를 본다
    expect(both(dig(), dig(), T([1, 0, 0, 0, -1, 0, 0, 0, -1], 900, 400, 18))).toEqual(one);
    // 경첩 자리가 위아래로 같은 거리면 왼문을 돌린 것이 오른문이다
    const door = (): Ents => panel(rect(0, 0, 397, 720), 18, { digs: [100, 620].map((y) => ({ loop: circle([22, y], 17.5), depth: 13 })) });
    expect(both(door(), door(), T(MIRROR, 1500))).toEqual(['가+나 2 720×397×18']);
    // 가운데 줄에 난 막힌 구멍뿐인 네모판은 거울도 제 모양 그대로다
    const even = (): Ents => panel(rect(0, 0, 500, 300), 18, { digs: [{ loop: circle([250, 60], 10), depth: 12 }] });
    expect(both(even(), even(), T(MIRROR, 1500))).toEqual(one);
  });
  it('위와 아래에 난 막힌 구멍의 자리가 다르면 다르다', () => {
    const dig = (low: boolean): Ents => panel(rect(0, 0, 500, 300), 18, { digs: [{ loop: circle([50, 40], 10), depth: 5 }, { loop: circle([low ? 450 : 50, 260], 10), depth: 5, low: true }] });
    expect(both(dig(true), dig(true))).toEqual(one);
    expect(both(dig(true), dig(false))).toHaveLength(2);
  });
  it('재질이 다르면 다르고, 앞뒤 재질이 다른 판은 거울을 가른다', () => {
    expect(both(lop(), lop(), T(I, 900), { mat: 0 })).toHaveLength(2);
    const two = (): Ents => lop({ mat: [0, 1, 1] });
    expect(both(two(), two(), T(spin(90), 900))).toEqual(one);
    expect(both(two(), two(), T([1, 0, 0, 0, -1, 0, 0, 0, -1], 900, 400, 18))).toEqual(one);
    expect(both(two(), two(), T(MIRROR, 1500))).toHaveLength(2);
    // 옆면 하나(엣지)만 다른 재질: 어느 변인지까지 본다
    const edge = (k: number): Ents => {
      const e = panel(rect(0, 0, 500, 300), 18, { mat: [0, 0, 0] });
      e.faces![k]!.mat = 1;
      return e;
    };
    expect(both(edge(0), edge(2), T(spin(180), 900))).toEqual(one);
    expect(both(edge(0), edge(1))).toHaveLength(2);
  });
  it('배율 준 것은 놓인 크기로 본다', () => {
    // 길이만 두 배로 늘린 것은 1000 × 300으로 그린 것과 같다
    const l = made(model([comp('가', panel(rect(0, 0, 500, 300), 18)), comp('나', panel(rect(0, 0, 1000, 300), 18))], [put(0, T([2, 0, 0, 0, 1, 0, 0, 0, 1])), put(1, T(I, 0, 500)), put(0, T(I, 0, 900))])).list;
    expect(brief(l)).toEqual(['가+나 2 1000×300×18', '가 1 500×300×18']);
  });
  it('0.5 mm 다른 것·구멍 자리가 1 mm 다른 것·구멍 크기가 다른 것은 다르다', () => {
    const at = (x: number, r: number, w = 500): Ents => panel(rect(0, 0, w, 300), 18, { holes: [circle([x, 40], r)] });
    expect(both(at(50, 10), at(50, 10, 500.5))).toHaveLength(2);
    expect(both(at(50, 10), at(51, 10))).toHaveLength(2);
    expect(both(at(50, 10), at(50, 10.5))).toHaveLength(2);
    expect(both(at(50, 10), at(50, 10))).toEqual(one);
  });
  it('구멍 자리만 다른 판이 많아도 저마다 한 줄이고, 뒤집거나 돌린 짝을 찾는다', () => {
    // 크기·구멍 수·부피가 모두 같아 자리로만 갈린다. 절반은 뒤집고 절반은 돌려 한 번씩 더 놓는다
    const defs = Array.from({ length: 24 }, (_, i) => comp(`판${i}`, panel(rect(0, 0, 700, 500), 18, { holes: [circle([60 + 1.3 * i, 60], 2.5, 12), circle([400, 300 + 0.7 * i], 2.5, 12)], digs: [{ loop: rect(200, 400, 500, 400.4), depth: 6 }] })));
    const turn = [T([1, 0, 0, 0, -1, 0, 0, 0, -1], 800), T([0, 1, 0, -1, 0, 0, 0, 0, 1], 1600)];
    const l = made(model(defs, defs.flatMap((_, i) => [put(i, T(I, 0, 0, 40 * i)), put(i, [...turn[i % 2]!.slice(0, 11), (40 * i) / 25.4, 1])]))).list;
    expect(l.rows.map((r) => [r.count, r.names.length, r.twin])).toEqual(defs.map(() => [2, 1, undefined]));
  });
  it('반올림한 좌표를 여러 각으로 놓아도 갈리지 않는다', () => {
    // 비스듬한 변·둥근 모서리·원·홈이 든 판을 그린 각을 바꿔 가며 셋째 자리로 반올림한다(배치 행렬이 아니라 좌표에)
    const shape = (deg: number): Ents => {
      const [c, s] = [Math.cos((deg * Math.PI) / 180), Math.sin((deg * Math.PI) / 180)];
      return panel(poly([0, 0], [620, 0], [650, 30], [650, 380], [0, 400]), 18, { digits: 3, holes: [circle([80, 90], 17.5)], digs: [{ loop: rect(200, 100, 500, 106), depth: 8 }], turn: ([x, y, z]) => [x * c - y * s, x * s + y * c, z] });
    };
    const list = [0, 7, 33, 45, 90, 101, 180, 233, 301].map(shape);
    const l = made(model(list.map((e, i) => comp(`판${i}`, e)), list.map((_, i) => put(i, T(I, 0, 0, 100 * i))))).list;
    expect(l.rows.map((r) => r.count)).toEqual([9]);
    expect(l.rows[0]!.size.map((v) => Math.round(v))).toEqual([650, 400, 18]);
  });
  it('원점에서 멀리 놓인 것(90 m · 700 m)도 같은 부품이고 치수가 그대로다', () => {
    const e = (): Ents => lop({ holes: holes(), digs: [{ loop: circle([150, 250], 7.5), depth: 12 }] });
    const l = made(model([comp('가', e())], [put(0), put(0, T(spin(23), 90_000, -90_000)), put(0, T(spin(200), 700_000, 300_000, 5000))])).list;
    expect(l.rows.map((r) => [r.count, ...r.size.map((v) => +v.toFixed(1)), r.depths.join()])).toEqual([[3, 500, 300, 18, '12']]);
  });
  it('뒤집힌 면이 섞여도, 겉면을 선으로 나눠도 같은 판이다', () => {
    const plain = lop();
    const flipped = lop();
    flipped.faces = flipped.faces!.map((f, i) => (i % 2 ? { ...f, loops: f.loops.map((l) => [...l].reverse()) } : f));
    // 윗면을 둘로(점 6·7·8·9·10·11 가운데 위쪽 고리를 자른다)
    const split = lop();
    const top = split.faces!.findIndex((f) => f.loops[0]!.every((v) => split.pts![v]![2] > 0.5));
    const t = split.faces![top]!.loops[0]!;
    split.faces!.splice(top, 1, { loops: [t.slice(0, 4)] }, { loops: [[t[0]!, ...t.slice(3)]] });
    const l = made(model([comp('가', plain), comp('나', flipped), comp('다', split)], [put(0), put(1, T(I, 900)), put(2, T(I, 1800))])).list;
    expect(brief(l)).toEqual(['가+나+다 3 500×300×18']);
  });
  it('둥근 판과 정사각형 판', () => {
    const l = made(model([comp('원판', panel(circle([0, 0], 300, 48), 18)), comp('네모', panel(rect(0, 0, 400, 400), 18, { holes: [circle([60, 60], 10)] }))], [put(0), put(0, T(spin(11), 900)), put(1, T(I, 0, 900)), put(1, T(spin(90), 900, 900)), put(1, T(MIRROR, 2500, 900))])).list;
    expect(brief(l)).toEqual(['원판 2 600×600×18', '네모 3 400×400×18']);
  });
});

describe('563차: 홈과 구멍', () => {
  const layers = (e: Ents): string[] => made(model([comp('가', e)], [put(0)])).dxf!.rings.map((r) => `${r.layer} ${Math.round(r.area)}`).sort();
  it('양쪽에 판 홈: 많이 판 쪽이 위(POCKET)이고 반대쪽은 BACK', () => {
    const e = panel(rect(0, 0, 500, 300), 18, { digs: [{ loop: rect(100, 50, 110, 250), depth: 6 }, { loop: rect(200, 50, 400, 250), depth: 4, low: true }] });
    expect(layers(e)).toEqual(['BACK_6 2000', 'OUTLINE 150000', 'POCKET_4 40000']);
  });
  it('판 끝까지 이어진 홈·홈 안의 섬', () => {
    // 홈이 옆면까지 이어진 판: 단면이 ㄷ자가 되도록 옆에서 그린 판(500 × 300 × 18, 홈 6 × 8)
    const dado = panel(poly([0, 0], [300, 0], [300, 18], [106, 18], [106, 10], [100, 10], [100, 18], [0, 18]), 500, { turn: ([x, y, z]) => [z, x, y] });
    expect(layers(dado)).toEqual(['OUTLINE 150000', 'POCKET_8 3000']);
    const e = panel(rect(0, 0, 500, 300), 18, { digs: [{ loop: rect(100, 50, 400, 250), depth: 6 }] });
    // 바닥(깊이 6) 안에 섬 하나를 남긴다
    const at = rect(200, 100, 250, 150).p.map(([x, y]) => [18, 12].map((h) => e.pts!.push([x / 25.4, y / 25.4, h / 25.4]) - 1));
    at.forEach((a, i) => {
      const b = at[(i + 1) % at.length]!;
      e.faces!.push({ loops: [[a[1]!, b[1]!, b[0]!, a[0]!]] });
    });
    e.faces!.find((f) => f.loops[0]!.every((v) => Math.abs(e.pts![v]![2] * 25.4 - 12) < 1e-6))!.loops.push(at.map((a) => a[1]!).reverse());
    e.faces!.push({ loops: [at.map((a) => a[0]!)] });
    expect(layers(e)).toEqual(['OUTLINE 150000', 'POCKET_6 2500', 'POCKET_6 60000']);
  });
  it('옆면에 난 구멍은 윤곽에 넣지 않고 있다고만 적는다', () => {
    // 옆면(x = 0)에 네모 구멍 8 × 8, 깊이 30
    const e = panel(rect(0, 0, 500, 300), 18);
    const q = ([[100, 5], [108, 5], [108, 13], [100, 13]] as const).map(([y, z]) => [0, 30].map((x) => e.pts!.push([x / 25.4, y / 25.4, z / 25.4]) - 1));
    const side = e.faces!.find((f) => f.loops[0]!.every((v) => Math.abs(e.pts![v]![0]) < 1e-9))!;
    side.loops.push(q.map((p) => p[0]!));
    q.forEach((p, i) => e.faces!.push({ loops: [[p[0]!, q[(i + 1) % 4]![0]!, q[(i + 1) % 4]![1]!, p[1]!]] }));
    e.faces!.push({ loops: [q.map((p) => p[1]!)] });
    const { list, dxf } = made(model([comp('가', e)], [put(0)]));
    expect([brief(list), list.rows[0]!.side, dxf!.rings.map((r) => r.layer)]).toEqual([['가 1 500×300×18'], true, ['OUTLINE']]);
  });
});

describe('563차: 판이 아닌 것', () => {
  const only = (e: Ents): Record<string, number> => whys(made(model([comp('가', e)], [put(0)])).list);
  it('까닭마다', () => {
    // 뚜껑 없는 판, 두께 없는 면
    const open = panel(rect(0, 0, 500, 300), 18);
    open.faces!.pop();
    expect(only(open)).toEqual({ open: 1 });
    expect(only({ pts: ([[0, 0, 0], [9, 0, 0], [9, 9, 0], [0, 9, 0]] as V[]), faces: [{ loops: [[0, 1, 2, 3]] }] })).toEqual({ open: 1 });
    // ㄱ자 앵글(속이 빈 것과 같다): 100 × 100, 두께 5
    expect(only(panel(poly([0, 0], [100, 0], [100, 5], [5, 5], [5, 100], [0, 100]), 300))).toEqual({ hollow: 1 });
    // 정육면체
    expect(only(panel(rect(0, 0, 90, 90), 90))).toEqual({ block: 1 });
    // 두 덩이
    const [a, b] = [panel(rect(0, 0, 500, 300), 18), panel(rect(600, 0, 900, 300), 18)];
    expect(only({ pts: [...a.pts!, ...b.pts!], faces: [...a.faces!, ...b.faces!.map((f) => ({ ...f, loops: f.loops.map((l) => l.map((v) => v + a.pts!.length)) }))] })).toEqual({ many: 1 });
  });
  it('속을 절반 넘게 파낸 것은 판이 아니고, 얕게 파낸 것은 판이다', () => {
    expect(only(panel(rect(0, 0, 500, 300), 100, { digs: [{ loop: rect(10, 10, 490, 290), depth: 90 }] }))).toEqual({ hollow: 1 });
    expect(only(panel(rect(0, 0, 500, 300), 18, { digs: [{ loop: rect(60, 60, 440, 240), depth: 6 }] }))).toEqual({});
  });
  it('휜 판', () => {
    // 두께 18로 90도 휜 판: 반지름 500, 폭 300
    const n = 12;
    const p = [500, 518].map((r) => Array.from({ length: n + 1 }, (_, k): P2 => [r * Math.cos((k * Math.PI) / 2 / n), r * Math.sin((k * Math.PI) / 2 / n)]));
    const l: Path = { p: [...p[1]!, ...p[0]!.reverse()], arc: [...Array<number>(n).fill(arcs++), undefined, ...Array<number>(n).fill(arcs++), undefined] };
    expect(only(panel(l, 300))).toEqual({ curved: 1 });
  });
  it('같은 두께의 판이 있으면 켠 쫄대도 넣는다', () => {
    const l = made(model([comp('판', panel(rect(0, 0, 500, 300), 18)), comp('쫄대', panel(rect(0, 0, 500, 18), 18)), comp('다리', panel(rect(0, 0, 500, 40), 40))], [put(0), put(1, T(I, 0, 400)), put(2, T(I, 0, 500))])).list;
    expect(brief(l)).toEqual(['판 1 500×300×18', '쫄대 1 500×18×18']);
    expect(whys(l)).toEqual({ block: 1 });
  });
  it('연귀로 켠 옆면은 판이고, 가장 바깥이 윤곽이다', () => {
    // 아랫면 500 × 300, 윗면은 한쪽이 18 짧다(45도)
    const e: Ents = { pts: ([[0, 0, 0], [500, 0, 0], [500, 300, 0], [0, 300, 0], [0, 0, 18], [482, 0, 18], [482, 300, 18], [0, 300, 18]] as V[]).map((q) => q.map((v) => v / 25.4) as V), faces: [[3, 2, 1, 0], [4, 5, 6, 7], [0, 1, 5, 4], [1, 2, 6, 5], [2, 3, 7, 6], [3, 0, 4, 7]].map((l) => ({ loops: [l] })) };
    const { list, dxf } = made(model([comp('가', e)], [put(0)]));
    expect(brief(list)).toEqual(['가 1 500×300×18']);
    expect(list.rows[0]!.slope).toBe(true);
    expect(areas(dxf!, 'OUTLINE')).toEqual([expect.closeTo(150000, 1)]);
  });
  it('그룹에 넣지 않은 면은 수만 센다', () => {
    const m = model([comp('가', panel(rect(0, 0, 500, 300), 18))], [put(0, T(I, 0, 900))]);
    const e = panel(rect(0, 0, 200, 100), 18);
    m.root = { ...m.root, pts: e.pts!, faces: e.faces!, edge: e.edge! };
    const { list } = made(m);
    expect(brief(list)).toEqual(['가 1 500×300×18']);
    expect(list.loose).toBe(6);
  });
  it('숨긴 부품은 넣지 않는다', () => {
    expect(brief(made(model([comp('가', panel(rect(0, 0, 500, 300), 18))], [put(0), put(0, T(I, 900), { hidden: true })])).list)).toEqual(['가 1 500×300×18']);
  });
});

describe('563차: 한 장의 DXF', () => {
  it('부품과 글이 겹치지 않는다', () => {
    const { dxf, list } = made(cabinet());
    const d = dxf!;
    // 바깥 윤곽을 하나씩 다시 저장할 수 없으므로, 글의 왼쪽 위 자리에서 제 부품의 칸을 얻는다
    const cells = list.rows.map((r, i) => {
      const [name, about] = [d.texts[2 * i]!, d.texts[2 * i + 1]!];
      expect(name.text).toBe(`${i + 1}. ${r.names[0]}`);
      expect(about.text).toBe(`${r.count}개 · 두께 ${+r.size[2].toFixed(2)} mm`);
      expect(name.layer).toBe('TEXT');
      return [name.at[0], about.at[1], name.at[0] + r.size[0], name.at[1] + 1.6 * name.h + r.size[1]] as const;
    });
    cells.forEach((a, i) => cells.slice(i + 1).forEach((b) => expect(a[2] <= b[0] + 1e-3 || b[2] <= a[0] + 1e-3 || a[3] <= b[1] + 1e-3 || b[3] <= a[1] + 1e-3).toBe(true)));
    // 도형은 모두 어느 칸 안에 있고 전체 크기 안에 든다
    for (const c of d.circles) expect(cells.some((x) => c.c[0] > x[0] && c.c[0] < x[2] && c.c[1] > x[1] && c.c[1] < x[3])).toBe(true);
    expect(d.box[0]).toBeGreaterThanOrEqual(-1e-6);
    expect(d.box[1]).toBeGreaterThanOrEqual(0);
    expect(d.box[2]).toBeLessThanOrEqual(list.size[0] + 1e-3);
    expect(d.box[3]).toBeCloseTo(list.size[1], 3);
  });
  it('한글·일본어·이모지·제어 글자 이름', () => {
    const name = '옆판 棚板 \u{1F6AA} ^A 50%%d\n끝';
    const { dxf, text } = made(model([comp('가', panel(rect(0, 0, 500, 300), 18))], [put(0, T(I), { name })]));
    expect([...text].every((c) => c.charCodeAt(0) < 127)).toBe(true);
    expect(dxf!.texts[0]!.raw).toContain('\\U+C606\\U+D310 \\U+68DA\\U+677F \\U+D83D\\U+DEAA \\U+005EA 50% %d');
    expect(dxf!.texts[0]!.text).toMatch(/^1\. 옆판 棚板 \u{1F6AA} \^A 50% %d 끝$/u);
    expect(dxfString('가'.repeat(3000)).length).toBeLessThan(2049);
  });
  it('인치 모형은 인치로, 센티미터 모형은 mm로 적는다', () => {
    const m = (unit: number): Model => model([comp('가', panel(rect(0, 0, 508, 304.8), 19.05, { digs: [{ loop: rect(50.8, 50.8, 76.2, 254), depth: 6.35 }] }))], [put(0)], {}, unit);
    const [inch, cm] = [made(m(0)), made(m(3))];
    expect([inch.list.unit, cm.list.unit]).toEqual(['in', 'mm']);
    expect(brief(inch.list)).toEqual(brief(cm.list));
    expect(areas(inch.dxf!, 'OUTLINE')[0]).toBeCloseTo(20 * 12, 6);
    expect(areas(cm.dxf!, 'OUTLINE')[0]).toBeCloseTo(508 * 304.8, 2);
    expect([inch.dxf!.header.get('$INSUNITS'), cm.dxf!.header.get('$INSUNITS')].map((v) => Number(v))).toEqual([1, 4]);
    expect([inch, cm].map((x) => x.dxf!.layers.find((l) => /_/.test(l)))).toEqual(['POCKET_0.25', 'POCKET_6.4']);
    expect(inch.dxf!.texts[1]!.text).toBe('1개 · 두께 0.75 in');
  });
  it('판이 하나도 없으면 파일이 없다', () => {
    const r = made(model([comp('다리', panel(rect(0, 0, 40, 40), 700))], [put(0)]));
    expect([r.dxf, r.list.rows, whys(r.list)]).toEqual([null, [], { block: 1 }]);
  });
});

describe('563차: 다각형으로 남은 원·호', () => {
  const saved = (loop: Path, guess: boolean): Made => made(model([comp('가', panel(rect(0, 0, 500, 300), 18, { holes: [loop] }))], [put(0)]), { guess });
  it('고른 때만, 잘게 나눈 원만 원으로', () => {
    const at: P2 = [200, 150];
    const kinds = (n: number, r: number, guess = true): string => {
      const { list, dxf } = saved(circle(at, r, n, true), guess);
      return `${dxf!.rings.find((x) => x.layer === 'HOLES')!.types} ${list.guessed}`;
    };
    // 고르지 않으면 바꾸지 않고 수만 센다
    expect(kinds(24, 17.5, false)).toBe('LWPOLYLINE 1');
    expect(kinds(24, 17.5)).toBe('CIRCLE 1');
    expect(kinds(48, 100)).toBe('CIRCLE 1');
    // 작은 12각은 원, 큰 12각·육각·팔각은 그대로
    expect(kinds(12, 4)).toBe('CIRCLE 1');
    expect([kinds(12, 100), kinds(6, 4), kinds(8, 4), kinds(6, 100), kinds(8, 100)]).toEqual(Array(5).fill('LWPOLYLINE 0'));
  });
  it('2D 윤곽(DXF) 저장에서도: 고르지 않으면 앞 판과 같은 파일이고 수만 센다', () => {
    const e = panel(rect(0, 0, 500, 300), 18, { holes: [circle([100, 150], 17.5, 24, true), circle([200, 150], 4, 6, true), circle([300, 150], 10)] });
    const d = docOf(model([comp('가', e)], [put(0)]));
    const one = (guess?: boolean): [string, number | undefined] => {
      const r = sceneToOutline(d.scene, 'm.skp', { ...exportScope(d, { sel: null, pictures: false, edges: false }), outline: { from: [0, 0, 1, 0], ...(guess === undefined ? {} : { guess }) } });
      const o = r.outline as OutlineInfo;
      return [readDxf(new TextDecoder().decode(r.data)).rings.map((x) => x.types).sort().join(), o.guessed];
    };
    expect(one()).toEqual(['CIRCLE,LWPOLYLINE,LWPOLYLINE,LWPOLYLINE', 1]);
    expect(one(false)).toEqual(one());
    expect(one(true)).toEqual(['CIRCLE,CIRCLE,LWPOLYLINE,LWPOLYLINE', 1]);
  });
  it('둥근 모서리는 호로, 곧은 변은 그대로', () => {
    const { list, dxf } = made(model([comp('가', panel(rounded(500, 300, 40, 8, true), 18))], [put(0)]), { guess: true });
    expect(list.guessed).toBe(4);
    expect(dxf!.arcs.map((a) => +a.r.toFixed(2))).toEqual([40, 40, 40, 40]);
    expect(areas(dxf!, 'OUTLINE')[0]).toBeCloseTo(500 * 300 - (4 - Math.PI) * 1600, 0);
  });
  it('반올림한 원은 원으로, 변의 길이가 다른 다각형과 타원은 그대로', () => {
    const types = (loop: Path, digits?: number): string => {
      const { list, dxf } = made(model([comp('가', panel(rect(0, 0, 500, 300), 18, { holes: [loop], ...(digits === undefined ? {} : { digits }) }))], [put(0)]), { guess: true });
      return `${dxf!.rings.find((x) => x.layer === 'HOLES')!.types} ${list.guessed}`;
    };
    expect(types(circle([200, 150], 17.5, 24, true), 3)).toBe('CIRCLE 1');
    const oval = circle([200, 150], 50, 24, true);
    oval.p = oval.p.map(([x, y]) => [x, 150 + (y - 150) * 0.8]);
    expect(types(oval)).toBe('LWPOLYLINE 0');
    // 한 원 위에 있지만 변의 길이가 번갈아 다른 24각형
    const uneven = circle([200, 150], 50, 24, true);
    uneven.p = uneven.p.map((_, k): P2 => [200 + 50 * Math.cos(((k + (k & 1) * 0.3) * Math.PI) / 12), 150 + 50 * Math.sin(((k + (k & 1) * 0.3) * Math.PI) / 12)]);
    expect(types(uneven)).toBe('LWPOLYLINE 0');
  });
});
