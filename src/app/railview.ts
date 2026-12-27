/**
 * 625차: 「판 부품」 탭의 「서랍과 레일」(누를 때 받는 조각) — 서랍마다 상자의 크기와 무게, 장의 속 폭과 깊이, 들어가는 가장 긴 레일, 상자의 폭이 레일에 맞는지, 실은 채 다 뺐을 때의 힘과 바닥판의 처짐을 보이고 사람이 넣은 표와 견준다. 셈은 railjob.ts, 종이와 CSV는 railpaper.ts, 기억은 railstore.ts다.
 * 전에는 레일의 길이를 앞판까지의 깊이로 고르거나 상자의 폭을 한쪽 틈만 빼 정해, 상자를 짠 다음에야 들어가지 않는 것을 알았다.
 *
 * - 표는 비어 있다: 회사마다 달라 앱이 짐작하지 않는다. 쓰는 제품의 자료에서 옮기거나 붙여넣는다. 비어 있으면 잰 것만 보이고 맞는지는 말하지 않는다
 * - 밀도와 탄성 계수, 손잡이의 무게는 「만들기 전 점검」 · 「포장과 출고」 · 「문의 경첩과 쇼바」와 같은 것이다(loadstore.ts)
 * - 줄을 누르면 그림과 값이 펴지고 3D에서 그 서랍과 레일을 강조한다. 문서는 바꾸지 않는다
 * - 그리지 않은 레일은 누르면 이 파일의 「가진 재료와 발주」에 함께 센다. 그린 레일은 철물 목록이 이미 센다
 * - 안전하다고 보증하지 않는다고 화면과 종이에 적는다
 */
import { pace } from './apartmesh';
import { safeStorage } from './backdrop';
import { heavyUnits, LB, LBF, type Model, modelFor, partsName } from './checkjob';
import type { SkpDoc } from './doc';
import { h } from './dom';
import { printPages } from './exporter';
import { fileText as F, joinMixed, mix, type Mixed, nameText } from './filetext';
import { fmtCount, fmtNum } from './format';
import type { FurnView } from './furnview';
import type { GoodsView } from './goodsview';
import { splitLine } from './hingestore';
import { mixNodes, mixText, uiText } from './i18n';
import { editHeavy, loadHeavy } from './loadstore';
import { matMark } from './loadworld';
import { readPrice } from './money';
import { moreBtn } from './more';
import { lotMark } from './neststore';
import { unitNos } from './owners';
import { groupSection, hint } from './panel';
import { loadPaper } from './paperstore';
import { noOf } from './partno';
import { nameOf, num, save } from './partscsv';
import { put } from './platetext';
import { PAPERS } from './printscale';
import type { PlateList } from './protocol';
import { alikeOf, type Flag, type Lack, OPEN, type Pulled, railsOf, toBuy } from './railjob';
import type { Goto, Item, Told } from './surveyjob';
import { drawerSvg, railCsv, type RailLine, railPage, type RailSheet, railStyle } from './railpaper';
import { editRails, freshKept, type KeptRails, loadRails, MOST, type N, type Rail, type RailBook, someRails } from './railstore';
import { usesDecimalComma } from './units';

export interface RailHost {
  goods(): Promise<GoodsView | null>;
  /** 그 부품들(aparts의 번호)을 3D에서 강조한다 */
  light(own: number[]): void;
  /** 휴대폰이면 패널을 닫아 3D가 보이게 */
  reveal(): void;
  /** 결이 짧은 쪽을 따라가는 줄인가 */
  crossed(row: number): boolean;
  /** 살 레일이 달라졌다 */
  bought(): void;
  track(format: 'csv'): void;
  /** 626차: 답을 새로 냈거나, 다른 화면도 쓰는 무게를 고쳤다 */
  fresh?(): void;
}
const SKIP = { 'data-i18n-skip': '' };
/** 한 번에 그리는 줄 */
const LINES = 30;
const FAILED = '서랍을 셈하지 못했습니다.';
const LACKS: Readonly<Record<Lack, string>> = {
  tilt: '비스듬히 놓이거나 기울여 놓은 서랍이라 셈하지 않음', dense: '무게를 모름: 「재질과 철물의 값」에 밀도를 넣으세요', odd: '무게를 모름: 판이 아닌 부품이 들었습니다', wall: '레일을 달 양옆의 판을 찾지 못함',
  room: '바닥판과 네 옆을 찾지 못해 상자의 안을 재지 못함', goods: '실을 물건의 무게를 모름: 밀도나 무게를 넣으세요', table: '레일의 표가 비어 맞는지 견주지 않음',
};
const FLAGS: Readonly<Record<Flag, string>> = {
  heavy: '표의 하중보다 무거움', none: '표에 들어가는 길이가 없음', length: '그린 레일의 길이가 표에 없음', wide: '상자가 넓어 레일이 들어가지 않음', narrow: '상자가 좁아 레일이 뜸', off: '상자가 한쪽으로 쏠림', back: '뒤가 모자람', low: '상자의 옆판이 레일보다 낮음', block: '문이나 다른 부품에 걸림', sag: '바닥판이 많이 처짐',
};
const KEY = '위에서 본 모습이고 아래가 앞입니다. 굵은 선은 장의 옆판과 뒤판, 옆의 막대는 레일(점선은 그리지 않은 것)입니다.';
const PROMISE = '넣은 값으로 셈한 것이고 안전하다고 보증하지 않습니다. 쓰는 레일의 자료와 시험으로 확인하세요.';
type LongKey = 'long' | 'out' | 'gap' | 'tall' | 'back';

export class RailView {
  private list: PlateList | null = null;
  private turn = 0;
  private opened = false;
  private busy = false;
  private failed = false;
  private model: Model | null = null;
  private got: Pulled[] | null = null;
  private book: RailBook = loadRails(safeStorage());
  private lost = false;
  private readonly bad = new Map<string, string>();
  private readonly folds: Record<string, boolean> = {};
  private shown = LINES;
  /** 편 줄: 첫 서랍의 열쇠 */
  private open_ = '';
  private said: Mixed = [];
  private live: HTMLElement | null = null;
  private body: HTMLElement | null = null;
  private waits: (() => void)[] = [];
  /** 철물(solids의 번호)의 종류의 지문 */
  private grips = new Map<number, string>();

  constructor(private readonly host: RailHost, private readonly d: SkpDoc, private readonly furn: FurnView) {}

