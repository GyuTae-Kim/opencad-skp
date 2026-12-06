/**
 * 386차: 깨진 파일 견딤 — 바이트 바꿈 퍼즈가 찾은 어김의 재현(셈 도구는 .runtime/r386/fuzz.mjs — 저장소 쓰기 도구로 만든 합성 표본 다섯(2021+ 꾸러미 둘·2020 이하 셋)에서
 * 씨앗이 정해진 의사난수로 뒤집기·한 바이트·크기/오프셋/개수 칸 값·덧붙이기 입력 300개를 만들어, 앱 해석 워커와 같은 길로 입력마다 2초 상한·한 번에 하나씩 돌림).
 * 센 것: ① 잡히지 않은 예외·거부·죽음 0, 깨진 장면 3 ② 시간 상한 넘김 0 ③ 나올 수 없는 큰 버퍼 0 ④ 한국어가 아닌 내부 오류 원문 0.
 * 깨진 장면 셋은 모두 인스턴스 배치 행렬(f64 13개)의 칸 하나가 유한하지만 나올 수 없는 값으로 남은 것이다(칸 -5.5e303, w 3.6e-304 — 퍼즈가 바꾼 바이트 그대로).
 * 해석기는 유한한 값이면 받아 그 인스턴스를 펼쳤고, 좌표가 Float32 밖으로 넘쳐 그물·선 좌표에 NaN이 들었다 — 경고·손상 알림 없이(범위 상자는 NaN을 건너뛰어 모름).
 * 2021 이후 꾸러미 길은 NaN·무한 칸도 그대로 받았다(2020 이하는 「인스턴스 변환이 수가 아닙니다」로 깨진 요소 묶음 처리).
 * 이제 w로 나눈 칸이 2^64(Float32 최댓값의 제곱근 — 배치 칸과 좌표가 둘 다 이 안이면 곱이 Float32 안)를 넘거나 유한하지 않은 배치는 그릴 수 없는 값으로 보고(model.ts placementOk),
 * 2020 이하는 NaN과 같은 길(깨진 요소 묶음 — 일부만 보임 알림), 2021 이후는 「정의·변환이 없는 인스턴스를 건너뛰었습니다」(그 인스턴스만) — 둘 다 이미 있던 길·원문이다.
 */
import { describe, expect, it } from 'vitest';
import type { Scene3d } from 'opencad-viewer3d/types';
import { skpToScene } from '../../src/index';
import { matrixFrom13, placementOk } from '../../src/model';
import { IDENTITY13, edge, entities, face, instance, modelDat, skpFile, vertex } from '../build';
import { mfcFile, move13, squareEntities } from '../mfcwrite';

/** 퍼즈가 만든 값(바꾼 바이트 그대로): 1의 맨 위 바이트가 0이 된 w, 0의 위 두 바이트가 0xFF가 된 칸 */
const TINY_W = 3.645561009778199e-304;
const HUGE = -5.486124068793689e303;

/** 장면 그물·선·점 좌표가 모두 유한한지(아니면 그 묶음 이름) */
function nonFinite(scene: Scene3d): string[] {
  const bad: string[] = [];
  const check = (what: string, a: ArrayLike<number>): void => {
    for (let i = 0; i < a.length; i++)
      if (!Number.isFinite(a[i]!)) {
        bad.push(what);
        return;
      }
  };
  scene.meshes.forEach((m, i) => check(`그물 ${i}`, m.positions));
  scene.lines.forEach((l, i) => check(`선 ${i}`, l.positions));
  (scene.points ?? []).forEach((p, i) => check(`점 ${i}`, p.positions));
  return bad;
}

/** bytes 안 배치 행렬(f64 13개, 리틀 엔디언) 자리 — 하나뿐이어야 한다 */
function rowsAt(bytes: Uint8Array, rows: number[]): number {
  const pat = new Uint8Array(new Float64Array(rows).buffer);
  const found: number[] = [];
  for (let p = 0; p + pat.length <= bytes.length; p++) {
    let k = 0;
    while (k < pat.length && bytes[p + k] === pat[k]) k++;
    if (k === pat.length) found.push(p);
  }
  expect(found).toHaveLength(1);
  return found[0]!;
}

function setRow(bytes: Uint8Array, rows: number[], index: number, value: number): Uint8Array {
  const out = bytes.slice();
  new DataView(out.buffer).setFloat64(rowsAt(out, rows) + 8 * index, value, true);
  return out;
}

/** 퍼즈 씨앗 mfc-v15·mfc-v8(.runtime/r386/fuzzentry.ts makeSeeds와 같은 명세) */
const mfcV15 = (): Uint8Array =>
  mfcFile({
    layers: [{ name: 'Layer0' }],
    materials: [{ name: 'Red', color: [200, 0, 0, 255] }],
    definitions: [{ name: 'Box', entities: squareEntities() }],
    root: squareEntities({
      instances: [
        { def: 0, xform: move13(20, 0, 0) },
        { kind: 'group', def: 0, xform: move13(0, 20, 0) },
      ],
    }),
  });
