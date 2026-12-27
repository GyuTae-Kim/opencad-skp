/**
 * 620차: 「판 부품」 탭의 「공정 시간과 납기」(누를 때 받는 조각) — 공정마다 드는 시간과 자리, 일하는 날을 넣으면 다 되는 날과 날마다의 일, 늦추는 공정을 보인다. 셈은 leadjob.ts, 부품을 모으는 것은 leadneeds.ts, 기억은 leadstore.ts, 표와 종이는 leadlist.ts다. 파일 하나와 여러 현장의 모음이 같은 것을 쓴다.
 *
 * - 공정의 시간은 비어 있다. 할 것이 있는 공정에 하나도 넣지 않았으면 다 되는 날 대신 무엇을 넣어야 하는지 적는다
 * - 답의 곁에는 늘 약속한 날이 아니라 넣은 값으로 셈한 것이라고 적는다(화면 · 종이 · 견적서)
 * - 칸을 고치면 답만 다시 그린다. 칸까지 다시 그리면 다음 칸으로 옮기던 초점과 누르던 단추를 잃는다(press.ts)
 * - 622차: 칠하기처럼 사이에 끼울 공정을 더한다. 어느 공정 뒤인지와 몇 번 되풀이하는지를 정하고, 같은 데에 여럿이면 차례를 옮긴다
 * - 시작하는 날을 비우면 오늘이고, 오늘이면 지금부터 남은 시간만 쓴다(15분 단위로 올림). 지난 날을 적어 두었으면 오늘부터다
 */
import { pace } from './apartmesh';
import { safeStorage } from './backdrop';
import type { SkpDoc } from './doc';
import { h } from './dom';
import { downloadBlob } from './exporter';
import { fileText as F, joinMixed, mix, type Mixed } from './filetext';
import { fmtCount, fmtNum } from './format';
import { mixNodes, mixText, uiText } from './i18n';
import { dayName, type LeadDates } from './leaddates';
import { type Added, ADDED_RATES, AFTER, dayOf, type DayRule, dayText, type Lack, latestOf, type Lead, leadOf, RATES, type Rate, readDay, slowest, slotsOf, type Step, STEPS, tasksOf } from './leadjob';
import { bar, daysOf, type DayPlan, type LeadSheet, leadCsv, leadXlsx, NAMES, namesOf, printLead, remark } from './leadlist';
import type { LeadNeeds } from './leadneeds';
import { editLead, factorsOf, freshRule, type LeadBook, loadLead, MOST, RUNS } from './leadstore';
import { readPrice } from './money';
import { groupSection, hint } from './panel';
import { loadPaper } from './paperstore';
import { nameOf, num, save } from './partscsv';
import { held } from './press';
import type { PlateList } from './protocol';
import { plainUnit, usesDecimalComma } from './units';

export interface LeadHost {
  /** 여러 현장의 모음 */
  many: boolean;
  /** 부품들. 아직 모으지 못하면 null */
  needs(): LeadNeeds | null | Promise<LeadNeeds | null>;
  rows(): PlateList['rows'];
  /** 시작하는 날과, 받은 차례대로 하는가 */
  plan(): { from?: number; queue?: boolean };
  setPlan(p: { from?: number; queue?: boolean }): void;
  /** 현장마다의 날 */
  dates(site: number): LeadDates;
  setDates(site: number, d: LeadDates): void;
  title(): string;
  track(format: 'csv'): void;
  /** 다 되는 날이 달라졌을 수 있다(견적서) */
  changed(): void;
}
const SKIP = { 'data-i18n-skip': '' };
const RATE: Readonly<Record<Step, Partial<Record<Rate, string>>>> = {
  cut: { part: '부품 1개에 (분)', sheet: '원판 1장에 (분)' }, edge: { part: '붙이는 부품 1개에 (분)', m: '엣지 1 m에 (분)' }, drill: { part: '부품 1개에 (분)', hole: '구멍 1개에 (분)', m: '홈 1 m에 (분)' },
  build: { part: '부품 1개에 (분)', unit: '가구 1개에 (분)' }, pack: { part: '부품 1개에 (분)', unit: '가구 1개에 (분)' }, put: { unit: '가구 1개에 (분)' },
};
/** 끼운 공정의 칸. 넓이는 한 번 칠할 때의 것이다 */
const ADDED_RATE: Readonly<Record<(typeof ADDED_RATES)[number], string>> = { part: '부품 1개에 한 번 (분)', m2: '칠할 넓이 1 m²에 한 번 (분)', unit: '가구 1개에 한 번 (분)' };
/** 피트 · 인치 모형의 이름 */
const FEET: Readonly<Record<string, string>> = { '엣지 1 m에 (분)': '엣지 1 ft에 (분)', '홈 1 m에 (분)': '홈 1 ft에 (분)', '칠할 넓이 1 m²에 한 번 (분)': '칠할 넓이 1 ft²에 한 번 (분)' };
/** 끼울 데 */
const PLACES: Readonly<Record<(typeof AFTER)[number], string>> = { cut: '재단 뒤, 엣지 앞', edge: '엣지 뒤, 구멍과 홈 앞', drill: '구멍과 홈 뒤, 조립 앞', build: '조립 뒤, 포장 앞', pack: '포장 뒤, 설치 앞' };
const WRONG = '값을 읽지 못했습니다. 0이거나 0보다 큰 수를 넣으세요.';
const PROMISE = '약속한 날이 아니라 넣은 시간으로 셈한 것입니다. 공정마다 넣은 시간과 자리, 쉬는 날이 다르면 달라집니다.';
/** 지금을 올릴 단위(초) */
const NOW = 900;

interface Answer {
  needs: LeadNeeds;
  got: { lead: Lead } | { lack: Lack[] };
  /** 다른 차례로 한 것(현장이 둘 넘을 때) */
  other: Lead | null;
  latest: number | null;
  /** 약속한 날이 있는데 거꾸로 셈한 것 */
  dued: boolean;
  /** 시작하는 날이 지나 오늘부터 셈했다 */
  gone: boolean;
  days: DayPlan[];
  book: LeadBook;
}
export class LeadView {
  private book: LeadBook = loadLead(safeStorage());
  private answer: Answer | null = null;
  private turn = 0;
  private failed = false;
  private stuck = false;
  private readonly bad = new Map<string, string>();
  private readonly folds: Record<string, boolean> = {};
  private day: number | null = null;
  private said: Mixed = [];
  private body: HTMLElement | null = null;
  private live: HTMLElement | null = null;
  private error: HTMLElement | null = null;

