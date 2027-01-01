/**
 * 626차: 「판 부품」 탭의 「가구마다 확인」(누를 때 받는 조각) — 만들기 전 점검 · 경첩 · 쇼바 · 레일 · 선반의 휨 · 넘어짐 · 벽과의 맞음 · 재단과 철물의 빠진 값을 가구마다 한 줄로 보이고, 누르면 그 화면의 그 가구로 간다. 모으는 것은 surveyjob.ts, 종이와 CSV는 surveypaper.ts다.
 * 전에는 저마다 다른 화면을 열어 보아야 했고, 값을 넣지 않아 셈하지 않은 것이 살필 것이 없는 것과 구별되지 않았다.
 *
 * - 새로 셈하지 않는다: 화면마다의 답을 그대로 받는다(tell). 지금의 값으로 낸 답이 없는 화면만 셈하게 하고, 값을 하나 고치면 그 값을 쓰는 화면만 다시 셈한다
 * - 화면 하나를 받지 못했거나 셈하지 못했으면 그 갈래는 모든 가구에서 보지 않은 것이다. 빈 칸으로 두지 않는다
 * - 벽은 잰 것이 있을 때만 가구의 자리까지 셈한다. 화면에 그린 것을 건드리지 않게 따로 만든 FitView 하나로 벽을 차례로 본다
 * - 일의 양: 화면들의 셈과, 부품의 수
 */
import type { CheckView } from './checkview';
import { partsName } from './checkjob';
import type { SkpDoc } from './doc';
import { h } from './dom';
import type { EdgeView } from './edgeview';
import { printPages } from './exporter';
import { fileText as F, joinMixed, mix, type Mixed } from './filetext';
import type { FitView } from './fitview';
import { fmtCount } from './format';
import type { FurnView, Unit } from './furnview';
import type { GoodsView } from './goodsview';
import type { HingeView } from './hingeview';
import { mixNodes, mixText, uiText } from './i18n';
import { moreBtn } from './more';
import { unitText } from './owners';
import { groupSection, hint } from './panel';
import { loadPaper } from './paperstore';
import { nameOf, save } from './partscsv';
import { PAPERS } from './printscale';
import type { PlateList } from './protocol';
import type { DropView } from './dropview';
import type { HangView } from './hangview';
import type { LightView } from './lightview';
import type { NicheView } from './nicheview';
import type { RailView } from './railview';
import { ALL, type Brief, briefOf, type Cell, cellText, type Goto, type Item, itemText, type Kind, KINDS, LEGEND, LOOSE, missing, type Row, rowsOf, SHORT, signOf, stateOf, sumOf, type Told } from './surveyjob';
import { surveyCsv, surveyPage, type SurveySheet, surveyStyle } from './surveypaper';
import { usesDecimalComma } from './units';

export interface SurveyHost {
  checks(): Promise<CheckView | null>;
  hinges(): Promise<HingeView | null>;
  rails(): Promise<RailView | null>;
  /** 630차 */
  niches(): Promise<NicheView | null>;
  /** 631차 */
  hangs(): Promise<HangView | null>;
  /** 633차: 홈과 구멍을 낸 가구에서는 내기 앞의 가구에서 셈한 것 */
  lights(): Promise<LightView | null>;
  drops(): Promise<DropView | null>;
  /** 화면에 그린 것이 아니라 따로 만든 것. 지은 가구라 벽에 맞추지 못하면 null */
  walls: (() => Promise<FitView | null>) | null;
  goods(): Promise<GoodsView | null>;
  /** 그 화면을 펴고 그 줄이나 칸으로 */
  go(to: Goto): void;
  light(own: readonly number[]): void;
  reveal(): void;
  /** 가구 번호를 적은 종이를 인쇄했다 */
  out(): void;
  track(format: 'csv'): void;
}
const SKIP = { 'data-i18n-skip': '' };
/** 한 번에 그리는 줄, 한 칸에서 한 번에 보이는 말, 먼저 넣을 값의 수 */
const [LINES, SAID, FIRST] = [40, 8, 5];
/** 셈하는 묶음들과 그것이 채우는 갈래 */
const JOBS = { check: ['check', 'sag', 'tip'], hinge: ['hinge', 'stay'], rail: ['rail'], wall: ['wall'], blank: ['blank'], seat: ['seat'], hang: ['hang'], lamp: ['lamp'], drop: ['drop'] } as const satisfies Record<string, readonly Kind[]>;
type Job = keyof typeof JOBS;
const NAMES = Object.keys(JOBS) as Job[];
const PROMISE = '저마다의 화면에 넣은 값으로 본 것을 모은 것이고 안전하다고 보증하지 않습니다. 「보지 않은 것」은 괜찮다는 뜻이 아닙니다.';
const FAILED: Item = { names: [], text: ['셈하지 못해 보지 않음: 그 화면을 열어 까닭을 보세요'], go: { view: 'check' } };

