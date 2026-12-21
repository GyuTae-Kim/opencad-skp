import { inflateSync } from 'node:zlib';
import { describe, expect, it } from 'vitest';
import { readSkpImages, skpFileToScene, skpToScene } from '../src/index';
import { imageMime, tiffToPng, zipImageReads } from '../src/images';
import { bytesSource } from '../src/range';
import type { ZipItem } from '../src/zip';
import { sampleSkpBytes } from '../src/app/sample';
import { entities, modelDat, oldSkpHeader, pngRgb, skpFile, utf8 } from './build';
import { mfcOf, vffOf, type Model } from './twowriters';

const tiny = pngRgb(2, 2, (x, y) => [x * 255, y * 255, 0]);
const jpegLike = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0, 16, 0x4a, 0x46, 0x49, 0x46]);

function fileWith(extra: { name: string; data: Uint8Array; deflate?: boolean }[]): Uint8Array {
  return skpFile(modelDat({ root: entities(undefined, {}) }), { extra });
}

describe('꾸러미 안 그림', () => {
  it('예제: 모형·무늬·컴포넌트·장면 미리보기를 자리대로 꺼낸다', () => {
    const img = readSkpImages(sampleSkpBytes());
    expect(img.model?.path).toBe('meta/model_thumbnail.png');
    expect(img.model?.mime).toBe('image/png');
    expect(img.materials.map((m) => m.folder).sort()).toEqual(['기와', '마루', '잔디']);
    expect(img.components.map((c) => c.name).sort()).toEqual(['나무', '의자', '탁자']);
    expect(img.scenes.map((c) => c.name)).toEqual(['앞마당', '식탁']);
    expect(img.skipped).toBe(0);
    // 무늬 재질 폴더는 재질 통계의 folder와 같다
    const s = skpToScene(sampleSkpBytes());
    const stats = s.meta!.materialStats as { name: string; folder?: string; textured: boolean }[];
    for (const m of img.materials) expect(stats.find((x) => x.folder === m.folder)?.textured).toBe(true);
  });

  it('첫 바이트로 꼴을 가리고, material.xml·그림이 아닌 파일·모르는 꼴은 건너뛴다', () => {
    expect(imageMime(tiny)).toBe('image/png');
    expect(imageMime(jpegLike)).toBe('image/jpeg');
    expect(imageMime(utf8('GIF89a......'))).toBe('image/gif');
    expect(imageMime(utf8('BM....'))).toBe('image/bmp');
    expect(imageMime(utf8('RIFF....WEBPVP8 '))).toBe('image/webp');
    expect(imageMime(utf8('hello'))).toBeNull();
    const img = readSkpImages(
      fileWith([
        { name: 'materials/벽돌/벽돌.jpg', data: jpegLike },
        { name: 'materials/벽돌/둘째.png', data: tiny },
        { name: 'materials/돌/note.txt', data: utf8('x') },
        { name: 'materials/가짜/가짜.png', data: utf8('not a png') },
        { name: 'thumbnails/Chair <1>.png', data: tiny, deflate: true },
        { name: 'scene_thumbnails/Scene 1.png', data: tiny },
        { name: 'meta/preview_thumbnail.png', data: tiny },
      ]),
    );
    // 폴더마다 첫 그림 하나
    expect(img.materials.map((m) => [m.folder, m.name, m.mime])).toEqual([['벽돌', '벽돌.jpg', 'image/jpeg']]);
    expect(img.components.map((c) => c.name)).toEqual(['Chair <1>']);
    expect(img.scenes.map((c) => c.name)).toEqual(['Scene 1']);
    // model_thumbnail이 없으면 preview_thumbnail
    expect(img.model?.path).toBe('meta/preview_thumbnail.png');
    expect(img.skipped).toBe(1);
    expect(img.warnings.length).toBe(1);
  });

  it('개수·한 장 크기·전체 크기 한도', () => {
    const many = Array.from({ length: 10 }, (_, i) => ({ name: `thumbnails/c${i}.png`, data: tiny }));
    expect(readSkpImages(fileWith(many), { maxCount: 4 }).components.length).toBe(4);
    expect(readSkpImages(fileWith(many), { maxCount: 4 }).skipped).toBe(6);
    expect(readSkpImages(fileWith(many), { maxBytesEach: 10 }).components.length).toBe(0);
    expect(readSkpImages(fileWith(many), { maxTotalBytes: tiny.length * 3 }).components.length).toBe(3);
  });

  it('SketchUp 2021 이후 파일이 아니면 빈 결과', () => {
    expect(readSkpImages(oldSkpHeader('17.2.2555')).components).toEqual([]);
    expect(readSkpImages(utf8('hello')).model).toBeUndefined();
  });
});

