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
 */
import { type Apart, eachPoint } from './apartmesh';
import { countedSize, type SkpDoc } from './doc';
import { nameOrder } from './format';
import { lotMark } from './neststore';
import { materialsOf } from './parts';
import type { PlateList, PlateRow } from './protocol';
import { childrenOf, nodeDefinition, nodeName } from './tree';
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

/** 목록의 판과 각재가 아닌 것들을 묶음마다 하나씩, 같은 것끼리 */
export function* goodsOf(d: Doc, list: Pick<PlateList, 'rows' | 'turns'>, aparts: readonly Apart[]): Generator<void, Goods> {
  const { tree: t, treeInfo: info } = d;
  const others = aparts.reduce((s, a) => s + (a.row < 0 ? 1 : 0), 0);
  if (!t || !info) return { kinds: [], loose: others };
  const mm = mmPerSceneUnit(d.scene.units);
  /** 묶음마다 그 안의 부품들, 판과 각재의 수, 바로 그린 것이 있나 */
  const held = new Map<number, number[]>();
  const boards = new Map<number, number>();
  const direct = new Set<number>();
  let loose = 0;
  for (const [i, a] of aparts.entries()) {
    const way = a.node < 0 ? a.path : [...a.path, a.node];
    if (!way.length && a.row < 0) loose++;
    if (way.length) direct.add(way.at(-1)!);
    for (const n of way) {
      const l = held.get(n);
      if (l) l.push(i);
      else held.set(n, [i]);
      if (a.row >= 0) boards.set(n, (boards.get(n) ?? 0) + 1);
    }
  }
  const all = aparts.length - others;
  yield;
  const sizeOf = (n: number): number[] => {
    const size = [0, 1, 2].map((c) => info.size[3 * n + c]!);
    // 안에 비스듬히 놓은 것이 있으면 어림이라 꼭짓점으로 다시 잰다
    return (countedSize(d as SkpDoc, info, n, size) ?? size).slice(0, 3).map((v) => Number((v * mm).toPrecision(7)));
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
    const [long, across] = sizeOf(n).sort((a, b) => b - a) as [number, number];
    if (long <= SMALL || (rows.some(sheet) && rows.every((r) => r.size[0] <= SMALL || sheet(r)))) return true;
    return across <= ACROSS && (rows.some((r) => r.size[0] <= LEG) || 'maybe');
  };
  const label = (n: number): string => t.names[n] || t.definitionNames[t.definition[n]!] || '';
  const whole = function* (n: number, kids: readonly number[]): Generator<void, boolean> {
    if (boards.has(n) && !small(n)) return false;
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
  const found: Good[] = [];
  const todo = childrenOf(t, -1).reverse();
  for (let n = todo.pop(); n !== undefined; n = todo.pop()) {
    const own = held.get(n);
    if (!own) continue;
    const kids = childrenOf(t, n).filter((k) => held.has(k));
    if (yield* whole(n, kids)) found.push({ node: n, flip: mirrored(list.turns, n), own });
    else {
      // 판도 든 묶음에 바로 그린 것은 무엇인지 부를 이름이 없다
      if (direct.has(n)) loose += own.filter((i) => { const a = aparts[i]!; return a.row < 0 && (a.node === n || (a.node < 0 && a.path.at(-1) === n)); }).length;
      for (const k of kids.reverse()) todo.push(k);
    }
    yield;
  }

  // 같은 것끼리
  const paint = t.runsDropped ? null : materialsOf(d as SkpDoc, t);
  interface Kind { size: number[]; area: number; items: Good[] }
  const kinds = new Map<string, Kind[]>();
  for (const x of found) {
    const n = x.node;
    const comp = t.kind[n] === 1;
    const [size, area] = [sizeOf(n), info.area[n]!];
    const key = JSON.stringify([comp ? t.definition[n] : ['', t.names[n], t.faces[n]], paint?.own[n] ?? 0]);
    let l = kinds.get(key);
    if (!l) kinds.set(key, (l = []));
    const same = l.find((k) => k.size.every((v, c) => Math.abs(v - size[c]!) <= SAME) && (comp || Math.abs(k.area - area) <= 1e-3 * area));
    if (same) same.items.push(x);
    else l.push({ size, area, items: [x] });
    yield;
  }
  const tally = (l: readonly string[]): string[] => {
    const by = new Map<string, number>();
    for (const s of l) by.set(s, (by.get(s) ?? 0) + 1);
    return [...by].sort((a, b) => b[1] - a[1] || nameOrder(a[0], b[0])).map(([s]) => s);
  };
  const out = [...kinds.values()].flat().map(({ size, items }): GoodKind => {
    const board = items.some((x) => boards.has(x.node)) && small(items[0]!.node) === 'maybe';
    const n = items[0]!.node;
    const comp = t.kind[n] === 1;
    const def = comp ? nodeDefinition(t, n) : '';
    const mats = paint ? paint.list(paint.own[n]!) : [];
    const inner = new Map<number, number>();
    for (const { own } of items) for (const i of own) if (aparts[i]!.row >= 0) inner.set(aparts[i]!.row, (inner.get(aparts[i]!.row) ?? 0) + 1);
    // 0.05에서 끝나는 치수가 끝자리 때문에 갈리지 않게 조금 비켜 반올림한다(furniture.ts placed와 같다)
    const key = lotMark(JSON.stringify([comp ? def : ['', t.names[n], t.faces[n]], size.map((v) => Math.round(10 * v + 0.137)), mats]));
    return { key, def, names: tally(items.flatMap((x) => (comp ? (t.names[x.node] || []) : nodeName(t, x.node)))), size, mats, items, board, boards: new Map([...inner].sort((a, b) => a[0] - b[0])) };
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
