/**
 * 388차: 값 칸 셈 — 387차 퍼즈가 남긴 ⑤ 하나(무늬 위치 행렬 칸 1e155 → 무늬 좌표 무한)를 넓혀, 좌표·Float32로 가는 값 칸에 나올 수 없는 값을 넣어 셌다
 * (셈 도구는 .runtime/r388/fuzz.mjs — 저장소 쓰기 도구로 칸 하나를 바꾼 표본 110개를 앱 해석 워커와 같은 길로 입력마다 3초 상한·한 번에 하나씩).
 * 무늬 좌표를 만드는 칸에서: 무늬 위치 행렬·방향 30 가운데 4, 재질 무늬 크기 15 가운데 5가 무늬 좌표에 무한·NaN을 냈다 — 경고 없이, 같은 그물(재질 묶음)의 멀쩡한 면까지.
 * - 행렬 칸이 유한하지만 아주 큰 값(3.5e38·-1e300·1e155): 해석기가 그대로 받아 역행렬로 만든 무늬 좌표가 Float32에서 무한
 * - 칸이 아주 작아 거의 뒤집을 수 없는 행렬(1e-155·1e-300): 행렬식이 1e-300 문턱을 넘어 역행렬 칸이 1e155 넘음
 * - 무늬 한 장 크기가 아주 작음(1e-40·1e-300 인치): 1 / 크기가 무늬 좌표를 무한으로
 * 이제 배치 행렬·정점 좌표와 같은 상한(2^64 — model.ts PLACEMENT_MAX)으로 거른다: 행렬 칸은 texMatrixOk(2021 이후 있던 「깨진 무늬 투영을 건너뛰었습니다(기본 투영으로 칠합니다)」,
 * 2020 이하는 유한하지 않을 때와 같이 위치 없음), 역행렬 칸이 2^64를 넘으면 뒤집지 못한 것과 같게(있던 「무늬 위치 행렬을 뒤집을 수 없는 면 N개는 기본 투영으로 칠했습니다」),
 * 한 장 크기는 tileSizeOk(2^-64 ~ 2^64 인치 — 밖이면 0·음수·수가 아닐 때처럼 1인치). 그 면은 기본 투영으로 칠한다(재질 묶음 안 면 하나만 무늬를 빼는 길은 없다).
 * 셈의 가장 큰 남은 몫은 카메라(모형 30 가운데 15·장면 20 가운데 5): 눈·대상 1e300 × 배율이 화면 거리를 Float32 밖으로, 아주 작은 평행 높이가 화면을 한 점으로 —
 * scene-meta.ts cameraMeta(모형·장면 카메라, 두 형식 같은 길)가 같은 상한으로 거른다. 면 평면(법선) -Infinity 하나(무늬 좌표 NaN)는 README 남은 일.
 */
import { describe, expect, it } from 'vitest';
import type { Scene3d } from 'opencad-viewer3d/types';
import { cameraMeta, readSkpImages, skpToScene } from '../../src/index';
import { tileSizeOk } from '../../src/materials';
import { texMatrixOk, type SkpCamera } from '../../src/model';
import { faceUvq } from '../../src/projection';
import { edge, entities, face, instance, materialXml, modelDat, pngRgb, skpFile, vertex } from '../build';
import { mfcFile, squareEntities, type MfcSpec } from '../mfcwrite';

const ID9 = [1, 0, 0, 0, 1, 0, 0, 0, 1];
const JM = [2, 0, 0, 0, 2, 0, 5, 5, 1];
const put = (m: number[], k: number, v: number): number[] => m.map((x, i) => (i === k ? v : x));

/** 장면 그물(좌표·무늬 좌표)·범위가 모두 유한한지(아니면 그 자리 이름) */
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
    check(`그물 ${i} 무늬 좌표`, m.uvs);
    check(`그물 ${i} 뒷면 무늬 좌표`, m.backUvs);
  });
  if (scene.bounds) {
    check('범위 아래', scene.bounds.min);
    check('범위 위', scene.bounds.max);
  }
  return bad;
}

