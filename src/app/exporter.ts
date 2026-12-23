/**
 * 그림 내보내기(DOM·캔버스): 3D 캔버스(코어 toBlob)에 화면의 덧그림(문자·치수 라벨, 줄자·각도기 선·글)을 합쳐 PNG로 만든다.
 * 2배 크기는 코어가 그릴 때 읽는 기기 화소 비율을 잠깐 2로 두고 그린다(코어 화소 비율 상한 2 안 — 코어에 내보내기 배율이 생기면 그것으로).
 * 투명 배경은 배경만 검정·흰색으로 바꿔 두 번 그려 차이 매트로 푼다(exportimage.ts unmatte). 하늘·땅 기울기 바탕(코어 setBackground)은
 * 테마와 상관없이 그려지므로 두 장을 찍는 동안 끄고 되돌린다(matteShots).
 * 저장(내려받기)·공유(Web Share, 파일을 받는 브라우저만)·인쇄(인쇄 전용 쪽에 그림 한 장)를 고르는 작은 창도 여기에 있다.
 */
import type { Viewer3d } from 'opencad-viewer3d';
import { gapStrip, pictureTints, type AnnotationLabels, type Placement } from './annotations';
import { h, icon } from './dom';
import { closeWatch, focusIfLost } from './kbd';
import { GAP_LINE_PX, exportFileName, exportSizes, frameCrop, labelBoxOrigin, labelOps, unmatte, type ExportSize, type LabelOp } from './exportimage';
import { bidiEdges, bidiText } from './filetext';
import type { Overlay } from './overlay';
import type { SkpDoc } from './doc';
import { pageStyle, paperSheet, scaleChoice, ScalePicker, shotScale, type PaperPlan } from './printscale';

export interface ExportOptions {
  /** 기기 화소 비율(2배는 MAX_EXPORT_RATIO) */
  ratio: number;
  transparent: boolean;
  /** 문자·치수·측정 덧그림을 넣는다(단면 기호 글은 꺼도 넣는다 — 519차, 기호 선분이 3D 그림에 있다) */
  overlays: boolean;
  /** 556차: 종횡비를 고정한 장면의 틀 안만(틀이 보일 때만 — 없으면 화면 그대로) */
  frame?: boolean;
}

/** 556차: 지금 보이는 장면 틀(555차 띠의 안쪽 — scenecam.ts paintSceneFrame이 카메라가 그 장면 그대로인 동안만 둔다)의 [높이 ÷ 화면 높이, 종횡비]. 없으면 null */
function sceneFrame(canvas: HTMLCanvasElement): [number, number] | null {
  const s = canvas.parentElement?.querySelector<HTMLElement>('.scene-frame')?.style;
  const f = s && ([Number.parseFloat(s.height) / 100, Number.parseFloat(s.aspectRatio)] as [number, number]);
  return f && f[0] > 0 && f[1] > 0 ? f : null;
}

export interface ExportContext {
  viewer: Viewer3d;
  overlay: Overlay | null;
  labels: AnnotationLabels | null;
  /** 3D 보기 테마(투명 배경 두 장은 이 base로 배경만 바꾼다) */
  base: 'dark' | 'light';
  /** 투명 배경을 그린 뒤 테마를 되돌린다 */
  restoreTheme: () => void;
  /** 561차(축척 인쇄): 지금 문서와, 미룬 라벨 가림 판정을 지금 카메라로 곧 하기 */
  doc?: SkpDoc | null;
  settle?: () => void;
}

/** 코어가 그릴 때 읽는 window.devicePixelRatio를 잠깐 바꾼다(끝나면 되돌린다) */
async function withPixelRatio<T>(ratio: number, run: () => Promise<T>): Promise<T> {
  const own = Object.getOwnPropertyDescriptor(window, 'devicePixelRatio');
  if (Math.abs((window.devicePixelRatio || 1) - ratio) < 1e-6) return run();
  try {
    Object.defineProperty(window, 'devicePixelRatio', { configurable: true, get: () => ratio });
  } catch {
    return run();
  }
  try {
    return await run();
  } finally {
    if (own) Object.defineProperty(window, 'devicePixelRatio', own);
    else delete (window as unknown as Record<string, unknown>).devicePixelRatio;
  }
}

async function blobPixels(b: Blob): Promise<ImageData> {
  const bmp = await createImageBitmap(b);
  const c = document.createElement('canvas');
  c.width = bmp.width;
  c.height = bmp.height;
  const ctx = c.getContext('2d')!;
  ctx.drawImage(bmp, 0, 0);
  bmp.close();
  return ctx.getImageData(0, 0, c.width, c.height);
}

