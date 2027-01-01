/**
 * 617차: 「판 부품」 탭의 「우리 장으로 벽 채우기」(누를 때 받는 조각) — 늘 쓰는 장을 보관해 두고, 벽의 폭과 놓을 차례를 넣으면 폭을 나눠 채운 부엌을 지어 부품표부터 재단 · 가공 도면 · 견적 · 제안서까지 낸다. 나누는 셈은 runjob.ts, 보관은 cabstore.ts, 옮기고 짓는 것은 워커의 convert/cabs.ts다.
 * 전에는 비슷한 부엌마다 SketchUp에서 장을 하나씩 복사해 늘리고 다시 열어야 했다.
 *
 * - 보관하는 것은 가구의 모양과 이름, 재질의 이름과 색이고 이 브라우저에만 있다. 파일로 주고받는다
 * - 아래 줄(바닥에 서는 장)과 위 줄(거는 장)을 따로 채운다. 위 줄은 기둥과 창, 아래 줄의 키큰장을 피하고, 아래 줄의 세로줄에 맞춘 나눔도 준다
 * - 나누는 법이 여럿이면 다 보이고 사람이 고른다. 들어가지 않으면 어디에서 몇 mm가 왜 맞지 않는지 말한다
 * - 필러와 걸레받이, 상판은 줄마다 한 판으로 더한다. 벽은 곧은 것으로 본다: 기운 벽은 지은 부엌에서 「현장 벽에 맞추기」를 쓴다
 * - 618차: 옆 벽을 더하면 ㄱ자로 만나는 두 벽을 함께 채운다. 귀까지 가는 줄을 고르고, 다른 줄은 문과 서랍이 열리는 데 드는 만큼 띄운다: 그 폭은 지은 장에서 재므로 모자라면 넓혀 다시 짓는다. 귀에 ㄱ자 장을 놓으면 두 줄이 그 양옆에 이어진다. 잰 벽(fitstore.ts)을 고르면 높이마다의 폭과 배부름, 바닥대로 필러와 걸레받이, 상판을 깎는다(runwall.ts)
 * - 618차: 장마다 좌우를 뒤집어 놓을 수 있다(컵 · 받침 · 다보 구멍과 손잡이까지). 뒤집으면 거울 모양이 따로 있어야 하는 철물은 이름을 말한다
 * - 지은 것은 이 탭에서 열리고(platesview.ts), 모형 파일로 저장하지는 않는다
 * - 일의 양: 칸을 고칠 때마다 줄마다의 나누는 셈 한 번. 짓는 것은 단추를 누를 때만
 */
import type { MeshFile } from '../convert/rules';
import { type Cab, type CabKind, cabsFile, type Hand, HANDS, joinCabs, KINDS, loadCabs, matsOf, NAME, readCabs, saveCabs, saveDraft } from './cabstore';
import { safeStorage } from './backdrop';
import { handedIrons } from './cabhand';
import type { SkpDoc } from './doc';
import { h } from './dom';
import { downloadBlob } from './exporter';
import { fileText as F, joinMixed, mix, type Mixed, nameText } from './filetext';
import { Pen } from './fitlay';
import type { Site } from './fitjob';
import { loadSites, packSite, readSite } from './fitstore';
import { baseName, fmtCount, fmtNum } from './format';
import { type FurnView, type Unit, unitOptions } from './furnview';
import type { GoodsView } from './goodsview';
import { mixNodes, mixText, uiText } from './i18n';
import { pickSkp } from './infotab';
import { type Lay, laySvg } from './installlay';
import { ironsIn, standing, unitsOf } from './loadworld';
import { nestLength } from './neststore';
import { groupSection, hint } from './panel';
import { nameOf, num } from './partscsv';
import { put } from './platetext';
import type { KeepAsk, PlateList, RunAsk, RunMade, SizeAsk, SizeReport, SizeStop } from './protocol';
import { type Block, type Edge, type Fail, type Limit, type N, type Placed, type Plan, planOf, type Want, type Way, WAYS } from './runjob';
import { behind, coverRings, ellOf, framesOf, type Guess, type Post, rangeOf, reach, topRing, type Wall as Framed } from './runwall';
import { plainUnit, usesDecimalComma } from './units';

export interface RunHost {
  goods(): Promise<GoodsView | null>;
  kits(): Promise<SizeAsk['kits']>;
  keep(ask: KeepAsk, step: (f: number) => void): Promise<MeshFile | { why: Mixed }>;
  make(ask: RunAsk, step: (f: number) => void): Promise<MeshFile | { why: Mixed }>;
  open(file: MeshFile, name: string, key: string, ask: RunAsk): void;
  gather(file: MeshFile, name: string, key: string, ask: RunAsk): Promise<Mixed | null>;
}
const SKIP = { 'data-i18n-skip': '' };
/** 빈 자리 둘: 상판과 걸레받이가 지나가는 것(식기세척기)과 끊는 것(따로 선 레인지) */
const GAPS = { '-': '빈 자리(상판이 지나감)', '|': '빈 자리(상판을 끊음)' } as const;
interface Item {
  /** 장의 id이거나 GAPS의 열쇠 */
  cab: string;
  wide: N;
  mid: N;
  /** 618차: 좌우를 뒤집어 놓는다 */
  flip: boolean;
}
type Row = 'low' | 'high';
type At = 0 | 1;
interface Thing {
  kind: 'post' | 'window';
  x: N;
  w: N;
  z: N;
  h: N;
  /** 618차: 벽에서 나온 깊이(기둥만) */
  d: N;
}
const LENGTHS = { least: '필러의 가장 좁은 폭', most: '필러의 가장 넓은 폭', legs: '아래장 밑의 높이(다리)', lowH: '아래장의 높이', lowD: '아래장의 깊이', hang: '위장 밑의 높이', highH: '위장의 높이', highD: '위장의 깊이', topT: '상판의 두께', out: '상판이 앞으로 나온 폭', room: '기둥 둘레의 여유', inset: '걸레받이가 들어간 깊이', thick: '필러와 걸레받이의 두께' } as const;
type Long = keyof typeof LENGTHS;
/** 비워도 되는 것: 비우면 보관한 크기 그대로거나 보지 않는다 */
const MAY: ReadonlySet<Long> = new Set(['lowH', 'lowD', 'highH', 'highD']);
/** 채울 벽 하나. site: 고른 잰 벽(폭을 고치면 버리고 곧은 벽으로 본다) */
interface WallDraft {
  wide: N;
  tall: N;
  things: Thing[];
  low: Item[];
  high: Item[];
  way: Record<Row, Way>;
  site: Site | null;
  name: string;
}
interface Draft {
  long: Record<Long, N>;
  /** 이 벽과 옆 벽. two: 옆 벽도 채운다 */
  walls: [WallDraft, WallDraft];
  two: boolean;
  /** 이 벽의 어느 끝에서 옆 벽을 만나나, 줄마다 귀까지 가는 벽, 귀의 필러의 폭(null이면 문이 열리는 만큼) */
  corner: { at: At; low: At; high: At; gap: N };
  on: { top: boolean; kick: boolean; sides: boolean; /** 623차: 비스듬한 벽과 장의 뒤 사이를 판으로 덮는다 */ cover: boolean };
  /** 상판과, 필러 · 걸레받이의 재질의 이름 */
  topMat: string;
  mat: string;
}
const freshWall = (): WallDraft => ({ wide: null, tall: null, things: [], low: [], high: [], way: { low: 'even', high: 'even' }, site: null, name: '' });
const fresh = (inch: boolean): Draft => ({
  long: { least: inch ? 12.7 : 10, most: inch ? 101.6 : 100, legs: inch ? 101.6 : 100, lowH: null, lowD: null, hang: inch ? 1371.6 : 1400, highH: null, highD: null, topT: inch ? 38.1 : 30, out: inch ? 25.4 : 20, room: inch ? 3.175 : 5, inset: inch ? 50.8 : 50, thick: inch ? 19.05 : 18 },
  walls: [freshWall(), freshWall()], two: false, corner: { at: 1, low: 0, high: 0, gap: null }, on: { top: true, kick: true, sides: true, cover: false }, topMat: '', mat: '',
});
/** 기억한 것을 하나씩 확인한다. 617차에 적은 것은 벽 하나다 */
function readDraft(v: unknown, first: Draft): Draft {
  const rec = (x: unknown): Record<string, unknown> => (typeof x === 'object' && x !== null ? (x as Record<string, unknown>) : {});
  const e = rec(v);
  const real = (x: unknown): N => (typeof x === 'number' && Number.isFinite(x) && x >= 0 && x < 1e6 ? x : null);
  const items = (x: unknown): Item[] => (Array.isArray(x) ? x : []).flatMap((q) => { const { cab, wide, mid, flip } = rec(q); return typeof cab === 'string' ? [{ cab, wide: real(wide), mid: real(mid), flip: flip === true }] : []; });
  const long = rec(e.long);
  const on = rec(e.on);
  const wayOf = (x: unknown): Way => (typeof x === 'string' && x in WAYS ? (x as Way) : 'even');
  const at = (x: unknown, was: At): At => (x === 0 || x === 1 ? x : was);
  const wallOf = (x: unknown, was: Record<string, unknown> = {}): WallDraft => {
    const w = rec(x);
    const way = rec(w.way);
    const site = readSite(w.site);
    const wide = real(w.wide ?? was.wide);
    return { wide, tall: real(w.tall ?? was.tall), things: (Array.isArray(w.things) ? w.things : []).map((q) => { const { kind, x: from, w: own, z, h: tall, d } = rec(q); return { kind: kind === 'window' ? 'window' : 'post', x: real(from), w: real(own), z: real(z), h: real(tall), d: real(d) }; }), low: items(w.low), high: items(w.high), way: { low: wayOf(way.low), high: wayOf(way.high) }, site: site?.widths.length && wide !== null ? site : null, name: typeof w.name === 'string' ? w.name : '' };
  };
  const [one, two] = Array.isArray(e.walls) ? e.walls : [e];
  const corner = rec(e.corner);
  return {
    long: Object.fromEntries(Object.entries(first.long).map(([k, was]) => { const got = real(long[k]); return [k, got === null && !MAY.has(k as Long) ? was : got]; })) as Draft['long'],
    walls: [wallOf(one, long), wallOf(two)], two: e.two === true, corner: { at: at(corner.at, 1), low: at(corner.low, 0), high: at(corner.high, 0), gap: real(corner.gap) },
    on: { top: on.top !== false, kick: on.kick !== false, sides: on.sides !== false, cover: on.cover === true }, topMat: typeof e.topMat === 'string' ? e.topMat : '', mat: typeof e.mat === 'string' ? e.mat : '',
  };
}
/** 적어 둘 꼴: 잰 벽은 fitstore.ts의 꼴로 */
const packDraft = (d: Draft): unknown => ({ ...structuredClone(d), walls: d.walls.map((w) => ({ ...structuredClone(w), site: w.site && packSite(w.site) })) });
const AXES = [['폭', 0], ['높이', 2], ['깊이', 1]] as const;
const BOUNDS = [['lo', '가장 작게'], ['hi', '가장 크게'], ['step', '바꾸는 걸음']] as const;
/** 보관할 장의 칸들. id: 고치는 중인 장 */
interface Form {
  id: string | null;
  name: string;
  kind: CabKind;
  hand: Hand;
  lim: [Limit, Limit, Limit];
}
/** 줄 하나를 셈한 것. 나눈 자리는 from에서 잰 것이다(from + x가 그 벽의 X) */
interface Solved {
  from: number;
  wide: number;
  /** 귀에서 옆 줄의 앞면까지 비운 만큼(없으면 0) */
  away: number;
  /** 귀까지 가는 줄인가. null이면 귀에서 만나는 옆 줄이 없다 */
  own: boolean | null;
  /** 귀에 놓인 ㄱ자 장(놓을 것의 몇째) */
  ell: number;
  plans: Plan[];
  fail: Fail | null;
  plan: Plan | null;
  /** 장의 크기가 정한 높이나 깊이로 바뀔 수 없는 것 */
  bad: Mixed[];
  /** 창을 가리는 키큰장 */
  veil: number[];
}
/** 벽마다의 틀과 줄마다의 답 */
interface Answer {
  frames: Framed[];
  rows: Record<Row, Solved>[];
}
const ROWS_ = ['low', 'high'] as const;
const NONE: Solved = { from: 0, wide: 0, away: 0, own: null, ell: -1, plans: [], fail: null, plan: null, bad: [], veil: [] };
const GUESSED: Readonly<Record<Guess, string>> = { plumb: '벽의 기움(가장 좁은 폭의 곧은 벽)', corner: '귀의 직각', floor: '바닥의 높이 차' };
const HEADS: readonly Readonly<Record<Row, string>>[] = [{ low: '아래 줄을 나눈 법', high: '위 줄을 나눈 법' }, { low: '옆 벽의 아래 줄을 나눈 법', high: '옆 벽의 위 줄을 나눈 법' }];
const TITLES: readonly Readonly<Record<Row, string>>[] = [{ low: '아래 줄(왼쪽부터)', high: '위 줄(왼쪽부터)' }, { low: '옆 벽의 아래 줄(왼쪽부터)', high: '옆 벽의 위 줄(왼쪽부터)' }];
/** 상판에서 기둥을 따내고도 앞에 남을 가장 좁은 폭(mm) */
const FRONT = 60;

