/**
 * 604차: 「판 부품」 탭의 「만들기 전 점검」(누를 때 받는 조각) — 판을 자르고 나서야 알게 되는 것을 자르기 전에 한꺼번에 찾아 보이고, 그 자리를 3D에서 두 부품만으로 보이고, 표와 그림으로 인쇄하고 CSV로 낸다.
 * 전에는 파고든 부품과 짝이 없는 구멍만 「맞닿는 판과 구멍 맞춤」에 있었고, 구멍의 바닥이 얇은 것이나 서랍이 문에 걸리는 것은 도면을 하나씩 보며 셈해야 했다.
 *
 * - 찾고 글로 적는 것은 checkjob.ts다. 여기서는 값과 고른 것을 받고 보인다. 잘못이라고 말하지 않고 잰 값을 적는다. 하나도 없으면 무엇을 보았고 무엇을 보지 못했는지가 답이다
 * - 가까운 정도의 한계 · 문을 여는 각 · 쓰는 두께 · 볼 것은 작업장의 것이라 이 브라우저에 기억한다(파일마다가 아니라 어디서나). 문마다 고른 경첩의 쪽은 이 파일의 것으로 기억하고(605차 — keep.ts), 고친 파일의 같은 문에 잇고, 작업장의 표시와 함께 다른 기기로 옮긴다
 * - 618차: 하중에 처지는 판과 앞으로 넘어지는 가구(bearjob.ts)에 쓰는 하중 · 봐주는 처짐 · 누르는 힘도 여기에서 받는다. 재질마다의 탄성 계수와 밀도는 이 브라우저에(loadstore.ts — 밀도는 「포장과 출고」와 같은 것이다), 판마다 따로 넣은 무게는 이 파일의 것으로 기억한다. 셈한 판은 3D에 색으로 겹쳐 보인다
 * - 줄을 누르면 그 부품들만 남기고 그 자리로 간다. 3D 위의 띠에서 앞뒤 자리로 옮기고 끝낸다. 문이나 서랍은 걸린 자세를 테두리로 덧그린다. 문서는 바꾸지 않는다
 * - 원판과 원재는 「원판에 앉히기」와 「각재 자르기」에 적은 것을 그대로 쓴다
 */
import type { Box3, CameraState, IndexRange } from 'opencad-viewer3d';
import { cameraBasis, fitCamera } from 'opencad-viewer3d/camera';
import { boxOfTris, type Hinge } from '../convert/clash';
import { shapeOf } from '../convert/hide';
import type { V3 } from '../convert/remesh';
import { boxOf, pace, runsOf } from './apartmesh';
import { safeStorage } from './backdrop';
import type { BarView } from './barview';
import type { BearAsk, BearValues, Sagged } from './bearjob';
import { CHECKS, checkAll, type Door, type Find, heavyUnits, type Key, LB, LBF, KEYS, type Model, modelFor, type Moved, partsName, type Place, type Report, type Values, type Way } from './checkjob';
import type { SkpDoc } from './doc';
import { h } from './dom';
import { printPages } from './exporter';
import { fileText as F, joinMixed, mix, type Mixed, nameText } from './filetext';
import { fmtCount, fmtNum } from './format';
import type { FurnView } from './furnview';
import type { GoodsView } from './goodsview';
import { mixNodes, mixText, uiText } from './i18n';
import { WAY_KEYS } from './keep';
import { moreBtn } from './more';
import { editHeavy, loadHeavy } from './loadstore';
import { matMark } from './loadworld';
import { priceTyped, readPrice } from './money';
import type { NestView } from './nestview';
import { type Overlay, screenPoint, screenSegment, svgEl } from './overlay';
import { groupSection, hint } from './panel';
import { loadPaper, savePaper } from './paperstore';
import { nameOf, num, save, table, text } from './partscsv';
import { MARGIN, PAPERS } from './printscale';
import type { PlateLay, PlateList, PlateLoop } from './protocol';
import type { SetsView } from './setsview';
import type { Goto, Item, Kind, Told } from './surveyjob';
import { gather } from './sizeview';
import { type Fig, figOf, figSvg, viewFor } from './steplay';
import { normalizeRanges, subtractRanges } from './tree';
import { DEFAULT_UNITS, parseLength, plainUnit, usesDecimalComma, type UnitsDisplay } from './units';
import { keepViewOnHeightChange } from './view';

export interface CheckHost {
  goods(): Promise<GoodsView | null>;
  overlay(): Overlay | null;
  stage(): HTMLElement | null;
  /** 3D 보기의 보이기를 다시 맞춘다(그 끝에 cover를 부른다) */
  refresh(): void;
  fly(to: CameraState): void;
  camera(box: Box3): CameraState | null;
  /** 휴대폰이면 패널을 닫아 3D가 보이게, 탭으로 돌아가기 */
  reveal(): void;
  show(): void;
  /** 다른 묶음에서 강조하던 것을 푼다 */
  unlight(): void;
  track(format: 'csv'): void;
  /** 부품 번호를 적은 종이를 인쇄했다 */
  out(): void;
  /** 607차: 문을 여는 법을 고쳤다(조립 차례가 달라질 수 있다) */
  rehung?(): void;
  /** 626차: 답을 새로 냈거나, 다른 화면도 쓰는 밀도를 고쳤다 */
  fresh?(): void;
  /** 618차: 묶음이 접혔거나 목록이 바뀌어 여기에 말할 자리가 없을 때 */
  notify?(text: string): void;
  /** 613차: 철물 구멍의 틀로 견준 것(기억한 틀이 없으면 null)과, 틀이 달라졌는지 볼 글 */
  sets?(): Promise<Awaited<ReturnType<SetsView['finds']>>>;
  setsSign?(): string;
  /** 616차: 놓인 판의 자세 */
  layAt?(row: number, nth: number): PlateLay | null;
  /** 618차: 「크기를 바꾼 가구」에 그 가구의 새 폭을 넣는다 */
  widen?(no: number, mm: number, board?: number): void;
}

// ───────────────────────── 기억하는 값 ─────────────────────────

export const CHECK_KEY = 'opencad-skp.checks';
const MAIN = ['thin', 'edge', 'loose', 'angle', 'sizes', 'lap', 'pass', 'play'] as const;
/** 618차: 처짐과 넘어짐에 쓰는 것. 비우면 그 셈을 하지 않는다 */
const HEAVY = ['load', 'least', 'creep', 'ends', 'pull', 'push', 'high', 'hook'] as const;
/** 적는 차례. 늘리면 뒤에 더한다 */
const FIELDS = [...MAIN, ...HEAVY] as const;
/** 607차: 비우면 재기만 하는 하한들 */
const LEAST: readonly Field[] = ['lap', 'pass', 'play'];
type Field = (typeof FIELDS)[number];
type Side = 'mm' | 'in';
interface Kept {
  typed: Record<Field, string>;
  off: Key[];
}
/** 처음 값: 흔히 쓰는 컵 자리(변에서 3 mm)와 다보 자리가 걸리지 않는 값일 뿐이다 */
const FIRST: Readonly<Record<Side, Record<Field, string>>> = {
  mm: { thin: '2', edge: '3', loose: '3', angle: '90', sizes: '', lap: '', pass: '', play: '', load: '', least: '600', creep: '', ends: '', pull: '', push: '', high: '', hook: '' },
  in: { thin: '1/16', edge: '1/8', loose: '1/8', angle: '90', sizes: '', lap: '', pass: '', play: '', load: '', least: '600', creep: '', ends: '', pull: '', push: '', high: '', hook: '' },
};
const LABELS: Readonly<Record<Field, string>> = { thin: '남길 두께', edge: '구멍에서 변까지', loose: '떠 있다고 볼 틈', angle: '문을 여는 각', sizes: '쓰는 두께들', lap: '미닫이가 겹칠 폭의 하한', pass: '드나들 폭의 하한', play: '레일과의 틈의 하한', load: '선반의 하중', least: '봐주는 처짐: 폭의 몇 분의 1', creep: '오래 두어 더 처지는 곱', ends: '붙인 끝을 보는 법', pull: '서랍마다의 물건', push: '열린 문이나 서랍의 끝을 누르는 힘', high: '벽에 거는 높이(바닥에서)', hook: '건 장의 걸이: 위 끝에서' };
/** 길이가 아닌 칸의 단위 */
const UNITS: Readonly<Partial<Record<Field, readonly [mm: string, inch: string]>>> = { angle: ['°', '°'], load: ['kg/m²', 'lb/ft²'], pull: ['kg', 'lb'], push: ['N', 'lbf'], least: ['', ''], creep: ['', ''], ends: ['', ''] };
const LONG = 120;
const session: Partial<Record<Side, Kept>> = {};
const sideOf = (u: UnitsDisplay): Side => (['in', 'ft', 'yd'].includes(plainUnit(u).name) ? 'in' : 'mm');
function stored(): Record<string, unknown> | null {
  try {
    const all: unknown = JSON.parse(safeStorage()?.getItem(CHECK_KEY) ?? 'null');
    if (typeof all !== 'object' || all === null || Array.isArray(all)) return {};
    const { v } = all as { v?: unknown };
    return typeof v === 'number' && v > 1 ? null : (all as Record<string, unknown>);
  } catch {
    return {};
  }
}
const mmOf = (s: string, side: Side, comma: boolean): number | null => { const v = parseLength(s, { ...DEFAULT_UNITS, lengthUnit: side === 'in' ? 'inch' : 'mm' }, comma); return v !== null && v >= 0 ? v : null; };
/** 칸의 글 → 값(mm · 도). 읽지 못하면 null */
export function readField(field: Field, s: string, side: Side, comma: boolean): number | number[] | null {
  if (field === 'sizes') {
    // 소수점으로 쉼표를 쓰는 언어에서도 나눌 수 있게 쌍반점과 빈칸 두른 쉼표로도 나눈다
    const l = s.split(comma ? /;|,\s+/ : /[;,]/).map((x) => x.trim()).filter(Boolean).map((x) => mmOf(x, side, comma));
    return l.every((v): v is number => v !== null && v > 0) ? l : null;
  }
  if ((LEAST.includes(field) || (HEAVY as readonly string[]).includes(field)) && !s.trim()) return 0;
  if (field !== 'high' && field !== 'hook' && (HEAVY as readonly string[]).includes(field)) {
    const v = Number(readPrice(s, comma) ?? NaN);
    return v >= (field === 'creep' ? 1 : 0) ? v : null;
  }
  if (field !== 'angle') return mmOf(s, side, comma);
  const v = Number(s.normalize('NFKC').trim().replace(',', '.'));
  return s.trim() && v > 0 && v <= 180 ? v : null;
}
export function loadChecks(side: Side, comma: boolean): Kept {
  if (session[side]) return session[side];
  const mine = stored()?.[side];
  const { f, off } = (typeof mine === 'object' && mine !== null ? mine : {}) as { f?: unknown; off?: unknown };
  const typed = { ...FIRST[side] };
  FIELDS.forEach((k, i) => {
    const v = Array.isArray(f) ? (f[i] as unknown) : null;
    if (typeof v === 'string' && v.length <= LONG && readField(k, v, side, comma) !== null) typed[k] = v;
  });
  return (session[side] = { typed, off: KEYS.filter((k) => Array.isArray(off) && off.includes(k)) });
}
function saveChecks(side: Side, kept: Kept): void {
  session[side] = kept;
  const all = stored();
  if (!all) return;
  try {
    safeStorage()?.setItem(CHECK_KEY, JSON.stringify({ ...all, v: 1, [side]: { f: FIELDS.map((k) => kept.typed[k]), off: kept.off } }));
  } catch {
    // 이 창에서만 쓴다
  }
}
/** 시험에서 창을 새로 연 것처럼 */
export const forgetChecks = (): void => { delete session.mm; delete session.in; };

