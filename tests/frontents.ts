/** 636차: 앞판과 거기 단 것(경첩의 컵 · 받침 구멍 · 손잡이 · 서랍의 통 · 레일)을 표에서 지어 SKP로 적고 읽는다(시험 전용 — 앱의 셈을 쓰지 않는다). 가로 x, 앞이 −y, 위가 z인 mm다 */
import { skpToScene } from '../src/index';
import type { Scene } from './finishents';
import { type Ents, type Model, type V, vffOf } from './twowriters';

type P2 = [number, number];
/** 상자 하나와 거기 낸 둥근 구멍. on: 구멍을 뚫는 축, at: 나머지 두 축(작은 축부터)의 자리, deep이 없으면 뚫림, hi: 큰 쪽에서 판 것 */
export interface Box { name: string; lo: V; hi: V; holes?: { on: 0 | 1 | 2; at: P2; r: number; deep?: number; hi?: boolean }[] }
const others = (c: number): [number, number] => [0, 1, 2].filter((k) => k !== c) as [number, number];
/** 구멍은 한 축으로만 낸다 */
export function boxEnts({ lo, hi, holes = [] }: Box): Ents {
  const c = holes[0]?.on ?? 2;
  const [u, v] = others(c);
  const pts: V[] = [];
  const faces: { loops: number[][] }[] = [];
  const put = (l: readonly P2[], w: number): number[] => l.map(([a, b]) => { const p: V = [0, 0, 0]; [p[u], p[v], p[c]] = [a / 25.4, b / 25.4, w / 25.4]; return pts.push(p) - 1; });
  const wall = (p: number[], q: number[]): void => p.forEach((_, i) => { const j = (i + 1) % p.length; faces.push({ loops: [[p[i]!, q[i]!, q[j]!, p[j]!]] }); });
  const rect: P2[] = [[lo[u], lo[v]], [hi[u], lo[v]], [hi[u], hi[v]], [lo[u], hi[v]]];
  const [top, low] = [[put(rect, hi[c])], [put(rect, lo[c])]];
  wall(top[0]!, low[0]!);
  for (const { at: [x, y], r, deep, hi: up } of holes) {
    const ring = Array.from({ length: r > 10 ? 24 : 12 }, (_, k): P2 => { const a = (-2 * Math.PI * k) / (r > 10 ? 24 : 12); return [x + r * Math.cos(a), y + r * Math.sin(a)]; });
    if (deep === undefined) { const [a, b] = [put(ring, hi[c]), put(ring, lo[c])]; top.push(a); low.push(b); wall(a, b); }
    else if (up) { const [a, b] = [put(ring, hi[c]), put(ring, hi[c] - deep)]; top.push(a); wall(a, b); faces.push({ loops: [[...b].reverse()] }); }
    else { const [a, b] = [put(ring, lo[c]), put(ring, lo[c] + deep)]; low.push(a); wall(b, a); faces.push({ loops: [b] }); }
  }
  faces.push({ loops: top }, { loops: low.map((l) => [...l].reverse()) });
  if (c === 1) for (const f of faces) f.loops = f.loops.map((l) => [...l].reverse());
  return { pts, faces } as Ents;
}
type Groups = readonly (readonly [name: string, parts: readonly Box[]])[];
export const fronted = (groups: Groups): Scene => skpToScene(frontBytes(groups), { name: 'a.skp', outline: true, extras: true, smooth: true, fine: true });
export function frontBytes(groups: Groups): Uint8Array {
  const defs: NonNullable<Model['defs']> = [];
  const m = [1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0, 1];
  const insts = groups.map(([name, parts]) => ({ kind: 'group' as const, def: defs.push({ name, kind: 'group', ents: { insts: parts.map((b) => ({ kind: 'component' as const, def: defs.push({ name: b.name, kind: 'component', ents: boxEnts(b) }) - 1, m })) } }) - 1, m }));
  return vffOf({ defs, root: { insts }, options: [['UnitsOptions', [['LengthUnit', { i32: 2 }]]]] } as Model);
}
const T = 18;
/** 폭 w, 바닥에서 100 위에 선 높이 720 · 깊이 560의 몸통(앞이 −560). pins: 왼쪽과 오른쪽 옆판의 안쪽에 판 구멍 [앞뒤의 자리, 높이] */
export function carcass(k: string, x: number, w: number, pins: readonly [readonly P2[], readonly P2[]] = [[], []]): Box[] {
  const side = (name: string, a: number, l: readonly P2[], hi: boolean): Box => ({ name: `${k}${name}`, lo: [a, -560, 100], hi: [a + T, 0, 820], holes: l.map((at) => ({ on: 0 as const, at, r: 2.5, deep: 11, hi })) });
  return [side('왼옆판', x, pins[0], true), side('오른옆판', x + w - T, pins[1], false), { name: `${k}밑판`, lo: [x + T, -560, 100], hi: [x + w - T, 0, 118] }, { name: `${k}윗판`, lo: [x + T, -560, 802], hi: [x + w - T, 0, 820] }, { name: `${k}뒤판`, lo: [x + T, -14, 118], hi: [x + w - T, -6, 802] }];
}
/** 문: 컵은 경첩 쪽 변에서 22.5 */
export const door = (name: string, [u0, u1, z0, z1]: readonly [number, number, number, number], side: 'left' | 'right', cups: readonly number[], grips: readonly P2[] = []): Box => ({ name, lo: [u0, -580, z0], hi: [u1, -562, z1], holes: [...cups.map((z) => ({ on: 1 as const, at: [side === 'left' ? u0 + 22.5 : u1 - 22.5, z] as P2, r: 17.5, deep: 12, hi: true })), ...grips.map((at) => ({ on: 1 as const, at, r: 2.5 }))] });
/** 서랍: 앞판과 통 다섯. 통은 [x0 + 31, x1 − 31], 높이 [b0, b1]. 손잡이 나사는 앞널까지 지난다 */
export function drawer(name: string, [u0, u1, z0, z1]: readonly [number, number, number, number], [x0, x1]: P2, [b0, b1]: P2, grips: readonly P2[] = []): Box[] {
  const [p, q] = [x0 + 31, x1 - 31];
  const through = grips.map((at) => ({ on: 1 as const, at, r: 2.5 }));
  return [{ name: `${name}앞판`, lo: [u0, -580, z0], hi: [u1, -562, z1], holes: through }, { name: `${name}앞널`, lo: [p + 15, -562, b0], hi: [q - 15, -547, b1], holes: through }, { name: `${name}왼널`, lo: [p, -562, b0], hi: [p + 15, -112, b1] }, { name: `${name}오른널`, lo: [q - 15, -562, b0], hi: [q, -112, b1] }, { name: `${name}뒷널`, lo: [p + 15, -127, b0], hi: [q - 15, -112, b1] }, { name: `${name}밑널`, lo: [p + 15, -547, b0 + 2], hi: [q - 15, -127, b0 + 10] }];
}
