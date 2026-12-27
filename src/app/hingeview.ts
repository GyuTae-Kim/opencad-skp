/**
 * 623차: 「판 부품」 탭의 「문의 경첩과 쇼바」(누를 때 받는 조각) — 문마다 무게와 무게중심, 경첩의 수와 자리, 당겨지는 힘과 드는 힘, 쇼바의 값을 보이고 사람이 넣은 표와 견준다. 셈은 hingejob.ts, 종이와 CSV는 hingepaper.ts, 기억은 hingestore.ts다.
 * 전에는 문의 높이만 보고 경첩을 달아 넓거나 무거운 문이 처졌고, 쇼바는 달아 보고 바꿨다.
 *
 * - 표는 비어 있다: 회사마다 달라 앱이 짐작하지 않는다. 쓰는 제품의 자료에서 옮기거나 붙여넣는다. 비어 있으면 잰 것만 보이고 수가 맞는지는 말하지 않는다
 * - 밀도와 손잡이의 무게는 「만들기 전 점검」 · 「포장과 출고」와 같은 것이다(loadstore.ts). 문을 여는 법은 「만들기 전 점검」에서 고른 것을 따른다
 * - 줄을 누르면 그림과 값이 펴지고 3D에서 그 문을 강조하며, 경첩과 힘을 선으로 겹쳐 그린다. 문서는 바꾸지 않는다
 * - 안전하다고 보증하지 않는다고 화면과 종이에 적는다
 */
import type { V3 } from '../convert/remesh';
import { pace } from './apartmesh';
import { safeStorage } from './backdrop';
import { heavyUnits, LB, LBF, LED, type Model, modelFor, partsName, settled } from './checkjob';
import type { SkpDoc } from './doc';
import { h } from './dom';
import { printPages } from './exporter';
import { fileText as F, joinMixed, mix, type Mixed, nameText } from './filetext';
import { fmtCount, fmtNum } from './format';
import type { FurnView } from './furnview';
import type { GoodsView } from './goodsview';
import { type Flag, hingesOf, type Lack, rowsOf, type Swing, upright } from './hingejob';
import { doorSvg, hingeCsv, type HingeLine, hingePage, type HingeSheet, hingeStyle } from './hingepaper';
import { editHinges, type HingeBook, type KeptHung, loadHinges, MOST, type Rule, splitLine, type Stay } from './hingestore';
import { mixNodes, mixText, uiText } from './i18n';
import { editHeavy, loadHeavy } from './loadstore';
import { matMark } from './loadworld';
import { readPrice } from './money';
import { moreBtn } from './more';
import { lotMark } from './neststore';
import { type Overlay, screenPoint, screenSegment, svgEl } from './overlay';
import { unitNos } from './owners';
import { groupSection, hint } from './panel';
import type { Goto, Item, Told } from './surveyjob';
import { loadPaper } from './paperstore';
import { noOf } from './partno';
import { nameOf, num, save } from './partscsv';
import { PAPERS } from './printscale';
import type { PlateList } from './protocol';
import { usesDecimalComma } from './units';

export interface HingeHost {
  goods(): Promise<GoodsView | null>;
  overlay(): Overlay | null;
  /** 그 부품들(aparts의 번호)을 3D에서 강조한다 */
  light(own: number[]): void;
  /** 휴대폰이면 패널을 닫아 3D가 보이게 */
  reveal(): void;
  /** 「철물 구멍의 틀」을 그 줄의 부품으로 연다 */
  sets(row: number): void;
  track(format: 'csv'): void;
  /** 626차: 답을 새로 냈거나, 다른 화면도 쓰는 무게를 고쳤다 */
  fresh?(): void;
}
const SKIP = { 'data-i18n-skip': '' };
/** 한 번에 그리는 줄 */
const LINES = 30;
const MARK = 'hinges';
const FAILED = '문을 셈하지 못했습니다.';
const SIDES = { left: '왼쪽 경첩', right: '오른쪽 경첩', up: '위로 여는 문', down: '아래로 여는 문' } as const;
const LACKS: Readonly<Record<Lack, string>> = {
  dense: '무게를 모름: 「재질과 철물의 무게」에 밀도를 넣으세요', odd: '무게를 모름: 판이 아닌 부품이 들었습니다. 「따로 붙는 무게」에 넣으세요', side: '여는 쪽을 모름: 「만들기 전 점검」의 문을 여는 법에서 고르세요',
  none: '경첩을 찾지 못함', long: '긴 경첩(피아노 경첩)이라 수로 세지 않음', many: '세 짝이 넘게 접는 문이라 드는 힘을 셈하지 않음', body: '문이 장의 일부만 막아 장의 높이를 모름: 쇼바의 값에 쓰는 높이를 문의 높이로 고르세요',
};
const FLAGS: Readonly<Record<Flag, string>> = {
  few: '표보다 경첩이 적음', seam: '두 짝을 잇는 경첩이 표보다 적음', over: '표에 없는 크기나 무게', one: '경첩이 하나뿐임', near: '끝에 너무 가까운 경첩', far: '끝에서 너무 먼 경첩', wide: '경첩 사이가 너무 멂', hit: '선반이나 서랍에 걸리는 경첩', weak: '문에 비해 너무 약한 쇼바', strong: '문에 비해 너무 강한 쇼바',
};
const KEY = '파란 네모는 찾은 경첩, 주황 빈 네모는 더 달 자리, 초록 십자는 무게중심입니다. 수는 문의 끝에서 잰 것입니다.';
const PROMISE = '넣은 값으로 셈한 것이고 안전하다고 보증하지 않습니다. 쓰는 철물의 자료와 시험으로 확인하세요.';

export class HingeView {
  private list: PlateList | null = null;
  private turn = 0;
  private opened = false;
  private busy = false;
  private failed = false;
  private model: Model | null = null;
  private got: Swing[] | null = null;
  private book: HingeBook = loadHinges(safeStorage());
  private lost = false;
  /** 626차: 서랍의 앞판으로 보아 세지 않은 판의 수 */
  private led = 0;
  private readonly bad = new Map<string, string>();
  private readonly folds: Record<string, boolean> = {};
  private shown = LINES;
  /** 편 줄: 첫 문의 열쇠 */
  private open_ = '';
  private said: Mixed = [];
  private live: HTMLElement | null = null;
  private body: HTMLElement | null = null;
  private marks: SVGGElement | null = null;
  private waits: (() => void)[] = [];

  constructor(private readonly host: HingeHost, private readonly d: SkpDoc, private readonly furn: FurnView) {}

  set(list: PlateList | null): void {
    this.wipe();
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
    this.wipe();
    this.clear();
    if (this.opened) void this.run();
  }
  /** 무게나 여는 법만 달라졌다 */
  rehung(): void {
    this.got = null;
    if (this.opened) void this.run();
  }
  open(): void {
    this.opened = true;
    if (!this.got || this.made !== this.inputs()) void this.run();
  }
  /** 626차: 셈에 든 것들의 글. 밀도처럼 다른 화면에서도 고치는 것이 달라졌으면 앞의 답을 쓰지 않는다. 전에는 「서랍과 레일」에서 밀도를 고쳐도 여기에는 앞의 무게가 남았다 */
  private made = '';
  private inputs(): string {
    const store = safeStorage();
    return JSON.stringify([[...loadHeavy(store)], [...loadHeavy(store, 'g')], loadHinges(store), this.furn.kept?.hung, this.furn.kept?.ways]);
  }
  /** 다른 화면에서 고친 값이 여기의 답에 들었으면 다시 셈한다 */
  recheck(): void {
    if (!this.opened || !this.got || this.made === this.inputs()) return;
    this.got = null;
    void this.run();
  }
  close(): void {
    this.opened = false;
    this.wipe();
  }
  /** 답이 달라졌는지 볼 글(작업 묶음) */
  get sign(): string {
    return JSON.stringify([this.book, this.furn.kept?.hung, this.furn.kept?.ways]);
  }
  /** 문이 없다 */
  get empty(): boolean {
    return !!this.got && !this.got.length;
  }

