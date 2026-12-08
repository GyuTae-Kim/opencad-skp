/**
 * 434차(432·433차가 두 번 남긴 꼴 — 이미지 개체 모서리가 놓는 변환으로 넘침).
 * 이미지 개체는 그림 한 장을 면 하나로 품은 정의의 배치(kind 'image')이고, 그 면은 보통 면과 같은 길(scene.ts emit)로 그린다.
 * 읽기는 꼭짓점(387차 pointOk)과 배치 칸(386차 placementOk)을 저마다 상한(PLACEMENT_MAX) 안으로 거르지만, 겹친 배치를 곱한 세계 자리는 보지 않았다 —
 * 배율 1e13 배치 셋이면 모서리가 4e39로 Float32 밖, 스물다섯이면 f64도 넘친다. 고치기 전: 그물 좌표에 무한·NaN이 들고(같은 그물의 멀쩡한 면까지)
 * 장면 상자가 4e39로 넓어지며(화면 맞춤이 멀쩡한 면을 점으로) 경고는 없었다.
 * 고친 뒤: 놓은 범위 상자가 유한하지 않거나 Float32 밖인 배치는 그리지 않고 386차와 같은 원문 「정의·변환이 없는 인스턴스를 건너뛰었습니다」로 알린다.
 */
import { describe, expect, it } from 'vitest';
import type { SkpDefinition, SkpEntities, SkpInstance, SkpModel } from '../../src/model';
import { buildSceneParts, type SceneParts } from '../../src/scene';
import { edgesFrom, facesFrom } from '../../src/entities';

const SKIPPED = '정의·변환이 없는 인스턴스를 건너뛰었습니다';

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

/** 고른 배율 s로 키우기(열 우선) */
const place = (s: number): Float64Array => Float64Array.from([s, 0, 0, 0, 0, s, 0, 0, 0, 0, s, 0, 0, 0, 0, 1]);

/** 바닥(z=0)에 놓인 정사각 면 하나(한 변 w) — 원점에서 x0만큼 */
function quad(x0: number, w: number): SkpEntities {
  return ents({
    points: Float64Array.from([x0, 0, 0, x0 + w, 0, 0, x0 + w, w, 0, x0, w, 0]),
    faces: facesFrom([{ loops: [[0, 1, 2, 3]], normal: [0, 0, 1], flags: 0 }]),
  });
}

/** 432차 틀: 배율 10 이미지 개체(그림 면 한 변 w)와 바깥(배율 1)의 멀쩡한 면(-50~-40) */
function scene(w: number): SceneParts {
  const defs = new Map<number, SkpDefinition>([[1, { id: 1, name: 'Image', entities: quad(0, w), kind: 'image' }]]);
  const root = quad(-50, 10);
  root.instances = [{ definition: 1, matrix: place(10), flags: 0, kind: 'image' }];
  return buildSceneParts(model(root, defs), new Map(), 1);
}

/** 파일 꼴: 이미지(한 변 4)를 배율 1e13 배치 n겹 안에(칸마다 상한 안) — 바깥에 그 사슬 copies개와 멀쩡한 면(-50~-40) */
function chain(n: number, copies = 1): SceneParts {
  const defs = new Map<number, SkpDefinition>([[1, { id: 1, name: 'Image', entities: quad(0, 4), kind: 'image' }]]);
  const kindAt = (k: number): SkpInstance['kind'] => (k === 1 ? 'image' : 'component');
  for (let k = 2; k <= n; k++) {
    const e = ents();
    e.instances = [{ definition: k - 1, matrix: place(1e13), flags: 0, kind: kindAt(k - 1) }];
    defs.set(k, { id: k, name: `C${k}`, entities: e });
  }
  const root = quad(-50, 10);
  root.instances = Array.from({ length: copies }, () => ({ definition: n, matrix: place(1e13), flags: 0, kind: kindAt(n) }));
  return buildSceneParts(model(root, defs), new Map(), 1);
}

const finite = (a: ArrayLike<number> | undefined): boolean => !a || Array.from(a).every(Number.isFinite);
const meshesFinite = (p: SceneParts): boolean => p.meshes.every((m) => finite(m.positions));
/** 장면 상자 위 끝의 가장 큰 |값| */
const bmax = (p: SceneParts): number => (p.bounds ? Math.max(...Array.from(p.bounds.max).map(Math.abs)) : -1);

describe('434차 놓는 변환으로 넘치는 이미지 개체 모서리 — 그리지 않고 알린다', () => {
  it('그대로: 멀쩡한 이미지(배율 10)·한 겹(4e13)·두 겹(4e26 — Float32 안)은 그리고 경고 0', () => {
    for (const p of [scene(4), chain(1), chain(2)]) {
      expect(meshesFinite(p)).toBe(true);
      expect(p.stats.triangles).toBe(4);
      expect(p.warnings).toEqual([]);
    }
    expect(bmax(chain(2))).toBe(4e26);
  });

  it('배율 1e13 세 겹(모서리 4e39 — Float32 밖): 그 배치를 그리지 않아 그물 유한·상자는 멀쩡한 면만, 알림 하나', () => {
    const p = chain(3);
    expect(meshesFinite(p)).toBe(true);
    expect(p.stats.triangles).toBe(2);
    expect(bmax(p)).toBe(40);
    expect(p.warnings).toEqual([SKIPPED]);
  });

  it('배율 1e13 스물다섯 겹(f64도 넘침)·432차 틀의 날 꼭짓점 1e308 × 10도 같다', () => {
    for (const p of [chain(25), scene(1e308)]) {
      expect(meshesFinite(p)).toBe(true);
      expect(p.stats.triangles).toBe(2);
      expect(bmax(p)).toBe(40);
      expect(p.warnings).toEqual([SKIPPED]);
    }
  });

  it('넘치는 배치 둘도 원문 한 줄(수를 이어 붙이지 않음 — 240차 문장부호 감사)', () => {
    const p = chain(3, 2);
    expect(meshesFinite(p)).toBe(true);
    expect(p.stats.triangles).toBe(2);
    expect(p.warnings).toEqual([SKIPPED]);
  });
});
