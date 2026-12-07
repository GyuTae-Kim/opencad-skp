/**
 * 428차: 그룹·컴포넌트 변환 행렬이 특이(행렬식 0 — 한 평면·한 선·한 점으로 납작)하거나 아주 작은 배율일 때 법선(역전치 = 여인수 행렬)을 쓰는 자리.
 *
 * (가) 그리기 길(scene.ts putNormals): STEP 406차 꼴(역행렬이 특이하면 단위 행렬로 놓아 틀린 자리에 말없이 그림)은 SKP에 없다 — 행렬 역을 셈하지 않고
 * 여인수 행렬로 법선을 옮긴다. 한 평면으로 납작하면 법선은 ±상 평면 법선(넓이가 남는 면)이거나 0(넓이 0인 삼각형 — 보이지 않음), 한 선·한 점·아주 작은
 * 배율(1e-170 — Float32 좌표도 0)이면 모두 0, 비유한 칸은 386차 placementOk가 읽기에서 막는다. 그리는 값이 바뀌는 자리가 0이라 가드로 굳힌다.
 *
 * (나) 치수 법선(scene-annotations.ts xfNormal): 단위로 만드는 `unit`의 절대 문턱(길이 > 1e-12)이 여인수(배율²)에 걸려, 1e-6보다 작게 놓인 컴포넌트 안
 * 반지름·지름·간격 없는 선형 치수의 법선이 null이 되었다 — 끝 표시(화살·빗금)가 치수 평면이 아니라 아무 수직(perpendicular — x축 치수면 z)으로 서서
 * 그려졌다(경고 없이, 같은 치수를 1배로 놓으면 평면에 누움). 이제 문턱을 여인수와 법선을 곱한 항 크기에 맞춰(394차 xfPlane 꼴 — 배율과 상관없이)
 * 옮기고, 행렬식 0으로 법선이 정말 0이 되는 축(또는 반올림 찌꺼기)만 null로 둔다.
 */
import { describe, expect, it } from 'vitest';
import type { Mesh3d } from 'opencad-viewer3d/types';
import type { SkpMaterialInfo } from '../../src/materials';
import type { SkpDefinition, SkpDimension, SkpEdge, SkpEntities, SkpFace, SkpInstance, SkpModel } from '../../src/model';
import { buildSceneParts } from '../../src/scene';
import { xfNormal } from '../../src/scene-annotations';
import { edgesFrom, facesFrom } from '../../src/entities';

const at = (x: number, y = 0, z = 0, sx = 1, sy = 1, sz = 1): Float64Array => Float64Array.from([sx, 0, 0, 0, 0, sy, 0, 0, 0, 0, sz, 0, x, y, z, 1]);

function ents(o: Partial<SkpEntities> = {}): SkpEntities {
  return { points: new Float64Array(), faces: facesFrom([]), edges: edgesFrom([]), instances: [], ...o };
}

function model(root: SkpEntities, o: Partial<SkpModel> = {}): SkpModel {
  return {
    materials: new Map(),
    layers: new Map([[1, 'Layer0']]),
    defaultLayer: 1,
    definitions: new Map(),
    root,
    counts: { vertices: 0, edges: 0, faces: 1, instances: 0 },
    warnings: [],
    ...o,
  };
}

const def = (id: number, name: string, e: SkpEntities): [number, SkpDefinition] => [id, { id, name, entities: e }];
const inst = (definition: number, matrix: Float64Array): SkpInstance => ({ definition, matrix, flags: 0 });
const NO_MATS = new Map<string, SkpMaterialInfo>();

/** z=0 판 A와 45°로 꺾인 판 B가 매끈한 모서리(1-2)를 함께 쓴다(scene-extras 「부드러운 음영」과 같은 꼴) */
function folded(): SkpEntities {
  const points = Float64Array.from([0, 0, 0, 1, 0, 0, 1, 1, 0, 0, 1, 0, 2, 0, 1, 2, 1, 1]);
  const edges: SkpEdge[] = [
    { a: 0, b: 1, flags: 0 },
    { a: 1, b: 2, flags: 0x18 },
    { a: 2, b: 3, flags: 0 },
    { a: 3, b: 0, flags: 0 },
    { a: 1, b: 4, flags: 0 },
    { a: 4, b: 5, flags: 0 },
    { a: 5, b: 2, flags: 0 },
  ];
  const s = Math.SQRT1_2;
  const faces: SkpFace[] = [
    { loops: [[0, 1, 2, 3]], normal: [0, 0, 1], flags: 0, loopEdges: [[0, 1, 2, 3]] },
    { loops: [[1, 4, 5, 2]], normal: [-s, 0, s], flags: 0, loopEdges: [[4, 5, 6, 1]] },
  ];
  return ents({ points, faces: facesFrom(faces), edges: edgesFrom(edges) });
}

