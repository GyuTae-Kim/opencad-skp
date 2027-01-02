/**
 * 596차: 「판 부품」 탭의 「철물 목록」(누를 때 받는 조각) — 판도 각재도 아닌 그룹과 구성 요소를 종류마다, 가구마다 세어 보이고 CSV로 낸다. 작업 묶음(packview.ts)에도 넣는다. 무엇을 어느 층에서 세는지는 goods.ts가 말한다.
 * 가구를 만들려면 판과 각재 말고도 경첩과 손잡이, 레일을 사야 하는데, 전에는 「판이 아니어서 넣지 않은 것」의 수뿐이었다.
 *
 * - 처음에는 판도 각재도 아닌 것을 모두 센다. 소품 · 사람 · 가전을 빼는 것은 사람이다. 나무 조각일 수도 있는 작은 것은 따로 접어 두고 고른 것만 센다. 고른 것은 파일마다 기억한다(keep.ts)
 * - 가구마다의 수는 가구 나누기(furnview.ts)의 답 그대로다. 여러 가구에 걸친 것은 든 부품이 가장 많은 가구의 것이다
 * - 줄을 누르면 3D 보기에서 모두 강조하고 다시 누르면 푼다
 * - 597차: 철물로 센 것에 든 판과 각재는 부품 목록에서 빠진다(aside.ts). 끈 것의 조각은 나무 조각일 수 있어 목록으로 돌아오고, 소품이면 거기서도 뺄 수 있다. 빼는 것은 통째로 끌 수도 있다
 * - 597차: 줄마다 세는 층을 고른다: 안의 것마다, 이 묶음 하나로, 바깥 묶음 하나로. 큰 판만으로 된 가전처럼 줄에 나오지 않는 것은 3D 보기나 구성 탭에서 골라 하나로 센다
 * - 627차: 나무 조각인지 철물인지 모르는 작은 것을 「나무 조각」으로 정해 둔다. 세는 것은 그대로이고, 「가구마다 확인」에서 모르는 것으로 말하지 않는다. 철물로 켜면 정한 것은 풀린다
 * - 597차: 묶음마다의 크기와 처음의 층은 목록과 함께 온 표(PlateGoods)에서 읽는다. 없으면 여기서 짓는다
 */
import { apartsOf, pace } from './apartmesh';
import { selectedNode, type SkpDoc } from './doc';
import { h } from './dom';
import { fileText as F, joinMixed, mix, type Mixed, nameText } from './filetext';
import { fmtCount, fmtNum } from './format';
import type { FurnView, Unit } from './furnview';
import { type Good, type GoodKind, type Goods, goodsFrom, goodsTable, kindAt } from './goods';
import { mixNodes, mixText, uiText } from './i18n';
import type { Kept, KeptAside } from './keep';
import type { LoadKind } from './loadworld';
import { moreBtn } from './more';
import { unitText } from './owners';
import { groupSection, hint } from './panel';
import { noOf, runsOf, runText } from './partno';
import { nameOf, num, save, table, text } from './partscsv';
import { names, put } from './platetext';
import type { GoodsPicks, PlateGoods, PlateList } from './protocol';
import { plainUnit, usesDecimalComma, type UnitsDisplay } from './units';
import type { Lit } from './worksview';

/** 한 번에 그리는 줄의 수와, 한 줄에서 한 번에 보이는 바깥 묶음의 수 */
const [LINES, LEVELS] = [60, 6];
const SKIP = { 'data-i18n-skip': '' };
const NONE = '어느 가구에도 들지 않음';

/** 종류의 이름: 정의, 그룹이면 붙인 이름 */
const title = (k: Pick<GoodKind, 'def' | 'names'>): Mixed => (k.def ? [nameText(k.def)] : names(k));
const flips = (l: readonly Good[]): number => l.reduce((n, x) => n + (x.flip ? 1 : 0), 0);

/** 센 것의 CSV: 종류마다 한 줄. 가구를 나눴으면 끝에 가구마다의 칸 */
export function goodsCsv(kinds: readonly GoodKind[], rows: PlateList['rows'], units: readonly Unit[], unitOf: (x: Good) => Unit | null, u: UnitsDisplay, lang: string): string {
  const comma = usesDecimalComma(lang);
  const { per, name: unit } = plainUnit(u);
  const len = (mm: number): string => num(mm / per, Math.ceil(2 + Math.log10(per)), comma);
  const loose = units.length > 0 && kinds.some((k) => k.items.some((x) => !unitOf(x)));
  const say = (l: readonly string[]): string => text(l.map((s) => mixText([nameText(s)])).join(' / '));
  return table(
    ['정의', '이름', '개수', '뒤집어 놓은 개수', '가로(X)', '세로(Y)', '높이(Z)', '단위', '재질', '부품 번호', ...units.map((x) => ({ raw: unitText(x) })), ...(loose ? [NONE] : [])],
    kinds.map((k) => {
      const by = new Map<Unit | null, number>();
      for (const x of k.items) by.set(unitOf(x), (by.get(unitOf(x)) ?? 0) + 1);
      return [say(k.def ? [k.def] : []), say(k.names), String(k.items.length), String(flips(k.items)), ...k.size.map(len), text(unit), say(k.mats), text([...k.boards.keys()].map((row) => noOf(rows, row)).join(', ')), ...units.map((x) => String(by.get(x) ?? 0)), ...(loose ? [String(by.get(null) ?? 0)] : [])];
    }),
    comma,
  );
}

