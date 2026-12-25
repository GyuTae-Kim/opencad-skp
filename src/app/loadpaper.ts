/**
 * 606차: 출고 묶음(loadview.ts)의 종이 — 묶음 이름표와 출고 목록. 셈은 loads.ts의 답 그대로다.
 *
 * - 이름표의 용지와 글자를 줄이는 법은 부품 이름표(labelview.ts)의 것이다. 든 것이 많아 글자가 너무 작아지면 개수만 적고 출고 목록을 보게 한다
 * - 607차: 현장이나 고객의 이름을 이름표마다와 출고 목록의 쪽마다 적는다. 두 현장의 짐을 한 차에 실어도 섞이지 않게
 * - 무게를 모르면 비워 두고 손으로 적을 자리를 남긴다. 출고 목록에는 실은 것과 현장에서 받은 것을 표시하는 칸이 있다
 */
import { h } from './dom';
import type { Mixed } from './filetext';
import { fmtCount } from './format';
import { mixNodes, mixText, uiText } from './i18n';
import { fitText, labelPages, mmText } from './labelview';
import type { LabelPaper } from './labelstore';

export interface LoadLine {
  no: number;
  /** 적을 현장(넣지 않았으면 파일 이름) */
  site: string;
  name: Mixed;
  /** 든 것. few: 이름표의 칸에 다 들지 않을 때 */
  about: Mixed;
  few: Mixed;
  size: string;
  weight: Mixed;
  notes: readonly Mixed[];
  on: boolean;
}
/** 이보다 작은 글자(mm)는 읽기 어렵다 */
const TINY = 1.7;

/** 묶음 이름표 하나. of: 묶음의 수 */
export function loadLabel(x: LoadLine, of: number, w: number, ht: number): HTMLElement {
  const pad = Math.min(2, 0.07 * Math.min(w, ht));
  const [W, H] = [w - 2 * pad, ht - 2 * pad];
  const box = (cls: string, at: number, y: number, bw: number, share: number, size: number, ...kids: (Node | string)[]): HTMLElement =>
    h('div', { class: cls, style: `left:${mmText(pad + at)};top:${mmText(pad + y * H)};width:${mmText(bw)};height:${mmText(share * H)};font-size:${mmText(size)}` }, ...kids);
  const text = (cls: string, y: number, share: number, most: number, s: string, one = false): HTMLElement | null => (s ? box(cls, 0, y, W, share, fitText(s, W, share * H, most * H, one), s) : null);
  const no = `${fmtCount(x.no)} / ${fmtCount(of)}`;
  const weight = mixText(x.weight);
  const about = mixText(x.about);
  const small = fitText(about, W, 0.3 * H, 0.1 * H) < TINY;
  return h(
    'div',
    { class: 'label load-label', style: `width:${mmText(w)};height:${mmText(ht)}` },
    box('label-no', 0, 0, 0.5 * W, 0.24, fitText(no, 0.5 * W, 0.24 * H, 0.22 * H, true), h('b', {}, fmtCount(x.no)), ` / ${fmtCount(of)}`),
    weight ? box('load-kg', 0.52 * W, 0, 0.48 * W, 0.24, fitText(weight, 0.48 * W, 0.24 * H, 0.16 * H, true), weight) : null,
    text('load-site', 0.25, 0.15, 0.13, x.site),
    text('label-unit', 0.41, 0.16, 0.12, mixText(x.name)),
    text('label-size', 0.58, 0.11, 0.1, x.size, true),
    text('label-mats', 0.7, 0.3, 0.1, small ? mixText(x.few) : about),
  );
}
export const loadLabels = (l: readonly LoadLine[], of: number, p: LabelPaper): HTMLElement => labelPages(l.map((x) => loadLabel(x, of, p.width, p.height)), p);

/** 출고 목록. title: 현장과, 그것과 다르면 파일 이름 */
export function loadPage(o: { title: readonly Mixed[]; sums: readonly Mixed[]; notes: readonly Mixed[]; lines: readonly LoadLine[] }): HTMLElement {
  const p = (m: Mixed, cls = ''): HTMLElement => h('p', cls ? { class: cls } : {}, ...mixNodes(m));
  const td = (cls: string, ...kids: (Node | string)[]): HTMLElement => h('td', cls ? { class: cls } : {}, ...kids);
  return h(
    'div',
    { class: 'print-list print-table load-doc', 'data-i18n-skip': '', translate: 'no' },
    h('h1', {}, uiText('출고 목록')),
    ...o.title.map((m) => p(m)),
    ...o.sums.map((m) => p(m)),
    h(
      'table',
      {},
      h('thead', {}, h('tr', {}, ...['번호', '묶음', '크기', '무게', '실었음', '받음'].map((x) => h('th', {}, uiText(x))))),
      h('tbody', {}, ...o.lines.map((x) => h('tr', {}, td('', fmtCount(x.no)), td('is-name', h('b', {}, ...mixNodes(x.name)), p(x.about), ...x.notes.map((m) => p(m, 'draw-how'))), td('is-size', x.size), td('is-size', ...mixNodes(x.weight)), td('load-tick', h('span', {}, x.on ? '✓' : '')), td('load-tick', h('span', {}))))),
    ),
    ...o.notes.map((m) => p(m, 'draw-how')),
    h('p', { class: 'load-sign' }, ...['받은 날', '받은 사람'].map((x) => h('span', {}, uiText(x)))),
  );
}
