/**
 * 640차: 서랍 통의 높이(src/convert/boxtall.ts), 문이 달린 칸을 서랍으로(src/convert/swap.ts · stack.ts), 선반의 끝이 덮은 경첩의 받침(src/convert/covered.ts), 8각으로 그린 구멍(src/convert/outline.ts linesOf). 화면은 tests/app/insideview640.test.ts
 * 답은 바꾼 수를 넣어 표에서 처음부터 다시 지은 장이다(tests/chestents.ts): 부품마다 꼭짓점까지 같아야 한다. 무작위의 장은 저장소에 넣지 않은 자가 본다
 */
import { describe, expect, it } from 'vitest';
import { apartsOf, pieceOf } from '../src/app/apartmesh';
import { gapOf, lowestOf, planStacks, type Sample, stacksAsk } from '../src/app/insidejob';
import { freshInside, freshStack } from '../src/app/insidestore';
import type { InsideAsk, InsideReport, PlateList } from '../src/app/protocol';
import { readTree } from '../src/app/tree';
import { fittedPlates, sceneToPlates, sizedPlates } from '../src/convert/platesjob';
import { type Chest, type Chest1, chestScene, stacked } from './chestents';
import { type Scene, scopeOf } from './finishents';

interface Read { scene: Scene; list: PlateList; names: string[]; spots: string[]; at: [x: number, z: number][] }
function readOf(scene: Scene, list: PlateList): Read {
  const t = readTree(scene)!;
  const l = apartsOf({ scene, tree: t }, list);
  const names = l.map((a) => t.names[a.node] || t.definitionNames[t.definition[a.node]!]!);
  const at: Read['at'] = [];
  const spots = l.map((a, k) => {
    const { tris } = pieceOf({ scene }, a, [0, 0, 0]);
    const s = new Set<string>();
    let [x, z] = [0, 0];
    for (let i = 0; i < tris.length; i += 3) { s.add([tris[i]!, tris[i + 1]!, tris[i + 2]!].map((v) => (Math.round(v * 20) / 20 + 0).toFixed(2)).join()); x += (3 * tris[i]!) / tris.length; z += (3 * tris[i + 2]!) / tris.length; }
    at.push([x, z]);
    return `${names[k]}: ${[...s].sort().join(' ')}`;
  }).sort();
  return { scene, list, names, spots, at };
}
/** 같은 표의 장은 한 번만 짓고 읽는다 */
const drawn = new Map<string, Read>();
const made = (c: Chest): Read => { const key = JSON.stringify(c); let r = drawn.get(key); if (!r) { const scene = chestScene(c); drawn.set(key, (r = readOf(scene, sceneToPlates(scene, 'a.skp', scopeOf(scene)).plates as PlateList))); } return r; };
const IRON = /^(레일|손잡이)$/;
type Slot = NonNullable<InsideAsk['stacks']>[number]['drawers'][number];
const slot = (n: number | null, d: Chest1, more: Partial<Slot> = {}): Slot => ({ n, like: [-1, n ?? 0], z: d.z, tall: d.tall, ...more });
/** doors: 문의 이름들. stacks: 바꿀 줄 */
async function change(c: Chest, stacks: NonNullable<InsideAsk['stacks']>, more: Partial<InsideAsk> = {}): Promise<{ r: Read; report: InsideReport; now: Read | null }> {
  const r = made(c);
  const split = c.right ? c.right.at + 9 : Infinity;
  const pick = (d: Chest1, right: boolean, f: (n: string) => boolean): number[] => r.names.flatMap((n, i) => (f(n) && r.at[i]![1] > d.z && r.at[i]![1] < d.z + d.tall && r.at[i]![0] > split === right ? [i] : []));
  const trays = [...c.drawers.map((d) => [d, false] as const), ...(c.right?.drawers ?? []).map((d) => [d, true] as const)].map(([d, right]) => ({ front: pick(d, right, (n) => n.startsWith('앞판')), box: pick(d, right, (n) => /^(통|앞널|뒤널)/.test(n)), rails: pick(d, right, (n) => n === '레일').map((i) => [i]), grips: pick(d, right, (n) => n === '손잡이').map((i) => [i]) }));
  const ask: InsideAsk = { own: r.names.flatMap((n, i) => (IRON.test(n) ? [] : [i])), irons: r.names.flatMap((n, i) => (IRON.test(n) ? [[i]] : [])), right: [1, 0], front: [0, -1], leaves: (c.doors ?? []).map((d) => { const i = r.names.indexOf(d.name); return { own: [i], front: [i], irons: [], side: d.left ? 'left' as const : 'right' as const }; }), trays, drawers: trays.map((t) => [...t.front, ...t.box, ...t.rails.flat(), ...t.grips.flat()]), lifts: [], slides: [], drops: [], adds: [], stacks, ...more };
  const scope = scopeOf(r.scene);
  const out = await fittedPlates(r.scene, 'a.skp', { ...scope, plates: { ...scope.plates, fit: { inside: ask } } });
  return { r, report: out.insided!, now: out.made ? readOf({ ...r.scene, ...out.made, meta: { ...r.scene.meta, ...out.made.meta } } as Scene, out.plates as PlateList) : null };
}
const why = (r: Read, { halts, stops }: InsideReport): unknown[] => [...stops.map((s) => [s.why, s.i === undefined ? null : r.names[s.i]]), ...halts.map((h) => [h.why, r.names[h.i], h.j === undefined ? null : r.names[h.j], +h.by.toFixed(2)])];

