/**
 * 392차(리드가 좁힘 — DWG 493·494차 꼴): 그물 밖 장면 요소의 나올 수 없는 큰 유한 좌표가 장면 범위·줌 맞춤을 망가뜨리는지 먼저 셌다
 * (셈 도구는 .runtime/r392/fuzz.mjs — 저장소 쓰기 도구로 그물 밖 칸 하나를 ±1e300·2^64 넘음·NaN·무한으로 바꾼 표본 99개(정상 큰 값 1e6~1e7 대조 15 포함)를
 * 앱 해석 워커와 같은 길로 입력마다 3초 상한·한 번에 하나씩: 글·선형·반지름 치수·보조선·보조점·단면 평면·호 자료·그리기 축·느슨한 모서리).
 * - 장면 범위·맞춤 범위 > 1e30: 0 — Scene3d.bounds는 그물만(pointOk), 코어 맞춤 범위는 COORD_LIMIT(1e15)로 깨진 정점·원점을 빼고,
 *   그물 밖 쌓개가 먼 점을 제 원점 묶음으로 따로 모아(farWorld) 코어가 그 묶음만 「놓을 자리가 깨진 형상 묶음」으로 뺀다 — 같은 종류 멀쩡한 짝은 남는다.
 * - 멀쩡한 것까지 안 보임: 3 — 모두 활성 단면 평면의 거리 칸(−1e300·−2^65·−Number.MAX_VALUE). 읽기(두 형식)·앱(pages.ts)·코어(planeFrom)가
 *   유한하면 그대로 써 모형 전체를 잘라 냈다(해석 경고 없이 빈 화면).
 * 이제 장면 쌓기(scene.ts — 두 형식 같은 길)가 평면에서 원점에 가장 가까운 점이 pointOk(2^64)가 아니면 그 단면만 빼고 있던 원문 「깨진 단면을 건너뛰었습니다」를 낸다.
 * 정직한 먼 평면(지도 좌표 1e7 인치)·큰 법선 배율은 그대로 쓴다(처리는 로컬 — 크기로 자르지 않음).
 */
import { describe, expect, it } from 'vitest';
import { sceneBounds } from 'opencad-viewer3d/bounds';
import { checkScene } from 'opencad-viewer3d/sceneissues';
import type { Scene3d } from 'opencad-viewer3d/types';
import { skpToScene } from '../../src/index';
import { initialSections } from '../../src/app/pages';
import { dimPoint, edge, entities, face, guideLines, linearDims, modelDat, sectionPlanes, skpFile, texts, vertex } from '../build';
import { mfcFile, squareEntities } from '../mfcwrite';

const BROKEN = '깨진 단면을 건너뛰었습니다';
type Plane = [number, number, number, number];
type V3 = [number, number, number];

/** 정사각형 면(0~100 인치) + 넘긴 요소 */
function vff(extra: Uint8Array[], activeSection?: number): Scene3d {
  const root = entities(undefined, {
    vertices: [vertex(1, 0, 0, 0), vertex(2, 100, 0, 0), vertex(3, 100, 100, 0), vertex(4, 0, 100, 0)],
    edges: [edge(11, 1, 2), edge(12, 2, 3), edge(13, 3, 4), edge(14, 4, 1)],
    faces: [face(21, [0, 0, 1, 0], [[11, 12, 13, 14].map((e) => [e, false] as [number, boolean])])],
    extra,
    ...(activeSection !== undefined ? { activeSection } : {}),
  });
  return skpToScene(skpFile(modelDat({ root })), { name: 'off.skp' });
}

/** 활성 단면 A(바꾸는 평면) + 멀쩡한 단면 B(y = 200, 활성 아님) — 2021 이후 */
const vffSections = (a: Plane): Scene3d =>
  vff([
    sectionPlanes([
      { id: 90, plane: a, name: 'A' },
      { id: 91, plane: [0, 1, 0, -200], name: 'B' },
    ]),
  ], 90);

/** 같은 꼴 2020 이하(스키마 v18 — 단면 이름 있음, 정사각형 0~10) */
const mfcSections = (a: Plane): Scene3d =>
  skpToScene(
    mfcFile({
      schemas: 'v18',
      root: squareEntities({
        sections: [
          { plane: a, name: 'A', active: true },
          { plane: [0, 1, 0, -200], name: 'B' },
        ],
      }),
    }),
    { name: 'old.skp' },
  );

const names = (s: Scene3d): string[] => ((s.meta?.sectionPlanes ?? []) as { name: string }[]).map((p) => p.name);

/** 선·점 묶음의 모든 꼭짓점(원점 더함)이 유한하고 |값| ≤ 1e15인지 — 아니면 묶음 id */
function farVertices(s: Scene3d): string[] {
  const bad: string[] = [];
  for (const l of [...s.lines, ...(s.points ?? [])]) {
    const o = l.origin ?? [0, 0, 0];
    for (let i = 0; i < l.positions.length; i++)
      if (!(Math.abs(l.positions[i]! + o[i % 3]!) <= 1e15)) {
        bad.push(l.id);
        break;
      }
  }
  return bad;
}

