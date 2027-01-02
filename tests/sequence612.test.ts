/**
 * 612차: 원판을 켜는 차례(src/convert/sequence.ts). 답은 손으로 놓은 자리에서 낸다: 걸음의 조기대 치수로만 네모를 잘라, 놓은 부품과 남는 토막이 그 자리 그대로 나오고 톱날이 그 안을 지나지 않는지 본다.
 * 무작위 배치와 견준 것은 README가 말한다. 화면은 tests/app/sawview612.test.ts
 */
import { describe, expect, it } from 'vitest';
import { sawSaid } from '../src/app/sawview';
import { type HeldRest, holesOf, joinLaid, packLaid, readLaid, sparesOf } from '../src/app/laid';
import type { PlateRow } from '../src/app/protocol';
import { nestLots, type NestSheet, nestSteps, offcutsOf } from '../src/convert/nest';
import { marksOf, type SawBoard, type SawBox, sawOrder, type SawPlan, type SawRules } from '../src/convert/sequence';

type Rect = [number, number, number, number];
const part = (x: number, y: number, dx: number, dy: number, what: SawBox['what'] = 'part'): SawBox => ({ what, x, y, dx, dy });
const RULES: SawRules = { first: 'auto', far: 0, long: 0, tidy: false, step: 0.1 };
/** 걸음을 말한 그대로 따라 자른다: 앱이 준 네모는 보지 않는다 */
function saw(b: SawBoard, { steps }: SawPlan): { pieces: Rect[]; dust: Rect[] } {
  const at = new Map<string, Rect>([['-1 kept', [0, 0, ...b.size]]]);
  const dust: Rect[] = [];
  steps.forEach((s, k) => {
    const p = at.get(`${s.from} ${s.side}`)!;
    at.delete(`${s.from} ${s.side}`);
    const [kept, left, blade] = [[...p], [...p], [...p]] as [Rect, Rect, Rect];
    const [lo, hi] = [s.axis, s.axis + 2];
    if (s.low) [kept[hi], blade[lo], blade[hi], left[lo]] = [p[lo]! + s.fence, p[lo]! + s.fence, p[lo]! + s.fence + b.kerf, p[lo]! + s.fence + b.kerf];
    else [kept[lo], blade[hi], blade[lo], left[hi]] = [p[hi]! - s.fence, p[hi]! - s.fence, p[hi]! - s.fence - b.kerf, p[hi]! - s.fence - b.kerf];
    dust.push(blade);
    at.set(`${k} kept`, kept);
    if (left[hi]! - left[lo]! > 0.03) at.set(`${k} left`, left);
  });
  return { pieces: [...at.values()], dust };
}
const text = (r: Rect): string => r.map((v) => +v.toFixed(2)).join(' ');
/** 나오지 않은 것과 톱날이 지난 것 */
const wrong = (b: SawBoard, p: SawPlan): string[] => {
  const { pieces, dust } = saw(b, p);
  const out = new Set(pieces.map(text));
  return b.boxes.flatMap((x) => {
    const r: Rect = [x.x, x.y, x.x + x.dx, x.y + x.dy];
    const met = dust.some((d) => Math.min(d[2], r[2]) - Math.max(d[0], r[0]) > 0.01 && Math.min(d[3], r[3]) - Math.max(d[1], r[1]) > 0.01);
    return [...(out.has(text(r)) ? [] : [`없음 ${text(r)}`]), ...(met ? [`톱날 ${text(r)}`] : [])];
  });
};
const told = ({ steps }: SawPlan): string[] => steps.map((s) => `${s.moved ? '▶' : ''}${s.fence} ${s.axis ? '길이로' : '폭으로'}${s.lead ? ' 걷음' : ''} ← ${s.from < 0 ? '원판' : `${s.from + 1}${s.side === 'left' ? '의 나머지' : ''}`}`);
/** 2440 × 1220에 720 × 560 여섯(셋씩 두 줄)과 남는 토막 하나. 여유 10, 톱날 4 */
const SIX: SawBoard = { size: [2440, 1220], kerf: 4, tape: 0, boxes: [...[0, 1].flatMap((j) => [0, 1, 2].map((i) => part(10 + 724 * i, 10 + 564 * j, 720, 560))), part(2182, 10, 248, 1200, 'rest')] };

