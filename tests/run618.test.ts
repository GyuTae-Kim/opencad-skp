/**
 * 618차: ㄱ자로 만나는 두 벽 — 귀의 끝(src/app/runjob.ts), 잰 벽의 틀과 상판의 고리(src/app/runwall.ts), 돌려 놓고 뒤집은 장과 귀의 필러 · 걸레받이(src/convert/cabs.ts), 기둥에서 따낸 판(src/convert/notch.ts · fit.ts). 화면은 tests/app/runview617.test.ts
 * 답은 손으로 셈한 것이거나 처음부터 그 자리에 그린 모형의 것이다. 무작위로 지은 부엌과 잰 벽, 기둥은 저장소에 넣지 않았다
 */
import { describe, expect, it } from 'vitest';
import { apartsOf, boxOf } from '../src/app/apartmesh';
import { handedIrons } from '../src/app/cabhand';
import { fitOf, freshCorner, freshSite, type P2, postsIn, type Site } from '../src/app/fitjob';
import type { CabBody, FitAsk, PlateList, RunAsk } from '../src/app/protocol';
import { planOf, type Want } from '../src/app/runjob';
import { behind, coverRings, ellOf, framesOf, rangeOf, reach, reachAt, topRing } from '../src/app/runwall';
import { readTree } from '../src/app/tree';
import { keepBody, mirrorBody, runPlates } from '../src/convert/cabs';
import * as job from '../src/convert/platesjob';
import { painted, type Scene, scopeOf } from './finishents';
import type { V } from './twowriters';

const F = { least: 10, most: 100 };
const cab = (std: number): Want => ({ cab: 'a', std, limit: { lo: 400, hi: 800, step: 50 }, wide: null, mid: null });
const at = (wide: number, wants: Want[], ...more: [Parameters<typeof planOf>[2], number, Parameters<typeof planOf>[5]]): number[][] => planOf(wide, wants, more[0], { ...F, corner: more[1] }, [], more[2]).plans.map((p) => p.list.flatMap((x) => [+x.x.toFixed(2), x.w]));