/** 통의 위 끝은 앞판의 밑에서 164(맨 아래)와 152. 손잡이는 앞판의 가운데(135 · 110 · 110)라 앞널에도 구멍이 있다 */
const THREE = stacked([270, 220, 220], 140, { grip: true });
describe('640차: 서랍 통의 높이', () => {
  it('낮추고 높이면 네 널의 위 끝만 옮겨 간다: 밑판과 레일의 구멍은 그대로이고, 앞널보다 위로 온 손잡이의 구멍은 메운다', async () => {
    // a 140 → 100: 손잡이 135가 위 끝 124보다 위. b 140 → 170, c는 그대로. 앞판은 220 · 270 · 220으로도 나눈다
    const next = stacked([220, 270, 220], [100, 170, 140], { grip: true });
    const { r, report, now } = await change({ drawers: THREE, rails: 'box' }, [{ at: 0, drawers: [slot(0, next[0]!, { box: 100 }), slot(1, next[1]!, { box: 170 }), slot(2, next[2]!)] }]);
    expect([why(r, report), now?.spots]).toEqual([[], made({ drawers: next, rails: 'box' }).spots]);
    expect([report.talls.map((t) => [r.names[t.i], t.was, t.now]), report.worse]).toEqual([expect.arrayContaining([['앞판 a', 140, expect.closeTo(100, 3)], ['앞판 b', 140, expect.closeTo(170, 3)]]), []]);
  });
  it('레일이 통보다 높아지거나 위쪽 구멍이 위 끝 밖으로 나가면 몇 mm인지 말하고 짓지 않는다', async () => {
    // 레일의 위 끝은 통의 밑에서 50, 통의 밑판은 6: 45로 낮추면 5 모자란다. 45에서 앞널의 구멍(15)은 남는다
    const low = await change({ drawers: THREE, rails: 'box' }, [{ at: 0, drawers: [slot(0, THREE[0]!, { box: 45 }), slot(1, THREE[1]!), slot(2, THREE[2]!)] }]);
    expect([low.now, why(low.r, low.report)]).toEqual([null, [['low', '레일', null, 5], ['low', '레일', null, 5]].slice(0, why(low.r, low.report).length)]);
    // 손잡이 구멍(가운데 119, 반지름 2.5)이 위 끝 120에 걸친다: 1 mm가 남아야 한다
    const grip = await change({ drawers: THREE }, [{ at: 0, drawers: [slot(0, THREE[0]!, { box: 112 }), slot(1, THREE[1]!), slot(2, THREE[2]!)] }]);
    expect([grip.now, why(grip.r, grip.report)]).toEqual([null, [['out', '앞널 a', null, 2.5]]]);
  });
  it('더한 서랍도 본보기와 다른 높이로 짓는다', async () => {
    const four = stacked([177, 177, 177, 176], [110, 140, 140, 100], { grip: true });
    const { r, report, now } = await change({ drawers: THREE }, [{ at: 0, drawers: [slot(0, four[0]!, { box: 110 }), slot(1, four[1]!), slot(2, four[2]!), slot(null, four[3]!, { like: [-1, 1], box: 100 })] }]);
    expect([why(r, report), now?.spots]).toEqual([[], made({ drawers: [four[0]!, four[1]!, four[2]!, { ...four[3]!, name: 'b' }] }).spots]);
  });
});

