/**
 * 565차: 재단 배치(src/convert/nest.ts · nestdxf.ts). 배치가 맞는지는 배치 코드와 따로 만든 셈(tests/nestcheck.ts)으로 본다: 겹치지 않음(톱날 폭까지) · 원판 안 · 수가 같음 · 결 · 끝까지 자를 수 있음.
 * (ㄱ) 손으로 답을 아는 꼴: 꼭 맞는 넷, 톱날 폭 때문에 셋만 드는 것, 톱날 폭까지 꼭 맞는 넷, 가장자리 여유, 결과 돌리기, 너무 큰 것
 * (ㄴ) 묶음: 두께와 재질, 앞뒤 재질이 뒤바뀐 것
 * (ㄷ) 무작위: 원판·톱날·여유·부품을 바꿔 가며
 * (ㄹ) 셈의 양이 부품 수의 제곱으로 늘지 않는다
 * (ㅁ) DXF: 실제 해석과 판 부품 셈을 거친 모형으로 — 원판 테두리의 도면층, 부품의 자리와 넓이, 돌린 것과 뒤집은 것
 */
import { describe, expect, it } from 'vitest';
import { createDoc } from '../../src/app/doc';
import { exportScope } from '../../src/app/exportparts';
import type { MeshResult, PlateList, PlateLoop, PlateRow } from '../../src/app/protocol';
import { nestSteps, type NestPlan, type NestSetup } from '../../src/convert/nest';
import { nestDxfSteps } from '../../src/convert/nestdxf';
import { sceneToPlates } from '../../src/convert/platesjob';
import { skpToScene } from '../../src/index';
import { readDxf, type DxfFile } from '../dxfread';
import { faults, guillotine, sawn, type Box } from '../nestcheck';
import { board as solid, join, MIRROR, rect, spin, T, type P2 } from '../plateents';
import { vffOf, type Ents, type Model } from '../twowriters';

const row = (l: number, w: number, count = 1, o: Partial<PlateRow> = {}): PlateRow => ({ names: [`${l}x${w}`], count, size: [l, w, 18], mats: [], edges: [], tags: [], nodes: [], holes: 0, depths: [], ...o });
const board = (length: number, width: number, kerf = 0, trim = 0, turn = false): NestSetup => ({ length, width, kerf, trim, turn });
function nest(rows: PlateRow[], setup: NestSetup): NestPlan & { steps: number } {
  const steps = nestSteps(rows, setup);
  for (let n = 0; ; n++) {
    const r = steps.next();
    if (r.done) return { ...r.value, steps: n };
  }
}
/** 따로 만든 셈으로 살핀다. 살핀 부품 수를 돌려준다 */
function check(rows: PlateRow[], plan: NestPlan): number {
  const { setup } = plan;
  const count = rows.map(() => 0);
  let area = 0, sheets = 0;
  for (const g of plan.groups) {
    const kinds = new Set<string>();
    for (const s of g.sheets) {
      sheets++;
      expect(s.pieces.length).toBeGreaterThan(0);
      expect(faults(s.pieces, setup)).toEqual([]);
      expect(guillotine(s.pieces, setup.kerf)).toBe(true);
      expect(sawn(s.pieces, s.cuts, setup)).toEqual([]);
      for (const p of s.pieces) {
        const { size: [l, w, t], mats } = rows[p.row]!;
        count[p.row]!++;
        area += p.dx * p.dy;
        kinds.add([...mats].sort().join());
        expect([p.dx, p.dy, Math.abs(t - g.thick) < 0.11]).toEqual(p.turned ? [w, l, true] : [l, w, true]);
        if (!setup.turn) expect(p.turned).toBe(false);
      }
    }
    expect(kinds.size).toBe(1);
  }
  for (const { row: i, count: n } of plan.left) {
    const [l, w] = rows[i]!.size;
    const [L, W] = [setup.length - 2 * setup.trim, setup.width - 2 * setup.trim];
    expect((l <= L && w <= W) || (setup.turn && w <= L && l <= W)).toBe(false);
    count[i]! += n;
  }
  expect(count).toEqual(rows.map((r) => r.count));
  expect([plan.sheets, plan.count]).toEqual([sheets, count.reduce((a, b) => a + b, 0) - plan.left.reduce((a, b) => a + b.count, 0)]);
  if (sheets) expect(plan.share).toBeCloseTo(area / (sheets * setup.length * setup.width), 9);
  return plan.count;
}
/** 장마다 든 부품 수 */
const each = (p: NestPlan): number[][] => p.groups.map((g) => g.sheets.map((s) => s.pieces.length));

