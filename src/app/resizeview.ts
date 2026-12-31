/**
 * 614차: 「판 부품」 탭의 「치수를 바꾼 가구」(누를 때 받는 조각) — 가구 하나의 폭 · 높이 · 깊이를 새로 넣으면, 늘 부품과 옮길 구멍을 셈해 부품표 · 도면 · 재단 · 견적까지 같은 화면으로 낸다.
 * 전에는 같은 붙박이장을 폭만 다르게 여러 집에 넣으려면 집마다 SketchUp에서 모형을 고쳐 다시 열어야 했다.
 *
 * - 셈은 워커가 한다(convert/resize.ts). 여기서는 무엇을 물을지와 답을 글로 적는다. 모형 파일은 고치지 않는다
 * - 앱이 정한 것(늘릴 칸, 늘리지 않을 부품, 구멍이 지키는 끝)은 모두 보이고 고칠 수 있다. 고치면 다시 짓는다
 * - 지을 수 없으면 까닭을 부품과 함께 말하고 아무것도 내지 않는다
 * - 지은 것은 이 탭에서 그대로 열거나(platesview.ts openSized) 모아서 함께 재단한다(poolview.ts). 새 모양은 3D 보기에 옅은 선으로 겹친다
 * - 619차: 고른 판의 두께를 바꾼다. 이웃 판의 폭과 홈, 맞댄 구멍을 함께 맞추고, 철물이라 맞출 수 없는 것(경첩이 덮는 폭)은 어느 문인지 말한다. 만들기 전 점검이 말한 두께를 바로 넣을 수 있다
 * - 630차: 지은 크기는 이 파일에 기억한다. 지은 가구를 벽에 맞추고 구멍을 내고 상판을 나눌 수 있고(platesview.ts 「함께 고치는 것」), 크기를 고치면 뒤의 것을 다시 셈한다
 * - 631차: 가구가 여럿인 파일에서는 나머지를 그대로 두고 이 가구만 바꾼 온 부품표를 연다(「나머지와 함께 보기」). 전에는 지은 것에 이 가구만 있어 나머지가 재단과 견적에서 말없이 빠졌다. 나머지는 옮기지 않으므로 새로 겹치거나 벌어진 것을 말한다
 * - 여러 벌: 집마다의 치수를 표에 적으면(CSV로도) 벌마다 지어 모은다. 지을 수 없는 줄은 그 줄에 까닭을 적고 나머지는 모은다
 */
import type { MeshFile } from '../convert/rules';
import { readTable, Unread } from '../convert/tableread';
import type { SkpDoc } from './doc';
import { h } from './dom';
import { fileText as F, joinMixed, mix, type Mixed } from './filetext';
import { baseName, fmtCount, fmtNum } from './format';
import { type FurnView, type Unit, unitOptions } from './furnview';
import type { GoodsView } from './goodsview';
import { mixNodes, mixText, uiText } from './i18n';
import { pickSkp } from './infotab';
import { ironsIn, standing, unitsOf } from './loadworld';
import { moreBtn } from './more';
import { nestLength } from './neststore';
import { type Overlay, screenSegment, svgEl } from './overlay';
import { groupSection, hint } from './panel';
import { unitText } from './owners';
import { noOf } from './partno';
import { nameOf, num, save, table, text } from './partscsv';
import { names, put } from './platetext';
import type { PlateList, SizeAsk, SizeAxis, SizeGroup, SizeReport, SizeRule, SizeSplit, SizeStop, Thick } from './protocol';
import { besideOf, type KeptSize } from './sizestore';
import { plainUnit, usesDecimalComma } from './units';

/** 지은 가구 하나 */
export interface Built {
  file: MeshFile;
  ask: SizeAsk;
  /** 파일과 현장에 붙일 이름 */
  name: string;
  /** 앞으로 볼 가구 */
  unit: Unit;
  sets: number;
}
export interface ResizeHost {
  show(): void;
  goods(): Promise<GoodsView | null>;
  /** 기억한 철물 구멍의 틀로 찾은 묶음들의 자리 */
  kits(): Promise<SizeAsk['kits']>;
  make(ask: SizeAsk, step: (f: number) => void): Promise<MeshFile | { why: Mixed }>;
  overlay(): Overlay | null;
  /** 그 부품(aparts의 차례)을 3D 보기에서 강조한다 */
  light(own: readonly number[]): void;
  open(made: Built): void;
  /** 630차: 기억한 크기(sizestore.ts)와, 새로 지은 크기를 기억하기 */
  kept?(): KeptSize | undefined;
  keep?(size: KeptSize | undefined): void;
  /** 지은 것들을 모음에 더한다. 더하지 못했으면 까닭 */
  gather(l: readonly Built[]): Promise<Mixed | null>;
}
const SKIP = { 'data-i18n-skip': '' };
const LINES = 12;
/** 화면의 차례: 폭 · 높이 · 깊이 */
const AXES = [0, 2, 1] as const;
const NAME = { 0: '폭', 1: '깊이', 2: '높이' } as const;
const LABEL = { 0: (unit: string): string => `폭(${unit})`, 1: (unit: string): string => `깊이(${unit})`, 2: (unit: string): string => `높이(${unit})` } as const;
const SPLIT = { 0: '폭을 나누는 법', 1: '깊이를 나누는 법', 2: '높이를 나누는 법' } as const;
/** 쪽마다 처음 끝과 맞은 끝을 부르는 말 */
const FROM = { 0: ['왼쪽 끝에서의 거리', '오른쪽 끝에서의 거리'], 1: ['앞쪽 끝에서의 거리', '뒤쪽 끝에서의 거리'], 2: ['아래 끝에서의 거리', '위 끝에서의 거리'] } as const;
const HOLD = { 0: ['늘리지 않고 왼쪽에 둠', '늘리지 않고 오른쪽에 둠'], 1: ['늘리지 않고 앞쪽에 둠', '늘리지 않고 뒤쪽에 둠'], 2: ['늘리지 않고 아래쪽에 둠', '늘리지 않고 위쪽에 둠'] } as const;
const COLS = ['name', 'w', 'h', 'd', 'n'] as const;
type Col = (typeof COLS)[number];
const HEAD: Readonly<Record<Col, string>> = { name: '이름', w: '폭', h: '높이', d: '깊이', n: '벌 수' };
const AXIS: Readonly<Partial<Record<Col, SizeAxis>>> = { w: 0, h: 2, d: 1 };
/** 칸의 열쇠 */
const keyOf = (what: string, ...at: readonly (string | number)[]): string => [what, ...at].join('-');
type Line = Record<Col, string>;
const blank = (): Line => ({ name: '', w: '', h: '', d: '', n: '' });
const empty = (l: Line): boolean => !Object.values(l).some((v) => v.trim());
/** 619차: 그대로 둘 면. 쪽마다 부르는 말이 다르다 */
const KEPT = { 0: { lo: '왼쪽 면', mid: '가운데', hi: '오른쪽 면' }, 1: { lo: '앞쪽 면', mid: '가운데', hi: '뒤쪽 면' }, 2: { lo: '아래쪽 면', mid: '가운데', hi: '위쪽 면' } } as const;
/** 631차: 나머지가 이 가구의 어느 끝에 있나 */
const END = { 0: ['왼쪽 끝', '오른쪽 끝'], 1: ['앞쪽 끝', '뒤쪽 끝'], 2: ['아래쪽 끝', '위쪽 끝'] } as const;
type Split = { how: 'even' | 'ratio' | 'own' } | { how: 'one'; k: number };