export class SurveyView {
  private list: PlateList | null = null;
  private turn = 0;
  private opened = false;
  private busy = false;
  private again = false;
  /** 묶음마다 받은 말. 아직이면 없다 */
  private readonly parts = new Map<Job, readonly Told[]>();
  private walls: FitView | null = null;
  private wallSign = '';
  /** 말은 받은 때의 언어다 */
  private lang = '';
  private open_: Unit | null | 'loose' | undefined = undefined;
  private shown = LINES;
  private readonly whole = new Set<string>();
  private each = true;
  private said: Mixed = [];
  private given: [Mixed, Mixed][] = [];
  private body: HTMLElement | null = null;
  private live: HTMLElement | null = null;
  private waits: (() => void)[] = [];

  constructor(private readonly host: SurveyHost, private readonly d: SkpDoc, private readonly furn: FurnView, private readonly edges: Pick<EdgeView, 'cut'>, /** 630차: 넣을 가전을 기억하는 곳(고친 가구에서는 처음 모형의 것) */ private readonly keep: FurnView = furn) {}

  set(list: PlateList | null): void {
    this.list = list;
    this.clear();
  }
  private clear(): void {
    this.turn++;
    this.parts.clear();
    [this.busy, this.again, this.open_, this.shown, this.said, this.wallSign] = [false, false, undefined, LINES, [], ''];
    this.whole.clear();
    this.idle();
  }
  /** 가구를 나눈 것이나 철물에서 세는 것이 달라졌다 */
  regroup(): void {
    this.clear();
    if (this.opened) void this.run();
  }
  open(): void {
    this.opened = true;
    void this.run();
  }
  close(): void {
    this.opened = false;
    this.turn++;
    this.busy = false;
    this.idle();
  }
  /** 어느 화면의 답이나 값이 달라졌을 수 있다: 지금의 답을 다시 받는다. 달라지지 않은 화면은 다시 셈하지 않는다 */
  poke(): void {
    if (!this.opened || !this.list) return;
    if (this.busy) this.again = true;
    else void this.run();
  }

  // ───────────────────────── 모으기 ─────────────────────────

