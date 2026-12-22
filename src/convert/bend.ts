/**
 * 560차: 원근 무늬(사진 맞춤)가 든 삼각형을 GLB에 맞게 나누기(순수 셈). glTF의 무늬 좌표는 꼭짓점마다 두 값이라 삼각형 안에서 곧게만 변한다 — 원근으로 변하는
 * 무늬(u·q, v·q, q)는 그 사이에서 휜다. 변의 가운데에서 참값과 곧은 값이 무늬 폭의 1/500보다 다르면 그 변을 나눈다.
 *
 * - 나눌지는 변의 두 끝만 보고 정하므로 그 변을 함께 쓰는 두 삼각형이 같은 곳에서 나뉜다(틈이 생기지 않는다).
 * - 어긋남은 나눌 때마다 1/4로 준다. 원래 변의 1/PIECES보다 짧아지면 멈추고, 그래도 남으면 bent로 알린다(전처럼 휘어 보일 수 있음).
 *   면 안에서 q의 부호가 바뀌거나 소실점에 닿은 무늬는 해석기가 이미 원근 없이 칠한다(projection.ts Q_FLOOR).
 * - 원근이 아닌 무늬와 그림을 넣지 않는 그물은 그대로다.
 */
import type { Mesh3d, Scene3d } from 'opencad-viewer3d/types';
import type { SceneParts } from '../app/protocol';
import { madeOf, type Made, pieces, rebuild, runTree, type Sheet, sheetOf } from './remesh';

/** 이만큼(무늬 한 장의 폭) 어긋나면 나눈다 */
export const BEND_TOL = 1 / 500;
/** 원래 변 하나를 나누는 조각 수의 끝(지평선 가까이에서 끝없이 나뉘지 않게) */
const PIECES = 32;

export interface Flat {
  scene: Scene3d;
  parts: SceneParts;
  /** 다 펴지 못한 무늬가 있다 */
  bent: boolean;
}

/** uses: 그 그물의 앞면·뒷면이 무늬 그림을 쓰는가 */
export function flattenPerspective(scene: Scene3d, parts: SceneParts, uses: (m: Mesh3d) => readonly [boolean, boolean]): Flat {
  const todo = parts.flatMap(([item]): [number, boolean[]][] => {
    const m = scene.meshes[item];
    if (!m) return [];
    const n = m.positions.length;
    const [front, back] = uses(m);
    // 뒷면 좌표가 없으면 앞면 것을 함께 쓴다
    const sides = [...(m.uvs?.length === n && (front || (back && !m.backUvs)) ? [false] : []), ...(back && m.backUvs?.length === n ? [true] : [])];
    return sides.length ? [[item, sides]] : [];
  });
  if (!todo.length) return { scene, parts, bent: false };
  const own = pieces(scene, runTree(scene), parts);
  const mesh = new Map<number, Made<Mesh3d>>();
  let bent = false;
  for (const [item, sides] of todo) {
    const s = sheetOf(scene.meshes[item]!, own.get(item)!);
    for (const slice of s.slices) if (split(s, slice, sides)) bent = true;
    if (s.changed) mesh.set(item, madeOf(s));
  }
  return mesh.size ? { ...rebuild(scene, parts, { mesh }), bent } : { scene, parts, bent };
}

/** 한 조각의 삼각형을 나눈다. 다 펴지 못했으면 true */
function split(s: Sheet, slice: Sheet['slices'][number], sides: readonly boolean[]): boolean {
  let left = false;
  const key = (i: number, j: number): number => Math.min(i, j) * 0x4000000 + Math.max(i, j);
  /** 변의 가운데 점(나누지 않으면 -1)과, 그 변을 더 나누지 않는 길이 */
  const mids = new Map<number, number>();
  const ends = new Map<number, number>();
  const long = (i: number, j: number): number => {
    const [a, b] = [s.at(i), s.at(j)];
    return Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
  };
  const end = (i: number, j: number): number => ends.get(key(i, j)) ?? long(i, j) / PIECES;
  const mid = (i: number, j: number): number => {
    const k = key(i, j);
    const was = mids.get(k);
    if (was !== undefined) return was;
    let off = 0;
    for (const back of sides) {
      const [p, q] = [s.tex(i, back, 2), s.tex(j, back, 2)];
      // 가운데의 참값 (p·U + q·V) / (p + q)와 곧은 값 (U + V) / 2의 차
      const turn = (p - q) / (2 * (p + q));
      for (let c = 0; c < 2; c++) off = p * q > 0 ? Math.max(off, Math.abs((s.tex(i, back, c) / p - s.tex(j, back, c) / q) * turn)) : Infinity;
    }
    let m = -1;
    if (off > BEND_TOL) {
      const stop = end(i, j);
      if (off === Infinity || long(i, j) < 1.5 * stop) left = true;
      else {
        m = s.mix(i, j, 0.5);
        ends.set(key(i, m), stop).set(key(m, j), stop);
      }
    }
    mids.set(k, m);
    return m;
  };
  const { tri } = slice;
  const out: number[] = [];
  const todo: number[] = Array.from(tri);
  while (todo.length) {
    const c = todo.pop()!, b = todo.pop()!, a = todo.pop()!;
    const [x, y, z] = [mid(a, b), mid(b, c), mid(c, a)];
    const stop = Math.max(end(a, b), end(b, c), end(c, a));
    /** 삼각형 안에 새로 생긴 변(이 삼각형의 조각끼리만 쓴다) */
    const inner = (i: number, j: number): void => void ends.set(key(i, j), stop);
    const n = (x >= 0 ? 1 : 0) + (y >= 0 ? 1 : 0) + (z >= 0 ? 1 : 0);
    if (!n) out.push(a, b, c);
    else if (n === 3) {
      inner(x, y);
      inner(y, z);
      inner(z, x);
      todo.push(a, x, z, x, b, y, z, y, c, x, y, z);
    } else {
      // 나눈 변이 하나나 둘: (p q r)를 pq가 나뉘고, 둘이면 qr도 나뉜 차례로 돌려 놓는다
      const [p, q, r, m, o] = n === 1 ? (x >= 0 ? [a, b, c, x, -1] : y >= 0 ? [b, c, a, y, -1] : [c, a, b, z, -1]) : z < 0 ? [a, b, c, x, y] : x < 0 ? [b, c, a, y, z] : [c, a, b, z, x];
      if (o < 0) {
        inner(m, r);
        todo.push(p, m, r, m, q, r);
      } else {
        inner(m, o);
        inner(m, r);
        todo.push(m, q, o, m, o, r, p, m, r);
      }
    }
  }
  if (out.length === tri.length) return left;
  slice.tri = out;
  s.changed = true;
  return left;
}
