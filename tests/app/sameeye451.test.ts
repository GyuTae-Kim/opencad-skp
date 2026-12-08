/**
 * 451차 — 눈과 목표가 같은(또는 거의 같은) 장면 카메라: 장면으로 바꿀 때 카메라 위치·방향에 NaN이 들거나 알림 없이 다른 방향으로 바뀌는지.
 * 446차 후보 G(446~450차가 세지 않음 — 리드가 정한 첫 후보). 446차 시험 틀(shortup446 — 장면 카메라 합성 입력 `skp(eye, up)`)에 목표를 더해 쓴다.
 * - 눈 = 목표: readCamera가 거른다(null) → 장면 적용 계획의 카메라 null(지금 보기 그대로 — 기본 보기로 바뀌지 않는다), NaN 없음.
 * - 거리 1e-12·1e-300: 시선 방향 그대로 유한한 코어 카메라.
 * - 위 벡터가 시선과 나란함(±시선, 곧게 내려다보거나 올려다볼 때 [0,0,±1]·없음): 유한, 시선 방향 그대로, 굴림 0.
 */
import { describe, expect, it } from 'vitest';
import { cameraBasis, cameraEye, type CameraState } from 'opencad-viewer3d/camera';
import type { SkpCameraMeta, SkpPageMeta } from '../../src/meta';
import { readCamera } from '../../src/app/pages';
import { cameraFromSkp, initialView, pagePlan, transitionCamera } from '../../src/app/scenecam';

type V = readonly [number, number, number];

/** 446차 틀에 목표·투영을 더함: 원근이 기본, up이 null이면 위 벡터 없음 */
function skp(eye: V, up: V | null, target: V = [0, 0, 0], extra: Record<string, unknown> = {}): SkpCameraMeta {
  const o: Record<string, unknown> = { eye: [...eye], target: [...target], perspective: true, ...extra };
  if (up) o.up = [...up];
  return o as unknown as SkpCameraMeta;
}

const page = (camera: SkpCameraMeta): SkpPageMeta => ({ name: '장면 1', camera }) as unknown as SkpPageMeta;

const unit = (v: V): V => {
  const l = Math.hypot(...v);
  return [v[0] / l, v[1] / l, v[2] / l];
};
const neg = (v: V): V => [-v[0], -v[1], -v[2]];
/** from에서 dir 쪽으로 d만큼 떨어진 점 */
const along = (dir: V, d: number, from: V = [0, 0, 0]): V => {
  const u = unit(dir);
  return [from[0] + u[0] * d, from[1] + u[1] * d, from[2] + u[2] * d];
};

/** 코어 카메라의 모든 수(거리·각·시야·굴림·렌즈 이동·목표·눈·틀)가 유한한지 */
function allFinite(c: CameraState): boolean {
  const b = cameraBasis(c);
  const nums = [c.distance, c.yaw, c.pitch, c.fovY, c.roll ?? 0, c.shiftX ?? 0, c.shiftY ?? 0, ...c.target, ...cameraEye(c), ...b.back, ...b.up, ...b.right];
  return nums.every((v) => Number.isFinite(v));
}

/** 시선 반대 방향(back)이 dir(눈 − 목표)과 같고 화면 위가 시선에 수직인지 */
function sightKept(c: CameraState, dir: V): boolean {
  const { back, up } = cameraBasis(c);
  const u = unit(dir);
  const along = back[0] * u[0] + back[1] * u[1] + back[2] * u[2];
  const ortho = Math.abs(up[0] * back[0] + up[1] * back[1] + up[2] * back[2]);
  return along > 1 - 1e-9 && ortho < 1e-9;
}

const Z_UP: V = [0, 0, 1];
const OBLIQUE: V = [10, -10, 5];
const DOWN: V = [0, 0, 10];
const UP_EYE: V = [0, 0, -10];
/** 원근 · 평행(화면 높이 있음) · 평행(높이 없음 — 대상점 깊이의 원근 높이로) */
const PROJ: readonly Record<string, unknown>[] = [{}, { perspective: false, height: 100 }, { perspective: false }];
const SAME: readonly V[] = [
  [0, 0, 0],
  [5, 5, 5],
  [1e6, -3e5, 2e4],
];
const NEAR_DIRS: readonly V[] = [OBLIQUE, [0, 0, 1], [0, 0, -1], [1, 0, 0]];
const DISTS = [1e-12, 1e-300] as const;

function cam(m: SkpCameraMeta): CameraState {
  const c = cameraFromSkp(m);
  expect(c).not.toBeNull();
  return c!;
}