/**
 * 무압축 TIFF(표본 8비트, 띠 나눔 — 이 앱이 PNG로 바꾸는 꼴). px는 줄 차례 화소 표본(spp개씩), photo 0·1 흑백 · 2 RGB,
 * extra는 ExtraSamples 값(없으면 꼬리표 없음), rows는 띠 하나의 줄 수(RowsPerStrip), be는 큰 쪽 바이트 차례(MM)
 */
function tiff(w: number, h: number, spp: number, photo: number, px: number[], o: { extra?: number; rows?: number; be?: boolean; compression?: number; bits?: number } = {}): Uint8Array {
  const le = !o.be;
  const rows = o.rows ?? h;
  const strips = Math.ceil(h / rows);
  const data = 8;
  const tail = data + px.length;
  const tags: [tag: number, type: 3 | 4, values: number[]][] = [
    [256, 3, [w]],
    [257, 3, [h]],
    [258, 3, Array<number>(spp).fill(o.bits ?? 8)],
    [259, 3, [o.compression ?? 1]],
    [262, 3, [photo]],
    [273, 4, Array.from({ length: strips }, (_, k) => data + k * rows * w * spp)],
    [277, 3, [spp]],
    [278, 4, [rows]],
    [279, 4, Array.from({ length: strips }, (_, k) => Math.min(rows, h - k * rows) * w * spp)],
    [284, 3, [1]],
    ...(o.extra !== undefined ? ([[338, 3, [o.extra]]] as [number, 3, number[]][]) : []),
  ];
  // 꼬리표 목록은 화소 뒤, 네 바이트를 넘는 값은 목록 뒤
  const ifd = tail + (tail % 2);
  let more = ifd + 2 + 12 * tags.length + 4;
  const extraBytes = tags.reduce((n, [, type, v]) => n + (v.length * (type === 3 ? 2 : 4) > 4 ? v.length * (type === 3 ? 2 : 4) : 0), 0);
  const b = new Uint8Array(more + extraBytes);
  const dv = new DataView(b.buffer);
  b.set(le ? [0x49, 0x49] : [0x4d, 0x4d]);
  dv.setUint16(2, 42, le);
  dv.setUint32(4, ifd, le);
  b.set(px, data);
  dv.setUint16(ifd, tags.length, le);
  tags.forEach(([tag, type, v], i) => {
    const e = ifd + 2 + 12 * i;
    const size = type === 3 ? 2 : 4;
    dv.setUint16(e, tag, le);
    dv.setUint16(e + 2, type, le);
    dv.setUint32(e + 4, v.length, le);
    let at = e + 8;
    if (v.length * size > 4) {
      dv.setUint32(e + 8, more, le);
      at = more;
      more += v.length * size;
    }
    v.forEach((x, k) => (size === 2 ? dv.setUint16(at + 2 * k, x, le) : dv.setUint32(at + 4 * k, x, le)));
  });
  return b;
}

/** PNG → 너비·높이·색 꼴·화소 표본(거르기 바이트 0만 — 이 앱이 쓰는 PNG) */
function readPng(png: Uint8Array): { w: number; h: number; type: number; px: number[] } {
  const dv = new DataView(png.buffer, png.byteOffset, png.byteLength);
  let at = 8;
  let w = 0, h = 0, type = -1;
  const idat: Uint8Array[] = [];
  while (at < png.length) {
    const len = dv.getUint32(at);
    const name = String.fromCharCode(...png.subarray(at + 4, at + 8));
    const body = png.subarray(at + 8, at + 8 + len);
    if (name === 'IHDR') [w, h, type] = [dv.getUint32(at + 8), dv.getUint32(at + 12), body[9]!];
    if (name === 'IDAT') idat.push(body);
    at += 12 + len;
  }
  const raw = new Uint8Array(inflateSync(Buffer.concat(idat)));
  const stride = raw.length / h;
  const px: number[] = [];
  for (let y = 0; y < h; y++) {
    expect(raw[y * stride]).toBe(0);
    px.push(...raw.subarray(y * stride + 1, (y + 1) * stride));
  }
  return { w, h, type, px };
}

