/**
 * 616차: 「판 부품」 탭의 「현장 벽에 맞추기」(누를 때 받는 조각) — 현장에서 잰 벽을 넣으면 들어가는지, 어디에서 몇 mm 모자라는지 말하고, 기운 필러의 네 변과 걸레받이, 다리, 상판의 깎을 선, 콘센트와 배관의 구멍을 낸다. 셈은 fitjob.ts, 그림은 fitlay.ts, 기억은 fitstore.ts, 판을 더하고 뚫는 것은 워커의 convert/fit.ts다.
 * 전에는 도면의 곧은 벽과 현장의 기운 벽을 사람이 견줘 필러와 걸레받이, 상판을 손으로 다시 셈했다.
 *
 * - 가구의 자리는 설치도(installview.ts)가 찾은 벽마다의 것이다. 벽이 여럿이면 하나씩 맞춘다
 * - 비운 칸은 곧은 것이 아니라 재지 않은 것이다. 그래서 알 수 없는 답은 적지 않고 무엇을 재지 않았는지 말한다
 * - 필러의 가장 좁고 넓은 폭, 놓는 자리, 재질은 사람이 정한다. 장의 폭을 바꾸는 길(「크기를 바꾼 가구」)은 얼마를 바꾸면 되는지만 말한다
 * - 구멍을 낼 판과 걸리는 것(선반 · 레일 · 다른 구멍)은 부품의 상자로 찾고, 뚫을 수 없는 것은 워커가 까닭을 준다
 * - 문과 서랍은 만들기 전 점검과 같은 셈으로 옆벽과 필러에만 열어 본다
 * - 「이 벽에 맞춘 가구로 보기」를 누르면 필러와 걸레받이가 든 부품표 · 가공 도면 · 재단 · 견적이 이 탭에 나온다. 모형 파일은 고치지 않는다
 * - 일의 양: 칸을 고칠 때마다 fitjob의 셈 한 번과, 문과 서랍마다 옆벽과 필러까지의 셈
 */
import { dxfSteps } from '../convert/dxf';
import { motionOf, pullOf, Sight, type Solid, swingOf } from '../convert/clash';
import { MESH_MIME, type MeshFile } from '../convert/rules';
import type { V3 } from '../convert/remesh';
import { actsOf } from '../convert/slides';
import { boxOf, pace } from './apartmesh';
import { safeStorage } from './backdrop';
import { LastRun, type Model, modelFor, partsName, settled } from './checkjob';
import type { SkpDoc } from './doc';
import { h } from './dom';
import { downloadBlob, printPages } from './exporter';
import { fileText as F, joinMixed, mix, type Mixed, nameText } from './filetext';
import { added, type Corner, type FitReport, type FitRules, fitOf, freshSite, type HoleAsk, holeIn, type Lack, type Lines, type N, type P2, type Posed, type PostCut, postsIn, REACH, type Short, type Side, type Site, type Strip, type StripKind, type ThingKind, THINGS, Walls } from './fitjob';
import { type CornerUnit, gatherWalls, rimOf, type WallUnits } from './fitgather';
import { frontLay, planLay } from './fitlay';
import { apartTops, type InnerTop, type TopWhy } from './fittops';
import { AGREE, type Room as Together, roomsOf } from './fitwalls';
import { FIRST_RULES, joinSites, type KeptFit, loadSites, measured, NAME, type NamedSite, readSites, saveSites, sitesFile } from './fitstore';
import { type CornerNeed, cornerNeed } from './fitcorner';
import { baseName, fmtCount, fmtNum } from './format';
import type { FurnView, Unit } from './furnview';
import type { GoodsView } from './goodsview';
import { mixNodes, mixText, uiText } from './i18n';
import { pickSkp } from './infotab';
import { boxIn, type Layout, layOf } from './install';
import { type Lay, laySvg, puttingDxf } from './installlay';
import type { InstallView } from './installview';
import { lotMark, nestLength } from './neststore';
import { folder } from './packlay';
import { groupSection, hint } from './panel';
import { loadPaper } from './paperstore';
import { nameOf, num, save, table, text } from './partscsv';
import { put } from './platetext';
import { MARGIN, PAPERS } from './printscale';
import type { FitAsk, FitStop, PlateList, TrimSide } from './protocol';
import type { Goto, Item, Told } from './surveyjob';
import { type Paper, PAPER_NAMES, SHEET_CSS, sheetPage, slotsOf, type Title } from './sheetlay';
import { mmPerSceneUnit, plainUnit, usesDecimalComma } from './units';

export interface FitHost {
  show(): void;
  installs(): Promise<InstallView | null>;
  goods(): Promise<GoodsView | null>;
  make(ask: FitAsk, step: (f: number) => void): Promise<MeshFile | { why: Mixed }>;
  open(file: MeshFile, name: string, key: string, ask: FitAsk): void;
  light(own: readonly number[]): void;
  track(format: 'dxf' | 'csv'): void;
  /** 617차: 「여러 현장 함께 재단」에 더한다. 못 더했으면 까닭 */
  gather(file: MeshFile, name: string, key: string, ask: FitAsk): Promise<Mixed | null>;
  /** 628차: 함께 고칠 것이 더 있으면 그것까지 차례로 짓는 일을 맡고 true */
  chain?(gather: boolean): boolean;
  /** 630차: 이 앞에 해야 하는데 아직 하지 않은 고침이 있으면 그 말 */
  note?(): Mixed;
  /** 부품 번호를 적은 종이를 인쇄했거나 파일을 저장했다 */
  out(): void;
  /** 626차: 잰 값을 고쳤다 */
  fresh?(): void;
}
/** 재어 넣은 벽들(630차)과, 뒤벽에 난 콘센트 · 배관 · 환풍구의 네 귀(631차) */
export interface Rounded { solids: Solid[]; names: Mixed[]; outlets: V3[]; things: { kind: Exclude<ThingKind, 'post'>; wall: string; ring: V3[] }[] }
const SKIP = { 'data-i18n-skip': '' };
/** 두 벽에 적은 한 콘센트로 볼 거리(mm) */
const SAME = 10;
/** 칸의 열쇠(data-fit) */
const dash = (...l: readonly (string | number)[]): string => l.join('-');
/** 630차: 가구에 든 누운 판을 상판으로 보지 않았거나 넓히지 못하는 까닭 */
const TOPS: Readonly<Record<TopWhy, string>> = {
  flush: '몸통보다 밖으로 나오지 않아 몸통의 위판일 수 있음',
  high: '키 큰 장의 위에 있어 머리판일 수 있음',
  load: '위에 판이 서 있어 벽까지 넓히지 않음',
  behind: '벽 쪽에 다른 판이 있어 벽까지 넓히지 않음',
};
const SCREEN = [130, 90] as const;
const DXF_ROOM = [390, 270] as const;
const letterOf = (k: number): string => String.fromCharCode(65 + (k % 26)) + (k >= 26 ? String(Math.floor(k / 26) + 1) : '');
const STRIPS: Readonly<Record<StripKind, string>> = { left: '왼쪽 필러', right: '오른쪽 필러', between: '장 사이 필러', inleft: '왼쪽 귀 필러', inright: '오른쪽 귀 필러', top: '천장 필러', kick: '걸레받이' };
const SIDES: Readonly<Record<Side, string>> = { back: '뒤벽', left: '왼쪽 벽', right: '오른쪽 벽' };
const LACKS: Readonly<Record<Lack, string>> = {
  width: '벽과 벽 사이의 폭을 재지 않아 들어가는지 알 수 없습니다.',
  plumb: '수직 줄에서 왼쪽 벽까지를 두 높이 넘게 재지 않아 벽이 얼마나 기울었는지 모릅니다. 필러의 모양과 구멍의 자리를 정할 수 없습니다.',
  reach: '가구의 위나 아래가 잰 높이에서 너무 멀어 그 자리의 폭을 모릅니다. 바닥 가까이와 천장 가까이에서도 재세요.',
  left: '왼쪽 귀가 직각인지 재지 않아 가구의 앞줄에서 왼쪽 벽까지를 모릅니다.',
  right: '오른쪽 귀가 직각인지 재지 않아 가구의 앞줄에서 오른쪽 벽까지를 모릅니다.',
  floor: '바닥의 높이 차를 재지 않아 다리와 걸레받이의 높이, 필러의 아래 끝을 모릅니다.',
  front: '바닥의 앞줄을 재지 않아 걸레받이의 높이와 필러의 아래 끝을 모릅니다.',
  ceiling: '천장의 높이나 그 아래 바닥을 재지 않아 천장에 걸리는지 모릅니다.',
  bow: '뒤벽의 배부름을 재지 않아 상판의 깎을 선을 모르고, 가구를 벽에 딱 붙인 것으로 보았습니다.',
  along: '뒤벽의 배부름을 잰 데가 상판의 끝까지 닿지 않아 상판을 깎지 않습니다. 더 재세요.',
};
/** 629차: 재지 않아 함께 맞추지 못하는 까닭(없는 것은 LACKS의 것) */
const APART: Readonly<Partial<Record<Lack, string>>> = {
  bow: '뒤벽의 배부름을 재지 않아 함께 맞출 수 없습니다.',
  width: '벽과 벽 사이의 폭을 재지 않아 귀의 자리를 모릅니다.',
  right: '오른쪽 귀가 직각인지 어느 벽에도 재지 않아 함께 맞출 수 없습니다.',
};
const STOPS: Readonly<Record<FitStop['why'], string>> = { miss: '그 자리에 판이 없음', edge: '판의 끝에 걸침', hit: '다른 구멍이나 홈에 걸침' };
type Table = 'widths' | 'floor' | 'ceiling' | 'bow' | 'bowl' | 'bowr';
/** 화면과 종이에 놓는 차례 */
const TABLES: readonly Table[] = ['widths', 'floor', 'ceiling', 'bow', 'bowl', 'bowr'];
/** 표마다의 칸: 열쇠와 이름 */
const COLS: Readonly<Record<Table, readonly (readonly [string, string])[]>> = {
  widths: [['z', '바닥에서의 높이'], ['w', '벽과 벽 사이'], ['l', '수직 줄에서 왼쪽 벽까지']],
  floor: [['x', '왼쪽 벽에서'], ['back', '수평 줄에서 바닥까지(벽 쪽)'], ['front', '수평 줄에서 바닥까지(가구의 앞줄)']],
  ceiling: [['x', '왼쪽 벽에서'], ['h', '바닥에서 천장까지']],
  bow: [['x', '왼쪽 벽에서'], ['out', '방 쪽으로 나온 거리']],
  bowl: [['x', '뒤 귀에서'], ['out', '방 쪽으로 나온 거리']],
  bowr: [['x', '뒤 귀에서'], ['out', '방 쪽으로 나온 거리']],
};
const TITLES: Readonly<Record<Table, string>> = { widths: '벽과 벽 사이의 폭', floor: '바닥의 높이 차', ceiling: '천장의 높이', bow: '뒤벽의 배부름', bowl: '왼쪽 벽의 배부름', bowr: '오른쪽 벽의 배부름' };
const SIDEBOW = '뒤 귀에서 옆벽의 앞 끝까지 줄을 치고, 줄에서 벽이 나온 만큼을 적습니다. 들어갔으면 앞에 −를 붙입니다. 그쪽 귀의 직각도 재야 씁니다.';
const HOW: Readonly<Record<Table, string>> = {
  widths: '왼쪽 벽 앞에 수직 줄(레이저나 추)을 세우고, 바닥 가까이와 가운데, 천장 가까이에서 잽니다. 높이는 바닥의 가장 높은 데에서입니다. 뒤벽에 붙여 잽니다.',
  floor: '벽을 가로질러 수평 줄을 띄우고, 줄에서 바닥까지를 벽 쪽과 가구의 앞줄에서 잽니다. 큰 값이 낮은 바닥입니다.',
  ceiling: '벽 쪽에서 바닥부터 천장까지를 여러 자리에서 잽니다.',
  bow: '왼쪽 귀에서 오른쪽 귀까지 줄을 치고, 줄에서 벽이 나온 만큼을 적습니다. 들어갔으면 앞에 −를 붙입니다.',
  bowl: SIDEBOW,
  bowr: SIDEBOW,
};
/** 표 하나의 줄들. 옆벽의 배부름은 비었으면 없다: 줄을 더할 때 둔다 */
const rowsOf = (site: Site, t: Table, make = false): Record<string, N>[] => { if (t !== 'bowl' && t !== 'bowr') return site[t] as unknown as Record<string, N>[]; const k = t === 'bowl' ? 0 : 1; if (make) site.beside ??= [[], []]; return (site.beside?.[k] ?? []) as unknown as Record<string, N>[]; };
const CORNER: readonly (readonly [keyof Corner, string])[] = [['a', '뒤벽을 따라'], ['b', '옆벽을 따라'], ['c', '두 점 사이의 대각선'], ['deep', '벽에서 앞으로'], ['by', '그 자리에서 벌어진 거리'], ['long', '옆벽의 길이']];
const THING: readonly (readonly ['x' | 'z' | 'w' | 'h' | 'd', string])[] = [['x', '벽의 왼쪽 끝이나 뒤 귀에서'], ['z', '바닥에서 밑면까지'], ['w', '폭이나 지름'], ['h', '높이'], ['d', '나온 깊이']];
const RULES: readonly (readonly ['least' | 'most' | 'room' | 'inset', string])[] = [['least', '필러의 가장 좁은 폭'], ['most', '필러의 가장 넓은 폭'], ['room', '구멍의 여유'], ['inset', '걸레받이가 들어간 깊이']];
const TAKES: readonly (readonly ['sides' | 'between' | 'top' | 'kick' | 'trim' | 'notch', string])[] = [['sides', '양 끝의 필러'], ['between', '장 사이의 필러'], ['top', '천장 필러'], ['kick', '걸레받이'], ['trim', '상판을 벽까지 넓히고 깎기'], ['notch', '기둥에서 상판과 선반을 따내기']];

/** 벽마다의 가구들(fitgather.ts)과 귀의 장 */
type Placed = NonNullable<InstallView['placed']>;
interface World {
  /** 630차: 설치도의 것. lay는 가구에 든 상판을 떼어 다시 놓아 본 것일 수 있다 */
  from: Placed;
  tops: InnerTop[];
  lay: Layout;
  own: ReadonlyMap<string, readonly number[]>;
  walls: WallUnits[];
  corners: CornerUnit[];
}
interface HoleSaid {
  ask: HoleAsk;
  cut: number | null;
  off: boolean;
  hits: number[];
}
interface Touch {
  name: Mixed;
  unit: number;
  text: Mixed;
}

/** 617차: 귀마다 두 가구의 사이와, 문과 서랍이 열리는 데 드는 폭 */
interface Room {
  kind: 'inleft' | 'inright';
  unit: number;
  gap: number;
  need: number;
  text: Mixed;
}