describe('618차: 귀에서 만나는 두 줄', () => {
  it('귀까지 가는 줄은 귀에 붙고, 다른 줄은 옆 줄의 앞면에서 문이 열릴 만큼 띄운다. 남는 것은 맞은 벽으로 간다', () => {
    // 1830에 600 셋: 귀(오른쪽)에 붙이고 왼쪽 필러 30
    expect(at(1830, [cab(600), cab(600), cab(600)], [], 0, ['wall', 'own'])[0]).toEqual([30, 600, 630, 600, 1230, 600]);
    // 옆 줄의 앞면 580에서 35: 615부터 600 둘, 오른쪽 벽까지 25
    expect(at(1840, [cab(600), cab(600)], [{ from: 0, to: 580, kind: 'face' }], 35, ['own', 'wall'])[0]).toEqual([615, 600, 1215, 600]);
    // 정한 폭(100)보다 넓게 띄워야 해도 들어간다. ㄱ자 장(butt)의 옆에는 딱 붙는다
    expect([at(1920, [cab(600), cab(600)], [{ from: 0, to: 580, kind: 'face' }], 120, ['own', 'wall'])[0], at(2130, [cab(600), cab(600)], [{ from: 0, to: 900, kind: 'butt' }], 0, ['own', 'wall'])[0]]).toEqual([[700, 600, 1300, 600], [900, 600, 1500, 600]]);
    expect(planOf(1840, [cab(600), cab(600)], [{ from: 0, to: 580, kind: 'face' }], { ...F, corner: 460 }, [], ['own', 'wall']).fail).toMatchObject({ why: 'short', by: 10 });
  });
  it('잰 벽에서는 장의 높이와 앞줄에서 가장 좁은 데가 폭이다. 옆 벽은 잰 귀의 각대로 돌고(619차), ㄱ자 장이 있으면 직각인 채 장이 벽이 가장 들어온 데까지 앞으로 나온다', () => {
    const corner = (by: number) => ({ ...freshCorner(), deep: 1000, by });
    // 왼쪽 벽은 위로 가며 10 들어오고, 오른쪽 벽은 앞으로 1,000에 5 들어온다. 뒤벽은 가운데가 6 나왔다
    const site: Site = { ...freshSite(), widths: [{ z: 0, w: 3000, l: 0 }, { z: 2000, w: 2990, l: -10 }], corners: [corner(0), corner(-5)], floor: [0, 3000].map((x) => ({ x, back: 9, front: 9 })), bow: [[0, 0], [1500, 6], [3000, 0]].map(([x, out]) => ({ x: x!, out: out! })) };
    const [one] = framesOf([{ site, wide: 2990 }], 1, 1000);
    expect([one!.guessed, one!.frame.push, rangeOf(one!, 100, 800, 594, null)!.map((v) => +v.toFixed(3)), rangeOf(one!, 1000, 2400, 0, null)]).toEqual([[], 6, [4, 2997], null]);
    // 옆 벽(2,000)은 그 귀의 5/1000만큼 비스듬하다: 끝에서 10. 재지 않은 옆 벽은 직각과 평평한 바닥으로 본다
    const [, two] = framesOf([{ site, wide: 2990 }, { site: null, wide: 2000 }], 1, 1000, true);
    expect([two!.frame.u, two!.frame.n, two!.frame.o.map((v) => +v.toFixed(3)), +two!.frame.push.toFixed(3)]).toEqual([[0, -1], [-1, 0], [3000, 0], 10]);
    // 돌려 놓으면 벽을 따라간다: 앞으로 1,000에 5 들어온다. 장은 벽에 붙고, 첫 벽도 그 틀에서 같은 만큼 기울어 보인다. 624차: 첫 벽이 귀에서 1,000인 데서 4 나온 것까지 따른다
    const [own, lean] = framesOf([{ site, wide: 2990 }, { site: null, wide: 2000 }], 1, 1000);
    const { u, n, push } = lean!.frame;
    expect([own!.tilt, lean!.tilt, +(u[0] / u[1]).toFixed(6), +(u[0] * n[0] + u[1] * n[1]).toFixed(9), push, +(lean!.walls.right(0, 1000)! - lean!.walls.left(0, 1000)!).toFixed(3)]).toEqual([0.005, 0.005, 0.005, 0, 0, 1991]);
    // 옆 줄의 앞면(벽에서 580)까지: 그 벽을 따라 앞으로 갈수록 귀에서 멀다. 벌어진 귀에서는 뒤가 가장 멀다
    expect([reachAt(580, 0, 0.1), reachAt(580, 600, 0.1), reach(580, 600, 0.1), reach(580, 600, -0.1), reach(580, 600, 0)].map((v) => +v.toFixed(2))).toEqual([582.89, 642.89, 642.89, 582.89, 580]);
    // 맞대는 상판의 끝은 옆 상판의 앞을 따라 비스듬하다
    expect(topRing(lean!, 585, 2000, [false, false], 600, 0, [], { at: 0, front: 600 }).map((p) => +p[0].toFixed(2))).toEqual([600.01, 2000, 2000, 603.01]);
    expect(framesOf([{ site: { ...site, corners: [freshCorner(), freshCorner()], floor: [] }, wide: 2990 }], 1, 1000)[0]!.guessed).toEqual(['corner', 'floor']);
    // 상판: 뒤는 배부른 데에서 꺾이고, 기둥(500 ~ 700, 깊이 120)만큼 따낸다. 오른쪽 변은 벽을 따라 앞이 3.1 좁다
    expect(topRing(one!, 0, 3000, [false, true], 620, 0, [{ from: 500, to: 700, deep: 120 }]).map((p) => p.map((v) => +v.toFixed(2)))).toEqual([[0, 0], [500, 2], [500, 120], [700, 120], [700, 2.8], [1500, 6], [3000, 0], [2996.9, 620], [0, 620]]);
    // 왼쪽 벽에 붙은 기둥은 귀를 따낸다
    expect(topRing(one!, 0, 2000, [false, false], 620, 0, [{ from: -5, to: 100, deep: 200 }])).toEqual([[0, 200], [100, 200], [100, expect.closeTo(0.4)], [1500, 6], [2000, 4], [2000, 620], [0, 620]]);
  });
});
describe('624차: 배부른 옆 벽', () => {
  const corner = (by: number) => ({ ...freshCorner(), deep: 1000, by });
  const wall = (w: number, by: number, bow: P2[]): Site => ({ ...freshSite(), widths: [0, 2000].map((z) => ({ z, w, l: 0 })), corners: [corner(by), corner(by)], floor: [0, w].map((x) => ({ x, back: 0, front: 0 })), bow: bow.map(([x, out]) => ({ x, out })) });
  const round = (l: readonly (readonly number[])[]): number[][] => l.map((p) => p.map((v) => +v.toFixed(2) + 0));
  it('귀까지 가는 상판의 끝과 장이 놓이는 폭, 필러가 옆 벽이 나온 데를 따라간다. 옆 벽의 어느 끝이 귀인지에 따라 뒤집어 읽는다', () => {
    // 옆 벽은 2,000이고 귀에서 300인 데가 6 나왔다: 귀에서 620이면 6 × 1,380 ÷ 1,700 = 4.87
    const [left] = framesOf([{ site: wall(3000, 0, []), wide: 3000 }, { site: wall(2000, 0, [[0, 0], [1700, 6], [2000, 0]]), wide: 2000 }], 0, 1000);
    const [right] = framesOf([{ site: wall(3000, 0, []), wide: 3000 }, { site: wall(2000, 0, [[0, 0], [300, 6], [2000, 0]]), wide: 2000 }], 1, 1000);
    expect([topRing(left!, 0, 3000, [true, true], 620, 0), topRing(right!, 0, 3000, [true, true], 620, 0)].map(round)).toEqual([[[0, 0], [3000, 0], [3000, 620], [4.87, 620], [6, 300]], [[0, 0], [3000, 0], [2994, 300], [2995.13, 620], [0, 620]]]);
    // 가운데가 가장 나왔으니 두 끝만 보면 안 된다
    expect([rangeOf(left!, 0, 1000, 580, null), rangeOf(right!, 0, 1000, 580, null)]).toEqual([[6, 3000], [0, 2994]]);
    // 앞으로 1,000에 10 들어오는 귀에서는 기움에 더한다: 300에서 3 + 6, 620에서 6.2 + 4.87. 맞은 벽은 기움만
    const [both] = framesOf([{ site: wall(3000, -10, []), wide: 3000 }, { site: wall(2000, -10, [[0, 0], [1700, 6], [2000, 0]]), wide: 2000 }], 0, 1000);
    expect(round(topRing(both!, 0, 3000, [true, true], 620, 0))).toEqual([[0, 0], [3000, 0], [2993.8, 620], [11.07, 620], [9, 299.93]]);
    // 위장이 이 벽에만 있으면 그 필러가 옆 벽에 닿는다: 앞면(300)에서 6 나온 만큼 좁고, 뒤로 갈수록 벽이 물러나 눕혀 켜지 않는다
    const unit = { key: 'a', box: { u0: 40, u1: 640, v0: 0, v1: 300, z0: 1400, z1: 2000 }, face: 300, how: 'hung' as const, low: null, kicked: true };
    const r = fitOf(left!.frame.site!, { least: 10, most: 100, place: 'still', room: 0, inset: 50, sides: true, between: false, top: false, kick: false, trim: false }, [unit], [[0]], 18);
    expect(r.strips.filter((x) => x.kind === 'left').map((x) => [round(x.ring!), x.bevel])).toEqual([[[[40, 1400], [40, 2000], [6, 2000], [6, 1400]], 0]]);
  });
});
describe('623차: 직각이 아닌 귀의 ㄱ자 장', () => {
  const corner = (by: number) => ({ ...freshCorner(), deep: 1000, by });
  const wall = (w: number, right: number): Site => ({ ...freshSite(), widths: [0, 2000].map((z) => ({ z, w, l: 0 })), corners: [corner(0), corner(right)], floor: [0, w].map((x) => ({ x, back: 0, front: 0 })) });
  const round = (l: readonly (readonly number[])[]): number[][] => l.map((p) => p.map((v) => +v.toFixed(1) + 0));
  it('옆 벽의 장 뒤가 벽에서 떨어진 만큼을 재고, 상판의 뒤는 벽을 따라간다. 덮는 판은 그 사이의 쐐기다', () => {
    // 오른쪽 귀가 1000에 50 좁다. 옆 벽 2,000을 직각인 틀에서 보면 X 0의 줄에서 2,000 × √(1 + 0.05²)이고, 벽의 끝은 99.9 들어온다
    const [, two] = framesOf([{ site: wall(3000, -50), wide: 3000 }, { site: null, wide: 2000 }], 1, 1000, true);
    const far = 2000 * Math.hypot(1, 0.05);
    expect([two!.tilt, two!.ends.map((v) => +v.toFixed(3)), +two!.frame.push.toFixed(2)]).toEqual([0, [0, +far.toFixed(3)], 99.88]);
    expect([0, 1000, 1995].map((x) => +behind(two!, x).toFixed(2))).toEqual([99.88, 49.88, 0.13]);
    // 맞은 벽은 옆 벽과 직각이라 틀에서는 앞으로 1000에 50 들어온다: 뒤의 귀는 (1997.5, 99.9), 앞은 700에서 35 좁다
    expect(round(topRing(two!, 0, far, [false, true], 700, 0))).toEqual([[0, 0], [1997.5, 99.9], [far - 35, 700], [0, 700]].map((p) => p.map((v) => +v.toFixed(1))));
    // 3 mm보다 좁은 데는 덮지 않는다: 99.88 − 0.05x = 3
    expect(coverRings(two!, 0, 1995).map(round)).toEqual([[[0, 0], [1937.5, 96.9], [1937.5, 99.9], [0, 99.9]]]);
    expect(coverRings(two!, 1950, 1995)).toEqual([]);
    // 벌어진 귀에서는 먼 쪽이 넓다. 직각이면 빌 데가 없다
    const [, open] = framesOf([{ site: wall(3000, 50), wide: 3000 }, { site: null, wide: 2000 }], 1, 1000, true);
    expect([open!.frame.push, +behind(open!, 1000).toFixed(2)]).toEqual([0, 50]);
    const [, flat] = framesOf([{ site: wall(3000, 0), wide: 3000 }, { site: null, wide: 2000 }], 1, 1000, true);
    expect([flat!.skew, coverRings(flat!, 0, 2000)]).toEqual([undefined, []]);
    // 633차: 벌어진 귀의 먼 끝. 옆 벽의 끝은 (1997.5, −99.9)이고 맞은 벽은 거기서 옆 벽에 직각이라 앞으로 오며 벌어져, 줄(y 0)에서는 2002.5다. 거기까지 선 장의 뒤를 덮는 판은 그 벽을 따라간다
    // 0.05 mm까지는 닿은 것으로 본다: 줄에서 그만큼(1 mm 뒤부터) 벌어진 데에서 꺾인다
    expect(coverRings(open!, 0, open!.ends[1], { at: 1, z: 0 }).map(round)).toEqual([[[60, -3], [1997.6, -99.9], [2002.5, -1], [2002.5, 0], [60, 0]]]);
    // 옆 벽의 가운데가 배불러 그 둘레만 3 mm보다 좁으면 두 장이 된다: 뒤가 10 뜨고 1000에서 9 나온 벽은 10 − 0.009x = 3인 777.8과 1222.2에서 끊긴다
    const [, swollen] = framesOf([{ site: wall(3000, 0), wide: 3000 }, { site: { ...wall(2000, 0), bow: [[0, 0], [1000, 9], [2000, 0]].map(([x, out]) => ({ x: x!, out: out! })) }, wide: 2000 }], 1, 1000, true);
    expect(coverRings({ ...swollen!, frame: { ...swollen!.frame, push: 10 } }, 0, 2000).map((l) => l.map(([x]) => +x.toFixed(1)))).toEqual([[0, 777.8, 777.8, 0], [1222.2, 2000, 2000, 1222.2]]);
  });
});

