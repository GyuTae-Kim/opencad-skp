/**
 * 639차: 쌓인 서랍의 단수와 앞판의 높이 바꾸기 — 바꾼 장면(src/convert/stack.ts · inside.ts)과 높이를 나누는 셈(src/app/insidejob.ts planStacks). 화면은 tests/app/insideview639.test.ts
 * 답은 바꾼 수를 넣어 표에서 처음부터 다시 지은 장이다: 부품마다 꼭짓점까지 같아야 한다. 밑 레일 · 안쪽 서랍 · 두 칸 · 다른 장의 본보기 · 거울 · 인치까지 섞은 무작위의 장은 저장소에 넣지 않은 자가 본다
 */
import { describe, expect, it } from 'vitest';
import { apartsOf, pieceOf } from '../src/app/apartmesh';
import { evenRow, planStacks, type Sample, stacksAsk } from '../src/app/insidejob';
import { freshInside, freshStack, type KeptStack } from '../src/app/insidestore';
import type { InsideAsk, InsideReport, PlateList } from '../src/app/protocol';
import { readTree } from '../src/app/tree';
import { fittedPlates, sceneToPlates } from '../src/convert/platesjob';
import { type Chest, type Chest1, chestScene, stacked } from './chestents';
import { type Scene, scopeOf } from './finishents';

interface Read { scene: Scene; list: PlateList; names: string[]; spots: string[] }
/** 부품마다 이름과 꼭짓점(0.05 mm까지). only: 그 x보다 왼쪽의 것만 */
function readOf(scene: Scene, list: PlateList, only = Infinity): Read {
  const t = readTree(scene)!;
  const l = apartsOf({ scene, tree: t }, list);
  const names = l.map((a) => t.names[a.node] || t.definitionNames[t.definition[a.node]!]!);
  const spots = l.flatMap((a, k) => { const { tris } = pieceOf({ scene }, a, [0, 0, 0]); if (tris[0]! > only) return []; const s = new Set<string>(); for (let i = 0; i < tris.length; i += 3) s.add([tris[i]!, tris[i + 1]!, tris[i + 2]!].map((v) => (Math.round(v * 20) / 20 + 0).toFixed(2)).join()); return [`${names[k]}: ${[...s].sort().join(' ')}`]; }).sort();
  return { scene, list, names, spots };
}
/** 같은 표의 장은 한 번만 짓고 읽는다 */
const drawn = new Map<string, Read>();
const made = (...list: Chest[]): Read => { const key = JSON.stringify(list); let r = drawn.get(key); if (!r) { const scene = chestScene(...list); drawn.set(key, (r = readOf(scene, sceneToPlates(scene, 'a.skp', scopeOf(scene)).plates as PlateList))); } return r; };
const IRON = /^(레일|손잡이)$/;
/** 그 장의 부품과 서랍. 레일과 손잡이는 앞판과 같은 차례로 적혔다 */
function askOf(r: Read, { drawers, right }: Chest, [x0, x1] = [-1e9, 1e9]): Pick<InsideAsk, 'own' | 'irons' | 'right' | 'front'> & { trays: NonNullable<InsideAsk['trays']> } {
  const t = readTree(r.scene)!;
  const box = apartsOf({ scene: r.scene, tree: t }, r.list).map((a) => { const { tris } = pieceOf({ scene: r.scene }, a, [0, 0, 0]); let [x, z] = [0, 0]; for (let i = 0; i < tris.length; i += 3) { x += (3 * tris[i]!) / tris.length; z += (3 * tris[i + 2]!) / tris.length; } return [x, z] as const; });
  const mine = r.names.flatMap((_, i) => (box[i]![0] > x0 && box[i]![0] < x1 ? [i] : []));
  const of = (d: Chest1, f: (n: string) => boolean): number[] => mine.filter((i) => f(r.names[i]!) && box[i]![1] > d.z && box[i]![1] < d.z + d.tall);
  const cell = (list: Chest1[], keep: (i: number) => boolean): NonNullable<InsideAsk['trays']> => list.map((d) => { const pick = (f: (n: string) => boolean): number[] => of(d, f).filter(keep); return { front: pick((n) => n.startsWith('앞판')), box: pick((n) => /^(통|앞널|뒤널)/.test(n)), rails: pick((n) => n === '레일').map((i) => [i]), grips: pick((n) => n === '손잡이').map((i) => [i]) }; });
  const split = right ? right.at + 9 : Infinity;
  return {
    own: mine.filter((i) => !IRON.test(r.names[i]!)), irons: mine.filter((i) => IRON.test(r.names[i]!)).map((i) => [i]), right: [1, 0], front: [0, -1],
    trays: [...cell(drawers, (i) => box[i]![0] < split), ...cell(right?.drawers ?? [], (i) => box[i]![0] > split)],
  };
}
type Slot = NonNullable<InsideAsk['stacks']>[number]['drawers'][number];
/** 새 서랍들(밑에서 위로): 처음의 몇째이거나, 더한 것이면 본보기 */
const slot = (n: number | null, d: Chest1, like: [number, number] = [-1, n!]): Slot => ({ n, like, z: d.z, tall: d.tall });
async function change(c: Chest, drawers: Slot[], more: { snap?: true; aside?: Chest } = {}): Promise<{ r: Read; report: InsideReport; now: Read | null }> {
  const r = made(c, ...(more.aside ? [more.aside] : []));
  const scope = scopeOf(r.scene);
  const mine = askOf(r, c, [-1e9, 800]);
  const ask: InsideAsk = { ...mine, leaves: mine.own.filter((i) => r.names[i] === '문').map((i) => ({ own: [i], irons: [], side: 'left' as const })), drawers: mine.trays.map((t) => [...t.front, ...t.box, ...t.rails.flat(), ...t.grips.flat()]), lifts: [], slides: [], drops: [], adds: [], stacks: drawers.length ? [{ at: 0, drawers, ...(more.snap ? { snap: true } : {}) }] : [], ...(more.aside ? { guests: [{ ...askOf(r, more.aside, [800, 1e9]), leaves: [] }] } : {}) };
  const out = await fittedPlates(r.scene, 'a.skp', { ...scope, plates: { ...scope.plates, fit: { inside: ask } } });
  return { r, report: out.insided!, now: out.made ? readOf({ ...r.scene, ...out.made, meta: { ...r.scene.meta, ...out.made.meta } } as Scene, out.plates as PlateList, 800) : null };
}
const why = (r: Read, { halts }: InsideReport): unknown[] => halts.map((h) => [h.why, r.names[h.i], h.j === undefined ? null : r.names[h.j], +h.by.toFixed(2)]);

