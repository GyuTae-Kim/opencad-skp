/**
 * 569차: 재단 배치에서 남은 토막부터 쓰기, 묶음마다의 톱날 폭과 가장자리 여유(src/convert/nest.ts · nestdxf.ts). 배치가 맞는지는 배치 코드와 따로 만든 셈(tests/nestcheck.ts)으로 본다.
 * (ㄱ) 손으로 답을 아는 꼴: 토막부터 채우고 모자라는 만큼만 새 원판을 쓴다. 토막은 제 묶음에만, 적은 장수까지만 쓰고, 결은 적은 길이 방향이다
 * (ㄴ) 토막을 쓰면 새 원판이 더 드는 꼴이면 쓰지 않는다. 앞의 배치가 쓴 토막이 없어졌으면 그 배치를 쓰지 않는다
 * (ㄷ) 토막을 적지 않았거나 드는 부품이 없는 토막뿐이면 적지 않은 때와 같은 배치다
 * (ㄹ) 무작위: 겹침·토막 밖·끝까지 자르기·결·장수, 토막을 넣거나 하나 더 주었다고 새 원판이 늘지 않는다
 * (ㅁ) 묶음마다의 톱날 폭과 여유는 그 묶음과 그 묶음의 토막에만 걸린다
 * (ㅂ) DXF: 토막은 제 크기로 SCRAP 도면층에, 다른 장과 겹치지 않게
 */
import { describe, expect, it } from 'vitest';
import type { PlateRow } from '../../src/app/protocol';
import { freshOf, nestLots, nestSteps, type NestBoard, type NestPlan, type NestScrap, type NestSetup, type NestSheet } from '../../src/convert/nest';
import { nestDxfSteps } from '../../src/convert/nestdxf';
import { readDxf } from '../dxfread';
import { faults, guillotine, sawn } from '../nestcheck';

const row = (l: number, w: number, count = 1, t = 18): PlateRow => ({ names: [`${l}x${w}`], count, size: [l, w, t], mats: [], edges: [], tags: [], nodes: [], holes: 0, depths: [] });
const board = (length: number, width: number, kerf = 4, trim = 10, turn = false): NestSetup => ({ length, width, kerf, trim, turn });
const scrap = (length: number, width: number, count = 1): NestScrap => ({ length, width, count });
interface Given {
  own?: Record<number, Partial<NestBoard>>;
  turns?: Record<number, boolean>;
  /** 몇째 묶음에 어떤 토막 */
  scraps?: Record<number, NestScrap[]>;
  last?: NestPlan;
}
const run = <A>(g: Generator<void, A>): A => {
  for (;;) {
    const r = g.next();
    if (r.done) return r.value;
  }
};
function nest(rows: PlateRow[], setup: NestSetup, { own = {}, turns = {}, scraps = {}, last }: Given = {}): NestPlan {
  const lots = nestLots(rows);
  const keyed = <T>(o: Record<number, T>): Map<string, T> => new Map(Object.entries(o).map(([k, v]) => [lots[+k]!.key, v]));
  return run(nestSteps(rows, setup, keyed(own), new Map(Object.entries(turns).map(([k, v]) => [+k, v])), last ?? null, keyed(scraps)));
}
/** 장마다 제 크기에서 살핀다: 겹침 · 밖 · 끝까지 자르기 · 자르는 차례 · 결 · 부품 수 · 토막의 장수와 차례 */
function check(rows: PlateRow[], plan: NestPlan, { own = {}, turns = {}, scraps = {} }: Given = {}): void {
  const count = rows.map(() => 0);
  let used = 0;
  nestLots(rows).forEach(({ rows: lot }, k) => {
    const b = { ...plan.setup, ...own[k] };
    const have = new Map<string, number>();
    for (const s of scraps[k] ?? []) have.set(`${s.length}x${s.width}`, (have.get(`${s.length}x${s.width}`) ?? 0) + s.count);
    const sheets = plan.groups.filter((g) => lot.includes(g.sheets[0]!.pieces[0]!.row)).flatMap((g) => g.sheets);
    sheets.forEach((s, i) => {
      const at = { ...b, ...s.scrap };
      expect([faults(s.pieces, at), guillotine(s.pieces, b.kerf), sawn(s.pieces, s.cuts, at), s.pieces.length > 0]).toEqual([[], true, [], true]);
      if (s.scrap) {
        const id = `${s.scrap.length}x${s.scrap.width}`;
        have.set(id, (have.get(id) ?? 0) - 1);
        used++;
        // 토막이 앞, 새 원판이 뒤
        expect([have.get(id)! >= 0, sheets.slice(0, i).every((x) => x.scrap)]).toEqual([true, true]);
      }
      for (const p of s.pieces) {
        const [l, w] = rows[p.row]!.size;
        expect([lot.includes(p.row), p.dx, p.dy, p.turned && !(turns[p.row] ?? b.turn)]).toEqual([true, ...(p.turned ? [w, l] : [l, w]), false]);
        count[p.row]!++;
      }
    });
  });
  for (const x of plan.left) count[x.row]! += x.count;
  expect([count, plan.scraps ?? 0, plan.sheets]).toEqual([rows.map((r) => r.count), used, plan.groups.reduce((n, g) => n + g.sheets.length, 0)]);
}
/** 장마다: 토막이면 그 크기, 새 원판이면 '새', 그리고 부품 수 */
const each = (p: NestPlan): [string, number][] => p.groups.flatMap((g) => g.sheets.map((s): [string, number] => [s.scrap ? `${s.scrap.length}x${s.scrap.width}` : '새', s.pieces.length]));
const fresh = (p: NestPlan): number => p.sheets - (p.scraps ?? 0);
const lost = (p: NestPlan): number => p.left.reduce((n, x) => n + x.count, 0);