export class FitView {
  private list: PlateList | null = null;
  private body: HTMLElement | null = null;
  private turn = 0;
  private opened = false;
  private world: World | null = null;
  private failed: Mixed = [];
  private said: Mixed = [];
  private busy = false;
  private at = 0;
  private kept_: KeptFit | null = null;
  private readonly bad = new Map<string, string>();
  private readonly folds: Record<string, boolean> = {};
  private model: Model | null = null;
  /** 벽마다(world.walls의 몇째) 닿는 문과 서랍, 귀에서 드는 폭 */
  private readonly seen = new Map<number, { touches: Touch[]; rooms: Room[] }>();
  private get touches(): Touch[] | null { return this.seen.get(this.at)?.touches ?? null; }
  private get rooms(): Room[] { return this.seen.get(this.at)?.rooms ?? []; }
  /** 629차: 함께 맞춘 벽들의 자리. sign: 무엇으로 셈한 것인가 */
  private placed: { sign: string; rooms: { room: Together; walls: number[] }[] } | null = null;
  private stops: { say: Mixed; why: FitStop['why'] }[] = [];
  /** 617차: 모양이 복잡해 깎을 선을 넣지 못한 상판의 수 */
  private uncut = 0;
  /** 618차: 기둥만큼 따내지 못한 판 */
  private whole: { say: Mixed; why: FitStop['why'] }[] = [];
  /** 값을 치면 다시 그리는 데. 칸과 단추는 그대로 둔다 */
  private live: { walls: { k: number; state: HTMLElement; take: HTMLButtonElement }[]; together: HTMLElement | null; answer: HTMLElement; touch: HTMLElement; pics: HTMLElement; error: HTMLElement; said: HTMLElement; needs: HTMLButtonElement[]; forget: HTMLButtonElement; heads: Map<string, HTMLElement> } | null = null;

  constructor(
    private readonly host: FitHost,
    private readonly d: SkpDoc,
    private readonly furn: FurnView,
    /** 630차: 잰 값을 기억하는 곳. 크기를 바꾼 가구를 맞출 때도 처음 모형의 기억 하나를 쓴다 */
    private readonly keep: FurnView = furn,
    /** 630차: 가구가 여럿인 모형에서 크기를 바꾼 하나면 처음의 그 번호. 벽을 그 가구의 것으로 적는다: 처음 모형의 다른 벽에 잰 값을 쓰지 않는다 */
    private readonly only: number | null = null,
  ) {}

  set(list: PlateList | null): void {
    this.list = list;
    this.clear();
    if (this.opened && list) void this.run();
  }
  private clear(): void {
    this.turn++;
    [this.world, this.failed, this.said, this.busy, this.model, this.stops, this.kept_, this.placed] = [null, [], [], false, null, [], null, null];
    this.seen.clear();
    this.bad.clear();
  }
  /** 가구를 나눈 것이나 앞, 벽으로 볼 것이 달라졌다 */
  regroup(): void {
    this.clear();
    if (this.opened && this.list) void this.run();
  }
  /** 설치도에서 무엇을 벽으로 볼지 고쳐 다시 쟀다 */
  sync(lay: Layout | null): void {
    if (lay && this.world && this.world.from.lay !== lay) this.regroup();
  }
  open(): void {
    this.opened = true;
    this.again();
    if (!this.world) void this.run();
  }
  /** 630차: 크기를 바꾼 가구에서 고친 잰 값을 처음 모형의 화면에서도 쓴다: 기억을 다시 읽는다 */
  private again(): void {
    if (this.keep.kept?.fit && this.kept_) [this.kept_, this.placed] = [null, null];
    this.seen.clear();
  }
  close(): void {
    this.opened = false;
    this.turn++;
    this.busy = false;
  }

  // ───────────────────────── 가구와 벽 ─────────────────────────

  private readonly last = new LastRun();
  private run(): Promise<void> {
    return this.last.begin(this.look());
  }
  private async look(): Promise<void> {
    const turn = ++this.turn;
    const alive = (): boolean => turn === this.turn;
    this.draw();
    try {
      const installs = await this.host.installs();
      if (!alive()) return;
      const ok = await installs?.ready();
      if (!alive()) return;
      const placed = ok ? installs!.placed : null;
      if (!placed) { this.failed = ['가구가 놓인 자리를 재지 못했습니다.']; return this.draw(); }
      this.world = (await pace(this.gather(placed), alive)) ?? null;
      if (!alive()) return;
      this.draw();
      if (this.wanted !== null) { this.goTo(this.wanted); this.wanted = null; }
      await this.doors();
    } catch (e) {
      console.error(e);
      if (!alive()) return;
      this.failed = ['가구가 놓인 자리를 재지 못했습니다.'];
      this.draw();
    }
  }
  private *gather(from: Placed): Generator<void, World> {
    // 630차: 가구의 묶음에 든 상판은 떼어 따로 놓은 상판처럼 본다. 넓히지 않을 것이면 가구의 것으로 둔다
    const got = this.kept.rules.trim ? yield* apartTops(from.things, from.own, from.lay.floor.z, (i) => this.furn.markOf(i), new Map(this.kept.tops)) : { things: from.things, own: from.own, tops: [] };
    const { own, tops } = got;
    const lay = got.things === from.things ? from.lay : yield* layOf(got.things, from.as);
    const { walls, corners } = yield* gatherWalls(lay, own, this.kept.corners);
    const first = 'u1';
    if (this.only !== null) for (const w of walls) if (w.key === first) w.key = `u${this.only}`;
    return { from, tops, lay, own, walls, corners };
  }
  private get here(): World['walls'][number] | null {
    return this.world?.walls[this.at] ?? this.world?.walls[0] ?? null;
  }

  // ───────────────────────── 기억 ─────────────────────────

  private get kept(): KeptFit {
    if (!this.kept_) {
      const had = this.keep.kept?.fit;
      const first = this.list?.rows.find((r) => !r.bar);
      const inch = this.inch;
      this.kept_ = had ? structuredClone(had) : { walls: [], rules: inch ? { ...FIRST_RULES, least: 12.7, most: 101.6, room: 3.175, inset: 50.8 } : { ...FIRST_RULES }, mat: first?.mats[0] ? lotMark(first.mats[0]) : '', thick: 0 };
    }
    return this.kept_;
  }
  private get site(): Site {
    const { here, kept } = this;
    const had = kept.walls.find((x) => x.key === here?.key);
    if (had) return had.site;
    // 처음에는 흔히 재는 세 높이와 세 자리를 적어 둔 빈 표다
    const s = freshSite();
    const { lay } = this.world!;
    const top = (lay.ceiling ?? lay.floor.z + 2400) - lay.floor.z;
    const wide = here!.units.reduce((m, x) => Math.max(m, x.box.u1), -Infinity) - here!.units.reduce((m, x) => Math.min(m, x.box.u0), Infinity);
    const round = (v: number): number => (this.inch ? 25.4 * Math.round(v / 25.4) : 10 * Math.round(v / 10));
    s.widths = [100, top / 2, top - 100].map((z) => ({ z: round(z), w: null, l: null }));
    s.floor = [0, wide / 2, wide].map((x) => ({ x: round(x), back: null, front: null }));
    s.ceiling = [0, wide / 2, wide].map((x) => ({ x: round(x), h: null }));
    s.bow = [0, wide / 2, wide].map((x) => ({ x: round(x), out: null }));
    const deep = here!.units.reduce((m, x) => Math.max(m, x.box.v1), 0);
    s.beside = [0, 1].map(() => [0, deep / 2, deep].map((x) => ({ x: round(x), out: null }))) as NonNullable<Site['beside']>;
    kept.walls.push({ key: here!.key, name: '', site: s });
    return s;
  }
  /** 고친 다음: 기억하고 다시 셈한다. 칸이 늘거나 줄면 모두 다시 그리고 그 칸(at)으로 */
  private edit(at: string, said: Mixed = []): void {
    this.remind(said);
    this.draw();
    this.land(at);
    void this.doors();
  }
  /** 길이나 이름을 친 다음: 답만 다시 그린다. 칸까지 다시 그리면 다음 칸으로 옮기던 초점과 누르던 단추, 그사이 친 글을 잃는다 */
  private typed(): void {
    this.remind([]);
    this.refresh();
    void this.doors();
  }
  private remind(said: Mixed): void {
    [this.said, this.stops, this.uncut, this.whole] = [said, [], 0, []];
    this.seen.clear();
    const { kept } = this;
    void this.keep.remember(() => ({ fit: { ...kept, walls: kept.walls.filter((x) => measured(x.site) || x.name) } })).then(() => this.host.fresh?.());
  }

  // ───────────────────────── 626차: 가구마다 확인 ─────────────────────────

  /**
   * 잰 벽마다 그 벽에 놓인 가구의 답을 가구마다의 말로. 화면에 그리지 않는 것(「가구마다 확인」이 따로 만든 것)에서만 부른다: 벽을 차례로 옮겨 가며 본다.
   * 하나도 재지 않았으면 가구의 자리를 셈하지 않고 재지 않았다고만 말한다. 재지 않은 값이 있으면 그 답은 모른다. 멈췄으면 null
   */
  async tell(alive: () => boolean): Promise<Told[] | null> {
    const { list, d, furn } = this;
    this.clear();
    if (!list) return null;
    const all: readonly (Unit | null)[] = furn.units.length ? furn.units : [null];
    const go = (key = ''): Goto => ({ view: 'fit', key });
    const plain = (text: Mixed, key = '', names: readonly Mixed[] = []): Item => ({ names, text, go: go(key) });
    if (!this.keep.kept?.fit?.walls.some((x) => measured(x.site))) return [{ unit: undefined, kind: 'wall', blinds: [plain(['벽을 재지 않음: 벽에 붙이는 가구면 「현장 벽에 맞추기」에 잰 값을 넣으세요'])] }];
    const installs = await this.host.installs();
    if (!alive() || !(await installs?.ready()) || !alive()) return null;
    const placed = installs!.placed;
    if (!placed) return null;
    this.world = (await pace(this.gather(placed), alive)) ?? null;
    if (!this.world || !alive()) return null;
    const goods = await this.host.goods();
    const counted = !!(await goods?.ready());
    if (!alive()) return null;
    const model = await modelFor(d, list, furn, counted ? goods!.items() : [], alive);
    if (!model || !alive()) return null;
    const out: Told[] = [];
    const met = new Set<Unit | null>();
    for (const [k, wall] of this.world.walls.entries()) {
      this.at = k;
      const unitOf = (i: number): Unit | null => (furn.units.length ? (furn.units.find((u) => `u${u.no}` === wall.units[i]!.key) ?? null) : null);
      const mine = wall.units.flatMap((x, i) => (x.guest || x.slab ? [] : [i]));
      for (const i of mine) met.add(unitOf(i));
      const had = this.kept.walls.find((x) => x.key === wall.key);
      if (!had || !measured(had.site)) { for (const i of mine) out.push({ unit: unitOf(i), kind: 'wall', n: 1, blinds: [plain(['이 가구가 놓인 벽을 재지 않음'], wall.key)] }); continue; }
      const r = this.report();
      const got = await pace(this.touchedAt(k, model), alive);
      if (!got || !alive()) return null;
      const holes = this.holes(r);
      const { site } = this;
      for (const i of mine) {
        const finds: Item[] = [];
        const on = (l: readonly number[]): boolean => l.includes(i);
        // 폭이 모자란 것과 넓히거나 줄이는 것은 그 벽의 가구 모두의 일이다
        for (const s of r.shorts) if (!s.units.length || on(s.units)) finds.push(plain(this.shortText(s), wall.key));
        // 다 재지 않아 들어가는지는 몰라도, 잰 높이에서 이미 모자란 것은 안다
        if (r.slack === null) for (const x of r.spare) if (x.by !== null && x.by < -0.05) finds.push(plain([`높이 ${this.len(x.z)}에서 폭이 ${this.len(0 - x.by)} 모자람`], wall.key));
        for (const s of r.strips) if (on(s.units) && (s.notes.includes('narrow') || s.notes.includes('wide'))) finds.push(plain(mix`${put(this.stripName(s))}: ${put(s.notes.includes('narrow') ? [`가장 좁은 데 ${this.len(s.low)}: 정한 폭보다 좁아 판으로 넣지 않음`] : [`가장 넓은 데 ${this.len(s.high)}: 정한 폭보다 넓어 판으로 넣지 않음`])}`, wall.key));
        for (const t of got.touches) if (t.unit === i) finds.push(plain(t.text, wall.key, [t.name]));
        for (const x of got.rooms) if (x.unit === i && x.need > x.gap + 0.05) finds.push(plain(this.roomText(x), wall.key));
        for (const x of holes) if (x.ask.unit === i && (x.cut === null || x.hits.length)) finds.push(plain(this.holeText(x), wall.key));
        const blinds: Item[] = [
          ...r.lacks.map((q) => plain([LACKS[q]], wall.key)),
          ...this.apart().map((m) => plain(m, wall.key)),
          ...(r.slack === null && !this.posed && !this.joint && !r.lacks.length && !r.shorts.length ? [plain(['들어가는지 아직 알 수 없습니다.'], wall.key)] : []),
          ...(r.dx === null ? [plain(['벽의 자리를 몰라 문과 서랍이 벽에 닿는지 보지 않음'], wall.key)] : site.corners.some((c) => c.long === null) ? [plain(['옆벽의 길이를 재지 않은 쪽은 문이 벽에 닿는지 보지 않았습니다.'], wall.key)] : []),
          ...r.astray.filter((x) => x.why !== 'none').map((x) => plain(mix`${put(this.thing(x.thing))}: ${F(uiText('자리와 크기를 모두 넣지 않았거나 그 높이의 벽을 몰라 보지 못했습니다.'))}`, wall.key)),
          ...(wall.held ? [plain([`어느 가구에도 들지 않고 옆에 붙인 판 ${fmtCount(wall.held)}개는 폭에 넣지 않았습니다.`], wall.key)] : []),
        ];
        const bowed = ([0, 1] as const).every((q) => (site.beside?.[q] ?? []).filter((x) => x.x !== null && x.out !== null).length > 1);
        out.push({ unit: unitOf(i), kind: 'wall', n: 1, finds, blinds, notes: [...(r.dx !== null && !bowed ? [['옆벽의 배부름을 재지 않은 쪽은 귀에서 앞까지 곧은 벽으로 보았습니다.'] as Mixed] : []), ...this.innerTops().flatMap((x) => (x.unit === wall.units[i]!.key && !x.on && x.why ? [mix`벽까지 깎지 않은 상판: ${put(joinMixed([this.part(x.i), [F(uiText(TOPS[x.why]))]]))}`] : []))] });
      }
    }
    // 설치도가 벽에 놓지 않은 가구: 해당 없음이고, 어디에서 그렇게 보았는지를 덧붙인다
    for (const u of all) if (!met.has(u)) out.push({ unit: u, kind: 'wall', notes: [['설치도에서 벽에 붙은 가구로 보지 않음']] });
    return out;
  }
  /** 그 벽을 고르고 첫 칸으로. 아직 자리를 재는 중이면 다 잰 다음에 */
  goTo(key: string): void {
    if (!this.world) { this.wanted = key; return; }
    const at = this.world.walls.findIndex((x) => x.key === key);
    if (at >= 0 && at !== this.at) { this.at = at; this.bad.clear(); this.draw(); void this.doors(); }
    this.body?.querySelector<HTMLElement>('input, select, button')?.focus({ preventScroll: true });
    this.body?.scrollIntoView?.({ block: 'nearest' });
  }
  private wanted: string | null = null;

  // ───────────────────────── 글 ─────────────────────────

