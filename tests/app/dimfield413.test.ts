/**
 * 413차(작업자가 고름 — 412차 남은 일 (3)·413차 지시문 (가)): 치수 칸이 **있는데** 깨진 꼴.
 * - 선형 치수(0x5bcc) 정렬 칸(LINEAR_ALIGNMENT)이 4바이트가 아니면 r.i32Exact가 undefined라 「정렬 없음」(두 점 방향)으로 읽혀,
 *   x축·법선×x축 정렬 치수의 잰 축과 값이 경고 없이 바뀌었다.
 * - 반지름·지름 치수(0x5dc0) 각도 칸(RADIAL_ANGLE)이 8바이트가 아니거나 유한하지 않으면 각 0으로, 끌어낸 선 배율 칸(RADIAL_LEADER)이
 *   그러면 1배로 읽혀 화살이 닿는 호 자리·글 자리가 경고 없이 바뀌었다.
 * 이제 412차 치수 점과 같은 꼴로 그릴 수 없는 값(NaN)을 넘겨 장면 쌓기가 사전에 이미 있는 원문 「깨진 치수를 건너뛰었습니다」로 빼고 알린다(새 원문 0).
 * 그대로인 것: 칸이 아예 없으면 지금처럼 정렬 0(두 점 방향)·각 0·배율 1. 4바이트인 모르는 정렬 값(3 이상)도 지금처럼 축 없음.
 * 414차(리드 첫 후보 — 413차 위험): 끌어낸 선 배율 칸**만** 깨졌으면 잰 호·호 위 점은 맞으므로 치수를 빼지 않고 413차 전처럼 배율 1로 그리되,
 * 새 원문 「끌어낸 선 배율을 읽지 못한 반지름·지름 치수를 배율 1로 그립니다」로 알린다(호를 채운 뒤에만 — 각도도 깨져 빠지는 치수에는 0).
 */
import { describe, expect, it } from 'vitest';
import type { SkpCurve, SkpDimension, SkpEntities, SkpModel } from '../../src/model';
import { buildSceneParts } from '../../src/scene';
import { edgesFrom, facesFrom } from '../../src/entities';
import { TlvReader } from '../../src/tlv';
import { TAG } from '../../src/vfftags';
import { readLinearDim, readRadialDim, type AnnotEnv } from '../../src/vffannot';

const DIM = '깨진 치수를 건너뛰었습니다';

/** [u16 꼬리표][u32 길이][내용] */
function tlv(tag: number, body: Uint8Array = new Uint8Array()): Uint8Array {
  const out = new Uint8Array(6 + body.length);
  const dv = new DataView(out.buffer);
  dv.setUint16(0, tag, true);
  dv.setUint32(2, body.length, true);
  out.set(body, 6);
  return out;
}

function f64(...v: number[]): Uint8Array {
  const out = new Uint8Array(8 * v.length);
  const dv = new DataView(out.buffer);
  v.forEach((x, i) => dv.setFloat64(8 * i, x, true));
  return out;
}

function i32(v: number): Uint8Array {
  const out = new Uint8Array(4);
  new DataView(out.buffer).setInt32(0, v, true);
  return out;
}

function cat(parts: Uint8Array[]): Uint8Array {
  let n = 0;
  for (const p of parts) n += p.length;
  const out = new Uint8Array(n);
  let at = 0;
  for (const p of parts) {
    out.set(p, at);
    at += p.length;
  }
  return out;
}

/** 반지름 치수가 찾는 호(같은 묶음 안) — 중심 원점, x축 [1,0,0], 법선 [0,0,1], 반지름 2 */
const ARC = { center: [0, 0, 0], xaxis: [1, 0, 0], normal: [0, 0, 1], radius: 2 } as unknown as SkpCurve;

function env(body: Uint8Array): AnnotEnv {
  return {
    r: new TlvReader(body),
    warn: () => {},
    fonts: new Map(),
    local: { vertex: () => undefined, edgeMiddle: () => undefined, instance: () => undefined },
    localArc: (pid) => (pid === 7 ? ARC : undefined),
    defer: () => {},
    deferArc: () => {},
  };
}

/** 점 자리 칸(holder) 안에 붙은 점 0x5208 하나와 그 저장 위치 */
const point = (holder: number, ...v: number[]): Uint8Array => tlv(holder, tlv(TAG.DIM_POINT, tlv(TAG.DIM_POINT_POS, f64(...v))));

/** 선형 치수 한 벌: 두 점 (1,2,3)→(11,5,3), x축 [1,0,0], 법선 [0,0,1], 그리고 정렬 칸(extra) */
function readLinear(...extra: Uint8Array[]): SkpDimension {
  const body = cat([
    tlv(TAG.LINEAR_NORMAL, f64(0, 0, 1)),
    tlv(TAG.LINEAR_XAXIS, f64(1, 0, 0)),
    ...extra,
    point(TAG.LINEAR_START, 1, 2, 3),
    point(TAG.LINEAR_END, 11, 5, 3),
  ]);
  return readLinearDim(env(body), { tag: 0x5bcc, start: 0, end: body.length });
}

