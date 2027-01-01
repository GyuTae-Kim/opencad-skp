/**
 * 603차: 「판 부품」 탭의 「조립 설명서」(누를 때 받는 조각) — 가구마다 무엇부터 어느 쪽에서 붙이는지 단계마다의 그림과 글로 보이고, 차례를 고치고, 한 벌로 인쇄한다. 작업장(shopview.ts)도 단계마다 이것을 쓴다.
 * 전에는 재단과 가공까지만 종이가 있었고, 자른 부품을 어떻게 붙이는지는 3D를 돌려 보며 알아내야 했다.
 *
 * - 차례를 정하는 셈은 convert/assemble.ts, 그림은 steplay.ts. 여기서는 파일에서 읽은 것을 모아 적는다
 * - 단계마다 적는 것: 붙일 부품의 번호와 이름, 오는 쪽, 맞닿는 자리와 구멍(「맞닿는 판과 구멍 맞춤」이 읽은 것 그대로), 그 단계에서 다는 철물(「철물 목록」이 센 것).
 *   나사 · 목심 · 본드 가운데 무엇으로 붙이는지는 파일에 없으므로 짐작하지 않고, 적지 않는다고 말한다
 * - 607차: 미닫이와 접는 문은 본체를 세운 뒤에 단다. 어느 것이 그런 문인지는 만들기 전 점검과 같은 셈이고, 거기서 고른 여는 법을 따른다
 * - 이 차례가 맞다고 하지 않는다. 들어갈 길이 비어 있는지만 본 것이다. 사람이 옮기고 묶고 나눌 수 있고, 고친 차례에서도 길이 막혔으면 무엇이 막는지 말한다
 * - 고친 차례는 가구마다 이 브라우저에 기억한다(keep.ts). 부품이 하나라도 달라졌으면 쓰지 않고 그렇다고 적는다. 똑같은 가구에는 자리를 맞춰 같은 차례를 쓴다
 * - 633차: 「가구 속의 조명」에 넣은 조명과 전선도 단계에 적는다(threads.ts): 구멍을 낸 판이 모두 선 다음, 뒤판으로 막기 전의 단계다. 차례를 고치면 그 차례에서 다시 정한다
 * - 목록에 든 것은 숨기거나 떨어뜨려 놓아도 모형의 제자리로 그린다. 문서는 바꾸지 않는다
 * - 일의 양: 한 가구의 부품끼리의 짝과, 단계마다의 그림(steplay.ts). 탭의 그림은 화면에 가까워진 것만 조금씩 그리고, 같은 그림은 다시 셈하지 않는다
 */
import { assemble, type Group, hardAt, type Item, leavesOf, type Look, lookAt, reachable, type Ties, tiesOf } from '../convert/assemble';
import { frontsOf, lidded, sightFor, type Solid } from '../convert/clash';
import { facing, hull, wide, X, Y, Z } from '../convert/glide';
import { type Shape, shapeOf } from '../convert/hide';
import type { V3 } from '../convert/remesh';
import { actsOf, hangsOf } from '../convert/slides';
import { type Apart, boxOf, pace, pieceOf } from './apartmesh';
import type { SkpDoc } from './doc';
import { h } from './dom';
import type { EdgeView } from './edgeview';
import { printPages } from './exporter';
import { fileText as F, joinMixed, mix, type Mixed, nameText } from './filetext';
import { fmtCount, fmtNum } from './format';
import { type FurnView, type Kind, kindName, type Unit } from './furnview';
import { unitText } from './owners';
import type { GoodsView } from './goodsview';
import { mixNodes, mixText, uiText } from './i18n';
import { joinDetails } from './joinview';
import type { KeptSteps } from './keep';
import { partsPage } from './packview';
import { groupSection, hint } from './panel';
import { loadPaper, savePaper } from './paperstore';
import { noOf } from './partno';
import { MARGIN, PAPERS } from './printscale';
import type { PlateJoin, PlateList } from './protocol';
import { gather } from './sizeview';
import { turnOf } from './sizelay';
import { type Fig, figOf, figSvg, fromText, groupOf, type Leg, legsOf, offOf, placedAt, type Stand, standOf, startOf, treeOf, viewFor } from './steplay';
import { backsOf, type Frame3, holderOf, into, spansOf, type Threads, whenOf } from './threads';
import { mmPerSceneUnit, plainUnit } from './units';

export interface StepHost {
  /** 철물 목록(받지 못했으면 알리고 null) */
  goods(): Promise<GoodsView | null>;
  /** 부품 번호를 적은 종이를 인쇄했다 */
  out(): void;
  /** 차례가 달라졌다(작업장이 다시 그린다) */
  changed(): void;
  /** 633차: 「가구 속의 조명」의 조명과 전선. 단 것이 없으면 null */
  threads?(): Promise<Threads | null>;
}
/** 633차: 이 가구의 조명과 전선. need: 지나거나 달린 부품들(own의 몇째), backs: 뒤에서 막는 판들 */
interface Wired {
  from: Threads;
  lamps: { text: Mixed; on: number }[];
  wires: { text: Mixed; lamp: number; through: number[]; need: number[]; backs: number[] }[];
  /** 단계에 적지 못한 전선: 옆 장으로 넘어가는 것, 길을 셈하지 못한 것, 지나는 판을 찾지 못한 것 */
  across: Mixed[];
  lost: Mixed[];
}
/** 한 가구의 설명서 */
export interface Plan {
  unit: Unit | null;
  /** 붙일 것(부품)마다 aparts의 번호와 목록의 줄(목록에 없으면 −1) */
  own: number[];
  row: number[];
  /** 철물마다의 이름. ties와 shapes에서 부품 뒤에 온다 */
  hard: Mixed[];
  ties: Ties;
  shapes: Shape[];
  at: Stand;
  /** 지금 차례와 앱이 정한 차례 */
  top: Group;
  auto: Group;
  edited: boolean;
  /** 부품이 달라져 앞에 고친 차례를 쓰지 않았다 */
  stale: boolean;
  joins: { a: number; b: number; join: PlateJoin; mid: V3; ends: V3[] }[];
  /** 전체의 대각선(mm) */
  span: number;
  figs: Map<string, Promise<Fig | undefined>>;
  /** 633차: shapes의 0이 놓인 자리(장면의 좌표 × mm)와 이 가구의 조명 */
  zero: number[];
  wired: Wired | null;
}
/** 단계 하나에 적을 것 */
export interface Card {
  leg: Leg;
  look: Look;
  title: Mixed;
  /** 놓거나 붙일 것 */
  adds: Mixed[];
  from: Mixed;
  joins: Mixed[];
  hard: Mixed[];
  /** 633차: 이 단계의 앞이나 뒤에 달 조명과 끼울 전선 */
  wires: Mixed[];
  warns: Mixed[];
  /** 이 단계에서 처음 나오는 부품들(목록의 줄과 몇째) */
  pieces: [row: number, nth: number][];
}
const SKIP = { 'data-i18n-skip': '' };
const FAILED = '조립 차례를 정하지 못했습니다.';
/** 그림의 칸(mm): 종이의 두 줄 가운데 하나와, 다 된 모양 */
const [GAP, TALL, WHOLE] = [6, 82, 105];
const copy = (x: Group): Group => ({ steps: x.steps.map((l) => l.map((y) => (typeof y === 'number' ? y : copy(y)))) });
/** 이어진 손질을 되돌릴 수 있는 수 */
const UNDO = 50;