// ───────────────────────── 화면 ─────────────────────────

const SKIP = { 'data-i18n-skip': '' };
const WAYS: readonly (readonly [Way, string])[] = [['', '자동'], ['left', '왼쪽 경첩'], ['right', '오른쪽 경첩'], ['up', '위쪽 경첩'], ['down', '아래쪽 경첩'], ['slide', '옆으로 미는 문'], ['tie-left', '왼쪽 문짝에 이어 접음'], ['tie-right', '오른쪽 문짝에 이어 접음'], ['tie-up', '위쪽 문짝에 이어 접음'], ['tie-down', '아래쪽 문짝에 이어 접음'], ['still', '열지 않음']];
const READ: Readonly<Record<Hinge, string>> = { left: '왼쪽 경첩을 찾음', right: '오른쪽 경첩을 찾음', up: '위쪽 경첩을 찾음', down: '아래쪽 경첩을 찾음' };
/** 한 번에 그리는 줄의 수 */
const LINES = 60;
const FAILED = '점검하지 못했습니다.';
const HALTED = '만드는 동안 바뀐 것이 있어 인쇄하지 않았습니다. 다시 누르세요.';
const MARK = 'checks';
const TINT = 'sag';
/** 봐주는 만큼의 절반까지 · 봐주는 만큼까지 · 넘음 · 한계를 넣지 않음 */
const tintOf = ({ ratio }: Sagged): string => (ratio === null ? '#3b82f6' : ratio <= 0.5 ? '#16a34a' : ratio <= 1 ? '#eab308' : '#dc2626');
/** 그림의 칸(mm) */
const [GAP, TALL] = [6, 62];
/** 돌아가 볼 쪽을 고를 때 볼 삼각형의 수(넘으면 지금 보는 쪽 그대로), 81줄 가운데 이만큼 보이면 보이는 것이다 */
const [SOME, CLEAR] = [4000, 8];

export class CheckView {
  private list: PlateList | null = null;
  private shapes: readonly (readonly PlateLoop[])[] = [];
  private turn = 0;
  private opened = false;
  private busy = false;
  private failed = '';
  private model: Model | null = null;
  private report: Report | null = null;
  private readonly side: Side;
  private paper: string;
  /** 문마다 고른 경첩의 쪽. null이면 기억한 것을 아직 읽지 않았다 */
  private ways: Map<string, Way> | null = null;
  private shown = LINES;
  /** 3D에 보이는 자리: 찾은 것들의 몇째의 몇째 자리 */
  private at: { find: Find; place: number } | null = null;
  private marks: SVGGElement | null = null;
  private float: HTMLElement | null = null;
  private body: HTMLElement | null = null;
  /** 618차: 누운 판을 3D에 색으로 겹쳤나, 판마다의 칸을 몇 줄 보였나, 저장하지 못했나 */
  private tinted = false;
  private rows = LINES;
  private lost = false;

  constructor(
    private readonly host: CheckHost,
    private readonly d: SkpDoc,
    private readonly furn: FurnView,
    private readonly nest: NestView,
    private readonly bars: BarView,
  ) {
    this.side = sideOf(d.units);
    this.paper = loadPaper(d.units);
  }

  set(list: PlateList | null, shapes: readonly (readonly PlateLoop[])[] = []): void {
    this.release();
    [this.list, this.shapes] = [list, shapes];
    this.clear();
  }
  private clear(): void {
    this.turn++;
    [this.model, this.report, this.busy, this.failed, this.shown, this.ways, this.rows] = [null, null, false, '', LINES, null, LINES];
    this.idle();
  }
  /** 가구를 나눈 것이나 철물에서 세는 것, 테이프의 두께가 달라졌다 */
  regroup(): void {
    this.release();
    this.clear();
    if (this.opened) void this.run();
  }
  /** 원판이나 테이프의 두께를 고쳤다: 부품은 그대로다 */
  again(): void {
    if (this.opened) void this.run();
  }
  open(): void {
    this.opened = true;
    // 626차: 지금의 값으로 낸 답이 있으면 그대로 쓴다. 「가구마다 확인」에서 누른 줄로 가는데 답을 새로 내면 그 줄이 사라진다
    if (this.report && !this.busy && this.made === this.inputs()) this.draw();
    else void this.run();
  }
  /** 626차: 셈에 든 것들의 글(hingeview.ts와 같다). 끈 갈래는 보이는 것만 가리므로 넣지 않는다 */
  private made = '';
  private inputs(): string {
    const store = safeStorage();
    const flat = this.list?.rows.some((r) => !r.bar);
    const crossed = this.list?.rows.map((_, row) => +(this.nest.grainOf(row) === 'cross')).join('');
    return JSON.stringify([this.kept.typed, this.furn.kept?.ways, this.furn.kept?.shelves, this.host.setsSign?.(), ...(['d', 'e', 'x', 'g'] as const).map((k) => [...loadHeavy(store, k)]), flat ? this.nest.unfit() : null, this.list?.rows.some((r) => r.bar) ? this.bars.tooLong() : null, crossed]);
  }
  /** 다른 화면에서 고친 값이 여기의 답에 들었으면 다시 셈한다 */
  recheck(): void {
    if (this.opened && this.report && !this.busy && this.made !== this.inputs()) void this.run();
  }
  /** 지금의 값으로 낸 답이 나올 때까지. 읽지 못한 칸이 있거나 셈하지 못했으면 false */
  async ready(): Promise<boolean> {
    const { list } = this;
    for (let n = 0; n < 9 && list && this.list === list && !this.unread; n++) {
      if (this.busy) await this.rest();
      else if (this.failed) return false;
      else if (this.report && this.made === this.inputs()) return true;
      else await this.run();
    }
    return false;
  }
  close(): void {
    this.opened = false;
    this.tint(false);
    this.release();
    this.turn++;
    this.busy = false;
    this.idle();
  }

  // ───────────────────────── 셈 ─────────────────────────

  private comma(): boolean {
    return usesDecimalComma(document.documentElement.lang);
  }
  private get kept(): Kept {
    return loadChecks(this.side, this.comma());
  }
  /** 칸의 값들. 읽지 못한 칸이 있으면 그 칸 */
  private values(): Values | Field {
    const { typed } = this.kept;
    const out: Partial<Record<Field, number | number[]>> = {};
    for (const k of FIELDS) {
      const v = readField(k, typed[k], this.side, this.comma());
      if (v === null) return k;
      out[k] = v;
    }
    // 618차: 넣지 않은 것은 0이 아니라 모르는 것이다
    const { inch } = heavyUnits(this.d.units);
    const some = (k: Field, per: number): number | null => ((out[k] as number) > 0 ? (out[k] as number) * per : null);
    const bear: BearValues = {
      load: some('load', inch ? LB / 0.3048 ** 2 : 1), least: some('least', 1), creep: (out.creep as number) || 1, fixed: out.ends === 1, pull: some('pull', inch ? LB : 1), push: some('push', inch ? LBF : 1), high: some('high', 1), hook: some('hook', 1),
      sizes: out.sizes as number[], steps: inch ? [25.4 / 16, 12.7] : [1, 10],
    };
    return { ...(out as unknown as Values), bear };
  }
  /** 618차: 재질과 철물, 판마다 넣은 값 */
  private bearing(goods: GoodsView | null, model: Model): BearAsk {
    const store = safeStorage();
    const iron = loadHeavy(store, 'g');
    const by = new Map((goods?.loads() ?? []).flatMap((k) => k.items.map((x) => [x.own.join(), iron.get(k.key)] as const)));
    const own = new Map(this.furn.kept?.shelves?.map((x) => [x[0], x] as const));
    return { e: loadHeavy(store, 'e'), x: loadHeavy(store, 'x'), d: loadHeavy(store), iron: (k) => { const v = by.get(model.aparts[k]!.join()); return v === undefined ? null : Number(v); }, own: (i) => (own.size ? own.get(this.furn.idOf(i))?.[1] || null : null), spot: (i) => { const x = own.size ? own.get(this.furn.idOf(i)) : undefined; return x?.[2] ? { kg: x[2], at: (x[3] ?? -1) < 0 ? null : x[3]! } : null; }, crossed: (row) => this.nest.grainOf(row) === 'cross' };
  }
  private readonly waits: (() => void)[] = [];
  /** 도는 점검이 끝날 때까지. 다시 시작했으면 그것까지 */
  private rest(): Promise<void> {
    return new Promise((ok) => { this.waits.push(ok); });
  }
  private idle(): void {
    for (const ok of this.waits.splice(0)) ok();
  }
  private async run(): Promise<void> {
    const turn = ++this.turn;
    const alive = (): boolean => turn === this.turn;
    this.release();
    const values = this.values();
    // 앞의 점검은 버렸으므로 읽지 못한 칸이 있으면 도는 것이 없다
    if (typeof values === 'string') { this.busy = false; this.draw(); return this.idle(); }
    [this.busy, this.failed] = [true, ''];
    const made = this.inputs();
    this.draw();
    try {
      // 나누는 동안 다시 나누기 시작했으면 그것까지. 나누지 못했으면 점검할 수 없다
      for (let job = this.furn.ready(); !(await job); ) {
        if (!alive()) return;
        const next = this.furn.ready();
        if (next === job) throw new Error('가구를 나누지 못해 점검하지 않음');
        job = next;
      }
      if (!alive()) return;
      const goods = await this.host.goods();
      const counted = !!(await goods?.ready());
      if (!alive() || !this.list) return;
      const { d, list, furn, shapes } = this;
      const ways = (this.ways ??= new Map(furn.kept?.ways));
      this.model ??= await modelFor(d, list, furn, counted ? goods!.items() : [], alive);
      if (!alive() || !this.model) return;
      const flat = list.rows.some((r) => !r.bar);
      const sets = (await this.host.sets?.()) ?? null;
      if (!alive()) return;
      const got = await pace(checkAll({ d, list, furn, model: this.model, shapes, values, ways, boards: flat ? this.nest.unfit() : null, bars: list.rows.some((r) => r.bar) ? this.bars.tooLong() : null, sets, bears: this.bearing(counted ? goods : null, this.model), ...(this.host.layAt ? { layAt: (row: number, nth: number) => this.host.layAt!(row, nth) } : {}) }), alive);
      if (!got || !alive()) return;
      [this.busy, this.report, this.made] = [false, got, made];
      this.draw();
      if (this.tinted) this.tint(true);
    } catch (e) {
      console.error(e);
      if (!alive()) return;
      [this.busy, this.failed, this.report] = [false, FAILED, null];
      this.draw();
    } finally {
      if (alive()) { this.idle(); this.host.fresh?.(); }
    }
  }
  /** 끄지 않은 것들 */
  private get finds(): Find[] {
    const { off } = this.kept;
    return this.report?.finds.filter((x) => !off.includes(x.kind)) ?? [];
  }

