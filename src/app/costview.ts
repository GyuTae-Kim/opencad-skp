/**
 * 598차: 「판 부품」 탭의 「재료비 셈」(누를 때 받는 조각) — 원판 배치 · 각재 자르기 · 엣지 · 철물 목록 · 가공 합계가 센 것에 사람이 넣은 값을 곱해 더하고, 가구마다 나눠 보이고, 인쇄하고 CSV로 낸다.
 * 전에는 견적을 내려면 표마다 옮겨 적어 곱해야 했다. 셈은 costs.ts, 돈의 정수 셈과 글은 money.ts다
 *
 * - 값은 앱이 짐작하거나 예로 채우지 않는다. 값이 없는 줄은 「값 없음」이고, 아직 세지 않은 것(배치하지 않은 원판 등)과 함께 합의 바로 아래에 적는다: 빠진 것이 있는 합을 다 된 합처럼 보이지 않게
 * - 세는 것은 저마다의 묶음이 한 것 그대로다(usage). 배치를 다시 하거나 부품을 빼면 탭이 다시 그려지며 따라 바뀐다. 길이는 가공 합계와 같은 것을 0.01 m까지 반올림해 적고, 적은 수에 값을 곱한다
 * - 값의 임자는 둘이다. 넣은 값은 이 파일의 것으로 적고(keep.ts), 다음 파일에서도 쓰게 작업장의 값으로도 적는다(coststore.ts). 이 파일에 넣지 않은 줄은 작업장의 값을 쓴다.
 *   그 뒤 다른 파일에서 값이 바뀌어도 이 파일에 넣은 값은 그대로이고, 다르면 그렇다고 적고 바꿀 단추를 둔다. 값 파일을 가져와도 같다
 * - 고른 부품만 쓰는 중이면(recut.ts) 그 부품의 재료만이다. 철물 목록은 새로 살 것과 이미 산 것을 가리지 못하므로 그때는 넣지 않고 그렇다고 적는다
 * - 배송과 인건비는 이름과 값을 직접 적는다. 이 파일의 것으로만 기억한다
 * - 621차: 다시 만드느라 더 든 엣지와 철물은 합에 섞지 않고 따로 더해 보인다: 고객에게 내는 견적과 마감의 견줌에는 들지 않는다. 새 원판은 배치의 장이라 이미 합에 있다
 */
import { safeStorage } from './backdrop';
import type { BarView } from './barview';
import { barKey, boardKey, edgeKey, fixMark, goodsKey, type Run, workKey } from './costkey';
import { type Costed, costed, type CostLine, type Group, GROUP_KEYS, GROUPS, longWork, PERS, perOf, SAW, WORK_KINDS, workOf, WORKS } from './costs';
import { type Book, bookFile, editBook, loadBook, readBook } from './coststore';
import type { SkpDoc } from './doc';
import { h } from './dom';
import type { EdgeView } from './edgeview';
import { downloadBlob, printPages } from './exporter';
import { fileText as F, type FileText, joinMixed, mix, type Mixed, nameText } from './filetext';
import { fmtCount } from './format';
import type { FurnView, Unit } from './furnview';
import type { GoodsView } from './goodsview';
import { mixNodes, mixText, uiText } from './i18n';
import { pickSkp } from './infotab';
import type { KeptCosts } from './keep';
import { amountCell, amountOf, CURRENCIES, type Currency, isCurrency, markHint, moneyText, priceCell, priceText, priceTyped, quantityCell, quantityText, readPrice } from './money';
import type { NestView } from './nestview';
import { unitText } from './owners';
import { groupSection, hint } from './panel';
import { nameOf, save, table, text } from './partscsv';
import type { PlateList } from './protocol';
import type { RecutView } from './recut';
import { extrasOf, reasonSums, REASONS } from './remakejob';
import { plainUnit, usesDecimalComma } from './units';
import { workItems } from './worksum';

/** 탭이 넘기는 몫. goods: 철물 목록(누를 때 받는다. 받지 못했으면 알리고 null) */
export interface CostHost {
  nest: NestView;
  bars: BarView;
  goods(): Promise<GoodsView | null>;
  /** 622차: 살 도료(paintview.ts). 칠할 것을 고른 적이 없으면 null */
  paint?(): Promise<Bought | null>;
  /** 632차: 모형에 그리지 않고 「가구 속의 조명」에서 발주에 넣은 것: 이름과 개수. 633차: 「위에서 놓는 인덕션과 개수대」의 것도 */
  lamps?(): readonly (readonly [string, number])[];
  track(format: 'csv'): void;
  /** 작업 묶음에 넣을 것이 달라졌다 */
  changed(): void;
}
const SKIP = { 'data-i18n-skip': '' };
/** 가구 하나에 든 갈래의 금액 */
const SHARES: Record<Group, (v: FileText) => Mixed> = { board: (v) => mix`원판 ${v}`, bar: (v) => mix`각재 ${v}`, edge: (v) => mix`엣지 ${v}`, goods: (v) => mix`철물 ${v}`, paint: (v) => mix`도료 ${v}`, work: (v) => mix`가공 ${v}` };
const [LOOSE, APART] = ['어느 가구에도 들지 않음', '가구로 나누지 않음'];
const WRONG = '값을 읽지 못했습니다. 0이거나 0보다 큰 수를 넣으세요.';
const MOST_MORE = 50;

/** 셈에 든 것과, 아직 세지 않아 빠진 것. notes: 셈에 넣지 않은 것의 설명 */
interface Gathered {
  lines: CostLine[];
  missing: Mixed[];
  notes: string[];
}

/** 622차: 살 도료의 줄과, 아직 세지 못한 것 */
export interface Bought {
  lines: CostLine[];
  missing: Mixed[];
}
/** 가구마다의 재료비와 거기 들지 않은 것 */
export interface Shares {
  currency: Currency;
  /** 나누지 않았으면 무엇을 물어도 모두의 것이다. cost: 셈하지 못했으면 null, blank: 값을 넣지 않은 재료들 */
  of(u: Unit | null): { cost: bigint | null; blank: Mixed[] };
  /** 아직 세지 않은 것 */
  missing: readonly Mixed[];
  /** 가구로 나누지 않은 「그 밖의 비용」의 합 */
  apart: bigint | null;
  /** 앞 판과 견줘 고른 부품만의 재료다 */
  picked: boolean;
}

