/**
 * 617차: 우리 장으로 벽 채우기 — 벽의 폭을 나누는 셈(src/app/runjob.ts), 장을 보관할 꼴로 옮기고 늘어놓은 장면(src/convert/cabs.ts), 보관함(src/app/cabstore.ts). 화면은 tests/app/runview617.test.ts
 * 답은 손으로 셈한 것이거나 처음부터 그 크기로 그린 모형의 것이다. 무작위로 지은 보관함과 벽을 모든 나눔에 대어 본 것은 저장소에 넣지 않았다
 */
import { describe, expect, it } from 'vitest';
import { apartsOf, boxOf } from '../src/app/apartmesh';
import { type Cab, cabsFile, joinCabs, readCab, readCabs } from '../src/app/cabstore';
import type { PlateList, RunAsk } from '../src/app/protocol';
import { type Block, planOf, type Want } from '../src/app/runjob';
import { readTree } from '../src/app/tree';
import { keepBody, runPlates } from '../src/convert/cabs';
import * as job from '../src/convert/platesjob';
import { type Coat, painted, type Scene, scopeOf } from './finishents';
import type { V } from './twowriters';

const F = { least: 10, most: 100 };
const cab = (std: number, more: Partial<Want> = {}): Want => ({ cab: 'a', std, limit: { lo: 400, hi: 800, step: 50 }, wide: null, mid: null, ...more });
const plans = (wide: number, wants: Want[], blocks: Block[] = [], lines: number[] = []): Record<string, number[]> => Object.fromEntries(planOf(wide, wants, blocks, F, lines).plans.map((p) => [p.way, p.list.flatMap((x) => [+x.x.toFixed(2), +x.w.toFixed(2)])]));

describe('617차: 벽의 폭을 장들에 나누기', () => {
  it('걸음마다의 폭으로 나누고 남는 것은 두 끝의 필러가 된다. 나누는 법마다 다른 답을 준다', () => {
    // 2030: 650 셋이면 양쪽 40, 필러를 가장 좁게 하면 650 · 650 · 700에 양쪽 15, 보관한 600에 가깝게면 양쪽 90
    expect(plans(2030, [cab(600), cab(600), cab(600)])).toEqual({ even: [40, 650, 690, 650, 1340, 650], keep: [90, 600, 690, 600, 1290, 650], thin: [15, 650, 665, 650, 1315, 700] });
    // 위 줄은 아래 줄의 세로줄(15 · 815 · 1415 · 2015)에 맞춘다
    expect(plans(2030, [cab(600), cab(600), cab(600)], [], [15, 815, 1415, 2015]).line).toEqual([15, 800, 815, 600, 1415, 600]);
    // 왼쪽 끝이 줄에 맞지 않아도 안쪽의 이음이 꼭 맞는 틈을 찾는다(검토): 창(900 ~ 1700)과 키큰장(2975 ~) 사이에서 1725 + 450 = 2175, 2175 + 400 + 400 = 2975
    const small = cab(400);
    expect(plans(3600, [small, small, small, small], [{ from: 900, to: 1700, kind: 'open' }, { from: 2975, to: 3600, kind: 'cab' }], [25, 775, 1375, 2175, 2975]).line!.slice(2)).toEqual([1725, 450, 2175, 400, 2575, 400]);
  });
  it('624차: 폭이 나누어떨어지지 않는 장이 섞여도 왼쪽 틈을 모두 대어 가장 가까운 이음을 준다', () => {
    // 750 · 562.5 · 525의 이음은 왼쪽 틈에서 750 · 1312.5 · 1837.5이고, 세로줄 852 · 1413 · 1926에 맞는 틈은 102 · 100.5 · 88.5다. 고른 97에서 필러가 넓은 만큼 조금 당긴다. 전에는 813 · 1413 · 1938(39와 12가 비낌)을 주었다
    const own = cab(603.27, { limit: { lo: 450, hi: 750, step: 37.5 } });
    const line = plans(1948, [own, own, own], [], [329, 852, 1413, 1926]).line!;
    expect([line[1], line[3], line[5]]).toEqual([750, 562.5, 525]);
    expect(Math.abs(line[0]! - 97)).toBeLessThan(2);
  });
  it('자리가 정해진 것은 거기 두고 양쪽을 저마다 채운다. 기둥 옆에는 필러를 두고 창 옆에는 두지 않으며, 놓을 것이 없는 데는 비운다', () => {
    const sink = cab(800, { cab: 's', limit: null, mid: 1600 });
    expect(plans(2600, [cab(600), cab(600), sink, cab(600)]).even).toEqual([50, 550, 600, 600, 1200, 800, 2000, 550]);
    // 기둥 1200 ~ 1400: 왼쪽에 둘(1180), 오른쪽에 하나
    expect(plans(2100, [cab(600), cab(600), cab(600)], [{ from: 1200, to: 1400, kind: 'post' }]).even).toEqual([25, 550, 575, 600, 1425, 650]);
    const { plans: open } = planOf(2100, [cab(600), cab(600), cab(600)], [{ from: 1200, to: 1400, kind: 'open' }], F);
    expect(open[0]!.spans.map((s) => [s.from, s.to, s.open, s.own])).toEqual([[0, 1200, [false, true], [0, 1]], [1400, 2100, [true, false], [2]]]);
    expect(planOf(2100, [cab(600)], [{ from: 700, to: 900, kind: 'post' }], F).plans[0]!.bare).toEqual([[900, 2100]]);
    // 필러를 좁히려고 창의 왼쪽을 통째로 비우지 않는다
    expect(planOf(3600, [cab(600), cab(600), cab(600), cab(600)], [{ from: 900, to: 1700, kind: 'open' }], F).plans.map((p) => p.bare)).toEqual([[], [], []]);
  });
  it('들어가지 않으면 어디에서 몇 mm가 왜 맞지 않는지 준다', () => {
    const why = (wide: number, wants: Want[], blocks: Block[] = []): unknown => { const { plans: l, fail } = planOf(wide, wants, blocks, F); return [l.length, fail && [fail.why, +fail.by.toFixed(2), fail.from, fail.to, fail.own]]; };
    // 가장 좁게 400 둘과 필러 20 = 820, 가장 넓게 800 둘과 200 = 1800
    expect(why(800, [cab(600), cab(600)])).toEqual([0, ['short', 20, 0, 800, [0, 1]]]);
    expect(why(1950, [cab(600), cab(600)])).toEqual([0, ['long', 150, 0, 1950, [0, 1]]]);
    // 300씩 바꾸면 800 · 1100 · 1400에 20 ~ 200: 1010은 800에 10 남고 1100에는 110 모자란다
    const steps = cab(400, { limit: { lo: 400, hi: 700, step: 300 } });
    expect(why(1010, [steps, steps])).toEqual([0, ['step', 10, 0, 1010, [0, 1]]]);
    expect([why(2000, [cab(600, { mid: 200 })]), why(2000, [cab(600, { mid: 1500 }), cab(600, { mid: 500 })])]).toEqual([[0, ['mid', 100, -100, 500, [0]]], [0, ['order', 1600, 200, 800, [0, 1]]]]);
    expect(why(2000, [cab(600, { mid: 1000 })], [{ from: 1250, to: 1400, kind: 'post' }])).toEqual([0, ['mid', 50, 700, 1300, [0]]]);
  });
});

