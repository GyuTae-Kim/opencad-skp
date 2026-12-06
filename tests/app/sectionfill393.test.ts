/**
 * 393차(리드가 정함 — 392차가 남긴 것): 읽기 두 형식(2021 이후 vffannot readSection·2020 이하 mfcannot CSectionPlane)은 단면 평면 칸이
 * 유한하지 않으면(NaN·무한) 평면을 (0, 0, 1, 0)으로 바꿔 두었다 — 그 단면이 활성이면 파일이 뜻한 평면이 아닌 바닥 평면으로 모형의 z < 0 쪽이
 * 경고 없이 잘렸다. 법선 칸이 0 길이인 단면은 장면 쌓기(xfPlane null)에서 경고 없이 빠졌다.
 * 먼저 센 것(.runtime/r393/fuzz.mjs — 두 형식 × (칸 넷 × NaN·+무한·−무한 + 0 길이 법선 둘 + 대조) 30개, 앱 해석 워커 길·pages.ts initialSections):
 * 경고 없이 z < 0 잘림 24 · 경고 없이 빠짐 4 · 대조 적용 2.
 * 이제 읽기는 칸을 그대로 넘기고, 장면 쌓기(scene.ts — 두 형식 같은 길)가 평면 칸이 그릴 수 없는 값(유한하지 않음·0 길이 법선)인 단면을
 * 392차와 같은 「깨진 단면」으로 빼고 있던 원문 「깨진 단면을 건너뛰었습니다」를 한 번 낸다 — 활성이던 단면이 빠지면 활성 단면이 없는 장면과 같다.
 */
import { describe, expect, it } from 'vitest';
import type { Scene3d } from 'opencad-viewer3d/types';
import { skpToScene } from '../../src/index';
import { initialSections } from '../../src/app/pages';
import { edge, entities, face, modelDat, sectionPlanes, skpFile, vertex } from '../build';
import { mfcFile, squareEntities } from '../mfcwrite';

const BROKEN = '깨진 단면을 건너뛰었습니다';
type Plane = [number, number, number, number];

/** 2021 이후: 정사각형 면(0~100 인치) + 단면 A(바꾸는 평면, 활성)·B(y = 200, 활성 아님) */
function vffSections(a: Plane, b: Plane = [0, 1, 0, -200]): Scene3d {
  const root = entities(undefined, {
    vertices: [vertex(1, 0, 0, 0), vertex(2, 100, 0, 0), vertex(3, 100, 100, 0), vertex(4, 0, 100, 0)],
    edges: [edge(11, 1, 2), edge(12, 2, 3), edge(13, 3, 4), edge(14, 4, 1)],
    faces: [face(21, [0, 0, 1, 0], [[11, 12, 13, 14].map((e) => [e, false] as [number, boolean])])],
    extra: [
      sectionPlanes([
        { id: 90, plane: a, name: 'A' },
        { id: 91, plane: b, name: 'B' },
      ]),
    ],
    activeSection: 90,
  });
  return skpToScene(skpFile(modelDat({ root })), { name: 'sec.skp' });
}

/** 같은 꼴 2020 이하(스키마 v18 — 단면 이름 있음, 정사각형 0~10) */
const mfcSections = (a: Plane, b: Plane = [0, 1, 0, -200]): Scene3d =>
  skpToScene(
    mfcFile({
      schemas: 'v18',
      root: squareEntities({
        sections: [
          { plane: a, name: 'A', active: true },
          { plane: b, name: 'B' },
        ],
      }),
    }),
    { name: 'old.skp' },
  );

const FORMATS = [
  ['2021 이후', vffSections],
  ['2020 이하', mfcSections],
] as const;

const names = (s: Scene3d): string[] => ((s.meta?.sectionPlanes ?? []) as { name: string }[]).map((p) => p.name);
const brokenCount = (s: Scene3d): number => (s.warnings ?? []).filter((w) => w === BROKEN).length;

/** 칸 넷(법선 a·b·c·거리 d) 하나씩 NaN·+무한·−무한 12 + 0 길이 법선 둘 */
const BAD: Plane[] = [];
for (const k of [0, 1, 2, 3])
  for (const v of [NaN, Infinity, -Infinity]) {
    const p: Plane = [1, 0, 0, 50];
    p[k] = v;
    BAD.push(p);
  }
BAD.push([0, 0, 0, 50], [0, 0, 0, 0]);

describe('393차 유한하지 않거나 0 길이 법선인 단면 평면 칸', () => {
  it('그 단면만 「깨진 단면」으로 빼고 경고 한 번 — (0, 0, 1, 0)으로 바꿔 활성으로 자르지 않음, 열 때 자르는 단면 없음(두 형식)', () => {
    for (const [what, open] of FORMATS)
      for (const a of BAD) {
        const s = open(a);
        const label = `${what} ${a.join(',')}`;
        expect(names(s), label).toEqual(['B']);
        expect(brokenCount(s), label).toBe(1);
        expect(initialSections(s.meta), label).toEqual([]);
        expect(s.meshes, label).toHaveLength(1);
      }
  });

  it('깨진 단면이 둘이어도 경고는 한 번, 멀쩡한 짝 없이 단면 목록이 빔(두 형식)', () => {
    for (const [what, open] of FORMATS) {
      const s = open([NaN, 0, 1, 0], [0, 0, 0, 5]);
      expect(names(s), what).toEqual([]);
      expect(brokenCount(s), what).toBe(1);
      expect(initialSections(s.meta), what).toEqual([]);
    }
  });

  it('멀쩡한 평면(바닥 평면 (0, 0, 1, 0) 자체·작은 법선 포함)은 그대로 — 경고 없이 열 때 그 단면으로 자른다(두 형식)', () => {
    for (const [what, open] of FORMATS)
      for (const a of [
        [1, 0, 0, 50],
        [0, 0, 1, 0],
        [0, 0, 1e-9, 0],
        [0, -1, 0, 5],
      ] as Plane[]) {
        const s = open(a);
        const label = `${what} ${a.join(',')}`;
        expect(names(s), label).toEqual(['A', 'B']);
        expect(brokenCount(s), label).toBe(0);
        expect(initialSections(s.meta).map((p) => p.plane.name), label).toEqual(['A']);
      }
  });
});
