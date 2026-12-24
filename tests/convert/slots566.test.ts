/**
 * 566차: 판 부품의 옆면에 난 네모난 홈과 구멍(src/convert/slots.ts · plates.ts) — 상자를 파낸 판을 손셈과 견주고, DXF는 따로 쓴 읽개(tests/dxfread)로 다시 읽는다.
 * (ㄱ) 어느 변의 어디에 길이·폭·깊이가 얼마인지: 사방이 막힌 것 · 끝에서 끝까지 · 한쪽 끝만 트인 것 · 맞은편까지 뚫린 것, 두 형식, 반올림한 좌표, 선으로 나눈 면, 비스듬한 변
 * (ㄴ) 모르는 꼴은 전처럼 있다고만 적고, 넓은 면으로도 트인 ㄴ자 턱은 그 면의 홈이다
 * (ㄷ) 같은 부품: 돌림·뒤집기·거울
 * (ㄹ) 무작위로 판 홈을 공간에서 아무렇게나 돌리고 거울로 놓아 적은 값·DXF와 견준다
 * (ㅁ) 재단 배치 DXF: 뒤집고 돌린 부품에서도 자리와 앞면에서의 거리가 맞는다
 */
import { describe, expect, it } from 'vitest';
import { createDoc } from '../../src/app/doc';
import { exportScope } from '../../src/app/exportparts';
import type { MeshResult, PlateList, PlateSlot } from '../../src/app/protocol';
import { nestSteps, type NestSetup } from '../../src/convert/nest';
import { nestDxfSteps } from '../../src/convert/nestdxf';
import { netOf, type Faces } from '../../src/convert/outline';
import { sceneToPlates } from '../../src/convert/platesjob';
import { skpToScene } from '../../src/index';
import { readDxf, type DxfFile } from '../dxfread';
import { board, carved, I, join, MIRROR, rect, spin, T, type Bite, type P2 } from '../plateents';
import { mfcOf, vffOf, type Ents, type Model, type V } from '../twowriters';

const model = (defs: [string, Ents, number[][]?][], o: Partial<Model> = {}, unit = 2): Model => ({
  defs: defs.map(([name, ents]) => ({ name, kind: 'component', ents })),
  root: { insts: defs.flatMap(([, , ms], def) => (ms ?? [T(I, 0, 2000 * def)]).map((m) => ({ kind: 'component' as const, def, m }))) },
  options: [['UnitsOptions', [['LengthUnit', { i32: unit }]]]],
  ...o,
});
function make(m: Model, of: (m: Model) => Uint8Array = vffOf): MeshResult & { list: PlateList; dxf: DxfFile } {
  const b = of(m);
  const d = createDoc('m.skp', b.length, { scene: skpToScene(b, { name: 'm.skp', outline: true, extras: true, smooth: true }), ms: 1 });
  const r = sceneToPlates(d.scene, 'm.skp', { ...exportScope(d, { sel: null, pictures: false, edges: false }), plates: { label: '{0}개 · 두께 {1}', guess: false } });
  if (typeof r.plates !== 'object') throw new Error('목록이 없음');
  const dxf = readDxf(new TextDecoder().decode(r.data));
  expect(dxf.gap).toBeLessThan(1e-9);
  return { ...r, list: r.plates, dxf };
}
/** 변 · 변의 길이 · 끝에서 · 앞면에서 · 길이 × 폭 × 깊이 · 트인 끝(0.1 mm까지) */
const brief = (l: readonly PlateSlot[] | undefined): string[] =>
  (l ?? []).map((x) => `${'왼오위아빗'[x.side]}${+x.edge.toFixed(1)} ${+x.at.toFixed(1)} ${+x.z.toFixed(1)} ${[x.len, x.wide, x.depth].map((v) => +v.toFixed(1)).join('×')}${['', ' 끝에서', ' 맞은 끝에서', ' 끝까지'][x.open ?? 0]}${x.through ? ' 관통' : ''}`);