  private get inch(): boolean {
    return ['in', 'ft', 'yd'].includes(plainUnit(this.d.units).name);
  }
  private get comma(): boolean {
    return usesDecimalComma(document.documentElement.lang || 'ko');
  }
  /** 0.1 mm까지 */
  private readonly n = (mm: number): string => { const { per } = plainUnit(this.d.units); return fmtNum(mm / per, 1 + Math.ceil(Math.log10(per))); };
  private len(mm: number): string {
    return `${this.n(mm)} ${plainUnit(this.d.units).name}`;
  }
  private who(keys: readonly string[]): Mixed {
    const nos = keys.filter((k) => k.startsWith('u')).map((k) => k.slice(1));
    const rest = keys.length - nos.length;
    return joinMixed([...(nos.length ? [this.furn.units.length ? mix`가구 ${F(nos.join(', '))}` : ['가구']] : []), ...(rest ? [['상판']] : [])], ', ');
  }
  private units(l: readonly number[]): Mixed {
    return this.who([...new Set(l.map((i) => this.here!.units[i]!.key))]);
  }
  // ───────────────────────── 629차: 귀에서 만나는 벽들에 함께 ─────────────────────────

  /** 함께 맞추는 벽들(world.walls의 몇째). 적어 둔 것 가운데 지금도 있고 잰 것 */
  private get listed(): number[] {
    const { kept, world } = this;
    return (world?.walls ?? []).flatMap((x, k) => (kept.on?.includes(x.key) && kept.walls.some((y) => y.key === x.key && measured(y.site)) ? [k] : []));
  }
  /** 지을 벽들: 함께 맞추는 것과 지금 보는 벽 */
  private get targets(): number[] {
    const l = this.listed;
    const { here, kept } = this;
    const at = this.world?.walls.indexOf(here!) ?? -1;
    return l.includes(at) || !here || !kept.walls.some((x) => x.key === here.key && measured(x.site)) ? l : [...l, at].sort((a, b) => a - b);
  }
  /** 이어진 벽들의 묶음마다 놓인 자리 */
  private together(): { room: Together; walls: number[] }[] {
    const { world, kept } = this;
    const l = this.listed;
    if (l.length < 2 || !world) return [];
    const sites = l.map((k) => kept.walls.find((x) => x.key === world.walls[k]!.key)!.site);
    const sign = JSON.stringify([l, sites, kept.rules.place, kept.base ?? '', kept.corners ?? []]);
    if (this.placed?.sign !== sign) {
      const rooms = roomsOf(l.map((k, i) => { const w = world.lay.walls[world.walls[k]!.wall]!; return { key: world.walls[k]!.key, site: sites[i]!, units: world.walls[k]!.units, u: [w.u[0], w.u[1]], n: [w.n[0], w.n[1]], off: w.off }; }), kept.rules.place, kept.base);
      this.placed = { sign, rooms: rooms.map((room) => ({ room, walls: l })) };
    }
    return this.placed.rooms;
  }
  /** 지금 보는 벽이 든 묶음(둘 넘게 만나는 것만). at: 그 묶음에서 이 벽의 차례 */
  private get joint(): { room: Together; walls: number[]; at: number } | null {
    const at = this.world?.walls.indexOf(this.here!) ?? -1;
    for (const x of this.together()) { const k = x.walls.indexOf(at); if (x.room.own.length > 1 && x.room.own.includes(k)) return { ...x, at: k }; }
    return null;
  }
  private get posed(): Posed | null {
    const j = this.joint;
    return j?.room.posed?.get(j.at) ?? null;
  }
  private lines_(): Lines {
    return this.posed?.walls ?? new Walls(this.site);
  }
  /** 벽마다 차례로 옮겨 가며 셈한다 */
  private each<T>(walls: readonly number[], f: (k: number) => T): T[] {
    const { at } = this;
    try {
      return walls.map((k) => { this.at = k; return f(k); });
    } finally {
      this.at = at;
    }
  }
  private wallName(k: number): Mixed {
    return mix`벽 ${F(letterOf(this.world!.walls[k]!.wall))}`;
  }
  /** 함께 놓지 못한 까닭 */
  private apart(j = this.joint): Mixed[] {
    if (!j || j.room.posed) return [];
    const { room, walls } = j;
    const deg = (v: number): string => `${fmtNum(v, 1)}°`;
    return [
      ...room.lacks.map(({ wall, lack }) => mix`${put(this.wallName(walls[wall]!))}: ${F(uiText(APART[lack] ?? LACKS[lack]))}`),
      ...room.clash.map(({ a, b, own }) => mix`${put(this.earName(walls[a]!, walls[b]!))}: ${F(uiText(`두 벽에 적은 각이 서로 달라 어느 것이 맞는지 모릅니다(${deg(own[0]!)}, ${deg(own[1]!)}). 다시 재어 맞추세요.`))}`),
      ...(room.short ? [[`벽 사이가 가구보다 ${this.len(room.short.by)} 좁아 모두에 맞출 수 없습니다.`] as Mixed] : []),
      ...room.bare.map((k) => mix`${put(this.wallName(walls[k]!))}: ${F(uiText('뒤벽의 배부름을 잰 데가 가구가 선 데까지 닿지 않습니다. 더 재세요.'))}`),
    ];
  }
  private earName(a: number, b: number): Mixed {
    return mix`${put(this.wallName(a))} · ${put(this.wallName(b))}`;
  }
  /** 함께 놓은 것에서 알 것: 귀마다의 각, 나란하지 않은 벽의 가구 뒤, 두 군데에 다르게 적은 배부름 */
  private joints(): { name: Mixed; text: Mixed }[] {
    const j = this.joint;
    if (!j?.room.posed) return [];
    const { room, walls } = j;
    const deg = (v: number): string => `${fmtNum(v, 1)}°`;
    return [
      ...room.meets.map(({ a, b, deg: v, own }) => ({ name: this.earName(walls[a]!, walls[b]!), text: joinMixed([[`귀의 각 ${deg(v!)}`], ...(own.every((x) => x !== null) && Math.abs(own[0]! - own[1]!) > 0.05 ? [[`두 벽에 적은 ${deg(own[0]!)}, ${deg(own[1]!)}의 가운데`] as Mixed] : [])]) })),
      ...room.behind.map(({ wall, left, right }) => ({ name: this.wallName(walls[wall]!), text: joinMixed([[`가구의 뒤가 벽에서 떨어진 거리: 왼쪽 끝 ${this.len(left)}, 오른쪽 끝 ${this.len(right)}`], mix`나란히 놓은 벽: ${put(this.wallName(walls[room.base]!))}`]) })),
      ...room.apart.map(({ a, b }) => ({ name: this.earName(walls[a]!, walls[b]!), text: ['귀의 바닥을 두 벽에서 모두 재지 않아 바닥의 높이를 서로 맞추지 못함: 다리와 걸레받이의 높이는 벽마다의 가장 높은 바닥에서 셈함'] as Mixed })),
      ...room.differ.map(({ wall, at, by }) => ({ name: this.wallName(walls[wall]!), text: mix`${F(uiText(`배부름을 두 군데에 다르게 적음(가장 많이 ${this.len(by)}): 이 벽에 적은 것으로 셈함`))} · ${put(this.wallName(walls[at]!))}` })),
    ];
  }

  private report(): FitReport {
    const { units, rows } = this.here!;
    const { joint, posed } = this;
    const own = fitOf(this.site, this.kept.rules, units, rows, this.thick, posed);
    // 함께 놓지 못하면 저 혼자 맞춘 답을 보이지 않는다: 다른 벽에 걸릴 수 있다
    const r = joint && !posed ? { ...own, dx: null, slack: null, grow: null, spare: [], strips: [], corners: [], shorts: [], legs: [], tops: [], holes: [], astray: [] } : own;
    // 618차: 기둥에 걸린 것이 모두 따낼 누운 판이면 들어가지 않는 것이 아니다
    const posts = this.posts(r);
    const { parts } = this.here!;
    return posts.length ? { ...r, shorts: r.shorts.filter((s) => s.what !== 'thing' || !posts.some((p) => p.thing === s.thing && s.units.every((u) => !parts.get(units[u]!.key)?.some((x) => p.hits.includes(x.i))))) } : r;
  }
  private shortText(s: Short): Mixed {
    const by = this.len(s.by);
    if (s.what === 'top') return mix`${put(this.units(s.units))}: 천장에 ${by} 걸립니다.`;
    if (s.what === 'thing') return mix`${put(this.thing(s.thing!))}: ${put(this.units(s.units))}에 ${by} 겹칩니다.`;
    const at = (x: NonNullable<Short['at']>[number]): Mixed => [x.front ? `높이 ${this.len(x.z)}의 앞줄` : `높이 ${this.len(x.z)}의 벽 쪽`];
    if (s.what === 'end') {
      const short: Mixed = [s.side ? `오른쪽 끝에서 필러의 가장 좁은 폭까지 ${by} 모자랍니다.` : `왼쪽 끝에서 필러의 가장 좁은 폭까지 ${by} 모자랍니다.`];
      return mix`${put(short)} ${put(at(s.at![0]!))}`;
    }
    return mix`폭이 ${by} 모자랍니다. 왼쪽은 ${put(at(s.at![0]!))}, 오른쪽은 ${put(at(s.at![1]!))}에서 가장 좁습니다.`;
  }
  /** 「콘센트 2」 */
  private thing(k: number): Mixed {
    return mix`${F(uiText(THINGS[this.site.things[k]!.kind]))} ${F(fmtCount(k + 1))}`;
  }
  /** 필러 하나: 네 변과 살필 것 */
  private stripText(s: Strip): Mixed {
    if (!s.ring) return ['재지 않은 값이 있어 모양을 정할 수 없습니다.'];
    const [a, b, c, d] = s.sides.map((v) => this.len(v)) as [string, string, string, string];
    return joinMixed([
      [`아래 변 ${a}`], [`위 변 ${b}`],
      ...(s.kind === 'left' || s.kind === 'right' ? [[`가구 쪽 변 ${c}`], [`벽 쪽 변 ${d}`]] : [
        [`왼쪽 변 ${c}`], [`오른쪽 변 ${d}`],
      ]),
      ...(s.bend ? [[s.kind === 'top' || s.kind === 'kick' ? `가운데에서 ${this.len(s.bend.by)} 휨` : `높이 ${this.len(s.bend.at)}에서 ${this.len(s.bend.by)} 휨`]] : []),
      ...(s.bevel > 0.05 ? [[`벽 쪽 변을 ${fmtNum(s.bevel, 1)}° 눕혀 켬`]] : []),
      ...(s.notes.includes('narrow') ? [[`가장 좁은 데 ${this.len(s.low)}: 정한 폭보다 좁아 판으로 넣지 않음`]] : []),
      ...(s.notes.includes('wide') ? [[`가장 넓은 데 ${this.len(s.high)}: 정한 폭보다 넓어 판으로 넣지 않음`]] : []),
      ...(s.notes.includes('floor') ? [['바닥을 재지 않아 가구의 밑까지만']] : []),
      ...(s.notes.includes('lap') ? [[`옆 벽의 필러가 앞에서 닿게 두께 ${this.len(this.thick)}만큼 넓힘`]] : []),
    ]);
  }
  private stripName(s: Strip): Mixed {
    return mix`${F(uiText(STRIPS[s.kind]))}(${put(this.units(s.units))})`;
  }
  /** 폭을 바꿔 맞추는 길 */
  private advice(r: FitReport): Mixed[] {
    const { grow, strips } = r;
    if (grow === null) return [];
    if (grow < -0.05) return [[`가구의 폭을 모두 ${this.len(0 - grow)} 줄이면 들어갑니다. 「크기를 바꾼 가구」에서 바꿀 수 있습니다.`]];
    return strips.some((s) => (s.kind === 'left' || s.kind === 'right') && s.notes.includes('wide')) ? [[`가구의 폭을 모두 ${this.len(grow)}까지 넓힐 수 있습니다. 「크기를 바꾼 가구」에서 바꿀 수 있습니다.`]] : [];
  }
  /** 뚫을 구멍마다: 어느 판인가와 걸리는 것 */
  private holes(r: FitReport): HoleSaid[] {
    const { units, parts } = this.here!;
    return r.holes.map((ask) => ({ ask, ...holeIn(ask, parts.get(units[ask.unit]!.key)!) }));
  }
  /** 618차: 기둥마다 따낼 누운 판과 걸리는 다른 부품. 끄면 없다 */
  private posts(r: FitReport): PostCut[] {
    if (this.kept.rules.notch === false) return [];
    const { units, parts } = this.here!;
    // 629차: 벽까지 넓힐 상판은 넓힌 데까지 본다. 귀가 직각이 아니면 모형의 상판보다 뒤에 선 기둥도 덮는다
    const most = (l: readonly N[]): number => l.reduce<number>((m, v) => Math.max(m, v ?? 0), 0);
    const wider = new Map(this.kept.rules.trim ? r.tops.flatMap(({ unit, back, left, right, bends }) => (back ? [[units[unit]!.key, [most(back.map((b) => b.gap)), most([...(left ?? []), ...(bends?.left ?? []).map((b) => b[1])]), most([...(right ?? []), ...(bends?.right ?? []).map((b) => b[1])])]] as const] : [])) : []);
    return postsIn(this.site, r, this.kept.rules.room, [...parts].flatMap(([key, l]) => { const w = wider.get(key); return w ? l.map((p) => ({ ...p, box: { ...p.box, v0: p.box.v0 - w[0]!, u0: p.box.u0 - w[1]!, u1: p.box.u1 + w[2]! } })) : l; }), this.lines_());
  }
  private postText({ box, cut, hits }: PostCut): Mixed {
    const all = new Map([...this.here!.parts.values()].flat().map((p) => [p.i, p.box]));
    const some = (l: readonly number[]): Mixed => joinMixed([...new Map(l.map((i) => [mixText(this.part(i)), this.part(i)])).values()], ', ');
    const size = (i: number): Mixed => { const b = all.get(i)!; const [a, e] = [Math.max(b.u0, box.u0), Math.min(b.u1, box.u1)]; return mix`${put(this.part(i))}: 왼쪽 끝에서 ${F(this.len(a - b.u0))}, 폭 ${F(this.n(e - a))} × 깊이 ${F(this.len(box.v1 - b.v0))}`; };
    return joinMixed([...cut.map(size), ...(hits.length ? [mix`따내지 않는 것: ${put(some(hits))}`] : [])]);
  }
  private part(i: number): Mixed {
    const { list, furn } = this;
    const a = furn.aparts[i]!;
    return a.row < 0 ? ['판이 아닌 것'] : partsName({ aparts: [[i]] }, list!, furn, [0]);
  }
  private holeText({ ask, cut, off, hits }: HoleSaid): Mixed {
    const [a0, a1, z0, z1] = ask.box;
    const { box } = this.here!.units[ask.unit]!;
    const from = ask.on === 'back' ? `가구의 왼쪽 끝에서 ${this.len(a0 - box.u0)}` : `가구의 뒤 끝에서 ${this.len(a0 - box.v0)}`;
    return joinMixed([
      this.thing(ask.thing), this.units([ask.unit]), ask.round ? [`지름 ${this.len(a1 - a0)}`] : [F(`${this.n(a1 - a0)} × ${this.len(z1 - z0)}`)], [from], [`가구의 밑에서 ${this.len(z0 - box.z0)}`],
      cut !== null ? mix`뚫을 판: ${put(this.part(cut))}` : [off ? '판의 끝에 걸침' : '뚫을 판이 없음'],
      ...(hits.length ? [mix`그 자리에 걸리는 것: ${put(joinMixed([...new Map(hits.map((i) => [mixText(this.part(i)), this.part(i)])).values()], ', '))}`] : []),
    ]);
  }

