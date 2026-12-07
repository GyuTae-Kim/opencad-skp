/**
 * 426차(작업자가 고름 — 426차 지시문 (가), 425차 VFF 꼴의 MFC 자리): SketchUp 2020 이하(MFC) 반지름·지름 치수(CDimensionRadial)의
 * 잰 호(CArcCurve)가 규격 밖일 때 무엇이 그려지나.
 * - MFC 호에는 반지름 칸이 따로 없고 x축 길이가 반지름이다(mfcmodel curve) — 425차 VFF의 「반지름 칸 음수·NaN」 갈래가 없다.
 * - 그대로(가드로 굳힘): 호 값 f64×14 가운데 NaN·무한이 하나라도 있으면 곡선 읽기가 호를 버려, 치수를 「잰 호를 찾지 못한」 알림과 함께 건너뛴다.
 * - 바뀌던 것(셈 1): x축이 길이 0이면 화살이 닿는 호 위 점·글 자리가 중심 한 점으로 경고 없이 그려졌다. 이제 425차 VFF 꼴로
 *   그릴 수 없는 값(NaN)을 넘겨 장면 쌓기가 사전에 이미 있는 원문 「깨진 치수를 건너뛰었습니다」로 빼고 알린다(새 원문 0).
 */
import { describe, expect, it } from 'vitest';
import { readSkpHeader } from '../../src/header';
import { readMfcModel } from '../../src/mfcmodel';
import type { SkpDimension, SkpModel } from '../../src/model';
import { buildSceneParts } from '../../src/scene';
import { mfcFile, type MfcEntitiesSpec } from '../mfcwrite';

const DIM = '깨진 치수를 건너뛰었습니다';
const LOST = '잰 호를 찾지 못한';
type V3 = [number, number, number];

/**
 * 반원 호 모서리 둘과 그 둘을 재는 반지름 치수 둘(각 π/2·글 거리 1.5).
 * 첫째는 멀쩡한 호(중심 원점·x축 [5,0,0]), 둘째는 x축만 바꾼 호(중심 [30,0,0]·법선 [0,0,1])
 */
function model(xaxis: V3, schemas: 'v5' | 'v20' = 'v20'): SkpModel {
  const root: MfcEntitiesSpec = {
    vertices: [
      [5, 0, 0],
      [-5, 0, 0],
      [35, 0, 0],
      [25, 0, 0],
    ],
    edges: [
      { a: 0, b: 1, curve: 0 },
      { a: 2, b: 3, curve: 1 },
    ],
    curves: [
      { arc: { center: [0, 0, 0], normal: [0, 0, 1], xaxis: [5, 0, 0], start: 0, end: Math.PI } },
      { arc: { center: [30, 0, 0], normal: [0, 0, 1], xaxis, start: 0, end: Math.PI } },
    ],
    radialDims: [
      { edge: 0, angle: Math.PI / 2, distance: 1.5 },
      { edge: 1, angle: Math.PI / 2, distance: 1.5 },
    ],
  };
  const bytes = mfcFile({ schemas, root });
  return readMfcModel(bytes, readSkpHeader(bytes)!).model;
}

const scene = (m: SkpModel) => buildSceneParts(m, new Map(), 1);
const count = (w: readonly string[], s: string): number => w.filter((x) => x === s).length;
/** 장면이 그리는 치수 목록 수(MFC 치수에는 영속 id가 없어 annotationItems는 노드 하나로 모인다) */
const dimCount = (p: ReturnType<typeof scene>): number => p.dimensions?.length ?? 0;
const finite = (v: readonly number[] | undefined): boolean => !!v && v.every(Number.isFinite);
const at30 = (m: SkpModel): SkpDimension | undefined => m.root.dimensions?.find((d) => d.center?.[0] === 30);
const close = (v: readonly number[] | undefined, w: number[]): void => {
  expect(v).toBeDefined();
  v!.forEach((x, i) => expect(x).toBeCloseTo(w[i]!, 9));
};

describe('426차 MFC 반지름 치수의 잰 호 — x축이 규격 밖일 때', () => {
  for (const schemas of ['v5', 'v20'] as const) {
    it(`${schemas} 멀쩡한 x축 [5,0,0] — 호 위 [30,5,0]·글 자리 [30,7.5,0], 장면에 치수 둘, 깨진 경고 0`, () => {
      const m = model([5, 0, 0], schemas);
      const d = at30(m);
      close(d?.arcPoint, [30, 5, 0]);
      close(d?.attach, [30, 7.5, 0]);
      const p = scene(m);
      expect(dimCount(p)).toBe(2);
      expect(count(p.warnings, DIM)).toBe(0);
    });

    // 고치기 전: 호 위 점·글 자리 모두 중심 [30,0,0] — 경고 없이 장면 치수 목록에 값 0으로 들고 글을 중심에 그렸다(2 실패)
    it(`${schemas} x축 길이 0(중심 한 점): 말없이 중심에 그리지 않고 그릴 수 없는 값 → 장면이 빼고 「깨진 치수」 한 번(멀쩡한 치수는 그대로)`, () => {
      const m = model([0, 0, 0], schemas);
      const d = at30(m);
      expect(d).toBeDefined();
      expect(finite(d!.arcPoint) || finite(d!.attach)).toBe(false);
      expect(m.warnings.filter((w) => w.includes('치수'))).toEqual([]);
      const p = scene(m);
      expect(dimCount(p)).toBe(1);
      expect(count(p.warnings, DIM)).toBe(1);
    });
  }

  it('그대로: 아주 짧아도 길이가 있는 x축(1e-6)은 그 길이로 그린다 — 호 위 [30,1e-6,0], 깨진 경고 0', () => {
    const m = model([1e-6, 0, 0]);
    close(at30(m)?.arcPoint, [30, 1e-6, 0]);
    const p = scene(m);
    expect(dimCount(p)).toBe(2);
    expect(count(p.warnings, DIM)).toBe(0);
  });

  const LOSTCASES: [string, V3][] = [
    ['x축 NaN', [NaN, 0, 0]],
    ['x축 +무한', [Infinity, 0, 0]],
    ['x축 -무한', [0, -Infinity, 0]],
  ];
  for (const [name, xaxis] of LOSTCASES) {
    it(`그대로(이미 뺌): ${name} — 곡선 읽기가 호를 버려 치수를 건너뛰고 「잰 호를 찾지 못한」 알림 한 번, 장면에 깨진 경고 0`, () => {
      const m = model(xaxis);
      expect(at30(m)).toBeUndefined();
      expect(m.root.dimensions?.length).toBe(1);
      expect(m.warnings.filter((w) => w.includes(LOST))).toHaveLength(1);
      const p = scene(m);
      expect(dimCount(p)).toBe(1);
      expect(count(p.warnings, DIM)).toBe(0);
    });
  }
});