const one = (ents: Ents, of?: (m: Model) => Uint8Array): [string[], boolean | undefined] => {
  const { rows } = make(model([['가', ents]]), of).list;
  expect(rows).toHaveLength(1);
  return [brief(rows[0]!.slots), rows[0]!.side];
};
/** 도면층의 고리를 두른 네모(윤곽의 왼쪽 아래에서, mm) */
const boxes = (d: DxfFile, layer: RegExp, k = 1): [string, ...number[]][] => {
  const at = (pts: readonly P2[]): number[] => [Math.min, Math.max].flatMap((f) => [0, 1].map((c) => pts.map((p) => p[c as 0]).reduce((x, y) => f(x, y)) * k));
  const [x0, y0] = at(d.rings.find((r) => r.layer === 'OUTLINE')!.pts!);
  return d.rings.filter((r) => layer.test(r.layer)).map((r): [string, ...number[]] => [r.layer, ...at(r.pts!).map((v, i) => Math.round((v - (i % 2 ? y0! : x0!)) * 10) / 10)]);
};

/** 옆판 500 × 300 × 18: 왼쪽 변에 장부 구멍 둘(높이만 다름), 오른쪽 변에 끝에서 끝까지, 아래쪽 변에 왼쪽 끝이 트인 홈, 위쪽 변에 오른쪽 끝이 트인 홈. 앞면은 z = 18 */
const BITES: Bite[] = [
  [0, 40, 4, 30, 100, 14],
  [0, 200, 6, 30, 260, 16],
  [492, 0, 6, 500, 300, 10],
  [0, 0, 1, 180, 6, 5],
  [300, 295, 11, 500, 300, 14],
];
// 오른쪽 홈(높이 6~10)과 겹치지 않게 아래쪽 홈은 1~5, 위쪽 홈은 11~14
const SAID = ['왼300 200 2 60×10×30', '왼300 40 4 60×10×30', '오300 0 8 300×4×8 끝까지', '위500 300 4 200×3×5 맞은 끝에서', '아500 0 13 180×4×6 끝에서'];

