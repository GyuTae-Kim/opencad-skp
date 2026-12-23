/**
 * 566차: 재단 배치에서 묶음(두께·재질)마다 다른 원판(src/convert/nest.ts · nestdxf.ts). 배치가 맞는지는 배치 코드와 따로 만든 셈(tests/nestcheck.ts)으로 묶음마다 그 묶음의 원판에 견준다.
 * (ㄱ) 묶음: 열쇠는 다시 찾아도 같고, 따로 주지 않은 값은 모두의 값을 따른다
 * (ㄴ) 조건을 풀어 주면(돌려도 됨 · 그 묶음의 원판을 더 크게) 장수가 늘지 않는다. 똑같은 부품만이면 바둑판보다 많이 들지 않는다
 * (ㄷ) 폭이 길이보다 긴 원판
 * (ㄹ) DXF: 원판마다 제 크기의 테두리, 서로 겹치지 않음
 */
import { describe, expect, it } from 'vitest';
import type { PlateRow } from '../../src/app/protocol';
import { nestLots, nestSteps, type NestBoard, type NestPlan, type NestSetup } from '../../src/convert/nest';
import { nestDxfSteps } from '../../src/convert/nestdxf';
import { readDxf } from '../dxfread';
import { faults, guillotine, sawn, type Box } from '../nestcheck';

type Own = Record<number, Partial<NestBoard>>;
const row = (l: number, w: number, t = 18, count = 1, mats: string[] = []): PlateRow => ({ names: [`${l}x${w}`], count, size: [l, w, t], mats, edges: [], tags: [], nodes: [], holes: 0, depths: [] });
const board = (length: number, width: number, kerf = 4, trim = 10, turn = false): NestSetup => ({ length, width, kerf, trim, turn });
const run = <A>(g: Generator<void, A>): A => {
  for (;;) {
    const r = g.next();
    if (r.done) return r.value;
  }
};
/** own: 몇째 묶음에 어떤 원판 */
const nest = (rows: PlateRow[], setup: NestSetup, own: Own = {}): NestPlan => {
  const lots = nestLots(rows);
  return run(nestSteps(rows, setup, new Map(Object.entries(own).map(([k, b]) => [lots[+k]!.key, b]))));
};
/** 묶음마다 제 원판에서 살핀다. 살핀 부품 수 */
function check(rows: PlateRow[], plan: NestPlan, setup: NestSetup, own: Own = {}): number {
  const count = rows.map(() => 0);
  nestLots(rows).forEach(({ rows: lot }, k) => {
    const b = { ...setup, ...own[k] };
    const g = plan.groups.find((x) => x.sheets.some((s) => s.pieces.some((p) => lot.includes(p.row))));
    for (const s of g?.sheets ?? []) {
      expect([faults(s.pieces, b), guillotine(s.pieces, b.kerf), sawn(s.pieces, s.cuts, b)]).toEqual([[], true, []]);
      for (const p of s.pieces) {
        const [l, w] = rows[p.row]!.size;
        expect([lot.includes(p.row), p.dx, p.dy, p.turned && !b.turn]).toEqual([true, ...(p.turned ? [w, l] : [l, w]), false]);
        count[p.row]!++;
      }
    }
    if (g) expect(g.board).toEqual({ length: b.length, width: b.width, turn: b.turn });
    for (const x of plan.left.filter((y) => lot.includes(y.row))) {
      const [l, w] = rows[x.row]!.size;
      const [L, W] = [b.length - 2 * b.trim, b.width - 2 * b.trim];
      expect([(l <= L && w <= W) || (b.turn && w <= L && l <= W), x.board.length, x.board.width]).toEqual([false, b.length, b.width]);
      count[x.row]! += x.count;
    }
  });
  expect(count).toEqual(rows.map((r) => r.count));
  const all = plan.groups.flatMap((g) => g.sheets.map((s) => [s.area, g.board.length * g.board.width]));
  expect([plan.sheets, plan.share]).toEqual([all.length, all.length ? expect.closeTo(all.reduce((s, x) => s + x[0]!, 0) / all.reduce((s, x) => s + x[1]!, 0), 9) : 0]);
  return plan.count;
}
const each = (p: NestPlan): number[][] => p.groups.map((g) => g.sheets.map((s) => s.pieces.length));

