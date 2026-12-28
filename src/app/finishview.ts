/**
 * 615차: 「판 부품」 탭의 「마감 바꿔 보기」(누를 때 받는 조각) — 문짝이나 몸통의 재질을 바꾼 안을 여럿 두고, 안마다 드는 원판과 엣지, 금액이 처음과 얼마나 다른지 견주고, 3D 보기에서 나란히 본다. 고객에게 낼 제안서는 proposalview.ts다.
 * 전에는 「문짝만 다른 색이면 얼마예요?」에 답하려면 SketchUp에서 재질을 바꿔 저장한 파일을 안마다 다시 열어 견적을 내야 했다.
 *
 * - 안은 「어느 갈래의 어느 재질을 무엇으로」의 목록이다. 재질마다 모든 부품을, 갈래마다 따로 고를 수 있고, 갈래에 고른 것이 먼저다. 옆면(엣지)의 재질은 넓은 면과 이름이 다르면 저절로 따라가지 않는다: 그렇다고 말한다
 * - 셈은 워커가 그 재질로 다시 칠한 장면에서 부품을 다시 찾고(convert/finish.ts), 이 탭과 같은 길로 앉히고 값을 매긴다(platesview.ts trial). 처음 모형도 같은 자로 다시 셈한다
 * - 값은 앱이 짐작하지 않는다. 값을 넣지 않은 재료가 있거나 다 세지 못했으면 금액을 적지 않고 무엇이 없는지 말한다. 값은 여기서도 넣을 수 있고 작업장의 값으로 기억한다
 * - 원판을 90° 돌려도 되는지는 재질과 두께의 묶음마다다(neststore.ts). 결이 있는 재질로 바꾸면 장수가 달라지므로 여기서도 고른다
 * - 안과 고친 갈래는 이 파일의 것으로(keep.ts), 파일에 없는 재질의 이름과 색은 작업장의 것으로(finishstore.ts), 거기에 넣은 그림은 이 기기의 것으로(finishpics.ts — 616차) 기억한다. 모형 파일은 고치지 않는다
 * - 일의 양: 안마다 파일을 한 번 다시 읽는다(같은 바꾸기면 다시 읽지 않는다)
 */
import type { Box3, CameraState, Viewer3d } from 'opencad-viewer3d';
import type { Rgba } from 'opencad-viewer3d/types';
import type { MeshFile } from '../convert/rules';
import { pace } from './apartmesh';
import { safeStorage } from './backdrop';
import { modelOf } from './checkjob';
import { PERS, perOf } from './costs';
import { editBook, loadBook } from './coststore';
import type { Tally } from './costview';
import type { SkpDoc } from './doc';
import { h } from './dom';
import type { EdgeView } from './edgeview';
import { fileText as F, joinMixed, mix, type Mixed, nameText } from './filetext';
import { askOf, HIGH, type Painted, paintedOf, PICKED, type Role, ROLE_KEYS, ROLES, rolesOf, rowMark, type Swap, tapesOf, targetOf } from './finishjob';
import { bytesOf, loadPics, type Pic, savePic, takePic } from './finishpics';
import { FinishStand, type Look } from './finishstand';
import { hexOf, loadPaints, LONG, type Paint, rgbaOf, savePaints } from './finishstore';
import { fmtCount } from './format';
import type { FurnView } from './furnview';
import type { GoodsView } from './goodsview';
import { mixNodes, mixText, uiText } from './i18n';
import { pickSkp } from './infotab';
import type { KeptFinish } from './keep';
import { standing } from './loadworld';
import { amountOf, CURRENCIES, isCurrency, markHint, moneyText, priceTyped, quantityText, readPrice } from './money';
import { moreBtn } from './more';
import { loadNest, lotMark, nestLength, NO_BOARD, saveNest } from './neststore';
import { groupSection, hint } from './panel';
import { noOf } from './partno';
import { names, put } from './platetext';
import { held, pressing } from './press';
import type { FinishAsk, PlateLay, PlateList } from './protocol';
import type { ProposalView } from './proposalview';
import { loadFirm } from './quotestore';
import type { QuoteView } from './quoteview';
import type { SkpMaterialStat } from '../scene';
import { mmPerSceneUnit, plainUnit, usesDecimalComma } from './units';

/** 안 하나의 셈: 재료(costview.ts)와 고객의 합계(quoteview.ts). left: 원판에 들지 않는 부품, loose: 재질이 달라져 무늬를 잇지 못하는 묶음, lots: 원판의 묶음마다 돌리기 */
export type Trial = Tally & { left: number; loose: number; quote: Awaited<ReturnType<QuoteView['total']>>; lots: { mark: string; say: Mixed; turn: '' | '1' | '0' }[] };
export interface FinishHost {
  show(): void;
  goods(): Promise<GoodsView | null>;
  quote(): Promise<QuoteView | null>;
  viewer(): Viewer3d | null;
  /** 617차: 3D 보기에 놓인 문서(이 목록의 것과 다를 때) */
  stage?: SkpDoc;
  refresh(): void;
  camera(box: Box3): CameraState | null;
  fly(to: CameraState): void;
  theme(): void;
  relight(): void;
  /** 3D 보기를 쓰기 시작한다: 떨어뜨려 놓은 것을 제자리로 */
  modelled(): void;
  make(ask: FinishAsk, step: (f: number) => void): Promise<MeshFile | { why: Mixed }>;
  /** file이 없으면 처음 모형 */
  trial(file: MeshFile | null, tapes: ReadonlyMap<string, number>, alive: () => boolean): Promise<Trial | null>;
  open(file: MeshFile, name: string, tapes: ReadonlyMap<string, number>, key: string): void;
  light(own: readonly number[]): void;
  /** 616차: 놓인 판의 자세와, 짧은 쪽이 결인가 */
  layAt(row: number, nth: number): PlateLay | null;
  cross(row: number): boolean;
  /** 630차: 칸에 넣을 가전의 표(정하지 않았으면 null) */
  niches?(cls: string): Promise<HTMLElement | null>;
  loaded(name: string): void;
  failed(name: string, again: () => void, e: unknown): void;
}
type Option = KeptFinish['list'][number];
type Result = { trial: Trial | null; why?: Mixed; /** 바뀐 부품들 */ changed: ReadonlySet<number> };
/** 견줄 줄 하나. price: 고객의 금액(모르면 null), whys: 모르는 까닭 */
export interface Compared {
  name: string;
  trial: Trial | null;
  price: bigint | null;
  whys: Mixed[];
}
const SKIP = { 'data-i18n-skip': '' };
const LINES = 12;
const MOST = 12;
type Mode = 'off' | 'one' | 'side';
const swatch = (color: string): HTMLElement => h('span', { class: 'finish-dot', 'aria-hidden': 'true', style: `background:${color}` });