/** 반지름 치수 한 벌: 호 모서리 7과 각도·배율 칸(extra) */
function readRadial(...extra: Uint8Array[]): SkpDimension {
  const body = cat([tlv(TAG.RADIAL_EDGE, i32(7)), ...extra]);
  const d = readRadialDim(env(body), { tag: 0x5dc0, start: 0, end: body.length });
  expect(d).toBeDefined();
  return d!;
}

function ents(o: Partial<SkpEntities> = {}): SkpEntities {
  return { points: new Float64Array(), faces: facesFrom([]), edges: edgesFrom([]), instances: [], ...o };
}

function model(root: SkpEntities): SkpModel {
  return {
    materials: new Map(),
    layers: new Map([[1, 'Layer0']]),
    defaultLayer: 1,
    definitions: new Map(),
    root,
    counts: { vertices: 0, edges: 0, faces: 0, instances: 0 },
    warnings: [],
  };
}

const scene = (dimensions: SkpDimension[]) => buildSceneParts(model(ents({ dimensions })), new Map(), 1);
const count = (w: readonly string[], s: string): number => w.filter((x) => x === s).length;
const dimCount = (p: ReturnType<typeof buildSceneParts>): number => p.annotationItems?.dimensions.length ?? 0;
const finite = (v: readonly number[] | undefined): boolean => !!v && v.every(Number.isFinite);
const close = (v: readonly number[] | undefined, w: number[]): void => {
  expect(v).toBeDefined();
  v!.forEach((x, i) => expect(x).toBeCloseTo(w[i]!, 9));
};

describe('413차 선형 치수 정렬 칸이 있는데 4바이트가 아닐 때', () => {
  it('멀쩡한 정렬 1(4바이트)은 x축으로 잰다 — 장면에 치수 하나, 깨진 경고 0', () => {
    const d = readLinear(tlv(TAG.LINEAR_ALIGNMENT, i32(1)));
    close(d.measureAxis, [1, 0, 0]);
    expect(d.start).toEqual([1, 2, 3]);
    const p = scene([d]);
    expect(dimCount(p)).toBe(1);
    expect(count(p.warnings, DIM)).toBe(0);
  });

  it('그대로: 정렬 칸이 없으면 지금처럼 두 점 방향', () => {
    const d = readLinear();
    close(d.measureAxis, [10 / Math.hypot(10, 3), 3 / Math.hypot(10, 3), 0]);
    expect(dimCount(scene([d]))).toBe(1);
  });

  it('그대로: 4바이트인 모르는 정렬 값(7)은 지금처럼 축 없음 — 점은 그대로', () => {
    const d = readLinear(tlv(TAG.LINEAR_ALIGNMENT, i32(7)));
    expect(d.measureAxis).toBeUndefined();
    expect(d.start).toEqual([1, 2, 3]);
  });

  const BAD: [string, Uint8Array][] = [
    ['0바이트', new Uint8Array()],
    ['2바이트', new Uint8Array([1, 0])],
    ['8바이트', new Uint8Array([1, 0, 0, 0, 0, 0, 0, 0])],
  ];
  for (const [name, body] of BAD) {
    it(`정렬 칸 ${name}: 두 점 방향으로 말없이 재지 않고 그릴 수 없는 값 → 장면이 빼고 「깨진 치수」 경고 한 번(멀쩡한 치수는 그대로)`, () => {
      const d = readLinear(tlv(TAG.LINEAR_ALIGNMENT, body));
      expect(finite(d.start) && finite(d.end)).toBe(false);
      const good = readLinear(tlv(TAG.LINEAR_ALIGNMENT, i32(1)));
      const p = scene([good, d, d]);
      expect(dimCount(p)).toBe(1);
      expect(count(p.warnings, DIM)).toBe(1);
    });
  }
});

