/**
 * 624차: 원판 배치 → 라우터 프로그램 — 공구의 가운데가 가는 길(src/convert/offset.ts), 깎는 차례와 짓지 않는 까닭(src/convert/route.ts), G코드의 글(src/convert/gcode.ts), 넣어야 할 것(src/app/routejob.ts). 화면은 tests/app/routeview624.test.ts
 * 답은 손으로 셈한 것이다. 무작위로 지은 원판의 프로그램을 도로 읽어 점마다의 깊이를 견준 것은 저장소에 넣지 않았다
 */
import { describe, expect, it } from 'vitest';
import type { PlateLoop } from '../src/app/protocol';
import { askOf, type Needs, needsOf, programsOf, type RouteBoard, type RouteInput } from '../src/app/routejob';
import { freshRoute, freshTool, holePick, loadRoute, pickHole, readRoute, resetRoute, editRoute, ROUTE_KEY } from '../src/app/routestore';
import type { P2 } from '../src/convert/dxf';
import { gcodeOf, type GcodeStyle } from '../src/convert/gcode';
import { areaOf, lengthOf, offsetOf, reversed } from '../src/convert/offset';
import type { Part } from '../src/convert/outline';
import { flipsOf, type Routed, type RoutePart, type RouteRules, type RouteSeat, routeSteps, type RouteTool, tabsOn } from '../src/convert/route';

const poly = (...l: P2[]): Part[] => l.map((a, i) => ({ a, b: l[(i + 1) % l.length]! }));
const box = (x: number, y: number, w: number, h: number): P2[] => [[x, y], [x + w, y], [x + w, y + h], [x, y + h]];
const ring = (layer: string, l: P2[]): PlateLoop => ({ layer, segs: l.map((a, i) => ({ kind: 'line', a, b: l[(i + 1) % l.length]! })) });
const circle = (layer: string, c: P2, d: number): PlateLoop => ({ layer, segs: [{ kind: 'circle', c, r: d / 2 }] });
const mill: RouteTool = { kind: 'mill', no: 1, d: 6, flute: 25, rpm: 18000, feed: 6000, plunge: 2000, step: 10, tip: 0 };
const drill: RouteTool = { ...mill, kind: 'drill', no: 2, d: 5, plunge: 1500, step: 30, tip: 1 };
const rules: RouteRules = { thick: 18, through: 0.2, hole: () => 1, pocket: 0, cut: 0, aside: 3, hold: 'none', tabs: { count: 2, width: 8, thick: 3, under: null }, skin: 0.5, corner: 'leave', climb: true };
const part = (loops: PlateLoop[], more: Partial<RoutePart> = {}): RoutePart => ({ size: [100, 60, 18], loops: [ring('OUTLINE', box(0, 0, 100, 60)), ...loops], mills: [], tips: [], ...more });
const seat = (more: Partial<RouteSeat> = {}): RouteSeat => ({ part: 0, x: 10, y: 10, turned: false, over: false, half: false, ...more });
const run = (parts: RoutePart[], seats: RouteSeat[], more: Partial<RouteRules> = {}, tools = [mill, drill], only?: 'face'): Routed => { const it = routeSteps(parts, seats, { ...rules, ...more }, tools, only); for (;;) { const r = it.next(); if (r.done) return r.value; } };
const near = (l: readonly Part[]): string => l.map((p) => p.b.map((v) => +v.toFixed(2)).join(' ')).join(' | ');

