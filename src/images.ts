/**
 * SketchUp 파일 안의 그림 꺼내기(동기, 의존성 없음). 2021 이후는 꾸러미(ZIP) 안 파일, 2020 이하는 객체 직렬화 안의 CDib 기록이다.
 * 조사 기록(docs/formats/skp.md)에서 표본으로 본 자리만 쓴다:
 *   meta/model_thumbnail.png(·meta/preview_thumbnail.png) 모형 미리보기,
 *   materials/<재질 폴더>/(material.xml 말고) 무늬 그림 jpg/png — 폴더에 그림이 여럿이면(PBR 그림 등) material.xml이 가리키는 것,
 *   thumbnails/<컴포넌트>.png 컴포넌트 미리보기,
 *   scene_thumbnails/<장면>.png 장면 미리보기.
 * 그림 자체만 돌려준다(화면의 견본·목록용, 무늬 재질 그림은 skpToScene의 textures로 넘기면 3D에 입힌다).
 *
 * 2020 이하(src/mfcmodel.ts가 읽으며 모은 자리): 모형 미리보기, 재질 무늬(폴더 = 재질 열쇠), 컴포넌트 미리보기(CThumbnail),
 * 2020 장면 미리보기. 날 Windows DIB(아주 옛 파일)는 BMP 파일 머리를 붙여 브라우저가 그릴 수 있게 한다.
 *
 * 그림 꼴은 이름이 아니라 첫 바이트(PNG·JPEG·GIF·BMP·WebP 표지)로 가린다. 브라우저가 못 그리는 꼴은 건너뛴다(520차부터 무압축 TIFF는 PNG로 바꿔 넣는다 — tiffToPng).
 * 개수·한 장 크기·전체 크기 한도는 선택으로 줄 때만 건다(풀기 전에 중앙 목록의 크기로 거른다). 521차: 기본 한도(600장·한 장 8 MiB·모두 64 MiB)를 뺐다 —
 * 사용자 정책(oom.ts 머리: 파일 크기로 거절하거나 자르지 않고 기기가 못 잡으면 메모리 부족으로 안내)과 부딪쳤고, 실제 164.6 MB 모형의 23 MB JPEG 무늬(3,543×4,700)를
 * 건너뛰어 그 재질 면이 평균색이었다. 한도는 압축 바이트라 푼 화소와도 맞지 않았다(4,096² JPEG 3 MB는 들어감). 그림 바이트는 파일에서 꺼낸 것이고,
 * 푼 크기는 화면이 기기 한도로 줄인다(코어 decodeTexture·textureSides — 풀지 못한 무늬는 평균색). 꾸러미 항목을 읽다 던지면(메모리 등) 그 그림만 건너뛰고 경고한다.
 * 522차: 건너뛴 그림 경고는 까닭별 글(warnSkipped — 모르는 꼴 · 읽지 못함(잘린 항목·읽다 던짐) · 선택 한도). 전에는 한 글 「너무 크거나 많거나 모르는 꼴이라」라
 * 521차 뒤 앱(한도를 주지 않음)에서는 닿지 않는 까닭(크거나 많음)을 말하고, 실제 까닭인 읽지 못함은 말하지 않았다.
 * 526차: 2021+ 재질 폴더의 그림 후보는 이름 끝(IMAGE_EXT)으로 고르지만, material.xml이 무늬로 가리킨 파일은 이름 끝과 상관없이 읽는다(PSD 무늬 등 —
 * 꼴은 위처럼 첫 바이트로, 모르면 「모르는 꼴」 경고). 전에는 2021+만 그 무늬를 말없이 빼(경고·건너뜀 수 없이 평균색) 2020 이하(모은 자리를 모두 꺼냄)와 달랐다.
 */

import { readSkpHeader } from './header';
import { parseMaterialPbr, parseMaterialXml, pbrFiles, type SkpMaterialInfo, type SkpPbrRole } from './materials';
import type { MfcImageRef } from './mfcstate';
import { mfcImageRefs } from './mfcmodel';
import { findSkpZipItems, runZipReads, zipSizeHint, type ZipItem, type ZipReads } from './zip';
import { pngImage } from './app/skpwrite';

export interface SkpImage {
  /** 꾸러미 안 경로 */
  path: string;
  /** 표시 이름(파일 이름에서 확장자를 뺀 것, 무늬는 파일 이름) */
  name: string;
  /** image/png · image/jpeg · image/gif · image/bmp · image/webp */
  mime: string;
  bytes: Uint8Array;
}

