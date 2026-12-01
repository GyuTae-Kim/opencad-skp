/**
 * 처음 열 때 무늬 손질 줄이기(33차 — src/colorize.ts 기억 칸, src/worker/textures.ts 미리 풀기·견본 모아 기다리기):
 * - 색 바꾸기는 같은 색 화소의 결과를 기억해 다시 쓰되, 결과는 화소마다 따로 계산한 것과 바이트까지 같다(바이트 배열·일반 배열·어긋난 자리).
 * - 무늬 손질은 다음 무늬를 미리 풀고(다른 스레드), 견본 PNG는 굳히기가 끝난 차례와 상관없이 무늬 차례로 넣으며, 풀기·견본이 실패해도 예전과 같다.
 * - 48차: 작은 무늬는 푼 화소 합 한도(DECODE_PIXELS장) 안에서 DECODE_AHEAD개까지 앞서 풀고, 큰 무늬는 예전처럼 다음 하나만 앞서 푼다.
 * Node에는 그림 풀기가 없어 가짜 createImageBitmap·OffscreenCanvas로 차례와 결과를 본다.
 */
import { readFileSync } from 'node:fs';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { Scene3d } from 'opencad-viewer3d/types';
import type { SkpTextureInfo } from '../src/index';
import type { DeferredTexture } from '../src/app/protocol';
import { colorizeRgba, type ColorizeSpec } from '../src/colorize';
import { DECODE_AHEAD, decodedPixels, deferAllowed, markDeferredTrim, prepareSceneTextures, recolorTextures } from '../src/worker/textures';

const SPECS: ColorizeSpec[] = [
  { type: 'shift', color: [64, 64, 66], average: [139, 140, 143] },
  { type: 'shift', color: [242, 241, 234], average: [229, 221, 205] },
  { type: 'tint', color: [30, 120, 200], average: [100, 100, 100] },
  { type: 'shift', color: [255, 255, 255], average: [0, 0, 0] },
  { type: 'shift', color: [10, 250, 3], average: [250, 3, 10] },
];

/** 고른 난수(되풀이할 수 있게) */
function rng(seed: number): () => number {
  let s = seed >>> 0;
  return () => (s = (Math.imul(s, 1103515245) + 12345) >>> 0) >>> 8;
}

/** 화소 n개: 색이 되풀이되고(앞 화소 그대로·적은 색 무리) 섞인 RGBA */
function pixels(n: number, seed: number): Uint8ClampedArray {
  const r = rng(seed);
  const out = new Uint8ClampedArray(n * 4);
  for (let i = 0; i < n; i++) {
    const c = i && i % 3 === 0 ? (out[(i - 1) * 4]! << 16) | (out[(i - 1) * 4 + 1]! << 8) | out[(i - 1) * 4 + 2]! : i % 2 ? r() & 0x3f3f3f : r() & 0xffffff;
    out.set([c >>> 16, (c >>> 8) & 255, c & 255, r() & 255], i * 4);
  }
  return out;
}

/**
 * 화소마다 따로 바꾼 결과(화소 하나짜리 배열로 부른다 — 기억 칸이 다른 화소를 쓰지 못한다).
 * 278차(시간만 — 결과 그대로): 화소 하나짜리 바이트 배열 대신 일반 배열로 부른다. 바이트 배열 길은 부를 때마다 기억 칸(32K칸 둘 — 256 KB)을 새로 만들어 채워
 * 화소 17만 번이 이 파일 CPU 시간의 절반이었다(278차 표본). 화소 하나면 두 길 모두 같은 화소 셈(pixel) 한 번이고, 일반 배열에 남은 반올림 값을
 * 바이트 배열에 넣으면(out.set — 0~255로 묶음) 바이트 배열로 불렀을 때 그 자리에 적는 값과 같다(알파는 그대로)
 */
function perPixel(src: Uint8ClampedArray, spec: ColorizeSpec): Uint8ClampedArray {
  const out = new Uint8ClampedArray(src.length);
  for (let i = 0; i + 3 < src.length; i += 4) out.set(colorizeRgba(Array.from(src.subarray(i, i + 4)), spec), i);
  return out;
}

