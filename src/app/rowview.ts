/**
 * 634차: 「판 부품」 탭의 「이어진 장의 폭 나누기」(누를 때 받는 조각) — 벽을 따라 늘어선 장에서 한 장을 넓히고 옆 장을 그만큼 줄인다. 줄의 길이를 지키고, 함께 쓰는 상판과 걸레받이, 그 구멍, 선이 맞은 벽장을 새 자리에 맞춘 가구를 짓는다. 줄을 읽고 폭을 정하는 셈은 rowjob.ts, 기억은 rowstore.ts, 그림과 종이는 rowpaper.ts, 짓는 것은 워커의 convert/rowed.ts다.
 * 전에는 「크기를 바꾼 가구」로 한 장의 폭만 바꿀 수 있어, 줄이 길어지거나 짧아지고 상판과 구멍은 그대로라 옆 장을 얼마로 할지와 무엇을 다시 자를지를 사람이 셈했다.
 *
 * - 가장 좁은 폭과 넓은 폭은 비어 있다: 앱이 짐작하지 않고, 비었으면 견주지 않았다고 말한다
 * - 안 되면 열지 않는다: 나눌 수 없는 길이, 넣은 폭을 넘는 장, 줄어든 칸보다 긴 철물, 구멍 밑으로 들어온 옆판, 다른 가구와 겹치는 것을 까닭과 함께 말한다. 일부만 바꾼 가구는 내지 않는다
 * - 넣은 것은 처음 모형의 기억 하나다(keep). 크기를 바꾼 가구에서도 그 가구로 다시 셈한다. 뒤에 벽에 맞추고 구멍을 내면 폭을 나눈 가구의 끝에서 잰다(차례는 deeds.ts)
 * - 635차: 줄째로 높이나 깊이를 바꾼다. 바닥의 줄은 바닥에서 장의 윗면까지를 넣고, 걸레받이는 밑에, 상판과 그 위의 것은 윗면과 함께 간다. 위의 벽장과의 사이를 앞뒤로 말한다. 높이가 많이 다른 장(키 큰 장)은 그대로이고 장마다 고른다. 전에는 장마다 크기를 바꾸고 상판을 따로 맞춰야 했다
 * - 636차: 귀에서 만나는 옆 벽의 줄도 한 번에 나눈다. 두 줄 모두 귀 쪽 끝을 그대로 둔다. 전에는 한 벽씩만 할 수 있어 ㄱ자로 이은 상판을 두 번에 나눠 고칠 길이 없었다
 * - 모형 파일은 고치지 않는다
 */
import type { MeshFile } from '../convert/rules';
import { pace } from './apartmesh';
import { LastRun } from './checkjob';
import type { SkpDoc } from './doc';
import { h } from './dom';
import { printPages } from './exporter';
import { fileText as F, joinMixed, mix, type Mixed } from './filetext';
import { baseName, fmtCount, fmtNum } from './format';
import type { FurnView } from './furnview';
import type { GoodsView } from './goodsview';
import { mixNodes, mixText, uiText } from './i18n';
import type { Layout } from './install';
import type { InstallView } from './installview';
import { readPrice } from './money';
import { moreBtn } from './more';
import { nicheStyle } from './nichepaper';
import { unitText } from './owners';
import { groupSection, hint } from './panel';
import { loadPaper } from './paperstore';
import { nameOf, num, save } from './partscsv';
import { names, put } from './platetext';
import { PAPERS } from './printscale';
import type { PlateList, RowAsk, RowHole, RowReport, SizeAsk } from './protocol';
import { askOf, changed, type Choice, cornered, deepOf, type Fail, type Member, type N, planRow, raise, raised, type RisePlan, type Row, type RowPlan, rowsOf, stays, tallOf, type Tier, usual } from './rowjob';
import { type Mark, rowCsv, rowPage, type RowSheet, rowSvg, sizeRows, tableOf, TITLES } from './rowpaper';
import { blankItem, filled, freshRow, type KeptRow, type RowItem } from './rowstore';
import { besideOf } from './sizestore';
import { noteTexts, type SizeWords, stopText } from './sizetext';
import { plainUnit, usesDecimalComma } from './units';

export interface RowHost {
  goods(): Promise<GoodsView | null>;
  installs(): Promise<InstallView | null>;
  kits(): Promise<SizeAsk['kits']>;
  make(ask: { row: RowAsk }, step: (f: number) => void): Promise<MeshFile | { why: Mixed }>;
  open(file: MeshFile, name: string, key: string, ask: { row: RowAsk }): void;
  gather(file: MeshFile, name: string, key: string, ask: { row: RowAsk }): Promise<Mixed | null>;
  light(own: readonly number[]): void;
  track(format: 'csv'): void;
  /** 함께 고칠 것이 더 있으면 그것까지 차례로 짓는 일을 맡고 true */
  chain?(gather: boolean): boolean;
  note?(): Mixed;
}
const SKIP = { 'data-i18n-skip': '' };
const FAILED = '줄을 읽지 못했습니다.';
const TIERS: Readonly<Record<Tier, string>> = { floor: '바닥에 선 줄', hung: '벽에 건 줄' };
const HALTS: Readonly<Record<'stiff' | 'hit', string>> = { stiff: '비스듬하거나 판이 아니라 길이를 바꾸지 못하는데 여러 장에 걸쳐 있음', hit: '옮긴 구멍이 다른 구멍과 겹치거나 지나침' };
const PROMISE = '넣은 폭과 모형의 판으로만 봅니다. 벽이 곧은지, 문과 서랍이 벽에 걸리는지, 전기와 배관은 보지 않습니다. 폭이 바뀐 장의 경첩과 레일, 처짐은 「이 줄로 보기」를 누른 다음 「가구마다 확인」에서 새 폭으로 봅니다.';
const KEY = '위가 처음, 아래가 바꾼 뒤입니다. 푸른 것은 폭이 달라진 것, 파선은 빈 자리, 가는 네모는 함께 쓰는 판, 붉은 줄은 그 판의 구멍입니다.';
/** 나눈 폭을 맞출 걸음: 1 mm, 인치 모형은 1/16 in */
const [GRAIN, GRAIN_IN, MOST] = [1, 25.4 / 16, 1e5];
/** 한 번에 보일 부품의 줄 */
const LINES = 40;
/** 함께 바꿀 옆 벽의 줄. left: 귀가 이 줄과 그 줄의 왼쪽인가 */
interface Side { row: Row; plan: RowPlan; left: [boolean, boolean] }
interface Made { sign: string; file: MeshFile; ask: { row: RowAsk }; report: RowReport }

export class RowView {
  private list: PlateList | null = null;
  private turn = 0;
  private opened = false;
  private busy: '' | 'look' | 'make' = '';
  private shown = LINES;
  private failed: Mixed = [];
  private said: Mixed = [];
  private rows: Row[] | null = null;
  /** 장이 하나뿐인 벽까지 모두: 귀에서 만나는 줄은 장이 하나여도 된다 */
  private every: Row[] = [];
  private lay: Layout | null = null;
  private irons: { name: Mixed; own: readonly number[] }[] = [];
  /** 지은 것. 값을 고치면 낡는다(sign) */
  private made: Made | null = null;
  private stuck: { sign: string; report: RowReport } | null = null;
  private readonly bad = new Map<string, string>();
  private readonly folds: Record<string, boolean> = {};
  private live: HTMLElement | null = null;
  private form: HTMLElement | null = null;
  private body: HTMLElement | null = null;
  private readonly last = new LastRun();