  private idle(): void {
    for (const ok of this.waits.splice(0)) ok();
  }
  /** 묶음 하나의 말을 받는다. 받지 못했으면 그 갈래를 보지 못했다고 말한다 */
  private async told(job: Job, alive: () => boolean): Promise<readonly Told[]> {
    const { host } = this;
    const lost = (text: Mixed, go: Goto): Told[] => JOBS[job].map((kind) => ({ unit: undefined, kind, blinds: [{ names: [], text, go }] }));
    if (job === 'check') {
      const view = await host.checks();
      if (!view) return lost(FAILED.text, { view: 'check' });
      const ok = await view.ready();
      return ok ? view.tell() : lost(view.unread ? ['점검의 칸에 읽지 못한 값이 있어 보지 않음'] : FAILED.text, { view: 'check', key: 'bad' });
    }
    if (job === 'hinge') {
      const view = await host.hinges();
      return view && (await view.ready()) ? view.tell() : lost(FAILED.text, { view: 'hinge' });
    }
    if (job === 'rail') {
      const [view, checks] = [await host.rails(), await host.checks()];
      return view && (await view.ready()) ? view.tell(checks?.pull ?? null) : lost(FAILED.text, { view: 'rail' });
    }
    if (job === 'wall') {
      if (!host.walls) return lost(['지은 가구에서는 벽을 재지 않음: 처음 파일에서 보세요'], { view: 'fit' });
      const sign = JSON.stringify([this.furn.kept?.fit, this.furn.kept?.ways, this.furn.kept?.install, document.documentElement.lang]);
      const had = this.parts.get('wall');
      if (had && sign === this.wallSign) return had;
      const view = (this.walls ??= await host.walls());
      view?.set(this.list);
      const got = view && (await view.tell(alive));
      if (got) this.wallSign = sign;
      return got ?? lost(FAILED.text, { view: 'fit' });
    }
    if (job === 'seat') {
      // 넣을 가전을 정하지 않았으면 조각을 받지 않는다
      if (!this.keep.kept?.niches?.length) return [];
      const view = await host.niches();
      return view && (await view.ready()) ? view.tell() : lost(FAILED.text, { view: 'niche' });
    }
    if (job === 'hang') {
      // 아무것도 넣지 않았으면 조각을 받지 않는다
      if (!this.keep.kept?.hang) return [];
      const view = await host.hangs();
      return view && (await view.ready()) ? view.tell() : lost(FAILED.text, { view: 'hang' });
    }
    if (job === 'lamp' || job === 'drop') {
      // 단 조명이나 놓을 기구가 없으면 조각을 받지 않는다
      const kept = this.keep.kept;
      if (job === 'lamp' ? !kept?.light?.lamps.length : !kept?.drop?.seats.length) return [];
      const view = job === 'lamp' ? await host.lights() : await host.drops();
      if (!view || !(await view.ready())) return lost(FAILED.text, { view: job === 'lamp' ? 'light' : 'drop' });
      // 내기 앞의 가구에서 셈한 것이면 가구는 번호로 잇는다
      const { units } = this.furn;
      return view.tell().map((t) => (t.unit && t.unit !== 'loose' ? { ...t, unit: units.find((u) => u.no === (t.unit as Unit).no) ?? (units.length ? 'loose' : null) } : t));
    }
    const goods = await host.goods();
    return this.blanks(goods && (await goods.ready()) ? goods : null);
  }
  /** 재단과 철물의 빠진 값: 재질, 재단 크기, 어디에도 세지 않은 것 */
  private blanks(goods: GoodsView | null): Told[] {
    const { list, furn } = this;
    const { aparts, units } = furn;
    const counted = new Set(goods?.items().flatMap((x) => x.own) ?? []);
    const by = new Map(units.flatMap((u) => u.own.map((i) => [i, u] as const)));
    const out: Told[] = [];
    const at = (i: number): Told['unit'] => (units.length ? (by.get(i) ?? 'loose') : null);
    for (const [i, a] of aparts.entries()) {
      const unit = at(i);
      if (counted.has(i)) { out.push({ unit, kind: 'blank', n: 1 }); continue; }
      const blinds: Item[] = [];
      const names = [a.row < 0 ? (['판이 아닌 것'] as Mixed) : partsName({ aparts: [[i]] }, list!, furn, [0])];
      if (a.row < 0) { if (goods) blinds.push({ names: [], text: ['판으로도 각재로도 철물로도 세지 않은 것이 있음'], go: { view: 'goods' } }); }
      else {
        if (!list!.rows[a.row]!.mats.length) blinds.push({ names, text: ['재질을 칠하지 않아 무엇으로 자를지 모름'], go: { view: 'edges', key: String(a.row) } });
        const cut = this.edges.cut(a.row);
        if (cut && 'why' in cut) blinds.push({ names, text: mix`재단 크기를 셈하지 못함(${F(uiText(cut.why))})`, go: { view: 'edges', key: String(a.row) } });
      }
      out.push({ unit, kind: 'blank', n: 1, blinds });
    }
    // 상자로 그린 경첩은 나무 조각과 구별되지 않아 판으로 읽히고, 그 문은 몸통에 붙은 것으로 보인다: 문이 없다고 하지 않는다
    for (const x of goods?.unsure() ?? []) out.push({ unit: units.length ? (x.unit ?? 'loose') : null, kind: 'blank', blinds: [{ names: [x.name], text: ['나무 조각인지 철물인지 몰라 철물로 세지 않음'], go: { view: 'goods' } }], unsure: true });
    if (!goods) out.push({ unit: undefined, kind: 'blank', blinds: [{ names: [], text: ['철물을 세지 못함'], go: { view: 'goods' } }] });
    return out;
  }
  private async run(): Promise<void> {
    const turn = ++this.turn;
    const alive = (): boolean => turn === this.turn;
    if (!this.list) return this.idle();
    this.busy = true;
    this.lang = document.documentElement.lang;
    this.redraw();
    do {
      this.again = false;
      try {
        if (!(await this.furn.ready())) throw new Error('가구를 나누지 못함');
      } catch (e) {
        console.error(e);
        if (!alive()) return;
        for (const job of NAMES) this.parts.set(job, JOBS[job].map((kind) => ({ unit: undefined, kind, blinds: [FAILED] })));
        break;
      }
      for (const job of NAMES) {
        let got: readonly Told[];
        try {
          got = await this.told(job, alive);
        } catch (e) {
          console.error(e);
          got = JOBS[job].map((kind) => ({ unit: undefined, kind, blinds: [FAILED] }));
        }
        if (!alive()) return;
        this.parts.set(job, got);
        this.redraw();
      }
      try {
        const [checks, hinges, rails] = [await this.host.checks(), await this.host.hinges(), await this.host.rails()];
        if (!alive()) return;
        this.given = [...(checks?.given() ?? []), ...(hinges?.values() ?? []), ...(rails?.values() ?? [])];
      } catch (e) {
        console.error(e);
        this.given = [];
      }
      // 모으는 사이 값을 고쳤으면 다시 받는다
    } while (this.again);
    this.busy = false;
    this.redraw();
    this.idle();
  }
  /** 모두 모일 때까지 */
  async ready(): Promise<boolean> {
    // 모으는 사이 가구나 철물을 다시 세면 처음부터 다시 모은다. 전에는 느린 기기에서 그사이에 물으면 모으지 못했다고 했다(633차)
    for (let k = 0; k < 4 && this.list; k++) {
      if (this.busy) await new Promise<void>((ok) => { this.waits.push(ok); });
      else await this.run();
      if (!this.busy && this.parts.size === NAMES.length) return true;
    }
    return false;
  }
  /** 답이 달라졌는지 볼 글(작업 묶음) */
  get sign(): string {
    return `${this.each} ${JSON.stringify(this.rows().map((r) => ALL.map((k) => { const c = r.cells[k]; return [stateOf(c), c.finds.map((x) => mixText(itemText(x))), c.blinds.map((x) => mixText(itemText(x)))]; })))}`;
  }
  /** 627차: 모은 현장에 담을 답. 모두 모으지 못했으면 null */
  async brief(): Promise<Brief[] | null> {
    return (await this.ready()) ? briefOf(this.rows()) : null;
  }
  /** 지금까지 받은 줄들 */
  rows(): Row[] {
    return rowsOf(this.furn.units, [...this.parts.values()].flat());
  }

