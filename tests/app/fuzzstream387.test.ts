/**
 * 387차: 퍼즈 둘째 — 386차가 덮지 못한 길(셈 도구는 .runtime/r387/fuzz.mjs — 저장소 쓰기 도구로 만든 합성 표본에서 씨앗이 정해진 의사난수로 입력 200개를 만들어
 * 앱 해석 워커와 같은 길(무늬 손질 포함)로 입력마다 3초 상한·한 번에 하나씩 돌림):
 * (가) 풀면서 읽기 표본(압축 model.dat 1.6 MB — 앱 워커 문턱 1 MiB 넘음) 바꿈 100 — 파일 바이트(압축 흐름·ZIP 칸·잘림) 50 + 풀린 model.dat 바꿔 다시 꾸림 50
 * (나) 무늬 표본(PNG 색 바꾼 무늬·JPEG) 그림 바이트 바꿈 50 (다) 정점·면 평면·무늬 위치 행렬 칸에 나올 수 없는 큰 값 50.
 * 센 것: ① 예외·거부·죽음·깨진 장면 0 ② 시간 상한 넘김 0 ③ 나올 수 없는 큰 버퍼 0 ④ 내부 오류 원문 0 ⑤ NaN·무한 좌표가 장면에 들어감 23 — 모두 (다).
 * 23 가운데 22는 정점 좌표 칸이다(2021 이후 14 · 2020 이하 8): 해석기는 정점 좌표를 그대로 받아(2021 이후는 NaN·무한도, 2020 이하는 유한하면)
 * 1e155·3.5e38·Number.MAX_VALUE 같은 값이 Float32 좌표에서 무한이 되어 그물·선·범위에 무한·NaN이 들었다 — 경고 없이, 같은 그물에 모인 멀쩡한 면까지.
 * 이제 정점 좌표도 배치 행렬과 같은 상한(2^64 — model.ts pointOk)으로 거른다: 2021 이후는 이미 있던 「좌표가 없는 정점을 건너뛰었습니다」(그 정점과 그것을 쓰는 모서리·면만),
 * 2020 이하는 NaN과 같은 길(「정점 위치가 수가 아닙니다」 — 깨진 요소 묶음, 손상 알림). 남은 하나(무늬 위치 행렬 칸 1e155 → 무늬 좌표 무한)는 README 남은 일.
 */
import { describe, expect, it } from 'vitest';
import type { Scene3d } from 'opencad-viewer3d/types';
import { skpToScene, skpToSceneAsync, type SkpModelRead } from '../../src/index';
import { pointOk } from '../../src/model';
import { edge, entities, face, IDENTITY13, instance, modelDat, skpFile, vertex } from '../build';
import { mfcFile, move13, squareEntities } from '../mfcwrite';

/** 장면 그물(좌표·법선·무늬 좌표)·선·점·범위가 모두 유한한지(아니면 그 자리 이름) */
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
  });
  scene.lines.forEach((l, i) => check(`선 ${i}`, l.positions));
  (scene.points ?? []).forEach((p, i) => check(`점 ${i}`, p.positions));
  if (scene.bounds) {
    check('범위 아래', scene.bounds.min);
    check('범위 위', scene.bounds.max);
  }
  return bad;
}

const positions = (s: Scene3d): number => s.meshes.reduce((a, m) => a + m.positions.length, 0);

/** 정사각형 면 하나(정점 base..base+3, 모서리 base+4.., 면 base+8). bad가 있으면 정점 base+1의 좌표 칸 k를 그 값으로 */
function square(base: number, x: number, bad?: { k: number; value: number }) {
  const p = [
    [x, 0, 0],
    [x + 10, 0, 0],
    [x + 10, 10, 0],
    [x, 10, 0],
  ];
  if (bad) p[1]![bad.k] = bad.value;
  return {
    vertices: p.map((q, i) => vertex(base + i, q[0]!, q[1]!, q[2]!)),
    edges: [edge(base + 4, base, base + 1), edge(base + 5, base + 1, base + 2), edge(base + 6, base + 2, base + 3), edge(base + 7, base + 3, base)],
    faces: [face(base + 8, [0, 0, 1, 0], [[base + 4, base + 5, base + 6, base + 7].map((e) => [e, false] as [number, boolean])])],
  };
}

/** 2021 이후 꾸러미: 바로 놓인 정사각형 둘(앞 것의 정점 하나만 bad) */
function zipModel(bad?: { k: number; value: number }): Uint8Array {
  const a = square(1, 0, bad);
  const b = square(20, 30);
  return skpFile(modelDat({ root: entities(undefined, { vertices: [...a.vertices, ...b.vertices], edges: [...a.edges, ...b.edges], faces: [...a.faces, ...b.faces] }) }));
}

/** 풀면서 읽기 꼴(글꼴 절이 있어 정의를 하나씩 읽는다): 정의 둘(앞 것의 정점 하나만 bad)과 그 인스턴스 */
function streamModel(bad?: { k: number; value: number }): Uint8Array {
  return skpFile(
    modelDat({
      fonts: [{ id: 900, face: 'Arial' }],
      definitions: [
        { name: '깨진 판', entities: entities(50, square(100, 0, bad)) },
        { name: '판', entities: entities(60, square(200, 0)) },
      ],
      root: entities(undefined, { components: [instance(70, 50, IDENTITY13), instance(71, 60, move13(0, 30, 0))] }),
    }),
  );
}

