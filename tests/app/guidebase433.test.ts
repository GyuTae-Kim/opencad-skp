/**
 * 433차(432차 갈래 나머지 — 점선으로 보이는 보조점의 기준점).
 * 보조점은 기준점(g.start)이 있으면 기준점에서 보조점까지 점선을 함께 그린다(scene.ts collectAnnotations).
 * 432차는 놓는 변환(배치 배율)으로 넘친 보조점 자리(P)를 「깨진 보조점」으로 뺐지만, 기준점은 날 칸만 isVec로 보고
 * 놓은 뒤 값은 보지 않았다. 여기서 보는 꼴: 날 칸은 유한한데 배율 10으로 넘치는 기준점 —
 * 날 칸이 깨진 기준점(NaN)과 같게 다뤄야 한다(보조점은 그리고 점선만 안 그림, 경고·그림 목록이 같음, 무한 값이 장면 조각에 새지 않음).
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
/** 기준점(start)에서 점선이 이어지는 보조점 */
const gBase = (point: [number, number, number], start: [number, number, number]): SkpGuide => ({ flags: 0, kind: 'point', point, start });

/** 배율 10 컴포넌트 안에 guides를 두고, 바깥(배율 1)에 멀쩡한 보조점 하나 */
function scene(guides: SkpGuide[]): SceneParts {
  const defs = new Map<number, SkpDefinition>([[1, { id: 1, name: 'Guides', entities: ents({ guides }) }]]);
  return buildSceneParts(model(ents({ guides: [gPoint([1, 2, 3])], instances: [inst(1, place(10))] }), defs), new Map(), 1);
}

const pointCount = (p: SceneParts): number => p.points.reduce((n, s) => n + s.positions.length / 3, 0);
const lineVerts = (p: SceneParts): number => p.lines.reduce((n, s) => n + s.positions.length / 3, 0);
const allFinite = (p: SceneParts): boolean => [...p.points, ...p.lines].every((s) => Array.from(s.positions).every(Number.isFinite));

/** 장면 조각 안(경계·주석 범위 등 모든 칸)을 깊이 훑어 유한하지 않은 수의 개수 */
function nonFinite(o: unknown, seen = new WeakSet<object>()): number {
  if (typeof o === 'number') return Number.isFinite(o) ? 0 : 1;
  if (o === null || typeof o !== 'object') return 0;
  if (seen.has(o)) return 0;
  seen.add(o);
  if (ArrayBuffer.isView(o)) {
    if (o instanceof DataView) return 0;
    return Array.from(o as unknown as ArrayLike<number>).filter((v) => typeof v === 'number' && !Number.isFinite(v)).length;
  }
  const vals = o instanceof Map ? [...o.values()] : o instanceof Set ? [...o] : Object.values(o);
  return vals.reduce((n: number, v) => n + nonFinite(v, seen), 0);
}

/** 대조: 날 칸이 깨진 기준점 — 보조점은 그리고 점선만 안 그림 */
const rawBroken = (): SceneParts => scene([gBase([4, 5, 6], [Number.NaN, 0, 0])]);

describe('433차 놓는 변환으로 넘치는 보조점 기준점 — 날 칸이 깨진 기준점과 같게', () => {
  it('멀쩡한 기준점은 그대로: 배율 10 안에서 보조점·점선이 남고 깨진 경고 0', () => {
    const p = scene([gBase([4, 5, 6], [0, 0, 0])]);
    expect(pointCount(p)).toBe(2);
    expect(lineVerts(p)).toBeGreaterThan(lineVerts(rawBroken()));
    expect(allFinite(p)).toBe(true);
    expect(nonFinite(p)).toBe(nonFinite(rawBroken()));
    expect(count(p.warnings, BROKEN_POINT)).toBe(0);
    expect(count(p.warnings, BROKEN_LINE)).toBe(0);
  });

  it('배치 배율 10으로 넘치는 기준점(1e308) — 보조점은 남고, 무한 값이 장면 조각에 새지 않으며 경고·선은 깨진 기준점과 같다', () => {
    const over = scene([gBase([4, 5, 6], [1e308, 0, 0])]);
    const ref = rawBroken();
    expect(pointCount(over)).toBe(2);
    expect(allFinite(over)).toBe(true);
    expect(nonFinite(over)).toBe(nonFinite(ref));
    expect(over.warnings).toEqual(ref.warnings);
    expect(lineVerts(over)).toBe(lineVerts(ref));
  });

  it('그대로: 놓아도 유한한 큰 기준점(1e30 × 10)은 점선이 그려진다', () => {
    const big = scene([gBase([4, 5, 6], [1e30, 0, 0])]);
    expect(pointCount(big)).toBe(2);
    expect(lineVerts(big)).toBeGreaterThan(lineVerts(rawBroken()));
    expect(allFinite(big)).toBe(true);
    expect(nonFinite(big)).toBe(nonFinite(rawBroken()));
  });
});
