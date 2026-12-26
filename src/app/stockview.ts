/**
 * 610차: 「판 부품」 탭의 「가진 재료와 발주」(누를 때 받는 조각) — 드는 것에서 가진 것을 빼고 롤 · 봉 단위로 올려 사는 곳마다 살 것을 적고, 창고의 장부를 고치고, 발주서를 인쇄하고 CSV와 엑셀 파일로 낸다. 셈은 stock.ts, 드는 것을 모으는 것은 stockneeds.ts다.
 * 「여러 현장 함께 재단」(poolview.ts)도 모은 배치와 현장마다의 엣지 · 철물로 같은 화면을 쓴다. 장부는 하나다
 *
 * - 장부는 저절로 바뀌지 않는다. 원판을 다 잘랐다고 표시하면 빼고 토막을 더할지 묻고, 엣지와 철물은 「썼음」을 눌러야 빠진다. 적은 줄마다 되돌린다
 * - 샀다고 표시한 것은 「오는 것」이 되어 다음 목록에서 빠지고, 온 다음 「들어옴」을 누르면 가진 것이 된다. 표시할 때 이 현장의 몫으로 잡아, 다른 현장의 목록에서 있는 것으로 세지 않는다
 * - 모르는 것은 채우지 않는다: 롤의 길이를 넣지 않았으면 길이로만 적고, 값이 없으면 합에서 뺐다고 말한다. 원판 · 각재 · 낱개로 사는 철물은 재료비 셈에 넣은 값을 쓴다(같은 단위의 값이다)
 * - 칸을 고치면 바로 적는다. 다시 그리는 것은 누르던 단추가 바뀌지 않게 손을 뗀 다음이고, 초점은 옮겨 간 칸에 둔다
 * - 앱이 어디로도 보내지 않는다. 장부는 이 브라우저에만 있다(stockstore.ts)
 */
import { readTable, Unread } from '../convert/tableread';
import { xlsx, type XlsxCell } from '../convert/xlsx';
import { safeStorage } from './backdrop';
import { loadBook } from './coststore';
import type { SkpDoc } from './doc';
import { h } from './dom';
import { downloadBlob, printPages } from './exporter';
import { fileText as F, joinMixed, mix, type Mixed } from './filetext';
import { fmtCount, fmtNum, nameOrder } from './format';
import { mixNodes, mixText, uiText } from './i18n';
import { pickSkp } from './infotab';
import { amountCell, amountOf, markHint, moneyText, priceCell, priceTyped, readPrice, split } from './money';
import { moreBtn } from './more';
import { nestLength } from './neststore';
import { groupSection, hint } from './panel';
import { loadPaper, savePaper } from './paperstore';
import { nameOf, num, save, table, text } from './partscsv';
import { MARGIN, PAPERS } from './printscale';
import { amounts, arrive, buy, canUndo, countTo, cutOne, dropItem, type Entry, enter, ensure, findItem, freshItem, HEADS, hold, type Item, itemFor, type Kind, KINDS, link, type Move, type Need, readStockFile, record, rename, type Row, rowsOf, sameStuff, SHAPE, type Stock, stockFile, type Stuff, stuffOf, stuffsFor, undo, type Why } from './stock';
import type { Cut, Gathered } from './stockneeds';
import { editStock, loadStock } from './stockstore';
import { plainUnit, usesDecimalComma } from './units';

export interface StockHost {
  /** 칸과 글의 id 앞에 붙일 말: 한 탭에 둘이 있을 수 있다 */
  id: string;
  show(): void;
  track(format: 'csv'): void;
  /** 이 현장: 장부에 적을 이름, 함께 볼 이름들(모은 것이면 든 현장들), 파일의 지문 */
  site(book: Stock): { name: string; mine: string[]; key: string };
  /** 고치지 못하면 까닭 */
  rename(name: string, book: Stock): string | null;
  /** 장부에 적었다 */
  wrote?(): void;
  gather(site: string): Gathered;
  /** 토막을 배치의 칸에 적는다. 적은 장수 */
  lend(of: (lot: { mats: readonly string[]; thick: number }) => { size: readonly number[]; n: number }[]): number;
  /** 모은 것이면 현장의 글자 */
  letter?(site: number): string;
  /** 이 목록으로 세면 안 되는 까닭 */
  warn?(): Mixed | null;
}
const SKIP = { 'data-i18n-skip': '' };
const NAMES: Record<Kind, string> = { board: '원판', bar: '각재', edge: '엣지', goods: '철물' };
const SAID: Record<Why, string> = { count: '세어 보고 고침', buy: '샀음', back: '반품', drop: '폐기', cut: '잘랐음', use: '썼음' };
/** 손으로 적는 줄 */
const HAND: readonly (readonly [Why, string])[] = [['buy', '샀고 이미 왔음'], ['back', '반품함'], ['drop', '버리거나 못 쓰게 됨']];
const BAD = { count: '0 이상의 정수를 넣으세요.', some: '1 이상의 정수를 넣으세요.', long: '0보다 큰 길이를 넣으세요.', price: '값을 읽지 못했습니다. 0이거나 0보다 큰 수를 넣으세요.', waste: '0부터 100까지의 수를 넣으세요.', name: '재료의 이름을 넣으세요.', site: '현장의 이름을 넣으세요.', more: '가진 것보다 많이 뺄 수 없습니다.' } as const;
const LINES = 30;
const today = (): string => { const d = new Date(); return [d.getFullYear(), d.getMonth() + 1, d.getDate()].map((v) => String(v).padStart(2, '0')).join('-'); };

/** 장의 지문에서 자리를 뺀 것: 갈래 · 번호 · 크기 */
const sheetOf = (mark: string): string => mark.slice(0, mark.lastIndexOf('|'));
/** 살 것 한 줄: 값까지 */
interface Line extends Row {
  kind: Kind;
  price: string;
  amount: bigint | null;
}

export class StockView {
  private readonly folds: Record<string, boolean> = {};
  private said: Mixed = [];
  private bad: Mixed = [];
  /** 읽지 못한 칸 하나: 친 글을 그대로 둔다 */
  private wrong: { id: string; typed: string; why: string } | null = null;
  /** 한꺼번에 바꾸기 전의 장부(표나 파일로 넣은 것을 되돌린다) */
  private before: string | null = null;
  private failed = false;
  private due = '';
  private priced = true;
  private paper: string;
  /** 보이는 줄의 수: 들고난 줄, 갈래마다의 장부 */
  private shown = LINES;
  private readonly pages: Partial<Record<Kind, number>> = {};
  /** 더하는 칸들에 친 것: 다시 그려도 남는다 */
  private adding: { kind: Kind; off: boolean; typed: Record<string, string> } = { kind: 'board', off: false, typed: {} };
  private hand: Why = 'buy';
  private body: HTMLElement | null = null;
  /** 누르는 중이면 손을 뗀 다음에 그린다 */
  private held = false;
  private wait = false;
  private busy = false;

  constructor(
    private readonly host: StockHost,
    private readonly d: Pick<SkpDoc, 'units' | 'name'>,
  ) {
    this.paper = loadPaper(d.units);
  }

  // ───────────────────────── 셈 ─────────────────────────

  private get lang(): string {
    return document.documentElement.lang || 'ko';
  }
  private get comma(): boolean {
    return usesDecimalComma(this.lang);
  }
  private get inch(): boolean {
    return ['in', 'ft', 'yd'].includes(plainUnit(this.d.units).name);
  }
  private get book(): Stock {
    return loadStock(safeStorage()).book;
  }
  /** 다 잘랐지만 장부에 적지 않은 장들. 답한 장은 장부의 줄에 지문이 있다 */
  private asks(book: Stock, cuts: readonly Cut[]): Cut[] {
    const told = this.told(book);
    return cuts.filter((x) => x.cut === 2 && !told.has(x.mark) && (!x.part || x.rest.length));
  }
  private told(book: Stock): Set<string> {
    const { name } = this.host.site(book);
    return new Set(book.moves.flatMap((m) => (m.mark !== undefined && !m.undone && m.site === name ? [m.mark] : [])));
  }
  /** 장부에서 뺀 장들의 번호와 크기: 빈 자리에 새 부품을 앉히면 지문은 달라지지만 같은 장이다 */
  private taken(book: Stock): Set<string> {
    return new Set([...this.told(book)].map(sheetOf));
  }
  private lines(book: Stock, got: Gathered): Line[] {
    const { mine } = this.host.site(book);
    const taken = this.taken(book);
    const { currency, prices } = loadBook(safeStorage());
    const rows = rowsOf(book, got.needs, new Set(mine), got.cuts.flatMap((x) => (x.part || taken.has(sheetOf(x.mark)) ? [] : [x.need])), !!got.some);
    return rows.map((x): Line => {
      const [need] = x.needs as [Need];
      const own = x.item?.price || (need.kind !== 'edge' && (x.item?.pack ?? 1) === 1 ? (x.needs.map((y) => prices.get(y.cost)).find((v) => v !== undefined) ?? '') : '');
      return { ...x, kind: need.kind, price: own, amount: own && x.units !== null ? amountOf(own, x.units, 1, currency) : null };
    }).sort((a, b) => KINDS.indexOf(a.kind) - KINDS.indexOf(b.kind) || nameOrder(this.titled(book, a), this.titled(book, b)));
  }
  private titled(book: Stock, x: Row): string {
    return x.item?.name ?? stuffOf(book, x.needs[0]!).name;
  }
  /** 살 것: 모자라는 것 가운데 토막이 아닌 것. 사는 곳마다(정하지 않은 것은 끝에) */
  private shops(lines: readonly Line[]): [shop: string, l: Line[]][] {
    const by = new Map<string, Line[]>();
    for (const x of lines) if (x.short && !x.needs[0]!.off) by.set(x.item?.shop ?? '', [...(by.get(x.item?.shop ?? '') ?? []), x]);
    return [...by].sort((a, b) => +!a[0] - +!b[0] || nameOrder(a[0], b[0]));
  }