export class RunView {
  private list: PlateList | null = null;
  private body: HTMLElement | null = null;
  private turn = 0;
  private cabs: Cab[] | null = null;
  private draft: Draft;
  private form: Form | null = null;
  private no = 0;
  private size: readonly number[] | null = null;
  private busy: '' | 'keep' | 'make' = '';
  private said: Mixed = [];
  private failed: Mixed = [];
  private notes: Mixed[] = [];
  private readonly bad = new Map<string, string>();
  private readonly folds: Record<string, boolean> = {};
  private live: { answer: HTMLElement; pic: HTMLElement; said: HTMLElement; error: HTMLElement; needs: HTMLButtonElement[] } | null = null;

  constructor(
    private readonly host: RunHost,
    private readonly d: SkpDoc,
    private readonly furn: FurnView,
  ) {
    this.draft = fresh(this.inch);
  }

  set(list: PlateList | null): void {
    if (list && list === this.list) return;
    this.turn++;
    [this.list, this.busy, this.no, this.size, this.form, this.needs, this.warned] = [list, '', 0, null, null, { low: 0, high: 0 }, ''];
    this.draw();
    if (list) void this.measure();
  }
  /** 가구를 다시 나눴다 */
  regroup(): void {
    if (!this.list) return;
    [this.no, this.size, this.form] = [0, null, null];
    void this.measure();
  }
  close(): void {
    this.turn++;
    this.busy = '';
  }
  async open(): Promise<void> {
    if (this.cabs) return;
    const got = await loadCabs();
    this.cabs = got.cabs;
    if (got.draft) this.draft = readDraft(got.draft, this.draft);
    this.draw();
  }
  /** 보관할 가구의 크기를 재는 중. 그사이 「이 가구 보관하기」를 눌러도 고른 가구가 보관되게 기다린다 */
  private measuring: Promise<void> = Promise.resolve();
  private measure(): Promise<void> {
    return (this.measuring = this.sizing());
  }
  private async sizing(): Promise<void> {
    const { turn } = this;
    try {
      const unit = await this.unitNow();
      if (turn !== this.turn || !unit) return this.draw();
      const size = (await this.seen(unit)).size;
      if (turn !== this.turn) return;
      this.no = unit.no;
      this.size = size;
      if (!this.form?.id) this.form = this.formOf(unit, size);
    } catch (e) {
      console.error(e);
    }
    this.draw();
  }
  private async unitNow(): Promise<Unit | null> {
    if (!(await this.furn.ready())) return null;
    const l = unitsOf(this.furn);
    return l.find((u) => u.no === this.no) ?? l.find((u) => u.no > 0) ?? l[0] ?? null;
  }
  private async seen(unit: Unit): Promise<KeepAsk & { size: number[] }> {
    const goods = await this.host.goods();
    const irons = goods && (await goods.ready()) ? ironsIn(goods.loads(), unit) : [];
    const metal = new Set(irons.flat());
    const own = unit.own.filter((i) => !metal.has(i));
    const g = standing(this.d, this.furn, own, unit);
    let r = g.next();
    while (!r.done) r = g.next();
    const { size, at: { right, front } } = r.value;
    return { own, irons, right: [right[0]!, right[1]!], front: [front[0]!, front[1]!], kits: await this.host.kits(), size };
  }
  private formOf(unit: Unit, size: readonly number[]): Form {
    const step = this.inch ? 76.2 : 50;
    const [w, d, tall] = size as [number, number, number];
    const still = (v: number): Limit => ({ lo: v, hi: v, step });
    const name = unit.name.length ? mixText(unit.name) : baseName(this.d.name).replace(/\.[^./\\]+$/, '');
    return { id: null, name: name.slice(0, NAME), kind: tall > 1500 ? 'tall' : d < 450 ? 'wall' : 'base', hand: 'none', lim: [{ lo: step * Math.max(1, Math.ceil((0.6 * w) / step - 1e-6)), hi: step * Math.ceil((1.3 * w) / step - 1e-6), step }, still(d), still(tall)] };
  }

  // ───────────────────────── 글 ─────────────────────────

  /** 618차: 귀에서 문과 서랍이 열리는 데 드는 폭. 지은 다음에야 안다 */
  private needs: Record<Row, number> = { low: 0, high: 0 };
  /** 옆 줄에 가린 것을 이미 말한 물음 */
  private warned = '';
  private get inch(): boolean {
    return ['in', 'ft', 'yd'].includes(plainUnit(this.d.units).name);
  }
  private get comma(): boolean {
    return usesDecimalComma(document.documentElement.lang || 'ko');
  }
  private readonly n = (mm: number): string => { const { per } = plainUnit(this.d.units); return fmtNum(mm / per, 1 + Math.ceil(Math.log10(per))); };
  private len(mm: number): string {
    return `${this.n(mm)} ${plainUnit(this.d.units).name}`;
  }
  private cabOf(id: string): Cab | null {
    return this.cabs?.find((c) => c.id === id) ?? null;
  }
  /** 줄에 놓인 것의 이름 */
  private itemName({ cab }: Item): Mixed {
    const c = this.cabOf(cab);
    return c ? [F(c.name)] : [GAPS[cab as keyof typeof GAPS] ?? '보관함에 없는 장'];
  }
  private sizeText([w, d, tall]: readonly number[]): string {
    return `${[w!, tall!, d!].map(this.n).join(' × ')} ${plainUnit(this.d.units).name}`;
  }
  private who(w: At, row: Row, own: readonly number[]): Mixed {
    return joinMixed(own.map((i): Mixed => mix`${F(fmtCount(i + 1))}. ${put(this.itemName(this.draft.walls[w][row][i]!))}`), ', ');
  }
  private failText(w: At, row: Row, f: Fail, { from, wide }: Solved): Mixed {
    const where = f.from < 0.05 && Math.abs(f.to - wide) < 0.05 ? null : mix`왼쪽 벽에서 ${F(this.n(from + f.from))} ~ ${F(this.len(from + f.to))} 사이`;
    const by = F(this.len(f.by));
    const says: Readonly<Record<Fail['why'], Mixed>> = {
      short: mix`모두 가장 좁게 해도 ${by} 모자랍니다`,
      long: mix`모두 가장 넓게 해도 ${by} 남습니다`,
      step: mix`폭을 바꾸는 걸음에 걸려 ${by} 맞지 않습니다`,
      order: ['정한 자리의 차례가 놓을 차례와 다릅니다'],
      mid: mix`정한 자리에서 벽이나 기둥, 옆의 것과 ${by} 겹칩니다`,
    };
    return joinMixed([...(where ? [where] : []), says[f.why], ...(f.own.length ? [this.who(w, row, f.own)] : [])]);
  }

  // ───────────────────────── 셈 ─────────────────────────

