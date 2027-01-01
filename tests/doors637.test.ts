/**
 * 637차: 짠 문의 크기를 바꾸고 홈과 장부를 넣는 워커의 셈(src/convert/resize.ts · fronts.ts · doors.ts · skin.ts), 살을 넣은 유리문을 문으로 읽는 것(clash.ts). 답은 손으로 셈한 것이다. 많은 꼴을 새 크기로 처음부터 지은 것과 견준 것은 README의 637차 절에 있다
 */
import type { Mesh3d } from 'opencad-viewer3d/types';
import { describe, expect, it } from 'vitest';
import { apartsOf } from '../src/app/apartmesh';
import type { FacesAsk, PastAsk, PlateList, SizeAsk } from '../src/app/protocol';
import { readTree } from '../src/app/tree';
import { frontsOf, lidded, sightFor, type Solid } from '../src/convert/clash';
import { carve } from '../src/convert/doors';
import { fittedPlates, sceneToPlates, sizedPlates } from '../src/convert/platesjob';
import { type Block, mesh, part, run } from './boxes';
import { painted, type Scene, scopeOf } from './finishents';
import { type Box, carcass, fronted } from './frontents';

const EVEN = { how: 'even' } as const;
const names = (scene: Scene): string[] => { const t = readTree(scene)!; const list = sceneToPlates(scene, 'a.skp', scopeOf(scene)).plates as PlateList; return apartsOf({ scene, tree: t }, list).map((a) => t.definitionNames[t.definition[a.node]!]!); };
const sizes = (l: PlateList, like: RegExp): string[] => l.rows.flatMap((r) => (r.names.some((n) => like.test(n)) ? [`${r.count} ${[...r.names].sort().join('+')} ${r.size.map((v) => +v.toFixed(1)).join('×')}`] : [])).sort();
/** 보이는 대로만 그린 문. 울거미의 폭 s, 두께 20, 알판 6(앞에서 7). cups: 왼쪽 세로에 컵 */
const butt = (k: string, [u0, u1, z0, z1]: readonly [number, number, number, number], s = 60, cups: readonly number[] = []): Box[] => {
  const box = (name: string, x0: number, x1: number, a: number, b: number, y = [-582, -562]): Box => ({ name: `${k}${name}`, lo: [x0, y[0]!, a], hi: [x1, y[1]!, b] });
  return [{ ...box('왼세로', u0, u0 + s, z0, z1), holes: cups.map((z) => ({ on: 1 as const, at: [u0 + 22.5, z] as [number, number], r: 17.5, deep: 12, hi: true })) }, box('오른세로', u1 - s, u1, z0, z1), box('아래가로', u0 + s, u1 - s, z0, z0 + s), box('위가로', u0 + s, u1 - s, z1 - s, z1), box('알판', u0 + s, u1 - s, z0 + s, z1 - s, [-575, -569])];
};
const AT = { right: [1, 0], front: [0, -1], irons: [] } as const;