const mfcV8 = (): Uint8Array =>
  mfcFile({ schemas: 'v8', layers: [{ name: 'Layer0' }], definitions: [{ name: 'Box', entities: squareEntities() }], root: squareEntities({ instances: [{ def: 0, xform: move13(20, 0, 0) }] }) });

/** 2021 이후 꾸러미: 바로 놓인 면 + 같은 정의의 컴포넌트 넷(멀쩡한 것 하나, 깨진 배치 셋 — 큰 칸·작은 w·NaN) */
function zipModel(broken: number[][]): Uint8Array {
  const sq = (id: number | undefined, base: number, extra: Parameters<typeof entities>[1] = {}): Uint8Array =>
    entities(id, {
      vertices: [vertex(base, 0, 0, 0), vertex(base + 1, 10, 0, 0), vertex(base + 2, 10, 10, 0), vertex(base + 3, 0, 10, 0)],
      edges: [edge(base + 4, base, base + 1), edge(base + 5, base + 1, base + 2), edge(base + 6, base + 2, base + 3), edge(base + 7, base + 3, base)],
      faces: [face(base + 8, [0, 0, 1, 0], [[base + 4, base + 5, base + 6, base + 7].map((x) => [x, false] as [number, boolean])])],
      ...extra,
    });
  const at = (x: number): number[] => [1, 0, 0, 0, 1, 0, 0, 0, 1, x, 0, 0, 1];
  const root = sq(undefined, 1, { components: [instance(20, 50, at(100)), ...broken.map((m, i) => instance(21 + i, 50, m))] });
  return skpFile(modelDat({ layers: [[1, 'Layer0']], defaultLayer: 1, definitions: [{ name: '판', entities: sq(50, 500) }], root }));
}

describe('386차 바이트 바꿈 퍼즈: 나올 수 없는 배치 행렬을 그리지 않는다', () => {
  it('2020 이하(퍼즈 재현 둘): 깨진 w·칸의 인스턴스가 NaN 좌표로 그려지지 않고 손상으로 알린다 — 멀쩡한 파일은 그대로', () => {
    for (const [name, make, rows, index, value] of [
      ['v15 그룹 w', mfcV15, move13(0, 20, 0), 12, TINY_W],
      ['v8 컴포넌트 칸', mfcV8, move13(20, 0, 0), 7, HUGE],
    ] as const) {
      const plain = skpToScene(make());
      expect(nonFinite(plain), name).toEqual([]);
      expect(plain.meta?.damaged, name).toBeFalsy();
      const scene = skpToScene(setRow(make(), [...rows], index, value));
      expect(nonFinite(scene), name).toEqual([]);
      expect(scene.meta?.damaged, name).toBe(true);
      expect(scene.meshes.length, name).toBeGreaterThan(0);
    }
  });

  it('2021 이후: 큰 칸·작은 w·NaN 배치의 인스턴스만 건너뛰고 있던 경고로 알린다 — 멀쩡한 인스턴스·면은 그대로', () => {
    const at = (x: number): number[] => [1, 0, 0, 0, 1, 0, 0, 0, 1, x, 0, 0, 1];
    const good = skpToScene(zipModel([]));
    const scene = skpToScene(zipModel([[HUGE, ...at(200).slice(1)], [...at(300).slice(0, 12), TINY_W], [...at(400).slice(0, 4), NaN, ...at(400).slice(5)]]));
    expect(nonFinite(good)).toEqual([]);
    expect(nonFinite(scene)).toEqual([]);
    expect((scene.warnings ?? []).filter((w) => w.includes('정의·변환이 없는 인스턴스를 건너뛰었습니다'))).toHaveLength(1);
    expect(scene.bounds).toEqual(good.bounds);
    expect(scene.meshes.map((m) => m.positions.length).reduce((a, b) => a + b, 0)).toBe(good.meshes.map((m) => m.positions.length).reduce((a, b) => a + b, 0));
  });

  it('placementOk: 정직한 배치(단위·먼 이동·큰 확대·w 0과 작은 w)는 받고, 유한하지 않거나 w로 나눈 칸이 상한(395차부터 코어 좌표 한도 ÷ 25.4 ≈ 3.94e13 — 전 2^64)을 넘는 배치만 거른다', () => {
    const at = (x: number, w = 1): number[] => [1, 0, 0, 0, 1, 0, 0, 0, 1, x, 0, 0, w];
    for (const ok of [IDENTITY13, at(1e9), at(-4e8), [1e6, 0, 0, 0, 1e6, 0, 0, 0, 1e6, 0, 0, 0, 1], at(5, 0), at(5, 1e-3), at(5, 1e300), IDENTITY13.slice(0, 12), at(3.9e13)])
      expect(placementOk(ok), JSON.stringify(ok)).toBe(true);
    for (const bad of [at(NaN), at(Infinity), [HUGE, ...at(0).slice(1)], at(1, TINY_W), at(2 ** 65), at(2 ** 64), at(1e16), at(1, 1e-20), IDENTITY13.slice(0, 11)])
      expect(placementOk(bad), JSON.stringify(bad)).toBe(false);
    // 행렬 만들기(matrixFrom13)는 그대로 — w 0·유한하지 않은 w는 1
    expect(Array.from(matrixFrom13(at(5, 0))).slice(12)).toEqual([5, 0, 0, 1]);
  });
});