/** 접힌 판을 matrix로 놓은 장면의 매끈한 그물(법선이 있는 그물) */
function smoothMesh(matrix: Float64Array): Mesh3d | undefined {
  const root = ents({ instances: [inst(50, matrix)] });
  const p = buildSceneParts(model(root, { definitions: new Map([def(50, '접힌 판', folded())]) }), NO_MATS, 1, { smooth: true });
  return p.meshes.find((m) => m.normals);
}

/** 그물의 법선 넷 셈: 비유한, 길이가 1도 0도 아님, 법선 0인 꼭짓점을 가진 삼각형의 넓이가 0 아님, 좌표 비유한 */
function badNormals(m: Mesh3d): { nonFinite: number; notUnitOrZero: number; zeroOnVisible: number; badPos: number } {
  const n = m.normals!;
  const P = m.positions;
  let nonFinite = 0;
  let notUnitOrZero = 0;
  let zeroOnVisible = 0;
  const zero = (v: number): boolean => n[v * 3] === 0 && n[v * 3 + 1] === 0 && n[v * 3 + 2] === 0;
  for (let i = 0; i < n.length; i += 3) {
    if (![n[i], n[i + 1], n[i + 2]].every(Number.isFinite)) nonFinite++;
    const l = Math.hypot(n[i]!, n[i + 1]!, n[i + 2]!);
    if (l !== 0 && Math.abs(l - 1) > 1e-6) notUnitOrZero++;
  }
  const idx = m.indices!;
  for (let t = 0; t < idx.length; t += 3) {
    const [a, b, c] = [idx[t]!, idx[t + 1]!, idx[t + 2]!];
    if (!zero(a) && !zero(b) && !zero(c)) continue;
    const u = [0, 1, 2].map((k) => P[b * 3 + k]! - P[a * 3 + k]!);
    const v = [0, 1, 2].map((k) => P[c * 3 + k]! - P[a * 3 + k]!);
    const area = Math.hypot(u[1]! * v[2]! - u[2]! * v[1]!, u[2]! * v[0]! - u[0]! * v[2]!, u[0]! * v[1]! - u[1]! * v[0]!);
    if (area > 1e-12) zeroOnVisible++;
  }
  const badPos = [...P].filter((x) => !Number.isFinite(x)).length;
  return { nonFinite, notUnitOrZero, zeroOnVisible, badPos };
}

const NONE = { nonFinite: 0, notUnitOrZero: 0, zeroOnVisible: 0, badPos: 0 };
const normalsOf = (m: Mesh3d): number[][] => {
  const out: number[][] = [];
  for (let i = 0; i < m.normals!.length; i += 3) out.push([m.normals![i]!, m.normals![i + 1]!, m.normals![i + 2]!].map((x) => Math.round(x * 1e6) / 1e6 + 0));
  return out;
};

describe('428차: 특이·아주 작은 배율 행렬 — 그리기 법선(가드)', () => {
  it('한 평면(z 0 배율)이면 모든 법선이 +z — 넓이가 남는 면은 상 평면 법선', () => {
    const m = smoothMesh(at(0, 0, 0, 1, 1, 0))!;
    expect(badNormals(m)).toEqual(NONE);
    expect(new Set(normalsOf(m).map((v) => v.join(',')))).toEqual(new Set(['0,0,1']));
  });

  it('한 평면(x 0 배율)이면 꺾인 판 B만 남아 -x, z=0 판 A는 넓이 0 삼각형에만 법선 0', () => {
    const m = smoothMesh(at(0, 0, 0, 0, 1, 1))!;
    expect(badNormals(m)).toEqual(NONE);
    const kinds = new Set(normalsOf(m).map((v) => v.join(',')));
    expect(kinds).toEqual(new Set(['-1,0,0', '0,0,0']));
  });

  it('한 선·한 점(0 행렬)·1e-170 배율이면 법선은 모두 0이고 좌표는 유한 — 넓이 0이라 보이지 않음', () => {
    for (const mat of [at(5, 0, 0, 0, 0, 1), at(5, 6, 7, 0, 0, 0), at(0, 0, 0, 1e-170, 1e-170, 1e-170)]) {
      const m = smoothMesh(mat);
      if (!m) continue;
      expect(badNormals(m), String([...mat])).toEqual(NONE);
      expect(normalsOf(m).every((v) => v.join(',') === '0,0,0'), String([...mat])).toBe(true);
    }
  });

  it('1e-7 배율은 1배와 같은 법선(단위)', () => {
    const one = smoothMesh(at(0, 0, 0))!;
    const tiny = smoothMesh(at(0, 0, 0, 1e-7, 1e-7, 1e-7))!;
    expect(badNormals(tiny)).toEqual(NONE);
    expect(normalsOf(tiny)).toEqual(normalsOf(one));
  });
});