  // ───────────────────────── 화면 ─────────────────────────

  private nameOf(unit: Row['unit']): string {
    return unit === 'loose' ? uiText(LOOSE) : unit ? unitText(unit) : uiText('모형 전체');
  }
  private jobOf(k: Kind): Job {
    return NAMES.find((j) => (JOBS[j] as readonly Kind[]).includes(k))!;
  }
  private button(key: string, name: string, run: () => void, more: Record<string, string | boolean | undefined> = {}): HTMLButtonElement {
    const b = h('button', { class: 'mini-btn', type: 'button', 'data-survey': key, ...more }, name);
    b.addEventListener('click', run);
    return b;
  }
  private land(key: string): void {
    this.live?.querySelector<HTMLElement>(`[data-survey="${key}"]`)?.focus({ preventScroll: true });
  }
  private redraw(): void {
    const { live } = this;
    if (!live) return;
    const old = document.activeElement as HTMLElement | null;
    const at = old && live.contains(old) ? old.dataset.survey : undefined;
    live.replaceChildren(...this.answered());
    if (at) this.land(at);
  }
  private sumText(rows: readonly Row[]): Mixed {
    const { look, blind, ok } = sumOf(rows);
    return joinMixed([[`가구 ${fmtCount(rows.filter((r) => r.unit !== 'loose').length)}개`], [`살필 것이 있는 줄 ${fmtCount(look)}개`], [`보지 않은 것이 있는 줄 ${fmtCount(blind)}개`], [`둘 다 없는 줄 ${fmtCount(ok)}개`]]);
  }
  private answered(): HTMLElement[] {
    const said = h('p', { class: 'cmp-status', role: 'status', ...SKIP }, ...mixNodes(this.busy ? ['저마다의 화면에서 답을 모으는 중…'] : this.said));
    const rows = this.rows();
    const done = this.parts.size === NAMES.length;
    if (!this.parts.size) return [said];
    const first = missing(rows);
    return [
      ...(done && !this.busy ? [h('p', { class: 'cmp-status survey-sum', ...SKIP }, ...mixNodes(this.sumText(rows)))] : []),
      this.table(rows),
      hint(LEGEND),
      ...(done && first.length ? [
        h('h4', { class: 'nest-head' }, '먼저 볼 것: 많은 가구에서 보지 않은 까닭'),
        h('ul', { class: 'nest-lots survey-first', ...SKIP }, ...first.slice(0, FIRST).map((x, i) => { const b = this.button(`first-${i}`, '', () => this.host.go(x.go), { class: 'mini-btn paint-row' }); b.append(...mixNodes(mix`${F(uiText(KINDS[x.kind]))}: ${F(mixText(x.text))}`)); return h('li', {}, b, ' ', h('small', {}, ...mixNodes([`줄 ${fmtCount(x.rows)}개`]))); })),
      ] : []),
      h('p', { class: 'hint' }, PROMISE),
      h('div', { class: 'file-acts' }, this.button('print', '가구마다 확인한 표 인쇄', () => this.print(), { disabled: !done || this.busy }), this.button('csv', 'CSV 받기', () => this.csv(), { disabled: !done || this.busy })),
      said,
    ];
  }
  /** 칸 하나: 기호와 수. 읽어 주는 글은 말로 */
  private mark(c: Cell, wait: boolean): HTMLElement {
    if (wait) return h('td', { class: 'survey-wait' }, '…');
    const s = stateOf(c);
    const say = mixText(cellText(c));
    return h('td', { class: `survey-${s}`, ...SKIP }, h('span', { role: 'img', title: say, 'aria-label': say, 'data-i18n-keep': 'title aria-label' }, signOf(c.finds.length, c.blinds.length, s)));
  }
  private table(rows: readonly Row[]): HTMLElement {
    const tbody = h('tbody');
    const add = (i: number): HTMLElement => {
      const r = rows[i]!;
      const on = this.open_ === r.unit;
      const b = this.button(`row-${i}`, this.nameOf(r.unit), () => { this.open_ = on ? undefined : r.unit; if (!on && r.unit && r.unit !== 'loose') this.host.light(r.unit.own); this.redraw(); }, { class: 'mini-btn paint-row', 'aria-expanded': String(on), ...SKIP });
      tbody.append(h('tr', {}, h('th', { scope: 'row' }, b), ...ALL.map((k) => this.mark(r.cells[k], !this.parts.has(this.jobOf(k))))));
      if (on) tbody.append(h('tr', { class: 'paint-open' }, h('td', { colspan: String(ALL.length + 1) }, h('div', {}, this.card(r, i)))));
      return b;
    };
    const to = Math.min(this.shown, rows.length);
    for (let i = 0; i < to; i++) add(i);
    const more = moreBtn(rows.length, to, LINES, (from, end) => { this.shown = end; const first = add(from); for (let i = from + 1; i < end; i++) add(i); return first; });
    return h('div', {}, h('div', { class: 'sets-table paint-table survey-table', role: 'group', tabindex: '0', 'aria-label': '가구마다의 답' }, h('table', {}, h('thead', {}, h('tr', {}, h('th', { scope: 'col' }, '가구'), ...ALL.map((k) => h('th', { scope: 'col', title: KINDS[k] }, SHORT[k])))), tbody)), ...(more ? [more] : []));
  }
  /** 가구 하나의 낱낱: 갈래마다 살필 것과 보지 않은 것. 누르면 그 화면으로 */
  private card(r: Row, at: number): HTMLElement {
    return h('div', { class: 'survey-card' }, ...ALL.filter((k) => this.parts.has(this.jobOf(k))).map((k) => {
      const c = r.cells[k];
      const lines = (l: readonly Item[], cls: string, id: string): HTMLElement[] => {
        if (!l.length) return [];
        const key = `${at}-${k}-${id}`;
        const all = this.whole.has(key) || l.length <= SAID;
        const item = (x: Item, i: number): HTMLElement => { const b = this.button(`${key}-${i}`, '', () => this.host.go(x.go), { class: 'mini-btn paint-row' }); b.append(...mixNodes(itemText(x))); return h('li', {}, b); };
        return [...(c.finds.length && c.blinds.length ? [h('p', { class: `survey-head ${cls}` }, cls === 'survey-look' ? '살필 것' : '보지 않은 것')] : []), h('ul', { class: 'nest-lots', ...SKIP }, ...(all ? l : l.slice(0, SAID)).map(item)), ...(all ? [] : [this.button(`${key}-more`, `나머지 ${fmtCount(l.length - SAID)}개 보기`, () => { this.whole.add(key); this.redraw(); this.land(`${key}-${SAID}`); })])];
      };
      return h('section', {}, h('h4', { class: 'nest-head', ...SKIP }, ...mixNodes(mix`${F(uiText(KINDS[k]))}: ${F(mixText(cellText(c)))}`)), ...lines(c.finds, 'survey-look', 'look'), ...lines(c.blinds, 'survey-blind', 'blind'), ...(c.notes.length ? [h('p', { class: 'hint', ...SKIP }, ...mixNodes(joinMixed(c.notes)))] : []));
    }), h('div', { class: 'file-acts' }, ...(r.unit && r.unit !== 'loose' ? [this.button(`see-${at}`, '3D에서 보기', () => { this.host.light((r.unit as Unit).own); this.host.reveal(); })] : [])));
  }

