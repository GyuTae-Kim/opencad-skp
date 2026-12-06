/**
 * 389차(리드가 정함): 388차 값 칸 셈이 남긴 하나 — 면 평면(법선) 칸이 나올 수 없는 값(−무한)이면 그 면 무늬 좌표가 NaN이었다.
 * 정점은 멀쩡하고 평면은 정점에서 다시 셀 수 있는 덧 자료라, 면을 빼지 않고 바깥 고리 정점의 Newell 합(scene.ts loopArea와 같은 합)으로 법선을 다시 구한다.
 * 같은 길이 큰 칸(1e300 — 버릴 축을 틀리게 골라 「삼각형으로 나누지 못한 면」으로 빠지던 것)·NaN·0 길이 법선도 고친다(2021 이후·2020 이하 같은 scene.ts 길).
 * 다시 구한 법선도 0 길이·유한하지 않으면 그때만 있던 「삼각형으로 나누지 못한 면」 길·원문. 법선 칸이 유한하고 |값| ≤ 2^64이며 0 길이가 아니면 지금 그대로.
 * 2020 이하 값 칸 셈(.runtime/r389/fuzz.mjs — 100개)이 찾은 다른 하나: 장면 카메라 눈–대상 거리 1e-300(0보다 크지만 Float32에서 0 — 화면 행렬 NaN)은
 * 평행 높이와 같은 아래 한도(2^-64 인치)로 카메라 없음, 위 길이도 같은 한도로 기본 위.
 */
import { describe, expect, it } from 'vitest';
import type { Scene3d } from 'opencad-viewer3d/types';
import { cameraMeta, readSkpImages, skpToScene } from '../../src/index';
import type { SkpCamera } from '../../src/model';
import { facesFrom } from '../../src/entities';
import { faceNormalOk, repairFaceNormals } from '../../src/scene';
import { edge, entities, face, materialXml, modelDat, pngRgb, skpFile, vertex } from '../build';
import { mfcFile, squareEntities, type MfcCameraSpec } from '../mfcwrite';

type Plane = [number, number, number, number];

/** 그물 좌표·무늬 좌표·법선·범위 가운데 유한하지 않은 자리 */
function nonFinite(scene: Scene3d): string[] {
  const bad: string[] = [];
  const check = (what: string, a: ArrayLike<number> | undefined): void => {
    if (!a) return;
    for (let i = 0; i < a.length; i++)
      if (!Number.isFinite(a[i]!)) {
        bad.push(what);
        return;
      }
  };
  scene.meshes.forEach((m, i) => {
    check(`그물 ${i} 좌표`, m.positions);
    check(`그물 ${i} 법선`, m.normals);
    check(`그물 ${i} 무늬 좌표`, m.uvs);
    check(`그물 ${i} 뒷면 무늬 좌표`, m.backUvs);
  });
  if (scene.bounds) {
    check('범위 아래', scene.bounds.min);
    check('범위 위', scene.bounds.max);
  }
  return bad;
}

/** 장면 형상(그물마다 좌표·삼각형·무늬 좌표·법선) — 같음 견줌용 */
const shape = (s: Scene3d): unknown[] =>
  s.meshes.map((m) => ({ p: [...m.positions], i: [...(m.indices ?? [])], uv: [...(m.uvs ?? [])], n: m.normals ? [...m.normals] : null }));

const sq = (id0: number, x: number): { vertices: Uint8Array[]; edges: Uint8Array[] } => ({
  vertices: [vertex(id0, x, 0, 0), vertex(id0 + 1, x + 100, 0, 0), vertex(id0 + 2, x + 100, 100, 0), vertex(id0 + 3, x, 100, 0)],
  edges: [edge(id0 + 10, id0, id0 + 1), edge(id0 + 11, id0 + 1, id0 + 2), edge(id0 + 12, id0 + 2, id0 + 3), edge(id0 + 13, id0 + 3, id0)],
});
const loop = (id0: number): [number, boolean][][] => [[0, 1, 2, 3].map((k) => [id0 + 10 + k, false] as [number, boolean])];