  // ───────────────────────── 3D ─────────────────────────

  /** 두 부품만 보이는 중인가 */
  get hiding(): boolean {
    return !!this.at;
  }
  private get place(): Place | null {
    return this.at && (this.at.find.places[this.at.place] ?? null);
  }
  /** 문서의 보이기를 맞출 때: 그 자리의 부품이 아닌 것을 모두 숨긴다 */
  cover(hidden: Map<number, IndexRange[]>): void {
    const { place, model, d, furn } = this;
    if (!place || !model) return;
    const { meshes, lines } = d.scene;
    const keep = new Map<number, IndexRange[]>();
    for (const i of place.own.flatMap((k) => model.aparts[k]!)) {
      const a = furn.aparts[i]!;
      for (const { item, tris } of a.from) keep.set(item, [...(keep.get(item) ?? []), ...runsOf(tris)]);
      for (const { item, ranges } of a.lines ?? []) keep.set(item, [...(keep.get(item) ?? []), ...ranges]);
    }
    const count = [...meshes.map((m) => (m.indices?.length ?? m.positions.length / 3) / 3), ...lines.map((l) => l.positions.length / 6)];
    for (const [item, n] of count.entries()) {
      const rest = subtractRanges([{ start: 0, count: n }], normalizeRanges(keep.get(item) ?? []));
      if (rest.length) hidden.set(item, normalizeRanges([...(hidden.get(item) ?? []), ...rest]));
    }
  }
  /** 셈의 좌표 → 장면의 좌표 */
  private scene(p: ArrayLike<number>): V3 {
    const { base, mm } = this.model!;
    return [0, 1, 2].map((c) => p[c]! / mm + base[c]!) as V3;
  }
  private go(find: Find, place: number): void {
    this.host.unlight();
    this.at = { find, place };
    this.mark();
    this.host.refresh();
    const spot = this.place!;
    const { model, d, furn } = this;
    const [min, max]: [V3, V3] = [[Infinity, Infinity, Infinity], [-Infinity, -Infinity, -Infinity]];
    const see = (p: ArrayLike<number>): void => { for (let c = 0; c < 3; c++) [min[c], max[c]] = [Math.min(min[c]!, p[c]!), Math.max(max[c]!, p[c]!)]; };
    for (const i of spot.own.flatMap((k) => model!.aparts[k]!)) { const b = boxOf(d, furn.aparts[i]!); see(b.min); see(b.max); }
    // 점이 있으면 그 둘레만: 긴 판의 끝에서 3 mm 파고든 것은 판 전체를 보아서는 보이지 않는다
    if (spot.at) {
      const p = this.scene(spot.at);
      const r = 150 / model!.mm;
      for (let c = 0; c < 3; c++) [min[c], max[c]] = [Math.max(min[c]!, p[c]! - r), Math.min(max[c]!, p[c]! + r)];
    }
    const lines = (spot.moved ?? []).flatMap((x) => this.ghost(x));
    for (const p of lines) see(p);
    this.showFloat();
    const to = this.host.camera({ min, max });
    if (to) this.host.fly(this.above(this.facing(to, spot), { min, max }));
    this.paint(spot.at ? this.scene(spot.at) : null, lines);
    this.host.reveal();
    // 휴대폰에서는 패널이 닫혀 누른 줄이 없어진다: 띠의 단추로
    const now = document.activeElement;
    if (!this.body?.contains(now) && !this.float?.contains(now)) this.float?.querySelector<HTMLElement>('.check-next')?.focus({ preventScroll: true });
  }
  /** 두 부품이 함께 보이는 쪽: 지금 보는 쪽에서 한쪽이 다른 쪽을 가리면 돌아가 본다 */
  private facing(c: CameraState, { own, first, at }: Place): CameraState {
    const { solids } = this.model!;
    if (own.length === first || own.reduce((n, k) => n + solids[k]!.tris.length, 0) > 9 * SOME) return c;
    const boxes = own.map((k) => boxOfTris(solids[k]!.tris));
    const [lo, hi] = boxes.reduce((a, b) => (span(b) < span(a) ? b : a));
    const mid = at ?? (lo.map((v, i) => (v + hi[i]!) / 2) as V3);
    const half = at ? 60 : span([lo, hi]) / 2;
    /** 첫째 것과 상대 가운데 적게 보이는 쪽이 차지한 줄의 수 */
    const seen = (x: CameraState): number => {
      const { right, up, back } = cameraBasis(x);
      const count: [number, number] = [0, 0];
      for (let i = -4; i <= 4; i++) for (let j = -4; j <= 4; j++) {
        const p = mid.map((v, k) => v + (half * (i * right[k]! + j * up[k]!)) / 4) as V3;
        let [near, who] = [-Infinity, -1];
        own.forEach((k, n) => { const d = ahead(solids[k]!.tris, p, back); if (d > near) [near, who] = [d, n]; });
        if (who >= 0) count[who < first ? 0 : 1]++;
      }
      return Math.min(count[0], count[1]);
    };
    let [best, most] = [c, seen(c)];
    if (most >= CLEAR) return c;
    // 아래에서 보는 것은 다른 데서 보이지 않을 때만
    for (const pitch of [c.pitch, 0.5, -0.4]) {
      if (most >= CLEAR) break;
      for (let k = 0; k < 8; k++) {
        const x = { ...c, yaw: c.yaw + (k * Math.PI) / 4, pitch };
        const n = seen(x);
        if (n > most) [best, most] = [x, n];
      }
    }
    return best;
  }
  /** 띠가 가리지 않는 위쪽에 맞춘다: 가로로 든 휴대폰에서는 띠가 보기의 절반이다 */
  private above(c: CameraState, box: Box3): CameraState {
    const [stage, float] = [this.host.stage(), this.float];
    const tall = stage?.clientHeight ?? 0;
    const room = float ? tall - (stage!.getBoundingClientRect().bottom - float.getBoundingClientRect().top) : tall;
    return room > 0 ? keepViewOnHeightChange(fitCamera(c, box, stage!.clientWidth / room), room, tall) : c;
  }
  /** 걸린 자세의 테두리: 꺾인 변들(장면의 좌표, 두 점씩) */
  private ghost({ own, go }: Moved): V3[] {
    const out: V3[] = [];
    for (const k of own) {
      const e = go(creased(this.model!.solids[k]!.tris));
      for (let i = 0; i < e.length; i += 3) out.push(this.scene(e.subarray(i, i + 3)));
    }
    return out;
  }
  private paint(at: V3 | null, lines: readonly V3[]): void {
    this.wipe();
    const o = this.host.overlay();
    if (!o || (!at && !lines.length)) return;
    const g = (this.marks = svgEl('g', { class: 'join-marks' }));
    const l = [0, 1].map((k) => svgEl('path', { fill: 'none', stroke: k ? 'currentColor' : '#ffffff', 'stroke-width': k ? 2 : 4.5, 'stroke-linejoin': 'round', 'stroke-linecap': 'round' }));
    g.append(...l);
    o.svg.append(g);
    o.set(MARK, (f) => {
      const p: string[] = [];
      for (let i = 0; i + 1 < lines.length; i += 2) { const s = screenSegment(f, lines[i]!, lines[i + 1]!); if (s) p.push(`M${s[0].toFixed(1)} ${s[1].toFixed(1)}L${s[2].toFixed(1)} ${s[3].toFixed(1)}`); }
      const s = at && screenPoint(f, at, 8);
      if (s) p.push(`M${(s[0] - 9).toFixed(1)} ${s[1].toFixed(1)}a9 9 0 1 0 18 0a9 9 0 1 0 -18 0`);
      for (const x of l) x.setAttribute('d', p.join(''));
    });
  }
  private wipe(): void {
    if (!this.marks) return;
    this.marks.remove();
    this.marks = null;
    this.host.overlay()?.set(MARK, null);
  }
  /** 618차: 셈한 누운 판을 3D에 색으로 겹친다: 봐주는 만큼의 몇 배인가 */
  private tint(on: boolean): void {
    this.tinted = on;
    const o = this.host.overlay();
    this.stain?.remove();
    this.stain = null;
    o?.set(TINT, null);
    const b = this.body?.querySelector<HTMLElement>('.check-tint');
    b?.setAttribute('aria-pressed', String(on));
    const l = this.report?.sagged.filter((x) => !x.lack) ?? [];
    if (!on || !o || !this.model || !l.length) return;
    const { units } = this.model;
    const g = (this.stain = svgEl('g', { class: 'sag-tint' }));
    const quads = l.map((x) => {
      const { lo, size: [w, d, t] } = x.lying;
      const f = units[x.unit]!.sight.frame;
      const p = ([[0, 0], [w, 0], [w, d], [0, d]] as const).map(([a, b_]) => this.scene([0, 1, 2].map((c) => f[0][c]! * (lo[0] + a) + f[1][c]! * (lo[1] + b_) + f[2][c]! * (lo[2] + t))));
      const path = svgEl('path', { fill: tintOf(x), 'fill-opacity': 0.55, stroke: tintOf(x), 'stroke-width': 1.5 });
      const text = svgEl('text', { 'text-anchor': 'middle', 'dominant-baseline': 'middle', class: 'sag-word' });
      text.textContent = this.long(x.sag);
      g.append(path, text);
      return { p, path, text };
    });
    o.svg.append(g);
    o.set(TINT, (f) => {
      for (const { p, path, text } of quads) {
        const s = p.map((q) => screenPoint(f, q));
        const ok = s.every((q) => q !== null);
        path.setAttribute('d', ok ? `M${s.map((q) => `${q![0].toFixed(1)} ${q![1].toFixed(1)}`).join('L')}Z` : '');
        const mid = ok ? s.reduce<[number, number]>((m, q) => [m[0] + q![0] / 4, m[1] + q![1] / 4], [0, 0]) : null;
        // 좁게 보이면 글을 적지 않는다
        const wide = ok ? [0, 1, 2, 3].reduce((m, k) => Math.max(m, Math.hypot(s[k]![0] - s[(k + 1) % 4]![0], s[k]![1] - s[(k + 1) % 4]![1])), 0) : 0;
        text.setAttribute('visibility', mid && wide > 50 ? 'visible' : 'hidden');
        if (mid) { text.setAttribute('x', mid[0].toFixed(1)); text.setAttribute('y', mid[1].toFixed(1)); }
      }
    });
  }
  private stain: SVGGElement | null = null;
  private long(mm: number): string {
    const { per, name } = plainUnit(this.d.units);
    return `${fmtNum(mm / per, 2 + Math.ceil(Math.log10(per)))} ${name}`;
  }
  /** 모두 다시 보인다 */
  release(): void {
    this.wipe();
    this.float?.remove();
    this.float = null;
    if (!this.at) return;
    this.at = null;
    this.mark();
    this.host.refresh();
  }
  /** 모든 자리의 차례에서 by만큼 옮긴다 */
  private move(by: 1 | -1): void {
    const all = this.finds.flatMap((find) => find.places.map((_, place) => ({ find, place })));
    const k = all.findIndex((x) => x.find === this.at?.find && x.place === this.at.place);
    const to = all[(k + by + all.length) % all.length];
    if (to) this.go(to.find, to.place);
  }
  private showFloat(): void {
    const stage = this.host.stage();
    const { at } = this;
    if (!stage || !at) return;
    const all = this.finds.flatMap((find) => find.places.map((_, place) => ({ find, place })));
    const k = all.findIndex((x) => x.find === at.find && x.place === at.place);
    if (!this.float) {
      const btn = (cls: string, label: string, run: () => void): HTMLElement => {
        const b = h('button', { class: `mini-btn ${cls}`, type: 'button' }, label);
        b.addEventListener('click', run);
        return b;
      };
      this.float = h(
        'div',
        { class: 'shop-float check-float', role: 'group', 'aria-label': '만들기 전 점검' },
        h('p', { class: 'check-now', role: 'status', ...SKIP }),
        h('div', { class: 'file-acts' }, btn('check-prev', '앞의 것', () => this.move(-1)), btn('check-next', '다음 것', () => this.move(1)), btn('check-back', '목록으로', () => this.toList()), btn('check-off', '모두 보이기', () => { this.release(); stage.querySelector<HTMLElement>('canvas')?.focus({ preventScroll: true }); })),
      );
      stage.append(this.float);
    }
    // 잰 것은 먼저 옮겨 끼운다: 이은 글을 통째로 옮기면 「{0} 파고듦」이 앞의 이름까지 잡아 중국어에서 차례가 뒤바뀐다
    this.float.querySelector('.check-now')!.replaceChildren(...mixNodes(joinMixed([[`${fmtCount(k + 1)}/${fmtCount(all.length)}`], this.title(at.find), [F(mixText(at.find.text))]])));
  }
  /** 탭의 그 줄로 돌아간다. 두 부품만 보이는 것은 그대로 */
  private toList(): void {
    const { at } = this;
    if (at) this.shown = Math.max(this.shown, this.finds.indexOf(at.find) + 1);
    this.host.show();
    const row = this.body?.querySelector<HTMLElement>('.check-row[aria-current]') ?? this.body?.querySelector<HTMLElement>('.check-row');
    row?.scrollIntoView?.({ block: 'center' });
    row?.focus({ preventScroll: true });
  }
  private mark(): void {
    const { finds } = this;
    for (const b of this.body?.querySelectorAll<HTMLElement>('.check-row') ?? [])
      if (this.at && finds[Number(b.dataset.check)] === this.at.find) b.setAttribute('aria-current', 'true');
      else b.removeAttribute('aria-current');
  }