describe('428차: 치수 법선(xfNormal) — 배율과 상관없이', () => {
  const close = (a: readonly number[] | null, b: readonly number[]): void => {
    expect(a).not.toBeNull();
    for (let i = 0; i < 3; i++) expect(a![i]!).toBeCloseTo(b[i]!, 9);
  };

  it('1e-7 배율(거울상 포함)도 1배와 같은 단위 법선', () => {
    const s = Math.SQRT1_2;
    close(xfNormal(at(0, 0, 0, 1e-7, 1e-7, 1e-7), [0, 0, 1]), [0, 0, 1]);
    close(xfNormal(at(3, 4, 5, 1e-7, 1e-7, 1e-7), [0, s, s]), [0, s, s]);
    close(xfNormal(at(0, 0, 0, -1e-7, 1e-7, 1e-7), [1, 0, 0]), [-1, 0, 0]);
    close(xfNormal(at(0, 0, 0, 1e-9, 1e-9, 2e-9), [0, s, s]), [0, 2 / Math.sqrt(5), 1 / Math.sqrt(5)]);
  });

  it('행렬식 0으로 법선이 정말 0이 되는 축은 null, 크게 고르지 않은 배율(1e6·1e6·1e-6)의 남는 축은 그대로', () => {
    expect(xfNormal(at(0, 0, 0, 0, 1, 1), [0, 0, 1])).toBeNull();
    expect(xfNormal(at(0, 0, 0, 0, 0, 0), [0, 0, 1])).toBeNull();
    close(xfNormal(at(0, 0, 0, 0, 1, 1), [1, 0, 0]), [1, 0, 0]);
    close(xfNormal(at(0, 0, 0, 1e6, 1e6, 1e-6), [1, 0, 0]), [1, 0, 0]);
    close(xfNormal(at(0, 0, 0, 1e6, 1e6, 1e-6), [0, 0, 1]), [0, 0, 1]);
  });

  /** 컴포넌트 안 z 법선 치수(반지름·지름·간격 없는 선형)의 끝 표시 수직 벡터들 */
  function markPerps(scale: number): number[][] {
    const dims: SkpDimension[] = [
      { kind: 'radial', text: '', flags: 0, center: [0, 0, 0], arcPoint: [1, 0, 0], normal: [0, 0, 1], arrow: 'closed' },
      { kind: 'diameter', text: '', flags: 0, center: [0, 0, 0], arcPoint: [1, 0, 0], normal: [0, 0, 1], arrow: 'closed' },
      { kind: 'linear', text: '', flags: 0, start: [0, 0, 0], end: [1, 0, 0], measureAxis: [1, 0, 0], normal: [0, 0, 1], arrow: 'closed' },
    ];
    const root = ents({ instances: [inst(50, at(0, 0, 0, scale, scale, scale))] });
    const p = buildSceneParts(model(root, { definitions: new Map([def(50, '자', ents({ dimensions: dims }))]) }), NO_MATS, 1, { outline: true });
    const out: number[][] = [];
    for (const id of p.annotationItems!.dimensions) {
      const g = p.annotationMarks![id]!.geom;
      for (let i = 0; i + 9 <= g.length; i += 9) out.push([g[i + 6]!, g[i + 7]!, g[i + 8]!].map((x) => Math.round(x * 1e6) / 1e6 + 0));
    }
    return out;
  }

  it('1e-7 배율 컴포넌트 안 치수의 끝 표시는 1배와 같이 치수 평면(+y 수직)에 눕는다 — 전에는 z로 섬', () => {
    const one = markPerps(1);
    expect(one.length).toBeGreaterThanOrEqual(4);
    expect(one.every((v) => Math.abs(v[2]!) < 1e-9)).toBe(true);
    expect(markPerps(1e-7)).toEqual(one);
  });
});
