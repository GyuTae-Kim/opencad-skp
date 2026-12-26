/**
 * 617차: 「판 부품」 탭의 「우리 장으로 벽 채우기」(누를 때 받는 조각) — 늘 쓰는 장을 보관해 두고, 벽의 폭과 놓을 차례를 넣으면 폭을 나눠 채운 부엌을 지어 부품표부터 재단 · 가공 도면 · 견적 · 제안서까지 낸다. 나누는 셈은 runjob.ts, 보관은 cabstore.ts, 옮기고 짓는 것은 워커의 convert/cabs.ts다.
 * 전에는 비슷한 부엌마다 SketchUp에서 장을 하나씩 복사해 늘리고 다시 열어야 했다.
 *
 * - 보관하는 것은 가구의 모양과 이름, 재질의 이름과 색이고 이 브라우저에만 있다. 파일로 주고받는다
 * - 아래 줄(바닥에 서는 장)과 위 줄(거는 장)을 따로 채운다. 위 줄은 기둥과 창, 아래 줄의 키큰장을 피하고, 아래 줄의 세로줄에 맞춘 나눔도 준다
 * - 나누는 법이 여럿이면 다 보이고 사람이 고른다. 들어가지 않으면 어디에서 몇 mm가 왜 맞지 않는지 말한다
 * - 필러와 걸레받이, 상판은 줄마다 한 판으로 더한다. 벽은 곧은 것으로 본다: 기운 벽은 지은 부엌에서 「현장 벽에 맞추기」를 쓴다
 * - 지은 것은 이 탭에서 열리고(platesview.ts), 모형 파일로 저장하지는 않는다
 * - 일의 양: 칸을 고칠 때마다 줄마다의 나누는 셈 한 번. 짓는 것은 단추를 누를 때만
 */
import type { MeshFile } from '../convert/rules';
import { type Cab, type CabKind, cabsFile, type Hand, HANDS, joinCabs, KINDS, loadCabs, matsOf, NAME, readCabs, saveCabs, saveDraft } from './cabstore';
import { safeStorage } from './backdrop';
import type { SkpDoc } from './doc';
import { h } from './dom';
import { downloadBlob } from './exporter';
import { fileText as F, joinMixed, mix, type Mixed, nameText } from './filetext';
import { Pen } from './fitlay';
import { loadSites } from './fitstore';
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
import type { KeepAsk, PlateList, RunAsk, SizeAsk, SizeReport, SizeStop } from './protocol';
import { type Block, type Fail, type Limit, type N, type Placed, type Plan, planOf, type Want, type Way, WAYS } from './runjob';
import { plainUnit, usesDecimalComma } from './units';