describe('637차: 크기를 바꿔도 울거미의 폭은 그대로다', () => {
  it('칸이 137뿐인 두 문의 장을 60 넓히면 칸만 30씩 넓어진다(전에는 울거미까지 나눠 늘었다). 위아래도 같다', async () => {
    const scene = fronted([['장', [...carcass('가', 0, 600), ...butt('왼', [1.5, 298.5, 101.5, 818.5], 80), ...butt('오른', [301.5, 598.5, 101.5, 818.5], 80)]]]);
    const own = names(scene).map((_, i) => i);
    const size: SizeAsk = { ...AT, right: [1, 0], front: [0, -1], own, irons: [], to: [660, null, 800], split: [EVEN, EVEN, EVEN], parts: {}, groups: {}, kits: [] };
    const scope = scopeOf(scene);
    const out = await sizedPlates(scene, 'a.skp', { ...scope, plates: { ...scope.plates, size } });
    // 칸 137 × 557이 167 × 637로
    expect([out.sized!.stops, sizes(out.plates as PlateList, /세로|가로|알판/)]).toEqual([[], ['2 오른알판+왼알판 637×167×6', '4 오른아래가로+오른위가로+왼아래가로+왼위가로 167×80×20', '4 오른오른세로+오른왼세로+왼오른세로+왼왼세로 797×80×20']]);
  });
  it('가운데 가로대 둘로 칸이 고른 문은 곁에 선반이 있어도 고르게 높아진다(전에는 가운데 칸이 그대로이고 바깥 두 칸만 늘었다)', async () => {
    // 칸 159 셋, 가로대 60 둘. 선반은 아래 가로대에서 59.5 위라 한 기둥으로 묶였다
    const [u0, u1] = [1.5, 598.5];
    const bar = (name: string, a: number, b: number, y = [-582, -562]): Box => ({ name, lo: [u0 + 60, y[0]!, a], hi: [u1 - 60, y[1]!, b] });
    const door: Box[] = [{ name: '왼세로', lo: [u0, -582, 101.5], hi: [u0 + 60, -562, 818.5] }, { name: '오른세로', lo: [u1 - 60, -582, 101.5], hi: [u1, -562, 818.5] }, bar('아래가로', 101.5, 161.5), bar('가운데', 320.5, 380.5), bar('가운데', 539.5, 599.5), bar('위가로', 758.5, 818.5), ...[161.5, 380.5, 599.5].map((z) => bar('알판', z, z + 159, [-575, -569]))];
    const scene = fronted([['장', [...carcass('가', 0, 600), { name: '선반', lo: [18, -540, 440], hi: [582, -20, 458] }, ...door]]]);
    const size: SizeAsk = { ...AT, right: [1, 0], front: [0, -1], own: names(scene).map((_, i) => i), irons: [], to: [null, null, 870], split: [EVEN, EVEN, EVEN], parts: {}, groups: {}, kits: [] };
    const scope = scopeOf(scene);
    const out = await sizedPlates(scene, 'a.skp', { ...scope, plates: { ...scope.plates, size } });
    expect([out.sized!.stops, sizes(out.plates as PlateList, /세로|가로|가운데|알판/)]).toEqual([[], ['2 오른세로+왼세로 867×60×20', '3 알판 477×209×6', '4 가운데+아래가로+위가로 477×60×20']]);
    // 앞 판에서 칸마다 넣어 둔 몫(칸이 넷)은 지금의 칸(선반의 위아래 둘)과 맞지 않는다: 앞의 둘만 쓰지 않고 넣은 높이를 지킨다
    const kept = await sizedPlates(scene, 'a.skp', { ...scope, plates: { ...scope.plates, size: { ...size, split: [EVEN, EVEN, { how: 'own', grow: [60, 0, 30, 60] }] } } });
    expect(sizes(kept.plates as PlateList, /세로/)).toEqual(['2 오른세로+왼세로 867×60×20']);
  });
});

