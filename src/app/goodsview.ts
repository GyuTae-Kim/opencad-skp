/**
 * 596차: 「판 부품」 탭의 「철물 목록」(누를 때 받는 조각) — 판도 각재도 아닌 그룹과 구성 요소를 종류마다, 가구마다 세어 보이고 CSV로 낸다. 작업 묶음(packview.ts)에도 넣는다. 무엇을 어느 층에서 세는지는 goods.ts가 말한다.
 * 가구를 만들려면 판과 각재 말고도 경첩과 손잡이, 레일을 사야 하는데, 전에는 「판이 아니어서 넣지 않은 것」의 수뿐이었다.
 *
 * - 처음에는 판도 각재도 아닌 것을 모두 센다. 소품 · 사람 · 가전을 빼는 것은 사람이다. 나무 조각일 수도 있는 작은 것은 따로 접어 두고 고른 것만 센다. 고른 것은 파일마다 기억한다(keep.ts)
 * - 가구마다의 수는 가구 나누기(furnview.ts)의 답 그대로다. 여러 가구에 걸친 것은 든 부품이 가장 많은 가구의 것이다
 * - 줄을 누르면 3D 보기에서 모두 강조하고 다시 누르면 푼다
 */
import { apartsOf, pace } from './apartmesh';
import type { SkpDoc } from './doc';
import { h } from './dom';
import { fileText as F, joinMixed, mix, type Mixed, nameText } from './filetext';
import { fmtCount, fmtNum } from './format';
import type { FurnView, Unit } from './furnview';
import { type Good, type GoodKind, type Goods, goodsOf } from './goods';
import { mixNodes, mixText, uiText } from './i18n';
import { moreBtn } from './more';
import { unitText } from './owners';
import { groupSection, hint } from './panel';
import { noOf, runsOf, runText } from './partno';
import { nameOf, num, save, table, text } from './partscsv';
import { names } from './platetext';
import type { PlateList } from './protocol';
import { plainUnit, usesDecimalComma, type UnitsDisplay } from './units';
import type { Lit } from './worksview';

/** 한 번에 그리는 줄의 수 */
const LINES = 60;
const SKIP = { 'data-i18n-skip': '' };
const NONE = '어느 가구에도 들지 않음';

