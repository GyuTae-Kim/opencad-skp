/**
 * 636차: 「판 부품」 탭의 「앞판의 줄과 틈 맞추기」(누를 때 받는 조각) — 벽마다 문과 서랍 앞판의 가로 줄과 세로 줄, 틈을 읽어 조금 어긋난 것과 일부러 다른 것을 나눠 보이고, 맞출 장과 틈을 고르면 앞판마다의 새 크기를 낸다. 경첩의 컵과 받침 구멍, 손잡이 구멍, 서랍의 통과 레일이 함께 간 가구를 짓는다. 셈은 frontjob.ts, 기억은 frontstore.ts, 짓는 것은 워커의 convert/fronts.ts다.
 * 전에는 옆 장과 줄이 3 mm 어긋난 것도, 틈이 2와 4로 섞인 것도 달고 나서야 알았고, 앞판을 고치면 경첩 구멍과 레일을 사람이 따로 옮겨야 했다.
 *
 * - 일부러 다르게 한 줄은 저절로 맞추지 않는다. 사람이 하나씩 켠다. 맞추려던 것으로 볼 만큼도 사람이 고친다
 * - 덮는 폭과 컵의 거리의 한계는 비어 있다: 앱이 짐작하지 않고, 비었으면 견주지 않았다고 말한다
 * - 안 되면 열지 않는다: 덮는 폭이 모자람, 컵이 문 끝에 가까움, 통이 앞판 밖으로 나감, 레일이 선반에 걸림, 줄 구멍에 단 받침. 일부만 맞춘 가구는 내지 않는다
 * - 637차: 울거미로 짠 문도 맞춘다. 가운데 가로대와 살이 따라갈 것은 사람이 고르고, 가르지 못한 문은 까닭을 말한다
 * - 넣은 것은 처음 모형의 기억 하나다(keep). 크기나 줄의 폭을 바꾼 가구에서도 그 가구로 다시 셈한다(차례는 deeds.ts)
 * - 모형 파일은 고치지 않는다
 */
import type { MeshFile } from '../convert/rules';
import { pace } from './apartmesh';
import { LastRun, type Model, modelFor, settled } from './checkjob';
import type { SkpDoc } from './doc';
import { h } from './dom';
import { fileText as F, joinMixed, mix, type Mixed } from './filetext';
import { baseName, fmtCount, fmtNum } from './format';
import type { Middle, Odd } from '../convert/frames';
import { type Apart, type Fail, type FacePlan, facesAsk, type Four, type N, type Near, planFaces, type Wall, wallsOf } from './frontjob';
import { filledFront, freshFront, type KeptFront } from './frontstore';
import type { FurnView } from './furnview';
import type { GoodsView } from './goodsview';
import { mixNodes, mixText, uiText } from './i18n';
import { readPrice } from './money';
import { unitText } from './owners';
import { groupSection, hint } from './panel';
import { num } from './partscsv';
import { names, put } from './platetext';
import type { FaceReport, FacesAsk, PlateList } from './protocol';
import { besideOf } from './sizestore';
import { noteTexts, type SizeWords, stopText } from './sizetext';
import { plainUnit, usesDecimalComma } from './units';

export interface FrontHost {
  goods(): Promise<GoodsView | null>;
  make(ask: { faces: FacesAsk }, step: (f: number) => void): Promise<MeshFile | { why: Mixed }>;
  open(file: MeshFile, name: string, key: string, ask: { faces: FacesAsk }): void;
  gather(file: MeshFile, name: string, key: string, ask: { faces: FacesAsk }): Promise<Mixed | null>;
  light(own: readonly number[]): void;
  chain?(gather: boolean): boolean;
  note?(): Mixed;
}
const SKIP = { 'data-i18n-skip': '' };
const FAILED = '앞판을 읽지 못했습니다.';
const PROMISE = '모형의 치수로만 견준 것입니다. 달 때 경첩으로 맞추는 몫은 알지 못합니다. 문이 옆 장이나 벽에 걸리는지는 맞춘 가구의 「만들기 전 점검」에서 봅니다.';
const KEY = '파선이 처음, 푸른 것이 크기나 자리가 달라진 앞판이고, 번호는 표와 같습니다.';
/** 네 칸이면 좁은 탭에서도 넘치지 않는다: 처음과 새 크기는 한 칸에 */
const HEAD = ['번호', '앞판', '새 크기', '옮김'] as const;
/** 637차: 짠 앞판의 울거미를 가르지 못한 까닭 */
const ODD: Readonly<Record<Odd, string>> = {
  ring: '세로 울거미 둘과 가로 울거미 둘을 가르지 못함',
  miter: '울거미를 비스듬히(연귀로) 맞댐',
  bent: '굽거나 비스듬한 울거미가 있음',
  lost: '어느 칸에도 들지 않는 부품이 있음',
  empty: '울거미 사이에 알판이나 유리가 없음',
};
/** 가운데 가로대와 살이 따라갈 것 */
const MIDDLE: readonly (readonly [Middle, string])[] = [['even', '칸을 지금 비율대로 나눔'], ['lo', '아래와 왼쪽에서의 거리를 지킴'], ['hi', '위와 오른쪽에서의 거리를 지킴']];
/** 맞추려던 것으로 볼 만큼의 처음 값: 5 mm, 인치 모형은 3/16 in */
const [NEAR, NEAR_IN, MOST] = [5, 25.4 * 0.1875, 1e4];
interface Made { sign: string; file: MeshFile; ask: { faces: FacesAsk }; report: FaceReport }

