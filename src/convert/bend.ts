/**
 * 560차: 원근 무늬(사진 맞춤)가 든 삼각형을 GLB에 맞게 나누기(순수 셈). glTF의 무늬 좌표는 꼭짓점마다 두 값이라 삼각형 안에서 곧게만 변한다 — 원근으로 변하는
 * 무늬(u·q, v·q, q)는 그 사이에서 휜다. 변의 가운데에서 참값과 곧은 값이 무늬 폭의 1/500보다 다르면 그 변을 나눈다.
 *
 * - 나눌지는 변의 두 끝만 보고 정하므로 그 변을 함께 쓰는 두 삼각형이 같은 곳에서 나뉜다(틈이 생기지 않는다).
 * - 562차: 맞닿은 다른 면(다른 무늬·무늬 없는 면)도 그 변을 같은 자리에서 나눈다 — 먼저 원래 변마다 나눌 자리를 모두 정하고, 그 변을 쓰는 모든 삼각형에 함께 쓴다.
 *   전에는 그 변의 점이 짝을 이루지 않았다(모양은 같으나, 그리는 프로그램에 따라 이음매가 반짝일 수 있다).
 * - 어긋남은 나눌 때마다 1/4로 준다. 원래 변의 1/PIECES보다 짧아지면 멈추고, 그래도 남으면 bent로 알린다(전처럼 휘어 보일 수 있음).
 *   면 안에서 q의 부호가 바뀌거나 소실점에 닿은 무늬는 해석기가 이미 원근 없이 칠한다(projection.ts Q_FLOOR).
 * - 원근이 아닌 무늬와 그림을 넣지 않는 그물은 그대로다.
 */
import type { Mesh3d, Scene3d } from 'opencad-viewer3d/types';
import type { SceneParts } from '../app/protocol';
import { Grid } from '../grid';
import { madeOf, type Made, pieces, rebuild, runTree, type Sheet, sheetOf, snapOf, type V3 } from './remesh';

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
  const asked = new Map(todo);
  const shared = new Shared(snapOf(scene, parts.flatMap(([item]) => scene.meshes[item] ?? [])));
  const sheets = new Map(todo.map(([item]) => [item, sheetOf(scene.meshes[item]!, own.get(item)!)]));
  for (const [item, sides] of todo) for (const { tri } of sheets.get(item)!.slices) shared.want(sheets.get(item)!, tri, sides);
  if (shared.size)
    for (const [item] of parts) {
      const m = scene.meshes[item];
      if (m && !sheets.has(item) && shared.touches(m)) sheets.set(item, sheetOf(m, own.get(item)!));
    }
  for (const [item, s] of sheets) {
    const at = shared.of(s);
    for (const slice of s.slices) if (split(s, slice, asked.get(item) ?? [], at)) bent = true;
    if (s.changed) mesh.set(item, madeOf(s));
  }
  return mesh.size ? { ...rebuild(scene, parts, { mesh }), bent } : { scene, parts, bent };
}

/** 변의 가운데에서 참값과 곧은 값의 차(무늬 폭의 몫). p·q: 두 끝의 (u·q, v·q, q). 부호가 다르면 끝없음 */
function bow(p: V3, q: V3): number {
  if (p[2] * q[2] <= 0) return Infinity;
  // 가운데의 참값 (p·U + q·V) / (p + q)와 곧은 값 (U + V) / 2의 차
  const turn = (p[2] - q[2]) / (2 * (p[2] + q[2]));
  return Math.max(Math.abs((p[0] / p[2] - q[0] / q[2]) * turn), Math.abs((p[1] / p[2] - q[1] / q[2]) * turn));
}
const texOf = (s: Sheet, i: number, back: boolean): V3 => [s.tex(i, back, 0), s.tex(i, back, 1), s.tex(i, back, 2)];
const half = (a: V3, b: V3): V3 => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2];
const far = (a: V3, b: V3): number => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);