describe('569차: 남은 토막부터', () => {
  it('토막을 먼저 채우고 모자라는 만큼만 새 원판을 쓴다', () => {
    // 여유 10, 톱날 4: 820 × 420 토막에 둘(398 × 2 + 4 = 800), 새 원판에도 둘(셋이면 1202 > 1200)
    const rows = [row(398, 400, 7)];
    const setup = board(1220, 420);
    expect(each(nest(rows, setup))).toEqual([['새', 2], ['새', 2], ['새', 2], ['새', 1]]);
    const scraps = { 0: [scrap(820, 420, 2)] };
    const p = nest(rows, setup, { scraps });
    expect([each(p), p.scraps]).toEqual([[['820x420', 2], ['820x420', 2], ['새', 2], ['새', 1]], 2]);
    check(rows, p, { scraps });
    // 넉넉하면 새 원판을 쓰지 않고, 남는 토막은 쓰지 않는다. 넓이의 몫은 쓴 토막에 견준 것이다
    const all = nest(rows, setup, { scraps: { 0: [scrap(820, 420, 9)] } });
    expect([each(all), all.scraps, fresh(all)]).toEqual([[['820x420', 2], ['820x420', 2], ['820x420', 2], ['820x420', 1]], 4, 0]);
    expect(all.share).toBeCloseTo((7 * 398 * 400) / (4 * 820 * 420), 9);
    // 같은 크기를 두 줄에 나눠 적은 것은 합친다
    expect(each(nest(rows, setup, { scraps: { 0: [scrap(820, 420), scrap(820, 420)] } }))).toEqual(each(p));
  });
  it('토막마다 어울리는 부품이 다르면 장마다 법을 바꿔 새 원판을 줄인다. 같은 것을 넣으면 늘 같은 배치다', () => {
    // 720 × 560은 900 × 600에만 들고, 640 × 700 하나에는 564 × 540을, 하나에는 597 × 320 둘을 앉혀야 새 원판 둘로 된다. 어느 한 가지 법으로만 앉히면 셋이다
    const rows = [row(720, 560, 2), row(597, 320, 2), row(597, 140, 3), row(564, 540, 3)];
    const scraps = { 0: [scrap(900, 600), scrap(640, 700, 2)] };
    const [setup, p] = [board(1300, 800), nest(rows, board(1300, 800), { scraps })];
    check(rows, p, { scraps });
    expect([fresh(nest(rows, setup)), p.scraps, fresh(p)]).toEqual([4, 3, 2]);
    expect(JSON.stringify(nest(rows, setup, { scraps }))).toBe(JSON.stringify(p));
  });
  it('토막은 제 묶음에만 쓰고, 다른 묶음의 배치는 그대로다', () => {
    const rows = [row(500, 300, 2), row(500, 300, 2, 9)];
    const setup = board(1040, 320);
    const none = nest(rows, setup);
    const p = nest(rows, setup, { scraps: { 1: [scrap(520, 320, 1)] } });
    expect(p.groups.map((g) => [g.thick, each({ ...p, groups: [g] })])).toEqual([[18, [['새', 2]]], [9, [['520x320', 1], ['새', 1]]]]);
    expect(p.groups[0]).toEqual(none.groups[0]);
    check(rows, p, { scraps: { 1: [scrap(520, 320, 1)] } });
  });
  it('결은 적은 길이 방향이다: 돌리면 안 되는 부품은 길이와 폭을 바꿔 적은 토막에 앉히지 않는다', () => {
    const rows = [row(500, 200, 1)];
    const [along, across] = [scrap(520, 220), scrap(220, 520)];
    const used = (s: NestScrap, o: Given = {}, turn = false): unknown => {
      const p = nest(rows, board(2440, 1220, 4, 10, turn), { ...o, scraps: { 0: [s] } });
      check(rows, p, { ...o, scraps: { 0: [s] } });
      return [p.scraps ?? 0, p.groups[0]!.sheets[0]!.pieces[0]!.turned];
    };
    expect([used(along), used(across), used(across, {}, true), used(across, { turns: { 0: true } }), used(across, { turns: { 0: false } }, true)]).toEqual([[1, false], [0, false], [1, true], [1, true], [0, false]]);
  });
  it('여유와 톱날 폭은 토막에도 걸린다', () => {
    const rows = [row(500, 200, 2)];
    const on = (length: number, width: number, kerf = 4, trim = 10): number => {
      const p = nest(rows, board(2440, 1220, kerf, trim), { scraps: { 0: [scrap(length, width)] } });
      check(rows, p, { scraps: { 0: [scrap(length, width)] } });
      return p.groups[0]!.sheets.filter((s) => s.scrap).reduce((n, s) => n + s.pieces.length, 0);
    };
    expect([on(520, 424), on(520, 423), on(519, 424), on(520, 423, 3), on(500, 404, 4, 0), on(500, 403, 4, 0)]).toEqual([2, 1, 0, 2, 2, 1]);
  });
  it('원판에는 들지 않는 부품도 토막에 들면 앉히고, 모자라는 만큼만 앉히지 못한 것이다', () => {
    const rows = [row(1500, 200, 3), row(300, 200, 2)];
    const setup = board(1000, 600);
    expect(nest(rows, setup).left).toMatchObject([{ row: 0, count: 3, why: 'big' }]);
    const scraps = { 0: [scrap(1600, 240, 2)] };
    const p = nest(rows, setup, { scraps });
    expect([p.left, each(p), p.count]).toEqual([[expect.objectContaining({ row: 0, count: 1, why: 'big' })], [['1600x240', 1], ['1600x240', 1], ['새', 2]], 4]);
    check(rows, p, { scraps });
    // 새 원판이 하나도 없어도 된다
    const only = nest([rows[0]!], setup, { scraps: { 0: [scrap(1600, 240, 5)] } });
    expect([only.left, each(only), fresh(only)]).toEqual([[], [['1600x240', 1], ['1600x240', 1], ['1600x240', 1]], 0]);
    // 토막에도 들지 않으면 까닭은 원판의 것이다
    expect(nest([rows[0]!], setup, { scraps: { 0: [scrap(1200, 240, 5)] } })).toMatchObject({ left: [{ count: 3, why: 'big', board: { length: 1000 } }], sheets: 0, count: 0, share: 0 });
  });
  it('적지 않았거나 드는 부품이 없는 토막뿐이면 적지 않은 때와 같은 배치다', () => {
    const rows = [row(700, 500, 9), row(400, 300, 5), row(560, 90, 6, 9)];
    const setup = board(2440, 1220, 4, 10, true);
    const none = JSON.stringify(nest(rows, setup));
    expect(none).not.toContain('scrap');
    for (const s of [[], [scrap(100, 100, 5)], [scrap(15, 900, 5)], [scrap(900, 700, 0)]]) expect(JSON.stringify(nest(rows, setup, { scraps: { 0: s } }))).toBe(none);
  });
  it('앞의 배치가 쓴 토막이 없어졌거나 줄었으면 그 배치를 쓰지 않는다', () => {
    const rows = [row(398, 400, 7)];
    const setup = board(1220, 420);
    const last = nest(rows, setup, { scraps: { 0: [scrap(820, 420, 4)] } });
    for (const scraps of [{}, { 0: [scrap(820, 420, 1)] }, { 0: [scrap(800, 420, 4)] }] as Record<number, NestScrap[]>[]) {
      const p = nest(rows, setup, { scraps, last });
      check(rows, p, { scraps });
      expect(JSON.stringify(p)).toBe(JSON.stringify(nest(rows, setup, { scraps })));
    }
    expect(nest(rows, setup, { scraps: { 0: [scrap(820, 420, 4)] }, last }).scraps).toBe(4);
  });
});

