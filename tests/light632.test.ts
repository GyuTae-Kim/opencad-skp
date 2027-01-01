/**
 * 632차: 가구 속의 조명의 셈(src/app/lightjob.ts)과 기억(src/app/lightstore.ts). 답은 손으로 셈한 것이다. 많은 꼴은 저장소에 넣지 않은 자가 본다
 */
import { afterEach, expect, it } from 'vitest';
import type { Model } from '../src/app/checkjob';
import type { Plank } from '../src/app/holejob';
import { buysOf, cutsOf, gapTo, groupLengths, isBad, lacksOf, lengthsIn, lightAll, type LightGot, rearOf, roomsAlong, routeIn, splitLoads, type Wall } from '../src/app/lightjob';
import { blankDriver, blankProfile, blankTape, type Driver, editLights, freshLight, type KeptLight, type Lamp, lastingLight, LIGHT_KEY, type LightBook, loadLights, packLight, type Profile, readLight, resetLights, type Tape } from '../src/app/lightstore';
import { lotMark } from '../src/app/neststore';
import { type Frame, type Seen, seenIn } from '../src/convert/unmake';
import { type B, mesh, run } from './boxes';

const WORLD: Frame = [[1, 0, 0], [0, 1, 0], [0, 0, 1]];
/** 앞(y = 0)에서 본 네모: x0, y0, z0, x1, y1, z1 */
const box = (...b: number[]): Seen => seenIn(WORLD, mesh({ boxes: [b as unknown as B] }));
afterEach(() => resetLights());

