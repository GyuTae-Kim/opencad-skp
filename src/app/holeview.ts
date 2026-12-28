/**
 * 625차: 「판 부품」 탭의 「콘센트와 전선 구멍」(누를 때 받는 조각) — 뒤판과 상판, 칸막이에 낼 구멍을 자리로 넣으면, 앞뒤에서 걸리는 부품을 말하고, 뚫은 가구의 부품표 · 치수 도면 · 원판 배치 · 라우터 프로그램을 낸다. 셈은 holejob.ts, 기억은 holestore.ts, 뚫는 것은 워커의 convert/fit.ts다.
 * 전에는 모형에 없는 전선 구멍을 도면에 손으로 적었고, 재단표와 라우터에는 들어가지 않았다.
 *
 * - 자리는 판의 끝에서 구멍의 가운데까지다. 비운 칸은 0이 아니라 넣지 않은 것이라, 다 넣기 전에는 뚫지 않고 무엇이 비었는지 말한다
 * - 뚫을 수 없는 구멍이 하나라도 있으면 열지 않고 까닭을 말한다: 구멍이 빠진 도면으로 판을 자르지 않게
 * - 모형 파일은 고치지 않는다
 * - 628차: 벽에 맞춘 가구에서도 같은 구멍을 쓴다. 기억은 처음 모형의 것 하나이고(keep), 끝이 벽에 맞춰 옮겨졌으면 지금의 끝에서 잰 자리를 보인다. 다른 고침과 이어서 하는 것은 platesview.ts다
 * - 일의 양: 칸을 고칠 때마다 구멍 × 둘레의 부품(holejob.ts)
 */
import { boxOfTris } from '../convert/clash';
import type { MeshFile } from '../convert/rules';
import type { Seen } from '../convert/unmake';
import { type Model, modelFor, partsName } from './checkjob';
import type { SkpDoc } from './doc';
import { h } from './dom';
import { fileText as F, joinMixed, mix, type Mixed } from './filetext';
import { baseName, fmtCount, fmtNum } from './format';
import type { FurnView } from './furnview';
import type { GoodsView } from './goodsview';
import { aslant, blocksOf, type Blocked, centerOf, CLEAR, cutOf, here, type HoleLack, lackOf, type Plank, planksOf, ringOf } from './holejob';
import { type HoleShape, type KeptHole, MOST_HOLE, type N } from './holestore';
import { mixNodes, mixText, uiText } from './i18n';
import { nestLength } from './neststore';
import { unitText } from './owners';
import { groupSection, hint } from './panel';
import { num } from './partscsv';
import { put } from './platetext';
import type { FitAsk, FitStop, PlateList } from './protocol';
import { plainUnit, usesDecimalComma } from './units';

export interface HoleHost {
  goods(): Promise<GoodsView | null>;
  make(ask: FitAsk, step: (f: number) => void): Promise<MeshFile | { why: Mixed }>;
  open(file: MeshFile, name: string, key: string, ask: FitAsk): void;
  gather(file: MeshFile, name: string, key: string, ask: FitAsk): Promise<Mixed | null>;
  light(own: readonly number[]): void;
  /** 628차: 함께 고칠 것이 더 있으면 그것까지 차례로 짓는 일을 맡고 true */
  chain?(gather: boolean): boolean;
  /** 628차: 함께 고칠 것이 있을 때 이 절에 적을 말 */
  note?(): Mixed;
}
const SKIP = { 'data-i18n-skip': '' };
const SHAPE_NAMES: Readonly<Record<HoleShape, string>> = { round: '둥근 구멍', box: '네모난 구멍', soft: '귀가 둥근 네모' };
/** 축마다 처음 끝과 맞은 끝 */
const ENDS = [['왼쪽 끝에서', '오른쪽 끝에서'], ['앞 끝에서', '뒤 끝에서'], ['아래 끝에서', '위 끝에서']] as const;
/** 판의 두께의 축마다: 어떻게 선 판인가, 그림을 보는 쪽, 앞뒤의 이름 */
const STANDS = ['옆을 보는 판', '앞을 보는 판', '누운 판'] as const;
const LOOKS = ['오른쪽에서 봄: 왼쪽이 앞', '앞에서 본 모양', '위에서 봄: 위가 뒤'] as const;
const FACES = [['왼쪽', '오른쪽'], ['앞쪽', '뒤쪽'], ['아래쪽', '위쪽']] as const;
const LACKS: Readonly<Record<HoleLack, string>> = { size: '구멍의 크기를 넣으세요', corner: '귀의 반지름을 넣으세요. 짧은 쪽의 절반까지입니다', place: '두 끝에서의 거리를 넣으세요' };
const STOPS: Readonly<Record<FitStop['why'], string>> = { miss: '그 자리에 판이 없음', edge: '판의 끝에 걸침', hit: '다른 구멍이나 홈에 걸침' };