describe('624차: 윤곽에서 공구의 반지름만큼 떨어진 길', () => {
  it('안쪽은 줄고 바깥은 모서리를 호로 돈다. 닿지 못한 귀와 좁은 데를 가려 준다', () => {
    const r = poly(...box(0, 0, 100, 50));
    const inner = offsetOf([r], 4)!;
    expect([inner.loops.length, areaOf(inner.loops[0]!), inner.lefts.length, inner.lefts.every((l) => l.corner)]).toEqual([1, expect.closeTo(92 * 42), 4, true]);
    // 90°인 귀에 남는 살: 4 × (√2 − 1)
    expect(inner.lefts[0]!.by).toBeCloseTo(1.657, 3);
    const outer = offsetOf([reversed(r)], 4)!;
    expect([areaOf(outer.loops[0]!), outer.lefts.length]).toEqual([expect.closeTo(-(5000 + 2 * 4 * 150 + 16 * Math.PI)), 0]);
    // 바깥에서 6 mm로 파인 데에는 지름 8이 들어가지 않는다: 귀가 아니다
    const notch = offsetOf([reversed(poly([0, 0], [40, 0], [40, 10], [46, 10], [46, 0], [100, 0], [100, 50], [0, 50]))], 4)!;
    expect(notch.lefts.map((l) => l.corner)).toEqual([false]);
    // 폭이 공구와 꼭 같은 홈은 가운데 줄을 오간다. 끝을 넘어가지 않는다
    const same = offsetOf([poly(...box(0, 0, 100, 8))], 4)!;
    expect([same.loops[0]!.reduce((s, p) => s + lengthOf(p), 0), Math.min(...same.loops[0]!.map((p) => p.a[0]))]).toEqual([expect.closeTo(184), expect.closeTo(4)]);
    expect(offsetOf([poly(...box(0, 0, 100, 7))], 4)!.loops).toEqual([]);
  });
  it('목이 좁은 자리는 두 고리로 갈리고, 섬은 둘러 간다', () => {
    const neck = poly([0, 0], [40, 0], [40, 20], [60, 20], [60, 0], [100, 0], [100, 50], [60, 50], [60, 26], [40, 26], [40, 50], [0, 50]);
    expect(offsetOf([neck], 4)!.loops.map((l) => +areaOf(l).toFixed(0)).length).toBe(2);
    const isle = offsetOf([poly(...box(0, 0, 100, 100)), reversed(poly(...box(40, 40, 20, 20)))], 5)!;
    expect(isle.loops.map((l) => +areaOf(l).toFixed(1)).sort((a, b) => a - b)).toEqual([-(400 + 4 * 5 * 20 + 25 * Math.PI), 8100].map((v) => +v.toFixed(1)));
  });
});

