/**
 * 592차: 가구가 여럿인 모형을 가구마다 나누는 셈(DOM 없음) — 치수 도면 · 조립 그림 · 작업 묶음이 쓴다(furnview.ts). 작업장은 장을 하나씩 만드는데 전에는 보이는 것 전부를 가구 하나로 보았다.
 *
 * - 모형의 묶음이 말하는 대로 나눈다: 맨 위의 그룹 · 구성 요소 하나가 가구 하나다. 부품이 든 묶음이 하나뿐이면(온 모형을 감싼 것) 그 안을 본다. 맞닿은 판을 짐작해 가르지 않는다
 * - 가구로 보지 않는 묶음: 부품이 하나뿐인 것, 한 겹으로 납작한 것(짜 맞춘 문짝 · 다리 틀), 다른 묶음의 마주 본 두 판 사이에 든 것(몸통 속의 서랍 — 그 가구의 부분이다)
 * - 그렇게 남은 묶음이 둘이 되지 않으면 나누지 않는다. 묶지 않은 판들이 몸통이고 그 안의 서랍만 묶은 모형도 여기 든다
 * - 어느 가구에도 들지 않은 것(여러 장에 걸친 상판, 따로 놓은 문)은 어느 가구의 것인지 짐작하지 않고 0번으로 둔다. 고치는 것은 사람이다
 * - 똑같은 가구: 부품마다의 꼭짓점이 세운 축으로 돌려 모두 포개지는 것(0.1 mm). 좌우 반대인 것은 포개지지 않는다
 * - 앞: 옆판과 뒤판으로 세 쪽이 막히고 한 쪽이 트였으면 트인 쪽, 네 쪽이 막혔으면 눈에 띄게 얇은 판의 맞은쪽이나 옆판의 끝까지 덮은 판(문짝)의 쪽. 알 수 없으면 3D 보기의 앞쪽이다
 *   605차: 뒤판이 문이나 옆판만큼 두꺼우면 걸레받이가 물러난 쪽, 판이 여럿으로 갈린 쪽(서랍 앞판, 두 짝 문)을 본다. 덧댄 판 하나가 문인지 뒤판인지는 몸통과의 틈, 바깥의 손잡이, 물러난 선반으로 가린다
 * - 셈의 양: 부품의 꼭짓점을 두세 번 훑는다. 묶음끼리는 상자가 겹치는 짝에서만 판을 본다
 */
import { type Apart, boxOf, pieceOf } from './apartmesh';
import type { SkpDoc } from './doc';
import type { PlateList } from './protocol';
import { type Body, turnOf } from './sizelay';
import { overlap } from '../convert/clash';
import { Weld } from '../convert/hide';
import { lotMark } from './neststore';
import { mmPerSceneUnit } from './units';

export type Doc = Pick<SkpDoc, 'scene' | 'tree'>;
type Rows = Pick<PlateList, 'rows'>['rows'];
/** 나눌 때의 가장 작은 것: 묶음 하나(node)나 묶음에 들지 않은 부품 하나(node −1) */
export interface Chunk {
  node: number;
  /** 이 묶음까지의 깊이(안을 나눌 때 그다음을 본다) */
  depth: number;
  /** 든 부품: apartsOf의 차례 */
  own: number[];
  /** 그 가운데 판과 각재의 수 */
  boards: number;
}
/** 앞으로 볼 쪽: 3D 보기의 앞에서 반시계로 몇 번(sizelay.ts Ask.side) */
export type Side = 0 | 1 | 2 | 3;

type Box = [number, number, number, number, number, number];
/** 가구로 볼 묶음의 가장 작은 두께: 든 판 가운데 가장 두꺼운 것의 몇 배 */
const FLAT = 2.5;
/** 마주 본 두 판 사이에 든 것으로 볼 틈(서랍 레일의 자리)과, 홈에 끼우거나 판의 끝까지 덮은 만큼(mm) */
const [NEAR, OVER] = [100, 3];
/** 뒤판으로 볼 두께: 다른 쪽을 막은 판의 몇 배보다 얇은가 */
const THIN = 0.75;
/** 덧댄 문짝이 몸통의 두 끝에서 물러난 틈의 합(mm) */
const COVER = 12;
/** 605차: 걸레받이로 볼 판: 높이가 가구의 몇 배까지, 앞에서 물러난 만큼(mm) */
const [LOW, BACKED] = [0.35, 15];
/** 틈이 있거나 물러났다고 볼 만큼(mm) */
const [SLIT, SHY] = [0.4, 3];