describe('520차 TIFF 무늬', () => {
  // 3×2 RGBA: 불투명 빨강·반투명(알파 128)·투명, 아랫줄 초록·파랑·흰색
  const RGBA = [255, 0, 0, 255, 64, 32, 0, 128, 9, 9, 9, 0, 0, 255, 0, 255, 0, 0, 255, 255, 255, 255, 255, 255];

  it('무압축 8비트 TIFF를 PNG로 바꾼다 — 띠 나눔·바이트 차례·흑백(WhiteIsZero 뒤집음)·알파(곱하지 않은 알파는 그대로, 정하지 않은 덧 표본은 곱한 알파로 보고 나눔)', () => {
    expect(readPng(tiffToPng(tiff(3, 2, 4, 2, RGBA, { extra: 2, rows: 1 }))!)).toEqual({ w: 3, h: 2, type: 6, px: RGBA });
    // 실제 파일의 꼴(ExtraSamples 0 — libtiff처럼 곱한 알파): 반투명 화소 64·32·0/128 → 128·64·0, 투명 화소의 색은 0
    const unspecified = [255, 0, 0, 255, 128, 64, 0, 128, 0, 0, 0, 0, ...RGBA.slice(12)];
    expect(readPng(tiffToPng(tiff(3, 2, 4, 2, RGBA, { extra: 0, be: true }))!).px).toEqual(unspecified);
    expect(readPng(tiffToPng(tiff(3, 2, 3, 2, [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18], { rows: 1 }))!)).toEqual({
      w: 3,
      h: 2,
      type: 2,
      px: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18],
    });
    expect(readPng(tiffToPng(tiff(2, 2, 1, 0, [0, 255, 10, 200]))!)).toEqual({ w: 2, h: 2, type: 0, px: [255, 0, 245, 55] });
    expect(readPng(tiffToPng(tiff(2, 1, 2, 1, [10, 255, 20, 0], { extra: 2 }))!)).toEqual({ w: 2, h: 1, type: 4, px: [10, 255, 20, 0] });
  });

  it('다른 꼴은 null(예전처럼 건너뜀): LZW 압축·16비트 표본·팔레트·화소가 파일 밖·TIFF가 아님', () => {
    expect(tiffToPng(tiff(3, 2, 4, 2, RGBA, { compression: 5 }))).toBeNull();
    expect(tiffToPng(tiff(3, 2, 4, 2, RGBA, { bits: 16 }))).toBeNull();
    expect(tiffToPng(tiff(2, 2, 1, 3, [0, 1, 2, 3]))).toBeNull();
    expect(tiffToPng(tiff(3, 2, 4, 2, RGBA).subarray(0, 20))).toBeNull();
    expect(tiffToPng(tiny)).toBeNull();
  });

  it.each([
    ['2021+', vffOf],
    ['2020 이하', mfcOf],
  ] as const)('%s 꼴: TIFF 무늬 재질을 PNG 그림으로 꺼내 3D에 입힌다(전에는 「그림 1개는 … 모르는 꼴이라 건너뛰었습니다」와 평균색)', (_, write) => {
    const model: Model = {
      materials: [{ name: '잎', rgb: [90, 140, 60], texture: { file: 'plants.tif', width: 10, height: 20, avg: [90, 140, 60], image: tiff(3, 2, 4, 2, RGBA, { extra: 0 }) } }],
      root: { pts: [[0, 0, 0], [10, 0, 0], [10, 20, 0], [0, 20, 0]], faces: [{ loops: [[0, 1, 2, 3]], mat: 0 }] },
    };
    const b = write(model);
    const img = readSkpImages(b);
    expect([img.materials.map((m) => [m.folder, m.mime]), img.skipped, img.warnings]).toEqual([[['잎', 'image/png']], 0, []]);
    expect(readPng(img.materials[0]!.bytes).type).toBe(6);
    const s = skpToScene(b, { name: 'tif.skp', textures: img.materials });
    const mesh = s.meshes.find((m) => m.texture)!;
    expect([s.textures!.length, !!mesh?.uvs]).toEqual([1, true]);
  });
});

