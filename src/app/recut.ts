/**
 * 578차: 앞 판과 견준 뒤 「다시 자를 부품만」 — 두 판 견주기(versusview.ts)의 줄에서 새로 잘라야 하는 부품을 골라 원판에 앉히고(nestview.ts) 이름표를 만든다(labelview.ts).
 *
 * - 처음에 고른 것: 다시 자를 부품(지금 개수 모두), 새로 생긴 부품, 개수가 늘어난 부품은 늘어난 만큼. 늘어난 만큼은 구멍·홈이나 옆면 재질도 다른 부품에서도 센다
 * - 처음에는 고르지 않고 개수만 보이는 것: 있던 구멍·홈이 없어지거나 달라진 부품(메워 쓸지 새로 자를지는 사람이 정한다), 옆면 재질만 다른 부품, 짝을 정하지 못한 부품. 더 뚫기만 하면 되는 부품은 넣지 않는다
 * - 595차: 없어지거나 줄어들어 남는 부품은 새 부품의 재료로 고를 수 있다(sparesOf — 고르는 칸은 nestview.ts의 「남은 토막부터 쓰기」, 어디를 쓸 수 있는지는 spares.ts). 저절로 넣지는 않는다: 이미 붙였거나 버렸을 수 있다
 * - 595차: 앞 판의 파일이 없어도 이미 뽑은 번호와 개수(partnos.ts redoOf)에서 같은 셈으로 고른다. 견준 것이 있으면 그것이 먼저다
 * - 번호와 「몇째」는 지금 모형의 부품 목록 그대로다: 줄은 빼지 않고 개수만 0으로 두고, 고른 부품이 그 줄의 몇째인지를 함께 넘긴다. 어느 것이 늘어난 것인지 알 수 없으면 같은 부품이라 뒤 번호부터 쓴다
 */
import { fmtCount, fmtNum } from './format';
import { h } from './dom';
import { fileText as F, joinMixed, type Mixed } from './filetext';
import { mixNodes } from './i18n';
import { moreBtn } from './more';
import { groupSection, hint } from './panel';
import type { PartPrint, PlateBit, PlateRow, VersusItem, VersusPart } from './protocol';
import { plainUnit, type UnitsDisplay } from './units';

export type RecutKind = 'cut' | 'new' | 'more' | 'drill' | 'edge' | 'unsure';
/** 줄 → 그 줄의 몇째 것들인지(0부터, 앉힐 개수는 그 길이) */
export type Picks = ReadonlyMap<number, readonly number[]>;
/** 595차: 앞의 부품 하나(견준 줄의 앞쪽 row가 가리키는 것). no: 번호(0은 뽑은 적이 없음), units: 부품마다 든 가구의 번호(남는 것이 먼저) */
export interface OldPart {
  no: number;
  print: PartPrint;
  units?: readonly number[];
}
/** 남는 부품: 앞의 부품 하나와 그 개수 */
export interface Spare extends OldPart {
  n: number;
}
const KINDS: readonly RecutKind[] = ['cut', 'new', 'more', 'drill', 'edge', 'unsure'];
const FIRST: readonly RecutKind[] = ['cut', 'new', 'more'];

