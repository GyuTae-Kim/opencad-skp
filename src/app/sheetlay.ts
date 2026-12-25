/**
 * 600차: 「도면 한 벌」(sheetsview.ts)의 쪽 — 그림들을 종이에 나눠 놓고, 표제란 · 그림 이름 · 도면 목록을 만든다. 선은 sheetscene.ts가 셈한다
 *
 * - 종이의 방향이 같은 그림이 이어지는 동안만 한 장에 함께 놓는다. 방향이 바뀌면 새 장이다
 * - 표제란은 쪽마다 아래에 같은 자리로. 한 장에 여럿이면 도면 이름과 축척은 그림마다 아래에 적고, 표제란에는 몇 번부터 몇 번인지 적는다
 * - 축척이 있는 그림에는 막대를 둔다: 인쇄 창이 크기를 바꿨는지 자로 잴 수 있게(561차)
 * - 글은 앱 글을 지금 언어로 옮겨 넣은 것이고, 파일과 사람이 적은 글은 옮기지 않는다
 */
import { h } from './dom';
import { labelBoxOrigin } from './exportimage';
import { fileText as F, type Mixed } from './filetext';
import { fmtCount } from './format';
import { mixNodes, uiText } from './i18n';
import { markPath } from './dimmarks';
import { svgEl } from './overlay';
import { MARGIN, PAPERS, scaleBar, scaleName } from './printscale';
import { type Lines, PX } from './sheetscene';
import { plainUnit, type UnitsDisplay, usesDecimalComma } from './units';

export type Paper = 'a4' | 'a3' | 'letter';
export type Turn = 'l' | 'p';
export const PAPER_NAMES: Record<Paper, string> = { a4: 'A4', a3: 'A3', letter: 'Letter' };
export const PERS = [1, 2, 4] as const;
export type Per = (typeof PERS)[number];
/** 표제란의 높이, 그림 사이와 테두리 안쪽의 틈, 그림 아래 이름의 높이(mm) */
const [STRIP, GAP, NAME] = [17, 4, 9];
/** 반올림 때문에 빈 쪽이 하나 더 나오지 않게 남기는 높이 */
const SPARE = 2;

/** 여백을 뺀 쪽의 크기 */
export const sheetSize = (paper: Paper, turn: Turn): [w: number, tall: number] => {
  const [w, tall] = PAPERS[`${paper}${turn}`]!;
  return [w - 2 * MARGIN, tall - 2 * MARGIN - SPARE];
};
export interface Slot {
  x: number;
  y: number;
  size: [w: number, tall: number];
}
/** 그림 자리들(왼쪽 위에서 오른쪽 아래로, mm) */
export function slotsOf(paper: Paper, turn: Turn, per: Per): Slot[] {
  const [w, tall] = sheetSize(paper, turn);
  const [cols, rows] = per === 4 ? [2, 2] : per === 2 ? (turn === 'l' ? [2, 1] : [1, 2]) : [1, 1];
  const size: [number, number] = [(w - GAP * (cols + 1)) / cols, (tall - STRIP - GAP * (rows + 1)) / rows - NAME];
  return Array.from({ length: per }, (_, i) => ({ x: GAP + (i % cols) * (size[0] + GAP), y: GAP + Math.floor(i / cols) * (size[1] + NAME + GAP), size }));
}
/** 그림들을 쪽마다로: 방향이 같은 것끼리 이어서 per개씩 */
export function sheetsOf<T extends { turn: Turn }>(rows: readonly T[], per: Per): { turn: Turn; own: T[] }[] {
  const out: { turn: Turn; own: T[] }[] = [];
  for (const x of rows) {
    const last = out.at(-1);
    if (last && last.turn === x.turn && last.own.length < per) last.own.push(x);
    else out.push({ turn: x.turn, own: [x] });
  }
  return out;
}