/** 원래 변(과 그 조각)에서 나눌 것: 자리로 적어 어느 그물에서든 알아본다 */
class Shared {
  private readonly grid: Grid;
  private readonly cuts = new Set<number>();
  private readonly lo: V3 = [Infinity, Infinity, Infinity];
  private readonly hi: V3 = [-Infinity, -Infinity, -Infinity];
  constructor(private readonly tol: number) {
    this.grid = new Grid(4 * tol);
  }
  get size(): number {
    return this.cuts.size;
  }
  private spot(p: V3): number {
    const k = this.grid.near(...p, this.tol);
    if (k >= 0) return k;
    for (let c = 0; c < 3; c++) {
      this.lo[c] = Math.min(this.lo[c]!, p[c]! - this.tol);
      this.hi[c] = Math.max(this.hi[c]!, p[c]! + this.tol);
    }
    return this.grid.add(...p);
  }
  private find(p: V3): number {
    return p.some((v, c) => v < this.lo[c]! || v > this.hi[c]!) ? -1 : this.grid.near(...p, this.tol);
  }
  private static key(a: number, b: number): number {
    return a < b ? a * 0x4000000 + b : b * 0x4000000 + a;
  }
  /** 이 삼각형들의 변마다 나눌 자리를 정한다(split이 자기 변에 하는 것과 같은 셈) */
  want(s: Sheet, tri: ArrayLike<number>, sides: readonly boolean[]): void {
    const seen = new Set<number>();
    const go = (a: V3, b: V3, t: readonly [V3, V3][], stop: number): void => {
      const off = Math.max(...t.map(([p, q]) => bow(p, q)));
      if (off <= BEND_TOL || off === Infinity || far(a, b) < 1.5 * stop) return;
      this.cuts.add(Shared.key(this.spot(a), this.spot(b)));
      const m = half(a, b);
      go(a, m, t.map(([p, q]) => [p, half(p, q)]), stop);
      go(m, b, t.map(([p, q]) => [half(p, q), q]), stop);
    };
    for (let k = 0; k < tri.length; k++) {
      const [i, j] = [tri[k]!, tri[k % 3 === 2 ? k - 2 : k + 1]!];
      const key = Shared.key(i, j);
      if (seen.has(key)) continue;
      seen.add(key);
      const [a, b] = [s.at(i), s.at(j)];
      go(a, b, sides.map((back) => [texOf(s, i, back), texOf(s, j, back)]), far(a, b) / PIECES);
    }
  }
  /** 그물에 나눌 변의 자리가 있는가(상자로 거른 뒤 변마다) */
  touches(m: Mesh3d): boolean {
    const o = m.origin ?? [0, 0, 0];
    const n = m.positions.length / 3;
    const at = new Int32Array(n);
    let some = 0;
    for (let i = 0; i < n; i++) if ((at[i] = this.find([m.positions[3 * i]! + o[0], m.positions[3 * i + 1]! + o[1], m.positions[3 * i + 2]! + o[2]])) >= 0) some++;
    if (some < 2) return false;
    const count = m.indices?.length ?? n;
    for (let k = 0; k < count; k++) {
      const j = k % 3 === 2 ? k - 2 : k + 1;
      const [a, b] = [at[m.indices ? m.indices[k]! : k]!, at[m.indices ? m.indices[j]! : j]!];
      if (a >= 0 && b >= 0 && a !== b && this.cuts.has(Shared.key(a, b))) return true;
    }
    return false;
  }
  /** 그 그물의 두 꼭짓점 사이를 나눌 것인가 */
  of(s: Sheet): (i: number, j: number) => boolean {
    const at = new Map<number, number>();
    const id = (i: number): number => {
      let k = at.get(i);
      if (k === undefined) at.set(i, (k = this.find(s.at(i))));
      return k;
    };
    return (i, j) => this.size > 0 && id(i) >= 0 && id(j) >= 0 && this.cuts.has(Shared.key(id(i), id(j)));
  }
}

/** 한 조각의 삼각형을 나눈다. shared: 맞닿은 면과 함께 나눌 변인가. 다 펴지 못했으면 true */
function split(s: Sheet, slice: Sheet['slices'][number], sides: readonly boolean[], shared: (i: number, j: number) => boolean): boolean {
  let left = false;
  const key = (i: number, j: number): number => Math.min(i, j) * 0x4000000 + Math.max(i, j);
  /** 변의 가운데 점(나누지 않으면 -1)과, 그 변을 더 나누지 않는 길이 */
  const mids = new Map<number, number>();
  const ends = new Map<number, number>();
  const long = (i: number, j: number): number => far(s.at(i), s.at(j));
  const end = (i: number, j: number): number => ends.get(key(i, j)) ?? long(i, j) / PIECES;
  const mid = (i: number, j: number): number => {
    const k = key(i, j);
    const was = mids.get(k);
    if (was !== undefined) return was;
    const off = Math.max(0, ...sides.map((back) => bow(texOf(s, i, back), texOf(s, j, back))));
    const stop = end(i, j);
    let m = -1;
    if (shared(i, j) || (off > BEND_TOL && off !== Infinity && long(i, j) >= 1.5 * stop)) {
      m = s.mix(i, j, 0.5);
      ends.set(key(i, m), stop).set(key(m, j), stop);
    } else if (off > BEND_TOL) left = true;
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
