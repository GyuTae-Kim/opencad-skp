/**
 * 394차(리드가 정함 — 393차가 남긴 둘):
 * (가) 2021 이후 읽기(vffannot readSection)는 단면 평면 칸이 꼭 32바이트가 아니면(0·8·24·40바이트·꼬리표 없음) 평면을 (0, 0, 1, 0)으로 두었다 —
 *      그 단면이 활성이면 모형의 z < 0 쪽이 경고 없이 잘렸다. 2020 이하(mfcannot)는 f64 넷을 차례로 읽어 모자라면 잘림 예외라 같은 꼴이 없다.
 * (나) 평면은 멀쩡한데 그 단면을 놓는 그룹·컴포넌트 행렬이 0 배율·한 축 0 배율(뒤집을 수 없음)이면 xfPlane이 평면을 옮기지 못해 경고 없이 빠지거나,
 *      법선이 납작해진 축이면 상(像) 평면으로 「옮겨져」 남아 활성이면 z < 0을 경고 없이 잘랐다.
 * 먼저 센 것(.runtime/r394/fuzz.mjs — (가) 2021 이후 다섯 + 대조, (나) 두 형식 × 행렬 넷 × 평면 둘 + 대조 — 24개, 앱 해석 워커 길·pages.ts initialSections):
 * 경고 없이 z < 0 잘림 7 · 경고 없이 빠짐 12 · 경고 없이 다른 평면으로 남음 2 · 대조 그대로 3.
 * 이제 (가)는 평면 칸을 그릴 수 없는 값(NaN 넷)으로 넘기고, xfPlane은 행렬 3×3 행렬식이 0이면 옮기지 못함(null)으로 — 장면 쌓기(scene.ts — 두 형식 같은 길)는
 * 옮기지 못한 단면을 모두 392·393차와 같은 「깨진 단면」으로 빼고 있던 원문 「깨진 단면을 건너뛰었습니다」를 한 번 낸다. 활성이던 단면이 빠지면 활성 단면이 없는 장면과 같다.
 */
import { describe, expect, it } from 'vitest';
import type { Scene3d } from 'opencad-viewer3d/types';
import { skpToScene } from '../../src/index';
import { initialSections } from '../../src/app/pages';
import { base, edge, entities, f64, face, instance, modelDat, sectionPlanes, skpFile, tlv, utf8, vertex } from '../build';
import { mfcFile, squareEntities } from '../mfcwrite';

const BROKEN = '깨진 단면을 건너뛰었습니다';
type Plane = [number, number, number, number];

const square = {
  vertices: [vertex(1, 0, 0, 0), vertex(2, 100, 0, 0), vertex(3, 100, 100, 0), vertex(4, 0, 100, 0)],
  edges: [edge(11, 1, 2), edge(12, 2, 3), edge(13, 3, 4), edge(14, 4, 1)],
  faces: [face(21, [0, 0, 1, 0], [[11, 12, 13, 14].map((e) => [e, false] as [number, boolean])])],
};

/** 단면 하나(445c)를 손으로 — plane이 null이면 평면 꼬리표(445d) 없음, 배열이면 그 길이 × 8바이트 */
const rawSection = (id: number, plane: number[] | null, name: string): Uint8Array =>
  tlv(0x445c, base(id, {}), ...(plane ? [tlv(0x445d, f64(...plane))] : []), tlv(0x445e, utf8(name)), tlv(0x445f, utf8('')));

/** (가) 2021 이후: 정사각형 면 + 활성 단면 A(평면 칸을 그 길이로) + 멀쩡한 단면 B(y = 200) */
function lengthScene(plane: number[] | null): Scene3d {
  const root = entities(undefined, { ...square, extra: [tlv(0x1393, rawSection(90, plane, 'A'), rawSection(91, [0, 1, 0, -200], 'B'))], activeSection: 90 });
  return skpToScene(skpFile(modelDat({ root })), { name: 'len.skp' });
}

/** (나) 그룹 정의 안 활성 단면 A(평면 a) + 그 그룹을 놓는 행렬 13개(3×3 행, 이동, 나눔수) + 뿌리 정사각형·단면 B — 2021 이후 */
function vffGroup(a: Plane, m13: number[]): Scene3d {
  const root = entities(undefined, { ...square, groups: [instance(45, 73, m13)], extra: [sectionPlanes([{ id: 91, plane: [0, 1, 0, -200], name: 'B' }])] });
  const inner = entities(73, { extra: [sectionPlanes([{ id: 90, plane: a, name: 'A' }])], activeSection: 90 });
  return skpToScene(skpFile(modelDat({ root, definitions: [{ name: 'G', entities: inner, kind: 1 }] })), { name: 'grp.skp' });
}

