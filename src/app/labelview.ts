/**
 * 571차: 「판 부품」 탭의 「이름표 인쇄」 — 찾은 판 부품마다(개수만큼) 이름표를 한 장씩 만들어 이름표 용지에 맞춰 인쇄한다. 파일을 다시 읽지 않는다.
 *
 * - 이름표: 번호(부품 목록·DXF·CSV·재단 배치와 같다), 몇째/모두(「맞닿는 판과 구멍 맞춤」의 [몇째/모두]와 같다), 이름, 길이 × 폭 × 두께, 재질, 작은 윤곽 그림(DXF와 같은 쪽에서 본 모양), 결의 방향.
 *   결은 재단 배치와 같은 규칙(부품의 긴 쪽)이고, 배치에서 돌려도 되게 한 부품에는 적지 않는다
 * - 574차: 엣지로 고른 재질(edgeview.ts)의 변은 그림에 굵게, 재질 칸에 「엣지 …」로 적는다
 * - 575차: 테이프의 두께를 넣었으면 크기를 마감 크기와 재단 크기 두 줄로 적는다. 그림은 마감 모양이다
 * - 578차: 앞 판과 견준 뒤 「고른 부품만」이면(recut.ts) 그 부품의 이름표만 만든다. 번호와 몇째/모두는 그대로다
 * - 용지: 종이, 가로·세로 칸 수, 이름표의 너비·높이, 칸 사이를 넣는다. 종이의 가운데에 놓으므로 왼쪽과 오른쪽, 위와 아래의 여백이 같은 용지에 맞는다. 처음 값은 정해 둔 것이다. 574차: 인쇄에 쓴 값은 이 브라우저에 기억한다(labelstore.ts)
 * - 593차: 가구가 여럿인 모형이면(furnview.ts) 부품 하나하나가 어느 가구의 것인지 번호와 이름을 적고, 가구마다 모아 찍을 수 있다. 똑같은 가구가 셋이어도 이름표 하나는 그 가운데 하나의 것이다:
 *   줄의 몇째 부품인지로 정하므로 개수가 가구마다의 부품 수와 같다. 가구를 나누지 않은 모형은 전과 같다
 * - 595차: 원판 배치에서 남은 부품을 켜서 만들기로 한 부품이면 재질 칸에 「남은 부품 7번(가구 3)에서」를 적는다
 * - 619차: 고르면 부품 한 장마다 다른 QR을 넣는다(piecetag.ts · qr.ts). 작업장 화면에서 읽어 그 한 장을 찾는다. 파일과 부품의 이름은 적지 않는다. 칸 하나가 인쇄 점 넷보다 작아지면 읽히지 않을 수 있어 그렇다고 말하고, 600 dpi에서도 그러면 넣지 않는다(DENSO WAVE의 권고: 칸 하나에 점 넷 이상, 둘레의 여백 네 칸)
 * - 긴 이름은 자르지 않는다: 칸에 들어갈 때까지 줄을 바꾸고 글자를 줄인다(fitText — 글자 폭은 여러 글꼴에서 잰 위끝으로 셈한다)
 */
import { safeStorage } from './backdrop';
import { h } from './dom';
import type { SkpDoc } from './doc';
import { printPages } from './exporter';
import type { EdgeView, PlateCut } from './edgeview';
import { isAppName, isolateText } from './filetext';
import { fmtCount, fmtNum } from './format';
import { uiText } from './i18n';
import { loadLabels, loadLabelUnits, readLabels, saveLabels, saveLabelUnits, type LabelField, type LabelPaper, type LabelTyped } from './labelstore';
import { type Owners, type Unit, unitText } from './owners';
import { groupSection, hint } from './panel';
import { noTextOf } from './partno';
import type { Tagger } from './piecetag';
import { tagText } from './piecetag';
import { PAPERS } from './printscale';
import { qrOf, qrPath, QUIET, sideOf, versionFor } from './qr';
import type { Turn } from '../convert/nest';
import type { PlateList, PlateLoop } from './protocol';
import type { Picks, RecutView } from './recut';
import { plainUnit, usesDecimalComma, type UnitsDisplay } from './units';