  /** 고를 수 있는 재질마다의 색: 보관함의 것과, 이 파일의 것 가운데 이름이 겹치지 않는 것 */
  private paints(): Map<string, readonly [number, number, number, number]> {
    const own = matsOf(this.cabs ?? []);
    return new Map([...own, ...this.d.materials.flatMap((m) => (own.has(m.name) || m.name === '기본 재질' ? [] : [[m.name, m.color] as const]))]);
  }
  private tallOf(row: Row, c: Cab): number {
    return (c.kind === 'tall' ? null : this.draft.long[row === 'low' ? 'lowH' : 'highH']) ?? c.size[2];
  }
  /** 새 깊이와 높이(그대로면 null). 키큰장은 바꾸지 않고, ㄱ자 장은 깊이를 바꾸지 않는다 */
  private toOf(row: Row, c: Cab): [N, N] {
    const { long } = this.draft;
    return ([[1, row === 'low' ? long.lowD : long.highD], [2, row === 'low' ? long.lowH : long.highH]] as const).map(([a, v]) => (c.kind === 'tall' || (a === 1 && ellOf(c.body)) || v === null || Math.abs(v - c.size[a]) < 0.05 ? null : v)) as [N, N];
  }
  private deepOf(row: Row, c: Cab): number {
    return this.toOf(row, c)[0] ?? c.size[1];
  }
  private baseOf(row: Row, c: Cab): number {
    const { long } = this.draft;
    return row === 'high' ? long.hang! : c.body.low > 20 ? 0 : long.legs!;
  }
  private cabsIn(w: At, row: Row): Cab[] {
    return this.draft.walls[w][row].flatMap((x) => this.cabOf(x.cab) ?? []);
  }
  /** 채울 벽들 */
  private get used(): readonly At[] {
    return this.draft.two ? [0, 1] : [0];
  }
  /** 그 벽에서 귀가 있는 끝 */
  private endOf(w: At): At {
    return w ? ((1 - this.draft.corner.at) as At) : this.draft.corner.at;
  }
  /** 두 벽에 다 놓을 것이 있는 줄만 귀에서 만난다 */
  private meets(row: Row): boolean {
    return this.draft.two && this.draft.walls.every((w) => w[row].some((x) => this.cabOf(x.cab)));
  }
  /** 줄 하나를 나눈다. low: 벽마다의 아래 줄의 답(위 줄일 때), mate: 귀까지 가는 옆 줄의 답 */
  private solve(w: At, row: Row, frames: readonly Framed[], low: readonly Solved[], mate: Solved | null): Solved {
    const { draft } = this;
    const { long, corner } = draft;
    const wall = draft.walls[w];
    const items = wall[row];
    if (!items.length || wall.wide === null || !frames[w] || !this.cabs || items.some((x) => !this.cabOf(x.cab) && !(x.cab in GAPS))) return NONE;
    if (items.some((x) => !this.cabOf(x.cab) && x.wide === null)) return { ...NONE, bad: [['빈 자리에는 폭을 넣으세요.']] };
    const cabs = this.cabsIn(w, row);
    const bad: Mixed[] = [];
    for (const c of new Set(cabs)) this.toOf(row, c).forEach((v, k) => { const a = (k + 1) as 1 | 2; const { lo, hi, step } = c.lim[a]; const off = v === null ? 0 : (v - lo) / step; if (v !== null && (v < lo - 0.05 || v > hi + 0.05 || Math.abs(off - Math.round(off)) * step > 0.05)) bad.push(mix`${F(c.name)}: ${put([a === 1 ? '깊이' : '높이'])} ${F(this.len(v))} · 보관함의 한계(${F(this.n(lo))} ~ ${F(this.len(hi))})나 걸음에 맞지 않습니다.`); });
    const [z0, z1] = cabs.reduce(([a, b], c) => { const z = this.baseOf(row, c); return [Math.min(a, z), Math.max(b, z + this.tallOf(row, c))]; }, [Infinity, 0]);
    if (wall.tall !== null && z1 > wall.tall + 0.05) bad.push(mix`천장보다 ${F(this.len(z1 - wall.tall))} 높습니다.`);
    // ── 귀 ──
    const [end, other] = [this.endOf(w), (1 - w) as At];
    const own = this.meets(row) ? corner[row] === w : null;
    const deep = cabs.reduce((m, c) => Math.max(m, this.deepOf(row, c)), 0);
    const range = z1 > 0 ? rangeOf(frames[w]!, Math.min(z0, z1), z1, deep, own === null ? null : { at: end, push: frames[other]!.frame.push, own }) : ([...frames[w]!.ends] as [number, number]);
    if (!range) return { ...NONE, own, bad: [['가구의 위나 아래가 잰 높이에서 너무 멀어 그 자리의 폭을 모릅니다. 바닥 가까이와 천장 가까이에서도 재세요.']] };
    const [from, wide] = [range[0], range[1] - range[0]];
    const last = end ? items.length - 1 : 0;
    const corner_ = this.cabOf(items[last]!.cab);
    const ell = own && corner_ && ellOf(corner_.body) ? last : -1;
    /** 귀에서 잰 자리 → 줄의 자리 */
    const far = (a: number, b: number): [number, number] => (end ? [wide - b, wide - a] : [a, b]);
    // 창은 아래장의 위에 있으면 줄을 가르지 않는다. 키큰장이 그 앞에 놓이면 말한다(veil)
    const most = cabs.reduce((m, c) => (c.kind === 'tall' ? m : Math.max(m, this.baseOf(row, c) + this.tallOf(row, c))), 0) || z1;
    const spots = wall.things.flatMap((t) => (t.x === null || t.w === null ? [] : [{ t, x: t.x + frames[w]!.ends[0] - from, w: t.w }]));
    const blocks = spots.flatMap(({ t, x, w: long_ }): Block[] => ((t.z ?? 0) >= (t.kind === 'post' ? z1 : most) - 0.05 || (t.h !== null && (t.z ?? 0) + t.h <= z0 + 0.05) ? [] : [{ from: x, to: x + long_, kind: t.kind === 'post' ? 'post' : 'open' }]));
    let away = 0;
    // 619차: 직각이 아닌 귀에서는 옆 줄의 앞면까지가 깊이마다 다르다. 옆 벽의 뒷줄(줄의 시작)에서 잰다
    const { tilt } = frames[w]!;
    const aside = frames[other]?.frame.push ?? 0;
    const beyond = (front: number): number => reach(aside + front, frames[w]!.frame.push + deep, tilt) - aside * Math.hypot(1, tilt);
    if (own === false && mate) {
      const l = draft.walls[other][row];
      if (mate.ell >= 0) away = this.cabOf(l[mate.ell]!.cab)!.size[1];
      else if (mate.plan) {
        // 이 줄의 깊이 안에 든 것의 앞면. 빈 자리는 옆의 장과 같은 깊이로 본다
        const span = tilt ? reach(deep, this.cabsIn(other, row).reduce((m, c) => Math.max(m, this.deepOf(row, c)), 0), tilt) : deep;
        const near = mate.plan.list.filter((p) => (this.endOf(other) ? mate.wide - p.x - p.w : p.x) < span - 0.05).flatMap((p) => { const c = this.cabOf(l[p.i]!.cab); return c ? [this.deepOf(row, c)] : []; });
        away = near.length ? near.reduce((m, v) => Math.max(m, v), 0) : this.cabsIn(other, row).reduce((m, c) => Math.max(m, this.deepOf(row, c)), 0);
        if (away) away = beyond(away);
      }
      const [a, b] = far(0, away);
      if (away) blocks.push({ from: a, to: b, kind: mate.ell >= 0 ? 'butt' : 'face' });
    }
    if (row === 'high') {
      const tall = (c: Cab | null): boolean => !!c && this.baseOf('low', c) + this.tallOf('low', c) > z0 + 0.05;
      const shift = low[w]!.from - from;
      for (const p of low[w]!.plan?.list ?? []) if (tall(this.cabOf(wall.low[p.i]!.cab))) blocks.push({ from: p.x + shift, to: p.x + p.w + shift, kind: 'cab' });
      // 옆 벽의 귀에 선 키큰장
      const side = this.draft.two ? low[other]! : NONE;
      for (const p of side.plan?.list ?? []) { const c = this.cabOf(draft.walls[other].low[p.i]!.cab); const [a, b] = far(0, c ? beyond(this.deepOf('low', c)) : 0); if (c && tall(c) && (this.endOf(other) ? side.wide - p.x - p.w : p.x) < deep) blocks.push({ from: a, to: b, kind: 'face' }); }
    }
    const wants = items.map((x, i): Want => { const c = this.cabOf(x.cab); return { cab: x.cab, std: c?.size[0] ?? x.wide!, limit: i === ell ? null : (c?.lim[0] ?? null), wide: x.wide, mid: x.mid === null ? null : x.mid + frames[w]!.ends[0] - from }; });
    const lines = row === 'high' && low[w]!.plan ? [...new Set(low[w]!.plan!.list.flatMap((p) => [p.x, p.x + p.w]).map((v) => v + low[w]!.from - from))] : [];
    const edge: Edge = own ? (ell >= 0 ? 'butt' : 'own') : 'wall';
    const { plans, fail } = planOf(wide, wants, blocks, { least: long.least!, most: long.most!, corner: corner.gap ?? this.needs[row] }, lines, end ? ['wall', edge] : [edge, 'wall']);
    const plan = bad.length ? null : (plans.find((p) => p.way === wall.way[row]) ?? plans[0] ?? null);
    const veil = (plan?.list ?? []).flatMap((p) => { const c = this.cabOf(items[p.i]!.cab); return c?.kind === 'tall' && spots.some(({ t, x, w: long_ }) => t.kind === 'window' && Math.min(x + long_, p.x + p.w) - Math.max(x, p.x) > 0.05 && (t.z ?? 0) < this.baseOf(row, c) + c.size[2] - 0.05) ? [p.i] : []; });
    return { from, wide, away, own, ell, plans, fail, plan, bad, veil };
  }
  private solved(): Answer {
    const { draft, used } = this;
    if (used.some((w) => draft.walls[w].wide === null)) return { frames: [], rows: used.map(() => ({ low: NONE, high: NONE })) };
    const top = used.reduce<number>((m, w) => ROWS_.reduce<number>((n, row) => this.cabsIn(w, row).reduce((k, c) => Math.max(k, this.baseOf(row, c) + this.tallOf(row, c)), n), m), 0);
    const frames = framesOf(used.map((w) => ({ site: draft.walls[w].site, wide: draft.walls[w].wide! })), draft.corner.at, top || 2000, this.squared());
    /** 귀까지 가는 줄부터 */
    const both = (row: Row, low: readonly Solved[]): Solved[] => {
      const out: Solved[] = used.map(() => NONE);
      const first = draft.two ? draft.corner[row] : 0;
      for (const w of draft.two ? [first, (1 - first) as At] : [first]) out[w] = this.solve(w, row, frames, low, w === first ? null : out[first]!);
      return out;
    };
    const low = both('low', []);
    const high = both('high', low);
    return { frames, rows: used.map((w) => ({ low: low[w]!, high: high[w]! })) };
  }
  /** 619차: 귀에 ㄱ자 장을 놓았나: 그 장이 직각이라 옆 벽도 직각으로 놓는다 */
  private squared(): boolean {
    const { walls, corner } = this.draft;
    return ROWS_.some((row) => { const l = walls[corner[row]][row]; const c = this.meets(row) && l.length ? this.cabOf(l[this.endOf(corner[row]) ? l.length - 1 : 0]!.cab) : null; return !!c && !!ellOf(c.body); });
  }
  /** 채울 것이 있고 다 채웠나 */
  private ready({ rows, frames }: Answer): boolean {
    let any = false;
    for (const [w, s] of rows.entries()) for (const row of ROWS_) {
      const items = this.draft.walls[w as At][row];
      if (items.length && !s[row].plan) return false;
      any ||= (s[row].plan?.list ?? []).some((p) => this.cabOf(items[p.i]!.cab));
    }
    return any && frames.length > 0;
  }
  /** 뒤집어 놓나: 귀의 ㄱ자 장은 귀에 맞는 쪽으로 */
  private flipped(w: At, row: Row, i: number, s: Solved): boolean {
    const x = this.draft.walls[w][row][i]!;
    const c = this.cabOf(x.cab);
    return c && i === s.ell ? ellOf(c.body)!.at !== this.endOf(w) : x.flip;
  }
  private handOf(c: Cab, flip: boolean): Hand {
    return !flip || c.hand === 'none' ? c.hand : c.hand === 'left' ? 'right' : 'left';
  }
  /** 상판이 놓일 자리(그 벽의 X): 높이가 같은 아래장과 지나가는 빈 자리가 이어진 데마다 한 판. 얕은 기둥은 지나가며 따낸다 */
  private tops({ rows, frames }: Answer): { w: At; from: number; to: number; z: number; deep: number; ends: [boolean, boolean]; posts: Post[]; butt?: { at: At; front: number } }[] {
    const { draft } = this;
    const { long, on } = draft;
    if (!on.top) return [];
    interface Spot { p: Placed; c: Cab | null; through: boolean; z: N; deep: number }
    const all = rows.map(({ low: s }, k): ReturnType<RunView['tops']> => {
      const w = k as At;
      const { plan, from: x0 } = s;
      const { things, low } = draft.walls[w];
      const { push } = frames[w]?.frame ?? { push: 0 };
      const out: ReturnType<RunView['tops']> = [];
      const mate = s.own === false ? rows[1 - w]!.low : null;
      const cornerCab = mate && mate.ell >= 0 ? this.cabOf(draft.walls[(1 - w) as At].low[mate.ell]!.cab) : null;
      for (const x of plan?.spans ?? []) {
        const l = x.own.map((i): Spot => { const p = plan!.list.find((q) => q.i === i)!; const c = this.cabOf(low[i]!.cab); return { p, c, through: low[i]!.cab === '-', z: c && c.kind !== 'tall' ? this.baseOf('low', c) + this.tallOf('low', c) : null, deep: c ? (i === s.ell ? ellOf(c.body)!.long : this.deepOf('low', c)) : 0 }; });
        /** 옆이 키큰장이고 그 사이가 필러면 키큰장까지 */
        const beside = (q: Spot | undefined, edge: number, end: number): number => { const at = q?.c ? (end > 0 ? q.p.x : q.p.x + q.p.w) : null; return at !== null && Math.abs(at - edge) <= long.most! + 0.05 ? at : edge; };
        let from = 0;
        while (from < l.length) {
          const z = l.slice(from).find((q) => q.z !== null || !q.through)?.z ?? null;
          let to = from;
          while (to < l.length && (l[to]!.through || (l[to]!.z !== null && z !== null && Math.abs(l[to]!.z! - z) < 0.5))) to++;
          const run = l.slice(from, to);
          if (z !== null && run.some((q) => q.z !== null)) {
            const [a, b] = [run[0]!, run.at(-1)!];
            const [first, last] = [!from && !x.open[0], to === l.length && !x.open[1]];
            const [p, q] = [first ? x.from : beside(l[from - 1], a.p.x, -1), last ? x.to : beside(l[to], b.p.x + b.p.w, 1)];
            const legs = cornerCab && ((this.endOf(w) ? last : first)) ? [ellOf(cornerCab.body)!.side] : [];
            out.push({ w, from: x0 + p, to: x0 + q, z, deep: push + [...run.map((r) => r.deep), ...legs].reduce((m, v) => Math.max(m, v), 0) + long.out!, ends: [first && p < 0.05, last && q > s.wide - 0.05], posts: [] });
          }
          from = Math.max(to, from + 1);
        }
      }
      // 얕은 기둥은 앞으로 지나간다
      for (const t of things) {
        if (t.kind !== 'post' || t.x === null || t.w === null || t.d === null) continue;
        const [a, b] = [t.x + frames[w]!.ends[0], t.x + t.w + frames[w]!.ends[0]];
        const hits = (q: (typeof out)[number]): boolean => t.d! + long.room! < q.deep - FRONT && (t.h === null || (t.z ?? 0) + t.h > q.z) && (t.z ?? 0) < q.z + long.topT!;
        const at = out.findIndex((q, i) => Math.abs(q.to - a) < 0.05 && !!out[i + 1] && Math.abs(out[i + 1]!.from - b) < 0.05 && Math.abs(out[i + 1]!.z - q.z) < 0.5);
        const post = { from: a - long.room!, to: b + long.room!, deep: t.d + long.room! };
        if (at >= 0) { const [p, q] = [out[at]!, out[at + 1]!]; const one = { ...p, to: q.to, deep: Math.max(p.deep, q.deep), ends: [p.ends[0], q.ends[1]] as [boolean, boolean], posts: [...p.posts, ...q.posts, post] }; if (hits(one)) out.splice(at, 2, one); }
        // 벽에 붙은 기둥: 상판의 끝에서 귀를 따낸다
        else for (const q of out) { if (!hits(q)) continue; if (Math.abs(q.from - b) < 0.05 && t.x < 0.05) { [q.from, q.ends[0]] = [frames[w]!.ends[0], true]; q.posts.push(post); } else if (Math.abs(q.to - a) < 0.05 && b > frames[w]!.ends[1] - 0.05) { [q.to, q.ends[1]] = [frames[w]!.ends[1], true]; q.posts.push(post); } }
      }
      return out;
    });
    // 귀: 귀까지 간 상판의 앞에 옆 벽의 상판을 맞댄다
    all.forEach((l, k) => {
      const w = k as At;
      const s = rows[w]!.low;
      if (s.own !== false || !l.length) return;
      const [end, other] = [this.endOf(w), (1 - w) as At];
      const x = end ? l.at(-1)! : l[0]!;
      const near = end ? s.from + s.wide - s.away : s.from + s.away;
      if (Math.abs((end ? x.to : x.from) - near) > 0.05) return;
      const hit = all[other]!.find((q) => q.ends[this.endOf(other)] && Math.abs(q.z - x.z) < 0.5);
      if (!hit) return;
      const line = frames[w]!.ends[end];
      if (end) x.to = line - hit.deep; else x.from = line + hit.deep;
      if (frames[w]!.tilt) { x.butt = { at: end, front: hit.deep }; const far_ = reach(hit.deep, 0, frames[w]!.tilt); if (end) x.to = line - far_; else x.from = line + far_; }
    });
    return all.flat();
  }
  /** 623차: 귀가 직각이 아닌데 ㄱ자 장을 놓은 옆 벽에서 줄마다 장이 선 데(그 벽의 X). 붙어 선 장은 한 데로 */
  private wedges({ rows, frames }: Answer): { row: Row; from: number; to: number; z0: number; z1: number }[] {
    if (!frames[1]?.skew) return [];
    const { walls, long } = this.draft;
    const end = this.endOf(1);
    return ROWS_.flatMap((row) => {
      const [mate, one] = [rows[0]![row], rows[1]![row]];
      const box = (c: Cab, from: number, to: number): { row: Row; from: number; to: number; z0: number; z1: number } => ({ row, from, to, z0: this.baseOf(row, c), z1: this.baseOf(row, c) + this.tallOf(row, c) });
      const out = (one.plan?.list ?? []).flatMap((p) => { const c = this.cabOf(walls[1][row][p.i]!.cab); return c ? [box(c, one.from + p.x, one.from + p.x + p.w)] : []; });
      // 이 벽의 줄에 놓은 ㄱ자 장의 옆 다리도 옆 벽을 따라간다
      const ell = mate.plan && mate.own && mate.ell >= 0 ? this.cabOf(walls[0][row][mate.ell]!.cab) : null;
      const at = frames[1]!.ends[end] + (end ? -1 : 1) * frames[0]!.frame.push;
      if (ell) out.push(end ? box(ell, at - ell.size[1], at) : box(ell, at, at + ell.size[1]));
      out.sort((a, b) => a.from - b.from);
      return out.reduce<typeof out>((l, x) => { const last = l.at(-1); if (last && x.from - last.to <= long.most! + 0.05 && Math.abs(x.z0 - last.z0) < 0.5 && Math.abs(x.z1 - last.z1) < 0.5) last.to = x.to; else l.push({ ...x }); return l; }, []);
    });
  }
  /** 덮는 판들: 위장은 밑에서, 상판이 없는 아래 줄은 위에서 보인다 */
  private covers(s: Answer): NonNullable<RunAsk['covers']> {
    const { on, long } = this.draft;
    if (!on.cover) return [];
    const at = (1 - this.endOf(1)) as At;
    return this.wedges(s).flatMap(({ row, from, to, z0, z1 }) => {
      if (row === 'low' && this.tops(s).some((x) => x.w === 1 && Math.abs(x.z - z1) < 0.5)) return [];
      const z = row === 'high' ? z0 : z1 - long.thick!;
      return coverRings(s.frames[1]!, from, to, { at, z }).map((ring) => ({ z, ring, wall: 1 as const }));
    });
  }
  private wedgeText(s: Answer): Mixed[] {
    const l = this.wedges(s);
    if (!l.length) return [];
    const { at } = s.frames[1]!.skew!;
    const xs = l.flatMap((x) => [x.from, x.to]).sort((a, b) => Math.abs(a - at) - Math.abs(b - at));
    const [near, far] = [behind(s.frames[1]!, xs[0]!), behind(s.frames[1]!, xs.at(-1)!)];
    if (Math.max(near, far) < 1) return [];
    const tops = this.tops(s).some((x) => x.w === 1);
    const n = this.covers(s).length;
    return [
      mix`귀가 직각이 아닌데 ㄱ자 장은 직각이라, 옆 벽의 장 뒤가 벽에서 쐐기 모양으로 떨어집니다: 귀 쪽 ${F(this.len(Math.max(0, near)))}, 먼 쪽 ${F(this.len(Math.max(0, far)))}`,
      ...(tops ? [['상판의 뒤는 벽을 따라 비스듬히 깎아 그 위를 덮습니다.']] : []),
      ...(n ? [[`덮는 판 ${fmtCount(n)}장을 더합니다.`]] : l.some((x) => x.row === 'high') || !tops ? [['상판이 덮지 않는 데는 비어 있습니다. 「장 뒤의 빈 데를 판으로 덮기」를 고르면 판을 더합니다.']] : []),
    ];
  }
  private runAsk(s: Answer): RunAsk {
    const { draft } = this;
    const { long, on } = draft;
    const used: Cab[] = [];
    const items: RunAsk['items'] = [];
    const spans: RunAsk['spans'] = [];
    const corner: NonNullable<RunAsk['corner']> = { at: draft.corner.at, ends: [0, 0], low: null, high: null };
    for (const [k, rows] of s.rows.entries()) for (const row of ROWS_) {
      const w = k as At;
      const one = rows[row];
      const { plan, from, own, ell, wide, away } = one;
      const list = draft.walls[w][row];
      if (!plan) continue;
      const at = new Map<number, RunAsk['spans'][number]['row'][number]>();
      for (const p of plan.list) {
        const c = this.cabOf(list[p.i]!.cab);
        if (!c) { if (list[p.i]!.cab === '-') at.set(p.i, [from + p.x, p.w]); continue; }
        if (!used.includes(c)) used.push(c);
        const [deep, tall] = this.toOf(row, c);
        const flip = this.flipped(w, row, p.i, one);
        const hand = this.handOf(c, flip);
        at.set(p.i, items.push({ cab: used.indexOf(c), at: [from + p.x, this.baseOf(row, c)], to: [Math.abs(p.w - c.size[0]) < 0.05 ? null : p.w, deep, tall], name: `${c.name} ${this.n(p.w).replace(/[^\d.,]/g, '')}`, ...(w ? { wall: 1 as const } : {}), ...(flip ? { flip: true as const } : {}), ...(hand === 'none' ? {} : { hand }) }) - 1);
      }
      const end = this.endOf(w);
      const edge = own ? (end ? wide : 0) : end ? wide - away : away;
      for (const x of plan.spans) spans.push({ from: from + x.from, to: from + x.to, open: x.open, row: x.own.flatMap((i) => (at.has(i) ? [at.get(i)!] : [])), ends: [x.from < 0.05, x.to > wide - 0.05], ...(w ? { wall: 1 as const } : {}), ...(row === 'high' ? { high: true as const } : {}), ...(own !== null && Math.abs((end ? x.to : x.from) - edge) < 0.05 ? { corner: true as const } : {}) });
      if (own) corner[row] = { own: w, ell: ell < 0 ? null : (({ long: a, side }): { long: number; side: number } => ({ long: a, side }))(ellOf(this.cabOf(list[ell]!.cab)!.body)!) };
    }
    const mats = this.paints();
    const paint = (name: string): { mat: string; color?: [number, number, number, number] } => { const c = mats.get(name); return { mat: name, ...(c ? { color: [...c] as [number, number, number, number] } : {}) }; };
    const tops = this.tops(s);
    const name = (k: string): string => mixText(mix`${F(uiText(k))}({0})`);
    const covers = this.covers(s);
    // 곧은 벽 하나에 따낼 것이 없으면 네모다
    const plain = !draft.two && !draft.walls[0].site;
    const rings = tops.filter((x) => !plain || x.posts.length).map((x) => ({ z: x.z, ring: topRing(s.frames[x.w]!, x.from, x.to, x.ends, x.deep, x.z, x.posts, x.butt), ...(x.w ? { wall: 1 as const } : {}) }));
    s.frames.forEach((f, w) => { corner.ends[w as At] = f.ends[this.endOf(w as At)]; });
    return {
      units: this.d.scene.units as string, cabs: used.map((c) => c.body), items, spans, rules: { least: Math.max(1, long.least!), most: long.most!, inset: long.inset!, sides: on.sides, between: on.sides, kick: on.kick }, panel: { ...paint(draft.mat), thick: long.thick! },
      ...(plain ? {} : { walls: s.frames.map((f) => f.frame) }), ...(corner.low || corner.high ? { corner: { ...corner, ...(s.frames[0]!.tilt ? { tilt: s.frames[0]!.tilt } : {}) } } : {}),
      top: tops.length ? { ...paint(draft.topMat), thick: long.topT!, spans: tops.filter((x) => plain && !x.posts.length).map((x) => [x.from, x.to, x.z, x.deep]), ...(rings.length ? { rings } : {}) } : null, ...(covers.length ? { covers } : {}), names: { left: name('왼쪽 필러'), right: name('오른쪽 필러'), between: name('장 사이 필러'), kick: name('걸레받이'), top: uiText('상판'), inleft: name('왼쪽 귀 필러'), inright: name('오른쪽 귀 필러'), ...(covers.length ? { cover: uiText('덮는 판') } : {}) },
    };
  }