/**
 * 278차(시간만 — 단언 그대로): 큰 화소 배열(Uint8ClampedArray 2만~7만 화소)의 toEqual은 vitest 기본 견줌(iterableEquality)이 원소를 하나씩 equals로 돌고
 * Object.entries로 칸 열쇠를 한 번 더 견줘, 견줌이 이 파일 CPU 시간의 23%였다(278차 표본 — 펼친 일반 배열 견줌 포함). 칸 밖 속성이 없는 바이트 배열이면
 * 기본 견줌의 참·거짓은 「같은 생성자 · 같은 길이 · 같은 바이트」와 같다(277차 range.test 견주개와 같은 꼴) — 같은 생성자의 두 Uint8ClampedArray만 바이트로 견주고,
 * 다른 것(생성자가 다른 쌍 포함)은 기본 견줌에 넘긴다(undefined)
 */
expect.addEqualityTesters([
  (a: unknown, b: unknown) =>
    a instanceof Uint8ClampedArray && b instanceof Uint8ClampedArray && a.constructor === b.constructor
      ? Buffer.compare(new Uint8Array(a.buffer, a.byteOffset, a.length), new Uint8Array(b.buffer, b.byteOffset, b.length)) === 0
      : undefined,
]);

describe('색 바꾸기 기억 칸(33차)', () => {
  it('같은 색 화소를 다시 써도 화소마다 계산한 것과 바이트까지 같다(알파는 그대로)', () => {
    for (const [k, spec] of SPECS.entries()) {
      const src = pixels(20000, 7 + k);
      const want = perPixel(src, spec);
      const got = colorizeRgba(src.slice(), spec);
      expect(got).toEqual(want);
      for (let i = 3; i < src.length; i += 4) if (got[i] !== src[i]) throw new Error(`알파가 바뀌었다 @${i}`);
      // Uint8Array도 같은 값
      expect([...colorizeRgba(new Uint8Array(src), spec)]).toEqual([...want]);
    }
  });

  it('기억 칸이 겹치는(해시가 같은) 많은 색에서도 같다', () => {
    const r = rng(99);
    const src = new Uint8ClampedArray(70000 * 4);
    for (let i = 0; i < 70000; i++) src.set([r() & 255, r() & 255, r() & 255, 255], i * 4);
    expect(colorizeRgba(src.slice(), SPECS[0]!)).toEqual(perPixel(src, SPECS[0]!));
  });

  it('평균색을 주지 않으면 원래 화소 평균으로(기억 칸 전에 잰다), 4바이트 자리가 아닌 배열·일반 배열은 화소마다', () => {
    const src = pixels(3000, 3);
    const spec: ColorizeSpec = { type: 'shift', color: [200, 100, 50] };
    const whole = colorizeRgba(src.slice(), spec);
    // 일반 배열은 반올림한 수 그대로 둔다 — 바이트 배열에 넣은 값으로 견준다
    const plain = colorizeRgba(Array.from(src), spec);
    expect(Uint8ClampedArray.from(plain)).toEqual(whole);
    const buf = new Uint8ClampedArray(src.length + 1);
    buf.set(src, 1);
    const shifted = colorizeRgba(buf.subarray(1), spec);
    expect([...shifted]).toEqual([...whole]);
  });
});

/** 그림 머리만 있는 PNG(가로·세로) — 바이트 30번 값으로 화소를 채운다 */
function pngHead(w: number, h: number, fill: number): Uint8Array<ArrayBuffer> {
  const b = new Uint8Array(33);
  b.set([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 13, 0x49, 0x48, 0x44, 0x52]);
  new DataView(b.buffer).setUint32(16, w);
  new DataView(b.buffer).setUint32(20, h);
  b[24] = 8;
  b[25] = 2;
  b[30] = fill;
  return b;
}

interface FakeBitmap {
  width: number;
  height: number;
  px: Uint8ClampedArray;
  close(): void;
}

const info = (id: string, colorize: boolean, alphaPossible = false): SkpTextureInfo => ({
  id,
  material: id,
  folder: `f-${id}`,
  path: `${id}.png`,
  tile: [1, 1],
  alphaPossible,
  ...(colorize ? { colorize: { type: 'shift' as const, color: [200, 100, 50] as [number, number, number], average: [90, 90, 90] as [number, number, number] } } : {}),
});

/**
 * 가짜 그림 풀기와 그리기: 파일 바이트 풀기는 부를 때 차례로 적고(log 'decode#<차례>') 정한 만큼 늦게 끝난다, 화소 읽기는 'read:<채움 값>'.
 * 견본 굳히기(convertToBlob)는 무늬마다 늦는 정도를 달리해 끝나는 차례를 뒤집을 수 있다
 */
