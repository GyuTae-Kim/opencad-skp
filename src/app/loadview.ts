/**
 * 606차: 「포장과 출고」(누를 때 받는 조각) — 현장에 보낼 것을 묶음으로 나누고, 묶음 이름표와 출고 목록을 인쇄한다. 셈은 loads.ts, 모형에서 모으는 것은 loadworld.ts, 종이는 loadpaper.ts다.
 *
 * - 싸는 법과 한계, 따로 쌀 것은 사람이 고르고 이 파일의 것으로 기억한다. 재질의 밀도는 이 브라우저에 기억한다(loadstore.ts). 앱이 정한 한계나 밀도는 없다
 * - 이름표나 목록을 인쇄하거나 하나라도 실으면 지금의 묶음을 적어 둔다. 실은 묶음은 설계를 고쳐도 그대로이고, 이름표를 뽑은 뒤 달라진 묶음은 번호로 말한다
 * - 작업장 화면(shopview.ts)의 「묶음」이 같은 답을 쓴다: 실었다고 표시하면 여기와 출고 목록에도 나온다
 * - 일의 양: 처음에 부품에 든 삼각형의 수, 그 뒤로는 부품의 수
 */
import { pace } from './apartmesh';
import { safeStorage } from './backdrop';
import type { SkpDoc } from './doc';
import { h } from './dom';
import { printPages } from './exporter';
import { fileText as F, joinMixed, mix, type Mixed, nameText } from './filetext';
import { fmtCount, fmtNum } from './format';
import type { FurnView, Unit } from './furnview';
import type { GoodsView } from './goodsview';
import { mixNodes, mixText, uiText } from './i18n';
import { type LoadLine, loadLabels, loadPage } from './loadpaper';
import { freshRules, type How, HOWS, type Load, type LoadRec, type LoadRules, planLoads, recordOf, seatLoads, signOf, soloGood, soloPart, weighed, wholeUnit } from './loads';
import { editHeavy, loadHeavy } from './loadstore';
import { type Gathered, gatherLoads, type LoadKind, matMark, unitsOf, volumesOf } from './loadworld';
import { loadLabels as loadLabelPaper, readLabels } from './labelstore';
import { priceTyped, readPrice } from './money';
import { moreBtn } from './more';
import { nestLength } from './neststore';
import { kindName, unitNo } from './owners';
import { folder } from './packlay';
import { groupSection, hint } from './panel';
import { loadPaper } from './paperstore';
import { noOf, timesText } from './partno';
import { num } from './partscsv';
import { names } from './platetext';
import { MARGIN, PAPERS } from './printscale';
import type { PlateList, PlateLoop } from './protocol';
import { plainUnit, usesDecimalComma } from './units';

export interface LoadHost {
  goods(): Promise<GoodsView | null>;
  /** 묶음이 달라졌다(작업장 화면을 다시 그린다) */
  changed(): void;
}
const SKIP = { 'data-i18n-skip': '' };
const LINES = 60;
/** 파운드 하나의 kg, 세제곱피트 하나의 세제곱미터 */
const [LB, FT3] = [0.45359237, 0.3048 ** 3];
const SIDES: readonly ((unit: string) => string)[] = [(u) => `가장 긴 쪽(${u}까지)`, (u) => `둘째로 긴 쪽(${u}까지)`, (u) => `가장 짧은 쪽(${u}까지)`];
const WRONG = { kg: '무게는 0보다 큰 수로 넣으세요.', size: '크기는 0보다 큰 길이로 넣으세요.', heavy: '밀도는 0보다 큰 수로 넣으세요.' } as const;