export class ResizeView {
  private list: PlateList | null = null;
  private body: HTMLElement | null = null;
  private turn = 0;
  private busy = '';
  private no = 0;
  private size: readonly number[] | null = null;
  private readonly to: Record<SizeAxis, string> = { 0: '', 1: '', 2: '' };
  private split: Record<SizeAxis, Split> = { 0: { how: 'even' }, 1: { how: 'even' }, 2: { how: 'even' } };
  /** 칸마다 늘릴 만큼(mm): 직접 정할 때 */
  private readonly grow: Record<SizeAxis, number[]> = { 0: [], 1: [], 2: [] };
  private parts: Record<string, SizeRule> = {};
  private groups: Record<string, SizeRule> = {};
  /** 615차: 가까운 다보 구멍에 맞출 선반들 */
  private readonly snap = new Set<number>();
  /** 619차: 줄(또는 「t18.0」처럼 두께)마다 새 두께와 그대로 둘 면 */
  private readonly thick = new Map<string, { to: string; keep: '' | NonNullable<Thick['keep']> }>();
  private made: Built | null = null;
  private report: SizeReport | null = null;
  private failed: Mixed = [];
  private said: Mixed = [];
  /** 못 받은 칸 */
  private readonly bad = new Map<string, string>();
  private ghost = true;
  private readonly open = new Set<string>();
  private readonly shown = new Map<string, number>();
  private lines: Line[] = [blank(), blank()];
  private readonly results = new Map<number, Mixed>();

  constructor(
    private readonly host: ResizeHost,
    private readonly d: SkpDoc,
    private readonly furn: FurnView,
  ) {}

  set(list: PlateList | null): void {
    if (list && list === this.list) return this.draw();
    this.turn++;
    [this.list, this.busy, this.no, this.size, this.fresh] = [list, '', 0, null, true];
    this.reset();
    this.results.clear();
    if (list) void this.measure();
  }
  close(): void {
    this.turn++;
    this.busy = '';
    this.host.overlay()?.set('resize', null);
    this.svg?.remove();
    this.svg = null;
  }
  /** 618차: 그 가구의 새 폭을 칸에 넣어 둔다(만들기 전 점검이 부른다). 짓는 것은 사람이 누른다 */
  async want(no: number, mm: number): Promise<void> {
    if (!this.list) return;
    this.turn++;
    [this.no, this.busy, this.size, this.fresh] = [no, '', null, false];
    this.reset();
    await this.measure();
    const { per } = plainUnit(this.d.units);
    this.to[0] = num(mm / per, 1 + Math.ceil(Math.log10(per)), usesDecimalComma(document.documentElement.lang || 'ko'));
    this.draw();
  }
  /** 619차: 그 부품(aparts의 차례)의 줄에 새 두께를 넣어 둔다 */
  async thicken(no: number, i: number, mm: number): Promise<void> {
    if (!this.list) return;
    this.turn++;
    [this.no, this.busy, this.size, this.fresh] = [no, '', null, false];
    this.reset();
    await this.measure();
    const { per } = plainUnit(this.d.units);
    this.thick.set(`${this.furn.aparts[i]?.row ?? -1}`, { to: num(mm / per, 1 + Math.ceil(Math.log10(per)), this.comma), keep: '' });
    this.open.add('thick');
    this.draw();
  }
  /** 가구를 다시 나눴다 */
  regroup(): void {
    if (!this.list) return;
    this.turn++;
    this.busy = '';
    this.reset();
    void this.measure();
  }
  /** 631차: 이 가구 말고 다른 것이 파일에 있나 */
  private get others(): boolean {
    const { unit } = this;
    return !!unit && unit.own.length < this.furn.aparts.length;
  }
  /** 나머지는 빼고 이 가구만 고치기로 했나 */
  private only = false;
  private reset(): void {
    this.only = false;
    [this.made, this.report, this.failed, this.said] = [null, null, [], []];
    [this.parts, this.groups] = [{}, {}];
    this.snap.clear();
    this.thick.clear();
    this.split = { 0: { how: 'even' }, 1: { how: 'even' }, 2: { how: 'even' } };
    for (const a of [0, 1, 2] as const) [this.to[a], this.grow[a]] = ['', []];
    this.bad.clear();
    this.paint();
  }
  /** 630차: 이 창에서 아직 고치지 않았다: 기억한 크기를 칸에 넣는다 */
  private fresh = true;
  /** 기억한 것을 칸에. 없거나 그 가구가 없으면 false */
  private recall(): boolean {
    this.fresh = false;
    const k = this.host.kept?.();
    const units = unitsOf(this.furn);
    if (!k || !units.some((u) => u.no === k.no)) return false;
    this.reset();
    const { per } = plainUnit(this.d.units);
    const show = (mm: number): string => num(mm / per, 2 + Math.ceil(Math.log10(per)), this.comma);
    this.no = k.no;
    for (const a of [0, 1, 2] as const) {
      const s = k.split[a];
      [this.to[a], this.grow[a]] = [k.to[a] === null ? '' : show(k.to[a]!), s.how === 'own' ? [...s.grow] : []];
      this.split[a] = s.how === 'own' ? { how: 'own' } : { ...s };
    }
    [this.parts, this.groups] = [{ ...k.parts }, { ...k.groups }];
    for (const i of k.snap) this.snap.add(i);
    for (const [key, mm, keep] of k.thick) this.thick.set(key, { to: show(mm), keep });
    this.only = !!k.only;
    return true;
  }
  /** 지금 칸에 넣은 것 */
  private snapshot(no: number, to: SizeAsk['to']): KeptSize {
    return {
      no, to: [...to], split: ([0, 1, 2] as const).map((a): SizeSplit => { const s = this.split[a]; return s.how === 'own' ? { how: 'own', grow: [...this.grow[a]] } : ({ ...s } as SizeSplit); }) as KeptSize['split'], parts: { ...this.parts }, groups: { ...this.groups }, snap: [...this.snap],
      thick: [...this.thick].flatMap(([key, x]): KeptSize['thick'] => { const mm = this.read(x.to); return mm ? [[key, mm, x.keep]] : []; }), ...(this.only ? { only: true as const } : {}),
    };
  }
  /** 630차: 기억한 크기로 다시 짓고 연다(다른 고침과 차례로). 열었으면 true */
  async redo(): Promise<boolean> {
    if (!(await this.furn.ready()) || !this.recall()) return false;
    this.size = null;
    await this.measure();
    await this.build();
    if (!this.made) return false;
    if (this.others && !this.only) return this.openAll();
    this.host.open(this.made);
    return true;
  }
  /** 이 가구만 */
  private openOnly(made: Built): void {
    if (this.others && !this.only) { this.only = true; this.host.keep?.(this.snapshot(made.unit.no, made.ask.to)); }
    this.host.open(made);
  }
  /** 631차: 나머지는 그대로 두고 이 가구만 바꾼 온 파일. 열었으면 true */
  private async openAll(): Promise<boolean> {
    const { made } = this;
    if (!made) return false;
    const turn = ++this.turn;
    if (this.only) { this.only = false; this.host.keep?.(this.snapshot(made.unit.no, made.ask.to)); }
    [this.busy, this.failed] = ['all', []];
    this.draw();
    let got: MeshFile | { why: Mixed } = { why: [] };
    try {
      got = await this.host.make({ ...made.ask, rest: true }, (f) => { const bar = this.body?.querySelector('progress'); if (bar && turn === this.turn) bar.value = f; });
    } catch (e) {
      console.error(e);
    }
    if (turn !== this.turn) return false;
    this.busy = '';
    if ('why' in got || !got.sized?.scene) {
      this.failed = 'why' in got && got.why.length ? got.why : ['가구를 짓지 못했습니다.'];
      this.draw();
      this.land('all');
      return false;
    }
    this.draw();
    const base = baseName(this.d.name).replace(/\.[^./\\]+$/, '');
    this.host.open({ ...made, file: got, ask: { ...made.ask, rest: true }, name: made.name.startsWith(base) ? made.name : `${base} ${made.name}` });
    return true;
  }
  private get unit(): Unit | null {
    const l = unitsOf(this.furn);
    return l.find((u) => u.no === this.no) ?? l[0] ?? null;
  }
  /** 고른 가구의 지금 크기 */
  private async measure(): Promise<void> {
    const { turn } = this;
    try {
      if (!(await this.furn.ready()) || turn !== this.turn) return this.draw();
      if (this.fresh) this.recall();
      const { unit } = this;
      if (!unit?.own.length) return this.draw();
      this.no = unit.no;
      const g = standing(this.d, this.furn, await this.wood(unit), unit);
      let r = g.next();
      while (!r.done) r = g.next();
      if (turn !== this.turn) return;
      this.size = r.value.size;
    } catch (e) {
      console.error(e);
    }
    this.draw();
  }
  /** 가구에 든 부품 가운데 철물의 조각을 뺀 것 */
  private async wood(unit: Unit): Promise<number[]> {
    const iron = new Set((await this.irons(unit)).flat());
    return unit.own.filter((i) => !iron.has(i));
  }
  private async irons(unit: Unit): Promise<number[][]> {
    const goods = await this.host.goods();
    if (!goods || !(await goods.ready())) return [];
    this.kinds = goods.loads().map((k) => ({ name: k.name, own: k.items.flatMap((x) => [...x.own]) }));
    return ironsIn(goods.loads(), unit);
  }