  // ───────────────────────── 문과 서랍 ─────────────────────────

  /** 옆벽과 필러에 닿는 문과 서랍을 찾는다 */
  private async doors(): Promise<void> {
    const { here, list, furn, d } = this;
    if (!here || !list) return;
    /** 함께 맞추는 벽은 모두 본다: 종이와 CSV에 벽마다의 것이 든다 */
    const walls = this.listed.includes(this.at) ? [this.at, ...this.listed.filter((k) => k !== this.at)] : [this.at];
    const turn = ++this.turn;
    const alive = (): boolean => turn === this.turn;
    try {
      if (!this.model) {
        const goods = await this.host.goods();
        const counted = !!(await goods?.ready());
        if (!alive()) return;
        this.model = await modelFor(d, list, furn, counted ? goods!.items() : [], alive);
      }
      const { model } = this;
      if (!model || !alive()) return;
      for (const k of walls) {
        const got = await pace(this.touchedAt(k, model), alive);
        if (!got || !alive()) return;
        this.seen.set(k, got);
        if (k === this.at) this.live?.touch.replaceChildren(...this.touching());
      }
    } catch (e) {
      // 문이 닿는지는 모른 채로 둔다: 나머지 답은 그대로다
      console.error(e);
    }
  }
  /** 그 벽의 문과 서랍. 셈을 나눠 하는 동안 보는 벽은 그대로 둔다 */
  private *touchedAt(k: number, model: Model): Generator<void, { touches: Touch[]; rooms: Room[] }> {
    const g = this.each([k], () => this.touched(model, this.report()))[0]!;
    for (;;) { const x = this.each([k], () => g.next())[0]!; if (x.done) return x.value; yield; }
  }
  /** X · y · z → 점검의 좌표 */
  private toModel(r: FitReport): (p: readonly [number, number, number]) => V3 {
    const { lay } = this.world!;
    const w = lay.walls[this.here!.wall]!;
    return ([x, y, z]) => { const [u, v] = [x - r.dx!, y - r.dy + w.off]; return [u * w.u[0] + v * w.n[0], u * w.u[1] + v * w.n[1], z + lay.floor.z]; };
  }
  /** 잰 옆벽과 넣을 필러를 점검의 좌표의 덩이로. behind(630차): 뒤벽까지 */
  private wallsIn(r: FitReport, behind = false): { solids: Solid[]; names: Mixed[] } {
    const { site } = this;
    const walls = this.lines_();
    const { posed } = this;
    const { units } = this.here!;
    let to = this.toModel(r);
    const solids: Solid[] = [];
    const names: Mixed[] = [];
    /** 고리 둘 사이의 덩이 */
    const slab = (a: readonly (readonly [number, number, number])[], b: readonly (readonly [number, number, number])[], name: Mixed): void => {
      const tris: number[] = [];
      const tri = (...l: (readonly [number, number, number])[]): void => { for (const p of l) for (const v of to(p)) tris.push(v); };
      for (let k = 1; k + 1 < a.length; k++) { tri(a[0]!, a[k]!, a[k + 1]!); tri(b[0]!, b[k + 1]!, b[k]!); }
      a.forEach((p, k) => { const j = (k + 1) % a.length; tri(p, b[k]!, b[j]!); tri(p, b[j]!, a[j]!); });
      // 닫힌 덩이라 판처럼 속까지 본다(convert/clash.ts sweepOf)
      solids.push({ tris: Float64Array.from(tris), board: true, hard: false });
      names.push(name);
    };
    const top = units.reduce((m, x) => Math.max(m, x.box.z1), 0);
    for (const [k, side] of (['left', 'right'] as const).entries()) {
      // 귀에서 만나는 벽은 잰 데까지
      const bends = posed?.joined[k as 0 | 1] ? walls.turns(k as 0 | 1, 0, Infinity) : [];
      const long = site.corners[k]!.long ?? bends.at(-1) ?? null;
      if (long === null || long <= 0) continue;
      const zs = [0, ...walls.heights(0, top), top];
      const out = side === 'left' ? -200 : 200;
      zs.slice(1).forEach((z1, i) => {
        const z0 = zs[i]!;
        const ys = [0, ...walls.turns(k as 0 | 1, 0, long), long];
        ys.slice(1).forEach((y1, j) => {
          const face = ([[ys[j]!, z0], [y1, z0], [y1, z1], [ys[j]!, z1]] as const).map(([y, z]) => { const x = side === 'left' ? walls.left(z, y) : walls.right(z, y); return x === null ? null : ([x, y, z] as const); });
          if (face.every((p) => p !== null)) slab(face, face.map((p) => [p[0] + out, p[1], p[2]] as const), [SIDES[side]]);
        });
      });
    }
    const strips = (l: readonly Strip[]): void => { for (const s of l) if (s.ring && s.kind !== 'kick') slab(s.ring.map(([x, z]) => [x, s.y, z] as const), s.ring.map(([x, z]) => [x, s.y - this.thick, z] as const), [STRIPS[s.kind]]); };
    strips(r.strips);
    // 함께 맞추는 옆 벽의 필러에도 닿을 수 있다
    const { joint } = this;
    if (posed && joint) this.each(joint.room.own.flatMap((i) => (i === joint.at ? [] : [joint.walls[i]!])), () => { const other = this.report(); to = this.toModel(other); strips(other.strips); });
    if (behind) {
      to = this.toModel(r);
      const [x0, x1] = [units.reduce((m, x) => Math.min(m, x.box.u0), Infinity) + r.dx! - 300, units.reduce((m, x) => Math.max(m, x.box.u1), -Infinity) + r.dx! + 300];
      const xs = [x0, ...walls.rears(x0, x1), x1];
      const zs = [0, ...walls.heights(0, top), top];
      zs.slice(1).forEach((z1, i) => xs.slice(1).forEach((b, j) => {
        const face = ([[xs[j]!, zs[i]!], [b, zs[i]!], [b, z1], [xs[j]!, z1]] as const).map(([x, z]) => { const y = walls.rear(x, z); return y === null ? null : ([x, y, z] as const); });
        if (face.every((p) => p !== null)) slab(face, face.map((p) => [p[0], p[1] - 200, p[2]] as const), [SIDES.back]);
      }));
    }
    return { solids, names };
  }
  /** 630차: 잰 벽들과 콘센트를 점검의 좌표로(「가전이 들어갈 자리」가 쓴다). 화면에 그리지 않는 것에서만 부른다. 잰 벽이 없으면 빈 것, 멈췄으면 null */
  async around(alive: () => boolean): Promise<Rounded | null> {
    this.clear();
    const out: Rounded = { solids: [], names: [], outlets: [], things: [] };
    if (!this.list || !this.keep.kept?.fit?.walls.some((x) => measured(x.site))) return out;
    const installs = await this.host.installs();
    if (!alive() || !(await installs?.ready()) || !alive() || !installs!.placed) return null;
    this.world = (await pace(this.gather(installs!.placed), alive)) ?? null;
    if (!this.world || !alive()) return null;
    for (const [k, wall] of this.world.walls.entries()) {
      this.at = k;
      const had = this.kept.walls.find((x) => x.key === wall.key);
      if (!had || !measured(had.site)) continue;
      const r = this.report();
      if (r.dx === null) continue;
      const got = this.wallsIn(r, true);
      for (const [i, s] of got.solids.entries()) { out.solids.push(s); out.names.push(got.names[i]!); }
      const [lines, to] = [this.lines_(), this.toModel(r)];
      for (const t of had.site.things) {
        const [x, z, w, tall] = [t.x, t.z, t.w, t.h];
        // 배관은 둥글고 폭이 지름이다
        const h2 = t.kind === 'pipe' ? w : tall;
        if (t.kind === 'post' || t.on !== 'back' || x === null || z === null || w === null || h2 === null) continue;
        const at = lines.inFrom(x + w / 2, z + h2 / 2);
        if (at === null) continue;
        const y = lines.rear(at, z + h2 / 2) ?? 0;
        if (t.kind === 'outlet') out.outlets.push(to([at, y, z + h2 / 2]));
        // 631차: 고정이 피할 네모(hangjob.ts)
        out.things.push({ kind: t.kind, wall: wall.key, ring: [[at - w / 2, z], [at + w / 2, z], [at + w / 2, z + h2], [at - w / 2, z + h2]].map(([p, q]) => to([p!, y, q!])) });
      }
    }
    return out;
  }
  private *touched(drawn: Model, r: FitReport): Generator<void, { touches: Touch[]; rooms: Room[] }> {
    if (r.dx === null) return { touches: [], rooms: [] };
    const ways = new Map(this.furn.kept?.ways);
    const { model } = settled(drawn, (key) => ways.get(key) ?? '');
    const { units } = this.here!;
    const { solids, names } = this.wallsIn(r);
    const all = [...model.solids, ...solids];
    const first = model.solids.length;
    const more = solids.map((_, k) => first + k);
    const rooms = all.map(() => false);
    const mine = new Map(units.flatMap((x, i) => (x.guest || x.slab ? [] : [[Number(x.key.slice(1)), i] as const])));
    const keys = new Map(model.doors.map((x) => [x.leaf, x]));
    const out: Touch[] = [];
    for (const { unit, sight, fronts } of model.units) {
      const at = mine.get(unit?.no ?? 1);
      if (at === undefined) continue;
      const acts = actsOf(fronts, (x) => ways.get(keys.get(x)?.key ?? '') ?? '');
      const bare = (own: readonly number[]): Sight => new Sight(sight.frame, all, [...own, ...more]);
      for (const { leaf, sides, guess } of acts.swings) for (const side of sides) {
        const s = bare([...leaf.own, ...leaf.along]);
        const hit = yield* swingOf(s, leaf, motionOf(sight, leaf, side), 90, rooms);
        if (hit && hit.to >= first) out.push({ unit: at, name: keys.get(leaf)!.name, text: joinMixed([mix`${put([`${fmtNum(hit.at, 1)}° 열렸을 때`])} ${put(names[hit.to - first]!)}에 닿음`, ...(guess ? [['경첩을 찾지 못해 그쪽으로도 열어 봄']] : [])]) });
        yield;
      }
      for (const x of fronts.drawers) {
        const hit = yield* pullOf(bare([...x.own, ...x.along]), x, [], [], rooms);
        if (hit && hit.to >= first) out.push({ unit: at, name: partsName(model, this.list!, this.furn, x.own), text: mix`${put([`${this.len(hit.at)} 나왔을 때`])} ${put(names[hit.to - first]!)}에 닿음` });
        yield;
      }
    }
    // 617차: 귀마다 이 벽의 끝 가구를 열어 옆 벽의 가구에 닿지 않을 폭
    const widths: Room[] = [];
    const lw = this.world!.lay.walls[this.here!.wall]!;
    for (const { kind, unit: at, guest, gap } of r.corners) {
      const one = model.units.find((x) => mine.get(x.unit?.no ?? 1) === at);
      const other = model.units.find((x) => `u${x.unit?.no ?? 1}` === units[guest]!.key);
      if (!one || !other) continue;
      const still = [...other.ask.own, ...other.ask.hard].map((i) => boxIn(model.solids[i]!.tris, lw.u, lw.n, lw.off));
      const got: CornerNeed | null = yield* cornerNeed(one.sight, one.fronts, actsOf(one.fronts, (x) => ways.get(keys.get(x)?.key ?? '') ?? ''), still, { u: lw.u, n: lw.n, off: lw.off }, kind === 'inleft' ? 1 : -1);
      if (!got) continue;
      const need = Math.max(0, gap + got.by);
      const who = partsName(model, this.list!, this.furn, got.own);
      widths.push({ kind, unit: at, gap, need, text: joinMixed([got.by > 0.05 ? mix`지금 ${F(this.len(gap))}, ${F(this.len(need))}보다 넓어야 함` : mix`지금 ${F(this.len(gap))}, ${F(this.len(need))}까지 좁혀도 됨`, got.deg === null ? mix`가장 많이 드는 것: ${put(who)}, 서랍을 다 뺄 때` : mix`가장 많이 드는 것: ${put(who)}, 문을 ${F(fmtNum(got.deg, 1))}° 열 때`, ...(got.guess ? [['경첩을 찾지 못해 그쪽으로도 열어 봄']] : [])]) });
      yield;
    }
    return { touches: out, rooms: widths };
  }

  // ───────────────────────── 짓기 ─────────────────────────

