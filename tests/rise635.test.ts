/**
 * 635차: 이어진 장들의 높이나 깊이를 줄째로 바꾸기(src/app/rowjob.ts raise, 워커의 src/convert/rowed.ts rise). 화면은 tests/app/back635.test.ts. 답은 손으로 셈한 것이다. 많은 꼴(장 둘 ~ 다섯의 부엌을 새 높이와 깊이로 처음부터 지은 것과 견줌)은 저장소에 넣지 않은 자가 본다
 */
import { describe, expect, it } from 'vitest';
import { apartsOf, pieceOf } from '../src/app/apartmesh';
import type { Box } from '../src/app/install';
import type { PlateList, RowAsk, RowReport } from '../src/app/protocol';
import { askOf, linked, type Member, planRow, raise, raised, type Rise, type Row, stays, tallOf, usual } from '../src/app/rowjob';
import { packRow, readRow } from '../src/app/rowstore';
import { readTree } from '../src/app/tree';
import { fittedPlates, sceneToPlates } from '../src/convert/platesjob';
import { type Scene, scopeOf } from './finishents';
import { rect, rowed, type Solid } from './rowents';

const box = (u0: number, u1: number, z0 = 0, z1 = 720, v1 = 560): Box => ({ u0, u1, v0: 0, v1, z0, z1 });
const unit = (key: string, b: Box): Member => ({ key, kind: 'unit', no: 1, own: [1], x0: b.u0, x1: b.u1, box: b });
/** 장 600 · 800과 키 큰 장 600, 이어진 상판(앞으로 20 나옴)과 걸레받이 */
const row = (more: Partial<Row> = {}): Row => ({ key: 'r', wall: 0, tier: 'floor', members: [unit('a', box(0, 600)), unit('b', box(600, 1400)), unit('t', box(1400, 2000, 0, 2100, 600))], others: [], shared: [{ i: 7, on: 0, box: { u0: 0, u1: 1400, v0: 0, v1: 580, z0: 720, z1: 750 } }, { i: 8, on: 0, box: { u0: 0, u1: 1400, v0: 510, v1: 525, z0: 0, z1: 95 } }], rest: [], room: [null, null], right: [1, 0], front: [0, -1], from: 0, ...more });
const want = (more: Partial<Rise>): Rise => ({ high: null, deep: null, hold: 'low', still: new Map(), ...more });
const ups = (r: Row, w: Rise, rows: Row[] = [r]) => { const p = raise(r, rows, w); return { units: p.rows[0]!.units.map((x) => [x.m.key, ...x.up, x.out]), shared: p.rows[0]!.shared.map((x) => [x.s.i, ...x.up, ...x.out]), fails: p.fails.map((f) => [f.why, +f.by.toFixed(2), f.keys.join(), f.i]), space: p.space }; };