  // ───────────────────────── 보관하고 짓기 ─────────────────────────

  private bar(f: number): void {
    const bar = this.body?.querySelector('progress');
    if (bar) bar.value = f;
  }
  private async keep(): Promise<void> {
    await this.measuring;
    const { form } = this;
    if (!form || this.busy || !this.cabs) return;
    [this.said, this.failed] = [[], []];
    if (!form.name.trim()) { this.failed = ['장의 이름을 먼저 넣으세요.']; this.draw(); return this.land('form-name'); }
    if ([...this.bad.keys()].some((k) => k.startsWith('form-')) || form.lim.some((l) => l.hi < l.lo - 1e-6)) { this.failed = ['가장 크게는 가장 작게보다 작을 수 없습니다.']; this.draw(); return this.land('form-0-lo'); }
    const was = this.cabs;
    if (form.id) {
      this.cabs = was.map((c) => (c.id === form.id ? { ...c, name: form.name.trim(), kind: form.kind, hand: form.hand, lim: structuredClone(form.lim) } : c));
      const { name } = form;
      this.form = null;
      await this.stored(was, mix`${F(name)}: 고쳤습니다`);
      void this.measure();
      return this.land('keep');
    }
    const turn = ++this.turn;
    const alive = (): boolean => turn === this.turn;
    this.busy = 'keep';
    this.draw();
    try {
      const unit = await this.unitNow();
      if (!alive()) return;
      if (!unit) throw new Error('보관할 가구가 없음');
      const { size, ...ask } = await this.seen(unit);
      if (!alive()) return;
      const got = await this.host.keep(ask, (f) => { if (alive()) this.bar(f); });
      if (!alive()) return;
      this.busy = '';
      if ('why' in got || !got.cab) this.failed = 'why' in got ? got.why : ['이 가구의 모양을 보관하지 못했습니다.'];
      else {
        const one: Cab = { id: crypto.randomUUID(), name: form.name.trim(), kind: form.kind, hand: form.hand, size: size as Cab['size'], lim: structuredClone(form.lim), body: got.cab };
        const { cabs, added } = joinCabs(this.cabs, [one], () => crypto.randomUUID());
        this.cabs = cabs;
        await this.stored(was, added.length ? mix`${F(added[0]!.name)}: 보관했습니다` : ['이미 보관한 장과 같습니다.']);
      }
    } catch (e) {
      console.error(e);
      if (!alive()) return;
      [this.busy, this.failed] = ['', ['이 가구의 모양을 보관하지 못했습니다.']];
    }
    this.draw();
    this.land('keep');
  }
  private async stored(was: readonly Cab[], said: Mixed): Promise<void> {
    const ok = await saveCabs(this.cabs!, was);
    this.said = ok ? said : ['적은 것을 이 브라우저에 기억하지 못했습니다. 이 창에서만 씁니다.'];
    this.draw();
  }
  private save(): void {
    const name = nameOf(this.d.name, '-cabinets.json');
    downloadBlob(new Blob([cabsFile(this.cabs!)], { type: 'application/json' }), name);
    this.said = [F(name)];
    this.draw();
    this.land('export');
  }
  private async load(file: File): Promise<void> {
    const got = readCabs(await file.text().catch(() => ''));
    if (!this.cabs) return;
    if (!got) { [this.said, this.failed] = [[], ['장의 보관함을 저장한 파일이 아닙니다.']]; this.draw(); return this.land('import'); }
    const was = this.cabs;
    const { cabs, added } = joinCabs(was, got, () => crypto.randomUUID());
    this.cabs = cabs;
    this.failed = [];
    await this.stored(was, [`장 ${fmtCount(added.length)}개를 더했습니다`]);
    this.land('import');
  }
  private stopText(name: string, r: SizeReport): Mixed {
    const why: Readonly<Record<SizeStop['why'], string>> = { room: '늘릴 칸을 찾지 못했습니다. 부품이 서로 너무 가깝습니다.', span: '칸 하나가 없어집니다', part: '남는 크기가 없습니다', out: '구멍이나 홈이 판 밖으로 나갑니다', hit: '옮긴 구멍이나 홈이 다른 것과 겹치거나 지나칩니다', iron: '달린 철물보다 좁아집니다', skew: '비스듬히 놓여 늘릴 수 없습니다', dense: '윤곽이 휘거나 촘촘해 늘릴 데를 알 수 없습니다', curve: '둥근 데가 늘릴 자리에 걸칩니다', bend: '면이 평평하지 않게 됩니다', tilt: '비스듬히 놓여 두께를 바꿀 수 없습니다', miter: '두께가 달라지면 비스듬히 켠 면의 각이 달라집니다', lost: '지은 모양을 부품으로 다시 읽지 못했습니다' };
    return mix`${F(name)}: ${F([...new Set(r.stops.map((x) => x.why))].map((w) => uiText(why[w])).join(', '))}`;
  }
  /** 귀마다: 필러의 폭과 그 폭을 정한 것, 가린 것 */
  private cornerText(ask: RunAsk, x: NonNullable<RunMade['corners']>[number]): Mixed {
    const name = F(ask.items[x.item]!.name);
    const how: Mixed[] = [x.shut ? ['닫은 채로 옆 줄의 손잡이와'] : x.deg === null ? ['서랍을 다 뺄 때'] : mix`문을 ${F(fmtNum(x.deg, 1))}° 열 때`, ...(x.guess ? [['경첩을 찾지 못해 그쪽으로도 열어 봄']] : [])];
    if (x.blocked) return mix`${name}: 문이나 서랍이 옆 벽의 장에 ${F(this.len(x.by))} 가립니다`;
    const head = [x.high ? '위 줄의 귀' : '아래 줄의 귀'];
    if (x.gap + x.by < 0.05) return joinMixed([mix`${put(head)}: 필러 ${F(this.len(x.gap))}`, ['열 때 걸리는 것이 없음']]);
    return joinMixed([x.by > 0.05 ? mix`${put(head)}: 필러 ${F(this.len(x.gap))}, ${F(this.len(x.gap + x.by))}보다 넓어야 함` : mix`${put(head)}: 필러 ${F(this.len(x.gap))}, 드는 폭 ${F(this.len(Math.max(0, x.gap + x.by)))}`, mix`가장 많이 드는 것: ${name}`, ...how]);
  }
  /**
   * 짓는다. 귀의 필러를 비웠으면 문과 서랍이 열리는 가장 좁은 폭을 찾는다: 모자라면 넓혀 다시 나누고, 남으면 그만큼 좁혀 본다. 폭이 달라지면 귀 옆의 장의 폭도 달라져 드는 폭이 바뀌므로, 좁힌 나눔에서 다시 모자라면 넓은 것을 쓴다.
   * tight: 띄우면 들어가지 않는다. alive가 거짓이면 null
   */
  private async build(step: (f: number) => void, alive: () => boolean): Promise<{ ask: RunAsk; got: MeshFile | { why: Mixed }; tight?: true } | null> {
    const { long, corner } = this.draft;
    type Built = { ask: RunAsk; got: MeshFile; needs: Record<Row, number> };
    let best: Built | null = null;
    let ask = this.runAsk(this.solved());
    for (let k = 0; ; k++) {
      const got = await this.host.make(ask, step);
      if (!alive()) return null;
      const corners = 'why' in got || !got.made ? null : (got.run?.corners ?? []).filter((x) => !x.blocked);
      if (corner.gap !== null || !corners || 'why' in got) return best ?? { ask, got };
      const now = { ...this.needs };
      const wide = (row: Row): number => Math.max(long.least!, now[row]);
      const move = (l: typeof corners): void => { for (const x of l) { const row = x.high ? 'high' : 'low'; this.needs[row] = Math.max(long.least!, Math.ceil(2 * (wide(row) + x.by) - 1e-6) / 2); } };
      const short = corners.filter((x) => x.by > 0.05);
      if (short.length && best) { this.needs = best.needs; return best; }
      if (!short.length) best = { ask, got, needs: now };
      const loose = corners.filter((x) => x.by < -0.55 && wide(x.high ? 'high' : 'low') > long.least! + 0.55);
      if (k > 7 || (!short.length && !loose.length)) return { ask, got };
      move(short.length ? short : loose);
      const next = this.solved();
      if (!this.ready(next)) { if (!best) return { ask, got, tight: true }; this.needs = best.needs; return best; }
      ask = this.runAsk(next);
    }
  }
  private async make(gather: boolean): Promise<void> {
    if (this.busy || !this.ready(this.solved())) return;
    const turn = ++this.turn;
    const alive = (): boolean => turn === this.turn;
    [this.busy, this.failed, this.said, this.notes] = ['make', [], [], []];
    this.draw();
    try {
      const made = await this.build((f) => { if (alive()) this.bar(f); }, alive);
      if (!made || !alive()) return;
      this.busy = '';
      const { ask, got } = made;
      if ('why' in got) this.failed = got.why;
      else if (got.run?.stops.length || !got.made) {
        this.failed = ['이 폭으로 지을 수 없는 장이 있습니다. 보관함에서 그 장의 한계를 고치거나 폭을 따로 정하세요.'];
        this.notes = (got.run?.stops ?? []).map(({ item, report }) => this.stopText(ask.items[item]!.name, report));
      } else {
        const corners = got.run!.corners ?? [];
        this.notes = [...corners.map((x) => this.cornerText(ask, x)), ...got.run!.notes.map(({ item }): Mixed => mix`${F(ask.items[item]!.name)}: 늘어난 만큼 철물이나 구멍을 살피세요. 이 장을 보관한 파일의 「크기를 바꾼 가구」에서 같은 크기로 지으면 어디인지 나옵니다.`)];
        const key = JSON.stringify([ask.items, ask.spans, ask.rules, ask.top, ask.panel, ask.cabs.map((c) => c.tris.length), ...(ask.walls ? [ask.walls, ask.corner] : [])]);
        const name = [uiText('채운 벽'), this.used.map((w) => this.n(this.draft.walls[w].wide!).replace(/[^\d.,]/g, '')).join(' × ')].join(' ');
        if (made.tight) this.failed = ['귀에서 문과 서랍이 열릴 만큼 띄우면 들어가지 않습니다. 장의 폭이나 수를 줄이거나 귀의 필러의 폭을 정하세요.'];
        else if (corners.some((x) => x.blocked) && this.warned !== key) {
          this.warned = key;
          this.failed = ['옆 벽의 장에 가려 열리지 않는 문이나 서랍이 있습니다. 귀에 ㄱ자 장이나 막힌 쪽이 있는 장을 놓으세요. 그대로 쓰려면 한 번 더 누르세요.'];
        } else if (gather) {
          const why = await this.host.gather(got, name, key, ask);
          if (!alive()) return;
          if (why) this.failed = why;
          else this.said = ['「여러 현장 함께 재단」에 더했습니다'];
        } else this.host.open(got, name, key, ask);
      }
    } catch (e) {
      console.error(e);
      if (!alive()) return;
      [this.busy, this.failed] = ['', ['가구를 짓지 못했습니다.']];
    }
    this.draw();
    this.land(gather ? 'gather' : 'open');
  }

