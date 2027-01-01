/**
 * 601차: 「작업장」(누를 때 받는 조각) — 자르고 가공하고 조립하는 동안 휴대폰이나 태블릿을 작업대에 두고 부품마다 어디까지 했는지 표시하는 화면. 셈은 shopmarks.ts, 기억하고 고친 파일로 잇는 것은 furnview.ts다.
 *
 * - 화면을 다 덮는 상자로 연다. 원판마다 · 부품마다 · 가구마다 보고, 어디에서 표시해도 같은 표시다. 그래서 남은 수의 합이 어디에서나 같다
 * - 누르는 칸은 모두 60 px 넘게(장갑 낀 손). 잘못 누르면 같은 것을 다시 누르거나 「되돌리기」로 방금 전으로 돌아간다(100번까지)
 * - 이름표의 번호를 치면 그 부품의 가공 도면과 남은 수, 든 가구와 원판이 나온다. 3D에서는 그 부품을 강조하고, 표시한 것을 숨겨 남은 것만 볼 수 있다. 숨기는 것은 보기뿐이다: 목록과 배치는 그대로다
 * - 원판은 「원판에 앉히기」의 지금 배치이고 원재는 「각재 자르기」의 것이다. 602차: 하나라도 잘랐다고 표시한 장은 굳어, 다시 앉혀도 번호와 자리가 그대로다(laid.ts). 배치를 함께 기억하므로 다시 열면 그 배치가 바로 나온다.
 *   손으로 굳히고 풀 수 있고, 잘못 자른 부품은 그 자리를 못 쓰는 것으로 두고 다시 자를 것에 넣는다. 배치를 적기 전(601차)에 표시만 한 파일에서는 표시할 때 본 배치와 달라졌으면 그렇다고 말한다
 * - 화면이 꺼지지 않게 하는 것(Screen Wake Lock)은 브라우저가 되면 켜고, 안 되면 말한다. 다른 앱을 보고 오면 브라우저가 풀므로 다시 켠다
 * - 603차: 가구마다 조립 설명서(stepview.ts)의 단계를 하나씩 보며 그 단계의 부품을 한꺼번에 「조립함」으로 표시한다. 차례를 고치면 여기도 바뀐다
 * - 606차: 「실었음」은 부품이 아니라 묶음(loadview.ts)마다다. 누르면 든 부품을 모두 실은 것이고, 자르거나 가공하거나 조립했다고 표시하지 않은 부품이 들었으면 말한다. 부품의 세 단계는 바꾸지 않는다
 * - 608차: 「설치함」은 놓을 것(installview.ts)마다다. 설치도의 차례대로 보이고, 먼저 놓을 것이 남았거나 아직 싣지 않은 묶음의 것이면 말한다. 부품의 세 단계는 바꾸지 않는다
 * - 612차: 원판마다 켜는 차례(sawview.ts)를 한 걸음씩 크게 넘긴다. 「켰음」을 누르면 그 걸음에서 다 나온 부품을 「잘랐음」으로 표시하고 다음 걸음으로 간다. 겹쳐 켜는 원판이면 겹친 장의 부품까지다.
 *   다시 열면 표시한 부품이 나온 걸음의 다음부터 보인다. 부품이 나오지 않는 걸음까지 했는지는 이 창에서만 기억한다
 * - 619차: 이름표의 QR(piecetag.ts)을 카메라나 사진에서 읽어(scan.ts) 그 한 장으로 간다. 한 장의 화면에서는 단추 하나로 다음 단계를 표시하고, 같은 부품이 여럿이어도 읽은 한 장만 표시한다. 번호를 「12 (3/4)」처럼 몇째까지 치면 같은 데로 간다
 * - 619차: 단계를 더할 수 있다(엣지 · 포장 등). 저마다 따로 표시하고, 하나라도 했으면 이미 자른 것이다. 두 기기의 표시는 단계마다 늦게 누른 쪽으로 합치고, 남은 것의 표를 낸다(shoplist.ts)
 * - 621차: 찍히거나 잘못 자른 한 장을 다시 만든다(remakeview.ts — 누를 때 받는다). 그 한 장의 표시는 처음부터가 되고, 새로 켤 자리는 굳은 장으로 든다. 까닭과 날을 적어 두고 까닭마다의 수를 보인다
 * - 일의 양: 한 번 누를 때마다 부품 수에 비례한다
 */
import type { IndexRange } from 'opencad-viewer3d';
import { runsOf } from './apartmesh';
import type { SkpDoc } from './doc';
import { h } from './dom';
import type { DrawView } from './drawview';
import type { EdgeView } from './edgeview';
import { downloadBlob } from './exporter';
import { fileText as F, joinMixed, mix, type Mixed, nameText } from './filetext';
import { fmtCount, fmtNum } from './format';
import type { FurnView, Unit } from './furnview';
import { mixNodes, mixText, uiText } from './i18n';
import { pickSkp } from './infotab';
import { closeWatch } from './kbd';
import { moreBtn } from './more';
import { bothOf, type Laid } from './laid';
import type { InstallView, PutLine } from './installview';
import { anyLoaded, type Load } from './loads';
import type { LoadView } from './loadview';
import { hatched, type ShopSaw, type ShopSheet } from './nestview';
import { kindName, unitNo, unitText } from './owners';
import { groupSection, hint } from './panel';
import { noOf, noText, noTextOf, readNo, timesText } from './partno';
import { nameOf, save } from './partscsv';
import { names, put } from './platetext';
import { sawPic, sawSaid, sawSum, sawTitle, stuckText } from './sawview';
import type { PlateList } from './protocol';
import type { Card, Plan, StepView } from './stepview';
import { type Lost, readTag, type Sought } from './piecetag';
import { type Again, REASONS, reasonSums, redoAt, seatIn } from './remakejob';
import type { Made, RemakeView } from './remakeview';
import { Scan } from './scan';
import { type ListRow, type ListStage, listCsv, listXlsx, printList, type ShopList } from './shoplist';
import { loadPaper } from './paperstore';
import { cleared, did, EXTRAS, type ExtraStage, type KeptDone, keyOf, type Left, leftExtra, leftOf, levelOf, type LostMark, marked, type Marks, type Mask, nextOf, type Pieces, readMarks, type Redo, settledRedo, type Stage, STAGE_NAME, STAGES, stamped, voided, writeMarks } from './shopmarks';
import { normalizeRanges } from './tree';
import { plainUnit, usesDecimalComma } from './units';

/** 602차: 장마다의 배치를 내고 다시 앉히는 것(원판이나 원재) */
export interface ShopSource {
  boardsOf(): { sheets: ShopSheet[]; sign: string } | null;
  /** 배치를 새로 할 때마다 는다 */
  readonly round: number;
  restore(): boolean;
  begin(): Promise<boolean>;
  /** sure: 부품이 빠져 있어도 그대로 보인다. 아니면 지금 부품과 맞을 때만 */
  follow(laid: Laid, sure?: boolean): boolean;
  record(): Laid | null;
  locked(no: number, on: boolean): Laid | null;
  spoilt(row: number, nth: number): Laid | null;
  /** 자르지 않았는데 아직 어느 장에도 없는 부품의 수(앉히지 않기로 한 것은 빼고) */
  loose(): number;
  touch(keys: ReadonlySet<string>): void;
  /** 사람이 굳힌 것을 모두 푼다 */
  loosen(): void;
  /** 굳은 장의 빈 자리에도 새 부품을 앉힌다. spare(613차): 자르고 남는 토막부터 */
  refill(what?: 'fill' | 'spare'): Promise<boolean>;
  /** 613차: 굳은 원판에 쓸 수 있는 남는 토막의 수(원재면 없다) */
  restsLeft?(): number;
}
/** 가구 나누기에서 쓰는 것(609차: 모은 목록은 이만큼만 짓는다 — poolview.ts) */
export type ShopFurn = Pick<FurnView, 'aparts' | 'lost' | 'marked' | 'owner' | 'pieces' | 'ready' | 'takeWork' | 'tagger' | 'tick' | 'units' | 'workText' | 'rest'>;
export interface ShopHost {
  /** 탭을 다시 그린다 */
  show(): void;
  /** 3D의 보이기를 다시 맞춘다 */
  refresh(): void;
  /** 그 줄의 부품을 3D에서 강조한다. nth(619차): 그 한 장만 */
  light(row: number, nth?: number): void;
  /** 휴대폰이면 패널을 닫아 3D가 보이게 */
  reveal(): void;
  /** 3D 보기를 담은 칸 */
  stage(): HTMLElement | null;
  /** 상자를 열었다(back: Esc가 할 일) · 닫았다(null) */
  modal(back: (() => void) | null): void;
  /** 「원판에 앉히기」나 「각재 자르기」의 칸으로 */
  toNest(kind: 'sheet' | 'bar'): void;
  /** 603차: 조립 설명서(받지 못했으면 알리고 null) */
  steps?(): Promise<StepView | null>;
  /** 606차: 현장에 보낼 묶음(받지 못했으면 알리고 null) */
  loads?(): Promise<LoadView | null>;
  /** 608차: 설치도(받지 못했으면 알리고 null) */
  installs?(): Promise<InstallView | null>;
  /** 609차: 여러 현장을 모은 목록이다. 가구 대신 현장이고, 3D 보기에는 없다 */
  site?: true;
  /** 621차: 다시 만들기(받지 못했으면 알리고 null)와, 3D에서 고른 부품 한 장(여럿이거나 부품이 아니면 null) */
  remake?(): Promise<RemakeView | null>;
  picked?(): Again | null;
}

/** 사람이 더하지 않은 세 단계 */
type Base = (typeof STAGES)[number];
const NAMES: Readonly<Record<Base, string>> = { 1: '잘랐음', 2: '가공함', 3: '조립함' };
const TODO: Readonly<Record<Base, (n: number) => string>> = { 1: (n) => `자를 것 ${fmtCount(n)}개 남음`, 2: (n) => `가공할 것 ${fmtCount(n)}개 남음`, 3: (n) => `조립할 것 ${fmtCount(n)}개 남음` };
const NONE: Readonly<Record<Base, string>> = { 1: '자를 것 없음', 2: '가공할 것 없음', 3: '조립할 것 없음' };
const OVER: Readonly<Record<Base, string>> = { 1: '모두 잘랐음', 2: '모두 가공함', 3: '모두 조립함' };
const OFF: Readonly<Record<Base, string>> = { 1: '「잘랐음」 풀기', 2: '「가공함」 풀기', 3: '「조립함」 풀기' };
const SUMS: Readonly<Record<Base, (n: number) => string>> = { 1: (n) => `잘랐음 ${fmtCount(n)}개`, 2: (n) => `가공함 ${fmtCount(n)}개`, 3: (n) => `조립함 ${fmtCount(n)}개` };
type Kind = 'sheet' | 'bar';
type Tab = Kind | 'part' | 'unit';
const TABS: readonly (readonly [Tab, string])[] = [['sheet', '원판'], ['bar', '원재'], ['part', '부품'], ['unit', '가구']];
/** 원판과 원재에서 다르게 부르는 것 */
const WORDS: Readonly<Record<Kind, { all: Readonly<Record<Base, string>>; pick: string; prev: string; next: string; off: string; hold: string; held: string; seat: string; wait: string; none: string; fix: string; bare: string; empty: string; fail: string; tip: string }>> = {
  sheet: {
    all: { 1: '이 장 모두 잘랐음', 2: '이 장 모두 가공함', 3: '이 장 모두 조립함' }, pick: '원판 고르기', prev: '앞 장', next: '다음 장', off: '이 장의 표시 풀기', hold: '이 원판 굳히기', held: '굳은 장입니다. 다시 앉혀도 번호와 자리가 그대로입니다.',
    seat: '원판에 앉히기', wait: '원판에 앉히는 중…', none: '아직 원판에 앉히지 않았습니다. 앉히면 원판마다 남은 부품이 보입니다.', fix: '원판의 크기 고치기', bare: '원판에서 자르는 판 부품이 없습니다.', empty: '원판에 앉힌 부품이 없습니다.', fail: '원판에 앉히지 못했습니다. 「원판에 앉히기」의 칸을 확인하세요.',
    tip: '배치도의 부품이나 그 밑의 칸을 누르면 표시하고, 다시 누르면 풉니다. 빗금 친 부품이 표시한 것입니다.',
  },
  bar: {
    all: { 1: '이 원재 모두 잘랐음', 2: '이 원재 모두 가공함', 3: '이 원재 모두 조립함' }, pick: '원재 고르기', prev: '앞 원재', next: '다음 원재', off: '이 원재의 표시 풀기', hold: '이 원재 굳히기', held: '굳은 원재입니다. 다시 셈해도 번호와 자리가 그대로입니다.',
    seat: '원재에서 자르기', wait: '원재를 셈하는 중…', none: '아직 원재를 셈하지 않았습니다. 셈하면 원재마다 남은 각재가 보입니다.', fix: '원재의 길이 고치기', bare: '원재에서 자르는 각재가 없습니다.', empty: '원재에서 자를 각재가 없습니다.', fail: '원재를 셈하지 못했습니다. 「각재 자르기」의 칸을 확인하세요.',
    tip: '배치도의 각재나 그 밑의 칸을 누르면 표시하고, 다시 누르면 풉니다. 빗금 친 각재가 표시한 것입니다.',
  },
};
const KINDS: readonly Kind[] = ['sheet', 'bar'];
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
  /** 606차: 실었거나 내린 묶음의 번호 */
  load?: number;
  /** 608차: 설치했거나 푼 것의 열쇠 */
  put?: string;
  /** 622차: 다시 만들기 전의 배치. 굳은 장이 없는 쪽은 적어 두지 않으므로 meta.laid에 없다. 되돌리면 이것으로 돌아간다: 전에는 새 장과 못 쓰는 자리가 화면의 배치에 남았다 */
  plan?: Laid;
  /** 612차: 켜는 차례에서 표시했으면 그 원판들과 걸음 */
  saw?: { nos: readonly number[]; at: number };
}
interface State {
  done: KeptDone;
  marks: Marks;
  pieces: Pieces;
}

