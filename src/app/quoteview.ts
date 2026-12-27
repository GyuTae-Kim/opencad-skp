/**
 * 605차: 「판 부품」 탭의 「견적서」(누를 때 받는 조각) — 가구마다 그림 · 크기 · 재질 · 수량 · 금액이 든 고객용 견적서와, 만드는 사람만 보는 속셈을 인쇄하고 CSV로 낸다.
 * 전에는 재료비(costview.ts)가 원판과 철물의 값을 그대로 드러내, 고객에게 줄 것은 다른 프로그램에서 가구마다 다시 그리고 재고 적어야 했다
 *
 * - 가구는 「가구 나누기」의 것이고, 모양과 철물이 같은 것은 한 줄에 수량으로 적는다. 어느 가구에도 들지 않은 부품(여러 장에 걸친 상판)도 한 줄로 넣는다: 말없이 빠지면 그만큼 싸게 부른다
 * - 하나의 값은 재료비에 품과 이윤을 얹어 내거나 직접 적는다. 셈은 quote.ts, 종이는 quotepaper.ts다. 품값 · 이윤 · 세율은 앱이 정하지 않는다
 * - 재료비를 다 셈하지 못했으면 이 화면과 속셈에만 말한다. 고객의 종이에는 재료비도 품도 이윤도 넘기지 않는다
 * - 그림은 조립 설명서의 다 된 모양과 같은 선 그림(번호 없이)이나, 고른 장면(Scene)의 선 그림이다. 크기는 치수 도면의 전체 크기와 같이 철물까지 잰다
 * - 업체의 것과 값을 정하는 법은 이 브라우저에(quotestore.ts), 가구마다 고친 것과 받는 사람, 낸 견적은 이 파일의 것으로(keep.ts) 기억한다. 어디로도 보내지 않는다
 * - 인쇄하면 그 견적의 가구 번호 · 크기 · 값을 적어 두고, 다음에 고친 파일에서 무엇이 달라졌는지 말한다
 * - 일의 양: 가구의 갈래마다 그림 하나(steplay.ts). 치는 동안에는 셈만 다시 하고 재료비는 다시 묻지 않는다
 */
import type { CameraState } from 'opencad-viewer3d';
import { metadataForLanguage } from '../../site/i18n-core.mjs';
import { shapeOf } from '../convert/hide';
import { boxOf, pace } from './apartmesh';
import { safeStorage } from './backdrop';
import type { CostView, Shares } from './costview';
import type { SkpDoc } from './doc';
import { h } from './dom';
import { printPages } from './exporter';
import { fileText as F, isAppName, isolateText, joinMixed, mix, type Mixed, nameText, plainText } from './filetext';
import { fmtCount, fmtNum } from './format';
import type { FurnView, Kind, Unit } from './furnview';
import type { GoodsView } from './goodsview';
import { mixNodes, mixText, uiText } from './i18n';
import { pickSkp } from './infotab';
import { standing } from './loadworld';
import { markHint, moneyText, priceTyped, readPrice } from './money';
import { lotMark } from './neststore';
import { kindName } from './owners';
import { folder } from './packlay';
import { groupSection, hint } from './panel';
import { loadPaper, savePaper } from './paperstore';
import { nameOf, save } from './partscsv';
import { names, put } from './platetext';
import { MARGIN, PAPERS } from './printscale';
import type { MeshCut, PlateList } from './protocol';
import { type Ask, type Change, changesOf, type Extra, inside, type Quoted, quoted, ROUNDS, type Rules, sameSent, type Sent, STEPS, partText, TAXES } from './quote';
import { dayName } from './leaddates';
import { clientCsv, clientPages, type Maker, makerCsv, makerPage, type Paper, partOf } from './quotepaper';
import { editFirm, type Firm, freshQuote, type KeptLine, type KeptQuote, loadFirm, packQuote, someQuote } from './quotestore';
import { gather } from './sizeview';
import { nodeName } from './tree';
import { figOf, figSvg, viewFor } from './steplay';
import { mmPerSceneUnit, plainUnit, usesDecimalComma } from './units';

export interface QuoteHost {
  cost(): Promise<CostView | null>;
  goods(): Promise<GoodsView | null>;
  /** 장면의 그림에 쓸 지금 화면의 카메라와 단면 */
  camera(): CameraState | null;
  cuts(): MeshCut[];
  track(format: 'csv'): void;
  /** 620차: 공정 시간과 납기에서 셈한 다 되는 날. 셈할 수 없으면 null */
  finish(): Promise<number | null>;
  /** 622차: 그 부품들(aparts의 번호)에 칠하는 도료의 이름들. 칠하지 않으면 null */
  paint?(own: readonly number[]): Mixed | null;
}
/** 견적의 한 줄이 될 것. nos: 가구 번호(0: 나누지 않음, −1: 어느 가구에도 들지 않은 것) */
interface Row {
  nos: number[];
  units: readonly (Unit | null)[];
  own: readonly number[];
  /** 고치지 않았을 때의 이름과, 만드는 사람이 보는 이름 */
  name: Mixed;
  told: Mixed;
}
interface Info {
  /** 폭 · 깊이 · 높이(mm) */
  size: readonly number[] | null;
  mat: Mixed;
  svg: string;
}
type Format = 'print' | 'csv';
const SKIP = { 'data-i18n-skip': '' };
/** 그림의 칸(mm) */
const ROOM = [40, 28] as const;
const MOST_MORE = 50;
/** 로고의 가장 큰 화소 */
const LOGO = [900, 360] as const;
const FAILED = '견적을 셈하지 못했습니다.';
const WRONG = '값을 읽지 못했습니다. 0이거나 0보다 큰 수를 넣으세요.';
const SHAPE = '';
const NO_PIC = '-';

export class QuoteView {
  private list: PlateList | null = null;
  private turn = 0;
  private opened = false;
  private failed = '';
  private rows: Row[] | null = null;
  private infos = new Map<string, Promise<Info | undefined>>();
  private pics = new Map<string, Promise<string>>();
  private cost: CostView | null = null;
  private shares: Shares | null = null;
  /** 이 파일의 것. null이면 기억에서 아직 읽지 않았다 */
  private q: KeptQuote | null = null;
  private firm: Firm;
  /** 읽지 못한 글이 든 칸 */
  private readonly bad = new Map<string, string>();
  private lost = false;
  /** 쳤지만 아직 적지 않은 것이 있다: 다시 그려 칸이 없어지기 전에 적는다 */
  private dirty = false;
  private printing = false;
  /** 620차: 다 되는 날을 적으라고 했는데 셈하지 못했다 */
  private unready = false;
  private said: Mixed[] = [];
  /** 견줄 앞 견적(sent의 몇째) */
  private against = 0;
  private body: HTMLElement | null = null;

  constructor(
    private readonly host: QuoteHost,
    private readonly d: SkpDoc,
    private readonly furn: FurnView,
  ) {
    this.firm = loadFirm(safeStorage());
  }

