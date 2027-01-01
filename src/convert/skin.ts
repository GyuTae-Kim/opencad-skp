/**
 * 637차: 고친 면의 무늬 자리(순수 셈, DOM 없음) — 크기를 바꾼 부품(resize.ts)과 깎은 판(fit.ts)의 면을 새로 짤 때, 처음 면의 무늬 좌표를 새 꼭짓점에 옮겨 적는다. 전에는 새로 짠 면이 무늬 좌표를 잃어, 나뭇결이 있는 문이 평균 색 한 가지로 보였다.
 *
 * - 한 면의 무늬 좌표는 자리의 일차식이다(원근으로 휜 무늬는 나누기 전의 세 값이 그렇다). 면에서 가장 넓은 삼각형으로 식을 내고 새 자리를 넣는다: 무늬의 크기와 쪽이 그대로라 늘어나지 않는다
 * - 크기가 바뀐 부품은 덜 옮겨 간 끝을 붙든다(heldBy): 오른쪽으로 넓힌 문은 왼쪽 끝에서부터 처음과 같은 무늬다. 통째로 옮긴 부품은 무늬도 함께 간다
 * - 면이 기울었거나 새로 생긴 벽(뚫은 구멍)은 처음 면을 눕혀 댄 것으로 본다: 무늬의 크기는 같다
 * - 일의 양: 면마다 삼각형 한 번과 꼭짓점 한 번
 */
import type { Mesh3d } from 'opencad-viewer3d/types';
import type { V3 } from './remesh';

/** 면 하나의 무늬: o에서의 값(at)과, 한 걸음마다 느는 만큼(by). 칸마다 하나(둘, 원근이면 셋) */
export interface Print { o: V3; n: V3; at: number[]; by: V3[] }
/** 앞면과 뒷면의 것. 뒷면의 좌표가 따로 없으면 앞의 것을 함께 쓴다 */
export type Skin = readonly [front: Print | null, back: Print | null];

const cross = (a: V3, b: V3): V3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const dot = (a: V3, b: V3): number => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const less = (a: V3, b: V3): V3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];

/** 삼각형 하나의 세 자리와 무늬 좌표 → 식. 넓이가 없으면 null */
export function printOf([a, b, c]: readonly [V3, V3, V3], uv: readonly [readonly number[], readonly number[], readonly number[]]): Print | null {
  const [e, f] = [less(b, a), less(c, a)];
  const n = cross(e, f);
  const area = dot(n, n);
  if (!(area > 0)) return null;
  const [p, q] = [cross(f, n), cross(n, e)];
  const long = Math.sqrt(area);
  return { o: a, n: [n[0] / long, n[1] / long, n[2] / long], at: [...uv[0]], by: uv[0].map((v, k): V3 => { const [x, y] = [(uv[1][k]! - v) / area, (uv[2][k]! - v) / area]; return [x * p[0] + y * q[0], x * p[1] + y * q[1], x * p[2] + y * q[2]]; }) };
}
/** 그 자리의 무늬 좌표. n: 새 면이 보는 쪽(처음과 다르면 처음 면으로 눕혀 본다) */
export function printed({ o, n: m, at, by }: Print, p: V3, n: V3): number[] {
  let d = less(p, o);
  const side = dot(n, m) < 0 ? -1 : 1;
  const w: V3 = [side * n[0], side * n[1], side * n[2]];
  const v = cross(w, m);
  if (dot(v, v) > 1e-12) {
    const c = dot(w, m);
    const [x, k] = [cross(v, d), dot(v, d) / (1 + c)];
    d = [c * d[0] + x[0] + k * v[0], c * d[1] + x[1] + k * v[1], c * d[2] + x[2] + k * v[2]];
  }
  return at.map((a, k) => a + dot(by[k]!, d));
}
/** 그 그물에 무늬 좌표가 있나 */
export const skinned = (m: Mesh3d): boolean => !!(m.uvs?.length || m.backUvs?.length);
/** 그 삼각형들로 된 면의 무늬. to: 꼭짓점의 자리를 식을 쓸 좌표로 */
export function skinOf(m: Mesh3d, tris: Iterable<number>, to: (p: V3) => V3 = (p) => p): Skin | null {
  if (!skinned(m)) return null;
  const { positions: P, indices: I, origin: o = [0, 0, 0] } = m;
  const n = P.length / 3;
  let best: { area: number; pts: [V3, V3, V3]; ids: [number, number, number] } | null = null;
  for (const t of tris) {
    const ids = [0, 1, 2].map((c) => (I ? I[3 * t + c]! : 3 * t + c)) as [number, number, number];
    const pts = ids.map((i) => to([P[3 * i]! + o[0], P[3 * i + 1]! + o[1], P[3 * i + 2]! + o[2]])) as [V3, V3, V3];
    const x = cross(less(pts[1], pts[0]), less(pts[2], pts[0]));
    const area = dot(x, x);
    if (!best || area > best.area) best = { area, pts, ids };
  }
  if (!best) return null;
  const { pts, ids } = best;
  const one = (src: ArrayLike<number> | undefined): Print | null => {
    if (!src?.length) return null;
    const st = src.length / n;
    return printOf(pts, ids.map((i) => Array.from({ length: st }, (_, c) => src[st * i + c]!)) as [number[], number[], number[]]);
  };
  return [one(m.uvs), one(m.backUvs)];
}
/** 새 그물의 무늬 좌표: 꼭짓점을 차례로 넣는다 */
export class Dress {
  private readonly uv: number[] = [];
  private readonly buv: number[] = [];
  private readonly wide: readonly [number, number];
  constructor(m: Mesh3d) {
    const n = m.positions.length / 3;
    this.wide = [(m.uvs?.length ?? 0) / n, (m.backUvs?.length ?? 0) / n];
  }
  put(skin: Skin | null, p: V3, n: V3): void {
    for (const k of [0, 1] as const) {
      if (!this.wide[k]) continue;
      const got = skin?.[k] ? printed(skin[k], p, n) : Array.from({ length: this.wide[k] }, (_, c) => +(c === 2));
      for (const v of got) (k ? this.buv : this.uv).push(v);
    }
  }
  /** 그물에 더할 것 */
  done(): Pick<Mesh3d, 'uvs' | 'backUvs'> {
    return { ...(this.wide[0] ? { uvs: Float32Array.from(this.uv) } : {}), ...(this.wide[1] ? { backUvs: Float32Array.from(this.buv) } : {}) };
  }
}
/** 부품이 놓인 네모의 처음과 나중 → 무늬가 따라갈 만큼: 쪽마다 덜 옮겨 간 끝의 것 */
export const heldBy = (was: readonly [V3, V3], now: readonly [V3, V3]): V3 => [0, 1, 2].map((c) => { const [a, b] = [now[0][c]! - was[0][c]!, now[1][c]! - was[1][c]!]; return Math.abs(b) < Math.abs(a) - 1e-6 ? b : a; }) as V3;