describe('624차: 원판을 깎는 차례', () => {
  it('구멍 → 홈 → 뚫린 따내기 → 바깥의 차례이고, 뒤집어 놓은 부품은 뒷면의 것을 좌우가 바뀐 자리에 판다. 앞면의 것은 따로 뒤집어 판다', () => {
    const p = part([circle('POCKET', [20, 15], 5), circle('BACK', [30, 40], 5), circle('HOLES', [80, 30], 5), ring('POCKET', box(40, 20, 20, 12)), ring('HOLES', box(60, 40, 20, 12))], { mills: [{ kind: 'pocket', depth: 10, d: 5, on: 1 }, { kind: 'pocket', back: true, depth: 11, d: 5, on: 2 }, { kind: 'hole', depth: 18, d: 5, on: 3 }, { kind: 'pocket', depth: 6, len: 20, wide: 12, on: 4 }, { kind: 'hole', depth: 18, len: 20, wide: 12, on: 5 }] });
    const front = run([p], [seat()]);
    expect([front.stops, front.ops.map((o) => o.what)]).toEqual([[], ['hole', 'hole', 'pocket', 'inner', 'outer']]);
    // 막힌 구멍은 어깨까지 10(끝 1을 더 내려감), 뚫린 것은 18 + 0.2 + 1
    expect(front.ops.filter((o) => o.what === 'hole').map((o) => [o.at, o.zs])).toEqual([[[30, 25], [11]], [[90, 40], [19.2]]]);
    const back = run([p], [seat({ over: true })]);
    expect(back.ops.filter((o) => o.what === 'hole').map((o) => o.at)).toEqual([[30, 40], [80, 50]]);
    expect(back.ops.some((o) => o.what === 'pocket')).toBe(false);
    expect([flipsOf([p], [seat(), seat()]), flipsOf([p], [seat({ over: true })])]).toEqual([[{ part: 0, over: true, seats: [0, 1] }], [{ part: 0, over: false, seats: [0] }]]);
    // 뒤집어 놓고 따로 팔 때는 막힌 것만
    expect(run([p], [seat({ x: 0, y: 0, over: true })], {}, [mill, drill], 'face').ops.map((o) => [o.what, o.at])).toEqual([['hole', [70, 40]]]);
    // 90° 돌려 놓으면 (x, y) → (60 − y, x)
    expect(run([p], [seat({ turned: true })]).ops.filter((o) => o.what === 'hole').map((o) => o.at)).toEqual([[55, 30], [40, 90]]);
  });
  it('끝으로 트인 홈은 판 밖까지, 단이 진 홈의 얕은 쪽은 깊은 쪽까지 나간다. 폭이 공구와 같으면 한 줄로 판다', () => {
    const run6 = part([ring('POCKET', box(0, 40, 100, 6))], { mills: [{ kind: 'pocket', depth: 8, len: 100, wide: 6, open: true, on: 1 }] });
    const [groove] = run([run6], [seat()]).ops;
    // 꼭 맞는 홈에서는 반지름을 0.025 줄여 본다
    expect([near(groove!.path), groove!.zs, +groove!.at[0].toFixed(3)]).toEqual(['8.97 53', [8], 111.025]);
    const step = part([ring('POCKET', box(20, 10, 40, 14)), ring('POCKET', box(20, 24, 40, 10))], { mills: [{ kind: 'pocket', depth: 9, len: 40, wide: 14, on: 1 }, { kind: 'pocket', depth: 4, len: 40, wide: 10, on: 2 }] });
    const shallow = run([step], [seat()]).ops.filter((o) => o.what === 'pocket' && o.zs.at(-1) === 4);
    // 얕은 자리의 아래 끝은 y 34이고, 공구의 가운데가 거기에서 1을 더 나간다
    expect(Math.min(...shallow.flatMap((o) => o.path.map((p) => p.a[1])))).toBeCloseTo(33);
  });
  it('짓지 않는 까닭: 이웃이 가깝다 · 공구보다 좁다 · 귀 · 날이 짧다 · 뚫리는 홈 · 드릴의 끝 · 고르지 않은 구멍 · 다리의 자리', () => {
    const whys = (r: Routed): string[] => r.stops.map((s) => s.why);
    const plain = part([]);
    expect(run([plain], [seat(), seat({ x: 115 })]).stops).toEqual([{ why: 'close', seat: 0, other: 1, gap: expect.closeTo(5), need: 6 }]);
    expect(whys(run([plain], [seat(), seat({ x: 116 })]))).toEqual([]);
    const thin = part([ring('POCKET', box(20, 20, 40, 5))], { mills: [{ kind: 'pocket', depth: 6, on: 1 }] });
    const sharp = part([ring('POCKET', box(20, 20, 40, 15))], { mills: [{ kind: 'pocket', depth: 6, on: 1 }] });
    const blind = part([circle('POCKET', [20, 15], 5)], { mills: [{ kind: 'pocket', depth: 17, d: 5, on: 1 }] });
    expect([whys(run([thin], [seat()])), whys(run([sharp], [seat()], { corner: 'stop' })), whys(run([sharp], [seat()])), run([sharp], [seat()]).lefts.map((l) => l.count)]).toEqual([['narrow'], ['sharp'], [], [4]]);
    expect([whys(run([plain], [seat()], {}, [{ ...mill, flute: 18 }])), whys(run([sharp], [seat()], { thick: 6.1 })), whys(run([blind], [seat()])), whys(run([blind], [seat()], { hole: () => null })), whys(run([blind], [seat()], { hole: () => 'none' }))]).toEqual([['flute'], ['deep'], ['tip'], ['hole'], []]);
    expect([whys(run([plain], [seat()], { hold: 'tabs', tabs: { count: 30, width: 8, thick: 3, under: null } })), whys(run([{ ...plain, loops: [ring('FINISH', box(0, 0, 100, 60))] }], [seat()]))]).toEqual([['tabs'], ['size']]);
  });
  it('귀를 더 파면 날의 끝이 귀에 꼭 닿는다', () => {
    const p = part([ring('POCKET', box(20, 20, 40, 15))], { mills: [{ kind: 'pocket', depth: 6, on: 1 }] });
    const { ops } = run([p], [seat()], { corner: 'bone' });
    // 귀 (30, 30)에서 3만큼 떨어진 데까지
    const far = ops[0]!.path.map((q) => Math.hypot(q.b[0] - 30, q.b[1] - 30));
    expect(Math.min(...far)).toBeCloseTo(3);
  });
  it('다리는 곧은 변에 두고, 옆 부품과 한 줄로 자르면 이웃의 다리도 끊지 않는다', () => {
    const p = part([]);
    const { ops } = run([p], [seat(), seat({ x: 116 })], { hold: 'tabs' });
    const [a, b] = ops as [typeof ops[number], typeof ops[number]];
    expect([a.tabs!.z, b.tabs!.z, a.zs.at(-1)]).toEqual([15, 15, 18.2]);
    // 저마다 둘, 두께만큼 띄워 한 줄로 자르는 변에 있는 것은 함께
    const own = tabsOn(a.path, 2, 14, 6)!;
    expect(own.every(([s, t]) => Math.abs(t - s - 14) < 1e-9)).toBe(true);
    const shared = [...a.tabs!.at, ...b.tabs!.at].length;
    expect(shared).toBeGreaterThanOrEqual(4);
    expect(tabsOn(poly(...box(0, 0, 20, 10)), 4, 14, 6)).toBe(null);
  });
});

