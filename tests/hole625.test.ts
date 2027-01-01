/**
 * 625차: 콘센트와 전선 구멍(src/app/holejob.ts · holestore.ts, 뚫는 것은 src/convert/fit.ts)과, 배부른 옆벽(src/app/fitjob.ts), 라우터가 비스듬히 들어가기(src/convert/gcode.ts). 화면은 tests/app/holeview625.test.ts
 * 답은 손으로 셈한 것이다. 무작위로 지은 것과 견주는 것은 저장소에 넣지 않았다
 */
import { describe, expect, it } from 'vitest';
import { type FitRules, type FitUnit, fitOf, freshSite, type Site } from '../src/app/fitjob';
import { packSite, readSite } from '../src/app/fitstore';
import { apartsOf } from '../src/app/apartmesh';
import { blocksOf, type Board, boardOf, centerOf, cutOf, lackOf, ringOf } from '../src/app/holejob';
import { type KeptHole, lastingHoles, packHoles, readHoles } from '../src/app/holestore';
import type { FitAsk, PlateList } from '../src/app/protocol';
import { readTree } from '../src/app/tree';
import { gcodeOf, type GcodeStyle } from '../src/convert/gcode';
import { fittedPlates, sceneToPlates } from '../src/convert/platesjob';
import { type RouteOp, routeSteps, type RouteTool } from '../src/convert/route';
import { type Frame, seenIn } from '../src/convert/unmake';
import { painted, scopeOf } from './finishents';
import { type Box, boxTris } from './sizeents';
import type { V } from './twowriters';

const PLAIN: Frame = [[1, 0, 0], [0, 1, 0], [0, 0, 1]];
const hole = (more: Partial<KeptHole> = {}): KeptHole => ({ id: '0123abcd', shape: 'round', x: 100, y: 200, w: 60, h: null, r: null, far: [false, false], all: false, ...more });

