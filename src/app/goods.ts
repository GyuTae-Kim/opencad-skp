/**
 * 596차: 판도 각재도 아닌 그룹과 구성 요소를 세는 셈(DOM 없음) — 경첩 · 손잡이 · 레일 · 다리처럼 사야 하는 철물의 목록(goodsview.ts)이 쓴다.
 *
 * 무엇이 철물인지는 파일에 없다. 이름으로 짐작하지 않고 판과 각재로 세지 않은 것을 모두 세며, 소품과 사람을 빼는 것은 사람이 한다. 어느 층에서 세는가:
 * - 판과 각재가 들지 않은 가장 바깥 묶음 하나가 하나다: 컵과 팔과 받침을 저마다 묶은 경첩도 하나로 산다
 * - 철물을 모아 두기만 한 묶음은 그 안을 센다: 제 면이 없고, 든 것들이 서로 떨어져 있다(NEAR). 경첩 넷을 「철물」로 묶어 두었으면 넷이다. 한 물건의 부분은 서로 닿는다. 같은 구성 요소만 모은 그룹은 맞닿았어도 그 수만큼이다
 * - 하나만 든 그룹은 감싼 것일 뿐이라 안의 것으로 부른다
 * - 판이나 각재로 읽히는 것이 들었어도 그것이 모두 나무 판이라기에 작거나 가늘거나 얇으면(SMALL · ROD · SHEET) 하나로 센다: 경첩의 컵과 팔과 받침, 봉 손잡이, 레일은 저마다 납작한 상자나 원판이라 판으로 읽힌다.
 *   그 판은 부품 목록에도 있으므로 몇 번인지 함께 적는다. 문짝과 손잡이를 묶은 것은 문짝이 크므로 손잡이만 센다
 * - 그렇게 작은데 낱개로 판이나 각재인 것(상자 하나로 그린 손잡이, 원판 하나인 발굽)과 가는 막대만 나란히 묶은 것은 나무 조각인지 철물인지 모양으로 알 수 없다. 따로 두고(board) 사람이 고른 것만 센다
 * - 묶지 않은 형상은 무엇인지 부를 이름이 없어 세지 않고 수만 준다
 *
 * 한 줄로 묶는 것: 정의와 크기와 칠한 재질이 같은 것. 이름을 달리 붙였어도 같은 정의면 같은 물건이고, 같은 정의라도 늘인 것은 다른 물건이다. 그룹은 고치면 저마다 다른 정의가 되므로 이름과 크기, 면의 수, 넓이로 본다.
 * 거울로 뒤집어 놓은 것은 같은 줄에 두고 수를 따로 센다(왼쪽 · 오른쪽 경첩).
 * 일의 양: 부품에 든 삼각형 × 묶음의 깊이
 *
 * 597차: 두 걸음으로 나눈다. 묶음마다의 크기와 처음에 하나로 셀지는 해석 워커가 목록과 함께 표로 짓고(goodsTable), 사람이 고른 것을 입혀 세는 것(goodsFrom)과 부품 목록에서 뺄 조각을 가리는 것(asideOf)은 그 표만 본다.
 * - 층: 묶음의 종류마다 「하나로」(shut)와 「안의 것마다」(open)를 고를 수 있다. 바깥 것부터 보아 처음 하나로 세는 묶음이 하나다
 * - 뺄 조각: 철물로 센 것에 든 판과 각재, 그리고 세지 않지만 소품이라 빼라고 고른 것(props). 그 밖에 끈 것은 나무 조각일 수 있어 부품 목록으로 돌아온다: 빠진 판은 조립할 때에야 드러나지만 더 나온 것은 목록에서 보인다
 */
import { type Apart, eachPoint } from './apartmesh';
import { countedSize, type SkpDoc } from './doc';
import { nameOrder } from './format';
import { lotMark } from './neststore';
import { materialsOf } from './parts';
import type { GoodsPicks, PlateGoods, PlateList, PlateRow } from './protocol';
import { childrenOf, nodeDefinition, nodeName, type TreeView } from './tree';
import { mmPerSceneUnit } from './units';

