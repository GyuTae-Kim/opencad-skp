/**
 * 609차: 「판 부품」 탭의 「여러 현장 함께 재단」(누를 때 받는 조각) — 여러 파일의 부품을 모아 한 번에 원판에 앉히고, 이름표와 작업장의 표시, 재료비를 현장마다 나눈다. 셈은 pool.ts, 앉히는 셈은 convert/nest.ts poolSteps다.
 * 전에는 파일 하나의 부품만 앉혀, 작은 현장이 서넛이면 저마다 원판의 끝을 남겨 버렸다.
 *
 * - 모은 것을 부품 목록 하나로 지어 원판 배치(nestview.ts) · 이름표(labelview.ts) · 작업장 화면(shopview.ts)을 그대로 쓴다. 굳은 원판과 남은 토막, 배치 DXF와 CSV도 파일 하나일 때와 같다
 * - 모음은 이 창의 것 하나다(문서를 바꿔 열어도 남는다). 이 브라우저에 두고(poolstore.ts), 파일로 저장해 다시 열 수 있다. 어디로도 보내지 않는다
 * - 다른 SKP는 화면에 띄우지 않고 읽어 지금 문서와 같은 길로 부품을 찾는다(platesview.ts readJob): 뽑은 번호와 뺀 철물, 엣지의 두께가 그 파일을 열었을 때와 같다
 * - 표시는 저마다의 파일의 기억(keep.ts)으로도 옮겨 적는다. 그 파일을 열면 「잘랐음」이 이어진다. 그 파일에서 그사이 표시한 것도 모음을 펼 때 맞춘다
 * - 같은 판인지는 이름과 두께가 같을 때만 저절로이고, 나머지는 묻는다
 * - 611차: 각재도 모아 한 원재에서 자르고(barview.ts) 재료비와 살 것에 넣는다. 부품마다의 가공 도면도 모은 채 한 번에 인쇄한다(drawview.ts DrawSite)
 * - 614차: 가공 도면과 작업장에 그 파일에서 찾은 철물 구멍의 묶음도 나온다(pool.ts JobKit)
 * - 616차: 무늬를 이을 묶음도 모은 채 고치고 새로 묶는다(matchview.ts를 현장마다 하나씩). 고친 것은 그 파일의 기억에도 적어, 그 파일을 열면 이어진다. 앞에 모은 것이면 그 파일에서 고친다
 * - 623차: 그 파일의 「칠하기」에서 고른 부품은 넓이까지 담아(pool.ts coat) 납기의 칠하는 시간과 살 도료를 함께 셈한다
 * - 일의 양: 부품의 수(목록을 지을 때마다)와 원판에 앉히는 셈
 */
import type { MatchAsk } from '../convert/match';
import type { NestPlan } from '../convert/nest';
import { pace } from './apartmesh';
import { safeStorage } from './backdrop';
import { BarView } from './barview';
import { barKey, boardKey, edgeKey, goodsKey, type Run, workKey } from './costkey';
import { type CostLine, type Costed, costed, type Group, GROUP_KEYS, GROUPS, longWork, PERS, perOf, SAW, WORK_KINDS, WORKS } from './costs';
import { editBook, loadBook } from './coststore';
import type { SkpDoc } from './doc';
import { h } from './dom';
import { type DrawEdges, drawingPage, DrawView } from './drawview';
import { downloadBlob, printPages } from './exporter';
import { fileText as F, joinMixed, mix, type Mixed, nameText } from './filetext';
import { baseName, fmtCount, fmtNum } from './format';
import { mixNodes, mixText, uiText } from './i18n';
import { pickSkp } from './infotab';
import { Keep, type KeptMatch, readKept } from './keep';
import { LabelView, outlinePath } from './labelview';
import type { Laid } from './laid';
import { tidy } from './laid';
import { amountCell, markHint, moneyText, priceTyped, quantityCell, quantityText, readPrice } from './money';
import { lotMark } from './neststore';
import { type NestEdges, type NestMatch, NestView } from './nestview';
import type { Owners, Unit } from './owners';
import { folder } from './packlay';
import { moreBtn } from './more';
import { groupSection, hint } from './panel';
import { loadPaper, savePaper } from './paperstore';
import { noTextOf, setLetters, siteLetter } from './partno';
import { nameOf, num, save, table, text } from './partscsv';
import { areaText, calledPaint, paintLines, volText } from './paintjob';
import { loadPaints } from './paintstore';
import { asksOf, backOf, boardsFor, coatOf, countsOf, emptyPool, type Job, jobFile, jobNo, joinable, kinOf, kitsIn, leftIn, lotsOf, type Pool, poolFile, poolList, type PoolList, poolTagger, readPool, removeJob, replaceJob, setSets, siteOf, spreadMatch, syncJob, tintOf } from './pool';
import { poolNeeds as leadNeeds } from './leadneeds';
import { loadLead } from './leadstore';
import { LeadView } from './leadview';
import { mergePools, shared } from './poolmerge';
import { loadPool, loadSame, savePool, saveSame } from './poolstore';
import { MatchView } from './matchview';
import { pressing } from './press';
import { MARGIN, PAPERS } from './printscale';
import type { PlateLoop, PlateRow } from './protocol';
import { extrasOf } from './remakejob';
import { RemakeView } from './remakeview';
import { rowSaid, sayFor } from './setjob';
import type { KeptDone } from './shopmarks';
import { type ShopFurn, ShopView } from './shopview';
import { renameSite } from './stock';
import { loadStock } from './stockstore';
import { barless, barNeed, BARS, boardNeed, NEST, poolNeeds } from './stockneeds';
import { ALL, type Brief, KINDS, LEGEND, LOOSE as REST, sayOf, SHORT, signOf } from './surveyjob';
import { anyStock } from './stockkey';
import { StockView } from './stockview';
import { plainUnit, usesDecimalComma } from './units';

export interface PoolHost {
  /** 탭을 다시 그린다 */
  show(): void;
  track(format: 'dxf' | 'csv'): void;
  modal(back: (() => void) | null): void;
  /** 연 문서의 부품들. 찾지 못했으면 null */
  mine(): Promise<Job | null>;
  /** 다른 SKP를 읽는다. 읽지 못했으면 그 까닭 */
  read(file: File, step: (f: number) => void): Promise<Job | { why: Mixed }>;
  /** 표시를 저마다의 파일에 옮겨 적었다(연 문서의 작업장을 다시 그린다) */
  marked(): void;
  /** 616차: 무늬 묶음을 저마다의 파일에 옮겨 적었다 */
  matched?(): void;
}
const SKIP = { 'data-i18n-skip': '' };
/** 가구마다의 답을 한 번에 그리는 줄의 수 */
const LINES = 40;
/** 이 창의 모음 */
const state: { pool: Pool | null; ready: Promise<void> | null; lost: boolean } = { pool: null, ready: null, lost: false };
/** 처음으로(시험) */
export const resetPool = (): void => { Object.assign(state, { pool: null, ready: null, lost: false }); };
const sameGroups = (a: readonly KeptMatch[], b: readonly KeptMatch[]): boolean => a.length === b.length && a.every((x, i) => { const y = b[i]!; return x.grain === y.grain && x.join === y.join && x.line === y.line && x.gap === y.gap && x.ids.length === y.ids.length && x.ids.every((id, k) => id === y.ids[k]); });
const inchy = (d: Pick<SkpDoc, 'units'>): boolean => ['in', 'ft', 'yd'].includes(plainUnit(d.units).name);

export class PoolView {
  private now: PoolList | null = null;
  private readonly nest: NestView;
  private readonly labels: LabelView;
  /** 611차: 모은 각재와, 부품마다의 가공 도면 */
  private readonly bars: BarView;
  private readonly draws: DrawView;
  private readonly shop: ShopView;
  /** 622차: 부품 하나만 다시 만들기. 철물은 저마다의 파일에 있다 */
  private readonly remake: RemakeView;
  /** 610차: 모은 배치와 현장마다의 엣지 · 철물로 살 것 */
  private readonly stock: StockView;
  /** 620차: 모은 현장들의 공정 시간과 납기 */
  private readonly lead: LeadView;
  /** 611차: 무늬를 이을 묶음. 616차부터 현장마다 고친다. 앞을 보는 판을 담지 않은 현장(앞에 모은 것)의 것은 그 파일에서 고른 그대로다 */
  private readonly runs: NestMatch = ((view: PoolView): NestMatch => ({
    asks: () => view.asks(),
    get count() { return view.asks().length; },
    get can() { return view.matches.size > 0; },
    land: (name) => view.unfit(name),
    render: (el, wait) => view.matchForm(el, wait),
  }))(this);
  /** 616차: 현장마다의 묶음 고치기와, 지금 보는 현장 */
  private readonly matches = new Map<number, MatchView>();
  private matchSite = 0;
  private readonly keeps = new Map<string, Keep>();
  private said: Mixed = [];
  private bad: Mixed = [];
  /** 읽는 중인 파일의 이름 */
  private busy = '';
  private turn = 0;
  /** 고친 파일로 보이는 것을 바꿀지 묻는 중 */
  private ask: { old: number; next: Job } | null = null;
  /** 지금 모음을 버리고 열지 묻는 중 */
  private other: Pool | null = null;
  /** 비우거나 빼거나 바꾸기 전의 모음(되돌리기). 그 뒤에 표시하면 없앤다: 표시까지 돌아가지 않게 */
  private before = '';
  private body: HTMLElement | null = null;
  private paper: string;
  private readonly folds: Record<string, boolean> = {};
  private readonly typed = new Map<string, string>();