type Part = readonly [name: string, at: V, size: V];
/** 손잡이가 오른쪽에 달린 왼쪽 문의 장. 앞은 −y, 뒤가 y 560 */
const parts: Part[] = [['옆판', [0, 0, 0], [18, 560, 720]], ['옆판', [582, 0, 0], [18, 560, 720]], ['밑판', [18, 0, 0], [564, 560, 18]], ['윗판', [18, 0, 702], [564, 560, 18]], ['뒤판', [18, 551, 18], [564, 9, 684]], ['문', [2, -20, 2], [596, 18, 716]], ['손잡이', [540, -45, 500], [12, 25, 120]]];
const coat = (n: string): string => (n === '문' ? 'Oak' : n === '손잡이' ? 'Walnut' : 'White');
const keep = (scene: Scene, irons: string[] = []): CabBody => {
  const list = job.sceneToPlates(scene, 'a', scopeOf(scene)).plates as PlateList;
  const tree = readTree(scene)!;
  const names = apartsOf({ scene, tree }, list).map((a) => tree.definitionNames[tree.definition[a.node]!]!);
  const of = (on: boolean): number[] => names.flatMap((n, i) => (irons.includes(n) === on ? [i] : []));
  return keepBody(scene, scopeOf(scene), { own: of(false), irons: of(true).map((i) => [i]), right: [1, 0], front: [0, -1], kits: [] })!;
};
const spots = (scene: Scene, list: PlateList): string[] => { const tree = readTree(scene)!; return apartsOf({ scene, tree }, list).map((a) => { const b = boxOf({ scene }, a); return `${tree.definitionNames[tree.definition[a.node]!]!} ${[...b.min, ...b.max].map((v) => (Math.round(v * 10) / 10 + 0).toFixed(1)).join(' ')}`; }).sort(); };

