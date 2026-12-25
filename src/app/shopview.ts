/**
 * 601차: 「작업장」(누를 때 받는 조각) — 자르고 가공하고 조립하는 동안 휴대폰이나 태블릿을 작업대에 두고 부품마다 어디까지 했는지 표시하는 화면. 셈은 shopmarks.ts, 기억하고 고친 파일로 잇는 것은 furnview.ts다.
 *
 * - 화면을 다 덮는 상자로 연다. 원판마다 · 부품마다 · 가구마다 보고, 어디에서 표시해도 같은 표시다. 그래서 남은 수의 합이 어디에서나 같다
 * - 누르는 칸은 모두 60 px 넘게(장갑 낀 손). 잘못 누르면 같은 것을 다시 누르거나 「되돌리기」로 방금 전으로 돌아간다(100번까지)
 * - 이름표의 번호를 치면 그 부품의 가공 도면과 남은 수, 든 가구와 원판이 나온다. 3D에서는 그 부품을 강조하고, 표시한 것을 숨겨 남은 것만 볼 수 있다. 숨기는 것은 보기뿐이다: 목록과 배치는 그대로다
 * - 원판은 「원판에 앉히기」의 지금 배치다. 배치는 기억하지 않으므로 다시 열면 기억한 원판의 값으로 다시 앉힌다. 표시할 때 본 배치와 달라졌으면 그렇다고 말한다: 이미 자른 부품이 다른 원판에 나온다
 * - 화면이 꺼지지 않게 하는 것(Screen Wake Lock)은 브라우저가 되면 켜고, 안 되면 말한다. 다른 앱을 보고 오면 브라우저가 풀므로 다시 켠다
 * - 일의 양: 한 번 누를 때마다 부품 수에 비례한다
 */
import type { IndexRange } from 'opencad-viewer3d';
import { runsOf } from './apartmesh';
import type { SkpDoc } from './doc';
import { h } from './dom';
import type { DrawView } from './drawview';
import type { EdgeView } from './edgeview';
import { downloadBlob } from './exporter';
import { fileText as F, joinMixed, type Mixed } from './filetext';
import { fmtCount, fmtNum } from './format';
import type { FurnView, Unit } from './furnview';
import { mixNodes, mixText } from './i18n';
import { pickSkp } from './infotab';
import { closeWatch } from './kbd';
import { moreBtn } from './more';
import { hatched, type NestView, type ShopSheet } from './nestview';
import { kindName, unitNo } from './owners';
import { groupSection, hint } from './panel';
import { noOf } from './partno';
import { nameOf } from './partscsv';
import { names } from './platetext';
import type { PlateList } from './protocol';
import { cleared, did, type KeptDone, keyOf, type Left, leftOf, type LostMark, marked, type Marks, type Mask, nextOf, type Pieces, readMarks, type Stage, STAGES, writeMarks } from './shopmarks';
import { normalizeRanges } from './tree';
import { plainUnit } from './units';

export interface ShopHost {
  /** 탭을 다시 그린다 */
  show(): void;
  /** 3D의 보이기를 다시 맞춘다 */
  refresh(): void;
  /** 그 줄의 부품을 3D에서 강조한다 */
  light(row: number): void;
  /** 휴대폰이면 패널을 닫아 3D가 보이게 */
  reveal(): void;
  /** 3D 보기를 담은 칸 */
  stage(): HTMLElement | null;
  /** 상자를 열었다(back: Esc가 할 일) · 닫았다(null) */
  modal(back: (() => void) | null): void;
  /** 「원판에 앉히기」의 칸으로 */
  toNest(): void;
}

const NAMES: Readonly<Record<Stage, string>> = { 1: '잘랐음', 2: '가공함', 3: '조립함' };
const TODO: Readonly<Record<Stage, (n: number) => string>> = { 1: (n) => `자를 것 ${fmtCount(n)}개 남음`, 2: (n) => `가공할 것 ${fmtCount(n)}개 남음`, 3: (n) => `조립할 것 ${fmtCount(n)}개 남음` };
const NONE: Readonly<Record<Stage, string>> = { 1: '자를 것 없음', 2: '가공할 것 없음', 3: '조립할 것 없음' };
const OVER: Readonly<Record<Stage, string>> = { 1: '모두 잘랐음', 2: '모두 가공함', 3: '모두 조립함' };
const OFF: Readonly<Record<Stage, string>> = { 1: '「잘랐음」 풀기', 2: '「가공함」 풀기', 3: '「조립함」 풀기' };
const SUMS: Readonly<Record<Stage, (n: number) => string>> = { 1: (n) => `잘랐음 ${fmtCount(n)}개`, 2: (n) => `가공함 ${fmtCount(n)}개`, 3: (n) => `조립함 ${fmtCount(n)}개` };
const ALL: Readonly<Record<Stage, string>> = { 1: '이 장 모두 잘랐음', 2: '이 장 모두 가공함', 3: '이 장 모두 조립함' };
type Tab = 'sheet' | 'part' | 'unit';
const TABS: readonly (readonly [Tab, string])[] = [['sheet', '원판'], ['part', '부품'], ['unit', '가구']];
const SKIP = { 'data-i18n-skip': '' };
/** 되돌릴 수 있는 수와, 한 번에 그리는 줄 */
const [UNDO, LINES] = [100, 60];
const LOST: Readonly<Record<LostMark['why'], string>> = {
  gone: '크기나 구멍이 달라졌거나 없어져 표시를 푼 부품',
  fewer: '개수가 줄어 표시를 푼 부품',
  apart: '같은 가구의 것으로 이어지지 않아 「조립함」만 푼 부품',
};

/** 누른 것 하나: 말할 것과, 바뀐 부품의 전의 표시, 나머지 전의 것 */
interface Step {
  said: Mixed;
  before: Map<string, Mask>;
  rest: Marks['rest'];
  meta: Omit<KeptDone, 'list'>;
}
interface State {
  done: KeptDone;
  marks: Marks;
  pieces: Pieces;
}