/** 615차: 센 것과 값과 합 */
export interface Tally {
  currency: Currency;
  lines: (Pick<CostLine, 'key' | 'group' | 'say' | 'n' | 'per' | 'some'> & { price: string | null; amount: bigint | null })[];
  /** 아직 세지 않은 것, 값이 있는 것만 더한 합, 값이 없는 줄과 있는 줄의 수 */
  missing: Mixed[];
  total: bigint;
  blank: number;
  priced: number;
}

export class CostView {
  private list: PlateList | null = null;
  private book: Book = { currency: '', prices: new Map() };
  /** 이 파일에 넣은 값과, 이 파일에만 드는 비용(친 글. price는 읽은 값이고 읽지 못했으면 빈 글) */
  private own = new Map<string, string>();
  private more: { name: string; typed: string; price: string }[] = [];
  /** 읽지 못한 글이 든 칸: 다시 그려도 남는다. pending: 쳤지만 아직 적지 않은 칸마다 적는 일 */
  private readonly bad = new Map<string, string>();
  /** 613차: 지금 적힌 까닭 */
  private wrongSaid = '';
  private readonly pending = new Map<string, () => void>();
  private goods: GoodsView | null = null;
  private goodsFailed = false;
  private paints: Bought | null = null;
  private turn = 0;
  private ready_: Promise<void> | null = null;
  private failed = false;
  private said: Mixed[] = [];
  /** 가져오기 앞의 값들(되돌리기) */
  private before: Book | null = null;
  private body: HTMLElement | null = null;
  private now: { got: Gathered; sum: Costed } | null = null;

  constructor(
    private readonly host: CostHost,
    private readonly d: SkpDoc,
    private readonly edges: EdgeView,
    private readonly recut: Pick<RecutView, 'picks' | 'notice'>,
    private readonly furn: FurnView,
  ) {
    this.apply(furn.kept?.costs ?? null);
  }

  set(list: PlateList | null): void {
    this.turn++;
    [this.list, this.ready_, this.said, this.before, this.goodsFailed] = [list, null, [], null, false];
    this.bad.clear();
  }
  /** 이 파일에 기억한 대로(null이면 처음대로). 되살리기 전에 이 창에서 넣은 것이 먼저다 */
  apply(kept: KeptCosts | null): void {
    this.own = new Map(kept ? [...kept.own, ...this.own] : []);
    if (!kept || !this.more.length) this.more = (kept?.more ?? []).map(([name, price]) => ({ name, price, typed: price && priceTyped(price, this.lang) }));
    if (!kept) this.bad.clear();
    this.book = loadBook(safeStorage());
    this.draw();
  }
  /** 가구를 나눈 것이나 철물에서 세는 것이 달라졌다 */
  regroup(): void {
    this.draw();
  }
  /** 622차: 칠하기에서 고른 것이나 도료가 달라졌다 */
  painted(x: Bought | null): void {
    this.paints = x;
    this.draw();
    this.host.changed();
  }
  /** 가구를 나누고 철물을 셀 때까지 */
  ready(): Promise<void> {
    return (this.ready_ ??= this.start());
  }
  private async start(): Promise<void> {
    const { turn } = this;
    await this.furn.ready();
    if (turn !== this.turn) return;
    this.goods = await this.host.goods();
    const ok = !!(await this.goods?.ready());
    if (turn !== this.turn) return;
    this.goodsFailed = !ok;
    this.paints = (await this.host.paint?.()) ?? null;
    if (turn !== this.turn) return;
    this.draw();
    this.host.changed();
  }

  // ───────────────────────── 셈 ─────────────────────────

