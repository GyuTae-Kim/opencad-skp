/**
 * 637차: 「판 부품」 탭의 「짠 문의 홈과 장부」(누를 때 받는 조각) — 울거미로 짠 문을 꼴마다 묶어 울거미의 폭, 사이에 든 울거미의 길이, 알판이나 유리가 홈에 물린 길이와 여유를 보이고, 자르고 나서야 아는 잘못(빠지는 알판, 보이는 길이로 그린 울거미, 꼭 맞는 유리, 홈을 뚫는 컵)을 먼저 찾는다. 보이는 대로만 그린 문이면 홈의 깊이와 여유를 넣어 홈과 장부까지 갖춘 가구를 짓는다. 셈은 doorjob.ts, 기억은 doorstore.ts, 짓는 것은 워커의 convert/doors.ts다.
 * 전에는 그런 문의 부품표가 보이는 길이 그대로라, 가로 울거미가 장부만큼 짧고 알판이 홈에 닿지 않았다.
 *
 * - 홈의 깊이와 여유, 장부의 길이는 앱이 짐작하지 않는다. 비었으면 짓지 않고, 견줄 값이 비었으면 보지 않았다고 말한다
 * - 안 되면 열지 않는다: 홈의 앞뒤 살이 얇음, 이미 홈이나 턱이 있는 울거미, 컵이 새 홈에 걸림. 가운데 가로대나 살이 있는 문에는 아직 홈을 넣지 않고 그렇다고 말한다
 * - 넣은 것은 처음 모형의 기억 하나다(keep). 차례는 deeds.ts
 * - 모형 파일은 고치지 않는다
 */
import type { Odd } from '../convert/frames';
import type { MeshFile } from '../convert/rules';
import { pace } from './apartmesh';
import { LastRun, type Model, modelFor, settled } from './checkjob';
import type { SkpDoc } from './doc';
import { blindsOf, type Cut, doorsAsk, type Flaw, type Kind, kindsOf, MILD, type Plan, planDoors, type Stop } from './doorjob';
import { type Fill, filledDoors, freshDoors, type KeptDoors, type Length } from './doorstore';
import { h } from './dom';
import { fileText as F, joinMixed, mix, type Mixed } from './filetext';
import { baseName, fmtCount, fmtNum } from './format';
import { type N, type Wall, wallsOf } from './frontjob';
import type { FurnView } from './furnview';
import type { GoodsView } from './goodsview';
import { mixNodes, mixText, uiText } from './i18n';
import { readPrice } from './money';
import { unitText } from './owners';
import { groupSection, hint } from './panel';
import { num } from './partscsv';
import { names, put } from './platetext';
import type { FaceReport, FacesAsk, PlateList } from './protocol';
import { noteTexts, type SizeWords, stopText } from './sizetext';
import { plainUnit, usesDecimalComma } from './units';

export interface DoorHost {
  goods(): Promise<GoodsView | null>;
  make(ask: { faces: FacesAsk }, step: (f: number) => void): Promise<MeshFile | { why: Mixed }>;
  open(file: MeshFile, name: string, key: string, ask: { faces: FacesAsk }): void;
  gather(file: MeshFile, name: string, key: string, ask: { faces: FacesAsk }): Promise<Mixed | null>;
  light(own: readonly number[]): void;
  chain?(gather: boolean): boolean;
  note?(): Mixed;
}
const SKIP = { 'data-i18n-skip': '' };
const FAILED = '문을 읽지 못했습니다.';
const PROMISE = '모형의 크기로만 본 것입니다. 나무의 함수율과 접착, 이음의 힘은 보지 않습니다.';
/** 여러 부품인데 가르지 못한 까닭 */
const ODD: Readonly<Record<Odd, string>> = {
  ring: '세로 울거미 둘과 가로 울거미 둘을 가르지 못함',
  miter: '울거미를 비스듬히(연귀로) 맞댐',
  bent: '굽거나 비스듬한 울거미가 있음',
  lost: '어느 칸에도 들지 않는 부품이 있음',
  empty: '울거미 사이에 알판이나 유리가 없음',
};
const FILLS: readonly (readonly ['' | Fill, string])[] = [['', '고르지 않음'], ['solid', '통판(나무를 이어 붙인 판)'], ['sheet', '합판이나 MDF'], ['glass', '유리']];
const HEAD = ['번호', '울거미의 폭', '사이에 든 울거미와 알판', '홈에 물림'] as const;
const CUTS = ['부품', '그린 크기', '자를 크기'] as const;
const MOST = 1e4;
interface Made { sign: string; file: MeshFile; ask: { faces: FacesAsk }; report: FaceReport }