/** 서랍 둘 위에 문 하나: 앞판 [2, 181] · [184, 360], 문 [363, 718]. 문 뒤의 선반 [500, 518] */
const LOW = stacked([179, 176], [120, 130], { grip: true });
const BOTH: Chest = { drawers: LOW, doors: [{ name: '문', x: [2, 598], z: [363, 718], left: true, cups: [443, 638] }], shelves: [{ name: '선반', z: 500 }] };
const swap = (list: readonly Chest1[], like: readonly number[]): NonNullable<InsideAsk['stacks']> => [{ at: -1, door: 0, drawers: list.map((d, k) => slot(null, d, { like: [-1, like[k]!] })) }];
describe('640차: 문이 달린 칸을 서랍으로', () => {
  it('문과 경첩의 구멍, 걸리는 선반과 그 다보 구멍을 걷어 내고 그 자리에 밑의 서랍과 같은 것을 둘 쌓은 장이 처음부터 그렇게 그린 장과 꼭짓점까지 같다', async () => {
    const up: Chest1[] = [{ ...LOW[1]!, z: 363, tall: 176 }, { ...LOW[1]!, z: 542, tall: 176 }];
    const { r, report, now } = await change(BOTH, swap(up, [1, 1]));
    expect([report.doors.map((d) => [d.i.map((i) => r.names[i]), d.at.map((v) => +v.toFixed(2)), d.plates, d.shared, d.odd, d.held]), why(r, report)]).toEqual([[[['문'], [2, 598, 363, 718], 4, 0, 0, undefined]], []]);
    expect(now?.spots).toEqual(made({ drawers: [...LOW, ...up] }).spots);
    expect([report.went.map((i) => r.names[i]).sort(), report.fresh.length, report.worse]).toEqual([['문', '선반'], 14, []]);
    // 이미 깎은 판이면 메울 자리: 왼옆판의 받침 넷(앞에서 37, 컵의 위아래 16)과 두 옆판의 다보 구멍
    expect(report.plugs.map((p) => [r.names[p.i], ...p.at.map((v) => +v.toFixed(1)), +p.d.toFixed(1), +p.deep.toFixed(1), p.through].join(' ')).sort()).toEqual([...[427, 459, 622, 654].map((z) => `왼옆판 37 ${z} 5 10 false`), ...['왼옆판', '오른옆판'].flatMap((n) => [70, 370].map((y) => `${n} ${y} 497.5 5 8 false`))].sort());
  });
  it('칸막이를 뚫고 맞은편 문과 함께 쓰는 받침의 구멍은 메우지 않는다', async () => {
    // 오른쪽 칸: 밑에 문 [2, 301], 위에 서랍 하나. 왼쪽 칸의 문도 칸막이에 달아, 컵 90의 받침 둘은 두 문이 함께 쓰고 240과 630은 저마다의 것이다
    const top: Chest1 = { name: 'q', z: 304, tall: 414, box: 140, under: 24 };
    const pair: Chest = { w: 780, drawers: [], right: { at: 380, drawers: [top] }, doors: [{ name: '왼문', x: [2, 387.5], z: [2, 718], left: false, cups: [90, 630], thru: true }, { name: '오른문', x: [390.5, 778], z: [2, 301], left: true, cups: [90, 240], thru: true }], shelves: [{ name: '선반', z: 200, right: true }] };
    const one: Chest1 = { ...top, z: 2, tall: 299 };
    const { r, report, now } = await change(pair, [{ at: -1, door: 1, drawers: [slot(null, one, { like: [-1, 0] })] }]);
    expect(report.doors.map((d) => [d.i.map((i) => r.names[i]), d.plates, d.shared])).toEqual([[['왼문'], 2, 2], [['오른문'], 2, 2]]);
    // 새 통 [26, 166]은 선반 [200, 218]을 지나가지 않는다: 그대로 둔다
    expect([why(r, report), now?.spots]).toEqual([[], made({ ...pair, right: { at: 380, drawers: [top, one] }, doors: [pair.doors![0]!] }).spots]);
  });
  it('양쪽 면에서 판 구멍의 바닥이 칸막이의 속에서 맞닿으면 짓지 않는다', async () => {
    // 본보기의 레일 구멍은 깊이 9라, 18 mm 칸막이의 오른쪽 면의 같은 자리에 내면 살이 남지 않는다
    const c: Chest = { w: 780, drawers: THREE, right: { at: 380, drawers: [] }, doors: [{ name: '문', x: [390.5, 778], z: [2, 718], left: true, cups: [90, 630] }] };
    const { r, report, now } = await change(c, swap(stacked([236.5, 236.5, 237], 140, { grip: true }), [0, 1, 2]));
    expect([now, why(r, report)]).toEqual([null, [['web', '칸막이', null, 0]]]);
  });
  it('문 뒤에 칸막이가 있거나 칸이 얕으면 무엇에 걸리는지 말하고 바꾸지 않는다', async () => {
    const across: Chest = { w: 780, drawers: [], right: { at: 380, drawers: [] }, doors: [{ name: '문', x: [2, 778], z: [2, 718], left: true, cups: [90, 630] }] };
    const { r, report } = await change(across, []);
    expect(report.doors.map((d) => d.held && [d.held.why, r.names[d.held.j!]])).toEqual([['post', '칸막이']]);
    // 칸막이 없이 나란한 두 문의 높이가 다르면 하나만 떼지 않는다: 통은 칸의 폭인데 앞판이 반쪽이 된다
    const half: Chest = { drawers: [], doors: [{ name: '왼문', x: [2, 298.5], z: [2, 718], left: true, cups: [90, 630] }, { name: '오른문', x: [301.5, 598], z: [2, 600], left: false, cups: [90, 500] }] };
    const part = await change(half, []);
    expect(part.report.doors.map((d) => [d.i.map((i) => part.r.names[i]), d.held && [d.held.why, d.held.by]])).toEqual([[['왼문'], ['part', expect.closeTo(283.5, 5)]], [['오른문'], ['part', expect.closeTo(283.5, 5)]]]);
    // 통의 뒤는 400, 문의 뒤에만 세운 판의 앞면은 385
    const shallow = await change({ ...BOTH, more: [['등판', [18, 385, 400], [582, 400, 702]]], shelves: [] }, swap([{ ...LOW[1]!, z: 363, tall: 355 }], [1]));
    expect([shallow.now, why(shallow.r, shallow.report)]).toEqual([null, [['back', '앞판 b', '등판', 15]]]);
  });
});