export class FrontView {
  private list: PlateList | null = null;
  private turn = 0;
  private opened = false;
  private busy: '' | 'look' | 'make' = '';
  private failed: Mixed = [];
  private said: Mixed = [];
  private model: Model | null = null;
  private walls: Wall[] | null = null;
  private irons: { name: Mixed; own: readonly number[] }[] = [];
  /** 지은 것. 값을 고치면 낡는다(sign) */
  private made: Made | null = null;
  private stuck: { sign: string; report: FaceReport } | null = null;
  private readonly bad = new Map<string, string>();
  private live: HTMLElement | null = null;
  private form: HTMLElement | null = null;
  private body: HTMLElement | null = null;
  private readonly last = new LastRun();

  constructor(private readonly host: FrontHost, private readonly d: SkpDoc, private readonly furn: FurnView, /** 넣은 것을 기억하는 곳: 고친 가구에서도 처음 모형의 것 하나다 */ private readonly keep: FurnView = furn) {}

  set(list: PlateList | null): void {
    this.list = list;
    this.clear();
    if (this.opened && list) void this.run();
  }
  private clear(): void {
    this.turn++;
    [this.walls, this.model, this.made, this.stuck, this.busy, this.failed, this.said] = [null, null, null, null, '', [], []];
  }
  /** 가구를 나눈 것이나 앞, 철물에서 세는 것이 달라졌다 */
  regroup(): void {
    this.clear();
    if (this.opened && this.list) void this.run();
  }
  open(): void {
    this.opened = true;
    if (!this.walls) void this.run();
  }
  close(): void {
    this.opened = false;
    this.turn++;
    this.busy = '';
  }

  // ───────────────────────── 셈 ─────────────────────────