describe('637차: 앞판을 맞추면 짠 문의 부품마다 제 만큼 간다', () => {
  const scene = fronted([['장', [...carcass('가', 0, 600), ...butt('문', [1.5, 598.5, 102, 818], 60, [202, 718])]]]);
  const no = (l: readonly string[]): number[] => l.map((n) => names(scene).indexOf(`문${n}`));
  const ask = (more: Partial<FacesAsk>): FacesAsk => ({ right: [1, 0], front: [0, -1], own: names(scene).map((_, i) => i), irons: [], faces: [], ...more });
  const make = (more: Partial<NonNullable<FacesAsk['make']>[number]> = {}): FacesAsk => ask({ make: [{ way: 'v', posts: no(['왼세로', '오른세로']), beams: no(['아래가로', '위가로']), panes: no(['알판']), deep: 10, play: 0, room: 2, ten: 0, shy: 0, ...more }] });
  const made = async (fit: FacesAsk, past: PastAsk[] = []) => { const scope = scopeOf(scene); return fittedPlates(scene, 'a.skp', { ...scope, plates: { ...scope.plates, past, fit: { faces: fit } } }); };
  it('홈과 혀를 넣는다: 가로는 20 길고 알판은 16씩 크다. 장부 30이면 가로가 60 길다. 처음에 맞던 자리는 그대로다', async () => {
    const [tongue, tenon] = [await made(make()), await made(make({ ten: 30, shy: 10 }))];
    expect([tongue.faced!.worse, tongue.faced!.halts, (tongue.plates as PlateList).other, sizes(tongue.plates as PlateList, /^문/)]).toEqual([[], [], [], ['1 문알판 612×493×6', '1 문오른세로 716×60×20', '1 문왼세로 716×60×20', '2 문아래가로+문위가로 497×60×20']]);
    expect(sizes(tenon.plates as PlateList, /가로|알판/)).toEqual(['1 문알판 612×493×6', '2 문아래가로+문위가로 537×60×20']);
  });
  it('홈을 넣은 문의 앞판을 맞춘다: 왼쪽 변 2, 윗변 −3. 가로와 알판은 그만큼 짧아지고 홈에 물린 길이는 그대로다', async () => {
    const by = (l: number, r: number, a: number, b: number): [number, number, number, number] => [l, r, a, b];
    const pieces: NonNullable<FacesAsk['faces'][number]['frame']> = [['왼세로', by(2, 2, 0, -3), 'v'], ['오른세로', by(0, 0, 0, -3), 'v'], ['아래가로', by(2, 0, 0, 0), 'h'], ['위가로', by(2, 0, -3, -3), 'h'], ['알판', by(2, 0, 0, -3), undefined]].map(([n, four, way]) => ({ i: no([n as string])[0]!, by: four as [number, number, number, number], ...(way ? { way: way as 'v' | 'h' } : {}) }));
    const hinge = (z: number, up: number): FacesAsk['faces'][number]['hinges'][number] => ({ at: [24, -562, z], r: 17.5, up, irons: [] });
    const r = await made(ask({ faces: [{ i: no(['왼세로'])[0]!, by: by(2, 0, 0, -3), hinges: [hinge(202, 0), hinge(718, -3)], grips: [], frame: pieces }] }), [{ faces: make() }]);
    expect([r.faced!.halts, r.faced!.stops, r.faced!.worse, sizes(r.plates as PlateList, /^문/)]).toEqual([[], [], [], ['1 문알판 609×491×6', '2 문아래가로+문위가로 495×60×20', '2 문오른세로+문왼세로 713×60×20'].sort().flatMap((x) => (x.startsWith('2 문오른') ? ['1 문오른세로 713×60×20', '1 문왼세로 713×60×20'] : [x])).sort()]);
  });
  it('짓지 않고 까닭을 말한다: 이미 홈이 있는 울거미, 홈의 앞뒤 살이 1뿐, 컵이 장부 구멍에 걸림', async () => {
    const halts = async (fit: FacesAsk, past: PastAsk[] = []): Promise<unknown> => { const r = await made(fit, past); return [!!r.made, r.faced!.halts.map((h) => [h.why, names(scene)[h.i], +h.by.toFixed(2)])]; };
    const posts = ['문오른세로', '문왼세로'];
    expect(await halts(make(), [{ faces: make() }])).toEqual([false, expect.arrayContaining(posts.map((n) => ['plain', n, 0]))]);
    expect(await halts(make({ play: 12 }))).toEqual([false, expect.arrayContaining([['lip', '문왼세로', 1]])]);
    // 컵의 안쪽 끝은 41.5, 장부 45는 16.5까지 간다. 컵 [184.5, 219.5]은 아래 가로대(162까지)보다 위라 홈(51.5부터)만 지나 괜찮다
    expect([await halts(make({ ten: 45 })), (await halts(make({ deep: 22, room: 2 })))]).toEqual([[true, []], [false, [['hit', '문왼세로', 0]]]]);
  });
});