export class FinishView {
  private list: PlateList | null = null;
  private body: HTMLElement | null = null;
  private turn = 0;
  private busy = '';
  private failed: Mixed = [];
  private said: Mixed = [];
  private parts: Painted[] | null = null;
  private rec: KeptFinish | null = null;
  private at = 0;
  private paints: Paint[];
  /** 616차: 재질의 이름마다 넣은 그림 */
  private pics: ReadonlyMap<string, Pic> = new Map();
  private base: Trial | null = null;
  /** 바꾸기의 글 → 다시 칠한 목록과, 안마다의 답 */
  private readonly files = new Map<string, MeshFile>();
  private readonly results = new Map<string, Result>();
  /** 셈할 때 쓴 값들의 글. 지금과 다르면 옛 답이다 */
  private signed = '';
  /** 나란히 세우기 전에 보던 데 */
  private from: CameraState | null = null;
  private mode: Mode = 'off';
  private readonly stand: FinishStand;
  private readonly open = new Set<string>();
  private readonly shown = new Map<string, number>();
  private readonly bad = new Map<string, string>();
  private fresh: Paint = { name: '', color: '#c8a06e' };
  private proposal: ProposalView | null = null;
  private pitching = false;

  /** 630차: 칸에 넣을 가전을 정했나 */
  get seated(): boolean {
    return !!this.host.niches && !!this.furn.kept?.niches?.length;
  }
  constructor(
    private readonly host: FinishHost,
    readonly d: SkpDoc,
    readonly furn: FurnView,
    private readonly edges: EdgeView,
  ) {
    this.paints = loadPaints(safeStorage());
    this.stand = new FinishStand({ viewer: () => host.viewer(), refresh: () => host.refresh(), ...(host.stage ? { stage: host.stage } : {}) }, d, () => furn.aparts, (i) => {
      const { row, nth } = furn.aparts[i]!;
      const l = row < 0 ? null : host.layAt(row, nth);
      if (!l) return null;
      const [x, y] = [[l[3], l[4], l[5]], [l[6], l[7], l[8]]] as [[number, number, number], [number, number, number]];
      const cross = host.cross(row);
      return { o: [l[0], l[1], l[2]], along: cross ? y : x, across: cross ? x : y };
    });
    void loadPics(this.paints.map((x) => x.name)).then((got) => { if (!got.size) return; this.pics = got; this.look(); this.draw(); });
  }

  set(list: PlateList | null): void {
    if (list && list === this.list) return this.draw();
    this.reset();
    [this.list, this.rec, this.at] = [list, null, 0];
    if (!list) return;
    void this.think();
  }
  /** 가구를 다시 나눴거나 앞을 바꿨다: 갈래가 달라질 수 있다 */
  regroup(): void {
    if (!this.list) return;
    this.reset();
    void this.think();
  }
  /** 기억한 것을 되살렸거나 지웠다 */
  apply(): void {
    this.rec = null;
    this.results.clear();
    this.look();
    this.draw();
  }
  private reset(): void {
    this.turn++;
    [this.busy, this.failed, this.said, this.parts, this.base] = ['', [], [], null, null];
    this.files.clear();
    this.results.clear();
    this.bad.clear();
    this.bare();
    this.proposal?.reset();
  }
  /** gone: 다른 문서를 연다 */
  close(gone = false): void {
    if (gone) this.stand.forget();
    else this.bare();
  }
  /** 3D 보기를 처음 모형으로 */
  bare(): void {
    this.mode = 'off';
    this.stand.hide();
  }
  get standing(): boolean {
    return this.stand.on;
  }
  cover(hidden: Parameters<FinishStand['cover']>[0]): void {
    this.stand.cover(hidden);
  }
  home(p: Parameters<FinishStand['home']>[0]): ReturnType<FinishStand['home']> {
    return this.stand.home(p);
  }

  // ───────────────────────── 읽기 ─────────────────────────

  private get lang(): string {
    return document.documentElement.lang || 'ko';
  }
  private get kept(): KeptFinish {
    if (!this.rec) {
      const { list = [], roles = [], ...more } = this.furn.kept?.finish ?? {};
      this.rec = { ...more, list: list.map((x) => ({ ...x, swaps: [...x.swaps] })), roles: [...roles] };
      if (!this.rec.list.length) this.rec.list.push({ name: '', swaps: [] });
      this.at = Math.min(this.at, this.rec.list.length - 1);
    }
    return this.rec;
  }
  private save(): void {
    const { kept } = this;
    const { list, roles, title, note, labels, off } = kept;
    const some = list.length > 1 || list.some((x) => x.name || x.swaps.length || x.amount) || !!(roles.length || title || note || labels?.length || off?.length);
    void this.furn.remember(() => ({ finish: some ? kept : undefined }));
  }

  // ───────────────────────── 제안서가 묻는 것 ─────────────────────────

  pitchKept(): Pick<KeptFinish, 'title' | 'note' | 'labels' | 'off'> {
    return this.kept;
  }
  /** still: 치는 중이라 담기만 한다 */
  keepPitch(part: Pick<KeptFinish, 'title' | 'note' | 'labels' | 'off'>, still = false): void {
    Object.assign(this.kept, part);
    if (!still) this.save();
  }
  /** 처음과 안들의 이름 */
  options(): string[] {
    return [uiText('처음'), ...this.kept.list.map((_, k) => this.nameOf(k))];
  }
  painted(): { parts: readonly Painted[]; swaps: Swap[][] } {
    const by = this.marks();
    return { parts: this.parts ?? [], swaps: this.kept.list.map((o) => this.swaps(o, by).list) };
  }
  listed(): PlateList | null {
    return this.list;
  }
  /** 셈한 뒤 값이나 원판을 고쳤다. 이 묶음에서만이 아니라 재료비 셈과 견적서, 원판의 설정, 엣지 고르기, 부품의 돌리기에서 고친 것도 */
  get old(): boolean {
    return !!this.base && this.signed !== this.sign();
  }
  private sign(): string {
    const storage = safeStorage();
    const { currency, prices } = loadBook(storage);
    const nest = loadNest(storage, ['in', 'ft', 'yd'].includes(plainUnit(this.d.units).name) ? 'in' : 'mm', usesDecimalComma(this.lang));
    const { turns, goods, aside, costs, match, quote } = this.furn.kept ?? {};
    return JSON.stringify([currency, [...prices], { ...nest, lots: [...nest.lots] }, [...this.edges.chosen].map((s) => [s, this.edges.tape(s)]), loadFirm(storage).rules, turns, goods, aside, costs, match, quote && [quote.lines, quote.more, quote.rules]]);
  }
  /** 파일의 재질들: 이름과 색 */
  private get stats(): SkpMaterialStat[] {
    return ((this.d.scene.meta?.materialStats ?? []) as SkpMaterialStat[]).filter((s) => s.name !== '기본 재질');
  }
  colorOf(name: string): string {
    const s = this.stats.find((x) => x.name === name);
    return s ? hexOf(s.color) : (this.paints.find((x) => x.name === name)?.color ?? '#ffffff');
  }
  /** 616차: 파일에 없는 재질에 넣은 그림의 주소 */
  picOf(name: string): string | undefined {
    return this.stats.some((x) => x.name === name) ? undefined : this.pics.get(name)?.src;
  }
  /** 지문 → 이름 */
  private marks(): Map<string, string> {
    return new Map([...this.paints.map((x) => x.name), ...this.stats.map((s) => s.name)].map((s) => [lotMark(s), s]));
  }
  private swaps(o: Option, by = this.marks()): { list: Swap[]; lost: number } {
    let lost = 0;
    const list = o.swaps.flatMap(([role, from, to]): Swap[] => { const [a, b] = [from && by.get(from), by.get(to)]; if (a === undefined || b === undefined) { lost++; return []; } return [{ role: role as Swap['role'], from: a, to: b }]; });
    return { list, lost };
  }
  private made(o: Option): { ask: FinishAsk; changed: Set<number>; key: string; tapes: Map<string, number> } | null {
    if (!this.parts) return null;
    const { list } = this.swaps(o);
    const known = new Set(this.stats.map((s) => s.name));
    const got = askOf(this.parts, list, this.paints.flatMap((x) => (known.has(x.name) ? [] : [[x.name, rgbaOf(x.color)] as [string, [number, number, number, number]]])));
    return got && { ...got, key: JSON.stringify(got.ask), tapes: tapesOf(this.parts, list, this.edges.chosen, (mat) => this.edges.tape(mat)) };
  }
  nameOf(k: number): string {
    return this.kept.list[k]!.name.trim() || uiText(`안 ${k + 1}`);
  }
  private async think(): Promise<void> {
    const { list, turn, furn, d, host } = this;
    const alive = (): boolean => turn === this.turn;
    this.draw();
    try {
      if (!(await furn.ready()) || !alive()) return;
      const goods = await host.goods();
      const counted = await goods?.ready();
      if (!alive()) return;
      const got = await pace((function* () { const model = yield* modelOf(d, list!, furn, counted ? goods!.items() : []); return yield* rolesOf(list!, furn.aparts, model); })(), alive);
      if (!got) return;
      this.found = got;
      this.recount();
    } catch (e) {
      console.error(e);
      if (!alive()) return;
      this.failed = ['부품의 재질을 읽지 못했습니다.'];
    }
    this.look();
    this.draw();
  }
  private found: Role[] = [];
  private recount(): void {
    const { list, furn, d, found } = this;
    const fixed = new Map(this.kept.roles as readonly (readonly [string, Role])[]);
    const of = list!.rows.map(rowMark);
    this.parts = paintedOf(d, list!, furn.aparts, furn.aparts.map(({ row }, i) => (row < 0 ? found[i]! : (fixed.get(of[row]!) ?? found[i]!))));
  }

