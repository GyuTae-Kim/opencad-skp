/**
 * 632차: 「판 부품」 탭의 「가구 속의 조명」(누를 때 받는 조각) — 판의 면에 단 LED 조명마다 홈의 자리와 프로파일 · 띠를 자를 길이, 전선이 지나갈 판과 뚫을 구멍, 안정기의 남는 몫을 내고, 홈과 구멍을 낸 가구를 짓는다. 셈은 lightjob.ts, 그림과 종이는 lightpaper.ts, 기억은 lightstore.ts, 파고 뚫는 것은 워커의 convert/fit.ts다.
 * 전에는 홈이 다른 구멍과 만나는지, 띠를 어디서 자를지, 안정기가 모자라지 않는지를 조립한 뒤에 알았다.
 *
 * - 표와 여유, 남길 살은 비어 있다. 비었으면 그 셈을 하지 않고 무엇이 비었는지 말한다
 * - 부딪히거나 모자란 것이 하나라도 있으면 홈과 구멍을 낸 가구를 열지 않는다: 버릴 판의 도면이 나가지 않게
 * - 밝기, 전기 규정, 열은 보지 않는다고 화면과 종이에 함께 적는다. 모형 파일은 고치지 않는다
 * - 기억은 처음 모형의 것 하나다(keep). 크기를 바꾸거나 벽에 맞춘 가구에서도 그 가구로 다시 셈한다. 다른 고침과 이어서 하는 것은 platesview.ts다
 */
import type { V3 } from '../convert/remesh';
import type { MeshFile } from '../convert/rules';
import { pace } from './apartmesh';
import { safeStorage } from './backdrop';
import { LastRun, type Model, modelFor, partsName } from './checkjob';
import type { SkpDoc } from './doc';
import { h } from './dom';
import { printPages } from './exporter';
import { fileText as F, joinMixed, mix, type Mixed } from './filetext';
import { baseName, fmtCount, fmtNum } from './format';
import type { FurnView } from './furnview';
import type { GoodsView } from './goodsview';
import { type Plank, planksOf, sameOf } from './holejob';
import { mixNodes, mixText, uiText } from './i18n';
import { boardPic, HEADS, lightCsv, lightPage, type LightSheet, NAMES, tableOf, wirePic } from './lightpaper';
import { type Buys, buysOf, type Clash, cutsOf, type Hole, isBad, type Lack, lacksOf, lightAll, type LightGot, type PlaceGot, type Strip, type Stuck, waysOf, type Wire } from './lightjob';
import { blankDriver, blankProfile, blankTape, DRIVER, type Driver, editLights, freshLight, type KeptLight, type Lamp, type LightBook, loadLights, MOST, mostOf, type N, type Place, PROFILE, type Profile, type Rule, RULES, type Seat, type Sink, someLight, TAPE, type Tape, ZERO } from './lightstore';
import { readPrice } from './money';
import { nicheStyle } from './nichepaper';
import { lotMark } from './neststore';
import { type Overlay, screenSegment, svgEl } from './overlay';
import { unitText } from './owners';
import { groupSection, hint } from './panel';
import { loadPaper } from './paperstore';
import { nameOf, num, save } from './partscsv';
import { put } from './platetext';
import type { Goto, Item, Told } from './surveyjob';
import type { Spot, Threads } from './threads';
import { PAPERS } from './printscale';
import type { FitAsk, FitStop, PlateList } from './protocol';
import { plainUnit, usesDecimalComma } from './units';

export interface LightHost {
  goods(): Promise<GoodsView | null>;
  overlay(): Overlay | null;
  make(ask: FitAsk, step: (f: number) => void): Promise<MeshFile | { why: Mixed }>;
  open(file: MeshFile, name: string, key: string, ask: FitAsk): void;
  gather(file: MeshFile, name: string, key: string, ask: FitAsk): Promise<Mixed | null>;
  light(own: readonly number[]): void;
  reveal(): void;
  track(format: 'csv'): void;
  /** 발주에 넣은 것이 달라졌다 */
  bought(): void;
  /** 633차: 답이 달라졌다(가구마다 확인 · 조립 설명서) */
  fresh?(): void;
  /** 함께 고칠 것이 더 있으면 그것까지 차례로 짓는 일을 맡고 true */
  chain?(gather: boolean): boolean;
  note?(): Mixed;
}
const SKIP = { 'data-i18n-skip': '' };
const FAILED = '조명을 셈하지 못했습니다.';
const MARK = 'light';
/** 길이가 아닌 칸 */
const PLAIN: ReadonlySet<string> = new Set(['watt', 'volt']);
const SINK: Readonly<Record<Sink, string>> = { sunk: '홈에 파 넣음', face: '면에 붙임' };
const PROFILES: Readonly<Record<(typeof PROFILE)[number], string>> = { w: '프로파일의 폭', deep: '홈의 깊이나 붙인 높이', cap: '끝마개 하나의 길이', bar: '파는 길이' };
const TAPES: Readonly<Record<(typeof TAPE)[number], string>> = { watt: '1 m의 용량(W)', volt: '전압(V)', step: '자를 수 있는 간격', most: '한쪽에서 먹일 수 있는 가장 긴 길이', roll: '한 감의 길이' };
const DRIVERS: Readonly<Record<(typeof DRIVER)[number], string>> = { volt: '전압(V)', watt: '용량(W)', l: '길이', w: '폭', h: '높이' };
const RULE: Readonly<Record<Rule, string>> = { spare: '안정기에서 남겨 둘 몫(%)', left: '홈과 구멍의 둘레에 남길 살', hole: '전선 구멍의 지름', back: '뒤판의 앞면에서 전선 구멍의 가운데까지', slack: '전선마다 더할 여분', kerf: '프로파일을 자르는 톱날의 폭' };
/** 판이 보는 쪽마다: 면의 이름, 재는 끝, 조명의 두 끝 */
const STANDS = ['옆을 보는 판', '앞을 보는 판', '누운 판'] as const;
const FACES = [['왼쪽 면', '오른쪽 면'], ['앞쪽 면', '뒤쪽 면'], ['아래쪽 면', '위쪽 면']] as const;
const EDGES = [['왼쪽 끝에서', '오른쪽 끝에서'], ['앞 끝에서', '뒤 끝에서'], ['아래 끝에서', '위 끝에서']] as const;
const TIPS = [['왼쪽', '오른쪽'], ['앞', '뒤'], ['아래', '위']] as const;
/** 조명은 옆으로나 위아래로만 간다 */
const [SIDEWAYS, UPWARD] = [['왼쪽에서 띄울 거리', '오른쪽에서 띄울 거리'], ['아래에서 띄울 거리', '위에서 띄울 거리']] as const;
const LOOKS = ['오른쪽에서 봄: 왼쪽이 앞', '앞에서 본 모양', '위에서 봄: 위가 뒤'] as const;
const LACKS: Readonly<Record<Lack, string>> = {
  plank: '조명을 달 판을 고르지 않았거나 지금의 가구에 없음', off: '판의 끝에서 프로파일의 가운데까지를 넣지 않음', ends: '토막의 두 끝에서 띄울 거리를 넣지 않음. 띄우지 않으면 0을 넣으세요', profile: '프로파일을 고르지 않음', tape: '띠를 고르지 않음', w: '프로파일의 폭을 넣지 않음', deep: '프로파일의 깊이나 높이를 넣지 않음', cap: '끝마개의 길이를 넣지 않음. 없으면 0을 넣으세요',
  watt: '띠 1 m의 용량을 넣지 않음', volt: '띠의 전압을 넣지 않음', step: '띠를 자를 수 있는 간격을 넣지 않음', most: '띠를 한쪽에서 먹일 수 있는 가장 긴 길이를 넣지 않음', left: '홈과 구멍의 둘레에 남길 살을 넣지 않음', to: '물릴 안정기를 고르지 않음', hole: '전선 구멍의 지름을 넣지 않음', back: '뒤판의 앞면에서 전선 구멍의 가운데까지를 넣지 않음',
  spare: '안정기에서 남겨 둘 몫을 넣지 않음. 남기지 않으면 0을 넣으세요', driver: '안정기를 고르지 않음', dvolt: '안정기의 전압을 넣지 않음', dwatt: '안정기의 용량을 넣지 않음', size: '안정기의 크기를 넣지 않음', place: '안정기나 스위치를 놓을 판과 자리를 넣지 않음', d: '스위치 구멍의 지름을 넣지 않음',
};
const STUCK: Readonly<Record<Stuck, string>> = { unit: '안정기가 나란히 닿지 않은 다른 가구에 있어 전선의 길을 셈하지 않음', tight: '전선의 끝이 다른 판에 너무 가깝거나 가구의 밖임', shut: '전선이 지날 데가 없음. 뒤판에서 띄울 거리나 안정기의 자리를 바꾸세요' };
const STOPS: Readonly<Record<FitStop['why'], string>> = { miss: '그 자리에 판이 없음', edge: '판의 끝에 걸침', hit: '다른 구멍이나 홈에 걸침' };
const PROMISE = '밝기와 눈부심, 전기 규정에 맞는지, 열이 빠지는지는 보지 않습니다. 판에 그리지 않은 나사와 다보도 모릅니다. 배선은 띠와 안정기의 설명서대로 하세요.';
const KEY = '판의 그림에서 파선은 보이는 면의 뒤쪽에 낸 것입니다. ↕와 ↔는 앞이나 아래, 왼쪽 끝에서 조명의 가운데까지이고, 나머지 수는 왼쪽이나 앞, 아래 끝에서 잰 자리입니다.';
const HOW = '조명은 그 앞에 선 칸막이와 옆판에서 끊깁니다. 띠는 프로파일에서 끝마개를 뺀 길이를 자를 수 있는 간격으로 내려 자르고, 남는 길이는 불이 들어오지 않습니다. 전선은 뒤판의 앞을 따라 가로세로로 가고, 새로 뚫는 구멍이 가장 적은 길 가운데 가장 짧은 것입니다. 앞의 전선이 낸 구멍은 함께 씁니다.';

