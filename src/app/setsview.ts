/**
 * 613차: 「판 부품」 탭의 「철물 구멍의 틀」(누를 때 받는 조각. 틀을 기억해 두었으면 목록과 함께 받는다) — 경첩의 컵과 나사, 레일의 구멍 한 줄처럼 함께 뚫는 구멍을 본보기로 골라 틀로 기억하고, 모든 부품에서 같은 묶음과 빠지거나 어긋난 묶음을 찾는다.
 * 전에는 구멍의 크기와 자리를 목록으로만 보여, 나사 구멍 하나가 빠졌거나 컵이 1 mm 어긋난 것을 사람이 도면마다 견줘야 했다.
 *
 * - 틀은 모형의 구멍에서 고른다. 앱이 넣어 둔 규격은 없다. 이름과 수를 고칠 수 있고, 이 브라우저에 기억하고 파일로 주고받는다(setstore.ts)
 * - 셈은 convert/holesets.ts, 견준 답과 글은 setjob.ts다. 틀을 고치면 바로 다시 견준다
 * - 기준 변은 본보기를 고른 그 창에서만 바꾼다: 어느 구멍에서 온 틀인지는 기억하지 않는다
 * - 줄을 누르면 그 부품을 3D 보기에서 강조한다. 그 자리로 가 보는 것은 「만들기 전 점검」에서 한다
 * - 같은 답을 만들기 전 점검 · 가공 도면 · 가공 합계 · 작업장이 쓴다. 모형을 고치지는 않는다
 */
import { clusters, type Face, type Found, framesOn, type HoleSet, mateOf, onFace, pitchOf, setAt, type SetHole, setsIn, sideOf, stand } from '../convert/holesets';
import { boxOf, pace } from './apartmesh';
import { safeStorage } from './backdrop';
import type { SkpDoc } from './doc';
import { h } from './dom';
import { downloadBlob } from './exporter';
import { fileText as F, joinMixed, mix, type Mixed } from './filetext';
import { fmtCount } from './format';
import type { FurnView } from './furnview';
import type { GoodsView } from './goodsview';
import { mixNodes, mixText, uiText } from './i18n';
import { pickSkp } from './infotab';
import { moreBtn } from './more';
import { nestLength } from './neststore';
import { groupSection, hint } from './panel';
import { noOf } from './partno';
import { num } from './partscsv';
import { names, put } from './platetext';
import { held } from './press';
import type { PlateLay, PlateList, PlateLoop, SizeAsk } from './protocol';
import { boardsOf, faceHoles, type IronBox, lacksOf, matchSets, nameOf, nearby, pairText, piecesOf, rowSaid, type Say, sayFor, type SetsReport, shareOf, specsOf, tagOf } from './setjob';
import { freshName, freshSet, joinSets, loadSets, NAME, readSets, saveSets, setsFile } from './setstore';
import { mmPerSceneUnit, plainUnit, usesDecimalComma } from './units';
import type { WorkGroup } from './worksum';

export interface SetsHost {
  goods(): Promise<GoodsView | null>;
  layAt(row: number, nth: number): PlateLay | null;
  /** 탭을 다시 그린다 */
  show(): void;
  /** 견준 답이 달라졌다: 가공 합계와 점검, 도면이 다시 읽는다 */
  changed(): void;
  /** 그 줄의 부품을 3D 보기에서 강조한다 */
  light(row: number): void;
}
/** 점검이 적을 것 하나. a · b: 놓인 부품(줄과 몇째)이나 철물(든 부품들) */
export interface SetsFind {
  a: { row: number; nth?: number } | { own: readonly number[] };
  b?: { row: number; nth: number };
  text: Mixed;
  value: number;
  /** 모형의 좌표(mm) */
  at?: readonly number[];
}

const SKIP = { 'data-i18n-skip': '' };
/** 한 번에 보이는 줄의 수와, 짝을 찾아 볼 거리(mm) */
const [LINES, WITHIN] = [12, 120];
const COLS = [['d', '지름'], ['depth', '깊이(비우면 뚫림)'], ['u', '변에서'], ['v', '변을 따라']] as const;
type Col = (typeof COLS)[number][0];
const letterOf = (k: number): string => String.fromCharCode(65 + (k % 26)) + (k >= 26 ? String(Math.floor(k / 26) + 1) : '');

export class SetsView {
  private list: PlateList | null = null;
  private shapes: readonly (readonly PlateLoop[])[] = [];
  private sets: HoleSet[];
  private report: SetsReport | null = null;
  private irons: IronBox[] = [];
  private read: ReturnType<typeof boardsOf> | null = null;
  private job: Promise<boolean> | null = null;
  private turn = 0;
  private busy = false;
  /** 틀을 고친 뒤 아직 견주지 않았다 */
  private stale = false;
  /** 다른 묶음에 준 답이 있다 */
  private gave = false;
  private failed = false;
  private lost = false;
  private body: HTMLElement | null = null;
  /** 본보기를 고를 부품의 줄과, 펴 둔 틀, 묶음마다 보인 줄의 수 */
  private from = -1;
  private readonly open = new Set<string>();
  private readonly shown = new Map<string, number>();
  /** 이 창에서 고른 본보기: 기준 변과 짝을 바꾸는 데 쓴다 */
  private readonly samples = new Map<string, { row: number; face: Face; picked: number[]; edge: number }>();
  /** 잘못 친 칸과 그 글 */
  private readonly bad = new Map<string, string>();
  private said: Mixed = [];
  private before: HoleSet[] | null = null;

