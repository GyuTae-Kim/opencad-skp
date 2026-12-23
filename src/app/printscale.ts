/**
 * 561차: 축척이 있는 인쇄 — 평행 투영으로 똑바로 본 보기를 종이 위 길이가 맞게 한 쪽으로 만든다(그림 저장 창의 「인쇄 크기」).
 *
 * - 셈: 평행 투영에서 화면 1 CSS 화소는 모형의 늘 같은 길이다(2 × 거리 × tan(시야각 ÷ 2) ÷ 화면 높이). 종이의 그림 자리(여백과 아래 띠를 뺀 mm)에
 *   축척을 곱한 만큼이 화면에 들어오게 카메라를 잠깐 옮겨 화면 밖에서 크게 그리고(코어 toBlob scale), 그 자리만 잘라 그 mm 크기로 놓는다.
 * - 고를 수 있는 보기: 평행 투영이고, 보는 방향이 모형 축이나 보이는 면과 SQUARE(0.001라디안 — 1 m 깊이에서 1 mm) 안에서 나란할 때. 원근은 먼 것이
 *   작아지고 비스듬한 보기는 길이가 줄어 자로 잴 수 없다.
 * - 가운데: 보이는 것이 종이에 다 들어가면 그 가운데, 넘으면 화면 가운데를 중심으로 들어가는 만큼.
 * - 종이 여백은 쪽 규칙(@page)으로 정하지만 브라우저가 「맞춤」으로 줄일 수 있어, 그림 안의 축척 막대로 재어 보게 한다.
 */
import { cameraBasis, type CameraState } from 'opencad-viewer3d/camera';
import type { Box3, Viewer3d } from 'opencad-viewer3d';
import { itemVisible, type SkpDoc } from './doc';
import { h } from './dom';
import { visibleParts } from './exportparts';
import { uiText } from './i18n';
import { offTags } from './tagnodes';
import { mmPerSceneUnit, plainUnit, usesDecimalComma, type UnitsDisplay } from './units';

/** 종이(mm). 인쇄 창의 쪽 방향은 @page 크기가 정한다 */
export const PAPERS: Record<string, readonly [width: number, height: number, label: string]> = {
  a4p: [210, 297, 'A4 세로'],
  a4l: [297, 210, 'A4 가로'],
  a3p: [297, 420, 'A3 세로'],
  a3l: [420, 297, 'A3 가로'],
  // 574차: 북미의 종이(8 1/2 × 11 in)
  letterp: [215.9, 279.4, 'Letter 세로'],
  letterl: [279.4, 215.9, 'Letter 가로'],
};
/** 쪽 여백(styles.css @page와 같은 값)과 아래 띠(축척 막대·이름)의 높이, 반올림 때문에 빈 쪽이 하나 더 나오지 않게 남기는 높이(mm) */
export const MARGIN = 12;
const STRIP = 14;
const SPARE = 2;
/** 그림의 촘촘함(인치마다 화소). 큰 종이는 코어 한도(4096² 화소)까지만 */
const DPI = 300;
/** 고르기 목록의 축척과, 들어가는 축척을 권할 때 이어서 볼 것 */
export const SCALES = [1, 5, 10, 20, 50, 100] as const;
const MORE = [200, 500, 1000, 2000, 5000, 10_000, 20_000, 50_000, 100_000];
/** 「똑바로」의 각(라디안) */
const SQUARE = 1e-3;

export interface Area {
  w: number;
  h: number;
}
/** 종이에서 그림이 놓이는 자리(mm) */
export const paperArea = (paper: string): Area => {
  const [w, h] = PAPERS[paper] ?? PAPERS.a4p!;
  return { w: w - 2 * MARGIN, h: h - 2 * MARGIN - SPARE - STRIP };
};

