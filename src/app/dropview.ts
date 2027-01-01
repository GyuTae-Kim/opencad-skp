/**
 * 633차: 「판 부품」 탭의 「위에서 놓는 인덕션과 개수대」(누를 때 받는 조각) — 설명서에서 옮긴 기구의 치수를 상판에 놓아, 밑의 옆판 · 가로대 · 선반 · 서랍(뺀 자리까지)과 얼마나 부딪히는지, 상판 끝까지 얼마나 남는지, 어느 쪽으로 얼마나 옮기면 되는지를 말하고, 상판의 구멍과 파낸 가로대를 낸 가구를 짓는다. 셈은 dropjob.ts, 그림과 종이는 droppaper.ts, 기억은 dropstore.ts, 뚫고 파내는 것은 워커의 convert/fit.ts다.
 * 전에는 상판에 구멍을 낼 수는 있어도(625차) 그 밑에 무엇이 있는지는 구멍의 둘레 20 mm만 보아, 본체가 옆판이나 서랍에 걸리는 것을 놓을 때에야 알았다.
 *
 * - 표는 비어 있다: 앱은 기구의 치수와 띄울 거리를 짐작하지도 넣어 두지도 않는다. 비었으면 그 견줌을 하지 않고 무엇이 비었는지 말한다
 * - 걸리거나 모자란 것이 있거나, 꼭 드는 값이 비었으면 구멍을 낸 가구를 열지 않는다: 버릴 상판의 도면이 나가지 않게
 * - 열과 물, 환기가 넉넉한지, 전기 규정은 보지 않는다고 화면과 종이에 함께 적는다. 모형 파일은 고치지 않는다
 * - 기억은 처음 모형의 것 하나다(keep). 크기를 바꾸거나 벽에 맞춘 가구에서도 그 가구로 다시 셈한다. 상판을 나누는 이음은 여기서 낸 구멍을 피한다(차례는 deeds.ts)
 */
import type { MeshFile } from '../convert/rules';
import type { V3 } from '../convert/remesh';
import type { Obstacle } from '../convert/roomy';
import { pace } from './apartmesh';
import { LastRun, type Model, modelFor, partsName, settled } from './checkjob';
import type { SkpDoc } from './doc';
import { h } from './dom';
import { type Box, type Blind, type Bump, buysOf, cutsOf, dropAll, type DropGot, isBad, type Lack, type Misfit, named, openingsIn, SIDES, type Side, STOPPING, topsOver, type Zone } from './dropjob';
import { type DropLine, type DropSheet, dropCsv, dropPage, dropSvgs, dropTable, listOf, picture } from './droppaper';
import { blankDrop, type Drop, type DropBook, type DropKind, type DropSeat, editDrops, freshDrop, type How, HOWS, type KeptDrop, KINDS, loadDrops, MOST, type N, type Rule, RULES, type Size, SIZES, someDrop, ZERO } from './dropstore';
import { printPages } from './exporter';
import { fileText as F, joinMixed, mix, type Mixed } from './filetext';
import { baseName, fmtCount, fmtNum } from './format';
import type { FurnView, Unit } from './furnview';
import type { GoodsView } from './goodsview';
import { type Plank, planksOf } from './holejob';
import { mixNodes, mixText, uiText } from './i18n';
import { readPrice } from './money';
import { lotMark } from './neststore';
import { safeStorage } from './backdrop';
import { nicheStyle } from './nichepaper';
import { type Overlay, screenSegment, svgEl } from './overlay';
import { unitText } from './owners';
import { groupSection, hint } from './panel';
import { loadPaper } from './paperstore';
import { nameOf, num, save } from './partscsv';
import { put } from './platetext';
import { PAPERS } from './printscale';
import type { FitAsk, FitStop, PlateList } from './protocol';
import type { Goto, Item, Told } from './surveyjob';
import { topRings } from './topjob';
import { loadTops } from './topstore';
import { plainUnit, usesDecimalComma } from './units';