type Part = readonly [name: string, at: V, size: V];
/** 다리 위의 아래장: 옆판 둘, 밑판과 윗판, 뒤판, 선반, 문. 폭이 늘면 가로지르는 것만 늘어난다 */
const parts = (w: number): Part[] => [['옆판', [0, 0, 0], [18, 560, 720]], ['옆판', [w - 18, 0, 0], [18, 560, 720]], ['밑판', [18, 0, 0], [w - 36, 560, 18]], ['윗판', [18, 0, 702], [w - 36, 560, 18]], ['뒤판', [18, 551, 18], [w - 36, 9, 684]], ['선반', [18, 20, 300], [w - 36, 520, 18]], ['문', [2, -20, 2], [w - 4, 18, 716]]];
const coat: Coat = (n) => (n === '문' ? ['Oak', 'White'] : n === '뒤판' ? '' : 'White');
const keep = (scene: Scene) => keepBody(scene, scopeOf(scene), { own: apartsOf({ scene, tree: readTree(scene) }, job.sceneToPlates(scene, 'a', scopeOf(scene)).plates as PlateList).map((_, i) => i), irons: [], right: [1, 0], front: [0, -1], kits: [] })!;
const spots = (scene: Scene, list: PlateList): string[] => apartsOf({ scene, tree: readTree(scene) }, list).map((a) => { const b = boxOf({ scene }, a); return [...b.min, ...b.max].map((v) => (Math.round(v * 10) / 10 + 0).toFixed(1)).join(' '); }).sort();
const told = (l: PlateList): string[] => l.rows.map((r) => `${[...r.names].sort()} ×${r.count} ${r.size.map((v) => v.toFixed(1)).join('×')} ${r.mats} ${r.edges}`).sort();