it('조명은 앞에 선 칸막이에서 끊기고, 판의 살이 온 폭에 있는 데까지다. 띠는 자를 수 있는 간격으로 내린다', () => {
  const shelf = box(18, 0, 400, 782, 300, 418);
  const board = { a: 2 as const, u: 0 as const, v: 1 as const, lo: shelf.lo, hi: shelf.hi };
  const wall = box(400, 0, 18, 418, 300, 400);
  // 앞에서 100 들어온 칸막이는 가운데가 40인 조명(폭 17)을 막지 않는다. 밑으로 1.5 뜬 것은 막고(2 mm까지 본다), 5 뜬 것은 아니다
  const rooms = (c: number, stops: Seen[], side: 0 | 1 = 0, high = 2): unknown => roomsAlong(shelf, board, side, c, 17, high, stops)?.rooms.map((x) => x.map((v) => +v.toFixed(6)));
  expect([rooms(40, [wall]), rooms(40, [box(400, 100, 18, 418, 300, 400)]), rooms(40, [box(400, 0, 18, 418, 300, 398.5)]), rooms(40, [box(400, 0, 18, 418, 300, 395)]), rooms(40, [box(400, 0, 18, 418, 300, 395)], 0, 12), rooms(40, [wall], 1), rooms(5, [])])
    .toEqual([[[18, 400], [418, 782]], [[18, 782]], [[18, 400], [418, 782]], [[18, 782]], [[18, 400], [418, 782]], [[18, 782]], undefined]);
  // 1.5의 틈은 칸이 아니다
  expect(rooms(40, [wall, box(419.5, 0, 18, 437, 300, 400)])).toEqual([[18, 400], [437, 782]]);
  // 칸 382에서 두 끝을 5와 0 띄우고, 끝마개 3씩: 프로파일 371. 50 간격이면 띠 350, 어두운 끝 21. 꼭 맞으면 그대로
  expect([lengthsIn(382, [5, 0], 3, 50), lengthsIn(356, [0, 0], 3, 50).tape, lengthsIn(355.9, [0, 0], 3, 50).tape, lengthsIn(40, [0, 0], 3, 50).tape]).toEqual([{ whole: 377, cut: 371, tape: 350, dark: 21 }, 350, 300, 0]);
  // 띄울 거리가 칸보다 길면 길이는 0이다(−3이 아니다)
  expect(lengthsIn(10, [5, 8], 3, 50)).toEqual({ whole: 0, cut: 0, tape: 0, dark: 0 });
});
it('상자에서 판의 다른 면까지의 가장 짧은 거리를 잰다', () => {
  const q = [0, 0, 0, 100, 0, 0, 0, 100, 0];
  const at = (lo: number[], hi: number[]): number => +gapTo(q, 0, { lo, hi } as never).d.toFixed(4);
  // 위로 7, 빗변 x + y = 100에서 (60, 60)의 귀까지 20 ÷ √2, 지나가면 0
  expect([at([10, 10, 7], [20, 20, 9]), at([60, 60, -1], [80, 80, 1]), at([10, 10, -1], [20, 20, 1])]).toEqual([7, 14.1421, 0]);
});
it('전선은 새로 뚫는 구멍이 가장 적은 길 가운데 가장 짧은 데로 가고, 앞에서 낸 구멍은 함께 쓴다', () => {
  // 폭 800 · 높이 600의 장. 가운데의 선반(300 ~ 318)에는 100 ~ 500에만 뚫을 수 있다. 전선은 판에서 4 떨어진다
  const wall = (k: number, b: [number, number, number, number], way: Wall['way'], at: [number, number][] = [], had: number[] = []): Wall => ({ k, box: b, way, at, had });
  const walls = (had: number[] = []): Wall[] => [wall(0, [0, 18, 0, 600], 'across'), wall(1, [782, 800, 0, 600], 'across'), wall(2, [18, 782, 0, 18], 'up'), wall(3, [18, 782, 582, 600], 'up', [[30, 770]]), wall(4, [18, 782, 300, 318], 'up', [[100, 500]], had)];
  const go = (l: Wall[], from: [number, number], to: [number, number]): unknown => { const got = routeIn(l, 4, [0, 800], from, to); return typeof got === 'string' ? got : [got.long, got.through.map((t) => [t.wall, t.at, t.fresh])]; };
  // 선반 밑(700, 296)에서 윗판 위(400, 604)로: 선반은 500까지만 뚫을 수 있어 거기까지 왼쪽으로 간다
  expect(go(walls(), [700, 296], [700, 604])).toEqual([200 + 308 + 200, [[4, 500, true], [3, expect.any(Number), true]]]);
  // 앞의 전선이 200에 구멍을 냈으면 돌아가더라도 그것을 쓴다
  expect(go(walls([200]), [700, 296], [700, 604])).toEqual([500 + 308 + 500, [[4, 200, false], [3, expect.any(Number), true]]]);
  // 뚫을 데가 없는 밑판 밑과, 판에 너무 가까운 끝
  expect([go(walls(), [400, -10], [400, 604]), go(walls(), [400, 299], [400, 604])]).toEqual(['shut', 'tight']);
  // 나란히 닿은 두 장의 옆판은 한 번에 지난다
  const two = [wall(0, [0, 18, 0, 600], 'across'), wall(1, [382, 400, 0, 600], 'across', [[50, 550]]), wall(2, [400, 418, 0, 600], 'across', [[50, 300]]), wall(3, [782, 800, 0, 600], 'across'), wall(4, [0, 800, 600, 618], 'up'), wall(5, [0, 800, -18, 0], 'up')];
  expect(go(two, [200, 400], [600, 400])).toEqual([400 + 200, [[1, 300, true], [2, 300, true]]]);
  // 덮은 윗판이 높은 옆 장으로: 밑으로 돌면 447 + 399, 위로 돌면 447 + 393. 더 싼 길이 나중에 찾아진 칸의 차례가 어긋나면 846을 고른다
  const near = [wall(0, [24, 435, 330, 354], 'up', [[36, 423]]), wall(1, [24, 435, 60, 84], 'up', [[36, 82], [112, 116], [158, 423]]), wall(2, [435, 459, 0, 354], 'across', [[12, 342]]), wall(3, [0, 24, 0, 354], 'across', [[12, 342]]), wall(4, [231, 255, 84, 330], 'across', [[96, 318]]), wall(5, [24, 231, 183, 207], 'up', [[36, 219]]), wall(6, [459, 888, 360, 384], 'up', [[471, 876]]), wall(7, [483, 864, 0, 24], 'up', [[495, 852]]), wall(8, [459, 483, 0, 360], 'across', [[12, 348]]), wall(9, [864, 888, 0, 360], 'across', [[12, 348]]), wall(10, [684, 708, 24, 360], 'across', [[36, 348]])];
  const over = routeIn(near, 6, [0, 888], [267, 138], [714, 249]);
  expect(typeof over === 'string' ? over : [over.long, over.through.map((t) => t.wall)]).toEqual([840, [0, 6]]);
});
it('용량을 가장 적은 수의 안정기로 나눈다. 하나가 넘으면 나눌 수 없다', () => {
  expect([splitLoads([7, 5, 5, 4, 3], 12), splitLoads([6, 6, 6], 11), splitLoads([13], 12)]).toEqual([{ groups: [[0, 1], [2, 3, 4]], sure: true }, { groups: [[0], [1], [2]], sure: true }, null]);
  // 열셋이 넘으면 긴 것부터 넣은 것이고, 합으로 낸 하한과 같을 때만 더 줄일 수 없다고 한다
  expect([splitLoads(Array.from({ length: 13 }, () => 4), 12), splitLoads(Array.from({ length: 13 }, () => 7), 12)].map((x) => [x!.groups.length, x!.sure])).toEqual([[5, true], [13, false]]);
  expect(groupLengths([500, 382.02, 382, 381.97, 500])).toEqual([{ long: 500, n: 2 }, { long: 382.02, n: 3 }]);
});