  constructor(private readonly host: LeadHost, private readonly d: SkpDoc) {}

  /** 다른 목록이 되었다 */
  set(): void {
    this.turn++;
    [this.answer, this.day, this.said, this.told] = [null, null, [], []];
  }
  /** 부품이나 표시, 배치가 달라졌다 */
  regroup(): void {
    this.answer = null;
    if (this.live?.isConnected) void this.compute();
  }
  private get lang(): string {
    return document.documentElement.lang || 'ko';
  }
  private get feet(): boolean {
    return ['in', 'ft', 'yd'].includes(plainUnit(this.d.units).name);
  }
  private static today(): { day: number; secs: number } {
    const t = new Date();
    return { day: dayOf(t.getFullYear(), t.getMonth() + 1, t.getDate()), secs: Math.ceil((3600 * t.getHours() + 60 * t.getMinutes() + t.getSeconds()) / NOW) * NOW };
  }
  /** 견적서가 묻는다: 다 되는 날들 가운데 마지막. 셈할 수 없으면 null */
  async finish(): Promise<number | null> {
    this.book = loadLead(safeStorage());
    const x = await this.solve(() => true);
    return x && 'lead' in x.got ? x.got.lead.days.reduce<number | null>((m, v) => (v === null ? m : Math.max(m ?? 0, v)), null) : null;
  }

  // ───────────────────────── 셈 ─────────────────────────

  private async solve(alive: () => boolean): Promise<Answer | null> {
    const { host, book } = this;
    const needs = await host.needs();
    if (!needs || !alive()) return null;
    const { shop } = book;
    const sites = needs.sites.map((x, i) => { const { due: _, ready: __, ...rest } = x; void _; void __; return { ...rest, units: x.units.length, ...host.dates(i) }; });
    const { from, queue } = host.plan();
    const now = LeadView.today();
    const start = from !== undefined && from > now.day ? from : now.day;
    const late = start === now.day ? Math.max(0, now.secs - shop.open) : 0;
    const ask = { sites, shop, factor: factorsOf(book), from: start, late, how: queue ? ('queue' as const) : ('due' as const) };
    const got = await pace(leadOf(ask), alive);
    if (!got) return null;
    let other: Lead | null = null;
    if ('lead' in got && sites.length > 1) { const x = await pace(leadOf({ ...ask, how: queue ? 'due' : 'queue' }), alive); if (!x) return null; other = 'lead' in x ? x.lead : null; }
    const dued = 'lead' in got && sites.some((x) => x.due !== undefined);
    const latest = dued ? await pace(latestOf(ask), alive) : null;
    if (latest === undefined) return null;
    return { needs, got, other, latest, dued, gone: from !== undefined && from < now.day, days: 'lead' in got ? daysOf(got.lead, needs, host.rows(), shop) : [], book };
  }
  private async compute(): Promise<void> {
    const turn = ++this.turn;
    this.stuck = false;
    try {
      const x = await this.solve(() => turn === this.turn);
      if (turn !== this.turn) return;
      this.answer = x;
    } catch (e) {
      console.error(e);
      if (turn !== this.turn) return;
      [this.answer, this.stuck] = [null, true];
    }
    this.draw();
  }
  /** 작업장의 것을 고친다 */
  private edit(f: (b: LeadBook) => void): void {
    this.failed = !editLead(safeStorage(), f);
    this.book = loadLead(safeStorage());
    this.touched();
  }
  private touched(): void {
    this.said = [];
    this.host.changed();
    void this.compute();
  }

  // ───────────────────────── 글 ─────────────────────────

  private readonly hm = (secs: number): string => {
    const m = Math.round(secs / 60);
    const [a, b] = [Math.floor(m / 60), m % 60];
    return uiText(a && b ? `${fmtCount(a)}시간 ${b}분` : a ? `${fmtCount(a)}시간` : `${b}분`);
  };
  private date(day: number): string {
    return dayName(day, this.lang);
  }
  /** 끼운 것까지 k째 공정의 이름 */
  private step(k: number): string {
    return namesOf(this.book.shop)[k]!;
  }
  private named(key: string): string {
    return this.step(slotsOf(this.book.shop).findIndex((x) => x.key === key));
  }
  private lackText(l: readonly Lack[]): Mixed[] {
    const blank = l.flatMap((x) => (x.why === 'rate' ? [this.named(x.step)] : []));
    const long = l.flatMap((x) => (x.why === 'setup' ? [this.named(x.step)] : []));
    if (l.some((x) => x.why === 'none')) return [['남은 것이 없습니다. 작업장에서 모두 표시했거나, 할 공정을 모두 껐습니다.']];
    return [
      ...(blank.length ? [mix`드는 시간을 넣으면 다 되는 날이 나옵니다. 아직 넣지 않은 공정: ${F(blank.join(', '))}`] : []),
      ...(l.some((x) => x.why === 'sheet') ? [['원판 1장에 드는 시간을 넣었는데 아직 원판에 앉히지 않았습니다. 「원판에 앉히기」에서 배치하거나, 그 칸을 비우고 부품 1개에 드는 시간을 넣으세요.']] : []),
      ...(l.some((x) => x.why === 'closed') ? [['일하는 요일이 없습니다. 요일마다의 시간을 넣으세요.']] : []),
      ...(long.length ? [mix`준비가 하루의 일하는 시간보다 깁니다: ${F(long.join(', '))}`] : []),
    ];
  }
  private lateText(late: number, due: number, end: number): Mixed {
    return [late > 0 ? `약속한 날보다 ${fmtCount(late)}일 늦습니다` : due > end ? `약속한 날보다 ${fmtCount(due - end)}일 이릅니다` : '약속한 날에 끝납니다'];
  }
  private notes({ needs, got, gone, book }: Answer): Mixed[] {
    const f = factorsOf(book);
    const grown = slotsOf(book.shop).flatMap(({ key }, k) => { const s = key as Step; return f[s] !== undefined && 'lead' in got && got.lead.load[k] ? [`${this.step(k)} × ${fmtNum(f[s], 2)}`] : []; });
    return [
      ...(gone ? [['시작하는 날이 지나 오늘부터 셈했습니다.']] : []),
      ...(needs.loose && book.shop.steps.cut.on && book.shop.steps.cut.rates.sheet ? [[`원판에 앉히지 않은 판 ${fmtCount(needs.loose)}개에는 원판의 시간이 들지 않았습니다.`]] : []),
      ...(needs.unread && book.shop.steps.drill.on ? [[`구멍이나 홈을 다 읽지 못한 부품 ${fmtCount(needs.unread)}개는 그만큼 시간이 적게 들어 있습니다. 「가공 합계」에서 확인하세요.`]] : []),
      ...(needs.lump.length ? [this.host.many ? mix`가구를 나누지 않아 한 가구로 셈한 현장: ${F(needs.lump.map(mixText).join(', '))}` : ['가구를 나누지 않아 모두 한 가구로 셈했습니다. 여럿이면 「가구 나누기」에서 나누세요.']] : []),
      ...(needs.bare ? [['칠하는 시간은 들어 있지 않습니다. 「칠하기」에서 칠할 부품을 고르면 듭니다.']] : []),
      ...(needs.dry ? [mix`칠하는 시간이 들지 않은 현장입니다. 그 파일의 「칠하기」에서 칠할 부품을 고른 뒤 다시 더하면 듭니다: ${F(needs.dry.map(mixText).join(', '))}`] : []),
      ...(grown.length ? [mix`실제로 걸린 만큼 늘리거나 줄인 공정: ${F(grown.join(', '))}`] : []),
    ];
  }

