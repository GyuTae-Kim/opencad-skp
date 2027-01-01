/**
 * 627차: 「판 부품」 탭의 「상판을 나누고 잇기」(누를 때 받는 조각) — 원판보다 긴 상판과 ㄱ자 · ㄷ자 상판을 넣은 한도로 나누고, 이음마다 구멍과 받침까지의 거리, 토막마다의 크기와 무게, 원판의 수를 보인다. 나눈 토막으로 부품표 · 원판 배치 · 가공 도면 · 라우터 프로그램 · 견적을 낸다. 셈은 topjob.ts, 그림과 종이는 toppaper.ts, 기억은 topstore.ts, 나누는 것은 워커의 convert/sever.ts다.
 * 전에는 어디서 끊어 이을지를 도면에서 손으로 정하고, 모형을 고쳐 다시 열어야 토막이 재단표에 들어갔다.
 *
 * - 한도를 모두 지키는 나눔이 없으면 짐작한 자리를 보이지 않고 어느 한도 때문인지 말한다. 넣지 않은 한도는 보지 않았다고 말하고, 고치지 않은 처음 값은 앱이 정한 것이라고 적는다
 * - 사람이 이음을 옮기거나 더하면 그 자리로 다시 본다. 한도를 어긴 것도 그대로 두고 말한다: 정하는 것은 사람이다. 구멍을 지나가는 이음만은 나누지 않는다
 * - 628차: 벽에 맞추고 구멍을 낸 가구에서도 같은 이음을 쓴다. 기억은 처음 모형의 것 하나이고(keep), 앞 변의 끝이 벽에 맞춰 옮겨졌으면 지금의 끝에서 잰 자리를 보인다. 다른 고침과 이어서 하는 것은 platesview.ts다
 * - 이음을 붙이는 접착제와 철물은 말하지 않는다. 모형 파일은 고치지 않는다
 * - 일의 양: 상판마다 topjob.ts의 셈. 한도를 고칠 때마다 다시 한다
 */
import type { P2 } from '../convert/dxf';
import type { MeshFile } from '../convert/rules';
import type { V3 } from '../convert/remesh';
import { pace } from './apartmesh';
import { safeStorage } from './backdrop';
import { LastRun, type Model, modelFor } from './checkjob';
import type { SkpDoc } from './doc';
import { h } from './dom';
import { printPages } from './exporter';
import { fileText as F, joinMixed, mix, type Mixed, nameText } from './filetext';
import { baseName, fmtCount, fmtNum } from './format';
import type { FurnView } from './furnview';
import type { GoodsView } from './goodsview';
import { mixNodes, mixText, uiText } from './i18n';
import { loadHeavy } from './loadstore';
import { matMark } from './loadworld';
import { nestLength } from './neststore';
import { type Overlay, screenSegment, svgEl } from './overlay';
import { groupSection, hint } from './panel';
import { loadPaper } from './paperstore';
import { nameOf, num, save } from './partscsv';
import { put } from './platetext';
import { PAPERS } from './printscale';
import type { FitAsk, PlateList } from './protocol';
import { chordOf, findPlan, type Found, hullOf, judge, movedBy, type N, outsOf, type Plan, type Seam, type Shape, shapeOf, sorted, type Top, topRings, type Why } from './topjob';
import { topCsv, topPage, type TopSaid, type TopSheet, topStyle, topSvg } from './toppaper';
import { CORNERS, editTops, type Field, GRAINS, type KeptTop, loadTops, MOST, type TopBook } from './topstore';
import { plainUnit, usesDecimalComma } from './units';

export interface TopHost {
  goods(): Promise<GoodsView | null>;
  overlay(): Overlay | null;
  make(ask: FitAsk, step: (f: number) => void): Promise<MeshFile | { why: Mixed }>;
  open(file: MeshFile, name: string, key: string, ask: FitAsk): void;
  gather(file: MeshFile, name: string, key: string, ask: FitAsk): Promise<Mixed | null>;
  light(own: readonly number[]): void;
  track(format: 'csv'): void;
  /** 628차: 함께 고칠 것이 더 있으면 그것까지 차례로 짓는 일을 맡고 true */
  chain?(gather: boolean): boolean;
  /** 628차: 함께 고칠 것이 있을 때 이 절에 적을 말 */
  note?(): Mixed;
}
const SKIP = { 'data-i18n-skip': '' };
const MARK = 'tops';
/** 상판으로 볼 누운 판의 가장 짧은 길이와 폭, 받침으로 볼 선 판의 높이와 두께, 그 위 끝이 상판의 밑과 떨어져도 되는 만큼(mm) */
const [LONG, WIDE, TALL, THIN, UNDER] = [900, 250, 150, 60, 30];
/** 장 속에 든 판(밑판 · 선반): 위로 이만큼 넘게 솟은 선 판이 둘 넘게 닿고, 위의 이 거리 안에 그 판을 이만큼 넘게 덮은 누운 판이 있다. 저절로 나누지는 않고 고를 수는 있다 */
const [RISE, ROOF, COVER] = [100, 1000, 0.4];
/** 이음 아래가 비었다고 말할 거리(mm. 화면에 적는다) */
const BARE = 100;
const PROMISE = '토막을 두른 네모로, 원판을 끝에서 끝까지 잘라 앉히는 것으로 셉니다. 45°로 나눈 두 토막은 마주 대면 원판이 줄 때만 그렇게 앉힙니다. 넣은 값으로 본 것이고 이음이 버티는지는 보지 않습니다.';
const KEY = '위에서 본 모습이고 아래가 앞입니다. 굵은 선이 앞 변, 붉은 선이 이음(동그라미의 수, 곁은 앞 변의 왼쪽 끝에서 잰 거리), 점선이 밑에서 받치는 선 판, 흰 데가 구멍, 가운데의 수가 토막의 번호입니다.';
const SAYS: Readonly<Record<Why, string>> = {
  cross: '이음이 구멍이나 따낸 자리를 지나감', hole: '구멍이나 따낸 자리에 한도보다 가까움', end: '끝이나 귀, 다른 이음에 한도보다 가까움', near: '받침이 한도보다 멂', off: '받침에 한도보다 가까움',
  sheet: '넣은 원판에 들지 않음', long: '길이의 한도를 넘음', kg: '무게의 한도를 넘음', grain: '귀를 통째로 품어 한쪽 줄의 결이 어긋남', corner: '고른 법과 다른 귀의 이음', twice: '귀 하나에 이음이 둘',
};
const LIMITS: Readonly<Record<Why, string>> = {
  cross: '구멍', hole: '구멍까지의 거리', end: '끝 · 귀 · 다른 이음까지의 거리', near: '받침이 있어야 할 거리', off: '받침에서 떨어질 거리', sheet: '원판 크기', long: '한 토막의 길이', kg: '한 토막의 무게', grain: '결의 쪽', corner: '귀를 맞대는 법', twice: '귀',
};
const GRAIN: Readonly<Record<TopBook['grain'], string>> = { leg: '토막마다 줄의 길이를 따라', one: '모두 가장 긴 줄의 길이를 따라', any: '결을 보지 않음(돌려 앉힘)' };
const CORNER: Readonly<Record<TopBook['corner'], string>> = { both: '곧게나 45°, 이음이 적은 쪽', butt: '곧게', mitre: '45°' };
const HOW: Readonly<Record<'first' | 'last' | 'mitre', string>> = { first: '앞의 줄이 귀까지 곧게 지나감', last: '뒤의 줄이 귀까지 곧게 지나감', mitre: '45°로 맞댐' };
/** 칸의 이름과, 비웠을 때의 말. 비울 수 없는 칸은 0이다 */
const FIELDS = {
  trim: '원판의 네 변에서 다듬을 폭', kerf: '톱날의 폭', spare: '이음마다 더할 여유', hole: '이음에서 구멍 · 따낸 자리까지 적어도', end: '이음에서 끝 · 귀 · 다른 이음까지 적어도', near: '받침이 이 안에 있어야 함', off: '받침에서 적어도 떨어짐', long: '한 토막의 길이 한도',
} as const satisfies Partial<Record<Field, string>>;
type LongField = keyof typeof FIELDS;
const MUST: readonly LongField[] = ['trim', 'kerf', 'spare'];