export interface DropHost {
  goods(): Promise<GoodsView | null>;
  overlay(): Overlay | null;
  /** 3D에서 고른 것에 든 부품들 */
  picked(): number[];
  make(ask: FitAsk, step: (f: number) => void): Promise<MeshFile | { why: Mixed }>;
  open(file: MeshFile, name: string, key: string, ask: FitAsk): void;
  gather(file: MeshFile, name: string, key: string, ask: FitAsk): Promise<Mixed | null>;
  light(own: readonly number[]): void;
  reveal(): void;
  track(format: 'csv'): void;
  /** 발주에 넣은 것이 달라졌다 */
  bought(): void;
  /** 답이 달라졌다 */
  fresh?(): void;
  /** 함께 고칠 것이 더 있으면 그것까지 차례로 짓는 일을 맡고 true */
  chain?(gather: boolean): boolean;
  note?(): Mixed;
}
const SKIP = { 'data-i18n-skip': '' };
const FAILED = '기구의 자리를 셈하지 못했습니다.';
const MARK = 'drop';
const KIND: Readonly<Record<DropKind, string>> = { hob: '인덕션이나 쿡탑', sink: '개수대' };
const SIZE: Readonly<Record<Size, string>> = {
  w: '본체의 폭', d: '본체의 깊이(앞뒤)', h: '상판의 윗면에서 본체의 밑까지', c: '구멍의 폭', e: '구멍의 깊이(앞뒤)', r: '구멍의 귀의 반지름', f: '테두리의 바깥 폭', g: '테두리의 바깥 깊이(앞뒤)',
  front: '구멍에서 상판의 앞 끝까지', back: '구멍에서 상판의 뒤 끝까지', side: '구멍에서 상판의 옆 끝까지', under: '본체의 밑에 비울 높이', air: '본체의 둘레에 비울 틈',
  px: '배수구: 본체의 왼쪽 끝에서', py: '배수구: 본체의 앞 끝에서', pd: '배수관과 트랩의 지름', ph: '본체의 밑에서 트랩의 밑까지', qx: '전선: 본체의 왼쪽 끝에서', qy: '전선: 본체의 앞 끝에서',
  ox: '구멍의 왼쪽 변에서 본체의 왼쪽 끝까지(비우면 가운데)', oy: '구멍의 앞 변에서 본체의 앞 끝까지(비우면 가운데)',
};
/** 칸을 놓는 차례: 본체의 자리는 구멍의 크기 다음에 */
const FIRST: readonly Size[] = ['w', 'd', 'h', 'c', 'e', 'ox', 'oy'];
const FORM: readonly Size[] = [...FIRST, ...SIZES.filter((k) => FIRST.indexOf(k) < 0)];
const PIPE: ReadonlySet<Size> = new Set(['px', 'py', 'pd', 'ph']);
const RULE: Readonly<Record<Rule, string>> = { gap: '두 기구의 구멍 사이에 띄울 거리', slack: '파낼 자리의 둘레에 둘 여유', keep: '파낸 판에 남길 폭' };
const HOW: Readonly<Record<How, string>> = { mid: '밑의 장의 가운데', unit: '다른 가구의 가운데(후드를 단 장)', hand: '밑의 장의 끝에서 잰 자리', hole: '상판에 이미 난 구멍' };
const LACKS: Readonly<Record<Lack, string>> = {
  item: '놓을 기구를 고르지 않음', unit: '밑의 장을 고르지 않았거나 지금의 가구에 없음', top: '그 장 위에 놓인 상판을 찾지 못함', hole: '구멍의 폭과 깊이를 넣지 않음', x: '장의 끝에서 구멍의 가운데까지를 넣지 않았거나 상판의 밖임', y: '상판의 앞 끝에서 구멍까지를 넣지 않음. 기구의 표에서 앞 끝까지의 거리를 넣어도 됩니다', to: '가운데를 맞출 가구를 고르지 않음', had: '상판에서 그 구멍을 찾지 못함',
};
const BLINDS: Readonly<Record<Blind, string>> = {
  body: '본체의 크기를 모두 넣지 않아 밑의 것과 부딪히는지 보지 않음', rim: '테두리의 크기를 넣지 않아 구멍을 덮는지와 상판 밖으로 나가는지 보지 않음', front: '앞 끝까지 띄울 거리를 넣지 않음', back: '뒤 끝까지 띄울 거리를 넣지 않음', side: '옆 끝까지 띄울 거리를 넣지 않음', under: '본체의 밑에 비울 높이를 넣지 않음. 비우지 않아도 되면 0을 넣으세요', air: '본체의 둘레에 비울 틈을 넣지 않음. 설명서에 없으면 0을 넣으세요',
  drain: '배수구의 자리와 크기를 모두 넣지 않아 배수관이 걸리는지 보지 않음', gap: '두 기구의 사이에 띄울 거리를 넣지 않음', seam: '「상판을 나누고 잇기」에 구멍에서 이음까지의 거리를 넣지 않음', r: '구멍의 귀의 반지름을 넣지 않음. 뾰족한 귀면 0을 넣으세요', slack: '파낼 자리의 둘레에 둘 여유를 넣지 않음. 두지 않으면 0을 넣으세요', keep: '파낸 판에 남길 폭을 넣지 않아 남는 폭이 넉넉한지 보지 않음',
};
const MISFITS: Readonly<Record<Misfit, string>> = { big: '본체가 구멍보다 커서 들어가지 않음', beyond: '본체가 구멍의 변 밖으로 나가 들어가지 않음. 구멍의 변에서 본체까지의 거리를 보세요', rim: '테두리가 구멍보다 크지 않아 걸치지 못하고 빠짐', tight: '이미 난 구멍이 본체보다 작아 들어가지 않음', loose: '이미 난 구멍이 테두리보다 커서 걸치지 못함', round: '귀의 반지름이 구멍의 반보다 큼' };
const ZONES: Readonly<Record<Zone, string>> = { body: '본체와 겹침', air: '본체의 둘레에 비울 자리에 있음', under: '본체의 밑에 비울 자리에 있음', drain: '배수관의 자리에 있음', rim: '테두리를 놓을 자리에 있음' };
const WAYS: Readonly<Record<Side, string>> = { front: '앞으로', back: '뒤로', left: '왼쪽으로', right: '오른쪽으로' };
const ENDS: Readonly<Record<Side, string>> = { front: '앞', back: '뒤', left: '왼쪽', right: '오른쪽' };
const STOPS: Readonly<Record<FitStop['why'], string>> = { miss: '그 자리에 판이 없음', edge: '판의 끝에 걸침', hit: '다른 구멍이나 홈에 걸침' };
const PROMISE = '넣은 크기로 부딪히는지와 남는 거리만 봅니다. 열과 물이 새는지, 바람이 넉넉히 나가는지, 전기 규정, 설명서의 다른 조건은 보지 않습니다. 자르기 전에 기구의 설명서와 견주세요.';
const KEY = '본체는 넣은 자리에(비웠으면 구멍의 가운데에) 있는 것으로 보고, 배수관은 각진 상자로 봅니다. 서랍은 상자의 깊이만큼 다 뺄 때까지 지나는 자리를 봅니다. 판에 그리지 않은 나사와 벽은 모릅니다.';

export class DropView {
  private list: PlateList | null = null;
  private turn = 0;
  private opened = false;
  private busy: '' | 'look' | 'make' = '';
  private failed: Mixed = [];
  private said: Mixed = [];
  private model: Model | null = null;
  private planks: Plank[] = [];
  private got: DropGot[] | null = null;
  private made = '';
  private book: DropBook = loadDrops(safeStorage());
  private lost = false;
  private stops: Mixed[] = [];
  private readonly bad = new Map<string, string>();
  private readonly folds: Record<string, boolean> = {};
  private readonly fills = new Map<string, () => (Node | string)[]>();
  private live: HTMLElement | null = null;
  private body: HTMLElement | null = null;
  private marks: SVGGElement | null = null;
  private shining = false;
  private shape = '';
  private readonly last = new LastRun();