/** 611차: 무늬를 이은 판이 있을 때 */
const RUNS = '무늬를 이은 부품은 번호가 같아도 서로 바꾸지 마세요. 차례는 앞에서 보아 왼쪽부터, 위부터입니다.';
export class ShopView {
  private list: PlateList | null = null;
  private state: State | null = null;
  private steps: Step[] = [];
  private stage: Stage = 1;
  private tab: Tab = 'sheet';
  /** 보는 장(원판과 원재마다)과, 배치를 새로 한 적이 있는지 볼 수. 잘못 잘라 다시 자를 것을 고르는 중인가 */
  private readonly at: Record<Kind, number> = { sheet: 0, bar: 0 };
  private rounds = '';
  private redo = false;
  /** 보는 가구(0은 어느 가구에도 들지 않은 것, null이면 모두)와 펴 놓은 부품의 줄 */
  private unit: number | null = null;
  private card = -1;
  /** 619차: 읽거나 고른 한 장(줄의 몇째). 없으면 −1. 그 위에 말할 것과, 읽는 화면 */
  private one = -1;
  private told: Mixed = [];
  private scan: Scan | null = null;
  private scanning = false;
  /** 603차: 차례대로 붙이는 화면. no: 가구(나누지 않았으면 0), at: 보는 단계 */
  private build: { no: number; view: StepView; plan: Plan; cards: Card[]; at: number } | null = null;
  private planning = false;
  /** 612차: 한 걸음씩 켜는 화면인가와, 원판의 번호마다 보던 걸음 */
  private sawing = false;
  private readonly sawAt = new Map<number, number>();
  /** 606차: 실을 묶음을 보는 중인가와 그 묶음들 */
  private packing = false;
  private loads: LoadView | null = null;
  /** 608차: 설치할 것을 보는 중인가와 그것들 */
  private putting = false;
  private installs: InstallView | null = null;
  private waiting = false;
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
  /** 621차: 다시 만드는 중인 화면 */
  private remaking: RemakeView | null = null;
  private lock: { release(): Promise<void> } | null = null;
  private awake: 'on' | 'off' | '' = '';
  /** 읽거나 저장한 것을 알리는 글(탭의 구역) */
  private note: Mixed = [];
  /** 619차: 합칠 때 한쪽에서 풀어 풀린 것들 */
  private less: { row: number; nth: number; mine: Mask; theirs: Mask; now: Mask }[] = [];

  constructor(
    private readonly host: ShopHost,
    private readonly d: SkpDoc,
    private readonly furn: ShopFurn,
    private readonly nest: ShopSource,
    private readonly draws: Pick<DrawView, 'works' | 'screen'>,
    private readonly edges: Pick<EdgeView, 'cut' | 'loops'>,
    private readonly bars: ShopSource | null = null,
  ) {}

  set(list: PlateList | null): void {
    const again = !!list && this.list === list;
    this.list = list;
    this.state = null;
    if (again) return this.redraw();
    this.steps = [];
    [this.at.sheet, this.at.bar, this.redo, this.sawing] = [0, 0, false, false];
    this.sawAt.clear();
    [this.unit, this.card, this.shown, this.said, this.note, this.build, this.packing, this.putting] = [null, -1, LINES, [], [], null, false, false];
    [this.one, this.told, this.less] = [-1, [], []];
    this.stopScan();
    if (!list) this.leave();
    else this.redraw();
  }
  /** 가구나 번호가 달라졌다 */
  regroup(): void {
    if (!this.list) return;
    this.state = null;
    this.redraw();
    this.reorder();
  }
  /** 603차: 조립 차례가 달라졌다. 보던 것이면 다시 */
  reorder(): void {
    const { build } = this;
    if (build) void this.openSteps(build.no, build.at);
  }
  /** 표시한 것이 있는가 */
  get any(): boolean {
    const { done } = this.load();
    return done.list.length > 0 || !!done.lost?.length || !!done.laid || !!done.redo?.length || anyLoaded(done.load) || !!done.put;
  }
  /** 606차: 묶음이 달라졌다 */
  repack(): void {
    this.state = null;
    if (this.packing) this.redraw();
  }

