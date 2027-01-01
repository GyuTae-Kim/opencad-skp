/**
 * 616차: 잰 벽에 맞추는 셈(src/app/fitjob.ts)과 판을 더하고 구멍을 뚫은 장면(src/convert/fit.ts), 마주 보는 선반 구멍 줄(src/convert/pegrows.ts). 화면은 tests/app/fitview616.test.ts
 * 답은 손으로 셈한 것이다. 참의 벽에서 지은 무작위 벽과 견주는 것은 저장소에 넣지 않았다
 */
import { describe, expect, it } from 'vitest';
import { added, type FitRules, type FitUnit, fitOf, freshSite, holeIn, type Site, slopeOf } from '../src/app/fitjob';
import { joinSites, packFit, readFit, readSites, sitesFile } from '../src/app/fitstore';
import { apartsOf } from '../src/app/apartmesh';
import { cornerNeed } from '../src/app/fitcorner';
import { type Leaf, Sight } from '../src/convert/clash';
import type { FitAsk, PlateList } from '../src/app/protocol';
import { readTree } from '../src/app/tree';
import { fittedPlates, sceneToPlates } from '../src/convert/platesjob';
import { pegRows, type Upright } from '../src/convert/pegrows';
import { painted, scopeOf } from './finishents';
import { boxTris, run } from './sizeents';

const RULES: FitRules = { least: 10, most: 100, place: 'mid', room: 5, inset: 50, sides: true, between: true, top: true, kick: true, trim: true };
const unit = (u0: number, u1: number, z0: number, z1: number, more: Partial<FitUnit> = {}): FitUnit => ({ key: 'u1', box: { u0, u1, v0: 0, v1: 600, z0, z1 }, face: 600, how: 'floor', low: 100, kicked: false, ...more });
const site = (more: Partial<Site> = {}): Site => ({ ...freshSite(), ...more });
const square = { a: 300, b: 400, c: 500, deep: null, by: null, long: null };
const plumb = [[0, 1240, 20], [2400, 1240, 20]].map(([z, w, l]) => ({ z: z!, w: w!, l: l! }));
const near = (l: readonly (number | null)[]): (number | null)[] => l.map((v) => (v === null ? null : +v.toFixed(2)));

