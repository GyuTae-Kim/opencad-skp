/**
 * 363차: 꾸러미(ZIP) 중앙 목록의 원래 크기 칸이 형식상 나올 수 없는 값이면(저장 항목인데 압축 크기와 다름, DEFLATE 항목인데
 * 압축 바이트 × 1032 + 1024 초과 — 360차 내장 풀기 상한과 같은 규칙) 그림·스타일 한도 판정에 그 값을 믿지 않는다.
 * 전에는 크기 칸만 깨진 멀쩡한 무늬·스타일을 「너무 크다」며 건너뛰고 틀린 경고를 띄웠다. 한도 값·믿을 만한 크기의 거르기는 그대로.
 */
import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { readSkpImages, skpFileToScene, skpToScene } from '../src/index';
import { bytesSource } from '../src/range';
import { readZipDirectory, zipSizeHint, type ZipItem } from '../src/zip';
import { entities, i32, modelDat, nodeDeflate, pngRgb, skpFile, styleXml, utf8 } from './build';

const ROOT = join(__dirname, '..');
const tiny = pngRgb(2, 2, (x, y) => [x * 255, y * 255, 0]);

/** 중앙 목록에서 이름이 name인 항목의 원래 크기 칸(머리 46바이트의 24번째)을 v로 바꾼 사본 — 압축 바이트·지역 머리는 그대로 */
function withDirSize(bytes: Uint8Array, name: string, v: number): Uint8Array {
  const out = bytes.slice();
  const dv = new DataView(out.buffer);
  const want = utf8(name);
  for (let p = 0; p + 46 <= out.length; p++) {
    if (dv.getUint32(p, true) !== 0x02014b50) continue;
    if (dv.getUint16(p + 28, true) === want.length && want.every((b, i) => out[p + 46 + i] === b)) {
      dv.setUint32(p + 24, v, true);
      return out;
    }
  }
  throw new Error(`중앙 목록에 없음: ${name}`);
}

const item = (method: number, compressedSize: number, size: number): ZipItem => ({ name: 'x', method, compressedSize, size, localOffset: 0 });

describe('363차 꾸러미 목록의 깨진 원래 크기 칸', () => {
  it('(가) zipSizeHint: 형식상 나올 수 있는 크기는 그대로, 나올 수 없는 크기는 압축 크기(받을 바이트)로', () => {
    expect(zipSizeHint(item(0, 100, 100))).toBe(100);
    expect(zipSizeHint(item(0, 100, 0xfffffff0))).toBe(100);
    expect(zipSizeHint(item(0, 100, 0))).toBe(100);
    // DEFLATE: 1바이트로 많아야 258바이트(약 1032배) — 경계는 믿는다
    expect(zipSizeHint(item(8, 100, 100 * 1032 + 1024))).toBe(100 * 1032 + 1024);
    expect(zipSizeHint(item(8, 100, 100 * 1032 + 1025))).toBe(100);
    expect(zipSizeHint(item(8, 100, 5))).toBe(5);
    // 모르는 방식은 그대로(읽을 때 「지원하지 않는 ZIP 압축 방식」)
    expect(zipSizeHint(item(12, 100, 0xfffffff0))).toBe(0xfffffff0);
  });

  it('(나) 크기 칸만 깨진 그림(저장·DEFLATE)도 꺼내고, 믿을 만한 크기의 한도 거르기는 그대로', () => {
    const file = skpFile(modelDat({ root: entities(undefined, {}) }), {
      extra: [
        { name: 'thumbnails/Stored.png', data: tiny },
        { name: 'thumbnails/Packed.png', data: tiny, deflate: true },
      ],
    });
    const dir = readZipDirectory(file)!;
    const packed = dir.find((d) => d.name === 'thumbnails/Packed.png')!;
    expect(packed.method).toBe(8);
    // 한 장 한도: DEFLATE 경계보다 조금 작게 — 깨진 크기 칸(경계 + 1)은 넘고 실제 그림(수십 바이트)은 안
    const maxBytesEach = packed.compressedSize * 1032;
    const broken = withDirSize(withDirSize(file, 'thumbnails/Stored.png', 0xfffffff0), 'thumbnails/Packed.png', packed.compressedSize * 1032 + 1025);
    const img = readSkpImages(broken, { maxBytesEach });
    expect(img.components.map((c) => c.name).sort()).toEqual(['Packed', 'Stored']);
    expect(img.components.every((c) => c.mime === 'image/png')).toBe(true);
    expect(img.skipped).toBe(0);
    expect(img.warnings).toEqual([]);
    // 형식상 나올 수 있는 큰 크기(DEFLATE 경계)는 믿고 한 장 한도로 거른다 — 한도는 그대로
    const big = withDirSize(file, 'thumbnails/Packed.png', packed.compressedSize * 1032 + 1024);
    const limited = readSkpImages(big, { maxBytesEach });
    expect(limited.components.map((c) => c.name)).toEqual(['Stored']);
    expect(limited.skipped).toBe(1);
  });

  it('(다) 크기 칸만 깨진 style.xml도 읽는다 — 「너무 커서 건너뛰었습니다」 없이 정직한 파일과 같은 스타일', () => {
    const front = utf8(styleXml([[2002, 4, '-1']]));
    // 활성 스타일 'Style'을 가리키는 렌더링 레코드(root.test 꼴) — 앞면 색은 레코드에 없어 style.xml 2002(흰색)
    const model = (): Uint8Array => modelDat({ root: entities(undefined, {}), styles: { list: [[1, 'Style']], active: 1 }, rendering: [[0x733d, i32(1)]] });
    const file = skpFile(model(), {
      extra: [{ name: 'styles/Style/style.xml', data: front }],
    });
    const honest = skpToScene(file);
    const broken = skpToScene(withDirSize(file, 'styles/Style/style.xml', 0xfffffff0));
    expect((honest.meta as { style?: { front?: number[] } }).style?.front).toEqual([1, 1, 1]);
    expect(broken.warnings).toEqual(honest.warnings);
    expect((broken.warnings ?? []).some((w) => w.includes('너무 커서'))).toBe(false);
    expect((broken.meta as { style?: unknown }).style).toEqual((honest.meta as { style?: unknown }).style);
    // DEFLATE로 묶은 style.xml의 깨진 큰 크기 칸도 같다
    const packedFile = skpFile(model(), {
      extra: [{ name: 'styles/Style/style.xml', data: front, deflate: true }],
    });
    const n = nodeDeflate(front).length;
    const packed = skpToScene(withDirSize(packedFile, 'styles/Style/style.xml', n * 1032 + 1025));
    expect(packed.warnings).toEqual(honest.warnings);
    expect((packed.meta as { style?: unknown }).style).toEqual((honest.meta as { style?: unknown }).style);
  });

  it('(라) 재발 막기(소스 글): 그림·스타일 한도 판정은 목록 크기 칸을 바로 견주거나 더하지 않고 zipSizeHint로, 상한은 풀기 두 길과 같은 규칙', () => {
    const src = (f: string): string => readFileSync(join(ROOT, f), 'utf8');
    // `item.size >`·`it.size <=`·`total + w.item.size`·`sum += w.item.size` 꼴(풀기에 넘기는 expected 자리는 저마다 상한이 있어 뺀다)
    const raw = /(?:[<>]=?|\+=?)\s*[\w.]*\bitem\.size\b|\bit(?:em)?\.size\s*(?:[<>]=?|\+)/g;
    for (const f of ['src/images.ts', 'src/index.ts']) expect(src(f).match(raw) ?? [], f).toEqual([]);
    expect(/\* 1032 \+ 1024/.test(src('src/zip.ts'))).toBe(true);
  });
});

