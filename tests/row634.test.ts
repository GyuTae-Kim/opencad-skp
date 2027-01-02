/**
 * 634차: 이어진 장의 폭 나누기의 셈(src/app/rowjob.ts · rowstore.ts, 워커의 src/convert/rowed.ts). 화면은 tests/app/row634.test.ts. 답은 손으로 셈한 것이다. 많은 꼴(장 둘 ~ 여덟의 줄을 새 폭으로 처음부터 지은 것과 견줌)은 저장소에 넣지 않은 자가 본다
 */
import { beforeAll, describe, expect, it } from 'vitest';
import { apartsOf, pieceOf } from '../src/app/apartmesh';
import type { Box } from '../src/app/install';
import type { PlateList, RowAsk, RowReport } from '../src/app/protocol';
import { askOf, changed, type Choice, cornered, freeChoice, type Member, planRow, type Row, shareOut, type Want } from '../src/app/rowjob';
import { freshRow, type KeptRow, packRow, readRow } from '../src/app/rowstore';
import { readTree } from '../src/app/tree';
import { fittedPlates, sceneToPlates } from '../src/convert/platesjob';
import { type Scene, scopeOf } from './finishents';
import type { P2 } from './plateents';
import { rect, rowed, type Solid } from './rowents';

// ───────────────────────── 나누기 ─────────────────────────

const box = (u0: number, u1: number, z0 = 0, z1 = 720, v1 = 560): Box => ({ u0, u1, v0: 0, v1, z0, z1 });
/** 폭들을 이어 놓은 것들. 음수면 그만큼의 빈 자리 */
const line = (ws: readonly number[], key = 'u', z: readonly [number, number] = [0, 720], from = 0): Member[] => { let x = from; return ws.map((w, k) => { const x0 = x; x += Math.abs(w); return { key: `${key}${k}`, kind: w < 0 ? 'gap' : 'unit', no: k, own: [k], x0, x1: x, box: box(x0, x, ...z) }; }); };
const rowOf = (ws: readonly number[], others: Member[] = [], more: Partial<Row> = {}): Row => ({ key: 'r', wall: 0, tier: 'floor', members: line(ws), others, shared: [], rest: [], room: [null, null], right: [1, 0], front: [0, -1], from: 0, ...more });
const want = (of: Record<string, Partial<Choice>>, more: Partial<Want> = {}): Want => ({ long: null, hold: 'left', how: 'even', follow: true, of: new Map(Object.entries(of).map(([k, c]) => [k, { ...freeChoice(), ...c }])), ...more });
const told = (r: Row, w: Want, grain = 0): unknown => { const p = planRow(r, w, grain); return [p.main.map((x) => [+x.by.toFixed(3), +x.at.toFixed(3)]), p.fails.map((f) => [f.why, +f.by.toFixed(3), f.keys.join()])]; };

