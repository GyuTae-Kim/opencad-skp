/**
 * 611차: 「원판에 앉히기」의 「나란한 문짝의 무늬 잇기」(누를 때 받는 조각) — 나란한 문짝과 서랍 앞판을 권하고, 사람이 고른 묶음을 한 원판에 앞에서 본 차례대로 앉히게 한다. 찾고 짓는 셈은 matchjob.ts, 자리는 convert/match.ts, 앉히는 것은 nestview.ts다.
 * 전에는 배치가 버리는 것만 줄여, 이어질 문짝들을 손으로 묶어 잘라야 했다.
 *
 * - 저절로 묶지 않는다. 권한 것마다 앞에서 본 그림을 보이고, 누르면 묶음이 된다. 묶음마다 부품을 더하고 빼고 차례를 바꾼다
 * - 차례를 바꾸면 놓인 대로가 아니라 그 차례대로 한 줄로 세운 것으로 셈한다: 모형의 자리와 어긋난 채 이어진다고 말하지 않는다
 * - 이웃한 짝마다 틈과 엣지, 원판에서 띄우는 거리, 남는 어긋남을 mm로 적는다. 톱날과 원판은 「원판에 앉히기」의 칸에 적힌 지금 값이다
 * - 한 장에 들지 않으면 나눌 수 있는 데를 모두 보이고, 데마다 새 원판이 몇 장이 되는지 셈해 적는다. 나누면 묶음 둘이 된다: 원판이 바뀌면 무늬는 이어지지 않는다
 * - 고른 것은 이 파일의 것으로 기억한다(keep.ts)
 * - 616차: 모은 현장(poolview.ts)에서도 현장마다 하나씩 쓴다. 판의 자리는 모을 때 담아 온 것이고(MatchHost.boards), 장수를 셀 때는 다른 현장과 여러 벌까지 함께 앉힌다(whole)
 * - 일의 양: 문을 찾는 것은 만들기 전 점검과 같고, 나눌 데마다 원판에 한 번씩 앉힌다
 */
import { type Joint, type MatchAsk, type Rect, worst } from '../convert/match';
import { pace } from './apartmesh';
import type { SkpDoc } from './doc';
import { h } from './dom';
import { fileText as F, joinMixed, mix, type Mixed } from './filetext';
import { fmtCount, fmtNum } from './format';
import type { FurnView } from './furnview';
import type { GoodsView } from './goodsview';
import { mixNodes, mixText, uiText } from './i18n';
import type { KeptMatch } from './keep';
import { type Board, boardName, type Boards, boardsIn, cutsOf, type Desk, gapOf, halves, type Made, madeOf, matchName, NEAR, offers } from './matchjob';
import { moreBtn } from './more';
import { nestLength } from './neststore';
import type { NestMatch, NestView } from './nestview';
import { unitNo } from './owners';
import { hint } from './panel';
import { noOf, noText, noTextOf, readNo } from './partno';
import type { PlateLay, PlateList } from './protocol';
import { keyOf } from './shopmarks';
import { plainUnit, usesDecimalComma } from './units';

const SKIP = { 'data-i18n-skip': '' };
/** 한 번에 보이는 권할 것과, 나눌 데 */
const [OFFERS, CUTS] = [6, 8];
type Move = -1 | 1;
const sameGroups = (a: readonly KeptMatch[], b: readonly KeptMatch[]): boolean => a.length === b.length && a.every((x, i) => { const y = b[i]!; return x.grain === y.grain && x.join === y.join && x.line === y.line && x.gap === y.gap && x.ids.length === y.ids.length && x.ids.every((id, k) => id === y.ids[k]); });
export interface MatchHost {
  show(): void;
  goods(): Promise<GoodsView | null>;
  /** 이름표에 적을 것이 달라졌다 */
  changed(): void;
  layAt(row: number, nth: number): PlateLay | null;
  /** 616차: 이미 찾아 둔 판들(모은 현장) */
  boards?(): Boards;
  /** 그 판이 앉힐 목록의 몇째인가. 이미 잘라 앉히지 않으면 −1 */
  seat?(row: number, nth: number): number;
  /** 이 화면의 묶음을, 다른 현장과 여러 벌까지 함께 앉힐 것으로 */
  whole?(asks: readonly MatchAsk[]): MatchAsk[];
  /** 그 줄이 이 화면의 것인가 */
  mine?(row: number): boolean;
}