it('637차: 좁은 칸의 짧은 살(36)도 앞판을 맞추면 두 끝이 저마다 간다(전에는 두 끝이 40 안이라 한 덩이로 밀렸다)', async () => {
  const bar = (name: string, [x0, z0]: [number, number], [x1, z1]: [number, number]): Box => ({ name: `문${name}`, lo: [x0, -582, z0], hi: [x1, -562, z1] });
  const scene = fronted([['장', [...carcass('가', 0, 600), bar('왼세로', [1.5, 102], [61.5, 818]), bar('오른세로', [538.5, 102], [598.5, 818]), bar('아래가로', [61.5, 102], [538.5, 162]), bar('위가로', [61.5, 758], [538.5, 818]), bar('가운데', [97.5, 162], [142.5, 758]), bar('살', [61.5, 400], [97.5, 418])]]]);
  const no = (n: string): number => names(scene).indexOf(`문${n}`);
  const frame = ([['왼세로', [6, 6], 'v'], ['가운데', [4, 4], 'v'], ['아래가로', [6, 0], 'h'], ['위가로', [6, 0], 'h'], ['살', [6, 4], 'h']] as const).map(([n, [l, r], way]) => ({ i: no(n), by: [l, r, 0, 0] as [number, number, number, number], way }));
  const scope = scopeOf(scene);
  const faces = { right: [1, 0], front: [0, -1], own: names(scene).map((_, i) => i), irons: [], faces: [{ i: no('왼세로'), by: [6, 0, 0, 0], hinges: [], grips: [], frame }] } as unknown as FacesAsk;
  const r = await fittedPlates(scene, 'a.skp', { ...scope, plates: { ...scope.plates, fit: { faces } } });
  expect([r.faced!.halts, sizes(r.plates as PlateList, /살|가로/)]).toEqual([[], ['1 문살 34×20×18', '2 문아래가로+문위가로 471×60×20']]);
});

it('637차: 가로가 끝까지 지나가는 문에서도 컵이 알판에 걸리는 것을 본다: 알판이 세로의 위아래로 모두 나가 있다', async () => {
  const [u0, u1, z0, z1] = [1.5, 598.5, 102, 818];
  const box = (name: string, lo: [number, number], hi: [number, number], y = [-582, -562]): Box => ({ name: `문${name}`, lo: [lo[0], y[0]!, lo[1]], hi: [hi[0], y[1]!, hi[1]] });
  const turned = [box('아래가로', [u0, z0], [u1, z0 + 60]), box('위가로', [u0, z1 - 60], [u1, z1]), { ...box('왼세로', [u0, z0 + 60], [u0 + 60, z1 - 60]), holes: [300, 620].map((z) => ({ on: 1 as const, at: [u0 + 22.5, z] as [number, number], r: 17.5, deep: 12, hi: true })) }, box('오른세로', [u1 - 60, z0 + 60], [u1, z1 - 60]), box('알판', [u0 + 60, z0 + 60], [u1 - 60, z1 - 60], [-575, -569])];
  const scene = fronted([['장', [...carcass('가', 0, 600), ...turned]]]);
  const scope = scopeOf(scene);
  let order = names(scene);
  const no = (n: string): number => order.indexOf(`문${n}`);
  const base = { right: [1, 0], front: [0, -1], own: names(scene).map((_, i) => i), irons: [], faces: [] } as unknown as FacesAsk;
  const make: FacesAsk = { ...base, make: [{ way: 'h', posts: [no('아래가로'), no('위가로')], beams: [no('왼세로'), no('오른세로')], panes: [no('알판')], deep: 10, play: 0, room: 2, ten: 0, shy: 0 }] };
  // 홈을 넣으면 부품의 차례가 바뀐다
  const first = await fittedPlates(scene, 'a.skp', { ...scope, plates: { ...scope.plates, fit: { faces: make } } });
  const drawn = { units: 'mm', meshes: first.made!.meshes, lines: first.made!.lines, meta: first.made!.meta } as unknown as Scene;
  const tree = readTree(drawn)!;
  order = apartsOf({ scene: drawn, tree }, first.plates as PlateList).map((a) => tree.definitionNames[tree.definition[a.node]!]!);
  // 문을 왼쪽으로 넓히면 컵은 옆판을 따라 그대로다. 홈의 바닥은 세로의 변에서 50, 알판은 여유 2를 두고 52부터이고 컵의 안쪽 끝은 40이다: 9는 되고, 11이면 알판에는 닿지 않아도 홈으로 1 뚫린다
  const wider = async (by: number): Promise<unknown> => {
    const frame = (['아래가로', '위가로', '왼세로', '알판'] as const).map((n) => ({ i: no(n), by: [by, n === '왼세로' ? by : 0, 0, 0] as [number, number, number, number], ...(n === '알판' ? {} : { way: n === '왼세로' ? 'v' as const : 'h' as const }) }));
    const hinges = [300, 620].map((z) => ({ at: [u0 + 22.5, -562, z] as [number, number, number], r: 17.5, up: 0, irons: [] }));
    const r = await fittedPlates(scene, 'a.skp', { ...scope, plates: { ...scope.plates, past: [{ faces: make }], fit: { faces: { ...base, faces: [{ i: no('왼세로'), by: [by, 0, 0, 0], hinges, grips: [], frame }] } } } });
    return r.faced!.halts.map((h) => [h.why, order[h.i], +h.by.toFixed(1)]);
  };
  expect([await wider(-9), await wider(-11), await wider(-13)]).toEqual([[], [['hit', '문왼세로', 1]], [['hit', '문왼세로', 3]]]);
});