export class ShopView {
  private list: PlateList | null = null;
  private state: State | null = null;
  private steps: Step[] = [];
  private stage: Stage = 1;
  private tab: Tab = 'sheet';
  private sheet = 0;
  /** 보는 가구(0은 어느 가구에도 들지 않은 것, null이면 모두)와 펴 놓은 부품의 줄 */
  private unit: number | null = null;
  private card = -1;
  private back: Tab = 'part';
  /** 남은 것만: 목록에서, 3D에서 */
  private todo = false;
  private only = false;
  private zoom = false;
  private shown = LINES;
  private said: Mixed = [];
  private typed = '';
  private busy = false;
  private box: HTMLElement | null = null;
  private close_: (() => void) | null = null;
  private float: HTMLElement | null = null;
  private body: HTMLElement | null = null;
  private lock: { release(): Promise<void> } | null = null;
  private awake: 'on' | 'off' | '' = '';
  /** 읽거나 저장한 것을 알리는 글(탭의 구역) */
  private note: Mixed = [];

  constructor(
    private readonly host: ShopHost,
    private readonly d: SkpDoc,
    private readonly furn: FurnView,
    private readonly nest: NestView,
    private readonly draws: DrawView,
    private readonly edges: EdgeView,
  ) {}

  set(list: PlateList | null): void {
    const again = !!list && this.list === list;
    this.list = list;
    this.state = null;
    if (again) return this.redraw();
    this.steps = [];
    [this.sheet, this.unit, this.card, this.shown, this.said, this.note] = [0, null, -1, LINES, [], []];
    if (!list) this.leave();
    else this.redraw();
  }
  /** 가구나 번호가 달라졌다 */
  regroup(): void {
    if (!this.list) return;
    this.state = null;
    this.redraw();
  }
  /** 표시한 것이 있는가 */
  get any(): boolean {
    const { done } = this.load();
    return done.list.length > 0 || !!done.lost?.length;
  }

  // ───────────────────────── 셈 ─────────────────────────

  private load(again = false): State {
    if (!this.state || again) {
      const done = this.furn.marked() ?? { list: [] };
      const pieces = this.furn.pieces();
      this.state = { done, pieces, marks: readMarks(done, pieces) };
    }
    return this.state;
  }
  private readonly works = (row: number): boolean => this.draws.works(row);
  private mask(row: number, nth: number): Mask {
    return this.load().marks.of.get(keyOf(row, nth)) ?? 0;
  }
  private every(row: number): number[] {
    return Array.from({ length: this.list!.rows[row]!.count }, (_, k) => k);
  }
  /** 지금 보는 가구에 든 그 줄의 부품들. 원판에 앉혔으면 원판의 차례 */
  private scope(row: number): number[] {
    const { unit } = this;
    const at = this.seats();
    const l = unit === null ? this.every(row) : this.every(row).filter((k) => (this.furn.owner(row, k)?.no ?? 0) === unit);
    return at ? l.sort((a, b) => (at.get(keyOf(row, a)) ?? Infinity) - (at.get(keyOf(row, b)) ?? Infinity) || a - b) : l;
  }
  private boards_: { of: ReturnType<NestView['boardsOf']>; at: Map<string, number> } | null = null;
  private boards(): ReturnType<NestView['boardsOf']> {
    const of = this.nest.boardsOf();
    if (!of) this.boards_ = null;
    else if (this.boards_?.of?.sign !== of.sign) this.boards_ = { of, at: new Map(of.sheets.flatMap((s, k) => s.pieces.map((p) => [keyOf(p.row, p.nth), k] as const))) };
    else this.boards_ = { ...this.boards_, of, at: new Map(of.sheets.flatMap((s, k) => s.pieces.map((p) => [keyOf(p.row, p.nth), k] as const))) };
    return of;
  }
  /** 부품마다 몇째 원판인가 */
  private seats(): Map<string, number> | null {
    return this.boards_?.at ?? null;
  }
  private left(of: Iterable<readonly [number, number]>): Left['n'] {
    return leftOf(this.load().marks.of, of, this.works);
  }
  private *all(rows: Iterable<number> = this.list!.rows.keys()): Generator<readonly [number, number]> {
    for (const row of rows) for (const k of this.scope(row)) yield [row, k];
  }
  /** 온 모형의 남은 수(보는 가구와 상관없이) */
  total(): Left['n'] {
    const { rows } = this.list!;
    return this.left(rows.flatMap((_, row) => this.every(row).map((k) => [row, k] as const)));
  }

  // ───────────────────────── 표시하기 ─────────────────────────

  /** 표시를 고친다. 달라진 것이 없으면 아무 일도 하지 않는다 */
  private apply(said: Mixed, change: (of: Map<string, Mask>) => void, meta: Partial<Omit<KeptDone, 'list'>> = {}, rest?: Marks['rest']): void {
    const { done, marks, pieces } = this.load(true);
    const of = new Map(marks.of);
    change(of);
    const before = new Map<string, Mask>();
    for (const key of new Set([...of.keys(), ...marks.of.keys()])) if ((of.get(key) ?? 0) !== (marks.of.get(key) ?? 0)) before.set(key, marks.of.get(key) ?? 0);
    const { list: _, ...was } = done;
    void _;
    if (!before.size && !rest && !Object.keys(meta).length) return;
    this.steps = [...this.steps.slice(1 - UNDO), { said, before, rest: marks.rest, meta: was }];
    this.write({ ...was, ...meta }, { of, rest: rest ?? marks.rest }, pieces);
    this.said = said;
    this.redraw();
  }
  private write(meta: Omit<KeptDone, 'list'>, marks: Marks, pieces: Pieces): void {
    const list = writeMarks(marks, pieces);
    this.furn.tick({ ...meta, list, ...(list.length ? {} : { plan: undefined }) });
    this.state = null;
    if (this.only) this.host.refresh();
  }
  private undo(): void {
    const step = this.steps.pop();
    if (!step) return;
    const { marks, pieces } = this.load(true);
    const of = new Map(marks.of);
    for (const [key, mask] of step.before) {
      if (mask) of.set(key, mask);
      else of.delete(key);
    }
    this.write(step.meta, { of, rest: step.rest }, pieces);
    this.said = joinMixed([['되돌렸습니다'], step.said]);
    this.redraw();
  }
  /** 부품 하나하나에 표시하거나 푼다 */
  private put(l: readonly (readonly [row: number, nth: number])[], on: boolean, stage = this.stage, plan?: string): void {
    const rows = new Map<number, number>();
    for (const [row] of l) rows.set(row, (rows.get(row) ?? 0) + 1);
    const { rows: list } = this.list!;
    const [only] = rows.size === 1 ? [...rows.keys()] : [];
    const what: Mixed = only !== undefined ? [`${noOf(list, only)}번 ${fmtCount(l.length)}개`] : [`부품 ${fmtCount(l.length)}개`];
    this.apply(joinMixed([what, [on ? NAMES[stage] : OFF[stage]]]), (of) => {
      for (const [row, nth] of l) {
        const key = keyOf(row, nth);
        const m = of.get(key) ?? 0;
        of.set(key, on ? (did(m, stage) ? m : marked(m, stage)) : cleared(m, stage));
      }
    }, plan ? { plan } : {});
  }
  private step(row: number, by: 1 | -1, stage = this.stage): void {
    const nth = nextOf(this.load(true).marks.of, row, this.scope(row), stage, by);
    if (nth >= 0) this.put([[row, nth]], by > 0, stage);
  }