/** 한 물건의 부분으로 볼 틈(mm): 레일의 안팎이나 풀어 그린 경첩의 틈보다 넓고, 나란히 놓은 두 손잡이나 다보의 사이보다 좁다 */
const NEAR = 5;
/** 철물의 부분으로 볼 판과 각재(mm): 가장 긴 쪽, 가는 봉의 폭, 얇은 철판의 두께(폭은 SMALL까지. 더 넓으면 3 mm 뒤판일 수 있다) */
const [SMALL, ROD, SHEET] = [150, 25, 3];
/** 가는 막대만 묶은 것을 손잡이일 수 있다고 볼 묶음의 둘째로 긴 쪽과, 손잡이의 다리로 볼 길이(mm): 나무 막대를 이보다 짧게 켜서 붙이는 일은 드물다 */
const [ACROSS, LEG] = [60, 50];
/** 판과 각재가 이만큼 모두 든 묶음은 온 가구다(작은 상자) */
const BOX = 4;
/** 같은 크기로 볼 차이(mm) */
const SAME = 0.1;

/** 철물 하나 */
export interface Good {
  node: number;
  /** 거울로 뒤집어 놓았나 */
  flip: boolean;
  /** 든 부품(aparts의 차례) */
  own: readonly number[];
}
/** 같은 철물끼리 */
export interface GoodKind {
  /** 파일마다 기억하는 지문: 정의(그룹이면 이름)와 크기와 재질 */
  key: string;
  /** 구성 요소의 정의 이름(그룹이면 빈 글)과, 놓은 것마다의 이름(많은 것부터) */
  def: string;
  names: readonly string[];
  /** 묶음의 축으로 잰 가로 · 세로 · 높이(mm) */
  size: readonly number[];
  mats: readonly string[];
  items: readonly Good[];
  /** 부품 목록에도 있는 판과 각재: 줄 → 모두 몇 개 */
  boards: ReadonlyMap<number, number>;
  /** 나무 조각일 수도 있어 사람이 골라야 센다 */
  board: boolean;
  /** 597차: 든 판과 각재의 수(부품 목록에서 뺀 것까지) */
  wood: number;
  /** 597차: 안의 것마다 셀 수 있다, 사람이 하나로 묶었다 */
  inner: boolean;
  forced: boolean;
  /** 597차: 이것을 품은 바깥 묶음들(가까운 층부터). 이름이 같으면 크기가 달라도 한 줄이다 */
  ups: readonly { keys: readonly string[]; def: string; names: readonly string[] }[];
}
export interface Goods {
  kinds: GoodKind[];
  /** 묶지 않아 세지 않은 형상의 수 */
  loose: number;
}
type Doc = Pick<SkpDoc, 'scene' | 'tree' | 'treeInfo' | 'meshMaterial' | 'meshBackMaterial'>;
type Box = readonly [min: readonly number[], max: readonly number[]];

/** 상자들이 모두 이어져 있나. 한 축으로 늘어놓고 겹치는 것만 견준다 */
function joined(l: readonly Box[]): boolean {
  const order = [...l].sort((a, b) => a[0][0]! - b[0][0]!);
  const up = order.map((_, i) => i);
  const top = (i: number): number => { while (up[i] !== i) i = up[i] = up[up[i]!]!; return i; };
  let [left, open]: [number, number[]] = [l.length, []];
  for (const [i, b] of order.entries()) {
    open = open.filter((k) => order[k]![1][0]! + NEAR >= b[0][0]!);
    for (const k of open) {
      const a = order[k]!;
      if ([1, 2].some((c) => a[0][c]! > b[1][c]! + NEAR || b[0][c]! > a[1][c]! + NEAR) || top(k) === top(i)) continue;
      up[top(k)] = top(i);
      left--;
    }
    open.push(i);
  }
  return left < 2;
}