  // ───────────────────────── 글 ─────────────────────────

  private len(mm: number): string {
    const { per } = plainUnit(this.d.units);
    return fmtNum(mm / per, 1 + Math.ceil(Math.log10(per)));
  }
  /** 길이의 수량: 값과 나란히 적으므로 재료비 셈처럼 그 언어의 소수점으로 */
  private long(mm: number): string {
    return `${num(mm / (this.inch ? 304.8 : 1000), 2, this.comma)} ${this.inch ? 'ft' : 'm'}`;
  }
  private size({ kind, dims, size }: Pick<Item, 'kind' | 'dims' | 'size'>): Mixed[] {
    const { name, per } = plainUnit(this.d.units);
    const at = (l: readonly number[]): string => `${l.map((v) => this.len(v)).join(' × ')} ${name}`;
    if (kind === 'board') return [[`두께 ${at(dims)}`], ...(size.length ? [[at(size)]] : [])];
    if (kind === 'bar') return [[`단면 ${at(dims)}`], ...(size.length ? [[`길이 ${at(size)}`]] : [])];
    // 테이프의 두께는 0.45 같을 수 있다
    return kind === 'edge' && dims[0] ? [[`두께 ${fmtNum(dims[0] / per, 2 + Math.ceil(Math.log10(per)))} ${name}`]] : [];
  }
  private say(x: Stuff & Partial<Pick<Item, 'size' | 'off'>>): Mixed {
    return joinMixed([x.name ? [F(x.name)] : ['재질 없음'], ...this.size({ ...x, size: x.size ?? [] }), ...(x.off ? [['남은 토막']] : [])]);
  }
  /** 수량의 글: 엣지는 길이 */
  private count(kind: Kind, n: number): Mixed {
    return kind === 'edge' ? [F(this.long(n))] : [kind === 'board' ? `${fmtCount(n)}장` : `${fmtCount(n)}개`];
  }
  /** 사는 단위의 이름 */
  private per({ kind, item }: Pick<Line, 'kind' | 'item'>): Mixed {
    if (kind === 'edge') return item?.pack ? mix`롤(${F(this.long(item.pack))})` : [this.inch ? 'ft' : 'm'];
    return kind === 'board' ? ['장'] : kind === 'goods' && item && item.pack > 1 ? [`봉(${fmtCount(item.pack)}개)`] : ['개'];
  }
  private units(x: Line): Mixed {
    return x.units === null ? [F(this.long(x.short))] : x.kind === 'edge' ? [`${fmtCount(x.units)}롤`] : x.kind === 'goods' && x.item && x.item.pack > 1 ? [`${fmtCount(x.units)}봉`] : this.count(x.kind, x.units);
  }
  private money(v: bigint): string {
    return moneyText(v, loadBook(safeStorage()).currency, this.lang);
  }
  /** 현장마다의 몫: 원판은 넓이로 나눈 장수(0.1장까지)이고 더하면 모두의 것이다 */
  private shares({ kind, needs }: Line): [string, Mixed][] {
    const { letter } = this.host;
    const by = new Map<number, number>();
    for (const x of needs) {
      const l = x.by ?? [];
      const parts = kind === 'board' ? split(BigInt(10 * x.n), l.map(([, v]) => v)) : l.map(([, v]) => BigInt(v));
      l.forEach(([id], i) => by.set(id, (by.get(id) ?? 0) + Number(parts[i])));
    }
    return letter ? [...by].sort((a, b) => a[0] - b[0]).map(([id, v]) => [letter(id), kind === 'board' ? [`${num(v / 10, 1, this.comma)}장`] : this.count(kind, v)]) : [];
  }

  // ───────────────────────── 고치기 ─────────────────────────

  /** 장부를 고친다. bulk: 한꺼번에 바꾸므로 앞의 것을 되돌릴 수 있게 둔다 */
  private edit(f: (book: Stock) => void, bulk = false): void {
    const { book } = this;
    this.before = bulk ? stockFile(book) : null;
    this.failed = !editStock(safeStorage(), (b) => {
      f(b);
      // 이름을 고쳤으면 고친 이름으로
      const { name, key } = this.host.site(b);
      if (name) b.sites.set(name, key);
    });
    this.host.wrote?.();
  }
  private done(said: Mixed, at?: string): void {
    [this.said, this.bad, this.wrong] = [said, [], null];
    this.host.show();
    if (at) this.land(at);
  }
  private fail(why: Mixed, at: string): void {
    [this.bad, this.said] = [why, []];
    this.host.show();
    this.land(at);
  }
  private land(id: string): void {
    const to = [...(this.body?.querySelectorAll<HTMLElement>('[data-stock]') ?? [])].find((x) => x.dataset.stock === id);
    to?.focus({ preventScroll: true });
    if (to) queueMicrotask(() => to.scrollIntoView?.({ block: 'nearest' }));
  }
  /** 칸을 고친 다음: 누르던 단추가 있으면 그것이 끝난 다음에, 초점이 간 칸을 그대로 두고 그린다 */
  private later(): void {
    if (this.wait) return;
    this.wait = true;
    const go = (): void => {
      if (this.held) return;
      this.wait = false;
      const { body } = this;
      const at = document.activeElement;
      const id = at instanceof HTMLElement && body?.contains(at) ? at.dataset.stock : undefined;
      if (!body?.isConnected) return;
      this.host.show();
      if (id) this.land(id);
    };
    this.release = go;
    setTimeout(go, 0);
  }
  private release: () => void = () => {};

  /** 글 칸 하나. set은 읽지 못하면 까닭을 준다 */
  private field(id: string, name: string | Mixed, value: string, set: (v: string) => string | null, attrs: Record<string, string> = {}): HTMLElement {
    const wrong = this.wrong?.id === id ? this.wrong : null;
    const error = `${this.host.id}-error`;
    const x = h('input', { type: 'text', class: 'nest-input', 'data-stock': id, autocomplete: 'off', autocapitalize: 'off', spellcheck: 'false', maxlength: '200', ...attrs, ...(wrong ? { 'aria-invalid': 'true', 'aria-describedby': error } : {}) });
    x.value = wrong?.typed ?? value;
    x.addEventListener('change', () => {
      const bad = set(x.value.trim());
      const why = bad && this.whyOf(bad, x.value);
      this.wrong = why ? { id, typed: x.value, why } : null;
      this.said = [];
      this.later();
    });
    return h('label', { class: 'nest-field' }, typeof name === 'string' ? h('span', {}, name) : h('span', SKIP, ...mixNodes(name)), x);
  }
  /** 613차: 소수점을 다른 언어의 꼴로 친 것이면 그렇다고. 개수의 칸은 소수가 아니라 그대로 둔다 */
  private whyOf(why: string, typed: string): string {
    return ([BAD.long, BAD.price, BAD.waste] as string[]).includes(why) ? markHint(typed, this.comma) || why : why;
  }
  /** 단추를 누를 때 읽는 칸: 읽지 못했으면 친 글을 두고 그 칸으로 */
  private refuse(id: string, typed: string, why: string): void {
    [this.wrong, this.bad, this.said] = [{ id, typed, why: this.whyOf(why, typed) }, [], []];
    this.host.show();
    this.land(id);
  }
  private plain(id: string, value: string, attrs: Record<string, string>): HTMLInputElement {
    const wrong = this.wrong?.id === id ? this.wrong : null;
    const x = h('input', { type: 'text', class: 'nest-input', 'data-stock': id, autocomplete: 'off', ...attrs, ...(wrong ? { 'aria-invalid': 'true', 'aria-describedby': `${this.host.id}-error` } : {}) });
    x.value = wrong?.typed ?? value;
    return x;
  }
  private whole(v: string): number | null {
    const s = v.normalize('NFKC').trim();
    return /^\d{1,9}$/.test(s) ? Number(s) : null;
  }
  /** 길이의 칸(m나 ft) → mm */
  private runOf(v: string): number | null {
    const s = readPrice(v.replace(/\s*(m|ft)$/i, ''), this.comma);
    return s === null ? null : Math.round(Number(s) * (this.inch ? 304.8 : 1000));
  }
  private runText(mm: number): string {
    return num(mm / (this.inch ? 304.8 : 1000), 3, this.comma);
  }
  private amount(kind: Kind, v: string): number | null {
    return kind === 'edge' ? this.runOf(v) : this.whole(v);
  }