  private get lang(): string {
    return document.documentElement.lang || 'ko';
  }
  private get run(): Run {
    return ['in', 'ft', 'yd'].includes(plainUnit(this.d.units).name) ? 'ft' : 'm';
  }
  /** 길이(mm) → 0.01 m나 0.01 ft로 센 정수 */
  private runs(mm: number): number {
    return Math.round(mm / (this.run === 'ft' ? 3.048 : 10));
  }
  private price(key: string): string | null {
    return this.bad.has(key) ? null : (this.own.get(key) ?? this.book.prices.get(key) ?? null);
  }
  /** 그 줄에서 만들 부품의 수를 가구마다 */
  private seats(): (row: number) => Map<Unit | null, number> {
    const { furn } = this;
    const [picks, many, had] = [this.recut.picks(), furn.units.length > 0, new Map<number, Map<Unit | null, number>>()];
    return (row) => {
      let by = had.get(row);
      if (!by) {
        had.set(row, (by = new Map()));
        for (const k of picks ? (picks.get(row) ?? []) : Array(this.list!.rows[row]!.count).keys()) {
          const u = many ? furn.owner(row, k) : null;
          by.set(u, (by.get(u) ?? 0) + 1);
        }
      }
      return by;
    };
  }
  private gather(): Gathered {
    const { host, edges, run } = this;
    const list = edges.seen(this.list!);
    const picks = this.recut.picks();
    const seats = this.seats();
    const made = (bar: boolean): number => list.rows.reduce((s, r, i) => s + (!!r.bar === bar ? (picks ? (picks.get(i)?.length ?? 0) : r.count) : 0), 0);
    const [lines, missing, notes]: [CostLine[], Mixed[], string[]] = [[], [], []];
    // 원판
    const nest = made(false) ? host.nest.usage() : null;
    if (made(false) && !nest) missing.push(['원판: 아직 앉히지 않았습니다. 「원판에 앉히기」에서 배치하면 셉니다.']);
    if (nest?.left) missing.push([`원판에 앉히지 못한 부품 ${fmtCount(nest.left)}개의 재료`]);
    for (const { say, mats, thick, board, fresh, by } of nest?.groups ?? []) if (fresh) lines.push({ key: boardKey(mats, thick, board.length, board.width), group: 'board', say, n: fresh, per: 'sheet', by });
    // 각재
    const bars = made(true) ? host.bars.usage() : null;
    if (made(true) && !bars) missing.push(['각재: 아직 셈하지 않았습니다. 「각재 자르기」에서 셈하면 셉니다.']);
    if (bars?.over) missing.push([`원재보다 긴 각재 ${fmtCount(bars.over)}개의 재료`]);
    for (const { say, size, mats, buys, by } of bars?.lots ?? []) for (const [long, n] of buys) lines.push({ key: barKey(mats, size, long), group: 'bar', say: say(long), n, per: 'each', by });
    // 엣지와 가공: 가공 합계가 더한 것 그대로
    const { items } = workItems(list, edges, picks);
    const sum = (on: (x: (typeof items)[number]) => boolean, long: boolean): { n: number; by: Map<Unit | null, number> } => {
      const by = new Map<Unit | null, number>();
      let n = 0;
      for (const x of items) {
        if (!on(x)) continue;
        const v = long ? (x.len ?? 0) : x.count;
        n += v;
        const own = seats(x.row);
        const all = [...own.values()].reduce((s, k) => s + k, 0);
        for (const [u, k] of own) by.set(u, (by.get(u) ?? 0) + (long ? Math.round((1000 * v * k) / all) : (v * k) / all));
      }
      return { n: long ? this.runs(n) : n, by };
    };
    const tapes = [...edges.chosen].filter((mat) => items.some((x) => x.kind === 'edge' && x.exact === `0|${mat}`));
    for (const mat of tapes) lines.push({ key: edgeKey(mat, run), group: 'edge', say: [nameText(mat)], per: run, ...sum((x) => x.kind === 'edge' && x.exact === `0|${mat}`, true) });
    if (items.some((x) => x.kind === 'edge' && x.exact.startsWith('1|'))) notes.push('엣지에는 안쪽 구멍의 둘레를 넣지 않았습니다. 길이는 「가공 합계」에 있습니다.');
    if (!tapes.length && list.rows.some((r) => r.rims)) notes.push('엣지는 「옆면 재질과 엣지」에서 엣지로 고른 재질만 더합니다.');
    // 철물
    if (picks) missing.push(['철물: 고른 부품만 쓰는 동안에는 넣지 않습니다. 새로 살 것과 이미 산 것을 가릴 수 없습니다.']);
    else if (this.goodsFailed) missing.push(['철물: 세지 못했습니다.']);
    else if (!this.goods?.known) missing.push(['철물: 세는 중입니다.']);
    else for (const { key, say, n, by } of this.goods.usage()) lines.push({ key: goodsKey(key), group: 'goods', say, n, per: 'each', by });
    if (!picks) for (const [name, n] of this.host.lamps?.() ?? []) lines.push({ key: goodsKey(fixMark(name)), group: 'goods', say: [F(name)], n, per: 'each', by: new Map([[null, n]]) });
    // 622차: 도료
    for (const x of this.paints?.lines ?? []) lines.push(x);
    for (const x of this.paints?.missing ?? []) missing.push(x);
    // 가공
    for (const kind of WORK_KINDS) {
      const long = longWork(kind);
      const { n, by } = sum((x) => workOf(x) === kind, long);
      if (n) lines.push({ key: workKey(kind, long ? run : undefined), group: 'work', say: [WORKS[kind][0]], n, per: long ? run : 'each', by, some: true });
    }
    if (nest) {
      const by = new Map<Unit | null, number>();
      for (const g of nest.groups) { const all = [...g.by.values()].reduce((s, v) => s + v, 0); for (const [u, v] of g.by) by.set(u, (by.get(u) ?? 0) + Math.round((1000 * g.cut * v) / all)); }
      const n = this.runs(nest.groups.reduce((s, g) => s + g.cut, 0));
      if (n) lines.push({ key: workKey('saw', run), group: 'work', say: [SAW], n, per: run, by, some: true });
    }
    // 열쇠가 같은 줄은 값도 같다: 이름과 크기, 재질이 같은 두 정의
    const same = new Map<string, CostLine>();
    for (const x of lines) {
      const had = same.get(x.key);
      if (!had) same.set(x.key, x);
      else {
        const by = new Map(had.by);
        for (const [u, v] of x.by) by.set(u, (by.get(u) ?? 0) + v);
        same.set(x.key, { ...had, n: had.n + x.n, by });
      }
    }
    return { lines: [...same.values()], missing, notes };
  }
  /** 621차: 다시 만드느라 더 든 것과 그 값. 없으면 null */
  private again(total: bigint): { head: Mixed; lines: Mixed[]; sum: Mixed | null } | null {
    const l = this.furn.marked()?.redo ?? [];
    if (!l.length || !this.list) return null;
    const { edges, run } = this;
    const { currency } = this.book;
    const x = extrasOf(l, this.furn.pieces(), edges.seen(this.list), edges);
    let [more, blank] = [0n, 0];
    const priced = (key: string, n: number, per: 1 | 100): Mixed => {
      const price = this.price(key);
      if (price === null) { blank++; return ['값 없음']; }
      const v = amountOf(price, n, per, currency);
      more += v;
      return [F(this.money(v))];
    };
    const named = new Map((this.goods?.known ? this.goods.usage() : []).map((y) => [y.key, y.say]));
    const lines: Mixed[] = [
      ...(x.fresh ? [[`새 원판 ${fmtCount(x.fresh)}장: 배치에 들어 있어 위의 원판에 이미 셈`] as Mixed] : []),
      ...[...x.edge].map(([mat, mm]) => { const n = this.runs(mm); return joinMixed([mix`엣지 ${F(mixText([nameText(mat)]))}`, [F(quantityText(n, 100, this.lang)), ` ${run}`], priced(edgeKey(mat, run), n, 100)]); }),
      ...[...x.goods].map(([key, n]) => joinMixed([named.get(key) ?? ['철물'], [`${fmtCount(n)}개`], priced(goodsKey(key), n, 1)])),
      ...(x.lost ? [[`지금 목록에 없는 부품 ${fmtCount(x.lost)}장의 엣지는 셈하지 못함`] as Mixed] : []),
    ];
    if (!lines.length) lines.push(['더 든 엣지와 철물 없음']);
    return {
      head: joinMixed([[`다시 만든 부품 ${fmtCount(l.length)}장`], ...reasonSums(l).flatMap((n, k): Mixed[] => (n ? [[`${uiText(REASONS[k]!)} ${fmtCount(n)}`]] : []))]),
      lines,
      sum: more ? joinMixed([mix`다시 만드느라 더 든 값 ${F(this.money(more))}`, mix`재료비와 더하면 ${F(this.money(total + more))}`, ...(blank ? [[`값 없는 것 ${fmtCount(blank)}가지`] as Mixed] : [])]) : null,
    };
  }
  /** cls: 화면이면 화면의 꼴, 비었으면 종이의 꼴 */
  private againRows(total: bigint, screen: boolean): HTMLElement[] {
    const x = this.again(total);
    if (!x) return [];
    const p = (m: Mixed): HTMLElement => h('p', screen ? { class: 'hint', ...SKIP } : {}, ...mixNodes(m));
    return [h('h4', screen ? { class: 'nest-head' } : {}, screen ? '다시 만드느라 더 든 것' : uiText('다시 만드느라 더 든 것')), p(x.head), h('ul', screen ? { class: 'nest-lots cost-again', ...SKIP } : {}, ...x.lines.map((m) => h('li', {}, ...mixNodes(m)))), ...(x.sum ? [p(x.sum)] : [])];
  }
  private count(got = this.gather()): { got: Gathered; sum: Costed } {
    const more = this.more.filter((x) => x.name.trim() || x.typed.trim()).map((x): [string, string] => [x.name.trim(), x.price]);
    return (this.now = { got, sum: costed(got.lines, (key) => this.price(key), more, this.furn.units, this.book.currency) });
  }
  /** 605차: 견적서(quoteview.ts)가 묻는다 */
  forQuote(): Shares | null {
    if (!this.list) return null;
    const { got, sum } = this.count();
    const many = this.furn.units.length > 0;
    const has = (x: CostLine, u: Unit | null): boolean => !many || !!x.by.get(u);
    return {
      currency: this.book.currency,
      of: (u) => {
        const own = sum.lines.filter((x) => has(x.line, u));
        const blank = own.filter((x) => x.amount === null && !x.line.some).map((x) => x.line.say);
        const cost = many ? (sum.units.find((x) => x.unit === u)?.total ?? 0n) : sum.total - sum.apart;
        // 값이 든 줄이 하나도 없는데 빠진 것이 있으면 0원이 아니라 모르는 것이다
        return { cost: own.some((x) => x.amount !== null) || !(blank.length || got.missing.length) ? cost : null, blank };
      },
      missing: got.missing,
      apart: sum.more.length ? sum.apart : null,
      picked: !!this.recut.picks(),
    };
  }
  /** 615차: 마감의 안을 견줄 때(finishview.ts) 묻는다 */
  tally(): Tally | null {
    if (!this.list) return null;
    const { got, sum } = this.count();
    return { currency: this.book.currency, lines: sum.lines.map(({ line: { key, group, say, n, per, some }, price, amount }) => ({ key, group, say, n, per, price, amount, ...(some ? { some } : {}) })), missing: got.missing, total: sum.total, blank: sum.blank, priced: sum.priced };
  }
  /** 작업 묶음이 묻는다: 값을 하나도 넣지 않았다 */
  get empty(): boolean {
    return !!this.list && !this.count().sum.priced;
  }
  /** 작업 묶음을 만드는 동안 바뀌었는지 */
  sign(): string {
    if (!this.list) return '';
    const { sum, got } = this.count();
    return JSON.stringify([this.book.currency, sum.lines.map((x) => [x.line.key, x.line.n, x.price]), sum.more.map((x) => [x.name, x.price]), got.missing.map(mixText)]);
  }