  // ───────────────────────── 탭 ─────────────────────────

  private title(x: Find): Mixed {
    return x.b ? mix`${F(mixText(x.a))} ↔ ${F(mixText(x.b))}` : x.a;
  }
  /** 찾은 것마다의 수 */
  private get sum(): Mixed {
    const all = this.finds;
    return all.length ? [`살필 것 ${fmtCount(all.length)}가지, 모두 ${fmtCount(all.reduce((s, x) => s + x.places.length, 0))}곳`] : ['살필 것을 찾지 못했습니다.'];
  }
  private draw(): void {
    const { body, report } = this;
    if (!body) return;
    const values = this.values();
    const bad = typeof values === 'string' ? values : null;
    // 618차: 점검하는 동안이나 잘못 친 칸이 있어 목록을 비워도 높이를 지킨다. 줄어들면 누르고 있던 단추가 손가락 밑에서 밀려 누름이 사라진다
    if (!this.busy && !bad) body.style.minHeight = '';
    else if (!body.style.minHeight) body.style.minHeight = `${body.offsetHeight}px`;
    for (const el of body.querySelectorAll<HTMLInputElement>('[data-check-field]')) if (el.dataset.checkField === bad) el.setAttribute('aria-invalid', 'true'); else el.removeAttribute('aria-invalid');
    const error = body.querySelector<HTMLElement>('.nest-error')!;
    const why = bad ? (bad === 'angle' ? '0보다 크고 180까지인 각을 넣으세요.' : bad === 'sizes' ? '0보다 큰 두께를 쉼표로 나눠 넣으세요.' : bad === 'creep' ? '1이거나 1보다 큰 수를 넣으세요.' : (HEAVY as readonly string[]).includes(bad) && bad !== 'high' ? '0이거나 0보다 큰 수를 넣으세요.' : '0이거나 0보다 큰 길이를 넣으세요.') : this.failed;
    error.hidden = !why;
    if (error.textContent !== why) error.textContent = why;
    const { off } = this.kept;
    for (const k of KEYS) {
      const n = report?.finds.filter((x) => x.kind === k).length ?? 0;
      body.querySelector(`[data-count="${k}"]`)!.textContent = this.busy || !report ? '' : fmtCount(n);
    }
    const status = body.querySelector<HTMLElement>('.check-said')!;
    const said: Mixed = this.busy ? ['점검하는 중…'] : report && !bad ? joinMixed([this.sum, ...(this.lost ? [['적은 것을 이 브라우저에 기억하지 못했습니다. 이 창에서만 씁니다.'] as Mixed] : [])]) : [];
    const told = mixText(said);
    if (status.dataset.told !== told) status.replaceChildren(...mixNodes(said));
    status.dataset.told = told;
    body.querySelector<HTMLButtonElement>('.check-tint')!.disabled = !!bad || (!this.busy && !report?.sagged.some((x) => !x.lack));
    this.shelves();
    // 618차: 값을 치고 바로 누르면 그 칸의 change가 점검을 다시 시작한다. 그때 끄면 누름이 사라지므로 켜 두고, 누르면 끝난 답을 기다린다
    for (const q of ['.check-print', '.check-csv']) body.querySelector<HTMLButtonElement>(q)!.disabled = !this.busy && !report && !bad;
    const doors = this.model?.doors ?? [];
    const box = body.querySelector<HTMLDetailsElement>('.check-doors')!;
    box.hidden = !doors.length;
    box.querySelector('summary')!.textContent = uiText(`문으로 본 것 ${fmtCount(doors.length)}짝을 여는 법`);
    // 고르던 칸의 초점을 잃지 않게 문이 달라졌을 때만 다시 만든다
    const keys = `${doors.map((x) => x.key).join()} ${doors.map((x) => +!!report?.led.has(x.leaf)).join('')}`;
    if (box.dataset.doors !== keys) box.querySelector('.check-ways')!.replaceChildren(...doors.map((x) => this.door(x)));
    box.dataset.doors = keys;
    const finds = bad || this.busy ? [] : this.finds;
    const rows = h('div', { class: 'check-list' });
    const add = (k: number): HTMLElement => {
      const x = finds[k]!;
      if (!k || finds[k - 1]!.kind !== x.kind) rows.append(h('h4', { class: 'nest-head' }, CHECKS[x.kind]), h('ul', {}));
      const b = h('button', { class: 'cmp-row check-row', type: 'button', 'data-check': k }, h('span', { class: 'cmp-what' }, `${k + 1}`), h('span', { class: 'cmp-name', ...SKIP }, ...mixNodes(this.title(x))), x.places.length > 1 ? h('span', { class: 'count' }, `${fmtCount(x.places.length)}곳`) : null, h('small', SKIP, ...mixNodes(x.text)));
      b.addEventListener('click', () => (this.at?.find === x ? this.release() : this.go(x, 0)));
      const wide = x.sagged?.fixes.wide;
      const unit = x.sagged && this.model!.units[x.sagged.unit]!;
      const whole = unit ? unit.ask.own.reduce(([lo, hi], i) => { const s = unit.sight.of(i); return [Math.min(lo, s.lo[0]), Math.max(hi, s.hi[0])]; }, [Infinity, -Infinity]) : [0, 0];
      const to = wide ? whole[1]! - whole[0]! - x.sagged!.lying.size[0] + wide[0] : 0;
      const go = wide && this.host.widen ? h('button', { class: 'mini-btn check-widen', type: 'button', ...SKIP }, ...mixNodes(mix`가구의 폭 바꿔 보기: ${F(this.long(to))}`)) : null;
      go?.addEventListener('click', () => this.host.widen!(unit!.unit?.no ?? 0, to));
      // 619차: 말한 두께로 바꿔 짓기
      const thick = x.sagged?.fixes.thick;
      const board = x.sagged && this.model!.aparts[x.sagged.lying.k]?.[0];
      const more = thick && board !== undefined && this.host.widen ? h('button', { class: 'mini-btn check-thick', type: 'button', ...SKIP }, ...mixNodes(mix`판의 두께 바꿔 보기: ${F(this.long(thick[0]))}`)) : null;
      more?.addEventListener('click', () => this.host.widen!(unit!.unit?.no ?? 0, thick![0], board));
      rows.lastElementChild!.append(h('li', {}, b, go, more));
      return b;
    };
    const to = Math.min(this.shown, finds.length);
    for (let k = 0; k < to; k++) add(k);
    const more = moreBtn(finds.length, to, LINES, (from, end) => {
      this.shown = end;
      const first = add(from);
      for (let k = from + 1; k < end; k++) add(k);
      this.mark();
      return first;
    });
    body.querySelector('.check-finds')!.replaceChildren(rows, ...(more ? [more] : []));
    const seen = body.querySelector<HTMLElement>('.check-seen')!;
    const on = report && !bad && !this.busy ? KEYS.filter((k) => !off.includes(k)) : [];
    seen.hidden = !on.length;
    seen.querySelector('ul')!.replaceChildren(...on.flatMap((k) => this.looked(k)).map((m) => h('li', {}, ...mixNodes(m))));
    // 찾은 것이 없으면 무엇을 보았는지가 답이다
    if (on.length && !finds.length) seen.setAttribute('open', '');
    this.mark();
  }
  /** 그 갈래에서 본 것. 문의 치수(607차)는 문마다 한 줄이다 */
  private looked(k: Key): Mixed[] {
    const l = this.report!.seen[k];
    return (k === 'fit' || k === 'sag' || k === 'tip' ? l : [joinMixed(l)]).map((m) => mix`${F(uiText(CHECKS[k]))}: ${F(mixText(m))}`);
  }
  /** 문 하나의 경첩을 고르는 칸 */
  private door(x: Door): HTMLElement {
    const { leaf } = x;
    const el = h('select', { class: 'nest-input' }, ...WAYS.map(([value, name]) => h('option', { value }, name)));
    el.value = this.ways?.get(x.key) ?? '';
    el.addEventListener('change', () => {
      const ways = (this.ways ??= new Map());
      const way = WAY_KEYS.find((k) => k === el.value);
      if (way) ways.set(x.key, way);
      else ways.delete(x.key);
      void this.furn.remember(() => ({ ways: [...ways].flatMap(([k, v]) => (v ? [[k, v] as const] : [])) })).then(() => this.host.rehung?.());
      void this.run();
    });
    const how = this.report?.led.has(leaf) ? '서랍의 앞판으로 봄' : leaf.still === 'slide' ? '옆으로 미는 문으로 봄' : leaf.still ? '고정된 것으로 보아 열지 않음' : x.tied ? '옆이나 위아래의 문짝에 이어 접는 문으로 봄' : leaf.read ? READ[leaf.read] : '경첩을 찾지 못함';
    return h('label', { class: 'nest-field' }, h('span', SKIP, ...mixNodes(joinMixed([...(x.unit ? [mix`가구 ${F(String(x.unit.no))}`] : []), x.name, [how]]))), el);
  }

