/**
 * 455차(작업자 — 453차 후보 표 1 「묶음 원점 = 첫 정점」, 셈만): 장면 쌓기(src/scene.ts farCell)는 그물마다 첫 정점(변환 뒤)이
 * 먼 칸이면 그 점을 반올림한 원점으로 그물 전체를 Float32 상대 좌표로 옮긴다. 재질 없는 뿌리 한 그물에 먼 면(지도 좌표 꼴
 * x 1.6e8 인치 — 정점 상한 1e15 안)과 가까운 면(0~100)이 함께 있으면, 첫 면이 어느 쪽이냐에 따라 다른 쪽 꼭짓점이
 * Float32 칸(그 크기에서 16 인치)으로 거칠어진다 — 같은 모형이 면 차례만 바뀌어도 거친 쪽이 바뀐다.
 * 어느 쪽을 정확히 둘지는 설계 거리(454차 빼는 것 「farCell」)라 고치지 않고 지금 값을 셈으로 고정한다.
 * 고치면(예: 면마다 자기 칸에 담기) 이 시험의 어긋난 수를 0으로 바꾼다.
 */
import { describe, expect, it } from 'vitest';
import type { Scene3d } from 'opencad-viewer3d/types';
import { skpToScene } from '../../src/index';
import { edge, entities, face, modelDat, skpFile, vertex } from '../build';

type V3 = [number, number, number];

const PLANE: [number, number, number, number] = [0, 0, 1, 0];
/** 먼 면의 x(인치) — UTM 북향 4000 km 꼴 지도 좌표 */
const FAR = 1.6e8;

const sqPts = (x: number, y: number): V3[] => [
  [x, y, 0],
  [x + 100, y, 0],
  [x + 100, y + 100, 0],
  [x, y + 100, 0],
];
const sq = (id0: number, pts: V3[]) => ({
  vertices: pts.map((p, k) => vertex(id0 + k, p[0], p[1], p[2])),
  edges: [0, 1, 2, 3].map((k) => edge(id0 + 10 + k, id0 + k, id0 + ((k + 1) % 4))),
});
const loopOf = (id0: number): [number, boolean][][] => [[0, 1, 2, 3].map((k) => [id0 + 10 + k, false] as [number, boolean])];

/** 재질 없는 뿌리 한 그물 — 정사각형 면을 주어진 차례로(첫 면의 첫 정점이 그물 원점을 정한다) */
function open(parts: { id0: number; x: number }[]): Scene3d {
  const sqs = parts.map((p) => ({ id0: p.id0, ...sq(p.id0, sqPts(p.x, 0)) }));
  const model = modelDat({
    root: entities(undefined, {
      vertices: sqs.flatMap((q) => q.vertices),
      edges: sqs.flatMap((q) => q.edges),
      faces: sqs.map((q) => face(q.id0 + 50, PLANE, loopOf(q.id0))),
    }),
  });
  return skpToScene(skpFile(model), { name: 'far.skp' });
}

/** 장면 그물 정점의 세계 좌표(Float32 위치 + 그물 원점, f64로 더함) */
function worldVerts(s: Scene3d): V3[] {
  const out: V3[] = [];
  for (const m of s.meshes) {
    const P = m.positions;
    const o = m.origin ?? [0, 0, 0];
    for (let v = 0; v + 2 < P.length; v += 3) out.push([P[v]! + o[0]!, P[v + 1]! + o[1]!, P[v + 2]! + o[2]!]);
  }
  return out;
}

/** x에 놓은 정사각형 면의 정확한 꼭짓점 넷마다 가장 가까운 장면 정점까지 거리(인치) */
function cornerErr(s: Scene3d, x: number): number[] {
  const W = worldVerts(s);
  return sqPts(x, 0).map((c) => Math.min(...W.map((w) => Math.hypot(w[0] - c[0], w[1] - c[1], w[2] - c[2]))));
}

const off = (errs: number[]): number => errs.filter((e) => e > 1e-6).length;

describe('묶음 원점 = 첫 정점(farCell) — 먼 면과 가까운 면이 한 그물일 때(455차 셈)', () => {
  it('입력: 먼 면이 먼저면 그물 원점이 먼 쪽으로 잡히고 두 면 정점이 모두 장면에 있다', () => {
    const s = open([
      { id0: 200, x: FAR },
      { id0: 100, x: 0 },
    ]);
    expect(s.meshes.some((m) => Math.abs((m.origin ?? [0, 0, 0])[0]! - FAR) <= 100)).toBe(true);
    expect(worldVerts(s).length).toBeGreaterThanOrEqual(8);
  });

  it('(ㄱ) 먼 면 먼저: 가까운 면 꼭짓점 넷 가운데 둘이 4 인치 어긋남(지금 값 고정), 먼 면은 정확', () => {
    const s = open([
      { id0: 200, x: FAR },
      { id0: 100, x: 0 },
    ]);
    const near = cornerErr(s, 0);
    expect(Math.max(...near)).toBe(4);
    expect(off(near)).toBe(2);
    expect(Math.max(...cornerErr(s, FAR))).toBe(0);
  });

  it('(ㄴ) 가까운 면 먼저: 가까운 면은 정확하고 먼 면 꼭짓점 둘이 4 인치 어긋남 — 면 차례만 바꿔 거친 쪽이 바뀜', () => {
    const s = open([
      { id0: 100, x: 0 },
      { id0: 200, x: FAR },
    ]);
    expect(Math.max(...cornerErr(s, 0))).toBe(0);
    const far = cornerErr(s, FAR);
    expect(Math.max(...far)).toBe(4);
    expect(off(far)).toBe(2);
  });

  it('대조: 한 면만 있는 그물은 가깝든 멀든 꼭짓점 오차 0', () => {
    expect(Math.max(...cornerErr(open([{ id0: 100, x: 0 }]), 0))).toBe(0);
    expect(Math.max(...cornerErr(open([{ id0: 200, x: FAR }]), FAR))).toBe(0);
  });
});
