/**
 * 564차: 판 부품의 옆면 구멍(src/convert/bores.ts · plates.ts) — 합성한 판을 손셈과 견주고, DXF는 따로 쓴 읽개(tests/dxfread)로 다시 읽는다.
 * (ㄱ) 어느 변의 어디에 지름·깊이가 얼마인지: 2021 이후 꼴·2020 이하 꼴·소수 셋째 자리로 반올림한 좌표, 꺾인 판과 비스듬한 변, 관통, 윗면의 구멍에서 끝나는 것, 선으로 나눈 옆면
 * (ㄴ) 같은 부품: 지름·깊이·자리·높이만 다른 판은 갈리고, 원의 토막이 놓인 각이나 돌림·뒤집기로는 갈리지 않는다. 거울로만 맞는 것은 서로를 가리킨다
 * (ㄹ) 한 그룹 안의 떨어진 판과 그룹에 넣지 않은 판: 덩이마다 부품이고, 강조할 삼각형이 그 판의 것이다. 맞닿은 것은 나누지 않는다
 * (ㄷ) 둥근 구멍이 아닌 것은 전처럼 있다고만 적고, 옆면 구멍이 없는 모형의 목록과 DXF는 563차와 같다
 */
import { createHash } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { createDoc } from '../../src/app/doc';
import { exportScope } from '../../src/app/exportparts';
import type { PlateBit, PlateBore, PlateList } from '../../src/app/protocol';
import type { Scene3d } from 'opencad-viewer3d/types';
import { triangleCount } from '../../src/app/faces';
import { sceneToPlates } from '../../src/convert/platesjob';
import { skpToScene } from '../../src/index';
import { readDxf, type DxfFile } from '../dxfread';
import { board, I, join, MIRROR, rect, spin, T, type Hole, type P2 } from '../plateents';
import { mfcOf, vffOf, type Ents, type Model, type V } from '../twowriters';

/** 정의마다 놓은 자리들 */
const model = (defs: [string, Ents, number[][]?][], o: Partial<Model> = {}, unit = 2): Model => ({
  defs: defs.map(([name, ents]) => ({ name, kind: 'component', ents })),
  root: { insts: defs.flatMap(([, , ms], def) => (ms ?? [T(I, 0, 2000 * def)]).map((m) => ({ kind: 'component' as const, def, m }))) },
  options: [['UnitsOptions', [['LengthUnit', { i32: unit }]]]],
  ...o,
});
function make(m: Model, of: (m: Model) => Uint8Array = vffOf): { list: PlateList; dxf: DxfFile; text: string; scene: Scene3d } {
  const b = of(m);
  const d = createDoc('m.skp', b.length, { scene: skpToScene(b, { name: 'm.skp', outline: true, extras: true, smooth: true }), ms: 1 });
  const r = sceneToPlates(d.scene, 'm.skp', { ...exportScope(d, { sel: null, pictures: false, edges: false }), plates: { label: '{0}개 · 두께 {1}', loose: 'Loose', guess: false } });
  if (typeof r.plates !== 'object') throw new Error('목록이 없음');
  const text = new TextDecoder().decode(r.data);
  const dxf = readDxf(text);
  expect(dxf.gap).toBeLessThan(1e-9);
  return { list: r.plates, dxf, text, scene: d.scene };
}
/** 변 · 변의 길이 · 끝에서 · 앞면에서 · 지름 × 깊이(0.1 mm까지) */
const brief = (l: readonly PlateBore[] | undefined): string[] => (l ?? []).map((x) => `${'왼오위아빗'[x.side]}${+x.edge.toFixed(1)} ${+x.at.toFixed(1)} ${+x.z.toFixed(1)} ${+x.d.toFixed(1)}×${+x.depth.toFixed(1)}${x.through ? ' 관통' : ''}`);
const bores = (m: Model, of?: (m: Model) => Uint8Array): [string[], boolean | undefined][] => make(m, of).list.rows.map((r) => [brief(r.bores), r.side]);
const one = (ents: Ents): [string[], boolean | undefined] => bores(model([['가', ents]]))[0]!;