  render(host: HTMLElement): void {
    if (!this.list) return;
    const { kept } = this;
    const field = (k: Field): HTMLElement => {
      const ends = k === 'ends';
      const el = ends ? h('select', { class: 'nest-input', 'data-check-field': k }, h('option', { value: '' }, '얹힌 것으로'), h('option', { value: '1' }, '완전히 물린 것으로')) : h('input', { class: 'nest-input', type: 'text', inputmode: k === 'sizes' ? 'text' : 'decimal', autocomplete: 'off', 'data-check-field': k, value: kept.typed[k] });
      if (ends) el.value = kept.typed[k];
      el.addEventListener('change', () => {
        const now = this.kept;
        now.typed[k] = el.value;
        if (readField(k, el.value, this.side, this.comma()) !== null) saveChecks(this.side, now);
        void this.run();
      });
      return h('label', { class: 'nest-field' }, h('span', SKIP, this.labelOf(k)), el);
    };
    const pick = (k: Key): HTMLElement => {
      const el = h('input', { type: 'checkbox', 'data-check-on': k });
      el.checked = !kept.off.includes(k);
      el.addEventListener('change', () => {
        const now = this.kept;
        now.off = el.checked ? now.off.filter((x) => x !== k) : [...now.off, k];
        saveChecks(this.side, now);
        if (this.at && now.off.includes(this.at.find.kind)) this.release();
        this.shown = LINES;
        this.draw();
      });
      return h('label', { class: 'prow opt' }, el, h('span', { class: 'name' }, CHECKS[k]), h('span', { class: 'count', 'data-count': k, ...SKIP }));
    };
    const paper = h('select', { class: 'nest-input', 'data-check-paper': '' }, ...Object.entries(PAPERS).map(([value, [, , name]]) => h('option', { value }, name)));
    paper.value = this.paper;
    paper.addEventListener('change', () => savePaper(this.d.units, (this.paper = paper.value)));
    const btn = (cls: string, label: string, run: () => void): HTMLElement => {
      const b = h('button', { class: `mini-btn ${cls}`, type: 'button' }, label);
      b.addEventListener('click', run);
      return b;
    };
    this.body = h(
      'div',
      { class: 'nest checks' },
      hint('자르기 전에 부품과 구멍, 문과 서랍을 재어 살필 것을 모읍니다. 잘못이라는 뜻이 아니라 잰 값입니다. 줄을 누르면 3D 보기에서 그 부품들만 보입니다.'),
      h('div', { class: 'nest-fields' }, ...MAIN.map(field), h('label', { class: 'nest-field' }, h('span', {}, '종이'), paper)),
      h('p', { class: 'nest-error', role: 'alert', hidden: true }),
      h('div', { class: 'check-keys', role: 'group', 'aria-label': '볼 것' }, ...KEYS.map(pick)),
      h('details', { class: 'check-doors', hidden: true }, h('summary', SKIP), hint('경첩을 찾지 못한 문은 옆판이 곁에 있는 쪽마다 열어 봅니다. 미닫이는 앞뒤로 비켜 선 문짝에서, 접는 문은 문짝끼리 이은 경첩에서 알아봅니다. 경첩을 그리지 않은 접는 문은 두 짝 여닫이와 구별되지 않으니 여기서 고르세요.'), h('div', { class: 'nest-fields check-ways' })),
      h('details', { class: 'check-bears' }, h('summary', {}, '처짐과 넘어짐에 쓸 값'),
        hint('선반이 하중에 얼마나 처지는지와, 문을 열고 서랍을 빼면 가구가 앞으로 넘어지는지를 여기에 넣은 값으로 셈합니다. 셈한 값일 뿐이고 안전하다고 보증하지 않습니다. 비운 칸이 드는 셈은 하지 않습니다.'),
        h('div', { class: 'nest-fields' }, ...HEAVY.map(field)),
        hint('책을 꽉 채운 책꽂이는 길이 1 m마다 30 ~ 60 kg이라고 합니다. 봐주는 처짐의 처음 값 600은 1 m에 1.7 mm까지라는 목표이고, 나무 선반은 오래 두면 처음 처짐의 절반쯤 더 처진다고 합니다(곱 1.5). 셋 다 woodbin.com의 Sagulator에서 온 값입니다.'),
        hint('붙인 선반도 완전히 물린 것은 아니라서 처음에는 얹힌 것으로 셈하고, 완전히 물렸을 때의 값을 함께 적습니다. 실제 처짐은 그 사이입니다.'),
        h('div', { class: 'check-mats' }), h('div', { class: 'check-shelves' }),
        h('div', { class: 'file-acts' }, btn('check-tint', '처짐을 3D에 색으로 보이기', () => { this.tint(!this.tinted); if (this.tinted) this.host.reveal(); })),
        hint('초록은 봐주는 만큼의 절반까지, 노랑은 봐주는 만큼까지, 빨강은 넘은 것입니다. 봐주는 처짐을 비우면 모두 파랑입니다.')),
      h('p', { class: 'cmp-status check-said', role: 'status', ...SKIP }),
      h('div', { class: 'file-acts' }, btn('check-again', '다시 점검', () => this.again()), btn('check-print', '인쇄', () => void this.print()), btn('check-csv', 'CSV 받기', () => void this.saveCsv())),
      h('div', { class: 'cmp-list check-finds' }),
      h('details', { class: 'check-seen', hidden: true }, h('summary', {}, '본 것과 보지 못한 것'), h('ul', SKIP)),
      hint('컵 경첩은 축이 하나가 아니라서, 문의 경첩 쪽 변이 옆으로 나가지 않게 도는 것으로 보았습니다. 심이 있는 경첩은 그 심에서 돌립니다. 1.5 mm보다 얕게 스치는 것은 세지 않습니다.'),
      hint('접는 문은 위아래 레일이나 팔이 끝을 잡는 것으로 보았습니다. 미닫이와 접는 문의 겹치는 폭 · 드나드는 폭 · 레일과의 틈은 「본 것과 보지 못한 것」에 잰 대로 적고, 하한을 넣으면 그보다 작은 것을 살필 것으로 모읍니다.'),
      hint('기울이거나 들어 올려 빼는 것은 보지 않습니다. 구멍의 한계와 문을 여는 각은 처음에 넣어 둔 값일 뿐이니 쓰는 철물과 재료에 맞게 고치세요.'),
    );
    host.append(groupSection('만들기 전 점검', this.body));
    this.materials();
    this.draw();
  }