export class LoadView {
  private list: PlateList | null = null;
  private shapes: readonly (readonly PlateLoop[])[] = [];
  private turn = 0;
  private opened = false;
  private failed = false;
  private job: Promise<boolean> | null = null;
  private world: Gathered | null = null;
  private kinds: LoadKind[] = [];
  private volumes: number[] | null = null;
  private readonly sizes = new Map<string, readonly number[]>();
  private rules_: LoadRules | null = null;
  private heavy: Map<string, string>;
  /** 저장하지 못했다 */
  private lost = false;
  private memo: { from: readonly unknown[]; loads: Load[] } | null = null;
  /** 읽지 못한 칸의 글과, 한 번에 보인 줄 */
  private readonly bad = new Map<string, { text: string; why: string }>();
  private readonly shown = { loads: LINES, solo: LINES, units: LINES };
  private readonly unfolded: { heavy?: boolean; units?: boolean; solo?: boolean } = {};
  private said: Mixed = [];
  /** 다시 그리는 자리와, 그 위에 늘 있는 합 · 싣지 않은 것 · 방금 한 일(달라진 글만 바꿔 화면 읽기가 읽는다) */
  private body: HTMLElement | null = null;
  private tops: { sum: HTMLElement; left: HTMLElement; said: HTMLElement } | null = null;

  constructor(
    private readonly host: LoadHost,
    private readonly d: SkpDoc,
    private readonly furn: FurnView,
  ) {
    this.heavy = loadHeavy(safeStorage());
  }

  set(list: PlateList | null, shapes: readonly (readonly PlateLoop[])[] = []): void {
    this.turn++;
    [this.list, this.shapes, this.world, this.job, this.volumes, this.rules_, this.memo, this.failed, this.said] = [list, shapes, null, null, null, null, null, false, []];
    this.sizes.clear();
    this.bad.clear();
  }
  /** 기억한 것을 되살렸거나 지웠다 */
  apply(): void {
    this.rules_ = null;
    this.bad.clear();
  }
  /** 가구를 나눈 것이나 앞, 철물에서 세는 것이 달라졌다 */
  regroup(): void {
    if (!this.list || (!this.world && !this.job)) return;
    this.turn++;
    [this.world, this.job, this.rules_] = [null, null, null];
    this.sizes.clear();
    if (this.opened) void this.run();
    else this.host.changed();
  }
  /** 작업장에서 표시했거나 되돌렸다 */
  marked(): void {
    this.said = [];
    this.draw();
  }
  open(): void {
    this.opened = true;
    void this.run();
  }
  close(): void {
    this.opened = false;
  }

  // ───────────────────────── 셈 ─────────────────────────

  private get comma(): boolean {
    return usesDecimalComma(document.documentElement.lang || 'ko');
  }
  private get inch(): boolean {
    return ['in', 'ft', 'yd'].includes(plainUnit(this.d.units).name);
  }
  /** 무게의 단위 하나의 kg */
  private get per(): number {
    return this.inch ? LB : 1;
  }
  private get mass(): string {
    return this.inch ? 'lb' : 'kg';
  }
  /** 밀도의 단위 하나의 kg/m³ */
  private get dense(): number {
    return this.inch ? LB / FT3 : 1;
  }
  /** 모아 두었다. broken: 모으지 못했다 */
  get known(): boolean {
    return !!this.world;
  }
  get broken(): boolean {
    return this.failed;
  }
  get rules(): LoadRules {
    // 앞 판의 것은 가구를 되살린 뒤에 적힌다: 모으기 전에 읽은 것을 붙들고 있으면 처음 값이 남는다
    const rules = this.rules_ ?? this.furn.kept?.load ?? freshRules();
    if (this.world) this.rules_ = rules;
    return rules;
  }
  private async run(): Promise<void> {
    this.draw();
    await this.ready();
    this.draw();
  }
  /** 모형에서 모은다. 그사이 목록이 바뀌었거나 모으지 못했으면 false */
  ready(): Promise<boolean> {
    return (this.job ??= this.gather());
  }
  private async gather(): Promise<boolean> {
    const { turn, furn, d } = this;
    const alive = (): boolean => turn === this.turn;
    try {
      const split = await furn.ready();
      if (!alive()) return false;
      if (!split) {
        this.failed = true;
        return false;
      }
      const goods = await this.host.goods();
      const counted = !!(await goods?.ready());
      const { list } = this;
      if (!alive() || !list) return false;
      this.kinds = counted ? goods!.loads() : [];
      this.volumes ??= volumesOf(d, list, this.shapes);
      const world = await pace(gatherLoads(d, furn, list, this.volumes, this.kinds, this.rules, this.heavy, this.per, this.sizes), alive);
      if (!world || !alive()) return false;
      this.world = world;
      this.host.changed();
      return true;
    } catch (e) {
      console.error(e);
      if (alive()) this.failed = true;
      return false;
    }
  }
  /** 지금의 묶음들(번호의 차례). 아직 모으지 않았으면 빈 목록 */
  get loads(): readonly Load[] {
    const { world, furn, list } = this;
    if (!world || !list) return [];
    const { rules } = this;
    const rec = furn.marked()?.load;
    const pieces = furn.pieces();
    const from = [world, JSON.stringify(rules), rec, pieces];
    if (!this.memo || this.memo.from.some((x, i) => x !== from[i])) {
      const steps = planLoads(world, rules, seatLoads(rec, pieces), !rec || rec.sign === signOf(rules));
      let r = steps.next();
      while (!r.done) r = steps.next();
      this.memo = { from, loads: r.value };
    }
    return this.memo.loads;
  }
  /** 이름표에 적는 「모두」: 실은 것 때문에 빈 번호가 있으면 가장 큰 번호 */
  get of(): number {
    return this.loads.reduce((n, x) => Math.max(n, x.no), 0);
  }
  /** 그 묶음을 실었거나 내렸다고 고친 기록 */
  toggled(no: number): LoadRec {
    return recordOf(this.loads.map((x): Load => { if (x.no !== no) return x; const { on, ...rest } = x; return on ? rest : { ...rest, on: true }; }), this.rules, this.furn.pieces());
  }
  /** 인쇄했다: 지금 묶음들을 적어 둔다. 이름표면 그 번호와 내용으로 붙인 것이다 */
  private record(labels: boolean): void {
    const loads = this.loads.map((x): Load => (labels ? { ...x, out: true } : x));
    this.furn.tick({ ...(this.furn.marked() ?? { list: [] }), load: recordOf(loads, this.rules, this.furn.pieces()) });
    this.host.changed();
  }