/** 597차: 부품이 든 묶음마다의 크기와 종류, 처음에 하나로 셀지. aparts는 목록의 것 모두(apartsOf의 차례) */
export function* goodsTable(d: Doc, list: Pick<PlateList, 'rows' | 'turns'>, aparts: readonly Apart[]): Generator<void, PlateGoods> {
  const { tree: t, treeInfo: info } = d;
  const pieces = new Int32Array(3 * aparts.length);
  aparts.forEach((a, i) => pieces.set([a.row, a.nth, -1], 3 * i));
  if (!t || !info) return { pieces, nodes: new Int32Array(0), kinds: [] };
  const mm = mmPerSceneUnit(d.scene.units);
  /** 묶음마다 그 안의 부품들, 판과 각재의 수, 바로 그린 것이 있나 */
  const held = new Map<number, number[]>();
  const boards = new Map<number, number>();
  const direct = new Set<number>();
  const wayOf = (a: Apart): number[] => (a.node < 0 ? a.path : [...a.path, a.node]);
  for (const [i, a] of aparts.entries()) {
    const way = wayOf(a);
    if (way.length) direct.add(way.at(-1)!);
    for (const n of way) {
      const l = held.get(n);
      if (l) l.push(i);
      else held.set(n, [i]);
      if (a.row >= 0) boards.set(n, (boards.get(n) ?? 0) + 1);
    }
  }
  const all = aparts.reduce((s, a) => s + (a.row < 0 ? 0 : 1), 0);
  yield;
  const sizes = new Map<number, number[]>();
  const sizeOf = (n: number): number[] => {
    let s = sizes.get(n);
    if (!s) {
      const size = [0, 1, 2].map((c) => info.size[3 * n + c]!);
      // 안에 비스듬히 놓은 것이 있으면 어림이라 꼭짓점으로 다시 잰다
      sizes.set(n, (s = (countedSize(d as SkpDoc, info, n, size) ?? size).slice(0, 3).map((v) => Number((v * mm).toPrecision(7)))));
    }
    return s;
  };
  /** 묶음 n의 축으로 잰 상자(놓인 방향을 모르면 모형의 축) */
  const boxIn = function* (n: number, own: readonly number[]): Generator<void, Box> {
    const axes = [0, 1, 2].map((c) => (list.turns ? [0, 1, 2].map((r) => list.turns![9 * n + 3 * c + r]! / 1000) : [0, 1, 2].map((r) => +(r === c))));
    const [min, max] = [[Infinity, Infinity, Infinity], [-Infinity, -Infinity, -Infinity]];
    for (const i of own) {
      eachPoint(d, aparts[i]!, (x, y, z) => {
        for (let c = 0; c < 3; c++) {
          const v = (axes[c]![0]! * x + axes[c]![1]! * y + axes[c]![2]! * z) * mm;
          if (v < min[c]!) min[c] = v;
          if (v > max[c]!) max[c] = v;
        }
      });
      yield;
    }
    return [min, max];
  };
  /** 판이나 각재가 든 묶음을 철물 하나로 볼까. 'maybe': 크기는 그렇지만 나무 조각일 수도 있다 */
  const small = (n: number): boolean | 'maybe' => {
    const own = held.get(n)!;
    if (all >= BOX && boards.get(n) === all) return false;
    const rows = own.flatMap((i) => list.rows[aparts[i]!.row] ?? []);
    const sheet = ({ size: [, w, t] }: PlateRow): boolean => t <= SHEET && w <= SMALL;
    if (!rows.every((r) => r.size[0] <= SMALL || r.size[1] <= ROD || sheet(r))) return false;
    if (own.length === 1) return 'maybe';
    // 판도 각재도 아닌 것이 함께 들었으면 나무만으로 짠 것이 아니다
    if (rows.length < own.length) return true;
    const [long, across] = [...sizeOf(n)].sort((a, b) => b - a) as [number, number];
    if (long <= SMALL || (rows.some(sheet) && rows.every((r) => r.size[0] <= SMALL || sheet(r)))) return true;
    return across <= ACROSS && (rows.some((r) => r.size[0] <= LEG) || 'maybe');
  };
  const label = (n: number): string => t.names[n] || t.definitionNames[t.definition[n]!] || '';
  const whole = function* (n: number, kids: readonly number[], fits: boolean): Generator<void, boolean> {
    if (!fits) return false;
    if (direct.has(n) || !kids.length) return true;
    const [kid] = kids as [number];
    // 하나만 든 그룹은 안의 것으로. 바깥에만 이름을 붙였으면 바깥 것이다
    if (kids.length === 1) return t.kind[n] === 1 || (t.kind[kid] !== 1 && !t.names[kid] && (!!t.names[n] || !label(kid)));
    // 같은 구성 요소만 모은 그룹은 맞닿게 놓았어도 그것의 수다
    if (t.kind[n] !== 1 && kids.every((k) => t.kind[k] === 1 && t.definition[k] === t.definition[kid])) return false;
    const boxes: Box[] = [];
    for (const k of kids) boxes.push(yield* boxIn(n, held.get(k)!));
    return joined(boxes);
  };
  // 바깥 것부터 차례로(부모가 늘 앞이다)
  const nodes: number[] = [];
  const at = new Map<number, number>();
  const paint = t.runsDropped ? null : materialsOf(d as SkpDoc, t);
  const kinds: { size: number[]; area: number; node: number; paint: number }[] = [];
  const same = new Map<string, number[]>();
  const todo = childrenOf(t, -1).reverse();
  for (let n = todo.pop(); n !== undefined; n = todo.pop()) {
    if (!held.has(n)) continue;
    const kids = childrenOf(t, n).filter((k) => held.has(k));
    const fits = boards.has(n) ? small(n) : true;
    const way = (yield* whole(n, kids, !!fits)) ? (fits === 'maybe' ? 2 : 1) : 0;
    // 같은 것끼리
    const comp = t.kind[n] === 1;
    const [size, area] = [sizeOf(n), info.area[n]!];
    const name = JSON.stringify([comp ? t.definition[n] : ['', t.names[n], t.faces[n]], paint?.own[n] ?? 0]);
    let l = same.get(name);
    if (!l) same.set(name, (l = []));
    let kind = l.find((k) => kinds[k]!.size.every((v, c) => Math.abs(v - size[c]!) <= SAME) && (comp || Math.abs(kinds[k]!.area - area) <= 1e-3 * area));
    if (kind === undefined) l.push((kind = kinds.push({ size, area, node: n, paint: paint?.own[n] ?? 0 }) - 1));
    at.set(n, nodes.length / 4);
    nodes.push(n, at.get(t.parent[n]!) ?? -1, kind, way);
    for (const k of kids.reverse()) todo.push(k);
    yield;
  }
  aparts.forEach((a, i) => (pieces[3 * i + 2] = at.get(wayOf(a).at(-1) ?? -1) ?? -1));
  return {
    pieces,
    nodes: Int32Array.from(nodes),
    kinds: kinds.map(({ size, node: n, paint: own }) => {
      const mats = paint ? [...paint.list(own)] : [];
      // 0.05에서 끝나는 치수가 끝자리 때문에 갈리지 않게 조금 비켜 반올림한다(furniture.ts placed와 같다)
      return { key: lotMark(JSON.stringify([t.kind[n] === 1 ? nodeDefinition(t, n) : ['', t.names[n], t.faces[n]], size.map((v) => Math.round(10 * v + 0.137)), mats])), size, mats };
    }),
  };
}