const empty = (): Box => [Infinity, Infinity, Infinity, -Infinity, -Infinity, -Infinity];
const grow = (a: Box, b: Box): Box => {
  for (let c = 0; c < 3; c++) {
    a[c] = Math.min(a[c]!, b[c]!);
    a[c + 3] = Math.max(a[c + 3]!, b[c + 3]!);
  }
  return a;
};
const hull = (l: readonly Box[]): Box => l.reduce(grow, empty());
const meets = (p: Box, q: Box): boolean => [0, 1, 2].every((a) => p[a]! <= q[a + 3]! && p[a + 3]! >= q[a]!);

/** 부품들의 모양: 첫 부품의 자리에서 잰 mm */
export class Shapes {
  private readonly base: readonly number[];
  private readonly boxes = new Map<string, Box>();
  constructor(
    private readonly d: Doc,
    readonly aparts: readonly Apart[],
  ) {
    this.base = aparts.length ? boxOf(d, aparts[0]!).min : [0, 0, 0];
  }
  /** a: 그 가운데 보이는 것만 남긴 것 */
  body(i: number, a: Apart = this.aparts[i]!): Body {
    return { row: a.row, tris: pieceOf(this.d, a, this.base).tris };
  }
  /** deg만큼 돌려 놓인 것을 바로 놓고 본 상자 */
  box(i: number, deg: number): Box {
    const key = `${i} ${deg.toFixed(6)}`;
    let b = this.boxes.get(key);
    if (!b) this.boxes.set(key, (b = boxAt(this.body(i).tris, deg)));
    return b;
  }
  /** 593차: 모형에 놓인 상자(mm)와, 부품들이 놓인 꼴의 지문(그 상자의 모서리에서 잰 부품마다의 상자. 옮겨도 같고 돌리거나 고치면 다르다) */
  placed(own: readonly number[]): { box: number[]; sum: string } {
    const l = own.map((i) => this.box(i, 0));
    const all = hull(l);
    const mm = mmPerSceneUnit(this.d.scene.units);
    // 0.05나 0.1에서 끝나는 치수가 좌표의 끝자리 때문에 갈리지 않게 조금 비켜 반올림한다
    const at = (v: number): number => Math.round(10 * v + 0.137);
    return { box: all.map((v, k) => Math.round(100 * (v + this.base[k % 3]! * mm)) / 100), sum: lotMark(l.map((b) => b.map((v, k) => at(v - all[k % 3]!))).sort((p, q) => p.reduce((d, v, k) => d || v - q[k]!, 0)).join(';')) };
  }
  /** 묶음의 판과 각재가 돌아 있는 각. 그런 것이 없으면 0 */
  tilt(own: readonly number[]): number {
    return turnOf(own.filter((i) => this.aparts[i]!.row >= 0).map((i) => this.body(i)));
  }
  /** 치수 도면이 그 가구를 바로 놓으려고 돌리는 각(sizelay.ts planOf는 판이 아닌 것까지 본다) */
  lean(own: readonly number[]): number {
    return turnOf(own.map((i) => this.body(i)));
  }
}
const spinOf = (deg: number): [c: number, s: number] => [Math.cos((deg * Math.PI) / 180), Math.sin((deg * Math.PI) / 180)];
function boxAt(t: Float64Array, deg: number): Box {
  const [c, s] = spinOf(deg);
  const b = empty();
  for (let k = 0; k < t.length; k += 3) {
    const p = [c * t[k]! + s * t[k + 1]!, c * t[k + 1]! - s * t[k]!, t[k + 2]!];
    for (let a = 0; a < 3; a++) {
      if (p[a]! < b[a]!) b[a] = p[a]!;
      if (p[a]! > b[a + 3]!) b[a + 3] = p[a]!;
    }
  }
  return b;
}