  set(list: PlateList | null): void {
    this.turn++;
    [this.list, this.rows, this.q, this.shares, this.printing, this.failed, this.said, this.against, this.dirty] = [list, null, null, null, false, '', [], 0, false];
    this.infos.clear();
    this.pics.clear();
    this.bad.clear();
  }
  /** 기억한 것을 되살렸거나 지웠다 */
  apply(): void {
    this.q = null;
    this.bad.clear();
  }
  /** 가구를 나눈 것이나 철물에서 세는 것이 달라졌다 */
  regroup(): void {
    this.rows = null;
    this.infos.clear();
    if (this.opened) void this.run();
  }
  /** 재료비가 달라졌다 */
  recost(): void {
    this.shares = null;
    this.tell();
  }
  /** 622차: 칠하는 것이 달라졌다: 재질의 칸에 적는 도료도 */
  repaint(): void {
    this.infos.clear();
    this.recost();
    if (this.opened) this.draw();
  }
  open(): void {
    this.opened = true;
    void this.run();
  }
  /** 615차: 화면 없이 고객이 낼 합계만(finishview.ts). why: 낼 수 없는 까닭, typed: 값을 직접 적은 가구의 번호들과 고객이 볼 이름 */
  async total(): Promise<{ total: bigint; currency: Shares['currency']; why: string; lacks: Mixed[]; typed: { nos: readonly number[]; name: Mixed }[]; tax: Rules['tax'] } | null> {
    await this.run();
    if (!this.rows) return null;
    const now = this.now();
    const s = this.shares;
    return { total: now.q.total, currency: this.currency, why: this.why(now), lacks: now.asks.some((a) => a.typed === null) ? [...(s?.missing ?? []), ...now.blank.flat()] : [], typed: now.rows.flatMap((r, i) => (now.asks[i]!.typed === null ? [] : [{ nos: r.nos, name: this.title(r) }])), tax: this.rules.tax };
  }
  close(): void {
    this.opened = false;
    this.turn++;
    this.printing = false;
  }

  // ───────────────────────── 모으기 ─────────────────────────

  private get lang(): string {
    return document.documentElement.lang || 'ko';
  }
  private get kept(): KeptQuote {
    return (this.q ??= this.furn.kept?.quote ?? freshQuote());
  }
  private get rules(): Rules {
    return this.kept.rules ?? this.firm.rules;
  }
  private async run(): Promise<void> {
    const turn = ++this.turn;
    const alive = (): boolean => turn === this.turn;
    // 기억한 것은 가구를 되살린 다음에 읽는다: 그 전에 읽으면 고친 파일에서 앞 판의 것을 놓친다
    [this.failed, this.printing, this.rows] = ['', false, null];
    this.draw();
    try {
      const { furn } = this;
      if (!(await furn.ready()) || !alive()) return;
      const goods = await this.host.goods();
      const counted = !!(await goods?.ready());
      this.cost = await this.host.cost();
      await this.cost?.ready();
      if (!alive() || !this.list) return;
      const { units } = furn;
      const got = units.length ? await pace(furn.kinds(units, this.all, false, counted ? (u) => goods!.mark(u) : undefined), alive) : { kinds: [] };
      if (!got || !alive()) return;
      this.rows = this.rowsOf(got.kinds);
      this.shares = null;
      this.draw();
    } catch (e) {
      console.error(e);
      if (!alive()) return;
      this.failed = FAILED;
      this.draw();
    }
  }
  private get all(): Map<number, null> {
    const { meshes, lines } = this.d.scene;
    return new Map(Array.from({ length: meshes.length + lines.length }, (_, i) => [i, null]));
  }
  private rowsOf(kinds: readonly Kind[]): Row[] {
    const { furn, d } = this;
    if (!furn.units.length) {
      // 모두가 든 묶음의 이름. 파일의 이름은 고객에게 보일 이름이 아닐 수 있어 쓰지 않는다
      const [first, ...others] = furn.aparts.map((a) => a.path);
      const node = (first ?? []).filter((x, k) => others.every((l) => l[k] === x)).at(-1);
      const name = node === undefined || !d.tree ? '' : nodeName(d.tree, node);
      return [{ nos: [0], units: [null], own: furn.aparts.map((_, i) => i), name: !name.trim() || isAppName(name) ? ['가구'] : [F(name)], told: [F(d.name)] }];
    }
    const rows = kinds.map((k): Row => {
      const plain = plainText(k[0].name);
      return { nos: k.map((u) => u.no), units: k, own: k[0].own, name: isAppName(plain) || !plain.trim() ? mix`가구 ${F(String(k[0].no))}` : k[0].name, told: kindName(k) };
    });
    const { rest } = furn;
    const more = [...new Set(rest.map((i) => furn.aparts[i]!.row))].map((r) => names(this.list!.rows[r]!));
    if (rest.length || this.cost?.forQuote()?.of(null).cost) rows.push({ nos: [-1], units: [null], own: rest, name: more.length ? joinMixed(more.slice(0, 3), ', ') : ['그 밖의 부품'], told: ['어느 가구에도 들지 않음'] });
    return rows;
  }
  /** 가구 하나의 크기와 재질, 그림 */
  private info(row: Row): Promise<Info | undefined> {
    const key = row.nos.join();
    let job = this.infos.get(key);
    if (!job) {
      const { list } = this;
      this.infos.set(key, (job = pace(this.look(row), () => this.list === list)));
    }
    return job;
  }
  private *look({ own, units }: Row): Generator<void, Info> {
    const { d, furn } = this;
    const list = this.list!;
    if (!own.length) return { size: null, mat: [], svg: '' };
    const { aparts } = furn;
    // 넓게 쓴 재질부터 셋까지
    const areas = new Map<string, number>();
    for (const i of own) { const r = list.rows[aparts[i]!.row]; for (const m of r?.mats ?? []) if (!isAppName(m)) areas.set(m, (areas.get(m) ?? 0) + r!.size[0] * r!.size[1]); }
    const coat = this.host.paint?.(own);
    const mat = joinMixed([joinMixed([...areas].sort((a, b) => b[1] - a[1]).slice(0, 3).map(([m]) => [nameText(m)]), ', '), ...(coat ? [mix`칠 ${put(coat)}`] : [])].filter((m) => m.length));
    const mm = mmPerSceneUnit(d.scene.units);
    const base = boxOf(d, aparts[own[0]!]!).min;
    const { at, size } = yield* standing(d, furn, own, units[0] ?? { no: 0, name: [], own });
    const shapes = [];
    for (const i of own) {
      const got = yield* gather(d, list, this.all, [aparts[i]!]);
      const by = boxOf(d, aparts[i]!).min.map((v, c) => (v - base[c]!) * mm);
      const move = (a: Float64Array): Float64Array => a.map((v, k) => v + by[k % 3]!);
      shapes.push(yield* shapeOf(got.bodies.map((b) => move(b.tris)), move(got.edges), move(got.silent)));
    }
    const fig = yield* figOf({ shapes, light: [], dark: [{ own: shapes.map((_, i) => i), by: [0, 0, 0] }], frame: viewFor(at, []).frame, room: ROOM, words: [], ties: [] });
    return { size, mat, svg: figSvg(fig) };
  }
  /** 장면들: 이름의 지문(sheetsview.ts와 같은 약속)과 이름 */
  private get scenes(): { mark: string; name: Mixed }[] {
    const { pages } = this.d;
    return pages.map((x, i) => ({ mark: lotMark(`${x.name}\n${pages.slice(0, i).filter((y) => y.name === x.name).length}`), name: x.unnamed ? [x.name] : [F(x.name)] }));
  }
  /** 장면의 선 그림. 치수와 글은 이 크기에서 읽을 수 없어 넣지 않는다 */
  private scene(mark: string): Promise<string> {
    let job = this.pics.get(mark);
    if (!job) {
      const { d, host, list } = this;
      const page = d.pages[this.scenes.findIndex((x) => x.mark === mark)];
      this.pics.set(mark, (job = (async () => {
        const now = host.camera();
        if (!page || !now) return '';
        const [m, { linesSvg }] = await Promise.all([import('./sheetscene'), import('./sheetlay')]);
        return (await pace((function* () {
          const s = m.subjectOf(d, page, now);
          const own = m.posed(d, s);
          const parts = m.visibleParts(own);
          const cuts = m.cutsOf(s, host.cuts());
          const fit = m.fitScene(s, s.camera.projection === 'perspective' ? null : { box: yield* m.extentOf(own, parts, s.camera), words: [], along: [] }, ROOM, null, mmPerSceneUnit(d.scene.units));
          const lines = yield* m.drawScene(own, yield* m.gatherScene(own, parts, cuts, fit.camera, true), cuts, fit, ROOM, d.scene.bounds ?? { min: [0, 0, 0], max: [1, 1, 1] }, false);
          return linesSvg({ ...lines, notes: [], marks: [], words: [] }).outerHTML;
        })(), () => this.list === list)) ?? '';
      })()));
    }
    return job;
  }
  private async pic(row: Row): Promise<string> {
    const { pic = SHAPE } = this.lineOf(row) ?? {};
    return pic === NO_PIC ? '' : pic !== SHAPE && this.scenes.some((x) => x.mark === pic) ? this.scene(pic) : ((await this.info(row))?.svg ?? '');
  }