/** 2021 이후: 무늬 면 둘(면 150 — 저장된 투영 종류 1, 면 250 — 기본 투영). 면 150 평면만 바꾼다(.runtime/r388 texModel의 plane 칸과 같은 자리) */
function texModel(plane: Plane = [0, 0, 1, 0]): Uint8Array {
  const a = sq(100, 0);
  const b = sq(200, 150);
  const root = entities(undefined, {
    vertices: [...a.vertices, ...b.vertices],
    edges: [...a.edges, ...b.edges],
    faces: [
      face(150, plane, loop(100), { material: 2, frontMap: { kind: 1, matrix: [1, 0, 0, 0, 1, 0, 0, 0, 1] } }),
      face(250, [0, 0, 1, 0], loop(200), { material: 3 }),
    ],
  });
  return skpFile(
    modelDat({
      materials: [
        [2, 'TexP'],
        [3, 'TexJ'],
      ],
      root,
    }),
    {
      materials: [
        ['TexP', materialXml('TexP', [100, 100, 100], 1, 0, true, { file: 'p.png', width: 39.37, height: 39.37 })],
        ['TexJ', materialXml('TexJ', [90, 90, 90], 1, 0, true, { file: 'j.png', width: 20, height: 20 })],
      ],
      extra: [
        { name: 'materials/TexP/p.png', data: pngRgb(4, 4, (x, y) => [x * 60, y * 60, 128]) },
        { name: 'materials/TexJ/j.png', data: pngRgb(4, 4, (x) => [x * 60, 90, 90]) },
      ],
    },
  );
}

/** 2020 이하: 무늬 재질 정사각형 면 하나(평면만 바꾼다) */
function mfcTex(plane: Plane = [0, 0, 1, 0]): Uint8Array {
  const base = squareEntities();
  return mfcFile({
    schemas: 'v15',
    materials: [{ name: '나무', color: [0, 0, 0, 0], texture: { image: pngRgb(2, 2, () => [120, 80, 40]), path: 'wood.png', width: 20, height: 10, avg: [140, 100, 60, 255] } }],
    root: squareEntities({ faces: [{ ...base.faces![0]!, plane, front: 0 }] }),
  });
}

const open = (bytes: Uint8Array): Scene3d => skpToScene(bytes, { textures: readSkpImages(bytes).materials });
const FAILED_ONE = '삼각형으로 나누지 못한 면 1개를 건너뛰었습니다(면적이 0인 면 등)';

