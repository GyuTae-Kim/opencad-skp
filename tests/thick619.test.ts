/** 619차: 판의 두께를 바꾼 가구(src/convert/thick.ts · resize.ts · platesjob.ts sizedPlates). 답은 같은 표(pinned · grooved)에 새 두께를 넣어 처음부터 지은 것이다. 무작위로 지은 장을 견주는 것은 저장소에 넣지 않았다 */
import { describe, expect, it } from 'vitest';
import { apartsOf } from '../src/app/apartmesh';
import type { PlateList, SizeAsk, SizeReport, Thick } from '../src/app/protocol';
import { readTree } from '../src/app/tree';
import { mmPerSceneUnit } from '../src/app/units';
import { openingScope, sizedPlates } from '../src/convert/platesjob';
import { scenePlates } from '../src/convert/plates';
import { skpToScene } from '../src/index';
import { type Drill, drilled } from './mateents';
import { type Bite, board, carved, type P2, spin, T } from './plateents';
import { type Ents, type Model, type V, vffOf } from './twowriters';

type Part = readonly [name: string, at: V, ents: Ents, turn?: number];
type Scene = ReturnType<typeof skpToScene>;
const read = (parts: readonly Part[]): Scene => skpToScene(vffOf({
  defs: parts.map(([name, , ents]) => ({ name, kind: 'component', ents })),
  root: { insts: parts.map(([, at, , deg = 0], def) => ({ kind: 'component', def, m: T(spin(deg), ...at) })) },
  options: [['UnitsOptions', [['LengthUnit', { i32: 2 }]]]],
} as Model), { name: '장.skp', outline: true, extras: true, smooth: true, fine: true });
const scopeOf = (scene: Scene) => ({ ...openingScope(scene), plates: { label: '{0}', bar: '{0}', guess: false } });
/** 부품마다의 꼭짓점(mm, 0.1까지) */
function dots(scene: Scene, list: PlateList): Map<string, string[]> {
  const t = readTree(scene)!;
  const out = new Map<string, Set<string>>();
  for (const a of apartsOf({ scene, tree: t } as never, list)) for (const { item, tris } of a.from) {
    const { positions: P, indices: I, origin: o = [0, 0, 0] } = scene.meshes[item]!;
    const name = t.definitionNames[t.definition[a.node]!]!;
    const l = out.get(name) ?? new Set();
    out.set(name, l);
    for (const k of tris) for (let v = 3 * k; v < 3 * k + 3; v++) l.add([0, 1, 2].map((c) => (Math.round(10 * (P[3 * (I ? I[v]! : v) + c]! + o[c]!) * mmPerSceneUnit(scene.units) + 0.137) / 10 + 0).toFixed(1)).join(' '));
  }
  return new Map([...out].map(([n, l]) => [n, [...l].sort()]));
}
const EVEN = { how: 'even' } as const;
/** picks: 이름의 정규식과 새 두께 */
async function thicken(parts: readonly Part[], picks: [RegExp, number, Thick['keep']?][]): Promise<{ r: SizeReport; names: string[]; points: Map<string, string[]> | null }> {
  const scene = read(parts);
  const scope = scopeOf(scene);
  const t = readTree(scene)!;
  const names = apartsOf({ scene, tree: t } as never, scenePlates(scene, scope)!.list).map((a) => t.definitionNames[t.definition[a.node]!]!);
  const of = (q: RegExp): number[] => names.flatMap((n, i) => (q.test(n) ? [i] : []));
  const size: SizeAsk = { own: of(/^(?!철물)/), irons: of(/^철물/).map((i) => [i]), right: [1, 0], front: [0, -1], to: [null, null, null], split: [EVEN, EVEN, EVEN], parts: {}, groups: {}, kits: [], thick: picks.map(([q, to, keep]) => ({ own: of(q), to, ...(keep ? { keep } : {}) })) };
  const out = await sizedPlates(scene, '장.skp', { ...scope, plates: { ...scope.plates, size } });
  const made = out.sized!.scene && ({ ...scene, ...out.sized!.scene, meta: { ...scene.meta, ...out.sized!.scene.meta } } as Scene);
  return { r: out.sized!, names, points: made ? dots(made, out.plates as PlateList) : null };
}
const fresh = (parts: readonly Part[]): Map<string, string[]> => { const scene = read(parts); return dots(scene, scenePlates(scene, scopeOf(scene))!.list); };