export class MatchView implements NestMatch {
  private list: PlateList | null = null;
  private groups: KeptMatch[] = [];
  private boards: Boards | null = null;
  private at = new Map<string, Board>();
  private busy = false;
  private failed = false;
  private turn = 0;
  private body: HTMLElement | null = null;
  private wait = false;
  private shown = OFFERS;
  private cutsShown = CUTS;
  private said: Mixed = [];
  /** 못 받은 칸(그 칸의 열쇠)과 까닭 */
  private bad: { k: number; at: string; why: Mixed } | null = null;
  /** 고친 묶음을 적는 중: 그사이에는 기억한 것이 옛것이다 */
  private saving = 0;
  /** 못 받은 칸마다 친 글 */
  private readonly typed = new Map<string, string>();
  /** 나눌 데마다의 새 원판의 수: 묶음과 값의 글 → 데마다. 셈하는 중이면 채워 간다 */
  private costs: { sign: string; now: number | null; of: (number | null)[] } | null = null;
  private asked: { sign: string; asks: MatchAsk[] } | null = null;

  constructor(
    private readonly host: MatchHost,
    private readonly d: SkpDoc,
    private readonly furn: Pick<FurnView, 'aparts' | 'units' | 'facing' | 'idOf' | 'kept' | 'ready' | 'remember'>,
    private readonly nest: NestView,
  ) {}

  set(list: PlateList | null): void {
    this.turn++;
    this.list = list;
    [this.boards, this.busy, this.failed, this.bad, this.asked, this.costs, this.said] = [null, false, false, null, null, null, []];
    this.at.clear();
    this.typed.clear();
    this.shown = OFFERS;
    this.regroup();
    if (list && this.host.boards) {
      this.boards = this.host.boards();
      this.at = new Map(this.boards.all.map((b) => [b.id, b]));
    }
  }
  /** 이 파일에 기억한 것이나 가구를 나눈 것이 달라졌다 */
  regroup(): void {
    const kept = this.furn.kept?.match ?? [];
    if (!this.saving && !sameGroups(kept, this.groups)) {
      this.groups = kept.map((x) => ({ ...x, ids: [...x.ids] }));
      this.asked = null;
    }
    // 앞이 달라졌을 수 있다
    if (this.boards) void this.find();
  }
  get count(): number {
    return this.groups.length;
  }
  private get unit(): 'mm' | 'in' {
    return ['in', 'ft', 'yd'].includes(plainUnit(this.d.units).name) ? 'in' : 'mm';
  }
  private get desk(): Desk {
    const { nest } = this;
    return { rows: this.list!.rows, lot: (row) => nest.lotKey(row), turn: (row) => nest.turnOf(row), free: (row) => nest.free(row), cross: (row) => nest.grainOf(row) === 'cross' };
  }

  // ───────────────────────── 찾기 ─────────────────────────

  /** 문짝들을 찾는다. 이미 찾았으면 그대로 */
  async ready(): Promise<boolean> {
    if (this.boards) return true;
    await this.find();
    return !!this.boards;
  }
  private async find(): Promise<void> {
    const turn = ++this.turn;
    const alive = (): boolean => turn === this.turn;
    const { list, d, furn } = this;
    if (!list) return;
    this.busy = true;
    this.failed = false;
    try {
      if (!(await furn.ready()) || !alive()) return;
      const goods = this.host.boards ? null : await this.host.goods();
      const counted = !!(await goods?.ready());
      if (!alive()) return;
      const got = this.host.boards ? this.host.boards() : await pace(boardsIn(d, list, furn, counted ? goods!.items() : [], (row, nth) => this.host.layAt(row, nth)), alive);
      if (!got || !alive()) return;
      this.boards = got;
      this.at = new Map(got.all.map((b) => [b.id, b]));
      this.asked = null;
      if (!this.saving && furn.kept) this.groups = (furn.kept.match ?? []).map((x) => ({ ...x, ids: [...x.ids] }));
    } catch (e) {
      console.error(e);
      if (alive()) this.failed = true;
    } finally {
      if (alive()) {
        this.busy = false;
        this.host.show();
        this.host.changed();
      }
    }
  }
  private made(): Made[] {
    const { desk } = this;
    return this.groups.map((m, k) => madeOf(m, k, this.at, desk));
  }
  asks(): readonly MatchAsk[] {
    if (!this.boards || !this.list) return [];
    const sign = JSON.stringify([this.groups, this.list.rows.map((_, row) => [this.nest.turnOf(row) ?? 0])]);
    if (this.asked?.sign !== sign) this.asked = { sign, asks: this.made().flatMap((x) => x.ask ?? []) };
    return this.asked.asks;
  }