  set(list: PlateList | null): void {
    this.list = list;
    this.clear();
  }
  private clear(): void {
    this.turn++;
    [this.model, this.got, this.busy, this.failed, this.open_, this.shown, this.said] = [null, null, false, false, '', LINES, []];
    this.idle();
  }
  /** 가구를 나눈 것이나 철물에서 세는 것, 문을 여는 법이 달라졌다 */
  regroup(): void {
    this.clear();
    if (this.opened) void this.run();
  }
  /** 값이나 표만 달라졌다 */
  rehung(): void {
    this.got = null;
    if (this.opened) void this.run();
  }
  open(): void {
    this.opened = true;
    if (!this.got || this.made !== this.inputs()) void this.run();
  }
  /** 626차: 셈에 든 것들의 글(hingeview.ts와 같다) */
  private made = '';
  private inputs(): string {
    const store = safeStorage();
    const crossed = this.list?.rows.map((_, row) => +this.host.crossed(row)).join('') ?? '';
    const { own, pick, dense } = this.kept;
    return JSON.stringify([...(['d', 'e', 'x', 'g'] as const).map((k) => [...loadHeavy(store, k)]), loadRails(store), own, pick, dense, this.furn.kept?.ways, crossed]);
  }
  /** 다른 화면에서 고친 값이 여기의 답에 들었으면 다시 셈한다 */
  recheck(): void {
    if (!this.opened || !this.got || this.made === this.inputs()) return;
    this.got = null;
    void this.run();
  }
  close(): void {
    this.opened = false;
  }
  /** 답이 달라졌는지 볼 글(작업 묶음) */
  get sign(): string {
    return JSON.stringify([this.book, this.furn.kept?.rails, this.furn.kept?.ways]);
  }
  /** 서랍이 없다 */
  get empty(): boolean {
    return !!this.got && !this.got.length;
  }

  // ───────────────────────── 셈 ─────────────────────────

  private idle(): void {
    for (const ok of this.waits.splice(0)) ok();
  }
  private get kept(): KeptRails {
    return structuredClone(this.furn.kept?.rails ?? freshKept());
  }
  /** 표에 있는 레일의 이름들 */
  private get names(): string[] {
    return [...new Set(this.book.rails.filter((r) => r.long !== null).map((r) => r.name))];
  }
  private async run(): Promise<void> {
    const turn = ++this.turn;
    const alive = (): boolean => turn === this.turn;
    const { list, d, furn } = this;
    if (!list) return this.idle();
    [this.busy, this.failed] = [true, false];
    const made = this.inputs();
    this.book = loadRails(safeStorage());
    this.redraw();
    try {
      if (!(await furn.ready())) throw new Error('가구를 나누지 못함');
      const goods = await this.host.goods();
      const counted = !!(await goods?.ready());
      if (!alive()) return;
      this.model ??= await modelFor(d, list, furn, counted ? goods!.items() : [], alive);
      const { model } = this;
      if (!alive() || !model) return;
      const store = safeStorage();
      const iron = loadHeavy(store, 'g');
      const by = new Map((counted ? goods!.loads() : []).flatMap((k) => k.items.map((x) => [x.own.join(), k.key] as const)));
      this.grips = new Map([...model.irons.keys()].flatMap((k) => { const key = by.get(model.aparts[k]!.join()); return key ? [[k, key] as const] : []; }));
      const ways = new Map(furn.kept?.ways);
      const { own, pick, dense } = this.kept;
      const mine = new Map(own.map((x) => [x[0], x] as const));
      const byMark = new Map(this.names.map((s) => [lotMark(s), s]));
      const only = byMark.size === 1 ? this.names[0]! : null;
      const got = await pace(railsOf(model, list, furn, {
        d: loadHeavy(store), e: loadHeavy(store, 'e'), x: loadHeavy(store, 'x'), iron: (k) => { const v = iron.get(this.grips.get(k) ?? ''); return v === undefined ? null : Number(v); }, way: (key) => ways.get(key) ?? '', book: this.book, dense,
        goods: (key) => mine.get(key)?.[1] ?? null, name: (key) => byMark.get(mine.get(key)?.[2] || pick) ?? only, crossed: (row) => this.host.crossed(row),
      }), alive);
      if (!alive()) return;
      this.got = got ?? null;
      this.made = made;
    } catch (e) {
      console.error(e);
      if (alive()) this.failed = true;
    }
    if (!alive()) return;
    this.busy = false;
    this.redraw();
    this.idle();
    this.host.fresh?.();
  }
  /** 답이 나올 때까지 */
  async ready(): Promise<boolean> {
    if (this.busy) await new Promise<void>((ok) => { this.waits.push(ok); });
    else if (!this.failed && (!this.got || this.made !== this.inputs())) await this.run();
    return !!this.got;
  }

  // ───────────────────────── 글 ─────────────────────────