/** 선반: 왼쪽 변(3번 — 위에서 아래로 간다)에 다보 구멍 둘, 오른쪽 변(1번)에 하나, 아래쪽 변(0번)에 하나 */
const SHELF: Hole[] = [
  { edge: 3, at: 50, z: 9, r: 4, depth: 30 },
  { edge: 3, at: 250, z: 9, r: 4, depth: 30 },
  { edge: 1, at: 40, z: 6, r: 2.5, depth: 20 },
  { edge: 0, at: 100, z: 9, r: 4, depth: 12 },
];
const SHELF_SAID = ['왼300 50 9 8×30', '왼300 250 9 8×30', '오300 40 12 5×20', '아500 100 9 8×12'];

describe('564차: 옆면 구멍의 자리와 크기', () => {
  for (const [name, of, digits] of [['2021 이후 꼴', vffOf, undefined], ['2020 이하 꼴', mfcOf, undefined], ['인치 소수 셋째 자리로 반올림', vffOf, 3]] as const)
    it(name, () => {
      const { list, dxf } = make(model([['선반', board(rect(500, 300), 18, SHELF, digits === undefined ? {} : { digits })]]), of);
      expect([list.rows.length, brief(list.rows[0]!.bores), list.rows[0]!.side, list.rows[0]!.holes]).toEqual([1, SHELF_SAID, undefined, 0]);
      // DXF: 자르는 선은 그대로고, 옆면 구멍은 앞면에서 가운데까지를 붙인 도면층에 위에서 본 네모로
      const at = (layer: string): number[][] => dxf.rings.filter((r) => r.layer === layer).map(({ pts }) => [Math.min, Math.max].flatMap((f) => [0, 1].map((k) => Math.round(pts!.map((p) => p[k as 0]).reduce((x, y) => f(x, y)) * 10) / 10))).sort((a, b) => a[0]! - b[0]! || a[1]! - b[1]!);
      const [x0, y0] = at('OUTLINE')[0]!;
      const local = (l: string): number[][] => at(l).map((b) => b.map((v, k) => Math.round(v - (k % 2 ? y0! : x0!))));
      expect([...new Set(dxf.rings.map((r) => r.layer))].sort()).toEqual(['OUTLINE', 'SIDE_12', 'SIDE_9']);
      expect([local('OUTLINE'), local('SIDE_9'), local('SIDE_12').map((b) => b[2]! - b[0]!)]).toEqual([[[0, 0, 500, 300]], [[0, 46, 30, 54], [0, 246, 30, 254], [96, 0, 104, 12]], [20]]);
      expect(dxf.layers.filter((l) => l.startsWith('SIDE'))).toEqual(['SIDE_9', 'SIDE_12']);
    });

  it('인치 문서도 값은 mm로 주고 도면층 이름은 파일 단위로 붙인다', () => {
    const { list, dxf } = make(model([['선반', board(rect(500, 300), 18, SHELF)]], {}, 0));
    expect([brief(list.rows[0]!.bores), list.unit]).toEqual([SHELF_SAID, list.unit]);
    expect(dxf.layers.filter((l) => l.startsWith('SIDE'))).toEqual(list.unit === 'in' ? ['SIDE_0.354', 'SIDE_0.472'] : ['SIDE_9', 'SIDE_12']);
  });

  it('꺾인 판은 변의 길이로, 비스듬한 변은 왼쪽 끝에서 적는다', () => {
    // ㄴ자: 오른쪽을 보는 변이 둘, 그리고 왼쪽 위를 비스듬히 자른 변
    const outer: P2[] = [[0, 0], [600, 0], [600, 200], [300, 200], [300, 400], [100, 400], [0, 300]];
    const holes: Hole[] = [
      { edge: 1, at: 60, z: 9, r: 4, depth: 25 },
      { edge: 3, at: 70, z: 9, r: 4, depth: 25 },
      { edge: 5, at: 30, z: 9, r: 4, depth: 25 },
    ];
    expect(one(board(outer, 18, holes))).toEqual([['오200 60 9 8×25', '오200 70 9 8×25', '빗141.4 111.4 9 8×25'], undefined]);
  });

  it('맞은편 옆면까지 뚫린 것은 한 번만 적고, 두 입구가 같은 자리면 돌려도 같은 부품이다', () => {
    const bar = board(rect(120, 60), 18, [{ edge: 3, at: 20, z: 9, r: 4, depth: 120, end: 'through' }]);
    const { list, dxf } = make(model([['가', bar, [T(I), T(spin(180), 900, 900), T(spin(37), 2000, 900)]]]));
    expect([list.rows.length, list.rows[0]!.count, brief(list.rows[0]!.bores)]).toEqual([1, 3, [expect.stringMatching(/^[왼오]60 (20|40) 9 8×120 관통$/)]]);
    expect(dxf.rings.filter((r) => r.layer === 'SIDE_9').map((r) => Math.round(r.area))).toEqual([960]);
  });

  it('공간에서 비스듬히 놓은 판도 같은 답이고 한 줄로 묶인다', () => {
    // 쿼터니언 → 돌림(열마다 축 하나)
    const turn = (w: number, x: number, y: number, z: number): number[] => {
      const l = Math.hypot(w, x, y, z);
      [w, x, y, z] = [w / l, x / l, y / l, z / l];
      return [1 - 2 * (y * y + z * z), 2 * (x * y + z * w), 2 * (x * z - y * w), 2 * (x * y - z * w), 1 - 2 * (x * x + z * z), 2 * (y * z + x * w), 2 * (x * z + y * w), 2 * (y * z - x * w), 1 - 2 * (x * x + y * y)];
    };
    const at = [T(I), ...Array.from({ length: 23 }, (_, k) => T(turn(1 + (k % 4), (k % 7) - 3, (k % 5) - 2.5, (k % 3) - 0.7), 900 * (k + 1)))];
    for (const n of [12, 24]) {
      const { list } = make(model([['가', board(rect(500, 300), 18, SHELF.map((x) => ({ ...x, n }))), at]]));
      expect([list.rows.length, list.rows[0]!.count, brief(list.rows[0]!.bores).length, list.rows[0]!.side]).toEqual([1, 24, 4, undefined]);
    }
  });

  it('윗면의 구멍에서 끝나는 것은 거기까지가 깊이다', () => {
    // 연결 철물: 옆에서 난 구멍이 윗면에서 13 mm 파낸 자리의 벽에서 끝난다
    const ents = board(rect(500, 300), 18, [{ edge: 3, at: 100, z: 9, r: 4, depth: 24, end: 'through' }], { pocket: { box: [24, 190, 39, 210], depth: 13 } });
    const { list, dxf } = make(model([['가', ents]]));
    expect([brief(list.rows[0]!.bores), list.rows[0]!.side, list.rows[0]!.depths]).toEqual([['왼300 200 9 8×24'], undefined, [13]]);
    expect([...new Set(dxf.rings.map((r) => r.layer))].sort()).toEqual(['OUTLINE', 'POCKET_13', 'SIDE_9']);
  });

  it('옆면과 바닥을 선으로 나눠 그렸어도 한 구멍이다', () => {
    expect(one(board(rect(500, 300), 18, [{ edge: 3, at: 100, z: 9, r: 4, depth: 30, split: true }]))).toEqual([['왼300 200 9 8×30'], undefined]);
  });

  it('곡선 번호가 없어도 원으로 그렸던 것이 분명하면(24각형) 둥근 구멍이고, 육각 구멍은 아니다', () => {
    const at = (n: number): Ents => board(rect(500, 300), 18, [{ edge: 3, at: 100, z: 9, r: 4, depth: 30, n, plain: true }]);
    expect([one(at(24)), one(at(6))]).toEqual([[['왼300 200 9 8×30'], undefined], [[], true]]);
  });
});