export class LightView {
  private list: PlateList | null = null;
  private turn = 0;
  private opened = false;
  private busy: '' | 'look' | 'make' = '';
  private failed: Mixed = [];
  private said: Mixed = [];
  private model: Model | null = null;
  private planks: Plank[] = [];
  private got: LightGot | null = null;
  private made = '';
  private book: LightBook = loadLights(safeStorage());
  private lost = false;
  private stops: Mixed[] = [];
  private readonly bad = new Map<string, string>();
  private readonly folds: Record<string, boolean> = {};
  private readonly fills = new Map<string, () => (Node | string)[]>();
  private live: HTMLElement | null = null;
  private body: HTMLElement | null = null;
  private marks: SVGGElement | null = null;
  private shining = false;

  /** keep: 넣은 것을 기억하는 데(고친 가구면 처음 모형의 것) */
  constructor(private readonly host: LightHost, private readonly d: SkpDoc, private readonly furn: FurnView, private readonly keep: FurnView = furn) {}

  set(list: PlateList | null): void {
    this.list = list;
    this.clear();
    if (this.opened && list) void this.run();
  }
  private clear(): void {
    this.turn++;
    [this.model, this.planks, this.got, this.busy, this.failed, this.said, this.stops] = [null, [], null, '', [], [], []];
    this.wipe();
  }
  /** 가구를 나눈 것이나 앞, 철물에서 세는 것이 달라졌다 */
  regroup(): void {
    this.clear();
    if (this.opened && this.list) void this.run();
  }
  open(): void {
    this.opened = true;
    if (!this.got || this.made !== this.inputs()) void this.run();
  }
  close(): void {
    this.opened = false;
    this.turn++;
    this.busy = '';
    this.wipe();
  }
  private inputs(): string {
    return JSON.stringify([loadLights(safeStorage()), { ...this.kept, buy: [] }]);
  }
  /** 633차: 단 조명이 없다 */
  get empty(): boolean {
    return !this.keep.kept?.light?.lamps.length;
  }
  /** 답이 달라졌는지 볼 글(작업 묶음) */
  get sign(): string {
    return this.empty ? '' : this.inputs();
  }
  /** 지금 넣은 값의 답이 나올 때까지 */
  async ready(): Promise<boolean> {
    if (!this.failed.length || this.busy) { if (!this.busy && (!this.got || this.made !== this.inputs())) void this.run(); await this.last.settled(); }
    return !!this.got && this.made === this.inputs();
  }

  // ───────────────────────── 셈 ─────────────────────────

  private get kept(): KeptLight {
    return structuredClone(this.keep.kept?.light ?? freshLight());
  }
  private readonly last = new LastRun();
  private run(): Promise<void> {
    return this.last.begin(this.look());
  }
  private async look(): Promise<void> {
    const turn = ++this.turn;
    const alive = (): boolean => turn === this.turn;
    const { list, d, furn } = this;
    if (!list) return;
    [this.busy, this.failed] = ['look', []];
    this.book = loadLights(safeStorage());
    this.redraw();
    try {
      if (!(await furn.ready()) || !(await this.keep.ready())) throw new Error('가구를 나누지 못함');
      const goods = await this.host.goods();
      const counted = !!(await goods?.ready());
      if (!alive()) return;
      if (!this.model) {
        // 그만둔 셈은 null을 준다: 그사이 새로 시작한 셈이 둔 모형을 지우지 않는다
        const model = await modelFor(d, list, furn, counted ? goods!.items() : [], alive);
        if (!alive() || !model) return;
        [this.model, this.planks] = [model, planksOf(model, list, furn).planks];
      }
      const made = this.inputs();
      const got = await pace(lightAll({ model: this.model, planks: this.planks, book: this.book, kept: this.kept }), alive);
      if (!alive() || !got) return;
      [this.got, this.made] = [got, made];
    } catch (e) {
      console.error(e);
      if (!alive()) return;
      this.failed = [FAILED];
    }
    this.busy = '';
    this.redraw();
    if (this.shining) this.shine();
    this.host.fresh?.();
  }

  // ───────────────────────── 글 ─────────────────────────

  private get comma(): boolean {
    return usesDecimalComma(document.documentElement.lang || 'ko');
  }
  private get inch(): boolean {
    return ['in', 'ft', 'yd'].includes(plainUnit(this.d.units).name);
  }
  private get per(): number {
    return this.inch ? 25.4 : 1;
  }
  private get unit(): string {
    return this.inch ? 'in' : 'mm';
  }
  private readonly n = (mm: number): string => fmtNum(mm / this.per, this.inch ? 3 : 1);
  private len(mm: number): string {
    return `${this.n(mm)} ${this.unit}`;
  }
  /** 637차: 모자란 길이가 넣은 값과 같은 글로 보이면 갈리는 자리까지 적는다. 전에는 비스듬한 선반 끝의 2.98 mm를 「3 mm: 넣은 값 3 mm보다 얇음」이라고 했다 */
  private under(mm: number, least: number): string {
    let k = this.inch ? 3 : 1;
    const text = (v: number): string => fmtNum(v / this.per, k);
    while (k < 5 && text(mm) === text(least)) k++;
    return `${text(mm)} ${this.unit}`;
  }
  private watt(v: number): string {
    return `${fmtNum(v, 1)} W`;
  }
  private part(k: number): Mixed {
    const { model, list, furn } = this;
    return model!.irons.get(k) ?? (furn.aparts[model!.aparts[k]![0]!]!.row < 0 ? ['판이 아닌 것'] : partsName(model!, list!, furn, [k]));
  }
  private lampName(i: number): Mixed {
    return [`조명 ${fmtCount(i + 1)}`];
  }
  private placeName(i: number): Mixed {
    return [`안정기 ${fmtCount(i + 1)}`];
  }
  private switchName(i: number): Mixed {
    return [`스위치 ${fmtCount(i + 1)}`];
  }
  private stripName(i: number): Mixed {
    const s = this.got!.strips[i]!;
    return joinMixed([this.lampName(s.lamp), ...(this.got!.lamps[s.lamp]!.planks.length > 1 ? [this.part(s.plank.k)] : []), ...(this.got!.lamps[s.lamp]!.rooms.length > 1 ? [[`${fmtCount(s.nth + 1)}번째 토막`] as Mixed] : [])]);
  }
  /** 가구의 번호까지 적은 판의 이름 */
  private plankName(p: Plank): Mixed {
    const unit = this.model!.units[p.unit]!.unit;
    return joinMixed([this.part(p.k), ...(unit ? [[F(unitText(unit))]] : [])]);
  }
  private clash(c: Clash, on: 'strip' | 'place' | 'hole', s?: Strip): Mixed {
    const mm = ['thick', 'side', 'end', 'twin'].includes(c.why) ? this.under(c.by ?? 0, this.book.left ?? 0) : this.len(c.by ?? 0);
    const who = (): ReturnType<typeof F> => put(this.part(c.k!));
    const least = this.len(this.book.left ?? 0);
    const say: Readonly<Record<Clash['why'], () => Mixed>> = {
      bare: () => ['그 자리에 판이 없거나 판의 끝을 벗어남'], none: () => ['조명을 놓을 데가 없음: 다른 판이 온 길이를 막음'],
      short: () => [`자를 수 있는 간격보다 짧아 띠를 넣지 못함: 프로파일이 ${mm}`],
      far: () => (s && this.kept.lamps[s.lamp]!.feed === 2 ? [`두 끝에서 먹여도 닿지 않음: 한쪽에서 ${mm}까지`] : [`한쪽에서 먹일 수 있는 길이를 넘음(${mm}까지): 두 끝에서 먹이거나 띄울 거리를 늘리세요`]),
      cut: () => (c.at === undefined || !s ? ['이미 난 구멍이나 홈과 만남'] : mix`이미 난 구멍이나 홈과 만남: ${F(uiText(EDGES[waysOf(s.plank.board).r][0]))} ${F(this.len(c.at))}`),
      thick: () => ((c.by ?? 0) < 0.01 ? ['홈이 판을 뚫고 나감'] : [`홈 밑에 남는 살 ${mm}: 넣은 값 ${least}보다 얇음`]),
      side: () => (on === 'hole' ? [`구멍의 둘레에 남는 살 ${mm}: 넣은 값 ${least}보다 얇음`] : [`홈의 옆으로 남는 살 ${mm}: 넣은 값 ${least}보다 얇음`]),
      end: () => [`홈의 끝에 남는 살 ${mm}: 넣은 값 ${least}보다 얇음. 0이면 판의 끝까지 열린 홈이 됨`],
      iron: () => mix`철물과 부딪힘: ${who()}`, front: () => mix`문이나 서랍과 부딪힘: ${who()}`, pull: () => mix`서랍을 뺄 때 걸림: ${who()}`,
      twin: () => (on === 'place' ? ['다른 안정기와 겹침'] : [`다른 홈이나 구멍과의 사이가 ${mm}: 넣은 값 ${least}보다 좁음`]),
      wide: () => [`전선 구멍이 홈의 폭 ${mm}보다 작아야 함`], past: () => [`판의 밖으로 ${mm} 나감`],
      bump: () => (c.k === undefined ? ['안정기와 겹침'] : mix`다른 것과 겹침: ${who()}`),
      volt: () => [`전압이 다름: 띠 ${fmtNum(c.by ?? 0, 1)} V`], over: () => [`용량이 ${this.watt(c.by ?? 0)} 모자람`],
      back: () => mix`맞은 면이나 뒤로 가는 길이 막힘: ${who()}`,
    };
    return say[c.why]();
  }
  /** 모자란 안정기를 나누는 법 */
  private splitText({ split, bad }: PlaceGot): Mixed {
    if (!bad.some((b) => b.why === 'over')) return [];
    if (!split) return ['한 토막의 용량이 안정기 하나의 몫을 넘어 나눌 수 없음'];
    const who = F(split.groups.map((g) => g.map((i) => mixText(this.stripName(i))).join(', ')).join(' / '));
    return split.sure ? mix`이 안정기 ${fmtCount(split.groups.length)}개로 나누면 됨: ${who}` : mix`이 안정기 ${fmtCount(split.groups.length)}개로 나누면 되고, 더 적게도 될 수 있음: ${who}`;
  }
  /** 가운데의 자리: 판의 두 끝에서 */
  private at({ board: { u, v, lo, hi }, at }: Hole): Mixed {
    void hi;
    return joinMixed([mix`${F(uiText(EDGES[u][0]))} ${F(this.len(at[u] - lo[u]))}`, mix`${F(uiText(EDGES[v][0]))} ${F(this.len(at[v] - lo[v]))}`]);
  }
  private wireName(w: Wire): Mixed {
    if (w.sw >= 0) return this.switchName(w.sw);
    const { r } = waysOf(this.got!.strips[w.strip]!.plank.board);
    return joinMixed([this.stripName(w.strip), [TIPS[r][w.end]]]);
  }
  private wireLong(w: Wire): number {
    return w.long + (this.book.slack ?? 0);
  }