/** 구멍 하나를 낼 판들과 걸리는 것 */
interface Seated {
  hole: KeptHole;
  lack: HoleLack | null;
  planks: Plank[];
  /** 판마다 지금의 끝에서 잰 것 */
  own: KeptHole[];
  blocks: { plank: Plank; hit: Blocked }[];
}

export class HoleView {
  private list: PlateList | null = null;
  private turn = 0;
  private opened = false;
  private busy: '' | 'look' | 'make' = '';
  private failed: Mixed = [];
  private said: Mixed = [];
  private model: Model | null = null;
  private planks: Plank[] = [];
  /** 비스듬해 고를 수 없는 판의 수 */
  private tilted = 0;
  private holes_: KeptHole[] | null = null;
  private stops: { hole: number; k: number; why: FitStop['why'] }[] = [];
  private readonly bad = new Map<string, string>();
  private body: HTMLElement | null = null;
  private live: { answer: HTMLElement; error: HTMLElement; said: HTMLElement; needs: HTMLButtonElement[] } | null = null;

  /** keep: 넣은 것을 기억하는 데(고친 가구면 처음 모형의 것) */
  constructor(private readonly host: HoleHost, private readonly d: SkpDoc, private readonly furn: FurnView, private readonly keep: FurnView = furn) {}

  set(list: PlateList | null): void {
    this.list = list;
    this.clear();
    if (this.opened && list) void this.run();
  }
  private clear(): void {
    this.turn++;
    [this.model, this.planks, this.busy, this.failed, this.said, this.stops, this.holes_, this.tilted] = [null, [], '', [], [], [], null, 0];
    this.bad.clear();
  }
  /** 가구를 나눈 것이나 앞, 철물에서 세는 것이 달라졌다 */
  regroup(): void {
    this.clear();
    if (this.opened && this.list) void this.run();
  }
  open(): void {
    this.opened = true;
    if (!this.model) void this.run();
  }
  close(): void {
    this.opened = false;
    this.turn++;
    this.busy = '';
  }

  // ───────────────────────── 판 ─────────────────────────