  // ───────────────────────── 고치기 ─────────────────────────

  private lineOf(row: Row): KeptLine | undefined {
    return this.kept.lines.find((l) => l.nos.includes(row.nos[0]!));
  }
  /** 그 줄의 것을 고친다. undefined는 처음대로 */
  private edit(row: Row, part: { [K in keyof KeptLine]?: KeptLine[K] | undefined }): void {
    const q = this.kept;
    const next = Object.fromEntries(Object.entries({ ...this.lineOf(row), ...part, nos: row.nos }).filter(([, v]) => v !== undefined)) as unknown as KeptLine;
    // 묶음이 갈라졌으면 나머지 번호의 것은 그대로 남는다
    const rest = q.lines.map((l) => ({ ...l, nos: l.nos.filter((n) => !row.nos.includes(n)) })).filter((l) => l.nos.length);
    q.lines = Object.keys(next).length > 1 ? [...rest, next] : rest;
  }
  private save(): void {
    const q = this.kept;
    void this.furn.remember(() => ({ quote: someQuote(q) ? q : undefined }));
  }
  private setFirm(part: Partial<Firm>, done: boolean): void {
    this.firm = { ...this.firm, ...part };
    if (done) this.lost = !editFirm(safeStorage(), part);
  }
  private setRules(part: Partial<Rules>, done: boolean): void {
    const rules = { ...this.rules, ...part };
    this.kept.rules = rules;
    this.setFirm({ rules }, done);
  }

  // ───────────────────────── 셈 ─────────────────────────

  private get extras(): Extra[] {
    return this.kept.more.filter((x) => x.name.trim() || x.price);
  }
  private now(): { rows: Row[]; asks: Ask[]; q: Quoted; blank: Mixed[][] } {
    const s = (this.shares ??= this.cost?.forQuote() ?? null);
    const rows = (this.rows ?? []).filter((r) => !this.lineOf(r)?.off);
    const blank: Mixed[][] = [];
    const asks = rows.map((r): Ask => {
      const { hours = '', gain = '', price } = this.lineOf(r) ?? {};
      const own = r.units.map((u) => s?.of(u) ?? { cost: null, blank: [] });
      const said = new Map(own.flatMap((x) => x.blank.map((m) => [mixText(m), m] as const)));
      blank.push([...said.values()]);
      return { count: r.nos.length, cost: own.some((x) => x.cost === null) ? null : own.reduce((v, x) => v + x.cost!, 0n), hours, gain, typed: price ?? null };
    });
    return { rows, asks, q: quoted(asks, this.extras, this.rules, this.currency), blank };
  }
  private get currency(): Shares['currency'] {
    return this.shares?.currency ?? '';
  }
  private money(v: bigint): string {
    return moneyText(v, this.currency, this.lang);
  }
  /** 고객이 볼 이름 */
  private title(r: Row): Mixed {
    const name = this.lineOf(r)?.name;
    return name ? [F(name)] : r.name;
  }
  private get len(): { n: (mm: number) => string; digits: number; unit: string; per: number } {
    const { per, name: unit } = plainUnit(this.d.units);
    const digits = 1 + Math.ceil(Math.log10(per));
    return { n: (mm) => fmtNum(mm / per, digits), digits, unit, per };
  }
  private size(s: readonly number[]): string {
    return s.map(this.len.n).join(' × ');
  }
  /** 인쇄할 수 없는 까닭 */
  private why({ rows, q }: ReturnType<QuoteView['now']>): string {
    const { tax, rate } = this.rules;
    const [typed] = this.bad.values();
    return typed !== undefined ? markHint(typed, usesDecimalComma(this.lang)) || WRONG : !rows.length && !this.extras.length ? '견적에 넣을 것이 없습니다.' : q.lines.some((x) => x.one === null) ? '하나의 값이 없는 가구가 있습니다. 재료비를 셈하거나 값을 직접 적거나 견적에서 빼세요.' : tax !== 'none' && !rate ? '부가세의 비율을 넣으세요.' : '';
  }

  // ───────────────────────── 앞 견적 ─────────────────────────