  // ───────────────────────── 묻기 ─────────────────────────

  private get inch(): boolean {
    return ['in', 'ft', 'yd'].includes(plainUnit(this.d.units).name);
  }
  private get comma(): boolean {
    return usesDecimalComma(document.documentElement.lang);
  }
  private readonly n = (mm: number): string => { const { per } = plainUnit(this.d.units); return fmtNum(mm / per, 1 + Math.ceil(Math.log10(per))); };
  private len(mm: number): string {
    return `${this.n(mm)} ${plainUnit(this.d.units).name}`;
  }
  /** 칸의 글 → mm. 비었으면 null, 읽지 못했으면 undefined */
  private read(s: string): number | null | undefined {
    const v = s.trim();
    if (!v) return null;
    const { name } = plainUnit(this.d.units);
    return nestLength('length', /^[\d.,\s]+$/.test(v) && !this.inch ? `${v} ${name}` : v, this.inch ? 'in' : 'mm', this.comma) ?? undefined;
  }
  private async askOf(unit: Unit, to: SizeAsk['to'], own: boolean): Promise<SizeAsk> {
    const irons = await this.irons(unit);
    const metal = new Set(irons.flat());
    const wood = unit.own.filter((i) => !metal.has(i));
    const g = standing(this.d, this.furn, wood, unit);
    let r = g.next();
    while (!r.done) r = g.next();
    const { right, front } = r.value.at;
    const split = ([0, 1, 2] as const).map((a): SizeSplit => { const s = this.split[a]; return s.how === 'own' ? (own && this.grow[a].length ? { how: 'own', grow: [...this.grow[a]] } : { how: 'even' }) : { ...s } as SizeSplit; }) as SizeAsk['split'];
    const thick = this.thicks(wood);
    return { own: wood, irons, right: [right[0]!, right[1]!], front: [front[0]!, front[1]!], to, split, parts: { ...this.parts }, groups: { ...this.groups }, kits: await this.host.kits(), ...(this.snap.size ? { snap: [...this.snap] } : {}), ...(thick.length ? { thick } : {}) };
  }
  /** 두께를 바꿀 수 있는 줄들: 판만. 줄마다 든 부품 */
  private plates(own: readonly number[]): Map<number, number[]> {
    const out = new Map<number, number[]>();
    for (const i of own) { const row = this.furn.aparts[i]?.row ?? -1; if (row >= 0 && !this.list!.rows[row]!.bar) out.set(row, [...(out.get(row) ?? []), i]); }
    return new Map([...out].sort((a, b) => a[0] - b[0]));
  }
  private thicks(own: readonly number[]): Thick[] {
    if (!this.thick.size) return [];
    return [...this.plates(own)].flatMap(([row, l]): Thick[] => {
      // 줄에 따로 넣은 것이 두께마다 넣은 것보다 먼저다
      const got = [`${row}`, `t${this.list!.rows[row]!.size[2].toFixed(1)}`].map((k) => this.thick.get(k)).find((x) => x?.to.trim());
      const to = got && this.read(got.to);
      return to ? [{ own: l, to, ...(got.keep ? { keep: got.keep } : {}) }] : [];
    });
  }
  /** 이름과 치수: 「장 700 × 720」 */
  private title(unit: Unit, to: SizeAsk['to'], thick: readonly Pick<Thick, 'to'>[] = []): string {
    const base = unit.name.length ? mixText(unit.name) : baseName(this.d.name).replace(/\.[^./\\]+$/, '');
    return `${base} ${([0, 2, 1] as const).flatMap((a) => (to[a] === null ? [] : [this.n(to[a]!).replace(/[^\d.,]/g, '')])).join(' × ')} ${[...new Set(thick.map((x) => x.to))].map((v) => `T${this.n(v).replace(/[^\d.,]/g, '')}`).join(' ')}`.trim();
  }
  /** 짓는다. 고친 것이 있으면 다시 */
  private async build(at?: string): Promise<void> {
    const { unit } = this;
    const turn = ++this.turn;
    const alive = (): boolean => turn === this.turn;
    [this.made, this.failed, this.said] = [null, [], []];
    this.paint();
    if (!unit) return;
    const to = ([0, 1, 2] as const).map((a) => this.read(this.to[a])) as (number | null | undefined)[];
    const wrong = ([0, 1, 2] as const).filter((a) => to[a] === undefined);
    wrong.forEach((a) => this.bad.set(`to-${a}`, this.to[a]));
    if (wrong.length) { this.draw(); return this.land(`to-${wrong[0]!}`); }
    const [thin] = [...this.thick].filter(([, x]) => this.read(x.to) === undefined);
    if (thin) { this.bad.set(`thick-${thin[0]}`, thin[1].to); this.open.add('thick'); this.draw(); return this.land(`thick-${thin[0]}`); }
    const thick = [...this.thick.values()].some((x) => x.to.trim());
    const own = ([0, 1, 2] as const).some((a) => this.split[a].how === 'own' && this.grow[a].some((v) => Math.abs(v) > 1e-6));
    if (to.every((v) => v === null) && !own && !thick) { [this.report, this.failed] = [null, ['새 크기를 하나 넣으세요.']]; this.draw(); return this.land('to-0'); }
    this.busy = 'one';
    this.draw();
    let ask: SizeAsk;
    let got: MeshFile | { why: Mixed };
    try {
      ask = await this.askOf(unit, to as SizeAsk['to'], true);
      if (!alive()) return;
      got = await this.host.make(ask, (f) => { const bar = this.body?.querySelector('progress'); if (bar && alive()) bar.value = f; });
    } catch (e) {
      console.error(e);
      if (!alive()) return;
      [this.busy, this.report, this.failed] = ['', null, ['가구를 짓지 못했습니다.']];
      return this.draw();
    }
    if (!alive()) return;
    this.busy = '';
    if ('why' in got || !got.sized) {
      [this.report, this.failed] = [null, 'why' in got ? got.why : ['가구를 짓지 못했습니다.']];
      this.draw();
      return this.land('go');
    }
    this.report = got.sized;
    if (got.sized.scene) {
      const now = got.sized.now;
      this.host.keep?.(this.snapshot(unit.no, to as SizeAsk['to']));
      this.made = { file: got, ask, unit, sets: 1, name: this.title(unit, ([0, 1, 2] as const).map((a) => (Math.abs(now[a] - got.sized!.size[a]) > 0.05 ? now[a] : null)) as SizeAsk['to'], got.sized.thick) };
    }
    this.paint();
    this.draw();
    this.land(at ?? 'go');
  }

  // ───────────────────────── 3D 보기에 겹치기 ─────────────────────────

