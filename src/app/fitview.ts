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
import { type Model, modelFor, partsName, settled } from './checkjob';
import type { SkpDoc } from './doc';
import { h } from './dom';
import { downloadBlob, printPages } from './exporter';
import { fileText as F, joinMixed, mix, type Mixed, nameText } from './filetext';
import { added, type Corner, type FitPart, type FitReport, type FitRules, type FitUnit, fitOf, freshSite, type HoleAsk, holeIn, type Lack, type N, type P2, type PostCut, postsIn, REACH, type Short, type Side, type Site, type Strip, type StripKind, type ThingKind, THINGS, Walls } from './fitjob';
import { frontLay, planLay } from './fitlay';
import { faces, standOf } from './fitunit';
import { FIRST_RULES, joinSites, type KeptFit, loadSites, measured, NAME, type NamedSite, readSites, saveSites, sitesFile } from './fitstore';
import { type CornerNeed, cornerNeed } from './fitcorner';
import { baseName, fmtCount, fmtNum } from './format';
import type { FurnView, Unit } from './furnview';
import type { GoodsView } from './goodsview';
import { mixNodes, mixText, uiText } from './i18n';
import { pickSkp } from './infotab';
import { boxIn, hullOf, type Layout } from './install';
import { type Lay, laySvg, puttingDxf } from './installlay';
import type { InstallView } from './installview';
import { lotMark, nestLength } from './neststore';
import { folder } from './packlay';
import { groupSection, hint } from './panel';
import { loadPaper } from './paperstore';
import { nameOf, num, save, table, text } from './partscsv';
import { put } from './platetext';
import { MARGIN, PAPERS } from './printscale';
import type { FitAsk, FitStop, PlateList } from './protocol';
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
  /** 부품 번호를 적은 종이를 인쇄했거나 파일을 저장했다 */
  out(): void;
  /** 626차: 잰 값을 고쳤다 */
  fresh?(): void;
}
const SKIP = { 'data-i18n-skip': '' };
/** 칸의 열쇠(data-fit) */
const dash = (...l: readonly (string | number)[]): string => l.join('-');
const SCREEN = [130, 90] as const;
/** 귀를 비우고 선 옆 벽의 가구로 볼 가장 먼 거리(mm) */
const BESIDE = 400;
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

/** 벽 하나의 가구들 */
interface World {
  lay: Layout;
  own: ReadonlyMap<string, readonly number[]>;
  /** 벽마다: 알아볼 글과 가구들, 줄, 가구마다의 부품의 상자 */
  walls: { wall: number; key: string; units: FitUnit[]; rows: number[][]; parts: Map<string, FitPart[]>; held: number; guests: boolean }[];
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
  private touches: Touch[] | null = null;
  private rooms: Room[] = [];
  private stops: { say: Mixed; why: FitStop['why'] }[] = [];
  /** 617차: 모양이 복잡해 깎을 선을 넣지 못한 상판의 수 */
  private uncut = 0;
  /** 618차: 기둥만큼 따내지 못한 판 */
  private whole: { say: Mixed; why: FitStop['why'] }[] = [];
  /** 값을 치면 다시 그리는 데. 칸과 단추는 그대로 둔다 */
  private live: { answer: HTMLElement; touch: HTMLElement; pics: HTMLElement; error: HTMLElement; said: HTMLElement; needs: HTMLButtonElement[]; forget: HTMLButtonElement; heads: Map<string, HTMLElement> } | null = null;

  constructor(
    private readonly host: FitHost,
    private readonly d: SkpDoc,
    private readonly furn: FurnView,
  ) {}

  set(list: PlateList | null): void {
    this.list = list;
    this.clear();
    if (this.opened && list) void this.run();
  }
  private clear(): void {
    this.turn++;
    [this.world, this.failed, this.said, this.busy, this.model, this.touches, this.stops, this.kept_] = [null, [], [], false, null, null, [], null];
    this.bad.clear();
  }
  /** 가구를 나눈 것이나 앞, 벽으로 볼 것이 달라졌다 */
  regroup(): void {
    this.clear();
    if (this.opened && this.list) void this.run();
  }
  /** 설치도에서 무엇을 벽으로 볼지 고쳐 다시 쟀다 */
  sync(lay: Layout | null): void {
    if (lay && this.world && this.world.lay !== lay) this.regroup();
  }
  open(): void {
    this.opened = true;
    if (!this.world) void this.run();
  }
  close(): void {
    this.opened = false;
    this.turn++;
    this.busy = false;
  }