  private async sent({ rows, q }: ReturnType<QuoteView['now']>, now = Date.now()): Promise<Sent> {
    const lines: Sent['lines'] = [];
    for (const [i, r] of rows.entries()) {
      const size = (await this.info(r))?.size;
      lines.push({ nos: r.nos, name: this.lineOf(r)?.name ?? '', size: [0, 1, 2].map((c) => Math.round(10 * (size?.[c] ?? 0)) / 10), one: String(q.lines[i]!.one ?? '') });
    }
    return { at: now, no: this.kept.no, currency: this.currency, tax: this.rules.tax, lines, extras: this.extras.map((x, i) => ({ name: x.name, amount: String(q.extras[i]!.amount ?? '') })), total: String(q.total) };
  }
  /** 고른 앞 견적과 달라진 것의 줄 */
  private async changes(now: ReturnType<QuoteView['now']>): Promise<Mixed[] | null> {
    const was = this.kept.sent[this.against];
    if (!was) return null;
    const next = await this.sent(now);
    const c = changesOf(was, next);
    // 가구의 값이 아직 없으면 그 합의 비율로 적은 줄의 금액도 아직 모르는 것이다
    const blank = next.lines.some((x) => !x.one);
    const parts = new Set(blank ? this.extras.flatMap((x) => (x.part ? [x.name] : [])) : []);
    const { unit } = this.len;
    const area = (s: readonly number[]): string => `${this.size(s)} ${unit}`;
    const money = (v: string): string => (v ? this.money(BigInt(v)) : uiText('별도'));
    const times = ({ nos }: Change): string => (nos.length > 1 ? ` × ${fmtCount(nos.length)}` : '');
    const called = (x: Change): Mixed => {
      const old = was.lines[x.was];
      return x.now >= 0 ? mix`${F(mixText(this.title(now.rows[x.now]!)))}${times(x)}` : old!.name ? mix`${F(old!.name)}${times(x)}` : x.nos[0]! > 0 ? mix`가구 ${F(x.nos.join(', '))}` : ['그 밖의 부품'];
    };
    const F2 = (m: Mixed): ReturnType<typeof F> => F(mixText(m));
    return [
      ...c.lines.flatMap((x): Mixed[] => {
        const [a, b] = [was.lines[x.was], next.lines[x.now]];
        if (x.what === 'new') return [mix`더해진 것: ${F2(joinMixed([called(x), [F(area(b!.size))]]))}`];
        if (x.what === 'gone') return [mix`없어진 것: ${F2(joinMixed([called(x), [F(area(a!.size))]]))}`];
        return [...(x.size ? [mix`크기가 바뀜: ${F2(called(x))}: ${F(this.size(a!.size))} → ${F(area(b!.size))}`] : []), ...(x.one ? [mix`단가가 바뀜: ${F2(called(x))}: ${F(money(a!.one))} → ${F(money(b!.one))}`] : [])];
      }),
      ...c.extras.filter((x) => x.was === null || x.now === null || !parts.has(x.name)).map((x): Mixed => (x.was === null ? mix`더한 줄: ${F(x.name)} ${F(money(x.now!))}` : x.now === null ? mix`뺀 줄: ${F(x.name)}` : mix`금액이 바뀐 줄: ${F(x.name)}: ${F(money(x.was))} → ${F(money(x.now))}`)),
      ...(blank && !c.apart ? [['아직 값이 없는 가구가 있어 그 값과 합계는 견주지 않았습니다.']] : []),
      ...(c.apart ? [['통화나 부가세를 적는 방식이 달라 금액은 견주지 않았습니다.']] : c.total ? [mix`합계: ${F(money(was.total))} → ${F(money(next.total))}`] : []),
    ];
  }

  // ───────────────────────── 종이와 CSV ─────────────────────────

  private async paper(now: ReturnType<QuoteView['now']>): Promise<Paper> {
    const { rows, q } = now;
    const { kept, firm, lang } = this;
    const { digits, unit, per } = this.len;
    const lines: Paper['lines'] = [];
    for (const [i, r] of rows.entries()) {
      const info = await this.info(r);
      const mat = this.lineOf(r)?.mat;
      lines.push({ name: this.title(r), size: info?.size ?? null, mat: mat ? [F(mat)] : (info?.mat ?? []), count: r.nos.length, one: q.lines[i]!.one!, amount: q.lines[i]!.amount!, svg: await this.pic(r) });
    }
    const day = kept.date ? new Date(`${kept.date}T12:00:00`) : new Date();
    const end = kept.ready ? await this.host.finish() : null;
    this.unready = !!kept.ready && end === null;
    return {
      firm, to: kept.to, no: kept.no, date: day.toLocaleDateString(lang), until: kept.until, ready: end === null ? '' : dayName(end, lang, { dateStyle: 'long' }), terms: kept.terms ?? firm.terms, currency: this.currency, tax: this.rules.tax, rate: this.rules.rate,
      lines, extras: this.extras, sum: { extras: q.extras, net: q.net, tax: q.tax, total: q.total }, changes: (kept.tell && (await this.changes(now))) || [], unit, digits, lang, size: (s) => s.map((v) => fmtNum(v / per, digits)).join(' × '),
    };
  }
  private maker(now: ReturnType<QuoteView['now']>): Maker {
    const { rows, asks, q, blank } = now;
    const { rules, currency, lang } = this;
    const own = inside(asks, q, rules, currency);
    const part = (s: string): string => `${priceTyped(s || '0', lang)}%`;
    return {
      title: joinMixed([[F(this.d.name)], ...(this.kept.no ? [mix`견적 번호 ${F(this.kept.no)}`] : []), [F(new Date().toLocaleDateString(lang))]]),
      lines: rows.map((r, i) => ({ name: joinMixed([this.title(r), r.told]), count: asks[i]!.count, cost: asks[i]!.cost, ...own[i]!, ...q.lines[i]!, typed: asks[i]!.typed !== null })),
      extras: this.extras,
      sum: q,
      currency,
      rules: [
        joinMixed([mix`한 시간의 품값 ${F(priceTyped(rules.wage || '0', lang))}`, mix`원가에 얹는 이윤 ${F(part(rules.gain))}`]),
        ...(rows.some((r) => this.lineOf(r)?.gain) ? [mix`이윤을 달리 넣은 가구: ${F(rows.flatMap((r) => { const g = this.lineOf(r)?.gain; return g ? [`${mixText(this.title(r))} ${part(g)}`] : []; }).join(', '))}`] : []),
        joinMixed([mix`부가세: ${F(uiText(TAXES[rules.tax]))}`, ...(rules.tax === 'none' ? [] : [[F(part(rules.rate))]])]),
      ],
      notes: [...this.lacks(now), ...rows.flatMap((r, i) => (blank[i]!.length ? [mix`${F(mixText(this.title(r)))}: ${F(blank[i]!.map(mixText).join(', '))}`] : []))],
      lang,
    };
  }
  /** 모두에 걸친, 재료비에 들지 않은 것 */
  private lacks({ asks }: Pick<ReturnType<QuoteView['now']>, 'asks'>): Mixed[] {
    const s = this.shares;
    if (!asks.some((a) => a.typed === null)) return [];
    if (!s) return [['재료비를 셈하지 못했습니다.']];
    return [...s.missing, ...(s.picked ? [['앞 판과 견줘 고른 부품만의 재료비입니다.']] : []), ...(s.apart === null ? [] : [mix`「재료비 셈」에 적은 그 밖의 비용은 가구로 나누지 않아 들지 않았습니다: ${F(this.money(s.apart))}`])];
  }
  /** 이것이 달라지면 만들던 종이와 맞지 않는다 */
  private sign(): string {
    return JSON.stringify([packQuote(this.kept), this.firm, this.lang]);
  }
  /** 고객에게 줄 것 */
  private async client(format: Format): Promise<void> {
    const now = this.now();
    if (this.printing || this.why(now)) return;
    const { turn, shares } = this;
    const sign = this.sign();
    this.printing = true;
    this.tell();
    let fold: ReturnType<typeof folder> | null = null;
    try {
      const paper = await this.paper(now);
      const sent = await this.sent(now);
      if (turn !== this.turn) return;
      if (this.sign() !== sign || this.shares !== shares) {
        this.said = [['만드는 동안 바뀐 것이 있어 인쇄하지 않았습니다. 다시 누르세요.']];
        return;
      }
      if (format === 'csv') {
        const name = nameOf(this.d.name, '-quote.csv');
        save(clientCsv(paper, usesDecimalComma(this.lang)), name);
        this.said = [[F(name)]];
        this.host.track('csv');
      } else {
        const size = loadPaper(this.d.units);
        const [w, tall] = PAPERS[size]!;
        const top = (): HTMLElement => h('p', { class: 'pack-top' }, h('span', {}, ...mixNodes(joinMixed([['견적서'], ...(paper.no ? [[F(paper.no)]] : [])]))), h('b', {}, h('span', { class: 'pack-no' }, '00 / 00')));
        const { cut } = (fold = folder(size));
        const pages = clientPages(paper, (doc) => cut(doc, top())).map((x) => h('section', { class: 'pack-page' }, top(), x));
        const many = pages.length;
        pages.forEach((x, i) => (x.querySelector('.pack-no')!.textContent = `${i + 1} / ${many}`));
        // PDF로 저장할 때의 파일 이름과 제목: 고객에게 모형 파일의 이름이 가지 않게
        const { list, d } = this;
        document.title = [uiText('견적서'), paper.no, paper.to.split('\n')[0]!].filter(Boolean).join(' ');
        const sheet = h('div', { class: 'print-sheet print-pack print-quote', 'aria-hidden': 'true', ...SKIP, translate: 'no' }, h('style', {}, `@page{size:${w}mm ${tall}mm;margin:${MARGIN}mm}`), ...pages);
        // 앱이 정하는 제목의 원문으로 되돌린다(app.ts setDoc — 번역층이 화면 언어로 옮긴다). 그사이 다른 문서를 열었으면 제목은 그 문서의 것이다
        printPages(sheet, sheet.querySelector('img') ?? undefined, () => { if (this.list === list) document.title = `${isolateText(d.name)} - ${metadataForLanguage('ko').siteName}`; });
        this.said = [[`모두 ${fmtCount(pages.length)}쪽`], ...(this.unready ? [['다 되는 날은 셈하지 못해 적지 않았습니다. 「공정 시간과 납기」에서 드는 시간을 넣으세요.']] : [])];
      }
      this.record(sent);
    } catch (e) {
      console.error(e);
      if (turn === this.turn) this.said = [['견적서를 만들지 못했습니다.']];
    } finally {
      fold?.drop();
      if (turn === this.turn) {
        this.printing = false;
        this.tell();
      }
    }
  }
  /** 낸 견적을 적어 둔다. 달라진 것이 없으면 때만 고친다 */
  private record(sent: Sent): void {
    const q = this.kept;
    const [last, ...rest] = q.sent;
    const again = !!last && sameSent(last, sent);
    q.sent = [sent, ...(again ? rest : q.sent)];
    // 견주던 견적은 그대로: 새것이 앞에 끼면 한 칸 밀린다
    if (!again && last) this.against++;
    // 가구 번호로 견주므로, 고친 파일에서 번호가 밀리지 않게
    this.furn.pin();
    this.save();
    this.chooser();
  }
  private inner(format: Format): void {
    const x = this.maker(this.now());
    if (format === 'csv') {
      const name = nameOf(this.d.name, '-quote-cost.csv');
      save(makerCsv(x, usesDecimalComma(this.lang)), name);
      this.said = [[F(name)]];
      this.host.track('csv');
      return this.tell();
    }
    const [w, tall] = PAPERS[loadPaper(this.d.units)]!;
    printPages(h('div', { class: 'print-sheet print-costs print-quote', 'aria-hidden': 'true', ...SKIP, translate: 'no' }, h('style', {}, `@page{size:${w}mm ${tall}mm;margin:${MARGIN}mm}`), makerPage(x)));
  }