describe('634차: 줄의 길이를 지키며 폭을 나눈다', () => {
  it('넓힌 만큼을 고른 장들이 나눠 내고, 오른쪽은 그만큼 옮겨 간다. 한계에 닿은 것은 거기서 멈추고 나머지가 더 낸다', () => {
    const r = rowOf([600, 800, 400, 600]);
    expect([
      // 100을 B와 D가 반씩: C는 제 폭 그대로 50 옮겨 간다
      told(r, want({ u0: { to: 700 }, u1: { share: true }, u3: { share: true } })),
      // 비례: 800과 400이 2 : 1
      told(r, want({ u0: { to: 690 }, u1: { share: true }, u2: { share: true } }, { how: 'ratio' })),
      // B는 780까지만: 20을 내고, 나머지 80은 D
      told(r, want({ u0: { to: 700 }, u1: { share: true, lo: 780 }, u3: { share: true } })),
      // 줄이 60 길어진다. 오른쪽 끝을 그대로 두면 왼쪽으로 나간다
      told(r, want({ u2: { share: true } }, { long: 2460, hold: 'right' })),
    ]).toEqual([
      [[[100, 0], [-50, 100], [0, 50], [-50, 50]], []],
      [[[90, 0], [-60, 90], [-30, 30], [0, 0]], []],
      [[[100, 0], [-20, 100], [0, 80], [-80, 80]], []],
      [[[0, -60], [0, -60], [60, -60], [0, 0]], []],
    ]);
  });
  it('나눌 수 없으면 얼마가 왜 모자라는지 말한다: 받을 장이 없음, 가장 좁게 해도 모자람, 한계를 넘음, 폭이 없어짐', () => {
    const r = rowOf([600, 800, 400]);
    expect([
      told(r, want({ u0: { to: 700 } })), told(r, want({ u0: { to: 900 }, u1: { share: true, lo: 750 }, u2: { share: true, lo: 380 } })), told(r, want({ u0: { to: 500, lo: 550 }, u1: { share: true, hi: 860 } })), told(r, want({ u0: { to: 1000 }, u2: { share: true } })),
    ].map((x) => (x as unknown[])[1])).toEqual([[['none', -100, '']], [['short', 230, 'u1,u2']], [['long', 40, 'u1'], ['lo', 50, 'u0']], [['thin', 1, 'u2']]]);
    // 넣지 않은 한계는 견주지 않았다고 말한다
    expect(planRow(r, want({ u0: { to: 700 }, u1: { share: true } })).blinds).toEqual({ lo: ['u1'], hi: ['u0'] });
  });
  it('걸음으로 맞춰도 더하면 꼭 줄의 길이다. 끝수는 많이 버린 것부터 돌려준다', () => {
    const l = (n: number) => Array.from({ length: n }, () => ({ now: 600, p: 1, lo: 0, hi: Infinity }));
    expect([shareOut(-100, l(3), 1).by, shareOut(-100.5, l(3), 1).by, shareOut(10, [{ now: 600, p: 600, lo: 0, hi: Infinity }, { now: 37, p: 37, lo: 0, hi: Infinity }], 1).by, shareOut(25.4, l(2), 25.4 / 16).by.map((v) => +v.toFixed(4))]).toEqual([[-34, -33, -33], [-34, -33.5, -33], [9, 1], [12.7, 12.7]]);
    // 걸음으로는 한계에 걸려 나눌 수 없으면 걸음을 버리고 꼭 나눈 값이다: 줄의 길이가 먼저다
    expect(shareOut(-9, l(2).map((x) => ({ ...x, lo: 595.5 })), 1).by).toEqual([-4.5, -4.5]);
  });
  it('선이 맞은 벽장은 함께 가고, 맞지 않은 끝은 그 자리에 있다. 맞추지 않기로 했는데 키 큰 장이 넓어지면 벽장과 겹친다고 말한다', () => {
    const high: [number, number] = [1400, 2100];
    // 벽장 셋: 0 ~ 600(맞음), 600 ~ 1,100(오른쪽은 안 맞음), 1,100 ~ 1,400(왼쪽은 안 맞음)
    const r = rowOf([600, 800, 600], line([600, 500, 300], 'p', high));
    const p = planRow(r, want({ u0: { to: 700 }, u1: { share: true } }));
    expect(p.others.map((x) => [x.by, x.at])).toEqual([[100, 0], [-100, 100], [0, 0]]);
    // 오른쪽 끝의 키 큰 장을 100 넓히면 왼쪽 끝이 100 온다: 벽장이 그대로면 100 겹친다
    const tall = { ...r, members: r.members.map((m, k) => (k === 2 ? { ...m, box: box(1400, 2000, 0, 2100) } : m)) };
    expect([planRow(tall, want({ u2: { to: 700 }, u1: { share: true } }, { follow: false })).fails, planRow(tall, want({ u2: { to: 700 }, u1: { share: true } })).fails]).toEqual([[{ why: 'clash', by: 100, keys: ['u2', 'p2'] }], []]);
  });
  it('벽의 귀를 넘거나 옆 벽의 가구와 겹치거나 귀의 장을 옮겨야 하면 안 된다고 한다. 겹쳐 놓인 장은 한 줄로 보지 않는다', () => {
    const r = rowOf([900, 600], [], { room: [0, 20], rest: [{ key: 'u9', x0: 1550, x1: 2100, box: box(1550, 2100) }] });
    const pin = { ...r, members: r.members.map((m, k) => (k ? m : { ...m, pin: true as const })) };
    expect([told(r, want({ u1: { share: true } }, { long: 1560 })), told(pin, want({ u1: { share: true } }, { long: 1450, hold: 'right' })), told({ ...r, rest: [], members: [r.members[0]!, { ...r.members[1]!, x0: 880, x1: 1480 }] }, want({}))].map((x) => (x as unknown[])[1])).toEqual([[['clash', 10, 'u1,u9'], ['wall', 40, '']], [['pin', 50, 'u0']], [['lap', 20, 'u0,u1']]]);
    // 639차: 귀 쪽 끝이 그대로면 귀의 장도 폭을 바꾼다. 옆 벽을 따라간 팔(580)과 50은 남아야 한다
    const arm = { ...rowOf([900, 600]), members: r.members.map((m, k) => (k ? m : { ...m, pin: true as const, arm: { end: 0 as const, deep: 580 } })) };
    expect([told(arm, want({ u0: { to: 1000 }, u1: { share: true } })), told(arm, want({ u0: { to: 600 }, u1: { share: true } })), told(arm, want({ u0: { to: 1000 } }, { long: 1600, hold: 'right' }))]).toEqual([[[[100, 0], [-100, 100]], []], [[[-300, 0], [300, -300]], [['thin', 30, 'u0']]], [[[100, -100], [0, 0]], [['pin', 100, 'u0']]]]);
    expect([changed(planRow(r, want({}))), changed(planRow(r, want({ u1: { share: true } }, { long: 1490 })))]).toEqual([false, true]);
  });
});

