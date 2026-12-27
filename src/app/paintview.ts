/**
 * 622차: 「판 부품」 탭의 「칠하기」(누를 때 받는 조각) — 칠할 부품과 면을 고르면 넓이와 도료의 양, 살 통, 말릴 자리와 나눠 칠하는 횟수를 보인다. 면마다의 넓이와 가려진 데는 convert/coats.ts, 고르기와 도료의 셈은 paintjob.ts, 표와 그림은 paintpaper.ts, 3D의 색은 paintstand.ts, 기억은 paintstore.ts다.
 * 전에는 어느 면을 칠할지, 도료가 얼마나 들지를 감으로 정했다.
 *
 * - 처음에는 아무 부품도 고르지 않았고 도료의 칸도 비어 있다: 앱이 짐작하지 않는다. 재질을 고르면 그 재질의 부품의 앞 · 뒤 · 옆이고, 다른 부품에 붙어 가려지는 데는 뺀다. 얼마나 뺐는지 말하고, 부품마다 면을 고치거나 붙는 데까지 칠할 수 있다
 * - 살 통은 「재료비 셈」의 한 갈래로, 칠할 넓이는 「공정 시간과 납기」에 끼운 공정으로 간다. 견적서는 재료비의 합을 쓴다
 * - 새로 자를 부품만 고른 때(recut.ts)에는 그 부품만 센다
 */
import type { Viewer3d } from 'opencad-viewer3d';
import { type Coat, type CoatPiece, coatsOf } from '../convert/coats';
import { pace } from './apartmesh';
import { safeStorage } from './backdrop';
import { paintKey } from './costkey';
import type { CostLine } from './costs';
import type { Bought } from './costview';
import type { SkpDoc } from './doc';
import { h } from './dom';
import { downloadBlob } from './exporter';
import { fileText as F, joinMixed, mix, type Mixed, nameText } from './filetext';
import { fmtCount, fmtNum, nameOrder } from './format';
import type { FurnView, Unit } from './furnview';
import type { GoodsView } from './goodsview';
import { mixNodes, mixText, uiText } from './i18n';
import { readPrice } from './money';
import { moreBtn } from './more';
import { lotMark } from './neststore';
import { kindName, unitNos } from './owners';
import { coatPieces, facesFor, has, marksOf, neededOf, type PaintPart, type PaintPick, type PaintRow, partsOf, roundsOf, rowsOf } from './paintjob';
import { faceSvg, legend, paintCsv, type PaintSheet, paintXlsx, printPaint, SIDE_NAMES } from './paintpaper';
import { COLORS, PaintStand } from './paintstand';
import { editPaints, type Faces, FIRST, type KeptPaint, loadPaints, MOST, type Paint, type PaintBook } from './paintstore';
import { groupSection, hint } from './panel';
import { loadPaper } from './paperstore';
import { noOf, noTextOf } from './partno';
import { nameOf, num, save } from './partscsv';
import { names, put } from './platetext';
import { held } from './press';
import type { PlateLay, PlateList } from './protocol';
import type { Picks } from './recut';
import { keyOf } from './shopmarks';
import { spans } from './shoplist';
import { plainUnit, usesDecimalComma } from './units';

export interface PaintHost {
  viewer(): Viewer3d | null;
  /** 치수나 마감을 바꿔 지은 가구다: 3D 보기에는 처음 모형이 놓여 있어 색을 덮을 수 없다 */
  made?: boolean;
  /** 3D의 보이기를 다시 맞춘다 */
  refresh(): void;
  /** 휴대폰이면 패널을 닫아 3D가 보이게 */
  reveal(): void;
  goods(): Promise<GoodsView | null>;
  layAt(row: number, nth: number): PlateLay | null;
  picks(): Picks | null;
  /** 그 부품들(aparts의 번호)을 3D에서 강조한다 */
  light(own: number[]): void;
  track(format: 'csv'): void;
  /** 고른 것이나 도료가 달라졌다 */
  changed(x: Bought | null): void;
}
const SKIP = { 'data-i18n-skip': '' };
/** 한 번에 그리는 줄 */
const LINES = 30;
const [FT2, GAL] = [0.09290304, 3.785411784];
const WRONG = '값을 읽지 못했습니다. 0보다 큰 수를 넣으세요.';
const FACE_TIPS = ['앞면', '뒷면', '옆면(둘레)', '구멍과 홈의 안쪽'] as const;

export class PaintView {
  private list: PlateList | null = null;
  private turn = 0;
  private ready_: Promise<void> | null = null;
  private got: { pieces: CoatPiece[]; at: number[]; coats: Coat[] } | null = null;
  private failed = false;
  private book: PaintBook = loadPaints(safeStorage());
  private lost = false;
  private readonly bad = new Map<string, string>();
  private readonly folds: Record<string, boolean> = {};
  private shown = LINES;
  private fixShown = LINES;
  /** 그림을 편 줄(rowsOf의 열쇠) */
  private open = '';
  private said: Mixed = [];
  private body: HTMLElement | null = null;
  private live: HTMLElement | null = null;
  private readonly stand: PaintStand;

