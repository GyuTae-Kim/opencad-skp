/**
 * 606차: 「포장과 출고」(누를 때 받는 조각) — 현장에 보낼 것을 묶음으로 나누고, 묶음 이름표와 출고 목록을 인쇄한다. 셈은 loads.ts, 모형에서 모으는 것은 loadworld.ts, 종이는 loadpaper.ts다.
 *
 * - 싸는 법과 한계, 따로 쌀 것은 사람이 고르고 이 파일의 것으로 기억한다. 재질의 밀도는 이 브라우저에 기억한다(loadstore.ts). 앱이 정한 한계나 밀도는 없다
 * - 이름표나 목록을 인쇄하거나 하나라도 실으면 지금의 묶음을 적어 둔다. 실은 묶음은 설계를 고쳐도 그대로이고, 이름표를 뽑은 뒤 달라진 묶음은 번호로 말한다
 * - 607차: 현장이나 고객의 이름은 이 파일의 것으로 기억한다. 비우면 견적서의 받는 사람의 첫 줄을, 그것도 없으면 파일 이름을 적는다. 견적서의 칸은 주소와 연락처까지 여러 줄을 적는 자리라 한 칸으로 합치지 않는다
 * - 607차: 부품을 다른 묶음으로 손으로 옮긴다. 옮긴 것도 묶음과 함께 적어 두고, 싸는 법을 고르면 모두 제자리로 돌린다
 * - 612차: 철물도 종류마다 하나의 무게를 넣으면 묶음의 무게에 든다. 재질의 밀도처럼 이 브라우저에 기억하고, 넣지 않은 것은 몇 가지인지 묶음과 종이에 적는다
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
import { freshRules, type How, HOWS, type Load, type LoadRec, type LoadRules, moveParts, planLoads, recordOf, seatLoads, signOf, SITE, soloGood, soloPart, weighed, wholeUnit } from './loads';
import { editHeavy, loadHeavy } from './loadstore';
import { type Gathered, gatherLoads, type LoadKind, matMark, unitsOf, volumesOf } from './loadworld';
import { loadLabels as loadLabelPaper, readLabels } from './labelstore';
import { markHint, priceTyped, readPrice } from './money';
import { moreBtn } from './more';
import { lotMark, nestLength } from './neststore';
import { kindName, unitNo } from './owners';
import { folder } from './packlay';
import { groupSection, hint } from './panel';
import { loadPaper } from './paperstore';
import { noOf, timesText } from './partno';
import { nameOf, num, save, table, text } from './partscsv';
import { names } from './platetext';
import { held } from './press';
import { MARGIN, PAPERS } from './printscale';
import type { PlateList, PlateLoop } from './protocol';
import { plainUnit, usesDecimalComma } from './units';

export interface LoadHost {
  goods(): Promise<GoodsView | null>;
  /** 묶음이 달라졌다(작업장 화면을 다시 그린다) */
  changed(): void;
  track?(format: 'csv'): void;
}
const SKIP = { 'data-i18n-skip': '' };
const LINES = 60;
/** 파운드 하나의 kg, 세제곱피트 하나의 세제곱미터 */
const [LB, FT3] = [0.45359237, 0.3048 ** 3];
const SIDES: readonly ((unit: string) => string)[] = [(u) => `가장 긴 쪽(${u}까지)`, (u) => `둘째로 긴 쪽(${u}까지)`, (u) => `가장 짧은 쪽(${u}까지)`];
const WRONG = { kg: '무게는 0보다 큰 수로 넣으세요.', size: '크기는 0보다 큰 길이로 넣으세요.', heavy: '밀도는 0보다 큰 수로 넣으세요.', iron: '철물의 무게는 0보다 큰 수로 넣으세요.' } as const;
/** 612차: 무게의 단위 하나의 kg */
const MASS: Readonly<Record<string, number>> = { kg: 1, g: 0.001, lb: LB, lbs: LB, oz: LB / 16 };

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
  /** 612차: 철물의 종류 → 하나의 무게(kg) */
  private iron: Map<string, string>;
  /** 저장하지 못했다 */
  private lost = false;
  private memo: { from: readonly unknown[]; loads: Load[] } | null = null;
  /** 읽지 못한 칸의 글과, 한 번에 보인 줄 */
  private readonly bad = new Map<string, { text: string; why: string }>();
  private readonly shown = { loads: LINES, solo: LINES, units: LINES, iron: LINES };
  private readonly unfolded: { heavy?: boolean; iron?: boolean; units?: boolean; solo?: boolean; move?: boolean } = {};
  /** 607차: 옮기려고 고른 것: 어느 묶음의 어느 번호 몇 개를 어디로(0: 새 묶음, −1: 제자리) */
  private hand = { from: 0, no: 0, n: '1', to: 0 };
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
    this.iron = loadHeavy(safeStorage(), 'g');
  }

  set(list: PlateList | null, shapes: readonly (readonly PlateLoop[])[] = []): void {
    this.turn++;
    [this.list, this.shapes, this.world, this.job, this.volumes, this.rules_, this.memo, this.failed, this.said, this.hand] = [list, shapes, null, null, null, null, null, false, [], { from: 0, no: 0, n: '1', to: 0 }];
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
      const moved = new Set(seatLoads(furn.marked()?.load, furn.pieces()).flatMap((x) => x.moved ?? []));
      const world = await pace(gatherLoads(d, furn, list, this.volumes, this.kinds, this.rules, this.heavy, this.per, this.sizes, moved, this.iron), alive);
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
  private recorded(loads: readonly Load[], site = this.furn.marked()?.load?.site): LoadRec {
    return recordOf(loads, this.rules, this.furn.pieces(), site);
  }
  /** 그 묶음을 실었거나 내렸다고 고친 기록 */
  toggled(no: number): LoadRec {
    return this.recorded(this.loads.map((x): Load => { if (x.no !== no) return x; const { on, ...rest } = x; return on ? rest : { ...rest, on: true }; }));
  }
  /** 607차: 사람이 넣은 현장이나, 견적서의 받는 사람의 첫 줄. 없으면 빈 글 */
  private get named(): string {
    return this.rules.site || this.buyer;
  }
  private get buyer(): string {
    return this.furn.kept?.quote?.to.split('\n').map((s) => s.trim()).find(Boolean) ?? '';
  }
  private get mark(): string {
    return this.named && lotMark(this.named);
  }
  private get site(): string {
    return this.named || this.d.name;
  }
  /** 인쇄했다: 지금 묶음들을 적어 둔다. 이름표면 그 번호와 내용으로 붙인 것이다 */
  private record(labels: boolean): void {
    const loads = this.loads.map((x): Load => (labels ? { ...x, out: true } : x));
    this.keep(labels ? this.recorded(loads, this.mark) : this.recorded(loads));
  }
  private keep(load: LoadRec): void {
    this.furn.tick({ ...(this.furn.marked() ?? { list: [] }), load });
    this.host.changed();
  }
  /** 607차: 부품들을 옮긴다(to: moveParts와 같다) */
  private shift(keys: readonly string[], to: number): void {
    if (!keys.length) return;
    this.keep(this.recorded(moveParts(this.loads, keys, to)));
    this.furn.pin();
  }
  /** 사람이 옮긴 부품들. no: 그 번호의 것만 */
  private movedKeys(no?: number): string[] {
    return this.loads.flatMap((x) => (x.on ? [] : (x.moved ?? []).filter((key) => no === undefined || noOf(this.list!.rows, Number(key.split(' ')[0])) === no)));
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
  private nos(parts: readonly string[]): string {
    return [...this.tally(parts)].map((x) => timesText(...x)).join(', ');
  }
  private tally(parts: readonly string[]): Map<number, number> {
    const by = new Map<number, number>();
    for (const key of parts) { const no = noOf(this.list!.rows, Number(key.split(' ')[0])); by.set(no, (by.get(no) ?? 0) + 1); }
    return by;
  }
  private about(x: Load, full: boolean): Mixed {
    const n = x.goods.reduce((s, [, k]) => s + k, 0);
    const goods: Mixed[] = full && n ? x.goods.map(([key, k]) => [...this.kind(key), ` × ${fmtCount(k)}`]) : n ? [[`철물 ${fmtCount(n)}개`]] : [];
    const what: Mixed = x.kind === 'whole' ? ['조립한 채'] : x.kind === 'flat' ? ['부품으로'] : [];
    const parts: Mixed = x.parts.length ? (full ? mix`부품 ${fmtCount(x.parts.length)}개: ${F(this.nos(x.parts))}` : [`부품 ${fmtCount(x.parts.length)}개`]) : [];
    return joinMixed([what, ...(x.kind === 'solo' ? [['따로'], ...(x.moved ? [parts] : [])] : [parts, ...goods])].filter((m) => m.length) as Mixed[]);
  }
  /** 무게. 모르면 손으로 적을 자리 */
  weightOf(x: Load): Mixed {
    return x.kg === null ? [F(`____ ${this.mass}`)] : x.bare ? mix`${F(this.weight(x.kg))} + 무게 모르는 철물 ${fmtCount(x.bare)}종` : [F(this.weight(x.kg))];
  }
  /** 묶음마다 말할 것 */
  notes(x: Load): Mixed[] {
    const { rules } = this;
    return [
      ...(x.over.kg ? [[`무게가 한계(${this.weight(rules.kg)})를 넘습니다.`]] : []),
      ...(x.over.size ? [['크기가 한계를 넘습니다.']] : []),
      ...(x.gone?.length ? [mix`실은 뒤 설계에서 달라졌거나 없어진 부품: ${F(x.gone.map((g) => timesText(...g)).join(', '))}`] : []),
      ...(x.moved?.length ? [mix`다른 묶음에서 옮긴 부품: ${F(this.nos(x.moved))}`, ...(x.kind === 'whole' ? [['옮긴 부품이 놓일 자리는 크기에 넣지 않았습니다.']] : [])] : []),
      ...(x.hid?.length ? [[`숨겨서 지금 목록에 없는 부품 ${fmtCount(x.hid.length)}개`]] : []),
    ];
  }
  line(x: Load): LoadLine {
    return { no: x.no, site: this.site, name: this.name(x), about: this.about(x, true), few: joinMixed([this.about(x, false), ['출고 목록을 보세요']]), size: this.size(x.size), weight: this.weightOf(x), notes: this.notes(x), on: !!x.on };
  }
  /** 모두 몇 묶음, 무게, 부피. left: 싣지 않은 것만 */
  sum(l: readonly Load[]): Mixed {
    const known = l.filter((x) => x.kg !== null);
    const kg = known.reduce((n, x) => n + Math.round(10 * weighed(x.kg!, this.per)), 0) / 10;
    const room = l.reduce((n, x) => n + (x.size ? x.size[0]! * x.size[1]! * x.size[2]! : 0), 0) / 1e9;
    return joinMixed([[`모두 ${fmtCount(l.length)}묶음`], ...(known.length ? [known.length < l.length || l.some((x) => x.bare) ? mix`무게를 아는 것만 ${F(`${fmtNum(kg, 1)} ${this.mass}`)}` : [F(`${fmtNum(kg, 1)} ${this.mass}`)]] : []), ...(room ? [[F(this.inch ? `${fmtNum(room / FT3, 1)} ft³` : `${fmtNum(room, 2)} m³`)]] : [])]);
  }
  /** 모자라거나 살펴야 할 것. paper: 출고 목록에는 줄마다 적은 것과 작업장의 일은 되풀이하지 않는다 */
  lacks(paper = false): Mixed[] {
    const { loads, world, rules } = this;
    const rec = this.furn.marked()?.load;
    const nos = (l: readonly Load[]): Mixed => [F(l.map((x) => x.no).join(', '))];
    const over = loads.filter((x) => x.over.kg || x.over.size);
    const blank = this.dense_().filter((x) => !x.value);
    // 607차: 이름표에 적은 현장이 달라졌으면 싣지 않은 것 모두. 파일의 이름만 달라진 것은 세지 않는다
    const renamed = (rec?.site ?? '') !== this.mark;
    const stale = rec?.loads.some((x) => x.out) ? loads.filter((x) => !x.out || (renamed && !x.on)) : [];
    const gone = loads.filter((x) => x.gone?.length);
    const riding = new Set(loads.flatMap((x) => (x.kind === 'whole' ? [x.unit] : [])));
    const odd = [...(world?.odd ?? [])].reduce((n, [unit, k]) => n + (riding.has(unit) ? 0 : k), 0);
    const used = new Set(loads.map((x) => x.no));
    const gaps = Array.from({ length: this.of }, (_, i) => i + 1).filter((no) => !used.has(no));
    const box = loads.some((x) => x.kind === 'goods');
    // 612차: 세는 철물 가운데 무게를 넣지 않은 종류
    const plain = this.kinds.filter((k) => !this.iron.has(k.key) && loads.some((x) => x.goods.some(([key]) => key === k.key)));
    // 고친 파일에서 크기가 달라진 부품은 번호가 새것이라, 따로 쌀 것으로 고른 것이 풀린다
    const now = new Set(this.list!.rows.map((_, row) => soloPart(noOf(this.list!.rows, row))));
    const lost = rules.solo.filter((key) => key.startsWith('p') && !now.has(key)).map((key) => key.slice(1));
    return [
      ...(over.length && !paper ? [mix`한계를 넘은 묶음: ${nos(over)}`] : []),
      ...(gone.length && !paper ? [mix`실은 뒤 설계가 달라진 묶음: ${nos(gone)}`] : []),
      ...(lost.length && !paper ? [mix`따로 쌀 것으로 골랐지만 지금 목록에 없는 부품: ${F(lost.join(', '))}`] : []),
      ...(stale.length && !paper ? [mix`이름표를 새로 인쇄할 묶음: ${nos(stale)}`] : []),
      ...(blank.length ? [mix`밀도를 넣지 않아 무게를 모르는 재질: ${F(blank.map((x) => mixText(x.name)).join(', '))}`, ...(rules.kg ? [['그 재질이 든 묶음은 무게의 한계를 넘는지 알 수 없습니다.']] : [])] : []),
      ...(plain.length ? [mix`무게를 넣지 않아 묶음의 무게에 들지 않은 철물 ${fmtCount(plain.length)}종: ${joinMixed(plain.map((k) => k.name), ', ')}`] : []),
      ...(box ? [['철물 상자의 크기는 모형에서 알 수 없어 넣지 않았습니다.']] : []),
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
      const top = (): HTMLElement => h('p', { class: 'pack-top' }, h('span', {}, ...mixNodes(joinMixed([[F(uiText('출고 목록'))], [F(this.site)]]))), h('b', {}, h('span', { class: 'pack-no' }, '00 / 00')));
      const fold = folder(paper);
      try {
        const doc = loadPage({ title: [this.site, ...(this.site === this.d.name ? [] : [this.d.name])].map((s) => [F(s)]), sums: [this.sum(loads), ...(loads.some((x) => x.on) ? [mix`이미 실은 것: ${F(mixText(this.sum(loads.filter((x) => x.on))))}`] : [])], notes: [...this.lacks(true), ['크기와 부피에는 포장재를 넣지 않았습니다.']], lines });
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

  /** 607차: 묶음마다 한 줄: 무게와 부피를 더할 수 있게 부품마다 나누지 않는다 */
  csv(lang: string): string {
    const comma = usesDecimalComma(lang);
    const { loads, d } = this;
    const { per, name: unit } = plainUnit(d.units);
    const digits = Math.ceil(1 + Math.log10(per));
    const said = (l: readonly Mixed[]): string => text(l.map((m) => mixText(m)).join(' · '));
    return table(
      ['번호', '묶음의 수', '현장', '묶음', '묶음에 든 것', '폭', '깊이', '높이', '단위', '무게', '무게의 단위', '부피', '부피의 단위', '실었음', '비고'],
      loads.map((x) => {
        const room = x.size ? (x.size[0]! * x.size[1]! * x.size[2]!) / 1e9 : null;
        return [
          String(x.no), String(this.of), text(this.site), text(mixText(this.name(x))), said([this.about(x, true)]),
          ...(x.size ? x.size.map((v) => num(v / per, digits, comma)) : ['', '', '']), x.size ? text(unit) : '',
          x.kg === null ? '' : num(weighed(x.kg, this.per), 1, comma), x.kg === null ? '' : text(this.mass),
          room === null ? '' : num(this.inch ? room / FT3 : room, 3, comma), room === null ? '' : text(this.inch ? 'ft³' : 'm³'),
          x.on ? text(uiText('실었음')) : '', said([...(x.bare && x.kg !== null ? [[`무게에 넣지 않은 철물 ${fmtCount(x.bare)}종`] as Mixed] : []), ...this.notes(x)]),
        ];
      }),
      comma,
    );
  }
  private saveCsv(): void {
    if (!this.loads.length) return;
    // 종이와 같다: 번호가 밖으로 나간다
    this.record(false);
    save(this.csv(document.documentElement.lang), nameOf(this.d.name, '-loads.csv'));
    this.host.track?.('csv');
    this.said = ['출고 목록 CSV를 저장했습니다.'];
    this.furn.pin();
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
    const plain = next.how === 'whole' && !next.other.length && !next.solo.length && !next.kg && !next.site && next.size.every((v) => !v);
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
  /** 612차: 철물 하나의 무게를 kg의 글로. 단위를 붙이지 않으면 g(피트 · 인치 모형은 lb)이다. 자료에는 「110 g」으로도 「0.11 kg」으로도 적혀 있다 */
  private readMass(s: string): string | null {
    const [, n, unit] = /^(.*?)\s*(kg|g|lbs?|oz)?$/i.exec(s.normalize('NFKC'))!;
    const v = readPrice(n!, this.comma);
    const kg = v === null ? 0 : Number(v) * MASS[unit?.toLowerCase() ?? (this.inch ? 'lb' : 'g')]!;
    return kg > 5e-7 ? String(+kg.toFixed(6)) : null;
  }
  private field(id: string, label: Mixed, value: string, why: string, set: (v: string) => boolean): HTMLElement {
    const bad = this.bad.get(id);
    const x = h('input', { type: 'text', class: 'nest-input', 'data-load': id, inputmode: 'decimal', autocomplete: 'off', autocapitalize: 'off', autocorrect: 'off', spellcheck: 'false', maxlength: '40', ...(bad ? { 'aria-invalid': 'true', 'aria-describedby': 'load-error' } : {}) });
    x.value = bad?.text ?? value;
    x.addEventListener('change', () => {
      this.bad.delete(id);
      if (!set(x.value.trim())) this.bad.set(id, { text: x.value, why: markHint(x.value, this.comma) || why });
      this.draw();
    });
    return h('label', { class: 'nest-field' }, h('span', SKIP, ...mixNodes(label)), x);
  }
  /** 607차: 현장이나 고객의 이름. 비우면 적을 것을 옅게 보인다 */
  private siteField(): HTMLElement {
    const x = h('input', { type: 'text', class: 'nest-input', 'data-load': 'site', 'data-i18n-keep': 'placeholder', placeholder: this.buyer || this.d.name, autocomplete: 'off', spellcheck: 'false', maxlength: String(SITE) });
    x.value = this.rules.site;
    x.addEventListener('change', () => {
      this.save((r) => { r.site = x.value.trim(); });
      this.draw();
    });
    return h('label', { class: 'nest-field load-how' }, h('span', {}, '현장이나 고객의 이름'), x);
  }
  /** 607차: 부품을 다른 묶음으로 옮기는 칸들. 실은 묶음은 나오지 않는다 */
  private mover(): HTMLElement[] {
    const { hand, loads } = this;
    const rows = this.list!.rows;
    const from = loads.filter((x) => !x.on && x.parts.length);
    if (!from.length) return [];
    const src = from.find((x) => x.no === hand.from) ?? from[0]!;
    const nos = this.tally(src.parts);
    const no = nos.has(hand.no) ? hand.no : [...nos.keys()][0]!;
    const keys = src.parts.filter((key) => noOf(rows, Number(key.split(' ')[0])) === no);
    const back = keys.filter((key) => src.moved?.includes(key));
    const to = [...from.filter((x) => x !== src).map((x) => x.no), 0, ...(back.length ? [-1] : [])];
    const goal = to.includes(hand.to) ? hand.to : to[0]!;
    this.hand = { from: src.no, no, n: hand.n, to: goal };
    const n = Math.min(Number(hand.n) || 1, keys.length);
    const pick = (id: string, label: string, options: (readonly [number, Mixed])[], value: number, set: (v: number) => void): HTMLElement => {
      const el = h('select', { class: 'nest-input', 'data-load': id, ...SKIP }, ...options.map(([v, name]) => h('option', { value: v }, mixText(name))));
      el.value = String(value);
      el.addEventListener('change', () => { set(Number(el.value)); this.draw(); });
      return h('label', { class: 'nest-field' }, h('span', {}, label), el);
    };
    const named = (x: Load): Mixed => mix`${F(fmtCount(x.no))} · ${F(mixText(this.name(x)))}`;
    const moved = this.movedKeys();
    return [this.fold('move', moved.length ? `부품을 다른 묶음으로 옮기기(옮긴 부품 ${fmtCount(moved.length)}개)` : '부품을 다른 묶음으로 옮기기', false,
      hint('옮긴 부품은 설계를 고쳐도 그 묶음에 듭니다. 한계를 넘으면 묶음에 적습니다. 실은 묶음은 「작업장」에서 「실었음」을 푼 뒤에 고칠 수 있습니다.'),
      h('div', { class: 'nest-fields' },
        pick('from', '옮길 묶음', from.map((x) => [x.no, named(x)]), src.no, (v) => { this.hand = { ...this.hand, from: v, no: 0 }; }),
        pick('part', '부품', [...nos].map(([k, count]) => [k, joinMixed([[`${k}번`], names(rows[rows.findIndex((_, row) => noOf(rows, row) === k)]!), ...(count > 1 ? [[F(`× ${fmtCount(count)}`)]] : [])])]), no, (v) => { this.hand = { ...this.hand, no: v }; }),
        pick('count', '개수', keys.map((_, k) => [k + 1, [F(fmtCount(k + 1))]]), n, (v) => { this.hand = { ...this.hand, n: String(v) }; }),
        pick('to', '놓을 묶음', to.map((v) => [v, v > 0 ? named(loads.find((x) => x.no === v)!) : v ? ['앱이 정한 자리'] : ['새 묶음']]), goal, (v) => { this.hand = { ...this.hand, to: v }; }),
      ),
      h('div', { class: 'file-acts' }, this.button('move', '옮기기', () => {
        // 옮겨 온 것을 먼저
        const some = [...back, ...keys.filter((key) => !back.includes(key))].slice(0, goal < 0 ? Math.min(n, back.length) : n);
        // 조립한 제 가구로 돌아가는 것은 옮긴 것이 아니다
        const body = loads.find((x) => x.no === goal && x.kind === 'whole')?.unit;
        const own = body === undefined ? [] : some.filter((key) => this.world!.parts.find((p) => p.key === key)!.unit === body && !this.rules.solo.includes(soloPart(noOf(rows, Number(key.split(' ')[0])))));
        this.shift(some.filter((key) => !own.includes(key)), goal);
        this.shift(own, -1);
        const at = this.loads.find((x) => x.parts.includes(some[0]!));
        this.moved([mix`${F(fmtCount(at?.no ?? 0))}번 묶음으로 옮김: ${F(this.nos(some))}`, ...(at?.over.kg ? [[`무게가 한계(${this.weight(this.rules.kg)})를 넘습니다.`]] : []), ...(at?.over.size ? [['크기가 한계를 넘습니다.']] : [])]);
      }), this.button('unmove', '옮긴 것 모두 되돌리기', () => { this.shift(moved, -1); this.moved([['옮긴 부품을 모두 앱이 정한 자리로 돌렸습니다.']]); }, !moved.length)),
    )];
  }
  /** 옮긴 뒤: 조립한 가구의 크기가 달라질 수 있어 다시 모은다 */
  private moved(said: Mixed[]): void {
    this.said = joinMixed(said);
    this.again();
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
    if (held(this, () => this.draw())) return;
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
    how.addEventListener('change', () => {
      // 607차: 싸는 법이 달라지면 옮겨 둔 묶음이 없다
      const moved = this.movedKeys();
      if (moved.length) this.shift(moved, -1);
      this.save((r) => { r.how = how.value as How; r.other = []; });
      if (moved.length) this.moved([['싸는 법을 바꿔 옮긴 부품을 모두 앱이 정한 자리로 돌렸습니다.']]);
      else this.draw();
    });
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
      h('div', { class: 'file-acts' }, this.button('labels', '묶음 이름표 인쇄', () => this.print('labels'), !loads.length), this.button('page', '출고 목록 인쇄', () => this.print('page'), !loads.length), this.button('csv', '출고 목록 CSV', () => this.saveCsv(), !loads.length)),
      h(
        'div',
        { class: 'nest-fields' },
        this.siteField(),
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
      hint('현장이나 고객의 이름은 이름표와 출고 목록에 적습니다. 비우면 견적서의 받는 사람을, 그것도 없으면 파일 이름을 적습니다. 작업장의 표시를 파일로 저장하면 함께 담깁니다.'),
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
      ...(this.kinds.length ? [this.fold('iron', `철물의 무게(${fmtCount(this.kinds.length)}종 가운데 ${fmtCount(this.kinds.filter((k) => this.iron.has(k.key)).length)}종을 넣음)`, false,
        hint(this.inch ? '종류마다 하나의 무게를 넣으면 묶음의 무게에 더합니다. 단위를 붙이지 않으면 파운드(lb)이고, 「3.5 oz」처럼 붙여도 됩니다. 넣지 않은 철물은 몇 종인지 묶음에 적습니다.' : '종류마다 하나의 무게를 넣으면 묶음의 무게에 더합니다. 단위를 붙이지 않으면 그램(g)이고, 「1.2 kg」처럼 붙여도 됩니다. 넣지 않은 철물은 몇 종인지 묶음에 적습니다.'),
        ...this.rows('iron', 'cost-list load-iron', this.kinds.length, (k) => {
          const { key, name } = this.kinds[k]!;
          const kg = this.iron.get(key);
          return h('li', {}, this.field(`iron-${key}`, joinMixed([name, [F(this.inch ? 'lb' : 'g')]]), kg ? priceTyped(num(Number(kg) / (this.inch ? LB : 0.001), this.inch ? 4 : 2, false), document.documentElement.lang || 'ko') : '', WRONG.iron, (s) => {
            const v = s ? this.readMass(s) : '';
            if (v === null) return false;
            this.lost = !editHeavy(safeStorage(), key, v, 'g');
            this.iron = loadHeavy(safeStorage(), 'g');
            this.said = [];
            this.again();
            return true;
          }));
        }))] : []),
      ...(furn.units.length ? [this.fold('units', first, others > 0, ...this.rows('units', 'cost-list', units.length, (k) => { const u = units[k]!; return this.check(`unit-${u.no}`, kindName([u]), wholeUnit(rules, u.no) !== (rules.how === 'whole'), (on) => { this.save((r) => { r.other = [...r.other.filter((no) => no !== u.no), ...(on ? [u.no] : [])]; }, true); this.draw(); }); }))] : []),
      this.fold('solo', apart ? `따로 쌀 것 ${fmtCount(apart)}종` : '따로 쌀 것', apart > 0, hint('상판이나 유리처럼 따로 가는 부품과 철물을 고르면 하나가 한 묶음입니다. 가구에 든 것이면 그 가구는 그것을 뺀 크기와 무게입니다.'), ...this.rows('solo', 'cost-list', solo.length, (k) => { const x = solo[k]!; return this.check(`solo-${x.key}`, x.name, rules.solo.includes(x.key), (on) => {
        // 607차: 손으로 옮긴 것보다 나중에 고른 것이다
        const back = on && x.key.startsWith('p') ? this.movedKeys(Number(x.key.slice(1))) : [];
        if (back.length) this.shift(back, -1);
        this.save((r) => { r.solo = shift(r.solo, x.key, on); }, true);
        this.again();
      }); })),
      ...this.mover(),
      h('h4', { class: 'nest-head' }, '묶음'),
      ...(loads.length ? this.rows('loads', 'load-lines', loads.length, (k) => this.one(loads[k]!)) : [hint('쌀 것이 없습니다.')]),
      hint('묶음 이름표는 「이름표 인쇄」에 넣은 용지로 인쇄합니다. 이름표나 목록을 인쇄하거나 묶음을 실으면 지금의 묶음과 번호를 이 브라우저에 기억합니다. 실은 묶음은 설계를 고쳐도 그대로입니다.'),
    );
    if (at !== undefined && document.activeElement !== old) [...body.querySelectorAll<HTMLElement>('[data-load]')].find((x) => x.dataset.load === at)?.focus({ preventScroll: true });
  }
}