it('634차: 넣은 것을 기억한다. 이상한 것은 버린다', () => {
  const k: KeptRow = { at: 'u1|floor', long: 2400, hold: 'right', how: 'ratio', split: 'ratio', follow: false, cut: true, items: [{ key: 'u1', to: 700, share: false, lo: null, hi: 900 }, { key: 'gu1|u2', to: null, share: true, lo: 0, hi: null }], flip: [['1a2b3c4d', 2]] };
  expect(readRow(JSON.parse(JSON.stringify(packRow(k))))).toEqual(k);
  expect([readRow(null), readRow({ i: [['', 3], ['u2', -4, 0, 'x', null], 7] }), readRow({ a: 'z', i: [['u2', 5]], h: [['q', 1.5]], f: 3 })]).toEqual([null, null, { ...freshRow(), at: 'z', items: [{ key: 'u2', to: 5, share: false, lo: null, hi: null }] }]);
});

// ───────────────────────── 짓기 ─────────────────────────

const cab = (k: string, x: number, w: number): Solid[] => [[`${k}왼`, [x, 0, 0], [18, 560, 720]], [`${k}오`, [x + w - 18, 0, 0], [18, 560, 720]], [`${k}밑`, [x + 18, 0, 100], [w - 36, 560, 18]]];
/** 장 A 600과 B 800을 by만큼 나누고, 함께 쓰는 것들(shared)과 함께 짓는다. 부품마다의 왼쪽 끝과 오른쪽 끝 */
async function build(extra: readonly Solid[], by: number, shared: readonly string[], more: Partial<RowAsk> | ((row: RowAsk, of: (name: RegExp) => number[]) => RowAsk) = {}, own: readonly string[] = [], irons: readonly string[] = [], drill?: P2[]): Promise<{ r: RowReport; at: Record<string, number[]>; xs: (name: string) => number[]; ys: (name: string) => number[] }> {
  const parts = [...cab('A', 0, 600), ...cab('B', 600, 800), ...extra];
  const scene = rowed([], parts);
  const scope = scopeOf(scene);
  const list = sceneToPlates(scene, 'a.skp', scope).plates as PlateList;
  const named = (s: Scene, l: PlateList) => { const t = readTree(s)!; return apartsOf({ scene: s, tree: t }, l).map((a) => ({ a, name: t.definitionNames[t.definition[a.node]!]! })); };
  const all = named(scene, list);
  const of = (f: (n: string) => boolean): number[] => all.flatMap(({ name }, i) => (f(name) ? [i] : []));
  let row: RowAsk = {
    right: [1, 0], front: [0, -1], kits: [], flip: [],
    members: [{ own: of((n) => n.startsWith('A')), irons: [], by, at: 0, split: { how: 'even' }, tier: 0 }, { own: of((n) => n.startsWith('B') || own.includes(n)), irons: irons.flatMap((n) => [of((x) => x === n)]), by: 0 - by, at: by, split: { how: 'even' }, tier: 0 }],
    shared: shared.flatMap((n) => of((x) => x === n).map((i) => ({ i, tier: 0, ...(n.startsWith('*') ? { set: 0 } : {}) }))), ...(typeof more === 'function' ? {} : more),
  };
  if (typeof more === 'function') row = more(row, (name) => of((n) => name.test(n)));
  let got = await fittedPlates(scene, 'a.skp', { ...scope, plates: { ...scope.plates, fit: { row } } });
  const r = got.rowed!;
  // 나눈 가구의 상판에 이어서 구멍을 뚫는다: 부품의 번호는 나눈 가구의 것이다
  if (drill) {
    const i = named({ ...scene, ...got.made!, meta: { ...scene.meta, ...got.made!.meta } } as Scene, got.plates as PlateList).findIndex((x) => x.name === '상판');
    got = await fittedPlates(scene, 'a.skp', { ...scope, plates: { ...scope.plates, past: [{ row }], fit: { adds: [], cuts: [{ i, n: [0, 0, 1], ring: drill.map(([x, y]) => [x, y, 750]) }] } } });
  }
  const pts: Record<string, number[]> = {};
  const deep: Record<string, number[]> = {};
  if (got.made) { const s = { ...scene, ...got.made, meta: { ...scene.meta, ...got.made.meta } } as Scene; for (const { a, name } of named(s, got.plates as PlateList)) { const { tris } = pieceOf({ scene: s }, a, [0, 0, 0]); [pts[name], deep[name]] = [0, 1].map((c) => [...new Set([...tris].flatMap((v, k) => (k % 3 === c ? [+v.toFixed(1)] : [])))].sort((p, q) => p - q)) as [number[], number[]]; } }
  return { r, at: Object.fromEntries(Object.entries(pts).map(([n, l]) => [n, [l[0]!, l.at(-1)!]])), xs: (n) => pts[n]!, ys: (n) => deep[n]! };
}
const top = (holes: P2[][] = [], ring?: P2[]): Solid => ['상판', [0, -20, 720], [1400, 600, 30], { holes, ...(ring ? { ring } : {}) }];