  // ───────────────────────── 답 ─────────────────────────

  private draw(): void {
    const { live, error } = this;
    if (!live || held(this, () => this.draw())) return;
    if (error) { error.hidden = !this.bad.size; error.textContent = this.bad.size ? uiText([...this.bad.values()][0]!) : ''; }
    const old = document.activeElement as HTMLElement | null;
    const at = old && live.contains(old) ? old.dataset.lead : undefined;
    live.replaceChildren(...this.answered());
    // 마지막 날에 닿아 꺼진 단추면 날을 고르는 칸으로
    if (at) (live.querySelector<HTMLElement>(`[data-lead="${at}"]:not([disabled])`) ?? live.querySelector<HTMLElement>('[data-lead="day"]'))?.focus({ preventScroll: true });
  }
  private answered(): HTMLElement[] {
    const x = this.answer;
    const p = (m: Mixed, cls = 'hint'): HTMLElement => h('p', { class: cls, ...SKIP }, ...mixNodes(m));
    if (!x) return [h('p', { class: 'cmp-status', role: 'status' }, this.stuck ? '셈하지 못했습니다.' : '셈하는 중…')];
    if ('lack' in x.got) return [h('div', { role: 'status' }, ...this.lackText(x.got.lack).map((m) => p(m, 'lead-lack')))];
    const { lead } = x.got;
    const { host } = this;
    const ends = lead.days.reduce<number>((m, v) => Math.max(m, v ?? 0), 0);
    const [slow, today] = [slowest(lead), LeadView.today().day];
    const one = lead.days.length === 1;
    const due = one ? host.dates(0).due : undefined;
    const more = slow < 0 ? null : lead.more![slow]!;
    return [
      h('div', { role: 'status' },
        h('p', { class: 'lead-day', ...SKIP }, ...mixNodes(mix`다 되는 날: ${F(this.date(ends))}`)),
        ...(due === undefined ? [] : [p(this.lateText(lead.late[0]!, due, ends), lead.late[0] ? 'lead-late' : 'hint')])),
      p([PROMISE]),
      ...(x.dued ? [p(x.latest === null ? ['약속한 날에 모두 맞출 수 있는 시작하는 날을 찾지 못했습니다.'] : x.latest < today ? mix`약속한 날에 맞추려면 늦어도 ${F(this.date(x.latest))}에는 시작했어야 합니다.` : mix`약속한 날에 맞추려면 늦어도 ${F(this.date(x.latest))}에는 시작해야 합니다.`)] : []),
      p(!more ? ['어느 공정에 자리와 사람을 하나 더해도 당겨지지 않습니다. 앞 공정을 기다리거나 마르는 시간이 늦춥니다.'] : more.days ? mix`늦추는 공정은 ${F(this.step(slow))}입니다. 자리와 사람을 하나 더하면 ${fmtCount(more.days)}일 당겨집니다.` : mix`늦추는 공정은 ${F(this.step(slow))}입니다. 자리와 사람을 하나 더하면 일하는 시간으로 ${F(this.hm(more.secs))} 당겨지지만 다 되는 날은 같습니다.`),
      ...this.notes(x).map((m) => p(m)),
      ...(one ? [] : [this.siteTable(x, lead)]),
      this.stepTable(lead),
      this.chart(x, lead),
      this.todo(x),
      h('div', { class: 'file-acts' }, this.button('print', '모두 인쇄', () => this.print(null)), this.button('xlsx', '엑셀 파일(XLSX) 받기', () => void this.file('xlsx')), this.button('csv', 'CSV 받기', () => void this.file('csv'))),
      h('p', { class: 'cmp-status', role: 'status', ...SKIP }, ...mixNodes(this.said)),
    ];
  }
  private button(key: string, name: string, run: () => void, off = false): HTMLButtonElement {
    const b = h('button', { class: 'mini-btn', type: 'button', 'data-lead': key, disabled: off }, name);
    b.addEventListener('click', run);
    return b;
  }
  private table(cls: string, label: string, heads: readonly (string | Node)[], rows: readonly HTMLElement[]): HTMLElement {
    return h('div', { class: `sets-table lead-table ${cls}`, role: 'group', tabindex: '0', 'aria-label': label }, h('table', {}, h('thead', {}, h('tr', {}, ...heads.map((x) => (typeof x === 'string' ? h('th', { scope: 'col' }, x) : x)))), h('tbody', {}, ...rows)));
  }
  /** 두 차례를 견준다 */
  private siteTable({ needs, other }: Answer, lead: Lead): HTMLElement {
    const queue = !!this.host.plan().queue;
    const [due, line] = queue ? [other, lead] : [lead, other];
    const cell = (x: Lead | null, i: number): HTMLElement => { const end = x?.days[i] ?? null; const late = x?.late[i] ?? 0; return h('td', { ...SKIP, ...(late ? { class: 'lead-late' } : {}) }, end === null ? '–' : dayName(end, this.lang, { dateStyle: 'medium' }), ...(late ? [h('small', {}, ` ${uiText(`${fmtCount(late)}일 늦음`)}`)] : [])); };
    const late = (x: Lead | null): number => x?.late.filter(Boolean).length ?? 0;
    return h('div', {},
      this.table('lead-sites', '현장마다 다 되는 날', ['현장', '약속한 날', '급한 것부터', '받은 차례대로'], needs.sites.map((s, i) => { const own = this.host.dates(i).due; return h('tr', {}, h('th', { scope: 'row', ...SKIP }, ...mixNodes(s.name)), h('td', SKIP, own === undefined ? '–' : dayName(own, this.lang, { dateStyle: 'medium' })), cell(due, i), cell(line, i)); })),
      h('p', { class: 'hint' }, `늦는 현장은 급한 것부터 하면 ${fmtCount(late(due))}곳, 받은 차례대로 하면 ${fmtCount(late(line))}곳입니다.`));
  }
  private stepTable(lead: Lead): HTMLElement {
    const slots = slotsOf(this.book.shop);
    return this.table('lead-steps', '공정마다 드는 시간', ['공정', '드는 시간', '자리의 수', '자리와 사람을 하나 더하면'], slots.flatMap(({ rule }, k) => { if (!lead.load[k]) return []; const more = lead.more![k]!; return [h('tr', {}, h('th', { scope: 'row', ...SKIP }, this.step(k)), h('td', SKIP, this.hm(lead.load[k]!)), h('td', SKIP, fmtCount(rule.seats)), h('td', SKIP, more.days ? uiText(`${fmtCount(more.days)}일 당겨짐`) : more.secs ? uiText('같은 날') : uiText('그대로')))]; }));
  }
  /** 날마다의 막대 */
  private chart({ days, book }: Answer, lead: Lead): HTMLElement {
    const short = (d: number): string => dayName(d, this.lang, { month: 'numeric', day: 'numeric' });
    const week = (d: number): string => dayName(d, this.lang, { weekday: 'short' });
    return h('div', {},
      h('h4', { class: 'nest-head' }, '날마다의 시간'),
      this.table('lead-chart', '날마다의 시간', ['공정', ...days.map((d) => h('th', { scope: 'col', ...SKIP, ...(d.room ? {} : { class: 'is-off' }) }, short(d.day), h('small', {}, ` ${week(d.day)}`)))], slotsOf(book.shop).flatMap(({ rule }, k) => (lead.load[k] ? [h('tr', {}, h('th', { scope: 'row', ...SKIP }, this.step(k)), ...days.map((d) => h('td', { ...SKIP, ...(d.room ? {} : { class: 'is-off' }) }, ...(d.steps[k]!.secs ? [bar(d, k, rule.seats), this.hm(d.steps[k]!.secs)] : [d.room ? '–' : uiText('쉼')]))))] : []))),
      hint('막대는 그날 그 공정의 자리가 일하는 몫입니다. 그 시간에는 준비가 들어 있고, 할 일 한 줄마다의 시간에는 들어 있지 않습니다. 빗금은 쉬는 날입니다.'));
  }
  private todo({ days, needs }: Answer): HTMLElement {
    const l = days.filter((d) => d.steps.some((s) => s.chores.length));
    const at = Math.max(0, l.findIndex((d) => d.day === this.day));
    const now = l[at]!;
    const pick = h('select', { class: 'nest-input', 'data-lead': 'day', 'data-i18n-keep': 'aria-label' }, ...l.map((d) => h('option', { value: String(d.day), ...SKIP }, this.date(d.day))));
    pick.setAttribute('aria-label', uiText('할 일을 볼 날'));
    pick.value = String(now.day);
    const go = (day: number): void => { this.day = day; this.draw(); };
    pick.addEventListener('change', () => go(Number(pick.value)));
    return h('div', { class: 'lead-todo' },
      h('h4', { class: 'nest-head' }, '날마다 할 일'),
      h('div', { class: 'file-acts' }, this.button('prev', '앞날', () => go(l[at - 1]!.day), at === 0), pick, this.button('next', '다음 날', () => go(l[at + 1]!.day), at === l.length - 1), this.button('print-day', '이날의 할 일 인쇄', () => this.print(now.day))),
      ...now.steps.flatMap((s, k) => (s.chores.length ? [h('div', { class: 'lead-chores' }, h('h5', SKIP, `${this.step(k)} · ${this.hm(s.secs)}`), h('ul', SKIP, ...s.chores.map((c) => {
        const head: Mixed = joinMixed([...(needs.sites.length > 1 ? [needs.sites[c.site]!.name] : []), ...(c.what ? [[F(c.what)]] : []), [F(this.hm(c.secs))], ...(remark(c) ? [[F(remark(c))]] : [])]);
        return h('li', {}, ...mixNodes(head), h('p', {}, ...mixNodes(mix`부품 ${F(c.nos.join(', '))}`)));
      })))] : [])));
  }