describe('640차: 경첩의 받침이 문 뒤의 선반과 높이가 겹칠 때', () => {
  /** 서랍 하나 위의 문 [188, 718]. 가운데 경첩 458의 받침의 구멍은 왼옆판의 442와 474 */
  const low: Chest1 = { name: 'a', z: 2, tall: 183, box: 80, under: 24 };
  const hung = (shelf: number, more: Partial<Chest> = {}, up = 0): Chest => ({ drawers: [low], doors: [{ name: '문', x: [2, 598], z: [188 + up, 718 + up], left: true, cups: [284, 458, 625].map((v) => v + up) }], shelves: [{ name: '선반', z: shelf }], ...more });
  const lie = (r: Read, l: InsideReport['plugs']): string[] => l.map((p) => [r.names[p.i], ...p.at.map((v) => +v.toFixed(1))].join(' ')).sort();
  it('문을 서랍으로 바꾸면 선반의 마구리에 걸친 구멍까지 여섯을 모두 메운다. 선반의 다보 구멍은 선반의 것이다', async () => {
    const two = [188, 454.5].map((z): Chest1 => ({ ...low, z, tall: 263.5 }));
    const { r, report, now } = await change(hung(453), [{ at: -1, door: 0, drawers: two.map((d) => slot(null, d, { like: [-1, 0] })) }]);
    expect([report.doors.map((d) => [d.plates, d.shared, d.odd]), why(r, report), report.left]).toEqual([[[6, 0, 0]], [], []]);
    expect(lie(r, report.plugs)).toEqual([268, 300, 442, 474, 609, 641].map((z) => `왼옆판 37 ${z}`));
    expect(now?.spots).toEqual(made({ drawers: [low, ...two], shelves: [{ name: '선반', z: 453 }] }).spots);
  });
  it('선반을 빼거나 올리거나, 문을 옮기거나, 높이를 바꿔도 받침의 두 구멍은 경첩과 함께 있다', async () => {
    // 선반 [465, 483]: 구멍 474의 가운데가 선반의 두께 안에 든다
    const r = made(hung(465));
    const [shelf, door] = ['선반', '문'].map((n) => r.names.indexOf(n)) as [number, number];
    const [off, lift] = [await change(hung(465), [], { stacks: [], drops: [shelf] }), await change(hung(465), [], { stacks: [], lifts: [{ i: shelf, by: 60 }] })];
    expect([off.now?.spots, lift.now?.spots]).toEqual([made(hung(0, { shelves: [] })).spots, made(hung(525)).spots]);
    // 35 내리면 걸쳐 있던 474에서 벗어나 442를 덮는다: 처음에 덮은 것과 다른 구멍이라 걸린 것이다
    const other = await change(hung(465), [], { stacks: [], lifts: [{ i: shelf, by: -35 }] });
    expect([other.now, why(r, other.report)]).toEqual([null, [['cover', '선반', '왼옆판', 5]]]);
    const scope = scopeOf(r.scene);
    const frame = { own: r.names.map((_, i) => i), irons: [], right: [1, 0] as [number, number], front: [0, -1] as [number, number] };
    const moved = await fittedPlates(r.scene, 'a.skp', { ...scope, plates: { ...scope.plates, fit: { faces: { ...frame, faces: [{ i: door, by: [0, 0, 2, 2], hinges: [284, 458, 625].map((z) => ({ at: [24, 0, z] as [number, number, number], r: 17.5, up: 2, irons: [] })), grips: [] }] } } } });
    expect(readOf({ ...r.scene, ...moved.made!, meta: { ...r.scene.meta, ...moved.made!.meta } } as Scene, moved.plates as PlateList).spots).toEqual(made(hung(465, {}, 2)).spots);
    // 720 → 800: 문의 위쪽에 가까운 경첩 둘은 80 올라간다. 구멍마다 앞뒤로 가장 먼 점(37 + 2.5)의 높이가 그 가운데다
    const even = { how: 'even' } as const;
    const tall = await sizedPlates(r.scene, 'a.skp', { ...scope, plates: { ...scope.plates, size: { ...frame, to: [null, null, 800], split: [even, even, even], parts: {}, groups: {}, kits: [] } } });
    const wall = readOf({ ...r.scene, ...tall.sized!.scene!, meta: { ...r.scene.meta, ...tall.sized!.scene!.meta } } as Scene, tall.plates as PlateList).spots.find((x) => x.startsWith('왼옆판'))!;
    expect([...wall.matchAll(/18\.00,39\.50,([\d.]+)/g)].map((m) => +m[1]!).sort((a, b) => a - b)).toEqual([268, 300, 522, 554, 689, 721]);
  });
  it('양문의 받침과 선반의 다보 구멍이 꼭 같은 높이면 가릴 수 없다: 두고, 어디인지 모두 말한다', async () => {
    // 선반 476.5: 다보 구멍이 두 옆판의 474에 있다
    const pair = hung(476.5, { doors: [{ name: '왼문', x: [2, 298.5], z: [188, 718], left: true, cups: [284, 458, 625] }, { name: '오른문', x: [301.5, 598], z: [188, 718], left: false, cups: [284, 458, 625] }] });
    const { r, report } = await change(pair, [{ at: -1, door: 0, drawers: [slot(null, { ...low, z: 188, tall: 530 }, { like: [-1, 0] })] }]);
    expect([report.doors.map((d) => [d.plates, d.odd]), why(r, report), lie(r, report.left)]).toEqual([[[8, 4]], [], ['오른옆판', '왼옆판'].flatMap((n) => [442, 474].map((z) => `${n} 37 ${z}`))]);
  });
});