describe('625차: 콘센트와 전선 구멍', () => {
  it('판의 쪽마다 끝에서의 거리가 가운데가 되고, 넣지 않은 칸은 0이 아니라 빈 것이다. 비스듬한 판은 받지 않는다', () => {
    const back = boardOf({ lo: [18, 540, 18], hi: [582, 546, 702] }, [684, 564, 6])!;
    expect([back.a, back.u, back.v, centerOf(hole(), back), centerOf(hole({ far: [true, true] }), back)]).toEqual([1, 0, 2, [100, 200], [464, 484]]);
    expect([boardOf({ lo: [0, 0, 720], hi: [1200, 600, 750] }, [1200, 600, 30])!.a, boardOf({ lo: [0, 0, 0], hi: [18, 560, 720] }, [720, 560, 18])!.a, boardOf({ lo: [0, 0, 0], hi: [60, 560, 718] }, [720, 560, 18])]).toEqual([2, 0, null]);
    expect([hole(), hole({ w: null }), hole({ x: null }), hole({ x: 0 }), hole({ shape: 'box' }), hole({ shape: 'soft', h: 40, r: 25 }), hole({ shape: 'soft', h: 40, r: 20 })].map(lackOf)).toEqual([null, 'size', 'place', null, 'size', 'corner', null]);
    // 반원인 끝은 두 호가 한 점에서 이어진다
    const slot = ringOf(hole({ shape: 'soft', w: 100, h: 40, r: 20 }), [0, 0]);
    expect([slot.ring.length, slot.arcs.filter((a) => !a).length, Math.max(...slot.ring.map((p) => p[0]))]).toEqual([50, 2, expect.closeTo(50)]);
  });
  it('구멍의 앞뒤 20 mm 안에 살이 있는 부품만 걸린다: 둥근 구멍의 귀만 스친 것과 멀리 있는 것은 아니다', () => {
    const board: Board = { a: 1, u: 0, v: 2, lo: [0, 540, 0], hi: [600, 546, 700] };
    const others: Box[] = [[0, 20, 290, 600, 535, 308], [0, 20, 100, 600, 500, 118], [125, 546, 225, 200, 560, 300], [300, 100, 0, 318, 540, 700]];
    const at = (x: KeptHole) => blocksOf(x, board, centerOf(x, board), others.map((b, k) => [k, seenIn(PLAIN, boxTris(b))] as const)).map((h) => [h.k, Math.round(1e3 * h.gap) / 1e3, h.near]);
    // 가운데가 (100, 200)인 지름 60: 뒤의 상자(125 ~ , 225 ~)와는 귀만 스친다(25√2 > 30)
    expect([at(hole()), at(hole({ shape: 'box', h: 60 })), at(hole({ y: 280 })), at(hole({ y: 110 })), at(hole({ x: 305 }))]).toEqual([[], [[2, 0, false]], [[2, 0, false], [0, 5, true]], [], [[3, 0, true]]]);
  });
  it('뚫은 가구의 목록과 윤곽에 크기와 둥근 귀, 자리가 그대로 나온다', async () => {
    const parts = [['상판', [0, 0, 720], [1200, 600, 30]], ['옆판', [0, 0, 0], [18, 560, 720]]] as [string, V, V][];
    const scene = painted(() => 'White', parts);
    const scope = scopeOf(scene);
    const list = sceneToPlates(scene, 'a.skp', scope).plates as PlateList;
    const tree = readTree(scene)!;
    const names = apartsOf({ scene, tree }, list).map((a) => tree.definitionNames[tree.definition[a.node]!]!);
    const cut = (name: string, x: KeptHole): FitAsk['cuts'][number] => { const [, lo, size] = parts.find((p) => p[0] === name)!; const hi = lo.map((v, k) => v + size[k]!) as V; return cutOf(x, boardOf({ lo, hi }, [...size].sort((a, b) => b - a))!, names.indexOf(name), PLAIN, [0, 0, 0], 1); };
    const out = await fittedPlates(scene, 'a.skp', { ...scope, plates: { ...scope.plates, fit: { adds: [], cuts: [cut('상판', hole({ far: [true, true] })), cut('상판', hole({ shape: 'soft', x: 600, y: 300, w: 120, h: 60, r: 10 })), cut('옆판', hole({ shape: 'soft', x: 280, y: 360, w: 30, h: 80, r: 15 }))] } } });
    const row = (name: string) => (out.plates as PlateList).rows.findIndex((r) => r.names[0] === name);
    const mills = (name: string) => (out.plates as PlateList).rows[row(name)]!.mills!.map((m) => [m.kind, m.d ?? [m.len, m.wide], m.round ?? 0, m.corner?.r ?? 0]);
    expect([out.fitted!.stops, mills('상판'), mills('옆판')]).toEqual([[], [['hole', 60, 0, 0], ['hole', [120, 60], 0, 10]], [['hole', [80, 30], 2, 0]]]);
    // 긴 쪽이 가로인 도면에서: 오른쪽과 뒤에서 100 · 200이면 (1100, 400)이거나 뒤집힌 자리
    const c = out.shapes![row('상판')]!.flatMap((l) => l.segs.flatMap((s) => (s.kind === 'circle' ? [s.c] : [])))[0]!;
    expect([Math.min(c[0], 1200 - c[0]), Math.min(c[1], 600 - c[1])]).toEqual([expect.closeTo(100, 1), expect.closeTo(200, 1)]);
  });
  it('632차: 깊이를 준 것은 홈으로 판다. 목록에 홈의 폭 · 길이 · 깊이가 나오고, 홈의 바닥에서 뚫은 구멍도 함께다. 구멍과 만나는 홈은 파지 않는다', async () => {
    const parts = [['선반', [18, 0, 300], [564, 300, 18]], ['옆판', [0, 0, 0], [18, 560, 720]]] as [string, V, V][];
    const scene = painted(() => 'White', parts);
    const scope = scopeOf(scene);
    const list = sceneToPlates(scene, 'a.skp', scope).plates as PlateList;
    const tree = readTree(scene)!;
    const names = apartsOf({ scene, tree }, list).map((a) => tree.definitionNames[tree.definition[a.node]!]!);
    // 선반의 밑면(z 300)에서 위로 8, 앞에서 40 ~ 57. 옆판의 안쪽 면(x 18)에서 6, 앞에서 50 ~ 60에 세로로
    const under = (x0: number, x1: number, open: [boolean, boolean], y = 40): FitAsk['cuts'][number] => ({ i: names.indexOf('선반'), n: [0, 0, -1], ring: [[x0, y, 300], [x1, y, 300], [x1, y + 17, 300], [x0, y + 17, 300]], deep: 8, open });
    const wire: FitAsk['cuts'][number] = cutOf(hole({ x: 30, y: 48.5, w: 8 }), boardOf({ lo: [18, 0, 300], hi: [582, 300, 318] }, [564, 300, 18])!, names.indexOf('선반'), PLAIN, [0, 0, 0], 1);
    const side: FitAsk['cuts'][number] = { i: names.indexOf('옆판'), n: [1, 0, 0], ring: [[18, 50, 100], [18, 50, 600], [18, 60, 600], [18, 60, 100]], deep: 6, open: [false, false] };
    const made = async (cuts: FitAsk['cuts']) => { const out = await fittedPlates(scene, 'a.skp', { ...scope, plates: { ...scope.plates, fit: { adds: [], cuts } } }); const l = out.plates as PlateList; return { stops: out.fitted!.stops, mills: (name: string) => (l.rows.find((r) => r.names[0] === name)!.mills ?? []).map((m) => [m.kind, m.d ?? [m.len, m.wide], m.depth ?? 0]), rows: l.rows, shapes: out.shapes! }; };
    const one = await made([wire, under(18, 582, [true, true]), side]);
    expect([one.stops, one.mills('선반').sort(), one.mills('옆판')]).toEqual([[], [['hole', 8, 18], ['pocket', [564, 17], 8]].sort(), [['pocket', [500, 10], 6]]]);
    // 라우터 프로그램에도 든다: 홈은 지름 6의 끝밀로 8까지, 홈의 바닥의 구멍은 지름 8의 드릴로 뚫는다. 열린 끝에서는 날이 판의 밖까지 나간다
    const at = one.rows.findIndex((r) => r.names[0] === '선반');
    const tool: RouteTool = { kind: 'mill', no: 1, d: 6, flute: 25, rpm: 18000, feed: 6000, plunge: 2000, step: 10, tip: 0 };
    const down = !!one.rows[at]!.mills!.find((m) => m.kind === 'pocket')!.back;
    const steps = routeSteps([{ size: one.rows[at]!.size, loops: one.shapes[at]!, mills: one.rows[at]!.mills!, tips: [] }], [{ part: 0, x: 20, y: 20, turned: false, over: down, half: false }], { thick: 18, through: 0.2, hole: () => 1, pocket: 0, cut: 0, aside: 3, hold: 'none', tabs: { count: 2, width: 8, thick: 3, under: null }, skin: 0.5, corner: 'leave', climb: true }, [tool, { ...tool, kind: 'drill', no: 2, d: 8, tip: 1 }]);
    let got = steps.next();
    while (!got.done) got = steps.next();
    const dug = got.value.ops.find((o) => o.what === 'pocket')!;
    const xs = dug.path.flatMap((q) => [q.a[0], q.b[0]]);
    expect([got.value.stops, got.value.ops.map((o) => o.what), dug.zs.at(-1), Math.min(...xs) < 20, Math.max(...xs) > 584]).toEqual([[], ['hole', 'pocket', 'outer'], 8, true, true]);
    const shut = await made([under(60, 500, [false, false]), under(300, 560, [false, false], 50)]);
    expect([shut.stops, shut.mills('선반')]).toEqual([[{ cut: 1, why: 'hit' }], [['pocket', [440, 17], 8]]]);
  });
  it('기억은 넣지 않은 칸을 비운 채로 읽고, 알아볼 수 없는 것만 버린다', () => {
    const l = [hole({ y: null, far: [false, true], all: true }), hole({ id: '@3/1/0~2', shape: 'soft', h: 40, r: 5, x: 0 })];
    expect(readHoles(JSON.parse(JSON.stringify(packHoles(l))))).toEqual(l);
    // 628차: 자리는 처음 모형의 끝에서 잰 것이라, 벽에 맞춰 끝이 나간 판에서 넣었으면 0보다 작을 수 있다
    expect([readHoles([['x y', 0, 1, 2, 3, 4, 5, 0], ['0123abcd', 9], ['0123abcd', 0, -5, 1e9, 'a']]).map((x) => [x.x, x.y, x.w]), lastingHoles(l)!.length]).toEqual([[[-5, null, null]], 1]);
  });
});