/** 상판 하나 */
interface Board {
  k: number;
  id: string;
  row: number;
  name: Mixed;
  /** 이름의 글(파일의 것): 토막의 이름을 짓는다 */
  label: string;
  size: readonly number[];
  top: Top;
  shape: Shape | null;
  /** 윗면의 높이(셈의 좌표) */
  z: number;
  /** 장 속에 든 판이라 저절로 나누지 않는다 */
  inner: boolean;
  /** 앱이 찾은 것. 셈하기 전이면 null */
  found: Found | null;
  /** 628차: 줄마다 앞 변의 시작점이 처음 모형보다 밖으로 나간 만큼 */
  out: number[];
}

export class TopView {
  private list: PlateList | null = null;
  private turn = 0;
  private opened = false;
  private busy: '' | 'look' | 'plan' | 'make' = '';
  private failed: Mixed = [];
  private said: Mixed = [];
  private model: Model | null = null;
  private boards: Board[] = [];
  private kept_: KeptTop[] | null = null;
  private readonly bad = new Map<string, string>();
  private marks: SVGGElement | null = null;
  private folded = false;
  private body: HTMLElement | null = null;
  private live: { answer: HTMLElement; error: HTMLElement; said: HTMLElement } | null = null;

  constructor(private readonly host: TopHost, private readonly d: SkpDoc, private readonly furn: FurnView, private readonly keep: FurnView = furn) {}

  set(list: PlateList | null): void {
    this.list = list;
    this.clear();
    if (this.opened && list) void this.run();
  }
  private clear(): void {
    this.turn++;
    this.wipe();
    [this.model, this.boards, this.busy, this.failed, this.said, this.kept_] = [null, [], '', [], [], null];
    this.bad.clear();
  }
  /** 가구를 나눈 것이나 앞, 철물에서 세는 것이 달라졌다 */
  regroup(): void {
    this.clear();
    if (this.opened && this.list) void this.run();
  }
  /** 다른 화면에서 재질의 밀도를 고쳤다 */
  recheck(): void {
    if (this.opened && this.model && this.weigh()) void this.plan();
  }
  open(): void {
    this.opened = true;
    if (!this.model) void this.run();
    else this.recheck();
  }
  close(): void {
    this.opened = false;
    this.turn++;
    this.busy = '';
    this.wipe();
  }

  // ───────────────────────── 상판 찾기 ─────────────────────────