  // ───────────────────────── 고치기 ─────────────────────────

  private editBook(f: (b: LightBook) => void, again = ''): void {
    this.lost = !editLights(safeStorage(), f);
    this.book = loadLights(safeStorage());
    [this.said, this.stops] = [[], []];
    if (again) this.refold(again);
    if (again) this.refold('lamps');
    if (again) this.refold('places');
    void this.run();
  }
  private async editKept(f: (k: KeptLight) => void, again = '', land = ''): Promise<void> {
    [this.said, this.stops] = [[], []];
    // 기억을 적는 그때의 것을 고친다: 두 칸을 잇달아 고쳐도 앞의 것을 잃지 않는다
    await this.keep.remember(() => { const k = this.kept; f(k); return { light: someLight(k) ? k : undefined }; });
    if (again) for (const id of new Set([again, 'lamps'])) this.refold(id);
    if (land) this.land(land);
    void this.run();
  }
  private button(key: string, name: string, run: () => void, more: Record<string, string | boolean | undefined> = {}): HTMLButtonElement {
    const b = h('button', { class: 'mini-btn', type: 'button', 'data-light': key, disabled: this.busy === 'make', ...more }, name);
    b.addEventListener('click', run);
    return b;
  }
  /** 수의 칸. 비우면 넣지 않은 것이다 */
  private number(key: string, name: Mixed, value: N, long: boolean, most: number, zero: boolean, set: (v: N) => void, below = false): HTMLElement {
    const per = long ? this.per : 1;
    const x = h('input', { type: 'text', inputmode: 'decimal', class: 'nest-input', 'data-light': key, maxlength: '12', autocomplete: 'off', spellcheck: 'false' });
    x.value = value === null ? '' : num(value / per, this.inch && long ? 4 : 2, this.comma);
    x.addEventListener('change', () => {
      const typed = x.value.trim();
      const got = typed ? readPrice(typed, this.comma) : null;
      const v = got === null ? null : Number(got) * per;
      const why = typed && (v === null || (zero ? v < 0 && !below : v <= 0)) ? (zero ? '값을 읽지 못했습니다. 0이나 0보다 큰 수를 넣으세요.' : '값을 읽지 못했습니다. 0보다 큰 수를 넣으세요.') : v !== null && v > most ? `${fmtCount(Math.floor(most / per))}보다 크지 않은 수를 넣으세요.` : '';
      if (why) this.bad.set(key, why); else this.bad.delete(key);
      if (why) { x.setAttribute('aria-invalid', 'true'); x.setAttribute('aria-describedby', 'light-error'); } else for (const a of ['aria-invalid', 'aria-describedby']) x.removeAttribute(a);
      this.tellBad();
      if (!why) set(v);
    });
    return h('label', { class: 'nest-field' }, h('span', SKIP, ...mixNodes(long ? mix`${put(name)}(${F(this.unit)})` : name)), x);
  }
  private tellBad(): void {
    const error = this.body?.querySelector<HTMLElement>('#light-error');
    const [first] = this.bad.values();
    if (error) { error.hidden = !first; error.textContent = first ? uiText(first) : ''; }
  }
  private select(key: string, name: Mixed, options: readonly (readonly [string, Mixed])[], value: string, set: (v: string) => void): HTMLElement {
    const x = h('select', { class: 'nest-input', 'data-light': key, ...SKIP }, ...options.map(([v, m]) => h('option', { value: v }, mixText(m))));
    x.value = value;
    x.addEventListener('change', () => set(x.value));
    return h('label', { class: 'nest-field' }, h('span', SKIP, ...mixNodes(name)), x);
  }
  private check(key: string, name: Mixed, on: boolean, set: (v: boolean) => void): HTMLElement {
    const x = h('input', { type: 'checkbox', 'data-light': key });
    x.checked = on;
    x.addEventListener('change', () => set(x.checked));
    return h('label', { class: 'prow opt' }, x, h('span', { class: 'name', ...SKIP }, ...mixNodes(name)));
  }
  private fold(id: string, title: string, open: boolean, fill: () => (Node | string)[]): HTMLElement {
    this.fills.set(id, fill);
    const el = h('details', { class: 'nest-turns', open: this.folds[id] ?? open }, h('summary', { 'data-light': `fold-${id}` }, title), h('div', { 'data-light-part': id }, ...fill()));
    el.addEventListener('toggle', () => { this.folds[id] = el.open; });
    return el;
  }
  /** 묶음 하나만 다시 그리고, 앞의 칸으로 돌아간다 */
  private refold(id: string): void {
    const el = this.body?.querySelector<HTMLElement>(`[data-light-part="${id}"]`);
    if (!el) return;
    const old = document.activeElement as HTMLElement | null;
    const at = old && el.contains(old) ? old.dataset.light : undefined;
    el.replaceChildren(...this.fills.get(id)!());
    if (at) (el.querySelector<HTMLElement>(`[data-light="${at}"]`) ?? el.querySelector<HTMLElement>('button'))?.focus({ preventScroll: true });
  }
  private land(key: string): void {
    this.body?.querySelector<HTMLElement>(`[data-light="${key}"]`)?.focus({ preventScroll: true });
  }

  // ── 표 ──

  /** 이름으로 부르므로 같은 이름이 둘이면 뒤의 것에 번호를 붙인다 */
  private freeName(l: readonly { name: string }[], name: string, i: number): string {
    const taken = new Set(l.flatMap((x, k) => (k === i ? [] : [x.name])));
    let out = name;
    for (let k = 2; taken.has(out); k++) out = `${name.slice(0, MOST.name - 5)} (${k})`.trim();
    return out;
  }
  private itemName(x: { name: string }, none: string): Mixed {
    return x.name ? [F(x.name)] : [none];
  }
  private items<T extends Profile | Tape | Driver>(kind: 'profiles' | 'tapes' | 'drivers', none: string, add: string, make: (name: string) => T, fields: readonly (readonly [string, string])[], more: (x: T, i: number) => HTMLElement[]): HTMLElement[] {
    const l = this.book[kind] as unknown as T[];
    const at = (b: LightBook): T[] => b[kind] as unknown as T[];
    const forms = l.map((x, i) => {
      const id = `${kind}-${i}`;
      const name = h('input', { type: 'text', class: 'nest-input', 'data-light': `${id}-name`, maxlength: String(MOST.name), autocomplete: 'off', spellcheck: 'false' });
      name.value = x.name;
      name.addEventListener('change', () => {
        const [was, now] = [lotMark(l[i]!.name), this.freeName(l, name.value.trim(), i)];
        const swap = (s: string): string => (s === was ? lotMark(now) : s);
        // 이름의 지문으로 고른 것이라 고른 데도 함께 바꾼다
        if (kind === 'drivers' ? this.kept.places.some((p) => p.driver === was) : this.kept.lamps.some((p) => p[kind === 'tapes' ? 'tape' : 'profile'] === was)) void this.keep.remember(() => { const k = this.kept; for (const p of k.lamps) { if (kind === 'profiles') p.profile = swap(p.profile); if (kind === 'tapes') p.tape = swap(p.tape); } if (kind === 'drivers') for (const p of k.places) p.driver = swap(p.driver); return { light: k }; });
        this.editBook((b) => { at(b)[i]!.name = now; }, 'items');
      });
      return h('fieldset', { class: 'nest-lot' }, h('legend', SKIP, ...mixNodes(this.itemName(x, none))), h('div', { class: 'nest-fields' },
        h('label', { class: 'nest-field' }, h('span', {}, '이름'), name), ...more(x, i),
        ...fields.map(([k, label]) => this.number(`${id}-${k}`, [label], (x as unknown as Record<string, N>)[k]!, !PLAIN.has(k), mostOf(k), ZERO.has(k), (v) => this.editBook((b) => { (at(b)[i] as unknown as Record<string, N>)[k] = v; })))),
        h('div', { class: 'file-acts' }, this.button(`${id}-del`, '빼기', () => { for (const k of [...this.bad.keys()]) if (k.startsWith(kind)) this.bad.delete(k); this.editBook((b) => { at(b).splice(i, 1); }, 'items'); this.land(`${kind}-add`); }, { 'aria-label': `${mixText(this.itemName(x, none))}: ${uiText('빼기')}`, 'data-i18n-keep': 'aria-label' })));
    });
    return [...forms, h('div', { class: 'file-acts' }, this.button(`${kind}-add`, add, () => { const i = l.length; this.editBook((b) => { at(b).push(make(this.freeName(l, '', i))); }, 'items'); this.land(`${kind}-${i}-name`); }))];
  }
  private itemsForm(): (Node | string)[] {
    return [
      hint('쓰는 물건의 설명서에서 옮기세요. 앱은 용량과 자를 수 있는 간격, 여유를 넣어 두지 않습니다. 「파는 길이」와 「한 감의 길이」, 「여분」, 「톱날의 폭」은 비워도 셈합니다.'),
      h('h4', { class: 'nest-head' }, '프로파일'),
      ...this.items<Profile>('profiles', '이름 없는 프로파일', '프로파일 하나 더하기', blankProfile, PROFILE.map((k) => [k, PROFILES[k]] as const), (x, i) => [this.select(`profiles-${i}-kind`, ['다는 법'], (['sunk', 'face'] as const).map((k) => [k, [SINK[k]]]), x.kind, (v) => this.editBook((b) => { b.profiles[i]!.kind = v as Sink; }, 'items'))]),
      h('h4', { class: 'nest-head' }, 'LED 띠'),
      ...this.items<Tape>('tapes', '이름 없는 띠', '띠 하나 더하기', blankTape, TAPE.map((k) => [k, TAPES[k]] as const), () => []),
      h('h4', { class: 'nest-head' }, '안정기'),
      ...this.items<Driver>('drivers', '이름 없는 안정기', '안정기 하나 더하기', blankDriver, DRIVER.map((k) => [k, DRIVERS[k]] as const), () => []),
      h('h4', { class: 'nest-head' }, '여유와 구멍'),
      h('div', { class: 'nest-fields' }, ...RULES.map((k) => this.number(`rule-${k}`, [RULE[k]], this.book[k], k !== 'spare', mostOf(k), ZERO.has(k), (v) => this.editBook((b) => { b[k] = v; })))),
    ];
  }