  constructor(
    private readonly host: PoolHost,
    private readonly d: SkpDoc,
  ) {
    this.paper = loadPaper(d.units);
    const doc = Object.create(d, { name: { get: () => `${uiText('여러 현장')}.skp` } }) as SkpDoc;
    const at = (): PoolList => this.now!;
    const edges = {
      rows: () => at().sawn, cut: (row: number) => at().cuts[row] ?? null, get chosen() { return at().chosen; }, get cutting() { return at().cuts.some(Boolean); }, get lost() { return at().cuts.some((c) => c && 'why' in c); },
      bold: (row: number) => at().bolds[row]!, loops: (row: number) => at().edges[row]!, pieces: () => at().saws, worn: (<T>(rows: T): T => rows), seen: (<T>(list: T): T => list),
      legend: () => at().tapes.map(([layer, mat, thick]) => `${layer} = ${mixText([nameText(mat)])}${thick ? ` · ${num(thick / (inchy(d) ? 25.4 : 1), inchy(d) ? 4 : 2, false)} ${inchy(d) ? 'in' : 'mm'}` : ''}`),
      drawing: (row: number) => { const { job, row: r } = at().at[row]!; const k = (job.unit === 'in' ? 25.4 : 1) / (this.unit === 'in' ? 25.4 : 1); const from = job.rows[r]!.draw?.at; return from ? { from: [from[0] * k, from[1] * k] } : {}; },
    } satisfies NestEdges & Record<string, unknown>;
    const pool = (): Pool => state.pool!;
    const owners: Owners = {
      get units() { return at().units; },
      owner: (row, nth) => at().owner(row, nth),
      desk: () => (this.now ? { pieces: at().pieces, done: pool().done } : null),
      lay: (laid: Laid) => this.tick({ ...pool().done, laid }),
    } as Owners;
    this.nest = new NestView({
      show: () => host.show(), track: (f) => host.track(f), owners: () => owners, match: () => this.runs,
      way: () => ({ job: (row) => at().at[row]!.job.id, rush: (row) => !!at().at[row]!.job.rush, each: !!pool().each }),
      tint: (row) => tintOf(at().at[row]!.job.id), ghost: (no) => this.ghost(siteOf(no)), bored: (row) => { const { job, row: r } = at().at[row]!; const x = job.rows[r]!; return x.draw ?? (x.work ? null : {}); }, said: (plan, alone) => this.told(plan, alone),
    }, doc, edges);
    this.labels = new LabelView(doc, (row) => this.nest.grainOf(row), edges, undefined, () => ({ units: at().units, owner: (row, nth) => at().whose(row, nth) }), undefined, undefined, undefined, () => this.nest.matchOf(), () => (this.now ? poolTagger(pool(), at()) : null));
    this.bars = new BarView({ overlay: () => null, show: () => host.show(), track: (f) => host.track(f), owners: () => owners, site: true }, doc);
    const part = (row: number): Job['rows'][number] => { const { job, row: r } = at().at[row]!; return job.rows[r]!; };
    this.draws = new DrawView(doc, { get chosen() { return edges.chosen; }, get cutting() { return edges.cutting; }, seen: edges.seen }, { picks: () => null, notice: () => [] }, undefined, {
      page: ({ row }, paper, sawn) => this.page(row, sawn && Array.isArray(part(row).cut), undefined, paper), whose: (row) => this.whose(row), works: (row) => !!part(row).work, bare: (row) => !part(row).draw,
      bares: () => { const l = [...new Set(at().at.filter((x) => !x.job.rows[x.row]!.draw).map((x) => x.job.site))]; return l.length ? [F(l.join(', '))] : null; },
    });
    const cutting = { cut: edges.cut, loops: edges.loops, seen: edges.seen, cutLoops: edges.loops, get chosen() { return edges.chosen; } };
    const shopFurn: ShopFurn = {
      aparts: [], rest: [], get lost() { return state.lost; }, get units() { return at().units; },
      marked: () => pool().done, owner: (row, nth) => at().owner(row, nth), pieces: () => at().pieces, ready: () => Promise.resolve(true), tagger: () => (this.now ? poolTagger(pool(), at()) : null), takeWork: () => Promise.resolve('bad' as const), workText: () => null, tick: (done) => this.tick(done),
    };
    // 닫으면 탭을 다시 그려 연 단추가 새것이 된다
    this.shop = new ShopView({ show: () => { host.show(); this.land('shop'); }, refresh() {}, light() {}, reveal() {}, stage: () => null, modal: (back) => host.modal(back), toNest: (kind) => this.body?.querySelector<HTMLElement>(kind === 'bar' ? '.nest-input[data-bar]' : '.nest-input[data-nest]')?.focus({ preventScroll: true }), site: true, remake: () => Promise.resolve(this.remake) }, doc, shopFurn, this.nest, { works: (row) => { const { job, row: r } = at().at[row]!; return !!job.rows[r]!.work; }, screen: (row, sawn, room) => this.card(row, sawn, room) }, edges, this.bars);
    const key = 'pool';
    /** 장부에 적는 이름: 모은 현장들의 이름을 잇고, 장부에 처음 적을 때 정한다. 현장을 더할 때마다 바뀌면 산 것을 찾지 못한다. 든 현장의 이름과 같으면 그 파일에서 적은 것과 섞이므로 앞에 말을 붙인다 */
    const title = (): string => { const p = pool(); return p.title ?? `${uiText('여러 현장')}: ${p.jobs.map((x) => x.site).join(' + ')}`.slice(0, 200); };
    this.stock = new StockView({
      id: 'pool-stock', show: () => host.show(), track: (f) => host.track(f), letter: siteLetter,
      site: () => ({ name: title(), mine: [title(), ...pool().jobs.map((x) => x.site)], key }),
      rename: (name, book) => {
        if (pool().jobs.some((x) => x.site === name)) return '모은 현장과 다른 이름을 넣으세요.';
        renameSite(book, title(), name, key);
        pool().title = name;
        return null;
      },
      wrote: () => { const p = pool(); if (p.title) return; p.title = title(); this.store(); },
      gather: (site) => poolNeeds(pool(), this.nest, this.bars, site, this.run, (id) => { const l = pool().done.redo?.filter((x) => siteOf(x.no) === id); return l?.length && this.now ? extrasOf(l, at().pieces, at().list, cutting).edge : null; }), lend: (of) => this.nest.lend(of),
    }, doc);
    this.remake = new RemakeView({ goods: () => Promise.resolve(null), stock: () => Promise.resolve({ book: () => loadStock(safeStorage()).book, site: () => title(), need: boardNeed, bar: barNeed }) }, doc, shopFurn, this.nest, { screen: (row, sawn, room, count) => this.card(row, sawn, room, count) }, cutting, this.bars);
    this.lead = this.leads();
  }

  // ───────────────────────── 모음 ─────────────────────────

  private leads(): LeadView {
    const pool = (): Pool => state.pool!;
    return new LeadView({
      many: true, rows: () => this.now?.list.rows ?? [], title: () => uiText('여러 현장'), track: (f) => this.host.track(f), changed: () => {},
      needs: async () => { if (!this.now || !state.pool?.jobs.length) return null; for (const job of pool().jobs) await this.keepOf(job); return this.now ? leadNeeds({ added: loadLead(safeStorage()).shop.added, pool: pool(), now: this.now, boards: this.nest.boardsOf()?.sheets ?? null, kept: (job) => this.keeps.get(job.key)?.mineNow?.done }) : null; },
      plan: () => pool().lead ?? {}, setPlan: ({ from, queue }) => { const p = pool(); if (from === undefined && !queue) delete p.lead; else p.lead = { ...(from === undefined ? {} : { from }), ...(queue ? { queue: true } : {}) }; this.store(); },
      dates: (i) => { const { due, ready } = pool().jobs[i] ?? {}; return { due, ready }; },
      setDates: (i, { due, ready }) => { const job = pool().jobs[i]!; if (due === undefined) delete job.due; else job.due = due; if (ready === undefined) delete job.ready; else job.ready = ready; this.store(); },
    }, this.d);
  }
  private get unit(): 'mm' | 'in' {
    return inchy(this.d) ? 'in' : 'mm';
  }
  /** 적어 둔 모음을 읽고, 그사이 저마다의 파일에서 표시한 것을 맞춘다 */
  async open(): Promise<void> {
    await (state.ready ??= (async () => {
      const got = await loadPool().then((s) => (s ? readPool(s) : null));
      if (!state.pool && got && got !== 'new' && 'pool' in got) state.pool = got.pool;
    })());
    await this.sync();
    this.rebuild();
  }
  /** 610차: 이 파일을 모았는가(발주 목록이 묻는다) */
  has(key: string): boolean {
    return !!key && !!state.pool?.jobs.some((x) => x.key === key);
  }
  /** 다른 문서를 열거나 접었다 */
  close(): void {
    this.turn++;
    this.busy = '';
    this.nest.stop();
    this.shop.end();
  }
  private fresh(): Pool {
    if (!state.pool) state.pool = emptyPool((document.documentElement.lang || 'ko').startsWith('ko') ? 'ko' : 'en');
    setLetters(state.pool.letters);
    return state.pool;
  }
  /** 목록을 다시 짓는다. keep: 배치를 그대로 둔다(이름만 고쳤다) */
  private rebuild(keep = false): void {
    const pool = state.pool;
    if (!pool) return void (this.now = null);
    setLetters(pool.letters);
    this.now = pool.jobs.length || pool.done.laid ? poolList(pool, this.unit) : null;
    this.lead.set();
    const { now } = this;
    if (!keep) this.rematch();
    if (!now) return [this.nest, this.labels, this.bars, this.draws, this.shop, this.remake].forEach((x) => x.set(null));
    if (keep) return [this.nest, this.bars].forEach((x) => x.regroup());
    this.nest.set(now.list, now.shapes);
    this.nest.preset((row) => { const { job, row: r } = now.at[row]!; return job.rows[r]!.turn; });
    this.labels.set(now.list, now.shapes);
    this.bars.set(now.list);
    this.draws.set(now.list, now.shapes);
    this.shop.set(now.list);
    this.remake.set(now.list, now.shapes);
    [this.nest, this.bars].forEach((x) => x.restore());
  }
  // ───────────────────────── 616차: 무늬를 이을 묶음 ─────────────────────────