  // ───────────────────────── 3D ─────────────────────────

  /** 표시한 부품을 숨긴다(3D에는 남은 것만) */
  cover(hidden: Map<number, IndexRange[]>): void {
    if (!this.only || !this.list) return;
    const { of } = this.load().marks;
    for (const { row, nth, from, lines } of this.furn.aparts) {
      if (row < 0 || !did(of.get(keyOf(row, nth)) ?? 0, this.stage)) continue;
      const add = (item: number, l: readonly IndexRange[]): void => {
        hidden.set(item, normalizeRanges([...(hidden.get(item) ?? []), ...l]));
      };
      for (const { item, tris } of from) add(item, runsOf(tris));
      for (const { item, ranges } of lines ?? []) add(item, ranges);
    }
  }
  /** 3D에 남은 것만 보이는 중인가 */
  get hiding(): boolean {
    return this.only;
  }
  private setOnly(on: boolean): void {
    this.only = on;
    this.host.refresh();
    this.redraw();
  }
  private toStage(row: number): void {
    // 남은 것만 보는 중에 다 한 부품을 찾았으면 숨긴 채로는 자리를 볼 수 없다
    if (this.only && this.every(row).every((k) => did(this.mask(row, k), this.stage))) this.setOnly(false);
    this.shut();
    this.showFloat();
    this.host.reveal();
    this.host.light(row);
    this.float?.querySelector<HTMLElement>('.shop-return')?.focus({ preventScroll: true });
  }
  private showFloat(): void {
    const stage = this.host.stage();
    if (!stage || this.float) return;
    const back = this.button('shop-return', '작업장 화면으로', () => void this.open());
    const only = this.button('shop-only', '남은 것만 보기', () => this.setOnly(!this.only), this.only);
    const off = this.button('shop-off', '닫기', () => {
      this.hideFloat();
      void this.sleep();
      stage.querySelector<HTMLElement>('canvas')?.focus({ preventScroll: true });
    });
    this.float = h('div', { class: 'shop-float', role: 'group', 'aria-label': '작업장' }, back, only, off);
    stage.append(this.float);
  }
  private hideFloat(): void {
    this.float?.remove();
    this.float = null;
  }

  // ───────────────────────── 화면이 꺼지지 않게 ─────────────────────────

  private readonly seen = (): void => {
    if (document.visibilityState === 'visible') void this.stayAwake();
  };
  private async stayAwake(): Promise<void> {
    const api = (navigator as { wakeLock?: { request(kind: 'screen'): Promise<{ release(): Promise<void> }> } }).wakeLock;
    let lock: { release(): Promise<void> } | null = null;
    try {
      lock = (await api?.request('screen')) ?? null;
    } catch {
      // 배터리가 모자라거나 정책으로 막혔다: 안 된다고 말한다
    }
    if (!this.box && !this.float) return void lock?.release().catch(() => {});
    this.lock = lock;
    this.awake = lock ? 'on' : 'off';
    this.tellAwake();
  }
  private async sleep(): Promise<void> {
    document.removeEventListener('visibilitychange', this.seen);
    const { lock } = this;
    [this.lock, this.awake] = [null, ''];
    await lock?.release().catch(() => {});
  }
  private tellAwake(): void {
    const el = this.box?.querySelector('.shop-awake');
    const text = this.awake === 'on' ? '이 화면을 보는 동안에는 화면이 꺼지지 않습니다.' : this.awake === 'off' ? '이 브라우저에서는 화면이 꺼지지 않게 할 수 없습니다. 기기의 설정에서 화면이 꺼지는 시간을 늘리세요.' : '';
    if (el && el.textContent !== text) el.textContent = text;
  }

  // ───────────────────────── 상자 ─────────────────────────

  async open(): Promise<void> {
    if (this.box || !this.list) return;
    if (!(await this.furn.ready()) || !this.list || this.box) return;
    this.hideFloat();
    this.load(true);
    const opener = document.activeElement as HTMLElement | null;
    const box = h('div', { class: 'shop', role: 'dialog', 'aria-modal': 'true', 'aria-labelledby': 'shop-title' });
    const back = [...document.body.children].filter((el) => !el.hasAttribute('inert'));
    for (const el of back) el.setAttribute('inert', '');
    this.box = box;
    box.append(this.side(), h('div', { class: 'shop-body', role: 'group', 'aria-label': '표시할 것', tabindex: '-1' }));
    document.body.append(box);
    const unwatch = closeWatch(() => this.dismiss());
    this.close_ = () => {
      this.box = this.close_ = null;
      unwatch();
      this.host.modal(null);
      box.remove();
      for (const el of back) el.removeAttribute('inert');
      if (opener?.isConnected) opener.focus({ preventScroll: true });
    };
    const esc = (): void => (this.card >= 0 ? this.leaveCard() : this.dismiss());
    // 앱의 바로 가기 키가 뒤의 3D 보기에 가지 않게(app.ts onKey)
    this.host.modal(esc);
    box.addEventListener('keydown', (e) => {
      if (e.key !== 'Escape') return;
      e.preventDefault();
      e.stopPropagation();
      esc();
    });
    this.redraw();
    box.querySelector<HTMLElement>('.shop-close')!.focus({ preventScroll: true });
    if (!this.lock) {
      document.addEventListener('visibilitychange', this.seen);
      void this.stayAwake();
    }
    this.tellAwake();
    // 앞에서 앉힌 적이 있으면 같은 값으로 다시 앉힌다
    if (!this.boards() && this.load().done.plan) await this.seatAll();
  }
  /** 상자만 떼어 낸다 */
  private shut(): void {
    this.close_?.();
  }
  /** 사람이 닫았다 */
  private dismiss(): void {
    this.shut();
    void this.sleep();
    this.host.show();
    // 3D에서 돌아왔으면 연 단추가 없다: 탭의 단추로, 패널을 닫았으면 3D 보기로
    if (document.activeElement && document.activeElement !== document.body) return;
    const go = this.body?.querySelector<HTMLElement>('.shop-go');
    const to = go?.getClientRects().length ? go : this.host.stage()?.querySelector<HTMLElement>('canvas');
    to?.focus({ preventScroll: true });
    if (to === go) to?.scrollIntoView?.({ block: 'nearest' });
  }
  /** 다른 문서를 열거나 목록을 닫았다 */
  private leave(): void {
    this.shut();
    this.hideFloat();
    void this.sleep();
    this.only = false;
  }
  /** 다시 찾거나 목록을 닫기 전에: 3D에서 숨긴 것을 되돌린다 */
  end(): void {
    const { only } = this;
    this.leave();
    if (only) this.host.refresh();
  }