export class StepView {
  private list: PlateList | null = null;
  private turn = 0;
  private opened = false;
  private kinds: Kind[] | null = null;
  /** 보는 가구(kinds의 몇째) */
  private at = 0;
  private plans = new Map<number, Promise<Plan | null>>();
  private plan: Plan | null = null;
  private steps: { plan: Plan; top: Group; edited: boolean }[] = [];
  private paper: string;
  private busy = false;
  private failed = '';
  private said: Mixed = [];
  private body: HTMLElement | null = null;
  /** 단계의 그림을 화면에 가까워지면 그리게 */
  private watch: IntersectionObserver | null = null;

  constructor(
    private readonly host: StepHost,
    private readonly d: SkpDoc,
    private readonly furn: FurnView,
    private readonly edges: EdgeView,
  ) {
    this.paper = loadPaper(d.units);
  }

  set(list: PlateList | null): void {
    this.list = list;
    this.at = 0;
    this.clear();
  }
  private clear(): void {
    this.turn++;
    [this.kinds, this.plan, this.steps, this.busy, this.failed, this.said] = [null, null, [], false, '', []];
    this.plans.clear();
  }
  /** 가구를 나눈 것이나 철물에서 세는 것, 기억한 차례가 달라졌다 */
  regroup(): void {
    this.clear();
    if (this.opened) this.show();
  }
  open(): void {
    this.opened = true;
    this.show();
  }
  close(): void {
    this.opened = false;
    this.watch?.disconnect();
    this.turn++;
    this.busy = false;
  }

  // ───────────────────────── 셈 ─────────────────────────

  /** 똑같은 가구끼리. 나누지 않았으면 빈 목록 */
  private async sorts(alive: () => boolean): Promise<Kind[] | null> {
    if (!(await this.furn.ready()) || !alive()) return null;
    if (!this.kinds) {
      const { units } = this.furn;
      const got = units.length ? await pace(this.furn.kinds(units, this.all, false), alive) : { kinds: [] };
      if (!got) return null;
      this.kinds = got.kinds;
    }
    return this.kinds;
  }
  /** 숨긴 것과 상관없이 모두 */
  private get all(): Map<number, null> {
    const { meshes, lines } = this.d.scene;
    return new Map(Array.from({ length: meshes.length + lines.length }, (_, i) => [i, null]));
  }
  /** 그 가구의 설명서. 그사이 목록이 바뀌었으면 null */
  planOf(unit: Unit | null): Promise<Plan | null> {
    const key = unit?.no ?? 0;
    let job = this.plans.get(key);
    if (!job) this.plans.set(key, (job = this.make(unit)));
    return job.then(async (plan) => { if (plan) plan.wired = await this.wire(plan); return plan; });
  }
  /** 633차: 조명에 넣은 것이 달라졌다. 차례와 그림은 그대로다 */
  rewire(): void {
    if (this.opened && this.plan && !this.busy) this.show();
  }
  /** 이 가구를 지나는 조명과 전선을 부품에 놓는다 */
  private async wire(plan: Plan): Promise<Wired | null> {
    const all = await this.host.threads?.();
    if (!all) return null;
    const no = plan.unit?.no ?? 0;
    const frame: Frame3 = [plan.at.right, plan.at.front, [0, 0, 1]];
    const spans = spansOf(frame, plan.shapes.slice(0, plan.own.length).map((s) => s.tris));
    const local = (p: readonly number[]): V3 => into(frame, p.map((v, c) => v - plan.zero[c]!));
    const seat = (p: readonly number[]): number => holderOf(local(p), spans);
    const out: Wired = { from: all, lamps: [], wires: [], across: [], lost: [] };
    const at = new Map<number, number>();
    all.lamps.forEach((x, i) => { if (x.unit !== no) return; at.set(i, out.lamps.length); out.lamps.push({ text: x.text, on: seat(x.at) }); });
    for (const w of all.wires) {
      const spots = [...w.holes, ...w.ends];
      const mine = spots.filter((x) => x.unit === no);
      if (!mine.length) continue;
      if (w.stuck) { out.lost.push(w.text); continue; }
      if (mine.length < spots.length) { out.across.push(w.text); continue; }
      const need = spots.map((x) => seat(x.at));
      if (need.includes(-1)) { out.lost.push(w.text); continue; }
      out.wires.push({ text: w.text, lamp: at.get(w.lamp) ?? -1, through: [...new Set(need.slice(0, w.holes.length))], need: [...new Set(need)], backs: backsOf(w.path.map(local), spans) });
    }
    return out;
  }
  private async make(unit: Unit | null): Promise<Plan | null> {
    const { turn } = this;
    const alive = (): boolean => turn === this.turn;
    if (!(await this.sorts(alive)) || !this.list) return null;
    const goods = await this.host.goods();
    const counted = !!(await goods?.ready());
    if (!alive()) return null;
    return (await pace(this.build(unit, counted ? goods!.items() : []), alive)) ?? null;
  }
  private *build(unit: Unit | null, goods: readonly { name: Mixed; own: readonly number[] }[]): Generator<void, Plan> {
    const { d, furn } = this;
    const list = this.list!;
    const { aparts } = furn;
    const all = unit?.own ?? aparts.map((_, i) => i);
    const mine = new Set(all);
    const hard = goods.filter((x) => x.own.length && x.own.every((i) => mine.has(i)));
    const taken = new Set(hard.flatMap((x) => x.own));
    const own = all.filter((i) => !taken.has(i));
    const mm = mmPerSceneUnit(d.scene.units);
    const base = all.length ? boxOf(d, aparts[all[0]!]!).min : [0, 0, 0];
    const every = this.all;
    const shapes: Shape[] = [];
    const tris: Float64Array[] = [];
    for (const l of [...own.map((i) => [i]), ...hard.map((x) => [...x.own])]) {
      const some = l.map((i): Apart => aparts[i]!);
      const got = yield* gather(d, list, every, some);
      const by = boxOf(d, some[0]!).min.map((v, c) => (v - base[c]!) * mm);
      const move = (a: Float64Array): Float64Array => a.map((v, k) => v + by[k % 3]!);
      const bodies = got.bodies.map((b) => move(b.tris));
      shapes.push(yield* shapeOf(bodies, move(got.edges), move(got.silent)));
      tris.push(shapes.at(-1)!.tris);
    }
    const row = own.map((i) => aparts[i]!.row);
    const kind = (i: number): number => row[i]!;
    const ties = yield* tiesOf(tris.map((t, i) => ({ tris: t, path: i < own.length ? aparts[own[i]!]!.path : [] })), own.length);
    const side = yield* furn.facing(unit ?? { no: 0, name: [], own: all });
    const at = standOf(turnOf(all.map((i) => ({ row: aparts[i]!.row, tris: pieceOf(d, aparts[i]!, base).tris }))), side);
    ties.front = at.front;
    const auto = yield* assemble(ties, own.map((i) => aparts[i]!.path), kind, yield* this.hangs(tris, own, row, at));
    const index = new Map(own.map((i, k) => [`${aparts[i]!.row} ${aparts[i]!.nth}`, k]));
    const joins = (list.joins ?? []).flatMap((join): Plan['joins'] => {
      const [a, b] = [join.a, join.b].map(([r, nth]) => index.get(`${r} ${nth}`));
      if (a === undefined || b === undefined) return [];
      const p = (k: number): V3 => [0, 1, 2].map((c) => (join.at[3 * k + c]! - base[c]!) * mm) as V3;
      const half = (u: V3, v: V3): V3 => u.map((x, c) => (x + v[c]!) / 2) as V3;
      const [q0, q1, q2, q3] = [p(0), p(1), p(2), p(3)];
      const holes = join.pairs.map((x) => x.p.map((v, c) => (v - base[c]!) * mm) as V3);
      const long = (u: V3, v: V3): number => Math.hypot(...u.map((x, c) => x - v[c]!));
      // 구멍이 있으면 구멍끼리, 없으면 붙는 자리의 긴 쪽 양 끝에서 조금 안쪽
      const [e0, e1] = long(q0, q1) > long(q1, q2) ? [half(q0, q3), half(q1, q2)] : [half(q0, q1), half(q3, q2)];
      const mid = half(e0, e1);
      return [{ a, b, join, mid, ends: holes.length ? holes.filter((_, i) => holes.length < 5 || i % Math.ceil(holes.length / 4) === 0) : long(e0, e1) > 150 ? [e0, e1].map((e) => e.map((v, c) => v + 0.15 * (mid[c]! - v)) as V3) : [mid] }];
    });
    const boxes = ties.boxes[0]!;
    const span = Math.hypot(...[0, 1, 2].map((c) => boxes.reduce((m, b) => Math.max(m, b.hi[c]!), -Infinity) - boxes.reduce((m, b) => Math.min(m, b.lo[c]!), Infinity)));
    const plan: Plan = { unit, own, row, hard: hard.map((x) => x.name), ties, shapes, at, top: copy(auto), auto, edited: false, stale: false, joins, span: boxes.length ? span : 0, figs: new Map(), zero: base.map((v) => v * mm), wired: null };
    this.restore(plan);
    return plan;
  }