it('637차: 네모에서 파낸 입체는 닫혀 있다. 곧은 변의 가운데 점은 이웃한 면과 함께 뺀다', () => {
  const { faces, pts } = carve([[0, 0, 0], [60, 20, 700]], [[[50, 7, 0], [60, 13, 700]], [[30, 7, 10], [60, 13, 50]]]);
  const edges = new Map<string, number>();
  for (const f of faces) for (const l of f.loops) l.forEach((a, k) => { const b = l[(k + 1) % l.length]!; const key = a < b ? `${a} ${b}` : `${b} ${a}`; edges.set(key, (edges.get(key) ?? 0) + (a < b ? 1 : -1)); });
  // 세 축으로 잰 것을 더했으므로 셋으로 나눈다. 부피: 60 × 20 × 700 − 홈 10 × 6 × 700 − 장부 구멍의 나머지 20 × 6 × 40
  const volume = faces.reduce((s, { loops, n }) => s + loops.reduce((m, l) => { const a = n.findIndex((v) => v !== 0); const [u, v] = [(a + 1) % 3, (a + 2) % 3]; return m + (pts[l[0]!]![a]! * l.reduce((q, i, k) => { const [p, r] = [pts[i]!, pts[l[(k + 1) % l.length]!]!]; return q + p[u]! * r[v]! - r[u]! * p[v]!; }, 0)) / 2; }, 0), 0);
  expect([[...edges.values()].every((v) => v === 0), +(volume / 3).toFixed(3)]).toEqual([true, 60 * 20 * 700 - 10 * 6 * 700 - 20 * 6 * 40]);
});

describe('637차: 고친 면의 무늬는 처음 자리를 그대로 잇는다', () => {
  const scene = painted((name) => (name === '문' ? 'Oak' : 'White'), undefined, 'Oak');
  const list = sceneToPlates(scene, 'a.skp', scopeOf(scene)).plates as PlateList;
  /** 문의 앞면(y = −18)에서 자리마다의 무늬 좌표. 같은 꼭짓점을 옆면과 밑면도 쓰므로, 세 점이 모두 앞면에 놓인 삼각형에서만 읽는다 */
  const front = (s: Scene): { x: number; z: number; u: number; v: number }[] => s.meshes.flatMap((m: Mesh3d) => {
    if (!m.uvs || !m.texture) return [];
    const st = m.uvs.length / (m.positions.length / 3);
    const at = (i: number): { x: number; y: number; z: number; u: number; v: number } => { const [x, y, z] = [0, 1, 2].map((c) => m.positions[3 * i + c]! + (m.origin?.[c] ?? 0)) as [number, number, number]; return { x, y, z, u: m.uvs![st * i]! + 0, v: m.uvs![st * i + 1]! + 0 }; };
    return Array.from({ length: m.indices!.length / 3 }, (_, t) => [0, 1, 2].map((c) => at(m.indices![3 * t + c]!))).filter((l) => l.every((q) => Math.abs(q.y + 18) < 1e-3)).flat();
  });
  const spot = (s: Scene, x: number, z: number): number[] => { const p = front(s).find((q) => Math.abs(q.x - x) < 0.01 && Math.abs(q.z - z) < 0.01); if (!p) throw new Error(`없음 ${x} ${z}`); return [p.u, p.v]; };
  it('상판까지 640인 장을 100 넓히면 왼쪽 문은 왼쪽 끝에서, 오른쪽 문은 제자리에서 이어진다: 늘어나지 않는다', async () => {
    const scope = scopeOf(scene);
    const own = list.rows.flatMap((r) => Array.from({ length: r.count }, () => 0)).map((_, i) => i);
    const out = await sizedPlates(scene, 'a.skp', { ...scope, plates: { ...scope.plates, size: { right: [1, 0], front: [0, -1], own, irons: [], to: [740, null, null], split: [EVEN, EVEN, EVEN], parts: {}, groups: {}, kits: [] } } });
    expect(out.sized!.stops).toEqual([]);
    const now = { ...scene, ...out.sized!.scene! } as Scene;
    // 처음: 문 [2, 299]와 [301, 598]. 무늬는 가로 508마다 되풀이된다
    const [a, b] = [spot(scene, 2, 2), spot(scene, 299, 2)];
    const step = (b[0]! - a[0]!) / 297;
    expect([Math.abs(step).toFixed(6), spot(now, 2, 2).map((v) => +v.toFixed(4) + 0)]).toEqual([(1 / 508).toFixed(6), a.map((v) => +v.toFixed(4) + 0)]);
    // 왼쪽 문은 [2, 349]: 오른쪽 끝의 무늬는 50을 더 간 것이다. 오른쪽 문은 50 옮겨 [351, 698]
    expect([(spot(now, 349, 2)[0]! - a[0]!).toFixed(4), (spot(now, 698, 2)[0]! - spot(scene, 301, 2)[0]!).toFixed(4), +spot(now, 351, 2)[0]!.toFixed(4)]).toEqual([(347 * step).toFixed(4), (347 * step).toFixed(4), +spot(scene, 301, 2)[0]!.toFixed(4)]);
  });
});