describe('635차: 줄째로 높이와 깊이를 정한다', () => {
  it('키 큰 장은 그대로 두고 나머지의 윗면을 맞춘다. 걸레받이는 밑에 남고 상판은 통째로 올라간다', () => {
    const r = row();
    expect([usual([720, 2100, 720.4]), usual([579, 580, 580]), stays(r, r.members[2]!, new Map()), ups(r, want({ high: 800 }))]).toEqual([720, 580, true, { units: [['a', 0, 80, 0], ['b', 0, 80, 0], ['t', 0, 0, 0]], shared: [[7, 80, 80, 0, 0], [8, 0, 0, 0, 0]], fails: [], space: null }]);
  });
  it('깊이는 앞만 나온다: 상판은 앞 내민 길이 20을 지키며 깊어지고, 걸레받이는 함께 나온다', () => {
    expect(ups(row(), want({ deep: 600 }))).toEqual({ units: [['a', 0, 0, 40], ['b', 0, 0, 40], ['t', 0, 0, 0]], shared: [[7, 0, 0, 0, 40], [8, 0, 0, 40, 40]], fails: [], space: null });
  });
  it('문이 1 mm 더 나온 장도 몸통의 깊이로 재어 같은 만큼 나온다', () => {
    const r = row();
    const doors = { ...r, members: r.members.map((m, k) => ({ ...m, deep: [0, m.box.v1] as [number, number], box: { ...m.box, v1: m.box.v1 + 19 + k } })) };
    expect(ups(doors, want({ deep: 600 })).units.map((u) => u[3])).toEqual([40, 40, 0]);
    expect(ups(doors, want({ deep: 600 })).shared.map((s) => s.slice(3))).toEqual([[0, 40], [40, 40]]);
  });
  it('발 위에 선 장은 그린 바닥에서 잰다. 그대로 두기로 한 장에까지 걸친 상판이면 어느 장 때문인지 말한다', () => {
    const r = row({ floor: -100 });
    expect([tallOf(r, r.members[0]!), ups(r, want({ high: 850 })).units[0], ups(r, want({ high: 850, still: new Map([['b', true]]) })).fails]).toEqual([820, ['a', 0, 30, 0], [['over', 0, 'b', 7]]]);
  });
  it('위의 벽장과의 사이를 앞뒤로 준다. 넘으면 겹친다고, 얹힌 장이면 어긋난다고, 천장을 넘으면 얼마나 넘는지 말한다', () => {
    const above = (z: number): Row => row({ others: [unit('p', box(0, 1400, z, z + 700, 330))], roof: 2400 });
    expect([ups(above(1400), want({ high: 800 })).space, ups(above(900), want({ high: 920 })).fails, ups(above(720), want({ high: 750 })).fails.map((f) => f.slice(0, 3)), ups(row({ roof: 2150 }), want({ high: 2200, still: new Map([['t', false], ['a', true], ['b', true]]) })).fails.map((f) => f.slice(0, 3))]).toEqual([[650, 570], [['clash', 20, 'a,p', undefined], ['clash', 20, 'b,p', undefined], ['clash', 50, 'p', 7]], [['atop', 30, 'a,p'], ['atop', 30, 'b,p']], [['roof', 50, 't']]]);
  });
  it('벽에 건 줄은 밑면이나 윗면을 두고 바꾼다', () => {
    const r = row({ tier: 'hung', members: [unit('p', box(0, 600, 1400, 2100, 330)), unit('q', box(600, 1400, 1400, 2100, 330))], shared: [] });
    expect([ups(r, want({ high: 800 })).units, ups(r, want({ high: 800, hold: 'top' })).units]).toEqual([[['p', 0, 100, 0], ['q', 0, 100, 0]], [['p', -100, 0, 0], ['q', -100, 0, 0]]]);
  });
  it('높이는 윗면이 이어진 옆 벽의 줄도 함께 바꾸고, 깊이는 ㄱ자로 이은 상판에서 안 된다고 한다', () => {
    // 옆 벽의 장: 그 줄의 오른쪽은 −y, 앞은 +x. 모형의 자리로 x 0 ~ 560, y −1,640 ~ −640
    const side = row({ key: 's', wall: 1, members: [unit('c', { u0: 640, u1: 1640, v0: 0, v1: 560, z0: 0, z1: 720 })], shared: [], right: [0, -1], front: [1, 0] });
    const main = row({ shared: [{ i: 9, on: 0, box: { u0: 0, u1: 1400, v0: 0, v1: 1640, z0: 720, z1: 750 } }] });
    expect([linked(main, [main, side], new Map()).map((r) => r.key), linked(main, [main, { ...side, members: [unit('c', { ...side.members[0]!.box, z1: 900 })] }], new Map()).length, ups(main, want({ deep: 600 }), [main, side]).fails.map((f) => [f[0], f[3]])]).toEqual([['r', 's'], 1, [['over', 9]]]);
    const ask = askOf(main, planRow(main, { long: null, hold: 'left', how: 'even', follow: true, of: new Map() }), () => [], { flip: [], kits: [], split: 'even', cut: false }, raise(main, [main, side], want({ high: 800 })));
    expect([ask.members.map((m) => [m.tier, m.by, m.at, m.up]), raised(raise(main, [main], want({ high: 720 })))]).toEqual([[[0, 0, 0, [0, 80]], [0, 0, 0, [0, 80]], [0, 0, 0, undefined], [2, 0, 0, [0, 80]]], false]);
  });
  it('넣은 것을 기억하고 이상한 것은 버린다', () => {
    const k = { at: 'r', long: null, hold: 'left' as const, how: 'even' as const, split: 'even' as const, follow: true, cut: false, items: [{ key: 't', to: null, share: false, lo: null, hi: null, still: false }], flip: [], high: 850, deep: 600, hang: 'top' as const };
    expect([readRow(JSON.parse(JSON.stringify(packRow(k)))), readRow({ z: -3, d: 'x', t: 1 })]).toEqual([k, null]);
  });
});