  private readonly last = new LastRun();
  private run(): Promise<void> {
    return this.last.begin(this.look());
  }
  private async look(): Promise<void> {
    const turn = ++this.turn;
    const alive = (): boolean => turn === this.turn;
    const { list, d, furn } = this;
    if (!list) return;
    this.busy = 'look';
    this.draw();
    try {
      if (!(await furn.ready())) throw new Error('가구를 나누지 못함');
      const goods = await this.host.goods();
      const counted = !!(await goods?.ready());
      if (!alive()) return;
      const model = await modelFor(d, list, furn, counted ? goods!.items() : [], alive);
      if (!alive() || !model) return;
      this.model = model;
      this.gather();
    } catch (e) {
      console.error(e);
      if (!alive()) return;
      [this.busy, this.failed] = ['', ['상판을 찾지 못했습니다.']];
      this.draw();
      return;
    }
    await this.plan();
  }
  /** 누운 판들과 그 밑에 선 판들. 여러 가구에 걸친 상판도 있으므로 가구를 따지지 않고 모형 전체에서 본다 */
  private gather(): void {
    const { model, list, furn } = this;
    const { solids, rooms } = model!;
    const boxes = solids.map(({ tris: t }) => { const b = [Infinity, Infinity, Infinity, -Infinity, -Infinity, -Infinity]; for (let k = 0; k < t.length; k++) { const c = k % 3; b[c] = Math.min(b[c]!, t[k]!); b[c + 3] = Math.max(b[c + 3]!, t[k]!); } return b as [number, number, number, number, number, number]; });
    const hulls = new Map<number, P2[]>();
    const hull = (k: number): P2[] => { let l = hulls.get(k); if (!l) { const t = solids[k]!.tris; const p: P2[] = []; for (let i = 0; i < t.length; i += 3) p.push([t[i]!, t[i + 1]!]); hulls.set(k, (l = hullOf(p))); } return l; };
    /** 선 얇은 판인가: 둘레의 변마다 직각으로 잰 폭 가운데 가장 좁은 것 */
    const upright = (j: number): boolean => { const l = hull(j); return l.reduce((m, p, e) => { const n = l[(e + 1) % l.length]!; const [x, y] = [n[0] - p[0], n[1] - p[1]]; const long = Math.hypot(x, y); return long < 1 ? m : Math.min(m, l.reduce((w, c) => Math.max(w, Math.abs((c[0] - p[0]) * y - (c[1] - p[1]) * x) / long), 0)); }, Infinity) <= THIN; };
    const ids = new Map<string, number>();
    this.boards = [];
    // 이름이 같은 것의 몇째는 처음 모형의 차례다
    const order = solids.flatMap((s, k) => { if (!s.board || rooms[k]) return []; const was = furn.before(model!.aparts[k]![0]!, model!.base); return [{ s, k, was, at: was?.at ?? 1e9 + k }]; }).sort((p, q) => p.at - q.at);
    for (const { s, k, was } of order) {
      const i = model!.aparts[k]![0]!;
      const { row, nth } = furn.aparts[i]!;
      const r = list!.rows[row]!;
      const own = furn.markOf(i);
      const twin = ids.get(own) ?? 0;
      ids.set(own, twin + 1);
      const b = boxes[k]!;
      if (r.bar || Math.abs(b[5] - b[2] - r.size[2]) > 0.2 || r.size[0] < LONG || r.size[1] < WIDE) continue;
      const rings = topRings(s.tris);
      if (!rings) continue;
      const posts = solids.flatMap((o, j) => {
        const q = boxes[j]!;
        if (j === k || rooms[j] || !o.board || q[5] < b[2] - UNDER || q[5] > b[2] + 1 || q[5] - q[2] < TALL || q[0] > b[3] || q[3] < b[0] || q[1] > b[4] || q[4] < b[1]) return [];
        return upright(j) ? [hull(j)] : [];
      });
      // 장 속의 판: 옆판들이 곁을 지나 위로 솟고 위에 다른 누운 판이 있다
      const over = (q: typeof b, by: number): boolean => q[0] < b[3] + by && q[3] > b[0] - by && q[1] < b[4] + by && q[4] > b[1] - by;
      const walls = solids.reduce((n, o, j) => { const q = boxes[j]!; return n + (j !== k && !rooms[j] && o.board && q[5] > b[5] + RISE && q[2] < b[5] + 2 && over(q, 2) && upright(j) ? 1 : 0); }, 0);
      const roof = walls > 1 && solids.some((o, j) => { const q = boxes[j]!; return j !== k && !rooms[j] && o.board && q[2] > b[5] + 2 && q[2] < b[5] + ROOF && q[5] - q[2] <= THIN && Math.max(0, Math.min(q[3], b[3]) - Math.max(q[0], b[0])) * Math.max(0, Math.min(q[4], b[4]) - Math.max(q[1], b[1])) > COVER * (b[3] - b[0]) * (b[4] - b[1]); });
      // 앞: 밑에 있는 가구의 앞이 보는 쪽(여럿이면 가장 많이 겹친 가구)
      const under = model!.units.map(({ ask }) => ({ front: ask.front, n: ask.own.reduce((n, j) => { const q = boxes[j]!; return n + (j === k ? 1e3 : q[0] < b[3] && q[3] > b[0] && q[1] < b[4] && q[4] > b[1] && q[2] < b[2] ? 1 : 0); }, 0) })).reduce<{ front: V3; n: number } | null>((m, x) => (x.n > (m?.n ?? 0) ? x : m), null);
      const top: Top = { ring: rings[0]!, holes: rings.slice(1), dense: null, posts };
      const face: P2 | null = under && [under.front[0], under.front[1]];
      const shape = shapeOf(top, face);
      const old = was && shape !== 'shape' ? shapeOf({ ring: topRings(was.tris)?.[0] ?? [] }, face) : null;
      const out = shape === 'shape' ? [] : outsOf(old === 'shape' ? null : old, shape);
      const file = r.names[r.who?.[nth] ?? 0] ?? '';
      this.boards.push({ k, id: twin ? `${own}~${twin}` : own, row, name: r.count > 1 ? mix`${put([nameText(file)])}${` [${fmtCount(nth + 1)}/${fmtCount(r.count)}]`}` : [nameText(file)], label: file || uiText('상판'), size: r.size, top, shape: shape === 'shape' ? null : shape, z: b[5], inner: roof, found: null, out });
    }
    this.boards.sort((p, q) => q.size[0]! - p.size[0]!);
    this.weigh();
  }
  /** 재질의 밀도를 상판마다 넣는다. 달라졌으면 true */
  private weigh(): boolean {
    const dense = loadHeavy(safeStorage());
    let moved = false;
    for (const b of this.boards) {
      const v = Number(dense.get(matMark(this.list!.rows[b.row]!.mats)));
      const next = v > 0 ? v * b.size[2]! * 1e-9 : null;
      if (next !== b.top.dense) moved = true;
      b.top.dense = next;
    }
    return moved;
  }
  private get book(): TopBook {
    return loadTops(safeStorage(), this.inch);
  }
  private plan(): Promise<void> {
    return this.last.begin(this.cut());
  }
  private async cut(): Promise<void> {
    const turn = ++this.turn;
    const alive = (): boolean => turn === this.turn;
    const rules = this.book;
    this.busy = 'plan';
    for (const b of this.boards) b.found = null;
    this.draw();
    try {
      for (const b of this.boards) {
        if (!b.shape || (b.inner && !this.own(b))) continue;
        const got = await pace(findPlan(b.top, b.shape, rules), alive);
        if (!alive() || !got) return;
        b.found = got;
      }
    } catch (e) {
      console.error(e);
      if (!alive()) return;
      this.failed = ['상판을 나누는 셈을 하지 못했습니다.'];
    }
    this.busy = '';
    this.draw();
  }

  // ───────────────────────── 고른 것 ─────────────────────────