  private get kept(): KeptFront {
    return structuredClone(this.keep.kept?.front ?? freshFront());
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
      const drawn = await modelFor(this.d, this.list, this.furn, this.irons as Parameters<typeof modelFor>[3], alive);
      if (!alive() || !drawn) return;
      const ways = new Map(this.furn.kept?.ways ?? []);
      const { model } = settled(drawn, (key) => ways.get(key) ?? '');
      const walls = await pace(wallsOf(model, (i) => this.furn.markOf(i)), alive);
      if (!alive() || !walls) return;
      this.model = model;
      // 견줄 이웃이 있어야 줄이다
      this.walls = walls.filter((w) => w.faces.length > 1);
    } catch (e) {
      console.error(e);
      if (!alive()) return;
      this.failed = [FAILED];
    }
    this.busy = '';
    this.redraw(true);
  }
  private get wall(): Wall | null {
    const at = this.keep.kept?.front?.wall ?? null;
    return this.walls?.find((w) => at !== null && w.units.includes(at)) ?? this.walls?.[0] ?? null;
  }
  private plan(wall: Wall): FacePlan {
    const k = this.kept;
    return planFaces(wall, { ref: k.ref !== null && wall.units.includes(k.ref) ? k.ref : null, gap: k.gap, limit: k.limit ?? this.near, rows: k.rows, cols: k.cols, hold: k.hold, lap: k.lap, cup: k.cup, turn: new Set(k.turn), middle: k.middle });
  }
  /** 지금 넣은 값의 글: 지은 것이 낡았는지 본다 */
  private get sign(): string {
    return JSON.stringify([this.keep.kept?.front ?? null]);
  }

  // ───────────────────────── 글 ─────────────────────────

  private get comma(): boolean {
    return usesDecimalComma(document.documentElement.lang || 'ko');
  }
  private get inch(): boolean {
    return ['in', 'ft', 'yd'].includes(plainUnit(this.d.units).name);
  }
  private get near(): number {
    return this.inch ? NEAR_IN : NEAR;
  }
  private get per(): number {
    return this.inch ? 25.4 : 1;
  }
  private get unit(): string {
    return this.inch ? 'in' : 'mm';
  }
  private readonly n = (mm: number): string => fmtNum(mm / this.per, this.inch ? 3 : 2);
  private len(mm: number): string {
    return `${this.n(mm)} ${this.unit}`;
  }
  /** 부호를 붙인 길이 */
  private by(mm: number): string {
    return Math.abs(mm) < 0.005 ? this.len(0) : `${mm > 0 ? '+' : '−'}${this.len(Math.abs(mm))}`;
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
  private unitName(no: number): Mixed {
    const unit = this.furn.units.find((u) => u.no === no);
    return unit ? [F(unitText(unit))] : ['가구'];
  }
  /** 번호를 앞에 둔 앞판의 이름 */
  private named(f: number): Mixed {
    return mix`${F(fmtCount(f + 1))}. ${put(this.part(this.wall!.faces[f]!.i))}`;
  }
  private several(l: readonly number[]): ReturnType<typeof put> {
    return put(joinMixed(l.map((f) => this.named(f)), ', '));
  }
  private wallName(w: Wall): Mixed {
    const [first, last] = [w.faces[0]!, w.faces.at(-1)!];
    return first.no === last.no ? this.unitName(first.no) : mix`${put(this.unitName(first.no))} ~ ${put(this.unitName(last.no))}`;
  }
  private nearText({ axis, no, faces, off: [lo, hi] }: Near): Mixed {
    return joinMixed([this.unitName(no), [axis ? '가로 줄' : '세로 줄'], [this.several(faces)], [F(Math.abs(hi - lo) < 0.05 ? this.by(hi) : `${this.by(lo).replace(` ${this.unit}`, '')} ~ ${this.by(hi)}`)]]);
  }
  private apartText({ at, to, faces }: Apart): Mixed {
    const far = this.len(Math.abs(at - to));
    return joinMixed([[this.several(faces)], [at > to ? `옆 장의 줄보다 ${far} 높음` : `옆 장의 줄보다 ${far} 낮음`]]);
  }
  private failText({ why, f, g, by, swap }: Fail): Mixed {
    const [who, far] = [put(this.named(f)), F(this.len(Math.abs(by)))];
    switch (why) {
      case 'frame': { const odd = this.wall!.faces[f]!.why; return odd ? mix`${who}: 여러 부품으로 짠 앞판의 크기를 바꾸지 못함(${F(uiText(ODD[odd]))}). 이 앞판이 든 줄의 「맞춘다」를 끄고, 틈을 넣었으면 비우세요` : mix`${who}: 여러 부품으로 짠 앞판이라 크기를 바꾸지 못함. 이 앞판이 든 줄의 「맞춘다」를 끄고, 틈을 넣었으면 비우세요`; }
      case 'cell': return mix`${who}: 울거미 사이의 칸이 ${far} 모자라게 좁아짐`;
      case 'slot': return mix`${who}: 경첩의 컵이 알판을 끼운 홈에 ${far} 넘게 가까워짐. 컵은 옆판에서의 거리가 정해져 있어 옆으로 옮기지 않음`;
      case 'nose': return mix`${who}: 서랍 통의 앞을 겸하는 판이라 크기를 바꾸지 못함. 이 앞판이 든 줄의 「맞춘다」를 끄고, 틈을 넣었으면 비우세요`;
      case 'tray': return mix`${who}: 뒤에 선 통을 서랍으로 읽지 못해 함께 옮기지 못함. 통이나 레일이 몸통에 닿게 그려졌는지 보거나, 「경첩과 레일은 그대로 두고 앞판만 다시 켠다」를 켜세요`;
      case 'thin': return mix`${who}: 앞판이 너무 작아짐`;
      case 'gap': return mix`${this.several([f, g!])}: 서로 ${far} 겹침`;
      case 'lap': return mix`${who}: 몸통을 덮는 폭이 ${far} 모자람`;
      case 'cup': return mix`${who}: 경첩의 컵이 문 끝에 ${far} 넘게 가까움`;
      default: return swap ? mix`${who}: 서랍 통이 앞판 밖으로 ${far} 나감. 「경첩과 레일은 그대로 두고 앞판만 다시 켠다」를 바꿔 보세요` : mix`${who}: 서랍 통이 앞판 밖으로 ${far} 나감. 통을 낮추거나, 이 앞판이 든 줄의 「맞춘다」를 끄세요`;
    }
  }
  private halts(r: FaceReport): Mixed[] {
    return r.halts.map(({ why, i, j, by }) => {
      const [who, far] = [put(this.part(i)), F(this.len(Math.abs(by)))];
      switch (why) {
        case 'out': return mix`${who}: 구멍이 판의 끝에 걸치거나 ${far} 넘어감`;
        case 'hit': return joinMixed([[who], ['옮긴 구멍이 다른 구멍과 겹치거나 지나침']]);
        case 'bite': return mix`${put(joinMixed([this.part(i), ...(j === undefined ? [] : [this.part(j)])], ', '))}: 서로 ${far} 겹침`;
        case 'raster': return mix`${who}: 경첩의 받침이나 레일을 고른 간격의 줄 구멍에 달아 ${far}만큼은 옮길 수 없음. 「경첩과 레일은 그대로 두고 앞판만 다시 켠다」를 켜세요`;
        case 'mixed': return mix`${who}: 경첩의 받침인지 선반을 붙인 것인지 가릴 수 없는 구멍이 있어 함께 옮기지 못함. 「경첩과 레일은 그대로 두고 앞판만 다시 켠다」를 켜세요`;
        case 'left': return mix`${who}: 서랍 통을 받치고 있는데 레일로 알아보지 못해 함께 옮기지 못함. 레일이면 「철물 목록」에 더하고, 아니면 「경첩과 레일은 그대로 두고 앞판만 다시 켠다」를 켜세요`;
        default: return mix`${who}: 두 앞판이 함께 쓰는 구멍이라 한쪽만 옮길 수 없음. 「경첩과 레일은 그대로 두고 앞판만 다시 켠다」를 켜세요`;
      }
    });
  }
  /** 새로 겹치게 된 다른 가구와 판, 맞던 구멍이 어긋나거나 파고들게 된 자리 */
  private bites(r: FaceReport): Mixed[] {
    const units = new Map(this.furn.units.flatMap((q) => q.own.map((i) => [i, q] as const)));
    const near = besideOf({ near: (r.near ?? []).filter((x) => x.bite), ...(r.rest ? { rest: r.rest } : {}) }, (i) => units.get(i) ?? i).map(({ who }) => mix`${put(typeof who === 'number' ? this.part(who) : [F(unitText(who))])}: 맞춘 앞판과 겹침`);
    return [...near, ...noteTexts({ ...r, short: [], flips: [], opened: [], perched: [], parted: [], off: [], worse: r.worse.filter((x) => x.why !== 'apart') }, this.words)];
  }

  // ───────────────────────── 고치기 ─────────────────────────

  private async edit(f: (k: KeptFront) => void, again = false, at = ''): Promise<void> {
    await this.keep.remember(() => {
      const k = this.kept;
      f(k);
      return { front: filledFront(k) ? k : undefined };
    });
    this.said = [];
    this.failed = [];
    this.redraw(again);
    if (at) this.land(at);
  }
  private land(key: string): void {
    this.body?.querySelector<HTMLElement>(`[data-front="${key}"]`)?.focus({ preventScroll: true });
  }
  private button(key: string, name: string, run: () => void, more: Record<string, string | boolean | undefined> = {}): HTMLButtonElement {
    const b = h('button', { class: 'mini-btn', type: 'button', 'data-front': key, disabled: this.busy === 'make', ...more }, name);
    b.addEventListener('click', run);
    return b;
  }
  /** 길이의 칸. 비우면 넣지 않은 것이다 */
  private number(key: string, name: string, value: N, zero: boolean, set: (v: N) => void): HTMLElement {
    const x = h('input', { type: 'text', inputmode: 'decimal', class: 'nest-input', 'data-front': key, maxlength: '12', autocomplete: 'off', spellcheck: 'false' });
    x.value = value === null ? '' : num(value / this.per, this.inch ? 4 : 2, this.comma);
    x.addEventListener('change', () => {
      const typed = x.value.trim();
      const got = typed ? readPrice(typed, this.comma) : null;
      const v = got === null ? null : Number(got) * this.per;
      const why = typed && (v === null || (zero ? v < 0 : v <= 0)) ? (zero ? '값을 읽지 못했습니다. 0이나 0보다 큰 수를 넣으세요.' : '값을 읽지 못했습니다. 0보다 큰 수를 넣으세요.') : v !== null && v > MOST ? `${fmtCount(Math.floor(MOST / this.per))}보다 크지 않은 수를 넣으세요.` : '';
      if (why) this.bad.set(key, why); else this.bad.delete(key);
      if (why) { x.setAttribute('aria-invalid', 'true'); x.setAttribute('aria-describedby', 'front-error'); } else for (const a of ['aria-invalid', 'aria-describedby']) x.removeAttribute(a);
      this.tellBad();
      if (!why) set(v);
    });
    return h('label', { class: 'nest-field' }, h('span', SKIP, ...mixNodes(mix`${put([name])}(${F(this.unit)})`)), x);
  }
  private tellBad(): void {
    const error = this.body?.querySelector<HTMLElement>('#front-error');
    if (!error) return;
    error.replaceChildren([...this.bad.values()][0] ?? '');
    error.hidden = !this.bad.size;
  }
  private select(key: string, name: string, options: readonly (readonly [string, Mixed])[], value: string, set: (v: string) => void): HTMLElement {
    const x = h('select', { class: 'nest-input', 'data-front': key, ...SKIP }, ...options.map(([v, m]) => h('option', { value: v }, mixText(m))));
    x.value = value;
    x.addEventListener('change', () => set(x.value));
    return h('label', { class: 'nest-field' }, h('span', {}, name), x);
  }
  private check(key: string, name: string, on: boolean, set: (on: boolean) => void, about = ''): HTMLElement {
    const x = h('input', { type: 'checkbox', 'data-front': key, ...(about ? { 'aria-label': about, 'data-i18n-keep': 'aria-label' } : {}) });
    x.checked = on;
    x.addEventListener('change', () => set(x.checked));
    return h('label', { class: 'prow opt' }, x, h('span', { class: 'name', ...SKIP }, ...mixNodes([name])));
  }
  private asked(): (Node | string)[] {
    const { walls, wall } = this;
    if (!walls) return [hint(this.failed.length ? FAILED : '앞판을 읽는 중…')];
    if (!wall) return [hint('나란히 놓인 문이나 서랍 앞판을 찾지 못했습니다. 가구의 앞을 잘못 짚었으면 「치수 도면」에서 앞을 고르세요.')];
    const k = this.kept;
    const length = (key: 'gap' | 'lap' | 'cup' | 'limit') => (v: N): void => void this.edit((x) => { x[key] = v; });
    return [
      h('div', { class: 'nest-fields' },
        ...(walls.length > 1 ? [this.select('wall', '어느 벽', walls.map((w): [string, Mixed] => [String(w.units[0]), this.wallName(w)]), String(wall.units[0]), (v) => void this.edit((x) => { [x.wall, x.ref] = [Number(v), null]; }, true, 'wall'))] : []),
        this.select('ref', '줄을 맞출 장', [['', ['가장 길게 이어진 줄']], ...[...new Set(wall.faces.map((f) => f.no))].map((no): [string, Mixed] => [String(no), this.unitName(no)])], k.ref !== null && wall.units.includes(k.ref) ? String(k.ref) : '', (v) => void this.edit((x) => { x.ref = v ? Number(v) : null; })),
        this.number('gap', '맞출 틈', k.gap, false, length('gap')),
        this.number('limit', '이만큼까지는 맞추려던 것으로 봄', k.limit ?? this.near, false, length('limit')),
        this.number('lap', '몸통을 덮는 폭의 하한', k.lap, true, length('lap')),
        this.number('cup', '컵에서 문 끝까지의 하한', k.cup, true, length('cup')),
        ...(wall.faces.some((f) => f.frame && [...f.frame.v, ...f.frame.h].some((m) => m.inner)) ? [this.select('middle', '짠 문의 가운데 가로대와 살', MIDDLE.map(([v, name]): [string, Mixed] => [v, [name]]), k.middle, (v) => void this.edit((x) => { x.middle = v as Middle; }))] : [])),
      ...(wall.faces.some((f) => f.frame) ? [hint('울거미로 짠 앞판은 울거미의 폭을 그대로 두고, 가로 울거미의 길이와 알판이나 유리의 크기를 홈에 물린 만큼을 지키며 바꿉니다.')] : []),
      hint('틈을 비우면 지금 틈을 두고 줄만 맞춥니다. 틈을 넣으면 나란한 두 앞판 사이를 모두 그 크기로 하고, 사이의 가운데는 지킵니다. 더 많이 어긋난 줄은 일부러 다르게 한 것으로 보고, 아래에서 고른 것만 맞춥니다.'),
      this.check('rows', '가로 줄(윗변과 아랫변)을 맞춘다', k.rows, (on) => void this.edit((x) => { x.rows = on; })),
      this.check('cols', '세로 줄(왼쪽 변과 오른쪽 변)을 맞춘다', k.cols, (on) => void this.edit((x) => { x.cols = on; })),
      this.check('hold', '경첩과 레일은 그대로 두고 앞판만 다시 켠다', k.hold, (on) => void this.edit((x) => { x.hold = on; })),
      hint('끄면 경첩은 문 끝에서의 거리를 지키고 옆판의 받침 구멍과 함께 옮겨 갑니다. 서랍의 통과 레일은 앞판의 아랫변과 함께 갑니다. 옆판을 이미 뚫었거나 줄 구멍에 달면 켜세요.'),
    ];
  }

  // ───────────────────────── 답 ─────────────────────────

  private get fresh(): Made | null {
    return this.made?.sign === this.sign ? this.made : null;
  }
  private get report(): FaceReport | null {
    return this.fresh?.report ?? (this.stuck?.sign === this.sign ? this.stuck.report : null);
  }
  /** form: 넣는 칸까지 다시 그린다 */
  private redraw(form = false): void {
    const { live, form: el } = this;
    if (!live) return;
    const old = document.activeElement as HTMLElement | null;
    const at = old && (live.contains(old) || (form && el?.contains(old))) ? old.dataset.front : undefined;
    if (form) el?.replaceChildren(...this.asked());
    live.replaceChildren(...this.answered());
    if (at) this.land(at);
  }
  private gapText(l: FacePlan['gaps']): string {
    return l.map(({ gap, n }) => `${this.len(gap)} (${mixText([`${fmtCount(n)}곳`])})`).join(' · ');
  }
  /** 아랫변과, 경첩과 통이 함께 옮겨 갈 만큼 */
  private along({ f, by, ups, lift }: FacePlan['moves'][number]): string {
    const x = this.wall!.faces[f]!;
    const l = [...new Set(ups.map((v) => this.by(v)))].filter((v) => v !== this.by(0));
    const edge = uiText('아래쪽 변');
    return [...(by[2] ? [`${edge} ${this.by(by[2])}`] : []), ...(x.hinges.length && l.length ? [`${uiText('경첩')} ${l.join(', ')}`] : []), ...(x.box && !x.box.lost && Math.abs(lift) >= 0.005 ? [`${uiText('통과 레일')} ${this.by(lift)}`] : [])].join(' · ');
  }
  private sizeTable(wall: Wall, plan: FacePlan): HTMLElement {
    const size = ([a, b, c, e]: Four): string => `${this.n(b - a)} × ${this.n(e - c)}`;
    return h('div', { class: 'sets-table row-table', ...SKIP }, h('table', {}, h('thead', {}, h('tr', {}, ...HEAD.map((x) => h('th', { scope: 'col' }, uiText(x))))), h('tbody', {}, ...[...plan.moves].sort((p, q) => p.f - q.f).map((m) => {
      const x = wall.faces[m.f]!;
      const b = h('button', { class: 'mini-btn', type: 'button' }, fmtCount(m.f + 1));
      b.setAttribute('aria-label', mixText(this.named(m.f)));
      b.addEventListener('click', () => this.host.light([x.i]));
      return h('tr', {}, h('td', { class: 'is-name' }, b), ...[mixText(this.part(x.i)), `${size(x.at)} → ${size(x.at.map((v, k) => v + m.by[k]!) as Four)} ${this.unit}`, this.along(m)].map((c) => h('td', {}, c)));
    }))));
  }
  /** 앞에서 본 벽. 이름은 파일의 글이라 그림에 넣지 않는다 */
  private picture(wall: Wall, plan: FacePlan): string {
    const s = (v: number): string => v.toFixed(1);
    const [u0, u1, z0, z1] = [0, 1, 2, 3].map((k) => wall.faces.reduce((m, f) => (k % 2 ? Math.max(m, f.at[k]!) : Math.min(m, f.at[k]!)), k % 2 ? -Infinity : Infinity)) as Four;
    const f = Math.max((u1 - u0) / 32, (z1 - z0) / 24);
    const box = ([a, b, c, e]: Four, more: string): string => `<rect x="${s(a)}" y="${s(z1 - e)}" width="${s(Math.max(0, b - a))}" height="${s(Math.max(0, e - c))}" ${more}/>`;
    const by = new Map(plan.moves.map((m) => [m.f, m.by] as const));
    return `<svg viewBox="${s(u0 - f)} ${s(0 - f)} ${s(u1 - u0 + 2 * f)} ${s(z1 - z0 + 2 * f)}" font-size="${s(f)}" fill="#0f172a" aria-hidden="true">${wall.faces.map((x, k) => {
      const m = by.get(k);
      const now = (m ? x.at.map((v, c) => v + m[c]!) : x.at) as Four;
      return `${box(now, `fill="${m ? '#dbeafe' : '#f1f5f9'}" stroke="${m ? '#1d4ed8' : '#334155'}" stroke-width="${s(f / 14)}"`)}${m ? box(x.at, `fill="none" stroke="#dc2626" stroke-width="${s(f / 16)}" stroke-dasharray="${s(f / 3)}"`) : ''}<text x="${s((now[0] + now[1]) / 2)}" y="${s(z1 - (now[2] + now[3]) / 2 + 0.35 * f)}" text-anchor="middle">${k + 1}</text>`;
    }).join('')}</svg>`;
  }
  private answered(): HTMLElement[] {
    const { busy, failed, wall } = this;
    const said = h('p', { class: 'cmp-status', role: 'status', ...SKIP }, ...mixNodes(busy === 'look' ? ['앞판을 읽는 중…'] : busy === 'make' ? ['앞판을 짓는 중…'] : this.said));
    const wrong = failed.length ? [h('p', { class: 'nest-error', role: 'alert', ...SKIP }, ...mixNodes(failed))] : [];
    if (!wall) return [...wrong, said];
    const plan = this.plan(wall);
    const { near, apart, fails, moves, gaps, after, steps, blinds } = plan;
    const report = this.report;
    const halted = report ? [...report.stops.map((x) => stopText(x, this.words)), ...this.halts(report), ...this.bites(report)] : [];
    const list = (l: readonly (Mixed | HTMLElement)[], cls = ''): HTMLElement => h('ul', { class: `nest-lots${cls}`, ...SKIP }, ...l.map((m) => h('li', {}, ...(m instanceof HTMLElement ? [m] : mixNodes(m)))));
    const line = (keys: readonly string[], text: Mixed, on: boolean): HTMLElement => h('div', {}, h('span', {}, ...mixNodes(text)), this.check(`line-${keys[0]!}`, '맞춘다', on, () => void this.edit((k) => { const rest = k.turn.filter((x) => !keys.includes(x)); k.turn = rest.length < k.turn.length ? rest : [...rest, ...keys]; }, false, `line-${keys[0]!}`), `${mixText(text)}: ${uiText('맞춘다')}`));
    const note = this.host.note?.() ?? [];
    const drilled = report && !halted.length ? report.drilled.map(({ i, n, by }) => joinMixed([this.part(i), [`구멍 ${fmtCount(n)}개를 새 자리에 뚫음`], [F(this.by(by))]])) : [];
    const notes = report && !halted.length ? noteTexts(report, this.words) : [];
    const unseen: Mixed[] = [...(blinds.includes('lap') ? [['몸통을 덮는 폭의 하한을 넣지 않아, 덮지 못하게 되는지만 봄'] as Mixed] : []), ...(blinds.includes('cup') ? [['컵에서 문 끝까지의 하한을 넣지 않아, 컵이 문 끝에 닿는지만 봄'] as Mixed] : [])];
    const ok = moves.length > 0 && !fails.length;
    return [
      h('h4', { class: 'nest-head' }, '틈'),
      h('p', { ...SKIP }, gaps.length ? this.gapText(gaps) : uiText('나란한 앞판 사이를 찾지 못함'), ...(moves.length && gaps.length ? [' ', h('b', {}, `→ ${this.gapText(after)}`)] : [])),
      h('h4', { class: 'nest-head' }, '맞추려다 어긋난 것'),
      ...(near.length ? [list(near.map((x) => line(x.keys, this.nearText(x), x.on)), ' row-holes')] : [h('p', {}, '넣은 만큼 안에서 어긋난 줄이 없습니다.')]),
      ...(apart.length ? [h('h4', { class: 'nest-head' }, '일부러 다르게 한 것으로 본 가로 줄'), hint('저절로 맞추지 않습니다. 켜면 옆 장의 가장 가까운 줄에 맞춥니다.'), list(apart.map((x) => line(x.keys, this.apartText(x), x.on)), ' row-holes')] : []),
      ...(steps.length ? [h('h4', { class: 'nest-head' }, '앞면이 나온 깊이가 다른 이웃'), list(steps.map(({ a, b, by }) => mix`${this.several([a, b])}: ${F(this.len(Math.abs(by)))}`))] : []),
      h('h4', { class: 'nest-head' }, '새 앞판'),
      h('p', { class: fails.length || halted.length ? 'fit-no' : '' }, h('b', {}, !moves.length ? '바꿀 앞판이 없습니다.' : fails.length || halted.length ? '이대로는 지을 수 없습니다.' : report ? '지을 수 있습니다.' : '지어 보면 구멍과 레일까지 확인합니다.')),
      ...(fails.length ? [list(fails.map((x) => this.failText(x)), ' niche-bad')] : []),
      ...(halted.length ? [list(halted, ' niche-bad')] : []),
      ...(moves.length && unseen.length ? [list(unseen)] : []),
      ...(moves.length ? [this.sizeTable(wall, plan)] : []),
      h('div', { class: 'row-pic', 'aria-hidden': 'true', html: this.picture(wall, plan) }),
      hint(KEY),
      ...(drilled.length ? [h('h4', { class: 'nest-head' }, '함께 옮긴 몸통의 구멍'), list(drilled)] : []),
      ...(notes.length ? [h('h4', { class: 'nest-head' }, '살필 것'), list(notes)] : []),
      h('p', { class: 'hint' }, PROMISE),
      ...(note.length ? [h('p', { class: 'hint', ...SKIP }, ...mixNodes(note))] : []),
      ...wrong,
      h('div', { class: 'file-acts' },
        this.button('try', '지어 보기', () => void this.tryOut(), { disabled: !!busy || !ok }),
        this.button('open', '이 앞판으로 보기', () => void this.build(), { disabled: !!busy || !ok || halted.length > 0 }),
        this.button('gather', '여러 현장 함께 재단에 더하기', () => void this.build(true), { disabled: !!busy || !ok || halted.length > 0 })),
      said,
      ...(busy === 'make' ? [h('progress', { max: 1, 'aria-label': '앞판을 짓는 중…', style: 'width:100%' })] : []),
    ];
  }

  // ───────────────────────── 짓기 ─────────────────────────

  /** 앞의 고침을 지은 가구에서 다시 셈하고 낸다. 열었으면 true */
  async redo(): Promise<boolean> {
    this.opened = true;
    if (!this.walls) void this.run();
    await this.last.settled();
    return this.build(false, true);
  }
  /** 아무것도 넣지 않고 지으면 그때 본 한계를 적는다: 함께 고치는 것에 들고, 다시 열 때도 같은 줄이다 */
  private async settle(): Promise<void> {
    if (!this.keep.kept?.front) await this.keep.remember(() => ({ front: { ...this.kept, limit: this.near } }));
  }
  private async tryOut(): Promise<void> {
    await this.settle();
    const made = await this.makeNow();
    this.redraw();
    if (made) this.land('open');
  }
  /** 지금 값으로 짓는다. 못 지었으면 null(까닭은 stuck이나 failed) */
  private async makeNow(): Promise<Made | null> {
    if (this.fresh) return this.fresh;
    const { wall, model } = this;
    if (this.busy || !wall || !model) return null;
    const plan = this.plan(wall);
    if (this.bad.size) { this.failed = ['읽지 못한 칸을 먼저 고치세요.']; return null; }
    if (plan.fails.length || !plan.moves.length) { this.failed = [plan.fails.length ? '지을 수 없는 까닭을 먼저 고치세요.' : '바꿀 앞판이 없습니다.']; return null; }
    const turn = ++this.turn;
    const alive = (): boolean => turn === this.turn;
    const { sign } = this;
    [this.busy, this.failed, this.said, this.stuck] = ['make', [], [], null];
    this.redraw();
    try {
      const ask = { faces: facesAsk(model, wall, plan, this.kept.middle) };
      const file = await this.host.make(ask, (f) => { const bar = this.body?.querySelector('progress'); if (bar && alive()) bar.value = f; });
      if (!alive()) return null;
      this.busy = '';
      if ('why' in file) this.failed = file.why;
      else if (!file.faced) this.failed = ['가구를 짓지 못했습니다.'];
      else if (!file.made || this.bites(file.faced).length) this.stuck = { sign, report: file.faced };
      else return (this.made = { sign, file, ask, report: file.faced });
    } catch (e) {
      console.error(e);
      if (!alive()) return null;
      [this.busy, this.failed] = ['', ['가구를 짓지 못했습니다.']];
    }
    return null;
  }
  /** 열었으면 true. linked: 차례로 짓는 중이라 다른 고침을 다시 부르지 않는다 */
  private async build(gather = false, linked = false): Promise<boolean> {
    const { wall } = this;
    if (this.busy || !wall) return false;
    await this.settle();
    const { fails, moves } = this.plan(wall);
    if (!linked && !fails.length && moves.length && this.host.chain?.(gather)) return false;
    const made = await this.makeNow();
    if (!made) {
      if (this.stuck) this.failed = ['지을 수 없는 것이 있어 열지 않았습니다. 일부만 바꾼 가구는 내지 않습니다.'];
      this.redraw();
      return false;
    }
    const name = mixText(joinMixed([[F(baseName(this.d.name).replace(/\.[^./\\]+$/, ''))], ['앞판의 줄을 맞춘 것']]));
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
    this.body = h('div', { class: 'nest hinges facing' },
      hint('나란히 놓인 문과 서랍 앞판의 가로 줄과 세로 줄, 틈을 옆 장과 맞춥니다. 조금 어긋난 줄과 섞인 틈을 찾고, 맞출 장과 틈을 고르면 앞판의 새 크기를 냅니다. 경첩과 손잡이 구멍, 서랍의 통과 레일도 함께 옮깁니다. 안 되면 까닭을 말하고 열지 않습니다. 모형 파일은 고치지 않습니다.'),
      this.form,
      h('p', { class: 'nest-error', id: 'front-error', role: 'alert', hidden: true, ...SKIP }),
      this.live);
    el.append(groupSection('앞판의 줄과 틈 맞추기', this.body));
    this.redraw(true);
    if (this.opened && !this.walls && !this.busy && !this.failed.length) void this.run();
  }
}