  // ───────────────────────── 3D 보기 ─────────────────────────

  lookOf(k: number, at?: Look['at']): Look | null {
    const got = this.made(this.kept.list[k]!);
    if (!got) return at ? { of: new Map(), colors: new Map(), at } : null;
    const of = new Map<number, Map<string, string>>();
    for (const { own, from, to } of got.ask.swaps) for (const i of own) of.set(i, (of.get(i) ?? new Map<string, string>()).set(from, to));
    return { of, colors: new Map(got.ask.paints as [string, Rgba][]), pics: this.pics, ...(at ? { at } : {}) };
  }
  private looks: Look[] = [];
  private look(): void {
    if (this.mode === 'off' || !this.parts) return void (this.looks = []);
    if (this.mode === 'one') {
      const x = this.lookOf(this.at);
      this.looks = x ? [x] : [];
      return this.stand.show(this.looks);
    }
    void this.line();
  }
  /** 처음 모형의 오른쪽에 안마다 하나씩 */
  private async line(): Promise<void> {
    const { turn, furn, d, host } = this;
    try {
      const g = await pace(standing(d, furn, furn.whole.own, furn.units[0] ?? furn.whole), () => turn === this.turn);
      if (!g || this.mode !== 'side') return;
      const mm = mmPerSceneUnit(d.scene.units);
      const step = (g.size[0]! + Math.max(300, 0.15 * g.size[0]!)) / mm;
      this.looks = this.kept.list.flatMap((_, k) => this.lookOf(k, g.at.right.map((v) => v * step * (k + 1)) as [number, number, number]) ?? []);
      this.stand.show(this.looks);
      const { bounds } = d.scene;
      const far = g.at.right.map((v) => v * step * this.kept.list.length);
      this.from ??= host.viewer()?.getCamera() ?? null;
      const to = bounds && host.camera({ min: bounds.min.map((v, c) => Math.min(v, v + far[c]!)) as Box3['min'], max: bounds.max.map((v, c) => Math.max(v, v + far[c]!)) as Box3['max'] });
      if (to) host.fly(to);
    } catch (e) {
      console.error(e);
    }
  }
  /** 제안서의 그림. k: 몇째 안(−1이면 처음) */
  shoot(k: number, camera: CameraState, scale: number): Promise<Blob | null> {
    this.host.modelled();
    return this.stand.shoot(k < 0 ? null : this.lookOf(k), camera, { looks: this.looks, theme: () => this.host.theme(), relight: () => this.host.relight() }, scale);
  }

  // ───────────────────────── 셈 ─────────────────────────