/** 되풀이가 짧지 않은 난수(mulberry32) */
function dice(seed: number): (a: number, b: number) => number {
  let a = seed;
  return (from, to) => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return from + Math.floor((((t ^ (t >>> 14)) >>> 0) / 4294967296) * (to - from + 1));
  };
}

describe('569차: 무작위', () => {
  it('토막을 넣은 배치가 모두 맞고, 넣거나 하나 더 주었다고 새 원판이 늘지 않는다', () => {
    const r = dice(569);
    const seen = { scraps: 0, less: 0, odd: 0, unused: 0, own: 0 };
    for (let k = 0; k < 90; k++) {
      const setup = board(r(700, 2440), r(500, 1220), [0, 3.2, 4][r(0, 2)]!, [0, 5, 10][r(0, 2)]!, k % 2 === 1);
      const rows = Array.from({ length: r(1, 6) }, () => {
        const [a, b] = [r(60, k % 7 ? 900 : 2600), r(50, 600)];
        return row(Math.max(a, b), Math.min(a, b), r(1, 8), [18, 9][r(0, 1)]!);
      });
      const lots = nestLots(rows).length;
      const own: NonNullable<Given['own']> = {};
      const turns: NonNullable<Given['turns']> = {};
      if (k % 3 === 0) {
        own[0] = { kerf: [0, 2, 6][r(0, 2)]!, trim: [0, 8, 20][r(0, 2)]! };
        if (lots > 1) own[1] = { length: r(700, 2800) };
      }
      if (k % 4 === 0) turns[0] = k % 8 === 0;
      const one = (): NestScrap => scrap(r(80, k % 6 ? 1100 : 2800), r(60, 700), r(1, 3));
      const scraps = Object.fromEntries(Array.from({ length: lots }, (_, i) => [i, Array.from({ length: r(0, 3) }, one)]));
      const [none, plan] = [nest(rows, setup, { own, turns }), nest(rows, setup, { own, turns, scraps })];
      check(rows, plan, { own, turns, scraps });
      expect([fresh(plan) <= fresh(none), lost(plan) <= lost(none)], `${k}`).toEqual([true, true]);
      seen.scraps += plan.scraps ?? 0;
      if (fresh(plan) < fresh(none)) seen.less++;
      if (lost(plan) < lost(none)) seen.odd++;
      if (!plan.scraps && Object.values(scraps).some((x) => x.length)) seen.unused++;
      if (k % 3 === 0) seen.own++;
      // 있는 갈래를 하나 늘리거나 새 크기로 하나 더
      const more = Object.fromEntries(Object.entries(scraps).map(([i, x]) => [i, x.map((s) => ({ ...s }))]));
      const list = more[r(0, lots - 1)]!;
      if (list.length && k % 2) list[r(0, list.length - 1)]!.count++;
      else list.splice(r(0, list.length), 0, { ...one(), count: 1 });
      const next = nest(rows, setup, { own, turns, scraps: more, last: plan });
      check(rows, next, { own, turns, scraps: more });
      // 원판에 들지 않던 것을 더 앉힌 때만 새 원판을 견주지 않는다
      if (lost(next) === lost(plan)) expect(fresh(next), `${k}`).toBeLessThanOrEqual(fresh(plan));
      else expect(lost(next)).toBeLessThan(lost(plan));
    }
    expect(seen.scraps).toBeGreaterThan(80);
    expect([seen.less > 20, seen.odd > 0, seen.unused > 3, seen.own]).toEqual([true, true, true, 30]);
  });
});