  /** 그 현장의 묶음을 고친다: 이 모음과 그 파일의 기억에 적는다 */
  private regroup(job: Job, groups: KeptMatch[]): void {
    job.groups = groups.map((g) => ({ ...g, ids: [...g.ids] }));
    this.before = '';
    this.store();
    const keep = this.keeps.get(job.key);
    if (!keep) return;
    keep.put({ ...(keep.mineNow ?? readKept(job.rec) ?? { marks: [] }), match: job.groups });
    this.host.matched?.();
  }
  private rematch(): void {
    this.matches.clear();
    const { now } = this;
    if (!now) return;
    const { rows } = now.list;
    for (const job of state.pool!.jobs) {
      const boards = boardsFor(now, job);
      if (!boards) continue;
      const mine = (row: number): boolean => now.at[row]!.job === job;
      const furn = { units: [...new Set(boards.all.flatMap((b) => b.unit ?? []))], get kept() { return { marks: [], match: job.groups ?? [] }; }, ready: () => Promise.resolve(true), remember: (part: () => { match?: KeptMatch[] }) => { this.regroup(job, part().match ?? []); return Promise.resolve(); } };
      const view = new MatchView({
        show: () => this.host.show(), goods: () => Promise.resolve(null), changed: () => this.labels.regroup(), layAt: () => null, boards: () => boards, mine,
        seat: (row, nth) => now.at[row]!.own.findIndex(([n, copy]) => n === nth && copy === 0), whole: (l) => this.asks(new Map([[job.id, l]])),
      }, this.d, furn as unknown as ConstructorParameters<typeof MatchView>[2], this.nest);
      // 여러 벌이어도 묶음은 한 벌의 것이다
      view.set({ ...now.list, rows: rows.map((r, row) => (mine(row) ? { ...r, count: job.rows[now.at[row]!.row]!.pieces.length } : r)) });
      this.matches.set(job.id, view);
    }
  }
  /** 앉힐 묶음 모두. swap: 그 현장의 것을 이것으로 바꿔 */
  private asks(swap?: ReadonlyMap<number, readonly MatchAsk[]>): MatchAsk[] {
    const { now } = this;
    if (!now) return [];
    return state.pool!.jobs.flatMap((job) => { const view = this.matches.get(job.id); return view ? spreadMatch(now.at, job, swap?.get(job.id) ?? view.asks()) : now.match.filter((m) => now.at[m.pieces[0]!.row]!.job === job); });
  }
  /** 한 장에 들지 않는 묶음: 나눌 데를 보인다 */
  private unfit(name: string): void {
    const own = state.pool!.jobs.find((job) => name.startsWith(`${siteLetter(job.id)}·`));
    const view = own && this.matches.get(own.id);
    if (!view) return this.fail(mix`무늬 ${F(name)}: 묶음이 한 장에 들지 않습니다. 그 현장의 파일에서 나눈 뒤 다시 더하거나, 원판의 크기를 고치세요.`);
    this.matchSite = own.id;
    this.host.show();
    view.land(name.split('·')[1]!);
  }
  private matchForm(el: HTMLElement, wait: boolean): void {
    const { jobs } = state.pool!;
    const some = jobs.filter((x) => this.matches.has(x.id));
    const old = this.now!.match.filter((m) => !this.matches.has(this.now!.at[m.pieces[0]!.row]!.job.id));
    const lost = jobs.filter((x) => !this.matches.has(x.id) && x.rows.some((r) => !r.bar));
    const now = some.find((x) => x.id === this.matchSite) ?? some.find((x) => x.groups?.length) ?? some[0];
    const own = h('div');
    const pick = h('select', { class: 'nest-input', 'data-pool': 'match-site', disabled: wait, ...SKIP }, ...some.map((x) => { const n = this.matches.get(x.id)!.count; return h('option', { value: String(x.id) }, mixText(joinMixed([[F(siteLetter(x.id))], [F(x.site)], ...(n ? [[`묶음 ${fmtCount(n)}개`]] : [])]))); }));
    if (now) pick.value = String(now.id);
    pick.addEventListener('change', () => { this.matchSite = Number(pick.value); this.host.show(); this.land('match-site'); });
    el.replaceChildren(
      ...(some.length > 1 ? [h('div', { class: 'nest-fields' }, h('label', { class: 'nest-field' }, h('span', {}, '묶음을 고칠 현장'), pick))] : []),
      ...(some.length ? [hint('고친 묶음은 그 파일에도 이어집니다. 여러 벌이면 벌마다 같은 묶음입니다.')] : []),
      own,
      ...(old.length ? [h('ul', { class: 'nest-lots', ...SKIP }, ...old.map(({ name, pieces }) => h('li', {}, ...mixNodes(mix`무늬 ${F(name)}: ${F(pieces.map((p) => noTextOf(this.now!.list.rows, p.row)).join(', '))}`))))] : []),
      ...(lost.length ? [h('p', { class: 'hint', ...SKIP }, ...mixNodes(mix`앞에 모아 여기서 묶을 수 없는 현장입니다. 그 파일을 다시 더하면 묶을 수 있습니다: ${F(lost.map((x) => x.site).join(', '))}`))] : []),
    );
    if (now) this.matches.get(now.id)!.render(own, wait);
  }
  private store(): void {
    const { pool } = state;
    void savePool(pool && (pool.jobs.length || pool.done.laid) ? poolFile(pool) : null).then((ok) => { state.lost = !ok; });
  }
  private async keepOf(job: Job): Promise<Keep | null> {
    if (!job.key) return null;
    let keep = this.keeps.get(job.key);
    if (!keep) {
      this.keeps.set(job.key, (keep = new Keep(Promise.resolve(Uint8Array.from(job.key.match(/../g)!, (x) => parseInt(x, 16)).buffer), { id: -1, name: job.file })));
      await keep.open();
    }
    return keep;
  }
  private async sync(): Promise<void> {
    const { pool } = state;
    if (!pool) return;
    let changed = false;
    for (const job of pool.jobs) {
      const rec = (await this.keepOf(job))?.mineNow;
      if (syncJob(pool, job, rec?.done)) changed = true;
      // 616차: 여기서 고친 묶음은 그 파일의 기억에도 적으므로, 다르면 그 파일에서 그 뒤에 고친 것이다
      if (rec?.match && job.fronts && !sameGroups(rec.match, job.groups ?? [])) { job.groups = rec.match.map((g) => ({ ...g, ids: [...g.ids] })); changed = true; }
    }
    if (changed) this.store();
  }
  /** 표시를 적는다: 모음에, 그리고 저마다의 파일의 기억에 */
  private tick(done: KeptDone): void {
    const pool = state.pool!;
    pool.done = tidy(done);
    this.before = '';
    this.store();
    this.back();
  }
  private back(): void {
    const pool = state.pool!;
    let any = false;
    for (const job of pool.jobs) {
      const keep = this.keeps.get(job.key);
      if (!keep) continue;
      const rec = keep.mineNow ?? readKept(job.rec) ?? { marks: [] };
      const next = backOf(pool, job, rec.done);
      if (!next) continue;
      keep.put({ ...rec, done: next });
      any = true;
    }
    if (any) this.host.marked();
  }
  private snap(): void {
    this.before = poolFile(state.pool!);
  }
  private undo(): void {
    const got = readPool(this.before);
    this.before = '';
    if (got && got !== 'new' && 'pool' in got) state.pool = got.pool;
    // 620차: 합친 표시는 저마다의 파일에도 적혔다: 그것도 되돌리지 않으면 다음에 열 때 다시 이어진다
    if (state.pool) this.back();
    this.done(['되돌렸습니다'], 'more');
  }
  /** 고친 다음: 기억하고 다시 짓고 그린다 */
  private done(said: Mixed, at?: string, keep = false): void {
    this.said = said;
    this.bad = [];
    this.store();
    this.rebuild(keep);
    this.host.show();
    if (at) this.land(at);
  }
  /** 다시 그린 다음 그 칸으로. 열쇠에는 재질의 이름이 들 수 있어 고르개로 찾지 않는다 */
  private land(id: string): void {
    if (pressing()) return;
    const to = [...(this.body?.querySelectorAll<HTMLElement>('[data-pool]') ?? [])].find((x) => x.dataset.pool === id);
    to?.focus({ preventScroll: true });
    // 번역층이 글을 옮긴 뒤에: 옮긴 글이 길면 칸이 밀려난다
    if (to) queueMicrotask(() => to.scrollIntoView?.({ block: 'nearest' }));
  }

  // ───────────────────────── 더하기 ─────────────────────────