/** own의 부품들을 depth째 묶음마다 */
function split(aparts: readonly Apart[], own: readonly number[], depth: number): Chunk[] {
  const out: Chunk[] = [];
  const by = new Map<number, Chunk>();
  for (const i of own) {
    const { path, row } = aparts[i]!;
    const node = path[depth] ?? -1;
    let c = node < 0 ? undefined : by.get(node);
    if (!c) {
      out.push((c = { node, depth, own: [], boards: 0 }));
      if (node >= 0) by.set(node, c);
    }
    c.own.push(i);
    if (row >= 0) c.boards++;
  }
  return out;
}
/** 맨 위의 묶음과 묶지 않은 부품. 부품이 든 것이 하나뿐이면 그 안을 */
export function chunksOf(aparts: readonly Apart[]): Chunk[] {
  let l = split(aparts, [...aparts.keys()], 0);
  for (;;) {
    const held = l.filter((c) => c.boards);
    const [one] = held;
    if (held.length !== 1 || one!.node < 0) return l;
    l = l.flatMap((c) => (c === one ? split(aparts, c.own, c.depth + 1) : [c]));
  }
}
/** 묶음 하나의 안. 나눌 것이 없으면(안의 묶음이 없다) null */
export function inside(aparts: readonly Apart[], c: Chunk): Chunk[] | null {
  if (c.node < 0) return null;
  for (let depth = c.depth + 1; ; depth++) {
    const l = split(aparts, c.own, depth);
    if (l.length > 1) return l.some((x) => x.node >= 0) ? l : null;
    if (l[0]!.node < 0) return null;
  }
}

/** b가 boards의 마주 본 두 판 사이에 들었는가 */
function between(boards: readonly Box[], b: Box): boolean {
  return [0, 1, 2].some((a) => {
    const [mid, sides] = [(b[a]! + b[a + 3]!) / 2, [(a + 1) % 3, (a + 2) % 3]];
    // 두 판이 저마다 그것을 반 넘게 가려야 마주 본 것이다
    const own = boards.filter((p) => sides.every((c) => Math.min(p[c + 3]!, b[c + 3]!) - Math.max(p[c]!, b[c]!) >= 0.5 * (b[c + 3]! - b[c]!)));
    return own.some((p) => p[a + 3]! < mid && p[a]! <= b[a]! + OVER && b[a]! - p[a + 3]! <= NEAR) && own.some((p) => p[a]! > mid && p[a + 3]! >= b[a + 3]! - OVER && p[a]! - b[a + 3]! <= NEAR);
  });
}

/** 621차: 겹쳐 놓인 두 묶음(chunks의 차례)과, 서로 파고든 판의 짝의 수(FEW까지만 센다) */
export type Lap = readonly [a: number, b: number, pairs: number];
/** 이만큼 넘게 파고든 짝이(mm) 이만큼 있으면 겹쳐 놓인 것이다: 레일이나 덧댄 앞판을 조금 겹쳐 그린 것은 한두 자리다 */
const [DEEP, FEW] = [3, 3];
/**
 * 621차: 장으로 볼 묶음 가운데 판끼리 서로 파고든 두 묶음. 겹쳐 놓인 두 장은 하나가 다른 것의 두 판 사이에 든 서랍으로 보여 한 가구가 된다. 갈라놓지 않고 말만 한다: 몸통에 겹치게 그린 서랍도 있다
 * 일의 양: 상자가 겹치는 묶음의 짝마다 판의 짝. 파고든 짝이 FEW이면 그친다
 */
export function* lapsOf(chunks: readonly Chunk[], s: Shapes): Generator<void, Lap[]> {
  const l = chunks.flatMap((c, k) => { const own = c.node < 0 ? [] : c.own.filter((i) => s.aparts[i]!.row >= 0); return own.length < 3 ? [] : [{ k, own, box: hull(own.map((i) => s.box(i, 0))) }]; });
  yield;
  const deep = (p: Box, q: Box): boolean => [0, 1, 2].every((a) => Math.min(p[a + 3]!, q[a + 3]!) - Math.max(p[a]!, q[a]!) > DEEP);
  const out: Lap[] = [];
  l.sort((p, q) => p.box[0] - q.box[0]);
  for (const [n, x] of l.entries())
    for (let m = n + 1; m < l.length && l[m]!.box[0] < x.box[3]; m++) {
      const y = l[m]!;
      if (!deep(x.box, y.box)) continue;
      let pairs = 0;
      for (const i of x.own) {
        if (pairs >= FEW) break;
        const p = s.box(i, 0);
        if (!deep(p, y.box)) continue;
        for (const j of y.own) {
          if (pairs >= FEW || !deep(p, s.box(j, 0))) continue;
          if ((overlap(s.body(i).tris, s.body(j).tris)?.deep ?? 0) > DEEP) pairs++;
          yield;
        }
      }
      if (pairs >= FEW) out.push([Math.min(x.k, y.k), Math.max(x.k, y.k), pairs]);
    }
  return out.sort((p, q) => p[0] - q[0] || p[1] - q[1]);
}