  // ───────────────────────── 탭 ─────────────────────────

  /** bare: 이름이 이미 있는 데(접은 칸)에 그린다 */
  render(host: HTMLElement, bare = false): void {
    const { id } = this.host;
    this.body = h('div', { class: 'nest stock' });
    const { body } = this;
    body.addEventListener('pointerdown', () => {
      this.held = true;
      const off = (): void => {
        window.removeEventListener('pointerup', off);
        window.removeEventListener('pointercancel', off);
        // 누른 것(click)이 먼저다
        setTimeout(() => { this.held = false; if (this.wait) this.release(); }, 0);
      };
      window.addEventListener('pointerup', off);
      window.addEventListener('pointercancel', off);
    });
    host.append(bare ? body : groupSection('가진 재료와 발주', body));
    const { book, locked } = loadStock(safeStorage());
    const site = this.host.site(book);
    const got = this.host.gather(site.name);
    const lines = this.lines(book, got);
    const other = book.sites.get(site.name);
    const warn = this.host.warn?.();
    const names = h('datalist', { id: `${id}-sites` }, ...[...book.sites.keys()].map((x) => h('option', { value: x })));
    body.append(
      hint('드는 것에서 가진 것을 빼고 롤이나 봉 단위로 올려, 사는 곳마다 살 것을 적습니다. 재료와 사는 곳의 이름을 이 브라우저에만 적어 두고 어디로도 보내지 않습니다.'),
      ...(locked ? [hint('적어 둔 장부를 읽을 수 없어 고치지 않습니다. 앱을 새로 고치거나 저장해 둔 장부 파일을 여세요.')] : []),
      ...(warn ? [h('p', { class: 'pool-ask', ...SKIP }, ...mixNodes(warn))] : []),
      h('div', { class: 'nest-fields' }, this.field('site', '현장의 이름', site.name, (v) => { if (!v) return BAD.site; let why: string | null = null; this.edit((b) => { why = this.host.rename(v, b); }); return why; }, { list: `${id}-sites` }), names),
      ...(other !== undefined && other !== site.key ? [hint('장부에 같은 이름의 현장이 있습니다. 같은 현장의 고친 파일이면 그대로 두고, 다른 현장이면 이름을 고치세요. 산 것과 쓴 것을 이름으로 셉니다.')] : []),
      h('p', { class: 'nest-error', role: 'alert', id: `${id}-error`, ...SKIP, hidden: !this.wrong && !this.bad.length }, ...mixNodes(this.wrong ? [this.wrong.why] : this.bad)),
      h('p', { class: 'cmp-status stock-said', role: 'status', ...SKIP }, ...mixNodes(this.said)),
      ...(this.failed ? [hint('이 브라우저에 적지 못했습니다. 창을 닫기 전에 「장부 저장」으로 남기세요.')] : []),
      ...this.asking(book, got),
      ...this.buying(book, got, lines),
      ...this.coming(book, site.mine),
      ...this.orders(lines),
      this.fold('book', '가진 재료(장부)', (el) => this.ledger(el, book)),
      this.fold('moves', '들어오고 나간 것', (el) => this.history(el, book)),
    );
  }
  /** 목록을 펴지 않았어도: 다 자른 장을 장부에서 뺄지만 묻는다 */
  renderAsk(host: HTMLElement): void {
    const { book } = this;
    const got = this.asking(book, this.host.gather(this.host.site(book).name));
    if (!got.length && !this.said.length) return;
    this.body = h('div', { class: 'nest stock' });
    host.append(groupSection('가진 재료와 발주', this.body));
    this.body.append(h('p', { class: 'cmp-status stock-said', role: 'status', ...SKIP }, ...mixNodes(this.said)), ...got);
  }
  private fold(id: string, title: string, fill: (el: HTMLElement) => void): HTMLElement {
    const own = h('div');
    const el = h('details', { class: 'nest-turns', open: !!this.folds[id] }, h('summary', { 'data-stock': `fold-${id}` }, title), own);
    if (el.open) fill(own);
    el.addEventListener('toggle', () => {
      if (el.open && !own.childNodes.length) fill(own);
      this.folds[id] = el.open;
    });
    return el;
  }
  private btn(id: string, name: string, run: () => void, label?: Mixed): HTMLButtonElement {
    const b = h('button', { class: 'mini-btn', type: 'button', 'data-stock': id, ...(label ? { 'aria-label': mixText(joinMixed([label, [name]])), 'data-i18n-keep': 'aria-label' } : {}) }, name);
    b.addEventListener('click', run);
    return b;
  }

  // ───────────────────────── 자른 장 ─────────────────────────

  private asking(book: Stock, { cuts, known }: Gathered): HTMLElement[] {
    const l = this.asks(book, cuts);
    const now = amounts(book);
    const marks = new Set(cuts.map((x) => sheetOf(x.mark)));
    const taken = this.taken(book);
    const { name: mine } = this.host.site(book);
    // 장부에서 뺐는데 표시를 풀었거나 다시 앉힌 장. 지금 배치를 모르면 말하지 않는다
    const loose = book.moves.filter((m) => m.mark !== undefined && !m.undone && m.lines.length && m.site === mine && known.some((k) => m.mark!.startsWith(`${k}|`)) && !marks.has(sheetOf(m.mark!)));
    const name = (kind: 'board' | 'bar', no: number): string => (kind === 'bar' ? `${no}번 원재` : `${no}번 원판`);
    const out: HTMLElement[] = [];
    if (l.length) {
      const answer = (some: readonly Cut[], leave: boolean): void => {
        const site = this.host.site(this.book).name;
        this.edit((b) => { for (const x of some) cutOne(b, x.part ? null : x.need, stuffOf(b, x.need), x.rest, { site, day: today(), no: x.no, mark: x.mark }, leave); });
        this.done([leave ? '장부는 그대로 두었습니다. 다시 묻지 않습니다.' : '장부에 적었습니다. 「들어오고 나간 것」에서 되돌릴 수 있습니다.'], 'fold-moves');
      };
      out.push(h('div', { class: 'pool-ask', role: 'group', 'aria-label': '다 자른 원판' },
        h('p', {}, '다 자른 원판이나 원재가 있습니다. 장부에서 빼고 남는 토막을 더할까요?'),
        h('ul', { class: 'nest-lots', ...SKIP }, ...l.map((x) => {
          const item = x.part ? null : findItem(book, x.need);
          const has = item && now.get(item.id)!.have > 0;
          const rest = x.rest.map((v) => `${v.map((y) => this.len(y)).join(' × ')} ${plainUnit(this.d.units).name}`).join(', ');
          return h('li', {}, ...mixNodes(joinMixed([
            [name(x.kind, x.no)], this.say({ ...stuffOf(book, x.need), size: x.need.size }),
            ...(x.part ? [] : [[has ? '장부에서 하나 뺌' : '장부에 없는 것이라 빼지 않음']]), ...(rest ? [mix`토막 더함: ${F(rest)}`] : []), ...(taken.has(sheetOf(x.mark)) ? [['앞에 이미 답한 번호임: 같은 원판이면 장부는 그대로 두세요']] : []), ...(x.need.bare && !stuffOf(book, x.need).name && rest ? [['재료의 이름이 없어 토막은 더하지 않음']] : []),
          ])));
        })),
        h('div', { class: 'file-acts' }, this.btn('cut-yes', '장부에 적기', () => answer(l, false)), this.btn('cut-no', '장부는 그대로 두기', () => answer(l, true)))));
    }
    if (loose.length) out.push(h('div', { class: 'pool-ask', role: 'group', 'aria-label': '표시를 푼 원판' },
      h('p', {}, '장부에서 뺐지만 지금은 다 잘랐다고 표시되어 있지 않은 장입니다. 잘못 표시한 것이면 장부도 되돌리세요.'),
      ...loose.map((m) => h('div', { class: 'file-acts' }, h('span', SKIP, ...mixNodes([F(m.day), ' · ', F(this.moved(book, m))])), this.btn(`back-${m.id}`, '장부도 되돌리기', () => this.back(m.id), [`${m.no ?? 0}번`]), this.btn(`keep-${m.id}`, '그대로 두기', () => { this.edit((b) => { const x = b.moves.find((y) => y.id === m.id); if (x) { delete x.mark; delete x.no; } }); this.done(['그대로 두었습니다.'], 'fold-moves'); }, [`${m.no ?? 0}번`])))));
    return out;
  }
  private back(id: number): void {
    let ok = false;
    this.edit((b) => { ok = undo(b, id); });
    if (ok) this.done(['되돌렸습니다'], 'fold-moves');
    else this.fail(['되돌리면 가진 것이 0보다 적어집니다. 뒤에 적은 줄부터 되돌리세요.'], 'fold-moves');
  }

  // ───────────────────────── 살 것 ─────────────────────────