describe('569차: 묶음마다의 톱날 폭과 가장자리 여유', () => {
  const rows = [row(500, 300, 4), row(500, 300, 4, 9)];
  it('준 묶음만 그 값으로 앉히고, 주지 않은 값은 모두의 값을 따른다', () => {
    // 1024 × 624에 넷: 500 × 2 + 4 = 1004 + 여유 20
    const setup = board(1024, 624);
    expect(each(nest(rows, setup))).toEqual([['새', 4], ['새', 4]]);
    for (const [own, want] of [[{ kerf: 5 }, [1, 1, 1, 1]], [{ trim: 11 }, [1, 1, 1, 1]], [{ kerf: 8, trim: 8 }, [4]], [{ kerf: 0 }, [4]], [{ kerf: 0, trim: 12 }, [4]]] as const) {
      const p = nest(rows, setup, { own: { 1: own } });
      check(rows, p, { own: { 1: own } });
      expect([p.own, p.groups[0]!.sheets.map((s) => s.pieces.length), p.groups[1]!.sheets.map((s) => s.pieces.length), p.groups[1]!.board]).toEqual([true, [4], want, { length: 1024, width: 624, turn: false, ...own }]);
    }
  });
  it('그 묶음의 토막에도 걸리고, 바꾸면 앞의 배치를 쓰지 않는다', () => {
    const setup = board(1024, 624);
    const scraps = { 0: [scrap(1024, 320)], 1: [scrap(1024, 320)] };
    const last = nest(rows, setup, { scraps });
    expect(each(last)).toEqual([['1024x320', 2], ['새', 2], ['1024x320', 2], ['새', 2]]);
    const own = { 1: { kerf: 5 } };
    const p = nest(rows, setup, { own, scraps, last });
    check(rows, p, { own, scraps });
    expect([each(p).slice(0, 2), p.groups[1]!.sheets.map((s) => s.pieces.length)]).toEqual([[['1024x320', 2], ['새', 2]], [1, 1, 1, 1]]);
  });
});

