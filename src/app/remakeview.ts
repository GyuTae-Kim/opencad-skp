/**
 * 621차: 「다시 만들기」(누를 때 받는 조각) — 작업장(shopview.ts)에서 고른 한 장을 어느 판에서 다시 켤지 고르고, 작업 종이 한 장을 뽑는다. 셈은 remakejob.ts, 종이는 remakepaper.ts다.
 * 전에는 찍힌 판 하나 때문에 도면을 다시 찾고, 남은 판에 들어가는지 눈으로 재고, 엣지와 구멍을 다시 옮겨 적었다.
 *
 * - 까닭은 사람이 고른다. 고르지 않으면 적지 않는다: 까닭마다의 수가 무엇을 고칠지 말해 준다
 * - 가장 알맞은 판을 먼저 고르되, 다른 판과 새 원판도 고를 수 있다. 고르지 않은 토막은 몇 장이 왜 빠졌는지 말한다
 * - 「이대로 다시 만들기」를 누르면 그 한 장의 표시를 처음으로 돌리고, 앞의 자리를 못 쓰는 자리로, 새 자리를 굳은 장으로 적는다. 작업장의 「되돌리기」로 함께 되돌아간다
 * - 622차: 각재는 「각재 자르기」의 원재에서 고른다. 여러 현장을 모은 목록(poolview.ts)에서도 연다: 철물과 3D는 저마다의 파일에 있어 보이지 않는다
 * - 이 판에 닿은 철물만 보이고, 함께 다시 살 것은 사람이 고른다: 옮겨 달 수 있는지는 파일에 없다
 */
import type { BarView } from './barview';
import type { SkpDoc } from './doc';
import { h } from './dom';
import type { DrawView } from './drawview';
import type { EdgeView } from './edgeview';
import { fileText as F, joinMixed, mix, type Mixed, nameText } from './filetext';
import { fmtCount, fmtNum } from './format';
import { Shapes } from './furniture';
import type { FurnView } from './furnview';
import type { GoodsView } from './goodsview';
import { mixNodes, mixText, uiText } from './i18n';
import { labelTexts } from './labelview';
import type { Laid, LaidSheet } from './laid';
import { moreBtn } from './more';
import { matchText, type NestView, sheetSvg } from './nestview';
import { kindName } from './owners';
import { hint } from './panel';
import { noText, noTextOf, twinNo } from './partno';
import { inked, put } from './platetext';
import type { PlateList, PlateLoop } from './protocol';
import { loadPaper } from './paperstore';
import { type Again, againKey, askWith, type Board, boardsFor, extrasOf, type Fit, fitsOf, FROMS, type OneBase, type Passed, REASONS, redoAt, relaid, seatIn } from './remakejob';
import { type Paper, printRemake } from './remakepaper';
import { spareName } from './spares';
import type { Redo } from './shopmarks';
import type { Need, Stock } from './stock';
import { plainUnit } from './units';
import { offcutsOf } from '../convert/nest';

const SKIP = { 'data-i18n-skip': '' };
/** 한 번에 보이는 판의 수 */
const LINES = 4;
/** 닿은 것으로 볼 틈(mm) */
const TOUCH = 2;

/** 작업장에 적을 것 */
export interface Made {
  keys: Again[];
  laid: Laid;
  redo: Redo[];
  said: Mixed;
  /** 622차: 각재다 */
  bar: boolean;
}
export interface RemakeHost {
  /** 철물 목록(받지 못했으면 null) */
  goods(): Promise<GoodsView | null>;
  /** 장부와 이 파일의 현장 이름, 그 재질을 장부에서 부르는 것 */
  stock(): Promise<{ book(): Stock; site(book: Stock): string; need(mats: readonly string[], thick: number, site: string): Pick<Need, 'kind' | 'name' | 'dims' | 'mark'>; bar(mats: readonly string[], dims: readonly number[], site: string): Pick<Need, 'kind' | 'name' | 'dims' | 'mark'> } | null>;
}
/** 여는 작업장이 넘기는 몫 */
export interface RemakeShop {
  /** 적는다. 적은 뒤의 기록과 배치를 다시 읽는다 */
  made(x: Made): void;
  back(): void;
}
interface Open {
  one: Again;
  shop: RemakeShop;
  base: OneBase | { why: string };
  why: number;
  day: string;
  at: number;
  shown: number;
  /** 무늬를 이은 짝까지 함께 */
  both: boolean;
  fits: Fit[];
  passed: Passed;
  /** 철물 목록과, 닿은 철물: 종류의 지문과 이름, 닿은 수, 고른 수(0이면 고르지 않음). 찾는 중이면 null */
  goods: GoodsView | null;
  iron: { key: string; name: Mixed; n: number; on: boolean; typed: string }[] | null;
  error: string;
  /** 적은 뒤 */
  done: readonly Redo[] | null;
}
const today = (): string => { const d = new Date(); return [d.getFullYear(), d.getMonth() + 1, d.getDate()].map((v) => String(v).padStart(2, '0')).join('-'); };