describe('634차: 함께 쓰는 판까지 줄의 새 자리에 맞춘다', () => {
  let whole: Awaited<ReturnType<typeof build>>;
  beforeAll(async () => { whole = await build([top([rect(800, 100, 1200, 500), rect(960, 520, 1000, 560)]), ['걸레받이', [0, 50, 0], [1400, 15, 95]], ['*수전', [970, 510, 700], [20, 20, 300]]], 100, ['상판', '걸레받이', '*수전']); });
  it('장은 제 폭만큼, 이어진 상판과 걸레받이는 줄의 끝까지. 구멍과 수전은 밑의 장의 가운데를 함께 따라간다', () => {
    expect([whole.r.stops, whole.r.halts, whole.at]).toEqual([[], [], { A왼: [0, 18], A오: [682, 700], A밑: [18, 682], B왼: [700, 718], B오: [1382, 1400], B밑: [718, 1382], 상판: [0, 1400], 걸레받이: [0, 1400], '*수전': [1020, 1040] }]);
    // B의 가운데 1,000 → 1,050. 수전 구멍(가운데 980)은 20 떨어진 그대로 간다
    expect([whole.xs('상판'), whole.r.holes.map((h) => [h.nth, h.at, h.by, h.on])]).toEqual([[0, 850, 1010, 1050, 1250, 1400], [[0, 980, 50, 1], [1, 1000, 50, 1]]]);
  });
  it('폭을 나눈 가구에 이어서 구멍을 낸다: 바뀐 구멍은 그 자리에 있고 새 구멍이 더해진다', async () => {
    const got = await build([top([rect(800, 100, 1200, 500)])], 100, ['상판'], {}, [], [], rect(300, 100, 400, 200));
    expect([got.xs('상판'), got.at.A밑, got.at.B밑]).toEqual([[0, 300, 400, 850, 1250, 1400], [18, 682], [718, 1382]]);
  });
  it('그 자리에 두기로 한 구멍은 남고, 밑으로 옆판이 들어오면 어느 판이 얼마인지 말하고 짓지 않는다', async () => {
    const hole = rect(700, 100, 1300, 500);
    // B의 속은 618 ~ 1,382. A를 100 넓히면 B의 왼 옆판이 700 ~ 718로 와서, 남겨 둔 구멍(700 ~ 1,300)에 18 걸린다
    const stay = await build([top([hole])], 100, ['상판'], { flip: [] });
    expect([stay.r.halts, stay.xs('상판')]).toEqual([[], [0, 750, 1350, 1400]]);
    const i = stay.r.holes[0]!.i;
    const stuck = await build([top([hole])], 100, ['상판'], { flip: [[i, 0]] });
    expect([stuck.r.halts.map((h) => [h.why, h.by]), stuck.at]).toEqual([[['under', 18]], {}]);
    // 따라가도 B의 속(564)이 구멍(600)보다 좁아지면 두 옆판이 걸리고, 구멍(800 ~ 1,400)이 상판의 끝에 닿는다
    expect((await build([top([hole])], 200, ['상판'])).r.halts.map((h) => [h.why, h.by])).toEqual([['out', 1], ['under', 18], ['under', 18]]);
  });
  it('칸막이가 있으면 구멍은 그 칸의 가운데를 따라간다', async () => {
    // B의 칸막이는 991 ~ 1,009, 오른쪽 칸은 1,009 ~ 1,382. 100 줄면 두 칸이 50씩 줄어 오른쪽 칸은 1,059 ~ 1,382이고 가운데는 1,195.5 → 1,220.5
    const got = await build([['B칸막이', [991, 0, 118], [18, 560, 602]], top([rect(1095.5, 100, 1295.5, 500)])], 100, ['상판']);
    expect([got.at.B칸막이, got.xs('상판')]).toEqual([[1041, 1059], [0, 1120.5, 1320.5, 1400]]);
  });
  it('저마다의 나사 구멍은 서로 지나쳐도 짓고, 새 자리에서 겹치면 짓지 않는다', async () => {
    // 왼쪽 구멍(100 ~ 110)은 왼쪽 옆판을, 오른쪽 구멍(510 ~ 520)은 오른쪽 옆판을 따라간다. A가 430 줄면 80 ~ 90으로 지나가고, 412 줄면 98 ~ 108이라 8 겹친다
    const holes = [rect(100, 200, 110, 210), rect(510, 200, 520, 210)];
    const [passed, met] = [await build([top(holes)], -430, ['상판']), await build([top(holes)], -412, ['상판'])];
    expect([passed.r.halts, passed.xs('상판'), met.r.halts.map((h) => [h.why, h.by]), met.at]).toEqual([[], [0, 80, 90, 100, 110, 1400], [['hit', 8]], {}]);
  });
  it('벽의 기둥을 따낸 자리는 그 자리에 둔다. 따낸 자리로 들어온 구멍은 짓지 않는다', async () => {
    const ring: P2[] = [[0, 0], [1400, 0], [1400, 600], [900, 600], [900, 500], [800, 500], [800, 600], [0, 600]];
    const got = await build([top([], ring)], 100, ['상판']);
    expect([got.xs('상판'), got.r.holes.map((h) => [h.cut, h.stay, h.by])]).toEqual([[0, 800, 900, 1400], [[true, true, 0]]]);
    const far = await build([top([rect(640, 480, 780, 580)], ring)], 100, ['상판']);
    expect([far.r.halts.map((h) => h.why), far.at]).toEqual([expect.arrayContaining(['hit']), {}]);
  });
  it('빈 자리에 놓인 가전보다 그 자리가 좁아지면 어느 판에 얼마나 걸리는지 말하고 짓지 않는다. 꼭 맞으면 짓는다', async () => {
    // A(600)와 B 사이가 아니라 B의 속(764)에 선 냉장고 700: 64가 남는다. 64까지는 들어가고, 80 줄이면 두 옆판에 8씩 걸린다
    const fridge: Solid = ['*냉장고', [650, 20, 120], [700, 500, 590]];
    const [fits, tight] = [await build([fridge], 64, ['*냉장고']), await build([fridge], 80, ['*냉장고'])];
    expect([fits.r.halts, fits.at['*냉장고'], tight.r.halts.map((h) => [h.why, h.by]), tight.at]).toEqual([[], [682, 1382], [['bite', 8]], {}]);
  });
  it('줄어든 칸보다 긴 철물과 여러 장에 걸친 판이 아닌 것은 말하고 짓지 않는다. 새 길이로 바꾸기로 하면 짓고 모자란 만큼을 말한다', async () => {
    // B 속(764)을 꼭 채운 봉. 100 줄면 오른 옆판으로 100 들어간다. 세모 막대라 판도 각재도 아니다
    const rod: Solid = ['봉', [618, 200, 600], [764, 30, 30]];
    const held = await build([rod], 100, [], {}, [], ['봉']);
    expect([held.r.halts.map((h) => [h.why, Math.round(h.by)]), held.at]).toEqual([[['iron', 18]], {}]);
    const cut = await build([rod], 100, [], { cut: true }, [], ['봉']);
    expect([cut.r.halts, cut.r.short.map((x) => [x.axis, Math.round(x.by)]), cut.at.B밑]).toEqual([[], [[0, -100]], [718, 1382]]);
    // 두 장에 걸쳐 놓인 덩어리: 왼쪽 끝은 그대로, 오른쪽 끝은 100 간다
    const lump = await build([['*덩이', [20, 100, 760], [900, 300, 300]]], 100, ['*덩이']);
    expect(lump.r.halts.map((h) => [h.why, h.by])).toEqual([['stiff', 100]]);
  });
});