describe('637차: 문과 서랍을 알아보는 것', () => {
  const look = (parts: readonly Block[], deg = 0): { leaves: string[]; drawers: string[] } => {
    const [c, s] = [Math.cos((deg * Math.PI) / 180), Math.sin((deg * Math.PI) / 180)];
    const solids = parts.map((p): Solid => ({ tris: mesh(p).map((_, k, t) => (k % 3 === 0 ? c * t[k]! - s * t[k + 1]! : k % 3 === 1 ? s * t[k - 1]! + c * t[k]! : t[k]!)), board: true, hard: false }));
    const at = { right: [c, s, 0] as [number, number, number], front: [s, -c, 0] as [number, number, number] };
    const own = parts.map((_, i) => i);
    const sight = sightFor(solids, at);
    const { fronts } = lidded({ ask: { own, hard: [] }, sight, fronts: run(frontsOf(sight, { own, hard: [], paths: new Map(own.map((i) => [i, []])), ...at })) }, () => false);
    const say = (l: readonly { own: number[] }[]): string[] => l.map((x) => x.own.map((i) => parts[i]!.name).sort().join()).sort();
    return { leaves: say(fronts.leaves), drawers: say(fronts.drawers) };
  };
  const body = [part('옆', [0, 0, 0, 18, 400, 700]), part('옆', [582, 0, 0, 600, 400, 700]), part('밑', [18, 0, 0, 582, 400, 18]), part('위', [18, 0, 682, 582, 400, 700]), part('뒤', [18, 390, 18, 582, 398, 682])];
  it('폭 18의 살을 넣은 유리문도 문 한 짝이고, 뒤가 트인 턱에 놓은 큰 유리는 그 문의 것이다', () => {
    const frame = [part('세로', [2, -22, 2, 62, -2, 698]), part('세로', [538, -22, 2, 598, -2, 698]), part('가로', [62, -22, 2, 538, -2, 62]), part('가로', [62, -22, 638, 538, -2, 698])];
    const bars = [part('살', [291, -22, 62, 309, -2, 638]), part('유리', [62, -14, 62, 291, -10, 638]), part('유리', [309, -14, 62, 538, -10, 638])];
    expect(look([...body, ...frame, ...bars]).leaves).toEqual(['가로,가로,살,세로,세로,유리,유리']);
    const step = (b: Block, h: Parameters<typeof part>[1]): Block => part(b.name, [...([0, 1, 2].map((c) => Math.min(...b.boxes.map((q) => q[c]!)))), ...([3, 4, 5].map((c) => Math.max(...b.boxes.map((q) => q[c]!))))] as unknown as Parameters<typeof part>[1], h);
    const rebate = [step(frame[0]!, [52, -14, 2, 62, -2, 698]), step(frame[1]!, [538, -14, 2, 548, -2, 698]), step(frame[2]!, [62, -14, 52, 538, -2, 62]), step(frame[3]!, [62, -14, 638, 538, -2, 648])];
    expect(look([...body, ...rebate, part('유리', [54, -14, 54, 546, -9, 646])]).leaves).toEqual(['가로,가로,세로,세로,유리']);
  });
  it('가로가 끝까지 지나가고 아래 가로만 143으로 높은 유리문도 한 짝이다(전에는 세로의 짧은 끝이 넓은 판에 닿아 셋으로 갈렸다)', () => {
    const turned = [part('가로', [2, -22, 2, 598, -2, 145], [2, -14, 135, 598, -2, 145]), part('가로', [2, -22, 638, 598, -2, 698], [2, -14, 638, 598, -2, 648]), part('세로', [2, -22, 145, 62, -2, 638], [52, -14, 145, 62, -2, 638]), part('세로', [538, -22, 145, 598, -2, 638], [538, -14, 145, 548, -2, 638])];
    expect(look([...body, ...turned, part('유리', [54, -14, 137, 546, -9, 646])]).leaves).toEqual(['가로,가로,세로,세로,유리']);
  });
  it('가로가 끝까지 지나가는 문은 컵을 그리지 않았어도 미닫이가 아니다: 알판이 두 세로 사이를 꽉 채워 밀 데가 없다', () => {
    const groove = (b: readonly [number, number, number, number, number, number], h: readonly [number, number, number, number, number, number]): Block => part('가로', b, h);
    const turned = [groove([2, -22, 2, 598, -2, 62], [2, -15, 52, 598, -9, 62]), groove([2, -22, 638, 598, -2, 698], [2, -15, 638, 598, -9, 648]), part('세로', [2, -22, 62, 82, -2, 638], [72, -15, 62, 82, -9, 638]), part('세로', [518, -22, 62, 598, -2, 638], [518, -15, 62, 528, -9, 638])];
    expect(look([...body, ...turned, part('알판', [74, -14.5, 54, 526, -9.5, 646])]).leaves).toEqual(['가로,가로,세로,세로,알판']);
  });
  it('세로 40 · 가로 18의 빈 앞틀은 문이 아니고, 그 안에 틈을 두고 든 서랍의 앞판도 틀의 것이 아니다', () => {
    const face = [part('틀세로', [0, -20, 0, 40, 0, 700]), part('틀세로', [560, -20, 0, 600, 0, 700]), part('틀가로', [40, -20, 0, 560, 0, 18]), part('틀가로', [40, -20, 682, 560, 0, 700])];
    const tray = (k: string, z: number): Block[] => [part(`${k}앞판`, [43, -18, z, 557, 0, z + 304]), part(`${k}옆`, [52, 0, z + 40, 67, 350, z + 200]), part(`${k}옆`, [533, 0, z + 40, 548, 350, z + 200]), part(`${k}앞`, [67, 0, z + 40, 533, 15, z + 200]), part(`${k}뒤`, [67, 335, z + 40, 533, 350, z + 200]), part(`${k}밑`, [67, 15, z + 50, 533, 335, z + 56])];
    expect(look([...body, ...face, ...tray('가', 43), ...tray('나', 351)])).toEqual({ leaves: [], drawers: ['가뒤,가밑,가앞,가앞판,가옆,가옆', '나뒤,나밑,나앞,나앞판,나옆,나옆'] });
  });
  it('통의 깊이가 꼭 100인 서랍은 23.7° 돌려 놓아도 서랍이다(전에는 99.9999…라 빠졌다)', () => {
    const small = [part('옆', [0, 0, 0, 15, 130, 710]), part('옆', [275, 0, 0, 290, 130, 710]), part('밑', [15, 0, 0, 275, 130, 15]), part('위', [15, 0, 695, 275, 130, 710]), part('뒤', [15, 121, 15, 275, 130, 695])];
    const tray = [part('통옆', [28, 0, 63, 43, 100, 163]), part('통옆', [247, 0, 63, 262, 100, 163]), part('통앞', [43, 0, 63, 247, 15, 163]), part('통뒤', [43, 85, 63, 247, 100, 163]), part('통밑', [28, 0, 54, 262, 100, 63])];
    const all = [0, 23.7, 51, 135].map((deg) => look([...small, ...tray], deg).drawers);
    expect(all).toEqual(all.map(() => ['통뒤,통밑,통앞,통옆,통옆']));
  });
});