type Field = LabelField;
/** 넣은 값: 다른 파일을 열어도 이 창에서는 남고, 인쇄에 쓴 것은 이 브라우저에 기억한다(labelstore.ts) */
const typed: Partial<Record<'mm' | 'in', LabelTyped>> = {};
let chosen: ReturnType<typeof loadLabelUnits> | null = null;
/** 처음으로(시험) */
export const resetLabels = (): void => {
  (['mm', 'in'] as const).forEach((u) => delete typed[u]);
  chosen = null;
};

/** 글자 폭의 위끝(글자 높이의 배): 다섯 언어의 글꼴에서 보통·굵은 글씨로 잰 값보다 작지 않게. 일본어 글꼴은 그리스·키릴 글자도 1이고, 그림글자는 작을수록 넓다 */
const wide = (c: string): number =>
  /[\p{Mn}\p{Cf}]/u.test(c) ? 0 : /[\u{1f000}-\u{1ffff}]/u.test(c) ? 1.4 : /[ !()[\]{}|.,:;'Iijlft]/.test(c) ? 0.45 : /[WmŴÆŒæœ™‰]/.test(c) ? 1.15 : /[A-LN-ZÀ-ÅÇ-ÖØ-Þ]/.test(c) ? 0.85 : /[a-z0-9"#$*+\-/<=>?\\^_`~ß-åç-ÿ°·×]/.test(c) ? 0.72 : 1;
/**
 * 너비가 room(글자 높이의 배)인 칸에서 몇 줄이 되는지: 낱말은 빈칸에서만 넘기고, 한 줄보다 긴 낱말만 가운데서 나눈다(overflow-wrap: anywhere).
 * 한글·한자는 글자마다 나뉘니 이보다 줄이 적다. 줄의 끝이나 처음에 못 오는 부호가 있어 나눈 줄에는 한 글자쯤 남는다
 */
function linesOf(words: readonly (readonly number[])[], room: number): number {
  let [lines, at] = [1, 0];
  for (const w of words) {
    const all = w.reduce((n, c) => n + c, 0);
    if (at && at + 0.45 + all <= room) at += 0.45 + all;
    else {
      if (at) [lines, at] = [lines + 1, 0];
      if (all <= room) at = all;
      else for (const c of w) if (at && at + c > room - 1) [lines, at] = [lines + 1, c]; else at += c;
    }
  }
  return lines;
}
/** 칸(mm)에 다 들어가는 글자 높이(mm): most에서 줄여 간다. one이면 줄을 바꾸지 않는 칸(CSS nowrap) */
export function fitText(s: string, width: number, height: number, most: number, one = false): number {
  const words = (one ? [s] : s.trim().split(/[ \t\r\n]+/)).map((w) => [...w].map(wide));
  for (let size = Math.min(most, height / 1.2); ; size *= 0.94) {
    const room = width / size;
    if (one ? words[0]!.reduce((n, c) => n + c, 0) <= room : linesOf(words, room) * 1.2 * size <= height + 1e-9) return size;
  }
}
export const mmText = (v: number): string => `${+v.toFixed(3)}mm`;
/** 앞에서 보이는 윤곽·구멍·홈(573차: 접시 자리와 V홈 등의 입구도)의 길(파일 단위, 왼쪽 아래가 0, 0 — y는 위로) */
export function outlinePath(loops: readonly PlateLoop[]): string {
  const n = (v: number): string => String(+v.toFixed(3));
  const at = ([x, y]: readonly [number, number]): string => `${n(x)} ${n(-y)}`;
  return loops
    .filter((l) => /^(OUTLINE$|HOLES$|POCKET|DRILL|SINK|VEE|FOLD|DOVETAIL|TSLOT|EDGE)/.test(l.layer))
    .flatMap((l) =>
      l.segs.map((s) => {
        if (s.kind === 'line') return `M${at(s.a)}L${at(s.b)}`;
        const { c, r } = s;
        if (s.kind === 'circle') return `M${at([c[0] - r, c[1]])}a${n(r)} ${n(r)} 0 1 0 ${n(2 * r)} 0a${n(r)} ${n(r)} 0 1 0 ${n(-2 * r)} 0`;
        // 호는 반시계(y가 위) → 그림에서는 sweep 0
        const p = (t: number): [number, number] => [c[0] + r * Math.cos(t), c[1] + r * Math.sin(t)];
        const span = (((s.to - s.from) % (2 * Math.PI)) + 2 * Math.PI) % (2 * Math.PI);
        return `M${at(p(s.from))}A${n(r)} ${n(r)} 0 ${span > Math.PI ? 1 : 0} 0 ${at(p(s.to))}`;
      }),
    )
    .join('');
}

/** 이름표 하나의 글(그림 빼고) */
export interface LabelText {
  no: string;
  nth: string;
  name: string;
  size: string;
  /** 575차: 재단 크기(테이프의 두께를 넣었을 때만) */
  cut?: string;
  mats: string;
  /** 593차: 든 가구. 611차: 무늬를 이은 묶음과 몇째가 그 앞에 온다: 같은 번호끼리도 바꾸면 안 된다 */
  unit?: string;
  /** 결을 적나. cross(615차): 결이 짧은 쪽이다 */
  grain: boolean | 'cross';
  /** 그림이 될 줄 */
  row: number;
  /** 619차: QR에 적을 글 */
  qr?: string;
  /** 609차: 모은 목록의 것이다. 한 탭에 이 파일의 이름표와 함께 펴 둘 수 있어 그림의 이름을 가른다 */
  site?: true;
}
const shapeId = (row: number, site?: true): string => `${site ? 'site' : 'label'}-shape-${row}`;
export function labelTexts({ rows }: Pick<PlateList, 'rows'>, u: UnitsDisplay, free: (row: number) => Turn, edging: ReadonlySet<string> = new Set(), cut: (row: number) => PlateCut | null = () => null, picks: Picks | null = null, own: { owner(row: number, nth: number): Unit | null; by: boolean; site?: true } | null = null, from: (row: number, nth: number) => string = () => '', /** 611차: 무늬를 이은 묶음과 몇째 */ run: (row: number, nth: number) => string = () => '', /** 619차 */ tags: Tagger | null = null): LabelText[] {
  const { per, name: unit } = plainUnit(u);
  const area = (mm: readonly number[], digits: number): string => `${mm.map((v) => fmtNum(v / per, digits + Math.ceil(Math.log10(per)))).join(' × ')} ${unit}`;
  const plain = (s: string): string => (isAppName(s) ? uiText(s) : isolateText(s));
  const edge = uiText('엣지 {0}');
  const said = new Map<Unit | null, string>();
  const unitOf = (u: Unit | null): string => { let s = said.get(u); if (s === undefined) said.set(u, (s = unitText(u))); return s; };
  /** 가구 번호(어느 가구에도 들지 않은 것은 끝에) */
  const at: number[] = [];
  const all = rows.flatMap((r, row) => {
    const c = cut(row);
    const size = area(r.size, 1);
    const same = { no: noTextOf(rows, row), size: c ? uiText(`마감 ${size}`) : size, ...(c ? { cut: uiText('why' in c ? '재단 크기를 셈하지 못함' : `재단 ${area([...c.size, r.size[2]], 2)}`) } : {}), mats: [r.mats.map(plain).join(' / '), ...(r.rims ?? []).flatMap(({ mat }) => (edging.has(mat) ? [edge.replace('{0}', () => plain(mat))] : []))].filter(Boolean).join(' · '), grain: !!r.bar || (free(row) === 'cross' ? ('cross' as const) : !free(row)), row };
    const nths = picks ? (picks.get(row) ?? []) : Array.from({ length: r.count }, (_, k) => k);
    return nths.map((k) => {
      const u = own?.owner(row, k) ?? null;
      at.push(u?.no ?? Infinity);
      const tag = tags?.of(row, k);
      return { ...same, nth: `${fmtCount(k + 1)}/${fmtCount(r.count)}`, name: plain(r.names[r.who?.[k] ?? 0]!), mats: [same.mats, from(row, k)].filter(Boolean).join(' · '), ...(own || run(row, k) ? { unit: [run(row, k), own ? unitOf(u) : ''].filter(Boolean).join(' · ') } : {}), ...(tag ? { qr: tagText(tag) } : {}), ...(own?.site ? { site: true as const } : {}) };
    });
  });
  // 같은 가구 안에서는 부품 번호의 차례 그대로다
  return own?.by ? [...all.keys()].sort((a, b) => (at[a] === at[b] ? a - b : at[a]! - at[b]!)).map((i) => all[i]!) : all;
}
/** 이름표에 넣을 수 있는 QR의 한 변(mm, 둘레의 여백까지): 그림의 자리를 나눠 쓴다 */
export const qrSide = (w: number, ht: number): number => { const pad = Math.min(2, 0.07 * Math.min(w, ht)); const [W, H] = [w - 2 * pad, ht - 2 * pad]; return W >= 1.3 * H ? Math.min(0.34 * W, 0.62 * H) : Math.min(0.39 * H, 0.5 * W); };
/** 칸 하나의 크기(mm). 글이 없거나 너무 길면 0 */
export const qrCell = (texts: readonly LabelText[], w: number, ht: number): number => { const v = texts.reduce((m, t) => Math.max(m, t.qr ? versionFor(t.qr) : 0), 0); return v ? qrSide(w, ht) / (sideOf(v) + 2 * QUIET) : 0; };
/** 인쇄 점 넷이 칸 하나가 되는 크기(mm): 600 dpi와 300 dpi */
export const [DOTS_600, DOTS_300] = [0.17, 0.33];
/** 이름표 하나: 칸의 크기에 맞춘 상자들. 넓으면 그림이 오른쪽, 높으면 아래 */
export function labelNode(t: LabelText, w: number, ht: number): HTMLElement {
  const pad = Math.min(2, 0.07 * Math.min(w, ht));
  const [W, H] = [w - 2 * pad, ht - 2 * pad];
  const flat = W >= 1.3 * H;
  const [tw, th] = flat ? [0.63 * W, H] : [W, 0.58 * H];
  const box = (cls: string, x: number, y: number, bw: number, bh: number, size: number, ...kids: (Node | string)[]): HTMLElement =>
    h('div', { class: cls, style: `left:${mmText(pad + x)};top:${mmText(pad + y)};width:${mmText(bw)};height:${mmText(bh)};font-size:${mmText(size)}` }, ...kids);
  const text = (cls: string, y: number, share: number, most: number, s: string, one = false): HTMLElement | null => (s ? box(cls, 0, y * th, tw, share * th, fitText(s, tw, share * th, most * th, one), s) : null);
  // 575차: 재단 크기와 마감 크기는 같은 글자 크기로(짧은 쪽만 커 보이지 않게)
  const sizes = t.cut ? [t.cut, t.size] : [t.size];
  const [y, share, most] = t.cut ? [0.55, 0.13, 0.11] : [0.66, 0.16, 0.13];
  // 593차: 가구는 번호 바로 아래에 굵게(자른 뒤 이것으로 모은다). 번호와 이름의 자리를 조금씩 나눠 쓴다
  const [top, y0, high] = t.unit ? [0.23, t.cut ? 0.38 : 0.41, t.cut ? 0.16 : 0.24] : [0.28, 0.3, t.cut ? 0.24 : 0.34];
  const fit = sizes.reduce((m, x) => Math.min(m, fitText(x, tw, share * th, most * th, true)), Infinity);
  const no = fitText(`${t.no} ${t.nth}`, tw, top * th, (top - 0.04) * th, true);
  const code = t.qr && qrCell([t], w, ht) >= DOTS_600 ? qrOf(t.qr) : null;
  const q = code ? qrSide(w, ht) : 0;
  // QR은 오른쪽 아래 귀에. 넓은 이름표에서는 그림이 그 위, 높은 이름표에서는 왼쪽으로 줄어든다
  const [fx, fy, fw, fh] = flat ? [tw + 0.03 * W, 0, 0.34 * W, H - q] : [0, th + 0.03 * H, W - q, 0.39 * H];
  const grain = t.grain ? Math.min(0.17 * fh, 3.2) : 0;
  const pic = box('label-pic', fx, fy, fw, fh - grain, 1);
  const use = `<svg aria-hidden="true"><use href="#${shapeId(t.row, t.site)}"/></svg>`;
  pic.innerHTML = use;
  return h(
    'div',
    { class: 'label', style: `width:${mmText(w)};height:${mmText(ht)}` },
    box('label-no', 0, 0, tw, top * th, no, h('b', {}, t.no), ` ${t.nth}`),
    t.unit ? text('label-unit', 0.24, y0 - 0.25, 0.13, t.unit) : null,
    text('label-name', y0, high, t.cut ? 0.14 : 0.16, t.name),
    ...sizes.map((x, k) => box('label-size', 0, (y + 0.14 * k) * th, tw, share * th, fit, x)),
    text('label-mats', 0.83, 0.17, 0.1, t.mats),
    pic,
    code ? codeNode(code, pad + W - q, pad + H - q, q) : null,
    grain ? box('label-grain', fx, fy + fh - grain, fw, grain, 0.8 * grain, t.grain === 'cross' ? `↑ ${uiText('결')} ↓` : `← ${uiText('결')} →`) : null,
  );
}
/** 칸들만의 그림이다(파일 글 없음). 여백은 viewBox에 들었다 */
function codeNode(code: Parameters<typeof qrPath>[0], x: number, y: number, side: number): HTMLElement {
  const { d, view } = qrPath(code);
  const el = h('div', { class: 'label-qr', style: `left:${mmText(x)};top:${mmText(y)};width:${mmText(side)};height:${mmText(side)}` });
  const svg = `<svg aria-hidden="true" viewBox="${view}" shape-rendering="crispEdges"><path fill="#000" d="${d}"/></svg>`;
  el.innerHTML = svg;
  return el;
}
/** 윤곽 그림을 한 번씩만 적은 것. use로 부른 그림에는 바깥 조상을 적은 CSS 규칙이 닿지 않아 선은 속성으로 적는다 */
export function shapesNode(shapes: readonly (readonly PlateLoop[])[], rows: readonly number[], list: Pick<PlateList, 'rows' | 'unit'>, bold?: (row: number) => PlateLoop[], site?: true): HTMLElement {
  const per = list.unit === 'in' ? 25.4 : 1;
  const el = h('div', { class: 'label-shapes', 'aria-hidden': 'true' });
  const all = rows.map((row) => {
    const [l, w] = list.rows[row]!.size.map((v) => v / per) as [number, number];
    const edges = bold?.(row) ?? [];
    const m = (edges.length ? 0.03 : 0.01) * l;
    const thick = edges.length ? `<path fill="none" stroke="#000" stroke-width="3.5" vector-effect="non-scaling-stroke" d="${outlinePath(edges)}"/>` : '';
    return `<symbol id="${shapeId(row, site)}" viewBox="${[-m, -w - m, l + 2 * m, w + 2 * m].map((v) => +v.toFixed(3)).join(' ')}"><path fill="none" stroke="#000" vector-effect="non-scaling-stroke" d="${outlinePath(shapes[row] ?? [])}"/>${thick}</symbol>`;
  });
  // 줄 번호와 좌표뿐이다(파일 글 없음)
  const svg = `<svg width="0" height="0">${all.join('')}</svg>`;
  el.innerHTML = svg;
  return el;
}
/** 인쇄할 쪽들. 종이 가운데에 칸을 놓고, 첫 장은 skip칸을 비운다 */
export const labelSheet = (texts: readonly LabelText[], shapes: readonly (readonly PlateLoop[])[], list: Pick<PlateList, 'rows' | 'unit'>, p: LabelPaper, bold?: (row: number) => PlateLoop[]): HTMLElement =>
  labelPages(texts.map((t) => labelNode(t, p.width, p.height)), p, shapesNode(shapes, [...new Set(texts.map((t) => t.row))], list, bold, texts[0]?.site));
/** 606차: 이름표들을 용지에 놓는다(부품과 출고 묶음이 함께 쓴다) */
export function labelPages(labels: readonly HTMLElement[], p: LabelPaper, ...first: HTMLElement[]): HTMLElement {
  const [w, tall] = PAPERS[p.paper]!;
  const [x0, y0] = [(w - p.cols * p.width - (p.cols - 1) * p.gapX) / 2, (tall - p.rows * p.height - (p.rows - 1) * p.gapY) / 2];
  const sheet = h('div', { class: 'print-sheet print-labels', 'aria-hidden': 'true', 'data-i18n-skip': '', translate: 'no' }, h('style', {}, `@page{size:${w}mm ${tall}mm;margin:0}`), ...first);
  let page: HTMLElement | null = null;
  const room = p.cols * p.rows;
  labels.forEach((el, i) => {
    const k = (i + p.skip) % room;
    // 마지막 쪽 뒤에 빈 쪽이 나오지 않게 종이보다 조금 낮게
    if (!page || !k) sheet.append((page = h('div', { class: 'label-page', style: `width:${w}mm;height:${tall - 0.5}mm` })));
    el.style.left = mmText(x0 + (k % p.cols) * (p.width + p.gapX));
    el.style.top = mmText(y0 + Math.floor(k / p.cols) * (p.height + p.gapY));
    page.append(el);
  });
  return sheet;
}

/** 619차: QR의 칸이 작을 때의 말 */
const tooSmall = (cell: number): string => (!cell || cell >= DOTS_300 ? '' : cell >= DOTS_600 ? `QR의 칸 하나가 ${fmtNum(cell, 2)} mm입니다. 300 dpi 이름표 프린터로 뽑으면 읽히지 않을 수 있습니다. 0.33 mm가 넘게 이름표를 키우거나 600 dpi로 뽑으세요.` : `QR의 칸 하나가 ${fmtNum(cell, 2)} mm라 읽히지 않습니다. QR을 넣지 않았습니다. 이름표를 키우세요.`);

export class LabelView {
  private readonly unit: 'mm' | 'in';
  private list: PlateList | null = null;
  private shapes: readonly (readonly PlateLoop[])[] = [];
  /** 593차: 그려 둔 묶음에 가구의 것을 다시 맞춘다 */
  private again: (() => void) | null = null;

  constructor(
    private readonly d: SkpDoc,
    /** 재단 배치에서 돌려도 되게 한 부품인가 */
    private readonly free: (row: number) => Turn,
    private readonly edges: Pick<EdgeView, 'chosen' | 'cut' | 'cutting' | 'loops' | 'seen'>,
    private readonly recut?: Pick<RecutView, 'picks' | 'notice'>,
    /** 593차: 가구를 나눈 것(아직 받지 않았으면 null)과, 나누는 중이면 기다릴 것 */
    private readonly furn: () => Owners | null = () => null,
    private readonly wait: () => Promise<unknown> | null = () => null,
    /** 594차: 부품 번호를 적은 종이를 인쇄했다 */
    private readonly out: () => void = () => {},
    /** 595차: 원판 배치에서 어느 남은 부품을 켜서 만들기로 했나 */
    private readonly from: () => (row: number, nth: number) => string = () => () => '',
    private readonly run: () => (row: number, nth: number) => string = () => () => '',
    /** 619차: QR에 적을 것(아직 부품을 나누지 않았으면 null)과, 그것을 받기 */
    private readonly tags: () => Tagger | null = () => null,
    private readonly want: () => Promise<unknown> = () => Promise.resolve(),
  ) {
    this.unit = ['in', 'ft', 'yd'].includes(plainUnit(d.units).name) ? 'in' : 'mm';
  }

  set(list: PlateList | null, shapes: readonly (readonly PlateLoop[])[] = []): void {
    this.list = list;
    this.shapes = shapes;
    this.again = null;
  }
  /** 593차: 가구를 나눈 것이 달라졌다 */
  regroup(): void {
    this.again?.();
  }

  private comma(): boolean {
    return usesDecimalComma(document.documentElement.lang);
  }
  private typed(): LabelTyped {
    return (typed[this.unit] ??= loadLabels(safeStorage(), this.unit, this.comma()));
  }

  render(body: HTMLElement): void {
    if (!this.list) return;
    const list = this.edges.seen(this.list);
    const v = this.typed();
    const pick = (chosen ??= loadLabelUnits(safeStorage()));
    // 609차: 모은 목록의 이름표에는 현장의 이름을 늘 적는다
    const site = this.furn()?.units[0]?.site;
    let texts: LabelText[] = [];
    const bold = (row: number): PlateLoop[] => this.edges.loops(row);
    const form = h('form', { class: 'nest-form label-form', novalidate: true });
    const error = h('p', { class: 'nest-error', id: site ? 'pool-label-error' : 'label-error', role: 'alert', hidden: true });
    const sum = h('p', { class: 'cmp-status label-sum', role: 'status' });
    const show = h('div', { class: 'label-show', 'aria-hidden': 'true', 'data-i18n-skip': '' });
    const small = h('p', { class: 'hint label-small', role: 'status', hidden: true, 'data-i18n-skip': '' });
    const calm = (): void => {
      error.hidden = true;
      for (const x of form.querySelectorAll('[aria-invalid]')) {
        x.removeAttribute('aria-invalid');
        x.removeAttribute('aria-describedby');
      }
    };
    let last = '';
    /** 몇 장인지와 첫 이름표의 본 */
    const update = (): void => {
      const furn = this.furn();
      const many = !!furn?.units.length;
      texts = labelTexts(list, this.d.units, this.free, this.edges.chosen, (row) => this.edges.cut(row), this.recut?.picks() ?? null, many && (pick.on || site) ? { owner: (row, nth) => furn!.owner(row, nth), by: pick.by, ...(site ? { site } : {}) } : null, this.from(), this.run(), pick.qr ? this.tags() : null);
      split.hidden = !many;
      by.disabled = !pick.on && !site;
      const p = readLabels(v, this.unit, this.comma());
      small.textContent = 'why' in p || !pick.qr ? '' : uiText(tooSmall(qrCell(texts, p.width, p.height)));
      small.hidden = !small.textContent;
      show.replaceChildren();
      const said = 'why' in p ? '' : `이름표 ${fmtCount(texts.length)}장 · 종이 ${fmtCount(Math.ceil((p.skip + texts.length) / (p.cols * p.rows)))}장`;
      // 같은 글을 다시 넣으면 화면 읽기가 거듭 읽는다(칸의 글은 번역층이 바꾸므로 넣은 글과 견준다)
      if (said !== last) sum.textContent = last = said;
      if ('why' in p || !texts.length) return;
      // 탭의 폭(약 72 mm)보다 넓은 이름표는 줄여 보인다
      const k = Math.min(1, 72 / p.width);
      const el = labelNode(texts[0]!, p.width, p.height);
      el.style.transform = `scale(${+k.toFixed(4)})`;
      show.style.height = mmText(p.height * k);
      show.append(shapesNode(this.shapes, [texts[0]!.row], list, bold, site), el);
    };
    const cell = (f: Field, name: string): HTMLElement => {
      const input = h('input', { type: 'text', class: 'nest-input', 'data-label': f, autocomplete: 'off', autocapitalize: 'off', autocorrect: 'off', spellcheck: 'false', enterkeyhint: 'go' });
      input.value = v[f];
      input.addEventListener('input', () => {
        v[f] = input.value;
        calm();
        update();
      });
      return h('label', { class: 'nest-field' }, h('span', {}, name), input);
    };
    const paper = h('select', { class: 'nest-input', 'data-label': 'paper' }, ...Object.entries(PAPERS).map(([value, [, , name]]) => h('option', { value }, name)));
    paper.value = v.paper;
    paper.addEventListener('change', () => {
      v.paper = paper.value;
      calm();
      update();
    });
    const u = this.unit;
    const on = h('input', { type: 'checkbox', 'data-label': 'unit' });
    on.checked = pick.on;
    on.addEventListener('change', () => {
      pick.on = on.checked;
      update();
    });
    const by = h('select', { class: 'nest-input', 'data-label': 'order' }, h('option', { value: '' }, '부품 번호의 차례'), h('option', { value: 'unit' }, site ? '현장마다 모아서' : '가구마다 모아서'));
    by.value = pick.by ? 'unit' : '';
    by.addEventListener('change', () => {
      pick.by = by.value === 'unit';
      update();
    });
    // 619차: 부품을 알아볼 것은 가구를 나누는 조각이 준다. 고르면 받아 와 본에 넣는다
    const qr = h('input', { type: 'checkbox', 'data-label': 'qr' });
    qr.checked = pick.qr;
    const fetch_ = async (): Promise<void> => { if (!pick.qr || this.tags()) return; await this.want(); if (form.isConnected) update(); };
    qr.addEventListener('change', () => {
      pick.qr = qr.checked;
      update();
      void fetch_();
    });
    const code = h('div', {}, h('label', { class: 'prow opt' }, qr, h('span', { class: 'name' }, 'QR 넣기')), hint('부품 한 장마다 다른 QR입니다. 「작업장」에서 휴대폰의 카메라나 사진으로 읽으면 그 한 장을 찾아 표시합니다. 번호와 몇째인지, 파일과 부품을 알아보는 표시만 들어 있고 이름과 주소는 없습니다.'), small);
    const split = h(
      'div',
      { class: 'label-units', hidden: true },
      site ? null : h('label', { class: 'prow opt' }, on, h('span', { class: 'name' }, '가구 번호와 이름 넣기')),
      h('div', { class: 'nest-fields' }, h('label', { class: 'nest-field' }, h('span', {}, '찍는 차례'), by)),
      hint(site ? '이름표마다 어느 현장의 어느 가구에 드는 부품인지 적습니다. 번호 앞의 글자가 현장입니다.' : '자른 판을 가구마다 모을 수 있게 이름표마다 어느 가구의 부품인지 적습니다. 똑같은 가구가 여럿이어도 하나씩 정합니다. 나눈 것은 「가구 나누기」에서 고칩니다.'),
    );
    form.append(
      h('div', { class: 'nest-fields' }, h('label', { class: 'nest-field' }, h('span', {}, '종이'), paper), cell('skip', '첫 장에서 비울 칸'), cell('cols', '가로 칸 수'), cell('rows', '세로 칸 수'), cell('width', `이름표 너비(${u})`), cell('height', `이름표 높이(${u})`), cell('gapX', `가로 사이(${u})`), cell('gapY', `세로 사이(${u})`)),
      split,
      code,
      error,
      sum,
      show,
      h('div', { class: 'file-acts' }, h('button', { class: 'mini-btn label-go', type: 'submit' }, '인쇄')),
    );
    form.addEventListener('submit', (e) => {
      e.preventDefault();
      const p = readLabels(v, this.unit, this.comma());
      if ('why' in p) {
        const input = form.querySelector<HTMLInputElement>(`[data-label="${p.field}"]`)!;
        error.replaceChildren(p.why);
        error.hidden = false;
        input.setAttribute('aria-invalid', 'true');
        input.setAttribute('aria-describedby', error.id);
        input.focus();
        input.select();
      } else {
        saveLabels(safeStorage(), this.unit, this.comma(), v);
        if (this.furn()?.units.length || pick.qr || qr.dataset.was) saveLabelUnits(safeStorage(), pick);
        if (pick.qr) qr.dataset.was = '1';
        const print = (): void => {
          if (texts.some((t) => t.unit)) this.furn()?.pin?.();
          printPages(labelSheet(texts, this.shapes, list, p, bold));
          this.out();
        };
        // 가구를 나누는 중이면 그것까지. 그사이 목록을 다시 찾았거나 접었으면 그만둔다
        const wait = this.wait() ?? (pick.qr && !this.tags() ? this.want() : null);
        if (wait) void wait.then(() => { if (!form.isConnected) return; update(); print(); });
        else print();
      }
    });
    this.again = update;
    update();
    void fetch_();
    body.append(
      groupSection(
        '이름표 인쇄',
        h(
          'div',
          { class: 'nest labels' },
          hint('부품 하나마다 이름표를 한 장씩 만듭니다. 번호는 「부품」 목록·DXF·CSV·재단 배치와 같고, 그 옆은 같은 부품 가운데 몇째인지입니다. 윤곽은 DXF와 같은 쪽에서 본 모양입니다.'),
          hint('결은 부품의 긴 쪽으로 적고, 짧은 쪽을 결에 맞춘 부품에는 ↑ ↓로 적습니다. 「원판에 앉히기」에서 돌려도 되게 한 부품에는 적지 않습니다.'),
          ...(this.edges.chosen.size ? [hint('굵은 선은 엣지로 고른 재질의 변입니다.')] : []),
          ...(this.edges.cutting ? [hint('크기는 재단 크기와 마감 크기를 두 줄로 적습니다. 윤곽은 마감 모양입니다.')] : []),
          ...(this.recut?.notice() ?? []),
          form,
          hint('종이의 가운데에 놓으므로 마주 보는 여백이 서로 같은 이름표 용지에 맞습니다. 처음 값은 정해 둔 것이니 쓰는 용지에 맞게 고치고, 인쇄 창에서 배율은 100%, 여백은 없음으로 두세요.'),
          hint('인쇄에 쓴 값은 「첫 장에서 비울 칸」을 빼고 이 브라우저에 기억해 두고 다음에도 씁니다.'),
        ),
      ),
    );
  }
}