  constructor(private readonly host: PaintHost, private readonly d: SkpDoc, private readonly furn: Pick<FurnView, 'aparts' | 'units' | 'owner' | 'kept' | 'remember' | 'ready'>) {
    this.stand = new PaintStand(host, d);
  }

  set(list: PlateList | null): void {
    this.turn++;
    this.stand.hide();
    this.fresh = null;
    [this.list, this.ready_, this.got, this.failed, this.said, this.open] = [list, null, null, false, [], ''];
    [this.shown, this.fixShown] = [LINES, LINES];
  }
  /** 가구를 나눈 것이나 번호가 달라졌다 */
  regroup(): void {
    if (this.got) this.redraw();
  }
  /** gone: 다른 문서를 연다 */
  close(gone = false): void {
    if (gone) this.stand.forget();
    else this.stand.hide();
  }
  get standing(): boolean {
    return this.stand.on;
  }
  cover(...a: Parameters<PaintStand['cover']>): void {
    this.stand.cover(...a);
  }
  home(...a: Parameters<PaintStand['home']>): ReturnType<PaintStand['home']> {
    return this.stand.home(...a);
  }

  // ───────────────────────── 셈 ─────────────────────────

  /** 면을 다 가를 때까지 */
  ready(): Promise<void> {
    return (this.ready_ ??= this.start());
  }
  private async start(): Promise<void> {
    const { turn, list, furn, host } = this;
    const alive = (): boolean => turn === this.turn;
    if (!list) return;
    try {
      await furn.ready();
      const goods = await host.goods();
      await goods?.ready();
      if (!alive()) return;
      // 철물은 떼고 칠한다
      const iron = new Set(goods?.known ? goods.loads().flatMap((x) => x.items.flatMap((i) => i.own)) : []);
      const ask = coatPieces(this.d, list, furn.aparts, (row, nth) => host.layAt(row, nth), iron);
      const coats = await pace(coatsOf(ask.pieces), alive);
      if (!coats) return;
      this.got = { ...ask, coats };
    } catch (e) {
      console.error(e);
      if (alive()) this.failed = true;
    }
    if (!alive()) return;
    this.tell();
    this.redraw();
  }
  /** 고쳤지만 아직 적히지 않은 것 */
  private fresh: KeptPaint | null = null;
  private get kept(): KeptPaint {
    return this.fresh ?? this.furn.kept?.paint ?? { mats: [], unit: null, faces: FIRST, glue: false, rows: [] };
  }
  private get pick(): PaintPick {
    const { mats, unit, faces, glue, rows } = this.kept;
    const marks = new Set(mats);
    return { mats: new Set(this.mats().filter((m) => marks.has(m && lotMark(m)))), unit: unit !== null && (unit === 0 || this.furn.units.some((u) => u.no === unit)) ? unit : null, faces, glue, rows: new Map(rows) };
  }
  /** 목록의 재질들(빈 글은 칠하지 않은 것) */
  private mats(): string[] {
    return [...new Set(this.list!.rows.flatMap((r) => (r.mats.length ? r.mats : [''])))].sort((a, b) => +!a - +!b || nameOrder(a, b));
  }
  private parts(): PaintPart[] {
    const { got, list } = this;
    if (!got || !list) return [];
    const picks = this.host.picks();
    return partsOf({ list, aparts: this.furn.aparts, coats: got.coats, at: got.at, pick: this.pick, unitOf: (row, nth) => this.furn.owner(row, nth)?.no ?? 0, taken: (row, nth) => !picks || !!picks.get(row)?.includes(nth) });
  }
  private rows(parts = this.parts()): PaintRow[] {
    const { rows } = this.list!;
    return rowsOf(parts).sort((a, b) => noOf(rows, a.row) - noOf(rows, b.row) || a.parts[0]!.nth - b.parts[0]!.nth);
  }
  /** 살 도료(재료비 셈). 고른 적이 없으면 null */
  bought(): Bought | null {
    if (!(this.fresh ?? this.furn.kept?.paint) || !this.list) return null;
    if (!this.got) return { lines: [], missing: [[this.failed ? '도료: 칠할 면을 셈하지 못했습니다.' : '도료: 칠할 면을 셈하는 중입니다.']] };
    const parts = this.parts();
    if (!parts.length) return null;
    const by = new Map<Unit | null, number>();
    for (const p of parts) { const u = this.furn.units.length ? this.furn.owner(p.row, p.nth) : null; by.set(u, (by.get(u) ?? 0) + Math.round(p.sum)); }
    const area = parts.reduce((s, p) => s + p.sum, 0);
    const [lines, missing]: [CostLine[], Mixed[]] = [[], []];
    if (!this.book.paints.length) missing.push(['도료: 칠할 부품은 골랐지만 도료를 적지 않았습니다. 「칠하기」에서 적으면 셉니다.']);
    for (const p of this.book.paints) {
      const { cans } = neededOf(area, p);
      if (cans === null) missing.push(mix`도료 ${this.called(p)}: 횟수와 칠하는 넓이, 버리는 몫, 통의 크기를 모두 넣으면 셉니다.`);
      else if (cans) lines.push({ key: paintKey(p.name, p.can!), group: 'paint', say: joinMixed([[this.called(p)], [F(`${this.n(p.can! / this.litre, 3)} ${this.vol}`)]]), n: cans, per: 'can', by });
    }
    return { lines, missing };
  }
  /** 그 부품들(aparts의 번호)에 칠하는 도료의 이름들(견적서). 칠하지 않거나 이름을 적지 않았으면 null */
  finishOf(own: readonly number[]): Mixed | null {
    const mine = new Set(own);
    const l = this.book.paints.flatMap((p) => (p.name.trim() ? [[F(p.name.trim())] as Mixed] : []));
    return l.length && this.parts().some((p) => mine.has(p.k)) ? joinMixed(l, ', ') : null;
  }
  /** 부품마다 한 번 칠할 넓이(공정 시간과 납기) */
  areas(): Map<string, { area: number; flip: boolean }> {
    return new Map(this.parts().map((p) => [keyOf(p.row, p.nth), { area: p.sum, flip: p.flip }]));
  }
  private tell(): void {
    this.host.changed(this.bought());
  }
  private called(p: Paint): ReturnType<typeof F> {
    return p.name.trim() ? F(p.name.trim()) : F(uiText('이름 없는 도료'));
  }