  private svg: SVGPathElement | null = null;
  private paint(): void {
    const over = this.host.overlay();
    const lines = this.ghost && this.made ? this.report?.lines : undefined;
    this.svg?.remove();
    this.svg = null;
    if (!over) return;
    if (!lines?.length) return over.set('resize', null);
    const path = svgEl('path', { class: 'resize-ghost' });
    this.svg = path;
    over.svg.append(path);
    over.set('resize', (f) => {
      let d = '';
      for (let k = 0; k < lines.length; k += 6) {
        const s = screenSegment(f, lines.subarray(k, k + 3) as unknown as number[], lines.subarray(k + 3, k + 6) as unknown as number[]);
        if (s) d += `M${s[0].toFixed(1)} ${s[1].toFixed(1)}L${s[2].toFixed(1)} ${s[3].toFixed(1)}`;
      }
      path.setAttribute('d', d);
    });
  }

  // ───────────────────────── 글 ─────────────────────────

  private part(i: number): Mixed {
    const a = this.furn.aparts[i];
    const { rows } = this.list!;
    if (!a || a.row < 0) return ['판이 아닌 것'];
    const r = rows[a.row]!;
    return mix`${put([`${noOf(rows, a.row)}번`])} ${put(names(r))}`;
  }
  private stop({ why, axis, i, k = 0, by = 0, own }: SizeStop): Mixed {
    const who = i === undefined ? null : put(this.part(i));
    const say = (m: Mixed): Mixed => (who ? joinMixed([[who], m]) : m);
    const far = this.len(Math.abs(by));
    switch (why) {
      case 'room': return joinMixed([[NAME[axis]], ['늘릴 칸을 찾지 못했습니다. 부품이 서로 너무 가깝습니다.']]);
      case 'span': return joinMixed([[NAME[axis]], [`${fmtCount(k + 1)}번째 칸이 없어집니다`]]);
      case 'part': return say(['남는 크기가 없습니다']);
      case 'out': return say([`구멍이나 홈이 판 밖으로 ${far} 나갑니다`]);
      case 'hit': return say(['옮긴 구멍이나 홈이 다른 것과 겹치거나 지나칩니다']);
      case 'iron': return say(own?.length ? ['달린 철물보다 좁아집니다'] : ['철물이 판 밖으로 나갑니다']);
      case 'skew': return say(['비스듬히 놓여 늘릴 수 없습니다']);
      case 'dense': return say(['윤곽이 휘거나 촘촘해 늘릴 데를 알 수 없습니다']);
      case 'curve': return say(['둥근 데가 늘릴 자리에 걸칩니다']);
      case 'bend': return say(['면이 평평하지 않게 됩니다']);
      case 'tilt': return say(['비스듬히 놓여 두께를 바꿀 수 없습니다']);
      case 'miter': return say(['두께가 달라지면 비스듬히 켠 면의 각이 달라집니다']);
      default: return say(['지은 모양을 부품으로 다시 읽지 못했습니다']);
    }
  }
  /** 지었지만 살필 것 */
  private notes(r: SizeReport): Mixed[] {
    const list = (l: readonly number[]): ReturnType<typeof F> => put(joinMixed([...new Map(l.map((i) => [mixText(this.part(i)), this.part(i)])).values()], ', '));
    return [
      ...this.thickNotes(r),
      ...r.short.map(({ own, axis, by }): Mixed => joinMixed([this.iron(own), [NAME[axis]], [by > 0 ? `철물은 늘리지 않아 ${this.len(by)} 모자랍니다` : `철물은 줄이지 않아 ${this.len(-by)} 남습니다`]])),
      ...(r.flips.length ? [mix`긴 쪽이 바뀐 부품: ${list(r.flips)}. 결이 돌아가지 않게 짧은 쪽을 결에 맞춰 앉힙니다. 「원판에 앉히기」의 「부품마다 90° 돌리기」에서 바꿀 수 있습니다.`] : []),
      ...r.opened.map(({ i, axis, by }): Mixed => mix`${put(this.part(i))}: 따낸 자리가 판과 함께 달라졌습니다(${put([NAME[axis]])} ${this.len(Math.abs(by))}). 그대로 두려면 「구멍과 홈이 지키는 자리」에서 그 두 끝을 「가운데를 지킴」으로 고르세요.`),
      ...r.perched.flatMap(({ i, by, at, done }): Mixed[] => (done ? [] : [at === undefined ? mix`${put(this.part(i))}: 얹은 다보 구멍과 ${this.len(Math.abs(by))} 어긋나게 됩니다. 구멍의 줄마다 어긋난 만큼이 달라 저절로 맞출 수 없습니다. 「칸마다 직접」으로 칸의 너비를 고쳐 맞추세요.` : mix`${put(this.part(i))}: 얹은 다보 구멍과 ${this.len(Math.abs(by))} 어긋나게 됩니다. 아래에서 가까운 구멍에 맞출 수 있습니다.`])),
      ...r.parted.map(({ i, n }): Mixed => mix`${put(this.part(i))}: 한 줄에 놓인 같은 구멍 ${fmtCount(n)}개의 간격이 달라졌습니다. 레일처럼 함께 뚫는 구멍이면 「철물 구멍의 틀」에 기억한 뒤 다시 지으세요.`),
      ...(['holes', 'apart', 'bite'] as const).flatMap((why): Mixed[] => {
        const l = r.worse.filter((x) => x.why === why);
        if (!l.length) return [];
        const [n, where] = [fmtCount(l.length), F(`${l.slice(0, 6).map((x) => `${mixText(this.part(x.a))} ↔ ${mixText(this.part(x.b))}`).join(', ')}${l.length > 6 ? ' …' : ''}`)];
        return [why === 'holes' ? mix`구멍이 서로 맞지 않게 된 자리 ${n}곳: ${where}` : why === 'apart' ? mix`떨어지게 된 자리 ${n}곳: ${where}` : mix`서로 파고들게 된 자리 ${n}곳: ${where}`];
      }),
      ...(r.off.length ? [mix`판이나 각재가 아니라 늘리지 않은 것 ${fmtCount(r.off.length)}개`] : []),
    ];
  }
  /** 619차: 두께를 바꾼 판과 그대로 둔 면, 맞출 수 없는 경첩 */
  private thickNotes({ thick = [], lids = [], now, size }: SizeReport): Mixed[] {
    const by = new Map<string, { x: (typeof thick)[number]; n: number }>();
    for (const x of thick) { const key = `${this.furn.aparts[x.i]?.row} ${x.axis} ${x.keep}`; const had = by.get(key); if (had) had.n++; else by.set(key, { x, n: 1 }); }
    const doors = new Map<string, (typeof lids)[number]>(lids.map((l) => [`${this.furn.aparts[l.i]?.row} ${l.more.toFixed(1)}`, l]));
    const deeper = now[1] - size[1];
    return [
      ...[...by.values()].map(({ x, n }): Mixed => joinMixed([this.part(x.i), ...(n > 1 ? [[`${fmtCount(n)}개`]] : []), [`두께 ${this.n(x.from)} → ${this.len(x.to)}`], mix`그대로 둔 쪽: ${F(uiText(KEPT[x.axis][x.keep]))}`])),
      ...(thick.some((x) => x.axis === 1) && Math.abs(deeper) > 0.05 ? [[`가구의 깊이가 달라집니다: ${this.n(size[1])} → ${this.len(now[1])}. 앞을 덮는 문과 앞판은 안쪽 면을 그대로 두고 바깥으로 달라집니다.`]] : []),
      ...[...doors.values()].map(({ i, more }): Mixed => (more > 0 ? mix`${put(this.part(i))}: 옆의 판이 두꺼워져 문이 그 판을 ${this.len(more)} 더 덮어야 합니다. 컵 구멍은 그대로 두었으니 경첩의 컵 자리나 받침의 높이를 철물의 표에서 맞추세요.` : mix`${put(this.part(i))}: 옆의 판이 얇아져 문이 그 판을 ${this.len(0 - more)} 덜 덮어야 합니다. 컵 구멍은 그대로 두었으니 경첩의 컵 자리나 받침의 높이를 철물의 표에서 맞추세요.`)),
    ];
  }
  private iron(own: readonly number[]): Mixed {
    const k = this.kinds.find((x) => x.own.some((i) => own.includes(i)));
    return k?.name ?? ['철물'];
  }
  /** 철물의 이름들(모자란 철물을 말할 때) */
  private kinds: { name: Mixed; own: number[] }[] = [];
  private groupText(g: SizeGroup): Mixed {
    const [w, d, t] = [0, 1, 2].map((c) => g.box[c + 3]! - g.box[c]!) as [number, number, number];
    const what: Mixed = g.run ? [`${this.len(g.run.pitch)} 간격의 줄 ${fmtCount(g.run.n)}개`] : g.main ? ['따낸 자리나 열린 홈'] : g.n ? [`구멍이나 홈 ${fmtCount(g.n)}개`] : ['철물'];
    return joinMixed([what, [`${this.n(w)} × ${this.n(d)} × ${this.len(t)}`], ...([0, 1] as const).map((k): Mixed => [F(`${uiText(FROM[g.axis][k])} ${this.len(g.at[k])}`)]), ...(g.more?.length ? [mix`함께: ${put(joinMixed([...new Map(g.more.map((i) => [mixText(this.part(i)), this.part(i)])).values()], ', '))}`] : [])]);
  }

