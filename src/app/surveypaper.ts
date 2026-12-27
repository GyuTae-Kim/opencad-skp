/**
 * 626차: 가구마다의 답을 종이와 CSV로(화면은 surveyview.ts, 모으는 것은 surveyjob.ts). 고객과 작업장에 주는 것이라 무엇을 어떤 값으로 보았는지와 무엇을 보지 않았는지를 함께 적는다.
 *
 * - 표는 가구마다 한 줄이다. 답은 기호가 아니라 말로 적는다: 「보지 않은 것」을 비워 두면 괜찮은 것으로 읽힌다
 * - 낱낱의 말은 고른 때만 표 뒤에 적는다. 뺐으면 뺐다고 적는다
 */
import { h } from './dom';
import { uiText } from './i18n';
import { table, text } from './partscsv';
import { MARGIN } from './printscale';

/** 칸 하나: 답과 살필 것 · 보지 않은 것의 말들 */
export interface SheetCell {
  state: string;
  finds: readonly string[];
  blinds: readonly string[];
  notes: readonly string[];
}
export interface SurveySheet {
  title: string;
  /** 갈래의 이름들 */
  kinds: readonly string[];
  rows: readonly { name: string; cells: readonly SheetCell[] }[];
  /** 넣은 값: 이름과 값 */
  given: readonly (readonly [string, string])[];
  sum: string;
  notes: readonly string[];
}
export function surveyPage(x: SurveySheet, each: boolean): HTMLElement {
  /** 살필 것과 보지 않은 것이 함께 있을 때만 이름을 적는다: 하나뿐이면 갈래의 답이 이미 말한다 */
  const part = (title: string, l: readonly string[], both: boolean): HTMLElement[] => (l.length ? [...(both ? [h('p', {}, h('b', {}, uiText(title)))] : []), h('ul', {}, ...l.map((s) => h('li', {}, s)))] : []);
  const said = x.rows.flatMap((r) => { const own = r.cells.flatMap((c, k) => (c.finds.length || c.blinds.length || c.notes.length ? [h('div', { class: 'survey-kind' }, h('h3', {}, `${x.kinds[k]!}: ${c.state}`), ...part('살필 것', c.finds, c.blinds.length > 0), ...part('보지 않은 것', c.blinds, c.finds.length > 0), ...c.notes.map((s) => h('p', {}, s)))] : [])); return own.length ? [h('section', { class: 'survey-unit' }, h('h2', {}, r.name), ...own)] : []; });
  return h('section', { class: 'step-doc' },
    h('p', { class: 'draw-doc' }, `${x.title} · ${new Date().toLocaleDateString(document.documentElement.lang || undefined)}`),
    h('h1', {}, uiText('가구마다 확인')),
    h('p', {}, h('b', {}, x.sum)),
    ...x.notes.map((s) => h('p', {}, s)),
    h('div', { class: 'print-list print-table' }, h('table', {}, h('thead', {}, h('tr', {}, ...[uiText('가구'), ...x.kinds].map((s) => h('th', {}, s)))), h('tbody', {}, ...x.rows.map((r) => h('tr', {}, h('td', { class: 'is-name' }, r.name), ...r.cells.map((c) => h('td', c.finds.length ? { class: 'survey-look' } : {}, c.state))))))),
    h('h2', {}, uiText('넣고 본 값')),
    h('dl', { class: 'survey-given' }, ...x.given.flatMap(([k, v]) => [h('dt', {}, k), h('dd', {}, v)])),
    ...(each ? said : said.length ? [h('p', {}, uiText('살필 것과 보지 않은 것의 낱낱은 이 종이에서 뺐습니다.'))] : []));
}
export const surveyStyle = (w: number, tall: number): string => `@page{size:${w}mm ${tall}mm;margin:${MARGIN}mm}`;

/** 줄 하나에 말 하나. 살필 것도 보지 않은 것도 없는 칸도 답을 적는다 */
export function surveyCsv(x: SurveySheet, comma: boolean): string {
  const [look, blind, more] = ['살필 것', '보지 않은 것', '덧붙임'].map(uiText) as [string, string, string];
  const lines = x.rows.flatMap((r) => r.cells.flatMap((c, k) => {
    const row = (what: string, s: string): string[] => [r.name, x.kinds[k]!, c.state, what, s].map(text);
    const l = [...c.finds.map((s) => row(look, s)), ...c.blinds.map((s) => row(blind, s)), ...c.notes.map((s) => row(more, s))];
    return l.length ? l : [row('', '')];
  }));
  return [table(['가구', '갈래', '셈한 답', '무엇', '세부'], lines, comma), table(['넣고 본 값', '값'], x.given.map((r) => r.map(text)), comma).replace(/^\ufeff/, '')].join('\r\n');
}