/**
 * 투명 배경 두 장: 바탕만 검정·흰색으로 바꿔 찍는다. 하늘·땅 기울기 바탕(파일 스타일의 하늘·지면)은 테마 바탕 위에 그려져
 * 두 장에서 같으므로(불투명으로 남는다) 찍는 동안 끄고, 끝나면 바탕과 테마를 되돌린다.
 * 66차: 좌표축 대비(axisContrast — 화면의 파일 배경 테마)는 주지 않는다. 주면 코어가 검정·흰 바탕마다 축 색을 따로 고쳐 두 장의 축 색이 달라진다
 */
export async function matteShots<T>(ctx: Pick<ExportContext, 'viewer' | 'base' | 'restoreTheme'>, shoot: () => Promise<T>): Promise<[T, T]> {
  const v = ctx.viewer;
  const sky = v.background;
  try {
    if (sky) v.setBackground(null);
    v.setTheme({ base: ctx.base, background: '#000000' });
    const black = await shoot();
    v.setTheme({ base: ctx.base, background: '#ffffff' });
    const white = await shoot();
    return [black, white];
  } finally {
    if (sky) v.setBackground(sky);
    ctx.restoreTheme();
  }
}

/** 3D 캔버스 그림(불투명 또는 투명 배경) */
async function viewerCanvas(ctx: ExportContext, o: ExportOptions): Promise<HTMLCanvasElement> {
  const v = ctx.viewer;
  const shot = (): Promise<Blob> => withPixelRatio(o.ratio, () => v.toBlob('image/png'));
  const c = document.createElement('canvas');
  if (!o.transparent) {
    const bmp = await createImageBitmap(await shot());
    v.renderNow();
    c.width = bmp.width;
    c.height = bmp.height;
    c.getContext('2d')!.drawImage(bmp, 0, 0);
    bmp.close();
    return c;
  }
  const [black, white] = await matteShots(ctx, async () => blobPixels(await shot()));
  // 화면 캔버스를 지금 크기·테마로 다시 그린다(내보내려고 키운 화소 비율이 남지 않게)
  v.renderNow();
  c.width = black.width;
  c.height = black.height;
  const g = c.getContext('2d')!;
  const out = g.createImageData(c.width, c.height);
  unmatte(black.data, white.data, out.data);
  g.putImageData(out, 0, 0);
  return c;
}

/** 라벨 그리기(CSS 화소 명령을 scale배로) */
function drawLabels(g: CanvasRenderingContext2D, ops: readonly LabelOp[], scale: number): void {
  for (const op of ops) {
    g.save();
    g.scale(scale, scale);
    g.globalAlpha = op.alpha;
    g.font = op.font;
    g.textBaseline = 'top';
    const lineH = op.px * 1.2;
    // 515차: 라벨 글을 자르지 않아 줄 수가 파일 몫이다 — 펼침 인자(엔진 인자 수 한도, 405차) 대신 고리로
    let tw = 0;
    for (const l of op.lines) tw = Math.max(tw, g.measureText(l).width);
    const w = tw + 4;
    const hh = lineH * op.lines.length + 2;
    g.translate(op.x, op.y);
    if (op.angle) g.rotate((op.angle * Math.PI) / 180);
    const [ox, oy] = labelBoxOrigin(op.angle ? 'center' : op.align, w, hh);
    if (op.gap) {
      // 553차: 화면처럼 글 자리에서 치수선을 끊는다(.anno-label.is-cut::before)
      g.save();
      g.translate(ox + w / 2 + op.gap.x, oy + hh / 2 + op.gap.y);
      g.rotate((op.gap.angle * Math.PI) / 180);
      const { w: len, color, tint } = op.gap;
      if (tint) {
        // 554차: 선 옆 그림의 색으로. 비치는 자리가 있으면(투명 배경) 먼저 비운다 — 모두 불투명하면 덮기만 한다(비우면 기운 토막의 가장자리가 옅게 비친다)
        if (tint.some((t) => t.startsWith('rgba'))) {
          g.globalCompositeOperation = 'destination-out';
          g.fillRect(-len / 2, -GAP_LINE_PX / 2, len, GAP_LINE_PX);
          g.globalCompositeOperation = 'source-over';
        }
        const grad = g.createLinearGradient(-len / 2, 0, len / 2, 0);
        tint.forEach((t, i) => grad.addColorStop(i / (tint.length - 1), t));
        g.fillStyle = grad;
      } else g.fillStyle = color;
      g.fillRect(-len / 2, -GAP_LINE_PX / 2, len, GAP_LINE_PX);
      g.restore();
    }
    g.lineJoin = 'round';
    g.lineWidth = 3;
    g.strokeStyle = op.halo;
    g.fillStyle = op.color;
    op.lines.forEach((l, i) => {
      const y = oy + 1 + i * lineH + (lineH - op.px) / 2;
      g.strokeText(l, ox + 2, y);
      g.fillText(l, ox + 2, y);
    });
    g.restore();
  }
}