/** 묶음마다의 가구 번호(1부터, 어느 가구에도 들지 않으면 0). 나눌 것이 없으면 모두 1 */
export function* numbersOf(chunks: readonly Chunk[], s: Shapes, rows: Rows): Generator<void, number[]> {
  const whole = chunks.map(() => 1);
  /** 가구일 수 있는 묶음: 부품이 둘 이상이고 납작하지 않다 */
  const solid: { k: number; deg: number; boards: Box[]; box: Box; size: number }[] = [];
  const thickOf = (i: number): number => rows[s.aparts[i]!.row]?.size[2] ?? 0;
  for (const [k, c] of chunks.entries()) {
    if (c.node < 0 || c.boards < 2) continue;
    const deg = s.tilt(c.own);
    yield;
    const boards = c.own.filter((i) => s.aparts[i]!.row >= 0);
    const all = boards.map((i) => s.box(i, deg));
    const box = hull(all);
    const d = [0, 1, 2].map((a) => box[a + 3]! - box[a]!);
    yield;
    if (Math.min(d[0]!, d[1]!, d[2]!) > FLAT * boards.reduce((m, i) => Math.max(m, thickOf(i)), 0)) solid.push({ k, deg, boards: all, box, size: d[0]! * d[1]! * d[2]! });
  }
  if (solid.length < 2) return whole;
  const boxIn = (k: number, deg: number): Box => hull(chunks[k]!.own.map((i) => s.box(i, deg)));
  /** 큰 묶음의 두 판 사이에 든 것은 그 묶음의 부분: 자리 → 든 묶음 */
  const held = new Map<number, number>();
  const sized = new Map(solid.map((x) => [x.k, x.size]));
  // 멀리 있는 것은 그 묶음의 각으로 다시 재지 않는다
  const world = chunks.map((_, k) => boxIn(k, 0));
  yield;
  for (const x of [...solid].sort((p, q) => p.size - q.size)) {
    for (const k of chunks.keys()) {
      if (k === x.k || held.has(k) || (sized.get(k) ?? 0) >= 0.95 * x.size || !meets(world[k]!, world[x.k]!)) continue;
      const b = boxIn(k, x.deg);
      if ([0, 1, 2].every((a) => (b[a]! + b[a + 3]!) / 2 > x.box[a]! && (b[a]! + b[a + 3]!) / 2 < x.box[a + 3]!) && between(x.boards, b)) held.set(k, x.k);
    }
    yield;
  }
  const tops = solid.filter((x) => !held.has(x.k));
  // 묶지 않은 판들 사이에 든 것은 그 판들이 몸통인 가구의 부분일 수 있다: 그것을 빼고 둘이 되지 않으면 나누지 않는다
  const loose = chunks.flatMap((c) => (c.node < 0 ? c.own : [])).filter((i) => s.aparts[i]!.row >= 0);
  const deg = s.tilt(loose.length ? loose : tops.flatMap((x) => chunks[x.k]!.own));
  yield;
  const bare = loose.map((i) => s.box(i, deg));
  const seat = new Map(tops.map((x) => [x.k, boxIn(x.k, deg)]));
  if (tops.filter((x) => !between(bare, seat.get(x.k)!)).length < 2) return whole;
  // 왼쪽에서 오른쪽으로, 같은 자리면 아래부터, 그다음 앞에서부터
  const at = (k: number): number[] => { const b = seat.get(k)!; return [Math.round(b[0] / 10), Math.round(b[2] / 10), b[1]]; };
  tops.sort((p, q) => { const [a, b] = [at(p.k), at(q.k)]; return a[0]! - b[0]! || a[1]! - b[1]! || a[2]! - b[2]!; });
  const no = new Map(tops.map((x, i) => [x.k, i + 1]));
  return chunks.map((_, k) => {
    let at = k;
    while (held.has(at)) at = held.get(at)!;
    return no.get(at) ?? 0;
  });
}