  /** 616차: 모은 현장에 담을 것: 앞을 보는 판들과 고른 묶음(고른 적이 없으면 undefined). 찾지 못했으면 null */
  async given(): Promise<{ boards: Boards; groups: KeptMatch[] | undefined } | null> {
    return (await this.ready()) ? { boards: this.boards!, groups: this.furn.kept?.match && this.groups } : null;
  }

  // ───────────────────────── 고치기 ─────────────────────────

  private change(said: Mixed, at: string, go: () => void): void {
    go();
    this.said = said;
    this.bad = null;
    this.costs = null;
    this.asked = null;
    this.typed.clear();
    this.saving++;
    void this.furn.remember(() => ({ match: this.groups })).finally(() => this.saving--);
    this.host.show();
    this.host.changed();
    this.aim(at);
  }
  private fail(k: number, at: string, typed: string, why: Mixed): void {
    this.bad = { k, at, why };
    this.typed.set(at, typed);
    this.host.show();
    this.aim(at);
  }
  private aim(at: string): void {
    const all = [...(this.body?.querySelectorAll<HTMLElement>('[data-match]') ?? [])];
    (all.find((x) => x.dataset.match === at && !(x as HTMLButtonElement).disabled) ?? all.find((x) => x.dataset.match === 'head'))?.focus({ preventScroll: true });
  }
  land(name: string): void {
    const k = this.made().findIndex((x) => x.name === name);
    this.aim(`cut-${k}-0`);
    this.body?.querySelector(`[data-group="${k}"]`)?.scrollIntoView?.({ block: 'nearest' });
  }
  /** 글로 친 번호의 부품을 더한다. 같은 번호가 여럿이면 묶음에 가장 가까운, 아직 어디에도 들지 않은 것이다. 「12 (2/3)」처럼 몇째인지 적으면 그것 */
  private add(k: number, typed: string): void {
    const { rows } = this.list!;
    const no = readNo(typed, rows);
    const row = rows.findIndex((_, i) => noOf(rows, i) === no);
    const fail = (why: Mixed): void => this.fail(k, `add-${k}`, typed, why);
    if (row < 0) return fail(['부품 목록에 없는 번호입니다.']);
    const name = F(mixText([`${noText(no)}번`]));
    if (this.host.mine && !this.host.mine(row)) return fail(mix`${name}: 다른 현장의 부품입니다. 묶음은 한 현장 안에서만 만듭니다.`);
    if (rows[row]!.bar) return fail(mix`${name}: 각재라 원판에서 자르지 않습니다.`);
    const nth = /[([]\s*(\d+)\s*\//.exec(typed.normalize('NFKC'))?.[1];
    const every = [...this.at.values()].filter((b) => b.row === row && (nth === undefined || b.nth === Number(nth) - 1));
    const odd = [...this.boards!.odd].filter(([key]) => key.startsWith(`${row} `)).map(([, why]) => why);
    if (!every.length) return fail(odd.includes('lean') ? mix`${name}: 앞에서 보아 비스듬히 놓여 결을 맞출 수 없습니다.` : !odd.length ? mix`${name}: 놓인 자리를 알지 못합니다.` : this.furn.units.length ? mix`${name}: 앞을 보는 판이 아닙니다. 가구의 앞이 잘못 정해졌으면 「치수 도면」에서 그 가구를 고르고 「앞으로 볼 쪽」을 바꾸세요.` : mix`${name}: 앞을 보는 판이 아닙니다. 가구의 앞이 잘못 정해졌으면 「치수 도면」에서 「앞으로 볼 쪽」을 바꾸세요.`);
    const own = this.groups[k]!.ids;
    const free = every.filter((b) => !this.groups.some((g) => g.ids.includes(b.id)));
    if (!free.length) {
      const has = this.groups.findIndex((g) => every.some((b) => g.ids.includes(b.id)));
      return fail(has === k ? mix`${name}: 이미 이 묶음에 있습니다.` : mix`${name}: 다른 묶음(${F(this.made()[has]!.name)})에 있습니다. 거기에서 먼저 빼세요.`);
    }
    const mine = own.flatMap((id) => this.at.get(id) ?? []);
    const far = (b: Board): number => mine.reduce((m, x) => Math.min(m, (x.plane === b.plane ? 0 : 1e6) + Math.hypot((x.rect[0] + x.rect[2] - b.rect[0] - b.rect[2]) / 2, (x.rect[1] + x.rect[3] - b.rect[1] - b.rect[3]) / 2)), Infinity);
    const best = [...free].sort((a, b) => far(a) - far(b))[0]!;
    this.change(joinMixed([boardName(best, rows), ['더해짐']]), `add-${k}`, () => own.push(best.id));
  }
  private shift(k: number, i: number, by: Move): void {
    const made = this.made()[k]!;
    const ids = made.own.map((b) => b.id);
    [ids[i], ids[i + by]] = [ids[i + by]!, ids[i]!];
    const m = this.groups[k]!;
    this.change(m.line ? ['차례를 바꿨습니다.'] : ['차례를 바꿔, 놓인 대로가 아니라 이 차례대로 한 줄로 세운 것으로 셈합니다.'], `${by < 0 ? 'up' : 'down'}-${k}-${i + by}`, () => { if (!m.line) [m.line, m.gap] = [made.run ?? 'h', gapOf(made.own, this.unit)]; m.ids = ids; });
  }

  // ───────────────────────── 화면 ─────────────────────────

  private len(mm: number): string {
    const { per } = plainUnit(this.d.units);
    return fmtNum(mm / per, 1 + Math.ceil(Math.log10(per)));
  }
  render(el: HTMLElement, wait: boolean): void {
    this.wait = wait;
    if (!this.list) return;
    if (!this.boards && !this.busy && !this.failed) void this.find();
    this.body = h('div', { class: 'matches' });
    el.replaceChildren(this.body);
    const { body } = this;
    body.append(
      hint('나란한 문짝과 서랍 앞판을 묶으면 한 원판에 앞에서 본 차례대로 붙여 앉힙니다. 앞에서 보이는 면이 모두 위를 봅니다. 묶은 것은 이 파일의 것으로 이 브라우저에 기억합니다.'),
      h('p', { class: 'cmp-status', role: 'status', ...SKIP }, ...mixNodes(this.busy ? ['문짝과 서랍을 찾는 중…'] : this.failed ? ['문짝과 서랍을 찾지 못했습니다. 다시 시도하세요.'] : this.said)),
    );
    if (this.failed) {
      body.append(h('div', { class: 'file-acts' }, this.btn('head', '다시 시도', () => { this.failed = false; void this.find(); this.host.show(); })));
      return;
    }
    if (!this.boards) return;
    const made = this.made();
    made.forEach((x, k) => body.append(this.group(x, k)));
    this.offered(body);
    void this.price(made);
  }
  private btn(id: string, name: string, run: () => void, off = false, label?: string): HTMLButtonElement {
    const b = h('button', { class: 'mini-btn', type: 'button', 'data-match': id, disabled: off || this.wait, ...(label ? { 'aria-label': label, 'data-i18n-keep': 'aria-label' } : {}) }, name);
    b.addEventListener('click', run);
    return b;
  }
  /** 앞에서 본 그림: 판마다 몇째인지와 번호, 결의 쪽 */
  private picture(rects: readonly Rect[], own: readonly Board[], grain: 'v' | 'h' | null, label: string): HTMLElement {
    const { rows } = this.list!;
    const n = (v: number): string => String(+v.toFixed(2));
    const [x0, y0, x1, y1] = rects.reduce((m, r): Rect => [Math.min(m[0], r[0]), Math.min(m[1], r[1]), Math.max(m[2], r[2]), Math.max(m[3], r[3])], [Infinity, Infinity, -Infinity, -Infinity] as Rect);
    const [w, t] = [x1 - x0, y1 - y0];
    const pad = 0.02 * Math.max(w, t);
    // 폭 300 px쯤, 높이 190 px쯤으로 보인다
    const px = Math.max(w / 300, t / 190);
    const lines: string[] = [];
    const out = rects.map((r, i) => {
      const [x, y, dx, dy] = [r[0] - x0, y1 - r[3], r[2] - r[0], r[3] - r[1]];
      const step = 9 * px;
      if (grain === 'v') for (let c = step; c < dx - 0.3 * step; c += step) lines.push(`M${n(x + c)} ${n(y)}v${n(dy)}`);
      if (grain === 'h') for (let c = step; c < dy - 0.3 * step; c += step) lines.push(`M${n(x)} ${n(y + c)}h${n(dx)}`);
      const [no, part] = [String(i + 1), noTextOf(rows, own[i]!.row)];
      const size = Math.min(17 * px, 0.42 * dy, 0.7 * dx);
      const small = Math.min(10.5 * px, 0.3 * dy, (1.5 * dx) / (part.length + 1));
      // 앱이 지은 수와 번호뿐이다(파일 글 없음)
      return `<rect class="match-part" x="${n(x)}" y="${n(y)}" width="${n(dx)}" height="${n(dy)}"/><text x="${n(x + dx / 2)}" y="${n(y + dy / 2 + 0.05 * size)}" font-size="${n(size)}">${no}</text><text class="match-no" x="${n(x + dx / 2)}" y="${n(y + dy / 2 + 0.2 * size + small)}" font-size="${n(small)}">#${part}</text>`;
    });
    const html = `<svg style="width:${n(Math.min(320, (1.04 * w) / px))}px" viewBox="${n(-pad)} ${n(-pad)} ${n(w + 2 * pad)} ${n(t + 2 * pad)}" aria-hidden="true"><path class="match-grain" d="${lines.join('')}"/>${out.join('')}</svg>`;
    return h('div', { class: 'match-pic', role: 'img', 'aria-label': label, html });
  }
  private title(b: Board): Mixed {
    const [w, t] = [b.rect[2] - b.rect[0], b.rect[3] - b.rect[1]];
    return joinMixed([boardName(b, this.list!.rows), ...(b.unit ? [[F(unitNo(b.unit))]] : []), [`폭 ${this.len(w)} × 높이 ${this.len(t)} ${plainUnit(this.d.units).name}`]]);
  }
  private group(x: Made, k: number): HTMLElement {
    const m = this.groups[k]!;
    const { rows } = this.list!;
    const { name: unit } = plainUnit(this.d.units);
    const got = x.ask && this.nest.room(x.ask);
    const pick = (id: string, name: string, options: readonly (readonly [string, string])[], value: string, set: (v: string) => void, off = false): HTMLElement => {
      const s = h('select', { class: 'nest-input', 'data-match': id, disabled: off || this.wait }, ...options.map(([v, t]) => h('option', { value: v }, t)));
      s.value = value;
      s.addEventListener('change', () => set(s.value));
      return h('label', { class: 'nest-field' }, h('span', {}, name), s);
    };
    const set = (id: string, go: () => void) => (this.change([], id, go));
    const fields = [
      pick(`grain-${k}`, '무늬의 결', [['', '긴 쪽을 따름'], ['v', '세로'], ['h', '가로']], m.grain, (v) => set(`grain-${k}`, () => (m.grain = v as KeptMatch['grain']))),
      pick(`join-${k}`, '잇는 법', [['gap', '틈까지 이어지게'], ['kerf', '톱날만 띄움']], m.join, (v) => set(`join-${k}`, () => (m.join = v as KeptMatch['join']))),
      pick(`line-${k}`, '늘어놓는 법', [['', '모형에 놓인 대로'], ['h', '차례대로 옆으로 한 줄'], ['v', '차례대로 위에서 아래로 한 줄']], m.line, (v) => set(`line-${k}`, () => { if (v && !m.line) [m.gap, m.ids] = [gapOf(x.own, this.unit), x.own.map((b) => b.id)]; m.line = v as KeptMatch['line']; })),
    ];
    if (m.line) {
      const per = plainUnit(this.d.units).per;
      const comma = usesDecimalComma(document.documentElement.lang);
      const gap = h('input', { type: 'text', class: 'nest-input', inputmode: 'decimal', 'data-match': `gap-${k}`, autocomplete: 'off', disabled: this.wait });
      gap.value = this.typed.get(`gap-${k}`) ?? String(+(m.gap / per).toFixed(4)).replace('.', comma ? ',' : '.');
      gap.addEventListener('change', () => {
        const v = nestLength('kerf', gap.value, this.unit, comma);
        if (v === null) return this.fail(k, `gap-${k}`, gap.value, ['사이는 0이거나 0보다 큰 길이로 넣으세요.']);
        set(`gap-${k}`, () => (m.gap = v));
      });
      fields.push(h('label', { class: 'nest-field' }, h('span', {}, `문짝 사이(${this.unit})`), gap));
    }
    /** 놓인 대로 두 쪽으로 놓였으면 차례가 하나로 정해져 있다 */
    const fixed = !m.line && !x.run;
    const lines = x.own.map((b, i) => {
      const say = (what: string): string => mixText(joinMixed([boardName(b, rows), [what]]));
      return h('li', {}, h('span', { class: 'match-name', ...SKIP }, h('b', {}, String(i + 1)), ' ', ...mixNodes(this.title(b))), h('span', { class: 'match-acts' },
        this.btn(`up-${k}-${i}`, '앞으로 옮기기', () => this.shift(k, i, -1), fixed || !i, say('앞으로 옮기기')),
        this.btn(`down-${k}-${i}`, '뒤로 옮기기', () => this.shift(k, i, 1), fixed || i === x.own.length - 1, say('뒤로 옮기기')),
        this.btn(`drop-${k}-${i}`, '빼기', () => this.change(joinMixed([boardName(b, rows), ['빠짐']]), `drop-${k}-${Math.min(i, x.own.length - 2)}`, () => (m.ids = m.ids.filter((id) => id !== b.id && this.at.has(id)))), false, say('빼기')),
      ));
    });
    const add = h('input', { type: 'text', class: 'nest-input', 'data-match': `add-${k}`, autocomplete: 'off', spellcheck: 'false', enterkeyhint: 'done', disabled: this.wait });
    add.value = this.typed.get(`add-${k}`) ?? '';
    const go = (): void => { if (add.value.trim()) this.add(k, add.value); };
    // 배치하는 칸 안이라 Enter가 배치를 부르지 않게
    add.addEventListener('keydown', (e) => { if (e.key === 'Enter' && !e.isComposing) { e.preventDefault(); go(); } });
    const bad = this.bad?.k === k ? this.bad.why : null;
    const error = h('p', { class: 'nest-error', id: `match-error-${k}`, role: 'alert', hidden: !bad, ...SKIP }, ...mixNodes(bad ?? []));
    const wrong = bad && [add, ...fields.map((x) => x.querySelector('input'))].find((x) => x?.dataset.match === this.bad!.at);
    if (wrong) { wrong.setAttribute('aria-invalid', 'true'); wrong.setAttribute('aria-describedby', error.id); }
    const held = this.nest.taken();
    const seat = (b: Board): number => this.host.seat?.(b.row, b.nth) ?? b.nth;
    const cut = x.own.flatMap((b, i) => (seat(b) < 0 || held.has(keyOf(b.row, seat(b))) ? [String(i + 1)] : []));
    return h('fieldset', { class: 'nest-lot match-group', 'data-group': k },
      h('legend', SKIP, ...mixNodes(joinMixed([mix`무늬 ${F(x.name)}`, [`부품 ${fmtCount(x.own.length)}개`]]))),
      x.own.length ? this.picture(x.ask ? x.ask.pieces.map((p, i) => this.front(p, x.own[i]!)) : x.own.map((b) => b.rect), x.own, x.grain, mixText(mix`무늬 ${F(x.name)}: 앞에서 본 모양`)) : null,
      ...(x.lost ? [h('p', { class: 'hint' }, `이 파일의 목록에 없어 뺀 부품 ${fmtCount(x.lost)}개`)] : []),
      ...x.whys.map((why) => h('p', { class: 'match-why', ...SKIP }, ...mixNodes(why))),
      h('ol', { class: 'match-list', role: 'list' }, ...lines),
      ...(fixed && x.own.length > 1 && !x.whys.length ? [hint('두 쪽으로 놓인 묶음의 차례는 앞에서 보아 왼쪽부터, 위부터입니다. 바꾸려면 「늘어놓는 법」에서 한 줄을 고르세요.')] : []),
      h('div', { class: 'nest-fields' }, ...fields),
      h('div', { class: 'match-add' }, h('label', { class: 'nest-field' }, h('span', {}, '더할 부품 번호'), add), this.btn(`plus-${k}`, '더하기', go)),
      error,
      ...(cut.length && cut.length === x.own.length ? [hint('모두 이미 자르기 시작한 원판에 들어 있어 그 자리 그대로입니다.')] : cut.length ? [h('p', { class: 'match-why', ...SKIP }, ...mixNodes(mix`이미 자르기 시작한 원판에 든 것이 있습니다: ${F(cut.join(', '))}째. 그것과는 무늬가 이어지지 않고, 나머지끼리만 잇습니다.`))] : []),
      ...(got ? [this.joints(got.block.joints, got.kerf), ...(got.fits ? [hint(`원판에서 차지하는 자리: ${this.len(got.block.size[0])} × ${this.len(got.block.size[1])} ${unit}(앞의 수가 결 방향)`)] : this.split(x, k, got.block.size, got.room))] : x.ask ? [hint('원판이나 톱날의 칸에 읽을 수 없는 값이 있어 자리를 셈하지 못했습니다.')] : []),
      h('div', { class: 'file-acts' }, this.btn(`free-${k}`, '묶음 풀기', () => this.change(mix`무늬 ${F(x.name)}: 풀었습니다`, 'head', () => this.groups.splice(k, 1)), false, mixText(mix`무늬 ${F(x.name)}: 묶음 풀기`))),
    );
  }
  /** 앉힐 꼴의 판을 앞에서 본 네모 */
  private front(p: MatchAsk['pieces'][number], b: Board): Rect {
    const [dx, dy] = [p.at[0] - b.piece.at[0], p.at[1] - b.piece.at[1]];
    return [b.rect[0] + dx, b.rect[1] + dy, b.rect[2] + dx, b.rect[3] + dy];
  }
  /** 이웃한 짝마다 */
  private joints(l: readonly Joint[], kerf: number): HTMLElement {
    const { name: unit } = plainUnit(this.d.units);
    const off = worst({ joints: l });
    const n = (v: number): string => this.len(Math.abs(v) < 0.005 ? 0 : v);
    const one = ({ a, b, gap, tape, space, off, slip }: Joint): Mixed => {
      const [by, along] = [Math.abs(off), Math.abs(slip)];
      return mix`${F(`${Math.min(a, b) + 1}–${Math.max(a, b) + 1}`)}: ${F(mixText(joinMixed([[`틈 ${n(gap)} ${unit}`], ...(tape > 0.005 ? [[`엣지 ${n(tape)} ${unit}`]] : []), [`원판에서 ${n(space)} ${unit} 띄움`], [by < 0.05 && along < 0.05 ? '어긋남 없음' : `어긋남 ${n(by)} ${unit}`], ...(along >= 0.05 ? [[`이음을 따라 ${n(along)} ${unit} 밀림`]] : [])])))}`;
    };
    return h('details', { class: 'match-joints' }, h('summary', {}, off < 0.05 ? `이음 ${fmtCount(l.length)}곳: 어긋남 없음` : `이음 ${fmtCount(l.length)}곳: 어긋남 가장 큰 데 ${n(off)} ${unit}`), h('ul', { class: 'nest-lots', ...SKIP }, ...l.map((x) => h('li', {}, ...mixNodes(one(x))))), hint(`톱날 폭: ${n(kerf)} ${unit}. 재단은 엣지를 붙이기 전의 크기로 하므로, 이웃한 두 판 사이는 틈에 두 엣지를 더한 것입니다. 톱날이 그보다 넓으면 그 차이만큼 어긋납니다.`));
  }
  /** 한 장에 들지 않는 묶음: 나눌 데마다 */
  private split(x: Made, k: number, size: readonly number[], room: readonly number[]): HTMLElement[] {
    const { name: unit } = plainUnit(this.d.units);
    const cuts = cutsOf(x.ask!, x.ask!.pieces.map((p) => this.nest.wholeOf(p.row)));
    const costs = this.costs?.sign.startsWith(`${k} `) ? this.costs : null;
    const says = cuts.map(({ first, rest, axis }, i): HTMLElement => {
      const [a, b] = [first, rest].map((l) => [...l].map((v) => v + 1).sort((p, q) => p - q).join(', '));
      const left = halves(x.ask!, first, rest).filter((ask) => ask.pieces.length > 1 && !this.nest.room(ask)?.fits).length;
      const n = costs?.of[i];
      const name = mixText(mix`${F(a!)} | ${F(b!)}`);
      const go = this.btn(`cut-${k}-${i}`, '여기서 나누기', () => this.change(mix`무늬 ${F(x.name)}: 둘로 나눴습니다`, 'head', () => {
        const m = this.groups[k]!;
        const ids = [first, rest].map((l) => [...l].sort((p, q) => p - q).map((v) => x.own[v]!.id));
        this.groups.splice(k, 1, ...ids.flatMap((l): KeptMatch[] => (l.length > 1 ? [{ ...m, ids: l, grain: x.grain! }] : [])));
      }), false, mixText(joinMixed([[F(name)], ['여기서 나누기']])));
      return h('li', {}, h('span', { class: 'match-name', ...SKIP }, ...mixNodes(joinMixed([
        mix`${F(name)}`, [axis === 'h' ? '옆으로 나뉨' : '위아래로 나뉨'],
        ...(n === undefined ? [] : n === null ? [] : [costs!.now === null || n <= costs!.now ? [`새 원판 ${fmtCount(n)}장(묶지 않을 때와 같음)`] : [`새 원판 ${fmtCount(n)}장(묶지 않을 때보다 ${fmtCount(n - costs!.now)}장 더)`]]),
        ...(left ? [['나눈 뒤에도 한 장에 들지 않는 쪽이 있어 다시 묻습니다']] : []),
      ]))), h('span', { class: 'match-acts' }, go));
    });
    const ul = h('ul', { class: 'match-list' });
    const to = Math.min(this.cutsShown, says.length);
    ul.append(...says.slice(0, to));
    const more = moreBtn(says.length, to, CUTS, (from, end) => {
      this.cutsShown = end;
      ul.append(...says.slice(from, end));
      this.costs = null;
      void this.price(this.made());
      return says[from]!;
    });
    return [
      h('p', { class: 'match-why' }, `한 장에 들지 않습니다. 묶음의 크기: ${this.len(size[0]!)} × ${this.len(size[1]!)} ${unit} · 원판의 쓸 수 있는 자리: ${this.len(room[0]!)} × ${this.len(room[1]!)} ${unit}`),
      hint(says.length ? '어디에서 나눌지 고르세요. 원판이 바뀌는 자리의 무늬는 이어지지 않습니다.' : '끝까지 자르는 줄로 나눌 데가 없습니다. 부품을 빼세요.'),
      ul, ...(more ? [more] : []),
    ];
  }
  /** 한 장에 들지 않는 첫 묶음에서 나눌 데마다 새 원판이 몇 장이 되는지 센다 */
  private async price(made: readonly Made[]): Promise<void> {
    const k = made.findIndex((x) => x.ask && this.nest.room(x.ask)?.fits === false);
    if (k < 0) return;
    const asks = made.flatMap((x) => x.ask ?? []);
    const { ask } = made[k]!;
    const sign = `${k} ${this.nest.valuesSign()} ${JSON.stringify(asks)}`;
    if (this.costs?.sign === sign) return;
    const costs = (this.costs = { sign, now: null as number | null, of: [] as (number | null)[] });
    const { turn } = this;
    const alive = (): boolean => turn === this.turn && this.costs === costs;
    const cuts = cutsOf(ask!, ask!.pieces.map((p) => this.nest.wholeOf(p.row))).slice(0, this.cutsShown);
    const others = asks.filter((x) => x !== ask);
    const whole = (l: MatchAsk[]): MatchAsk[] => this.host.whole?.(l) ?? l;
    try {
      costs.now = (await pace(this.nest.trial([]), alive)) ?? null;
      for (const { first, rest } of cuts) {
        if (!alive()) return;
        costs.of.push((await pace(this.nest.trial(whole([...others, ...halves(ask!, first, rest).filter((x) => x.pieces.length > 1)])), alive)) ?? null);
      }
    } catch (e) {
      // 장수를 세지 못해도 나눌 수는 있다: 수만 적지 않는다
      console.error(e);
    }
    if (!alive() || !this.body?.isConnected) return;
    const on = (document.activeElement as HTMLElement | null)?.dataset?.match;
    this.host.show();
    if (on) this.aim(on);
  }
  private offered(body: HTMLElement): void {
    const all = offers(this.boards!.all, this.desk, new Set(this.groups.flatMap((g) => g.ids)));
    const { rows } = this.list!;
    const make = (l: readonly Board[]): void => this.change(mix`무늬 ${F(this.next)}: 묶었습니다. 「배치하기」를 누르면 한 원판에 앉힙니다.`, `grain-${this.groups.length}`, () => this.groups.push({ ids: l.map((b) => b.id), grain: '', join: 'gap', line: '', gap: 0 }));
    const one = (l: readonly Board[], i: number): HTMLElement => {
      const grain = l.some((b) => b.rect[3] - b.rect[1] > b.rect[2] - b.rect[0] + 0.1) ? 'v' : 'h';
      const nos = l.map((b) => noTextOf(rows, b.row)).join(', ');
      const units = [...new Set(l.flatMap((b) => (b.unit ? [unitNo(b.unit)] : [])))];
      return h('li', { class: 'match-offer' }, this.picture(l.map((b) => b.rect), l, grain, mixText(mix`앞에서 본 모양: ${F(nos)}`)), h('span', { class: 'match-name', ...SKIP }, ...mixNodes(joinMixed([mix`부품 번호 ${F(nos)}`, ...units.map((u): Mixed => [F(u)])]))), this.btn(`offer-${i}`, '무늬 잇기', () => make(l), false, `${nos}: ${uiText('무늬 잇기')}`));
    };
    const head = h('h4', { class: 'nest-head', tabindex: '-1', 'data-match': 'head' }, all.length ? `이을 만한 것 ${fmtCount(all.length)}묶음` : '이을 만한 것이 더 없습니다');
    body.append(head, hint(`두께와 재질이 같고, 긴 쪽이 같은 쪽을 보고, 사이가 ${this.unit === 'in' ? '0.4 in' : `${NEAR} mm`}까지인 나란한 문짝과 서랍 앞판을 권합니다. 90° 돌려도 되게 한 부품은 결이 없는 것이라 권하지 않습니다.`));
    if (!all.length) return;
    const ul = h('ul', { class: 'match-offers' });
    const to = Math.min(this.shown, all.length);
    ul.append(...all.slice(0, to).map(one));
    const more = moreBtn(all.length, to, OFFERS, (from, end) => {
      this.shown = end;
      const l = all.slice(from, end).map((x, i) => one(x, from + i));
      ul.append(...l);
      return l[0]!;
    });
    body.append(ul, ...(more ? [more] : []));
  }
  private get next(): string {
    return matchName(this.groups.length);
  }
}