  // ── 자리 ──

  private group = (p: Plank): string => (p.loose ? 'loose' : String(p.unit));
  /** 가구와 판을 고르는 두 칸 */
  private seatOf(key: string, id: string, label: string, set: (id: string) => void): { seat: Plank | undefined; fields: HTMLElement[] } {
    const { model, planks } = this;
    const seat = planks.find((p) => p.id === id);
    const units = [...model!.units.flatMap(({ unit }, k) => (planks.some((p) => this.group(p) === String(k)) ? [[String(k), unit ? [F(unitText(unit))] : ['가구']] as const] : [])), ...(planks.some((p) => p.loose) ? [['loose', ['어느 가구에도 들지 않은 판']] as const] : [])];
    const at = seat ? this.group(seat) : (units[0]?.[0] ?? '0');
    const rank = [2, 1, 0];
    const some = planks.filter((p) => this.group(p) === at).sort((p, q) => rank[p.board.a]! - rank[q.board.a]! || p.board.lo[p.board.a] - q.board.lo[q.board.a]);
    return { seat, fields: [
      ...(units.length > 1 ? [this.select(`${key}-unit`, ['가구'], units, at, (to) => { const own = planks.filter((p) => this.group(p) === to); set((own.find((p) => p.row === seat?.row) ?? own[0]!).id); })] : []),
      this.select(`${key}-plank`, [label], [...(seat ? [] : [['', ['고르세요']] as const]), ...some.map((p) => [p.id, joinMixed([this.part(p.k), [STANDS[p.board.a]], ...(some.filter((q) => q.row === p.row && q.board.a === p.board.a).length > 1 ? [this.spot(p)] : [])])] as const)], seat ? id : '', (to) => { if (!to) return; this.host.light([...model!.aparts[planks.find((p) => p.id === to)!.k]!]); set(to); }),
    ] };
  }
  /** 같은 판끼리 가릴 자리: 가구의 밑이나 왼쪽 끝 · 앞 끝에서 */
  private spot(p: Plank): Mixed {
    const { ask: { own }, sight } = this.model!.units[p.unit]!;
    const c = p.board.a;
    const off = this.len(p.board.lo[c] - own.reduce((m, k) => Math.min(m, sight.of(k).lo[c]), Infinity));
    if (c === 0) return [`가구의 왼쪽 끝에서 ${off}`];
    return [c === 1 ? `가구의 앞 끝에서 ${off}` : `가구의 밑에서 ${off}`];
  }
  private get tie(): { places: [string, Mixed][] } {
    return { places: [['-1', ['고르세요']], ...this.kept.places.map((_, i): [string, Mixed] => [String(i), this.placeName(i)])] };
  }
  private lampForm(x: Lamp, i: number): HTMLElement {
    const key = `lamp-${i}`;
    const set = (f: (l: Lamp) => void, again = true): void => void this.editKept((k) => f(k.lamps[i]!), again ? 'lamps' : '');
    const { seat, fields } = this.seatOf(key, x.id, '조명을 달 판', (id) => set((l) => { l.id = id; }));
    const board = seat?.board ?? { a: 2 as const, u: 0 as const, v: 1 as const };
    const { r, o } = waysOf(board);
    const out = seat ? seat.out[(o === board.u ? 0 : 2) + +x.far]! : 0;
    const twins = seat && board.a !== 0 ? sameOf(this.planks, x.id, true).length : 0;
    const { rooms } = this.got?.lamps[i] ?? { rooms: [] };
    const pick = (l: readonly { name: string }[], none: string, value: string): [readonly (readonly [string, Mixed])[], string] => [[['', ['고르세요']], ...l.map((p) => [lotMark(p.name), this.itemName(p, none)] as const)], l.some((p) => lotMark(p.name) === value) ? value : ''];
    return h('fieldset', { class: 'nest-lot' }, h('legend', SKIP, ...mixNodes(this.lampName(i))),
      h('div', { class: 'nest-fields' }, ...fields,
        this.select(`${key}-side`, ['다는 면'], FACES[board.a].map((s, k) => [String(k), [s]] as const), String(x.side), (v) => set((l) => { l.side = v === '1' ? 1 : 0; })),
        this.select(`${key}-far`, ['재는 끝'], EDGES[o].map((s, k) => [String(k), [s]] as const), String(+x.far), (v) => set((l) => { const now = l.off === null ? null : l.off + out; l.far = v === '1'; l.off = now === null ? null : now - (seat ? seat.out[(o === board.u ? 0 : 2) + +l.far]! : 0); })),
        this.number(`${key}-off`, mix`${F(uiText(EDGES[o][+x.far]!))} ${F(uiText('프로파일의 가운데까지'))}`, x.off === null ? null : x.off + out, true, MOST.long, true, (v) => set((l) => { l.off = v === null ? null : v - out; }, false)),
        ...([0, 1] as const).map((e) => this.number(`${key}-end${e}`, [(r === 2 ? UPWARD : SIDEWAYS)[e]], x.ends[e], true, MOST.long, true, (v) => set((l) => { l.ends[e] = v; }, false))),
        this.select(`${key}-profile`, ['프로파일'], ...pick(this.book.profiles, '이름 없는 프로파일', x.profile), (v) => set((l) => { l.profile = v; }, false)),
        this.select(`${key}-tape`, ['LED 띠'], ...pick(this.book.tapes, '이름 없는 띠', x.tape), (v) => set((l) => { l.tape = v; }, false)),
        this.select(`${key}-feed`, ['전선이 나가는 끝'], [...TIPS[r].map((s, k) => [String(k), [s]] as const), ['2', ['두 끝']]], String(x.feed), (v) => set((l) => { l.feed = Number(v) as Lamp['feed']; }, false)),
        this.select(`${key}-through`, ['전선이 나가는 법'], [['', ['단 면을 따라 뒤로']], ['1', ['그 자리에서 판을 뚫고 맞은 면으로']]], x.through ? '1' : '', (v) => set((l) => { l.through = !!v; }, false)),
        this.select(`${key}-to`, ['물릴 안정기'], this.tie.places, String(x.to), (v) => set((l) => { l.to = Number(v); }, false))),
      ...(twins > 1 ? [this.check(`${key}-all`, [`같은 판 ${fmtCount(twins)}장 모두에`], x.all, (v) => set((l) => { l.all = v; }))] : []),
      ...(rooms.length > 1 ? [h('div', { class: 'light-rooms', role: 'group', 'aria-label': '조명을 달 데' }, ...rooms.map((long, k) => this.check(`${key}-room${k}`, mix`${put([`${fmtCount(k + 1)}번째 토막`])} · ${F(this.len(long))}`, !x.skip.includes(k), (v) => set((l) => { l.skip = v ? l.skip.filter((q) => q !== k) : [...l.skip, k].sort((a, b) => a - b); }))))] : []),
      h('div', { class: 'file-acts' }, this.button(`${key}-del`, '빼기', () => void this.editKept((k) => { k.lamps.splice(i, 1); }, 'lamps', 'lamp-add'), { 'aria-label': mixText(mix`${put(this.lampName(i))}: ${put(['빼기'])}`), 'data-i18n-keep': 'aria-label' })));
  }
  private freshLamp(): Lamp {
    const last = this.kept.lamps.at(-1);
    if (last) return { ...last, ends: [...last.ends], skip: [] };
    const low = this.planks.filter((p) => !p.loose && p.board.a === 2).sort((p, q) => p.board.lo[2] - q.board.lo[2])[0] ?? this.planks[0]!;
    const only = (l: readonly { name: string }[]): string => (l.length === 1 ? lotMark(l[0]!.name) : '');
    return { id: low.id, side: 0, off: null, far: false, ends: [null, null], profile: only(this.book.profiles), tape: only(this.book.tapes), feed: 1, through: false, all: false, skip: [], to: this.kept.places.length ? 0 : -1 };
  }
  private lampsForm(): (Node | string)[] {
    if (!this.model) return [hint(this.failed.length ? FAILED : '조명을 달 판을 찾는 중…')];
    if (!this.planks.length) return [hint('조명을 달 판을 찾지 못했습니다.')];
    return [
      hint('판의 면마다 한 줄씩 넣습니다. 앞에 선 칸막이와 옆판에서 끊긴 데마다 한 토막입니다. 옆판과 칸막이에는 세로로 답니다.'),
      ...this.kept.lamps.map((x, i) => this.lampForm(x, i)),
      h('div', { class: 'file-acts' }, this.button('lamp-add', '조명 한 줄 더하기', () => { const x = this.freshLamp(); const i = this.kept.lamps.length; void this.editKept((k) => { k.lamps.push(x); }, 'lamps', `lamp-${i}-plank`); })),
    ];
  }
  /** 판의 면에서의 자리의 칸들 */
  private seatFields<T extends Seat>(key: string, x: T, at: (k: KeptLight) => T, again: string, face: string): HTMLElement[] {
    const set = (f: (s: T) => void, all = true): void => void this.editKept((k) => f(at(k)), all ? again : '');
    const { seat, fields } = this.seatOf(key, x.id, '놓을 판', (id) => set((s) => { s.id = id; }));
    const { a, u, v } = seat?.board ?? { a: 2 as const, u: 0 as const, v: 1 as const };
    const out = (c: 0 | 1, far: boolean): number => (seat ? seat.out[2 * c + +far]! : 0);
    const axis = (c: 0 | 1, ax: 0 | 1 | 2): HTMLElement[] => {
      const id = c ? 'y' : 'x';
      const now = x[id];
      return [
        this.select(`${key}-f${id}`, [c ? '위아래나 앞뒤로 재는 끝' : '옆이나 앞뒤로 재는 끝'], EDGES[ax].map((s, k) => [String(k), [s]] as const), String(+x.far[c]), (to) => set((s) => { const seen = s[id] === null ? null : s[id]! + out(c, s.far[c]); s.far[c] = to === '1'; s[id] = seen === null ? null : seen - out(c, s.far[c]); })),
        this.number(`${key}-${id}`, mix`${F(uiText(EDGES[ax][+x.far[c]]!))} ${F(uiText('가운데까지'))}`, now === null ? null : now + out(c, x.far[c]), true, MOST.long, true, (n) => set((s) => { s[id] = n === null ? null : n - out(c, s.far[c]); }, false)),
      ];
    };
    return [...fields, this.select(`${key}-side`, [face], FACES[a].map((s, k) => [String(k), [s]] as const), String(x.side), (to) => set((s) => { s.side = to === '1' ? 1 : 0; })), ...axis(0, u), ...axis(1, v)];
  }
  private freshSeat(): Seat {
    const top = this.planks.filter((p) => !p.loose && p.board.a === 2).sort((p, q) => q.board.hi[2] - p.board.hi[2])[0] ?? this.planks[0]!;
    return { id: top.id, side: 1, x: null, y: null, far: [false, false] };
  }
  private placesForm(): (Node | string)[] {
    if (!this.model || !this.planks.length) return [];
    const { kept, book } = this;
    const drivers: [string, Mixed][] = [['', ['고르세요']], ...book.drivers.map((x): [string, Mixed] => [lotMark(x.name), this.itemName(x, '이름 없는 안정기')])];
    const del = (key: string, name: Mixed, run: () => void): HTMLElement => h('div', { class: 'file-acts' }, this.button(`${key}-del`, '빼기', run, { 'aria-label': mixText(mix`${put(name)}: ${put(['빼기'])}`), 'data-i18n-keep': 'aria-label' }));
    /** 빼면 뒤의 안정기의 차례가 하나씩 당겨진다 */
    const drop = (k: KeptLight, i: number): void => { k.places.splice(i, 1); for (const x of [...k.lamps, ...k.switches]) x.to = x.to === i ? -1 : x.to > i ? x.to - 1 : x.to; };
    return [
      hint('안정기는 판의 면에 붙여 놓습니다. 스위치나 센서는 판을 뚫는 둥근 구멍이고, 전선은 고른 면으로 나갑니다.'),
      ...kept.places.map((x, i) => h('fieldset', { class: 'nest-lot' }, h('legend', SKIP, ...mixNodes(this.placeName(i))), h('div', { class: 'nest-fields' },
        this.select(`place-${i}-driver`, ['안정기'], drivers, drivers.some(([k]) => k === x.driver) ? x.driver : '', (v) => void this.editKept((k) => { k.places[i]!.driver = v; })), ...this.seatFields<Place>(`place-${i}`, x, (k) => k.places[i]!, 'places', '놓는 면')),
      this.check(`place-${i}-turn`, ['긴 쪽을 돌려 놓기'], x.turn, (v) => void this.editKept((k) => { k.places[i]!.turn = v; })), del(`place-${i}`, this.placeName(i), () => void this.editKept((k) => drop(k, i), 'places', 'place-add')))),
      h('div', { class: 'file-acts' }, this.button('place-add', '안정기 하나 놓기', () => { const i = kept.places.length; const seat = this.freshSeat(); void this.editKept((k) => { k.places.push({ ...seat, driver: book.drivers.length === 1 ? lotMark(book.drivers[0]!.name) : '', turn: false }); /* 고르지 않은 조명은 이것에 물린다 */ for (const l of [...k.lamps, ...k.switches]) if (l.to < 0) l.to = i; }, 'places', `place-${i}-driver`); })),
      ...kept.switches.map((x, i) => h('fieldset', { class: 'nest-lot' }, h('legend', SKIP, ...mixNodes(this.switchName(i))), h('div', { class: 'nest-fields' }, ...this.seatFields(`switch-${i}`, x, (k) => k.switches[i]!, 'places', '전선이 나가는 면'),
        this.number(`switch-${i}-d`, ['구멍의 지름'], x.d, true, MOST.long, false, (v) => void this.editKept((k) => { k.switches[i]!.d = v; })), this.select(`switch-${i}-to`, ['물릴 안정기'], this.tie.places, String(x.to), (v) => void this.editKept((k) => { k.switches[i]!.to = Number(v); }))),
      del(`switch-${i}`, this.switchName(i), () => void this.editKept((k) => { k.switches.splice(i, 1); }, 'places', 'switch-add')))),
      h('div', { class: 'file-acts' }, this.button('switch-add', '스위치나 센서 하나 놓기', () => { const i = kept.switches.length; const seat = this.freshSeat(); void this.editKept((k) => { k.switches.push({ ...seat, d: null, to: k.places.length ? 0 : -1 }); }, 'places', `switch-${i}-plank`); })),
    ];
  }

