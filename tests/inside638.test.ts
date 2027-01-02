/**
 * 638차: 장 안의 선반 · 서랍 · 칸막이 바꾸기 — 바꾼 장면(src/convert/inside.ts)과 얼마나 옮길지의 셈(src/app/insidejob.ts), 기억(src/app/insidestore.ts). 화면은 tests/app/insideview638.test.ts
 * 답은 바꾼 수를 넣어 표에서 처음부터 다시 지은 장이다: 부품마다 꼭짓점까지 같아야 한다. 이음 일곱 · 거울 · 인치 · 뒤집힌 면 · 나뉜 면까지 섞은 무작위의 장은 저장소에 넣지 않은 자가 본다
 */
import { describe, expect, it } from 'vitest';
import { apartsOf, pieceOf } from '../src/app/apartmesh';
import { evenly, type InsidePlan, planInside, roomFor } from '../src/app/insidejob';
import { freshInside, type KeptInside, packInside, readInside } from '../src/app/insidestore';
import type { InsideAsk, InsideReport, PlateList } from '../src/app/protocol';
import { readTree } from '../src/app/tree';
import { fittedPlates, sceneToPlates } from '../src/convert/platesjob';
import { type Scene, scopeOf } from './finishents';
import { type Closet, closetScene } from './insideents';

interface Read { scene: Scene; names: string[]; spots: string[] }
/** 부품마다 이름과 꼭짓점(0.05 mm까지) */
function readOf(scene: Scene, list: PlateList): Read {
  const t = readTree(scene)!;
  const l = apartsOf({ scene, tree: t }, list);
  const names = l.map((a) => t.names[a.node] || t.definitionNames[t.definition[a.node]!]!);
  const spots = l.map((a, k) => { const { tris } = pieceOf({ scene }, a, [0, 0, 0]); const s = new Set<string>(); for (let i = 0; i < tris.length; i += 3) s.add([tris[i]!, tris[i + 1]!, tris[i + 2]!].map((v) => (Math.round(v * 20) / 20 + 0).toFixed(2)).join()); return `${names[k]}: ${[...s].sort().join(' ')}`; }).sort();
  return { scene, names, spots };
}
const made = (c: Closet): Read => { const scene = closetScene(c); return readOf(scene, sceneToPlates(scene, 'a.skp', scopeOf(scene)).plates as PlateList); };
type Change = Partial<Pick<InsideAsk, 'lifts' | 'slides' | 'drops' | 'adds' | 'leaves' | 'drawers'>>;
const at = (r: Read, name: string, n = 0): number => r.names.flatMap((x, i) => (x === name ? [i] : []))[n]!;
/** 철물은 다보와 걸이봉이다 */
async function change(r: Read, more: Change): Promise<{ report: InsideReport; now: Read | null }> {
  const scope = scopeOf(r.scene);
  const irons = r.names.flatMap((n, i) => (/다보|걸이봉/.test(n) ? [[i]] : []));
  const ask: InsideAsk = { own: r.names.flatMap((n, i) => (/다보|걸이봉/.test(n) ? [] : [i])), irons, right: [1, 0], front: [0, -1], leaves: [], drawers: [], lifts: [], slides: [], drops: [], adds: [], ...more };
  const out = await fittedPlates(r.scene, 'a.skp', { ...scope, plates: { ...scope.plates, fit: { inside: ask } } });
  return { report: out.insided!, now: out.made ? readOf({ ...r.scene, ...out.made, meta: { ...r.scene.meta, ...out.made.meta } } as Scene, out.plates as PlateList) : null };
}
const why = (r: Read, { halts }: InsideReport): unknown[] => halts.map((h) => [h.why, r.names[h.i], h.j === undefined ? null : r.names[h.j], +h.by.toFixed(2)]);