export class RemakeView {
  readonly el = h('div', { class: 'shop-redo' });
  private list!: PlateList;
  private shapes: readonly (readonly PlateLoop[])[] = [];
  private open: Open | null = null;
  private ledger: Awaited<ReturnType<RemakeHost['stock']>> = null;

  constructor(
    private readonly host: RemakeHost,
    private readonly d: SkpDoc,
    private readonly furn: Pick<FurnView, 'aparts' | 'marked' | 'owner' | 'pieces' | 'tagger' | 'units'>,
    private readonly nest: NestView,
    private readonly draws: Pick<DrawView, 'screen'>,
    private readonly edges: Pick<EdgeView, 'cut' | 'cutLoops' | 'chosen' | 'loops' | 'seen'>,
    private readonly bars: BarView | null = null,
  ) {}

  set(list: PlateList | null, shapes: readonly (readonly PlateLoop[])[] = []): void {
    if (list && list === this.list) return;
    if (list) this.list = list;
    this.shapes = shapes;
    this.open = null;
  }

  private get unit(): 'mm' | 'in' {
    return ['in', 'ft', 'yd'].includes(plainUnit(this.d.units).name) ? 'in' : 'mm';
  }
  /** 길이의 글. 재단 크기는 테이프의 두께까지라 한 자리 더 */
  private len(mm: number, digits = 1): string {
    const { per } = plainUnit(this.d.units);
    return fmtNum(mm / per, digits + Math.ceil(Math.log10(per)));
  }
  private area(l: readonly number[], digits = 1): string {
    return `${l.map((v) => this.len(v, digits)).join(' × ')} ${plainUnit(this.d.units).name}`;
  }
  private isBar({ row }: Again): boolean {
    return !!this.list.rows[row]!.bar;
  }
  private base(one: Again): OneBase | { why: string } {
    return this.isBar(one) ? this.bars!.oneOf(one.row) : this.nest.oneOf(one.row);
  }
  private title({ row, nth }: Again): Mixed {
    const r = this.list.rows[row]!;
    return joinMixed([mix`${F(noTextOf(this.list.rows, row))}번 ${fmtCount(nth + 1)}/${fmtCount(r.count)}`, [nameText(r.names[r.who?.[nth] ?? 0]!)]]);
  }

  // ───────────────────────── 열기 ─────────────────────────