  // ───────────────────────── 화면 ─────────────────────────

  render(host: HTMLElement): void {
    if (!this.list) return;
    this.body = h('div', { class: 'nest run' });
    host.append(groupSection('우리 장으로 벽 채우기', this.body));
    this.draw();
  }
  private land(key: string): void {
    const to = [...(this.body?.querySelectorAll<HTMLElement>('[data-run]') ?? [])].find((x) => x.dataset.run === key);
    to?.focus({ preventScroll: true });
    if (to) queueMicrotask(() => to.scrollIntoView?.({ block: 'nearest' }));
  }
  private button(key: string, name: string, run: () => void, off = false, label?: string): HTMLButtonElement {
    const b = h('button', { class: 'mini-btn', type: 'button', 'data-run': key, disabled: off || !!this.busy, ...(label ? { 'aria-label': label, 'data-i18n-keep': 'aria-label' } : {}) }, name);
    b.addEventListener('click', run);
    return b;
  }
  private field(name: string, x: HTMLElement): HTMLElement {
    return h('label', { class: 'nest-field' }, h('span', {}, name), x);
  }
  private longField(name: string, x: HTMLElement): HTMLElement {
    return h('label', { class: 'nest-field' }, h('span', SKIP, `${uiText(name)}(${plainUnit(this.d.units).name})`), x);
  }
  private select(key: string, options: readonly (readonly [string, Mixed])[], value: string, set: (v: string) => void, label?: string): HTMLSelectElement {
    const x = h('select', { class: 'nest-input', 'data-run': key, disabled: !!this.busy, ...SKIP, ...(label ? { 'aria-label': label, 'data-i18n-keep': 'aria-label' } : {}) }, ...options.map(([v, m]) => h('option', { value: v }, mixText(m))));
    x.value = value;
    x.addEventListener('change', () => set(x.value));
    return x;
  }
  private word(key: string, value: string, set: (v: string) => void): HTMLInputElement {
    const x = h('input', { type: 'text', class: 'nest-input', 'data-run': key, maxlength: String(NAME), autocomplete: 'off', spellcheck: 'false' });
    [x.value, x.disabled] = [value, !!this.busy];
    x.addEventListener('change', () => set(x.value));
    return x;
  }
  /** 길이의 칸. may: 비워도 된다 */
  private input(key: string, value: N, set: (v: N) => void, label: string, may = false): HTMLInputElement {
    const bad = this.bad.get(key);
    const { per, name: unit } = plainUnit(this.d.units);
    const x = h('input', { type: 'text', class: 'nest-input', 'data-run': key, autocomplete: 'off', autocapitalize: 'off', autocorrect: 'off', spellcheck: 'false', maxlength: '40', inputmode: 'decimal', 'aria-label': label, 'data-i18n-keep': 'aria-label', ...(bad === undefined ? {} : { 'aria-invalid': 'true', 'aria-describedby': 'run-error' }) });
    const show = (v: N): string => (v === null ? '' : num(v / per, 2 + Math.ceil(Math.log10(per)), this.comma));
    x.value = bad ?? show(value);
    x.disabled = !!this.busy;
    x.addEventListener('change', () => {
      const own = x.value.normalize('NFKC').trim();
      const v = own ? nestLength('kerf', this.inch || !/^[\d.,\s]+$/.test(own) ? own : `${own} ${unit}`, this.inch ? 'in' : 'mm', this.comma) : null;
      this.bad.delete(key);
      if (own ? v === null : !may) {
        this.bad.set(key, x.value);
        x.setAttribute('aria-invalid', 'true');
        x.setAttribute('aria-describedby', 'run-error');
        return this.refresh();
      }
      for (const a of ['aria-invalid', 'aria-describedby']) x.removeAttribute(a);
      set(v);
      x.value = show(v);
      this.typed();
    });
    return x;
  }
  /** 값을 친 다음: 답만 다시 그린다. 칸까지 다시 그리면 다음 칸으로 옮기던 초점을 잃는다 */
  private typed(): void {
    [this.said, this.failed, this.notes, this.needs, this.warned] = [[], [], [], { low: 0, high: 0 }, ''];
    void saveDraft(packDraft(this.draft));
    this.refresh();
  }
  /** 줄이 늘거나 줄었거나 고른 것이 바뀌었다: 모두 다시 그리고 그 칸으로 */
  private edit(at: string): void {
    [this.said, this.failed, this.notes, this.needs, this.warned] = [[], [], [], { low: 0, high: 0 }, ''];
    void saveDraft(packDraft(this.draft));
    this.draw();
    this.land(at);
  }
  private fold(id: string, title: Mixed, open: boolean, ...kids: (HTMLElement | null)[]): HTMLElement {
    const el = h('details', { class: 'nest-turns', open: this.folds[id] ?? open }, h('summary', { 'data-run': `fold-${id}`, ...SKIP }, ...mixNodes(title)), ...kids);
    el.addEventListener('toggle', () => { this.folds[id] = el.open; });
    return el;
  }
  private draw(): void {
    const { body, cabs, draft } = this;
    if (!body || !this.list) return;
    const old = document.activeElement as HTMLElement | null;
    const at = body.contains(old) ? old!.dataset.run : undefined;
    const about = hint('늘 쓰는 장을 보관해 두고 벽의 폭과 놓을 차례를 넣으면, 폭을 나눠 채운 부엌을 지어 부품표부터 재단, 견적, 제안서까지 냅니다. 모형 파일(SKP)로 저장하지는 않습니다.');
    if (!cabs) return body.replaceChildren(about, h('p', { class: 'cmp-status', role: 'status' }, '보관한 장을 읽는 중…'));
    const live = (this.live = {
      answer: h('div', {}), pic: h('div', { class: 'put-pics fit-pics', ...SKIP }), needs: [this.button('open', '이 부엌으로 보기', () => void this.make(false)), this.button('gather', '여러 현장 함께 재단에 더하기', () => void this.make(true))],
      error: h('p', { class: 'nest-error', id: 'run-error', role: 'alert', hidden: true, ...SKIP }), said: h('p', { class: 'cmp-status fit-said', role: 'status', ...SKIP }),
    });
    const { corner } = draft;
    const long = (k: Long): HTMLElement => this.longField(LENGTHS[k], this.input(`long-${k}`, draft.long[k], (v) => { draft.long[k] = v; }, uiText(LENGTHS[k]), MAY.has(k)));
    const check = (k: keyof Draft['on'] | 'two', name: string): HTMLElement => { const x = h('input', { type: 'checkbox', 'data-run': `on-${k}` }); [x.checked, x.disabled] = [k === 'two' ? draft.two : draft.on[k], !!this.busy]; x.addEventListener('change', () => { if (k === 'two') { draft.two = x.checked; this.dropBad('b-'); this.dropBad('corner-'); } else draft.on[k] = x.checked; this.edit(`on-${k}`); }); return h('label', { class: 'prow opt' }, x, h('span', { class: 'name' }, name)); };
    const mats: [string, Mixed][] = [['', ['재질 없음']], ...[...this.paints().keys()].map((m): [string, Mixed] => [m, [nameText(m)]])];
    body.replaceChildren(
      about,
      this.shelf(cabs),
      h('h4', { class: 'nest-head' }, '벽'),
      this.wall(0, long('least'), long('most')),
      this.things(0),
      this.row(0, 'low', cabs), h('div', { class: 'nest-fields' }, long('legs'), long('lowH'), long('lowD')),
      this.row(0, 'high', cabs), h('div', { class: 'nest-fields' }, long('hang'), long('highH'), long('highD')),
      h('h4', { class: 'nest-head' }, 'ㄱ자로 만나는 옆 벽'),
      check('two', '옆 벽도 함께 채우기'),
      ...(draft.two ? [
        h('div', { class: 'nest-fields' }, this.field('옆 벽이 있는 쪽', this.select('corner-at', [['1', ['오른쪽']], ['0', ['왼쪽']]], String(corner.at), (v) => { corner.at = Number(v) as At; this.edit('corner-at'); })),
          ...(['low', 'high'] as const).map((row) => this.field(row === 'low' ? '아래 줄의 귀까지 가는 벽' : '위 줄의 귀까지 가는 벽', this.select(`corner-${row}`, [['0', ['이 벽']], ['1', ['옆 벽']]], String(corner[row]), (v) => { corner[row] = Number(v) as At; this.edit(`corner-${row}`); }))),
          this.longField('귀의 필러의 폭', this.input('corner-gap', corner.gap, (v) => { corner.gap = v; }, uiText('귀의 필러의 폭'), true))),
        hint('귀의 필러의 폭을 비우면 문을 90°까지 열고 서랍을 끝까지 빼도 옆 벽의 장과 손잡이에 닿지 않는 폭으로 정합니다. 귀까지 가는 줄의 끝에 ㄱ자 장을 놓으면 두 줄이 그 양옆에 이어집니다.'),
        check('cover', '장 뒤의 빈 데를 판으로 덮기'), hint('귀가 직각이 아닌데 ㄱ자 장을 놓으면 옆 벽의 장 뒤가 쐐기 모양으로 빕니다. 위장은 밑에서, 상판이 없는 아래장은 위에서 덮습니다.'),
        this.wall(1), this.things(1), this.row(1, 'low', cabs), this.row(1, 'high', cabs)] : []),
      h('h4', { class: 'nest-head' }, '필러와 걸레받이, 상판'),
      check('sides', '필러를 판으로 넣기'), check('kick', '걸레받이를 판으로 넣기'), check('top', '상판을 판으로 넣기'),
      h('div', { class: 'nest-fields' }, this.field('필러와 걸레받이의 재질', this.select('mat', mats, mats.some(([m]) => m === draft.mat) ? draft.mat : '', (v) => { draft.mat = v; this.edit('mat'); })), long('thick'), long('inset'), this.field('상판의 재질', this.select('topMat', mats, mats.some(([m]) => m === draft.topMat) ? draft.topMat : '', (v) => { draft.topMat = v; this.edit('topMat'); })), long('topT'), long('out'), long('room')),
      live.answer, live.pic, live.error,
      h('div', { class: 'file-acts' }, ...live.needs),
      live.said,
      this.busy ? h('progress', { max: 1, 'aria-label': this.busy === 'keep' ? '장을 보관하는 중…' : '부엌을 짓는 중…', style: 'width:100%' }) : '',
      hint('폭을 넣은 벽은 곧은 것으로 봅니다. 현장에서 잰 벽은 「현장 벽에 맞추기」에서 이름 붙여 기억한 다음 여기에서 고르면, 잰 대로 필러와 걸레받이, 상판을 깎습니다. 높이와 깊이를 비우면 보관한 크기 그대로입니다.'),
    );
    this.refresh();
    if (at !== undefined && document.activeElement !== old) this.land(at);
  }
  /** 칸은 그대로 두고 답과 그림만 */
  private refresh(): void {
    const { live, failed } = this;
    if (!live) return;
    const s = this.solved();
    const wrong = this.bad.size > 0;
    live.answer.replaceChildren(...this.answer(s));
    this.paint(live.pic, s);
    live.error.hidden = !wrong && !failed.length;
    live.error.replaceChildren(...mixNodes(wrong ? ['길이를 읽지 못했습니다. 0보다 큰 길이를 넣으세요.'] : failed));
    live.said.replaceChildren(...mixNodes(this.busy === 'keep' ? ['장을 보관하는 중…'] : this.busy ? ['부엌을 짓는 중…'] : this.said));
    for (const b of live.needs) b.disabled = !!this.busy || wrong || !this.ready(s);
  }
  private shelf(cabs: readonly Cab[]): HTMLElement {
    const { form, size } = this;
    const many = unitsOf(this.furn);
    const pick = h('select', { class: 'nest-input', 'data-run': 'unit', ...SKIP });
    const field = h('label', { class: 'nest-field unit-field' }, h('span', {}, '보관할 가구'), pick);
    if (many.length > 1) {
      unitOptions(pick, many, many.find((u) => u.no === this.no) ?? null);
      pick.options[0]?.remove();
      pick.value = String(this.no);
      pick.disabled = !!this.busy;
      pick.addEventListener('change', () => { [this.no, this.form] = [Number(pick.value), null]; this.turn++; void this.measure(); });
    }
    const cell = (a: 0 | 1 | 2, [k, label]: (typeof BOUNDS)[number], name: string): HTMLElement => h('td', {}, this.input(`form-${a}-${k}`, form!.lim[a][k], (v) => { form!.lim[a][k] = v!; }, mixText(mix`${F(uiText(name))}: ${put([label])}`)));
    return this.fold('shelf', joinMixed([['장의 보관함'], [`${fmtCount(cabs.length)}개`]]), !cabs.length,
      ...(form ? [h('fieldset', { class: 'nest-lot' }, h('legend', {}, form.id ? '보관한 장 고치기' : '이 파일의 가구 보관하기'),
        h('div', { class: 'nest-fields' },
          ...(many.length > 1 && !form.id ? [field] : []),
          this.field('장의 이름', this.word('form-name', form.name, (v) => { form.name = v; })),
          this.field('장의 갈래', this.select('form-kind', Object.entries(KINDS).map(([k, v]) => [k, [v]] as const), form.kind, (v) => { form.kind = v as CabKind; })),
          this.field('문의 쪽', this.select('form-hand', Object.entries(HANDS).map(([k, v]) => [k, [v]] as const), form.hand, (v) => { form.hand = v as Hand; }))),
        !form.id && size ? h('p', { class: 'cmp-status', ...SKIP }, ...mixNodes(mix`지금 크기: ${F(this.sizeText(size))}`)) : null,
        h('div', { class: 'sets-table fit-table' }, h('table', {}, h('thead', {}, h('tr', {}, h('th', { scope: 'col' }, ''), ...BOUNDS.map(([, label]) => h('th', { scope: 'col' }, h('span', {}, label), ' ', h('small', SKIP, plainUnit(this.d.units).name))))), h('tbody', {}, ...AXES.map(([name, a]) => h('tr', {}, h('th', { scope: 'row' }, name), ...BOUNDS.map((b) => cell(a, b, name))))))),
        hint('보관한 장은 이 브라우저에만 있습니다. 다른 기기에서 쓰려면 「보관함 저장」으로 파일에 담으세요.'),
        hint('줄을 채울 때 가장 작게부터 걸음마다의 폭으로만 바꿉니다. 높이와 깊이는 줄마다 같은 값으로 맞출 때 봅니다. 철물과 두께는 늘리지 않습니다.'),
        h('div', { class: 'file-acts' }, this.button('keep', form.id ? '고친 것 적기' : '이 가구 보관하기', () => void this.keep()), form.id ? this.button('form-off', '그만두기', () => { this.form = null; void this.measure(); }) : null))] : []),
      ...(cabs.length ? [h('ul', { class: 'nest-lots' }, ...cabs.map((c, i) => h('li', {}, h('span', SKIP, ...mixNodes(joinMixed([[F(c.name)], [KINDS[c.kind]], ...(c.hand === 'none' ? [] : [[HANDS[c.hand]] as Mixed]), [F(this.sizeText(c.size))], c.lim[0].hi - c.lim[0].lo > 0.05 ? mix`폭 ${F(this.n(c.lim[0].lo))} ~ ${F(this.len(c.lim[0].hi))}` : ['폭 그대로']]))), ' ',
        this.button(`cab-${i}-edit`, '고치기', () => { this.form = { id: c.id, name: c.name, kind: c.kind, hand: c.hand, lim: structuredClone(c.lim) }; this.draw(); this.land('form-name'); }, false, mixText(mix`${F(c.name)}: ${put(['고치기'])}`)),
        this.button(`cab-${i}-del`, '빼기', () => void this.drop(c), false, mixText(mix`${F(c.name)}: ${put(['빼기'])}`)))))] : []),
      h('div', { class: 'file-acts' }, this.button('export', '보관함 저장', () => this.save(), !cabs.length), this.button('import', '보관함 열기…', () => pickSkp(this.body!.querySelector<HTMLElement>('[data-run="import"]')!, (f) => void this.load(f), '.json,application/json'))),
    );
  }
  private async drop(c: Cab): Promise<void> {
    const was = this.cabs!;
    this.cabs = was.filter((x) => x !== c);
    if (this.form?.id === c.id) { this.form = null; void this.measure(); }
    await this.stored(was, mix`${F(c.name)}: 보관함에서 뺐습니다`);
    this.land('export');
  }
  /** 벽 하나의 칸들. 옆 벽의 열쇠에는 b-를 붙인다 */
  private wall(w: At, ...more: HTMLElement[]): HTMLElement {
    const wall = this.draft.walls[w];
    const key = (k: string): string => (w ? `b-${k}` : k);
    const say = (k: string): string => (w ? mixText(mix`${F(uiText('옆 벽'))}: ${put([k])}`) : uiText(k));
    const sites = loadSites(safeStorage()).filter((x) => x.site.widths.some((q) => q.w !== null));
    return h('div', {}, h('div', { class: 'nest-fields' },
      this.longField(w ? '옆 벽의 폭' : '벽의 폭', this.input(key('long-wide'), wall.wide, (v) => { const { name } = wall; [wall.wide, wall.site, wall.name] = [v, null, '']; if (name) queueMicrotask(() => this.draw()); }, say('벽의 폭'), true)),
      this.longField('천장까지의 높이', this.input(key('long-tall'), wall.tall, (v) => { wall.tall = v; }, say('천장까지의 높이'), true)),
      ...more,
      ...(sites.length ? [this.field('기억한 벽 쓰기', this.select(key('recall'), [['', ['고르세요']], ...sites.map((x, k): [string, Mixed] => [String(k), [F(x.name)]])], '', (v) => { const x = sites[Number(v)]; if (v && x) this.recall(w, x); }, say('기억한 벽 쓰기')))] : [])),
    wall.site ? h('p', { class: 'cmp-status', ...SKIP }, ...mixNodes(mix`잰 벽 ${F(wall.name)}: 높이마다의 폭대로 채웁니다. 벽의 폭을 고치면 곧은 벽으로 봅니다.`)) : '');
  }
  /** 잰 벽을 쓴다: 가장 좁은 폭과 천장, 기둥을 칸에 넣고, 나머지는 잰 그대로 짓는 데 쓴다 */
  private recall(w: At, { name, site }: ReturnType<typeof loadSites>[number]): void {
    const wall = this.draft.walls[w];
    const least = (l: readonly N[]): N => l.reduce<N>((m, v) => (v === null ? m : m === null ? v : Math.min(m, v)), null);
    [wall.wide, wall.site, wall.name] = [least(site.widths.map((x) => x.w)), structuredClone(site), name];
    wall.tall = least(site.ceiling.map((x) => x.h)) ?? wall.tall;
    wall.things = [...wall.things.filter((t) => t.kind === 'window'), ...site.things.flatMap((t): Thing[] => (t.kind === 'post' && t.on === 'back' ? [{ kind: 'post', x: t.x, w: t.w, z: t.z, h: t.h, d: t.d }] : []))];
    this.dropBad('');
    this.edit(w ? 'b-recall' : 'recall');
  }
  private dropBad(head: string): void {
    for (const k of [...this.bad.keys()]) if (k.startsWith(head)) this.bad.delete(k);
  }
  private things(w: At): HTMLElement {
    const l = this.draft.walls[w].things;
    const own = w ? 'b-thing' : 'thing';
    const title: Mixed = [w ? '옆 벽의 기둥과 창' : '기둥과 창'];
    const cell = (i: number, k: 'x' | 'w' | 'z' | 'h' | 'd', label: string): HTMLElement => this.longField(label, this.input(`${own}-${i}-${k}`, l[i]![k], (v) => { l[i]![k] = v; }, mixText(mix`${F(uiText(l[i]!.kind === 'post' ? '기둥' : '창'))} ${F(fmtCount(i + 1))}: ${put([label])}`), true));
    return this.fold(`${own}s`, l.length ? joinMixed([title, [`${fmtCount(l.length)}개`]]) : title, false,
      hint('기둥 앞에는 장을 놓지 않고 옆에 필러를 둡니다. 창 앞에는 그 높이에 걸리는 장만 놓지 않습니다. 높이를 비우면 바닥부터 천장까지입니다.'),
      hint('기둥이 벽에서 나온 깊이를 넣으면, 상판보다 얕은 기둥에서는 상판을 끊지 않고 기둥만큼 따냅니다.'),
      ...l.map((t, i) => h('fieldset', { class: 'nest-lot' }, h('legend', SKIP, `${uiText(t.kind === 'post' ? '기둥' : '창')} ${fmtCount(i + 1)}`),
        h('div', { class: 'nest-fields' }, this.field('무엇', this.select(`${own}-${i}-kind`, [['post', ['기둥']], ['window', ['창']]], t.kind, (v) => { t.kind = v as Thing['kind']; this.edit(`${own}-${i}-kind`); })), cell(i, 'x', '왼쪽 벽에서'), cell(i, 'w', '폭'), cell(i, 'z', '바닥에서 밑면까지'), cell(i, 'h', '높이'), ...(t.kind === 'post' ? [cell(i, 'd', '벽에서 나온 깊이')] : [])),
        h('div', { class: 'file-acts' }, this.button(`${own}-${i}-del`, '빼기', () => { l.splice(i, 1); this.dropBad(`${own}-`); this.edit(`${own}-add`); })))),
      h('div', { class: 'file-acts' }, this.button(`${own}-add`, '하나 더하기', () => { l.push({ kind: 'post', x: null, w: null, z: null, h: null, d: null }); this.edit(`${own}-${l.length - 1}-kind`); })),
    );
  }
  /** 줄 하나: 놓을 차례대로 */
  private row(w: At, row: Row, cabs: readonly Cab[]): HTMLElement {
    const l = this.draft.walls[w][row];
    const at = w ? `b-${row}` : row;
    const fits = cabs.filter((c) => (row === 'low' ? c.kind !== 'wall' : c.kind === 'wall'));
    const options: [string, Mixed][] = [...fits.map((c): [string, Mixed] => [c.id, [F(c.name)]]), ...Object.entries(GAPS).map(([k, v]): [string, Mixed] => [k, [v]])];
    const title = TITLES[w]![row];
    const said = (i: number, label: string): string => mixText(mix`${F(uiText(title))} ${F(fmtCount(i + 1))}: ${put([label])}`);
    const { name: unit } = plainUnit(this.d.units);
    const flip = (x: Item, i: number): HTMLElement | string => {
      if (!this.cabOf(x.cab)) return '';
      const el = h('input', { type: 'checkbox', 'data-run': `${at}-${i}-flip`, 'aria-label': said(i, '좌우 뒤집기'), 'data-i18n-keep': 'aria-label' });
      [el.checked, el.disabled] = [x.flip, !!this.busy];
      el.addEventListener('change', () => { x.flip = el.checked; this.typed(); });
      return h('label', { class: 'run-hit' }, el);
    };
    return h('div', { class: 'run-row' }, h('h4', { class: 'nest-head' }, title),
      ...(l.length ? [h('div', { class: 'sets-table fit-table run-table' }, h('table', {}, h('thead', {}, h('tr', {}, h('th', { scope: 'col' }, '장이나 빈 자리'), h('th', { scope: 'col' }, h('span', {}, '정한 폭'), ' ', h('small', SKIP, unit)), h('th', { scope: 'col' }, h('span', {}, '가운데의 자리'), ' ', h('small', SKIP, unit)), h('th', { scope: 'col' }, '좌우 뒤집기'), h('th', { scope: 'col' }, ''))), h('tbody', {}, ...l.map((x, i) => h('tr', {},
        h('td', {}, this.select(`${at}-${i}-cab`, options.some(([k]) => k === x.cab) ? options : [[x.cab, ['보관함에 없는 장']], ...options], x.cab, (v) => { x.cab = v; this.edit(`${at}-${i}-cab`); }, said(i, '장이나 빈 자리'))),
        h('td', {}, this.input(`${at}-${i}-wide`, x.wide, (v) => { x.wide = v; }, said(i, '정한 폭'), true)),
        h('td', {}, this.input(`${at}-${i}-mid`, x.mid, (v) => { x.mid = v; }, said(i, '가운데의 자리'), true)),
        h('td', { class: 'run-flip' }, flip(x, i)),
        h('td', { class: 'run-acts' }, this.button(`${at}-${i}-up`, '왼쪽으로', () => { l.splice(i - 1, 0, ...l.splice(i, 1)); this.dropBad(`${at}-`); this.edit(`${at}-${i - 1}-up`); }, !i, said(i, '왼쪽으로')), this.button(`${at}-${i}-del`, '빼기', () => { l.splice(i, 1); this.dropBad(`${at}-`); this.edit(`${at}-add`); }, false, said(i, '빼기'))))))))] : []),
      h('div', { class: 'file-acts' }, this.button(`${at}-add`, '하나 더하기', () => { l.push({ cab: l.at(-1)?.cab ?? options[0]![0], wide: null, mid: null, flip: false }); this.edit(`${at}-${l.length - 1}-cab`); }, !fits.length)),
      ...(fits.length ? [] : [hint(row === 'low' ? '먼저 아래장이나 키큰장을 보관하세요.' : '먼저 위장을 보관하세요.')]));
  }
  private planText({ list, spans }: Plan, w: At, row: Row): Mixed {
    const [a, b] = [list[0]!, list.at(-1)!];
    // 벽이나 기둥, 키큰장까지
    const [from, to] = [spans[0]!.from, spans.at(-1)!.to];
    return joinMixed([
      [F(list.map((p) => (this.cabOf(this.draft.walls[w][row][p.i]!.cab) ? this.n(p.w) : `(${this.n(p.w)})`)).join(' + '))],
      mix`왼쪽 끝에 ${F(this.n(a.x - from))}`,
      mix`오른쪽 끝에 ${F(this.len(to - b.x - b.w))}`,
    ]);
  }
  private answer(s: Answer): HTMLElement[] {
    const { draft, notes } = this;
    const li = (m: Mixed): HTMLElement => h('li', {}, ...mixNodes(m));
    const out: HTMLElement[] = [];
    for (const [k, rows] of s.rows.entries()) for (const row of ROWS_) {
      const w = k as At;
      const items = draft.walls[w][row];
      if (!items.length) continue;
      const one = rows[row];
      const { plans, fail, plan, bad, veil, from } = one;
      const head = HEADS[w]![row];
      out.push(h('h4', { class: 'nest-head' }, head));
      if (this.used.some((q) => draft.walls[q].wide === null)) { out.push(h('p', { class: 'cmp-status' }, '벽의 폭을 넣으세요.')); continue; }
      if (fail || bad.length || !plans.length) out.push(h('p', { class: 'cmp-status fit-sum fit-no', role: 'status' }, '들어가지 않습니다.'), h('ul', { class: 'nest-lots fit-shorts', ...SKIP }, ...bad.map(li), ...(fail ? [li(this.failText(w, row, fail, one))] : [])));
      if (!plans.length) continue;
      const key = w ? `b-${row}` : row;
      out.push(h('div', { class: 'run-ways', role: 'radiogroup', 'aria-label': head }, ...plans.map((p) => {
        const x = h('input', { type: 'radio', name: `run-${key}`, 'data-run': `way-${key}-${p.way}` });
        [x.checked, x.disabled] = [p === plan, !!this.busy];
        x.addEventListener('change', () => { draft.walls[w].way[row] = p.way; this.typed(); this.land(`way-${key}-${p.way}`); });
        return h('label', { class: 'prow opt' }, x, h('span', { class: 'name', ...SKIP }, ...mixNodes(mix`${F(uiText(WAYS[p.way]))}: ${put(this.planText(p, w, row))}`)));
      })));
      const more = [...(plan?.bare ?? []).map(([a, b]): Mixed => mix`왼쪽 벽에서 ${F(this.n(from + a))} ~ ${F(this.len(from + b))} 사이는 비어 있습니다`), ...(veil.length ? [mix`창을 가립니다: ${put(this.who(w, row, veil))}`] : []), ...this.advice(w, row, one)];
      if (more.length) out.push(h('ul', { class: 'nest-lots fit-advice', ...SKIP }, ...more.map(li)));
    }
    const guessed = [...new Set(s.frames.flatMap((f) => f.guessed))];
    if (guessed.length) out.push(h('ul', { class: 'nest-lots fit-advice', ...SKIP }, li(mix`재지 않아 곧은 것으로 본 것: ${F(guessed.map((g) => uiText(GUESSED[g])).join(', '))}`)));
    const wedge = this.wedgeText(s);
    if (wedge.length) out.push(h('ul', { class: 'nest-lots fit-advice', ...SKIP }, ...wedge.map(li)));
    if (notes.length) out.push(h('ul', { class: 'nest-lots fit-advice run-notes', ...SKIP }, ...notes.map(li)));
    return out;
  }
  /** 뒤집은 장의 철물과, 귀의 ㄱ자 장의 앞줄 */
  private advice(w: At, row: Row, s: Solved): Mixed[] {
    const items = this.draft.walls[w][row];
    const irons = new Map<Cab, string[]>();
    items.forEach((x, i) => { const c = this.cabOf(x.cab); if (c && this.flipped(w, row, i, s)) { const l = handedIrons(c.body); if (l.length) irons.set(c, l); } });
    const ell = s.ell >= 0 ? this.cabOf(items[s.ell]!.cab)! : null;
    const legs = ell && ellOf(ell.body)!;
    const off = (deep: number, l: readonly Cab[]): number => l.filter((c) => c !== ell && c.kind !== 'tall').reduce((m, c) => { const v = this.deepOf(row, c) - deep; return Math.abs(v) > Math.abs(m) ? v : m; }, 0);
    const gaps = legs ? [off(legs.long, this.cabsIn(w, row)), off(legs.side, this.cabsIn((1 - w) as At, row))] : [];
    return [
      ...[...irons].map(([c, l]): Mixed => mix`${F(c.name)}: 뒤집으면 거울 모양이 따로 있어야 하는 철물 ${F(l.map((x) => x || uiText('이름 없음')).join(', '))}`),
      ...(ell && this.flipped(w, row, s.ell, s) ? [mix`${F(ell.name)}: 귀에 맞게 좌우를 뒤집어 놓습니다`] : []),
      ...gaps.filter((v) => Math.abs(v) > 1).map((v): Mixed => mix`${F(ell!.name)}: 옆에 이어지는 장과 앞줄이 ${F(this.len(Math.abs(v)))} 어긋납니다`),
    ];
  }
  /** 채운 벽의 정면도 */
  private lay(s: Answer, w: At): Lay | null {
    const { draft } = this;
    const { long } = draft;
    const frame = s.frames[w];
    const rows = s.rows[w];
    if (!frame || !rows || ROWS_.every((row) => !rows[row].plan)) return null;
    const { things } = draft.walls[w];
    const [x0, x1] = frame.ends;
    const boxes = ROWS_.flatMap((row) => (rows[row].plan?.list ?? []).map((p) => { const c = this.cabOf(draft.walls[w][row][p.i]!.cab); const z = c ? this.baseOf(row, c) : 0; const x = rows[row].from + p.x; return { row, p, c, z, x, flip: this.flipped(w, row, p.i, rows[row]), top: c ? z + this.tallOf(row, c) : 0 }; }));
    const high = boxes.reduce((m, b) => Math.max(m, b.top), draft.walls[w].tall ?? 0);
    const pen = new Pen([130, 90], [x0, 0, x1, high]);
    const { out } = pen;
    pen.rect(out.light, x0, 0, x1, high);
    for (const t of things) if (t.x !== null && t.w !== null) { const z = t.z ?? 0; const to = t.h === null ? high : z + t.h; const a = x0 + t.x; pen.rect(out.light, a, z, a + t.w, to); if (t.kind === 'post') pen.line(out.light, [[a, z], [a + t.w, to]]); }
    const lowTop = boxes.reduce((m, b) => (b.row === 'low' && b.c && b.c.kind !== 'tall' ? Math.max(m, b.top) : m), 0);
    for (const { row, p, c, z, top, x, flip } of boxes) {
      const [a, b] = [x, x + p.w];
      if (!c) { pen.rect(out.dash, a, 0, b, lowTop || 0.4 * high); continue; }
      pen.rect(out.dark, a, z, b, top);
      // 문이 열리는 쪽: 두 줄이 경첩 쪽에서 만난다
      const mid = (z + top) / 2;
      const hand = this.handOf(c, flip);
      if (hand !== 'none') { const [on, off] = hand === 'left' ? [a, b] : [b, a]; pen.line(out.dash, [[off, z], [on, mid], [off, top]]); }
      pen.mark([(a + b) / 2, row === 'low' && c.kind !== 'tall' ? z + 0.3 * (top - z) : mid], { text: String(p.i + 1), on: true });
      pen.say([(a + b) / 2, row === 'low' ? 0 : top], this.n(p.w), [[0, row === 'low' ? -1 : 1], [0, row === 'low' ? 1 : -1]]);
    }
    for (const x of this.tops(s)) if (x.w === w) pen.rect(out.dash, x.from, x.z, x.to, x.z + long.topT!);
    return out;
  }
  /** ㄱ자의 두 벽을 위에서 본 것: 아래 줄은 굵은 선, 위 줄은 파선 */
  private planLay(s: Answer): Lay | null {
    const { draft } = this;
    if (s.frames.length < 2 || s.rows.every((r) => ROWS_.every((row) => !r[row].plan))) return null;
    const at = (w: At, x: number, y: number): [number, number] => { const { o, u, n } = s.frames[w]!.frame; return [o[0] + x * u[0] + y * n[0], o[1] + x * u[1] + y * n[1]]; };
    const lines = s.frames.map((f, w) => f.ends.map((x) => at(w as At, x, 0)));
    const all = lines.flat();
    const pick = (c: 0 | 1, e: 1 | -1): number => all.reduce((m, p) => (e > 0 ? Math.max(m, p[c]) : Math.min(m, p[c])), e > 0 ? -Infinity : Infinity);
    const pen = new Pen([130, 110], [pick(0, -1), pick(1, -1), pick(0, 1), pick(1, 1)]);
    const { out } = pen;
    for (const l of lines) pen.line(out.light, l);
    // 깊이를 넣은 기둥
    s.frames.forEach((f, w) => { for (const t of draft.walls[w as At].things) if (t.kind === 'post' && t.x !== null && t.w !== null && t.d !== null) { const [a, b, d] = [f.ends[0] + t.x, f.ends[0] + t.x + t.w, t.d]; const p = (x: number, y: number): [number, number] => at(w as At, x, y); pen.line(out.light, [p(a, 0), p(b, 0), p(b, d), p(a, d)], true); pen.line(out.light, [p(a, 0), p(b, d)]); } });
    for (const [k, rows] of s.rows.entries()) for (const row of ROWS_) for (const p of rows[row].plan?.list ?? []) {
      const w = k as At;
      const c = this.cabOf(draft.walls[w][row][p.i]!.cab);
      if (!c) continue;
      const { push } = s.frames[w]!.frame;
      const [a, b] = [rows[row].from + p.x, rows[row].from + p.x + p.w];
      const deep = this.deepOf(row, c);
      const legs = p.i === rows[row].ell ? ellOf(c.body)! : null;
      const end = this.endOf(w);
      const ring: [number, number][] = legs ? (end ? [[a, 0], [b, 0], [b, deep], [b - legs.side, deep], [b - legs.side, legs.long], [a, legs.long]] : [[a, 0], [b, 0], [b, legs.long], [a + legs.side, legs.long], [a + legs.side, deep], [a, deep]]) : [[a, 0], [b, 0], [b, deep], [a, deep]];
      pen.line(row === 'low' ? out.dark : out.dash, ring.map(([x, y]) => at(w, x, y + push)), true);
      if (row === 'low') pen.mark(at(w, (a + b) / 2, push + (legs ? legs.long / 2 : 0.7 * deep)), { text: `${w ? 'B' : 'A'}${p.i + 1}`, on: !w });
    }
    return out;
  }
  private paint(pic: HTMLElement, s: Answer): void {
    const lays: [string, Lay | null][] = [['채운 벽의 정면', this.lay(s, 0)], ...(this.draft.two ? [['옆 벽의 정면', this.lay(s, 1)] as [string, Lay | null], ['두 벽을 위에서 본 모양', this.planLay(s)] as [string, Lay | null]] : [])];
    pic.replaceChildren(...lays.flatMap(([name, lay]) => (lay ? [h('figure', { class: 'put-pic' }, h('figcaption', {}, uiText(name)), h('div', { 'aria-hidden': 'true', html: laySvg(lay) }))] : [])));
  }
}