  // ───────────────────────── 내기 ─────────────────────────

  private sheet(): LeadSheet | null {
    const x = this.answer;
    if (!x || !('lead' in x.got)) return null;
    const { lead } = x.got;
    return {
      title: this.host.title(), days: x.days, names: namesOf(x.book.shop), load: lead.load, seats: slotsOf(x.book.shop).map(({ rule }) => rule.seats), lang: this.lang, notes: [[PROMISE], ...this.notes(x)].map(mixText),
      sites: x.needs.sites.map((s, i) => ({ name: mixText(s.name), due: this.host.dates(i).due ?? null, end: lead.days[i] ?? null, late: lead.late[i]! })),
    };
  }
  private print(day: number | null): void {
    const x = this.sheet();
    if (x) printLead(x, loadPaper(this.d.units), day, this.hm);
  }
  private async file(how: 'csv' | 'xlsx'): Promise<void> {
    const x = this.sheet();
    if (!x) return;
    const name = nameOf(this.d.name, how === 'csv' ? '-lead.csv' : '-lead.xlsx');
    try {
      if (how === 'csv') { save(leadCsv(x, usesDecimalComma(this.lang)), name); this.host.track('csv'); } else downloadBlob(await leadXlsx(x), name);
      this.said = [F(name)];
    } catch (e) {
      console.error(e);
      this.said = ['엑셀 파일을 만들지 못했습니다.'];
    }
    this.draw();
  }