const sq = (id0: number, x: number): { vertices: Uint8Array[]; edges: Uint8Array[] } => ({
  vertices: [vertex(id0, x, 0, 0), vertex(id0 + 1, x + 100, 0, 0), vertex(id0 + 2, x + 100, 100, 0), vertex(id0 + 3, x, 100, 0)],
  edges: [edge(id0 + 10, id0, id0 + 1), edge(id0 + 11, id0 + 1, id0 + 2), edge(id0 + 12, id0 + 2, id0 + 3), edge(id0 + 13, id0 + 3, id0)],
});
const loop = (id0: number): [number, boolean][][] => [[0, 1, 2, 3].map((k) => [id0 + 10 + k, false] as [number, boolean])];

/**
 * 퍼즈 씨앗 tex(.runtime/r388/fuzzentry.ts texModel과 같은 명세): 뿌리 면 둘(PNG 무늬 — 저장된 투영 종류 1 pm, JPEG 무늬 — 종류 2 방향 투영 jm)과
 * 무늬 재질을 물려받는 인스턴스 하나(정의의 재질 없는 면 — 물려받기 평면 좌표 × 1 / 한 장 크기 길). 한 장 크기는 pw(PNG)·jw·jh(JPEG) 인치
 */
function texModel(s: { pm?: number[]; jm?: number[]; pw?: number; jw?: number; jh?: number } = {}): Uint8Array {
  const a = sq(100, 0);
  const b = sq(200, 150);
  const c = sq(300, 0);
  const root = entities(undefined, {
    vertices: [...a.vertices, ...b.vertices],
    edges: [...a.edges, ...b.edges],
    faces: [
      face(150, [0, 0, 1, 0], loop(100), { material: 2, frontMap: { kind: 1, matrix: s.pm ?? ID9 } }),
      face(250, [0, 0, 1, 0], loop(200), { material: 3, frontMap: { kind: 2, matrix: s.jm ?? JM, dir: [0, 0, 1] } }),
    ],
    components: [instance(450, 400, [1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 200, 0, 1], { material: 3 })],
  });
  return skpFile(
    modelDat({
      materials: [
        [2, 'TexP'],
        [3, 'TexJ'],
      ],
      definitions: [{ name: 'Inh', entities: entities(400, { vertices: c.vertices, edges: c.edges, faces: [face(350, [0, 0, 1, 0], loop(300))] }) }],
      root,
    }),
    {
      materials: [
        ['TexP', materialXml('TexP', [100, 100, 100], 1, 0, true, { file: 'p.png', width: s.pw ?? 39.37, height: 39.37 })],
        ['TexJ', materialXml('TexJ', [90, 90, 90], 1, 0, true, { file: 'j.png', width: s.jw ?? 20, height: s.jh ?? 20 })],
      ],
      extra: [
        { name: 'materials/TexP/p.png', data: pngRgb(4, 4, (x, y) => [x * 60, y * 60, 128]) },
        { name: 'materials/TexJ/j.png', data: pngRgb(4, 4, (x) => [x * 60, 90, 90]) },
      ],
    },
  );
}

const open = (bytes: Uint8Array): Scene3d => skpToScene(bytes, { textures: readSkpImages(bytes).materials });
const uvs = (s: Scene3d): number[][] => s.meshes.map((m) => [...(m.uvs ?? [])]);
const BROKEN = '깨진 무늬 투영을 건너뛰었습니다(기본 투영으로 칠합니다)';
const SINGULAR = /^무늬 위치 행렬을 뒤집을 수 없는 면 1개는 기본 투영으로 칠했습니다$/;