export interface RunHost {
  goods(): Promise<GoodsView | null>;
  kits(): Promise<SizeAsk['kits']>;
  keep(ask: KeepAsk, step: (f: number) => void): Promise<MeshFile | { why: Mixed }>;
  make(ask: RunAsk, step: (f: number) => void): Promise<MeshFile | { why: Mixed }>;
  open(file: MeshFile, name: string, key: string, ask: RunAsk): void;
  gather(file: MeshFile, name: string, key: string): Promise<Mixed | null>;
}
const SKIP = { 'data-i18n-skip': '' };
/** 빈 자리 둘: 상판과 걸레받이가 지나가는 것(식기세척기)과 끊는 것(따로 선 레인지) */
const GAPS = { '-': '빈 자리(상판이 지나감)', '|': '빈 자리(상판을 끊음)' } as const;
interface Item {
  /** 장의 id이거나 GAPS의 열쇠 */
  cab: string;
  wide: N;
  mid: N;
}
type Row = 'low' | 'high';
interface Thing {
  kind: 'post' | 'window';
  x: N;
  w: N;
  z: N;
  h: N;
}
const LENGTHS = { wide: '벽의 폭', tall: '천장까지의 높이', least: '필러의 가장 좁은 폭', most: '필러의 가장 넓은 폭', legs: '아래장 밑의 높이(다리)', lowH: '아래장의 높이', lowD: '아래장의 깊이', hang: '위장 밑의 높이', highH: '위장의 높이', highD: '위장의 깊이', topT: '상판의 두께', out: '상판이 앞으로 나온 폭', inset: '걸레받이가 들어간 깊이', thick: '필러와 걸레받이의 두께' } as const;
type Long = keyof typeof LENGTHS;
/** 비워도 되는 것: 비우면 보관한 크기 그대로거나 보지 않는다 */
const MAY: ReadonlySet<Long> = new Set(['wide', 'tall', 'lowH', 'lowD', 'highH', 'highD']);
interface Draft {
  long: Record<Long, N>;
  things: Thing[];
  low: Item[];
  high: Item[];
  way: Record<Row, Way>;
  on: { top: boolean; kick: boolean; sides: boolean };
  /** 상판과, 필러 · 걸레받이의 재질의 이름 */
  topMat: string;
  mat: string;
}
const fresh = (inch: boolean): Draft => ({
  long: { wide: null, tall: null, least: inch ? 12.7 : 10, most: inch ? 101.6 : 100, legs: inch ? 101.6 : 100, lowH: null, lowD: null, hang: inch ? 1371.6 : 1400, highH: null, highD: null, topT: inch ? 38.1 : 30, out: inch ? 25.4 : 20, inset: inch ? 50.8 : 50, thick: inch ? 19.05 : 18 },
  things: [], low: [], high: [], way: { low: 'even', high: 'even' }, on: { top: true, kick: true, sides: true }, topMat: '', mat: '',
});
/** 기억한 것을 하나씩 확인한다 */
function readDraft(v: unknown, first: Draft): Draft {
  const e = (typeof v === 'object' && v !== null ? v : {}) as Record<string, unknown>;
  const real = (x: unknown): N => (typeof x === 'number' && Number.isFinite(x) && x >= 0 && x < 1e6 ? x : null);
  const rec = (x: unknown): Record<string, unknown> => (typeof x === 'object' && x !== null ? (x as Record<string, unknown>) : {});
  const items = (x: unknown): Item[] => (Array.isArray(x) ? x : []).flatMap((q) => { const { cab, wide, mid } = rec(q); return typeof cab === 'string' ? [{ cab, wide: real(wide), mid: real(mid) }] : []; });
  const long = rec(e.long);
  const on = rec(e.on);
  const way = rec(e.way);
  const wayOf = (x: unknown): Way => (typeof x === 'string' && x in WAYS ? (x as Way) : 'even');
  return {
    long: Object.fromEntries(Object.entries(first.long).map(([k, was]) => { const got = real(long[k]); return [k, got === null && !MAY.has(k as Long) ? was : got]; })) as Draft['long'],
    things: (Array.isArray(e.things) ? e.things : []).map((q) => { const { kind, x, w, z, h: tall } = rec(q); return { kind: kind === 'window' ? 'window' : 'post', x: real(x), w: real(w), z: real(z), h: real(tall) }; }),
    low: items(e.low), high: items(e.high), way: { low: wayOf(way.low), high: wayOf(way.high) }, on: { top: on.top !== false, kick: on.kick !== false, sides: on.sides !== false }, topMat: typeof e.topMat === 'string' ? e.topMat : '', mat: typeof e.mat === 'string' ? e.mat : '',
  };
}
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
/** 줄 하나를 셈한 것 */
interface Solved {
  plans: Plan[];
  fail: Fail | null;
  plan: Plan | null;
  /** 장의 크기가 정한 높이나 깊이로 바뀔 수 없는 것 */
  bad: Mixed[];
  /** 창을 가리는 키큰장 */
  veil: number[];
}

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
    [this.list, this.busy, this.no, this.size, this.form] = [list, '', 0, null, null];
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
  private who(row: Row, own: readonly number[]): Mixed {
    return joinMixed(own.map((i): Mixed => mix`${F(fmtCount(i + 1))}. ${put(this.itemName(this.draft[row][i]!))}`), ', ');
  }
  private failText(row: Row, f: Fail): Mixed {
    const where = f.from < 0.05 && Math.abs(f.to - (this.draft.long.wide ?? 0)) < 0.05 ? null : mix`왼쪽 벽에서 ${F(this.n(f.from))} ~ ${F(this.len(f.to))} 사이`;
    const by = F(this.len(f.by));
    const says: Readonly<Record<Fail['why'], Mixed>> = {
      short: mix`모두 가장 좁게 해도 ${by} 모자랍니다`,
      long: mix`모두 가장 넓게 해도 ${by} 남습니다`,
      step: mix`폭을 바꾸는 걸음에 걸려 ${by} 맞지 않습니다`,
      order: ['정한 자리의 차례가 놓을 차례와 다릅니다'],
      mid: mix`정한 자리에서 벽이나 기둥, 옆의 것과 ${by} 겹칩니다`,
    };
    return joinMixed([...(where ? [where] : []), says[f.why], ...(f.own.length ? [this.who(row, f.own)] : [])]);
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
  /** 새 깊이와 높이(그대로면 null). 키큰장은 바꾸지 않는다 */
  private toOf(row: Row, c: Cab): [N, N] {
    const { long } = this.draft;
    return ([[1, row === 'low' ? long.lowD : long.highD], [2, row === 'low' ? long.lowH : long.highH]] as const).map(([a, v]) => (c.kind === 'tall' || v === null || Math.abs(v - c.size[a]) < 0.05 ? null : v)) as [N, N];
  }
  private baseOf(row: Row, c: Cab): number {
    const { long } = this.draft;
    return row === 'high' ? long.hang! : c.body.low > 20 ? 0 : long.legs!;
  }
  private solve(row: Row, low: Plan | null): Solved {
    const { draft } = this;
    const { long } = draft;
    const items = draft[row];
    const none: Solved = { plans: [], fail: null, plan: null, bad: [], veil: [] };
    if (!items.length || long.wide === null || !this.cabs || items.some((x) => !this.cabOf(x.cab) && !(x.cab in GAPS))) return none;
    if (items.some((x) => !this.cabOf(x.cab) && x.wide === null)) return { ...none, bad: [['빈 자리에는 폭을 넣으세요.']] };
    const cabs = items.flatMap((x) => this.cabOf(x.cab) ?? []);
    const bad: Mixed[] = [];
    for (const c of new Set(cabs)) this.toOf(row, c).forEach((v, k) => { const a = (k + 1) as 1 | 2; const { lo, hi, step } = c.lim[a]; const off = v === null ? 0 : (v - lo) / step; if (v !== null && (v < lo - 0.05 || v > hi + 0.05 || Math.abs(off - Math.round(off)) * step > 0.05)) bad.push(mix`${F(c.name)}: ${put([a === 1 ? '깊이' : '높이'])} ${F(this.len(v))} · 보관함의 한계(${F(this.n(lo))} ~ ${F(this.len(hi))})나 걸음에 맞지 않습니다.`); });
    const [z0, z1] = cabs.reduce(([a, b], c) => { const z = this.baseOf(row, c); return [Math.min(a, z), Math.max(b, z + this.tallOf(row, c))]; }, [Infinity, 0]);
    if (long.tall !== null && z1 > long.tall + 0.05) bad.push(mix`천장보다 ${F(this.len(z1 - long.tall))} 높습니다.`);
    // 창은 아래장의 위에 있으면 줄을 가르지 않는다. 키큰장이 그 앞에 놓이면 말한다(veil)
    const most = cabs.reduce((m, c) => (c.kind === 'tall' ? m : Math.max(m, this.baseOf(row, c) + this.tallOf(row, c))), 0) || z1;
    const blocks = draft.things.flatMap((t): Block[] => (t.x === null || t.w === null || (t.z ?? 0) >= (t.kind === 'post' ? z1 : most) - 0.05 || (t.h !== null && (t.z ?? 0) + t.h <= z0 + 0.05) ? [] : [{ from: t.x, to: t.x + t.w, kind: t.kind === 'post' ? 'post' : 'open' }]));
    if (row === 'high') for (const p of low?.list ?? []) { const c = this.cabOf(draft.low[p.i]!.cab); if (c && this.baseOf('low', c) + this.tallOf('low', c) > z0 + 0.05) blocks.push({ from: p.x, to: p.x + p.w, kind: 'cab' }); }
    const wants = items.map((x): Want => { const c = this.cabOf(x.cab); return { cab: x.cab, std: c?.size[0] ?? x.wide!, limit: c?.lim[0] ?? null, wide: x.wide, mid: x.mid }; });
    const lines = row === 'high' && low ? [...new Set(low.list.flatMap((p) => [p.x, p.x + p.w]))] : [];
    const { plans, fail } = planOf(long.wide, wants, blocks, { least: long.least!, most: long.most! }, lines);
    const plan = bad.length ? null : (plans.find((p) => p.way === draft.way[row]) ?? plans[0] ?? null);
    const veil = (plan?.list ?? []).flatMap((p) => { const c = this.cabOf(items[p.i]!.cab); return c?.kind === 'tall' && draft.things.some((t) => t.kind === 'window' && t.x !== null && t.w !== null && Math.min(t.x + t.w, p.x + p.w) - Math.max(t.x, p.x) > 0.05 && (t.z ?? 0) < this.baseOf(row, c) + c.size[2] - 0.05) ? [p.i] : []; });
    return { plans, fail, plan, bad, veil };
  }
  private solved(): Record<Row, Solved> {
    const low = this.solve('low', null);
    return { low, high: this.solve('high', low.plan) };
  }
  /** 채울 것이 있고 다 채웠나 */
  private ready(s: Record<Row, Solved>): boolean {
    const { low, high } = this.draft;
    return (low.length > 0 || high.length > 0) && (!low.length || !!s.low.plan) && (!high.length || !!s.high.plan) && ((s.low.plan?.list ?? []).some((p) => this.cabOf(low[p.i]!.cab)) || (s.high.plan?.list ?? []).some((p) => this.cabOf(high[p.i]!.cab)));
  }
  /** 상판이 놓일 자리: 높이가 같은 아래장과 지나가는 빈 자리가 이어진 데마다 한 판 */
  private tops({ plan }: Solved): [from: number, to: number, z: number, deep: number][] {
    const { long, low, on } = this.draft;
    if (!on.top || !plan) return [];
    const out: [number, number, number, number][] = [];
    interface Spot { p: Placed; c: Cab | null; through: boolean; z: N; deep: number }
    for (const s of plan.spans) {
      const l = s.own.map((i): Spot => { const p = plan.list.find((x) => x.i === i)!; const c = this.cabOf(low[i]!.cab); return { p, c, through: low[i]!.cab === '-', z: c && c.kind !== 'tall' ? this.baseOf('low', c) + this.tallOf('low', c) : null, deep: c ? (this.toOf('low', c)[0] ?? c.size[1]) : 0 }; });
      /** 옆이 키큰장이고 그 사이가 필러면 키큰장까지 */
      const beside = (x: Spot | undefined, edge: number, end: number): number => { const at = x?.c ? (end > 0 ? x.p.x : x.p.x + x.p.w) : null; return at !== null && Math.abs(at - edge) <= long.most! + 0.05 ? at : edge; };
      let from = 0;
      while (from < l.length) {
        const z = l.slice(from).find((x) => x.z !== null || !x.through)?.z ?? null;
        let to = from;
        while (to < l.length && (l[to]!.through || (l[to]!.z !== null && z !== null && Math.abs(l[to]!.z! - z) < 0.5))) to++;
        const run = l.slice(from, to);
        if (z !== null && run.some((x) => x.z !== null)) {
          const [a, b] = [run[0]!, run.at(-1)!];
          out.push([!from && !s.open[0] ? s.from : beside(l[from - 1], a.p.x, -1), to === l.length && !s.open[1] ? s.to : beside(l[to], b.p.x + b.p.w, 1), z, run.reduce((m, x) => Math.max(m, x.deep), 0) + long.out!]);
        }
        from = Math.max(to, from + 1);
      }
    }
    return out;
  }
  private runAsk(s: Record<Row, Solved>): RunAsk {
    const { draft } = this;
    const { long, on } = draft;
    const used: Cab[] = [];
    const items: RunAsk['items'] = [];
    const spans: RunAsk['spans'] = [];
    for (const row of ['low', 'high'] as const) {
      const { plan } = s[row];
      if (!plan) continue;
      const at = new Map<number, RunAsk['spans'][number]['row'][number]>();
      for (const p of plan.list) {
        const c = this.cabOf(draft[row][p.i]!.cab);
        if (!c) { if (draft[row][p.i]!.cab === '-') at.set(p.i, [p.x, p.w]); continue; }
        if (!used.includes(c)) used.push(c);
        const [deep, tall] = this.toOf(row, c);
        at.set(p.i, items.push({ cab: used.indexOf(c), at: [p.x, this.baseOf(row, c)], to: [Math.abs(p.w - c.size[0]) < 0.05 ? null : p.w, deep, tall], name: `${c.name} ${this.n(p.w).replace(/[^\d.,]/g, '')}` }) - 1);
      }
      for (const x of plan.spans) spans.push({ from: x.from, to: x.to, open: x.open, row: x.own.flatMap((i) => (at.has(i) ? [at.get(i)!] : [])) });
    }
    const mats = this.paints();
    const paint = (name: string): { mat: string; color?: [number, number, number, number] } => { const c = mats.get(name); return { mat: name, ...(c ? { color: [...c] as [number, number, number, number] } : {}) }; };
    const tops = this.tops(s.low);
    const name = (k: string): string => mixText(mix`${F(uiText(k))}({0})`);
    return {
      units: this.d.scene.units as string, cabs: used.map((c) => c.body), items, spans, rules: { least: Math.max(1, long.least!), most: long.most!, inset: long.inset!, sides: on.sides, between: on.sides, kick: on.kick }, panel: { ...paint(draft.mat), thick: long.thick! },
      top: tops.length ? { ...paint(draft.topMat), thick: long.topT!, spans: tops } : null, names: { left: name('왼쪽 필러'), right: name('오른쪽 필러'), between: name('장 사이 필러'), kick: name('걸레받이'), top: uiText('상판') },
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
    const why: Readonly<Record<SizeStop['why'], string>> = { room: '늘릴 칸을 찾지 못했습니다. 부품이 서로 너무 가깝습니다.', span: '칸 하나가 없어집니다', part: '남는 크기가 없습니다', out: '구멍이나 홈이 판 밖으로 나갑니다', hit: '옮긴 구멍이나 홈이 다른 것과 겹치거나 지나칩니다', iron: '달린 철물보다 좁아집니다', skew: '비스듬히 놓여 늘릴 수 없습니다', dense: '윤곽이 휘거나 촘촘해 늘릴 데를 알 수 없습니다', curve: '둥근 데가 늘릴 자리에 걸칩니다', bend: '면이 평평하지 않게 됩니다', lost: '지은 모양을 부품으로 다시 읽지 못했습니다' };
    return mix`${F(name)}: ${F([...new Set(r.stops.map((x) => x.why))].map((w) => uiText(why[w])).join(', '))}`;
  }
  private async make(gather: boolean): Promise<void> {
    const s = this.solved();
    if (this.busy || !this.ready(s)) return;
    const ask = this.runAsk(s);
    const turn = ++this.turn;
    const alive = (): boolean => turn === this.turn;
    [this.busy, this.failed, this.said, this.notes] = ['make', [], [], []];
    this.draw();
    try {
      const got = await this.host.make(ask, (f) => { if (alive()) this.bar(f); });
      if (!alive()) return;
      this.busy = '';
      if ('why' in got) this.failed = got.why;
      else if (got.run?.stops.length || !got.made) {
        this.failed = ['이 폭으로 지을 수 없는 장이 있습니다. 보관함에서 그 장의 한계를 고치거나 폭을 따로 정하세요.'];
        this.notes = (got.run?.stops ?? []).map(({ item, report }) => this.stopText(ask.items[item]!.name, report));
      } else {
        this.notes = got.run!.notes.map(({ item }): Mixed => mix`${F(ask.items[item]!.name)}: 늘어난 만큼 철물이나 구멍을 살피세요. 이 장을 보관한 파일의 「크기를 바꾼 가구」에서 같은 크기로 지으면 어디인지 나옵니다.`);
        const name = `${uiText('채운 벽')} ${this.n(this.draft.long.wide!).replace(/[^\d.,]/g, '')}`;
        const key = JSON.stringify([ask.items, ask.spans, ask.rules, ask.top, ask.panel, ask.cabs.map((c) => c.tris.length)]);
        if (gather) {
          const why = await this.host.gather(got, name, key);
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
    [this.said, this.failed, this.notes] = [[], [], []];
    void saveDraft(structuredClone(this.draft));
    this.refresh();
  }
  /** 줄이 늘거나 줄었거나 고른 것이 바뀌었다: 모두 다시 그리고 그 칸으로 */
  private edit(at: string): void {
    [this.said, this.failed, this.notes] = [[], [], []];
    void saveDraft(structuredClone(this.draft));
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
    const long = (k: Long): HTMLElement => this.longField(LENGTHS[k], this.input(`long-${k}`, draft.long[k], (v) => { draft.long[k] = v; }, uiText(LENGTHS[k]), MAY.has(k)));
    const check = (k: keyof Draft['on'], name: string): HTMLElement => { const x = h('input', { type: 'checkbox', 'data-run': `on-${k}` }); [x.checked, x.disabled] = [draft.on[k], !!this.busy]; x.addEventListener('change', () => { draft.on[k] = x.checked; this.edit(`on-${k}`); }); return h('label', { class: 'prow opt' }, x, h('span', { class: 'name' }, name)); };
    const mats: [string, Mixed][] = [['', ['재질 없음']], ...[...this.paints().keys()].map((m): [string, Mixed] => [m, [nameText(m)]])];
    const sites = loadSites(safeStorage()).filter((x) => x.site.widths.some((q) => q.w !== null));
    body.replaceChildren(
      about,
      this.shelf(cabs),
      h('h4', { class: 'nest-head' }, '벽'),
      h('div', { class: 'nest-fields' }, long('wide'), long('tall'), long('least'), long('most'),
        ...(sites.length ? [this.field('기억한 벽 쓰기', this.select('recall', [['', ['고르세요']], ...sites.map((x, k): [string, Mixed] => [String(k), [F(x.name)]])], '', (v) => { const x = sites[Number(v)]; if (v && x) this.recall(x.site); }))] : [])),
      this.things(),
      this.row('low', cabs), h('div', { class: 'nest-fields' }, long('legs'), long('lowH'), long('lowD')),
      this.row('high', cabs), h('div', { class: 'nest-fields' }, long('hang'), long('highH'), long('highD')),
      h('h4', { class: 'nest-head' }, '필러와 걸레받이, 상판'),
      check('sides', '필러를 판으로 넣기'), check('kick', '걸레받이를 판으로 넣기'), check('top', '상판을 판으로 넣기'),
      h('div', { class: 'nest-fields' }, this.field('필러와 걸레받이의 재질', this.select('mat', mats, mats.some(([m]) => m === draft.mat) ? draft.mat : '', (v) => { draft.mat = v; this.edit('mat'); })), long('thick'), long('inset'), this.field('상판의 재질', this.select('topMat', mats, mats.some(([m]) => m === draft.topMat) ? draft.topMat : '', (v) => { draft.topMat = v; this.edit('topMat'); })), long('topT'), long('out')),
      live.answer, live.pic, live.error,
      h('div', { class: 'file-acts' }, ...live.needs),
      live.said,
      this.busy ? h('progress', { max: 1, 'aria-label': this.busy === 'keep' ? '장을 보관하는 중…' : '부엌을 짓는 중…', style: 'width:100%' }) : '',
      hint('벽은 곧은 것으로 봅니다. 기운 벽이면 필러와 걸레받이를 끄고 지은 다음, 지은 부엌에서 「현장 벽에 맞추기」를 쓰세요. 높이와 깊이를 비우면 보관한 크기 그대로입니다.'),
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
  /** 잰 벽의 가장 좁은 폭과 기둥을 넣는다. 재지 않은 것은 그대로 둔다 */
  private recall(site: ReturnType<typeof loadSites>[number]['site']): void {
    const { draft } = this;
    const least = (l: readonly N[]): N => l.reduce<N>((m, v) => (v === null ? m : m === null ? v : Math.min(m, v)), null);
    draft.long.wide = least(site.widths.map((x) => x.w));
    draft.long.tall = least(site.ceiling.map((x) => x.h)) ?? draft.long.tall;
    draft.things = [...draft.things.filter((t) => t.kind === 'window'), ...site.things.flatMap((t): Thing[] => (t.kind === 'post' && t.on === 'back' ? [{ kind: 'post', x: t.x, w: t.w, z: t.z, h: t.h }] : []))];
    this.dropBad('');
    this.edit('recall');
  }
  private dropBad(head: string): void {
    for (const k of [...this.bad.keys()]) if (k.startsWith(head)) this.bad.delete(k);
  }
  private things(): HTMLElement {
    const l = this.draft.things;
    const cell = (i: number, k: 'x' | 'w' | 'z' | 'h', label: string): HTMLElement => this.longField(label, this.input(`thing-${i}-${k}`, l[i]![k], (v) => { l[i]![k] = v; }, mixText(mix`${F(uiText(l[i]!.kind === 'post' ? '기둥' : '창'))} ${F(fmtCount(i + 1))}: ${put([label])}`), true));
    return this.fold('things', l.length ? joinMixed([['기둥과 창'], [`${fmtCount(l.length)}개`]]) : ['기둥과 창'], false,
      hint('기둥 앞에는 장을 놓지 않고 옆에 필러를 둡니다. 창 앞에는 그 높이에 걸리는 장만 놓지 않습니다. 높이를 비우면 바닥부터 천장까지입니다.'),
      ...l.map((t, i) => h('fieldset', { class: 'nest-lot' }, h('legend', SKIP, `${uiText(t.kind === 'post' ? '기둥' : '창')} ${fmtCount(i + 1)}`),
        h('div', { class: 'nest-fields' }, this.field('무엇', this.select(`thing-${i}-kind`, [['post', ['기둥']], ['window', ['창']]], t.kind, (v) => { t.kind = v as Thing['kind']; this.edit(`thing-${i}-kind`); })), cell(i, 'x', '왼쪽 벽에서'), cell(i, 'w', '폭'), cell(i, 'z', '바닥에서 밑면까지'), cell(i, 'h', '높이')),
        h('div', { class: 'file-acts' }, this.button(`thing-${i}-del`, '빼기', () => { l.splice(i, 1); this.dropBad('thing-'); this.edit('thing-add'); })))),
      h('div', { class: 'file-acts' }, this.button('thing-add', '하나 더하기', () => { l.push({ kind: 'post', x: null, w: null, z: null, h: null }); this.edit(`thing-${l.length - 1}-kind`); })),
    );
  }
  /** 줄 하나: 놓을 차례대로 */
  private row(row: Row, cabs: readonly Cab[]): HTMLElement {
    const l = this.draft[row];
    const fits = cabs.filter((c) => (row === 'low' ? c.kind !== 'wall' : c.kind === 'wall'));
    const options: [string, Mixed][] = [...fits.map((c): [string, Mixed] => [c.id, [F(c.name)]]), ...Object.entries(GAPS).map(([k, v]): [string, Mixed] => [k, [v]])];
    const title = row === 'low' ? '아래 줄(왼쪽부터)' : '위 줄(왼쪽부터)';
    const said = (i: number, label: string): string => mixText(mix`${F(uiText(title))} ${F(fmtCount(i + 1))}: ${put([label])}`);
    const { name: unit } = plainUnit(this.d.units);
    return h('div', { class: 'run-row' }, h('h4', { class: 'nest-head' }, title),
      ...(l.length ? [h('div', { class: 'sets-table fit-table run-table' }, h('table', {}, h('thead', {}, h('tr', {}, h('th', { scope: 'col' }, '장이나 빈 자리'), h('th', { scope: 'col' }, h('span', {}, '정한 폭'), ' ', h('small', SKIP, unit)), h('th', { scope: 'col' }, h('span', {}, '가운데의 자리'), ' ', h('small', SKIP, unit)), h('th', { scope: 'col' }, ''))), h('tbody', {}, ...l.map((x, i) => h('tr', {},
        h('td', {}, this.select(`${row}-${i}-cab`, options.some(([k]) => k === x.cab) ? options : [[x.cab, ['보관함에 없는 장']], ...options], x.cab, (v) => { x.cab = v; this.edit(`${row}-${i}-cab`); }, said(i, '장이나 빈 자리'))),
        h('td', {}, this.input(`${row}-${i}-wide`, x.wide, (v) => { x.wide = v; }, said(i, '정한 폭'), true)),
        h('td', {}, this.input(`${row}-${i}-mid`, x.mid, (v) => { x.mid = v; }, said(i, '가운데의 자리'), true)),
        h('td', { class: 'run-acts' }, this.button(`${row}-${i}-up`, '왼쪽으로', () => { l.splice(i - 1, 0, ...l.splice(i, 1)); this.dropBad(`${row}-`); this.edit(`${row}-${i - 1}-up`); }, !i, said(i, '왼쪽으로')), this.button(`${row}-${i}-del`, '빼기', () => { l.splice(i, 1); this.dropBad(`${row}-`); this.edit(`${row}-add`); }, false, said(i, '빼기'))))))))] : []),
      h('div', { class: 'file-acts' }, this.button(`${row}-add`, '하나 더하기', () => { l.push({ cab: l.at(-1)?.cab ?? options[0]![0], wide: null, mid: null }); this.edit(`${row}-${l.length - 1}-cab`); }, !fits.length)),
      ...(fits.length ? [] : [hint(row === 'low' ? '먼저 아래장이나 키큰장을 보관하세요.' : '먼저 위장을 보관하세요.')]));
  }
  private planText({ list, spans }: Plan, row: Row): Mixed {
    const [a, b] = [list[0]!, list.at(-1)!];
    // 벽이나 기둥, 키큰장까지
    const [from, to] = [spans[0]!.from, spans.at(-1)!.to];
    return joinMixed([
      [F(list.map((p) => (this.cabOf(this.draft[row][p.i]!.cab) ? this.n(p.w) : `(${this.n(p.w)})`)).join(' + '))],
      mix`왼쪽 끝에 ${F(this.n(a.x - from))}`,
      mix`오른쪽 끝에 ${F(this.len(to - b.x - b.w))}`,
    ]);
  }
  private answer(s: Record<Row, Solved>): HTMLElement[] {
    const { draft, notes } = this;
    const li = (m: Mixed): HTMLElement => h('li', {}, ...mixNodes(m));
    const out: HTMLElement[] = [];
    for (const row of ['low', 'high'] as const) {
      if (!draft[row].length) continue;
      const { plans, fail, plan, bad, veil } = s[row];
      out.push(h('h4', { class: 'nest-head' }, row === 'low' ? '아래 줄을 나눈 법' : '위 줄을 나눈 법'));
      if (draft.long.wide === null) { out.push(h('p', { class: 'cmp-status' }, '벽의 폭을 넣으세요.')); continue; }
      if (fail || bad.length || !plans.length) out.push(h('p', { class: 'cmp-status fit-sum fit-no', role: 'status' }, '들어가지 않습니다.'), h('ul', { class: 'nest-lots fit-shorts', ...SKIP }, ...bad.map(li), ...(fail ? [li(this.failText(row, fail))] : [])));
      if (!plans.length) continue;
      out.push(h('div', { class: 'run-ways', role: 'radiogroup', 'aria-label': row === 'low' ? '아래 줄을 나눈 법' : '위 줄을 나눈 법' }, ...plans.map((p) => {
        const x = h('input', { type: 'radio', name: `run-${row}`, 'data-run': `way-${row}-${p.way}` });
        [x.checked, x.disabled] = [p === plan, !!this.busy];
        x.addEventListener('change', () => { draft.way[row] = p.way; this.typed(); this.land(`way-${row}-${p.way}`); });
        return h('label', { class: 'prow opt' }, x, h('span', { class: 'name', ...SKIP }, ...mixNodes(mix`${F(uiText(WAYS[p.way]))}: ${put(this.planText(p, row))}`)));
      })));
      if (plan && (plan.bare.length || veil.length)) out.push(h('ul', { class: 'nest-lots fit-advice', ...SKIP }, ...plan.bare.map(([a, b]) => li(mix`왼쪽 벽에서 ${F(this.n(a))} ~ ${F(this.len(b))} 사이는 비어 있습니다`)), ...(veil.length ? [li(mix`창을 가립니다: ${put(this.who(row, veil))}`)] : [])));
    }
    if (notes.length) out.push(h('ul', { class: 'nest-lots fit-advice run-notes', ...SKIP }, ...notes.map(li)));
    return out;
  }
  /** 채운 벽의 정면도 */
  private lay(s: Record<Row, Solved>): Lay | null {
    const { draft } = this;
    const { long } = draft;
    if (long.wide === null || (!s.low.plan && !s.high.plan)) return null;
    const boxes = (['low', 'high'] as const).flatMap((row) => (s[row].plan?.list ?? []).map((p) => { const c = this.cabOf(draft[row][p.i]!.cab); const z = c ? this.baseOf(row, c) : 0; return { row, p, c, z, top: c ? z + this.tallOf(row, c) : 0 }; }));
    const high = boxes.reduce((m, b) => Math.max(m, b.top), long.tall ?? 0);
    const pen = new Pen([130, 90], [0, 0, long.wide, high]);
    const { out } = pen;
    pen.rect(out.light, 0, 0, long.wide, high);
    for (const t of draft.things) if (t.x !== null && t.w !== null) { const z = t.z ?? 0; const to = t.h === null ? high : z + t.h; pen.rect(out.light, t.x, z, t.x + t.w, to); if (t.kind === 'post') pen.line(out.light, [[t.x, z], [t.x + t.w, to]]); }
    const lowTop = boxes.reduce((m, b) => (b.row === 'low' && b.c && b.c.kind !== 'tall' ? Math.max(m, b.top) : m), 0);
    for (const { row, p, c, z, top } of boxes) {
      const [a, b] = [p.x, p.x + p.w];
      if (!c) { pen.rect(out.dash, a, 0, b, lowTop || 0.4 * high); continue; }
      pen.rect(out.dark, a, z, b, top);
      // 문이 열리는 쪽: 두 줄이 경첩 쪽에서 만난다
      const mid = (z + top) / 2;
      if (c.hand !== 'none') { const [on, off] = c.hand === 'left' ? [a, b] : [b, a]; pen.line(out.dash, [[off, z], [on, mid], [off, top]]); }
      pen.mark([(a + b) / 2, row === 'low' && c.kind !== 'tall' ? z + 0.3 * (top - z) : mid], { text: String(p.i + 1), on: true });
      pen.say([(a + b) / 2, row === 'low' ? 0 : top], this.n(p.w), [[0, row === 'low' ? -1 : 1], [0, row === 'low' ? 1 : -1]]);
    }
    for (const [a, b, z] of this.tops(s.low)) pen.rect(out.dash, a, z, b, z + long.topT!);
    return out;
  }
  private paint(pic: HTMLElement, s: Record<Row, Solved>): void {
    const lay = this.lay(s);
    pic.replaceChildren(...(lay ? [h('figure', { class: 'put-pic' }, h('figcaption', {}, uiText('채운 벽의 정면')), h('div', { 'aria-hidden': 'true', html: laySvg(lay) }))] : []));
  }
}