  private get comma(): boolean {
    return usesDecimalComma(document.documentElement.lang || 'ko');
  }
  private get inch(): boolean {
    return heavyUnits(this.d.units).inch;
  }
  private get unit(): { per: number; name: string } {
    return this.inch ? { per: 25.4, name: 'in' } : { per: 1, name: 'mm' };
  }
  private n(mm: number): string {
    return fmtNum(mm / this.unit.per, this.inch ? 3 : 1);
  }
  private long(mm: number): string {
    return `${this.n(mm)} ${this.unit.name}`;
  }
  private heavy(kg: number): string {
    return this.inch ? `${fmtNum(kg / LB, 1)} lb` : `${fmtNum(kg, 1)} kg`;
  }
  private force(n: number): string {
    return this.inch ? `${fmtNum(n / LBF, 1)} lbf` : `${fmtNum(n, 0)} N`;
  }
  private bulk([w, d, t]: readonly number[]): string {
    const l = (w! * d! * t!) / 1e6;
    return this.inch ? `${fmtNum(l / 28.316846592, 2)} ft³` : `${fmtNum(l, 1)} L`;
  }
  private rail(r: Rail): string {
    return [r.name, this.long(r.long!)].filter(Boolean).join(' ');
  }
  private name(x: Pulled): Mixed {
    return partsName(this.model!, this.list!, this.furn, x.front.length ? x.front : x.d.own);
  }
  /** 같은 서랍끼리 모으는 열쇠: 든 부품의 줄들 */
  private kind(x: Pulled): string {
    return x.d.own.map((k) => this.rowOf(k)).sort((a, b) => a - b).join();
  }
  private rowOf(k: number): number {
    return this.furn.aparts[this.model!.aparts[k]![0]!]!.row;
  }
  private bestText(x: Pulled): Mixed {
    if (!x.longest) return [];
    const known = x.load !== null && x.longest.kg !== null;
    if (!known || x.holds === x.longest) return [F(this.rail(x.longest))];
    return x.holds ? mix`들어가는 가장 긴 것 ${F(this.rail(x.longest))}, 견디는 것 ${F(this.rail(x.holds))}` : mix`들어가는 가장 긴 것 ${F(this.rail(x.longest))}, 견디는 것 없음`;
  }
  private spareText(x: Pulled): Mixed {
    if (x.width === null) return [];
    const by = x.spare!;
    return Math.abs(by) < 0.05 ? mix`${F(this.long(x.width))}: 지금과 같음` : by > 0 ? mix`${F(this.long(x.width))}: 지금보다 ${F(this.long(by))} 넓게` : mix`${F(this.long(x.width))}: 지금보다 ${F(this.long(0 - by))} 좁게`;
  }
  /** 서랍마다의 말: 잰 것과 살필 것 */
  private details(x: Pulled): Mixed[] {
    const size = (l: readonly number[]): string => `${l.map((v) => this.n(v)).join(' × ')} ${this.unit.name}`;
    return [
      ...x.lacks.map((k): Mixed => [LACKS[k]]),
      ...(x.lacks.includes('tilt') ? [] : [mix`상자의 바깥(폭 × 앞뒤 × 높이) ${F(size(x.box))}`]),
      ...(x.room ? [mix`상자의 안 ${F(size(x.room))}, ${F(this.bulk(x.room))}`] : []),
      ...(x.self === null ? [] : [mix`서랍의 무게 ${F(this.heavy(x.self))}`]),
      ...(x.goods === null ? [] : [mix`실은 물건 ${F(this.heavy(x.goods))}`]),
      ...(x.bare ? [[`무게를 넣지 않은 손잡이 ${fmtCount(x.bare)}개는 들지 않았습니다`]] : []),
      ...(x.open === null ? [] : [mix`장의 속 폭 ${F(this.long(x.open))}, 왼쪽 틈 ${F(this.long(x.gaps![0]))}, 오른쪽 틈 ${F(this.long(x.gaps![1]))}`]),
      ...(x.width === null ? [] : [mix`맞는 상자의 폭 ${put(this.spareText(x))}`]),
      ...(x.depth === null ? [] : [mix`레일이 들어갈 깊이 ${F(this.long(x.depth))}, 상자의 뒤에 남는 거리 ${F(this.long(x.behind!))}`]),
      ...(x.ajar > 0 ? [mix`${F(this.long(x.ajar))} 빼 둔 채 그려, 닫은 자리로 옮겨 봄`] : []),
      ...(x.guess ? [['앞판이 상자보다 아주 커서, 경첩을 그리지 않은 문일 수도 있음']] : []),
      ...(x.lacks.includes('tilt') ? [] : [x.drawn === null ? ['레일을 그리지 않음'] : mix`그린 레일의 길이 ${F(this.long(x.drawn))}`]),
      ...(x.longest ? [mix`맞는 레일: ${put(this.bestText(x))}`] : []),
      ...(x.rail && x.box[1] < x.rail.long! - 0.5 ? [mix`상자가 레일보다 ${F(this.long(x.rail.long! - x.box[1]))} 짧음: 쓰는 레일의 자료에서 상자의 길이를 보세요`] : []),
      ...(x.load !== null && x.rail && x.rail.kg !== null ? [mix`표의 하중 ${F(this.heavy(x.rail.kg))}, 견준 무게 ${F(this.heavy(x.load))}`] : []),
      ...(x.forces ? [mix`레일 하나가 지는 힘: 왼쪽 ${F(this.force(x.forces[0]))}, 오른쪽 ${F(this.force(x.forces[1]))}`] : []),
      ...(x.press && x.rail ? [mix`${F(this.long(x.rail.out!))} 다 뺐을 때 더 무거운 쪽 레일의 앞 끝을 누르는 힘 ${F(this.force(x.press.front))}, 뒤 끝을 드는 힘 ${F(this.force(Math.max(0, x.press.back)))}`] : []),
      ...(x.sag ? [mix`바닥판의 처짐 ${F(this.inch ? `${fmtNum(x.sag.mm / 25.4, 3)} in` : `${fmtNum(x.sag.mm, 1)} mm`)}`] : []),
      ...(x.under ? [[x.under === 'slot' ? '바닥판을 홈에 끼움' : '바닥판을 밑에 댐']] : []),
      ...(x.hit ? [mix`문을 ${F(fmtNum(OPEN, 0))}° 열고 빼면 ${F(this.long(x.hit.at))} 나온 뒤 ${put(this.model!.irons.get(x.hit.to) ?? partsName(this.model!, this.list!, this.furn, [x.hit.to]))}에 걸림`] : []),
    ];
  }

  // ───────────────────────── 고치기 ─────────────────────────