  private button(cls: string, label: string, run: () => void, on?: boolean, more: Record<string, string | number | boolean | undefined> = {}): HTMLButtonElement {
    const b = h('button', { class: `shop-btn ${cls}`, 'data-shop': more['data-shop'] ?? cls, ...(on === undefined ? {} : { 'aria-pressed': String(on) }), ...more }, label);
    b.addEventListener('click', run);
    return b;
  }
  private side(): HTMLElement {
    const find = h('form', { class: 'shop-find', novalidate: true });
    const input = h('input', { type: 'text', inputmode: 'numeric', class: 'shop-input', id: 'shop-no', autocomplete: 'off', enterkeyhint: 'search', maxlength: 7 });
    input.value = this.typed;
    const error = h('p', { class: 'nest-error', id: 'shop-error', role: 'alert', hidden: true }, '「부품」 목록에 없는 번호입니다.');
    input.addEventListener('input', () => {
      this.typed = input.value;
      error.hidden = true;
      ['aria-invalid', 'aria-describedby'].forEach((x) => input.removeAttribute(x));
    });
    find.addEventListener('submit', (e) => {
      e.preventDefault();
      // 이름표에는 「12 (3/4)」처럼 몇째도 적혀 있다: 앞의 수만 본다
      const no = Number(/^\D*(\d+)/.exec(input.value.normalize('NFKC'))?.[1] ?? NaN);
      const row = this.list!.rows.findIndex((_, i) => noOf(this.list!.rows, i) === no);
      if (row >= 0) return this.openCard(row);
      error.hidden = false;
      input.setAttribute('aria-invalid', 'true');
      input.setAttribute('aria-describedby', error.id);
      input.focus({ preventScroll: true });
      input.select();
    });
    find.append(h('label', { class: 'shop-label', for: 'shop-no' }, '이름표의 번호'), input, h('button', { class: 'shop-btn', type: 'submit' }, '찾기'));
    return h(
      'div',
      { class: 'shop-side' },
      h('div', { class: 'shop-top' }, h('h2', { id: 'shop-title' }, '작업장'), this.button('shop-undo', '되돌리기', () => this.undo()), this.button('shop-close', '닫기', () => this.dismiss())),
      h('div', { class: 'shop-stages', role: 'group', 'aria-label': '표시할 단계' }),
      h('div', { class: 'shop-tabs', role: 'group', 'aria-label': '보는 방법' }),
      find,
      error,
      h('p', { class: 'shop-said', role: 'status', ...SKIP }),
      h('p', { class: 'hint shop-awake' }),
    );
  }

  /** 상자와 떠 있는 단추를 다시 그린다. 초점은 같은 칸에 */
  private redraw(): void {
    const only = this.float?.querySelector('.shop-only');
    only?.setAttribute('aria-pressed', String(this.only));
    const { box } = this;
    if (!box || !this.list) return;
    const had = box.contains(document.activeElement) ? (document.activeElement as HTMLElement).dataset.shop : undefined;
    this.boards();
    const $ = (q: string): HTMLElement => box.querySelector<HTMLElement>(q)!;
    const n = this.total();
    $('.shop-stages').replaceChildren(...STAGES.map((s) => {
      const b = this.button('shop-stage', '', () => {
        this.stage = s;
        if (this.only) this.host.refresh();
        this.redraw();
      }, this.stage === s, { 'data-shop': `stage-${s}` });
      b.replaceChildren(h('b', {}, NAMES[s]), h('small', {}, !n[s - 1]![1] ? '없음' : n[s - 1]![0] ? `${fmtCount(n[s - 1]![0])}개 남음` : '완료'));
      return b;
    }));
    $('.shop-tabs').replaceChildren(...TABS.map(([tab, label]) => this.button('shop-tab', label, () => {
      [this.tab, this.card, this.shown] = [tab, -1, LINES];
      if (tab !== 'part') this.unit = null;
      this.redraw();
      $('.shop-body').scrollTop = 0;
    }, this.card < 0 && this.tab === tab, { 'data-shop': tab })));
    const undo = $('.shop-undo') as HTMLButtonElement;
    undo.disabled = !this.steps.length;
    const said = mixText(this.said);
    if ($('.shop-said').textContent !== said) $('.shop-said').textContent = said;
    const body = $('.shop-body');
    body.replaceChildren(...this.lostNotice(), ...(this.card >= 0 ? this.cardOf(this.card) : this.tab === 'sheet' ? this.sheets() : this.tab === 'part' ? this.parts() : this.units()));
    if (had === undefined || (document.activeElement && document.activeElement !== document.body && box.contains(document.activeElement))) return;
    // 칸이 없어졌으면(남은 것만 보는 중에 다 했거나 되돌릴 것이 없다) 표시할 것의 자리로
    const to = [...box.querySelectorAll<HTMLElement>('[data-shop]')].find((x) => x.dataset.shop === had && !(x as HTMLButtonElement).disabled);
    (to ?? body).focus({ preventScroll: true });
  }