  private async run(): Promise<void> {
    const { host, kept } = this;
    if (!this.parts || this.busy) return;
    const turn = ++this.turn;
    const alive = (): boolean => turn === this.turn;
    [this.busy, this.failed, this.said, this.signed] = ['셈하는 중…', [], [], this.sign()];
    this.results.clear();
    this.draw();
    const bar = (f: number): void => { const p = this.body?.querySelector('progress'); if (p && alive()) p.value = f; };
    try {
      const asks = kept.list.map((o) => this.made(o));
      const all = 1 + new Set(asks.flatMap((x) => (x ? [x.key] : []))).size;
      this.base = await host.trial(null, new Map(), alive);
      if (!alive()) return;
      let done = 1;
      bar(done / all);
      for (const x of asks) {
        if (!x || this.results.has(x.key)) continue;
        let file = this.files.get(x.key);
        if (!file) {
          const got = await host.make(x.ask, (f) => bar((done + f / 2) / all));
          if (!alive()) return;
          if ('why' in got || typeof got.plates !== 'object') { this.results.set(x.key, { trial: null, why: 'why' in got ? got.why : ['부품을 다시 찾지 못했습니다.'], changed: x.changed }); done++; continue; }
          this.files.set(x.key, (file = got));
        }
        const trial = await host.trial(file, x.tapes, alive);
        if (!alive()) return;
        this.results.set(x.key, { trial, changed: x.changed });
        bar(++done / all);
      }
      for (const key of [...this.files.keys()]) if (!asks.some((x) => x?.key === key)) this.files.delete(key);
      if (!this.base) this.failed = ['셈하지 못했습니다.'];
    } catch (e) {
      console.error(e);
      if (!alive()) return;
      this.failed = ['셈하지 못했습니다.'];
    }
    this.busy = '';
    this.draw();
    this.land('run');
  }
  /** 처음과 안마다의 답. 셈하지 않았으면 null */
  compared(): Compared[] | null {
    const { base, kept } = this;
    if (!base || this.busy) return null;
    const one = (name: string, trial: Trial | null, changed: ReadonlySet<number> | null, own: Mixed | undefined, typed: string | undefined): Compared => {
      if (!trial) return { name, trial, price: typed ? amountOf(typed, 1, 1, base.currency) : null, whys: [own ?? ['셈하지 못했습니다.']] };
      const { quote, left, blank, missing } = trial;
      const units = new Set(changed ? [...changed].map((i) => { const a = this.furn.aparts[i]!; return a.row < 0 ? -1 : (this.furn.owner(a.row, a.nth)?.no ?? (this.furn.units.length ? -1 : 0)); }) : []);
      const still = quote?.typed.filter((x) => x.nos.some((n) => units.has(n))) ?? [];
      const whys: Mixed[] = [
        ...(left ? [[`원판에 들지 않는 부품 ${fmtCount(left)}개의 재료를 넣지 못했습니다`]] : []),
        ...(!quote ? [['견적을 셈하지 못했습니다.']] : !quote.lacks.length ? (quote.why ? [[quote.why]] : []) : [...(blank ? [[`값을 넣지 않은 재료가 ${fmtCount(blank)}개 있습니다`]] : []), ...missing.map((m): Mixed => mix`세지 않은 것: ${put(m)}`), ...(blank || missing.length ? [] : [...quote.lacks, ...(quote.why ? [[quote.why]] : [])])]),
        ...(still.length ? [mix`값을 직접 적은 가구라 마감이 달라도 값이 그대로입니다: ${put(joinMixed(still.map((x) => x.name), ', '))}. 안의 금액을 직접 적으세요.`] : []),
      ];
      return { name, trial, price: typed ? amountOf(typed, 1, 1, base.currency) : whys.length ? null : quote!.total, whys: typed ? [] : whys };
    };
    return [one(uiText('처음'), base, null, undefined, undefined), ...kept.list.map((o, k) => {
      const x = this.made(o);
      const got = x ? this.results.get(x.key) : null;
      return x && !got ? { name: this.nameOf(k), trial: null, price: null, whys: [['아직 셈하지 않았습니다. 「셈하기」를 누르세요.']] } : one(this.nameOf(k), x ? got!.trial : base, x ? x.changed : null, x ? got!.why : undefined, o.amount);
    })];
  }
  /** 재료비의 합. 다 셈하지 못했으면 null */
  private costOf = (t: Trial): bigint | null => (t.blank || t.missing.length || t.left || !t.priced ? null : t.total);

  // ───────────────────────── 화면 ─────────────────────────