describe('413차 반지름 치수 각도·끌어낸 선 배율 칸이 있는데 깨졌을 때', () => {
  it('멀쩡한 각도 π/2(8바이트)·배율 1.5 — 호 위 [0,2,0]·끌어낸 자리 [0,3,0], 깨진 경고 0', () => {
    const d = readRadial(tlv(TAG.RADIAL_ANGLE, f64(Math.PI / 2)), tlv(TAG.RADIAL_LEADER, f64(1.5)));
    close(d.arcPoint, [0, 2, 0]);
    close(d.attach, [0, 3, 0]);
    const p = scene([d]);
    expect(dimCount(p)).toBe(1);
    expect(count(p.warnings, DIM)).toBe(0);
  });

  it('그대로: 각도·배율 칸이 없으면 지금처럼 각 0·배율 1', () => {
    const d = readRadial();
    close(d.arcPoint, [2, 0, 0]);
    close(d.attach, [2, 0, 0]);
    expect(dimCount(scene([d]))).toBe(1);
  });

  // 414차: 413차에는 '배율 칸 4바이트'·'배율 -무한'도 여기서 빼기를 기대했다. 배율 칸만 깨지면 잰 호·호 위 점은 맞아 치수를 통째로
  // 빼는 것은 지나쳐(413차 전에는 배율 1로 그렸다) 아래 414차 describe로 옮겼다 — 빼지 않고 배율 1로 그리되 알린다. 각도 갈래는 그대로 뺀다
  const BAD: [string, Uint8Array[]][] = [
    ['각도 칸 0바이트', [tlv(TAG.RADIAL_ANGLE)]],
    ['각도 칸 4바이트', [tlv(TAG.RADIAL_ANGLE, i32(1))]],
    ['각도 NaN', [tlv(TAG.RADIAL_ANGLE, f64(NaN))]],
    ['각도 +무한', [tlv(TAG.RADIAL_ANGLE, f64(Infinity))]],
  ];
  for (const [name, extra] of BAD) {
    it(`${name}: 각 0으로 말없이 그리지 않고 그릴 수 없는 자리 → 장면이 빼고 「깨진 치수」 경고 한 번`, () => {
      const d = readRadial(...extra);
      expect(finite(d.arcPoint) && finite(d.attach)).toBe(false);
      const good = readRadial(tlv(TAG.RADIAL_ANGLE, f64(Math.PI / 2)));
      const p = scene([good, d, d]);
      expect(dimCount(p)).toBe(1);
      expect(count(p.warnings, DIM)).toBe(1);
    });
  }
});

const LEADER = '끌어낸 선 배율을 읽지 못한 반지름·지름 치수를 배율 1로 그립니다';

describe('414차 끌어낸 선 배율 칸만 깨졌을 때 — 빼지 않고 배율 1로 그리되 알림', () => {
  /** 반지름 치수를 읽고 경고를 모은다. arcNow가 false면 호를 뒤에 찾는다(deferArc — later()가 찾은 호로 채움) */
  function readRadialWarn(arcNow: boolean, ...extra: Uint8Array[]) {
    const body = cat([tlv(TAG.RADIAL_EDGE, i32(7)), ...extra]);
    const warns: string[] = [];
    let later: (() => boolean) | undefined;
    const e: AnnotEnv = {
      ...env(body),
      warn: (m) => warns.push(m),
      localArc: (pid) => (arcNow && pid === 7 ? ARC : undefined),
      deferArc: (_pid, _dim, make) => {
        later = () => make(ARC);
      },
    };
    const d = readRadialDim(e, { tag: 0x5dc0, start: 0, end: body.length });
    expect(d).toBeDefined();
    return { d: d!, warns, later: () => later?.() };
  }

  const BAD_LEADER: [string, Uint8Array][] = [
    ['배율 칸 4바이트', tlv(TAG.RADIAL_LEADER, i32(1))],
    ['배율 칸 0바이트', tlv(TAG.RADIAL_LEADER)],
    ['배율 NaN', tlv(TAG.RADIAL_LEADER, f64(NaN))],
    ['배율 -무한', tlv(TAG.RADIAL_LEADER, f64(-Infinity))],
  ];
  for (const [name, leader] of BAD_LEADER) {
    it(`${name}: 호 위 [0,2,0]·끌어낸 자리도 배율 1로 [0,2,0] — 장면에 그대로 그리고 「깨진 치수」 0, 배율 알림 한 번`, () => {
      const { d, warns } = readRadialWarn(true, tlv(TAG.RADIAL_ANGLE, f64(Math.PI / 2)), leader);
      close(d.arcPoint, [0, 2, 0]);
      close(d.attach, [0, 2, 0]);
      expect(count(warns, LEADER)).toBe(1);
      const p = scene([d]);
      expect(dimCount(p)).toBe(1);
      expect(count(p.warnings, DIM)).toBe(0);
    });
  }

  it('호를 뒤에 찾으면 채운 뒤에 알린다(찾기 전 0 — 호를 끝내 못 찾아 빠지는 치수에는 배율 알림 없음)', () => {
    const { d, warns, later } = readRadialWarn(false, tlv(TAG.RADIAL_LEADER, i32(1)));
    expect(warns).toEqual([]);
    expect(later()).toBe(true);
    close(d.attach, [2, 0, 0]);
    expect(count(warns, LEADER)).toBe(1);
  });

  it('각도 칸도 깨졌으면 413차대로 빼고 배율 알림은 내지 않는다', () => {
    const { d, warns } = readRadialWarn(true, tlv(TAG.RADIAL_ANGLE, i32(1)), tlv(TAG.RADIAL_LEADER, i32(1)));
    expect(finite(d.arcPoint)).toBe(false);
    expect(count(warns, LEADER)).toBe(0);
    expect(count(scene([d]).warnings, DIM)).toBe(1);
  });

  it('그대로: 멀쩡한 배율 1.5·배율 칸 없음은 알림 0', () => {
    expect(readRadialWarn(true, tlv(TAG.RADIAL_LEADER, f64(1.5))).warns).toEqual([]);
    expect(readRadialWarn(true).warns).toEqual([]);
  });
});
