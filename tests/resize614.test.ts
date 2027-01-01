/** 614차: 치수를 바꾼 가구의 셈(src/convert/resize.ts · fill.ts · platesjob.ts sizedPlates). 화면은 tests/app/resizeview614.test.ts. 가구는 표(cab)에서 짓고, 새 크기의 답은 같은 표에 새 크기를 넣어 다시 지은 것이다 */
import { describe, expect, it } from 'vitest';
import { apartsOf } from '../src/app/apartmesh';
import type { PlateList, SizeAsk, SizeReport } from '../src/app/protocol';
import { besideOf } from '../src/app/sizestore';
import { readTree } from '../src/app/tree';
import { mmPerSceneUnit } from '../src/app/units';
import { fillLoops } from '../src/convert/fill';
import { nestSteps } from '../src/convert/nest';
import { openingScope, sizedPlates } from '../src/convert/platesjob';
import { scenePlates } from '../src/convert/plates';
import { skpToScene } from '../src/index';
import { type Drill, drilled, moved } from './mateents';
import { board, carved, type P2, spin, T } from './plateents';
import { type Ents, type Model, type V, vffOf } from './twowriters';

type Part = readonly [name: string, at: V, ents: Ents, turn?: number];
type Scene = ReturnType<typeof skpToScene>;
const read = (parts: readonly Part[]): Scene => skpToScene(vffOf({
  defs: parts.map(([name, , ents]) => ({ name, kind: 'component', ents })),
  root: { insts: parts.map(([, at, , deg = 0], def) => ({ kind: 'component', def, m: T(spin(deg), ...at) })) },
  options: [['UnitsOptions', [['LengthUnit', { i32: 2 }]]]],
} as Model), { name: '장.skp', outline: true, extras: true, smooth: true, fine: true });
const named = (scene: Scene, list: PlateList): string[] => { const t = readTree(scene)!; return apartsOf({ scene, tree: t } as never, list).map((a) => t.definitionNames[t.definition[a.node]!]!); };
const EVEN = { how: 'even' } as const;
const scopeOf = (scene: Scene) => ({ ...openingScope(scene), plates: { label: '{0}', bar: '{0}', guess: false } });
/** 이름이 「철물」로 시작하는 것은 철물이다 */
async function size(parts: readonly Part[], to: SizeAsk['to'], more: Partial<SizeAsk> = {}): Promise<{ r: SizeReport; list: PlateList; names: string[]; points: Map<string, string[]> | null }> {
  const scene = read(parts);
  const scope = scopeOf(scene);
  const names = named(scene, scenePlates(scene, scope)!.list);
  const iron = names.flatMap((n, i) => (n.startsWith('철물') ? [i] : []));
  const out = await sizedPlates(scene, '장.skp', { ...scope, plates: { ...scope.plates, size: { own: names.flatMap((_, i) => (iron.includes(i) ? [] : [i])), irons: iron.map((i) => [i]), right: [1, 0], front: [0, -1], to, split: [EVEN, EVEN, EVEN], parts: {}, groups: {}, kits: [], ...more } } });
  const list = out.plates as PlateList;
  const made = out.sized!.scene && ({ ...scene, ...out.sized!.scene, meta: { ...scene.meta, ...out.sized!.scene.meta } } as Scene);
  return { r: out.sized!, list, names, points: made ? dots(made, list) : null };
}
/** 부품마다의 꼭짓점(mm, 0.1까지). 깊이는 뒤를 맞춘다 */
function dots(scene: Scene, list: PlateList): Map<string, string[]> {
  const t = readTree(scene)!;
  const out = new Map<string, V[]>();
  for (const a of apartsOf({ scene, tree: t } as never, list)) for (const { item, tris } of a.from) {
    const { positions: P, indices: I, origin: o = [0, 0, 0] } = scene.meshes[item]!;
    const name = t.definitionNames[t.definition[a.node]!]!;
    const l = out.get(name) ?? [];
    out.set(name, l);
    for (const k of tris) for (let v = 3 * k; v < 3 * k + 3; v++) l.push([0, 1, 2].map((c) => (P[3 * (I ? I[v]! : v) + c]! + o[c]!) * mmPerSceneUnit(scene.units)) as V);
  }
  return new Map([...out].map(([n, l]) => [n, [...new Set(l.map((p) => p.map((v) => (Math.round(10 * v + 0.137) / 10 + 0).toFixed(1)).join(' ')))].sort()]));
}
const fresh = (parts: readonly Part[]): Map<string, string[]> => { const scene = read(parts); return dots(scene, scenePlates(scene, scopeOf(scene))!.list); };

