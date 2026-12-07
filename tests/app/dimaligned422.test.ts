/**
 * 422차(리드가 정한 첫 후보 — 416~421차가 미룬 「정렬 글 방향 칸」): 치수 바탕(0x59d8)의 글 정렬 칸(0x59db DIM_ALIGNED — 1바이트 깃발,
 * 참이면 치수 글을 치수선 방향으로 눕힌다)이 **있는데** 1바이트가 아닌 꼴(0바이트·2바이트·4바이트).
 * - 전에는 `TlvReader.flag`가 0바이트를 거짓으로, 2바이트 넘는 칸을 첫 바이트로 읽어 모형 기본(치수 기본값 정렬 칸)을 말없이 덮었다 —
 *   모형 기본이 「치수선에 맞춤」인데 0바이트 칸 치수의 글이 가로로 섰다(글 방향만 바뀜).
 * - 글 방향은 치수 선·값을 바꾸지 않는 보조 칸이라 414·416·418차 꼴로 빼지 않고 모형 기본대로 그리되
 *   새 원문 「글 방향 칸을 읽지 못한 치수 글을 모형 기본 방향으로 그립니다」로 알린다.
 * 그대로인 것: 1바이트 칸(0 = 가로, 0 아님 = 맞춤), 칸이 아예 없으면 모형 기본(알림 0), 모형 기본이 거짓이거나 없으면 가로 글,
 * 글 방향 벡터(치수선 방향)는 이미 검사한 두 점에서 셈한다(두 점이 같으면 맞출 선이 없어 가로 — 알림 0).
 */
import { describe, expect, it } from 'vitest';
import type { SkpAnnotationDefaults, SkpDimension, SkpEntities, SkpModel } from '../../src/model';
import { buildSceneParts } from '../../src/scene';
import { edgesFrom, facesFrom } from '../../src/entities';
import { TlvReader } from '../../src/tlv';
import { TAG } from '../../src/vfftags';
import { readLinearDim, type AnnotEnv } from '../../src/vffannot';
import { prepareDimensions } from '../../src/app/annotations';

const ALIGNED = '글 방향 칸을 읽지 못한 치수 글을 모형 기본 방향으로 그립니다';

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

/** 선형 치수 한 벌: 두 점 (1,2,3)→(11,5,3), 바탕 칸 안 글 정렬 칸(null이면 칸 없음). 경고를 모은다 */
function readLinear(aligned: Uint8Array | null, end: [number, number, number] = [11, 5, 3]): { d: SkpDimension; warns: string[] } {
  const base = tlv(TAG.DIM, aligned === null ? new Uint8Array() : tlv(TAG.DIM_ALIGNED, aligned));
  const body = cat([base, point(TAG.LINEAR_START, 1, 2, 3), point(TAG.LINEAR_END, ...end)]);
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

function model(root: SkpEntities, annotationDefaults?: SkpAnnotationDefaults): SkpModel {
  const m: SkpModel = {
    materials: new Map(),
    layers: new Map([[1, 'Layer0']]),
    defaultLayer: 1,
    definitions: new Map(),
    root,
    counts: { vertices: 0, edges: 0, faces: 0, instances: 0 },
    warnings: [],
  };
  if (annotationDefaults) m.annotationDefaults = annotationDefaults;
  return m;
}

/** 장면이 그리는 치수 글 하나: 정렬 깃발과 화면 글 방향(맞춤이면 치수선 단위 방향, 가로면 없음) */
function drawn(d: SkpDimension, defaults?: SkpAnnotationDefaults): { aligned: boolean | undefined; dir: readonly number[] | undefined } {
  const p = buildSceneParts(model(ents({ dimensions: [d] }), defaults), new Map(), 1);
  expect(p.dimensions).toHaveLength(1);
  const items = prepareDimensions(p.dimensions);
  expect(items).toHaveLength(1);
  return { aligned: p.dimensions![0]!.alignedText, dir: items[0]!.dir ?? undefined };
}

const count = (w: readonly string[], s: string): number => w.filter((x) => x === s).length;
/** (1,2,3)→(11,5,3) 치수선 단위 방향 */
const L = Math.hypot(10, 3);
const LINE = [10 / L, 3 / L, 0];
const closeTo = (v: readonly number[] | undefined, w: readonly number[]): void => {
  expect(v).toBeDefined();
  v!.forEach((x, i) => expect(x).toBeCloseTo(w[i]!, 12));
};

/** 1바이트가 아닌 글 정렬 칸 */
const BAD: [string, Uint8Array][] = [
  ['0바이트', new Uint8Array()],
  ['2바이트 (0,1)', Uint8Array.of(0, 1)],
  ['2바이트 (1,0)', Uint8Array.of(1, 0)],
  ['4바이트 (0,0,0,0)', Uint8Array.of(0, 0, 0, 0)],
];

describe('422차 치수 글 정렬 칸이 1바이트가 아닐 때 — 모형 기본대로 그리되 알림(VFF)', () => {
  for (const [name, body] of BAD) {
    it(`칸 ${name}: 치수는 빼지 않고 깃발을 남기지 않으며 알림 한 번 — 모형 기본 「맞춤」이면 치수선 방향 글`, () => {
      const { d, warns } = readLinear(body);
      expect(d.alignedText).toBeUndefined();
      expect(count(warns, ALIGNED)).toBe(1);
      expect(warns).toHaveLength(1);
      const on = drawn(d, { dimAlignedText: true });
      expect(on.aligned).toBe(true);
      closeTo(on.dir, LINE);
    });

    it(`칸 ${name}: 모형 기본이 「가로」거나 없으면 가로 글(방향 없음)`, () => {
      const { d } = readLinear(body);
      expect(drawn(d, { dimAlignedText: false }).dir).toBeUndefined();
      expect(drawn(d).dir).toBeUndefined();
    });
  }

  it('그대로: 1바이트 칸은 0 = 가로·0 아님 = 맞춤으로 모형 기본을 덮는다 — 알림 0', () => {
    const cases: [number, boolean][] = [
      [0, false],
      [1, true],
      [2, true],
    ];
    for (const [byte, want] of cases) {
      const { d, warns } = readLinear(Uint8Array.of(byte));
      expect(d.alignedText).toBe(want);
      expect(warns).toEqual([]);
      for (const def of [true, false]) {
        const got = drawn(d, { dimAlignedText: def });
        expect(got.aligned).toBe(want);
        if (want) closeTo(got.dir, LINE);
        else expect(got.dir).toBeUndefined();
      }
    }
  });

  it('그대로: 칸이 아예 없으면 모형 기본을 따른다 — 알림 0', () => {
    const { d, warns } = readLinear(null);
    expect(d.alignedText).toBeUndefined();
    expect(warns).toEqual([]);
    closeTo(drawn(d, { dimAlignedText: true }).dir, LINE);
    expect(drawn(d, { dimAlignedText: false }).dir).toBeUndefined();
    expect(drawn(d).dir).toBeUndefined();
  });

  it('그대로(가드): 글 방향 벡터는 두 점에서 셈 — 두 점이 같아 맞출 선이 없으면 맞춤 칸이어도 가로 글, 알림 0', () => {
    const { d, warns } = readLinear(Uint8Array.of(1), [1, 2, 3]);
    expect(d.alignedText).toBe(true);
    expect(warns).toEqual([]);
    const p = buildSceneParts(model(ents({ dimensions: [d] }), { dimAlignedText: true }), new Map(), 1);
    for (const item of prepareDimensions(p.dimensions)) expect(item.dir ?? undefined).toBeUndefined();
  });
});