describe('618차: 지은 ㄱ자 부엌', () => {
  const body = keep(painted(coat, parts), ['손잡이']);
  const site = freshSite();
  const straight = (w: number): Site => ({ ...site, widths: [0, 2000].map((z) => ({ z, w, l: 0 })), corners: [0, 1].map(() => ({ ...freshCorner(), deep: 1000, by: 0 })) as Site['corners'], floor: [0, w].map((x) => ({ x, back: 0, front: 0 })) });
  const ask = (gap: number, more: Partial<RunAsk['items'][number]> = {}): RunAsk => ({
    units: 'mm', cabs: [body], items: [{ cab: 0, at: [30, 100], to: [null, null, null], name: '가', hand: 'left' }, { cab: 0, at: [630, 100], to: [null, null, null], name: '나', hand: 'left' }, { cab: 0, at: [580 + gap, 100], to: [null, null, null], name: '다', wall: 1, hand: 'left', ...more }],
    walls: [{ u: [1, 0], n: [0, -1], o: [0, 0], site: straight(1230), push: 0 }, { u: [0, -1], n: [-1, 0], o: [1230, 0], site: straight(1240 + gap), push: 0 }], corner: { at: 1, ends: [1230, 0], low: { own: 0, ell: null }, high: null },
    spans: [{ from: 0, to: 1230, open: [false, false], row: [0, 1], corner: true, ends: [true, true] }, { from: 580, to: 1240 + gap, open: [false, false], row: [2], corner: true, wall: 1, ends: [false, true] }],
    rules: { ...F, inset: 50, sides: true, between: true, kick: true }, panel: { mat: 'White', thick: 18 }, top: null, names: { left: '왼쪽({0})', right: '오른쪽({0})', between: '사이({0})', kick: '걸레받이({0})', top: '상판', inleft: '귀 필러({0})', inright: '오른쪽 귀 필러({0})' },
  });
  const scope = { parts: [], hidden: 0, meshes: 0, triangles: 0, plates: { label: '{0}', bar: '{0}', guess: false } };
  it('옆 벽의 장은 그 벽에서 방을 보게 돌고, 뒤집은 장은 문과 손잡이까지 거울이다. 귀의 필러와 두 줄의 걸레받이가 맞닿는다', async () => {
    const got = await runPlates(ask(40, { flip: true, hand: 'right' }), 'a.skp', scope, job);
    const made = { units: 'mm', meshes: got.made!.meshes, lines: got.made!.lines, meta: got.made!.meta } as unknown as Scene;
    const put = (x: number): Part[] => parts.map(([n, [a, b, c], s]): Part => [n, [a + x, b - 560, c + 100], s]);
    // 뒤집으면 x가 600 − x, 옆 벽(x 1230)에서는 오른쪽이 −y다: 가로 a는 y −620 − a, 벽에서의 거리 v는 x 1230 − v
    const side = parts.map(([n, [a, b, c], [w, d, t]]): Part => [n, [1230 - 560 + b, -620 - (600 - a), c + 100], [d, w, t]]);
    // 첫 줄의 걸레받이는 옆 줄의 것(앞면 580 − 50)의 뒤까지, 옆 줄의 것은 그 앞에서
    const boards: Part[] = [['왼쪽(가)', [0, -580, 0], [30, 18, 820]], ['귀 필러(다)', [650, -620, 0], [18, 40, 820]], ['오른쪽(다)', [650, -1280, 0], [18, 60, 820]], ['걸레받이(가, 나)', [0, -530, 0], [1230 - 530 + 18, 18, 100]], ['걸레받이(다)', [700, -1280, 0], [18, 750, 100]]];
    const native = painted((n) => coat(n), [...put(30), ...put(630), ...side, ...boards]);
    const want = job.sceneToPlates(native, 'a', scopeOf(native)).plates as PlateList;
    expect(spots(made, got.plates as PlateList)).toEqual(spots(native, want));
    // 손잡이는 철물이라 폭에 들지 않고, 경첩이 있는 쪽이 귀에서 멀다
    expect(got.run!.corners!.filter((x) => !x.blocked).map((x) => [x.high, x.item, x.gap])).toEqual([[false, 2, 40]]);
  });
  it('문을 90° 열어 옆 줄의 손잡이에 닿지 않을 만큼을 재고, 옆 줄에 가린 문을 말한다', async () => {
    const [near, away] = [await runPlates(ask(40), 'a.skp', scope, job), await runPlates(ask(40, { flip: true, hand: 'right' }), 'a.skp', scope, job)];
    // 귀 쪽에 경첩: 연 문은 앞면이 제 폭 안(2)에 서고 손잡이는 25 더 나와 −23이다. 619차: 옆 줄의 손잡이(앞면에서 25)는 이 장의 옆판(폭의 끝)의 높이에 있어, 닫은 채로도 25가 든다. 전에는 문만 보아 옆판을 2 파고들었다
    const own = near.run!.corners!.find((x) => !x.blocked)!;
    expect([+(own.gap + own.by).toFixed(1), own.deg, own.shut]).toEqual([25, null, true]);
    // 경첩이 먼 쪽이면 열 때 귀로 가지 않는다: 닫힌 문의 끝이 옆 줄의 손잡이를 지날 만큼만
    const far = away.run!.corners!.find((x) => !x.blocked)!;
    expect(far.gap + far.by).toBeLessThan(40);
    // 귀까지 간 「나」의 문은 옆 줄(폭 580 + 손잡이 25) 뒤에 있다
    expect(near.run!.corners!.filter((x) => x.blocked).map((x) => x.item)).toEqual([1]);
  });
  it('637차: 귀의 필러는 이 줄의 앞면에 서서 옆 줄의 앞면까지 간다: 손잡이만큼 더 본 데에 깊은 장이 있어도 그렇다', async () => {
    // 「다」의 앞면은 580, 손잡이는 605까지. 첫 줄은 귀에서 600까지가 문 없는 장(앞면 560)이고, 600부터가 문이 있는 장(580)이다
    const open = keep(painted(coat, parts.filter(([n]) => n !== '문' && n !== '손잡이')));
    const base = ask(40);
    const got = await runPlates({ ...base, cabs: [body, open], items: base.items.map((x, k) => (k === 1 ? { ...x, cab: 1, hand: 'none' as never } : x)) }, 'a.skp', scope, job);
    const made = { units: 'mm', meshes: got.made!.meshes, lines: got.made!.lines, meta: got.made!.meta } as unknown as Scene;
    expect(spots(made, got.plates as PlateList).filter((x) => x.startsWith('귀 필러'))).toEqual(['귀 필러(다) 650.0 -620.0 0.0 668.0 -560.0 820.0']);
  });
  it('637차: 통보다 아주 큰 앞판을 단 좁은 서랍장은 여닫이로 보지 않는다: 앞판을 곧게 빼는 만큼만 본다', async () => {
    // 폭 300의 장에 통 [31, 269] × 100과 앞판 296 × 300: 앞판이 통의 2.2배보다 넓다. 손잡이는 앞판에서 25 나왔다: 여닫이로 보면 90° 열 때 그만큼(제 폭 안의 2를 빼고 23) 귀 쪽으로 나온다
    const drawer: Part[] = [['옆판', [0, 0, 0], [18, 560, 340]], ['옆판', [282, 0, 0], [18, 560, 340]], ['밑판', [18, 0, 0], [264, 560, 18]], ['윗판', [18, 0, 322], [264, 560, 18]], ['뒤판', [18, 551, 18], [264, 9, 304]], ['앞판', [2, -20, 20], [296, 18, 300]], ['통옆', [31, -2, 60], [12, 500, 100]], ['통옆', [257, -2, 60], [12, 500, 100]], ['통앞', [43, -2, 60], [214, 12, 100]], ['통뒤', [43, 486, 60], [214, 12, 100]], ['통밑', [43, 10, 70], [214, 476, 6]], ['손잡이', [240, -45, 140], [12, 25, 60]]];
    const own = keep(painted(coat, drawer), ['손잡이']);
    const base = ask(40, { cab: 1 });
    const got = await runPlates({ ...base, cabs: [body, own] }, 'a.skp', scope, job);
    const first = got.run!.corners!.find((x) => !x.blocked)!;
    expect([+(first.gap + first.by).toFixed(1), first.deg, first.guess]).toEqual([0, null, false]);
  });
  it('좌우를 두 번 뒤집으면 처음 것이다. ㄱ자 장은 비운 귀로 알아보고, 뒤집을 수 없는 철물의 이름을 준다', () => {
    expect([mirrorBody(mirrorBody(body)).tris, mirrorBody(mirrorBody(body)).ends, mirrorBody(body).tris]).toEqual([body.tris, body.ends, expect.not.objectContaining(body.tris)]);
    const ell = keep(painted(() => 'White', [['밑', [0, 0, 0], [900, 560, 18]], ['밑 옆', [0, -340, 0], [580, 340, 18]], ['옆', [882, 0, 18], [18, 560, 600]], ['뒤', [0, 551, 18], [882, 9, 600]]]));
    expect([ellOf(ell), ellOf(mirrorBody(ell)), ellOf(body)]).toEqual([{ at: 0, long: 560, side: 580 }, { at: 1, long: 560, side: 580 }, null]);
    // 네모난 손잡이는 좌우가 없고, 세 쪽으로 한 칸씩 꺾인 것은 거울이 다르다
    const bent = painted(() => 'White', [['옆', [0, 0, 0], [18, 500, 700]], ['윗', [18, 0, 682], [500, 500, 18]], ['손잡이', [540, -45, 500], [12, 25, 120]]]);
    const one = keep(bent, ['손잡이']);
    const k = one.nodes.findIndex((n) => n[3] === '손잡이');
    const steps = [[0, 0, 0], [1, 0, 0], [1, 1, 0], [1, 1, 1]].flatMap((p) => p.map((v, c) => v * [30, 20, 10][c]! * 1e4));
    const tris = [...one.tris, ...[0, 1, 2, 0, 1, 3, 0, 2, 3, 1, 2, 3].flatMap((i) => steps.slice(3 * i, 3 * i + 3))];
    const odd: CabBody = { ...one, nodes: [...one.nodes, [0, 0, '좌우 있는 경첩', '']], irons: [[k], [one.nodes.length]], tris: Int32Array.from(tris), faces: Int32Array.from([...one.faces, 0, one.nodes.length, 4]) };
    expect([handedIrons(one), handedIrons(odd)]).toEqual([[], ['좌우 있는 경첩']]);
  });
});