const total = (l: readonly VersusPart[]): number => l.reduce((n, p) => n + p.n, 0);
/** 줄 하나에서 새로 자를 것들. 늘어난 만큼은 어느 갈래에서든 more다 */
function wants(x: VersusItem): { kind: RecutKind; part: VersusPart; n: number }[] {
  const all = (kind: RecutKind): ReturnType<typeof wants> => x.now.map((part) => ({ kind, part, n: part.n }));
  if (x.what === 'cut' || x.what === 'new' || x.what === 'unsure') return all(x.what);
  const more = Math.max(0, total(x.now) - total(x.was));
  // 줄마다 지금 판의 부품은 하나다(짝을 정하지 못한 묶음만 여럿)
  const [part] = x.now;
  if (!part) return [];
  const rest = part.n - more;
  return [
    ...(more ? [{ kind: 'more' as const, part, n: more }] : []),
    ...(rest && (x.what === 'edge' || (x.what === 'drill' && !x.add)) ? [{ kind: x.what, part, n: rest }] : []),
  ];
}
/** 갈래마다의 개수 */
export function recutSums(items: readonly VersusItem[]): Map<RecutKind, number> {
  const sums = new Map<RecutKind, number>();
  for (const { kind, n } of items.flatMap(wants)) sums.set(kind, (sums.get(kind) ?? 0) + n);
  return sums;
}
/** 고른 갈래의 부품들. rows: 지금 모형의 부품 목록. cut(601차): 작업장에서 이미 잘랐다고 표시한 부품인가. 같은 번호의 부품 가운데 몇 개만 새로 자를 때 자르지 않은 것부터 고른다: 자른 것을 고르면 남은 것이 어느 원판에도 없다 */
export function recutPicks(items: readonly VersusItem[], rows: readonly Pick<PlateRow, 'nodes' | 'bits' | 'count'>[], kinds: ReadonlySet<RecutKind>, cut: (row: number, nth: number) => boolean = () => false): Picks {
  /** 노드의 일부인 부품은 노드와 첫 삼각형으로 알아본다(두 목록은 따로 읽은 것이다) */
  const spot = ({ node, tris }: PlateBit): string => `${node}/${tris[0]}/${tris[1]}`;
  const places = new Map<number, Map<number | string, number>>();
  /** 이 일에 든 것이 그 줄의 몇째인지(적혀 있지 않으면 줄의 모두) */
  const nths = ({ row, nodes, bits = [] }: VersusPart): number[] => {
    const r = rows[row]!;
    if (!nodes) return Array.from({ length: r.count }, (_, k) => k);
    let at = places.get(row);
    if (!at) places.set(row, (at = new Map([...r.nodes, ...(r.bits ?? []).map(spot)].map((key, k) => [key, k]))));
    return [...nodes, ...bits.map(spot)].flatMap((key) => at.get(key) ?? []).sort((a, b) => a - b);
  };
  const list = items.flatMap(wants).filter(({ kind }) => kinds.has(kind));
  const taken = new Map<number, Set<number>>();
  // 어느 것인지 아는 것부터 정하고, 모르는 것은 남은 것 가운데 뒤에서부터
  for (const sure of [true, false])
    for (const { part, n } of list) {
      const from = nths(part);
      if ((from.length === n && !part.maybe) !== sure) continue;
      let set = taken.get(part.row);
      if (!set) taken.set(part.row, (set = new Set()));
      let need = n;
      const pick = (l: readonly number[]): void => {
        for (const done of [false, true]) for (let i = l.length - 1; i >= 0 && need; i--) if (!set.has(l[i]!) && cut(part.row, l[i]!) === done) (set.add(l[i]!), need--);
      };
      pick(from);
      // 늘어난 것의 자리가 구멍이 다른 것과 겹치면 줄의 다른 것으로
      if (need) pick(nths({ row: part.row, n }));
    }
  return new Map([...taken].sort((a, b) => a[0] - b[0]).map(([row, set]) => [row, [...set].sort((a, b) => a - b)]));
}

/** 595차: 새로 자를 갈래(kinds)를 그렇게 정했을 때 남는 부품들. 짝이 된 앞의 부품은 새로 자르면 남고, 더 뚫어 쓰거나 그대로 쓰면 줄어든 만큼만 남는다 */
export function sparesOf(items: readonly VersusItem[], old: readonly OldPart[], kinds: ReadonlySet<RecutKind>): Spare[] {
  const sums = new Map<number, number>();
  for (const x of items) {
    const whole = x.what === 'gone' || ((x.what === 'cut' || x.what === 'unsure' || ((x.what === 'drill' || x.what === 'edge') && !x.add)) && kinds.has(x.what));
    if (!whole && (x.what === 'cut' || x.what === 'unsure')) continue;
    let used = whole ? 0 : total(x.now);
    for (const { row, n } of x.was) {
      const by = Math.min(used, n);
      used -= by;
      if (n > by) sums.set(row, (sums.get(row) ?? 0) + n - by);
    }
  }
  return [...sums].sort((a, b) => a[0] - b[0]).flatMap(([row, n]) => (old[row] ? [{ ...old[row], n }] : []));
}