describe('521차 그림 기본 한도 없음(사용자 정책 — 파일 크기로 거절하거나 자르지 않음, oom.ts 머리)', () => {
  const MiB = 1024 * 1024;
  /** 옛 한 장 한도(8 MiB)보다 1바이트 큰 JPEG 꼴 바이트(표지만 — 해석기는 풀지 않는다) */
  const bigJpeg = (): Uint8Array => {
    const b = new Uint8Array(8 * MiB + 1);
    b.set(jpegLike);
    return b;
  };

  it.each([
    ['2021+', vffOf],
    ['2020 이하', mfcOf],
  ] as const)('%s 꼴: 한 장 8 MiB를 넘는 무늬 그림도 꺼내 그 재질을 칠한 뒷면에 입힌다(전에는 「그림 1개는 … 건너뛰었습니다」와 평균색 — 실제 164.6 MB 모형의 23 MB JPEG 무늬)', async (_, write) => {
    const model: Model = {
      materials: [
        { name: '흰색', rgb: [250, 250, 250] },
        { name: '사진', rgb: [208, 201, 183], texture: { file: 'photo.jpg', width: 100, height: 130, avg: [208, 201, 183], image: bigJpeg() } },
      ],
      root: { pts: [[0, 0, 0], [10, 0, 0], [10, 20, 0], [0, 20, 0]], faces: [{ loops: [[0, 1, 2, 3]], mat: 0, back: 1 }] },
    };
    const b = write(model);
    // 앱 해석 워커의 길(skpFileToScene — 그림을 꺼내 그 무늬로 장면을 만든다)
    const { images, scene } = await skpFileToScene(bytesSource(b), { name: 'big.skp' });
    expect([images!.materials.map((m) => [m.folder, m.mime, m.bytes.length]), images!.skipped, images!.warnings]).toEqual([[['사진', 'image/jpeg', 8 * MiB + 1]], 0, []]);
    const mesh = scene.meshes.find((m) => m.backTexture);
    expect([scene.textures?.length, !!mesh?.backUvs]).toEqual([1, true]);
    // 한도는 선택으로 줄 때만 건다
    expect(readSkpImages(b, { maxBytesEach: 8 * MiB }).skipped).toBe(1);
  });

  it('2021+ 꾸러미: 개수 600·모두 64 MiB 기본 한도도 없다 — 목록 크기로 미리 거르지 않고 모두 꺼낸다(미리 읽기 차례도 모두)', () => {
    const item = (name: string, size: number): ZipItem => ({ name, method: 0, compressedSize: size, size, localOffset: 0 });
    /** 그림을 모두 꺼낸다(받는 바이트: jpg는 JPEG 표지, 그 밖은 png — 같은 배열을 되풀이해 준다) → [무늬, 미리보기, 건너뜀, 경고, 받은 수, 미리 읽기 차례 수] */
    const drain = (dir: ZipItem[], png: Uint8Array): unknown[] => {
      let planned = 0;
      const gen = zipImageReads(dir, {}, undefined, (items) => (planned += items.length));
      let reads = 0;
      let r = gen.next();
      while (!r.done) {
        reads++;
        r = gen.next(r.value.name.endsWith('.jpg') ? jpegLike : png);
      }
      const img = r.value;
      return [img.materials.length, img.components.length, img.skipped, img.warnings, reads, planned];
    };
    // 목록 크기 23 MiB 무늬 한 장과 120 KiB 미리보기 601장(합 약 93 MiB) — 고치기 전: 무늬는 한 장 한도로, 미리보기는 546장 뒤 전체 한도로 건너뜀
    const thumb = new Uint8Array(120 * 1024);
    thumb.set(tiny);
    const big = [item('materials/사진/photo.jpg', 23 * MiB), ...Array.from({ length: 601 }, (_, i) => item(`thumbnails/c${i}.png`, thumb.length))];
    expect(drain(big, thumb)).toEqual([1, 601, 0, [], 602, 602]);
    // 작은 미리보기 700장 — 고치기 전 600장 뒤 개수 한도로 건너뜀
    const many = Array.from({ length: 700 }, (_, i) => item(`thumbnails/c${i}.png`, tiny.length));
    expect(drain(many, tiny)).toEqual([0, 700, 0, [], 700, 700]);
  });
});