  /** 607차: 본체를 세운 뒤에 달 문들. 문을 알아보는 글은 점검(checkjob.ts modelOf)과 같다 */
  private *hangs(tris: readonly Float64Array[], own: readonly number[], row: readonly number[], at: Stand): Generator<void, ReturnType<typeof hangsOf>> {
    const { furn } = this;
    const solids = tris.map((t, i): Solid => ({ tris: t, board: i < own.length && row[i]! >= 0, hard: i >= own.length }));
    const ask = { own: own.map((_, i) => i), hard: tris.flatMap((_, i) => (i < own.length ? [] : [i])), paths: new Map(own.map((i, k) => [k, furn.aparts[i]!.path])), right: at.right, front: at.front };
    const sight = sightFor(solids, ask);
    const fronts = yield* frontsOf(sight, ask);
    const ways = new Map(furn.kept?.ways);
    const ids = fronts.leaves.map((x) => furn.idOf(own[x.own[0]!]!));
    const keys = new Map(fronts.leaves.map((x, k) => [x, ids.filter((id) => id === ids[k]).length > 1 ? `${ids[k]!}~${ids.slice(0, k).filter((id) => id === ids[k]).length}` : ids[k]!]));
    // 608차: 앞이 이 가구의 다른 판으로 막힌 것은 나중에 앞에서 달 수 없다: 눕혀 그린 장의 비켜 선 두 선반도 미닫이와 꼴이 같다
    // 635차: 맨 나중에 다는 것끼리만 빼고 본다. 눕혀 그린 장의 밑판은 여닫이로 읽히고, 여닫이와 서랍도 이것보다 먼저 붙는다
    // 637차: 상자보다 아주 큰 앞판은 그 서랍의 것이다(점검 · 경첩과 같게)
    const hangs = hangsOf(actsOf(lidded({ ask, sight, fronts }, (x) => !!ways.get(keys.get(x)!)).fronts, (x) => ways.get(keys.get(x)!) ?? ''));
    const later = new Set(hangs.flatMap((x) => x.leaves.flat()));
    const shut = (l: readonly number[]): boolean => { const box = hull(l.map((i) => sight.of(i))); return ask.own.some((i) => { const s = sight.of(i); return !later.has(i) && s.hi[Y] <= box.lo[Y] + 1 && facing(s, box) > 0.3 * wide(box, X) * wide(box, Z); }); };
    return hangs.filter((x) => !x.leaves.some(shut));
  }

  // ───────────────────────── 고친 차례 ─────────────────────────

  private get kept(): readonly KeptSteps[] {
    return this.furn.kept?.steps ?? [];
  }
  /** 이 가구나 똑같은 가구에서 고친 차례가 있으면 그것으로 */
  private restore(plan: Plan): void {
    const { furn, kept } = this;
    const no = plan.unit?.no ?? 0;
    const twins = this.kinds?.find((k) => k.some((u) => u.no === no))?.map((u) => u.no) ?? [no];
    const rec = kept.find((x) => x.no === no) ?? kept.find((x) => twins.includes(x.no));
    if (!rec) return;
    let top: Group | null = null;
    if (rec.no === no) {
      const at = new Map(plan.own.map((i, k) => [furn.idOf(i), k]));
      if (at.size === plan.own.length) top = groupOf(rec.tree, (i) => at.get(rec.ids[i]!) ?? -1, plan.own.length);
    } else top = this.fromTwin(plan, rec);
    if (top) [plan.top, plan.edited] = [top, true];
    else plan.stale = true;
  }
  /** 똑같은 다른 가구에서 고친 차례: 가구의 오른쪽 · 앞 · 위로 잰 자리가 같은 부품끼리 */
  private fromTwin(plan: Plan, rec: KeptSteps): Group | null {
    const { furn, d } = this;
    const unit = furn.units.find((u) => u.no === rec.no);
    if (!unit) return null;
    const mm = mmPerSceneUnit(d.scene.units);
    const spots = (own: readonly number[], at: Stand): number[][] => {
      const l = own.map((i) => { const { min, max } = boxOf(d, furn.aparts[i]!); const c = min.map((v, k) => ((v + max[k]!) / 2) * mm); return [at.right, at.front, [0, 0, 1]].map((a) => c[0]! * a[0]! + c[1]! * a[1]! + c[2]! * a[2]!); });
      const low = [0, 1, 2].map((c) => l.reduce((m, p) => Math.min(m, p[c]!), Infinity));
      return l.map((p) => p.map((v, c) => v - low[c]!));
    };
    const at = new Map(unit.own.map((i) => [furn.idOf(i), i]));
    const theirs = rec.ids.map((id) => at.get(id) ?? -1);
    if (theirs.includes(-1) || theirs.length !== plan.own.length) return null;
    const box = boxOf(d, furn.aparts[theirs[0]!]!).min;
    const [p, q] = [spots(theirs, standOf(turnOf(unit.own.map((i) => ({ row: furn.aparts[i]!.row, tris: pieceOf(d, furn.aparts[i]!, box).tris }))), furn.sideOf(unit))), spots(plan.own, plan.at)];
    const free = new Set(plan.own.keys());
    const to = theirs.map((i, k) => {
      for (const j of free) if (furn.aparts[i]!.row === plan.row[j] && p[k]!.every((v, c) => Math.abs(v - q[j]![c]!) < 1)) return free.delete(j), j;
      return -1;
    });
    return groupOf(rec.tree, (i) => to[i] ?? -1, plan.own.length);
  }
  private save(plan: Plan): void {
    const no = plan.unit?.no ?? 0;
    const twins = this.kinds?.find((k) => k.some((u) => u.no === no))?.map((u) => u.no) ?? [no];
    const rest = this.kept.filter((x) => !twins.includes(x.no));
    const steps = [...rest, ...(plan.edited ? [{ no, ids: plan.own.map((i) => this.furn.idOf(i)), tree: treeOf(plan.top) }] : [])];
    // 차례는 가구 번호로 적는다: 고친 파일에서 번호가 밀리지 않게
    this.furn.pin();
    void this.furn.remember(() => ({ steps: steps.length ? steps : undefined }));
    // 똑같은 다른 가구의 것은 다음에 다시 짓는다
    for (const k of twins) if (k !== no) this.plans.delete(k);
    this.host.changed();
  }
  /** 차례를 고친다. said: 한 일 */
  private edit(change: (steps: Item[][], at: number) => number, leg: Leg, said: Mixed): void {
    const { plan } = this;
    if (!plan) return;
    this.steps = [...this.steps.slice(1 - UNDO), { plan, top: copy(plan.top), edited: plan.edited }];
    const at = change(leg.group.steps, leg.at);
    [plan.edited, plan.stale] = [true, false];
    this.save(plan);
    this.said = said;
    this.draw({ group: leg.group, at });
  }
  private back(top: Group, edited: boolean, said: Mixed): void {
    const { plan } = this;
    if (!plan) return;
    [plan.top, plan.edited, plan.stale] = [top, edited, false];
    this.save(plan);
    this.said = said;
    this.draw();
  }