/** 친 축척 → 모형 길이 ÷ 종이 길이. 「25」·「1:25」·「1/25」·「2:1」과 소수 쉼표, 한글·일본어 자판의 전각 꼴(「１：２５」). 0이나 수가 아니면 null */
export function parseScale(text: string): number | null {
  const m = /^\s*(\d+(?:[.,]\d+)?)\s*(?:[:/]\s*(\d+(?:[.,]\d+)?)\s*)?$/.exec(text.normalize('NFKC'));
  if (!m) return null;
  const [a, b] = [m[1]!, m[2]].map((x) => (x === undefined ? undefined : Number(x.replace(',', '.'))));
  const n = b === undefined ? a! : b / a!;
  return n > 0 && Number.isFinite(n) ? n : null;
}
/** 축척 글(1:10, 키운 것은 2:1) */
export function scaleName(n: number, comma = false): string {
  const t = (v: number): string => String(Number(v.toPrecision(6)));
  const s = n >= 1 ? `1:${t(n)}` : `${t(1 / n)}:1`;
  return comma ? s.replace('.', ',') : s;
}

type V3 = readonly [number, number, number] | readonly number[];
const dot = (a: V3, b: V3): number => a[0]! * b[0]! + a[1]! * b[1]! + a[2]! * b[2]!;
const onAxis = (a: V3): boolean => Math.max(Math.abs(a[0]!), Math.abs(a[1]!), Math.abs(a[2]!)) >= Math.cos(SQUARE);

/** 보이는 면 가운데 보는 방향과 똑바로 선 것이 있는지 */
function facesView(d: SkpDoc, dir: V3): boolean {
  const min = Math.cos(SQUARE);
  for (const [item, shown] of visibleParts(d)) {
    const m = d.scene.meshes[item];
    if (!m) continue;
    const p = m.positions;
    const ix = m.indices;
    const count = (ix ? ix.length : p.length / 3) / 3;
    // 배치 행렬이 있으면 방향을 그물 좌표로(행렬의 옮김은 상관없다 — 법선은 두 변의 외적이라 변을 옮겨 셈한다)
    const M = m.matrix;
    const e = [0, 0, 0, 0, 0, 0];
    for (const r of shown ?? [{ start: 0, count }])
      for (let t = r.start; t < r.start + r.count; t++) {
        const [a, b, c] = ix ? [3 * ix[3 * t]!, 3 * ix[3 * t + 1]!, 3 * ix[3 * t + 2]!] : [9 * t, 9 * t + 3, 9 * t + 6];
        for (let k = 0; k < 3; k++) {
          e[k] = p[b! + k]! - p[a! + k]!;
          e[3 + k] = p[c! + k]! - p[a! + k]!;
        }
        if (M)
          for (const o of [0, 3]) {
            const [x, y, z] = [e[o]!, e[o + 1]!, e[o + 2]!];
            for (let k = 0; k < 3; k++) e[o + k] = M[k]! * x + M[4 + k]! * y + M[8 + k]! * z;
          }
        const n = [e[1]! * e[5]! - e[2]! * e[4]!, e[2]! * e[3]! - e[0]! * e[5]!, e[0]! * e[4]! - e[1]! * e[3]!];
        const l = Math.hypot(n[0]!, n[1]!, n[2]!);
        if (l > 0 && Math.abs(dot(n, dir)) >= min * l) return true;
      }
  }
  return false;
}

/** 이 보기에서 축척을 쓸 수 없는 까닭(쓸 수 있으면 null). quick이면 면은 보지 않는다(카메라가 움직이는 동안) */
export function whyNoScale(d: SkpDoc, c: CameraState, quick = false): 'persp' | 'skew' | null {
  if (c.projection !== 'orthographic') return 'persp';
  const { back } = cameraBasis(c);
  return onAxis(back) || (!quick && facesView(d, back)) ? null : 'skew';
}