  /** keep: 넣은 것을 기억하는 데(고친 가구면 처음 모형의 것) */
  constructor(private readonly host: DropHost, private readonly d: SkpDoc, private readonly furn: FurnView, private readonly keep: FurnView = furn) {}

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
  /** 이음에서 구멍까지의 거리는 「상판을 나누고 잇기」에 넣은 것이다 */
  private get seam(): N {
    return loadTops(safeStorage(), this.inch).hole;
  }
  private inputs(): string {
    return JSON.stringify([loadDrops(safeStorage()), this.seam, { ...this.kept, buy: [] }, this.furn.kept?.ways]);
  }
  /** 다른 화면에서 고친 값이 여기의 답에 들었으면 다시 셈한다 */
  recheck(): void {
    if (this.opened && this.got && this.made !== this.inputs()) void this.run();
  }
  /** 놓을 기구가 없다 */
  get empty(): boolean {
    return !this.keep.kept?.drop?.seats.length;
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

  private get kept(): KeptDrop {
    return structuredClone(this.keep.kept?.drop ?? freshDrop());
  }
  private run(): Promise<void> {
    return this.last.begin(this.look());
  }
  private async look(): Promise<void> {
    const turn = ++this.turn;
    const alive = (): boolean => turn === this.turn;
    const { list, d, furn } = this;
    if (!list) return;
    [this.busy, this.failed] = ['look', []];
    this.book = loadDrops(safeStorage());
    this.redraw();
    try {
      if (!(await furn.ready()) || !(await this.keep.ready())) throw new Error('가구를 나누지 못함');
      const goods = await this.host.goods();
      const counted = !!(await goods?.ready());
      if (!alive()) return;
      if (!this.model) {
        const model = await modelFor(d, list, furn, counted ? goods!.items() : [], alive);
        if (!alive() || !model) return;
        [this.model, this.planks] = [model, planksOf(model, list, furn).planks];
      }
      const made = this.inputs();
      // 상자보다 아주 큰 앞판도 그 서랍의 것으로(점검과 같다)
      const ways = new Map(furn.kept?.ways);
      const got = await pace(dropAll({ model: settled(this.model, (key) => ways.get(key) ?? '').model, planks: this.planks, book: this.book, kept: this.kept, seam: this.seam }), alive);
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
  private size(l: readonly number[]): string {
    return `${l.map((v) => this.n(v)).join(' × ')} ${this.unit}`;
  }
  private part(k: number): Mixed {
    const { model, list, furn } = this;
    return model!.irons.get(k) ?? (furn.aparts[model!.aparts[k]![0]!]!.row < 0 ? ['판이 아닌 것'] : partsName(model!, list!, furn, [k]));
  }
  private itemName(x: Pick<Drop, 'name' | 'kind'>): Mixed {
    return x.name ? [F(x.name)] : [KIND[x.kind]];
  }
  private seatName(i: number): Mixed {
    const item = named(this.book.items, this.kept.seats[i]?.item ?? '');
    return joinMixed([[`자리 ${fmtCount(i + 1)}`], ...(item ? [this.itemName(item)] : [])]);
  }
  private unitName(unit: Unit | null): Mixed {
    return unit ? [F(unitText(unit))] : ['가구'];
  }
  private where({ unit, plank }: DropGot): Mixed {
    if (unit < 0) return [];
    return joinMixed([this.unitName(this.model!.units[unit]!.unit), ...(plank ? [this.part(plank.k)] : [])]);
  }
  private bumpText(b: Bump): Mixed {
    const who = put(this.part(b.k));
    const zone = F(uiText(ZONES[b.zone]));
    if (b.pull !== undefined) return b.pull < 0.05 ? mix`서랍 ${who}: 닫은 채로도 걸림(${zone}). 겹친 높이 ${F(this.len(b.by[2]))}. 이 자리에서는 이 서랍을 쓰지 못함` : mix`서랍 ${who}: ${F(this.len(b.pull))} 빼면 걸림(${zone}). 겹친 높이 ${F(this.len(b.by[2]))}`;
    const c = b.carve;
    const dig = !c ? [] : c.how === 'cut' ? [['파내면 두 동강이 나거나 끝이 없어짐'] as Mixed] : b.dug ? [] : [mix`${F(uiText(c.how === 'hole' ? '속을 뚫으면' : '파내면'))} ${F(this.size([c.wide, c.deep]))}, 남는 폭 ${F(this.len(c.left))}`];
    return joinMixed([mix`${who}: ${zone}. 겹친 만큼은 옆 ${F(this.len(b.by[0]))}, 앞뒤 ${F(this.len(b.by[1]))}, 높이 ${F(this.len(b.by[2]))}`, ...dig]);
  }
  private digText(b: Bump): Mixed {
    const c = b.carve!;
    return mix`${put(this.part(b.k))}: ${F(uiText(c.how === 'hole' ? '속을 뚫기' : c.a === 2 ? '위에서 보아 따내기' : '앞에서 보아 따내기'))} ${F(this.size([c.wide, c.deep]))}, 남는 폭 ${F(this.len(c.left))}`;
  }
  private finds(x: DropGot): Mixed[] {
    const near = (side: Side): Mixed[] => { const m = x.margins[side]; return m && m.need !== null && m.by < m.need - 0.05 ? [mix`상판의 ${F(uiText(ENDS[side]))} 끝까지 ${F(this.len(m.by))}: 넣은 값 ${F(this.len(m.need))}보다 가까움`] : []; };
    return [
      ...x.misfits.map((m): Mixed => [MISFITS[m]]),
      ...(x.off ? [['구멍이 상판의 끝이나 다른 구멍에 걸치거나 상판의 밖임'] as Mixed] : []),
      ...SIDES.flatMap(near),
      ...(x.over > 0.05 ? [[`테두리가 상판의 끝에서 ${this.len(x.over)} 밖으로 나감`] as Mixed] : []),
      ...(x.seam && x.seam.need !== null && x.seam.by < x.seam.need - 0.05 ? [[`상판의 이음까지 ${this.len(x.seam.by)}: 넣은 값 ${this.len(x.seam.need)}보다 가까움`] as Mixed] : []),
      ...x.nears.flatMap((q): Mixed[] => [...(q.need !== null && q.by < q.need - 0.05 ? [q.by < 0 ? mix`${put(this.seatName(q.seat))}의 구멍과 겹침` : mix`${put(this.seatName(q.seat))}의 구멍까지 ${F(this.len(q.by))}: 넣은 값 ${F(this.len(q.need))}보다 가까움`] : []), ...(q.rims ? [mix`테두리가 겹침: ${put(this.seatName(q.seat))}`] : [])]),
      ...x.bumps.filter((b) => !b.dug).map((b) => this.bumpText(b)),
    ];
  }
  private blindText(x: DropGot): Mixed[] {
    return [...x.lacks.map((k): Mixed => [LACKS[k]]), ...x.blinds.map((k): Mixed => [BLINDS[k]])];
  }
  private state(x: DropGot): string {
    return x.lacks.length || !x.hole ? '자리를 내지 못함' : isBad(x) ? '걸리거나 모자란 것이 있음' : x.blinds.length ? '넣은 값으로 본 것에는 걸리는 것이 없으나 보지 않은 것이 있음' : '넣은 값으로 본 것에는 걸리는 것이 없음';
  }
  /** 걸린 데의 상자들(그 장의 틀) */
  private hits(x: DropGot): Box[] {
    const { sight } = this.model!.units[x.unit]!;
    return x.bumps.filter((b) => !b.dug).flatMap((b): Box[] => {
      const [z, s] = [x.boxes[b.zone], sight.of(b.k)];
      if (!z || b.pull) return [];
      const [lo, hi] = [z.lo.map((v, c) => Math.max(v, s.lo[c]!)) as V3, z.hi.map((v, c) => Math.min(v, s.hi[c]!)) as V3];
      return lo.every((v, c) => v < hi[c]!) ? [{ lo, hi }] : [];
    });
  }
  private svgs(x: DropGot): string[] {
    const { model } = this;
    if (!x.hole || !x.plank || !model) return [];
    const { sight } = model.units[x.unit]!;
    const all: Obstacle[] = model.solids.flatMap((_, k) => (k === x.plank!.k || model.rooms[k] ? [] : [{ id: k, seen: sight.of(k) }]));
    return dropSvgs(x, all, topRings(sight.of(x.plank.k).q) ?? [], this.hits(x), this.n);
  }
  private line(i: number, pics = true): DropLine {
    const x = this.got![i]!;
    const say = mixText;
    const { item, hole, margins: m } = x;
    const ways = F(x.moves.map((v) => `${uiText(WAYS[v.side])} ${this.len(v.by)}`).join(' / '));
    const pipe = (p: V3 | null, name: string): string[] => {
      if (!p || !hole) return [];
      const [what, left, low] = [uiText(name), this.len(p[0] - x.cab[0]), this.len(p[2] - x.floor)].map(F) as [ReturnType<typeof F>, ReturnType<typeof F>, ReturnType<typeof F>];
      if (!m.back) return [say(mix`${what}: 장의 왼쪽 끝에서 ${left}, 바닥에서 본체의 밑까지 ${low}`)];
      return [say(mix`${what}: 장의 왼쪽 끝에서 ${left}, 상판의 뒤 끝에서 ${F(this.len(m.back.by + hole.hi[1] - p[1]))}, 바닥에서 본체의 밑까지 ${low}`)];
    };
    const pipes = [...pipe(x.drain, '배수구'), ...pipe(x.wire, '전선')];
    const off = x.had && item && item.c !== null && item.e !== null && (Math.abs(x.had[0] - item.c) > 0.5 || Math.abs(x.had[1] - item.e) > 0.5) ? [say(mix`이미 난 구멍이 표의 구멍과 다름(표는 ${F(this.size([item.c, item.e]))}). 귀의 반지름은 보지 않음`)] : [];
    return {
      name: say(this.seatName(i)), where: say(this.where(x)), state: uiText(this.state(x)),
      hole: hole ? say(joinMixed([[F(this.size([hole.hi[0] - hole.lo[0], hole.hi[1] - hole.lo[1]]))], ...(!x.had && item!.r ? [[`귀의 반지름 ${this.len(item!.r)}`] as Mixed] : []), ...(x.had ? [['이미 난 구멍'] as Mixed] : [])])) : '',
      body: item && item.w !== null && item.d !== null && item.h !== null ? say(joinMixed([[F(this.size([item.w, item.d, item.h]))], ...(item.ox !== null ? [[`구멍의 왼쪽 변에서 ${this.len(item.ox)}`] as Mixed] : []), ...(item.oy !== null ? [[`구멍의 앞 변에서 ${this.len(item.oy)}`] as Mixed] : [])])) : '',
      at: hole ? say(joinMixed([mix`장의 왼쪽 끝에서 구멍의 왼쪽 변까지 ${F(this.len(hole.lo[0] - x.cab[0]))}`, ...(m.front ? [mix`상판의 앞 끝에서 구멍의 앞 변까지 ${F(this.len(m.front.by))}`] : []), ])) : '',
      edges: SIDES.some((k) => m[k]) ? say(joinMixed([...SIDES.flatMap((k) => (m[k] ? [mix`${F(uiText(ENDS[k]))} ${F(this.len(m[k].by))}${m[k].seam ? F(`(${uiText('이음')})`) : ''}`] : [])), ...(x.thin !== null ? [[`가장 얇은 데 ${this.len(x.thin)}`] as Mixed] : []), ...x.nears.filter((q) => q.by >= 0).map((q) => mix`${put(this.seatName(q.seat))}의 구멍까지 ${F(this.len(q.by))}`)])) : '',
      pipes: pipes.join('\n'), finds: this.finds(x).map(say),
      moves: !isBad(x) || !hole || x.had || x.misfits.length ? '' : say(x.moves.length ? (x.moves.length > 1 ? mix`${ways} 가운데 하나만큼 옮기면 본 것이 모두 비어 있음` : mix`${ways} 옮기면 본 것이 모두 비어 있음`) : ['한 쪽으로 곧게 옮겨서는 모두 비는 자리가 없음']),
      digs: x.bumps.filter((b) => b.dug).map((b) => say(this.digText(b))), blinds: this.blindText(x).map(say),
      notes: [...off, ...(x.drawn.length ? [say(mix`이미 그려 둔 그 기구로 보고 견주지 않은 것: ${put(joinMixed(x.drawn.map((k) => this.part(k)), ', '))}`)] : [])], svgs: pics ? this.svgs(x) : [],
    };
  }
  private sheet(pics = true): DropSheet {
    const given = RULES.flatMap((k) => (this.book[k] === null ? [] : [`${uiText(RULE[k])}: ${this.len(this.book[k])}`]));
    return { title: this.d.name, notes: [uiText(PROMISE), uiText(KEY), ...(given.length ? [given.join(' · ')] : [])], lines: this.got!.map((_, i) => this.line(i, pics)) };
  }

  // ───────────────────────── 고치기 ─────────────────────────

  private editBook(f: (b: DropBook) => void, again = ''): void {
    this.lost = !editDrops(safeStorage(), f);
    this.book = loadDrops(safeStorage());
    [this.said, this.stops] = [[], []];
    if (again) for (const id of [again, 'seats']) this.refold(id);
    void this.run();
  }
  private async editKept(f: (k: KeptDrop) => void, again = '', land = ''): Promise<void> {
    [this.said, this.stops] = [[], []];
    // 자리는 가구 번호로 적는다: 고친 파일에서 번호가 밀리지 않게
    this.keep.pin();
    await this.keep.remember(() => { const k = this.kept; f(k); return { drop: someDrop(k) ? k : undefined }; });
    if (again) this.refold(again);
    if (land) this.land(land);
    void this.run();
  }
  private button(key: string, name: string, run: () => void, more: Record<string, string | boolean | undefined> = {}): HTMLButtonElement {
    const b = h('button', { class: 'mini-btn', type: 'button', 'data-drop': key, disabled: this.busy === 'make', ...more }, name);
    b.addEventListener('click', run);
    return b;
  }
  /** 길이의 칸. 비우면 넣지 않은 것이다 */
  private number(key: string, name: Mixed, value: N, zero: boolean, set: (v: N) => void): HTMLElement {
    const x = h('input', { type: 'text', inputmode: 'decimal', class: 'nest-input', 'data-drop': key, maxlength: '12', autocomplete: 'off', spellcheck: 'false' });
    x.value = value === null ? '' : num(value / this.per, this.inch ? 4 : 2, this.comma);
    x.addEventListener('change', () => {
      const typed = x.value.trim();
      const got = typed ? readPrice(typed, this.comma) : null;
      const v = got === null ? null : Number(got) * this.per;
      const why = typed && (v === null || (zero ? v < 0 : v <= 0)) ? (zero ? '값을 읽지 못했습니다. 0이나 0보다 큰 수를 넣으세요.' : '값을 읽지 못했습니다. 0보다 큰 수를 넣으세요.') : v !== null && v > MOST.long ? `${fmtCount(Math.floor(MOST.long / this.per))}보다 크지 않은 수를 넣으세요.` : '';
      if (why) this.bad.set(key, why); else this.bad.delete(key);
      if (why) { x.setAttribute('aria-invalid', 'true'); x.setAttribute('aria-describedby', 'drop-error'); } else for (const a of ['aria-invalid', 'aria-describedby']) x.removeAttribute(a);
      this.tellBad();
      if (!why) set(v);
    });
    return h('label', { class: 'nest-field' }, h('span', SKIP, ...mixNodes(mix`${put(name)}(${F(this.unit)})`)), x);
  }
  private tellBad(): void {
    const error = this.body?.querySelector<HTMLElement>('#drop-error');
    const [first] = this.bad.values();
    if (error) { error.hidden = !first; error.textContent = first ? uiText(first) : ''; }
  }
  private select(key: string, name: Mixed, options: readonly (readonly [string, Mixed])[], value: string, set: (v: string) => void): HTMLElement {
    const x = h('select', { class: 'nest-input', 'data-drop': key, ...SKIP }, ...options.map(([v, m]) => h('option', { value: v }, mixText(m))));
    x.value = value;
    x.addEventListener('change', () => set(x.value));
    return h('label', { class: 'nest-field' }, h('span', SKIP, ...mixNodes(name)), x);
  }
  private fold(id: string, title: string, fill: () => (Node | string)[]): HTMLElement {
    this.fills.set(id, fill);
    const el = h('details', { class: 'nest-turns', open: this.folds[id] ?? true }, h('summary', { 'data-drop': `fold-${id}` }, title), h('div', { 'data-drop-part': id }, ...fill()));
    el.addEventListener('toggle', () => { this.folds[id] = el.open; });
    return el;
  }
  /** 묶음 하나만 다시 그리고, 앞의 칸으로 돌아간다 */
  private refold(id: string): void {
    const el = this.body?.querySelector<HTMLElement>(`[data-drop-part="${id}"]`);
    if (!el) return;
    const old = document.activeElement as HTMLElement | null;
    const at = old && el.contains(old) ? old.dataset.drop : undefined;
    el.replaceChildren(...this.fills.get(id)!());
    if (at) (el.querySelector<HTMLElement>(`[data-drop="${at}"]`) ?? el.querySelector<HTMLElement>('button'))?.focus({ preventScroll: true });
  }
  private land(key: string): void {
    this.body?.querySelector<HTMLElement>(`[data-drop="${key}"]`)?.focus({ preventScroll: true });
  }

  // ── 표 ──

  /** 이름으로 부르므로 같은 이름이 둘이면 뒤의 것에 번호를 붙인다 */
  private freeName(name: string, i: number): string {
    const taken = new Set(this.book.items.flatMap((x, k) => (k === i ? [] : [x.name])));
    let out = name;
    for (let k = 2; taken.has(out); k++) out = `${name.slice(0, MOST.name - 5)} (${k})`.trim();
    return out;
  }
  private itemForm(x: Drop, i: number): HTMLElement {
    const id = `item-${i}`;
    const name = h('input', { type: 'text', class: 'nest-input', 'data-drop': `${id}-name`, maxlength: String(MOST.name), autocomplete: 'off', spellcheck: 'false' });
    name.value = x.name;
    name.addEventListener('change', () => {
      const [was, now] = [lotMark(this.book.items[i]!.name), this.freeName(name.value.trim(), i)];
      // 이름의 지문으로 고른 것이라 고른 데도 함께 바꾼다
      if (this.kept.seats.some((s) => s.item === was)) void this.keep.remember(() => { const k = this.kept; for (const s of k.seats) if (s.item === was) s.item = lotMark(now); return { drop: k }; });
      this.editBook((b) => { b.items[i]!.name = now; }, 'items');
    });
    return h('fieldset', { class: 'nest-lot' }, h('legend', SKIP, ...mixNodes(this.itemName(x))), h('div', { class: 'nest-fields' },
      h('label', { class: 'nest-field' }, h('span', {}, '이름'), name),
      this.select(`${id}-kind`, ['갈래'], KINDS.map((k) => [k, [KIND[k]]] as const), x.kind, (v) => this.editBook((b) => { b.items[i]!.kind = v as DropKind; }, 'items')),
      ...FORM.filter((k) => x.kind === 'sink' || !PIPE.has(k)).map((k) => this.number(`${id}-${k}`, [SIZE[k]], x[k], ZERO.has(k), (v) => this.editBook((b) => { b.items[i]![k] = v; })))),
      h('div', { class: 'file-acts' }, this.button(`${id}-del`, '빼기', () => { for (const k of [...this.bad.keys()]) if (k.startsWith('item-')) this.bad.delete(k); this.editBook((b) => { b.items.splice(i, 1); }, 'items'); this.land('item-add'); }, { 'aria-label': `${mixText(this.itemName(x))}: ${uiText('빼기')}`, 'data-i18n-keep': 'aria-label' })));
  }
  private itemsForm(): (Node | string)[] {
    const { items } = this.book;
    return [
      hint('기구의 설명서에서 옮기세요. 앱은 크기와 띄울 거리를 넣어 두지 않습니다. 깊이는 상판의 밑면이 아니라 윗면에서 잰 것입니다. 배수구와 전선의 자리는 비워도 나머지를 봅니다.'),
      ...items.map((x, i) => this.itemForm(x, i)),
      h('div', { class: 'file-acts' }, this.button('item-add', '기구 하나 더하기', () => { const i = items.length; const name = this.freeName('', i); this.editBook((b) => { b.items.push(blankDrop(name)); }, 'items'); this.land(`item-${i}-name`); }, { disabled: items.length >= MOST.items })),
      h('h4', { class: 'nest-head' }, '사이와 여유'),
      h('div', { class: 'nest-fields' }, ...RULES.map((k) => this.number(`rule-${k}`, [RULE[k]], this.book[k], true, (v) => this.editBook((b) => { b[k] = v; })))),
    ];
  }

  // ── 자리 ──

  /** 고르지 않았을 때의 장: 상판이 덮은 것 가운데 첫째 */
  private freshSeat(): DropSeat {
    const { model, planks, book } = this;
    const at = Math.max(0, model!.units.findIndex((_, i) => topsOver(model!, planks, i).length > 0));
    const last = this.kept.seats.at(-1);
    return { item: book.items.length === 1 ? lotMark(book.items[0]!.name) : '', unit: last?.unit ?? model!.units[at]?.unit?.no ?? 0, id: '', how: 'mid', x: null, y: null, far: [false, false], to: 0 };
  }
  private seatForm(x: DropSeat, i: number): HTMLElement {
    const key = `seat-${i}`;
    const { model, planks, book } = this;
    const set = (f: (s: DropSeat) => void, again = true): void => void this.editKept((k) => f(k.seats[i]!), again ? 'seats' : '');
    const units = model!.units.map(({ unit }): [string, Mixed] => [String(unit?.no ?? 0), this.unitName(unit)]);
    const at = model!.units.findIndex((u) => (u.unit?.no ?? 0) === x.unit);
    const tops = at < 0 ? [] : topsOver(model!, planks, at);
    const plank = tops.find((p) => p.id === x.id) ?? (x.id ? undefined : tops[0]);
    const holes = at < 0 || !plank ? [] : openingsIn(model!, at, plank);
    const none: [string, Mixed] = ['', ['고르세요']];
    const end = (id: string, label: string, on: boolean, names: readonly [string, string], f: (s: DropSeat, v: boolean) => void): HTMLElement => this.select(`${key}-${id}`, [label], names.map((s, k) => [String(k), [s]] as const), String(+on), (v) => set((s) => f(s, v === '1')));
    return h('fieldset', { class: 'nest-lot' }, h('legend', SKIP, ...mixNodes(this.seatName(i))), h('div', { class: 'nest-fields' },
      this.select(`${key}-item`, ['놓을 기구'], [...(named(book.items, x.item) ? [] : [none]), ...book.items.map((q): [string, Mixed] => [lotMark(q.name), this.itemName(q)])], named(book.items, x.item) ? x.item : '', (v) => set((s) => { s.item = v; })),
      ...(units.length > 1 || at < 0 ? [this.select(`${key}-unit`, ['밑의 장'], [...(at < 0 ? [none] : []), ...units], at < 0 ? '' : String(x.unit), (v) => set((s) => { [s.unit, s.id] = [Number(v), '']; if (s.how === 'hole') s.how = 'mid'; }))] : []),
      ...(tops.length > 1 || (x.id && !plank) ? [this.select(`${key}-top`, ['상판'], [...(plank ? [] : [none]), ...tops.map((p): [string, Mixed] => [p.id, this.part(p.k)])], plank?.id ?? '', (v) => { const p = tops.find((q) => q.id === v); if (p) this.host.light([...model!.aparts[p.k]!]); set((s) => { s.id = v; }); })] : []),
      this.select(`${key}-how`, ['옆으로 맞추기'], HOWS.filter((q) => q === x.how || (q === 'unit' ? units.length > 1 : q === 'hole' ? holes.length > 0 : true)).map((q) => [q, [HOW[q]]] as const), x.how, (v) => set((s) => { s.how = v as How; s.to = v === 'unit' ? (model!.units.find((u) => (u.unit?.no ?? 0) !== s.unit)?.unit?.no ?? 0) : 0; })),
      ...(x.how === 'unit' ? [this.select(`${key}-to`, ['가운데를 맞출 가구'], units.filter(([v]) => v !== String(x.unit)), String(x.to), (v) => set((s) => { s.to = Number(v); }))] : []),
      ...(x.how === 'hole' ? [this.select(`${key}-to`, ['이미 난 구멍'], holes.map(({ rect: r }, k): [string, Mixed] => [String(k), [F(`${fmtCount(k + 1)}: ${this.size([r.hi[0] - r.lo[0], r.hi[1] - r.lo[1]])}`)]]), String(x.to), (v) => set((s) => { s.to = Number(v); }))] : []),
      ...(x.how === 'hand' ? [end('fx', '옆으로 재는 끝', x.far[0], ['장의 왼쪽 끝에서', '장의 오른쪽 끝에서'], (s, v) => { s.far[0] = v; }), this.number(`${key}-x`, ['그 끝에서 구멍의 가운데까지'], x.x, true, (v) => set((s) => { s.x = v; }, false))] : []),
      ...(x.how === 'hole' ? [] : [end('fy', '앞뒤로 재는 끝', x.far[1], ['상판의 앞 끝에서 앞 변까지', '상판의 뒤 끝에서 뒤 변까지'], (s, v) => { s.far[1] = v; }), this.number(`${key}-y`, [x.far[1] ? '상판의 뒤 끝에서 구멍까지' : '상판의 앞 끝에서 구멍까지(비우면 표의 거리)'], x.y, true, (v) => set((s) => { s.y = v; }, false))])),
      h('div', { class: 'file-acts' },
        this.button(`${key}-pick`, '3D에서 고른 것의 가운데에 맞추기', () => this.toPicked(i), { 'aria-label': mixText(mix`${put(this.seatName(i))}: ${put(['3D에서 고른 것의 가운데에 맞추기'])}`), 'data-i18n-keep': 'aria-label' }),
        this.button(`${key}-del`, '빼기', () => { for (const k of [...this.bad.keys()]) if (k.startsWith('seat-')) this.bad.delete(k); void this.editKept((k) => { k.seats.splice(i, 1); }, 'seats', 'seat-add'); }, { 'aria-label': mixText(mix`${put(this.seatName(i))}: ${put(['빼기'])}`), 'data-i18n-keep': 'aria-label' })));
  }
  /** 창이나 후드처럼 3D에서 고른 것의 가운데로: 장의 왼쪽 끝에서 잰 자리로 적는다 */
  private toPicked(i: number): void {
    const { model } = this;
    const seat = this.kept.seats[i];
    const at = model && seat ? model.units.findIndex((u) => (u.unit?.no ?? 0) === seat.unit) : -1;
    const own = new Set(this.host.picked());
    const l = at < 0 ? [] : model!.solids.flatMap((_, k) => (model!.aparts[k]!.some((a) => own.has(a)) ? [model!.units[at]!.sight.of(k)] : []));
    const cab = this.got?.[i]?.cab;
    if (!l.length || !cab || cab[1] <= cab[0]) { this.failed = ['창이나 후드를 3D에서 먼저 고르세요. 밑의 장과 상판도 있어야 합니다.']; return this.redraw(); }
    const mid = (l.reduce((m, s) => Math.min(m, s.lo[0]!), Infinity) + l.reduce((m, s) => Math.max(m, s.hi[0]!), -Infinity)) / 2;
    void this.editKept((k) => { const s = k.seats[i]!; [s.how, s.x, s.far[0]] = ['hand', +(mid - cab[0]).toFixed(3), false]; }, 'seats', `seat-${i}-x`);
  }
  private seatsForm(): (Node | string)[] {
    if (!this.model) return [hint(this.failed.length ? FAILED : '상판과 밑의 장을 찾는 중…')];
    const { kept } = this;
    const dig = h('input', { type: 'checkbox', 'data-drop': 'notch' });
    dig.checked = kept.notch;
    dig.addEventListener('change', () => void this.editKept((k) => { k.notch = dig.checked; }));
    return [
      hint('앞과 왼쪽은 밑의 장을 앞에서 본 것입니다. ㄱ자 상판이면 놓을 데의 밑에 있는 장을 고르세요.'),
      ...kept.seats.map((x, i) => this.seatForm(x, i)),
      h('div', { class: 'file-acts' }, this.button('seat-add', '놓을 자리 하나 더하기', () => { const i = this.kept.seats.length; const x = this.freshSeat(); void this.editKept((k) => { k.seats.push(x); }, 'seats', `seat-${i}-item`); }, { disabled: kept.seats.length >= MOST.seats })),
      h('label', { class: 'prow opt' }, dig, h('span', { class: 'name', ...SKIP }, ...mixNodes(['상판 바로 밑의 가로대와 윗판은 파낸다']))),
    ];
  }

  // ───────────────────────── 답 ─────────────────────────

  private redraw(): void {
    const { live } = this;
    if (!live) return;
    const old = document.activeElement as HTMLElement | null;
    const at = old && live.contains(old) ? old.dataset.drop : undefined;
    live.replaceChildren(...this.answered());
    // 넣는 칸은 판을 처음 찾았을 때만 다시 그린다
    const shape = String(!!this.model);
    if (shape !== this.shape) { this.shape = shape; this.refold('seats'); }
    if (at) live.querySelector<HTMLElement>(`[data-drop="${at}"]`)?.focus({ preventScroll: true });
  }
  private answered(): HTMLElement[] {
    const { got, busy, failed, stops } = this;
    const said = h('p', { class: 'cmp-status', role: 'status', ...SKIP }, ...mixNodes(busy === 'look' ? ['기구의 자리를 셈하는 중…'] : busy === 'make' ? ['구멍을 내는 중…'] : this.said));
    const wrong = failed.length ? [h('p', { class: 'nest-error', role: 'alert', ...SKIP }, ...mixNodes(failed))] : [];
    if (!got?.length || got.length !== this.kept.seats.length) return [...wrong, said];
    const buys = buysOf(got);
    const had = this.kept.buy;
    const same = had.length === buys.length && buys.every(([name, k], i) => had[i]![0] === name && had[i]![1] === k);
    const note = this.host.note?.() ?? [];
    return [
      ...got.map((x, i) => {
        const r = this.line(i);
        return h('section', { class: `hinge-card drop-card${x.hole && !isBad(x) ? '' : ' is-bad'}`, ...SKIP }, h('h4', { class: 'nest-head' }, r.name, ' ', h('small', {}, r.where)), h('p', x.hole && !isBad(x) ? {} : { class: 'fit-no' }, h('b', {}, r.state)), listOf(r), r.svgs.length ? h('div', { class: 'niche-pics', 'aria-hidden': 'true' }, ...r.svgs.map(picture)) : '');
      }),
      hint(KEY), h('p', { class: 'hint' }, PROMISE),
      ...(note.length ? [h('p', { class: 'hint', ...SKIP }, ...mixNodes(note))] : []),
      ...(stops.length ? [h('h4', { class: 'nest-head' }, '뚫거나 파내지 못한 것'), h('ul', { class: 'nest-lots niche-bad', ...SKIP }, ...stops.map((m) => h('li', {}, ...mixNodes(m))))] : []),
      ...wrong,
      h('div', { class: 'file-acts' }, this.button('open', '구멍을 낸 가구로 보기', () => void this.build(), { disabled: !!busy }), this.button('gather', '여러 현장 함께 재단에 더하기', () => void this.build(true), { disabled: !!busy }), this.button('see', this.shining ? '3D에서 지우기' : '3D에서 보기', () => { this.shining = !this.shining; if (this.shining) { this.shine(); this.host.light(this.hitParts()); this.host.reveal(); } else this.wipe(); this.redraw(); }, { 'aria-pressed': String(this.shining) })),
      h('div', { class: 'file-acts' }, ...(buys.length ? [this.button('buy', '발주 목록에 넣기', () => this.buy(buys), { disabled: same })] : []), ...(had.length ? [this.button('unbuy', '발주 목록에서 빼기', () => this.buy([]))] : []), this.button('print', '기구의 자리 인쇄', () => this.print()), this.button('csv', 'CSV 받기', () => this.csv())),
      ...(had.length && !same ? [h('p', { class: 'hint' }, '발주 목록에 넣은 것이 지금 답과 다릅니다. 다시 넣으세요.')] : []),
      said,
      ...(busy === 'make' ? [h('progress', { max: 1, 'aria-label': '구멍을 내는 중…', style: 'width:100%' })] : []),
    ];
  }
  private buy(l: KeptDrop['buy']): void {
    void this.keep.remember(() => { const k = { ...this.kept, buy: l }; return { drop: someDrop(k) ? k : undefined }; }).then(() => { this.host.bought(); this.redraw(); this.land(l.length ? 'unbuy' : 'buy'); });
  }

  // ───────────────────────── 3D ─────────────────────────

  /** 걸린 부품들(없으면 상판) */
  private hitParts(): number[] {
    const { got, model } = this;
    const own = (got ?? []).flatMap((x) => x.bumps.filter((b) => !b.dug).map((b) => b.k));
    return [...new Set(own.length ? own : (got ?? []).flatMap((x) => (x.plank ? [x.plank.k] : [])))].flatMap((k) => model!.aparts[k]!);
  }
  private wipe(): void {
    if (!this.marks) return;
    this.marks.remove();
    this.marks = null;
    this.host.overlay()?.set(MARK, null);
  }
  /** 본체와 구멍, 비울 자리, 걸린 데를 3D에 */
  private shine(): void {
    this.wipe();
    const [o, { model, got }] = [this.host.overlay(), this];
    if (!o || !model || !got) return;
    const edges = (unit: number, { lo, hi }: Box): [V3, V3][] => {
      const { frame } = model.units[unit]!.sight;
      const at = (k: number): V3 => { const p = [k & 1 ? hi[0] : lo[0], k & 2 ? hi[1] : lo[1], k & 4 ? hi[2] : lo[2]]; return [0, 1, 2].map((c) => model.base[c]! + (frame[0][c]! * p[0]! + frame[1][c]! * p[1]! + frame[2][c]! * p[2]!) / model.mm) as V3; };
      return ([[0, 1], [0, 2], [0, 4], [3, 1], [3, 2], [3, 7], [5, 1], [5, 4], [5, 7], [6, 2], [6, 4], [6, 7]] as const).map(([i, j]): [V3, V3] => [at(i), at(j)]);
    };
    const seen = got.filter((x) => x.hole);
    const body = seen.flatMap((x) => [...(x.boxes.body ? edges(x.unit, x.boxes.body) : []), ...edges(x.unit, { lo: [x.hole!.lo[0], x.hole!.lo[1], x.z[0]], hi: [x.hole!.hi[0], x.hole!.hi[1], x.z[1]] })]);
    const free = seen.flatMap((x) => [x.boxes.under, x.boxes.drain].flatMap((b) => (b ? edges(x.unit, b) : [])));
    const hits = seen.flatMap((x) => this.hits(x).flatMap((b) => edges(x.unit, b)));
    const g = (this.marks = svgEl('g', { class: 'drop-marks' }));
    const rows = [[[...body, ...free, ...hits], '#ffffff', 5, 0.8], [free, '#b45309', 1.5, 1], [body, '#1d4ed8', 2.5, 1], [hits, '#dc2626', 3.5, 1]] as const;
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
    const why = got.some((x) => x.lacks.length || !x.hole || x.blinds.some((b) => STOPPING.has(b))) ? '빈 값을 먼저 넣으세요.' : got.some(isBad) ? '걸리거나 모자란 것을 먼저 고치세요. 버릴 상판의 도면이 나가지 않게 열지 않습니다.' : '';
    if (why) { this.failed = [why]; this.redraw(); return false; }
    if (!linked && this.host.chain?.(gather)) return false;
    const { ask, from, dug } = cutsOf(got, model);
    if (!ask.cuts.length && !ask.notches) { this.failed = ['낼 구멍도 파낼 것도 없습니다. 이미 난 구멍에 그대로 놓입니다.']; this.redraw(); return false; }
    const turn = ++this.turn;
    const alive = (): boolean => turn === this.turn;
    let ok = false;
    [this.busy, this.failed, this.said] = ['make', [], []];
    this.redraw();
    try {
      const file = await this.host.make(ask, (f) => { const bar = this.body?.querySelector('progress'); if (bar && alive()) bar.value = f; });
      if (!alive()) return false;
      this.busy = '';
      const stuck = 'why' in file ? [] : [...(file.fitted?.stops ?? []).map(({ cut, why: k }) => ({ at: from[cut]!, k })), ...(file.fitted?.whole ?? []).map(({ notch, why: k }) => ({ at: dug[notch]!, k }))];
      if ('why' in file) this.failed = file.why;
      else if (stuck.length) {
        this.stops = stuck.map(({ at, k }) => mix`${put(this.seatName(at.seat))} · ${put(this.part(at.k))}: ${F(uiText(STOPS[k]))}`);
        this.failed = ['뚫거나 파내지 못한 것이 있어 열지 않았습니다. 자리를 바꾸거나 모형에서 그 판을 고치세요.'];
      } else {
        const name = mixText(joinMixed([[F(baseName(this.d.name).replace(/\.[^./\\]+$/, ''))], ['기구의 구멍을 낸 것']]));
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

  /** 작업 묶음에 넣을 쪽. 놓을 기구가 없으면 null */
  async pack(alive: () => boolean): Promise<HTMLElement | null> {
    if (this.empty) return null;
    const ok = await this.ready();
    if (!alive()) return null;
    if (!ok) throw new Error(FAILED);
    return h('div', { class: 'print-steps print-checks print-hinges' }, dropPage(this.sheet()));
  }
  /** 설치도에 넣을 표. 놓을 기구가 없으면 null */
  async brief(cls: string): Promise<HTMLElement | null> {
    return this.empty || !(await this.ready()) ? null : dropTable(this.sheet(false), cls);
  }
  private print(): void {
    if (!this.got) return;
    const [w, tall] = PAPERS[loadPaper(this.d.units)]!;
    printPages(h('div', { class: 'print-sheet print-steps print-checks print-hinges', 'aria-hidden': 'true', ...SKIP, translate: 'no' }, h('style', {}, nicheStyle(w, tall)), dropPage(this.sheet())));
  }
  private csv(): void {
    if (!this.got) return;
    const name = nameOf(this.d.name, '-drop-in.csv');
    save(dropCsv(this.sheet(false), this.comma), name);
    this.host.track('csv');
    this.said = [F(name)];
    this.redraw();
  }
  /** 놓을 자리마다의 답을 가구마다의 말로 */
  tell(): Told[] {
    const { got, model } = this;
    if (!got || !model) return [];
    return got.map((x, i): Told => {
      const go: Goto = { view: 'drop', key: `seat-${i}-item` };
      const one = (text: Mixed): Item => ({ names: [this.seatName(i)], text, go });
      return { unit: x.unit < 0 ? 'loose' : model.units[x.unit]!.unit, kind: 'drop', n: 1, finds: this.finds(x).map(one), blinds: this.blindText(x).map(one) };
    });
  }
  /** 그 칸으로. 접혔으면 편다 */
  goTo(key: string): void {
    const el = this.body?.querySelector<HTMLElement>(`[data-drop="${key}"]`) ?? this.body?.querySelector<HTMLElement>('[data-drop="seat-add"]');
    const fold = el?.closest('details');
    if (fold) fold.open = true;
    el?.focus({ preventScroll: true });
    el?.scrollIntoView?.({ block: 'center' });
  }

  render(el: HTMLElement): void {
    if (!this.list) return;
    this.book = loadDrops(safeStorage());
    this.bad.clear();
    this.live = h('div', { class: 'paint-live' });
    this.shape = String(!!this.model);
    this.body = h('div', { class: 'nest hinges drops' },
      hint('인덕션이나 개수대처럼 상판에 구멍을 내고 위에서 놓는 기구의 자리를 봅니다. 본체가 밑의 옆판이나 가로대, 서랍에 걸리는지와 상판 끝까지 얼마나 남는지, 걸리면 얼마나 옮기거나 파내면 되는지 말합니다. 모형 파일은 고치지 않습니다.'),
      this.fold('items', '기구의 표', () => this.itemsForm()),
      this.fold('seats', '놓을 자리', () => this.seatsForm()),
      h('p', { class: 'nest-error', id: 'drop-error', role: 'alert', hidden: true, ...SKIP }),
      ...(this.lost ? [hint('적은 것을 이 브라우저에 기억하지 못했습니다. 이 창에서만 씁니다.')] : []),
      this.live,
      hint('상판을 나누는 이음은 「상판을 나누고 잇기」에 넣은 거리만큼 여기서 낸 구멍에서 떨어집니다.'));
    el.append(groupSection('위에서 놓는 인덕션과 개수대', this.body));
    this.live.replaceChildren(...this.answered());
    if (this.opened && !this.got && !this.busy && !this.failed.length) void this.run();
  }
}