export class GoodsView {
  private list: PlateList | null = null;
  private goods: Goods | null = null;
  private job: Promise<boolean> | null = null;
  private turn = 0;
  private failed = false;
  /** 처음 값과 다르게 고른 종류들의 지문. 지금 목록에 없는 것(숨긴 것)도 둔다 */
  private changed = new Set<string>();
  /** 597차: 부품 목록에서도 빼는 소품, 안의 것마다 셀 묶음, 하나로 셀 묶음의 지문과, 철물의 조각을 부품 목록에 두는가 */
  private props = new Set<string>();
  private split = new Set<string>();
  private whole = new Set<string>();
  private bare = false;
  /** 627차: 나무 조각으로 정한 것들의 지문 */
  private timber = new Set<string>();
  /** 목록과 함께 온 표나 여기서 지은 것과, 초점을 되돌릴 칸 */
  private table: PlateGoods | null = null;
  private focus: { key: string; what: 'on' | 'prop' | 'level' | 'wood' } | { what: 'bare' | 'one' | 'woods' } | null = null;
  private open = false;
  private shown = [LINES, LINES];
  private at: GoodKind | null = null;
  private said: Mixed | null = null;
  private body: HTMLElement | null = null;
  private owners: { of: readonly Unit[]; at: Map<number, Unit> } | null = null;

  constructor(
    /** light: 3D 보기에서 강조한다(null이면 푼다). picked: 세는 것이 달라졌다(first: 처음 센 것뿐이고 고른 것은 그대로다 — 626차). recut(597차): 고른 것이 달라졌다. 이 파일에 기억하고, 부품 목록에서 빼는 것도 달라졌으면 목록을 다시 준다 */
    private readonly host: { track(format: 'csv'): void; light(x: Lit | null): void; picked(first?: true): void; recut?(part: Pick<Kept, 'goods' | 'aside'>): void; /** 631차: 모형에 그리지 않고 발주에 넣은 벽 고정: 이름과 개수 */ bought?(): readonly (readonly [string, number])[]; /** 632차: 발주에 넣은 가구 속의 조명 */ lamps?(): readonly (readonly [string, number])[]; /** 633차: 발주에 넣은 위에서 놓는 기구 */ drops?(): readonly (readonly [string, number])[] },
    private readonly d: SkpDoc,
    private readonly furn: FurnView,
  ) {
    this.apply(furn.kept?.goods ?? null, furn.kept?.aside ?? null);
  }

