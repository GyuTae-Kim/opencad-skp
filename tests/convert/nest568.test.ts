/**
 * 568차: 재단 배치에서 부품 줄마다 90° 돌려도 되게(src/convert/nest.ts). 배치가 맞는지는 배치 코드와 따로 만든 셈(tests/nestcheck.ts)으로 본다.
 * (ㄱ) 손으로 답을 아는 꼴: 풀어 준 줄만 돌리고, 결을 지키게 한 줄은 묶음이 돌려도 되어도 돌리지 않고, 까닭도 그 줄의 것이다
 * (ㄴ) 모두 같은 값으로 정한 것은 묶음에 준 것과 같은 배치다
 * (ㄷ) 무작위: 줄마다 결과 겹침을 살피고, 결을 지키던 줄을 풀어 주었다고 장수가 늘지 않는다
 * (ㄹ) 바로 앞의 배치: 하나씩 풀어 가도 장수가 늘지 않고, 조건이 달라졌으면 쓰지 않는다
 */
import { describe, expect, it } from 'vitest';
import type { PlateRow } from '../../src/app/protocol';
import { nestLots, nestSteps, type NestBoard, type NestPlan, type NestSetup } from '../../src/convert/nest';
import { faults, guillotine, sawn } from '../nestcheck';

const row = (l: number, w: number, count = 1, t = 18): PlateRow => ({ names: [`${l}x${w}`], count, size: [l, w, t], mats: [], edges: [], tags: [], nodes: [], holes: 0, depths: [] });
const board = (length: number, width: number, kerf = 4, trim = 10, turn = false): NestSetup => ({ length, width, kerf, trim, turn });
type Turns = Record<number, boolean>;
function nest(rows: PlateRow[], setup: NestSetup, turns: Turns = {}, own: Record<number, Partial<NestBoard>> = {}, last: NestPlan | null = null): NestPlan {
  const lots = nestLots(rows);
  const steps = nestSteps(rows, setup, new Map(Object.entries(own).map(([k, b]) => [lots[+k]!.key, b])), new Map(Object.entries(turns).map(([k, v]) => [+k, v])), last);
  for (;;) {
    const r = steps.next();
    if (r.done) return r.value;
  }
}
/** 줄마다 제 결로 살핀다. 돌린 부품 수 */
function check(rows: PlateRow[], plan: NestPlan, turns: Turns): number {
  const count = rows.map(() => 0);
  let turned = 0;
  for (const g of plan.groups)
    for (const s of g.sheets) {
      const b = { ...plan.setup, ...g.board };
      expect([faults(s.pieces, b), guillotine(s.pieces, b.kerf), sawn(s.pieces, s.cuts, b)]).toEqual([[], true, []]);
      for (const p of s.pieces) {
        const [l, w] = rows[p.row]!.size;
        const free = turns[p.row] ?? g.board.turn;
        expect([p.dx, p.dy, p.turned && !free]).toEqual([...(p.turned ? [w, l] : [l, w]), false]);
        count[p.row]!++;
        if (p.turned) turned++;
      }
    }
  for (const x of plan.left) {
    const [l, w] = rows[x.row]!.size;
    const [L, W] = [x.board.length - 2 * plan.setup.trim, x.board.width - 2 * plan.setup.trim];
    const [as, over] = [l <= L && w <= W, w <= L && l <= W];
    // 결 때문이라고 적은 것은 정말 돌리면 드는 줄이고, 풀어 준 줄에는 그 까닭이 없다
    expect([as, over, !!(over && (turns[x.row] ?? x.board.turn))]).toEqual([false, x.why === 'grain', false]);
    count[x.row]! += x.count;
  }
  expect(count).toEqual(rows.map((r) => r.count));
  return turned;
}