/** 종류의 이름: 정의, 그룹이면 붙인 이름 */
const title = (k: GoodKind): Mixed => (k.def ? [nameText(k.def)] : names(k));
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
  private open = false;
  private shown = [LINES, LINES];
  private at: GoodKind | null = null;
  private said: Mixed | null = null;
  private body: HTMLElement | null = null;
  private owners: { of: readonly Unit[]; at: Map<number, Unit> } | null = null;

  constructor(
    /** light: 3D 보기에서 강조한다(null이면 푼다). picked: 세는 것이 달라졌다 */
    private readonly host: { track(format: 'csv'): void; light(x: Lit | null): void; picked(): void },
    private readonly d: SkpDoc,
    private readonly furn: FurnView,
  ) {
    this.apply(furn.kept?.goods ?? null);
  }

  set(list: PlateList | null): void {
    this.turn++;
    this.clear();
    [this.list, this.goods, this.job, this.failed, this.said, this.owners] = [list, null, null, false, null, null];
    this.shown = [LINES, LINES];
  }
  /** 이 파일에 기억한 대로(null이면 처음대로) */
  apply(keys: readonly string[] | null): void {
    this.changed = new Set(keys);
    this.draw();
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
      const got = await pace(goodsOf(d, list, furn.aparts.length ? furn.aparts : apartsOf(d, list)), () => turn === this.turn);
      if (!got || turn !== this.turn) return false;
      this.goods = got;
    } catch (e) {
      console.error(e);
      if (turn !== this.turn) return false;
      this.failed = true;
    }
    this.draw();
    this.host.picked();
    return !this.failed;
  }
  /** 가구를 나눈 것이 달라졌다 */
  regroup(): void {
    this.draw();
  }
  private on(k: GoodKind): boolean {
    return k.board === this.changed.has(k.key);
  }
  /** 세는 종류들. 아직 세지 않았으면 빈 목록 */
  get kinds(): GoodKind[] {
    return this.goods?.kinds.filter((k) => this.on(k)) ?? [];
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
    for (const k of l) if (this.on(k) !== on) { if (!this.changed.delete(k.key)) this.changed.add(k.key); }
    const keys = [...this.changed];
    this.furn.remember(() => ({ goods: keys.length ? keys : undefined }));
    this.said = null;
    this.tell();
    this.host.picked();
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
  }
  private rows(which: 0 | 1): HTMLElement[] {
    const { kinds } = this.goods!;
    const own = kinds.flatMap((k, i) => (k.board === !!which ? [i] : []));
    const ul = h('ul', { class: 'furn-list goods-list' });
    const add = (n: number): HTMLElement => {
      const i = own[n]!;
      const k = kinds[i]!;
      const box = h('input', { type: 'checkbox', 'data-k': i, 'aria-label': '철물로 셈', 'aria-describedby': `goods-${i}` });
      box.addEventListener('change', () => this.pick([k], box.checked));
      const b = h('button', { class: 'cmp-row furn-row sum-row goods-row', type: 'button', 'data-goods': k.key, 'aria-pressed': String(this.at === k) }, h('span', { class: 'cmp-name', id: `goods-${i}`, ...SKIP }, ...mixNodes(title(k))), h('span', { class: 'count' }, `${fmtCount(k.items.length)}개`), h('small', SKIP, ...mixNodes(joinMixed([[F(this.size(k))], ...this.about(k), ...this.notes(k, k.items), ...(this.furn.units.length ? [this.shares(k)] : [])]))));
      b.addEventListener('click', () => {
        this.at = this.at === k ? null : k;
        this.tint();
        this.host.light(this.now());
      });
      ul.append(h('li', { class: 'furn-line' }, h('label', { class: 'goods-pick' }, box), b));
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
    const small = h('details', { class: 'nest-turns goods-maybe', open: this.open }, h('summary', {}, `판이나 각재로 센 작은 것 ${fmtCount(maybe.length)}종`), hint('상자 하나로 그린 손잡이나 발굽처럼, 나무 조각인지 철물인지 모양으로는 알 수 없는 것입니다. 철물이면 켜세요. 켜도 「부품」 목록과 원판 배치에서는 빠지지 않습니다.'), ...(maybe.length ? this.rows(1) : []));
    small.addEventListener('toggle', () => (this.open = small.open));
    body.replaceChildren(
      hint('판이나 각재로 세지 않은 그룹과 구성 요소를 종류마다 셉니다. 무엇이 철물인지는 파일에 없으니 소품이나 사람, 가전처럼 셀 것이 아닌 것은 끄세요. 고른 것은 이 파일의 것으로 이 브라우저에 기억합니다.'),
      h('p', { class: 'cmp-status goods-sum', role: 'status', ...SKIP }, ...(kinds.length ? [] : [uiText('판이나 각재로 세지 않은 그룹이나 구성 요소가 없습니다.')])),
      ...(kinds.length ? [hint('줄을 누르면 3D 보기에서 모두 강조합니다. 다시 누르면 강조를 풉니다.')] : []),
      ...(main.length ? this.rows(0) : []),
      ...(maybe.length ? [small] : []),
      ...(kinds.length ? [h('div', { class: 'file-acts' }, csv, ...(main.length ? [all] : [])), h('p', { class: 'hint goods-said', role: 'status', ...SKIP })] : []),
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
const FLIPS = '뒤집어 놓은 것은 거울에 비친 모양입니다. 왼쪽과 오른쪽이 다른 경첩이나 레일은 나눠 사고, 좌우가 같은 것은 모두 같은 물건입니다.';
