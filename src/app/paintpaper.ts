/**
 * 622차: 칠할 부품의 표와 그림을 종이 · CSV · 엑셀 파일로, 부품 그림(칠할 데와 가릴 데)을 화면과 종이에. 셈은 paintjob.ts, 화면은 paintview.ts다.
 *
 * - 그림은 셈한 면 그대로다(coats.ts): 앞에서 본 것과 뒤에서 본 것. 뒤에서 본 것은 뒤집어 놓고 본 것이라 왼쪽과 오른쪽이 바뀐다
 * - 빗금은 다른 부품에 붙는 데(칠하지 않는다), 모눈은 막을 구멍과 홈이다. 색과 무늬의 뜻은 종이마다 적는다
 */
import type { Coat, CoatPiece } from '../convert/coats';
import { xlsx, type XlsxCell } from '../convert/xlsx';
import { h } from './dom';
import { printPages } from './exporter';
import { fmtCount } from './format';
import { uiText } from './i18n';
import { has } from './paintjob';
import { COLORS } from './paintstand';
import type { Faces } from './paintstore';
import { num, table, text } from './partscsv';
import { PAPERS } from './printscale';

/** 표의 한 줄. 넓이는 화면의 단위(m²나 ft²)로 */
export interface PaintLine {
  no: string;
  name: string;
  mats: string;
  /** 「1~3」 */
  nths: string;
  count: number;
  /** 앞 · 뒤 · 옆 · 안쪽의 칠할 넓이(고르지 않은 쪽은 null)와 가려진 넓이 */
  own: (number | null)[];
  hid: number[];
  one: number;
  flip: boolean;
  where: string;
}
export interface PaintSheet {
  title: string;
  /** m²나 ft², L이나 gal */
  area: string;
  vol: string;
  lines: readonly PaintLine[];
  paints: readonly { name: string; coats: number | null; litres: number | null; can: number | null; cans: number | null }[];
  sum: number;
  /** 온 부품을 한 번 늘어놓을 자리 */
  lay: number;
  notes: readonly string[];
  /** 그림들: 번호와 이름, 그림 */
  pics: readonly { name: string; svg: string }[];
}
export const SIDE_NAMES = ['앞', '뒤', '옆', '안쪽'] as const;
/** 그림의 앞 · 뒤와 칠하지 않는 면의 색: 3D의 색(paintstand.ts)을 흰 바탕에 옅게 한 것. 비치는 색으로 칠하면 삼각형의 금이 진하게 겹친다 */
const PALE = ['#8cc0dc', '#f4d48c'] as const;
const OFF = '#f0f0f0';
const round = (v: number): number => Math.round(1000 * v) / 1000;
const columns = (x: PaintSheet): string[] => [...['번호', '이름', '재질', '든 곳', '몇째', '개수'].map(uiText), ...SIDE_NAMES.map((s) => `${uiText(s)}(${x.area})`), ...SIDE_NAMES.map((s) => `${uiText('붙어서 가려진 넓이')}: ${uiText(s)}(${x.area})`), `${uiText('하나의 넓이')}(${x.area})`, `${uiText('모두의 넓이')}(${x.area})`, uiText('뒤집어 두 번')];
const cells = (x: PaintSheet): XlsxCell[][] => x.lines.map((r) => [r.no, r.name, r.mats, r.where, r.nths, r.count, ...r.own.map((v): XlsxCell => (v === null ? '' : round(v))), ...r.hid.map(round), round(r.one), round(r.one * r.count), r.flip ? uiText('예') : '']);
const paints = (x: PaintSheet): XlsxCell[][] => [[uiText('도료'), uiText('바르는 횟수'), `${uiText('드는 양')}(${x.vol})`, `${uiText('한 통')}(${x.vol})`, uiText('살 통')], ...x.paints.map((p): XlsxCell[] => [p.name, p.coats ?? '', p.litres === null ? '' : round(p.litres), p.can === null ? '' : round(p.can), p.cans ?? ''])];
export function paintCsv(x: PaintSheet, comma: boolean): string {
  const line = (r: readonly XlsxCell[]): string[] => r.map((v) => (typeof v === 'number' ? num(v, 3, comma) : text(v)));
  const [head, ...rest] = paints(x);
  return [table(columns(x).map((raw) => ({ raw })), cells(x).map(line), comma), table((head as string[]).map((raw) => ({ raw })), rest.map(line), comma).replace(/^\ufeff/, '')].join('\r\n');
}
export const paintXlsx = (x: PaintSheet): Promise<Blob> => xlsx([{ name: uiText('칠할 부품'), rows: [columns(x), ...cells(x)] }, { name: uiText('도료'), rows: paints(x) }]);