export interface SkpImages {
  /** 모형 미리보기(meta/model_thumbnail.png, 없으면 meta/preview_thumbnail.png) */
  model?: SkpImage;
  /**
   * 재질 무늬 그림(폴더 = model.dat의 재질 이름 = meta.materialStats[].folder) — 폴더마다 하나(material.xml이 가리키는 것, 없으면 첫 그림).
   * 색 무늬 없는 PBR 재질은 PBR 그림이 아닌 그림(재질 미리보기)이고, 폴더 그림이 모두 PBR 그림이면 그 폴더는 없다(57차)
   */
  materials: (SkpImage & { folder: string })[];
  /** 컴포넌트 미리보기(name = 파일 이름 = 컴포넌트 정의 이름으로 보임) */
  components: SkpImage[];
  /** 장면 미리보기(name = 장면 이름으로 보임). 장면 카메라는 아직 읽지 못한다 */
  scenes: SkpImage[];
  /** 건너뛴 그림 수(모르는 꼴·읽지 못함·선택 한도 — 경고는 까닭별 글, 522차) */
  skipped: number;
  warnings: string[];
  /**
   * 무늬 재질의 PBR 그림(material.xml <mat:pbrMR>에서 켠 법선·거칠기·금속 그림 — 55차, 가림 그림 — 108차). 2021+ 꾸러미에서 무늬(색 그림)가 있는 재질(56차부터 색 무늬 없이 그림 한 장 크기가 있는 재질도, 57차부터 그림이 하나뿐인 재질 폴더도)만, 다른 그림을 다 넣은 뒤
   * 남은 한도 안에서(가림만 맡는 그림은 법선·거칠기·금속 그림을 다 넣은 뒤 — 108차). 그림 하나가 여러 쓰임이면 roles가 여럿. 없으면 칸이 없다(앱 워커는 화면에 넘기기 전에 이 칸을 뗀다 — 바이트는 장면 무늬가 든다).
   * skpFileToScene(앱 워커)은 61차부터 모형을 읽은 뒤 모형이 쓰는 재질(면 앞·뒤, 그룹·컴포넌트)의 PBR 그림만 꺼낸다(readSkpImages는 모두)
   */
  pbr?: (SkpImage & { folder: string; roles: SkpPbrRole[] })[];
  /** 한도로 넣지 못한 PBR 그림 수(경고 없이 — PBR 그림이 없으면 그 재질은 색 무늬만 그린다) */
  pbrSkipped?: number;
}

export interface SkpImageOptions {
  /** 그림 수 한도(모든 종류 합 — 주지 않으면 없음, 521차) */
  maxCount?: number;
  /** 한 장 크기 한도(풀었을 때 바이트 — 주지 않으면 없음, 521차) */
  maxBytesEach?: number;
  /** 전체 크기 한도(풀었을 때 바이트 — 주지 않으면 없음, 521차) */
  maxTotalBytes?: number;
  /**
   * 진행(0~1). 2020 이하는 그림 자리를 찾으려고 모형 전체를 읽으므로 오래 걸린다(그 모형은 바로 이어 부르는
   * skpToScene이 다시 읽지 않고 쓴다). 2021+ 꾸러미는 부르지 않는다
   */
  onProgress?: (fraction: number) => void;
}