describe('564차: 옆면 구멍과 같은 부품', () => {
  const base: Hole = { edge: 3, at: 100, z: 9, r: 4, depth: 30 };
  const rows = (a: Hole[], b: Hole[], m = T(I, 0, 2000)): [number, (number | undefined)[]] => {
    const { list } = make(model([['가', board(rect(500, 300), 18, a), [T(I)]], ['나', board(rect(500, 300), 18, b), [m]]]));
    return [list.rows.length, list.rows.map((r) => r.twin)];
  };
  it('지름·깊이·자리·높이 가운데 하나만 달라도 갈린다', () => {
    for (const x of [{ r: 4.5 }, { depth: 32 }, { at: 101 }, { z: 8 }] as Partial<Hole>[]) expect([x, rows([base], [{ ...base, ...x }])[0]]).toEqual([x, 2]);
  });
  it('원의 토막이 놓인 각과 토막 수, 0.1 mm보다 작은 차이로는 갈리지 않는다', () => {
    for (const x of [{ phase: 7 }, { n: 32 }, { depth: 30.05 }] as Partial<Hole>[]) expect([x, rows([base], [{ ...base, ...x }])[0]]).toEqual([x, 1]);
  });
  it('두께 가운데에 난 구멍은 거울로 놓아도 같은 부품이고, 치우친 구멍은 거울 모양이라고 알린다', () => {
    expect(rows([base], [base], T(MIRROR, 500, 2000))).toEqual([1, [undefined]]);
    const low = { ...base, z: 6 };
    expect(rows([low], [low], T(MIRROR, 500, 2000))).toEqual([2, [1, 0]]);
    // 뒤집어 놓은 것은 같은 부품
    expect(rows([low], [low], T([1, 0, 0, 0, -1, 0, 0, 0, -1], 0, 2300, 18))).toEqual([1, [undefined]]);
  });
  it('구멍 안에 칠한 재질은 옆면 재질이 아니다', () => {
    const ents = board(rect(500, 300), 18, [{ ...base, mat: 1 }], { mat: [0, 0, 0] });
    const { list } = make(model([['가', ents]], { materials: [{ name: '오크', rgb: [180, 140, 90] }, { name: '검정', rgb: [0, 0, 0] }] }));
    expect([list.rows[0]!.mats, list.rows[0]!.edges, brief(list.rows[0]!.bores)]).toEqual([['오크'], [], ['왼300 200 9 8×30']]);
  });
});

