/**
 * 425차(작업자가 고름 — 425차 지시문 (가), DWG 522·STEP 408차 꼴): 호 곡선의 반지름·x축·각이 규격 밖일 때 무엇이 그려지나.
 * - 그림이 바뀌지 않는 갈래(셈 0 — 가드로 굳힘): SKP 모서리는 정점 둘의 선분으로 따로 저장되고, 호 곡선(CArcCurve)의 중심·x축·시작각은
 *   곡선 모서리를 잇는 차례(chainCurveEdges의 시작 점)에만 쓰인다 — x축 길이 0·끝각 < 시작각이어도 같은 모서리를 모두 잇는다.
 *   곡선 정보의 반지름은 모서리 정점의 외접원으로 다시 셈한다(app/faces.ts — 파일 반지름을 쓰지 않음). 조각 수 칸은 읽고 버린다.
 * - 바뀌던 것(VFF 반지름·지름 치수 0x5dc0의 잰 호 — fillRadial): 파일의 호 반지름(ARC_DATA)이 음수면 화살이 닿는 호 자리가
 *   중심 건너편으로, NaN이면 x축 길이로(단위 x축이면 반지름 1), x축이 길이 0이면 중심 한 점으로 경고 없이 그려졌다.
 *   이제 413차 꼴로 그릴 수 없는 값(NaN)을 넘겨 장면 쌓기가 사전에 이미 있는 원문 「깨진 치수를 건너뛰었습니다」로 빼고 알린다(새 원문 0).
 * 그대로: 반지름 칸이 0·없음이면 지금처럼 x축 길이, ±무한·x축 NaN은 이미 장면이 빼고 알렸다.
 */
import { describe, expect, it } from 'vitest';
import type { SkpCurve, SkpDimension, SkpEntities, SkpModel } from '../../src/model';
import { buildSceneParts } from '../../src/scene';
import { edgesFrom, facesFrom } from '../../src/entities';
import { chainCurveEdges } from '../../src/mfcmodel';
import { TlvReader } from '../../src/tlv';
import { TAG } from '../../src/vfftags';
import { readRadialDim, type AnnotEnv } from '../../src/vffannot';

const DIM = '깨진 치수를 건너뛰었습니다';
const LEADER = '끌어낸 선 배율을 읽지 못한 반지름·지름 치수를 배율 1로 그립니다';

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

/** 중심 원점·법선 [0,0,1]인 호(반지름 칸·x축만 바꿈) */
const arcOf = (radius: number | undefined, xaxis: number[]): SkpCurve =>
  ({ center: [0, 0, 0], normal: [0, 0, 1], xaxis, ...(radius === undefined ? {} : { radius }) }) as unknown as SkpCurve;

