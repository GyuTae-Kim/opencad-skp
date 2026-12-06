/**
 * 395차(리드가 좁힘 — NC 379차 꼴): 코어 좌표 한도(COORD_LIMIT 1e15)와 SKP 상한(386·387차 PLACEMENT_MAX 2^64) 사이 값을 먼저 셌다
 * (셈 도구 .runtime/r395/limit.mjs — 정점·배치 이동·모형 카메라 눈/대상·장면 카메라 눈에 1e16·1e17·1e19·−1e19 31개, 정상 큰 값(지도 좌표 5e6~1e7 인치) 대조 5,
 * 기준 4 — 40개를 앱 해석 길 → 코어 checkScene → 그릴 삼각형·범위·처음/장면 카메라로).
 * - 같은 그물·재질 묶음의 멀쩡한 면까지 안 보임 7/12(정점): 묶음의 첫 정점이 사이 값이면 장면 쌓기(scene.ts farCell)가 묶음 전체를 그 점을 원점으로 한
 *   먼 칸에 모으고, 코어가 원점이 한도 밖인 그물을 통째로 뺐다(「놓을 자리」 알림만 — 해석 경고 0, 뿌리 묶음 하나뿐이면 범위가 비어 빈 화면).
 * - 장면 카메라 눈이 사이 값 4/4: 해석이 받아 그 장면을 고르면 모형을 못 봤다(경고 0).
 * - 배치 이동 8/8은 그 인스턴스만 빠졌다(코어 알림만). 모형 카메라 7/7은 처음 보기가 맞춤으로 돌아가 문제 없음. 대조 5/5 그대로.
 * 이제 PLACEMENT_MAX(정점·배치 행렬·무늬 위치 행렬·면 법선·단면·카메라 좌표의 상한)가 코어와 같은 1e15 — 사이 값은 해석이 이미 있는 원문으로 거른다.
 */
import { describe, expect, it } from 'vitest';
import { sceneBounds } from 'opencad-viewer3d/bounds';
import { COORD_LIMIT, checkScene, triangleFix } from 'opencad-viewer3d/sceneissues';
import type { Scene3d } from 'opencad-viewer3d/types';
import { skpToScene } from '../../src/index';
import { placementOk, pointOk, texMatrixOk } from '../../src/model';
import { cameraFromSkp, cameraShowsBox } from '../../src/app/scenecam';
import { edge, entities, face, instance, modelDat, skpFile, vertex, type CamOpts } from '../build';

type V3 = [number, number, number];
type Box = [number, number, number, number, number, number];

const SKIPPED_POINT = '좌표가 없는 정점을 건너뛰었습니다';
const SKIPPED_INSTANCE = '정의·변환이 없는 인스턴스를 건너뛰었습니다';
const BETWEEN = [1e16, 1e17, 1e19, -1e19];
const PLANE: [number, number, number, number] = [0, 0, 1, 0];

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

/** 면 B(첫 정점을 val로 — 묶음 첫 면) + 멀쩡한 면 A(0~100) — 재질 없는 한 묶음 */
function facesBA(val: number | undefined, axis: 'x' | 'z', ox = 0, oy = 0) {
  const a = sq(100, sqPts(ox, oy));
  const bp = sqPts(ox + 150, oy);
  if (val !== undefined) bp[0] = axis === 'x' ? [val, oy, 0] : [ox + 150, oy, val];
  const b = sq(200, bp);
  return { vertices: [...b.vertices, ...a.vertices], edges: [...b.edges, ...a.edges], faces: [face(250, PLANE, loopOf(200)), face(150, PLANE, loopOf(100))] };
}

const open = (model: Uint8Array): Scene3d => skpToScene(skpFile(model), { name: 'limit.skp' });
const rootBA = (val?: number, axis: 'x' | 'z' = 'x'): Scene3d => open(modelDat({ root: entities(undefined, facesBA(val, axis)) }));
/** 정의 안에 같은 두 면 + 뿌리 면 C(y 300~400) + 제자리 인스턴스 */
function defBA(val?: number): Scene3d {
  const c = sq(300, sqPts(0, 300));
  const root = entities(undefined, { vertices: c.vertices, edges: c.edges, faces: [face(350, PLANE, loopOf(300))], components: [instance(450, 400, [1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0, 1])] });
  return open(modelDat({ definitions: [{ name: 'D', entities: entities(400, facesBA(val, 'x')) }], root }));
}
/** 뿌리 면 A + 정사각형 정의를 t만큼 옮긴 인스턴스 */
function placed(t: V3): Scene3d {
  const d = sq(300, sqPts(0, 0));
  const a = sq(100, sqPts(0, 0));
  const root = entities(undefined, { vertices: a.vertices, edges: a.edges, faces: [face(150, PLANE, loopOf(100))], components: [instance(450, 400, [1, 0, 0, 0, 1, 0, 0, 0, 1, t[0], t[1], t[2], 1])] });
  return open(modelDat({ definitions: [{ name: 'D', entities: entities(400, { vertices: d.vertices, edges: d.edges, faces: [face(350, PLANE, loopOf(300))] }) }], root }));
}
/** 면 A를 far만큼 옮긴 모형 + 장면 하나(그 장면 카메라 눈 x를 eyeX로) */
function withPage(eyeX: number | undefined, far = 0): Scene3d {
  const a = sq(100, sqPts(far, far));
  const page: CamOpts = { eye: [eyeX ?? far + 300, far - 300, 300], target: [far, far, 0], up: [0, 0, 1], perspective: true, fov: 30 };
  return open(modelDat({ root: entities(undefined, { vertices: a.vertices, edges: a.edges, faces: [face(150, PLANE, loopOf(100))] }), pages: { list: [{ id: 900, name: 'S1', flags: 0x01, camera: page }], active: 0 } }));
}