/**
 * SVG 덧그림(줄자·각도기 선·점, 치수 끝 표시)을 currentColor를 풀어 그림으로. only를 주면 그 고르개에 맞는 맨 위 묶음만
 * (글·치수 넣기를 끈 그림에도 치수선의 끝 표시는 넣는다 — 치수선은 3D 그림에 있으므로)
 */
async function drawOverlaySvg(g: CanvasRenderingContext2D, svg: SVGSVGElement, w: number, h: number, scale: number, only?: string): Promise<void> {
  await drawSvgText(g, overlayText(svg, w, h, only), w, h, scale);
}

/** 덧그림의 지금 모습(SVG 글). 그릴 것이 없으면 null */
function overlayText(svg: SVGSVGElement, w: number, h: number, only?: string): string | null {
  if (!svg.childElementCount) return null;
  if (only && !svg.querySelector(`:scope > ${only}`)) return null;
  const clone = svg.cloneNode(true) as SVGSVGElement;
  const src = [svg, ...svg.querySelectorAll('*')];
  const dst = [clone, ...clone.querySelectorAll('*')];
  src.forEach((el, i) => {
    const d = dst[i];
    if (!d) return;
    const color = getComputedStyle(el).color;
    for (const a of ['stroke', 'fill']) if (d.getAttribute(a) === 'currentColor') d.setAttribute(a, color);
    if (getComputedStyle(el).display === 'none') d.setAttribute('display', 'none');
  });
  if (only) for (const c of [...clone.children]) if (!c.matches(only)) c.remove();
  clone.setAttribute('xmlns', 'http://www.w3.org/2000/svg');
  clone.setAttribute('width', String(w));
  clone.setAttribute('height', String(h));
  return new XMLSerializer().serializeToString(clone);
}

async function drawSvgText(g: CanvasRenderingContext2D, text: string | null, w: number, h: number, scale: number): Promise<void> {
  if (!text) return;
  const url = URL.createObjectURL(new Blob([text], { type: 'image/svg+xml' }));
  try {
    const img = new Image();
    img.decoding = 'async';
    img.src = url;
    await img.decode();
    g.drawImage(img, 0, 0, w * scale, h * scale);
  } finally {
    URL.revokeObjectURL(url);
  }
}

/** 측정 글(DOM 상자: 바탕·테두리·글)을 화면 자리 그대로 */
function drawMeasureBoxes(g: CanvasRenderingContext2D, layer: HTMLElement, host: DOMRect, scale: number): void {
  for (const draw of measureBoxes(layer, host)) draw(g, scale);
}

/** 측정 글 상자마다 지금 자리·모양을 읽어 둔 그리기 */
function measureBoxes(layer: HTMLElement, host: DOMRect): ((g: CanvasRenderingContext2D, scale: number) => void)[] {
  const out: ((g: CanvasRenderingContext2D, scale: number) => void)[] = [];
  for (const el of layer.querySelectorAll<HTMLElement>('.measure-label, .measure-tip')) {
    const cs = getComputedStyle(el);
    if (cs.display === 'none' || cs.visibility === 'hidden' || !el.textContent) continue;
    const r = el.getBoundingClientRect();
    if (!r.width || !r.height) continue;
    const x = r.left - host.left;
    const y = r.top - host.top;
    const [fill, stroke, color, font, text] = [cs.backgroundColor, cs.borderTopColor, cs.color, `${cs.fontWeight} ${cs.fontSize} ${cs.fontFamily}`, el.textContent];
    const [round, pad] = [parseFloat(cs.borderTopLeftRadius) || 0, parseFloat(cs.paddingLeft) || 0];
    out.push((g, scale) => {
      g.save();
      g.scale(scale, scale);
      g.fillStyle = fill;
      g.strokeStyle = stroke;
      g.lineWidth = 1;
      g.beginPath();
      // 306차: roundRect가 없는 브라우저(iOS Safari 15.4~15.x — Safari 16 전)는 모서리 없는 상자로(전에는 길이 비어 바탕·테두리가 그림에서 빠지고 글만 남았다)
      if (typeof g.roundRect === 'function') g.roundRect(x + 0.5, y + 0.5, r.width - 1, r.height - 1, round);
      else g.rect(x + 0.5, y + 0.5, r.width - 1, r.height - 1);
      g.fill();
      g.stroke();
      g.fillStyle = color;
      g.font = font;
      g.textBaseline = 'middle';
      g.fillText(text, x + pad, y + r.height / 2);
      g.restore();
    });
  }
  return out;
}