/** 화면 가로·세로 방향으로 잰 범위(장면 좌표) */
export interface Extent {
  x: [number, number];
  y: [number, number];
}
/** 보이는 것의 범위. 화면이 모형 축과 나란하면 상자의 모서리로 딱 맞고, 아니면 보이는 항목의 점까지 보아 좁힌다. 보이는 것이 없으면 null */
export function shownExtent(d: SkpDoc, c: CameraState, box: Box3): Extent | null {
  if (!(box.min[0] <= box.max[0])) return null;
  const { right, up } = cameraBasis(c);
  const over = (axis: V3): [number, number] => {
    let [lo, hi] = [0, 0];
    for (let k = 0; k < 3; k++) {
      const [p, q] = [axis[k]! * box.min[k]!, axis[k]! * box.max[k]!];
      lo += Math.min(p, q);
      hi += Math.max(p, q);
    }
    return [lo, hi];
  };
  const out: Extent = { x: over(right), y: over(up) };
  if (onAxis(right) && onAxis(up)) return out;
  const got = [Infinity, -Infinity, Infinity, -Infinity];
  const off = offTags(d);
  const s = d.scene;
  [...s.meshes, ...s.lines].forEach((m, item) => {
    if (m.fit === false || (m.group !== undefined && off.has(m.group)) || !itemVisible(d, item)) return;
    const M = 'matrix' in m ? m.matrix : undefined;
    const o = m.origin ?? [0, 0, 0];
    // 방향을 항목 좌표로 옮겨 점마다 곱셈 둘만
    const local = (a: V3): [number, number, number, number] =>
      M
        ? [M[0]! * a[0]! + M[1]! * a[1]! + M[2]! * a[2]!, M[4]! * a[0]! + M[5]! * a[1]! + M[6]! * a[2]!, M[8]! * a[0]! + M[9]! * a[1]! + M[10]! * a[2]!, M[12]! * a[0]! + M[13]! * a[1]! + M[14]! * a[2]! + dot(o, a)]
        : [a[0]!, a[1]!, a[2]!, dot(o, a)];
    const [r, u] = [local(right), local(up)];
    const p = m.positions;
    for (let i = 0; i + 2 < p.length; i += 3) {
      const x = r[0] * p[i]! + r[1] * p[i + 1]! + r[2] * p[i + 2]! + r[3];
      const y = u[0] * p[i]! + u[1] * p[i + 1]! + u[2] * p[i + 2]! + u[3];
      if (x < got[0]!) got[0] = x;
      if (x > got[1]!) got[1] = x;
      if (y < got[2]!) got[2] = y;
      if (y > got[3]!) got[3] = y;
    }
  });
  if (got[0]! > got[1]!) return out;
  // 구간만 숨긴 항목은 점이 상자보다 넓을 수 있다 — 둘 가운데 좁은 쪽
  return { x: [Math.max(out.x[0], got[0]!), Math.min(out.x[1], got[1]!)], y: [Math.max(out.y[0], got[2]!), Math.min(out.y[1], got[3]!)] };
}

/** 그 크기(mm)가 종이에 다 들어가는 가장 큰 축척(목록의 값). mm 소수 셋째 자리의 반올림은 넘은 것이 아니다 */
export function fittingScale(w: number, h: number, a: Area): number {
  const need = Math.max(w / a.w, h / a.h) * (1 - 1e-5);
  return [...SCALES, ...MORE].find((n) => n >= need) ?? Math.ceil(need);
}

export interface PaperPlan {
  /** 모형 길이 ÷ 종이 길이 */
  scale: number;
  paper: string;
  /** 종이에 다 들어가는지, 아니면 들어가는 축척 */
  fits: boolean;
  better: number;
  camera: CameraState;
}
/** 종이 한 쪽의 카메라. perMm: 장면 좌표 한 단위가 몇 mm인지, view: 3D 보기의 폭 ÷ 높이 */
export function planPaper(d: SkpDoc, c: CameraState, box: Box3, scale: number, paper: string, perMm: number, view: number): PaperPlan {
  const a = paperArea(paper);
  const e = shownExtent(d, c, box);
  const [w, h] = e ? [(e.x[1] - e.x[0]) * perMm, (e.y[1] - e.y[0]) * perMm] : [0, 0];
  const better = fittingScale(w, h, a);
  const fits = Math.max(w / a.w, h / a.h) * (1 - 1e-5) <= scale;
  const b = cameraBasis(c);
  let target = c.target;
  if (fits && e) {
    // 깊이는 그대로 두고 화면 가로·세로만 가운데로
    const dx = (e.x[0] + e.x[1]) / 2 - dot(c.target, b.right);
    const dy = (e.y[0] + e.y[1]) / 2 - dot(c.target, b.up);
    target = [0, 1, 2].map((k) => c.target[k]! + b.right[k]! * dx + b.up[k]! * dy) as CameraState['target'];
  }
  // 3D 보기 안에 그림 자리가 다 들어오는 높이(장면 좌표)
  const tall = (Math.max(a.h, a.w / view) * scale) / perMm;
  const camera: CameraState = { ...c, target, distance: tall / 2 / Math.tan(c.fovY / 2) };
  delete camera.shiftX;
  delete camera.shiftY;
  return { scale, paper, fits, better, camera };
}