/** 코어가 실제로 그리는 장면(checkScene)의 선 묶음(id 앞부분)에 그 꼭짓점이 있는지 — 선분 두 끝이 모두 1e15 안일 때만 그린다 */
function drawnHas(s: Scene3d, prefix: string, p: V3): boolean {
  for (const l of checkScene(s).scene.lines) {
    if (!l.id.startsWith(prefix)) continue;
    const o = l.origin ?? [0, 0, 0];
    const q = l.positions;
    for (let i = 0; i + 5 < q.length; i += 6) {
      const a = [q[i]! + o[0], q[i + 1]! + o[1], q[i + 2]! + o[2]];
      const b = [q[i + 3]! + o[0], q[i + 4]! + o[1], q[i + 5]! + o[2]];
      if (![...a, ...b].every((x) => Math.abs(x) <= 1e15)) continue;
      for (const w of [a, b]) if (w.every((x, k) => Math.abs(x - p[k]!) < 1e-3)) return true;
    }
  }
  return false;
}

describe('392차 그물 밖 장면 요소의 나올 수 없는 큰 좌표', () => {
  it('거리 칸이 나올 수 없는 값인 활성 단면은 그 단면만 빼고 경고 — 열 때 자르는 단면 없음, 정사각형은 그대로(두 형식)', () => {
    for (const [what, open] of [
      ['2021 이후', vffSections],
      ['2020 이하', mfcSections],
    ] as const)
      // 395차: 상한이 코어 좌표 한도 ÷ 25.4(≈3.94e13 — 전 2^64)라 그 사이 거리(−1e17)도 깨진 단면
      for (const d of [-1e300, -(2 ** 65), -Number.MAX_VALUE, 1e300, 2 ** 65, -1e17]) {
        const s = open([1, 0, 0, d]);
        const label = `${what} 거리 ${d}`;
        expect(names(s), label).toEqual(['B']);
        expect(s.warnings ?? [], label).toContain(BROKEN);
        expect(initialSections(s.meta), label).toEqual([]);
        expect(s.meshes, label).toHaveLength(1);
        expect(farVertices(s), label).toEqual([]);
      }
  });

  it('정직한 먼 평면(지도 좌표 1e7 인치)·큰 법선 배율·상한(395차부터 ≈3.94e13 — 전 2^64) 안 거리는 그대로 — 경고 없이 열 때 그 단면으로 자른다(두 형식)', () => {
    for (const [what, open] of [
      ['2021 이후', vffSections],
      ['2020 이하', mfcSections],
    ] as const)
      for (const a of [
        [1, 0, 0, 50],
        [1, 0, 0, 1e7],
        [1, 0, 0, -1e7],
        [-(2 ** 65), 0, 0, 50],
        [0, 0, 1, -3.9e13],
      ] as Plane[]) {
        const s = open(a);
        const label = `${what} ${a.join(',')}`;
        expect(names(s), label).toEqual(['A', 'B']);
        expect(s.warnings ?? [], label).not.toContain(BROKEN);
        expect(initialSections(s.meta).map((p) => p.plane.name), label).toEqual(['A']);
      }
  });

  it('다른 그물 밖 요소의 큰 좌표는 그 요소 묶음만 — 같은 종류 멀쩡한 짝은 코어가 그리는 장면에 남고 맞춤 범위는 1e15 안(정상 큰 값은 그대로 맞춤에)', () => {
    const pair = (bad: V3): Scene3d =>
      vff([
        texts([
          { id: 60, text: 'T', point: dimPoint(1, bad), leader: [20, 20, 10], leaderType: 2 },
          { id: 61, text: 'U', point: dimPoint(1, [20, 80, 0]), leader: [20, 20, 10], leaderType: 2 },
        ]),
        linearDims([
          { id: 70, start: dimPoint(1, bad), end: dimPoint(1, [100, 0, 0]), offset: 20 },
          { id: 71, start: dimPoint(1, [0, 100, 0]), end: dimPoint(1, [100, 100, 0]), offset: 20 },
        ]),
        guideLines([
          { id: 80, point: bad, direction: [1, 0, 0] },
          { id: 82, point: [0, 50, 0], direction: [0, 1, 0] },
        ]),
      ]);
    for (const bad of [
      [0, 0, 1e300],
      [0, -1e300, 0],
      [2 ** 65, 0, 0],
      [0, 3.5e38, 0],
    ] as V3[]) {
      const s = pair(bad);
      const label = bad.join(',');
      expect(drawnHas(s, 'skp-leaders', [20, 80, 0]), `${label} 글 짝`).toBe(true);
      expect(drawnHas(s, 'skp-dims', [0, 100, 0]), `${label} 치수 짝`).toBe(true);
      const fit = sceneBounds(s, (x) => x.fit !== false);
      expect([...fit.min, ...fit.max].every((x) => Math.abs(x) <= 1e15), label).toBe(true);
      expect(Math.max(...fit.max.map(Math.abs), ...fit.min.map(Math.abs)), label).toBeLessThan(1e3);
    }
    // 지도 좌표 꼴(5e6 인치)의 글은 그대로 맞춤 범위에 든다
    const far = pair([5e6, 5e6, 0]);
    expect(sceneBounds(far, (x) => x.fit !== false).max[0]).toBeGreaterThanOrEqual(5e6);
    expect(drawnHas(far, 'skp-leaders', [20, 80, 0])).toBe(true);
  });
});