describe('618차: 기둥에서 따내기', () => {
  const scene = painted(() => 'White', [['선반', [0, 0, 400], [800, 300, 18]], ['긴 판', [0, 0, 820], [1200, 600, 30]], ['뒤판', [18, 291, 0], [764, 9, 400]]]);
  const scope = scopeOf(scene);
  const list = job.sceneToPlates(scene, 'a.skp', scope).plates as PlateList;
  const tree = readTree(scene)!;
  const no = (name: string): number => apartsOf({ scene, tree }, list).findIndex((a) => tree.definitionNames[tree.definition[a.node]!] === name);
  const ring = (x0: number, x1: number, y0: number, y1: number): [number, number, number][] => [[x0, y0, 0], [x1, y0, 0], [x1, y1, 0], [x0, y1, 0]];
  it('변의 가운데와 귀를 따낸 윤곽이 도면에 나오고 모서리도 고친다. 둘로 갈라지는 것은 그대로 두고 까닭을 준다', async () => {
    const notches: FitAsk['notches'] = [{ i: no('선반'), ring: ring(200, 300, -900, 80) }, { i: no('선반'), ring: ring(-50, 60, -900, 40) }, { i: no('긴 판'), ring: ring(500, 600, -900, 700) }];
    const out = await job.fittedPlates(scene, 'a.skp', { ...scope, plates: { ...scope.plates, fit: { adds: [], cuts: [], notches } } });
    const l = out.plates as PlateList;
    const loops = l.rows.map((r, row) => [r.names[0], r.size.map((v) => +v.toFixed(1)), out.shapes![row]!.filter((x) => x.layer === 'OUTLINE').map((x) => x.segs.map((s) => (s.kind === 'line' ? Math.round(Math.hypot(s.a[0] - s.b[0], s.a[1] - s.b[1])) : 0)).sort((a, b) => a - b))]);
    expect(loops.find((x) => x[0] === '선반')).toEqual(['선반', [800, 300, 18], [[40, 60, 80, 80, 100, 140, 260, 300, 500, 800]]]);
    expect([loops.find((x) => x[0] === '긴 판'), out.fitted!.whole]).toEqual([['긴 판', [1200, 600, 30], [[600, 600, 1200, 1200]]], [{ notch: 2, why: 'edge' }]]);
    // 선반의 모서리: 둘레 둘과 선 모서리 열. 따낸 데의 처음 모서리는 없다
    const long = (o: { lines: { positions: ArrayLike<number> }[] }): number => o.lines.reduce((m, x) => { for (let k = 0; k < x.positions.length; k += 6) m += Math.hypot(...[0, 1, 2].map((c) => x.positions[k + 3 + c]! - x.positions[k + c]!)); return m; }, 0);
    expect(Math.round(long(out.made! as never) - long(scene as never))).toBe(2 * (2360 - 2200) + (10 - 4) * 18);
  });
  it('633차: 세운 판은 두께의 쪽에서 본 네모로 위에서 따낸다', async () => {
    // 764 × 400 × 9의 뒤판에서 앞에서 보아 200 ~ 500을 위에서 100 깊이로
    const at = (x: number, z: number): [number, number, number] => [x, 291, z];
    const out = await job.fittedPlates(scene, 'a.skp', { ...scope, plates: { ...scope.plates, fit: { adds: [], cuts: [], notches: [{ i: no('뒤판'), n: [0, 1, 0], ring: [at(200, 300), at(500, 300), at(500, 401), at(200, 401)] }] } } });
    const row = (out.plates as PlateList).rows.findIndex((r) => r.names[0] === '뒤판');
    expect([out.fitted!.whole ?? [], out.shapes![row]!.find((x) => x.layer === 'OUTLINE')!.segs.map((s) => (s.kind === 'line' ? Math.round(Math.hypot(s.a[0] - s.b[0], s.a[1] - s.b[1])) : 0)).sort((x, y) => x - y)]).toEqual([[], [100, 100, 182, 282, 300, 400, 400, 764]]);
  });
  it('잰 기둥에 걸린 부품 가운데 누운 판만 따낼 것이고, 세운 판은 걸린다고 준다', () => {
    const site: Site = { ...freshSite(), widths: [0, 2400].map((z) => ({ z, w: 1240, l: 20 })), things: [{ kind: 'post', on: 'back', x: 320, z: 0, w: 100, h: 2400, d: 80 }] };
    const part = (i: number, u0: number, u1: number, v0: number, v1: number, z0: number, z1: number) => ({ i, board: true, box: { u0, u1, v0, v1, z0, z1 } });
    // 왼쪽 벽은 X −20: 기둥은 300 ~ 400, 여유 5
    const [got] = postsIn(site, { dx: 0, dy: 0 }, 5, [part(0, 0, 800, 0, 300, 400, 418), part(1, 18, 782, 0, 9, 0, 400), part(2, 500, 800, 0, 300, 400, 418), part(3, 0, 800, 90, 300, 600, 618)]);
    expect([got!.cut, got!.hits, got!.box.u0, got!.box.u1, got!.box.v1]).toEqual([[0], [1], 295, 405, 85]);
  });
});
