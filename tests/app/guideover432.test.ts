/**
 * 432차(431차를 잇는 꼴 — 날 점만 유한 검사하고 놓은 뒤 넘친 값은 안 보는 다른 주석).
 * 보조선·보조점은 장면 쌓기(scene.ts collectAnnotations)가 날 칸(g.point)만 isVec로 보고 깨진 것을 「깨진 보조점/보조선」으로 알린다.
 * 치수(406차 — linearLayout·반지름 값 셈 뒤 유한 검사)·단면(392차 — 놓은 평면의 가장 가까운 점 pointOk)·글(431차)은 놓은 뒤 값도 본다.
 * 여기서 보는 꼴: 날 칸은 유한한데 놓는 변환(배치 배율)을 거치며 넘쳐 그릴 수 없는 자리가 되는 보조점·보조선 —
 * 보조점은 무한 좌표 그대로 점 묶음(PointSet3d)에 들고, 보조선은 그리기 고리(선분이 유한하지 않으면 건너뜀)에서 경고 없이 빠진다.
 */
import { describe, expect, it } from 'vitest';
import type { SkpDefinition, SkpEntities, SkpGuide, SkpInstance, SkpModel } from '../../src/model';
import { buildSceneParts, type SceneParts } from '../../src/scene';
import { edgesFrom, facesFrom } from '../../src/entities';

const BROKEN_POINT = '깨진 보조점을 건너뛰었습니다';
const BROKEN_LINE = '깨진 보조선을 건너뛰었습니다';
const count = (w: readonly string[], s: string): number => w.filter((x) => x === s).length;

function ents(o: Partial<SkpEntities> = {}): SkpEntities {
  return { points: new Float64Array(), faces: facesFrom([]), edges: edgesFrom([]), instances: [], ...o };
}

function model(root: SkpEntities, definitions = new Map<number, SkpDefinition>()): SkpModel {
  return {
    materials: new Map(),
    layers: new Map([[1, 'Layer0']]),
    defaultLayer: 1,
    definitions,
    root,
    counts: { vertices: 0, edges: 0, faces: 0, instances: root.instances.length },
    warnings: [],
  };
}

const inst = (definition: number, matrix: Float64Array): SkpInstance => ({ definition, matrix, flags: 0, kind: 'component' });

/** 고른 배율 s로 키우기(열 우선) */
const place = (s: number): Float64Array => Float64Array.from([s, 0, 0, 0, 0, s, 0, 0, 0, 0, s, 0, 0, 0, 0, 1]);

const gPoint = (point: [number, number, number]): SkpGuide => ({ flags: 0, kind: 'point', point });
const gSegment = (start: [number, number, number], end: [number, number, number]): SkpGuide => ({ flags: 0, kind: 'line', point: start, start, end });
const gInfinite = (point: [number, number, number]): SkpGuide => ({ flags: 0, kind: 'line', point, direction: [1, 0, 0] });

/** 배율 10 컴포넌트 안에 guides를 두고, 바깥(배율 1)에 멀쩡한 보조점 하나 */
function scene(guides: SkpGuide[]): SceneParts {
  const defs = new Map<number, SkpDefinition>([[1, { id: 1, name: 'Guides', entities: ents({ guides }) }]]);
  return buildSceneParts(model(ents({ guides: [gPoint([1, 2, 3])], instances: [inst(1, place(10))] }), defs), new Map(), 1);
}

const pointCount = (p: SceneParts): number => p.points.reduce((n, s) => n + s.positions.length / 3, 0);
const allFinite = (p: SceneParts): boolean => [...p.points, ...p.lines].every((s) => Array.from(s.positions).every(Number.isFinite));

describe('432차 놓는 변환으로 넘치는 보조점·보조선 — 그리지 않으면 알린다', () => {
  it('멀쩡한 보조점·보조선은 그대로: 배율 10 컴포넌트 안에서도 점·선이 남고 깨진 경고 0', () => {
    const p = scene([gPoint([4, 5, 6]), gSegment([0, 0, 0], [1, 0, 0]), gInfinite([0, 1, 0])]);
    expect(pointCount(p)).toBe(2);
    expect(p.lines.length).toBeGreaterThan(0);
    expect(allFinite(p)).toBe(true);
    expect(count(p.warnings, BROKEN_POINT)).toBe(0);
    expect(count(p.warnings, BROKEN_LINE)).toBe(0);
  });

  it('배치 배율 10으로 넘치는 보조점(1e308) — 무한 좌표를 점 묶음에 넣지 않고 「깨진 보조점」으로 한 번 알린다', () => {
    const p = scene([gPoint([1e308, 0, 0]), gPoint([0, 0, -1e308])]);
    expect(pointCount(p)).toBe(1);
    expect(allFinite(p)).toBe(true);
    expect(count(p.warnings, BROKEN_POINT)).toBe(1);
  });

  it('배치 배율 10으로 넘치는 끝 있는 보조선 — 경고 없이 빠지지 않고 「깨진 보조선」으로 한 번 알린다', () => {
    const p = scene([gSegment([0, 0, 0], [1e308, 0, 0])]);
    expect(allFinite(p)).toBe(true);
    expect(count(p.warnings, BROKEN_LINE)).toBe(1);
  });

  it('배치 배율 10으로 넘치는 끝없는 보조선(지나는 점 1e308)도 「깨진 보조선」으로 알린다', () => {
    const p = scene([gInfinite([0, 1e308, 0])]);
    expect(allFinite(p)).toBe(true);
    expect(count(p.warnings, BROKEN_LINE)).toBe(1);
  });

  it('그대로: 놓아도 유한한 큰 보조점(1e300 × 10)은 점 묶음에 남고 경고 0', () => {
    const p = scene([gPoint([1e300, 0, 0])]);
    expect(pointCount(p)).toBe(2);
    expect(count(p.warnings, BROKEN_POINT)).toBe(0);
  });
});