/** 쪽마다 테두리와 표제란, 그 안의 그림 자리. 인쇄할 때만 쓰므로 첫 화면의 스타일에 두지 않고 쪽과 함께 넣는다. 길이는 종이의 mm다 */
export const SHEET_CSS = `
.sheet-page { position: relative; box-sizing: border-box; overflow: hidden; border: .35mm solid #000; color: #000; font: 11px/1.25 var(--font); }
.sheet-page + .sheet-page, .sheet-list + .sheet-list, .sheet-list + .sheet-page { break-before: page; }
.print-sheets .is-l { page: sheet-l; }
.print-sheets .is-p { page: sheet-p; }
.sheet-slot { position: absolute; }
.sheet-fig { position: relative; }
.sheet-fig > * { position: absolute; inset: 0; }
.print-sheet .sheet-fig img { width: 100%; max-width: none; height: 100%; max-height: none; margin: 0; object-fit: fill; }
.sheet-name { display: flex; gap: 2mm; align-items: baseline; height: 9mm; overflow: hidden; }
.sheet-name > b { flex: none; min-width: 5mm; padding: 0 1mm; border: .2mm solid #000; border-radius: 3mm; text-align: center; }
.sheet-name > span { flex: 1 1 0; overflow-wrap: anywhere; }
.sheet-name > svg { flex: none; align-self: flex-start; }
.sheet-scale { margin-left: 1mm; white-space: nowrap; }
.sheet-strip { position: absolute; right: 0; bottom: 0; left: 0; display: grid; grid-template: 1fr 1fr / 3fr 1.4fr 1.6fr 1.8fr 1fr; grid-template-areas: 'job job what what no' 'file scale who date page'; border-top: .35mm solid #000; }
.sheet-strip > div { overflow: hidden; padding: .6mm 1.2mm; border: 0 solid #000; border-width: 0 .18mm .18mm 0; line-height: 1.15; overflow-wrap: anywhere; }
.sheet-strip small { display: block; color: #444; font-size: 8px; }
`;

const g = (v: number): string => String(+v.toFixed(3));
const path = (l: readonly number[], tall: number, wide: number): SVGElement | null => {
  let d = '';
  for (let k = 0; k < l.length; k += 4) d += `M${g(l[k]!)} ${g(tall - l[k + 1]!)}L${g(l[k + 2]!)} ${g(tall - l[k + 3]!)}`;
  return d ? svgEl('path', { d, 'stroke-width': wide }) : null;
};
/** 선과 글의 그림(mm, y는 아래로) */
export function linesSvg({ size: [w, tall], solid, cut, notes, marks, words }: Lines): SVGSVGElement {
  const svg = svgEl('svg', { viewBox: `0 0 ${g(w)} ${g(tall)}`, width: `${g(w)}mm`, height: `${g(tall)}mm`, fill: 'none', stroke: '#000', 'stroke-linecap': 'round', 'stroke-linejoin': 'round' });
  svg.append(...[path(solid, tall, 0.2), path(cut, tall, 0.5), path(notes, tall, 0.13)].filter((x) => x !== null));
  // 끝 표시와 글은 화면처럼 화소로 놓은 것이다
  const px = svgEl('g', { transform: `scale(${1 / PX})` });
  const shapes = marks.map(markPath);
  px.append(svgEl('path', { d: shapes.map((s) => s.stroke).join(''), 'stroke-width': 0.8 }), svgEl('path', { d: shapes.map((s) => s.fill).join(''), fill: '#000', stroke: 'none' }));
  for (const { it, at } of words) {
    const lines = it.text.split('\n');
    const step = 1.2 * at.px;
    const align = at.angle ? 'center' : at.align;
    const oy = labelBoxOrigin(align, 0, step * lines.length + 2)[1];
    const text = svgEl('text', {
      x: g(at.x), y: g(at.y), 'font-size': g(at.px), 'text-anchor': align === 'right' || align === 'topLeft' ? 'start' : align === 'left' ? 'end' : 'middle', fill: '#000', stroke: '#fff', 'stroke-width': g(0.22 * at.px), 'paint-order': 'stroke',
      style: 'font-family:var(--font)', ...(it.bold ? { 'font-weight': 700 } : {}), ...(it.italic ? { 'font-style': 'italic' } : {}), ...(at.angle ? { transform: `rotate(${g(at.angle)} ${g(at.x)} ${g(at.y)})` } : {}),
    });
    lines.forEach((s, i) => {
      const line = svgEl('tspan', { x: g(at.x), y: g(at.y + oy + 1 + i * step + 0.9 * at.px) });
      line.textContent = s;
      text.append(line);
    });
    px.append(text);
  }
  svg.append(px);
  return svg;
}

/** 쪽에 놓을 그림 하나 */
export interface Picture {
  no: number;
  name: Mixed;
  scale: number | null;
  /** 음영 그림(그 자리에 꼭 맞게 자른 것)의 주소 */
  url: string | null;
  svg: SVGSVGElement;
}
/** 사람이 적은 것과 파일의 이름 */
export interface Title {
  job: string;
  who: string;
  file: string;
  units: UnitsDisplay;
}
const comma = (): boolean => usesDecimalComma(document.documentElement.lang);
/** 표에 적는 축척 */
export const scaleText = (scale: number | null): string => (scale === null ? uiText('축척 없음') : scaleName(scale, comma()));
const mm = (v: number): string => `${g(v)}mm`;