  private find(key: Need): Line | undefined {
    const { book } = this;
    return this.lines(book, this.host.gather(this.host.site(book).name)).find((x) => x.needs.some((y) => y.mark === key.mark && y.size.join() === key.size.join() && !y.off === !key.off));
  }
  private buying(book: Stock, got: Gathered, lines: readonly Line[]): HTMLElement[] {
    const shops = this.shops(lines);
    const have = lines.filter((x) => !x.short && !x.needs[0]!.off);
    const offs = lines.filter((x) => x.needs[0]!.off);
    const { name } = this.host.site(book);
    const sum = this.sum(shops.flatMap(([, l]) => l));
    const site = book.holds.get(name);
    const mine = h('input', { type: 'checkbox', 'data-stock': 'hold' });
    mine.checked = !!site;
    mine.addEventListener('change', () => {
      this.edit((b) => { if (mine.checked) hold(b, name, this.lines(b, this.host.gather(name))); else b.holds.delete(name); });
      this.done([mine.checked ? '이 현장의 몫으로 잡았습니다.' : '잡아 둔 몫을 풀었습니다.'], 'hold');
    });
    const off = !!site && lines.some((x) => x.item && (site.get(x.item.id) ?? 0) !== x.want) && !got.missing.length;
    return [
      h('h4', { class: 'nest-head' }, '살 것'),
      ...(got.missing.length ? [h('p', { class: 'hint' }, '아직 세지 않은 것'), h('ul', { class: 'nest-left', ...SKIP }, ...got.missing.map((m) => h('li', {}, ...mixNodes(m))))] : []),
      ...got.notes.map((s) => hint(s)),
      ...(shops.length ? [h('p', { class: 'cmp-status stock-sum', ...SKIP }, ...mixNodes(sum))] : [h('p', { class: 'cmp-status stock-sum' }, got.missing.length ? '센 것 가운데 살 것은 없습니다.' : '살 것이 없습니다.')]),
      ...shops.flatMap(([shop, l]) => [h('h5', { class: 'nest-head stock-shop', ...SKIP }, ...mixNodes(shop ? [F(shop)] : ['사는 곳을 정하지 않음'])), h('ul', { class: 'cost-list' }, ...l.map((x) => this.line(book, x)))]),
      ...(offs.length ? [h('p', { class: 'hint' }, '배치에 쓰는 토막'), h('ul', { class: 'nest-lots', ...SKIP }, ...offs.map((x) => h('li', {}, ...mixNodes(joinMixed([this.say({ ...stuffOf(book, x.needs[0]!), size: x.needs[0]!.size, off: true }), this.count(x.kind, x.want), ...(x.short ? [mix`장부에 없거나 모자람 ${F(mixText(this.count(x.kind, x.short)))}`] : [])])))))] : []),
      ...this.lending(book, got.boards, lines),
      ...(have.length ? [this.fold('have', `사지 않아도 되는 재료 ${fmtCount(have.length)}가지`, (el) => el.append(h('ul', { class: 'cost-list' }, ...have.map((x) => this.line(book, x)))))] : []),
      ...(lines.length ? [
        h('label', { class: 'prow opt' }, mine, h('span', { class: 'name' }, '이 현장의 몫으로 잡아 두기')),
        hint('잡아 두면 다른 현장의 목록에서는 그만큼 없는 것으로 셉니다. 샀음으로 표시하면 저절로 잡힙니다.'),
        ...(off ? [h('div', { class: 'file-acts' }, h('span', { class: 'hint' }, '잡아 둔 몫이 지금 드는 것과 다릅니다.'), this.btn('rehold', '지금 수로 맞추기', () => { this.edit((b) => hold(b, name, this.lines(b, this.host.gather(name)))); this.done(['이 현장의 몫으로 잡았습니다.'], 'hold'); }))] : []),
        ...(lines.some((x) => x.item && (x.kind === 'edge' || x.kind === 'goods') && x.total > x.used && x.have) ? [h('div', { class: 'file-acts' }, this.btn('used', '엣지와 철물을 썼음으로 적기', () => this.use(name))), hint('장부에서 이 현장에 드는 엣지와 철물을 뺍니다. 버리는 여유는 빼지 않으니, 남은 것은 세어 보고 고치세요.')] : []),
      ] : []),
    ];
  }
  /** 가진 엣지와 철물에서 아직 쓰지 않은 만큼을 뺀다 */
  private use(site: string): void {
    this.edit((b) => {
      const l = this.lines(b, this.host.gather(site)).flatMap((x): [number, number][] => (x.item && (x.kind === 'edge' || x.kind === 'goods') ? [[x.item.id, -Math.min(x.have, x.total - x.used)]] : []));
      record(b, { day: today(), why: 'use', site, lines: l.filter(([, n]) => n) });
    });
    this.done(['장부에 적었습니다. 「들어오고 나간 것」에서 되돌릴 수 있습니다.'], 'fold-moves');
  }
  private sum(l: readonly Line[]): Mixed {
    const [ok, no] = [l.filter((x) => x.amount !== null), l.filter((x) => x.amount === null)];
    const total = F(this.money(ok.reduce((s, x) => s + x.amount!, 0n)));
    return joinMixed([[`살 것 ${fmtCount(l.length)}가지`], ...(ok.length ? [no.length ? mix`값이 있는 것만 더한 합 ${total}` : mix`모두 ${total}`] : []), ...(no.length ? [[`값을 모르는 것 ${fmtCount(no.length)}가지`]] : [])]);
  }
  /** 장부에 같은 재질의 토막이 있으면 배치에 쓰게 한다 */
  private lending(book: Stock, boards: Gathered['boards'], lines: readonly Line[]): HTMLElement[] {
    const now = amounts(book);
    const { mine } = this.host.site(book);
    const other = new Map<number, number>();
    for (const [site, l] of book.holds) if (!mine.includes(site)) for (const [id, n] of l) other.set(id, (other.get(id) ?? 0) + n);
    const left = (x: Item): number => Math.max(0, now.get(x.id)!.have - (other.get(x.id) ?? 0));
    const mineOf = (stuff: Stuff): Item[] => book.items.filter((x) => x.off && x.kind === 'board' && sameStuff(x, stuff) && left(x) > 0);
    const got = new Set(boards.flatMap((x) => mineOf(stuffOf(book, x))));
    const used = new Set(lines.flatMap((x) => (x.needs[0]!.off && x.item ? [x.item] : [])));
    const free = [...got].filter((x) => !used.has(x));
    if (!free.length) return [];
    const go = this.btn('lend', '장부의 토막을 배치에 쓰기', () => {
      const n = this.host.lend(({ mats, thick }) => { const need = boards.find((x) => x.name === mats.join(' / ') && Math.abs(x.dims[0]! - thick) < 0.1001); return need ? mineOf(stuffOf(book, need)).map((x) => ({ size: x.size, n: left(x) })) : []; });
      this.done([`토막 ${fmtCount(n)}장을 「남은 토막부터 쓰기」에 적었습니다. 「배치하기」를 누르면 그 토막부터 씁니다.`], 'lend');
    });
    return [h('div', { class: 'file-acts' }, h('span', { class: 'hint', ...SKIP }, ...mixNodes(mix`장부에 같은 재질의 토막이 있습니다: ${F(free.map((x) => `${x.size.map((v) => this.len(v)).join(' × ')} (${left(x)})`).join(', '))}`)), go)];
  }