/** 이음이 600에 있는 두 토막. 고리는 세상의 자리로 적는다 */
const halves = (left: P2[], right: P2[]): Solid[] => ([['상판왼', left, 0, 600], ['상판오', right, 600, 1400]] as const).map(([n, ring, x0]): Solid => [n, [x0, -20, 720], [800, 600, 30], { ring: ring.map(([x, y]): P2 => [x - x0, y + 20]) }]);
describe('636차: 따낸 자리가 벽의 것인지 이음의 것인지', () => {
  const [L0, L1]: [P2[], P2[]] = [[[0, 580], [0, -20]], [[1400, -20], [1400, 580]]];
  const split = (left: P2[], right: P2[], by: number, more: Partial<RowAsk> = {}) => build(halves([...L0, ...left], [...right.slice(0, 1), ...L1, ...right.slice(1)]), by, ['상판왼', '상판오'], more);
  const plain: P2[] = [[600, -20], [600, 580]];
  it('이음에서 38 떨어진 기둥 자리는 이음이 옮겨 가도 그 자리에 남는다', async () => {
    const got = await split(plain, [[600, -20], [788, 580], [788, 490], [638, 490], [638, 580], [600, 580]], -30);
    expect([got.r.halts, got.xs('상판왼'), got.xs('상판오'), got.r.holes.map((h) => [h.cut, h.stay, h.size.map(Math.round)])]).toEqual([[], [0, 570], [570, 638, 788, 1400], [[true, true, [150, 90]]]]);
  });
  it('두 토막에 걸친 기둥은 이음이 그 안에 있는 동안 그대로 두고, 벗어나면 짓지 않는다', async () => {
    const left: P2[] = [[600, -20], [600, 490], [560, 490], [560, 580]];
    const right: P2[] = [[600, -20], [680, 580], [680, 490], [600, 490]];
    const [inside, past] = [await split(left, right, 30), await split(left, right, 100)];
    expect([inside.r.halts, inside.xs('상판왼'), inside.xs('상판오'), past.r.halts.map((h) => h.why), past.at]).toEqual([[], [0, 560, 630], [630, 680, 1400], ['out'], {}]);
  });
  it('한 토막의 귀만 따냈으면 알 수 없어 짓지 않고 묻는다. 이음과 함께 가게 고르면 함께 간다', async () => {
    const right: P2[] = [[600, -20], [680, 580], [680, 490], [600, 490]];
    const asked = await split(plain, right, 30);
    const [hole] = asked.r.holes;
    const gone = await split(plain, right, 30, { flip: [[hole!.i, hole!.nth, 0]] });
    expect([asked.r.halts.map((h) => [h.why, h.by]), asked.at, gone.r.halts, gone.xs('상판오')]).toEqual([[['post', 30]], {}, [], [630, 710, 1400]]);
  });
  it('맞은편 토막이 그 귀를 채우는 혀와 홈은 이음과 함께 가고, 앞에서 따낸 자리는 밑의 장을 따라간다', async () => {
    const got = await split([[600, -20], [600, 380], [650, 380], [650, 580]], [[600, -20], [650, 580], [650, 380], [600, 380]], 30);
    // 앞치마 개수대의 자리 [800, 1,200]은 B의 가운데(1,000 → 1,050)를 따라간다. 634차에 그 자리에 두지 않기로 뒤집어 둔 것도 그대로 간다
    const ring: P2[] = [[0, 0], [800, 0], [800, 420], [1200, 420], [1200, 0], [1400, 0], [1400, 600], [0, 600]];
    const [sink, old] = [await build([top([], ring)], 100, ['상판']), await build([top([], ring)], 100, ['상판'], (row) => ({ ...row, flip: [[row.shared[0]!.i, 0]] }))];
    expect([got.r.halts, got.xs('상판왼'), got.xs('상판오'), sink.xs('상판'), old.xs('상판')]).toEqual([[], [0, 630, 680], [630, 680, 1400], [0, 850, 1250, 1400], [0, 850, 1250, 1400]]);
  });
  it('깊이를 바꿔도 기둥 자리는 벽에서의 깊이를 지킨다: 상판의 반보다 깊어도 그렇다', async () => {
    const ring: P2[] = [[0, 0], [1400, 0], [1400, 600], [900, 600], [900, 200], [800, 200], [800, 600], [0, 600]];
    const got = await build([top([], ring)], 0, ['상판'], (row) => ({ ...row, members: row.members.map((m) => ({ ...m, out: 50 })), shared: row.shared.map((x) => ({ ...x, out: [0, 50] })) }));
    // 앞이 50 나온다: −20 → −70. 기둥의 바닥은 180에 그대로
    expect([got.r.halts, got.ys('상판')]).toEqual([[], [-70, 180, 580]]);
  });
});