describe('625차: 배부른 옆벽', () => {
  const RULES: FitRules = { least: 5, most: 100, place: 'still', room: 5, inset: 50, sides: true, between: true, top: false, kick: false, trim: true };
  const units: FitUnit[] = [{ key: 'u1', box: { u0: 20, u1: 1220, v0: 0, v1: 600, z0: 0, z1: 720 }, face: 600, how: 'floor', low: 100, kicked: false }, { key: 'p1', box: { u0: 20, u1: 1220, v0: 0, v1: 600, z0: 720, z1: 750 }, face: 600, how: 'over', low: null, kicked: false, slab: true }];
  const square = { a: 300, b: 400, c: 500, deep: null, by: null, long: null };
  const site: Site = { ...freshSite(), widths: [0, 2400].map((z) => ({ z, w: 1240, l: 0 })), corners: [square, square], bow: [0, 1240].map((x) => ({ x, out: 0 })), beside: [[{ x: 0, out: 0 }, { x: 300, out: 12 }, { x: 600, out: 2 }], []] };
  it('가운데가 나온 옆벽에서는 거기가 가장 좁고, 상판의 끝과 필러가 나온 데를 따른다. 적었다 읽어도 같다', () => {
    const r = fitOf(readSite(JSON.parse(JSON.stringify(packSite(site))))!, RULES, units, [[0, 1]], 18);
    // 곧은 벽이면 양쪽 20씩 남는다. 왼쪽은 가운데에서 12 줄고, 앞줄에서는 2 준다
    expect([r.slack, r.strips.find((s) => s.kind === 'left')!.sides.slice(0, 2), r.tops[0]!.bends, r.tops[0]!.left, r.tops[0]!.right]).toEqual([expect.closeTo(28), [expect.closeTo(18), expect.closeTo(18)], { left: [[0, 20], [300, 8], [600, 18]] }, [20, 18], [20, 20]]);
    // 앞으로 갈수록 벽이 물러나므로(600에서 10 ÷ 300) 필러를 그만큼 눕혀 켠다
    expect(r.strips.find((s) => s.kind === 'left')!.bevel).toBeCloseTo((Math.atan(10 / 300) * 180) / Math.PI, 6);
  });
  it('상판의 옆 변이 벽이 꺾이는 데에서 꺾인다', async () => {
    const scene = painted(() => 'White', [['상판', [0, 0, 820], [1200, 600, 30]], ['옆판', [0, 0, 0], [18, 560, 820]]]);
    const scope = scopeOf(scene);
    const list = sceneToPlates(scene, 'a.skp', scope).plates as PlateList;
    const tree = readTree(scene)!;
    const i = apartsOf({ scene, tree }, list).findIndex((a) => tree.definitionNames[tree.definition[a.node]!] === '상판');
    const out = await fittedPlates(scene, 'a.skp', { ...scope, plates: { ...scope.plates, fit: { adds: [], cuts: [], trims: [{ i, u: [1, 0, 0], n: [0, -1, 0], box: [0, 1200, -600, 0], back: [[0, 0], [1200, 0]], left: [20, 18], right: null, bends: { left: [[-600, 20], [-300, 8], [0, 18]] } }] } } });
    const at = (out.plates as PlateList).rows.findIndex((r) => r.names[0] === '상판');
    const sides = out.shapes![at]!.find((l) => l.layer === 'OUTLINE')!.segs.map((s) => (s.kind === 'line' ? Math.hypot(s.a[0] - s.b[0], s.a[1] - s.b[1]) : 0)).sort((a, b) => a - b);
    expect([out.fitted!.kept, sides.map((v) => +v.toFixed(1))]).toEqual([undefined, [Math.hypot(300, 10), Math.hypot(300, 12), 600, 1218, 1220].map((v) => +v.toFixed(1))]);
  });
});

