/**
 * 415차(작업자가 고름 — 413·414차 남은 일 (나)): 선형 치수(0x5bcc)의 x축 칸(LINEAR_XAXIS)·법선 칸(LINEAR_NORMAL)이 **있는데**
 * 방향으로 읽히지 않는 꼴(24바이트가 아님·유한하지 않음·0 길이).
 * - 정렬 1(x축)·2(법선×x축)는 그 칸으로 잰 축을 구한다. 칸이 깨지면 축을 못 구해 장면이 두 점 방향으로 말없이 쟀다 —
 *   두 점 (1,2,3)→(11,5,3)의 x축 치수가 10이 아니라 √109 ≈ 10.44로 바뀐 값을 보였다(틀린 값).
 *   이제 413차 정렬 칸과 같은 꼴로 두 점을 그릴 수 없는 값으로 두어 장면이 사전에 이미 있는 「깨진 치수를 건너뛰었습니다」로 빼고 알린다.
 * - 법선 칸만 깨지고 정렬이 법선을 쓰지 않으면(0·없음·1) 잰 값은 맞고 띄움만 사라진다(치수선이 잰 점 위로) — 414차 보조 칸 꼴로
 *   빼지 않고 띄움 없이 그리되 새 원문 「법선을 읽지 못한 선형 치수를 띄우지 않고 그립니다」로 알린다(띄움 거리가 0 아닌 유한 값일 때만).
 * 그대로인 것: 칸이 아예 없으면 지금처럼(칸 없는 꼴은 결정 거리), 정렬 0·없음은 x축 칸을 쓰지 않으므로 x축이 깨져도 그대로,
 * 모르는 정렬 값(3 이상)도 지금처럼 축 없음.
 */
import { describe, expect, it } from 'vitest';
import type { SkpDimension, SkpEntities, SkpModel } from '../../src/model';
import { buildSceneParts } from '../../src/scene';
import { edgesFrom, facesFrom } from '../../src/entities';
import { TlvReader } from '../../src/tlv';
import { TAG } from '../../src/vfftags';
import { readLinearDim, type AnnotEnv } from '../../src/vffannot';

const DIM = '깨진 치수를 건너뛰었습니다';
const OFFSET = '법선을 읽지 못한 선형 치수를 띄우지 않고 그립니다';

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

/** 점 자리 칸(holder) 안에 붙은 점 0x5208 하나와 그 저장 위치 */
const point = (holder: number, ...v: number[]): Uint8Array => tlv(holder, tlv(TAG.DIM_POINT, tlv(TAG.DIM_POINT_POS, f64(...v))));

interface Fields {
  /** 법선 칸 내용(null이면 칸 없음, 빠지면 [0,0,1]) */
  normal?: Uint8Array | null;
  /** x축 칸 내용(null이면 칸 없음, 빠지면 [1,0,0]) */
  xaxis?: Uint8Array | null;
  align?: number;
  offset?: number;
}