describe('612차: 원판을 켜는 차례', () => {
  it('곧은 변을 먼저 만들고, 같은 치수를 이어서 켠다. 마지막 부품도 반대쪽의 여유를 걷고, 남는 토막은 고른 때만 다듬는다', () => {
    const p = sawOrder(SIX, RULES);
    expect(told(p)).toEqual(['▶1210 길이로 걷음 ← 원판', '▶2430 폭으로 걷음 ← 1', '▶720 폭으로 ← 2', '720 폭으로 ← 3의 나머지', '720 폭으로 ← 4의 나머지', '▶560 길이로 ← 3', '560 길이로 ← 6의 나머지', '560 길이로 ← 4', '560 길이로 ← 8의 나머지', '560 길이로 ← 5', '560 길이로 ← 10의 나머지']);
    // 하나씩 끝까지 켜면 720과 560을 번갈아 맞춘다: 곧은 변 둘 + 여섯
    expect([p.moves, p.plain, p.cant, wrong(SIX, p)]).toEqual([4, 8, 0, ['없음 2182 10 2430 1210']]);
    // 토막에는 여유가 붙은 채다: 다듬으면 두 번 더 켜고 꼭 그 크기로 나온다
    expect(saw(SIX, p).pieces.map(text)).toContain('2182 10 2440 1220');
    const tidy = sawOrder(SIX, { ...RULES, tidy: true });
    expect([tidy.steps.length, wrong(SIX, tidy)]).toEqual([13, []]);
    // 부품마다 그것이 다 나오는 걸음
    expect(p.when).toEqual([5, 7, 9, 6, 8, 10, 4]);
  });
  it('먼저 켤 쪽을 고르면 그쪽부터 나눈다. 톱이 못 하는 켜기는 할 수 있는 쪽을 먼저 보고, 그래도 못 하면 어느 것인지 말한다', () => {
    const [rip, cross] = (['rip', 'cross'] as const).map((first) => sawOrder({ ...SIX, boxes: SIX.boxes.slice(0, 6) }, { ...RULES, first })) as [SawPlan, SawPlan];
    expect([told(rip)[2], told(cross)[2]]).toEqual(['▶560 길이로 ← 2', '▶720 폭으로 ← 2']);
    expect([rip, cross].map((p) => wrong({ ...SIX, boxes: SIX.boxes.slice(0, 6) }, p))).toEqual([[], []]);
    // 가장 긴 켜기 1300: 2440을 길이로 켜지 못하므로 결을 따라 켜는 것은 조각이 짧아진 다음이다
    const short = sawOrder(SIX, { ...RULES, first: 'rip', long: 1300, far: 700 });
    expect([short.cant, told(short)[0], short.steps.filter((s) => s.over).length]).toEqual([3, '2430 폭으로 걷음 ← 원판', 0]);
    // 여유를 걷는 켜기는 조기대가 닿지 않아도 곧은 자로 된다. 720은 700까지의 조기대로 맞출 수 없다
    expect(short.steps.filter((s) => s.far).map((s) => `${s.fence}${s.lead ? ' 걷음' : ''}${s.moved ? ' 옮김' : ''}`)).toEqual(['2430 걷음', '720 옮김', '720', '1210 걷음', '720', '1210 걷음', '1210 걷음']);
    expect(sawOrder(SIX, { ...RULES, first: 'rip', long: 1000 }).cant).toBeGreaterThan(0);
  });
  it('638차: 곧은 자로 걷는 켜기는 얼마를 걷고 얼마까지 더 걷어도 되는지 말한다', () => {
    // 288을 켜고 남은 조각은 291.2부터, 부품은 292.2부터다. 1만 걷어야 하고, 부품의 위에 남은 만큼만 더 걷어도 된다
    const said = (h: number, what: SawBox['what'] = 'part'): string[] => {
      const board: SawBoard = { size: [822, 1170], kerf: 3.2, tape: 0, boxes: [part(0, 0, 822, 288), part(0, 292.2, 822, h, what)] };
      const plan = sawOrder(board, { ...RULES, tidy: true, far: 500 });
      const t = { board, plan, step: 0.1, len: (v: number) => String(+v.toFixed(1)), unit: 'mm', name: (i: number) => [`부품 ${i}`], no: String, far: '500 mm', long: '' };
      return plan.steps.flatMap((s, k) => (s.lead ? sawSaid(t, k).notes.map((n) => n.join('')) : []));
    };
    expect([said(877.8), said(870), said(870, 'rest')]).toEqual([
      ['조기대가 500 mm까지라 닿지 않습니다. 이 가장자리에서 꼭 1 mm만 걷으세요. 더 걷으면 뒤의 부품이 모자랍니다.'],
      ['조기대가 500 mm까지라 닿지 않습니다. 이 가장자리에서 걷을 폭은 1 mm입니다. 7.8 mm까지는 더 걷어도 되지만, 그보다 더 걷으면 뒤의 부품이 모자랍니다.'],
      ['조기대가 500 mm까지라 닿지 않습니다. 걷어 내는 켜기라 크기가 조금 달라도 됩니다.'],
    ]);
  });
  it('이은 무늬의 틈이 톱날보다 넓으면 얇게 한 번 더 걷고, 재료로 켜는 남은 부품은 성한 네모를 먼저 떼며 테이프뿐인 끝은 켜지 않는다', () => {
    const run: SawBoard = { size: [2440, 600], kerf: 3.2, tape: 0, boxes: [part(0, 0, 500, 600), part(506, 0, 500, 600)] };
    const p = sawOrder(run, RULES);
    expect([told(p), wrong(run, p)]).toEqual([['▶500 폭으로 ← 원판', '▶1934 폭으로 걷음 ← 1의 나머지', '▶500 폭으로 ← 2'], []]);
    // 왼쪽 45에 구멍이 있어 못 쓰는 판. 나머지 세 변에는 0.45 테이프
    const old: SawBoard = { size: [900, 400], kerf: 4, tape: 0.45, boxes: [part(45, 0.45, 854.55, 200)] };
    const q = sawOrder(old, RULES);
    expect(told(q)).toEqual(['▶855 폭으로 걷음 ← 원판', '▶200.45 길이로 ← 1']);
  });
  it('끝까지 자를 수 없게 놓인 것은 짓지 않고, 서로 물린 것만 말한다', () => {
    // 바람개비 다섯과, 그 오른쪽에 따로 떨어지는 하나
    const mill = [part(0, 0, 600, 300), part(604, 0, 300, 600), part(304, 604, 600, 300), part(0, 304, 300, 600), part(304, 304, 296, 296), part(908, 0, 300, 904)];
    const p = sawOrder({ size: [1208, 904], kerf: 4, tape: 0, boxes: mill }, RULES);
    expect([p.stuck, p.steps]).toEqual([[0, 1, 2, 3, 4], []]);
    // 톱날보다 좁게 붙은 둘도 나눌 수 없다
    expect(sawOrder({ size: [1000, 300], kerf: 4, tape: 0, boxes: [part(0, 0, 400, 300), part(402, 0, 400, 300)] }, RULES).stuck).toEqual([0, 1]);
  });
  it('적히는 자릿수까지 같은 치수는 옮기지 않고, 글이 다르면 옮긴다. 톱날이 좁게 지나가는 것과 톱날보다 얇은 여유도 그 자리다', () => {
    const three = (b: number, step: number): boolean[] => sawOrder({ size: [1300, 500], kerf: 4, tape: 0, boxes: [part(0, 0, 400, 500), part(404, 0, b, 500)] }, { ...RULES, step }).steps.map((s) => s.moved);
    expect([three(400.04, 0.1), three(400.06, 0.1), three(400.04, 0.01)]).toEqual([[true, false], [true, true], [true, true]]);
    // 7 13/16 in: 꼭 반에서 끝나는 크기도 놓인 데에 따라 0.001 in 다르게 적히지 않는다
    const half = 198.4375;
    const inch: SawBoard = { size: [2438.4, 1219.2], kerf: 3.175, tape: 0, boxes: [0, 1, 2, 3, 4].map((i) => part(6.35 + i * (half + 3.175), 6.35, half, 1206.5)) };
    const five = sawOrder(inch, { ...RULES, step: 0.0254 });
    expect([five.moves, five.steps.filter((s) => !s.axis && !s.lead).map((s) => s.fence), sawOrder(inch, { ...RULES, step: 0.0254 }, marksOf(five)).steps.map((s) => s.fence)]).toEqual([4, Array(5).fill(198.438), five.steps.map((s) => s.fence)]);
    const thin: SawBoard = { size: [1000, 500], kerf: 4, tape: 0, boxes: [part(2, 2, 300, 40), part(2, 46, 300, 452)] };
    const p = sawOrder(thin, RULES);
    expect([wrong(thin, p), p.steps.filter((s) => s.slim).map((s) => s.fence), p.steps.filter((s) => s.lead).map((s) => [s.fence, s.left])]).toEqual([[], [40], [[998, null], [498, null]].reverse()]);
  });
  it('자르기 시작한 원판은 톱의 한계가 바뀌고 부품이 빠져도 그때 본 걸음 그대로이고, 새로 앉힌 자리만 이어서 켠다. 읽을 수 없는 걸음은 버린다', () => {
    const p = sawOrder(SIX, { ...RULES, first: 'cross' });
    const marks = marksOf(p);
    const same = (q: SawPlan): boolean => p.steps.every((s, k) => { const t = q.steps[k]; return !!t && t.fence === s.fence && t.axis === s.axis && t.from === s.from && t.side === s.side; });
    // 둘째 부품이 빠진 자리에 작은 것 둘을 앉혔다
    const now: SawBoard = { ...SIX, boxes: [SIX.boxes[0]!, ...SIX.boxes.slice(2), part(734, 10, 300, 560), part(1038, 10, 200, 300)] };
    const next = sawOrder(now, { ...RULES, first: 'rip', far: 500, long: 900 }, marks);
    expect([same(next), next.steps.length, wrong(now, next).filter((s) => !s.includes('2182'))]).toEqual([true, p.steps.length + 3, []]);
    // 빠진 채로 두면 그 자리를 켜는 걸음은 남고 버리는 것이 된다
    const gone = sawOrder({ ...SIX, boxes: SIX.boxes.filter((_, i) => i !== 1) }, RULES, marks);
    expect([same(gone), gone.steps.length, gone.moves]).toEqual([true, p.steps.length, p.moves]);
    // 자리가 다른 원판의 걸음은 쓰지 않는다
    const other: SawBoard = { ...SIX, boxes: [part(10, 10, 1000, 1200)] };
    expect(told(sawOrder(other, RULES, marks))).toEqual(told(sawOrder(other, RULES)));
    // 굳은 원판과 함께 적고 읽는다
    const sheet = { no: 1, lot: 'aaaaaaaa', thick: 18, board: { length: 2440, width: 1220, kerf: 4, trim: 10 }, spots: [{ no: 1, x: 10, y: 10, dx: 720, dy: 560, at: '1', path: '', own: '', unit: 0 }], cuts: [], rest: [] };
    const back = (saw: readonly number[]): unknown => readLaid(JSON.parse(JSON.stringify(packLaid({ sheets: [{ ...sheet, saw }] }))))!.sheets[0]!.saw;
    expect([back(marks), back(marks.slice(1)), back([9, 1, 1, 1])]).toEqual([marks, undefined, undefined]);
  });
  it('613차: 톱날을 얇게 고친 뒤 굳은 원판의 빈 자리와 남는 토막에 앉혀도 처음의 톱날로 켤 수 있게 띄운다. 쓰지 않기로 한 토막은 두고, 굳은 원판에서 위를 보는 면이 다르면 뒤집어 놓는다', () => {
    const run = <T,>(g: Generator<void, T>): T => { for (;;) { const r = g.next(); if (r.done) return r.value; } };
    const row = (size: [number, number, number], count: number, mats = ['가', '나']): PlateRow => ({ names: ['판'], count, size, mats, edges: [], tags: [], nodes: [], holes: 0, depths: [] });
    const setup = { length: 2440, width: 1220, kerf: 2.8, trim: 10, turn: false };
    const rows = [row([700, 500, 18], 1), row([300, 200, 18], 9)];
    const board = { length: 2440, width: 1220, kerf: 4, trim: 10 };
    const seat = (over: boolean, on: (x: HeldRest) => boolean) => {
      const sheet: NestSheet = { no: 1, pieces: [{ row: 0, x: 10, y: 10, dx: 700, dy: 500, turned: false }], cuts: [], area: 0, rest: [[10, 514, 2420, 210], [10, 728, 2420, 482]], laid: { board, over: new Set(over ? [0] : []), used: [], free: [{ no: 9, x: 714, y: 10, dx: 304, dy: 500 }] } };
      const held = [{ key: nestLots(rows)[0]!.key, sheet }];
      const { all, stock } = sparesOf(held, 'mm', on);
      const scraps = new Map([...holesOf(held)].map(([key, l]) => [key, [...l, ...(stock.get(key) ?? [])]]));
      const own = joinLaid(run(nestSteps([{ ...rows[0]!, count: 0 }, rows[1]!], setup, new Map(), new Map(), null, scraps)), held, nestLots(rows).map((x) => ({ ...x, board: setup })), null, () => over).groups[0]!.sheets.find((s) => s.no === 1)!;
      const boxes = [...own.pieces.map((p): SawBox => ({ what: 'part', x: p.x, y: p.y, dx: p.dx, dy: p.dy })), ...offcutsOf(own, 'mm').map((o): SawBox => ({ what: 'rest', x: o.x, y: o.y, dx: o.length, dy: o.width }))];
      return { all: all.map((x) => x.size), own, saw: sawOrder({ size: [2440, 1220], kerf: 4, tape: 0, boxes }, { first: 'auto', far: 0, long: 0, tidy: false, step: 0.1 }) };
    };
    const [a, b] = [seat(false, () => true), seat(true, (x) => x.size[1] !== 482)];
    expect(a.all).toEqual([[2420, 210], [2420, 482]]);
    // 새 원판 없이 모두 들어간다. 큰 토막을 쓰지 않으면 빈 자리에 둘, 좁은 토막에 일곱이다
    expect([a.own.pieces.length, a.saw.stuck, b.own.pieces.length, b.saw.stuck]).toEqual([10, null, 10, null]);
    expect([a.own.laid!.over.has(1), b.own.laid!.over.has(1), b.own.rest.some((r) => r[3] === 482)]).toEqual([false, true, true]);
    expect(a.own.pieces.every((p, i) => a.own.pieces.every((q, k) => k <= i || Math.max(Math.max(p.x, q.x) - Math.min(p.x + p.dx, q.x + q.dx), Math.max(p.y, q.y) - Math.min(p.y + p.dy, q.y + q.dy)) > 3.99))).toBe(true);
  });
  it('620차: 하나씩 끝까지 켤 때보다 조기대를 많이 옮기지 않는다', () => {
    // 640과 578, 376을 번갈아 켜게 되는 판: 전에는 아홉 번 옮겼고 하나씩이면 여덟 번이다
    const b: SawBoard = { size: [2440, 1220], kerf: 0, tape: 0, boxes: [part(0, 0, 411, 598), part(414, 0, 411, 598), ...[0, 640, 1280].map((x) => part(x, 598, 640, 578)), part(1920, 598, 459, 376), part(825, 0, 640, 578), part(1465, 0, 640, 578), part(2105, 0, 335, 578, 'rest'), part(1920, 974, 520, 202, 'rest')] };
    const p = sawOrder(b, { first: 'cross', far: 700, long: 1900, tidy: true, step: 0.01 });
    expect([p.moves, p.plain, wrong(b, p)]).toEqual([8, 8, []]);
  });
});
