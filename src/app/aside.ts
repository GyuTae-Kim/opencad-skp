/**
 * 597차: 철물의 조각을 부품 목록에서 뺀다(순수 셈, DOM 없음) — 경첩의 컵과 팔과 받침, 봉 손잡이, 레일은 저마다 납작한 상자나 원판이라 판으로 읽혀, 자를 판의 목록과 이름표와 원판 배치에 나왔다.
 * 무엇을 뺄지는 goods.ts(asideOf)가 말하고, 화면의 목록(platesview.ts)과 워커의 두 판 견주기(convert/platesjob.ts)가 같은 셈으로 뺀다: 견준 줄이 화면의 목록의 줄을 가리킨다.
 *
 * - 빠진 것은 판이 아닌 것(PlateList.other의 goods)이 된다. 번호를 적는 데는 모두 목록의 줄을 보므로 함께 빠지고, 형상은 남아 조립 그림과 치수 도면에는 그대로 그려진다
 * - 남은 줄은 차례도 셈도 그대로다: 철물 없이 지은 모형의 목록과 같다. 문에 판 경첩 자리와 판끼리 맞닿는 자리는 남고, 철물과 맞닿은 자리는 가리킬 번호가 없어 빠진다
 * - 철물만 붙어 있던 옆면 구멍은 붙은 판이 없는 구멍이 된다(PlateGoods.mouths)
 * - 한 줄에 철물의 조각과 낱개의 나무가 함께 들었으면(같은 크기) 그 줄의 개수만 준다
 * - 일의 양: 목록의 크기
 */
import type { PartPrints, PlateGoods, PlateLone, PlateList, PlateLoop, PlatePiece, PlateRow } from './protocol';
import { nodeTag, type TreeView } from './tree';

/** 빼고 남은 목록과, 처음 목록과의 이음 */
export interface Cut {
  list: PlateList;
  shapes: readonly (readonly PlateLoop[])[];
  prints: PartPrints | undefined;
  /** 처음 목록과 그 지문들 */
  full: PlateList;
  whole: PartPrints | undefined;
  /** 남은 줄마다 처음의 몇째 줄이고, 처음의 줄마다 남은 몇째 줄인가(모두 뺐으면 −1) */
  from: readonly number[];
  to: readonly number[];
  /** 처음 목록의 부품의 지금 자리. 뺐으면 null */
  seat(row: number, nth: number): PlatePiece | null;
  /** 뺀 부품들: 철물로 센 것과 소품이라 뺀 것의 종 수와 개수 */
  goods: readonly [kinds: number, count: number];
  props: readonly [kinds: number, count: number];
  /** 뺀 것들의 자리(처음 목록의 줄 · 몇째를 이어서) */
  out: number[];
}

/** 많은 차례로 한 번씩(convert/plates.ts와 같다) */
function tally(l: readonly string[]): string[] {
  const n = new Map<string, number>();
  for (const s of l) n.set(s, (n.get(s) ?? 0) + 1);
  return [...n].sort((a, b) => b[1] - a[1]).map(([s]) => s);
}
/** 줄에서 남길 것만. keep: 그 줄의 몇째 것들 */
function rowOf({ no: _no, twinNo: _twin, who, bits: all = [], ...r }: PlateRow, keep: readonly number[], t: TreeView | null, frames?: readonly number[][]): PlateRow {
  void [_no, _twin];
  if (keep.length === r.count) return { ...r, ...(who ? { who } : {}), ...(all.length ? { bits: all } : {}) };
  const nodes = keep.flatMap((k) => r.nodes[k] ?? []);
  const bits = keep.flatMap((k) => all[k - r.nodes.length] ?? []);
  const called = who && keep.map((k) => r.names[who[k]!]!);
  const names = called ? tally(called) : r.names;
  const tags = t ? tally([...nodes, ...bits.map((b) => b.node)].flatMap((n) => (n < 0 ? [] : [nodeTag(t, n)]))) : r.tags;
  const frame = frames?.[keep[0]!] ?? r.frame;
  return { ...r, names, ...(names.length > 1 ? { who: called!.map((s) => names.indexOf(s)) } : {}), count: keep.length, tags, nodes, ...(bits.length ? { bits } : {}), ...(frame ? { frame } : {}) };
}