  // ───────────────────────── 답 ─────────────────────────

  private redraw(): void {
    const { live } = this;
    if (!live) return;
    const old = document.activeElement as HTMLElement | null;
    const at = old && live.contains(old) ? old.dataset.light : undefined;
    live.replaceChildren(...this.answered());
    // 넣는 칸은 처음 판을 찾았을 때와, 칸의 수가 달라졌을 때만 다시 그린다
    const shape = JSON.stringify([!!this.model, this.got?.lamps.map((l) => l.rooms.length)]);
    if (shape !== this.shape) { this.shape = shape; for (const id of ['lamps', 'places']) this.refold(id); }
    if (at) live.querySelector<HTMLElement>(`[data-light="${at}"]`)?.focus({ preventScroll: true });
  }
  private shape = '';
  private stripFinds(s: Strip): Mixed[] {
    return s.bad.map((b) => this.clash(b, 'strip', s));
  }
  /** lead(화면): 첫 칸에 모아 적을 칸들. 좁은 탭에서 이름이 한 글자씩 꺾이지 않게 */
  private tables(csv = false): LightSheet['tables'] {
    const { got } = this;
    const say = mixText;
    const all = (l: Mixed[]): string => l.map(say).join('\n');
    const n = (mm: number): string => (csv ? num(mm / this.per, this.inch ? 3 : 1, this.comma) : this.n(mm));
    const w = (v: number): string => (csv ? num(v, 2, this.comma) : fmtNum(v, 1));
    const heads = (k: keyof typeof HEADS, units: Readonly<Record<number, string>>): string[] => HEADS[k].map((s, i) => (units[i] ? `${uiText(s)}(${units[i]})` : uiText(s)));
    const { unit } = this;
    if (!got) return [];
    const buys = this.shopping();
    return [
      { name: uiText(NAMES.strips), heads: heads('strips', { 4: unit, 5: unit, 6: unit, 7: 'W' }), nums: new Set([4, 5, 6, 7]), lead: 4, rows: got.strips.map((s) => [say(this.lampName(s.lamp)), say(this.plankName(s.plank)), uiText(FACES[s.plank.board.a][s.side]), csv ? String(s.nth + 1) : mixText([`${fmtCount(s.nth + 1)}번째 토막`]), n(s.cut), n(s.tape), n(s.dark), got.lamps[s.lamp]!.tape!.watt === null ? '' : w(s.watt), all(this.stripFinds(s))]) },
      { name: uiText(NAMES.places), heads: heads('places', { 2: 'W', 3: 'W', 4: 'W' }), nums: new Set([2, 3, 4]), lead: 2, rows: got.places.map((p, i) => [`${say(this.placeName(i))}${p.driver?.name ? ` · ${p.driver.name}` : ''}`, p.plank ? say(this.plankName(p.plank)) : '', p.load === null ? '' : w(p.load), p.room === null ? '' : w(p.room), p.load === null || p.room === null ? '' : w(p.room - p.load), all([...p.bad.map((b) => this.clash(b, 'place')), ...[this.splitText(p)].filter((m) => m.length), ...p.lacks.map((k): Mixed => [LACKS[k]])])]) },
      { name: uiText(NAMES.wires), heads: heads('wires', { 2: unit }), nums: new Set([2]), lead: 2, rows: got.wires.map((x) => [say(this.wireName(x)), say(this.placeName(x.to)), x.stuck ? '' : n(this.wireLong(x)), x.holes.map((i) => String(i + 1)).join(', '), all([...(x.stuck ? [[STUCK[x.stuck]] as Mixed] : []), ...(x.under ? [['가구의 밑으로 나와 지나감: 밖에서 보일 수 있음'] as Mixed] : []), ...x.bad.map((b) => this.clash(b, 'hole'))])]) },
      { name: uiText(NAMES.holes), heads: heads('holes', { 3: unit }), nums: new Set([3, 4]), lead: 3, rows: got.holes.map((x, i) => [String(i + 1), say(this.part(x.k)), say(this.at(x)), n(x.d), String(x.n), all(x.bad.map((b) => this.clash(b, 'hole')))]) },
      { name: uiText(NAMES.buys), heads: heads('buys', { 1: unit }), nums: new Set(csv ? [1, 2, 3] : []), lead: 1, rows: [
        ...buys.profiles.flatMap(({ profile, pieces, lot }) => pieces.map((p, i) => [say(this.itemName(profile, '이름 없는 프로파일')), n(p.long), String(p.n), i || !lot ? '' : String(lot.count)])),
        ...buys.tapes.flatMap(({ tape, pieces, lot }) => pieces.map((p, i) => [say(this.itemName(tape, '이름 없는 띠')), n(p.long), String(p.n), i || !lot ? '' : String(lot.count)])),
        ...buys.drivers.map(({ driver, n: k }) => [say(this.itemName(driver, '이름 없는 안정기')), '', '', String(k)]),
      ] },
    ];
  }
  private shopping(): Buys {
    return buysOf(this.got!, this.book);
  }
  /** 발주에 넣을 이름과 수 */
  private buyList(): KeptLight['buy'] {
    const { profiles, tapes, drivers } = this.shopping();
    const name = (x: { name: string }, none: string, long?: number): string => [x.name || uiText(none), ...(long === undefined ? [] : [this.len(long)])].join(' · ');
    return [
      ...profiles.flatMap(({ profile, lot, caps }): KeptLight['buy'] => [...(lot?.count ? [[name(profile, '이름 없는 프로파일', profile.bar!), lot.count] as [string, number]] : []), ...(caps ? [[`${profile.name || uiText('이름 없는 프로파일')} · ${uiText('끝마개')}`, caps] as [string, number]] : [])]),
      ...tapes.map(({ tape, lot, long }): [string, number] => (lot?.count ? [name(tape, '이름 없는 띠', tape.roll!), lot.count] : [name(tape, '이름 없는 띠', 1000), Math.ceil(long / 1000 - 1e-6)])),
      ...drivers.map(({ driver, n }): [string, number] => [name(driver, '이름 없는 안정기'), n]),
    ].filter(([, n]) => n > 0);
  }
  private buy(l: KeptLight['buy']): void {
    void this.keep.remember(() => { const k = { ...this.kept, buy: l }; return { light: someLight(k) ? k : undefined }; }).then(() => { this.host.bought(); this.redraw(); this.land(l.length ? 'unbuy' : 'buy'); });
  }
  private table(t: LightSheet['tables'][number]): HTMLElement[] {
    return t.rows.length ? [h('h4', { class: 'nest-head', ...SKIP }, t.name), h('div', { class: 'sets-table paint-table', role: 'group', tabindex: '0', 'aria-label': t.name, 'data-i18n-keep': 'aria-label', ...SKIP }, tableOf(t))] : [];
  }
  /** 빈 것들의 말. 조명과 안정기마다 어느 것인지 적는다 */
  private lackLines(): Mixed[] {
    const { got } = this;
    const by = (name: Mixed, l: readonly Lack[]): Mixed[] => l.map((k) => mix`${put(name)}: ${F(uiText(LACKS[k]))}`);
    return [...got!.lamps.flatMap((l, i) => by(this.lampName(i), l.lacks.filter((k) => !got!.lacks.includes(k)))), ...got!.places.flatMap((p, i) => by(this.placeName(i), p.lacks)), ...got!.switches.flatMap((s, i) => by(this.switchName(i), s.lacks)), ...got!.lacks.map((k): Mixed => [LACKS[k]])];
  }
  private answered(): HTMLElement[] {
    const { got, busy, failed, stops } = this;
    const said = h('p', { class: 'cmp-status', role: 'status', ...SKIP }, ...mixNodes(busy === 'look' ? ['조명을 셈하는 중…'] : busy === 'make' ? ['홈과 구멍을 내는 중…'] : this.said));
    const wrong = failed.length ? [h('p', { class: 'nest-error', role: 'alert', ...SKIP }, ...mixNodes(failed))] : [];
    if (!got || !this.kept.lamps.length) return [...wrong, said];
    const lacks = this.lackLines();
    const bad = isBad(got);
    const alone = got.lamps.flatMap((l, i) => l.bad.map((b) => mix`${put(this.lampName(i))}: ${put(this.clash(b, 'strip'))}`));
    // 용량을 모르는 띠가 있으면 합을 적지 않는다: 0이 아니다
    const watts = got.strips.every((s) => got.lamps[s.lamp]!.tape?.watt != null) ? got.strips.reduce((m, s) => m + s.watt, 0) : null;
    const buys = this.buyList();
    const had = this.kept.buy;
    const same = had.length === buys.length && buys.every(([name, k], i) => had[i]![0] === name && had[i]![1] === k);
    const list = (title: string, l: Mixed[], cls: string): HTMLElement[] => (l.length ? [h('h4', { class: 'nest-head' }, title), h('ul', { class: `nest-lots ${cls}`, ...SKIP }, ...l.map((m) => h('li', {}, ...mixNodes(m))))] : []);
    const { slack, kerf } = this.book;
    const loose: Mixed[] = [...(slack === null && got.wires.length ? [['전선마다 더할 여분을 넣지 않아 길의 길이만 적음'] as Mixed] : []), ...(this.shopping().profiles.some((p) => p.profile.bar !== null) && kerf === null ? [['프로파일을 자르는 톱날의 폭을 넣지 않아 파는 길이에 앉히지 않음'] as Mixed] : []), ...this.shopping().profiles.flatMap((p) => (p.lot?.over.length ? [['파는 길이보다 긴 프로파일이 있음: 토막을 나누거나 이어야 함'] as Mixed] : [])), ...this.shopping().tapes.flatMap((p) => (p.lot?.over.length ? [['한 감보다 긴 띠가 있음'] as Mixed] : [])), ...(got.holes.some((x) => x.n > 1) ? [['구멍 하나에 전선이 여럿 지나감: 그 지름에 들어가는지는 보지 않음'] as Mixed] : [])];
    const note = this.host.note?.() ?? [];
    return [
      h('p', { class: 'cmp-status', role: 'status', ...SKIP }, ...mixNodes(joinMixed([[`조명 ${fmtCount(got.strips.length)}토막`], ...(watts === null ? [] : [[`모두 ${this.watt(watts)}`] as Mixed]), [bad ? '부딪히거나 모자란 것이 있음' : lacks.length ? '값이 빈 것이 있음' : '넣은 값으로 셈한 것에는 부딪히는 것이 없음']]))),
      ...list('비어서 셈하지 않은 것', lacks, 'light-lacks'), ...list('살필 것', alone, 'niche-bad'),
      ...this.tables().flatMap((t) => this.table(t)),
      ...list('보지 않은 것', loose, ''),
      ...this.pics().map(({ name, svg }) => h('figure', { class: 'put-pic' }, h('figcaption', SKIP, name), h('div', { class: 'hinge-pic', 'aria-hidden': 'true', html: svg }))),
      hint(KEY),
      h('p', { class: 'hint' }, PROMISE),
      ...(note.length ? [h('p', { class: 'hint', ...SKIP }, ...mixNodes(note))] : []),
      ...(stops.length ? list('파거나 뚫지 못한 것', stops, 'niche-bad') : []),
      ...wrong,
      h('div', { class: 'file-acts' }, this.button('open', '홈과 구멍을 낸 가구로 보기', () => void this.build(), { disabled: !!busy }), this.button('gather', '여러 현장 함께 재단에 더하기', () => void this.build(true), { disabled: !!busy }), this.button('see', this.shining ? '3D에서 지우기' : '3D에서 보기', () => { this.shining = !this.shining; if (this.shining) { this.shine(); this.host.reveal(); } else this.wipe(); this.redraw(); }, { 'aria-pressed': String(this.shining) })),
      h('div', { class: 'file-acts' }, ...(buys.length ? [this.button('buy', '발주 목록에 넣기', () => this.buy(buys), { disabled: same })] : []), ...(had.length ? [this.button('unbuy', '발주 목록에서 빼기', () => this.buy([]))] : []), this.button('print', '조명의 표와 그림 인쇄', () => this.print()), this.button('csv', 'CSV 받기', () => this.csv())),
      ...(had.length && !same ? [h('p', { class: 'hint' }, '발주 목록에 넣은 것이 지금 답과 다릅니다. 다시 넣으세요.')] : []),
      said,
      ...(busy === 'make' ? [h('progress', { max: 1, 'aria-label': '홈과 구멍을 내는 중…', style: 'width:100%' })] : []),
    ];
  }