describe('625차: 라우터가 비스듬히 들어가기', () => {
  const tool: RouteTool = { kind: 'mill', no: 1, d: 6, flute: 25, rpm: 18000, feed: 6000, plunge: 1500, step: 6, tip: 0, ramp: 3 };
  const style: GcodeStyle = { unit: 'mm', corner: 'fl', axis: 'x', zero: 'top', safe: 10, change: 'm6', note: 'paren', percent: false, arcs: true };
  const L = 200;
  const path = ([[0, 0], [L, 0], [L, 100], [0, 100]] as [number, number][]).map((a, i, l) => ({ a, b: l[(i + 1) % 4]! }));
  const code = (op: Partial<RouteOp>, t: Partial<RouteTool> = {}) => gcodeOf({ board: [400, 300, 18], ops: [{ tool: 0, what: 'outer', seat: 0, path, at: path[0]!.a, closed: true, zs: [6, 12], ...op }], tools: [{ ...tool, ...t }], style, head: [], part: () => '1' });
  /** 움직임마다의 자리(X · Y · 깊이)와 이송 */
  const moves = (text: string): number[][] => { let [x, y, z, f] = [0, 0, -10, 0]; return text.split('\r\n').flatMap((s) => { if (!/^G[01] /.test(s)) return []; const v = (c: string): number | undefined => { const m = new RegExp(`${c}(-?[\\d.]+)`).exec(s); return m ? Number(m[1]) : undefined; }; [x, y, z, f] = [v('X') ?? x, v('Y') ?? y, 0 - (v('Z') ?? 0 - z), v('F') ?? f]; return [[x, y, z, f, s.startsWith('G0') ? 0 : 1]]; }); };
  it('길의 처음을 오가며 넣은 각으로 내려가 처음 자리로 돌아온 다음 돈다. 내려가는 빠르기는 내려가는 이송을 넘지 않는다', () => {
    const { files: [f], steep } = code({});
    const l = moves(f!.text);
    const tan = Math.tan((3 * Math.PI) / 180);
    const lean = l.slice(1).flatMap((m, i) => { const [a, b] = [l[i]!, m]; const long = Math.hypot(b[0]! - a[0]!, b[1]! - a[1]!); return b[4] && b[2]! > a[2]! + 1e-9 ? [[long, (b[2]! - a[2]!) / (long || 1), b[3]!]] : []; });
    // 걸음마다 6을 3°로: 114.5 mm를 반씩 오간다. 처음 한 번만 허공에서 윗면까지 곧게
    expect([steep, lean.filter((m) => !m[0]).length, lean.filter((m) => m[0]).map((m) => [m[0], m[1], m[2]])]).toEqual([0, 1, Array.from({ length: 4 }, () => [expect.closeTo(3 / tan, 2), expect.closeTo(tan, 4), 6000])]);
    expect(f!.text).toContain('RAMP 3 DEG');
    // 가파르면 이송을 늦춘다: 1500 ÷ sin 25°
    expect(moves(code({}, { ramp: 25 }).files[0]!.text).some((m) => Math.abs(m[3]! - 1500 / Math.sin((25 * Math.PI) / 180)) < 0.1)).toBe(true);
    // 각을 비우면 전과 같다
    expect(code({}, { ramp: 0 }).files[0]!.text.split('\r\n').filter((s) => /^G1 Z/.test(s))).toEqual(['G1 Z-6.0 F1500.0', 'G1 Z-12.0 F1500.0']);
  });
  it('다리의 뒤에서도 비스듬히 내려가고, 다리의 구간에서는 다리보다 깊이 가지 않는다. 오갈 자리가 없으면 곧게 내려가고 센다', () => {
    const tabs = { at: [[90, 110]] as [number, number][], z: 9 };
    const l = moves(code({ tabs }).files[0]!.text);
    const deep = l.slice(1).flatMap((m, i) => (m[1] === 0 && l[i]![1] === 0 && Math.min(m[0]!, l[i]![0]!) >= 90 - 1e-6 && Math.max(m[0]!, l[i]![0]!) <= 110 + 1e-6 && m[0] !== l[i]![0] ? [Math.max(m[2]!, l[i]![2]!)] : []));
    expect(Math.max(...deep)).toBe(9);
    expect(code({ tabs: { at: [[0.5, 599.5]], z: 9 }, zs: [12] }).steep).toBe(2);
  });
});