  /** 필러의 두께: 고른 재질의 판 가운데 가장 많은 것 */
  private get thick(): number {
    return this.kept.thick || this.lots.find((x) => x.mark === this.kept.mat)?.thick || this.lots[0]?.thick || 18;
  }
  /** 목록의 판들의 재질과 두께(많은 것부터) */
  private get lots(): { mark: string; mat: string; thick: number }[] {
    const by = new Map<string, { mark: string; mat: string; thick: number; n: number }>();
    for (const r of this.list!.rows) { if (r.bar || r.mats.length > 1) continue; const mat = r.mats[0] ?? ''; const key = `${mat}|${r.size[2]}`; const had = by.get(key); if (had) had.n += r.count; else by.set(key, { mark: mat && lotMark(mat), mat, thick: r.size[2], n: r.count }); }
    return [...by.values()].sort((a, b) => b.n - a.n);
  }
  private get base(): readonly number[] {
    const { aparts } = this.furn;
    return aparts.length ? boxOf(this.d, aparts[0]!).min : [0, 0, 0];
  }
  /** 지을 벽마다의 것을 하나로. 상판은 변마다 보는 벽의 줄로 함께 옮긴다. holes · notches: 하지 못한 것을 말할 때의 글 */
  private ask(targets: readonly number[]): { ask: FitAsk; holes: Mixed[]; notches: Mixed[] } {
    const out: { ask: Required<Pick<FitAsk, 'adds' | 'cuts' | 'notches'>>; sides: Map<number, TrimSide[]>; holes: Mixed[]; notches: Mixed[] } = { ask: { adds: [], cuts: [], notches: [] }, sides: new Map(), holes: [], notches: [] };
    this.each(targets, () => this.askHere(this.report(), out));
    this.points(targets, out.sides);
    const trims = [...out.sides].flatMap(([i, sides]): NonNullable<FitAsk['trims']> => (sides.some((x) => x.gaps.some((g) => Math.abs(g[1]) > 0.05)) ? [{ i, u: [1, 0, 0], n: [0, 1, 0], box: [0, 0, 0, 0], back: [], left: null, right: null, sides }] : []));
    return { ask: { adds: out.ask.adds, cuts: out.ask.cuts, ...(trims.length ? { trims } : {}), ...(out.ask.notches.length ? { notches: out.ask.notches } : {}) }, holes: out.holes, notches: out.notches };
  }
  private askHere(r: FitReport, out: { ask: Required<Pick<FitAsk, 'adds' | 'cuts' | 'notches'>>; sides: Map<number, TrimSide[]>; holes: Mixed[]; notches: Mixed[] }): void {
    if (r.dx === null) return;
    const to = this.toModel(r);
    const mm = mmPerSceneUnit(this.d.scene.units);
    const { base } = this;
    const world = (p: readonly [number, number, number]): V3 => to(p).map((v, c) => v + base[c]! * mm) as V3;
    const { n, u } = this.world!.lay.walls[this.here!.wall]!;
    const mat = this.lots.find((x) => x.mark === this.kept.mat)?.mat ?? '';
    const walls = this.lines_();
    for (const s of r.strips) {
      if (!added(s)) continue;
      const ring = s.ring!;
      const one = { name: mixText(this.stripName(s)), mat, ring: ring.map(([x, z]) => world([x, s.y, z])), n: [...n] as V3, thick: this.thick };
      if (s.bevel <= 0.05 || (s.kind !== 'left' && s.kind !== 'right')) { out.ask.adds.push(one); continue; }
      // 617차: 벽 쪽의 점은 뒷면에서 그 깊이의 벽까지
      const side = s.kind;
      const inner = side === 'left' ? ring.reduce((m, p) => Math.max(m, p[0]), -Infinity) : ring.reduce((m, p) => Math.min(m, p[0]), Infinity);
      const k = side === 'left' ? 0 : 1;
      const by = (k ? 1 : -1) * (s.y > this.thick ? walls.into(k, s.y)! - walls.into(k, s.y - this.thick)! : walls.slope[k]! * this.thick);
      const wall = ring.filter((p) => Math.abs(p[0] - inner) > 1e-6);
      const [lo, hi] = [wall.reduce((m, p) => (p[1] < m[1] ? p : m)), wall.reduce((m, p) => (p[1] > m[1] ? p : m))];
      out.ask.adds.push({ ...one, back: ring.map(([x, z]) => world([Math.abs(x - inner) > 1e-6 ? x + by : x, s.y - this.thick, z])), bevel: { at: world([(lo[0] + hi[0]) / 2, s.y, (lo[1] + hi[1]) / 2]), deg: s.bevel } });
    }
    if (this.kept.rules.trim) for (const [i, l] of this.trimSides(r, walls, base.map((v) => v * mm))) out.sides.set(i, [...(out.sides.get(i) ?? []), ...l]);
    for (const x of this.holes(r)) {
      if (x.cut === null) continue;
      const { ask, cut } = x;
      const [a0, a1, z0, z1] = ask.box;
      const l: P2[] = ask.round ? Array.from({ length: 48 }, (_, k): P2 => { const t = (Math.PI * k) / 24; return [(a0 + a1) / 2 + ((a1 - a0) / 2) * Math.cos(t), (z0 + z1) / 2 + ((a1 - a0) / 2) * Math.sin(t)]; }) : [[a0, z0], [a1, z0], [a1, z1], [a0, z1]];
      const { box } = this.here!.units[ask.unit]!;
      const ring = l.map(([a, z]) => (ask.on === 'back' ? world([a + r.dx!, box.v0 + r.dy, z]) : world([box.u0 + r.dx!, a + r.dy, z])));
      const mid = (q: readonly V3[]): V3 => [0, 1, 2].map((c) => q.reduce((m, p) => m + p[c]!, 0) / q.length) as V3;
      const [way, at] = [[...(ask.on === 'back' ? n : u)] as V3, mid(ring)];
      // 한 콘센트를 두 벽에 모두 적었으면 한 번만 뚫는다
      if (out.ask.cuts.some((c) => { const q = mid(c.ring); return c.i === cut && [0, 1, 2].every((k) => Math.abs(Math.abs(way[k]!) > 0.7 ? 0 : q[k]! - at[k]!) < SAME); })) continue;
      out.ask.cuts.push({ i: cut, n: way, ring, ...(ask.round ? { round: true as const } : {}) });
      out.holes.push(this.holeText(x));
    }
    for (const { thing, box: b, quad, cut } of this.posts(r)) for (const i of cut) {
      out.ask.notches.push({ i, ring: (quad ?? ([[b.u0, b.v0], [b.u1, b.v0], [b.u1, b.v1], [b.u0, b.v1]] as const)).map(([a, v]) => world([a + r.dx!, v + r.dy, 0])) });
      out.notches.push(joinMixed([this.thing(thing), this.part(i)]));
    }
  }
  /**
   * 45°로 나뉜 상판의 바깥 귀: 그 토막에는 한 벽을 보는 변만 있고 다른 벽에는 점 하나로 닿는다. 두 토막의 점이 함께 두 벽의 줄이 만나는 데로 가게 그 벽도 넣는다
   * 넣지 않으면 토막마다 제 벽까지만 가, 이음이 벌어지고 한 토막이 다른 벽을 파고든다
   */
  private points(targets: readonly number[], sides: Map<number, TrimSide[]>): void {
    const all = [...sides.values()].flat();
    const seen = new Set(targets);
    for (const [i, own] of sides) {
      const at = [...seen].map((k) => this.world!.walls[k]!).find((x) => x.rings.has(i));
      if (!at) continue;
      const ring = this.placeOf(at, i);
      for (const x of all) {
        if (own.some((y) => y.n.every((v, c) => Math.abs(v - x.n[c]!) < 1e-9))) continue;
        const on = ring.filter((p) => Math.abs(p[0] * x.n[0] + p[1] * x.n[1] - x.at) < 0.05);
        const u = on.map((p) => p[0] * x.u[0] + p[1] * x.u[1]);
        // 그 벽의 줄에서 이 벽을 보는 변이 이어지는 데에 있는 점만
        if (on.length !== 1 || !(Math.abs(u[0]! - x.lo) < 0.05 || Math.abs(u[0]! - x.hi) < 0.05)) continue;
        own.push({ ...x, lo: u[0]!, hi: u[0]!, ends: [null, null] });
      }
    }
  }
  /** 누운 판의 둘레를 장면의 좌표 × mm로 */
  private placeOf(at: WallUnits, i: number): P2[] {
    const w = this.world!.lay.walls[at.wall]!;
    const mm = mmPerSceneUnit(this.d.scene.units);
    const [x0, y0] = this.base.map((v) => v * mm) as [number, number];
    return at.rings.get(i)!.map(([a, v]): P2 => [x0 + a * w.u[0] + (v + w.off) * w.n[0], y0 + a * w.u[1] + (v + w.off) * w.n[1]]);
  }
  /** 이 벽을 보는 상판의 변들: 부품마다 벽까지 옮길 만큼. zero: 모형의 자리에서 놓인 만큼(mm) */
  private trimSides(r: FitReport, walls: Lines, zero: readonly number[]): Map<number, TrimSide[]> {
    const out = new Map<number, TrimSide[]>();
    const { units, parts, rings } = this.here!;
    const lw = this.world!.lay.walls[this.here!.wall]!;
    const shift = (d: readonly number[]): number => zero.reduce((sum, v, c) => sum + v * d[c]!, 0);
    const [su, sv] = [shift([...lw.u]), shift([...lw.n]) + lw.off];
    const plan = ([a, v]: P2): V3 => [a * lw.u[0] + v * lw.n[0], a * lw.u[1] + v * lw.n[1], 0];
    const back = (d: ArrayLike<number>): V3 => [0 - d[0]!, 0 - d[1]!, 0];
    const dx = r.dx!;
    for (const { unit, back: known, left, right, bends } of r.tops) {
      if (!known) continue;
      const { key, box } = units[unit]!;
      for (const p of parts.get(key)!) {
        const q = p.box;
        const ring = rings.get(p.i);
        if (!p.board || q.z1 - q.z0 > 80 || Math.abs(q.v0 - box.v0) > 0.5) continue;
        const rim = (ring && rimOf(ring)) ?? { lo: q.u0, hi: q.u1, ends: [q.v1, q.v1] as [N, N], ways: [null, null] };
        const gap = (x: number): N => { const y = walls.rear(x, q.z1); return y === null ? null : q.v0 + r.dy - y; };
        // 귀에서 넓힌 데까지 보게 벽을 아는 데까지 넉넉히
        const [a, b] = [rim.lo + dx, rim.hi + dx];
        const far = (at: number, s: 1 | -1): number => [REACH, 100, 30, 10, 0].map((v) => at + s * v).find((x) => gap(x) !== null) ?? at;
        const [from, to_] = [far(a, -1), far(b, 1)];
        const gaps = [from, ...walls.rears(from, to_, q.z1), to_].map((x): [number, N] => [x - dx + su, gap(x)]);
        if (gaps.some((g) => g[1] === null)) continue;
        const sides: TrimSide[] = [{ u: [...lw.u] as V3, n: back(lw.n), at: 0 - (q.v0 + sv), lo: rim.lo + su, hi: rim.hi + su, gaps: gaps as [number, number][], ends: rim.ways.map((w) => w && plan(w)) as TrimSide['ends'] }];
        // 귀에서 다른 벽과 함께 맞추지 않는 끝: 이 벽에 적은 옆벽까지
        ([['left', left, rim.lo, 0], ['right', right, rim.hi, 1]] as const).forEach(([side, l, at, k]) => {
          const end = rim.ends[k];
          if (!l || l[0] === null || l[1] === null || end === null || Math.abs(at - (k ? units[unit]!.rim?.hi ?? box.u1 : units[unit]!.rim?.lo ?? box.u0)) > 0.5) return;
          const own = bends?.[side] ?? ([[q.v0, l[0]], [end, l[1]]] as P2[]);
          sides.push({ u: [...lw.n] as V3, n: k ? ([...lw.u] as V3) : back(lw.u), at: k ? at + su : 0 - (at + su), lo: q.v0 + sv, hi: end + sv, gaps: own.map(([v, by]): [number, number] => [v + sv, by]), ends: [null, null] });
        });
        out.set(p.i, sides);
      }
    }
    return out;
  }
  /** 628차: 맞춰 본 벽에 다시 맞춘다(다른 고침과 차례로). 열었으면 true */
  async redo(): Promise<boolean> {
    this.opened = true;
    this.again();
    if (!this.world) void this.run();
    await this.last.settled();
    const { listed } = this;
    if (!listed.length) { if (this.world) { this.failed = ['이 가구가 놓인 벽을 재지 않음']; this.draw(); } return false; }
    if (!listed.includes(this.at)) { this.at = listed[0]!; this.bad.clear(); }
    return this.build(false, true);
  }
  /** 628차: 맞춘 가구에 하지 못한 것(뚫지 못한 구멍, 따내지 못한 판, 깎을 선을 넣지 못한 상판) */
  lost(): Mixed[] {
    return [
      ...this.stops.map(({ say, why }) => mix`${F(uiText('뚫지 못한 구멍'))}: ${put(say)} · ${F(uiText(STOPS[why]))}`),
      ...this.whole.map((x) => mix`${F(uiText('기둥만큼 따내지 못한 판'))}: ${put(this.uncutText(x))}`),
      ...(this.uncut ? [['깎을 선을 넣지 못한 상판: 벽 쪽 변에 구멍이나 깎은 데가 있음'] as Mixed] : []),
    ];
  }
  private uncutText({ say, why }: FitView['whole'][number]): Mixed {
    return mix`${put(say)} · ${F(uiText(why === 'edge' ? '판이 둘로 갈라지거나 통째로 덮임' : STOPS[why]))}`;
  }
  /** gather: 여는 대신 「여러 현장 함께 재단」에 더한다. 열었으면 true. linked: 차례로 짓는 중이라 다른 고침을 다시 부르지 않는다 */
  private async build(gather = false, linked = false): Promise<boolean> {
    if (this.busy) return false;
    if (!linked) this.keepWall();
    const { targets } = this;
    if (!this.able(targets)) { this.failed = this.reasons(targets); this.refresh(); return false; }
    const { ask, holes, notches } = this.ask(targets);
    if (!ask.adds.length && !ask.cuts.length && !ask.trims?.length && !ask.notches?.length) { this.said = ['더할 필러도 뚫을 구멍도 없습니다.']; this.draw(); return false; }
    if (!linked && this.host.chain?.(gather)) return false;
    let ok = false;
    const turn = ++this.turn;
    const alive = (): boolean => turn === this.turn;
    [this.busy, this.failed, this.stops, this.uncut, this.whole] = [true, [], [], 0, []];
    this.draw();
    try {
      const got = await this.host.make(ask, (f) => { const bar = this.body?.querySelector('progress'); if (bar && alive()) bar.value = f; });
      if (!alive()) return false;
      this.busy = false;
      if ('why' in got) this.failed = got.why;
      else {
        this.stops = (got.fitted?.stops ?? []).map(({ cut, why }) => ({ say: holes[cut]!, why }));
        this.uncut = got.fitted?.kept?.length ?? 0;
        this.whole = (got.fitted?.whole ?? []).map(({ notch, why }) => ({ say: notches[notch]!, why }));
        const name = joinMixed([[F(baseName(this.d.name).replace(/\.[^./\\]+$/, ''))], [F(this.kept.walls.find((x) => x.key === this.here!.key)?.name || uiText('현장 벽에 맞춤'))]]);
        if (gather) {
          const why = await this.host.gather(got, mixText(name), JSON.stringify(ask), ask);
          if (!alive()) return false;
          if (why) this.failed = why;
          else this.said = ['「여러 현장 함께 재단」에 더했습니다'];
        } else { this.host.open(got, mixText(name), JSON.stringify(ask), ask); ok = true; }
      }
    } catch (e) {
      console.error(e);
      if (!alive()) return false;
      [this.busy, this.failed] = [false, ['가구를 짓지 못했습니다.']];
    }
    this.draw();
    // 문을 열어 보던 셈을 짓느라 끊었으면 다시 한다
    if (!this.touches) void this.doors();
    return ok;
  }
  /** 628차: 맞춰 본 벽을 기억한다. 629차: 함께 맞추는 벽에 더한다 */
  private keepWall(): void {
    const { key } = this.here!;
    if (this.kept.on?.includes(key) || !measured(this.site)) return;
    this.turn_(key, true);
    const l = { ...structuredClone(this.kept), walls: this.kept.walls.filter((x) => measured(x.site) || x.name) };
    void this.keep.remember(() => ({ fit: l }));
  }
  /** 그 벽들이 모두 놓였나 */
  private able(targets: readonly number[]): boolean {
    return targets.length > 0 && this.each(targets, () => this.report().dx !== null).every((x) => x);
  }
  /** 놓지 못한 벽과 까닭 */
  private reasons(targets: readonly number[]): Mixed {
    const all = this.each(targets, (k): Mixed[] => (this.report().dx !== null ? [] : this.joint ? this.apart() : [mix`${put(this.wallName(k))}: ${F(uiText('재지 않은 값이 있어 가구의 자리를 정하지 못했습니다.'))}`])).flat();
    return joinMixed([...new Map(all.map((m) => [mixText(m), m])).values()], ' ');
  }
  /** 함께 맞추는 벽의 목록을 고친다. 630차: 여기에 없는 벽(크기를 바꾸기 전의 다른 가구의 것)은 그대로 둔다 */
  private turn_(key: string, on: boolean): void {
    const { kept, world } = this;
    const here = new Set(world!.walls.map((x) => x.key));
    kept.on = [...(kept.on ?? []).filter((k) => !here.has(k)), ...world!.walls.flatMap((x) => ((x.key === key ? on : kept.on?.includes(x.key)) ? [x.key] : []))];
    if (!kept.on.length) delete kept.on;
  }
  /** 함께 맞추는 벽에 더하거나 뺀다 */
  private takeWall(k: number, on: boolean): void {
    const { key } = this.world!.walls[k]!;
    this.turn_(key, on);
    this.edit(`wall-${k}`);
  }

  // ───────────────────────── 화면 ─────────────────────────

