/**
 * 360차: 내장 풀기(src/modelstream.ts inflateNative)는 DEFLATE로 나올 수 없는 원래 크기(압축 바이트 × 1032 + 1024보다 큼 — 깨진 크기 칸)에
 * 버퍼를 잡지 않고 null을 낸다(README 남은 일의 255차 (2)). 전에는 그 크기를 먼저 잡아(ZIP 크기 칸이면 4 GiB까지) 잡지 못하는 기기에서는
 * 할당 실패가 메모리 부족(src/oom.ts isOutOfMemory)으로 알려졌다 — 깨진 파일인데 「메모리가 모자라」. null이면 부른 쪽(src/index.ts — 조각으로
 * 읽을 수 없는 꼴)은 JS 풀기(src/inflate.ts — 같은 상한으로 늘려 가며 풂)로 읽는다.
 */
import { describe, expect, it, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { deflateRawSync } from 'node:zlib';
import { inflateNative } from '../src/modelstream';
import { readSkpHeader, skpToScene, skpToSceneAsync, type SkpModelRead } from '../src/index';
import { findSkpZipItems } from '../src/zip';
import { sceneDigest } from '../scripts/sweep/probe';
import { edge, entities, face, modelDat, skpFile, vertex } from './build';

const ROOT = join(__dirname, '..');
/** 압축 바이트 n개가 풀려 나올 수 있는 가장 큰 크기(DEFLATE 약 1032배 + 머리 몫) */
const cap = (n: number): number => n * 1032 + 1024;

/** 내장 풀기를 만든 수를 센다(그 사이만 전역을 바꾸고 같은 시험 안에서 되돌린다) */
async function counted<T>(run: () => Promise<T>): Promise<{ out: T; made: number }> {
  const Base = globalThis.DecompressionStream;
  let made = 0;
  vi.stubGlobal(
    'DecompressionStream',
    class extends Base {
      constructor(format: ConstructorParameters<typeof DecompressionStream>[0]) {
        super(format);
        made++;
      }
    },
  );
  try {
    const out = await run();
    return { out, made };
  } finally {
    vi.unstubAllGlobals();
  }
}

/** 면 하나(정사각형) model.dat */
function squareDat(): Uint8Array {
  const vertices = [vertex(1, 0, 0, 0), vertex(2, 100, 0, 0), vertex(3, 100, 100, 0), vertex(4, 0, 100, 0)];
  const edges = [edge(11, 1, 2), edge(12, 2, 3), edge(13, 3, 4), edge(14, 4, 1)];
  const faces = [face(21, [0, 0, 1, 0], [[11, 12, 13, 14].map((x) => [x, false] as [number, boolean])])];
  return modelDat({ root: entities(undefined, { vertices, edges, faces }) });
}

/** model.dat의 원래 크기 칸(지역 머리 +22·중앙 목록 +24)을 size로 바꾼 사본 */
function withModelSize(bytes: Uint8Array, size: number): Uint8Array {
  const out = bytes.slice();
  const dv = new DataView(out.buffer);
  const item = findSkpZipItems(out, readSkpHeader(out)!.bodyOffset).items!.find((d) => d.name === 'model.dat')!;
  expect(dv.getUint32(item.localOffset, true)).toBe(0x04034b50);
  dv.setUint32(item.localOffset + 22, size, true);
  const name = new TextEncoder().encode('model.dat');
  let central = 0;
  for (let p = 0; p + 46 + name.length <= out.length; p++) {
    if (dv.getUint32(p, true) !== 0x02014b50 || dv.getUint16(p + 28, true) !== name.length) continue;
    if (!name.every((c, i) => out[p + 46 + i] === c)) continue;
    dv.setUint32(p + 24, size, true);
    central++;
  }
  expect(central).toBe(1);
  return out;
}

describe('360차 내장 풀기: 나올 수 없는 원래 크기에는 버퍼를 잡지 않는다', () => {
  it('상한(압축 바이트 × 1032 + 1024)을 넘는 크기는 풀기를 시작하지 않고 null, 상한 안은 예전처럼 풀어 본다', async () => {
    const raw = new Uint8Array(50_000).map((_, i) => (i * 7) & 0xff);
    const packed = new Uint8Array(deflateRawSync(raw));
    expect(cap(packed.length)).toBeGreaterThan(raw.length);
    expect(await counted(() => inflateNative(packed, raw.length))).toEqual({ out: raw, made: 1 });
    // 상한까지는 풀어 본다(정확히 같지 않아 null)
    expect(await counted(() => inflateNative(packed, cap(packed.length)))).toEqual({ out: null, made: 1 });
    // 상한을 넘으면 풀지도 버퍼를 잡지도 않는다
    expect(await counted(() => inflateNative(packed, cap(packed.length) + 1))).toEqual({ out: null, made: 0 });
  });

  it('아주 큰 깨진 값·ZIP 크기 칸 끝(4 GiB 가까이)도 던지지 않고 null — 전에는 버퍼를 먼저 잡아 할당 실패(메모리 부족으로 셈)를 던졌다', async () => {
    const packed = new Uint8Array(deflateRawSync(new Uint8Array(1000)));
    // 차례: 2^53(길이 검사로 곧바로 던지던 값)을 먼저 — 고치기 전에는 여기서 멈춰 4 GiB를 잡지 않는다
    for (const size of [2 ** 53, 0xffffffff]) expect(await counted(() => inflateNative(packed, size))).toEqual({ out: null, made: 0 });
  });

  it('조각으로 읽을 수 없는 model.dat(뿌리 꼬리표가 다름)에 크기 칸까지 깨진 파일: 풀면서 읽기 길도 통째 읽기와 같은 장면·경고, 메모리 글 없음', async () => {
    const dat = squareDat();
    dat[0] = 0x63;
    const plain = skpFile(dat);
    const item = findSkpZipItems(plain, readSkpHeader(plain)!.bodyOffset).items!.find((d) => d.name === 'model.dat')!;
    expect(item.method).toBe(8);
    const bytes = withModelSize(plain, cap(item.compressedSize) + 1);
    const a = skpToScene(bytes.slice());
    let how: SkpModelRead | undefined;
    const b = await skpToSceneAsync(bytes.slice(), { streamMin: 1, onModelRead: (h) => (how = h) });
    expect(how).toBe('shape');
    expect(sceneDigest(b)).toBe(sceneDigest(a));
    expect(b.warnings ?? []).toEqual(a.warnings ?? []);
    expect((b.warnings ?? []).filter((w) => /메모리/.test(w))).toEqual([]);
  });

  it('두 풀기 길(내장·JS)의 상한이 같은 규칙이다(소스 글)', () => {
    const rule = /\* 1032 \+ 1024/;
    expect(rule.test(readFileSync(join(ROOT, 'src/modelstream.ts'), 'utf8'))).toBe(true);
    expect(rule.test(readFileSync(join(ROOT, 'src/inflate.ts'), 'utf8'))).toBe(true);
  });
});