  // ───────────────────────── 그림 ─────────────────────────

  /** 홈이나 구멍을 낼 판마다와, 가구마다 앞에서 본 전선 */
  private pics(): { name: string; svg: string }[] {
    const { got, model } = this;
    if (!got || !model) return [];
    const out: { name: string; svg: string }[] = [];
    const boards = new Map<number, { unit: number; board: Plank['board'] }>();
    for (const s of got.strips) boards.set(s.plank.k, s.plank);
    for (const x of got.holes) if (!boards.has(x.k)) boards.set(x.k, x);
    for (const [k, { unit, board }] of boards) {
      const { a, u, v, lo, hi } = board;
      const { q } = model.units[unit]!.sight.of(k);
      const flat: [number, number][] = [];
      for (let t = 0; t < q.length; t += 9) if ([0, 3, 6].every((c) => q[t + c + a]! > hi[a] - 0.05)) for (const c of [0, 3, 6]) flat.push([q[t + c + u]! - lo[u], q[t + c + v]! - lo[v]]);
      out.push({ name: mixText(joinMixed([this.part(k), [LOOKS[a]]])), svg: boardPic(flat, [hi[u] - lo[u], hi[v] - lo[v]],
        got.strips.filter((s) => s.plank.k === k && s.tape > 0).map((s) => ({ u0: s.body.lo[u] - lo[u], u1: s.body.hi[u] - lo[u], v0: s.body.lo[v] - lo[v], v1: s.body.hi[v] - lo[v], back: (a === 1) === (s.side === 1), bad: s.bad.length > 0 })),
        got.holes.filter((x) => x.k === k).map((x) => ({ u: x.at[u] - lo[u], v: x.at[v] - lo[v], d: x.d, bad: x.bad.length > 0 })), this.n) });
    }
    // 나란히 닿아 전선이 이어 지나는 가구들은 한 그림이다
    for (const group of new Set(got.wires.filter((w) => w.path.length).map((w) => got.rowOf[w.unit]!))) {
      const units = model.units.flatMap((_, i) => (got.rowOf[i] === group ? [i] : []));
      const { sight } = model.units[group]!;
      const names = units.flatMap((i) => { const own = model.units[i]!.unit; return own ? [[F(unitText(own))] as Mixed] : []; });
      const wires = got.wires.filter((w) => got.rowOf[w.unit] === group && w.path.length);
      const used = new Set(wires.flatMap((w) => w.holes));
      const near = new Set([...units.flatMap((i) => model.units[i]!.ask.own), ...[...used].map((i) => got.holes[i]!.k)]);
      const box = ({ lo, hi }: { lo: V3; hi: V3 }): [number, number, number, number] => [lo[0], hi[0], lo[2], hi[2]];
      out.push({ name: mixText(joinMixed([['앞에서 본 전선의 길'], ...names])), svg: wirePic({
        boards: [...near].map((k) => sight.of(k)).filter((s) => s.hi[1] - s.lo[1] > 45).map(box), lamps: got.strips.filter((s) => got.rowOf[s.plank.unit] === group && s.tape > 0).map((s) => box(s.body)),
        places: got.places.flatMap((p, i) => (p.body && wires.some((w) => w.to === i) ? [{ box: box(p.body), text: String(i + 1) }] : [])), wires: wires.map((w) => w.path.map((p) => [p[0], p[2]] as const)), holes: [...used].map((i) => got.holes[i]!).filter((x) => x.board.a !== 1).map((x) => [x.at[0], x.at[2]] as const),
      }) });
    }
    return out;
  }
  private wipe(): void {
    if (!this.marks) return;
    this.marks.remove();
    this.marks = null;
    this.host.overlay()?.set(MARK, null);
  }
  /** 조명과 전선, 안정기를 3D에 */
  private shine(): void {
    this.wipe();
    const [o, { model, got }] = [this.host.overlay(), this];
    if (!o || !model || !got) return;
    const world = (unit: number, p: V3): V3 => { const { frame } = model.units[unit]!.sight; return [0, 1, 2].map((c) => model.base[c]! + (frame[0][c]! * p[0] + frame[1][c]! * p[1] + frame[2][c]! * p[2]) / model.mm) as V3; };
    const lamps = got.strips.filter((s) => s.tape > 0).map((s): [V3, V3] => { const { r } = waysOf(s.plank.board); const { a } = s.plank.board; const mid = s.body.lo.map((v, c) => (v + s.body.hi[c]!) / 2) as V3; mid[a] = s.side ? s.plank.board.hi[a] : s.plank.board.lo[a]; const [p, q] = [[...mid] as V3, [...mid] as V3]; [p[r], q[r]] = [s.from, s.to]; return [world(s.plank.unit, p), world(s.plank.unit, q)]; });
    const wires = got.wires.flatMap((w) => w.path.slice(1).map((p, k): [V3, V3] => [world(w.unit, w.path[k]!), world(w.unit, p)]));
    const boxes = got.places.flatMap((p) => { const b = p.body; if (!b) return []; const at = (k: number): V3 => world(p.plank!.unit, [k & 1 ? b.hi[0] : b.lo[0], k & 2 ? b.hi[1] : b.lo[1], k & 4 ? b.hi[2] : b.lo[2]]); return ([[0, 1], [0, 2], [0, 4], [3, 1], [3, 2], [3, 7], [5, 1], [5, 4], [5, 7], [6, 2], [6, 4], [6, 7]] as const).map(([i, j]): [V3, V3] => [at(i), at(j)]); });
    const g = (this.marks = svgEl('g', { class: 'light-marks' }));
    const rows = [[lamps, '#fbbf24', 11, 0.45], [lamps, '#fffbeb', 4, 1], [[...wires, ...boxes], '#ffffff', 5, 0.8], [wires, '#1d4ed8', 2.5, 1], [boxes, '#334155', 2, 1]] as const;
    const paths = rows.map(([, stroke, width, opacity]) => svgEl('path', { fill: 'none', stroke, 'stroke-width': width, 'stroke-opacity': opacity, 'stroke-linecap': 'round' }));
    g.append(...paths);
    o.svg.append(g);
    o.set(MARK, (f) => rows.forEach(([lines], i) => paths[i]!.setAttribute('d', lines.map(([p, q]) => { const s = screenSegment(f, p, q); return s ? `M${s[0].toFixed(1)} ${s[1].toFixed(1)}L${s[2].toFixed(1)} ${s[3].toFixed(1)}` : ''; }).join(''))));
  }