  /** 그 한 장의 화면을 연다 */
  async start(one: Again, shop: RemakeShop): Promise<void> {
    this.ledger = null;
    const open: Open = (this.open = { one, shop, base: this.base(one), why: -1, day: today(), at: 0, shown: LINES, both: false, fits: [], passed: { thick: 0, spoken: 0, tight: 0, small: 0 }, goods: null, iron: null, error: '', done: null });
    this.choose();
    this.draw();
    try {
      const [ledger, goods] = await Promise.all([this.host.stock(), this.host.goods()]);
      await goods?.ready();
      if (this.open !== open) return;
      this.ledger = ledger;
      open.goods = goods?.known ? goods : null;
      open.iron = this.touching(open);
    } catch (e) {
      // 장부나 철물을 읽지 못해도 다시 만들 수 있다: 새 원판과 작업장의 남은 것으로
      console.error(e);
      if (this.open !== open) return;
      open.iron = [];
    }
    // 장부를 읽는 사이에 고른 판은 그대로 둔다
    const had = open.at ? open.fits[open.at]?.board : undefined;
    this.choose();
    const at = had ? open.fits.findIndex(({ board: b }) => b.from === had.from && b.length === had.length && b.width === had.width) : 0;
    open.at = Math.max(0, at);
    if (!open.done) this.draw();
  }
  /** 무늬를 이은 묶음과, 짝까지 함께 앉힐 덩이 */
  private pairs(open: Open): { ask: NonNullable<ReturnType<typeof askWith>>; block: ReturnType<NestView['room']> } | null {
    const ask = askWith(this.nest.asksNow(), open.one);
    return ask && { ask, block: this.nest.room(ask) };
  }
  private choose(): void {
    const open = this.open!;
    const { base } = open;
    if ('why' in base) return;
    const book = this.ledger?.book();
    const site = book && this.ledger!.site(book);
    const block = open.both ? this.pairs(open)?.block?.block : undefined;
    // 덩이는 결과 위아래가 정해져 있어 돌리지 않는다
    const want: OneBase = block ? { ...base, size: block.size, turn: false } : base;
    const { boards, passed } = boardsFor(want, book ? { stock: book, site: site!, need: base.bar ? this.ledger!.bar(base.mats, [base.thick, base.bar.side], site!) : this.ledger!.need(base.mats, base.thick, site!) } : null, this.unit);
    [open.fits, open.passed] = [fitsOf(boards, want.size, want.turn, this.unit), passed];
    open.at = Math.min(open.at, Math.max(0, open.fits.length - 1));
  }
  /** 다시 만들 판들: 짝까지 고르면 묶음의 모두 */
  private keys(open: Open): Again[] {
    const pair = open.both ? this.pairs(open) : null;
    return pair?.block ? pair.ask.pieces.map(({ row, nth }) => ({ row, nth })) : [open.one];
  }
  /** 그 판들에 닿은 철물 */
  private touching(open: Open): NonNullable<Open['iron']> {
    const { aparts } = this.furn;
    if (!open.goods) return [];
    const own = this.keys(open).flatMap(({ row, nth }) => { const k = aparts.findIndex((a) => a.row === row && a.nth === nth); return k < 0 ? [] : [k]; });
    // 이 판의 각으로 돌린 상자로 본다: 비스듬히 선 장에서는 바로 놓은 상자가 부풀어, 곁의 문에 단 것까지 닿아 보인다
    const shapes = new Shapes(this.d, aparts);
    const degs = new Map(own.map((k) => [k, shapes.tilt([k])]));
    const meets = (k: number, i: number, by: number): boolean => { const [a, b] = [shapes.box(k, by), shapes.box(i, by)]; return [0, 1, 2].every((c) => b[c]! <= a[c + 3]! + TOUCH && b[c + 3]! >= a[c]! - TOUCH); };
    return open.goods.loads().flatMap(({ key, name, items }) => {
      const n = items.filter((x) => own.some((k) => !x.own.includes(k) && x.own.some((i) => meets(k, i, 0) && meets(k, i, degs.get(k)!)))).length;
      return n ? [{ key, name, n, on: false, typed: String(n) }] : [];
    });
  }

  // ───────────────────────── 화면 ─────────────────────────