  /** 608차: 설치할 것이나 그 차례가 달라졌다 */
  reput(): void {
    this.state = null;
    if (this.putting) this.redraw();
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
  /** 부품마다 몇째 원판이나 원재인가 */
  private seated: Map<string, number> | null = null;
  private source(kind: Kind): ShopSource | null {
    return kind === 'sheet' ? this.nest : this.bars;
  }
  /** 지금 배치들. 배치를 새로 했으면 되돌릴 것은 처음부터다: 앞의 표시로 돌아가면 앞의 배치까지 돌아간다 */
  private boards(): Record<Kind, ReturnType<ShopSource['boardsOf']>> {
    const all = { sheet: this.nest.boardsOf(), bar: this.bars?.boardsOf() ?? null };
    const of = KINDS.flatMap((k) => all[k]?.sheets.flatMap((s, i) => s.pieces.map((p) => [keyOf(p.row, p.nth), i] as const)) ?? []);
    this.seated = of.length ? new Map(of) : null;
    this.fresh();
    return all;
  }
  private fresh(): void {
    const now = KINDS.map((k) => this.source(k)?.round ?? 0).join();
    if (now === this.rounds) return;
    [this.steps, this.rounds] = [[], now];
    this.sawAt.clear();
  }
  private seats(): Map<string, number> | null {
    return this.seated;
  }
  /** 602차: 지금 배치를 적을 꼴로. 셈하지 않은 쪽은 앞에 적은 그대로다 */
  private laid(change: (source: ShopSource, kind: Kind) => Laid | null = (x) => x.record()): Laid | undefined {
    const had = this.load().done.laid;
    const [sheet, bar] = KINDS.map((k) => { const x = this.source(k); return x ? change(x, k) : null; });
    return bothOf(sheet ?? null, bar ?? null, had);
  }
  /** 배치를 그대로 두고 적은 것에 맞춘다(굳히거나 자리를 못 쓰게 했거나 되돌렸다) */
  private follow(laid: Laid | undefined): void {
    if (!laid) for (const k of KINDS) this.source(k)?.loosen();
    for (const k of KINDS) if (laid && (k === 'sheet' ? laid.sheets.length : laid.bars?.length)) this.source(k)?.follow(laid);
  }
  private left(of: Iterable<readonly [number, number]>): Left['n'] {
    return leftOf(this.load().marks.of, of, this.works);
  }
  // ── 619차: 사람이 더한 단계 ──
  private get extra(): readonly ExtraStage[] {
    return this.load().done.extra ?? [];
  }
  private get stages(): Stage[] {
    return [...STAGES, ...this.extra.map((x) => x.id)];
  }
  private extraOf(s: Stage): ExtraStage | undefined {
    return this.extra.find((x) => x.id === s);
  }
  private nameOf(s: Stage): Mixed {
    return s <= 3 ? [NAMES[s as Base]] : [F(this.extraOf(s)?.name ?? '')];
  }
  private readonly edged = (row: number): boolean => this.edges.loops(row).length > 0;
  /** 그 단계에 할 것이 있는 줄인가 */
  private needs(row: number, s: Stage): boolean {
    return s === 2 ? this.works(row) : !this.extraOf(s)?.edge || this.edged(row);
  }
  private noneText(s: Stage): string {
    return s === 2 ? '가공할 것 없음' : '해당 없음';
  }
  /** 그 단계의 [남은 것, 모두] */
  private leftAt(of: Iterable<readonly [number, number]>, s: Stage): readonly [number, number] {
    const x = this.extraOf(s);
    return x ? leftExtra(this.load().marks.of, of, x, this.edged) : this.left(of)[(s as Base) - 1]!;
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
  private apply(said: Mixed, change: (of: Map<string, Mask>) => void, meta: Partial<Omit<KeptDone, 'list'>> = {}, rest?: Marks['rest'], /** 표시가 바뀔 때만 */ marks_ = false, load?: number, put?: string, /** 619차: 푼 단계 */ off: Stage | null = null): void {
    this.fresh();
    const { done, marks, pieces } = this.load(true);
    const of = new Map(marks.of);
    change(of);
    const before = new Map<string, Mask>();
    for (const key of new Set([...of.keys(), ...marks.of.keys()])) if ((of.get(key) ?? 0) !== (marks.of.get(key) ?? 0)) before.set(key, marks.of.get(key) ?? 0);
    const { list: _, ...was } = done;
    void _;
    if (!before.size && (marks_ || (!rest && !Object.keys(meta).length))) return;
    this.steps = [...this.steps.slice(1 - UNDO), { said, before, rest: marks.rest, meta: was, ...(load ? { load } : {}), ...(put ? { put } : {}) }];
    this.write({ ...was, ...meta }, { of, rest: rest ?? marks.rest }, pieces, off);
    this.said = said;
    this.redraw();
  }
  private write(meta: Omit<KeptDone, 'list'>, marks: Marks, pieces: Pieces, off: Stage | null = null): void {
    const list = writeMarks(marks, pieces);
    // 619차: 달라진 부품마다 지금 누른 때를. 되돌린 것도 지금 푼 것이다
    const { marks: old, done } = this.load();
    const ids = new Map<string, { at: string; path: string }>();
    const moved = new Set([...old.of.keys(), ...marks.of.keys()].filter((key) => (old.of.get(key) ?? 0) !== (marks.of.get(key) ?? 0)));
    const at = (of: ReadonlyMap<string, Mask>): Map<string, Mask> => new Map([...moved].map((key) => { const [row, nth] = key.split(' ').map(Number) as [number, number]; const id = pieces.id(row, nth); ids.set(id.at, id); return [id.at, of.get(key) ?? 0]; }));
    const when = stamped(done.when, at(old.of), at(marks.of), Math.floor(Date.now() / 1000), (x) => ids.get(x)?.path ?? '', off);
    this.furn.tick({ ...meta, ...(when.length ? { when } : {}), redo: undefined, unredo: undefined, ...settledRedo(done, meta, Math.floor(Date.now() / 1000)), list, ...(list.length ? {} : { plan: undefined }) });
    this.state = null;
    if (this.only) this.host.refresh();
  }
  private undo(): void {
    // 621차: 다시 만들기를 되돌리면 그 화면의 말도 맞지 않는다
    this.remaking = null;
    this.fresh();
    const step = this.steps.pop();
    if (!step) return;
    const { marks, pieces, done } = this.load(true);
    const of = new Map(marks.of);
    for (const [key, mask] of step.before) {
      if (mask) of.set(key, mask);
      else of.delete(key);
    }
    // 묶음은 그것만 되돌린다: 그 뒤에 이름표를 뽑은 것까지 되돌아가지 않게
    this.write({ ...step.meta, load: step.load ? this.loads!.toggled(step.load) : step.meta.load && !done.load ? step.meta.load : done.load, put: step.put ? this.installs!.toggled(step.put) : step.meta.put && !done.put ? step.meta.put : done.put }, { of, rest: step.rest }, pieces);
    if (step.load) this.loads!.marked();
    if (step.put) this.installs!.marked();
    if (step.meta.laid !== done.laid) this.follow(step.plan ?? step.meta.laid);
    for (const no of step.saw?.nos ?? []) this.sawAt.set(no, step.saw!.at);
    this.said = joinMixed([['되돌렸습니다'], step.said]);
    this.redraw();
  }
  /** 부품 하나하나에 표시하거나 푼다 */
  private put(l: readonly (readonly [row: number, nth: number])[], on: boolean, stage = this.stage, plan?: string): void {
    const rows = new Map<number, number>();
    for (const [row] of l) rows.set(row, (rows.get(row) ?? 0) + 1);
    const { rows: list } = this.list!;
    const [only] = rows.size === 1 ? [...rows.keys()] : [];
    const what: Mixed = only !== undefined ? mix`${F(noTextOf(list, only))}번 ${fmtCount(l.length)}개` : [`부품 ${fmtCount(l.length)}개`];
    // 602차: 자르기 시작한 장이 굳는다. 표시한 때의 배치를 함께 적는다
    const { of: had } = this.load(true).marks;
    if (on) {
      const cut = new Set(l.map(([row, nth]) => keyOf(row, nth)).filter((key) => !had.get(key)));
      for (const k of KINDS) this.source(k)?.touch(cut);
    }
    const laid = this.laid();
    this.apply(joinMixed([what, on ? this.nameOf(stage) : stage <= 3 ? [OFF[stage as Base]] : mix`「${put(this.nameOf(stage))}」 풀기`]), (of) => {
      for (const [row, nth] of l) {
        const key = keyOf(row, nth);
        const m = of.get(key) ?? 0;
        of.set(key, on ? (did(m, stage) ? m : marked(m, stage)) : cleared(m, stage));
      }
    }, { ...(plan ? { plan } : {}), ...(laid ? { laid } : {}) }, undefined, l.length > 0, undefined, undefined, on ? null : stage);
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
    this.host.light(row, this.one >= 0 && this.card === row ? this.one : undefined);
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
    this.scanning = false;
    box.append(this.side(), h('div', { class: 'shop-body', role: 'group', 'aria-label': '표시할 것', tabindex: '-1' }));
    document.body.append(box);
    const unwatch = closeWatch(() => this.dismiss());
    this.close_ = () => {
      this.box = this.close_ = null;
      this.stopScan();
      unwatch();
      this.host.modal(null);
      box.remove();
      for (const el of back) el.removeAttribute('inert');
      if (opener?.isConnected) opener.focus({ preventScroll: true });
    };
    const esc = (): void => (this.packing || this.putting ? this.dismiss() : this.scanning ? this.leaveScan() : this.remaking ? this.leaveRemake() : this.card >= 0 ? this.leaveCard() : this.build && this.tab === 'unit' ? this.leaveSteps() : this.sawing && this.tab === 'sheet' ? this.leaveSaw() : this.dismiss());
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
    // 앞에서 앉힌 적이 있으면 적어 둔 배치를 그대로, 맞지 않으면(고친 파일) 굳은 장만 두고 다시 앉힌다
    const { done } = this.load();
    const now = this.boards();
    for (const k of KINDS) if (!now[k] && (k === 'sheet' ? done.plan || done.laid?.sheets.length : done.laid?.bars?.length) && !this.source(k)?.restore()) await this.seatAll(k);
    if (this.box) this.redraw();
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
    const input = h('input', { type: 'text', inputmode: 'numeric', class: 'shop-input', id: 'shop-no', autocomplete: 'off', enterkeyhint: 'search', maxlength: 60 });
    input.value = this.typed;
    // 609차: 「가-12」처럼 현장의 글자까지
    if (this.host.site) input.inputMode = 'text';
    const error = h('p', { class: 'nest-error', id: 'shop-error', role: 'alert', hidden: true }, this.host.site ? '모은 부품에 없는 번호입니다. 「가-12」처럼 현장의 글자까지 넣으세요.' : '「부품」 목록에 없는 번호입니다.');
    input.addEventListener('input', () => {
      this.typed = input.value;
      error.hidden = true;
      ['aria-invalid', 'aria-describedby'].forEach((x) => input.removeAttribute(x));
    });
    find.addEventListener('submit', (e) => {
      e.preventDefault();
      // 이름표에는 「12 (3/4)」처럼 몇째도 적혀 있다: 앞의 수만 본다
      const tag = readTag(input.value);
      if (tag) return this.sought(input.value);
      const no = readNo(input.value, this.list!.rows);
      const row = this.list!.rows.findIndex((_, i) => noOf(this.list!.rows, i) === no);
      // 619차: 몇째까지 쳤으면 그 한 장
      const nth = Number(/\(?\s*(\d+)\s*\/\s*\d+\s*\)?\s*$/.exec(input.value.normalize('NFKC'))?.[1] ?? 0) - 1;
      if (row >= 0) return this.openCard(row, nth >= 0 && nth < this.list!.rows[row]!.count ? nth : -1);
      error.hidden = false;
      input.setAttribute('aria-invalid', 'true');
      input.setAttribute('aria-describedby', error.id);
      input.focus({ preventScroll: true });
      input.select();
    });
    find.append(h('label', { class: 'shop-label', for: 'shop-no' }, '이름표의 번호'), input, h('button', { class: 'shop-btn', type: 'submit' }, '찾기'));
    const scan = this.button('shop-scan', 'QR로 찾기', () => void this.openScan());
    return h(
      'div',
      { class: 'shop-side' },
      h('div', { class: 'shop-top' }, h('h2', { id: 'shop-title' }, this.host.site ? '여러 현장의 작업장' : '작업장'), this.button('shop-undo', '되돌리기', () => this.undo()), this.button('shop-close', '닫기', () => this.dismiss())),
      h('div', { class: 'shop-stages', role: 'group', 'aria-label': '표시할 단계' }),
      h('div', { class: 'shop-tabs', role: 'group', 'aria-label': '보는 방법' }),
      find,
      error,
      scan,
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
    const every = this.list.rows.flatMap((_, row) => this.every(row).map((k) => [row, k] as const));
    $('.shop-stages').replaceChildren(...this.stages.map((s) => {
      const b = this.button('shop-stage', '', () => {
        [this.stage, this.packing, this.putting] = [s, false, false];
        this.stopScan();
        if (this.only) this.host.refresh();
        this.redraw();
      }, !this.packing && !this.putting && this.stage === s, { 'data-shop': `stage-${s}` });
      const [left, all] = s <= 3 ? n[(s as Base) - 1]! : this.leftAt(every, s);
      b.replaceChildren(h('b', s <= 3 ? {} : SKIP, ...mixNodes(this.nameOf(s))), h('small', {}, !all ? '없음' : left ? `${fmtCount(left)}개 남음` : '완료'));
      return b;
    }), ...(this.host.loads ? [this.loadStage()] : []), ...(this.host.installs ? [this.putStage()] : []));
    $('.shop-tabs').replaceChildren(...TABS.filter(([tab]) => tab !== 'bar' || (this.bars && this.list!.rows.some((r) => r.bar))).map(([tab, label]) => this.button('shop-tab', tab === 'unit' && this.host.site ? '현장' : label, () => {
      [this.tab, this.card, this.shown, this.build, this.packing, this.putting, this.sawing] = [tab, -1, LINES, null, false, false, false];
      this.stopScan();
      if (tab !== 'part') this.unit = null;
      this.redraw();
      $('.shop-body').scrollTop = 0;
    }, !this.packing && !this.putting && !this.scanning && this.card < 0 && this.tab === tab, { 'data-shop': tab })));
    const undo = $('.shop-undo') as HTMLButtonElement;
    undo.disabled = !this.steps.length;
    const said = mixText(this.said);
    if ($('.shop-said').textContent !== said) $('.shop-said').textContent = said;
    const body = $('.shop-body');
    box.querySelector('.shop-scan')?.setAttribute('aria-pressed', String(this.scanning));
    // 카메라의 그림을 보는 동안에는 화면을 새로 만들지 않는다
    if (this.scanning && this.scan && body.contains(this.scan.el)) return;
    // 621차: 다시 만드는 화면은 제 칸만 다시 그린다
    if (this.remaking && body.contains(this.remaking.el)) return;
    body.replaceChildren(...this.lostNotice(), ...(this.scanning && this.scan ? [this.scan.el] : this.remaking ? [this.remaking.el] : this.packing ? this.loadPage() : this.putting ? this.putPage() : this.card >= 0 ? this.cardOf(this.card) : this.tab === 'sheet' || this.tab === 'bar' ? this.sheets(this.tab) : this.tab === 'part' ? this.parts() : this.build ? this.stepPage(this.build) : this.units()));
    this.drawStep();
    if (had === undefined || (document.activeElement && document.activeElement !== document.body && box.contains(document.activeElement))) return;
    // 칸이 없어졌으면(남은 것만 보는 중에 다 했거나 되돌릴 것이 없다) 표시할 것의 자리로
    const to = [...box.querySelectorAll<HTMLElement>('[data-shop]')].find((x) => x.dataset.shop === had && !(x as HTMLButtonElement).disabled);
    (to ?? body).focus({ preventScroll: true });
  }

  /** 단계의 남은 수: 「자를 것 3개 남음 · 모두 12개」 */
  private leftText([left, all]: readonly [number, number], stage = this.stage): Mixed {
    if (stage > 3) return !all ? mix`${put(this.nameOf(stage))}: 할 것 없음` : joinMixed([left ? mix`${put(this.nameOf(stage))}: ${fmtCount(left)}개 남음` : mix`${put(this.nameOf(stage))}: 모두 함`, [`모두 ${fmtCount(all)}개`]]);
    const s = stage as Base;
    return !all ? [NONE[s]] : joinMixed([[left ? TODO[s](left) : OVER[s]], [`모두 ${fmtCount(all)}개`]]);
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
        h('ul', { class: 'nest-left', ...SKIP }, ...l.map((x) => h('li', {}, ...mixNodes(joinMixed([mix`${F(noText(x.no))}번`, ...(x.size.length ? [[`${x.size.map(n).join(' × ')} ${unit}`]] : []), ...STAGES.flatMap((s) => (x.n[s - 1] ? [[SUMS[s](x.n[s - 1]!)]] : []))]))))),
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

  private async seatAll(kind: Kind, fill?: 'fill' | 'spare'): Promise<void> {
    if (this.busy) return;
    const source = this.source(kind);
    if (!source) return;
    this.busy = true;
    this.redraw();
    const holes = (): string | undefined => source.boardsOf()?.sheets.map((x) => (x.held ? x.free.join() : '')).join('|');
    /** 613차: 굳은 장에 든 부품의 수 */
    const seated = (): number => source.boardsOf()?.sheets.reduce((n, x) => n + (x.held ? x.pieces.length : 0), 0) ?? 0;
    const [was, had, laid, no] = [seated(), fill === 'fill' && holes(), !!this.load().done.laid, source.boardsOf()?.sheets[this.at[kind]]?.no];
    const ok = await (fill ? source.refill(fill) : source.begin());
    this.busy = false;
    [this.redo, this.state] = [false, null];
    if (!this.box) return;
    // 보던 장이 남아 있으면 그 장으로
    this.at[kind] = Math.max(0, source.boardsOf()?.sheets.findIndex((x) => x.no === no) ?? 0);
    if (!ok) this.said = [WORDS[kind].fail];
    else if (fill === 'spare') this.said = [seated() > was ? `굳은 원판의 남는 토막에 부품 ${fmtCount(seated() - was)}개를 앉혔습니다. 나머지는 새로 앉혔습니다.` : '굳은 원판의 남는 토막에 드는 부품이 없습니다.'];
    else if (fill) this.said = [had === holes() ? '그 자리에 드는 새 부품이 없습니다.' : '빈 자리에 새 부품을 앉혔습니다.'];
    else if (laid) this.said = ['굳은 것은 그대로 두고 나머지를 다시 앉혔습니다.'];
    this.redraw();
  }
  private sheets(kind: Kind): HTMLElement[] {
    const boards = this.boards()[kind];
    const words = WORDS[kind];
    const all = this.stage <= 3 ? words.all[this.stage as Base] : mixText(mix`모두 표시: ${put(this.nameOf(this.stage))}`);
    const fix = (): HTMLElement => this.button('shop-tonest', words.fix, () => { this.dismiss(); this.host.toNest(kind); });
    const own = (row: number): boolean => !!this.list!.rows[row]!.bar === (kind === 'bar');
    if (!boards) {
      if (this.busy) return [h('p', { class: 'shop-note', role: 'status' }, words.wait)];
      const rows = this.list!.rows.some((_, row) => own(row));
      return [
        h('p', { class: 'shop-note' }, rows ? words.none : words.bare),
        ...(rows ? [h('div', { class: 'shop-acts' }, this.button('shop-seat', words.seat, () => void this.seatAll(kind)), fix())] : []),
      ];
    }
    const { sheets, sign } = boards;
    if (!sheets.length) return [h('p', { class: 'shop-note' }, words.empty)];
    this.at[kind] = Math.min(this.at[kind], sheets.length - 1);
    const at = this.at[kind];
    const lefts = sheets.map((s) => this.leftAt(s.pieces.map((p) => [p.row, p.nth] as const), this.stage));
    const go = (k: number): void => {
      [this.at[kind], this.redo] = [k, false];
      this.redraw();
      this.box!.querySelector('.shop-body')!.scrollTop = 0;
    };
    const s = sheets[at]!;
    const now = lefts[at]!;
    const { plan, laid } = this.load().done;
    const seated = this.seated!;
    const bare = this.list!.rows.reduce((n, _, row) => n + this.every(row).filter((k) => !seated.has(keyOf(row, k))).length, 0);
    /** 자르지 않았는데 어느 장에도 없는 것: 잘못 잘라 다시 자를 것 */
    const loose = this.source(kind)!.loose();
    const chips = h('div', { class: 'shop-chips', role: 'group', 'aria-label': words.pick }, ...sheets.map((x, k) => {
      const [left, all] = lefts[k]!;
      const b = this.button(`shop-chip${x.held ? ' shop-held' : ''}`, '', () => go(k), k === at, { 'data-shop': `sheet-${k}`, 'aria-label': mixText(joinMixed([[x.name], ...(x.held ? [['굳음']] : []), this.leftText(lefts[k]!)])) });
      b.setAttribute('data-i18n-keep', 'aria-label');
      b.append(h('b', {}, String(x.no)), h('small', { 'aria-hidden': 'true' }, !all ? '–' : left ? fmtCount(left) : '✓'));
      return b;
    }));
    const saw = this.sawing && kind === 'sheet' ? s.saw?.() : null;
    if (saw) return [chips, ...this.sawPage(s, saw, sign)];
    const pieces = s.pieces.filter((p) => this.needs(p.row, this.stage)).map((p) => [p.row, p.nth] as const);
    const holes = sheets.filter((x) => x.held && x.free.length);
    return [
      chips,
      ...(plan && !laid && kind === 'sheet' && plan !== sign ? [h('p', { class: 'shop-warn', role: 'note' }, '표시할 때 본 배치와 지금 배치가 다릅니다. 이미 자른 부품이 다른 원판에 나올 수 있으니, 자르기 전에 원판과 견주세요.')] : []),
      ...(loose ? [h('div', { class: 'shop-warn', role: 'note' }, h('p', {}, `아직 자리가 없는 부품이 ${fmtCount(loose)}개 있습니다. 다시 앉히면 굳은 것은 그대로 두고 나머지만 새로 놓습니다.`), this.button('shop-reseat', '나머지 다시 앉히기', () => void this.seatAll(kind)), ...(this.source(kind)!.restsLeft?.() ? [this.button('shop-spare', '굳은 원판의 남는 토막부터 쓰기', () => void this.seatAll(kind, 'spare'))] : []))] : []),
      ...(holes.length ? [h('div', { class: 'shop-warn', role: 'note' }, h('p', SKIP, ...mixNodes(mix`설계나 재단 크기가 바뀌어 부품이 빠진 자리: ${F(holes.map((x) => `${mixText([x.name])} ${x.free.join(', ')}`).join(' · '))}`)), this.button('shop-fill', '그 자리에도 새 부품을 앉히기', () => void this.seatAll(kind, 'fill')))] : []),
      h('div', { class: 'shop-head' }, h('h3', SKIP, ...mixNodes(joinMixed([[s.name], s.what]))), h('p', SKIP, ...mixNodes(this.leftText(now)))),
      ...(s.held ? [h('p', { class: 'hint shop-stay' }, words.held)] : []),
      this.sheetPic(s, sign),
      h('div', { class: 'shop-acts' },
        this.button('shop-prev', words.prev, () => go(at - 1), undefined, { disabled: at === 0 }),
        this.button('shop-next', words.next, () => go(at + 1), undefined, { disabled: at === sheets.length - 1 }),
        this.button('shop-zoom', '두 배로 보기', () => { this.zoom = !this.zoom; this.redraw(); }, this.zoom),
        ...(s.saw ? [this.button('shop-saw', '켜는 차례대로', () => { [this.sawing, this.redo] = [true, false]; this.redraw(); this.toStep(); (this.box!.querySelector<HTMLElement>('.saw-go') ?? this.box!.querySelector<HTMLElement>('.shop-saw-back'))?.focus({ preventScroll: true }); })] : []),
        ...(pieces.length ? [now[0] ? this.button('shop-all', all, () => this.put(pieces.filter(([row, k]) => !did(this.mask(row, k), this.stage)), true, this.stage, sign)) : this.button('shop-none', words.off, () => this.put(pieces, false), undefined, { 'data-shop': 'shop-all' })] : []),
        this.button('shop-lock', words.hold, () => this.setHeld(kind, s), s.held),
        ...(s.held && s.pieces.length ? [this.button('shop-redo', '잘못 자른 것 고르기', () => { this.redo = !this.redo; this.redraw(); }, this.redo)] : []),
      ),
      ...(this.redo ? [h('p', { class: 'shop-warn', role: 'note' }, '잘못 자른 부품을 누르세요. 그 자리는 못 쓰는 것으로 두고, 그 부품은 다시 앉힐 때 다른 데에 놓습니다.')] : []),
      h('ul', { class: 'shop-pieces' }, ...s.pieces.map((p, k) => h('li', {}, this.piece(p, k, sign)))),
      hint(words.tip),
      ...(s.pieces.some((p) => p.tag) ? [hint(RUNS)] : []),
      ...(bare && kind === 'sheet' && bare > loose ? [hint(`원판에 없는 부품 ${fmtCount(bare - loose)}개는 「부품」에서 표시하세요. 각재이거나, 앉히지 못했거나, 앉힐 것으로 고르지 않은 부품입니다.`)] : []),
    ];
  }
  // ── 612차: 켜는 차례대로 ──

  private leaveSaw(): void {
    this.sawing = false;
    this.redraw();
    this.box!.querySelector<HTMLElement>('[data-shop="shop-saw"]')?.focus({ preventScroll: true });
  }
  /** 휴대폰에서도 조기대의 치수와 누를 단추, 그림이 한눈에 들게: 원판 고르는 칸을 지나 걸음부터 보인다 */
  private toStep(): void {
    this.box!.querySelector('.shop-saw-step')?.scrollIntoView?.({ block: 'start' });
  }
  /** 다 나온 부품을 표시했는가 */
  private sawn(l: ShopSaw['pieces'][number]): boolean {
    return l.every(([row, nth]) => did(this.mask(row, nth), 1));
  }
  private sawPage(s: ShopSheet, { told, pieces, nos, said }: ShopSaw, sign: string): HTMLElement[] {
    const { plan } = told;
    const all = plan.steps.length;
    const head = [
      h('div', { class: 'shop-acts' }, this.button('shop-saw-back', '배치도로', () => this.leaveSaw(), undefined, { 'data-shop': 'saw-back' })),
      h('div', { class: 'shop-head' }, h('h3', SKIP, ...mixNodes(joinMixed([nos.length > 1 ? mix`${F(nos.join(', '))}번 원판` : [s.name], s.what]))), h('p', SKIP, ...mixNodes(sawSum(plan)))),
    ];
    if (plan.stuck) return [...head, h('p', { class: 'shop-warn', role: 'note', ...SKIP }, ...mixNodes(stuckText(told)))];
    if (!all) return [...head, h('p', { class: 'shop-note' }, '켤 것이 없습니다. 원판이 그대로 부품입니다.')];
    // 표시한 부품이 나온 걸음의 다음부터
    const past = pieces.reduce((m, l, k) => (l.length && this.sawn(l) ? k + 1 : m), 0);
    const at = Math.min(this.sawAt.get(s.no) ?? past, all);
    const go = (k: number): void => {
      for (const no of nos) this.sawAt.set(no, k);
      this.redraw();
      this.toStep();
    };
    const back = this.button('shop-prev', '앞 걸음', () => go(at - 1), undefined, { disabled: at === 0 });
    if (at === all) return [...head, h('p', { class: 'shop-note', role: 'status' }, '이 원판을 다 켰습니다.'), h('div', { class: 'shop-acts' }, back)];
    const step = sawSaid(told, at);
    const own = pieces[at]!;
    const todo = own.filter(([row, nth]) => !did(this.mask(row, nth), 1));
    return [
      ...head,
      h('div', { class: 'shop-saw-step' },
        h('p', { class: 'shop-saw-no', role: 'status', ...SKIP }, sawTitle(at, all)),
        h('p', { class: `shop-saw-fence${step.moved ? ' saw-moved' : ''}`, ...SKIP }, h('strong', {}, ...mixNodes(step.fence)), ' ', h('small', {}, mixText([step.moved ? '조기대를 옮깁니다' : step.bare ? '조기대 그대로' : '조기대를 쓰지 않음']))),
        h('div', { class: 'shop-acts' }, back, this.button('shop-next saw-go', own.length && todo.length ? '켰음 · 나온 부품 잘랐음' : '켰음 · 다음 걸음', () => {
          for (const no of nos) this.sawAt.set(no, at + 1);
          const was = this.steps.at(-1);
          if (todo.length) this.put(todo, true, 1, sign);
          const now = this.steps.at(-1);
          if (now && now !== was) now.saw = { nos, at };
          go(at + 1);
        }, undefined, { 'data-shop': 'saw-go' })),
        h('div', { class: 'saw-pic nest-sheets', 'aria-hidden': 'true', html: sawPic(told, at) }),
        h('dl', { class: 'saw-told', ...SKIP }, ...([['켜는 쪽', step.cut], ['켤 조각', step.piece], ['대는 변', step.hold], ['나오는 것', step.kept], ...(step.left ? [['반대쪽', step.left] as const] : [])] as const).flatMap(([name, m]) => [h('dt', {}, mixText([name])), h('dd', {}, ...mixNodes(m))])),
        ...step.notes.map((m) => h('p', { class: 'shop-warn', role: 'note', ...SKIP }, ...mixNodes(m))),
      ),
      ...said.map((m) => h('p', { class: 'hint', ...SKIP }, ...mixNodes(m))),
      hint('「켰음」을 누르면 이 걸음에서 다 나온 부품을 「잘랐음」으로 표시하고 다음 걸음으로 갑니다. 변의 이름은 배치도에서 본 것입니다. 적힌 값은 조기대와 톱날 사이입니다.'),
    ];
  }
  /** 602차: 굳히거나 푼다 */
  private setHeld(kind: Kind, s: ShopSheet): void {
    const laid = this.laid((x, k) => (k === kind ? x.locked(s.no, !s.held) : x.record()));
    if (!laid) return;
    this.apply(joinMixed([[s.name], [s.held ? '굳힌 것을 풂' : '굳음']]), () => {}, { laid });
    this.follow(laid);
    this.redraw();
  }
  /** 602차: 잘못 잘랐다: 그 자리는 못 쓰고, 그 부품은 다시 자를 것이다 */
  private spoil(row: number, nth: number): void {
    const kind: Kind = this.list!.rows[row]!.bar ? 'bar' : 'sheet';
    const laid = this.laid((x, k) => (k === kind ? x.spoilt(row, nth) : x.record()));
    if (!laid) return;
    this.redo = false;
    this.apply(joinMixed([mix`${F(noTextOf(this.list!.rows, row))}번 ${fmtCount(1)}개`, ['다시 자를 것으로 둠']]), (of) => { of.delete(keyOf(row, nth)); }, { laid }, undefined, false, undefined, undefined, 1);
    this.follow(laid);
    this.redraw();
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
      // 629차: 맞물려 앉힌 짝은 두른 네모가 겹친다: 가운데가 가까운 것
      const from = (q: ShopSheet['pieces'][number]): number => Math.abs(q.x + q.dx / 2 - x) / q.dx + Math.abs(q.y + q.dy / 2 - y) / q.dy;
      const p = s.pieces.filter((q) => x >= q.x && x <= q.x + q.dx && y >= q.y && y <= q.y + q.dy).reduce<ShopSheet['pieces'][number] | null>((m, q) => (m && from(m) <= from(q) ? m : q), null);
      if (p) this.toggle(p.row, p.nth, sign);
    });
    return pic;
  }
  private toggle(row: number, nth: number, plan?: string): void {
    if (this.redo) return this.spoil(row, nth);
    if (!this.needs(row, this.stage)) {
      this.said = joinMixed([mix`${F(noTextOf(this.list!.rows, row))}번`, [this.noneText(this.stage)]]);
      return this.redraw();
    }
    const on = !did(this.load(true).marks.of.get(keyOf(row, nth)) ?? 0, this.stage);
    this.put([[row, nth]], on, this.stage, on ? plan : undefined);
  }
  private piece({ row, nth, tag }: ShopSheet['pieces'][number], k: number, sign: string): HTMLElement {
    const on = did(this.mask(row, nth), this.stage);
    const none = !this.needs(row, this.stage);
    const b = this.button('shop-piece', '', () => this.toggle(row, nth, sign), on, { 'data-shop': `piece-${k}`, disabled: none && !this.redo });
    const u = this.furn.owner(row, nth);
    b.append(
      h('b', {}, noTextOf(this.list!.rows, row)),
      h(
        'span',
        {},
        h('span', SKIP, ...mixNodes(joinMixed([this.title(row), ...(tag ? [[F(tag)]] : []), ...(u ? [[F(u.site ? unitText(u) : unitNo(u))]] : []), this.size(row)]))),
        h('small', this.stage > 3 && on ? SKIP : {}, ...(none ? [this.noneText(this.stage)] : on ? ['✓ ', ...mixNodes(this.nameOf(this.stage))] : ['아직'])),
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
      const none = !this.needs(row, this.stage);
      const n = own.filter((k) => did(this.mask(row, k), this.stage)).length;
      return { row, all: own.length, n, none };
    });
    const list = this.todo ? lines.filter((x) => !x.none && x.n < x.all) : lines;
    const ul = h('ul', { class: 'shop-rows' });
    const add = (k: number): HTMLElement => {
      const { row, all, n, none } = list[k]!;
      const no = noTextOf(rows, row);
      const open = this.button('shop-open', '', () => this.openCard(row), undefined, { 'data-shop': `row-${row}` });
      open.append(h('b', {}, no), h('span', SKIP, ...mixNodes(joinMixed([this.title(row), this.size(row)]))));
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
    const left = this.leftAt(this.all(), this.stage);
    return [
      h('div', { class: 'shop-head' }, h('h3', SKIP, ...mixNodes(this.unit === null ? ['모든 부품'] : this.unitName(u))), h('p', SKIP, ...mixNodes(this.leftText(left)))),
      h('div', { class: 'shop-acts' },
        this.button('shop-todo', '남은 것만', () => { [this.todo, this.shown] = [!this.todo, LINES]; this.redraw(); }, this.todo),
        ...(this.unit === null ? [] : [this.button('shop-every', '모든 부품으로', () => { [this.unit, this.shown] = [null, LINES]; this.redraw(); })]),
      ),
      ...(list.length ? [ul] : [h('p', { class: 'shop-note' }, this.todo ? '남은 것이 없습니다.' : '부품이 없습니다.')]),
      ...(more ? [more] : []),
      hint(this.host.site ? '같은 번호의 부품은 서로 바꿔도 같습니다. 현장의 글자가 다르면 다른 부품입니다. 줄을 누르면 그 부품의 도면을 봅니다.' : '같은 번호의 부품은 서로 바꿔도 같습니다. 줄을 누르면 가공 도면과 3D 자리를 봅니다.'),
      ...(this.boards().sheet?.sheets.some((b) => b.pieces.some((p) => p.tag)) ? [hint(RUNS)] : []),
    ];
  }
  /** 「3 / 10」과 하나씩 풀고 표시하는 단추 */
  private stepper(row: number, n: number, all: number, none: boolean, stage = this.stage): HTMLElement[] {
    const no = F(noTextOf(this.list!.rows, row));
    if (none) return [h('small', { class: 'shop-n' }, this.noneText(stage))];
    const say = (b: HTMLElement, what: Mixed): HTMLElement => (b.setAttribute('aria-label', mixText(joinMixed([what, this.nameOf(stage)]))), b.setAttribute('data-i18n-keep', 'aria-label'), b);
    return [
      h('span', { class: 'shop-n', ...SKIP }, `${fmtCount(n)} / ${fmtCount(all)}`),
      say(this.button('shop-less', '−', () => this.step(row, -1, stage), undefined, { 'data-shop': `less-${row}-${stage}`, disabled: n === 0 }), mix`${no}번 하나 풀기`),
      say(this.button('shop-plus', '+', () => this.step(row, 1, stage), undefined, { 'data-shop': `plus-${row}-${stage}`, disabled: n === all }), mix`${no}번 하나 표시`),
    ];
  }

  // ── 가구 ──

  private unitName(u: Unit | null): Mixed {
    return u ? kindName([u]) : ['어느 가구에도 들지 않음'];
  }
  private units(): HTMLElement[] {
    const { units, rest } = this.furn;
    const steps = (no: number): HTMLElement[] => (this.host.steps ? [this.button('shop-build', '차례대로 붙이기', () => void this.openSteps(no), undefined, { 'data-shop': `build-${no}`, disabled: this.planning })] : []);
    if (!units.length) return [h('p', { class: 'shop-note' }, '가구를 나누지 않은 모형입니다. 「판 부품」 탭의 「가구 나누기」에서 나누면 가구마다 남은 수가 보입니다.'), h('div', { class: 'shop-acts' }, ...steps(0))];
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
        b.append(h('b', SKIP, ...mixNodes(this.unitName(u))), ...STAGES.map((s) => h('span', { class: s === this.stage ? 'shop-now' : '', ...SKIP }, ...mixNodes(!n[s - 1]![1] ? [NONE[s]] : n[s - 1]![0] ? [TODO[s](n[s - 1]![0])] : [OVER[s]]))), ...this.extra.map((x) => { const [left, all] = this.leftAt(own.get(no) ?? [], x.id); return h('span', { class: x.id === this.stage ? 'shop-now' : '', ...SKIP }, ...mixNodes(!all ? mix`${F(x.name)}: 할 것 없음` : left ? mix`${F(x.name)}: ${fmtCount(left)}개 남음` : mix`${F(x.name)}: 모두 함`)); }));
        const go = u ? steps(no) : [];
        for (const x of go) {
          x.setAttribute('aria-label', mixText(joinMixed([this.unitName(u), ['차례대로 붙이기']])));
          x.setAttribute('data-i18n-keep', 'aria-label');
        }
        return h('li', {}, b, ...go);
      })),
      hint(this.host.site ? '현장을 누르면 그 현장의 부품만 보고 표시합니다. 표시는 그 현장의 파일에도 이어집니다.' : '가구를 누르면 그 가구에 드는 부품만 보고 표시합니다.'),
    ];
  }

  // ── 603차: 차례대로 붙이기 ──

  private async openSteps(no: number, at = -1): Promise<void> {
    if (this.planning || !this.host.steps) return;
    this.planning = true;
    if (at < 0) this.said = ['조립 차례를 정하는 중…'];
    this.redraw();
    let got: { view: StepView; plan: Plan } | null = null;
    const { list } = this;
    try {
      const view = await this.host.steps();
      const plan = await view?.planOf(this.furn.units.find((u) => u.no === no) ?? null);
      if (view && plan) got = { view, plan };
    } catch (e) {
      console.error(e);
    }
    this.planning = false;
    if (this.list !== list || !this.box || this.tab !== 'unit') return;
    const cards = got?.view.cards(got.plan) ?? [];
    this.said = got ? [] : ['조립 차례를 정하지 못했습니다.'];
    const first = cards.findIndex((c) => c.pieces.length && !this.built(c));
    this.build = got && cards.length ? { no, ...got, cards, at: Math.min(cards.length - 1, at < 0 ? Math.max(0, first) : at) } : null;
    this.redraw();
    if (at < 0) this.box.querySelector<HTMLElement>('.shop-units-back')?.focus({ preventScroll: true });
  }
  private leaveSteps(): void {
    const no = this.build?.no;
    this.build = null;
    this.redraw();
    this.box!.querySelector<HTMLElement>(`[data-shop="build-${no}"]`)?.focus({ preventScroll: true });
  }
  private built(c: Card): boolean {
    return c.pieces.every(([row, nth]) => did(this.mask(row, nth), 3));
  }
  private stepPage({ no, view, plan, cards, at }: NonNullable<ShopView['build']>): HTMLElement[] {
    const card = cards[at]!;
    const go = (k: number): void => {
      this.build!.at = k;
      this.redraw();
      this.box!.querySelector('.shop-body')!.scrollTop = 0;
    };
    const chips = h('div', { class: 'shop-chips', role: 'group', 'aria-label': '단계 고르기' }, ...cards.map((c, k) => {
      const left = c.pieces.filter(([row, nth]) => !did(this.mask(row, nth), 3)).length;
      const b = this.button('shop-chip', '', () => go(k), k === at, { 'data-shop': `step-${k}`, 'aria-label': mixText(joinMixed([c.title, ...(c.pieces.length ? [[left ? TODO[3](left) : OVER[3]]] : [])])) });
      b.setAttribute('data-i18n-keep', 'aria-label');
      b.append(h('b', {}, c.leg.id), h('small', { 'aria-hidden': 'true' }, !c.pieces.length ? '–' : left ? fmtCount(left) : '✓'));
      return b;
    }));
    const todo = card.pieces.filter(([row, nth]) => !did(this.mask(row, nth), 3));
    return [
      h('div', { class: 'shop-acts' }, this.button('shop-units-back', '가구 목록으로', () => this.leaveSteps())),
      h('div', { class: 'shop-head' }, h('h3', SKIP, ...mixNodes(joinMixed([...(no ? [this.unitName(plan.unit)] : []), card.title]))), h('p', SKIP, `${fmtCount(at + 1)} / ${fmtCount(cards.length)}`)),
      chips,
      h('div', { class: 'shop-acts' },
        this.button('shop-prev', '앞 단계', () => go(at - 1), undefined, { disabled: at === 0 }),
        this.button('shop-next', '다음 단계', () => go(at + 1), undefined, { disabled: at === cards.length - 1 }),
        ...(card.pieces.length ? [todo.length ? this.button('shop-all', '이 단계 모두 조립함', () => this.put(todo, true, 3)) : this.button('shop-none', '이 단계의 표시 풀기', () => this.put(card.pieces, false, 3), undefined, { 'data-shop': 'shop-all' })] : []),
      ),
      // 단추는 그림 위에: 다음 단계로 가며 맨 위로 올라가도 누른 단추가 보인다
      h('div', { class: 'shop-draw shop-step', ...SKIP }, h('div', { class: 'step-pic', 'aria-hidden': 'true' }), ...view.texts(plan, card)),
      ...(card.pieces.length ? [] : [hint('앞에서 맞춘 묶음을 붙이는 단계라 새로 표시할 부품이 없습니다.')]),
      hint('차례는 들어갈 길이 비어 있는지만 보고 정했습니다. 다르게 붙이려면 「판 부품」 탭의 「조립 설명서」에서 고치세요.'),
    ];
  }
  /** 보는 단계의 그림 */
  private drawStep(): void {
    const { build } = this;
    const pic = this.box?.querySelector<HTMLElement>('.shop-step .step-pic');
    if (!build || !pic) return;
    build.view.fig(build.plan, build.cards[build.at]!, [150, 120]).then((fig) => { if (fig && pic.isConnected) pic.innerHTML = build.view.svg(fig); }, (e: unknown) => console.error(e));
  }

  // ── 606차: 실을 묶음 ──

  private loadText(left: number, all: number): Mixed {
    return !all ? ['쌀 것이 없습니다.'] : joinMixed([[left ? `실을 묶음 ${fmtCount(left)}개 남음` : '모두 실었음'], [`모두 ${fmtCount(all)}개`]]);
  }
  private loadStage(): HTMLElement {
    const l: readonly { on?: true }[] = this.loads?.known ? this.loads.loads : (this.load().done.load?.loads ?? []);
    const left = l.filter((x) => !x.on).length;
    const b = this.button('shop-stage', '', () => {
      [this.packing, this.putting, this.card, this.shown, this.said, this.remaking] = [true, false, -1, LINES, [], null];
      this.redraw();
      this.box!.querySelector('.shop-body')!.scrollTop = 0;
    }, this.packing, { 'data-shop': 'stage-load' });
    b.replaceChildren(h('b', {}, '실었음'), h('small', {}, !l.length ? '묶음마다' : left ? `${fmtCount(left)}개 남음` : '완료'));
    return b;
  }
  private async getLoads(): Promise<void> {
    if (this.waiting) return;
    this.waiting = true;
    const { list } = this;
    this.loads = await this.host.loads!();
    await this.loads?.ready();
    this.waiting = false;
    if (this.list !== list || !this.packing) return;
    // 조각을 받지 못했으면 앱이 알렸다: 보던 것으로 돌아간다
    if (!this.loads) this.packing = false;
    this.redraw();
  }
  /** 아직 끝나지 않은 일: 단계마다 번호와 개수 */
  private undone(x: Load): Mixed[] {
    const by = STAGES.map(() => new Map<number, number>());
    for (const key of x.parts) {
      const row = Number(key.split(' ')[0]);
      const m = this.load().marks.of.get(key) ?? 0;
      const s = STAGES.find((k) => (k !== 2 || this.works(row)) && (k !== 3 || x.kind === 'whole') && !did(m, k));
      if (s) { const no = noOf(this.list!.rows, row); by[s - 1]!.set(no, (by[s - 1]!.get(no) ?? 0) + 1); }
    }
    if (x.parts.length > 1 && [...by[0]!.values()].reduce((s, n) => s + n, 0) === x.parts.length) return [['든 부품을 하나도 자르지 않음']];
    const nos = (l: Map<number, number>): Mixed => [F([...l].map((x) => timesText(...x)).join(', '))];
    return by.flatMap((l, k): Mixed[] => (!l.size ? [] : [k === 0 ? mix`자르지 않음: ${nos(l)}` : k === 1 ? mix`가공하지 않음: ${nos(l)}` : mix`조립하지 않음: ${nos(l)}`]));
  }
  private toggleLoad(x: Load): void {
    const [on, named] = [!x.on, this.load(true).marks.of.size > 0];
    this.apply(joinMixed([[`${fmtCount(x.no)}번 묶음`], [on ? '실었음' : '「실었음」 풀기'], ...(on && named ? this.undone(x) : [])]), () => {}, { load: this.loads!.toggled(x.no) }, undefined, false, x.no);
    this.loads!.marked();
  }
  private loadPage(): HTMLElement[] {
    const { loads: view } = this;
    if (!view?.known) {
      if (view?.broken) return [h('p', { class: 'shop-note', role: 'alert' }, '묶음을 나누지 못했습니다.')];
      void this.getLoads();
      return [h('p', { class: 'shop-note', role: 'status' }, '묶음을 나누는 중…')];
    }
    const { loads } = view;
    const left = loads.filter((x) => !x.on);
    const marks = this.load().marks.of.size > 0;
    const list = this.todo ? left : loads;
    const ul = h('ul', { class: 'shop-loads' });
    const add = (k: number): HTMLElement => {
      const x = list[k]!;
      const told = view.line(x);
      const b = this.button('shop-piece', '', () => this.toggleLoad(x), !!x.on, { 'data-shop': `load-${x.no}` });
      b.append(h('b', {}, fmtCount(x.no)), h('span', {}, h('span', SKIP, ...mixNodes(joinMixed([told.name, told.weight, ...(told.size ? [[F(told.size)]] : [])]))), h('small', SKIP, ...mixNodes(told.about)), h('small', {}, ...(x.on ? ['✓ ', '실었음'] : ['아직']))));
      ul.append(h('li', {}, b, ...[...(marks ? this.undone(x) : []), ...told.notes].map((m) => h('p', { class: 'load-note', ...SKIP }, ...mixNodes(m)))));
      return b;
    };
    const to = Math.min(this.shown, list.length);
    for (let k = 0; k < to; k++) add(k);
    const more = moreBtn(list.length, to, LINES, (from, end) => {
      this.shown = end;
      const first = add(from);
      for (let k = from + 1; k < end; k++) add(k);
      return first;
    });
    return [
      h('div', { class: 'shop-head' }, h('h3', {}, '실을 묶음'), h('p', SKIP, ...mixNodes(this.loadText(left.length, loads.length))), ...(left.length && left.length < loads.length ? [h('p', SKIP, ...mixNodes(mix`싣지 않은 것: ${F(mixText(view.sum(left)))}`))] : [])),
      h('div', { class: 'shop-acts' }, this.button('shop-todo', '남은 것만', () => { [this.todo, this.shown] = [!this.todo, LINES]; this.redraw(); }, this.todo)),
      ...(list.length ? [ul] : [h('p', { class: 'shop-note' }, loads.length ? '남은 것이 없습니다.' : '쌀 것이 없습니다.')]),
      ...(more ? [more] : []),
      ...(marks ? [] : [hint('자르거나 가공했다고 표시한 부품이 없어, 묶음에 든 부품이 다 됐는지는 말하지 않습니다.')]),
      hint('묶음을 누르면 든 부품을 모두 실은 것으로 표시하고, 다시 누르면 풉니다. 싸는 법과 이름표, 출고 목록은 「판 부품」 탭의 「포장과 출고」에 있습니다.'),
    ];
  }

  // ── 608차: 설치할 것 ──

  private putStage(): HTMLElement {
    const l: readonly { on: boolean }[] = this.installs?.known ? this.installs.lines() : [];
    const [left, some] = [l.filter((x) => !x.on).length, this.load().done.put?.loads.length ?? 0];
    const b = this.button('shop-stage', '', () => {
      [this.putting, this.packing, this.card, this.shown, this.said, this.remaking] = [true, false, -1, LINES, [], null];
      this.redraw();
      this.box!.querySelector('.shop-body')!.scrollTop = 0;
    }, this.putting, { 'data-shop': 'stage-put' });
    b.replaceChildren(h('b', {}, '설치함'), h('small', {}, l.length ? (left ? `${fmtCount(left)}개 남음` : '완료') : some ? `${fmtCount(some)}개 설치함` : '차례대로'));
    return b;
  }
  private async getInstalls(): Promise<void> {
    if (this.waiting) return;
    this.waiting = true;
    const { list } = this;
    this.installs = await this.host.installs!();
    await this.installs?.ready();
    this.waiting = false;
    if (this.list !== list || !this.putting) return;
    if (!this.installs) this.putting = false;
    this.redraw();
  }
  private togglePut(x: PutLine, all: readonly PutLine[]): void {
    const on = !x.on;
    // 차례에서 앞에 있는데 아직 놓지 않은 것
    const before = on ? all.filter((y) => y.step < x.step && !y.on).length : 0;
    this.apply(joinMixed([x.name, [on ? '설치함' : '「설치함」 풀기'], ...(before ? [[`차례에서 앞의 것 ${fmtCount(before)}개가 남음`]] : [])]), () => {}, { put: this.installs!.toggled(x.key) }, undefined, false, undefined, x.key);
    this.installs!.marked();
  }
  private putPage(): HTMLElement[] {
    const { installs: view } = this;
    if (!view?.known) {
      if (view?.broken) return [h('p', { class: 'shop-note', role: 'alert' }, '설치도를 만들지 못했습니다.')];
      void this.getInstalls();
      return [h('p', { class: 'shop-note', role: 'status' }, '놓을 자리를 재는 중…')];
    }
    const lines = view.lines();
    const left = lines.filter((x) => !x.on);
    const list = this.todo ? left : lines;
    /** 싣기 시작한 뒤라면 아직 싣지 않은 묶음에 든 것 */
    const { load } = this.load().done;
    const away = anyLoaded(load) ? new Set(load!.loads.flatMap((x) => (x.on ? [] : x.spots.map((s) => s.at)))) : null;
    const { pieces } = this.load();
    const unsent = (x: PutLine): boolean => !!away && x.put.own.some(([row, nth]) => away.has(pieces.id(row, nth).at));
    const ul = h('ul', { class: 'shop-loads' });
    const add = (k: number): HTMLElement => {
      const x = list[k]!;
      const b = this.button('shop-piece', '', () => this.togglePut(x, lines), x.on, { 'data-shop': `put-${x.key}` });
      b.append(h('b', {}, fmtCount(x.step)), h('span', {}, h('span', SKIP, ...mixNodes(joinMixed([x.name, [F(x.size)]]))), h('small', SKIP, ...mixNodes(x.where)), h('small', {}, ...(x.on ? ['✓ ', '설치함'] : ['아직']))));
      ul.append(h('li', {}, b, ...[...(!x.on && unsent(x) ? [['아직 싣지 않은 묶음에 든 부품이 있음'] as Mixed] : []), ...x.notes].map((m) => h('p', { class: 'load-note', ...SKIP }, ...mixNodes(m)))));
      return b;
    };
    const to = Math.min(this.shown, list.length);
    for (let k = 0; k < to; k++) add(k);
    const more = moreBtn(list.length, to, LINES, (from, end) => {
      this.shown = end;
      const first = add(from);
      for (let k = from + 1; k < end; k++) add(k);
      return first;
    });
    return [
      h('div', { class: 'shop-head' }, h('h3', {}, '설치할 것'), h('p', SKIP, ...mixNodes(!lines.length ? ['놓을 가구가 없습니다.'] : joinMixed([[left.length ? `설치할 것 ${fmtCount(left.length)}개 남음` : '모두 설치함'], [`모두 ${fmtCount(lines.length)}개`]])))),
      h('div', { class: 'shop-acts' }, this.button('shop-todo', '남은 것만', () => { [this.todo, this.shown] = [!this.todo, LINES]; this.redraw(); }, this.todo)),
      ...(list.length ? [ul] : lines.length ? [h('p', { class: 'shop-note' }, '남은 것이 없습니다.')] : []),
      ...(more ? [more] : []),
      hint('놓은 가구를 누르면 설치한 것으로 표시하고, 다시 누르면 풉니다. 벽마다의 도면과 차례 고치기는 「판 부품」 탭의 「설치도」에 있습니다.'),
    ];
  }

  // ── 부품 하나 ──

  // ───────────────────────── 619차: QR로 한 장 찾기 ─────────────────────────

  private async openScan(): Promise<void> {
    if (this.scanning) return this.leaveScan();
    [this.packing, this.putting, this.scanning, this.said, this.remaking] = [false, false, true, [], null];
    const scan = new Scan({
      known: (texts) => texts.flatMap((text) => { const t = readTag(text); return t ? [{ text, name: t === 'new' ? ['앱의 새 판에서 뽑은 이름표'] : mix`${F(noText(t.no))}번 ${fmtCount(t.nth)}/${fmtCount(t.count)}` }] : []; }),
      found: (text) => this.sought(text),
      type: () => { this.leaveScan(); this.box?.querySelector<HTMLElement>('.shop-input')?.focus({ preventScroll: true }); },
    });
    this.scan = scan;
    this.redraw();
    this.box!.querySelector('.shop-body')!.scrollTop = 0;
    scan.el.querySelector<HTMLElement>('h3')!.focus({ preventScroll: true });
    await scan.start();
  }
  private stopScan(): void {
    this.scan?.stop();
    [this.scan, this.scanning, this.remaking] = [null, false, null];
  }
  private leaveScan(): void {
    this.stopScan();
    this.redraw();
    this.box?.querySelector<HTMLElement>('[data-shop="shop-scan"]')?.focus({ preventScroll: true });
  }
  /** 이름표의 글 → 그 한 장. 찾지 못하면 까닭을 말하고 보던 데로 */
  private sought(text: string): void {
    const t = readTag(text);
    const got = t && t !== 'new' ? (this.furn.tagger()?.find(t) ?? null) : null;
    const lost = (why: Mixed): void => { this.leaveScan(); this.said = why; this.redraw(); };
    if (!t || t === 'new') return lost([t ? '이 앱의 새 판에서 뽑은 이름표입니다. 앱을 새로 고친 뒤 다시 읽으세요.' : '이 앱의 이름표가 아닌 QR입니다.']);
    const name = mix`이름표 ${F(noText(t.no))}번 ${fmtCount(t.nth)}/${fmtCount(t.count)}`;
    if (!got || 'why' in got) return lost(joinMixed([name, [(got as Lost | null)?.why === 'gone' ? '이 모형의 이름표인데 지금 목록에 없는 부품입니다. 3D에서 숨겼거나 목록에서 뺐는지 보세요.' : '이 모형에 없는 부품입니다. 고친 모형에서 없어졌거나 다른 현장의 이름표입니다.']]));
    this.openCard(got.row, got.nth, this.soughtText(got, noTextOf(this.list!.rows, got.row)));
  }
  /** 찾은 것에 덧붙일 말: 앞 판의 이름표와 달라진 부품 */
  private soughtText({ was, moved, guess }: Sought, now: string): Mixed {
    if (guess) return ['다른 파일에서 뽑은 이름표라 번호만 맞춰 찾았습니다. 크기를 견준 뒤 표시하세요.'];
    if (was !== undefined) return moved ? mix`이름표를 뽑은 뒤 달라진 부품입니다(이름표 ${F(noText(was))}번 → 지금 ${F(now)}번). 이미 자른 판이면 크기와 구멍을 견준 뒤 표시하세요.` : mix`두 기기의 부품 번호가 다릅니다(이름표 ${F(noText(was))}번 → 이 기기 ${F(now)}번). 같은 한 장입니다.`;
    // 637차: 번호가 같아도 그대로인지는 모른다. 이름표에는 크기가 없고, 번호를 이어받지 않은 다른 기기에서는 달라진 부품이 우연히 같은 번호일 수 있다
    return moved ? ['다른 판의 모형에서 뽑은 이름표를 번호가 같은 한 장으로 이었습니다. 다른 기기에서 뽑은 것이면 크기가 달라졌을 수 있으니, 이름표의 크기와 견준 뒤 표시하세요.'] : [];
  }
  /** 다음에 할 단계: 자르고, 엣지를 붙이고, 가공하고, 조립한 다음 나머지 */
  private nextStage(row: number, m: Mask): Stage | null {
    const edge = this.extra.filter((x) => x.edge).map((x) => x.id);
    const more = this.extra.filter((x) => !x.edge).map((x) => x.id);
    return ([1, ...edge, 2, 3, ...more] as Stage[]).find((s) => this.needs(row, s) && !did(m, s)) ?? null;
  }
  /** 한 장의 표시: 같은 부품이 여럿이어도 이것만 */
  private oneOf(row: number): HTMLElement[] {
    const { count } = this.list!.rows[row]!;
    const nth = this.one;
    if (nth < 0 && count === 1 && this.canRemake(row)) return [h('div', { class: 'shop-acts' }, this.remakeButton(row, 0))];
    if (nth < 0) return count > 1 ? [h('div', { class: 'shop-acts' }, this.button('shop-pick', '한 장씩 표시하기', () => { [this.one, this.told] = [0, []]; this.redraw(); this.box!.querySelector<HTMLElement>('.shop-one-go, .shop-one-stage')?.focus({ preventScroll: true }); }))] : [];
    const m = this.mask(row, nth);
    const next = this.nextStage(row, m);
    const u = this.furn.owner(row, nth);
    const kind: Kind = this.list!.rows[row]!.bar ? 'bar' : 'sheet';
    const seat = this.boards()[kind]?.sheets.find((s) => s.pieces.some((p) => p.row === row && p.nth === nth));
    const chips = count < 2 ? [] : [h('div', { class: 'shop-chips', role: 'group', 'aria-label': '몇째' }, ...this.every(row).map((k) => {
      const got = this.nextStage(row, this.mask(row, k)) === null ? '✓' : levelOf(this.mask(row, k)) ? '…' : '–';
      const b = this.button('shop-chip', '', () => { [this.one, this.told] = [k, []]; this.redraw(); }, k === nth, { 'data-shop': `one-${k}`, 'aria-label': mixText(joinMixed([[`${fmtCount(k + 1)}/${fmtCount(count)}`], this.markText(this.mask(row, k))])) });
      b.setAttribute('data-i18n-keep', 'aria-label');
      b.append(h('b', {}, fmtCount(k + 1)), h('small', { 'aria-hidden': 'true' }, got));
      return b;
    }))];
    return [
      h('div', { class: 'shop-one', role: 'group', 'aria-labelledby': 'shop-one-name' },
        h('h4', { id: 'shop-one-name', ...SKIP }, ...mixNodes(joinMixed([mix`이 한 장: ${F(noTextOf(this.list!.rows, row))}번 ${fmtCount(nth + 1)}/${fmtCount(count)}`, ...(u ? [[F(u.site ? unitText(u) : unitNo(u))]] : []), ...(seat ? [[seat.name]] : [])]))),
        ...(this.told.length ? [h('p', { class: 'shop-warn', role: 'note', ...SKIP }, ...mixNodes(this.told))] : []),
        ...chips,
        next === null ? h('p', { class: 'shop-note', role: 'status' }, '이 한 장은 할 것을 모두 했습니다.') : (() => { const b = this.button('shop-one-go', '', () => this.put([[row, nth]], true, next)); b.setAttribute('data-i18n-skip', ''); b.append(...mixNodes(mix`다음 할 일 표시: ${put(this.nameOf(next))}`)); return b; })(),
        h('div', { class: 'shop-acts', role: 'group', 'aria-label': '이 한 장의 단계' }, ...this.stages.filter((s) => this.needs(row, s)).map((s) => { const on = did(m, s); const b = this.button('shop-one-stage', '', () => this.put([[row, nth]], !on, s), on, { 'data-shop': `one-stage-${s}` }); b.append(h('span', s > 3 ? SKIP : {}, ...mixNodes(this.nameOf(s)))); return b; })),
        h('div', { class: 'shop-acts' }, this.button('shop-again', 'QR로 다음 부품 찾기', () => void this.openScan()), ...(this.canRemake(row) ? [this.remakeButton(row, nth)] : [])),
      ),
    ];
  }
  // ───────────────────────── 621차: 다시 만들기 ─────────────────────────

  private canRemake(row: number): boolean {
    return !!this.host.remake && (!this.list!.rows[row]!.bar || !!this.bars);
  }
  private remakeButton(row: number, nth: number): HTMLButtonElement {
    return this.button('shop-redo-go', '이 한 장 다시 만들기', () => void this.remake({ row, nth }));
  }
  private async remake(one: Again): Promise<void> {
    if (this.busy) return;
    const { list } = this;
    this.busy = true;
    const view = await this.host.remake!();
    this.busy = false;
    if (!view || !this.box || this.list !== list) return;
    if (this.card !== one.row || this.one !== one.nth) this.openCard(one.row, one.nth);
    this.stopScan();
    this.remaking = view;
    void view.start(one, { made: (x) => this.remade(x), back: () => this.leaveRemake() });
    this.redraw();
    this.box.querySelector('.shop-body')!.scrollTop = 0;
    view.el.querySelector<HTMLElement>('h3')?.focus({ preventScroll: true });
  }
  private leaveRemake(): void {
    this.remaking = null;
    this.redraw();
    this.box?.querySelector<HTMLElement>('.shop-redo-go')?.focus({ preventScroll: true });
  }
  /** 다시 만든다: 표시를 처음으로, 앞의 자리는 못 쓰게, 새 자리는 굳은 장으로 */
  private remade({ keys, laid, redo, said, bar }: Made): void {
    const seated = !!(bar ? this.bars! : this.nest).boardsOf();
    const { done, pieces } = this.load(true);
    const was = this.laid();
    const all = bar ? bothOf(this.nest.record(), laid, done.laid) : bothOf(laid, this.bars?.record() ?? null, done.laid);
    this.apply(said, (of) => { for (const { row, nth } of keys) of.delete(keyOf(row, nth)); }, { ...(all ? { laid: all } : {}), redo: [...(done.redo ?? []), ...redo] }, undefined, false, undefined, undefined, 1);
    if (was) this.steps.at(-1)!.plan = was;
    const now = this.load(true).done;
    this.furn.tick({ ...now, when: voided(now.when, keys.map(({ row, nth }) => pieces.id(row, nth)), redo[0]!.t) });
    this.state = null;
    // 앉힌 적이 없으면 적어 두기만 한다: 이 장만 보이면 나머지를 다 앉힌 것처럼 셈한다
    if (seated) this.follow(all);
    this.redraw();
  }
  /** 탭의 기록: 까닭마다의 수와 줄마다의 종이 */
  redoRows(): HTMLElement[] {
    const { done, pieces } = this.load();
    const l = done.redo ?? [];
    const three = h('button', { class: 'mini-btn shop-redo-3d', type: 'button' }, '3D에서 고른 부품 다시 만들기');
    three.addEventListener('click', () => void this.remakePicked());
    const acts = this.host.remake && this.host.picked ? [h('div', { class: 'file-acts' }, three)] : [];
    if (!l.length) return acts;
    const at = redoAt(l, pieces);
    // 두 기기의 배치를 합치면 장의 번호가 바뀔 수 있다: 그 부품을 마지막으로 다시 만든 것이면 지금 앉은 장의 번호다
    const last = new Map(l.flatMap((_, k) => { const p = at[k]; return p ? [[keyOf(p.row, p.nth), k] as const] : []; }));
    const seatOf = (k: number): number => { const p = at[k]; return (p && last.get(keyOf(p.row, p.nth)) === k && seatIn(done.laid, pieces.id(p.row, p.nth).at)?.sheet.no) || l[k]!.sheet; };
    const sums = reasonSums(l).flatMap((n, k): Mixed[] => (n ? [[`${uiText(REASONS[k]!)} ${fmtCount(n)}`]] : []));
    const ul = h('ul', { class: 'nest-lots shop-redo-list' }, ...l.map((x, k) => ({ x, k })).reverse().slice(0, LINES).map(({ x, k }) => {
      const now = at[k];
      const act = (label: string, id: string, run: () => void): HTMLButtonElement => { const b = h('button', { class: 'mini-btn', type: 'button', 'data-redo-row': `${id}-${k}` }, label); b.addEventListener('click', run); return b; };
      return h('li', {}, h('span', SKIP, ...mixNodes(joinMixed([[F(x.day)], now ? mix`${F(noTextOf(this.list!.rows, now.row))}번 ${fmtCount(now.nth + 1)}/${fmtCount(this.list!.rows[now.row]!.count)}` : mix`${F(noText(x.no))}번: 지금 목록에 없음`, [REASONS[x.why]!], [now && this.list!.rows[now.row]!.bar ? `${seatOf(k)}번 원재` : `${seatOf(k)}번 장`]]))), ' ', ...(now ? [act('작업 종이', 'paper', () => void this.host.remake!().then((v) => v?.print([x])))] : []), ' ', act('기록 빼기', 'drop', () => this.dropRedo(x)));
    }));
    return [h('details', { class: 'nest-turns shop-redos', open: true }, h('summary', SKIP, ...mixNodes(joinMixed([[`다시 만든 부품 ${fmtCount(l.length)}장`], ...sums]))), ul, hint('기록을 빼도 배치와 표시는 그대로입니다. 함께 되돌리려면 「되돌리기」를 누르세요.')), ...acts];
  }
  private dropRedo(x: Redo): void {
    const { done } = this.load(true);
    this.apply(['다시 만든 기록을 뺌'], () => {}, { redo: (done.redo ?? []).filter((y) => y !== x) });
    this.host.show();
    (this.body?.querySelector<HTMLElement>('.shop-redos summary') ?? this.body?.querySelector<HTMLElement>('.shop-go'))?.focus({ preventScroll: true });
  }
  private async remakePicked(): Promise<void> {
    const one = this.host.picked!();
    if (!one || !this.canRemake(one.row)) {
      this.note = ['3D에서 부품 하나를 먼저 고르세요.'];
      return this.host.show();
    }
    await this.open();
    if (this.box) await this.remake(one);
  }

  /** 한 것들의 이름 */
  private markText(m: Mask): Mixed {
    const l = this.stages.filter((s) => did(m, s));
    return l.length ? joinMixed(l.map((s) => this.nameOf(s)), ', ') : ['표시하지 않음'];
  }

  private openCard(row: number, one = -1, told: Mixed = []): void {
    this.stopScan();
    this.packing = this.putting = false;
    [this.one, this.told] = [one, told];
    if (this.card < 0) this.back = this.tab;
    this.card = row;
    this.redraw();
    const body = this.box!.querySelector<HTMLElement>('.shop-body')!;
    body.scrollTop = 0;
    (body.querySelector<HTMLElement>('.shop-one-go') ?? body.querySelector<HTMLElement>('.shop-list')!).focus({ preventScroll: true });
  }
  private leaveCard(): void {
    const { card } = this;
    [this.card, this.one, this.told, this.tab] = [-1, -1, [], this.back];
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
    const board = boards[r.bar ? 'bar' : 'sheet'];
    const inSheets = board ? tally(own.flatMap((k) => at?.get(keyOf(row, k)) ?? [])).sort((a, b) => a[0] - b[0]) : [];
    const lines = (name: string, l: Mixed[]): HTMLElement[] => (l.length ? [h('p', { class: 'shop-where' }, h('b', {}, name), ' ', h('span', SKIP, ...mixNodes(joinMixed(l.map((m) => [F(mixText(m))]), ', '))))] : []);
    const room = ((this.box?.querySelector('.shop-body')?.clientWidth || 640) - 48) / (96 / 25.4);
    const page = this.draws.screen(row, this.stage === 1, [Math.min(190, Math.max(80, room)), 260]);
    return [
      h('div', { class: 'shop-acts' }, this.button('shop-list', '목록으로', () => this.leaveCard()), ...(this.host.site ? [] : [this.button('shop-3d', '3D에서 보기', () => this.toStage(row))])),
      h('div', { class: 'shop-head' }, h('h3', SKIP, ...mixNodes(joinMixed([mix`${F(noTextOf(this.list!.rows, row))}번`, this.title(row)]))), h('p', SKIP, ...mixNodes(this.size(row)))),
      ...this.oneOf(row),
      ...(own.length > 1 ? [h('h4', { class: 'shop-each' }, '같은 부품 모두')] : []),
      h('ul', { class: 'shop-rows' }, ...this.stages.map((s) => {
        const none = !this.needs(row, s);
        return h('li', { class: 'shop-row' }, h('b', { class: 'shop-name', ...(s > 3 ? SKIP : {}) }, ...mixNodes(this.nameOf(s))), ...this.stepper(row, own.filter((k) => did(this.mask(row, k), s)).length, own.length, none, s));
      })),
      ...lines(this.host.site ? '현장' : '든 가구', inUnits.map(([u, n]) => [F(mixText(this.unitName(u))), ` × ${fmtCount(n)}`])),
      ...lines(r.bar ? '놓인 원재' : '놓인 원판', inSheets.map(([k, n]) => [F(mixText([board!.sheets[k]!.name])), ` × ${fmtCount(n)}`])),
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
    this.less = [];
    if (typeof got === 'string') this.note = [got === 'new' ? '이 앱의 새 판에서 저장한 파일입니다. 앱을 새로 고친 뒤 다시 여세요.' : got === 'none' ? '이 모형의 부품과 맞는 표시가 없습니다. 같은 설계의 파일에서 저장한 것인지 보세요.' : '작업장의 표시를 저장한 파일이 아닙니다.'];
    else {
      this.steps = [];
      this.less = got.less ?? [];
      // 602차: 옮겨 온 배치를 보인다. 이 기기의 부품과 맞지 않으면 굳은 것만 두고 다시 앉힌다
      const [{ laid }, now] = [this.load(true).done, this.list];
      for (const k of KINDS) if (laid && (k === 'sheet' ? laid.sheets.length : laid.bars?.length) && !this.source(k)?.follow(laid, false)) await this.source(k)?.begin();
      if (this.list !== now) return;
      this.state = null;
      // 621차: 문장마다 줄을 바꿔 잇는다(번역층이 줄마다 옮긴다). 빈칸으로 이으면 다른 언어 화면에 한국어로 남았다
      this.note = joinMixed([[`표시 ${fmtCount(got.read)}개를 읽었습니다.`], ...(got.whole ? [['부품 번호와 가구 번호도 그 기기의 것을 씁니다.']] : [[`이 기기에 새로 더해진 부품 ${fmtCount(got.more ?? 0)}개. 둘이 다르면 단계마다 늦게 누른 쪽입니다.`]]), ...(got.less?.length ? [[`한쪽에서 풀어 풀린 부품 ${fmtCount(got.less.length)}개는 아래에 있습니다.`]] : []), ...(got.full?.length ? [mix`단계를 더할 자리가 없어 옮기지 못한 단계: ${F(got.full.join(', '))}`] : []), ...(got.other ? [['두 기기의 부품 번호가 다릅니다. 이름표와 번호가 맞는지 확인하세요.']] : []), ...(got.apart ? [['두 기기에서 자르던 원판의 배치가 다릅니다. 부품이 겹치는 원판은 이 기기의 것을 씁니다.']] : []), ...(got.packed ? [['두 기기에서 싼 묶음이 다릅니다. 실은 묶음은 이 기기의 것을 씁니다.']] : [])], '\n');
    }
    if (this.only) this.host.refresh();
    this.host.show();
  }
  /** 620차: 모음끼리 합치며 한쪽에서 풀어 풀린 것들. at: 부품의 자리(PieceId.at) */
  released(l: readonly { at: string; mine: Mask; theirs: Mask; now: Mask }[]): void {
    if (!this.list) return;
    const { pieces } = this.load(true);
    const at = new Map(this.list.rows.flatMap((_, row) => this.every(row).map((nth) => [pieces.id(row, nth).at, { row, nth }] as const)));
    this.less = l.flatMap(({ at: own, ...x }) => { const p = at.get(own); return p ? [{ ...p, ...x }] : []; });
    this.host.show();
  }
  // ───────────────────────── 619차: 단계 더하기와 남은 것의 표 ─────────────────────────

  /** 단계들을 고친다. 없앤 단계의 표시는 지우고, 그것만 했던 부품은 잘랐음으로 남는다 */
  private setExtra(next: readonly ExtraStage[]): void {
    const { done, marks, pieces } = this.load(true);
    const gone = this.extra.filter((x) => !next.some((y) => y.id === x.id)).map((x) => x.id);
    const trim = (m: Mask): Mask => gone.reduce((v, s) => (did(v, s) ? cleared(v, s) || 1 : v), m);
    const of = new Map([...marks.of].map(([key, m]) => [key, trim(m)] as const));
    const { list: _, ...meta } = done;
    void _;
    this.steps = [];
    if (gone.includes(this.stage as never)) this.stage = 1;
    this.write({ ...meta, extra: next.length ? next : undefined } as Omit<KeptDone, 'list'>, { of, rest: marks.rest.map((x) => ({ ...x, mask: trim(x.mask) })) }, pieces);
    if (this.only) this.host.refresh();
    this.host.show();
  }
  private stageRows(): HTMLElement {
    const { extra } = this;
    const free = EXTRAS.find((id) => !extra.some((x) => x.id === id));
    const name = h('input', { type: 'text', class: 'nest-input', 'data-stage': 'name', maxlength: STAGE_NAME, autocomplete: 'off', placeholder: uiText('엣지, 포장'), 'data-i18n-skip': '' });
    const edge = h('input', { type: 'checkbox', 'data-stage': 'edge' });
    const why = h('p', { class: 'nest-error', role: 'alert', hidden: true, id: 'shop-stage-error' });
    const form = h('form', { class: 'nest-form', novalidate: true }, h('div', { class: 'nest-fields' }, h('label', { class: 'nest-field' }, h('span', {}, '단계의 이름'), name)), h('label', { class: 'prow opt' }, edge, h('span', { class: 'name' }, '엣지를 고른 부품만')), why, h('div', { class: 'file-acts' }, h('button', { class: 'mini-btn', type: 'submit', 'data-stage': 'add' }, '단계 더하기')));
    form.addEventListener('submit', (e) => {
      e.preventDefault();
      const s = name.value.trim();
      const same = [...extra.map((x) => x.name), ...Object.values(NAMES), ...Object.values(NAMES).map(uiText)].some((x) => x.trim().toLowerCase() === s.toLowerCase());
      const bad = !s ? '단계의 이름을 넣으세요.' : same ? '같은 이름의 단계가 있습니다.' : '';
      if (bad) { why.replaceChildren(bad); why.hidden = false; name.setAttribute('aria-invalid', 'true'); name.setAttribute('aria-describedby', why.id); return name.focus({ preventScroll: true }); }
      this.setExtra([...extra, { id: free!, name: s, ...(edge.checked ? { edge: true as const } : {}) }]);
      this.body?.querySelector<HTMLElement>('[data-stage="name"], [data-stage="cut"]')?.focus({ preventScroll: true });
    });
    const el = h('details', { class: 'nest-turns shop-more-stages', open: this.staged }, h('summary', {}, extra.length ? `더한 단계 ${fmtCount(extra.length)}개` : '단계 더하기: 엣지, 포장 등'),
      hint('자르고 가공하고 조립하는 것 말고 표시할 일을 더합니다. 앞뒤가 없어 저마다 따로 표시하고, 하나라도 했으면 이미 자른 부품으로 봅니다. 다른 기기로 옮길 때도 이름이 같으면 같은 단계입니다.'),
      ...(extra.length ? [h('ul', { class: 'nest-lots' }, ...extra.map((x) => {
        const n = [...this.load().marks.of.values()].filter((m) => did(m, x.id)).length;
        const sure = (b: HTMLButtonElement): void => { if (!n || b.dataset.sure) return this.setExtra(extra.filter((y) => y !== x)); b.dataset.sure = '1'; b.replaceChildren(`표시 ${fmtCount(n)}개까지 지우기`); };
        const cut = h('button', { class: 'mini-btn', type: 'button', 'data-stage': 'cut' }, '빼기');
        cut.addEventListener('click', () => sure(cut));
        return h('li', {}, h('span', SKIP, ...mixNodes(joinMixed([[F(x.name)], ...(x.edge ? [['엣지를 고른 부품만'] as Mixed] : [])]))), ' ', cut);
      }))] : []),
      ...(free ? [form] : [hint('단계는 다섯까지 더할 수 있습니다.')]));
    el.addEventListener('toggle', () => { this.staged = el.open; });
    return el;
  }
  private staged = false;
  /** 남은 것의 표: 단계마다 할 것이 남은 부품 번호와 그 몇째 */
  private listNow(): ShopList {
    const { rows } = this.list!;
    const { per, name: unit } = plainUnit(this.d.units);
    const groups = this.furn.units;
    const all = rows.map((_, row) => this.every(row));
    const { stages } = this;
    const lines = rows.flatMap((r, row): ListRow[] => {
      const left = stages.map((s) => (this.needs(row, s) ? all[row]!.filter((k) => !did(this.mask(row, k), s)).map((k) => k + 1) : null));
      if (!left.some((l) => l?.length)) return [];
      const own = [...new Set(all[row]!.map((k) => this.furn.owner(row, k)))].filter((u) => !!u).sort((a, b) => a.no - b.no);
      return [{ no: noTextOf(rows, row), name: mixText(this.title(row)), size: r.size, mats: r.mats.map((m) => mixText([nameText(m)])).join(' / '), where: own.map((u) => mixText(this.unitName(u))).join(', '), count: r.count, left }];
    });
    const of = (s: Stage): ListStage => {
      const at = (l: Iterable<readonly [number, number]>): readonly [number, number] => this.leftAt(l, s);
      const every = all.flatMap((l, row) => l.map((k) => [row, k] as const));
      return { name: mixText(this.nameOf(s)), all: at(every), by: groups.map((u) => at(every.filter(([row, k]) => this.furn.owner(row, k)?.no === u.no))) };
    };
    return { title: mixText([F(this.d.name)]), stages: stages.map(of), groups: groups.map((u) => mixText(this.unitName(u))), rows: lines, unit, per };
  }
  private async saveList(how: 'csv' | 'xlsx' | 'print'): Promise<void> {
    if (!(await this.furn.ready()) || !this.list) return;
    const x = this.listNow();
    if (how === 'print') return printList(x, loadPaper(this.d.units));
    const name = nameOf(this.d.name, how === 'csv' ? '-shop.csv' : '-shop.xlsx');
    try {
      if (how === 'csv') save(listCsv(x, usesDecimalComma(document.documentElement.lang)), name);
      else downloadBlob(await listXlsx(x), name);
      this.note = [F(name)];
    } catch (e) {
      console.error(e);
      this.note = ['엑셀 파일을 만들지 못했습니다.'];
    }
    this.host.show();
  }
  /** 합칠 때 한쪽에서 풀어 풀린 것들 */
  lessRows(): HTMLElement[] {
    if (!this.less.length) return [];
    return [h('details', { class: 'nest-turns shop-less-list', open: true }, h('summary', {}, `한쪽에서 풀어 풀린 부품 ${fmtCount(this.less.length)}개`), h('ul', { class: 'nest-left', ...SKIP }, ...this.less.map(({ row, nth, mine, theirs, now }) => h('li', {}, ...mixNodes(joinMixed([mix`${F(noTextOf(this.list!.rows, row))}번 ${fmtCount(nth + 1)}/${fmtCount(this.list!.rows[row]!.count)}`, mix`이 기기 ${put(this.markText(mine))}`, mix`그 기기 ${put(this.markText(theirs))}`, mix`합친 뒤 ${put(this.markText(now))}`]))))))];
  }
  /** 「판 부품」 탭의 구역 */
  render(host: HTMLElement): void {
    if (!this.list) return;
    this.fresh();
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
    const pick = h('select', { class: 'nest-input shop-by' }, ...this.stages.map((s) => h('option', { value: s, ...(s > 3 ? SKIP : {}) }, mixText(this.nameOf(s)))));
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
      h('ul', { class: 'nest-lots', ...SKIP }, ...STAGES.map((s) => h('li', {}, ...mixNodes(this.leftText(n[s - 1]!, s)))), ...this.extra.map((x) => h('li', {}, ...mixNodes(this.leftText(this.leftAt(this.list!.rows.flatMap((_, row) => this.every(row).map((k) => [row, k] as const)), x.id), x.id)))), ...(done.load ? [h('li', {}, ...mixNodes(this.loadText(done.load.loads.filter((x) => !x.on).length, done.load.loads.length)))] : []), ...(done.put ? [h('li', {}, ...mixNodes([`설치함 ${fmtCount(done.put.loads.length)}개`]))] : [])),
      ...(marks.rest.length ? [hint(`지금 목록에 없는 부품의 표시 ${fmtCount(marks.rest.length)}개는 그대로 두고 세지 않았습니다.`)] : []),
      h('div', { class: 'file-acts' }, btn('shop-go', '작업장 화면 열기', () => void this.open()), btn('shop-undo-tab', '되돌리기', keep('shop-undo-tab', () => this.undo()), !this.steps.length)),
      h('div', { class: 'shop-3d-line' }, h('label', { class: 'prow opt' }, only, h('span', { class: 'name' }, '3D에는 남은 것만 보이기')), h('label', { class: 'nest-field' }, h('span', {}, '3D에서 숨길 단계'), pick)),
      this.stageRows(),
      ...this.lessRows(),
      ...this.redoRows(),
      h('div', { class: 'file-acts' }, btn('shop-print', '남은 것 인쇄', () => void this.saveList('print')), btn('shop-csv', '남은 것 CSV 받기', () => void this.saveList('csv')), btn('shop-xlsx', '남은 것 엑셀 파일(XLSX) 받기', () => void this.saveList('xlsx'))),
      ...(done.lost?.length ? [h('details', { class: 'nest-turns shop-gone', open: !done.seen }, h('summary', {}, `파일이 달라져 표시를 푼 부품 ${fmtCount(done.lost.length)}종`), ...this.lostList(), ...(done.seen ? [] : [h('div', { class: 'file-acts' }, btn('shop-seen', '확인했습니다', keep('shop-seen', () => this.sawLost())))]))] : []),
      h('div', { class: 'file-acts' }, btn('shop-save', '표시를 파일로 저장', () => this.save(), !any && !done.laid && !done.load && !done.put && !done.redo), load, btn('shop-clear', '표시 모두 지우기', keep('shop-undo-tab', () => { this.apply(['표시를 모두 지움'], (of) => of.clear(), { lost: undefined, seen: undefined, plan: undefined, laid: undefined, load: undefined, put: undefined, redo: undefined }, [], false, undefined, undefined, 1); this.follow(undefined); this.loads?.marked(); this.installs?.marked(); }), !any && !done.lost?.length && !done.laid && !done.load && !done.put)),
      h('div', { class: 'shop-told', role: 'status', ...SKIP }, ...(this.note.length ? [h('p', { class: 'hint' }, ...mixNodes(this.note))] : [])),
      hint(this.furn.lost ? '이 브라우저에 기억하지 못했습니다. 이 파일을 열어 둔 동안만 남으니 「표시를 파일로 저장」으로 남기세요.' : '표시는 이 기기의 이 브라우저에 파일마다 기억합니다. 다른 기기에서 이어 하려면 파일로 저장해 옮기고, 그 기기에서 같은 모형을 연 뒤 읽으세요.'),
      hint('뒤의 단계를 표시한 부품은 앞의 단계도 한 것으로 봅니다. 구멍도 홈도 엣지도 없는 부품은 가공할 것에 세지 않습니다. 고친 파일을 열면 크기와 구멍이 그대로인 부품의 표시만 이어집니다.'),
    );
    host.append(groupSection('작업장', this.body));
  }
}
