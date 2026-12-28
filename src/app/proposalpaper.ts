/**
 * 615차: 고객에게 보일 제안서(proposalview.ts)의 종이 — 표지, 고른 방향의 그림, 치수가 든 정면도와 평면도, 안마다의 그림과 금액, 마감재 표.
 *
 * - 종이를 짓는 함수는 재료비도 품도 이윤도 받지 않는다(Pitch): 숨겨 둔 것이 아니라 아예 없다. 부품의 번호와 이름, 철물, 사는 곳, 모형 파일의 이름도 받지 않는다. 금액은 고객이 낼 합계의 글뿐이다
 * - 재질의 이름은 사람이 고친 것을 쓴다(없으면 모형의 것)
 */
import { h } from './dom';
import { fileText as F, joinMixed, mix, type Mixed } from './filetext';
import { mixNodes, uiText } from './i18n';
import { put } from './platetext';

export interface Chip {
  name: Mixed;
  color: string;
  /** 616차: 사람이 넣은 그림 */
  pic?: string;
}
/** 안 하나. changes: 무엇이 무엇으로, price: 고객이 낼 합계(적지 않으면 빈 글), more: 처음과의 차 */
export interface PitchOption {
  name: string;
  pic: string;
  changes: { what: string; from: Chip; to: Chip }[];
  price: string;
  more: string;
}
export interface Pitch {
  title: string;
  note: string;
  to: string;
  date: string;
  firm: { name: string; contact: string; logo: string };
  /** 그림의 주소. 표지의 것은 첫째 */
  cover: string;
  views: string[];
  /** 정면도와 평면도(SVG 글)와 전체 크기 */
  plan: { svg: string; size: Mixed } | null;
  options: PitchOption[];
  /** 금액에 붙일 말(부가세) */
  tax: string;
  /** 갈래마다, 안마다의 마감재 */
  table: { heads: string[]; rows: { role: string; cells: Chip[][] }[] } | null;
  /** 630차: 가전마다의 칸과 크기, 남는 틈 */
  seats?: HTMLElement | null;
  terms: string;
}
const SKIP = { 'data-i18n-skip': '', translate: 'no' };
const pic = (src: string, cls: string): HTMLElement => h('div', { class: `pitch-pic pack-keep ${cls}` }, h('img', { src, alt: '' }));
const chip = ({ name, color, pic: src }: Chip): HTMLElement => h('span', { class: 'pitch-chip' }, src ? h('img', { src, alt: '' }) : h('i', { style: `background:${color}` }), h('span', {}, ...mixNodes(name)));
const lines = (s: string, cls = ''): HTMLElement[] => s.split('\n').filter((x) => x.trim()).map((x) => h('p', cls ? { class: cls } : {}, x));

function tableOf({ heads, rows }: NonNullable<Pitch['table']>): HTMLElement {
  const row = (r: (typeof rows)[number]): HTMLElement => h('tr', {}, h('td', { class: 'is-name' }, uiText(r.role)), ...r.cells.map((l) => h('td', { class: 'is-name' }, ...l.map((c) => h('div', {}, chip(c))))));
  return h('table', {}, h('thead', {}, h('tr', {}, h('th', {}, uiText('부위')), ...heads.map((s) => h('th', {}, s)))), h('tbody', {}, ...rows.map(row)));
}
/** 제안서의 부분들. 저마다 새 쪽에서 시작한다 */
export function pitchPages(x: Pitch): HTMLElement[] {
  const page = (cls: string, ...kids: (HTMLElement | null)[]): HTMLElement => h('div', { class: `print-list pitch-doc ${cls}`, ...SKIP }, ...kids);
  const pairs = <T,>(l: readonly T[]): T[][] => l.flatMap((_, i) => (i % 2 ? [] : [l.slice(i, i + 2)]));
  const { firm, plan, table } = x;
  return [
    page('pitch-cover',
      firm.logo ? h('img', { class: 'pitch-logo', src: firm.logo, alt: '' }) : null,
      h('h1', {}, x.title),
      ...(x.to ? [h('p', { class: 'pitch-to' }, ...mixNodes(mix`받는 사람: ${F(x.to)}`))] : []),
      h('p', {}, x.date),
      x.cover ? pic(x.cover, 'is-cover') : null,
      ...lines(x.note, 'pitch-note'),
      h('div', { class: 'pitch-firm' }, firm.name ? h('b', {}, firm.name) : null, ...lines(firm.contact))),
    ...pairs(x.views).map((l, i) => page('pitch-views', i ? null : h('h2', {}, uiText('모습')), ...l.map((s) => pic(s, 'is-view')))),
    ...(plan ? [page('pitch-plan', h('h2', {}, uiText('크기')), h('p', {}, ...mixNodes(plan.size)), h('div', { class: 'size-fig', html: plan.svg }))] : []),
    ...pairs(x.options).map((l, i) => page('pitch-options', i ? null : h('h2', {}, uiText('마감 제안')), ...l.map((o) => h('div', { class: 'pitch-option pack-keep' },
      h('h3', {}, o.name),
      o.pic ? pic(o.pic, 'is-option') : null,
      o.changes.length ? h('ul', { class: 'pitch-changes' }, ...o.changes.map(({ what, from, to }) => h('li', {}, h('b', {}, uiText(what)), ' ', chip(from), h('span', {}, ' → '), chip(to)))) : null,
      o.price ? h('p', { class: 'pitch-price' }, h('b', {}, o.price), o.more ? ` (${o.more})` : '', x.tax ? h('small', {}, ` ${uiText(x.tax)}`) : null) : null)))),
    ...(table ? [page('pitch-table print-table', h('h2', {}, uiText('마감재')), tableOf(table), h('p', { class: 'draw-how' }, uiText('화면과 종이의 색은 실제 마감재와 다를 수 있습니다. 견본으로 확인하세요.')))] : []),
    ...(x.seats ? [x.seats] : []),
    ...(x.terms ? [page('pitch-terms', h('h2', {}, uiText('조건')), ...lines(x.terms))] : []),
  ];
}
/** 내기 전에 보일, 드는 것과 빠지는 것 */
export const LEFT_OUT = ['재료비와 재료마다의 값', '품값과 이윤, 부가세의 셈', '부품의 번호와 이름, 재단 크기', '철물 목록과 사는 곳', '모형 파일의 이름'] as const;
export const said = (parts: readonly Mixed[]): Mixed => joinMixed(parts.map((m) => [put(m)]), ', ');
