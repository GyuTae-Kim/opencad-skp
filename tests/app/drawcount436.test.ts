/**
 * 436차(DWG 532차 꼴 — 그리는 동안 센 정보 셈이 그리기에서 빼는 요소에도 남는 자리. 431차 「문자」 셈이 한 꼴이었다).
 * 태그 표의 「면 N」·풍선 「면 N · 모서리 N」(app/panel.ts — scene.ts tagStats)과 재질 표의 면 수(materials)가
 * 실제로 그린 면·모서리(그물 삼각형·선분 — stats)와 같은지, 그리기에서 빼는 꼴마다 본다:
 * ① 놓는 변환으로 넘치는 배치·코어 좌표 한도 밖 배치(395·434차 꼴) ② 삼각형으로 나누지 못한 면(넓이 0 — 경고와 함께 빠짐).
 * 판은 모두 2×3 사각형(삼각형 둘)이라 그린 면 수 = 삼각형 수 / 2, 모서리 하나 = 선분 하나.
 */
import { describe, expect, it } from 'vitest';
import type { SkpDefinition, SkpEdge, SkpEntities, SkpFace, SkpInstance, SkpModel } from '../../src/model';
import { buildSceneParts, type SceneParts } from '../../src/scene';
import { edgesFrom, facesFrom } from '../../src/entities';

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

const ring = (n: number): SkpEdge[] => Array.from({ length: n }, (_, i) => ({ a: i, b: (i + 1) % n, flags: 0 }));

/** XZ 평면(y = 0)에 선 2×3 판 하나 — 삼각형 둘·모서리 넷 */
function plate(instances: SkpInstance[] = []): SkpEntities {
  const face: SkpFace = { loops: [[0, 1, 2, 3]], normal: [0, -1, 0], flags: 0, loopEdges: [[0, 1, 2, 3]] };
  return { points: Float64Array.from([0, 0, 0, 2, 0, 0, 2, 0, 3, 0, 0, 3]), faces: facesFrom([face]), edges: edgesFrom(ring(4)), instances };
}

/** 판 하나 + 한 줄로 늘어선 네 점의 면(넓이 0 — 삼각형으로 나누지 못함)과 그 모서리 넷 */
function plateAndFlat(): SkpEntities {
  const good: SkpFace = { loops: [[0, 1, 2, 3]], normal: [0, -1, 0], flags: 0, loopEdges: [[0, 1, 2, 3]] };
  const flat: SkpFace = { loops: [[4, 5, 6, 7]], normal: [0, -1, 0], flags: 0, loopEdges: [[4, 5, 6, 7]] };
  const edges = [...ring(4), ...ring(4).map((e) => ({ a: e.a + 4, b: e.b + 4, flags: 0 }))];
  const points = Float64Array.from([0, 0, 0, 2, 0, 0, 2, 0, 3, 0, 0, 3, 10, 0, 0, 11, 0, 0, 12, 0, 0, 13, 0, 0]);
  return { points, faces: facesFrom([good, flat]), edges: edgesFrom(edges), instances: [] };
}

const inst = (definition: number, matrix: Float64Array): SkpInstance => ({ definition, matrix, flags: 0, kind: 'component' });

/** 고른 배율 s로 키우고 (x, y, z)에 놓기(열 우선) */
const place = (s: number, x = 0, y = 0, z = 0): Float64Array => Float64Array.from([s, 0, 0, 0, 0, s, 0, 0, 0, 0, s, 0, x, y, z, 1]);

const tagFaces = (p: SceneParts): number => p.tags.reduce((n, t) => n + t.faces, 0);
const tagEdges = (p: SceneParts): number => p.tags.reduce((n, t) => n + t.edges, 0);
const matFaces = (p: SceneParts): number => p.materials.reduce((n, m) => n + m.faces, 0);

/** 정보 셈(태그 면·모서리·재질 면)과 그린 수(삼각형 / 2·선분) */
function counts(p: SceneParts): { tagFaces: number; tagEdges: number; matFaces: number; drawnFaces: number; drawnEdges: number } {
  return { tagFaces: tagFaces(p), tagEdges: tagEdges(p), matFaces: matFaces(p), drawnFaces: p.stats.triangles / 2, drawnEdges: p.stats.segments };
}

const scene = (root: SkpEntities, defs?: Map<number, SkpDefinition>): SceneParts => buildSceneParts(model(root, defs), new Map(), 1);
const plateDef = (): Map<number, SkpDefinition> => new Map([[1, { id: 1, name: 'Plate', entities: plate() }]]);

describe('436차 그리기에서 빼는 요소 — 태그·재질 셈이 그린 면·모서리와 같다', () => {
  it('멀쩡한 장면(판 하나 + 배치 하나): 면 2·모서리 8을 셈과 그림이 함께 센다', () => {
    const p = scene(plate([inst(1, place(1, 5))]), plateDef());
    expect(counts(p)).toEqual({ tagFaces: 2, tagEdges: 8, matFaces: 2, drawnFaces: 2, drawnEdges: 8 });
  });

  it.each([
    ['배율 1e308로 넘치는 배치', place(1e308)],
    ['코어 좌표 한도 밖(1e300)으로 옮긴 배치', place(1, 1e300)],
  ])('%s — 빠진 배치의 면·모서리는 셈에도 들지 않는다', (_name, matrix) => {
    const p = scene(plate([inst(1, place(1, 5)), inst(1, matrix)]), plateDef());
    const c = counts(p);
    expect(c.drawnFaces).toBe(2);
    expect(c).toEqual({ tagFaces: c.drawnFaces, tagEdges: c.drawnEdges, matFaces: c.drawnFaces, drawnFaces: c.drawnFaces, drawnEdges: c.drawnEdges });
  });

  it('삼각형으로 나누지 못한 면(넓이 0)은 경고와 함께 빠지고 면 셈에도 들지 않는다(모서리는 그대로 그림)', () => {
    const p = scene(plateAndFlat());
    expect(p.warnings.some((w) => w.startsWith('삼각형으로 나누지 못한 면'))).toBe(true);
    expect(counts(p)).toEqual({ tagFaces: 1, tagEdges: 8, matFaces: 1, drawnFaces: 1, drawnEdges: 8 });
  });
});