/** 같은 꼴 2020 이하(스키마 v18 — 정사각형 0~10) */
const mfcGroup = (a: Plane, m13: number[]): Scene3d =>
  skpToScene(
    mfcFile({
      schemas: 'v18',
      definitions: [{ name: 'G', entities: { sections: [{ plane: a, name: 'A', active: true }] } }],
      root: squareEntities({ instances: [{ kind: 'group', def: 0, xform: m13 }], sections: [{ plane: [0, 1, 0, -200], name: 'B' }] }),
    }),
    { name: 'old.skp' },
  );

const FORMATS = [
  ['2021 이후', vffGroup],
  ['2020 이하', mfcGroup],
] as const;

const names = (s: Scene3d): string[] => ((s.meta?.sectionPlanes ?? []) as { name: string }[]).map((p) => p.name);
const brokenCount = (s: Scene3d): number => (s.warnings ?? []).filter((w) => w === BROKEN).length;

/** 뒤집을 수 없는 행렬: 0 배율·한 축 0 배율 셋(이동이 있어도) */
const SINGULAR: [string, number[]][] = [
  ['0 배율', [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 1]],
  ['x축 0', [0, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0, 1]],
  ['y축 0', [1, 0, 0, 0, 0, 0, 0, 0, 1, 0, 0, 0, 1]],
  ['z축 0', [1, 0, 0, 0, 1, 0, 0, 0, 0, 0, 0, 0, 1]],
  ['z축 0 + 이동', [1, 0, 0, 0, 1, 0, 0, 0, 0, 5, 5, 20, 1]],
];
const PLANES: Plane[] = [
  [1, 0, 0, 50],
  [0, 0, 1, 5],
];

describe('394차 32바이트가 아닌 단면 평면 칸·뒤집을 수 없는 행렬로 놓인 단면', () => {
  it('(가) 2021 이후 평면 칸이 0·8·24·40바이트이거나 없으면 그 단면만 「깨진 단면」으로 빼고 경고 한 번 — (0, 0, 1, 0)으로 활성 자르기 없음', () => {
    for (const plane of [[], [1], [1, 0, 0], [1, 0, 0, 50, 0], null]) {
      const s = lengthScene(plane);
      const label = plane ? `${plane.length * 8}바이트` : '꼬리표 없음';
      expect(names(s), label).toEqual(['B']);
      expect(brokenCount(s), label).toBe(1);
      expect(initialSections(s.meta), label).toEqual([]);
      expect(s.meshes, label).toHaveLength(1);
    }
  });

  it('(나) 0 배율·한 축 0 배율 행렬로 놓인 단면은 법선 방향과 관계없이 그 단면만 빼고 경고 한 번 — 열 때 자르는 단면 없음(두 형식)', () => {
    for (const [what, open] of FORMATS)
      for (const [mName, m] of SINGULAR)
        for (const a of PLANES) {
          const s = open(a, m);
          const label = `${what} ${mName} ${a.join(',')}`;
          expect(names(s), label).toEqual(['B']);
          expect(brokenCount(s), label).toBe(1);
          expect(initialSections(s.meta), label).toEqual([]);
        }
  });

  it('대조: 32바이트 평면·단위·이동·거울·작은 배율·한 축만 늘린 행렬은 그대로 — 경고 없이 열 때 그 단면으로 자른다', () => {
    const ok = lengthScene([1, 0, 0, 50]);
    expect(names(ok)).toEqual(['A', 'B']);
    expect(brokenCount(ok)).toBe(0);
    expect(initialSections(ok.meta).map((p) => p.plane.name)).toEqual(['A']);
    for (const [what, open] of FORMATS)
      for (const m of [
        [1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0, 1],
        [1, 0, 0, 0, 1, 0, 0, 0, 1, 30, -20, 5, 1],
        [-1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0, 1],
        [1e-6, 0, 0, 0, 1e-6, 0, 0, 0, 1e-6, 0, 0, 0, 1],
        [1, 0, 0, 0, 1, 0, 0, 0, 40, 0, 0, 0, 1],
      ])
        for (const a of PLANES) {
          const s = open(a, m);
          const label = `${what} ${m.join(',')} ${a.join(',')}`;
          expect(names(s).sort(), label).toEqual(['A', 'B']);
          expect(brokenCount(s), label).toBe(0);
          expect(initialSections(s.meta).map((p) => p.plane.name), label).toEqual(['A']);
        }
  });
});
