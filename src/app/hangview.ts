/**
 * 631차: 「판 부품」 탭의 「벽에 다는 장의 고정」(누를 때 받는 조각) — 벽에 거는 장마다 온 무게와, 고정 하나가 아래로 끌리고 벽에서 뽑히는 힘, 넣은 표의 값으로 드는 개수와 벽에 칠 먹줄의 자리를 낸다. 셈은 hangjob.ts, 그림과 종이는 hangpaper.ts, 기억은 hangstore.ts다.
 * 전에는 장과 물건의 무게를 어림하고, 벽 속의 각재에 닿는 자리와 나사의 수를 사람이 셈했다.
 *
 * - 고정하는 법의 표와 여유의 배수는 비어 있다. 비었으면 셈하지 않고 무엇이 비었는지 말한다. 벽의 재료가 견디는지는 보지 않는다
 * - 어느 장을 거는지는 앱이 고르고(바닥에서 떨어져 벽에 붙고, 다른 가구 위에 얹지 않은 것) 사람이 더하고 뺀다
 * - 밀도와 철물의 무게는 「만들기 전 점검」과 같은 것이다(loadstore.ts). 모르는 것이 있으면 무게 앞에 ≥를 붙인다
 * - 벽과 바닥은 설치도의 것이고, 콘센트와 배관은 「현장 벽에 맞추기」에 넣은 것이다. 크기를 바꾸거나 벽에 맞춘 가구에서는 그 가구로 다시 셈한다. 모형 파일은 고치지 않는다
 */
import { dxfSteps } from '../convert/dxf';
import { MESH_MIME } from '../convert/rules';
import { G } from '../convert/tip';
import { pace } from './apartmesh';
import { safeStorage } from './backdrop';
import { heavyUnits, LB, LBF, type Model, modelFor, POSES } from './checkjob';
import type { SkpDoc } from './doc';
import { h } from './dom';
import { downloadBlob, printPages } from './exporter';
import { fileText as F, joinMixed, mix, type Mixed } from './filetext';
import type { Rounded } from './fitview';
import { fmtCount, fmtNum } from './format';
import type { FurnView, Unit } from './furnview';
import type { GoodsView } from './goodsview';
import { hangAll, type Blind, type Lack, type Miss, refOf, type Rect, type Rig, seemsHung, spotOf, type State, stateOf, studsIn } from './hangjob';
import { DOTS, hangCsv, hangLay, type HangLine, hangPage, type HangSheet, hangTable, HEADS } from './hangpaper';
import { blankFix, editHangs, type Fix, type FixKind, freshHang, type HangBook, HOWS, type KeptHang, loadHangs, MOST, mostOf, type N, noStuds, type Size, SIZES, someHang, type Studs, ZERO } from './hangstore';
import { mixNodes, mixText, uiText } from './i18n';
import type { Layout } from './install';
import { type Lay, laySvg, puttingDxf } from './installlay';
import type { InstallView } from './installview';
import { loadHeavy } from './loadstore';
import { readPrice } from './money';
import { lotMark } from './neststore';
import { unitText } from './owners';
import { groupSection, hint } from './panel';
import { loadPaper } from './paperstore';
import { nameOf, num, save } from './partscsv';
import { nicheStyle } from './nichepaper';
import { put } from './platetext';
import { PAPERS } from './printscale';
import type { PlateList } from './protocol';
import type { Goto, Item, Told } from './surveyjob';
import { usesDecimalComma } from './units';

export interface HangHost {
  goods(): Promise<GoodsView | null>;
  installs(): Promise<InstallView | null>;
  /** 재어 넣은 벽들(이 모형의 자리). 멈췄으면 null */
  walls(alive: () => boolean): Promise<Rounded | null>;
  /** 그 부품들을 3D에서 강조한다 */
  light(own: number[]): void;
  reveal(): void;
  track(format: 'csv' | 'dxf'): void;
  /** 발주에 넣은 것이 달라졌다 */
  bought(): void;
  /** 답을 새로 냈다 */
  fresh?(): void;
}
const SKIP = { 'data-i18n-skip': '' };
const FAILED = '벽에 다는 장을 셈하지 못했습니다.';
const LABEL: Readonly<Record<Size, string>> = { hold: '하나가 견디는 무게', pull: '하나가 견디는 뽑는 힘', gap: '가로로 가장 좁은 간격', most: '가로로 가장 넓은 간격', row: '두 줄의 세로 간격', edge: '판의 끝에서의 거리', drop: '장의 위 끝에서의 거리', thin: '지나는 판의 가장 얇은 두께' };
const KIND: Readonly<Record<FixKind, string>> = { screw: '나사가 뒤판이나 가로대를 지남', hanger: '세운 판에 다는 걸이 철물', rail: '벽을 따라 가는 걸이 레일' };
const STUD: Readonly<Record<Studs['how'], string>> = { '': '고르세요', any: '어디나 박을 수 있음', even: '첫 각재와 간격으로', list: '각재의 자리를 하나씩' };
const STATES: Readonly<Record<State, string>> = { lack: '값이 비어 셈하지 않음', no: '모자람', blind: '넣은 값으로는 듦. 보지 않은 것이 있음', ok: '넣은 값으로 듦' };
const LACKS: Readonly<Record<Lack, string>> = {
  fix: '고정하는 법을 고르지 않음', hold: '하나가 견디는 무게를 넣지 않음', pull: '하나가 견디는 뽑는 힘을 넣지 않음', factor: '여유의 배수를 넣지 않음', gap: '가로로 가장 좁은 간격을 넣지 않음', edge: '판의 끝에서의 거리를 넣지 않음', drop: '장의 위 끝에서의 거리를 넣지 않음',
  goods: '속에 넣을 무게를 넣지 않음. 비워 둘 장이면 0을 넣으세요', studs: '벽 속의 각재를 넣지 않음', wide: '각재의 폭을 넣지 않아 걸이가 각재에 닿는지 모름', wall: '벽에 붙은 가구로 보이지 않아 어느 벽에 다는지 모름',
};
const PROMISE = '넣은 값과 모형으로 셈한 것이고, 벽의 재료가 견디는지는 보지 않습니다. 달기 전에 철물의 설명서와 벽을 확인하고, 뚫기 전에 벽 속의 전선과 배관을 탐지기로 살피세요.';
const KEY = '진한 네모는 거는 장, 옅은 네모는 벽의 다른 가구, 파선은 각재의 가운데, 가새표는 고정의 자리입니다. 위의 수는 기준에서 오른쪽으로, 왼쪽의 수는 바닥에서 잰 것입니다.';
const HOW = '고정은 두 힘을 함께 받습니다: 무게가 아래로 끄는 힘과, 장이 뒤의 아래 변을 벽에 대고 앞으로 넘어가려 하며 벽에서 뽑는 힘입니다. 견디는 값에 견준 두 몫을 더하고 여유의 배수를 곱한 것이 100%를 넘지 않는 개수를 찾습니다. 문을 모두 열고 서랍을 뺀 자세도 봅니다.';
const letterOf = (k: number): string => String.fromCharCode(65 + (k % 26)) + (k >= 26 ? String(Math.floor(k / 26) + 1) : '');
/** 화면과 종이의 그림 칸(mm) */
const [SCREEN, ROOM, DXF_ROOM] = [[95, 80], [170, 110], [390, 270]] as const;