/** 축척 막대: 종이 위 25~62.5 mm가 되는 1·2·5 단위의 모형 길이(mm)와 칸 수 */
export function scaleBar(scale: number, u: UnitsDisplay): { length: number; cells: number } {
  const { per } = plainUnit(u);
  const want = (62.5 * scale) / per;
  const base = 10 ** Math.floor(Math.log10(want) + 1e-9);
  const k = [5, 2, 1].find((m) => m * base <= want * (1 + 1e-9))!;
  return { length: k * base * per, cells: k === 2 ? 4 : 5 };
}

/**
 * 그림(화면 밖에서 크게 그린 것 — 가운데가 종이 그림 자리의 가운데)에서 종이 몫만 잘라 아래 띠를 붙인다.
 * 띠: 왼쪽에 축척 막대와 그 길이·축척, 오른쪽에 이름과 날짜. 글은 그림이라 번역층이 옮기지 않아 지금 언어로 적는다
 */
export function paperSheet(pic: HTMLCanvasElement, p: PaperPlan, view: number, title: string, u: UnitsDisplay): HTMLCanvasElement {
  const a = paperArea(p.paper);
  // 그림의 1 mm가 몇 화소인지(planPaper의 높이 셈과 같은 식)
  const q = pic.height / Math.max(a.h, a.w / view);
  const c = document.createElement('canvas');
  c.width = Math.round(a.w * q);
  c.height = Math.round((a.h + STRIP) * q);
  const g = c.getContext('2d')!;
  g.fillStyle = '#fff';
  g.fillRect(0, 0, c.width, c.height);
  const [kx, ky] = [c.width / a.w, c.height / (a.h + STRIP)];
  g.drawImage(pic, (pic.width - a.w * q) / 2, (pic.height - a.h * q) / 2, a.w * q, a.h * q, 0, 0, c.width, a.h * ky);
  // 여기부터 mm로 그린다
  g.setTransform(kx, 0, 0, ky, 0, a.h * ky);
  const lang = document.documentElement.lang;
  const comma = usesDecimalComma(lang);
  const font = (mm: number, bold = false): string => `${bold ? '700 ' : ''}${mm}px ${getComputedStyle(document.documentElement).getPropertyValue('--font').trim() || 'system-ui, sans-serif'}`;
  g.fillStyle = '#000';
  g.strokeStyle = '#000';
  g.lineWidth = 0.2;
  const bar = scaleBar(p.scale, u);
  const len = bar.length / p.scale;
  for (let i = 0; i < bar.cells; i++) {
    const x = 0.1 + (i * len) / bar.cells;
    if (i % 2 === 0) g.fillRect(x, 7, len / bar.cells, 1.6);
    g.strokeRect(x, 7, len / bar.cells, 1.6);
  }
  g.textBaseline = 'alphabetic';
  g.font = font(2.8);
  g.fillText('0', 0, 12.2);
  const { per, name: unit } = plainUnit(u);
  const end = `${String(Number((bar.length / per).toPrecision(6))).replace('.', comma ? ',' : '.')} ${unit}`;
  g.fillText(end, Math.max(4, len - g.measureText(end).width / 2), 12.2);
  g.font = font(4, true);
  const name = `${uiText('축척')} ${scaleName(p.scale, comma)}`;
  g.fillText(name, 0, 5.4);
  const at = g.measureText(name).width;
  g.font = font(2.8);
  g.fillText(uiText('막대를 자로 재어 맞는지 확인하세요.'), at + 3, 5.2, Math.max(10, a.w - at - 3));
  g.textAlign = 'right';
  g.fillStyle = '#333';
  const date = ` · ${new Date().toLocaleDateString(lang || undefined)}`;
  g.fillText(date, a.w, 8.6);
  // 이름은 날짜와 따로 그린다(이름의 방향 바꿈 글자가 날짜까지 뒤집지 않게 — 342차 인쇄 쪽과 같은 까닭). 막대와 겹칠 만큼 길면 끝을 줄인다
  const right = a.w - g.measureText(date).width;
  const room = right - Math.max(len, 20) - 12;
  let label = title;
  const chars = [...title];
  while (chars.length > 1 && g.measureText(label).width > room) {
    chars.pop();
    label = `${chars.join('')}…`;
  }
  g.fillText(label, right, 8.6);
  return c;
}