  private button(cls: string, id: string, label: string, run: () => void, more: Record<string, string | boolean | undefined> = {}): HTMLButtonElement {
    const b = h('button', { class: `shop-btn ${cls}`, type: 'button', 'data-redo': id, ...more }, label);
    b.addEventListener('click', run);
    return b;
  }
  private boardName({ from, at, length, width, n, part }: Board, bar: boolean): Mixed {
    const size = this.area(bar ? [length] : [length, width]);
    if (part) return joinMixed([[F(spareName({ no: part.no, units: part.unit === undefined ? undefined : [part.unit] }, 0))], [F(this.area(bar ? [part.size[0]!] : part.size.slice(0, 2)))], ...(Math.abs(part.size[0]! - length) + (bar ? 0 : Math.abs(part.size[1]! - width)) < 0.05 ? [] : [mix`쓸 수 있는 자리 ${F(size)}`]), ...(n > 1 ? [[bar ? `${fmtCount(n)}개 있음` : `${fmtCount(n)}장 있음`] as Mixed] : [])]);
    return joinMixed([[from === 'new' ? (bar ? '새 원재' : '새 원판') : from === 'desk' ? (bar ? `${at!.no}번 원재에 남은 것` : `${at!.no}번 장에 남은 것`) : from === 'book' ? '장부의 남은 토막' : '적어 둔 남은 토막'], [F(size)], ...(n > 1 ? [[bar ? `${fmtCount(n)}개 있음` : `${fmtCount(n)}장 있음`] as Mixed] : [])]);
  }
  /** 원재에서 자를 자리 */
  private span(x: number, dx: number): string {
    return `${this.len(x)}~${this.len(x + dx)} ${plainUnit(this.d.units).name}`;
  }
  /** 켜고 남는 것 */
  private restSaid({ seat }: Fit, bar: boolean): Mixed {
    if (bar) return seat.spare ? mix`남는 토막 ${F(this.area([seat.spare]))}` : ['다시 쓸 만큼 남는 것 없음'];
    const l = offcutsOf(seat, this.unit);
    return l.length ? mix`남는 토막 ${F(l.map((r) => this.area([r.length, r.width])).join(', '))}` : ['다시 쓸 만큼 남는 것 없음'];
  }
  private draw(): void {
    const { open, el } = this;
    if (!open) return;
    const had = el.contains(document.activeElement) ? (document.activeElement as HTMLElement).dataset.redo : undefined;
    const top = el.closest('.shop-body')?.scrollTop;
    el.replaceChildren(...(open.done ? this.finished(open, open.done) : this.asking(open)));
    const body = el.closest('.shop-body');
    if (body && top !== undefined) body.scrollTop = top;
    if (had !== undefined) (el.querySelector<HTMLElement>(`[data-redo="${had}"]`) ?? el.querySelector<HTMLElement>('h3'))?.focus({ preventScroll: true });
  }
  private head(open: Open): HTMLElement[] {
    return [
      h('div', { class: 'shop-acts' }, this.button('shop-list', 'back', '돌아가기', () => open.shop.back())),
      h('h3', { tabindex: '-1', ...SKIP }, ...mixNodes(mix`다시 만들기: ${F(mixText(this.title(open.one)))}`)),
    ];
  }
  private asking(open: Open): HTMLElement[] {
    const { base, one } = open;
    const r = this.list.rows[one.row]!;
    if ('why' in base) return [...this.head(open), h('p', { class: 'shop-note', role: 'alert' }, base.why), hint(r.bar ? '「각재 자르기」의 칸을 고친 뒤 다시 여세요.' : '「원판에 앉히기」의 칸을 고친 뒤 다시 여세요.')];
    const cut = this.edges.cut(one.row);
    const pair = this.pairs(open);
    const fit = open.fits[open.at];
    const chips = h('div', { class: 'shop-acts', role: 'group', 'aria-label': '까닭' }, ...REASONS.map((s, k) => this.button('shop-chip', `why-${k}`, s, () => { [open.why, open.error] = [k, '']; this.draw(); }, { 'aria-pressed': String(open.why === k) })));
    const day = h('input', { type: 'date', class: 'shop-input shop-day', id: 'redo-day', 'data-redo': 'day', max: '2199-12-31' });
    day.value = open.day;
    day.addEventListener('change', () => { open.day = day.value || today(); });
    const warns: Mixed[] = [
      ...(r.twin === undefined ? [] : [mix`${F(noText(twinNo(r)))}번과 거울 모양입니다. 왼쪽과 오른쪽이 바뀌지 않게 이 번호의 도면을 보고 만드세요.`]),
      ...(cut && 'why' in cut ? [['재단 크기를 셈하지 못해 마감 크기로 골랐습니다.'] as Mixed] : []),
      ...(pair ? [mix`${F(matchText({ name: pair.ask.name, k: this.spotIn(pair.ask, one), n: pair.ask.all ?? pair.ask.pieces.length }))}: 이 판만 다시 만들면 무늬가 이어지지 않습니다.`] : []),
    ];
    const both = h('input', { type: 'checkbox', 'data-redo': 'both' });
    both.checked = open.both;
    both.addEventListener('change', () => { [open.both, open.at] = [both.checked, 0]; if (open.iron) open.iron = this.touching(open); this.choose(); this.draw(); });
    return [
      ...this.head(open),
      h('p', SKIP, ...mixNodes(joinMixed([[cut && !('why' in cut) ? `재단 ${this.area([...cut.size, r.size[2]], 2)}` : this.area(r.size)], ...(cut && !('why' in cut) ? [[`마감 ${this.area(r.size)}`] as Mixed] : []), ...this.where(one)]))),
      ...(warns.length ? [h('div', { class: 'shop-warn', role: 'note' }, ...warns.map((m) => h('p', SKIP, ...mixNodes(m))))] : []),
      ...(pair ? [h('label', { class: 'prow opt redo-both' }, both, h('span', { class: 'name', ...SKIP }, ...mixNodes(pair.block ? mix`짝까지 ${fmtCount(pair.ask.pieces.length)}장을 함께 다시 만들기` : ['짝은 함께 앉힐 수 없습니다. 하나씩 다시 만드세요.'])))] : []),
      h('h4', {}, '까닭'), chips,
      h('h4', {}, this.isBar(one) ? '어디에서 자를까요' : '어디에서 켤까요'),
      ...this.boards(open),
      ...(fit ? [this.picture(open, fit)] : []),
      ...this.edgeLines(this.keys(open)),
      ...this.irons(open),
      h('label', { class: 'redo-day', for: 'redo-day' }, h('span', {}, '날짜'), day),
      h('p', { class: 'nest-error', id: 'redo-error', role: 'alert', hidden: !open.error }, open.error),
      ...(fit ? [this.button('shop-one-go', 'go', '이대로 다시 만들기', () => this.go(open))] : []),
      hint(this.isBar(one) ? '누르면 이 한 개의 표시가 처음부터가 되고, 앞의 자리는 못 쓰는 자리로 남습니다. 새 자리는 굳은 원재에 들어 재료비와 공정 시간, 장부가 함께 셉니다. 「되돌리기」로 되돌립니다.' : '누르면 이 한 장의 표시가 처음부터가 되고, 앞의 자리는 못 쓰는 자리로 남습니다. 새 자리는 굳은 장으로 배치에 들어 재료비와 공정 시간, 장부가 함께 셉니다. 「되돌리기」로 되돌립니다.'),
    ];
  }
  private spotIn(ask: { pieces: readonly { row: number; nth: number; no?: number }[] }, { row, nth }: Again): number {
    const k = ask.pieces.findIndex((p) => p.row === row && p.nth === nth);
    return ask.pieces[k]?.no ?? k + 1;
  }
  private where({ row, nth }: Again): Mixed[] {
    const u = this.furn.owner(row, nth);
    return u ? [kindName([u])] : [];
  }
  private boards(open: Open): HTMLElement[] {
    const { fits, passed } = open;
    const bar = this.isBar(open.one);
    const best = fits[0]?.board.from !== 'new';
    const ul = h('ul', { class: 'shop-loads' });
    const add = (k: number): HTMLElement => {
      const fit = fits[k]!;
      const b = this.button('shop-piece', `board-${k}`, '', () => { open.at = k; this.draw(); }, { 'aria-pressed': String(open.at === k) });
      b.append(h('b', {}, fmtCount(k + 1)), h('span', {}, h('span', SKIP, ...mixNodes(this.boardName(fit.board, bar))), h('small', SKIP, ...mixNodes(joinMixed([...(k === 0 && best ? [['드는 것 가운데 가장 작음'] as Mixed] : []), ...(fit.seat.turned ? [['돌려 놓음'] as Mixed] : []), this.restSaid(fit, bar)])))));
      ul.append(h('li', {}, b));
      return b;
    };
    const to = Math.min(open.shown, fits.length);
    for (let k = 0; k < to; k++) add(k);
    // 새 원판은 끝에 있어도 늘 보인다
    if (to < fits.length) add(fits.length - 1);
    const more = moreBtn(Math.max(0, fits.length - 1), Math.min(to, fits.length - 1), LINES, (_, end) => { open.shown = end; this.draw(); return this.el.querySelector<HTMLElement>(`[data-redo="board-${Math.min(end, fits.length) - 1}"]`)!; });
    const out: string[] = [
      ...(passed.spoken ? [bar ? `다른 데 쓰기로 한 토막 ${fmtCount(passed.spoken)}개` : `다른 데 쓰기로 한 토막 ${fmtCount(passed.spoken)}장`] : []),
      ...(passed.thick ? [bar ? `이름이 같고 폭이나 두께가 다른 토막 ${fmtCount(passed.thick)}개` : `이름이 같고 두께가 다른 토막 ${fmtCount(passed.thick)}장`] : []),
      ...(passed.tight ? [`가장자리 여유를 빼면 모자라는 토막 ${fmtCount(passed.tight)}장`] : []),
      ...(passed.small ? [bar ? `짧은 토막 ${fmtCount(passed.small)}개` : `작거나 결이 맞지 않는 토막 ${fmtCount(passed.small)}장`] : []),
    ];
    return [
      ...(fits.length ? [ul] : [h('p', { class: 'shop-note', role: 'alert' }, bar ? '새 원재에서도 나오지 않는 길이입니다. 「각재 자르기」의 원재 길이를 확인하세요.' : '새 원판에도 들지 않는 크기입니다. 「원판에 앉히기」의 원판 크기를 확인하세요.')]),
      ...(more && to < fits.length - 1 ? [more] : []),
      ...(out.length ? [h('p', { class: 'hint', ...SKIP }, ...mixNodes(mix`뺀 토막: ${F(out.map(uiText).join(', '))}`))] : []),
      ...(fits.some((x) => x.board.part) ? [hint('남은 부품은 설계가 바뀌어 쓰지 않는, 이미 자른 부품입니다. 이미 붙였거나 버린 것이면 고르지 마세요.')] : []),
      ...(best ? [hint('토막은 켜기 전에 재질과 크기, 결, 찍힌 데를 눈으로 보세요.')] : []),
    ];
  }
  private made(open: Open, fit: Fit): ReturnType<typeof relaid> & { keys: Again[] } {
    const keys = this.keys(open);
    return { ...relaid(open.base as OneBase, fit, keys, this.furn.pieces(), (open.both && this.pairs(open)?.block?.block) || null), keys };
  }
  private picture(open: Open, fit: Fit): HTMLElement {
    const { laid, no, keys } = this.made(open, fit);
    const bar = this.isBar(open.one);
    const el = h('div', { class: 'shop-sheet nest-sheets redo-pic', 'aria-hidden': 'true' });
    el.innerHTML = this.svg((bar ? laid.bars! : laid.sheets).find((x) => x.no === no)!, new Set(keys.map(againKey)), bar);
    return el;
  }
  /** 장 하나의 그림. own: 다시 만들 것 */
  private svg(x: LaidSheet, own: ReadonlySet<string>, bar: boolean): string {
    const { rows } = this.list;
    const pieces = this.furn.pieces();
    if (bar) return this.bars!.picOf(x, new Set([...own].map((key) => { const [row, nth] = key.split(' ').map(Number) as [number, number]; return pieces.id(row, nth).at; })), uiText('다시'));
    const at = new Map(rows.flatMap(({ count }, row) => Array.from({ length: count }, (_, nth) => [pieces.id(row, nth).at, { row, nth }] as const)));
    const { length, width } = x.scrap ?? x.board;
    const on = x.spots.flatMap((s) => { const p = s.gone ? undefined : at.get(s.at); return p ? [{ row: p.row, x: s.x, y: s.y, dx: s.dx, dy: s.dy, turned: !!s.turned, mine: own.has(againKey(p)) }] : []; });
    const used = x.spots.filter((s) => s.gone !== 'free' && (s.gone || !at.has(s.at)));
    const again = uiText('다시');
    return sheetSvg({ pieces: on, cuts: x.cuts, area: 0, rest: [], ...(x.scrap ? { scrap: x.scrap } : {}), laid: { board: x.board, over: new Set(), used, free: [] } }, length, width, offcutsOf({ rest: x.rest }, this.unit).map((r) => ({ ...r, text: [r.length, r.width].map((v) => this.len(v)).join(' × ') })), null, (p) => ((p as (typeof on)[number]).mine ? again : ''), (row) => noTextOf(rows, row));
  }
  /** 엣지로 고른 재질마다의 길이 */
  private edgesOf(keys: readonly Again[]): Mixed[] {
    const pieces = this.furn.pieces();
    const { edge } = extrasOf(keys.map(({ row, nth }): Redo => ({ at: pieces.id(row, nth).at, path: '', no: 1, nth: 1, why: 0, day: '', t: 0, sheet: 0, from: 1 })), pieces, this.edges.seen(this.list), this.edges);
    const { name, per } = this.run;
    return [...edge].map(([mat, mm]) => joinMixed([[nameText(mat)], [`${fmtNum(mm / per, 2)} ${name}`]]));
  }
  private get run(): { name: string; per: number } {
    return this.unit === 'in' ? { name: 'ft', per: 304.8 } : { name: 'm', per: 1000 };
  }
  private edgeLines(keys: readonly Again[]): HTMLElement[] {
    const l = this.edgesOf(keys);
    return l.length ? [h('h4', {}, '다시 붙일 엣지'), h('ul', { class: 'nest-lots', ...SKIP }, ...l.map((m) => h('li', {}, ...mixNodes(m))))] : [];
  }
  private irons(open: Open): HTMLElement[] {
    const { iron } = open;
    if (!iron) return [h('p', { class: 'hint', role: 'status' }, '이 부품에 닿은 철물을 찾는 중…')];
    if (!iron.length) return [];
    return [
      h('h4', {}, '함께 다시 살 철물'),
      h('ul', { class: 'redo-goods' }, ...iron.map((x, k) => {
        const [on, n] = [h('input', { type: 'checkbox', 'data-redo': `iron-${k}` }), h('input', { type: 'text', inputmode: 'numeric', class: 'nest-input', 'data-redo': `iron-n-${k}`, maxlength: 4, autocomplete: 'off', 'aria-label': '다시 살 수' })];
        [on.checked, n.value, n.disabled] = [x.on, x.typed, !x.on];
        on.addEventListener('change', () => { x.on = on.checked; n.disabled = !x.on; });
        n.addEventListener('input', () => { x.typed = n.value; });
        return h('li', {}, h('label', { class: 'prow opt' }, on, h('span', { class: 'name', ...SKIP }, ...mixNodes(x.name))), n);
      })),
      hint('이 부품에 닿은 것만 보입니다. 옮겨 달 수 없는 것만 고르세요.'),
    ];
  }