/**
 * 537차: 그림 저장 라벨 글꼴 뒤의 앱 글꼴 — 화면 라벨(.anno-label, 파일 글꼴 뒤 var(--font))과 같은 --font의 실제 값(화면 언어마다 다른 목록 —
 * styles.css가 :root·html:lang에서만 정한다). 전에는 늘 system-ui, sans-serif라 이 기기에 없는 파일 글꼴의 라벨과 글꼴 없는 라벨의 글 모양·폭이
 * 화면과 달랐다(측정 글 상자는 이미 계산한 글꼴 — drawMeasureBoxes). 값이 없으면(스타일이 없는 곳) labelOps 기본 목록
 */
function appFont(): string | undefined {
  return getComputedStyle(document.documentElement).getPropertyValue('--font').trim() || undefined;
}

/** 554차: 저장할 그림(덧그림을 얹기 전)에서 치수선을 끊는 토막의 색을 다시 고른 배치 — 카메라가 움직이는 동안이나 투명 배경에서도 그 그림의 색으로 */
function tinted(list: readonly Placement[], c: HTMLCanvasElement, w: number, h: number, clear: boolean): Placement[] {
  const cut = list.flatMap((p) => (p.gap ? [gapStrip(p, p.gap)] : []));
  if (!cut.length) return [...list];
  const tints = pictureTints(c, cut, w, h, clear);
  let k = 0;
  return list.map((p) => {
    if (!p.gap) return p;
    const { tint: _, ...gap } = p.gap;
    const tint = tints[k++];
    return { ...p, gap: tint ? { ...gap, tint } : gap };
  });
}

/** 내보낼 그림(PNG Blob) */
export async function renderExport(ctx: ExportContext, o: ExportOptions): Promise<Blob> {
  const frame = o.frame ? sceneFrame(ctx.viewer.canvas) : null;
  let c = await viewerCanvas(ctx, o);
  const canvas = ctx.viewer.canvas;
  const cssW = canvas.clientWidth || c.width;
  const cssH = canvas.clientHeight || c.height;
  const scale = c.width / Math.max(1, cssW);
  const family = appFont();
  if (o.overlays) {
    const g = c.getContext('2d')!;
    const placed = ctx.labels && tinted(ctx.labels.placements, c, cssW, cssH, o.transparent);
    if (ctx.overlay) {
      try {
        await drawOverlaySvg(g, ctx.overlay.svg, cssW, cssH, scale);
      } catch {
        /* SVG를 그림으로 못 바꾸는 브라우저: 선은 빼고 글만 */
      }
    }
    if (ctx.labels) drawLabels(g, labelOps(placed!, ctx.labels.itemList, undefined, family, o.transparent ? '' : ctx.labels.ground), scale);
    // 측정 결과 글은 덧그림 층 안, 툴팁은 그 층 바로 뒤 형제 칸(aria-hidden 밖 — 168차)이라 둘을 담은 3D 보기 칸에서 찾는다
    if (ctx.overlay) drawMeasureBoxes(g, ctx.overlay.el.parentElement ?? ctx.overlay.labels, canvas.getBoundingClientRect(), scale);
  } else {
    if (ctx.overlay) {
      try {
        await drawOverlaySvg(c.getContext('2d')!, ctx.overlay.svg, cssW, cssH, scale, '.anno-marks');
      } catch {
        /* SVG를 그림으로 못 바꾸는 브라우저 */
      }
    }
    // 519차: 단면 기호 글(「A」 — 라벨 종류 section)도 기호 선분이 3D 그림에 있으므로 넣는다(치수 끝 표시와 같은 까닭 — 전에는 선분만 남고 글이 빠졌다)
    const L = ctx.labels;
    if (L) drawLabels(c.getContext('2d')!, labelOps(L.placements.filter((p) => L.itemList[p.item]?.kind === 'section'), L.itemList, undefined, family), scale);
  }
  if (frame) {
    const r = frameCrop(c.width, c.height, frame);
    const cut = document.createElement('canvas');
    cut.width = r.width;
    cut.height = r.height;
    cut.getContext('2d')!.drawImage(c, -r.x, -r.y);
    c = cut;
  }
  return await new Promise<Blob>((res, rej) => c.toBlob((b) => (b ? res(b) : rej(new Error('그림을 만들지 못했습니다'))), 'image/png'));
}

