/**
 * 592차: 「판 부품」 탭의 「가구 나누기」(누를 때 받는 조각) — 모형을 가구마다 나눈 것을 목록으로 보이고 사람이 고친다. 치수 도면(sizeview.ts) · 조립 그림(apartview.ts) · 작업 묶음(packview.ts)이 이 답을 쓴다.
 *
 * - 처음의 답은 furniture.ts가 모형의 묶음에서 낸다. 줄마다의 번호를 고쳐 합치고(같은 번호), 떼고(다른 번호), 뺀다(비움). 묶음 안의 묶음이 저마다 가구이면 「안을 나누기」
 * - 번호는 사람이 적은 그대로 종이에 나온다. 부품 번호는 온 모형의 것 그대로이고 원판 배치와 각재 자르기도 나누지 않는다
 * - 가구가 하나로 남고 빠진 것도 없으면 나누지 않은 것이다(units가 비었다). 셋 다 전과 같다
 * - 줄을 누르면 3D 보기에서 그 묶음을 강조한다
 */
import { type Apart, apartsOf, pace, runsOf, within } from './apartmesh';
import type { SkpDoc } from './doc';
import { h } from './dom';
import { fileText as F, joinMixed, mix, type Mixed, nameText } from './filetext';
import { fmtCount } from './format';
import { chunksOf, type Chunk, frontOf, inside, kindsOf, numbersOf, type Side, Shapes } from './furniture';
import { mixNodes, mixText, uiText } from './i18n';
import { moreBtn } from './more';
import { groupSection, hint } from './panel';
import { names } from './platetext';
import type { PlateList } from './protocol';
import { nodeName } from './tree';
import type { Lit } from './worksview';

/** 가구 하나. own: 든 부품(aparts의 차례). 든 것이 그대로면 같은 것을 돌려준다 */
export interface Unit {
  no: number;
  name: Mixed;
  own: readonly number[];
}
/** 똑같은 가구들. 첫째를 그린다 */
export type Kind = readonly [Unit, ...Unit[]];
/** 지금 화면에 보이는 그물과 구간(exportparts.ts visibleParts) */
export type Seen = ReadonlyMap<number, readonly { start: number; count: number }[] | null>;

/** 한 번에 그리는 줄의 수 */
const LINES = 60;
const SKIP = { 'data-i18n-skip': '' };

/** 종이와 화면에서 가구를 부르는 글: 「가구 2, 4 · 옷장 × 2」 */
export const kindName = (k: Kind): Mixed => joinMixed([mix`가구 ${F(k.map((u) => u.no).join(', '))}`, k.length > 1 ? [...k[0].name, ` × ${k.length}`] : k[0].name]);

/** 592차: 가구를 고르는 칸(치수 도면과 조립 그림). 나누지 않았으면 감춘다 */
export function unitOptions(el: HTMLSelectElement, units: readonly Unit[], now: Unit | null): void {
  const l: [string, string][] = [['', uiText('모두 함께')], ...units.map((u): [string, string] => [String(u.no), mixText(kindName([u]))])];
  // 같은 것이면 펴 놓은 목록을 건드리지 않는다
  if (l.length !== el.length || l.some(([v, s], i) => el.options[i]!.value !== v || el.options[i]!.text !== s)) el.replaceChildren(...l.map(([value, s]) => h('option', { value }, s)));
  el.value = now ? String(now.no) : '';
  el.closest<HTMLElement>('.unit-field')!.hidden = !units.length;
}

/** 가구 번호의 차례로, 어느 가구에도 들지 않은 것은 끝에 */
const sorted = (chunks: readonly Chunk[], no: readonly number[]): { chunks: Chunk[]; no: number[] } => {
  const at = [...chunks.keys()].sort((a, b) => (no[a]! || Infinity) - (no[b]! || Infinity) || a - b);
  return { chunks: at.map((k) => chunks[k]!), no: at.map((k) => no[k]!) };
};

export class FurnView {
  private list: PlateList | null = null;
  aparts: readonly Apart[] = [];
  private shapes!: Shapes;
  private chunks: Chunk[] = [];
  /** 묶음마다의 가구 번호. 0: 어느 가구에도 들지 않음 */
  private no: number[] = [];
  private home: { chunks: Chunk[]; no: number[] } | null = null;
  private units_: Unit[] = [];
  /** 사람이 정한 앞(가구 번호마다)과 셈한 앞 */
  private readonly sides = new Map<number, Side>();
  private readonly fronts = new WeakMap<Unit, Side>();
  private job: Promise<boolean> | null = null;
  private turn = 0;
  private busy = false;
  private failed = '';
  private bad = -1;
  private shown = LINES;
  private at = -1;
  private body: HTMLElement | null = null;
  private told = '';