  render(host: HTMLElement): void {
    if (!this.list) return;
    this.body = h('div', { class: 'nest finish' });
    host.append(groupSection('마감 바꿔 보기', this.body));
    this.draw();
  }
  private land(key: string): void {
    if (pressing()) return;
    [...(this.body?.querySelectorAll<HTMLElement>('[data-finish]') ?? [])].find((x) => x.dataset.finish === key)?.focus({ preventScroll: true });
  }
  private button(key: string, name: string, run: () => void, off = false, attrs: Record<string, string> = {}): HTMLButtonElement {
    const b = h('button', { class: 'mini-btn', type: 'button', 'data-finish': key, ...attrs, disabled: off || !!this.busy }, name);
    b.addEventListener('click', run);
    return b;
  }
  private select(key: string, options: readonly (readonly [string, string])[], value: string, set: (v: string) => void, attrs: Record<string, string> = {}): HTMLSelectElement {
    const x = h('select', { class: 'nest-input', 'data-finish': key, ...SKIP, ...attrs }, ...options.map(([v, name]) => h('option', { value: v }, name)));
    x.value = value;
    x.disabled = !!this.busy;
    x.addEventListener('change', () => set(x.value));
    return x;
  }
  private field(name: string, x: HTMLElement): HTMLElement {
    return h('label', { class: 'nest-field' }, h('span', {}, name), x);
  }
  private fold(key: string, title: string, fill: (el: HTMLElement) => void): HTMLElement {
    const el = h('details', { class: 'nest-turns', open: this.open.has(key) }, h('summary', { 'data-finish': `fold-${key}` }, title));
    if (el.open) fill(el);
    el.addEventListener('toggle', () => { this.open[el.open ? 'add' : 'delete'](key); if (el.open && el.childElementCount < 2) fill(el); });
    return el;
  }
  private rows(key: string, count: number, one: (k: number) => HTMLElement): HTMLElement[] {
    const ul = h('ul', { class: 'sums-list sets-list' });
    const to = Math.min(this.shown.get(key) ?? LINES, count);
    const add = (k: number): HTMLElement => { const li = one(k); ul.append(li); return li.querySelector<HTMLElement>('select, input, button') ?? li; };
    for (let k = 0; k < to; k++) add(k);
    const more = moreBtn(count, to, LINES, (from, end) => { this.shown.set(key, end); const first = add(from); for (let k = from + 1; k < end; k++) add(k); return first; });
    return [ul, ...(more ? [more] : [])];
  }
  /** 고쳤다: 기억하고, 3D를 맞추고, 다시 그린다 */
  private edit(key: string): void {
    this.save();
    this.look();
    this.draw();
    this.land(key);
  }
  private materialName(s: string): Mixed {
    return s ? [nameText(s)] : ['칠하지 않은 면'];
  }
  /** 그 갈래에 든 재질마다: 넓은 면의 부품 수와 옆면의 부품 수 */
  private inside(role: Role | ''): { name: string; face: number; edge: number }[] {
    const by = new Map<string, { name: string; face: number; edge: number }>();
    for (const p of this.parts ?? []) {
      if (role ? p.role !== role : p.role === 'other') continue;
      const at = (name: string): { face: number; edge: number } => { let x = by.get(name); if (!x) by.set(name, (x = { name, face: 0, edge: 0 })); return x; };
      for (const s of p.face) at(s).face++;
      for (const s of p.edge) at(s).edge++;
    }
    return [...by.values()].sort((a, b) => b.face - a.face || b.edge - a.edge || (a.name < b.name ? -1 : 1));
  }
  /** 바꿀 수 있는 재질들 */
  private targets(but: string): [string, string][] {
    return [...new Set([...this.stats.map((s) => s.name), ...this.paints.map((x) => x.name)])].filter((s) => s !== but).map((s) => [lotMark(s), mixText([nameText(s)])]);
  }
  private swapLine(role: Role | '', x: ReturnType<FinishView['inside']>[number], k: number): HTMLElement {
    const o = this.kept.list[this.at]!;
    const from = x.name && lotMark(x.name);
    const key = `swap-${role}-${k}`;
    const now = o.swaps.find((y) => y[0] === role && y[1] === from)?.[2];
    const options: [string, string][] = [['', uiText(role && role !== 'other' ? '모든 부품에 고른 대로' : '바꾸지 않음')], ...(role && role !== 'other' ? [['=', uiText('바꾸지 않음')] as [string, string]] : []), ...this.targets(x.name)];
    const value = now === undefined ? '' : now === from ? '=' : options.some(([v]) => v === now) ? now : '';
    const pick = this.select(key, options, value, (v) => {
      o.swaps = [...o.swaps.filter((y) => y[0] !== role || y[1] !== from), ...(v ? [[role, from, v === '=' ? from : v] as const] : [])];
      this.edit(key);
    });
    const count = joinMixed([...(x.face ? [[`넓은 면 ${fmtCount(x.face)}개`]] : []), ...(x.edge ? [[`옆면 ${fmtCount(x.edge)}개`]] : [])]);
    const to = now && now !== from ? this.marks().get(now) : undefined;
    return h('li', {}, h('label', { class: 'nest-turn finish-swap' }, h('span', SKIP, swatch(x.name ? this.colorOf(x.name) : '#ffffff'), ' ', h('b', {}, ...mixNodes(this.materialName(x.name))), ' ', h('small', {}, ...mixNodes(count))), h('span', { class: 'finish-to' }, to === undefined ? null : swatch(this.colorOf(to)), pick)));
  }
  /** 바꾼 부품에 남은 옆면의 재질 */
  private leftEdges(o: Option): string[] {
    const { list } = this.swaps(o);
    return [...new Set((this.parts ?? []).flatMap((p) => (p.face.some((s) => targetOf(p, s, list) !== null) ? p.edge.filter((s) => targetOf(p, s, list) === null) : [])))];
  }
  private draw(): void {
    if (held(this, () => this.draw())) return;
    const { body, parts, busy } = this;
    if (!body || !this.list) return;
    const old = document.activeElement as HTMLElement | null;
    const at = body.contains(old) ? old!.dataset.finish : undefined;
    const caret = at !== undefined && (old instanceof HTMLTextAreaElement || (old instanceof HTMLInputElement && old.type === 'text')) ? [old.selectionStart, old.selectionEnd] : null;
    if (!parts) return body.replaceChildren(h('p', { class: this.failed.length ? 'nest-error' : 'cmp-status', role: this.failed.length ? 'alert' : 'status', ...SKIP }, ...mixNodes(this.failed.length ? this.failed : ['부품의 재질을 읽는 중…'])));
    const { kept } = this;
    const o = kept.list[this.at]!;
    const { lost } = this.swaps(o);
    const name = h('input', { type: 'text', class: 'nest-input', 'data-finish': 'name', 'data-i18n-keep': 'placeholder', placeholder: uiText(`안 ${this.at + 1}`), maxlength: '80', autocomplete: 'off', spellcheck: 'false' });
    name.value = o.name;
    name.disabled = !!busy;
    // 치는 사이에 다시 그려도 친 것이 남게 바로 담는다
    name.addEventListener('input', () => { o.name = name.value; });
    name.addEventListener('change', () => { o.name = name.value.trim(); this.edit('name'); });
    const edges = this.leftEdges(o);
    const roles = ROLE_KEYS.filter((r) => parts.some((p) => p.role === r));
    const status: Mixed = busy ? [busy] : this.said;
    body.replaceChildren(
      hint('재질을 바꾼 안을 여럿 두고, 원판과 엣지가 얼마나 더 드는지와 금액을 처음과 견줍니다. 모형 파일은 고치지 않습니다.'),
      ...this.furn.lapped().map((m) => h('p', { class: 'hint fin-lapped', ...SKIP }, ...mixNodes(m))),
      h('div', { class: 'nest-fields' },
        this.field('볼 안', this.select('option', kept.list.map((_, k) => [String(k), this.nameOf(k)]), String(this.at), (v) => { this.at = Number(v); this.look(); this.draw(); this.land('option'); })),
        this.field('안의 이름', name)),
      h('div', { class: 'file-acts' },
        this.button('add', '안 더하기', () => { kept.list.push({ name: '', swaps: [] }); this.at = kept.list.length - 1; this.edit('option'); }, kept.list.length >= MOST),
        this.button('copy', '이 안을 베껴 더하기', () => { kept.list.push({ name: '', swaps: [...o.swaps] }); this.at = kept.list.length - 1; this.edit('option'); }, kept.list.length >= MOST || !o.swaps.length),
        this.button('del', '이 안 지우기', () => { kept.list.splice(this.at, 1); if (!kept.list.length) kept.list.push({ name: '', swaps: [] }); this.at = Math.max(0, this.at - 1); this.edit('option'); }, kept.list.length < 2 && !o.swaps.length)),
      h('h4', { class: 'nest-head' }, '무엇을 무엇으로'),
      hint('넓은 면과 옆면의 재질이 서로 다른 이름이면 저마다 고릅니다. 갈래마다 따로 고른 것이 모든 부품에 고른 것보다 먼저입니다.'),
      ...this.rows('all', this.inside('').length, (k) => this.swapLine('', this.inside('')[k]!, k)),
      this.fold('roles', '갈래마다 따로', (el) => { for (const r of roles) { const l = this.inside(r); el.append(h('h4', { class: 'nest-head' }, ROLES[r]), ...this.rows(`role-${r}`, l.length, (k) => this.swapLine(r, l[k]!, k))); } }),
      ...(lost ? [hint(`더는 없는 재질이라 쓰지 않은 바꾸기가 ${fmtCount(lost)}개 있습니다.`)] : []),
      ...(edges.length ? [h('p', { class: 'hint finish-edges', ...SKIP }, ...mixNodes(mix`바꾼 부품의 옆면 재질은 그대로 둡니다: ${put(joinMixed(edges.map((s) => this.materialName(s)), ', '))}. 엣지도 바꾸려면 위에서 그 재질을 고르세요.`))] : []),
      this.fold('paints', '파일에 없는 재질', (el) => this.paintForm(el)),
      this.fold('kinds', '부품의 갈래 고치기', (el) => this.kindForm(el)),
      h('div', { class: 'nest-fields' }, this.field('3D 보기', this.select('mode', [['off', uiText('처음 모형')], ['one', uiText('이 안으로 칠한 것')], ['side', uiText('처음과 모든 안을 나란히')]], this.mode, (v) => this.see(v as Mode)))),
      h('p', { class: 'nest-error', id: 'finish-error', role: 'alert', hidden: !this.failed.length && !this.bad.size, ...SKIP }, ...mixNodes(this.failed.length ? this.failed : this.bad.size ? [markHint([...this.bad.values()][0]!, usesDecimalComma(this.lang)) || '값을 읽지 못했습니다. 0이거나 0보다 큰 수를 넣으세요.'] : [])),
      h('div', { class: 'file-acts' },
        this.button('run', '셈하기', () => void this.run()),
        this.button('open', '이 안으로 보기', () => void this.show(), !this.made(o)),
        this.button('pitch', '제안서', () => void this.pitch(), false, { 'aria-expanded': String(this.pitching) })),
      h('p', { class: 'cmp-status', role: 'status', ...SKIP }, ...mixNodes(status)),
      busy ? h('progress', { max: 1, 'aria-label': busy, style: 'width:100%' }) : '',
      ...this.answer(),
      ...(this.pitching && this.proposal ? [this.proposal.render()] : []),
    );
    if (at === undefined || document.activeElement === old) return;
    this.land(at);
    const now = document.activeElement as HTMLInputElement;
    if (caret && now?.dataset.finish === at) now.setSelectionRange(...(caret as [number, number]));
  }
  private see(mode: Mode): void {
    this.mode = mode;
    if (mode !== 'side' && this.from) { this.host.fly(this.from); this.from = null; }
    if (mode === 'off') this.stand.hide();
    else this.host.modelled();
    this.look();
    this.land('mode');
  }
  private paintForm(el: HTMLElement): void {
    const { fresh } = this;
    const name = h('input', { type: 'text', class: 'nest-input', 'data-finish': 'paint-name', maxlength: String(LONG), autocomplete: 'off', spellcheck: 'false' });
    name.value = fresh.name;
    name.addEventListener('input', () => { fresh.name = name.value; });
    const color = h('input', { type: 'color', class: 'finish-color', 'data-finish': 'paint-color', value: fresh.color });
    color.addEventListener('input', () => { fresh.color = color.value; });
    const add = (): void => {
      const s = fresh.name.trim();
      const known = this.stats.some((x) => x.name === s) || this.paints.some((x) => x.name === s);
      if (!s || known) { this.failed = [s ? '같은 이름의 재질이 이미 있습니다. 다른 이름을 넣으세요.' : '재질의 이름을 넣으세요.']; this.draw(); return this.land('paint-name'); }
      this.paints.push({ name: s, color: fresh.color });
      this.keepPaints();
      this.fresh = { name: '', color: fresh.color };
      this.failed = [];
      this.draw();
      this.land('paint-name');
    };
    el.append(
      hint('쓰려는 마감재의 이름과 색을 적습니다. 3D 보기와 제안서의 그림에는 이 색으로 칠하고, 그림을 넣으면 그 무늬로 칠합니다. 이 브라우저에 기억해 다른 파일에서도 쓰고, 그림은 이 기기 밖으로 나가지 않습니다.'),
      h('div', { class: 'nest-fields' }, this.field('재질의 이름', name), this.field('색', color)),
      h('div', { class: 'file-acts' }, this.button('paint-add', '재질 더하기', add)),
      ...this.rows('paints', this.paints.length, (k) => {
        const x = this.paints[k]!;
        const tint = h('input', { type: 'color', class: 'finish-color', 'data-finish': `paint-${k}`, value: x.color, 'aria-label': mixText(mix`${nameText(x.name)}의 색`), 'data-i18n-keep': 'aria-label' });
        tint.addEventListener('change', () => { x.color = tint.value; this.keepPaints(); this.look(); this.draw(); });
        return h('li', { class: 'finish-paint' }, tint, h('span', SKIP, ...mixNodes([nameText(x.name)])), ...this.picForm(x, k), this.button(`paint-del-${k}`, '지우기', () => { this.paints.splice(k, 1); this.setPic(x.name, null); this.keepPaints(); this.look(); this.draw(); this.land('paint-name'); }, false, { 'aria-label': mixText(mix`${nameText(x.name)} 지우기`), 'data-i18n-keep': 'aria-label' }));
      }),
    );
  }
  /** 616차: 그 재질의 그림: 넣고 빼고, 한 장이 덮는 크기와 결이 가는 쪽을 고친다 */
  private picForm(x: Paint, k: number): HTMLElement[] {
    const pic = this.pics.get(x.name);
    const say = (what: string): Record<string, string> => ({ 'aria-label': mixText(joinMixed([[nameText(x.name)], [what]])), 'data-i18n-keep': 'aria-label' });
    const name = pic ? '그림 바꾸기…' : '그림 넣기…';
    const take = this.button(`pic-${k}`, name, () => pickSkp(take, (f) => void this.takePic(x, k, f), '.png,.jpg,.jpeg,.webp,image/png,image/jpeg,image/webp'), false, say(name));
    if (!pic) return [take];
    const { name: unit, per } = plainUnit(this.d.units);
    const inch = ['in', 'ft', 'yd'].includes(unit);
    const comma = usesDecimalComma(this.lang);
    const long = (what: 'w' | 'h', label: string): HTMLElement => {
      const key = `pic-${what}-${k}`;
      const el = h('input', { type: 'text', class: 'nest-input', inputmode: 'decimal', 'data-finish': key, maxlength: '40', autocomplete: 'off', ...say(label), ...(this.bad.has(key) ? { 'aria-invalid': 'true', 'aria-describedby': 'finish-error' } : {}) });
      el.value = this.bad.get(key) ?? String(+(pic[what] / per).toFixed(inch ? 4 : 1)).replace('.', comma ? ',' : '.');
      el.addEventListener('change', () => {
        const s = el.value.trim();
        const v = nestLength('length', inch || !/^[\d.,\s]+$/.test(s) ? s : `${s} ${unit}`, inch ? 'in' : 'mm', comma);
        this.bad.delete(key);
        if (v === null || v <= 0) { this.bad.set(key, el.value); this.draw(); return this.land(key); }
        this.setPic(x.name, { ...pic, [what]: v });
        this.land(key);
      });
      return h('label', { class: 'nest-field' }, h('span', { 'data-i18n-skip': '' }, `${uiText(label)}(${unit})`), el);
    };
    const side = this.select(`pic-side-${k}`, [['', uiText('그림의 세로')], ['side', uiText('그림의 가로')]], pic.side ? 'side' : '', (v) => { const { side: _, ...rest } = pic; void _; this.setPic(x.name, v ? { ...rest, side: true } : rest); this.land(`pic-side-${k}`); });
    return [
      h('img', { class: 'finish-pic', src: pic.src, alt: '' }), take,
      this.button(`pic-off-${k}`, '그림 빼기', () => { this.setPic(x.name, null); this.land(`pic-${k}`); }, false, say('그림 빼기')),
      h('div', { class: 'nest-fields finish-pic-size' }, long('w', '그림이 덮는 폭'), long('h', '그림이 덮는 높이'), this.field('결이 가는 쪽', side)),
    ];
  }
  private setPic(name: string, pic: Pic | null): void {
    const pics = new Map(this.pics);
    if (pic) pics.set(name, pic);
    else if (!pics.delete(name)) return;
    this.pics = pics;
    void savePic(name, pic).then((ok) => { if (!ok) { this.said = ['그림을 이 브라우저에 기억하지 못했습니다. 이 창에서만 씁니다.']; this.draw(); } });
    this.look();
    this.draw();
  }
  private async takePic(x: Paint, k: number, file: File): Promise<void> {
    const { list } = this;
    this.failed = [];
    try {
      const { pic, color } = await takePic(file);
      // 그사이 지웠거나 다른 문서로 옮겼으면 넣지 않는다
      if (this.list !== list || !this.paints.includes(x)) return;
      // 그림의 바이트를 읽을 수 있는지 먼저 본다
      bytesOf(pic);
      const had = this.pics.get(x.name);
      x.color = color;
      this.keepPaints();
      this.setPic(x.name, had ? { ...had, src: pic.src, h: Math.round((had.w * pic.h) / pic.w) } : pic);
    } catch (e) {
      console.error(e);
      if (this.list !== list) return;
      this.failed = ['그림 파일을 읽지 못했습니다.'];
      this.draw();
    }
    this.land(`pic-${k}`);
  }
  private keepPaints(): void {
    if (!savePaints(safeStorage(), this.paints)) this.said = ['적은 것을 이 브라우저에 기억하지 못했습니다. 이 창에서만 씁니다.'];
  }
  private kindForm(el: HTMLElement): void {
    const { rows } = this.list!;
    const { aparts } = this.furn;
    const of = rows.map((_, row) => { const i = aparts.findIndex((a) => a.row === row); return i < 0 ? 'body' : this.parts![i]!.role; });
    el.append(hint(`문짝과 서랍 앞판은 「만들기 전 점검」이 찾은 것이고, 상판은 바닥에서 ${fmtCount(HIGH)} mm보다 낮고 다른 판에 얹혀 누운 것입니다. 다르면 고치세요.`), ...this.rows('kinds', rows.length, (k) => {
      const r = rows[k]!;
      const mark = rowMark(r);
      const x = this.select(`kind-${k}`, PICKED.map((v) => [v, uiText(ROLES[v])]), of[k]!, (v) => {
        const { kept } = this;
        kept.roles = [...kept.roles.filter(([m]) => m !== mark), [mark, v]];
        this.recount();
        this.edit(`kind-${k}`);
      });
      return h('li', {}, h('label', { class: 'nest-turn' }, h('span', SKIP, ...mixNodes(mix`${put([`${noOf(rows, k)}번`])} ${put(names(r))}`)), x));
    }));
  }
  /** 이 안의 목록과 도면을 이 탭에서 */
  private async show(): Promise<void> {
    const o = this.kept.list[this.at]!;
    const x = this.made(o);
    if (!x || this.busy) return;
    const turn = ++this.turn;
    this.busy = '마감을 바꾸는 중…';
    this.failed = [];
    this.draw();
    const got = this.files.get(x.key) ?? (await this.host.make(x.ask, (f) => { const p = this.body?.querySelector('progress'); if (p) p.value = f; }));
    if (turn !== this.turn) return;
    this.busy = '';
    if ('why' in got || !got.made) { this.failed = 'why' in got ? got.why : ['부품을 다시 찾지 못했습니다.']; return this.draw(); }
    this.files.set(x.key, got);
    this.draw();
    this.host.open({ ...got, plates: structuredClone(got.plates!) }, this.nameOf(this.at), x.tapes, x.key);
  }
  private async pitch(): Promise<void> {
    if (!this.proposal) {
      let m: typeof import('./proposalview');
      try {
        m = await import('./proposalview');
      } catch (e) {
        return this.host.failed('제안서', () => void this.pitch(), e);
      }
      this.host.loaded('제안서');
      if (!this.list) return;
      this.proposal ??= new m.ProposalView({ finish: this, quote: () => this.host.quote(), viewer: () => this.host.viewer(), camera: (box) => this.host.camera(box), draw: () => this.draw(), niches: (cls) => this.host.niches?.(cls) ?? Promise.resolve(null) });
    }
    this.pitching = !this.pitching;
    this.draw();
    this.land('pitch');
  }