  /** table(597차): 목록과 함께 온 표. again: 같은 모형에서 뺄 것만 바뀌었다(편 줄은 그대로) */
  set(list: PlateList | null, table: PlateGoods | null = null, again = false): void {
    this.turn++;
    this.clear();
    [this.list, this.table, this.goods, this.job, this.failed, this.said, this.owners] = [list, table, null, null, false, again ? this.said : null, null];
    if (!again) this.shown = [LINES, LINES];
  }
  /** 이 파일에 기억한 대로(null이면 처음대로) */
  apply(keys: readonly string[] | null, aside: KeptAside | null = null): void {
    this.changed = new Set(keys);
    [this.props, this.split, this.whole, this.bare, this.timber] = [new Set(aside?.props), new Set(aside?.open), new Set(aside?.shut), !!aside?.bare, new Set(aside?.wood)];
    this.count();
    this.draw();
  }
  private picks(): GoodsPicks {
    const l = (key: 'goods' | 'props' | 'open' | 'shut', x: ReadonlySet<string>): GoodsPicks => (x.size ? { [key]: [...x] } : {});
    return { ...l('goods', this.changed), ...l('props', this.props), ...l('open', this.split), ...l('shut', this.whole), ...(this.bare ? { bare: true } : {}) };
  }
  /** 표에 고른 층을 입혀 센다 */
  private count(): void {
    const { list, table, furn, d } = this;
    if (list && table && this.goods) this.goods = goodsFrom(d.tree, list.turns, furn.aparts, table, this.picks());
    this.owners = null;
  }
  /** 처음이면 센다. 그사이 목록이 바뀌었거나 세지 못했으면 false */
  ready(): Promise<boolean> {
    return (this.job ??= this.start());
  }
  private async start(): Promise<boolean> {
    const { list, turn, furn, d } = this;
    if (!list) return false;
    try {
      await furn.ready();
      if (turn !== this.turn) return false;
      const aparts = furn.aparts.length ? furn.aparts : apartsOf(d, list);
      if (this.table?.pieces.length !== 3 * aparts.length) {
        const made = await pace(goodsTable(d, list, aparts), () => turn === this.turn);
        if (!made || turn !== this.turn) return false;
        this.table = made;
      }
      this.goods = goodsFrom(d.tree, list.turns, aparts, this.table!, this.picks());
    } catch (e) {
      console.error(e);
      if (turn !== this.turn) return false;
      this.failed = true;
    }
    this.draw();
    this.host.picked(true);
    return !this.failed;
  }
  /** 가구를 나눈 것이 달라졌다 */
  regroup(): void {
    this.draw();
  }
  private on(k: GoodKind): boolean {
    return k.board === this.changed.has(k.key);
  }
  /** 627차: 나무 조각인지 철물인지 아직 정하지 않은 것 */
  private unset(k: GoodKind): boolean {
    return k.board && !this.on(k) && !this.timber.has(k.key);
  }
  /** 세는 종류들. 아직 세지 않았으면 빈 목록 */
  get kinds(): GoodKind[] {
    return this.goods?.kinds.filter((k) => this.on(k)) ?? [];
  }
  /** 598차: 세어 두었다 */
  get known(): boolean {
    return !!this.goods;
  }
  /** 셀 것이 없다는 것을 안다 */
  get empty(): boolean {
    return !!this.goods && !this.kinds.length;
  }
  private readonly unitOf = (x: Good): Unit | null => {
    const { units } = this.furn;
    if (this.owners?.of !== units) this.owners = { of: units, at: new Map(units.flatMap((u) => u.own.map((i): [number, Unit] => [i, u]))) };
    const by = new Map<Unit | null, number>();
    for (const i of x.own) { const u = this.owners!.at.get(i) ?? null; by.set(u, (by.get(u) ?? 0) + 1); }
    return [...by].reduce((a, b) => (b[1] > a[1] ? b : a))[0];
  };
  /** 598차: 재료비 셈(costview.ts)에 쓸 것. 세는 종류마다의 이름과 크기, 가구마다의 개수 */
  usage(): { key: string; say: Mixed; n: number; by: Map<Unit | null, number>; /** 610차: 모은 현장과 장부에 적는 이름(언어를 바꿔도 같게 앱의 말을 섞지 않는다). flip: 뒤집어 놓은 것 */ title: string; size: readonly number[]; mats: readonly string[]; flip: number }[] {
    return this.kinds.map((k) => {
      const by = new Map<Unit | null, number>();
      for (const x of k.items) by.set(this.unitOf(x), (by.get(this.unitOf(x)) ?? 0) + 1);
      return { key: k.key, say: joinMixed([title(k), [F(this.size(k))], ...(k.mats.length ? [mix`재질 ${joinMixed(k.mats.map((x) => [nameText(x)]), ', ')}`] : [])]), n: k.items.length, by, title: k.def || `${k.names.slice(0, 3).join(', ')}${k.names.length > 3 ? ` +${k.names.length - 3}` : ''}`, size: k.size, mats: k.mats, flip: flips(k.items) };
    });
  }
  /** 603차: 세는 것 하나하나(조립 설명서). 이름과 든 부품들 */
  items(): { name: Mixed; own: readonly number[] }[] {
    return this.kinds.flatMap((k) => { const name = joinMixed([title(k), [F(this.size(k))]]); return k.items.map((x) => ({ name, own: x.own })); });
  }
  /** 626차: 나무 조각일 수도 있어 세지 않은 작은 것들. 경첩이나 레일이면 문과 서랍이 몸통에 붙은 것으로 보인다. 나무 조각으로 정한 것은 빼고(627차) */
  unsure(): { name: Mixed; unit: Unit | null; own: readonly number[] }[] {
    return (this.goods?.kinds ?? []).flatMap((k) => (this.unset(k) ? k.items.map((x) => ({ name: title(k), unit: this.unitOf(x), own: x.own })) : []));
  }
  /** 606차: 세는 종류마다 하나하나가 든 가구(포장과 출고). 가구를 나누지 않았으면 0번이다 */
  loads(): LoadKind[] {
    return this.kinds.map((k) => ({ key: k.key, name: joinMixed([title(k), [F(this.size(k))]]), size: k.size, items: k.items.map((x) => ({ unit: this.unitOf(x)?.no ?? 0, own: x.own })) }));
  }
  /** 그 가구에 드는 종류들 */
  private inside(u: Unit): { k: GoodKind; items: Good[] }[] {
    return this.kinds.flatMap((k) => { const items = k.items.filter((x) => this.unitOf(x) === u); return items.length ? [{ k, items }] : []; });
  }
  /** 그 가구에 드는 것의 표시: 모양이 같은 가구라도 철물의 정의가 다르면 다르다 */
  mark(u: Unit): string {
    return this.inside(u).map(({ k, items }) => `${k.key}×${items.length}`).join();
  }