const D = 400;
/** 옆판 둘(경첩의 받침 · 다보 줄 · 고정 선반의 다보), 밑판과 윗판(뒤판의 홈과 다보), 홈에 든 뒤판, 고정 선반, 문 두 짝(컵과 나사 · 뚫린 손잡이 구멍 둘). shelf: 선반의 밑, pins: 다보의 수 */
function cab(W: number, H: number, shelf: number, pins = 4): Part[] {
  const [w, bay] = [(W - 7) / 2, W - 36];
  const joint = (on: Drill['on'], z: number, at = 0, depth = 9): Drill[] => [50, D / 2, D - 50].map((y) => ({ on, at: [y, z - at], r: 4, depth, n: 12 }));
  const side = (left: boolean): Ents => {
    const on = left ? 'x+' : 'x-';
    return drilled([18, D, H], [...[9, shelf + 9, H - 9].flatMap((z) => joint(on, z)), ...[100, H - 100].flatMap((z) => [-16, 16].map((k): Drill => ({ on, at: [37, z + k], r: 2.5, depth: 11, n: 12 }))), ...Array.from({ length: pins }, (_, k): Drill => ({ on, at: [80, 180 + 32 * k], r: 2.5, depth: 7, n: 12 }))]);
  };
  const flat = (): Ents => drilled([bay, D, 18], (['x-', 'x+'] as const).flatMap((on) => joint(on, 9, 0, 20)));
  const door = (left: boolean): Ents => {
    const x = (v: number): number => (left ? v : w - v);
    return drilled([w, 18, H - 4], [...[98, H - 102].flatMap((z): Drill[] => [{ on: 'y+', at: [x(22.5), z], r: 17.5, depth: 12 }, ...[-22.5, 22.5].map((k): Drill => ({ on: 'y+', at: [x(32), z + k], r: 1.5, depth: 10, n: 12 }))]), ...[-64, 64].map((k): Drill => ({ on: 'y-', at: [x(w - 40), (H - 4) / 2 + k], r: 2.5, n: 12 }))]);
  };
  return [
    ['왼옆판', [0, 0, 0], side(true)], ['오른옆판', [W - 18, 0, 0], side(false)], ['밑판', [18, 0, 0], flat()], ['윗판', [18, 0, H - 18], flat()], ['선반', [18, 0, shelf], flat()],
    ['뒤판', [0, D, 0], carved([W, 6, H], [])], ['왼문', [2, -20, 2], door(true)], ['오른문', [W / 2 + 1.5, -20, 2], door(false)],
  ];
}
const widths = (r: SizeReport, names: readonly string[], c: 0 | 1 | 2): Record<string, string> => Object.fromEntries(r.boxes!.map((b) => [names[b.i]!, `${b.was[c]!.toFixed(1)} → ${b.now[c]!.toFixed(1)}`]));