const NAMES: Record<RecutKind, string> = { cut: '다시 자를 부품', new: '새로 생긴 부품', more: '개수가 늘어난 만큼', drill: '있던 구멍·홈이 없어지거나 달라진 부품', edge: '옆면 재질만 다른 부품', unsure: '짝을 정하지 못한 부품' };

/** 595차: 이미 뽑은 번호에서 온 것과, 이미 자른 개수를 고치는 데 드는 것 */
export interface FromNumbers {
  items: readonly VersusItem[];
  rows: readonly PlateRow[];
  old: readonly OldPart[];
  /** 번호마다 자른 것으로 보는 개수와 처음 것(마지막으로 뽑은 개수). 번호의 차례 */
  made: readonly { no: number; size: readonly number[]; count: number; first: number }[];
  /** 601차: 앞 판의 작업장에서 잘랐다고 표시한 개수다 */
  marked?: true;
  /** 개수를 고친다 */
  change(no: number, count: number): void;
}
interface Source {
  items: readonly VersusItem[];
  rows: readonly PlateRow[];
  old: readonly OldPart[];
}
/** 한 번에 보이는 자른 개수의 칸 */
const LINES = 30;
const NO_SOURCE: Source = { items: [], rows: [], old: [] };
const COUNT_WRONG = '0 이상의 정수를 넣으세요.';

/** 고르는 칸(두 판 견주기의 구역이나, 이미 뽑은 번호가 있으면 「이 파일에서 고친 것」 아래에)과, 지금 고른 것 */
export class RecutView {
  /** 고른 부품만 쓰는 중인가 */
  private on = false;
  private kinds = new Set<RecutKind>(FIRST);
  /** 견준 것(없으면 줄이 없다)과 이미 뽑은 번호의 것 */
  private versus: Source = NO_SOURCE;
  private mine: FromNumbers | null = null;
  private made: Picks | null = null;
  private left: readonly Spare[] | null = null;
  private body: HTMLElement | null = null;
  private open = false;
  private shown = LINES;

  constructor(
    /** 탭을 다시 그린다 */
    private readonly show: () => void,
    /** 「원판에 앉히기」를 펴고 그리로 간다 */
    private readonly nest: () => void,
    /** 595차: 「이름표 인쇄」를 펴고 그리로 간다 */
    private readonly labels: () => void = nest,
    /** 595차: 고른 부품에 따라 바뀌는 다른 묶음만 다시 그린다(치던 칸은 그대로) */
    private readonly redraw: () => void = show,
    private readonly units?: UnitsDisplay,
  ) {}