// ───────────────────────── 짓기 ─────────────────────────

const cab = (k: string, x: number, w: number): Solid[] => [[`${k}왼`, [x, 0, 0], [18, 560, 720]], [`${k}오`, [x + w - 18, 0, 0], [18, 560, 720]], [`${k}밑`, [x + 18, 0, 100], [w - 36, 560, 18]], [`${k}뒤`, [x + 18, 546, 118], [w - 36, 8, 602]]];
type Extra = Partial<Pick<RowAsk['members'][number], 'up' | 'out'>>;
/** 장 둘(앞이 y = 0, 뒤가 560)과 함께 쓰는 것들. 부품마다의 상자 */
async function build(grow: Extra, extra: readonly (readonly [Solid, Partial<RowAsk['shared'][number]>])[], irons: readonly Solid[] = []): Promise<{ r: RowReport; at: Record<string, number[][]>; ys: (n: string) => number[] }> {
  const scene = rowed([], [...cab('A', 0, 600), ...cab('B', 600, 800), ...irons, ...extra.map((x) => x[0])]);
  const scope = scopeOf(scene);
  const list = sceneToPlates(scene, 'a.skp', scope).plates as PlateList;
  const named = (s: Scene, l: PlateList) => { const t = readTree(s)!; return apartsOf({ scene: s, tree: t }, l).map((a) => ({ a, name: t.definitionNames[t.definition[a.node]!]! })); };
  const all = named(scene, list);
  const of = (f: (n: string) => boolean): number[] => all.flatMap(({ name }, i) => (f(name) ? [i] : []));
  const metal = irons.map(([n]) => of((x) => x === n));
  const member = (k: string, more: { irons: number[][] }) => ({ own: of((n) => n.startsWith(k) && !irons.some((x) => x[0] === n)), ...more, by: 0, at: 0, split: { how: 'even' as const }, tier: 0, ...grow });
  const row: RowAsk = { right: [1, 0], front: [0, -1], kits: [], flip: [], members: [member('A', { irons: metal }), member('B', { irons: [] })], shared: extra.flatMap(([[n], more]) => of((x) => x === n).map((i) => ({ i, tier: 0, ...more }))) };
  const got = await fittedPlates(scene, 'a.skp', { ...scope, plates: { ...scope.plates, fit: { row } } });
  const pts = new Map<string, number[]>();
  if (got.made) { const s = { ...scene, ...got.made, meta: { ...scene.meta, ...got.made.meta } } as Scene; for (const { a, name } of named(s, got.plates as PlateList)) pts.set(name, [...pieceOf({ scene: s }, a, [0, 0, 0]).tris]); }
  const span = (l: number[], c: number): number[] => { const v = l.filter((_, k) => k % 3 === c).map((x) => +x.toFixed(1)); return [v.reduce((m, x) => Math.min(m, x), Infinity), v.reduce((m, x) => Math.max(m, x), -Infinity)]; };
  return { r: got.rowed!, at: Object.fromEntries([...pts].map(([n, l]) => [n, [span(l, 1), span(l, 2)]])), ys: (n) => [...new Set(pts.get(n)!.filter((_, k) => k % 3 === 1).map((x) => +x.toFixed(1)))].sort((a, b) => a - b) };
}

