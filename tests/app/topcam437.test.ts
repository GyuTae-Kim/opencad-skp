/**
 * 437차 — 위에서 곧게 내려다보는(또는 올려다보는) 장면 카메라: 위 벡터가 없거나 시선과 나란해도 장면 보기 카메라가 깨지지 않는지(가드).
 * 코어 카메라는 위 벡터로 lookAt 셈을 하지 않고 yaw·pitch·roll로 나타낸다(scenecam.ts cameraFromSkp). 곧장 위·아래에서는 위 벡터의
 * 수평 성분으로 yaw를 얻고, 수평 성분이 없으면(없음·시선과 나란함) yaw 0 — 화면 위 = +y(SketchUp 위에서 보기와 같은 꼴), 굴림 0.
 * 같은 갈래로 시야각·평행 높이·종횡비가 비유한·0·음수여도 코어에 넘기는 거리·시야각이 유한한 양수인지 본다.
 */
import { describe, expect, it } from 'vitest';
import { cameraBasis, type CameraState } from 'opencad-viewer3d/camera';
import type { SkpCameraMeta } from '../../src/meta';
import { readCamera } from '../../src/app/pages';
import { cameraFromSkp } from '../../src/app/scenecam';

type V = readonly [number, number, number];

const dot = (a: readonly number[], b: readonly number[]): number => a[0]! * b[0]! + a[1]! * b[1]! + a[2]! * b[2]!;
const len = (a: readonly number[]): number => Math.hypot(a[0]!, a[1]!, a[2]!);

/** 목표는 원점. up이 undefined면 위 벡터 필드 없이 */
function skp(eye: V, up: V | undefined, extra: Record<string, unknown> = {}): SkpCameraMeta {
  const o: Record<string, unknown> = { eye: [...eye], target: [0, 0, 0], perspective: true, ...extra };
  if (up) o.up = [...up];
  return o as unknown as SkpCameraMeta;
}

/** 카메라의 수 필드(배열 안 수 포함) 모두 */
function numbersOf(c: CameraState): number[] {
  return Object.values(c).flatMap((v) => (typeof v === 'number' ? [v] : Array.isArray(v) ? (v as number[]) : []));
}

/** 코어에 넘기는 카메라가 유한하고, 시선이 눈−목표 쪽이고, 화면 위가 길이 1·시선에 수직인지 본 뒤 화면 위를 돌려준다 */
function viewUp(cam: SkpCameraMeta): readonly number[] {
  const c = cameraFromSkp(cam);
  expect(c).not.toBeNull();
  expect(numbersOf(c!).every(Number.isFinite)).toBe(true);
  expect(c!.distance).toBeGreaterThan(0);
  const b = cameraBasis(c!);
  const e = cam.eye;
  const n = len(e);
  expect(dot(b.back, [e[0]! / n, e[1]! / n, e[2]! / n])).toBeCloseTo(1, 9);
  expect(len(b.up)).toBeCloseTo(1, 9);
  expect(Math.abs(dot(b.up, b.back))).toBeLessThanOrEqual(1e-9);
  return b.up;
}

function expectVec(a: readonly number[], b: V): void {
  for (let i = 0; i < 3; i++) expect(a[i]!).toBeCloseTo(b[i], 9);
}

const DOWN: V = [0, 0, 10];
const UP_LOOK: V = [0, 0, -10];

describe('437차 위에서 곧게 내려다보는 장면 카메라 — 위 벡터가 없거나 시선과 나란할 때', () => {
  it('위 벡터 없음·[0,0,1]·[0,0,−1]: 화면 위 = +y(위에서 보기), 굴림 없음', () => {
    for (const up of [undefined, [0, 0, 1], [0, 0, -1]] as const) {
      expectVec(viewUp(skp(DOWN, up as V | undefined)), [0, 1, 0]);
      expect(cameraFromSkp(skp(DOWN, up as V | undefined))!.roll ?? 0).toBe(0);
    }
  });

  it('대조 — 멀쩡한 위 벡터는 그대로: [0,1,0] → +y, [1,0,0] → +x', () => {
    expectVec(viewUp(skp(DOWN, [0, 1, 0])), [0, 1, 0]);
    expectVec(viewUp(skp(DOWN, [1, 0, 0])), [1, 0, 0]);
  });

  it('평행 투영·2점 투시로 내려다보아도 같다', () => {
    expectVec(viewUp(skp(DOWN, undefined, { perspective: false, height: 20 })), [0, 1, 0]);
    expectVec(viewUp(skp(DOWN, [0, 0, 1], { twoPoint: true })), [0, 1, 0]);
  });

  it('곧게 올려다보기: 위 벡터 없음·나란함도 유한·수직, 대조 [0,1,0] → +y', () => {
    for (const up of [undefined, [0, 0, 1], [0, 0, -1]] as const) viewUp(skp(UP_LOOK, up as V | undefined));
    expectVec(viewUp(skp(UP_LOOK, [0, 1, 0])), [0, 1, 0]);
  });

  it('읽기(readCamera): 위 벡터가 없거나 길이 0이면 길이 있는 기본값', () => {
    for (const up of [undefined, [0, 0, 0]] as const) {
      const r = readCamera(skp(DOWN, up as V | undefined));
      expect(r).not.toBeNull();
      expect(len(r!.up)).toBeGreaterThan(0);
    }
  });
});

describe('437차 같은 갈래 — 시야각·평행 높이·종횡비가 비유한·0·음수', () => {
  const bad = [NaN, 0, -5, Infinity, -Infinity];

  it('원근 시야각: 코어 fovY가 유한한 양수(π 아래)', () => {
    for (const fovY of bad) {
      const c = cameraFromSkp(skp(DOWN, undefined, { fovY }));
      expect(c).not.toBeNull();
      expect(Number.isFinite(c!.fovY) && c!.fovY > 0 && c!.fovY < Math.PI).toBe(true);
      expect(c!.distance).toBeCloseTo(10, 9);
    }
  });

  it('평행 높이: 코어 거리가 유한한 양수', () => {
    for (const height of bad) {
      const c = cameraFromSkp(skp(DOWN, undefined, { perspective: false, height }));
      expect(c).not.toBeNull();
      expect(Number.isFinite(c!.distance) && c!.distance > 0).toBe(true);
    }
  });

  it('읽기(readCamera): 시야각·높이·종횡비는 없거나 유한한 양수', () => {
    const okOrMissing = (x: number | undefined): boolean => x === undefined || (Number.isFinite(x) && x > 0);
    for (const v of bad) {
      const r = readCamera(skp(DOWN, undefined, { fovY: v, height: v, aspect: v }));
      expect(r).not.toBeNull();
      expect([r!.fovY, r!.height, r!.aspect].every(okOrMissing)).toBe(true);
    }
  });
});
