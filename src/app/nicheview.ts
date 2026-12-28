/**
 * 630차: 「판 부품」 탭의 「가전이 들어갈 자리」(누를 때 받는 조각) — 설명서에서 옮긴 가전의 치수를 칸에 놓아, 들어가는지와 남는 틈, 모자라면 무엇이 얼마나 막는지, 문이 열리는 각, 바람 구멍, 바닥판의 처짐을 말한다. 셈은 nichejob.ts, 그림과 종이는 nichepaper.ts, 기억은 nichestore.ts다.
 * 전에는 칸을 장마다 재어 설명서와 견주었다. 2 mm가 모자란 것을 다 짠 뒤에 아는 일이 있었다.
 *
 * - 가전의 표는 비어 있다. 앱은 제품의 치수를 짐작하지도 넣어 두지도 않는다. CSV로 주고받는다
 * - 칸은 앱이 찾은 것에서 고르거나, 파일에 그린 가전을 3D에서 골라 그 둘레를 본다
 * - 넣지 않은 값은 「보지 않음」이다. 하나라도 있으면 들어간다고만 하고 괜찮다고 하지 않는다
 * - 「현장 벽에 맞추기」에 넣은 옆벽과 뒤벽, 필러, 콘센트도 함께 본다. 크기를 바꾸거나 벽에 맞춘 가구에서는 그 가구의 칸에서 다시 본다
 * - 밀도와 탄성 계수는 「만들기 전 점검」과 같은 것이다(loadstore.ts). 모형 파일은 고치지 않는다
 */
import { Sight, type Solid } from '../convert/clash';
import { readTable, Unread } from '../convert/tableread';
import type { V3 } from '../convert/remesh';
import { FACES, type Face } from '../convert/roomy';
import { pace } from './apartmesh';
import { safeStorage } from './backdrop';
import { sagAll } from './bearjob';
import { heavyUnits, LB, type Model, modelFor, partsName, settled } from './checkjob';
import type { SkpDoc } from './doc';
import { h } from './dom';
import { printPages } from './exporter';
import { fileText as F, joinMixed, mix, type Mixed } from './filetext';
import { fmtCount, fmtNum } from './format';
import { type FurnView, type Unit } from './furnview';
import type { GoodsView } from './goodsview';
import { mixNodes, mixText, uiText } from './i18n';
import { pickSkp } from './infotab';
import { loadHeavy } from './loadstore';
import { readPrice } from './money';
import { lotMark } from './neststore';
import { type Around, type Blind, type Found, type Niche, nicheAround, nichesOf, type Placed, placeIn, seatIn, stateOf, type State, toModel, VENT } from './nichejob';
import { nicheCsv, type NicheLine, nichePage, nicheStyle, nicheTable, openQuad, picture, placeSvgs } from './nichepaper';
import { type Appliance, blankOne, editNiches, type KeptNiche, loadNiches, MOST, mostOf, type N, type NicheBook, type Plug, PLUGS, type Size, SIZES, type Swing, SWINGS, ZERO } from './nichestore';
import { type Overlay, screenSegment, svgEl } from './overlay';
import { groupSection, hint } from './panel';
import { loadPaper } from './paperstore';
import { nameOf, num, save, table, text } from './partscsv';
import { put } from './platetext';
import { PAPERS } from './printscale';
import type { PlateList } from './protocol';
import type { Goto, Item, Told } from './surveyjob';
import { usesDecimalComma } from './units';

/** 재어 넣은 벽들과 그 이름 */
export type Walls = Around & { names: Mixed[] };
export interface NicheHost {
  goods(): Promise<GoodsView | null>;
  /** 재어 넣은 벽들(이 모형의 자리). 멈췄으면 null */
  walls(alive: () => boolean): Promise<Walls | null>;
  /** 3D에서 고른 것에 든 부품들(aparts의 번호) */
  picked(): number[];
  overlay(): Overlay | null;
  /** 그 부품들을 3D에서 강조한다 */
  light(own: number[]): void;
  reveal(): void;
  /** 결이 짧은 쪽을 따라가는 줄인가 */
  crossed(row: number): boolean;
  track(format: 'csv'): void;
  /** 답을 새로 냈다 */
  fresh?(): void;
}
const SKIP = { 'data-i18n-skip': '' };
const FAILED = '칸을 살피지 못했습니다.';
/** 칸의 이름. 뒤에 단위가 붙는다 */
const LABEL: Readonly<Record<Size, string>> = {
  w: '몸의 폭', h: '몸의 높이', d: '몸의 깊이(문은 빼고)', kg: '무게', rw: '넣을 자리의 폭', rh: '넣을 자리의 높이', rd: '넣을 자리의 깊이', side: '양옆에 저마다 띄울 거리', top: '위에 띄울 거리', back: '뒤에 띄울 거리',
  thick: '문이 앞으로 나오는 두께(손잡이까지)', face: '몸보다 넓은 앞판의 폭', deg: '문이 열려야 하는 각', out: '문이 열리며 옆으로 더 나오는 거리', vtop: '위의 바람 구멍', vlow: '아래의 바람 구멍', vback: '뒤의 바람 구멍',
};
const GROUPS: readonly (readonly [string, readonly Size[]])[] = [['몸', ['w', 'h', 'd', 'kg']], ['설명서의 「넣을 자리」', ['rw', 'rh', 'rd', 'side', 'top', 'back']], ['가전의 문', ['thick', 'face', 'deg', 'out']], ['바람과 콘센트', ['vtop', 'vlow', 'vback']]];
const SWING: Readonly<Record<Swing, string>> = { '': '고르세요', none: '문이 없음', left: '왼쪽 경첩으로', right: '오른쪽 경첩으로', both: '가운데서 양쪽으로', down: '아래로 내려서' };
const PLUG: Readonly<Record<Plug, string>> = { '': '고르세요', any: '어디에 있어도 됨', aside: '몸 뒤에 있으면 안 됨' };
const STATES: Readonly<Record<State, string>> = { no: '맞지 않음', blind: '들어감. 보지 않은 것이 있음', ok: '들어가고 살필 것 없음' };
const BLINDS: Readonly<Record<Blind, string>> = {
  w: '몸의 폭을 넣지 않음', h: '몸의 높이를 넣지 않음', d: '몸의 깊이를 넣지 않음', side: '옆에 띄울 거리도 자리의 폭도 넣지 않아, 몸이 들어가는지만 봄', top: '위에 띄울 거리도 자리의 높이도 넣지 않아, 몸이 들어가는지만 봄', back: '뒤에 띄울 거리도 자리의 깊이도 넣지 않아, 몸이 들어가는지만 봄',
  thick: '문의 두께를 넣지 않아 문이 닿는지 보지 않음', swing: '문을 여는 쪽을 고르지 않아 열리는지 보지 않음', deg: '문이 열려야 하는 각을 넣지 않아 열리는지 보지 않음', vtop: '위의 바람 구멍의 넓이를 넣지 않음', vlow: '아래의 바람 구멍의 넓이를 넣지 않음', vback: '뒤의 바람 구멍의 넓이를 넣지 않음',
  plug: '콘센트를 둘 데를 고르지 않음', outlet: '「현장 벽에 맞추기」에 콘센트의 자리를 넣지 않아 몸 뒤에 있는지 보지 않음', kg: '무게를 넣지 않아 바닥판을 보지 않음', stiff: '바닥판의 탄성 계수를 넣지 않았거나 받치는 판을 셈하지 못해 처짐을 보지 않음', least: '봐주는 처짐을 넣지 않아 바닥판이 넘는지 보지 않음',
  cover: '칸을 덮은 가구의 문은 떼고 넣는 것으로 봄. 가전의 문과 함께 열리는지는 보지 않음', open: '뒤가 트였고 벽을 재지 않아 뒤에 얼마나 비는지 모름', ground: '바닥에 놓는 칸이라 아래의 바람 구멍은 보지 않음',
};
const LEAF = { left: '왼쪽 경첩의 문', right: '오른쪽 경첩의 문', down: '아래로 여는 문' } as const;
const FACE: Readonly<Record<Face, string>> = { left: '왼쪽', right: '오른쪽', low: '아래', top: '위', back: '뒤' };
const PROMISE = '넣은 값과 모형으로 셈한 것이고 안전하다고 보증하지 않습니다. 사기 전에 그 제품의 설명서와 현장에서 확인하세요.';
const KEY = '가는 선은 판의 단면, 갈색 점선은 비어 있는 자리, 푸른 네모는 가전의 몸, 짙은 네모는 닫은 문, 푸른 점선은 연 문입니다. 수는 몸에서 막는 것까지의 틈이고, 음수는 모자란 만큼입니다.';

