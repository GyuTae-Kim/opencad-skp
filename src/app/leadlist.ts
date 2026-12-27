/**
 * 620차: 공정 시간과 납기(leadview.ts)의 표(날마다 공정마다의 일)와, 그것을 인쇄 · CSV · 엑셀 파일로 내는 것. 셈은 leadjob.ts다.
 *
 * - 하루의 한 공정은 묶음들이다: 원판마다, 가구마다, 그 밖의 부품은 현장마다 하나. 부품은 번호와 이름표의 몇째로 적는다(shoplist.ts와 같은 꼴)
 * - 날은 화면 언어의 꼴로 적고, 파일에는 어느 프로그램에서도 날짜로 읽는 「2027-01-31」로 적는다
 */
import { xlsx, type XlsxCell } from '../convert/xlsx';
import { h } from './dom';
import { dayName } from './leaddates';
import { printPages } from './exporter';
import { fmtCount } from './format';
import { mixText, uiText } from './i18n';
import { dayText, hoursOn, type Lead, type Shop, slotsOf, STEPS } from './leadjob';
import type { LeadNeeds } from './leadneeds';
import { noOf, noTextOf } from './partno';
import { num, table, text } from './partscsv';
import { PAPERS } from './printscale';
import type { PlateList } from './protocol';
import { spans } from './shoplist';

export const NAMES = ['재단', '엣지 붙이기', '구멍과 홈', '조립', '포장', '현장 설치'] as const;
/** 622차: 끼운 것까지 공정마다의 이름. 끼운 공정의 이름은 사람이 적은 글이다 */
export const namesOf = (shop: Pick<Shop, 'steps' | 'added'>): string[] => slotsOf(shop).map((x) => (x.added ? x.added.name : uiText(NAMES[STEPS.indexOf(x.key as (typeof STEPS)[number])]!)));
/** 하루의 한 공정에 든 묶음 하나 */
export interface Chore {
  site: number;
  /** 원판이나 가구의 이름(그 밖의 부품이면 빈 글) */
  what: string;
  /** 「12 (1~3)」 */
  nos: string[];
  count: number;
  secs: number;
  /** 앞날부터 하던 것, 다음 날로 이어지는 것 */
  since: boolean;
  goes: boolean;
}
export interface DayPlan {
  day: number;
  /** 그날 한 자리가 일할 수 있는 시간(초) */
  room: number;
  /** 공정마다 쓴 시간(초, 준비까지)과 묶음들 */
  steps: { secs: number; chores: Chore[] }[];
}
/** 날마다. 처음부터 마지막 날까지 쉬는 날도 넣는다 */
export function daysOf({ tasks, run, clock }: Pick<Lead, 'tasks' | 'run' | 'clock'>, { sites, sheets }: Pick<LeadNeeds, 'sites' | 'sheets'>, rows: PlateList['rows'], shop: Shop): DayPlan[] {
  const slots = slotsOf(shop);
  const last = run.bits.reduce((m, b) => Math.max(m, b.day), -1);
  const out: DayPlan[] = Array.from({ length: last + 1 }, (_, k) => ({ day: clock.from + k, room: hoursOn(shop, clock.from + k) - (k ? 0 : clock.late), steps: slots.map(() => ({ secs: 0, chores: [] })) }));
  const reach = tasks.map((): [number, number] => [Infinity, -Infinity]);
  for (const { task, day, setup } of run.bits) if (!setup) reach[task] = [Math.min(reach[task]![0], day), Math.max(reach[task]![1], day)];
  /** 묶음의 열쇠 → 든 부품과 시간 */
  const heaps = new Map<string, { chore: Chore; parts: Map<number, Set<number>> }>();
  for (const { task, day, from, to, setup } of run.bits) {
    const t = tasks[task]!;
    const own = out[day]!.steps[t.step]!;
    own.secs += to - from;
    if (setup) continue;
    const what = t.sheet !== undefined ? uiText(sheets.get(t.sheet) ?? '') : slots[t.step]!.whole && t.unit >= 0 ? mixText(sites[t.site]!.units[t.unit]!) : '';
    const key = `${day} ${t.step} ${t.site} ${t.sheet !== undefined || slots[t.step]!.whole ? task : '-'}`;
    let heap = heaps.get(key);
    if (!heap) { heap = { chore: { site: t.site, what, nos: [], count: 0, secs: 0, since: false, goes: false }, parts: new Map() }; heaps.set(key, heap); own.chores.push(heap.chore); }
    heap.chore.secs += to - from;
    heap.chore.since ||= reach[task]![0] < day;
    heap.chore.goes ||= reach[task]![1] > day;
    for (const [s, i] of t.parts) { const { row, nth } = sites[s]!.tags[i]!; heap.parts.set(row, (heap.parts.get(row) ?? new Set()).add(nth || -1 - i)); }
  }
  for (const { chore, parts } of heaps.values()) {
    const l = [...parts].sort(([a], [b]) => noOf(rows, a) - noOf(rows, b));
    chore.count = l.reduce((n, [, x]) => n + x.size, 0);
    chore.nos = l.map(([row, x]) => { const nths = [...x].filter((v) => v > 0).sort((a, b) => a - b); return rows[row]!.count > 1 && nths.length ? `${noTextOf(rows, row)} (${spans(nths)})` : noTextOf(rows, row); });
  }
  return out;
}