  // ───────────────────────── 글 ─────────────────────────

  private money(v: bigint): string {
    return moneyText(v, this.book.currency, this.lang);
  }
  private quantity({ n, per }: Pick<CostLine, 'n' | 'per'>): Mixed {
    const s = F(quantityText(n, perOf(per), this.lang));
    return per === 'm' || per === 'ft' ? [s, ` ${per}`] : [F(mixText([per === 'sheet' ? `원판 ${fmtCount(n)}장` : `${fmtCount(n)}개`]))];
  }
  /** 합의 글과, 그 합에 무엇이 빠졌는지 */
  private totals({ got, sum }: { got: Gathered; sum: Costed }): { head: Mixed; less: string } {
    const { blank, priced } = sum;
    const lacks = got.missing.length > 0;
    const less = blank && lacks ? `다 된 합이 아닙니다. 값이 없는 줄 ${fmtCount(blank)}개와 아래에 적은 세지 않은 것은 들지 않았습니다.` : blank ? `다 된 합이 아닙니다. 값이 없는 줄 ${fmtCount(blank)}개는 들지 않았습니다.` : lacks ? '다 된 합이 아닙니다. 아래에 적은 세지 않은 것은 들지 않았습니다.' : '';
    const head = !priced ? ['넣은 값이 없습니다.'] : blank || lacks ? mix`값이 있는 것만 더한 합 ${F(this.money(sum.total))}` : mix`모두 ${F(this.money(sum.total))}`;
    return { head, less: priced ? less : '' };
  }
  private unitName(u: Unit | null): Mixed {
    return u ? [F(unitText(u))] : [LOOSE];
  }
  private unitParts({ groups }: Costed['units'][number]): Mixed {
    return joinMixed(GROUP_KEYS.flatMap((g): Mixed[] => (groups.get(g) ? [SHARES[g](F(this.money(groups.get(g)!)))] : [])));
  }
  /** 가구마다 어떻게 나눴는지 */
  private how(): string[] {
    const { currency } = this.book;
    return [
      '원판 값은 두께와 재질이 같은 부품끼리 쓴 넓이의 몫으로, 각재 값은 한 원재에서 함께 자르는 각재끼리 길이의 몫으로 가구마다 나눕니다. 남은 토막에서 자른 것도 몫에 넣습니다. 엣지와 철물, 가공은 그 가구에 든 만큼이고, 톱질은 원판과 같은 몫입니다.',
      `나누고 남은 끝수는 버린 몫이 큰 가구부터 ${moneyText(1n, currency, 'en')}씩 더합니다. 그래서 가구마다의 값을 더하면 모두의 합과 같습니다.`,
    ];
  }