  /** 618차: 칸의 이름과 단위 */
  private labelOf(k: Field): string {
    const unit = UNITS[k]?.[this.side === 'in' ? 1 : 0] ?? this.side;
    return unit ? `${uiText(LABELS[k])}(${unit})` : uiText(LABELS[k]);
  }
  /** 618차: 재질마다의 탄성 계수와 밀도 */
  private materials(): void {
    const host = this.body?.querySelector('.check-mats');
    if (!host || !this.list) return;
    const { inch } = heavyUnits(this.d.units);
    const by = new Map(this.list.rows.map((r) => [matMark(r.mats), r.mats] as const));
    const lang = document.documentElement.lang || 'ko';
    const cols = [['e', '결을 따라간 탄성 계수', inch ? 'psi' : 'N/mm²', inch ? 0.006894757 : 1], ['x', '결에 직각인 탄성 계수', inch ? 'psi' : 'N/mm²', inch ? 0.006894757 : 1], ['d', '밀도', inch ? 'lb/ft³' : 'kg/m³', inch ? LB / 0.3048 ** 3 : 1]] as const;
    host.replaceChildren(h('h4', { class: 'nest-head' }, '재질마다의 값'), hint('재료의 자료에 적힌 값을 넣으세요. 결이 없는 판(파티클보드, MDF)은 결에 직각인 칸을 비워 두면 같은 값으로 봅니다. 밀도는 「포장과 출고」의 것과 같습니다.'),
      ...[...by].map(([mark, mats]) => {
        const name: Mixed = mats.length ? joinMixed(mats.map((m) => [nameText(m)]), ' / ') : ['재질 없음'];
        return h('fieldset', { class: 'nest-lot' }, h('legend', SKIP, ...mixNodes(name)), h('div', { class: 'nest-fields' }, ...cols.map(([part, label, unit, per]) => {
          const now = loadHeavy(safeStorage(), part).get(mark);
          const el = h('input', { class: 'nest-input', type: 'text', inputmode: 'decimal', autocomplete: 'off', 'data-check-mat': `${part}-${mark}`, value: now ? priceTyped(num(Number(now) / per, 2, false), lang) : '' });
          el.addEventListener('change', () => {
            const s = el.value.trim();
            const v = s ? readPrice(s, this.comma()) : '';
            const wrong = v === null || (s !== '' && !(Number(v) > 0));
            if (wrong) { el.setAttribute('aria-invalid', 'true'); return this.say('0보다 큰 수를 넣으세요.'); }
            el.removeAttribute('aria-invalid');
            this.lost = !editHeavy(safeStorage(), mark, v && String(+(Number(v) * per).toFixed(4)), part);
            void this.run();
            this.host.fresh?.();
          });
          return h('label', { class: 'nest-field' }, h('span', SKIP, `${uiText(label)}(${unit})`), el);
        })));
      }));
  }
  private say(why: string): void {
    const el = this.body!.querySelector<HTMLElement>('.nest-error')!;
    el.hidden = false;
    el.textContent = uiText(why);
  }
  /** 618차: 판마다 따로 넣는 무게. 고르던 칸의 초점을 잃지 않게 판이 달라졌을 때만 다시 만든다 */
  private shelves(): void {
    const host = this.body?.querySelector<HTMLElement>('.check-shelves');
    if (!host || this.busy) return;
    const l = this.report?.sagged ?? [];
    const sign = `${l.map((x) => x.k).join()} ${this.rows}`;
    if (host.dataset.told === sign) return;
    host.dataset.told = sign;
    if (!l.length || !this.model) return host.replaceChildren();
    const { inch } = heavyUnits(this.d.units);
    const per = inch ? LB : 1;
    const had = new Map(this.furn.kept?.shelves?.map((x) => [x[0], x] as const));
    const { per: long, name: unit } = plainUnit(this.d.units);
    const { model } = this;
    const row = (x: Sagged): HTMLElement => {
      const i = model.aparts[x.k]![0]!;
      const id = this.furn.idOf(i);
      const now = had.get(id);
      const lang = document.documentElement.lang || 'ko';
      const save = (change: (x: [kg: number, spot: number, at: number]) => void): void => {
        const all = new Map(this.furn.kept?.shelves?.map((q) => [q[0], q] as const));
        const [, kg = 0, spot = 0, at = -1] = all.get(id) ?? [id];
        const next: [number, number, number] = [kg, spot, at];
        change(next);
        if (next[0] || next[1]) all.set(id, next[1] ? [id, ...next] : [id, next[0]]); else all.delete(id);
        void this.furn.remember(() => ({ shelves: all.size ? [...all.values()] : undefined })).then(() => this.run());
      };
      const heavy = (s: string): number => (s.trim() ? Number(readPrice(s, this.comma()) ?? NaN) * per : 0);
      const wrong = (el: HTMLInputElement, v: number): boolean => { if (v >= 0) { el.removeAttribute('aria-invalid'); return false; } el.setAttribute('aria-invalid', 'true'); this.say('0이거나 0보다 큰 수를 넣으세요.'); return true; };
      const shown = (v: number | undefined): string => (v ? priceTyped(num(v / per, 2, false), lang) : '');
      const cell = (name: Mixed, x: HTMLElement): HTMLElement => h('label', { class: 'nest-field' }, h('span', SKIP, ...mixNodes(name)), x);
      const el = h('input', { class: 'nest-input', type: 'text', inputmode: 'decimal', autocomplete: 'off', 'data-check-shelf': x.k, value: shown(now?.[1]) });
      el.addEventListener('change', () => { const v = heavy(el.value); if (!wrong(el, v)) save((q) => { q[0] = +v.toFixed(4); }); });
      // 619차: 한 자리에 몰린 무게와 그 자리
      const heap = h('input', { class: 'nest-input', type: 'text', inputmode: 'decimal', autocomplete: 'off', 'data-check-heap': x.k, value: shown(now?.[2]) });
      heap.addEventListener('change', () => { const v = heavy(heap.value); if (!wrong(heap, v)) save((q) => { q[1] = +v.toFixed(4); }); });
      const spot = h('input', { class: 'nest-input', type: 'text', inputmode: 'decimal', autocomplete: 'off', 'data-check-spot': x.k, placeholder: uiText('가운데'), value: now?.[3] !== undefined && now[3] >= 0 ? num(now[3] / long, 2, this.comma()) : '' });
      spot.addEventListener('change', () => { const v = spot.value.trim() ? (mmOf(spot.value, this.side, this.comma()) ?? NaN) : -1; if (v < 0 ? !wrong(spot, 0) : !wrong(spot, v)) save((q) => { q[2] = v < 0 ? -1 : +v.toFixed(2); }); });
      const u = model.units[x.unit]!.unit;
      const kg = F(inch ? 'lb' : 'kg');
      return h('fieldset', { class: 'nest-lot' }, h('legend', SKIP, ...mixNodes(joinMixed([...(u ? [mix`가구 ${F(String(u.no))}`] : []), partsName(model, this.list!, this.furn, [x.k])]))), h('div', { class: 'nest-fields' },
        cell(mix`고르게 놓은 무게(${kg})`, el),
        cell(mix`한 자리에 몰린 무게(${kg})`, heap),
        cell(mix`몰린 자리: 왼쪽 끝에서(${F(unit)})`, spot)));
    };
    const to = Math.min(this.rows, l.length);
    const more = moreBtn(l.length, to, LINES, (_, end) => { this.rows = end; host.dataset.told = ''; this.shelves(); return host.querySelectorAll<HTMLElement>('input')[to]!; });
    host.replaceChildren(h('h4', { class: 'nest-head' }, '판마다 따로 넣는 무게'), hint('비우면 위의 하중을 넓이에 곱한 만큼입니다. 서랍의 밑판은 서랍마다의 물건을 씁니다.'), hint('전자레인지나 화분처럼 무거운 것 하나를 놓을 판은 한 자리에 몰린 무게와 그 가운데의 자리를 넣으세요. 고르게 놓은 하중에 더해 셈합니다.'), ...l.slice(0, to).map(row), ...(more ? [more] : []));
  }

  // ───────────────────────── 626차: 가구마다 확인 ─────────────────────────