export interface LeadSheet {
  title: string;
  /** 현장마다: 이름, 약속한 날, 다 되는 날, 늦는 날 수 */
  sites: { name: string; due: number | null; end: number | null; late: number }[];
  days: DayPlan[];
  /** 공정마다의 이름과 드는 시간(초), 자리 */
  names: readonly string[];
  load: readonly number[];
  seats: readonly number[];
  notes: string[];
  lang: string;
}
export const hours = (secs: number): number => Math.round(secs / 36) / 100;
const many = ({ sites }: LeadSheet): boolean => sites.length > 1;
const used = (x: LeadSheet): number[] => x.names.flatMap((_, k) => (x.load[k] ? [k] : []));
const answer = (x: LeadSheet): XlsxCell[][] => [['현장', '약속한 날', '다 되는 날', '늦는 날 수'].map(uiText), ...x.sites.map((s): XlsxCell[] => [s.name, s.due === null ? '' : dayText(s.due), s.end === null ? '' : dayText(s.end), s.late])];
const grid = (x: LeadSheet): XlsxCell[][] => [[uiText('날짜'), uiText('일하는 시간'), ...used(x).map((k) => x.names[k]!)], ...x.days.map((d): XlsxCell[] => [dayText(d.day), hours(d.room), ...used(x).map((k) => hours(d.steps[k]!.secs))])];
const chores = (x: LeadSheet): XlsxCell[][] => [
  [uiText('날짜'), uiText('공정'), ...(many(x) ? [uiText('현장')] : []), ...['원판이나 가구', '부품 번호', '개수', '시간', '비고'].map(uiText)],
  ...x.days.flatMap((d) => d.steps.flatMap((s, k) => s.chores.map((c): XlsxCell[] => [dayText(d.day), x.names[k]!, ...(many(x) ? [x.sites[c.site]!.name] : []), c.what, c.nos.join(', '), c.count, hours(c.secs), remark(c)]))),
];
export const remark = ({ since, goes }: Pick<Chore, 'since' | 'goes'>): string => (since && goes ? uiText('앞날부터 다음 날까지') : since ? uiText('앞날부터 하던 것') : goes ? uiText('다음 날로 이어짐') : '');
export function leadCsv(x: LeadSheet, comma: boolean): string {
  const one = ([head, ...rest]: XlsxCell[][]): string => table((head as string[]).map((raw) => ({ raw })), rest.map((r) => r.map((v) => (typeof v === 'number' ? num(v, 2, comma) : text(v)))), comma);
  return [answer(x), chores(x)].map(one).map((s, k) => (k ? s.replace(/^\ufeff/, '') : s)).join('\r\n');
}
export const leadXlsx = (x: LeadSheet): Promise<Blob> => xlsx([{ name: uiText('다 되는 날'), rows: [...answer(x), [], ...x.notes.map((s) => [s])] }, { name: uiText('날마다의 시간'), rows: grid(x) }, { name: uiText('할 일'), rows: chores(x) }]);