  // ───────────────────────── 화면 ─────────────────────────

  render(host: HTMLElement): void {
    if (!this.list) return;
    this.body = h('div', { class: 'nest resize cmp-list' });
    host.append(groupSection('크기를 바꾼 가구', this.body));
    this.draw();
  }
  private land(key: string): void {
    const to = [...(this.body?.querySelectorAll<HTMLElement>('[data-size]') ?? [])].find((x) => x.dataset.size === key);
    to?.focus({ preventScroll: true });
    if (to) queueMicrotask(() => to.scrollIntoView?.({ block: 'nearest' }));
  }
  private button(key: string, name: string, run: () => void, off = false, attrs: Record<string, string> = {}): HTMLButtonElement {
    const b = h('button', { class: 'mini-btn', type: 'button', 'data-size': key, ...attrs, disabled: off || !!this.busy }, name);
    b.addEventListener('click', run);
    return b;
  }
  private input(key: string, value: string, set: (v: string) => void, attrs: Record<string, string> = {}): HTMLInputElement {
    const bad = this.bad.get(key);
    const x = h('input', { type: 'text', class: 'nest-input', 'data-size': key, autocomplete: 'off', autocapitalize: 'off', autocorrect: 'off', spellcheck: 'false', maxlength: '60', ...attrs, ...(bad === undefined ? {} : { 'aria-invalid': 'true', 'aria-describedby': 'resize-error' }) });
    x.value = bad ?? value;
    x.disabled = !!this.busy;
    x.addEventListener('change', () => { this.bad.delete(key); set(x.value); });
    return x;
  }
  private field(name: string, x: HTMLElement): HTMLElement {
    return h('label', { class: 'nest-field' }, h('span', {}, name), x);
  }
  private select(key: string, options: readonly (readonly [string, Mixed])[], value: string, set: (v: string) => void, label?: string): HTMLSelectElement {
    const x = h('select', { class: 'nest-input', 'data-size': key, ...SKIP, ...(label ? { 'aria-label': label, 'data-i18n-keep': 'aria-label' } : {}) }, ...options.map(([v, m]) => h('option', { value: v }, mixText(m))));
    x.value = value;
    x.disabled = !!this.busy;
    x.addEventListener('change', () => set(x.value));
    return x;
  }
  private fold(key: string, title: Mixed, fill: (el: HTMLElement) => void): HTMLElement {
    const el = h('details', { class: 'nest-turns', open: this.open.has(key) }, h('summary', { 'data-size': `fold-${key}`, ...SKIP }, ...mixNodes(title)));
    if (el.open) fill(el);
    el.addEventListener('toggle', () => { this.open[el.open ? 'add' : 'delete'](key); if (el.open && el.childElementCount < 2) fill(el); });
    return el;
  }
  private rows(key: string, count: number, one: (k: number) => HTMLElement): HTMLElement[] {
    const ul = h('ul', { class: 'sums-list sets-list' });
    const to = Math.min(this.shown.get(key) ?? LINES, count);
    const add = (k: number): HTMLElement => { const li = one(k); ul.append(li); return li.querySelector<HTMLElement>('button, select') ?? li; };
    for (let k = 0; k < to; k++) add(k);
    const more = moreBtn(count, to, LINES, (from, end) => { this.shown.set(key, end); const first = add(from); for (let k = from + 1; k < end; k++) add(k); return first; });
    return [ul, ...(more ? [more] : [])];
  }