/** 597차: 표의 묶음마다, 그것이 들어 하나로 세는 묶음(없으면 −1) */
function unitsOf({ nodes, kinds }: PlateGoods, { open = [], shut = [] }: GoodsPicks): Int32Array {
  const [apart, whole] = [new Set(open), new Set(shut)];
  const out = new Int32Array(nodes.length / 4);
  for (let i = 0; i < out.length; i++) {
    const up = nodes[4 * i + 1]!;
    const { key } = kinds[nodes[4 * i + 2]!]!;
    out[i] = up >= 0 && out[up]! >= 0 ? out[up]! : whole.has(key) || (nodes[4 * i + 3] && !apart.has(key)) ? i : -1;
  }
  return out;
}
/** 597차: 나무 조각일 수도 있어 사람이 골라야 세는 종류들 */
const maybes = ({ nodes, kinds }: PlateGoods, units: Int32Array, { shut = [] }: GoodsPicks): Set<number> => {
  const whole = new Set(shut);
  return new Set([...units].flatMap((u, i) => (u === i && nodes[4 * i + 3] === 2 && !whole.has(kinds[nodes[4 * i + 2]!]!.key) ? [nodes[4 * i + 2]!] : [])));
};

/** 597차: 부품 목록에서 뺄 조각들. 부품마다(표의 pieces의 차례) 0 그대로, 1 철물로 센 것, 2 소품이라 빼라고 고른 것 */
export function asideOf(x: PlateGoods, p: GoodsPicks): Uint8Array {
  const out = new Uint8Array(x.pieces.length / 3);
  if (p.bare) return out;
  const units = unitsOf(x, p);
  const maybe = maybes(x, units, p);
  const [changed, props] = [new Set(p.goods), new Set(p.props)];
  for (let i = 0; i < out.length; i++) {
    const [row, , at] = x.pieces.subarray(3 * i, 3 * i + 3) as unknown as [number, number, number];
    const unit = at < 0 ? -1 : units[at]!;
    if (row < 0 || unit < 0) continue;
    const kind = x.nodes[4 * unit + 2]!;
    const { key } = x.kinds[kind]!;
    out[i] = maybe.has(kind) === changed.has(key) ? 1 : props.has(key) ? 2 : 0;
  }
  return out;
}