  private line(book: Stock, x: Line): HTMLElement {
    const [need] = x.needs as [Need];
    const id = need.mark + (need.size.length ? `|${need.size.join('x')}` : '');
    const stuff: Stuff = x.item ?? stuffOf(book, need);
    const say = this.say({ ...stuff, size: x.item?.size ?? need.size });
    const n = (v: number): FileTextOf => F(mixText(this.count(x.kind, v)));
    const { waste = 0 } = x.item ?? {};
    const facts: Mixed[] = [
      mix`드는 것 ${n(x.total)}`,
      ...(x.used ? [mix`이미 쓴 것 ${n(x.used)}`] : []),
      ...(waste ? [mix`버리는 여유까지 ${n(x.want)}`] : []),
      mix`가진 것 ${n(x.have)}`,
      ...(x.pend ? [mix`그 가운데 자르기 시작한 것 ${n(x.pend)}`] : []),
      ...(x.wait ? [mix`오는 것 ${n(x.wait)}`] : []),
      ...(x.held ? [mix`다른 현장의 몫 ${n(x.held)}`] : []),
    ];
    const by = this.shares(x);
    const flip = x.needs.reduce((s, y) => s + (y.flip ?? 0), 0);
    const near = need.kind === 'board' && !x.item ? book.items.filter((y) => !y.off && sameStuff(y, stuff) && amounts(book).get(y.id)!.have > 0) : [];
    const from = joinMixed(x.needs.map((y): Mixed => [F(y.name)]), ', ');
    const buyBox = x.short ? this.bought(x, id, say) : [];
    return h('li', { class: 'stock-line', 'data-line': id },
      h('p', { class: 'cost-name', ...SKIP }, ...mixNodes(say)),
      h('p', { class: 'hint', ...SKIP }, ...mixNodes(joinMixed(facts))),
      ...(x.short ? [h('p', { class: 'stock-buy', ...SKIP }, h('strong', {}, ...mixNodes(mix`살 것 ${F(mixText(this.units(x)))}`)), ...mixNodes(joinMixed([[], ...(x.over ? [mix`올림으로 남는 것 ${n(x.over)}`] : []), ...(x.amount !== null ? [[F(this.money(x.amount))]] : [['값 없음']])])))] : []),
      ...(x.units === null ? [hint('롤의 길이를 넣으면 몇 롤인지 셉니다.')] : []),
      ...(by.length ? [h('p', { class: 'hint', ...SKIP }, ...mixNodes(mix`현장마다: ${joinMixed(by.map(([l, m]): Mixed => [F(`${l} ${mixText(m)}`)]))}`))] : []),
      ...(need.bare && !stuff.name ? [hint('재질을 칠하지 않아 무엇을 살지 알 수 없습니다. 아래에서 재료를 고르거나 이름을 적으세요. 이 현장에서만 기억합니다.')] : x.needs.some((y) => y.name && y.name !== stuff.name) ? [h('p', { class: 'hint', ...SKIP }, ...mixNodes(mix`모형의 이름: ${from}`))] : []),
      ...(flip ? [hint(`뒤집어 놓은 것 ${fmtCount(flip)}개: 왼쪽과 오른쪽이 다른 철물이면 나눠 주문하세요.`)] : []),
      ...(near.length ? [h('p', { class: 'hint', ...SKIP }, ...mixNodes(mix`장부에 크기가 다른 같은 판이 있습니다. 배치의 원판 크기를 바꾸면 쓸 수 있습니다: ${F(near.map((y) => `${y.size.map((v) => this.len(v)).join(' × ')} (${amounts(book).get(y.id)!.have})`).join(', '))}`))] : []),
      ...buyBox,
      this.fold(`line-${id}`, '재료 · 사는 곳 · 단위 · 값', (el) => el.append(...this.linking(book, x, id), ...(stuff.name ? [this.fields(id, x, (f) => this.edit((b) => { f(itemFor(b, need)); }))] : []))),
    );
  }
  /** 샀음: 단위의 수를 고쳐 적을 수 있다 */
  private bought(x: Line, id: string, say: Mixed): HTMLElement[] {
    const [need] = x.needs as [Need];
    if (x.units === null || (need.bare && !stuffOf(this.book, need).name)) return [];
    const box = this.plain(`units-${id}`, String(x.units), { inputmode: 'numeric', maxlength: '6' });
    return [h('div', { class: 'file-acts stock-got' }, h('label', { class: 'nest-field' }, h('span', SKIP, ...mixNodes(mix`산 수(${F(mixText(this.per(x)))})`)), box), this.btn(`buy-${id}`, '샀음으로 표시', () => {
      const n = this.whole(box.value);
      if (!n) return this.refuse(`units-${id}`, box.value, BAD.some);
      const now = this.find(need);
      const { name } = this.host.site(this.book);
      if (!now) return;
      this.edit((b) => {
        buy(b, now, n, name, today());
        hold(b, name, this.lines(b, this.host.gather(name)));
      });
      this.done(mix`${F(mixText(say))}: 산 것으로 적었습니다. 오면 「들어옴」을 누르세요.`, 'coming');
    }, say))];
  }
  /** 모형의 재질이 장부의 무슨 재료인가 */
  private linking(book: Stock, x: Line, id: string): HTMLElement[] {
    const [need] = x.needs as [Need];
    const stuff = stuffOf(book, need);
    const all = stuffsFor(book, need);
    // 저절로 이어진 것뿐이면 고를 것이 없다
    const l = all.some((y) => !sameStuff(y, stuff)) || book.links.has(need.mark) ? all : [];
    const pick = h('select', { class: 'nest-input', 'data-stock': `link-${id}`, ...SKIP }, h('option', { value: '' }, uiText('고르지 않음')), ...l.map((y, i) => h('option', { value: String(i) }, mixText(this.say(y)))));
    pick.value = String(l.findIndex((y) => sameStuff(y, stuff)));
    if (pick.selectedIndex < 0) pick.value = '';
    pick.addEventListener('change', () => {
      const to = l[Number(pick.value)];
      this.edit((b) => { for (const y of x.needs) if (pick.value && to) b.links.set(y.mark, { name: to.name, dims: [...to.dims] }); else b.links.delete(y.mark); });
      this.done([], `link-${id}`);
    });
    return [h('div', { class: 'nest-fields' },
      ...(l.length ? [h('label', { class: 'nest-field' }, h('span', {}, '장부의 재료'), pick)] : []),
      this.field(`name-${id}`, '재료의 이름', stuff.name, (v) => { if (!v) return BAD.name; this.edit((b) => { for (const y of x.needs) link(b, y, stuffsFor(b, y).find((z) => z.name === v) ?? { name: v, dims: stuffOf(b, y).dims }); }); return null; }))];
  }
  /** 사는 곳 · 품번 · 단위 · 여유 · 값 */
  private fields(id: string, { kind, item, price }: Pick<Line, 'kind' | 'item' | 'price'>, put: (f: (x: Item) => void) => void): HTMLElement {
    const { id: at } = this.host;
    const shops = h('datalist', { id: `${at}-shops-${id}` }, ...[...new Set(this.book.items.map((x) => x.shop))].filter(Boolean).map((x) => h('option', { value: x })));
    const run = this.inch ? 'ft' : 'm';
    return h('div', { class: 'nest-fields' },
      this.field(`shop-${id}`, '사는 곳', item?.shop ?? '', (v) => { put((x) => (x.shop = v)); return null; }, { list: `${at}-shops-${id}` }), shops,
      this.field(`code-${id}`, '품번', item?.code ?? '', (v) => { put((x) => (x.code = v)); return null; }),
      ...(kind === 'edge' ? [
        this.field(`pack-${id}`, `롤 하나의 길이(${run})`, item?.pack ? this.runText(item.pack) : '', (v) => { const n = v ? this.runOf(v) : 0; if (n === null || (v && !n)) return BAD.long; put((x) => (x.pack = n)); return null; }, { inputmode: 'decimal' }),
        this.field(`waste-${id}`, '버리는 여유(%)', item?.waste ? num(item.waste / 10, 1, this.comma) : '', (v) => { const n = v ? readPrice(v.replace(/\s*%$/, ''), this.comma) : '0'; if (n === null || Number(n) > 100) return BAD.waste; put((x) => (x.waste = Math.round(10 * Number(n)))); return null; }, { inputmode: 'decimal' }),
      ] : []),
      ...(kind === 'goods' ? [this.field(`pack-${id}`, '한 봉에 든 개수', item && item.pack > 1 ? String(item.pack) : '', (v) => { const n = v ? this.whole(v) : 1; if (!n) return BAD.some; put((x) => (x.pack = n)); return null; }, { inputmode: 'numeric' })] : []),
      this.field(`price-${id}`, kind === 'edge' ? '한 롤 값' : kind === 'goods' && item && item.pack > 1 ? '한 봉 값' : kind === 'board' ? '한 장 값' : '한 개 값', price && priceTyped(price, this.lang), (v) => { const p = v ? readPrice(v, this.comma) : ''; if (p === null) return BAD.price; put((x) => (x.price = p)); return null; }, { inputmode: 'decimal' }));
  }

  // ───────────────────────── 산 것 ─────────────────────────

  private coming(book: Stock, mine: readonly string[]): HTMLElement[] {
    const l = book.moves.filter((m) => m.wait && !m.undone && m.why === 'buy');
    if (!l.length) return [];
    return [h('h4', { class: 'nest-head', 'data-stock': 'coming', tabindex: '-1' }, '샀고 아직 오지 않은 것'), h('ul', { class: 'nest-lots' }, ...l.map((m) => {
      const say = this.moved(book, m);
      return h('li', {}, h('span', SKIP, ...mixNodes(joinMixed([[F(say)], ...(m.site && !mine.includes(m.site) ? [[F(m.site)]] : []), [F(m.day)]]))), h('div', { class: 'file-acts' }, this.btn(`came-${m.id}`, '들어옴', () => { this.edit((b) => arrive(b, m.id)); this.done(['가진 것에 더했습니다.'], 'fold-book'); }, [F(say)]), this.btn(`unbuy-${m.id}`, '산 것 되돌리기', () => this.back(m.id), [F(say)])));
    }))];
  }
  /** 들고난 줄의 글: 「자작합판 · 두께 18 mm −1장」 */
  private moved(book: Stock, m: Move): string {
    const at = new Map(book.items.map((x) => [x.id, x]));
    return m.lines.map(([id, n]) => { const x = at.get(id); return x ? `${mixText(this.say(x))} ${n < 0 ? '−' : '+'}${mixText(this.count(x.kind, Math.abs(n)))}` : ''; }).filter(Boolean).join(', ') || uiText('장부는 그대로');
  }

  // ───────────────────────── 발주서 ─────────────────────────