describe('624차: G코드의 글', () => {
  const style: GcodeStyle = { unit: 'mm', corner: 'fl', axis: 'x', zero: 'top', safe: 15, change: 'm6g43', note: 'paren', percent: false, arcs: true };
  const code = (more: Partial<GcodeStyle>, r: Partial<RouteRules> = {}, thick = 18): string[] => { const p = part([circle('HOLES', [20, 15], 5)], { mills: [{ kind: 'hole', depth: 18, d: 5, on: 1 }] }); const got = run([p], [seat()], { thick, ...r }); return gcodeOf({ board: [200, 100, thick], ops: got.ops, tools: [mill, drill], style: { ...style, ...more }, head: ['SHEET 1'], part: () => '7' }).files.map((f) => f.text); };
  it('공구마다 바꾸고 Z를 먼저 든다. 바깥은 시계 방향으로 두 걸음에 자른다', () => {
    const [text] = code({});
    expect(text!.split('\r\n')).toEqual([
      '(SHEET 1)', '(STOCK X200.0 Y100.0 THICKNESS 18.0 MM)', '(ORIGIN FRONT LEFT CORNER OF STOCK, Z0 = TOP OF STOCK)', '(T2 DRILL D5.0 S18000)', '(T1 END MILL D6.0 S18000)', '(RUN IN THE AIR FIRST)', 'G21', 'G90 G17 G40 G49 G80 G94', 'G54',
      '(T2 DRILL D5.0 S18000)', 'T2 M6', 'S18000 M3', 'G43 H2 G0 Z15.0', '(PART 7 HOLE)', 'G0 X30.0 Y25.0', 'G1 Z-19.2 F1500.0', 'G0 Z15.0',
      'M5', '(T1 END MILL D6.0 S18000)', 'T1 M6', 'S18000 M3', 'G43 H1 G0 Z15.0', '(PART 7 OUTLINE)', 'G0 X60.0 Y73.0', 'G1 Z-9.1 F2000.0',
      ...['9.1', '18.2'].flatMap((z, k) => [...(k ? [`G1 Z-${z} F2000.0`] : []), 'G1 X110.0 Y73.0 F6000.0', 'G2 X113.0 Y70.0 I0.0 J-3.0', 'G1 X113.0 Y10.0', 'G2 X110.0 Y7.0 I-3.0 J0.0', 'G1 X10.0 Y7.0', 'G2 X7.0 Y10.0 I0.0 J3.0', 'G1 X7.0 Y70.0', 'G2 X10.0 Y73.0 I3.0 J0.0', 'G1 X60.0 Y73.0']),
      'G0 Z15.0', 'G0 Z15.0', 'M5', 'M30', '',
    ]);
  });
  it('원점의 귀와 축, Z의 0, 인치, 짧은 줄, 공구마다의 파일을 따른다', () => {
    // 긴 쪽을 Y에: (30, 25) → (100 − 25, 30), 오른쪽 뒤가 원점이면 (−25, −170). 받침판이 0이면 안전 높이는 18 + 15
    const [t] = code({ axis: 'y', corner: 'br', zero: 'table' });
    expect(t!.split('\r\n').filter((l) => /^G0 X/.test(l))[0]).toBe('G0 X-25.0 Y-170.0');
    expect([t!.includes('G43 H2 G0 Z33.0'), t!.includes('G1 Z-1.2 F1500.0'), t!.includes('G1 Z-0.2')]).toEqual([true, true, true]);
    const [inch] = code({ unit: 'in', arcs: false, note: 'semi', percent: true });
    expect([inch!.startsWith('%\r\n; SHEET 1'), inch!.endsWith('M30\r\n%\r\n'), /G20/.test(inch!), /G[23] /.test(inch!), inch!.includes('G0 X1.1811 Y0.9843'), inch!.includes('F59.1')]).toEqual([true, true, true, false, true, true]);
    const split = code({ change: 'split' });
    expect([split.length, split.map((x) => /M6|G43/.test(x)), split.map((x) => x.match(/M30/g)!.length)]).toEqual([2, [false, false], [1, 1]]);
    const [stop] = code({ change: 'stop' });
    expect(stop!).toMatch(/G0 Z15\.0\r\nM5\r\n\(CHANGE TO T1 END MILL D6\.0 S18000\)\r\nM0\r\nS18000 M3\r\nG0 Z15\.0/);
    // 다리에서는 15까지만 판다. 아스키 밖의 글은 적지 않는다
    const [tabs] = code({}, { hold: 'tabs' });
    expect([tabs!.match(/G1 Z-15\.0/g)!.length, /[^\x20-\x7e\r\n]/.test(tabs!)]).toEqual([2, false]);
  });
});