  // ───────────────────────── 가구와 벽 ─────────────────────────

  private async run(): Promise<void> {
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
  private *gather({ lay, own }: Pick<World, 'lay' | 'own'>): Generator<void, World> {
    const z = lay.floor.z;
    const walls: World['walls'] = [];
    for (const [wall, w] of lay.walls.entries()) {
      const units: FitUnit[] = [];
      const parts: World['walls'][number]['parts'] = new Map();
      const seat = new Map<number, number>();
      let held = 0;
      for (const i of w.spots) {
        const s = lay.spots[i]!;
        const l = own.get(s.thing.key)!;
        const boxes = s.thing.parts.map((p, k): FitPart => { const b = boxIn(p.tris, w.u, w.n, w.off); return { i: l[k]!, board: p.board, box: { ...b, z0: b.z0 - z, z1: b.z1 - z } }; });
        yield;
        const box = { ...s.box, z0: s.box.z0 - z, z1: s.box.z1 - z };
        const slab = s.thing.unit < 0 && s.how === 'over' && box.z1 - box.z0 <= 80;
        // 가구의 옆이나 앞에 붙인 판은 어느 가구의 폭인지 알 수 없다
        if (s.thing.unit < 0 && !slab) { held++; continue; }
        seat.set(i, units.length);
        parts.set(s.thing.key, boxes);
        units.push({ key: s.thing.key, box, how: s.how === 'side' ? 'over' : s.how, ...(slab ? { face: boxes.reduce((m, p) => (p.board ? Math.max(m, p.box.v1) : m), -Infinity), low: null, kicked: false, slab: true as const } : standOf(boxes.map((p, k) => ({ ...p, tris: s.thing.parts[k]!.tris })), box, w, z)) });
      }
      if (!units.some((x) => !x.slab)) continue;
      const deep = units.reduce((m, x) => Math.max(m, x.box.v1), 0);
      let guests = false;
      /** 옆 벽의 가구를 자리만 차지하는 것으로 들인다 */
      const invite = (spot: number): number => {
        const s = lay.spots[spot]!;
        const own = s.thing.parts.map((p) => ({ board: p.board, b: boxIn(p.tris, w.u, w.n, w.off) }));
        const b = hullOf(own.map((p) => p.b));
        const front = own.filter((p) => p.board && faces(p.b, 'u'));
        const boards = front.length ? hullOf(front.map((p) => p.b)) : b;
        guests = true;
        const at = units.push({ key: s.thing.key, box: { ...b, v0: Math.min(deep, Math.max(0, b.v0)), v1: Math.min(b.v1, deep), z0: b.z0 - z, z1: b.z1 - z }, face: Math.min(b.v1, deep), how: 'floor', low: null, kicked: false, guest: true, edge: [boards.u0, boards.u1], ...(boards.v0 >= deep - 25 ? { hollow: true as const } : {}) }) - 1;
        seat.set(spot, at);
        return at;
      };
      const rows = w.chains.map((c) => c.stops.flatMap((x): number[] => {
        if (x.spot < 0) return [];
        const had = seat.get(x.spot);
        if (had !== undefined) return [had];
        if (!x.guest) return [];
        return [invite(x.spot)];
      })).filter((l) => l.length);
      // 617차: 옆 벽의 가구가 이 벽의 앞줄 너머에서 시작해 귀를 비웠으면 이어진 치수에는 없다
      for (const row of rows) for (const side of [1, -1] as const) {
        const end = units[(side > 0 ? row[0] : row.at(-1))!]!;
        if (end.guest || end.slab) continue;
        let near: { spot: number; v0: number } | null = null;
        for (const [spot, s] of lay.spots.entries()) {
          if (s.wall < 0 || s.wall === wall || s.thing.unit < 0 || seat.has(spot) || side * (s.front[0] * w.u[0] + s.front[1] * w.u[1]) < 0.9) continue;
          const b = hullOf(s.thing.parts.map((p) => boxIn(p.tris, w.u, w.n, w.off)));
          const gap = side > 0 ? end.box.u0 - b.u1 : b.u0 - end.box.u1;
          if (gap < -5 || gap > BESIDE || b.v0 < end.face - 5 || b.v0 > end.face + BESIDE || Math.min(b.z1 - z, end.box.z1) - Math.max(b.z0 - z, end.box.z0) < 50) continue;
          if (!near || b.v0 < near.v0) near = { spot, v0: b.v0 };
        }
        if (near) row.splice(side > 0 ? 0 : row.length, 0, invite(near.spot));
      }
      walls.push({ wall, key: units.find((x) => !x.slab && !x.guest)?.key ?? units[0]!.key, units, rows, parts, held, guests });
    }
    return { lay, own, walls };
  }
  private get here(): World['walls'][number] | null {
    return this.world?.walls[this.at] ?? this.world?.walls[0] ?? null;
  }

  // ───────────────────────── 기억 ─────────────────────────

  private get kept(): KeptFit {
    if (!this.kept_) {
      const had = this.furn.kept?.fit;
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
    [this.said, this.stops, this.touches, this.rooms, this.uncut, this.whole] = [said, [], null, [], 0, []];
    const { kept } = this;
    void this.furn.remember(() => ({ fit: { ...kept, walls: kept.walls.filter((x) => measured(x.site) || x.name) } })).then(() => this.host.fresh?.());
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
    if (!furn.kept?.fit?.walls.some((x) => measured(x.site))) return [{ unit: undefined, kind: 'wall', blinds: [plain(['벽을 재지 않음: 벽에 붙이는 가구면 「현장 벽에 맞추기」에 잰 값을 넣으세요'])] }];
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
      const got = await pace(this.touched(model, r), alive);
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
          ...(r.slack === null && !r.lacks.length && !r.shorts.length ? [plain(['들어가는지 아직 알 수 없습니다.'], wall.key)] : []),
          ...(r.dx === null ? [plain(['벽의 자리를 몰라 문과 서랍이 벽에 닿는지 보지 않음'], wall.key)] : site.corners.some((c) => c.long === null) ? [plain(['옆벽의 길이를 재지 않은 쪽은 문이 벽에 닿는지 보지 않았습니다.'], wall.key)] : []),
          ...r.astray.filter((x) => x.why !== 'none').map((x) => plain(mix`${put(this.thing(x.thing))}: ${F(uiText('자리와 크기를 모두 넣지 않았거나 그 높이의 벽을 몰라 보지 못했습니다.'))}`, wall.key)),
          ...(wall.held ? [plain([`어느 가구에도 들지 않고 옆에 붙인 판 ${fmtCount(wall.held)}개는 폭에 넣지 않았습니다.`], wall.key)] : []),
        ];
        const bowed = ([0, 1] as const).every((q) => (site.beside?.[q] ?? []).filter((x) => x.x !== null && x.out !== null).length > 1);
        out.push({ unit: unitOf(i), kind: 'wall', n: 1, finds, blinds, notes: r.dx !== null && !bowed ? [['옆벽의 배부름을 재지 않은 쪽은 귀에서 앞까지 곧은 벽으로 보았습니다.']] : [] });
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
  private report(): FitReport {
    const { units, rows } = this.here!;
    const r = fitOf(this.site, this.kept.rules, units, rows, this.thick);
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
    return postsIn(this.site, r, this.kept.rules.room, [...this.here!.parts.values()].flat());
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
      const got = await pace(this.touched(model, this.report()), alive);
      if (!got || !alive()) return;
      [this.touches, this.rooms] = [got.touches, got.rooms];
      this.live?.touch.replaceChildren(...this.touching());
    } catch (e) {
      // 문이 닿는지는 모른 채로 둔다: 나머지 답은 그대로다
      console.error(e);
    }
  }
  /** X · y · z → 점검의 좌표 */
  private toModel(r: FitReport): (p: readonly [number, number, number]) => V3 {
    const { lay } = this.world!;
    const w = lay.walls[this.here!.wall]!;
    return ([x, y, z]) => { const [u, v] = [x - r.dx!, y - r.dy + w.off]; return [u * w.u[0] + v * w.n[0], u * w.u[1] + v * w.n[1], z + lay.floor.z]; };
  }
  private *touched(drawn: Model, r: FitReport): Generator<void, { touches: Touch[]; rooms: Room[] }> {
    if (r.dx === null) return { touches: [], rooms: [] };
    const ways = new Map(this.furn.kept?.ways);
    const { model } = settled(drawn, (key) => ways.get(key) ?? '');
    const { units } = this.here!;
    const { site } = this;
    const walls = new Walls(site);
    const to = this.toModel(r);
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
      const long = site.corners[k]!.long;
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
    for (const s of r.strips) if (s.ring && s.kind !== 'kick') slab(s.ring.map(([x, z]) => [x, s.y, z] as const), s.ring.map(([x, z]) => [x, s.y - this.thick, z] as const), [STRIPS[s.kind]]);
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
  private ask(r: FitReport): { ask: FitAsk; holes: HoleSaid[]; notches: { thing: number; i: number }[] } {
    const to = this.toModel(r);
    const mm = mmPerSceneUnit(this.d.scene.units);
    const { base } = this;
    const world = (p: readonly [number, number, number]): V3 => to(p).map((v, c) => v + base[c]! * mm) as V3;
    const { n, u } = this.world!.lay.walls[this.here!.wall]!;
    const mat = this.lots.find((x) => x.mark === this.kept.mat)?.mat ?? '';
    const walls = new Walls(this.site);
    const adds = r.strips.flatMap((s): FitAsk['adds'] => {
      if (!added(s)) return [];
      const ring = s.ring!;
      const one = { name: mixText(this.stripName(s)), mat, ring: ring.map(([x, z]) => world([x, s.y, z])), n: [...n] as V3, thick: this.thick };
      if (s.bevel <= 0.05 || (s.kind !== 'left' && s.kind !== 'right')) return [one];
      // 617차: 벽 쪽의 점은 뒷면에서 그 깊이의 벽까지
      const side = s.kind;
      const inner = side === 'left' ? ring.reduce((m, p) => Math.max(m, p[0]), -Infinity) : ring.reduce((m, p) => Math.min(m, p[0]), Infinity);
      const k = side === 'left' ? 0 : 1;
      const by = (k ? 1 : -1) * (s.y > this.thick ? walls.into(k, s.y)! - walls.into(k, s.y - this.thick)! : walls.slope[k]! * this.thick);
      const wall = ring.filter((p) => Math.abs(p[0] - inner) > 1e-6);
      const [lo, hi] = [wall.reduce((m, p) => (p[1] < m[1] ? p : m)), wall.reduce((m, p) => (p[1] > m[1] ? p : m))];
      return [{ ...one, back: ring.map(([x, z]) => world([Math.abs(x - inner) > 1e-6 ? x + by : x, s.y - this.thick, z])), bevel: { at: world([(lo[0] + hi[0]) / 2, s.y, (lo[1] + hi[1]) / 2]), deg: s.bevel } }];
    });
    // 617차: 상판은 모형의 자리에서 놓인 만큼을 뺀 벽까지
    const zero = [0, 1, 2].map((c) => base[c]! * mm);
    const shift = (d: V3): number => zero.reduce((sum, v, c) => sum + v * d[c]!, 0);
    const lw = this.world!.lay.walls[this.here!.wall]!;
    const trims = !this.kept.rules.trim ? [] : r.tops.flatMap(({ unit, back, left, right, bends }): NonNullable<FitAsk['trims']> => {
      const { key, box } = this.here!.units[unit]!;
      const ends = ([['left', left], ['right', right]] as const).map(([side, l]) => (l && l[0] !== null && l[1] !== null && (Math.max(Math.abs(l[0]), Math.abs(l[1])) > 0.05 || bends?.[side]) ? ([l[0], l[1]] as [number, number]) : null)) as [[number, number] | null, [number, number] | null];
      if (!back || (!ends[0] && !ends[1] && back.every((b) => Math.abs(b.gap) < 0.05))) return [];
      const [su, sv] = [shift([...lw.u] as V3), shift([...lw.n] as V3) + lw.off];
      return this.here!.parts.get(key)!.flatMap((p) => {
        const q = p.box;
        if (!p.board || q.z1 - q.z0 > 80 || Math.abs(q.v0 - box.v0) > 0.5) return [];
        const bent = Object.fromEntries((['left', 'right'] as const).flatMap((k) => (bends?.[k] ? [[k, bends[k].map(([v, gap]) => [v + sv, gap])]] : []))) as NonNullable<NonNullable<FitAsk['trims']>[number]['bends']>;
        return [{ ...(bent.left || bent.right ? { bends: bent } : {}), i: p.i, u: [...lw.u] as V3, n: [...lw.n] as V3, box: [q.u0 + su, q.u1 + su, q.v0 + sv, q.v1 + sv] as [number, number, number, number], back: back.map((b): [number, number] => [b.x - r.dx! + su, b.gap]), left: Math.abs(q.u0 - box.u0) < 0.5 ? ends[0] : null, right: Math.abs(q.u1 - box.u1) < 0.5 ? ends[1] : null }];
      });
    });
    const holes = this.holes(r).filter((x) => x.cut !== null);
    const cuts = holes.map(({ ask, cut }): FitAsk['cuts'][number] => {
      const [a0, a1, z0, z1] = ask.box;
      const l: P2[] = ask.round ? Array.from({ length: 48 }, (_, k): P2 => { const t = (Math.PI * k) / 24; return [(a0 + a1) / 2 + ((a1 - a0) / 2) * Math.cos(t), (z0 + z1) / 2 + ((a1 - a0) / 2) * Math.sin(t)]; }) : [[a0, z0], [a1, z0], [a1, z1], [a0, z1]];
      const { box } = this.here!.units[ask.unit]!;
      return { i: cut!, n: [...(ask.on === 'back' ? n : u)] as V3, ring: l.map(([a, z]) => (ask.on === 'back' ? world([a + r.dx!, box.v0 + r.dy, z]) : world([box.u0 + r.dx!, a + r.dy, z]))), ...(ask.round ? { round: true as const } : {}) };
    });
    const posts = this.posts(r).flatMap(({ thing, box, cut }) => cut.map((i) => ({ thing, i, box })));
    const notches = posts.map(({ i, box: b }) => ({ i, ring: ([[b.u0, b.v0], [b.u1, b.v0], [b.u1, b.v1], [b.u0, b.v1]] as const).map(([a, v]) => world([a + r.dx!, v + r.dy, 0])) }));
    return { ask: { adds, cuts, ...(trims.length ? { trims } : {}), ...(notches.length ? { notches } : {}) }, holes, notches: posts };
  }
  /** 628차: 맞춰 본 벽에 다시 맞춘다(다른 고침과 차례로). 열었으면 true */
  async redo(): Promise<boolean> {
    this.opened = true;
    if (!this.world) await this.run();
    const at = this.world?.walls.findIndex((x) => x.key === this.kept.on) ?? -1;
    if (at < 0) return false;
    if (at !== this.at) { this.at = at; this.bad.clear(); }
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
    const r = this.report();
    if (r.dx === null || this.busy) return false;
    const { ask, holes, notches } = this.ask(r);
    if (!ask.adds.length && !ask.cuts.length && !ask.trims?.length && !ask.notches?.length) { this.said = ['더할 필러도 뚫을 구멍도 없습니다.']; this.draw(); return false; }
    this.keepWall();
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
        this.stops = (got.fitted?.stops ?? []).map(({ cut, why }) => ({ say: this.holeText(holes[cut]!), why }));
        this.uncut = got.fitted?.kept?.length ?? 0;
        this.whole = (got.fitted?.whole ?? []).map(({ notch, why }) => ({ say: joinMixed([this.thing(notches[notch]!.thing), this.part(notches[notch]!.i)]), why }));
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
  /** 628차: 맞춰 본 벽을 기억한다 */
  private keepWall(): void {
    const { key } = this.here!;
    if (this.kept.on === key) return;
    this.kept.on = key;
    const l = { ...structuredClone(this.kept), walls: this.kept.walls.filter((x) => measured(x.site) || x.name) };
    void this.furn.remember(() => ({ fit: l }));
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
    const needs = [this.button('open', '이 벽에 맞춘 가구로 보기', () => void this.build()), this.button('gather', '여러 현장 함께 재단에 더하기', () => void this.build(true)), this.button('print', '잰 벽의 설치도 인쇄', () => this.print()), this.button('dxf', 'DXF 저장', () => void this.dxf())];
    const live = (this.live = {
      answer: h('div', {}), touch: h('div', {}), pics: h('div', { class: 'put-pics fit-pics', ...SKIP }), needs, forget, heads: new Map<string, HTMLElement>(),
      error: h('p', { class: 'nest-error', id: 'fit-error', role: 'alert', hidden: true, ...SKIP }),
      said: h('p', { class: 'cmp-status fit-said', role: 'status', ...SKIP }),
    });
    body.replaceChildren(
      about,
      h('div', { class: 'nest-fields' },
        ...(world.walls.length > 1 ? [this.field('맞출 벽', this.select('wall', walls, String(world.walls.indexOf(here)), (v) => { this.at = Number(v); this.bad.clear(); this.edit('wall'); }))] : []),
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
      ...TAKES.map(([k, label]) => { const x = h('input', { type: 'checkbox', 'data-fit': dash('take', k) }); [x.checked, x.disabled] = [rules[k] ?? true, this.busy]; x.addEventListener('change', () => { rules[k] = x.checked; this.edit(dash('take', k)); }); return h('label', { class: 'prow opt' }, x, h('span', { class: 'name' }, label)); }),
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
    for (const b of live.needs) b.disabled = this.busy || r.dx === null;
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
    const lines = this.lines(r);
    const fits = r.slack !== null && !r.shorts.length;
    const lacks = r.lacks.map((k): Mixed => [LACKS[k]]);
    const long = site.corners.some((c) => c.long === null);
    return [
      h('h4', { class: 'nest-head' }, '셈한 답'),
      h('p', { class: `cmp-status fit-sum${r.shorts.length ? ' fit-no' : ''}`, role: 'status', ...SKIP }, ...mixNodes(r.shorts.length ? ['들어가지 않습니다.'] : fits ? [`들어갑니다. 두 끝의 가장 좁은 틈을 더하면 ${this.len(r.slack!)}입니다.`] : ['들어가는지 아직 알 수 없습니다.'])),
      ...(r.shorts.length ? [list('fit-shorts', [...r.shorts.map((s) => this.shortText(s)), ...this.advice(r)])] : this.advice(r).length ? [list('fit-advice', this.advice(r))] : []),
      ...(r.slack === null && r.spare.some((x) => x.by !== null) ? [list('fit-spare', r.spare.flatMap((x): Mixed[] => (x.by === null ? [] : [[x.by < 0 ? `높이 ${this.len(x.z)}에서 폭이 ${this.len(0 - x.by)} 모자람` : `높이 ${this.len(x.z)}에서 폭이 ${this.len(x.by)} 남음`]])))] : []),
      ...lines.flatMap(({ title, rows }) => (rows.length ? [h('h4', { class: 'nest-head' }, title), list('', rows.map(({ name, text: t }) => mix`${put(name)}: ${put(t)}`))] : [])),
      ...(this.stops.length ? [h('h4', { class: 'nest-head' }, '뚫지 못한 구멍'), list('fit-stops', this.stops.map(({ say, why }) => mix`${put(say)} · ${F(uiText(STOPS[why]))}`))] : []),
      ...(this.whole.length ? [h('h4', { class: 'nest-head' }, '기둥만큼 따내지 못한 판'), list('fit-stops', this.whole.map((x) => this.uncutText(x)))] : []),
      ...(this.uncut ? [hint('상판의 벽 쪽 변에 구멍이나 깎은 데가 있어 깎을 선을 판에 넣지 못했습니다. 위에 적은 대로 깎으세요.')] : []),
      ...(lacks.length || held || guests || (long && r.dx !== null) || r.astray.length ? [this.fold('lacks', ['재지 않아 모르는 것'], !fits, list('fit-lacks', [
        ...lacks,
        ...r.astray.map(({ thing, why }): Mixed => mix`${put(this.thing(thing))}: ${put([why === 'none' ? '앞에 가구가 없어 구멍을 내지 않습니다.' : '자리와 크기를 모두 넣지 않았거나 그 높이의 벽을 몰라 보지 못했습니다.'])}`),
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
    const ask = { site: this.site, report: r, units, names: units.map((x) => (x.key.startsWith('u') && !x.guest ? { text: x.key.slice(1), on: true } : { text: '', on: false })), room, n: this.n };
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
  private head(title: string): HTMLElement[] {
    const mine = this.kept.walls.find((x) => x.key === this.here!.key);
    const p = (m: Mixed, cls = ''): HTMLElement => h('p', cls ? { class: cls } : {}, ...mixNodes(m));
    return [h('h1', {}, uiText(title)), p(joinMixed([mix`벽 ${F(letterOf(this.here!.wall))}`, this.who(this.here!.units.flatMap((u) => (u.slab || u.guest ? [] : [u.key]))), ...(mine?.name ? [[F(mine.name)]] : [])])), h('p', { class: 'draw-doc' }, ...mixNodes([F(this.d.name)]), ` · ${new Date().toLocaleDateString(document.documentElement.lang || undefined)}`)];
  }
  private print(): void {
    try {
      const r = this.report();
      const { sheet: paper } = this;
      const title: Title = { job: this.furn.kept?.load?.site ?? '', who: '', file: this.d.name, units: this.d.units };
      const pages = this.pictures(r, slotsOf(paper, 'l', 1)[0]!.size).map(({ name, lay }, i) => ({ no: i + 1, name, scale: lay.scale, url: null, svg: h('div', { html: laySvg(lay) }).querySelector('svg')! }));
      const [w, tall] = PAPERS[`${paper}l`]!;
      const fold = folder(`${paper}l`);
      try {
        const li = (m: Mixed): HTMLElement => h('li', {}, ...mixNodes(m));
        const doc = h('div', { class: 'print-list print-table load-doc' }, ...this.head('잰 벽에 맞춘 설치도'),
          h('ul', {}, ...(r.shorts.length ? r.shorts.map((s) => li(this.shortText(s))) : r.slack === null ? [li(['들어가는지 아직 알 수 없습니다.'])] : [li([`들어갑니다. 두 끝의 가장 좁은 틈을 더하면 ${this.len(r.slack)}입니다.`])]), ...r.lacks.map((k) => li([LACKS[k]]))),
          ...this.lines(r).flatMap(({ title: t, rows }) => (rows.length ? [h('h4', {}, uiText(t)), h('table', {}, h('tbody', {}, ...rows.map((x) => h('tr', {}, h('td', { class: 'is-name' }, ...mixNodes(x.name)), h('td', { class: 'is-name' }, ...mixNodes(x.text))))))] : [])),
          ...(this.rooms.length ? [h('h4', {}, uiText('귀에서 문과 서랍이 열리는 데 드는 폭')), h('ul', {}, ...this.rooms.map((x) => li(this.roomText(x))))] : []),
          ...(this.touches?.length ? [h('h4', {}, uiText('벽이나 필러에 닿는 문과 서랍')), h('ul', {}, ...this.touches.map((t) => li(mix`${put(this.units([t.unit]))} · ${put(t.name)}: ${put(t.text)}`)))] : []));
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
    const r = this.report();
    const { per, name: unit } = plainUnit(this.d.units);
    const len = (mm: number): string => num(mm / per, 1 + Math.ceil(Math.log10(per)), this.comma);
    const none = ['', '', '', '', '', '', ''];
    return table(['갈래', '이름', '아래쪽 변', '위쪽 변', '왼쪽이나 가구 쪽 변', '오른쪽이나 벽 쪽 변', '가장 좁은 폭', '가장 넓은 폭', '두께', '단위', '살필 것'], [
      ...r.strips.map((s) => [text(uiText('필러와 걸레받이의 네 변')), text(mixText(this.stripName(s))), ...(s.ring ? [...s.sides, s.low, s.high, this.thick].map(len) : none), text(unit), text(mixText(this.stripText(s)))]),
      ...this.lines(r).slice(1).flatMap(({ title, rows }) => rows.map((x) => [text(uiText(title)), text(mixText(x.name)), ...none, text(unit), text(mixText(x.text))])),
      ...[...r.shorts.map((s) => this.shortText(s)), ...this.rooms.map((x) => this.roomText(x)), ...r.lacks.map((k): Mixed => [LACKS[k]])].map((m) => [text(uiText('살필 것')), '', ...none, '', text(mixText(m))]),
    ], this.comma);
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
      const { loops, texts, size, dash } = puttingDxf(this.pictures(this.report(), DXF_ROOM).map(({ name, lay }) => ({ name: mixText(name), lay })), unit === 'in' ? 25.4 : 1);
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