const A_BOX: Box = [-1, -1, -1, 101, 101, 1];
const FAR_BOX: Box = [-2e7, -2e7, -2e7, 2e7, 2e7, 2e7];

/** 코어가 실제로 그리는 장면(checkScene)에서 box 안에 세 꼭짓점이 모두 들고 넓이가 1 넘는 삼각형 수(원점 더함) */
function drawnIn(s: Scene3d, box: Box): number {
  const [x0, y0, z0, x1, y1, z1] = box;
  let n = 0;
  for (const m of checkScene(s).scene.meshes) {
    const P = m.positions;
    const fix = triangleFix(P, m.indices);
    const I = fix ? fix.indices : m.indices;
    const o = m.origin ?? [0, 0, 0];
    const at = (v: number): V3 => [P[v * 3]! + o[0]!, P[v * 3 + 1]! + o[1]!, P[v * 3 + 2]! + o[2]!];
    const tris = I ? I.length / 3 : P.length / 9;
    for (let t = 0; t < tris; t++) {
      const [a, b, c] = I ? [I[t * 3]!, I[t * 3 + 1]!, I[t * 3 + 2]!] : [t * 3, t * 3 + 1, t * 3 + 2];
      if (a === b && b === c) continue;
      const p = [at(a), at(b), at(c)];
      if (!p.every((q) => q[0] >= x0 && q[0] <= x1 && q[1] >= y0 && q[1] <= y1 && q[2] >= z0 && q[2] <= z1)) continue;
      const u = [p[1]![0] - p[0]![0], p[1]![1] - p[0]![1], p[1]![2] - p[0]![2]];
      const w = [p[2]![0] - p[0]![0], p[2]![1] - p[0]![1], p[2]![2] - p[0]![2]];
      if (Math.hypot(u[1]! * w[2]! - u[2]! * w[1]!, u[2]! * w[0]! - u[0]! * w[2]!, u[0]! * w[1]! - u[1]! * w[0]!) / 2 > 1) n++;
    }
  }
  return n;
}

const placementIssues = (s: Scene3d): string[] => checkScene(s).issues.filter((i) => i.code === 'placement').map((i) => `${i.kind}:${i.field}`);
const count = (s: Scene3d, text: string): number => (s.warnings ?? []).filter((w) => w.includes(text)).length;

