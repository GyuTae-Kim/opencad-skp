import { describe, expect, it } from 'vitest';
import type { SkpMaterialInfo } from '../src/materials';
import { FLAG_HIDDEN, type SkpDefinition, type SkpEdge, type SkpEntities, type SkpFace, type SkpInstance, type SkpModel } from '../src/model';
import { buildSceneParts } from '../src/scene';
import { edgesFrom, facesFrom } from '../src/entities';
import { checkMesh, type SceneIssue } from 'opencad-viewer3d/sceneissues';

/** XZ 평면(y = 0)에 선 2×3 판 하나(앞 = −Y)와 모서리 넷 — 2D 사람처럼 */
function cutout(): SkpEntities {
  const face: SkpFace = { loops: [[0, 1, 2, 3]], normal: [0, -1, 0], flags: 0, loopEdges: [[0, 1, 2, 3]] };
  const edges: SkpEdge[] = [0, 1, 2, 3].map((i) => ({ a: i, b: (i + 1) % 4, flags: 0 }));
  return { points: Float64Array.from([0, 0, 0, 2, 0, 0, 2, 0, 3, 0, 0, 3]), faces: facesFrom([face]), edges: edgesFrom(edges), instances: [] };
}

/** 바닥 정사각형 하나(보통 형상) */
function floor(): SkpEntities {
  const face: SkpFace = { loops: [[0, 1, 2, 3]], normal: [0, 0, 1], flags: 0 };
  const edges: SkpEdge[] = [0, 1, 2, 3].map((i) => ({ a: i, b: (i + 1) % 4, flags: 0 }));
  return { points: Float64Array.from([0, 0, 0, 10, 0, 0, 10, 10, 0, 0, 10, 0]), faces: facesFrom([face]), edges: edgesFrom(edges), instances: [] };
}

/** z축 둘레 deg도 돌리고 (x, y, z)에 놓기(열 우선) */
function placeAt(x: number, y: number, z: number, deg = 0): Float64Array {
  const c = Math.cos((deg * Math.PI) / 180);
  const s = Math.sin((deg * Math.PI) / 180);
  return Float64Array.from([c, s, 0, 0, -s, c, 0, 0, 0, 0, 1, 0, x, y, z, 1]);
}

function model(): SkpModel {
  const g = (definition: number, matrix: Float64Array, o: Partial<SkpInstance> = {}): SkpInstance => ({ definition, matrix, flags: 0, kind: 'component', ...o });
  const group: SkpEntities = { ...floor(), instances: [g(1, placeAt(5, 5, 0))] };
  const defs = new Map<number, SkpDefinition>([
    [1, { id: 1, name: 'Person', entities: cutout(), behavior: { alwaysFaceCamera: true, cutsOpening: false, shadowsFaceSun: true } }],
    [2, { id: 2, name: 'Floor', entities: floor() }],
    [3, { id: 3, name: 'Yard', entities: group }],
  ]);
  return {
    materials: new Map(),
    layers: new Map([[1, 'Layer0']]),
    defaultLayer: 1,
    definitions: defs,
    root: { points: new Float64Array(), faces: facesFrom([]), edges: edgesFrom([]), instances: [g(1, placeAt(0, 0, 0)), g(1, placeAt(10, 0, 0, 90)), g(2, placeAt(0, 20, 0)), g(3, placeAt(30, 0, 0), { kind: 'group' })] },
    counts: { vertices: 0, edges: 0, faces: 0, instances: 4 },
    warnings: [],
  };
}
const NO_MATS = new Map<string, SkpMaterialInfo>();