  render(host: HTMLElement): void {
    if (!this.list) return;
    this.body = h('div', { class: 'nest fit' });
    host.append(groupSection('현장 벽에 맞추기', this.body));
    this.draw();
  }
  private land(key: string): void {
    const to = [...(this.body?.querySelectorAll<HTMLElement>('[data-fit]') ?? [])].find((x) => x.dataset.fit === key);
    to?.focus({ preventScroll: true });
    if (to) queueMicrotask(() => to.scrollIntoView?.({ block: 'nearest' }));
  }
  private button(key: string, name: string, run: () => void, off = false, label?: string): HTMLButtonElement {
    const b = h('button', { class: 'mini-btn', type: 'button', 'data-fit': key, disabled: off || this.busy, ...(label ? { 'aria-label': label, 'data-i18n-keep': 'aria-label' } : {}) }, name);
    b.addEventListener('click', run);
    return b;
  }
  private field(name: string, x: HTMLElement): HTMLElement {
    return h('label', { class: 'nest-field' }, h('span', {}, name), x);
  }
  /** 길이의 칸: 이름 뒤에 단위 */
  private long(name: string, x: HTMLElement): HTMLElement {
    return h('label', { class: 'nest-field' }, h('span', SKIP, `${uiText(name)}(${plainUnit(this.d.units).name})`), x);
  }
  private select(key: string, options: readonly (readonly [string, Mixed])[], value: string, set: (v: string) => void, label?: string): HTMLSelectElement {
    const x = h('select', { class: 'nest-input', 'data-fit': key, disabled: this.busy, ...SKIP, ...(label ? { 'aria-label': label, 'data-i18n-keep': 'aria-label' } : {}) }, ...options.map(([v, m]) => h('option', { value: v }, mixText(m))));
    x.value = value;
    x.addEventListener('change', () => set(x.value));
    return x;
  }
  /** 길이의 칸. 비우면 재지 않은 것이다. minus: 음수도 받는다 */
  private input(key: string, value: N, set: (v: N) => void, label: string, o: { minus?: boolean; need?: boolean } = {}): HTMLInputElement {
    const bad = this.bad.get(key);
    const { per, name: unit } = plainUnit(this.d.units);
    const x = h('input', { type: 'text', class: 'nest-input', 'data-fit': key, autocomplete: 'off', autocapitalize: 'off', autocorrect: 'off', spellcheck: 'false', maxlength: '40', inputmode: o.minus ? 'text' : 'decimal', 'aria-label': label, 'data-i18n-keep': 'aria-label', ...(bad === undefined ? {} : { 'aria-invalid': 'true', 'aria-describedby': 'fit-error' }) });
    // 친 값이 그대로 보이게 답보다 한 자리 더(0.01 mm · 1/16″ = 0.0625)
    const show = (v: N): string => (v === null ? '' : num(v / per, 2 + Math.ceil(Math.log10(per)), this.comma));
    x.value = bad ?? show(value);
    x.disabled = this.busy;
    x.addEventListener('change', () => {
      const s = x.value.normalize('NFKC').trim();
      const less = o.minus && /^[-\u2212]/.test(s);
      const own = less ? s.slice(1).trim() : s;
      const v = own ? nestLength('kerf', this.inch || !/^[\d.,\s]+$/.test(own) ? own : `${own} ${unit}`, this.inch ? 'in' : 'mm', this.comma) : null;
      this.bad.delete(key);
      const wrong = (own && v === null) || (o.need && v === null) || (less && !own);
      if (wrong) {
        this.bad.set(key, x.value);
        x.setAttribute('aria-invalid', 'true');
        x.setAttribute('aria-describedby', 'fit-error');
        return this.refresh();
      }
      for (const a of ['aria-invalid', 'aria-describedby']) x.removeAttribute(a);
      const now = v === null ? null : less ? 0 - v : v;
      set(now);
      x.value = show(now);
      this.typed();
    });
    return x;
  }
  private fold(id: string, title: Mixed, open: boolean, ...kids: (HTMLElement | null)[]): HTMLElement {
    const head = h('summary', { 'data-fit': `fold-${id}`, ...SKIP }, ...mixNodes(title));
    this.live?.heads.set(id, head);
    const el = h('details', { class: 'nest-turns', open: this.folds[id] ?? open }, head, ...kids);
    el.addEventListener('toggle', () => { this.folds[id] = el.open; });
    return el;
  }
  private draw(): void {
    const { body } = this;
    if (!body || !this.list) return;
    const old = document.activeElement as HTMLElement | null;
    const at = body.contains(old) ? old!.dataset.fit : undefined;
    const about = hint('현장에서 잰 벽을 넣으면 가구가 들어가는지, 필러와 걸레받이를 어떤 모양으로 자를지 셈합니다. 비운 칸은 곧은 것이 아니라 재지 않은 것으로 봅니다. 모형 파일은 고치지 않습니다.');
    const { world, here, failed } = this;
    if (!world) return body.replaceChildren(about, failed.length ? h('p', { class: 'nest-error', role: 'alert', ...SKIP }, ...mixNodes(failed)) : h('p', { class: 'cmp-status', role: 'status' }, '놓을 자리를 재는 중…'));
    if (!here) return body.replaceChildren(about, hint('벽에 등을 댄 가구가 없습니다. 「설치도」의 「무엇으로 볼지」에서 벽을 고르거나, 「치수 도면」에서 가구의 앞을 고치세요.'));
    const { site, kept } = this;
    const mine = kept.walls.find((x) => x.key === here.key)!;
    const sites = loadSites(safeStorage());
    const name = h('input', { type: 'text', class: 'nest-input', 'data-fit': 'name', maxlength: String(NAME), autocomplete: 'off', spellcheck: 'false' });
    name.value = mine.name;
    name.addEventListener('change', () => { mine.name = name.value.trim(); this.typed(); });
    const walls: [string, Mixed][] = world.walls.map((x, k) => [String(k), joinMixed([mix`벽 ${F(letterOf(x.wall))}`, this.who(x.units.flatMap((u) => (u.slab || u.guest ? [] : [u.key])))])]);
    const { rules } = kept;
    const lots = this.lots;
    const mat = this.select('mat', lots.map((x, k) => [String(k), joinMixed([[`두께 ${this.len(x.thick)}`], x.mat ? [nameText(x.mat)] : ['재질 없음']])] as const), String(Math.max(0, lots.findIndex((x) => x.mark === kept.mat && (!kept.thick || Math.abs(x.thick - kept.thick) < 0.05)))), (v) => { const x = lots[Number(v)]!; [kept.mat, kept.thick] = [x.mark, x.thick]; this.edit('mat'); });
    const forget = this.button('forget', '기억에서 지우기', () => { saveSites(safeStorage(), loadSites(safeStorage()).filter((x) => x.name !== mine.name)); this.said = mix`${F(mine.name)}: 지웠습니다`; this.draw(); this.land('remember'); });
    const many = world.walls.length > 1;
    const needs = [this.button('open', many ? '맞춘 가구로 보기' : '이 벽에 맞춘 가구로 보기', () => void this.build()), this.button('gather', '여러 현장 함께 재단에 더하기', () => void this.build(true)), this.button('print', '잰 벽의 설치도 인쇄', () => this.print()), this.button('dxf', 'DXF 저장', () => void this.dxf())];
    const live = (this.live = { walls: [], together: many ? h('div', { class: 'fit-together', ...SKIP }) : null,
      answer: h('div', {}), touch: h('div', {}), pics: h('div', { class: 'put-pics fit-pics', ...SKIP }), needs, forget, heads: new Map<string, HTMLElement>(),
      error: h('p', { class: 'nest-error', id: 'fit-error', role: 'alert', hidden: true, ...SKIP }),
      said: h('p', { class: 'cmp-status fit-said', role: 'status', ...SKIP }),
    });
    const note = this.host.note?.() ?? [];
    body.replaceChildren(
      about,
      ...(note.length ? [h('p', { class: 'hint', ...SKIP }, ...mixNodes(note))] : []),
      ...(many ? this.wallList() : []),
      h('div', { class: 'nest-fields' },
        ...(many ? [this.field('맞출 벽', this.select('wall', walls, String(world.walls.indexOf(here)), (v) => { this.at = Number(v); this.bad.clear(); this.edit('wall'); }))] : []),
        this.field('잰 벽의 이름', name),
        ...(sites.length ? [this.field('기억한 벽 쓰기', this.select('recall', [['', ['고르세요']], ...sites.map((x, k): [string, Mixed] => [String(k), [F(x.name)]])], '', (v) => { const x = sites[Number(v)]; if (!v || !x) return; [mine.name, mine.site] = [x.name, structuredClone(x.site)]; this.bad.clear(); this.edit('recall', mix`${F(x.name)}: 불러왔습니다`); }))] : [])),
      h('div', { class: 'file-acts' },
        this.button('remember', '이 이름으로 기억하기', () => this.remember()),
        forget,
        this.button('export', '잰 값 저장', () => this.save()),
        this.button('import', '잰 값 열기…', () => pickSkp(this.body!.querySelector<HTMLElement>('[data-fit="import"]')!, (f) => void this.load(f), '.json,application/json')),
        this.button('blank', '재는 종이 인쇄', () => this.blank())),
      ...TABLES.map((t) => this.table(t, site)),
      this.corners(site),
      this.things(site),
      live.error,
      h('h4', { class: 'nest-head' }, '필러와 놓는 법'),
      h('div', { class: 'nest-fields' },
        ...RULES.map(([k, label]) => this.long(label, this.input(dash('rule', k), rules[k], (v) => { rules[k] = v!; }, uiText(label), { need: true }))),
        this.field('놓는 자리', this.select('place', [['mid', ['두 끝의 틈을 같게']], ['left', ['왼쪽에 붙여']], ['right', ['오른쪽에 붙여']]], rules.place, (v) => { rules.place = v as FitRules['place']; this.edit('place'); })),
        ...(lots.length ? [this.field('필러의 판', mat)] : [])),
      ...TAKES.map(([k, label]) => { const x = h('input', { type: 'checkbox', 'data-fit': dash('take', k) }); [x.checked, x.disabled] = [rules[k] ?? true, this.busy]; x.addEventListener('change', () => { rules[k] = x.checked; if (k !== 'trim') return this.edit(dash('take', k)); this.remind([]); this.regather(dash('take', k)); }); return h('label', { class: 'prow opt' }, x, h('span', { class: 'name' }, label)); }),
      ...this.topList(),
      live.answer,
      live.touch,
      live.pics,
      h('div', { class: 'file-acts' }, ...needs, this.button('csv', 'CSV 받기', () => this.csv())),
      live.said,
      this.busy ? h('progress', { max: 1, 'aria-label': '필러를 더해 짓는 중…', style: 'width:100%' }) : '',
      hint(`잰 데에서 ${this.len(REACH)}까지는 곧게 이어 보고, 그 밖은 모르는 것으로 봅니다. 가구는 가장 높은 바닥에 수평으로, 뒤벽이 가장 나온 데에 닿게 놓습니다. 필러는 가구의 앞면에 맞춰 자릅니다.`),
    );
    this.refresh();
    if (at !== undefined && document.activeElement !== old) this.land(at);
  }
  /** 629차: 함께 맞추는 벽의 목록: 저마다 고치고 더하고 뺀다. 나란히 놓을 벽과 귀의 장은 둘 넘게 만날 때 고른다 */
  private wallList(): HTMLElement[] {
    const { world, kept } = this;
    const listed = this.listed;
    const all = world!.walls;
    const at = all.indexOf(this.here!);
    const btn = (label: string, k: number, run: () => void, key: string): HTMLButtonElement => this.button(key, label, run, false, mixText(mix`${put(this.wallName(k))}: ${put([label])}`));
    const rooms = this.together().filter((x) => x.room.own.length > 1);
    const near = rooms.flatMap((x) => x.room.own.map((i) => x.walls[i]!));
    const corners = world!.corners.filter((c) => c.walls.every((key) => listed.some((k) => all[k]!.key === key)));
    const name = (key: string): Mixed => this.wallName(all.findIndex((x) => x.key === key));
    return [
      h('div', { class: 'deeds fit-walls' },
        h('h4', { class: 'nest-head' }, '맞추는 벽'),
        h('ol', {}, ...all.map((x, k) => { const on = listed.includes(k); const state = h('small', {}); const take = on ? btn('빼기', k, () => this.takeWall(k, false), `wall-${k}`) : btn('더하기', k, () => this.takeWall(k, true), `wall-${k}`); this.live!.walls.push({ k, state, take }); return h('li', k === at ? { 'aria-current': 'true' } : {},
          h('span', { class: 'deed-name', ...SKIP }, ...mixNodes(joinMixed([this.wallName(k), this.who(x.units.flatMap((u) => (u.slab || u.guest ? [] : [u.key])))]))),
          state,
          btn('고치기', k, () => { this.at = k; this.bad.clear(); this.edit(`edit-${k}`); }, `edit-${k}`),
          take); })),
        this.live!.together!),
      ...(near.length || corners.length ? [h('div', { class: 'nest-fields' },
        ...(near.length ? [this.field('가구를 나란히 놓을 벽', this.select('base', [['', ['앱이 고름']], ...near.map((k): [string, Mixed] => [all[k]!.key, this.wallName(k)])], kept.base ?? '', (v) => { if (v) kept.base = v; else delete kept.base; this.edit('base'); }))] : []),
        ...corners.map((c, i) => { const who = joinMixed([['귀의 장'], this.who([c.key])]); return h('label', { class: 'nest-field' }, h('span', SKIP, ...mixNodes(who)), this.select(`corner-${i}`, c.walls.map((key): [string, Mixed] => [key, name(key)]), c.on, (v) => { kept.corners = [...(kept.corners ?? []).filter(([k]) => k !== c.key), [c.key, v]]; this.remind([]); this.regather(`corner-${i}`); }, mixText(who))); }))] : []),
      hint(`귀에서 만나는 벽들에는 가구를 그린 모양 그대로 한 번에 놓고, 벽마다의 필러와 상판의 깎을 선을 셈합니다. 어느 벽부터 넣어도 답이 같습니다. 귀의 각은 한 벽에만 적어도 되고, 두 벽에 적은 것이 ${fmtNum(AGREE, 1)}°까지 다르면 그 가운데로 봅니다.`),
    ];
  }
  /** 630차: 이 벽의 가구의 묶음에 든 상판들: 저마다 벽까지 깎을지 고르고, 깎지 못하면 까닭을 말한다 */
  private topList(): HTMLElement[] {
    const { kept } = this;
    const l = this.innerTops();
    return l.length ? [h('fieldset', { class: 'nest-lot' }, h('legend', {}, '가구의 묶음에 든 상판'), ...l.map((x) => {
      const name = joinMixed([this.who([x.unit]), this.part(x.i), ...(x.why ? [[TOPS[x.why]] as Mixed] : [])]);
      if (!x.can) return h('p', { class: 'hint', ...SKIP }, ...mixNodes(name));
      const key = dash('top', x.id);
      const box = h('input', { type: 'checkbox', 'data-fit': key });
      [box.checked, box.disabled] = [x.on, this.busy];
      box.addEventListener('change', () => { kept.tops = [...(kept.tops ?? []).filter(([id]) => id !== x.id), [x.id, box.checked]]; this.remind([]); this.regather(key); });
      return h('label', { class: 'prow opt' }, box, h('span', { class: 'name', ...SKIP }, ...mixNodes(name)));
    }), hint('고른 것은 가구에서 떼어 따로 놓은 상판처럼 벽까지 넓히고 깎습니다. 고르지 않은 것은 그대로 둡니다.'))] : [];
  }
  private innerTops(): InnerTop[] {
    const { world, here } = this;
    return world!.tops.filter((x) => here!.units.some((u) => u.key === x.unit && !u.guest));
  }
  /** 귀의 장의 벽을 바꿨다: 벽마다의 가구를 다시 모은다. 잰 값과 보던 벽은 그대로다 */
  private regather(land: string): void {
    const g = this.gather(this.world!.from);
    let x = g.next();
    while (!x.done) x = g.next();
    [this.world, this.placed] = [x.value, null];
    this.draw();
    this.land(land);
    void this.doors();
  }
  /** 함께 놓은 것에서 알 것이나 놓지 못한 까닭 */
  private apartText(): HTMLElement[] {
    const rooms = this.together().filter((x) => x.room.own.length > 1);
    return rooms.flatMap((x) => this.each([x.walls[x.room.own[0]!]!], () => [
      ...this.apart().map((m) => h('p', { class: 'nest-error' }, ...mixNodes(m))),
      ...(this.joints().length ? [h('ul', { class: 'nest-lots' }, ...this.joints().map(({ name, text: t }) => h('li', {}, ...mixNodes(mix`${put(name)}: ${put(t)}`))))] : []),
    ])[0]!);
  }
  /** 칸은 그대로 두고 답과 까닭, 접는 묶음의 머리만 */
  private refresh(): void {
    const { live, failed } = this;
    if (!live || !this.here) return;
    const { site } = this;
    const r = this.report();
    const wrong = this.bad.size > 0;
    live.answer.replaceChildren(...this.answer(r));
    live.touch.replaceChildren(...this.touching());
    this.paint(live.pics, r);
    live.error.hidden = !wrong && !failed.length;
    live.error.replaceChildren(...mixNodes(wrong ? ['길이를 읽지 못했습니다. 재지 않았으면 비워 두세요.'] : failed));
    live.said.replaceChildren(...mixNodes(this.busy ? ['필러를 더해 짓는 중…'] : this.said));
    const able = this.able(this.targets);
    for (const b of live.needs) b.disabled = this.busy || !able;
    live.together?.replaceChildren(...this.apartText());
    for (const { k, state, take } of live.walls) {
      const on = this.listed.includes(k);
      const has = this.kept.walls.some((x) => x.key === this.world!.walls[k]!.key && measured(x.site));
      state.textContent = on ? '함께 맞춤' : has ? '맞추지 않음' : '재지 않음';
      take.disabled = this.busy || (!on && !has);
    }
    const mine = this.kept.walls.find((x) => x.key === this.here!.key)!;
    live.forget.disabled = this.busy || !loadSites(safeStorage()).some((x) => x.name === mine.name);
    for (const t of TABLES) live.heads.get(t)?.replaceChildren(...mixNodes(this.tableHead(t, site)));
    live.heads.get('corners')?.replaceChildren(...mixNodes(this.cornerHead(site)));
  }
  private tableHead(t: Table, site: Site): Mixed {
    const filled = rowsOf(site, t).filter((x) => COLS[t].slice(1).some(([k]) => x[k] !== null)).length;
    return joinMixed([[TITLES[t]], filled ? [`잰 데 ${fmtCount(filled)}곳`] : ['재지 않음']]);
  }
  private cornerHead(site: Site): Mixed {
    const known = site.corners.filter((c) => (c.a !== null && c.b !== null && c.c !== null) || (c.deep !== null && c.by !== null)).length;
    return joinMixed([['두 귀의 직각'], known ? [`잰 데 ${fmtCount(known)}곳`] : ['재지 않음']]);
  }
  /** 잰 값의 표 하나 */
  private table(t: Table, site: Site): HTMLElement {
    const l = rowsOf(site, t);
    const { name: unit } = plainUnit(this.d.units);
    const cols = COLS[t];
    const cell = (x: Record<string, N>, i: number, [k, label]: readonly [string, string]): HTMLElement => h('td', {}, this.input(dash(t, i, k), x[k]!, (v) => { x[k] = v; }, mixText(mix`${F(uiText(TITLES[t]))} ${F(fmtCount(i + 1))}: ${put([label])}`), { minus: k === 'out' }));
    return this.fold(t, this.tableHead(t, site), t === 'widths',
      hint(HOW[t]),
      h('div', { class: 'sets-table fit-table' }, h('table', {}, h('thead', {}, h('tr', {}, ...cols.map(([, label]) => h('th', { scope: 'col' }, h('span', {}, label), ' ', h('small', SKIP, unit))), h('th', { scope: 'col' }, ''))), h('tbody', {}, ...l.map((x, i) => h('tr', {}, ...cols.map((c) => cell(x, i, c)), h('td', {}, this.button(`${t}-${i}-del`, '빼기', () => { l.splice(i, 1); this.dropBad(t); this.edit(`${t}-add`); }, false, mixText(mix`${F(uiText(TITLES[t]))} ${F(fmtCount(i + 1))}: ${put(['빼기'])}`)))))))),
      h('div', { class: 'file-acts' }, this.button(`${t}-add`, '줄 더하기', () => { const own = rowsOf(site, t, true); own.push(Object.fromEntries(cols.map(([k]) => [k, null]))); this.edit(dash(t, own.length - 1, cols[0]![0])); })));
  }
  private dropBad(t: string): void {
    for (const k of [...this.bad.keys()]) if (k.startsWith(`${t}-`)) this.bad.delete(k);
  }
  private corners(site: Site): HTMLElement {
    return this.fold('corners', this.cornerHead(site), false,
      hint('귀에서 뒤벽과 옆벽을 따라 한 점씩 표시하고 두 점 사이의 대각선을 잽니다. 또는 벽에서 얼마 앞에서 직각보다 얼마나 벌어졌는지 적습니다(좁아졌으면 앞에 −). 옆벽의 길이를 넣으면 문이 벽에 닿는지도 봅니다.'),
      ...site.corners.map((c, k) => h('fieldset', { class: 'nest-lot' }, h('legend', {}, k ? '오른쪽 귀' : '왼쪽 귀'), h('div', { class: 'nest-fields' }, ...CORNER.map(([f, label]) => this.long(label, this.input(dash('corner', k, f), c[f], (v) => { c[f] = v; }, mixText(mix`${put([k ? '오른쪽 귀' : '왼쪽 귀'])}: ${put([label])}`), { minus: f === 'by' })))))),
    );
  }
  private things(site: Site): HTMLElement {
    const l = site.things;
    return this.fold('things', l.length ? joinMixed([['기둥과 콘센트, 배관'], [`${fmtCount(l.length)}개`]]) : ['기둥과 콘센트, 배관'], false,
      hint('튀어나온 것은 가구와 겹치는지 보고, 콘센트와 환풍구, 배관은 뒤판이나 옆판에 구멍을 냅니다. 배관은 지름만 넣습니다. 뒤벽의 것은 그 높이의 왼쪽 벽에서, 옆벽의 것은 뒤 귀에서 잽니다.'),
      ...l.map((t, i) => h('fieldset', { class: 'nest-lot' }, h('legend', SKIP, ...mixNodes(this.thing(i))),
        h('div', { class: 'nest-fields' },
          this.field('무엇', this.select(`thing-${i}-kind`, (Object.keys(THINGS) as ThingKind[]).map((k) => [k, [THINGS[k]]] as const), t.kind, (v) => { t.kind = v as ThingKind; this.edit(`thing-${i}-kind`); })),
          this.field('어느 벽', this.select(`thing-${i}-on`, (Object.keys(SIDES) as Side[]).map((k) => [k, [SIDES[k]]] as const), t.on, (v) => { t.on = v as Side; this.edit(`thing-${i}-on`); })),
          ...THING.filter(([k]) => (k !== 'd' || t.kind === 'post') && (k !== 'h' || t.kind !== 'pipe')).map(([k, label]) => this.long(label, this.input(dash('thing', i, k), t[k], (v) => { t[k] = v; }, mixText(mix`${put(this.thing(i))}: ${put([label])}`))))),
        h('div', { class: 'file-acts' }, this.button(`thing-${i}-del`, '빼기', () => { l.splice(i, 1); this.dropBad('thing'); this.edit('thing-add'); }, false, mixText(mix`${put(this.thing(i))}: ${put(['빼기'])}`))))),
      h('div', { class: 'file-acts' }, this.button('thing-add', '하나 더하기', () => { l.push({ kind: 'outlet', on: 'back', x: null, z: null, w: null, h: null, d: null }); this.edit(`thing-${l.length - 1}-kind`); })),
    );
  }
  /** 열어 본 문과 서랍. 셈이 늦게 끝나므로 따로 채운다 */
  private touching(): HTMLElement[] {
    const { touches } = this;
    if (!touches || this.report().dx === null) return [];
    const rooms = this.rooms.length ? [h('h4', { class: 'nest-head' }, '귀에서 문과 서랍이 열리는 데 드는 폭'), h('ul', { class: 'nest-lots fit-rooms', ...SKIP }, ...this.rooms.map((x) => h('li', x.need > x.gap + 0.05 ? { class: 'fit-no' } : {}, ...mixNodes(this.roomText(x)))))] : [];
    if (!touches.length) return [...rooms, hint('문과 서랍은 90°까지 열거나 다 빼도 벽과 필러에 닿지 않습니다.')];
    return [...rooms, h('h4', { class: 'nest-head' }, '벽이나 필러에 닿는 문과 서랍'), h('ul', { class: 'nest-lots fit-touch', ...SKIP }, ...touches.map((t) => h('li', {}, ...mixNodes(mix`${put(this.units([t.unit]))} · ${put(t.name)}: ${put(t.text)}`))))];
  }
  private roomText(x: Room): Mixed {
    return mix`${F(uiText(STRIPS[x.kind]))}(${put(this.units([x.unit]))}): ${put(x.text)}`;
  }
  /** 셈한 답 */
  private answer(r: FitReport): HTMLElement[] {
    const { here, site } = this;
    const { units, held, guests } = here!;
    const list = (cls: string, l: readonly Mixed[]): HTMLElement => h('ul', { class: `nest-lots ${cls}`, ...SKIP }, ...l.map((m) => h('li', {}, ...mixNodes(m))));
    // 함께 맞추는 벽의 것은 위의 목록에 있다
    const lines = this.lines(r).filter((x) => x.title !== '함께 맞추는 벽');
    const { posed, joint } = this;
    const fits = (posed ? r.dx !== null : r.slack !== null) && !r.shorts.length;
    const sum: Mixed = r.shorts.length ? ['들어가지 않습니다.'] : posed ? ['함께 맞추는 벽들 안에 들어갑니다.'] : fits ? [`들어갑니다. 두 끝의 가장 좁은 틈을 더하면 ${this.len(r.slack!)}입니다.`] : joint ? ['함께 맞추지 못했습니다. 까닭은 「맞추는 벽」에 있습니다.'] : ['들어가는지 아직 알 수 없습니다.'];
    const lacks = r.lacks.map((k): Mixed => [LACKS[k]]);
    const long = site.corners.some((c) => c.long === null);
    return [
      h('h4', { class: 'nest-head' }, '셈한 답'),
      h('p', { class: `cmp-status fit-sum${r.shorts.length ? ' fit-no' : ''}`, role: 'status', ...SKIP }, ...mixNodes(sum)),
      ...(r.shorts.length ? [list('fit-shorts', [...r.shorts.map((s) => this.shortText(s)), ...this.advice(r)])] : this.advice(r).length ? [list('fit-advice', this.advice(r))] : []),
      ...(r.slack === null && r.spare.some((x) => x.by !== null) ? [list('fit-spare', r.spare.flatMap((x): Mixed[] => (x.by === null ? [] : [[x.by < 0 ? `높이 ${this.len(x.z)}에서 폭이 ${this.len(0 - x.by)} 모자람` : `높이 ${this.len(x.z)}에서 폭이 ${this.len(x.by)} 남음`]])))] : []),
      ...lines.flatMap(({ title, rows }) => (rows.length ? [h('h4', { class: 'nest-head' }, title), list('', rows.map(({ name, text: t }) => mix`${put(name)}: ${put(t)}`))] : [])),
      ...(this.stops.length ? [h('h4', { class: 'nest-head' }, '뚫지 못한 구멍'), list('fit-stops', this.stops.map(({ say, why }) => mix`${put(say)} · ${F(uiText(STOPS[why]))}`))] : []),
      ...(this.whole.length ? [h('h4', { class: 'nest-head' }, '기둥만큼 따내지 못한 판'), list('fit-stops', this.whole.map((x) => this.uncutText(x)))] : []),
      ...(this.uncut ? [hint('상판의 벽 쪽 변에 구멍이나 깎은 데가 있어 깎을 선을 판에 넣지 못했습니다. 위에 적은 대로 깎으세요.')] : []),
      ...(lacks.length || held || guests || (long && r.dx !== null) || r.astray.length ? [this.fold('lacks', ['재지 않아 모르는 것'], !fits, list('fit-lacks', [
        ...lacks,
        ...r.astray.map(({ thing, why }): Mixed => mix`${put(this.thing(thing))}: ${put([why === 'none' ? (site.things[thing]!.on !== 'back' && this.posed?.joined[site.things[thing]!.on === 'left' ? 0 : 1] ? '이 벽의 가구에는 걸리지 않습니다. 옆 벽의 가구 뒤에 있으면 그 벽에 뒤벽의 것으로 적으세요.' : '앞에 가구가 없어 구멍을 내지 않습니다.') : '자리와 크기를 모두 넣지 않았거나 그 높이의 벽을 몰라 보지 못했습니다.'])}`),
        ...(long && r.dx !== null ? [['옆벽의 길이를 재지 않은 쪽은 문이 벽에 닿는지 보지 않았습니다.']] : []),
        ...(r.dx !== null && !([0, 1] as const).every((k) => (site.beside?.[k] ?? []).filter((x) => x.x !== null && x.out !== null).length > 1) ? [['옆벽의 배부름을 재지 않은 쪽은 귀에서 앞까지 곧은 벽으로 보았습니다.']] : []),
        ...(guests ? [['귀에서 옆 벽의 가구와 만나는 쪽은 그 가구의 앞면까지를 필러로 봅니다. 두 가구의 사이는 모형 그대로입니다.']] : []),
        ...(held ? [[`어느 가구에도 들지 않고 옆에 붙인 판 ${fmtCount(held)}개는 폭에 넣지 않았습니다.`]] : []),
      ]))] : []),
      ...(units.some((x) => x.kicked) && this.kept.rules.kick ? [hint('모형에 이미 걸레받이가 있는 가구에는 더하지 않습니다. 자리마다의 높이는 다리의 높이를 보세요.')] : []),
    ];
  }
  /** 표와 종이, CSV가 함께 쓰는 줄들 */
  private lines(r: FitReport): { title: string; rows: { name: Mixed; text: Mixed }[] }[] {
    const legs = ['뒤 왼쪽', '뒤 오른쪽', '앞 왼쪽', '앞 오른쪽'];
    const known = (v: N): string => (v === null ? uiText('재지 않음') : v < -0.05 ? uiText(`${this.len(0 - v)} 넘침`) : this.len(v));
    return [
      { title: '함께 맞추는 벽', rows: this.joints() },
      { title: '필러와 걸레받이의 네 변', rows: r.strips.map((s) => ({ name: this.stripName(s), text: this.stripText(s) })) },
      { title: '다리의 높이', rows: r.legs.flatMap(({ unit, at }) => (at.some((v) => v !== null) ? [{ name: this.units([unit]), text: joinMixed(at.map((v, k): Mixed => mix`${F(uiText(legs[k]!))} ${F(known(v))}`)) }] : [])) },
      { title: '상판의 벽 쪽 깎을 선', rows: r.tops.flatMap(({ unit, back, left, right, bends }) => {
        if (!back) return [];
        const most = back.reduce((m, b) => Math.max(m, b.gap), 0);
        const from = back[0]!.x;
        const cuts = back.map((b) => `${this.n(b.x - from)} → ${this.n(most - b.gap)}`).join(', ');
        return [{ name: this.units([unit]), text: joinMixed([
          most > 0.05 ? mix`뒤 변을 ${this.len(most)} 넓게 켠 뒤 왼쪽 끝에서 깎을 만큼: ${F(cuts)}` : ['뒤 변을 곧게 켜도 됨'],
          ...(left ? [mix`왼쪽 벽까지 뒤 ${F(known(left[0]))}, 앞 ${F(known(left[1]))}`] : []), ...(right ? [mix`오른쪽 벽까지 뒤 ${F(known(right[0]))}, 앞 ${F(known(right[1]))}`] : []),
          ...([['left', '왼쪽 벽까지 뒤에서 앞으로'], ['right', '오른쪽 벽까지 뒤에서 앞으로']] as const).flatMap(([k, name]) => (bends?.[k] ? [mix`${F(uiText(name))}: ${F(bends[k].map(([v, gap]) => `${this.n(v - bends[k]![0]![0])} → ${this.n(gap)}`).join(', '))}`] : [])),
        ]) }];
      }) },
      { title: '기둥에서 따낼 판', rows: this.posts(r).map((x) => ({ name: this.thing(x.thing), text: this.postText(x) })) },
      { title: '콘센트와 배관의 구멍', rows: this.holes(r).map((x) => ({ name: [SIDES[x.ask.on]], text: this.holeText(x) })) },
    ];
  }
  private pictures(r: FitReport, room: readonly [number, number]): { name: Mixed; lay: Lay }[] {
    const { units } = this.here!;
    const ask = { site: this.site, walls: this.lines_(), report: r, units, names: units.map((x) => (x.key.startsWith('u') && !x.guest ? { text: x.key.slice(1), on: true } : { text: '', on: false })), room, n: this.n };
    return [{ name: ['잰 벽의 입면'], lay: frontLay(ask) }, { name: ['잰 벽의 평면'], lay: planLay(ask) }];
  }
  private paint(pics: HTMLElement, r: FitReport): void {
    try {
      pics.replaceChildren(...this.pictures(r, SCREEN).map(({ name, lay }) => h('figure', { class: 'put-pic' }, h('figcaption', {}, ...mixNodes(name)), h('div', { 'aria-hidden': 'true', html: laySvg(lay) }))));
    } catch (e) {
      console.error(e);
      pics.replaceChildren(h('p', { class: 'nest-error', role: 'alert' }, uiText('그림을 만들지 못했습니다')));
    }
  }