  private async run(): Promise<void> {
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
      this.model = await modelFor(d, list, furn, counted ? goods!.items() : [], alive);
      if (!alive() || !this.model) return;
      this.gather();
    } catch (e) {
      console.error(e);
      if (!alive()) return;
      this.failed = ['판을 찾지 못했습니다.'];
    }
    this.busy = '';
    this.draw();
  }
  private gather(): void {
    this.boxes = null;
    this.near.clear();
    ({ planks: this.planks, tilted: this.tilted } = planksOf(this.model!, this.list!, this.furn));
  }
  private get holes(): KeptHole[] {
    return (this.holes_ ??= structuredClone(this.keep.kept?.holes ?? []));
  }
  /** 구멍의 판. all이면 처음 모형의 같은 줄에서 같은 쪽으로 놓인 것 모두: 한 장만 벽에 맞춰 깎였어도 함께다 */
  private planksOf({ id, all }: KeptHole): Plank[] {
    const one = this.planks.find((p) => p.id === id);
    if (!one) return [];
    return all ? this.planks.filter((p) => p === one || (p.like[0] === one.like[0] && p.board.a === one.board.a && Math.abs(p.like[1] - one.like[1]) < 0.2)) : [one];
  }
  /** 그 판의 둘레 CLEAR 안에 든 것들. 장면의 상자로 먼저 거른다: 가구마다 모형 전체를 제 틀로 옮기지 않게 */
  private around(p: Plank): readonly (readonly [number, Seen])[] {
    const had = this.near.get(p.k);
    if (had) return had;
    const { model } = this;
    this.boxes ??= model!.solids.map((s) => boxOfTris(s.tris));
    const b = this.boxes[p.k]!;
    const { sight } = model!.units[p.unit]!;
    const far = (q: typeof b): boolean => [0, 1, 2].some((c) => q[0][c]! > b[1][c]! + CLEAR + 1 || q[1][c]! < b[0][c]! - CLEAR - 1);
    const out = this.boxes.flatMap((q, k): (readonly [number, Seen])[] => (k === p.k || model!.rooms[k] || far(q) ? [] : [[k, sight.of(k)]]));
    this.near.set(p.k, out);
    return out;
  }
  private readonly near = new Map<number, readonly (readonly [number, Seen])[]>();
  private boxes: ReturnType<typeof boxOfTris>[] | null = null;
  private seated(): Seated[] {
    const { model } = this;
    if (!model) return [];
    return this.holes.map((hole): Seated => {
      const planks = this.planksOf(hole);
      const lack = lackOf(hole);
      const own = planks.map((p) => here(hole, p));
      return { hole, lack, planks, own, blocks: lack ? [] : planks.flatMap((plank, k) => {
        return blocksOf(own[k]!, plank.board, centerOf(own[k]!, plank.board), this.around(plank)).map((hit) => ({ plank, hit }));
      }) };
    });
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
  private part(k: number): Mixed {
    const { model, list, furn } = this;
    return model!.irons.get(k) ?? (furn.aparts[model!.aparts[k]![0]!]!.row < 0 ? ['판이 아닌 것'] : partsName(model!, list!, furn, [k]));
  }
  private name(i: number): Mixed {
    return [`구멍 ${fmtCount(i + 1)}`];
  }
  private blockText({ plank: { board }, hit }: Seated['blocks'][number]): Mixed {
    const side = uiText(FACES[board.a][hit.near ? 0 : 1]);
    return mix`${put(this.part(hit.k))}(${F(hit.gap < 0.05 ? mixText(mix`${F(side)}에 닿음`) : mixText(mix`${F(side)}: ${F(this.len(hit.gap))} 떨어짐`))})`;
  }
  /** 구멍 하나의 말: 낼 판과 걸리는 것 */
  private lines({ hole, lack, planks, own, blocks }: Seated, i: number): { text: Mixed; bad: boolean }[] {
    if (!planks.length) return [{ text: mix`${put(this.name(i))}: ${put([hole.id ? '적어 둔 판이 지금의 가구에 없습니다. 낼 판을 다시 고르거나 이 구멍을 빼세요' : '낼 판을 고르세요'])}`, bad: true }];
    if (lack) return [{ text: mix`${put(this.name(i))}: ${F(uiText(LACKS[lack]))}`, bad: true }];
    const [w, tall] = [this.len(hole.w!), hole.shape === 'round' ? '' : this.len(hole.h!)];
    const size: Mixed = hole.shape === 'round' ? [`지름 ${w}`] : [F(`${this.n(hole.w!)} × ${tall}`)];
    const { u, v } = planks[0]!.board;
    /** 벽에 맞춰 끝이 저마다 다르게 옮겨진 판들이면 자리도 저마다다 */
    const at = (k: 'x' | 'y'): string => [...new Set(own.map((x) => this.len(x[k]!)))].join(' / ');
    const lines = planks.map((p, k) => aslant(own[k]!, p.board, this.model!.units[p.unit]!.sight.of(p.k)));
    const slant = lines.flatMap((l) => (l === 'bare' ? [] : l.flatMap((d, c) => (d === null ? [] : [[c, this.len(d)] as const]))));
    const skew = [...new Map(slant.map(([c, d]) => [`${c} ${d}`, mix`${F(uiText(ENDS[c ? v : u][+hole.far[c]]!))} ${F(d)}`])).values()];
    const said = joinMixed([size, ...(hole.shape === 'soft' ? [[`귀의 반지름 ${this.len(hole.r!)}`]] : []), mix`${F(uiText(ENDS[u][+hole.far[0]]!))} ${F(at('x'))}`, mix`${F(uiText(ENDS[v][+hole.far[1]]!))} ${F(at('y'))}`, planks.length > 1 ? [`판 ${fmtCount(planks.length)}장`] : this.part(planks[0]!.k)]);
    const some = [...new Map(blocks.map((b) => { const m = this.blockText(b); return [mixText(m), m]; })).values()];
    // 판의 밖은 뚫어 보기 전에 안다
    const [tw, th] = [hole.w! / 2, (hole.shape === 'round' ? hole.w! : hole.h!) / 2];
    const out = planks.some(({ board }, k) => { const [cx, cy] = centerOf(own[k]!, board); return cx < tw || cy < th || cx > board.hi[board.u] - board.lo[board.u] - tw || cy > board.hi[board.v] - board.lo[board.v] - th; });
    return [
      { text: mix`${put(this.name(i))}: ${put(said)}`, bad: false },
      ...(skew.length ? [{ text: mix`가장 나온 끝이 아니라 구멍과 같은 줄에서 재면: ${put(joinMixed(skew))}`, bad: false }] : []),
      ...(!this.stops.some((s) => s.hole === i) && (out || lines.includes('bare')) ? [{ text: [out ? STOPS.edge : STOPS.miss] as Mixed, bad: true }] : []),
      ...(some.length ? [{ text: mix`그 자리에 걸리는 것: ${put(joinMixed(some, ', '))}`, bad: true }] : []),
      ...this.stops.filter((s) => s.hole === i).map((s) => ({ text: mix`뚫지 못함: ${put(this.part(s.k))} · ${F(uiText(STOPS[s.why]))}`, bad: true })),
    ];
  }

  // ───────────────────────── 고치기 ─────────────────────────

  private remind(said: Mixed = []): void {
    [this.said, this.stops, this.failed] = [said, [], []];
    const l = structuredClone(this.holes);
    void this.keep.remember(() => ({ holes: l.length ? l : undefined }));
  }
  /** 칸의 수나 갈래가 달라졌다: 모두 다시 그리고 그 칸으로 */
  private edit(at: string): void {
    this.remind();
    this.draw();
    this.land(at);
  }
  private fresh(): KeptHole {
    const last = this.holes.at(-1);
    if (last) return { ...structuredClone(last), x: null, y: null };
    const mine = this.planks.filter((p) => !p.loose);
    const one = this.back(mine.length ? mine : this.planks);
    return { id: one.id, shape: 'round', x: null, y: null, w: null, h: null, r: null, far: [false, one.board.a === 2], all: false };
  }
  /** 가장 뒤에 선 앞을 보는 판: 뒤판이다. 없으면 첫 판. 가구에 들지 않은 것들이면 상판부터 */
  private back(l: readonly Plank[]): Plank {
    const slab = l.every((p) => p.loose) ? l.find((p) => p.board.a === 2) : undefined;
    if (slab) return slab;
    return l.reduce<Plank | null>((m, p) => (p.board.a === 1 && (!m || p.board.lo[1] > m.board.lo[1] + 0.1) ? p : m), null) ?? l[0]!;
  }
  /** 628차: 앞의 고침을 지은 가구에서, 적어 둔 구멍을 다시 낸다. 열었으면 true */
  async redo(): Promise<boolean> {
    this.opened = true;
    if (!this.model) await this.run();
    return this.build(false, true);
  }
  /** 열었으면 true. linked: 차례로 짓는 중이라 다른 고침을 다시 부르지 않는다 */
  private async build(gather = false, linked = false): Promise<boolean> {
    if (this.busy || !this.model) return false;
    const all = this.seated();
    const wrong = all.findIndex((s) => s.lack || !s.planks.length);
    if (!all.length || wrong >= 0) { this.failed = all.length ? this.lines(all[wrong]!, wrong)[0]!.text : ['구멍을 하나 더하세요.']; this.refresh(); return false; }
    if (!linked && this.host.chain?.(gather)) return false;
    const { ask, from } = this.ask(all);
    const turn = ++this.turn;
    const alive = (): boolean => turn === this.turn;
    let ok = false;
    [this.busy, this.failed, this.stops, this.said] = ['make', [], [], []];
    this.draw();
    try {
      const got = await this.host.make(ask, (f) => { const bar = this.body?.querySelector('progress'); if (bar && alive()) bar.value = f; });
      if (!alive()) return false;
      this.busy = '';
      if ('why' in got) this.failed = got.why;
      else if (got.fitted?.stops.length) {
        this.stops = got.fitted.stops.map(({ cut, why }) => ({ ...from[cut]!, why }));
        this.failed = [`뚫지 못한 구멍이 ${fmtCount(this.stops.length)}개 있어 열지 않았습니다. 자리나 크기를 고치세요.`];
      } else {
        const name = mixText(joinMixed([[F(baseName(this.d.name).replace(/\.[^./\\]+$/, ''))], ['구멍을 낸 것']]));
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
  /** 뚫을 고리들: 장면의 좌표에 mm를 곱한 것 */
  private ask(all: readonly Seated[]): { ask: FitAsk; from: { hole: number; k: number }[] } {
    const { model } = this;
    const from: { hole: number; k: number }[] = [];
    const cuts = all.flatMap(({ own, planks }, i) => planks.map(({ k, unit, board }, n) => {
      from.push({ hole: i, k });
      return cutOf(own[n]!, board, model!.aparts[k]![0]!, model!.units[unit]!.sight.frame, model!.base, model!.mm);
    }));
    return { ask: { adds: [], cuts }, from };
  }

  // ───────────────────────── 화면 ─────────────────────────

  render(host: HTMLElement): void {
    if (!this.list) return;
    this.body = h('div', { class: 'nest holes' });
    host.append(groupSection('콘센트와 전선 구멍', this.body));
    this.draw();
  }
  private land(key: string): void {
    const to = this.body?.querySelector<HTMLElement>(`[data-hole="${key}"]`);
    to?.focus({ preventScroll: true });
    if (to) queueMicrotask(() => to.scrollIntoView?.({ block: 'nearest' }));
  }
  private button(key: string, name: string, run: () => void, label?: string): HTMLButtonElement {
    const b = h('button', { class: 'mini-btn', type: 'button', 'data-hole': key, disabled: !!this.busy, ...(label ? { 'aria-label': label, 'data-i18n-keep': 'aria-label' } : {}) }, name);
    b.addEventListener('click', run);
    return b;
  }
  private select(key: string, name: Mixed, options: readonly (readonly [string, Mixed])[], value: string, set: (v: string) => void): HTMLElement {
    const x = h('select', { class: 'nest-input', 'data-hole': key, disabled: !!this.busy, ...SKIP }, ...options.map(([v, m]) => h('option', { value: v }, mixText(m))));
    x.value = value;
    x.addEventListener('change', () => set(x.value));
    return h('label', { class: 'nest-field' }, h('span', SKIP, ...mixNodes(name)), x);
  }
  /** 길이의 칸. 비우면 넣지 않은 것이다. zero: 0도 된다(끝에서의 거리) */
  private long(key: string, name: Mixed, value: N, set: (v: N) => void, zero = false): HTMLElement {
    const { per, name: unit } = plainUnit(this.d.units);
    const bad = this.bad.get(key);
    const x = h('input', { type: 'text', class: 'nest-input', 'data-hole': key, autocomplete: 'off', autocapitalize: 'off', spellcheck: 'false', maxlength: '40', inputmode: 'decimal', disabled: !!this.busy, ...(bad === undefined ? {} : { 'aria-invalid': 'true', 'aria-describedby': 'hole-error' }) });
    const show = (v: N): string => (v === null ? '' : num(v / per, 2 + Math.ceil(Math.log10(per)), this.comma));
    x.value = bad ?? show(value);
    x.addEventListener('change', () => {
      const own = x.value.normalize('NFKC').trim();
      const v = own ? nestLength('kerf', this.inch || !/^[\d.,\s]+$/.test(own) ? own : `${own} ${unit}`, this.inch ? 'in' : 'mm', this.comma) : null;
      this.bad.delete(key);
      for (const a of ['aria-invalid', 'aria-describedby']) x.removeAttribute(a);
      if (own && (v === null || v > MOST_HOLE || (!zero && v <= 0))) {
        this.bad.set(key, x.value);
        x.setAttribute('aria-invalid', 'true');
        x.setAttribute('aria-describedby', 'hole-error');
        return this.refresh();
      }
      set(v);
      x.value = show(v);
      this.remind();
      this.refresh();
    });
    return h('label', { class: 'nest-field' }, h('span', SKIP, ...mixNodes(mix`${put(name)}(${F(unit)})`)), x);
  }
  private form(x: KeptHole, i: number): HTMLElement {
    const key = (s: string): string => `${i}-${s}`;
    const { model, planks } = this;
    const seat = planks.find((p) => p.id === x.id);
    const moved = seat ? here(x, seat) : x;
    /** 판이나 재는 끝을 바꿔도 칸에 보이는 수는 그대로다. 기억하는 것은 처음 모형의 끝에서 잰 것이라 다시 옮겨 적는다 */
    const settle = (change: () => void): void => {
      const now = seat ? here(x, seat) : { ...x };
      change();
      const to = planks.find((p) => p.id === x.id);
      const by = to ? here({ ...x, x: 0, y: 0 }, to) : { x: 0, y: 0 };
      [x.x, x.y] = [now.x === null ? null : now.x - by.x!, now.y === null ? null : now.y - by.y!];
    };
    /** 여러 장에 걸친 상판과 필러처럼 어느 가구에도 들지 않은 판은 따로 모은다 */
    const group = (p: Plank): string => (p.loose ? 'loose' : String(p.unit));
    const units = [...model!.units.flatMap(({ unit }, k) => (planks.some((p) => group(p) === String(k)) ? [[String(k), unit ? [F(unitText(unit))] : ['가구']] as const] : [])), ...(planks.some((p) => p.loose) ? [['loose', ['어느 가구에도 들지 않은 판']] as const] : [])];
    const at = seat ? group(seat) : (units[0]?.[0] ?? '0');
    // 넓은 판부터: 앞을 보는 판, 누운 판, 옆을 보는 판
    const rank = [2, 0, 1];
    const some = planks.filter((p) => group(p) === at).sort((p, q) => rank[p.board.a]! - rank[q.board.a]! || (p.board.a === 1 ? q.board.lo[1] - p.board.lo[1] : p.board.lo[p.board.a] - q.board.lo[q.board.a]));
    const { u, v } = seat?.board ?? { u: 0 as const, v: 2 as const };
    const twins = seat ? this.planksOf({ ...x, all: true }).length : 0;
    const all = h('input', { type: 'checkbox', 'data-hole': key('all'), disabled: !!this.busy });
    all.checked = x.all;
    all.addEventListener('change', () => { x.all = all.checked; this.edit(key('all')); });
    const side = (c: 0 | 1, axis: 0 | 1 | 2): HTMLElement => this.select(key(c ? 'fy' : 'fx'), [c ? '위아래나 앞뒤로 재는 끝' : '옆이나 앞뒤로 재는 끝'], ENDS[axis].map((s, k) => [String(k), [s]] as const), String(+x.far[c]), (to) => { settle(() => { x.far[c] = to === '1'; }); this.edit(key(c ? 'fy' : 'fx')); });
    const { shape } = x;
    return h('fieldset', { class: 'nest-lot' }, h('legend', SKIP, ...mixNodes(this.name(i))),
      h('div', { class: 'nest-fields' },
        ...(units.length > 1 ? [this.select(key('unit'), ['가구'], units, at, (to) => { const own = planks.filter((p) => group(p) === to); settle(() => { x.id = (own.find((p) => p.row === seat?.row) ?? this.back(own)).id; }); this.edit(key('unit')); })] : []),
        this.select(key('plank'), ['낼 판'], [...(seat ? [] : [['', ['고르세요']] as const]), ...some.map((p) => [p.id, joinMixed([this.part(p.k), [STANDS[p.board.a]]])] as const)], seat ? x.id : '', (to) => { if (!to) return; settle(() => { x.id = to; }); this.host.light([...model!.aparts[planks.find((p) => p.id === to)!.k]!]); this.edit(key('plank')); }),
        this.select(key('shape'), ['모양'], (Object.keys(SHAPE_NAMES) as HoleShape[]).map((s) => [s, [SHAPE_NAMES[s]]] as const), shape, (to) => { x.shape = to as HoleShape; this.edit(key('shape')); }),
        this.long(key('w'), [shape === 'round' ? '지름' : '폭'], x.w, (n) => { x.w = n; }),
        ...(shape === 'round' ? [] : [this.long(key('h'), ['높이'], x.h, (n) => { x.h = n; })]),
        ...(shape === 'soft' ? [this.long(key('r'), ['귀의 반지름'], x.r, (n) => { x.r = n; })] : []),
        side(0, u), this.long(key('x'), mix`${F(uiText(ENDS[u][+x.far[0]]!))} ${F(uiText('구멍의 가운데까지'))}`, moved.x, (n) => { x.x = n === null || !seat ? n : n - seat.out[x.far[0] ? 1 : 0]; }, true),
        side(1, v), this.long(key('y'), mix`${F(uiText(ENDS[v][+x.far[1]]!))} ${F(uiText('구멍의 가운데까지'))}`, moved.y, (n) => { x.y = n === null || !seat ? n : n - seat.out[x.far[1] ? 3 : 2]; }, true)),
      ...(twins > 1 ? [h('label', { class: 'prow opt' }, all, h('span', { class: 'name', ...SKIP }, ...mixNodes([`같은 판 ${fmtCount(twins)}장 모두에`])))] : []),
      h('div', { class: 'file-acts' },
        this.button(key('del'), '빼기', () => { this.holes.splice(i, 1); for (const k of [...this.bad.keys()]) if (/^\d/.test(k)) this.bad.delete(k); this.edit('add'); }, mixText(mix`${put(this.name(i))}: ${put(['빼기'])}`)),
        ...(seat ? [this.button(key('see'), '3D에서 보기', () => this.host.light(this.planksOf(x).flatMap((p) => model!.aparts[p.k]!)), mixText(mix`${put(this.name(i))}: ${put(['3D에서 보기'])}`))] : [])));
  }
  private draw(): void {
    const { body } = this;
    if (!body || !this.list) return;
    const old = document.activeElement as HTMLElement | null;
    const at = old && body.contains(old) ? old.dataset.hole : undefined;
    const about = hint(`뒤판과 상판, 칸막이에 콘센트와 전선이 지나갈 구멍을 냅니다. 부품표와 치수 도면, 원판 배치, 라우터 프로그램에 함께 들어갑니다. 구멍의 앞이나 뒤 ${this.len(CLEAR)} 안에 다른 부품이 있으면 말합니다. 모형 파일은 고치지 않습니다.`);
    if (!this.model) return body.replaceChildren(about, this.failed.length ? h('p', { class: 'nest-error', role: 'alert', ...SKIP }, ...mixNodes(this.failed)) : h('p', { class: 'cmp-status', role: 'status' }, '구멍을 낼 판을 찾는 중…'));
    if (!this.planks.length) return body.replaceChildren(about, h('p', { class: 'cmp-status', role: 'status' }, '구멍을 낼 판을 찾지 못했습니다.'));
    const needs = [this.button('open', '구멍을 낸 가구로 보기', () => void this.build()), this.button('gather', '여러 현장 함께 재단에 더하기', () => void this.build(true))];
    const live = (this.live = { answer: h('div', {}), needs, error: h('p', { class: 'nest-error', id: 'hole-error', role: 'alert', hidden: true, ...SKIP }), said: h('p', { class: 'cmp-status', role: 'status', ...SKIP }) });
    const note = this.host.note?.() ?? [];
    body.replaceChildren(about, note.length ? h('p', { class: 'hint', ...SKIP }, ...mixNodes(note)) : '',
      ...this.holes.map((x, i) => this.form(x, i)),
      h('div', { class: 'file-acts' }, this.button('add', '구멍 하나 더하기', () => { this.holes.push(this.fresh()); this.edit(`${this.holes.length - 1}-w`); })),
      ...(this.tilted ? [hint(`비스듬히 놓여 끝을 말할 수 없는 판 ${fmtCount(this.tilted)}장은 고를 수 없습니다.`)] : []),
      live.error, live.answer, h('div', { class: 'file-acts' }, ...needs), live.said,
      this.busy === 'make' ? h('progress', { max: 1, 'aria-label': '구멍을 내는 중…', style: 'width:100%' }) : '');
    this.refresh();
    if (at !== undefined && document.activeElement !== old) this.land(at);
  }
  /** 칸은 그대로 두고 답만 */
  private refresh(): void {
    const { live, failed } = this;
    if (!live) return;
    const all = this.seated();
    const wrong = this.bad.size > 0;
    const good = all.filter((s) => !s.lack && s.planks.length);
    const boards = new Map(good.flatMap((s) => s.planks.map((p) => [p.k, p] as const)));
    // 같은 줄의 판마다 그림이 같다: 걸리는 것이 다르면 저마다
    const shown = new Map<string, Plank>();
    for (const p of boards.values()) { const key = JSON.stringify([p.row, all.map((s) => s.planks.includes(p)), all.flatMap((s) => s.blocks.filter((b) => b.plank === p).map((b) => [b.hit.gap.toFixed(1), b.hit.near]))]); if (!shown.has(key)) shown.set(key, p); }
    live.answer.replaceChildren(
      ...(all.length ? [h('h4', { class: 'nest-head' }, '낼 구멍'), h('ul', { class: 'nest-lots hole-said', ...SKIP }, ...all.flatMap((s, i) => this.lines(s, i)).map(({ text, bad }) => h('li', bad ? { class: 'fit-no' } : {}, ...mixNodes(text))))] : []),
      ...[...shown.values()].map((p) => { const pic = h('div', { class: 'hinge-pic hole-pic', 'aria-hidden': 'true' }); /* 수와 좌표뿐이다(파일 글 없음) */ pic.innerHTML = this.picture(p, good.filter((s) => s.planks.includes(p))); return h('figure', { class: 'put-pic' }, h('figcaption', SKIP, ...mixNodes(joinMixed([this.part(p.k), [LOOKS[p.board.a]]]))), pic); }));
    live.error.hidden = !wrong && !failed.length;
    live.error.replaceChildren(...mixNodes(wrong ? ['길이를 읽지 못했습니다.'] : failed));
    live.said.replaceChildren(...mixNodes(this.busy === 'make' ? ['구멍을 내는 중…'] : this.said));
    for (const b of live.needs) b.disabled = !!this.busy || !all.length;
  }
  /** 판 하나의 그림: 판의 살과 이미 난 구멍, 앞뒤에 닿은 부품, 낼 구멍과 두 끝에서의 거리 */
  private picture(plank: Plank, own: readonly Seated[]): string {
    const { k, unit, board } = plank;
    const { a, u, v, lo, hi } = board;
    const { model } = this;
    const { sight } = model!.units[unit]!;
    const [w, tall] = [hi[u] - lo[u], hi[v] - lo[v]];
    const f = Math.max(w, tall) / 24;
    const n = (q: number): string => q.toFixed(1);
    const x = (q: number): string => n(q - lo[u]);
    const y = (q: number): string => n(hi[v] - q);
    const { q } = sight.of(k);
    const flat: string[] = [];
    for (let t = 0; t < q.length; t += 9) if ([0, 3, 6].every((c) => q[t + c + a]! > hi[a] - 0.05)) flat.push([0, 3, 6].map((c, i) => `${i ? 'L' : 'M'}${x(q[t + c + u]!)} ${y(q[t + c + v]!)}`).join('') + 'z');
    const near = this.around(plank).flatMap(([, s]) => { const box = [Math.max(s.lo[u], lo[u]), Math.min(s.hi[u], hi[u]), Math.max(s.lo[v], lo[v]), Math.min(s.hi[v], hi[v])] as const; return s.lo[a] > hi[a] + CLEAR || s.hi[a] < lo[a] - CLEAR || box[1] - box[0] < 1 || box[3] - box[2] < 1 ? [] : [`<rect x="${x(box[0])}" y="${y(box[3])}" width="${n(box[1] - box[0])}" height="${n(box[3] - box[2])}"/>`]; });
    const holes = own.map(({ planks, own: all, blocks }) => {
      const hole = all[planks.indexOf(plank)]!;
      const [cx, cy] = centerOf(hole, board);
      const { ring } = ringOf(hole, [cx, cy]);
      const color = blocks.length ? '#c2410c' : '#1d4ed8';
      const [px, py] = [lo[u] + cx, lo[v] + cy];
      const [ex, ey] = [hole.far[0] ? hi[u] : lo[u], hole.far[1] ? hi[v] : lo[v]];
      const dims = `<path d="M${x(ex)} ${y(py)}L${x(px)} ${y(py)}M${x(px)} ${y(ey)}L${x(px)} ${y(py)}" stroke="#334155" stroke-width="${n(f / 12)}" stroke-dasharray="${n(f / 4)}"/><text x="${x((ex + px) / 2)}" y="${n(hi[v] - py - f / 4)}" text-anchor="middle">${this.n(hole.x!)}</text><text x="${n(px - lo[u] + f / 4)}" y="${y((ey + py) / 2)}">${this.n(hole.y!)}</text>`;
      return `<path d="${ring.map((p, i) => `${i ? 'L' : 'M'}${n(p[0])} ${n(tall - p[1])}`).join('')}z" fill="#ffffff" stroke="${color}" stroke-width="${n(f / 6)}"/>${dims}`;
    });
    const pad = 1.2 * f;
    return `<svg viewBox="${n(-pad)} ${n(-pad)} ${n(w + 2 * pad)} ${n(tall + 2 * pad)}" font-size="${n(f)}" fill="#334155"><path d="${flat.join('')}" fill="#e2e8f0"/><rect width="${n(w)}" height="${n(tall)}" fill="none" stroke="#334155" stroke-width="${n(f / 10)}"/><g fill="none" stroke="#94a3b8" stroke-width="${n(f / 12)}" stroke-dasharray="${n(f / 3)}">${near.join('')}</g>${holes.join('')}</svg>`;
  }
}