  /** 단계의 남은 수: 「자를 것 3개 남음 · 모두 12개」 */
  private leftText([left, all]: readonly [number, number], stage = this.stage): Mixed {
    return !all ? [NONE[stage]] : joinMixed([[left ? TODO[stage](left) : OVER[stage]], [`모두 ${fmtCount(all)}개`]]);
  }
  private size(row: number): Mixed {
    const { per, name: unit } = plainUnit(this.d.units);
    const digits = Math.ceil(Math.log10(per));
    const cut = this.edges.cut(row);
    const r = this.list!.rows[row]!;
    // 자를 때 보는 크기: 테이프의 두께를 넣었으면 재단 크기
    const sawn = cut && !('why' in cut) && this.stage === 1 ? cut : null;
    const fine = (mm: number): string => fmtNum(mm / per, (sawn ? 2 : 1) + digits);
    return [sawn ? `재단 ${[...sawn.size, r.size[2]].map(fine).join(' × ')} ${unit}` : `${r.size.map(fine).join(' × ')} ${unit}`];
  }
  private title(row: number): Mixed {
    return names(this.list!.rows[row]!);
  }

  /** 앞 판에서 표시했지만 푼 것 */
  private lostList(): HTMLElement[] {
    const { lost = [] } = this.load().done;
    const { per, name: unit } = plainUnit(this.d.units);
    const n = (mm: number): string => fmtNum(mm / per, 1 + Math.ceil(Math.log10(per)));
    return (Object.keys(LOST) as LostMark['why'][]).flatMap((why) => {
      const l = lost.filter((x) => x.why === why);
      if (!l.length) return [];
      return [
        h('p', { class: 'hint' }, LOST[why]),
        h('ul', { class: 'nest-left', ...SKIP }, ...l.map((x) => h('li', {}, ...mixNodes(joinMixed([[`${x.no}번`], ...(x.size.length ? [[`${x.size.map(n).join(' × ')} ${unit}`]] : []), ...STAGES.flatMap((s) => (x.n[s - 1] ? [[SUMS[s](x.n[s - 1]!)]] : []))]))))),
      ];
    });
  }
  private sawLost(): void {
    this.apply(['표시를 푼 부품을 확인함'], () => {}, { seen: true });
  }
  private lostNotice(): HTMLElement[] {
    const { done } = this.load();
    if (!done.lost?.length || done.seen) return [];
    return [h('div', { class: 'shop-lost', role: 'group', 'aria-label': '파일이 달라져 표시를 푼 부품' }, h('h3', {}, '파일이 달라져 표시를 푼 부품'), hint('그대로인 부품의 표시는 이어졌습니다. 이미 자른 판이 남아 있으면 새 부품의 재료로 쓸 수 있습니다.'), ...this.lostList(), this.button('shop-seen', '확인했습니다', () => this.sawLost()))];
  }

  // ── 원판 ──