  // ───────────────────────── 기억과 파일 ─────────────────────────

  private remember(): void {
    const mine = this.kept.walls.find((x) => x.key === this.here!.key)!;
    if (!mine.name) { this.said = ['잰 벽의 이름을 먼저 넣으세요.']; this.draw(); return this.land('name'); }
    const rest = loadSites(safeStorage()).filter((x) => x.name !== mine.name);
    const ok = saveSites(safeStorage(), [...rest, { name: mine.name, site: structuredClone(mine.site) }]);
    this.said = ok ? mix`${F(mine.name)}: 기억했습니다` : ['적은 것을 이 브라우저에 기억하지 못했습니다. 이 창에서만 씁니다.'];
    this.draw();
    this.land('remember');
  }
  private save(): void {
    const mine = this.kept.walls.find((x) => x.key === this.here!.key)!;
    const all = [...loadSites(safeStorage()).filter((x) => x.name !== mine.name), { name: mine.name || uiText('잰 벽'), site: mine.site }];
    const name = nameOf(this.d.name, '-walls.json');
    downloadBlob(new Blob([sitesFile(all)], { type: 'application/json' }), name);
    this.said = [F(name)];
    this.draw();
    this.land('export');
  }
  private async load(file: File): Promise<void> {
    const { here } = this;
    let got: NamedSite[] | null = null;
    try {
      got = readSites(await file.text());
    } catch (e) {
      console.error(e);
    }
    if (here !== this.here || !here) return;
    if (!got) { this.said = ['잰 벽을 저장한 파일이 아닙니다.']; this.draw(); return this.land('import'); }
    const { sites, added } = joinSites(loadSites(safeStorage()), got);
    saveSites(safeStorage(), sites);
    const mine = this.kept.walls.find((x) => x.key === here.key)!;
    // 하나뿐이면 바로 쓴다. 지금 적은 것이 있으면 고르게 둔다
    if (got.length === 1 && !measured(mine.site)) [mine.name, mine.site] = [got[0]!.name, structuredClone(got[0]!.site)];
    this.bad.clear();
    this.edit('import', [`잰 벽 ${fmtCount(added.length)}개를 더했습니다`]);
  }