describe('638차: 선반의 높이를 바꾸면 이음이 함께 간다', () => {
  // 줄 구멍 310 + 32k(열), 다보의 가운데에서 선반의 밑면까지 2.5
  const ROWED: Closet = { post: 441, rows: true, shelves: [{ name: '선반 1', cell: 0, z: 408.5, how: 'row' }, { name: '선반 2', cell: 1, z: 568.5, how: 'row' }] };
  it('줄 구멍에 얹은 선반은 다보와 함께 구멍에서 구멍으로만 옮기고, 줄은 그대로다. 벗어난 높이는 몇 mm인지 말한다', async () => {
    const was = made(ROWED);
    const { report } = await change(was, {});
    expect(report.shelves.map((s) => [was.names[s.i], s.cell, +s.z.toFixed(2), s.joint, s.rows!.length, +s.perch!.toFixed(2)]).sort()).toEqual([['선반 1', 0, 408.5, 'row', 10, 2.5], ['선반 2', 1, 568.5, 'row', 10, 2.5]]);
    expect([report.cells.map((c) => c.at.map((v) => +v.toFixed(2))), report.cells[0]!.rows.length]).toEqual([[[18, 441, 18, 982], [459, 882, 18, 982]], 10]);
    const { now } = await change(was, { lifts: [{ i: at(was, '선반 1'), by: 64 }] });
    expect(now!.spots).toEqual(made({ ...ROWED, shelves: [{ ...ROWED.shelves[0]!, z: 472.5 }, ROWED.shelves[1]!] }).spots);
    const off = await change(was, { lifts: [{ i: at(was, '선반 1'), by: 40 }] });
    expect([off.now, why(was, off.report)]).toEqual([null, [['raster', '선반 1', null, 8]]]);
  });
  const SCREWED: Closet = { post: 441, shelves: [{ name: '선반 1', cell: 0, z: 400, how: 'screw' }, { name: '선반 2', cell: 1, z: 400, how: 'screw' }, { name: '선반 3', cell: 1, z: 700, how: 'screw' }], plates: [900] };
  it('박은 선반은 양쪽 판을 뚫은 구멍까지 함께 간다. 칸막이를 함께 뚫은 두 선반은 같은 만큼 갈 때만 옮기고, 하나만 빼면 그 구멍은 남는다', async () => {
    const was = made(SCREWED);
    const lone = await change(was, { lifts: [{ i: at(was, '선반 1'), by: 50 }] });
    expect([lone.now, why(was, lone.report)]).toEqual([null, [['both', '칸막이', '선반 2', 50]]]);
    const [a, b, c] = SCREWED.shelves as [Closet['shelves'][0], Closet['shelves'][0], Closet['shelves'][0]];
    const both = await change(was, { lifts: [{ i: at(was, '선반 1'), by: 50 }, { i: at(was, '선반 2'), by: 50 }, { i: at(was, '선반 3'), by: -25.5 }] });
    expect(both.now!.spots).toEqual(made({ ...SCREWED, shelves: [{ ...a, z: 450 }, { ...b, z: 450 }, { ...c, z: 674.5 }] }).spots);
    // 빼면 왼쪽 옆판의 구멍은 메우고 칸막이의 것은 둔다
    const gone = await change(was, { drops: [at(was, '선반 1')] });
    expect([gone.now!.spots, gone.report.drilled.map((d) => [was.names[d.i], d.moved, d.made, d.shut])]).toEqual([made({ ...SCREWED, shelves: [b, c] }).spots, [['왼옆판', 0, 0, 2]]]);
  });
  it('선반 밑의 경첩 받침 구멍은 선반의 것이 아니다: 처음부터 곁에 있어도 두고, 옮긴 선반을 본보기로 더해도 베끼지 않는다', async () => {
    // 받침의 구멍 398 · 430. 선반 1의 다보는 406이다
    const near: Closet = { ...ROWED, plates: [414] };
    const before = made(near);
    const up = await change(before, { lifts: [{ i: at(before, '선반 1'), by: 64 }] });
    expect(up.now!.spots).toEqual(made({ ...near, shelves: [{ ...ROWED.shelves[0]!, z: 472.5 }, ROWED.shelves[1]!] }).spots);
    // 받침의 구멍 590 · 622. 선반 1은 600.5로 올라가고, 더할 선반은 344.5에 놓인다
    const hinged: Closet = { ...ROWED, plates: [606] };
    const was = made(hinged);
    const { now } = await change(was, { lifts: [{ i: at(was, '선반 1'), by: 192 }], adds: [{ like: at(was, '선반 1'), left: at(was, '왼옆판'), right: at(was, '칸막이'), z: 344.5, name: '선반 3' }] });
    expect(now!.spots).toEqual(made({ ...hinged, shelves: [{ ...ROWED.shelves[0]!, z: 600.5 }, ROWED.shelves[1]!, { name: '선반 3', cell: 0, z: 344.5, how: 'row' }] }).spots);
  });
  it('경첩 받침의 구멍이나 다른 선반의 다보 구멍을 덮거나, 걸이봉에 걸리면 짓지 않는다', async () => {
    const was = made(SCREWED);
    const cover = await change(was, { lifts: [{ i: at(was, '선반 1'), by: 475 }, { i: at(was, '선반 2'), by: 475 }] });
    expect([cover.now, why(was, cover.report)]).toEqual([null, [['cover', '선반 1', '왼옆판', 3]]]);
    // 위 선반의 다보(403.5 ~ 408.5)를 388 ~ 406에 온 선반이 덮는다: 그 다보를 꽂을 수 없다
    const two = made({ rows: true, shelves: [{ name: '위 선반', cell: 0, z: 408.5, how: 'row' }, { name: '밑 선반', cell: 0, z: 250, how: 'screw' }] });
    const shut = await change(two, { lifts: [{ i: at(two, '밑 선반'), by: 138 }] });
    expect([shut.now, why(two, shut.report).filter((x) => (x as unknown[])[0] === 'cover')]).toEqual([null, [['cover', '밑 선반', null, 2.5]]]);
    const rod = made({ shelves: [{ name: '선반', cell: 0, z: 400, how: 'screw' }], rod: 600 });
    const hit = await change(rod, { lifts: [{ i: at(rod, '선반'), by: 190 }] });
    expect([hit.now, why(rod, hit.report)]).toEqual([null, [['bite', '선반', '걸이봉', 8]]]);
  });
});