describe('"항상 카메라 보기" 컴포넌트(코어 billboard)', () => {
  it('배치마다 따로 모은 그물에 원점·앞 방향을 달고, 모서리는 그 그물의 윤곽선으로 함께 돌린다', () => {
    const p = buildSceneParts(model(), NO_MATS, 1, { outline: true });
    const bbs = p.meshes.filter((m) => m.billboard);
    expect(bbs.length).toBe(3);
    const at = (x: number, y: number): (typeof bbs)[number] => bbs.find((m) => m.billboard!.origin[0] === x && m.billboard!.origin[1] === y)!;
    const first = at(0, 0).billboard!;
    expect(first.axis).toBe('z');
    expect(first.origin.map((v) => v + 0)).toEqual([0, 0, 0]);
    expect(first.front!.map((v) => v + 0)).toEqual([0, -1, 0]);
    // z축 90° 돌린 배치: 컴포넌트 −Y가 세계 +X 쪽
    const turned = at(10, 0).billboard!;
    expect(turned.front![0]).toBeCloseTo(1, 12);
    expect(turned.front![1]).toBeCloseTo(0, 12);
    // 그룹 안의 배치(그룹 (30,0) + (5,5))
    expect(at(35, 5)).toBeDefined();
    for (const m of bbs) expect(m.edges!.length / 6).toBe(4);
    // 카메라를 보는 배치의 모서리는 선분 묶음에 들지 않는다(바닥 둘만 — 바로 놓인 바닥·그룹 바닥)
    const segs = p.lines.reduce((n, l) => n + l.positions.length / 6, 0);
    expect(segs).toBe(8);
    // 태그 통계의 모서리 수에는 넣는다
    expect(p.tags.find((t) => t.name === 'Layer0')!.edges).toBe(8 + 12);
    // 보통 형상은 그대로
    expect(p.meshes.filter((m) => !m.billboard).every((m) => m.edges === undefined)).toBe(true);
  });

  it('나누는 단계보다 깊은 카메라 보기 노드도 따로 나눈다(항목째 숨기기)', () => {
    const p = buildSceneParts(model(), NO_MATS, 1, { outline: true, maxSplitItems: 1 });
    const t = p.tree!;
    expect(t.splitDepth).toBe(1);
    // 그룹(노드 3) 안의 사람(깊이 2)
    const deep = [...Array(t.count).keys()].find((i) => t.depth[i] === 2)!;
    expect(t.meshFirst[deep]).toBeGreaterThanOrEqual(0);
    expect(t.meshEnd[deep]! - t.meshFirst[deep]!).toBe(1);
    expect(p.meshes[t.meshFirst[deep]!]!.billboard!.origin).toEqual([35, 5, 0]);
    // 그 조상(그룹)의 범위에도 든다
    const yard = t.parent[deep]!;
    expect(t.meshFirst[yard]).toBeLessThanOrEqual(t.meshFirst[deep]!);
    expect(t.meshEnd[yard]).toBeGreaterThanOrEqual(t.meshEnd[deep]!);
  });

  it('모서리는 같은 태그의 그물에 실어 태그를 숨기면 함께 숨는다(556차: 그 태그의 면이 없으면 삼각형 없는 제 그물 — 전에는 다른 태그의 첫 그물을 따라 숨었다)', () => {
    // 판 둘: 왼쪽 판·모서리는 Layer0, 오른쪽 판·모서리는 Glass, 모서리 하나는 면 없는 Lines 태그
    const pts = Float64Array.from([0, 0, 0, 2, 0, 0, 2, 0, 3, 0, 0, 3, 3, 0, 0, 5, 0, 0, 5, 0, 3, 3, 0, 3, 0, 0, 4, 5, 0, 4]);
    const quad = (o: number, layer: number): SkpFace => ({ loops: [[o, o + 1, o + 2, o + 3]], normal: [0, -1, 0], flags: 0, layer });
    const ring = (o: number, layer: number): SkpEdge[] => [0, 1, 2, 3].map((i) => ({ a: o + i, b: o + ((i + 1) % 4), flags: 0, layer }));
    const ents: SkpEntities = { points: pts, faces: facesFrom([quad(0, 1), quad(4, 2)]), edges: edgesFrom([...ring(0, 1), ...ring(4, 2), { a: 8, b: 9, flags: 0, layer: 3 }]), instances: [] };
    const m: SkpModel = {
      materials: new Map(),
      layers: new Map([
        [1, 'Layer0'],
        [2, 'Glass'],
        [3, 'Lines'],
      ]),
      defaultLayer: 1,
      definitions: new Map([[1, { id: 1, name: 'Sign', entities: ents, behavior: { alwaysFaceCamera: true, cutsOpening: false, shadowsFaceSun: true } }]]),
      root: { points: new Float64Array(), faces: facesFrom([]), edges: edgesFrom([]), instances: [{ definition: 1, matrix: placeAt(0, 0, 0), flags: 0, kind: 'component' }] },
      counts: { vertices: 0, edges: 0, faces: 0, instances: 1 },
      warnings: [],
    };
    const p = buildSceneParts(m, NO_MATS, 1, { outline: true });
    const bbs = p.meshes.filter((x) => x.billboard);
    expect(bbs.map((x) => x.group).sort()).toEqual(['Glass', 'Layer0', 'Lines']);
    const of = (tag: string) => bbs.find((x) => x.group === tag)!;
    // Glass 판의 모서리 넷은 Glass 그물에, Layer0 넷은 Layer0 그물에, 면 없는 Lines 하나는 제 그물에
    expect(of('Glass').edges!.length / 6).toBe(4);
    expect(of('Layer0').edges!.length / 6).toBe(4);
    expect([...of('Lines').edges!]).toEqual([0, 0, 4, 5, 0, 4]);
    expect(of('Lines').indices).toHaveLength(0);
    // 재질 목록은 면이 있는 그물만 센다
    expect(p.materials.flatMap((x) => x.meshIds)).not.toContain(of('Lines').id);
    expect(Math.min(...Array.from(of('Glass').edges!).filter((_, i) => i % 3 === 0))).toBe(3);
    expect(p.tags.find((t) => t.name === 'Glass')!.edges).toBe(4);
  });

  it('556차: 선으로만 그린(면이 없거나 면을 숨긴) 카메라 보기 컴포넌트도 빠지지 않고 배치마다 윤곽선으로 돌린다', () => {
    const line = (o: Partial<SkpFace> | null): SkpEntities => ({ points: Float64Array.from([-1, 0, 0, 1, 0, 3, 1, 0, 0, -1, 0, 3]), faces: facesFrom(o ? [{ loops: [[0, 2, 1, 3]], normal: [0, -1, 0], flags: 0, ...o }] : []), edges: edgesFrom([{ a: 0, b: 1, flags: 0 }, { a: 2, b: 3, flags: 0 }]), instances: [] });
    const of = (ents: SkpEntities, at = [7, 5, 0]): ReturnType<typeof buildSceneParts> => {
      const m = model();
      const far = placeAt(at[0]!, at[1]!, at[2]!, 90);
      m.definitions.set(1, { id: 1, name: 'Tree', entities: ents, behavior: { alwaysFaceCamera: true, cutsOpening: false, shadowsFaceSun: true } });
      m.root.instances = [{ definition: 1, matrix: far, flags: 0, kind: 'component' }, { definition: 1, matrix: placeAt(0, 0, 0), flags: 0, kind: 'component' }];
      return buildSceneParts(m, NO_MATS, 1, { outline: true });
    };
    for (const p of [of(line(null)), of(line({ flags: FLAG_HIDDEN }))]) {
      const bbs = p.meshes.filter((x) => x.billboard);
      expect(bbs.map((x) => [...x.edges!].map(Math.round))).toEqual([
        [7, 4, 0, 7, 6, 3, 7, 6, 0, 7, 4, 3],
        [-1, 0, 0, 1, 0, 3, 1, 0, 0, -1, 0, 3],
      ]);
      expect(bbs.map((x) => x.billboard!.origin)).toEqual([[7, 5, 0], [0, 0, 0]]);
      expect(bbs[0]!.billboard!.front![0]).toBeCloseTo(1, 12);
      // 삼각형 없이 점만(범위·맞춰 보기), 선 묶음에는 겹쳐 담지 않음, 노드마다 제 그물(숨기기·강조)
      expect(bbs.map((x) => [x.indices!.length, x.positions.length])).toEqual([[0, 12], [0, 12]]);
      expect(p.lines.filter((l) => !/hidden|soft/.test(l.id))).toEqual([]);
      const t = p.tree!;
      expect([0, 1].map((n) => t.meshEnd[n]! - t.meshFirst[n]!)).toEqual([1, 1]);
      expect(p.materials.filter((x) => x.faces > 0 || x.meshIds.length)).toEqual([]);
      // 코어가 받아들인다(고칠 것·건너뛸 것 없음)
      const issues: SceneIssue[] = [];
      expect(bbs.map((x) => checkMesh(x, issues))).toEqual(bbs);
      expect(issues).toEqual([]);
    }
    // 원점에서 먼 배치: 점·윤곽선은 그물 원점에서 잰 값(32비트 수로 뭉개지지 않게)
    const [farOne] = of(line(null), [3e6 + 0.25, 0, 0]).meshes.filter((x) => x.billboard);
    expect(farOne!.origin).toEqual([3e6, 0, 0]);
    expect([...farOne!.positions].slice(0, 3)).toEqual([0.25, -1, 0]);
  });
});