/** 선형 치수 한 벌: 두 점 (1,2,3)→(11,5,3)과 칸들. 경고를 모은다 */
function readLinear(f: Fields = {}): { d: SkpDimension; warns: string[] } {
  const parts: Uint8Array[] = [];
  if (f.normal !== null) parts.push(tlv(TAG.LINEAR_NORMAL, f.normal ?? f64(0, 0, 1)));
  if (f.xaxis !== null) parts.push(tlv(TAG.LINEAR_XAXIS, f.xaxis ?? f64(1, 0, 0)));
  if (f.align !== undefined) parts.push(tlv(TAG.LINEAR_ALIGNMENT, i32(f.align)));
  if (f.offset !== undefined) parts.push(tlv(TAG.LINEAR_OFFSET, f64(f.offset)));
  parts.push(point(TAG.LINEAR_START, 1, 2, 3), point(TAG.LINEAR_END, 11, 5, 3));
  const body = cat(parts);
  const warns: string[] = [];
  const env: AnnotEnv = {
    r: new TlvReader(body),
    warn: (m) => warns.push(m),
    fonts: new Map(),
    local: { vertex: () => undefined, edgeMiddle: () => undefined, instance: () => undefined },
    localArc: () => undefined,
    defer: () => {},
    deferArc: () => {},
  };
  return { d: readLinearDim(env, { tag: 0x5bcc, start: 0, end: body.length }), warns };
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
/** 장면이 담은 치수 수(annotationItems.dimensions는 같은 태그의 치수 선을 한 묶음으로 세어 치수 수가 아니다) */
const dimCount = (p: ReturnType<typeof buildSceneParts>): number => p.dimensions?.length ?? 0;
const value = (d: SkpDimension): number => scene([d]).dimensions![0]!.value;
const finite = (v: readonly number[] | undefined): boolean => !!v && v.every(Number.isFinite);
const close = (v: readonly number[] | undefined, w: number[]): void => {
  expect(v).toBeDefined();
  v!.forEach((x, i) => expect(x).toBeCloseTo(w[i]!, 9));
};

/** 방향으로 읽히지 않는 칸 내용 */
const BAD: [string, Uint8Array][] = [
  ['0바이트', new Uint8Array()],
  ['16바이트', f64(1, 0)],
  ['32바이트', f64(1, 0, 0, 0)],
  ['NaN', f64(NaN, 0, 0)],
  ['+무한', f64(Infinity, 0, 0)],
  ['0 길이', f64(0, 0, 0)],
];

describe('415차 선형 치수 x축·법선 칸이 있는데 방향으로 읽히지 않을 때 — 잰 축이 깨지면 빼고 알림', () => {
  it('멀쩡한 정렬 1은 x축으로, 정렬 2는 법선×x축으로 잰다 — 두 점 방향 값과 다르다(10 : 3 : √109), 깨진 경고 0', () => {
    const x = readLinear({ align: 1 });
    const nx = readLinear({ align: 2 });
    const two = readLinear({ align: 0 });
    close(x.d.measureAxis, [1, 0, 0]);
    close(nx.d.measureAxis, [0, 1, 0]);
    expect(value(x.d) / value(two.d)).toBeCloseTo(10 / Math.hypot(10, 3), 9);
    expect(value(nx.d) / value(two.d)).toBeCloseTo(3 / Math.hypot(10, 3), 9);
    const p = scene([x.d, nx.d, two.d]);
    expect(dimCount(p)).toBe(3);
    expect(count(p.warnings, DIM)).toBe(0);
    expect([...x.warns, ...nx.warns, ...two.warns]).toEqual([]);
  });

  for (const align of [1, 2]) {
    for (const [name, body] of BAD) {
      it(`정렬 ${align}·x축 칸 ${name}: 두 점 방향으로 말없이 재지 않고 그릴 수 없는 값 → 장면이 빼고 「깨진 치수」 한 번(멀쩡한 치수는 그대로)`, () => {
        const { d, warns } = readLinear({ align, xaxis: body });
        expect(finite(d.start) && finite(d.end)).toBe(false);
        expect(warns).toEqual([]);
        const p = scene([readLinear({ align }).d, d, d]);
        expect(dimCount(p)).toBe(1);
        expect(count(p.warnings, DIM)).toBe(1);
      });
    }
  }

  for (const [name, body] of BAD) {
    it(`정렬 2·법선 칸 ${name}: 잰 축(법선×x축)을 못 구함 → 빼고 「깨진 치수」 한 번, 띄움 알림 0`, () => {
      const { d, warns } = readLinear({ align: 2, normal: body, offset: 5 });
      expect(finite(d.start) && finite(d.end)).toBe(false);
      expect(count(warns, OFFSET)).toBe(0);
      expect(count(scene([d]).warnings, DIM)).toBe(1);
    });
  }

  it('그대로: x축 칸이 깨져도 정렬 0·정렬 칸 없음은 x축을 쓰지 않아 두 점 방향으로 그린다(경고 0)', () => {
    for (const f of [{ align: 0 }, {}]) {
      const { d, warns } = readLinear({ ...f, xaxis: f64(1, 0) });
      close(d.measureAxis, [10 / Math.hypot(10, 3), 3 / Math.hypot(10, 3), 0]);
      expect(warns).toEqual([]);
      const p = scene([d]);
      expect(dimCount(p)).toBe(1);
      expect(count(p.warnings, DIM)).toBe(0);
    }
  });

  it('그대로: x축 칸이 아예 없으면 지금처럼 정렬 1도 축 없음(칸 없는 꼴은 결정 거리) — 점은 그대로', () => {
    const { d, warns } = readLinear({ align: 1, xaxis: null });
    expect(d.measureAxis).toBeUndefined();
    expect(d.start).toEqual([1, 2, 3]);
    expect(warns).toEqual([]);
  });

  it('그대로: 4바이트인 모르는 정렬 값(7)은 x축이 깨져도 지금처럼 축 없음 — 점은 그대로', () => {
    const { d } = readLinear({ align: 7, xaxis: f64(1, 0) });
    expect(d.measureAxis).toBeUndefined();
    expect(d.start).toEqual([1, 2, 3]);
  });
});

describe('415차 법선 칸만 깨지고 정렬이 법선을 쓰지 않을 때 — 빼지 않고 띄움 없이 그리되 알림', () => {
  it('멀쩡한 법선·띄움 5는 띄워 그린다 — 알림 0', () => {
    const { d, warns } = readLinear({ align: 1, offset: 5 });
    close(d.offset, [0, 5, 0]);
    expect(warns).toEqual([]);
  });

  for (const f of [{ align: 0 }, { align: 1 }, {}] as Fields[]) {
    for (const [name, body] of BAD) {
      it(`정렬 ${f.align ?? '칸 없음'}·법선 칸 ${name}·띄움 5: 잰 축은 그대로, 띄움 없이 그리고 알림 한 번 — 「깨진 치수」 0`, () => {
        const { d, warns } = readLinear({ ...f, normal: body, offset: 5 });
        expect(d.offset).toBeUndefined();
        expect(finite(d.start) && finite(d.end)).toBe(true);
        if (f.align === 1) close(d.measureAxis, [1, 0, 0]);
        expect(count(warns, OFFSET)).toBe(1);
        const p = scene([d]);
        expect(dimCount(p)).toBe(1);
        expect(count(p.warnings, DIM)).toBe(0);
      });
    }
  }

  it('그대로: 띄움 거리가 없거나 0이면 법선이 깨져도 그림이 같아 알림 0, 법선 칸이 아예 없어도 알림 0', () => {
    expect(readLinear({ align: 1, normal: f64(1, 0) }).warns).toEqual([]);
    expect(readLinear({ align: 1, normal: f64(1, 0), offset: 0 }).warns).toEqual([]);
    expect(readLinear({ align: 1, normal: null, offset: 5 }).warns).toEqual([]);
  });
});