  // ───────────────────────── 글 ─────────────────────────

  private no(plan: Plan, i: number): string {
    const r = plan.row[i]!;
    return r < 0 ? '' : String(noOf(this.list!.rows, r));
  }
  /** 「2번 밑판 × 2」 */
  private adds(plan: Plan, items: readonly Item[], letters: ReadonlyMap<Group, string>): Mixed[] {
    const rows = new Map<number, number>();
    const called = new Map<number, Set<string>>();
    const packs = new Map<string, number>();
    let loose = 0;
    for (const x of items) {
      if (typeof x !== 'number') packs.set(letters.get(x)!, (packs.get(letters.get(x)!) ?? 0) + 1);
      else if (plan.row[x]! < 0) loose++;
      else {
        // 한 줄에 이름이 여럿이어도(서랍의 앞과 뒤) 이번에 붙이는 것의 이름만
        const [r, row] = [plan.row[x]!, this.list!.rows[plan.row[x]!]!];
        rows.set(r, (rows.get(r) ?? 0) + 1);
        called.set(r, (called.get(r) ?? new Set()).add(row.names[row.who?.[this.furn.aparts[plan.own[x]!]!.nth] ?? 0]!));
      }
    }
    const times = (n: number): string => (n > 1 ? ` × ${fmtCount(n)}` : '');
    return [
      ...[...rows].map(([r, n]) => mix`${F(mixText([`${noOf(this.list!.rows, r)}번`]))} ${F([...called.get(r)!].map((x) => mixText([nameText(x)])).join(', '))}${times(n)}`),
      ...[...packs].map(([name, n]) => mix`${F(mixText([`따로 맞춘 묶음 ${name}`]))}${times(n)}`),
      ...(loose ? [mix`${F(uiText('번호 없는 것'))}${times(loose)}`] : []),
    ];
  }
  /** 단계마다의 카드 */
  cards(plan: Plan): Card[] {
    const { ties, row } = plan;
    const list = this.list!;
    const { legs, letters } = legsOf(ties, plan.top, (i) => row[i]!);
    const homes = hardAt(ties, plan.top);
    const { per, name: unit } = plainUnit(this.d.units);
    const digits = 1 + Math.ceil(Math.log10(per));
    const [n, fine] = [0, 1].map((k) => (mm: number): string => fmtNum(mm / per, digits + k)) as [(mm: number) => string, (mm: number) => string];
    const seen = new Set<number>();
    const say = (l: readonly number[]): string => [...new Set(l.map((i) => this.no(plan, i) || uiText('번호 없는 것')))].join(', ');
    const threads = this.threaded(plan, legs, say);
    return legs.map((leg, nth): Card => {
      const items = leg.group.steps[leg.at] ?? [];
      const start = startOf(leg);
      const placed = placedAt(leg);
      const look = lookAt(ties, items, placed);
      const who = new Map([...start, ...items].flatMap((x, k) => leavesOf([x]).map((i) => [i, k + 1] as const)));
      const there = new Set(placed);
      // 이 단계에서 만나는 짝: 앞에 놓인 것과, 함께 붙이는 다른 것
      const meets = plan.joins.filter(({ a, b }) => (who.has(a) && who.has(b) ? who.get(a) !== who.get(b) : (who.has(a) && there.has(b)) || (who.has(b) && there.has(a))));
      const lines = new Map<string, number>();
      for (const { a, b, join } of meets) {
        const text = mixText(mix`${F(this.no(plan, a))} – ${F(this.no(plan, b))}: ${F(joinDetails(list, { join, look: false }, n, fine, unit, this.edges.chosen).map((m) => mixText(m)).join(' · '))}`);
        lines.set(text, (lines.get(text) ?? 0) + 1);
      }
      const fresh = leavesOf([...start, ...items]);
      const bites = [...new Set(fresh.flatMap((i) => ties.next[i]!.flatMap((x) => (x.bite && x.j < ties.parts && (there.has(x.j) || (who.has(x.j) && x.j > i && who.get(x.j) !== who.get(i))) ? [[i, x.j].map((v) => this.no(plan, v) || uiText('번호 없는 것')).join(' – ')] : []))))];
      const told = new Set(meets.flatMap(({ a, b }) => [`${a} ${b}`, `${b} ${a}`]));
      const nearby = leg.at ? leavesOf(items).flatMap((i) => ties.next[i]!.filter((x) => x.touch && x.j < ties.parts && there.has(x.j) && !told.has(`${i} ${x.j}`)).map((x) => x.j)) : [];
      const tally = new Map<string, number>();
      homes.forEach((home, k) => {
        if (home?.group !== leg.group || !(home.step === leg.at || (start.length && !home.step))) return;
        // 옷봉처럼 이 단계의 부품까지 붙이면 넣을 길이 없는 것
        const h = ties.parts + k;
        const early = !!leg.at && !reachable(ties, h, [...placed, ...leavesOf(items)]) && reachable(ties, h, placed);
        const name = mixText(early ? mix`${F(mixText(plan.hard[k]!))}(이 단계의 부품을 붙이기 전에 넣기)` : plan.hard[k]!);
        tally.set(name, (tally.get(name) ?? 0) + 1);
      });
      const times = (m: Map<string, number>): Mixed[] => [...m].map(([text, k]) => mix`${F(text)}${k > 1 ? ` × ${fmtCount(k)}` : ''}`);
      const ways = [...new Set(look.ways.map((w) => fromText(plan.at, w.dir)))];
      const pieces = fresh.filter((i) => row[i]! >= 0 && !seen.has(i)).map((i): [number, number] => [row[i]!, this.furn.aparts[plan.own[i]!]!.nth]);
      for (const i of fresh) seen.add(i);
      return {
        leg,
        look,
        title: leg.pack ? mix`묶음 ${F(leg.pack)}의 ${F(leg.id.split('-')[1]!)}단계` : mix`${F(leg.id)}단계`,
        adds: [...this.adds(plan, start, letters).map((m): Mixed => mix`처음 놓을 것: ${F(mixText(m))}`), ...this.adds(plan, items, letters).map((m): Mixed => (leg.at ? mix`붙일 것: ${F(mixText(m))}` : mix`놓을 것: ${F(mixText(m))}`))],
        from: leg.at ? joinMixed(ways.map((w) => [w])) : [],
        joins: [
          ...(look.hang ? [['본체를 세운 뒤에 답니다. 레일에 걸거나 들어 올려 끼우는 길은 보지 않았습니다.']] : []),
          ...times(lines),
          ...(nearby.length ? [mix`닿지만 붙는 꼴을 읽지 못한 부품: ${F(say(nearby))}`] : []),
          ...(leg.at && !lines.size && !nearby.length && !look.hang ? [['닿는 부품이 없습니다. 모형에서 떨어져 있습니다.']] : []),
        ],
        hard: times(tally).map((m): Mixed => mix`철물: ${F(mixText(m))}`),
        wires: threads.get(nth) ?? [],
        warns: [
          ...(look.walls.length ? [mix`들어갈 길이 막혀 있습니다. 막는 부품: ${F(say(look.walls))}`] : []),
          ...(!leg.at && items.length > 1 ? [['서로 물려 있어 하나씩 곧게 넣을 차례를 정하지 못했습니다. 기울이거나 돌려 넣는 것은 보지 않습니다.']] : look.together ? [['서로 물려 있어 한꺼번에 맞춥니다.']] : []),
          ...(bites.length ? [mix`모형에서 서로 파고든 부품: ${F(bites.join(', '))}`] : []),
          ...(look.hard.length ? [mix`먼저 단 철물에 걸립니다: ${F([...new Set(look.hard.map((k) => mixText(plan.hard[k - ties.parts]!)))].join(', '))}`] : []),
        ],
        pieces,
      };
    });
  }

