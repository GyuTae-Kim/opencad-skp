/**
 * 618차: 누운 판의 처짐(src/convert/sag.ts), 받침을 형상에서 읽기(src/convert/bears.ts), 앞으로 넘어짐(src/convert/tip.ts). 화면은 tests/app/checks604.test.ts
 * 답은 보와 판의 책에 있는 식이거나 손으로 셈한 모멘트다. 무작위로 지은 장을 다른 길의 셈(릿츠)과 견주는 것은 저장소에 넣지 않았다
 */
import { describe, expect, it } from 'vitest';
import { type BearAsk, type BearValues, sagAll, tipAll } from '../src/app/bearjob';
import type { Model } from '../src/app/checkjob';
import { matMark } from '../src/app/loadworld';
import type { PlateList } from '../src/app/protocol';
import { frontsOf, Sight, type Solid } from '../src/convert/clash';
import { actsOf } from '../src/convert/slides';
import { footOf, lyingIn, massOf } from '../src/convert/bears';
import { type Hold, ribOf, sagOf } from '../src/convert/sag';
import { G, hooksOf, tipOf } from '../src/convert/tip';
import { type Box, boxTris, run } from './sizeents';

const [L, D, T, E, Q] = [900, 300, 18, 2500, 0.001];
const I = (D * T ** 3) / 12;
const line = (x: number, more: Partial<Hold> = {}): Hold => ({ x0: x, x1: x, y0: 0, y1: D, ...more });
const sag = (holds: Hold[], more: Partial<Parameters<typeof sagOf>[0]> = {}): number | null => { const r = sagOf({ size: [L, D, T], e: [E, E], q: Q, holds, ...more }); return r && r.most; };
/** 식의 답과의 비. 1% 안이면 1 */
const near = (got: number | null, want: number, tol = 0.01): boolean => got !== null && Math.abs(got / want - 1) < tol;

describe('618차: 처짐', () => {
  const beam = (Q * D * L ** 4) / E / I;
  it('양 끝이 얹힌 것은 5/384, 물린 것은 그 5분의 1, 가운데를 받친 것은 두 칸의 보, 네 변을 받친 네모는 0.00406이다', () => {
    const ends = [line(0), line(L)];
    const d = (E * T ** 3) / 12;
    const edges: Hold[] = [line(0), line(D), { x0: 0, x1: D, y0: 0, y1: 0 }, { x0: 0, x1: D, y0: D, y1: D }];
    expect([near(sag(ends), (5 / 384) * beam), near(sag([line(0, { fixed: true }), line(L, { fixed: true })]), beam / 384), near(sag([...ends, line(L / 2)]), beam / 16 / 184.6), near(sag(edges, { size: [D, D, T] }), (0.00406 * Q * D ** 4) / d)]).toEqual([true, true, true, true]);
    // 결이 가로로 가면 그 쪽의 계수만 듣는다. 받침이 하나면 떨어진다
    expect([near(sag(ends, { e: [E, 300] }), (5 / 384) * beam), sag([line(0)]), sag([])]).toEqual([true, null, null]);
  });
  it('634차: 한 쪽으로만 휘는 판의 처짐은 깊이와 상관이 없다: 촘촘히 받친 깊은 선반의 트인 앞이 헛되이 더 처지지 않는다', () => {
    const at = (d: number): number | null => sag([0, 146, 336, 500].map((x) => line(x, { y1: d })), { size: [500, d, 9] });
    expect([200, 580, 1200].map((d) => near(at(d), at(50)!, 1e-6))).toEqual([true, true, true]);
  });
  it('뒤까지 받치면 덜 처지고, 앞 띠는 합친 단면만큼 뻣뻣하게 한다. 띠에서 먼 뒤는 온 단면이 함께 버틴다는 식보다 더 처진다', () => {
    const [free, back] = [sag([line(0), line(L)])!, sag([line(0), line(L), { x0: 0, x1: L, y0: D, y1: D }])!];
    expect(back / free).toBeGreaterThan(0.1);
    expect(back / free).toBeLessThan(0.75);
    // 판 300 × 18의 밑에 18 × 40: 넓이 5400과 720, 가운데의 차 29. 합친 단면의 관성 모멘트에서 판의 것을 뺀 것
    const rib = ribOf({ e: 1, wide: D, t: T }, { e: 1, wide: 18, tall: 40 }, 29);
    expect(Math.round(rib)).toBe(Math.round((18 * 40 ** 3) / 12 + ((5400 * 720) / 6120) * 29 ** 2));
    const one = sag([line(0), line(L)], { ribs: [{ y: 0, x0: 0, x1: L, ei: E * rib }] })!;
    expect(one).toBeLessThan(free);
    expect(one).toBeGreaterThan((free * I) / (I + rib));
  });
  it('얹혔을 뿐인 자리는 들리면 받치지 않는다: 한쪽만 하중이 큰 시소의 끝이 뜬다', () => {
    // 받침 셋 가운데 가운데와 오른쪽이 가까우면 왼쪽 칸의 하중이 오른쪽 끝을 든다
    const at = [line(0), line(800), line(L)];
    const [held, loose] = [sag(at)!, sag(at.map((h) => ({ ...h, loose: true as const })))!];
    expect(loose).toBeGreaterThan(1.2 * held);
    // 그때는 왼쪽 끝과 800에 얹힌, 오른쪽으로 100 내민 판이다
    expect(near(loose, sag([line(0), line(800)])!, 0.001)).toBe(true);
  });
});