  private get kept(): KeptTop[] {
    return (this.kept_ ??= structuredClone(this.keep.kept?.tops ?? []));
  }
  private own(b: Board): KeptTop | undefined {
    return this.kept.find((x) => x.id === b.id);
  }
  /** 화면에 카드로 보일 상판: 나눠야 하는 것과 사람이 고른 것. 장 속의 판은 고른 것만 */
  private get shown(): Board[] {
    return this.boards.filter((b) => this.own(b) || (!b.inner && (!b.shape || !b.found?.plan || b.found.plan.seams.length > 0)));
  }
  /** 지금의 나눔: 사람이 정한 이음이 있으면 그것, 없으면 앱이 찾은 것 */
  private now(b: Board): Plan | null {
    const seams = this.own(b)?.seams;
    return seams && b.shape ? judge(b.top, b.shape, this.book, movedBy(seams, b.out, 1)) : (b.found?.plan ?? null);
  }
  private edit(b: Board, at: string, change: (x: KeptTop) => void): void {
    let x = this.own(b);
    if (!x) this.kept.push((x = { id: b.id, seams: null, off: false }));
    change(x);
    if (x.seams) x.seams = sorted(x.seams);
    [this.said, this.failed] = [[], []];
    const l = structuredClone(this.kept);
    void this.keep.remember(() => ({ tops: l.length ? l : undefined }));
    this.wipe();
    if (!b.found) return;
    this.draw();
    this.land(at);
  }
  /** 저절로 나누지 않는 판을 고른다 */
  private adopt(b: Board): void {
    this.edit(b, 'other', () => {});
    void this.plan().then(() => this.land(`${this.shown.indexOf(b)}-add`));
  }
  private rule(field: Field, at: string, change: (b: TopBook) => void): void {
    editTops(safeStorage(), this.inch, field, change);
    [this.said, this.failed] = [[], []];
    this.wipe();
    void this.plan();
    this.land(at);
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
  private mass(kg: number): string {
    return this.inch ? `${fmtNum(kg / 0.45359237, 1)} lb` : `${fmtNum(kg, 1)} kg`;
  }
  private seamAt(b: Board, x: Seam): Mixed {
    const many = b.shape!.legs.length > 1;
    if ('at' in x) return b.shape!.corners.length > 1 ? mix`${F(uiText(`안쪽 귀 ${fmtCount(x.at + 1)}`))}: ${F(uiText(HOW[x.how]))}` : mix`${F(uiText('안쪽 귀'))}: ${F(uiText(HOW[x.how]))}`;
    const from: Mixed = [x.leg
      ? `안쪽 귀에서 ${this.len(x.s)}`
      : `앞 변의 왼쪽 끝에서 ${this.len(x.s)}`];
    return many ? mix`${F(uiText(`줄 ${fmtCount(x.leg + 1)}`))}, ${put(from)}` : from;
  }
  private whys(l: readonly Why[]): Mixed {
    return joinMixed(l.map((w) => [SAYS[w]]));
  }
  /** 이음마다: 자리, 잰 것, 살필 것 */
  private seamSaid(b: Board, plan: Plan): [Mixed, Mixed, Mixed][] {
    return plan.seams.map(({ seam, hole, post, why }) => {
      const bare = post === null || post > BARE;
      const under: Mixed = post === null ? ['아래에 받칠 선 판을 찾지 못함'] : [bare
        ? `아래가 비어 있음: 가장 가까운 선 판까지 ${this.len(post)}`
        : `아래의 선 판까지 ${this.len(post)}`];
      return [this.seamAt(b, seam), joinMixed([...(hole === null ? [] : [[`구멍이나 따낸 자리까지 ${this.len(hole)}`]]), under]), joinMixed([...(why.length ? [this.whys(why)] : []), ...(bare && !why.includes('near') ? [['이음 아래를 받칠 것을 따로 두세요']] : [])])];
    });
  }
  private pieceSaid(plan: Plan): [Mixed, Mixed, Mixed][] {
    return plan.pieces.map(({ size: [l, w], kg, why, holes }) => [mix`${F(`${this.n(l)} × ${this.len(w)}`)}${put(holes.length ? [`, 구멍 ${fmtCount(holes.length)}개`] : [])}`, kg === null ? ['무게를 모름: 재질의 밀도를 넣으세요'] : [F(this.mass(kg))], this.whys(why)]);
  }
  private sheetSaid(plan: Plan, rules: TopBook): Mixed[] {
    return (plan.sheets ?? []).map(({ of, own, mates = [] }) => { const s = rules.sheets[of]!; return joinMixed([mix`${F(`${this.n(s.l)} × ${this.len(s.w)}`)}: ${put([`나눈 토막 ${own.map((k) => fmtCount(k + 1)).join(', ')}`])}`, ...mates.map(([a, b]): Mixed => [`45° 끝을 마주 대어 앉힌 토막 ${fmtCount(a + 1)}, ${fmtCount(b + 1)}`])]); });
  }
  /** 이음과 원판의 수가 가장 적은지 */
  private claims(b: Board, plan: Plan): Mixed[] {
    const own = this.own(b)?.seams;
    const sheets = plan.sheets?.length;
    const count = sheets === undefined ? [['원판에 들지 않는 토막이 있어 원판의 수를 세지 못함'] as Mixed] : null;
    if (own) return [[`사람이 정한 이음 ${fmtCount(plan.seams.length)}개`], ...(count ?? [[`원판 ${fmtCount(sheets!)}장`] as Mixed])];
    const { least } = b.found!;
    const said = `원판 ${fmtCount(sheets ?? 0)}장`;
    return [
      ...(plan.seams.length ? [[`이음 ${fmtCount(plan.seams.length)}개: 넣은 한도를 지키는 나눔 가운데 가장 적음(줄을 곧게 가로지르는 이음과 귀마다 하나의 이음으로 봄)`] as Mixed] : [['나누지 않아도 원판에 듦'] as Mixed]),
      ...(count ?? [least === 'proved' ? mix`${F(uiText(said))}: ${F(uiText('더 적을 수 없음'))}` : least ? mix`${F(uiText(said))}: ${F(uiText(`${this.len(least)}마다 모두 대어 본 자리 가운데 가장 적음`))}` : mix`${F(uiText(said))}: ${F(uiText('자리를 모두 대어 보지 못해, 더 적은 나눔이 있을 수 있음'))}`]),
    ];
  }
  /** 넣지 않아 보지 않은 한도 */
  private blind(rules: TopBook, b: Board): Mixed[] {
    const l = (['hole', 'end', 'near', 'off', 'long', 'kg'] as const).filter((k) => rules[k] === null).map((k): Mixed => [F(uiText(LIMITS[k]))]);
    return [...(l.length ? [mix`${F(uiText('한도를 넣지 않아 보지 않은 것'))}: ${put(joinMixed(l, ', '))}`] : []), ...(rules.kg !== null && b.top.dense === null ? [['밀도를 넣지 않은 재질이라 무게의 한도를 보지 않음'] as Mixed] : [])];
  }
  /** 왜 나눌 수 없나 */
  private stuck(b: Board): Mixed {
    if (this.own(b)?.seams) return ['적어 둔 이음이 지금의 상판을 벗어납니다. 앱이 찾은 자리로 되돌리거나 이음을 다시 넣으세요'];
    const blocks = b.found?.blocks ?? [];
    return blocks.length ? mix`${F(uiText('넣은 한도를 모두 지키는 나눔이 없습니다. 이것 하나만 풀면 나눌 수 있습니다'))}: ${put(joinMixed(blocks.map((w) => [F(uiText(LIMITS[w]))]), ', '))}` : ['넣은 한도를 모두 지키는 나눔이 없습니다. 여러 한도가 함께 막아 하나만 풀어서는 되지 않습니다'];
  }
  private sizeText(b: Board): string {
    return `${this.n(b.size[0]!)} × ${this.n(b.size[1]!)} × ${this.len(b.size[2]!)}`;
  }

  // ───────────────────────── 3D ─────────────────────────

  private wipe(): void {
    if (!this.marks) return;
    this.marks.remove();
    this.marks = null;
    this.host.overlay()?.set(MARK, null);
  }
  /** 이음의 선을 3D에 */
  private paint(b: Board, plan: Plan): void {
    this.wipe();
    const [o, { model }] = [this.host.overlay(), this];
    if (!o || !model) return;
    const at = ([x, y]: P2, z: number): V3 => [x, y, z].map((v, c) => model.base[c]! + v / model.mm) as V3;
    const low = b.z - b.size[2]!;
    const lines = plan.seams.flatMap(({ line: [p, q] }): [V3, V3][] => [[at(p, b.z), at(q, b.z)], [at(p, b.z), at(p, low)], [at(q, b.z), at(q, low)]]);
    const g = (this.marks = svgEl('g', { class: 'join-marks' }));
    const paths = [0, 1].map((on) => svgEl('path', { fill: 'none', stroke: on ? 'currentColor' : '#ffffff', 'stroke-width': on ? 2.5 : 5, 'stroke-linecap': 'round' }));
    g.append(...paths);
    o.svg.append(g);
    o.set(MARK, (f) => {
      const d = lines.flatMap(([p, q]) => { const s = screenSegment(f, p, q); return s ? [`M${s[0].toFixed(1)} ${s[1].toFixed(1)}L${s[2].toFixed(1)} ${s[3].toFixed(1)}`] : []; }).join('');
      for (const x of paths) x.setAttribute('d', d);
    });
  }

  // ───────────────────────── 짓기 ─────────────────────────

  /** 나눌 상판들과 그 나눔 */
  private ready(): { b: Board; plan: Plan }[] {
    return this.shown.flatMap((b) => { const plan = this.own(b)?.off ? null : this.now(b); return plan?.seams.length ? [{ b, plan }] : []; });
  }
  /** 628차: 앞의 고침을 지은 가구에서 이음을 다시 찾고 나눈다. 열었으면 true */
  async redo(): Promise<boolean> {
    this.opened = true;
    void (this.model ? this.plan() : this.run());
    await this.last.settled();
    return this.build(false, true);
  }
  /** 열었으면 true. linked: 차례로 짓는 중이라 다른 고침을 다시 부르지 않는다 */
  private async build(gather = false, linked = false): Promise<boolean> {
    if (this.busy || !this.model) return false;
    if (!linked && this.host.chain?.(gather)) return false;
    const all = this.ready();
    const open = this.shown.filter((b) => !this.own(b)?.off && !this.now(b));
    const cross = all.find(({ plan }) => plan.seams.some((x) => x.why.includes('cross') || x.why.includes('twice')));
    if (open.length || cross || !all.length) {
      this.failed = cross ? mix`${put(cross.b.name)}: ${F(uiText('구멍을 지나거나 귀 하나에 둘인 이음이 있어 나눌 수 없습니다. 이음을 옮기세요'))}` : open.length ? mix`${put(open[0]!.name)}: ${F(uiText('나눌 자리를 정하지 못했습니다. 한도를 고치거나 이음을 넣거나, 이 상판을 나누지 않게 고르세요'))}` : ['나눌 상판이 없습니다.'];
      this.refresh();
      return false;
    }
    const { base, mm, aparts } = this.model;
    const at = ([x, y]: P2, z: number): V3 => [base[0]! * mm + x, base[1]! * mm + y, base[2]! * mm + z];
    const ask: FitAsk = { adds: [], cuts: [], splits: all.map(({ b, plan }) => ({ i: aparts[b.k]![0]!, chords: plan.seams.map(({ line: [p, q] }): [V3, V3] => [at(p, b.z), at(q, b.z)]), pieces: plan.pieces.map((x, k) => ({ name: `${b.label} ${k + 1}/${plan.pieces.length}`, ring: x.ring.map((p) => at(p, b.z)) })) })) };
    const turn = ++this.turn;
    const alive = (): boolean => turn === this.turn;
    let ok = false;
    [this.busy, this.failed, this.said] = ['make', [], []];
    this.draw();
    try {
      const got = await this.host.make(ask, (f) => { const bar = this.body?.querySelector('progress'); if (bar && alive()) bar.value = f; });
      if (!alive()) return false;
      this.busy = '';
      if ('why' in got) this.failed = got.why;
      else if (got.fitted?.unsplit?.length) this.failed = mix`${put(joinMixed(got.fitted.unsplit.map((k) => all[k]!.b.name), ', '))}: ${F(uiText('이음이 옆면의 구멍이나 홈의 끝에 걸쳐 나누지 못해 열지 않았습니다. 이음을 옮기세요'))}`;
      else {
        const name = mixText(joinMixed([[F(baseName(this.d.name).replace(/\.[^./\\]+$/, ''))], ['상판을 나눈 것']]));
        if (gather) {
          const why = await this.host.gather(got, name, JSON.stringify(ask), ask);
          if (!alive()) return false;
          if (why) this.failed = why;
          else this.said = ['「여러 현장 함께 재단」에 더했습니다'];
        } else { this.host.open(got, name, JSON.stringify(ask), ask); ok = true; }
      }
    } catch (e) {
      console.error(e);
      if (!alive()) return false;
      [this.busy, this.failed] = ['', ['가구를 짓지 못했습니다.']];
    }
    this.draw();
    this.land(gather ? 'gather' : 'open');
    return ok;
  }

  // ───────────────────────── 내기 ─────────────────────────

  private given(rules: TopBook): [string, string][] {
    const mark = (k: Field): string => (rules.own.includes(k) ? '' : ` (${uiText('앱이 정한 처음 값')})`);
    const long = (v: N): string => (v === null ? uiText('넣지 않음') : this.len(v));
    return [
      [uiText('원판'), `${rules.sheets.map((s) => `${this.n(s.l)} × ${this.len(s.w)}`).join(', ')}${mark('sheets')}`],
      [uiText('결의 쪽'), `${uiText(GRAIN[rules.grain])}${mark('grain')}`], [uiText('귀를 맞대는 법'), `${uiText(CORNER[rules.corner])}${mark('corner')}`],
      ...(Object.keys(FIELDS) as LongField[]).map((k): [string, string] => [uiText(FIELDS[k]), `${long(rules[k])}${rules[k] === null ? '' : mark(k)}`]),
      [uiText('한 토막의 무게 한도'), rules.kg === null ? uiText('넣지 않음') : this.mass(rules.kg)],
    ];
  }
  private sheet(): TopSheet {
    const rules = this.book;
    return {
      title: this.d.name, given: this.given(rules), notes: [uiText(KEY), uiText(PROMISE)],
      tops: this.shown.filter((b) => !this.own(b)?.off && b.shape).map((b): TopSaid => {
        const plan = this.now(b);
        const say = (l: readonly [Mixed, Mixed, Mixed][]): [string, string, string][] => l.map((x) => x.map((m) => mixText(m)) as [string, string, string]);
        return { name: mixText(b.name), size: this.sizeText(b), svg: topSvg(b.top, b.shape!.legs, plan, this.n), seams: plan ? say(this.seamSaid(b, plan)) : [], pieces: plan ? say(this.pieceSaid(plan)) : [], sheets: plan ? this.sheetSaid(plan, rules).map((m) => mixText(m)) : [], notes: (plan ? [...this.claims(b, plan), ...this.blind(rules, b)] : [this.stuck(b)]).map((m) => mixText(m)) };
      }),
    };
  }
  private print(): void {
    const [w, tall] = PAPERS[loadPaper(this.d.units)]!;
    printPages(h('div', { class: 'print-sheet print-steps print-checks print-hinges print-tops', 'aria-hidden': 'true', ...SKIP, translate: 'no' }, h('style', {}, topStyle(w, tall)), topPage(this.sheet())));
  }
  private csv(): void {
    const name = nameOf(this.d.name, '-tops.csv');
    save(topCsv(this.sheet(), this.comma), name);
    this.host.track('csv');
    this.said = [F(name)];
    this.refresh();
  }

  // ───────────────────────── 화면 ─────────────────────────

  render(host: HTMLElement): void {
    if (!this.list) return;
    this.body = h('div', { class: 'nest hinges tops' });
    host.append(groupSection('상판을 나누고 잇기', this.body));
    this.draw();
  }
  private land(key: string): void {
    const to = this.body?.querySelector<HTMLElement>(`[data-top="${key}"]`);
    to?.focus({ preventScroll: true });
    if (to) queueMicrotask(() => to.scrollIntoView?.({ block: 'nearest' }));
  }
  private button(key: string, name: string, run: () => void, label?: string, off = false): HTMLButtonElement {
    const b = h('button', { class: 'mini-btn', type: 'button', 'data-top': key, disabled: off || this.busy === 'make', ...(label ? { 'aria-label': label, 'data-i18n-keep': 'aria-label' } : {}) }, name);
    b.addEventListener('click', run);
    return b;
  }
  private select(key: string, name: Mixed, options: readonly (readonly [string, Mixed])[], value: string, set: (v: string) => void): HTMLElement {
    const x = h('select', { class: 'nest-input', 'data-top': key, disabled: this.busy === 'make', ...SKIP }, ...options.map(([v, m]) => h('option', { value: v }, mixText(m))));
    x.value = value;
    x.addEventListener('change', () => set(x.value));
    return h('label', { class: 'nest-field' }, h('span', SKIP, ...mixNodes(name)), x);
  }
  /** 길이나 무게의 칸. 비우면 넣지 않은 것이다. must: 비울 수 없다 */
  private field(key: string, name: Mixed, value: N, set: (v: N) => void, o: { zero?: boolean; must?: boolean; mass?: boolean } = {}): HTMLElement {
    const { per: len, name: unit_ } = plainUnit(this.d.units);
    const [per, unit] = o.mass ? (this.inch ? [0.45359237, 'lb'] : [1, 'kg']) : [len, unit_];
    const bad = this.bad.get(key);
    const x = h('input', { type: 'text', class: 'nest-input', 'data-top': key, autocomplete: 'off', autocapitalize: 'off', spellcheck: 'false', maxlength: '40', inputmode: 'decimal', disabled: this.busy === 'make', ...(bad === undefined ? {} : { 'aria-invalid': 'true', 'aria-describedby': 'top-error' }) });
    x.value = bad ?? (value === null ? '' : num(value / per, o.mass ? 2 : 2 + Math.ceil(Math.log10(per)), this.comma));
    x.addEventListener('change', () => {
      const own = x.value.normalize('NFKC').trim();
      const plain = Number(this.comma ? own.replace(',', '.') : own);
      const v = !own ? null : o.mass ? (Number.isFinite(plain) ? plain * per : NaN) : (nestLength('kerf', this.inch || !/^[\d.,\s]+$/.test(own) ? own : `${own} ${unit}`, this.inch ? 'in' : 'mm', this.comma) ?? NaN);
      this.bad.delete(key);
      if ((v === null && o.must) || (v !== null && !(v <= (o.mass ? MOST.kg : MOST.long) && (o.zero ? v >= 0 : v > 0)))) {
        this.bad.set(key, x.value);
        x.setAttribute('aria-invalid', 'true');
        x.setAttribute('aria-describedby', 'top-error');
        return this.refresh();
      }
      set(v);
    });
    return h('label', { class: 'nest-field' }, h('span', SKIP, ...mixNodes(mix`${put(name)}(${F(unit)})`)), x);
  }
  private rules(): HTMLElement {
    const { book } = this;
    const sheet = (s: { l: number; w: number }, k: number): HTMLElement => h('div', { class: 'nest-fields' },
      this.field(`l-${k}`, [`원판 ${fmtCount(k + 1)}: 결 쪽의 길이`], s.l, (v) => this.rule('sheets', `l-${k}`, (b) => { b.sheets[k]!.l = v!; }), { must: true }),
      this.field(`w-${k}`, [`원판 ${fmtCount(k + 1)}: 폭`], s.w, (v) => this.rule('sheets', `w-${k}`, (b) => { b.sheets[k]!.w = v!; }), { must: true }),
      ...(book.sheets.length > 1 ? [this.button(`out-${k}`, '빼기', () => this.rule('sheets', 'more', (b) => { b.sheets.splice(k, 1); }), mixText(mix`${put([`원판 ${fmtCount(k + 1)}`])}: ${put(['빼기'])}`))] : []));
    const kept = this.given(book).filter(([, v]) => v.endsWith(`(${uiText('앱이 정한 처음 값')})`)).map(([k]): Mixed => [F(k)]);
    const el = h('details', { class: 'nest-turns', open: !this.folded }, h('summary', { 'data-top': 'rules' }, '원판과 이음의 한도'),
      ...book.sheets.map(sheet),
      h('div', { class: 'file-acts' }, this.button('more', '원판 크기 더하기', () => this.rule('sheets', `l-${book.sheets.length}`, (b) => { b.sheets.push({ ...b.sheets.at(-1)! }); }), undefined, book.sheets.length >= MOST.sheets)),
      h('div', { class: 'nest-fields' },
        this.select('grain', ['결의 쪽'], GRAINS.map((g) => [g, [GRAIN[g]]] as const), book.grain, (v) => this.rule('grain', 'grain', (b) => { b.grain = v as TopBook['grain']; })),
        this.select('corner', ['귀를 맞대는 법'], CORNERS.map((g) => [g, [CORNER[g]]] as const), book.corner, (v) => this.rule('corner', 'corner', (b) => { b.corner = v as TopBook['corner']; })),
        ...(Object.keys(FIELDS) as LongField[]).map((k) => this.field(k, [FIELDS[k]], book[k], (v) => this.rule(k, k, (b) => { if (MUST.includes(k)) b[k as 'trim'] = v ?? 0; else b[k as 'hole'] = v; }), { zero: k !== 'long', must: MUST.includes(k) })),
        this.field('kg', ['한 토막의 무게 한도'], book.kg, (v) => this.rule('kg', 'kg', (b) => { b.kg = v; }), { mass: true })),
      ...(kept.length ? [h('p', { class: 'hint', ...SKIP }, ...mixNodes(mix`${F(uiText('앱이 정한 처음 값입니다. 쓰는 재료와 이음에 맞게 고치세요'))}: ${put(joinMixed(kept, ', '))}`))] : []));
    el.addEventListener('toggle', () => (this.folded = !el.open));
    return el;
  }
  /** 상판 하나의 이음을 고치는 칸들 */
  private seams(b: Board, n: number, plan: Plan | null): HTMLElement[] {
    const { shape } = b;
    if (!shape) return [];
    const list = plan?.seams.map((x) => x.seam) ?? [];
    const key = (s: string): string => `${n}-${s}`;
    const set = (at: string, change: (l: Seam[]) => void): void => this.edit(b, key(at), (x) => { const l = [...list]; change(l); x.seams = movedBy(l, b.out, -1); });
    const seats: [string, Mixed][] = [...shape.legs.map((_, k): [string, Mixed] => [`l${k}`, [`줄 ${fmtCount(k + 1)}: 곧게 가로지름`]]), ...shape.corners.flatMap((_, k) => (['mitre', 'first', 'last'] as const).map((how): [string, Mixed] => [`c${k}${how}`, this.seamAt(b, { at: k, how })]))];
    const form = (x: Seam, i: number): HTMLElement => {
      const where = 'leg' in x ? `l${x.leg}` : `c${x.at}${x.how}`;
      return h('div', { class: 'nest-fields', role: 'group', 'aria-label': `이음 ${fmtCount(i + 1)}` },
        ...(seats.length > 1 ? [this.select(key(`where-${i}`), [`이음 ${fmtCount(i + 1)}`], seats, where, (v) => set(`where-${i}`, (l) => { const k = Number(v[1]); const leg = shape.legs[k]; l[i] = v.startsWith('l') ? { leg: k, s: Math.round((leg!.lo + leg!.hi) / 2) } : { at: k, how: v.slice(2) as 'first' }; }))] : []),
        ...('leg' in x ? [this.field(key(`s-${i}`), [x.leg
          ? `이음 ${fmtCount(i + 1)}: 안쪽 귀에서`
          : `이음 ${fmtCount(i + 1)}: 앞 변의 왼쪽 끝에서`], x.s, (v) => { const own = { leg: x.leg, s: v! }; if (!chordOf(shape, own)) { this.failed = ['그 자리는 상판의 앞 변을 벗어납니다.']; return this.refresh(); } set(`s-${i}`, (l) => { l[i] = own; }); }, { must: true })] : []),
        this.button(key(`del-${i}`), '빼기', () => set('add', (l) => { l.splice(i, 1); }), mixText(mix`${put([`이음 ${fmtCount(i + 1)}`])}: ${put(['빼기'])}`)));
    };
    const { legs } = shape;
    /** 새 이음은 가장 긴 토막의 가운데에 */
    const fresh = (): Seam => { const wide = legs.flatMap((leg, k) => { const at = [leg.lo, ...list.flatMap((x) => ('leg' in x && x.leg === k ? [x.s] : [])), leg.hi].sort((p, q) => p - q); return at.slice(1).map((v, j) => ({ k, s: (v + at[j]!) / 2, long: v - at[j]! })); }).reduce((m, x) => (x.long > m.long ? x : m)); return { leg: wide.k, s: Math.round(wide.s) }; };
    return [
      ...list.map(form),
      h('div', { class: 'file-acts' }, this.button(key('add'), '이음 하나 더하기', () => set(`s-${list.length}`, (l) => { l.push(fresh()); }), undefined, list.length >= MOST.seams), ...(this.own(b)?.seams ? [this.button(key('auto'), '앱이 찾은 자리로', () => this.edit(b, key('add'), (x) => { x.seams = null; }))] : []),
        ...(plan?.seams.length ? [this.button(key('see'), '3D에서 이음 보기', () => { this.host.light(this.model!.aparts[b.k]!); this.paint(b, plan); })] : [])),
    ];
  }
  private card(b: Board, n: number): HTMLElement {
    const own = this.own(b);
    const on = h('input', { type: 'checkbox', 'data-top': `${n}-on`, disabled: this.busy === 'make' });
    on.checked = !own?.off;
    on.addEventListener('change', () => this.edit(b, `${n}-on`, (x) => { x.off = !on.checked; }));
    const head = [h('legend', SKIP, ...mixNodes(b.name)), h('p', { class: 'hint', ...SKIP }, this.sizeText(b))];
    if (!b.shape) return h('fieldset', { class: 'nest-lot' }, ...head, hint('곧은 줄이나 ㄱ자 · ㄷ자로 읽지 못해 나누지 않습니다. 앞 변이 크게 끊겼거나 안쪽 귀가 셋이 넘는 모양입니다.'));
    const plan = this.now(b);
    const rules = this.book;
    const pic = h('div', { class: 'hinge-pic top-pic', 'aria-hidden': 'true' });
    // 수와 좌표뿐이다(파일 글 없음)
    pic.innerHTML = topSvg(b.top, b.shape.legs, plan, this.n);
    const list = (name: string, l: readonly [Mixed, Mixed, Mixed][]): HTMLElement[] => (l.length ? [h('h4', { class: 'nest-head' }, name), h('ol', { class: 'nest-lots top-said', ...SKIP }, ...l.map(([a, c, bad]) => h('li', {}, ...mixNodes(joinMixed([a, c])), ...(mixText(bad) ? [h('span', { class: 'fit-no' }, ...mixNodes(mix` · ${put(bad)}`))] : []))))] : []);
    return h('fieldset', { class: 'nest-lot' }, ...head,
      h('label', { class: 'prow opt' }, on, h('span', { class: 'name' }, '이 상판을 나눔')),
      ...(own?.off ? [] : [
        ...(plan ? [] : [h('p', { class: 'nest-error', ...SKIP }, ...mixNodes(this.stuck(b)))]), pic,
        ...(plan ? [h('ul', { class: 'nest-lots', ...SKIP }, ...[...this.claims(b, plan), ...this.sheetSaid(plan, rules)].map((m) => h('li', {}, ...mixNodes(m)))), ...list('이음', this.seamSaid(b, plan)), ...list('토막', this.pieceSaid(plan))] : []),
        ...this.blind(rules, b).map((m) => h('p', { class: 'hint', ...SKIP }, ...mixNodes(m))),
        ...this.seams(b, n, plan),
      ]));
  }
  private draw(): void {
    const { body } = this;
    if (!body || !this.list) return;
    const old = document.activeElement as HTMLElement | null;
    const at = old && body.contains(old) ? old.dataset.top : undefined;
    const about = hint('원판보다 길거나 ㄱ자 · ㄷ자인 상판을 어디서 끊어 이을지 찾습니다. 구멍을 지나지 않고 넣은 한도를 모두 지키는 나눔 가운데 이음이 가장 적은 것, 같으면 원판이 가장 적은 것입니다. 나눈 토막은 부품표와 원판 배치, 가공 도면, 라우터 프로그램, 견적에 들어갑니다. 모형 파일은 고치지 않습니다.');
    if (!this.model) return body.replaceChildren(about, this.failed.length ? h('p', { class: 'nest-error', role: 'alert', ...SKIP }, ...mixNodes(this.failed)) : h('p', { class: 'cmp-status', role: 'status' }, '상판을 찾는 중…'));
    if (!this.boards.length) return body.replaceChildren(about, h('p', { class: 'cmp-status', role: 'status' }, `누운 판 가운데 ${this.len(LONG)}보다 긴 것이 없습니다.`));
    const live = (this.live = { answer: h('div', {}), error: h('p', { class: 'nest-error', id: 'top-error', role: 'alert', hidden: true, ...SKIP }), said: h('p', { class: 'cmp-status', role: 'status', ...SKIP }) });
    const { shown, busy } = this;
    if (busy !== 'plan') {
      const rest = this.boards.filter((b) => !shown.includes(b));
      const more = h('select', { class: 'nest-input', 'data-top': 'other', disabled: busy === 'make', ...SKIP }, h('option', { value: '' }, uiText('고르세요')), ...rest.map((b) => h('option', { value: b.id }, mixText(joinMixed([b.name, [F(this.sizeText(b))]])))));
      more.addEventListener('change', () => { const b = rest.find((x) => x.id === more.value); if (b) this.adopt(b); });
      const some = this.ready().length > 0;
      live.answer.append(
        ...shown.map((b, n) => this.card(b, n)),
        ...(rest.length ? [hint(`원판에 들거나 장 속에 든 누운 판 ${fmtCount(rest.length)}장은 보이지 않습니다.`), h('label', { class: 'nest-field' }, h('span', {}, '그래도 나눌 판'), more)] : []),
        ...(shown.length ? [hint(KEY), hint(PROMISE)] : []),
        h('div', { class: 'file-acts' }, this.button('open', '나눈 토막으로 보기', () => void this.build(), undefined, !shown.length), this.button('gather', '여러 현장 함께 재단에 더하기', () => void this.build(true), undefined, !shown.length), this.button('print', '나눈 상판 인쇄', () => this.print(), undefined, !some), this.button('csv', 'CSV 받기', () => this.csv(), undefined, !some)));
    }
    const note = this.host.note?.() ?? [];
    body.replaceChildren(about, note.length ? h('p', { class: 'hint', ...SKIP }, ...mixNodes(note)) : '', this.rules(), live.error, live.answer, live.said, busy === 'make' ? h('progress', { max: 1, 'aria-label': '상판을 나누는 중…', style: 'width:100%' }) : '');
    this.refresh();
    if (at !== undefined && document.activeElement !== old) this.land(at);
  }
  /** 칸은 그대로 두고 까닭과 말만 */
  private refresh(): void {
    const { live, failed } = this;
    if (!live) return;
    const wrong = this.bad.size > 0;
    live.error.hidden = !wrong && !failed.length;
    live.error.replaceChildren(...mixNodes(wrong ? ['수를 읽지 못했거나 한도를 벗어납니다.'] : failed));
    live.said.replaceChildren(...mixNodes(this.busy === 'plan' ? ['나눌 자리를 찾는 중…'] : this.busy === 'make' ? ['상판을 나누는 중…'] : this.said));
  }
}