describe('616차: 잰 벽에 맞추기', () => {
  it('기운 벽에서 필러의 네 변과 자리를 낸다. 폭이 같아도 두 벽이 함께 기울면 들어가지 않고, 앞이 좁은 귀는 앞줄에서 본다', () => {
    const tall = [unit(0, 1200, 0, 2400)];
    // 두 벽이 곧고 40 남으면 양쪽 20
    const even = fitOf(site({ widths: plumb, corners: [square, square] }), RULES, tall, [[0]]);
    expect([near([even.slack, even.dx]), even.strips.map((s) => [s.kind, near(s.sides), s.notes])]).toEqual([[40, 0], [['left', [20, 20, 2400, 2400], ['floor']], ['right', [20, 20, 2400, 2400], ['floor']], ['kick', [0, 0, 0, 0], []]]]);
    // 위로 갈수록 왼쪽 벽이 30 들어오고 오른쪽 벽이 30 물러난다: 폭은 그대로 1240인데 곧은 장에는 10만 남는다
    const both = fitOf(site({ widths: [{ z: 0, w: 1240, l: 20 }, { z: 2400, w: 1240, l: -10 }], corners: [square, square] }), RULES, tall, [[0]]);
    expect([near([both.slack, both.grow]), both.shorts.map((s) => [s.what, s.by, s.at])]).toEqual([[10, -10], [['width', 10, [{ z: 2400, front: false }, { z: 0, front: false }]]]]);
    // 왼쪽만 24 들어온다: 아래 28 위 4, 앞줄이 6 넓은 오른쪽 귀는 눕혀 켠다
    const lean = fitOf(site({ widths: [{ z: 0, w: 1240, l: 20 }, { z: 1200, w: 1226, l: 6 }, { z: 2400, w: 1216, l: -4 }], corners: [square, { ...square, a: null, b: null, c: null, deep: 600, by: 6 }] }), RULES, tall, [[0]]);
    const [l, r] = lean.strips;
    // 가장 좁은 왼쪽 −4, 오른쪽 20(뒤): 자리는 +12
    expect([near([lean.slack, lean.dx]), near(l!.sides), near([l!.low, l!.high, l!.bend!.by, l!.bend!.at]), near(r!.sides), +r!.bevel.toFixed(2)]).toEqual([[16, 12], [32, 8, 2400, +(2 * 1200 + 14 ** 2 / 2400 + 10 ** 2 / 2400).toFixed(2)], [8, 32, 2, 1200], [14, 14, 2400, 2400], 0.57]);
    expect(near([slopeOf({ ...square, c: Math.hypot(300 - 4, 400) }), slopeOf({ ...square, c: 900 })])).toEqual([0.01, null]);
  });
  it('재지 않은 것은 곧은 것으로 보지 않는다: 한 높이만 쟀거나 귀나 바닥을 재지 않았으면 답을 비우고 무엇을 재지 않았는지 준다', () => {
    const two = [unit(0, 1200, 0, 820)];
    const one = fitOf(site({ widths: [{ z: 800, w: 1240, l: 20 }] }), RULES, two, [[0]]);
    expect([one.dx, one.slack, one.strips.filter((s) => s.ring), one.shorts, one.lacks]).toEqual([null, null, [], [], ['plumb', 'bow', 'floor', 'ceiling']]);
    const corner = fitOf(site({ widths: plumb }), RULES, two, [[0]]);
    expect([corner.dx, corner.strips.map((s) => s.ring), corner.lacks]).toEqual([null, [null, null, null], ['bow', 'left', 'right', 'floor', 'ceiling']]);
    // 위아래를 잰 데에서 300 넘게 벗어난 높이는 모른다
    const far = fitOf(site({ widths: [{ z: 1000, w: 1240, l: 20 }, { z: 1200, w: 1240, l: 20 }], corners: [square, square] }), RULES, two, [[0]]);
    expect([far.slack, far.lacks.includes('reach')]).toEqual([null, true]);
  });
  it('바닥이 낮은 쪽으로 필러와 걸레받이가 길어지고, 바닥까지 온 옆판 사이마다 걸레받이가 하나다. 배부른 벽에서는 상판의 깎을 선을 준다', () => {
    const floor = [{ x: 0, back: 1000, front: 1000 }, { x: 1240, back: 1012.4, front: 1012.4 }];
    const feet = [[0, 18], [1182, 1200]].map(([u0, u1]) => ({ u0: u0!, u1: u1!, runs: [[0, 600]] as [number, number][] }));
    const slab = unit(0, 1200, 820, 850, { key: 'p1', slab: true, how: 'over', low: null });
    const got = fitOf(site({ widths: plumb, corners: [square, square], floor, bow: [{ x: 0, out: 0 }, { x: 620, out: 8 }, { x: 1240, out: 0 }] }), RULES, [unit(0, 1200, 0, 820, { feet }), slab], [[0], [1]]);
    const of = (k: string) => got.strips.filter((s) => s.kind === k).map((s) => near(s.sides));
    // 바닥은 왼쪽 벽에서 1 mm마다 0.01 낮아진다: 가구의 왼쪽 끝 0.2, 오른쪽 끝 12.2
    expect([of('left'), of('right'), of('kick'), near(got.legs[0]!.at), got.dy]).toEqual([[[20, 20, 820.2, 820]], [[20, 20, 832.2, 832.4]], [[1164.06, 1164, 100.38, 112.02]], [100.2, 112.2, 100.2, 112.2], 8]);
    expect([got.tops[0]!.back!.map((b) => near([b.x, b.gap])), near(got.tops[0]!.left!)]).toEqual([[[0, 7.74], [600, 0], [1200, 7.74]], [20, 20]]);
    // 앞을 따낸 옆판이면 한 장으로 지나간다
    const notched = fitOf(site({ widths: plumb, corners: [square, square], floor }), RULES, [unit(0, 1200, 0, 820, { feet: feet.map((f) => ({ ...f, runs: [[0, 520]] })) })], [[0]]);
    expect(notched.strips.filter((s) => s.kind === 'kick').map((s) => +s.sides[1].toFixed(1))).toEqual([1240]);
    // 633차: 벽이 높이 820에 24.6 기울었고 폭이 1,187.4면 1,200의 장은 두 쪽에서 18.6씩 모자란다. 밑에서는 왼쪽 벽이 옆판(18)의 안쪽 0.6을 지나고, 걸레받이의 위(100)에서는 3 물러나 옆판의 속이다: 걸레받이의 위 귀는 옆판까지만 간다
    const tight = fitOf(site({ widths: [[0, 30], [2400, 102]].map(([z, l]) => ({ z: z!, w: 1187.4, l: l! })), corners: [square, square], floor: floor.map((f) => ({ ...f, back: 1000, front: 1000 })) }), RULES, [unit(0, 1200, 0, 820, { feet })], [[0]]);
    expect([near([tight.dx]), tight.strips.filter((s) => s.kind === 'kick').map((s) => s.ring!.map(([x, z]) => near([x - tight.dx!, z])))]).toEqual([[-48.6], [[[18.6, 0], [1182, 0], [1182, 100], [18, 100]]]]);
  });
  it('콘센트는 그 높이의 벽에서 재어 가구의 자리로 옮기고, 기둥은 겹친 만큼, 처진 천장은 모자란 만큼 준다. 선반에 걸리거나 판의 끝에 걸치면 말한다', () => {
    const things: Site['things'] = [
      { kind: 'outlet', on: 'back', x: 300, z: 400, w: 80, h: 60, d: null }, { kind: 'pipe', on: 'left', x: 200, z: 300, w: 40, h: null, d: null },
      { kind: 'post', on: 'back', x: 0, z: 0, w: 100, h: 820, d: 150 }, { kind: 'vent', on: 'back', x: 300, z: 1500, w: 80, h: 60, d: null }, { kind: 'outlet', on: 'back', x: null, z: 400, w: 80, h: 60, d: null },
    ];
    const got = fitOf(site({ widths: plumb, corners: [square, square], things, floor: [{ x: 0, back: 1000, front: 1000 }, { x: 1240, back: 1000, front: 1000 }], ceiling: [{ x: 0, h: 860 }, { x: 1240, h: 811 }] }), RULES, [unit(0, 1200, 0, 820)], [[0]]);
    expect([got.holes.map((x) => [x.thing, x.on, x.round, near(x.box)]), got.astray]).toEqual([[[0, 'back', false, [275, 365, 395, 465]], [1, 'left', true, [195, 245, 295, 345]]], [{ thing: 3, why: 'none' }, { thing: 4, why: 'unknown' }]]);
    // 기둥은 벽에서 0 ~ 100이라 20부터 놓인 가구에 80, 천장은 가구의 오른쪽 끝(왼쪽 벽에서 1220)에서 811.8
    expect(got.shorts.map((s) => [s.what, +s.by.toFixed(2)])).toEqual([['top', 8.21], ['thing', 80]]);
    const part = (i: number, u0: number, u1: number, v0: number, v1: number, z0: number, z1: number, board = true) => ({ i, board, box: { u0, u1, v0, v1, z0, z1 } });
    const parts = [part(0, 0, 18, 0, 600, 0, 820), part(1, 18, 1182, 10, 19, 118, 802), part(2, 18, 1182, 19, 500, 420, 438), part(3, 18, 1182, 60, 500, 440, 458), part(4, 1182, 1200, 0, 600, 0, 820)];
    expect([holeIn(got.holes[0]!, parts), holeIn(got.holes[1]!, parts), holeIn({ ...got.holes[0]!, box: [5, 95, 395, 465] }, parts)]).toEqual([{ cut: 1, off: false, hits: [2] }, { cut: 0, off: false, hits: [] }, { cut: null, off: true, hits: [0, 2] }]);
  });
  it('617차: 귀에서 옆 벽의 가구와 만나면 벽이 아니라 그 가구의 앞면까지가 필러다. 귀를 비웠으면 왼쪽 귀의 것을 두께만큼 넓히고, 좁거나 넓으면 판으로 넣지 않는다', () => {
    const wide = [[0, 1900, 20], [2400, 1900, 20]].map(([z, w, l]) => ({ z: z!, w: w!, l: l! }));
    const level = [0, 1900].map((x) => ({ x, back: 1000, front: 1000 }));
    // 옆 벽의 가구는 판이 0 ~ 560, 손잡이까지 590. 이 벽의 장은 620에서 시작
    const guest = (more: Partial<FitUnit> = {}): FitUnit => unit(0, 590, 0, 820, { key: 'u9', guest: true, low: null, edge: [0, 560], ...more });
    const of = (units: FitUnit[], row: number[], thick = 18): unknown => { const got = fitOf(site({ widths: wide, corners: [square, square], floor: level }), RULES, units, [row], thick); return [got.strips.filter((s) => s.kind.startsWith('in')).map((s) => [s.kind, near(s.sides), s.notes, added(s)]), got.corners.map((c) => [c.kind, c.unit, c.gap])]; };
    expect(of([guest(), unit(620, 1840, 0, 820)], [0, 1])).toEqual([[['inleft', [60, 60, 820, 820], [], true]], [['inleft', 1, 60]]]);
    expect(of([guest({ hollow: true }), unit(620, 1840, 0, 820)], [0, 1])).toEqual([[['inleft', [78, 78, 820, 820], ['lap'], true]], [['inleft', 1, 60]]]);
    // 오른쪽 귀에서는 넓히지 않는다
    expect(of([unit(0, 1220, 0, 820), guest({ box: { u0: 1250, u1: 1840, v0: 600, v1: 600, z0: 0, z1: 820 }, edge: [1280, 1840], hollow: true })], [0, 1])).toEqual([[['inright', [60, 60, 820, 820], [], true]], [['inright', 0, 60]]]);
    expect(of([guest({ edge: [0, 615] }), unit(620, 1840, 0, 820)], [0, 1])).toEqual([[['inleft', [5, 5, 820, 820], ['narrow'], false]], [['inleft', 1, 5]]]);
  });
  it('617차: 귀에서 드는 폭은 90°까지 연 문과 손잡이, 다 뺀 서랍이 옆 벽의 가구에 닿지 않을 만큼이다', () => {
    // 폭 600 두께 18의 문(왼쪽 틈 2)과 앞으로 35 나온 손잡이. 옆 가구의 앞면은 왼쪽으로 20 떨어져 앞으로 1000까지 있다
    const solids = [boxTris([2, -18, 0, 600, 0, 700]), boxTris([540, -53, 300, 552, -18, 420])].map((tris) => ({ tris, board: true, hard: false }));
    const leaf = { own: [0], along: [1], irons: [], read: null, maybe: [], still: null, lo: [2, -18, 0], hi: [600, 0, 700] } as unknown as Leaf;
    const still = (u1: number, z1: number) => [{ u0: -600, u1, v0: 0, v1: 1000, z0: 0, z1 }];
    const need = (z1: number, drawer = false) => run(cornerNeed(new Sight([[1, 0, 0], [0, 1, 0], [0, 0, 1]], solids, [0, 1]), { drawers: drawer ? [{ own: [0], along: [], rails: [], lo: [2, -18, 0], hi: [600, 500, 700] }] : [] }, { swings: drawer ? [] : [{ leaf, sides: ['left'], guess: true }] } as never, still(-20, z1), { u: [1, 0, 0], n: [0, -1, 0], off: 0 }, 1));
    // 90°에서 문의 앞면이 2, 손잡이의 끝이 2 − 35 = −33: 20으로는 13 모자란다. 손잡이보다 낮은 옆 가구면 문만 본다
    const [high, low, pull] = [need(700), need(250), need(700, true)];
    expect([+high!.by.toFixed(2), high!.deg, +low!.by.toFixed(2), +pull!.by.toFixed(2), pull!.deg]).toEqual([13, 90, -22, -22, null]);
    // 두 걸음 사이에서 가장 많이 드는 것(검토): 손잡이의 끝(축에서 137, 앞으로 44)이 옆 손잡이의 앞뒤 140 ~ 260을 85.54°에서 빠져나간다. 그때 가로는 2 + 137 cos − 26 sin = −13.27, 옆 손잡이의 끝은 8
    const near2 = [boxTris([2, -18, 0, 338, 0, 700]), boxTris([47, -44, 300, 139, -18, 320])].map((tris) => ({ tris, board: true, hard: false }));
    const got = run(cornerNeed(new Sight([[1, 0, 0], [0, 1, 0], [0, 0, 1]], near2, [0, 1]), { drawers: [] }, { swings: [{ leaf: { ...leaf, hi: [338, 0, 700] } as Leaf, sides: ['left'], guess: true }] }, [...still(-27, 720), { u0: -27, u1: 8, v0: 140, v1: 260, z0: 100, z1: 600 }], { u: [1, 0, 0], n: [0, -1, 0], off: 0 }, 1))!;
    expect([Math.abs(got.by - 21.27) < 0.2, Math.abs(got.deg! - 85.54) < 0.3]).toEqual([true, true]);
  });
  it('적은 값을 그대로 읽고, 재지 않은 칸은 0이 되지 않는다. 가져온 벽은 이름이 같으면 번호를 붙인다', () => {
    const s = site({ widths: [{ z: 0, w: 1240, l: null }], corners: [{ ...square, long: 700 }, square], bow: [{ x: 10, out: -3 }], things: [{ kind: 'pipe', on: 'left', x: 1, z: 2, w: 3, h: null, d: null }] });
    const kept = { walls: [{ key: 'u2', name: '안방', site: s }], rules: { ...RULES, place: 'right' as const, top: false }, mat: '0a1b2c3d', thick: 18 };
    expect([readFit(JSON.parse(JSON.stringify(packFit(kept)))), readSites(sitesFile([{ name: '안방', site: s }])), readSites('{"app":"x"}'), readFit(3)]).toEqual([kept, [{ name: '안방', site: s }], null, null]);
    const had = [{ name: '안방', site: s }];
    expect(joinSites(had, [...had, { name: '안방', site: site() }]).sites.map((x) => x.name)).toEqual(['안방', '안방 (2)']);
  });
  it('더한 판과 뚫은 구멍이 부품표에 나온다. 판의 끝이나 앞서 뚫은 구멍에 걸친 것과 판이 없는 데는 뚫지 않고 까닭을 준다', async () => {
    const scene = painted(() => 'White', [['옆판', [0, 0, 0], [18, 560, 820]], ['뒤판', [18, 551, 0], [764, 9, 820]]]);
    const scope = scopeOf(scene);
    const list = sceneToPlates(scene, 'a.skp', scope).plates as PlateList;
    const tree = readTree(scene)!;
    const back = apartsOf({ scene, tree }, list).findIndex((a) => tree.definitionNames[tree.definition[a.node]!] === '뒤판');
    const ring = (x0: number, x1: number, z0: number, z1: number): [number, number, number][] => [[x0, 560, z0], [x1, 560, z0], [x1, 560, z1], [x0, 560, z1]];
    const cuts: FitAsk['cuts'] = [ring(200, 290, 300, 370), ring(0, 60, 100, 160), ring(280, 330, 350, 400), ring(900, 960, 100, 160)].map((r) => ({ i: back, n: [0, -1, 0], ring: r }));
    const adds: FitAsk['adds'] = [{ name: '왼쪽 필러', mat: '새 재질', color: [0.5, 0.4, 0.3, 1], ring: [[-30, 0, -4], [0, 0, 0], [0, 0, 820], [-20, 0, 820]], n: [0, -1, 0], thick: 18 }];
    const out = await fittedPlates(scene, 'a.skp', { ...scope, plates: { ...scope.plates, fit: { adds, cuts } } });
    const rows = (out.plates as PlateList).rows.map((r) => [r.names[0], r.size, r.mats, r.holes, (r.mills ?? []).map((m) => [m.kind, m.len, m.wide])]);
    expect(new Set((out.plates as PlateList).rows.flatMap((r) => r.tags))).toEqual(new Set(['Layer0']));
    expect([rows, out.fitted!.stops]).toEqual([[['옆판', [820, 560, 18], ['White'], 0, []], ['왼쪽 필러', [824, 30, 18], ['새 재질'], 0, []], ['뒤판', [820, 764, 9], ['White'], 1, [['hole', 90, 70]]]], [{ cut: 1, why: 'edge' }, { cut: 2, why: 'hit' }, { cut: 3, why: 'miss' }]]);
    // 더한 판의 재질은 재질의 목록에도 있고, 처음 장면은 그대로다
    expect([(out.made!.meta.materialStats as { name: string }[]).some((s) => s.name === '새 재질'), (sceneToPlates(scene, 'a.skp', scope).plates as PlateList).rows.length]).toEqual([true, 2]);
  });
});