export class NicheView {
  private list: PlateList | null = null;
  private turn = 0;
  private opened = false;
  private busy = false;
  private failed = false;
  private model: Model | null = null;
  private walls: Walls | null = null;
  private cells: Niche[] | null = null;
  /** 넣을 곳마다의 답. 칸을 찾지 못했거나 가전을 고르지 않았으면 null */
  private got: (Placed | null)[] | null = null;
  private seats: (Niche | null)[] = [];
  private book: NicheBook = loadNiches(safeStorage());
  private lost = false;
  private readonly bad = new Map<string, string>();
  private readonly folds: Record<string, boolean> = {};
  private open_ = -1;
  private said: Mixed = [];
  private live: HTMLElement | null = null;
  private body: HTMLElement | null = null;
  private waits: (() => void)[] = [];

  constructor(private readonly host: NicheHost, private readonly d: SkpDoc, private readonly furn: FurnView, /** 넣을 곳을 기억하는 곳: 고친 가구에서도 처음 모형의 것 하나다 */ private readonly keep: FurnView = furn) {}

  set(list: PlateList | null): void {
    this.list = list;
    this.clear();
  }
  private clear(): void {
    this.turn++;
    [this.model, this.walls, this.cells, this.got, this.seats, this.busy, this.failed, this.said] = [null, null, null, null, [], false, false, []];
    this.ghost(null);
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
    this.ghost(null);
  }
  /** 셈에 든 것들의 글 */
  private made = '';
  private fitted = '';
  private inputs(): string {
    const store = safeStorage();
    return JSON.stringify([...(['e', 'x', 'd'] as const).map((k) => [...loadHeavy(store, k)]), loadNiches(store), this.kept, this.keep.kept?.fit, this.furn.kept?.ways]);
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
  /** 넣을 곳을 정하지 않았다 */
  get empty(): boolean {
    return !this.kept.length;
  }

  // ───────────────────────── 셈 ─────────────────────────

  private idle(): void {
    for (const ok of this.waits.splice(0)) ok();
  }
  private get kept(): KeptNiche[] {
    return structuredClone(this.keep.kept?.niches ?? []);
  }
  private itemOf(mark: string): Appliance | null {
    return mark ? (this.book.items.find((x) => lotMark(x.name) === mark) ?? null) : null;
  }
  private async run(): Promise<void> {
    const turn = ++this.turn;
    const alive = (): boolean => turn === this.turn;
    const { list, d, furn } = this;
    if (!list) return this.idle();
    [this.busy, this.failed] = [true, false];
    const made = this.inputs();
    this.book = loadNiches(safeStorage());
    this.redraw();
    try {
      if (!(await furn.ready()) || !(await this.keep.ready())) throw new Error('가구를 나누지 못함');
      const goods = await this.host.goods();
      const counted = !!(await goods?.ready());
      if (!alive()) return;
      this.model ??= await modelFor(d, list, furn, counted ? goods!.items() : [], alive);
      const { model } = this;
      if (!alive() || !model) return;
      const fitted = JSON.stringify([this.keep.kept?.fit, this.keep.kept?.install]);
      if (!this.walls || this.fitted !== fitted) {
        const walls = await this.host.walls(alive);
        if (!alive()) return;
        [this.walls, this.fitted, this.cells] = [walls ?? { solids: [], names: [], outlets: [] }, fitted, null];
      }
      const { walls } = this;
      this.cells ??= (await pace(nichesOf(model, walls), alive)) ?? null;
      if (!alive() || !this.cells) return;
      const ways = new Map(furn.kept?.ways);
      const now = settled(model, (key) => ways.get(key) ?? '').model;
      const seats: (Niche | null)[] = [];
      const got: (Placed | null)[] = [];
      for (const { item, at } of this.kept) {
        const niche = at.own ? ((await pace(this.drawn(at.own), alive)) ?? null) : seatIn(this.cells, at, model);
        if (!alive()) return;
        seats.push(niche);
        const one = this.itemOf(item);
        got.push(niche && one ? ((await pace(placeIn(now, walls, niche, one, { way: (key) => ways.get(key) ?? '', sag: (k, unit, kg) => this.sagOf(k, unit, kg) }), alive)) ?? null) : null);
        if (!alive()) return;
      }
      [this.seats, this.got, this.made] = [seats, got, made];
    } catch (e) {
      console.error(e);
      if (alive()) this.failed = true;
    }
    if (!alive()) return;
    this.busy = false;
    this.redraw();
    this.ghost(this.open_ >= 0 ? (this.got?.[this.open_] ?? null) : null);
    this.idle();
    this.host.fresh?.();
  }
  /** 파일에 그린 가전의 둘레. 그 부품들을 찾지 못하면 null */
  private *drawn(marks: string[]): Generator<void, Niche | null> {
    const model = this.model!;
    const want = new Set(marks);
    const own = model.aparts.flatMap((l, k) => (l.some((i) => want.has(this.furn.markOf(i))) ? [k] : []));
    return own.length ? yield* nicheAround(model, this.walls!, own, marks) : null;
  }
  /** 판 하나에 무게를 놓았을 때의 처짐(「만들기 전 점검」과 같은 셈) */
  private *sagOf(k: number, unit: number, kg: number): Generator<void, { mm: number; ratio: number | null } | 'stiff'> {
    const model = this.model!;
    const store = safeStorage();
    const i = model.aparts[k]![0]!;
    const of = model.units.findIndex((u) => u.ask.own.includes(k));
    const l = yield* sagAll({ ...model, units: [model.units[of < 0 ? unit : of]!] }, this.list!, this.furn, { e: loadHeavy(store, 'e'), x: loadHeavy(store, 'x'), d: loadHeavy(store), iron: () => null, own: (j) => (j === i ? kg : null), crossed: (row) => this.host.crossed(row) }, { load: null, least: this.book.least, creep: 1, fixed: false, pull: null, push: null, high: null, sizes: [], steps: [1, 10] });
    const x = l.find((s) => s.k === k);
    return !x || x.lack ? 'stiff' : { mm: x.sag, ratio: x.ratio };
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
  private unitOf(k: Size): { per: number; name: string } {
    if (k === 'deg') return { per: 1, name: '°' };
    if (k === 'kg') return this.inch ? { per: LB, name: 'lb' } : { per: 1, name: 'kg' };
    if (k[0] === 'v') return this.inch ? { per: 6.4516, name: 'in²' } : { per: 1, name: 'cm²' };
    return this.inch ? { per: 25.4, name: 'in' } : { per: 1, name: 'mm' };
  }
  private readonly n = (mm: number): string => fmtNum(mm / this.unitOf('w').per, this.inch ? 3 : 1);
  private long(mm: number): string {
    return `${this.n(mm)} ${this.unitOf('w').name}`;
  }
  private area(cm: number): string {
    const { per, name } = this.unitOf('vtop');
    return `${fmtNum(cm / per, 1)} ${name}`;
  }
  private size(l: readonly number[]): string {
    return `${l.map((v) => this.n(v)).join(' × ')} ${this.unitOf('w').name}`;
  }
  private nameOfItem(x: Appliance, k: number): Mixed {
    return x.name ? [F(x.name)] : [`이름 없는 가전 ${fmtCount(k + 1)}`];
  }
  /** 막는 것의 이름 */
  private solid(k: number): Mixed {
    const model = this.model!;
    if (k >= model.solids.length) return this.walls!.names[k - model.solids.length] ?? ['벽'];
    return model.irons.get(k) ?? partsName(model, this.list!, this.furn, [k]);
  }
  private solids(l: readonly number[]): Mixed {
    return joinMixed([...new Map(l.map((k) => { const m = this.solid(k); return [mixText(m), m]; })).values()], ', ');
  }
  private unitName(k: number): Mixed {
    const no = this.model!.units[k]!.unit?.no;
    return no ? [`가구 ${fmtCount(no)}`] : ['가구'];
  }
  /** 폭 × 높이 × 깊이. 막은 것이 없는 쪽은 길이 대신 트였다고 적는다 */
  private room({ room: { lo, hi, by }, front }: Pick<Niche, 'room' | 'front'>): string {
    const one = (mm: number, ...f: readonly Face[]): string => (f.some((k) => by[k] === null) ? uiText('트임') : this.n(mm));
    return `${[one(hi[0] - lo[0], 'left', 'right'), one(hi[2] - lo[2], 'top'), one(hi[1] - front, 'back')].join(' × ')} ${this.unitOf('w').name}`;
  }
  /** 칸의 이름: 어느 가구의 몇째인가 */
  private nicheName(n: Niche): Mixed {
    if (n.at.own) return mix`${put(this.unitName(n.unit))}: 그린 가전의 둘레`;
    if (n.other !== undefined) return mix`두 가구의 사이: ${put(this.unitName(n.unit))}, ${put(this.unitName(n.other))}`;
    const mine = this.cells!.filter((x) => x.unit === n.unit && x.other === undefined);
    return mix`${put(this.unitName(n.unit))}: ${put([`칸 ${fmtCount(mine.indexOf(n) + 1)}`])}`;
  }
  /** 살필 것 하나의 말. brief: 표의 한 칸에 적을 첫 마디만 */
  private findText(f: Found, brief = false): Mixed {
    const all = (l: Mixed[]): Mixed => joinMixed(brief ? l.slice(0, 1) : l);
    const to = f.to.length ? this.solids(f.to) : [];
    const lack = (what: string): Mixed => all([[what], mix`필요한 길이 ${F(this.long(f.of!))}`, ...(f.to.length ? [mix`막는 것: ${put(to)}`] : []), ...(f.without === undefined ? [] : [f.without < 0.05 ? mix`${put(this.solid(f.to[0]!))}: 이것을 치우면 들어감` : mix`${put(this.solid(f.to[0]!))}: 이것을 치워도 ${F(this.long(f.without))} 모자람`])]);
    switch (f.what) {
      case 'width': return lack(`폭이 ${this.long(f.by)} 모자람`);
      case 'high': return lack(`높이가 ${this.long(f.by)} 모자람`);
      case 'deep': return lack(`깊이가 ${this.long(f.by)} 모자람`);
      case 'path': return all([[`칸의 앞이 ${this.long(Math.max(0, f.by))}만 비어 곧게 밀어 넣지 못함`], mix`막는 것: ${put(to)}`]);
      case 'shut': return mix`닫은 문이 겹치는 것: ${put(to)}`;
      case 'swing': return all([[`문이 ${fmtNum(f.by, 1)}°까지만 열림(넣은 각 ${fmtNum(f.of!, 0)}°)`], mix`닿는 것: ${put(to)}`]);
      case 'beside': { const who = partsName(this.model!, this.list!, this.furn, f.own!); return f.drawer ? mix`${put(who)}: 서랍이 ${F(this.long(f.by))} 나왔을 때 이 가전에 닿음` : all([mix`${put(who)}: 문이 ${F(`${fmtNum(f.by, 1)}°`)} 열렸을 때 이 가전에 닿음`, ...(f.guess ? [['경첩을 찾지 못해 그쪽으로도 열어 봄'] as Mixed] : [])]); }
      case 'vent': return all([[f.face === 'top' ? '위의 바람 구멍이 모자람' : f.face === 'low' ? '아래의 바람 구멍이 모자람' : '뒤의 바람 구멍이 모자람'], [`뚫린 넓이 ${this.area(f.of! - f.by)}`], [`넣은 값 ${this.area(f.of!)}`]]);
      case 'plug': return ['콘센트가 몸의 뒤에 있음'];
      case 'sag': return mix`${put(to)}: 가전을 놓으면 ${F(this.long(f.by))} 처져 봐주는 처짐을 넘음`;
      case 'lip': return mix`앞의 턱 ${F(this.long(f.by))}: ${put(to)}. 그 위로 넣어야 하고 몸이 바닥판에서 그만큼 뜸`;
      case 'perch': return [`받치는 판보다 뒤로 ${this.long(f.by)} 나감`];
      default: return ['넣을 자리의 크기가 몸보다 작음: 표의 값을 다시 보세요'];
    }
  }
  private gapText(x: Placed): Mixed {
    if (!x.gaps) return [];
    return joinMixed(([['left', '왼쪽'], ['right', '오른쪽'], ['top', '위'], ['back', '뒤']] as const).map(([f, name]) => (x.gaps![f] === null ? [`${uiText(name)} ${uiText('트임')}`].map((s) => F(s)) : [F(`${uiText(name)} ${this.n(x.gaps![f]!)}`)])), ', ').concat([` ${this.unitOf('w').name}`]);
  }
  /** 잰 것들 */
  /** 잰 것. rest: 표의 칸에 이미 적은 칸과 필요한 자리, 틈을 뺀 나머지 */
  private details(x: Placed, rest = false): Mixed[] {
    return [
      ...(rest ? [] : [mix`칸(폭 × 높이 × 깊이, 가장 좁은 데) ${F(this.room(x.niche))}`]),
      mix`칸을 막은 것: ${put(joinMixed(FACES.map((f) => mix`${F(uiText(FACE[f]))} ${put(x.niche.room.by[f] === null ? (f === 'low' && x.niche.ground ? ['방의 바닥'] : ['트임']) : this.solid(x.niche.room.by[f]!))}`), ', '))}`,
      ...(x.need && !rest ? [mix`필요한 자리 ${F(this.size([x.need[0], x.need[2], x.need[1]]))}`] : []),
      ...(x.gaps && !rest ? [mix`남는 틈: ${put(this.gapText(x))}`] : []),
      ...x.swing.map((s): Mixed => [`${uiText(LEAF[s.side])}: ${fmtNum(s.deg, 1)}°`].map((q) => F(q))),
      ...x.vents.map((v): Mixed => [v.face === 'top' ? `위의 뚫린 넓이 ${this.area(v.open)}` : v.face === 'low' ? `아래의 뚫린 넓이 ${this.area(v.open)}` : `뒤의 뚫린 넓이 ${this.area(v.open)}`]),
      ...(x.sag ? [[`바닥판의 처짐 ${this.long(x.sag.mm)}`]] : []),
    ];
  }

  // ───────────────────────── 고치기 ─────────────────────────

  private editBook(f: (b: NicheBook) => void, again = ''): void {
    this.lost = !editNiches(safeStorage(), f);
    this.book = loadNiches(safeStorage());
    this.said = [];
    if (again) this.refold(again);
    this.refold('seats');
    void this.run();
  }
  private async editKept(f: (k: KeptNiche[]) => void): Promise<void> {
    const k = this.kept;
    f(k);
    this.said = [];
    await this.keep.remember(() => ({ niches: k.length ? k : undefined }));
    this.refold('seats');
    void this.run();
  }
  private button(key: string, name: string, run: () => void, more: Record<string, string | boolean | undefined> = {}): HTMLButtonElement {
    const b = h('button', { class: 'mini-btn', type: 'button', 'data-niche': key, ...more }, name);
    b.addEventListener('click', run);
    return b;
  }
  private number(key: string, name: Mixed, value: N, per: number, most: number, zero: boolean, set: (v: N) => void): HTMLElement {
    const x = h('input', { type: 'text', inputmode: 'decimal', class: 'nest-input', 'data-niche': key, maxlength: '12', autocomplete: 'off', spellcheck: 'false' });
    x.value = value === null ? '' : num(value / per, this.inch ? 4 : 2, this.comma);
    x.addEventListener('change', () => {
      const typed = x.value.trim();
      const got = typed ? readPrice(typed, this.comma) : null;
      const v = got === null ? null : Number(got) * per;
      const why = typed && (v === null || (zero ? v < 0 : v <= 0)) ? (zero ? '값을 읽지 못했습니다. 0이나 0보다 큰 수를 넣으세요.' : '값을 읽지 못했습니다. 0보다 큰 수를 넣으세요.') : v !== null && v > most ? `${fmtCount(Math.floor(most / per))}보다 크지 않은 수를 넣으세요.` : '';
      if (why) this.bad.set(key, why); else this.bad.delete(key);
      if (why) { x.setAttribute('aria-invalid', 'true'); x.setAttribute('aria-describedby', 'niche-error'); } else for (const a of ['aria-invalid', 'aria-describedby']) x.removeAttribute(a);
      this.tellBad();
      if (!why) set(v);
    });
    return h('label', { class: 'nest-field' }, h('span', SKIP, ...mixNodes(name)), x);
  }
  private tellBad(): void {
    const error = this.body?.querySelector<HTMLElement>('#niche-error');
    const [first] = this.bad.values();
    if (error) { error.hidden = !first; error.textContent = first ? uiText(first) : ''; }
  }
  private select(key: string, name: string, options: readonly (readonly [string, Mixed])[], value: string, set: (v: string) => void): HTMLElement {
    const x = h('select', { class: 'nest-input', 'data-niche': key, ...SKIP }, ...options.map(([v, m]) => h('option', { value: v }, mixText(m))));
    x.value = value;
    x.addEventListener('change', () => set(x.value));
    return h('label', { class: 'nest-field' }, h('span', {}, name), x);
  }
  private readonly fills = new Map<string, () => (Node | string)[]>();
  private fold(id: string, title: string, open: boolean, fill: () => (Node | string)[]): HTMLElement {
    this.fills.set(id, fill);
    const el = h('details', { class: 'nest-turns', open: this.folds[id] ?? open }, h('summary', { 'data-niche': `fold-${id}` }, title), h('div', { 'data-niche-part': id }, ...fill()));
    el.addEventListener('toggle', () => { this.folds[id] = el.open; });
    return el;
  }
  /** 묶음 하나만 다시 그리고, 앞의 칸으로 돌아간다 */
  private refold(id: string): void {
    const el = this.body?.querySelector<HTMLElement>(`[data-niche-part="${id}"]`);
    if (!el) return;
    const old = document.activeElement as HTMLElement | null;
    const at = old && el.contains(old) ? old.dataset.niche : undefined;
    el.replaceChildren(...this.fills.get(id)!());
    if (at) (el.querySelector<HTMLElement>(`[data-niche="${at}"]`) ?? el.querySelector<HTMLElement>('button'))?.focus({ preventScroll: true });
  }
  private land(key: string): void {
    this.body?.querySelector<HTMLElement>(`[data-niche="${key}"]`)?.focus({ preventScroll: true });
  }
  private label(k: Size): string {
    return `${uiText(LABEL[k])}(${this.unitOf(k).name})`;
  }
  /** 가전 하나의 칸들 */
  private itemForm(x: Appliance, i: number): HTMLElement {
    const id = `item-${i}`;
    const edit = (f: (q: Appliance) => void): void => this.editBook((b) => f(b.items[i]!));
    const name = h('input', { type: 'text', class: 'nest-input', 'data-niche': `${id}-name`, maxlength: String(MOST.name), autocomplete: 'off', spellcheck: 'false' });
    name.value = x.name;
    name.addEventListener('change', () => {
      const was = lotMark(x.name);
      const now = this.freeName(name.value.trim(), i);
      name.value = now;
      edit((q) => { q.name = now; });
      if (this.kept.some((s) => s.item === was)) void this.editKept((l) => { for (const s of l) if (s.item === was) s.item = lotMark(now); });
      this.retitle(i);
    });
    const field = (k: Size): HTMLElement => this.number(`${id}-${k}`, [F(this.label(k))], x[k], this.unitOf(k).per, mostOf(k), ZERO.has(k), (v) => edit((q) => { q[k] = v; }));
    const el = h('details', { class: 'nest-turns niche-item', open: this.folds[id] ?? this.book.items.length < 2 }, h('summary', { 'data-niche': `fold-${id}`, ...SKIP }, ...mixNodes(this.title(x, i))),
      h('div', { class: 'nest-fields' }, h('label', { class: 'nest-field' }, h('span', {}, '가전의 이름'), name)),
      ...GROUPS.map(([title, keys]) => h('fieldset', { class: 'nest-lot' }, h('legend', {}, title), h('div', { class: 'nest-fields' }, ...keys.map(field),
        ...(title === '가전의 문' ? [this.select(`${id}-swing`, '문을 여는 쪽', SWINGS.map((s) => [s, [SWING[s]]]), x.swing, (v) => edit((q) => { q.swing = v as Swing; }))] : []),
        ...(title === '바람과 콘센트' ? [this.select(`${id}-plug`, '콘센트를 둘 데', PLUGS.map((s) => [s, [PLUG[s]]]), x.plug, (v) => edit((q) => { q.plug = v as Plug; }))] : [])))),
      h('div', { class: 'file-acts' }, this.button(`${id}-del`, '이 가전 빼기', () => { for (const k of [...this.bad.keys()]) if (k.startsWith('item-')) this.bad.delete(k); this.tellBad(); this.editBook((b) => { b.items.splice(i, 1); }, 'items'); this.land('item-add'); })));
    el.addEventListener('toggle', () => { this.folds[id] = el.open; });
    return el;
  }
  /** 넣을 곳은 가전을 이름으로 부른다: 같은 이름이 둘이면 뒤의 것에 번호를 붙인다 */
  private freeName(name: string, i: number, items: readonly Appliance[] = this.book.items): string {
    const taken = new Set(items.flatMap((x, k) => (k === i ? [] : [x.name])));
    let out = name;
    for (let k = 2; taken.has(out); k++) out = `${name.slice(0, MOST.name - 5)} (${k})`.trim();
    return out;
  }
  private title(x: Appliance, i: number): Mixed {
    const size = [x.w, x.h, x.d];
    return joinMixed([this.nameOfItem(x, i), ...(size.every((v) => v !== null) ? [[F(this.size(size as number[]))]] : [['몸의 크기를 다 넣지 않음'] as Mixed])]);
  }
  private retitle(i: number): void {
    const x = this.book.items[i];
    if (x) this.body?.querySelector(`[data-niche="fold-item-${i}"]`)?.replaceChildren(...mixNodes(this.title(x, i)));
  }
  private itemsForm(): (Node | string)[] {
    const { items } = this.book;
    return [
      hint('쓰려는 제품의 설명서에서 옮기세요. 앱은 제품의 크기를 넣어 두지 않습니다. 넣을 자리의 크기가 적혀 있으면 그것을 넣고, 없으면 몸의 크기와 띄울 거리를 넣습니다. 넣지 않은 칸은 보지 않았다고 말합니다.'),
      ...items.map((x, i) => this.itemForm(x, i)),
      h('div', { class: 'file-acts' },
        this.button('item-add', '가전 하나 더하기', () => { const i = this.book.items.length; this.folds[`item-${i}`] = true; const name = this.freeName('', i); this.editBook((b) => { b.items.push(blankOne(name)); }, 'items'); this.land(`item-${i}-name`); }),
        this.button('load', 'CSV 열기…', () => pickSkp(this.body!.querySelector<HTMLElement>('[data-niche="load"]')!, (f) => void this.load(f), '.csv,.xlsx,text/csv')),
        this.button('table', '가전의 표를 CSV로 받기', () => this.saveTable())),
      this.number('least', ['바닥판의 처짐을 폭의 몇 분의 1까지 봐주나'], this.book.least, 1, MOST.least, false, (v) => this.editBook((b) => { b.least = v; })),
    ];
  }
  /** 넣을 곳마다: 가전과 칸 */
  private seatsForm(): (Node | string)[] {
    const { cells, kept } = this;
    const { items } = this.book;
    if (!cells) return [hint(this.failed ? FAILED : '빈 칸을 찾는 중…')];
    const things: [string, Mixed][] = items.map((x, i) => [lotMark(x.name), this.nameOfItem(x, i)]);
    return [
      hint('칸은 판으로 두른 빈 데와, 나란히 선 두 가구의 사이입니다. 폭과 높이, 깊이는 가장 좁은 데의 것입니다. 파일에 가전을 그렸으면 3D에서 그것을 고르고 「3D에서 고른 가전의 둘레 더하기」를 누르세요.'),
      ...(cells.length ? [] : [hint('빈 칸을 찾지 못했습니다. 가전을 그린 파일이면 3D에서 고르세요.')]),
      ...kept.map((k, i) => {
        const niche = this.seats[i] ?? null;
        const at = niche ? (niche.at.own ? 'own' : String(cells.indexOf(niche))) : '';
        return h('fieldset', { class: 'nest-lot' }, h('legend', SKIP, `${uiText('넣을 곳')} ${fmtCount(i + 1)}`), h('div', { class: 'nest-fields' },
          this.select(`seat-${i}-item`, '넣을 가전', [['', ['고르세요']], ...things], this.itemOf(k.item) ? k.item : '', (v) => void this.editKept((l) => { l[i]!.item = v; })),
          this.select(`seat-${i}-at`, '칸', [...(at === '' ? [['', ['고르세요']] as [string, Mixed]] : []), ...(k.at.own ? [['own', niche ? joinMixed([this.nicheName(niche), [F(this.room(niche))]]) : ['그린 가전을 찾지 못함']] as [string, Mixed]] : []), ...cells.map((n, j): [string, Mixed] => [String(j), joinMixed([this.nicheName(n), [F(this.room(n))]])])], at, (v) => { const n = v === '' || v === 'own' ? null : cells[Number(v)]; if (n) void this.editKept((l) => { l[i]!.at = { ...n.at }; }); })),
          h('div', { class: 'file-acts' }, this.button(`seat-${i}-del`, '빼기', () => { this.open_ = -1; void this.editKept((l) => { l.splice(i, 1); }).then(() => this.land('seat-add')); }, { 'aria-label': `${uiText('넣을 곳')} ${fmtCount(i + 1)}: ${uiText('빼기')}`, 'data-i18n-keep': 'aria-label' })));
      }),
      h('div', { class: 'file-acts' },
        this.button('seat-add', '넣을 곳 하나 더하기', () => {
          const used = new Set(this.seats);
          // 뒤가 막힌 칸 가운데 앞에서 본 넓이가 큰 것부터
          const wide = ({ room: { lo, hi, by } }: Niche): number => (hi[0] - lo[0]) * (hi[2] - lo[2]) * (by.back === null ? 1e-3 : 1);
          const free = cells.filter((n) => !used.has(n)).reduce<Niche | null>((m, n) => (!m || wide(n) > wide(m) ? n : m), null) ?? cells[0];
          if (free) void this.editKept((l) => { l.push({ item: things[0]?.[0] ?? '', at: { ...free.at } }); }).then(() => this.land(`seat-${this.kept.length - 1}-item`));
        }, { disabled: !cells.length }),
        this.button('seat-pick', '3D에서 고른 가전의 둘레 더하기', () => void this.pick())),
    ];
  }
  /** 3D에서 고른 것: 판 하나면 그 판이 두른 칸, 아니면 그린 가전 */
  private async pick(): Promise<void> {
    const own = this.host.picked();
    const { model, cells } = this;
    if (!own.length || !model || !cells) { this.said = ['3D에서 그린 가전이나 칸을 두른 판을 먼저 고르세요.']; return this.redraw(); }
    const ks = model.aparts.flatMap((l, k) => (l.some((i) => own.includes(i)) ? [k] : []));
    const item = this.book.items[0] ? lotMark(this.book.items[0].name) : '';
    if (ks.length === 1) {
      const n = cells.find((c) => c.room.by.low === ks[0]) ?? cells.find((c) => FACES.some((f) => c.room.by[f] === ks[0]));
      if (n) { await this.editKept((l) => { l.push({ item, at: { ...n.at } }); }); return this.land(`seat-${this.kept.length - 1}-item`); }
    }
    const marks = [...new Set(own.map((i) => this.furn.markOf(i)))];
    const niche = this.walls && (await pace(this.drawn(marks), () => model === this.model));
    if (!niche) { this.said = ['고른 것의 둘레에서 빈 자리를 찾지 못했습니다.']; return this.redraw(); }
    await this.editKept((l) => { l.push({ item, at: { ...niche.at } }); });
    this.land(`seat-${this.kept.length - 1}-item`);
  }

  // ───────────────────────── 표 주고받기 ─────────────────────────

  private saveTable(): void {
    const name = nameOf(this.d.name, '-appliances.csv');
    const heads = ['이름', ...SIZES.map((k) => ({ raw: this.label(k) })), '문을 여는 쪽', '콘센트를 둘 데'];
    save(table(heads, this.book.items.map((x) => [text(x.name), ...SIZES.map((k) => (x[k] === null ? '' : num(x[k]! / this.unitOf(k).per, 4, this.comma))), text(x.swing ? uiText(SWING[x.swing]) : ''), text(x.plug ? uiText(PLUG[x.plug]) : '')]), this.comma), name);
    this.host.track('csv');
    this.said = [F(name)];
    this.redraw();
  }
  private async load(file: File): Promise<void> {
    const { turn } = this;
    const bare = (s = ''): string => s.replace(/^'(?=\s*[=+\-@])/, '').trim();
    const same = (s: string, word: string): boolean => [word, uiText(word)].some((w) => w.replace(/\s/g, '').toLowerCase() === s.replace(/\s/g, '').toLowerCase());
    /** 머리 글에서 단위를 뗀 것과 그 단위 */
    const split = (s: string): [string, string] => { const m = /^(.*)\(([^()]{1,6})\)\s*$/.exec(s.trim()); return m && /^(?:mm|cm|in|cm²|in²|kg|lb|°)$/.test(m[2]!.trim()) ? [m[1]!, m[2]!.trim()] : [s, '']; };
    let why: Mixed = [];
    const items: Appliance[] = [];
    let skipped = 0;
    try {
      const known = (s: string): boolean => { const [w] = split(s); return same(w, '이름') || SIZES.some((k) => same(w, LABEL[k])); };
      const [grid] = readTable(new Uint8Array(await file.arrayBuffer()), (g) => (g.rows[0]?.cells ?? []).filter((c) => known(bare(c))).length);
      const [head, ...rows] = grid!.rows;
      const heads = head!.cells.map((c) => split(bare(c)));
      const at = (word: string): number => heads.findIndex(([w]) => same(w, word));
      const cols = SIZES.map((k) => [k, at(LABEL[k])] as const);
      if (cols.every(([, i]) => i < 0)) why = ['가전의 크기가 적힌 머리 줄이 없습니다. 「가전의 표를 CSV로 받기」로 받은 표를 고쳐 쓰세요.'];
      else for (const { cells } of rows) {
        if (cells.every((c) => !bare(c))) continue;
        const x = blankOne(this.freeName(bare(cells[at('이름')]).slice(0, MOST.name), -1, items));
        for (const [k, i] of cols) {
          const s = bare(cells[i]);
          if (i < 0 || !s) continue;
          const got = readPrice(s, this.comma) ?? readPrice(s, false);
          const unit = heads[i]![1];
          const per = unit === 'in' ? 25.4 : unit === 'cm' ? 10 : unit === 'in²' ? 6.4516 : unit === 'lb' ? LB : unit ? 1 : this.unitOf(k).per;
          const v = got === null ? NaN : Number(got) * per;
          if (v <= mostOf(k) && (ZERO.has(k) ? v >= 0 : v > 0)) x[k] = v; else skipped++;
        }
        const pickOf = <T extends string>(words: Readonly<Record<T, string>>, s: string): T | '' => (Object.keys(words) as T[]).find((k) => k && same(s, words[k])) ?? '';
        x.swing = pickOf(SWING, bare(cells[at('문을 여는 쪽')]));
        x.plug = pickOf(PLUG, bare(cells[at('콘센트를 둘 데')]));
        items.push(x);
      }
    } catch (e) {
      if (!(e instanceof Unread)) console.error(e);
      why = [e instanceof Unread ? e.why : '파일을 읽지 못했습니다.'];
    }
    if (turn !== this.turn && !this.opened) return;
    if (items.length) this.editBook((b) => { for (const x of items) { const k = b.items.findIndex((q) => q.name === x.name); if (k >= 0) b.items[k] = x; else b.items.push(x); } }, 'items');
    this.said = why.length ? why : items.length ? joinMixed([[`표에서 가전 ${fmtCount(items.length)}개를 읽었습니다`], ...(skipped ? [[`읽지 못한 값 ${fmtCount(skipped)}개는 비웠습니다`]] : [])]) : ['읽을 줄이 없습니다.'];
    this.redraw();
    this.land('load');
  }

  // ───────────────────────── 답 ─────────────────────────

  private redraw(): void {
    const { live } = this;
    if (!live) return;
    const old = document.activeElement as HTMLElement | null;
    const at = old && live.contains(old) ? old.dataset.niche : undefined;
    live.replaceChildren(...this.answered());
    this.refold('seats');
    if (at) live.querySelector<HTMLElement>(`[data-niche="${at}"]`)?.focus({ preventScroll: true });
  }
  private why(i: number): Mixed {
    return !this.seats[i] ? ['이 가구에서 그 칸을 찾지 못함: 칸을 다시 고르세요'] : ['넣을 가전을 고르지 않음'];
  }
  private answered(): HTMLElement[] {
    const said = h('p', { class: 'cmp-status', role: 'status', ...SKIP }, ...mixNodes(this.busy ? ['칸에 놓아 보는 중…'] : this.said));
    if (this.failed) return [h('p', { class: 'nest-error', role: 'alert' }, FAILED), said];
    const { got, kept } = this;
    if (!got || !kept.length) return [said];
    const states = got.map((x) => (x ? stateOf(x) : 'blind'));
    return [
      h('p', { class: 'cmp-status', role: 'status', ...SKIP }, ...mixNodes(joinMixed([[`넣을 곳 ${fmtCount(got.length)}`], [`맞지 않는 것 ${fmtCount(states.filter((s) => s === 'no').length)}`], [`보지 않은 것이 있는 것 ${fmtCount(states.filter((s) => s === 'blind').length)}`]]))),
      this.table(),
      h('p', { class: 'hint' }, PROMISE),
      h('div', { class: 'file-acts' }, this.button('print', '가전마다의 그림과 값 인쇄', () => this.print()), this.button('csv', 'CSV 받기', () => this.csv())),
      said,
    ];
  }
  private table(): HTMLElement {
    const tbody = h('tbody');
    const td = (m: Mixed): HTMLElement => h('td', SKIP, ...(m.length ? mixNodes(m) : ['–']));
    this.got!.forEach((x, i) => {
      const on = this.open_ === i;
      const item = this.itemOf(this.kept[i]?.item ?? '');
      const b = this.button(`row${i}`, '', () => { this.open_ = on ? -1 : i; this.redraw(); this.ghost(on ? null : x); }, { class: 'mini-btn paint-row', 'aria-expanded': String(on), disabled: !x });
      b.append(...mixNodes(item ? this.nameOfItem(item, this.book.items.indexOf(item)) : [`${uiText('넣을 곳')} ${fmtCount(i + 1)}`].map((s) => F(s))));
      tbody.append(h('tr', {}, h('th', { scope: 'row', ...SKIP }, b, ...(x?.finds.length ? [h('span', { class: 'hinge-odd' }, ...mixNodes(this.findText(x.finds[0]!, true)))] : [])), td(x ? this.nicheName(x.niche) : []), td(x ? [STATES[stateOf(x)]] : this.why(i)), td(x ? this.gapText(x) : [])));
      if (on && x) tbody.append(h('tr', { class: 'paint-open' }, h('td', { colspan: '4' }, h('div', {}, this.card(x)))));
    });
    return h('div', {}, h('div', { class: 'sets-table paint-table', role: 'group', tabindex: '0', 'aria-label': '가전마다의 답' }, h('table', {}, h('thead', {}, h('tr', {}, ...['가전', '칸', '셈한 답', '남는 틈'].map((s) => h('th', { scope: 'col' }, s)))), tbody)), hint('가전의 이름을 누르면 그림과 까닭이 나오고 3D에 가전의 자리와 문이 도는 자리를 그립니다.'));
  }
  private svgs(x: Placed): string[] {
    const model = this.model!;
    const { sight } = model.units[x.niche.unit]!;
    const more = this.walls!.solids;
    const eye = more.length ? new Sight(sight.frame, [...model.solids, ...more], [...sight.near, ...more.map((_: Solid, k: number) => model.solids.length + k)]) : sight;
    return placeSvgs(x, eye.near.filter((i) => !x.niche.skip.has(i)).map((i) => ({ id: i, seen: eye.of(i) })), this.n);
  }
  private card(x: Placed): HTMLElement {
    const list = (title: string, l: Mixed[], cls = ''): HTMLElement[] => (l.length ? [h('h4', { class: 'nest-head' }, title), h('ul', { class: `nest-lots ${cls}`.trim(), ...SKIP }, ...l.map((m) => h('li', {}, ...mixNodes(m))))] : []);
    return h('div', { class: 'hinge-card' },
      ...list('살필 것', x.finds.map((f) => this.findText(f)), 'niche-bad'),
      h('div', { class: 'niche-pics' }, ...this.svgs(x).map(picture)),
      hint(KEY),
      ...list('잰 것', this.details(x)),
      ...list('보지 않은 것', x.blinds.map((b): Mixed => [BLINDS[b]])),
      h('div', { class: 'file-acts' }, this.button('see', '3D에서 보기', () => { this.ghost(x); this.host.light([...new Set(FACES.flatMap((f) => { const k = x.niche.room.by[f]; return k === null || k >= this.model!.solids.length ? [] : this.model!.aparts[k]!; }))]); this.host.reveal(); })));
  }

  // ───────────────────────── 3D 보기에 겹치기 ─────────────────────────

  private svg: SVGPathElement | null = null;
  /** 가전의 네모와, 문이 쓸고 가는 자리. 선은 장면의 좌표다 */
  private ghost(x: Placed | null): void {
    const over = this.host.overlay();
    this.svg?.remove();
    this.svg = null;
    if (!over) return;
    const { model } = this;
    if (!x?.body || !model) return over.set('niche', null);
    const { frame } = model.units[x.niche.unit]!.sight;
    const segs: number[] = [];
    const add = (...p: number[]): void => { for (const v of p) segs.push(v); };
    const box = ({ lo, hi }: { lo: V3; hi: V3 }): void => { for (const [a, b] of [[0, 1], [0, 2], [0, 4], [3, 1], [3, 2], [3, 7], [5, 1], [5, 4], [5, 7], [6, 2], [6, 4], [6, 7]] as const) for (const k of [a, b]) add(k & 1 ? hi[0] : lo[0], k & 2 ? hi[1] : lo[1], k & 4 ? hi[2] : lo[2]); };
    box(x.body);
    const { door, item } = x;
    if (door) box(door);
    if (door) for (const { side, deg } of x.swing) {
      const quad = (at: number): [number, number][] => openQuad(door, side, item.swing === 'both', item.out ?? 0, at);
      const [z0, z1] = side === 'down' ? [door.lo[0], door.hi[0]] : [door.lo[2], door.hi[2]];
      const at3 = ([p, y]: [number, number], z: number): number[] => (side === 'down' ? [z, y, p] : [p, y, z]);
      const last = quad(deg);
      for (const z of [z0, z1]) last.forEach((p, k) => add(...at3(p, z), ...at3(last[(k + 1) % 4]!, z)));
      for (const p of last) add(...at3(p, z0), ...at3(p, z1));
      for (let a = 0; a < deg; a += 6) add(...at3(quad(a)[2]!, z0), ...at3(quad(Math.min(deg, a + 6))[2]!, z0));
    }
    const world = toModel(frame, segs).map((v, k) => v / model.mm + model.base[k % 3]!);
    const path = svgEl('path', { class: 'resize-ghost' });
    this.svg = path;
    over.svg.append(path);
    over.set('niche', (f) => {
      let d = '';
      for (let k = 0; k < world.length; k += 6) { const s = screenSegment(f, world.subarray(k, k + 3) as unknown as number[], world.subarray(k + 3, k + 6) as unknown as number[]); if (s) d += `M${s[0].toFixed(1)} ${s[1].toFixed(1)}L${s[2].toFixed(1)} ${s[3].toFixed(1)}`; }
      path.setAttribute('d', d);
    });
  }

  // ───────────────────────── 내기 ─────────────────────────

  private line(x: Placed): NicheLine {
    const say = (m: Mixed): string => mixText(m);
    const { item } = x;
    return {
      name: say(this.nameOfItem(item, this.book.items.indexOf(item))), where: say(this.nicheName(x.niche)), state: uiText(STATES[stateOf(x)]), room: this.room(x.niche), need: x.need ? this.size([x.need[0], x.need[2], x.need[1]]) : '',
      body: item.w !== null && item.h !== null && item.d !== null ? this.size([item.w, item.h, item.d]) : '', gaps: say(this.gapText(x)), finds: x.finds.map((f) => say(this.findText(f))), blinds: x.blinds.map((b) => uiText(BLINDS[b])), more: this.details(x, true).map(say), svgs: this.svgs(x),
    };
  }
  private sheet(): { title: string; lines: NicheLine[]; notes: string[] } {
    return { title: this.d.name, notes: [PROMISE, KEY].map(uiText), lines: (this.got ?? []).flatMap((x) => (x ? [this.line(x)] : [])) };
  }
  /** 작업 묶음에 넣을 쪽. 넣을 곳이 없으면 null */
  async pack(alive: () => boolean): Promise<HTMLElement | null> {
    if (this.empty) return null;
    const ok = await this.ready();
    if (!alive()) return null;
    if (!ok) throw new Error(FAILED);
    const sheet = this.sheet();
    return sheet.lines.length ? h('div', { class: 'print-steps print-checks print-hinges' }, nichePage(sheet)) : null;
  }
  /** 설치도와 제안서에 넣을 표. 넣을 곳이 없으면 null */
  async brief(cls: string): Promise<HTMLElement | null> {
    if (this.empty || !(await this.ready())) return null;
    const sheet = this.sheet();
    return sheet.lines.length ? nicheTable(sheet, cls) : null;
  }
  private print(): void {
    if (!this.got) return;
    const [w, tall] = PAPERS[loadPaper(this.d.units)]!;
    printPages(h('div', { class: 'print-sheet print-steps print-checks print-hinges', 'aria-hidden': 'true', ...SKIP, translate: 'no' }, h('style', {}, nicheStyle(w, tall)), nichePage(this.sheet())));
  }
  private csv(): void {
    if (!this.got) return;
    const name = nameOf(this.d.name, '-appliance-fit.csv');
    save(nicheCsv(this.sheet(), this.comma), name);
    this.host.track('csv');
    this.said = [F(name)];
    this.redraw();
  }

  // ───────────────────────── 가구마다 확인 ─────────────────────────

  /** 넣을 곳마다의 답을 가구마다의 말로 */
  tell(): Told[] {
    const { got, model } = this;
    if (!got || !model) return [];
    return this.kept.flatMap((k, i): Told[] => {
      const go: Goto = { view: 'niche', key: String(i) };
      const x = got[i];
      const niche = this.seats[i];
      const unit: Unit | null = niche ? model.units[niche.unit]!.unit : (this.furn.units.find((u) => u.no === k.at.u) ?? null);
      const item = this.itemOf(k.item);
      const names = [item ? this.nameOfItem(item, this.book.items.indexOf(item)) : ([`넣을 곳 ${fmtCount(i + 1)}`] as Mixed)];
      const one = (text: Mixed): Item => ({ names, text, go });
      if (!x) return [{ unit, kind: 'seat', n: 1, blinds: [one(this.why(i))] }];
      return [{ unit, kind: 'seat', n: 1, finds: x.finds.map((f) => one(this.findText(f))), blinds: x.blinds.map((b) => one([BLINDS[b]])) }];
    });
  }
  /** 그 자리를 펴고 초점을 둔다 */
  goTo(key: string): void {
    const i = Number(key);
    if (this.got?.[i]) { this.open_ = i; this.redraw(); this.ghost(this.got[i]!); }
    const el = this.body?.querySelector<HTMLElement>(this.got?.[i] ? `[data-niche="row${i}"]` : `[data-niche="seat-${i}-at"]`);
    el?.focus({ preventScroll: true });
    el?.scrollIntoView?.({ block: 'center' });
  }

  render(el: HTMLElement): void {
    if (!this.list) return;
    this.book = loadNiches(safeStorage());
    this.bad.clear();
    this.live = h('div', { class: 'paint-live' });
    this.body = h('div', { class: 'nest hinges niches' },
      hint('냉장고나 오븐, 식기세척기의 크기를 넣고 칸을 고르면, 들어가는지와 남는 틈, 모자라면 무엇이 얼마나 막는지, 문이 몇 도까지 열리는지 봅니다. 폭과 높이, 깊이는 앞에서 곧게 밀어 넣을 수 있는 가장 좁은 데의 것입니다.'),
      this.fold('items', '가전의 표', true, () => this.itemsForm()),
      this.fold('seats', '넣을 곳', true, () => this.seatsForm()),
      h('p', { class: 'nest-error', id: 'niche-error', role: 'alert', hidden: true, ...SKIP }),
      ...(this.lost ? [hint('적은 것을 이 브라우저에 기억하지 못했습니다. 이 창에서만 씁니다.')] : []),
      this.live,
      hint(`바람 구멍은 판의 너머 ${this.long(VENT)} 안에 막은 것이 없는 넓이만 셉니다. 몸은 칸의 가운데에, 앞은 옆판(앞 틀이 있으면 틀)의 앞에 맞춰 놓습니다.`));
    el.append(groupSection('가전이 들어갈 자리', this.body));
    this.live.replaceChildren(...this.answered());
    if (this.opened && !this.got && !this.busy && !this.failed) void this.run();
  }
}