/**
 * 561차: 축척 인쇄의 한 쪽(PNG Blob — printscale.ts). 카메라를 종이 자리로 옮겨 3D 그림·라벨·측정을 한 번에 읽고 곧 되돌린다 — 기다리는 일이 없어
 * 화면은 깜박이지 않고 보기 기록에도 남지 않는다(코어는 다음 그림에서야 카메라가 바뀐 것을 알린다)
 */
export async function renderPaper(ctx: ExportContext, p: PaperPlan, o: Pick<ExportOptions, 'transparent' | 'overlays'>, title: string): Promise<Blob> {
  const v = ctx.viewer;
  const { overlay, labels: L } = ctx;
  const [w, h] = [v.canvas.clientWidth, v.canvas.clientHeight];
  const view = w / h;
  const shown = v.getCamera();
  let shot: Promise<Blob>;
  let marks: string | null = null;
  let boxes: ReturnType<typeof measureBoxes> = [];
  let placed: Placement[] = [];
  try {
    v.setCamera(p.camera);
    overlay?.paintNow();
    ctx.settle?.();
    overlay?.paintNow();
    shot = v.toBlob({ scale: shotScale(p, h, view, v.snapshotSize().width / w), transparent: o.transparent });
    if (overlay) {
      marks = overlayText(overlay.svg, w, h, o.overlays ? undefined : '.anno-marks');
      if (o.overlays) boxes = measureBoxes(overlay.el.parentElement ?? overlay.labels, v.canvas.getBoundingClientRect());
    }
    if (L) placed = L.placements.filter((x) => o.overlays || L.itemList[x.item]?.kind === 'section').map((x) => ({ ...x }));
  } finally {
    v.setCamera(shown);
    overlay?.paintNow();
  }
  const bmp = await createImageBitmap(await shot);
  const c = document.createElement('canvas');
  c.width = bmp.width;
  c.height = bmp.height;
  const g = c.getContext('2d')!;
  g.drawImage(bmp, 0, 0);
  bmp.close();
  const scale = c.width / w;
  const list = tinted(placed, c, w, h, o.transparent);
  try {
    await drawSvgText(g, marks, w, h, scale);
  } catch {
    /* SVG를 그림으로 못 바꾸는 브라우저: 선은 빼고 글만 */
  }
  if (L) drawLabels(g, labelOps(list, L.itemList, undefined, appFont(), o.transparent ? '' : L.ground), scale);
  for (const draw of boxes) draw(g, scale);
  const sheet = paperSheet(c, p, view, title, ctx.doc!.units);
  return await new Promise<Blob>((res, rej) => sheet.toBlob((b) => (b ? res(b) : rej(new Error('그림을 만들지 못했습니다'))), 'image/png'));
}

/** 파일 공유(Web Share Level 2)를 쓸 수 있는지 */
export function canShareFiles(): boolean {
  try {
    const f = new File([new Uint8Array(1)], 'x.png', { type: 'image/png' });
    return typeof navigator.share === 'function' && typeof navigator.canShare === 'function' && navigator.canShare({ files: [f] });
  } catch {
    return false;
  }
}

/** 내려받기(a[download]) */
export function downloadBlob(b: Blob, name: string): void {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(b);
  a.download = name;
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 4000);
}

/** 278차: 아직 걷지 않은 앞 인쇄 쪽의 걷기(afterprint가 오지 않는 휴대폰은 60초 남는다 — 그 사이 다시 인쇄하면 쪽 둘의 그림이 함께 찍혔다) */
let lastPrint: (() => void) | null = null;

/** 인쇄: 인쇄 전용 쪽(그림 한 장과 이름·날짜)을 붙이고 인쇄 창을 연 뒤 지운다. 561차: paper를 주면 그 종이에 그림을 딱 그 mm로 놓는다(이름·날짜는 그림 안에 있다) */
export function printImage(b: Blob, title: string, paper?: string): void {
  lastPrint?.();
  const url = URL.createObjectURL(b);
  const size = paper ? pageStyle(paper) : null;
  const sheet = h(
    'div',
    { class: size ? 'print-sheet print-scaled' : 'print-sheet', 'aria-hidden': 'true' },
    size && h('style', {}, size.page),
    // 문서 이름(파일 글)은 번역하지 않는다
    h('img', { src: url, alt: title, translate: 'no', style: size && `width:${size.width};height:${size.height}` }),
    // 날짜는 화면 언어 꼴로(237차 — 번역층이 html lang에 둔 언어, 전에는 브라우저 지역이라 화면 언어와 갈렸다)
    // 264차: 이름은 파일 글 묶음(translate="no" — 방향을 가둔다)으로 — 이름의 방향 바꿈 글자(U+202E)가 뒤 날짜까지 거꾸로 찍던 것
    // 342차: 가둠 글자 짝을 맞추고 가둘 이름은 dir=auto(i18n.ts mixNodes 꼴) — 짝 없는 PDI 뒤 덮어쓰기가 칸 가둠을 새어 날짜까지 뒤집었다
    h('p', { class: 'print-cap', 'data-i18n-skip': '' }, h('span', { translate: 'no', dir: bidiText(title) ? 'auto' : null }, bidiEdges(title)), ` · ${new Date().toLocaleDateString(document.documentElement.lang || undefined)}`),
  );
  printPages(sheet, sheet.querySelector('img')!, () => URL.revokeObjectURL(url));
}