/** 그 가구의 앞. 트인 쪽이나 뒤판으로 알 수 없으면 3D 보기의 앞쪽(0) */
export function* frontOf(own: readonly number[], s: Shapes, rows: Rows): Generator<void, Side> {
  // 치수 도면이 그 가구를 바로 놓는 각과 같아야 한다
  const deg = s.lean(own);
  yield;
  const flat = own.filter((i) => rows[s.aparts[i]!.row] && !rows[s.aparts[i]!.row]!.bar);
  const all = hull(own.filter((i) => s.aparts[i]!.row >= 0).map((i) => s.box(i, deg)));
  yield;
  const size = [0, 1, 2].map((a) => all[a + 3]! - all[a]!);
  /** 앞 · 오른쪽 · 뒤 · 왼쪽 끝에 서서 그쪽을 막은 판들: 덮은 몫, 넓이로 고른 두께, 수, 옆으로 어디부터 어디까지 */
  const walls = [0, 1, 2, 3].map(() => ({ part: 0, thick: 0, n: 0, from: Infinity, to: -Infinity, own: [] as Box[] }));
  /** 누운 판(선반 · 밑판)과 선 판(낱낱의 쪽마다) */
  const [lying, standing]: [Box[], [Box[], Box[]]] = [[], [[], []]];
  for (const i of flat) {
    const b = s.box(i, deg);
    const d = [0, 1, 2].map((a) => b[a + 3]! - b[a]!);
    const thin = d[0]! < d[1]! ? 0 : 1;
    const thick = rows[s.aparts[i]!.row]!.size[2];
    if (d[2]! <= d[thin]! && Math.abs(d[2]! - thick) <= 0.5) lying.push(b);
    if (d[thin]! > d[2]! || Math.abs(d[thin]! - thick) > 0.5) continue;
    standing[(1 - thin) as 0 | 1].push(b);
    const mid = ((b[thin]! + b[thin + 3]!) / 2 - all[thin]!) / size[thin]!;
    if (mid > 0.25 && mid < 0.75) continue;
    walls[thin ? (mid < 0.5 ? 0 : 2) : mid < 0.5 ? 3 : 1]!.own.push(b);
  }
  yield;
  /** 그쪽 바깥에서 판의 바깥 면까지, inner: 안쪽 면까지 */
  const far = (k: number, b: Box, inner = false): number => { const [a, low] = [k & 1 ? 0 : 1, k === 0 || k === 3]; return low ? b[inner ? a + 3 : a]! - all[a]! : all[a + 3]! - b[inner ? a : a + 3]!; };
  const over = (p: Box, q: Box, a: number): number => Math.max(0, Math.min(p[a + 3]!, q[a + 3]!) - Math.max(p[a]!, q[a]!));
  for (const [k, w] of walls.entries()) {
    const side = k & 1;
    // 605차: 바깥의 판이 가린 것은 그쪽을 막은 판이 아니다: 뒤판 안쪽의 서랍 뒷판
    w.own = w.own.filter((b) => !w.own.some((p) => p !== b && far(k, p) < far(k, b) - 1 && over(p, b, side) * over(p, b, 2) > 0.5 * (b[side + 3]! - b[side]!) * (b[5] - b[2])));
    for (const b of w.own) {
      const part = ((b[side + 3]! - b[side]!) * (b[5] - b[2])) / (size[side]! * size[2]!);
      w.thick = (w.thick * w.part + (b[4 - side]! - b[1 - side]!) * part) / (w.part + part);
      w.part += part;
      w.n++;
      w.from = Math.min(w.from, b[side]!);
      w.to = Math.max(w.to, b[side + 3]!);
    }
  }
  const shut = walls.map((w) => w.part >= 0.6);
  const across = (k: number): Side => ((k + 2) % 4) as Side;
  const open = shut.flatMap((x, k) => (x ? [] : [k]));
  /** 다른 막힌 쪽보다 눈에 띄게 얇은 쪽 */
  const back = [0, 1, 2, 3].find((k) => shut[k] && walls.every((w, j) => j === k || !shut[j] || walls[k]!.thick <= THIN * w.thick));
  /** 옆판의 끝까지 덮었는가: 덧댄 문짝이나 덧댄 뒤판. 옆판 사이에 끼운 뒤판은 아니다 */
  // 615차: 선 판들이 두른 폭과 견준다. 전에는 옆으로 나온 상판까지 넣은 폭이라, 상판이 있는 장의 문짝을 끼운 뒤판으로 보고 앞뒤를 거꾸로 보았다
  const stand = hull([...standing[0], ...standing[1]]);
  const full = (k: number): boolean => walls[k]!.to - walls[k]!.from >= stand[(k & 1) + 3]! - stand[k & 1]! - COVER;
  /** 605차: 그런 쪽이 하나뿐이면 그쪽 */
  const only = (of: (k: Side) => boolean): Side | undefined => { const [k, ...more] = ([0, 1, 2, 3] as const).filter(of); return more.length ? undefined : k; };
  /** 걸레받이가 물러난 쪽: 바닥에 선 낮은 판이고, 그 위의 밑판이 그보다 나와 있다 */
  const toe = only((k) => standing[(k & 1) as 0 | 1].some((b) => b[2] - all[2] < SHY && b[5] - b[2] <= LOW * size[2]! && b[(k & 1) + 3]! - b[k & 1]! >= 0.5 * size[k & 1]! && lying.some((p) => Math.abs(p[2] - b[5]) < SHY && far(k, b) - far(k, p) >= BACKED && far(k, b) < far(across(k), b) && over(p, b, k & 1) > 0)));
  /** 막은 판의 바깥에 손잡이가 달린 쪽: 판이 아니고, 벽에 거는 막대처럼 길게 가로지르지 않는 것 */
  const rest = own.filter((i) => !flat.includes(i)).map((i) => s.box(i, deg));
  yield;
  const pulled = only((k) => rest.some((b) => b[(k & 1) + 3]! - b[k & 1]! < 0.6 * size[k & 1]! && walls[k]!.own.some((p) => far(k, b) < far(k, p) - SHY && over(b, p, 2) > 0 && over(b, p, k & 1) > 0)));
  /** 옆판 사이에 틈을 두고 든 쪽: 여닫거나 빼는 것이다. 뒤판은 꼭 끼운다 */
  const slack = only((k) => !full(k) && walls[k]!.own.some((b) => {
    const a = k & 1;
    const [low, high] = a ? [walls[0]!, walls[2]!] : [walls[3]!, walls[1]!];
    return low.own.some((p) => b[a]! - p[a + 3]! > SLIT && b[a]! - p[a + 3]! < COVER && over(p, b, 2) > 0) && high.own.some((p) => p[a]! - b[a + 3]! > SLIT && p[a]! - b[a + 3]! < COVER && over(p, b, 2) > 0);
  }));
  const sign = toe ?? pulled ?? slack;
  if (!open.length) {
    if (back !== undefined) return across(back);
    // 옆판 사이에 꼭 끼운 서랍 앞판들이나 두 짝 문: 한쪽만 여러 판으로 갈렸다
    return sign ?? only(full) ?? only((k) => walls[k]!.n > 1) ?? 0;
  }
  if (open.length === 1) {
    const [o] = open as [Side];
    const wall = across(o);
    if (back === wall) return o;
    if (sign === o || sign === wall) return sign;
    if (!full(wall)) return o;
    // 덧댄 판이 여럿이면 문짝이다. 하나면 두꺼운 뒤판일 수도 문일 수도 있다
    const [{ n, own: [panel] }] = [walls[wall]!];
    if (n > 1) return wall;
    // 605차: 몸통과 틈이 있으면 문이다
    const face = far(wall, panel!, true);
    // 615차: 옆판만 본다. 문 앞에 달린, 판처럼 납작한 손잡이까지 보아 틈이 없다고 했다
    const sides = [1, 3].flatMap((k) => walls[(wall + k) % 4]!.own.filter((b) => { const c = (wall + k) & 1; return (b[c + 3]! - b[c]!) * (b[5] - b[2]) >= 0.25 * size[c]! * size[2]!; }));
    if (sides.reduce((m, b) => Math.min(m, far(wall, b)), Infinity) - face > SLIT) return wall;
    // 선반은 여는 쪽에서 더 물러난다. 문보다 앞으로 나온 상판은 선반이 아니다(617차 검토 — 상판이 거꾸로 된 단서가 되어 앞뒤를 짐작으로 정했다)
    const shy = lying.filter((b) => far(wall, b) > face - SHY).map((b) => far(o, b) - (far(wall, b) - face));
    const [toWall, toOpen] = [shy.some((v) => v > SHY), shy.some((v) => v < -SHY)];
    if (toWall !== toOpen) return toWall ? o : wall;
    // 단서가 없으면 3D 보기의 앞쪽에 있는 쪽을
    return wall === 0 ? wall : o;
  }
  // 옆판뿐이면 옆판이 옆에 오게
  const pair = open.length === 2 && open[1]! - open[0]! === 2;
  if (pair && sign !== undefined && open.includes(sign)) return sign;
  return pair && open[0] === 1 ? 1 : 0;
}