  private editBook(f: (b: RailBook) => void, again = ''): void {
    this.lost = !editRails(safeStorage(), f);
    this.book = loadRails(safeStorage());
    this.said = [];
    if (again) this.refold(again);
    this.rehung();
  }
  private editKept(f: (k: KeptRails) => void): void {
    const k = this.kept;
    f(k);
    void this.furn.remember(() => ({ rails: someRails(k) ? k : undefined })).then(() => this.rehung());
  }
  /** 서랍에 따로 넣은 것. 같은 줄의 서랍 모두에 */
  private editDrawer(l: readonly Pulled[], f: (x: KeptRails['own'][number]) => void): void {
    this.editKept((k) => {
      const was = new Map(k.own.map((x) => [x[0], x] as const));
      for (const { key } of l) { const x = was.get(key) ?? ([key, null, ''] as KeptRails['own'][number]); f(x); if (x[1] !== null || x[2]) was.set(key, x); else was.delete(key); }
      k.own = [...was.values()];
    });
  }
  private button(key: string, name: string, run: () => void, more: Record<string, string | boolean | undefined> = {}): HTMLButtonElement {
    const b = h('button', { class: 'mini-btn', type: 'button', 'data-rail': key, ...more }, name);
    b.addEventListener('click', run);
    return b;
  }
  /** 수의 칸. per: 화면의 하나가 얼마인가, zero: 0도 된다 */
  private number(key: string, name: Mixed, value: N, per: number, set: (v: N) => void, { most, zero = false, own }: { most: number; zero?: boolean; own?: string }): HTMLElement {
    const x = h('input', { type: 'text', inputmode: 'decimal', class: 'nest-input', 'data-rail': key, maxlength: '12', autocomplete: 'off', spellcheck: 'false', ...(own ? { 'aria-label': own, 'data-i18n-keep': 'aria-label' } : {}) });
    x.value = value === null ? '' : num(value / per, this.inch ? 4 : 3, this.comma);
    x.addEventListener('change', () => {
      const typed = x.value.trim();
      const got = typed ? readPrice(typed, this.comma) : null;
      const v = got === null ? null : Number(got) * per;
      const why = typed && (v === null || (zero ? v < 0 : v <= 0)) ? (zero ? '값을 읽지 못했습니다. 0이나 0보다 큰 수를 넣으세요.' : '값을 읽지 못했습니다. 0보다 큰 수를 넣으세요.') : v !== null && v > most ? `${fmtCount(Math.floor(most / per))}보다 크지 않은 수를 넣으세요.` : '';
      if (why) this.bad.set(key, why); else this.bad.delete(key);
      if (why) { x.setAttribute('aria-invalid', 'true'); x.setAttribute('aria-describedby', 'rail-error'); } else for (const a of ['aria-invalid', 'aria-describedby']) x.removeAttribute(a);
      this.tellBad();
      if (!why) set(v);
    });
    return own ? x : h('label', { class: 'nest-field' }, h('span', SKIP, ...mixNodes(name)), x);
  }
  private tellBad(): void {
    const error = this.body?.querySelector<HTMLElement>('#rail-error');
    const [first] = this.bad.values();
    if (error) { error.hidden = !first; error.textContent = first ? uiText(first) : ''; }
  }
  private select(key: string, name: string, options: readonly (readonly [string, Mixed])[], value: string, set: (v: string) => void, own?: string): HTMLElement {
    const x = h('select', { class: 'nest-input', 'data-rail': key, ...SKIP, ...(own ? { 'aria-label': own, 'data-i18n-keep': 'aria-label' } : {}) }, ...options.map(([v, m]) => h('option', { value: v }, mixText(m))));
    x.value = value;
    x.addEventListener('change', () => set(x.value));
    return own ? x : h('label', { class: 'nest-field' }, h('span', {}, name), x);
  }
  private readonly fills = new Map<string, () => (Node | string)[]>();
  private fold(id: string, title: string, open: boolean, fill: () => (Node | string)[]): HTMLElement {
    this.fills.set(id, fill);
    const el = h('details', { class: 'nest-turns', open: this.folds[id] ?? open }, h('summary', { 'data-rail': `fold-${id}` }, title), h('div', { 'data-rail-part': id }, ...fill()));
    el.addEventListener('toggle', () => { this.folds[id] = el.open; });
    return el;
  }
  /** 묶음 하나만 다시 그리고, 앞의 칸으로 돌아간다 */
  private refold(id: string): void {
    const el = this.body?.querySelector<HTMLElement>(`[data-rail-part="${id}"]`);
    if (!el) return;
    const old = document.activeElement as HTMLElement | null;
    const at = old && el.contains(old) ? old.dataset.rail : undefined;
    el.replaceChildren(...this.fills.get(id)!());
    if (at) (el.querySelector<HTMLElement>(`[data-rail="${at}"]`) ?? el.querySelector<HTMLElement>('button'))?.focus({ preventScroll: true });
  }
  private dropBad(head: string): void {
    for (const k of [...this.bad.keys()]) if (k.startsWith(head)) this.bad.delete(k);
    this.tellBad();
  }
  private land(key: string): void {
    this.body?.querySelector<HTMLElement>(`[data-rail="${key}"]`)?.focus({ preventScroll: true });
  }
  private railsForm(): (Node | string)[] {
    const { rails, play, gross, least } = this.book;
    const { per, name } = this.unit;
    const [kg, mass] = this.inch ? [LB, 'lb'] : [1, 'kg'];
    const heads = [uiText('레일의 이름'), `${uiText('닫은 길이')}(${name})`, `${uiText('한 조의 하중')}(${mass})`, `${uiText('다 뺀 거리')}(${name})`, `${uiText('한쪽에 드는 틈')}(${name})`, uiText('틈을 재는 데'), `${uiText('옆판의 높이')}(${name})`, `${uiText('뒤의 여유')}(${name})`, ''];
    const own = (k: number, col: number): string => `${k + 1}: ${heads[col]!}`;
    const cell = (k: number, key: LongKey, col: number): HTMLElement => this.number(`row-${k}-${key}`, [], rails[k]![key], per, (v) => this.editBook((b) => { b.rails[k]![key] = v; }), { most: MOST.long, zero: key === 'gap' || key === 'back', own: own(k, col) });
    const title = (k: number): HTMLElement => { const x = h('input', { type: 'text', class: 'nest-input', 'data-rail': `row-${k}-name`, maxlength: String(MOST.name), autocomplete: 'off', spellcheck: 'false', 'aria-label': own(k, 0), 'data-i18n-keep': 'aria-label' }); x.value = rails[k]!.name; x.addEventListener('change', () => this.editBook((b) => { b.rails[k]!.name = x.value.trim(); })); return x; };
    const heavy = h('input', { type: 'checkbox', 'data-rail': 'gross' });
    heavy.checked = gross;
    heavy.addEventListener('change', () => this.editBook((b) => { b.gross = heavy.checked; }));
    return [
      hint('쓰는 레일의 자료에서 길이마다 한 줄씩 옮기세요. 하중은 좌우 한 조가 견디는 값입니다. 한쪽에 드는 틈은 장의 옆판에서 상자의 옆판까지입니다. 넣지 않은 칸은 견주지 않습니다.'),
      ...(rails.length ? [h('div', { class: 'sets-table hinge-table', role: 'group', tabindex: '0', 'aria-label': '레일의 표' }, h('table', {}, h('thead', {}, h('tr', {}, ...heads.map((s) => h('th', { scope: 'col', ...SKIP }, s)))), h('tbody', {}, ...rails.map((r, k) => h('tr', {}, ...[
        title(k), cell(k, 'long', 1), this.number(`row-${k}-kg`, [], r.kg, kg, (v) => this.editBook((b) => { b.rails[k]!.kg = v; }), { most: MOST.kg, own: own(k, 2) }), cell(k, 'out', 3), cell(k, 'gap', 4),
        this.select(`row-${k}-inner`, '', [['0', ['상자의 바깥에서']], ['1', ['상자의 안쪽에서']]], r.inner ? '1' : '0', (v) => this.editBook((b) => { b.rails[k]!.inner = v === '1'; }), own(k, 5)), cell(k, 'tall', 6), cell(k, 'back', 7),
        this.button(`row-${k}-del`, '빼기', () => { this.dropBad('row-'); this.editBook((b) => { b.rails.splice(k, 1); }, 'rails'); }, { 'aria-label': `${k + 1}: ${uiText('빼기')}`, 'data-i18n-keep': 'aria-label' }),
      ].map((x) => h('td', {}, x)))))))] : []),
      h('div', { class: 'file-acts' }, this.button('row-add', '줄 더하기', () => { const last = this.book.rails.at(-1); this.editBook((b) => { b.rails.push({ name: last?.name ?? '', long: null, kg: null, out: null, gap: last?.gap ?? null, inner: last?.inner ?? false, tall: last?.tall ?? null, back: last?.back ?? null }); }, 'rails'); this.land(`row-${this.book.rails.length - 1}-${last ? 'long' : 'name'}`); }, { disabled: rails.length >= MOST.rows })),
      hint('표를 붙여넣으려면 이름, 닫은 길이, 하중, 다 뺀 거리, 틈, 옆판의 높이, 뒤의 여유의 차례로 한 줄에 하나씩 적습니다. 칸은 탭이나 쌍반점(;)으로 나누고, 모르는 칸은 비웁니다.'),
      ...this.paste(per, kg),
      h('div', { class: 'nest-fields' },
        this.number('play', [F(`${uiText('상자의 폭이 달라도 되는 만큼')}(${name})`)], play, per, (v) => this.editBook((b) => { b.play = v; }), { most: MOST.long, zero: true }),
        this.number('least', ['바닥판의 처짐을 폭의 몇 분의 1까지 봐주나'], least, 1, (v) => this.editBook((b) => { b.least = v; }), { most: MOST.least })),
      h('label', { class: 'prow opt' }, heavy, h('span', { class: 'name' }, '표의 하중에 서랍의 제 무게도 들어 있음')),
      hint('Accuride의 도움말은 하중을 한 조의 값으로 적고, 서랍의 제 무게까지 넣어 견주라고 합니다. 회사마다 다르니 자료를 보고 고르세요.'),
    ];
  }
  /** 붙여넣는 칸. 읽지 못한 줄은 그대로 남기고 말한다 */
  private paste(per: number, kg: number): HTMLElement[] {
    const area = h('textarea', { class: 'nest-input', rows: '3', 'data-rail': 'paste', autocomplete: 'off', spellcheck: 'false', 'aria-label': '붙여넣을 표' });
    const go = this.button('read', '붙여넣은 줄 더하기', () => {
      const [ok, left]: [Rail[], string[]] = [[], []];
      for (const line of area.value.split(/\r?\n/)) {
        if (!line.trim()) continue;
        const c = splitLine(line, this.comma);
        const [name, ...l] = c ?? [];
        const v = Array.from({ length: 6 }, (_, k) => l[k] ?? null);
        const fine = !!c && c.length <= 7 && v.every((x, k) => x === null || (typeof x === 'number' && (k === 3 || k === 5 ? x >= 0 : x > 0))) && v[0] !== null;
        if (!fine) { left.push(line); continue; }
        const [long, load, out, gap, tall, back] = v.map((x, k) => (x === null ? null : (x as number) * (k === 1 ? kg : per)));
        ok.push({ name: String(name ?? '').slice(0, MOST.name), long: long!, kg: load!, out: out!, gap: gap!, inner: false, tall: tall!, back: back! });
      }
      if (ok.length) this.editBook((b) => { b.rails = [...b.rails, ...ok].slice(0, MOST.rows); }, 'rails');
      this.said = ok.length || left.length ? joinMixed([[`더한 줄 ${fmtCount(ok.length)}개`], ...(left.length ? [[`읽지 못한 줄 ${fmtCount(left.length)}개는 칸에 남겼습니다`]] : [])]) : ['붙여넣은 것이 없습니다'];
      const now = this.body?.querySelector<HTMLTextAreaElement>('[data-rail="paste"]');
      if (now) now.value = left.join('\n');
      this.redraw();
    });
    return [area, h('div', { class: 'file-acts' }, go)];
  }
  private loadForm(): (Node | string)[] {
    const { dense, pick } = this.kept;
    const [unit, per] = this.inch ? ['lb/ft³', (LB / 28.316846592)] : ['kg/L', 1];
    const { names } = this;
    return [
      h('div', { class: 'nest-fields' },
        this.number('dense', [F(`${uiText('물건의 밀도')}(${unit})`)], dense, per, (v) => this.editKept((k) => { k.dense = v; }), { most: MOST.dense }),
        ...(names.length > 1 ? [this.select('pick', '모든 서랍에 쓸 레일', [['', ['고르세요']], ...names.map((s): [string, Mixed] => [lotMark(s), s ? [F(s)] : ['이름 없는 레일']])], pick, (v) => this.editKept((k) => { k.pick = v; }))] : [])),
      hint('상자의 안을 가득 채웠을 때의 무게를 1 L(1 ft³)로 나눈 값입니다. 서랍마다 무게를 따로 넣으면 그것을 씁니다. 이 파일에 기억합니다.'),
    ];
  }
  /** 서랍에 든 재질의 밀도와 바닥판의 탄성 계수, 손잡이의 무게 */
  private weightsForm(): (Node | string)[] {
    const { got, model, list } = this;
    if (!got || !model || !list) return [hint('셈하는 중…')];
    const mats = new Map<string, Mixed>();
    const irons = new Map<string, Mixed>();
    for (const k of got.flatMap((x) => [...x.d.own, ...x.d.along])) {
      const r = model.solids[k]!.board ? list.rows[this.rowOf(k)] : undefined;
      if (r) mats.set(matMark(r.mats), r.mats.length ? joinMixed(r.mats.map((m) => [nameText(m)]), ' / ') : ['재질 없음']);
      const key = this.grips.get(k);
      if (key) irons.set(key, model.irons.get(k)!);
    }
    const [dense, per] = this.inch ? ['lb/ft³', LB / 0.3048 ** 3] : ['kg/m³', 1];
    const [mass, kg] = this.inch ? ['lb', LB] : ['kg', 1];
    const [stiff, e] = this.inch ? ['psi', 0.006894757] : ['N/mm²', 1];
    const cell = (part: 'd' | 'g' | 'e', key: string, name: Mixed, unit: string, by: number, most: number): HTMLElement => this.number(`${part}-${key}`, mix`${F(mixText(name))}(${F(unit)})`, Number(loadHeavy(safeStorage(), part).get(key) ?? 0) || null, by, (v) => { this.lost = !editHeavy(safeStorage(), key, v === null ? '' : String(+v.toFixed(5)), part); this.rehung(); this.host.fresh?.(); }, { most });
    return [
      hint('재질의 밀도와 손잡이 하나의 무게, 바닥판의 처짐에 쓰는 결을 따라간 탄성 계수입니다. 「만들기 전 점검」과 「포장과 출고」의 것과 같습니다.'),
      h('div', { class: 'nest-fields' }, ...[...mats].flatMap(([key, name]) => [cell('d', key, joinMixed([name, ['밀도']]), dense, per, 3e4), cell('e', key, joinMixed([name, ['탄성 계수']]), stiff, e, 1e6)]), ...[...irons].map(([key, name]) => cell('g', key, name, mass, kg, 1e3))),
    ];
  }