describe('566차: 옆면 홈과 네모난 구멍의 자리와 크기', () => {
  for (const [name, of, o] of [['2021 이후 꼴', vffOf, {}], ['2020 이하 꼴', mfcOf, {}], ['인치 소수 셋째 자리로 반올림', vffOf, { digits: 3 }], ['면을 선으로 나눠 그린 것', vffOf, { lines: true }]] as const)
    it(name, () => {
      const { list, dxf } = make(model([['옆판', carved([500, 300, 18], BITES, o)]]), of);
      expect([list.rows.length, brief(list.rows[0]!.slots), list.rows[0]!.side, list.rows[0]!.holes, list.rows[0]!.depths, 'bores' in list.rows[0]!]).toEqual([1, SAID, undefined, 0, [], false]);
      // DXF: 자르는 선은 네모 하나뿐이고, 홈은 앞면에서 홈까지와 폭을 붙인 도면층에 위에서 본 네모로
      expect(boxes(dxf, /./)).toEqual(expect.arrayContaining([
        ['OUTLINE', 0, 0, 500, 300], ['SLOT_4_W10', 0, 40, 30, 100], ['SLOT_2_W10', 0, 200, 30, 260], ['SLOT_8_W4', 492, 0, 500, 300], ['SLOT_13_W4', 0, 0, 180, 6], ['SLOT_4_W3', 300, 295, 500, 300],
      ]));
      expect(dxf.rings).toHaveLength(6);
      expect(dxf.layers.filter((l) => l.startsWith('SLOT'))).toEqual(['SLOT_2_W10', 'SLOT_4_W10', 'SLOT_4_W3', 'SLOT_8_W4', 'SLOT_13_W4'].filter((l) => dxf.layers.includes(l)));
    });
  it('같은 높이에 나란히 난 구멍 여럿도 저마다 적는다', () => {
    // 모서리가 한 줄에 놓여, 옆면을 삼각형으로 나누면 두 구멍의 모서리가 한 변이 된다
    const at = (y: number, z = 4, tall = 10): Bite => [0, y, z, 30, y + 60, z + tall];
    expect(one(carved([500, 300, 18], [at(20), at(120), at(200)]))).toEqual([['왼300 20 4 60×10×30', '왼300 120 4 60×10×30', '왼300 200 4 60×10×30'], undefined]);
    // 한 구멍의 위 벽과 다른 구멍의 아래 벽이 한 높이
    expect(one(carved([500, 300, 18], [at(20, 4, 6), at(200, 10, 4)]))).toEqual([['왼300 200 4 60×4×30', '왼300 20 8 60×6×30'], undefined]);
  });
  it('맞은편까지 뚫린 장부 구멍은 한 번만 적는다', () => {
    const { list, dxf } = make(model([['가', carved([400, 120, 18], [[100, 0, 5, 140, 120, 13]])]]));
    expect([brief(list.rows[0]!.slots), list.rows[0]!.side]).toEqual([[expect.stringMatching(/^[위아]400 100 5 40×8×120 관통$/)], undefined]);
    expect(boxes(dxf, /SLOT/)).toEqual([['SLOT_5_W8', 100, 0, 140, 120]]);
  });
  it('좁은 끝에서 깊게 판 홈은 막힌 쪽이 바닥이고, 모퉁이에서 두 변으로 트인 것은 긴 쪽이 변이다', () => {
    // 끝에 난 반턱 자리: 폭 60을 다 지나고 깊이 90
    expect(one(carved([500, 60, 18], [[0, 0, 6, 90, 60, 12]]))).toEqual([['왼60 0 6 60×6×90 끝까지'], undefined]);
    // 모퉁이: 왼쪽 변으로 90, 아래쪽 변으로 30
    expect(one(carved([500, 300, 18], [[0, 0, 6, 30, 90, 12]]))).toEqual([['왼300 0 6 90×6×30 끝에서'], undefined]);
    expect(one(carved([500, 300, 18], [[0, 0, 6, 90, 30, 12]]))).toEqual([['아500 0 6 90×6×30 끝에서'], undefined]);
    // 두 쪽이 같으면 긴 변
    expect(one(carved([500, 300, 18], [[0, 0, 6, 40, 40, 12]]))).toEqual([['아500 0 6 40×6×40 끝에서'], undefined]);
  });
  it('인치 문서도 값은 mm로 주고 도면층 이름은 파일 단위로 붙인다', () => {
    const { list, dxf } = make(model([['가', carved([508, 254, 19.05], [[0, 0, 6.35, 508, 9.525, 12.7]])]], {}, 0));
    expect([brief(list.rows[0]!.slots), list.unit, dxf.layers.filter((l) => /_/.test(l))]).toEqual([['아508 0 6.3 508×6.3×9.5 끝까지'], 'in', ['SLOT_0.25_W0.25']]);
  });
  it('ㄷ자로 꺾인 판의 짧은 변과 비스듬한 변에 난 네모 구멍', () => {
    // 오른쪽을 보는 변이 둘(길이 200씩): 안으로 들어간 변의 홈은 위쪽 끝이 트였다
    const arm: Bite = [300, 200, 0, 600, 400, 18];
    expect(one(carved([600, 400, 18], [arm, [290, 220, 7, 300, 400, 11]]))).toEqual([['오200 20 7 180×4×10 맞은 끝에서'], undefined]);
    // 안쪽 모퉁이까지 간 홈: 끝 벽이 옆 변의 옆면과 한 면으로 이어져 있으면 가르지 못해 있다고만 적는다
    expect(one(carved([600, 400, 18], [arm, [290, 200, 7, 300, 400, 11]]))).toEqual([[], true]);
    // 비스듬한 변에서 수직으로 들어간 8 × 8 네모 구멍(깊이 25)
    const outer: P2[] = [[0, 0], [600, 0], [600, 400], [100, 400], [0, 300]];
    expect(one(board(outer, 18, [{ edge: 3, at: 30, z: 9, r: 4 * Math.SQRT2, depth: 25, n: 4, phase: 45, plain: true }]))).toEqual([['빗141.4 107.4 5 8×8×25'], undefined]);
  });
  it('홈 한가운데에 남긴 혀(두 줄 홈)는 홈 둘이고, 둥근 구멍과 함께 있으면 따로 적는다', () => {
    expect(one(carved([500, 300, 18], [[0, 0, 3, 500, 8, 7], [0, 0, 10, 500, 8, 15]]))).toEqual([['아500 0 11 500×4×8 끝까지', '아500 0 3 500×5×8 끝까지'], undefined]);
    const both = make(model([['가', board(rect(500, 300), 18, [{ edge: 3, at: 100, z: 9, r: 4, depth: 30 }, { edge: 3, at: 200, z: 9, r: 4 * Math.SQRT2, depth: 30, n: 4, phase: 45, plain: true }])]])).list.rows[0]!;
    expect([both.bores!.map((x) => [x.side, x.at, x.d]), brief(both.slots), both.side]).toEqual([[[0, 200, 8]], ['왼300 96 5 8×8×30'], undefined]);
  });
  it('홈 안에 칠한 재질은 옆면 재질이 아니다', () => {
    const ents = carved([500, 300, 18], [[0, 0, 6, 500, 8, 10]], { mat: 0, inside: 1 });
    const { list } = make(model([['가', ents]], { materials: [{ name: '오크', rgb: [180, 140, 90] }, { name: '검정', rgb: [0, 0, 0] }] }));
    expect([list.rows[0]!.mats, list.rows[0]!.edges]).toEqual([['오크'], []]);
  });
});