/** 인쇄 전용 쪽을 붙이고 인쇄 창을 연 뒤 걷는다. img: 받아야 하는 그림, drop: 걷을 때 함께 할 일. 571차: 이름표(labelview.ts)도 쓴다 */
export function printPages(sheet: HTMLElement, img?: HTMLImageElement, drop?: () => void): void {
  lastPrint?.();
  // 278차: body 맨 앞에 — 인쇄 매체 규칙(styles.css `body > .print-sheet ~ *`)이 쪽이 있을 때만 그 뒤(앱 화면)를 숨긴다
  document.body.prepend(sheet);
  const done = (): void => {
    window.removeEventListener('afterprint', done);
    sheet.remove();
    drop?.();
    if (lastPrint === done) lastPrint = null;
  };
  lastPrint = done;
  window.addEventListener('afterprint', done);
  const go = (): void => {
    window.print();
    // afterprint가 오지 않는 브라우저(일부 휴대폰)
    setTimeout(done, 60_000);
  };
  if (!img || img.complete) go();
  else img.addEventListener('load', go, { once: true });
}

export interface ExportDialogHost {
  /** 문서 이름(파일 이름에 쓴다) */
  docName(): string;
  context(): ExportContext | null;
  notify(error: unknown): void;
  /** 저장·공유·인쇄 통계(analytics) */
  track(kind: 'png' | 'share' | 'print'): void;
}

/** 그림 저장 창(크기·투명 배경·덧그림, 저장·공유·인쇄) */
export class ExportDialog {
  private el: HTMLElement | null = null;
  private opts = { double: false, transparent: false, overlays: true, frame: false };
  /** 561차: 축척 인쇄의 고르기 */
  private readonly printAs = scaleChoice();
  private scale: ScalePicker | null = null;
  /** 261차: 그림을 만드는 중(상자를 닫고 다시 열어도 하나 — 한 뷰어를 겹쳐 찍으면 투명 배경 두 장의 바탕·화소 비율이 섞인다) */
  private busy = false;

  constructor(
    private readonly host: ExportDialogHost,
    private readonly parent: HTMLElement,
  ) {}

  get isOpen(): boolean {
    return !!this.el;
  }

  /** 대화 상자를 연 곳(닫을 때 초점을 돌려준다 — 키보드로 연 사람이 제자리를 잃지 않게) */
  private opener: HTMLElement | null = null;
  /** 290차: 연 동안 뒤로 버튼·뒤로 몸짓을 받는 것(거두는 함수 — 닫을 때) */
  private back: (() => void) | null = null;

  close(): void {
    const el = this.el;
    if (!el) return;
    this.back?.();
    this.back = null;
    this.host.context()?.overlay?.set('export', null);
    this.scale?.dispose();
    this.scale = null;
    // 초점이 상자 안(또는 아무 데도 없음)이었을 때만 연 곳으로 돌려준다(사용자가 이미 다른 곳을 눌렀으면 그대로)
    const active = document.activeElement;
    const restore = !active || active === document.body || el.contains(active);
    el.remove();
    this.el = null;
    const o = this.opener;
    this.opener = null;
    // 296차: 연 곳이 그 사이 숨었으면(넓은 화면 전용 그림 저장 버튼 — 좁은 화면으로) 3D 보기로(전에는 숨은 버튼에 맡겨 문서로)
    if (restore) for (const t of [o, this.host.context()?.viewer.canvas]) focusIfLost(t);
  }