  // ───────────────────────── 글 ─────────────────────────

  private weight(kg: number): string {
    return `${fmtNum(weighed(kg, this.per), 1)} ${this.mass}`;
  }
  private size(mm: readonly number[] | null): string {
    const { per, name } = plainUnit(this.d.units);
    return mm ? `${mm.map((v) => fmtNum(v / per, Math.ceil(Math.log10(per)))).join(' × ')} ${name}` : '';
  }
  private unit(no: number): Unit | undefined {
    return this.furn.units.find((u) => u.no === no);
  }
  private kind(key: string): Mixed {
    return this.kinds.find((k) => k.key === key)?.name ?? ['지금은 세지 않는 철물'];
  }
  name(x: Load): Mixed {
    const [row] = x.parts.length ? x.parts[0]!.split(' ').map(Number) : [];
    const u = this.unit(x.unit);
    const home: Mixed = u ? kindName([u]) : x.unit === -2 ? ['지금은 없는 가구'] : x.unit < 0 ? ['여러 가구의 부품'] : this.furn.units.length ? ['어느 가구에도 들지 않음'] : ['모든 부품'];
    if (x.kind === 'goods') return ['철물 상자'];
    if (x.kind === 'solo') return joinMixed([row === undefined ? (x.goods[0] ? this.kind(x.goods[0][0]) : ['지금은 없는 부품']) : joinMixed([[`${noOf(this.list!.rows, row)}번`], names(this.list!.rows[row]!)]), ...(u ? [[F(unitNo(u))]] : [])]);
    return home;
  }
  /** 부품의 번호와 개수: 「1 × 2, 3」 */
  private nos(x: Load): string {
    const by = new Map<number, number>();
    for (const key of x.parts) { const no = noOf(this.list!.rows, Number(key.split(' ')[0])); by.set(no, (by.get(no) ?? 0) + 1); }
    return [...by].map((x) => timesText(...x)).join(', ');
  }
  private about(x: Load, full: boolean): Mixed {
    const n = x.goods.reduce((s, [, k]) => s + k, 0);
    const goods: Mixed[] = full && n ? x.goods.map(([key, k]) => [...this.kind(key), ` × ${fmtCount(k)}`]) : n ? [[`철물 ${fmtCount(n)}개`]] : [];
    const what: Mixed = x.kind === 'whole' ? ['조립한 채'] : x.kind === 'flat' ? ['부품으로'] : [];
    const parts: Mixed = x.parts.length ? (full ? mix`부품 ${fmtCount(x.parts.length)}개: ${F(this.nos(x))}` : [`부품 ${fmtCount(x.parts.length)}개`]) : [];
    return joinMixed([what, ...(x.kind === 'solo' ? [['따로']] : [parts, ...goods])].filter((m) => m.length) as Mixed[]);
  }
  /** 무게. 모르면 손으로 적을 자리 */
  weightOf(x: Load): Mixed {
    const some = x.goods.length > 0;
    return x.kg === null ? [F(`____ ${this.mass}`)] : some ? mix`${F(this.weight(x.kg))} + 철물` : [F(this.weight(x.kg))];
  }
  /** 묶음마다 말할 것 */
  notes(x: Load): Mixed[] {
    const { rules } = this;
    return [
      ...(x.over.kg ? [[`무게가 한계(${this.weight(rules.kg)})를 넘습니다.`]] : []),
      ...(x.over.size ? [['크기가 한계를 넘습니다.']] : []),
      ...(x.gone?.length ? [mix`실은 뒤 설계에서 달라졌거나 없어진 부품: ${F(x.gone.map((g) => timesText(...g)).join(', '))}`] : []),
      ...(x.hid?.length ? [[`숨겨서 지금 목록에 없는 부품 ${fmtCount(x.hid.length)}개`]] : []),
    ];
  }
  line(x: Load): LoadLine {
    return { no: x.no, name: this.name(x), about: this.about(x, true), few: joinMixed([this.about(x, false), ['출고 목록을 보세요']]), size: this.size(x.size), weight: this.weightOf(x), notes: this.notes(x), on: !!x.on };
  }
  /** 모두 몇 묶음, 무게, 부피. left: 싣지 않은 것만 */
  sum(l: readonly Load[]): Mixed {
    const known = l.filter((x) => x.kg !== null);
    const kg = known.reduce((n, x) => n + Math.round(10 * weighed(x.kg!, this.per)), 0) / 10;
    const room = l.reduce((n, x) => n + (x.size ? x.size[0]! * x.size[1]! * x.size[2]! : 0), 0) / 1e9;
    return joinMixed([[`모두 ${fmtCount(l.length)}묶음`], ...(known.length ? [known.length < l.length ? mix`무게를 아는 것만 ${F(`${fmtNum(kg, 1)} ${this.mass}`)}` : [F(`${fmtNum(kg, 1)} ${this.mass}`)]] : []), ...(room ? [[F(this.inch ? `${fmtNum(room / FT3, 1)} ft³` : `${fmtNum(room, 2)} m³`)]] : [])]);
  }
  /** 모자라거나 살펴야 할 것. paper: 출고 목록에는 줄마다 적은 것과 작업장의 일은 되풀이하지 않는다 */
  lacks(paper = false): Mixed[] {
    const { loads, world, rules } = this;
    const rec = this.furn.marked()?.load;
    const nos = (l: readonly Load[]): Mixed => [F(l.map((x) => x.no).join(', '))];
    const over = loads.filter((x) => x.over.kg || x.over.size);
    const blank = this.dense_().filter((x) => !x.value);
    const stale = rec?.loads.some((x) => x.out) ? loads.filter((x) => !x.out) : [];
    const gone = loads.filter((x) => x.gone?.length);
    const riding = new Set(loads.flatMap((x) => (x.kind === 'whole' ? [x.unit] : [])));
    const odd = [...(world?.odd ?? [])].reduce((n, [unit, k]) => n + (riding.has(unit) ? 0 : k), 0);
    const used = new Set(loads.map((x) => x.no));
    const gaps = Array.from({ length: this.of }, (_, i) => i + 1).filter((no) => !used.has(no));
    const box = loads.some((x) => x.goods.length);
    // 고친 파일에서 크기가 달라진 부품은 번호가 새것이라, 따로 쌀 것으로 고른 것이 풀린다
    const now = new Set(this.list!.rows.map((_, row) => soloPart(noOf(this.list!.rows, row))));
    const lost = rules.solo.filter((key) => key.startsWith('p') && !now.has(key)).map((key) => key.slice(1));
    return [
      ...(over.length && !paper ? [mix`한계를 넘은 묶음: ${nos(over)}`] : []),
      ...(gone.length && !paper ? [mix`실은 뒤 설계가 달라진 묶음: ${nos(gone)}`] : []),
      ...(lost.length && !paper ? [mix`따로 쌀 것으로 골랐지만 지금 목록에 없는 부품: ${F(lost.join(', '))}`] : []),
      ...(stale.length && !paper ? [mix`이름표를 새로 인쇄할 묶음: ${nos(stale)}`] : []),
      ...(blank.length ? [mix`밀도를 넣지 않아 무게를 모르는 재질: ${F(blank.map((x) => mixText(x.name)).join(', '))}`, ...(rules.kg ? [['그 재질이 든 묶음은 무게의 한계를 넘는지 알 수 없습니다.']] : [])] : []),
      ...(box ? [['철물의 무게와 철물 상자의 크기는 모형에서 알 수 없어 넣지 않았습니다.']] : []),
      ...(odd ? [[`판도 각재도 철물도 아닌 것 ${fmtCount(odd)}개는 어느 묶음에도 넣지 않았습니다. 따로 챙기세요.`]] : []),
      ...(gaps.length ? [mix`쓰지 않은 번호: ${F(gaps.join(', '))}`] : []),
    ];
  }
  /** 재질마다의 밀도 */
  private dense_(): { mark: string; name: Mixed; value: string }[] {
    const by = new Map<string, { mark: string; name: Mixed; value: string }>();
    for (const { mats } of this.list!.rows) {
      const mark = matMark(mats);
      if (!by.has(mark)) by.set(mark, { mark, name: mats.length ? joinMixed(mats.map((m) => [nameText(m)]), ' / ') : ['재질 없음'], value: this.heavy.get(mark) ?? '' });
    }
    return [...by.values()];
  }