  private orders(lines: readonly Line[]): HTMLElement[] {
    const shops = this.shops(lines);
    if (!shops.length) return [];
    const { book } = this;
    const due = h('input', { type: 'date', class: 'nest-input', 'data-stock': 'due', value: this.due });
    due.addEventListener('change', () => (this.due = due.value));
    const paper = h('select', { class: 'nest-input', 'data-stock': 'paper' }, ...Object.entries(PAPERS).map(([value, [, , name]]) => h('option', { value }, name)));
    paper.value = this.paper;
    paper.addEventListener('change', () => savePaper(this.d.units, (this.paper = paper.value)));
    const priced = h('input', { type: 'checkbox', 'data-stock': 'priced' });
    priced.checked = this.priced;
    priced.addEventListener('change', () => (this.priced = priced.checked));
    return [this.fold('order', '발주서 만들기', (el) => el.append(
      hint('사는 곳마다 한 장입니다. 앱이 보내지는 않으니 인쇄하거나 파일로 저장해 보내세요.'),
      h('div', { class: 'nest-fields' },
        this.field('me', '보내는 이', book.me, (v) => { this.edit((b) => (b.me = v)); return null; }),
        ...shops.flatMap(([shop], i) => (shop ? [this.field(`to-${i}`, mix`받는 사람: ${F(shop)}`, book.shops.get(shop) ?? '', (v) => { this.edit((b) => (v ? b.shops.set(shop, v) : b.shops.delete(shop))); return null; })] : [])),
        h('label', { class: 'nest-field' }, h('span', {}, '받을 날'), due),
        h('label', { class: 'nest-field' }, h('span', {}, '종이'), paper)),
      h('label', { class: 'prow opt' }, priced, h('span', { class: 'name' }, '값도 적기')),
      h('div', { class: 'file-acts' }, this.btn('print', '발주서 인쇄', () => this.print()), this.btn('xlsx', '엑셀 파일로 저장', () => void this.saveXlsx()), this.btn('csv', '살 것 CSV 받기', () => { const name = this.file('-purchase.csv'); save(this.csv(), name); this.host.track('csv'); this.done([F(name)], 'csv'); }))))];
  }
  private file(tail: string): string {
    return nameOf(`${this.host.site(this.book).name}.skp`, tail);
  }
  private now(): { book: Stock; got: Gathered; lines: Line[]; shops: [string, Line[]][] } {
    const { book } = this;
    const got = this.host.gather(this.host.site(book).name);
    const lines = this.lines(book, got);
    return { book, got, lines, shops: this.shops(lines) };
  }
  /** 발주서 한 줄의 칸: 품번 · 재료 · 크기 · 수량 · 단위 */
  private cells(book: Stock, x: Line): { code: string; name: string; size: string; n: number; per: string } {
    const need = x.needs[0]!;
    const stuff = x.item ?? stuffOf(book, need);
    return { code: x.item?.code ?? '', name: stuff.name || uiText('재질 없음'), size: mixText(joinMixed(this.size({ ...stuff, size: x.item?.size ?? need.size }))), n: x.units ?? Number((x.short / (this.inch ? 304.8 : 1000)).toFixed(2)), per: mixText(this.per(x)) };
  }
  private print(): void {
    const { book, shops, got } = this.now();
    const [w, tall] = PAPERS[this.paper]!;
    const { currency } = loadBook(safeStorage());
    const td = (s: string, cls = ''): HTMLElement => h('td', cls ? { class: cls } : {}, s);
    const says = (name: string, v: string): HTMLElement | null => (v ? h('p', {}, h('b', {}, uiText(name)), ' ', ...mixNodes([F(v)])) : null);
    const pages = shops.map(([shop, l]) => h('section', { class: 'print-list print-table print-order' },
      h('h1', {}, uiText('발주서')),
      says('받는 사람', book.shops.get(shop) || shop), says('보내는 이', book.me), says('현장', this.host.site(book).name), says('날짜', new Date().toLocaleDateString(this.lang)), says('받을 날', this.due && new Date(`${this.due}T00:00`).toLocaleDateString(this.lang)),
      h('table', {}, h('thead', {}, h('tr', {}, ...['품번', '이름', '크기', '수량', '단위', ...(this.priced ? ['하나의 값', '금액'] : [])].map((s) => h('th', {}, uiText(s))))), h('tbody', {}, ...l.map((x) => { const c = this.cells(book, x); return h('tr', {}, td(c.code, 'is-name'), h('td', { class: 'is-name' }, ...mixNodes([F(c.name)])), td(c.size, 'is-name'), td(num(c.n, 2, this.comma)), td(c.per), ...(this.priced ? [td(x.price && x.units !== null ? priceTyped(x.price, this.lang) : ''), td(x.amount === null ? uiText('값 없음') : this.money(x.amount))] : [])); }))),
      this.priced ? h('p', {}, ...mixNodes(this.sum(l)), currency ? ` (${currency})` : '') : null,
      l.some((x) => x.units === null) ? h('p', {}, uiText('단위가 길이인 줄은 롤의 길이를 몰라 드는 길이로 적었습니다.')) : null,
      shop ? null : h('p', {}, uiText('사는 곳을 정하지 않음')),
      got.missing.length ? h('p', {}, ...mixNodes(joinMixed([['아직 세지 않은 것'], ...got.missing]))) : null));
    printPages(h('div', { class: 'print-sheet print-costs print-orders', 'aria-hidden': 'true', ...SKIP, translate: 'no' }, h('style', {}, `@page{size:${w}mm ${tall}mm;margin:${MARGIN}mm}`), ...pages));
  }
  csv(): string {
    const { book, shops, got } = this.now();
    const { comma } = this;
    const { currency } = loadBook(safeStorage());
    const sites = [...new Set(shops.flatMap(([, l]) => l.flatMap((x) => this.shares(x).map(([k]) => k))))].sort((a, b) => a.length - b.length || (a < b ? -1 : a > b ? 1 : 0));
    const n = (x: Line, v: number): string => (x.kind === 'edge' ? num(v / (this.inch ? 304.8 : 1000), 2, comma) : String(v));
    const heads = ['사는 곳', '품번', '갈래', '이름', '크기', '드는 것', '이미 쓴 것', '가진 것', '오는 것', '다른 현장의 몫', '모자라는 것', '세는 단위', '살 것', '단위', '올림으로 남는 것', '하나의 값', '금액', '통화'];
    return table([...heads, ...sites.map((raw) => ({ raw }))], [
      ...got.missing.map((m) => [text(''), text(''), text(uiText('아직 세지 않은 것')), text(mixText(m)), ...Array<string>(heads.length - 4 + sites.length).fill('')]),
      ...shops.flatMap(([shop, l]) => l.map((x) => {
        const c = this.cells(book, x);
        const by = new Map(this.shares(x));
        const per = x.kind === 'edge' ? (this.inch ? 'ft' : 'm') : uiText(x.kind === 'board' ? '장' : '개');
        return [text(shop), text(c.code), text(uiText(NAMES[x.kind])), text(c.name), text(c.size), n(x, x.total), n(x, x.used), n(x, x.have), n(x, x.wait), n(x, x.held), n(x, x.short), text(per), num(c.n, 2, comma), text(c.per), n(x, x.over), x.price && x.units !== null ? priceCell(x.price, comma) : '', x.amount === null ? '' : amountCell(x.amount, currency, comma), text(currency), ...sites.map((k) => (by.has(k) ? text(mixText(by.get(k)!)) : ''))];
      })),
    ], comma);
  }
  /** 사는 곳마다 시트 하나 */
  sheets(): { name: string; rows: XlsxCell[][] }[] {
    const { book, shops, got } = this.now();
    const { currency } = loadBook(safeStorage());
    const digits = (v: bigint): number => Number(amountCell(v, currency, false));
    return shops.map(([shop, l]) => ({ name: shop || uiText('사는 곳을 정하지 않음'), rows: [
      ...([['받는 사람', book.shops.get(shop) || shop], ['보내는 이', book.me], ['현장', this.host.site(book).name], ['받을 날', this.due]] as const).flatMap(([k, v]): XlsxCell[][] => (v ? [[uiText(k), v]] : [])),
      ['품번', '이름', '크기', '수량', '단위', ...(this.priced ? ['하나의 값', '금액', '통화'] : [])].map(uiText),
      ...l.map((x): XlsxCell[] => { const c = this.cells(book, x); return [c.code, c.name, c.size, c.n, c.per, ...(this.priced ? [x.price && x.units !== null ? Number(x.price) : '', x.amount === null ? '' : digits(x.amount), currency] : [])]; }),
      ...got.missing.map((m): XlsxCell[] => [uiText('아직 세지 않은 것'), mixText(m)]),
    ] }));
  }
  private async saveXlsx(): Promise<void> {
    if (this.busy) return;
    this.busy = true;
    const name = this.file('-purchase.xlsx');
    try {
      downloadBlob(await xlsx(this.sheets()), name);
      this.host.track('csv');
      this.done([F(name)], 'xlsx');
    } catch (e) {
      console.error(e);
      this.fail(['엑셀 파일을 만들지 못했습니다.'], 'xlsx');
    } finally {
      this.busy = false;
    }
  }

  // ───────────────────────── 장부 ─────────────────────────