describe('640차: 8각으로 그린 구멍', () => {
  it('가로대의 마구리 구멍을 8각으로 그린 장도 지어지고, 지은 장의 구멍은 각진 홈이 아니라 지름으로 읽힌다', async () => {
    const c: Chest = { drawers: THREE, beams: true, facets: 8 };
    const next = stacked([300, 205, 205], 140, { grip: true });
    const { r, report, now } = await change(c, [{ at: 0, drawers: next.map((d, k) => slot(k, d)) }]);
    expect(why(r, report)).toEqual([]);
    const holes = (x: Read): unknown[] => x.list.rows.filter((q) => q.names.includes('왼옆판')).flatMap((q) => q.mills!.map((m) => ('d' in m ? m.d : m)));
    expect([holes(now!), now!.spots]).toEqual([holes(made({ ...c, drawers: next })), made({ ...c, drawers: next }).spots]);
    expect(holes(now!).every((d) => typeof d === 'number')).toBe(true);
  });
});

describe('640차: 나누는 셈', () => {
  const mark = (i: number): string => `m${i}`;
  /** 가구 1의 서랍 셋(밑 2부터 270 · 220 · 220, 틈 3)과 멀리 있는 것 하나 */
  const pool: Sample[] = [[2, 272, 24], [275, 495, 12], [498, 718, 12]].map(([lo, hi, under], n) => ({ mark: `m${n}`, unit: 1, n, i: n, nose: false, tall: hi! - lo!, box: [under!, under! + 140], size: [500, 140], rails: 2, grips: 1, at: [2, 598, lo!, hi!] }));
  const report = { stacks: [], drawers: [], shelves: [], cells: [], posts: [], doors: [{ i: [9], left: 7, right: 8, at: [2, 598, 2, 718], gap: null, plates: 4, shared: 0, rowed: 0, odd: 0, bare: false, irons: 0 }] } as unknown as InsideReport;
  it('문의 자리를 단수로 고르게 나누고 틈은 본보기가 쌓여 있던 것이다. 통의 높이를 넣으면 모자란 높이가 그만큼 준다', () => {
    expect([gapOf(pool[1]!, pool), lowestOf(pool[2]!, pool).mark, gapOf({ ...pool[0]!, unit: 5 }, pool)]).toEqual([3, 'm0', null]);
    const key = 'door|m7|m8|m9';
    const kept = { ...freshInside(), stacks: { [key]: { ...freshStack(), adds: [{ like: 'm0', on: '', tall: null }, { like: 'm1', on: '', tall: 120, box: 130 }, { like: 'm1', on: '', tall: null }] } } };
    const [p] = planStacks(report, kept, mark, pool, 0);
    // (716 − 6 − 120) ÷ 2 = 295. 가운데의 통은 12 + 130이라 120 + 3을 19 넘는다
    expect([p!.door, p!.gap, p!.slots.map((s) => [s.z, s.tall, s.lack === null ? null : +s.lack.toFixed(3)])]).toEqual([0, 3, [[2, 295, -134], [300, 120, 19], [423, 295, null]]]);
    expect(stacksAsk([p!], 0)).toEqual({ guests: [1], stacks: [{ at: -1, door: 0, drawers: [{ n: null, like: [0, 0], z: 2, tall: 295 }, { n: null, like: [0, 1], z: 300, tall: 120, box: 130 }, { n: null, like: [0, 1], z: 423, tall: 295 }] }] });
    // 넣은 것이 없으면 문의 자리는 줄이 아니다
    expect(planStacks(report, freshInside(), mark, pool, 0)).toEqual([]);
  });
});