  private async seatAll(): Promise<void> {
    if (this.busy) return;
    this.busy = true;
    this.redraw();
    const ok = await this.nest.begin();
    this.busy = false;
    if (!this.box) return;
    this.sheet = 0;
    if (!ok) this.said = ['원판에 앉히지 못했습니다. 「원판에 앉히기」의 칸을 확인하세요.'];
    this.redraw();
  }
  private sheets(): HTMLElement[] {
    const boards = this.boards();
    if (!boards) {
      if (this.busy) return [h('p', { class: 'shop-note', role: 'status' }, '원판에 앉히는 중…')];
      const rows = this.list!.rows.some((r) => !r.bar);
      return [
        h('p', { class: 'shop-note' }, rows ? '아직 원판에 앉히지 않았습니다. 앉히면 원판마다 남은 부품이 보입니다.' : '원판에서 자르는 판 부품이 없습니다.'),
        ...(rows ? [h('div', { class: 'shop-acts' }, this.button('shop-seat', '원판에 앉히기', () => void this.seatAll()), this.button('shop-tonest', '원판의 크기 고치기', () => { this.dismiss(); this.host.toNest(); }))] : []),
      ];
    }
    const { sheets, sign } = boards;
    if (!sheets.length) return [h('p', { class: 'shop-note' }, '원판에 앉힌 부품이 없습니다.')];
    this.sheet = Math.min(this.sheet, sheets.length - 1);
    const lefts = sheets.map((s) => this.left(s.pieces.map((p) => [p.row, p.nth] as const))[this.stage - 1]!);
    const go = (k: number): void => {
      this.sheet = k;
      this.redraw();
      this.box!.querySelector('.shop-body')!.scrollTop = 0;
    };
    const s = sheets[this.sheet]!;
    const now = lefts[this.sheet]!;
    const { plan } = this.load().done;
    const seated = new Set(sheets.flatMap((x) => x.pieces.map((p) => keyOf(p.row, p.nth))));
    const out = this.list!.rows.reduce((n, _, row) => n + this.every(row).filter((k) => !seated.has(keyOf(row, k))).length, 0);
    const chips = h('div', { class: 'shop-chips', role: 'group', 'aria-label': '원판 고르기' }, ...sheets.map((x, k) => {
      const [left, all] = lefts[k]!;
      const b = this.button('shop-chip', '', () => go(k), k === this.sheet, { 'data-shop': `sheet-${k}`, 'aria-label': mixText(joinMixed([[x.name], this.leftText(lefts[k]!)])) });
      b.setAttribute('data-i18n-keep', 'aria-label');
      b.append(h('b', {}, String(k + 1)), h('small', { 'aria-hidden': 'true' }, !all ? '–' : left ? fmtCount(left) : '✓'));
      return b;
    }));
    const pieces = s.pieces.filter((p) => this.stage !== 2 || this.works(p.row)).map((p) => [p.row, p.nth] as const);
    return [
      chips,
      ...(plan && plan !== sign ? [h('p', { class: 'shop-warn', role: 'note' }, '표시할 때 본 배치와 지금 배치가 다릅니다. 이미 자른 부품이 다른 원판에 나올 수 있으니, 자르기 전에 원판과 견주세요.')] : []),
      h('div', { class: 'shop-head' }, h('h3', SKIP, ...mixNodes(joinMixed([[s.name], s.what]))), h('p', SKIP, ...mixNodes(this.leftText(now)))),
      this.sheetPic(s, sign),
      h('div', { class: 'shop-acts' },
        this.button('shop-prev', '앞 장', () => go(this.sheet - 1), undefined, { disabled: this.sheet === 0 }),
        this.button('shop-next', '다음 장', () => go(this.sheet + 1), undefined, { disabled: this.sheet === sheets.length - 1 }),
        this.button('shop-zoom', '두 배로 보기', () => { this.zoom = !this.zoom; this.redraw(); }, this.zoom),
        ...(pieces.length ? [now[0] ? this.button('shop-all', ALL[this.stage], () => this.put(pieces.filter(([row, k]) => !did(this.mask(row, k), this.stage)), true, this.stage, sign)) : this.button('shop-none', '이 장의 표시 풀기', () => this.put(pieces, false), undefined, { 'data-shop': 'shop-all' })] : []),
      ),
      h('ul', { class: 'shop-pieces' }, ...s.pieces.map((p, k) => h('li', {}, this.piece(p, k, sign)))),
      hint('배치도의 부품이나 그 밑의 칸을 누르면 표시하고, 다시 누르면 풉니다. 빗금 친 부품이 표시한 것입니다.'),
      ...(out ? [hint(`원판에 없는 부품 ${fmtCount(out)}개는 「부품」에서 표시하세요. 각재이거나, 앉히지 못했거나, 앉힐 것으로 고르지 않은 부품입니다.`)] : []),
    ];
  }
  private sheetPic(s: ShopSheet, sign: string): HTMLElement {
    const [length, width] = s.size;
    const pic = h('div', { class: `shop-sheet nest-sheets${this.zoom ? ' shop-big' : ''}`, 'aria-hidden': 'true', html: s.svg() });
    const svg = pic.querySelector('svg')!;
    const done = s.pieces.filter((p) => did(this.mask(p.row, p.nth), this.stage));
    const path = document.createElementNS('http://www.w3.org/2000/svg', 'path');
    path.setAttribute('class', 'shop-done');
    path.setAttribute('d', hatched(done.map((p) => [p.x, p.y, p.dx, p.dy] as const), width, Math.max(length, width) / 40));
    svg.querySelector('.nest-part')!.after(path);
    // 배치도를 누르면 그 부품. 작은 부품은 아래의 칸으로
    svg.addEventListener('click', (e) => {
      const r = svg.getBoundingClientRect();
      const by = Math.min(r.width / length, r.height / width);
      if (!by) return;
      const [x, y] = [(e.clientX - r.left - (r.width - length * by) / 2) / by, width - (e.clientY - r.top - (r.height - width * by) / 2) / by];
      const p = s.pieces.find((q) => x >= q.x && x <= q.x + q.dx && y >= q.y && y <= q.y + q.dy);
      if (p) this.toggle(p.row, p.nth, sign);
    });
    return pic;
  }
  private toggle(row: number, nth: number, plan?: string): void {
    if (this.stage === 2 && !this.works(row)) {
      this.said = joinMixed([[`${noOf(this.list!.rows, row)}번`], ['가공할 것 없음']]);
      return this.redraw();
    }
    const on = !did(this.load(true).marks.of.get(keyOf(row, nth)) ?? 0, this.stage);
    this.put([[row, nth]], on, this.stage, on ? plan : undefined);
  }
  private piece({ row, nth }: ShopSheet['pieces'][number], k: number, sign: string): HTMLElement {
    const on = did(this.mask(row, nth), this.stage);
    const none = this.stage === 2 && !this.works(row);
    const b = this.button('shop-piece', '', () => this.toggle(row, nth, sign), on, { 'data-shop': `piece-${k}`, disabled: none });
    const u = this.furn.owner(row, nth);
    b.append(
      h('b', {}, String(noOf(this.list!.rows, row))),
      h(
        'span',
        {},
        h('span', SKIP, ...mixNodes(joinMixed([this.title(row), ...(u ? [[F(unitNo(u))]] : []), this.size(row)]))),
        h('small', {}, ...(none ? ['가공할 것 없음'] : on ? ['✓ ', NAMES[this.stage]] : ['아직'])),
      ),
    );
    return b;
  }

  // ── 부품 ──

  private parts(): HTMLElement[] {
    const { rows } = this.list!;
    const u = this.unit === null ? null : (this.furn.units.find((x) => x.no === this.unit) ?? null);
    const has = [...rows.keys()].map((row) => ({ row, own: this.scope(row) })).filter((x) => x.own.length);
    const lines = has.map(({ row, own }) => {
      const none = this.stage === 2 && !this.works(row);
      const n = own.filter((k) => did(this.mask(row, k), this.stage)).length;
      return { row, all: own.length, n, none };
    });
    const list = this.todo ? lines.filter((x) => !x.none && x.n < x.all) : lines;
    const ul = h('ul', { class: 'shop-rows' });
    const add = (k: number): HTMLElement => {
      const { row, all, n, none } = list[k]!;
      const no = noOf(rows, row);
      const open = this.button('shop-open', '', () => this.openCard(row), undefined, { 'data-shop': `row-${row}` });
      open.append(h('b', {}, String(no)), h('span', SKIP, ...mixNodes(joinMixed([this.title(row), this.size(row)]))));
      ul.append(h('li', { class: `shop-row${n === all ? ' shop-full' : ''}` }, open, ...this.stepper(row, n, all, none)));
      return open;
    };
    const to = Math.min(this.shown, list.length);
    for (let k = 0; k < to; k++) add(k);
    const more = moreBtn(list.length, to, LINES, (from, end) => {
      this.shown = end;
      const first = add(from);
      for (let k = from + 1; k < end; k++) add(k);
      return first;
    });
    const left = this.left(this.all())[this.stage - 1]!;
    return [
      h('div', { class: 'shop-head' }, h('h3', SKIP, ...mixNodes(this.unit === null ? ['모든 부품'] : this.unitName(u))), h('p', SKIP, ...mixNodes(this.leftText(left)))),
      h('div', { class: 'shop-acts' },
        this.button('shop-todo', '남은 것만', () => { [this.todo, this.shown] = [!this.todo, LINES]; this.redraw(); }, this.todo),
        ...(this.unit === null ? [] : [this.button('shop-every', '모든 부품으로', () => { [this.unit, this.shown] = [null, LINES]; this.redraw(); })]),
      ),
      ...(list.length ? [ul] : [h('p', { class: 'shop-note' }, this.todo ? '남은 것이 없습니다.' : '부품이 없습니다.')]),
      ...(more ? [more] : []),
      hint('같은 번호의 부품은 서로 바꿔도 같습니다. 줄을 누르면 가공 도면과 3D 자리를 봅니다.'),
    ];
  }
  /** 「3 / 10」과 하나씩 풀고 표시하는 단추 */
  private stepper(row: number, n: number, all: number, none: boolean, stage = this.stage): HTMLElement[] {
    const no = noOf(this.list!.rows, row);
    if (none) return [h('small', { class: 'shop-n' }, '가공할 것 없음')];
    const say = (b: HTMLElement, what: string): HTMLElement => (b.setAttribute('aria-label', mixText(joinMixed([[what], [NAMES[stage]]]))), b.setAttribute('data-i18n-keep', 'aria-label'), b);
    return [
      h('span', { class: 'shop-n', ...SKIP }, `${fmtCount(n)} / ${fmtCount(all)}`),
      say(this.button('shop-less', '−', () => this.step(row, -1, stage), undefined, { 'data-shop': `less-${row}-${stage}`, disabled: n === 0 }), `${no}번 하나 풀기`),
      say(this.button('shop-plus', '+', () => this.step(row, 1, stage), undefined, { 'data-shop': `plus-${row}-${stage}`, disabled: n === all }), `${no}번 하나 표시`),
    ];
  }