describe('395차: 코어 좌표 한도(1e15)와 2^64 사이 값이 멀쩡한 면까지 안 보이게 하지 않는다', () => {
  it('묶음 첫 정점이 사이 값이어도(x·z) 같은 묶음의 멀쩡한 면은 코어가 그린다 — 그 정점은 있던 원문으로 거르고 코어가 그물을 통째로 빼지 않는다', () => {
    expect(drawnIn(rootBA(), A_BOX)).toBe(2);
    expect(rootBA().warnings ?? []).toEqual([]);
    for (const val of BETWEEN)
      for (const axis of ['x', 'z'] as const) {
        const what = `${axis} = ${val}`;
        const s = rootBA(val, axis);
        expect(drawnIn(s, A_BOX), what).toBe(2);
        expect(count(s, SKIPPED_POINT), what).toBe(1);
        expect(placementIssues(s), what).toEqual([]);
      }
  });

  it('컴포넌트 정의 안 묶음도 같다 — 정의의 멀쩡한 면과 뿌리 면이 모두 그려진다', () => {
    const box: Box = [-1, -1, -1, 101, 401, 1];
    expect(drawnIn(defBA(), box)).toBe(4);
    for (const val of [1e16, -1e19]) {
      const s = defBA(val);
      expect(drawnIn(s, box), String(val)).toBe(4);
      expect(count(s, SKIPPED_POINT), String(val)).toBe(1);
      expect(placementIssues(s), String(val)).toEqual([]);
    }
  });

  it('밀리미터 모형(장면 단위 = 인치 × 25.4)도 같다 — 1e15 인치 안이라도 장면 좌표가 코어 한도 밖인 정점(1e14·−5e14 인치)은 거른다', () => {
    const mm = (val?: number): Scene3d => open(modelDat({ root: entities(undefined, facesBA(val, 'x')), lengthUnit: 2 }));
    const box: Box = [-1, -1, -1, 2541, 2541, 1];
    expect(mm().units).toBe('mm');
    expect(drawnIn(mm(), box)).toBe(2);
    for (const val of [1e14, -5e14]) {
      const s = mm(val);
      expect(drawnIn(s, box), String(val)).toBe(2);
      expect(count(s, SKIPPED_POINT), String(val)).toBe(1);
      expect(placementIssues(s), String(val)).toEqual([]);
    }
  });

  it('배치 이동이 사이 값이면 그 인스턴스만 있던 원문으로 건너뛴다 — 코어 「놓을 자리」 알림 없이, 멀쩡한 면은 그대로', () => {
    for (const val of BETWEEN)
      for (const t of [
        [val, 0, 0],
        [0, 0, val],
      ] as V3[]) {
        const what = t.join(',');
        const s = placed(t);
        expect(drawnIn(s, A_BOX), what).toBe(2);
        expect(count(s, SKIPPED_INSTANCE), what).toBe(1);
        expect(placementIssues(s), what).toEqual([]);
      }
  });

  it('장면 카메라 눈이 사이 값이면 그 카메라로 모형을 못 보는 장면을 남기지 않는다(정상 먼 카메라 1e7은 그대로 쓴다)', () => {
    const shows = (s: Scene3d): boolean[] =>
      ((s.meta?.pages ?? []) as { camera?: unknown }[]).map((p) => {
        const c = p.camera ? cameraFromSkp(p.camera as Parameters<typeof cameraFromSkp>[0]) : null;
        return c === null || cameraShowsBox(c, sceneBounds(checkScene(s).scene), 1280, 800);
      });
    for (const val of BETWEEN) expect(shows(withPage(val)), String(val)).not.toContain(false);
    const far = withPage(undefined, 1e7);
    const cam = (far.meta?.pages as { camera?: unknown }[])[0]!.camera;
    expect(cam, '정상 먼 장면 카메라는 남는다').toBeTruthy();
    expect(shows(far)).toEqual([true]);
  });

  it('정상 큰 값(지도 좌표 5e6~1e7 인치)은 그대로 — 해석 경고·코어 알림 0, 모든 면을 그린다', () => {
    const near = sq(100, sqPts(0, 0));
    const farB = sq(200, sqPts(5e6, 0));
    const vfar = open(modelDat({ root: entities(undefined, { vertices: [...farB.vertices, ...near.vertices], edges: [...farB.edges, ...near.edges], faces: [face(250, PLANE, loopOf(200)), face(150, PLANE, loopOf(100))] }) }));
    const all = open(modelDat({ root: entities(undefined, facesBA(undefined, 'x', 1e7, 1e7)) }));
    for (const [what, s] of [
      ['면 하나 5e6', vfar],
      ['배치 1e7', placed([1e7, 0, 0])],
      ['배치 z −1e7', placed([0, 0, -1e7])],
      ['모두 1e7', all],
    ] as const) {
      expect(s.warnings ?? [], what).toEqual([]);
      expect(checkScene(s).issues, what).toEqual([]);
      expect(drawnIn(s, FAR_BOX), what).toBe(4);
    }
  });

  it('pointOk·placementOk·texMatrixOk의 상한은 코어 좌표 한도(COORD_LIMIT)를 가장 큰 단위 배율(mm·cm 장면 25.4)로 나눈 값 — 한도는 받고 바로 위는 거른다', () => {
    const limit = COORD_LIMIT / 25.4;
    const up = limit * (1 + 2 ** -52);
    expect(COORD_LIMIT).toBe(1e15);
    expect(pointOk(limit, -limit, 0)).toBe(true);
    expect(pointOk(up, 0, 0)).toBe(false);
    expect(pointOk(0, 0, -up)).toBe(false);
    const at = (x: number): number[] => [1, 0, 0, 0, 1, 0, 0, 0, 1, x, 0, 0, 1];
    expect(placementOk(at(limit))).toBe(true);
    expect(placementOk(at(-up))).toBe(false);
    expect(texMatrixOk([limit, 0, 0, 0, 1, 0, 0, 0, 1])).toBe(true);
    expect(texMatrixOk([up, 0, 0, 0, 1, 0, 0, 0, 1])).toBe(false);
  });
});