  private async add(job: Job, how: 'ask' | 'apart' = 'ask'): Promise<void> {
    const pool = this.fresh();
    await this.keepOf(job);
    const same = job.key ? pool.jobs.find((x) => x.key === job.key) : undefined;
    if (same) {
      replaceJob(pool, same.id, job);
      return this.done(mix`${F(same.site)}: 이미 모은 파일이라 부품을 다시 읽었습니다. 여러 벌 만들려면 벌 수를 고치세요.`, `sets-${same.id}`);
    }
    const old = how === 'ask' ? kinOf(pool, job) : null;
    if (old) {
      this.ask = { old: old.id, next: job };
      [this.said, this.bad] = [[], []];
      this.host.show();
      return this.land('swap');
    }
    const made: Job = { ...job, id: pool.next++ };
    const memory = loadSame(safeStorage());
    const had = pool.jobs.flatMap(lotsOf);
    pool.jobs.push(made);
    // 전에 같은 판이라고 고른 짝은 다시 묻지 않는다. 재질을 칠하지 않은 것은 무엇인지 모르므로 기억하지 않는다
    for (const lot of lotsOf(made)) {
      const mark = lotMark(lot.key);
      const to = lot.mats.length ? had.find((x) => x.mats.length && joinable(x, lot) && memory.some(([a, b]) => { const m = lotMark(x.key); return m !== mark && ((a === mark && b === m) || (b === mark && a === m)); })) : undefined;
      if (to) pool.same.set(lot.id, to.id);
    }
    const n = countsOf(made);
    this.done(joinMixed([[F(made.site)], [`부품 ${fmtCount(n.all)}개를 모았습니다`], ...(n.bars ? [[`각재 ${fmtCount(n.bars)}개를 모았습니다`]] : []), ...(n.cut ? [[`이미 자른 부품 ${fmtCount(n.cut)}개는 뺐습니다`]] : []), ...(n.started ? [[`그 파일에서 자르기 시작한 원판에 든 부품 ${fmtCount(n.started)}개는 뺐습니다`]] : []), ...(made.bars ? [[`각재 ${fmtCount(made.bars)}개를 담지 않은 파일입니다`]] : [])]), `site-${made.id}`);
  }
  /** 614차: 치수를 바꿔 지은 가구들을 한꺼번에. 같은 모형에서 나왔어도 저마다의 현장이다. 이미 모은 것이면 다시 읽는다 */
  async gather(l: readonly Job[]): Promise<void> {
    for (const job of l) {
      const had = this.fresh().jobs.find((x) => x.key && x.key === job.key);
      await this.add(job, 'apart');
      if (had) had.sets = job.sets;
    }
    if (l.length > 1) this.done([`현장 ${fmtCount(l.length)}곳을 모았습니다`]);
  }
  private async addMine(): Promise<void> {
    const turn = ++this.turn;
    const job = await this.host.mine().catch((e: unknown) => (console.error(e), null));
    if (turn !== this.turn) return;
    if (!job) return this.fail(['이 파일의 부품을 모으지 못했습니다.']);
    await this.add(job);
  }
  private fail(why: Mixed): void {
    [this.bad, this.said, this.busy] = [why, [], ''];
    this.host.show();
    this.land('more');
  }
  /** SKP나 이 앱이 저장한 파일(부품 목록 · 모음). old: 고친 파일로 바꿀 현장 */
  private async take(file: File, old = 0): Promise<void> {
    const turn = ++this.turn;
    const alive = (): boolean => turn === this.turn;
    [this.busy, this.said, this.bad] = [baseName(file.name), [], []];
    this.host.show();
    try {
      if (/\.json$/i.test(file.name) || file.type === 'application/json') {
        const got = readPool(await file.text());
        if (!alive()) return;
        this.busy = '';
        if (!got) return this.fail(['부품 목록이나 모음을 저장한 파일이 아닙니다.']);
        if (got === 'new') return this.fail(['이 앱의 새 판에서 저장한 파일입니다. 앱을 새로 고친 뒤 다시 여세요.']);
        if ('job' in got) return await this.put(got.job, old);
        if (old) return this.fail(['부품 목록이나 SKP 파일을 고르세요.']);
        if (!state.pool?.jobs.length && !state.pool?.done.laid) return await this.use(got.pool);
        this.other = got.pool;
        this.host.show();
        // 비우는 단추에 먼저 닿지 않게
        return this.land(shared(state.pool!, got.pool).length ? 'merge' : 'take');
      }
      const got = await this.host.read(file, (f) => { const bar = this.body?.querySelector('progress'); if (bar && alive()) bar.value = f; });
      if (!alive()) return;
      this.busy = '';
      if ('why' in got) return this.fail(got.why);
      await this.put(got, old);
    } catch (e) {
      console.error(e);
      if (alive()) this.fail(['파일을 읽지 못했습니다.']);
    }
  }
  private async put(job: Job, old: number): Promise<void> {
    const pool = state.pool;
    // 다른 현장으로 이미 모은 파일이면 바꾸지 않는다: 두 번 자르게 된다
    if (!old || !pool?.jobs.some((x) => x.id === old) || pool.jobs.some((x) => x.id !== old && !!x.key && x.key === job.key)) return this.add(job);
    await this.keepOf(job);
    this.swap(old, job);
  }
  /** 고친 파일로 바꾼다 */
  private swap(id: number, next: Job): void {
    const pool = state.pool!;
    const { site } = pool.jobs.find((x) => x.id === id)!;
    this.snap();
    const lost = replaceJob(pool, id, next);
    this.done(joinMixed([mix`${F(site)}: 고친 파일로 바꿨습니다`, ...(pool.done.laid ? [['자르기 시작한 원판은 그대로입니다']] : []), ...(lost ? [[`달라지거나 없어져 표시를 푼 부품 ${fmtCount(lost)}개`]] : [])]), `site-${id}`);
    this.back();
  }
  /** 저장한 모음을 연다 */
  private async use(pool: Pool): Promise<void> {
    [state.pool, this.other, this.ask, this.before] = [pool, null, null, ''];
    for (const job of pool.jobs) await this.keepOf(job);
    // 저장한 뒤에 그 파일에서 표시한 것이 있으면 그것까지. 다른 기기면 표시를 이 기기의 기억에도 적는다
    const known = pool.jobs.filter((job) => this.keeps.get(job.key)?.mineNow?.done);
    for (const job of known) syncJob(pool, job, this.keeps.get(job.key)!.mineNow!.done);
    this.back();
    this.done([`저장한 모음을 열었습니다. 현장 ${fmtCount(pool.jobs.length)}곳`], 'mode');
  }

  /** 620차: 다른 기기의 모음에서 표시와 자르기 시작한 원판을 이 모음에 */
  private async merge(theirs: Pool): Promise<void> {
    const pool = state.pool!;
    const turn = ++this.turn;
    for (const job of [...pool.jobs, ...theirs.jobs]) await this.keepOf(job);
    if (turn !== this.turn || state.pool !== pool) return;
    this.other = null;
    this.snap();
    const back = this.before;
    const got = mergePools(pool, theirs, (job) => this.keeps.get(job.key)?.mineNow?.done);
    for (const job of got.added) syncJob(pool, job, this.keeps.get(job.key)?.mineNow?.done);
    this.back();
    this.before = back;
    const sites = (l: readonly Job[]): string => l.map((x) => `${siteLetter(x.id)} ${x.site}`).join(', ');
    this.done(joinMixed([
      [`표시를 합쳤습니다. 이 기기에 새로 더해진 부품 ${fmtCount(got.more)}개. 둘이 다르면 단계마다 늦게 누른 쪽입니다.`],
      ...(got.less.length ? [[`한쪽에서 풀어 풀린 부품 ${fmtCount(got.less.length)}개는 아래에 있습니다.`]] : []),
      ...(got.added.length ? [mix`새로 든 현장: ${F(sites(got.added))}`] : []),
      ...(got.moved.length ? [mix`두 기기에서 글자가 다른 현장입니다. 저쪽에서 뽑은 이름표의 글자와 다릅니다: ${F(sites(got.moved))}`] : []),
      ...(got.apart.length ? [mix`한쪽에서 고친 파일로 바꿔 합치지 못한 현장입니다. 같은 파일로 바꾼 뒤 다시 합치세요: ${F(got.apart.map((x) => x.site).join(', '))}`] : []),
      ...(got.full.length ? [mix`단계를 더할 자리가 없어 옮기지 못한 단계: ${F(got.full.join(', '))}`] : []),
      ...(got.spare ? [[`벌 수가 달라 쓰지 못한 표시 ${fmtCount(got.spare)}개`]] : []),
      ...(got.begun ? [[`저쪽 기기의 파일에서 자르기 시작한 원판에 든 부품 ${fmtCount(got.begun)}개가 있습니다. 여기서 또 자르지 않게 그 파일의 표시도 옮기세요.`]] : []),
      ...(got.other ? [['두 기기에서 자르던 원판의 배치가 다릅니다. 부품이 겹치는 원판은 이 기기의 것을 씁니다.']] : []),
      // 621차: 문장마다 줄을 바꿔 잇는다(번역층이 줄마다 옮긴다)
    ], '\n'), 'more');
    this.shop.released(got.less);
  }

  // ───────────────────────── 말 ─────────────────────────