  /** 「만들기 전 점검」에 넣은 서랍마다의 물건(kg). 넣지 않았으면 null */
  get pull(): number | null {
    const v = this.values();
    return typeof v === 'string' ? null : (v.bear?.pull ?? null);
  }
  /** 가구마다의 말. 새로 셈하지 않는다. 떠 있거나 파고든 것처럼 두 가구에 걸친 것은 두 가구에 모두 적는다 */
  tell(): Told[] {
    const { report, model, list, furn } = this;
    if (!report || !model || !list) return [];
    const { off } = this.kept;
    const units = furn.units;
    const by = new Map(units.flatMap((u) => u.own.map((i) => [i, u] as const)));
    /** solids의 번호 → 가구. 철물은 든 조각의 것이다 */
    const unitOf = (k: number): Told['unit'] => (units.length ? (model.aparts[k]!.map((i) => by.get(i)).find(Boolean) ?? 'loose') : null);
    const unitsOf = (own: readonly number[]): Told['unit'][] => [...new Set(own.map(unitOf))];
    const go = (key: string): Goto => ({ view: 'check', key });
    const plain = (text: Mixed, to: Goto, names: readonly Mixed[] = []): Item => ({ names, text, go: to });
    const out: Told[] = [];
    const kindOf = (k: Key): Kind => (k === 'sag' ? 'sag' : k === 'tip' ? 'tip' : 'check');
    // ── 살필 것: 자리마다 그 가구에 ──
    for (const find of report.finds) {
      if (off.includes(find.kind)) continue;
      const places = new Map<Told['unit'], number>();
      find.places.forEach((p, i) => { for (const u of unitsOf(p.own)) if (!places.has(u)) places.set(u, i); });
      const kind = kindOf(find.kind);
      // 자리를 모르는 것도 잃지 않는다
      if (!find.places.length) places.set('loose', 0);
      for (const [unit, place] of places) out.push({ unit, kind, finds: [plain(kind === 'check' ? mix`${F(uiText(CHECKS[find.kind]))}: ${F(mixText(find.text))}` : find.text, { view: 'check', find, place }, kind === 'tip' ? [] : [this.title(find)])] });
    }
    // ── 본 것과 보지 못한 것 ──
    const seen = new Map(model.units.map((u) => [u.unit, u]));
    for (const u of units.length ? units : [null]) {
      const got = seen.get(u);
      out.push({ unit: u, kind: 'check', n: 1, ...(got ? {} : { blinds: [plain(['판이 모자라 문과 서랍, 넘어짐을 보지 않음'], { view: 'furn' })] }) });
      if (!got) out.push({ unit: u, kind: 'tip', n: 1, blinds: [plain(['판이 모자라 문과 서랍, 넘어짐을 보지 않음'], { view: 'furn' })] });
    }
    const hidden = off.filter((k) => kindOf(k) === 'check');
    if (hidden.length) out.push({ unit: undefined, kind: 'check', blinds: [plain(mix`점검에서 끈 것: ${F(hidden.map((k) => uiText(CHECKS[k])).join(', '))}`, go(`on-${hidden[0]!}`))] });
    for (const k of ['sag', 'tip'] as const) if (off.includes(k)) out.push({ unit: undefined, kind: k, blinds: [plain(mix`점검에서 끈 것: ${F(uiText(CHECKS[k]))}`, go(`on-${k}`))] });
    const TO = { nest: { view: 'nest' }, bars: { view: 'bars' }, lap: go('field-lap'), ways: go('ways') } as const satisfies Record<string, Goto>;
    for (const x of report.blind) {
      if (!x.own) { out.push({ unit: undefined, kind: 'check', blinds: [plain(x.text, TO[x.go as 'ways'])] }); continue; }
      for (const unit of unitsOf(x.own)) { const mine = x.own.filter((k) => unitOf(k) === unit); out.push({ unit, kind: 'check', blinds: [plain(x.text, x.go === 'edges' ? { view: 'edges', key: String(furn.aparts[model.aparts[mine[0]!]![0]!]!.row) } : TO[x.go as 'ways'], [partsName(model, list, furn, mine)])] }); }
    }
    // ── 처짐 ──
    const values = this.values();
    const bear = typeof values === 'string' ? undefined : values.bear;
    if (!off.includes('sag')) for (const x of report.sagged) {
      const names = [partsName(model, list, furn, [x.k])];
      const { mats } = list.rows[furn.aparts[model.aparts[x.k]![0]!]!.row]!;
      const mat = go(`mat-e-${matMark(mats)}`);
      const why: Item[] = x.lack === 'load' ? [plain(['하중을 넣지 않아 셈하지 않음'], go('field-load'), names)]
        : x.lack === 'e' ? [plain(['탄성 계수를 넣지 않아 셈하지 않음'], mat, names)]
          : x.lack === 'hole' ? [plain(['크게 뚫거나 따내 네모로 볼 수 없어 셈하지 않음'], go('seen'), names)]
            : x.lack === 'free' ? [plain(['받치는 것을 찾지 못해 셈하지 않음'], go('seen'), names)]
              : [...(x.ratio === null ? [plain(['봐주는 처짐을 넣지 않아 넘는지는 보지 않음'], go('field-least'), names)] : []), ...(x.self ? [] : [plain(['밀도를 넣지 않아 제 무게는 빠짐'], go(`mat-d-${matMark(mats)}`), names)])];
      out.push({ unit: model.units[x.unit]!.unit, kind: 'sag', n: 1, blinds: why, notes: bear && bear.creep === 1 && !x.lack ? [['오래 두어 더 처지는 만큼은 넣지 않음']] : [] });
    }
    // ── 넘어짐 ──
    if (!off.includes('tip')) for (const x of report.tipped) {
      const { unit, fronts } = model.units[x.unit]!;
      const blinds: Item[] = [];
      if (x.lack === 'dense') blinds.push(plain(['밀도를 넣지 않은 재질이 있어 셈하지 않음'], go('mat-d-')));
      else if (x.lack === 'hung') blinds.push(plain(['바닥에 서지 않은 가구: 걸이의 자리를 넣지 않아 보지 않음'], go('field-hook')));
      else if (x.lack === 'foot') blinds.push(plain(['바닥에 닿은 데를 찾지 못해 셈하지 않음'], go('seen')));
      else {
        if (x.hung) blinds.push(plain(['벽에 건 장: 벽과 앵커가 버티는지는 보지 않음'], go('seen')));
        else if (x.poses.length > 1 && !bear?.push) blinds.push(plain(['누르는 힘을 넣지 않아 열린 문이나 서랍을 누를 때는 보지 않음'], go('field-push')));
        if (fronts.drawers.length && !bear?.pull) blinds.push(plain(['서랍마다의 물건을 넣지 않아 빈 서랍으로 셈함'], go('field-pull')));
        if (x.bare) blinds.push(plain([`무게를 넣지 않은 철물 ${fmtCount(x.bare)}개는 빠짐`], { view: 'goods' }));
      }
      out.push({ unit, kind: 'tip', n: 1, blinds, ...(x.lack || x.hung ? {} : { notes: [['홀로 선 것으로 봄']] }) });
    }
    return out;
  }
  /** 무엇을 넣고 보았나: 칸의 이름과 친 글, 재질마다의 밀도와 탄성 계수 */
  given(): [name: Mixed, value: Mixed][] {
    const { typed } = this.kept;
    const { inch } = heavyUnits(this.d.units);
    const store = safeStorage();
    const [dense, stiff] = [loadHeavy(store), loadHeavy(store, 'e')];
    const cell = (v: string | undefined, per: number, unit: string): string => (v ? `${fmtNum(Number(v) / per, 1)} ${unit}` : uiText('값을 넣지 않음'));
    const mats = [...new Map((this.list?.rows ?? []).map((r) => [matMark(r.mats), r.mats] as const))].map(([mark, l]): [Mixed, Mixed] => [l.length ? joinMixed(l.map((m) => [nameText(m)]), ' / ') : ['재질 없음'], mix`${F(uiText('밀도'))} ${F(cell(dense.get(mark), inch ? LB / 0.3048 ** 3 : 1, inch ? 'lb/ft³' : 'kg/m³'))}, ${F(uiText('탄성 계수'))} ${F(cell(stiff.get(mark), inch ? 0.006894757 : 1, inch ? 'psi' : 'N/mm²'))}`]);
    return [...FIELDS.map((k): [Mixed, Mixed] => [[F(this.labelOf(k))], k === 'ends' ? [typed[k] ? '완전히 물린 것으로' : '얹힌 것으로'] : typed[k].trim() ? [F(typed[k].trim())] : ['값을 넣지 않음']]), ...mats];
  }
  /** 그 줄이나 칸으로 */
  goTo({ find, place = 0, key = '' }: Goto): void {
    const { body } = this;
    if (find) {
      const same = (x: Find): string => mixText(joinMixed([[x.kind], this.title(x), x.text]));
      let at = this.finds.indexOf(find);
      // 그사이 다시 점검했으면 같은 말의 줄
      if (at < 0) at = this.finds.findIndex((x) => same(x) === same(find));
      if (at < 0) return;
      if (at >= this.shown) { this.shown = at + 1; this.draw(); }
      const row = body?.querySelector<HTMLElement>(`[data-check="${at}"]`);
      row?.focus({ preventScroll: true });
      row?.scrollIntoView?.({ block: 'center' });
      this.go(this.finds[at]!, Math.min(place, this.finds[at]!.places.length - 1));
      return;
    }
    const [what, rest = ''] = [key.slice(0, key.indexOf('-')), key.slice(key.indexOf('-') + 1)];
    const el = body?.querySelector<HTMLElement>(key === 'ways' ? '.check-doors summary' : key === 'seen' ? '.check-seen summary' : what === 'field' ? `[data-check-field="${rest}"]` : what === 'on' ? `[data-check-on="${rest}"]` : `[data-check-mat^="${rest}"]`);
    if (key === 'ways' || key === 'seen') el?.closest('details')?.setAttribute('open', '');
    for (let up = el?.parentElement?.closest('details'); up; up = up.parentElement?.closest('details')) up.setAttribute('open', '');
    el?.focus({ preventScroll: true });
    el?.scrollIntoView?.({ block: 'center' });
  }

  // ───────────────────────── 종이와 CSV ─────────────────────────