  // ───────────────────────── 종이와 CSV ─────────────────────────

  /** 작업 묶음에 넣거나 따로 인쇄할 쪽. 값이 하나도 없으면 null */
  pack(): HTMLElement | null {
    if (!this.list) return null;
    const { got, sum } = this.count();
    if (!sum.priced) return null;
    const { currency } = this.book;
    const { head, less } = this.totals({ got, sum });
    const td = (cls: string, m: Mixed): HTMLElement => h('td', cls ? { class: cls } : {}, ...mixNodes(m));
    const row = (say: Mixed, n: Mixed, price: string, amount: bigint | null): HTMLElement => h('tr', {}, td('is-name', say), td('', n), td('', price ? [F(priceText(price, currency, this.lang))] : []), td('', amount === null ? ['값 없음'] : [F(this.money(amount))]));
    const heads = (l: string[]): HTMLElement => h('thead', {}, h('tr', {}, ...l.map((x) => h('th', {}, uiText(x)))));
    const more = sum.more.map((x) => row([F(x.name || uiText('이름 없는 비용'))], [], '', x.amount));
    const said = (s: string): HTMLElement => h('p', { class: 'draw-how' }, uiText(s));
    return h(
      'div',
      { class: 'print-list print-table print-cost', ...SKIP },
      h('h1', {}, uiText('재료비')),
      h('p', { class: 'draw-size' }, ...mixNodes(head)),
      less ? h('p', {}, uiText(less)) : null,
      ...(got.missing.length ? [h('p', {}, uiText('아직 세지 않은 것')), h('ul', {}, ...got.missing.map((m) => h('li', {}, ...mixNodes(m))))] : []),
      ...GROUP_KEYS.flatMap((g) => {
        // 고르지 않은 가공은 적지 않는다
        const l = sum.lines.filter((x) => x.line.group === g && (x.amount !== null || !x.line.some));
        return l.length ? [h('h4', {}, uiText(GROUPS[g])), h('table', {}, heads(['이름', '수량', '하나의 값', '금액']), h('tbody', {}, ...l.map((x) => row(x.line.say, this.quantity(x.line), x.price ?? '', x.amount))))] : [];
      }),
      ...(more.length ? [h('h4', {}, uiText('그 밖의 비용')), h('table', {}, heads(['이름', '수량', '하나의 값', '금액']), h('tbody', {}, ...more))] : []),
      ...(sum.units.length ? [
        h('h4', {}, uiText('가구마다의 값')),
        h('table', { class: 'cost-shares' }, heads(['가구', '금액', '갈래마다의 금액']), h('tbody', {}, ...sum.units.map((x) => h('tr', {}, td('is-name', this.unitName(x.unit)), td('', [F(this.money(x.total))]), td('is-name', this.unitParts(x)))), sum.more.length ? h('tr', {}, td('is-name', [APART]), td('', [F(this.money(sum.apart))]), td('is-name', ['그 밖의 비용'])) : null)),
        ...this.how().map(said),
      ] : []),
      ...this.againRows(sum.total, false),
      ...got.notes.map(said),
    );
  }
  csv(): string {
    const { got, sum } = this.count();
    const { currency } = this.book;
    const comma = usesDecimalComma(this.lang);
    const cell = (v: bigint | null | undefined): string => (v === null || v === undefined ? '' : amountCell(v, currency, comma));
    const blank = (n: number): string[] => Array<string>(n).fill('');
    const { units } = sum;
    const [seats, own] = [units.length + (units.length && sum.more.length ? 1 : 0), text(currency)];
    const none = text(uiText('값 없음'));
    return table(
      ['갈래', '이름', '수량', '단위', '하나의 값', '금액', '통화', '비고', ...units.map((x) => ({ raw: mixText(this.unitName(x.unit)) })), ...(seats > units.length ? [APART] : [])],
      [
        ...got.missing.map((m) => [text(uiText('아직 세지 않은 것')), text(mixText(m)), ...blank(6 + seats)]),
        ...sum.lines.filter((x) => x.amount !== null || !x.line.some).map(({ line, price, amount, shares }) => [
          text(uiText(GROUPS[line.group])), text(mixText(line.say)), quantityCell(line.n, perOf(line.per), comma), text(uiText(PERS[line.per][0])), price === null ? '' : priceCell(price, comma), cell(amount), own, amount === null ? none : '',
          ...units.map((_, i) => cell(shares[i])), ...(seats > units.length ? [''] : []),
        ]),
        ...sum.more.map((x) => [text(uiText('그 밖의 비용')), text(x.name), '', '', '', cell(x.amount), own, x.amount === null ? none : '', ...blank(units.length), ...(seats > units.length ? [cell(x.amount)] : [])]),
        [text(uiText('합계')), '', '', '', '', cell(sum.total), own, text(uiText(this.totals({ got, sum }).less)), ...units.map((x) => cell(x.total)), ...(seats > units.length ? [cell(sum.apart)] : [])],
      ],
      comma,
    );
  }

  // ───────────────────────── 고치기 ─────────────────────────

