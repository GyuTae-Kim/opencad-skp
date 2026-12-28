/**
 * 629차: 벽까지 옮기면서 기둥도 따내는 상판(src/convert/fit.ts), 두 벽의 줄로 함께 옮기는 변(TrimSide), 귀의 바닥 높이와 자리(src/app/fitwalls.ts). 답은 손으로 셈한 것이다. 화면은 tests/app/walls629.test.ts, 많은 꼴은 저장소에 넣지 않은 자가 본다
 */
import { expect, it } from 'vitest';
import { freshSite, type FitUnit, type Site } from '../src/app/fitjob';
import { packFit, readFit, FIRST_RULES } from '../src/app/fitstore';
import { roomsOf, type WallAt } from '../src/app/fitwalls';
import type { FitAsk, PlateList, TrimSide } from '../src/app/protocol';
import { fittedPlates } from '../src/convert/platesjob';
import { kitchen } from './deedents';
import { scopeOf } from './finishents';

const scene = kitchen([], [['상판', [0, 0, 0], [1200, 600, 30]]]);
const run = async (fit: FitAsk): Promise<{ rows: string[]; volume: number; kept: number }> => {
  const r = await fittedPlates(scene, 'a.skp', { ...scopeOf(scene), plates: { ...scopeOf(scene).plates, fit } });
  let volume = 0;
  for (const m of r.made!.meshes) for (let k = 0; k < (m.indices?.length ?? m.positions.length / 3); k += 3) { const [a, b, c] = [0, 1, 2].map((e) => { const v = 3 * (m.indices ? m.indices[k + e]! : k + e); return [0, 1, 2].map((q) => m.positions[v + q]! + (m.origin?.[q] ?? 0)); }) as [number[], number[], number[]]; volume += (a[0]! * (b[1]! * c[2]! - b[2]! * c[1]!) + a[1]! * (b[2]! * c[0]! - b[0]! * c[2]!) + a[2]! * (b[0]! * c[1]! - b[1]! * c[0]!)) / 6; }
  return { rows: (r.plates as PlateList).rows.map((x) => `${x.names[0]} ×${x.count} ${x.size.map((v) => Math.round(v * 10) / 10).join('×')}`), volume: Math.round(volume / 1000) * 1000, kept: r.fitted!.kept?.length ?? 0 };
};
const side = (u: [number, number], n: [number, number], at: number, lo: number, hi: number, gaps: [number, number][]): TrimSide => ({ u: [...u, 0], n: [...n, 0], at, lo, hi, gaps, ends: [null, null] });

it('벽까지 넓히는 상판에서 기둥도 함께 따낸다: 판은 하나이고 넓힌 모양에서 따낸 것이다', async () => {
  // 뒤로 10 넓히고, 폭 100의 기둥이 앞으로 60 나와 있다
  const got = await run({ adds: [], cuts: [], trims: [{ i: 0, u: [1, 0, 0], n: [0, -1, 0], box: [0, 1200, -600, 0], back: [[0, 10], [1200, 10]], left: null, right: null }], notches: [{ i: 0, ring: [[400, 540, 0], [500, 540, 0], [500, 800, 0], [400, 800, 0]] }] });
  expect(got).toEqual({ rows: ['상판 ×1 1200×610×30'], volume: 30 * (1200 * 610 - 100 * 70), kept: 0 });
});
it('두 벽을 보는 변은 두 줄이 만나는 데까지 가고, 넓힌 자리에서 벽이 꺾이는 데도 따른다', async () => {
  // 뒤 벽: 오른쪽 끝(1200)까지 20, 거기서 1210까지 20, 그 뒤로 1 갈 때 1씩 멀어진다. 오른쪽 벽: 30. 귀는 (1230, 640)
  const sides = [side([1, 0], [0, 1], 600, 0, 1200, [[-100, 20], [1210, 20], [1300, 110]]), side([0, 1], [1, 0], 1200, 0, 600, [[-100, 30], [700, 30]])];
  const got = await run({ adds: [], cuts: [], trims: [{ i: 0, u: [1, 0, 0], n: [0, 1, 0], box: [0, 0, 0, 0], back: [], left: null, right: null, sides }] });
  // 1230 × 620에, 1210 ~ 1230의 세모 20 × 20 / 2를 더한 것
  expect(got).toEqual({ rows: ['상판 ×1 1230×640×30'], volume: 30 * (1230 * 620 + 200), kept: 0 });
});