  /** 263차: 연 동안 3D 보기 크기가 바뀌면(휴대폰을 돌림·창 크기) 크기 글을 지금 크기로 — 전에는 연 때 크기였다(그림은 누를 때의 크기로 만든다). 556차: 「장면 틀 안만」 선택은 틀이 보일 때만, 고르면 자른 크기로 */
  refit(): void {
    const el = this.el;
    const cv = el && this.host.context()?.viewer.canvas;
    if (!el || !cv) return;
    const f = sceneFrame(cv);
    const box = el.querySelector<HTMLElement>('.ex-frame')!;
    // 초점이 숨는 칸에 있었으면 저장 단추로(body로 빠지면 Esc가 듣지 않는다)
    if (!f && box.contains(document.activeElement)) el.querySelector<HTMLElement>('button.primary')!.focus({ preventScroll: true });
    box.hidden = !f;
    const now = exportSizes(cv.clientWidth, cv.clientHeight, window.devicePixelRatio || 1);
    el.querySelectorAll('.ex-opt small').forEach((s, i) => {
      const z = now[i] && f && this.opts.frame ? frameCrop(now[i]!.width, now[i]!.height, f) : now[i];
      if (z) s.textContent = `${z.width} × ${z.height}`;
    });
    this.scale?.moved();
  }