describe('638차: 홈에 끼운 선반', () => {
  const SLOT: Closet = { post: 441, shelves: [{ name: '선반 1', cell: 0, z: 300, how: 'open' }, { name: '선반 2', cell: 1, z: 500, how: 'open' }] };
  const [a, b] = SLOT.shelves as [Closet['shelves'][0], Closet['shelves'][0]];
  it('앞뒤로 트인 홈도 선반과 함께 가고, 다른 홈을 넘어가거나 빼거나 더해도 처음부터 그렇게 그린 판과 같다', async () => {
    const was = made(SLOT);
    // 칸막이의 맞은편 면에 선반 2의 홈이 있다: 그 높이를 넘어간다
    const over = await change(was, { lifts: [{ i: at(was, '선반 1'), by: 400 }] });
    expect(over.now!.spots).toEqual(made({ ...SLOT, shelves: [{ ...a, z: 700 }, b] }).spots);
    const gone = await change(was, { drops: [at(was, '선반 1')] });
    expect(gone.now!.spots).toEqual(made({ ...SLOT, shelves: [b] }).spots);
    // 본보기는 왼쪽 칸(422)의 것이고 오른쪽 칸(423)에 더한다: 길이는 그 칸에 맞춘다
    const more = await change(was, { adds: [{ like: at(was, '선반 1'), left: at(was, '칸막이'), right: at(was, '오른옆판'), z: 760, name: '선반 3' }] });
    expect([more.now!.spots, more.report.fresh.map((i) => was.names[i])]).toEqual([made({ ...SLOT, shelves: [a, b, { name: '선반 3', cell: 1, z: 760, how: 'open' }] }).spots, ['선반 1']]);
  });
  it('함께 뺀 선반의 나사 구멍을 지나가는 홈도 낸다: 빼기가 먼저다', async () => {
    const was = made({ post: 441, shelves: [{ name: '선반 1', cell: 0, z: 400, how: 'screw' }, { name: '선반 2', cell: 1, z: 430, how: 'open' }] });
    const { now } = await change(was, { drops: [at(was, '선반 1')], lifts: [{ i: at(was, '선반 2'), by: -35 }] });
    expect(now!.spots).toEqual(made({ post: 441, shelves: [{ name: '선반 2', cell: 1, z: 395, how: 'open' }] }).spots);
  });
});

describe('638차: 칸막이를 옮긴다', () => {
  const ONE: Closet = { post: 441, rows: true, shelves: [{ name: '선반 1', cell: 0, z: 408.5, how: 'row' }, { name: '선반 2', cell: 1, z: 250, how: 'screw' }] };
  it('밑판과 윗판의 다보 구멍, 양쪽 선반의 길이, 칸막이 쪽의 다보와 나사 구멍이 함께 간다. 더한 선반은 좁아진 칸에 맞고 다보 넷도 는다', async () => {
    const was = made(ONE);
    const { now, report } = await change(was, { slides: [{ i: at(was, '칸막이'), by: -60 }], adds: [{ like: at(was, '선반 1'), left: at(was, '왼옆판'), right: at(was, '칸막이'), z: 600.5, name: '선반 3' }] });
    expect(now!.spots).toEqual(made({ ...ONE, post: 381, shelves: [...ONE.shelves, { name: '선반 3', cell: 0, z: 600.5, how: 'row' }] }).spots);
    expect([report.longer.map((x) => [was.names[x.i], x.was, x.now]).sort(), now!.names.filter((n) => n === '다보').length]).toEqual([[['선반 1', 423, 363], ['선반 2', 423, 483]].map(([n, p, q]) => [n, expect.closeTo(p as number, 2), expect.closeTo(q as number, 2)]), 8]);
  });
  it('문을 단 칸막이와 곁에 서랍이 있는 칸막이는 옮기지 않고, 걸이봉이 모자라게 되면 그만큼을 말한다', async () => {
    const was = made({ ...ONE, rows: false, shelves: [], drawer: true });
    const drawers = [was.names.flatMap((n, i) => (n.startsWith('서랍') ? [i] : []))];
    const held = await change(was, { drawers, slides: [{ i: at(was, '칸막이'), by: 30 }] });
    expect([held.now, held.report.halts.map((h) => h.why), held.report.cells.map((c) => c.drawers)]).toEqual([null, ['drawer'], [1, 0]]);
    const rod = made({ post: 441, shelves: [], rod: 700 });
    const long = await change(rod, { slides: [{ i: at(rod, '칸막이'), by: 30 }] });
    expect([long.report.short.map((x) => [rod.names[x.own[0]!], +x.by.toFixed(2)]), !!long.now]).toEqual([[['걸이봉', 30]], true]);
  });
});