  constructor(
    private readonly host: SetsHost,
    private readonly d: SkpDoc,
    private readonly furn: Pick<FurnView, 'aparts' | 'ready'>,
  ) {
    this.sets = loadSets(safeStorage());
  }

  set(list: PlateList | null, shapes: readonly (readonly PlateLoop[])[] = []): void {
    this.turn++;
    [this.list, this.shapes, this.report, this.read, this.job, this.failed, this.from] = [list, shapes, null, null, null, false, -1];
    this.samples.clear();
    this.shown.clear();
    this.bad.clear();
    if (list) void this.ready();
  }
  /** 부품 번호만 달라졌다 */
  renumber(): void {
    this.draw();
  }
  /** 철물에서 세는 것이 달라졌다 */
  regroup(): void {
    if (this.list) void this.again();
  }
  /** 623차: 본보기를 고를 부품을 그 줄로 */
  look(row: number): void {
    this.from = row;
  }
  /** 견준 답. 틀이 없으면 셈하지 않는다 */
  ready(): Promise<boolean> {
    return (this.job ??= this.run());
  }
  private again(): Promise<boolean> {
    this.turn++;
    this.job = null;
    return this.ready();
  }
  private async run(): Promise<boolean> {
    const { list, turn, d, host } = this;
    if (!list) return false;
    const alive = (): boolean => turn === this.turn;
    [this.busy, this.failed] = [true, false];
    try {
      this.read ??= boardsOf(list, this.shapes);
      const mm = mmPerSceneUnit(d.scene.units);
      const pieces = piecesOf(list, this.read.boards, (row, nth) => host.layAt(row, nth), mm);
      // 철물은 틀에 이을 때나 고를 때만 센다
      if (this.sets.length && (await this.furn.ready()) && alive()) {
        const goods = await host.goods();
        if (goods && (await goods.ready()) && alive()) this.irons = goods.loads().flatMap((k) => k.items.map(({ own }): IronBox => {
          const boxes = own.map((i) => boxOf(d, this.furn.aparts[i]!));
          return { key: k.key, name: k.name, own, lo: [0, 1, 2].map((c) => mm * boxes.reduce((m, b) => Math.min(m, b.min[c]!), Infinity)) as [number, number, number], hi: [0, 1, 2].map((c) => mm * boxes.reduce((m, b) => Math.max(m, b.max[c]!), -Infinity)) as [number, number, number] };
        }));
      }
      if (!alive()) return false;
      const got = await pace(matchSets(structuredClone(this.sets), this.read, pieces, this.irons), alive);
      if (!got || !alive()) return false;
      this.report = got;
      this.stale = false;
    } catch (e) {
      console.error(e);
      if (!alive()) return false;
      [this.report, this.failed] = [null, true];
    }
    this.busy = false;
    this.draw();
    // 틀이 없는 동안에는 다른 묶음에 줄 것도 달라질 것도 없다
    if (this.sets.length || this.gave) this.host.changed();
    this.gave = this.sets.length > 0;
    return !!this.report;
  }

  // ───────────────────────── 다른 묶음에 주는 것 ─────────────────────────