  private ghost(id: number): Unit | null {
    const site = state.pool!.gone.find(([x]) => x === id)?.[1];
    let u = this.ghosts.get(id);
    if (site !== undefined && !u) this.ghosts.set(id, (u = { no: id, name: joinMixed([[F(site)], ['뺀 현장']]), own: [], site: true }));
    return this.now!.units.find((x) => x.no === id) ?? u ?? null;
  }
  private readonly ghosts = new Map<number, Unit>();
  /** 배치에 덧붙일 말: 줄어든 장수와 글자마다의 현장 */
  private told(plan: NestPlan, alone: number | null): HTMLElement[] {
    const { jobs, gone } = state.pool!;
    const fresh = plan.groups.reduce((n, g) => n + g.sheets.filter((s) => !s.laid && !s.scrap).length, 0);
    const extra = plan.groups.some((g) => g.sheets.some((s) => s.laid || s.scrap));
    const ids = new Set(plan.groups.flatMap((g) => g.sheets.flatMap((s) => [...s.pieces.map((p) => this.now!.at[p.row]!.job.id), ...(s.laid?.used ?? []).map((p) => siteOf(p.no))])));
    const names = [...jobs.map((x): [number, string, boolean] => [x.id, x.site, !!x.rush]), ...gone.filter(([id]) => !jobs.some((x) => x.id === id)).map(([id, site]): [number, string, boolean] => [id, site, false])].filter(([id]) => ids.has(id));
    return [
      ...(alone === null || jobs.length < 2 ? [] : [h('p', { class: 'hint pool-less' }, extra ? `새로 앉힌 부품만 현장마다 따로 앉히면 새 원판 ${fmtCount(alone)}장, 함께 앉히면 ${fmtCount(fresh)}장입니다.` : alone > fresh ? `현장마다 따로 앉히면 원판 ${fmtCount(alone)}장입니다. 함께 앉혀 ${fmtCount(alone - fresh)}장 줄었습니다.` : `현장마다 따로 앉혀도 원판 ${fmtCount(alone)}장입니다.`)]),
      h('ul', { class: 'pool-key', ...SKIP }, ...names.map(([id, site, rush]) => h('li', {}, this.badge(id), ' ', ...mixNodes(joinMixed([[F(site)], ...(rush ? [['급함']] : [])]))))),
    ];
  }
  private badge(id: number): HTMLElement {
    return h('b', { class: 'pool-badge', style: `background:${tintOf(id)}` }, siteLetter(id));
  }
  private size(mm: readonly number[]): string {
    const { per, name } = plainUnit(this.d.units);
    return `${mm.map((v) => fmtNum(v / per, 1 + Math.ceil(Math.log10(per)))).join(' × ')} ${name}`;
  }
  private board({ thick, mats }: { thick: number; mats: readonly string[] }): Mixed {
    return joinMixed([[`두께 ${this.size([thick])}`], mats.length ? mix`재질 ${joinMixed(mats.map((x) => [nameText(x)]), ', ')}` : ['재질 없음']]);
  }
  /** 작업장 화면에 보일 부품 하나: 어느 현장의 어느 가구인가와 가공 도면(610차 — 그 파일을 열어 「가공 도면 인쇄」로 보는 것과 같은 함수다). 앞에 모은 것이면 자르는 윤곽과 크기만 */
  private card(row: number, sawn: boolean, room: readonly [w: number, h: number], count?: number): HTMLElement {
    const now = this.now!;
    const { job, row: r } = now.at[row]!;
    const part = job.rows[r]!;
    const per = this.unit === 'in' ? 25.4 : 1;
    const cut = sawn && Array.isArray(part.cut);
    const whose = this.whose(row);
    if (part.draw) {
      try {
        const page = this.page(row, cut, room, undefined, count);
        return h('div', {}, h('p', { class: 'draw-size' }, ...mixNodes(whose)), page);
      } catch (e) {
        // 남의 파일에서 온 어긋난 자리: 윤곽은 보인다
        console.error(e);
      }
    }
    const [l, w] = (cut ? (part.cut as number[]) : part.size).map((v) => v / per) as [number, number];
    const m = 0.02 * l;
    const path = (loops: Parameters<typeof outlinePath>[0], bold = false): string => `<path fill="none" stroke="#000" stroke-width="${bold ? 3 : 1}" vector-effect="non-scaling-stroke" d="${outlinePath(loops)}"/>`;
    // 좌표뿐이다(파일 글 없음)
    const html = `<svg viewBox="${[-m, -w - m, l + 2 * m, w + 2 * m].map((v) => +v.toFixed(3)).join(' ')}" width="100%" style="max-height:60vh">${path(cut ? now.saws[row]! : now.shapes[row]!)}${path(cut ? now.bolds[row]! : now.edges[row]!, true)}</svg>`;
    return h('div', {}, h('p', { class: 'draw-size' }, ...mixNodes(joinMixed([whose, [cut ? `재단 ${this.size([...(part.cut as number[]), part.size[2]])}` : this.size(part.size)]]))), h('div', { class: 'draw-fig', html }), part.work ? h('p', { class: 'draw-how' }, uiText('구멍과 홈의 자리를 담지 않은 모음입니다. 그 현장의 파일을 다시 더하면 여기에 나옵니다.')) : null);
  }
  /** 그 줄의 현장과, 드는 가구들 */
  private whose(row: number): Mixed {
    const { job, row: r, own } = this.now!.at[row]!;
    const units = [...new Set(own.map(([nth]) => job.rows[r]!.pieces[nth]!.unit))].filter(Boolean).sort((a, b) => a - b);
    return joinMixed([[F(job.site)], ...(units.length ? [mix`가구 ${F(units.join(', '))}`] : [])]);
  }
  /** 그 파일의 고리와 자리를 그대로 쓴다. 번호와 엣지의 도면층은 모음의 것이다. room이 없으면 종이의 쪽이다 */
  private page(row: number, sawn: boolean, room?: readonly [w: number, h: number], paper = this.paper, /** 다시 만들 한 장이면 1 */ count?: number): HTMLElement {
    const now = this.now!;
    const { job, row: r, own } = now.at[row]!;
    const part = job.rows[r]!;
    const { twin, sides, sawn: mills, at = [0, 0], loops = [], rips, ...works } = part.draw!;
    const { cut } = part;
    const layers = new Map(now.tapes.map(([layer, mat]) => [mat, layer]));
    const mats = new Map(job.tapes.map(([layer, mat]) => [layer, mat]));
    const edge = (l: readonly PlateLoop[] = []): PlateLoop[] => l.map((x) => ({ ...x, layer: layers.get(mats.get(x.layer) ?? '') ?? x.layer }));
    const line: PlateRow = { ...now.list.rows[row]!, ...works, size: part.size, mats: part.mats, count: own.length, ...(twin === undefined ? {} : { twin: 0, twinNo: jobNo(job.id, twin) }) };
    const edges: DrawEdges = {
      chosen: now.chosen, cutting: Array.isArray(cut) || typeof cut === 'string', layers: () => now.tapes.map(([layer, mat]) => [mat, layer]),
      cut: () => (cut === undefined ? null : typeof cut === 'string' ? { why: cut } : { size: cut, ...(sides ? { sides } : {}), ...(mills ? { mills } : {}) }),
      drawing: (_, on) => (on ? { loops, edges: edge(part.bold ?? part.edge), from: at } : { loops: part.shape, edges: edge(part.edge), from: [0, 0] }),
    };
    return drawingPage({ list: { rows: [line], other: [], rough: 0, guessed: 0, size: [0, 0], unit: job.unit }, shapes: [part.shape], edges, row: 0, count: count ?? own.length, units: this.d.units, paper, sawn, ...(room ? { room } : {}), ...(rips ? { rips } : {}), sets: rowSaid(kitsIn(job, r), 0, sayFor(this.d.units)) });
  }

  // ───────────────────────── 탭 ─────────────────────────