describe('619차: 한 자리에 몰린 무게와 벽에 건 장', () => {
  it('한 자리에 실은 보는 PL³ ÷ 48EI, 치우치면 그 식대로, 네 변을 받친 네모는 0.0116PL² ÷ D다. 고른 하중과 함께면 더한 만큼이다', () => {
    // 좁은 띠라 한 점에 실은 것과 폭에 걸쳐 실은 것이 같다
    const [N, thin] = [100, 40];
    const i = (thin * T ** 3) / 12;
    const at = (x: number, q = 0): number | null => sag([line(0, { y1: thin }), line(L, { y1: thin })], { size: [L, thin, T], q, spots: [{ x, y: thin / 2, n: N }] });
    const mid = (N * L ** 3) / 48 / E / i;
    const [b, z] = [L / 4, Math.sqrt((L ** 2 - (L / 4) ** 2) / 3)];
    const even = (5 / 384) * ((Q * thin * L ** 4) / E / i);
    const square = 600;
    const edges: Hold[] = [{ x0: 0, x1: 0, y0: 0, y1: square }, { x0: square, x1: square, y0: 0, y1: square }, { x0: 0, x1: square, y0: 0, y1: 0 }, { x0: 0, x1: square, y0: square, y1: square }];
    expect([near(at(L / 2), mid), near(at((3 * L) / 4), (N * b * z * (L ** 2 - b ** 2 - z ** 2)) / 6 / E / i / L), near(at(L / 2, Q), mid + even), near(sag(edges, { size: [square, square, T], q: 0, spots: [{ x: 300, y: 300, n: N }] }), (0.0116 * N * square ** 2) / ((E * T ** 3) / 12), 0.03)]).toEqual([true, true, true, true]);
  });
  it('걸이는 지레의 몫만큼 지고, 벽에서 떨어진 거리 ÷ 높이만큼 뽑힌다. 한쪽 문을 연 쪽이 더 진다', () => {
    // 폭 800의 두 끝, 걸이는 벽에 닿은 아래 끝에서 600 위, 벽은 뒤 350
    const body = { kg: 20, at: [400, 200, 0] as [number, number, number] };
    const door = { kg: 5, at: [0, -200, 0] as [number, number, number] };
    const [one, two] = hooksOf([body, door], null, [0, 800], 600, 350);
    expect([one.down / G, two.down / G, one.out / G, two.out / G].map((v) => +v.toFixed(6))).toEqual([15, 10, +((10 * 150 + 5 * 550) / 600).toFixed(6), 2.5]);
    // 문의 끝(앞으로 420)을 100 N으로 누르면 그쪽이 다 진다
    const [pushed] = hooksOf([body, door], { n: 100, at: [0, -420, 0] }, [0, 800], 600, 350);
    expect([pushed.down - one.down, pushed.out - one.out].map((v) => +v.toFixed(6))).toEqual([100, +((100 * 770) / 600).toFixed(6)]);
  });
});