/** 퍼즈 씨앗 mfc-v15(.runtime/r387/fuzzentry.ts makeSeeds와 같은 명세) */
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

/** bytes 안 f64 값 v(리틀 엔디언)의 n번째 자리를 value로 바꾼 사본(퍼즈가 바꾼 자리 그대로) */
function setNth(bytes: Uint8Array, v: number, n: number, value: number): Uint8Array {
  const out = bytes.slice();
  const dv = new DataView(out.buffer);
  const found: number[] = [];
  for (let p = 0; p + 8 <= out.length; p++) if (dv.getFloat64(p, true) === v) found.push(p);
  expect(found.length).toBeGreaterThan(n);
  dv.setFloat64(found[n]!, value, true);
  return out;
}

/** 퍼즈가 장면에 무한·NaN을 낸 정점 값 */
const BAD = [1e300, -3.5e38, Number.MAX_VALUE, 1e155, NaN, -Infinity, 2 ** 65];

describe('387차 퍼즈 둘째: 나올 수 없는 정점 좌표를 그리지 않는다', () => {
  it('2021 이후(퍼즈 재현 — 정점 칸): 그 정점의 면만 건너뛰고 있던 경고로 알린다 — 멀쩡한 면·파일은 그대로', () => {
    const good = skpToScene(zipModel());
    expect(nonFinite(good)).toEqual([]);
    expect(good.warnings ?? []).toEqual([]);
    for (const value of BAD)
      for (const k of [0, 2]) {
        const what = `${value} 칸 ${k}`;
        const scene = skpToScene(zipModel({ k, value }));
        expect(nonFinite(scene), what).toEqual([]);
        expect((scene.warnings ?? []).filter((w) => w.includes('좌표가 없는 정점을 건너뛰었습니다')), what).toHaveLength(1);
        // 깨진 정점을 쓰는 면은 빠지고 다른 면은 그대로(정사각형 하나 — 위치가 다른 같은 꼴)
        expect(positions(scene), what).toBeGreaterThan(0);
        expect(positions(scene), what).toBeLessThan(positions(good));
      }
  });

  it('풀면서 읽기(정의를 하나씩): 같은 정점 칸을 같은 길로 거르고 통째로 읽은 장면과 같다', async () => {
    for (const value of [1e300, NaN, -Number.MAX_VALUE]) {
      let how: SkpModelRead | undefined;
      const bytes = streamModel({ k: 0, value });
      const stream = await skpToSceneAsync(bytes.slice(), { streamMin: 1, onModelRead: (h) => (how = h) });
      const whole = skpToScene(bytes.slice());
      expect(how, String(value)).toBe('stream');
      expect(nonFinite(stream), String(value)).toEqual([]);
      expect(stream.bounds, String(value)).toEqual(whole.bounds);
      expect(stream.warnings, String(value)).toEqual(whole.warnings);
      expect(positions(stream), String(value)).toBe(positions(whole));
      expect(positions(stream), String(value)).toBeGreaterThan(0);
    }
  });

  it('2020 이하(퍼즈 재현 — 10.0 칸): 유한하지만 나올 수 없는 정점 위치를 NaN과 같이 깨진 값으로 알린다', () => {
    const plain = skpToScene(mfcV15());
    expect(nonFinite(plain)).toEqual([]);
    expect(plain.meta?.damaged).toBeFalsy();
    for (const [n, value] of [
      [0, -1e300],
      [0, 3.5e38],
      [0, -Number.MAX_VALUE],
      [0, 1e155],
      [0, NaN],
    ] as const) {
      const scene = skpToScene(setNth(mfcV15(), 10, n, value));
      expect(nonFinite(scene), String(value)).toEqual([]);
      expect(scene.meta?.damaged, String(value)).toBe(true);
    }
  });

  it('pointOk: 정직한 좌표(먼 곳·상한까지)는 받고, 유한하지 않거나 상한(395차부터 코어 좌표 한도 ÷ 25.4 ≈ 3.94e13 — 전 2^64)을 넘는 칸만 거른다', () => {
    for (const ok of [
      [0, 0, 0],
      [1e9, -4e8, 3],
      [3.9e13, -3.9e13, 1e-300],
    ])
      expect(pointOk(ok[0]!, ok[1]!, ok[2]!), JSON.stringify(ok)).toBe(true);
    for (const bad of [
      [NaN, 0, 0],
      [0, Infinity, 0],
      [0, 0, -Infinity],
      [2 ** 65, 0, 0],
      [2 ** 64, 0, 0],
      [0, -1e16, 0],
      [0, -1e300, 0],
      [0, 0, 3.5e38],
    ])
      expect(pointOk(bad[0]!, bad[1]!, bad[2]!), String(bad)).toBe(false);
  });
});