describe('522차 건너뛴 그림 경고는 실제 까닭만(521차가 기본 한도를 뺀 뒤 앱에서는 모르는 꼴·읽지 못함뿐 — 선택 한도는 따로)', () => {
  /** 까닭별 경고(images.ts — 고치기 전에는 셋 모두 「너무 크거나 많거나 모르는 꼴이라」 한 글) */
  const UNKNOWN = (n: number): string => `그림 ${n}개는 모르는 꼴이라 건너뛰었습니다`;
  const UNREAD = (n: number): string => `그림 ${n}개는 읽지 못해 건너뛰었습니다(파일이 잘렸거나 깨졌거나 메모리가 모자랄 수 있습니다)`;
  const LIMIT = (n: number): string => `그림 ${n}개는 개수·크기 한도를 넘어 건너뛰었습니다`;
  const notPng = utf8('not a png');

  it.each([
    ['2021+', vffOf],
    ['2020 이하', mfcOf],
  ] as const)('%s 꼴: 모르는 꼴 무늬는 앱 워커 길(skpFileToScene)에서 「모르는 꼴」만, 선택 한도로 건너뛴 그림은 「한도」로 따로 센다', async (_, write) => {
    const sq = (x: number): [number, number, number][] => [[x, 0, 0], [x + 10, 0, 0], [x + 10, 10, 0], [x, 10, 0]];
    const model: Model = {
      materials: [
        { name: '잎', rgb: [90, 140, 60], texture: { file: 'leaf.png', width: 10, height: 10, avg: [90, 140, 60], image: tiny } },
        { name: '돌', rgb: [120, 120, 120], texture: { file: 'stone.tga', width: 10, height: 10, avg: [120, 120, 120], image: notPng } },
      ],
      root: { pts: [...sq(0), ...sq(20)], faces: [{ loops: [[0, 1, 2, 3]], mat: 0 }, { loops: [[4, 5, 6, 7]], mat: 1 }] },
    };
    const b = write(model);
    const { images } = await skpFileToScene(bytesSource(b), { name: 'unknown.skp' });
    expect([images!.materials.map((m) => m.folder), images!.skipped, images!.warnings]).toEqual([['잎'], 1, [UNKNOWN(1)]]);
    // 선택 한도(라이브러리): 한 장 한도보다 큰 PNG 무늬는 「한도」, 작은 모르는 꼴은 「모르는 꼴」
    const limited = readSkpImages(b, { maxBytesEach: tiny.length - 1 });
    expect([limited.materials.length, limited.skipped, limited.warnings]).toEqual([0, 2, [UNKNOWN(1), LIMIT(1)]]);
  });

  it('2021+ 꾸러미: 잘린 항목·읽다 던진 항목(메모리·깨진 압축)은 「읽지 못해」, 모르는 꼴은 「모르는 꼴」 — 한도를 주지 않으면 한도 글은 없다', () => {
    const item = (name: string, extra: Partial<ZipItem> = {}): ZipItem => ({ name, method: 0, compressedSize: tiny.length, size: tiny.length, localOffset: 0, ...extra });
    const dir = [
      item('materials/사진/photo.jpg'),
      item('thumbnails/ok.png'),
      item('thumbnails/unknown.png'),
      item('thumbnails/cut.png', { truncated: true }),
      item('thumbnails/oom.png'),
    ];
    /** 항목 이름 → 받을 것(바이트, 또는 던질 오류) */
    const run = (give: Record<string, Uint8Array | Error>, opts = {}): unknown[] => {
      const gen = zipImageReads(dir, opts);
      let r = gen.next();
      while (!r.done) {
        const got = give[r.value.name] ?? tiny;
        r = got instanceof Error ? gen.throw(got) : gen.next(got);
      }
      return [r.value.materials.length, r.value.components.length, r.value.skipped, r.value.warnings];
    };
    const give = { 'materials/사진/photo.jpg': new Error('DEFLATE: 알 수 없는 블록 종류 3'), 'thumbnails/unknown.png': notPng, 'thumbnails/oom.png': new RangeError('Array buffer allocation failed') };
    expect(run(give)).toEqual([0, 1, 4, [UNKNOWN(1), UNREAD(3)]]);
    // 선택 개수 한도 1: 앞 무늬는 읽지 못하고(수에 들지 않음) ok만 들어간 뒤 — 잘린 항목은 한도와 상관없이 「읽지 못해」
    expect(run(give, { maxCount: 1 })).toEqual([0, 1, 4, [UNREAD(2), LIMIT(2)]]);
  });
});