  // ───────────────────────── 탭 ─────────────────────────

  render(host: HTMLElement): void {
    if (!this.list) return;
    this.body = h('div', { class: 'nest quote' });
    host.append(groupSection('견적서', this.body));
    // 다른 창에서 고친 업체의 것, 다시 한 배치
    this.firm = loadFirm(safeStorage());
    this.shares = null;
    this.draw();
  }
  /** 글을 적는 칸. type: 칠 때마다(done: 다 쳤다) */
  private input(id: string, label: string, value: string, empty: Mixed, type: (v: string, done: boolean) => void, attrs: Record<string, string> = {}): HTMLElement {
    const x = h('input', { type: 'text', class: 'nest-input', 'data-quote': id, 'data-i18n-keep': 'placeholder', placeholder: mixText(empty) || null, autocomplete: 'off', autocapitalize: 'off', autocorrect: 'off', spellcheck: 'false', maxlength: '200', ...attrs });
    x.value = value;
    const go = (done: boolean) => (): void => { this.dirty = !done; type(x.value, done); this.said = []; this.tell(!done); };
    x.addEventListener('input', go(false));
    x.addEventListener('change', go(true));
    return h('label', { class: 'nest-field' }, h('span', {}, label), x);
  }
  /** 수를 적는 칸: 읽지 못한 글은 남겨 두고 그렇다고 말한다. set: 읽은 값의 글(비웠으면 빈 글) */
  private number(id: string, label: string, value: string, empty: string, set: (v: string, done: boolean) => void, read = (s: string): string | null => readPrice(s, usesDecimalComma(this.lang))): HTMLElement {
    return this.input(id, label, this.bad.get(id) ?? (value && priceTyped(value, this.lang)), empty ? [empty] : [], (s, done) => {
      const v = s.trim() ? read(s) : '';
      if (v === null) this.bad.set(id, s);
      else {
        this.bad.delete(id);
        set(v, done);
      }
    }, { inputmode: 'decimal' });
  }
  private select<T extends string>(id: string, label: string, options: readonly (readonly [T, string])[], value: string, set: (v: T) => void, attrs: Record<string, string> = {}): HTMLElement {
    const x = h('select', { class: 'nest-input', 'data-quote': id, ...attrs }, ...options.map(([v, name]) => h('option', { value: v }, name)));
    x.value = value;
    x.addEventListener('change', () => { set(x.value as T); this.said = []; this.tell(); });
    return h('label', { class: 'nest-field' }, h('span', {}, label), x);
  }
  private area(id: string, label: string, value: string, set: (v: string, done: boolean) => void): HTMLElement {
    const x = h('textarea', { class: 'nest-input', 'data-quote': id, rows: 3, maxlength: '4000', spellcheck: 'false' });
    x.value = value;
    x.addEventListener('input', () => { this.dirty = true; set(x.value, false); this.said = []; });
    x.addEventListener('change', () => { this.dirty = false; set(x.value, true); this.tell(); });
    return h('label', { class: 'nest-field quote-wide' }, h('span', {}, label), x);
  }
  private button(id: string, name: string, run: () => void, attrs: Record<string, string> = {}): HTMLButtonElement {
    const b = h('button', { class: 'mini-btn', type: 'button', 'data-quote': id, ...attrs }, name);
    b.addEventListener('click', run);
    return b;
  }
  /** 가구 한 줄 */
  private line(r: Row, i: number): HTMLElement {
    const l = this.lineOf(r) ?? { nos: r.nos };
    const { name: called } = l;
    const on = h('input', { type: 'checkbox', 'data-quote': `on-${i}` });
    on.checked = !l.off;
    on.addEventListener('change', () => { this.edit(r, { off: on.checked ? undefined : true }); this.save(); this.said = []; this.draw(); });
    const about = h('p', { class: 'hint quote-about', ...SKIP });
    const pic = h('div', { class: 'quote-thumb', 'aria-hidden': 'true' });
    const done = (part: Parameters<QuoteView['edit']>[1], ok: boolean): void => { this.edit(r, part); if (ok) this.save(); };
    const shown = (): void => void this.pic(r).then((svg) => { pic.innerHTML = svg; pic.hidden = !svg; }).catch((e: unknown) => console.error(e));
    const typed = l.price !== undefined;
    const li = h(
      'li',
      { class: 'cost-line quote-line', 'data-row': String(i) },
      h('label', { class: 'prow opt cost-name' }, on, h('span', { class: 'name', ...SKIP }, ...mixNodes(r.told))),
      h('span', { class: 'cost-amount', ...SKIP }),
      ...(l.off ? [] : [
        pic,
        about,
        h(
          'div',
          { class: 'nest-fields' },
          this.input(`name-${i}`, '고객이 볼 이름', called ?? '', r.name, (v, ok) => done({ name: v.trim() || undefined }, ok)),
          this.input(`mat-${i}`, '재질', l.mat ?? '', [], (v, ok) => done({ mat: v.trim() || undefined }, ok)),
          this.select(`how-${i}`, '하나의 값', [['cost', '재료비에서'], ['own', '직접 적기']], typed ? 'own' : 'cost', (v) => { this.bad.delete(`price-${i}`); done({ price: v === 'own' ? '' : undefined }, true); this.draw(); }),
          ...(typed ? [this.number(`price-${i}`, '하나에 얼마', l.price!, '', (v, ok) => done({ price: v }, ok))] : []),
          this.number(`hours-${i}`, '하나를 만드는 시간', l.hours ?? '', '0', (v, ok) => done({ hours: v || undefined }, ok)),
          ...(typed ? [] : [this.number(`gain-${i}`, '이 가구의 이윤(%)', l.gain ?? '', '', (v, ok) => done({ gain: v || undefined }, ok))]),
          this.select(`pic-${i}`, '그림', [[SHAPE, uiText('가구만')], ...this.scenes.map((x) => [x.mark, mixText(x.name)] as const), [NO_PIC, uiText('그림 없음')]], l.pic ?? SHAPE, (v) => { done({ pic: v || undefined }, true); shown(); }, SKIP),
        ),
        h('p', { class: 'hint quote-lack', hidden: true, ...SKIP }),
      ]),
    );
    if (l.off) return li;
    const { list } = this;
    void this.info(r).then((x) => {
      if (!x || list !== this.list) return;
      about.replaceChildren(...mixNodes(joinMixed([...(x.size ? [mix`${F(this.size(x.size))} ${this.len.unit}`] : []), [`${fmtCount(r.nos.length)}개`]])));
      const mat = li.querySelector<HTMLInputElement>(`[data-quote="mat-${i}"]`)!;
      mat.placeholder = mixText(x.mat);
    }).catch((e: unknown) => {
      console.error(e);
      about.textContent = uiText('그림을 만들지 못했습니다');
    });
    shown();
    return li;
  }
  /** 더하는 줄 */
  private extra(x: Extra, i: number): HTMLElement {
    const { more } = this.kept;
    const name = `더하는 줄 ${fmtCount(i + 1)}`;
    const done = (part: Partial<Extra>, ok: boolean): void => { Object.assign(x, part); if (ok) this.save(); };
    const price = this.input(`cost-${i}`, '하나의 값이나 비율(%)', this.bad.get(`cost-${i}`) ?? (x.price && `${priceTyped(x.price, this.lang)}${x.part ? '%' : ''}`), [], (s, ok) => {
      const part = partText(s);
      const v = s.trim() ? readPrice(part ?? s, usesDecimalComma(this.lang), true) : '';
      if (v === null) this.bad.set(`cost-${i}`, s);
      else {
        this.bad.delete(`cost-${i}`);
        done({ price: v, part: part !== null }, ok);
      }
    });
    const del = this.button(`del-${i}`, '지우기', () => {
      more.splice(i, 1);
      for (const k of [...this.bad.keys()]) if (/^(?:cost|many)-/.test(k)) this.bad.delete(k);
      this.save();
      this.draw();
      this.body!.querySelector<HTMLElement>(`[data-quote="del-${Math.min(i, more.length - 1)}"], [data-quote="plus"]`)?.focus({ preventScroll: true });
    }, { 'aria-label': `더하는 줄 ${fmtCount(i + 1)} 지우기` });
    return h(
      'div',
      { class: 'nest-scrap-row quote-extra', role: 'group', 'aria-label': name },
      this.input(`what-${i}`, '이름', x.name, [], (v, ok) => done({ name: v }, ok)),
      // 수량은 0.01까지 센다
      this.number(`many-${i}`, '수량', x.n, '1', (v, ok) => done({ n: v }, ok), (s) => { const v = readPrice(s, usesDecimalComma(this.lang)); return v !== null && /^\d{1,9}(?:\.\d{1,2})?$/.test(v) ? v : null; }),
      this.input(`per-${i}`, '단위', x.per, [], (v, ok) => done({ per: v.trim().slice(0, 40) }, ok)),
      price,
      h('p', { class: 'cost-amount', 'data-extra': String(i), ...SKIP }),
      del,
    );
  }
  private logo(): HTMLElement {
    const { logo } = this.firm;
    const pick = this.button('logo', logo ? '로고 바꾸기…' : '로고 넣기…', () => pickSkp(pick, (f) => void this.takeLogo(f), 'image/*'));
    return h('div', { class: 'file-acts quote-logo' }, logo ? h('img', { src: logo, alt: uiText('로고') }) : null, pick, logo ? this.button('logo-off', '로고 빼기', () => { this.setFirm({ logo: '' }, true); this.draw(); this.body!.querySelector<HTMLElement>('[data-quote="logo"]')?.focus({ preventScroll: true }); }) : null);
  }
  /** 종이에 놓일 크기로 줄여 둔다: 사진 그대로는 브라우저의 저장 공간을 넘는다 */
  private async takeLogo(file: File): Promise<void> {
    const { turn } = this;
    const url = URL.createObjectURL(file);
    try {
      const img = h('img', { src: url, alt: '' });
      await img.decode();
      const k = Math.min(1, LOGO[0] / img.naturalWidth, LOGO[1] / img.naturalHeight);
      const c = h('canvas', { width: Math.max(1, Math.round(k * img.naturalWidth)), height: Math.max(1, Math.round(k * img.naturalHeight)) });
      c.getContext('2d')!.drawImage(img, 0, 0, c.width, c.height);
      if (turn !== this.turn) return;
      this.setFirm({ logo: c.toDataURL('image/png') }, true);
      this.said = [];
    } catch (e) {
      console.error(e);
      this.said = [['그림 파일을 읽지 못했습니다.']];
    } finally {
      URL.revokeObjectURL(url);
    }
    this.draw();
    this.body?.querySelector<HTMLElement>('[data-quote="logo"]')?.focus({ preventScroll: true });
  }