  // ───────────────────────── 칸 ─────────────────────────

  /** 수의 칸. may: 비워도 된다 */
  private number(key: string, name: string, value: number | null, set: (v: number | null) => void, { may = false, least = 0, most = 1e5, whole = false }: { may?: boolean; least?: number; most?: number; whole?: boolean } = {}, label?: string): HTMLElement {
    const comma = usesDecimalComma(this.lang);
    const show = (v: number | null): string => (v === null ? '' : num(v, 3, comma));
    const x = h('input', { type: 'text', inputmode: 'decimal', class: 'nest-input', 'data-lead': key, maxlength: '12', autocomplete: 'off', spellcheck: 'false', ...(label ? { 'aria-label': label, 'data-i18n-keep': 'aria-label' } : {}) });
    x.value = show(value);
    x.addEventListener('change', () => {
      const typed = x.value.trim();
      const got = typed ? readPrice(typed, comma) : null;
      const v = got === null ? null : Number(got);
      const why = !typed ? (may ? '' : WRONG) : v === null ? WRONG : v < least || v > most || (whole && !Number.isInteger(v)) ? (whole ? `${fmtCount(least)}부터 ${fmtCount(most)}까지의 정수로 넣으세요.` : `${fmtCount(least)}부터 ${fmtCount(most)}까지의 수로 넣으세요.`) : '';
      if (why) {
        this.bad.set(key, why);
        x.setAttribute('aria-invalid', 'true');
        x.setAttribute('aria-describedby', 'lead-error');
        return this.draw();
      }
      this.bad.delete(key);
      for (const a of ['aria-invalid', 'aria-describedby']) x.removeAttribute(a);
      x.value = show(v);
      set(v);
    });
    return h('label', { class: 'nest-field' }, h('span', {}, name), x);
  }
  private dateField(key: string, name: string, value: number | undefined, set: (v: number | undefined) => void, label?: string): HTMLElement {
    const x = h('input', { type: 'date', class: 'nest-input', 'data-lead': key, min: '1970-01-02', max: '2169-01-01', value: value === undefined ? '' : dayText(value), ...(label ? { 'aria-label': label, 'data-i18n-keep': 'aria-label' } : {}) });
    x.addEventListener('change', () => { const v = readDay(x.value); set(v !== null && v > 0 ? v : undefined); this.touched(); });
    return h('label', { class: 'nest-field' }, h('span', {}, name), x);
  }
  private fold(id: string, title: string, open: boolean, ...kids: (HTMLElement | null)[]): HTMLElement {
    const el = h('details', { class: 'nest-turns', open: this.folds[id] ?? open }, h('summary', { 'data-lead': `fold-${id}` }, title), ...kids);
    el.addEventListener('toggle', () => { this.folds[id] = el.open; });
    return el;
  }
  private rule(s: Step): HTMLElement {
    const r = this.book.shop.steps[s];
    const on = h('input', { type: 'checkbox', 'data-lead': `on-${s}` });
    on.checked = r.on;
    const name = this.named(s);
    const own = (label: string): string => `${name}: ${uiText(label)}`;
    const fields = h('div', { class: 'nest-fields', hidden: !r.on },
      ...(RATES[s] as readonly Rate[]).map((v) => { const foot = v === 'm' && this.feet; const per = foot ? 0.3048 : 1; const label = foot ? FEET[RATE[s][v]!]! : RATE[s][v]!; const now = r.rates[v]; return this.number(`${s}-${v}`, label, now === undefined ? null : Math.round(1000 * now * per) / 1000, (x) => this.edit((b) => { if (x === null) delete b.shop.steps[s].rates[v]; else b.shop.steps[s].rates[v] = x / per; }), { may: true, most: MOST.rate }, own(label)); }),
      this.number(`${s}-setup`, '준비, 하는 날마다 (분)', r.setup, (x) => this.edit((b) => { b.shop.steps[s].setup = x!; }), { most: MOST.setup }, own('준비, 하는 날마다 (분)')),
      this.number(`${s}-seats`, '자리(기계나 사람)의 수', r.seats, (x) => this.edit((b) => { b.shop.steps[s].seats = x!; }), { least: 1, most: MOST.seats, whole: true }, own('자리(기계나 사람)의 수')),
      ...(s === 'put' ? [] : [this.number(`${s}-wait`, '끝난 뒤 마르는 시간 (시간)', r.wait, (x) => this.edit((b) => { b.shop.steps[s].wait = x!; }), { most: MOST.wait }, own('끝난 뒤 마르는 시간 (시간)'))]));
    on.addEventListener('change', () => { fields.hidden = !on.checked; this.edit((b) => { b.shop.steps[s].on = on.checked; }); });
    return h('fieldset', { class: 'nest-lot lead-rule' }, h('legend', {}, h('label', { class: 'prow opt' }, on, h('span', { class: 'name' }, NAMES[STEPS.indexOf(s)]!))), fields);
  }
  /** 622차: 사이에 끼울 공정들 */
  private addedRules(): HTMLElement {
    const el = h('div', { class: 'lead-added' });
    const draw = (at?: string): void => {
      const all = this.book.shop.added ?? [];
      const put = (id: string, f: (x: Added) => Added): void => this.edit((b) => { b.shop.added = (b.shop.added ?? []).map((x) => (x.id === id ? f(x) : x)); });
      const one = (r: Added): HTMLElement => {
        const own = (label: string): string => mixText(mix`${F(r.name)}: ${F(uiText(label))}`);
        const named = h('input', { type: 'text', class: 'nest-input', 'data-lead': `${r.id}-name`, maxlength: MOST.name, autocomplete: 'off', value: r.name });
        named.addEventListener('change', () => { const name = named.value.trim() || r.name; named.value = name; put(r.id, (x) => ({ ...x, name })); draw(`${r.id}-name`); });
        const after = h('select', { class: 'nest-input', 'data-lead': `${r.id}-after`, 'aria-label': own('어디에 끼우나'), 'data-i18n-keep': 'aria-label' }, ...AFTER.map((s) => h('option', { value: s }, PLACES[s])));
        after.value = r.after;
        after.addEventListener('change', () => { put(r.id, (x) => ({ ...x, after: AFTER.find((s) => s === after.value)! })); draw(`${r.id}-after`); });
        const tick = (key: string, label: string, on: boolean, set: (on: boolean) => void): HTMLElement => { const x = h('input', { type: 'checkbox', 'data-lead': `${r.id}-${key}` }); x.checked = on; x.addEventListener('change', () => set(x.checked)); return h('label', { class: 'prow opt' }, x, h('span', { class: 'name' }, label)); };
        const rate = (v: (typeof ADDED_RATES)[number]): HTMLElement => { const foot = v === 'm2' && this.feet; const per = foot ? 0.09290304 : 1; const label = foot ? FEET[ADDED_RATE[v]]! : ADDED_RATE[v]; const now = r.rates[v]; return this.number(`${r.id}-${v}`, label, now === undefined ? null : Math.round(1000 * now * per) / 1000, (x) => put(r.id, (y) => { const { [v]: _, ...rates } = y.rates; void _; return { ...y, rates: x === null ? rates : { ...rates, [v]: x / per } }; }), { may: true, most: MOST.rate }, own(label)); };
        const field = (key: 'setup' | 'seats' | 'wait' | 'times', label: string, o: Parameters<LeadView['number']>[4]): HTMLElement => this.number(`${r.id}-${key}`, label, r[key], (x) => put(r.id, (y) => ({ ...y, [key]: x! })), o, own(label));
        const same = all.filter((x) => x.after === r.after);
        const up = this.button(`${r.id}-up`, '앞으로 옮기기', () => { this.edit((b) => { const l = [...b.shop.added!]; const [i, j] = [l.findIndex((x) => x.id === r.id), l.findIndex((x) => x.id === same[same.indexOf(r) - 1]!.id)]; [l[i], l[j]] = [l[j]!, l[i]!]; b.shop.added = l; }); draw(`${r.id}-name`); }, same[0] === r);
        const drop = this.button(`${r.id}-drop`, '빼기', () => { this.edit((b) => { const l = b.shop.added!.filter((x) => x.id !== r.id); if (l.length) b.shop.added = l; else delete b.shop.added; }); draw('added-new'); });
        for (const [b, label] of [[up, '앞으로 옮기기'], [drop, '빼기']] as const) { b.setAttribute('aria-label', own(label)); b.setAttribute('data-i18n-keep', 'aria-label'); }
        return h('fieldset', { class: 'nest-lot lead-rule' }, h('legend', SKIP, r.name),
          tick('on', '이 공정을 함', r.on, (on) => put(r.id, (x) => ({ ...x, on }))),
          h('div', { class: 'nest-fields' }, h('label', { class: 'nest-field' }, h('span', {}, '이름'), named), field('times', '되풀이하는 횟수', { least: 1, most: MOST.times, whole: true })),
          // 끼울 데의 이름이 길어 한 줄을 다 쓴다
          h('label', { class: 'nest-field' }, h('span', {}, '어디에 끼우나'), after),
          tick('paint', '「칠하기」에서 고른 부품만', r.paint, (paint) => put(r.id, (x) => ({ ...x, paint }))),
          h('div', { class: 'nest-fields' }, rate('part'), rate('m2'), rate('unit'), field('setup', '준비, 하는 날마다 (분)', { most: MOST.setup }), field('seats', '자리(기계나 사람)의 수', { least: 1, most: MOST.seats, whole: true }), field('wait', '한 번 끝날 때마다 마르는 시간 (시간)', { most: MOST.wait })),
          h('div', { class: 'file-acts' }, up, drop));
      };
      const add = (key: string, label: string, name: () => string, paint: boolean): HTMLButtonElement => this.button(key, label, () => {
        const id = `x${all.reduce((m, x) => Math.max(m, Number(x.id.slice(1))), 0) + 1}`;
        this.edit((b) => { b.shop.added = [...(b.shop.added ?? []), { ...freshRule(), id, name: name().slice(0, MOST.name), after: 'drill', times: 1, paint }]; });
        draw(`${id}-name`);
      }, all.length >= MOST.added);
      el.replaceChildren(
        hint('칠하기나 사포질처럼 사이에 끼울 공정입니다. 조립 앞이면 부품마다, 조립 뒤면 가구마다 한 가지 일입니다. 되풀이하면 한 번 끝날 때마다 마르기를 기다립니다. 뒤집어 앞뒤를 칠하는 부품은 조립 앞에서 한 번을 앞과 뒤로 나눠 두 번 합니다.'),
        ...all.map(one),
        h('div', { class: 'file-acts' }, add('added-paint', '칠하기 더하기', () => uiText('칠하기'), true), add('added-new', '다른 공정 더하기', () => uiText('끼운 공정'), false)),
        hint('작업장에 이름이 같은 단계를 더해 표시하면 한 것으로 셉니다.'));
      if (at) el.querySelector<HTMLElement>(`[data-lead="${at}"]`)?.focus({ preventScroll: true });
    };
    draw();
    return el;
  }
  /** 날짜마다 다른 시간 */
  private dayRules(): HTMLElement {
    const el = h('div', { class: 'lead-off' });
    const draw = (at?: string): void => {
      const { days } = this.book.shop;
      const put = (i: number, f: (r: DayRule) => DayRule): void => this.edit((b) => { const l = [...b.shop.days]; l[i] = f(l[i]!); b.shop.days = l; });
      const day = (i: number, k: 0 | 1, name: string): HTMLElement => { const x = h('input', { type: 'date', class: 'nest-input', 'data-lead': `off-${i}-${k}`, value: dayText(days[i]![k]) }); x.addEventListener('change', () => { const v = readDay(x.value); if (v !== null) put(i, ([a, b, w]) => (k ? [Math.max(Math.min(a, v), v - MOST.span + 1), v, w] : [v, Math.min(Math.max(b, v), v + MOST.span - 1), w])); draw(`off-${i}-${k}`); }); return h('label', { class: 'nest-field' }, h('span', {}, name), x); };
      const add = this.button('off-add', '날짜 더하기', () => { const t = LeadView.today().day; this.edit((b) => { b.shop.days = [...b.shop.days, [t, t, 0]]; }); draw(`off-${this.book.shop.days.length - 1}-0`); }, days.length >= MOST.days);
      el.replaceChildren(
        ...days.map((r, i) => { const drop = this.button(`off-${i}-drop`, '빼기', () => { this.edit((b) => { b.shop.days = b.shop.days.filter((_, j) => j !== i); }); draw('off-add'); }); return h('div', { class: 'nest-fields' }, day(i, 0, '처음 날'), day(i, 1, '마지막 날'), this.number(`off-${i}-h`, '일하는 시간(쉬면 0)', r[2], (v) => put(i, ([a, b]) => [a, b, v!]), { most: 24 }), drop); }),
        add);
      if (at) el.querySelector<HTMLElement>(`[data-lead="${at}"]`)?.focus({ preventScroll: true });
    };
    draw();
    return el;
  }
  /** 실제로 걸린 시간 */
  private past(): HTMLElement {
    const el = h('div', {});
    const draw = (at?: string): void => {
      const { taken, learn } = this.book;
      const on = h('input', { type: 'checkbox', 'data-lead': 'learn' });
      on.checked = learn;
      on.addEventListener('change', () => this.edit((b) => { b.learn = on.checked; }));
      const some = STEPS.some((s) => taken[s].length);
      el.replaceChildren(
        hint('한 공정이 끝나면 이 목록의 모든 부품에 실제로 걸린 시간을 적으세요. 어림과의 비율을 다음 어림에 씁니다. 파일이나 고객의 이름은 적지 않습니다.'),
        ...STEPS.flatMap((s, k) => {
          if (!this.book.shop.steps[s].on) return [];
          const l = taken[s];
          const [est, act] = l.reduce(([a, b], x) => [a + x[1], b + x[2]], [0, 0]);
          let now: number | null = null;
          const own = mixText(mix`${F(this.named(s))}: ${F(uiText('실제로 걸린 시간 (시간)'))}`);
          // 칸을 떠나는 것만으로 적지 않는다: 고쳐 치는 동안의 값까지 쌓인다
          const form = h('form', { class: 'nest-fields', novalidate: true },
            this.number(`took-${s}`, NAMES[k]!, null, (v) => { now = v; }, { may: true, most: 1e4 }, own),
            h('button', { class: 'mini-btn', type: 'submit', 'data-lead': `put-${s}` }, '적기'));
          form.addEventListener('submit', (e) => { e.preventDefault(); form.querySelector('input')!.dispatchEvent(new Event('change')); if (now) void this.took(s, now).catch((x: unknown) => { console.error(x); this.told = ['셈하지 못했습니다.']; }).then(() => draw(`took-${s}`)); });
          return [h('div', {}, form,
            h('p', { class: 'hint', ...SKIP }, ...mixNodes(l.length ? mix`지난 ${fmtCount(l.length)}번: 어림 ${F(this.hm(est))}, 실제 ${F(this.hm(act))} (× ${F(fmtNum(act / est, 2))})` : ['적은 것이 없습니다.'])),
            ...(l.length ? [this.button(`drop-${s}`, '마지막 것 지우기', () => { this.edit((b) => { b.taken[s] = b.taken[s].slice(0, -1); }); draw(`took-${s}`); })] : []))];
        }),
        some ? h('label', { class: 'prow opt' }, on, h('span', { class: 'name' }, '실제로 걸린 만큼 늘리거나 줄여 어림하기')) : '',
        h('p', { class: 'cmp-status', role: 'status', ...SKIP }, ...mixNodes(this.told)));
      if (at) el.querySelector<HTMLElement>(`[data-lead="${at}"]`)?.focus({ preventScroll: true });
    };
    draw();
    return el;
  }
  private told: Mixed = [];
  /** 처음부터 모두 하는 데 드는 어림과 견줘 적는다 */
  private async took(s: Step, v: number): Promise<void> {
    const needs = await this.host.needs();
    const k = slotsOf(this.book.shop).findIndex((x) => x.key === s);
    const { tasks } = tasksOf((needs?.sites ?? []).map((x) => ({ parts: x.parts.map((p) => ({ ...p, done: 0 })), units: x.units.length })), this.book.shop);
    const est = tasks.reduce((n, x) => (x.step === k ? n + x.secs : n), 0);
    if (!est) return void (this.told = ['이 공정의 시간을 먼저 넣으세요. 어림이 없으면 견줄 것이 없습니다.']);
    this.told = mix`${F(this.step(k))}: 어림 ${F(this.hm(est))}, 실제 ${F(this.hm(3600 * v))}`;
    this.edit((b) => { b.taken[s] = [...b.taken[s], [LeadView.today().day, est, Math.round(3600 * v)] as const].slice(-RUNS); });
  }