export class HangView {
  private list: PlateList | null = null;
  private turn = 0;
  private opened = false;
  private busy = false;
  private failed = false;
  private model: Model | null = null;
  private lay: Layout | null = null;
  private walls: Rounded | null = null;
  private got: Rig[] | null = null;
  private book: HangBook = loadHangs(safeStorage());
  private lost = false;
  private readonly bad = new Map<string, string>();
  private readonly folds: Record<string, boolean> = {};
  private open_ = -1;
  private said: Mixed = [];
  private live: HTMLElement | null = null;
  private body: HTMLElement | null = null;
  private waits: (() => void)[] = [];
  private made = '';
  private fitted = '';

  constructor(private readonly host: HangHost, private readonly d: SkpDoc, private readonly furn: FurnView, /** 넣은 것을 기억하는 곳: 고친 가구에서도 처음 모형의 것 하나다 */ private readonly keep: FurnView = furn) {}

  set(list: PlateList | null): void {
    this.list = list;
    this.clear();
  }
  private clear(): void {
    this.turn++;
    [this.model, this.lay, this.walls, this.got, this.busy, this.failed, this.said] = [null, null, null, null, false, false, []];
    this.idle();
  }
  /** 가구를 나눈 것이나 철물에서 세는 것, 앞이 달라졌다 */
  regroup(): void {
    this.clear();
    if (this.opened) void this.run();
  }
  open(): void {
    this.opened = true;
    if (!this.got || this.made !== this.inputs()) void this.run();
  }
  close(): void {
    this.opened = false;
  }
  private inputs(): string {
    const store = safeStorage();
    return JSON.stringify([[...loadHeavy(store, 'd')], [...loadHeavy(store, 'g')], loadHangs(store), { ...this.kept, buy: [] }, this.keep.kept?.fit, this.furn.kept?.ways, this.furn.kept?.install]);
  }
  /** 다른 화면에서 고친 값이 여기의 답에 들었으면 다시 셈한다 */
  recheck(): void {
    if (!this.opened || !this.got || this.made === this.inputs()) return;
    void this.run();
  }
  /** 답이 달라졌는지 볼 글(작업 묶음) */
  get sign(): string {
    return JSON.stringify([this.book, this.kept, this.keep.kept?.fit]);
  }
  /** 아무것도 넣지 않았다 */
  get empty(): boolean {
    return !someHang(this.kept);
  }

  // ───────────────────────── 셈 ─────────────────────────