/** 목록에서 뺀다. out: 처음 목록의 부품들의 자리와 까닭(1 철물, 2 소품). 뺄 것이 없으면 null */
export function cutList(full: PlateList, out: readonly { row: number; nth: number; why: number }[], more: { shapes?: readonly (readonly PlateLoop[])[]; prints?: PartPrints | undefined; goods?: PlateGoods | undefined; tree?: TreeView | null } = {}): Cut | null {
  if (!out.length) return null;
  const { shapes = [], prints, goods, tree = null } = more;
  const gone = new Map<number, Set<number>>();
  for (const { row, nth } of out) gone.set(row, (gone.get(row) ?? new Set()).add(nth));
  const [from, to]: [number[], number[]] = [[], []];
  /** 줄어든 줄마다 남긴 것이 처음의 몇째였나 */
  const kept = full.rows.map((r, row) => {
    const less = gone.get(row);
    const keep = Array.from({ length: r.count }, (_, k) => k).filter((k) => !less?.has(k));
    to.push(keep.length ? from.push(row) - 1 : -1);
    return keep;
  });
  const places = kept.map((l) => new Map(l.map((k, i) => [k, i])));
  const seat = (row: number, nth: number): PlatePiece | null => {
    const now = places[row]?.get(nth);
    return now === undefined ? null : [to[row]!, now];
  };
  const rows = from.map((row): PlateRow => {
    const { twin, ...r } = rowOf(full.rows[row]!, kept[row]!, tree, goods?.frames?.get(row));
    return { ...r, ...(twin !== undefined && to[twin]! >= 0 ? { twin: to[twin]! } : {}) };
  });
  const joins = full.joins?.flatMap((x) => { const [a, b] = [seat(...x.a), seat(...x.b)]; return a && b ? [{ ...x, a, b }] : []; });
  // 뺀 것만 붙어 있던 구멍까지 처음의 차례대로
  const mouths = new Map(goods?.mouths?.map((x) => [x.a.join(), x]));
  const lone = [...(full.lone ?? []).filter((x) => !mouths.has(x.a.join())), ...mouths.values()].sort((x, y) => x.a[0] - y.a[0] || x.a[1] - y.a[1]).flatMap((x): PlateLone[] => {
    const a = seat(...x.a);
    const holes = x.holes.flatMap((h) => { const { by = [], ...hole } = h as typeof h & { by?: PlatePiece[] }; return by.every((p) => !seat(...p)) ? [hole] : []; });
    return a && holes.length ? [{ a, holes }] : [];
  });
  const sum = (why: number): [number, number] => { const l = out.filter((x) => x.why === why); return [new Set(l.map((x) => x.row)).size, l.length]; };
  const spots = out.map(({ row, nth }) => { const { nodes, bits = [] } = full.rows[row]!; return nth < nodes.length ? nodes[nth]! : bits[nth - nodes.length]!; });
  const bits = spots.flatMap((x) => (typeof x === 'number' ? [] : [x]));
  const { joins: _j, lone: _l, ...rest } = full;
  void [_j, _l];
  const rounds = (k: number): number => from.reduce((s, row) => s + goods!.rounds![2 * row + k]!, 0);
  return {
    list: {
      ...rest,
      rows,
      ...(joins?.length ? { joins } : {}),
      ...(lone.length ? { lone } : {}),
      other: [{ why: 'goods', count: out.length, nodes: spots.flatMap((x) => (typeof x === 'number' ? [x] : [])), ...(bits.length ? { bits } : {}) }, ...full.other],
      ...(goods?.rounds ? { rough: rounds(0), guessed: rounds(1) } : {}),
    },
    shapes: from.flatMap((row) => (shapes[row] ? [shapes[row]] : [])),
    prints: prints && { ...prints, rows: from.map((row) => prints.rows[row]!) },
    full,
    whole: prints,
    from,
    to,
    seat,
    goods: sum(1),
    props: sum(2),
    out: out.flatMap(({ row, nth }) => [row, nth]),
  };
}

/** 표의 부품마다의 까닭(goods.ts asideOf)을 자리로 */
export const spotsOf = ({ pieces }: PlateGoods, why: Uint8Array): { row: number; nth: number; why: number }[] => [...why].flatMap((w, i) => (w ? [{ row: pieces[3 * i]!, nth: pieces[3 * i + 1]!, why: w }] : []));