  render(host: HTMLElement): void {
    const pool = state.pool;
    this.body = h('div', { class: 'nest pool' });
    host.append(groupSection('여러 현장 함께 재단', this.body));
    const { body, busy } = this;
    const btn = (id: string, name: string, run: () => void, off = false, label?: string): HTMLButtonElement => {
      const b = h('button', { class: 'mini-btn', type: 'button', 'data-pool': id, disabled: off || !!busy, ...(label ? { 'aria-label': label, 'data-i18n-keep': 'aria-label' } : {}) }, name);
      b.addEventListener('click', run);
      return b;
    };
    const some = !!pool && (pool.jobs.length > 0 || !!pool.done.laid);
    const more = btn('more', '다른 파일 더하기…', () => pickSkp(more, (f) => void this.take(f), '.skp,.json,application/json'));
    body.append(
      hint('재질과 두께가 같은 부품을 여러 파일에서 모아 한 번에 앉힙니다. 부품 번호 앞에 현장의 글자를 붙입니다(예: 가-12). 파일은 이 브라우저 밖으로 나가지 않습니다.'),
      h('div', { class: 'file-acts' }, btn('mine', '이 파일 넣기', () => void this.addMine()), more, btn('save', '모음 저장', () => this.saveFile(), !some), btn('clear', '모두 비우기', () => this.clear(), !some), ...(this.before ? [btn('undo', '되돌리기', () => this.undo())] : [])),
      h('p', { class: 'nest-error', role: 'alert', hidden: !this.bad.length, ...SKIP }, ...mixNodes(this.bad)),
      h('p', { class: 'cmp-status pool-said', role: 'status', ...SKIP }, ...mixNodes(busy ? mix`읽는 중: ${F(busy)}` : this.said)),
      busy ? h('progress', { max: 1, 'aria-label': '파일을 읽는 중…', style: 'width:100%' }) : '',
      ...this.asking(btn),
      ...(some ? [...this.shop.lessRows(), ...this.shop.redoRows()] : []),
    );
    if (!some) return;
    if (state.lost) body.append(hint('이 브라우저에 두지 못했습니다. 창을 닫기 전에 「모음 저장」으로 남기세요.'));
    body.append(...pool.jobs.map((job) => this.site(job, btn)), ...this.matching(pool));
    const way = h('select', { class: 'nest-input', 'data-pool': 'mode' }, h('option', { value: '' }, '섞어서 원판을 적게'), h('option', { value: '1' }, '현장마다 되도록 이어서'));
    way.value = pool.each ? '1' : '';
    way.addEventListener('change', () => { if (way.value) pool.each = true; else delete pool.each; this.done(['앉히는 법을 바꿨습니다. 「배치하기」를 누르세요.'], 'mode'); });
    body.append(h('div', { class: 'nest-fields' }, h('label', { class: 'nest-field' }, h('span', {}, '앉히는 법'), way)), hint('「급함」인 현장의 부품은 앞 번호의 원판에 모읍니다. 이미 자르기 시작한 원판은 현장을 빼거나 고친 파일로 바꿔도 그대로입니다.'));
    if (!this.now) return;
    // 접어 둔 채면 다 자른 원판을 장부에서 뺄지만 묻는다
    if (!this.folds.stock && pool.jobs.length && anyStock(safeStorage())) this.stock.renderAsk(body);
    const has = (bar: boolean): boolean => this.now!.list.rows.some((r) => !!r.bar === bar) || !!(bar ? pool.done.laid?.bars : pool.done.laid?.sheets)?.length;
    if (has(false)) this.nest.render(body);
    if (has(true)) this.bars.render(body);
    const plan = this.nest.now();
    const left = [...leftIn(pool, this.now).values()].reduce((n, [x]) => n + x, 0);
    const paper = h('select', { class: 'nest-input', 'data-pool': 'paper' }, ...Object.entries(PAPERS).map(([value, [, , name]]) => h('option', { value }, name)));
    paper.value = this.paper;
    paper.addEventListener('change', () => savePaper(this.d.units, (this.paper = paper.value)));
    body.append(
      h('div', { class: 'file-acts' }, btn('shop', '작업장 화면 열기', () => void this.shop.open()), btn('print', '배치도와 부품표 인쇄', () => void this.print(), !plan && !this.bars.now())),
      h('div', { class: 'nest-fields' }, h('label', { class: 'nest-field' }, h('span', {}, '종이'), paper)),
      hint(`자를 것 ${fmtCount(left)}개 남음`),
      hint('작업장 화면에서 표시하면 저마다의 파일에도 이어집니다. 여러 벌이면 모든 벌을 자른 부품만 그 파일에서 자른 것이 됩니다.'),
      ...this.costs(),
      ...(pool.jobs.length ? [this.fold('survey', '가구마다 확인', (el) => el.append(...this.surveys())), this.fold('stock', '가진 재료와 발주', (el) => this.stock.render(el, true)), this.fold('lead', '공정 시간과 납기', (el) => this.lead.render(el, true))] : []),
      this.fold('draws', '가공 도면 인쇄', (el) => this.draws.render(el)),
      this.fold('labels', '이름표 인쇄', (el) => this.labels.render(el)),
    );
  }
  /** 627차: 현장마다 담아 온 「가구마다 확인」의 답 */
  private surveys(): HTMLElement[] {
    const { jobs } = state.pool!;
    const [had, none] = [jobs.filter((x) => x.survey), jobs.filter((x) => !x.survey)];
    const rows = had.flatMap((job) => { const names = new Map(job.units); return job.survey!.map(([no, cells]) => ({ cells, name: joinMixed([[F(job.site)], no < 0 ? [REST] : no ? [`가구 ${no}`] : ['모형 전체'], ...(names.get(no) ? [[F(names.get(no)!)]] : [])]) })); });
    const cell = ([look, blind, any]: Brief[1][number]): HTMLElement => {
      const s = look ? 'look' : blind ? 'blind' : any ? 'ok' : 'none';
      const say = mixText(sayOf(look, blind, s));
      return h('td', { class: `survey-${s}`, ...SKIP }, h('span', { role: 'img', title: say, 'aria-label': say, 'data-i18n-keep': 'title aria-label' }, signOf(look, blind, s)));
    };
    const tbody = h('tbody');
    const add = (i: number): HTMLElement => { const r = rows[i]!; const th = h('th', { scope: 'row', tabindex: '-1', ...SKIP }, ...mixNodes(r.name)); tbody.append(h('tr', {}, th, ...r.cells.map(cell))); return th; };
    const to = Math.min(LINES, rows.length);
    for (let i = 0; i < to; i++) add(i);
    const more = moreBtn(rows.length, to, LINES, (from, end) => { const first = add(from); for (let i = from + 1; i < end; i++) add(i); return first; });
    return [
      hint('현장을 모은 때의 답입니다. 그 뒤에 값이나 모형을 고쳤으면 그 파일에서 「가구마다 확인」을 편 채 다시 넣으세요. 낱낱의 말은 그 파일에서 봅니다.'),
      ...(rows.length ? [h('div', { class: 'survey' }, h('div', { class: 'sets-table paint-table survey-table', role: 'group', tabindex: '0', 'aria-label': '가구마다의 답' }, h('table', {}, h('thead', {}, h('tr', {}, h('th', { scope: 'col' }, '가구'), ...ALL.map((k) => h('th', { scope: 'col', title: KINDS[k] }, SHORT[k])))), tbody)), ...(more ? [more] : [])), hint(LEGEND)] : []),
      ...(none.length ? [h('p', { class: 'hint', ...SKIP }, ...mixNodes(mix`가구마다의 답을 담지 않은 현장입니다. 그 파일을 열어 「가구마다 확인」을 편 뒤 다시 넣으면 나옵니다: ${F(mixText(joinMixed(none.map((x) => [F(x.site)]), ', ')))}`))] : []),
    ];
  }
  private fold(id: string, title: string, fill: (el: HTMLElement) => void): HTMLElement {
    const own = h('div');
    const el = h('details', { class: 'nest-turns', open: !!this.folds[id] }, h('summary', { 'data-pool': `fold-${id}` }, title), own);
    if (el.open) fill(own);
    el.addEventListener('toggle', () => {
      if (el.open && !own.childNodes.length) fill(own);
      this.folds[id] = el.open;
    });
    return el;
  }
  /** 바꿀지 묻는 상자 */
  private asking(btn: (id: string, name: string, run: () => void) => HTMLButtonElement): HTMLElement[] {
    const { ask, other } = this;
    const both = other ? shared(state.pool!, other).length : 0;
    if (other) return [h('div', { class: 'pool-ask', role: 'group', 'aria-label': '저장한 모음 열기' }, ...(both ? [h('p', SKIP, uiText(`지금 모음과 같은 현장 ${fmtCount(both)}곳이 들었습니다. 합치면 두 기기의 표시를 단계마다 늦게 누른 쪽으로 잇고, 저쪽에만 있는 현장을 더합니다.`))] : []), h('p', {}, both ? '비우고 열면 지금 모아 둔 것은 없어집니다. 남기려면 먼저 「모음 저장」을 누르세요.' : '지금 모아 둔 것을 비우고 저장한 모음을 엽니다. 지금 것을 남기려면 먼저 「모음 저장」을 누르세요.'), h('div', { class: 'file-acts' }, ...(both ? [btn('merge', '표시 합치기', () => void this.merge(other))] : []), btn('take', '비우고 열기', () => void this.use(other)), btn('leave', '취소', () => { this.other = null; this.done(['저장한 모음을 열지 않았습니다.'], 'more'); })))];
    if (!ask) return [];
    const old = state.pool!.jobs.find((x) => x.id === ask.old);
    if (!old) return [];
    const go = (how: 'swap' | 'apart'): void => {
      this.ask = null;
      if (how === 'apart') return void this.add(ask.next, 'apart');
      this.swap(old.id, ask.next);
    };
    return [h('div', { class: 'pool-ask', role: 'group', 'aria-label': '고친 파일인지 고르기' }, h('p', SKIP, ...mixNodes(mix`${F(ask.next.file)}: 이미 모은 현장 「${F(old.site)}」의 고친 파일로 보입니다. 바꾸면 이미 자른 원판은 그대로 두고 달라진 부품만 새로 앉힙니다.`)), h('div', { class: 'file-acts' }, btn('swap', '그 현장을 이 파일로 바꾸기', () => go('swap')), btn('apart', '다른 현장으로 더하기', () => go('apart')), btn('leave', '취소', () => { this.ask = null; this.done(['더하지 않았습니다.'], 'more'); })))];
  }
  /** 현장 하나 */
  private site(job: Job, btn: (id: string, name: string, run: () => void, off?: boolean, label?: string) => HTMLButtonElement): HTMLElement {
    const pool = state.pool!;
    const n = countsOf(job);
    const name = h('input', { type: 'text', class: 'nest-input', 'data-pool': `site-${job.id}`, maxlength: '80', autocomplete: 'off', spellcheck: 'false' });
    name.value = job.site;
    name.addEventListener('change', () => { job.site = name.value.trim() || job.file; this.done([], undefined, true); });
    const sets = h('input', { type: 'text', inputmode: 'numeric', class: 'nest-input', 'data-pool': `sets-${job.id}`, maxlength: '3', autocomplete: 'off' });
    sets.value = String(job.sets);
    sets.addEventListener('change', () => {
      const v = sets.value.normalize('NFKC').trim();
      if (!/^\d+$/.test(v) || !Number(v)) {
        this.bad = ['벌 수는 1 이상의 정수로 넣으세요.'];
        this.host.show();
        return this.land(`sets-${job.id}`);
      }
      this.snap();
      setSets(pool, job, Number(v));
      this.done(mix`${F(job.site)}: ${fmtCount(job.sets)}벌`, `sets-${job.id}`);
    });
    const rush = h('input', { type: 'checkbox', 'data-pool': `rush-${job.id}` });
    rush.checked = !!job.rush;
    rush.addEventListener('change', () => { if (rush.checked) job.rush = true; else delete job.rush; this.done(['「배치하기」를 누르면 급한 현장부터 앉힙니다.'], `rush-${job.id}`); });
    const say = (what: string): string => mixText(joinMixed([[F(job.site)], [what]]));
    // GUID가 없는 파일은 고친 판인지 앱이 알 수 없다: 사람이 고른다
    const swap = btn(`swap-${job.id}`, '고친 파일로 바꾸기…', () => pickSkp(swap, (f) => void this.take(f, job.id), '.skp,.json,application/json'), false, say('고친 파일로 바꾸기…'));
    return h('fieldset', { class: 'nest-lot pool-site' },
      h('legend', SKIP, this.badge(job.id), ' ', ...mixNodes([F(job.file)])),
      h('div', { class: 'nest-fields' }, h('label', { class: 'nest-field' }, h('span', {}, '현장의 이름'), name), h('label', { class: 'nest-field' }, h('span', {}, '벌 수'), sets)),
      h('label', { class: 'prow opt' }, rush, h('span', { class: 'name' }, '급함(먼저 자를 현장)')),
      h('p', { class: 'hint', ...SKIP }, ...mixNodes(joinMixed([[`앉힐 부품 ${fmtCount(n.all)}개`], ...(n.bars ? [[`원재에서 자를 각재 ${fmtCount(n.bars)}개`]] : []), ...(n.cut ? [[`그 파일에서 이미 자른 것 ${fmtCount(n.cut)}개 뺌`]] : []), ...(n.started ? [[`그 파일에서 자르기 시작한 원판에 든 것 ${fmtCount(n.started)}개 뺌`]] : []), ...(job.bars ? [[`각재 ${fmtCount(job.bars)}개를 담지 않은 파일: 다시 더하면 들어감`]] : []), ...(coatOf(job) ? [mix`칠할 넓이 ${F(areaText(coatOf(job), this.unit === 'in'))}`] : []), ...(job.key ? [] : [['표시를 그 파일로 이을 수 없음']])]))),
      h('div', { class: 'file-acts' }, btn(`file-${job.id}`, '부품 목록 저장', () => { const file = nameOf(job.file, '-parts.json'); downloadBlob(new Blob([jobFile(job)], { type: 'application/json' }), file); this.done([F(file)], `file-${job.id}`, true); }, false, say('부품 목록 저장')), swap, btn(`drop-${job.id}`, '빼기', () => { this.snap(); removeJob(pool, job.id); this.done(joinMixed([mix`${F(job.site)}: 뺐습니다`, ...(pool.done.laid ? [['이미 자른 원판은 그대로입니다']] : [])]), 'more'); }, false, say('빼기'))),
    );
  }
  /** 같은 판인지 고르기 */
  private matching(pool: Pool): HTMLElement[] {
    // 고르지 않은 것을 위에: 이름이 같아 저절로 함께 앉히는 것까지 함께 보인다
    const wait = (x: ReturnType<typeof asksOf>[number]): boolean => !x.chosen && x.to === x.lot;
    const asks = asksOf(pool).sort((a, b) => +wait(b) - +wait(a));
    if (!asks.length) return [];
    const open = asks.filter(wait).length;
    return [h('details', { class: 'nest-turns pool-same', open: this.folds.same ?? open > 0 }, h('summary', { 'data-pool': 'fold-same' }, open ? `같은 판인지 고르기 · ${fmtCount(open)}가지 확인 필요` : '같은 판인지 고르기'),
      hint('이름과 두께가 같은 판은 함께 앉힙니다. 이름이 다르거나 두께가 조금 다르거나 재질을 칠하지 않은 것은 따로 앉히니, 같은 판이면 고르세요. 이름이 있는 판끼리 고른 것은 다음에도 씁니다.'),
      h('div', { class: 'nest-fields' }, ...asks.map(({ lot, to, picks }) => {
        const pick = h('select', { class: 'nest-input', 'data-pool': `same-${lot.id}`, ...SKIP }, h('option', { value: '' }, uiText('따로 앉히기')), ...picks.map((x) => h('option', { value: x.id }, mixText(joinMixed([[F(siteLetter(x.job.id))], this.board(x)])))));
        pick.value = to === lot ? '' : to.id;
        pick.addEventListener('change', () => {
          const next = picks.find((x) => x.id === pick.value);
          pool.same.set(lot.id, next?.id ?? '');
          const told = next ?? to;
          if (lot.mats.length && told.mats.length && told !== lot && lot.key !== told.key) saveSame(safeStorage(), lotMark(lot.key), lotMark(told.key), !!next);
          this.done([next ? '함께 앉힙니다. 「배치하기」를 누르세요.' : '따로 앉힙니다. 「배치하기」를 누르세요.'], `same-${lot.id}`);
        });
        return h('label', { class: 'nest-field' }, h('span', SKIP, this.badge(lot.job.id), ' ', ...mixNodes(joinMixed([this.board(lot), [`${fmtCount(lot.count)}개`]]))), pick);
      }))) as HTMLDetailsElement].map((el) => { el.addEventListener('toggle', () => { this.folds.same = el.open; }); return el; });
  }
  private clear(): void {
    this.snap();
    state.pool = null;
    [this.ask, this.other] = [null, null];
    this.nest.stop();
    this.done(['모두 비웠습니다. 저마다의 파일에 이어진 표시는 그대로입니다.'], 'more');
  }
  private saveFile(): void {
    const name = `${uiText('여러 현장')}-pool.json`;
    downloadBlob(new Blob([poolFile(state.pool!)], { type: 'application/json' }), name);
    this.done([F(name)], 'save', true);
  }