describe('614차: 가구의 치수를 바꾼다', () => {
  it('폭과 높이를 바꾸면 같은 표에서 새로 지은 가구와 꼭짓점이 모두 같다: 틈과 두께, 컵과 받침, 손잡이의 간격, 선반의 다보까지. 선반만 옮겨도 다보가 따라간다', async () => {
    const parts = cab(700, 800, 500);
    const wide = await size(parts, [800, null, 920], { split: [EVEN, EVEN, { how: 'own', grow: [70, 50] }] });
    expect([wide.r.stops, wide.r.worse, wide.r.size.map(Math.round), wide.r.now.map(Math.round), wide.r.axes.map((x) => x.spans.map((s) => [s.lo, s.hi, s.grow].map((v) => +v.toFixed(1))))]).toEqual([[], [], [700, 426, 800], [800, 426, 920], [[[18, 348.5, 50], [351.5, 682, 50]], [[18, 500, 70], [518, 782, 50]]]]);
    expect(wide.points).toEqual(fresh(cab(800, 920, 570)));
    const moved = await size(parts, [null, null, 800], { split: [EVEN, EVEN, { how: 'own', grow: [30, -30] }] });
    expect(moved.points).toEqual(fresh(cab(700, 800, 530)));
    // 부품은 새 크기로 다시 읽힌다
    expect(wide.list.rows.map((x) => `${x.names[0]} ${x.size.map((v) => +v.toFixed(1)).join('×')}`)).toEqual(expect.arrayContaining(['뒤판 920×800×6', '왼문 916×396.5×18', '밑판 764×400×18']));
  });
  it('다보 줄은 간격을 지키고, 고르면 늘어난 만큼 더하거나 뺀다. 늘리지 않기로 한 부품은 고른 끝에 둔다. 한 칸만 늘릴 수도 있다', async () => {
    const parts = cab(700, 800, 500);
    const first = await size(parts, [null, null, 900], { split: [EVEN, EVEN, { how: 'one', k: 0 }] });
    const run = first.r.groups.filter((g) => g.run);
    expect(run.map((g) => [first.names[g.i], g.run, g.rule, g.by, g.at.map((v) => +v.toFixed(1))])).toEqual(['왼옆판', '오른옆판'].map((n) => [n, { pitch: 32, n: 4 }, 'lo', 0, [177.5, 521.5]]));
    const fill = Object.fromEntries(run.map((g) => [g.key, 'fill' as const]));
    const more = await size(parts, [null, null, 900], { split: [EVEN, EVEN, { how: 'one', k: 0 }], groups: fill });
    expect(more.points).toEqual(fresh(cab(700, 900, 600, 7)));
    const less = await size(parts, [null, null, 750], { split: [EVEN, EVEN, { how: 'one', k: 1 }], groups: fill });
    expect([less.r.stops, less.points]).toEqual([[], fresh(cab(700, 750, 500, 2))]);
    const row = first.r.parts.find((p) => first.names[p.i] === '뒤판')!.row;
    const held = await size(parts, [800, null, null], { parts: { [`0 ${row}`]: 'lo' }, split: [{ how: 'one', k: 1 }, EVEN, EVEN] });
    expect(widths(held.r, held.names, 0)).toMatchObject({ 뒤판: '700.0 → 700.0', 왼문: '346.5 → 346.5', 오른문: '346.5 → 446.5', 밑판: '664.0 → 764.0', 왼옆판: '18.0 → 18.0' });
  });
  it('경계가 다른 문 둘과 서랍 앞판 셋이 저마다 고르게 늘고, 다리와 물러난 걸레받이는 그대로다. 긴 철물은 늘리지 않고 모자란 만큼을 말한다', async () => {
    const box = (name: string, at: V, s: V): Part => [name, at, carved(s, [])];
    const parts = [box('왼옆판', [0, 0, 0], [18, D, 900]), box('오른옆판', [1182, 0, 0], [18, D, 900]), box('밑판', [18, 0, 60], [1164, D, 18]), box('걸레받이', [18, 40, 0], [1164, 18, 60]), ...[0, 1, 2].map((k) => box('앞판', [2 + 399.33 * k, -20, 80], [397.33, 18, 200])), ...[0, 1].map((k) => box('문', [2 + 599.5 * k, -20, 283], [597, 18, 600])), box('철물봉', [18, 200, 800], [1164, 24, 24])];
    const { r, names } = await size(parts, [1500, null, null]);
    expect([r.stops, r.boxes!.filter((b) => ['앞판', '문'].includes(names[b.i]!)).map((b) => `${names[b.i]} ${(b.now[0] - b.was[0]).toFixed(1)}`)]).toEqual([[], ['문 150.0', '문 150.0', '앞판 100.0', '앞판 100.0', '앞판 100.0']]);
    expect(r.short.map((x) => [x.own.map((i) => names[i]), x.axis, Math.round(x.by)])).toEqual([[['철물봉'], 0, 300]]);
    const deep = await size(parts, [null, 480, null]);
    expect(widths(deep.r, deep.names, 1)).toMatchObject({ 걸레받이: '18.0 → 18.0', 밑판: '400.0 → 460.0', 문: '18.0 → 18.0' });
  });
  it('개수대 자리와 앞을 따낸 자리는 크기를 지킨다. 다보에 얹은 선반이 구멍과 어긋나게 되면 얼마인지 말하고, 1 mm 띄운 선반을 떨어졌다고 하지 않는다', async () => {
    const box = (name: string, at: V, s: V, bites: Parameters<typeof carved>[1] = []): Part => [name, at, carved(s, bites)];
    const [L, R] = [box('왼', [0, 0, 0], [18, D, 700]), box('오른', [582, 0, 0], [18, D, 700])];
    const cut = async (part: Part): Promise<unknown[]> => { const got = await size([L, R, part], [750, null, null]); const x = [...new Set(got.points!.get(part[0])!.map((p) => +p.split(' ')[0]!))].sort((a, b) => a - b); return [x.length, +((x[2]! - x[1]!) / 1).toFixed(0), got.r.opened, got.r.worse]; };
    const same = async (part: Part): Promise<number> => { const { points } = await size([L, R, part], [600.2, null, null]); const x = [...new Set(points!.get(part[0])!.map((p) => +p.split(' ')[0]!))].sort((a, b) => a - b); return +(x[2]! - x[1]!).toFixed(0); };
    const parts = [box('상판', [0, 0, 700], [600, D, 18], [[150, 80, -1, 450, 320, 19]]), box('띠', [18, 0, 600], [564, 100, 18], [[232, -1, -1, 332, 40, 19]])];
    expect([await cut(parts[0]!), await cut(parts[1]!)]).toEqual([[4, await same(parts[0]!), [], []], [4, await same(parts[1]!), [], []]]);
    const pins = (x: number, on: 'x+' | 'x-'): Part => [x ? '오른' : '왼', [x, 0, 0], drilled([18, D, 900], Array.from({ length: 9 }, (_, k) => [50, 350].map((y): Drill => ({ on, at: [y, 300 + 32 * k], r: 2.5, depth: 11, n: 12 }))).flat())];
    const rack = [pins(0, 'x+'), pins(582, 'x-'), box('밑', [18, 0, 0], [564, D, 18]), box('위', [18, 0, 882], [564, D, 18]), box('선반', [19, 0, 430.5], [562, 380, 18])];
    const [off, on] = [await size(rack, [null, null, 1000]), await size(rack, [null, null, 964], { split: [EVEN, EVEN, { how: 'own', grow: [32, 32] }] })];
    expect([off.r.perched.map((x) => [off.names[x.i], +x.by.toFixed(1)]), off.r.worse.filter((x) => x.why === 'apart'), on.r.perched, on.r.worse]).toEqual([[['선반', -14]], [], [], []]);
  });
  it('지킬 수 없으면 짓지 않고 까닭을 부품과 함께 말한다', async () => {
    const box = (name: string, at: V, s: V, deg = 0): Part => [name, at, carved(s, []), deg];
    const [L, R] = [box('왼', [0, 0, 0], [18, D, 700]), box('오른', [582, 0, 0], [18, D, 700])];
    const round: P2[] = Array.from({ length: 48 }, (_, k): P2 => [300 + 300 * Math.cos((Math.PI * k) / 24), 200 + 190 * Math.sin((Math.PI * k) / 24)]);
    const holes = (...z: number[]): Part => ['문', [2, -20, 2], drilled([596, 18, 696], z.map((v): Drill => ({ on: 'y+', at: [60, v], r: 17.5, depth: 12 })))];
    const whys = async (parts: Part[], to: SizeAsk['to'], more: Partial<SizeAsk> = {}): Promise<string[]> => { const { r, names, points } = await size(parts, to, more); expect(points).toBeNull(); return r.stops.map((s) => `${s.why}${s.i === undefined ? '' : ` ${names[s.i]}`}`); };
    const pull: Part = ['철물손잡이', [150, -50, 300], carved([300, 30, 12], [[20, -1, -1, 280, 20, 13]])];
    const plain = (await size([L, R, holes(60, 636)], [null, null, 650])).r;
    const far = Object.fromEntries(plain.groups.map((g) => [g.key, g.at[0] > 300 ? 'lo' as const : g.rule as 'lo']));
    expect([
      await whys([L], [100, null, null]), await whys([L, R], [30, null, null]), await whys([L, R, holes(60, 636), pull], [280, null, null]), await whys([L, R, holes(200, 496)], [null, null, 430]), await whys([L, R, holes(60, 636)], [null, null, 600], { groups: far }),
      await whys([L, R, box('비스듬', [60, 60, 300], [480, 200, 18], 20)], [700, null, null]), await whys([L, R, ['둥근 판', [0, 0, 700], board(round, 18, [])]], [700, null, null]),
    ]).toEqual([['room'], ['span'], ['iron 문'], ['hit 문'], ['out 문'], ['skew 비스듬'], ['dense 둥근 판']]);
  });
  // 615차: 앞 차수의 시험에 없던 까닭 넷. 뒤의 것은 같은 가구를 탈 없이 바꾸는 크기다
  it('판이 사라지거나, 면이 휘거나, 호가 갈라지거나, 다시 읽은 것이 달라지면 짓지 않는다. 서로 닿게 된 홈은 겹친다고 말한다', async () => {
    const box = (name: string, at: V, s: V, bites: Parameters<typeof carved>[1] = []): Part => [name, at, carved(s, bites)];
    const sides = [box('왼', [0, 0, 0], [18, D, 700]), box('오른', [582, 0, 0], [18, D, 700])];
    // 뒤로 갈수록 깊어지는 상판의 기운 변에 난 구멍: 폭이 늘면 변의 기울기가 달라진다
    const slant: Part = ['기운 상판', [18, 0, 400], moved(drilled([564, 200, 18], [{ on: 'y+', at: [150, 9], r: 4, depth: 20, n: 12 }]), ([x, y, z]) => [x, y + ((x / 6) * y) / 200, z])];
    // 한쪽이 반원인 판: 호의 점들이 저마다 다른 끝을 따라간다
    const flat = board([[0, 0], [600, 0], ...Array.from({ length: 13 }, (_, k): P2 => [300 + 300 * Math.cos((Math.PI * k) / 12), 150 + 200 * Math.sin((Math.PI * k) / 12)])], 18, []);
    const bow = (a: number, b: number): boolean => [a, b].every((i) => flat.pts![i]![1] * 25.4 > 149.9) && flat.pts![a]![2] === flat.pts![b]![2] && Math.abs(a - b) < 9;
    const arch: Part = ['둥근 선반', [0, 0, 700], { ...flat, edge: (a, b) => (bow(a, b) ? { arc: flat.pts![a]![2] > 0 ? 1 : 0 } : {}), arcs: [0, 1].map(() => ({ center: [0, 0, 0] as V, normal: [0, 0, 1] as V, xaxis: [1, 0, 0] as V, start: 0, end: 1 })) }];
    // 80에서 40이 되면 두께 30의 판이 아니라 각재다
    const strip = [box('쫄대', [18, 40, 0], [564, 30, 80]), box('위', [18, 0, 682], [564, D, 18])];
    const groove = (z0: number, z1: number, w0: number, w1: number): Part => box('밑판', [18, 0, 0], [564, D, 18], [[50, 100, z0, 100, 200, z1], [464, 100, w0, 514, 200, w1]]);
    const low = { split: [EVEN, EVEN, { how: 'one', k: 0 }] } satisfies Partial<SizeAsk>;
    const got: string[] = [];
    for (const [part, to, fine, more] of [
      [[box('선반', [18, 0, 300], [564, D, 18])], [30, null, null], [300, null, null]], [[slant], [700, null, null], [null, null, 760]], [[arch], [700, null, null], [null, null, 800]], [strip, [null, null, 660], [null, null, 690], low],
      [[groove(10, 19, 10, 19)], [236, null, null], [237, null, null]], [[groove(9, 19, -1, 9)], [220, null, null], [300, null, null]],
    ] as [Part[], SizeAsk['to'], SizeAsk['to'], Partial<SizeAsk>?][]) for (const [k, x] of [to, fine].entries()) { const { r, names, points } = await size([...sides, ...part], x, more); got.push(`${k ? '탈 없음 ' : ''}${r.stops.map((s) => `${s.why}${s.i === undefined ? '' : ` ${names[s.i]}`}`).join(', ')}${points ? '지음' : ''}`); }
    expect(got).toEqual(['span, part 선반', 'bend 기운 상판', 'curve 둥근 선반', 'lost 쫄대', 'hit 밑판', 'hit 밑판'].flatMap((x) => [x, '탈 없음 지음']));
  });
  it('긴 쪽이 바뀐 문은 처음의 결을 지켜 앉힌다. 크기가 같아도 결이 다른 판과 한 줄로 묶지 않는다', async () => {
    const box = (name: string, at: V, s: V): Part => [name, at, carved(s, [])];
    const { r, names, list } = await size([box('왼', [0, 0, 0], [18, D, 700]), box('오른', [582, 0, 0], [18, D, 700]), box('문', [2, -20, 2], [596, 18, 696]), box('날개', [0, -900, 0], [18, 796, 696])], [800, null, null]);
    expect([r.stops, r.flips.map((i) => names[i]), list.rows.map((x) => [x.names.join(), ...x.size.slice(0, 2).map(Math.round), x.count, !!x.cross])]).toEqual([[], ['문'], expect.arrayContaining([['문', 796, 696, 1, true], ['날개', 796, 696, 1, false]])]);
    const run = <T,>(g: Generator<void, T>): T => { for (;;) { const x = g.next(); if (x.done) return x.value; } };
    const lay = (width: number, turn: boolean): unknown[] => { const plan = run(nestSteps(list.rows, { length: 2440, width, kerf: 4, trim: 10, turn }, new Map(), new Map([[list.rows.findIndex((x) => x.cross), 'cross']]))); const on = (n: string): unknown[] => plan.groups.flatMap((g) => g.sheets.flatMap((s) => s.pieces)).filter((p) => list.rows[p.row]!.names[0] === n).map((p) => [Math.round(p.dx), Math.round(p.dy), p.turned]); return [on('문'), on('날개'), plan.left.map((x) => [list.rows[x.row]!.names[0], x.why])]; };
    // 원판의 길이가 결이다: 문은 처음에 높이던 696이 결 방향으로 간다. 폭이 750인 원판에는 돌려야만 들지만 결을 지켜야 한다
    expect([lay(1220, false), lay(750, false)]).toEqual([[[[696, 796, true]], [[796, 696, false]], []], [[], [[796, 696, false]], [['문', 'grain']]]]);
    expect(lay(1220, true)[0]).toEqual([[696, 796, true]]);
  });
  it('다보에 얹은 선반을 고르면 가까운 구멍에 맞추고, 맞춘 높이를 말한다. 받친 다보는 늘 선반과 함께 간다', async () => {
    const box = (name: string, at: V, s: V): Part => [name, at, carved(s, [])];
    const pins = (x: number, on: 'x+' | 'x-'): Part => [x ? '오른' : '왼', [x, 0, 0], drilled([18, D, 900], Array.from({ length: 9 }, (_, k) => [50, 350].map((y): Drill => ({ on, at: [y, 300 + 32 * k], r: 2.5, depth: 11, n: 12 }))).flat())];
    const rack = [pins(0, 'x+'), pins(582, 'x-'), box('밑', [18, 0, 0], [564, D, 18]), box('위', [18, 0, 882], [564, D, 18]), box('선반', [19, 0, 430.5], [562, 380, 18]), ...[8, 570].flatMap((x) => [48, 348].map((y): Part => box(`철물다보${x}${y}`, [x, y, 426], [22, 4, 4.5])))];
    const to: SizeAsk['to'] = [null, null, 1000];
    const off = await size(rack, to);
    const [shelf] = off.r.perched;
    // 구멍은 300 + 32k, 선반의 밑은 구멍의 가운데에서 2.5 위: 480.5는 494.5로
    expect([off.r.perched.map((x) => [off.names[x.i], +x.by.toFixed(1), +x.at!.toFixed(1), x.done]), off.r.worse.length]).toEqual([[['선반', -14, 494.5, undefined]], 1]);
    const on = await size(rack, to, { snap: [shelf!.i] });
    expect([on.r.perched.map((x) => [on.names[x.i], +x.by.toFixed(1), +x.at!.toFixed(1), x.done]), on.r.worse]).toEqual([[['선반', -14, 494.5, true]], []]);
    const low = ({ points }: typeof on, n: string): number => Math.min(...points!.get(n)!.map((p) => +p.split(' ')[2]!));
    for (const [x, z] of [[off, 480.5], [on, 494.5]] as const) expect(['선반', '철물다보848', '철물다보570348'].map((n) => low(x, n))).toEqual([z, z - 4.5, z - 4.5]);
  });
  it('구멍이 많은 면과 파인 면을 모두 채우고, 엇갈린 고리는 채우지 않는다', () => {
    const pts: P2[] = [];
    const loop = (l: P2[]): number[] => l.map((p) => pts.push(p) - 1);
    const ring = (x: number, y: number, r: number): number[] => loop(Array.from({ length: 16 }, (_, k): P2 => [x + r * Math.cos((Math.PI * k) / 8), y - r * Math.sin((Math.PI * k) / 8)]));
    const loops = [loop([[60, 0], [800, 0], [800, 300], [420, 300], [420, 250], [400, 250], [400, 300], [0, 300], [0, 80], [60, 80]]), ...Array.from({ length: 9 }, (_, k) => ring(100 + 32 * k, 150, 2.5)), ring(600, 150, 40)];
    const tri = fillLoops(loops, (i) => pts[i]!)!;
    // 안의 변은 두 삼각형이 맞은편으로 한 번씩, 고리의 변만 하나 남는다
    const edges = new Set(tri.map((v, k) => `${v} ${tri[k % 3 === 2 ? k - 2 : k + 1]}`));
    expect([[...edges].filter((e) => !edges.has(e.split(' ').reverse().join(' '))).length, edges.size === tri.length]).toEqual([loops.flat().length, true]);
    expect(fillLoops([loops[0]!, ring(2, 40, 10)], (i) => pts[i]!)).toBeNull();
  });
});