describe('564차: 옆면 구멍으로 적지 않는 것', () => {
  const base: Hole = { edge: 3, at: 100, z: 9, r: 4, depth: 30 };
  it('네모·기울어진 구멍은 있다고만 적는다. 단이 져 좁아지는 구멍은 두 겹이고(570차), 끝이 뾰족한 구멍은 곧은 데까지의 깊이다(573차)', () => {
    expect(one(board(rect(500, 300), 18, [{ ...base, end: 'step' }]))).toEqual([['왼300 200 9 8×30', '왼300 200 9 4×35'], undefined]);
    for (const x of [{ n: 4, plain: true }, { lean: 3 }] as Partial<Hole>[]) expect([x, one(board(rect(500, 300), 18, [{ ...base, ...x }]))]).toEqual([x, [[], true]]);
    expect(one(board(rect(500, 300), 18, [{ ...base, end: 'cone' }]))).toEqual([['왼300 200 9 8×30'], undefined]);
  });
  it('둥근 구멍과 함께 있으면 둥근 것은 적고, 나머지가 있다고 알린다', () => {
    expect(one(board(rect(500, 300), 18, [base, { ...base, at: 200, n: 4, plain: true }]))).toEqual([['왼300 200 9 8×30'], true]);
  });
  it('옆면 구멍이 없는 모형의 목록과 DXF는 563차와 글자까지 같다', () => {
    const holes: Hole[] = [{ ...base, n: 4, plain: true }];
    const { list, text } = make(
      model(
        [
          ['옆판', board(rect(720, 560), 18, [], { pocket: { box: [20, 100, 60, 300], depth: 8 }, mat: [0, 0, 1] }), [T(I), T(MIRROR, 3000), T(spin(30), 0, 3000)]],
          ['선반', board(rect(764, 520), 18, []), [T(I, 0, 0, 500)]],
          ['네모', board(rect(500, 300), 18, holes), [T(I, 0, 0, 900)]],
          ['꺾임', board([[0, 0], [600, 0], [600, 200], [300, 200], [300, 400], [0, 400]], 12, []), [T(I, 0, 0, 1200)]],
        ],
        { materials: [{ name: '오크', rgb: [180, 140, 90] }, { name: '흰색', rgb: [250, 250, 250] }] },
      ),
    );
    // 563차 코드로 잰 값
    const sum = (s: string): string => createHash('sha256').update(s).digest('hex').slice(0, 16);
    expect(list.rows.map((r) => [r.names[0], r.count, 'bores' in r, r.side])).toEqual([['선반', 1, false, undefined], ['네모', 1, false, true], ['옆판', 2, false, undefined], ['옆판', 1, false, undefined], ['꺾임', 1, false, undefined]]);
    // 574차: 옆면에 칠한 재질의 변(rims), 586차: 넓은 면에 판 것의 크기(mills)는 새로 더한 칸이다
    const rows = list.rows.map(({ rims: _, mills: _m, ...r }) => r);
    expect([sum(JSON.stringify([rows, list.other.map((o) => [o.why, o.nodes]), list.rough, list.guessed, list.size, list.unit])), sum(text)]).toEqual(['8b2b405c8309234e', '43e1265148f18896']);
  });
});