  // ───────────────────────── 재료비 ─────────────────────────

  private get lang(): string {
    return document.documentElement.lang || 'ko';
  }
  private get run(): Run {
    return this.unit === 'in' ? 'ft' : 'm';
  }
  /** 현장마다 든 것: 새로 살 원판(앉힌 부품의 넓이로 나눈다)과, 610차: 엣지 · 철물 · 가공 */
  private lines(): CostLine[] {
    const now = this.now!;
    const { run } = this;
    const runs = (mm: number): number => Math.round(mm / (run === 'ft' ? 3.048 : 10));
    const got = this.nest.usage();
    const lines = (got?.groups ?? []).filter((g) => g.fresh).map((g): CostLine => ({ key: boardKey(g.mats, g.thick, g.board.length, g.board.width), group: 'board', say: g.say, n: g.fresh, per: 'sheet', by: g.by }));
    // 611차: 새로 살 원재. 자른 각재의 길이로 나눈다
    for (const { say, size, mats, buys, by } of this.bars.usage()?.lots ?? []) for (const [long, n] of buys) lines.push({ key: barKey(mats, size, long), group: 'bar', say: say(long), n, per: 'each', by });
    const seats = new Map(now.units.map((u) => [u.no, u]));
    /** 열쇠마다 현장의 몫을 모은다. 길이의 몫은 0.001 mm의 정수다 */
    const all = new Map<string, { line: Omit<CostLine, 'n' | 'by'>; sum: number; by: Map<Unit | null, number> }>();
    const put = (line: Omit<CostLine, 'n' | 'by'>, u: Unit, v: number): void => {
      let x = all.get(line.key);
      if (!x) all.set(line.key, (x = { line, sum: 0, by: new Map() }));
      x.sum += v;
      x.by.set(u, (x.by.get(u) ?? 0) + (perOf(line.per) === 1 ? v : Math.round(1000 * v)));
    };
    for (const { job, row, own } of now.at) {
      const { rims = [], pieces } = job.rows[row]!;
      // 낱개마다 다른 것은 고르게 나눈 길이다
      for (const { mat, all: long } of rims) if (long && own.length) put({ key: edgeKey(mat, run), group: 'edge', say: [nameText(mat)], per: run }, seats.get(job.id)!, (long * own.length) / pieces.length);
    }
    for (const { id, sets, goods = [] } of state.pool!.jobs) for (const g of goods) put({ key: goodsKey(g.mark), group: 'goods', say: joinMixed([[nameText(g.name)], [F(this.size(g.size))], ...(g.mats.length ? [mix`재질 ${joinMixed(g.mats.map((x) => [nameText(x)]), ', ')}`] : [])]), per: 'each' }, seats.get(id)!, g.n * sets);
    for (const kind of WORK_KINDS) for (const { job, row, own } of now.at) for (const [k, n] of job.rows[row]!.sums ?? []) if (k === kind && own.length) put({ key: workKey(kind, longWork(kind) ? run : undefined), group: 'work', say: [WORKS[kind][0]], per: longWork(kind) ? run : 'each', some: true }, seats.get(job.id)!, n * own.length);
    for (const g of got?.groups ?? []) { const whole = [...g.by.values()].reduce((s, v) => s + v, 0); for (const [u, v] of g.by) if (u && whole) put({ key: workKey('saw', run), group: 'work', say: [SAW], per: run, some: true }, u, (g.cut * v) / whole); }
    return [...lines, ...this.paints().lines, ...[...all.values()].flatMap(({ line, sum, by }): CostLine[] => { const n = perOf(line.per) === 1 ? Math.round(sum) : runs(sum); return n ? [{ ...line, n, by }] : []; }).sort((a, b) => GROUP_KEYS.indexOf(a.group) - GROUP_KEYS.indexOf(b.group))];
  }
  /** 623차: 살 도료. 현장의 몫은 칠할 넓이의 비다. 이미 자른 부품도 칠할 것으로 센다 */
  private paints(): ReturnType<typeof paintLines> {
    const seats = new Map(this.now!.units.map((u) => [u.no, u]));
    const by = new Map(state.pool!.jobs.flatMap((job) => { const v = coatOf(job); return v ? [[seats.get(job.id)!, v] as const] : []; }));
    return by.size ? paintLines(loadPaints(safeStorage()).paints, by, calledPaint, (litres) => volText(litres, this.unit === 'in')) : { lines: [], missing: [] };
  }
  private sums(): { sum: Costed; lines: CostLine[] } | null {
    if (!this.nest.now() && !this.bars.now()) return null;
    const lines = this.lines();
    const seats = [...new Set(lines.flatMap((x) => [...x.by.keys()]))].flatMap((u) => (u ? [u] : [])).sort((a, b) => a.no - b.no);
    const { currency, prices } = loadBook(safeStorage());
    return { lines, sum: costed(lines, (key) => prices.get(key) ?? null, [], seats, currency) };
  }
  /** 셈에 들지 않은 것: 앉히지 않은 원판과 원재, 앞에 모아 각재와 철물을 모르는 현장 */
  private lacks(): Mixed[] {
    const { jobs } = state.pool!;
    const names = (l: readonly Job[]): Mixed => joinMixed(l.map((x) => [F(x.site)]), ', ');
    const old = jobs.filter((x) => !x.goods);
    const has = (bar: boolean): boolean => this.now!.list.rows.some((r) => !!r.bar === bar);
    const [nest, bars] = [this.nest.usage(), this.bars.usage()];
    return [
      ...(!nest && has(false) ? [[NEST]] : []), ...(!bars && has(true) ? [[BARS]] : []),
      ...(bars?.over ? [[`원재보다 긴 각재 ${fmtCount(bars.over)}개의 재료`]] : []),
      ...barless(jobs), ...this.paints().missing,
      ...(old.length ? [mix`철물을 담지 않은 현장입니다. 그 파일을 다시 더하면 셉니다: ${F(mixText(names(old)))}`] : []),
    ];
  }
  private quantity({ n, per }: Pick<CostLine, 'n' | 'per'>): Mixed {
    return perOf(per) === 100 ? [F(quantityText(n, 100, this.lang)), ` ${per}`] : [per === 'sheet' ? `새 원판 ${fmtCount(n)}장` : per === 'can' ? `${fmtCount(n)}통` : `${fmtCount(n)}개`];
  }
  private costs(): HTMLElement[] {
    const got = this.sums();
    if (!got?.lines.length) return [];
    const out = h('div', { class: 'cost-units' });
    const { lang } = this;
    const { currency } = loadBook(safeStorage());
    const error = h('p', { class: 'nest-error', id: 'pool-price-error', role: 'alert', hidden: true });
    const tell = (): void => {
      const { sum } = this.sums()!;
      const money = (v: bigint): string => moneyText(v, currency, lang);
      const parts = (g: ReadonlyMap<Group, bigint>): Mixed[] => (g.size > 1 ? GROUP_KEYS.flatMap((k): Mixed[] => (g.get(k) ? [[F(mixText([GROUPS[k]])), ' ', F(money(g.get(k)!))]] : [])) : []);
      out.replaceChildren(h('ul', { class: 'nest-lots', ...SKIP }, ...sum.units.map(({ unit, total, groups }) => h('li', {}, ...mixNodes(joinMixed([[F(unit ? mixText(joinMixed([[F(siteLetter(unit.no))], unit.name])) : '')], [F(money(total))]])), ...parts(groups).map((x) => h('small', {}, ' ', ...mixNodes(x))))), h('li', {}, ...mixNodes(mix`모두 ${F(money(sum.total))}`)), ...(sum.blank ? [h('li', {}, ...mixNodes([`다 된 합이 아닙니다. 값이 없는 줄 ${fmtCount(sum.blank)}개는 들지 않았습니다.`]))] : [])));
    };
    const el = this.fold('cost', '현장마다의 재료비', (own) => {
      const line = ({ key, say, n, per }: CostLine, i: number): HTMLElement => {
        const x = h('input', { type: 'text', inputmode: 'decimal', class: 'nest-input', 'data-pool': `price-${i}`, autocomplete: 'off', 'aria-describedby': `pool-price-${i}` });
        const had = loadBook(safeStorage()).prices.get(key);
        x.value = this.typed.get(key) ?? (had === undefined ? '' : priceTyped(had, lang));
        x.addEventListener('change', () => {
          const v = x.value.trim() ? readPrice(x.value, usesDecimalComma(lang)) : '';
          error.hidden = v !== null;
          error.replaceChildren(v === null ? markHint(x.value, usesDecimalComma(lang)) || '값을 읽지 못했습니다. 0이거나 0보다 큰 수를 넣으세요.' : '');
          if (v === null) { this.typed.set(key, x.value); x.setAttribute('aria-invalid', 'true'); return; }
          this.typed.delete(key);
          x.removeAttribute('aria-invalid');
          editBook(safeStorage(), (b) => { b.prices.delete(key); if (v) b.prices.set(key, v); });
          tell();
        });
        return h('li', { class: 'cost-line' }, h('span', { class: 'cost-name', id: `pool-price-${i}`, ...SKIP }, ...mixNodes(joinMixed([say, this.quantity({ n, per })]))), h('label', { class: 'nest-field' }, h('span', {}, PERS[per][1]), x));
      };
      const each = got.lines.map((x, i) => [x.group, line(x, i)] as const);
      own.append(
        hint('원판 값을 앉힌 부품의 넓이에 비례해 나눕니다. 톱밥과 버리는 자리, 남는 토막의 값도 같은 비로 나눠 들어 있습니다. 나눈 값을 더하면 모두의 값과 같습니다.'),
        ...(this.bars.usage() ? [hint('원재 값은 자른 각재의 길이에 비례해 나눕니다.')] : []),
        hint('엣지와 가공은 모은 부품에 든 만큼이고, 철물은 그 파일의 것 모두에 벌 수를 곱한 것입니다. 가공은 값을 넣은 것만 더합니다.'),
        ...(this.paints().lines.length ? [hint('도료 값은 저마다의 파일에서 고른 칠할 넓이에 비례해 나눕니다. 이미 자른 부품도 칠할 것으로 셉니다.')] : []),
        ...this.lacks().map((m) => h('p', { class: 'hint', ...SKIP }, ...mixNodes(m))),
        ...GROUP_KEYS.flatMap((g) => { const l = each.flatMap(([k, el]) => (k === g ? [el] : [])); return l.length ? [h('h4', { class: 'nest-head' }, GROUPS[g]), h('ul', { class: 'cost-list' }, ...l)] : []; }),
        error, out,
        h('div', { class: 'file-acts' }, ...[h('button', { class: 'mini-btn', type: 'button', 'data-pool': 'cost-csv' }, 'CSV 받기')].map((b) => { b.addEventListener('click', () => { const file = `${uiText('여러 현장')}-costs.csv`; save(this.costCsv(), file); this.host.track('csv'); this.said = [F(file)]; this.host.show(); this.land('cost-csv'); }); return b; })),
      );
      tell();
    });
    return [el];
  }
  costCsv(): string {
    const { sum } = this.sums()!;
    const comma = usesDecimalComma(this.lang);
    const { currency } = loadBook(safeStorage());
    const seats = sum.units.map((x) => x.unit);
    /** 그 현장의 몫: 원판과 원재는 넓이와 길이의 비로 나눈 수, 나머지는 든 개수나 길이 */
    const part = ({ n, per, by, group }: CostLine, v: number): string => (per === 'sheet' || per === 'can' || group === 'bar' ? num((n * v) / [...by.values()].reduce((s, x) => s + x, 0), 4, comma) : per === 'each' ? num(v, 4, comma) : num(v / (per === 'ft' ? 304800 : 1e6), 2, comma));
    return table(['현장의 글자', '현장', '갈래', '이름', '현장의 몫', '모두의 수량', '단위', '부품의 넓이(m²)', '금액', '통화'], [
      ...this.lacks().map((m) => [text(''), text(''), text(uiText('넣지 않은 것')), text(mixText(m)), '', '', '', '', '', '']),
      ...sum.lines.filter((x) => x.amount !== null || !x.line.some).flatMap(({ line, amount, shares }) => seats.flatMap((u, i) => (u && line.by.get(u) ? [[text(siteLetter(u.no)), text(mixText(u.name)), text(uiText(GROUPS[line.group])), text(mixText(line.say)), part(line, line.by.get(u)!), quantityCell(line.n, perOf(line.per), comma), text(uiText(PERS[line.per][0])), line.per === 'sheet' ? num(line.by.get(u)! / 1e8, 4, comma) : line.per === 'can' ? num(line.by.get(u)! / 1e6, 4, comma) : '', amount === null ? '' : amountCell(shares[i]!, currency, comma), text(currency)]] : []))),
      ...sum.units.flatMap(({ unit, total }) => (unit ? [[text(siteLetter(unit.no)), text(mixText(unit.name)), text(uiText('합')), '', '', '', '', '', amountCell(total, currency, comma), text(currency)]] : [])),
      ['', '', text(uiText('합계')), '', '', '', '', '', amountCell(sum.total, currency, comma), text(currency)],
    ], comma);
  }