  /** 이 파일의 것을 적는다 */
  private keep(): void {
    // 되살리는 중이면 그 뒤에 적으므로, 적을 때의 것을 본다
    void this.furn.remember(() => {
      const costs: KeptCosts = { own: [...this.own], more: this.more.filter((x) => x.name.trim() || x.price).map((x) => [x.name.trim().slice(0, 200), x.price] as const) };
      return { costs: costs.own.length || costs.more.length ? costs : undefined };
    });
    this.host.changed();
  }
  /** 작업장의 값을 고친다. 그사이 다른 창이 넣은 값은 둔다 */
  private edit(f: (book: Book) => void): void {
    this.failed = !editBook(safeStorage(), f);
    this.book = loadBook(safeStorage());
  }
  /** 칸의 글을 읽어 셈에 쓴다. done: 다 쳤다(적는다) */
  private type(key: string, typed: string, done: boolean): void {
    if (!typed.trim()) {
      this.bad.delete(key);
      this.own.delete(key);
      // 지운 값은 작업장의 값에서도 지운다: 남겨 두면 지운 칸에 그 값이 다시 나온다
      this.book.prices.delete(key);
      if (done) this.edit((b) => b.prices.delete(key));
    } else {
      const v = readPrice(typed, usesDecimalComma(this.lang));
      if (v === null) this.bad.set(key, typed);
      else {
        this.bad.delete(key);
        this.own.set(key, v);
        if (done) this.edit((b) => (b.prices.delete(key), b.prices.set(key, v)));
      }
    }
    if (done) this.keep();
  }
  /** 친 것을 적는다: 칸을 떠났거나, 다시 그려 칸이 없어지기 전이다. 처음 글로 되돌려 쳐 change가 오지 않은 칸은 이미 적힌 것과 같다 */
  private flush(): void {
    const l = [...this.pending.values()];
    this.pending.clear();
    for (const f of l) f();
  }
  /** 가져온 값 파일 */
  private async take(file: File): Promise<void> {
    const { turn } = this;
    let got: Book | null = null;
    try {
      got = readBook(await file.text());
    } catch (e) {
      console.error(e);
    }
    if (turn !== this.turn) return;
    const { currency, prices } = loadBook(safeStorage());
    this.before = null;
    if (!got) this.said = [['이 앱에서 저장한 값 파일이 아니거나 읽을 값이 없습니다. 바뀐 것은 없습니다.']];
    else if (got.currency && currency && got.currency !== currency) this.said = [[`값 파일의 통화(${got.currency})가 지금 통화(${currency})와 달라 가져오지 않았습니다. 통화를 맞춘 뒤 다시 가져오세요.`]];
    else {
      const [fresh, changed] = [[...got.prices].filter(([k]) => !prices.has(k)).length, [...got.prices].filter(([k, v]) => prices.has(k) && prices.get(k) !== v).length];
      const old = { currency, prices };
      this.edit((b) => {
        b.currency = b.currency || got.currency;
        for (const [k, v] of got.prices) (b.prices.delete(k), b.prices.set(k, v));
      });
      this.before = fresh || changed ? old : null;
      this.said = [[`값 ${fmtCount(got.prices.size)}개를 가져왔습니다. 새로 넣은 것 ${fmtCount(fresh)}개, 달라진 것 ${fmtCount(changed)}개.`], ...(this.own.size ? [['이 파일에 이미 넣은 값은 그대로 두었습니다.']] : [])];
    }
    this.host.changed();
    this.draw();
    this.body?.querySelector<HTMLElement>(this.before ? '.cost-undo' : '.cost-import')?.focus({ preventScroll: true });
  }

  // ───────────────────────── 탭 ─────────────────────────

