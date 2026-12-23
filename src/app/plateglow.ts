/**
 * 574차: 강조한 부품의 모서리(순수) — 다른 부품 뒤에 가려도 비쳐 보이게 코어의 선 강조로 그린다(platesview.ts).
 *
 * 부품은 노드 전체일 수도, 그물의 삼각형 구간일 수도 있어 모두 삼각형에서 구한다: 이웃한 두 삼각형이 20° 넘게 꺾였거나 이웃이 없는 변. 그래서 평평한 면을 나눈 금과 원통의 각은 나오지 않는다.
 */
import type { IndexRange } from 'opencad-viewer3d';
import type { Mesh3d } from 'opencad-viewer3d/types';
import { MAX_HIGHLIGHT_SEGMENTS, type SegmentSet } from './tree';

const FLAT = Math.cos((20 * Math.PI) / 180);

/** 그물마다의 삼각형 구간 → 모서리. 좌표는 첫 그물의 원점에서 */
export function creases(parts: Iterable<readonly [Mesh3d, readonly IndexRange[]]>): SegmentSet | null {
  let origin: readonly [number, number, number] | undefined;
  const points = new Map<string, number>();
  const at: number[] = [];
  /** 두 끝의 번호 → 처음 본 면의 법선, 꺾였는가, 몇 번 보았나 */
  const edges = new Map<number, { a: number; b: number; n: readonly number[]; sharp: boolean; seen: number }>();
  let first = true;
  for (const [m, ranges] of parts) {
    if (first) origin = m.origin as typeof origin;
    first = false;
    const d = [0, 1, 2].map((c) => (m.origin?.[c] ?? 0) - (origin?.[c] ?? 0));
    const P = m.positions;
    const id = (v: number): number => {
      const p = [0, 1, 2].map((c) => Math.fround(P[3 * v + c]! + d[c]!));
      const key = p.join();
      let i = points.get(key);
      if (i === undefined) {
        points.set(key, (i = at.length / 3));
        at.push(p[0]!, p[1]!, p[2]!);
      }
      return i;
    };
    for (const { start, count } of ranges)
      for (let t = start; t < start + count; t++) {
        const v = [0, 1, 2].map((k) => id(m.indices ? m.indices[3 * t + k]! : 3 * t + k));
        const [u, w] = [1, 2].map((k) => [0, 1, 2].map((c) => at[3 * v[k]! + c]! - at[3 * v[0]! + c]!)) as [number[], number[]];
        const n = [u[1]! * w[2]! - u[2]! * w[1]!, u[2]! * w[0]! - u[0]! * w[2]!, u[0]! * w[1]! - u[1]! * w[0]!];
        const l = Math.hypot(n[0]!, n[1]!, n[2]!);
        if (!l) continue;
        for (let c = 0; c < 3; c++) n[c]! /= l;
        for (let k = 0; k < 3; k++) {
          const [a, b] = [Math.min(v[k]!, v[(k + 1) % 3]!), Math.max(v[k]!, v[(k + 1) % 3]!)];
          const key = a * 0x4000000 + b;
          const e = edges.get(key);
          if (!e) edges.set(key, { a, b, n, sharp: false, seen: 1 });
          else {
            e.seen++;
            e.sharp ||= e.n[0]! * n[0]! + e.n[1]! * n[1]! + e.n[2]! * n[2]! < FLAT;
          }
        }
      }
  }
  const lit = [...edges.values()].filter((e) => e.sharp || e.seen < 2).slice(0, MAX_HIGHLIGHT_SEGMENTS);
  if (!lit.length) return null;
  const positions = new Float32Array(lit.length * 6);
  lit.forEach(({ a, b }, i) => [a, b].forEach((v, k) => [0, 1, 2].forEach((c) => (positions[6 * i + 3 * k + c] = at[3 * v + c]!))));
  return origin ? { positions, origin: [origin[0], origin[1], origin[2]] } : { positions };
}