/** 앞에서 본 틀 그대로 놓은 상자들. pins: 철물 */
const sight = (boards: Box[], pins: Box[] = []): Sight => { const solids: Solid[] = [...boards.map((b) => ({ tris: boxTris(b), board: true, hard: false })), ...pins.map((b) => ({ tris: boxTris(b), board: false, hard: true }))]; return new Sight([[1, 0, 0], [0, 1, 0], [0, 0, 1]], solids, solids.map((_, i) => i)); };
const none = { leaves: [], drawers: [] };
const [left, right, back]: Box[] = [[0, 0, 0, 18, 400, 900], [782, 0, 0, 800, 400, 900], [18, 391, 0, 782, 400, 900]];

describe('618차: 받침', () => {
  const see = (shelf: Box, more: Box[] = [], pins: Box[] = [], joined: (a: number, b: number) => { groove: boolean; pins: boolean } = () => ({ groove: false, pins: false })) => { const boards = [left!, right!, back!, shelf, ...more]; const s = sight(boards, pins); const l = run(lyingIn(s, boards.map((_, i) => i), pins.map((_, i) => boards.length + i), none, 0, joined)).find((x) => x.k === 3)!; return { bears: l.bears.map((b) => [b.edge, b.why, b.hold.x0, b.hold.y0, b.hold.y1]), bands: l.bands.map((b) => [b.wide, b.tall, b.off]), shy: l.shy }; };
  it('다보에 얹힌 선반은 옆판에 딱 닿았어도 다보 넷이 받친다. 뒤판에 닿기만 한 것은 받침이 아니다', () => {
    const pins = [[18, 60], [772, 60], [18, 330], [772, 330]].map(([x, y]): Box => [x!, y!, 395, x! + 10, y! + 5, 400]);
    expect(see([18, 20, 400, 782, 391, 418], [], pins)).toEqual({ bears: [['left', 'rest', 10, 42.5, 42.5], ['left', 'rest', 10, 312.5, 312.5], ['right', 'rest', 754, 42.5, 42.5], ['right', 'rest', 754, 312.5, 312.5]], bands: [], shy: true });
  });
  it('구멍을 맞춘 것 · 닿은 것 · 떠 있는 것을 가르고, 앞 띠는 받침이 아니며, 위에 선 칸막이는 받치지 않는다', () => {
    const shelf: Box = [18, 20, 400, 782, 380, 418];
    const pinned = (a: number, b: number): { groove: boolean; pins: boolean } => ({ groove: false, pins: (a === 3 && b < 2) || (b === 3 && a < 2) });
    const ends = (why: string, at = [0, 764]): unknown[] => [['left', why, at[0], 0, 360], ['right', why, at[1], 0, 360]];
    expect([see(shelf, [], [], pinned).bears, see(shelf).bears, see([20, 20, 400, 780, 380, 418]).bears]).toEqual([ends('pinned'), ends('touch'), ends('near', [0, 760])]);
    // 밑에 댄 18 × 40의 띠: 가운데의 차 29. 위의 칸막이는 없는 것이고, 아래의 칸막이는 그 가운데가 받친다
    expect(see(shelf, [[18, 20, 360, 782, 38, 400], [391, 20, 418, 409, 380, 900]])).toEqual({ bears: ends('touch'), bands: [[18, 40, 29]], shy: false });
    expect(see(shelf, [[391, 20, 0, 409, 380, 400]]).bears).toEqual([...ends('touch'), ['mid', 'rest', 382, 0, 360]]);
    // 선반의 밑에 매달린 짧은 판은 아무것도 딛지 않아 받치지 않는다
    expect(see(shelf, [[391, 20, 300, 409, 380, 400]])).toEqual({ bears: ends('touch'), bands: [], shy: false });
    // 뒤판에 댄 받침목은 띠가 아니라 뒤의 받침이다
    expect(see(shelf, [[60, 371, 370, 740, 391, 400]]).bears).toEqual([...ends('touch'), ['back', 'rest', 42, 351, 351]]);
  });
  it('무게중심은 뒤집힌 면이 있어도 같다. 딛은 앞 끝은 걸레받이 뒤의 다리다', () => {
    const t = boxTris([100, 200, 300, 700, 218, 1000]);
    const flipped = Float64Array.from(t);
    for (const k of [0, 9, 27]) for (let c = 0; c < 3; c++) [flipped[k + 3 + c], flipped[k + 6 + c]] = [flipped[k + 6 + c]!, flipped[k + 3 + c]!];
    const told = (x: Float64Array): number[] => { const { volume, at } = massOf(x); return [volume, ...at].map((v) => Math.round(v)); };
    expect([told(t), told(flipped)]).toEqual([[7560000, 400, 209, 650], [7560000, 400, 209, 650]]);
    const s = sight([[0, 0, 100, 800, 560, 820]], [[40, 60, 0, 80, 100, 100], [720, 60, 0, 760, 100, 100], [40, 500, 0, 80, 540, 100], [720, 500, 0, 760, 540, 100]]);
    expect(footOf(s, [0, 1, 2, 3, 4], 0)).toEqual([[40, 60], [760, 60], [760, 540], [40, 540]]);
  });
});