  // ───────────────────────── 글 ─────────────────────────

  private get lang(): string {
    return document.documentElement.lang || 'ko';
  }
  private get inch(): boolean {
    return ['in', 'ft', 'yd'].includes(plainUnit(this.d.units).name);
  }
  private get areaUnit(): string {
    return this.inch ? 'ft²' : 'm²';
  }
  private get vol(): string {
    return this.inch ? 'gal' : 'L';
  }
  private get litre(): number {
    return this.inch ? GAL : 1;
  }
  /** mm² → 화면의 단위 */
  private wide(mm2: number): number {
    return mm2 / 1e6 / (this.inch ? FT2 : 1);
  }
  private n(v: number, digits = 2): string {
    return fmtNum(v, digits);
  }
  private area(mm2: number): string {
    return `${this.n(this.wide(mm2), 3)} ${this.areaUnit}`;
  }

  // ───────────────────────── 고치기 ─────────────────────────

  private edit(f: (k: KeptPaint) => void): void {
    const next = structuredClone(this.kept);
    f(next);
    this.fresh = next;
    void this.furn.remember(() => ({ paint: next.mats.length || next.rows.length ? next : undefined })).then(() => { if (this.fresh === next && this.furn.kept?.paint) this.fresh = null; });
    [this.said, this.open] = [[], ''];
    this.tell();
    if (this.stand.on) this.tint(true);
    this.redraw();
  }
  private editBook(f: (b: PaintBook) => void): void {
    this.lost = !editPaints(safeStorage(), f);
    this.book = loadPaints(safeStorage());
    this.said = [];
    this.tell();
    this.redraw();
  }

  // ───────────────────────── 3D ─────────────────────────

  private tint(on: boolean): void {
    const { got } = this;
    if (!on || !got) return this.stand.hide();
    const own = new Map(this.parts().map((p) => [p.k, p.faces]));
    this.stand.show(got.at.flatMap((k, i) => {
      const faces = own.get(k);
      if (faces === undefined) return [];
      const { side, area, hid } = got.coats[i]!;
      const glue = this.pick.glue;
      // 일부만 가려진 면은 통째로 칠한다: 가려진 데는 붙은 부품에 덮여 보이지 않는다
      return [{ part: this.furn.aparts[k]!, of: side.map((s, t) => (has(faces, s) && (glue || hid[t]! < 0.99 * area[t]!) ? s : 255)) }];
    }));
  }

  // ───────────────────────── 화면 ─────────────────────────