  /** 633차: 단계(legs의 몇째)마다 달 조명과 끼울 전선의 글 */
  private threaded(plan: Plan, legs: readonly Leg[], say: (l: readonly number[]) => string): Map<number, Mixed[]> {
    const out = new Map<number, Mixed[]>();
    const { wired } = plan;
    if (!wired) return out;
    const stages = legs.map((leg) => ({ before: new Set(placedAt(leg)), now: new Set(leavesOf([...startOf(leg), ...(leg.group.steps[leg.at] ?? [])])) }));
    const put = (k: number, m: Mixed): void => { out.set(k, [...(out.get(k) ?? []), m]); };
    const lit = new Set<number>();
    const hang = (i: number, k: number): void => { const x = wired.lamps[i]; if (!x || lit.has(i)) return; lit.add(i); put(k, mix`조명 달기: ${F(mixText(x.text))}${x.on < 0 ? '' : F(` · ${mixText([`${say([x.on])}번`])}`)}`); };
    for (const w of wired.wires) {
      const when = whenOf(stages, w.need, w.backs);
      if (!when) { put(legs.length - 1, mix`모두 붙인 다음 전선 끼우기: ${F(mixText(w.text))}`); continue; }
      hang(w.lamp, when.at);
      const line = mixText(joinMixed([w.text, ...(w.through.length ? [mix`구멍을 지나는 판 ${F(say(w.through))}`] : [])]));
      put(when.at, when.how === 'before' ? mix`이 단계의 판으로 막기 전에 전선 끼우기: ${F(line)}` : when.how === 'front' ? mix`뒤를 막은 판이 이미 있으니 이 단계 다음에 앞에서 전선 끼우기: ${F(line)}` : mix`이 단계 다음에 전선 끼우기: ${F(line)}`);
    }
    // 전선이 단계에 없는 조명은 그 판이 놓인 단계에
    wired.lamps.forEach((x, i) => { const k = stages.findIndex((s) => x.on >= 0 && (s.now.has(x.on) || s.before.has(x.on))); hang(i, k < 0 ? legs.length - 1 : k); });
    return out;
  }
  /** 633차: 단계에 적지 않은 것의 말. kind: 이 설명서로 만드는 똑같은 가구들 */
  notes(plan: Plan, kind: Kind | null): Mixed[] {
    const { wired } = plan;
    if (!wired) return [];
    const { from, across, lost, lamps, wires } = wired;
    if (!lamps.length && !wires.length && !across.length && !lost.length && !from.lacks) return [];
    return [
      ...across.map((m): Mixed => mix`옆 장으로 이어지는 전선은 장을 나란히 세운 다음 앞에서 끼웁니다: ${F(mixText(m))}`),
      ...lost.map((m): Mixed => mix`어느 단계에서 끼울지 정하지 못한 전선: ${F(mixText(m))}`),
      ...(from.lacks ? [['「가구 속의 조명」에 빈 값이 있어 적지 못한 조명이나 전선이 있을 수 있습니다.'] as Mixed] : []),
      ...(from.bad ? [['「가구 속의 조명」에 부딪히거나 모자란 것이 있습니다. 먼저 고치세요.'] as Mixed] : []),
      ...(from.uncut && (lamps.length || wires.length) ? [['이 부품들에는 조명의 홈과 전선 구멍이 아직 없습니다. 「가구 속의 조명」에서 홈과 구멍을 낸 가구의 설명서를 쓰세요.'] as Mixed] : []),
      ...(kind && kind.length > 1 && (lamps.length || wires.length || across.length) ? [mix`조명과 전선은 이 가운데 ${F(unitText(plan.unit!))}의 것입니다. 다른 것은 「가구 속의 조명」에서 확인하세요.`] : []),
    ];
  }

  // ───────────────────────── 그림 ─────────────────────────