describe('566차: 옆면 홈으로 적지 않는 것', () => {
  const base: Bite = [0, 0, 6, 500, 8, 10];
  it('넓은 면으로도 트인 ㄴ자 턱은 옆면이 아니라 그 면의 홈이다', () => {
    const { list, dxf } = make(model([['가', carved([500, 300, 18], [[0, 0, 12, 500, 10, 18]])]]));
    expect([list.rows[0]!.slots, list.rows[0]!.side, list.rows[0]!.depths]).toEqual([undefined, undefined, [6]]);
    expect(boxes(dxf, /_/)).toEqual([['POCKET_6', 0, 0, 500, 10]]);
    // 제혀(양쪽 턱): 앞면과 뒷면의 홈
    const tongue = make(model([['가', carved([500, 300, 18], [[0, 0, 12, 500, 10, 18], [0, 0, 0, 500, 10, 5]])]]));
    expect([tongue.list.rows[0]!.slots, tongue.list.rows[0]!.side, boxes(tongue.dxf, /_/).map((b) => b[0]).sort()]).toEqual([undefined, undefined, ['BACK_5', 'POCKET_6']]);
  });
  it('상자 하나가 아닌 것은 저마다 옆면에서 판 것으로 나누고(570차), 바깥 옆면에 닿지 않는 것은 있다고만 적는다', () => {
    const whole = '아500 0 8 500×4×8 끝까지';
    for (const [what, bites, want] of [
      ['바닥에 구멍이 더 난 홈', [base, [200, 8, 7, 210, 30, 9]], [whole, '아500 200 9 10×2×30']],
      ['깊이가 두 단인 홈', [base, [100, 8, 6, 200, 12, 10]], [whole, '아500 100 8 100×4×12']],
      ['폭이 두 단인 홈', [base, [0, 0, 5, 500, 4, 11]], ['아500 0 7 500×6×4 끝까지', whole]],
      ['모퉁이를 돌아 이어진 홈', [base, [0, 0, 6, 8, 300, 10]], ['왼300 0 8 300×4×8 끝까지', whole]],
      ['바닥에 턱이 남은 홈', [[0, 0, 6, 200, 8, 10], [200, 0, 6, 210, 5, 10], [210, 0, 6, 500, 8, 10]], ['아500 0 8 500×4×5 끝까지', '아500 0 8 200×4×8 끝에서', '아500 210 8 290×4×8 맞은 끝에서']],
      ['안쪽 구멍의 벽에 난 홈', [[100, 100, 0, 200, 200, 18], [200, 100, 6, 208, 200, 10]], []],
      ['안쪽 구멍으로 트인 홈', [[100, 20, 0, 200, 200, 18], [100, 0, 6, 200, 20, 10]], []],
    ] as [string, Bite[], string[]][])
      expect([what, one(carved([500, 300, 18], bites))]).toEqual([what, [want, want.length ? undefined : true]]);
  });
  it('벽이 기운 홈은 있다고만 적고, 끝이 둥근 홈은 길이·폭·깊이를(567차), 비스듬한 끝으로 트인 홈은 변에서 잰 길이를 적는다(584차)', () => {
    // 옆으로 기울인 판(평행사변형): 아래쪽 변의 홈은 두 끝이 비스듬하다
    expect(one(carved([500, 300, 18], [base], { turn: ([x, y, z]) => [x + 0.3 * y, y, z] }))).toEqual([['아500 0 8 500×4×8 끝까지'], undefined]);
    // 바닥 쪽으로 좁아지는 홈: 아래 벽만 안쪽 끝을 1.5 mm 올린다
    expect(one(carved([500, 300, 18], [base], { turn: ([x, y, z]) => [x, y, y === 8 && z === 6 ? 7.5 : z] }))).toEqual([[], true]);
    // 끝이 반원인 긴 구멍(도미노): 위아래 벽은 평평하고 두 끝은 12토막 반원
    const outer = rect(500, 300);
    const e = board(outer, 18, []);
    const ring = (deep: number): number[] => Array.from({ length: 26 }, (_, k) => {
      const t = ((k < 13 ? k - 6 : k - 7) * Math.PI) / 12;
      return e.pts!.push([((k < 13 ? 260 : 240) + 4 * Math.cos(t)) / 25.4, deep / 25.4, (9 + 4 * Math.sin(t)) / 25.4]) - 1;
    });
    const [a, b] = [ring(0), ring(20)];
    e.faces!.find((f) => f.loops[0]!.every((v) => Math.abs(e.pts![v]![1]) < 1e-9))!.loops.push([...a].reverse());
    a.forEach((v, k) => e.faces!.push({ loops: [[v, a[(k + 1) % 26]!, b[(k + 1) % 26]!, b[k]!]] }));
    e.faces!.push({ loops: [b] });
    expect(one(e)).toEqual([['아500 236 5 28×8×20'], undefined]);
  });
  it('모르는 홈과 함께 있으면 아는 것은 적고 나머지가 있다고 알린다', () => {
    // 위쪽 변의 것은 속에서 한쪽으로만 넓어진다. 양쪽으로 넓어지면 T홈으로 읽는다(573차 — carves573 시험)
    expect(one(carved([500, 300, 18], [base, [100, 292, 6, 200, 300, 9], [100, 286, 3, 200, 292, 9]]))).toEqual([['아500 0 8 500×4×8 끝까지'], true]);
    expect(one(carved([500, 300, 18], [base, [100, 292, 6, 200, 300, 9], [100, 286, 3, 200, 292, 12]]))).toEqual([['위500 100 9 100×3×14', '아500 0 8 500×4×8 끝까지'], undefined]);
  });
});