  private ledger(el: HTMLElement, book: Stock): void {
    const now = amounts(book);
    const held = new Map<number, number>();
    for (const l of book.holds.values()) for (const [id, n] of l) held.set(id, (held.get(id) ?? 0) + n);
    el.append(hint('이름과 두께가 같은 재질은 저절로 잇고, 이름이 다르면 살 것의 줄에서 고릅니다. 원판의 앞의 수가 결 방향입니다.'));
    for (const kind of KINDS) {
      const l = book.items.filter((x) => x.kind === kind).sort((a, b) => nameOrder(a.name, b.name) || +!!a.off - +!!b.off || b.size.reduce((s, v) => s * v, 1) - a.size.reduce((s, v) => s * v, 1));
      if (!l.length) continue;
      const ul = h('ul', { class: 'cost-list' });
      const add = (k: number): HTMLElement => {
        const x = l[k]!;
        const { have, wait } = now.get(x.id)!;
        const li = h('li', { class: 'stock-line' },
          h('p', { class: 'cost-name', ...SKIP }, ...mixNodes(this.say(x))),
          h('p', { class: 'hint', ...SKIP }, ...mixNodes(joinMixed([mix`가진 것 ${F(mixText(this.count(kind, have)))}`, ...(wait ? [mix`오는 것 ${F(mixText(this.count(kind, wait)))}`] : []), ...(held.get(x.id) ? [mix`현장들이 잡아 둔 몫 ${F(mixText(this.count(kind, held.get(x.id)!)))}`] : []), ...(x.shop ? [[F(x.shop)]] : [])]))),
          this.fold(`item-${x.id}`, '고치기', (own) => this.item(own, x, have, wait)));
        ul.append(li);
        return li;
      };
      const to = Math.min(this.pages[kind] ?? LINES, l.length);
      for (let k = 0; k < to; k++) add(k);
      const more = moreBtn(l.length, to, LINES, (from, end) => {
        this.pages[kind] = end;
        const first = add(from);
        for (let k = from + 1; k < end; k++) add(k);
        return first.querySelector('summary')!;
      });
      el.append(h('h4', { class: 'nest-head' }, NAMES[kind]), ul, ...(more ? [more] : []));
    }
    if (!book.items.length) el.append(hint('아직 적은 재료가 없습니다.'));
    el.append(...this.adder(), ...this.files(book));
  }
  private item(el: HTMLElement, x: Item, have: number, wait: number): void {
    const put = (f: (y: Item) => void): void => this.edit((b) => { const y = b.items.find((z) => z.id === x.id); if (y) f(y); });
    const run = this.inch ? 'ft' : 'm';
    const how = h('select', { class: 'nest-input', 'data-stock': `why-${x.id}` }, ...HAND.map(([value, name]) => h('option', { value }, name)));
    how.value = this.hand;
    how.addEventListener('change', () => { const why = HAND.find(([v]) => v === how.value); if (why) [this.hand] = why; });
    const many = this.plain(`many-${x.id}`, '', { inputmode: 'decimal', maxlength: '12' });
    el.append(
      h('div', { class: 'nest-fields' },
        this.field(`have-${x.id}`, x.kind === 'edge' ? `세어 본 길이(${run})` : '세어 본 수', x.kind === 'edge' ? this.runText(have) : String(have), (v) => { const n = this.amount(x.kind, v); if (n === null) return x.kind === 'edge' ? BAD.long : BAD.count; this.edit((b) => { countTo(b, x.id, n, today()); }); return null; }, { inputmode: 'decimal' }),
        this.field(`called-${x.id}`, '재료의 이름', x.name, (v) => { if (!v) return BAD.name; this.edit((b) => rename(b, x, { name: v, dims: x.dims })); return null; })),
      ...(x.off ? [] : [this.fields(`i${x.id}`, { kind: x.kind, item: x, price: x.price }, put)]),
      h('div', { class: 'nest-fields' }, h('label', { class: 'nest-field' }, h('span', {}, '들어오고 나간 것'), how), h('label', { class: 'nest-field' }, h('span', {}, x.kind === 'edge' ? `길이(${run})` : '개수'), many)),
      h('div', { class: 'file-acts' }, this.btn(`log-${x.id}`, '줄 적기', () => {
        const n = this.amount(x.kind, many.value);
        const why = this.hand;
        if (!n) return this.refuse(`many-${x.id}`, many.value, x.kind === 'edge' ? BAD.long : BAD.some);
        let ok = false;
        this.edit((b) => { ok = !!record(b, { day: today(), why, site: '', lines: [[x.id, why === 'buy' ? n : -n]] }); });
        if (ok) this.done(['장부에 적었습니다. 「들어오고 나간 것」에서 되돌릴 수 있습니다.'], `fold-item-${x.id}`);
        else this.refuse(`many-${x.id}`, many.value, BAD.more);
      }, this.say(x)), ...(have || wait ? [] : [this.btn(`del-${x.id}`, '장부에서 지우기', () => { this.edit((b) => { dropItem(b, x.id); }, true); this.done(['장부에서 지웠습니다.'], 'undo'); }, this.say(x))])),
    );
  }
  /** 손으로 더하기 */
  private adder(): HTMLElement[] {
    const { adding } = this;
    const [dims, size] = SHAPE[adding.kind];
    const unit = this.inch ? 'in' : 'mm';
    const kind = h('select', { class: 'nest-input', 'data-stock': 'add-kind' }, ...KINDS.map((k) => h('option', { value: k }, NAMES[k])));
    kind.value = adding.kind;
    kind.addEventListener('change', () => { const k = KINDS.find((y) => y === kind.value); if (k) Object.assign(adding, { kind: k, off: false }); this.done([], 'add-kind'); });
    const box = (id: string, name: string): [HTMLElement, HTMLInputElement] => { const x = h('input', { type: 'text', class: 'nest-input', 'data-stock': `add-${id}`, autocomplete: 'off', spellcheck: 'false', maxlength: '200' }); x.value = adding.typed[id] ?? ''; x.addEventListener('input', () => (adding.typed[id] = x.value)); return [h('label', { class: 'nest-field' }, h('span', {}, name), x), x]; };
    const name = box('name', '재료의 이름');
    const d = (adding.kind === 'board' || adding.kind === 'edge' ? [`두께(${unit})`] : [`큰 변(${unit})`, `작은 변(${unit})`]).slice(0, dims).map((s, i) => box(`dim-${i}`, s));
    const s = (adding.kind === 'board' ? [`길이(${unit}, 결 방향)`, `폭(${unit})`] : [`길이(${unit})`]).slice(0, size).map((x, i) => box(`size-${i}`, x));
    const have = box('have', adding.kind === 'edge' ? `가진 것(${this.inch ? 'ft' : 'm'})` : '가진 것');
    const off = h('input', { type: 'checkbox', 'data-stock': 'add-off' });
    off.checked = adding.off;
    off.addEventListener('change', () => (adding.off = off.checked));
    const go = this.btn('add', '장부에 더하기', () => {
      const wrong = (x: HTMLInputElement, why: string): void => {
        // 친 것을 잃지 않게 다시 그리지 않는다
        const error = this.body!.querySelector<HTMLElement>(`#${this.host.id}-error`)!;
        error.replaceChildren(uiText(why));
        error.hidden = false;
        x.setAttribute('aria-invalid', 'true');
        x.setAttribute('aria-describedby', error.id);
        x.focus({ preventScroll: true });
        x.scrollIntoView?.({ block: 'nearest' });
      };
      if (!name[1].value.trim()) return wrong(name[1], BAD.name);
      const mm: number[] = [];
      for (const [, x] of [...d, ...s]) {
        const v = adding.kind === 'edge' && !x.value.trim() ? 0 : nestLength(adding.kind === 'edge' ? 'kerf' : 'length', x.value, unit, this.comma);
        if (v === null) return wrong(x, BAD.long);
        mm.push(v);
      }
      const n = have[1].value.trim() ? this.amount(adding.kind, have[1].value) : 0;
      if (n === null) return wrong(have[1], BAD.count);
      const across = adding.kind === 'bar' ? mm.slice(0, dims).sort((a, b) => b - a) : mm.slice(0, dims);
      this.edit((b) => { const x = ensure(b, { kind: adding.kind, name: name[1].value.trim(), dims: across, size: mm.slice(dims), ...(adding.off && size ? { off: true } : {}) }); if (n) record(b, { day: today(), why: 'count', site: '', lines: [[x.id, n]] }); });
      adding.typed = {};
      this.done(['장부에 더했습니다.'], 'add-name');
    });
    return [h('fieldset', { class: 'nest-lot' }, h('legend', {}, '재료 더하기'), h('div', { class: 'nest-fields' }, h('label', { class: 'nest-field' }, h('span', {}, '갈래'), kind), ...[name, ...d, ...s, have].map(([x]) => x)), size ? h('label', { class: 'prow opt' }, off, h('span', { class: 'name' }, '남은 토막')) : null, h('div', { class: 'file-acts' }, go))];
  }