describe('569차: 배치 DXF', () => {
  it('토막은 제 크기로 SCRAP 도면층에 두고, 새 원판과 겹치지 않는다', () => {
    const rows = [row(700, 500, 5), row(300, 200, 3)];
    // 새 원판보다 긴 토막도
    const scraps = { 0: [scrap(3000, 530), scrap(730, 530)] };
    const plan = nest(rows, board(1000, 1200), { scraps });
    check(rows, plan, { scraps });
    const sheets: NestSheet[] = plan.groups.flatMap((g) => g.sheets);
    expect([plan.scraps, freshOf(sheets)]).toEqual([2, 1]);
    const shape = (l: number, w: number) => [{ layer: 'OUTLINE', segs: ([[0, 0], [l, 0], [l, w], [0, w]] as [number, number][]).map((a, i, all) => ({ kind: 'line' as const, a, b: all[(i + 1) % 4]! })) }];
    const dxf = readDxf(run(nestDxfSteps(plan, rows.map((x) => shape(x.size[0], x.size[1])), rows.map((x) => x.size), 'mm', { names: ['가', '나'], sheet: (no, _, s) => `${no} ${s ? `토막 ${s.length}` : '원판'}` })));
    const box = (layer: string) => dxf.rings.filter((x) => x.layer === layer).map(({ pts }) => {
      const [x, y] = [0, 1].map((c) => Math.min(...pts!.map((p) => p[c as 0])));
      return { x: x!, y: y!, dx: Math.max(...pts!.map((p) => p[0])) - x!, dy: Math.max(...pts!.map((p) => p[1])) - y! };
    });
    const [cut, whole, parts] = [box('SCRAP'), box('SHEET'), box('OUTLINE')];
    const size = (b: { dx: number; dy: number }): number[] => [Math.round(b.dx), Math.round(b.dy)];
    expect([cut.map(size), whole.map(size), parts.length]).toEqual([[[3000, 530], [730, 530]], [[1000, 1200]], 8]);
    expect(faults([...cut, ...whole], { length: 1e6, width: 1e6, kerf: 1, trim: -1e6 })).toEqual([]);
    const inside = (b: (typeof cut)[number]): number => parts.filter((o) => o.x >= b.x + 9.9 && o.y >= b.y + 9.9 && o.x + o.dx <= b.x + b.dx - 9.9 && o.y + o.dy <= b.y + b.dy - 9.9).length;
    expect([...cut, ...whole].map(inside)).toEqual(sheets.map((s) => s.pieces.length));
    expect(dxf.texts.map((t) => t.text).filter((t) => /토막|원판/.test(t))).toEqual(['1 토막 3000', '2 토막 730', '3 원판']);
  });
});