  // ───────────────────────── 답 ─────────────────────────

  private rows(): { of: Pulled; all: Pulled[] }[] {
    const { got, list } = this;
    if (!got || !list) return [];
    const no = (x: Pulled): number => (x.front.length ? x.front : x.d.own).reduce((n, k) => { const r = this.rowOf(k); return r < 0 ? n : Math.min(n, noOf(list.rows, r)); }, Infinity);
    // 살필 것이 있는 서랍부터, 부품 번호의 차례로
    return alikeOf(got, (x) => this.kind(x)).sort((a, b) => +!a.of.flags.length - +!b.of.flags.length || no(a.of) - no(b.of));
  }
  private where(l: readonly Pulled[]): string {
    return this.furn.units.length ? unitNos([...new Set(l.map((x) => this.model!.units[x.unit]!.unit))]) : '';
  }
  private buys(): { rail: Rail; sets: number; sure: boolean }[] {
    return this.got ? toBuy(this.got) : [];
  }
  private buyText({ rail, sets, sure }: { rail: Rail; sets: number; sure: boolean }): Mixed {
    return joinMixed([[F(this.rail(rail))], [`${fmtCount(sets)}조`], ...(sure ? [] : [['무게를 견주지 않음']])]);
  }
  private show3d(x: Pulled): void {
    this.host.light([...x.d.own, ...x.d.along, ...x.d.rails].flatMap((k) => this.model!.aparts[k]!));
  }
  private redraw(): void {
    const { live } = this;
    if (!live) return;
    const old = document.activeElement as HTMLElement | null;
    const at = old && live.contains(old) ? old.dataset.rail : undefined;
    live.replaceChildren(...this.answered());
    this.refold('weights');
    this.refold('load');
    if (at) live.querySelector<HTMLElement>(`[data-rail="${at}"]`)?.focus({ preventScroll: true });
  }
  private answered(): HTMLElement[] {
    const p = (m: Mixed, cls = 'hint'): HTMLElement => h('p', { class: cls, ...SKIP }, ...mixNodes(m));
    const said = h('p', { class: 'cmp-status', role: 'status', ...SKIP }, ...mixNodes(this.said));
    if (this.failed) return [h('p', { class: 'nest-error', role: 'alert' }, FAILED), said];
    if (!this.got) return [h('p', { class: 'cmp-status', role: 'status' }, '서랍과 레일을 찾는 중…'), said];
    if (!this.got.length) return [h('p', { class: 'cmp-status', role: 'status' }, '서랍을 찾지 못했습니다.'), hint('레일이 판으로 읽혔으면 「철물 목록」에서 철물로 고르세요. 옆판이나 바닥에 딱 닿게 그린 통은 서랍끼리 그룹으로 묶여 있어야 합니다.'), said];
    const rows = this.rows();
    const odd = this.got.filter((x) => x.flags.length).length;
    const buys = this.buys();
    const had = this.kept.buy;
    const same = had.length === buys.length && buys.every(({ rail, sets }, i) => had[i]![0] === rail.name && had[i]![1] === rail.long && had[i]![2] === sets);
    return [
      h('p', { class: 'cmp-status', role: 'status', ...SKIP }, ...mixNodes(joinMixed([[`서랍 ${fmtCount(this.got.length)}개`], odd ? [`살필 서랍 ${fmtCount(odd)}개`] : this.book.rails.length ? ['표와 어긋난 서랍을 찾지 못했습니다'] : ['표를 넣으면 레일이 맞는지 견줍니다']]))),
      this.table(rows),
      hint('빠진 서랍이 있으면 레일이 판으로 읽혀 서랍이 몸통에 붙은 것으로 보인 것일 수 있습니다. 「철물 목록」에서 그 레일을 철물로 고르세요. 옆판이나 바닥에 딱 닿게 그린 통은 서랍끼리 그룹으로 묶여 있어야 합니다.'),
      ...(buys.length || had.length ? [
        h('h4', { class: 'nest-head' }, '살 레일'),
        ...(buys.length ? [h('ul', { class: 'nest-lots rail-buy', ...SKIP }, ...buys.map((x) => h('li', {}, ...mixNodes(this.buyText(x)))))] : []),
        hint('모형에 그리지 않은 레일만입니다. 그린 레일은 「철물 목록」이 셉니다. 넣으면 「가진 재료와 발주」에서 함께 셉니다.'),
        ...(had.length && !same ? [p(['발주 목록에 넣은 것이 지금의 답과 다릅니다. 다시 넣으세요.'], 'nest-error')] : []),
        h('div', { class: 'file-acts' },
          ...(buys.length ? [this.button('buy', '발주 목록에 넣기', () => this.buy(buys.map(({ rail, sets }) => [rail.name, rail.long!, sets])), { disabled: same })] : []),
          ...(had.length ? [this.button('unbuy', '발주 목록에서 빼기', () => this.buy([]))] : [])),
      ] : []),
      p([PROMISE]),
      h('div', { class: 'file-acts' }, this.button('print', '서랍마다의 그림과 값 인쇄', () => this.print()), this.button('csv', 'CSV 받기', () => this.csv())),
      said,
    ];
  }
  private buy(l: KeptRails['buy']): void {
    const k = this.kept;
    k.buy = l;
    this.said = l.length ? ['「가진 재료와 발주」에 넣었습니다'] : ['「가진 재료와 발주」에서 뺐습니다'];
    void this.furn.remember(() => ({ rails: someRails(k) ? k : undefined })).then(() => { this.host.bought(); this.redraw(); this.land(l.length ? 'unbuy' : 'buy'); });
  }
  private table(rows: readonly { of: Pulled; all: Pulled[] }[]): HTMLElement {
    const tbody = h('tbody');
    const td = (m: Mixed | string): HTMLElement => h('td', SKIP, ...(typeof m === 'string' ? [m] : mixNodes(m)));
    const add = (i: number): HTMLElement => {
      const { of: x, all } = rows[i]!;
      const on = this.open_ === x.key;
      const b = this.button(`row${i}`, '', () => { this.open_ = on ? '' : x.key; if (!on) this.show3d(x); this.redraw(); }, { class: 'mini-btn paint-row', 'aria-expanded': String(on) });
      b.append(...mixNodes(this.name(x)));
      const total = x.self === null || x.goods === null ? null : x.self + x.goods;
      tbody.append(h('tr', {}, h('th', { scope: 'row', ...SKIP }, b, ...(all.length > 1 ? [h('small', {}, ` × ${fmtCount(all.length)}`)] : []), ...(x.flags.length ? [h('span', { class: 'hinge-odd' }, ...mixNodes(joinMixed(x.flags.map((f) => [FLAGS[f]]))))] : [])),
        td(x.lacks.includes('tilt') ? '–' : x.box.map((v) => this.n(v)).join(' × ')), td(total === null ? '–' : this.heavy(total)), td(x.longest ? this.bestText(x) : '–'), td(x.spare === null ? '–' : Math.abs(x.spare) < 0.05 ? this.n(0) : `${x.spare > 0 ? '+' : '\u2212'}${this.n(Math.abs(x.spare))}`), td(x.forces ? this.force(Math.max(x.forces[0], x.forces[1])) : '–')));
      if (on) tbody.append(h('tr', { class: 'paint-open' }, h('td', { colspan: '6' }, h('div', {}, this.card(x, all)))));
      return b;
    };
    const to = Math.min(this.shown, rows.length);
    for (let i = 0; i < to; i++) add(i);
    const more = moreBtn(rows.length, to, LINES, (from, end) => { this.shown = end; const first = add(from); for (let i = from + 1; i < end; i++) add(i); return first; });
    return h('div', {},
      h('div', { class: 'sets-table paint-table', role: 'group', tabindex: '0', 'aria-label': '서랍마다의 레일과 힘' }, h('table', {}, h('thead', {}, h('tr', {}, ...['서랍의 이름', '상자의 바깥', '실은 무게', '맞는 레일', '상자의 폭을 바꿀 만큼', '레일 하나가 지는 힘'].map((s) => h('th', { scope: 'col' }, s)))), tbody)),
      ...(more ? [more] : []),
      hint('상자의 폭을 바꿀 만큼은 레일에 맞추려면 더할(+) 길이나 뺄(−) 길이입니다. 서랍의 이름을 누르면 그림과 값이 나오고 3D에서 서랍과 레일을 강조합니다.'));
  }
  /** 서랍 하나: 그림과 값, 그 서랍에 따로 넣을 것 */
  private card(x: Pulled, all: readonly Pulled[]): HTMLElement {
    const pic = h('div', { class: 'hinge-pic' });
    // 수와 좌표뿐이다(파일 글 없음)
    if (!x.lacks.includes('tilt')) pic.innerHTML = drawerSvg(x, (mm) => this.n(mm));
    const kept = this.kept.own.find((q) => q[0] === x.key);
    const [mass, kg] = this.inch ? ['lb', LB] : ['kg', 1];
    const { names } = this;
    return h('div', { class: 'hinge-card' },
      h('div', { class: 'hinge-body' }, ...(x.lacks.includes('tilt') ? [] : [pic]), h('ul', { class: 'nest-lots', ...SKIP }, ...this.details(x).map((m) => h('li', {}, ...mixNodes(m))))),
      hint(KEY),
      h('div', { class: 'nest-fields' },
        this.number('kg', [F(`${uiText('이 서랍에 실을 무게')}(${mass})`)], kept?.[1] ?? null, kg, (v) => this.editDrawer(all, (q) => { q[1] = v; }), { most: MOST.kg, zero: true }),
        ...(names.length > 1 ? [this.select('own', '이 서랍의 레일', [['', ['모든 서랍에 쓸 것대로']], ...names.map((s): [string, Mixed] => [lotMark(s), s ? [F(s)] : ['이름 없는 레일']])], kept?.[2] ?? '', (v) => this.editDrawer(all, (q) => { q[2] = v; }))] : [])),
      h('div', { class: 'file-acts' }, this.button('see', '3D에서 보기', () => { this.show3d(x); this.host.reveal(); })));
  }