  /** 다시 그린다. 초점은 그 칸에 그대로 */
  private draw(): void {
    const { body } = this;
    if (!body || !this.list) return;
    const { rows } = this;
    if (!rows) return body.replaceChildren(h('p', { class: this.failed ? 'nest-error' : 'hint', role: this.failed ? 'alert' : 'status' }, this.failed || '견적을 셈하는 중…'));
    if (this.dirty) {
      this.dirty = false;
      this.setFirm(this.firm, true);
      this.save();
    }
    const old = document.activeElement;
    const at = old instanceof HTMLElement && body.contains(old) ? old.dataset.quote : undefined;
    const { kept, firm, rules } = this;
    this.now();
    const plus = this.button('plus', '줄 더하기', () => {
      kept.more.push({ name: '', n: '', per: '', price: '', part: false });
      this.draw();
      this.body!.querySelector<HTMLElement>(`[data-quote="what-${kept.more.length - 1}"]`)!.focus();
    });
    plus.disabled = kept.more.length >= MOST_MORE;
    const day = h('input', { type: 'date', class: 'nest-input', 'data-quote': 'date', value: kept.date });
    day.addEventListener('change', () => { kept.date = day.value; this.save(); this.said = []; });
    const tell = h('input', { type: 'checkbox', 'data-quote': 'tell' });
    tell.checked = !!kept.tell;
    tell.addEventListener('change', () => { if (tell.checked) kept.tell = true; else delete kept.tell; this.save(); this.said = []; });
    const ready = h('input', { type: 'checkbox', 'data-quote': 'ready' });
    ready.checked = !!kept.ready;
    ready.addEventListener('change', () => { if (ready.checked) kept.ready = true; else delete kept.ready; this.save(); this.said = []; });
    const text = (id: 'no' | 'until', label: string): HTMLElement => this.input(id, label, kept[id], [], (v, done) => { kept[id] = v; if (done) this.save(); });
    const steps = STEPS.map((n) => [String(n), this.money(BigInt(n))] as const);
    const size = h('select', { class: 'nest-input', 'data-quote': 'paper' }, ...Object.entries(PAPERS).map(([value, [, , name]]) => h('option', { value }, name)));
    size.value = loadPaper(this.d.units);
    size.addEventListener('change', () => savePaper(this.d.units, size.value));
    body.replaceChildren(
      hint('가구마다 그림과 크기, 금액을 적은 견적서를 만듭니다. 재료비와 품, 이윤은 고객의 종이에 나오지 않고 「속셈」에만 나옵니다.'),
      h('div', { class: 'cost-total' }, h('p', { class: 'cmp-status quote-sum-now', role: 'status', ...SKIP }), h('p', { class: 'hint quote-tax', ...SKIP })),
      h('p', { class: 'nest-error', id: 'quote-error', role: 'alert', hidden: true }),
      h('div', { class: 'quote-lacks', hidden: true }, h('h4', { class: 'nest-head' }, '재료비에 들지 않은 것'), h('ul', { class: 'nest-left', ...SKIP }), hint('견적서에는 적지 않습니다. 그만큼 싸게 부르지 않게 확인하세요.')),
      h('div', { class: 'file-acts' }, this.button('print', '견적서 인쇄', () => void this.client('print')), this.button('csv', '견적서 CSV 받기', () => void this.client('csv')), this.button('inner', '속셈 인쇄', () => this.inner('print')), this.button('inner-csv', '속셈 CSV 받기', () => this.inner('csv'))),
      h('div', { class: 'quote-said', role: 'status', ...SKIP }),
      h('h4', { class: 'nest-head' }, '가구'),
      h('ul', { class: 'cost-list' }, ...rows.map((r, i) => this.line(r, i))),
      h('h4', { class: 'nest-head' }, '값을 정하는 법'),
      hint('하나의 값은 (재료비 + 시간 × 품값)에 이윤을 얹고 끝수를 처리한 것입니다. 비율은 앱이 정하지 않으며, 비우면 0입니다. 재료비는 「재료비 셈」의 것입니다.'),
      h(
        'div',
        { class: 'nest-fields' },
        this.number('wage', '한 시간의 품값', rules.wage, '0', (v, done) => { this.setRules({ wage: v }, done); if (done) this.save(); }),
        this.number('gain', '원가에 얹는 이윤(%)', rules.gain, '0', (v, done) => { this.setRules({ gain: v }, done); if (done) this.save(); }),
        this.select('tax', '부가세', Object.entries(TAXES) as [Rules['tax'], string][], rules.tax, (v) => { this.setRules({ tax: v }, true); this.save(); this.draw(); }),
        ...(rules.tax === 'none' ? [] : [this.number('rate', '부가세의 비율(%)', rules.rate, '', (v, done) => { this.setRules({ rate: v }, done); if (done) this.save(); })]),
        this.select('step', '끝수의 단위', steps, String(rules.step), (v) => { this.setRules({ step: Number(v) as Rules['step'] }, true); this.save(); }, SKIP),
        this.select('round', '끝수 처리', Object.entries(ROUNDS) as [Rules['round'], string][], rules.round, (v) => { this.setRules({ round: v }, true); this.save(); }),
      ),
      hint('부가세가 「포함」이면 재료비에서 낸 값에는 부가세를 얹고, 직접 적은 값은 부가세가 든 값으로 봅니다. 직접 적은 값의 끝수는 그대로 둡니다. 통화는 「재료비 셈」에서 고릅니다.'),
      h('h4', { class: 'nest-head' }, '더하는 줄'),
      hint('운반이나 설치, 할인을 적습니다. 빼는 값은 앞에 -를 붙이고, 「-5%」처럼 적으면 가구 합의 비율입니다. 값을 비우면 「별도」로 적고 합계에 넣지 않습니다.'),
      ...kept.more.map((x, i) => this.extra(x, i)),
      h('div', { class: 'file-acts' }, plus),
      h('h4', { class: 'nest-head' }, '받는 사람과 업체'),
      h('div', { class: 'nest-fields' }, this.input('to', '받는 사람', kept.to, [], (v, done) => { kept.to = v; if (done) this.save(); }), text('no', '견적 번호'), h('label', { class: 'nest-field' }, h('span', {}, '날짜(비우면 오늘)'), day), text('until', '유효 기간'), this.input('firm', '업체 이름', firm.name, [], (v, done) => this.setFirm({ name: v }, done))),
      h('label', { class: 'prow opt' }, ready, h('span', { class: 'name' }, '다 되는 날도 적기(「공정 시간과 납기」에서 셈한 예정)')),
      this.area('contact', '업체의 연락처', firm.contact, (v, done) => this.setFirm({ contact: v }, done)),
      this.logo(),
      this.area('terms', '조건', kept.terms ?? firm.terms, (v, done) => { kept.terms = v; this.setFirm({ terms: v }, done); if (done) this.save(); }),
      h('div', { class: 'nest-fields' }, h('label', { class: 'nest-field' }, h('span', {}, '종이'), size)),
      hint('적은 것은 이 브라우저에만 기억하고 어디로도 보내지 않습니다. 업체의 것과 값을 정하는 법은 다음 파일에서도 쓰고, 가구의 이름과 값, 받는 사람은 이 파일의 것입니다.'),
      h('h4', { class: 'nest-head' }, '앞 견적과 달라진 것'),
      h('div', { class: 'quote-old' }),
      h('label', { class: 'prow opt' }, tell, h('span', { class: 'name' }, '달라진 것을 견적서에도 적기')),
    );
    this.chooser();
    this.tell();
    if (at) body.querySelector<HTMLElement>(`[data-quote="${at}"]`)?.focus({ preventScroll: true });
  }
  /** 낸 견적들 가운데 견줄 것을 고르는 칸 */
  private chooser(): void {
    const el = this.body?.querySelector('.quote-old');
    if (!el) return;
    const { sent } = this.kept;
    if (!sent.length) return el.replaceChildren(hint('아직 낸 견적이 없습니다. 견적서를 인쇄하거나 CSV로 받으면 그때의 가구와 값을 적어 두고, 다음에 견줍니다.'));
    this.against = Math.min(this.against, sent.length - 1);
    const name = (x: Sent): string => mixText(joinMixed([[F(new Date(x.at).toLocaleString(this.lang, { dateStyle: 'medium', timeStyle: 'short' }))], ...(x.no ? [[F(x.no)]] : []), [F(moneyText(BigInt(x.total), x.currency, this.lang))]]));
    el.replaceChildren(h('div', { class: 'nest-fields' }, this.select('against', '견줄 견적', sent.map((x, i) => [String(i), name(x)] as const), String(this.against), (v) => (this.against = Number(v)), SKIP)), h('ul', { class: 'nest-left quote-diff', role: 'status', ...SKIP }));
  }
  /** 금액과 말만 다시 쓴다(치는 칸은 그대로). typing: 치는 중이라, 화면 읽기는 다 친 다음에 합을 읽는다 */
  private tell(typing = false): void {
    const { body } = this;
    if (!body || !this.list || !this.rows) return;
    const put = (q: string, m: Mixed, from: ParentNode = body): void => { const el = from.querySelector(q); if (el && el.textContent !== mixText(m)) el.replaceChildren(...mixNodes(m)); };
    const now = this.now();
    const { rows, q, blank } = now;
    const sum = body.querySelector('.quote-sum-now')!;
    if (typing) sum.setAttribute('aria-busy', 'true');
    const why = this.why(now);
    const { tax } = this.rules;
    put('.quote-sum-now', joinMixed([mix`합계 ${F(this.money(q.total))}`, [`가구 ${fmtCount(rows.reduce((s, r) => s + (r.nos[0]! < 0 ? 0 : r.nos.length), 0))}개`], ...(this.extras.length ? [[`더하는 줄 ${fmtCount(this.extras.length)}개`]] : [])]));
    put('.quote-tax', tax === 'none' ? [] : joinMixed([mix`공급가액 ${F(this.money(q.net))}`, mix`부가세 ${F(this.money(q.tax))}`]));
    if (!typing) sum.removeAttribute('aria-busy');
    const error = body.querySelector<HTMLElement>('#quote-error')!;
    error.hidden = !why;
    if (error.textContent !== why) error.textContent = why;
    for (const x of body.querySelectorAll('[data-quote]')) if (this.bad.has((x as HTMLElement).dataset.quote!)) { x.setAttribute('aria-invalid', 'true'); x.setAttribute('aria-describedby', 'quote-error'); } else { x.removeAttribute('aria-invalid'); x.removeAttribute('aria-describedby'); }
    this.rows.forEach((r, i) => {
      const li = body.querySelector<HTMLElement>(`[data-row="${i}"]`);
      if (!li) return;
      const k = rows.indexOf(r);
      const { one, amount } = q.lines[k] ?? { one: null, amount: null };
      put('.cost-amount', k < 0 ? ['견적에 넣지 않음'] : one === null ? ['값 없음'] : r.nos.length > 1 ? mix`${F(this.money(one))} × ${F(String(r.nos.length))} = ${F(this.money(amount!))}` : [F(this.money(one))], li);
      const lack = li.querySelector<HTMLElement>('.quote-lack');
      if (!lack) return;
      const l = this.lineOf(r)?.price === undefined ? blank[k]! : [];
      lack.hidden = !l.length;
      put('.quote-lack', l.length ? mix`값을 넣지 않은 재료: ${F(l.map(mixText).join(', '))}` : [], li);
    });
    this.kept.more.forEach((x, i) => {
      const k = this.extras.indexOf(x);
      const amount = q.extras[k]?.amount;
      // 비율은 먼저 옮겨 끼운다: 이은 글을 통째로 옮기면 영어의 틀이 금액까지 잡아 「-5% · −₩180,000 of …」가 된다
      put(`[data-extra="${i}"]`, k < 0 ? [] : amount === null || amount === undefined ? ['별도'] : x.part ? joinMixed([[F(mixText(partOf(x, this.lang)))], [F(this.money(amount))]]) : [F(this.money(amount))]);
    });
    const lacks = this.lacks(now);
    const box = body.querySelector<HTMLElement>('.quote-lacks')!;
    box.hidden = !lacks.length;
    const list = box.querySelector('ul')!;
    const told = JSON.stringify(lacks.map(mixText));
    if (list.dataset.told !== told) list.replaceChildren(...lacks.map((m) => h('li', {}, ...mixNodes(m))));
    list.dataset.told = told;
    for (const id of ['print', 'csv']) body.querySelector<HTMLButtonElement>(`[data-quote="${id}"]`)!.disabled = !!why || this.printing;
    for (const id of ['inner', 'inner-csv']) body.querySelector<HTMLButtonElement>(`[data-quote="${id}"]`)!.disabled = this.bad.size > 0 || !rows.length;
    const said = [...(this.printing ? [['견적서를 만드는 중…']] : this.said), ...(this.lost || this.furn.lost ? [['적은 것을 이 브라우저에 기억하지 못했습니다. 이 창에서만 씁니다.']] : [])];
    const el = body.querySelector<HTMLElement>('.quote-said')!;
    const words = JSON.stringify(said.map(mixText));
    if (el.dataset.told !== words) el.replaceChildren(...said.map((m) => h('p', { class: 'hint' }, ...mixNodes(m))));
    el.dataset.told = words;
    if (!typing) this.compare(now);
  }
  private compare(now: ReturnType<QuoteView['now']>): void {
    const el = this.body?.querySelector<HTMLElement>('.quote-diff');
    if (!el) return;
    const { turn } = this;
    this.changes(now).then((l) => {
      if (!l || turn !== this.turn || !el.isConnected) return;
      const all: Mixed[] = l.length ? l : [['달라진 것이 없습니다.']];
      const told = JSON.stringify(all.map(mixText));
      if (el.dataset.told !== told) el.replaceChildren(...all.map((m) => h('li', {}, ...mixNodes(m))));
      el.dataset.told = told;
    }).catch((e: unknown) => console.error(e));
  }
}