describe('624차: 넣어야 할 것과 기억', () => {
  const rows = [{ names: ['판'], count: 1, size: [100, 60, 18], mats: [], edges: [], tags: [], nodes: [], holes: 0, depths: [] }];
  it('비어 있는 것과 맞지 않는 것을 하나씩 말하고, 지름이 끝자리만 다른 구멍은 한 갈래로 본다', () => {
    const p = part([circle('HOLES', [20, 15], 5), circle('HOLES', [40, 15], 5.004), circle('POCKET', [60, 15], 35)], { mills: [{ kind: 'hole', depth: 18, d: 5, on: 1 }, { kind: 'hole', depth: 18, d: 5.004, on: 2 }, { kind: 'pocket', depth: 12, d: 35, on: 3 }] });
    const input = { boards: [{ no: 1, key: 'a', name: ['1'], what: ['a'], size: [200, 100] as const, thick: 18, seats: [{ row: 0, x: 10, y: 10, turned: false, over: false, half: false }], cut: [] }], loops: [], rows: rows as never, works: () => ({}), unit: 'mm' as const };
    const needs: Needs = needsOf(input, new Map([[0, p]]));
    expect([needs.holes, needs.pocket]).toEqual([[{ d: 35, through: false, count: 1 }, { d: 5, through: true, count: 2 }], false]);
    const book = freshRoute();
    const whys = (real = new Map<string, number>()): string[] => askOf(book, needs, real, 'mm').lacks.map((l) => l.why);
    expect(whys()).toEqual(['tools', 'through', 'safe', 'hold', 'thick']);
    book.tools = [{ ...freshTool('mill', 1), d: 6, flute: 25, rpm: 1, feed: 1, plunge: 1, step: 1 }, { ...freshTool('drill', 2), d: 5 }];
    Object.assign(book, { cut: 1, through: 0, safe: 10, hold: 'skin', skin: 0.5 });
    pickHole(book, 5, true, 2);
    pickHole(book, 35, false, 1);
    // 드릴에는 깎는 이송이 없고 뾰족한 끝이 있다. 끝밀로 넓히는 구멍이 있으니 옆으로 옮기는 폭이 든다
    expect(askOf(book, needs, new Map([['a', 21]]), 'mm').lacks).toEqual([{ why: 'blank', no: 2, fields: ['flute', 'rpm', 'plunge', 'step', 'tip'] }, { why: 'aside' }, { why: 'far', what: ['a'], real: 21, drawn: 18 }]);
    Object.assign(book.tools[1]!, { flute: 30, rpm: 1, plunge: 1, step: 1, tip: 0 });
    book.aside = 3.5;
    expect(whys(new Map([['a', 17.8]]))).toEqual(['half']);
    book.aside = 3;
    expect([whys(new Map([['a', 17.8]])), holePick(book, 5.004, true), holePick(book, 5, false)]).toEqual([[], 2, null]);
  });
  it('이미 자른 부품은 원판의 프로그램에서 빼고, 뒤집어 놓고 팔 것은 가공할 때까지 남는다', () => {
    const p = part([circle('POCKET', [20, 15], 5), circle('BACK', [30, 40], 8)], { mills: [{ kind: 'pocket', depth: 10, d: 5, on: 1 }, { kind: 'pocket', back: true, depth: 11, d: 8, on: 2 }] });
    const one = { row: 0, x: 10, y: 10, turned: false, over: false, half: false };
    const board = (seats: RouteBoard['seats'], cut: RouteBoard['cut']): RouteInput => ({ boards: [{ no: 1, key: 'a', name: ['1'], what: ['a'], size: [250, 100], thick: 18, seats, cut }], loops: [], rows: rows as never, works: () => ({}), unit: 'mm' });
    const parts = new Map([[0, p]]);
    const book = freshRoute();
    book.tools = [{ ...freshTool('mill', 1), d: 4, flute: 25, rpm: 1, feed: 1, plunge: 1, step: 10 }];
    Object.assign(book, { cut: 1, pocket: 1, aside: 2, through: 0, safe: 10, hold: 'none' });
    pickHole(book, 5, false, 1);
    pickHole(book, 8, false, 1);
    const made = (input: RouteInput): unknown => { const needs = needsOf(input, parts); const it = programsOf(input, parts, askOf(book, needs, new Map([['a', 18]]), 'mm'), { head: () => [], part: String }); for (;;) { const r = it.next(); if (r.done) return [needs.holes.map((x) => x.d), r.value.map((x) => [x.flip?.count ?? 0, x.got.ops.length])]; } };
    expect(made(board([one], [{ ...one, x: 130 }]))).toEqual([[5, 8], [[0, 2], [2, 1]]]);
    // 다 자른 원판: 아래를 보던 면의 구멍만 묻고, 뒤집은 것만 짓는다
    expect(made(board([], [one]))).toEqual([[8], [[1, 1]]]);
    expect(needsOf(board([], []), parts).any).toBe(false);
  });
  it('저장한 값은 하나씩 확인하고, 새 판이 적은 것은 건드리지 않는다', () => {
    const had = new Map<string, string>();
    const store = { getItem: (k: string) => had.get(k) ?? null, setItem: (k: string, v: string) => void had.set(k, v) } as unknown as Storage;
    expect(editRoute(store, (b) => { b.tools.push({ ...freshTool('drill', 3), d: 5, tip: 0 }); b.through = 0; pickHole(b, 5, true, 0); b.axis = 'y'; })).toBe(true);
    expect(loadRoute(store)).toMatchObject({ tools: [{ kind: 'drill', no: 3, d: 5, tip: 0, feed: null }], through: 0, holes: [{ d: 5, through: true, no: 0 }], axis: 'y' });
    expect(readRoute({ tools: [{ kind: 'x', no: 1.5, d: -3, rpm: 'a' }], holes: [[5, 1, 'a'], [0, 1, 2]], hold: '?', corner: 'zz', through: -1 })).toMatchObject({ tools: [{ kind: 'mill', no: null, d: null, rpm: null }], holes: [], hold: 'tabs', corner: 'fl', through: null });
    had.set(ROUTE_KEY, '{"v":2,"axis":"y"}');
    expect([loadRoute(store).axis, editRoute(store, () => {}), had.get(ROUTE_KEY)]).toEqual(['x', false, '{"v":2,"axis":"y"}']);
    resetRoute();
  });
});