  // ───────────────────────── 답 ─────────────────────────

  private diff(now: number, was: number, per: 1 | 100 = 1): string {
    const d = now - was;
    return d ? `${d > 0 ? '+' : '−'}${quantityText(Math.abs(d), per, this.lang)}` : '';
  }
  /** 갈래의 합: 장수나 길이 */
  private sum = (t: Trial, group: 'board' | 'bar' | 'edge'): number => t.lines.reduce((n, x) => n + (x.group === group ? x.n : 0), 0);
  private answer(): HTMLElement[] {
    const all = this.compared();
    if (!all) return [];
    const [first, ...rest] = all as [Compared, ...Compared[]];
    const base = first.trial!;
    const { currency } = base;
    const run = ['in', 'ft', 'yd'].includes(plainUnit(this.d.units).name) ? 'ft' : 'm';
    const has = (g: 'bar' | 'edge'): boolean => all.some((x) => x.trial && this.sum(x.trial, g));
    const [bars, edges] = [has('bar'), has('edge')];
    const heads = ['원판', ...(bars ? ['각재'] : []), ...(edges ? ['엣지'] : []), '재료비', '고객이 낼 금액'];
    /** 좁은 패널에서도 수가 갈리지 않게 이름은 한 줄을 다 쓰고, 차는 아랫줄에 */
    const line = (x: Compared, k: number): HTMLElement[] => {
      const t = x.trial;
      const cell = (now: Mixed, more = ''): HTMLElement => h('td', {}, ...mixNodes(now), more ? h('small', {}, more) : '');
      const count = (g: 'board' | 'bar'): HTMLElement => (t ? cell([F(fmtCount(this.sum(t, g)))], k ? this.diff(this.sum(t, g), this.sum(base, g)) : '') : cell([]));
      const money = (v: bigint | null, was: bigint | null): HTMLElement => (v === null ? cell(['셈하지 못함']) : cell([F(moneyText(v, currency, this.lang))], was !== null && was !== v ? `${v > was ? '+' : '−'}${moneyText(v > was ? v - was : was - v, currency, this.lang)}` : ''));
      return [
        h('tr', { class: 'finish-name' }, h('th', { scope: 'rowgroup', colspan: heads.length }, x.name)),
        h('tr', {}, count('board'), ...(bars ? [count('bar')] : []), ...(edges ? [t ? cell([F(`${quantityText(this.sum(t, 'edge'), 100, this.lang)} ${run}`)], k ? this.diff(this.sum(t, 'edge'), this.sum(base, 'edge'), 100) : '') : cell([])] : []), t ? money(this.costOf(t), k ? this.costOf(base) : null) : cell([]), money(x.price, k ? first.price : null)),
      ];
    };
    const whys = all.filter((x) => x.whys.length || x.trial?.loose);
    /** 값이 없는 재료들: 안을 넘어 한 번씩 */
    const blank = [...new Map(all.flatMap((x) => (x.trial?.lines ?? []).filter((l) => l.amount === null && !l.some).map((l) => [l.key, l] as const))).values()];
    const lots = [...new Map(rest.flatMap((x) => (x.trial?.lots ?? []).filter((l) => !base.lots.some((b) => b.mark === l.mark)).map((l) => [l.mark, l] as const))).values()];
    return [
      h('h4', { class: 'nest-head' }, '처음과 견주기'),
      ...(this.old ? [h('p', { class: 'hint finish-stale' }, '값이나 원판을 고쳤습니다. 「셈하기」를 누르면 다시 셈합니다.')] : []),
      h('div', { class: 'sets-table finish-table' }, h('table', {}, h('thead', {}, h('tr', {}, ...heads.map((x) => h('th', { scope: 'col' }, x)))), ...all.map((x, k) => h('tbody', SKIP, ...line(x, k))))),
      ...(edges ? [] : [hint('엣지로 셀 재질을 고르지 않았습니다. 「옆면 재질과 엣지」에서 고르면 엣지의 길이와 값도 견줍니다.')]),
      hint('재료비는 만드는 사람만 보는 값입니다. 고객이 낼 금액은 「견적서」의 품값과 이윤, 부가세, 더하는 줄로 셈합니다. 남은 토막과 이미 자른 원판은 넣지 않습니다.'),
      ...(whys.length ? [h('ul', { class: 'nest-left finish-whys', ...SKIP }, ...whys.flatMap((x) => [...x.whys, ...(x.trial?.loose ? [[`무늬를 이을 수 없게 된 묶음 ${fmtCount(x.trial.loose)}개`]] : [])].map((m) => h('li', {}, ...mixNodes(mix`${F(x.name)}: ${put(m)}`)))))] : []),
      ...rest.flatMap((x, k) => (x.trial ? [this.fold(`lines-${k}`, '원판과 엣지마다', (el) => el.append(...this.lines(x.trial!, base)))].map((el) => { el.querySelector('summary')!.replaceChildren(...mixNodes(mix`${F(x.name)}: 원판과 엣지마다`)); el.querySelector('summary')!.setAttribute('data-i18n-skip', ''); return el; }) : [])),
      ...(blank.length || !currency ? [this.currency()] : []),
      ...(blank.length ? [h('h4', { class: 'nest-head' }, '값을 넣지 않은 재료'), ...this.rows('blank', blank.length, (k) => this.priceLine(blank[k]!, k))] : []),
      ...(lots.length ? [h('h4', { class: 'nest-head' }, '새로 드는 원판의 결'), hint('결이 있는 재질이면 「결을 지킴」으로 두세요. 돌려 앉히지 못해 원판이 더 들 수 있습니다.'), ...this.rows('lots', lots.length, (k) => this.lotLine(lots[k]!, k))] : []),
      this.amountForm(),
    ];
  }
  private lines(t: Trial, base: Trial): HTMLElement[] {
    const say = (l: Trial['lines'][number], n: number): Mixed => mix`${put(l.say)}: ${F(l.per === 'm' || l.per === 'ft' ? `${quantityText(n, perOf(l.per), this.lang)} ${l.per}` : mixText([l.per === 'sheet' ? `원판 ${fmtCount(n)}장` : `${fmtCount(n)}개`]))}`;
    const of = (x: Trial): Map<string, Trial['lines'][number]> => new Map(x.lines.filter((l) => l.group !== 'goods' && !l.some).map((l) => [l.key, l]));
    const [was, now] = [of(base), of(t)];
    const out = [...new Set([...now.keys(), ...was.keys()])].flatMap((key): HTMLElement[] => {
      const [a, b] = [was.get(key), now.get(key)];
      const n = b?.n ?? 0;
      return a?.n === n ? [] : [h('li', {}, ...mixNodes([...say((b ?? a)!, n), F(` (${this.diff(n, a?.n ?? 0, perOf((b ?? a)!.per))})`)]))];
    });
    return [out.length ? h('ul', { class: 'nest-left', ...SKIP }, ...out) : hint('처음과 같습니다.')];
  }
  /** 재료비 셈의 통화와 같은 것이다 */
  private currency(): HTMLElement {
    return h('div', { class: 'nest-fields' }, this.field('통화', this.select('currency', CURRENCIES.map((c) => [c, c ? `${c} ${moneyText(0n, c, 'en').replace(/[\d.]/g, '')}` : uiText('기호 없이')]), loadBook(safeStorage()).currency, (v) => {
      if (isCurrency(v) && !editBook(safeStorage(), (b) => { b.currency = v; })) this.said = ['적은 것을 이 브라우저에 기억하지 못했습니다. 이 창에서만 씁니다.'];
      this.draw();
      this.land('currency');
    })));
  }
  private priceLine(l: Trial['lines'][number], k: number): HTMLElement {
    const key = `price-${k}`;
    const x = h('input', { type: 'text', class: 'nest-input', 'data-finish': key, inputmode: 'decimal', autocomplete: 'off', spellcheck: 'false', maxlength: '20', ...(this.bad.has(l.key) ? { 'aria-invalid': 'true', 'aria-describedby': 'finish-error' } : {}) });
    const kept = loadBook(safeStorage()).prices.get(l.key);
    x.value = this.bad.get(l.key) ?? (kept ? priceTyped(kept, this.lang) : '');
    x.disabled = !!this.busy;
    x.addEventListener('change', () => {
      const v = x.value.trim() ? readPrice(x.value, usesDecimalComma(this.lang)) : '';
      if (v === null) this.bad.set(l.key, x.value);
      else {
        this.bad.delete(l.key);
        if (!editBook(safeStorage(), (b) => { b.prices.delete(l.key); if (v) b.prices.set(l.key, v); })) this.said = ['적은 것을 이 브라우저에 기억하지 못했습니다. 이 창에서만 씁니다.'];
      }
      this.draw();
      this.land(key);
    });
    return h('li', {}, h('label', { class: 'nest-turn' }, h('span', SKIP, ...mixNodes(l.say), ' ', h('small', {}, uiText(PERS[l.per][1]))), x));
  }
  private lotLine({ mark, say, turn }: Trial['lots'][number], k: number): HTMLElement {
    const unit = ['in', 'ft', 'yd'].includes(plainUnit(this.d.units).name) ? 'in' : 'mm';
    const comma = usesDecimalComma(this.lang);
    const now = loadNest(safeStorage(), unit, comma);
    const pick = this.select(`lot-${k}`, [['', uiText('위와 같음')], ['1', uiText('돌려도 됨')], ['0', uiText('결을 지킴')]].map(([v, s]) => [v!, v ? s! : uiText(now.turn ? '모든 원판처럼(돌려도 됨)' : '모든 원판처럼(결을 지킴)')]), now.lots.get(mark)?.turn ?? turn, (v) => {
      saveNest(safeStorage(), unit, comma, { ...now, lots: new Map([[mark, { ...(now.lots.get(mark) ?? NO_BOARD), turn: v as '' | '1' | '0' }]]) });
      this.draw();
      this.land(`lot-${k}`);
    });
    return h('li', {}, h('label', { class: 'nest-turn' }, h('span', SKIP, ...mixNodes(say)), pick));
  }
  /** 안의 금액을 직접 적기 */
  private amountForm(): HTMLElement {
    const o = this.kept.list[this.at]!;
    const x = h('input', { type: 'text', class: 'nest-input', 'data-finish': 'amount', inputmode: 'decimal', autocomplete: 'off', spellcheck: 'false', maxlength: '20', ...(this.bad.has('amount') ? { 'aria-invalid': 'true', 'aria-describedby': 'finish-error' } : {}) });
    x.value = this.bad.get('amount') ?? (o.amount ? priceTyped(o.amount, this.lang) : '');
    x.disabled = !!this.busy;
    x.addEventListener('change', () => {
      const v = x.value.trim() ? readPrice(x.value, usesDecimalComma(this.lang)) : '';
      if (v === null) this.bad.set('amount', x.value);
      else { this.bad.delete('amount'); if (v) o.amount = v; else delete o.amount; this.save(); }
      this.draw();
      this.land('amount');
    });
    return h('div', { class: 'nest-fields' }, this.field('이 안에서 고객이 낼 금액을 직접 적기(비우면 셈한 것)', x));
  }
}
