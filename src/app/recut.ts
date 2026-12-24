/**
 * 578차: 앞 판과 견준 뒤 「다시 자를 부품만」 — 두 판 견주기(versusview.ts)의 줄에서 새로 잘라야 하는 부품을 골라 원판에 앉히고(nestview.ts) 이름표를 만든다(labelview.ts).
 *
 * - 처음에 고른 것: 다시 자를 부품(지금 개수 모두), 새로 생긴 부품, 개수가 늘어난 부품은 늘어난 만큼. 늘어난 만큼은 구멍·홈이나 옆면 재질도 다른 부품에서도 센다
 * - 처음에는 고르지 않고 개수만 보이는 것: 있던 구멍·홈이 없어지거나 달라진 부품(메워 쓸지 새로 자를지는 사람이 정한다), 옆면 재질만 다른 부품, 짝을 정하지 못한 부품. 더 뚫기만 하면 되는 부품은 넣지 않는다
 * - 없어지거나 줄어든 부품은 남는 토막으로 치지 않는다. 이미 있던 판을 다른 부품으로 다시 자르는 것도 셈하지 않는다
 * - 번호와 「몇째」는 지금 모형의 부품 목록 그대로다: 줄은 빼지 않고 개수만 0으로 두고, 고른 부품이 그 줄의 몇째인지를 함께 넘긴다. 어느 것이 늘어난 것인지 알 수 없으면 같은 부품이라 뒤 번호부터 쓴다
 */
import { fmtCount } from './format';
import { h } from './dom';
import { groupSection, hint } from './panel';
import type { PlateBit, PlateRow, VersusItem, VersusPart } from './protocol';

export type RecutKind = 'cut' | 'new' | 'more' | 'drill' | 'edge' | 'unsure';
/** 줄 → 그 줄의 몇째 것들인지(0부터, 앉힐 개수는 그 길이) */
export type Picks = ReadonlyMap<number, readonly number[]>;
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
/** 고른 갈래의 부품들. rows: 지금 모형의 부품 목록 */
export function recutPicks(items: readonly VersusItem[], rows: readonly Pick<PlateRow, 'nodes' | 'bits' | 'count'>[], kinds: ReadonlySet<RecutKind>): Picks {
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
        for (let i = l.length - 1; i >= 0 && need; i--) if (!set.has(l[i]!)) (set.add(l[i]!), need--);
      };
      pick(from);
      // 늘어난 것의 자리가 구멍이 다른 것과 겹치면 줄의 다른 것으로
      if (need) pick(nths({ row: part.row, n }));
    }
  return new Map([...taken].sort((a, b) => a[0] - b[0]).map(([row, set]) => [row, [...set].sort((a, b) => a - b)]));
}

const NAMES: Record<RecutKind, string> = { cut: '다시 자를 부품', new: '새로 생긴 부품', more: '개수가 늘어난 만큼', drill: '있던 구멍·홈이 없어지거나 달라진 부품', edge: '옆면 재질만 다른 부품', unsure: '짝을 정하지 못한 부품' };

/** 고르는 칸(두 판 견주기의 구역에)과, 지금 고른 것 */
export class RecutView {
  /** 고른 부품만 쓰는 중인가 */
  private on = false;
  private kinds = new Set<RecutKind>(FIRST);
  private items: readonly VersusItem[] = [];
  private rows: readonly PlateRow[] = [];
  private made: Picks | null = null;
  private body: HTMLElement | null = null;

  constructor(
    /** 탭을 다시 그린다 */
    private readonly show: () => void,
    /** 「원판에 앉히기」를 펴고 그리로 간다 */
    private readonly nest: () => void,
  ) {}

  /** 견준 것이 바뀌었거나 닫았다: 모든 부품으로 되돌린다 */
  set(items: readonly VersusItem[], rows: readonly PlateRow[]): void {
    [this.items, this.rows, this.on, this.made] = [items, rows, false, null];
    this.kinds = new Set(FIRST);
  }
  /** 583차: 줄의 갈래만 바뀌었다(「그 변 모두」로 정함). 고른 것은 두고, 고른 부품이 그대로면 같은 것을 돌려주게 한다 */
  swap(items: readonly VersusItem[]): void {
    if (items === this.items) return;
    this.items = items;
    const had = this.made;
    this.made = null;
    if (!this.on || !had) return;
    const now = recutPicks(items, this.rows, this.kinds);
    this.made = now.size === had.size && [...now].every(([row, l]) => had.get(row)?.join() === l.join()) ? had : now;
  }
  /** 앉히고 이름표를 만들 부품들. null이면 모든 부품. 고른 것이 같으면 같은 것을 돌려준다 */
  picks(): Picks | null {
    return this.on ? (this.made ??= recutPicks(this.items, this.rows, this.kinds)) : null;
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
    return [hint(`앞 판과 견줘 고른 부품 ${fmtCount(n)}개만 씁니다. 번호는 「부품」 목록의 번호 그대로입니다.`), h('div', { class: 'file-acts' }, this.all())];
  }

  render(body: HTMLElement): void {
    const sums = recutSums(this.items);
    if (!sums.size) return;
    const list = KINDS.filter((k) => sums.has(k));
    const go = h('button', { class: 'mini-btn recut-go', type: 'button', disabled: !list.some((k) => this.kinds.has(k)) }, '고른 부품만 원판에 앉히기');
    go.addEventListener('click', () => {
      this.on = true;
      this.nest();
    });
    this.body = h(
      'div',
      { class: 'recut' },
      hint('앞 판을 이미 만들었으면, 새로 잘라야 하는 부품만 원판에 앉히고 이름표를 인쇄할 수 있습니다. 없어지거나 줄어든 부품은 남는 토막으로 치지 않습니다.'),
      ...list.map((kind) => {
        const x = h('input', { type: 'checkbox', 'data-recut': kind });
        x.checked = this.kinds.has(kind);
        x.addEventListener('change', () => {
          if (x.checked) this.kinds.add(kind);
          else this.kinds.delete(kind);
          this.made = null;
          this.show();
          this.body?.querySelector<HTMLElement>(`[data-recut="${kind}"]`)?.focus({ preventScroll: true });
        });
        return h('label', { class: 'prow opt' }, x, h('span', { class: 'name' }, NAMES[kind]), h('span', { class: 'count' }, `${fmtCount(sums.get(kind)!)}개`));
      }),
      ...(list.some((k) => !FIRST.includes(k)) ? [hint('처음에 고르지 않은 것은 그대로 쓰거나 메워 쓸 수 있는지 보고 정하세요.')] : []),
      h('div', { class: 'file-acts' }, this.on ? this.all() : go),
    );
    body.append(groupSection('다시 자를 부품만 앉히기', this.body));
  }
}
