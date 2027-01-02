/**
 * 638차: 「판 부품」 탭의 「장 안의 선반 · 서랍 · 칸막이」(누를 때 받는 조각) — 가구 하나를 골라 칸마다의 선반과 열린 높이를 보고, 선반을 옮기거나 빼거나 더하고 칸막이를 옮긴다. 워커가 먼저 장을 읽고(convert/inside.ts), 넣은 대로 지어 본 다음에만 그 가구로 연다.
 * 전에는 선반 하나를 더하려 해도 SketchUp에서 다시 그리고 옆판의 구멍과 홈을 맞춰야 했다.
 *
 * - 높이는 칸의 바닥에서 선반의 밑면까지다. 줄 구멍에 얹은 선반은 구멍에 맞는 높이로만 옮기고, 벗어나면 가까운 자리를 말한다
 * - 여유와 이음은 본보기로 고른 선반의 것이다. 앱이 짐작하지 않는다
 * - 안 되면 까닭과 몇 mm인지를 말하고 열지 않는다
 * - 639차: 쌓인 서랍은 줄마다 앞판의 높이를 나누고, 서랍을 빼고 더한다. 더할 서랍은 이 가구나 다른 가구의 서랍을 본보기로 고른다. 통의 높이는 넣지 않으면 본보기 그대로다(640차)
 * - 640차: 문을 떼고 그 자리를 서랍 몇 단으로 나눈다. 통과 레일, 틈, 손잡이는 본보기로 고른 서랍의 것이고, 문의 경첩과 받침의 구멍, 겹치는 선반은 함께 뺀다. 서랍을 문으로 바꾸는 것은 아직 하지 못하며 그렇게 말한다
 * - 넣은 것은 처음 모형의 기억 하나다(keep). 차례는 deeds.ts
 */
import type { MeshFile } from '../convert/rules';
import { pace } from './apartmesh';
import { LastRun, type Model, modelFor, settled } from './checkjob';
import type { SkpDoc } from './doc';
import { h } from './dom';
import { fileText as F, joinMixed, mix, type Mixed } from './filetext';
import { baseName, fmtCount, fmtNum } from './format';
import { type Face, type N, wallsOf } from './frontjob';
import type { FurnView } from './furnview';
import type { GoodsView } from './goodsview';
import { mixNodes, mixText, uiText } from './i18n';
import { type CellPlan, doorKey, evenly, evenRow, insideBase, type InsidePlan, lookOnly, lowestOf, planInside, planStacks, railsMaybe, roomFor, type Sample, samplesOf, type Slot, type StackPlan, stacksAsk, type StackSlot } from './insidejob';
import { changesInside, changesStack, filledInside, freshInside, freshStack, type KeptInside, type KeptStack } from './insidestore';
import { readPrice } from './money';
import { unitText } from './owners';
import { groupSection, hint } from './panel';
import { num } from './partscsv';
import { names, put } from './platetext';
import type { InsideAsk, InsideDoorway, InsideHalt, InsidePlug, InsideReport, InsideShelf, PlateList } from './protocol';
import { noteTexts, type SizeWords, stopText } from './sizetext';
import { plainUnit, usesDecimalComma } from './units';

export interface InsideHost {
  goods(): Promise<GoodsView | null>;
  make(ask: { inside: InsideAsk }, step: (f: number) => void): Promise<MeshFile | { why: Mixed }>;
  open(file: MeshFile, name: string, key: string, ask: { inside: InsideAsk }): void;
  gather(file: MeshFile, name: string, key: string, ask: { inside: InsideAsk }): Promise<Mixed | null>;
  light(own: readonly number[]): void;
  chain?(gather: boolean): boolean;
  note?(): Mixed;
}
const SKIP = { 'data-i18n-skip': '' };
const FAILED = '장 안을 읽지 못했습니다.';
const PROMISE = '모형의 판과 구멍으로만 본 것입니다. 길어진 선반의 처짐과, 문과 서랍이 옆 장이나 벽에 걸리는지는 연 가구의 「만들기 전 점검」에서, 못과 나사의 길이는 직접 보세요.';
const JOINT: Readonly<Record<InsideShelf['joint'], string>> = { row: '줄 구멍의 다보', pin: '다보', slot: '홈에 끼움', bore: '구멍을 맞춰 박음', none: '이음을 그리지 않음' };
/** 장을 앞에서 본 쪽 */
const LEFT = '왼쪽 칸의 폭';
const RIGHT = '오른쪽 칸의 폭';
const MOST = 1e4;
interface Made { sign: string; file: MeshFile; ask: { inside: InsideAsk }; report: InsideReport }
type Unit = Model['units'][number];

export class InsideView {
  private list: PlateList | null = null;
  private turn = 0;
  private opened = false;
  private busy: '' | 'look' | 'make' = '';
  private failed: Mixed = [];
  private said: Mixed = [];
  private model: Model | null = null;
  /** 639차: 모형의 앞판 모두와, 본보기로 쓸 서랍 */
  private faces: Face[] = [];
  private samples: Sample[] = [];
  /** 고른 본보기와 더할 자리: 다시 그려도 남는다 */
  private readonly picks = new Map<string, string>();
  private irons: { name: Mixed; own: readonly number[] }[] = [];
  /** 읽은 장: 가구의 번호와 답 */
  private read: { no: number; report: InsideReport } | null = null;
  private made: Made | null = null;
  private stuck: { sign: string; report: InsideReport } | null = null;
  private readonly bad = new Map<string, string>();
  private live: HTMLElement | null = null;
  private form: HTMLElement | null = null;
  private body: HTMLElement | null = null;
  private readonly last = new LastRun();

  constructor(private readonly host: InsideHost, private readonly d: SkpDoc, private readonly furn: FurnView, /** 넣은 것을 기억하는 곳: 고친 가구에서도 처음 모형의 것 하나다 */ private readonly keep: FurnView = furn) {}

  set(list: PlateList | null): void {
    this.list = list;
    this.clear();
    if (this.opened && list) void this.run();
  }
  private clear(): void {
    this.turn++;
    [this.model, this.read, this.made, this.stuck, this.busy, this.failed, this.said] = [null, null, null, null, '', [], []];
  }
  /** 가구를 나눈 것이나 앞, 철물에서 세는 것이 달라졌다 */
  regroup(): void {
    this.clear();
    if (this.opened && this.list) void this.run();
  }
  open(): void {
    this.opened = true;
    if (!this.read) void this.run();
  }
  close(): void {
    this.opened = false;
    this.turn++;
    this.busy = '';
  }

  // ───────────────────────── 읽기 ─────────────────────────