  // ───────────────────────── 인쇄 ─────────────────────────

  private print(what: 'labels' | 'page'): void {
    const { loads, furn } = this;
    if (!loads.length) return;
    const lines = loads.map((x) => this.line(x));
    if (what === 'labels') {
      const [unit, storage] = [this.inch ? 'in' : 'mm', safeStorage()] as const;
      const p = readLabels({ ...loadLabelPaper(storage, unit, this.comma), skip: '0' }, unit, this.comma);
      if ('why' in p) return;
      this.record(true);
      printPages(loadLabels(lines, this.of, p));
      this.said = [`묶음 이름표 ${fmtCount(lines.length)}장`];
    } else {
      const paper = loadPaper(this.d.units);
      const [w, tall] = PAPERS[paper]!;
      this.record(false);
      const top = (): HTMLElement => h('p', { class: 'pack-top' }, h('span', {}, uiText('출고 목록')), h('b', {}, h('span', { class: 'pack-no' }, '00 / 00')));
      const fold = folder(paper);
      try {
        const doc = loadPage({ title: [F(this.d.name)], sums: [this.sum(loads), ...(loads.some((x) => x.on) ? [mix`이미 실은 것: ${F(mixText(this.sum(loads.filter((x) => x.on))))}`] : [])], notes: [...this.lacks(true), ['크기와 부피에는 포장재를 넣지 않았습니다.']], lines });
        const pages = fold.cut(doc, top()).map((x) => h('section', { class: 'pack-page' }, top(), x));
        pages.forEach((x, i) => (x.querySelector('.pack-no')!.textContent = `${i + 1} / ${pages.length}`));
        printPages(h('div', { class: 'print-sheet print-pack print-loads', 'aria-hidden': 'true', ...SKIP, translate: 'no' }, h('style', {}, `@page{size:${w}mm ${tall}mm;margin:${MARGIN}mm}`), ...pages));
        this.said = [`출고 목록 ${fmtCount(pages.length)}쪽`];
      } finally {
        fold.drop();
      }
    }
    furn.pin();
    this.draw();
  }