describe('389차 면 평면(법선) 칸의 나올 수 없는 값 — 고리 정점으로 다시 구함', () => {
  it('2021 이후(퍼즈 재현 — 388차 남은 1): −무한·NaN·2^64 넘는 칸·0 길이 법선은 멀쩡한 면과 같은 장면, 경고 0', () => {
    const good = open(texModel());
    expect(nonFinite(good)).toEqual([]);
    expect(good.warnings ?? []).toEqual([]);
    expect(good.meshes.every((m) => m.uvs)).toBe(true);
    const cases: [string, Plane][] = [
      ['−무한(388차 셈 #13)', [0, 0, -Infinity, 0]],
      ['NaN', [NaN, 0, 1, 0]],
      ['1e300(버릴 축을 틀리게 고름)', [1e300, 0, 1, 0]],
      ['-3.5e38', [0, -3.5e38, 1, 0]],
      ['0 길이', [0, 0, 0, 0]],
    ];
    for (const [what, plane] of cases) {
      const s = open(texModel(plane));
      expect(nonFinite(s), what).toEqual([]);
      expect(s.warnings ?? [], what).toEqual([]);
      expect(shape(s), what).toEqual(shape(good));
    }
  });

  it('2020 이하(같은 scene.ts 길): 2^64 넘는 평면 칸·0 길이 평면도 다시 구한 법선으로 그린다', () => {
    const plain = open(mfcTex());
    expect(nonFinite(plain)).toEqual([]);
    expect(plain.warnings ?? []).toEqual([]);
    expect(plain.meshes.filter((m) => m.uvs)).toHaveLength(1);
    for (const plane of [
      [1e300, 0, 1, 0],
      [0, -3.5e38, 1, 0],
      [2 ** 65, 2 ** 65, 0, 0],
      [0, 0, 0, 0],
    ] as Plane[]) {
      const s = open(mfcTex(plane));
      expect(nonFinite(s), String(plane)).toEqual([]);
      expect(s.warnings ?? [], String(plane)).toEqual([]);
      expect(shape(s), String(plane)).toEqual(shape(plain));
    }
  });

  it('정상 값은 그대로: 법선 칸이 유한하고 |값| ≤ PLACEMENT_MAX(395차부터 코어 좌표 한도 ÷ 25.4 ≈ 3.94e13 — 전 2^64)이며 0 길이가 아니면 표를 바꾸지 않는다 — 다시 구하지 못한 면만 있던 실패 길', () => {
    for (const ok of [
      [0, 0, 1],
      [0, 0, 5],
      [0, 0, 3.9e13],
      [0, 0, 1e-300],
      [-3.9e13, 3.9e13, 0],
      [0.6, 0, 0.8],
    ])
      expect(faceNormalOk(ok[0]!, ok[1]!, ok[2]!), String(ok)).toBe(true);
    for (const bad of [
      [0, 0, 0],
      [0, 0, -Infinity],
      [NaN, 0, 1],
      [2 ** 65, 0, 0],
      // 395차: 2^64는 이제 상한 밖(코어 좌표 한도 ÷ 25.4) — 다시 구하는 쪽
      [0, 0, 2 ** 64],
      [0, 1e300, 1],
      [0, 0, Number.MAX_VALUE],
    ])
      expect(faceNormalOk(bad[0]!, bad[1]!, bad[2]!), String(bad)).toBe(false);
    const points = Float64Array.from([0, 0, 0, 10, 0, 0, 10, 10, 0, 0, 10, 0, 20, 0, 0, 30, 0, 0]);
    // 법선 길이 5·2^45(≈3.5e13 — 상한 안, Float32에서도 그대로인 값)는 그대로(정규화는 쓰는 쪽이 한다 — 정상 파일 장면 같음)
    const kept = facesFrom([
      { loops: [[0, 1, 2, 3]], normal: [0, 0, 5], flags: 0 },
      { loops: [[0, 1, 2, 3]], normal: [0, 0, 2 ** 45], flags: 0 },
    ]);
    expect(repairFaceNormals(points, kept)).toBeNull();
    expect([...kept.normal]).toEqual([0, 0, 5, 0, 0, 2 ** 45]);
    // 바깥 고리 감김 쪽(반시계 → +z, 시계 → −z)으로 다시 구하고, 한 줄로 놓인 고리(넓이 0)는 다시 구하지 못함 — 법선 0
    const fixed = facesFrom([
      { loops: [[0, 1, 2, 3]], normal: [0, 0, -Infinity], flags: 0 },
      { loops: [[3, 2, 1, 0]], normal: [1e300, 0, 0], flags: 0 },
      { loops: [[0, 4, 5]], normal: [NaN, NaN, NaN], flags: 0 },
    ]);
    const bad = repairFaceNormals(points, fixed);
    expect([...fixed.normal]).toEqual([0, 0, 1, 0, 0, -1, 0, 0, 0]);
    expect(bad && [...bad]).toEqual([0, 0, 1]);
    // 장면: 다시 구하지 못한 면은 있던 「삼각형으로 나누지 못한 면」 원문, NaN 0
    const line = skpFile(
      modelDat({
        root: entities(undefined, {
          vertices: [vertex(1, 0, 0, 0), vertex(2, 10, 0, 0), vertex(3, 20, 0, 0)],
          edges: [edge(11, 1, 2), edge(12, 2, 3), edge(13, 3, 1)],
          faces: [face(21, [0, 0, -Infinity, 0], [[11, 12, 13].map((e) => [e, false] as [number, boolean])])],
        }),
      }),
    );
    const s = open(line);
    expect(nonFinite(s)).toEqual([]);
    expect(s.warnings ?? []).toEqual([FAILED_ONE]);
  });

  it('카메라(2020 이하 셈 — 장면 카메라 눈 1e-300): 눈–대상 거리·위 길이가 2^-64 인치 밖이면 카메라 없음·기본 위, 정직한 짧은 거리는 그대로', () => {
    const cam: SkpCamera = { eye: [0, 0, 500], target: [0, 0, 0], up: [0, 1, 0], perspective: false, height: 200, twoPoint: false };
    expect(cameraMeta({ ...cam, eye: [0, 0, 1e-300] }, 1)).toBeUndefined();
    expect(cameraMeta({ ...cam, eye: [0, 0, 1e-300] }, 25.4)).toBeUndefined();
    expect(cameraMeta({ ...cam, up: [0, 0, 1e-300] }, 1)!.up).toEqual([0, 0, 1]);
    expect(cameraMeta({ ...cam, eye: [0, 0, 0.001] }, 25.4)!.eye).toEqual([0, 0, 0.001 * 25.4]);
    expect(cameraMeta({ ...cam, up: [0, 1e-6, 0] }, 1)!.up).toEqual([0, 1e-6, 0]);
    // 2020 이하 파일의 장면 카메라(퍼즈 #93 꼴): 그 장면만 카메라 없음, 다른 장면·모형 카메라는 그대로
    const pages: MfcCameraSpec[] = [
      { eye: [300, -300, 300], target: [0, 0, 0], up: [0, 0, 1], perspective: true, fov: 30 },
      { eye: [0, 0, 1e-300], target: [0, 0, 0], up: [0, 1, 0], perspective: false, height: 200 },
    ];
    const s = open(
      mfcFile({
        schemas: 'v15',
        root: squareEntities(),
        camera: { eye: [500, -800, 600], target: [50, 50, 0], up: [0, 0, 1], perspective: true, fov: 35, aspect: 1.5 },
        pages: pages.map((c, i) => ({ name: `S${i + 1}`, flags: 0x01, camera: c })),
        activePage: 0,
      }),
    );
    const meta = s.meta as { camera?: unknown; pages?: { camera?: unknown }[] };
    expect(meta.camera).toBeDefined();
    expect(meta.pages?.map((p) => !!p.camera)).toEqual([true, false]);
  });
});