  private draw(): void {
    const { body, report: r, made, busy, unit } = this;
    if (!body || !this.list) return;
    const old = document.activeElement as HTMLElement | null;
    const at = body.contains(old) ? old!.dataset.size : undefined;
    const stops = r?.stops ?? [];
    const errors: Mixed[] = [...(this.bad.size ? [['0보다 큰 길이를 넣으세요. 비우면 그대로 둡니다.']] : []), ...(this.failed.length ? [this.failed] : []), ...stops.map((x) => this.stop(x))];
    const many = unitsOf(this.furn);
    const pick = h('select', { class: 'nest-input', 'data-size': 'unit', ...SKIP });
    const field = h('label', { class: 'nest-field unit-field' }, h('span', {}, '크기를 바꿀 가구'), pick);
    if (many.length > 1) {
      unitOptions(pick, many, unit);
      pick.options[0]?.remove();
      pick.disabled = !!busy;
      pick.addEventListener('change', () => { this.turn++; this.no = Number(pick.value); this.size = null; this.reset(); void this.measure(); this.host.light(this.unit?.own ?? []); });
    }
    const status: Mixed = busy ? [busy === 'all' ? '나머지와 함께 짓는 중…' : '새 크기로 짓는 중…'] : this.said.length ? this.said : made && r ? this.sum(r) : stops.length ? ['지을 수 없습니다'] : this.size ? joinMixed([['지금 크기'], ...AXES.map((a): Mixed => mix`${put([NAME[a]])} ${this.n(this.size![a]!)}`)]).concat([` ${plainUnit(this.d.units).name}`]) : ['가구의 크기를 재는 중…'];
    body.replaceChildren(
      hint('가구 하나의 폭, 높이, 깊이를 새로 넣으면 늘 부품과 옮길 구멍을 셈해 부품표와 도면, 재단, 견적까지 냅니다. 두께와 철물의 크기는 늘리지 않습니다. 모형 파일은 고치지 않습니다.'),
      ...(many.length > 1 ? [h('div', { class: 'nest-fields' }, field)] : []),
      h('div', { class: 'nest-fields' }, ...AXES.map((a) => this.field(LABEL[a](plainUnit(this.d.units).name), this.input(keyOf('to', a), this.to[a], (v) => { this.to[a] = v; if (this.split[a].how === 'own') this.split[a] = { how: 'even' }; if (this.read(v) === undefined) { this.bad.set(keyOf('to', a), v); this.draw(); } else if (this.bad.size) this.draw(); }, { enterkeyhint: 'go', placeholder: this.size ? num(this.size[a]! / plainUnit(this.d.units).per, 2, this.comma) : '' })))),
      ...this.splits(r),
      ...(unit ? [this.fold('thick', this.thick.size ? [`판의 두께 바꾸기 ${fmtCount(this.thick.size)}`] : ['판의 두께 바꾸기'], (el) => this.thickRows(el, unit))] : []),
      h('p', { class: 'nest-error resize-stops', id: 'resize-error', role: 'alert', hidden: !errors.length, ...SKIP }, ...errors.flatMap((m, k) => [...(k ? [h('br')] : []), ...mixNodes(m)])),
      h('div', { class: 'file-acts' }, this.button('go', '이 크기로 짓기', () => void this.build()), ...(r || Object.keys(this.parts).length + Object.keys(this.groups).length + this.snap.size + this.thick.size ? [this.button('reset', '처음으로', () => { this.turn++; this.reset(); this.host.keep?.(undefined); this.draw(); this.land('to-0'); })] : [])),
      h('p', { class: 'cmp-status', role: 'status', ...SKIP }, ...mixNodes(status)),
      busy ? h('progress', { max: 1, 'aria-label': '새 크기로 짓는 중…', style: 'width:100%' }) : '',
      ...(stops.length ? [hint('「늘리는 부품」이나 「구멍과 홈이 지키는 자리」에서 고치거나, 나누는 법이나 크기를 바꿔 다시 지으세요.')] : []),
      ...(r && !busy ? this.answer(r) : []),
      this.fold('many', ['여러 벌: 집마다의 크기'], (el) => this.sheet(el)),
      hint('60 mm 안에 모인 것은 한 기둥으로 보아 틈과 물러난 거리를 그대로 두고, 그 사이의 칸만 늘립니다. 구멍은 닿은 판이나 함께 다는 철물을 따라가고, 나머지는 가까운 끝에서의 거리를 지킵니다. 가운데 있던 것은 가운데에 둡니다.'),
    );
    if (at !== undefined && document.activeElement !== old) [...body.querySelectorAll<HTMLElement>('[data-size]')].find((x) => x.dataset.size === at)?.focus({ preventScroll: true });
  }
  private sum(r: SizeReport): Mixed {
    if (r.thick?.length && r.now.every((v, a) => Math.abs(v - r.size[a]!) <= 0.05)) return [`판 ${fmtCount(r.thick.length)}개의 두께를 바꿨습니다. 가구의 바깥 크기는 그대로입니다.`];
    return joinMixed(AXES.flatMap((a): Mixed[] => (Math.abs(r.now[a] - r.size[a]) > 0.05 ? [mix`${put([NAME[a]])} ${this.n(r.size[a])} → ${this.len(r.now[a])}`] : [])));
  }
  /** 619차: 줄마다의 새 두께. 같은 두께의 줄이 여럿이면 한꺼번에도 */
  private thickRows(el: HTMLElement, unit: Unit): void {
    const { per, name } = plainUnit(this.d.units);
    const l = [...this.plates(unit.own)];
    const same = new Map<string, { t: number; n: number; rows: number }>();
    for (const [row, own] of l) { const t = this.list!.rows[row]!.size[2]; const key = `t${t.toFixed(1)}`; const had = same.get(key) ?? { t, n: 0, rows: 0 }; same.set(key, { t, n: had.n + own.length, rows: had.rows + 1 }); }
    const lines: { key: string; name: Mixed; t: number }[] = [...[...same].filter(([, x]) => x.rows > 1).map(([key, { t, n }]) => ({ key, name: [`두께 ${this.len(t)}인 판 모두 ${fmtCount(n)}개`] as Mixed, t })), ...l.map(([row, own]) => ({ key: `${row}`, name: joinMixed([this.part(own[0]!), [`두께 ${this.len(this.list!.rows[row]!.size[2])}`], ...(own.length > 1 ? [[`${fmtCount(own.length)}개`]] : [])]), t: this.list!.rows[row]!.size[2] }))];
    el.append(
      hint('새 두께를 넣고 「이 크기로 짓기」를 누르면 이웃 판의 폭과 홈의 너비, 맞댄 구멍의 자리가 함께 맞습니다. 판의 면에서 판 구멍과 홈은 깊이를 그대로 둡니다.'),
      hint('가구의 바깥 크기는 그대로 둡니다: 옆판은 바깥 면, 선반과 밑판은 아랫면, 윗판은 윗면, 칸막이는 가운데를 두고 달라집니다. 앞을 덮는 문과 앞판만 안쪽 면을 그대로 둡니다.'),
      ...this.rows('thick', lines.length, (k) => {
        const x = lines[k]!;
        const now = this.thick.get(x.key) ?? { to: '', keep: '' as const };
        const label = mixText(x.name);
        const put_ = (more: Partial<typeof now>): void => { const next = { ...now, ...this.thick.get(x.key), ...more }; if (next.to.trim() || next.keep) this.thick.set(x.key, next); else this.thick.delete(x.key); };
        const input = this.input(`thick-${x.key}`, now.to, (v) => { put_({ to: v }); if (this.read(v) === undefined) this.bad.set(`thick-${x.key}`, v); if (this.bad.size) this.draw(); }, { enterkeyhint: 'go', placeholder: num(x.t / per, 2, this.comma), 'aria-label': mixText(mix`${F(label)}: 새 두께(${F(name)})`), 'data-i18n-keep': 'aria-label' });
        const keep = this.select(`keep-${x.key}`, [['', ['그대로 둘 면: 저절로']], ['lo', ['왼쪽 · 앞 · 아래 면을 그대로']], ['mid', ['가운데를 그대로']], ['hi', ['오른쪽 · 뒤 · 위 면을 그대로']]], now.keep, (v) => put_({ keep: v as typeof now.keep }), mixText(mix`${F(label)}: 그대로 둘 면`));
        return h('li', {}, h('div', { class: 'nest-turn resize-thick' }, h('span', SKIP, ...mixNodes(x.name)), h('span', { class: 'resize-thick-in' }, input, keep)));
      }),
    );
  }
  /** 쪽마다 늘어난 만큼을 나누는 법 */
  private splits(r: SizeReport | null): HTMLElement[] {
    const { name: unit, per } = plainUnit(this.d.units);
    return AXES.flatMap((a) => {
      const spans = r?.axes.find((x) => x.axis === a)?.spans ?? [];
      if (spans.length < 2 && !(this.split[a].how === 'own' && spans.length)) return [];
      const s = this.split[a];
      const value = s.how === 'one' ? `one-${s.k}` : s.how;
      const where = (k: number): string => `${this.n(spans[k]!.lo)} ~ ${this.n(spans[k]!.hi)} ${unit}`;
      const again = (): void => void this.build(keyOf('split', a));
      const pick = this.select(keyOf('split', a), [['even', ['고르게(같은 부품은 같게)']], ['ratio', ['지금 폭에 비례해']], ...spans.map((_, k): readonly [string, Mixed] => [`one-${k}`, [`${fmtCount(k + 1)}번째 칸만(${where(k)})`]]), ['own', ['칸마다 직접']]], value, (v) => {
        const one = /^one-(\d+)$/.exec(v);
        if (v === 'own') this.grow[a] = spans.map((x) => x.grow);
        this.split[a] = one ? { how: 'one', k: Number(one[1]) } : { how: v as 'even' | 'ratio' | 'own' };
        if (v === 'own') { this.draw(); this.land(keyOf('grow', a, 0)); } else again();
      });
      const own = s.how !== 'own' ? [] : [h('div', { class: 'nest-fields' }, ...spans.map((x, k) => this.field(`${fmtCount(k + 1)}번째 칸의 새 너비(${unit})`, this.input(keyOf('grow', a, k), num((x.hi - x.lo + (this.grow[a][k] ?? 0)) / per, 2, this.comma), (v) => {
        const mm = this.read(v);
        if (!mm) { this.bad.set(keyOf('grow', a, k), v); return this.draw(); }
        this.grow[a][k] = mm - (x.hi - x.lo);
        this.to[a] = '';
        // 다시 그리면 이 칸을 떠나며 누른 「이 크기로 짓기」가 바뀌어 누름이 사라진다(619차)
        const all = this.body?.querySelector<HTMLInputElement>(`[data-size="${keyOf('to', a)}"]`);
        if (all) all.value = '';
        if (this.bad.size) this.draw();
      })))), hint('전체 크기는 칸의 너비를 모두 더해 정합니다. 고친 뒤 「이 크기로 짓기」를 누르세요.')];
      return [h('div', { class: 'nest-fields' }, this.field(SPLIT[a], pick)), ...own];
    });
  }
  /** 631차: 나머지는 그대로 두므로, 새로 겹치거나 벌어진 가구를 말한다. 가구마다 가장 큰 것 하나 */
  private beside(r: SizeReport): HTMLElement[] {
    if (!this.others) return [];
    const unitOf = (i: number): Unit | null => this.furn.units.find((q) => q.own.includes(i)) ?? null;
    const l = besideOf(r.near ?? [], (i) => unitOf(i) ?? i).map((x) => ({ ...x, name: typeof x.who === 'number' ? this.part(x.who) : ([F(unitText(x.who))] as Mixed), own: typeof x.who === 'number' ? [x.who] : x.who.own })).sort((a, b) => b.by - a.by);
    const say = ({ name, axis, side, by }: (typeof l)[number]): Mixed => (by > 0 ? mix`${put(name)}: 이 가구와 ${F(uiText(END[axis][side]))}에서 ${this.len(by)} 겹침` : mix`${put(name)}: 이 가구의 ${F(uiText(END[axis][side]))}에서 ${this.len(0 - by)} 벌어짐`);
    return [
      hint('「나머지와 함께 보기」는 파일의 다른 가구와 판을 그대로 두고 이 가구만 바꾼 부품표와 재단, 견적입니다. 「이 가구만 보기」에는 나머지가 없습니다.'),
      ...(l.length ? [h('h4', { class: 'nest-head' }, '나머지와 겹치거나 벌어진 것'), hint('나머지는 옮기거나 줄이지 않습니다. 함께 쓰는 상판과 걸레받이의 길이도 그대로입니다.'), ...this.rows('near', l.length, (k) => { const x = l[k]!; const b = h('button', { class: `cmp-row sum-row${x.by > 0 ? ' fit-no' : ''}`, type: 'button' }, h('span', { class: 'cmp-name', ...SKIP }, ...mixNodes(say(x)))); b.addEventListener('click', () => this.host.light(x.own)); return h('li', {}, b); })] : []),
    ];
  }
  /** 지은 답 */
  private answer(r: SizeReport): HTMLElement[] {
    const { made } = this;
    const notes = made ? this.notes(r) : [];
    const check = h('input', { type: 'checkbox', 'data-size': 'ghost' });
    check.checked = this.ghost;
    check.addEventListener('change', () => { this.ghost = check.checked; this.paint(); });
    const grown = [...new Map(r.parts.filter((p) => p.can).map((p) => [`${p.axis} ${p.row}`, p])).entries()];
    const groups = r.groups.filter((g) => g.rule !== 'tie');
    const by = new Map<string, { i: number; own: number[]; was: readonly number[]; now: readonly number[] }>();
    for (const x of r.boxes ?? []) { const row = this.furn.aparts[x.i]?.row ?? -1; const key = `${row} ${[...x.was, ...x.now].map((v) => v.toFixed(1)).join()}`; const had = by.get(key); if (had) had.own.push(x.i); else by.set(key, { i: x.i, own: [x.i], was: x.was, now: x.now }); }
    const changed = [...by.values()].filter((x) => x.was.some((v, c) => Math.abs(v - x.now[c]!) > 0.05));
    const still = (r.boxes?.length ?? 0) - changed.reduce((n, x) => n + x.own.length, 0);
    return [
      ...(notes.length ? [h('ul', { class: 'nest-lots resize-notes', ...SKIP }, ...notes.map((m) => h('li', {}, ...mixNodes(m))))] : []),
      ...(made ? [
        ...this.beside(r),
        h('div', { class: 'file-acts' }, ...(this.others ? [this.button('all', '나머지와 함께 보기', () => void this.openAll())] : []), this.button('open', this.others ? '이 가구만 보기' : '이 가구로 보기', () => this.openOnly(made)), this.button('gather', '여러 현장 함께 재단에 더하기', () => void this.gather([made]))),
        h('label', { class: 'prow opt' }, check, h('span', { class: 'name' }, '3D 보기에 새 모양을 옅게 겹쳐 보기')),
        h('h4', { class: 'nest-head' }, '크기가 달라진 부품'),
        ...this.rows('changed', changed.length, (k) => {
          const { i, own, was, now } = changed[k]!;
          const b = h('button', { class: 'cmp-row sum-row', type: 'button' }, h('span', { class: 'cmp-name', ...SKIP }, ...mixNodes(this.part(i))), own.length > 1 ? h('span', { class: 'count' }, `${fmtCount(own.length)}개`) : null, h('small', SKIP, ...mixNodes(joinMixed(AXES.flatMap((a): Mixed[] => (Math.abs(was[a]! - now[a]!) > 0.05 ? [mix`${put([NAME[a]])} ${this.n(was[a]!)} → ${this.len(now[a]!)}`] : []))))));
          b.addEventListener('click', () => this.host.light(own));
          return h('li', {}, b);
        }),
        ...(still ? [hint(`크기가 그대로인 부품 ${fmtCount(still)}개`)] : []),
      ] : []),
      // 615차: 얹은 선반을 가까운 구멍에. 맞춘 높이를 보고 고른다
      ...(r.perched.some((x) => x.at !== undefined) ? [h('h4', { class: 'nest-head' }, '다보에 얹은 선반'), ...this.rows('perched', r.perched.length, (k) => {
        const { i, by, at, done } = r.perched[k]!;
        const x = h('input', { type: 'checkbox', 'data-size': `snap-${i}` });
        [x.checked, x.disabled] = [this.snap.has(i), at === undefined || !!this.busy];
        x.addEventListener('change', () => { this.snap[x.checked ? 'add' : 'delete'](i); void this.build(`snap-${i}`); });
        const [part, high] = [put(this.part(i)), at === undefined ? '' : this.len(at)];
        return h('li', {}, h('label', { class: 'prow opt' }, x, h('span', { class: 'name', ...SKIP }, ...mixNodes(at === undefined ? mix`${part}: 맞출 수 없음` : done ? mix`${part}: 가까운 구멍에 맞춤(밑이 가구의 아래 끝에서 ${high}, ${this.len(Math.abs(by))} 옮김)` : mix`${part}: 가까운 구멍에 맞추기(밑이 가구의 아래 끝에서 ${high}, ${this.len(Math.abs(by))} 옮김)`))));
      })] : []),
      ...(grown.length ? [this.fold('parts', [`늘리는 부품 ${fmtCount(grown.length)}`], (el) => el.append(hint('늘리지 않을 부품은 어느 끝에 붙여 둘지 고릅니다. 고치면 다시 짓습니다.'), ...this.rows('parts', grown.length, (k) => {
        const [key, p] = grown[k]!;
        const { axis, i } = p;
        const x = this.select(`part-${key}`, [['', ['늘림']], ['lo', [HOLD[axis][0]]], ['mid', ['늘리지 않고 가운데에 둠']], ['hi', [HOLD[axis][1]]]], this.parts[key] ?? '', (v) => { if (v) this.parts[key] = v as SizeRule; else delete this.parts[key]; void this.build(`part-${key}`); });
        return h('li', {}, h('label', { class: 'nest-turn' }, h('span', SKIP, ...mixNodes(joinMixed([this.part(i), [NAME[axis]]]))), x));
      })))] : []),
      ...(groups.length ? [this.fold('groups', [`구멍과 홈이 지키는 자리 ${fmtCount(groups.length)}`], (el) => el.append(hint('거리는 그 부품의 두 끝에서 잰 것입니다. 다른 판에 닿은 구멍과 홈은 그 판을 따라가므로 여기에 없습니다. 고치면 다시 짓습니다.'), ...this.rows('groups', groups.length, (k) => {
        const g = groups[k]!;
        const x = this.select(`group-${g.key}`, [['lo', [FROM[g.axis][0]]], ['mid', ['가운데를 지킴']], ['hi', [FROM[g.axis][1]]], ...(g.run ? [['fill', ['간격을 지키며 더하거나 빼기']] as const] : [])], g.rule, (v) => { this.groups[g.key] = v as SizeRule; void this.build(`group-${g.key}`); }, mixText(this.part(g.i)));
        return h('li', {}, h('label', { class: 'nest-turn' }, h('span', SKIP, h('b', {}, ...mixNodes(this.part(g.i))), ' ', h('small', {}, ...mixNodes(this.groupText(g)), ...(g.run?.now !== undefined && g.run.now !== g.run.n ? mixNodes([' · ', put([`지은 뒤 ${fmtCount(g.run.now)}개`])]) : []))), x));
      })))] : []),
    ];
  }