/** 한 문서에 여럿 그려도 겹치지 않게 무늬의 이름에 붙이는 수 */
let marks = 0;
/** 부품 하나의 앞과 뒤. 자세를 모르면(각재) 빈 글 */
export function faceSvg({ tris, lay }: CoatPiece, { side, opens, area, marks: glued }: Pick<Coat, 'side' | 'opens' | 'area' | 'marks'>, faces: Faces, glue: boolean): string {
  if (!lay) return '';
  const [xs, ys, z] = [new Float64Array(tris.length / 3), new Float64Array(tris.length / 3), new Float64Array(tris.length / 3)];
  let [x0, y0, x1, y1] = [Infinity, Infinity, -Infinity, -Infinity];
  for (let i = 0; i < xs.length; i++) {
    const p = [0, 1, 2].map((c) => tris[3 * i + c]! - lay[c]!);
    [xs[i], ys[i], z[i]] = [0, 1, 2].map((c) => p[0]! * lay[3 + 3 * c]! + p[1]! * lay[4 + 3 * c]! + p[2]! * lay[5 + 3 * c]!) as [number, number, number];
    [x0, y0, x1, y1] = [Math.min(x0, xs[i]!), Math.min(y0, ys[i]!), Math.max(x1, xs[i]!), Math.max(y1, ys[i]!)];
  }
  const [w, tall] = [x1 - x0, y1 - y0];
  const id = `paint-${++marks}`;
  const step = Math.max(w, tall) / 60;
  const n = (v: number): string => v.toFixed(1);
  const gap = Math.max(w, tall) / 12;
  // 넓은 판은 위아래로, 좁고 긴 판도 위아래로 둔다: 휴대폰 폭에서도 글을 읽는다
  const view = (s: 0 | 1): string => {
    const at = ([x, y]: readonly [number, number]): string => `${n(s ? x1 - x : x - x0)} ${n(y1 - y)}`;
    const path = (on: (i: number) => boolean): string => { let d = ''; for (let i = 0; i < area.length; i++) if (area[i] && on(i)) d += `M${[0, 1, 2].map((c) => at([xs[3 * i + c]!, ys[3 * i + c]!])).join('L')}z`; return d; };
    const fill = (d: string, color: string): string => (d ? `<path d="${d}" fill="${color}" stroke="${color}" stroke-width="${n(step / 20)}"/>` : '');
    const holes = path((i) => side[i] === 3 && opens[i] === s + 1);
    const l = glue ? [] : glued.filter((m) => m.side === s);
    return `<g transform="translate(0 ${n(s * (tall + gap))})"><rect width="${n(w)}" height="${n(tall)}" fill="none" stroke="#888" stroke-width="${n(step / 8)}"/>${fill(path((i) => side[i] === s), has(faces, s) ? PALE[s] : OFF)}${has(faces, 3) ? fill(holes, COLORS[3]) : holes ? `<path d="${holes}" fill="#ffffff"/><path d="${holes}" fill="url(#${id}-grid)"/>` : ''}${l.length ? `<path d="${l.map((m) => `M${m.p.map(at).join('L')}z`).join('')}" fill="#ffffff"/><path d="${l.map((m) => `M${m.p.map(at).join('L')}z`).join('')}" fill="url(#${id}-hatch)"/>` : ''}</g>`;
  };
  return `<svg viewBox="${n(-step)} ${n(-step)} ${n(w + 2 * step)} ${n(2 * tall + gap + 2 * step)}" aria-hidden="true"><defs><pattern id="${id}-hatch" width="${n(step)}" height="${n(step)}" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><path d="M0 0V${n(step)}" stroke="#333" stroke-width="${n(step / 3)}"/></pattern><pattern id="${id}-grid" width="${n(step)}" height="${n(step)}" patternUnits="userSpaceOnUse"><path d="M0 0H${n(step)}M0 0V${n(step)}" stroke="#333" stroke-width="${n(step / 4)}"/></pattern></defs>${view(0)}${view(1)}</svg>`;
}
/** 그림의 색과 무늬의 뜻 */
export function legend(): HTMLElement {
  const chip = (style: string, s: string): HTMLElement => h('li', {}, h('span', { class: `paint-chip ${style}`, 'aria-hidden': 'true' }), ' ', uiText(s));
  return h('ul', { class: 'paint-key', 'data-i18n-skip': '' }, chip('is-front', '칠할 앞'), chip('is-back', '칠할 뒤'), chip('is-inner', '칠할 구멍과 홈의 안쪽'), chip('is-off', '칠하지 않는 면'), chip('is-hatch', '빗금: 다른 부품에 붙는 데. 가리고 칠함'), chip('is-grid', '모눈: 구멍과 홈. 막고 칠함'));
}
export function printPaint(x: PaintSheet, paper: string): void {
  const [w, tall] = PAPERS[paper]!;
  const n = (v: number, digits = 3): string => num(v, digits, false);
  const td = (v: string | number, name = false): HTMLElement => h('td', name ? { class: 'is-name' } : {}, typeof v === 'number' ? fmtCount(v) : v);
  const grid = (head: readonly string[], rows: readonly HTMLElement[]): HTMLElement => h('div', { class: 'print-list print-table' }, h('table', {}, h('thead', {}, h('tr', {}, ...head.map((v) => h('th', {}, v)))), h('tbody', {}, ...rows)));
  const page = h('section', { class: 'step-doc' },
    h('p', { class: 'draw-doc' }, `${x.title} · ${new Date().toLocaleDateString(document.documentElement.lang || undefined)}`),
    h('h1', {}, uiText('칠할 부품')),
    ...x.notes.map((s) => h('p', {}, s)),
    ...(x.paints.length ? [h('h2', {}, uiText('도료')), grid([uiText('도료'), uiText('바르는 횟수'), `${uiText('드는 양')}(${x.vol})`, `${uiText('한 통')}(${x.vol})`, uiText('살 통')], x.paints.map((p) => h('tr', {}, td(p.name, true), td(p.coats ?? '–'), td(p.litres === null ? '–' : n(p.litres, 2)), td(p.can === null ? '–' : n(p.can)), h('td', {}, h('b', {}, p.cans === null ? '–' : fmtCount(p.cans))))))] : []),
    h('h2', {}, uiText('부품')),
    grid([uiText('번호'), uiText('이름'), uiText('몇째'), uiText('개수'), ...SIDE_NAMES.map(uiText), uiText('하나의 넓이'), uiText('모두의 넓이')], x.lines.map((r) => h('tr', {}, td(r.no), h('td', { class: 'is-name' }, r.name, ...(r.where ? [h('small', {}, ` ${r.where}`)] : [])), td(r.nths), td(r.count), ...r.own.map((v, k) => h('td', {}, v === null ? '–' : n(v), ...(r.hid[k]! >= 0.0005 ? [h('small', {}, ` (${n(r.hid[k]!)})`)] : []))), td(n(r.one)), h('td', {}, h('b', {}, n(r.one * r.count)))))),
    h('p', {}, uiText(`넓이는 한 번 칠할 때의 것(${x.area})이고, 괄호는 다른 부품에 붙어 가려지는 넓이입니다.`)),
    ...(x.pics.length ? [h('h2', {}, uiText('칠할 데와 가릴 데')), legend(), h('p', {}, uiText('위의 그림이 앞이고 아래가 뒤입니다. 뒤는 옆으로 뒤집어 놓고 본 것이라 왼쪽과 오른쪽이 바뀝니다. 칠하는 넓이는 빗금 친 데를 뺀 것입니다.')), h('div', { class: 'paint-pics' }, ...x.pics.map(({ name, svg }) => { const el = h('figure', {}, h('figcaption', {}, name)); const pic = h('div'); pic.innerHTML = svg; el.append(pic); return el; }))] : []));
  printPages(h('div', { class: 'print-sheet print-steps print-checks print-paint', 'aria-hidden': 'true', 'data-i18n-skip': '', translate: 'no' }, h('style', {}, `@page{size:${w}mm ${tall}mm;margin:12mm}`), page));
}