  get count(): number {
    return this.sets.length;
  }
  /** 틀이 달라졌는지(작업 묶음이 다시 만들지 본다) */
  sign(): string {
    return JSON.stringify([this.sets, !!this.report]);
  }
  private get say(): Say {
    return sayFor(this.d.units);
  }
  /** 그 부품에 든 묶음들의 글. 틀이 없거나 아직 견주지 않았으면 빈 목록 */
  told(row: number): Mixed[] {
    return this.report && this.sets.length ? rowSaid(this.report, row, this.say) : [];
  }
  /** 614차: 모은 현장에 담을 것: 이 모형에서 쓰인 틀과 줄마다의 묶음(told와 같은 답). 틀이 없거나 견주지 못했으면 null */
  async given(): Promise<Pick<SetsReport, 'sets' | 'found'> | null> {
    if (!this.sets.length) return null;
    await this.ready();
    return this.report && !this.stale ? { sets: this.report.sets, found: this.report.found } : null;
  }
  /** 614차: 찾은 묶음마다 구멍의 자리(모형의 좌표 mm). 두 부품에 걸친 짝은 하나로. 치수를 바꿀 때 함께 옮긴다 */
  async spots(): Promise<SizeAsk['kits']> {
    if (!this.sets.length || !(await this.ready())) return [];
    const { found, pieces, pairs, sets } = this.report!;
    const at = (piece: number, k: number): number[] => found[k]!.spots.flatMap((s) => (s.at < 0 ? [] : stand(pieces[piece]!.pose, s.p)));
    const paired = new Set(pairs.flatMap((x) => (x.a && x.b?.found !== undefined ? [`${x.a.piece} ${x.a.found}`, `${x.b.piece} ${x.b.found}`] : [])));
    return [
      ...pairs.flatMap((x) => (x.a && x.b?.found !== undefined ? [{ at: [...at(x.a.piece, x.a.found), ...at(x.b.piece, x.b.found)] }] : [])),
      ...found.flatMap((f, k) => pieces.flatMap((p, piece) => (p.board.row === f.row && !paired.has(`${piece} ${k}`) ? [{ at: at(piece, k), ...(sets[f.set]!.pitch && !f.mate ? { run: true as const } : {}) }] : []))),
    ];
  }
  /** 가공 합계에 더할 줄들: 틀마다 묶음의 수(부품의 개수를 곱한 것)와, 어느 틀에도 들지 않은 구멍 */
  sums(count: (row: number) => number): WorkGroup | null {
    const { report, list } = this;
    if (!report || !list || !this.sets.length) return null;
    // 614차: 놓인 자리마다 다른 틀인 묶음은 틀마다 나눠 센다. 그 부품의 일부만 세는 중이면 어느 것인지 알 수 없어 두 이름으로 둔다
    const kinds = new Map<string, { sets: number[]; mate: boolean; own: [f: Found, n: number][] }>();
    this.sets.forEach((s, set) => [false, ...(s.mate ? [true] : [])].forEach((mate) => kinds.set(`${set} ${mate}`, { sets: [set], mate, own: [] })));
    for (const f of report.found) {
      const n = count(f.row);
      const l = setsIn(f);
      if (!n) continue;
      const parts: [number[], number][] = l.length > 1 && n === list.rows[f.row]!.count ? l.map((set) => [[set], shareOf(f, set, n)]) : [[l, n]];
      for (const [sets, k] of parts) {
        const key = `${sets.join('+')} ${f.mate}`;
        const had = kinds.get(key) ?? { sets, mate: f.mate, own: [] };
        kinds.set(key, had);
        had.own.push([f, k]);
      }
    }
    const lines = [...kinds.values()].flatMap(({ sets, mate, own }) => {
      const s = this.sets[sets[0]!]!;
      const total = own.reduce((n, x) => n + x[1], 0);
      const look = own.reduce((n, [f, k]) => n + (lacksOf(report, f, this.say).length ? k : 0), 0);
      const name: Mixed = mate ? mix`${F(nameOf(this.sets, sets))} 짝` : [F(nameOf(this.sets, sets))];
      return total ? [{ key: `set ${sets.map((k) => this.sets[k]!.id).join('+')} ${mate}`, say: (): Mixed => joinMixed([[put(name)], ...(s.pitch && !mate ? [] : [[`한 묶음에 구멍 ${fmtCount((mate ? s.mate!.side : s.side).holes.length)}개`]]), ...(look ? [[`틀과 다른 묶음 ${fmtCount(look)}개`]] : [])]), count: total, rows: [...new Set(own.map(([f]) => f.row))] }] : [];
    });
    const rest = report.left.flatMap((l, row) => (l.length && count(row) ? [row] : []));
    if (rest.length) lines.push({ key: 'set rest', say: () => ['어느 틀에도 들지 않는 구멍'], count: rest.reduce((n, row) => n + report.left[row]!.length * count(row), 0), rows: rest });
    return lines.length ? { title: '철물 구멍의 묶음', lines } : null;
  }
  /** 점검에 적을 것과, 무엇을 보았는지 */
  async finds(): Promise<{ finds: SetsFind[]; seen: Mixed[] } | null> {
    if (!this.sets.length) return null;
    await this.ready();
    const { report: r, say } = this;
    if (!r) return { finds: [], seen: [['철물 구멍을 틀과 견주지 못함']] };
    const at = (piece: number): { row: number; nth: number } => ({ row: r.pieces[piece]!.board.row, nth: r.pieces[piece]!.nth });
    const finds: SetsFind[] = [];
    for (const f of r.found) for (const x of lacksOf(r, f, say)) {
      const own = r.pieces.filter((p) => p.board.row === f.row);
      const text = joinMixed([[put(tagOf(r, f))], [put(x.text)]]);
      if (!own.length) finds.push({ a: { row: f.row }, text, value: x.value });
      for (const p of own) finds.push({ a: { row: f.row, nth: p.nth }, text, value: x.value, at: stand(p.pose, x.p) });
    }
    for (const x of r.pairs) {
      const got = pairText(r, x, say);
      if (!got) continue;
      const [a, b] = [x.a ?? x.b!, x.a && x.b];
      finds.push({ a: at(a.piece), ...(b ? { b: at(b.piece) } : {}), text: joinMixed([[put(this.half(r, x))], [put(got.text)]]), value: got.value, at: x.at });
    }
    for (const x of r.irons) finds.push({ a: x.iron ? { own: x.iron.own } : at(x.a!.piece), text: joinMixed([[F(r.sets[x.set]!.name)], [x.iron ? '철물이 있는 자리에 구멍이 없음' : '구멍이 있는 자리에 철물이 없음']]), value: 0, at: x.at });
    const left = r.left.reduce((n, l, row) => n + l.length * this.list!.rows[row]!.count, 0);
    return { finds, seen: [[`틀 ${fmtCount(r.sets.length)}개로 부품 ${fmtCount(r.boards.filter((b) => b.drills.length).length)}종의 구멍을 봄`], ...(r.pairs.length ? [[`두 부품에 걸친 짝 ${fmtCount(r.pairs.length)}곳`]] : []), ...(left ? [[`어느 틀에도 들지 않는 구멍 ${fmtCount(left)}개`]] : []), ...(r.dim ? [[`읽지 못한 가공이 있어 다 보지 못한 부품 ${fmtCount(r.dim)}종`]] : [])] };
  }
  /** 짝의 이름: 어느 쪽만 있는지 */
  private half({ sets }: SetsReport, x: { set: number; a?: unknown; b?: unknown; or?: readonly number[] }): Mixed {
    const name = F(nameOf(sets, x.or ?? [x.set]));
    return x.a ? [name] : mix`${name} 짝`;
  }