it('636차: 어느 판에도 닿지 않고 장의 한가운데에 떠 있는 개수대는 장의 폭이 바뀌어도 가운데를 지킨다', async () => {
  // B는 600 ~ 1,400에서 700 ~ 1,400으로: 가운데가 1,000에서 1,050으로
  const got = await build([['그릇', [850, 150, 590], [300, 300, 130]]], 100, [], {}, ['그릇'], ['그릇']);
  expect([got.r.halts, got.at.그릇]).toEqual([[], [900, 1200]]);
});

describe('636차: 귀에서 만나는 두 줄을 함께', () => {
  // A · B는 x를 따라, C는 옆 벽(x = 0)을 따라 y = −620 ~ −20에 서서 +x를 본다. 상판은 ㄱ자 한 장이다
  const C: Solid[] = [['C왼', [0, -620, 0], [560, 18, 720]], ['C오', [0, -38, 0], [560, 18, 720]], ['C밑', [0, -602, 100], [560, 564, 18]]];
  const ell = (holes: P2[][] = []): Solid => ['상판', [0, -620, 720], [1400, 1200, 30], { ring: [[0, 0], [580, 0], [580, 600], [1400, 600], [1400, 1200], [0, 1200]], holes }];
  const both = (by: number) => (row: RowAsk, of: (name: RegExp) => number[]): RowAsk => ({ ...row, corners: [{ end: 0, deep: 620 }], also: { right: [0, 1], front: [1, 0], kits: [], flip: [], corners: [{ end: 1, deep: 60 }], members: [{ own: of(/^C/), irons: [], by, at: 0 - by, split: { how: 'even' }, tier: 0 }], shared: [{ i: of(/^상판/)[0]!, tier: 0 }] } });
  it('귀 쪽 끝은 두 벽 모두 그대로 두고 먼 끝으로 늘린다. 옆 벽의 구멍은 옆 벽의 장을 따라간다', async () => {
    // A만 100 넓히고 B는 그만큼 옮긴다: 줄이 1,500이 된다. C는 600 → 650
    const got = await build([...C, ell([rect(100, 200, 400, 400)])], 100, [], (row, of) => both(50)({ ...row, members: row.members.map((m, k) => ({ ...m, by: k ? 0 : 100 })), shared: [{ i: of(/^상판/)[0]!, tier: 0 }] }, of));
    expect([got.r.halts, got.r.also!.halts, got.xs('상판'), got.ys('상판'), got.at.A오, got.at.B오, got.ys('C왼'), got.ys('C오'), got.ys('C밑')]).toEqual([[], [], [0, 100, 400, 580, 1500], [-670, -445, -245, -20, 580], [682, 700], [1482, 1500], [-670, -652], [-38, -20], [-652, -38]]);
    // 옆 벽에서 본 구멍: 상판의 왼쪽 끝에서 300이던 가운데가 C의 가운데를 따라 −25
    expect(got.r.also!.holes.map((h) => [h.cut ?? false, h.at, h.by, h.size])).toContainEqual([false, 300, -25, [200, 300]]);
  });
  it('옆 벽의 줄이 안 되면 앞의 줄이 되어도 내지 않고, 어느 줄의 무엇 때문인지 준다', async () => {
    const got = await build([...C, ell([rect(100, 150, 400, 450)])], 100, ['상판'], both(-300));
    expect([got.r.halts, got.r.also!.halts.map((h) => h.why), got.at]).toEqual([[], expect.arrayContaining(['under']), {}]);
  });
  it('639차: 귀의 ㄱ자 장을 넓히면 옆 벽을 따라간 팔과 안쪽 귀는 그대로이고, 이 벽을 따라간 쪽만 길어진다', async () => {
    // 귀는 (−900, 560). 팔은 이 벽을 따라 x 0까지, 옆 벽을 따라 y −340까지. 팔 속의 선반 받침 구멍(−620)도 그 자리다
    const Z: Solid[] = [['Z먼', [-18, 0, 0], [18, 560, 720]], ['Z옆', [-900, -340, 0], [560, 18, 720]], ['Z밑', [-900, -322, 100], [882, 882, 18], { ring: [[0, 0], [560, 0], [560, 322], [882, 322], [882, 882], [0, 882]], holes: [rect(270, 400, 290, 420)] }]];
    const got = await build(Z, 0, [], (row, of) => ({ ...row, members: [{ own: of(/^Z/), irons: [], by: 100, at: 0, split: { how: 'even' }, tier: 0, arm: { end: 0, deep: 560 } }, ...row.members.map((m) => ({ ...m, by: 0, at: 100 }))] }));
    expect([got.r.stops, got.r.halts, got.xs('Z밑'), got.at.Z옆, got.at.Z먼, got.at.A왼]).toEqual([[], [], [-900, -630, -610, -340, 82], [-900, -340], [82, 100], [100, 118]]);
  });
  it('직각으로 만나는 줄과 귀가 있는 끝을 찾는다. 나란한 줄과 멀리 선 줄은 아니다', () => {
    const a = rowOf([1000, 600]);
    const b = { ...rowOf([600, 400]), key: 'b', right: [0, 1] as [number, number], front: [1, 0] as [number, number] };
    // 벽의 틀에서 안쪽이 +v다: b의 장들은 세상에서 x 0 ~ 560, y −1,020 ~ −20
    const put = (r: Row, u: number): Row => ({ ...r, members: r.members.map((m) => ({ ...m, box: { ...m.box, u0: m.box.u0 + u, u1: m.box.u1 + u } })) });
    expect([cornered(a, [a, put(b, -1660)]).map((x) => [x.row.key, x.ends, x.deep]), cornered(put(b, -1660), [a]).map((x) => [x.ends, x.deep]), cornered(a, [put(b, -3000), { ...a, key: 'c' }])]).toEqual([[['b', [0, 1], 620]], [[[1, 0], 60]], []]);
  });
});

it('634차: 워커에 맡길 것에는 빈 자리가 없고, 그대로인 다른 줄과 그 판은 넣지 않는다', () => {
  const r = rowOf([600, -450, 600], line([600], 'p', [1400, 2100]), { shared: [{ i: 7, on: 0, box: box(0, 1650) }, { i: 8, on: 1, box: box(0, 600) }, { i: 9, on: 0, set: 0, box: box(700, 1000) }] });
  const ask = (w: Want) => askOf(r, planRow(r, w), () => [], { flip: [], kits: [], split: 'even', cut: false });
  const [inner, outer] = [ask(want({ u1: { to: 500 }, u2: { share: true } })), ask(want({ u0: { to: 700 }, u2: { share: true } }))];
  expect([inner.members.map((m) => [m.tier, m.by, m.at]), inner.shared, outer.members.map((m) => [m.tier, m.by, m.at]), outer.shared.length]).toEqual([[[0, 0, 0], [0, -50, 50]], [{ i: 7, tier: 0 }, { i: 9, tier: 0, set: 0 }], [[0, 100, 0], [0, -100, 100], [1, 100, 0]], 3]);
});