describe('638차: 얼마나 옮길지', () => {
  const mark = (i: number): string => `m${i}`;
  const shelf = (i: number, z: number, rows?: number[]): InsideReport['shelves'][0] => ({ i, cell: 0, z, thick: 20, long: 400, gaps: [0, 0], joint: rows ? 'row' : 'none', ...(rows ? { rows, perch: 2.5 } : {}) });
  const read = (shelves: InsideReport['shelves']): InsideReport => ({ shelves, posts: [], cells: [{ left: 0, right: 1, floor: 2, ceil: 3, at: [18, 418, 20, 680], shelves: shelves.map((s) => s.i), rows: [150, 182, 214, 246, 278], drawers: 0 }] }) as unknown as InsideReport;
  const plan = (r: InsideReport, k: Partial<KeptInside>): InsidePlan => planInside(r, { ...freshInside(), ...k }, mark);
  it('고르게 나누면 열린 높이가 같고, 줄 구멍에 얹은 것은 가까운 구멍에 맞춘다', () => {
    // 660에서 두께 20 둘을 빼고 셋으로: 206 2/3
    const free = plan(read([shelf(7, 100), shelf(8, 500)]), {});
    expect([free.cells[0]!.opens, evenly(free.cells[0]!).map((x) => x.to)]).toEqual([[80, 380, 160], [206.667, 433.333]]);
    const on = plan(read([shelf(7, 152.5, [152.5, 184.5, 216.5, 248.5])]), {});
    // 가운데는 320 + 20이지만 줄은 248.5에서 끝난다
    expect(evenly(on.cells[0]!).map((x) => x.to)).toEqual([228.5]);
  });
  it('벗어난 높이는 아래위의 가까운 자리를, 겹친 선반과 넣은 값보다 낮은 칸은 저마다 말한다. 새 선반은 가장 넓은 데의 가운데에 둔다', () => {
    const r = read([shelf(7, 152.5, [152.5, 184.5, 216.5]), shelf(8, 500)]);
    const off = plan(r, { shelves: { m7: 150 } });
    expect([off.astray, off.cells[0]!.slots[0]!.astray]).toEqual([true, { by: -14.5, near: [132.5, 164.5] }]);
    expect(plan(r, { shelves: { m8: 140 } }).tight).toEqual([0]);
    expect(plan(r, { least: 170 }).low.map((x) => +x.open.toFixed(1))).toEqual([132.5, 160]);
    const c = plan(r, {}).cells[0]!;
    expect([roomFor(c, r.shelves[1]!), roomFor(c, r.shelves[0]!)]).toEqual([306.25, 196.5]);
    const many = plan(r, { off: ['m8'], adds: [{ cell: 'm0|m1|m2', like: 'm8', z: 400 }] });
    expect([many.drops, many.adds, many.lifts]).toEqual([[8], [{ like: 8, left: 0, right: 1, z: 420 }], []]);
  });
  it('넣은 것을 그대로 기억하고, 깨진 것은 버린다', () => {
    const k: KeptInside = { unit: 2, shelves: { a: 300.5 }, off: ['b'], posts: { c: -40 }, adds: [{ cell: 'x|y|z', like: 'a', z: 120 }], least: 250, stacks: { 'x|y|q': { tall: { p: 180.5 }, off: ['q'], adds: [{ like: 'p', on: '', tall: null }, { like: 'p', on: 'p', tall: 120, box: 90 }], gap: 3, even: true, snap: true, box: { p: 100.5 }, top: true } } };
    expect([readInside(JSON.parse(JSON.stringify(packInside(k)))), readInside(null), readInside({ s: { a: '3' }, a: [['x', 'y', -1]], l: -2, o: [3] })]).toEqual([k, null, null]);
  });
});