describe('617차: 보관한 장으로 지은 부엌', () => {
  const body = keep(painted(coat, parts(600)));
  const one = (more: Partial<Cab> = {}): Cab => ({ id: 'a1', name: '아래장', kind: 'base', hand: 'left', size: [600, 580, 720], lim: [{ lo: 400, hi: 800, step: 50 }, { lo: 580, hi: 580, step: 50 }, { lo: 720, hi: 720, step: 50 }], body, ...more });
  it('새 폭으로 늘어놓고 필러와 걸레받이, 상판을 더한 목록과 자리가 처음부터 그렇게 그린 모형과 같다. 구성 나무에는 그 장만 있다', async () => {
    const ask: RunAsk = {
      units: 'mm', cabs: [body], items: [{ cab: 0, at: [30, 100], to: [null, null, null], name: '아래장 600' }, { cab: 0, at: [630, 100], to: [750, null, null], name: '아래장 750' }], spans: [{ from: 0, to: 1420, open: [false, true], row: [0, 1] }],
      rules: { ...F, inset: 50, sides: true, between: true, kick: true }, panel: { mat: 'White', thick: 18 }, top: { mat: '돌', color: [0.4, 0.4, 0.4, 1], thick: 30, spans: [[0, 1380, 820, 600]] }, names: { left: '왼쪽 필러({0})', right: '오른쪽({0})', between: '사이({0})', kick: '걸레받이({0})', top: '상판' },
    };
    const got = await runPlates(ask, 'a.skp', { parts: [], hidden: 0, meshes: 0, triangles: 0, plates: { label: '{0}', bar: '{0}', guess: false } }, job);
    const move = (l: Part[], x: number): Part[] => l.map(([n, [a, b, c], s]): Part => [n, [a + x, b - 560, c + 100], s]);
    // 벽은 y 0, 문의 앞면은 −580. 필러는 앞면에서 두께만큼 뒤로, 걸레받이는 50 들어간다. 오른쪽 끝은 창이라 필러가 없지만 걸레받이는 장의 끝까지다
    const native = painted((n) => (n === '상판' ? 'Walnut' : coat(n, 'out')), [...move(parts(600), 30), ...move(parts(750), 630), ['왼쪽 필러(아래장 600)', [0, -580, 0], [30, 18, 820]], ['걸레받이(아래장 600, 아래장 750)', [0, -530, 0], [1420, 18, 100]], ['상판', [0, -600, 820], [1380, 600, 30]]]);
    const want = job.sceneToPlates(native, 'a', scopeOf(native)).plates as PlateList;
    const made = { units: 'mm', meshes: got.made!.meshes, lines: got.made!.lines, meta: got.made!.meta } as unknown as Scene;
    expect([told(got.plates as PlateList), spots(made, got.plates as PlateList)]).toEqual([told(want).map((s) => s.replace('Walnut', '돌')), spots(native, want)]);
    const tree = readTree(made)!;
    expect([tree.names.slice(0, 2), body.nodes.map((n) => n[3]), body.low, (got.plates as PlateList).rows.filter((r) => r.cross).map((r) => r.names[0]).sort()]).toEqual([['아래장 600', '아래장 750'], ['장', '옆판', '옆판', '밑판', '윗판', '뒤판', '선반', '문'], 0, ['뒤판', '문']]);
  });
  it('623차: 긴 쪽이 바뀐 부품과 크기가 같아진 옆 장의 부품은 저마다의 결을 지킨다', async () => {
    // 폭 650의 밑판은 614 × 560이 564 × 560이 되어 긴 쪽이 그대로이고, 폭 580의 것(544 × 560)은 564 × 560이 되며 긴 쪽이 바뀐다
    const two = [650, 580].map((w) => keep(painted(coat, parts(w))));
    const got = await runPlates({
      units: 'mm', cabs: two, items: [{ cab: 1, at: [0, 100], to: [600, null, null], name: '가' }, { cab: 0, at: [600, 100], to: [600, null, null], name: '나' }], spans: [],
      rules: { ...F, inset: 50, sides: false, between: false, kick: false }, panel: { mat: 'White', thick: 18 }, top: null, names: { left: '', right: '', between: '', kick: '', top: '' },
    }, 'a.skp', { parts: [], hidden: 0, meshes: 0, triangles: 0, plates: { label: '{0}', bar: '{0}', guess: false } }, job);
    const rows = (got.plates as PlateList).rows.filter((r) => /밑판|윗판/.test(r.names.join()));
    expect(rows.map((r) => [r.size.map(Math.round), r.count, !!r.cross]).sort()).toEqual([[[564, 560, 18], 2, false], [[564, 560, 18], 2, true]]);
  });
  it('638차: 두 장 사이의 빈 자리 밑의 걸레받이는 왼쪽 장의 폭과 상관없이 앞으로 더 나온 장의 것에 잇는다', async () => {
    // 앞면 580인 장과 370인 장 사이의 빈 자리 600. 왼쪽 끝끼리 재면 왼쪽 장이 600보다 넓을 때만 얕은 장을 따랐다
    const thin = keep(painted(coat, parts(600).map(([n, [x, y, z], [w, d, h]]): Part => [n, [x, n === '뒤판' ? 341 : y, z], [w, d > 500 ? d - 210 : d, h]])));
    const kicks = async (w: number): Promise<string[]> => {
      const got = await runPlates({
        units: 'mm', cabs: [body, thin], items: [{ cab: 0, at: [0, 100], to: [w, null, null], name: '가' }, { cab: 1, at: [w + 600, 100], to: [null, null, null], name: '나' }], spans: [{ from: 0, to: w + 1200, open: [true, true], row: [0, [w, 600], 1] }],
        rules: { ...F, inset: 50, sides: false, between: false, kick: true }, panel: { mat: 'White', thick: 18 }, top: null, names: { left: '', right: '', between: '', kick: '걸레받이', top: '' },
      }, 'a.skp', { parts: [], hidden: 0, meshes: 0, triangles: 0, plates: { label: '{0}', bar: '{0}', guess: false } }, job);
      return spots({ units: 'mm', meshes: got.made!.meshes, lines: got.made!.lines, meta: got.made!.meta } as unknown as Scene, got.plates as PlateList).filter((t) => t.endsWith(' 100.0'));
    };
    expect([await kicks(500), await kicks(800)]).toEqual([['0.0 -530.0 0.0 1100.0 -512.0 100.0', '1100.0 -320.0 0.0 1700.0 -302.0 100.0'], ['0.0 -530.0 0.0 1400.0 -512.0 100.0', '1400.0 -320.0 0.0 2000.0 -302.0 100.0']]);
  });
  it('지을 수 없는 폭이면 어느 장이 왜 안 되는지 주고 아무것도 내지 않는다', async () => {
    const got = await runPlates({ units: 'mm', cabs: [body], items: [{ cab: 0, at: [0, 0], to: [30, null, null], name: '아래장 30' }], spans: [], rules: { ...F, inset: 50, sides: true, between: true, kick: true }, panel: { mat: '', thick: 18 }, top: null, names: { left: '', right: '', between: '', kick: '', top: '' } }, 'a', { parts: [], hidden: 0, meshes: 0, triangles: 0, plates: { label: '', guess: false } }, job);
    expect([got.plates, got.made, got.run!.stops.map((x) => [x.item, x.report.stops[0]!.why])]).toEqual(['none', undefined, [[0, 'span']]]);
  });
  it('보관함을 파일로 옮기면 그대로다. 깨진 것은 버리고, 이름은 같고 색이 다른 재질과 이름이 같은 장에는 번호를 붙인다', () => {
    const [back] = readCabs(cabsFile([one()]))!;
    expect(back).toEqual(one());
    const bent = (more: object): unknown => readCab({ ...one(), lim: [], body: { ...body, ...more } });
    expect([bent({ tris: body.tris.slice(9) }), bent({ faces: Int32Array.of(9, 0, 1) }), bent({ nodes: [[3, 0, '', '']] }), bent({ axes: new Float32Array(3) }), readCabs('{}'), readCabs(cabsFile([one()]).replace('"v":1', '"v":2'))]).toEqual([null, null, null, null, null, null]);
    // 한계를 읽지 못하면 그 크기 그대로인 장이다
    expect((bent({}) as Cab).lim[0]).toEqual({ lo: 600, hi: 600, step: 1 });
    const other = one({ id: 'b2', body: { ...body, mats: body.mats.map(([n, c, t]) => [n, n === 'Oak' ? [0.1, 0.1, 0.1, 1] : c, t]) } });
    let k = 0;
    const { cabs, added } = joinCabs([one()], [one(), { ...other, body: { ...other.body, tris: body.tris.map((v, i) => (i ? v : v + 1)) } }], () => `n${k++}`);
    expect([cabs.map((c) => c.name), added.map((c) => c.body.mats.map((m) => m[0]))]).toEqual([['아래장', '아래장 (2)'], [body.mats.map((m) => (m[0] === 'Oak' ? 'Oak (2)' : m[0]))]]);
  });
});