/** 첫 바이트로 그림 꼴 가리기(모르면 null) */
export function imageMime(b: Uint8Array): string | null {
  if (b.length >= 8 && b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4e && b[3] === 0x47) return 'image/png';
  if (b.length >= 3 && b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return 'image/jpeg';
  if (b.length >= 6 && b[0] === 0x47 && b[1] === 0x49 && b[2] === 0x46 && b[3] === 0x38) return 'image/gif';
  if (b.length >= 2 && b[0] === 0x42 && b[1] === 0x4d) return 'image/bmp';
  if (b.length >= 12 && b[0] === 0x52 && b[1] === 0x49 && b[2] === 0x46 && b[3] === 0x46 && b[8] === 0x57 && b[9] === 0x45 && b[10] === 0x42 && b[11] === 0x50)
    return 'image/webp';
  return null;
}

const IMAGE_EXT = /\.(png|jpe?g|gif|bmp|webp|tiff?|tga)$/i;
/** material.xml이 꾸러미 뿌리 꼴 경로로 그림을 가리키는지(77차 — 다른 재질 폴더의 그림을 함께 쓰는 재질, materials.ts SkpMaterialTexture.path) */
const SHARED_IMAGE = /\bpath="materials[\\/]/;

function stem(file: string): string {
  return file.replace(/\.[^./]+$/, '');
}

/**
 * 날 DIB(BITMAPINFOHEADER + 색 표 + 화소) → BMP 파일(14바이트 파일 머리를 붙인다). 머리를 모르면 null.
 * 화소 시작 = 파일 머리 + 정보 머리 + (BI_BITFIELDS 40바이트 머리면 가면 12바이트) + 색 표.
 */
export function dibToBmp(dib: Uint8Array): Uint8Array | null {
  if (dib.length < 40) return null;
  const dv = new DataView(dib.buffer, dib.byteOffset, dib.byteLength);
  const headerSize = dv.getUint32(0, true);
  const bits = dv.getUint16(14, true);
  const compression = dv.getUint32(16, true);
  const used = dv.getUint32(32, true);
  if (headerSize < 40 || headerSize > dib.length || ![1, 4, 8, 16, 24, 32].includes(bits)) return null;
  const palette = 4 * (used || (bits <= 8 ? 1 << bits : 0));
  const masks = compression === 3 && headerSize === 40 ? 12 : 0;
  const offset = 14 + headerSize + masks + palette;
  if (offset > 14 + dib.length) return null;
  const out = new Uint8Array(14 + dib.length);
  const ov = new DataView(out.buffer);
  out[0] = 0x42;
  out[1] = 0x4d;
  ov.setUint32(2, out.length, true);
  ov.setUint32(10, offset, true);
  out.set(dib, 14);
  return out;
}

/**
 * TIFF 무늬 → PNG(520차 — 브라우저는 TIFF를 그리지 못해 이 무늬를 건너뛰고 평균색으로 칠했다. SketchUp은 TIFF 그림을 들여와 무늬로 쓴다:
 * 도움말 "Importing and Exporting Image Files"의 표에서 TIFF는 들여오기·내보내기 모두 됨). 읽는 꼴은 무압축(Compression 1)·띠(strip) 나눔·
 * 한 화소의 표본이 잇닿은 꼴(PlanarConfiguration 1)·표본 8비트·흑백(PhotometricInterpretation 0·1 — 표본 1, 알파면 2)·RGB(2 — 표본 3, 알파면 4)뿐이고
 * 다른 꼴(LZW·Deflate 등 압축, 타일, 8비트가 아닌 표본, 팔레트·CMYK)은 null — 예전처럼 건너뛴다(장면 경고).
 * 덧 표본(알파)은 ExtraSamples가 2(곱하지 않은 알파)면 그대로, 1(곱한 알파)·0(정하지 않음)·없음이면 곱한 알파로 보고 색을 나눈다 —
 * libtiff(tif_getimage.c TIFFRGBAImageBegin)가 정하지 않은 덧 표본을 표본이 셋보다 많을 때 곱한 알파로 보는 것을 따랐다(알파 0·255 화소는 어느 쪽이든 같다)
 */
export function tiffToPng(b: Uint8Array): Uint8Array | null {
  if (b.length < 8) return null;
  const le = b[0] === 0x49 && b[1] === 0x49;
  if (!le && !(b[0] === 0x4d && b[1] === 0x4d)) return null;
  const dv = new DataView(b.buffer, b.byteOffset, b.byteLength);
  if (dv.getUint16(2, le) !== 42) return null;
  const ifd = dv.getUint32(4, le);
  if (ifd + 2 > b.length) return null;
  const n = dv.getUint16(ifd, le);
  if (ifd + 2 + 12 * n > b.length) return null;
  /** 꼬리표 값(SHORT·LONG 목록 — 네 바이트 안이면 그 자리, 넘으면 가리키는 곳) */
  const tags = new Map<number, number[]>();
  for (let i = 0; i < n; i++) {
    const e = ifd + 2 + 12 * i;
    const type = dv.getUint16(e + 2, le);
    const count = dv.getUint32(e + 4, le);
    const size = type === 3 ? 2 : type === 4 ? 4 : 0;
    if (!size) continue;
    const at = size * count <= 4 ? e + 8 : dv.getUint32(e + 8, le);
    if (at + size * count > b.length) return null;
    const v: number[] = [];
    for (let k = 0; k < count; k++) v.push(size === 2 ? dv.getUint16(at + 2 * k, le) : dv.getUint32(at + 4 * k, le));
    tags.set(dv.getUint16(e, le), v);
  }
  const one = (tag: number, def: number): number => tags.get(tag)?.[0] ?? def;
  const w = one(256, 0);
  const h = one(257, 0);
  const spp = one(277, 1);
  const photo = one(262, -1);
  const gray = photo === 0 || photo === 1;
  const color = gray ? 1 : photo === 2 ? 3 : 0;
  const offsets = tags.get(273);
  if (!(w > 0 && h > 0) || !color || (spp !== color && spp !== color + 1) || one(259, 1) !== 1 || (spp > 1 && one(284, 1) !== 1)) return null;
  // 무압축 화소는 파일 안에 다 있어야 한다(깨진 머리의 큰 너비·높이로 큰 배열을 잡지 않게 먼저 본다)
  // BitsPerSample이 없으면 1비트(기본값)라 건너뛴다
  if (one(339, 1) !== 1 || !tags.get(258)?.every((bits) => bits === 8) || !offsets || w * h * spp > b.length) return null;
  const rps = Math.min(h, one(278, h) || h);
  if (offsets.length < Math.ceil(h / rps)) return null;
  const premul = spp > color && one(338, 0) !== 2;
  const raw = new Uint8Array(h * (1 + w * spp));
  for (let y = 0; y < h; y++) {
    const strip = Math.floor(y / rps);
    const src = offsets[strip]! + (y - strip * rps) * w * spp;
    if (src + w * spp > b.length) return null;
    const row = y * (1 + w * spp) + 1;
    for (let x = 0; x < w; x++) {
      const s = src + x * spp;
      const d = row + x * spp;
      const a = spp > color ? b[s + color]! : 255;
      for (let c = 0; c < color; c++) {
        let v = b[s + c]!;
        if (photo === 0) v = 255 - v;
        if (premul) v = a ? Math.min(255, Math.round((v * 255) / a)) : 0;
        raw[d + c] = v;
      }
      if (spp > color) raw[d + color] = a;
    }
  }
  return pngImage(w, h, ((gray ? 0 : 2) + (spp > color ? 4 : 0)) as 0 | 2 | 4 | 6, raw);
}

/** 그림을 건너뛴 까닭(522차): 모르는 꼴 · 읽지 못함(파일 끝을 넘는 자리·잘린 꾸러미 항목·읽다 던짐 — 깨진 압축·메모리) · 선택 한도(개수·크기) */
type SkipWhy = 'unknown' | 'unread' | 'limit';
type SkipCounts = Record<SkipWhy, number>;
const noSkips = (): SkipCounts => ({ unknown: 0, unread: 0, limit: 0 });

/** 건너뛴 그림 경고 — 닿은 까닭만 그 글로(522차). 앱은 한도를 주지 않아 앞 둘만 닿는다 */
function warnSkipped(out: SkpImages, why: SkipCounts): void {
  if (why.unknown) out.warnings.push(`그림 ${why.unknown.toLocaleString('en-US')}개는 모르는 꼴이라 건너뛰었습니다`);
  if (why.unread) out.warnings.push(`그림 ${why.unread.toLocaleString('en-US')}개는 읽지 못해 건너뛰었습니다(파일이 잘렸거나 깨졌거나 메모리가 모자랄 수 있습니다)`);
  if (why.limit) out.warnings.push(`그림 ${why.limit.toLocaleString('en-US')}개는 개수·크기 한도를 넘어 건너뛰었습니다`);
}

/** 2020 이하: 모은 그림 자리 → 그림(한도·꼴 거르기는 꾸러미와 같다) */
function mfcImages(bytes: Uint8Array, refs: readonly MfcImageRef[], out: SkpImages, maxCount: number, maxEach: number, maxTotal: number): SkpImages {
  const order: Record<MfcImageRef['kind'], number> = { model: 0, scene: 1, material: 2, component: 3 };
  const seenFolders = new Set<string>();
  const why = noSkips();
  const skip = (reason: SkipWhy): void => {
    out.skipped++;
    why[reason]++;
  };
  let count = 0;
  let total = 0;
  for (const ref of [...refs].sort((a, b) => order[a.kind] - order[b.kind])) {
    if (ref.kind === 'model' && out.model) continue;
    if (ref.kind === 'material' && (ref.folder === undefined || seenFolders.has(ref.folder))) continue;
    const size = ref.end - ref.start;
    if (ref.end > bytes.length) {
      skip('unread');
      continue;
    }
    if (count >= maxCount || size > maxEach || total + size > maxTotal) {
      skip('limit');
      continue;
    }
    const raw = bytes.subarray(ref.start, ref.end);
    let data: Uint8Array | null = imageMime(raw) ? raw.slice() : null;
    if (!data && (ref.dib || raw[0] === 40)) data = dibToBmp(raw);
    if (!data) data = tiffToPng(raw);
    const mime = data && imageMime(data);
    if (!data || !mime) {
      skip('unknown');
      continue;
    }
    count++;
    total += data.length;
    const path = ref.path ?? `${ref.kind}/${ref.name}`;
    const img: SkpImage = { path, name: ref.name, mime, bytes: data };
    if (ref.kind === 'model') out.model = img;
    else if (ref.kind === 'material') {
      seenFolders.add(ref.folder!);
      out.materials.push({ ...img, folder: ref.folder! });
    } else if (ref.kind === 'component') out.components.push(img);
    else out.scenes.push(img);
  }
  warnSkipped(out, why);
  return out;
}

/** 파일 안 그림을 꺼낸다. SketchUp 파일이 아니면 빈 결과 */
export function readSkpImages(bytes: Uint8Array, opts: SkpImageOptions = {}): SkpImages {
  const out: SkpImages = { materials: [], components: [], scenes: [], skipped: 0, warnings: [] };
  const header = readSkpHeader(bytes);
  if (!header) return out;
  if (header.container === 'mfc')
    return mfcImages(
      bytes,
      mfcImageRefs(bytes, header, opts.onProgress),
      out,
      opts.maxCount ?? Infinity,
      opts.maxBytesEach ?? Infinity,
      opts.maxTotalBytes ?? Infinity,
    );
  const found = findSkpZipItems(bytes, header.bodyOffset);
  const dir = found.items;
  if (!dir) return out;
  return runZipReads(zipImageReads(dir, opts, out), bytes);
}

type ImageKind = 'model' | 'preview' | 'material' | 'component' | 'scene' | 'pbr';

/** 꺼낼 그림 하나. rank: 같은 종류 안의 차례(작은 것이 먼저 — PBR 그림만 쓴다) */
interface ImageWant {
  item: ZipItem;
  kind: ImageKind;
  name: string;
  folder?: string;
  roles?: SkpPbrRole[];
  rank?: number;
}

/** 그림 한도(선택의 기본값을 채운 것) */
interface ImageLimits {
  maxCount: number;
  maxEach: number;
  maxTotal: number;
}

/**
 * 뒤로 미룬 PBR 그림 꺼내기(61차 — zipImageReads의 deferPbr가 받는다): PBR 그림 후보(넣을 차례 — 색 무늬 없는 재질의 그림이 먼저)와
 * 그 앞 그림까지 넣은 수·바이트(같은 한도를 이어 건다). pbrImageReads로 이어 꺼낸다
 */
export interface SkpPbrReads {
  readonly want: readonly ImageWant[];
  readonly count: number;
  readonly total: number;
  readonly limits: ImageLimits;
}

/**
 * 이 그림을 넣으면 한도를 넘는지(꾸러미 목록의 크기로 — 받은 바이트의 크기는 받은 뒤 다시 본다).
 * 363차: 목록 크기는 zipSizeHint로 — 형식상 나올 수 없는 깨진 크기 칸이면 압축 크기로 어림(전에는 그 값만 보고 멀쩡한 무늬를 건너뛰었다)
 */
const overLimit = (w: ImageWant, count: number, total: number, l: ImageLimits): boolean => {
  const size = zipSizeHint(w.item);
  return count >= l.maxCount || size > l.maxEach || w.item.compressedSize > l.maxEach || total + size > l.maxTotal || !!w.item.truncated;
};

/**
 * 미리 읽기 차례 어림(48차): 그림마다 목록의 크기만큼 받는다고 보고 readWants와 같은 한도를 건다.
 * 재질 그림으로 이미 바란 항목을 다른 재질이 또 바라면 readWants처럼 다시 세지 않는다(77차)
 */
function planWants(wants: readonly ImageWant[], count: number, total: number, model: boolean, l: ImageLimits): ZipItem[] {
  const list: ZipItem[] = [];
  const material = new Set<ZipItem>();
  let n = count;
  let sum = total;
  for (const w of wants) {
    if (w.kind === 'material') {
      if (material.has(w.item)) continue;
      material.add(w.item);
    }
    if ((w.kind === 'preview' && model) || overLimit(w, n, sum, l)) continue;
    list.push(w.item);
    n++;
    sum += zipSizeHint(w.item);
    if (w.kind === 'model' || w.kind === 'preview') model = true;
  }
  return list;
}

/**
 * 그림을 차례대로 꺼내 out에 넣는다(한도·꼴 거르기). count·total은 앞서 넣은 그림 수·바이트, 넣은 뒤의 값을 돌려준다.
 * 재질 그림으로 이미 바란 항목을 다른 재질이 또 바라면(77차 — 다른 재질 폴더의 그림을 함께 쓰는 재질) 다시 읽지 않는다: 꺼냈으면 같은 바이트를 그 재질 폴더로 넣고
 * (수·바이트 한도에 다시 세지 않는다), 건너뛰었으면 그 재질도 그림 없이 둔다(건너뜀 수에 다시 세지 않는다)
 */
function* readWants(
  wants: readonly ImageWant[],
  count: number,
  total: number,
  l: ImageLimits,
  out: SkpImages,
  why: SkipCounts = noSkips(),
): Generator<ZipItem, { count: number; total: number }, Uint8Array> {
  /** 재질 그림으로 바란 항목 → 꺼낸 그림(건너뛰었으면 null) */
  const got = new Map<ZipItem, SkpImage | null>();
  for (const w of wants) {
    if (w.kind === 'preview' && out.model) continue;
    if (w.kind === 'material' && got.has(w.item)) {
      const again = got.get(w.item);
      if (again) out.materials.push({ ...again, name: w.name, folder: w.folder! });
      continue;
    }
    // PBR 그림은 건너뛰어도 경고·건너뜀 수에 넣지 않는다(예전 그림·경고가 그대로 — 따로 센다). 522차: 그 밖은 까닭별로 센다(경고 글)
    const miss = (reason: SkipWhy): void => {
      if (w.kind === 'pbr') out.pbrSkipped = (out.pbrSkipped ?? 0) + 1;
      else {
        out.skipped++;
        why[reason]++;
      }
      if (w.kind === 'material') got.set(w.item, null);
    };
    if (overLimit(w, count, total, l)) {
      // 잘린 항목(파일 끝을 넘음)은 한도와 상관없이 읽을 수 없다
      miss(w.item.truncated ? 'unread' : 'limit');
      continue;
    }
    let data: Uint8Array;
    try {
      data = yield w.item;
    } catch {
      miss('unread');
      continue;
    }
    let mime = imageMime(data);
    // 520차: 브라우저가 못 그리는 무압축 TIFF는 PNG로 바꿔 넣는다(한도는 바꾼 바이트로 센다)
    const png = mime ? null : tiffToPng(data);
    if (png) {
      data = png;
      mime = 'image/png';
    }
    if (!mime || data.length > l.maxEach) {
      miss(mime ? 'limit' : 'unknown');
      continue;
    }
    count++;
    total += data.length;
    const img: SkpImage = { path: w.item.name, name: w.name, mime, bytes: data };
    if (w.kind === 'model' || w.kind === 'preview') out.model = img;
    else if (w.kind === 'pbr') (out.pbr ??= []).push({ ...img, folder: w.folder!, roles: w.roles! });
    else if (w.kind === 'material') {
      out.materials.push({ ...img, folder: w.folder! });
      got.set(w.item, img);
    }
    else if (w.kind === 'component') out.components.push(img);
    else out.scenes.push(img);
  }
  return { count, total };
}

/**
 * 2021+ 꾸러미 목록에서 그림을 꺼낸다(readSkpImages의 꾸러미 쪽). 항목 내용은 내어(yield) 받는다 — 파일 전체 바이트로도(runZipReads),
 * 필요한 자리만 읽는 곳으로도(src/range.ts) 같은 차례·같은 결과로 돈다.
 * plan을 주면 곧 내어 받을 항목 차례를 미리 알린다(48차 — 자리만 읽는 곳이 읽기를 앞질러 보내 둔다). 알린 차례는 어림이라(그림을 받아 봐야 아는
 * 한도·꼴은 그림 머리의 크기로 어림한다) 실제로 내어 받는 차례와 다를 수 있고, 그래도 결과는 같다.
 * deferPbr를 주면(61차 — skpFileToScene) PBR 그림(맨 뒤 차례)은 꺼내지 않고 그 후보와 한도 상태를 넘긴다 — 모형을 읽은 뒤 쓰는 재질의 것만
 * pbrImageReads로 꺼낸다. 다른 그림·경고는 같다(PBR 그림은 경고·건너뜀 수에 들지 않는다)
 */
export function* zipImageReads(
  dir: readonly ZipItem[],
  opts: SkpImageOptions = {},
  out: SkpImages = { materials: [], components: [], scenes: [], skipped: 0, warnings: [] },
  plan?: (items: readonly ZipItem[]) => void,
  deferPbr?: (later: SkpPbrReads) => void,
): ZipReads<SkpImages> {
  const limits: ImageLimits = {
    maxCount: opts.maxCount ?? Infinity,
    maxEach: opts.maxBytesEach ?? Infinity,
    maxTotal: opts.maxTotalBytes ?? Infinity,
  };
  const want: ImageWant[] = [];
  /** 재질 폴더 → 그림 후보(꾸러미 차례)·이름 끝이 그림 꼴 목록 밖인 파일(526차 — material.xml이 가리킬 때만)·material.xml */
  const folders = new Map<string, { images: ZipItem[]; others?: ZipItem[]; xml?: ZipItem }>();
  for (const item of dir) {
    const n = item.name;
    if (n === 'meta/model_thumbnail.png') want.push({ item, kind: 'model', name: '모형 미리보기' });
    else if (n === 'meta/preview_thumbnail.png') want.push({ item, kind: 'preview', name: '모형 미리보기' });
    else {
      let m = /^materials\/(.+)\/([^/]+)$/.exec(n);
      if (m) {
        const folder = m[1]!;
        const file = m[2]!;
        let f = folders.get(folder);
        if (!f) folders.set(folder, (f = { images: [] }));
        if (file === 'material.xml') f.xml = item;
        else if (IMAGE_EXT.test(file)) f.images.push(item);
        else (f.others ??= []).push(item);
        continue;
      }
      m = /^thumbnails\/([^/]+)$/.exec(n);
      if (m && IMAGE_EXT.test(m[1]!)) {
        want.push({ item, kind: 'component', name: stem(m[1]!) });
        continue;
      }
      m = /^scene_thumbnails\/([^/]+)$/.exec(n);
      if (m && IMAGE_EXT.test(m[1]!)) want.push({ item, kind: 'scene', name: stem(m[1]!) });
    }
  }
  // 재질 폴더마다 그림 하나: 여럿이면 material.xml의 무늬 그림 이름과 같은 것.
  // 57차: 그림이 하나뿐인 폴더도 material.xml을 읽는다 — 그 그림이 PBR 그림(색 무늬 없는 재질의 법선 그림, 색 무늬와 같은 파일을 쓰는 거칠기 그림 등)일 수 있다
  // 77차: 그림이 없는 폴더도 읽는다 — 2021+ 꾸러미는 여러 재질이 같은 그림을 쓰면 그림을 한 재질 폴더에만 두고, 다른 재질의 material.xml은
  // 꾸러미 뿌리 꼴 경로(materials/<폴더>/<그림>)로 그 그림을 가리킨다(그 재질 폴더는 비었거나 미리보기 thumbnail.jpg·PBR 그림만 있음)
  // 537차: material.xml은 크기와 상관없이 읽는다(장면 쪽 재질 읽기 packageReads와 같게). 전에는 1 MiB 이상이면 읽지 않아 무늬 그림을 몰랐다 — 실제 파일의
  // Enscape 재질(속성 사전에 그림을 base64로 넣어 1.96·2.27 MB)이 다른 폴더 그림을 가리키는데 자기 폴더의 미리보기 thumbnail.jpg를 무늬로 입었다.
  // 지키는 것도 없었다: 같은 항목을 장면 쪽이 바로 뒤에 크기를 보지 않고 읽는다
  const text = new TextDecoder('utf-8');
  plan?.([...folders.values()].flatMap((f) => (f.xml ? [f.xml] : [])));
  const fileOf = (it: ZipItem): string => it.name.slice(it.name.lastIndexOf('/') + 1);
  /** 재질 폴더의 그림 항목(꾸러미 경로 → 항목) — material.xml이 다른 폴더의 그림을 가리킬 때 */
  const imageAt = new Map<string, ZipItem>();
  for (const f of folders.values()) for (const it of [...f.images, ...(f.others ?? [])]) imageAt.set(it.name, it);
  for (const [folder, f] of folders) {
    const xml = f.xml;
    if (!f.images.length && !xml) continue;
    let pick: ZipItem | undefined = f.images[0];
    let info: SkpMaterialInfo | null = null;
    if (xml)
      try {
        const s = text.decode(yield xml);
        // 그림이 하나뿐이면 PBR 그림 파일이 있거나 다른 폴더 그림을 가리킬 때만 재질 정보를 다 푼다(고를 그림이 하나라 무늬 그림 이름이 필요 없다 —
        // 2025+ 재질은 거의 모두 꺼진 PBR 꼬리표를 둔다). 그림이 없는 폴더는 다른 폴더 그림을 가리킬 때만
        const shared = SHARED_IMAGE.test(s);
        // 526차: 이름 끝이 목록 밖인 파일이 있으면 그 파일이 무늬인지 보려고 푼다
        if (f.images.length > 1 || shared || f.others || (f.images.length === 1 && pbrFiles(parseMaterialPbr(s)).length)) info = parseMaterialXml(s);
        const file = info?.texture?.file;
        const at = info?.texture?.path ? imageAt.get(info.texture.path) : undefined;
        const hit = at ?? (file ? [...f.images, ...(f.others ?? [])].find((it) => fileOf(it) === file) : undefined);
        if (hit) pick = hit;
        else if (info?.pbr) {
          // 56차: 색 무늬 없는 PBR 재질의 견본은 PBR 그림(법선 그림 등)이 아닌 그림(재질 미리보기)으로.
          // 57차: 그런 그림이 없으면(폴더 그림이 모두 PBR 그림) 견본 그림을 두지 않는다 — 재질 목록은 재질 색을 보인다
          // 438차: 색 무늬를 가리켰는데 그 그림이 꾸러미에 없는 재질도 같다 — 전에는 꾸러미 차례 첫 그림이 법선·거칠기 그림이어도 색 무늬로 입혔다
          const maps = new Set(pbrFiles(info.pbr).map((x) => x[1]));
          pick = maps.size ? f.images.find((it) => !maps.has(fileOf(it))) : pick;
        }
      } catch {
        /* 첫 그림 */
      }
    if (pick) want.push({ item: pick, kind: 'material', name: fileOf(pick), folder });
    // 55차: 무늬(색 그림)가 있는 재질의 PBR 그림(법선·거칠기·금속, 108차부터 가림) — 무늬 좌표는 색 무늬와 같다. 56차: 색 무늬 없이 PBR 그림만 있는 재질도
    // 그림 한 장 크기(<mat:pbrMR xScale yScale> — pbr.tile)가 있으면 넣는다(장면이 그 크기로 무늬 좌표만 만든다). 그림 하나가 여러 쓰임이면 한 번만 읽는다
    if (info?.texture || info?.pbr?.tile) {
      const roles = new Map<ZipItem, SkpPbrRole[]>();
      for (const [role, file] of pbrFiles(info.pbr)) {
        const hit = f.images.find((it) => fileOf(it) === file);
        if (!hit) continue;
        const list = roles.get(hit);
        if (list) list.push(role);
        else roles.set(hit, [role]);
      }
      // 색 무늬 없는 재질의 PBR 그림이 먼저(rank 0 — 그 재질에는 이 그림이 유일한 결이다), 무늬 재질의 PBR 그림은 그다음.
      // 108차: 가림만 맡는 그림은 모든 법선·거칠기·금속 그림 뒤(rank 2·3 — 같은 차례로 색 무늬 없는 재질이 먼저). 가림은 간접광(주변광 몫)만 어둡게 해
      // 보이는 효과가 법선·거칠기·금속보다 작고, 맨 뒤라 한도가 모자라도 법선·거칠기·금속 그림의 차례·고름은 그대로다(가림 그림은 남은 한도만 쓴다). 다른 쓰임과 같은 그림은 그 쓰임의 차례
      for (const [item, r] of roles) {
        const aoOnly = r.length === 1 && r[0] === 'occlusion';
        want.push({ item, kind: 'pbr', name: fileOf(item), folder, roles: r, rank: (info.texture ? 1 : 0) + (aoOnly ? 2 : 0) });
      }
    }
  }
  // 한도 안에서 먼저 넣을 차례: 모형 → 장면 → 재질 → 컴포넌트 → PBR 그림(55차 — 예전 그림을 그대로 넣고 남은 한도만 쓴다)
  const order: Record<ImageKind, number> = { model: 0, preview: 1, scene: 2, material: 3, component: 4, pbr: 5 };
  want.sort((a, b) => order[a.kind] - order[b.kind] || (a.rank ?? 0) - (b.rank ?? 0));
  // 61차: PBR 그림을 미루면 그 앞 그림만 꺼낸다(PBR 그림은 맨 뒤 차례라 앞 그림의 차례·한도는 같다)
  const first = deferPbr ? want.filter((w) => w.kind !== 'pbr') : want;
  if (plan) plan(planWants(first, 0, 0, !!out.model, limits));
  const why = noSkips();
  const at = yield* readWants(first, 0, 0, limits, out, why);
  if (deferPbr) deferPbr({ want: want.filter((w) => w.kind === 'pbr'), count: at.count, total: at.total, limits });
  warnSkipped(out, why);
  return out;
}

/**
 * 미룬 PBR 그림 꺼내기(61차 — zipImageReads의 deferPbr로 받은 later): keep이 참인 재질 폴더의 그림만, 미루지 않았을 때와 같은 차례로
 * 앞 그림까지 넣은 수·바이트에서 같은 한도를 이어 건다. 고르지 않은 폴더의 그림은 읽지 않고 pbrSkipped에도 세지 않는다(한도는 꺼낸 그림만 쓴다).
 * 그림은 out.pbr에 더한다
 */
export function* pbrImageReads(later: SkpPbrReads, keep: (folder: string) => boolean, out: SkpImages, plan?: (items: readonly ZipItem[]) => void): ZipReads<SkpImages> {
  const wants = later.want.filter((w) => keep(w.folder!));
  if (plan) plan(planWants(wants, later.count, later.total, true, later.limits));
  yield* readWants(wants, later.count, later.total, later.limits, out);
  return out;
}