/** 그림을 뜰 배율(코어 toBlob scale — 화면 화소의 몇 배) */
export function shotScale(p: PaperPlan, cssHeight: number, view: number, ratio: number): number {
  const a = paperArea(p.paper);
  return (Math.max(a.h, a.w / view) * DPI) / 25.4 / cssHeight / ratio;
}

/** 쪽 규칙과 그림 크기(exporter.ts printImage) */
export function pageStyle(paper: string): { page: string; width: string; height: string } {
  const [w, h] = PAPERS[paper] ?? PAPERS.a4p!;
  const { w: inner, h: tall } = paperArea(paper);
  return { page: `@page{size:${w}mm ${h}mm;margin:${MARGIN}mm}`, width: `${inner}mm`, height: `${tall + STRIP}mm` };
}

/** 축척 고르기 칸의 선택(창을 닫아도 남는다) */
export interface ScaleChoice {
  /** ''은 종이에 맞춤, 'own'은 직접 넣기 */
  scale: string;
  own: string;
  paper: string;
}
export const scaleChoice = (): ScaleChoice => ({ scale: '', own: '1:25', paper: 'a4p' });

/** 카메라가 멈춘 것으로 보고 면까지 살피기까지(밀리초) */
const REST_MS = 150;

/** 그림 저장 창의 「인쇄 크기」 묶음 */
export class ScalePicker {
  readonly el: HTMLElement;
  private readonly scale = h('select', { 'aria-label': '축척' });
  private readonly own = h('input', { type: 'text', 'aria-label': '축척 직접 넣기', autocomplete: 'off', autocapitalize: 'off', autocorrect: 'off', spellcheck: 'false', size: 6 });
  private readonly paper = h('select', { 'aria-label': '종이' });
  private readonly note = h('p', { class: 'ex-note', 'aria-live': 'polite' });
  private timer = 0;
  /** 면까지 살핀 방향과 그 답 */
  private seen: { key: string; why: 'persp' | 'skew' | null } | null = null;
  private said = '';

  constructor(
    private readonly from: () => { viewer: Viewer3d; doc?: SkpDoc | null } | null,
    private readonly choice: ScaleChoice,
    /** 쓰던 칸이 막힐 때 초점을 받을 것 */
    private readonly away: () => void,
  ) {
    const { scale, own, paper } = this;
    scale.append(h('option', { value: '' }, '종이에 맞춤'), ...SCALES.map((n) => h('option', { value: n, 'data-i18n-skip': '' }, scaleName(n))), h('option', { value: 'own' }, '직접 넣기'));
    paper.append(...Object.entries(PAPERS).map(([id, [, , label]]) => h('option', { value: id }, label)));
    paper.value = choice.paper;
    own.value = choice.own;
    scale.addEventListener('change', () => {
      choice.scale = scale.value;
      this.refresh();
    });
    paper.addEventListener('change', () => {
      choice.paper = paper.value;
      this.refresh();
    });
    own.addEventListener('input', () => {
      choice.own = own.value;
      this.refresh();
    });
    this.el = h('fieldset', { class: 'ex-group ex-print' }, h('legend', {}, '인쇄 크기'), h('div', { class: 'ex-row' }, scale, own, paper), this.note);
  }

  dispose(): void {
    clearTimeout(this.timer);
  }

  /** 고른 축척. null이면 종이에 맞춤, NaN이면 친 글을 읽지 못함 */
  private value(): number | null {
    if (!this.choice.scale || this.why()) return null;
    return this.choice.scale === 'own' ? (parseScale(this.choice.own) ?? NaN) : Number(this.choice.scale);
  }