describe('617차: 벽까지 깎은 상판과 눕혀 켠 필러', () => {
  it('묶음 하나에 판 하나뿐이라 노드와 그물의 수가 같은 모형에서도 판을 더한 다음 부품이 이름을 지킨다', async () => {
    const scene = painted(() => 'White', [['긴 판', [0, 0, 0], [1200, 600, 18]]]);
    const scope = scopeOf(scene);
    expect(readTree(scene)!.count).toBe(scene.meshes.length + scene.lines.length);
    const out = await fittedPlates(scene, 'a.skp', { ...scope, plates: { ...scope.plates, fit: { cuts: [], adds: [{ name: '왼쪽 필러', mat: '', ring: [[-30, 0, 0], [0, 0, 0], [0, 0, 820], [-30, 0, 820]], n: [0, -1, 0], thick: 18 }] } } });
    expect((out.plates as PlateList).rows.map((r) => r.names[0]).sort()).toEqual(['긴 판', '왼쪽 필러']);
  });
  it('상판의 뒤와 옆이 잰 벽을 따라 꺾이고, 필러의 벽 쪽 변은 뒤가 좁다. 도면의 어느 변을 몇 도 눕히는지 준다. 뒤를 따낸 데가 있는 상판은 그대로 두고 말한다', async () => {
    const scene = painted(() => 'White', [['상판', [0, 0, 820], [1200, 600, 30]], ['옆판', [0, 0, 0], [18, 560, 820]]]);
    const scope = scopeOf(scene);
    const list = sceneToPlates(scene, 'a.skp', scope).plates as PlateList;
    const tree = readTree(scene)!;
    const i = apartsOf({ scene, tree }, list).findIndex((a) => tree.definitionNames[tree.definition[a.node]!] === '상판');
    // 벽은 +y 쪽(y 600)이고 방은 −y: 벽을 보고 오른쪽은 +x
    const trim = { i, u: [1, 0, 0], n: [0, -1, 0], box: [0, 1200, -600, 0], back: [[0, 8], [500, 0], [1200, 4]], left: null, right: [10, -2] } as NonNullable<FitAsk['trims']>[number];
    const t = 18 * Math.tan((3 * Math.PI) / 180);
    const add = { name: '오른쪽 필러', mat: '', ring: [[1300, 0, 0], [1350, 0, 0], [1340, 0, 800], [1300, 0, 800]], back: [[1300, 18, 0], [1350 - t, 18, 0], [1340 - t, 18, 800], [1300, 18, 800]], n: [0, -1, 0], thick: 18, bevel: { at: [1345, 0, 400], deg: 3 } } as FitAsk['adds'][number];
    const make = (x: FitAsk) => fittedPlates(scene, 'a.skp', { ...scope, plates: { ...scope.plates, fit: x } });
    const out = await make({ adds: [add], cuts: [], trims: [trim] });
    const rows = (out.plates as PlateList).rows;
    const at = (name: string): number => rows.findIndex((r) => r.names[0] === name);
    const sides = (row: number): string[] => out.shapes![row]!.find((l) => l.layer === 'OUTLINE')!.segs.flatMap((s) => (s.kind === 'line' ? [Math.hypot(s.a[0] - s.b[0], s.a[1] - s.b[1]).toFixed(1)] : [])).sort();
    // 뒤 두 토막(500 · 710), 왼쪽 608, 오른쪽은 뒤로 10 앞으로 −2
    expect(sides(at('상판'))).toEqual([Math.hypot(500, 8), Math.hypot(710.06, 4.06), 608, Math.hypot(604.06, 12.08), 1198].map((v) => v.toFixed(1)).sort());
    // 기운 변이 도면의 위(2)인지 아래(3)인지는 놓인 방향에 달렸다
    const tilted = out.shapes![at('오른쪽 필러')]!.find((l) => l.layer === 'OUTLINE')!.segs.flatMap((x) => (x.kind === 'line' && Math.abs(x.a[1] - x.b[1]) > 5 && Math.abs(x.a[0] - x.b[0]) > 100 ? [x.a[1] + x.b[1] > 50 ? 2 : 3] : []));
    expect([rows[at('오른쪽 필러')]!.size, rows[at('오른쪽 필러')]!.slope, tilted, out.fitted]).toEqual([[800, 50, 18], true, [expect.any(Number)], { stops: [], bevels: [{ row: at('오른쪽 필러'), side: tilted[0], deg: 3 }] }]);
    // 옆으로만 옮기는 것은 그대로 되고, 뒷면이 네모가 아니면 깎지 않는다
    const odd = await make({ adds: [], cuts: [], trims: [{ ...trim, i: apartsOf({ scene, tree }, list).findIndex((a) => tree.definitionNames[tree.definition[a.node]!] === '옆판'), box: [0, 18, -560, 0], u: [0, 1, 0], n: [0, 0, -1] }] });
    expect(odd.fitted!.kept ?? []).toEqual([]);
  });
});