function fakeImages(opts: { decodeDelay?: (fill: number) => number; pngDelay?: (fill: number) => number; failDecode?: number; failPng?: number } = {}): string[] {
  const log: string[] = [];
  const later = (ms: number): Promise<void> => new Promise((r) => setTimeout(r, ms));
  let calls = 0;
  vi.stubGlobal('createImageBitmap', async (src: Blob | FakeBitmap, o?: ImageBitmapOptions) => {
    let w: number, h: number, fill: number;
    if (src instanceof Blob) {
      log.push(`decode#${++calls}`);
      const head = new Uint8Array(await src.slice(0, 33).arrayBuffer());
      const dv = new DataView(head.buffer);
      w = dv.getUint32(16);
      h = dv.getUint32(20);
      fill = head[30]!;
      await later(opts.decodeDelay?.(fill) ?? 0);
      if (fill === opts.failDecode) throw new Error('풀지 못함');
    } else {
      w = src.width;
      h = src.height;
      fill = src.px[0]!;
    }
    const ow = o?.resizeWidth ?? w, oh = o?.resizeHeight ?? h;
    return { width: ow, height: oh, px: new Uint8ClampedArray(ow * oh * 4).fill(fill), close: () => undefined } satisfies FakeBitmap;
  });
  class Canvas {
    px: Uint8ClampedArray;
    fill = -1;
    constructor(
      public width: number,
      public height: number,
    ) {
      this.px = new Uint8ClampedArray(width * height * 4);
    }
    getContext(): unknown {
      return {
        drawImage: (b: FakeBitmap | Canvas) => {
          if (b.px.length === this.px.length) this.px.set(b.px);
          this.fill = b instanceof Canvas ? b.fill : b.px[0]!;
        },
        getImageData: () => {
          log.push(`read:${this.fill}`);
          return { data: this.px.slice(), width: this.width, height: this.height };
        },
        putImageData: (img: { data: Uint8ClampedArray }) => this.px.set(img.data),
      };
    }
    transferToImageBitmap(): FakeBitmap {
      return { width: this.width, height: this.height, px: this.px.slice(), close: () => undefined };
    }
    async convertToBlob(): Promise<Blob> {
      const fill = this.fill;
      await later(opts.pngDelay?.(fill) ?? 0);
      log.push(`png:${fill}`);
      if (fill === opts.failPng) throw new Error('굳히지 못함');
      return new Blob([new Uint8Array([fill, this.width])]);
    }
  }
  vi.stubGlobal('OffscreenCanvas', Canvas);
  return log;
}