const [W, H, D] = [700, 800, 400];
/** 다보로 맞춘 장: 옆판(경첩의 받침), 밑판 · 윗판 · 선반(다보), 컵이 있는 문. S 세운 판 · F 밑판과 윗판 · K 선반 · G 문의 두께 */
function pinned({ S = 18, F = 18, K = 18, G = 18 } = {}): Part[] {
  const joint = (on: Drill['on'], z: number, depth: number): Drill[] => [60, D - 80].map((y) => ({ on, at: [y, z], r: 4, depth, n: 12 }));
  const side = (on: 'x+' | 'x-'): Ents => drilled([S, D, H], [...[F / 2, 400 + K / 2, H - F / 2].flatMap((z) => joint(on, z, 10)), ...[-16, 16].map((k): Drill => ({ on, at: [37, 150 + k], r: 2.5, depth: 10, n: 12 }))]);
  const flat = (name: string, z: number, t: number): Part => [name, [S, 0, z], drilled([W - 2 * S, D, t], (['x-', 'x+'] as const).flatMap((on) => joint(on, t / 2, 24)))];
  return [['왼옆판', [0, 0, 0], side('x+')], ['오른옆판', [W - S, 0, 0], side('x-')], flat('밑판', 0, F), flat('선반', 400, K), flat('윗판', H - F, F), ['문', [2, -2 - G, 2], drilled([W - 4, G, H - 4], [{ on: 'y+', at: [22.5, 148], r: 17.5, depth: 12 }])]];
}
/** 홈으로 맞춘 장: 옆판의 선반의 홈(뒤까지 켬)과 뒤판의 홈, 거기 든 선반과 뒤판. B 뒤판의 두께 */
function grooved({ S = 18, K = 18, B = 6 } = {}): Part[] {
  const cut = (left: boolean, y0: number, y1: number, z0: number, z1: number): Bite => (left ? [S - 6, y0, z0, S + 1, y1, z1] : [-1, y0, z0, 6, y1, z1]);
  const side = (left: boolean): Ents => carved([S, D, H], [cut(left, 20, D + 1, 400, 400 + K), cut(left, D - 16 - B, D - 16, -1, H + 1)]);
  const wide = W - 2 * S + 12;
  return [['왼옆판', [0, 0, 0], side(true)], ['오른옆판', [W - S, 0, 0], side(false)], ['선반', [S - 6, 20, 400], carved([wide, D - 36 - B, K], [])], ['뒤판', [S - 6, D - 16 - B, 0], carved([wide, B, H], [])]];
}