describe('565차 재단 배치 — 손으로 답을 아는 꼴', () => {
  it('꼭 맞는 넷은 한 장, 톱날 폭이 있으면 셋만 들고, 톱날 폭까지 꼭 맞으면 다시 넷이다', () => {
    const four = [row(1220, 610, 4)];
    const tight = nest(four, board(2440, 1220));
    expect([each(tight), tight.share, tight.left]).toEqual([[[4]], 1, []]);
    expect(check(four, tight)).toBe(4);
    const strips = [row(500, 250, 4)];
    expect(each(nest(strips, board(500, 1000)))).toEqual([[4]]);
    const sawed = nest(strips, board(500, 1000, 4));
    expect(each(sawed)).toEqual([[3, 1]]);
    check(strips, sawed);
    // 4 × 247 + 3 × 4 = 1000
    const exact = [row(500, 247, 4)];
    const plan = nest(exact, board(500, 1000, 4));
    expect(each(plan)).toEqual([[4]]);
    check(exact, plan);
    // 반올림한 끝자리만큼 넘는 것은 같은 것으로 본다
    expect(each(nest([row(500.002, 247.001, 4)], board(500, 1000, 4)))).toEqual([[4]]);
    expect(each(nest([row(500, 247.1, 4)], board(500, 1000, 4)))).toEqual([[3, 1]]);
  });
  it('가장자리 여유는 네 변에서 뺀다', () => {
    const strips = [row(500, 247, 4)];
    const plan = nest(strips, board(520, 1020, 4, 10));
    expect(each(plan)).toEqual([[4]]);
    check(strips, plan);
    expect(plan.share).toBeCloseTo((4 * 500 * 247) / (520 * 1020), 9);
    expect(nest(strips, board(519, 1020, 4, 10)).left).toMatchObject([{ row: 0, count: 4, why: 'grain' }]);
  });
  it('돌려도 되게 했다고 장수가 늘지 않는다', () => {
    // 고르는 법이 어림이라, 돌리는 배치만 해 보면 47장이 50장이 되던 꼴(리드 검토)
    const sizes: [number, number, number][] = [[1320, 800, 12], [1610, 780, 12], [740, 290, 7], [1510, 720, 11], [2170, 970, 12], [2130, 320, 9], [1090, 980, 10]];
    const rows = sizes.map(([l, w, n]) => row(l, w, n));
    const [kept, free] = [false, true].map((turn) => nest(rows, board(2440, 1220, 4, 10, turn)));
    check(rows, kept!);
    check(rows, free!);
    expect(kept!.left).toEqual([]);
    expect(free!.sheets).toBeLessThanOrEqual(kept!.sheets);
    // 돌려야만 드는 것(폭이 원판보다 좁은 쪽으로만 드는 것)이 섞여도 모두 앉히고 돌렸다고 적는다
    const tall = [row(1100, 300, 3), row(600, 400, 5)];
    const p = nest(tall, board(1000, 1220, 4, 10, true));
    check(tall, p);
    expect(p.left).toEqual([]);
    expect(p.groups[0]!.sheets.flatMap((x) => x.pieces.filter((y) => y.row === 0).map((y) => [y.turned, y.dx, y.dy]))).toEqual([[true, 300, 1100], [true, 300, 1100], [true, 300, 1100]]);
  });
  it('결을 지키면 돌리지 않고, 돌려도 되면 돌려 앉힌다. 어느 쪽으로도 들지 않는 것은 까닭과 함께 남긴다', () => {
    const rows = [row(1200, 300, 2), row(900, 600), row(1400, 100, 3)];
    const keep = nest(rows, board(1000, 1300, 4));
    expect(keep.left).toMatchObject([{ row: 0, count: 2, why: 'grain' }, { row: 2, count: 3, why: 'big' }]);
    check(rows, keep);
    const turn = nest(rows, board(1000, 1300, 4, 0, true));
    expect(turn.left).toMatchObject([{ row: 2, count: 3, why: 'big' }]);
    expect(turn.groups[0]!.sheets.flatMap((s) => s.pieces).filter((p) => p.row === 0).map((p) => p.turned)).toEqual([true, true]);
    check(rows, turn);
    // 돌려야만 한 장에 드는 것: 600 × 400 넷과 1200 × 400 하나
    const mix = [row(600, 400, 4), row(1200, 400)];
    expect(each(nest(mix, board(1200, 1200, 0, 0, true)))).toEqual([[5]]);
    // 아무것도 들지 않으면 원판이 없다
    expect([nest([row(3000, 100)], board(2440, 1220)).sheets, nest([], board(2440, 1220)).share]).toEqual([0, 0]);
  });
  it('남는 자리에 작은 것을 끼운다', () => {
    // 큰 것 하나 옆의 긴 띠에 작은 넷
    const rows = [row(1000, 700), row(240, 290, 4)];
    const plan = nest(rows, board(1000, 1000, 10));
    expect(each(plan)).toEqual([[5]]);
    check(rows, plan);
  });
});