  // ───────────────────────── 적기 ─────────────────────────

  private wrong(open: Open, why: string, id: string): void {
    open.error = why;
    this.draw();
    const to = this.el.querySelector<HTMLElement>(`[data-redo="${id}"]`);
    to?.setAttribute('aria-describedby', 'redo-error');
    to?.focus({ preventScroll: true });
    to?.scrollIntoView?.({ block: 'nearest' });
  }
  private go(open: Open): void {
    // 화면을 편 사이에 되돌렸거나 다른 창에서 다시 앉혔을 수 있다: 지금 배치로 다시 고르고, 고른 판이 그대로일 때만 적는다
    const was = open.fits[open.at]!.board;
    open.base = this.base(open.one);
    const bar = this.isBar(open.one);
    if ('why' in open.base) return this.draw();
    this.choose();
    open.at = open.fits.findIndex(({ board: b }) => b.from === was.from && b.length === was.length && b.width === was.width && b.at?.no === was.at?.no && b.at?.rest === was.at?.rest && b.part?.no === was.part?.no);
    if (open.at < 0) {
      open.at = 0;
      return this.wrong(open, '그사이 배치가 달라져 고른 판을 쓸 수 없습니다. 다시 고르세요.', 'board-0');
    }
    const fit = open.fits[open.at]!;
    if (open.why < 0) return this.wrong(open, '왜 다시 만드는지 고르세요.', 'why-0');
    const goods: [string, number][] = [];
    for (const [k, x] of (open.iron ?? []).entries()) {
      if (!x.on) continue;
      const s = x.typed.normalize('NFKC').trim();
      if (!/^[1-9]\d{0,3}$/.test(s)) return this.wrong(open, '다시 살 수는 1부터 9999까지 넣으세요.', `iron-n-${k}`);
      goods.push([x.key, Number(s)]);
    }
    const { laid, no, keys } = this.made(open, fit);
    const pieces = this.furn.pieces();
    const t = Math.floor(Date.now() / 1000);
    const redo = keys.map(({ row, nth }, k): Redo => { const id = pieces.id(row, nth); return { at: id.at, path: id.path, no: pieces.rows[row]!.no, nth: nth + 1, why: open.why, day: open.day, t, sheet: no, from: FROMS.indexOf(fit.board.from), ...(goods.length && !k ? { goods } : {}) }; });
    if (fit.board.from === 'typed') (bar ? this.bars! : this.nest).lent(no, open.one.row, [fit.board.length, fit.board.width]);
    [open.done, open.error] = [redo, ''];
    open.shop.made({ keys, laid, redo, bar, said: joinMixed([mix`${F(mixText(this.title(open.one)))}`, [bar ? `${no}번 원재에서 다시 만듦` : `${no}번 장에서 다시 만듦`]]) });
    this.draw();
    this.el.querySelector<HTMLElement>('[data-redo="print"]')?.focus({ preventScroll: true });
  }
  private finished(open: Open, l: readonly Redo[]): HTMLElement[] {
    return [
      ...this.head(open),
      h('p', { class: 'shop-note', role: 'status' }, this.isBar(open.one) ? `${l[0]!.sheet}번 원재에서 자릅니다.` : `${l[0]!.sheet}번 장에서 켭니다.`),
      h('p', {}, '이 한 장의 단계를 처음부터 표시하세요.'),
      this.button('shop-one-go', 'print', '작업 종이와 새 이름표 인쇄', () => this.print(l)),
      hint(this.isBar(open.one) ? '종이에는 자를 자리와 길이, 구멍과 홈의 도면, 새 이름표가 있습니다. 앞의 부품에 붙인 이름표는 떼어 버리세요.' : '종이에는 켤 자리와 재단 크기, 엣지, 구멍과 홈의 도면, 새 이름표가 있습니다. 찍힌 앞의 판의 이름표는 떼어 버리세요.'),
    ];
  }