describe('618차: 넘어짐', () => {
  it('연 문과 뺀 서랍이 앞의 축을 넘긴 만큼과, 막는 데 드는 벽의 힘을 준다', () => {
    const foot: [number, number][] = [[0, 0], [800, 0], [800, 400], [0, 400]];
    const body = { kg: 30, at: [400, 220, 900] as [number, number, number] };
    // 문 8 kg의 무게중심이 앞으로 300: 2400 대 6600 kg·mm
    const door = { kg: 8, at: [10, -300, 900] as [number, number, number] };
    const still = tipOf(foot, [body, door], null, 1800)!;
    expect([still.over / G, still.hold / G, still.pull].map((v) => +v.toFixed(6))).toEqual([2400, 6600, 0]);
    // 600 앞의 끝을 100 N으로 누르면 60,000 N·mm이 더해진다
    const pushed = tipOf(foot, [body, door], { n: 100, at: [10, -600, 900] }, 1800)!;
    expect(+pushed.pull.toFixed(3)).toBe(+((60000 - 4200 * G) / 1800).toFixed(3));
    // 앞의 발이 60 뒤에 있으면 버티는 팔이 그만큼 짧다
    expect(tipOf([[0, 60], [800, 60], [800, 400], [0, 400]], [body], null, 1800)!.hold / G).toBeCloseTo(30 * 160);
  });
  it('문 뒤의 서랍은 그 앞의 문을 열고 뺀다. 벽에 건 장은 셈하지 않고, 무게를 모르는 철물은 센다. 크게 뚫은 판과 받치는 것이 없는 판은 셈하지 않는다', () => {
    const body: Box[] = [[0, 0, 0, 18, 500, 700], [582, 0, 0, 600, 500, 700], [18, 0, 0, 582, 500, 18], [18, 0, 682, 582, 500, 700], [18, 491, 18, 582, 500, 682]];
    const door: Box = [2, -20, 2, 598, -2, 698];
    // 문 뒤에 서랍 하나(앞판 없이 통만)
    const box: Box[] = [[31, 20, 60, 43, 460, 200], [557, 20, 60, 569, 460, 200], [43, 20, 60, 557, 32, 200], [43, 448, 60, 557, 460, 200], [31, 20, 52, 569, 460, 60]];
    const hung = body.map(([a, b, c, d, e, f]): Box => [a, b, c + 1400, d, e, f + 1400]);
    // 가운데 200을 뚫은 선반(한 부품), 아무것도 받치지 않는 판
    const holed = Float64Array.from([...boxTris([18, 20, 400, 200, 480, 418]), ...boxTris([400, 20, 400, 582, 480, 418])]);
    const solids: Solid[] = [...[...body, door, ...box].map((b) => boxTris(b)), holed, ...[...hung, [100, 100, 1700, 500, 400, 1718] as Box].map((b) => boxTris(b))].map((tris) => ({ tris, board: true, hard: false }));
    const iron = solids.push({ tris: boxTris([590, 100, 300, 596, 120, 320]), board: false, hard: true }) - 1;
    const base = body.length + 1 + box.length + 1;
    const unit = (own: number[], hard: number[]): unknown => { const ask = { own, hard, paths: new Map(own.map((i) => [i, i > body.length && i <= body.length + box.length ? [9] : []])), right: [1, 0, 0], front: [0, -1, 0] } as never; const sight = new Sight([[1, 0, 0], [0, 1, 0], [0, 0, 1]], solids, own); return { unit: null, ask, sight, fronts: run(frontsOf(sight, ask)) }; };
    const units = [unit(Array.from({ length: base }, (_, i) => i), [iron]), unit(Array.from({ length: 6 }, (_, i) => base + i), [])];
    const model = { solids, aparts: solids.map((_, i) => [i]), irons: new Map(), mm: 1, rooms: [], units, doors: [] } as unknown as Model;
    const list = { rows: [{ mats: ['판'], size: [600, 400, 18] }], joins: [] } as unknown as PlateList;
    const furn = { aparts: solids.map((_, nth) => ({ row: 0, nth })) } as never;
    const all = new Map([[matMark(['판']), '700']]);
    const ask: BearAsk = { e: new Map([[matMark(['판']), '2500']]), x: new Map(), d: all, iron: () => null, own: () => null, crossed: () => false };
    const v: BearValues = { load: 100, least: 300, creep: 1, fixed: false, pull: null, push: 50, high: null, sizes: [], steps: [1, 10] };
    const sagged = run(sagAll(model, list, furn, ask, v));
    expect(sagged.filter((x) => x.lack).map((x) => [x.k, x.lack])).toEqual([[base - 1, 'hole'], [base + 5, 'free']]);
    // 결에 직각인 값이 다른 재질: 긴 쪽(564)을 따라간 결은 2500, 정사각형은 어느 쪽인지 몰라 더 처지는 400으로 보고 그렇다고 한다
    const oak: BearAsk = { ...ask, x: new Map([[matMark(['판']), '400']]) };
    const flat = (d: number, x: BearAsk): { sag: number; even?: true } => { const own = [0, 1, 2]; const it: Solid[] = [...body.slice(0, 2), [18, 0, 400, 582, d, 418] as Box].map((b) => ({ tris: boxTris(b), board: true, hard: false })); const sight = new Sight([[1, 0, 0], [0, 1, 0], [0, 0, 1]], it, own); const one = { ...model, solids: it, aparts: own.map((i) => [i]), units: [{ unit: null, ask: { own, hard: [] }, sight, fronts: { leaves: [], drawers: [] } }] } as unknown as Model; const { sag, even } = run(sagAll(one, { rows: [{ mats: ['판'], size: [564, d, 18] }], joins: [] } as unknown as PlateList, furn, x, v)).find((q) => q.k === 2)!; return { sag, ...(even ? { even } : {}) }; };
    const [long, square, plain] = [flat(400, oak), flat(564, oak), flat(564, ask)];
    expect([near(square.sag, plain.sag * (2500 / 400), 0.02), near(long.sag, plain.sag, 0.02), square.even, long.even, plain.even]).toEqual([true, true, true, undefined, undefined]);
    const tips = run(tipAll(model, list, furn, ask, v, model.units.map((u) => actsOf(u.fronts, () => ''))));
    expect(tips.map((t) => [t.lack, t.bare, t.poses.map((p) => [p.pose, p.moved.length])])).toEqual([[undefined, 1, [['shut', 0], ['doors', 1], ['one', 2]]], ['hung', 0, []]]);
    // 619차: 걸이의 자리를 넣으면 건 장의 두 걸이를 셈한다. 놓은 물건은 누운 판마다 100 kg/m²이고, 받치는 것이 없는 판의 것도 든다
    const hung_ = run(tipAll(model, list, furn, ask, { ...v, hook: 50 }, model.units.map((u) => actsOf(u.fronts, () => '')), sagged))[1]!;
    const goods = [[564, 500], [564, 500], [400, 300]].reduce((m, [a_, b_]) => m + (100 * a_! * b_!) / 1e6, 0);
    expect([hung_.lack, hung_.high, +hung_.goods!.toFixed(6), hung_.hung!.map((p) => [p.pose, near(p.plain[0].down + p.plain[1].down, (hung_.kg + goods) * G, 1e-6)])]).toEqual([undefined, 650, +goods.toFixed(6), [['shut', true]]]);
  });
  it('632차: 건 장의 물건은 뒤판의 앞면까지의 가운데에 놓인 것으로 본다. 전에는 뒤판 뒤의 빈틈까지 든 온 깊이의 가운데였다', () => {
    // 깊이 300의 벽장. 뒤판(9)은 뒤에서 18 들어와 앞면이 273이다. 밑판과 선반에 100 kg/m²
    const boards: Box[] = [[0, 0, 900, 18, 300, 1500], [582, 0, 900, 600, 300, 1500], [18, 0, 900, 582, 300, 918], [18, 0, 1482, 582, 300, 1500], [18, 273, 918, 582, 282, 1482], [18, 20, 1200, 582, 273, 1218]];
    const floor: Box[] = [[700, 0, 0, 718, 300, 700], [1282, 0, 0, 1300, 300, 700], [718, 0, 0, 1282, 300, 18]];
    const s = sight([...boards, ...floor]);
    const unit = (own: number[]): unknown => { const ask = { own, hard: [], paths: new Map(own.map((i) => [i, []])), right: [1, 0, 0], front: [0, -1, 0] } as never; return { unit: null, ask, sight: s, fronts: run(frontsOf(s, ask)) }; };
    const own = boards.map((_, i) => i);
    const model = { solids: s.solids, aparts: [...boards, ...floor].map((_, i) => [i]), units: [unit(own), unit(floor.map((_, i) => boards.length + i))] } as unknown as Model;
    const list = { rows: [{ mats: ['판'], size: [1, 1, 1] }], joins: [] } as unknown as PlateList;
    const furn = { aparts: model.aparts.map((_, nth) => ({ row: 0, nth })) } as never;
    const of = { e: new Map(), x: new Map(), d: new Map([[matMark(['판']), '700']]), iron: () => null, own: () => null, crossed: () => false } as BearAsk;
    const v = { load: 100, least: null, creep: 1, fixed: false, pull: null, push: null, high: null, hook: 50, sizes: [], steps: [1, 10] } as BearValues;
    const got = run(tipAll(model, list, furn, of, v, model.units.map((u) => actsOf(u.fronts, () => '')), run(sagAll(model, list, furn, of, v))))[0]!;
    const goods = got.hung![0]!.loads.slice(boards.length).map((m) => +m.at[1].toFixed(6)).sort((a, b) => a - b);
    // 밑판은 앞 끝(0)부터 273까지의 가운데(136.5), 앞에서 20 들어온 선반은 146.5다. 뒤에 아무것도 서지 않은 윗판의 위는 온 깊이의 가운데(150)다
    expect([...new Set(goods)]).toEqual([136.5, 146.5, 150]);
  });
  it('620차: 폭이 5 mm 다른 접는 문도 접히는 데까지 접은 것으로 본다. 전에는 둘째 짝을 닫힌 채로 세어 덜 넘어간다고 했다', () => {
    const boards: Box[] = [[0, 0, 0, 18, 300, 1800], [782, 0, 0, 800, 300, 1800], [18, 0, 0, 782, 300, 18], [18, 0, 1782, 782, 300, 1800], [2, -20, 2, 401, -2, 1798], [404, -20, 2, 798, -2, 1798]];
    const own = boards.map((_, i) => i);
    const s = sight(boards);
    const ask = { own, hard: [], paths: new Map(own.map((i) => [i, []])), right: [1, 0, 0], front: [0, -1, 0] } as never;
    const fronts = run(frontsOf(s, ask));
    const leaves = [...fronts.leaves].sort((a, b) => a.lo[0]! - b.lo[0]!);
    expect(leaves.length).toBe(2);
    const acts = { slides: [], swings: [], folds: [{ runs: [{ leaves, side: 'left' }], guess: false }] } as never;
    const model = { solids: s.solids, aparts: own.map((i) => [i]), units: [{ unit: null, ask, sight: s, fronts }] } as unknown as Model;
    const of = { e: new Map(), x: new Map(), d: new Map([[matMark(['판']), '700']]), iron: () => null, own: () => null, crossed: () => false } as BearAsk;
    const [got] = run(tipAll(model, { rows: [{ mats: ['판'], size: [1, 1, 1] }] } as unknown as PlateList, { aparts: own.map((nth) => ({ row: 0, nth })) } as never, of, { load: null, least: null, creep: 1, fixed: false, pull: null, push: null, high: null, sizes: [], steps: [1, 10] }, [acts]));
    const { over, hold } = got!.poses.find((p) => p.pose === 'doors')!.plain;
    // 두 짝 모두 짧은 짝(394)의 절반만큼 나온다: 문 17.95 kg × 199 mm, 몸통은 앞면에서 150 뒤다
    const kg = (l: Box[]): number => l.reduce((m, [a, b, c, d, e, f]) => m + (d - a) * (e - b) * (f - c) * 700e-9, 0);
    expect((over - hold) / G / (kg(boards.slice(4)) * 199 - kg(boards.slice(0, 4)) * 150)).toBeCloseTo(1, 1);
  });
});