  private get now(): Source {
    return this.versus.rows.length ? this.versus : (this.mine ?? NO_SOURCE);
  }
  /** 견준 것이 바뀌었거나 닫았다: 모든 부품으로 되돌린다 */
  set(items: readonly VersusItem[], rows: readonly PlateRow[], old: readonly OldPart[] = []): void {
    this.versus = { items, rows, old };
    this.reset();
  }
  private reset(): void {
    [this.on, this.made, this.left] = [false, null, null];
    this.kinds = new Set(FIRST);
  }
  /** 583차: 줄의 갈래만 바뀌었다(「그 변 모두」로 정함). 고른 것은 두고, 고른 부품이 그대로면 같은 것을 돌려주게 한다 */
  swap(items: readonly VersusItem[]): void {
    if (items === this.versus.items) return;
    this.versus = { ...this.versus, items };
    this.fresh();
  }
  /** 595차: 이미 뽑은 번호에서 새로 자를 것이 바뀌었다(null이면 견줄 것이 없다) */
  numbers(x: FromNumbers | null): void {
    const had = this.mine;
    this.mine = x;
    if (this.versus.rows.length) return;
    // 다시 찾았으면 처음으로
    if (!x || !had || had.rows !== x.rows) this.reset();
    else this.fresh();
  }
  /** 고른 부품과 남는 부품이 그대로면 앞의 것을 돌려주게 한다: 배치가 그것으로 앞 배치를 버릴지 정한다. 이름표를 뽑으면 지문을 새로 적으므로 같은 것인지는 값으로 본다 */
  private fresh(): void {
    const [picks, left] = [this.made, this.left];
    this.made = this.left = null;
    if (!this.on) return;
    if (picks) {
      const now = this.picks()!;
      if (now.size === picks.size && [...now].every(([row, l]) => picks.get(row)?.join() === l.join())) this.made = picks;
    }
    if (left) {
      const now = this.spares();
      if (now.length === left.length && now.every((x, i) => x.no === left[i]!.no && x.n === left[i]!.n && x.print.clear?.join() === left[i]!.print.clear?.join() && x.units?.join() === left[i]!.units?.join())) this.left = left;
    }
  }
  /** 앉히고 이름표를 만들 부품들. null이면 모든 부품. 고른 것이 같으면 같은 것을 돌려준다 */
  picks(): Picks | null {
    return this.on ? (this.made ??= recutPicks(this.now.items, this.now.rows, this.kinds, this.cut)) : null;
  }
  /** 595차: 고른 대로 새로 자르면 남는 부품들. 모든 부품을 쓰는 중이면 없다 */
  spares(): readonly Spare[] {
    return this.on ? (this.left ??= sparesOf(this.now.items, this.now.old, this.kinds)) : [];
  }
  /** 622차: 이미 자른 판 가운데 남는 것들(부품 하나만 다시 만들기 — remakejob.ts). 모든 부품을 쓰는 중이어도 이미 뽑은 번호의 것은 남아 있다. 앞 판의 파일과 견주기만 한 것은 자른 것인지 모르므로 고른 때만이다 */
  leftovers(): readonly Spare[] {
    return this.on || this.versus.rows.length ? this.spares() : sparesOf(this.now.items, this.now.old, this.kinds);
  }
  private all(): HTMLElement {
    const b = h('button', { class: 'mini-btn recut-all', type: 'button' }, '모든 부품으로 바꾸기');
    b.addEventListener('click', () => {
      this.on = false;
      this.show();
      this.body?.querySelector<HTMLElement>('.recut-go')?.focus({ preventScroll: true });
    });
    return b;
  }
  /** 「원판에 앉히기」와 「이름표 인쇄」에: 고른 부품만 쓴다는 것 */
  notice(): HTMLElement[] {
    const picks = this.picks();
    if (!picks) return [];
    const n = [...picks.values()].reduce((m, l) => m + l.length, 0);
    return [hint(this.versus.rows.length ? `앞 판과 견줘 고른 부품 ${fmtCount(n)}개만 씁니다. 번호는 「부품」 목록의 번호 그대로입니다.` : `이미 뽑은 것과 견줘 고른 부품 ${fmtCount(n)}개만 씁니다. 번호는 「부품」 목록의 번호 그대로입니다.`), h('div', { class: 'file-acts' }, this.all())];
  }