  // ── 가구 ──

  private unitName(u: Unit | null): Mixed {
    return u ? kindName([u]) : ['어느 가구에도 들지 않음'];
  }
  private units(): HTMLElement[] {
    const { units, rest } = this.furn;
    if (!units.length) return [h('p', { class: 'shop-note' }, '가구를 나누지 않은 모형입니다. 「판 부품」 탭의 「가구 나누기」에서 나누면 가구마다 남은 수가 보입니다.')];
    const own = new Map<number, (readonly [number, number])[]>();
    this.list!.rows.forEach((_, row) => this.every(row).forEach((k) => {
      const no = this.furn.owner(row, k)?.no ?? 0;
      const l = own.get(no);
      if (l) l.push([row, k]);
      else own.set(no, [[row, k]]);
    }));
    return [
      h('ul', { class: 'shop-units' }, ...[...units, ...(rest.length ? [null] : [])].map((u) => {
        const no = u?.no ?? 0;
        const n = this.left(own.get(no) ?? []);
        const b = this.button('shop-unit', '', () => {
          [this.unit, this.tab, this.shown] = [no, 'part', LINES];
          this.redraw();
          this.box!.querySelector('.shop-body')!.scrollTop = 0;
        }, undefined, { 'data-shop': `unit-${no}` });
        b.append(h('b', SKIP, ...mixNodes(this.unitName(u))), ...STAGES.map((s) => h('span', { class: s === this.stage ? 'shop-now' : '', ...SKIP }, ...mixNodes(!n[s - 1]![1] ? [NONE[s]] : n[s - 1]![0] ? [TODO[s](n[s - 1]![0])] : [OVER[s]]))));
        return h('li', {}, b);
      })),
      hint('가구를 누르면 그 가구에 드는 부품만 보고 표시합니다.'),
    ];
  }

  // ── 부품 하나 ──

  private openCard(row: number): void {
    if (this.card < 0) this.back = this.tab;
    this.card = row;
    this.redraw();
    const body = this.box!.querySelector<HTMLElement>('.shop-body')!;
    body.scrollTop = 0;
    body.querySelector<HTMLElement>('.shop-list')!.focus({ preventScroll: true });
  }
  private leaveCard(): void {
    const { card } = this;
    [this.card, this.tab] = [-1, this.back];
    this.redraw();
    const at = this.box!.querySelector<HTMLElement>(`[data-shop="row-${card}"]`) ?? this.box!.querySelector<HTMLElement>('.shop-input')!;
    at.focus({ preventScroll: true });
    at.scrollIntoView?.({ block: 'nearest' });
  }
  private cardOf(row: number): HTMLElement[] {
    const r = this.list!.rows[row]!;
    const own = this.every(row);
    const boards = this.boards();
    const tally = <K,>(l: readonly K[]): [K, number][] => [...l.reduce((m, k) => m.set(k, (m.get(k) ?? 0) + 1), new Map<K, number>())];
    const inUnits = this.furn.units.length ? tally(own.map((k) => this.furn.owner(row, k))).sort((a, b) => (a[0]?.no ?? Infinity) - (b[0]?.no ?? Infinity)) : [];
    const at = this.seats();
    const inSheets = boards && !r.bar ? tally(own.flatMap((k) => at?.get(keyOf(row, k)) ?? [])).sort((a, b) => a[0] - b[0]) : [];
    const lines = (name: string, l: Mixed[]): HTMLElement[] => (l.length ? [h('p', { class: 'shop-where' }, h('b', {}, name), ' ', h('span', SKIP, ...mixNodes(joinMixed(l.map((m) => [F(mixText(m))]), ', '))))] : []);
    const room = ((this.box?.querySelector('.shop-body')?.clientWidth || 640) - 48) / (96 / 25.4);
    const page = this.draws.screen(row, this.stage === 1, [Math.min(190, Math.max(80, room)), 260]);
    return [
      h('div', { class: 'shop-acts' }, this.button('shop-list', '목록으로', () => this.leaveCard()), this.button('shop-3d', '3D에서 보기', () => this.toStage(row))),
      h('div', { class: 'shop-head' }, h('h3', SKIP, ...mixNodes(joinMixed([[`${noOf(this.list!.rows, row)}번`], this.title(row)]))), h('p', SKIP, ...mixNodes(this.size(row)))),
      h('ul', { class: 'shop-rows' }, ...STAGES.map((s) => {
        const none = s === 2 && !this.works(row);
        return h('li', { class: 'shop-row' }, h('b', { class: 'shop-name' }, NAMES[s]), ...this.stepper(row, own.filter((k) => did(this.mask(row, k), s)).length, own.length, none, s));
      })),
      ...lines('든 가구', inUnits.map(([u, n]) => [F(mixText(this.unitName(u))), ` × ${fmtCount(n)}`])),
      ...lines('놓인 원판', inSheets.map(([k, n]) => [F(mixText([boards!.sheets[k]!.name])), ` × ${fmtCount(n)}`])),
      h('div', { class: 'shop-draw print-draws', ...SKIP }, page),
    ];
  }