  // ───────────────────────── 고치기 ─────────────────────────

  private comma(): boolean {
    return usesDecimalComma(document.documentElement.lang);
  }
  private get inch(): boolean {
    return ['in', 'ft', 'yd'].includes(plainUnit(this.d.units).name);
  }
  /** 고친 틀을 기억하고 다시 견준다 */
  private keep(said: Mixed = []): void {
    this.lost = !saveSets(safeStorage(), this.sets);
    this.said = said;
    this.stale = true;
    void this.again();
    this.draw();
  }
  private add(row: number, face: Face, picked: number[]): void {
    const got = sideOf(this.read!.boards[row]!, face, picked);
    if (!got) return;
    let k = 0;
    while (this.sets.some((s) => s.name === uiText(`틀 ${letterOf(k)}`))) k++;
    const pitch = pitchOf(got.side);
    const id = freshSet(this.sets);
    const edge = this.edges(row, face, picked).findIndex((x) => x === got.side.holes[0]!.u);
    this.sets.push({ id, name: uiText(`틀 ${letterOf(k)}`), side: got.side, hand: false, ...(pitch ? { pitch } : {}) });
    this.samples.set(id, { row, face, picked, edge });
    this.open.clear();
    this.open.add(id);
    this.before = null;
    this.keep(['틀을 더했습니다. 이름을 붙이고 수를 확인하세요.']);
    const name = this.body?.querySelector<HTMLInputElement>(`[data-sets="name-${id}"]`);
    name?.focus({ preventScroll: true });
    name?.select();
    name?.scrollIntoView?.({ block: 'nearest' });
  }
  /** 본보기에서 네 변마다의 거리(첫 구멍까지) */
  private edges(row: number, face: Face, picked: readonly number[]): number[] {
    const b = this.read!.boards[row]!;
    return framesOn(b.size, face).map((_, k) => sideOf(b, face, picked, k)!.side.holes[0]!.u);
  }
  /** 본보기를 고른 부품에서 놓인 판 하나와 틀의 놓인 법 */
  private seat(set: number, id: string): { piece: number; found: Found } | null {
    const { report } = this;
    if (!report) return null;
    const own = report.found.filter((f) => setsIn(f).includes(set) && !f.mate && f.spots.every((s) => s.at >= 0 && !s.by));
    const sample = this.samples.get(id);
    const found = own.find((f) => f.row === sample?.row) ?? own[0];
    const piece = found ? report.pieces.findIndex((p, k) => p.board.row === found.row && setAt(found, k) === set) : -1;
    return found && piece >= 0 ? { piece, found } : null;
  }

  // ───────────────────────── 화면 ─────────────────────────

  render(host: HTMLElement): void {
    if (!this.list) return;
    this.body = h('div', { class: 'nest sets cmp-list' });
    host.append(groupSection('철물 구멍의 틀', this.body));
    this.draw();
  }
  private button(key: string, name: string | Mixed, run: () => void, attrs: Record<string, string> = {}): HTMLButtonElement {
    const b = h('button', { class: 'mini-btn', type: 'button', 'data-sets': key, ...attrs, ...(typeof name === 'string' ? {} : SKIP) }, ...(typeof name === 'string' ? [name] : mixNodes(name)));
    b.addEventListener('click', run);
    return b;
  }
  private check(key: string, name: string, on: boolean, set: (on: boolean) => void): HTMLElement {
    const x = h('input', { type: 'checkbox', 'data-sets': key });
    x.checked = on;
    x.addEventListener('change', () => set(x.checked));
    return h('label', { class: 'prow opt' }, x, h('span', { class: 'name' }, name));
  }
  private select(key: string, name: string, options: readonly (readonly [string, Mixed])[], value: string, set: (v: string) => void): HTMLElement {
    const x = h('select', { class: 'nest-input', 'data-sets': key, ...SKIP }, ...options.map(([v, m]) => h('option', { value: v }, mixText(m))));
    x.value = value;
    x.addEventListener('change', () => set(x.value));
    return h('label', { class: 'nest-field' }, h('span', {}, name), x);
  }
  /** 줄이 많으면 나눠 보인다 */
  private rows(key: string, count: number, one: (k: number) => HTMLElement): HTMLElement[] {
    const ul = h('ul', { class: 'sums-list sets-list' });
    const to = Math.min(this.shown.get(key) ?? LINES, count);
    const add = (k: number): HTMLElement => { const li = one(k); ul.append(li); return li.querySelector<HTMLElement>('button') ?? li; };
    for (let k = 0; k < to; k++) add(k);
    const more = moreBtn(count, to, LINES, (from, end) => {
      this.shown.set(key, end);
      const first = add(from);
      for (let k = from + 1; k < end; k++) add(k);
      return first;
    });
    return [ul, ...(more ? [more] : [])];
  }
  private partName(row: number): Mixed {
    const { rows } = this.list!;
    return mix`${put([`${noOf(rows, row)}번`])} ${put(names(rows[row]!))}`;
  }