  // ───────────────────────── 셈 ─────────────────────────

  private idle(): void {
    for (const ok of this.waits.splice(0)) ok();
  }
  private async run(): Promise<void> {
    const turn = ++this.turn;
    const alive = (): boolean => turn === this.turn;
    const { list, d, furn } = this;
    if (!list) return this.idle();
    [this.busy, this.failed] = [true, false];
    const made = this.inputs();
    this.book = loadHinges(safeStorage());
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
      const own = new Map(furn.kept?.hung?.map((x) => [x[0], x] as const));
      const marks = this.book.stays.map((x) => lotMark(x.name));
      const got = await pace(hingesOf(model, list, furn, {
        d: loadHeavy(store), iron: (k) => { const v = iron.get(this.grips.get(k) ?? ''); return v === undefined ? null : Number(v); }, way: (key) => ways.get(key) ?? '', book: this.book,
        extra: (key) => { const x = own.get(key); if (!x) return undefined; const stay = marks.indexOf(x[2]); return { add: x[1], stay: x[2] && stay >= 0 ? stay : null, n: x[3] || null }; },
      }), alive);
      if (!alive()) return;
      this.got = got ?? null;
      this.made = made;
      this.led = settled(model, (key) => ways.get(key) ?? '').led.size;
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
  /** 철물(solids의 번호)의 종류의 지문 */
  private grips = new Map<number, string>();
  /** 답이 나올 때까지 */
  async ready(): Promise<boolean> {
    if (this.busy) await new Promise<void>((ok) => { this.waits.push(ok); });
    else if (!this.failed && (!this.got || this.made !== this.inputs())) await this.run();
    return !!this.got;
  }

  // ───────────────────────── 글 ─────────────────────────

  private get lang(): string {
    return document.documentElement.lang || 'ko';
  }
  private get comma(): boolean {
    return usesDecimalComma(this.lang);
  }
  private get inch(): boolean {
    return heavyUnits(this.d.units).inch;
  }
  private get unit(): { per: number; name: string } {
    return this.inch ? { per: 25.4, name: 'in' } : { per: 1, name: 'mm' };
  }
  private n(mm: number): string {
    return fmtNum(mm / this.unit.per, this.inch ? 2 : 0);
  }
  private long(mm: number): string {
    return `${this.n(mm)} ${this.unit.name}`;
  }
  private heavy(kg: number): string {
    return this.inch ? `${fmtNum(kg / LB, 2)} lb` : `${fmtNum(kg, 2)} kg`;
  }
  private force(n: number): string {
    return this.inch ? `${fmtNum(n / LBF, 1)} lbf` : `${fmtNum(n, 0)} N`;
  }
  /** 쇼바의 값의 단위와, 그 하나의 kg·mm */
  private get power(): [string, number] {
    return this.inch ? ['lb·in', LB * 25.4] : ['kg·mm', 1];
  }
  private lf(v: number): string {
    const [name, per] = this.power;
    return `${fmtNum(v / per, 0)} ${name}`;
  }
  private name(x: Swing): Mixed {
    return joinMixed(x.doors.map((d) => partsName(this.model!, this.list!, this.furn, d.leaf.own)), ' + ');
  }
  /** 몇째인지를 뺀 이름: 같은 문끼리 모으는 데 쓴다 */
  private kind(x: Swing): string {
    return x.doors.map((d) => d.leaf.own.map((k) => this.rowOf(k)).sort((a, b) => a - b).join()).join('+');
  }
  private rowOf(k: number): number {
    return this.furn.aparts[this.model!.aparts[k]![0]!]!.row;
  }
  private sideText(x: Swing): Mixed {
    if (!x.side) return ['여는 쪽을 모름'];
    return x.fold ? joinMixed([[SIDES[x.side]], ['두 짝으로 접음']]) : [SIDES[x.side]];
  }
  private needText(x: Swing): string {
    return x.need === null ? '' : Number.isFinite(x.need) ? uiText(`${fmtCount(x.need)}개`) : uiText('표에 없음');
  }
  private stayText(x: Swing): Mixed {
    if (x.lf === null) return [];
    const said: Mixed[] = [mix`값 ${F(this.lf(x.lf))}`];
    if (x.stay) said.push(mix`${F(x.stay.name)} × ${fmtCount(x.n!)}`, mix`하나가 ${F(this.lf(x.share!))}`);
    return joinMixed(said);
  }
  private lackText(x: Swing): Mixed[] {
    return x.lacks.map((k) => [LACKS[k]]);
  }
  private spotText(l: readonly number[]): string {
    return l.length ? `${l.map((s) => this.n(s)).join(', ')} ${this.unit.name}` : '';
  }
  /** 문마다의 말: 잰 것과 살필 것 */
  private details(x: Swing): Mixed[] {
    const flat = !x.side || upright(x.side);
    const row = (k: number): Mixed => partsName(this.model!, this.list!, this.furn, [k]);
    return [
      ...this.lackText(x),
      ...(x.mid ? [mix`무게중심: 왼쪽에서 ${F(this.long(x.mid[0]))}, 아래에서 ${F(this.long(x.mid[1]))}`] : []),
      ...(x.grip || x.add ? [mix`손잡이와 따로 붙는 무게 ${F(this.heavy(x.grip + x.add))}까지 넣었습니다`] : []),
      ...(x.bare ? [[`무게를 넣지 않은 손잡이 ${fmtCount(x.bare)}개는 들지 않았습니다`]] : []),
      ...(x.ends && flat ? [mix`아래 끝에서 ${F(this.long(x.ends[0]))}, 위 끝에서 ${F(this.long(x.ends[1]))}`] : []),
      ...(x.ends && !flat ? [mix`왼쪽 끝에서 ${F(this.long(x.ends[0]))}, 오른쪽 끝에서 ${F(this.long(x.ends[1]))}`] : []),
      ...(x.gap === null ? [] : [mix`경첩 사이 가장 넓은 데 ${F(this.long(x.gap))}`]),
      ...(x.seam === null ? [] : [[`두 짝을 잇는 경첩 ${fmtCount(x.seam)}개`]]),
      ...(x.need !== null && x.wide > x.size[0] + 0.05 ? [mix`표와 견준 폭: 두 옆판의 바깥까지 ${F(this.long(x.wide))}`] : []),
      ...x.hits.map((q) => mix`${F(this.n(x.spots[q.spot]!.at))}의 경첩이 ${F(mixText(row(q.part)))}에 ${F(this.long(q.over))} 걸립니다`),
      ...(x.pull === null ? [] : [mix`맨 위 경첩이 당겨지는 힘 ${F(this.force(x.pull))} = 무게 × 변에서 무게중심까지 ${F(this.long(x.arm!))} ÷ 위아래 경첩의 거리 ${F(this.long(x.spots.at(-1)!.at - x.spots[0]!.at))}`]),
      ...(x.lift.length ? [mix`문 끝을 드는 힘: ${F(x.lift.map((q) => `${fmtNum(q.deg, 0)}° ${this.force(q.n)}`).join(', '))}`] : []),
      ...(x.lf === null ? [] : [mix`쇼바의 값 ${F(this.lf(x.lf))} = 무게 × 높이 ${F(this.long(x.tall!))}`]),
      ...(x.stay ? [mix`${F(x.stay.name)} × ${fmtCount(x.n!)}: 하나의 몫 ${F(this.lf(x.share!))}, 표의 폭은 하나에 ${F(`${x.stay.lo === null ? '–' : this.lf(x.stay.lo / x.stay.n)} ~ ${x.stay.hi === null ? '–' : this.lf(x.stay.hi / x.stay.n)}`)}`] : x.fits.length ? [mix`표에서 맞는 것: ${F(x.fits.map((q) => `${this.book.stays[q.stay]!.name} × ${q.n}`).join(', '))}`] : x.lf !== null && this.book.stays.length ? [['표에 맞는 쇼바가 없습니다']] : []),
      ...(x.stays.length ? [[`모형에서 찾은 쇼바 ${fmtCount(x.stays.length)}개`]] : []),
      ...(x.more.length && flat ? [mix`더 달 자리: 아래 끝에서 ${F(x.more.map((s) => this.long(s)).join(', '))}`] : []),
      ...(x.more.length && !flat ? [mix`더 달 자리: 왼쪽 끝에서 ${F(x.more.map((s) => this.long(s)).join(', '))}`] : []),
      ...(x.tight ? [[`걸리는 것을 비킬 데가 없어 자리를 정하지 못한 경첩 ${fmtCount(x.tight)}개`]] : []),
      ...(x.flags.includes('few') && !x.more.length && !x.tight ? [['더 달 자리는 「문 끝에서 가장 가깝게」를 넣으면 정합니다']] : []),
    ];
  }

  // ───────────────────────── 고치기 ─────────────────────────

  private editBook(f: (b: HingeBook) => void, again = ''): void {
    this.lost = !editHinges(safeStorage(), f);
    this.book = loadHinges(safeStorage());
    this.said = [];
    if (again) this.refold(again);
    this.rehung();
  }
  /** 문에 따로 넣은 것. 같은 줄의 문 모두에 */
  private editDoor(l: readonly Swing[], f: (x: KeptHung) => void): void {
    const keys = l.map((x) => x.doors[0]!.key);
    const was = new Map(this.furn.kept?.hung?.map((x) => [x[0], x] as const));
    for (const key of keys) { const x: KeptHung = [...(was.get(key) ?? [key, 0, '', 0])] as KeptHung; f(x); if (x[1] || x[2]) was.set(key, x); else was.delete(key); }
    const next = [...was.values()];
    void this.furn.remember(() => ({ hung: next.length ? next : undefined })).then(() => this.rehung());
  }
  private button(key: string, name: string, run: () => void, more: Record<string, string | boolean | undefined> = {}): HTMLButtonElement {
    const b = h('button', { class: 'mini-btn', type: 'button', 'data-hinge': key, ...more }, name);
    b.addEventListener('click', run);
    return b;
  }
  /** 수의 칸. per: 화면의 하나가 얼마인가 */
  private number(key: string, name: Mixed, value: number | null, per: number, set: (v: number | null) => void, { most, whole = false, own }: { most: number; whole?: boolean; own?: string }): HTMLElement {
    const x = h('input', { type: 'text', inputmode: whole ? 'numeric' : 'decimal', class: 'nest-input', 'data-hinge': key, maxlength: '12', autocomplete: 'off', spellcheck: 'false', ...(own ? { 'aria-label': own, 'data-i18n-keep': 'aria-label' } : {}) });
    x.value = value ? num(value / per, this.inch ? 4 : 2, this.comma) : '';
    x.addEventListener('change', () => {
      const typed = x.value.trim();
      const got = typed ? readPrice(typed, this.comma) : null;
      const v = got === null ? null : Number(got) * per;
      const why = typed && (v === null || v <= 0) ? '값을 읽지 못했습니다. 0보다 큰 수를 넣으세요.' : v !== null && (v > most || (whole && !Number.isInteger(v))) ? (whole ? `1부터 ${fmtCount(most)}까지의 정수를 넣으세요.` : `${fmtCount(Math.floor(most / per))}보다 크지 않은 수를 넣으세요.`) : '';
      if (why) this.bad.set(key, why); else this.bad.delete(key);
      if (why) { x.setAttribute('aria-invalid', 'true'); x.setAttribute('aria-describedby', 'hinge-error'); } else for (const a of ['aria-invalid', 'aria-describedby']) x.removeAttribute(a);
      this.tellBad();
      if (!why) set(v);
    });
    return own ? x : h('label', { class: 'nest-field' }, h('span', SKIP, ...mixNodes(name)), x);
  }
  private tellBad(): void {
    const error = this.body?.querySelector<HTMLElement>('#hinge-error');
    const [first] = this.bad.values();
    if (error) { error.hidden = !first; error.textContent = first ? uiText(first) : ''; }
  }
  private fold(id: string, title: string, open: boolean, fill: () => (Node | string)[]): HTMLElement {
    const own = h('div', { 'data-hinge-part': id }, ...fill());
    this.fills.set(id, fill);
    const el = h('details', { class: 'nest-turns', open: this.folds[id] ?? open }, h('summary', { 'data-hinge': `fold-${id}` }, title), own);
    el.addEventListener('toggle', () => { this.folds[id] = el.open; });
    return el;
  }
  private readonly fills = new Map<string, () => (Node | string)[]>();
  /** 표 하나만 다시 그리고, 앞의 칸으로 돌아간다 */
  private refold(id: string): void {
    const el = this.body?.querySelector<HTMLElement>(`[data-hinge-part="${id}"]`);
    if (!el) return;
    const at = (document.activeElement as HTMLElement | null)?.dataset.hinge;
    el.replaceChildren(...this.fills.get(id)!());
    if (at) (el.querySelector<HTMLElement>(`[data-hinge="${at}"]`) ?? el.querySelector<HTMLElement>('button'))?.focus({ preventScroll: true });
  }
  /** 줄마다 칸이 있는 표 */
  private grid(heads: readonly string[], rows: readonly (Node | string)[][], label: string): HTMLElement {
    return h('div', { class: 'sets-table hinge-table', role: 'group', tabindex: '0', 'aria-label': label }, h('table', {}, h('thead', {}, h('tr', {}, ...heads.map((s) => h('th', { scope: 'col', ...SKIP }, s)))), h('tbody', {}, ...rows.map((r) => h('tr', {}, ...r.map((x) => h('td', {}, x)))))));
  }
  /** 붙여넣는 칸. read: 줄 하나를 표의 줄로. 읽지 못한 줄은 그대로 남기고 말한다 */
  private paste<T>(id: string, read: (cells: (number | null | string)[]) => T | null, put: (l: T[]) => void): HTMLElement[] {
    const area = h('textarea', { class: 'nest-input', rows: '3', 'data-hinge': `${id}-paste`, autocomplete: 'off', spellcheck: 'false', 'aria-label': '붙여넣을 표' });
    const go = this.button(`${id}-read`, '붙여넣은 줄 더하기', () => {
      const [ok, left]: [T[], string[]] = [[], []];
      for (const line of area.value.split(/\r?\n/)) { if (!line.trim()) continue; const c = splitLine(line, this.comma); const x = c && read(c); if (x) ok.push(x); else left.push(line); }
      if (ok.length) put(ok);
      this.said = ok.length || left.length ? joinMixed([[`더한 줄 ${fmtCount(ok.length)}개`], ...(left.length ? [[`읽지 못한 줄 ${fmtCount(left.length)}개는 칸에 남겼습니다`]] : [])]) : ['붙여넣은 것이 없습니다'];
      const now = this.body?.querySelector<HTMLTextAreaElement>(`[data-hinge="${id}-paste"]`);
      if (now) now.value = left.join('\n');
      this.redraw();
    });
    return [area, h('div', { class: 'file-acts' }, go)];
  }
  /** 표 하나: 옆으로 여는 문의 것(rules)과 위아래로 여는 문의 것(flaps) */
  private rulesForm(which: 'rules' | 'flaps'): (Node | string)[] {
    const { near, far, gap } = this.book;
    const rules = this.book[which];
    const flap = which === 'flaps';
    const id = flap ? 'flap' : 'rule';
    const { per, name } = this.unit;
    const [kg, mass] = this.inch ? [LB, 'lb'] : [1, 'kg'];
    const heads = [`${uiText('높이까지')}(${name})`, `${uiText('폭까지')}(${name})`, `${uiText('무게까지')}(${mass})`, uiText('경첩의 수'), ''];
    const cell = (k: number, key: 'tall' | 'wide' | 'kg', by: number, most: number, col: number): HTMLElement => this.number(`${id}-${k}-${key}`, [], rules[k]![key], by, (v) => this.editBook((b) => { b[which][k]![key] = v; }), { most, own: `${k + 1}: ${heads[col]!}` });
    const limit = (key: 'near' | 'far' | 'gap', label: string, value: number | null): HTMLElement => this.number(key, [F(`${uiText(label)}(${name})`)], value, per, (v) => this.editBook((b) => { b[key] = v; }), { most: MOST.long });
    return [
      ...(flap ? [
        hint('위로 여는 문의 경첩은 쇼바와 함께 문을 받치므로 옆으로 여는 문과 표가 다릅니다. 쓰는 쇼바나 경첩의 자료에서 옮기세요. 넣지 않으면 위아래로 여는 문의 수는 견주지 않습니다.'),
        hint('문의 폭이 아니라 그 문을 단 두 옆판의 바깥까지의 폭으로 견줍니다. 칸마다 문이 있으면 그 칸 양쪽에 선 판까지 잽니다. 두 짝으로 접는 문은 두 짝을 합친 무게로 보고, 두 짝을 잇는 경첩도 같은 수와 견줍니다. 자료에 「1200부터 3개」라고 적혀 있으면 1199까지 2개로 적으세요.'),
      ] : [hint('쓰는 경첩의 자료에 적힌 표를 옮기세요. 줄마다 그 높이와 폭, 무게까지면 몇 개인지입니다. 문이 드는 줄 가운데 가장 적은 수를 씁니다. 옆으로 여는 문에만 견줍니다.')]),
      hint('모든 줄에 같은 칸을 채우세요. 높이만 적은 줄과 무게만 적은 줄이 따로 있으면 다른 표로 보고, 저마다 본 수 가운데 많은 쪽을 씁니다.'),
      ...(rules.length ? [this.grid(heads, rules.map((r, k) => [cell(k, 'tall', per, MOST.long, 0), cell(k, 'wide', per, MOST.long, 1), cell(k, 'kg', kg, MOST.kg, 2), this.number(`${id}-${k}-n`, [], r.n || null, 1, (v) => this.editBook((b) => { b[which][k]!.n = v ?? 0; }), { most: MOST.n, whole: true, own: `${k + 1}: ${heads[3]!}` }), this.button(`${id}-${k}-del`, '빼기', () => { this.dropBad(`${id}-`); this.editBook((b) => { b[which].splice(k, 1); }, which); }, { 'aria-label': `${k + 1}: ${uiText('빼기')}`, 'data-i18n-keep': 'aria-label' })]), flap ? '위아래로 여는 문의 경첩의 표' : '경첩의 표')] : []),
      h('div', { class: 'file-acts' }, this.button(`${id}-add`, '줄 더하기', () => { this.editBook((b) => { b[which].push({ tall: null, wide: null, kg: null, n: 0 }); }, which); this.land(`${id}-${this.book[which].length - 1}-${flap ? 'wide' : 'tall'}`); }, { disabled: rules.length >= MOST.rows })),
      hint('표를 붙여넣으려면 높이, 폭, 무게, 수의 차례로 한 줄에 하나씩 적습니다. 칸은 탭이나 쌍반점(;)으로 나누고, 가리지 않는 칸은 비웁니다.'),
      ...this.paste<Rule>(which, (c) => { const v = Array.from({ length: 4 }, (_, k) => c[k] ?? null); const [a, b, w, n] = v; return c.length <= 4 && v.every((x) => typeof x !== 'string') && typeof n === 'number' && Number.isInteger(n) && n > 0 && n <= MOST.n && [a, b, w].every((x) => x === null || (x as number) > 0) ? { tall: a === null ? null : (a as number) * per, wide: b === null ? null : (b as number) * per, kg: w === null ? null : (w as number) * kg, n } : null; }, (l) => this.editBook((b) => { b[which] = [...b[which], ...l].slice(0, MOST.rows); }, which)),
      ...(flap ? [] : [
        h('div', { class: 'nest-fields' }, limit('near', '문 끝에서 가장 가깝게', near), limit('far', '문 끝에서 가장 멀게', far), limit('gap', '두 경첩 사이 가장 멀게', gap)),
        hint('문 끝에서 경첩의 가운데까지입니다. 비우면 재기만 하고 견주지 않습니다.'),
      ]),
    ];
  }
  private staysForm(): (Node | string)[] {
    const { stays, tall, twice, open } = this.book;
    const [unit, per] = this.power;
    const heads = [uiText('쇼바의 이름'), `${uiText('값의 처음')}(${unit})`, `${uiText('값의 끝')}(${unit})`, uiText('몇 개를 달 때의 값인가'), ''];
    const cell = (k: number, key: 'lo' | 'hi', col: number): HTMLElement => this.number(`stay-${k}-${key}`, [], stays[k]![key], per, (v) => this.editBook((b) => { b.stays[k]![key] = v; }), { most: MOST.lf, own: `${k + 1}: ${heads[col]!}` });
    const name = (k: number): HTMLElement => { const x = h('input', { type: 'text', class: 'nest-input', 'data-hinge': `stay-${k}-name`, maxlength: String(MOST.name), autocomplete: 'off', spellcheck: 'false', 'aria-label': `${k + 1}: ${heads[0]!}`, 'data-i18n-keep': 'aria-label' }); x.value = stays[k]!.name; x.addEventListener('change', () => this.editBook((b) => { b.stays[k]!.name = x.value.trim(); })); return x; };
    const high = h('select', { class: 'nest-input', 'data-hinge': 'tall' }, h('option', { value: 'body' }, '장의 높이'), h('option', { value: 'door' }, '문의 높이'));
    high.value = tall;
    high.addEventListener('change', () => this.editBook((b) => { b.tall = high.value === 'door' ? 'door' : 'body'; }));
    const two = h('input', { type: 'checkbox', 'data-hinge': 'twice' });
    two.checked = twice;
    two.addEventListener('change', () => this.editBook((b) => { b.twice = two.checked; }));
    return [
      hint('위로 여는 문의 쇼바는 무게 × 높이로 고릅니다. 쓰는 제품의 자료에서 값의 처음과 끝, 그 값이 한 개를 달 때의 것인지 두 개를 달 때의 것인지를 옮기세요.'),
      ...(stays.length ? [this.grid(heads, stays.map((r, k) => [name(k), cell(k, 'lo', 1), cell(k, 'hi', 2), this.number(`stay-${k}-n`, [], r.n, 1, (v) => this.editBook((b) => { b.stays[k]!.n = v ?? 1; }), { most: MOST.n, whole: true, own: `${k + 1}: ${heads[3]!}` }), this.button(`stay-${k}-del`, '빼기', () => { this.dropBad('stay-'); this.editBook((b) => { b.stays.splice(k, 1); }, 'stays'); }, { 'aria-label': `${k + 1}: ${uiText('빼기')}`, 'data-i18n-keep': 'aria-label' })]), '쇼바의 표')] : []),
      h('div', { class: 'file-acts' }, this.button('stay-add', '줄 더하기', () => { this.editBook((b) => { b.stays.push({ name: '', lo: null, hi: null, n: 1 }); }, 'stays'); this.land(`stay-${this.book.stays.length - 1}-name`); }, { disabled: stays.length >= MOST.rows })),
      hint('표를 붙여넣으려면 이름, 값의 처음, 값의 끝, 몇 개를 달 때의 값인지의 차례로 한 줄에 하나씩 적습니다. 칸은 탭이나 쌍반점(;)으로 나눕니다.'),
      ...this.paste<Stay>('stays', (c) => { const [name_, lo, hi, n = 1] = c; const ok = (x: unknown): x is number | null => x === null || (typeof x === 'number' && x > 0); return c.length >= 2 && c.length <= 4 && name_ !== null && ok(lo ?? null) && ok(hi ?? null) && ((lo ?? null) !== null || (hi ?? null) !== null) && typeof n === 'number' && Number.isInteger(n) && n > 0 && n <= MOST.n ? { name: String(name_).slice(0, MOST.name), lo: lo ? (lo as number) * per : null, hi: hi ? (hi as number) * per : null, n } : null; }, (l) => this.editBook((b) => { b.stays = [...b.stays, ...l].slice(0, MOST.rows); }, 'stays')),
      h('div', { class: 'nest-fields' }, h('label', { class: 'nest-field' }, h('span', {}, '쇼바의 값에 쓰는 높이'), high), this.number('open', ['드는 힘을 볼 가장 큰 각(°)'], open, 1, (v) => this.editBook((b) => { b.open = v ?? 90; }), { most: MOST.open })),
      h('label', { class: 'prow opt' }, two, h('span', { class: 'name' }, '손잡이의 무게를 두 번 세기')),
      hint('Blum의 자료는 장의 높이(mm) × 손잡이를 두 번 센 문의 무게(kg)를 쓰고, 두 쪽에 달면 견디는 값이 두 배라고 적습니다. 회사와 제품마다 다르니 자료를 보고 고르세요.'),
    ];
  }
  /** 문에 든 재질의 밀도와 손잡이의 무게 */
  private weightsForm(): (Node | string)[] {
    const { got, model, list } = this;
    if (!got || !model || !list) return [hint('셈하는 중…')];
    const mats = new Map<string, Mixed>();
    const irons = new Map<string, Mixed>();
    for (const k of got.flatMap((x) => x.load)) {
      const r = model.solids[k]!.board ? list.rows[this.rowOf(k)] : undefined;
      if (r) mats.set(matMark(r.mats), r.mats.length ? joinMixed(r.mats.map((m) => [nameText(m)]), ' / ') : ['재질 없음']);
      const key = this.grips.get(k);
      if (key) irons.set(key, model.irons.get(k)!);
    }
    const [dense, per] = this.inch ? ['lb/ft³', LB / 0.3048 ** 3] : ['kg/m³', 1];
    const [mass, kg] = this.inch ? ['lb', LB] : ['kg', 1];
    const cell = (part: 'd' | 'g', key: string, name: Mixed, unit: string, by: number, most: number): HTMLElement => this.number(`${part}-${key}`, mix`${F(mixText(name))}(${F(unit)})`, Number(loadHeavy(safeStorage(), part).get(key) ?? 0) || null, by, (v) => { this.lost = !editHeavy(safeStorage(), key, v === null ? '' : String(+v.toFixed(5)), part); this.rehung(); this.host.fresh?.(); }, { most });
    return [
      hint('재질의 밀도와 손잡이 하나의 무게입니다. 「만들기 전 점검」과 「포장과 출고」의 것과 같습니다.'),
      h('div', { class: 'nest-fields' }, ...[...mats].map(([key, name]) => cell('d', key, name, dense, per, 3e4)), ...[...irons].map(([key, name]) => cell('g', key, name, mass, kg, 1e3))),
    ];
  }
  private dropBad(head: string): void {
    for (const k of [...this.bad.keys()]) if (k.startsWith(head)) this.bad.delete(k);
    this.tellBad();
  }
  private land(key: string): void {
    this.body?.querySelector<HTMLElement>(`[data-hinge="${key}"]`)?.focus({ preventScroll: true });
  }

  // ───────────────────────── 3D ─────────────────────────

  private wipe(): void {
    if (!this.marks) return;
    this.marks.remove();
    this.marks = null;
    this.host.overlay()?.set(MARK, null);
  }
  /** 경첩과 더 달 자리, 무게중심과 힘을 3D에 선으로 */
  private paint(x: Swing): void {
    this.wipe();
    const [o, { model }] = [this.host.overlay(), this];
    if (!o || !model) return;
    const { frame } = model.units[x.unit]!.sight;
    const at = (p: V3): V3 => [0, 1, 2].map((c) => model.base[c]! + (frame[0][c]! * p[0] + frame[1][c]! * p[1] + frame[2][c]! * p[2]) / model.mm) as V3;
    const root = x.doors[0]!.leaf;
    const lo = [0, 1, 2].map((c) => x.doors.reduce((m, d) => Math.min(m, d.leaf.lo[c]!), Infinity)) as V3;
    const hi = [0, 1, 2].map((c) => x.doors.reduce((m, d) => Math.max(m, d.leaf.hi[c]!), -Infinity)) as V3;
    const { side } = x;
    const flat = !side || upright(side);
    const front = lo[1] - 2;
    const spot = (s: number): V3 => (flat ? [side === 'right' ? root.hi[0] - 23 : root.lo[0] + 23, front, root.lo[2] + s] : [root.lo[0] + s, front, side === 'up' ? root.hi[2] - 23 : root.lo[2] + 23]);
    const [solid, dash]: [V3, V3][][] = [[], []];
    const cross = (l: [V3, V3][], p: V3, r: number): void => { for (const [a, b] of [[-1, -1], [-1, 1]] as const) l.push([at([p[0] + a * r, p[1], p[2] + b * r]), at([p[0] - a * r, p[1], p[2] - b * r])]); };
    const arrow = (p: V3, q: V3): void => { solid.push([at(p), at(q)]); const d = [q[0] - p[0], q[1] - p[1], q[2] - p[2]] as V3; const n = d[0] ? [0, 0, 1] : [1, 0, 0]; for (const s of [-1, 1]) solid.push([at(q), at([0, 1, 2].map((c) => q[c]! - 0.25 * d[c]! + s * 0.15 * Math.hypot(...d) * n[c]!) as V3)]); };
    if (side) { for (const s of x.spots) cross(solid, spot(s.at), 18); for (const s of x.more) cross(dash, spot(s), 18); }
    const long = 0.35 * Math.min(hi[0] - lo[0], hi[2] - lo[2]);
    // 맨 위 경첩은 문이 내려앉으며 문 쪽으로 당겨지고, 맨 아래는 밀린다
    if (flat && side && x.pull) { const to = side === 'right' ? -1 : 1; const [p, q] = [spot(x.spots.at(-1)!.at), spot(x.spots[0]!.at)]; arrow(p, [p[0] + to * long, p[1], p[2]]); arrow([q[0] + to * long, q[1], q[2]], q); }
    if (!flat && x.lift.length) { const p: V3 = [(lo[0] + hi[0]) / 2, front, side === 'up' ? lo[2] : hi[2]]; arrow(p, [p[0], p[1] - long, p[2]]); }
    const mid = x.mid && at([lo[0] + x.mid[0], front, lo[2] + x.mid[1]]);
    const down = x.mid && ([lo[0] + x.mid[0], front, lo[2] + x.mid[1]] as V3);
    if (down) arrow(down, [down[0], down[1], down[2] - long]);
    const g = (this.marks = svgEl('g', { class: 'join-marks' }));
    const paths = [solid, dash].flatMap((_, k) => [0, 1].map((on) => svgEl('path', { fill: 'none', stroke: on ? 'currentColor' : '#ffffff', 'stroke-width': on ? 2 : 4.5, 'stroke-linejoin': 'round', 'stroke-linecap': 'round', ...(k ? { 'stroke-dasharray': '4 4' } : {}) })));
    g.append(...paths);
    o.svg.append(g);
    o.set(MARK, (f) => {
      [solid, dash].forEach((l, k) => {
        const p = l.flatMap(([a, b]) => { const s = screenSegment(f, a, b); return s ? [`M${s[0].toFixed(1)} ${s[1].toFixed(1)}L${s[2].toFixed(1)} ${s[3].toFixed(1)}`] : []; });
        const c = !k && mid ? screenPoint(f, mid, 8) : null;
        if (c) p.push(`M${(c[0] - 7).toFixed(1)} ${c[1].toFixed(1)}a7 7 0 1 0 14 0a7 7 0 1 0 -14 0`);
        for (const on of [0, 1]) paths[2 * k + on]!.setAttribute('d', p.join(''));
      });
    });
  }
  private show3d(x: Swing): void {
    this.host.light(x.doors.flatMap((d) => [...d.leaf.own, ...d.leaf.along]).concat(x.spots.flatMap((s) => s.irons), x.stays).flatMap((k) => this.model!.aparts[k]!));
    this.paint(x);
  }

  // ───────────────────────── 답 ─────────────────────────

  private rows(): { of: Swing; all: Swing[] }[] {
    const { got, list } = this;
    if (!got || !list) return [];
    const no = (x: Swing): number => x.doors.reduce((m, d) => d.leaf.own.reduce((n, k) => { const r = this.rowOf(k); return r < 0 ? n : Math.min(n, noOf(list.rows, r)); }, m), Infinity);
    // 살필 것이 있는 문부터, 부품 번호의 차례로
    return rowsOf(got, (x) => this.kind(x)).sort((a, b) => +!a.of.flags.length - +!b.of.flags.length || no(a.of) - no(b.of));
  }
  private title(r: { of: Swing; all: Swing[] }): Mixed {
    return this.name(r.of);
  }
  private where(l: readonly Swing[]): string {
    return this.furn.units.length ? unitNos([...new Set(l.map((x) => x.doors[0]!.unit))]) : '';
  }
  private redraw(): void {
    const { live } = this;
    if (!live) return;
    const old = document.activeElement as HTMLElement | null;
    const at = old && live.contains(old) ? old.dataset.hinge : undefined;
    live.replaceChildren(...this.answered());
    this.refold('weights');
    if (at) live.querySelector<HTMLElement>(`[data-hinge="${at}"]`)?.focus({ preventScroll: true });
  }
  private answered(): HTMLElement[] {
    const p = (m: Mixed, cls = 'hint'): HTMLElement => h('p', { class: cls, ...SKIP }, ...mixNodes(m));
    const said = h('p', { class: 'cmp-status', role: 'status', ...SKIP }, ...mixNodes(this.said));
    if (this.failed) return [h('p', { class: 'nest-error', role: 'alert' }, FAILED), said];
    if (!this.got) return [h('p', { class: 'cmp-status', role: 'status' }, '문과 경첩을 찾는 중…'), said];
    const led = this.led ? [p([LED(this.led)])] : [];
    if (!this.got.length) return [h('p', { class: 'cmp-status', role: 'status' }, '여닫거나 접는 문을 찾지 못했습니다.'), ...led, said];
    const rows = this.rows();
    const odd = this.got.filter((x) => x.flags.length).length;
    return [
      h('p', { class: 'cmp-status', role: 'status', ...SKIP }, ...mixNodes(joinMixed([[`여닫거나 접는 문 ${fmtCount(this.got.length)}짝`], odd ? [`살필 문 ${fmtCount(odd)}짝`] : this.book.rules.length || this.book.flaps.length || this.book.stays.length ? ['표와 어긋난 문을 찾지 못했습니다'] : ['표를 넣으면 수가 맞는지 견줍니다']]))),
      this.table(rows),
      ...led,
      p([PROMISE]),
      h('div', { class: 'file-acts' }, this.button('print', '문마다의 그림과 값 인쇄', () => this.print()), this.button('csv', 'CSV 받기', () => this.csv())),
      said,
    ];
  }
  private table(rows: readonly { of: Swing; all: Swing[] }[]): HTMLElement {
    const tbody = h('tbody');
    const td = (m: Mixed | string): HTMLElement => h('td', SKIP, ...(typeof m === 'string' ? [m] : mixNodes(m)));
    const add = (i: number): HTMLElement => {
      const { of: x, all } = rows[i]!;
      const key = x.doors[0]!.key;
      const on = this.open_ === key;
      const b = this.button(`row-${i}`, '', () => { this.open_ = on ? '' : key; if (on) this.wipe(); else this.show3d(x); this.redraw(); }, { class: 'mini-btn paint-row', 'aria-expanded': String(on) });
      b.append(...mixNodes(this.title(rows[i]!)));
      tbody.append(h('tr', {}, h('th', { scope: 'row', ...SKIP }, b, ...(all.length > 1 ? [h('small', {}, ` × ${fmtCount(all.length)}`)] : []), h('small', {}, ' ', ...mixNodes(this.sideText(x))), ...(x.flags.length ? [h('span', { class: 'hinge-odd' }, ...mixNodes(joinMixed(x.flags.map((f) => [FLAGS[f]]))))] : [])),
        td(`${this.n(x.size[0])} × ${this.n(x.size[1])}`), td(x.kg === null ? '–' : this.heavy(x.kg)), td(x.lacks.includes('long') ? '–' : fmtCount(x.spots.length)), td(this.needText(x) || '–'), td(x.pull !== null ? this.force(x.pull) : x.lift.length ? this.force(x.lift.reduce((m, q) => Math.max(m, q.n), 0)) : '–')));
      if (on) tbody.append(h('tr', { class: 'paint-open' }, h('td', { colspan: '6' }, h('div', {}, this.card(x, all)))));
      return b;
    };
    const to = Math.min(this.shown, rows.length);
    for (let i = 0; i < to; i++) add(i);
    const more = moreBtn(rows.length, to, LINES, (from, end) => { this.shown = end; const first = add(from); for (let i = from + 1; i < end; i++) add(i); return first; });
    return h('div', {},
      h('div', { class: 'sets-table paint-table', role: 'group', tabindex: '0', 'aria-label': '문마다의 경첩과 힘' }, h('table', {}, h('thead', {}, h('tr', {}, ...['문의 이름', '크기', '무게', '찾은 경첩', '표의 경첩', '힘'].map((s) => h('th', { scope: 'col' }, s)))), tbody)),
      ...(more ? [more] : []),
      hint('힘은 옆으로 여는 문이면 맨 위 경첩이 당겨지는 힘, 위아래로 여는 문이면 문 끝을 드는 가장 큰 힘입니다. 문의 이름을 누르면 그림과 값이 나오고 3D에서 경첩과 힘을 보입니다.'));
  }
  /** 문 하나: 그림과 값, 그 문에 따로 넣을 것 */
  private card(x: Swing, all: readonly Swing[]): HTMLElement {
    const pic = h('div', { class: 'hinge-pic' });
    // 수와 좌표뿐이다(파일 글 없음)
    pic.innerHTML = doorSvg(x, (mm) => this.n(mm));
    const kept = this.furn.kept?.hung?.find((q) => q[0] === x.doors[0]!.key);
    const [mass, kg] = this.inch ? ['lb', LB] : ['kg', 1];
    const pick = h('select', { class: 'nest-input', 'data-hinge': 'pick' }, h('option', { value: '' }, '고르지 않음'), ...this.book.stays.map((s) => h('option', { value: lotMark(s.name), ...SKIP }, s.name || uiText('이름 없는 쇼바'))));
    pick.value = x.stay ? lotMark(x.stay.name) : '';
    pick.addEventListener('change', () => this.editDoor(all, (q) => { q[2] = pick.value; if (!pick.value) q[3] = 0; }));
    return h('div', { class: 'hinge-card' },
      h('div', { class: 'hinge-body' }, pic, h('ul', { class: 'nest-lots', ...SKIP }, ...this.details(x).map((m) => h('li', {}, ...mixNodes(m))))),
      hint(KEY),
      h('div', { class: 'nest-fields' },
        this.number('add', [F(`${uiText('따로 붙는 무게')}(${mass})`)], kept?.[1] || null, kg, (v) => this.editDoor(all, (q) => { q[1] = v ?? 0; }), { most: MOST.kg }),
        ...(x.side === 'up' && this.book.stays.length ? [h('label', { class: 'nest-field' }, h('span', {}, '이 문의 쇼바'), pick), ...(x.stay ? [this.number('count', ['다는 수'], x.n, 1, (v) => this.editDoor(all, (q) => { q[3] = v ?? 0; }), { most: MOST.n, whole: true })] : [])] : [])),
      hint('따로 붙는 무게는 그리지 않은 거울이나 덧댄 것의 무게입니다. 문의 한가운데에 있는 것으로 봅니다.'),
      h('div', { class: 'file-acts' }, this.button('see', '3D에서 보기', () => { this.show3d(x); this.host.reveal(); }), ...(x.spots.some((s) => s.cups) || x.more.length ? [this.button('sets', '경첩 구멍의 틀 열기', () => this.host.sets(this.rowOf(this.cupped(x))))] : [])));
  }
  /** 경첩의 컵이 있는 부품(없으면 문의 첫 부품) */
  private cupped(x: Swing): number {
    const root = x.doors[0]!.leaf;
    const rows = this.list!.rows;
    return root.own.find((k) => { const r = this.rowOf(k); return r >= 0 && rows[r]!.depths.length > 0; }) ?? root.own[0]!;
  }

  // ───────────────────────── 내기 ─────────────────────────

  private sheet(): HingeSheet {
    const say = (m: Mixed): string => mixText(m);
    return {
      title: this.d.name,
      notes: [PROMISE, KEY].map(uiText),
      lines: this.rows().map(({ of: x, all }): HingeLine => ({
        name: say(this.name(x)), where: this.where(all), count: all.length, side: say(this.sideText(x)), size: `${this.n(x.size[0])} × ${this.n(x.size[1])} × ${this.n(x.size[2])} ${this.unit.name}`, kg: x.kg === null ? '' : this.heavy(x.kg),
        mid: x.mid ? say(mix`왼쪽에서 ${F(this.long(x.mid[0]))}, 아래에서 ${F(this.long(x.mid[1]))}`) : '', have: x.lacks.includes('long') ? '' : fmtCount(x.spots.length), need: this.needText(x), at: this.spotText(x.spots.map((s) => s.at)), more: this.spotText(x.more),
        pull: x.pull === null ? '' : this.force(x.pull), lift: x.lift.map((q) => `${fmtNum(q.deg, 0)}° ${this.force(q.n)}`).join(', '), stay: say(this.stayText(x)), flags: [...x.flags.map((f) => uiText(FLAGS[f])), ...this.lackText(x).map(say)], svg: doorSvg(x, (mm) => this.n(mm)),
      })),
    };
  }
  // ───────────────────────── 626차: 가구마다 확인 ─────────────────────────

  /** 살필 것 하나와 잰 값 */
  private flagText(x: Swing, f: Flag): Mixed {
    const count = (have: number): Mixed => mix`${F(uiText(`${fmtCount(have)}개`))}, 표의 경첩 ${F(this.needText(x))}`;
    if (f === 'few') return joinMixed([[FLAGS[f]], count(x.spots.length)]);
    if (f === 'seam') return joinMixed([[FLAGS[f]], count(x.seam!)]);
    if (f === 'hit') return joinMixed(x.hits.map((q) => mix`${F(this.n(x.spots[q.spot]!.at))}의 경첩이 ${F(mixText(partsName(this.model!, this.list!, this.furn, [q.part])))}에 ${F(this.long(q.over))} 걸립니다`));
    if (f === 'near' || f === 'far') return joinMixed([[FLAGS[f]], [F(this.long(f === 'near' ? Math.min(x.ends![0], x.ends![1]) : Math.max(x.ends![0], x.ends![1])))]]);
    if (f === 'wide') return joinMixed([[FLAGS[f]], [F(this.long(x.gap!))]]);
    if (f === 'weak' || f === 'strong') return joinMixed([[FLAGS[f]], this.stayText(x)]);
    if (f === 'over') return joinMixed([[FLAGS[f]], [F(`${this.n(x.size[0])} × ${this.long(x.size[1])}`)], ...(x.kg === null ? [] : [[F(this.heavy(x.kg))]])]);
    return [FLAGS[f]];
  }
  /** 문마다의 답을 가구마다의 말로. 새로 셈하지 않는다 */
  tell(): Told[] {
    const { got, model, book } = this;
    if (!got || !model) return [];
    const go = (key: string): Goto => ({ view: 'hinge', key });
    const limits = [book.near, book.far, book.gap].every((v) => v === null);
    return got.flatMap((x): Told[] => {
      const { unit } = model.units[x.unit]!;
      const names = [this.name(x)];
      const item = (text: Mixed, to = go(x.doors[0]!.key)): Item => ({ names, text, go: to });
      const flat = !x.side || upright(x.side);
      const rules = (flat ? book.rules : book.flaps).filter((q) => q.n);
      const byWeight = rules.some((q) => q.kg !== null);
      const lack = (k: Lack, to?: Goto): Item[] => (x.lacks.includes(k) ? [item([LACKS[k]], to)] : []);
      const heavy = [...lack('dense', go('fold-weights')), ...lack('odd')];
      const bare = x.bare ? [item([`무게를 넣지 않은 손잡이 ${fmtCount(x.bare)}개는 들지 않았습니다`], go('fold-weights'))] : [];
      const out: Told[] = [{
        unit, kind: 'hinge', n: 1, finds: x.flags.filter((f) => f !== 'weak' && f !== 'strong').map((f) => item(this.flagText(x, f))),
        blinds: [
          ...(!x.side ? lack('side', { view: 'check', key: 'ways' }) : [
            ...(rules.length ? [] : [item([flat ? '경첩의 표를 넣지 않아 수가 맞는지 보지 않음' : '위아래로 여는 문의 경첩의 표를 넣지 않아 수가 맞는지 보지 않음'], go(flat ? 'fold-rules' : 'fold-flaps'))]),
            ...(byWeight ? [...heavy, ...bare] : []), ...lack('long'),
            ...(x.lacks.includes('none') ? [item(x.need !== null && Number.isFinite(x.need) ? mix`경첩을 찾지 못함: 표대로면 ${F(this.needText(x))}` : [LACKS.none])] : []),
          ]),
        ],
        notes: limits && x.spots.length ? [['경첩의 자리는 한계를 넣지 않아 재기만 함']] : [],
      }];
      if (x.side === 'up') {
        out.push({
          unit, kind: 'stay', n: 1,
          finds: [...x.flags.filter((f) => f === 'weak' || f === 'strong').map((f) => item(this.flagText(x, f))), ...(x.lf !== null && !x.stay && book.stays.length && !x.fits.length ? [item(mix`표에 맞는 쇼바가 없습니다: 값 ${F(this.lf(x.lf))}`)] : [])],
          blinds: [
            ...(book.stays.length ? [] : [item(['쇼바의 표를 넣지 않아 맞는지 보지 않음'], go('fold-stays'))]), ...heavy, ...bare, ...lack('many'), ...lack('body', go('fold-stays')),
            ...(x.lf !== null && !x.stay && x.fits.length ? [item(mix`이 문의 쇼바를 고르지 않음. 표에서 맞는 것: ${F(x.fits.map((q) => `${book.stays[q.stay]!.name} × ${q.n}`).join(', '))}`)] : []),
            // 표의 줄에 한쪽 값이 비었으면 그쪽은 견주지 않은 것이다
            ...(x.stay && (x.stay.lo === null || x.stay.hi === null) ? [item(['고른 쇼바의 값이 한쪽만 있어 다른 쪽은 보지 않음'], go('fold-stays'))] : []),
          ],
        });
      } else if (x.side === 'down') out.push({ unit, kind: 'stay', n: 1, blinds: [item(['아래로 여는 문을 붙잡는 철물이 맞는지는 보지 않음'])] });
      // 위로 여는 문일 수도 있다
      else if (!x.side) out.push({ unit, kind: 'stay', n: 1, blinds: lack('side', { view: 'check', key: 'ways' }) });
      // 그리지 않은 경첩은 철물 목록이 세지 않는다
      if (x.lacks.includes('none') || (!x.side && !x.doors.some((q) => q.leaf.irons.length))) out.push({ unit, kind: 'blank', n: 1, blinds: [item(['경첩을 그리지 않아 철물 목록에 들지 않음'])] });
      return out;
    });
  }
  /** 무엇을 넣고 보았나: 이름과 값 */
  values(): [name: Mixed, value: Mixed][] {
    const { rules, flaps, stays } = this.book;
    const lines = (l: readonly unknown[]): Mixed => (l.length ? [`줄 ${fmtCount(l.length)}개`] : ['값을 넣지 않음']);
    return [[['경첩의 표'], lines(rules)], [['위아래로 여는 문의 경첩의 표'], lines(flaps)], [['쇼바의 표'], lines(stays)]];
  }
  /** 그 문이나 묶음을 펴고 초점을 둔다 */
  goTo(key: string): void {
    const { body } = this;
    if (key.startsWith('fold-')) { const el = body?.querySelector<HTMLElement>(`[data-hinge="${key}"]`); el?.closest('details')?.setAttribute('open', ''); el?.focus({ preventScroll: true }); el?.scrollIntoView?.({ block: 'center' }); return; }
    const rows = this.rows();
    const at = rows.findIndex((q) => q.all.some((x) => x.doors[0]!.key === key));
    if (at < 0) return;
    this.open_ = rows[at]!.of.doors[0]!.key;
    this.shown = Math.max(this.shown, at + 1);
    this.redraw();
    this.show3d(rows[at]!.all.find((x) => x.doors[0]!.key === key)!);
    const el = this.live?.querySelector<HTMLElement>(`[data-hinge="row-${at}"]`);
    el?.focus({ preventScroll: true });
    el?.scrollIntoView?.({ block: 'center' });
  }
  /** 작업 묶음에 넣을 쪽. 문이 없으면 null */
  async pack(alive: () => boolean): Promise<HTMLElement | null> {
    const ok = await this.ready();
    if (!alive()) return null;
    if (!ok) throw new Error(FAILED);
    return this.got!.length ? h('div', { class: 'print-steps print-checks print-hinges' }, hingePage(this.sheet())) : null;
  }
  private print(): void {
    if (!this.got) return;
    const [w, tall] = PAPERS[loadPaper(this.d.units)]!;
    printPages(h('div', { class: 'print-sheet print-steps print-checks print-hinges', 'aria-hidden': 'true', ...SKIP, translate: 'no' }, h('style', {}, hingeStyle(w, tall)), hingePage(this.sheet())));
  }
  private csv(): void {
    if (!this.got) return;
    const name = nameOf(this.d.name, '-hinges.csv');
    save(hingeCsv(this.sheet(), this.comma), name);
    this.host.track('csv');
    this.said = [F(name)];
    this.redraw();
  }
  render(el: HTMLElement): void {
    if (!this.list) return;
    this.book = loadHinges(safeStorage());
    this.bad.clear();
    const { rules, flaps, stays } = this.book;
    this.live = h('div', { class: 'paint-live' });
    this.body = h('div', { class: 'nest hinges' },
      hint('문마다 무게와 무게중심, 경첩의 수와 자리를 재고, 넣은 표와 견줍니다. 위아래로 여는 문은 드는 힘과 쇼바의 값도 셈합니다. 표는 비어 있습니다: 쓰는 철물의 자료에서 옮기세요.'),
      this.fold('rules', '경첩의 표', !rules.length, () => this.rulesForm('rules')),
      this.fold('flaps', '위아래로 여는 문의 경첩의 표', flaps.length > 0, () => this.rulesForm('flaps')),
      this.fold('stays', '쇼바의 표', stays.length > 0, () => this.staysForm()),
      this.fold('weights', '재질과 철물의 무게', true, () => this.weightsForm()),
      h('p', { class: 'nest-error', id: 'hinge-error', role: 'alert', hidden: true, ...SKIP }),
      ...(this.lost ? [hint('적은 것을 이 브라우저에 기억하지 못했습니다. 이 창에서만 씁니다.')] : []),
      this.live);
    el.append(groupSection('문의 경첩과 쇼바', this.body));
    this.live.replaceChildren(...this.answered());
    if (this.opened && !this.got && !this.busy && !this.failed) void this.run();
  }
}