export class DoorView {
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

  constructor(private readonly host: DoorHost, private readonly d: SkpDoc, private readonly furn: FurnView, /** 넣은 것을 기억하는 곳: 고친 가구에서도 처음 모형의 것 하나다 */ private readonly keep: FurnView = furn) {}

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

  private get kept(): KeptDoors {
    return structuredClone(this.keep.kept?.doors ?? freshDoors());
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
      this.walls = walls.filter((w) => w.faces.some((f) => f.frame || f.odd === 'frame'));
    } catch (e) {
      console.error(e);
      if (!alive()) return;
      this.failed = [FAILED];
    }
    this.busy = '';
    this.redraw(true);
  }
  private get wall(): Wall | null {
    const at = this.keep.kept?.doors?.wall ?? null;
    return this.walls?.find((w) => at !== null && w.units.includes(at)) ?? this.walls?.[0] ?? null;
  }
  private plan(wall: Wall): { kinds: Kind[]; lost: ReturnType<typeof kindsOf>['lost'] } & ReturnType<typeof planDoors> {
    const k = this.kept;
    const { kinds, lost } = kindsOf(wall, k.fill, k.len);
    return { kinds, lost, ...planDoors(kinds, k.len, new Set(k.skip)) };
  }
  /** 지금 넣은 값의 글: 지은 것이 낡았는지 본다 */
  private get sign(): string {
    return JSON.stringify([this.keep.kept?.doors ?? null]);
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
  private wallName(w: Wall): Mixed {
    const [first, last] = [w.faces[0]!, w.faces.at(-1)!];
    return first.no === last.no ? this.unitName(first.no) : mix`${put(this.unitName(first.no))} ~ ${put(this.unitName(last.no))}`;
  }
  /** 번호와 크기, 몇 짝인가 */
  private named(kind: Kind, k: number): Mixed {
    return mix`${F(fmtCount(k + 1))}. ${F(`${this.n(kind.size[0])} × ${this.n(kind.size[1])} ${this.unit}`)} (${F(mixText([`${fmtCount(kind.faces.length)}짝`]))})`;
  }
  private flawText(who: ReturnType<typeof put>, { why, by }: Flaw): Mixed {
    const far = F(this.len(by));
    switch (why) {
      case 'bare': return mix`${who}: 홈을 그리지 않아 알판이 보이는 칸만큼뿐임. 홈의 깊이와 여유를 넣으면 자를 크기를 냅니다`;
      case 'buried': return mix`${who}: 알판이 울거미 속으로 ${far} 겹쳐 그려짐(홈이 없음)`;
      case 'apart': return mix`${who}: 알판이 홈에 물리지 않음(${far} 떨어짐)`;
      case 'fall': return mix`${who}: 알판이 한쪽으로 밀리면 맞은편 홈에서 빠짐(${far} 모자람)`;
      case 'slip': return mix`${who}: 알판이 한쪽으로 밀리면 물린 길이가 넣은 값보다 ${far} 모자람`;
      case 'short': return mix`${who}: 사이에 든 울거미가 보이는 길이로만 그려짐. 홈이나 장부에 드는 길이가 없어, 그대로 자르면 짧음(도미노나 나사로 맞대면 그대로)`;
      case 'sunk': return mix`${who}: 장부를 ${far} 그렸는데 맞은 울거미에 구멍이 없음`;
      case 'tight': return mix`${who}: 알판이 홈의 폭보다 ${far} 두꺼움`;
      case 'swell': return mix`${who}: 통판이 움직일 여유가 두 변을 더해 ${far} 모자람. 여름에 불어 울거미를 벌립니다`;
      case 'glass': return mix`${who}: 유리의 여유가 두 변을 더해 ${far} 모자람`;
      case 'through': return mix`${who}: 경첩의 컵이 알판을 끼운 홈으로 ${far} 뚫고 나감`;
      case 'cup': return mix`${who}: 경첩의 컵과 홈 사이의 살이 넣은 값보다 ${far} 모자람`;
      case 'joint': return mix`${who}: 경첩의 컵이 이음의 장부와 높이가 ${far} 겹침`;
      case 'screw': return mix`${who}: 경첩의 나사가 이음의 장부와 높이가 ${far} 겹침`;
      default: return mix`${who}: 뒤가 트인 턱이라 눌러 줄 쫄대가 있어야 함`;
    }
  }
  private stopText(who: ReturnType<typeof put>, { why, by }: Stop): Mixed {
    const far = F(this.len(by));
    switch (why) {
      case 'room': return mix`${who}: 여유가 홈의 깊이보다 작아야 알판이 물림`;
      case 'deep': return mix`${who}: 홈이 울거미의 폭에 견줘 ${far} 깊음`;
      case 'lip': return mix`${who}: 홈의 앞이나 뒤에 남는 살이 ${far} 모자람`;
      case 'ten': return mix`${who}: 장부가 울거미의 폭에 견줘 ${far} 긺`;
      case 'shy': return mix`${who}: 어깨와 홈을 빼면 장부의 폭이 ${far} 모자람`;
      default: return mix`${who}: 경첩의 컵이 새로 팔 홈에 ${far} 걸림`;
    }
  }
  private halts(r: FaceReport): Mixed[] {
    return r.halts.map(({ why, i, by }) => {
      const who = put(this.part(i));
      switch (why) {
        case 'plain': return mix`${who}: 네모난 막대가 아니라 홈을 새로 파지 못함(이미 홈이나 턱, 따낸 자리가 있음)`;
        case 'lip': return mix`${who}: 홈의 앞이나 뒤에 남는 살이 ${F(this.len(by))} 모자람`;
        default: return mix`${who}: 경첩의 컵이나 손잡이 구멍이 새로 팔 홈이나 장부 구멍에 걸림`;
      }
    });
  }

  // ───────────────────────── 고치기 ─────────────────────────

  private async edit(f: (k: KeptDoors) => void, again = false, at = ''): Promise<void> {
    await this.keep.remember(() => {
      const k = this.kept;
      f(k);
      return { doors: filledDoors(k) ? k : undefined };
    });
    this.said = [];
    this.failed = [];
    this.redraw(again);
    if (at) this.land(at);
  }
  private land(key: string): void {
    this.body?.querySelector<HTMLElement>(`[data-door="${key}"]`)?.focus({ preventScroll: true });
  }
  private button(key: string, name: string, run: () => void, more: Record<string, string | boolean | undefined> = {}): HTMLButtonElement {
    const b = h('button', { class: 'mini-btn', type: 'button', 'data-door': key, disabled: this.busy === 'make', ...more }, name);
    b.addEventListener('click', run);
    return b;
  }
  /** 길이의 칸. 비우면 넣지 않은 것이다 */
  private number(key: Length, name: string): HTMLElement {
    const x = h('input', { type: 'text', inputmode: 'decimal', class: 'nest-input', 'data-door': key, maxlength: '12', autocomplete: 'off', spellcheck: 'false' });
    const value: N = this.kept.len[key];
    x.value = value === null ? '' : num(value / this.per, this.inch ? 4 : 2, this.comma);
    x.addEventListener('change', () => {
      const typed = x.value.trim();
      const got = typed ? readPrice(typed, this.comma) : null;
      const v = got === null ? null : Number(got) * this.per;
      const zero = key !== 'deep';
      const why = typed && (v === null || (zero ? v < 0 : v <= 0)) ? (zero ? '값을 읽지 못했습니다. 0이나 0보다 큰 수를 넣으세요.' : '값을 읽지 못했습니다. 0보다 큰 수를 넣으세요.') : v !== null && v > MOST ? `${fmtCount(Math.floor(MOST / this.per))}보다 크지 않은 수를 넣으세요.` : '';
      if (why) this.bad.set(key, why); else this.bad.delete(key);
      if (why) { x.setAttribute('aria-invalid', 'true'); x.setAttribute('aria-describedby', 'door-error'); } else for (const a of ['aria-invalid', 'aria-describedby']) x.removeAttribute(a);
      this.tellBad();
      if (!why) void this.edit((k) => { k.len[key] = v; });
    });
    return h('label', { class: 'nest-field' }, h('span', SKIP, ...mixNodes(mix`${put([name])}(${F(this.unit)})`)), x);
  }
  private tellBad(): void {
    const error = this.body?.querySelector<HTMLElement>('#door-error');
    if (!error) return;
    error.replaceChildren([...this.bad.values()][0] ?? '');
    error.hidden = !this.bad.size;
  }
  private select(key: string, name: Mixed, options: readonly (readonly [string, Mixed])[], value: string, set: (v: string) => void): HTMLElement {
    const x = h('select', { class: 'nest-input', 'data-door': key, ...SKIP }, ...options.map(([v, m]) => h('option', { value: v }, mixText(m))));
    x.value = value;
    x.addEventListener('change', () => set(x.value));
    return h('label', { class: 'nest-field' }, h('span', SKIP, ...mixNodes(name)), x);
  }
  private check(key: string, name: Mixed, on: boolean, set: (on: boolean) => void): HTMLElement {
    const x = h('input', { type: 'checkbox', 'data-door': key });
    x.checked = on;
    x.addEventListener('change', () => set(x.checked));
    return h('label', { class: 'prow opt' }, x, h('span', { class: 'name', ...SKIP }, ...mixNodes(name)));
  }
  private asked(): (Node | string)[] {
    const { walls, wall } = this;
    if (!walls) return [hint(this.failed.length ? FAILED : '문을 읽는 중…')];
    if (!wall) return [hint('여러 부품으로 짠 문이나 서랍 앞판을 찾지 못했습니다. 가구의 앞을 잘못 짚었으면 「치수 도면」에서 앞을 고르세요.')];
    return [
      ...(walls.length > 1 ? [h('div', { class: 'nest-fields' }, this.select('wall', ['어느 벽'], walls.map((w): [string, Mixed] => [String(w.units[0]), this.wallName(w)]), String(wall.units[0]), (v) => void this.edit((x) => { x.wall = Number(v); }, true, 'wall')))] : []),
      h('h4', { class: 'nest-head' }, '넣을 홈과 장부'),
      h('div', { class: 'nest-fields' }, this.number('deep', '홈 깊이'), this.number('room', '알판 끝에서 홈 바닥까지의 여유'), this.number('play', '홈의 폭에 더할 여유'), this.number('ten', '장부의 길이'), this.number('shy', '장부의 바깥쪽 어깨')),
      hint('여유는 한 변의 것입니다. 장부의 길이를 비우거나 홈의 깊이보다 짧게 넣으면, 사이에 드는 울거미의 끝에 홈의 깊이만큼 혀를 냅니다. 홈의 폭은 알판의 두께에 넣은 여유를 더한 것이고, 알판의 두께의 가운데에 섭니다.'),
      h('h4', { class: 'nest-head' }, '견줄 값'),
      h('div', { class: 'nest-fields' }, this.number('hold', '밀려도 물려야 할 길이'), this.number('swell', '통판의 한 변에 둘 여유'), this.number('glass', '유리의 한 변에 둘 여유'), this.number('cup', '컵과 홈 사이에 남길 살'), this.number('screw', '컵의 가운데에서 나사까지의 높이')),
      hint('비운 칸은 보지 않습니다. 통판의 결은 긴 쪽으로 보고, 결에 수직인 쪽의 여유만 견줍니다.'),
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
    const at = old && (live.contains(old) || (form && el?.contains(old))) ? old.dataset.door : undefined;
    if (form) el?.replaceChildren(...this.asked());
    live.replaceChildren(...this.answered());
    if (at) this.land(at);
  }
  private table(kinds: readonly Kind[]): HTMLElement {
    const n = (v: number): string => this.n(v);
    return h('div', { class: 'sets-table row-table', ...SKIP }, h('table', {}, h('thead', {}, h('tr', {}, ...HEAD.map((x) => h('th', { scope: 'col' }, uiText(x))))), h('tbody', {}, ...kinds.map((k, i) => {
      const b = h('button', { class: 'mini-btn', type: 'button' }, fmtCount(i + 1));
      b.setAttribute('aria-label', mixText(this.named(k, i)));
      b.addEventListener('click', () => this.host.light(k.faces.flatMap((f) => f.frame!.own)));
      const { rail } = k;
      const cells: string[] = [
        [[`왼쪽 ${n(k.posts[0])}`], [`오른쪽 ${n(k.posts[1])}`], [`아래 ${n(k.beams[0])}`], [`위 ${n(k.beams[1])}`]].map((x) => mixText(x)).join(' · '),
        [mixText(rail.long - rail.seen > 0.05 ? [`울거미 ${n(rail.long)}(보이는 길이 ${n(rail.seen)})`] : [`울거미 ${n(rail.long)}`]), mixText([`알판 ${k.pane.map(n).join(' × ')}`]), ...(k.panes > 1 ? [mixText([`칸 ${fmtCount(k.panes)}개`])] : [])].join(' · '),
        k.deep === null ? uiText('홈을 그리지 않음') : [[`물림 ${n(k.bite)}`], [`홈 ${n(k.deep)}`], [`여유 ${n(k.room ?? 0)}`]].map((x) => mixText(x)).join(' · '),
      ];
      return h('tr', {}, h('td', { class: 'is-name' }, b, ...(k.faces.length > 1 ? [` ×${fmtCount(k.faces.length)}`] : [])), ...cells.map((c) => h('td', {}, c)));
    }))));
  }
  private cutTable(plans: readonly Plan[]): HTMLElement {
    const size = ([x, y, z]: Cut['was']): string => { const l = [x, y, z].sort((a, b) => b - a); return l.map(this.n).join(' × '); };
    return h('div', { class: 'sets-table row-table door-cuts', ...SKIP }, h('table', {}, h('thead', {}, h('tr', {}, ...CUTS.map((x) => h('th', { scope: 'col' }, uiText(x))))), h('tbody', {}, ...plans.flatMap(({ kind, cuts }) => cuts.map((c) => h('tr', {}, h('td', { class: 'is-name' }, `${mixText(this.part(c.i))}${kind.faces.length > 1 ? ` ×${fmtCount(kind.faces.length)}` : ''}`), h('td', {}, size(c.was)), h('td', {}, c.role === 'post' ? `${size(c.now)} (${uiText('홈 파기')})` : size(c.now))))))));
  }
  private answered(): HTMLElement[] {
    const { busy, failed, wall } = this;
    const said = h('p', { class: 'cmp-status', role: 'status', ...SKIP }, ...mixNodes(busy === 'look' ? ['문을 읽는 중…'] : busy === 'make' ? ['문을 짓는 중…'] : this.said));
    const wrong = failed.length ? [h('p', { class: 'nest-error', role: 'alert', ...SKIP }, ...mixNodes(failed))] : [];
    if (!wall) return [...wrong, said];
    const kept = this.kept;
    const { kinds, lost, plans, need } = this.plan(wall);
    const who = (k: number): ReturnType<typeof put> => put(this.named(kinds[k]!, k));
    const list = (l: readonly (Mixed | HTMLElement)[], cls = ''): HTMLElement => h('ul', { class: `nest-lots${cls}`, ...SKIP }, ...l.map((m) => h('li', {}, ...(m instanceof HTMLElement ? [m] : mixNodes(m)))));
    const told = (mild: boolean): Mixed[] => kinds.flatMap((kind, k) => kind.flaws.filter((f) => MILD.has(f.why) === mild).map((f) => this.flawText(who(k), f)));
    const [flaws, notes] = [told(false), told(true)];
    const unseen = blindsOf(kinds, kept.fill, kept.len).map((x): Mixed => [{ fill: '칸에 든 것을 고르지 않아, 통판과 유리의 여유를 견주지 않음', hold: '밀려도 물려야 할 길이를 넣지 않아, 빠지는지만 봄', swell: '통판의 여유를 넣지 않아 견주지 않음', glass: '유리의 여유를 넣지 않아 견주지 않음', cup: '컵과 홈 사이에 남길 살을 넣지 않아, 컵이 홈을 뚫는지만 봄', screw: '컵에서 나사까지의 높이를 넣지 않아, 나사가 장부에 걸리는지 보지 않음' }[x]]);
    const report = this.report;
    const halted = report ? [...report.stops.map((x) => stopText(x, this.words)), ...this.halts(report)] : [];
    const ready = plans.filter((p) => p.on);
    const stops = plans.flatMap((p, k) => p.stops.map((x) => this.stopText(who(k), x)));
    const able = plans.some((p) => !p.not);
    const skipped = plans.flatMap((p, k) => (p.not === 'inner' ? [mix`${who(k)}: 가운데 가로대나 살이 있는 문에는 아직 홈과 장부를 넣지 않음`] : p.not === 'drawn' ? [mix`${who(k)}: 이미 홈이나 장부를 그려, 그린 대로 둠`] : []));
    const ok = ready.length > 0 && !need.length && !stops.length;
    const note = this.host.note?.() ?? [];
    const look = report && !halted.length ? noteTexts({ ...report, worse: report.worse.filter((x) => x.why !== 'apart') }, this.words) : [];
    return [
      ...(kinds.length ? [h('h4', { class: 'nest-head' }, '짠 문'), this.table(kinds)] : []),
      ...(kinds.length ? [h('div', { class: 'nest-fields' }, ...kinds.map((kind, k) => this.select(`fill-${k}`, mix`${F(fmtCount(k + 1))}. ${put(['칸에 든 것'])}`, FILLS.map(([v, name]): [string, Mixed] => [v, [name]]), kept.fill[kind.key] ?? '', (v) => void this.edit((x) => { for (const f of kind.faces) { if (v) x.fill[f.key] = v as Fill; else delete x.fill[f.key]; } }, false, `fill-${k}`))))] : []),
      ...(lost.length ? [h('h4', { class: 'nest-head' }, '울거미를 가르지 못한 문'), list(lost.map(({ face }) => mix`${put(this.part(face.i))}: ${F(uiText(face.why ? ODD[face.why] : '판이 아닌 것이 섞였거나, 문끼리 경첩으로 이었거나, 큰 것을 덧댐'))}`))] : []),
      ...(kinds.length ? [h('h4', { class: 'nest-head' }, '잘못'), ...(flaws.length ? [list(flaws, ' niche-bad')] : [h('p', {}, '찾은 잘못이 없습니다.')])] : []),
      ...(notes.length ? [h('h4', { class: 'nest-head' }, '살필 것'), list(notes)] : []),
      ...(unseen.length ? [h('h4', { class: 'nest-head' }, '보지 않은 것'), list(unseen)] : []),
      ...(able ? [
        h('h4', { class: 'nest-head' }, '홈과 장부를 넣은 문'),
        ...plans.flatMap((p, k) => (p.not ? [] : [this.check(`on-${k}`, mix`${who(k)}: 홈과 장부를 넣는다`, p.on, (on) => void this.edit((x) => { const keys = p.kind.faces.map((f) => f.key); const rest = x.skip.filter((q) => !keys.includes(q)); x.skip = on ? rest : [...rest, ...keys]; }, false, `on-${k}`))])),
        h('p', { class: stops.length || halted.length ? 'fit-no' : '' }, h('b', {}, !ready.length ? '넣을 문을 고르세요.' : need.length ? '홈의 깊이와 여유를 넣으면 자를 크기를 냅니다.' : stops.length || halted.length ? '이대로는 지을 수 없습니다.' : report ? '지을 수 있습니다.' : '지어 보면 컵과 구멍까지 확인합니다.')),
        ...(stops.length ? [list(stops, ' niche-bad')] : []),
        ...(halted.length ? [list(halted, ' niche-bad')] : []),
        ...(ok ? [this.cutTable(ready)] : []),
        ...(ok && kept.len.play === null ? [hint('홈의 폭에 더할 여유를 넣지 않아, 홈의 폭을 알판의 두께와 같게 합니다.')] : []),
      ] : []),
      ...(skipped.length ? [list(skipped)] : []),
      ...(look.length ? [list(look)] : []),
      h('p', { class: 'hint' }, PROMISE),
      ...(note.length ? [h('p', { class: 'hint', ...SKIP }, ...mixNodes(note))] : []),
      ...wrong,
      ...(able ? [h('div', { class: 'file-acts' },
        this.button('try', '지어 보기', () => void this.tryOut(), { disabled: !!busy || !ok }),
        this.button('open', '이 문으로 보기', () => void this.build(), { disabled: !!busy || !ok || halted.length > 0 }),
        this.button('gather', '여러 현장 함께 재단에 더하기', () => void this.build(true), { disabled: !!busy || !ok || halted.length > 0 }))] : []),
      said,
      ...(busy === 'make' ? [h('progress', { max: 1, 'aria-label': '문을 짓는 중…', style: 'width:100%' })] : []),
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
  private async tryOut(): Promise<void> {
    const made = await this.makeNow();
    this.redraw();
    if (made) this.land('open');
  }
  /** 지금 값으로 짓는다. 못 지었으면 null(까닭은 stuck이나 failed) */
  private async makeNow(): Promise<Made | null> {
    if (this.fresh) return this.fresh;
    const { wall, model } = this;
    if (this.busy || !wall || !model) return null;
    const { plans, need } = this.plan(wall);
    if (this.bad.size) { this.failed = ['읽지 못한 칸을 먼저 고치세요.']; return null; }
    if (need.length || plans.some((p) => p.stops.length) || !plans.some((p) => p.on)) { this.failed = ['지을 수 없는 까닭을 먼저 고치세요.']; return null; }
    const turn = ++this.turn;
    const alive = (): boolean => turn === this.turn;
    const { sign } = this;
    [this.busy, this.failed, this.said, this.stuck] = ['make', [], [], null];
    this.redraw();
    try {
      const ask = { faces: doorsAsk(model, wall, plans, this.kept.len) };
      const file = await this.host.make(ask, (f) => { const bar = this.body?.querySelector('progress'); if (bar && alive()) bar.value = f; });
      if (!alive()) return null;
      this.busy = '';
      if ('why' in file) this.failed = file.why;
      else if (!file.faced) this.failed = ['가구를 짓지 못했습니다.'];
      else if (!file.made) this.stuck = { sign, report: file.faced };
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
    const { plans, need } = this.plan(wall);
    if (!linked && !need.length && plans.some((p) => p.on) && !plans.some((p) => p.stops.length) && this.host.chain?.(gather)) return false;
    const made = await this.makeNow();
    if (!made) {
      if (this.stuck) this.failed = ['지을 수 없는 것이 있어 열지 않았습니다. 일부만 바꾼 가구는 내지 않습니다.'];
      this.redraw();
      return false;
    }
    const name = mixText(joinMixed([[F(baseName(this.d.name).replace(/\.[^./\\]+$/, ''))], ['짠 문에 홈과 장부를 넣은 것']]));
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
    this.body = h('div', { class: 'nest hinges doors-made' },
      hint('울거미로 짠 문마다 울거미의 폭과 길이, 알판이나 유리가 홈에 물린 길이를 모형에서 읽어 자르기 전에 잘못을 찾습니다. 보이는 대로만 그린 문이면 홈의 깊이와 여유를 넣으세요. 홈과 장부까지 갖춘 가구로 짓고 부품마다 자를 크기를 냅니다. 안 되면 까닭을 말하고 열지 않습니다. 모형 파일은 고치지 않습니다.'),
      this.form,
      h('p', { class: 'nest-error', id: 'door-error', role: 'alert', hidden: true, ...SKIP }),
      this.live);
    el.append(groupSection('짠 문의 홈과 장부', this.body));
    this.redraw(true);
    if (this.opened && !this.walls && !this.busy && !this.failed.length) void this.run();
  }
}