  private button(key: string, name: string, run: () => void, more: Record<string, string | boolean | undefined> = {}): HTMLButtonElement {
    const b = h('button', { class: 'mini-btn', type: 'button', 'data-paint': key, ...more }, name);
    b.addEventListener('click', run);
    return b;
  }
  private tick(key: string, label: Mixed, on: boolean, set: (on: boolean) => void, count?: string): HTMLElement {
    const x = h('input', { type: 'checkbox', 'data-paint': key });
    x.checked = on;
    x.addEventListener('change', () => set(x.checked));
    return h('label', { class: 'prow opt' }, x, h('span', { class: 'name', ...SKIP }, ...mixNodes(label)), ...(count === undefined ? [] : [h('span', { class: 'count' }, count)]));
  }
  /** 수의 칸. 비우면 null */
  private number(key: string, name: string, value: number | null, set: (v: number | null) => void, { most, whole = false, zero = false }: { most: number; whole?: boolean; zero?: boolean }, own?: string): HTMLElement {
    const comma = usesDecimalComma(this.lang);
    const show = (v: number | null): string => (v === null ? '' : num(v, 4, comma));
    const x = h('input', { type: 'text', inputmode: whole ? 'numeric' : 'decimal', class: 'nest-input', 'data-paint': key, maxlength: '12', autocomplete: 'off', spellcheck: 'false', ...(own ? { 'aria-label': own, 'data-i18n-keep': 'aria-label' } : {}) });
    x.value = show(value);
    x.addEventListener('change', () => {
      const typed = x.value.trim();
      const got = typed ? readPrice(typed, comma) : null;
      const v = got === null ? null : Number(got);
      const why = typed && (v === null || (zero ? v < 0 : v <= 0)) ? (zero ? '0이거나 0보다 큰 수를 넣으세요.' : WRONG) : v !== null && (v > most || (whole && !Number.isInteger(v))) ? (whole ? `1부터 ${fmtCount(most)}까지의 정수를 넣으세요.` : `${fmtCount(Math.floor(most))}보다 크지 않은 수를 넣으세요.`) : '';
      if (why) this.bad.set(key, why);
      else this.bad.delete(key);
      if (why) { x.setAttribute('aria-invalid', 'true'); x.setAttribute('aria-describedby', 'paint-error'); } else for (const a of ['aria-invalid', 'aria-describedby']) x.removeAttribute(a);
      const error = this.body?.querySelector<HTMLElement>('#paint-error');
      if (error) { const [first] = this.bad.values(); error.hidden = !first; error.textContent = first ? uiText(first) : ''; }
      if (why) return;
      x.value = show(v);
      set(v);
    });
    return h('label', { class: 'nest-field' }, h('span', {}, name), x);
  }
  private fold(id: string, title: string, open: boolean, ...kids: (Node | string)[]): HTMLElement {
    const el = h('details', { class: 'nest-turns', open: this.folds[id] ?? open }, h('summary', { 'data-paint': `fold-${id}` }, title), ...kids);
    el.addEventListener('toggle', () => { this.folds[id] = el.open; });
    return el;
  }
  private chooser(): HTMLElement[] {
    const { rows } = this.list!;
    const { kept, pick } = this;
    const mats = this.mats();
    const count = (m: string): number => rows.reduce((s, r) => s + ((m ? r.mats.includes(m) : !r.mats.length) ? r.count : 0), 0);
    const { units } = this.furn;
    const unit = h('select', { class: 'nest-input', 'data-paint': 'unit' }, h('option', { value: '' }, '모든 가구'), ...units.map((u) => h('option', { value: String(u.no), ...SKIP }, mixText(kindName([u])))), h('option', { value: '0' }, '어느 가구에도 들지 않은 부품'));
    unit.value = pick.unit === null ? '' : String(pick.unit);
    unit.addEventListener('change', () => this.edit((k) => { k.unit = unit.value === '' ? null : Number(unit.value); }));
    return [
      h('fieldset', { class: 'nest-lot' }, h('legend', {}, '칠할 재질'),
        ...mats.map((m, k) => this.tick(`mat-${k}`, m ? [nameText(m)] : ['재질을 칠하지 않은 부품'], pick.mats.has(m), (on) => this.edit((x) => { const mark = m && lotMark(m); x.mats = [...x.mats.filter((y) => y !== mark), ...(on ? [mark] : [])]; }), `${fmtCount(count(m))}개`)),
        ...(units.length ? [h('label', { class: 'nest-field' }, h('span', {}, '칠할 가구'), unit)] : [])),
      h('fieldset', { class: 'nest-lot' }, h('legend', {}, '칠할 면'),
        ...FACE_TIPS.map((s, k) => this.tick(`face-${k}`, [s], has(kept.faces, k), (on) => this.edit((x) => { x.faces = on ? x.faces | (1 << k) : x.faces & ~(1 << k); }))),
        this.tick('glue', ['다른 부품에 붙는 데도 칠하기'], kept.glue, (on) => this.edit((x) => { x.glue = on; })),
        hint('앞과 뒤는 가공 도면의 앞면과 뒷면입니다. 다른 부품과 1 mm 안에서 마주 붙는 데는 가려진 것으로 보고 뺍니다. 폭 50 mm부터의 우묵한 데는 그쪽 면으로, 그보다 좁은 홈과 턱, 구멍은 안쪽으로 셉니다. 각재는 둘레가 모두 옆면입니다.')),
    ];
  }
  /** 부품마다 고치기 */
  private fixes(): HTMLElement {
    const { rows } = this.list!;
    const { pick } = this;
    const marks = marksOf(rows);
    const order = rows.map((_, k) => k).filter((k) => rows[k]!.count).sort((a, b) => noOf(rows, a) - noOf(rows, b));
    const ul = h('ul', { class: 'nest-lots paint-fixes' });
    const add = (i: number): HTMLElement => {
      const row = order[i]!;
      const r = rows[row]!;
      const mark = marks[row]!;
      const own = pick.rows.get(mark);
      const said = mix`${F(noTextOf(rows, row))}. ${put(names(r))}`;
      const x = h('select', { class: 'nest-input', 'data-paint': `fix-${row}`, 'aria-label': mixText(said), 'data-i18n-keep': 'aria-label' }, h('option', { value: '' }, '고른 대로'), h('option', { value: '0' }, '칠하지 않음'), h('option', { value: 'own' }, '면을 따로 고르기'));
      x.value = own === undefined ? '' : own ? 'own' : '0';
      const set = (v: Faces | undefined): void => this.edit((k) => { k.rows = [...k.rows.filter(([m]) => m !== mark), ...(v === undefined ? [] : [[mark, v] as [string, number]])]; });
      x.addEventListener('change', () => { set(x.value === '' ? undefined : x.value === '0' ? 0 : facesFor({ ...pick, rows: new Map() }, r, mark) || FIRST); this.again('fixes', `fix-${row}`); });
      const li = h('li', {}, h('label', { class: 'nest-turn' }, h('span', SKIP, ...mixNodes(said)), x), ...(own ? [h('div', { class: 'paint-faces', role: 'group', 'aria-label': mixText(said), 'data-i18n-keep': 'aria-label' }, ...FACE_TIPS.map((s, k) => this.tick(`fix-${row}-${k}`, [s], has(own, k), (on) => { const v = on ? own | (1 << k) : own & ~(1 << k); set(v); this.again('fixes', v ? `fix-${row}-${k}` : `fix-${row}`); })))] : []));
      ul.append(li);
      return x;
    };
    const to = Math.min(this.fixShown, order.length);
    for (let i = 0; i < to; i++) add(i);
    const more = moreBtn(order.length, to, LINES, (from, end) => { this.fixShown = end; const first = add(from); for (let i = from + 1; i < end; i++) add(i); return first; });
    return h('div', { 'data-paint-part': 'fixes' }, hint('번호마다 칠할 면을 따로 정합니다. 재질과 가구로 고른 것보다 먼저입니다.'), ul, ...(more ? [more] : []));
  }
  /** 도료마다의 칸 */
  private paintForm(): HTMLElement {
    const { paints } = this.book;
    const [cover, can] = this.inch ? ['1 gal로 한 번 칠하는 넓이 (ft²)', '한 통의 크기 (gal)'] : ['1 L로 한 번 칠하는 넓이 (m²)', '한 통의 크기 (L)'];
    const per = this.inch ? FT2 / GAL : 1;
    const back = (v: number | null, by: number): number | null => (v === null ? null : Math.round((v / by) * 1e4) / 1e4);
    const field = (k: number, key: 'coats' | 'cover' | 'loss' | 'can', label: string, by: number, o: { most: number; whole?: boolean; zero?: boolean }): HTMLElement => this.number(`${key}-${k}`, label, back(paints[k]![key], by), (v) => this.editBook((b) => { b.paints[k]![key] = v === null ? null : v * by; }), { ...o, most: o.most / by }, mixText(mix`${this.called(paints[k]!)}: ${F(uiText(label))}`));
    const add = this.button('add', '도료 더하기', () => { this.editBook((b) => { b.paints.push({ name: '', coats: null, cover: null, loss: null, can: null }); }); this.again('paints', `name-${this.book.paints.length - 1}`); }, { disabled: paints.length >= MOST.paints });
    return h('div', { 'data-paint-part': 'paints' },
      ...(paints.length ? [] : [hint('하도, 중도, 상도처럼 바르는 것마다 하나씩 더하세요. 칸은 비어 있습니다. 1 L로 칠하는 넓이는 도료의 설명서에 있습니다.')]),
      ...paints.map((p, k) => {
        const name = h('input', { type: 'text', class: 'nest-input', 'data-paint': `name-${k}`, maxlength: MOST.name, autocomplete: 'off', value: p.name });
        name.addEventListener('change', () => { this.editBook((b) => { b.paints[k]!.name = name.value.trim(); }); this.again('paints'); });
        const drop = this.button(`drop-${k}`, '빼기', () => { this.bad.clear(); this.editBook((b) => { b.paints.splice(k, 1); }); this.again('paints', 'add'); }, { 'aria-label': mixText(mix`${this.called(p)}: ${F(uiText('빼기'))}`), 'data-i18n-keep': 'aria-label' });
        return h('fieldset', { class: 'nest-lot' }, h('legend', SKIP, ...mixNodes([this.called(p)])),
          h('div', { class: 'nest-fields' }, h('label', { class: 'nest-field' }, h('span', {}, '도료의 이름'), name), field(k, 'coats', '바르는 횟수', 1, { most: MOST.coats, whole: true }), field(k, 'cover', cover, per, { most: MOST.cover }), field(k, 'loss', '버리는 몫 (%)', 1, { most: 99, zero: true }), field(k, 'can', can, this.litre, { most: MOST.can })),
          h('div', { class: 'file-acts' }, drop));
      }),
      h('div', { class: 'file-acts' }, add),
      ...(paints.length ? [hint('드는 양은 넓이 × 횟수 ÷ 칠하는 넓이 ÷ (1 − 버리는 몫)입니다. 버리는 몫은 통에서 나간 것 가운데 흘리거나 날아가 부품에 남지 않는 몫입니다. 통은 올려서 셉니다.')] : []));
  }
  /** 그 묶음의 칸을 다시 그린다 */
  private again(part: 'fixes' | 'paints', at?: string): void {
    const had = (document.activeElement as HTMLElement | null)?.dataset?.paint;
    this.body?.querySelector(`[data-paint-part="${part}"]`)?.replaceWith(part === 'fixes' ? this.fixes() : this.paintForm());
    const to = at ?? had;
    if (to) this.body?.querySelector<HTMLElement>(`[data-paint="${to}"]`)?.focus({ preventScroll: true });
  }
  private redraw(): void {
    const { live } = this;
    if (!live || held(this, () => this.redraw())) return;
    const old = document.activeElement as HTMLElement | null;
    const at = old && live.contains(old) ? old.dataset.paint : undefined;
    live.replaceChildren(...this.answered());
    if (at) live.querySelector<HTMLElement>(`[data-paint="${at}"]`)?.focus({ preventScroll: true });
  }
  private notes(parts: readonly PaintPart[]): Mixed[] {
    const { got } = this;
    const { glue } = this.pick;
    const cut = parts.reduce((s, p) => s + p.hid.reduce((n, v, k) => n + (has(p.faces, k) ? v : 0), 0), 0);
    const [pick, marks] = [this.pick, marksOf(this.list!.rows)];
    const lost = this.list!.rows.reduce((n, r, row) => n + (facesFor(pick, r, marks[row]!) ? r.count - got!.at.filter((k) => this.furn.aparts[k]!.row === row).length : 0), 0);
    return [
      ...(cut > 50 ? [glue ? mix`다른 부품에 붙는 데까지 넣었습니다: ${F(this.area(cut))}` : mix`다른 부품에 붙어 가려지는 데를 뺐습니다: ${F(this.area(cut))}`] : []),
      ...(this.host.picks() ? [['앞 판과 견줘 새로 자를 부품만 셉니다.']] : []),
      ...(lost > 0 ? [[`3D에서 모양을 찾지 못해 넣지 못한 부품 ${fmtCount(lost)}개`]] : []),
    ];
  }
  private answered(): HTMLElement[] {
    const p = (m: Mixed, cls = 'hint'): HTMLElement => h('p', { class: cls, ...SKIP }, ...mixNodes(m));
    if (!this.got) return [h('p', { class: 'cmp-status', role: 'status' }, this.failed ? '칠할 면을 셈하지 못했습니다.' : '칠할 면을 재는 중…')];
    const parts = this.parts();
    if (!parts.length) return [h('p', { class: 'cmp-status', role: 'status' }, '칠할 재질을 고르거나, 부품마다 면을 고르면 넓이가 나옵니다.')];
    const rows = this.rows(parts);
    const sum = parts.reduce((s, x) => s + x.sum, 0);
    return [
      h('div', { role: 'status' }, p(mix`한 번 칠할 넓이: ${F(this.area(sum))}`, 'lead-day'), p([`칠할 부품 ${fmtCount(parts.length)}개`])),
      ...this.notes(parts).map((m) => p(m)),
      ...this.needs(sum),
      ...this.drying(parts),
      this.table(rows),
      h('div', { class: 'file-acts' },
        ...(this.host.made || !this.host.viewer() ? [] : [this.button('tint', '칠할 면을 3D에 색으로 보이기', () => { this.tint(!this.stand.on); this.redraw(); if (this.stand.on) this.host.reveal(); }, { 'aria-pressed': String(this.stand.on) })]),
        this.button('print', '표와 부품 그림 인쇄', () => this.print()), this.button('xlsx', '엑셀 파일(XLSX) 받기', () => void this.file('xlsx')), this.button('csv', 'CSV 받기', () => void this.file('csv'))),
      ...(this.stand.on ? [h('ul', { class: 'paint-key', 'aria-label': '3D의 색' }, ...FACE_TIPS.map((s, k) => h('li', {}, h('span', { class: 'paint-chip', 'aria-hidden': 'true', style: `background:${COLORS[k]}` }), ' ', s)))] : []),
      h('p', { class: 'cmp-status', role: 'status', ...SKIP }, ...mixNodes(this.said)),
    ];
  }
  /** 도료마다 드는 것 */
  private needs(sum: number): HTMLElement[] {
    const { paints } = this.book;
    if (!paints.length) return [h('p', { class: 'hint' }, '「도료」에 도료를 더하면 드는 양과 살 통이 나옵니다.')];
    return [h('ul', { class: 'nest-lots paint-needs', ...SKIP }, ...paints.map((p) => {
      const { litres, cans } = neededOf(sum, p);
      return h('li', {}, ...mixNodes(joinMixed([[this.called(p)], litres === null ? ['횟수와 칠하는 넓이, 버리는 몫을 넣으면 셉니다'] : mix`${F(this.n(litres / this.litre, 2))} ${F(this.vol)}`, ...(litres === null ? [] : cans === null ? [['통의 크기를 넣으면 몇 통인지 셉니다'] as Mixed] : [mix`${F(`${this.n(p.can! / this.litre, 3)} ${this.vol}`)} 통으로 ${fmtCount(cans)}통`])])));
    }))];
  }
  /** 말릴 자리와 나눠 칠하는 횟수 */
  private drying(parts: readonly PaintPart[]): HTMLElement[] {
    const [lay, flips] = [parts.reduce((s, p) => s + p.lay, 0), parts.filter((p) => p.flip)];
    const { room, paints } = this.book;
    const coats = paints.reduce((s, p) => s + (p.coats ?? 0), 0);
    const p = (m: Mixed): HTMLElement => h('p', { class: 'hint', ...SKIP }, ...mixNodes(m));
    const field = this.number('room', this.inch ? '한 번에 늘어놓을 수 있는 자리 (ft²)' : '한 번에 늘어놓을 수 있는 자리 (m²)', room === null ? null : Math.round(1e4 * this.wide(room)) / 1e4, (v) => this.editBook((b) => { b.room = v === null ? null : v * 1e6 * (this.inch ? FT2 : 1); }), { most: this.wide(MOST.room) });
    const out = [p(mix`눕혀 늘어놓을 자리: ${F(this.area(lay))}. 부품을 두른 네모의 합이고 사이의 틈은 들지 않았습니다.`), ...(flips.length ? [p([`앞과 뒤를 모두 칠해 뒤집는 부품 ${fmtCount(flips.length)}개: 한 번 바를 때마다 두 번 놓고 두 번 말립니다.`])] : [])];
    if (room !== null) {
      const [a, b] = [roundsOf(parts.map((x) => x.lay), room), roundsOf(flips.map((x) => x.lay), room)];
      const all = a.n + b.n;
      if (a.over) out.push(p([`그 자리보다 큰 부품 ${fmtCount(a.over)}개는 나누는 데 넣지 않았습니다.`]));
      if (a.n) out.push(p(joinMixed([[`한 번 바를 때 ${fmtCount(all)}번에 나눠 놓음`], ...(coats ? [[`도료를 모두 ${fmtCount(coats)}번 바르면 ${fmtCount(all * coats)}번 놓음`] as Mixed] : []), ...(a.least + b.least < all ? [[`넓은 것부터 놓은 것입니다. ${fmtCount(a.least + b.least)}번보다 적을 수는 없습니다`] as Mixed] : [])])));
    }
    if (coats) out.push(p([`「공정 시간과 납기」의 「사이에 끼울 공정」에 칠하기를 더하고 되풀이하는 횟수를 ${fmtCount(coats)}번으로 하면 마르는 시간까지 셈합니다.`]));
    return [h('div', { class: 'nest-fields' }, field), ...out];
  }
  private table(rows: readonly PaintRow[]): HTMLElement {
    const all = this.list!.rows;
    const tbody = h('tbody');
    const cell = (r: PaintRow, k: number): HTMLElement => h('td', SKIP, has(r.faces, k) && r.own[k]! + r.hid[k]! >= 1 ? this.n(this.wide(r.own[k]!), 3) : '–', ...(r.hid[k]! > 50 ? [h('small', {}, ` (${this.n(this.wide(r.hid[k]!), 3)})`)] : []));
    const add = (i: number): HTMLElement => {
      const r = rows[i]!;
      const key = `${r.row} ${r.parts[0]!.nth}`;
      const x = all[r.row]!;
      const b = this.button(`row-${i}`, '', () => { this.open = this.open === key ? '' : key; this.redraw(); if (this.open) this.host.light(r.parts.map((p) => p.k)); }, { class: 'mini-btn paint-row', 'aria-expanded': String(this.open === key) });
      b.append(...mixNodes(mix`${F(noTextOf(all, r.row))}. ${put(names(x))}`));
      const tr = h('tr', {}, h('th', { scope: 'row', ...SKIP }, b, ...(x.count > 1 ? [h('small', {}, ` ${spans(r.parts.map((p) => p.nth + 1))}/${fmtCount(x.count)}`)] : [])), h('td', SKIP, fmtCount(r.parts.length)), ...SIDE_NAMES.map((_, k) => cell(r, k)), h('td', SKIP, this.n(this.wide(r.sum) * r.parts.length, 3)));
      tbody.append(tr);
      if (this.open === key) tbody.append(h('tr', { class: 'paint-open' }, h('td', { colspan: '7' }, h('div', {}, this.picture(r)))));
      return b;
    };
    const to = Math.min(this.shown, rows.length);
    for (let i = 0; i < to; i++) add(i);
    const more = moreBtn(rows.length, to, LINES, (from, end) => { this.shown = end; const first = add(from); for (let i = from + 1; i < end; i++) add(i); return first; });
    return h('div', {},
      h('h4', { class: 'nest-head' }, '부품마다 칠할 넓이'),
      h('div', { class: 'sets-table paint-table', role: 'group', tabindex: '0', 'aria-label': '부품마다 칠할 넓이' }, h('table', {}, h('thead', {}, h('tr', {}, ...['부품', '개수', ...SIDE_NAMES, '모두'].map((s) => h('th', { scope: 'col' }, s)))), tbody)),
      ...(more ? [more] : []),
      hint(this.inch ? '하나마다 한 번 칠할 넓이(ft²)이고, 괄호는 붙어서 가려지는 넓이입니다. 이름을 누르면 칠할 데와 가릴 데의 그림이 나오고 3D에서 강조합니다.' : '하나마다 한 번 칠할 넓이(m²)이고, 괄호는 붙어서 가려지는 넓이입니다. 이름을 누르면 칠할 데와 가릴 데의 그림이 나오고 3D에서 강조합니다.'));
  }
  private svg(r: PaintRow): string {
    const { at, pieces, coats } = this.got!;
    const i = at.indexOf(r.parts[0]!.k);
    return faceSvg(pieces[i]!, coats[i]!, r.faces, this.pick.glue);
  }
  private picture(r: PaintRow): HTMLElement {
    const svg = this.svg(r);
    if (!svg) return h('p', { class: 'hint' }, '각재는 앞뒤를 가르지 않아 그림이 없습니다. 끝과 옆에 다른 부품이 붙는 데는 3D에서 보세요.');
    const el = h('div', { class: 'paint-pic' });
    el.innerHTML = svg;
    return h('div', {}, el, legend(), hint('위의 그림이 앞이고 아래가 뒤입니다. 뒤는 옆으로 뒤집어 놓고 본 것이라 왼쪽과 오른쪽이 바뀝니다.'));
  }