  // ───────────────────────── 내기 ─────────────────────────

  private sheet(): RailSheet {
    const say = (m: Mixed): string => mixText(m);
    const size = (l: readonly number[] | null): string => (l ? `${l.map((v) => this.n(v)).join(' × ')} ${this.unit.name}` : '');
    const long = (v: number | null): string => (v === null ? '' : this.long(v));
    return {
      title: this.d.name, notes: [PROMISE, KEY].map(uiText), buy: this.buys().map((x) => say(this.buyText(x))),
      lines: this.rows().map(({ of: x, all }): RailLine => ({
        name: say(this.name(x)), where: this.where(all), count: all.length, box: x.lacks.includes('tilt') ? '' : size(x.box), room: size(x.room), self: x.self === null ? '' : this.heavy(x.self), goods: x.goods === null ? '' : this.heavy(x.goods),
        open: long(x.open), gaps: x.gaps ? `${this.n(x.gaps[0])} / ${this.long(x.gaps[1])}` : '', depth: long(x.depth), drawn: long(x.drawn), best: say(this.bestText(x)), width: say(this.spareText(x)),
        force: x.forces ? x.forces.map((f) => this.force(f)).join(' / ') : '', press: x.press ? this.force(x.press.front) : '', sag: x.sag ? (this.inch ? `${fmtNum(x.sag.mm / 25.4, 3)} in` : `${fmtNum(x.sag.mm, 1)} mm`) : '',
        flags: [...x.flags.map((f) => uiText(FLAGS[f])), ...x.lacks.map((k) => uiText(LACKS[k]))], svg: x.lacks.includes('tilt') ? '' : drawerSvg(x, (mm) => this.n(mm)),
      })),
    };
  }
  // ───────────────────────── 626차: 가구마다 확인 ─────────────────────────