describe('565차 재단 배치 — 묶음', () => {
  it('두께와 재질이 같은 것끼리만 한 원판에 앉힌다', () => {
    const at = (t: number, mats: string[], n = 1): PlateRow => row(300, 200, n, { size: [300, 200, t], mats });
    const rows = [at(18.05, ['참나무']), at(18, ['참나무'], 2), at(18, ['흰색']), at(18, []), at(9, ['참나무'])];
    const plan = nest(rows, board(2440, 1220, 4, 10));
    expect(plan.groups.map((g) => [g.thick, g.mats, g.sheets.map((s) => s.pieces.map((p) => p.row).sort())])).toEqual([
      [18.05, ['참나무'], [[0, 1, 1]]],
      [18, ['흰색'], [[2]]],
      [18, [], [[3]]],
      [9, ['참나무'], [[4]]],
    ]);
    check(rows, plan);
  });
  it('앞뒤 재질이 뒤바뀐 판은 같은 원판에 뒤집어 놓고, 위로 올 쪽은 깎을 홈이 있는 부품이 정한다', () => {
    const at = (mats: string[], n: number, depths: number[] = []): PlateRow => row(300, 200, n, { mats, depths });
    const over = (...rows: PlateRow[]): unknown => nest(rows, board(2440, 1220, 4, 10)).groups.map((g) => [g.mats, g.sheets.length, [...g.over]]);
    expect(over(at(['참나무', '흰색'], 3), at(['흰색', '참나무'], 1))).toEqual([[['참나무', '흰색'], 1, [1]]]);
    expect(over(at(['참나무', '흰색'], 3), at(['흰색', '참나무'], 1, [8]))).toEqual([[['흰색', '참나무'], 1, [0]]]);
    expect(over(at(['참나무'], 1), at(['참나무'], 1, [8]))).toEqual([[['참나무'], 1, []]]);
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

describe('565차 재단 배치 — 무작위', () => {
  it('원판·톱날·여유·부품을 바꿔 가며 앉힌 것이 모두 맞다', () => {
    const r = dice(565);
    const seen = new Set<string>();
    let pieces = 0, turned = 0, left = 0, sheets = 0, bound = 0;
    for (let k = 0; k < 160; k++) {
      const turn = k % 2 === 1;
      const setup = board(Math.round(1000 + 2000 * r()), Math.round(600 + 900 * r()), [0, 3.2, 4][k % 3]!, [0, 10, 12.7][(k >> 1) % 3]!, turn);
      const rows = Array.from({ length: 1 + Math.floor(12 * r()) }, () => {
        const [a, b] = [+(60 + 1300 * r() ** 2).toFixed(3), +(40 + 900 * r() ** 2).toFixed(3)];
        return row(Math.max(a, b), Math.min(a, b), 1 + Math.floor(5 * r()), { size: [Math.max(a, b), Math.min(a, b), r() < 0.5 ? 18 : 9], mats: r() < 0.3 ? ['참나무'] : [] });
      });
      const plan = nest(rows, setup);
      pieces += check(rows, plan);
      seen.add(JSON.stringify([setup, rows.map((x) => x.size)]));
      turned += plan.groups.flatMap((g) => g.sheets.flatMap((s) => s.pieces)).filter((p) => p.turned).length;
      left += plan.left.length;
      sheets += plan.sheets;
      const usable = (setup.length - 2 * setup.trim) * (setup.width - 2 * setup.trim);
      bound += plan.groups.reduce((n, g) => n + Math.ceil(g.sheets.reduce((s, x) => s + x.area, 0) / usable), 0);
    }
    expect([seen.size, pieces, turned > 100, left > 10]).toEqual([160, expect.any(Number), true, true]);
    expect(pieces).toBeGreaterThan(2000);
    // 넓이만으로 센 밑값(닿을 수 없을 때가 많다)과 견줘 크게 헤프지 않다
    expect(sheets / bound).toBeLessThan(1.25);
  });
  it('셈의 양은 부품 수에 비례한다', () => {
    const r = dice(7);
    const make = (n: number): PlateRow[] => Array.from({ length: n }, () => row(+(200 + 500 * r()).toFixed(1), +(50 + 140 * r()).toFixed(1)));
    const [a, b] = [make(400), make(1600)].map((rows) => {
      const plan = nest(rows, board(2440, 1220, 4, 10, true));
      expect(plan.count).toBe(rows.length);
      return plan.steps;
    });
    // 한 걸음이 빈 자리 256곳이다: 부품이 네 배면 걸음도 네 배쯤
    expect(b! / a!).toBeGreaterThan(3);
    expect(b! / a!).toBeLessThan(5);
  });
});

// ───────────────────────── (ㅁ) DXF ─────────────────────────

const comp = (name: string, ents: Ents): NonNullable<Model['defs']>[number] => ({ name, kind: 'component', ents });
const put = (def: number, m: number[]): NonNullable<Ents['insts']>[number] => ({ kind: 'component', def, m });
function plates(m: Model): MeshResult & { list: PlateList; dxf: DxfFile } {
  const bytes = vffOf(m);
  const d = createDoc('m.skp', bytes.length, { scene: skpToScene(bytes, { name: 'm.skp', outline: true, extras: true, smooth: true }), ms: 1 });
  const r = sceneToPlates(d.scene, 'm.skp', { ...exportScope(d, { sel: null, pictures: false, edges: false }), plates: { label: '{0} · {1}', guess: false } });
  return { ...r, list: r.plates as PlateList, dxf: readDxf(new TextDecoder().decode(r.data)) };
}
function drawn(r: ReturnType<typeof plates>, setup: NestSetup): { plan: NestPlan; dxf: DxfFile } {
  const plan = nest(r.list.rows, setup);
  check(r.list.rows, plan);
  const steps = nestDxfSteps(plan, r.shapes!, r.list.rows.map((x) => x.size), r.list.unit, { names: r.list.rows.map((x) => x.names[0]!), sheet: (no, g) => `${no}장 묶음 ${g}` });
  for (;;) {
    const x = steps.next();
    if (x.done) return { plan, dxf: readDxf(x.value) };
  }
}
const boxOf = (pts: readonly P2[]): Box => {
  const [xs, ys] = [pts.map((p) => p[0]), pts.map((p) => p[1])];
  const [x, y] = [Math.min(...xs), Math.min(...ys)];
  return { x, y, dx: Math.max(...xs) - x, dy: Math.max(...ys) - y };
};
const ring = (d: DxfFile, layer: string): Box[] => d.rings.filter((x) => x.layer === layer).map((x) => boxOf(x.pts!));
const within = (p: Box, b: Box): boolean => p.x > b.x - 0.01 && p.y > b.y - 0.01 && p.x + p.dx < b.x + b.dx + 0.01 && p.y + p.dy < b.y + b.dy + 0.01;
const rel = (p: Box, b: Box): Box => ({ ...p, x: p.x - b.x, y: p.y - b.y });

describe('565차 배치 DXF', () => {
  // 모퉁이를 비스듬히 자른 옆판: 좌우를 바꾼 것과 구별된다. 앞면(참나무)에 네모 홈, 아래 변에 앞면에서 5 mm인 옆면 구멍
  const cut: P2[] = [[0, 0], [700, 0], [700, 300], [150, 300], [0, 200]];
  const MODEL: Model = {
    options: [['UnitsOptions', [['LengthUnit', { i32: 2 }]]]],
    materials: [{ name: '참나무', rgb: [190, 140, 90] }, { name: '흰색', rgb: [250, 250, 250] }],
    defs: [
      comp('홈판', solid(rect(500, 200), 18, [], { pocket: { box: [100, 50, 200, 100], depth: 8 }, mat: [0, 1, 0] })),
      comp('옆판', solid(cut, 18, [{ edge: 0, at: 100, z: 13, r: 4, depth: 30 }], { mat: [1, 0, 0] })),
      comp('선반', solid(rect(900, 250), 18, [], { mat: [0, 0, 0] })),
    ],
    root: { insts: [put(0, T(spin(0))), put(0, T(spin(33), 2000, 500, 40)), put(1, T(spin(0), 0, 2000)), put(2, T(spin(90), 4000)), put(2, T(MIRROR, 6000)), put(2, T(spin(210), 8000, 100, 9))] },
  };
  it('원판 테두리는 SHEET 도면층에, 부품은 그 안에 서로 떨어져 놓이고 넓이가 목록의 DXF와 같다', () => {
    const r = plates(MODEL);
    expect(r.list.rows.map((x) => [x.names[0], x.count, x.mats])).toEqual([['선반', 3, ['참나무']], ['홈판', 2, ['참나무', '흰색']], ['옆판', 1, ['흰색', '참나무']]]);
    const setup = board(1000, 620, 4, 10, false);
    const { plan, dxf } = drawn(r, setup);
    expect([plan.sheets, plan.left]).toEqual([4, []]);
    const sheets = ring(dxf, 'SHEET');
    expect(sheets.map((s) => [Math.round(s.dx), Math.round(s.dy)])).toEqual(Array(4).fill([1000, 620]));
    sheets.forEach((s, i) => sheets.forEach((t, j) => i < j && expect(Math.max(t.x - s.x - s.dx, s.x - t.x - t.dx, t.y - s.y - s.dy, s.y - t.y - t.dy)).toBeGreaterThan(0)));
    const parts = ring(dxf, 'OUTLINE');
    expect(parts).toHaveLength(6);
    const by = sheets.map((s) => parts.filter((p) => within(p, s)).map((p) => rel(p, s)));
    expect(by.reduce((n, l) => n + l.length, 0)).toBe(6);
    for (const l of by) expect(faults(l, setup)).toEqual([]);
    const area = (d: DxfFile): number[] => d.rings.filter((x) => x.layer === 'OUTLINE').map((x) => Math.round(x.area)).sort((a, b) => a - b);
    expect(area(r.dxf)).toEqual([100000, 202500, 225000]);
    expect(area(dxf)).toEqual([100000, 100000, 202500, 225000, 225000, 225000]);
    // 부품과 원판의 글
    expect(dxf.texts.map((t) => t.text)).toEqual(expect.arrayContaining(['1장 묶음 0', '1. 선반', '2. 홈판', '3. 옆판']));
    expect(dxf.texts.every((t) => t.layer === 'TEXT')).toBe(true);
    expect(dxf.header.get('$INSUNITS')?.trim()).toBe('4');
  });
  it('앞뒤 재질이 뒤바뀐 부품은 좌우를 바꿔 뒤집고, 옆면 구멍의 거리와 홈의 앞뒤도 바뀐다', () => {
    const r = plates(MODEL);
    // 목록의 DXF에서 옆판은 흰색이 앞면이고 구멍은 앞면에서 5 mm
    expect(r.dxf.layers.filter((l) => /_/.test(l)).sort()).toEqual(['POCKET_8', 'SIDE_5']);
    const { plan, dxf } = drawn(r, board(2440, 1220, 4, 10));
    expect(plan.groups.map((g) => [g.mats, [...g.over]])).toEqual([[['참나무'], []], [['참나무', '흰색'], [2]]]);
    expect(dxf.layers.filter((l) => /_/.test(l)).sort()).toEqual(['POCKET_8', 'SIDE_13']);
    const shape = (d: DxfFile): { pts: P2[]; hole: Box } => {
      const o = d.rings.find((x) => x.layer === 'OUTLINE' && Math.round(x.area) === 202500)!;
      const b = boxOf(o.pts!);
      return { pts: o.pts!.map(([x, y]): P2 => [Math.round(x - b.x), Math.round(y - b.y)]), hole: rel(boxOf(d.rings.find((x) => x.layer.startsWith('SIDE'))!.pts!), b) };
    };
    const [flat, over] = [shape(r.dxf), shape(dxf)];
    const key = (l: P2[]): string[] => l.map((p) => p.join()).sort();
    expect(key(over.pts)).toEqual(key(flat.pts.map(([x, y]) => [700 - x, y])));
    expect(key(over.pts)).not.toEqual(key(flat.pts));
    expect(over.hole.x).toBeCloseTo(700 - flat.hole.x - flat.hole.dx, 2);
    expect(over.hole.y).toBeCloseTo(flat.hole.y, 2);
  });
  it('둥근 모퉁이의 호는 뒤집고 돌려도 곧은 변과 꼭 이어진다', () => {
    // 100 × 60, 오른쪽 위 모퉁이만 반지름 20
    const loop = { layer: 'OUTLINE', segs: [{ kind: 'line', a: [0, 0], b: [100, 0] }, { kind: 'line', a: [100, 0], b: [100, 40] }, { kind: 'arc', c: [80, 40], r: 20, from: 0, to: Math.PI / 2 }, { kind: 'line', a: [80, 60], b: [0, 60] }, { kind: 'line', a: [0, 60], b: [0, 0] }] } satisfies PlateLoop;
    const corner = (over: boolean, turned: boolean): (number | string)[] => {
      const plan: NestPlan = { setup: board(400, 300), own: false, left: [], sheets: 1, count: 1, share: 0, groups: [{ board: board(400, 300), thick: 18, mats: [], over: new Set(over ? [0] : []), sheets: [{ cuts: [], area: 0, rest: [], pieces: [{ row: 0, x: 0, y: 0, dx: turned ? 60 : 100, dy: turned ? 100 : 60, turned }] }] }] };
      const steps = nestDxfSteps(plan, [[loop]], [[100, 60, 18]], 'mm', { names: ['가'], sheet: String });
      let x = steps.next();
      while (!x.done) x = steps.next();
      const d = readDxf(x.value);
      expect(d.gap).toBeLessThan(1e-9);
      expect(d.rings.find((r) => r.layer === 'OUTLINE')!.area).toBeCloseTo(5600 + 100 * Math.PI, 3);
      const [s] = ring(d, 'SHEET');
      const { c, from, to } = d.arcs[0]!;
      return [Math.round(c[0] - s!.x), Math.round(c[1] - s!.y), Math.round(from), Math.round(to) % 360];
    };
    expect([corner(false, false), corner(true, false), corner(false, true), corner(true, true)]).toEqual([[80, 40, 0, 90], [20, 40, 90, 180], [20, 80, 90, 180], [20, 20, 180, 270]]);
  });
  it('돌린 부품은 90° 돌린 모양이고 원·호와 홈도 함께 간다. 인치 모형은 인치로 적는다', () => {
    const r = plates({ ...MODEL, options: [['UnitsOptions', [['LengthUnit', { i32: 0 }]]]], defs: [comp('구멍판', join([solid(cut, 18, [], {}), [0, 0, 0]])), comp('홈판', MODEL.defs![0]!.ents)], root: { insts: [put(0, T(spin(20))), put(1, T(spin(0), 3000))] } });
    expect(r.list.unit).toBe('in');
    const setup = board(330, 1300, 4, 10, true);
    const { plan, dxf } = drawn(r, setup);
    expect(plan.groups.flatMap((g) => g.sheets.flatMap((s) => s.pieces.map((p) => p.turned)))).toEqual([true, true]);
    expect(dxf.header.get('$INSUNITS')?.trim()).toBe('1');
    const sheets = ring(dxf, 'SHEET');
    expect(sheets.map((s) => [+(s.dx * 25.4).toFixed(1), +(s.dy * 25.4).toFixed(1)])).toEqual(Array(plan.sheets).fill([330, 1300]));
    const parts = ring(dxf, 'OUTLINE');
    expect(parts.map((p) => [Math.round(p.dx * 25.4), Math.round(p.dy * 25.4)]).sort()).toEqual([[200, 500], [300, 700]]);
    const pocket = ring(dxf, dxf.layers.find((l) => l.startsWith('POCKET'))!)[0]!;
    expect([Math.round(pocket.dx * 25.4), Math.round(pocket.dy * 25.4)]).toEqual([50, 100]);
    expect(parts.some((p) => within(pocket, p))).toBe(true);
    // 반시계 90°: 목록의 (x, y)는 (폭 − y, x)로 간다
    const pts = (d: DxfFile): P2[] => {
      const o = d.rings.find((x) => x.layer === 'OUTLINE' && x.pts!.length === 5)!;
      const b = boxOf(o.pts!);
      return o.pts!.map(([x, y]) => [Math.round((x - b.x) * 25.4), Math.round((y - b.y) * 25.4)]);
    };
    const key = (l: P2[]): string[] => l.map((p) => p.join()).sort();
    expect(key(pts(dxf))).toEqual(key(pts(r.dxf).map(([x, y]) => [300 - y, x])));
  });
});