/** 축척 막대: 칸을 번갈아 채우고 끝에 모형의 길이를 적는다 */
function barSvg(scale: number, units: UnitsDisplay): SVGSVGElement {
  const { length, cells } = scaleBar(scale, units);
  const wide = length / scale;
  const { per, name } = plainUnit(units);
  const svg = svgEl('svg', { viewBox: `-1 0 ${g(wide + 14)} 5`, width: mm(wide + 14), height: '5mm', stroke: '#000', 'stroke-width': 0.15 });
  for (let i = 0; i < cells; i++) svg.append(svgEl('rect', { x: g((i * wide) / cells), y: 0.4, width: g(wide / cells), height: 1.2, fill: i % 2 ? '#fff' : '#000' }));
  const end = `${String(Number((length / per).toPrecision(6))).replace('.', comma() ? ',' : '.')} ${name}`;
  for (const [x, s] of [[0, '0'], [wide, end]] as const) {
    const t = svgEl('text', { x: g(x), y: 4.4, 'font-size': 2.4, 'text-anchor': 'middle', fill: '#000', stroke: 'none' });
    t.textContent = s;
    svg.append(t);
  }
  return svg;
}
const today = (): string => new Date().toLocaleDateString(document.documentElement.lang || undefined);
const cell = (area: string, label: string, value: Mixed): HTMLElement => h('div', { style: `grid-area:${area}` }, h('small', {}, uiText(label)), h('span', {}, ...mixNodes(value)));

/** 그림들이 놓인 쪽 하나 */
export function sheetPage(o: { paper: Paper; turn: Turn; per: Per; own: readonly Picture[]; title: Title; page: number; pages: number }): HTMLElement {
  const [w, tall] = sheetSize(o.paper, o.turn);
  const { own, title } = o;
  const slots = slotsOf(o.paper, o.turn, o.per);
  const [first, last] = [own[0]!, own.at(-1)!];
  const one = own.length === 1;
  const same = own.every((x) => x.scale === first.scale);
  return h(
    'section',
    { class: `sheet-page is-${o.turn}`, style: `width:${mm(w)};height:${mm(tall)}` },
    ...own.map((x, i): HTMLElement => {
      const { x: left, y: top, size } = slots[i]!;
      return h(
        'div',
        { class: 'sheet-slot', style: `left:${mm(left)};top:${mm(top)};width:${mm(size[0])}` },
        h('div', { class: 'sheet-fig', style: `height:${mm(size[1])}` }, x.url && h('img', { src: x.url, alt: '' }), x.svg),
        h('div', { class: 'sheet-name' }, h('b', {}, String(x.no)), h('span', {}, h('span', {}, ...mixNodes(x.name)), ' ', h('span', { class: 'sheet-scale' }, scaleText(x.scale))), x.scale === null ? null : barSvg(x.scale, title.units)),
      );
    }),
    h(
      'div',
      { class: 'sheet-strip', style: `height:${mm(STRIP)}` },
      cell('job', '건명', [F(title.job)]),
      cell('what', '도면 이름', one ? first.name : [`그림 ${fmtCount(own.length)}개`]),
      cell('no', '도면 번호', [F(one ? String(first.no) : `${first.no}~${last.no}`)]),
      cell('file', '파일 이름', [F(title.file)]),
      cell('scale', '축척', [F(same ? scaleText(first.scale) : uiText('그림 아래'))]),
      cell('who', '작성자', [F(title.who)]),
      cell('date', '날짜', [F(today())]),
      cell('page', '쪽', [F(`${o.page} / ${o.pages}`)]),
    ),
  );
}

/** 도면 목록. 쪽은 packlay.ts가 나눈다 */
export function indexPage(rows: readonly { no: number; name: Mixed; scale: number | null; shade: boolean; page: number }[], title: Title): HTMLElement {
  const heads = ['도면 번호', '도면 이름', '축척', '그림', '쪽'];
  return h(
    'div',
    { class: 'print-list print-cover' },
    h('h1', {}, uiText('도면 목록')),
    title.job ? h('p', { class: 'draw-size' }, ...mixNodes([F(title.job)])) : null,
    h('p', {}, ...mixNodes([F(title.file)]), ` · ${today()}`, ...(title.who ? [' · ', ...mixNodes([F(title.who)])] : [])),
    h(
      'table',
      {},
      h('thead', {}, h('tr', {}, ...heads.map((x) => h('th', {}, uiText(x))))),
      h('tbody', {}, ...rows.map((r) => h('tr', {}, h('td', {}, String(r.no)), h('td', { class: 'is-name' }, ...mixNodes(r.name)), h('td', {}, scaleText(r.scale)), h('td', {}, uiText(r.shade ? '음영' : '선')), h('td', {}, String(r.page))))),
    ),
    h('p', { class: 'draw-how' }, uiText('「축척 없음」은 원근이나 비스듬히 본 그림이라 자로 재면 틀립니다.')),
  );
}