describe('619차: 판의 두께를 바꾼다', () => {
  it('옆판과 밑판, 선반, 문의 두께를 바꾸면 이웃 판의 폭과 홈의 너비, 다보의 자리까지 처음부터 그렇게 지은 것과 같다. 문이 덮는 폭이 달라진 것을 말한다', async () => {
    const all = await thicken(pinned(), [[/옆판|밑판|윗판|선반/, 22], [/문/, 20]]);
    expect([all.r.stops, all.r.worse, all.r.size.map(Math.round), all.r.now.map(Math.round)]).toEqual([[], [], [W, D + 20, H], [W, D + 22, H]]);
    expect(all.points).toEqual(fresh(pinned({ S: 22, F: 22, K: 22, G: 20 })));
    expect([all.r.thick!.map((x) => `${all.names[x.i]} ${x.keep}`).sort(), all.r.lids!.map((x) => [all.names[x.i], all.names[x.by], x.more])]).toEqual([['문 hi', '밑판 lo', '선반 lo', '오른옆판 hi', '왼옆판 lo', '윗판 hi'], [['문', '왼옆판', 4]]]);
    // 하나만: 선반의 홈은 넓어지고 나머지는 그대로다
    const one = await thicken(grooved(), [[/선반/, 25]]);
    expect(one.points).toEqual(fresh(grooved({ K: 25 })));
  });
  it('선반 받침과 따로 그린 다보는 줄거나 늘지 않고 옆판의 면과 선반의 구멍을 따라 통째로 옮긴다', async () => {
    const whole = (S = 18, K = 18): Part[] => [...pinned({ S, K }), ['받침', [S, 60, 395], carved([8, 5, 5], [])], ['다보', [S - 10, 57.3, 400 + K / 2 - 2.7], carved([34, 5.4, 5.4], [])]];
    const got = await thicken(whole(), [[/옆판/, 22], [/선반/, 25]]);
    expect([got.r.stops, got.r.worse, got.points]).toEqual([[], [], fresh(whole(22, 25))]);
  });
  it('뒤판은 고른 면을 두고 두꺼워진다. 뒷면을 두면 앞에 닿은 판들이 짧아진다. 얇아진 판을 홈이 뚫으면 짓지 않는다', async () => {
    const back = await thicken(grooved(), [[/뒤판/, 9, 'hi']]);
    expect(back.points).toEqual(fresh(grooved({ B: 9 })));
    const thin = await thicken(grooved(), [[/옆판/, 6]]);
    expect([thin.points, [...new Set(thin.r.stops.map((s) => `${s.why} ${thin.names[s.i!]}`))]]).toEqual([null, ['out 왼옆판', 'out 오른옆판']]);
  });
  it('두 쪽에 닿은 봉은 남는 만큼을 말하고, 레일 너머의 서랍 옆판도 따라간다. 비스듬한 판과 마이터는 짓지 않고 말한다', async () => {
    const box = (name: string, at: V, s: V, deg = 0): Part => [name, at, carved(s, []), deg];
    const rail = [box('왼', [0, 0, 0], [18, D, 700]), box('오른', [582, 0, 0], [18, D, 700]), box('철물봉', [18, 100, 600], [564, 25, 25]), box('통왼', [31, 0, 100], [12, 380, 120]), box('통오른', [557, 0, 100], [12, 380, 120]), box('통밑', [43, 0, 100], [514, 380, 12])];
    const got = await thicken(rail, [[/^왼$|^오른$/, 25]]);
    const x = (name: string): number[] => { const l = got.points!.get(name)!.map((p) => +p.split(' ')[0]!); return [Math.min(...l), Math.max(...l)].map((v) => +v.toFixed(0)); };
    expect([got.r.stops, x('통왼'), x('통오른'), x('통밑'), got.r.short.map((s) => [got.names[s.own[0]!], Math.round(s.by)])]).toEqual([[], [38, 50], [550, 562], [50, 550], [['철물봉', -14]]]);
    const whys = async (part: Part): Promise<string[]> => (await thicken([box('왼', [0, 0, 0], [18, D, 700]), box('오른', [582, 0, 0], [18, D, 700]), part], [[/판/, 25]])).r.stops.map((s) => s.why);
    // 45°로 켠 끝: 옆에서 본 사다리꼴을 두께 방향으로 눕힌다
    const wedge: P2[] = [[0, 0], [400, 0], [382, 18], [0, 18]];
    const mitred: Part = ['마이터 판', [18, 0, 300], { ...board(wedge, 300, []) }];
    expect([await whys(box('비스듬한 판', [60, 60, 300], [480, 18, 200], 20)), await whys(mitred)]).toEqual([['tilt'], ['miter']]);
  });
});
