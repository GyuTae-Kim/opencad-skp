/**
 * 631차: 벽에 다는 장의 고정의 셈(src/app/hangjob.ts)과 기억(src/app/hangstore.ts). 답은 손으로 셈한 것이다. 많은 꼴은 저장소에 넣지 않은 자가 본다
 */
import { afterEach, expect, it } from 'vitest';
import { forcesOf, gridOf, placeFix, type PlaceAsk, smallTrays, spansAt, studsIn } from '../src/app/hangjob';
import { blankFix, editHangs, type Fix, freshHang, HANG_KEY, lastingHang, loadHangs, noStuds, packHang, readHang, resetHangs } from '../src/app/hangstore';
import { type Frame, type Seen, seenIn } from '../src/convert/unmake';

const WORLD: Frame = [[1, 0, 0], [0, 1, 0], [0, 0, 1]];
/** 벽의 틀의 네모: 벽을 따라 · 벽에서 앞으로 · 위 */
const box = (u0: number, u1: number, v0: number, v1: number, z0: number, z1: number): Seen => {
  const p = [u0, u1].flatMap((u) => [v0, v1].flatMap((v) => [z0, z1].map((z) => [u, v, z])));
  const quad = (a: number, b: number, c: number, d: number): number[] => [a, b, c, a, c, d].flatMap((i) => p[i]!);
  return seenIn(WORLD, Float64Array.from([...quad(0, 1, 3, 2), ...quad(4, 6, 7, 5), ...quad(0, 4, 5, 1), ...quad(2, 3, 7, 6), ...quad(0, 2, 6, 4), ...quad(1, 5, 7, 3)]));
};
/** 폭 800 · 높이 600의 장: 옆판 둘, 벽에서 18 뜬 뒤판, 벽에 닿은 가로대(높이 100, 위 끝에서 18 아래) */
const parts = (rail = true): Seen[] => [box(0, 18, 0, 300, 0, 600), box(782, 800, 0, 300, 0, 600), box(18, 782, 0, 300, 0, 18), box(18, 782, 0, 300, 582, 600), box(18, 782, 18, 24, 18, 582), ...(rail ? [box(18, 782, 0, 18, 482, 582)] : [])];
const fix = (more: Partial<Fix> = {}): Fix => ({ ...blankFix('나사'), hold: 50, pull: 500, gap: 100, edge: 20, thin: 12, ...more });
const ask = (more: Partial<PlaceAsk> = {}): PlaceAsk => ({ fix: fix(), factor: 1, poses: [{ pose: 'shut', loads: [{ n: 400, u: 400, v: 150 }] }], box: [0, 800, 0, 600], boards: parts(), back: 0, studs: [150, 450, 650], wide: null, blocks: [], ...more });
afterEach(() => resetHangs());