  // ───────────────────────── 글 ─────────────────────────

  private size(k: GoodKind): string {
    const { per, name } = plainUnit(this.d.units);
    return `${k.size.map((v) => fmtNum(v / per, 1 + Math.ceil(Math.log10(per)))).join(' × ')} ${name}`;
  }
  /** 이름 · 재질 */
  private about(k: GoodKind): Mixed[] {
    const own = k.def && k.names.some((s) => s !== k.def) ? k.names : [];
    return [...(own.length ? [mix`이름 ${F(mixText(names({ names: [...own] })))}`] : []), ...(k.mats.length ? [mix`재질 ${joinMixed(k.mats.map((x) => [nameText(x)]), ', ')}`] : [])];
  }
  /** 뒤집어 놓은 수와 부품 목록의 번호 */
  private notes(k: GoodKind, items: readonly Good[]): Mixed[] {
    const n = flips(items);
    const nos = [...k.boards.keys()].map((row) => noOf(this.list!.rows, row)).sort((a, b) => a - b);
    return [...(n ? [[`뒤집어 놓은 것 ${fmtCount(n)}개`]] : []), ...(nos.length ? [[`부품 ${runText(runsOf(nos))}번으로도 셈`]] : [])];
  }
  /** 가구마다의 수. 나누지 않았으면 빈 글 */
  private shares(k: GoodKind): Mixed {
    const { units } = this.furn;
    if (!units.length) return [];
    const by = new Map<Unit | null, number>();
    for (const x of k.items) by.set(this.unitOf(x), (by.get(this.unitOf(x)) ?? 0) + 1);
    return joinMixed([...units.flatMap((u): Mixed[] => (by.has(u) ? [[F(mixText([`가구 ${u.no}에 ${fmtCount(by.get(u)!)}개`]))]] : [])), ...(by.has(null) ? [[F(mixText([`어느 가구에도 들지 않음 ${fmtCount(by.get(null)!)}개`]))]] : [])], ', ');
  }
  private sum(): Mixed {
    const { kinds } = this;
    const off = this.goods!.kinds.reduce((n, k) => n + (!k.board && !this.on(k) ? 1 : 0), 0);
    return joinMixed([[kinds.length ? `철물 ${fmtCount(kinds.length)}종, 모두 ${fmtCount(kinds.reduce((n, k) => n + k.items.length, 0))}개` : '세는 것이 없습니다.'], ...(off ? [[`뺀 것 ${fmtCount(off)}종`]] : [])]);
  }

  /** 631차: 모형에는 없고 「벽에 다는 장의 고정」에서 발주에 넣은 것 */
  private fixes(l = this.host.bought?.() ?? []): Mixed[] {
    return l.map(([name, n]) => mix`${name ? F(name) : put(['이름 없는 고정'])} × ${F(fmtCount(n))}`);
  }

  /** 632차: 모형에 그리지 않은 것들: 어디서 넣었는지와 함께 */
  private extras(): [string, Mixed[]][] {
    return ([[FIXES, this.fixes()], [LAMPS, this.fixes([...(this.host.lamps?.() ?? [])])], [DROPS, this.fixes([...(this.host.drops?.() ?? [])])]] as [string, Mixed[]][]).filter(([, l]) => l.length);
  }

  // ───────────────────────── 인쇄 ─────────────────────────

  /** 작업 묶음에 넣을 쪽. unit: 그 가구의 것만(name은 쪽의 제목). 셀 것이 없으면 null */
  pack(o: { unit?: Unit; name?: Mixed; each?: boolean } = {}): HTMLElement | null {
    const { units } = this.furn;
    const rows = o.unit ? this.inside(o.unit) : this.kinds.map((k) => ({ k, items: k.items }));
    if (!rows.length) return null;
    const lines = rows.map(({ k, items }) => ({ k, items, more: [...this.about(k), ...this.notes(k, items)] }));
    const [shared, noted] = [!o.unit && units.length > 0, lines.some((x) => x.more.length)];
    const td = (cls: string, m: Mixed): HTMLElement => h('td', cls ? { class: cls } : {}, ...mixNodes(m));
    return h(
      'div',
      { class: 'print-list print-table print-goods' },
      h('h1', {}, ...(o.name ? mixNodes(o.name) : [uiText('철물 목록')])),
      o.each ? h('p', {}, uiText('개수는 가구 하나에 드는 것입니다.')) : null,
      h(
        'table',
        {},
        h('thead', {}, h('tr', {}, ...['이름', '크기', '개수', ...(shared ? ['가구'] : []), ...(noted ? ['비고'] : [])].map((x) => h('th', {}, uiText(x))))),
        h('tbody', {}, ...lines.map(({ k, items, more }) => h('tr', {}, td('is-name', title(k)), td('is-size', [F(this.size(k))]), td('', [`${fmtCount(items.length)}개`]), shared ? td('is-name', this.shares(k)) : null, noted ? td('is-name', joinMixed(more)) : null))),
      ),
      lines.some((x) => flips(x.items)) ? h('p', { class: 'draw-how' }, uiText(FLIPS)) : null,
      ...(o.unit ? [] : this.extras().map(([title, l]) => h('p', {}, uiText(title), ': ', ...mixNodes(joinMixed(l, ', '))))),
    );
  }