  // ───────────────────────── 짓기 ─────────────────────────

  /** 앞의 고침을 지은 가구에서 다시 셈하고 낸다. 열었으면 true */
  async redo(): Promise<boolean> {
    this.opened = true;
    if (!this.got || this.made !== this.inputs()) void this.run();
    await this.last.settled();
    return this.build(false, true);
  }
  /** 열었으면 true. linked: 차례로 짓는 중이라 다른 고침을 다시 부르지 않는다 */
  private async build(gather = false, linked = false): Promise<boolean> {
    if (this.busy || !this.model || !this.got) return false;
    const { got, model } = this;
    this.stops = [];
    const why = lacksOf(got).length ? '빈 값을 먼저 넣으세요.' : isBad(got) ? '부딪히거나 모자란 것을 먼저 고치세요. 버릴 판의 도면이 나가지 않게 열지 않습니다.' : '';
    if (why) { this.failed = [why]; this.redraw(); return false; }
    if (!linked && this.host.chain?.(gather)) return false;
    const { cuts, from } = cutsOf(got, model);
    if (!cuts.length) { this.failed = ['팔 홈도 뚫을 구멍도 없습니다.']; this.redraw(); return false; }
    const ask: FitAsk = { adds: [], cuts };
    const turn = ++this.turn;
    const alive = (): boolean => turn === this.turn;
    let ok = false;
    [this.busy, this.failed, this.said] = ['make', [], []];
    this.redraw();
    try {
      const file = await this.host.make(ask, (f) => { const bar = this.body?.querySelector('progress'); if (bar && alive()) bar.value = f; });
      if (!alive()) return false;
      this.busy = '';
      if ('why' in file) this.failed = file.why;
      else if (file.fitted?.stops.length) {
        this.stops = file.fitted.stops.map(({ cut, why: k }) => { const x = from[cut]!; return mix`${put(x.strip === undefined ? [`구멍 ${fmtCount(x.hole! + 1)}`] : this.stripName(x.strip))}: ${F(uiText(STOPS[k]))}`; });
        this.failed = ['파거나 뚫지 못한 것이 있어 열지 않았습니다. 자리나 크기를 고치세요.'];
      } else {
        const name = mixText(joinMixed([[F(baseName(this.d.name).replace(/\.[^./\\]+$/, ''))], ['조명의 홈을 낸 것']]));
        if (gather) {
          const no = await this.host.gather(file, name, JSON.stringify(ask), ask);
          if (!alive()) return false;
          if (no) this.failed = no;
          else this.said = ['「여러 현장 함께 재단」에 더했습니다'];
        } else { this.host.open(file, name, JSON.stringify(ask), ask); ok = true; }
      }
    } catch (e) {
      console.error(e);
      if (!alive()) return false;
      [this.busy, this.failed] = ['', ['가구를 짓지 못했습니다.']];
    }
    this.redraw();
    this.land(gather ? 'gather' : 'open');
    return ok;
  }