  // ───────────────────────── 탭의 구역 ─────────────────────────

  private save(): void {
    const text = this.furn.workText();
    if (!text) return;
    const name = nameOf(this.d.name, '-work.json');
    downloadBlob(new Blob([text], { type: 'application/json' }), name);
    this.note = [F(name)];
    this.host.show();
  }
  private async read(file: File): Promise<void> {
    const { list } = this;
    let got: Awaited<ReturnType<FurnView['takeWork']>> = 'bad';
    try {
      got = await this.furn.takeWork(await file.text());
    } catch (e) {
      console.error(e);
    }
    // 통째로 받아들이면 목록에 새 번호를 주느라 다시 준다
    if (!this.list || (this.list !== list && typeof got === 'string')) return;
    this.state = null;
    if (typeof got === 'string') this.note = [got === 'new' ? '이 앱의 새 판에서 저장한 파일입니다. 앱을 새로 고친 뒤 다시 여세요.' : got === 'none' ? '이 모형의 부품과 맞는 표시가 없습니다. 같은 설계의 파일에서 저장한 것인지 보세요.' : '작업장의 표시를 저장한 파일이 아닙니다.'];
    else {
      this.steps = [];
      this.note = joinMixed([[`표시 ${fmtCount(got.read)}개를 읽었습니다.`], ...(got.whole ? [['부품 번호와 가구 번호도 그 기기의 것을 씁니다.']] : [['이 기기의 표시에 더했습니다. 둘이 다르면 더 나아간 쪽입니다.']]), ...(got.other ? [['두 기기의 부품 번호가 다릅니다. 이름표와 번호가 맞는지 확인하세요.']] : [])], ' ');
    }
    if (this.only) this.host.refresh();
    this.host.show();
  }
  /** 「판 부품」 탭의 구역 */
  render(host: HTMLElement): void {
    if (!this.list) return;
    const { done, marks } = this.load(true);
    const n = this.total();
    const btn = (cls: string, name: string, run: () => void, off = false): HTMLButtonElement => {
      const b = h('button', { class: `mini-btn ${cls}`, disabled: off }, name);
      b.addEventListener('click', run);
      return b;
    };
    const keep = (cls: string, run: () => void) => (): void => {
      run();
      this.host.show();
      (this.body?.querySelector<HTMLElement>(`.${cls}:not([disabled])`) ?? this.body?.querySelector<HTMLElement>('.shop-go'))?.focus({ preventScroll: true });
    };
    const only = h('input', { type: 'checkbox', class: 'shop-hide' });
    only.checked = this.only;
    only.addEventListener('change', () => this.setOnly(only.checked));
    const pick = h('select', { class: 'nest-input shop-by' }, ...STAGES.map((s) => h('option', { value: s }, NAMES[s])));
    pick.value = String(this.stage);
    pick.addEventListener('change', () => {
      this.stage = Number(pick.value) as Stage;
      if (this.only) this.host.refresh();
    });
    const load = btn('shop-load', '표시 읽기…', () => pickSkp(load, (f) => void this.read(f), '.json,application/json'));
    const any = done.list.length > 0;
    this.body = h(
      'div',
      { class: 'nest cmp-list' },
      hint('자르고 가공하고 조립한 부품을 큰 단추로 표시합니다. 휴대폰이나 태블릿을 작업대에 두고 쓰세요.'),
      h('ul', { class: 'nest-lots', ...SKIP }, ...STAGES.map((s) => h('li', {}, ...mixNodes(this.leftText(n[s - 1]!, s))))),
      ...(marks.rest.length ? [hint(`지금 목록에 없는 부품의 표시 ${fmtCount(marks.rest.length)}개는 그대로 두고 세지 않았습니다.`)] : []),
      h('div', { class: 'file-acts' }, btn('shop-go', '작업장 화면 열기', () => void this.open()), btn('shop-undo-tab', '되돌리기', keep('shop-undo-tab', () => this.undo()), !this.steps.length)),
      h('div', { class: 'shop-3d-line' }, h('label', { class: 'prow opt' }, only, h('span', { class: 'name' }, '3D에는 남은 것만 보이기')), h('label', { class: 'nest-field' }, h('span', {}, '3D에서 숨길 단계'), pick)),
      ...(done.lost?.length ? [h('details', { class: 'nest-turns shop-gone', open: !done.seen }, h('summary', {}, `파일이 달라져 표시를 푼 부품 ${fmtCount(done.lost.length)}종`), ...this.lostList(), ...(done.seen ? [] : [h('div', { class: 'file-acts' }, btn('shop-seen', '확인했습니다', keep('shop-seen', () => this.sawLost())))]))] : []),
      h('div', { class: 'file-acts' }, btn('shop-save', '표시를 파일로 저장', () => this.save(), !any), load, btn('shop-clear', '표시 모두 지우기', keep('shop-undo-tab', () => this.apply(['표시를 모두 지움'], (of) => of.clear(), { lost: undefined, seen: undefined, plan: undefined }, [])), !any && !done.lost?.length)),
      h('div', { class: 'shop-told', role: 'status', ...SKIP }, ...(this.note.length ? [h('p', { class: 'hint' }, ...mixNodes(this.note))] : [])),
      hint(this.furn.lost ? '이 브라우저에 기억하지 못했습니다. 이 파일을 열어 둔 동안만 남으니 「표시를 파일로 저장」으로 남기세요.' : '표시는 이 기기의 이 브라우저에 파일마다 기억합니다. 다른 기기에서 이어 하려면 파일로 저장해 옮기고, 그 기기에서 같은 모형을 연 뒤 읽으세요.'),
      hint('뒤의 단계를 표시한 부품은 앞의 단계도 한 것으로 봅니다. 구멍도 홈도 엣지도 없는 부품은 가공할 것에 세지 않습니다. 고친 파일을 열면 크기와 구멍이 그대로인 부품의 표시만 이어집니다.'),
    );
    host.append(groupSection('작업장', this.body));
  }
}