  /** 601차: 이 목록을 연 때 이미 잘랐다고 표시한 부품인가. 그 뒤에 표시한 것은 보지 않는다: 자르는 동안 고른 것이 바뀌면 배치가 사라진다 */
  private cut: (row: number, nth: number) => boolean = () => false;
  begun(cut: (row: number, nth: number) => boolean): void {
    this.cut = cut;
    this.fresh();
  }
  /** 602차: 이 목록을 연 때 자른 것이었다. 그 뒤에 표시를 풀었으면 다시 자를 것이다(고른 것에는 없다) */
  readonly had = (row: number, nth: number): boolean => this.cut(row, nth);
  /** 고르는 칸과 단추. mine: 이미 뽑은 번호의 것 */
  private choices(mine: FromNumbers | null): HTMLElement[] {
    const sums = recutSums(this.now.items);
    const list = KINDS.filter((k) => sums.has(k));
    const button = (cls: string, name: string, go: () => void): HTMLElement => {
      const b = h('button', { class: `mini-btn ${cls}`, type: 'button', disabled: !list.some((k) => this.kinds.has(k)) }, name);
      b.addEventListener('click', () => {
        this.on = true;
        go();
      });
      return b;
    };
    /** 더 뚫기만 하면 되는 부품: 「12 ← 7 (2개)」 */
    const add = mine ? mine.items.flatMap(({ what, add, was: [a], now: [b] }): string[] => (what === 'drill' && add ? [`${mine.rows[b!.row]!.no ?? b!.row + 1} ← ${mine.old[a!.row]!.no} (${fmtCount(Math.min(a!.n, b!.n))})`] : [])) : [];
    return [
      ...(list.length ? [] : [hint('새로 자를 부품이 없습니다.')]),
      ...list.map((kind) => {
        const x = h('input', { type: 'checkbox', 'data-recut': kind });
        x.checked = this.kinds.has(kind);
        x.addEventListener('change', () => {
          if (x.checked) this.kinds.add(kind);
          else this.kinds.delete(kind);
          this.fresh();
          this.show();
          this.body?.querySelector<HTMLElement>(`[data-recut="${kind}"]`)?.focus({ preventScroll: true });
        });
        return h('label', { class: 'prow opt' }, x, h('span', { class: 'name' }, mine && kind === 'new' ? '달라졌거나 새로 생긴 부품' : NAMES[kind]), h('span', { class: 'count' }, `${fmtCount(sums.get(kind)!)}개`));
      }),
      ...(list.some((k) => !FIRST.includes(k)) ? [hint('처음에 고르지 않은 것은 그대로 쓰거나 메워 쓸 수 있는지 보고 정하세요.')] : []),
      ...(add.length ? [h('p', { class: 'hint recut-add' }, `앞의 부품에 더 뚫기만 하면 되어 넣지 않은 것(지금 번호 ← 앞의 번호, 개수): ${add.join(', ')}`)] : []),
      ...(list.length ? [h('div', { class: 'file-acts' }, ...(this.on ? [this.all()] : [button('recut-go', '고른 부품만 원판에 앉히기', this.nest), button('recut-labels', '고른 부품의 이름표만 인쇄', this.labels)]))] : []),
    ];
  }

  /** 두 판 견주기의 구역에 */
  render(body: HTMLElement): void {
    if (!this.versus.rows.length || !recutSums(this.versus.items).size) return;
    this.body = h('div', { class: 'recut' }, hint('앞 판을 이미 만들었으면, 새로 잘라야 하는 부품만 원판에 앉히고 이름표를 인쇄할 수 있습니다. 없어지거나 줄어들어 남은 부품은 「남은 토막부터 쓰기」에서 골라 재료로 쓸 수 있습니다.'), ...this.choices(null));
    body.append(groupSection('다시 자를 부품만 앉히기', this.body));
  }