  // ───────────────────────── 내기 ─────────────────────────

  private sheet(): PaintSheet {
    const { rows: all } = this.list!;
    const parts = this.parts();
    const rows = this.rows(parts);
    const sum = parts.reduce((s, x) => s + x.sum, 0);
    const title = (r: PaintRow): string => [`${noTextOf(all, r.row)}. ${mixText(names(all[r.row]!))}`, ...(all[r.row]!.count > 1 ? [`${spans(r.parts.map((p) => p.nth + 1))}/${all[r.row]!.count}`] : [])].join(' ');
    return {
      title: this.d.name, area: this.areaUnit, vol: this.vol, sum: this.wide(sum), lay: this.wide(parts.reduce((s, x) => s + x.lay, 0)),
      lines: rows.map((r) => ({ no: noTextOf(all, r.row), name: mixText(names(all[r.row]!)), mats: all[r.row]!.mats.map((m) => mixText([nameText(m)])).join(' / '), nths: all[r.row]!.count > 1 ? spans(r.parts.map((p) => p.nth + 1)) : '', count: r.parts.length, own: r.own.map((v, k) => (has(r.faces, k) && v + r.hid[k]! >= 1 ? this.wide(v) : null)), hid: r.hid.map((v) => this.wide(v)), one: this.wide(r.sum), flip: r.flip, where: this.furn.units.length ? unitNos([...new Set(r.parts.map((p) => this.furn.owner(p.row, p.nth)))]) : '' })),
      paints: this.book.paints.map((p) => { const { litres, cans } = neededOf(sum, p); return { name: mixText([this.called(p)]), coats: p.coats, litres: litres === null ? null : litres / this.litre, can: p.can === null ? null : p.can / this.litre, cans }; }),
      notes: [mix`한 번 칠할 넓이: ${F(this.area(sum))}`, ...this.notes(parts)].map(mixText),
      pics: rows.flatMap((r) => { const svg = this.svg(r); return svg ? [{ name: title(r), svg }] : []; }),
    };
  }
  private print(): void {
    if (this.got) printPaint(this.sheet(), loadPaper(this.d.units));
  }
  private async file(how: 'csv' | 'xlsx'): Promise<void> {
    if (!this.got) return;
    const name = nameOf(this.d.name, how === 'csv' ? '-paint.csv' : '-paint.xlsx');
    try {
      if (how === 'csv') { save(paintCsv(this.sheet(), usesDecimalComma(this.lang)), name); this.host.track('csv'); } else downloadBlob(await paintXlsx(this.sheet()), name);
      this.said = [F(name)];
    } catch (e) {
      console.error(e);
      this.said = ['엑셀 파일을 만들지 못했습니다.'];
    }
    this.redraw();
  }
  render(el: HTMLElement): void {
    if (!this.list) return;
    this.book = loadPaints(safeStorage());
    this.bad.clear();
    this.live = h('div', { class: 'paint-live' });
    this.body = h('div', { class: 'nest paint' },
      hint('칠할 부품과 면을 고르면 넓이와 도료의 양, 살 통, 말릴 자리를 셈합니다. 넓이는 모형에 그린 면에서 재고, 조립하면 붙어서 가려지는 데는 뺍니다. 철물은 떼고 칠하는 것으로 봅니다.'),
      ...this.chooser(),
      this.fold('fixes', '부품마다 고치기', this.kept.rows.length > 0, this.fixes()),
      this.fold('paints', '도료', !!this.pick.mats.size || this.book.paints.length > 0, this.paintForm()),
      h('p', { class: 'nest-error', id: 'paint-error', role: 'alert', hidden: true, ...SKIP }),
      ...(this.lost ? [hint('이 브라우저에 기억하지 못했습니다. 이 창에서만 씁니다.')] : []),
      this.live);
    el.append(groupSection('칠하기', this.body));
    this.live.replaceChildren(...this.answered());
    void this.ready();
  }
}