const unit = (u0: number, u1: number): FitUnit => ({ key: `u${u0}`, box: { u0, u1, v0: 0, v1: 560, z0: 0, z1: 720 }, face: 560, how: 'floor', low: 100, kicked: false });
/** 폭 w의 곧은 벽. 바닥은 두 끝에서 수평 줄까지의 거리 */
const site = (w: number, floor: [number, number], ears: [number | null, number | null], bow = 0): Site => ({ ...freshSite(), widths: [0, 2000].map((z) => ({ z, w, l: 0 })), bow: [{ x: 0, out: 0 }, { x: w / 2, out: bow }, { x: w, out: 0 }], floor: [0, 1].map((k) => ({ x: k * w, back: floor[k]!, front: floor[k]! })), corners: ears.map((by) => ({ a: null, b: null, c: null, deep: by === null ? null : 500, by, long: null })) as Site['corners'] });
/** 왼쪽 벽(위에서 보아 x = 0, 방은 x > 0)과 뒤벽(y = 0, 방은 y < 0) */
const pair = (left: Site, back: Site): WallAt[] => [{ key: 'uL', site: left, units: [unit(-1600, -640)], u: [0, 1], n: [1, 0], off: 0 }, { key: 'uB', site: back, units: [unit(0, 1700)], u: [1, 0], n: [0, -1], off: 0 }];

it('귀에서 만나는 벽: 자리와 바닥의 높이를 한 귀로 잇고, 벽을 적은 차례와 상관없다', () => {
  // 귀에서 왼쪽 벽의 줄까지 1000, 뒤벽의 줄까지 1200: 같은 바닥이다. 왼쪽 벽의 바닥은 앞에서 5 낮고 뒤벽의 바닥은 오른쪽에서 3 높다
  const l = pair(site(1700, [1005, 1000], [null, 0], 4), site(1800, [1200, 1197], [null, null]));
  const of = (walls: WallAt[]): unknown => { const [room] = roomsOf(walls, 'mid'); return Object.fromEntries([...room!.posed!].map(([i, p]) => [walls[i]!.key, [p.dx, p.dy, p.drop, p.walls.floor(walls[i]!.key === 'uB' ? 0 : 1700, 'back')].map((v) => Math.round(v! * 1000) / 1000 + 0)])); };
  const got = of(l);
  // 가장 높은 바닥은 뒤벽의 오른쪽 끝이다: 왼쪽 벽의 가장 높은 데(귀)는 그보다 3 낮다. 왼쪽 벽의 가구는 가운데가 나온 만큼(4) 뜬다
  expect(got).toEqual({ uL: [1700, 4, -3, -3], uB: [4, 0, 0, -3] });
  expect(of([l[1]!, l[0]!])).toEqual(got);
});
it('기억: 함께 맞추는 벽이 하나면 앞 판도 읽는 꼴로, 여럿이면 목록으로 적는다', () => {
  const walls = ['u1', 'u2'].map((key) => ({ key, name: '', site: site(1000, [1000, 1000], [0, 0]) }));
  const round = (on: string[], more = {}): unknown => { const x = readFit(JSON.parse(JSON.stringify(packFit({ walls, rules: { ...FIRST_RULES }, mat: '', thick: 0, on, ...more }))))!; return [x.on, x.base, x.corners]; };
  expect([round(['u1']), (packFit({ walls, rules: { ...FIRST_RULES }, mat: '', thick: 0, on: ['u1'] }) as { o: unknown }).o, round(['u2', 'u1'], { base: 'u2', corners: [['u3', 'u1']] }), round(['u9'])]).toEqual([[['u1'], undefined, undefined], 'u1', [['u2', 'u1'], 'u2', [['u3', 'u1']]], [undefined, undefined, undefined]]);
});