  constructor(
    /** changed: 나눈 것이 달라졌다, show: 탭을 다시 그린다, light: 3D 보기에서 강조한다(null이면 푼다) */
    private readonly host: { changed(): void; show(): void; light(x: Lit | null): void },
    private readonly d: SkpDoc,
  ) {}

  set(list: PlateList | null): void {
    this.turn++;
    this.clear();
    this.list = list;
    this.aparts = [];
    [this.chunks, this.no, this.units_, this.home, this.job] = [[], [], [], null, null];
    this.sides.clear();
    [this.busy, this.failed, this.bad, this.shown] = [false, '', -1, LINES];
  }
  /** 나눈 가구들(번호의 차례). 나눌 것이 없으면 빈 목록 */
  get units(): readonly Unit[] {
    return this.units_;
  }
  /** 어느 가구에도 들지 않은 부품(판이 아닌 것은 빼고) */
  get rest(): number[] {
    return this.units_.length ? this.chunks.flatMap((c, k) => (this.no[k] ? [] : c.own)).filter((i) => this.aparts[i]!.row >= 0) : [];
  }
  /** 처음이면 나눈다. 그사이 목록이 바뀌었거나 나누지 못했으면 false(나누지 않은 것으로 쓴다) */
  ready(): Promise<boolean> {
    return (this.job ??= this.start());
  }
  private async start(): Promise<boolean> {
    const { list, turn } = this;
    if (!list) return false;
    try {
      const got = await pace(this.first(list), () => turn === this.turn);
      if (!got) return false;
      this.home = got;
      this.take(got.chunks, got.no);
      if (this.body?.isConnected) this.host.show();
      return true;
    } catch (e) {
      console.error(e);
      if (turn !== this.turn) return false;
      this.failed = '가구를 나누지 못했습니다.';
      this.tell();
      return false;
    }
  }
  private *first(list: PlateList): Generator<void, { chunks: Chunk[]; no: number[] }> {
    yield;
    this.aparts = apartsOf(this.d, list);
    this.shapes = new Shapes(this.d, this.aparts);
    yield;
    const chunks = chunksOf(this.aparts);
    return sorted(chunks, yield* numbersOf(chunks, this.shapes, list.rows));
  }
  private take(chunks: Chunk[], no: number[]): void {
    [this.chunks, this.no] = [chunks, no];
    const by = new Map<number, number[]>();
    no.forEach((n, k) => n && by.set(n, [...(by.get(n) ?? []), k]));
    const had = this.units_;
    const units = [...by].sort((a, b) => a[0] - b[0]).map(([n, ks]): Unit => {
      const own = ks.flatMap((k) => chunks[k]!.own).sort((a, b) => a - b);
      const same = had.find((u) => u.no === n && u.own.length === own.length && u.own.every((x, i) => x === own[i]));
      // 이름은 부품이 가장 많은 묶음의 것
      const main = chunks[ks.reduce((a, b) => (chunks[b]!.boards > chunks[a]!.boards ? b : a))]!;
      return same ?? { no: n, name: this.name(main), own };
    });
    this.units_ = units.length > 1 || (units.length && no.includes(0)) ? units : [];
    this.tell();
    this.host.changed();
  }
  private name(c: Chunk): Mixed {
    if (c.node >= 0) return [nameText(nodeName(this.d.tree!, c.node))];
    const { row } = this.aparts[c.own[0]!]!;
    return row < 0 ? ['판이 아닌 것'] : names(this.list!.rows[row]!);
  }

  // ───────────────────────── 쓰는 쪽에 ─────────────────────────