  // ───────────────────────── 내기 ─────────────────────────

  private sheet(): SurveySheet {
    const say = (l: readonly Item[]): string[] => l.map((x) => mixText(itemText(x)));
    const rows = this.rows();
    return {
      title: this.d.name, kinds: ALL.map((k) => uiText(KINDS[k])), sum: mixText(this.sumText(rows)), notes: [uiText(PROMISE)], given: this.given.map(([k, v]) => [mixText(k), mixText(v)] as const),
      rows: rows.map((r) => ({ name: this.nameOf(r.unit), cells: ALL.map((k) => { const c = r.cells[k]; return { state: mixText(cellText(c)), finds: say(c.finds), blinds: say(c.blinds), notes: c.notes.map((m) => mixText(m)) }; }) })),
    };
  }
  /** 작업 묶음에 넣을 쪽 */
  async pack(alive: () => boolean): Promise<HTMLElement | null> {
    const ok = await this.ready();
    if (!alive()) return null;
    if (!ok) throw new Error('가구마다의 답을 모으지 못했습니다.');
    return h('div', { class: 'print-steps print-checks print-survey' }, surveyPage(this.sheet(), this.each));
  }
  private print(): void {
    const [w, tall] = PAPERS[loadPaper(this.d.units)]!;
    printPages(h('div', { class: 'print-sheet print-steps print-checks print-survey', 'aria-hidden': 'true', ...SKIP, translate: 'no' }, h('style', {}, surveyStyle(w, tall)), surveyPage(this.sheet(), this.each)));
    this.host.out();
  }
  private csv(): void {
    const name = nameOf(this.d.name, '-survey.csv');
    save(surveyCsv(this.sheet(), usesDecimalComma(document.documentElement.lang || 'ko')), name);
    this.host.track('csv');
    this.said = [F(name)];
    this.redraw();
  }
  render(el: HTMLElement): void {
    if (!this.list) return;
    this.live = h('div', { class: 'paint-live' });
    const each = h('input', { type: 'checkbox', 'data-survey-each': '' });
    each.checked = this.each;
    each.addEventListener('change', () => { this.each = each.checked; });
    this.body = h('div', { class: 'nest hinges survey' },
      hint('가구마다 점검 · 경첩 · 쇼바 · 레일 · 선반의 휨 · 넘어짐 · 벽 · 빠진 값 · 가전의 자리 · 벽에 거는 고정 · 조명 · 위에서 놓는 기구의 답을 한 줄로 모읍니다. 답은 저마다의 화면이 낸 것이고, 가구를 누르면 낱낱이 나오고 낱낱을 누르면 그 화면의 그 자리로 갑니다.'),
      this.live,
      h('label', { class: 'prow opt' }, each, h('span', { class: 'name' }, '인쇄에 낱낱의 말도 넣기')));
    el.append(groupSection('가구마다 확인', this.body));
    this.live.replaceChildren(...this.answered());
    if (this.opened && !this.busy && this.lang !== document.documentElement.lang) void this.run();
  }
}