// 538차: 16 MiB를 넘는 style.xml은 「스타일 파일이 너무 커서 건너뛰었습니다」와 함께 통째로 버려 그 스타일(앞면 색·배경·모서리 등 style.xml 몫)이 빠졌다.
// 깨진 크기 칸은 위 zipSizeHint와 풀기의 상한이 이미 막고, 같은 워커의 material.xml은 크기와 상관없이 읽는다(537차) — 지키는 것이 없는 크기 한도였다.
// 실제 파일 훑기의 style.xml 2,509개는 가장 커도 5,966바이트다(워터마크 항목 5001을 쓴 표본은 없음 — 75차)
describe('538차 스타일 파일(style.xml)을 크기로 건너뛰지 않음', () => {
  it('16 MiB를 넘는 style.xml(저장 항목)도 읽어 앞면 색이 파일 값 — 라이브러리·앱 워커 길 모두, 「너무 커서」 경고 없음', async () => {
    const small = styleXml([[2002, 4, '-1']]);
    const big = small.replace('<styleDocument', `<!--${'QUFB'.repeat(1 << 22)}-->\n<styleDocument`);
    expect(big.length).toBeGreaterThan(16 * 1024 * 1024);
    const model = (): Uint8Array => modelDat({ root: entities(undefined, {}), styles: { list: [[1, 'Style']], active: 1 }, rendering: [[0x733d, i32(1)]] });
    const fileOf = (xml: string): Uint8Array => skpFile(model(), { extra: [{ name: 'styles/Style/style.xml', data: utf8(xml) }] });
    const honest = skpToScene(fileOf(small));
    const file = fileOf(big);
    const lib = skpToScene(file);
    const app = (await skpFileToScene(bytesSource(file), {})).scene;
    for (const s of [lib, app]) {
      expect((s.meta as { style?: { front?: number[] } }).style?.front).toEqual([1, 1, 1]);
      expect((s.meta as { style?: unknown }).style).toEqual((honest.meta as { style?: unknown }).style);
      expect(s.warnings ?? []).toEqual(honest.warnings ?? []);
    }
  });
});