  /** 앞으로 볼 쪽. 사람이 정한 것이 먼저다 */
  *facing(u: Unit): Generator<void, Side> {
    const set = this.sides.get(u.no);
    if (set !== undefined) return set;
    let side = this.fronts.get(u);
    if (side === undefined) this.fronts.set(u, (side = yield* frontOf(u.own, this.shapes, this.list!.rows)));
    return side;
  }
  /** 이미 아는 앞 */
  sideOf(u: Unit): Side {
    return this.sides.get(u.no) ?? this.fronts.get(u) ?? 0;
  }
  face(u: Unit, side: Side): void {
    this.sides.set(u.no, side);
  }
  /** 똑같은 가구끼리. 지금 보이는 것으로 견주고, 사람이 앞을 달리 정한 것은 묶지 않는다. gone: 모두 숨긴 가구 */
  *kinds(units: readonly Unit[], seen: Seen, each: boolean): Generator<void, { kinds: Kind[]; gone: Unit[] }> {
    const { aparts, shapes } = this;
    const got = yield* kindsOf(units.map((u) => u.own), shapes, (i) => {
      const a = aparts[i]!;
      const from = a.from.flatMap(({ item, tris }) => {
        if (!seen.has(item)) return [];
        const some = seen.get(item);
        const left = some ? Uint32Array.from(within({ tris }, some).flatMap(({ start, count }) => [...tris.subarray(start, start + count)])) : tris;
        return left.length ? [{ item, tris: left }] : [];
      });
      return from.length ? shapes.body(i, { ...a, from }).tris : null;
    });
    const kinds: Kind[] = got.kinds.flatMap((l) => {
      const own = l.map((k) => units[k]!);
      if (each) return own.map((u): Kind => [u]);
      const by = new Map<Side | undefined, Unit[]>();
      for (const u of own) by.set(this.sides.get(u.no), [...(by.get(this.sides.get(u.no)) ?? []), u]);
      return [...by.values()] as unknown as Kind[];
    });
    return { kinds: kinds.sort((a, b) => a[0].no - b[0].no), gone: got.gone.map((k) => units[k]!) };
  }
  /** 부품들이 든 줄마다의 개수. picks: 앞 판과 견줘 고른 부품만(줄 → 몇째 것들) */
  count(own: readonly number[], picks: ReadonlyMap<number, readonly number[]> | null = null): Map<number, number> {
    const out = new Map<number, number>();
    for (const i of own) {
      const { row, nth } = this.aparts[i]!;
      if (row >= 0 && (!picks || picks.get(row)?.includes(nth))) out.set(row, (out.get(row) ?? 0) + 1);
    }
    return out;
  }

  // ───────────────────────── 강조 ─────────────────────────

  now(): Lit | null {
    const c = this.chunks[this.at];
    if (!c) return null;
    if (c.node >= 0) return { nodes: [c.node] };
    const { row, nth, from } = this.aparts[c.own[0]!]!;
    // 판이 아닌 것은 어느 줄의 것인지 적어 두지 않아 형상으로
    const r = this.list!.rows[row];
    if (!r) return { nodes: [], bits: [{ node: -1, tris: Uint32Array.from(from.flatMap(({ item, tris }) => runsOf(tris).flatMap((x) => [item, x.start, x.count]))) }] };
    return nth < r.nodes.length ? { nodes: [r.nodes[nth]!] } : { nodes: [], bits: [r.bits![nth - r.nodes.length]!] };
  }
  clear(): void {
    this.at = -1;
    this.mark();
  }
  private mark(): void {
    for (const b of this.body?.querySelectorAll<HTMLElement>('.furn-row') ?? []) b.setAttribute('aria-pressed', String(Number(b.dataset.chunk) === this.at));
  }

  // ───────────────────────── 탭 ─────────────────────────

  private number(k: number, no: number): void {
    const l = [...this.no];
    l[k] = no;
    this.take(this.chunks, l);
  }
  /** 묶음의 안을 저마다. 안에서 가구를 둘 이상 찾으면 그 번호로, 아니면 모두 그 묶음의 번호로 */
  private async open(k: number): Promise<void> {
    const { turn, chunks, no } = this;
    const own = inside(this.aparts, chunks[k]!);
    if (!own || this.busy) return;
    this.busy = true;
    this.tell();
    let got: number[] | undefined;
    try {
      got = await pace(numbersOf(own, this.shapes, this.list!.rows), () => turn === this.turn);
    } catch (e) {
      console.error(e);
      if (turn === this.turn) this.failed = '가구를 나누지 못했습니다.';
    }
    if (turn !== this.turn) return;
    this.busy = false;
    if (!got) return this.tell();
    const most = no.reduce((m, v) => Math.max(m, v), 0);
    // 첫째는 그 묶음의 번호를 잇고 나머지는 지금 가장 큰 번호 다음부터
    const next = (v: number): number => (v < 2 ? v && (no[k] || most + 1) : (no[k] ? most : most + 1) + v - 1);
    this.clear();
    const l = sorted(own, got.map(next));
    this.take([...chunks.slice(0, k), ...l.chunks, ...chunks.slice(k + 1)], [...no.slice(0, k), ...l.no, ...no.slice(k + 1)]);
    this.shown = Math.max(this.shown, k + own.length);
    this.host.show();
    this.body?.querySelector<HTMLElement>(`[data-furn="${k}"]`)?.focus({ preventScroll: true });
  }