/** 597차: 그 노드의 종류의 지문. 부품이 들지 않은 것이면 null */
export function kindAt({ nodes, kinds }: PlateGoods, node: number): string | null {
  for (let i = 0; i < nodes.length; i += 4) if (nodes[i] === node) return kinds[nodes[i + 2]!]!.key;
  return null;
}

const push = <K,>(m: Map<K, number[]>, k: K, v: number): void => {
  const l = m.get(k);
  if (l) l.push(v);
  else m.set(k, [v]);
};
const tally = (l: readonly string[]): string[] => {
  const by = new Map<string, number>();
  for (const s of l) by.set(s, (by.get(s) ?? 0) + 1);
  return [...by].sort((a, b) => b[1] - a[1] || nameOrder(a[0], b[0])).map(([s]) => s);
};

/** 이름이 같은 바깥 묶음끼리: 폭이 다른 장마다 든 「경첩들」 */
function merged(l: GoodKind['ups']): GoodKind['ups'] {
  const by = new Map<string, GoodKind['ups'][number]>();
  for (const x of l) {
    const name = JSON.stringify([x.def, [...x.names].sort(nameOrder)]);
    const had = by.get(name);
    by.set(name, had ? { ...had, keys: [...had.keys, ...x.keys] } : x);
  }
  return [...by.values()];
}