  private idle(): void {
    for (const ok of this.waits.splice(0)) ok();
  }
  private get kept(): KeptHang {
    return structuredClone(this.keep.kept?.hang ?? freshHang());
  }
  private fixOf(mark: string): Fix | null {
    return mark ? (this.book.fixes.find((x) => lotMark(x.name) === mark) ?? null) : null;
  }
  private noOf(unit: number): number {
    return this.model!.units[unit]!.unit?.no ?? 0;
  }
  /** 거는 장들: 앱이 고른 것에 사람이 더하고 뺀 것 */
  private hungNow(): number[] {
    const { model, lay } = this;
    const own = new Map(this.kept.own.map((x) => [x.no, x]));
    return model!.units.flatMap((_, k) => (own.get(this.noOf(k))?.on ?? seemsHung(lay!, spotOf(model!, lay!, k)) ? [k] : []));
  }
  /** 벽의 글: 놓인 첫 가구(fitgather.ts와 같다) */
  private wallKey(k: number): string {
    const { spots } = this.lay!;
    return this.lay!.walls[k]!.spots.map((i) => spots[i]!).find((s) => s.thing.unit >= 0)?.thing.key ?? '';
  }
  private studsAt(k: number): Studs {
    const key = this.wallKey(k);
    return this.kept.walls.find(([x]) => x === key)?.[1] ?? noStuds();
  }
  private async run(): Promise<void> {
    const turn = ++this.turn;
    const alive = (): boolean => turn === this.turn;
    const { list, d, furn } = this;
    if (!list) return this.idle();
    [this.busy, this.failed] = [true, false];
    const made = this.inputs();
    this.book = loadHangs(safeStorage());
    this.redraw();
    try {
      if (!(await furn.ready()) || !(await this.keep.ready())) throw new Error('가구를 나누지 못함');
      const goods = await this.host.goods();
      const counted = !!(await goods?.ready());
      if (!alive()) return;
      this.model ??= await modelFor(d, list, furn, counted ? goods!.items() : [], alive);
      const { model } = this;
      if (!alive() || !model) return;
      const fitted = JSON.stringify([this.keep.kept?.fit, this.furn.kept?.install]);
      if (!this.lay || !this.walls || this.fitted !== fitted) {
        const installs = await this.host.installs();
        if (!alive()) return;
        if (!(await installs?.ready()) || !installs!.placed) throw new Error('가구를 나누지 못함');
        const walls = await this.host.walls(alive);
        if (!alive()) return;
        [this.lay, this.walls, this.fitted] = [installs!.placed.lay, walls ?? { solids: [], names: [], outlets: [], things: [] }, fitted];
      }
      const { lay, walls } = this;
      const kept = this.kept;
      const own = new Map(kept.own.map((x) => [x.no, x]));
      const store = safeStorage();
      const iron = loadHeavy(store, 'g');
      const by = new Map((counted ? goods!.loads() : []).flatMap((k) => k.items.map((x) => [x.own.join(), iron.get(k.key)] as const)));
      const ways = new Map(furn.kept?.ways);
      const got = await pace(hangAll({
        model, lay: lay!, list, furn, book: this.book, tie: kept.tie, studs: (k) => this.studsAt(k), way: (key) => ways.get(key) ?? '',
        hung: new Map(this.hungNow().map((k) => { const x = own.get(this.noOf(k)); return [k, { fix: this.fixOf(x?.fix || kept.fix), goods: x?.goods ?? kept.goods }] as const; })),
        things: (k) => { const key = this.wallKey(k); const l = walls!.things.filter((t) => t.wall === key); return l.length ? l.map((t) => t.ring) : null; },
        heavy: { d: loadHeavy(store, 'd'), iron: (k) => { const v = by.get(model.aparts[k]!.join()); return v === undefined ? null : Number(v); } },
      }), alive);
      if (!alive() || !got) return;
      [this.got, this.made] = [got, made];
      if (this.open_ >= got.length) this.open_ = -1;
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
  /** 칸의 단위: 화면의 하나가 얼마인가 */
  private unitOf(k: Size | 'kg' | 'long'): { per: number; name: string } {
    if (k === 'hold' || k === 'kg') return this.inch ? { per: LB, name: 'lb' } : { per: 1, name: 'kg' };
    if (k === 'pull') return this.inch ? { per: LBF, name: 'lbf' } : { per: 1, name: 'N' };
    return this.inch ? { per: 25.4, name: 'in' } : { per: 1, name: 'mm' };
  }
  private readonly n = (mm: number): string => fmtNum(mm / this.unitOf('long').per, this.inch ? 3 : 1);
  private long(mm: number): string {
    return `${this.n(mm)} ${this.unitOf('long').name}`;
  }
  private heavy(kg: number, more = false): string {
    const { per, name } = this.unitOf('kg');
    return `${more ? '≥ ' : ''}${fmtNum(kg / per, 1)} ${name}`;
  }
  private readonly heft = (v: number): string => fmtNum(v / this.unitOf('pull').per, 0);
  private force(v: number): string {
    return `${this.heft(v)} ${this.unitOf('pull').name}`;
  }
  /** 받는 몫(%): 넘친 것이 100으로 보이지 않게 올린다 */
  private readonly part = (v: number): string => fmtNum(Math.ceil(100 * v - 1e-6), 0);
  private share(v: number): string {
    return `${this.part(v)}%`;
  }
  private fixName(x: Fix): Mixed {
    return x.name ? [F(x.name)] : [KIND[x.kind]];
  }
  private unitName(k: number): Mixed {
    const { unit } = this.model!.units[k]!;
    return unit ? [F(unitText(unit))] : ['가구'];
  }
  private rigName(x: Rig): Mixed {
    return joinMixed(x.units.map((k) => this.unitName(k)), ' + ');
  }
  /** 묶은 장 가운데 제 고정만으로는 들지 못하는 것과, 그러면 어떻게 할지 */
  private alone(x: Rig): Mixed[] {
    const out = x.shares.flatMap(({ alone }, k): Mixed[] => {
      const name = put(this.unitName(x.units[k]!));
      if (alone === null) return [];
      return [alone === 'none' ? mix`${name}: 제 고정이 없어 혼자서는 들지 못함` : alone === 'line' ? mix`${name}: 제 고정이 세로 한 줄뿐이라 혼자서는 들지 못함` : mix`${name}: 제 고정만으로는 모자람(혼자 셈한 몫 ${F(this.share(alone))})`];
    });
    return out.length ? [...out, ['묶기 전에는 그 장을 받쳐 두거나, 바닥에서 묶어 함께 올리세요']] : [];
  }
  /** 묶은 장마다의 고정과, 장끼리 죄는 데로 넘어가는 힘 */
  private parts(x: Rig): Mixed[] {
    const down = (v: number): string => `${this.force(v)}(${this.heavy(v / G)})`;
    return [
      ...x.shares.map(({ n, pass }, k) => mix`${put(this.unitName(x.units[k]!))}: 제 고정 ${fmtCount(n)}개, 장끼리 죄는 데로 넘어가는 아래쪽 힘 ${F(down(pass))}`),
      ...x.joints.map((v, k) => mix`${put(this.unitName(x.units[k]!))} + ${put(this.unitName(x.units[k + 1]!))}: 두 장의 사이에 걸리는 아래쪽 힘 ${F(down(v))}`),
    ];
  }
  private wallName(k: number): Mixed {
    return k < 0 ? ['벽을 모름'] : mix`벽 ${F(letterOf(k))}`;
  }
  /** 자리를 재는 끝의 말 */
  private refText(k: number): string {
    return this.lay!.walls[k]!.real ? '벽의 왼쪽 끝' : '벽을 그리지 않아, 첫 가구의 왼쪽 끝';
  }
  private missText(x: Rig): Mixed {
    const { plan, fix, box } = x;
    const by = plan!.by ?? 0;
    const say: Readonly<Record<Miss, () => Mixed>> = {
      gap: () => (Number.isFinite(by) ? [`벽에 닿는 판이 없음: 뒤판이 벽에서 ${this.long(by)} 떠 있음. 벽에 닿는 가로대가 있어야 함`] : ['나사를 박을 뒤판이나 가로대가 없음']),
      thin: () => [`나사가 지나는 판이 얇음: 가장 두꺼운 데가 ${this.long(by)}, 넣은 값 ${this.long(fix!.thin!)}`],
      room: () => ['넣은 간격과 끝에서의 거리로는 가로로 둘을 놓을 데가 없음'],
      none: () => [`장의 폭 ${this.long(box[1] - box[0])} 안에 고정할 수 있는 각재가 없음`],
      one: () => [`장의 폭 ${this.long(box[1] - box[0])} 안에 고정할 수 있는 각재가 하나뿐이라 장이 돎`],
      post: () => ['걸이를 달 세운 판의 자리를 찾지 못함'],
      few: () => [`놓을 수 있는 데를 모두 견주어도 모자람: 가장 나은 고정 ${fmtCount(plan!.dots.length)}개에서 받는 몫 ${this.share(plan!.worst)}`],
      most: () => [`가로로 가장 넓은 간격 안에서 놓을 수 없음: ${this.long(fix!.most!)}`],
    };
    return say[plan!.miss!]();
  }
  /** 모자랄 때 할 만한 것 */
  private hintText(x: Rig): Mixed {
    const m = x.plan?.miss;
    return m === 'none' || m === 'one' || m === 'few' ? [this.kept.tie ? '걸이 레일이나 더 견디는 고정, 벽에 덧대는 가로대를 생각해 보세요' : '옆 장과 묶어 달거나, 걸이 레일이나 더 견디는 고정, 벽에 덧대는 가로대를 생각해 보세요'] : [];
  }
  private blindText(x: Rig, b: Blind): Mixed {
    const say: Readonly<Record<Blind, string>> = {
      dense: `밀도를 넣지 않은 판 ${fmtCount(x.vague)}개의 무게가 빠짐: 「만들기 전 점검」의 「처짐과 넘어짐에 쓸 값」에 넣으세요`, iron: `무게를 넣지 않은 철물 ${fmtCount(x.bare)}개는 빠짐`, things: '이 벽의 콘센트와 배관을 「현장 벽에 맞추기」에 넣지 않아 피하지 않음',
      thin: '지나는 판의 가장 얇은 두께를 넣지 않아 얇은 뒤판에도 놓음', shelf: '물건을 놓을 선반이나 밑판을 찾지 못해 장의 가운데에 실은 것으로 봄',
      tie: '장끼리 죄는 나사가 견디는지는 보지 않음',
    };
    return [say[b]];
  }
  private finds(x: Rig): Mixed[] {
    const { plan, wall, fix } = x;
    const out: Mixed[] = [];
    if (plan?.miss) { out.push(this.missText(x)); const more = this.hintText(x); if (more.length) out.push(more); }
    for (const m of this.alone(x)) out.push(m);
    const skew = x.spots.reduce((m, i) => Math.max(m, Math.abs(this.lay!.spots[i]?.skew ?? 0)), 0);
    if (skew > 0.5) out.push([`장이 벽과 ${fmtNum(skew, 1)}° 어긋나 있어 자리가 그만큼 틀릴 수 있음`]);
    // 걸이는 세운 판을 따라가 각재의 가운데가 아닐 수 있다
    const studs = wall < 0 ? null : this.studPlaces(wall);
    if (fix?.kind === 'hanger' && studs) for (const u of new Set(plan?.dots.map((p) => p.u))) { const off = studs.reduce((m, s) => Math.min(m, Math.abs(s - u)), Infinity); if (off > 1) out.push([`기준에서 ${this.long(u - refOf(this.lay!, wall))}의 걸이는 각재의 가운데에서 ${this.long(off)} 벗어남`]); }
    return out;
  }
  /** 각재의 가운데들(벽의 틀) */
  private studPlaces(k: number): number[] | null {
    const w = this.lay!.walls[k]!;
    const end = this.got?.reduce((m, x) => (x.wall === k ? Math.max(m, x.box[1]) : m), w.span[1]) ?? w.span[1];
    return studsIn(this.studsAt(k), refOf(this.lay!, k), end) ?? null;
  }
  private kgOf(x: Rig): string {
    return this.heavy(x.kg, x.vague + x.bare > 0);
  }
  private count(x: Rig): string {
    return x.plan?.dots.length ? fmtCount(x.plan.dots.length) : '';
  }
  /** 고정의 자리: 줄마다 같은 자리에 놓으므로 가로와 높이로 적는다 */
  private places(x: Rig): Mixed {
    const { plan, wall } = x;
    if (!plan?.dots.length) return [];
    const [ref, floor] = [refOf(this.lay!, wall), this.lay!.floor.z];
    const l = (all: number[]): string => [...new Set(all.map((v) => this.n(v)))].join(', ');
    return [`기준에서 오른쪽으로 ${l(plan.dots.map((p) => p.u - ref))} ${this.unitOf('long').name} · 바닥에서 ${l(plan.dots.map((p) => p.z - floor))} ${this.unitOf('long').name}`];
  }
  private worst(x: Rig): Mixed {
    const { plan } = x;
    return plan?.dots.length ? mix`${F(this.share(plan.worst))} · ${F(uiText(POSES[plan.pose]))}` : [];
  }

  // ───────────────────────── 고치기 ─────────────────────────

  private editBook(f: (b: HangBook) => void, again = ''): void {
    this.lost = !editHangs(safeStorage(), f);
    this.book = loadHangs(safeStorage());
    this.said = [];
    if (again) this.refold(again);
    this.refold('units');
    void this.run();
  }
  private async editKept(f: (k: KeptHang) => void, again = ''): Promise<void> {
    this.said = [];
    // 기억을 적는 그때의 것을 고친다: 두 칸을 잇달아 고쳐도 앞의 것을 잃지 않는다
    await this.keep.remember(() => { const k = this.kept; f(k); return { hang: someHang(k) ? k : undefined }; });
    if (again) this.refold(again);
    void this.run();
  }
  private button(key: string, name: string, run: () => void, more: Record<string, string | boolean | undefined> = {}): HTMLButtonElement {
    const b = h('button', { class: 'mini-btn', type: 'button', 'data-hang': key, ...more }, name);
    b.addEventListener('click', run);
    return b;
  }
  private number(key: string, name: Mixed, value: N, per: number, most: number, zero: boolean, set: (v: N) => void, /** 비우면 쓰는 값 */ base: N = null): HTMLElement {
    const x = h('input', { type: 'text', inputmode: 'decimal', class: 'nest-input', 'data-hang': key, maxlength: '12', autocomplete: 'off', spellcheck: 'false', ...(base === null ? {} : { placeholder: num(base / per, 2, this.comma) }) });
    x.value = value === null ? '' : num(value / per, this.inch ? 4 : 2, this.comma);
    x.addEventListener('change', () => {
      const typed = x.value.trim();
      const got = typed ? readPrice(typed, this.comma) : null;
      const v = got === null ? null : Number(got) * per;
      const why = typed && (v === null || (zero ? v < 0 : v <= 0)) ? (zero ? '값을 읽지 못했습니다. 0이나 0보다 큰 수를 넣으세요.' : '값을 읽지 못했습니다. 0보다 큰 수를 넣으세요.') : v !== null && v > most ? `${fmtCount(Math.floor(most / per))}보다 크지 않은 수를 넣으세요.` : '';
      this.mark(x, key, why);
      if (!why) set(v);
    });
    return h('label', { class: 'nest-field' }, h('span', SKIP, ...mixNodes(name)), x);
  }
  private mark(x: HTMLInputElement, key: string, why: string): void {
    if (why) this.bad.set(key, why); else this.bad.delete(key);
    if (why) { x.setAttribute('aria-invalid', 'true'); x.setAttribute('aria-describedby', 'hang-error'); } else for (const a of ['aria-invalid', 'aria-describedby']) x.removeAttribute(a);
    this.tellBad();
  }
  private tellBad(): void {
    const error = this.body?.querySelector<HTMLElement>('#hang-error');
    const [first] = this.bad.values();
    if (error) { error.hidden = !first; error.textContent = first ? uiText(first) : ''; }
  }
  private select(key: string, name: string, options: readonly (readonly [string, Mixed])[], value: string, set: (v: string) => void): HTMLElement {
    const x = h('select', { class: 'nest-input', 'data-hang': key, ...SKIP }, ...options.map(([v, m]) => h('option', { value: v }, mixText(m))));
    x.value = value;
    x.addEventListener('change', () => set(x.value));
    return h('label', { class: 'nest-field' }, h('span', {}, name), x);
  }
  private readonly fills = new Map<string, () => (Node | string)[]>();
  private fold(id: string, title: string, open: boolean, fill: () => (Node | string)[]): HTMLElement {
    this.fills.set(id, fill);
    const el = h('details', { class: 'nest-turns', open: this.folds[id] ?? open }, h('summary', { 'data-hang': `fold-${id}` }, title), h('div', { 'data-hang-part': id }, ...fill()));
    el.addEventListener('toggle', () => { this.folds[id] = el.open; });
    return el;
  }
  /** 묶음 하나만 다시 그리고, 앞의 칸으로 돌아간다 */
  private refold(id: string): void {
    const el = this.body?.querySelector<HTMLElement>(`[data-hang-part="${id}"]`);
    if (!el) return;
    const old = document.activeElement as HTMLElement | null;
    const at = old && el.contains(old) ? old.dataset.hang : undefined;
    el.replaceChildren(...this.fills.get(id)!());
    if (at) (el.querySelector<HTMLElement>(`[data-hang="${at}"]`) ?? el.querySelector<HTMLElement>('button'))?.focus({ preventScroll: true });
  }
  private land(key: string): void {
    this.body?.querySelector<HTMLElement>(`[data-hang="${key}"]`)?.focus({ preventScroll: true });
  }
  /** 고정은 이름으로 부른다: 같은 이름이 둘이면 뒤의 것에 번호를 붙인다 */
  private freeName(name: string, i: number): string {
    const taken = new Set(this.book.fixes.flatMap((x, k) => (k === i ? [] : [x.name])));
    let out = name;
    for (let k = 2; taken.has(out); k++) out = `${name.slice(0, MOST.name - 5)} (${k})`.trim();
    return out;
  }
  private fixTitle(x: Fix): Mixed {
    return joinMixed([this.fixName(x), ...(x.hold === null ? [] : [[F(this.heavy(x.hold))]]), ...(x.pull === null ? [] : [[F(this.force(x.pull))]])]);
  }
  private fixForm(x: Fix, i: number): HTMLElement {
    const id = `fix-${i}`;
    const edit = (f: (q: Fix) => void): void => { this.editBook((b) => f(b.fixes[i]!)); this.body?.querySelector(`[data-hang="fold-${id}"]`)?.replaceChildren(...mixNodes(this.fixTitle(this.book.fixes[i]!))); };
    const name = h('input', { type: 'text', class: 'nest-input', 'data-hang': `${id}-name`, maxlength: String(MOST.name), autocomplete: 'off', spellcheck: 'false' });
    name.value = x.name;
    name.addEventListener('change', () => {
      const [was, now] = [lotMark(this.book.fixes[i]!.name), this.freeName(name.value.trim(), i)];
      name.value = now;
      edit((q) => { q.name = now; });
      const k = this.kept;
      if (k.fix === was || k.own.some((o) => o.fix === was)) void this.editKept((q) => { if (q.fix === was) q.fix = lotMark(now); for (const o of q.own) if (o.fix === was) o.fix = lotMark(now); }, 'units');
    });
    const need = SIZES.filter((k) => (k === 'thin' || k === 'row' ? x.kind === 'screw' : true));
    const el = h('details', { class: 'nest-turns', open: this.folds[id] ?? this.book.fixes.length < 2 }, h('summary', { 'data-hang': `fold-${id}`, ...SKIP }, ...mixNodes(this.fixTitle(x))),
      h('div', { class: 'nest-fields' }, h('label', { class: 'nest-field' }, h('span', {}, '고정의 이름'), name),
        this.select(`${id}-kind`, '고정하는 법', HOWS.map((k) => [k, [KIND[k]]]), x.kind, (v) => { edit((q) => { q.kind = v as FixKind; }); this.refold('fixes'); }),
        ...need.map((k) => this.number(`${id}-${k}`, [F(`${uiText(LABEL[k])}(${this.unitOf(k).name})`)], x[k], this.unitOf(k).per, mostOf(k), ZERO.has(k), (v) => edit((q) => { q[k] = v; })))),
      h('div', { class: 'file-acts' }, this.button(`${id}-del`, '이 고정 빼기', () => { for (const k of [...this.bad.keys()]) if (k.startsWith('fix-')) this.bad.delete(k); this.tellBad(); this.editBook((b) => { b.fixes.splice(i, 1); }, 'fixes'); this.land('fix-add'); })));
    el.addEventListener('toggle', () => { this.folds[id] = el.open; });
    return el;
  }
  private fixesForm(): (Node | string)[] {
    const { fixes, factor, clear } = this.book;
    return [
      hint('쓰는 철물의 설명서에서 옮기세요. 앱은 견디는 값을 넣어 두지 않습니다. 걸이 철물의 「판의 끝에서의 거리」는 세운 판의 면에서 걸이의 가운데까지입니다. 「가장 넓은 간격」과 「세로 간격」, 「가장 얇은 두께」는 비워도 셈합니다.'),
      ...fixes.map((x, i) => this.fixForm(x, i)),
      h('div', { class: 'file-acts' }, this.button('fix-add', '고정 하나 더하기', () => { const i = this.book.fixes.length; this.folds[`fix-${i}`] = true; const name = this.freeName('', i); this.editBook((b) => { b.fixes.push(blankFix(name)); }, 'fixes'); this.land(`fix-${i}-name`); })),
      h('div', { class: 'nest-fields' },
        this.number('factor', ['여유의 배수'], factor, 1, MOST.factor, false, (v) => this.editBook((b) => { b.factor = v; })),
        this.number('clear', [F(`${uiText('콘센트와 배관에서 띄울 거리')}(${this.unitOf('long').name})`)], clear, this.unitOf('long').per, MOST.long, true, (v) => this.editBook((b) => { b.clear = v; }))),
    ];
  }
  /** 벽마다의 각재 */
  private wallsForm(): (Node | string)[] {
    const { lay, model } = this;
    if (!lay || !model) return [hint(this.failed ? FAILED : '벽을 찾는 중…')];
    const used = [...new Set(this.hungNow().map((k) => lay.spots[spotOf(model, lay, k)]?.wall ?? -1))].filter((k) => k >= 0).sort((a, b) => a - b);
    const { per, name } = this.unitOf('long');
    const edit = (k: number, f: (s: Studs) => void): void => { const key = this.wallKey(k); void this.editKept((q) => { const had = q.walls.find(([x]) => x === key); const s = had?.[1] ?? noStuds(); f(s); if (!had) q.walls.push([key, s]); }, 'walls'); };
    return [
      hint('나사가 물리는 각재의 가운데를 벽을 마주 보고 왼쪽 끝에서 잽니다. 콘크리트나 속이 찬 벽이면 「어디나 박을 수 있음」을 고르세요.'),
      ...(used.length ? [] : [hint('벽에 거는 장이 없습니다.')]),
      ...used.map((k) => {
        const s = this.studsAt(k);
        const long = (id: 'first' | 'pitch' | 'wide', label: string, zero = false): HTMLElement => this.number(`wall-${k}-${id}`, [F(`${uiText(label)}(${name})`)], s[id], per, id === 'first' ? 1e5 : MOST.long, zero, (v) => edit(k, (q) => { q[id] = v; }));
        const at = h('input', { type: 'text', class: 'nest-input', 'data-hang': `wall-${k}-at`, autocomplete: 'off', spellcheck: 'false', maxlength: '1000' });
        at.value = s.at.map((v) => num(v / per, this.inch ? 4 : 2, this.comma)).join(this.comma ? '; ' : ', ');
        at.addEventListener('change', () => {
          const got = at.value.split(this.comma ? /[;\s]+/ : /[,;\s]+/).filter(Boolean).map((q) => readPrice(q, this.comma));
          const l = got.map((v) => Number(v) * per);
          const why = got.includes(null) || l.some((v) => !(v >= 0 && v <= 1e5)) || l.length > MOST.list ? '각재의 자리를 읽지 못했습니다. 「400, 850, 1300」처럼 넣으세요.' : '';
          this.mark(at, `wall-${k}-at`, why);
          if (!why) edit(k, (q) => { q.at = l; });
        });
        return h('fieldset', { class: 'nest-lot' }, h('legend', SKIP, ...mixNodes(mix`${put(this.wallName(k))} · ${put([`${uiText('기준')}: ${uiText(this.refText(k))}`].map((q) => F(q)))}`)), h('div', { class: 'nest-fields' },
          this.select(`wall-${k}-how`, '고정이 물리는 데', (Object.keys(STUD) as Studs['how'][]).map((q) => [q, [STUD[q]]]), s.how, (v) => edit(k, (q) => { q.how = v as Studs['how']; })),
          ...(s.how === 'even' ? [long('first', '첫 각재의 가운데까지', true), long('pitch', '각재의 간격')] : s.how === 'list' ? [h('label', { class: 'nest-field' }, h('span', SKIP, `${uiText('각재의 가운데까지, 쉼표로 이어서')}(${name})`), at)] : []),
          ...(s.how === 'even' || s.how === 'list' ? [long('wide', '각재의 폭(걸이 철물만)')] : [])));
      }),
    ];
  }
  /** 거는 장과 속의 무게 */
  private unitsForm(): (Node | string)[] {
    const { lay, model, kept } = this;
    if (!lay || !model) return [hint(this.failed ? FAILED : '벽에 거는 장을 찾는 중…')];
    const { per, name } = this.unitOf('kg');
    const fixes: [string, Mixed][] = this.book.fixes.map((x) => [lotMark(x.name), this.fixName(x)]);
    const hung = new Set(this.hungNow());
    const own = new Map(kept.own.map((x) => [x.no, x]));
    const change = (no: number, f: (x: KeptHang['own'][number]) => void): void => void this.editKept((q) => { let x = q.own.find((o) => o.no === no); if (!x) q.own.push((x = { no, on: null, goods: null, fix: '' })); f(x); q.own = q.own.filter((o) => o.on !== null || o.goods || o.fix); }, 'units');
    const each: [string, Mixed][] = [['1', ['선반과 서랍마다']], ['', ['장마다']]];
    const tie = h('input', { type: 'checkbox', 'data-hang': 'tie' });
    tie.checked = kept.tie;
    tie.addEventListener('change', () => void this.editKept((q) => { q.tie = tie.checked; }));
    const row = (k: number): HTMLElement => {
      const no = this.noOf(k);
      const x = own.get(no);
      const seems = seemsHung(lay, spotOf(model, lay, k));
      const { unit } = model.units[k]!;
      const label = unit ? unitText(unit) : uiText('가구');
      const on = h('input', { type: 'checkbox', 'data-hang': `unit-${no}-on`, 'aria-label': `${label}: ${uiText('벽에 건 장')}`, 'data-i18n-keep': 'aria-label' });
      on.checked = hung.has(k);
      on.addEventListener('change', () => change(no, (q) => { q.on = on.checked === seems ? null : on.checked; }));
      return h('fieldset', { class: 'nest-lot' }, h('legend', {}, h('label', { class: 'prow opt' }, on, h('span', SKIP, `${label}${seems === hung.has(k) ? '' : ` · ${uiText(seems ? '앱은 벽에 걸린 것으로 봄' : '앱은 벽에 걸린 것으로 보지 않음')}`}`))),
        ...(hung.has(k) ? [h('div', { class: 'nest-fields' },
          this.number(`unit-${no}-kg`, [F(`${uiText('속에 넣을 무게')}(${name})`)], x?.goods?.kg ?? null, per, MOST.kg, true, (v) => change(no, (q) => { q.goods = v === null ? null : { kg: v, each: q.goods?.each ?? kept.goods.each }; }), kept.goods.kg),
          this.select(`unit-${no}-each`, '무게를 넣는 법', each, (x?.goods ?? kept.goods).each ? '1' : '', (v) => change(no, (q) => { q.goods = { kg: q.goods?.kg ?? kept.goods.kg, each: !!v }; })),
          this.select(`unit-${no}-fix`, '고정하는 법', [['', ['모두의 것']], ...fixes], this.fixOf(x?.fix ?? '') ? x!.fix : '', (v) => change(no, (q) => { q.fix = v; })))] : []));
    };
    // 사람이 더할 수 있게 모든 가구를 보인다. 거는 것이 먼저다
    const all = [...model.units.keys()].sort((a, b) => +hung.has(b) - +hung.has(a) || a - b);
    const shown = this.folds['every'] ? all : all.filter((k) => hung.has(k) || own.has(this.noOf(k)));
    const every = this.button('every', this.folds['every'] ? '거는 장만 보기' : '다른 가구도 보기', () => { this.folds['every'] = !this.folds['every']; this.refold('units'); this.land('every'); });
    return [
      hint('바닥에서 떨어져 벽에 붙었고 다른 가구 위에 얹지 않은 것을 골랐습니다. 아니면 고치세요. 속에 넣을 무게를 빼먹으면 답이 틀립니다: 비워 둘 장에만 0을 넣으세요. 윗판에는 싣지 않는 것으로 봅니다.'),
      h('div', { class: 'nest-fields' },
        this.select('fix', '모든 장의 고정하는 법', [['', ['고르세요']], ...fixes], this.fixOf(kept.fix) ? kept.fix : '', (v) => void this.editKept((q) => { q.fix = v; })),
        this.number('goods', [F(`${uiText('속에 넣을 무게')}(${name})`)], kept.goods.kg, per, MOST.kg, true, (v) => void this.editKept((q) => { q.goods.kg = v; }, 'units')),
        this.select('each', '무게를 넣는 법', each, kept.goods.each ? '1' : '', (v) => void this.editKept((q) => { q.goods.each = !!v; }, 'units'))),
      h('label', { class: 'prow opt' }, tie, h('span', { class: 'name' }, '나란히 닿은 장을 서로 단단히 묶어 달기')),
      ...(shown.length ? shown.map(row) : [hint('벽에 걸린 것으로 보이는 장이 없습니다.')]),
      ...(all.some((k) => !hung.has(k)) ? [h('div', { class: 'file-acts' }, every)] : []),
    ];
  }

  // ───────────────────────── 답 ─────────────────────────

  private redraw(): void {
    const { live } = this;
    if (!live) return;
    const old = document.activeElement as HTMLElement | null;
    const at = old && live.contains(old) ? old.dataset.hang : undefined;
    live.replaceChildren(...this.answered());
    for (const id of ['walls', 'units']) this.refold(id);
    if (at) live.querySelector<HTMLElement>(`[data-hang="${at}"]`)?.focus({ preventScroll: true });
  }
  private answered(): HTMLElement[] {
    const said = h('p', { class: 'cmp-status', role: 'status', ...SKIP }, ...mixNodes(this.busy ? ['고정을 셈하는 중…'] : this.said));
    if (this.failed) return [h('p', { class: 'nest-error', role: 'alert' }, FAILED), said];
    const { got } = this;
    if (!got?.length) return [said];
    const states = got.map(stateOf);
    const n = (s: State): number => states.filter((x) => x === s).length;
    const buys = this.buys();
    const had = this.kept.buy;
    const same = had.length === buys.length && buys.every(([name, k], i) => had[i]![0] === name && had[i]![1] === k);
    return [
      h('p', { class: 'cmp-status', role: 'status', ...SKIP }, ...mixNodes(joinMixed([[`셈한 것 ${fmtCount(got.length)}`], [`모자란 것 ${fmtCount(n('no'))}`], [`값이 빈 것 ${fmtCount(n('lack'))}`], [`보지 않은 것이 있는 것 ${fmtCount(n('blind'))}`]]))),
      this.table(),
      ...this.pictures(SCREEN).map(({ name, lay }) => h('figure', { class: 'put-pic' }, h('figcaption', SKIP, ...mixNodes(name)), h('div', { 'aria-hidden': 'true', html: laySvg(lay) }))),
      hint(KEY),
      h('p', { class: 'hint' }, PROMISE),
      ...(buys.length || had.length ? [
        ...(buys.length ? [h('h4', { class: 'nest-head' }, '드는 고정'), h('ul', { class: 'nest-lots', ...SKIP }, ...buys.map(([name, k]) => h('li', {}, ...mixNodes(mix`${name ? F(name) : put(['이름 없는 고정'])} × ${F(fmtCount(k))}`))))] : []),
        h('div', { class: 'file-acts' }, ...(buys.length ? [this.button('buy', '발주 목록에 넣기', () => this.buy(buys), { disabled: same })] : []), ...(had.length ? [this.button('unbuy', '발주 목록에서 빼기', () => this.buy([]))] : [])),
        ...(had.length && !same ? [h('p', { class: 'hint' }, '발주 목록에 넣은 것이 지금 답과 다릅니다. 다시 넣으세요.')] : []),
      ] : []),
      h('div', { class: 'file-acts' }, this.button('print', '벽마다의 그림과 자리 인쇄', () => this.print()), this.button('dxf', '먹줄용 DXF 저장', () => void this.dxf()), this.button('csv', 'CSV 받기', () => this.csv())),
      said,
    ];
  }
  /** 드는 고정: 이름마다의 수. 모자란 장의 것은 빼고 센다 */
  private buys(): KeptHang['buy'] {
    const by = new Map<string, number>();
    for (const x of this.got ?? []) if (x.fix && x.plan && !x.plan.miss) by.set(x.fix.name, (by.get(x.fix.name) ?? 0) + x.plan.dots.length);
    return [...by];
  }
  private buy(l: KeptHang['buy']): void {
    void this.keep.remember(() => { const k = { ...this.kept, buy: l }; return { hang: someHang(k) ? k : undefined }; }).then(() => { this.host.bought(); this.redraw(); this.land(l.length ? 'unbuy' : 'buy'); });
  }
  private table(): HTMLElement {
    const tbody = h('tbody');
    const td = (m: Mixed): HTMLElement => h('td', SKIP, ...(m.length ? mixNodes(m) : ['–']));
    this.got!.forEach((x, i) => {
      const on = this.open_ === i;
      const b = this.button(`row${i}`, '', () => { this.open_ = on ? -1 : i; this.redraw(); }, { class: 'mini-btn paint-row', 'aria-expanded': String(on) });
      b.append(...mixNodes(this.rigName(x)));
      const state = stateOf(x);
      const odd = state === 'no' ? [this.missText(x)] : state === 'lack' ? [[LACKS[x.lacks[0]!]] as Mixed] : [];
      const alone = this.alone(x);
      tbody.append(h('tr', {}, h('th', { scope: 'row', ...SKIP }, b, ...odd.map((m) => h('span', { class: 'hinge-odd' }, ...mixNodes(m)))), td([STATES[state]]), td([F(this.kgOf(x))]), td(x.lacks.includes('goods') ? [] : [F(this.heavy(x.goods))]), td(this.count(x) ? [F(this.count(x))] : []), td(this.worst(x))));
      // 혼자서는 들지 못하는 장은 편 것과 상관없이 표의 폭으로 보인다
      if (alone.length) tbody.append(h('tr', { class: 'paint-open' }, h('td', { colspan: '6', ...SKIP }, h('div', {}, ...alone.map((m) => h('p', { class: 'hinge-odd' }, ...mixNodes(m)))))));
      if (on) tbody.append(h('tr', { class: 'paint-open' }, h('td', { colspan: '6' }, h('div', {}, this.card(x)))));
    });
    return h('div', {}, h('div', { class: 'sets-table paint-table', role: 'group', tabindex: '0', 'aria-label': '거는 장마다의 답' }, h('table', {}, h('thead', {}, h('tr', {}, ...([0, 2, 3, 4, 6, 8] as const).map((k) => h('th', { scope: 'col' }, HEADS[k])))), tbody)), hint('장의 이름을 누르면 고정마다의 자리와 힘이 나옵니다.'));
  }
  private card(x: Rig): HTMLElement {
    const list = (title: string, l: Mixed[], cls = ''): HTMLElement[] => (l.length ? [h('h4', { class: 'nest-head' }, title), h('ul', { class: `nest-lots ${cls}`.trim(), ...SKIP }, ...l.map((m) => h('li', {}, ...mixNodes(m))))] : []);
    const { plan, wall, fix } = x;
    const floor = this.lay!.floor.z;
    const ref = wall < 0 ? 0 : refOf(this.lay!, wall);
    return h('div', { class: 'hinge-card' },
      ...list('살필 것', [...this.finds(x), ...x.lacks.map((k): Mixed => [LACKS[k]])], 'niche-bad'),
      ...list('셈에 쓴 것', [
        mix`${put(this.wallName(wall))}${wall < 0 ? '' : F(` · ${uiText('기준')}: ${uiText(this.refText(wall))}`)}`,
        ...(fix ? [mix`${put(['고정하는 법'])}: ${put(this.fixName(fix))}`] : []),
        ...(x.shelves ? [[`물건을 놓은 선반과 서랍 ${fmtCount(x.shelves)}곳`] as Mixed] : []),
        ...(x.kg + x.goods > 0 ? [[`닫은 채 무게중심이 벽에서 ${this.long(x.out)}`] as Mixed] : []),
        ...(wall < 0 ? [] : [[`벽에 닿는 아래 끝(장이 넘어가는 축)은 바닥에서 ${this.long(x.foot - floor)}`] as Mixed]),
        ...(plan?.dots.length ? [[`모든 자세에서 하나가 가장 크게 받는 힘: 아래로 ${this.force(plan.force.reduce((m, f) => Math.max(m, f.down), 0))}, 벽에서 뽑는 쪽으로 ${this.force(plan.force.reduce((m, f) => Math.max(m, f.out), 0))}`] as Mixed] : []),
      ]),
      ...list('묶은 장마다', this.parts(x)),
      ...(plan?.dots.length ? [h('div', { class: 'sets-table', role: 'group', tabindex: '0', 'aria-label': '고정마다의 자리' }, h('table', {}, h('thead', {}, h('tr', {}, ...this.heads.map((s) => h('th', { scope: 'col', ...SKIP }, s)))), h('tbody', SKIP, ...plan.dots.map((p, k) => h('tr', {}, ...[fmtCount(k + 1), this.n(p.u - ref), this.n(p.z - floor), this.heft(plan.force[k]!.down), this.heft(plan.force[k]!.out), this.part(plan.share[k]!)].map((s) => h('td', {}, s)))))))] : []),
      ...list('보지 않은 것', x.blinds.map((b) => this.blindText(x, b))),
      h('div', { class: 'file-acts' }, this.button('see', '3D에서 보기', () => { this.host.light(x.units.flatMap((k) => this.model!.units[k]!.ask.own.flatMap((i) => this.model!.aparts[i]!))); this.host.reveal(); })));
  }

  // ───────────────────────── 그림과 내기 ─────────────────────────

  /** 벽마다. whole: 바닥까지(먹줄용 DXF). 아니면 거는 장의 둘레만 크게 */
  private pictures(room: readonly [number, number], whole = false): { name: Mixed; lay: Lay }[] {
    const { lay, got } = this;
    if (!lay || !got) return [];
    const floor = lay.floor.z;
    return [...new Set(got.map((x) => x.wall))].filter((k) => k >= 0).sort((a, b) => a - b).map((k) => {
      const w = lay.walls[k]!;
      const mine = got.filter((x) => x.wall === k);
      const ref = refOf(lay, k);
      const spots = w.spots.map((i) => lay.spots[i]!);
      const hung = new Set(mine.flatMap((x) => x.spots.map((i) => lay.spots[i]!)));
      const end = [...spots.map((s) => s.box.u1), ...(w.real ? [w.span[1]] : [])].reduce((m, v) => Math.max(m, v), -Infinity);
      const top = Math.max(spots.reduce((m, s) => Math.max(m, s.box.z1), floor), w.real ? w.tall[1] : -Infinity);
      const key = this.wallKey(k);
      const things = this.walls!.things.filter((t) => t.wall === key).map(({ ring }) => ring.reduce<Rect>(([a, b, c, e], p) => { const u = p[0] * w.u[0] + p[1] * w.u[1]; return [Math.min(a, u), Math.max(b, u), Math.min(c, p[2]), Math.max(e, p[2])]; }, [Infinity, -Infinity, Infinity, -Infinity]));
      return {
        name: mix`${put(this.wallName(k))} · ${F(`${uiText('기준')}: ${uiText(this.refText(k))}`)}`,
        lay: hangLay({ wall: [ref, end, whole ? floor : mine.reduce((m, x) => Math.min(m, x.box[2]), top) - 150, whole ? top : Math.min(top, mine.reduce((m, x) => Math.max(m, x.box[3]), floor) + 200)], floor, hung: [...hung].map(({ box: b, thing }) => ({ box: [b.u0, b.u1, b.z0, b.z1], text: this.furn.units.length ? String(thing.unit) : '' })), rest: spots.filter((s) => !hung.has(s)).map(({ box: b }): Rect => [b.u0, b.u1, b.z0, b.z1]), things, studs: this.studPlaces(k), dots: mine.flatMap((x) => (x.plan && !x.plan.miss ? x.plan.dots : [])), room, n: this.n }),
      };
    });
  }
  private line(x: Rig): HangLine {
    const say = (m: Mixed): string => mixText(m);
    const { plan, fix, wall } = x;
    const floor = this.lay!.floor.z;
    const ref = wall < 0 ? 0 : refOf(this.lay!, wall);
    const [long, pull] = [this.unitOf('long').per, this.unitOf('pull').per];
    const n = (v: number, d: number): string => num(v, d, this.comma);
    return {
      name: say(this.rigName(x)), wall: say(this.wallName(wall)), state: uiText(STATES[stateOf(x)]), kg: this.kgOf(x), goods: x.lacks.includes('goods') ? '' : this.heavy(x.goods), fix: fix ? say(this.fixName(fix)) : '', worst: say(this.worst(x)), count: this.count(x), at: say(this.places(x)),
      dots: plan?.dots.map((p, k) => [n((p.u - ref) / long, this.inch ? 3 : 1), n((p.z - floor) / long, this.inch ? 3 : 1), n(plan.force[k]!.down / pull, 1), n(plan.force[k]!.out / pull, 1), n(100 * plan.share[k]!, 1)] as const) ?? [],
      finds: [...this.finds(x), ...x.lacks.map((k): Mixed => [LACKS[k]])].map(say), blinds: x.blinds.map((b) => say(this.blindText(x, b))), parts: this.parts(x).map(say),
    };
  }
  /** 고정마다의 표의 머리: 단위까지 */
  private get heads(): string[] {
    const [long, force] = [this.unitOf('long').name, this.unitOf('pull').name];
    return DOTS.map((s, k) => (k ? `${uiText(s)}(${[long, long, force, force, '%'][k - 1]})` : uiText(s)));
  }
  private sheet(): HangSheet {
    const { factor } = this.book;
    return { title: this.d.name, notes: [uiText(PROMISE), uiText(KEY), ...(factor === null ? [] : [mixText([`여유의 배수 ${fmtNum(factor, 2)}`])])], lines: (this.got ?? []).map((x) => this.line(x)), heads: this.heads, pics: this.pictures(ROOM).map(({ name, lay }) => ({ name: mixText(name), svg: laySvg(lay) })) };
  }
  /** 작업 묶음에 넣을 쪽. 넣은 것이 없으면 null */
  async pack(alive: () => boolean): Promise<HTMLElement | null> {
    if (this.empty) return null;
    const ok = await this.ready();
    if (!alive()) return null;
    if (!ok) throw new Error(FAILED);
    return this.got!.length ? h('div', { class: 'print-steps print-checks print-hinges' }, hangPage(this.sheet())) : null;
  }
  /** 설치도에 넣을 표. 넣은 것이 없으면 null */
  async brief(cls: string): Promise<HTMLElement | null> {
    if (this.empty || !(await this.ready())) return null;
    return this.got!.length ? hangTable(this.sheet(), cls) : null;
  }
  private print(): void {
    if (!this.got) return;
    const [w, tall] = PAPERS[loadPaper(this.d.units)]!;
    printPages(h('div', { class: 'print-sheet print-steps print-checks print-hinges', 'aria-hidden': 'true', ...SKIP, translate: 'no' }, h('style', {}, nicheStyle(w, tall)), hangPage(this.sheet())));
  }
  private csv(): void {
    if (!this.got) return;
    const name = nameOf(this.d.name, '-wall-fixings.csv');
    save(hangCsv(this.sheet(), this.comma), name);
    this.done(name, 'csv');
  }
  private async dxf(): Promise<void> {
    const { turn } = this;
    try {
      const { unit } = this.list!;
      const { loops, texts, size, dash } = puttingDxf(this.pictures(DXF_ROOM, true).map(({ name, lay }) => ({ name: mixText(name), lay })), unit === 'in' ? 25.4 : 1);
      const out = await pace(dxfSteps(loops, size, unit, texts, dash), () => turn === this.turn);
      if (out === undefined) return;
      const name = nameOf(this.d.name, '-wall-fixings.dxf');
      downloadBlob(new Blob([out], { type: MESH_MIME.dxf }), name);
      this.done(name, 'dxf');
    } catch (e) {
      console.error(e);
      this.said = ['DXF를 만들지 못했습니다.'];
      this.redraw();
    }
  }
  private done(name: string, format: 'csv' | 'dxf'): void {
    this.host.track(format);
    this.said = [F(name)];
    this.redraw();
  }

  // ───────────────────────── 가구마다 확인 ─────────────────────────

  /** 장마다의 답을 가구마다의 말로 */
  tell(): Told[] {
    const { got, model } = this;
    if (!got || !model) return [];
    return got.flatMap((x, i) => x.units.map((k): Told => {
      const go: Goto = { view: 'hang', key: String(i) };
      const unit: Unit | null = model.units[k]!.unit;
      const one = (text: Mixed): Item => ({ names: [x.units.length > 1 ? this.rigName(x) : ['벽에 건 장']], text, go });
      return { unit, kind: 'hang', n: 1, finds: this.finds(x).map(one), blinds: [...x.lacks.map((q) => one([LACKS[q]])), ...x.blinds.map((b) => one(this.blindText(x, b)))], ...(x.shares.length ? { notes: this.parts(x) } : {}) };
    }));
  }
  /** 그 장을 펴고 초점을 둔다 */
  goTo(key: string): void {
    const i = Number(key);
    if (this.got?.[i]) { this.open_ = i; this.redraw(); }
    const el = this.body?.querySelector<HTMLElement>(`[data-hang="row${i}"]`);
    el?.focus({ preventScroll: true });
    el?.scrollIntoView?.({ block: 'center' });
  }

  render(el: HTMLElement): void {
    if (!this.list) return;
    this.book = loadHangs(safeStorage());
    this.bad.clear();
    this.live = h('div', { class: 'paint-live' });
    this.body = h('div', { class: 'nest hinges hangs' },
      hint('벽에 거는 장마다 장과 속에 넣을 물건의 무게로, 고정 하나가 아래로 끌리고 벽에서 뽑히는 힘을 셈합니다. 쓰는 철물의 값과 벽 속의 각재를 넣으면 드는 개수와, 벽에 칠 먹줄의 자리를 냅니다.'),
      this.fold('fixes', '고정하는 법의 표', true, () => this.fixesForm()),
      this.fold('walls', '벽 속의 각재', true, () => this.wallsForm()),
      this.fold('units', '거는 장과 속에 넣을 무게', true, () => this.unitsForm()),
      h('p', { class: 'nest-error', id: 'hang-error', role: 'alert', hidden: true, ...SKIP }),
      ...(this.lost ? [hint('적은 것을 이 브라우저에 기억하지 못했습니다. 이 창에서만 씁니다.')] : []),
      this.live,
      hint(HOW));
    el.append(groupSection('벽에 다는 장의 고정', this.body));
    this.live.replaceChildren(...this.answered());
    if (this.opened && !this.got && !this.busy && !this.failed) void this.run();
  }
}