/** 강조할 삼각형들이 차지하는 자리(mm): 가장 작은 점과 크기 */
function reach(s: Scene3d, b: PlateBit, k: number): number[] {
  const [lo, hi] = [[Infinity, Infinity, Infinity], [-Infinity, -Infinity, -Infinity]];
  for (let i = 0; i < b.tris.length; i += 3) {
    const m = s.meshes[b.tris[i]!]!;
    for (let j = 3 * b.tris[i + 1]!; j < 3 * (b.tris[i + 1]! + b.tris[i + 2]!); j++)
      for (let c = 0; c < 3; c++) {
        const v = (m.positions[3 * (m.indices ? m.indices[j]! : j) + c]! + (m.origin?.[c] ?? 0)) * k;
        [lo[c], hi[c]] = [Math.min(lo[c]!, v), Math.max(hi[c]!, v)];
      }
  }
  return [...lo, ...hi.map((v, c) => v - lo[c]!)].map((v) => Math.round(v));
}

describe('564차: 떨어진 덩이마다 부품', () => {
  const A = board(rect(500, 300), 18, [{ edge: 3, at: 100, z: 9, r: 4, depth: 30 }], { pocket: { box: [100, 100, 200, 150], depth: 6 } });
  const B = board(rect(200, 100), 18, []);
  const three = join([A, [0, 0, 0]], [B, [0, 500, 0]], [A, [0, 900, 0]]);
  const size = (l: PlateList): unknown[] => l.rows.map((r) => [r.names.join(), r.count, r.size.map((v) => +v.toFixed(1)).join('×'), r.depths.join(), brief(r.bores).join(), r.nodes.length, r.bits?.length]);
  for (const [name, of] of [['2021 이후 꼴', vffOf], ['2020 이하 꼴', mfcOf]] as const) {
    it(`한 그룹 안에 떨어져 있는 판 — ${name}`, () => {
      const { list, dxf, scene } = make(model([['책장', three]]), of);
      expect(size(list)).toEqual([['책장', 2, '500×300×18', '6', '왼300 200 9 8×30', 0, 2], ['책장', 1, '200×100×18', '', '', 0, 1]]);
      expect(list.other).toEqual([]);
      // 강조할 삼각형은 저마다 제 판의 것이다
      const k = list.unit === 'in' ? 25.4 : 1;
      expect(list.rows.map((r) => r.bits!.map((b) => reach(scene, b, k)))).toEqual([[[0, 0, 0, 500, 300, 18], [0, 900, 0, 500, 300, 18]], [[0, 500, 0, 200, 100, 18]]]);
      // 그룹마다 하나씩 둔 것과 같은 윤곽
      const apart = make(model([['가', A], ['나', B], ['다', A]]), of);
      const cut = (d: DxfFile): string[] => d.rings.map((r) => `${r.layer} ${r.types} ${Math.round(r.area)}`);
      expect(cut(dxf)).toEqual(cut(apart.dxf));
      expect(apart.list.rows.map((r) => [r.count, r.nodes.length, 'bits' in r])).toEqual([[2, 2, false], [1, 1, false]]);
    });
    it(`그룹에 넣지 않은 판 — ${name}`, () => {
      const m = model([['가', A, [T(I, 0, 0, 900)]]]);
      m.root = { ...m.root, ...three };
      const { list, dxf } = make(m, of);
      expect(size(list)).toEqual([[expect.stringMatching(/^(모형에 바로 놓인 형상,가|가,모형에 바로 놓인 형상)$/), 3, '500×300×18', '6', '왼300 200 9 8×30', 1, 2], ['모형에 바로 놓인 형상', 1, '200×100×18', '', '', 0, 1]]);
      expect(list.rows[0]!.bits!.every((b) => b.node === -1)).toBe(true);
      // DXF의 글은 화면 언어의 이름으로
      expect(dxf.texts.map((t) => t.text).filter((t) => /^\d/.test(t))).toEqual([expect.stringContaining('1. Loose'), '3개 · 두께 18 mm', '2. Loose', '1개 · 두께 18 mm']);
    });
  }
  it('그룹이 하나도 없는 모형에서도 찾는다. 그룹이 너무 많아 구성 나무를 만들지 못한 모형과 구간을 버린 모형은 목록을 만들지 않는다', () => {
    const ask = (s: Scene3d): unknown => sceneToPlates(s, 'm.skp', { parts: s.meshes.map((_, i): [number, null] => [i, null]), hidden: 0, meshes: s.meshes.length, triangles: s.meshes.reduce((n, m) => n + triangleCount(m), 0), plates: { label: '{0}{1}', guess: false } }).plates;
    for (const of of [vffOf, mfcOf]) {
      const m: Model = { ...model([]), root: { ...three } };
      const { list, scene } = make(m, of);
      expect(size(list)).toEqual([['모형에 바로 놓인 형상', 2, '500×300×18', '6', '왼300 200 9 8×30', 0, 2], ['모형에 바로 놓인 형상', 1, '200×100×18', '', '', 0, 1]]);
      expect([list.rows.map((r) => r.tags), scene.meta && 'tree' in scene.meta]).toEqual([[[], []], false]);
      expect(ask({ ...scene, meta: { ...scene.meta, outlineSkipped: 600_000 } })).toBe('none');
    }
    const b = vffOf(model([['가', B]]));
    const s = skpToScene(b, { name: 'm.skp', outline: true, extras: true, smooth: true });
    expect([typeof ask(s), ask({ ...s, meta: { ...s.meta, tree: { ...(s.meta!.tree as object), runsDropped: true } } })]).toEqual(['object', 'none']);
  });
  it('판 옆에 남은 면과 상자는 까닭과 함께 따로 센다', () => {
    const stray: Ents = { pts: ([[0, 0, 0], [9, 0, 0], [9, 9, 0], [0, 9, 0]] as V[]), faces: [{ loops: [[0, 1, 2, 3]] }], edge: () => ({}) };
    const { list } = make(model([['가', join([B, [0, 0, 0]], [stray, [0, 600, 0]], [stray, [0, 1200, 0]], [board(rect(90, 90), 90, []), [600, 0, 0]])]]));
    expect([list.rows.length, list.other.map((o) => [o.why, o.count, o.nodes.length, o.bits?.length])]).toEqual([1, [['open', 2, 0, 2], ['block', 1, 0, 1]]]);
  });
  it('맞닿아 점을 함께 쓰는 판은 나누지 않는다', () => {
    // 두 판이 세로 모서리 하나를 함께 쓴다
    const e = board(rect(200, 100), 18, []);
    const n = e.pts!.length;
    const at = new Map(e.pts!.map((p, i) => [p.map((v) => v.toFixed(5)).join(), i]));
    const no = e.pts!.map((p) => {
      const q: V = [p[0] + 200 / 25.4, p[1] + 100 / 25.4, p[2]];
      return at.get(q.map((v) => v.toFixed(5)).join()) ?? e.pts!.push(q) - 1;
    });
    const two: Ents = { ...e, faces: [...e.faces!, ...e.faces!.map((f) => ({ loops: f.loops.map((l) => l.map((v) => no[v]!)) }))] };
    expect(two.pts!.length).toBe(2 * n - 2);
    const b = vffOf(model([['가', two]]));
    const d = createDoc('m.skp', b.length, { scene: skpToScene(b, { name: 'm.skp', outline: true, extras: true, smooth: true }), ms: 1 });
    const l = sceneToPlates(d.scene, 'm.skp', { ...exportScope(d, { sel: null, pictures: false, edges: false }), plates: { label: '{0}{1}', guess: false } }).plates as PlateList;
    expect([l.rows, l.other.map((o) => [o.count, o.nodes.length, o.bits])]).toEqual([[], [[1, 1, undefined]]]);
  });
});