/** 표에 고른 것을 입혀 센다. aparts: 표를 지은 때와 같은 차례이고, row는 지금 보이는 목록의 것(뺀 것은 −1) */
export function goodsFrom(t: TreeView | null, turns: PlateList['turns'], aparts: readonly Pick<Apart, 'row'>[], x: PlateGoods, picks: GoodsPicks = {}): Goods {
  const { pieces, nodes, kinds } = x;
  const units = unitsOf(x, picks);
  const maybe = maybes(x, units, picks);
  const forced = new Set(picks.shut);
  const own = new Map<number, number[]>();
  let loose = 0;
  for (let i = 0; i < aparts.length; i++) {
    const at = pieces[3 * i + 2]!;
    const unit = at < 0 ? -1 : units[at]!;
    // 하나로 세는 묶음에 들지 않은 것은 무엇인지 부를 이름이 없다
    if (unit < 0) loose += pieces[3 * i]! < 0 ? 1 : 0;
    else push(own, unit, i);
  }
  if (!t) return { kinds: [], loose };
  const by = new Map<number, number[]>();
  const kids = new Map<number, number>();
  const direct = new Set<number>();
  for (let i = 0; i < units.length; i++) {
    if (units[i] === i) push(by, nodes[4 * i + 2]!, i);
    kids.set(nodes[4 * i + 1]!, (kids.get(nodes[4 * i + 1]!) ?? 0) + 1);
  }
  /** 묶음마다 든 부품의 수: 모두 든 것은 온 모형을 감싼 것이라 하나로 묶을 층이 아니다 */
  const held = new Int32Array(units.length);
  for (let i = 2; i < pieces.length; i += 3) {
    direct.add(pieces[i]!);
    for (let k = pieces[i]!; k >= 0; k = nodes[4 * k + 1]!) held[k]!++;
  }
  const nodeOf = (i: number): number => nodes[4 * i]!;
  const named = (l: readonly number[]): { def: string; names: string[] } => {
    const comp = t.kind[nodeOf(l[0]!)] === 1;
    return { def: comp ? nodeDefinition(t, nodeOf(l[0]!)) : '', names: tally(l.flatMap((i) => (comp ? (t.names[nodeOf(i)] || []) : nodeName(t, nodeOf(i))))) };
  };
  const out = [...by].map(([kind, l]): GoodKind => {
    const { key, size, mats } = kinds[kind]!;
    const items = l.map((i): Good => ({ node: nodeOf(i), flip: mirrored(turns, nodeOf(i)), own: own.get(i) ?? [] }));
    const inner = new Map<number, number>();
    let wood = 0;
    for (const { own: parts } of items) for (const i of parts) {
      if (pieces[3 * i]! >= 0) wood++;
      if (aparts[i]!.row >= 0) inner.set(aparts[i]!.row, (inner.get(aparts[i]!.row) ?? 0) + 1);
    }
    /** 바깥 묶음들: 가까운 층부터 */
    const ups = new Map<number, { far: number; l: Set<number> }>();
    for (const i of l) for (let [up, far] = [nodes[4 * i + 1]!, 1]; up >= 0 && held[up]! < aparts.length; [up, far] = [nodes[4 * up + 1]!, far + 1]) {
      const had = ups.get(nodes[4 * up + 2]!);
      if (!had) ups.set(nodes[4 * up + 2]!, { far, l: new Set([up]) });
      else had.l.add(up);
    }
    return {
      key, size, mats, items, wood, ...named(l), board: maybe.has(kind), boards: new Map([...inner].sort((a, b) => a[0] - b[0])),
      inner: l.some((i) => (kids.get(i) ?? 0) > (direct.has(i) ? 0 : 1)), forced: forced.has(key),
      ups: merged([...ups].sort((a, b) => a[1].far - b[1].far).map(([k, up]) => ({ keys: [kinds[k]!.key], ...named([...up.l]) }))),
    };
  });
  const title = (k: GoodKind): string => k.def || k.names[0]!;
  out.sort((a, b) => +a.board - +b.board || b.items.length - a.items.length || nameOrder(title(a), title(b)) || b.size.reduce((s, v) => s * v, 1) - a.size.reduce((s, v) => s * v, 1));
  return { kinds: out, loose };
}

/** 놓인 세 축이 왼손 차례인가 */
function mirrored(turns: PlateList['turns'], n: number): boolean {
  if (!turns) return false;
  const [a, b, c] = [0, 1, 2].map((k) => turns.subarray(9 * n + 3 * k, 9 * n + 3 * k + 3)) as [Int16Array, Int16Array, Int16Array];
  return a[0]! * (b[1]! * c[2]! - b[2]! * c[1]!) - a[1]! * (b[0]! * c[2]! - b[2]! * c[0]!) + a[2]! * (b[0]! * c[1]! - b[1]! * c[0]!) < 0;
}