// ── 한 장 ── 폭 800 · 깊이 300 · 높이 600, 앞이 0. 뒤판(6)의 앞면은 276. 선반(400 ~ 418)의 윗면에 다보 구멍 하나
const BOXES = { left: box(0, 0, 0, 18, 300, 600), right: box(782, 0, 0, 800, 300, 600), low: box(18, 0, 0, 782, 300, 18), top: box(18, 0, 582, 782, 300, 600), back: box(18, 276, 18, 782, 282, 582), shelf: seenIn(WORLD, mesh({ boxes: [[18, 0, 400, 300, 276, 418], [300, 0, 400, 310, 40, 418], [300, 40, 400, 310, 50, 412], [300, 50, 400, 310, 276, 418], [310, 0, 400, 782, 276, 418]] })) };
const names = Object.keys(BOXES) as (keyof typeof BOXES)[];
const seen = Object.values(BOXES);
const model = { solids: seen.map((s) => ({ tris: s.q, board: true, hard: false })), aparts: seen.map((_, i) => [i]), irons: new Map(), base: [0, 0, 0], mm: 1, rooms: seen.map(() => false), units: [{ unit: null, ask: { own: [0, 1, 2, 3, 4, 5], hard: [] }, sight: { frame: WORLD, near: [0, 1, 2, 3, 4, 5], of: (i: number) => seen[i]! }, fronts: { leaves: [], drawers: [], joints: [] } }], doors: [] } as unknown as Model;
const planks = names.map((name, k): Plank => { const { lo, hi } = seen[k]!; const a = name === 'left' || name === 'right' ? 0 : name === 'back' ? 1 : 2; const [u, v] = ([[1, 2], [0, 2], [0, 1]] as const)[a]; return { k, unit: 0, id: String(k).padStart(8, '0'), row: k, board: { a, u, v, lo, hi }, out: [0, 0, 0, 0], like: [k, 0] } as Plank; });
const idOf = (name: keyof typeof BOXES): string => planks[names.indexOf(name)]!.id;
const profile: Profile = { ...blankProfile('P'), w: 17, deep: 8, cap: 3, bar: 2000 };
const tape: Tape = { ...blankTape('T'), watt: 10, volt: 24, step: 50, most: 5000, roll: 5000 };
const driver: Driver = { ...blankDriver('D'), volt: 24, watt: 30, l: 160, w: 40, h: 30 };
const book = (more: Partial<LightBook> = {}): LightBook => ({ profiles: [profile], tapes: [tape], drivers: [driver], spare: 20, left: 6, hole: 8, back: 30, slack: 100, kerf: 4, ...more });
const lamp = (more: Partial<Lamp> = {}): Lamp => ({ id: idOf('low'), side: 0, off: 40, far: false, ends: [0, 0], profile: lotMark('P'), tape: lotMark('T'), feed: 1, through: true, all: false, skip: [], to: 0, ...more });
const kept = (lamps: Lamp[], more: Partial<KeptLight> = {}): KeptLight => ({ ...freshLight(), lamps, places: [{ id: idOf('top'), side: 1, x: 382, y: 100, far: [false, false], driver: lotMark('D'), turn: false }], ...more });
const all = (k: KeptLight, b: LightBook = book()): LightGot => run(lightAll({ model, planks, book: b, kept: k }));
const whys = (l: readonly { why: string; by?: number }[]): unknown[] => l.map((x) => [x.why, ...(x.by === undefined ? [] : [+x.by.toFixed(1)])]);

