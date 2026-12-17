import { inflateSync } from 'node:zlib';
import { describe, expect, it } from 'vitest';
import { readSkpImages, skpToScene } from '../src/index';
import { imageMime, tiffToPng } from '../src/images';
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