  private readonly turning = (): (() => boolean) => {
    const { turn } = this;
    return () => turn === this.turn;
  };
  /** 단계 하나의 그림. room: 칸(mm) */
  fig(plan: Plan, { leg, look }: Card, room: readonly [number, number]): Promise<Fig | undefined> {
    const items = leg.group.steps[leg.at] ?? [];
    const start = startOf(leg);
    const placed = placedAt(leg);
    const homes = hardAt(plan.ties, plan.top);
    const space = Math.min(260, Math.max(30, 0.09 * plan.span));
    const dark = items.map((x, k) => ({ x, own: leavesOf([x]), by: leg.at ? offOf(look.ways[k]!, space) : ([0, 0, 0] as V3) }));
    const inside = new Map<Group, Set<number>>();
    const holds = (g: Group): Set<number> => { let s = inside.get(g); if (!s) inside.set(g, (s = new Set(leavesOf(g.steps.flat())))); return s; };
    const light = [...placed];
    // 철물: 앞 단계에서 단 것은 옅게, 이번에 다는 것은 붙일 것과 함께
    homes.forEach((home, k) => {
      const i = plan.ties.parts + k;
      if (!home) return;
      const [mine] = plan.ties.holds[k]!;
      if (home.group === leg.group ? home.step < leg.at && !(start.length && !home.step) : plan.ties.holds[k]!.every((j) => placed.includes(j))) light.push(i);
      else if (home.group === leg.group && (home.step === leg.at || (start.length && !home.step))) {
        const to = dark.find((x) => plan.ties.holds[k]!.some((j) => x.own.includes(j)));
        if (to) to.own.push(i);
        else light.push(i);
      } else {
        const to = dark.find((x) => typeof x.x !== 'number' && holds(x.x).has(mine!));
        if (to) to.own.push(i);
      }
    });
    const parts = (l: readonly number[]): number[] => l.filter((i) => i < plan.ties.parts);
    const { letters } = legsOf(plan.ties, plan.top, (i) => plan.row[i]!);
    const words = [
      ...dark.flatMap(({ x, own }) => (typeof x === 'number' ? [{ own: [x], text: this.no(plan, x), on: true }] : [{ own: parts(own), text: letters.get(x)!, on: true }])),
      ...start.flatMap((x) => (typeof x === 'number' ? [{ own: [x], text: this.no(plan, x), on: true }] : [])),
    ];
    const near = new Set<number>();
    const ties: { p: V3; by: V3 }[] = [];
    for (const { a, b, ends } of plan.joins) {
      const [p, q] = [a, b].map((i) => dark.find((x) => x.own.includes(i)));
      if (!p === !q || !(p ? placed.includes(b) : placed.includes(a))) continue;
      near.add(p ? b : a);
      for (const e of ends) ties.push({ p: e, by: (p ?? q)!.by });
    }
    // 붙는 자리를 읽지 못한 것은 가운데에서 제자리까지
    if (!ties.length && leg.at) for (const { own, by } of dark) {
      const l = own.map((i) => plan.ties.boxes[0]![i]!);
      const f = [0, 1, 2].map((k) => plan.ties.dirs[2 * k]!);
      const mid = [0, 1, 2].map((c) => (l.reduce((m, x) => Math.min(m, x.lo[c]!), Infinity) + l.reduce((m, x) => Math.max(m, x.hi[c]!), -Infinity)) / 2);
      ties.push({ p: [0, 1, 2].map((c) => f.reduce((s, d, k) => s + mid[k]! * d[c]!, 0)) as V3, by });
    }
    const firsts = new Set(leavesOf(start));
    for (const i of near) if (!firsts.has(i) && this.no(plan, i)) words.push({ own: [i], text: this.no(plan, i), on: false });
    const { frame } = viewFor(plan.at, leg.at ? look.ways.map((w) => w.dir) : []);
    const key = JSON.stringify([light, dark.map((x) => [x.own, x.by.map((v) => Math.round(v))]), words, room]);
    let job = plan.figs.get(key);
    if (!job) plan.figs.set(key, (job = pace(figOf({ shapes: plan.shapes, light, dark: dark.map(({ own, by }) => ({ own, by })), frame, room, words: words.filter((w) => w.text), ties }), this.turning())));
    return job;
  }
  svg(fig: Fig): string {
    return figSvg(fig);
  }
  /** 다 된 모양 */
  private whole(plan: Plan, room: readonly [number, number]): Promise<Fig | undefined> {
    const { frame } = viewFor(plan.at, []);
    const words = plan.own.flatMap((_, i) => (this.no(plan, i) ? [{ own: [i], text: this.no(plan, i), on: false }] : []));
    return pace(figOf({ shapes: plan.shapes, light: [], dark: [{ own: plan.shapes.map((_, i) => i), by: [0, 0, 0] }], frame, room, words, ties: [] }), this.turning());
  }
  /** 어디에서 본 그림인가(늘 보는 데면 빈 글) */
  viewName(plan: Plan, { leg, look }: Card): string {
    return viewFor(plan.at, leg.at ? look.ways.map((w) => w.dir) : []).name;
  }
  /** 카드의 글 */
  texts(plan: Plan, card: Card): HTMLElement[] {
    const view = this.viewName(plan, card);
    const p = (m: Mixed, cls = ''): HTMLElement => h('p', cls ? { class: cls } : {}, ...mixNodes(m));
    return [
      ...card.adds.map((m) => p(m, 'step-add')),
      ...(card.from.length || view ? [p(joinMixed([...(card.from.length ? [card.from] : []), ...(view ? [[view]] : [])]), 'step-way')] : []),
      ...card.warns.map((m) => p(m, 'step-warn')),
      ...card.wires.map((m) => p(m, 'step-wire')),
      ...(card.joins.length || card.hard.length ? [h('ul', {}, ...[...card.joins, ...card.hard].map((m) => h('li', {}, ...mixNodes(m))))] : []),
    ];
  }

  // ───────────────────────── 화면 ─────────────────────────