/** 통의 위 끝은 앞판의 밑에서 164(맨 아래)와 152. 손잡이는 앞판의 가운데(135 · 110 · 110)라 앞널에도 구멍이 있다 */
const THREE = stacked([270, 220, 220], 140, { grip: true });
describe('639차: 서랍의 수와 앞판의 높이', () => {
  it('셋을 넷으로: 앞판 · 통 · 레일 · 두 옆판의 구멍 · 손잡이 · 가로대가 처음부터 넷으로 그린 장과 꼭짓점까지 같다', async () => {
    // 앞판은 몸통과 통에서 2 떨어져 있다: 그래도 앞판을 통에 박는 구멍은 통과 함께 간다
    const c: Chest = { drawers: THREE, rails: 'box', beams: true, loose: 2 };
    const four = stacked([177, 177, 177, 176], 140, { grip: true });
    // 더한 것은 가운데 서랍(b)이 본보기고, 맨 위에 둔다
    const { r, report, now } = await change(c, [slot(0, four[0]!), slot(1, four[1]!), slot(2, four[2]!), slot(null, four[3]!, [-1, 1])]);
    const want = made({ ...c, drawers: [four[0]!, four[1]!, four[2]!, { ...four[3]!, name: 'b' }] });
    expect([why(r, report), now!.spots]).toEqual([[], want.spots]);
    expect([report.stacks.map((s) => [s.drawers, s.gap, s.beams]), report.drawers.map((d) => [d.joint, d.holes, d.rails, d.grips]), report.fresh.map((i) => r.names[i]).sort(), report.worse]).toEqual([[[[0, 1, 2], expect.closeTo(3, 5), 1]], Array(3).fill(['bore', 4, 2, 1]), ['가로대', '뒤널 b', '레일', '레일', '손잡이', '앞널 b', '앞판 b', '통밑 b', '통옆 b', '통옆 b'], []]);
  });
  it('하나를 빼면 그 구멍은 메우고 가로대도 하나 준다. 높아진 앞판에서 손잡이가 앞널을 벗어나면 앞널의 구멍도 메운다', async () => {
    const c: Chest = { drawers: THREE, beams: true };
    // 손잡이는 앞판의 밑에서 178과 178.5, 통의 위 끝은 164와 152
    const two = stacked([356, 357], 140, { grip: true });
    const { r, report, now } = await change(c, [slot(0, two[0]!), slot(2, two[1]!)]);
    expect([why(r, report), now!.spots]).toEqual([[], made({ ...c, drawers: [two[0]!, { ...two[1]!, name: 'c' }] }).spots]);
    expect(report.went.map((i) => r.names[i]).sort()).toEqual(['가로대', '뒤널 b', '손잡이', '앞널 b', '앞판 b', '통밑 b', '통옆 b', '통옆 b']);
  });
  it('칸막이 너머의 서랍이 칸막이를 뚫고 단 레일의 구멍은 이쪽의 가로대가 덮어도 된다', async () => {
    // 너머의 레일 구멍: 62 · 335 · 558. 이쪽의 가로대 [264.5, 282.5]를 [326, 344]로
    const c: Chest = { w: 780, drawers: stacked([270, 220, 220], 120), beams: true, right: { at: 380, drawers: stacked([270, 220, 220], 110, { under: 30 }).map((d) => ({ ...d, name: `너머 ${d.name}` })) } };
    const next = stacked([331.5, 189.25, 189.25], 120);
    const { r, report, now } = await change(c, next.map((d, k) => slot(k, d)));
    expect([why(r, report), now?.spots]).toEqual([[], made({ ...c, drawers: next }).spots]);
  });
  it('가로대의 끝에 가려져 있던 너머의 레일 구멍은 가로대를 옮기거나 빼도 그 자리에 남는다', async () => {
    // 너머의 가운데 서랍의 구멍 273.5가 이쪽의 첫 가로대 [264.5, 282.5]의 끝에 가려 있다. 서랍을 둘로 줄여 그 가로대는 옮기고 하나는 뺀다
    const c: Chest = { w: 780, drawers: stacked([270, 220, 220], 120), beams: true, right: { at: 380, drawers: stacked([208.5, 250, 251.5], 110, { under: 30 }).map((d) => ({ ...d, name: `너머 ${d.name}` })) } };
    const two = stacked([356, 357], 120);
    const { r, report, now } = await change(c, [slot(0, two[0]!), slot(2, two[1]!)]);
    expect([why(r, report), now?.spots]).toEqual([[], made({ ...c, drawers: [two[0]!, { ...two[1]!, name: 'c' }] }).spots]);
  });
  it('32 mm 줄이 문의 경첩 받침과 같은 높이를 지나가도 받침의 구멍은 레일의 것이 아니다: 서랍만 줄에서 옮기고 받침은 그대로다', async () => {
    // 줄 64 · 96 · 128 …, 컵 112의 받침 96 · 128. 레일의 구멍은 통의 밑에서 30: 96과 288에서 한 칸씩 올린다
    const inner = (a: number, b: number): Chest1[] => [{ name: 'a', z: a, tall: 100, box: 100, under: 0 }, { name: 'b', z: b, tall: 100, box: 100, under: 0 }];
    const c: Chest = { rows: true, door: [112, 630], drawers: inner(66, 258) };
    const next = inner(98, 290);
    const { r, report, now } = await change(c, next.map((d, k) => slot(k, d)));
    expect([report.drawers.map((d) => [d.joint, d.step]), why(r, report), now?.spots]).toEqual([[['row', expect.closeTo(32, 3)], ['row', expect.closeTo(32, 3)]], [], made({ ...c, drawers: next }).spots]);
    // 줄은 544에서 끝난다. 통의 옆에 있던 288 · 320 · 352를 224 올리면 576이 없다: 레일을 그리지 않아 어느 것에 달았는지 모르므로 짓지 않는다
    const up = await change(c, inner(66, 258 + 224).map((d, k) => slot(k, d)));
    expect(why(up.r, up.report)).toEqual([['raster', '앞널 b', null, 32]]);
    // 따로 낸 레일의 구멍(96)이 받침의 구멍(96)과 꼭 같은 높이에 있어도 그렇다: 서랍마다 넷
    const bored = await change({ ...c, rows: false }, next.map((d, k) => slot(k, d)));
    expect([bored.report.drawers.map((d) => [d.joint, d.holes]), why(bored.r, bored.report), bored.now?.spots]).toEqual([[['bore', 4], ['bore', 4]], [], made({ ...c, rows: false, drawers: next }).spots]);
  });
  it('통의 높이는 본보기 그대로다: 들어가지 않으면 몇 mm인지, 손잡이 나사의 자리를 막으면 어느 널인지 말한다', async () => {
    const c: Chest = { drawers: THREE };
    // 가운데를 120으로: 통의 위 끝 152가 위 앞판의 밑 123을 29 넘는다
    const low = stacked([296, 120, 294], 140);
    const tray = await change(c, low.map((d, k) => slot(k, d)));
    expect([tray.now, why(tray.r, tray.report)]).toEqual([null, [['tray', '앞판 b', null, 29]]]);
    // 처음에는 손잡이(135)가 통의 위 끝(84)보다 위라 앞널에 구멍이 없다. 앞판을 150으로 낮추면 그 높이 75가 앞널 앞이다
    const shallow: Chest = { drawers: stacked([270, 220, 220], 60, { grip: true }) };
    const grip = await change(shallow, stacked([150, 280, 280], 60).map((d, k) => slot(k, d)));
    expect([grip.now, why(grip.r, grip.report)]).toEqual([null, [['grip', '앞널 a', null, 5]]]);
  });
  it('통과 옆판 사이의 덧댐목이나 통을 받친 것을 레일로 알아보지 못했으면, 서랍만 옮기지 않고 그것이 무엇인지 말한다', async () => {
    const held = async (more: NonNullable<Chest['more']>): Promise<unknown> => { const { r, report } = await change({ drawers: THREE, more }, []); return report.stacks.map((s) => s.held && [s.held.why, r.names[s.held.i], r.names[s.held.j!]]); };
    expect([await held([['덧댐목', [18, 20, 290], [30, 400, 330]]]), await held([['받침', [40, 20, 275], [60, 380, 287]]])]).toEqual([[['post', '앞판 b', '덧댐목']], [['post', '앞판 b', '받침']]]);
  });
});
describe('639차: 본보기와 줄 구멍', () => {
  it('더 좁은 장에 있는 낮은 통을 본보기로 쓰면 폭은 이 장에, 앞판은 이 줄에 맞고 양옆의 틈은 본보기의 것이다', async () => {
    const c: Chest = { drawers: THREE, rails: 'box' };
    const aside: Chest = { drawers: stacked([357, 356], 70, { grip: true }), rails: 'box', w: 460, at: [900, 0, 0] };
    const next = [...stacked([201, 201, 201], 140, { grip: true }), { name: 'b', z: 614, tall: 104, box: 70, under: 12, grip: true }];
    const { r, report, now } = await change(c, [slot(0, next[0]!), slot(1, next[1]!), slot(2, next[2]!), slot(null, next[3]!, [0, 1])], { aside });
    // 본보기의 손잡이는 통보다 위(178)라 앞널에 구멍이 없다: 104로 낮추면 52라 앞널이 막는다
    expect([now, why(r, report)]).toEqual([null, [['grip', '앞널 b', null, 5]]]);
    const plain: Chest = { ...aside, drawers: stacked([357, 356], 70) };
    const fit = await change(c, [slot(0, next[0]!), slot(1, next[1]!), slot(2, next[2]!), slot(null, next[3]!, [0, 1])], { aside: plain });
    expect([why(fit.r, fit.report), fit.now!.spots]).toEqual([[], made({ ...c, drawers: [next[0]!, next[1]!, next[2]!, { ...next[3]!, grip: false }] }).spots]);
  });
  it('줄 구멍에 단 레일은 간격의 배수로만 옮긴다. 벗어난 만큼을 말하고, 고르면 통만 가까운 구멍에 맞춘다. 줄 구멍은 그대로다', async () => {
    // 레일의 구멍(통의 밑 + 30)이 64 + 32k에: 앞판의 밑 2 · 226 · 482, 통은 밑에서 32 · 32 · 32
    const rowed = (tall: number[], under = [32, 32, 32]): Chest => ({ rows: true, drawers: stacked(tall, 110).map((d, k) => ({ ...d, under: under[k]! })) });
    const c = rowed([221, 253, 236]);
    const on = rowed([253, 221, 236]);
    const step = await change(c, on.drawers.map((d, k) => slot(k, d)));
    expect([why(step.r, step.report), step.now!.spots, step.report.drawers.map((d) => [d.joint, d.step])]).toEqual([[], made(on).spots, Array(3).fill(['row', expect.closeTo(32, 5)])]);
    const next = stacked([240, 234, 236], 110);
    const off = await change(c, next.map((d, k) => slot(k, d)));
    expect([off.now, why(off.r, off.report)]).toEqual([null, [['raster', '앞판 b', null, -13]]]);
    // 가운데의 통은 19 올라갈 자리에서 32로: 앞판에서 13 더 올라간다
    const snap = await change(c, next.map((d, k) => slot(k, d)), { snap: true });
    expect([why(snap.r, snap.report), snap.report.slips.map((x) => [snap.r.names[x.i], +x.by.toFixed(2)]), snap.now!.spots]).toEqual([[], [['앞판 b', 13]], made(rowed([240, 234, 236], [32, 45, 32])).spots]);
  });
});
describe('639차: 높이를 나누는 셈', () => {
  const mark = (i: number): string => `m${i}`;
  const pool: Sample[] = [0, 1, 2].map((n) => ({ mark: `m${n}`, unit: 0, n, i: n, nose: false, tall: 0, box: [12, 132], size: [500, 120], rails: 2, grips: 1, at: [2, 598, 0, 0] as [number, number, number, number] }));
  /** 앞판 셋(밑 2부터 270 · 220 · 220, 틈 3) */
  const report = (step?: number): InsideReport => ({ stacks: [{ left: 8, right: 9, drawers: [0, 1, 2], at: [2, 598, 2, 718], gap: 3, beams: 0, bars: [] }], doors: [], drawers: [[2, 270], [275, 220], [498, 220]].map(([z, tall], n) => ({ n, i: n, z: z!, tall: tall!, box: [z! + 12, z! + 132], size: [500, 400, 120], gaps: [13, 13], joint: step ? 'row' : 'bore', holes: 4, rails: 2, grips: 1, ...(step ? { step } : {}) })) }) as unknown as InsideReport;
  const plan = (k: Partial<KeptStack>, step?: number) => planStacks(report(step), { ...freshInside(), stacks: { 'm8|m9|m0': { ...freshStack(), ...k } } }, mark, pool, 0)[0]!;
  const tall = (p: ReturnType<typeof plan>): number[] => p.slots.filter((s) => !s.off).map((s) => +s.tall.toFixed(3));
  it('넣지 않은 앞판이 남은 높이를 고르게 갖고 합과 틈을 지킨다. 모두 넣으면 합이 맞아야 하고, 아무것도 넣지 않으면 처음 그대로다', () => {
    expect([plan({}).changed, tall(plan({}))]).toEqual([false, [270, 220, 220]]);
    const deep = plan({ tall: { m0: 330 } });
    expect([tall(deep), deep.slots.map((s) => s.z), deep.fail]).toEqual([[330, 190, 190], [2, 335, 528], null]);
    expect([plan({ tall: { m0: 330, m1: 190, m2: 200 } }).fail, plan({ tall: { m0: 660 } }).fail, plan({ off: ['m0', 'm1', 'm2'] }).fail]).toEqual([{ why: 'sum', by: -10 }, { why: 'low', by: 25 }, { why: 'none', by: 0 }]);
    // 더한 것은 m0의 위에. 통은 앞판의 밑에서 132까지라 125면 위 앞판의 밑(128)을 4 넘는다
    const more = plan({ adds: [{ like: 'm1', on: 'm0', tall: 125 }] });
    expect([more.slots.map((s) => [s.n, +s.tall.toFixed(1)]), more.slots[1]!.lack]).toEqual([[[0, 194], [null, 125], [1, 194], [2, 194]], expect.closeTo(4, 6)]);
    expect(stacksAsk([more], 0)).toEqual({ guests: [], stacks: [{ at: 0, drawers: more.slots.map((s) => ({ n: s.n, like: [-1, s.n ?? 1], z: s.z, tall: s.tall })) }] });
  });
  it('줄 구멍에 단 것은 간격의 배수로 나누고, 벗어난 만큼을 서랍마다 준다', () => {
    const p = plan({ off: ['m2'], even: true }, 32);
    expect([tall(p), p.slots.map((s) => s.astray === null ? null : +s.astray.toFixed(2))]).toEqual([[356.5, 356.5], [null, -9.5, null]]);
    // (716 + 3) ÷ 2 = 359.5에 가까운 배수는 352: 352 − 3과 나머지
    expect(evenRow(p, 32).map((x) => x.to)).toEqual([349, 364]);
  });
});