  // ───────────────────────── 탭 ─────────────────────────

  render(host: HTMLElement): void {
    if (!this.list) return;
    const sum = h('p', { class: 'cmp-status load-sum', role: 'status', ...SKIP });
    const left = h('p', { class: 'hint load-left', ...SKIP });
    const said = h('p', { class: 'hint load-said', role: 'status', ...SKIP });
    this.tops = { sum, left, said };
    this.body = h('div', {});
    host.append(groupSection('포장과 출고', h('div', { class: 'nest loads' }, hint('현장에 보낼 것을 몇 묶음으로 쌀지 정하고, 묶음마다 이름표를 붙이고, 작업장 화면에서 실은 묶음을 표시합니다.'), h('div', { class: 'cost-total' }, sum, left), said, this.body)));
    this.draw();
  }
  private tell(): void {
    const { tops, world, loads, said } = this;
    if (!tops) return;
    const put = (el: HTMLElement, m: Mixed): void => {
      el.hidden = !m.length && el !== tops.sum;
      if (el.textContent !== mixText(m)) el.replaceChildren(...mixNodes(m));
    };
    put(tops.sum, world ? this.sum(loads) : this.failed ? [] : ['묶음을 나누는 중…']);
    put(tops.left, loads.some((x) => x.on) ? mix`싣지 않은 것: ${F(mixText(this.sum(loads.filter((x) => !x.on))))}` : []);
    put(tops.said, this.lost || this.furn.lost ? ['적은 것을 이 브라우저에 기억하지 못했습니다. 이 창에서만 씁니다.'] : said);
  }
  private save(change: (r: LoadRules) => void, pins = false): void {
    const next = structuredClone(this.rules);
    change(next);
    this.rules_ = next;
    this.said = [];
    const plain = next.how === 'whole' && !next.other.length && !next.solo.length && !next.kg && next.size.every((v) => !v);
    void this.furn.remember(() => ({ load: plain ? undefined : next })).then(() => {
      // 부품 번호나 가구 번호로 고른 것은 고친 파일에서도 그 번호여야 한다
      if (pins) { this.furn.pin(); this.furn.pinParts(); }
    });
  }
  /** 따로 쌀 것이나 밀도가 달라졌다: 크기와 무게를 다시 모은다 */
  private again(): void {
    this.job = null;
    this.turn++;
    void this.run();
  }
  private field(id: string, label: Mixed, value: string, why: string, set: (v: string) => boolean): HTMLElement {
    const bad = this.bad.get(id);
    const x = h('input', { type: 'text', class: 'nest-input', 'data-load': id, inputmode: 'decimal', autocomplete: 'off', autocapitalize: 'off', autocorrect: 'off', spellcheck: 'false', maxlength: '40', ...(bad ? { 'aria-invalid': 'true', 'aria-describedby': 'load-error' } : {}) });
    x.value = bad?.text ?? value;
    x.addEventListener('change', () => {
      this.bad.delete(id);
      if (!set(x.value.trim())) this.bad.set(id, { text: x.value, why });
      this.draw();
    });
    return h('label', { class: 'nest-field' }, h('span', SKIP, ...mixNodes(label)), x);
  }
  private button(id: string, name: string, run: () => void, off = false): HTMLButtonElement {
    const b = h('button', { class: 'mini-btn', type: 'button', 'data-load': id, disabled: off }, name);
    b.addEventListener('click', run);
    return b;
  }
  private check(id: string, name: Mixed, on: boolean, set: (on: boolean) => void): HTMLElement {
    const x = h('input', { type: 'checkbox', 'data-load': id });
    x.checked = on;
    x.addEventListener('change', () => { set(x.checked); });
    return h('li', {}, h('label', { class: 'prow opt' }, x, h('span', { class: 'name', ...SKIP }, ...mixNodes(name))));
  }
  private fold(id: keyof LoadView['unfolded'], title: string, open: boolean, ...kids: HTMLElement[]): HTMLElement {
    const el = h('details', { class: 'nest-turns', open: this.unfolded[id] ?? open }, h('summary', { 'data-load': `fold-${id}` }, title), ...kids);
    el.addEventListener('toggle', () => { this.unfolded[id] = el.open; });
    return el;
  }
  /** 긴 목록을 나눠 보인다 */
  private rows(id: keyof LoadView['shown'], cls: string, n: number, make: (k: number) => HTMLElement): HTMLElement[] {
    const ul = h('ul', { class: cls });
    const to = Math.min(this.shown[id], n);
    for (let k = 0; k < to; k++) ul.append(make(k));
    const more = moreBtn(n, to, LINES, (from, end) => {
      this.shown[id] = end;
      const first = make(from);
      ul.append(first);
      for (let k = from + 1; k < end; k++) ul.append(make(k));
      return first.querySelector<HTMLElement>('input, button') ?? first;
    });
    return [ul, ...(more ? [more] : [])];
  }
  private one(x: Load): HTMLElement {
    const told = this.line(x);
    const swap = x.kind === 'whole' && !x.on && (x.over.kg || x.over.size) && x.parts.length > 1 ? this.button(`flat-${x.unit}`, '이 가구는 부품으로 싸기', () => { this.save((r) => { r.other = [...r.other.filter((no) => no !== x.unit), ...(r.how === 'whole' ? [x.unit] : [])]; }, true); this.draw(); }) : null;
    return h(
      'li',
      { class: `load-line${x.on ? ' load-on' : ''}`, tabindex: '-1' },
      h('p', { class: 'load-name', ...SKIP }, h('b', {}, `${fmtCount(x.no)} / ${fmtCount(this.of)}`), ' ', ...mixNodes(told.name), ...(x.on ? [h('small', {}, uiText('실었음'))] : [])),
      h('p', { class: 'hint', ...SKIP }, ...mixNodes(joinMixed([told.about, ...(told.size ? [[F(told.size)]] : []), told.weight]))),
      ...told.notes.map((m) => h('p', { class: 'load-note', ...SKIP }, ...mixNodes(m))),
      swap,
    );
  }
  private draw(): void {
    const { body, list } = this;
    if (!body || !list) return;
    this.tell();
    if (!this.world) return body.replaceChildren(...(this.failed ? [h('p', { class: 'nest-error', role: 'alert' }, '묶음을 나누지 못했습니다.')] : []));
    const old = document.activeElement;
    const at = old instanceof HTMLElement && body.contains(old) ? old.dataset.load : undefined;
    const { rules, loads, furn, comma } = this;
    const { per, name: unit } = plainUnit(this.d.units);
    const units = unitsOf(furn);
    const how = h('select', { class: 'nest-input', 'data-load': 'how' }, ...(Object.keys(HOWS) as How[]).map((v) => h('option', { value: v }, HOWS[v])));
    how.value = rules.how;
    how.addEventListener('change', () => { this.save((r) => { r.how = how.value as How; r.other = []; }); this.draw(); });
    const heavy = this.dense_();
    const typed = heavy.filter((x) => x.value).length;
    const shift = (l: string[], key: string, on: boolean): string[] => [...l.filter((x) => x !== key), ...(on ? [key] : [])];
    const solo = [...list.rows.map((r, row) => ({ key: soloPart(noOf(list.rows, row)), name: joinMixed([[`${noOf(list.rows, row)}번`], names(r), [F(this.size(r.size))]]) })), ...this.kinds.map((k) => ({ key: soloGood(k.key), name: k.name }))];
    const apart = solo.filter((x) => rules.solo.includes(x.key)).length;
    const lacks = this.lacks();
    const others = rules.other.length;
    const first = rules.how === 'whole' ? (others ? `부품으로 쌀 가구 ${fmtCount(others)}개` : '부품으로 쌀 가구') : others ? `조립한 채 실을 가구 ${fmtCount(others)}개` : '조립한 채 실을 가구';
    const wrong = [...this.bad.values()][0]?.why;
    body.replaceChildren(
      ...(lacks.length ? [h('ul', { class: 'nest-left load-lacks', ...SKIP }, ...lacks.map((m) => h('li', {}, ...mixNodes(m))))] : []),
      h('div', { class: 'file-acts' }, this.button('labels', '묶음 이름표 인쇄', () => this.print('labels'), !loads.length), this.button('page', '출고 목록 인쇄', () => this.print('page'), !loads.length)),
      h(
        'div',
        { class: 'nest-fields' },
        h('label', { class: 'nest-field load-how' }, h('span', {}, '싸는 법'), how),
        this.field('kg', [`한 묶음의 무게(${this.mass}까지)`], rules.kg ? num(rules.kg / this.per, 2, comma) : '', WRONG.kg, (s) => {
          const v = s ? Number(readPrice(s, comma) ?? NaN) : 0;
          if (s && !(v > 0)) return false;
          this.save((r) => { r.kg = v * this.per; });
          return true;
        }),
        ...SIDES.map((name, i) => this.field(`size-${i}`, [name(unit)], rules.size[i as 0] ? num(rules.size[i as 0] / per, Math.ceil(1 + Math.log10(per)), comma) : '', WRONG.size, (s) => {
          const mm = s ? nestLength('length', unit === 'mm' || !/^[\d.,\s]+$/.test(s) ? s : `${s} ${unit}`, this.inch ? 'in' : 'mm', comma) : 0;
          if (mm === null) return false;
          this.save((r) => { r.size[i as 0] = mm; });
          return true;
        })),
      ),
      h('p', { class: 'nest-error', id: 'load-error', role: 'alert', hidden: !wrong }, wrong ?? ''),
      hint('한계를 비워 두면 무게나 크기로 가르지 않습니다. 부품으로 싼 묶음은 판을 눕혀 쌓은 크기이고, 놓는 쪽을 바꿀 수 있으므로 긴 쪽부터 견줍니다. 포장재는 넣지 않습니다.'),
      this.fold('heavy', `재질의 밀도(${fmtCount(heavy.length)}종 가운데 ${fmtCount(typed)}종을 넣음)`, typed < heavy.length,
        hint('무게는 부피에 밀도를 곱한 것입니다. 앱이 정한 밀도는 없으니, 재료의 자료에 적힌 값을 넣으세요. 넣지 않은 재질이 든 묶음은 무게를 비웁니다.'),
        h('div', { class: 'nest-fields load-heavy' }, ...heavy.map((x) => this.field(`heavy-${x.mark}`, joinMixed([x.name, [F(this.inch ? 'lb/ft³' : 'kg/m³')]]), x.value ? priceTyped(num(Number(x.value) / this.dense, 2, false), document.documentElement.lang || 'ko') : '', WRONG.heavy, (s) => {
          const v = s ? readPrice(s, comma) : '';
          if (v === null || (s && !(Number(v) > 0))) return false;
          this.lost = !editHeavy(safeStorage(), x.mark, v && String(+(Number(v) * this.dense).toFixed(4)));
          this.heavy = loadHeavy(safeStorage());
          this.said = [];
          this.again();
          return true;
        })))),
      ...(furn.units.length ? [this.fold('units', first, others > 0, ...this.rows('units', 'cost-list', units.length, (k) => { const u = units[k]!; return this.check(`unit-${u.no}`, kindName([u]), wholeUnit(rules, u.no) !== (rules.how === 'whole'), (on) => { this.save((r) => { r.other = [...r.other.filter((no) => no !== u.no), ...(on ? [u.no] : [])]; }, true); this.draw(); }); }))] : []),
      this.fold('solo', apart ? `따로 쌀 것 ${fmtCount(apart)}종` : '따로 쌀 것', apart > 0, hint('상판이나 유리처럼 따로 가는 부품과 철물을 고르면 하나가 한 묶음입니다. 가구에 든 것이면 그 가구는 그것을 뺀 크기와 무게입니다.'), ...this.rows('solo', 'cost-list', solo.length, (k) => { const x = solo[k]!; return this.check(`solo-${x.key}`, x.name, rules.solo.includes(x.key), (on) => { this.save((r) => { r.solo = shift(r.solo, x.key, on); }, true); this.again(); }); })),
      h('h4', { class: 'nest-head' }, '묶음'),
      ...(loads.length ? this.rows('loads', 'load-lines', loads.length, (k) => this.one(loads[k]!)) : [hint('쌀 것이 없습니다.')]),
      hint('묶음 이름표는 「이름표 인쇄」에 넣은 용지로 인쇄합니다. 이름표나 목록을 인쇄하거나 묶음을 실으면 지금의 묶음과 번호를 이 브라우저에 기억합니다. 실은 묶음은 설계를 고쳐도 그대로입니다.'),
    );
    if (at !== undefined && document.activeElement !== old) [...body.querySelectorAll<HTMLElement>('[data-load]')].find((x) => x.dataset.load === at)?.focus({ preventScroll: true });
  }
}