  // ───────────────────────── 종이와 CSV, DXF ─────────────────────────

  private get sheet(): Paper {
    const p = loadPaper(this.d.units);
    return (Object.keys(PAPER_NAMES) as Paper[]).find((x) => p.startsWith(x)) ?? 'a4';
  }
  /** next: 한 종이에 이어 적는 다음 벽의 머리 */
  private head(title: string, next = false): HTMLElement[] {
    const mine = this.kept.walls.find((x) => x.key === this.here!.key);
    const p = (m: Mixed, cls = ''): HTMLElement => h('p', cls ? { class: cls } : {}, ...mixNodes(m));
    return [h('h1', next ? { style: 'margin-top:8mm' } : {}, uiText(title)), p(joinMixed([mix`벽 ${F(letterOf(this.here!.wall))}`, this.who(this.here!.units.flatMap((u) => (u.slab || u.guest ? [] : [u.key]))), ...(mine?.name ? [[F(mine.name)]] : [])])), h('p', { class: 'draw-doc' }, ...mixNodes([F(this.d.name)]), ` · ${new Date().toLocaleDateString(document.documentElement.lang || undefined)}`)];
  }
  private print(): void {
    try {
      const { sheet: paper } = this;
      const targets = this.able(this.targets) ? this.targets : [this.at];
      const both = targets.length > 1;
      const title: Title = { job: this.furn.kept?.load?.site ?? '', who: '', file: this.d.name, units: this.d.units };
      const pages = this.each(targets, (k) => this.pictures(this.report(), slotsOf(paper, 'l', 1)[0]!.size).map((x) => ({ ...x, name: both ? joinMixed([this.wallName(k), x.name]) : x.name }))).flat().map(({ name, lay }, i) => ({ no: i + 1, name, scale: lay.scale, url: null, svg: h('div', { html: laySvg(lay) }).querySelector('svg')! }));
      const [w, tall] = PAPERS[`${paper}l`]!;
      const fold = folder(`${paper}l`);
      try {
        const li = (m: Mixed): HTMLElement => h('li', {}, ...mixNodes(m));
        const doc = h('div', { class: 'print-list print-table load-doc' }, ...this.each(targets, (k) => { const r = this.report(); return [...this.head('잰 벽에 맞춘 설치도', k !== targets[0]),
          h('ul', {}, ...(r.shorts.length ? r.shorts.map((s) => li(this.shortText(s))) : this.posed ? [li(['함께 맞추는 벽들 안에 들어갑니다.'])] : r.slack === null ? [li(['들어가는지 아직 알 수 없습니다.'])] : [li([`들어갑니다. 두 끝의 가장 좁은 틈을 더하면 ${this.len(r.slack)}입니다.`])]), ...r.lacks.map((k) => li([LACKS[k]]))),
          ...this.lines(r).flatMap(({ title: t, rows }) => (rows.length ? [h('h4', {}, uiText(t)), h('table', {}, h('tbody', {}, ...rows.map((x) => h('tr', {}, h('td', { class: 'is-name' }, ...mixNodes(x.name)), h('td', { class: 'is-name' }, ...mixNodes(x.text))))))] : [])),
          ...(this.rooms.length ? [h('h4', {}, uiText('귀에서 문과 서랍이 열리는 데 드는 폭')), h('ul', {}, ...this.rooms.map((x) => li(this.roomText(x))))] : []),
          ...(this.touches?.length ? [h('h4', {}, uiText('벽이나 필러에 닿는 문과 서랍')), h('ul', {}, ...this.touches.map((t) => li(mix`${put(this.units([t.unit]))} · ${put(t.name)}: ${put(t.text)}`)))] : [])]; }).flat());
        const front = fold.cut(doc).map((x) => h('section', { class: 'sheet-list is-l' }, x));
        const all = [...front, ...pages.map((x, i) => sheetPage({ paper, turn: 'l', per: 1, own: [x], title, page: front.length + i + 1, pages: front.length + pages.length }))];
        printPages(h('div', { class: 'print-sheet print-sheets print-puts', 'aria-hidden': 'true', ...SKIP, translate: 'no' }, h('style', {}, `@page{size:${w}mm ${tall}mm;margin:${MARGIN}mm}\n${SHEET_CSS}`), ...all));
        this.said = [`모두 ${fmtCount(all.length)}쪽`];
      } finally {
        fold.drop();
      }
      this.furn.pin();
      this.host.out();
    } catch (e) {
      console.error(e);
      this.said = ['인쇄할 쪽을 만들지 못했습니다.'];
    }
    this.draw();
    this.land('print');
  }
  /** 현장에서 적는 빈 종이: 어디를 재는지의 말과 빈 칸. 이미 넣은 값은 적어 둔다 */
  private blank(): void {
    const { site } = this;
    const { name: unit } = plainUnit(this.d.units);
    const size = loadPaper(this.d.units);
    const [w, tall] = PAPERS[size]!;
    const has = (v: N): string => (v === null ? '' : this.n(v));
    const grid = (heads: readonly string[], rows: readonly (readonly string[])[]): HTMLElement => h('table', { class: 'fit-blank' }, h('thead', {}, h('tr', {}, ...heads.map((x) => h('th', {}, x)))), h('tbody', {}, ...rows.map((l) => h('tr', {}, ...l.map((x) => h('td', {}, x))))));
    const head = (label: string): string => `${uiText(label)}(${unit})`;
    const pad = <T,>(l: readonly T[], n: number, make: () => T): T[] => [...l, ...Array.from({ length: Math.max(0, n - l.length) }, make)];
    const fold = folder(size);
    try {
      const doc = h('div', { class: 'print-list print-table load-doc' }, ...this.head('현장에서 재는 종이'),
        ...TABLES.flatMap((t) => [h('h4', {}, uiText(TITLES[t])), h('p', { class: 'draw-how' }, uiText(HOW[t])), grid(COLS[t].map(([, label]) => head(label)), pad(rowsOf(site, t), t === 'bowl' || t === 'bowr' ? 3 : 5, (): Record<string, N> => ({})).map((x) => COLS[t].map(([k]) => has(x[k] ?? null))))]),
        h('h4', {}, uiText('두 귀의 직각')), grid(['', ...CORNER.map(([, label]) => head(label))], site.corners.map((c, k) => [uiText(k ? '오른쪽 귀' : '왼쪽 귀'), ...CORNER.map(([f]) => has(c[f]))])),
        h('h4', {}, uiText('기둥과 콘센트, 배관')), grid([uiText('무엇'), uiText('어느 벽'), ...THING.map(([, label]) => head(label))], pad(site.things.map((t) => [uiText(THINGS[t.kind]), uiText(SIDES[t.on]), ...THING.map(([k]) => has(t[k]))]), 6, () => Array.from({ length: 7 }, () => ''))));
      const pages = fold.cut(doc).map((x) => h('section', { class: 'pack-page' }, x));
      printPages(h('div', { class: 'print-sheet print-pack', 'aria-hidden': 'true', ...SKIP, translate: 'no' }, h('style', {}, `@page{size:${w}mm ${tall}mm;margin:${MARGIN}mm}`), ...pages));
      this.said = [`모두 ${fmtCount(pages.length)}쪽`];
    } catch (e) {
      console.error(e);
      this.said = ['인쇄할 쪽을 만들지 못했습니다.'];
    } finally {
      fold.drop();
    }
    this.draw();
    this.land('blank');
  }
  csvText(): string {
    const targets = this.able(this.targets) ? this.targets : [this.at];
    const { per, name: unit } = plainUnit(this.d.units);
    const len = (mm: number): string => num(mm / per, 1 + Math.ceil(Math.log10(per)), this.comma);
    const none = ['', '', '', '', '', '', ''];
    const both = targets.length > 1;
    return table([...(both ? ['벽'] : []), '갈래', '이름', '아래쪽 변', '위쪽 변', '왼쪽이나 가구 쪽 변', '오른쪽이나 벽 쪽 변', '가장 좁은 폭', '가장 넓은 폭', '두께', '단위', '살필 것'], this.each(targets, (k) => { const r = this.report(); return [
      ...r.strips.map((s) => [text(uiText('필러와 걸레받이의 네 변')), text(mixText(this.stripName(s))), ...(s.ring ? [...s.sides, s.low, s.high, this.thick].map(len) : none), text(unit), text(mixText(this.stripText(s)))]),
      ...this.lines(r).filter((x) => x.title !== '필러와 걸레받이의 네 변').flatMap(({ title, rows }) => rows.map((x) => [text(uiText(title)), text(mixText(x.name)), ...none, text(unit), text(mixText(x.text))])),
      ...[...r.shorts.map((s) => this.shortText(s)), ...this.rooms.map((x) => this.roomText(x)), ...r.lacks.map((k): Mixed => [LACKS[k]])].map((m) => [text(uiText('살필 것')), '', ...none, '', text(mixText(m))]),
    ].map((row) => (both ? [text(mixText(this.wallName(k))), ...row] : row)); }).flat(), this.comma);
  }
  private csv(): void {
    const name = nameOf(this.d.name, '-walls.csv');
    save(this.csvText(), name);
    this.done(name, 'csv');
  }
  private async dxf(): Promise<void> {
    const { turn } = this;
    const live = (): boolean => turn === this.turn;
    try {
      const { unit } = this.list!;
      const { loops, texts, size, dash } = puttingDxf((this.able(this.targets) ? this.each(this.targets, () => this.pictures(this.report(), DXF_ROOM)).flat() : this.pictures(this.report(), DXF_ROOM)).map(({ name, lay }) => ({ name: mixText(name), lay })), unit === 'in' ? 25.4 : 1);
      const out = await pace(dxfSteps(loops, size, unit, texts, dash), live);
      if (out === undefined) return;
      const name = nameOf(this.d.name, '-walls.dxf');
      downloadBlob(new Blob([out], { type: MESH_MIME.dxf }), name);
      this.done(name, 'dxf');
    } catch (e) {
      console.error(e);
      this.said = ['DXF를 만들지 못했습니다.'];
      this.draw();
    }
  }
  private done(name: string, format: 'dxf' | 'csv'): void {
    this.said = [F(name)];
    this.furn.pin();
    this.host.out();
    this.host.track(format);
    this.draw();
    this.land(format);
  }
}