describe('635차: 줄째로 바꾼 가구를 짓는다', () => {
  const top = (holes: [number, number][][]): Solid => ['상판', [0, -20, 720], [1400, 580, 30], { holes }];
  it('높이: 옆판과 뒤판이 늘고 밑판은 그 자리에, 상판과 그 위의 수전은 통째로 올라간다', async () => {
    const got = await build({ up: [0, 80] }, [[top([rect(900, 100, 1200, 400)]), { up: [80, 80] }], [['걸레받이', [0, 50, 0], [1400, 15, 95]], {}], [['*수전', [1000, 440, 750], [20, 20, 200]], { set: 0, up: [80, 80] }]]);
    expect([got.r.stops, got.r.halts, got.at.A왼, got.at.B밑, got.at.A뒤, got.at.상판, got.at.걸레받이, got.at['*수전']]).toEqual([[], [], [[0, 560], [0, 800]], [[0, 560], [100, 118]], [[546, 554], [118, 800]], [[-20, 560], [800, 830]], [[50, 65], [0, 95]], [[440, 460], [830, 1030]]]);
  });
  it('깊이: 앞이 40 나오고 뒤는 그대로다. 가운데의 구멍은 20, 뒤의 구멍은 제자리, 그 속의 그릇도 함께 간다', async () => {
    // 상판의 깊이 580에서 앞뒤로 140씩 남긴 구멍(모형에서 120 ~ 420)은 가운데다
    const got = await build({ out: 40 }, [[top([rect(900, 140, 1200, 440)]), { out: [0, 40] }], [['걸레받이', [0, 50, 0], [1400, 15, 95]], { out: [40, 40] }], [['*그릇', [920, 140, 600], [260, 260, 148]], { set: 0 }]]);
    expect([got.r.halts, got.at.A왼![0], got.at.B뒤![0], got.ys('상판'), got.at.걸레받이![0], got.at['*그릇']![0]]).toEqual([[], [-40, 560], [546, 554], [-60, 100, 400, 560], [10, 25], [120, 380]]);
    // 개수대 구멍(앞뒤 100씩)과 그 뒤의 수전 구멍: 큰 것이 이끈다
    const pair = await build({ out: 40 }, [[top([rect(900, 100, 1200, 480), rect(1030, 520, 1060, 550)]), { out: [0, 40] }]]);
    expect(pair.ys('상판')).toEqual([-60, 60, 440, 480, 510, 560]);
    const back = await build({ out: 40 }, [[top([rect(900, 220, 1200, 520)]), { out: [0, 40] }]]);
    expect(back.ys('상판')).toEqual([-60, 200, 500, 560]);
  });
  it('얕아진 장보다 긴 레일은 어느 쪽으로 얼마나 들어가는지 말하고 짓지 않는다', async () => {
    // 레일 500(y 20 ~ 520). 560 → 460이면 뒤판(546 ~ 554)은 그대로이고 앞이 100 들어온다: 레일은 앞을 따라가 뒤판에 걸린다
    const got = await build({ out: -100 }, [], [['레일', [20, 20, 300], [12, 500, 30]]]);
    expect([got.r.halts.map((h) => [h.why, h.axis, h.by]), got.at]).toEqual([[['iron', 1, 8]], {}]);
  });
  it('낮아진 상판이 그 밑의 가전에 걸리면 짓지 않는다', async () => {
    const got = await build({ up: [0, -40] }, [[top([]), { up: [-40, -40] }], [['*세척기', [640, 20, 0], [700, 500, 700]], { set: 0 }]]);
    expect([got.r.halts.map((h) => [h.why, h.by]), got.at]).toEqual([[['bite', 20]], {}]);
  });
});