/** 무늬 셋(채움 값 10·255·30), b는 알파만 재는 무늬(알파 255 — 투명 화소 없음) */
function scene3(): Scene3d {
  return {
    name: 's',
    units: 'mm',
    meshes: [
      { id: 'm1', positions: new Float32Array(9), color: [1, 1, 1, 1], texture: 'a', uvs: new Float32Array(6) },
      { id: 'm2', positions: new Float32Array(9), color: [1, 1, 1, 1], texture: 'b', uvs: new Float32Array(6) },
      { id: 'm3', positions: new Float32Array(9), color: [1, 1, 1, 1], texture: 'c', uvs: new Float32Array(6) },
    ],
    lines: [],
    textures: [
      { id: 'a', data: pngHead(64, 32, 10), mime: 'image/png', width: 64, height: 32 },
      { id: 'b', data: pngHead(16, 16, 255), mime: 'image/png', width: 16, height: 16 },
      { id: 'c', data: pngHead(300, 100, 30), mime: 'image/png', width: 300, height: 100 },
    ],
    meta: { textures: [info('a', true), info('b', false, true), info('c', true)] },
  };
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('무늬 손질 차례(33차)', () => {
  it('작은 무늬는 여럿을 앞서 풀고, 견본은 무늬 차례대로(굳히기가 끝난 차례와 상관없이) — 결과는 차례대로 한 것과 같다', async () => {
    const log = fakeImages({ decodeDelay: (f) => (f === 10 ? 15 : 1), pngDelay: (f) => (f === 10 ? 30 : 1) });
    const s = scene3();
    const done: number[] = [];
    const r = await prepareSceneTextures(s, 128, (d) => done.push(d));
    // 셋 다 작아(푼 화소 합이 한도 128² 두 장 안) 첫 무늬를 읽기 전에 모두 풀기 시작한다(48차 — 33차는 다음 하나만)
    expect(log.filter((x) => !x.startsWith('png'))).toEqual(['decode#1', 'decode#2', 'decode#3', 'read:10', 'read:255', 'read:30']);
    // 첫 무늬의 견본 굳히기가 가장 늦게 끝나도 견본은 무늬 차례
    expect(log.filter((x) => x.startsWith('png'))).toEqual(['png:30', 'png:10']);
    expect([...r.swatches.keys()]).toEqual(['f-a', 'f-c']);
    expect([...r.swatches.get('f-a')!]).toEqual([10, 64]);
    expect([...r.swatches.get('f-c')!]).toEqual([30, 128]);
    expect(r).toMatchObject({ decoded: 3, colorized: 2, alpha: 0, dropped: 0 });
    expect(done).toEqual([1, 2, 3]);
    const [a, b, c] = s.textures!;
    // 줄인 크기(긴 변 128)와 색 바꾼 화소, 알파만 잰 무늬는 바이트 그대로
    expect([a!.width, a!.height, c!.width, c!.height]).toEqual([64, 32, 128, 43]);
    expect(b!.bitmap).toBeUndefined();
    expect([...(a!.bitmap as unknown as FakeBitmap).px.slice(0, 4)]).toEqual([...colorizeRgba(new Uint8ClampedArray([10, 10, 10, 10]), info('a', true).colorize!)]);
  });

  it('큰 무늬(한도 크기)는 예전처럼 다음 하나만 앞서 풀고, 작은 무늬는 DECODE_AHEAD개까지 — 결과는 같다', async () => {
    const tex = (id: string, w: number, h: number, fill: number) => ({ id, data: pngHead(w, h, fill), mime: 'image/png', width: w, height: h });
    // 한도 64: 큰 무늬 64×64(= 한도 한 장)·100×50(→ 64×32), 작은 무늬 8×8
    const sizes: [number, number][] = [[64, 64], [64, 64], [64, 64], [8, 8], [8, 8], [8, 8], [8, 8], [8, 8], [8, 8], [8, 8], [100, 50]];
    const scene = (): Scene3d => ({
      name: 's',
      units: 'mm',
      meshes: sizes.map((_, k) => ({ id: `m${k}`, positions: new Float32Array(9), color: [1, 1, 1, 1] as [number, number, number, number], texture: `t${k}`, uvs: new Float32Array(6) })),
      lines: [],
      textures: sizes.map(([w, h], k) => tex(`t${k}`, w, h, k + 1)),
      meta: { textures: sizes.map((_, k) => info(`t${k}`, k % 2 === 0, true)) },
    });
    expect(decodedPixels({ width: 100, height: 50 }, 64)).toBe(64 * 32);
    expect(decodedPixels({}, 64)).toBe(64 * 64);
    const log = fakeImages({ decodeDelay: () => 2 });
    const s = scene();
    await prepareSceneTextures(s, 64);
    const seq = log.filter((x) => !x.startsWith('png'));
    /** k번째 무늬를 읽기 전에 풀기 시작한 무늬 수 */
    const startedBefore = (k: number): number => seq.slice(0, seq.indexOf(`read:${k + 1}`)).filter((x) => x.startsWith('decode')).length;
    // 큰 무늬 셋: 손질 중인 것 + 다음 하나(화소 합 한도 두 장)
    expect([0, 1].map(startedBefore)).toEqual([2, 3]);
    // 큰 무늬가 끝나면 작은 무늬는 DECODE_AHEAD개까지 앞서 푼다
    expect(startedBefore(3)).toBe(Math.min(sizes.length, 4 + DECODE_AHEAD));
    expect(seq.filter((x) => x.startsWith('decode')).length).toBe(sizes.length);
    // 결과는 무늬를 하나씩 손질한 것과 같다: 무늬마다 크기·알파·화소
    const one = scene();
    for (const t of one.textures!) {
      const single: Scene3d = { ...one, meshes: one.meshes.filter((m) => m.texture === t.id), textures: [t], meta: { textures: (one.meta!.textures as SkpTextureInfo[]).filter((i) => i.id === t.id) } };
      await prepareSceneTextures(single, 64);
    }
    const key = (sc: Scene3d) => sc.textures!.map((t) => [t.id, t.width, t.height, !!t.alpha, [...((t.bitmap as unknown as FakeBitmap | undefined)?.px.slice(0, 4) ?? [])]]);
    expect(key(s)).toEqual(key(one));
  });

  it('풀지 못한 무늬는 빼고(평균색) 나머지는 손질한다, 견본을 굳히지 못하면 견본만 없다', async () => {
    const unhandled: unknown[] = [];
    const onUnhandled = (e: unknown): void => void unhandled.push(e);
    process.on('unhandledRejection', onUnhandled);
    try {
      // 둘째 무늬 풀기는 기다리기 전에 실패한다(앞서 푼 것이 처리되지 않은 거부로 남지 않는다)
      fakeImages({ failDecode: 255, failPng: 30, decodeDelay: (f) => (f === 255 ? 0 : 5) });
      const s = scene3();
      const r = await prepareSceneTextures(s, 128);
      await new Promise((ok) => setTimeout(ok, 20));
      expect(r).toMatchObject({ decoded: 2, colorized: 2, dropped: 1 });
      expect(s.textures!.map((t) => t.id)).toEqual(['a', 'c']);
      expect(s.meshes[1]!.texture).toBeUndefined();
      expect([...r.swatches.keys()]).toEqual(['f-a']);
      expect(s.textures![1]!.bitmap).toBeDefined();
      expect(s.warnings!.some((w) => w.includes('평균색'))).toBe(true);
      expect(unhandled).toEqual([]);
    } finally {
      process.off('unhandledRejection', onUnhandled);
    }
  });

  it('견본을 만들지 않으면(문맥 복구) 굳히기를 부르지 않는다', async () => {
    const log = fakeImages();
    const r = await prepareSceneTextures(scene3(), 128, undefined, { swatches: false });
    expect(log.some((x) => x.startsWith('png'))).toBe(false);
    expect(r.swatches.size).toBe(0);
    expect(r.colorized).toBe(2);
  });
});

describe('61차·103차 첫 그림 뒤로 미루는 무늬 손질(큰 모형)', () => {
  /** scene3에 색 바꾸기 + 알파 가능 무늬 d(채움 60 — 투명 화소를 쓴다)와 손질이 필요 없는 무늬 e를 더한 장면 */
  function scene4(): Scene3d {
    const s = scene3();
    s.meshes.push({ id: 'm4', positions: new Float32Array(9), color: [1, 1, 1, 1], texture: 'd', uvs: new Float32Array(6) });
    s.meshes.push({ id: 'm5', positions: new Float32Array(9), color: [1, 1, 1, 1], texture: 'e', uvs: new Float32Array(6) });
    s.textures!.push({ id: 'd', data: pngHead(20, 20, 60), mime: 'image/png', width: 20, height: 20 });
    s.textures!.push({ id: 'e', data: pngHead(8, 8, 1), mime: 'image/jpeg', width: 8, height: 8 });
    (s.meta!.textures as SkpTextureInfo[]).push(info('d', true, true), info('e', false));
    return s;
  }

  it('103차: 손질할 무늬는 알파를 재는 무늬까지 모두 미룬다(코어 0.95.0 setTexture가 잰 alpha를 장면을 올린 뒤에 받는다) — pending을 달고 바이트는 deferredData로, 크기는 그대로', () => {
    const s = scene4();
    const bytes = s.textures![0]!.data;
    const ids = markDeferredTrim(s);
    expect([...ids]).toEqual(['a', 'b', 'c', 'd']);
    // data가 없어야 코어가 그 무늬를 기다린다(놓기 조각이 쥐지 못해도 원래 색 그림을 그리지 않는다). 손질이 필요 없는 무늬(e)는 그대로
    expect(s.textures!.map((t) => [t.id, !!t.pending, !!t.data, !!(t as DeferredTexture).deferredData])).toEqual([
      ['a', true, false, true],
      ['b', true, false, true],
      ['c', true, false, true],
      ['d', true, false, true],
      ['e', false, true, false],
    ]);
    // 그림 머리의 크기는 그대로 둔다(코어가 한 장 한도·전체 예산을 처음부터 손질한 그림과 같게 나눈다)
    expect(s.textures!.map((t) => [t.width, t.height])).toEqual([
      [64, 32],
      [16, 16],
      [300, 100],
      [20, 20],
      [8, 8],
    ]);
    expect((s.textures![0] as DeferredTexture).deferredData).toBe(bytes);
  });

  it('워커는 미룬 무늬를 손질하지 않고(풀지도 않는다) — 손질 워커의 견본 포함 손질은 워커가 함께 하던 것과 같은 그림·alpha·견본, 투명 화소가 없는 알파 재기 무늬는 plain', async () => {
    const log = fakeImages();
    const s = scene4();
    const skip = markDeferredTrim(s);
    const r = await prepareSceneTextures(s, 128, undefined, { skip });
    expect(log.filter((x) => x.startsWith('read'))).toEqual([]);
    expect(r).toMatchObject({ decoded: 0, colorized: 0, alpha: 0, dropped: 0 });
    expect(r.swatches.size).toBe(0);
    expect(s.textures!.filter((t) => t.bitmap)).toEqual([]);
    // 손질 워커(recolorTextures, 견본 포함): 쥔 바이트(Blob)로 미룬 무늬를 손질한다 — 함께 손질한 것과 그림 크기·화소·알파·견본이 같다
    const all = scene4();
    const together = await prepareSceneTextures(all, 128);
    const infos = s.meta!.textures as SkpTextureInfo[];
    const infoOf = (id: string): SkpTextureInfo => infos.find((i) => i.id === id)!;
    const held = (s.textures! as DeferredTexture[])
      .filter((t) => skip.has(t.id))
      .map((t) => ({ id: t.id, blob: new Blob([t.deferredData as BlobPart], { type: t.mime! }), info: infoOf(t.id) }));
    const later = await recolorTextures(held, 128, { swatches: true });
    const px = (b: unknown): number[] => [...(b as FakeBitmap).px.slice(0, 4)];
    // 잰 alpha는 알파 칸이 있는 무늬에만 단다(그 밖은 장면 값 그대로 — 손질 전과 같다)
    const want = all.textures!.filter((t) => t.bitmap).map((t) => [t.id, t.width, t.height, px(t.bitmap), infoOf(t.id).alphaPossible ? !!t.alpha : undefined]);
    expect(want.map((w) => [w[0], w[4]])).toEqual([
      ['a', undefined],
      ['c', undefined],
      ['d', true],
    ]);
    expect(later.textures.map((t) => [t.id, t.width, t.height, px(t.bitmap), t.alpha])).toEqual(want);
    // 함께 손질할 때 바이트 그대로 남던 알파 재기 무늬(b — 투명 화소 없음)는 plain: 화면이 쥔 바이트를 그대로 준다
    expect(all.textures!.find((t) => t.id === 'b')).toMatchObject({ data: expect.any(Uint8Array) });
    expect(all.textures!.find((t) => t.id === 'b')!.bitmap).toBeUndefined();
    expect(later.plain).toEqual(['b']);
    expect(later.swatches!.map((x) => [x.folder, [...x.png]])).toEqual(['f-a', 'f-c', 'f-d'].map((f) => [f, [...together.swatches.get(f)!]]));
    // 견본을 묻지 않으면(문맥 복구) 예전처럼 하나씩, 견본 없이 — 같은 alpha·plain
    const one = await recolorTextures(held, 128);
    expect(one.swatches).toBeUndefined();
    expect(one.textures.map((t) => [t.id, t.alpha])).toEqual([
      ['a', undefined],
      ['c', undefined],
      ['d', true],
    ]);
    expect(one.plain).toEqual(['b']);
  });

  it('62차: 화면이 놓기 조각을 받았다고 알린 뒤에만 미룬다 — 아직이면 한 번 쉬며 그동안 온 알림을 받고, 그래도 없으면(받기 실패) 미루지 않는다', async () => {
    expect(await deferAllowed(() => true)).toBe(true);
    // 받기 실패·아직 받는 중: 미루지 않는다(워커가 예전처럼 손질 — 미룬 무늬가 평균색으로 남지 않는다)
    expect(await deferAllowed(() => false)).toBe(false);
    // 해석이 쉬지 않고 돌던 사이 줄에 남은 알림(다음 차례의 일)은 한 번 쉬는 동안 받는다
    let ok = false;
    setTimeout(() => (ok = true), 0);
    expect(await deferAllowed(() => ok)).toBe(true);
    // 쉰 뒤에 오는 알림은 기다리지 않는다
    let late = false;
    setTimeout(() => (late = true), 20);
    expect(await deferAllowed(() => late)).toBe(false);
    // 해석 워커는 큰 모형이면서 이 판정이 참일 때만 미루고, 알림은 'defer' 메시지로만 받는다
    const src = readFileSync(new URL('../src/worker/parse.worker.ts', import.meta.url), 'utf8');
    expect(src).toContain('const skip = isBigScene({ scene }) && (await deferAllowed(() => deferOk)) ? markDeferredTrim(scene) : undefined;');
    expect(src.match(/deferOk = true/g)).toHaveLength(1);
    expect(src).toMatch(/if \(req\?\.type === 'defer'\) \{\s*deferOk = true;\s*return;\s*\}/);
  });
});