  private draw(): void {
    if (held(this, () => this.draw())) return;
    const { body } = this;
    if (!body) return;
    const old = document.activeElement as HTMLElement | null;
    const at = body.contains(old) ? old!.dataset.sets : undefined;
    const { read, sets } = this;
    const error = this.bad.size ? '지름은 0보다 큰 길이로, 다른 칸은 길이로 넣으세요.' : this.failed ? '구멍을 견주지 못했습니다.' : '';
    body.replaceChildren(
      hint('경첩의 컵과 나사 구멍, 레일의 구멍 한 줄처럼 함께 뚫는 구멍을 모형에서 하나 골라 틀로 기억하면, 모든 부품에서 같은 묶음과 빠지거나 어긋난 묶음을 찾습니다. 앱이 넣어 둔 규격은 없습니다.'),
      h('p', { class: 'cmp-status', role: 'status', ...SKIP }, ...mixNodes(this.said.length ? this.said : this.busy ? ['구멍을 견주는 중…'] : sets.length ? [`기억한 틀 ${fmtCount(sets.length)}개`] : ['기억한 틀이 없습니다.'])),
      ...(this.lost ? [h('p', { class: 'nest-error' }, '틀을 이 브라우저에 기억하지 못했습니다. 이 창에서만 씁니다.')] : []),
      h('p', { class: 'nest-error', id: 'sets-error', role: 'alert', hidden: !error }, error),
      ...sets.map((s, k) => this.one(s, k)),
      ...(read ? [this.sampler()] : []),
      ...this.leftover(),
      h('div', { class: 'file-acts' },
        this.button('save', '틀 저장', () => downloadBlob(new Blob([setsFile(this.sets)], { type: 'application/json' }), 'hole-templates.json'), sets.length ? {} : { disabled: '' }),
        this.button('load', '틀 열기…', () => pickSkp(this.body!.querySelector<HTMLElement>('[data-sets="load"]')!, (f) => void this.take(f), '.json,application/json')),
        ...(this.before ? [this.button('undo', '되돌리기', () => { this.sets = this.before!; this.before = null; this.keep(['앞의 틀로 되돌렸습니다.']); })] : [])),
      hint('0.15 mm까지는 같은 자리로 보고, 8 mm까지 벗어난 것은 어긋난 구멍으로 봅니다. 돌리거나 뒤집은 부품도 같은 틀로 봅니다. 두 부품에 걸친 짝은 모형에 놓인 자리에서 봅니다. 모형은 고치지 않습니다.'),
    );
    if (at !== undefined && document.activeElement !== old) [...body.querySelectorAll<HTMLElement>('[data-sets]')].find((x) => x.dataset.sets === at)?.focus({ preventScroll: true });
  }
  private async take(file: File): Promise<void> {
    let got: HoleSet[] | null = null;
    try {
      got = readSets(await file.text());
    } catch (e) {
      console.error(e);
    }
    if (!got) {
      this.said = ['이 앱에서 저장한 틀 파일이 아니거나 읽을 틀이 없습니다. 바뀐 것은 없습니다.'];
      return this.draw();
    }
    const { sets, added } = joinSets(this.sets, got);
    this.before = added ? this.sets : null;
    this.sets = sets;
    this.keep([added ? `틀 ${fmtCount(added)}개를 더했습니다.` : '파일의 틀이 모두 이미 있습니다.']);
  }
  /** 본보기 고르기 */
  private sampler(): HTMLElement {
    const { read, say } = this;
    const { rows } = this.list!;
    const some = rows.flatMap((_, row) => (read!.boards[row]!.drills.length ? [row] : []));
    const key = 'sample';
    const el = h('details', { class: 'nest-turns sets-new', open: this.open.has(key) || !this.sets.length }, h('summary', { 'data-sets': key }, '모형에서 본보기 고르기'));
    el.addEventListener('toggle', () => void this.open[el.open ? 'add' : 'delete'](key));
    if (!some.length) { el.append(hint('둥근 구멍이 있는 부품이 없습니다.')); return el; }
    if (!some.includes(this.from)) this.from = some[0]!;
    const b = read!.boards[this.from]!;
    // 모양이 같은 묶음은 하나만 보인다. 모두 뚫린 것은 앞에서 본 것만
    const kinds = new Map<string, { face: Face; picked: number[]; n: number }>();
    for (const face of [0, 1, 2, 3, 4, 5] as const) for (const picked of clusters(b, face)) {
      const { holes } = sideOf(b, face, picked)!.side;
      if (face % 2 && holes.every((x) => x.depth === null)) continue;
      const key = [face, ...holes.flatMap((x) => [x.d, x.depth ?? 0, x.u, x.v])].map((v) => v.toFixed(1)).join();
      const had = kinds.get(key);
      if (had) had.n++;
      else kinds.set(key, { face, picked, n: 1 });
    }
    const list = [...kinds.values()];
    el.append(
      this.select('from', '본보기가 있는 부품', some.map((row) => [String(row), this.partName(row)] as const), String(this.from), (v) => { this.from = Number(v); this.shown.delete('sample'); this.open.add(key); this.host.light(this.from); this.draw(); }),
      hint('이 부품의 구멍을 가까이 모인 것과 한 줄에 놓인 것으로 묶었습니다. 철물 하나에 드는 묶음을 누르세요. 남는 구멍은 틀에서 지울 수 있습니다.'),
      ...this.rows('sample', list.length, (k) => {
        const { face, picked, n } = list[k]!;
        const { holes } = sideOf(b, face, picked)!.side;
        const x = h('button', { class: 'cmp-row sum-row sets-pick', type: 'button', 'data-sets': `pick-${face}-${picked.join('-')}` }, h('span', { class: 'cmp-name', ...SKIP }, ...mixNodes([faceHoles(face, holes.length)])), n > 1 ? h('span', { class: 'count' }, `${fmtCount(n)}곳`) : null, h('small', SKIP, ...mixNodes(joinMixed([[put(specsOf(holes, say))], [`변에서 ${say.n(holes[0]!.u)} ${say.unit}`]]))));
        x.addEventListener('click', () => this.add(this.from, face, picked));
        return h('li', {}, x);
      }),
    );
    return el;
  }
  /** 틀 하나 */
  private one(s: HoleSet, set: number): HTMLElement {
    const { report: r, say } = this;
    const { id } = s;
    // 고친 뒤 다시 견주기 전의 답은 앞의 틀의 것이다
    const fresh = this.stale ? null : r;
    const own = fresh?.found.filter((f) => setsIn(f).includes(set)) ?? [];
    const { rows } = this.list!;
    const sum = (l: readonly Found[]): number => l.reduce((n, f) => n + shareOf(f, set, rows[f.row]!.count), 0);
    const bad = own.filter((f) => lacksOf(fresh!, f, say).length);
    const pairs = fresh?.pairs.flatMap((x) => { const t = x.set === set ? pairText(fresh, x, say) : null; return t ? [{ x, t }] : []; }) ?? [];
    const irons = fresh?.irons.filter((x) => x.set === set) ?? [];
    const mains = own.filter((f) => !f.mate);
    const head = joinMixed([[F(s.name)], ...(fresh ? [[`찾은 묶음 ${fmtCount(sum(mains))}개`], ...(bad.length || pairs.length || irons.length ? [[`살필 것 ${fmtCount(sum(bad) + pairs.length + irons.length)}곳`]] : [])] : [])]);
    const el = h('details', { class: 'nest-turns sets-one', open: this.open.has(id) }, h('summary', { 'data-sets': `head-${id}`, ...SKIP }, ...mixNodes(head)));
    const fill = (): void => {
      if (el.childElementCount > 1) return;
      const at = (piece: number): Mixed => { const p = r!.pieces[piece]!; const { row } = p.board; return rows[row]!.count > 1 ? mix`${put(this.partName(row))} [${fmtCount(p.nth + 1)}/${fmtCount(rows[row]!.count)}]` : this.partName(row); };
      const line = (row: number, name: Mixed, text: Mixed, count = ''): HTMLElement => {
        const b = h('button', { class: 'cmp-row sum-row', type: 'button' }, h('span', { class: 'cmp-name', ...SKIP }, ...mixNodes(name)), count ? h('span', { class: 'count' }, count) : null, h('small', SKIP, ...mixNodes(text)));
        b.addEventListener('click', () => this.host.light(row));
        return h('li', {}, b);
      };
      const name = h('input', { type: 'text', class: 'nest-input', 'data-sets': `name-${id}`, maxlength: String(NAME), autocomplete: 'off', spellcheck: 'false' });
      name.value = s.name;
      name.addEventListener('change', () => { const v = name.value.trim(); if (v && v !== s.name) { s.name = freshName(v, this.sets.filter((x) => x !== s)); this.keep(); } else name.value = s.name; });
      const sample = this.samples.get(id);
      const kinds = [...new Map(this.irons.map((x) => [x.key, x.name])).entries()];
      const lacks = bad.flatMap((f) => lacksOf(fresh!, f, say).map((x) => ({ f, x })));
      el.append(
        h('div', { class: 'nest-fields' }, h('label', { class: 'nest-field' }, h('span', {}, '이름'), name)),
        ...this.table(s),
        h('div', { class: 'nest-fields' },
          ...(sample ? [this.select(`edge-${id}`, '기준 변', [...this.edges(sample.row, sample.face, sample.picked).map((u, k) => [String(k), [`첫 구멍에서 ${say.n(u)} ${say.unit}인 변`]] as const), ['', ['변에서 재지 않음']]], s.side.edge ? String(sample.edge) : '', (v) => this.rebase(s, sample, v))] : []),
          ...this.mateField(s, set),
          ...(kinds.length || s.goods ? [this.select(`goods-${id}`, '이 구멍에 다는 철물', [['', ['정하지 않음']], ...kinds, ...(s.goods && !kinds.some(([k]) => k === s.goods) ? [[s.goods, ['이 모형에 없는 철물']] as const] : [])], s.goods ?? '', (v) => { if (v) s.goods = v; else delete s.goods; this.keep(); })] : [])),
        this.check(`hand-${id}`, '왼쪽과 오른쪽이 따로 있음', s.hand, (on) => { s.hand = on; this.keep(); }),
        ...(pitchOf(s.side) || s.pitch ? [this.check(`run-${id}`, '늘어선 줄: 개수는 달라도 됨', !!s.pitch, (on) => { const p = pitchOf(s.side); if (on && p) s.pitch = p; else delete s.pitch; this.keep(); })] : []),
        ...(fresh ? [
          h('h4', { class: 'nest-head' }, '찾은 것'),
          h('ul', { class: 'nest-lots', ...SKIP },
            h('li', {}, ...mixNodes(joinMixed([[`틀과 같은 묶음 ${fmtCount(sum(own.filter((f) => !bad.includes(f) && !f.mate)))}개`], ...(sum(bad) ? [[`틀과 다른 묶음 ${fmtCount(sum(bad))}개`]] : [])]))),
            ...(s.mate ? [h('li', {}, ...mixNodes(joinMixed([[`짝이 맞는 곳 ${fmtCount(fresh.pairs.filter((x) => x.set === set).length - pairs.length)}곳`], ...(pairs.length ? [[`짝이 없거나 어긋난 곳 ${fmtCount(pairs.length)}곳`]] : [])])))] : []),
            ...(fresh.counts.has(set) ? [h('li', {}, ...mixNodes([`모형에 있는 철물 ${fmtCount(fresh.counts.get(set)!)}개`]))] : [])),
          ...(lacks.length + pairs.length + irons.length ? this.rows(`bad-${id}`, lacks.length + pairs.length + irons.length, (k) => {
            if (k < lacks.length) { const { f, x } = lacks[k]!; const n = shareOf(f, set, rows[f.row]!.count); return line(f.row, joinMixed([[put(this.partName(f.row))], [put(tagOf(fresh, f))]]), x.text, n > 1 ? `${fmtCount(n)}개` : ''); }
            const p = pairs[k - lacks.length];
            if (p) { const [a, b] = [p.x.a ?? p.x.b!, p.x.a && p.x.b]; return line(r!.pieces[a.piece]!.board.row, b ? mix`${put(at(a.piece))} ↔ ${put(at(b.piece))}` : at(a.piece), p.t.text); }
            const x = irons[k - lacks.length - pairs.length]!;
            const row = x.a ? r!.pieces[x.a.piece]!.board.row : -1;
            return line(row, x.iron ? x.iron.name : at(x.a!.piece), [x.iron ? '철물이 있는 자리에 구멍이 없음' : '구멍이 있는 자리에 철물이 없음']);
          }) : []),
          ...(own.length ? [] : [hint('이 모형에는 이 틀과 맞는 묶음이 없습니다.')]),
        ] : []),
        h('div', { class: 'file-acts' }, this.button(`del-${id}`, '이 틀 지우기', () => {
          this.before = structuredClone(this.sets);
          this.sets = this.sets.filter((x) => x !== s);
          this.keep(['틀을 지웠습니다. 「되돌리기」로 되살릴 수 있습니다.']);
          this.body?.querySelector<HTMLElement>('[data-sets="undo"]')?.focus({ preventScroll: true });
        })),
      );
    };
    if (el.open) fill();
    el.addEventListener('toggle', () => { this.open[el.open ? 'add' : 'delete'](id); if (el.open) fill(); });
    return el;
  }
  /** 구멍마다의 수 */
  private table(s: HoleSet): HTMLElement[] {
    const { unit } = this.say;
    const per = plainUnit(this.d.units).per;
    const digits = 2 + Math.ceil(Math.log10(per));
    const comma = this.comma();
    const edit = (k: number, col: Col, text: string): boolean => {
      const hole = s.side.holes[k]!;
      if (col === 'depth' && !text) { hole.depth = null; return true; }
      const [, minus, body] = /^([-−]?)(.*)$/.exec(text)!;
      // u와 v는 첫 구멍의 반대쪽이면 음수다
      const mm = nestLength('trim', this.inch || !/^[\d.,\s]+$/.test(body!) ? body! : `${body} ${unit}`, this.inch ? 'in' : 'mm', comma);
      if (mm === null || (minus && (col === 'd' || col === 'depth')) || (!mm && (col === 'd' || col === 'depth'))) return false;
      hole[col] = minus ? -mm : mm;
      return true;
    };
    const cell = (x: SetHole, k: number, [col, name]: (typeof COLS)[number]): HTMLElement => {
      const key = `${col}-${s.id}-${k}`;
      const bad = this.bad.get(key);
      const v = x[col];
      const el = h('input', { type: 'text', class: 'nest-input', 'data-sets': key, autocomplete: 'off', maxlength: '40', 'data-i18n-keep': 'aria-label', 'aria-label': mixText(mix`${fmtCount(k + 1)}번 구멍 ${put([name])}(${unit})`), ...(bad === undefined ? {} : { 'aria-invalid': 'true', 'aria-describedby': 'sets-error' }) });
      el.value = bad ?? (v === null ? '' : num(v / per, digits, comma));
      el.addEventListener('change', () => {
        this.bad.delete(key);
        if (!edit(k, col, el.value.trim())) { this.bad.set(key, el.value); return this.draw(); }
        // 늘어선 줄이 아니게 됐으면 간격도 없다
        const pitch = s.pitch && pitchOf(s.side);
        if (pitch) s.pitch = pitch;
        else delete s.pitch;
        this.samples.delete(s.id);
        this.keep();
      });
      return h('td', {}, el);
    };
    const drop = (k: number): HTMLElement => {
      const b = this.button(`hole-${s.id}-${k}`, '지우기', () => {
        this.before = structuredClone(this.sets);
        s.side.holes.splice(k, 1);
        // 첫 구멍이 0이다
        const v0 = s.side.holes[0]!.v;
        const u0 = s.side.edge ? 0 : s.side.holes[0]!.u;
        for (const x of s.side.holes) [x.u, x.v] = [x.u - u0, x.v - v0];
        if (s.mate && v0) s.mate.o = [s.mate.o[0], s.mate.o[1] - v0, s.mate.o[2]];
        const pitch = s.pitch && pitchOf(s.side);
        if (pitch) s.pitch = pitch;
        else delete s.pitch;
        for (const key of [...this.bad.keys()]) if (key.includes(s.id)) this.bad.delete(key);
        this.samples.delete(s.id);
        this.keep(['구멍 하나를 틀에서 뺐습니다.']);
        this.body?.querySelector<HTMLElement>(`[data-sets="hole-${s.id}-${Math.min(k, s.side.holes.length - 1)}"], [data-sets="name-${s.id}"]`)?.focus({ preventScroll: true });
      }, { 'aria-label': `${fmtCount(k + 1)}번 구멍을 틀에서 빼기`, ...(s.side.holes.length < 2 ? { disabled: '' } : {}) });
      return h('td', {}, b);
    };
    return [h('div', { class: 'sets-table' }, h('table', {},
      h('thead', {}, h('tr', {}, h('td', {}), ...COLS.map(([col, name]) => h('th', {}, col === 'u' && !s.side.edge ? '가로로' : name)), h('td', {}))),
      h('tbody', {}, ...s.side.holes.map((x, k) => h('tr', {}, h('th', { scope: 'row' }, String(k + 1)), ...COLS.map((c) => cell(x, k, c)), drop(k))))))];
  }
  /** 기준 변을 바꾼다. 빈 글이면 변에서 재지 않는다 */
  private rebase(s: HoleSet, sample: { row: number; face: Face; picked: number[]; edge: number }, v: string): void {
    const k = v === '' ? sample.edge : Number(v);
    const got = sideOf(this.read!.boards[sample.row]!, sample.face, sample.picked, k)!;
    sample.edge = k;
    s.side = got.side;
    if (v === '') { const u0 = s.side.holes[0]!.u; s.side = { edge: false, holes: s.side.holes.map((x) => ({ ...x, u: x.u - u0 })) }; }
    const pitch = pitchOf(s.side);
    if (s.pitch && pitch) s.pitch = pitch;
    // 짝은 바뀌기 전의 틀에서 잰 것이다
    const had = !!s.mate;
    delete s.mate;
    this.keep(had ? ['기준 변을 바꿔 짝을 지웠습니다. 짝을 다시 고르세요.'] : []);
  }
  /** 짝 고르기: 틀이 놓인 자리에서 가까운 다른 부품의 구멍 묶음 */
  private mateField(s: HoleSet, set: number): HTMLElement[] {
    if (s.pitch) return [];
    const { report: r, say } = this;
    const seat = this.seat(set, s.id);
    if (!r || !seat) return s.mate ? [this.select(`mate-${s.id}`, '다른 부품에 있는 짝', [['', ['짝 없음']], ['had', [put(specsOf(s.mate.side.holes, say))]]], 'had', (v) => { if (!v) { delete s.mate; this.keep(); } })] : [];
    const { piece, found } = seat;
    const at = stand(r.pieces[piece]!.pose, found.spots[0]!.p);
    const list = nearby(r, { piece, at }, WITHIN).slice(0, 2 * LINES).flatMap(({ piece: q, face, i, near }) => {
      const { board } = r.pieces[q]!;
      const own = clusters(board, face as Face).map((l) => l.filter((x) => i.includes(x))).filter((l) => l.length);
      const seen = new Set<string>();
      return own.filter((l) => { const key = l.join(); return !seen.has(key) && seen.add(key); }).map((picked) => ({ q, face: face as Face, picked, near }));
    });
    const say2 = ({ q, face, picked }: (typeof list)[number]): Mixed => { const { board } = r.pieces[q]!; return joinMixed([[put(this.partName(board.row))], [faceHoles(face, picked.length)], [put(specsOf(onFace(board, face).filter((x) => picked.includes(x.i)), say))]]); };
    if (!list.length && !s.mate) return [];
    return [this.select(`mate-${s.id}`, '다른 부품에 있는 짝', [['', ['짝 없음']], ...(s.mate ? [['had', mix`지금 짝: ${put(specsOf(s.mate.side.holes, say))}`] as const] : []), ...list.map((x, k) => [String(k), say2(x)] as const)], s.mate ? 'had' : '', (v) => {
      if (v === 'had') return;
      const x = list[Number(v)];
      delete s.mate;
      if (v && x) { const mate = mateOf(found.frames[0]!, r.pieces[piece]!.pose, r.pieces[x.q]!, x.face, x.picked); if (mate) s.mate = mate; }
      this.keep();
    })];
  }
  /** 어느 틀에도 들지 않는 구멍: 부품마다 크기와 수 */
  private leftover(): HTMLElement[] {
    const { report: r, say } = this;
    if (!r || !this.sets.length) return [];
    const { rows } = this.list!;
    const own = r.left.flatMap((l, row) => (l.length ? [row] : []));
    if (!own.length) return [];
    const total = own.reduce((n, row) => n + r.left[row]!.length * rows[row]!.count, 0);
    const el = h('details', { class: 'nest-turns sets-left', open: this.open.has('left') }, h('summary', { 'data-sets': 'left' }, `어느 틀에도 들지 않는 구멍 ${fmtCount(total)}개`));
    const fill = (): void => {
      if (el.childElementCount > 1) return;
      el.append(...this.rows('left', own.length, (k) => {
        const row = own[k]!;
        const b = h('button', { class: 'cmp-row sum-row', type: 'button' }, h('span', { class: 'cmp-name', ...SKIP }, ...mixNodes(this.partName(row))), h('span', { class: 'count' }, `${fmtCount(r.left[row]!.length)}개`), h('small', SKIP, ...mixNodes(specsOf(r.left[row]!.map((i) => r.boards[row]!.drills[i]!), say))));
        b.addEventListener('click', () => this.host.light(row));
        return h('li', {}, b);
      }));
    };
    if (el.open) fill();
    el.addEventListener('toggle', () => { this.open[el.open ? 'add' : 'delete']('left'); if (el.open) fill(); });
    return [el];
  }
}