  private files(book: Stock): HTMLElement[] {
    const into = this.btn('in', '장부 CSV로 넣기…', () => pickSkp(into, (f) => void this.take(f), '.csv,.txt,.xlsx,text/csv'));
    const open = this.btn('open', '장부 열기…', () => pickSkp(open, (f) => void this.open(f), '.json,application/json'));
    return [
      hint('여러 재료를 한 번에 넣으려면 장부 CSV를 받아 표 프로그램에서 고친 뒤 넣으세요. 표에 없는 재료는 그대로 둡니다. 다른 기기로 옮기려면 장부를 저장해 거기서 여세요.'),
      h('div', { class: 'file-acts' },
        this.btn('out', '장부 CSV 받기', () => { const name = 'opencad-stock.csv'; save(this.ledgerCsv(), name); this.host.track('csv'); this.done([F(name)], 'out'); }), into,
        this.btn('save', '장부 저장', () => { const name = 'opencad-stock.json'; downloadBlob(new Blob([stockFile(book)], { type: 'application/json' }), name); this.done([F(name)], 'save'); }), open,
        ...(this.before ? [this.btn('undo', '되돌리기', () => { const was = readStockFile(this.before!); if (was) this.edit((b) => { Object.assign(b, was); }); this.before = null; this.done(['되돌렸습니다'], 'fold-book'); })] : [])),
    ];
  }
  ledgerCsv(): string {
    const { book, comma } = this;
    const now = amounts(book);
    const unit = this.inch ? 'in' : 'mm';
    const run = this.inch ? 'ft' : 'm';
    const len = (mm: number | undefined): string => (mm === undefined || !mm ? '' : num(mm / (this.inch ? 25.4 : 1), this.inch ? 4 : 2, comma));
    return table(HEADS, book.items.map((x) => {
      const { have } = now.get(x.id)!;
      const [thick, wide, long] = x.kind === 'board' ? [x.dims[0], x.size[1], x.size[0]] : x.kind === 'bar' ? [x.dims[1], x.dims[0], x.size[0]] : [x.dims[0]];
      return [text(uiText(NAMES[x.kind])), text(x.name), len(thick), len(wide), len(long), text(x.kind === 'goods' ? '' : unit), text(x.off ? uiText('남은 토막') : ''), x.kind === 'edge' ? this.runText(have) : String(have), text(x.kind === 'edge' ? run : uiText(x.kind === 'board' ? '장' : '개')), text(x.shop), text(x.code), x.kind === 'edge' ? (x.pack ? this.runText(x.pack) : '') : String(x.pack), x.waste ? num(x.waste / 10, 1, comma) : '', x.price && priceCell(x.price, comma)];
    }), comma);
  }
  /** 표를 읽어 넣는다. 읽지 못한 줄이 하나라도 있으면 아무것도 바꾸지 않고 몇째 줄인지 말한다 */
  private async take(file: File): Promise<void> {
    let l: Entry[] | string | number[];
    try {
      l = this.entries(new Uint8Array(await file.arrayBuffer()));
    } catch (e) {
      if (!(e instanceof Unread)) console.error(e);
      l = e instanceof Unread ? e.why : '파일을 읽지 못했습니다.';
    }
    if (typeof l === 'string') return this.fail([l], 'in');
    const own = l.filter((x): x is Entry => typeof x === 'object');
    if (own.length < l.length) return this.fail(mix`읽지 못한 줄이 있어 아무것도 바꾸지 않았습니다. 표의 줄 번호: ${F(l.slice(0, 20).join(', '))}`, 'in');
    let n = { fresh: 0, changed: 0 };
    this.edit((b) => { n = enter(b, own, today()); }, true);
    this.done([`새로 넣은 재료 ${fmtCount(n.fresh)}가지, 고친 재료 ${fmtCount(n.changed)}가지`], 'undo');
  }
  /** 표 → 넣을 재료들. 읽지 못한 줄이 있으면 그 번호들, 표가 아니면 까닭 */
  entries(b: Uint8Array): Entry[] | string | number[] {
    const zip = b[0] === 0x50 && b[1] === 0x4b;
    const bare = (s: string): string => s.replace(/^'(?=\s*[=+\-@＝＋－＠])/, '').trim();
    const is = (s: string | undefined, word: string): boolean => !!s && [word, uiText(word)].some((x) => x.toLowerCase() === s.toLowerCase());
    const [grid] = readTable(b, (g) => (g.rows[0]?.cells ?? []).filter((c) => HEADS.some((x) => is(c, x))).length);
    const [head, ...rows] = grid!.rows;
    const at = HEADS.map((x) => head!.cells.findIndex((c) => is(c, x)));
    if (at.slice(0, 2).some((i) => i < 0)) return '장부의 표가 아닙니다. 「장부 CSV 받기」로 받은 표의 첫 줄을 그대로 두고 고치세요.';
    const wrong: number[] = [];
    const out = rows.flatMap(({ at: line, cells }): Entry[] => {
      const c = at.map((i) => bare(cells[i] ?? ''));
      const [kind, name, thick, wide, long, unit, off, have, per, shop, code, pack, waste, price] = c as string[];
      const miss = (): Entry[] => { wrong.push(line + 1); return []; };
      const k = KINDS.find((x) => is(kind, NAMES[x]));
      const n = (s: string | undefined): number | null => { const v = s ? (readPrice(s, zip ? false : this.comma) ?? readPrice(s, zip ? this.comma : !this.comma)) : null; return v === null ? null : Number(v); };
      const mm = (s: string | undefined): number | null => { const v = n(s); return v === null ? null : Number((v * (/^in|["″]/i.test(unit ?? '') ? 25.4 : 1)).toFixed(4)); };
      if (!k || !name) return miss();
      const run = (s: string | undefined): number | null => { const v = n(s); return v === null ? null : Math.round(v * (/^ft/i.test(per || (this.inch ? 'ft' : 'm')) ? 304.8 : 1000)); };
      const [t, w, l] = [mm(thick), mm(wide), mm(long)];
      const dims = k === 'board' ? [t] : k === 'bar' ? [w, t].sort((a, b) => (b ?? 0) - (a ?? 0)) : k === 'edge' ? [t ?? 0] : [];
      const size = k === 'board' ? [l, w] : k === 'bar' ? [l] : [];
      if ([...dims, ...size].some((v) => v === null || (k !== 'edge' && !v)) || (k === 'edge' && thick && t === null)) return miss();
      const [count, packs, spare, money] = [k === 'edge' ? run(have) : n(have), k === 'edge' ? run(pack) : n(pack), n(waste), price ? (readPrice(price, zip ? false : this.comma) ?? readPrice(price, zip ? this.comma : !this.comma)) : ''];
      if ((have && (count === null || !Number.isInteger(count))) || (pack && (packs === null || !Number.isInteger(packs) || (k !== 'edge' && packs < 1))) || (waste && (spare === null || spare > 100)) || money === null) return miss();
      return [{ item: freshItem({ kind: k, name: name.slice(0, 200), dims: dims as number[], size: size as number[], ...(off && size.length ? { off: true } : {}) }), have: have ? count : null, set: { ...(shop ? { shop } : {}), ...(code ? { code } : {}), ...(pack && (k === 'edge' || k === 'goods') ? { pack: packs! } : {}), ...(waste && k === 'edge' ? { waste: Math.round(10 * spare!) } : {}), ...(money ? { price: money } : {}) } }];
    });
    if (wrong.length) return wrong;
    return out.length ? out : '넣을 재료가 없습니다.';
  }
  private async open(file: File): Promise<void> {
    const was = this.book;
    const got = readStockFile(await file.text().catch(() => ''));
    if (!got) return this.fail(['장부를 저장한 파일이 아닙니다. 바뀐 것은 없습니다.'], 'open');
    this.failed = !editStock(safeStorage(), (b) => { Object.assign(b, got); }, true);
    this.before = stockFile(was);
    this.done([`저장한 장부로 바꿨습니다. 재료 ${fmtCount(got.items.length)}가지`], 'undo');
  }

  // ───────────────────────── 들고난 줄 ─────────────────────────

  private history(el: HTMLElement, book: Stock): void {
    const l = [...book.moves].reverse();
    if (!l.length) {
      el.append(hint('아직 적은 줄이 없습니다.'));
      return;
    }
    const now = amounts(book);
    const ul = h('ul', { class: 'nest-lots stock-moves' });
    const add = (k: number): HTMLElement => {
      const m = l[k]!;
      const say = this.moved(book, m);
      const li = h('li', { ...(m.undone ? { class: 'is-undone' } : {}) }, h('span', SKIP, ...mixNodes(joinMixed([[F(m.day)], [SAID[m.why]], ...(m.site ? [[F(m.site)]] : []), ...(m.no ? [[`${m.no}번`]] : []), [F(say)], ...(m.wait && !m.undone ? [['오는 것']] : []), ...(m.undone ? [['되돌렸습니다']] : [])]))), ...(m.undone || !canUndo(book, m, now) ? [] : [this.btn(`undo-${m.id}`, '되돌리기', () => this.back(m.id), [F(say)])]));
      ul.append(li);
      return li;
    };
    const to = Math.min(this.shown, l.length);
    for (let k = 0; k < to; k++) add(k);
    el.append(hint('가진 것은 이 줄들을 모두 더한 것입니다. 되돌린 줄도 지우지 않고 남깁니다.'), ul);
    const more = moreBtn(l.length, to, LINES, (from, end) => {
      this.shown = end;
      const first = add(from);
      for (let k = from + 1; k < end; k++) add(k);
      return first.querySelector<HTMLElement>('button') ?? first;
    });
    if (more) el.append(more);
  }
}
type FileTextOf = ReturnType<typeof F>;