/** 종이 한 줄에 놓을 날의 수 */
const ACROSS = 10;
/** day: 그날의 할 일만. 없으면 모두 */
export function printLead(x: LeadSheet, paper: string, day: number | null, hm: (secs: number) => string): void {
  const [w, tall] = PAPERS[paper]!;
  const td = (v: string | number, name = false): HTMLElement => h('td', name ? { class: 'is-name' } : {}, typeof v === 'number' ? fmtCount(v) : v);
  const heads = (l: readonly string[]): HTMLElement => h('thead', {}, h('tr', {}, ...l.map((v) => h('th', {}, v))));
  const list = (kids: HTMLElement): HTMLElement => h('div', { class: 'print-list print-table' }, kids);
  const short = (d: number): string => dayName(d, x.lang, { month: 'numeric', day: 'numeric', weekday: 'short' });
  const steps = used(x);
  const todo = (d: DayPlan): HTMLElement[] => {
    const l = d.steps.flatMap((s, k) => s.chores.map((c) => ({ k, c })));
    return l.length ? [h('h2', {}, dayName(d.day, x.lang)), list(h('table', {}, heads([uiText('공정'), ...(many(x) ? [uiText('현장')] : []), ...['원판이나 가구', '부품 번호', '개수', '시간'].map(uiText)]), h('tbody', {}, ...l.map(({ k, c }) => h('tr', {}, td(x.names[k]!, true), ...(many(x) ? [td(x.sites[c.site]!.name, true)] : []), td(c.what, true), h('td', { class: 'is-name' }, c.nos.join(', '), ...(remark(c) ? [h('small', {}, ` ${remark(c)}`)] : [])), td(c.count), td(hm(c.secs)))))))] : [];
  };
  const blocks = Array.from({ length: Math.ceil(x.days.length / ACROSS) }, (_, k) => x.days.slice(k * ACROSS, (k + 1) * ACROSS));
  const page = h('section', { class: 'step-doc' },
    h('p', { class: 'draw-doc' }, `${x.title} · ${new Date().toLocaleDateString(x.lang || undefined)}`),
    h('h1', {}, uiText(day === null ? '공정 시간과 납기' : '할 일')),
    ...(day === null ? [
      list(h('table', {}, heads(['현장', '약속한 날', '다 되는 날', '늦는 날 수'].map(uiText)), h('tbody', {}, ...x.sites.map((s) => h('tr', {}, td(s.name, true), td(s.due === null ? '–' : dayName(s.due, x.lang)), h('td', {}, h('b', {}, s.end === null ? '–' : dayName(s.end, x.lang))), td(s.late)))))),
      h('h2', {}, uiText('날마다의 시간')),
      ...blocks.map((l) => list(h('table', { class: 'lead-print' }, heads([uiText('공정'), ...l.map((d) => short(d.day))]), h('tbody', {}, ...steps.map((k) => h('tr', {}, td(x.names[k]!, true), ...l.map((d) => h('td', d.room ? {} : { class: 'is-off' }, ...(d.steps[k]!.secs ? [bar(d, k, x.seats[k]!), hm(d.steps[k]!.secs)] : ['–']))))))))),
      h('p', {}, uiText('막대는 그날 그 공정의 자리가 일하는 몫입니다. 그 시간에는 준비가 들어 있고, 할 일 한 줄마다의 시간에는 들어 있지 않습니다. 빗금은 쉬는 날입니다.')),
    ] : []),
    ...x.days.filter((d) => day === null || d.day === day).flatMap(todo),
    ...x.notes.map((s) => h('p', {}, s)));
  printPages(h('div', { class: 'print-sheet print-steps print-checks', 'aria-hidden': 'true', 'data-i18n-skip': '', translate: 'no' }, h('style', {}, `@page{size:${w}mm ${tall}mm;margin:12mm}`), page));
}
/** 그날 그 공정의 자리들이 일하는 몫 */
export const bar = ({ room, steps }: Pick<DayPlan, 'room' | 'steps'>, k: number, seats: number): HTMLElement => h('span', { class: 'lead-bar', 'aria-hidden': 'true', style: `--part:${room ? Math.min(100, Math.round((100 * steps[k]!.secs) / (room * seats))) : 0}%` });
