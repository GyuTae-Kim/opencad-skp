/** 634차: 장들과, 구멍이 뚫리거나 변을 따낸 이어진 상판을 표에서 지어 SKP로 적고 읽는다(시험 전용 — 앱의 셈을 쓰지 않는다). 저마다 상자이거나, 위에서 본 고리와 뚫린 네모들이 든 누운 판이다 */
import { skpToScene } from '../src/index';
import type { Scene } from './finishents';
import { carved, type P2 } from './plateents';
import { type Ents, type Model, type V, vffOf } from './twowriters';

export const rect = (x0: number, y0: number, x1: number, y1: number): P2[] => [[x0, y0], [x1, y0], [x1, y1], [x0, y1]];
export type Solid = readonly [name: string, at: V, size: V, how?: { ring?: P2[]; holes?: P2[][] }];
/** 고리는 반시계 */
function slab(ring: readonly P2[], holes: readonly (readonly P2[])[], t: number): Ents {
  const pts: V[] = [];
  const put = (l: readonly P2[], z: number): number[] => l.map(([x, y]) => pts.push([x / 25.4, y / 25.4, z / 25.4]) - 1);
  const all = [ring, ...holes.map((l) => [...l].reverse())];
  const [hi, lo] = [t, 0].map((z) => all.map((l) => put(l, z))) as [number[][], number[][]];
  return { pts, faces: [{ loops: hi }, { loops: lo.map((l) => [...l].reverse()) }, ...hi.flatMap((l, k) => l.map((_, i) => { const j = (i + 1) % l.length; return { loops: [[l[i]!, lo[k]![i]!, lo[k]![j]!, l[j]!]] }; }))] };
}
/** groups: 그룹의 이름과 든 부품, loose: 그룹 없이 놓은 것 */
export function rowed(groups: readonly (readonly [name: string, parts: readonly Solid[]])[], loose: readonly Solid[]): Scene {
  const defs: NonNullable<Model['defs']> = [];
  const at = (v: V): number[] => [1, 0, 0, 0, 1, 0, 0, 0, 1, ...v.map((x) => x / 25.4), 1];
  const put = ([name, p, size, how]: Solid) => ({ kind: 'component' as const, def: defs.push({ name, kind: 'component', ents: how ? slab(how.ring ?? rect(0, 0, size[0], size[1]), how.holes ?? [], size[2]) : carved(size, []) }) - 1, m: at(p) });
  const insts = [...groups.map(([name, parts]) => ({ kind: 'group' as const, def: defs.push({ name, kind: 'group', ents: { insts: parts.map(put) } }) - 1, m: at([0, 0, 0]) })), ...loose.map(put)];
  return skpToScene(vffOf({ defs, root: { insts }, options: [['UnitsOptions', [['LengthUnit', { i32: 2 }]]]] } as Model), { name: 'a.skp', outline: true, extras: true, smooth: true, fine: true });
}