  /** 595차: 이미 뽑은 번호가 있으면 「이 파일에서 고친 것」 아래에. 앞 판과 견준 것이 있으면 그 구역에서 고른다 */
  renderNumbers(body: HTMLElement): void {
    const { mine } = this;
    if (!mine || this.versus.rows.length) return;
    const pick = h('div', {}, ...this.choices(mine));
    this.body = h(
      'div',
      { class: 'recut nest' },
      hint('앞 판의 파일이 없어도, 이미 뽑은 번호와 견줘 새로 잘라야 하는 부품만 원판에 앉히고 이름표를 인쇄할 수 있습니다. 남은 부품은 「남은 토막부터 쓰기」에서 골라 재료로 쓸 수 있습니다.'),
      hint(mine.marked ? '앞 판의 작업장 화면에서 잘랐다고 표시한 것만 자른 것으로 봅니다. 표시하지 않고 자른 것이 있으면 아래에서 개수를 고치세요.' : '이미 뽑은 것은 모두 자른 것으로 봅니다. 뽑기만 하고 자르지 않은 것이 있으면 아래에서 개수를 고치세요.'),
      pick,
      this.counts(mine, () => pick.replaceChildren(...this.choices(this.mine!))),
    );
    body.append(groupSection('새로 자를 부품만 앉히기', this.body));
  }
  /** 이미 자른 개수를 고치는 칸들. again: 고르는 칸만 다시 그린다(치던 칸은 그대로) */
  private counts(mine: FromNumbers, again: () => void): HTMLElement {
    const { per, name: unit } = plainUnit(this.units!);
    const n = (mm: number): string => fmtNum(mm / per, 1 + Math.ceil(Math.log10(per)));
    const head = h('summary');
    const say = (): void => {
      const k = mine.marked ? 0 : this.mine!.made.reduce((s, x) => s + (x.count === x.first ? 0 : 1), 0);
      head.textContent = k ? `이미 자른 개수 고치기 · ${fmtCount(k)}종 고침` : '이미 자른 개수 고치기';
    };
    say();
    const error = h('p', { class: 'nest-error', id: 'recut-error', role: 'alert', hidden: true }, COUNT_WRONG);
    const el = h('details', { class: 'nest-turns recut-made', open: this.open }, head, hint(mine.marked ? '번호마다 이미 잘라 둔 개수입니다. 처음에는 앞 판에서 잘랐다고 표시한 개수입니다. 버린 것이 있으면 빼세요.' : '번호마다 이미 잘라 둔 개수입니다. 처음에는 마지막으로 뽑은 개수입니다. 앞 판에서 남겨 둔 것이 있으면 더하고, 버렸으면 빼세요.'), error);
    el.addEventListener('toggle', () => (this.open = el.open));
    const add = (k: number): HTMLElement => {
      const { no, size, count } = mine.made[k]!;
      const input = h('input', { type: 'text', inputmode: 'numeric', class: 'nest-input', 'data-made': no, autocomplete: 'off', enterkeyhint: 'done', maxlength: 6 });
      input.value = String(count);
      input.addEventListener('input', () => {
        const s = input.value.normalize('NFKC').trim();
        const ok = /^\d+$/.test(s);
        for (const x of ok ? el.querySelectorAll('[aria-invalid]') : [input]) {
          if (ok) ['aria-invalid', 'aria-describedby'].forEach((a) => x.removeAttribute(a));
          else [['aria-invalid', 'true'], ['aria-describedby', error.id]].forEach(([a, v]) => x.setAttribute(a!, v!));
        }
        error.hidden = ok;
        if (!ok) return;
        this.mine!.change(no, Number(s));
        say();
        again();
        this.redraw();
      });
      const said: Mixed = joinMixed([[F(String(no))], [`${size.map(n).join(' × ')} ${unit}`]]);
      const row = h('label', { class: 'nest-turn' }, h('span', { 'data-i18n-skip': '' }, ...mixNodes(said)), input);
      el.insertBefore(row, el.querySelector(':scope > .more-btn'));
      return row;
    };
    const to = Math.min(this.shown, mine.made.length);
    for (let k = 0; k < to; k++) add(k);
    const more = moreBtn(mine.made.length, to, LINES, (from, end) => {
      this.shown = end;
      const first = add(from);
      for (let k = from + 1; k < end; k++) add(k);
      return first;
    });
    if (more) el.append(more);
    return el;
  }
}