it('무게를 고르게 나누고 쏠린 만큼을 먼 것에 더한다. 뽑는 힘은 아래 변에서의 높이에 비례한다', () => {
  // 가운데의 400 N: 200씩. 뽑는 모멘트 400 × 150 = 60000을 높이 500의 둘이: 60씩
  expect(forcesOf([{ n: 400, u: 400, v: 150 }], [{ u: 100, z: 500 }, { u: 700, z: 500 }], 0)).toEqual([{ down: 200, out: 60 }, { down: 200, out: 60 }]);
  // 왼쪽에서 1/4에 실으면 지렛대대로 3 : 1
  const [a, b] = forcesOf([{ n: 400, u: 250, v: 150 }], [{ u: 100, z: 500 }, { u: 700, z: 500 }], 0);
  expect([a!.down, b!.down, a!.out, b!.out].map((v) => +v.toFixed(6))).toEqual([300, 100, 90, 30]);
  // 두 줄(500 · 250)이면 뽑는 힘은 2 : 1, 모멘트의 합은 60000: 2 · 500 · 2t + 2 · 250 · t = 60000 → t = 24
  const two = forcesOf([{ n: 400, u: 400, v: 150 }], [{ u: 100, z: 500 }, { u: 700, z: 500 }, { u: 100, z: 250 }, { u: 700, z: 250 }], 0);
  expect(two.map((f) => [f.down, +f.out.toFixed(6)])).toEqual([[100, 48], [100, 48], [100, 24], [100, 24]]);
});
it('나사는 벽에 닿는 판을 지나고 그 끝에서 떨어진 데에만 놓는다. 각재가 있으면 그 가운데에만', () => {
  const grid = gridOf(parts(), 0);
  // 가로대: 482 ~ 582에서 20씩 안쪽. 그 밖은 벽에서 뜬 뒤판이나 옆판의 두께(300)다
  expect([spansAt(grid, 562, 20, 12), spansAt(grid, 563, 20, 12), spansAt(grid, 300, 20, null)]).toEqual([[[38, 762]], [], []]);
  const got = placeFix(ask());
  expect([got.miss, got.dots]).toEqual([null, [{ u: 150, z: 562 }, { u: 650, z: 562 }]]);
  // 몫: 200 ÷ (50 × 9.80665) + 60000 ÷ (2 · 562) ÷ 500
  expect(got.worst).toBeCloseTo(200 / 490.3325 + 60000 / 1124 / 500, 9);
  // 두 장으로 이은 뒤판은 이음새도 판의 끝이다: 가운데(400)에서 20 안쪽에는 놓지 않는다
  const seam = gridOf([box(18, 400, 0, 18, 18, 582), box(400, 782, 0, 18, 18, 582)], 0);
  expect(spansAt(seam, 300, 20, 12)).toEqual([[38, 380], [420, 762]]);
  // 콘센트가 650의 각재를 가리면 150과 450으로, 쏠린 만큼 더 든다
  const near = placeFix(ask({ blocks: [[600, 700, 500, 600]] }));
  expect([near.dots.map((p) => p.u), near.miss]).toEqual([[150, 450], null]);
  expect(near.force[1]!.down).toBeCloseTo((400 * 250) / 300, 9);
});
it('놓지 못하거나 모자라면 까닭을 말하고, 들 때까지 고정을 늘린다', () => {
  const miss = (more: Partial<PlaceAsk>): unknown[] => { const p = placeFix(ask(more)); return [p.miss, p.by, p.dots.length]; };
  expect([
    miss({ boards: parts(false) }), miss({ fix: fix({ thin: 25 }) }), miss({ studs: [900] }), miss({ studs: [400] }), miss({ factor: 3 }), miss({ factor: 3, fix: fix({ row: 40 }) }), miss({ factor: 3, studs: null }), miss({ fix: fix({ most: 200 }) }), miss({ fix: fix({ kind: 'hanger', drop: 40, edge: 30 }), studs: null }), miss({ fix: fix({ kind: 'hanger', drop: 40, edge: 30 }), studs: [60, 740], wide: 30 }), miss({ fix: fix({ kind: 'rail', drop: 40 }), boards: parts(false) }),
  ]).toEqual([
    // 뒤판이 18 떠 있음 · 가로대와 뒤판을 더한 24보다 두꺼워야 함 · 각재 없음 · 하나뿐 · 셋을 다 써도 모자람 · 두 줄이면 넷 · 어디나면 넷
    ['gap', 18, 0], ['thin', 24, 0], ['none', undefined, 0], ['one', undefined, 0], ['few', undefined, 3], [null, undefined, 4], [null, undefined, 4],
    // 200 안에 이웃한 각재는 450과 650뿐인데, 무게가 그 왼쪽(400)이라 450이 400 N을 넘게 받는다. 걸이는 옆판의 안쪽 면에서 30(48과 752): 각재 60과 740에서 12씩 벗어나 폭 30의 안이다. 걸이 레일은 뒤판을 보지 않는다
    ['few', undefined, 2], [null, undefined, 2], [null, undefined, 2], [null, undefined, 2],
  ]);
});
it('좁고 얕은 서랍도 찾아, 속의 물건과 뺀 자세를 셈에 넣는다. 칸막이로 나눈 칸은 서랍이 아니다', () => {
  // 폭 280 · 깊이 200(앞이 0)의 장. 서랍 통은 218 × 160 × 120이고 널이 18이라 위에서 보면 절반쯤이 널이다
  const cab = [box(0, 18, 0, 200, 0, 700), box(262, 280, 0, 200, 0, 700), box(18, 262, 0, 200, 0, 18), box(18, 262, 0, 200, 682, 700), box(18, 262, 188, 200, 18, 682)];
  const tray = (z: number): Seen[] => [box(31, 49, 0, 160, z, z + 120), box(231, 249, 0, 160, z, z + 120), box(49, 231, 0, 18, z, z + 120), box(49, 231, 142, 160, z, z + 120), box(49, 231, 18, 142, z + 10, z + 19), box(20, 260, -18, 0, z - 20, z + 160)];
  const found = (l: Seen[]): unknown[] => smallTrays({ ask: { own: l.map((_, i) => i) }, sight: { of: (i) => l[i]! }, fronts: { drawers: [], leaves: [] } }, l.map(() => ({ board: true }))).map((x) => [[...x.own].sort((a, b) => a - b), x.lo, x.hi]);
  expect(found([...cab, ...tray(40)])).toEqual([[[5, 6, 7, 8, 9, 10], [20, -18, 20], [260, 160, 200]]]);
  // 밑판에 세운 칸막이 둘이 선반을 받치고 앞을 널로 막은 칸
  expect(found([...cab, box(60, 78, 0, 188, 18, 300), box(200, 218, 0, 188, 18, 300), box(18, 262, 0, 188, 300, 318), box(78, 200, 0, 188, 100, 118), box(60, 218, -18, 0, 60, 300)])).toEqual([]);
});
it('각재의 자리와 넣은 값을 읽고 기억한다. 비운 칸은 0이 아니다', () => {
  expect([studsIn({ ...noStuds(), how: 'even', first: 100, pitch: 450 }, 50, 1400), studsIn({ ...noStuds(), how: 'even', first: 100 }, 0, 1000), studsIn({ ...noStuds(), how: 'list', at: [700, 300] }, 10, 0), studsIn({ ...noStuds(), how: 'any' }, 0, 0), studsIn(noStuds(), 0, 0)]).toEqual([[150, 600, 1050], undefined, [310, 710], null, undefined]);
  expect(editHangs(localStorageLike(), (b) => { b.fixes.push(fix({ name: 'A', drop: 0 })); b.factor = 2; })).toBe(true);
  expect(loadHangs(store)).toEqual({ fixes: [fix({ name: 'A', drop: 0 })], factor: 2, clear: null });
  store.setItem(HANG_KEY, JSON.stringify({ v: 1, l: [['B', 'nail', -5, '7', 0, 3]], f: 0 }));
  expect(loadHangs(store)).toEqual({ fixes: [{ ...blankFix('B'), most: 3 }], factor: null, clear: null });
  const kept = { ...freshHang(), fix: '0123abcd', goods: { kg: 0, each: false }, tie: true, walls: [['u3', { ...noStuds(), how: 'even' as const, first: 0, pitch: 400 }], ['p@4', noStuds()]] as [string, ReturnType<typeof noStuds>][], own: [{ no: 2, on: false, goods: { kg: 5, each: true }, fix: '' }], buy: [['A', 4]] as [string, number][] };
  expect(readHang(JSON.parse(JSON.stringify(packHang(kept))))).toEqual(kept);
  expect([readHang({}), lastingHang(kept)]).toEqual([null, { ...kept, walls: [kept.walls[0]], buy: [] }]);
});
const kept = new Map<string, string>();
const store = { getItem: (k: string) => kept.get(k) ?? null, setItem: (k: string, v: string) => void kept.set(k, v) } as unknown as Storage;
function localStorageLike(): Storage { return store; }