  // ───────────────────────── 내기 ─────────────────────────

  private sheet(csv = false): LightSheet {
    const { spare, left, hole, back, slack } = this.book;
    const given = ([['spare', spare, '%'], ['left', left, ''], ['hole', hole, ''], ['back', back, ''], ['slack', slack, '']] as const).flatMap(([k, v, unit]) => (v === null ? [] : [`${uiText(RULE[k])}: ${unit ? fmtNum(v, 1) : this.len(v)}`]));
    const lacks = this.lackLines().map(mixText);
    return { title: this.d.name, notes: [uiText(PROMISE), uiText(KEY), given.join(' · '), ...(lacks.length ? [`${uiText('비어서 셈하지 않은 것')}: ${lacks.join(' · ')}`] : []), ...this.got!.lamps.flatMap((l, i) => l.bad.map((b) => mixText(mix`${put(this.lampName(i))}: ${put(this.clash(b, 'strip'))}`)))], tables: this.tables(csv), pics: csv ? [] : this.pics() };
  }
  /** 633차: 작업 묶음에 넣을 쪽. 단 조명이 없으면 null */
  async pack(alive: () => boolean): Promise<HTMLElement | null> {
    if (this.empty) return null;
    const ok = await this.ready();
    if (!alive()) return null;
    if (!ok) throw new Error(FAILED);
    return h('div', { class: 'print-steps print-checks print-hinges' }, lightPage(this.sheet()));
  }
  private print(): void {
    if (!this.got) return;
    const [w, tall] = PAPERS[loadPaper(this.d.units)]!;
    printPages(h('div', { class: 'print-sheet print-steps print-checks print-hinges', 'aria-hidden': 'true', ...SKIP, translate: 'no' }, h('style', {}, nicheStyle(w, tall)), lightPage(this.sheet())));
  }
  private csv(): void {
    if (!this.got) return;
    const name = nameOf(this.d.name, '-lighting.csv');
    save(lightCsv(this.sheet(true), this.comma), name);
    this.host.track('csv');
    this.said = [F(name)];
    this.redraw();
  }

  // ───────────────────────── 633차: 가구마다 확인 · 조립 설명서 ─────────────────────────

  private unitOf(unit: number): Told['unit'] {
    return this.model!.units[unit]!.unit;
  }
  /** 조명과 안정기, 스위치, 전선, 구멍마다의 답을 가구마다의 말로 */
  tell(): Told[] {
    const { got } = this;
    if (!got || !this.model) return [];
    const out: Told[] = [];
    const one = (unit: Told['unit'], key: string, names: Mixed, finds: readonly Mixed[], lacks: readonly Lack[]): void => { const go: Goto = { view: 'light', key }; const item = (text: Mixed): Item => ({ names: [names], text, go }); out.push({ unit, kind: 'lamp', n: 1, finds: finds.map(item), blinds: lacks.map((k) => item([LACKS[k]])) }); };
    got.lamps.forEach((l, i) => {
      const units = new Set<Told['unit']>(l.planks.map((p) => this.unitOf(p.unit)));
      // 달 판이 지금의 가구에 없으면 어느 가구의 것인지 모른다
      for (const unit of units.size ? units : ['loose' as const]) {
        const own = got.strips.flatMap((s, k) => (s.lamp === i && this.unitOf(s.plank.unit) === unit ? [{ s, k }] : []));
        one(unit, `lamp-${i}-plank`, this.lampName(i), [...l.bad.map((b) => this.clash(b, 'strip')), ...own.flatMap(({ s }) => this.stripFinds(s))], [...l.lacks, ...got.lacks.filter((k) => !l.lacks.includes(k))]);
        for (const w of got.wires) if (own.some((x) => x.k === w.strip) && (w.stuck || w.bad.length)) one(unit, 'rule-back', this.wireName(w), [...(w.stuck ? [[STUCK[w.stuck]] as Mixed] : []), ...w.bad.map((b) => this.clash(b, 'hole'))], []);
      }
    });
    got.places.forEach((p, i) => one(p.plank ? this.unitOf(p.plank.unit) : 'loose', `place-${i}-driver`, this.placeName(i), p.bad.map((b) => this.clash(b, 'place')), p.lacks));
    got.switches.forEach((s, i) => one(s.plank ? this.unitOf(s.plank.unit) : 'loose', `switch-${i}-plank`, this.switchName(i), s.bad.map((b) => this.clash(b, 'hole')), s.lacks));
    got.wires.forEach((w) => { if (w.sw >= 0 && (w.stuck || w.bad.length)) one(this.unitOf(w.unit), 'rule-back', this.wireName(w), [...(w.stuck ? [[STUCK[w.stuck]] as Mixed] : []), ...w.bad.map((b) => this.clash(b, 'hole'))], []); });
    got.holes.forEach((x, i) => { if (x.bad.length) one(this.unitOf(x.unit), 'rule-hole', [`구멍 ${fmtCount(i + 1)}`], x.bad.map((b) => this.clash(b, 'hole')), []); });
    return out;
  }
  /** 그 칸으로. 접혔으면 편다 */
  goTo(key: string): void {
    const el = this.body?.querySelector<HTMLElement>(`[data-light="${key}"]`) ?? this.body?.querySelector<HTMLElement>('[data-light="lamp-add"]');
    const fold = el?.closest('details');
    if (fold) fold.open = true;
    el?.focus({ preventScroll: true });
    el?.scrollIntoView?.({ block: 'center' });
  }
  /** 조립 설명서가 쓸 것: 조명과 전선, 구멍의 자리를 장면의 좌표(× mm)로. cut: 홈과 구멍을 낸 가구에서 부른다 */
  threads(cut: boolean): Threads {
    const { got, model } = this;
    if (!got || !model) return { lamps: [], wires: [], lacks: true, bad: false, uncut: !cut };
    const spot = (unit: number, p: readonly number[], own = unit): Spot => { const { frame } = model.units[unit]!.sight; return { unit: model.units[own]!.unit?.no ?? 0, at: [0, 1, 2].map((c) => model.base[c]! * model.mm + frame[0][c]! * p[0]! + frame[1][c]! * p[1]! + frame[2][c]! * p[2]!) as V3 }; };
    /** 그 부품이 든 가구 */
    const homeOf = (k: number, unit: number): number => { const i = model.units.findIndex((u) => u.ask.own.includes(k)); return i < 0 ? unit : i; };
    const mid = ({ lo, hi }: { lo: V3; hi: V3 }): number[] => lo.map((v, c) => (v + hi[c]!) / 2);
    const on = got.strips.flatMap((s, k) => (s.tape > 0 ? [k] : []));
    return {
      lamps: on.map((k) => { const s = got.strips[k]!; const { a } = s.plank.board; const at = mid(s.body); at[a] = (s.plank.board.lo[a] + s.plank.board.hi[a]) / 2; return { ...spot(s.plank.unit, at, homeOf(s.plank.k, s.plank.unit)), text: joinMixed([this.stripName(k), [FACES[a][s.side]], [`프로파일 ${this.len(s.cut)}`], [`띠 ${this.len(s.tape)}`]]) }; }),
      wires: got.wires.map((w) => {
        const p = got.places[w.to]!;
        const from = w.strip >= 0 ? got.strips[w.strip]!.plank : got.switches[w.sw]!.plank!;
        const seat = (q: Plank): Spot => spot(q.unit, mid(q.board), homeOf(q.k, q.unit));
        return {
          text: joinMixed([mix`${put(this.wireName(w))} → ${put(this.placeName(w.to))}`, ...(w.stuck ? [] : [[this.len(this.wireLong(w))] as Mixed])]), lamp: w.strip < 0 ? -1 : on.indexOf(w.strip), stuck: !!w.stuck,
          holes: w.holes.map((i) => { const x = got.holes[i]!; return spot(x.unit, x.at, homeOf(x.k, x.unit)); }),
          ends: [seat(from), ...(p.plank ? [seat(p.plank)] : [])], path: w.path.map((q) => spot(w.unit, q).at),
        };
      }),
      lacks: lacksOf(got).length > 0, bad: isBad(got), uncut: !cut && cutsOf(got, model).cuts.length > 0,
    };
  }

  render(el: HTMLElement): void {
    if (!this.list) return;
    this.book = loadLights(safeStorage());
    this.bad.clear();
    this.live = h('div', { class: 'paint-live' });
    this.shape = JSON.stringify([!!this.model, this.got?.lamps.map((l) => l.rooms.length)]);
    this.body = h('div', { class: 'nest hinges lights' },
      hint('선반 밑과 옷장 속에 다는 LED 조명마다 홈의 자리와 프로파일 · 띠를 자를 길이, 안정기까지 전선이 지나갈 구멍, 안정기의 남는 용량을 냅니다. 모형 파일은 고치지 않습니다.'),
      this.fold('items', '프로파일 · 띠 · 안정기의 표', true, () => this.itemsForm()),
      this.fold('lamps', '조명을 달 자리', true, () => this.lampsForm()),
      this.fold('places', '안정기와 스위치의 자리', true, () => this.placesForm()),
      h('p', { class: 'nest-error', id: 'light-error', role: 'alert', hidden: true, ...SKIP }),
      ...(this.lost ? [hint('적은 것을 이 브라우저에 기억하지 못했습니다. 이 창에서만 씁니다.')] : []),
      this.live,
      hint(HOW));
    el.append(groupSection('가구 속의 조명', this.body));
    this.live.replaceChildren(...this.answered());
    if (this.opened && !this.got && !this.busy && !this.failed.length) void this.run();
  }
}