describe('566차: 옆면 홈과 같은 부품', () => {
  const base: Bite = [50, 0, 4, 200, 8, 10];
  const rows = (a: Bite[], b: Bite[], m = T(I, 0, 2000)): [number, (number | undefined)[]] => {
    const { list } = make(model([['가', carved([500, 300, 18], a), [T(I)]], ['나', carved([500, 300, 18], b), [m]]]));
    return [list.rows.length, list.rows.map((r) => r.twin)];
  };
  it('자리·길이·폭·깊이·높이 가운데 하나만 달라도 갈리고, 0.1 mm보다 작은 차이로는 갈리지 않는다', () => {
    for (const x of [[51, 0, 4, 201, 8, 10], [50, 0, 4, 201, 8, 10], [50, 0, 4, 200, 8, 10.5], [50, 0, 4, 200, 9, 10], [50, 0, 5, 200, 8, 11]] as Bite[]) expect([x, rows([base], [x])[0]]).toEqual([x, 2]);
    expect(rows([base], [[50.05, 0, 4, 200, 8.05, 10]])).toEqual([1, [undefined]]);
  });
  it('돌리고 뒤집은 것은 같은 부품이고, 거울로만 맞는 것은 서로를 가리킨다. 두께 가운데에 난 홈은 거울로 놓아도 같다', () => {
    for (const m of [T(spin(180), 500, 2300), T(spin(37), 900, 2000), T([1, 0, 0, 0, -1, 0, 0, 0, -1], 0, 2300, 18), T([0, 1, 0, 0, 0, 1, 1, 0, 0], 0, 2000)]) expect(rows([base], [base], m)).toEqual([1, [undefined]]);
    expect(rows([base], [base], T(MIRROR, 500, 2000))).toEqual([2, [1, 0]]);
    const mid: Bite = [50, 0, 6, 200, 8, 12];
    expect(rows([mid], [mid], T(MIRROR, 500, 2000))).toEqual([1, [undefined]]);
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
/** 상자 하나를 앞면(z = t)에서 본 글로: 앱의 규칙을 따로 다시 적은 것 */
function told([x0, y0, z0, x1, y1, z1]: Bite, [l, w, t]: V): string {
  const [left, right, low, top] = [x0 === 0, x1 === l, y0 === 0, y1 === w];
  const [dx, dy, tail] = [x1 - x0, y1 - y0, `${t - z1} `];
  const lying = (side: string, more = ''): string => `${side}${l} ${x0} ${tail}${dx}×${z1 - z0}×${dy}${more}`;
  const standing = (side: string, more = ''): string => `${side}${w} ${y0} ${tail}${dy}×${z1 - z0}×${dx}${more}`;
  if (left && right) return low || top ? lying(low ? '아' : '위', ' 끝까지') : standing('왼오', ' 관통');
  if (low && top) return left || right ? standing(left ? '왼' : '오', ' 끝까지') : lying('위아', ' 관통');
  if ((left || right) && (low || top)) return dx >= dy ? lying(low ? '아' : '위', left ? ' 끝에서' : ' 맞은 끝에서') : standing(left ? '왼' : '오', low ? ' 끝에서' : ' 맞은 끝에서');
  return low || top ? lying(low ? '아' : '위') : standing(left ? '왼' : '오');
}
/** 쿼터니언 → 돌림(열마다 축 하나) */
const pose = ([w, x, y, z]: number[]): number[] => {
  const s = 1 / Math.hypot(w!, x!, y!, z!);
  [w, x, y, z] = [w! * s, x! * s, y! * s, z! * s];
  return [1 - 2 * (y * y + z * z), 2 * (x * y + z * w), 2 * (x * z - y * w), 2 * (x * y - z * w), 1 - 2 * (x * x + z * z), 2 * (y * z + x * w), 2 * (x * z + y * w), 2 * (y * z - x * w), 1 - 2 * (x * x + y * y)];
};
/** 난수로 만든 판과 그 옆면의 홈들: 서로 3 mm 넘게 떨어져 있다 */
function random(r: () => number): { size: V; bites: Bite[] } {
  const int = (a: number, b: number): number => a + Math.floor(r() * (b - a + 1));
  const w = int(60, 400);
  const size: V = [w + int(20, 400), w, int(15, 40)];
  const [l, , t] = size;
  const bites: Bite[] = [];
  for (let k = int(1, 5); k; k--) {
    const [lying, far] = [r() < 0.5, r() < 0.5];
    const [long, across] = lying ? [l, w] : [w, l];
    const z0 = int(2, t - 6);
    const z1 = int(z0 + 2, t - 2);
    const kind = r();
    const [s0, s1] = kind < 0.25 ? [0, long] : kind < 0.45 ? [0, int(10, long - 5)] : kind < 0.65 ? [int(5, long - 10), long] : ((a) => [a, int(a + 5, long - 5)])(int(5, long - 10));
    const deep = kind > 0.9 ? across : int(3, Math.floor(across / 3));
    const [d0, d1] = far ? [across - deep, across] : [0, deep];
    const b: Bite = lying ? [s0!, d0, z0, s1!, d1, z1] : [d0, s0!, z0, d1, s1!, z1];
    if (bites.every((c) => [0, 1, 2].some((i) => b[i]! > c[i + 3]! + 3 || c[i]! > b[i + 3]! + 3))) bites.push(b);
  }
  return { size, bites };
}

describe('566차: 무작위로 판 홈', () => {
  it('공간에서 아무렇게나 돌리고 거울로 놓아도 적은 값과 DXF의 네모가 판 것과 같다', () => {
    const r = dice(566);
    let slots = 0;
    const kinds = new Map<string, number>();
    for (let k = 0; k < 140; k++) {
      const { size, bites } = random(r);
      const m = pose([r() - 0.5, r() - 0.5, r() - 0.5, r() - 0.5]);
      const mirror = k % 3 === 0;
      if (mirror) for (const c of [0, 1, 2]) m[c] = -m[c]!;
      const { list, dxf } = make(model([['가', carved(size, bites, k % 4 === 1 ? { lines: true } : {}), [T(m, 900 * r(), 900 * r(), 900 * r())]]]), k % 2 ? mfcOf : vffOf);
      const [row] = list.rows;
      const [l, w, t] = size;
      expect([list.rows.length, row!.size.map((v) => +v.toFixed(2)), row!.side, row!.depths, brief(row!.slots).length], `${k}번째 ${JSON.stringify([size, bites])}`).toEqual([1, size, undefined, [], bites.length]);
      // 앞면이 어느 쪽인지와 180° 돌림은 놓인 모양이 정한다: 네 가지(거울로 놓았으면 거울 넷) 가운데 하나와 모두 맞아야 한다
      const views = [false, true].flatMap((turned) => [false, true].map((over) => bites.map(([x0, y0, z0, x1, y1, z1]): Bite => {
        const x = turned !== (over !== mirror) ? [l - x1, l - x0] : [x0, x1];
        const y = turned ? [w - y1, w - y0] : [y0, y1];
        const z = over ? [t - z1, t - z0] : [z0, z1];
        return [x[0]!, y[0]!, z[0]!, x[1]!, y[1]!, z[1]!];
      })));
      const got = JSON.stringify([brief(row!.slots).map((s) => (s.includes('관통') ? s.replace(/^[위아]/, '위아').replace(/^[왼오]/, '왼오') : s)).sort(), boxes(dxf, /SLOT/).map((b) => b.join()).sort()]);
      const want = views.map((v) => JSON.stringify([v.map((b) => told(b, size)).sort(), v.map(([x0, y0, z0, x1, y1, z1]) => [`SLOT_${t - z1}_W${z1 - z0}`, x0, y0, x1, y1].join()).sort()]));
      expect(want, `${k}번째 ${JSON.stringify([size, bites])} ${got}`).toContain(got);
      slots += bites.length;
      for (const s of row!.slots!) kinds.set(`${s.open ?? 0}${s.through ? '관통' : ''}`, (kinds.get(`${s.open ?? 0}${s.through ? '관통' : ''}`) ?? 0) + 1);
    }
    // 견준 수: 갈래마다 넉넉히 들었다
    expect(slots).toBeGreaterThan(250);
    expect([...kinds.keys()].sort()).toEqual(['0', '0관통', '1', '2', '3']);
    expect(Math.min(...kinds.values())).toBeGreaterThan(10);
  });
  it('같은 판을 여러 자세로 놓으면 한 줄이고, 거울로 놓은 것은 짝인 줄이다', () => {
    const r = dice(5660);
    for (let k = 0; k < 12; k++) {
      const { size } = random(r);
      // 한쪽 끝에 치우친 홈이라 뒤집어도 거울 모양이 되지 않는다
      const ents = carved(size, [[0, 0, 2, 20, 8, 6]]);
      const at = Array.from({ length: 6 }, (_, i) => {
        const m = pose([r() - 0.5, r() - 0.5, r() - 0.5, r() - 0.5]);
        if (i > 3) for (const c of [0, 1, 2]) m[c] = -m[c]!;
        return T(m, 2000 * i);
      });
      const { list } = make(model([['가', ents, at]]));
      expect([k, list.rows.map((x) => [x.count, x.twin, x.slots?.length]).sort((a, b) => b[0]! - a[0]!)]).toEqual([k, [[4, expect.any(Number), 1], [2, expect.any(Number), 1]]]);
    }
  });
});

describe('566차: 배치 DXF의 옆면 홈', () => {
  const nested = (m: Model, setup: Partial<NestSetup>): { dxf: DxfFile; r: ReturnType<typeof make>; turned: boolean; over: boolean } => {
    const r = make(m);
    const run = <A>(g: Generator<void, A>): A => {
      for (;;) {
        const x = g.next();
        if (x.done) return x.value;
      }
    };
    const plan = run(nestSteps(r.list.rows, { length: 1000, width: 1000, kerf: 4, trim: 10, turn: false, ...setup }));
    const dxf = readDxf(run(nestDxfSteps(plan, r.shapes!, r.list.rows.map((x) => x.size), r.list.unit, { names: r.list.rows.map((x) => x.names[0]!), sheet: String })));
    return { dxf, r, turned: plan.groups[0]!.sheets[0]!.pieces[0]!.turned, over: plan.groups[0]!.over.size > 0 };
  };
  const mats = { materials: [{ name: '참나무', rgb: [190, 140, 90] }, { name: '흰색', rgb: [250, 250, 250] }] } as Partial<Model>;
  /** 윗면과 아랫면의 재질이 다른 판 */
  const two = (e: Ents, top: number, under: number): Ents => ({ ...e, faces: e.faces!.map((f) => ({ ...f, mat: f.loops[0]!.every((v) => Math.abs(e.pts![v]![2] * 25.4 - 18) < 1e-6) ? top : f.loops[0]!.every((v) => Math.abs(e.pts![v]![2]) < 1e-6) ? under : 0 })) });
  it('돌린 부품에서는 반시계로 90° 돈 자리다', () => {
    const { dxf, turned } = nested(model([['가', carved([700, 300, 18], [[50, 0, 4, 200, 8, 10]])]]), { length: 400, turn: true });
    // (x, y) → (300 − y, x)
    expect([turned, boxes(dxf, /SLOT/)]).toEqual([true, [['SLOT_8_W6', 292, 50, 300, 200]]]);
  });
  it('뒤집은 부품에서는 좌우가 바뀌고, 앞면에서의 거리는 반대쪽 벽에서 다시 셈한다', () => {
    // 앞면이 흰색인 것 하나와, 참나무이고 깎을 홈이 있는 것 하나: 흰색 쪽을 뒤집는다
    const e = two(carved([700, 300, 18], [[50, 0, 4, 200, 8, 10]]), 1, 0);
    const lead = two(carved([600, 300, 18], [[100, 100, 10, 200, 200, 18]]), 0, 1);
    const { dxf, r, over } = nested(model([['가', e], ['나', lead]], mats), {});
    expect(r.list.rows.map((x) => [x.names[0], x.mats, x.depths])).toEqual([['나', ['참나무', '흰색'], [8]], ['가', ['흰색', '참나무'], []]]);
    expect(boxes({ ...r.dxf, rings: r.dxf.rings.filter((x) => x.layer === 'SLOT_8_W6' || (x.layer === 'OUTLINE' && Math.round(x.area) === 210000)) }, /SLOT/)).toEqual([['SLOT_8_W6', 50, 0, 200, 8]]);
    expect([over, dxf.layers.filter((l) => l.startsWith('SLOT'))]).toEqual([true, ['SLOT_4_W6']]);
    const at = dxf.rings.filter((x) => x.layer === 'OUTLINE').map((x) => x.pts!).find((p) => Math.abs(Math.max(...p.map((q) => q[0])) - Math.min(...p.map((q) => q[0])) - 700) < 0.01)!;
    const [x0, y0] = [Math.min(...at.map((q) => q[0])), Math.min(...at.map((q) => q[1]))];
    const slot = dxf.rings.find((x) => x.layer === 'SLOT_4_W6')!.pts!;
    expect([Math.min(...slot.map((q) => q[0])) - x0, Math.max(...slot.map((q) => q[0])) - x0, Math.min(...slot.map((q) => q[1])) - y0, Math.max(...slot.map((q) => q[1])) - y0].map((v) => Math.round(v))).toEqual([500, 650, 0, 8]);
  });
  it('한 그룹 안의 떨어진 판과 그룹에 넣지 않은 판에서도 같다', () => {
    const e = carved([500, 300, 18], BITES);
    const b = board(rect(200, 100), 18, []);
    const three = join([e, [0, 0, 0]], [b, [0, 500, 0]], [e, [0, 900, 0]]);
    for (const of of [vffOf, mfcOf]) {
      expect(make(model([['가', three]]), of).list.rows.map((x) => [x.count, brief(x.slots)])).toEqual([[2, SAID], [1, []]]);
      expect(make({ ...model([]), root: { ...three } }, of).list.rows.map((x) => [x.count, brief(x.slots)])).toEqual([[2, SAID], [1, []]]);
    }
  });
});

describe('566차 한 줄에 겹친 변의 짝', () => {
  /** 한 점에서 n방향으로 뻗은 곧은 줄: 한쪽 면은 한 변으로, 맞은편 두 면은 가운데 점에서 나눈 두 변으로 적었다 */
  const fan = (n: number): ReturnType<typeof netOf> => {
    const tris: V[][] = [];
    for (let i = 0; i < n; i++) {
      // 고르게 흩은 방향(황금각)
      const t = i * 2.399963;
      const z = 1 - (2 * (i + 0.5)) / n;
      const r = Math.sqrt(1 - z * z);
      const u: V = [r * Math.cos(t), r * Math.sin(t), z];
      const w: V = [-Math.sin(t), Math.cos(t), 0];
      const [mid, end] = [100 + i, 300 + 2 * i].map((l) => u.map((x) => x * l) as V) as [V, V];
      const side = (k: number): V => u.map((x, j) => x * 200 + w[j]! * k) as V;
      tris.push([[0, 0, 0], end, side(2)], [[0, 0, 0], mid, side(-2)], [mid, end, side(-2)]);
    }
    const faces = { byNode: new Map([[0, tris.map((_, f) => f)]]), start: tris.map(() => 0), count: tris.map(() => 1), item: tris, tri: (x: V[]) => x } as unknown as Faces;
    return netOf(faces, new Map(), 0, 0.01);
  };
  it.each([3, 40, 400])('한 점에 줄 %i개가 모여도 나눈 변마다 두 면이 짝이고 짝을 잘못 짓지 않는다', (n) => {
    const { at, weld } = fan(n);
    const twice = [...at].filter(([, l]) => l.length === 2).map(([k]) => k);
    const o = weld.id([0, 0, 0]);
    // 줄마다 가운데까지와 그 뒤, 그리고 나눈 두 면이 함께 쓰는 변
    expect(twice).toHaveLength(3 * n);
    expect(twice.filter((k) => k % 0x4000000 === o || Math.floor(k / 0x4000000) === o)).toHaveLength(n);
    expect([...at.values()].every((l) => l.length < 3)).toBe(true);
  });
});