  private why(): 'persp' | 'skew' | null {
    const s = this.from();
    if (!s?.doc) return 'skew';
    const c = s.viewer.getCamera();
    const quick = whyNoScale(s.doc, c, true);
    if (quick !== 'skew') return quick;
    const key = [c.yaw, c.pitch].join();
    if (this.seen?.key !== key) this.seen = { key, why: whyNoScale(s.doc, c) };
    return this.seen.why;
  }

  /** 인쇄할 한 쪽. null이면 종이에 맞춤(예전 인쇄), 'bad'면 축척 글을 고쳐야 한다(칸에 초점) */
  plan(): PaperPlan | 'bad' | null {
    const n = this.value();
    const s = this.from();
    if (n === null || !s?.doc) return null;
    if (!(n > 0)) {
      this.own.focus();
      this.own.select();
      return 'bad';
    }
    const { viewer: v, doc } = s;
    return planPaper(doc, v.getCamera(), v.fitBounds, n, this.choice.paper, mmPerSceneUnit(doc.scene.units), v.canvas.clientWidth / v.canvas.clientHeight);
  }

  /** 카메라가 움직이는 동안(그림마다 불린다): 축과 나란한지만 보고, 멈추면 면까지 살핀다 */
  moved(): void {
    const s = this.from();
    if (!s?.doc) return;
    const c = s.viewer.getCamera();
    clearTimeout(this.timer);
    if (whyNoScale(s.doc, c, true) !== 'skew' || this.seen?.key === [c.yaw, c.pitch].join()) this.refresh();
    else this.timer = window.setTimeout(() => this.refresh(), REST_MS);
  }

  /** 칸과 알림 글을 지금 보기에 맞춘다 */
  refresh(): void {
    const why = this.why();
    const { scale, own, paper, choice } = this;
    // 쓰던 칸이 막히거나 숨으면 초점을 옮긴다(문서로 빠지면 Esc가 듣지 않는다)
    const had = this.el.contains(document.activeElement);
    scale.disabled = !!why;
    // 고를 수 없는 동안은 실제로 인쇄할 것(종이에 맞춤)을 보이고, 고른 축척은 지우지 않는다(다시 고를 수 있게 되면 그대로)
    scale.value = why ? '' : choice.scale;
    own.hidden = scale.value !== 'own';
    paper.hidden = !scale.value;
    if (had && why) this.away();
    const n = this.value();
    own.toggleAttribute('aria-invalid', Number.isNaN(n));
    const parts: (string | Node)[] = [];
    if (why === 'persp') parts.push('원근 보기에서는 먼 것이 작게 보여 축척을 고를 수 없습니다. 평행 투영의 표준 뷰(앞·위 등)에서 고르세요.');
    else if (why) parts.push('비스듬히 본 보기에서는 길이가 줄어 보여 축척을 고를 수 없습니다. 표준 뷰(앞·위 등)나 면에 똑바로 선 보기에서 고르세요.');
    else if (Number.isNaN(n)) parts.push('축척을 1:25처럼 적으세요.');
    else if (n) {
      const p = this.plan() as PaperPlan;
      if (!p.fits) {
        const b = h('button', { class: 'mini-btn', type: 'button' }, h('span', {}, '들어가는 축척으로'), h('span', { 'data-i18n-skip': '' }, ` ${scaleName(p.better)}`));
        b.addEventListener('click', () => {
          const listed = (SCALES as readonly number[]).includes(p.better);
          choice.scale = listed ? String(p.better) : 'own';
          if (!listed) choice.own = own.value = scaleName(p.better);
          this.refresh();
          scale.focus({ preventScroll: true });
        });
        parts.push(h('span', {}, '종이를 넘습니다. 화면 중심에서 종이에 들어가는 만큼만 인쇄합니다.'), b);
      } else parts.push(h('span', {}, '종이에 다 들어갑니다.'));
      parts.push(' ', h('span', {}, '인쇄 창의 배율을 100%(실제 크기)로 두세요.'));
    }
    // 같은 말을 되풀이해 읽히지 않게 달라졌을 때만
    const key = `${why}|${n}|${this.choice.paper}|${parts.map((x) => (typeof x === 'string' ? x : x.textContent)).join('|')}`;
    if (key !== this.said) {
      this.said = key;
      this.note.replaceChildren(...parts);
    }
  }
}
