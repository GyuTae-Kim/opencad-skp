/**
 * 619차: 작업장에 남은 것의 표(누를 때 쓰는 셈) — 부품 번호마다 단계마다 몇 개가 남았고 그것이 몇째 장인지, 공정마다 모두 몇 개 가운데 몇 개를 했는지를 인쇄 · CSV · 엑셀 파일로 낸다. 표시는 작업장의 것 그대로다(shopmarks.ts). 여러 현장의 모음에서도 같다.
 */
import { xlsx, type XlsxCell } from '../convert/xlsx';
import { h } from './dom';
import { printPages } from './exporter';
import { fmtCount } from './format';
import { uiText } from './i18n';
import { num, table, text } from './partscsv';
import { PAPERS } from './printscale';

/** 부품 번호 하나. left: 단계마다 남은 몇째들(1부터). 할 것이 없는 단계는 null */
export interface ListRow {
  no: string;
  name: string;
  /** 길이 · 폭 · 두께(mm) */
  size: readonly number[];
  mats: string;
  /** 든 가구나 현장(없으면 빈 글) */
  where: string;
  count: number;
  left: readonly (readonly number[] | null)[];
}
/** 공정 하나: [남은 것, 모두]. 묶음(현장 · 가구)마다의 것도 */
export interface ListStage {
  name: string;
  all: readonly [left: number, all: number];
  by: readonly (readonly [left: number, all: number])[];
}
export interface ShopList {
  title: string;
  stages: readonly ListStage[];
  /** 묶음의 이름(현장이나 가구). 하나도 없으면 온 것만 */
  groups: readonly string[];
  rows: readonly ListRow[];
  unit: string;
  per: number;
}
/** 이어진 것은 「1~3」 */
export function spans(l: readonly number[]): string {
  const out: [number, number][] = [];
  for (const v of l) { const last = out.at(-1); if (last && v === last[1] + 1) last[1] = v; else out.push([v, v]); }
  return out.map(([a, b]) => (a === b ? `${a}` : `${a}~${b}`)).join(', ');
}
const heads = ({ stages, unit, groups }: ShopList): string[] => [...['번호', '이름'].map(uiText), ...['길이', '폭', '두께'].map((x) => `${uiText(x)}(${unit})`), uiText('재질'), ...(groups.length ? [uiText('든 곳')] : []), uiText('개수'), ...stages.flatMap((s) => [uiText(`남은 것: ${s.name}`), uiText(`남은 몇째: ${s.name}`)])];
const digits = (per: number): number => 1 + Math.ceil(Math.log10(per));
const cells = (x: ShopList): XlsxCell[][] => x.rows.map((r) => [r.no, r.name, ...r.size.map((v) => +(v / x.per).toFixed(digits(x.per))), r.mats, ...(x.groups.length ? [r.where] : []), r.count, ...r.left.flatMap((l): XlsxCell[] => (l ? [l.length, spans(l)] : ['', '']))]);
/** 공정마다의 표 */
const steps = (x: ShopList): XlsxCell[][] => [['공정', '든 곳', '모두', '완료', '남은 것'].map(uiText), ...x.stages.flatMap((s): XlsxCell[][] => [[s.name, uiText('모두 함께'), s.all[1], s.all[1] - s.all[0], s.all[0]], ...s.by.map(([left, all], k): XlsxCell[] => [s.name, x.groups[k]!, all, all - left, left])])];
export function listCsv(x: ShopList, comma: boolean): string {
  const line = (r: readonly XlsxCell[]): string[] => r.map((v) => (typeof v === 'number' ? num(v, 4, comma) : text(v)));
  const [head, ...rest] = steps(x);
  return `${table(heads(x).map((raw) => ({ raw })), cells(x).map(line), comma)}\r\n${table((head as string[]).map((raw) => ({ raw })), rest.map(line), comma).replace(/^\ufeff/, '')}`;
}
export const listXlsx = (x: ShopList): Promise<Blob> => xlsx([{ name: uiText('남은 부품'), rows: [heads(x), ...cells(x)] }, { name: uiText('공정마다'), rows: steps(x) }]);
export function printList(x: ShopList, paper: string): void {
  const [w, tall] = PAPERS[paper]!;
  const cell = (v: XlsxCell, name = false): HTMLElement => h('td', name ? { class: 'is-name' } : {}, typeof v === 'number' ? fmtCount(v) : v);
  const size = (r: ListRow): string => r.size.map((v) => num(v / x.per, digits(x.per), false)).join(' × ');
  const page = h('section', { class: 'step-doc' },
    h('p', { class: 'draw-doc' }, `${x.title} · ${new Date().toLocaleDateString(document.documentElement.lang || undefined)}`),
    h('h1', {}, uiText('작업장에 남은 것')),
    h('div', { class: 'print-list print-table' }, h('table', {}, h('thead', {}, h('tr', {}, ...['공정', '모두', '완료', '남은 것'].map((v) => h('th', {}, uiText(v))))), h('tbody', {}, ...x.stages.flatMap((s) => [h('tr', {}, cell(s.name, true), cell(s.all[1]), cell(s.all[1] - s.all[0]), h('td', {}, h('b', {}, fmtCount(s.all[0])))), ...(x.groups.length > 1 ? s.by.flatMap(([left, all], k) => (all ? [h('tr', {}, cell(`${s.name} · ${x.groups[k]!}`, true), cell(all), cell(all - left), cell(left))] : [])) : [])])))),
    h('h2', {}, uiText('남은 부품')),
    x.rows.length ? h('div', { class: 'print-list print-table' }, h('table', {}, h('thead', {}, h('tr', {}, ...[uiText('번호'), uiText('이름'), `${uiText('크기')}(${x.unit})`, uiText('개수'), ...x.stages.map((s) => s.name)].map((v) => h('th', {}, v)))), h('tbody', {}, ...x.rows.map((r) => h('tr', {}, cell(r.no), h('td', { class: 'is-name' }, r.name, ...(r.where ? [h('small', {}, ` ${r.where}`)] : [])), cell(size(r)), cell(r.count), ...r.left.map((l) => h('td', {}, ...(l === null ? ['–'] : l.length ? [h('b', {}, fmtCount(l.length)), h('small', {}, ` (${spans(l)})`)] : ['✓'])))))))) : h('p', {}, uiText('남은 것이 없습니다.')),
    h('p', {}, uiText('굵은 수는 남은 개수이고, 괄호는 이름표에 적힌 몇째입니다.')));
  printPages(h('div', { class: 'print-sheet print-steps print-checks', 'aria-hidden': 'true', 'data-i18n-skip': '', translate: 'no' }, h('style', {}, `@page{size:${w}mm ${tall}mm;margin:12mm}`), page));
}