  // ───────────────────────── 탭 ─────────────────────────

  /** bare: 접는 묶음 안이라 제목을 달지 않는다 */
  render(el: HTMLElement, bare = false): void {
    const { host } = this;
    this.book = loadLead(safeStorage());
    this.bad.clear();
    const { shop } = this.book;
    const plan = host.plan();
    const fresh = STEPS.every((s) => !Object.keys(shop.steps[s].rates).length);
    this.live = h('div', { class: 'lead-live' });
    this.error = h('p', { class: 'nest-error', id: 'lead-error', role: 'alert', hidden: true, ...SKIP });
    const from = this.dateField('from', '시작하는 날(비우면 오늘)', plan.from, (v) => host.setPlan({ ...host.plan(), from: v }));
    const own = (i: number): HTMLElement[] => { const { due, ready } = host.dates(i); return [this.dateField(`due-${i}`, '약속한 날', due, (v) => host.setDates(i, { ...host.dates(i), due: v })), this.dateField(`ready-${i}`, '재료가 들어오는 날', ready, (v) => host.setDates(i, { ...host.dates(i), ready: v }))]; };
    const sites = h('div', {});
    const open = h('input', { type: 'time', class: 'nest-input', 'data-lead': 'open', value: `${String(Math.floor(shop.open / 3600)).padStart(2, '0')}:${String(Math.floor((shop.open % 3600) / 60)).padStart(2, '0')}` });
    open.addEventListener('change', () => { const [, a, b] = /^(\d\d):(\d\d)/.exec(open.value) ?? []; if (a) this.edit((x) => { x.shop.open = 3600 * Number(a) + 60 * Number(b); }); });
    // 1970-01-04는 일요일이다
    const week = [1, 2, 3, 4, 5, 6, 0].map((d) => { const name = dayName(3 + d, this.lang, { weekday: 'long' }); const x = this.number(`week-${d}`, name, shop.week[d]!, (v) => this.edit((b) => { b.shop.week = b.shop.week.map((w, i) => (i === d ? v! : w)); }), { most: 24 }, `${name}: ${uiText('일하는 시간')}`); x.querySelector('span')!.setAttribute('data-i18n-skip', ''); return x; });
    this.body = h('div', { class: 'nest lead' },
      hint('공정마다 드는 시간과 일하는 날을 넣으면 다 되는 날과 날마다 할 일을 셈합니다. 부품 수와 엣지 길이, 구멍 수는 부품 목록의 것이고, 작업장에서 한 것으로 표시한 부품은 뺍니다.'),
      host.many ? sites : null,
      h('div', { class: 'nest-fields' }, ...(host.many ? [] : own(0)), from),
      ...(host.many ? [this.order()] : []),
      this.fold('steps', '공정마다 드는 시간과 자리', fresh, hint('시간은 비어 있습니다. 앱이 짐작하지 않으니 공방에서 잰 것을 넣으세요. 한 공정에 여러 칸을 넣으면 더합니다. 하지 않는 공정은 끄세요.'), ...STEPS.map((s) => this.rule(s))),
      this.fold('added', '사이에 끼울 공정', !!shop.added?.length, this.addedRules()),
      this.fold('days', '일하는 시간과 쉬는 날', false, hint('처음 값(월요일부터 금요일까지 8시간, 9시 시작)은 앱이 정한 것입니다. 쉬는 시간을 뺀 시간을 넣고, 공휴일은 날짜를 더해 넣으세요.'),
        h('div', { class: 'nest-fields' }, this.number('people', '모두 몇 명인가(비우면 자리의 수대로)', shop.people, (v) => this.edit((b) => { b.shop.people = v; }), { may: true, least: 1, most: MOST.seats, whole: true }), h('label', { class: 'nest-field' }, h('span', {}, '일을 시작하는 시각'), open)),
        h('h4', { class: 'nest-head' }, '요일마다 일하는 시간'), h('div', { class: 'nest-fields' }, ...week),
        h('h4', { class: 'nest-head' }, '날짜마다 다른 시간'), this.dayRules()),
      this.fold('past', '실제로 걸린 시간', false, this.past()),
      this.failed ? hint('이 브라우저에 기억하지 못했습니다. 이 창에서만 씁니다.') : null,
      this.error,
      this.live,
      this.fold('how', '어떻게 셈하나', false, h('ul', { class: 'nest-lots' }, ...[
        '부품은 재단, 엣지, 구멍과 홈을 저마다 지나고, 한 가구의 부품이 모두 되면 조립하고 포장합니다. 설치는 그 현장의 것을 모두 포장한 다음입니다.',
        '원판에 앉혀 두었으면 원판 한 장을 다 잘라야 거기 든 부품이 나옵니다.',
        '판과 각재만 셈합니다. 철물을 다는 시간은 조립에 드는 시간에 함께 넣으세요.',
        '한 자리에서는 한 번에 하나만 하고, 일하는 사람이 모두 몇 명인지를 넘지 않습니다. 한 일을 둘이 나눠 하지 않습니다.',
        '준비는 그 공정을 하는 날마다 자리마다 한 번입니다. 마르는 시간은 밤과 쉬는 날에도 갑니다.',
        '네 가지 차례로 놓아 보고 먼저 끝나는 것을 씁니다. 모든 차례를 대어 본 것은 아니어서 더 빠른 차례가 있을 수 있습니다.',
      ].map((s) => h('li', {}, s)))));
    el.append(bare ? this.body : groupSection('공정 시간과 납기', this.body));
    // 읽지 못하면 아래의 답이 그렇다고 말한다(compute)
    if (host.many) void Promise.resolve(host.needs()).catch(() => null).then((x) => { if (sites.isConnected && x) sites.replaceChildren(...x.sites.map((s, i) => h('fieldset', { class: 'nest-lot' }, h('legend', SKIP, ...mixNodes(s.name)), h('div', { class: 'nest-fields' }, ...own(i))))); });
    this.live.replaceChildren(...this.answered());
    void this.compute();
  }
  private order(): HTMLElement {
    const x = h('select', { class: 'nest-input', 'data-lead': 'order' }, h('option', { value: '' }, '약속한 날이 급한 것부터'), h('option', { value: 'queue' }, '받은 차례대로'));
    x.value = this.host.plan().queue ? 'queue' : '';
    x.addEventListener('change', () => { this.host.setPlan({ ...this.host.plan(), queue: x.value === 'queue' }); this.touched(); });
    return h('div', { class: 'nest-fields' }, h('label', { class: 'nest-field' }, h('span', {}, '현장의 차례'), x));
  }
}