  private show(): void {
    const turn = ++this.turn;
    const alive = (): boolean => turn === this.turn;
    [this.busy, this.failed, this.plan] = [true, '', null];
    this.draw();
    (async () => {
      const kinds = await this.sorts(alive);
      if (!kinds) return;
      this.at = Math.min(this.at, Math.max(0, kinds.length - 1));
      const plan = await this.planOf(kinds[this.at]?.[0] ?? null);
      if (!alive()) return;
      [this.busy, this.plan] = [false, plan];
      if (!plan) this.failed = FAILED;
      this.draw();
    })().catch((e: unknown) => {
      console.error(e);
      if (!alive()) return;
      this.plans.clear();
      [this.busy, this.failed] = [false, FAILED];
      this.draw();
    });
  }
  /** 상태와 단계를 다시 그린다. focus: 그 단계의 단추로 초점을 */
  private draw(focus?: { group: Group; at: number }): void {
    const { body, plan } = this;
    if (!body) return;
    const error = body.querySelector<HTMLElement>('.nest-error')!;
    error.hidden = !this.failed;
    error.textContent = this.failed;
    const which = body.querySelector<HTMLSelectElement>('[data-step="unit"]')!;
    const options = (this.kinds ?? []).map((k, i): [string, string] => [String(i), mixText(kindName(k))]);
    if (options.length !== which.length || options.some(([, s], i) => which.options[i]!.text !== s)) which.replaceChildren(...options.map(([value, s]) => h('option', { value }, s)));
    which.value = String(this.at);
    which.closest<HTMLElement>('.nest-field')!.hidden = !options.length;
    const cards = plan ? this.cards(plan) : [];
    const walls = cards.filter((c) => c.look.walls.length).length;
    const lost = plan ? hardAt(plan.ties, plan.top).filter((x) => !x).length : 0;
    const said: Mixed[] = this.busy ? [['조립 차례를 정하는 중…']] : plan ? [
      [`단계 ${fmtCount(cards.length)}개`],
      ...(this.said.length ? [this.said] : []),
      ...(walls ? [[`들어갈 길이 막힌 단계 ${fmtCount(walls)}개`]] : []),
      ...(plan.stale ? [['부품이 달라져 앞에 고친 차례를 쓰지 않았습니다.']] : []),
      ...(lost ? [[`어느 부품에 닿는지 찾지 못해 단계에 적지 않은 철물 ${fmtCount(lost)}개`]] : []),
      ...this.notes(plan, this.kinds?.[this.at] ?? null),
    ] : [];
    const status = body.querySelector<HTMLElement>('.step-said')!;
    const text = said.map(mixText).join('\n');
    if (status.dataset.told !== text) status.replaceChildren(...said.map((m) => h('p', { class: 'hint' }, ...mixNodes(m))));
    status.dataset.told = text;
    const off = (cls: string, on: boolean): void => { body.querySelector<HTMLButtonElement>(`.${cls}`)!.disabled = !on; };
    const had = document.activeElement;
    off('step-print', !!plan && cards.length > 0);
    off('step-all', !!plan && options.length > 1);
    off('step-undo', this.steps.some((x) => x.plan === plan));
    off('step-reset', !!plan?.edited);
    body.querySelector<HTMLElement>('.step-all')!.hidden = options.length < 2;
    // 마지막으로 되돌렸거나 처음 차례로 돌려 누른 단추를 쓸 수 없으면 곁의 단추로
    if (had instanceof HTMLButtonElement && had.disabled && body.contains(had)) ['.step-undo', '.step-reset', '.step-print'].map((q) => body.querySelector<HTMLButtonElement>(q)!).find((b) => !b.disabled)?.focus({ preventScroll: true });
    const ol = h('ol', { class: 'step-cards', ...SKIP });
    const jobs = new Map<Element, () => Promise<void>>();
    let go: HTMLElement | null = null;
    for (const card of cards) {
      const { leg } = card;
      const pic = h('div', { class: 'step-pic', 'aria-hidden': 'true' });
      jobs.set(pic, async () => {
        const fig = await this.fig(plan!, card, [92, TALL]);
        if (fig) pic.innerHTML = figSvg(fig);
      });
      const li = h('li', { class: 'step-card' }, h('h4', {}, ...mixNodes(joinMixed([card.title, ...(leg.twins > 1 ? [[`똑같은 묶음 ${fmtCount(leg.twins)}개`]] : [])]))), pic, ...this.texts(plan!, card), this.acts(card));
      if (focus?.group === leg.group && focus.at === leg.at) go = li;
      ol.append(li);
    }
    body.querySelector('.step-cards')!.replaceWith(ol);
    if (go) (go as HTMLElement).querySelector<HTMLElement>('button:not([disabled])')?.focus({ preventScroll: true });
    if (go) (go as HTMLElement).scrollIntoView?.({ block: 'nearest' });
    this.paint(ol, jobs);
  }
  /** 화면에 가까워진 단계부터 차례로 그린다: 단계가 수백이면 그림을 모두 두는 것이 부품 수의 제곱이다 */
  private paint(ol: HTMLElement, jobs: Map<Element, () => Promise<void>>): void {
    const alive = this.turning();
    let line = Promise.resolve();
    const go = (el: Element): void => {
      const job = jobs.get(el);
      jobs.delete(el);
      if (job) line = line.then(() => (alive() && ol.isConnected ? job() : undefined)).catch((e: unknown) => console.error(e));
    };
    this.watch?.disconnect();
    this.watch = null;
    if (typeof IntersectionObserver === 'undefined') return [...jobs.keys()].forEach(go);
    // 여백은 굴리는 칸(패널)을 기준으로 삼아야 먹는다. 탭에 붙은 뒤에 찾는다
    queueMicrotask(() => {
      if (!alive() || !ol.isConnected || !jobs.size) return;
      let root = ol.parentElement;
      while (root && !/auto|scroll/.test(getComputedStyle(root).overflowY)) root = root.parentElement;
      this.watch?.disconnect();
      this.watch = new IntersectionObserver((l) => l.forEach((x) => { if (x.isIntersecting) go(x.target); }), { root, rootMargin: '800px' });
      for (const el of jobs.keys()) this.watch.observe(el);
    });
  }
  /** 그 단계를 고치는 단추들 */
  private acts(card: Card): HTMLElement {
    const { leg } = card;
    const { steps } = leg.group;
    const name = mixText(card.title);
    const btn = (label: string, on: boolean, run: () => void): HTMLElement => {
      const b = h('button', { class: 'mini-btn', type: 'button', disabled: !on, 'aria-label': mixText(joinMixed([[F(name)], [label]])) }, uiText(label));
      b.addEventListener('click', run);
      return b;
    };
    const items = steps[leg.at]!;
    const swap = (by: 1 | -1) => (l: Item[][], at: number): number => {
      [l[at], l[at + by]] = [l[at + by]!, l[at]!];
      return Math.max(1, at + by);
    };
    const [lone] = items;
    return h('div', { class: 'file-acts step-acts', role: 'group', 'aria-label': mixText(mix`${F(name)}의 차례 고치기`) },
      btn('앞으로 옮기기', leg.at > 0, () => this.edit(swap(-1), leg, mix`앞으로 옮김: ${F(name)}`)),
      btn('뒤로 옮기기', leg.at > 0 && leg.at < steps.length - 1, () => this.edit(swap(1), leg, mix`뒤로 옮김: ${F(name)}`)),
      btn('앞 단계와 묶기', leg.at > 1, () => this.edit((l, at) => { l.splice(at - 1, 2, [...l[at - 1]!, ...l[at]!]); return at - 1; }, leg, mix`앞 단계와 묶음: ${F(name)}`)),
      btn('단계 나누기', leg.at > 0 && (items.length > 1 || typeof lone !== 'number'), () => this.edit((l, at) => {
        // 여럿이면 하나씩, 따로 맞춘 묶음 하나면 그 안의 차례대로
        l.splice(at, 1, ...(items.length > 1 ? items.map((x) => [x]) : (lone as Group).steps));
        return at;
      }, leg, mix`단계를 나눔: ${F(name)}`)),
    );
  }