  /** 살필 것 하나와 잰 값 */
  private flagText(x: Pulled, f: Flag): Mixed {
    const by = (more: Mixed): Mixed => joinMixed([[FLAGS[f]], more]);
    if (f === 'heavy') return by(mix`표의 하중 ${F(this.heavy(x.rail!.kg!))}, 견준 무게 ${F(this.heavy(x.load!))}`);
    if (f === 'wide' || f === 'narrow') return by(this.spareText(x));
    if (f === 'off') return by(mix`왼쪽 틈 ${F(this.long(x.gaps![0]))}, 오른쪽 틈 ${F(this.long(x.gaps![1]))}`);
    if (f === 'back') return by(mix`레일이 들어갈 깊이 ${F(this.long(x.depth!))}, 상자의 뒤에 남는 거리 ${F(this.long(x.behind!))}`);
    if (f === 'length') return by(mix`그린 레일의 길이 ${F(this.long(x.drawn!))}`);
    if (f === 'none') return by(mix`레일이 들어갈 깊이 ${F(this.long(x.depth!))}`);
    if (f === 'block') return by(mix`문을 ${F(fmtNum(OPEN, 0))}° 열고 빼면 ${F(this.long(x.hit!.at))} 나온 뒤 ${put(this.model!.irons.get(x.hit!.to) ?? partsName(this.model!, this.list!, this.furn, [x.hit!.to]))}에 걸림`);
    if (f === 'sag') return by(mix`바닥판의 처짐 ${F(this.sagText(x))}`);
    return [FLAGS[f]];
  }
  /** 서랍마다의 답을 가구마다의 말로. 새로 셈하지 않는다. pull: 「만들기 전 점검」에 넣은 서랍마다의 물건(kg) */
  tell(pull: number | null): Told[] {
    const { got, model, book } = this;
    if (!got || !model) return [];
    const go = (key: string): Goto => ({ view: 'rail', key });
    const buys = this.kept.buy.length > 0;
    return got.flatMap((x): Told[] => {
      const { unit } = model.units[x.unit]!;
      const names = [this.name(x)];
      const item = (text: Mixed, to = go(x.key)): Item => ({ names, text, go: to });
      const TO: Partial<Record<Lack, string>> = { dense: 'fold-weights', goods: 'fold-load', table: 'fold-rails' };
      const tilt = x.lacks.includes('tilt');
      const { rail } = x;
      return [{
        unit, kind: 'rail', n: 1, finds: x.flags.map((f) => item(this.flagText(x, f))),
        blinds: [
          ...x.lacks.map((k) => item([LACKS[k]], go(TO[k] ?? x.key))),
          ...(rail && rail.kg === null ? [item(['고른 레일의 하중을 넣지 않아 견디는지 보지 않음'], go('fold-rails'))] : []),
          ...(rail && rail.gap === null ? [item(['고른 레일의 틈을 넣지 않아 상자의 폭이 맞는지 보지 않음'], go('fold-rails'))] : []),
          ...(x.bare && book.gross ? [item([`무게를 넣지 않은 손잡이 ${fmtCount(x.bare)}개는 들지 않았습니다`], go('fold-weights'))] : []),
          ...(tilt || x.goods === null || x.goods === 0 ? [] : !x.sag ? [item(['바닥판의 탄성 계수를 넣지 않았거나 받치는 것을 찾지 못해 처짐을 보지 않음'], go('fold-weights'))] : x.sag.ratio === null ? [item(['봐주는 처짐을 넣지 않아 바닥판이 넘는지 보지 않음'], go('fold-rails'))] : []),
        ],
        notes: x.guess ? [['앞판이 상자보다 아주 커서, 경첩을 그리지 않은 문일 수도 있음']] : [],
      }, ...(pull !== null && x.goods !== null && Math.abs(pull - x.goods) > Math.max(0.5, 0.05 * x.goods) ? [{ unit, kind: 'rail' as const, finds: [item(mix`실은 물건을 두 화면에 다르게 넣음: 「서랍과 레일」 ${F(this.heavy(x.goods))}, 「만들기 전 점검」 ${F(this.heavy(pull))}`)] }] : []),
      ...(tilt ? [] : [{ unit, kind: 'blank' as const, n: 1, blinds: x.drawn === null && !buys ? [item(['레일을 그리지 않았고 발주 목록에도 넣지 않음'])] : [] }])];
    });
  }
  /** 무엇을 넣고 보았나: 이름과 값 */
  values(): [name: Mixed, value: Mixed][] {
    const { rails, least } = this.book;
    const { dense } = this.kept;
    return [[['레일의 표'], rails.length ? [`줄 ${fmtCount(rails.length)}개`] : ['값을 넣지 않음']], [['실을 물건의 밀도'], dense === null ? ['값을 넣지 않음'] : [F(this.inch ? `${fmtNum((dense * 28.316846592) / LB, 1)} lb/ft³` : `${fmtNum(dense, 2)} kg/L`)]], [['바닥판의 봐주는 처짐'], least === null ? ['값을 넣지 않음'] : mix`폭의 ${F(fmtNum(least, 0))}분의 1`]];
  }
  /** 그 서랍이나 묶음을 펴고 초점을 둔다 */
  goTo(key: string): void {
    const { body } = this;
    if (key.startsWith('fold-')) { const el = body?.querySelector<HTMLElement>(`[data-rail="${key}"]`); el?.closest('details')?.setAttribute('open', ''); el?.focus({ preventScroll: true }); el?.scrollIntoView?.({ block: 'center' }); return; }
    const rows = this.rows();
    const at = rows.findIndex((q) => q.all.some((x) => x.key === key));
    if (at < 0) return;
    this.open_ = rows[at]!.of.key;
    this.shown = Math.max(this.shown, at + 1);
    this.redraw();
    this.show3d(rows[at]!.all.find((x) => x.key === key)!);
    const el = this.live?.querySelector<HTMLElement>(`[data-rail="row${at}"]`);
    el?.focus({ preventScroll: true });
    el?.scrollIntoView?.({ block: 'center' });
  }
  private sagText(x: Pulled): string {
    return this.inch ? `${fmtNum(x.sag!.mm / 25.4, 3)} in` : `${fmtNum(x.sag!.mm, 1)} mm`;
  }
  /** 작업 묶음에 넣을 쪽. 서랍이 없으면 null */
  async pack(alive: () => boolean): Promise<HTMLElement | null> {
    const ok = await this.ready();
    if (!alive()) return null;
    if (!ok) throw new Error(FAILED);
    return this.got!.length ? h('div', { class: 'print-steps print-checks print-hinges' }, railPage(this.sheet())) : null;
  }
  private print(): void {
    if (!this.got) return;
    const [w, tall] = PAPERS[loadPaper(this.d.units)]!;
    printPages(h('div', { class: 'print-sheet print-steps print-checks print-hinges', 'aria-hidden': 'true', ...SKIP, translate: 'no' }, h('style', {}, railStyle(w, tall)), railPage(this.sheet())));
  }
  private csv(): void {
    if (!this.got) return;
    const name = nameOf(this.d.name, '-drawers.csv');
    save(railCsv(this.sheet(), this.comma), name);
    this.host.track('csv');
    this.said = [F(name)];
    this.redraw();
  }
  render(el: HTMLElement): void {
    if (!this.list) return;
    this.book = loadRails(safeStorage());
    this.bad.clear();
    const { rails } = this.book;
    this.live = h('div', { class: 'paint-live' });
    this.body = h('div', { class: 'nest hinges rails' },
      hint('서랍마다 상자의 크기와 무게를 재고, 장의 속 폭과 깊이에 들어가는 레일을 넣은 표에서 찾아 견줍니다. 표는 비어 있습니다: 쓰는 레일의 자료에서 옮기세요.'),
      this.fold('rails', '레일의 표', !rails.length, () => this.railsForm()),
      this.fold('load', '실을 물건', true, () => this.loadForm()),
      this.fold('weights', '재질과 철물의 값', true, () => this.weightsForm()),
      h('p', { class: 'nest-error', id: 'rail-error', role: 'alert', hidden: true, ...SKIP }),
      ...(this.lost ? [hint('적은 것을 이 브라우저에 기억하지 못했습니다. 이 창에서만 씁니다.')] : []),
      this.live);
    el.append(groupSection('서랍과 레일', this.body));
    this.live.replaceChildren(...this.answered());
    if (this.opened && !this.got && !this.busy && !this.failed) void this.run();
  }
}