/** 가구 하나의 꼭짓점: 줄마다, 바로 놓고 왼쪽 앞 아래를 0으로 */
interface Cloud {
  key: string;
  size: number[];
  points: Map<number, number[]>;
}
/** within: 그 부품의 지금 보이는 삼각형만 남긴다(없으면 null) */
function cloudOf(own: readonly number[], s: Shapes, within: (i: number) => Float64Array | null): Cloud | null {
  const bodies = own.flatMap((i) => { const tris = within(i); return tris?.length ? [{ row: s.aparts[i]!.row, tris }] : []; });
  if (!bodies.length) return null;
  const deg = turnOf(bodies.filter((b) => b.row >= 0));
  const [c, t] = spinOf(deg);
  const box = hull(bodies.map((b) => boxAt(b.tris, deg)));
  const points = new Map<number, number[]>();
  for (const { row, tris } of bodies) {
    let l = points.get(row);
    if (!l) points.set(row, (l = []));
    for (let k = 0; k < tris.length; k += 3) l.push(c * tris[k]! + t * tris[k + 1]! - box[0], c * tris[k + 1]! - t * tris[k]! - box[1], tris[k + 2]! - box[2]);
  }
  return { key: bodies.map((b) => b.row).sort((a, b) => a - b).join(), size: [box[3] - box[0], box[4] - box[1], box[5] - box[2]], points };
}
/** 두 점을 같은 것으로 볼 거리(mm). 부품의 줄을 묶는 것과 같다 */
const SAME = 0.1;
/** 세운 축으로 돌려 꼭짓점이 모두 포개지는가 */
function alike(a: Cloud, b: Cloud): boolean {
  if (a.key !== b.key || Math.abs(a.size[2]! - b.size[2]!) > SAME) return false;
  const [w, d] = b.size as [number, number];
  return [0, 1, 2, 3].some((turn) => {
    if (Math.abs(a.size[0]! - (turn & 1 ? d : w)) > SAME || Math.abs(a.size[1]! - (turn & 1 ? w : d)) > SAME) return false;
    return [...a.points].every(([row, l]) => {
      const weld = new Weld(SAME);
      for (let k = 0; k < l.length; k += 3) weld.id(l[k]!, l[k + 1]!, l[k + 2]!);
      const count = weld.at.length / 3;
      const seen = new Set<number>();
      const m = b.points.get(row)!;
      for (let k = 0; k < m.length; k += 3) {
        const [x, y] = [m[k]!, m[k + 1]!];
        const id = weld.id(...([[x, y], [d - y, x], [w - x, d - y], [y, w - x]][turn] as [number, number]), m[k + 2]!);
        if (id >= count) return false;
        seen.add(id);
      }
      return seen.size === count;
    });
  });
}
/** 똑같은 가구끼리(저마다 몇째 것인지). 보이는 것이 없는 가구는 빼고 gone에 적는다 */
export function* kindsOf(units: readonly (readonly number[])[], s: Shapes, within: (i: number) => Float64Array | null): Generator<void, { kinds: number[][]; gone: number[] }> {
  const [kinds, gone]: [number[][], number[]] = [[], []];
  const firsts: Cloud[] = [];
  for (const [k, own] of units.entries()) {
    const cloud = cloudOf(own, s, within);
    yield;
    if (!cloud) {
      gone.push(k);
      continue;
    }
    let at = -1;
    for (let j = 0; j < firsts.length && at < 0; j++) {
      if (firsts[j]!.key !== cloud.key) continue;
      if (alike(firsts[j]!, cloud)) at = j;
      yield;
    }
    if (at >= 0) kinds[at]!.push(k);
    else {
      firsts.push(cloud);
      kinds.push([k]);
    }
  }
  return { kinds, gone };
}