  open(): void {
    this.close();
    const active = document.activeElement;
    this.opener = active instanceof HTMLElement && active !== document.body ? active : null;
    const ctx = this.host.context();
    if (!ctx) return;
    const cv = ctx.viewer.canvas;
    const sizes = exportSizes(cv.clientWidth, cv.clientHeight, window.devicePixelRatio || 1);
    // 280차(WCAG 3.3.7 중복 입력): 2배 크기가 없는 동안(기기 화소 비율 2 이상 — 화면 확대·다른 모니터)은 화면 크기로 내되 고른 2배는 지우지 않는다(다시 생기면 그대로)
    const double = (): boolean => this.opts.double && sizes.length > 1;
    const radio = (on: boolean, s: ExportSize, label: string, set: () => void): HTMLElement => {
      const input = h('input', { type: 'radio', name: 'export-size' });
      input.checked = on;
      input.addEventListener('change', set);
      return h('label', { class: 'ex-opt' }, input, h('span', {}, label), h('small', { 'data-i18n-skip': '' }, `${s.width} × ${s.height}`));
    };
    const check = (on: boolean, label: string, set: (v: boolean) => void): HTMLElement => {
      const input = h('input', { type: 'checkbox' });
      input.checked = on;
      input.addEventListener('change', () => set(input.checked));
      return h('label', { class: 'ex-opt' }, input, h('span', {}, label));
    };
    const inFrame = check(this.opts.frame, '장면 틀 안만', (v) => {
      this.opts.frame = v;
      this.refit();
    });
    inFrame.classList.add('ex-frame');
    const status = h('p', { class: 'ex-status', 'aria-live': 'polite' });
    // 508차: 공유가 거절된(NotAllowedError) 그림 — MDN navigator.share: 누름 직후에만 열 수 있어, 큰 그림을 만드는 사이 그 시간이 지나면 거절된다.
    // 같은 보기·선택으로 한 번 더 누르면 만들어 둔 것으로 곧바로 연다(전에는 「그림을 저장하지 못했습니다」와 날 영어 글이 떴고, 다시 눌러도 또 만드느라 되풀이였다)
    let ready: { key: string; file: File } | null = null;
    const run = async (kind: 'png' | 'share' | 'print', btn: HTMLButtonElement): Promise<void> => {
      const c = this.host.context();
      // 261차: 그리는 동안 누른 다른 버튼·닫고 다시 연 상자의 버튼은 거절한다(바쁨 깃발 — 전에는 두 그림을 한 뷰어에 겹쳐 찍었다)
      if (!c || this.busy) return;
      const own = this.el;
      const paper = kind === 'print' ? this.scale!.plan() : null;
      if (paper === 'bad') return;
      const size = double() ? sizes[1]! : sizes[0]!;
      const key = JSON.stringify([size, this.opts, c.viewer.getCamera()]);
      const made = kind === 'share' && ready?.key === key ? ready.file : null;
      ready = null;
      this.busy = true;
      btn.disabled = true;
      status.textContent = '그림 만드는 중…';
      try {
        const blob = paper ? await renderPaper(c, paper, this.opts, this.host.docName()) : made ?? (await renderExport(c, { ratio: size.ratio, transparent: this.opts.transparent, overlays: this.opts.overlays, frame: this.opts.frame }));
        // 261차: 그리는 사이 상자를 닫았으면(✕·Esc·그림 저장 버튼·새 문서) 내보내지 않는다 — 전에는 닫은 뒤에도 내려받고(새 문서 이름으로) 다시 연 상자를 닫았다
        if (this.el !== own) return;
        const name = exportFileName(this.host.docName(), double(), this.opts.transparent);
        if (kind === 'png') downloadBlob(blob, name);
        else if (kind === 'share') {
          const file = made ?? new File([blob], name, { type: 'image/png' });
          // 353차(진행 감사 ⑤): 그림은 다 만들었다 — 공유 창이 떠 있는 동안 「그림 만드는 중…」을 남기지 않는다(전에는 공유 창을 닫을 때까지 남았다)
          status.textContent = '';
          try {
            await navigator.share({ files: [file], title: name });
          } catch (e) {
            const why = (e as { name?: string })?.name;
            if (why === 'NotAllowedError') {
              // 곧바로 열어도 거절이면 누름 시간이 아니라 브라우저 정책(iframe 권한·보안)
              if (made) throw new Error('브라우저가 공유를 막았습니다. "PNG 저장"으로 저장한 뒤 그 파일을 공유하세요.');
              ready = { key, file };
              status.textContent = '그림이 준비되었습니다. "공유"를 한 번 더 누르세요.';
              return;
            }
            // 사용자가 공유 창을 닫음
            if (why !== 'AbortError') throw e;
            // 259차: 닫은 것은 공유가 아니다 — 통계(내보내기 끝냄)를 남기지 않고 조용히 끝낸다(상자는 그대로, 버튼은 finally가 푼다)
            status.textContent = '';
            return;
          }
        } else printImage(blob, this.host.docName(), paper?.paper);
        this.host.track(kind);
        status.textContent = '';
        if (kind !== 'share') this.close();
      } catch (e) {
        status.textContent = '';
        // 341차: 그리는 사이 닫은 상자(✕·Esc·그림 저장 버튼·새 문서)의 실패는 알리지 않는다 — 닫은 상자의 그림은 내보내지 않는 것(261차)과 같은 짝.
        // 전에는 다른 파일을 연 뒤 늦게 실패한 앞 문서의 그림이 새 문서 위에 「그림을 저장하지 못했습니다」를 띄웠다
        if (this.el === own) this.host.notify(e);
      } finally {
        this.busy = false;
        btn.disabled = false;
      }
    };
    const scale = (this.scale = new ScalePicker(
      () => this.host.context(),
      this.printAs,
      () => this.el?.querySelector<HTMLElement>('button.primary')?.focus({ preventScroll: true }),
    ));
    const btn = (label: string, ico: string, kind: 'png' | 'share' | 'print', primary = false): HTMLButtonElement => {
      const b = h('button', { class: `btn${primary ? ' primary' : ''}`, type: 'button', html: `${icon(ico, 16)}<span>${label}</span>` });
      b.addEventListener('click', () => void run(kind, b));
      return b;
    };
    const closeBtn = h('button', { class: 'icon-btn', type: 'button', title: '닫기', 'aria-label': '닫기', html: icon('close') });
    closeBtn.addEventListener('click', () => this.close());
    const el = h(
      'div',
      { class: 'export-dialog', role: 'dialog', 'aria-label': '그림 저장', 'aria-modal': 'false' },
      // 346차(WCAG 1.3.1): 보이는 상자 제목은 머리글 2단계(단축키 창 h2와 같은 대화 상자 단계) — 전에는 굵은 글뿐이라 머리글 이동(H 키·로터)으로 찾지 못했다.
      // 요소는 그대로(CSS·시험 고르개 그대로), 역할로만
      h('div', { class: 'ex-head' }, h('b', { role: 'heading', 'aria-level': '2' }, '그림 저장'), closeBtn),
      h(
        'fieldset',
        { class: 'ex-group' },
        h('legend', {}, '크기'),
        radio(!double(), sizes[0]!, '화면 크기', () => (this.opts.double = false)),
        sizes[1] ? radio(double(), sizes[1], '2배 크기', () => (this.opts.double = true)) : null,
      ),
      inFrame,
      check(this.opts.transparent, '배경 투명(PNG)', (v) => (this.opts.transparent = v)),
      check(this.opts.overlays, '글·치수·측정 넣기', (v) => (this.opts.overlays = v)),
      scale.el,
      h('div', { class: 'ex-acts' }, btn('PNG 저장', 'image', 'png', true), canShareFiles() ? btn('공유', 'share', 'share') : null, btn('인쇄', 'print', 'print')),
      status,
    );
    el.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        this.close();
      }
    });
    // 290차: 뒤로 버튼·뒤로 몸짓은 Esc와 같은 close(그리는 중이면 run이 내보내지 않는다 — 261차)
    this.back = closeWatch(() => this.close());
    this.parent.append(el);
    this.el = el;
    el.querySelector<HTMLElement>('button.primary')?.focus();
    scale.refresh();
    this.refit();
    // 카메라가 움직이면 틀이 사라지거나 돌아온다 — 띠를 그린 바로 뒤에(app.ts 'frame')
    ctx.overlay?.set('export', () => this.refit());
  }
}