  // ───────────────────────── 강조 ─────────────────────────

  now(): Lit | null {
    return this.at && { nodes: this.at.items.map((x) => x.node) };
  }
  clear(): void {
    this.at = null;
    this.tint();
  }
  private tint(): void {
    for (const b of this.body?.querySelectorAll<HTMLElement>('.goods-row') ?? []) b.setAttribute('aria-pressed', String(!!this.at && b.dataset.goods === this.at.key));
  }

  // ───────────────────────── 탭 ─────────────────────────

  /** 세는 것을 고쳤다: 적고, 상태만 다시 쓴다(칸의 초점은 그대로) */
  private pick(l: readonly GoodKind[], on: boolean): void {
    for (const k of l) if (this.on(k) !== on) { if (!this.changed.delete(k.key)) this.changed.add(k.key); if (on) this.timber.delete(k.key); }
    this.said = null;
    this.tell();
    this.put();
  }
  /** 627차: 나무 조각으로 정하거나 푼다. 부품 목록은 그대로다 */
  private settle(l: readonly GoodKind[], on: boolean): void {
    for (const k of l) if (on) this.timber.add(k.key); else this.timber.delete(k.key);
    this.said = null;
    this.tell();
    this.put();
  }
  /** 고른 것을 적고, 쓰는 쪽에 알린다 */
  private put(): void {
    const { goods, ...picks } = this.picks();
    const part = { goods: goods && [...goods], aside: { ...picks, ...(this.timber.size ? { wood: [...this.timber] } : {}) } };
    this.host.picked();
    if (this.host.recut) this.host.recut(part);
    else void this.furn.remember(() => part);
  }
  /** 597차: 층을 바꾼다. keys의 묶음을 하나로(whole), 아니면 안의 것마다 */
  private level(keys: readonly string[], whole: boolean): void {
    // 지금과 반대로 고른 것이 있으면 그것을 거두면 처음대로다
    const [less, more] = whole ? [this.split, this.whole] : [this.whole, this.split];
    for (const key of keys) if (!less.delete(key)) more.add(key);
    this.clear();
    this.count();
    this.said = null;
  }
  /** 597차: 3D 보기나 구성 탭에서 고른 묶음을 하나로 센다 */
  private one(): void {
    const node = selectedNode(this.d, this.d.selection);
    const key = node === null || node < 0 || !this.table ? null : kindAt(this.table, node);
    this.focus = { what: 'one' };
    if (key === null) this.said = [node === null || node < 0 ? '3D 보기나 구성 탭에서 그룹이나 구성 요소를 하나 고른 뒤 누르세요.' : '고른 묶음에는 셀 형상이 없습니다.'];
    else {
      const has = (): GoodKind | undefined => this.goods!.kinds.find((k) => k.key === key);
      if (!has()) this.level([key], true);
      const k = has();
      if (!k) this.whole.delete(key);
      else if (!this.on(k) && !this.changed.delete(key)) this.changed.add(key);
      this.said = k ? mix`하나로 셈: ${F(mixText(title(k)))} ${fmtCount(k.items.length)}개` : ['바깥 묶음을 이미 하나로 셉니다.'];
      if (k) {
        this.draw();
        this.put();
      }
    }
    this.tell();
    this.refocus();
  }
  /** 640차: 사람이 레일이라고 한 부품들을 철물로 센다(insideview.ts). 묶지 않은 형상이 있으면 셀 수 없다: 그대로 두고 false */
  async adopt(own: readonly number[]): Promise<boolean> {
    if (!(await this.ready()) || !this.table) return false;
    const keys = [...new Set(own.map((i) => { const { node } = this.furn.aparts[i]!; return node < 0 ? null : kindAt(this.table!, node); }))];
    if (!keys.length || keys.some((k) => k === null)) return false;
    for (const key of keys as string[]) {
      const of = (): GoodKind | undefined => this.goods!.kinds.find((k) => k.key === key);
      if (!of()) this.level([key], true);
      const k = of();
      if (k && !this.on(k) && !this.changed.delete(key)) this.changed.add(key);
      this.timber.delete(key);
    }
    this.draw();
    this.put();
    return true;
  }
  /** 다시 그린 뒤 고치던 칸으로 */
  refocus(): void {
    const { focus: f, body } = this;
    if (!f || !body?.isConnected) return;
    const q = 'key' in f ? [...body.querySelectorAll<HTMLElement>(`[data-what="${f.what}"]`)].find((x) => x.dataset.key === f.key) : body.querySelector<HTMLElement>(f.what === 'bare' ? '.goods-bare input' : f.what === 'one' ? '.goods-one' : '.goods-woods');
    q?.focus({ preventScroll: true });
    // 묶은 줄은 다른 자리로 간다(많은 것부터)
    q?.scrollIntoView?.({ block: 'nearest' });
  }
  private tell(): void {
    const { body, goods } = this;
    if (!body || !goods) return;
    const put = (q: string, m: Mixed | null): void => {
      const el = body.querySelector(q);
      const s = m ? mixText(m) : '';
      if (el && el.textContent !== s) el.replaceChildren(...(m ? mixNodes(m) : []));
    };
    if (goods.kinds.length) put('.goods-sum', this.sum());
    put('.goods-said', this.said);
    const main = goods.kinds.filter((k) => !k.board);
    const all = body.querySelector<HTMLButtonElement>('.goods-all');
    if (all) all.textContent = main.every((k) => this.on(k)) ? '모두 끄기' : '모두 고르기';
    const csv = body.querySelector<HTMLButtonElement>('.goods-csv');
    if (csv) csv.disabled = !this.kinds.length;
    for (const x of body.querySelectorAll<HTMLInputElement>('.goods-pick > input')) x.checked = this.on(goods.kinds[Number(x.dataset.k)]!);
    for (const x of body.querySelectorAll<HTMLInputElement>('.goods-wood > input')) {
      const k = goods.kinds[Number(x.dataset.k)]!;
      x.checked = this.timber.has(k.key);
      x.parentElement!.hidden = this.on(k);
    }
    const small = goods.kinds.filter((k) => k.board);
    const [open, woods] = [small.filter((k) => this.unset(k)).length, body.querySelector<HTMLButtonElement>('.goods-woods')];
    put('.goods-maybe > summary', [`판이나 각재로 센 작은 것 ${fmtCount(small.length)}종, 정하지 않은 것 ${fmtCount(open)}종`]);
    if (woods) woods.textContent = open ? '남은 것을 모두 나무 조각으로 정하기' : '나무 조각으로 정한 것 모두 풀기';
    // 철물로 세면 그 조각은 늘 빠지므로 묻지 않는다
    for (const x of body.querySelectorAll<HTMLInputElement>('.goods-prop > input')) {
      const k = goods.kinds[Number(x.dataset.k)]!;
      x.checked = this.props.has(k.key);
      x.parentElement!.hidden = this.bare || this.on(k);
    }
  }
  private rows(which: 0 | 1): HTMLElement[] {
    const { kinds } = this.goods!;
    const own = kinds.flatMap((k, i) => (k.board === !!which ? [i] : []));
    const ul = h('ul', { class: 'furn-list goods-list' });
    const add = (n: number): HTMLElement => {
      const i = own[n]!;
      const k = kinds[i]!;
      const box = h('input', { type: 'checkbox', 'data-k': i, 'data-key': k.key, 'data-what': 'on', 'aria-label': '철물로 셈', 'aria-describedby': `goods-${i}` });
      box.addEventListener('change', () => {
        this.focus = { key: k.key, what: 'on' };
        this.pick([k], box.checked);
      });
      const b = h('button', { class: 'cmp-row furn-row sum-row goods-row', type: 'button', 'data-goods': k.key, 'aria-pressed': String(this.at === k) }, h('span', { class: 'cmp-name', id: `goods-${i}`, ...SKIP }, ...mixNodes(title(k))), h('span', { class: 'count' }, `${fmtCount(k.items.length)}개`), h('small', SKIP, ...mixNodes(joinMixed([[F(this.size(k))], ...this.about(k), ...this.notes(k, k.items), ...(k.wood > [...k.boards.values()].reduce((s, v) => s + v, 0) ? [[`부품 목록에서 뺀 조각 ${fmtCount(k.wood - [...k.boards.values()].reduce((s, v) => s + v, 0))}개`]] : []), ...(this.furn.units.length ? [this.shares(k)] : [])]))));
      b.addEventListener('click', () => {
        this.at = this.at === k ? null : k;
        this.tint();
        this.host.light(this.now());
      });
      ul.append(h('li', { class: 'furn-line' }, h('label', { class: 'goods-pick' }, box), b, this.more(k, i)));
      return box;
    };
    const to = Math.min(this.shown[which]!, own.length);
    for (let n = 0; n < to; n++) add(n);
    const more = moreBtn(own.length, to, LINES, (from, end) => {
      this.shown[which] = end;
      const first = add(from);
      for (let n = from + 1; n < end; n++) add(n);
      this.tell();
      return first;
    });
    return [ul, ...(more ? [more] : [])];
  }
  /** 597차: 줄 아래의 세는 층과, 소품의 조각을 부품 목록에서 뺄지 */
  private more(k: GoodKind, i: number): HTMLElement | null {
    const parts: HTMLElement[] = [];
    if (k.inner || k.ups.length) {
      /** to: 하나로 셀 바깥 묶음. 없으면 이 묶음의 안을 */
      const go = (to: GoodKind['ups'][number] | null): HTMLElement => {
        const b = h('button', { class: 'mini-btn', type: 'button', ...SKIP }, ...(to ? mixNodes(mix`바깥 묶음 「${F(mixText(title(to)))}」 하나로 세기`) : [uiText('안의 것마다 세기')]));
        b.addEventListener('click', () => {
          this.level(to ? to.keys : [k.key], !!to);
          // 이 줄이 없어진다: 그 자리에 온 줄로
          const now = this.goods!.kinds.find((x) => (to ? to.keys.includes(x.key) : x.ups.some((u) => u.keys.includes(k.key))));
          this.focus = now ? { key: now.key, what: 'level' } : null;
          this.draw();
          this.refocus();
          this.put();
        });
        return b;
      };
      const acts = h('div', { class: 'file-acts' }, ...(k.inner ? [go(null)] : []), ...k.ups.slice(0, LEVELS).map(go));
      const more = moreBtn(k.ups.length, Math.min(k.ups.length, LEVELS), LEVELS, (from, to) => {
        const l = k.ups.slice(from, to).map(go);
        for (const b of l) acts.insertBefore(b, acts.querySelector(':scope > .more-btn'));
        return l[0]!;
      });
      if (more) acts.append(more);
      parts.push(h('details', { class: 'goods-level' }, h('summary', { 'data-key': k.key, 'data-what': 'level', 'aria-describedby': `goods-${i}` }, '세는 층 바꾸기'), acts));
    }
    if (k.board) {
      const box = h('input', { type: 'checkbox', 'data-k': i, 'data-key': k.key, 'data-what': 'wood', 'aria-describedby': `goods-${i}` });
      box.addEventListener('change', () => { this.focus = { key: k.key, what: 'wood' }; this.settle([k], box.checked); });
      parts.push(h('label', { class: 'goods-wood' }, box, h('span', {}, '철물이 아니라 나무 조각')));
    }
    if (k.wood) {
      const box = h('input', { type: 'checkbox', 'data-k': i, 'data-key': k.key, 'data-what': 'prop', 'aria-describedby': `goods-${i}` });
      box.addEventListener('change', () => {
        this.focus = { key: k.key, what: 'prop' };
        if (box.checked) this.props.add(k.key);
        else this.props.delete(k.key);
        this.put();
      });
      parts.push(h('label', { class: 'goods-prop' }, box, h('span', {}, '소품이라 부품 목록에서도 빼기')));
    }
    return parts.length ? h('div', { class: 'goods-more' }, ...parts) : null;
  }
  /** 묶음의 안을 다시 그린다 */
  private draw(): void {
    const { body, goods, d } = this;
    if (!body || !this.list) return;
    if (!goods) return body.replaceChildren(h('p', { class: this.failed ? 'nest-error' : 'cmp-status', role: this.failed ? 'alert' : 'status' }, this.failed ? '철물을 세지 못했습니다.' : '철물을 세는 중…'));
    const { kinds, loose } = goods;
    const [main, maybe] = [kinds.filter((k) => !k.board), kinds.filter((k) => k.board)];
    const all = h('button', { class: 'mini-btn goods-all', type: 'button' });
    all.addEventListener('click', () => this.pick(main, !main.every((k) => this.on(k))));
    const csv = h('button', { class: 'mini-btn goods-csv', type: 'button' }, '철물 CSV 받기');
    csv.addEventListener('click', () => {
      const name = nameOf(d.name, '-hardware.csv');
      save(goodsCsv(this.kinds, this.list!.rows, this.furn.units, this.unitOf, d.units, document.documentElement.lang), name);
      this.said = [F(name)];
      this.tell();
      if (this.furn.units.length) this.furn.pin();
      this.host.track('csv');
    });
    const woods = h('button', { class: 'mini-btn goods-woods', type: 'button' });
    woods.addEventListener('click', () => {
      this.focus = { what: 'woods' };
      const left = maybe.filter((k) => this.unset(k));
      this.settle(left.length ? left : maybe, left.length > 0);
    });
    const small = h('details', { class: 'nest-turns goods-maybe', open: this.open }, h('summary', SKIP), hint('상자 하나로 그린 손잡이나 발굽처럼, 나무 조각인지 철물인지 모양으로는 알 수 없는 것입니다. 철물이면 켜세요. 켜면 「부품」 목록과 원판 배치에서 빠집니다. 나무 조각이면 그렇게 정해 두세요: 「가구마다 확인」에서 모르는 것으로 남지 않습니다.'), ...(maybe.length ? [...this.rows(1), h('div', { class: 'file-acts' }, woods)] : []));
    small.addEventListener('toggle', () => (this.open = small.open));
    const bare = h('input', { type: 'checkbox' });
    bare.checked = !this.bare;
    bare.addEventListener('change', () => {
      this.bare = !bare.checked;
      this.focus = { what: 'bare' };
      this.tell();
      this.put();
    });
    const one = h('button', { class: 'mini-btn goods-one', type: 'button' }, '고른 묶음을 하나로 세기');
    one.addEventListener('click', () => this.one());
    body.replaceChildren(
      hint('판이나 각재로 세지 않은 그룹과 구성 요소를 종류마다 셉니다. 무엇이 철물인지는 파일에 없으니 소품이나 사람, 가전처럼 셀 것이 아닌 것은 끄세요. 고른 것은 이 파일의 것으로 이 브라우저에 기억합니다.'),
      h('p', { class: 'cmp-status goods-sum', role: 'status', ...SKIP }, ...(kinds.length ? [] : [uiText('판이나 각재로 세지 않은 그룹이나 구성 요소가 없습니다.')])),
      ...(kinds.length ? [hint('줄을 누르면 3D 보기에서 모두 강조합니다. 다시 누르면 강조를 풉니다.')] : []),
      ...(main.length ? this.rows(0) : []),
      ...(maybe.length ? [small] : []),
      ...(kinds.some((k) => k.wood) ? [h('label', { class: 'prow opt goods-bare' }, bare, h('span', { class: 'name' }, '철물로 센 것의 조각을 부품 목록에서 빼기')), hint('경첩의 컵이나 봉 손잡이처럼 판이나 각재로도 읽히는 조각입니다. 빼면 부품 번호와 이름표, 배치, 가공 도면, CSV에서 모두 빠집니다. 이미 뽑은 번호는 그대로입니다.')] : []),
      h('div', { class: 'file-acts' }, ...(kinds.length ? [csv] : []), ...(main.length ? [all] : []), one),
      h('p', { class: 'hint goods-said', role: 'status', ...SKIP }),
      ...this.extras().flatMap(([title, l]) => [h('h4', { class: 'nest-head' }, title), h('ul', { class: 'nest-lots', ...SKIP }, ...l.map((m) => h('li', {}, ...mixNodes(m))))]),
      hint('한 세트로 사는 것은 바깥 묶음 하나로, 묶어 두기만 한 것은 안의 것마다 세게 바꾸세요. 줄에 나오지 않는 가전처럼 큰 판으로 그린 것은 3D 보기나 구성 탭에서 고른 뒤 「고른 묶음을 하나로 세기」를 누르세요.'),
      ...(kinds.length ? [hint('여러 조각으로 그린 철물은 바깥 묶음 하나로 셉니다. 서로 떨어진 것들을 모아 두기만 한 묶음은 그 안의 것을 저마다 셉니다. 크기는 묶음의 축으로 잰 것이고, 늘인 것과 재질을 달리 칠한 것은 다른 줄입니다.')] : []),
      ...(main.some((k) => k.boards.size) ? [hint('부품 번호가 적힌 것은 든 조각이 판이나 각재로도 읽혀 「부품」 목록과 원판 배치, 각재 자르기에도 들어 있습니다.')] : []),
      ...(kinds.some((k) => flips(k.items)) ? [hint(FLIPS)] : []),
      ...(loose ? [hint(`그룹이나 구성 요소로 묶지 않은 형상 ${fmtCount(loose)}개는 세지 않았습니다. SketchUp에서 묶어 저장하면 셉니다.`)] : []),
    );
    this.tell();
  }
  render(host: HTMLElement): void {
    if (!this.list) return;
    this.body = h('div', { class: 'nest goods cmp-list' });
    host.append(groupSection('철물 목록', this.body));
    this.draw();
    void this.ready();
  }
}
const FIXES = '「벽에 다는 장의 고정」에서 발주에 넣은 것';
const LAMPS = '「가구 속의 조명」에서 발주에 넣은 것';
const DROPS = '「위에서 놓는 인덕션과 개수대」에서 발주에 넣은 것';
const FLIPS = '뒤집어 놓은 것은 거울에 비친 모양입니다. 왼쪽과 오른쪽이 다른 경첩이나 레일은 나눠 사고, 좌우가 같은 것은 모두 같은 물건입니다.';