describe('620차: 두 쪽에서 판 구멍', () => {
  const pair = (y: number, z: number, depth = 11): Drill[] => [{ on: 'x+', at: [37, 300], r: 2.5, depth, n: 24 }, { on: 'x-', at: [y, z], r: 2, depth: 9, n: 24 }];
  it('반대쪽에서 판 두 둥근 구멍은 두른 네모가 아니라 원으로 견준다: 5.0 떨어지면 짓고, 4.2면 짓지 않는다', async () => {
    // 위의 구멍은 위 끝에서의 거리를 지키므로 줄인 만큼 내려온다: (3, 4)와 (3, 3)
    const go = async (h: number): Promise<string[]> => (await size([['판', [0, 0, 0], drilled([18, 400, 700], pair(40, 420))]], [null, null, h])).r.stops.map((s) => s.why);
    expect([await go(584), await go(583)]).toEqual([[], ['hit']]);
    // 앞뒤로 먼저 겹쳐 있던 것도 본다: 네모끼리는 처음부터 겹치지만 원은 5.7 떨어져 있었다
    const near = async (h: number): Promise<string[]> => (await size([['판', [0, 0, 0], drilled([18, 400, 700], [{ on: 'x+', at: [37, 347], r: 3, depth: 11, n: 24 }, { on: 'x-', at: [41, 351], r: 2.5, depth: 9, n: 24 }])]], [null, null, h])).r.stops.map((s) => s.why);
    expect([await near(701), await near(697)]).toEqual([[], ['hit']]);
  });
  it('같은 자리에 두 쪽에서 판 막힌 구멍이 판 속에서 지나치면 뚫린 구멍이다. 전에는 구멍이 없는 판이거나 판이 아니라고 했다', () => {
    const told = (drills: Drill[]): unknown => { const scene = read([['칸막이', [0, 0, 0], drilled([18, 450, 340], drills), 30]]); const { rows, other } = scenePlates(scene, scopeOf(scene))!.list; return rows.length ? [rows[0]!.holes, rows[0]!.depths, !!rows[0]!.side] : other.map((x) => x.why); };
    const two = (r: number, depth: number, n = [24, 24]): Drill[] => (['x+', 'x-'] as const).map((on, k) => ({ on, at: [60, 100], r, depth, n: n[k]! }));
    expect([told(two(2.5, 11)), told(two(17.5, 12.5)), told(two(2.5, 7))]).toEqual([[1, [], false], [1, [], false], [0, [7], false]]);
    // 자리가 다르거나 크기가 다른 둘은 하나로 보지 않고, 모르는 구멍이 있다고 말한다
    expect((told([two(2.5, 11)[0]!, two(4, 11)[1]!]) as unknown[])[2]).toBe(true);
  });
  it('625차: 틀로 기억한 레일은 깊이를 바꿔도 앞에서의 거리를 지킨다. 서랍 통의 옆에서 앞뒤의 여유가 같거나 뒤가 더 좁아도', async () => {
    // 옆판 430과 통의 옆 370: 구멍 셋(40 · 200 · 330)의 여유가 38 · 38이라 전에는 가운데를 지켜 레일이 40 밀렸다
    const side = (d: number, at: readonly number[], on: 'x+' | 'x-'): Ents => drilled([18, d, 200], at.map((y): Drill => ({ on, at: [y, 100], r: 2, depth: 9, n: 12 })));
    const rail = async (at: readonly number[], deep: number): Promise<unknown[]> => {
      const { r } = await size([['옆판', [0, 0, 0], side(430, at, 'x+')], ['통옆', [31, 0, 0], side(deep, at, 'x-')]], [null, 510, null], { kits: [{ at: at.flatMap((y) => [18, y, 100]) }, { at: at.flatMap((y) => [31, y, 100]) }] });
      return [r.stops, r.groups.map((g) => [g.n, g.rule, g.by])];
    };
    expect([await rail([40, 200, 330], 370), await rail([40, 200, 330], 350)]).toEqual([[[], [[6, 'lo', 0]]], [[], [[6, 'lo', 0]]]]);
  });
  it('631차: 서랍의 레일 구멍이 우연히 긴 옆판의 한가운데에 와도 서랍을 따라간다', async () => {
    // 층 둘(450 · 482)의 위층에 놓인 서랍 통. 구멍은 1000 옆판의 한가운데이고 통의 밑에서 22다. 전에는 옆판의 가운데를 지켜 통에서 어긋났다
    const rail = (on: 'x+' | 'x-', z: number): Drill[] => [40, 200, 330].map((y) => ({ on, at: [y, z], r: 2, depth: 9, n: 12 }));
    const flat = drilled([400, 430, 18], []);
    const parts: Part[] = [['옆판', [0, 0, 0], drilled([18, 430, 1000], rail('x+', 500))], ['밑판', [18, 0, 0], flat], ['선반', [18, 0, 450], flat], ['윗판', [18, 0, 982], flat], ['통옆', [31, 0, 478], drilled([18, 400, 120], rail('x-', 22))]];
    const { r } = await size(parts, [null, null, 1200], { split: [EVEN, EVEN, { how: 'one', k: 1 }] });
    expect([r.stops, r.groups.map((g) => [g.n, g.at.map(Math.round), g.rule, g.by])]).toEqual([[], [40, 200, 330].map(() => [2, [20, 96], 'lo', 0])]);
  });
  it('634차: 이웃이 어느 쪽에 있었는지는 그 가구의 모든 판으로 본다. 밑의 장보다 넓어 양옆으로 내민 위 장은 위에서 겹친 것이고, 걸친 것은 겹쳤다고만 한다', async () => {
    // 밑의 장 A 500 × 400 × 600, 옆판이 A의 양옆 밖에 선 위 장 B. 밑판은 옆판의 아래 끝에서 60 위다
    const box = (k: string, [x, z, w, h]: readonly [number, number, number, number], foot: number): Part[] => ([['왼옆판', 0, 0, 18, h], ['오른옆판', w - 18, 0, 18, h], ['밑판', 18, foot, w - 36, 18], ['윗판', 18, h - 18, w - 36, 18]] as const).map(([name, u, v, ww, hh]): Part => [k + name, [x + u, 0, z + v], drilled([ww, D, hh], [])]);
    const tell = async (z: number, to: SizeAsk['to']) => {
      const parts = [...box('A', [0, 0, 500, 600], 0), ...box('B', [-38, z, 574, 400], 60)];
      const scene = read(parts);
      const names = named(scene, scenePlates(scene, scopeOf(scene))!.list);
      const { r } = await size(parts, to, { own: names.flatMap((n, i) => (n.startsWith('A') ? [i] : [])) });
      return besideOf(r, (i) => names[i]![0]!).map(({ who, axis, side, by }) => [who, axis, side, Math.round(10 * by) / 10]);
    };
    // B의 오른 옆판은 518 ~ 536이다. A를 520 × 620으로: 옆으로 2, 위로 20이 겹친다
    expect([await tell(600, [520, null, 620]), await tell(550, [520, null, null]), await tell(600, [510, null, null])]).toEqual([[['B', 2, 1, 20]], [['B', 0, null, 0]], []]);
  });
});