  // ───────────────────────── 여러 벌 ─────────────────────────

  private async gather(l: readonly Built[]): Promise<void> {
    const why = await this.host.gather(l);
    if (why) this.failed = why;
    else this.said = [`모음에 더했습니다: ${fmtCount(l.length)}곳`];
    this.draw();
  }
  private sheet(el: HTMLElement): void {
    const { name: unit } = plainUnit(this.d.units);
    const cell = (l: Line, k: number, col: Col): HTMLElement => h('td', {}, this.input(keyOf('line', k, col), l[col], (v) => { l[col] = v; this.results.delete(k); }, { 'aria-label': mixText(mix`${fmtCount(k + 1)}번째 줄 ${put([HEAD[col]])}`), 'data-i18n-keep': 'aria-label', ...(col === 'n' ? { inputmode: 'numeric' } : {}) }));
    const draw = (): void => this.draw();
    const body = this.lines.flatMap((l, k) => [h('tr', {}, ...COLS.map((c) => cell(l, k, c))), ...(this.results.has(k) ? [h('tr', { class: 'resize-told' }, h('td', { colspan: String(COLS.length), ...SKIP }, ...mixNodes(this.results.get(k)!)))] : [])]);
    el.append(
      hint('집마다의 이름과 크기를 적으면 벌마다 지어 「여러 현장 함께 재단」에 모읍니다. 비운 크기는 모형 그대로이고, 위에서 고른 나누는 법과 고친 것을 함께 씁니다. 표 파일의 첫 줄은 머리 글입니다.'),
      h('div', { class: 'sets-table resize-table' }, h('table', {}, h('thead', {}, h('tr', {}, ...COLS.map((col) => h('th', { scope: 'col' }, AXIS[col] === undefined ? HEAD[col] : LABEL[AXIS[col]!](unit))))), h('tbody', {}, ...body))),
      h('div', { class: 'file-acts' },
        this.button('build-all', '벌마다 지어 모으기', () => void this.buildAll()),
        this.button('add-line', '줄 더하기', () => { this.lines.push(blank()); draw(); this.land(`line-${this.lines.length - 1}-name`); }),
        this.button('load', 'CSV 열기…', () => pickSkp(this.body!.querySelector<HTMLElement>('[data-size="load"]')!, (f) => void this.load(f), '.csv,.xlsx,text/csv')),
        this.button('csv', 'CSV 받기', () => this.csv())),
    );
  }
  private csv(): void {
    const { name: unit } = plainUnit(this.d.units);
    save(table(COLS.map((col) => (AXIS[col] === undefined ? HEAD[col] : { raw: mixText([LABEL[AXIS[col]!](unit)]) })), this.lines.filter((l, k) => !k || !empty(l)).map((l) => COLS.map((col) => text(l[col]))), this.comma), nameOf(this.d.name, '-sizes.csv'));
  }
  private async load(file: File): Promise<void> {
    const { turn } = this;
    const bare = (s = ''): string => s.replace(/^'(?=\s*[=+\-@])/, '').trim();
    const like = (s: string): string => s.replace(/\(.*\)$/, '').trim().toLowerCase();
    let got: Line[] | Mixed;
    try {
      const is = (s: string, word: string): boolean => [word, uiText(word)].some((x) => x.toLowerCase() === like(s));
      const [grid] = readTable(new Uint8Array(await file.arrayBuffer()), (g) => (g.rows[0]?.cells ?? []).filter((c) => COLS.some((x) => is(c, HEAD[x]))).length);
      const [head, ...rows] = grid!.rows;
      const at = COLS.map((x) => head!.cells.findIndex((c) => is(c, HEAD[x])));
      if (at.slice(1, 4).every((i) => i < 0)) got = ['폭, 높이, 깊이 가운데 하나라도 적힌 머리 줄이 없습니다. 「CSV 받기」로 받은 표를 고쳐 쓰세요.'];
      else got = rows.map(({ cells }) => Object.fromEntries(COLS.map((col, k) => [col, bare(cells[at[k]!])])) as Line).filter((l) => !empty(l));
    } catch (e) {
      if (!(e instanceof Unread)) console.error(e);
      got = [e instanceof Unread ? e.why : '파일을 읽지 못했습니다.'];
    }
    if (turn !== this.turn) return;
    this.results.clear();
    [this.failed, this.said] = [[], []];
    if (got.length && typeof got[0] === 'object' && 'w' in got[0]) { this.lines = got as Line[]; this.said = [`표에서 ${fmtCount(got.length)}줄을 읽었습니다`]; }
    else this.failed = got.length ? (got as Mixed) : ['읽을 줄이 없습니다.'];
    this.draw();
    this.land('build-all');
  }
  /** 줄마다 짓고, 지은 것만 모은다 */
  private async buildAll(): Promise<void> {
    const { unit } = this;
    if (!unit) return;
    const turn = ++this.turn;
    const alive = (): boolean => turn === this.turn;
    this.results.clear();
    [this.failed, this.said] = [[], []];
    const some = this.lines.flatMap((l, k) => (empty(l) ? [] : [k]));
    if (!some.length) { this.failed = ['표에 이름과 크기를 적으세요.']; this.draw(); return this.land('line-0-name'); }
    this.busy = 'many';
    this.draw();
    const made: Built[] = [];
    const bar = (f: number): void => { const p = this.body?.querySelector('progress'); if (p) p.value = f; };
    for (const [no, k] of some.entries()) {
      const { name, w, d, h: tall, n } = this.lines[k]!;
      const to = [w, d, tall].map((s) => this.read(s));
      const sets = n.trim() ? Number(n.normalize('NFKC')) : 1;
      if (to.includes(undefined) || !Number.isInteger(sets) || sets < 1 || sets > 999) { this.results.set(k, [to.includes(undefined) ? '0보다 큰 길이를 넣으세요. 비우면 그대로 둡니다.' : '벌 수는 1부터 999까지의 정수로 넣으세요.']); continue; }
      if (to.every((v) => v === null)) { this.results.set(k, ['새 크기를 하나 넣으세요.']); continue; }
      try {
        const ask = await this.askOf(unit, to as SizeAsk['to'], false);
        const got = await this.host.make(ask, (f) => alive() && bar((no + f) / some.length));
        if (!alive()) return;
        if ('why' in got || !got.sized) this.results.set(k, 'why' in got ? got.why : ['가구를 짓지 못했습니다.']);
        else if (!got.sized.scene) this.results.set(k, joinMixed([['지을 수 없습니다'], ...got.sized.stops.slice(0, 3).map((x) => this.stop(x))]));
        else {
          const notes = this.notes(got.sized);
          made.push({ file: got, ask, unit, sets, name: name.trim() || this.title(unit, ask.to) });
          this.results.set(k, notes.length ? joinMixed([['지었습니다'], [`살필 것 ${fmtCount(notes.length)}곳`], ...notes]) : ['지었습니다']);
        }
      } catch (e) {
        console.error(e);
        if (!alive()) return;
        this.results.set(k, ['가구를 짓지 못했습니다.']);
      }
    }
    if (!alive()) return;
    this.busy = '';
    if (made.length) await this.gather(made);
    else { this.failed = ['지은 가구가 없습니다. 줄마다의 까닭을 보세요.']; this.draw(); }
    if (alive()) this.land('build-all');
  }
}