/** 반지름 치수 한 벌(호 모서리 7 — 각 π/2, extra 칸)을 읽고 경고를 모은다 */
function readRadial(arc: SkpCurve, ...extra: Uint8Array[]) {
  const body = cat([tlv(TAG.RADIAL_EDGE, i32(7)), tlv(TAG.RADIAL_ANGLE, f64(Math.PI / 2)), ...extra]);
  const warns: string[] = [];
  const env: AnnotEnv = {
    r: new TlvReader(body),
    warn: (m) => warns.push(m),
    fonts: new Map(),
    local: { vertex: () => undefined, edgeMiddle: () => undefined, instance: () => undefined },
    localArc: (pid) => (pid === 7 ? arc : undefined),
    defer: () => {},
    deferArc: () => {},
  };
  const d = readRadialDim(env, { tag: 0x5dc0, start: 0, end: body.length });
  expect(d).toBeDefined();
  return { d: d!, warns };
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

describe('425차 VFF 반지름 치수의 잰 호 — 반지름·x축이 규격 밖일 때', () => {
  it('멀쩡한 반지름 2·x축 [1,0,0] — 호 위 [0,2,0], 장면에 치수 하나, 깨진 경고 0', () => {
    const { d, warns } = readRadial(arcOf(2, [1, 0, 0]));
    close(d.arcPoint, [0, 2, 0]);
    expect(warns).toEqual([]);
    const p = scene([d]);
    expect(dimCount(p)).toBe(1);
    expect(count(p.warnings, DIM)).toBe(0);
  });

  it('그대로: 반지름 칸이 0·없음이면 지금처럼 x축 길이(2)로 [0,2,0]', () => {
    for (const r of [0, undefined]) {
      const { d } = readRadial(arcOf(r, [2, 0, 0]));
      close(d.arcPoint, [0, 2, 0]);
      expect(dimCount(scene([d]))).toBe(1);
    }
  });

  const ALREADY: [string, SkpCurve][] = [
    ['반지름 +무한', arcOf(Infinity, [1, 0, 0])],
    ['반지름 -무한', arcOf(-Infinity, [1, 0, 0])],
    ['x축 NaN', arcOf(2, [NaN, 0, 0])],
  ];
  for (const [name, arc] of ALREADY) {
    it(`그대로(이미 뺌): ${name} — 그릴 수 없는 자리라 장면이 빼고 「깨진 치수」 한 번`, () => {
      const { d } = readRadial(arc);
      expect(finite(d.arcPoint)).toBe(false);
      const p = scene([readRadial(arcOf(2, [1, 0, 0])).d, d]);
      expect(dimCount(p)).toBe(1);
      expect(count(p.warnings, DIM)).toBe(1);
    });
  }

  // 고치기 전: 음수 → 중심 건너편 [0,-2,0], NaN → x축 길이 1로 [0,1,0], x축 길이 0 → 중심 [0,0,0] — 모두 경고 없이 장면에 그려졌다
  const BAD: [string, SkpCurve][] = [
    ['반지름 -2(중심 건너편)', arcOf(-2, [1, 0, 0])],
    ['반지름 NaN(x축 길이 1로)', arcOf(NaN, [1, 0, 0])],
    ['x축 길이 0(중심 한 점)', arcOf(2, [0, 0, 0])],
    ['반지름 0·x축 길이 0(중심 한 점)', arcOf(0, [0, 0, 0])],
  ];
  for (const [name, arc] of BAD) {
    it(`${name}: 말없이 다른 자리로 그리지 않고 그릴 수 없는 값 → 장면이 빼고 「깨진 치수」 한 번(멀쩡한 치수는 그대로)`, () => {
      const { d, warns } = readRadial(arc);
      expect(finite(d.arcPoint) && finite(d.attach)).toBe(false);
      expect(warns).toEqual([]);
      const good = readRadial(arcOf(2, [1, 0, 0])).d;
      const p = scene([good, d, d]);
      expect(dimCount(p)).toBe(1);
      expect(count(p.warnings, DIM)).toBe(1);
    });
  }

  it('반지름이 깨져 빠지는 치수에는 배율 칸이 깨져도 배율 알림을 내지 않는다(414차 각도 갈래와 같은 꼴)', () => {
    const { d, warns } = readRadial(arcOf(-2, [1, 0, 0]), tlv(TAG.RADIAL_LEADER, i32(1)));
    expect(finite(d.arcPoint)).toBe(false);
    expect(count(warns, LEADER)).toBe(0);
    expect(count(scene([d]).warnings, DIM)).toBe(1);
  });

  it('그대로: 멀쩡한 호에 배율 칸만 깨지면 414차대로 배율 1로 그리고 알림 한 번', () => {
    const { d, warns } = readRadial(arcOf(2, [1, 0, 0]), tlv(TAG.RADIAL_LEADER, i32(1)));
    close(d.attach, [0, 2, 0]);
    expect(count(warns, LEADER)).toBe(1);
  });
});

describe('425차 가드 — 호 곡선 값이 규격 밖이어도 곡선 모서리는 그대로(차례만)', () => {
  // 반지름 2 반원 위 정점 넷, 모서리 셋 0-1·1-2·2-3을 섞인 차례 [1,0,2]로 준다
  const s = Math.SQRT2;
  const pos = [2, 0, 0, s, s, 0, 0, 2, 0, -s, s, 0];
  const edges = [
    { a: 0, b: 1, flags: 0 },
    { a: 1, b: 2, flags: 0 },
    { a: 2, b: 3, flags: 0 },
  ] as Parameters<typeof chainCurveEdges>[1];
  const curve = (xaxis: [number, number, number], start: number, end: number) =>
    ({ polygon: false, arc: { center: [0, 0, 0], normal: [0, 0, 1], xaxis, start, end } }) as Parameters<typeof chainCurveEdges>[3];
  const chained = (o: number[]): boolean => o.every((e, i) => i === 0 || [edges[e]!.a, edges[e]!.b].some((v) => v === edges[o[i - 1]!]!.a || v === edges[o[i - 1]!]!.b));

  it('멀쩡한 호(시작각 0) — 시작 점 [2,0,0]에서 0·1·2', () => {
    expect(chainCurveEdges([1, 0, 2], edges, pos, curve([2, 0, 0], 0, Math.PI))).toEqual([0, 1, 2]);
  });

  const ODD: [string, [number, number, number], number, number][] = [
    ['x축 길이 0(반지름 0)', [0, 0, 0], 0, Math.PI],
    ['끝각 < 시작각', [2, 0, 0], 3, 1],
    ['음수 각', [2, 0, 0], -Math.PI, -2 * Math.PI],
  ];
  for (const [name, xaxis, a, b] of ODD) {
    it(`${name}: 모서리 셋을 빠짐없이 한 줄로 잇는다(차례만 다를 수 있음 — 그림 같음)`, () => {
      const o = chainCurveEdges([1, 0, 2], edges, pos, curve(xaxis, a, b));
      expect([...o].sort()).toEqual([0, 1, 2]);
      expect(chained(o)).toBe(true);
    });
  }
});