describe('616차: 마주 보는 선반 구멍 줄', () => {
  /** 폭 600의 칸을 사이에 둔 옆판 둘: 왼쪽은 +x, 오른쪽은 −x를 본다. 구멍은 [앞에서, 높이] */
  const side = (left: boolean, holes: readonly (readonly [number, number])[], more: Partial<Upright> = {}): Upright => ({
    board: { row: left ? 0 : 1, size: [800, 560, 18], drills: holes.map(([y, z]) => ({ face: 0, p: [z, left ? y : 560 - y, 0], d: 5, depth: 10 })) }, nth: 0, unit: 1,
    pose: left ? { o: [18, 0, 0], x: [0, 0, 1], y: [0, 1, 0], h: [1, 0, 0] } : { o: [600, 560, 0], x: [0, 0, 1], y: [0, -1, 0], h: [-1, 0, 0] }, ...more,
  });
  const row = (y: number, by = 0, n = 6, pitch = 32): (readonly [number, number])[] => Array.from({ length: n }, (_, k) => [y, 200 + pitch * k + by] as const);
  const said = (l: Upright[]): unknown[] => run(pegRows(l)).miss.map((m) => [m.kind, m.a.piece, m.b.piece, +m.by.toFixed(2), m.n]);
  it('한쪽 줄이 통째로 높은 것, 구멍 하나가 밀리거나 빠진 것, 간격이 다른 것을 찾는다', () => {
    const base = [...row(37), ...row(500)];
    expect(said([side(true, base), side(false, base)])).toEqual([]);
    expect(said([side(true, base), side(false, [...row(37, 2), ...row(500, 2)])])).toEqual([['shift', 1, 0, 2, 2]]);
    expect(said([side(true, base), side(false, [...row(37, -1.5), ...row(500)])])).toEqual([['shift', 1, 0, -1.5, 1]]);
    expect(said([side(true, base), side(false, [...row(37).map(([y, z], k) => [y, z + (k === 3 ? 1 : 0)] as const), ...row(500)])])).toEqual([['hole', 1, 0, 1, 1]]);
    expect(said([side(true, base), side(false, [...row(37).filter((_, k) => k !== 2), ...row(500)])])).toEqual([['gone', 1, 0, 1, 1]]);
    expect(said([side(true, row(37)), side(false, row(37, 0, 6, 30))])).toEqual([['pitch', 0, 1, 32, 1]]);
    // 셋째가 빠지고 그 앞에 경첩의 나사가 있어 38.1 간격으로도 읽히는 줄: 간격이 다른 것이 아니라 하나가 빠진 것이다
    expect(said([side(true, [[37, 101], [37, 126.4], [37, 139.1], [37, 177.2]]), side(false, [101, 126.4, 151.8, 177.2].map((z) => [37, z] as const))])).toEqual([['gone', 0, 1, 1, 1]]);
  });
  it('줄의 위아래 끝이 다른 것, 줄 사이에 낸 경첩의 나사, 사이에 든 서랍의 옆판, 다른 가구는 어긋난 것으로 보지 않는다. 서랍 뒤의 어긋남은 그대로 찾는다', () => {
    const drawer: Upright = { board: { row: 2, size: [600, 200, 12], drills: [] }, nth: 0, unit: 1, skip: true, pose: { o: [31, 0, 150], x: [0, 1, 0], y: [0, 0, 1], h: [1, 0, 0] } };
    expect(said([side(true, row(37)), side(false, row(37).slice(1, 5)), drawer])).toEqual([]);
    expect(said([side(true, [...row(37), [37, 248], [37, 280]]), side(false, row(37))])).toEqual([]);
    // 617차: 구멍 셋의 줄 가운데에 나사 하나가 끼면 25 간격으로 넷이 들어 간격이 다르다고 하던 것. 정말 25 간격인 줄은 그대로 찾는다
    const [three, five] = [[120, 145, 170, 220], [70, 120, 170, 220, 270]].map((l) => l.map((z) => [37, z] as const)) as [(readonly [number, number])[], (readonly [number, number])[]];
    expect([said([side(true, three), side(false, five)]), said([side(true, row(37, 0, 6, 25)), side(false, row(37, 0, 6, 50))])]).toEqual([[], [['pitch', 0, 1, 25, 1]]]);
    expect(said([side(true, row(37)), side(false, row(37, 2), { unit: 2 })])).toEqual([]);
    expect(said([side(true, row(37)), side(false, row(37, 2)), drawer])).toEqual([['shift', 1, 0, 2, 1]]);
  });
});