  private readonly asked = new Set<string>();
  /**
   * 618차: 값을 치고 바로 누른 것이다. 도는 점검이 끝나기를 기다려 그 답으로 한다. 만드는 사이 다시 점검하기 시작했으면 그 답으로 다시 한다.
   * 읽지 못한 칸이 있으면 그 칸으로 간다(까닭은 이미 화면에 있다). 접었거나 목록이 바뀌었으면 그만두고 그렇다고 말한다
   */
  private async settled<T>(what: string, make: (alive: () => boolean) => Promise<T | null>): Promise<T | null> {
    if (this.asked.has(what)) return null;
    this.asked.add(what);
    const { list } = this;
    try {
      while (this.opened && this.list === list) {
        if (this.busy) await this.rest();
        else if (this.unread) { this.body?.querySelector<HTMLElement>('[data-check-field][aria-invalid]')?.focus(); return null; }
        // 점검하지 못한 까닭은 이미 화면에 있다
        else if (!this.report) return null;
        else {
          const { turn } = this;
          const got = await make(() => turn === this.turn);
          if (got !== null) return got;
        }
      }
      this.host.notify?.(HALTED);
      return null;
    } finally {
      this.asked.delete(what);
    }
  }
  private async print(): Promise<void> {
    try {
      const page = await this.settled('print', (alive) => this.page(alive));
      if (!page) return;
      const [w, tall] = PAPERS[this.paper]!;
      printPages(h('div', { class: 'print-sheet print-steps print-checks', 'aria-hidden': 'true', ...SKIP, translate: 'no' }, h('style', {}, `@page{size:${w}mm ${tall}mm;margin:${MARGIN}mm}`), page));
      this.host.out();
    } catch (e) {
      console.error(e);
      this.failed = '그림을 만들지 못했습니다';
      this.draw();
    }
  }
  /** 608차: 읽지 못한 칸이 있어 점검할 수 없다 */
  get unread(): boolean {
    return typeof this.values() === 'string';
  }
  /** 넣은 값과 볼 것, 고른 여는 법. 달라지면 만들던 쪽과 맞지 않는다 */
  get sign(): string {
    return JSON.stringify([this.kept, this.furn.kept?.ways, this.host.setsSign?.()]);
  }
  /** 608차: 작업 묶음에 넣을 쪽. 펴지 않았어도 점검한다. 멈췄으면 null */
  async pack(paper: string, alive: () => boolean): Promise<HTMLElement | null> {
    for (;;) {
      if (this.busy) await this.rest();
      else if (!this.report) await this.run();
      if (!alive()) return null;
      const { turn } = this;
      // 그사이 다시 점검하기 시작했으면 그 답으로
      if (this.busy) continue;
      if (!this.report) throw new Error(FAILED);
      const page = await this.page(() => alive() && turn === this.turn, paper);
      if (page) return h('div', { class: 'print-steps print-checks' }, page);
      if (!alive()) return null;
    }
  }
  /** 표와, 부품이 만나는 것마다의 그림 */
  async page(alive: () => boolean = () => true, paper = this.paper): Promise<HTMLElement | null> {
    const { finds, d } = this;
    const [w] = PAPERS[paper]!;
    const half = (w - 2 * MARGIN - GAP) / 2;
    const p = (m: Mixed): HTMLElement => h('p', {}, ...mixNodes(m));
    const cells: HTMLElement[] = [];
    for (const [k, x] of finds.entries()) {
      if (!x.b && x.kind !== 'float' && x.kind !== 'tip') continue;
      const svg = await pace(this.fig(x.places[0]!, [half, TALL]), alive);
      if (svg === undefined) return null;
      cells.push(h('div', { class: 'step-cell' }, h('h2', {}, ...mixNodes(joinMixed([[`${fmtCount(k + 1)}`], this.title(x)]))), h('div', { class: 'step-fig', html: svg }), p(x.text)));
    }
    const rows: HTMLElement[] = [];
    for (let k = 0; k < cells.length; k += 2) rows.push(h('div', { class: 'step-pair' }, ...cells.slice(k, k + 2)));
    const { typed, off } = this.kept;
    const date = new Date().toLocaleDateString(document.documentElement.lang || undefined);
    return h(
      'section',
      { class: 'step-doc' },
      h('p', { class: 'draw-doc' }, ...mixNodes([F(d.name)]), ` · ${date}`),
      h('h1', {}, uiText('만들기 전 점검')),
      p(this.sum),
      p(joinMixed(FIELDS.filter((k) => k !== 'ends' && typed[k].trim()).map((k): Mixed => { const unit = UNITS[k]?.[this.side === 'in' ? 1 : 0] ?? this.side; return mix`${F(uiText(LABELS[k]))} ${F(typed[k])}${unit === '°' ? '°' : unit && ` ${unit}`}`; }))),
      this.report!.sagged.some((x) => !x.lack) || finds.some((x) => x.kind === 'tip') ? p(joinMixed([[typed.ends ? '붙인 끝은 완전히 물린 것으로 셈함' : '붙인 끝은 얹힌 것으로 셈함'], ['처짐과 넘어짐은 넣은 값으로 셈한 것이고 안전하다고 보증하지 않습니다.']])) : null,
      finds.length ? h('div', { class: 'print-list print-table' }, h('table', {}, h('thead', {}, h('tr', {}, ...['번호', '볼 것', '부품', '잰 것', '개수'].map((x) => h('th', {}, uiText(x))))), h('tbody', {}, ...finds.map((x, k) => h('tr', {}, h('td', {}, `${fmtCount(k + 1)}`), h('td', { class: 'is-name' }, uiText(CHECKS[x.kind])), h('td', { class: 'is-name' }, ...mixNodes(this.title(x))), h('td', { class: 'is-name' }, ...mixNodes(x.text)), h('td', {}, fmtCount(x.places.length))))))) : null,
      h('h2', {}, uiText('본 것과 보지 못한 것')),
      h('ul', {}, ...KEYS.filter((k) => !off.includes(k)).flatMap((k) => this.looked(k)).map((m) => h('li', {}, ...mixNodes(m))), ...(off.length ? [h('li', {}, ...mixNodes(mix`끄고 보지 않은 것: ${F(KEYS.filter((k) => off.includes(k)).map((k) => uiText(CHECKS[k])).join(', '))}`))] : [])),
      p(['잘못이라는 뜻이 아니라 모형에서 잰 값입니다.']),
      ...rows,
    );
  }
  /** 그 자리의 부품들. 문과 서랍은 걸린 자세로 */
  private *fig(place: Place, room: readonly [number, number]): Generator<void, string> {
    const { d, list, model, furn } = this;
    const { meshes, lines } = d.scene;
    const all = new Map(Array.from({ length: meshes.length + lines.length }, (_, i) => [i, null] as const));
    const shapes = [];
    const { base, mm } = model!;
    const own = [...new Set([...place.own, ...(place.moved ?? []).flatMap((x) => x.own)])];
    for (const k of own) {
      const some = model!.aparts[k]!.map((i) => furn.aparts[i]!);
      const got = yield* gather(d, list!, all, some);
      const by = boxOf(d, some[0]!).min.map((v, c) => (v - base[c]!) * mm);
      const to = place.moved?.find((x) => x.own.includes(k))?.go ?? ((a: Float64Array): Float64Array => a);
      const move = (a: Float64Array): Float64Array => to(a.map((v, i) => v + by[i % 3]!));
      shapes.push(yield* shapeOf(got.bodies.map((b) => move(b.tris)), move(got.edges), move(got.silent)));
    }
    const unit = model!.units.find((u) => place.own.some((k) => u.ask.own.includes(k))) ?? model!.units[0];
    const stand = unit ? { right: unit.ask.right, front: unit.ask.front } : { right: [1, 0, 0] as V3, front: [0, -1, 0] as V3 };
    // 가구를 통째로 보이는 것(넘어짐)에는 번호를 붙이지 않는다
    const words = (place.first > 2 && place.first === place.own.length ? [] : place.own.slice(0, 2)).flatMap((k, i) => { const a = furn.aparts[model!.aparts[k]![0]!]!; return a.row < 0 ? [] : [{ own: [i], text: String(list!.rows[a.row]!.no ?? a.row + 1), on: true }]; });
    // 한 부품이 다른 것에 가려 번호를 붙이지 못했으면 뒤나 왼쪽, 아래에서 본다
    let best = null as Fig | null;
    for (const way of [null, stand.front.map((v) => -v), stand.right.map((v) => -v), [0, 0, -1]]) {
      const fig = yield* figOf({ shapes, light: [], dark: [{ own: own.map((_, i) => i), by: [0, 0, 0] }], frame: viewFor(stand, way ? [way as V3] : []).frame, room, words, ties: [] });
      if (!best || fig.lost.length < best.lost.length) best = fig;
      if (!best.lost.length) break;
    }
    return figSvg(best!);
  }
  /** 찾은 것의 CSV */
  csv(lang: string): string {
    const comma = usesDecimalComma(lang);
    const { per, name: unit } = plainUnit(this.d.units);
    const digits = 2 + Math.ceil(Math.log10(per));
    return table(
      ['번호', '볼 것', '부품 번호', '몇째', '이름', '상대 부품 번호', '상대의 몇째', '상대의 이름', '측정값', '단위', '곳', '세부'],
      this.finds.map((x, k) => {
        const [a, b] = x.ids;
        return [String(k + 1), text(uiText(CHECKS[x.kind])), text(a?.[0] ?? ''), a?.[1] ?? '', text(mixText(x.a)), text(b?.[0] ?? ''), b?.[1] ?? '', text(x.b ? mixText(x.b) : ''), x.deg || x.in ? num(x.value, 1, comma) : num(x.value / per, digits, comma), text(x.deg ? '°' : (x.in ?? unit)), String(x.places.length), text(mixText(x.text))];
      }),
      comma,
    );
  }
  private async saveCsv(): Promise<void> {
    try {
      if ((this.busy || !this.report || this.unread) && !(await this.settled('csv', () => Promise.resolve(true)))) return;
      save(this.csv(document.documentElement.lang), nameOf(this.d.name, '-checks.csv'));
      this.host.track('csv');
      this.host.out();
    } catch (e) {
      console.error(e);
      this.failed = 'CSV를 저장하지 못했습니다';
      this.draw();
    }
  }
}
const span = ([lo, hi]: readonly [V3, V3]): number => Math.hypot(hi[0] - lo[0], hi[1] - lo[1], hi[2] - lo[2]);
/** 점 p를 지나 n쪽으로 그은 줄이 가장 앞에서 만나는 자리(p에서 n쪽으로 잰 거리). 만나지 않으면 −Infinity */
function ahead(t: Float64Array, p: V3, n: readonly number[]): number {
  let best = -Infinity;
  for (let k = 0; k < t.length; k += 9) {
    const [ax, ay, az] = [t[k]! - p[0], t[k + 1]! - p[1], t[k + 2]! - p[2]];
    const [bx, by, bz, cx, cy, cz] = [t[k + 3]! - t[k]!, t[k + 4]! - t[k + 1]!, t[k + 5]! - t[k + 2]!, t[k + 6]! - t[k]!, t[k + 7]! - t[k + 1]!, t[k + 8]! - t[k + 2]!];
    const [hx, hy, hz] = [n[1]! * cz - n[2]! * cy, n[2]! * cx - n[0]! * cz, n[0]! * cy - n[1]! * cx];
    const d = bx * hx + by * hy + bz * hz;
    if (Math.abs(d) < 1e-9) continue;
    const u = -(ax * hx + ay * hy + az * hz) / d;
    const [qx, qy, qz] = [-(ay * bz - az * by), -(az * bx - ax * bz), -(ax * by - ay * bx)];
    const v = (n[0]! * qx + n[1]! * qy + n[2]! * qz) / d;
    if (u < 0 || v < 0 || u + v > 1) continue;
    best = Math.max(best, (cx * qx + cy * qy + cz * qz) / d);
  }
  return best;
}
/** 꺾인 변(두 점씩): 이웃한 두 면이 한 평면이 아닌 변 */
function creased(t: Float64Array): Float64Array {
  const by = new Map<string, { p: number[]; n: number[]; n2?: number[] }>();
  const at = (k: number): string => [0, 1, 2].map((c) => Math.round(50 * t[k + c]!)).join();
  for (let k = 0; k < t.length; k += 9) {
    const [a, b] = [[3, 4, 5], [6, 7, 8]].map((l) => l.map((i, c) => t[k + i]! - t[k + c]!)) as [number[], number[]];
    const n = [a[1]! * b[2]! - a[2]! * b[1]!, a[2]! * b[0]! - a[0]! * b[2]!, a[0]! * b[1]! - a[1]! * b[0]!];
    const l = Math.hypot(...n) || 1;
    const u = n.map((v) => v / l);
    for (let e = 0; e < 3; e++) {
      const [i, j] = [k + 3 * e, k + 3 * ((e + 1) % 3)];
      const [from, to] = [at(i), at(j)];
      const had = by.get(`${to}|${from}`) ?? by.get(`${from}|${to}`);
      if (had) had.n2 = u;
      else by.set(`${from}|${to}`, { p: [t[i]!, t[i + 1]!, t[i + 2]!, t[j]!, t[j + 1]!, t[j + 2]!], n: u });
    }
  }
  return Float64Array.from([...by.values()].flatMap(({ p, n, n2 }) => (!n2 || Math.abs(n.reduce((s, v, c) => s + v * n2[c]!, 0)) < 0.94 ? p : [])));
}
