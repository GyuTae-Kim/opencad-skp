/**
 * 380차: 꾸러미 목록의 model.dat 원래 크기 칸이 DEFLATE로 나올 수 없게 크면(깨진 크기 칸 — 압축 바이트 × 1032 + 1024 초과) 풀면서 읽기
 * (src/modelstream.ts streamModelDat)는 풀기를 시작하지 않고 곧바로 「조각으로 읽을 수 없는 꼴」('shape')을 낸다 — 부른 쪽(src/index.ts)은
 * 통째로 한 번 푼다(360차 inflateNative가 같은 상한에서 버퍼 없이 null → JS 풀기). 전에는 뿌리가 멀쩡하면 압축 바이트를 끝까지 풀고 모형 절을
 * 다 읽은 뒤(진행 막대는 풀린 바이트 ÷ 깨진 크기라 0 근처에 멈춤) 길이가 다르다며 버리고 통째 읽기가 처음부터 다시 풀었다 — 깨진 큰 파일을
 * 열 때 시간 두 배(README 남은 일 363차 (2)). 상한은 360차 inflateNative·363차 zipSizeHint와 같은 규칙.
 */
import { describe, expect, it, vi } from 'vitest';
import { deflateRawSync } from 'node:zlib';
import { pumpInflate, streamModelDat, type InflatePump, type RangeReader } from '../../src/modelstream';
import { readSkpHeader, skpToScene, skpToSceneAsync, type SkpModelRead } from '../../src/index';
import { findSkpZipItems } from '../../src/zip';
import { sceneDigest } from '../../scripts/sweep/probe';
import { edge, entities, face, modelDat, skpFile, vertex } from '../build';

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

/** 면 하나(정사각형) model.dat — 뿌리가 멀쩡하다 */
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

/** 풀기를 맡는 곳을 감싸 부른 수·풀린 바이트를 센다 */
function countingPump(): { pump: InflatePump; calls: () => number; bytes: () => number } {
  let calls = 0;
  let bytes = 0;
  const pump: InflatePump = (data, onChunk) => {
    calls++;
    return pumpInflate(data, (chunk) => {
      bytes += chunk.length;
      return onChunk(chunk);
    });
  };
  return { pump, calls: () => calls, bytes: () => bytes };
}

describe('380차 풀면서 읽기: 나올 수 없는 원래 크기면 끝까지 풀고 버리지 않는다', () => {
  it('상한을 넘는 크기: 풀기를 시작하지 않고 shape·진행 알림 0(한 버퍼·덩이 읽기 둘 다) — 정직한 크기는 모형, 상한 안의 틀린 크기는 예전처럼 풀어 보고 inflate', async () => {
    const dat = squareDat();
    const packed = new Uint8Array(deflateRawSync(dat));
    expect(cap(packed.length)).toBeGreaterThan(dat.length);
    const ok = countingPump();
    const model = await streamModelDat(packed, dat.length, {}, undefined, ok.pump);
    expect({ kind: typeof model, calls: ok.calls(), bytes: ok.bytes() }).toEqual({ kind: 'object', calls: 1, bytes: dat.length });

    const reader: RangeReader = { length: packed.length, read: async (a, b) => packed.slice(a, b) };
    for (const input of [packed, reader]) {
      const over = countingPump();
      const seen: number[] = [];
      const res = await streamModelDat(input, cap(packed.length) + 1, {}, (f) => seen.push(f), over.pump);
      expect({ res, calls: over.calls(), bytes: over.bytes(), progress: seen.length }).toEqual({ res: 'shape', calls: 0, bytes: 0, progress: 0 });
    }

    // 상한까지는 나올 수 있는 크기라 풀어 본다(길이가 달라 inflate — 예전 그대로)
    const at = countingPump();
    expect(await streamModelDat(packed, cap(packed.length), {}, undefined, at.pump)).toBe('inflate');
    expect({ calls: at.calls(), bytes: at.bytes() }).toEqual({ calls: 1, bytes: dat.length });
  });

  it('뿌리가 멀쩡하고 크기 칸만 상한을 넘는 꾸러미: 풀면서 읽기를 건너뛰어 한 번만 풀고, 통째 읽기와 같은 장면·경고(메모리 글 0) — 정직한 꾸러미는 예전처럼 풀면서 읽음', async () => {
    const plain = skpFile(squareDat());
    const item = findSkpZipItems(plain, readSkpHeader(plain)!.bodyOffset).items!.find((d) => d.name === 'model.dat')!;
    expect(item.method).toBe(8);
    const bytes = withModelSize(plain, cap(item.compressedSize) + 1);
    const a = skpToScene(bytes.slice());
    let how: SkpModelRead | undefined;
    const { out: b, made } = await counted(() => skpToSceneAsync(bytes.slice(), { streamMin: 1, onModelRead: (h) => (how = h) }));
    expect({ how, made }).toEqual({ how: 'shape', made: 0 });
    expect(sceneDigest(b)).toBe(sceneDigest(a));
    expect(b.warnings ?? []).toEqual(a.warnings ?? []);
    expect((b.warnings ?? []).filter((w) => /메모리/.test(w))).toEqual([]);

    let honest: SkpModelRead | undefined;
    const c = await skpToSceneAsync(plain.slice(), { streamMin: 1, onModelRead: (h) => (honest = h) });
    expect(['stream', 'held']).toContain(honest);
    expect(sceneDigest(c)).toBe(sceneDigest(skpToScene(plain.slice())));
  });
});