  render(host: HTMLElement): void {
    if (!this.list) return;
    this.body = h('div', { class: 'nest cost' });
    host.append(groupSection('재료비 셈', this.body));
    this.flush();
    // 다른 창에서 넣은 값
    this.book = loadBook(safeStorage());
    this.draw();
    void this.ready();
  }
  /** 다시 그린다. 치던 칸의 초점은 그대로 */
  private draw(): void {
    const { body } = this;
    if (!body || !this.list) return;
    this.flush();
    const old = document.activeElement;
    const at = old instanceof HTMLElement && body.contains(old) ? old.dataset.cost : undefined;
    const [from, to] = old instanceof HTMLInputElement && at ? [old.selectionStart, old.selectionEnd] : [null, null];
    const { got, sum } = this.count();
    const error = h('p', { class: 'nest-error', id: 'cost-error', role: 'alert', hidden: true });
    const money = this.currencies();
    body.replaceChildren(
      hint('원판과 각재, 엣지, 철물, 가공을 센 것에 넣은 값을 곱해 더합니다. 값은 직접 넣은 것만 쓰고, 앱이 짐작하지 않습니다.'),
      ...this.recut.notice(),
      h('div', { class: 'cost-total' }, h('p', { class: 'cmp-status cost-sum', role: 'status', ...SKIP }), h('p', { class: 'hint cost-less' })),
      ...(got.missing.length ? [h('h4', { class: 'nest-head' }, '아직 세지 않은 것'), h('ul', { class: 'nest-left cost-missing', ...SKIP }, ...got.missing.map((m) => h('li', {}, ...mixNodes(m))))] : []),
      money,
      error,
      ...GROUP_KEYS.flatMap((g) => this.group(g, sum)),
      ...this.others(),
      ...this.againRows(sum.total, true),
      h('div', { class: 'cost-units' }),
      ...got.notes.map((s) => hint(s)),
      ...this.acts(),
    );
    this.tell();
    const again = at && body.querySelector<HTMLElement>(`[data-cost="${at}"]`);
    if (!again) return;
    again.focus({ preventScroll: true });
    if (again instanceof HTMLInputElement && from !== null) again.setSelectionRange(from, to);
  }
  private currencies(): HTMLElement {
    const pick = h('select', { class: 'nest-input', 'data-cost': 'currency' }, ...CURRENCIES.map((c) => h('option', { value: c, ...(c ? SKIP : {}) }, c ? `${c} ${moneyText(0n, c, 'en').replace(/[\d.]/g, '')}` : '기호 없이')));
    pick.value = this.book.currency;
    pick.addEventListener('change', () => {
      const { value } = pick;
      if (isCurrency(value)) this.edit((b) => (b.currency = value));
      this.before = null;
      this.host.changed();
      this.draw();
    });
    return h('div', { class: 'nest-fields' }, h('label', { class: 'nest-field' }, h('span', {}, '통화'), pick));
  }
  private input(id: string, value: string, type: (v: string, done: boolean) => void, attrs: Record<string, string> = {}): HTMLInputElement {
    const x = h('input', { type: 'text', class: 'nest-input', 'data-cost': id, autocomplete: 'off', autocapitalize: 'off', autocorrect: 'off', spellcheck: 'false', enterkeyhint: 'next', ...attrs });
    x.value = value;
    x.addEventListener('input', () => {
      this.pending.set(id, () => type(x.value, true));
      this.before = null;
      type(x.value, false);
      this.tell(true);
    });
    x.addEventListener('change', () => {
      this.flush();
      this.tell();
    });
    // 자판의 다음(Enter)으로 다음 값의 칸에
    x.addEventListener('keydown', (e) => {
      if (e.key !== 'Enter' || e.isComposing) return;
      e.preventDefault();
      if (e.repeat) return;
      const l = [...this.body!.querySelectorAll<HTMLInputElement>('input[data-cost]')];
      const next = l[l.indexOf(x) + 1];
      if (next) next.focus();
      else x.blur();
    });
    return x;
  }
  private group(g: Group, { lines }: Costed): HTMLElement[] {
    const own = lines.filter((x) => x.line.group === g);
    if (!own.length) return [];
    return [
      h('h4', { class: 'nest-head' }, GROUPS[g]),
      ...(g === 'work' ? [hint('가공은 값을 넣은 것만 더합니다. 윤곽을 도는 길이와 톱질하는 길이는 같은 일을 달리 센 것이니 하나에만 넣으세요.')] : []),
      h('ul', { class: 'cost-list' }, ...own.map(({ line: { key, say, n, per } }) => {
        const id = `cost-${key.replace(/[^\w]/g, '-')}`;
        const had = this.price(key);
        const input = this.input(key, this.bad.get(key) ?? (had === null ? '' : priceTyped(had, this.lang)), (v, done) => this.type(key, v, done), { inputmode: 'decimal', 'aria-describedby': id });
        const back = h('button', { class: 'mini-btn cost-back', type: 'button', 'aria-describedby': id, 'data-key': key, hidden: true }, '기억한 값으로');
        back.addEventListener('click', () => {
          this.own.delete(key);
          this.bad.delete(key);
          this.keep();
          input.value = priceTyped(this.price(key) ?? '0', this.lang);
          this.tell();
          input.focus({ preventScroll: true });
        });
        return h(
          'li',
          { class: 'cost-line', 'data-line': key },
          h('span', { class: 'cost-name', id, ...SKIP }, ...mixNodes(joinMixed([say, this.quantity({ n, per })]))),
          h('span', { class: 'cost-amount', ...SKIP }),
          h('label', { class: 'nest-field' }, h('span', {}, PERS[per][1]), input),
          h('span', { class: 'cost-from' }, h('small', {}), back),
        );
      })),
    ];
  }
  /** 이름과 값을 직접 적는 비용 */
  private others(): HTMLElement[] {
    const { more } = this;
    const read = (typed: string): string => readPrice(typed, usesDecimalComma(this.lang), true) ?? '';
    const plus = h('button', { class: 'mini-btn cost-more', type: 'button', 'data-cost': 'plus', disabled: more.length >= MOST_MORE }, '비용 더하기');
    plus.addEventListener('click', () => {
      more.push({ name: '', typed: '', price: '' });
      this.draw();
      this.body!.querySelector<HTMLElement>(`[data-cost="name-${more.length - 1}"]`)!.focus();
    });
    return [
      h('h4', { class: 'nest-head' }, '그 밖의 비용'),
      hint('배송이나 인건비처럼 모형에 없는 비용은 이름과 값을 직접 적습니다. 빼는 값은 앞에 -를 붙입니다. 이 파일의 것으로만 기억하고, 가구로 나누지 않습니다.'),
      ...more.map((x, i) => {
        const del = h('button', { class: 'mini-btn nest-del', type: 'button', 'aria-label': `비용 ${fmtCount(i + 1)} 지우기` }, '지우기');
        del.addEventListener('click', () => {
          this.flush();
          more.splice(i, 1);
          this.keep();
          this.draw();
          (this.body!.querySelectorAll<HTMLElement>('.cost-other .nest-del')[i] ?? this.body!.querySelector<HTMLElement>('.cost-more'))?.focus({ preventScroll: true });
        });
        return h(
          'div',
          { class: 'nest-scrap-row cost-other', role: 'group', 'aria-label': `비용 ${fmtCount(i + 1)}` },
          h('label', { class: 'nest-field' }, h('span', {}, '이름'), this.input(`name-${i}`, x.name, (v, done) => { x.name = v; if (done) this.keep(); }, { maxlength: '200' })),
          h('label', { class: 'nest-field' }, h('span', {}, '금액'), this.input(`more-${i}`, x.typed, (v, done) => { [x.typed, x.price] = [v, read(v)]; if (done) this.keep(); })),
          del,
        );
      }),
      h('div', { class: 'file-acts' }, plus),
    ];
  }
  private acts(): HTMLElement[] {
    const press = (cls: string, name: string, run: () => void): HTMLButtonElement => {
      const b = h('button', { class: `mini-btn ${cls}`, type: 'button', 'data-cost': cls }, name);
      b.addEventListener('click', run);
      return b;
    };
    const csv = press('cost-csv', '재료비 CSV 받기', () => {
      const name = nameOf(this.d.name, '-cost.csv');
      save(this.csv(), name);
      this.said = [[F(name)]];
      this.before = null;
      this.tell();
      if (this.furn.units.length) this.furn.pin();
      this.host.track('csv');
    });
    const print = press('cost-print', '재료비 인쇄', () => {
      const page = this.pack();
      if (!page) return;
      if (this.furn.units.length) this.furn.pin();
      printPages(h('div', { class: 'print-sheet print-costs', 'aria-hidden': 'true', ...SKIP }, h('p', { class: 'draw-how' }, ...mixNodes([F(this.d.name)]), ` · ${new Date().toLocaleDateString(this.lang)}`), page));
    });
    const out = press('cost-export', '값 파일로 저장', () => {
      const book = loadBook(safeStorage());
      const name = 'opencad-prices.json';
      downloadBlob(new Blob([bookFile(book)], { type: 'application/json' }), name);
      this.said = [joinMixed([[F(name)], [`값 ${fmtCount(book.prices.size)}개`]])];
      this.before = null;
      this.tell();
    });
    const into = press('cost-import', '값 파일 가져오기…', () => pickSkp(into, (f) => void this.take(f), '.json,application/json'));
    const undo = press('cost-undo', '가져온 것 되돌리기', () => {
      const { before } = this;
      if (!before) return;
      this.edit((b) => { [b.currency, b.prices] = [before.currency, before.prices]; });
      [this.before, this.said] = [null, [['가져오기 전의 값으로 되돌렸습니다.']]];
      this.host.changed();
      this.draw();
      this.body?.querySelector<HTMLElement>('.cost-import')?.focus({ preventScroll: true });
    });
    return [
      h('div', { class: 'file-acts' }, csv, print),
      h('h4', { class: 'nest-head' }, '값 옮기기'),
      hint('넣은 값은 이 브라우저에 기억해 다음 파일의 같은 재질과 크기, 철물에도 씁니다. 재질과 철물의 이름은 두지 않습니다. 다른 기기에서 쓰려면 값 파일로 저장해 거기서 가져오세요.'),
      h('div', { class: 'file-acts' }, out, into, undo),
      h('div', { class: 'nest-said cost-said', role: 'status', ...SKIP }),
    ];
  }
  /** 금액과 합만 다시 쓴다(치는 칸은 그대로). typing: 치는 중이라, 화면 읽기는 다 친 다음에 합을 읽는다 */
  private tell(typing = false): void {
    const { body } = this;
    if (!body || !this.list) return;
    const { got, sum } = this.count(this.now?.got);
    const put = (el: Element | null, m: Mixed): void => {
      const s = mixText(m);
      if (el && el.textContent !== s) el.replaceChildren(...mixNodes(m));
    };
    const { head, less } = this.totals({ got, sum });
    const all = body.querySelector('.cost-sum')!;
    if (typing) all.setAttribute('aria-busy', 'true');
    put(all, head);
    if (!typing) all.removeAttribute('aria-busy');
    const lack = body.querySelector<HTMLElement>('.cost-less')!;
    lack.replaceChildren(less);
    lack.hidden = !less;
    for (const { line, price, amount } of sum.lines) {
      const li = body.querySelector<HTMLElement>(`[data-line="${line.key}"]`);
      if (!li) continue;
      const wrong = this.bad.has(line.key);
      put(li.querySelector('.cost-amount'), amount === null ? [line.some && !wrong ? '넣지 않음' : '값 없음'] : [F(this.money(amount))]);
      const [own, shop] = [this.own.get(line.key), this.book.prices.get(line.key)];
      const other = own !== undefined && shop !== undefined && shop !== own && !wrong;
      const from: Mixed = price === null ? [] : own === undefined ? ['기억한 값'] : other ? mix`이 파일에 넣은 값입니다. 지금 기억한 값은 ${F(priceText(shop, this.book.currency, this.lang))}` : ['이 파일에 넣은 값'];
      const small = li.querySelector('.cost-from > small')!;
      if (from.length) small.setAttribute('data-i18n-skip', '');
      put(small, from);
      li.querySelector<HTMLElement>('.cost-back')!.hidden = !other;
      this.fault(li.querySelector('input')!, wrong, `cost-${line.key.replace(/[^\w]/g, '-')}`);
    }
    this.more.forEach((x, i) => this.fault(body.querySelector(`[data-cost="more-${i}"]`), !!x.typed.trim() && !x.price, ''));
    const error = body.querySelector<HTMLElement>('#cost-error')!;
    const wrong = body.querySelector<HTMLInputElement>('[aria-invalid]');
    error.hidden = !wrong;
    // 같은 까닭을 칠 때마다 다시 읽지 않게, 달라졌을 때만 바꾼다
    const why = wrong ? markHint(wrong.value, usesDecimalComma(this.lang)) || WRONG : '';
    if (this.wrongSaid !== why || !error.childNodes.length) error.replaceChildren(...(why ? [why] : []));
    this.wrongSaid = why;
    for (const x of body.querySelectorAll<HTMLButtonElement>('.cost-csv, .cost-print')) x.disabled = !sum.priced;
    body.querySelector<HTMLButtonElement>('.cost-export')!.disabled = !this.book.prices.size;
    body.querySelector<HTMLElement>('.cost-undo')!.hidden = !this.before;
    this.units(body.querySelector('.cost-units')!, sum);
    const said = [...this.said, ...(this.failed ? [['이 브라우저에 기억하지 못했습니다. 이 창에서만 씁니다.']] : [])];
    const el = body.querySelector<HTMLElement>('.cost-said')!;
    const told = JSON.stringify(said.map(mixText));
    if (el.dataset.told !== told) el.replaceChildren(...said.map((m) => h('p', { class: 'hint' }, ...mixNodes(m))));
    el.dataset.told = told;
  }
  private fault(input: HTMLInputElement | null, wrong: boolean, id: string): void {
    if (!input) return;
    if (wrong) input.setAttribute('aria-invalid', 'true');
    else input.removeAttribute('aria-invalid');
    const by = [id, ...(wrong ? ['cost-error'] : [])].filter(Boolean).join(' ');
    if (by) input.setAttribute('aria-describedby', by);
    else input.removeAttribute('aria-describedby');
  }
  private units(el: Element, sum: Costed): void {
    if (!sum.units.length || !sum.priced) return el.replaceChildren();
    const line = (name: Mixed, v: bigint, more: Mixed): HTMLElement => h('li', { class: 'cost-line', ...SKIP }, h('span', { class: 'cost-name' }, ...mixNodes(name)), h('span', { class: 'cost-amount' }, ...mixNodes([F(this.money(v))])), h('small', {}, ...mixNodes(more)));
    el.replaceChildren(
      h('h4', { class: 'nest-head' }, '가구마다의 값'),
      h('ul', { class: 'cost-list' }, ...sum.units.map((x) => line(this.unitName(x.unit), x.total, this.unitParts(x))), sum.more.length ? line([APART], sum.apart, ['그 밖의 비용']) : null),
      ...this.how().map((s) => hint(s)),
    );
  }
}