  constructor(private readonly host: RowHost, private readonly d: SkpDoc, private readonly furn: FurnView, /** 넣은 것을 기억하는 곳: 고친 가구에서도 처음 모형의 것 하나다 */ private readonly keep: FurnView = furn) {}

  set(list: PlateList | null): void {
    this.list = list;
    this.clear();
    if (this.opened && list) void this.run();
  }
  private clear(): void {
    this.turn++;
    [this.rows, this.made, this.stuck, this.busy, this.failed, this.said] = [null, null, null, '', [], []];
  }
  /** 가구를 나눈 것이나 앞, 철물에서 세는 것, 벽으로 볼 것이 달라졌다 */
  regroup(): void {
    this.clear();
    if (this.opened && this.list) void this.run();
  }
  /** 설치도에서 무엇을 벽으로 볼지 고쳐 다시 쟀다 */
  sync(lay: Layout | null): void {
    if (lay && this.rows && this.lay !== lay) this.regroup();
  }
  open(): void {
    this.opened = true;
    if (!this.rows) void this.run();
  }
  close(): void {
    this.opened = false;
    this.turn++;
    this.busy = '';
  }

  // ───────────────────────── 셈 ─────────────────────────

  private get kept(): KeptRow {
    return structuredClone(this.keep.kept?.row ?? freshRow());
  }
  private run(): Promise<void> {
    return this.last.begin(this.look());
  }
  private async look(): Promise<void> {
    const turn = ++this.turn;
    const alive = (): boolean => turn === this.turn;
    if (!this.list) return;
    [this.busy, this.failed] = ['look', []];
    this.redraw();
    try {
      if (!(await this.furn.ready()) || !(await this.keep.ready())) throw new Error('가구를 나누지 못함');
      const goods = await this.host.goods();
      const counted = !!(await goods?.ready());
      if (!alive()) return;
      this.irons = counted ? goods!.items() : [];
      const installs = await this.host.installs();
      if (!alive()) return;
      const ok = await installs?.ready();
      if (!alive()) return;
      const placed = ok ? installs!.placed : null;
      if (!placed) throw new Error('가구를 나누지 못함');
      const rows = await pace(rowsOf(placed.lay, placed.own, new Set(this.irons.flatMap((x) => [...x.own])), new Set([...placed.as].flatMap(([key, role]) => (role === 'skip' ? [key] : []))), (i) => this.furn.markOf(i)), alive);
      if (!alive() || !rows) return;
      this.lay = placed.lay;
      // 나눌 것이 둘은 있어야 줄이다
      this.every = rows;
      this.rows = rows.filter((r) => r.members.filter((m) => m.kind !== 'gap').length > 1);
    } catch (e) {
      console.error(e);
      if (!alive()) return;
      this.failed = [FAILED];
    }
    this.busy = '';
    this.redraw(true);
  }
  private get row(): Row | null {
    const at = this.keep.kept?.row?.at;
    return this.rows?.find((r) => r.key === at) ?? this.rows?.[0] ?? null;
  }
  private itemOf(key: string): RowItem {
    return this.keep.kept?.row?.items.find((x) => x.key === key) ?? blankItem(key);
  }
  private plan(row: Row, long = this.kept.long, left = this.side?.left[0]): RowPlan {
    const k = this.kept;
    return planRow(row, { long, hold: left === undefined ? k.hold : left ? 'left' : 'right', how: k.how, follow: k.follow, of: new Map(k.items.map((x): [string, Choice] => [x.key, x])) }, this.inch ? GRAIN_IN : GRAIN);
  }
  /** 636차: 함께 나누기로 한 옆 벽의 줄. 귀 쪽 끝은 두 줄 모두 그대로다 */
  private get side(): Side | null {
    const [at, row] = [this.keep.kept?.row?.side, this.row];
    const got = at && row ? cornered(row, this.every).find((x) => x.row.key === at.at) : undefined;
    return got ? { row: got.row, plan: this.plan(got.row, at!.long, !got.ends[1]), left: [!got.ends[0], !got.ends[1]] } : null;
  }
  /** 635차: 줄째로 바꿀 높이와 깊이. 넣지 않았으면 null */
  private rise(row: Row): RisePlan | null {
    const { high = null, deep = null, hang = 'low', items } = this.kept;
    return high === null && deep === null ? null : raise(row, this.every, { high, deep, hold: hang, still: new Map(items.flatMap((x) => (x.still === undefined ? [] : [[x.key, x.still] as const]))) });
  }
  /** 지금 넣은 값으로 안 되는 까닭들과, 바꾼 것이 있는가 */
  private look2(row: Row): { plan: RowPlan; side: Side | null; rise: RisePlan | null; fails: Fail[]; some: boolean } {
    const [plan, side, rise] = [this.plan(row), this.side, this.rise(row)];
    return { plan, side, rise, fails: [...plan.fails, ...(side?.plan.fails ?? []), ...(rise?.fails ?? [])], some: changed(plan) || raised(rise) || (!!side && changed(side.plan)) };
  }
  private ironsIn(own: readonly number[]): number[][] {
    const mine = new Set(own);
    return this.irons.flatMap((x) => (x.own.length && x.own.every((i) => mine.has(i)) ? [[...x.own]] : []));
  }
  private async ask(row: Row, plan: RowPlan, rise: RisePlan | null, side: Side | null = null): Promise<RowAsk> {
    const k = this.kept;
    const at = new Map(row.shared.map((x) => [this.furn.markOf(x.i), x.i] as const));
    // 옆 줄이 그대로면 이 줄만 짓는다
    if (side && changed(side.plan)) { const also = await this.ask(side.row, side.plan, null); return { ...(await this.ask(row, plan, rise)), also }; }
    return askOf(row, plan, (own) => this.ironsIn(own), { flip: (row === this.row ? k.flip : (k.side?.flip ?? [])).flatMap(([id, ...x]) => { const i = at.get(id); return i === undefined ? [] : [[i, ...x] as RowAsk['flip'][number]]; }), kits: await this.host.kits(), split: k.split, cut: k.cut, corners: cornered(row, this.every).map(({ ends: [end], deep }) => ({ end, deep })) }, rise);
  }
  /** 지금 넣은 값의 글: 지은 것이 낡았는지 본다 */
  private get sign(): string {
    return JSON.stringify([this.keep.kept?.row ?? null]);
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
  /** 부호를 붙인 길이 */
  private by(mm: number): string {
    return Math.abs(mm) < 0.05 ? this.len(0) : `${mm > 0 ? '+' : '−'}${this.len(Math.abs(mm))}`;
  }
  /** 그 부품 하나의 이름. 크기가 같아 한 줄에 든 다른 것의 이름은 넣지 않는다 */
  private part(i: number): Mixed {
    const { row, nth } = this.furn.aparts[i] ?? { row: -1, nth: 0 };
    const iron = this.irons.find((x) => x.own.includes(i));
    if (iron || row < 0) return iron?.name ?? ['판이 아닌 것'];
    const r = this.list!.rows[row]!;
    const own = r.names[r.who?.[nth] ?? 0];
    return names(own === undefined ? r : { names: [own] });
  }
  private get words(): SizeWords {
    return { part: (i) => this.part(i), iron: (own) => this.irons.find((x) => x.own.some((i) => own.includes(i)))?.name ?? this.part(own[0]!), len: (v) => this.len(v) };
  }
  private memberName(m: Pick<Member, 'kind' | 'no'>): Mixed {
    const unit = m.no >= 0 ? this.furn.units.find((u) => u.no === m.no) : null;
    return unit ? [F(unitText(unit))] : m.kind === 'filler' ? ['필러'] : m.kind === 'gap' ? ['빈 자리'] : ['가구'];
  }
  /** 번호를 앞에 둔 이름. 다른 줄의 것은 번호가 없다 */
  private named(key: string, row = this.row!): Mixed {
    const k = row.members.findIndex((m) => m.key === key);
    const { side } = this;
    if (k < 0 && side && row !== side.row && side.row.members.some((m) => m.key === key)) return mix`${put(['옆 벽'])} ${put(this.named(key, side.row))}`;
    const m = row.members[k] ?? row.others.find((x) => x.key === key);
    if (!m) { const no = /^u(\d+)$/.exec(key); const unit = no && this.furn.units.find((u) => u.no === Number(no[1])); return unit ? [F(unitText(unit))] : ['다른 가구']; }
    return k < 0 ? this.memberName(m) : mix`${F(fmtCount(k + 1))}. ${put(this.memberName(m))}`;
  }
  private rowName(r: Row): Mixed {
    const [first, last] = [r.members.find((m) => m.kind === 'unit') ?? r.members[0]!, r.members.filter((m) => m.kind === 'unit').at(-1) ?? r.members.at(-1)!];
    return joinMixed([[TIERS[r.tier]], first === last ? this.memberName(first) : mix`${put(this.memberName(first))} ~ ${put(this.memberName(last))}`, [this.len(r.members.at(-1)!.x1)]]);
  }
  private failText({ why, by, keys, i }: Fail): Mixed {
    const far = this.len(Math.abs(by));
    const who = put(joinMixed([...(why === 'clash' && i !== undefined ? [this.part(i)] : []), ...keys.map((k) => this.named(k))], ', '));
    switch (why) {
      case 'none': return [by > 0 ? `${far} 남습니다. 「남는 것을 나눔」을 켠 장이 없습니다.` : `${far} 모자랍니다. 「남는 것을 나눔」을 켠 장이 없습니다.`];
      case 'short': return mix`고른 것을 모두 가장 좁게 해도 ${F(far)} 모자람: ${who}`;
      case 'long': return mix`고른 것을 모두 가장 넓게 해도 ${F(far)} 남음: ${who}`;
      case 'lo': return mix`${who}: 넣은 가장 좁은 폭보다 ${F(far)} 좁아짐`;
      case 'hi': return mix`${who}: 넣은 가장 넓은 폭보다 ${F(far)} 넓어짐`;
      case 'thin': return mix`${who}: 폭이 없어지거나 판의 두께보다 좁아짐`;
      case 'clash': return mix`${who}: 서로 ${F(far)} 겹침`;
      case 'wall': return [`줄의 끝이 벽의 귀를 ${far} 넘어감`];
      case 'lap': return mix`${who}: 모형에서 ${F(far)} 겹쳐 놓여 있어 한 줄로 볼 수 없음`;
      case 'over': return mix`${put(i === undefined ? ['함께 쓰는 판'] : this.part(i))}: 높이나 깊이가 달라지는 장과 그대로인 장에 함께 걸쳐 있음. 그대로인 것: ${who}`;
      case 'atop': return mix`${who}: 위에 얹혀 있는데 함께 옮겨 가지 않아 ${F(far)} 어긋남`;
      case 'roof': return mix`${who}: 천장을 ${F(far)} 넘음`;
      default: return mix`${who}: 옆 벽까지 간 귀의 장이라 옮기지 않음. 줄에서 그대로 둘 끝을 귀 쪽으로 고르세요`;
    }
  }
  private halts(r: RowReport): Mixed[] {
    return r.halts.map(({ why, i, j, by, axis }) => {
      const who = put(this.part(i));
      const far = F(this.len(Math.abs(by)));
      if (axis) return mix`${who}: 줄어든 칸의 판으로 ${far} 들어감. 크기가 정해진 것이면 그 장의 「높이와 깊이는 그대로」를 켜고, 새 길이로 자르거나 바꿀 것이면 아래의 「줄어든 칸을 가로지르는 철물은 새 길이로 자르거나 바꾼다」를 켜세요`;
      switch (why) {
        case 'iron': return mix`${who}: 줄어든 칸의 옆판이나 칸막이로 ${far} 들어감. 폭이 정해진 것이면 그 장의 폭을 그대로 두고, 새 길이로 자르거나 바꿀 것이면 아래의 「줄어든 칸을 가로지르는 철물은 새 길이로 자르거나 바꾼다」를 켜세요`;
        case 'under': return j === undefined ? mix`${who}: 구멍의 밑으로 세운 판이 들어옴` : mix`${who}: 구멍의 밑에 새로 걸림: ${put(this.part(j))}, ${far}`;
        case 'bite': return mix`${put(joinMixed([this.part(i), ...(j === undefined ? [] : [this.part(j)])], ', '))}: 서로 ${far} 겹침`;
        case 'post': return mix`${who}: 끝의 귀를 따낸 자리가 벽의 기둥인지 그 끝의 것인지 알 수 없는데 끝이 ${far} 옮겨 감. 끝과 함께 갈 자리면 아래에서 「그 자리에 둔다」를 끄고, 기둥이면 이 끝이 옮겨 가지 않게 폭을 나누세요`;
        case 'out': return mix`${who}: 구멍이 판의 끝에 걸치거나 ${far} 넘어감`;
        default: return joinMixed([[who], [HALTS[why]]]);
      }
    });
  }
  /** 새로 겹치게 된 다른 가구와 판 */
  private bites(r: RowReport): Mixed[] {
    const units = new Map(this.furn.units.flatMap((q) => q.own.map((i) => [i, q] as const)));
    return besideOf({ near: (r.near ?? []).filter((x) => x.bite), ...(r.rest ? { rest: r.rest } : {}) }, (i) => units.get(i) ?? i).map(({ who, by }) => { const name = put(typeof who === 'number' ? this.part(who) : [F(unitText(who))]); return by > 0 ? mix`${name}: 바꾼 줄과 ${F(this.len(by))} 겹침` : mix`${name}: 바꾼 줄과 겹침`; });
  }
  private blindText({ blinds }: RowPlan): Mixed[] {
    const of = (l: readonly string[]): ReturnType<typeof F> => put(joinMixed(l.map((k) => this.named(k)), ', '));
    return [...(blinds.lo.length ? [mix`가장 좁은 폭을 넣지 않아 견주지 않음: ${of(blinds.lo)}`] : []), ...(blinds.hi.length ? [mix`가장 넓은 폭을 넣지 않아 견주지 않음: ${of(blinds.hi)}`] : [])];
  }
  private holeText(x: RowHole): string {
    const from = uiText('판의 왼쪽 끝에서 가운데까지');
    return `${uiText(x.cut ? '따낸 자리' : '구멍')} ${this.n(x.size[0])} × ${this.len(x.size[1])}, ${from} ${this.len(x.at)}`;
  }

  // ───────────────────────── 고치기 ─────────────────────────

  private async edit(f: (k: KeptRow) => void, again = false, at = ''): Promise<void> {
    await this.keep.remember(() => {
      const k = this.kept;
      f(k);
      k.at ||= this.row?.key ?? '';
      k.items = k.items.filter(filled);
      return { row: k.items.length || k.long !== null || k.flip.length || k.high || k.deep || k.side || k.at !== (this.rows?.[0]?.key ?? '') ? k : undefined };
    });
    this.said = [];
    this.failed = [];
    this.redraw(again);
    if (at) this.land(at);
  }
  private editItem(key: string, f: (x: RowItem) => void): Promise<void> {
    return this.edit((k) => { let x = k.items.find((q) => q.key === key); if (!x) k.items.push((x = blankItem(key))); f(x); });
  }
  private land(key: string): void {
    this.body?.querySelector<HTMLElement>(`[data-lineup="${key}"]`)?.focus({ preventScroll: true });
  }
  private button(key: string, name: string, run: () => void, more: Record<string, string | boolean | undefined> = {}): HTMLButtonElement {
    const b = h('button', { class: 'mini-btn', type: 'button', 'data-lineup': key, disabled: this.busy === 'make', ...more }, name);
    b.addEventListener('click', run);
    return b;
  }
  /** 길이의 칸. 비우면 넣지 않은 것이다 */
  private number(key: string, name: string, value: N, zero: boolean, set: (v: N) => void, about = ''): HTMLElement {
    const x = h('input', { type: 'text', inputmode: 'decimal', class: 'nest-input', 'data-lineup': key, maxlength: '12', autocomplete: 'off', spellcheck: 'false', ...(about ? { 'aria-label': about, 'data-i18n-keep': 'aria-label' } : {}) });
    x.value = value === null ? '' : num(value / this.per, this.inch ? 4 : 2, this.comma);
    x.addEventListener('change', () => {
      const typed = x.value.trim();
      const got = typed ? readPrice(typed, this.comma) : null;
      const v = got === null ? null : Number(got) * this.per;
      const why = typed && (v === null || (zero ? v < 0 : v <= 0)) ? (zero ? '값을 읽지 못했습니다. 0이나 0보다 큰 수를 넣으세요.' : '값을 읽지 못했습니다. 0보다 큰 수를 넣으세요.') : v !== null && v > MOST ? `${fmtCount(Math.floor(MOST / this.per))}보다 크지 않은 수를 넣으세요.` : '';
      if (why) this.bad.set(key, why); else this.bad.delete(key);
      if (why) { x.setAttribute('aria-invalid', 'true'); x.setAttribute('aria-describedby', 'row-error'); } else for (const a of ['aria-invalid', 'aria-describedby']) x.removeAttribute(a);
      this.tellBad();
      if (!why) set(v);
    });
    return h('label', { class: 'nest-field' }, h('span', SKIP, ...mixNodes(mix`${put([name])}(${F(this.unit)})`)), x);
  }
  private tellBad(): void {
    const error = this.body?.querySelector<HTMLElement>('#row-error');
    if (!error) return;
    error.replaceChildren([...this.bad.values()][0] ?? '');
    error.hidden = !this.bad.size;
  }
  private select(key: string, name: string, options: readonly (readonly [string, Mixed])[], value: string, set: (v: string) => void): HTMLElement {
    const x = h('select', { class: 'nest-input', 'data-lineup': key, ...SKIP }, ...options.map(([v, m]) => h('option', { value: v }, mixText(m))));
    x.value = value;
    x.addEventListener('change', () => set(x.value));
    return h('label', { class: 'nest-field' }, h('span', {}, name), x);
  }
  private check(key: string, name: string, on: boolean, set: (on: boolean) => void, about = ''): HTMLElement {
    const x = h('input', { type: 'checkbox', 'data-lineup': key, ...(about ? { 'aria-label': about, 'data-i18n-keep': 'aria-label' } : {}) });
    x.checked = on;
    x.addEventListener('change', () => set(x.checked));
    return h('label', { class: 'prow opt' }, x, h('span', { class: 'name', ...SKIP }, ...mixNodes([name])));
  }

  // ───────────────────────── 넣는 칸 ─────────────────────────

  private memberForm(m: Member, k: number, other: boolean, row = this.row!): HTMLElement {
    const c = this.itemOf(m.key);
    const id = `${other ? 'o' : row === this.row ? 'm' : 's'}${k}`;
    const name = this.named(m.key);
    const about = (what: string): string => mixText(mix`${put(name)}: ${F(uiText(what))}`);
    return h('fieldset', { class: 'nest-lot row-lot', ...SKIP }, h('legend', {}, ...mixNodes(mix`${put(name)} ${F(this.len(m.x1 - m.x0))}`)), h('div', { class: 'nest-fields' },
      ...(other || (m.pin && !m.arm) ? [] : [this.number(`${id}-to`, '새 폭', c.to, false, (v) => void this.editItem(m.key, (x) => { x.to = v; }), about('새 폭'))]), ...(other || m.pin ? [] : [this.check(`${id}-share`, '남는 것을 나눔', c.share, (on) => void this.editItem(m.key, (x) => { x.share = on; }), about('남는 것을 나눔'))]),
      ...(m.pin && !m.arm ? [] : [this.number(`${id}-lo`, '가장 좁은 폭', c.lo, true, (v) => void this.editItem(m.key, (x) => { x.lo = v; }), about('가장 좁은 폭')), this.number(`${id}-hi`, '가장 넓은 폭', c.hi, false, (v) => void this.editItem(m.key, (x) => { x.hi = v; }), about('가장 넓은 폭'))])),
      ...(other || m.kind !== 'unit' ? [] : [this.check(`${id}-still`, '높이와 깊이는 그대로', stays(row, m, new Map(c.still === undefined ? [] : [[m.key, c.still]])), (on) => void this.editItem(m.key, (x) => { x.still = on; }), about('높이와 깊이는 그대로'))]),
      ...(!m.pin ? [] : [hint(m.arm ? '옆 벽까지 간 귀의 장입니다. 귀 쪽 끝과 옆 벽을 따라간 쪽은 그대로 두고, 이 벽을 따라간 쪽만 늘거나 줄입니다. 옆 벽 쪽을 바꾸려면 「치수 도면」에서 이 장의 앞을 그 벽의 장들과 같은 쪽으로 고르세요.' : '옆 벽까지 간 귀의 장이라 폭과 자리, 깊이를 바꾸지 않습니다.')]));
  }
  /** 635차: 줄째로 높이와 깊이. 지금의 것은 가장 많은 장의 값이다 */
  private riseForm(row: Row): (Node | string)[] {
    const k = this.kept;
    const low = row.tier === 'floor';
    const units = row.members.filter((m) => m.kind === 'unit');
    const now = [usual(units.map((m) => tallOf(row, m))), usual(units.map(deepOf))].map((v) => this.len(v ?? 0));
    const put1 = (key: 'high' | 'deep') => (v: N): void => void this.edit((x) => { if (v === null) delete x[key]; else x[key] = v; });
    return [
      h('div', { class: 'nest-fields' },
        this.number('high', low ? '바닥에서 장의 윗면까지' : '장의 높이', k.high ?? null, false, put1('high')),
        this.number('deep', '몸통의 깊이(문은 빼고)', k.deep ?? null, false, put1('deep')),
        ...(low ? [] : [this.select('hang', '높이가 달라질 때 그대로 둘 끝', [['low', ['아래쪽 면']], ['top', ['위쪽 면']]], k.hang ?? 'low', (v) => void this.edit((x) => { if (v === 'top') x.hang = 'top'; else delete x.hang; }))])),
      h('p', { class: 'hint', ...SKIP }, ...mixNodes([`지금 가장 많은 장: 높이 ${now[0]}, 몸통의 깊이 ${now[1]}`])),
      hint(low ? '비우면 그대로입니다. 걸레받이는 밑에 남고 상판과 그 위의 것은 윗면을 따라갑니다. 뒤는 벽에 그대로 두고 상판의 앞 내민 길이를 지킵니다. 높이는 옆 벽으로 이어진 줄도 함께 바꿉니다. 키 큰 장처럼 높이가 많이 다른 것은 그대로 두며, 장마다 고칠 수 있습니다.' : '비우면 그대로입니다. 뒤는 벽에 그대로 둡니다. 높이가 많이 다른 장은 그대로 두며, 장마다 고칠 수 있습니다.'),
    ];
  }
  private asked(): (Node | string)[] {
    const { rows, row } = this;
    if (!rows) return [hint(this.failed.length ? FAILED : '줄을 찾는 중…')];
    if (!row) return [hint('나란히 선 장이 둘 넘게 있는 줄을 찾지 못했습니다. 가구의 앞을 잘못 짚었으면 「치수 도면」에서 앞을 고르고, 벽이나 가전을 잘못 읽었으면 「설치도」에서 고르세요.')];
    const k = this.kept;
    const [side, near] = [this.side, cornered(row, this.every)];
    const fold = (id: string, name: string, l: (Node | string)[]): HTMLElement => { const el = h('details', { class: 'nest-turns', open: this.folds[id] ?? true }, h('summary', { 'data-lineup': `fold-${id}` }, name), ...l); el.addEventListener('toggle', () => { this.folds[id] = el.open; }); return el; };
    return [
      h('div', { class: 'nest-fields' },
        ...(rows.length > 1 ? [this.select('at', '어느 줄', rows.map((r): [string, Mixed] => [r.key, this.rowName(r)]), row.key, (v) => void this.edit((x) => { [x.at, x.long] = [v, null]; delete x.side; }, true, 'at'))] : []),
        this.number('long', '줄의 새 길이', k.long, false, (v) => void this.edit((x) => { x.long = v; })),
        ...(near.length ? [this.select('side', '귀에서 만나는 옆 벽의 줄', [['', ['그대로 두기']], ...near.map((x): [string, Mixed] => [x.row.key, this.rowName(x.row)])], side?.row.key ?? '', (v) => void this.edit((x) => { if (v) x.side = { at: v, long: null, flip: [] }; else delete x.side; }, true, 'side'))] : []),
        ...(side ? [this.number('side-long', '옆 벽 줄의 새 길이', k.side!.long, false, (v) => void this.edit((x) => { x.side!.long = v; }))] : []),
        ...(side ? [] : [this.select('hold', '길이가 달라질 때 그대로 둘 끝', [['left', ['왼쪽 끝']], ['right', ['오른쪽 끝']]], k.hold, (v) => void this.edit((x) => { x.hold = v as KeptRow['hold']; }))]),
        this.select('how', '남는 것을 나누는 법', [['even', ['고르게']], ['ratio', ['지금 폭에 비례해']]], k.how, (v) => void this.edit((x) => { x.how = v as KeptRow['how']; })),
        this.select('split', '장 속의 칸을 나누는 법', [['even', ['고르게(같은 부품은 같게)']], ['ratio', ['지금 폭에 비례해']]], k.split, (v) => void this.edit((x) => { x.split = v as KeptRow['split']; }))),
      hint('줄의 길이를 비우면 지금 길이를 지킵니다. 바꿀 장에 새 폭을 넣고, 모자라거나 남는 만큼을 받을 장에 「남는 것을 나눔」을 켜세요. 아무것도 넣지 않은 장은 그대로입니다.'),
      ...(side ? [hint('두 줄 모두 귀 쪽 끝을 그대로 두고 먼 끝으로 늘거나 줄입니다. 귀의 장은 옮기지 않습니다. 귀 옆에서 받을 몫이 있으면 그 옆의 장이나 필러에 「남는 것을 나눔」을 켜세요. ㄱ자로 이은 상판과 그 구멍은 두 벽의 장을 저마다 따라갑니다.')] : []),
      fold('rise', '줄째로 높이와 깊이', this.riseForm(row)),
      fold('members', '줄에 선 것(왼쪽부터)', row.members.map((m, i) => this.memberForm(m, i, false))),
      ...(side ? [fold('side', '옆 벽의 줄에 선 것(왼쪽부터)', side.row.members.map((m, i) => this.memberForm(m, i, false, side.row)))] : []),
      ...(row.others.length ? [fold('others', '같은 벽의 다른 줄', [hint('이 줄의 끝과 선이 맞은 것만 함께 바뀝니다. 가장 좁은 폭과 넓은 폭을 넣으면 그것도 견줍니다.'), ...row.others.map((m, i) => this.memberForm(m, i, true))])] : []),
      ...(row.others.length ? [this.check('follow', '선이 맞은 다른 줄의 장도 함께 바꾼다', k.follow, (on) => void this.edit((x) => { x.follow = on; }))] : []),
      this.check('cut', '줄어든 칸을 가로지르는 철물은 새 길이로 자르거나 바꾼다', k.cut, (on) => void this.edit((x) => { x.cut = on; })),
    ];
  }

  // ───────────────────────── 답 ─────────────────────────

  /** 지은 것이 지금 값의 것인가 */
  private get fresh(): Made | null {
    return this.made?.sign === this.sign ? this.made : null;
  }
  private get report(): RowReport | null {
    return this.fresh?.report ?? (this.stuck?.sign === this.sign ? this.stuck.report : null);
  }
  /** form: 넣는 칸까지 다시 그린다 */
  private redraw(form = false): void {
    const { live, form: el } = this;
    if (!live) return;
    const old = document.activeElement as HTMLElement | null;
    const at = old && (live.contains(old) || (form && el?.contains(old))) ? old.dataset.lineup : undefined;
    if (form) el?.replaceChildren(...this.asked());
    live.replaceChildren(...this.answered());
    if (at) this.land(at);
  }
  private widths(plan: RowPlan): RowSheet['widths'] {
    const one = ({ m, by, at }: RowPlan['main'][number], no: string): RowSheet['widths'][number] => [no, mixText(this.memberName(m)), this.len(m.x1 - m.x0), Math.abs(by) < 0.005 ? '' : this.len(m.x1 - m.x0 + by), Math.abs(at) < 0.005 ? '' : this.by(at)];
    return [...plan.main.map((p, k) => one(p, fmtCount(k + 1))), ...plan.others.filter((p) => Math.abs(p.by) > 0.005 || Math.abs(p.at) > 0.005).map((p) => one(p, ''))];
  }
  /** 635차: 높이나 깊이를 바꾸는 줄들의 장마다 */
  private sizes(rise: RisePlan): RowSheet['sizes'] {
    return rise.rows.flatMap(({ row, units }, nth) => units.map(({ m, up, out }, k): RowSheet['sizes'][number] => {
      const [tall, deep, by] = [tallOf(row, m), deepOf(m), up[1] - up[0]];
      // 줄의 폭의 표와 같은 번호: 빈 자리도 하나로 센다
      const no = nth ? '' : fmtCount(row.members.indexOf(units[k]!.m) + 1);
      return [no, mixText(this.memberName(m)), this.len(tall), Math.abs(by) < 0.005 ? '' : this.len(tall + by), this.len(deep), Math.abs(out) < 0.005 ? '' : this.len(deep + out)];
    }));
  }
  /** 벽장과의 사이와, 높이가 달라지면 문과 서랍의 나뉨이 장마다 따로 늘어나는 것 */
  private spaceText({ space, rows }: RisePlan): Mixed[] {
    const first = rows[0];
    const fronts: Mixed[] = rows.flatMap((x) => x.units).filter(({ up }) => Math.abs(up[1] - up[0]) > 0.005).length > 1 ? [['문과 서랍의 앞판은 장마다 따로 고르게 늘거나 줄어듭니다. 나뉨이 다른 장끼리는 맞던 줄이 어긋날 수 있으니, 이 줄로 본 다음 「앞판의 줄과 틈 맞추기」에서 맞추세요.']] : [];
    if (!space) return fronts;
    const far = Math.abs(space[1] - space[0]) < 0.005 ? this.len(space[0]) : `${this.n(space[0])} → ${this.len(space[1])}`;
    const what = first!.row.tier === 'floor' ? '이 줄의 윗면(상판)과 위의 벽장 사이' : '이 줄의 밑면과 아래 장 사이';
    return [mix`${put([what])}: ${F(far)}`, ...fronts];
  }
  /** 크기가 달라진 부품: 같은 줄에서 같게 바뀐 것끼리 */
  private cuts(r: RowReport): { own: number[]; line: RowSheet['parts'][number] }[] {
    // 처음에 긴 쪽부터. 새 크기도 같은 차례로 적어야 어느 쪽이 달라졌는지 보인다
    const size = (v: readonly number[], was: readonly number[]): string => { const [a, b, c] = [0, 1, 2].sort((p, q) => was[q]! - was[p]!).map((k) => v[k]!); return `${this.n(a!)} × ${this.n(b!)} × ${this.len(c!)}`; };
    const out: { row: number; was: readonly number[]; now: readonly number[]; own: number[] }[] = [];
    for (const x of this.boxes(r)) {
      if (x.was.every((v, c) => Math.abs(v - x.now[c]!) <= 0.05)) continue;
      const row = this.furn.aparts[x.i]?.row ?? -1;
      // 반올림의 경계에서 갈리지 않게 허용 안에서 바로 견준다
      const had = out.find((q) => q.row === row && q.was.every((v, c) => Math.abs(v - x.was[c]!) <= 0.05) && q.now.every((v, c) => Math.abs(v - x.now[c]!) <= 0.05));
      if (had) had.own.push(x.i); else out.push({ row, was: x.was, now: x.now, own: [x.i] });
    }
    return out.map(({ own, was, now }) => ({ own, line: [[...new Set(own.map((i) => mixText(this.part(i))))].join(', '), fmtCount(own.length), size(was, was), size(now, was)] }));
  }
  /** 636차: 두 줄에서 달라진 부품의 크기. 두 줄에 걸친 것(ㄱ자로 이은 상판)은 앞의 줄을 고친 다음 옆 줄에서 또 달라졌다 */
  private boxes(r: RowReport): NonNullable<RowReport['boxes']> {
    const out = [...(r.boxes ?? [])];
    const [a, b] = [this.row!.right, this.side?.row.right];
    const square = !!b && Math.abs(a[0] * b[0] + a[1] * b[1]) < 1e-3;
    for (const x of r.also?.boxes ?? []) {
      const k = out.findIndex((q) => q.i === x.i);
      // 직각인 귀에서 옆 벽의 폭은 이 줄의 깊이다
      if (k >= 0 && square) out[k] = { ...out[k]!, now: [x.now[1], x.now[0], x.now[2]] }; else out.push(x);
    }
    return out;
  }
  /** 두 줄에서 살필 것 */
  private notes(r: RowReport): Mixed[] {
    const two = r.also?.flips ?? [];
    return [...noteTexts({ ...r, flips: [...r.flips.filter((i) => !two.includes(i)), ...two.filter((i) => !r.flips.includes(i))] }, this.words), ...(r.also ? noteTexts({ ...r.also, flips: [] }, this.words) : [])];
  }
  private picture(row: Row, plan: RowPlan, rise: RisePlan | null, r: RowReport | null = this.report): string {
    const edge = (x: number): number => { const m = [...plan.main].filter((p) => p.m.kind !== 'gap'); const near = m.flatMap((p) => [[p.m.x0, p.at], [p.m.x1, p.at + p.by]] as const).sort((p, q) => Math.abs(p[0] - x) - Math.abs(q[0] - x))[0]; return near ? near[1] : 0; };
    const grown = new Map(r?.boxes?.map((b) => [b.i, b.now[0] - b.was[0]] as const));
    const seen = row.shared.filter((x) => x.set === undefined && x.box.u1 - x.box.u0 > 100);
    const boards = seen.map(({ i, box }) => { const was: [number, number] = [box.u0 - row.from, box.u1 - row.from]; const by = edge(was[0]); return { was, now: [was[0] + by, was[1] + by + (grown.get(i) ?? edge(was[1]) - by)] as [number, number], z0: box.z0, z1: box.z1 }; });
    const ups = new Map(rise?.rows[0]!.shared.map((x) => [x.s.i, x.up] as const));
    const marks = (r?.holes ?? []).flatMap((q): Mark[] => { const k = seen.findIndex((x) => x.i === q.i); return k < 0 ? [] : [{ at: boards[k]!.was[0] + q.at, by: q.by, wide: q.size[0], z: (boards[k]!.z0 + boards[k]!.z1) / 2, up: ups.get(q.i)?.[1] ?? 0 }]; });
    return rowSvg(row, plan, boards.map((b, k) => ({ ...b, ...(ups.has(seen[k]!.i) ? { up: ups.get(seen[k]!.i)! } : {}) })), marks, this.n, new Map([...(rise?.rows[0]!.units ?? []), ...(rise?.rows[0]!.fillers ?? [])].map((x) => [x.m.key, x.up] as const)));
  }
  private answered(): HTMLElement[] {
    const { busy, failed, row } = this;
    const said = h('p', { class: 'cmp-status', role: 'status', ...SKIP }, ...mixNodes(busy === 'look' ? ['줄을 찾는 중…'] : busy === 'make' ? ['줄을 짓는 중…'] : this.said));
    const wrong = failed.length ? [h('p', { class: 'nest-error', role: 'alert', ...SKIP }, ...mixNodes(failed))] : [];
    if (!row) return [...wrong, said];
    const { plan, side, rise, fails, some } = this.look2(row);
    const [was, now] = plan.long;
    const report = this.report;
    const halted = report ? [report, ...(report.also ? [report.also] : [])].flatMap((r) => [...r.stops.map((x) => stopText(x, this.words)), ...this.halts(r), ...this.bites(r)]) : [];
    const blinds = [...this.blindText(plan), ...(side ? this.blindText(side.plan) : [])];
    const list = (l: readonly Mixed[], cls = ''): HTMLElement => h('ul', { class: `nest-lots${cls}`, ...SKIP }, ...l.map((m) => h('li', {}, ...mixNodes(m))));
    const notes = report && !halted.length ? this.notes(report) : [];
    const cuts = report && !halted.length ? this.cuts(report) : [];
    const note = this.host.note?.() ?? [];
    const table = (key: 'widths' | 'sizes' | 'parts' | 'holes', rows: readonly (readonly string[])[]): HTMLElement => h('div', { class: 'sets-table row-table', ...SKIP }, tableOf(key, rows));
    return [
      h('h4', { class: 'nest-head' }, TITLES.widths),
      h('p', { class: fails.length || halted.length ? 'fit-no' : '', ...SKIP }, h('b', {}, ...mixNodes(mix`줄의 길이 ${F(Math.abs(now - was) < 0.005 ? this.len(was) : `${this.n(was)} → ${this.len(now)}`)}`)), ' ', uiText(plan.fails.length || side?.plan.fails.length ? '이대로는 나눌 수 없음' : fails.length ? '이대로는 지을 수 없음' : !some ? '아직 바꾼 것이 없음' : halted.length ? '이대로는 지을 수 없음' : report ? (blinds.length ? '지을 수 있으나 견주지 않은 것이 있음' : '지을 수 있음') : changed(plan) || (side && changed(side.plan)) ? '폭을 나눌 수 있음. 지어 보면 판과 구멍까지 확인합니다' : '높이와 깊이를 바꿀 수 있음. 지어 보면 판과 구멍까지 확인합니다')),
      ...(fails.length ? [list(fails.map((x) => this.failText(x)), ' niche-bad')] : []),
      ...(halted.length ? [list(halted, ' niche-bad')] : []),
      ...(some && blinds.length ? [list(blinds)] : []),
      table('widths', this.widths(plan)),
      ...(side ? [h('h4', { class: 'nest-head', ...SKIP }, ...mixNodes(this.sideHead(side))), table('widths', this.widths(side.plan))] : []),
      ...(rise ? [h('h4', { class: 'nest-head' }, TITLES.sizes), table('sizes', sizeRows(this.sizes(rise))), ...this.spaceText(rise).map((m) => h('p', { ...SKIP }, ...mixNodes(m)))] : []),
      ...(some ? [h('div', { class: 'row-pic', 'aria-hidden': 'true', html: this.picture(row, plan, rise) }), ...(side ? [h('div', { class: 'row-pic', 'aria-hidden': 'true', html: this.picture(side.row, side.plan, null, report?.also ?? null) })] : []), hint(KEY)] : []),
      ...(report && (report.holes.length || report.also?.holes.length) ? [h('h4', { class: 'nest-head' }, TITLES.holes), hint('구멍과 상판의 앞을 따낸 자리는 밑의 장을 따라가고, 벽 쪽을 따낸 자리는 벽의 기둥으로 보아 그 자리에 둡니다. 창이나 벽에 맞춘 구멍이면 그 자리에 두게 고르세요.'), h('ul', { class: 'nest-lots row-holes', ...SKIP }, ...report.holes.map((x) => h('li', {}, this.holeLine(x))), ...(report.also?.holes ?? []).map((x) => h('li', {}, this.holeLine(x, true))))] : []),
      ...(notes.length ? [h('h4', { class: 'nest-head' }, '살필 것'), list(notes)] : []),
      ...(cuts.length ? [h('h4', { class: 'nest-head' }, TITLES.parts), ...this.parted(cuts)] : []),
      h('p', { class: 'hint' }, PROMISE),
      ...(note.length ? [h('p', { class: 'hint', ...SKIP }, ...mixNodes(note))] : []),
      ...wrong,
      h('div', { class: 'file-acts' },
        this.button('try', '지어 보기', () => void this.tryOut(), { disabled: !!busy || !some || fails.length > 0 }),
        this.button('open', '이 줄로 보기', () => void this.build(), { disabled: !!busy || !some || fails.length > 0 || halted.length > 0 }),
        this.button('gather', '여러 현장 함께 재단에 더하기', () => void this.build(true), { disabled: !!busy || !some || fails.length > 0 || halted.length > 0 })),
      ...(this.fresh && !halted.length ? [h('div', { class: 'file-acts' }, this.button('print', '바꾼 폭과 부품 인쇄', () => this.print()), this.button('csv', 'CSV 받기', () => this.csv()))] : []),
      said,
      ...(busy === 'make' ? [h('progress', { max: 1, 'aria-label': '줄을 짓는 중…', style: 'width:100%' })] : []),
    ];
  }
  /** 달라진 부품의 줄들. 많으면 나눠 보인다 */
  private parted(cuts: ReturnType<RowView['cuts']>): HTMLElement[] {
    const ul = h('ul', { class: 'sums-list sets-list row-cuts', ...SKIP });
    const to = Math.min(this.shown, cuts.length);
    const add = (k: number): HTMLElement => {
      const { own, line: [name, , was, now] } = cuts[k]!;
      const b = h('button', { class: 'cmp-row sum-row', type: 'button' }, h('span', { class: 'cmp-name' }, name), h('span', { class: 'count' }, mixText([`${fmtCount(own.length)}개`])), h('small', {}, `${was} → ${now}`));
      b.addEventListener('click', () => this.host.light(own));
      ul.append(h('li', {}, b));
      return b;
    };
    for (let k = 0; k < to; k++) add(k);
    const more = moreBtn(cuts.length, to, LINES, (from, end) => { this.shown = end; const first = add(from); for (let k = from + 1; k < end; k++) add(k); return first; });
    return [ul, ...(more ? [more] : [])];
  }
  /** 옆 벽의 줄의 이름과 길이 */
  private sideHead({ row, plan: { long: [was, now] } }: Side): Mixed {
    return mix`${put(['옆 벽의 줄'])}: ${put(this.rowName(row))}${F(Math.abs(now - was) < 0.005 ? '' : ` → ${this.len(now)}`)}`;
  }
  /** side: 옆 벽의 줄을 앞에서 본 것이다 */
  private holeLine(x: RowHole, side = false): HTMLElement {
    const id = this.furn.markOf(x.i);
    const say = mixText(joinMixed([...(side ? [['옆 벽의 줄'] as Mixed] : []), this.part(x.i), [F(this.holeText(x))], ...(x.stay ? [] : [[F(`${uiText('옮김')} ${this.by(x.by)}`)] as Mixed])]));
    const el = this.check(`hole-${side ? 's' : ''}${x.i}-${x.nth}`, '그 자리에 둔다', !!x.stay, () => void this.edit((k) => { const at = side ? k.side! : k; at.flip = [...at.flip.filter(([q, n]) => q !== id || n !== x.nth), [id, x.nth, x.stay ? 0 : 1]]; }).then(() => this.tryOut()), `${say}: ${uiText('그 자리에 둔다')}`);
    return h('div', {}, h('span', {}, say), el);
  }

  // ───────────────────────── 짓기 ─────────────────────────

  /** 앞의 고침을 지은 가구에서 다시 셈하고 낸다. 열었으면 true */
  async redo(): Promise<boolean> {
    this.opened = true;
    if (!this.rows) void this.run();
    await this.last.settled();
    return this.build(false, true);
  }
  private async tryOut(): Promise<void> {
    const made = await this.makeNow();
    this.redraw();
    if (made) this.land('open');
  }
  /** 지금 값으로 짓는다. 못 지었으면 null(까닭은 stuck이나 failed) */
  private async makeNow(): Promise<Made | null> {
    if (this.fresh) return this.fresh;
    const { row } = this;
    if (this.busy || !row) return null;
    const { plan, side, rise, fails, some } = this.look2(row);
    if (this.bad.size) { this.failed = ['읽지 못한 칸을 먼저 고치세요.']; return null; }
    if (fails.length || !some) { this.failed = [some ? '나눌 수 없는 까닭을 먼저 고치세요.' : '새 폭이나 줄의 새 길이, 높이, 깊이 가운데 하나를 먼저 넣으세요.']; return null; }
    const turn = ++this.turn;
    const alive = (): boolean => turn === this.turn;
    const { sign } = this;
    [this.busy, this.failed, this.said, this.stuck] = ['make', [], [], null];
    this.redraw();
    try {
      const ask = { row: await this.ask(row, plan, rise, side) };
      if (!alive()) return null;
      const file = await this.host.make(ask, (f) => { const bar = this.body?.querySelector('progress'); if (bar && alive()) bar.value = f; });
      if (!alive()) return null;
      this.busy = '';
      if ('why' in file) this.failed = file.why;
      else if (!file.rowed) this.failed = ['가구를 짓지 못했습니다.'];
      else if (!file.made || this.bites(file.rowed).length || (file.rowed.also && this.bites(file.rowed.also).length)) this.stuck = { sign, report: file.rowed };
      else return (this.made = { sign, file, ask, report: file.rowed });
    } catch (e) {
      console.error(e);
      if (!alive()) return null;
      [this.busy, this.failed] = ['', ['가구를 짓지 못했습니다.']];
    }
    return null;
  }
  /** 열었으면 true. linked: 차례로 짓는 중이라 다른 고침을 다시 부르지 않는다 */
  private async build(gather = false, linked = false): Promise<boolean> {
    if (this.busy || !this.row) return false;
    const { fails, some } = this.look2(this.row);
    if (!linked && !fails.length && some && this.host.chain?.(gather)) return false;
    const made = await this.makeNow();
    if (!made) {
      if (this.stuck) this.failed = ['지을 수 없는 것이 있어 열지 않았습니다. 일부만 바꾼 가구는 내지 않습니다.'];
      this.redraw();
      return false;
    }
    const name = mixText(joinMixed([[F(baseName(this.d.name).replace(/\.[^./\\]+$/, ''))], [changed(this.plan(this.row)) || (this.side && changed(this.side.plan)) ? '줄의 폭을 나눈 것' : '줄의 높이나 깊이를 바꾼 것']]));
    const key = JSON.stringify(made.ask);
    if (!gather) { this.redraw(); this.host.open(made.file, name, key, made.ask); return true; }
    const turn = this.turn;
    const no = await this.host.gather(made.file, name, key, made.ask);
    if (turn !== this.turn) return false;
    if (no) this.failed = no; else this.said = ['「여러 현장 함께 재단」에 더했습니다'];
    this.redraw();
    this.land('gather');
    return false;
  }

  // ───────────────────────── 내기 ─────────────────────────

  private sheet(): RowSheet {
    const row = this.row!;
    const [plan, side, rise, { report }] = [this.plan(row), this.side, this.rise(row), this.fresh!];
    const holes = (r: RowReport | undefined, more: Mixed[]): [string, string, string][] => (r?.holes ?? []).map((x) => [mixText(joinMixed([...more, this.part(x.i)])), this.holeText(x), x.stay ? uiText('그 자리에 둔다') : this.by(x.by)]);
    return {
      title: this.d.name, line: mixText(joinMixed([this.rowName(row), ...(Math.abs(plan.long[1] - plan.long[0]) < 0.005 ? [] : [[F(`→ ${this.len(plan.long[1])}`)] as Mixed])])), state: uiText(PROMISE),
      widths: [...this.widths(plan), ...(side ? this.widths(side.plan).map(([no, name, ...x]): RowSheet['widths'][number] => [`${uiText('옆 벽')} ${no}`.trim(), name, ...x]) : [])], sizes: rise ? this.sizes(rise) : [], parts: this.cuts(report).map((x) => x.line), holes: [...holes(report, []), ...holes(report.also, [['옆 벽의 줄']])],
      notes: [...(rise ? this.spaceText(rise) : []), ...(side ? [this.sideHead(side)] : []), ...this.blindText(plan), ...(side ? this.blindText(side.plan) : []), ...this.notes(report)].map(mixText), svg: this.picture(row, plan, rise) + (side ? this.picture(side.row, side.plan, null, report.also ?? null) : ''),
    };
  }
  private print(): void {
    if (!this.fresh) return;
    const [w, tall] = PAPERS[loadPaper(this.d.units)]!;
    printPages(h('div', { class: 'print-sheet print-steps print-checks print-hinges print-rows', 'aria-hidden': 'true', ...SKIP, translate: 'no' }, h('style', {}, nicheStyle(w, tall)), rowPage(this.sheet())));
  }
  private csv(): void {
    if (!this.fresh) return;
    const name = nameOf(this.d.name, '-row-widths.csv');
    save(rowCsv(this.sheet(), this.comma), name);
    this.host.track('csv');
    this.said = [F(name)];
    this.redraw();
  }

  render(el: HTMLElement): void {
    if (!this.list) return;
    this.bad.clear();
    this.live = h('div', { class: 'paint-live' });
    this.form = h('div', {});
    this.body = h('div', { class: 'nest hinges lineup' },
      hint('벽을 따라 늘어선 장에서 한 장을 넓히고 옆 장을 그만큼 줄이거나, 줄째로 높이와 깊이를 바꿉니다. 줄의 길이를 지키고, 이어진 상판과 걸레받이, 그 구멍, 선이 맞은 벽장까지 새 자리에 맞춥니다. 안 되면 까닭을 말하고 열지 않습니다. 모형 파일은 고치지 않습니다.'),
      this.form,
      h('p', { class: 'nest-error', id: 'row-error', role: 'alert', hidden: true, ...SKIP }),
      this.live);
    el.append(groupSection('이어진 장의 폭 나누기', this.body));
    this.redraw(true);
    if (this.opened && !this.rows && !this.busy && !this.failed.length) void this.run();
  }
}