describe('526차 이름 꼴이 그림 꼴 목록 밖인 무늬(PSD 등) — 2021+ 꾸러미도 2020 이하처럼 첫 바이트로 가려 모르면 「모르는 꼴」 경고(전에는 2021+만 말없이 빠짐)', () => {
  const UNKNOWN = (n: number): string => `그림 ${n}개는 모르는 꼴이라 건너뛰었습니다`;
  /** Photoshop 그림 머리(8BPS — 판 1·채널 3·2×2·8비트·RGB) */
  const psd = new Uint8Array([0x38, 0x42, 0x50, 0x53, 0, 1, 0, 0, 0, 0, 0, 0, 0, 3, 0, 0, 0, 2, 0, 0, 0, 2, 0, 8, 0, 3]);
  /** 32비트 TGA(머리 18바이트 — 꼴 2 무압축 2×2) */
  const tga = new Uint8Array([0, 0, 2, 0, 0, 0, 0, 0, 0, 0, 0, 0, 2, 0, 2, 0, 32, 8, ...Array<number>(16).fill(200)]);
  const sq = (x: number): [number, number, number][] => [[x, 0, 0], [x + 10, 0, 0], [x + 10, 10, 0], [x, 10, 0]];
  /** 재질 넷: PNG 무늬 · PSD 무늬 · 이름 꼴이 목록 밖인 JPEG(.jfif — 그림 꼴은 첫 바이트) · TGA 무늬(대조 — 목록 안 모르는 꼴), 면마다 하나 */
  const model: Model = {
    materials: [
      { name: '잎', rgb: [90, 140, 60], texture: { file: 'leaf.png', width: 10, height: 10, avg: [90, 140, 60], image: tiny } },
      { name: '벽', rgb: [200, 120, 120], texture: { file: 'wall.psd', width: 10, height: 10, avg: [200, 120, 120], image: psd } },
      { name: '사진', rgb: [208, 201, 183], texture: { file: 'photo.jfif', width: 10, height: 10, avg: [208, 201, 183], image: jpegLike } },
      { name: '돌', rgb: [120, 120, 120], texture: { file: 'stone.tga', width: 10, height: 10, avg: [120, 120, 120], image: tga } },
    ],
    root: { pts: [...sq(0), ...sq(20), ...sq(40), ...sq(60)], faces: [0, 1, 2, 3].map((k) => ({ loops: [[4 * k, 4 * k + 1, 4 * k + 2, 4 * k + 3]], mat: k })) },
  };

  it.each([
    ['2021+', vffOf],
    ['2020 이하', mfcOf],
  ] as const)('%s 꼴: 앱 워커 길(skpFileToScene)·라이브러리(readSkpImages)가 같은 그림·같은 건너뜀·같은 경고', async (_, write) => {
    const b = write(model);
    const { images, scene } = await skpFileToScene(bytesSource(b), { name: 'psd.skp' });
    const lib = readSkpImages(b);
    for (const img of [images!, lib])
      expect([img.materials.map((m) => [m.folder, m.mime]).sort(), img.skipped, img.warnings]).toEqual([
        [['사진', 'image/jpeg'], ['잎', 'image/png']],
        2,
        [UNKNOWN(2)],
      ]);
    // 두 무늬(PNG·.jfif JPEG)를 장면에 넣는다 — PSD·TGA 재질은 평균색(무늬 없음)
    expect(scene.textures?.length).toBe(2);
  });
});