  // ───────────────────────── 종이 ─────────────────────────

  /** 기록들의 종이. 지금 목록에 없는 것은 빼고, 뽑은 수를 준다 */
  print(l: readonly Redo[]): number {
    const at = redoAt(l, this.furn.pieces());
    const papers = l.flatMap((x, k) => (at[k] ? [this.paper(x, at[k]!)] : []));
    if (papers.length) printRemake(papers, { list: this.edges.seen(this.list), shapes: this.shapes, bold: (row) => this.edges.loops(row) });
    return papers.length;
  }
  private paper(x: Redo, one: Again): Paper {
    const { rows } = this.list;
    const [r, pieces] = [rows[one.row]!, this.furn.pieces()];
    const bar = !!r.bar;
    const id = pieces.id(one.row, one.nth);
    const now = seatIn(this.furn.marked()?.laid, id.at);
    const cut = this.edges.cut(one.row);
    const sized = cut && !('why' in cut) ? cut : null;
    const ask = askWith(this.nest.asksNow(), one);
    const [label] = labelTexts(this.edges.seen(this.list), this.d.units, (row) => this.nest.grainOf(row), this.edges.chosen, (row) => this.edges.cut(row), new Map([[one.row, [one.nth]]]), this.furn.units.length ? { owner: (row, nth) => this.furn.owner(row, nth), by: false } : null, () => '', () => (now?.spot.match ? matchText(now.spot.match) : ''), this.furn.tagger());
    const { sheet, spot } = now ?? {};
    const size = sheet ? (sheet.scrap ?? sheet.board) : null;
    const u = this.furn.owner(one.row, one.nth);
    const known = new Map((this.open?.iron ?? []).map((y) => [y.key, y.name]));
    return {
      paper: loadPaper(this.d.units), doc: this.d.name, day: x.day, title: this.title(one),
      about: [joinMixed([mix`까닭: ${F(uiText(REASONS[x.why]!))}`, ...(u ? [[F(mixText(kindName([u])))] as Mixed] : [])])],
      warn: [
        ...(r.twin === undefined ? [] : [uiText(`${noText(twinNo(r))}번과 거울 모양`)]),
        ...(cut && 'why' in cut ? [uiText('재단 크기를 셈하지 못해 마감 크기로 적음')] : []),
        ...(ask && !spot?.match ? [uiText('무늬를 이은 묶음의 판: 이 판만 다시 만들어 무늬가 이어지지 않음')] : []),
      ],
      cut: [
        ...(sheet && size ? [joinMixed([[bar ? `${sheet.no}번 원재` : `${sheet.no}번 장`], sheet.from ? [F(spareName({ no: sheet.from.no, units: sheet.from.unit === undefined ? undefined : [sheet.from.unit] }, 0))] : [sheet.scrap ? '남은 토막' : bar ? '원재' : '원판'], [F(this.area(bar ? [sheet.board.length] : [size.length, size.width]))]])] : []),
        ...(bar && spot ? [mix`왼쪽 끝에서 ${F(this.span(spot.x, spot.dx))}`, ...this.bars!.endsOf(spot, one.row)] : []),
        [sized ? `재단 크기 ${this.area([...sized.size, r.size[2]], 2)}` : `크기 ${this.area(r.size)}`],
        ...(sized ? [[`마감 ${this.area(r.size)}`] as Mixed] : []),
        ...(r.mats.length ? [mix`재질 ${put(joinMixed(r.mats.map((m) => [nameText(m)]), ' / '))}`] : []),
        ...(spot && !bar ? [[`결 방향으로 ${this.area([spot.dx], 2)}, 폭으로 ${this.area([spot.dy], 2)}`] as Mixed] : []),
        ...(spot?.turned ? [['긴 쪽이 결과 직각이 되게 돌려 놓음'] as Mixed] : []),
        ...(spot?.over ? [['뒤집어 놓음: 도면의 뒷면이 위'] as Mixed] : []),
        ...(sheet ? [[`톱날 폭 ${this.area([sheet.board.kerf])}`] as Mixed] : []),
      ],
      pic: sheet ? this.svg(sheet, new Set([againKey(one)]), bar) : null,
      edges: this.edgesOf([one]),
      bar,
      goods: (x.goods ?? []).map(([key, n]) => joinMixed([known.get(key) ?? ['철물'], [`${fmtCount(n)}개`]])),
      label: label!,
      draw: (room) => inked(this.draws.screen(one.row, true, room, 1)),
    };
  }
}