  // ───────────────────────── 종이 ─────────────────────────

  private async print(): Promise<void> {
    const { paper, turn } = this;
    const [w, tall] = PAPERS[paper]!;
    let fold: ReturnType<typeof folder> | null = null;
    try {
      const nest = await pace(this.nest.pack(), () => turn === this.turn);
      const docs = [nest, this.bars.pack()].flatMap((x) => (x ? [x] : []));
      if (nest === undefined || !docs.length) return;
      fold = folder(paper);
      const date = new Date().toLocaleDateString(this.lang);
      const head = (): HTMLElement => h('p', { class: 'pack-top' }, h('span', {}, `${uiText('여러 현장 함께 재단')} · ${date}`), h('b', { class: 'pack-no' }, '000 / 000'));
      const pages = [this.sheet(), ...docs].flatMap((doc) => fold!.cut(doc, head())).map((x) => h('section', { class: 'pack-page' }, head(), x));
      pages.forEach((x, i) => (x.querySelector('.pack-no')!.textContent = `${i + 1} / ${pages.length}`));
      printPages(h('div', { class: 'print-sheet print-pack', 'aria-hidden': 'true', ...SKIP, translate: 'no' }, h('style', {}, `@page{size:${w}mm ${tall}mm;margin:${MARGIN}mm}`), ...pages));
      this.said = [`모두 ${fmtCount(pages.length)}쪽`];
    } catch (e) {
      console.error(e);
      this.bad = ['인쇄할 쪽을 만들지 못했습니다.'];
    } finally {
      fold?.drop();
    }
    this.host.show();
    this.land('print');
  }
  /** 첫 쪽: 현장들과, 현장마다의 부품표 */
  private sheet(): HTMLElement {
    const now = this.now!;
    const th = (l: readonly string[]): HTMLElement => h('thead', {}, h('tr', {}, ...l.map((x) => h('th', {}, uiText(x)))));
    const td = (cls: string, ...kids: (Node | string)[]): HTMLElement => h('td', cls ? { class: cls } : {}, ...kids);
    const bars = now.list.rows.some((r) => r.bar);
    return h('div', { class: 'print-list print-table' },
      h('h1', {}, uiText('여러 현장 함께 재단')),
      h('table', {}, th(['현장의 글자', '현장', '파일', '벌 수', '앉힐 부품', ...(bars ? ['각재'] : []), '비고']), h('tbody', {}, ...state.pool!.jobs.map((job) => { const n = countsOf(job); return h('tr', {}, td('', siteLetter(job.id)), td('is-name', job.site), td('is-name', job.file), td('', fmtCount(job.sets)), td('', fmtCount(n.all)), ...(bars ? [td('', fmtCount(n.bars))] : []), td('is-name', job.rush ? uiText('급함') : '')); }))),
      ...state.pool!.jobs.flatMap((job) => [
        h('h4', {}, ...mixNodes(joinMixed([[F(siteLetter(job.id))], [F(job.site)], ['부품표']]))),
        h('table', {}, th(['번호', '이름', '재단 크기', '개수', '재질']), h('tbody', {}, ...now.at.flatMap((x, row) => (x.job === job && x.own.length ? [h('tr', {}, td('', noTextOf(now.list.rows, row)), td('is-name', ...mixNodes(joinMixed(job.rows[x.row]!.names.map((s) => [nameText(s)]), ', '))), td('is-size', this.size(now.sawn[row]!.size)), td('', fmtCount(x.own.length)), td('is-name', ...mixNodes(joinMixed(job.rows[x.row]!.mats.map((s) => [nameText(s)]), ', '))))] : [])))),
      ]),
    );
  }
}