describe('568차: 부품마다 90° 돌리기', () => {
  // 1000 × 600 원판(톱날 0, 여유 0)
  const setup = board(1000, 600, 0, 0);
  it('풀어 준 줄만 돌린다', () => {
    // 600 × 500 둘은 돌려야 한 장에 든다(500 + 500)
    const rows = [row(600, 500, 2), row(600, 500, 2, 9)];
    const count = (turns: Turns, s = setup): [number, number] => {
      const p = nest(rows, s, turns);
      return [p.sheets, check(rows, p, turns)];
    };
    expect([count({}), count({ 0: true }), count({ 1: true }), count({ 0: true, 1: true })]).toEqual([[4, 0], [3, 2], [3, 2], [2, 4]]);
    // 모두 돌려도 되는데 한 줄만 결을 지킴
    expect([count({}, { ...setup, turn: true }), count({ 0: false }, { ...setup, turn: true })]).toEqual([[2, 4], [3, 2]]);
  });
  it('한 묶음 안에서도 줄마다 다르다', () => {
    // 무늬가 있는 700 × 300은 그대로, 600 × 300은 돌려야 옆에 선다
    const rows = [row(700, 300, 2), row(600, 300, 1)];
    const as = nest(rows, setup);
    const one = nest(rows, setup, { 1: true });
    expect([as.sheets, one.sheets, one.share, one.groups[0]!.sheets[0]!.pieces.filter((p) => p.turned).map((p) => p.row)]).toEqual([2, 1, 1, [1]]);
    check(rows, one, { 1: true });
    // 다른 줄을 풀어 주면 소용없다
    expect(nest(rows, setup, { 0: true }).sheets).toBe(2);
  });
  it('앉히지 못한 까닭은 그 줄의 것이다', () => {
    const rows = [row(590, 300), row(580, 300), row(1100, 700)];
    const long = board(500, 600, 0, 0);
    const why = (turns: Turns, s = long): [number, string][] => {
      const p = nest(rows, s, turns);
      check(rows, p, turns);
      return p.left.map((x) => [x.row, x.why]);
    };
    expect(why({})).toEqual([[0, 'grain'], [1, 'grain'], [2, 'big']]);
    expect(why({ 0: true, 2: true })).toEqual([[1, 'grain'], [2, 'big']]);
    expect(why({ 1: false }, { ...long, turn: true })).toEqual([[1, 'grain'], [2, 'big']]);
  });
  it('묶음에 따로 준 값보다 줄에 준 값이 먼저다', () => {
    const rows = [row(600, 500, 2), row(600, 500, 2, 9)];
    const p = nest(rows, setup, { 1: false }, { 0: { turn: true }, 1: { turn: true } });
    expect([p.groups.map((g) => [g.sheets.length, g.board.turn]), check(rows, p, { 1: false })]).toEqual([[[1, true], [2, true]], 2]);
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
  it('줄마다 결을 지키고, 풀어 주었다고 장수가 늘지 않고, 모두 같게 정한 것은 묶음에 준 것과 같다', () => {
    const r = dice(568);
    const seen = { 견줌: 0, 줄어듦: 0, 돌림: 0, '더 앉혀서 뺌': 0 };
    for (let k = 0; k < 40; k++) {
      // 부품이 원판에 겨우 들거나 겨우 들지 않게
      const setup = board(Math.round(900 + 600 * r()), Math.round(500 + 600 * r()), [0, 3.2, 4][k % 3]!, [0, 10][k % 2]!);
      const rows = Array.from({ length: 2 + Math.floor(5 * r()) }, () => {
        const [a, b] = [Math.round(150 + 950 * r()), Math.round(100 + 600 * r())];
        return row(Math.max(a, b), Math.min(a, b), 1 + Math.floor(5 * r()), k % 4 ? 18 : [18, 9][Math.floor(2 * r())]!);
      });
      const none = nest(rows, setup);
      expect(check(rows, none, {})).toBe(0);
      const all = nest(rows, { ...setup, turn: true });
      expect(nest(rows, setup, Object.fromEntries(rows.map((_, i) => [i, true]))).groups.map((g) => g.sheets)).toEqual(all.groups.map((g) => g.sheets));
      expect(nest(rows, { ...setup, turn: true }, Object.fromEntries(rows.map((_, i) => [i, false]))).groups.map((g) => g.sheets)).toEqual(none.groups.map((g) => g.sheets));
      for (let j = 0; j < 3; j++) {
        const turns: Turns = {};
        rows.forEach((_, i) => void (r() < 0.4 && (turns[i] = true)));
        turns[Math.floor(r() * rows.length)] = true;
        const plan = nest(rows, setup, turns);
        seen.돌림 += check(rows, plan, turns);
        if (plan.left.length < none.left.length) {
          seen['더 앉혀서 뺌']++;
          continue;
        }
        expect(plan.sheets, JSON.stringify([setup, turns, rows.map((x) => [...x.size, x.count])])).toBeLessThanOrEqual(none.sheets);
        seen.견줌++;
        if (plan.sheets < none.sheets) seen.줄어듦++;
      }
    }
    expect(seen).toEqual({ 견줌: 117, 줄어듦: 23, 돌림: 219, '더 앉혀서 뺌': 3 });
  });
  it('바로 앞의 배치를 넘기며 하나씩 풀어 가면 장수가 늘지 않는다', () => {
    const r = dice(5681);
    const seen = { 견줌: 0, 줄어듦: 0, '앞의 배치가 막음': 0 };
    for (let k = 0; k < 24; k++) {
      const setup = board(1200, 800);
      const rows = Array.from({ length: 4 + Math.floor(4 * r()) }, () => {
        const [a, b] = [Math.round(100 + 680 * r()), Math.round(60 + 720 * r())];
        return row(Math.max(a, b), Math.min(a, b), 1 + Math.floor(4 * r()));
      });
      let last = nest(rows, setup);
      const turns: Turns = {};
      for (const i of rows.map((_, j) => j).sort(() => r() - 0.5)) {
        turns[i] = true;
        const alone = nest(rows, setup, turns).sheets;
        const plan = nest(rows, setup, turns, {}, last);
        check(rows, plan, turns);
        expect(plan.sheets).toBe(Math.min(alone, last.sheets));
        seen.견줌++;
        if (plan.sheets < last.sheets) seen.줄어듦++;
        if (plan.sheets < alone) seen['앞의 배치가 막음']++;
        last = plan;
      }
      if (k > 5) continue;
      // 다시 결을 지키게 하면 돌린 배치는 쓰지 않는다. 원판이나 톱날이 달라도
      expect(nest(rows, setup, {}, {}, last)).toEqual(nest(rows, setup));
      for (const other of [{ ...setup, length: 1190 }, { ...setup, width: 790 }, { ...setup, kerf: 5 }, { ...setup, trim: 12 }]) expect(nest(rows, other, turns, {}, last)).toEqual(nest(rows, other, turns));
      expect(nest(rows.map((x, i) => (i ? x : { ...x, count: x.count + 1 })), setup, turns, {}, last)).toEqual(nest(rows.map((x, i) => (i ? x : { ...x, count: x.count + 1 })), setup, turns));
    }
    expect(seen).toEqual({ 견줌: 138, 줄어듦: 26, '앞의 배치가 막음': 5 });
  });
});