it('벽장 밑의 조명 하나: 자를 길이, 전선의 길과 구멍, 안정기의 몫, 살 것과 낼 홈', () => {
  const got = all(kept([lamp()]));
  expect([lacksOf(got), isBad(got), rearOf(seen)]).toEqual([[], false, 276]);
  const [s] = got.strips;
  // 밑판 764의 온 길이: 두 끝까지 열린 홈. 프로파일 758, 띠 750(7.5 W), 어두운 끝 8
  expect([s!.whole, s!.cut, s!.tape, s!.dark, s!.watt, s!.open]).toEqual([764, 758, 750, 8, 7.5, [true, true]]);
  expect([got.places[0]!.load, got.places[0]!.room, got.places[0]!.split]).toEqual([7.5, 24, null]);
  // 홈의 오른쪽 끝마개에서 3 안쪽(772)에서 밑판을 뚫고(18), 4 떠서, 뒤판의 앞 30(246)까지 206, 옆으로 372와 위로 582(선반과 윗판을 뚫음), 안정기(앞에서 100)까지 146, 또 4
  expect([got.wires[0]!.long, got.wires[0]!.holes.length, got.holes.map((h) => [names[h.k], h.at[1], h.n])]).toEqual([18 + 4 + 206 + 372 + 582 + 146 + 4, 3, [['low', 40, 1], ['shelf', 246, 1], ['top', 246, 1]]]);
  expect(got.holes[0]!.at[0]).toBe(772);
  // 밑판을 뚫고 올라간 전선은 속으로만 간다. 뚫지 않으면 밑판의 밑(−4)에서 시작해 밖에서 보인다
  expect([got.wires[0]!.under, all(kept([lamp({ through: false })])).wires[0]!.under]).toEqual([false, true]);
  const buys = buysOf(got, book());
  expect([buys.profiles[0]!.pieces, buys.profiles[0]!.caps, buys.profiles[0]!.lot!.count, buys.tapes[0]!.long, buys.drivers.map((x) => x.n)]).toEqual([[{ long: 758, n: 1 }], 2, 1, 750, [1]]);
  // 밑면(z = 0)에서 파는 홈: 밑을 보는 면이고, 가운데가 40인 폭 17
  const { cuts } = cutsOf(got, model);
  expect(cuts.map((c) => [c.i, c.n.map((v) => v + 0), c.deep ?? null, c.open ?? null])).toEqual([[2, [0, 0, -1], 8, [true, true]], [2, [0, 0, 1], null, null], [5, [0, 0, 1], null, null], [3, [0, 0, 1], null, null]]);
  expect(cuts[0]!.ring).toEqual([[18, 31.5, 0], [782, 31.5, 0], [782, 48.5, 0], [18, 48.5, 0]]);
});
it('부딪히거나 모자란 것을 말한다: 다보 구멍의 밑, 두께, 앞 끝, 전압과 용량, 먹일 길이, 안정기의 자리', () => {
  const strip = (l: Partial<Lamp>, b?: LightBook): unknown => whys(all(kept([lamp(l)]), b).strips.flatMap((s) => s.bad));
  const deep = (v: number): LightBook => book({ profiles: [{ ...profile, deep: v }] });
  // 선반의 밑면에서 8: 위에서 6 내려온 다보 구멍까지 4가 남는다. 앞에서 80으로 옮기면 10이 남는다
  expect([strip({ id: idOf('shelf') }), strip({ id: idOf('shelf'), off: 80 }), strip({ id: idOf('shelf') }, deep(13)), strip({}, deep(13)), strip({}, deep(18)), strip({ off: 12 }), strip({ ends: [3, 0] }), strip({}, book({ tapes: [{ ...tape, most: 700 }] })), strip({ feed: 2 }, book({ tapes: [{ ...tape, most: 700 }] }))])
    .toEqual([[['thick', 4]], [], [['thick', 5], ['cut', 0]], [['thick', 5]], [['thick', 0]], [['side', 3.5]], [['end', 3]], [['far', 700]], []]);
  // 같은 판의 두 면: 8씩 파면 사이에 2가 남는다
  expect(whys(all(kept([lamp(), lamp({ side: 1 })])).strips.flatMap((s) => s.bad)).filter((x) => (x as unknown[])[0] === 'twin')).toEqual([['twin', 2], ['twin', 2]]);
  // 밑판의 윗면(18)에 붙인 것은 그 높이만큼 비어 있어야 한다: 선반의 밑(400)까지 382. 파 넣은 것은 2면 된다
  const face = (v: number): unknown => { const got = all(kept([lamp({ side: 1 })]), book({ profiles: [{ ...profile, kind: 'face', deep: v }] })); return [got.strips.length, whys(got.lamps[0]!.bad)]; };
  expect([face(381), face(383)]).toEqual([[1, []], [0, [['none']]]]);
  // 띠가 들어가지 않아 달지 않는 토막(24에서 끝마개를 빼면 18)은 그 자리의 다른 조명과 부딪히지 않는다
  expect(all(kept([lamp(), lamp({ ends: [740, 0] })])).strips.map((s) => whys(s.bad))).toEqual([[], [['short', 18]]]);
  const place = (b: LightBook, more: Partial<KeptLight['places'][number]> = {}): unknown => whys(all(kept([lamp()], { places: [{ ...kept([]).places[0]!, ...more }] }), b).places[0]!.bad);
  // 9 W의 80%는 7.2 W: 0.3 모자란다. 12 V 안정기, 판의 왼쪽 끝에서 60이면 20 나간다. 아랫면에 달면 겹치는 것이 없다
  expect([place(book({ drivers: [{ ...driver, watt: 9 }] })), place(book({ drivers: [{ ...driver, volt: 12 }] })), place(book(), { x: 60 }), place(book(), { side: 0 }), place(book(), { side: 0, x: 60 })]).toEqual([[['over', 0.3]], [['volt', 24]], [['past', 20]], [], [['past', 20], ['bump']]]);
  // 폭 17의 홈에 지름 17의 구멍은 두 벽을 스친다
  expect(whys(all(kept([lamp()]), book({ hole: 17 })).holes[0]!.bad)).toEqual([['wide', 17]]);
});
/** 판 하나를 바꾼 장의 답 */
const swapped = (name: keyof typeof BOXES, to: Seen, k: KeptLight): LightGot => {
  const i = names.indexOf(name);
  const own = seen.with(i, to);
  const units = model.units.map((u) => ({ ...u, sight: { ...u.sight, of: (j: number) => own[j]! } }));
  return run(lightAll({ model: { ...model, solids: model.solids.with(i, { ...model.solids[i]!, tris: to.q }), units } as unknown as Model, planks: planks.map((p) => (p.k === i ? { ...p, board: { ...p.board, lo: to.lo, hi: to.hi } } : p)), book: book(), kept: k }));
};
it('면을 나누다 생긴 넓이 없는 세모가 판의 끝에 있어도, 끝까지 열린 홈의 끝에 살이 모자란다고 하지 않는다', () => {
  const low = seenIn(WORLD, Float64Array.from([...BOXES.low.q, 782, 0, 0, 782, 300, 18, 782, 150, 9]));
  expect(swapped('low', low, kept([lamp()])).strips.map((s) => [s.open, s.bad])).toEqual([[[true, true], []]]);
});
it('이미 난 넓은 구멍의 속에는 뚫지 않는다: 벽에서 멀어도 살이 없다', () => {
  // 선반의 734 ~ 776, 앞에서 226 ~ 266에 네모난 구멍. 오른쪽에는 772까지만 뚫을 수 있어(끝에서 10) 남길 살이 모자라고, 왼쪽은 724까지다. 안정기는 755라, 속이 비었으면 거기로 바로 내려가는 것이 가장 짧다
  const shelf = seenIn(WORLD, mesh({ boxes: [[18, 0, 400, 734, 276, 418], [734, 0, 400, 776, 226, 418], [734, 266, 400, 776, 276, 418], [776, 0, 400, 782, 276, 418]] }));
  const k = names.indexOf('shelf');
  const got = swapped('shelf', shelf, kept([lamp()], { places: [{ ...kept([]).places[0]!, x: 737 }] }));
  const hole = got.holes.find((h) => h.k === k)!;
  expect([hole.at[0] <= 724.01, got.holes.flatMap((h) => h.bad), got.wires[0]!.stuck]).toEqual([true, [], null]);
});
it('비운 값은 0이 아니다: 그것이 드는 셈을 하지 않고 무엇이 비었는지 준다', () => {
  const lacks = (k: KeptLight, b: LightBook = book()): unknown => { const got = all(k, b); return [lacksOf(got), got.strips.length, got.wires.length]; };
  expect([lacks(kept([lamp({ off: null })])), lacks(kept([lamp()]), book({ tapes: [{ ...tape, step: null }] })), lacks(kept([lamp()]), book({ spare: null })), lacks(kept([lamp()]), book({ hole: null })), lacks(kept([lamp()]), book({ left: null })), lacks(kept([lamp({ to: -1 })], { places: [] })), lacks(kept([lamp()]), book({ drivers: [{ ...driver, watt: null }] }))])
    .toEqual([[['off'], 0, 0], [['step'], 0, 0], [['spare'], 1, 1], [['hole'], 1, 0], [['left'], 1, 0], [['to'], 1, 0], [['dwatt'], 1, 1]]);
});
it('기억은 넣지 않은 칸을 비운 채로 읽고, 알아볼 수 없는 것만 버린다. 이은 파일에서는 자리로만 아는 판을 뺀다', () => {
  const at = new Map<string, string>();
  const store = { getItem: (k: string) => at.get(k) ?? null, setItem: (k: string, v: string) => void at.set(k, v) } as unknown as Storage;
  expect(editLights(store, (b) => { Object.assign(b, book({ slack: null })); })).toBe(true);
  expect(loadLights(store)).toEqual(book({ slack: null }));
  store.setItem(LIGHT_KEY, JSON.stringify({ v: 1, p: [['A', 'nail', -5, '7', 0]], r: [120, 0] }));
  expect(loadLights(store)).toMatchObject({ profiles: [{ ...blankProfile('A'), cap: 0 }], tapes: [], spare: null, left: 0, hole: null });
  const k = kept([lamp({ off: -3, ends: [0, null], skip: [1], to: 1 }), lamp({ id: '@1/2~3', to: 0 })], { places: [{ ...kept([]).places[0]!, id: '@4' }, kept([]).places[0]!], switches: [{ id: '0123abcd', side: 0, x: 0, y: null, far: [true, false], d: 12, to: 0 }], buy: [['P · 2000 mm', 3]] });
  expect(readLight(JSON.parse(JSON.stringify(packLight(k))))).toEqual(k);
  // 첫 안정기가 빠지면 둘째가 처음이 되고, 첫째에 물린 것은 고르지 않은 것이 된다
  expect([readLight({}), lastingLight(k)]).toEqual([null, { lamps: [{ ...k.lamps[0]!, to: 0 }], places: [k.places[1]], switches: [{ ...k.switches[0]!, to: -1 }], buy: [] }]);
});