  render(host: HTMLElement): void {
    if (!this.list) return;
    const which = h('select', { class: 'nest-input', 'data-step': 'unit', ...SKIP });
    which.addEventListener('change', () => {
      this.at = Number(which.value);
      this.said = [];
      this.show();
    });
    const paper = h('select', { class: 'nest-input', 'data-step': 'paper' }, ...Object.entries(PAPERS).map(([value, [, , name]]) => h('option', { value }, name)));
    paper.value = this.paper;
    paper.addEventListener('change', () => savePaper(this.d.units, (this.paper = paper.value)));
    const btn = (cls: string, label: string, run: () => void): HTMLElement => {
      const b = h('button', { class: `mini-btn ${cls}`, type: 'button' }, label);
      b.addEventListener('click', run);
      return b;
    };
    this.body = h(
      'div',
      { class: 'nest steps' },
      hint('무엇부터 어느 쪽에서 붙이는지 단계마다 그려 보입니다. 이미 붙인 것은 옅게, 이번에 붙일 것은 진하게 그리고, 번호는 부품 목록과 이름표의 것입니다.'),
      h('div', { class: 'nest-fields' }, h('label', { class: 'nest-field', hidden: true }, h('span', {}, '설명할 가구'), which), h('label', { class: 'nest-field' }, h('span', {}, '종이'), paper)),
      h('p', { class: 'nest-error', role: 'alert', hidden: true }),
      h('div', { class: 'step-said', role: 'status', ...SKIP }),
      h('div', { class: 'file-acts' }, btn('step-print', '인쇄', () => void this.print(false)), btn('step-all', '모든 가구 인쇄', () => void this.print(true)), btn('step-undo', '되돌리기', () => {
        const step = this.steps.pop();
        if (step) this.back(step.top, step.edited, ['되돌렸습니다']);
      }), btn('step-reset', '처음 차례로', () => {
        if (!this.plan) return;
        this.steps.push({ plan: this.plan, top: copy(this.plan.top), edited: this.plan.edited });
        this.back(copy(this.plan.auto), false, ['앱이 정한 차례로 돌렸습니다.']);
      })),
      hint('차례는 들어갈 길이 비어 있는지만 보고 정했습니다. 본드가 굳는 시간이나 조일 자리, 무게는 보지 않으니 붙이기 전에 확인하고, 다르면 단계를 옮기거나 묶거나 나누세요. 고친 차례는 이 브라우저에 기억합니다.'),
      hint('나사, 목심, 본드 가운데 무엇으로 붙이는지는 파일에 없어 적지 않습니다. 파일에 그려진 구멍과 철물만 적습니다. 철물은 「철물 목록」에서 세는 것이고, 거기서 끄면 부품처럼 차례에 넣습니다.'),
      h('ol', { class: 'step-cards', ...SKIP }),
    );
    host.append(groupSection('조립 설명서', this.body));
    this.draw();
  }

  // ───────────────────────── 종이 ─────────────────────────

  private async print(all: boolean): Promise<void> {
    const alive = this.turning();
    const kinds = this.kinds ?? [];
    const l: (Kind | null)[] = all ? kinds : [kinds[this.at] ?? null];
    try {
      const pages: HTMLElement[] = [];
      for (const kind of l) {
        const plan = await this.planOf(kind?.[0] ?? null);
        const page = plan && alive() ? await this.page(plan, kind) : null;
        if (!alive()) return;
        if (page) pages.push(page);
      }
      if (!pages.length) return;
      const [w, tall] = PAPERS[this.paper]!;
      printPages(h('div', { class: 'print-sheet print-steps', 'aria-hidden': 'true', ...SKIP, translate: 'no' }, h('style', {}, `@page{size:${w}mm ${tall}mm;margin:${MARGIN}mm}`), ...pages));
      this.host.out();
    } catch (e) {
      console.error(e);
      this.failed = '그림을 만들지 못했습니다';
      this.draw();
    }
  }
  /** 608차: 작업 묶음에 넣을 쪽들: 그 가구들(똑같은 것끼리)의 것, 고르지 않으면 모든 가구의 것. 만드는 동안 차례나 가구가 달라졌으면 처음부터 다시 */
  async pack(paper: string, alive: () => boolean, one?: Kind): Promise<HTMLElement[] | null> {
    for (;;) {
      const same = this.turning();
      const kinds = await this.sorts(() => alive() && same());
      const pages: HTMLElement[] = [];
      for (const kind of one ? [one] : kinds?.length ? kinds : [null]) {
        const plan = kinds && alive() && same() ? await this.planOf(kind?.[0] ?? null) : null;
        if (plan && alive() && same()) pages.push(h('div', { class: 'print-steps' }, await this.page(plan, kind, paper)));
      }
      if (!alive()) return null;
      if (same()) return pages;
    }
  }
  /** 가구 하나의 설명서: 다 된 모양과 부품 · 철물의 표, 그다음 단계마다 */
  async page(plan: Plan, kind: Kind | null, paper = this.paper): Promise<HTMLElement> {
    const [w] = PAPERS[paper]!;
    const wide = w - 2 * MARGIN;
    const half = (wide - GAP) / 2;
    const cards = this.cards(plan);
    const tally = <T extends string>(l2: readonly T[]): [T, number][] => [...l2.reduce((m, x) => m.set(x, (m.get(x) ?? 0) + 1), new Map<T, number>())];
    const counts = new Map(tally(plan.row.filter((r) => r >= 0).map(String)).map(([r, n]) => [Number(r), n]));
    const hard = tally(plan.hard.map((m) => mixText(m)));
    const loose = plan.row.filter((r) => r < 0).length;
    const apart = hardAt(plan.ties, plan.top).flatMap((x, k) => (x ? [] : [mixText(plan.hard[k]!)]));
    const all = await this.whole(plan, [wide, WHOLE]);
    const cells: HTMLElement[] = [];
    for (const card of cards) {
      const fig = await this.fig(plan, card, [half, TALL]);
      cells.push(h('div', { class: 'step-cell' }, h('h2', {}, ...mixNodes(joinMixed([card.title, ...(card.leg.twins > 1 ? [[`똑같은 묶음 ${fmtCount(card.leg.twins)}개`]] : [])]))), h('div', { class: 'step-fig', html: fig ? figSvg(fig) : '' }), ...this.texts(plan, card)));
    }
    const rows: HTMLElement[] = [];
    for (let k = 0; k < cells.length; k += 2) rows.push(h('div', { class: 'step-pair' }, ...cells.slice(k, k + 2)));
    const date = new Date().toLocaleDateString(document.documentElement.lang || undefined);
    const p = (m: Mixed): HTMLElement => h('p', {}, ...mixNodes(m));
    return h(
      'section',
      { class: 'step-doc' },
      h('p', { class: 'draw-doc' }, ...mixNodes([F(this.d.name)]), ` · ${date}`),
      h('h1', {}, ...mixNodes(joinMixed([['조립 설명서'], ...(kind ? [kindName(kind)] : [])]))),
      kind && kind.length > 1 ? p([`똑같은 가구 ${fmtCount(kind.length)}개를 이 설명서로 만듭니다. 부품의 개수는 하나에 드는 것입니다.`]) : null,
      h('div', { class: 'step-fig', html: all ? figSvg(all) : '' }),
      partsPage({ list: this.list!, units: this.d.units, edges: this.edges, count: (r) => counts.get(r) ?? 0, name: ['부품'], each: !!kind && kind.length > 1 }),
      loose ? p([`번호 없는 것 ${fmtCount(loose)}개: 부품 목록에 없고 모형에만 있습니다.`]) : null,
      hard.length ? h('div', { class: 'step-hard' }, h('h2', {}, uiText('철물')), h('ul', {}, ...hard.map(([text, n]) => h('li', {}, ...mixNodes(mix`${F(text)}${` × ${fmtCount(n)}`}`))))) : null,
      apart.length ? p(mix`어느 부품에 닿는지 찾지 못해 단계에 적지 않은 철물: ${F(apart.join(', '))}`) : null,
      p(['차례는 들어갈 길이 비어 있는지만 보고 정한 것입니다. 붙이기 전에 확인하세요. 무엇으로 붙이는지(나사 · 목심 · 본드)는 파일에 없어 적지 않았습니다.']),
      ...this.notes(plan, kind).map(p),
      ...rows,
    );
  }
}