describe('388차 값 칸 셈: 무늬 좌표를 만드는 칸의 나올 수 없는 값', () => {
  it('2021 이후 무늬 위치 행렬(퍼즈 재현): 나올 수 없는 칸·거의 뒤집을 수 없는 행렬은 그 면만 기본 투영 — 있던 경고, 멀쩡한 면·파일은 그대로', () => {
    const good = open(texModel());
    expect(nonFinite(good)).toEqual([]);
    expect(good.warnings ?? []).toEqual([]);
    // 그물은 재질마다(물려받은 JPEG 무늬 면은 면 250과 같은 그물) — 모두 무늬 좌표를 단다
    expect(good.meshes.length).toBeGreaterThanOrEqual(2);
    expect(good.meshes.every((m) => m.uvs)).toBe(true);
    // 면 250을 기본 투영으로 칠한 무늬 좌표(단위 행렬·방향 = 법선 — 저장된 투영이 없는 면과 같다)
    const jPlain = open(texModel({ jm: ID9 }));
    expect(uvs(jPlain)).not.toEqual(uvs(good));
    const cases: [string, Parameters<typeof texModel>[0], Scene3d, string | RegExp][] = [
      ['종류 1 칸 3 3.5e38', { pm: put(ID9, 3, 3.5e38) }, good, BROKEN],
      ['종류 1 칸 3 -1e300', { pm: put(ID9, 3, -1e300) }, good, BROKEN],
      ['종류 1 칸 0 Number.MAX_VALUE', { pm: put(ID9, 0, Number.MAX_VALUE) }, good, BROKEN],
      ['종류 2 칸 3 1e155', { jm: put(JM, 3, 1e155) }, jPlain, BROKEN],
      ['종류 2 칸 4 1e-155(거의 뒤집을 수 없음)', { jm: put(JM, 4, 1e-155) }, jPlain, SINGULAR],
      ['종류 1 칸 0 1e-300(거의 뒤집을 수 없음)', { pm: put(ID9, 0, 1e-300) }, good, SINGULAR],
    ];
    for (const [what, spec, plain, warning] of cases) {
      const s = open(texModel(spec));
      expect(nonFinite(s), what).toEqual([]);
      expect(s.warnings ?? [], what).toHaveLength(1);
      if (typeof warning === 'string') expect(s.warnings![0], what).toBe(warning);
      else expect(s.warnings![0], what).toMatch(warning);
      expect(uvs(s), what).toEqual(uvs(plain));
    }
  });

  it('재질 무늬 한 장 크기(퍼즈 재현): 2^-64 ~ 2^64 인치 밖이면 0·음수·수가 아닐 때처럼 1인치로 — 정직한 작은·큰 크기는 그대로', () => {
    for (const [key, value] of [
      ['jw', 1e-40],
      ['jh', 1e-300],
      ['pw', 1e-40],
      ['jw', 1e300],
      ['jh', Number.MAX_VALUE],
    ] as const) {
      const what = `${key} ${value}`;
      const s = open(texModel({ [key]: value }));
      expect(nonFinite(s), what).toEqual([]);
      expect(uvs(s), what).toEqual(uvs(open(texModel({ [key]: 1 }))));
    }
    for (const value of [0.01, 5000]) expect(uvs(open(texModel({ jw: value }))), String(value)).not.toEqual(uvs(open(texModel({ jw: 1 }))));
  });

  it('2020 이하(같은 칸): 무늬 위치 행렬의 나올 수 없는 칸은 위치 없음(기본 투영), 아주 작은 무늬 크기는 1인치', () => {
    const tiny = pngRgb(2, 2, () => [120, 80, 40]);
    const spec = (coords?: number[], width = 20): MfcSpec => ({
      schemas: 'v15',
      materials: [{ name: '나무', color: [0, 0, 0, 0], texture: { image: tiny, path: 'wood.png', width, height: 10, avg: [140, 100, 60, 255] } }],
      root: squareEntities({ faces: [{ ...squareEntities().faces![0]!, front: 0, ...(coords ? { textureCoords: { front: coords, frontFlags: 1 } } : {}) }] }),
    });
    const plain = open(mfcFile(spec()));
    expect(nonFinite(plain)).toEqual([]);
    expect(plain.meshes.filter((m) => m.uvs)).toHaveLength(1);
    const stored = [1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0];
    expect(uvs(open(mfcFile(spec(stored))))).toEqual(uvs(plain));
    for (const value of [1e155, -3.5e38, Number.MAX_VALUE]) {
      const s = open(mfcFile(spec(put(stored, 3, value))));
      expect(nonFinite(s), String(value)).toEqual([]);
      expect(uvs(s), String(value)).toEqual(uvs(plain));
    }
    for (const width of [1e-40, 1e300]) {
      const s = open(mfcFile(spec(undefined, width)));
      expect(nonFinite(s), String(width)).toEqual([]);
      expect(uvs(s), String(width)).toEqual(uvs(open(mfcFile(spec(undefined, 1)))));
    }
  });

  it('경계 표: texMatrixOk·tileSizeOk·역행렬 칸 상한 — 정직한 값(먼 이동·작은·큰 배율)은 받는다', () => {
    // 395차: 행렬 칸 상한은 PLACEMENT_MAX(코어 좌표 한도 ÷ 25.4 ≈ 3.94e13 — 전 2^64). 무늬 크기(tileSizeOk)·역행렬 칸 상한은 좌표가 아니라 2^64 그대로
    for (const ok of [ID9, JM, [1e-6, 0, 0, 0, 1e-6, 0, 1e9, -4e8, 1], [3.9e13, 0, 0, 0, -3.9e13, 0, 0, 0, 1], [0, 0, 0, 0, 0, 0, 0, 0, 0]])
      expect(texMatrixOk(ok), JSON.stringify(ok)).toBe(true);
    for (const bad of [put(ID9, 0, NaN), put(ID9, 4, Infinity), put(ID9, 8, -Infinity), put(ID9, 3, 2 ** 65), put(ID9, 1, 2 ** 64), put(ID9, 6, -1e300), put(ID9, 2, 3.5e38), ID9.slice(0, 8)])
      expect(texMatrixOk(bad), String(bad)).toBe(false);
    for (const ok of [1, 0.001, 39.37, 2 ** -64, 2 ** 64, 1e6]) expect(tileSizeOk(ok), String(ok)).toBe(true);
    for (const bad of [0, -1, NaN, Infinity, 1e-40, 1e300, 2 ** 65, 2 ** -65]) expect(tileSizeOk(bad), String(bad)).toBe(false);
    // 역행렬 칸이 2^64를 넘는(배율 1e-30) 행렬은 뒤집지 못한 것과 같다 — 정직한 작은 배율(1e-6)은 그대로
    expect(faceUvq([0, 0, 1], { kind: 1, matrix: put(ID9, 0, 1e-30) }, 1, 1).singular).toBe(true);
    expect(faceUvq([0, 0, 1], { kind: 1, matrix: [1e-6, 0, 0, 0, 1e-6, 0, 0, 0, 1] }, 1, 1).singular).toBe(false);
  });

  it('카메라(셈의 가장 큰 남은 몫 — 모형·장면 카메라 50 가운데 20): 눈·대상이 2^64 인치를 넘으면 카메라 없음, 위는 기본, 평행 높이·종횡비는 2^-64 ~ 2^64 밖이면 없음', () => {
    const cam: SkpCamera = { eye: [500, -800, 600], target: [50, 50, 0], up: [0, 0, 1], perspective: false, height: 200, aspect: 1.5, twoPoint: false };
    const good = cameraMeta(cam, 25.4)!;
    expect(good.eye).toEqual([500 * 25.4, -800 * 25.4, 600 * 25.4]);
    expect(good.height).toBeCloseTo(200 * 25.4, 9);
    expect(good.aspect).toBe(1.5);
    for (const v of [1e300, -3.5e38, 1e155, Number.MAX_VALUE]) {
      expect(cameraMeta({ ...cam, eye: [v, -800, 600] }, 25.4), String(v)).toBeUndefined();
      expect(cameraMeta({ ...cam, target: [50, 50, v] }, 25.4), String(v)).toBeUndefined();
      expect(cameraMeta({ ...cam, up: [v, 0, 1] }, 25.4)!.up, String(v)).toEqual([0, 0, 1]);
    }
    for (const v of [5e-324, 1e-300, 1e-40, Number.MAX_VALUE, 1e300]) {
      const c = cameraMeta({ ...cam, height: v, aspect: v }, 25.4)!;
      expect(c.height, String(v)).toBeUndefined();
      expect(c.aspect, String(v)).toBeUndefined();
    }
    // 정직한 먼 카메라(1e9 인치)·작은 평행 높이(0.01 인치)·넓은 종횡비는 그대로
    expect(cameraMeta({ ...cam, eye: [1e9, -800, 600] }, 25.4)!.eye[0]).toBe(1e9 * 25.4);
    expect(cameraMeta({ ...cam, height: 0.01, aspect: 40 }, 25.4)).toMatchObject({ height: 0.01 * 25.4, aspect: 40 });
  });
});
