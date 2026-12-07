/**
 * 410차(작업자가 고름 — 409차 꼴: 바이트 길이 거르개로 고른 칸을 말없이 버리는 자리): 2021 이상 형식 보조점(0x426c)의 자리 칸(0x426d)이
 * 없거나 꼭 24바이트가 아니면 readGuidePoint(vffannot.ts)가 r.vec3의 undefined를 `?? [0, 0, 0]`으로 바꿔, 보조점을 경고 없이 원점에 그렸다.
 * 이제 단면 평면 394차와 같은 꼴로 그릴 수 없는 값(NaN 셋)을 넘겨 장면 쌓기(406차)가 사전에 이미 있는 원문
 * 「깨진 보조점을 건너뛰었습니다」로 빼고 알린다(멀쩡한 보조점·「선으로 보이기」 기준점은 그대로).
 */
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import type { SkpEntities, SkpGuide, SkpModel } from '../../src/model';
import { buildSceneParts } from '../../src/scene';
import { edgesFrom, facesFrom } from '../../src/entities';
import { TlvReader } from '../../src/tlv';
import { TAG } from '../../src/vfftags';
import { readGuidePoint, type AnnotEnv } from '../../src/vffannot';

const POINT = '깨진 보조점을 건너뛰었습니다';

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

/** 보조점 한 벌(자식 칸들)을 함수 단위로 읽는다 — readGuidePoint는 env.r만 쓴다 */
function read(...kids: Uint8Array[]): SkpGuide {
  const body = cat(kids);
  const r = new TlvReader(body);
  return readGuidePoint({ r } as unknown as AnnotEnv, { tag: TAG.GUIDE_POINT, start: 0, end: body.length });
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

const scene = (guides: SkpGuide[]) => buildSceneParts(model(ents({ guides })), new Map(), 1);
const count = (w: readonly string[], s: string): number => w.filter((x) => x === s).length;
const guideCount = (p: ReturnType<typeof buildSceneParts>): number => p.annotationItems?.guides.length ?? 0;

const GOOD = (): SkpGuide => read(tlv(TAG.GUIDE_POINT_POS, f64(3, 4, 5)));

describe('410차 자리 칸이 없거나 24바이트가 아닌 보조점', () => {
  it('멀쩡한 자리(24바이트)는 그 값 그대로 — 장면에 보조점 하나, 깨진 경고 0', () => {
    const g = GOOD();
    expect(g.kind).toBe('point');
    expect(g.point).toEqual([3, 4, 5]);
    const p = scene([g]);
    expect(guideCount(p)).toBe(1);
    expect(count(p.warnings, POINT)).toBe(0);
  });

  it('「선으로 보이기」 기준점이 있으면 start = 기준점(바뀌지 않음)', () => {
    const g = read(tlv(TAG.GUIDE_POINT_POS, f64(1, 2, 3)), tlv(TAG.GUIDE_POINT_AS_LINE, Uint8Array.of(1)), tlv(TAG.GUIDE_POINT_ANCHOR, f64(7, 8, 9)));
    expect(g.point).toEqual([1, 2, 3]);
    expect(g.start).toEqual([7, 8, 9]);
  });

  const BAD: [string, Uint8Array[]][] = [
    ['자리 칸 없음', []],
    ['자리 칸 0바이트', [tlv(TAG.GUIDE_POINT_POS)]],
    ['자리 칸 16바이트', [tlv(TAG.GUIDE_POINT_POS, f64(1, 2))]],
    ['자리 칸 32바이트', [tlv(TAG.GUIDE_POINT_POS, f64(1, 2, 3, 4))]],
    ['자리 칸 없음 + 「선으로 보이기」 기준점', [tlv(TAG.GUIDE_POINT_AS_LINE, Uint8Array.of(1)), tlv(TAG.GUIDE_POINT_ANCHOR, f64(7, 8, 9))]],
  ];

  for (const [name, kids] of BAD) {
    it(`${name}: 원점 [0, 0, 0]이 아니라 그릴 수 없는 자리 → 장면이 빼고 「깨진 보조점」 경고 한 번(멀쩡한 보조점은 그대로)`, () => {
      const g = read(...kids);
      expect(g.point).not.toEqual([0, 0, 0]);
      expect(g.point.every(Number.isFinite)).toBe(false);
      const p = scene([GOOD(), g, g]);
      expect(guideCount(p)).toBe(1);
      expect(count(p.warnings, POINT)).toBe(1);
    });
  }

  it('정적 가드: 꼭 맞는 길이 도우미(vec3·f64n·f64Exact·i32Exact)의 undefined를 같은 줄에서 수 기본값으로 바꾸는 줄 0(src 전체)', () => {
    const SRC = fileURLToPath(new URL('../../src', import.meta.url));
    const files: string[] = [];
    const walk = (dir: string): void => {
      for (const e of readdirSync(dir, { withFileTypes: true })) {
        const p = join(dir, e.name);
        if (e.isDirectory()) walk(p);
        else if (p.endsWith('.ts')) files.push(p);
      }
    };
    walk(SRC);
    expect(files.length).toBeGreaterThan(50);
    // 뺌: 문자 끌어선 꼴 칸(TEXT_LEADER_TYPE)은 그림 자리가 아니라 꼴 번호 — 칸이 없거나 4바이트가 아니면 0(끌어선 없음)이 읽기 기본값(410차 판단)
    const ALLOW = ['TAG.TEXT_LEADER_TYPE'];
    const hits: string[] = [];
    for (const f of files) {
      readFileSync(f, 'utf8')
        .split('\n')
        .forEach((l, i) => {
          if (ALLOW.some((a) => l.includes(a))) return;
          if (/\.(vec3|f64n|f64Exact|i32Exact)\([^\n]*\)\s*\?\?\s*(\[\s*)?-?\d/.test(l)) hits.push(`${f.slice(SRC.length + 1)}:${i + 1}`);
        });
    }
    expect(hits).toEqual([]);
  });
});