describe('451차 눈과 목표가 같은(거의 같은) 장면 카메라 — NaN 없이, 알림 없이 다른 방향으로 바뀌지 않게', () => {
  it('입력이 만들어짐 — 대조 카메라와 거리 1e-12·1e-300 카메라는 readCamera를 지나고, 눈 = 목표는 거른다', () => {
    expect(readCamera(skp(OBLIQUE, Z_UP))).not.toBeNull();
    expect(readCamera(skp(along(OBLIQUE, 1e-12), Z_UP))).not.toBeNull();
    expect(readCamera(skp(along(OBLIQUE, 1e-300), Z_UP))).not.toBeNull();
    expect(readCamera(skp([5, 5, 5], Z_UP, [5, 5, 5]))).toBeNull();
    expect(allFinite(cam(skp(OBLIQUE, Z_UP)))).toBe(true);
    expect(sightKept(cam(skp(OBLIQUE, Z_UP)), OBLIQUE)).toBe(true);
  });

  it('눈 = 목표: 코어 카메라 null, 장면 적용 계획은 카메라를 바꾸지 않음(세로 화면 맞춤이 있어도)', () => {
    for (const p of SAME)
      for (const up of [Z_UP, null])
        for (const proj of PROJ) {
          const m = skp(p, up, p, proj);
          expect(cameraFromSkp(m)).toBeNull();
          for (const ctx of [{}, { viewAspect: 0.5 }]) {
            const plan = pagePlan(page(m), ctx);
            expect(plan.camera).toBeNull();
            expect(plan.fit).toBeNull();
            expect(plan.seconds).toBe(0);
          }
        }
    // 파일을 열 때(장면 전환 아님): 모형 카메라를 못 쓰면 앱 전체 보기(null) — 대조는 쓴다
    expect(initialView({ camera: skp([5, 5, 5], Z_UP, [5, 5, 5]) }, null, 800, 600)).toBeNull();
    expect(initialView({ camera: skp(OBLIQUE, Z_UP) }, null, 800, 600)).not.toBeNull();
  });

  it('거리 1e-12·1e-300: 모든 수 유한, 시선 방향·목표 그대로', () => {
    const bad: string[] = [];
    for (const d of DISTS)
      for (const dir of NEAR_DIRS)
        for (const [pi, proj] of PROJ.entries()) {
          const name = `${d} [${dir.join(',')}] 투영${pi}`;
          const c = cameraFromSkp(skp(along(dir, d), Z_UP, [0, 0, 0], proj));
          if (!c) {
            bad.push(`${name} null`);
            continue;
          }
          if (!allFinite(c)) bad.push(`${name} NaN`);
          else if (!sightKept(c, dir)) bad.push(`${name} 방향`);
          if (c.target.some((v) => v !== 0)) bad.push(`${name} 목표`);
        }
    expect(bad).toEqual([]);
  });

  it('큰 자리에서 거리 1e-12: 반올림으로 방향이 조금 달라도 NaN 없음 — 반올림으로 같은 점이 되면(1e-300) null', () => {
    const T: V = [1000, 2000, 300];
    const bad: string[] = [];
    let made = 0;
    for (const d of DISTS)
      for (const dir of NEAR_DIRS)
        for (const [pi, proj] of PROJ.entries()) {
          const c = cameraFromSkp(skp(along(dir, d, T), Z_UP, T, proj));
          if (!c) continue;
          made++;
          if (!allFinite(c)) bad.push(`${d} [${dir.join(',')}] 투영${pi} NaN`);
        }
    expect(made).toBe(NEAR_DIRS.length * PROJ.length);
    expect(bad).toEqual([]);
    expect(cameraFromSkp(skp(along(OBLIQUE, 1e-300, T), Z_UP, T))).toBeNull();
  });

  it('위 벡터가 시선과 나란함(거리 보통·1e-12): 유한, 시선 방향 그대로, 굴림 0', () => {
    const cases: readonly (readonly [V, V | null])[] = [
      [OBLIQUE, OBLIQUE],
      [OBLIQUE, neg(OBLIQUE)],
      [DOWN, [0, 0, 1]],
      [DOWN, [0, 0, -1]],
      [DOWN, null],
      [UP_EYE, [0, 0, 1]],
      [UP_EYE, null],
    ];
    const bad: string[] = [];
    for (const d of [null, 1e-12])
      for (const [eye0, up] of cases)
        for (const [pi, proj] of PROJ.entries()) {
          const eye = d === null ? eye0 : along(eye0, d);
          const name = `${d ?? '보통'} 눈[${eye0.join(',')}] 위[${up?.join(',') ?? '없음'}] 투영${pi}`;
          const c = cameraFromSkp(skp(eye, up, [0, 0, 0], proj));
          if (!c) {
            bad.push(`${name} null`);
            continue;
          }
          if (!allFinite(c)) bad.push(`${name} NaN`);
          else if (!sightKept(c, eye0)) bad.push(`${name} 방향`);
          if ((c.roll ?? 0) !== 0) bad.push(`${name} 굴림`);
        }
    expect(bad).toEqual([]);
  });

  it('장면 적용 계획(세로 화면 맞춤)·장면 전환 가운데도 유한', () => {
    const from = cam(skp(OBLIQUE, Z_UP));
    const odd = [
      skp(along(OBLIQUE, 1e-12), Z_UP),
      skp(along([0, 0, 1], 1e-300), null, [0, 0, 0], { perspective: false }),
      skp(OBLIQUE, OBLIQUE),
      skp(DOWN, [0, 0, -1], [0, 0, 0], { perspective: false, height: 100 }),
    ];
    const bad: string[] = [];
    for (const [i, m] of odd.entries()) {
      const plan = pagePlan(page(m), { viewAspect: 0.5 });
      if (!plan.camera) {
        bad.push(`${i} 계획 null`);
        continue;
      }
      if (!allFinite(plan.camera)) bad.push(`${i} 계획 NaN`);
      if (!allFinite(transitionCamera(from, plan.camera, 0.5))) bad.push(`${i} 전환(보통→) NaN`);
      if (!allFinite(transitionCamera(plan.camera, from, 0.5))) bad.push(`${i} 전환(→보통) NaN`);
    }
    expect(bad).toEqual([]);
  });
});