  private get kept(): KeptInside {
    return structuredClone(this.keep.kept?.inside ?? freshInside());
  }
  private run(): Promise<void> {
    return this.last.begin(this.look());
  }
  private get unit(): Unit | null {
    const no = this.keep.kept?.inside?.unit ?? null;
    return this.model?.units.find((u) => (u.unit?.no ?? 0) === no) ?? this.model?.units[0] ?? null;
  }
  private async look(): Promise<void> {
    const turn = ++this.turn;
    const alive = (): boolean => turn === this.turn;
    if (!this.list) return;
    [this.busy, this.failed, this.made, this.stuck] = ['look', [], null, null];
    this.redraw(true);
    try {
      if (!(await this.furn.ready()) || !(await this.keep.ready())) throw new Error('가구를 나누지 못함');
      if (!alive()) return;
      if (!this.model) {
        const goods = await this.host.goods();
        const counted = !!(await goods?.ready());
        if (!alive()) return;
        this.irons = counted ? goods!.items() : [];
        const drawn = await modelFor(this.d, this.list, this.furn, this.irons as Parameters<typeof modelFor>[3], alive);
        if (!alive() || !drawn) return;
        const ways = new Map(this.furn.kept?.ways ?? []);
        const made = settled(drawn, (key) => ways.get(key) ?? '').model;
        const walls = await pace(wallsOf(made, this.mark), alive);
        if (!alive() || !walls) return;
        this.model = made;
        this.faces = walls.flatMap((w) => w.faces);
        this.samples = samplesOf(made, this.faces, this.mark);
      }
      const { model, unit } = this;
      if (unit) {
        const got = await this.host.make({ inside: lookOnly(insideBase(model, unit, this.faces)) }, () => {});
        if (!alive()) return;
        if ('why' in got) this.failed = got.why;
        else if (!got.insided) throw new Error('읽은 답이 없음');
        else this.read = { no: unit.unit?.no ?? 0, report: got.insided };
      }
    } catch (e) {
      console.error(e);
      if (!alive()) return;
      this.failed = [FAILED];
    }
    this.busy = '';
    this.redraw(true);
  }
  private readonly mark = (i: number): string => this.furn.markOf(i);
  private plan(r: InsideReport): InsidePlan {
    return planInside(r, this.kept, this.mark);
  }
  private stacks(r: InsideReport): StackPlan[] {
    return planStacks(r, this.kept, this.mark, this.samples, this.unit?.unit?.no ?? 0, this.inch ? 25.4 / 64 : 0.1);
  }
  /** 지금 넣은 값의 글: 지은 것이 낡았는지 본다 */
  private get sign(): string {
    return JSON.stringify([this.keep.kept?.inside ?? null]);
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
  private get unitWord(): string {
    return this.inch ? 'in' : 'mm';
  }
  private readonly n = (mm: number): string => fmtNum(mm / this.per, this.inch ? 3 : 1);
  private len(mm: number): string {
    return `${this.n(mm)} ${this.unitWord}`;
  }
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
  private cellName(k: number): string {
    return `${fmtCount(k + 1)}번 칸`;
  }
  /** 옮기지 못하는 까닭과 지을 수 없는 까닭 */
  private haltText({ why, i, j, by }: InsideHalt): Mixed {
    const [who, far] = [put(this.part(i)), F(this.len(Math.abs(by)))];
    const other = put(j === undefined ? [] : this.part(j));
    switch (why) {
      case 'post': return mix`${who}: 거기에 서 있거나 매달린 것(${other})이 있어 옮기지 못합니다`;
      case 'tray': return j === undefined ? mix`${who}: 통이 앞판보다 ${far} 높아 위아래의 앞판에 걸립니다. 앞판을 그만큼 높이거나 통을 그만큼 낮추세요` : mix`${who}: ${other}에 통의 앞이 ${far} 막혀 빠지지 않습니다`;
      case 'back': return mix`${who}: 칸이 얕아 통의 뒤가 ${other}에 ${far} 걸립니다. 더 얕은 통이 있는 서랍을 본보기로 고르세요`;
      case 'web': return mix`${who}: 맞은편 면에서 판 구멍과 같은 자리라 사이에 남는 살이 ${far}뿐입니다. 앞판의 높이를 조금 바꿔 구멍이 비키게 하세요`;
      case 'comb': return mix`${who}: 위 끝까지 이어진 이음이나 따기가 있어 통의 높이를 나눠 맞출 데가 없습니다`;
      case 'low': return mix`${who}: 통을 그렇게 낮추면 이것이 ${far} 걸립니다`;
      case 'grip': return mix`${who}: 앞판의 높이가 달라져 손잡이 나사의 자리를 ${far} 막습니다. 이 널에는 손잡이의 구멍이 없습니다`;
      case 'over': return mix`${who}: ${other}에 난 다른 구멍을 ${far} 덮습니다`;
      case 'wall': return mix`${who}: 양옆에서 레일을 달 판을 찾지 못해 바꾸지 못합니다`;
      case 'frame': return mix`${who}: 울거미로 짠 앞판이라 높이를 바꾸지 못합니다`;
      case 'beam': return mix`${who}: 서랍 사이에 가로대가 있는 데와 없는 데가 섞여 있어 바꾸지 못합니다`;
      case 'lid': return mix`${who}: 통의 바로 앞에 붙은 판(${other})이 이 서랍의 앞판인지 문인지 알 수 없어 바꾸지 못합니다`;
      case 'plain': return mix`${who}: 레일의 구멍이 없거나 앞판의 꼴이 이 줄의 서랍과 달라 본보기로 쓸 수 없습니다`;
      case 'drawer': return mix`${who}: 곁에 서랍(${other})이 있어 옮기지 못합니다. 서랍 통의 폭과 레일은 아직 바꾸지 않습니다`;
      case 'hinge': return mix`${who}: 문(${other})을 단 판이라 옮기지 못합니다`;
      case 'iron': return mix`${who}: 다른 판에도 닿은 철물(${other})이 있어 함께 옮길 수 없습니다`;
      case 'tilt': return j === undefined ? mix`${who}: 비스듬하거나 선반과 칸막이로 읽히지 않아 옮기지 못합니다` : mix`${who}: 끝이 닿은 ${other}의 길이를 바꿀 수 없습니다`;
      case 'raster': return j === undefined ? mix`${who}: 줄 구멍에서 ${far} 벗어남` : mix`${who}: ${other}에 맞는 줄 구멍이 없음`;
      case 'both': return mix`${who}: 이 판의 구멍을 ${other}도 함께 써서 따로 옮기지 못합니다. 같은 만큼 옮기거나 함께 빼세요`;
      case 'out': return mix`${who}: 구멍이나 홈이 판 밖으로 ${far} 나갑니다`;
      case 'hit': return mix`${who}: 구멍이나 홈이 서로 ${far} 겹칩니다`;
      case 'bite': return mix`${who}: ${other}에 ${far} 걸립니다`;
      case 'cover': return mix`${who}: 선반의 끝이 경첩 받침 같은 다른 구멍을 ${far} 덮습니다`;
      case 'face': return mix`${who}: 구멍이나 홈을 낼 평평한 자리가 없습니다`;
      case 'deep': return mix`${who}: 판이 얇아 구멍이나 홈이 뚫고 나갑니다`;
      case 'open': return mix`${who}: 있던 홈을 메울 수 없습니다`;
      default: return mix`${who}: 칸이 좁아져 길이가 ${far} 모자랍니다`;
    }
  }
  private slotName(s: Slot): Mixed {
    return s.i === null ? mix`${put(this.part(s.like.i))} (${F(uiText('더한 것'))})` : this.part(s.i);
  }
  /** 칸막이가 가는 쪽 */
  private side(by: number): string {
    if (by > 0) return `오른쪽으로 ${this.len(by)}`;
    return `왼쪽으로 ${this.len(-by)}`;
  }
  /** 바꾼 것마다 한 줄 */
  private changes(r: InsideReport, plan: InsidePlan): Mixed[] {
    const shelf = new Map(r.shelves.map((s) => [s.i, s]));
    const floor = (i: number): number => r.cells[shelf.get(i)!.cell]?.at[2] ?? 0;
    const where = (i: number): ReturnType<typeof F> => F(uiText(this.cellName(shelf.get(i)!.cell)));
    return [
      ...plan.slides.map(({ i, by }) => mix`${put(this.part(i))}: ${F(uiText(this.side(by)))}`),
      ...plan.lifts.map(({ i, by }) => { const z = shelf.get(i)!.z - floor(i); return mix`${put(this.part(i))} (${where(i)}): ${F(uiText('높이'))} ${F(`${this.n(z)} → ${this.len(z + by)}`)}`; }),
      ...plan.drops.map((i) => mix`뺌: ${put(this.part(i))} (${where(i)})`),
      ...plan.adds.map(({ like, left, right, z }) => { const k = r.cells.findIndex((c) => c.left === left && c.right === right && z > c.at[2] - 1 && z < c.at[3]); return mix`더함: ${put(this.part(like))}, ${F(uiText(this.cellName(k)))}, ${F(uiText('높이'))} ${F(this.len(z - (r.cells[k]?.at[2] ?? 0)))}`; }),
    ];
  }

  // ───────────────────────── 639차: 쌓인 서랍 ─────────────────────────

  private stackName(k: number, of: number): string {
    if (of > 1) return `서랍 ${fmtCount(k + 1)}번 줄`;
    return '서랍';
  }
  /** 통의 크기와 레일로 본보기를 알아보게 */
  private sampleText(s: Sample, own: number): Mixed {
    const unit = this.model?.units.find((u) => (u.unit?.no ?? 0) === s.unit)?.unit;
    const box = [[F(`${uiText('통의 높이')} ${this.len(s.size[1])}`)], ...(s.nose ? [] : [[F(`${uiText('앞판의 밑에서')} ${this.len(s.box[0])}`)]])];
    return joinMixed([...box, ...(s.unit !== own && unit ? [[F(unitText(unit))]] : []), this.part(s.i)], ' · ');
  }
  private editStack(p: StackPlan, f: (s: KeptStack) => void, at = ''): void {
    void this.edit((k) => {
      const s = k.stacks[p.key] ?? freshStack();
      f(s);
      if (changesStack(s) || s.snap) k.stacks[p.key] = s; else delete k.stacks[p.key];
    }, at);
  }
  /** 본보기로 고를 서랍들: 같은 크기의 통은 하나만. 이 가구의 것을 먼저 */
  private sampleKinds(nose: boolean, own: number): Sample[] {
    const kinds = new Map<string, Sample>();
    for (const s of [...this.samples.filter((x) => x.unit === own), ...this.samples.filter((x) => x.unit !== own)]) { if (s.nose !== nose) continue; const key = [s.size[1], ...s.box, s.rails, s.grips].map((v) => v.toFixed(1)).join() + mixText(this.part(s.i)); if (!kinds.has(key)) kinds.set(key, s); }
    return [...kinds.values()];
  }
  /** 640차: 그 자리의 문: 양문이면 둘 */
  private doorName(w: InsideDoorway): Mixed {
    return joinMixed(w.i.map((i) => this.part(i)), ' · ');
  }
  /** 문을 떼면 메우는 구멍과 그대로 두는 구멍 */
  private doorNotes(w: InsideDoorway): HTMLElement[] {
    const said = [
      ...(w.plates ? [`메울 경첩 받침의 구멍 ${fmtCount(w.plates)}곳`] : []), ...(w.shared ? [`다른 문도 쓰는 구멍이라 그대로 두는 것 ${fmtCount(w.shared)}곳`] : []), ...(w.rowed ? [`줄 구멍이라 그대로 두는 것 ${fmtCount(w.rowed)}곳`] : []),
      ...(w.odd ? [`무엇의 것인지 몰라 그대로 두는 것 ${fmtCount(w.odd)}곳`] : []),
    ];
    return [
      ...(said.length ? [h('p', { class: 'hint', ...SKIP }, ...mixNodes(joinMixed(said.map((x) => [F(uiText(x))]), ' · ')))] : []),
      ...(w.bare ? [hint('이 문에는 경첩도 컵도 그려져 있지 않아, 옆판에 난 경첩의 구멍을 찾지 못했습니다. 문이 맞는지 먼저 보세요.')] : !w.plates && !w.shared && !w.rowed ? [hint('옆판에서 이 문의 경첩을 단 구멍을 찾지 못했습니다. 이미 뚫었으면 직접 메우세요.')] : []),
    ];
  }
  /** 문이 달린 자리 하나: 몇 단으로, 무엇과 같은 서랍으로 */
  private doorForm(w: InsideDoorway, k: number): HTMLElement {
    const own = this.unit?.unit?.no ?? 0;
    const [x0, x1, z0, z1] = w.at;
    const head = h('h4', { class: 'nest-head', ...SKIP }, ...mixNodes(mix`${put(this.doorName(w))} · ${F(`${this.n(x1 - x0)} × ${this.n(z1 - z0)} ${this.unitWord}`)}`));
    const { held } = w;
    if (held) {
      const other = put(held.j === undefined ? [] : this.part(held.j));
      return h('div', { class: 'inside-cell' }, head, h('p', { class: 'hint', ...SKIP }, ...mixNodes(held.why === 'post' ? mix`문의 뒤에 칸막이(${other})가 있어 서랍으로 바꾸지 못합니다` : held.why === 'drawer' ? mix`문의 뒤에 이미 서랍(${other})이 있어 바꾸지 못합니다` : held.why === 'part' ? mix`이 문은 칸의 폭을 ${F(this.len(held.by))} 덜 덮습니다. 나란한 문과 높이가 달라 함께 뗄 수 없어 바꾸지 못합니다` : this.haltText(held))));
    }
    const options = this.sampleKinds(false, own);
    if (!options.length) return h('div', { class: 'inside-cell' }, head, hint('이 파일에 본보기로 쓸 서랍이 없어 서랍으로 바꾸지 못합니다. 통의 크기와 레일, 양옆의 틈은 앱이 정하지 않습니다.'));
    const key = doorKey(w, this.mark);
    const like = options.find((s) => s.mark === this.picks.get(`sample ${key}`)) ?? options[0]!;
    const many = Number(this.picks.get(`many ${key}`) ?? 3);
    const swap = (): void => void this.edit((x) => { const s = options.find((o) => o.mark === this.picks.get(`sample ${key}`)) ?? options[0]!; const n = Number(this.picks.get(`many ${key}`) ?? 3); /* 그 밑에 다른 문이나 서랍이 없으면 맨 아래 자리다: 밑판 위로 더 올려 단 통을 본보기로 */ const r = this.read!.report; const under = [...r.doors, ...r.stacks].some((o) => o !== w && o.at[2] < w.at[2] - 5 && Math.min(o.at[1], x1) - Math.max(o.at[0], x0) > 5); const low = under ? s : lowestOf(s, this.samples); x.stacks[key] = { ...freshStack(), adds: Array.from({ length: n }, (_, q) => ({ like: q ? s.mark : low.mark, on: '', tall: null })) }; }, `door-back-${k}`);
    return h('div', { class: 'inside-cell' }, head,
      h('div', { class: 'nest-fields' },
        this.select(`door-many-${k}`, ['몇 단으로'], Array.from({ length: 8 }, (_, n): [string, Mixed] => [String(n + 1), [`서랍 ${fmtCount(n + 1)}개`]]), String(many), (v) => { this.picks.set(`many ${key}`, v); }),
        this.select(`door-like-${k}`, ['본보기로 쓸 서랍'], options.map((s): [string, Mixed] => [s.mark, this.sampleText(s, own)]), like.mark, (v) => { this.picks.set(`sample ${key}`, v); })),
      ...this.doorNotes(w),
      h('div', { class: 'file-acts' }, this.button(`door-swap-${k}`, '문을 떼고 서랍으로', swap)));
  }
  private stackForm(p: StackPlan, k: number, of: number): HTMLElement {
    const own = this.unit?.unit?.no ?? 0;
    const [x0, x1, z0, z1] = p.stack.at;
    /** 640차: 문을 떼고 쌓는 자리 */
    const door = p.door === null ? null : this.read!.report.doors[p.door]!;
    const mine = new Set([...p.stack.drawers, ...p.slots.flatMap((s) => (s.like?.unit === own ? [s.like.n] : []))]);
    const step = this.read!.report.drawers.find((d) => mine.has(d.n) && d.step)?.step;
    const head = h('h4', { class: 'nest-head', ...SKIP }, ...mixNodes(mix`${door ? put(this.doorName(door)) : F(uiText(this.stackName(k, of)))} · ${F(`${this.n(x1 - x0)} × ${this.n(z1 - z0)} ${this.unitWord}`)}`));
    if (p.stack.held) return h('div', { class: 'inside-cell' }, head, h('p', { class: 'hint', ...SKIP }, ...mixNodes(this.haltText(p.stack.held))));
    const options = this.sampleKinds(p.nose, own);
    const even = (): void => this.editStack(p, (s) => {
      s.tall = {};
      for (const a of s.adds) a.tall = null;
      if (step && !p.nose && !s.snap) { for (const { slot, to } of evenRow(p, step)) if (slot.n === null) s.adds[slot.add!]!.tall = to; else s.tall[slot.mark] = to; delete s.even; } else s.even = true;
    }, `stack-even-${k}`);
    const first = p.slots.filter((s) => s.n !== null);
    const places: (readonly [string, Mixed])[] = [...[...first].reverse().map((s): [string, Mixed] => [s.mark, [`밑에서 ${fmtCount(first.indexOf(s) + 1)}번째 서랍의 위`]]), ['', ['맨 아래']]];
    const had = (key: string): string | undefined => this.picks.get(`${key} ${p.key}`);
    const like = options.find((s) => s.mark === had('sample')) ?? options[0];
    const spot = places.find(([v]) => v === had('spot'))?.[0] ?? places[0]![0];
    const add = (): void => { const s = options.find((x) => x.mark === had('sample')) ?? options[0]; if (s) this.editStack(p, (x) => { x.adds.push({ like: s.mark, on: door ? '' : (places.find(([v]) => v === had('spot'))?.[0] ?? places[0]![0]), tall: null }); }, `stack-add-${k}`); };
    const snap = h('input', { type: 'checkbox', 'data-inside': `stack-snap-${k}` });
    snap.checked = !!p.kept.snap;
    snap.addEventListener('change', () => this.editStack(p, (s) => { if (snap.checked) s.snap = true; else delete s.snap; }, `stack-snap-${k}`));
    const top = h('input', { type: 'checkbox', 'data-inside': `stack-top-${k}` });
    top.checked = !!p.kept.top;
    top.addEventListener('change', () => this.editStack(p, (s) => { if (top.checked) s.top = true; else delete s.top; }, `stack-top-${k}`));
    return h('div', { class: 'inside-cell' }, head,
      h('ul', { class: 'inside-slots' }, ...[...p.slots].reverse().map((s) => this.drawerRow(p, s, k, door ? options : []))),
      h('div', { class: 'file-acts' }, this.button(`stack-even-${k}`, p.nose ? '통 사이를 고르게' : '앞판을 고르게', even), this.button(`stack-add-${k}`, door ? '맨 위에 서랍 더하기' : '서랍 더하기', add, { disabled: this.busy === 'make' || !options.length }),
        ...(door ? [this.button(`door-back-${p.door}`, '문으로 되돌리기', () => void this.edit((x) => { delete x.stacks[p.key]; }, `door-swap-${p.door}`))] : [])),
      ...(options.length ? [h('div', { class: 'nest-fields' }, this.select(`sample-${k}`, ['본보기로 쓸 서랍'], options.map((s): [string, Mixed] => [s.mark, this.sampleText(s, own)]), like!.mark, (v) => { this.picks.set(`sample ${p.key}`, v); }))] : []),
      h('div', { class: 'nest-fields' },
        ...(door ? [] : [this.select(`spot-${k}`, ['더할 자리'], places, spot, (v) => { this.picks.set(`spot ${p.key}`, v); })]),
        ...(p.nose ? [] : [h('label', { class: 'nest-field' }, h('span', SKIP, ...mixNodes(mix`${put(['앞판 사이의 틈'])}(${F(this.unitWord)})`)), this.number(`stack-gap-${k}`, ['앞판 사이의 틈'], p.gap, (x, v) => { const s = x.stacks[p.key] ?? freshStack(); s.gap = v !== null && p.stack.gap !== null && Math.abs(v - p.stack.gap) < 0.005 ? null : v; if (changesStack(s) || s.snap) x.stacks[p.key] = s; else delete x.stacks[p.key]; }, true))])),
      ...(p.slots.some((x) => !x.off && x.box?.typed && Math.abs(x.box.now - x.box.was) > 0.05) ? [h('label', { class: 'prow opt' }, top, h('span', { class: 'name' }, '통을 짜고 앞판을 박는 위쪽 구멍은 위 끝을 따라가기(고르지 않으면 밑에서 그대로)'))] : []),
      ...((step || (door && this.read!.report.cells.some((c) => c.rows.length))) && !p.nose ? [h('label', { class: 'prow opt' }, snap, h('span', { class: 'name' }, '통만 가까운 줄 구멍에 맞추기(앞판에서 통의 자리가 달라짐)'))] : []),
      ...(p.stack.mixed ? [h('p', { class: 'hint', ...SKIP }, ...mixNodes(mix`${F(uiText('지금 틈이 저마다 다릅니다'))}: ${F(`${this.n(p.stack.mixed[0])} ~ ${this.len(p.stack.mixed[1])}`)}`))] : []),
      ...(door ? this.doorNotes(door) : []),
      ...(door ? [hint('앞판들의 폭과 모두 합친 높이는 문의 것이고, 뒷면은 문의 뒷면에 맞춥니다. 통의 깊이와 재질은 본보기 그대로입니다. 새 서랍이 지나가는 높이의 선반은 함께 뺍니다. 겹치지 않는 선반은 그대로 둡니다: 빼려면 그 선반이 든 칸에서 「빼기」를 누르세요.')] : []),
      hint(p.nose ? '앞판이 따로 없는 서랍입니다. 맨 아래와 맨 위의 자리를 지키고 사이를 고르게 합니다.' : '앞판을 모두 합친 높이와 틈을 지킵니다. 높이를 넣지 않은 앞판은 남은 높이를 고르게 나눠 갖습니다.'),
      hint('레일과 양옆의 틈, 손잡이는 본보기로 고른 서랍의 것입니다. 통의 높이를 넣으면 옆판 둘과 앞뒤 널의 위 끝만 옮깁니다: 밑판과 그 홈, 레일의 구멍은 통의 밑에서 그대로입니다.'));
  }
  /** 몇째 서랍인가: 밑에서부터 센다 */
  private slotTitle(p: StackPlan, s: StackSlot): Mixed {
    const k = p.slots.filter((x) => x.n !== null).indexOf(s);
    if (p.door !== null) return [`새 서랍 ${fmtCount(p.slots.indexOf(s) + 1)}(밑에서부터)`];
    return s.n === null ? mix`${put(s.like ? this.part(s.like.i) : [])} (${F(uiText('더한 것'))})` : mix`${put(this.part(this.read!.report.drawers.find((d) => d.n === s.n)!.i))} (${F(uiText(`밑에서 ${fmtCount(k + 1)}번째`))})`;
  }
  private drawerRow(p: StackPlan, s: StackSlot, k: number, /** 640차: 문의 자리에서는 서랍마다 본보기를 고른다 */ kinds: readonly Sample[] = []): HTMLElement {
    const key = s.n === null ? `tall-new-${k}-${s.add}` : `tall-${s.n}`;
    const name = this.slotTitle(p, s);
    const light = h('button', { class: 'mini-btn inside-name', type: 'button', ...SKIP }, ...mixNodes(name));
    const i = s.n === null ? s.like!.i : this.read!.report.drawers.find((d) => d.n === s.n)!.i;
    light.addEventListener('click', () => this.host.light([i]));
    const tallName = mix`${put(name)}: ${F(uiText('앞판의 높이'))}`;
    const write = (x: KeptInside, f: (own: KeptStack) => void): void => { const own = x.stacks[p.key] ?? freshStack(); f(own); if (changesStack(own) || own.snap) x.stacks[p.key] = own; else delete x.stacks[p.key]; };
    const input = p.nose ? null : this.number(key, tallName, s.tall, (x, v) => write(x, (own) => { if (s.n === null) own.adds[s.add!]!.tall = v; else if (v === null) delete own.tall[s.mark]; else own.tall[s.mark] = v; }));
    // 640차: 통의 높이. 비우거나 처음 값이면 본보기 그대로다
    const { box } = s;
    const deep = box ? this.number(key.replace('tall', 'box'), mix`${put(name)}: ${F(uiText('통의 높이'))}`, box.now, (x, v) => write(x, (own) => { const same = v === null || Math.abs(v - box.was) < 0.005; if (s.n === null) { const a = own.adds[s.add!]!; if (same) delete a.box; else a.box = v; } else if (same) delete own.box[s.mark]; else own.box[s.mark] = v; })) : null;
    for (const x of [input, deep]) if (x) x.disabled = s.off || this.busy === 'make';
    const said = (word: string): Record<string, string> => ({ 'aria-label': mixText(mix`${put(name)}: ${F(uiText(word))}`), 'data-i18n-keep': 'aria-label' });
    const off = s.n === null
      ? this.button(`stack-cut-${k}-${s.add}`, '빼기', () => this.editStack(p, (x) => { x.adds.splice(s.add!, 1); }, `stack-add-${k}`), said('빼기'))
      : this.button(`stack-off-${s.n}`, s.off ? '되돌리기' : '빼기', () => this.editStack(p, (x) => { x.off = s.off ? x.off.filter((m) => m !== s.mark) : [...x.off, s.mark]; }, `stack-off-${s.n}`), said(s.off ? '되돌리기' : '빼기'));
    const bad = !s.off && p.changed && ((s.lack ?? 0) > 0.05 || (s.astray !== null && !p.kept.snap));
    const notes: Mixed[] = s.off ? [['뺀 서랍']] : [
      ...(box?.typed && Math.abs(box.now - box.was) > 0.05 ? [mix`${F(uiText('통의 높이는 처음'))} ${F(this.len(box.was))}`] : []),
      ...(p.changed && s.lack !== null ? [s.lack > 0.05 ? mix`${F(uiText('통이 들어가려면 모자란 높이'))} ${F(this.len(s.lack))}` : mix`${F(uiText('통 위로 남는 높이'))} ${F(this.len(-s.lack))}`] : []),
      ...(p.changed && s.astray !== null && !p.kept.snap ? [mix`${F(uiText('줄 구멍에서 벗어남'))} ${F(this.len(Math.abs(s.astray)))}`] : []),
      ...(s.was !== null && Math.abs(s.was - s.tall) > 0.05 ? [mix`${F(uiText('처음'))} ${F(this.len(s.was))}`] : []),
    ];
    const field = (word: string, x: HTMLInputElement | null): HTMLElement[] => (x ? [h('label', { class: 'nest-field' }, h('span', SKIP, ...mixNodes(mix`${put([word])}(${F(this.unitWord)})`)), x)] : []);
    return h('li', { class: `inside-slot${s.off ? ' is-off' : ''}` }, light, off, h('div', { class: 'nest-fields' }, ...field('앞판의 높이', input), ...field('통의 높이', deep), ...(kinds.length && s.like ? [this.likePick(p, s, k, kinds)] : [])), ...(notes.length ? [h('small', { class: bad ? 'fit-no' : '', ...SKIP }, ...mixNodes(joinMixed(notes, ' · ')))] : []));
  }
  private likePick(p: StackPlan, s: StackSlot, k: number, kinds: readonly Sample[]): HTMLElement {
    const own = this.unit?.unit?.no ?? 0;
    const list = kinds.some((x) => x.mark === s.like!.mark) ? kinds : [s.like!, ...kinds];
    const key = `slot-like-${k}-${s.add}`;
    const x = this.select(key, ['본보기로 쓸 서랍'], list.map((q): [string, Mixed] => [q.mark, this.sampleText(q, own)]), s.like!.mark, (v) => this.editStack(p, (y) => { const a = y.adds[s.add!]!; a.like = v; delete a.box; }, key));
    const select = x.querySelector('select')!;
    for (const [name, v] of Object.entries({ 'aria-label': mixText(mix`${put(this.slotTitle(p, s))}: ${F(uiText('본보기로 쓸 서랍'))}`), 'data-i18n-keep': 'aria-label' })) select.setAttribute(name, v);
    return x;
  }
  /** 서랍에서 바꾼 것마다 한 줄 */
  private stackChanges(plans: readonly StackPlan[]): Mixed[] {
    return plans.flatMap((p): Mixed[] => (p.door === null ? [] : [mix`문을 떼고 서랍 ${F(fmtCount(p.slots.length))}단으로: ${put(this.doorName(this.read!.report.doors[p.door]!))}`]).concat(p.changed ? [...p.slots].reverse().flatMap((s): Mixed[] => {
      const name = put(this.slotTitle(p, s));
      if (s.off) return [mix`서랍을 뺌: ${name}`];
      if (s.n === null) return [p.nose ? mix`서랍을 더함: ${name}` : mix`서랍을 더함: ${name}, ${F(uiText('앞판의 높이'))} ${F(this.len(s.tall))}`];
      return Math.abs(s.was! - s.tall) > 0.05 && !p.nose ? [mix`${name}: ${F(uiText('앞판의 높이'))} ${F(`${this.n(s.was!)} → ${this.len(s.tall)}`)}`] : [];
    }).concat(p.slots.filter((s) => !s.off && s.box?.typed && Math.abs(s.box.now - s.box.was) > 0.05).reverse().map((s) => mix`${put(this.slotTitle(p, s))}: ${F(uiText('통의 높이'))} ${F(`${this.n(s.box!.was)} → ${this.len(s.box!.now)}`)}`)) : []));
  }
  /** 지어 보지 않아도 아는 까닭 */
  private stackWrongs(plans: readonly StackPlan[]): Mixed[] {
    return plans.flatMap((p, k): Mixed[] => {
      const name = F(uiText(this.stackName(k, plans.length)));
      const { fail } = p;
      if (!fail) return p.slots.flatMap((s) => (p.changed && !s.off && s.lack !== null && s.lack > 0.05 ? [mix`${put(this.slotTitle(p, s))}: ${F(uiText('통이 들어가려면 모자란 높이'))} ${F(this.len(s.lack))}`] : p.changed && !s.off && s.astray !== null && !p.kept.snap ? [mix`${put(this.slotTitle(p, s))}: 줄 구멍에서 ${F(this.len(Math.abs(s.astray)))} 벗어남`] : []));
      const far = F(this.len(Math.abs(fail.by)));
      if (fail.why === 'sum') return [p.nose ? mix`${name}: 통을 쌓을 높이가 ${far} 모자랍니다` : fail.by > 0 ? mix`${name}: 넣은 높이를 모두 더하면 ${far} 남습니다` : mix`${name}: 넣은 높이를 모두 더하면 ${far} 넘칩니다`];
      if (fail.why === 'gap') return [mix`${name}: 앞판 사이의 틈을 넣으세요. 서랍이 하나뿐이라 모형에서 읽지 못했습니다`];
      if (fail.why === 'none') return [mix`${name}: 서랍을 모두 뺄 수는 없습니다`];
      return [mix`${name}: 높이를 넣지 않은 앞판에 남는 높이가 ${F(this.len(fail.by))}뿐입니다`];
    });
  }
  /** 메울 구멍: 판과 자리마다 한 줄. 같은 줄에 난 같은 구멍은 모은다 */
  private plugTexts(l: readonly InsidePlug[]): Mixed[] {
    const sets: InsidePlug[][] = [];
    for (const x of [...l].sort((p, q) => p.i - q.i || p.at[0] - q.at[0] || p.at[1] - q.at[1])) { const s = sets.find(([y]) => y!.i === x.i && Math.abs(y!.at[0] - x.at[0]) < 0.06 && Math.abs(y!.d - x.d) < 0.06 && Math.abs(y!.deep - x.deep) < 0.06 && !y!.size === !x.size); if (s) s.push(x); else sets.push([x]); }
    return sets.map((s): Mixed => {
      const [x] = s as [InsidePlug];
      const [u, v] = [x.axis ? '왼쪽에서' : '앞에서', x.axis === 2 ? '앞에서' : '아래에서'];
      const size = x.size ? `${uiText('크기')} ${this.n(x.size[0])} × ${this.len(x.size[1])}` : `${uiText('지름')} ${this.len(x.d)}`;
      return mix`${put(this.part(x.i))}: ${F([`${uiText(u)} ${this.n(x.at[0])}`, `${uiText(v)} ${s.map((y) => this.n(y.at[1])).join(' · ')}`, size, x.through ? uiText('뚫림') : `${uiText('깊이')} ${this.len(x.deep)}`].join(', '))}`;
    });
  }
  /** 부품의 이름마다 몇 개인지 */
  private counted(l: readonly number[]): Mixed[] {
    const by = new Map<string, { m: Mixed; n: number }>();
    for (const i of l) { const m = this.part(i); const had = by.get(mixText(m)); if (had) had.n++; else by.set(mixText(m), { m, n: 1 }); }
    return [...by.values()].map(({ m, n }) => mix`${put(m)} ${F(`×${fmtCount(n)}`)}`);
  }

  // ───────────────────────── 고치기 ─────────────────────────

  private async edit(f: (k: KeptInside) => void, at = '', form = true): Promise<void> {
    await this.keep.remember(() => {
      const k = this.kept;
      f(k);
      return { inside: filledInside(k) ? k : undefined };
    });
    [this.said, this.failed] = [[], []];
    this.redraw(form);
    if (at) this.land(at);
  }
  private land(key: string): void {
    this.body?.querySelector<HTMLElement>(`[data-inside="${key}"]`)?.focus({ preventScroll: true });
  }
  private button(key: string, name: string, run: () => void, more: Record<string, string | boolean | undefined> = {}): HTMLButtonElement {
    const b = h('button', { class: 'mini-btn', type: 'button', 'data-inside': key, disabled: this.busy === 'make', ...more }, name);
    b.addEventListener('click', run);
    return b;
  }
  /** 길이의 칸. 비우면 처음 값(기억하지 않음)이다 */
  private number(key: string, label: Mixed, value: N, set: (k: KeptInside, v: N) => void, zero = false): HTMLInputElement {
    const x = h('input', { type: 'text', inputmode: 'decimal', class: 'nest-input', 'data-inside': key, maxlength: '12', autocomplete: 'off', spellcheck: 'false', 'aria-label': mixText(label), 'data-i18n-keep': 'aria-label' });
    x.value = value === null ? '' : num(value / this.per, this.inch ? 4 : 2, this.comma);
    x.addEventListener('change', () => {
      const typed = x.value.trim();
      const got = typed ? readPrice(typed, this.comma) : null;
      const v = got === null ? null : Number(got) * this.per;
      const why = typed && (v === null || (zero ? v < 0 : v <= 0)) ? (zero ? '값을 읽지 못했습니다. 0이나 0보다 큰 수를 넣으세요.' : '값을 읽지 못했습니다. 0보다 큰 수를 넣으세요.') : v !== null && v > MOST ? `${fmtCount(Math.floor(MOST / this.per))}보다 크지 않은 수를 넣으세요.` : '';
      if (why) this.bad.set(key, why); else this.bad.delete(key);
      if (why) { x.setAttribute('aria-invalid', 'true'); x.setAttribute('aria-describedby', 'inside-error'); } else for (const a of ['aria-invalid', 'aria-describedby']) x.removeAttribute(a);
      this.tellBad();
      if (!why) void this.edit((k) => set(k, v), key);
    });
    return x;
  }
  private tellBad(): void {
    const error = this.body?.querySelector<HTMLElement>('#inside-error');
    if (!error) return;
    error.replaceChildren([...this.bad.values()][0] ?? '');
    error.hidden = !this.bad.size;
  }
  private select(key: string, name: Mixed, options: readonly (readonly [string, Mixed])[], value: string, set: (v: string) => void): HTMLElement {
    const x = h('select', { class: 'nest-input', 'data-inside': key, ...SKIP }, ...options.map(([v, m]) => h('option', { value: v }, mixText(m))));
    x.value = value;
    x.addEventListener('change', () => set(x.value));
    return h('label', { class: 'nest-field' }, h('span', SKIP, ...mixNodes(name)), x);
  }

  // ───────────────────────── 넣는 칸 ─────────────────────────

  private asked(): (Node | string)[] {
    const { model, read } = this;
    if (!model || (!read && this.busy === 'look')) return [hint(this.failed.length ? FAILED : '장 안을 읽는 중…')];
    const units = model.units;
    const pick = units.length > 1 ? [h('div', { class: 'nest-fields' }, this.select('unit', ['어느 가구'], units.map((u): [string, Mixed] => [String(u.unit?.no ?? 0), u.unit ? [F(unitText(u.unit))] : ['가구']]), String(this.unit?.unit?.no ?? 0), (v) => void this.pickUnit(Number(v))))] : [];
    if (!read) return pick;
    const { report: r } = read;
    const plan = this.plan(r);
    const piles = this.stacks(r);
    /** 서랍이 차지하지 않은 높이 */
    const open = (c: CellPlan): number => r.stacks.reduce((v, s) => (s.left === c.cell.left && s.right === c.cell.right ? v - r.drawers.reduce((m, d) => (s.drawers.includes(d.n) && d.z + d.tall / 2 > c.at[2] && d.z + d.tall / 2 < c.at[3] ? m + d.tall : m), 0) : v), c.at[3] - c.at[2]);
    const used = plan.cells.filter((c) => c.slots.length || open(c) >= 150);
    // 그린 레일이 판으로 읽혔으면 서랍이 몸통에 붙어 보여 여기 나오지 않는다: 「서랍과 레일」과 같은 글로 길을 준다
    const lost = !piles.length || this.unit?.fronts.leaves.length ? [hint('빠진 서랍이 있으면 레일이 판으로 읽혀 서랍이 몸통에 붙은 것으로 보인 것일 수 있습니다. 「철물 목록」에서 그 레일을 철물로 고르세요. 옆판이나 바닥에 딱 닿게 그린 통은 서랍끼리 그룹으로 묶여 있어야 합니다.')] : [];
    if (!used.length && !r.posts.length && !piles.length && !r.doors.length) return [...pick, hint('이 가구에서 위아래가 막힌 칸을 찾지 못했습니다. 가구의 앞을 잘못 짚었으면 「치수 도면」에서 앞을 고르세요.'), ...this.railAsk(), ...lost];
    const likes = r.shelves.filter((s) => !s.held && s.cell >= 0);
    return [
      ...pick,
      ...this.railAsk(),
      this.drawing(plan, piles, used),
      ...(r.shelves.some((s) => s.cell >= 0) ? [hint('선반의 높이는 칸의 바닥에서 선반의 밑면까지입니다.')] : []),
      ...plan.cells.flatMap((c, k) => (used.includes(c) ? [this.cellForm(c, k, likes)] : [])),
      ...piles.map((p, k) => this.stackForm(p, k, r.stacks.length)),
      ...r.doors.flatMap((w, k) => (piles.some((p) => p.door === k) ? [] : [this.doorForm(w, k)])),
      ...(r.stacks.length || r.doors.length ? [hint('서랍이 달린 칸을 문으로 바꾸는 것은 아직 하지 못합니다.')] : []),
      ...(r.posts.length ? [h('h4', { class: 'nest-head' }, '칸막이'), ...r.posts.map((p) => this.postForm(plan, p))] : []),
      ...this.fixed(r),
      h('div', { class: 'nest-fields' }, h('label', { class: 'nest-field' }, h('span', SKIP, ...mixNodes(mix`${put(['이보다 낮은 칸은 말하기'])}(${F(this.unitWord)})`)), this.number('least', ['이보다 낮은 칸은 말하기'], this.kept.least, (k, v) => { k.least = v; }))),
      ...(r.cells.some((c) => c.drawers) && !piles.length ? [hint('서랍의 양옆에서 레일을 달 판을 찾지 못해 서랍은 바꾸지 못합니다.')] : lost),
    ];
  }
  /** 640차: 통과 옆판 사이에 낀 얇고 긴 것이 철물로 세지지 않았으면 레일인지 묻는다: 레일이면 서랍이 몸통에 붙은 것으로 보여 여기 나오지 않는다 */
  private railAsk(): HTMLElement[] {
    const maybe = this.model && this.unit ? railsMaybe(this.model, this.unit) : [];
    if (!maybe.length) return [];
    const own = maybe.flat();
    return [h('div', { class: 'inside-cell' },
      h('h4', { class: 'nest-head' }, '이것이 서랍의 레일입니까?'),
      h('p', { class: 'hint', ...SKIP }, ...mixNodes(mix`${put(joinMixed(this.counted(own), ', '))}: ${F(uiText('통의 옆널과 몸통의 판 사이에 낀 얇고 긴 것입니다. 레일이면 그 서랍이 몸통에 붙은 것으로 보여 여기 나오지 않습니다.'))}`)),
      h('div', { class: 'file-acts' }, this.button('rails-light', '어느 것인지 보기', () => this.host.light(own)), this.button('rails-yes', '레일입니다. 철물로 세기', () => void this.adopt(own))),
      hint('나무 덧댐목이면 그대로 두세요. 철물로 세면 부품 목록에서 빠지고 「철물 목록」에 듭니다. 거기서 되돌릴 수 있습니다.'))];
  }
  private async adopt(own: readonly number[]): Promise<void> {
    let done = false;
    try {
      const goods = await this.host.goods();
      done = !!(await goods?.adopt(own));
    } catch (e) {
      console.error(e);
    }
    if (done) return;
    this.failed = ['묶지 않은 형상이라 철물로 셀 수 없습니다. SketchUp에서 레일을 저마다 그룹이나 구성 요소로 묶으세요.'];
    this.redraw();
    this.land('rails-yes');
  }
  private async pickUnit(no: number): Promise<void> {
    this.bad.clear();
    await this.edit((k) => { Object.assign(k, { ...freshInside(), unit: no, least: k.least }); }, '', false);
    this.read = null;
    await this.run();
    this.land('unit');
  }
  /** 칸 하나: 위에서 밑으로 선반마다 높이를 넣고, 사이마다 열린 높이를 적는다 */
  private cellForm(c: CellPlan, k: number, likes: readonly InsideShelf[]): HTMLElement {
    const [x0, x1, z0, z1] = c.at;
    const live = c.slots.filter((s) => !s.off);
    const gap = (n: number): HTMLElement => h('li', { class: 'inside-gap', ...SKIP }, ...mixNodes(mix`${F(uiText('열린 높이'))} ${F(this.len(c.opens[n]!))}`));
    const rows: HTMLElement[] = [gap(c.opens.length - 1)];
    for (const s of [...c.slots].reverse()) { rows.push(this.slotRow(s, z0)); const n = live.indexOf(s); if (n >= 0) rows.push(gap(n)); }
    const all = (f: (x: KeptInside) => void, at: string): void => void this.edit(f, at);
    const even = (): void => all((x) => { for (const { slot, to } of evenly(c)) if (slot.i === null) x.adds[slot.add!]!.z = to; else x.shelves[this.mark(slot.i)] = to; }, `even-${k}`);
    // 본보기: 같은 칸의 것을 먼저, 이음과 크기가 같은 것은 하나만
    const own = likes.filter((s) => s.cell === k);
    const kinds = new Map<string, InsideShelf>();
    for (const s of [...own, ...likes]) { const key = `${s.joint} ${s.thick.toFixed(1)} ${mixText(this.part(s.i))} ${s.gaps.map((v) => v.toFixed(1)).join()}`; if (!kinds.has(key)) kinds.set(key, s); }
    const options = [...kinds.values()];
    const chosen = (): InsideShelf | undefined => { const v = this.body?.querySelector<HTMLSelectElement>(`[data-inside="like-${k}"]`)?.value; return options.find((s) => String(s.i) === v) ?? options[0]; };
    const add = (): void => { const like = chosen(); if (like) all((x) => { x.adds.push({ cell: c.key, like: this.mark(like.i), z: roomFor(c, like) }); }, `add-${k}`); };
    return h('div', { class: 'inside-cell' },
      h('h4', { class: 'nest-head', ...SKIP }, ...mixNodes(mix`${F(uiText(this.cellName(k)))} · ${F(`${this.n(x1 - x0)} × ${this.n(z1 - z0)} ${this.unitWord}`)}`)),
      h('ul', { class: 'inside-slots' }, ...rows),
      h('div', { class: 'file-acts' },
        this.button(`even-${k}`, '고르게 나누기', even, { disabled: this.busy === 'make' || !live.length }),
        this.button(`add-${k}`, '선반 더하기', add, { disabled: this.busy === 'make' || !options.length })),
      ...(options.length > 1 ? [h('div', { class: 'nest-fields' }, this.select(`like-${k}`, ['본보기로 쓸 선반'], options.map((s): [string, Mixed] => [String(s.i), this.likeText(s)]), String(options[0]!.i), () => {}))] : options.length ? [h('p', { class: 'hint', ...SKIP }, ...mixNodes(mix`${F(uiText('본보기로 쓸 선반'))}: ${put(this.likeText(options[0]!))}`))] : [hint('이 가구에 본보기로 쓸 선반이 없어 더하지 못합니다. 두께와 이음, 여유는 앱이 정하지 않습니다.')]));
  }
  private likeText(s: InsideShelf): Mixed {
    return mix`${put(this.part(s.i))} (${F(uiText(JOINT[s.joint]))}, ${F(uiText('두께'))} ${F(this.n(s.thick))}, ${F(uiText('여유'))} ${F(s.gaps.map((v) => this.n(Math.max(0, v))).join(' · '))})`;
  }
  private slotRow(s: Slot, z0: number): HTMLElement {
    const key = s.i === null ? `new-${s.add}` : `z-${s.i}`;
    const name = this.slotName(s);
    const label = mix`${put(name)}: ${F(uiText('칸의 바닥에서 밑면까지'))}`;
    const light = h('button', { class: 'mini-btn inside-name', type: 'button', ...SKIP }, ...mixNodes(name));
    light.addEventListener('click', () => this.host.light([s.i ?? s.like.i]));
    const was = s.i === null ? null : s.like.z - z0;
    const input = this.number(key, label, s.z - z0, (k, v) => {
      if (s.i === null) { if (v !== null) k.adds[s.add!]!.z = v; return; }
      const m = this.mark(s.i);
      if (v === null || Math.abs(v - was!) < 0.005) delete k.shelves[m]; else k.shelves[m] = v;
    }, true);
    input.disabled = s.off || this.busy === 'make';
    const off = s.i === null
      ? this.button(`cut-${s.add}`, '빼기', () => void this.edit((k) => { k.adds.splice(s.add!, 1); }, ''), { 'aria-label': mixText(mix`${put(name)}: ${F(uiText('빼기'))}`), 'data-i18n-keep': 'aria-label' })
      : this.button(`off-${s.i}`, s.off ? '되돌리기' : '빼기', () => void this.edit((k) => { const m = this.mark(s.i!); k.off = s.off ? k.off.filter((x) => x !== m) : [...k.off, m]; }, `off-${s.i}`), { 'aria-label': mixText(mix`${put(name)}: ${F(uiText(s.off ? '되돌리기' : '빼기'))}`), 'data-i18n-keep': 'aria-label' });
    const note: Mixed = s.off ? ['뺀 선반'] : s.astray ? (s.astray.near.length ? mix`${F(uiText('줄 구멍에서 벗어남. 가까운 자리'))}: ${F(s.astray.near.map((v) => this.n(v)).join(' · '))}` : ['이 칸에 맞는 줄 구멍이 없음']) : was !== null && Math.abs(s.z - s.like.z) > 0.05 ? mix`${F(uiText('처음'))} ${F(this.len(was))}` : [];
    return h('li', { class: `inside-slot${s.off ? ' is-off' : ''}` }, light, h('span', { class: 'inside-z' }, input, h('small', SKIP, this.unitWord)), off, ...(note.length ? [h('small', { class: s.astray ? 'fit-no' : '', ...SKIP }, ...mixNodes(note))] : []));
  }
  private postForm(plan: InsidePlan, p: InsideReport['posts'][number]): HTMLElement {
    const name = this.part(p.i);
    if (p.held) return h('p', { class: 'hint', ...SKIP }, ...mixNodes(this.haltText(p.held)));
    // 왼쪽 칸의 폭으로 넣는다: 왼쪽 칸이 여럿이면(위아래로 나뉨) 가장 가까운 왼쪽 판에서
    const left = plan.cells.filter((c) => c.cell.right === p.i).reduce<CellPlan | null>((m, c) => (!m || c.at[0] > m.at[0] ? c : m), null);
    const right = plan.cells.filter((c) => c.cell.left === p.i).reduce<CellPlan | null>((m, c) => (!m || c.at[1] < m.at[1] ? c : m), null);
    if (!left || !right) return h('p', { class: 'hint', ...SKIP }, ...mixNodes(mix`${put(name)}: ${F(uiText('양쪽의 칸을 가르지 못해 옮기지 않습니다'))}`));
    const was = left.cell.at[1] - left.cell.at[0];
    const input = this.number(`post-${p.i}`, mix`${put(name)}: ${F(uiText(LEFT))}`, left.at[1] - left.at[0], (k, v) => {
      const by = v === null ? 0 : v - (left.at[1] - left.at[0]) + (k.posts[this.mark(p.i)] ?? 0);
      if (Math.abs(by) < 0.005) delete k.posts[this.mark(p.i)]; else k.posts[this.mark(p.i)] = by;
    });
    return h('div', { class: 'inside-post' }, h('label', { class: 'nest-field' }, h('span', SKIP, ...mixNodes(mix`${put(name)}: ${F(uiText(LEFT))}(${F(this.unitWord)})`)), input),
      h('p', { class: 'hint', ...SKIP }, ...mixNodes(mix`${F(uiText('처음'))} ${F(this.n(was))} · ${F(uiText(RIGHT))} ${F(this.len(right.at[1] - right.at[0]))}`)));
  }
  /** 옮기지 못하는 선반 */
  private fixed(r: InsideReport): HTMLElement[] {
    // 서랍 사이의 가로대는 서랍과 함께 간다
    const bars = new Set(r.stacks.flatMap((s) => s.bars));
    const l = r.shelves.flatMap((s) => (s.held && !bars.has(s.i) ? [this.haltText(s.held)] : []));
    return l.length ? [h('h4', { class: 'nest-head' }, '옮기지 못하는 선반'), h('ul', { class: 'nest-lots', ...SKIP }, ...l.map((m) => h('li', {}, ...mixNodes(m))))] : [];
  }
  /** 앞에서 본 칸들: 칸의 번호와 선반, 서랍의 앞판. 옮긴 것은 푸르게, 뺀 것은 파선으로 */
  private drawing({ cells }: InsidePlan, piles: readonly StackPlan[], used: readonly CellPlan[]): HTMLElement {
    const all = [...cells.map((c) => c.at), ...piles.map((p) => p.stack.at)];
    const [x1, z0, z1] = [all.reduce((m, a) => Math.max(m, a[1]), 0), all.reduce((m, a) => Math.min(m, a[2]), Infinity), all.reduce((m, a) => Math.max(m, a[3]), 0)];
    const f = Math.max(x1, z1 - z0) / 24;
    const s = (v: number): string => v.toFixed(1);
    const y = (z: number): number => z1 - z + f;
    const shapes = cells.map((c, k) => {
      const [a, b, lo, hi] = c.at;
      const shelf = c.slots.map((t) => { const [z, on] = [t.off ? t.like.z : t.z, t.i === null || Math.abs(t.z - t.like.z) > 0.05]; return `<rect x="${s(a)}" y="${s(y(z + t.like.thick))}" width="${s(b - a)}" height="${s(Math.max(t.like.thick, f / 5))}" ${t.off ? `fill="none" stroke="#64748b" stroke-dasharray="${s(f / 3)}"` : `fill="${t.astray ? '#dc2626' : on ? '#1d4ed8' : '#94a3b8'}"`} stroke-width="${s(f / 14)}"/>`; }).join('');
      return `<rect x="${s(a)}" y="${s(y(hi))}" width="${s(b - a)}" height="${s(hi - lo)}" fill="#f8fafc" stroke="#334155" stroke-width="${s(f / 10)}"/>${shelf}${used.includes(c) ? `<text x="${s(a + 0.3 * f)}" y="${s(y(hi) + 1.1 * f)}">${k + 1}</text>` : ''}`;
    });
    // 서랍: 새 높이로 나눈 앞판. 바꾼 것은 푸르게, 통이 들어가지 않는 것은 붉게. 통의 높이는 파선으로
    const fronts = piles.flatMap((p) => p.slots.flatMap((t) => {
      if (t.off) return [];
      const [a, b] = p.stack.at;
      const bad = p.changed && ((t.lack ?? 0) > 0.05 || (t.astray !== null && !p.kept.snap));
      const ink = bad ? '#dc2626' : t.was === null || Math.abs(t.was - t.tall) > 0.05 || (t.box && Math.abs(t.box.now - t.box.was) > 0.05) ? '#1d4ed8' : '#64748b';
      const box = t.like && !p.nose ? `<rect x="${s(a + 2 * f)}" y="${s(y(t.z + t.like.box[1] + (t.box ? t.box.now - t.box.was : 0)))}" width="${s(b - a - 4 * f)}" height="${s(t.box?.now ?? t.like.size[1])}" fill="none" stroke="${ink}" stroke-dasharray="${s(f / 3)}" stroke-width="${s(f / 14)}"/>` : '';
      return [`<rect x="${s(a)}" y="${s(y(t.z + t.tall))}" width="${s(b - a)}" height="${s(t.tall)}" fill="#e2e8f0" stroke="${ink}" stroke-width="${s(f / 7)}"/>${box}`];
    }));
    const draw = [...shapes, ...fronts].join('');
    const box = h('div', { class: 'inside-pic', 'aria-hidden': 'true' });
    box.innerHTML = `<svg viewBox="${s(-f)} 0 ${s(x1 + 2 * f)} ${s(z1 - z0 + 2 * f)}" font-size="${s(f)}" fill="#0f172a">${draw}</svg>`;
    return box;
  }

  // ───────────────────────── 답 ─────────────────────────

  private get fresh(): Made | null {
    return this.made?.sign === this.sign ? this.made : null;
  }
  /** form: 넣는 칸까지 다시 그린다 */
  private redraw(form = false): void {
    const { live, form: el } = this;
    if (!live) return;
    const old = document.activeElement as HTMLElement | null;
    const at = old && (live.contains(old) || (form && el?.contains(old))) ? old.dataset.inside : undefined;
    if (form) el?.replaceChildren(...this.asked());
    live.replaceChildren(...this.answered());
    if (at) this.land(at);
  }
  /** 지금 넣은 것으로 안 되는 까닭(지어 보지 않아도 아는 것) */
  private wrongs(plan: InsidePlan): Mixed[] {
    return [
      ...plan.tight.map((k): Mixed => mix`${F(uiText(this.cellName(k)))}: 선반이 서로 겹치거나 칸 밖으로 나갑니다`),
      ...plan.cells.flatMap((c, k) => c.slots.flatMap((s): Mixed[] => (s.astray ? [mix`${F(uiText(this.cellName(k)))} · ${put(this.slotName(s))}: ${F(uiText(s.astray.near.length ? '줄 구멍에 맞지 않는 높이입니다' : '이 칸에 맞는 줄 구멍이 없음'))}`] : []))),
    ];
  }
  private answered(): HTMLElement[] {
    const { busy, failed, read } = this;
    const said = h('p', { class: 'cmp-status', role: 'status', ...SKIP }, ...mixNodes(busy === 'look' ? ['장 안을 읽는 중…'] : busy === 'make' ? ['가구를 짓는 중…'] : this.said));
    const wrong = failed.length ? [h('p', { class: 'nest-error', role: 'alert', ...SKIP }, ...mixNodes(failed))] : [];
    if (!read) return [...wrong, said];
    const plan = this.plan(read.report);
    const piles = this.stacks(read.report);
    const list = (l: readonly Mixed[], cls = ''): HTMLElement => h('ul', { class: `nest-lots${cls}`, ...SKIP }, ...l.map((m) => h('li', {}, ...mixNodes(m))));
    const report = this.fresh?.report ?? (this.stuck?.sign === this.sign ? this.stuck.report : null);
    const halted = report ? [...report.stops.map((x) => stopText(x, this.words)), ...report.halts.map((x) => this.haltText(x))] : [];
    const [some, stops] = [changesInside(this.kept) && plan.lifts.length + plan.slides.length + plan.drops.length + plan.adds.length + piles.filter((p) => p.changed).length > 0, [...this.wrongs(plan), ...this.stackWrongs(piles)]];
    const ok = some && !stops.length;
    const low = plan.low.map(({ cell, open }): Mixed => mix`${F(uiText(this.cellName(cell)))}: ${F(uiText('열린 높이'))} ${F(this.len(open))}`);
    const note = this.host.note?.() ?? [];
    /** 같은 글은 한 줄로 */
    const once = (l: readonly Mixed[]): Mixed[] => { const by = new Map<string, { m: Mixed; n: number }>(); for (const m of l) { const key = mixText(m); const had = by.get(key); if (had) had.n++; else by.set(key, { m, n: 1 }); } return [...by.values()].map(({ m, n }) => (n > 1 ? mix`${put(m)} (${F(`×${fmtCount(n)}`)})` : m)); };
    const look = report && !halted.length ? once([
      ...report.drilled.map(({ i, moved, made, shut }): Mixed => mix`${put(this.part(i))}: ${put(joinMixed([...(moved ? [[F(uiText(`옮긴 구멍과 홈 ${fmtCount(moved)}곳`))]] : []), ...(made ? [[F(uiText(`새로 낸 구멍과 홈 ${fmtCount(made)}곳`))]] : []), ...(shut ? [[F(uiText(`메운 구멍과 홈 ${fmtCount(shut)}곳`))]] : [])], ', '))}`),
      ...report.longer.map(({ i, was, now }): Mixed => mix`${put(this.part(i))}: ${F(uiText('길이'))} ${F(`${this.n(was)} → ${this.len(now)}`)}`),
      ...report.overs.map(({ i, j }): Mixed => mix`${put(this.part(j))}: 문의 변이 ${put(this.part(i))} 앞에 있었는데, 칸막이만 옮겨 가 어긋납니다`),
      ...report.talls.map(({ i, was, now, near }): Mixed => mix`${put(this.part(i))}: ${put(joinMixed([[F(`${uiText('통의 높이')} ${this.n(was)} → ${this.len(now)}`)], ...(near === null ? [] : [[F(`${uiText('위 끝에서 가장 가까운 구멍까지')} ${this.len(near)}`)]])], ' · '))}`),
      ...report.bare.map((i): Mixed => mix`${put(this.part(i))}: 본보기에 레일의 구멍이 그려져 있지 않아 옆판에 내지 않았습니다. 레일의 자리는 직접 정하세요`),
      ...report.proud.map(({ i, by }): Mixed => mix`${put(this.part(i))}: ${F(uiText(by > 0 ? '새 앞판의 앞면이 뗀 문의 앞면보다 나옴' : '새 앞판의 앞면이 뗀 문의 앞면보다 들어감'))} ${F(this.len(Math.abs(by)))}`),
      ...report.slips.map(({ i, by }): Mixed => mix`${put(this.part(i))}: ${F(uiText(by > 0 ? '통이 앞판에서 올라감' : '통이 앞판에서 내려감'))} ${F(this.len(Math.abs(by)))}`),
      ...noteTexts(report, this.words),
    ]) : [];
    /** 무늬를 이은 묶음에 든 문을 떼면 그 묶음에서 빠진다 */
    const torn = piles.flatMap((p) => (p.door === null ? [] : read.report.doors[p.door]!.i.filter((i) => this.keep.kept?.match?.some((m) => m.ids.includes(this.furn.idOf(i)))))).map((i): Mixed => mix`${put(this.part(i))}: 무늬를 이은 묶음에서 빠집니다. 새 앞판은 「무늬 잇기」에서 다시 묶으세요`);
    const [plugs, left] = report && !halted.length ? [this.plugTexts(report.plugs), this.plugTexts(report.left)] : [[], []];
    const [more, less] = report && !halted.length && piles.some((p) => p.changed) ? [this.counted(report.fresh), this.counted(report.went)] : [[], []];
    const changed = some ? [...this.changes(read.report, plan), ...this.stackChanges(piles)] : [];
    return [
      ...(changed.length ? [h('h4', { class: 'nest-head' }, '바꿀 것'), list(changed)] : []),
      ...(some || stops.length ? [h('p', { class: stops.length || halted.length ? 'fit-no' : '' }, h('b', {}, stops.length || halted.length ? '이대로는 지을 수 없습니다.' : report ? '지을 수 있습니다.' : '지어 보면 구멍과 홈, 걸리는 것까지 봅니다.'))] : [h('p', {}, '선반이나 앞판의 높이를 넣거나, 더하고 빼면 바꿀 것이 여기에 나옵니다.')]),
      ...(stops.length || halted.length ? [list([...stops, ...halted], ' niche-bad')] : []),
      ...(low.length ? [h('h4', { class: 'nest-head' }, '낮은 칸'), list(low)] : []),
      ...(look.length ? [h('h4', { class: 'nest-head' }, '함께 바뀌는 것'), list(look)] : []),
      ...(torn.length ? [h('h4', { class: 'nest-head' }, '무늬 잇기'), list(torn)] : []),
      ...(plugs.length ? [h('h4', { class: 'nest-head' }, '이미 깎은 판이면 메울 구멍'), list(plugs)] : []),
      ...(left.length ? [h('h4', { class: 'nest-head' }, '무엇의 것인지 몰라 그대로 둔 구멍'), list(left)] : []),
      ...(more.length ? [h('h4', { class: 'nest-head' }, '더한 부품과 철물'), list(more)] : []),
      ...(less.length ? [h('h4', { class: 'nest-head' }, '뺀 부품과 철물'), list(less)] : []),
      h('p', { class: 'hint' }, PROMISE),
      ...(note.length ? [h('p', { class: 'hint', ...SKIP }, ...mixNodes(note))] : []),
      ...wrong,
      h('div', { class: 'file-acts' },
        this.button('try', '지어 보기', () => void this.tryOut(), { disabled: !!busy || !ok }),
        this.button('open', '이 장으로 보기', () => void this.build(), { disabled: !!busy || !ok || halted.length > 0 }),
        this.button('gather', '여러 현장 함께 재단에 더하기', () => void this.build(true), { disabled: !!busy || !ok || halted.length > 0 }),
        this.button('reset', '처음대로', () => void this.edit((k) => { Object.assign(k, { ...freshInside(), unit: k.unit, least: k.least }); }, 'try'), { disabled: !!busy || !changesInside(this.kept) })),
      said,
      ...(busy === 'make' ? [h('progress', { max: 1, 'aria-label': '가구를 짓는 중…', style: 'width:100%' })] : []),
    ];
  }

  // ───────────────────────── 짓기 ─────────────────────────

  /** 앞의 고침을 지은 가구에서 다시 셈하고 낸다. 열었으면 true */
  async redo(): Promise<boolean> {
    this.opened = true;
    if (!this.read) void this.run();
    await this.last.settled();
    return this.build(false, true);
  }
  private async tryOut(): Promise<void> {
    const made = await this.makeNow();
    this.redraw();
    this.land(made ? 'open' : 'try');
  }
  /** 지금 값으로 짓는다. 못 지었으면 null(까닭은 stuck이나 failed) */
  private async makeNow(): Promise<Made | null> {
    if (this.fresh) return this.fresh;
    const { read, model, unit } = this;
    if (this.busy || !read || !model || !unit) return null;
    if (this.bad.size) { this.failed = ['읽지 못한 칸을 먼저 고치세요.']; return null; }
    const plan = this.plan(read.report);
    const piles = this.stacks(read.report);
    const { stacks, guests } = stacksAsk(piles, unit.unit?.no ?? 0);
    if (plan.lifts.length + plan.slides.length + plan.drops.length + plan.adds.length + piles.filter((p) => p.changed).length === 0) { this.failed = ['바꿀 것을 먼저 넣으세요.']; return null; }
    if (this.wrongs(plan).length + this.stackWrongs(piles).length) { this.failed = ['지을 수 없는 까닭을 먼저 고치세요.']; return null; }
    const turn = ++this.turn;
    const alive = (): boolean => turn === this.turn;
    const { sign } = this;
    [this.busy, this.failed, this.said, this.stuck] = ['make', [], [], null];
    this.redraw();
    try {
      const others = guests.map((no) => { const g = insideBase(model, model.units.find((u) => (u.unit?.no ?? 0) === no)!, this.faces); return { own: g.own, irons: g.irons, right: g.right, front: g.front, leaves: g.leaves.map((l) => l.own), trays: g.trays! }; });
      const ask = { inside: { ...insideBase(model, unit, this.faces), ...(stacks.length ? { stacks, ...(others.length ? { guests: others } : {}) } : {}), lifts: plan.lifts, slides: plan.slides, drops: plan.drops, adds: plan.adds.map((x) => ({ ...x, name: mixText(this.part(x.like)) })) } };
      const file = await this.host.make(ask, (f) => { const bar = this.body?.querySelector('progress'); if (bar && alive()) bar.value = f; });
      if (!alive()) return null;
      this.busy = '';
      if ('why' in file) this.failed = file.why;
      else if (!file.insided) this.failed = ['가구를 짓지 못했습니다.'];
      else if (!file.made) this.stuck = { sign, report: file.insided };
      else return (this.made = { sign, file, ask, report: file.insided });
    } catch (e) {
      console.error(e);
      if (!alive()) return null;
      [this.busy, this.failed] = ['', ['가구를 짓지 못했습니다.']];
    }
    return null;
  }
  /** 열었으면 true. linked: 차례로 짓는 중이라 다른 고침을 다시 부르지 않는다 */
  private async build(gather = false, linked = false): Promise<boolean> {
    const { read } = this;
    if (this.busy || !read) return false;
    const plan = this.plan(read.report);
    if (!linked && changesInside(this.kept) && !this.wrongs(plan).length && !this.stackWrongs(this.stacks(read.report)).length && this.host.chain?.(gather)) return false;
    const made = await this.makeNow();
    if (!made) {
      if (this.stuck) this.failed = ['지을 수 없는 것이 있어 열지 않았습니다. 일부만 바꾼 가구는 내지 않습니다.'];
      this.redraw();
      return false;
    }
    const name = mixText(joinMixed([[F(baseName(this.d.name).replace(/\.[^./\\]+$/, ''))], ['장 안을 바꾼 것']]));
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

  render(el: HTMLElement): void {
    if (!this.list) return;
    this.bad.clear();
    this.live = h('div', { class: 'paint-live' });
    this.form = h('div', {});
    this.body = h('div', { class: 'nest hinges inside' },
      hint('칸마다 선반의 높이를 고치고, 선반을 더하거나 빼고, 칸막이를 옮깁니다. 쌓인 서랍은 수를 바꾸고 앞판과 통의 높이를 나눕니다. 문은 떼고 그 자리를 서랍으로 나눕니다. 양쪽 판의 구멍과 홈, 다보와 앞 띠, 선반과 뒤판의 길이, 서랍의 통과 레일, 손잡이가 함께 바뀝니다. 안 되면 까닭을 말하고 열지 않습니다. 모형 파일은 고치지 않습니다.'),
      this.form,
      h('p', { class: 'nest-error', id: 'inside-error', role: 'alert', hidden: true, ...SKIP }),
      this.live);
    el.append(groupSection('장 안의 선반 · 서랍 · 칸막이', this.body));
    this.redraw(true);
    if (this.opened && !this.read && !this.busy && !this.failed.length) void this.run();
  }
}