describe('566차: 묶음마다 다른 원판', () => {
  const rows = [row(700, 500, 18, 4, ['참나무']), row(700, 500, 6, 4, ['참나무']), row(600, 300, 18, 1, ['흰색', '참나무']), row(500, 300, 18.05, 1, ['참나무', '흰색'])];
  it('두께와 재질이 같은 줄끼리이고, 열쇠는 줄의 차례와 앞뒤 재질의 차례에 달려 있지 않다', () => {
    const lots = nestLots(rows);
    expect(lots.map((l) => [l.rows, l.thick, l.mats])).toEqual([[[0], 18, ['참나무']], [[1], 6, ['참나무']], [[2, 3], 18, ['흰색', '참나무']]]);
    expect(new Set(lots.map((l) => l.key)).size).toBe(3);
    const back = nestLots([...rows].reverse());
    expect(back.map((l) => l.key).sort()).toEqual(lots.map((l) => l.key).sort());
    // 0.1 mm 넘게 다르면 다른 묶음이고 열쇠도 다르다
    expect(new Set(nestLots([18, 17.89, 17.78, 17.67].map((t) => row(1, 1, t))).map((l) => l.key)).size).toBe(4);
  });
  it('따로 준 묶음만 제 원판을 쓰고, 주지 않은 값은 모두의 값을 따른다', () => {
    const setup = board(2440, 1220);
    const all = nest(rows, setup);
    expect([all.own, each(all)]).toEqual([false, [[4], [4], [2]]]);
    check(rows, all, setup);
    // 6 mm만 1500 × 1000: 700 × 500은 둘씩 한 줄(가로 1404, 세로 500) — 세로로는 1004가 필요해 한 줄뿐
    const own = { 1: { length: 1500, width: 1000 } };
    const one = nest(rows, setup, own);
    expect([one.own, each(one), one.groups.map((g) => [g.board.length, g.board.width, g.board.turn])]).toEqual([true, [[4], [2, 2], [2]], [[2440, 1220, false], [1500, 1000, false], [2440, 1220, false]]]);
    check(rows, one, setup, own);
    // 폭만, 돌림만
    const some = { 0: { width: 520 }, 2: { turn: true } };
    const part = nest(rows, setup, some);
    expect(part.groups.map((g) => Object.values(g.board))).toEqual([[2440, 520, false], [2440, 1220, false], [2440, 1220, true]]);
    check(rows, part, setup, some);
    // 앉히지 못한 줄에는 그 묶음의 원판이 붙는다
    const small = { 1: { length: 600 } };
    const left = nest(rows, setup, small);
    expect(left.left).toEqual([{ row: 1, count: 4, why: 'grain', board: { length: 600, width: 1220, turn: false } }]);
    check(rows, left, setup, small);
  });
  it('폭이 길이보다 긴 원판: 결은 짧은 쪽인 길이 방향이다', () => {
    // 1220 × 2440: 1200 × 600 넷은 위로 쌓는다(4 × 600 + 3 × 4 = 2412)
    const four = [row(1200, 600, 18, 4)];
    const setup = board(1220, 2440);
    const p = nest(four, setup);
    expect([each(p), p.groups[0]!.sheets[0]!.pieces.map((x) => [x.x, x.y, x.dx, x.dy]).sort((a, b) => a[1]! - b[1]!)]).toEqual([[[4]], [0, 1, 2, 3].map((k) => [10, 10 + 604 * k, 1200, 600])]);
    check(four, p, setup);
    // 긴 쪽이 1300인 것은 결을 지키면 들지 않고, 돌려도 되면 든다
    const long = [row(1300, 590, 18, 2)];
    expect(nest(long, setup).left).toMatchObject([{ row: 0, count: 2, why: 'grain' }]);
    const turned = nest(long, { ...setup, turn: true });
    expect([each(turned), turned.groups[0]!.sheets[0]!.pieces.every((x) => x.turned)]).toEqual([[[2]], true]);
    check(long, turned, { ...setup, turn: true });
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

describe('566차: 무작위 배치', () => {
  const parts = (r: () => number, thick: number): PlateRow[] =>
    Array.from({ length: 2 + Math.floor(7 * r()) }, () => {
      const [a, b] = [10 * Math.round(20 + 180 * r()), 10 * Math.round(10 + 80 * r())];
      return row(Math.max(a, b), Math.min(a, b), thick, 1 + Math.floor(9 * r()));
    });
  it('묶음마다 원판을 바꿔 가며 앉힌 것이 모두 맞다', () => {
    const r = dice(566);
    let pieces = 0, kinds = 0;
    for (let k = 0; k < 60; k++) {
      const setup = board(Math.round(1500 + 1000 * r()), Math.round(800 + 1800 * r()), [0, 3.2, 4][k % 3]!, [0, 10][k % 2]!, k % 4 === 1);
      const rows = [18, 9, 6].flatMap((t) => parts(r, t));
      const own: Own = { 1: { length: Math.round(900 + 2200 * r()), ...(k % 3 ? { width: Math.round(700 + 2200 * r()) } : {}) }, 2: { turn: k % 2 === 0 } };
      const plan = nest(rows, setup, own);
      pieces += check(rows, plan, setup, own);
      kinds += new Set(plan.groups.map((g) => JSON.stringify(g.board))).size;
    }
    expect(pieces).toBeGreaterThan(3000);
    expect(kinds).toBeGreaterThan(120);
  });
  it('묶음의 원판을 모두의 것보다 크게 하거나 돌려도 되게 했다고 장수가 늘지 않는다', () => {
    const r = dice(5661);
    let pairs = 0, fewer = 0, cut = 0;
    for (let k = 0; k < 150; k++) {
      const setup = board(2440, 1220, 4, 10, k % 2 === 1);
      const rows = parts(r, 18);
      const base = nest(rows, setup);
      for (const more of [{ length: 2500 }, { width: 1250 }, { length: 2750, width: 1525 }, { turn: true }]) {
        const plan = nest(rows, setup, { 0: more });
        if (plan.left.length < base.left.length) continue;
        check(rows, plan, setup, { 0: more });
        expect(plan.sheets, `${k} ${JSON.stringify([more, rows.map((x) => [...x.size, x.count])])}`).toBeLessThanOrEqual(base.sheets);
        pairs++;
        if (plan.sheets < base.sheets) fewer++;
        // 모두의 원판만큼 먼저 잘라 낸 배치를 고른 때
        if (plan.groups.some((g) => g.sheets.some((s) => s.cuts.some(([x0, y0, x1, y1]) => x0 === x1 && x0 === 2430 && y0 === 10 && y1 === g.board.width - 10)))) cut++;
      }
    }
    expect(pairs).toBeGreaterThan(500);
    expect(fewer).toBeGreaterThan(50);
    expect(cut).toBeGreaterThan(0);
  });
  it('똑같은 부품만이면 바둑판으로 놓은 것보다 많이 들지 않는다', () => {
    const r = dice(5662);
    let seen = 0;
    for (let k = 0; k < 200; k++) {
      const [a, b] = [100 + Math.floor(1100 * r()), 50 + Math.floor(550 * r())];
      const [l, w] = [Math.max(a, b), Math.min(a, b)];
      const [L, W, turn] = [k % 3 ? 2440 : 1220, k % 3 ? 1220 : 2440, k % 2 === 1];
      const grid = (x: number, y: number): number => Math.floor((L - 20 + 4) / (x + 4)) * Math.floor((W - 20 + 4) / (y + 4));
      const per = turn ? Math.max(grid(l, w), grid(w, l)) : grid(l, w);
      if (!per) continue;
      const rows = [row(l, w, 18, 2 * per)];
      expect(nest(rows, board(L, W, 4, 10, turn)).sheets, `${l}×${w} ${turn}`).toBeLessThanOrEqual(2);
      seen++;
    }
    expect(seen).toBeGreaterThan(190);
  });
});

describe('566차: 배치 DXF', () => {
  it('원판마다 제 크기의 테두리를 겹치지 않게 놓고, 부품은 제 원판 안에 있다', () => {
    const rows = [row(700, 500, 18, 7), row(400, 300, 6, 9)];
    const setup = board(2440, 1220);
    const own = { 1: { length: 1000, width: 1500 } };
    const plan = nest(rows, setup, own);
    check(rows, plan, setup, own);
    expect(plan.groups.map((g) => g.sheets.length)).toEqual([2, 2]);
    const shape = (l: number, w: number) => [{ layer: 'OUTLINE', segs: ([[0, 0], [l, 0], [l, w], [0, w]] as [number, number][]).map((a, i, all) => ({ kind: 'line' as const, a, b: all[(i + 1) % 4]! })) }];
    const dxf = readDxf(run(nestDxfSteps(plan, [shape(700, 500), shape(400, 300)], rows.map((x) => x.size), 'mm', { names: ['가', '나'], sheet: (no) => `${no}` })));
    const box = (layer: string): Box[] => dxf.rings.filter((x) => x.layer === layer).map(({ pts }) => {
      const [x, y] = [0, 1].map((c) => Math.min(...pts!.map((p) => p[c as 0])));
      return { x: x!, y: y!, dx: Math.max(...pts!.map((p) => p[0])) - x!, dy: Math.max(...pts!.map((p) => p[1])) - y! };
    });
    const [sheets, outlines] = [box('SHEET'), box('OUTLINE')];
    expect(sheets.map((s) => [Math.round(s.dx), Math.round(s.dy)]).sort()).toEqual([[1000, 1500], [1000, 1500], [2440, 1220], [2440, 1220]]);
    // 원판끼리는 떨어져 있다
    expect(faults(sheets, { length: 1e6, width: 1e6, kerf: 1, trim: -1e6 })).toEqual([]);
    const inside = outlines.map((o) => sheets.filter((s) => o.x >= s.x + 9.9 && o.y >= s.y + 9.9 && o.x + o.dx <= s.x + s.dx - 9.9 && o.y + o.dy <= s.y + s.dy - 9.9).map((s) => Math.round(s.dx)));
    expect(inside.map((x, i) => [x.length, x[0] === (Math.round(outlines[i]!.dx) === 700 ? 2440 : 1000)])).toEqual(outlines.map(() => [1, true]));
    expect(outlines).toHaveLength(16);
  });
});