  /** 상태만 다시 쓴다(칸의 초점은 그대로) */
  private tell(): void {
    const { body } = this;
    if (!body) return;
    const { units, rest, bad } = this;
    const failed = bad >= 0 ? '가구 번호는 1부터 9999까지 넣으세요. 비우면 어느 가구에도 넣지 않습니다.' : this.failed;
    const error = body.querySelector<HTMLElement>('.nest-error')!;
    error.hidden = !failed;
    if (error.textContent !== failed) error.textContent = failed;
    const said: Mixed[] = this.busy || !this.home && !this.failed ? [['가구를 나누는 중…']]
      : units.length ? [[`가구 ${fmtCount(units.length)}개로 나눔`], ...(rest.length ? [[`어느 가구에도 들지 않은 부품 ${fmtCount(rest.length)}개`]] : [])]
      : [[this.chunks.some((c) => c.node >= 0) ? '지금은 모두 가구 하나입니다. 나누려면 번호를 다르게 넣으세요.' : '그룹이나 구성 요소로 묶은 가구가 없어 나눌 것이 없습니다.']];
    const told = JSON.stringify(said.map(mixText));
    if (told !== this.told) body.querySelector('.furn-said')!.replaceChildren(...said.map((m) => h('p', { class: 'hint' }, ...mixNodes(m))));
    this.told = told;
    for (const x of body.querySelectorAll<HTMLInputElement | HTMLButtonElement>('.furn-no, .furn-open, .furn-home')) x.disabled = this.busy;
  }

  render(host: HTMLElement): void {
    if (!this.list) return;
    const ul = h('ul', { class: 'furn-list' });
    const add = (k: number): HTMLElement => {
      const c = this.chunks[k]!;
      const input = h('input', { type: 'text', inputmode: 'numeric', class: 'nest-input furn-no', 'data-furn': k, autocomplete: 'off', enterkeyhint: 'done', maxlength: 4, 'aria-label': '가구 번호' });
      input.value = this.no[k] ? String(this.no[k]) : '';
      input.addEventListener('change', () => {
        const s = input.value.normalize('NFKC').trim();
        const ok = /^(?:[1-9]\d{0,3})?$/.test(s);
        this.bad = ok ? -1 : k;
        for (const x of ul.querySelectorAll('[aria-invalid]')) ['aria-invalid', 'aria-describedby'].forEach((a) => x.removeAttribute(a));
        if (ok) {
          input.value = s;
          return this.number(k, Number(s));
        }
        input.setAttribute('aria-invalid', 'true');
        input.setAttribute('aria-describedby', 'furn-error');
        this.tell();
      });
      const b = h('button', { class: 'cmp-row furn-row', type: 'button', 'data-chunk': k, 'aria-pressed': String(this.at === k) }, h('span', { class: 'cmp-name', ...SKIP }, ...mixNodes(this.name(c))), c.node < 0 ? null : h('span', { class: 'count' }, `부품 ${fmtCount(c.boards)}개`));
      b.addEventListener('click', () => {
        this.at = this.at === k ? -1 : k;
        this.mark();
        this.host.light(this.now());
      });
      const open = inside(this.aparts, c) ? h('button', { class: 'mini-btn furn-open', type: 'button' }, '안을 나누기') : null;
      open?.addEventListener('click', () => void this.open(k));
      ul.append(h('li', { class: 'furn-line' }, input, b, open));
      return input;
    };
    const to = Math.min(this.shown, this.chunks.length);
    for (let k = 0; k < to; k++) add(k);
    const more = moreBtn(this.chunks.length, to, LINES, (from, end) => {
      this.shown = end;
      const first = add(from);
      for (let k = from + 1; k < end; k++) add(k);
      return first;
    });
    const home = h('button', { class: 'mini-btn furn-home', type: 'button' }, '처음 나눈 대로');
    home.addEventListener('click', () => {
      if (!this.home) return;
      this.clear();
      [this.bad, this.failed] = [-1, ''];
      this.sides.clear();
      this.take(this.home.chunks, this.home.no);
      this.host.show();
      this.body?.querySelector<HTMLElement>('.furn-home')?.focus({ preventScroll: true });
    });
    const some = this.chunks.some((c) => c.node >= 0);
    this.body = h(
      'div',
      { class: 'nest furn cmp-list' },
      hint('맨 위의 그룹이나 구성 요소 하나를 가구 하나로 봅니다. 온 모형을 감싼 것 하나뿐이면 그 안을 봅니다. 치수 도면, 조립 그림, 작업 묶음을 이 가구마다 낼 수 있습니다.'),
      h('div', { class: 'furn-said', role: 'status', ...SKIP }),
      h('p', { class: 'nest-error', id: 'furn-error', role: 'alert', hidden: true }),
      ...(some
        ? [
            hint('같은 번호를 넣으면 한 가구로 합치고, 비우면 어느 가구에도 넣지 않습니다. 줄을 누르면 3D 보기에서 강조합니다.'),
            ul,
            ...(more ? [more] : []),
            h('div', { class: 'file-acts' }, home),
            hint('다른 묶음 속에 든 서랍은 그 가구에 넣고, 부품 하나뿐인 묶음과 한 겹으로 짠 문짝은 따로 둡니다. 부품 번호, 원판 배치, 각재 자르기는 온 모형에서 하나 그대로입니다.'),
          ]
        : []),
    );
    host.append(groupSection('가구 나누기', this.body));
    this.told = '';
    this.tell();
  }
}
