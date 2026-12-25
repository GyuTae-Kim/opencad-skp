/**
 * 571차: 맞닿는 판과 구멍 맞춤 — 판 부품이 놓인 자리마다 어느 판이 어느 판에 어떻게 붙는지와, 붙는 자리의 구멍이 서로 맞는지를 찾는다(순수 셈, DOM 없음). platesjob.ts가 목록을 만든 뒤 부른다.
 *
 * - 붙음: 두 판의 평평한 면이 서로 마주 보고 MATE_MM(0.2 mm) 안에서 한 평면에 놓이고, 겹친 자리의 폭이 PAD_MM(1 mm) 이상인 것. 그보다 좁으면 모서리만 스친 것이라 적지 않는다.
 *   NEAR_MM(1 mm)까지 떨어진 것은 얼마나 떨어졌는지와 함께, 파고든 것은 얇은 판의 두께까지 얼마나 파고들었는지와 함께 적는다. 파고든 것은 겹친 데의 속이 정말 두 판의 살인지 본다
 *   (손가락 장부처럼 엇갈려 끼운 판의 마주 보는 면은 파고든 것이 아니다). 다른 판을 아주 뚫고 지나가는 판은 마주 보는 면이 없어 적지 않는다.
 * - 꼴: 마주 본 두 면이 저마다 넓은 면 · 옆면 · 홈이나 구멍의 바닥과 벽 · 비스듬한 면 가운데 무엇인지로 정한다. 두 판이 여러 면으로 붙으면(홈의 바닥과 두 벽) 가장 넓은 자리의 크기를 적는다.
 * - 구멍: 자리와 지름은 plates.ts · bores.ts · slots.ts가 이미 셈한 것을 놓인 자세로 옮겨 쓴다. 둥근 구멍과 두 끝이 둥근 홈(도미노)만 보고, 폭이 MOUTH_MM(50 mm)를 넘는 것은 이음 구멍으로 보지 않는다.
 *   573차: 입구가 접시 자리로 벌어진 구멍은 곧은 데의 지름으로 견주고, 붙는 쪽의 입구가 벌어졌으면 그 지름을 함께 적는다. 끝이 뾰족한 구멍의 깊이는 곧은 데까지다. V홈·주먹장 홈·T홈의 속은 단면 그대로 살에서 뺀다.
 *   붙는 자리에 입구의 가운데가 든 구멍마다 상대 판에서 가장 가까운 구멍을 짝으로 삼는다(APART_MM 10 mm까지, 가까운 것부터 하나씩). 상대의 구멍은 붙는 자리 밖에 있어도 된다 — 어긋나서 나간 것일 수 있다.
 *   MATE_MM 안이면 같은 자리다. 뜻이 하나로 정해지지 않는 것(크기가 다름, 어긋남, 한쪽만)은 맞다고 하지 않는다.
 * - 장부와 구멍의 맞춤은 tenons.ts가 셈한다(573차 · 578차). 장부가 난 판이 「끼운 판」이다. 둥근 홈에 장부가 들었으면 그 홈은 짝이 없는 구멍이 아니다.
 *   어깨 없이 두 끝이 저마다 막힌 자리에 든 조각(도미노, 두 옆판 사이의 선반)은 두 자리를 더한 깊이의 여유도 셈한다 — 한쪽 바닥에 겹쳤어도 옮기면 들어가는 것과, 아예 긴 것을 가른다.
 *   584차: 주먹장 홈에 끼운 혀의 맞춤은 doves.ts가 셈한다. 네모난 자리의 장부로 읽힌 짝에는 부르지 않는다.
 * - 두 판이 서로 파여 물린 맞춤(손가락 장부, 반턱, 턱에 놓은 판)은 laps.ts가 셈한다(576차). 파인 면이 닿은 짝에만 부른다.
 * - 셈의 양: 면마다의 상자를 반씩 나눈 나무로 겹치는 상자끼리만 견준다. 둘레의 변은 칸에 나눠 담아 그 높이의 변만 본다.
 */
import type { PlateDove, PlateGoods, PlateJoin, PlateLone, PlateMouth, PlatePair, PlatePiece, PlateTenon, PlateTooth, PlateTouch } from '../app/protocol';
import { eachEdge } from './bores';
import { cornersAt, widthAt } from './carves';
import { type Channel, channelsOf, doveIn } from './doves';
import type { P2 } from './dxf';
import { type Contact, type Lap, lapOf, type Layer, wider } from './laps';
import { cross, dot, type Faces, gap, guessRounds, type Net, netOf, off, type Ring, turn, unit, Weld } from './outline';
import { type Four, pegsIn, type Shell, shellOf } from './pegs';
import { insideOf, type Pad, PAD_MM, type Plate, type PlateSheet, walk } from './plates';
import type { V3 } from './remesh';
import { insertion, reaches, RISE_MM, type Seated, type Socket, type Solid, socketBox, socketRing, tenonIn, viewOf, wallsOf } from './tenons';
import { veeAway, veeLoop } from './vees';

/** 한 평면·한 자리로 볼 거리(mm). 꼭 0.2인 것(0.4 mm 모자란 홈의 가운데에 든 판)은 어디에 놓였든 안쪽으로 친다: 584차 검토 — 끝자리의 어림으로 놓인 자리마다 답이 갈렸다 */
export const MATE_MM = 0.2 + 1e-6;
/** 떨어졌지만 붙이려던 것으로 볼 거리(mm) */
export const NEAR_MM = 1;
/** 어긋난 짝으로 볼 거리(mm) */
export const APART_MM = 10;
/** 이음 구멍으로 볼 가장 큰 지름이나 폭(mm) */
export const MOUTH_MM = 50;
/** 뚫린 나사 구멍의 지름은 막힌 쪽의 이 배까지 */
const SCREW = 2;

/** 상자(여섯 수씩: 작은 쪽 셋, 큰 쪽 셋) 가운데 겹치는 짝마다 한 번씩 부른다 */
export function touching(box: Float64Array, see: (i: number, j: number) => void): void {
  const n = box.length / 6;
  const ids = Int32Array.from({ length: n }, (_, i) => i);
  /** 가지: 여섯 수의 상자와, 잎이면 [from, to), 아니면 두 가지 */
  const nodes: { b: number[]; from: number; to: number; kids?: [number, number] }[] = [];
  /** 587차: 상자마다 지금 나누는 축에서의 가운데(의 배) */
  const mid = new Float64Array(n);
  const build = (from: number, to: number): number => {
    const b = [Infinity, Infinity, Infinity, -Infinity, -Infinity, -Infinity];
    for (let k = from; k < to; k++)
      for (let a = 0; a < 3; a++) {
        const i = 6 * ids[k]! + a;
        if (box[i]! < b[a]!) b[a] = box[i]!;
        if (box[i + 3]! > b[a + 3]!) b[a + 3] = box[i + 3]!;
      }
    const me = nodes.push({ b, from, to }) - 1;
    if (to - from > 8) {
      const long = [0, 1, 2].reduce((m, a) => (b[a + 3]! - b[a]! > b[m + 3]! - b[m]! ? a : m), 0);
      for (let k = from; k < to; k++) mid[ids[k]!] = box[6 * ids[k]! + long]! + box[6 * ids[k]! + long + 3]!;
      ids.subarray(from, to).sort((i, j) => mid[i]! - mid[j]! || i - j);
      const half = (from + to) >> 1;
      nodes[me]!.kids = [build(from, half), build(half, to)];
    }
    return me;
  };
  if (n) build(0, n);
  const stack: number[] = [];
  for (let i = 0; i < n; i++) {
    stack.push(0);
    while (stack.length) {
      const { b, from, to, kids } = nodes[stack.pop()!]!;
      const at = 6 * i;
      if (b[0]! > box[at + 3]! || b[3]! < box[at]! || b[1]! > box[at + 4]! || b[4]! < box[at + 1]! || b[2]! > box[at + 5]! || b[5]! < box[at + 2]!) continue;
      if (kids) stack.push(kids[0], kids[1]);
      else
        for (let k = from; k < to; k++) {
          const j = ids[k]!;
          if (j > i && box[6 * i]! <= box[6 * j + 3]! && box[6 * j]! <= box[6 * i + 3]! && box[6 * i + 1]! <= box[6 * j + 4]! && box[6 * j + 1]! <= box[6 * i + 4]! && box[6 * i + 2]! <= box[6 * j + 5]! && box[6 * j + 2]! <= box[6 * i + 5]!) see(i, j);
        }
    }
  }
}

/** 둘레의 변(x0, y0, x1, y1씩 — 짝홀로 안팎을 가른다)을 높이의 칸에 나눠 담은 것 */
export class Soup {
  readonly lo: P2 = [Infinity, Infinity];
  readonly hi: P2 = [-Infinity, -Infinity];
  private readonly bins: number[][];
  private readonly step: number;
  constructor(readonly s: Float64Array) {
    const n = s.length / 4;
    for (let k = 0; k < 2 * n; k++)
      for (let a = 0; a < 2; a++) {
        this.lo[a] = Math.min(this.lo[a]!, s[2 * k + a]!);
        this.hi[a] = Math.max(this.hi[a]!, s[2 * k + a]!);
      }
    const m = n > 32 ? Math.min(4096, n >> 2) : 1;
    this.step = (this.hi[1] - this.lo[1]) / m || 1;
    this.bins = Array.from({ length: m }, () => []);
    for (let i = 0; i < n; i++) for (let b = this.bin(Math.min(s[4 * i + 1]!, s[4 * i + 3]!)); b <= this.bin(Math.max(s[4 * i + 1]!, s[4 * i + 3]!)); b++) this.bins[b]!.push(i);
  }
  private bin(y: number): number {
    return Math.max(0, Math.min(this.bins.length - 1, Math.floor((y - this.lo[1]) / this.step)));
  }
  /** 높이 lo~hi에 걸친 변의 번호 */
  span(lo: number, hi: number): number[] {
    const { s } = this;
    const [a, b] = [this.bin(lo), this.bin(hi)];
    const out: number[] = [];
    for (let k = a; k <= b; k++)
      for (const i of this.bins[k]!) {
        const [y0, y1] = [Math.min(s[4 * i + 1]!, s[4 * i + 3]!), Math.max(s[4 * i + 1]!, s[4 * i + 3]!)];
        // 여러 칸에 든 변은 처음 만난 칸에서만
        if (y1 >= lo && y0 <= hi && Math.max(a, this.bin(y0)) === k) out.push(i);
      }
    return out;
  }
  /** 점이 안에 드나. slack: 둘레에서 이만큼 벗어난 것도 */
  has([x, y]: P2, slack: number): boolean {
    const { s } = this;
    let on = false;
    for (const i of this.span(y - slack, y + slack)) {
      const [a, b]: [P2, P2] = [[s[4 * i]!, s[4 * i + 1]!], [s[4 * i + 2]!, s[4 * i + 3]!]];
      const l = gap(a, b) || 1;
      const t = Math.max(0, Math.min(1, ((x - a[0]) * (b[0] - a[0]) + (y - a[1]) * (b[1] - a[1])) / (l * l)));
      if (Math.hypot(a[0] + t * (b[0] - a[0]) - x, a[1] + t * (b[1] - a[1]) - y) <= slack) return true;
      if (a[1] > y !== b[1] > y && x < a[0] + ((b[0] - a[0]) * (y - a[1])) / (b[1] - a[1])) on = !on;
    }
    return on;
  }
}

type Edge = readonly [x0: number, y0: number, x1: number, y1: number];
const across = (e: Edge, y: number): number => e[0] + ((e[2] - e[0]) * (y - e[1])) / (e[3] - e[1]);

/** 두 무리가 함께 덮는 자리: 넓이, 자리를 감싸는 볼록한 모퉁이들, 가장 큰 사다리꼴의 가운데. eps보다 좁은 것은 없는 것으로 본다 */
export function common(a: Soup, b: Soup, eps: number): { area: number; pts: P2[]; mid: P2 } | null {
  const [x0, x1] = [Math.max(a.lo[0], b.lo[0]), Math.min(a.hi[0], b.hi[0])];
  const [y0, y1] = [Math.max(a.lo[1], b.lo[1]), Math.min(a.hi[1], b.hi[1])];
  if (x1 - x0 <= eps || y1 - y0 <= eps) return null;
  const cuts = [y0, y1];
  const cut = (y: number): void => void (y > y0 && y < y1 && cuts.push(y));
  // 아래에서 위로 가는 변으로, 아래 끝의 차례로. 누운 변은 높이만 마디로 남긴다: 턱의 두 끝이 모두 자리 밖이면(좁은 판이 턱을 가로지름) 다른 변은 그 높이를 말하지 않는다
  const segs = [a, b].map((l): Edge[] =>
    l
      .span(y0, y1)
      .map((i): Edge => (l.s[4 * i + 1]! < l.s[4 * i + 3]! ? [l.s[4 * i]!, l.s[4 * i + 1]!, l.s[4 * i + 2]!, l.s[4 * i + 3]!] : [l.s[4 * i + 2]!, l.s[4 * i + 3]!, l.s[4 * i]!, l.s[4 * i + 1]!]))
      .filter((e) => {
        if (Math.min(e[0], e[2]) > x1) return false;
        if (e[1] === e[3] && Math.max(e[0], e[2]) >= x0) cut(e[1]);
        return e[1] !== e[3];
      })
      .sort((p, q) => p[1] - q[1]),
  ) as [Edge[], Edge[]];
  // 서로 만나는 높이: 아래에서 위로 훑으며 함께 살아 있는 변끼리만
  const live: [Edge[], Edge[]] = [[], []];
  for (let i = 0, j = 0; i < segs[0].length || j < segs[1].length; ) {
    const k = j >= segs[1].length || (i < segs[0].length && segs[0][i]![1] <= segs[1][j]![1]) ? 0 : 1;
    const e = segs[k][k ? j++ : i++]!;
    // 자리의 왼쪽에만 있는 변은 짝홀에만 들고 마디를 만들지 않는다
    if (Math.max(e[0], e[2]) < x0) continue;
    cut(e[1]);
    cut(e[3]);
    const others = (live[1 - k as 0] = live[1 - k as 0].filter((f) => f[3] > e[1]));
    for (const f of others) {
      const hi = Math.min(e[3], f[3]);
      const [d0, d1] = [across(e, e[1]) - across(f, e[1]), across(e, hi) - across(f, hi)];
      if (d0 * d1 < 0) cut(e[1] + ((hi - e[1]) * d0) / (d0 - d1));
    }
    live[k].push(e);
  }
  cuts.sort((p, q) => p - q);
  const [left, right]: [P2[], P2[]] = [[], []];
  let [area, most, mid] = [0, 0, [0, 0] as P2];
  let low = cuts[0]!;
  const at = [0, 0];
  const shut: Edge = [x1, y0, x1, y1];
  live[0] = [];
  live[1] = [];
  for (const high of cuts) {
    if (high - low <= eps) continue;
    const y = (low + high) / 2;
    const runs = segs.map((l, k) => {
      while (at[k]! < l.length && l[at[k]!]![1] <= y) live[k as 0].push(l[at[k]!++]!);
      live[k as 0] = live[k as 0].filter((e) => e[3] > y);
      const run = live[k as 0].map((e) => ({ e, x: across(e, y) })).sort((p, q) => p.x - q.x);
      // 자리의 오른쪽에만 있어 뺀 변이 닫는 짝이면 자리의 끝에서 닫는다
      return run.length % 2 ? [...run, { e: shut, x: x1 }] : run;
    }) as [{ e: Edge; x: number }[], { e: Edge; x: number }[]];
    let ends: [Edge, Edge] | null = null;
    for (let i = 0, j = 0; i + 1 < runs[0].length && j + 1 < runs[1].length; ) {
      const [l0, r0, l1, r1] = [runs[0][i]!, runs[0][i + 1]!, runs[1][j]!, runs[1][j + 1]!];
      const [l, r] = [l0.x > l1.x ? l0 : l1, r0.x < r1.x ? r0 : r1];
      if (r.x - l.x > eps) {
        const own = (r.x - l.x) * (high - low);
        area += own;
        if (own > most) [most, mid] = [own, [(l.x + r.x) / 2, y]];
        ends = [ends?.[0] ?? l.e, r.e];
      }
      if (r0.x < r1.x) i += 2;
      else j += 2;
    }
    if (ends) {
      for (const v of [low, high]) {
        hull(left, [across(ends[0], v), v], 1);
        hull(right, [across(ends[1], v), v], -1);
      }
    }
    low = high;
  }
  return area ? { area, pts: [...left, ...right], mid } : null;
}
/** 높이의 차례로 오는 점을 한쪽 볼록한 줄에 잇는다. way: 1이면 왼쪽, -1이면 오른쪽 */
function hull(l: P2[], p: P2, way: 1 | -1): void {
  while (l.length > 1) {
    const [o, m] = [l.at(-2)!, l.at(-1)!];
    if (way * ((m[0] - o[0]) * (p[1] - o[1]) - (m[1] - o[1]) * (p[0] - o[0])) < 0) break;
    l.pop();
  }
  l.push(p);
}

/** 평면의 칸에 나눠 담은 것: 가까운 칸만 본다 */
export class Grid<X> {
  private readonly cells = new Map<string, X[]>();
  constructor(private readonly step: number) {}
  put(p: P2, x: X): void {
    const k = `${Math.floor(p[0] / this.step)},${Math.floor(p[1] / this.step)}`;
    const l = this.cells.get(k);
    if (l) l.push(x);
    else this.cells.set(k, [x]);
  }
  /** 거리 step 안의 것은 모두 든다 */
  near(p: P2): X[] {
    const [i, j] = [Math.floor(p[0] / this.step), Math.floor(p[1] / this.step)];
    const out: X[] = [];
    for (let x = i - 1; x <= i + 1; x++) for (let y = j - 1; y <= j + 1; y++) for (const v of this.cells.get(`${x},${y}`) ?? []) out.push(v);
    return out;
  }
}

/** 판에 난 구멍 하나. edge: 옆면에서 난 것, met: 입구에 다른 판이 붙었다, held: 장부로 든 판들 */
interface Hole {
  r: number;
  /** 두 끝이 둥근 홈이면 두 반원의 가운데 사이의 절반(구멍은 0) */
  half: number;
  depth: number;
  through: boolean;
  edge: boolean;
  met: boolean;
  held?: Solid[];
  /** 597차: 입구에 붙은 판들 */
  by?: PlatePiece[];
}
/** 구멍의 입구: 가운데, 밖을 보는 쪽, 홈이 뻗은 쪽 */
interface Mouth {
  p: V3;
  n: V3;
  way: V3 | null;
  hole: Hole;
  /** 573차: 접시 자리로 벌어진 입구의 반지름과 각(도) */
  sink?: { r: number; angle: number };
}
type Role = 'face' | 'edge' | 'cut' | 'bevel';
/** 면 하나를 제 평면에 눕힌 것(둥근 구멍의 둘레는 메웠다) */
interface Flat {
  e: [V3, V3];
  soup: Soup;
  mouths: Mouth[];
  role: Role;
  /** 576차: 파인 면 — 넓은 면에서 판 자리의 면이나, 윤곽의 볼록한 테두리보다 안으로 들어간 옆면 */
  dug: boolean;
}
interface Seat {
  /** 첫째 판의 면이 보는 쪽 */
  n: V3;
  pads: [Set<Flat>, Set<Flat>];
  pts: V3[];
  area: number;
  /** 떨어진 거리(−는 파고듦) */
  lo: number;
  hi: number;
  mid: V3;
  most: number;
  /** 576차: 면의 짝마다 겹친 넓이와 그 안의 한 점 */
  bits: { mid: V3; area: number }[];
}

const scaled = (o: ArrayLike<number>, ...by: [number, V3][]): V3 => [0, 1, 2].map((k) => by.reduce((s, [t, v]) => s + t * v[k]!, o[k]!)) as V3;

/** 놓인 판 하나 */
class Body {
  private mouthList: Mouth[] | null = null;
  private readonly rects: Socket[] = [];
  private doves: Channel[] | undefined;
  private readonly flats = new Map<Pad, Flat | null>();
  private inner: ((p: V3) => boolean) | null = null;
  private round: Grid<{ c: P2; r: number }> | undefined;
  private hull: P2[] | undefined;
  private readonly stacks: { way: V3; list: Layer[] }[] = [];
  constructor(
    readonly p: Plate,
    readonly at: PlatePiece,
    readonly mm: number,
  ) {}

  /** 두께 방향 */
  get n(): V3 {
    return this.p.pose.n;
  }
  /** 한 평면으로 볼 거리 */
  get level(): number {
    return Math.max(0.1 / this.mm, 4 * this.p.tol);
  }
  /** 판의 좌표 → 장면 */
  out(x: number, y: number, z: number): V3 {
    const { u, v, n, o, at } = this.p.pose;
    return scaled(o, [x - at[0], u], [y - at[1], v], [z - at[2], n]);
  }
  local(q: V3): V3 {
    const { u, v, n, o, at } = this.p.pose;
    const d: V3 = [q[0] - o[0], q[1] - o[1], q[2] - o[2]];
    return [dot(u, d) + at[0], dot(v, d) + at[1], dot(n, d) + at[2]];
  }

  mouths(): Mouth[] {
    return (this.mouthList ??= this.find());
  }
  /** 573차: 구멍과 홈의 입구(네모난 것과, 578차부터 모퉁이가 둥근 것) */
  sockets(): Socket[] {
    this.mouths();
    return this.rects;
  }
  /** 584차: 주먹장 홈들 */
  channels(): Channel[] {
    return (this.doves ??= channelsOf(this.p, (x, y, z) => this.out(x, y, z)));
  }
  private find(): Mouth[] {
    const { p, mm } = this;
    const { u, v, n } = p.pose;
    const T = p.size[2];
    const level = this.level;
    const out: Mouth[] = [];
    const side = ([x, y]: P2): V3 => unit(scaled([0, 0, 0], [x, u], [y, v]));
    const put = (hole: Hole, c: P2, z: number, dir: V3, way: V3 | null = null, sink?: Mouth['sink']): void => void out.push({ p: this.out(c[0], c[1], z), n: dir, way, hole, ...(sink ? { sink: { r: sink.r, angle: sink.angle } } : {}) });
    /** 넓은 면의 그 높이에서 시작하는 접시 자리 */
    const flares = new Grid<Plate['cones'][number]>(2 * level);
    for (const x of p.cones) if (x.r1) flares.put(x.c, x);
    const flare = (c: P2, z: number, up: 1 | -1): Mouth['sink'] => flares.near(c).find((x) => x.up === up && Math.abs(x.z0 - z) <= level && gap(x.c, c) <= 2 * level);
    const small = (r: number, half: number): boolean => 2 * r * mm <= MOUTH_MM + 1e-6 && half * mm <= MOUTH_MM;
    // 넓은 면: 뚫린 구멍과 홈의 고리
    const holes = p.rings.length - p.cuts.length;
    const seen = p.rings.map((ring) => roundRing(ring, mm, p.tol));
    /** 네모난 홈의 바닥에 뚫린 구멍의 입구는 그 바닥이다. 둥근 것끼리는 가운데가 같은 것(접시 자리)만 */
    const wide = p.cuts.flatMap(({ z, up }, k) => (seen[holes + k] && small(seen[holes + k]!.r, 0) ? [] : [{ z, up, in: insideOf([walk(p.rings[holes + k]!)]) }]));
    const spots = new Grid<{ z: number; up: 1 | -1; c: P2 }>(2 * level);
    p.cuts.forEach((x, k) => {
      const s = seen[holes + k];
      if (s) spots.put(s.c, { ...x, c: s.c });
    });
    /** 그 자리의 겉면 높이(floor보다 깊은 것은 제 것) */
    const top = (c: P2, up: 1 | -1, floor: number): number => {
      let z = up > 0 ? T : 0;
      for (const x of [...wide.filter((w) => w.up === up && w.in(c)), ...spots.near(c).filter((x) => gap(x.c, c) <= 2 * level)]) if (x.up === up && (x.z - z) * up < 0 && (x.z - floor) * up > level) z = x.z;
      return z;
    };
    const down: V3 = [-n[0], -n[1], -n[2]];
    /** 573차: 구멍의 입구 하나. way: half의 첫째가 뻗은 쪽, r: 모퉁이의 반지름(way가 x, dir 쪽에서 보아 왼쪽으로 직각이 y) */
    const socket = (id: number, c: P2, z: number, dir: V3, way: V3, half: P2, deep: number, through: boolean, r: Four<number> = [0, 0, 0, 0], hole?: Hole): void => {
      const e: [V3, V3] = [way, cross(dir, way)];
      const long = half[0] >= half[1];
      if (deep > level && 2 * Math.min(half[0], half[1]) * mm >= PAD_MM) this.rects.push({ c: this.out(c[0], c[1], z), n: dir, e: long ? e : [e[1], e[0]], half: long ? half : [half[1], half[0]], r: long ? r : [r[0], r[3], r[2], r[1]], deep, through, id, ...(hole ? { hole } : {}) });
    };
    /** 넓은 면의 고리는 위에서 본 것이라 아래를 보는 입구에서는 뒤집힌다 */
    const under = ([a, b, c, d]: Four<number>): Four<number> => [d, c, b, a];
    const fuzz = Math.max(0.02 / mm, 4 * p.tol);
    seen.forEach((s, k) => {
      const cut = p.cuts[k - holes];
      // 두 끝이 둥근 홈은 도미노의 짝을 찾는 구멍이면서 장부를 끼우는 자리다. 원으로 그렸던 다각형도 같다
      const oval = s?.half ? { c: s.c, way: s.way!, half: [s.half + s.r, s.r] as P2, r: [s.r, s.r, s.r, s.r] as Four<number> } : null;
      const box = (s && !oval) || p.rings[k]!.layer === 'OUTLINE' || cut?.own ? null : (oval ?? socketRing(p.rings[k]!, fuzz));
      const fits = !!s && small(s.r, s.half);
      const base = { r: s?.r ?? 0, half: s?.half ?? 0, edge: false, met: false };
      if (box) {
        const way = side(box.way);
        if (cut) {
          const z = top(box.c, cut.up, cut.z);
          const hole = { ...base, depth: Math.abs(z - cut.z), through: false };
          socket(k, box.c, z, cut.up > 0 ? n : down, way, box.half, hole.depth, false, cut.up > 0 ? box.r : under(box.r), hole);
          if (fits) put(hole, box.c, z, cut.up > 0 ? n : down, way, flare(box.c, z, cut.up));
          return;
        }
        const [hi, lo] = [top(box.c, 1, -Infinity), top(box.c, -1, Infinity)];
        const hole = { ...base, depth: hi - lo, through: true };
        socket(k, box.c, hi, n, way, box.half, hi - lo, true, box.r, hole);
        socket(k, box.c, lo, down, way, box.half, hi - lo, true, under(box.r), hole);
        if (!fits) return;
        put(hole, box.c, hi, n, way, flare(box.c, hi, 1));
        put(hole, box.c, lo, down, way, flare(box.c, lo, -1));
        return;
      }
      if (!s || !fits) return;
      const way = s.way && side(s.way);
      if (cut) {
        const z = top(s.c, cut.up, cut.z);
        return put({ ...base, depth: Math.abs(z - cut.z), through: false }, s.c, z, cut.up > 0 ? n : down, way, flare(s.c, z, cut.up));
      }
      const [hi, lo] = [top(s.c, 1, -Infinity), top(s.c, -1, Infinity)];
      const hole = { ...base, depth: hi - lo, through: true };
      put(hole, s.c, hi, n, way, flare(s.c, hi, 1));
      put(hole, s.c, lo, down, way, flare(s.c, lo, -1));
    });
    // 옆면: 홈의 바닥에 더 뚫은 것(이어진 것)의 입구는 그 바닥이고, 가운데가 같은 것끼리는 넓은 것만
    const bed = (part: number, c: P2, z: number, deep: number): number =>
      p.slots.reduce((m, s) => {
        const l = gap(s.a, s.b);
        const t = ((c[0] - s.a[0]) * (s.b[0] - s.a[0]) + (c[1] - s.a[1]) * (s.b[1] - s.a[1])) / (l || 1);
        const own = gap(s.b, s.b1);
        return s.part === part && !s.round && t > 0 && t < l && z > s.lo && z < s.hi && own < deep - level ? Math.max(m, own) : m;
      }, 0);
    for (const x of p.bores) {
      if (x.again) continue;
      if (x.joined && p.bores.some((y) => y !== x && y.r > x.r + level && Math.abs(y.z - x.z) <= level && gap(y.a, x.a) <= level)) continue;
      if (!small(x.r, 0)) continue;
      const l = gap(x.a, x.b);
      const go: P2 = [(x.a[0] - x.b[0]) / l, (x.a[1] - x.b[1]) / l];
      const from = x.joined ? bed(x.part, x.a, x.z, l) : 0;
      const hole: Hole = { r: x.r, half: 0, depth: l - from, through: x.through, edge: !p.bar || !this.sidelong(side(go)), met: false };
      put(hole, [x.a[0] - go[0] * from, x.a[1] - go[1] * from], x.z, side(go), null, x.sink);
      if (x.through) put(hole, x.b, x.z, side([-go[0], -go[1]]));
    }
    for (const [k, x] of p.slots.entries()) {
      if (x.round === 'floor' || x.form) continue;
      const [l, r, deep] = [gap(x.a, x.b), (x.hi - x.lo) / 2, gap(x.b, x.b1)];
      const mid = (a: P2, b: P2): P2 => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
      const [m, e] = [mid(x.a, x.b), mid(x.a1, x.b1)];
      const go: P2 = [(m[0] - e[0]) / deep, (m[1] - e[1]) / deep];
      const z = (x.lo + x.hi) / 2;
      const from = x.joined ? bed(x.part, m, z, deep) : 0;
      const way = side([x.b[0] - x.a[0], x.b[1] - x.a[1]]);
      const hole: Hole = { r, half: l / 2 - r, depth: deep - from, through: x.through, edge: !p.bar || !this.sidelong(side(go)), met: false };
      const id = seen.length + k;
      // 한 끝만 둥글면 막힌 쪽이나 tip이 가리키는 쪽이다
      const tip = x.round === 'end' ? (x.tip ?? (x.open[0] ? 1 : 0)) : -1;
      const [r0, r1] = [0, 1].map((k) => (x.round === true || tip === k ? r : 0)) as P2;
      const round: Four<number> = x.corners ?? [r0, r1, r1, r0];
      socket(id, [m[0] - go[0] * from, m[1] - go[1] * from], z, side(go), way, [l / 2, r], deep - from, x.through, round, hole);
      if (x.through) socket(id, e, z, side([-go[0], -go[1]]), way, [l / 2, r], deep, true, under(round), hole);
      if (x.round !== true || !small(r, l / 2 - r)) continue;
      put(hole, [m[0] - go[0] * from, m[1] - go[1] * from], z, side(go), way);
      if (x.through) put(hole, e, z, side([-go[0], -go[1]]), way);
    }
    return out;
  }

  /** 둥근 구멍의 벽 토막이면 null */
  flat(pad: Pad): Flat | null {
    let x = this.flats.get(pad);
    if (x === undefined) this.flats.set(pad, (x = this.lay(pad)));
    return x;
  }
  private lay({ n, c, edges }: Pad): Flat | null {
    const { p, level } = this;
    const lean = Math.abs(dot(n, p.pose.n));
    const h = this.local(c);
    if (this.rounds(n, h)) return null;
    const e1 = lean > 0.9999 ? p.pose.u : unit(cross(p.pose.n, n));
    const e: [V3, V3] = [e1, cross(n, e1)];
    const role: Role =
      lean > 0.9999 ? (Math.abs(h[2]) <= level || Math.abs(h[2] - p.size[2]) <= level ? 'face' : 'cut')
      : lean > 0.01 ? 'bevel'
      // 579차: 각재는 길이를 따라간 네 면이 모두 넓은 면이고, 옆면은 두 끝이다
      : p.bar && this.sidelong(n) && !this.inward([h[0], h[1]]) ? 'face'
      : p.rings.find((r) => r.layer === 'OUTLINE')!.parts.some(({ a, b, round }) => (round ? Math.abs(gap(round.c, [h[0], h[1]]) - round.r) : off([h[0], h[1]], a, b)) <= level) ? 'edge'
      : 'cut';
    const mouths = this.mouths().filter((m) => dot(m.n, n) > 0.999 && Math.abs(dot(n, m.p) - dot(n, c)) <= 2 * level);
    const q = (v: ArrayLike<number>): P2 => [dot(e[0], v), dot(e[1], v)];
    const cores = mouths.map(({ p: m, way, hole: { r: own, half }, sink }) => {
      const r = sink?.r ?? own;
      const [a, w] = [q(m), way ? q(way) : ([0, 0] as P2)];
      return { a, reach: r + half + 2 * level, r: r + 2 * level, half, w };
    });
    const cells = new Grid<(typeof cores)[number]>(cores.reduce((m, x) => Math.max(m, x.reach), level));
    for (const x of cores) cells.put(x.a, x);
    /** 두 끝이 같은 구멍의 원반 안이면 그 구멍의 둘레다 */
    const rim = (a: P2, b: P2): boolean => {
      if (!cores.length) return false;
      const within = (v: P2, x: (typeof cores)[number]): boolean => {
        const d: P2 = [v[0] - x.a[0], v[1] - x.a[1]];
        const t = Math.max(-x.half, Math.min(x.half, d[0] * x.w[0] + d[1] * x.w[1]));
        return Math.hypot(d[0] - t * x.w[0], d[1] - t * x.w[1]) <= x.r;
      };
      return cells.near(a).some((m) => within(a, m) && within(b, m));
    };
    const s: number[] = [];
    for (let k = 0; k < edges.length; k += 6) {
      const [a, b] = [q(edges.subarray(k, k + 3)), q(edges.subarray(k + 3, k + 6))];
      if (!rim(a, b)) s.push(a[0], a[1], b[0], b[1]);
    }
    return { e, soup: new Soup(Float64Array.from(s)), mouths, role, dug: role === 'cut' || (role === 'edge' && this.inward([h[0], h[1]])) };
  }

  /** 579차: 부재의 길이를 따라간 옆면인가(끝이 아니라) */
  private sidelong(n: V3): boolean {
    return Math.abs(dot(n, this.p.pose.u)) < 0.5;
  }
  /** 576차: 옆면의 가운데가 윤곽의 볼록한 테두리보다 안에 있나 */
  private inward(c: P2): boolean {
    const { hull = (this.hull = hullOf(walk(this.p.rings.find((r) => r.layer === 'OUTLINE')!))) } = this;
    return hull.every((a, k) => off(c, a, hull[(k + 1) % hull.length]!) > 2 * this.level);
  }
  /** 576차: way와 나란한 면들을 way 쪽 높이의 차례로(laps.ts) */
  layers(way: V3): readonly Layer[] {
    const same = this.stacks.find((x) => dot(x.way, way) > 0.999999);
    if (same) return same.list;
    const list = this.p.pads.flatMap((pad): Layer[] => {
      const lean = dot(pad.n, way);
      if (Math.abs(lean) < 0.9999) return [];
      const h = dot(way, pad.c);
      const on = (q: V3): boolean => {
        const f = this.flat(pad);
        if (!f) return false;
        const [x, y] = [dot(f.e[0], q), dot(f.e[1], q)];
        const { lo, hi } = f.soup;
        return x > lo[0] && x < hi[0] && y > lo[1] && y < hi[1] && f.soup.has([x, y], 0);
      };
      return [{ h, out: lean > 0 ? 1 : -1, on }];
    });
    list.sort((x, y) => x.h - y.h);
    this.stacks.push({ way, list });
    return list;
  }

  /** 가운데가 h인 면이 둥근 구멍의 벽인가: 구멍의 축과 나란하고 그 구멍 안에 있다 */
  private rounds(n: V3, h: V3): boolean {
    const { p, mm, level } = this;
    const c: P2 = [h[0], h[1]];
    if (Math.abs(dot(n, p.pose.n)) < 0.01) {
      if (!this.round) {
        const all = p.rings.flatMap((r) => {
          const s = roundRing(r, mm, p.tol);
          return s && !s.half ? [s] : [];
        });
        this.round = new Grid(all.reduce((m, x) => Math.max(m, x.r), 0) + level);
        for (const x of all) this.round.put(x.c, x);
      }
      if (this.round.near(c).some((x) => gap(x.c, c) <= x.r + level)) return true;
    }
    return p.bores.some(({ a, b, r, z }) => {
      const l = gap(a, b);
      const way = scaled([0, 0, 0], [(b[0] - a[0]) / l, p.pose.u], [(b[1] - a[1]) / l, p.pose.v]);
      const t = ((c[0] - a[0]) * (b[0] - a[0]) + (c[1] - a[1]) * (b[1] - a[1])) / l;
      return Math.abs(dot(n, way)) < 0.01 && t > -level && t < l + level && Math.hypot(off(c, a, b), h[2] - z) <= r + level;
    });
  }

  /** 점이 판의 살 속인가 */
  solid(q: V3): boolean {
    if (this.p.slope && this.outside(q)) return false;
    this.inner ??= this.flesh();
    return this.inner(q);
  }
  /**
   * 573차: 옆면을 비스듬히 깎은 판(주먹장 홈에 끼우는 혀, 연귀)은 윤곽만으로 살을 알 수 없다. 그 점에서 두께 방향으로 위아래 가장 가까운 평평한 면이 점을 바라보면 밖이다
   */
  private outside(q: V3): boolean {
    const { n } = this.p.pose;
    const near: [number, number] = [Infinity, Infinity];
    const faced: [boolean, boolean] = [false, false];
    for (const pad of this.p.pads) {
      const lean = dot(pad.n, n);
      if (Math.abs(lean) < 0.01) continue;
      const h = (dot(pad.n, pad.c) - dot(pad.n, q)) / lean;
      const [k, far] = [h > 0 ? 0 : 1, Math.abs(h)] as const;
      if (far >= near[k]) continue;
      const f = this.flat(pad);
      const at = f && scaled(q, [h, n]);
      if (!at || !f.soup.has([dot(f.e[0], at), dot(f.e[1], at)], 0)) continue;
      near[k] = far;
      faced[k] = lean > 0 !== h > 0;
    }
    return faced[0] || faced[1];
  }
  private flesh(): (q: V3) => boolean {
    const { p } = this;
    const T = p.size[2];
    const holes = p.rings.length - p.cuts.length;
    const whole = insideOf(p.rings.slice(0, holes).map(walk));
    const floors = new Map<string, { z: number; up: 1 | -1; rings: Ring[] }>();
    p.cuts.forEach(({ z, up, own }, k) => {
      if (own) return;
      const key = `${up}|${z}`;
      const x = floors.get(key);
      if (x) x.rings.push(p.rings[holes + k]!);
      else floors.set(key, { z, up, rings: [p.rings[holes + k]!] });
    });
    const dug = [...floors.values()].map(({ z, up, rings }) => ({ z, up, in: insideOf(rings.map(walk)) }));
    const boxes = p.slots.filter((s) => !s.form).map((s) => ({ lo: s.lo, hi: s.hi, in: insideOf([[s.a, s.b, s.b1, s.a1]]) }));
    // 573차: 단면이 네모가 아닌 홈은 깊이마다의 폭으로
    const wedges = p.slots.filter((s) => s.form).map((s) => ({ s, l: gap(s.a, s.b), deep: gap(s.b, s.b1), in: insideOf([[s.a, s.b, s.b1, s.a1]]) }));
    const pits = p.trenches.map((s) => ({ s, in: insideOf([s.ends ? veeLoop(s) : cornersAt(s, Math.max(s.wide, s.foot))]) }));
    const cutOut = (c: P2, z: number): boolean =>
      p.cones.some((s) => {
        const t = (z - s.z0) / (s.z1 - s.z0);
        return t > 0 && t < 1 && gap(c, s.c) < s.r + (s.r1 - s.r) * t;
      }) ||
      pits.some(({ s, in: on }) => {
        const deep = s.up > 0 ? T - z : z;
        return deep < s.deep && on(c) && veeAway(s, c) < widthAt(s, deep);
      }) ||
      wedges.some(({ s, l, deep, in: on }) => {
        const t = Math.abs((s.b[0] - s.a[0]) * (c[1] - s.a[1]) - (s.b[1] - s.a[1]) * (c[0] - s.a[0])) / l;
        return on(c) && 2 * Math.abs(z - (s.lo + s.hi) / 2) < widthAt({ wide: s.hi - s.lo, foot: s.foot!, deep, ...(s.neck === undefined ? {} : { neck: s.neck }) }, t);
      });
    return (q) => {
      const [x, y, z] = this.local(q);
      const c: P2 = [x, y];
      if (z <= 0 || z >= T || !whole(c) || dug.some((d) => (d.up > 0 ? z > d.z : z < d.z) && d.in(c)) || boxes.some((s) => z > s.lo && z < s.hi && s.in(c)) || cutOut(c, z)) return false;
      return !p.bores.some(({ a, b, r, z: h, tip, sink }) => {
        const l = gap(a, b);
        const t = ((x - a[0]) * (b[0] - a[0]) + (y - a[1]) * (b[1] - a[1])) / l;
        if (t <= 0 || t >= (tip?.deep ?? l)) return false;
        const far = [a[0] + ((b[0] - a[0]) * t) / l, a[1] + ((b[1] - a[1]) * t) / l] as P2;
        const own = tip && t > l ? (r * (tip.deep - t)) / (tip.deep - l) : sink && t < sink.deep ? sink.r + ((r - sink.r) * t) / sink.deep : r;
        return Math.hypot(gap(c, far), z - h) < own;
      });
    };
  }
}

/** 점들을 감싸는 볼록한 테두리(반시계) */
function hullOf(pts: readonly P2[]): P2[] {
  const l = [...pts].sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  const half = (from: readonly P2[]): P2[] => {
    const out: P2[] = [];
    for (const p of from) {
      while (out.length > 1 && turn(out.at(-2)!, out.at(-1)!, p) <= 0) out.pop();
      out.push(p);
    }
    return out.slice(0, -1);
  };
  return [...half(l), ...half([...l].reverse())];
}

/** 고리가 둥근 구멍이나 두 끝이 둥근 홈이면 그 가운데와 크기. 원으로 적히지 않은 다각형도 원으로 그렸던 것이 분명하면(guessRounds) */
export function roundRing(ring: Ring, mm: number, tol: number): { c: P2; r: number; half: number; way: P2 | null } | null {
  if (ring.layer === 'OUTLINE') return null;
  const copy = { ...ring };
  guessRounds([copy], mm, Math.max(0.03 / mm, tol));
  const { parts } = copy;
  const arcs = parts.flatMap((x) => (x.round ? [x.round] : []));
  if (parts.length === 1 && arcs.length) return { c: arcs[0]!.c, r: arcs[0]!.r, half: 0, way: null };
  if (parts.length !== 4 || arcs.length !== 2 || !!parts[0]!.round !== !!parts[2]!.round) return null;
  const [x, y] = arcs as [(typeof arcs)[0], (typeof arcs)[0]];
  if (Math.abs(x.r - y.r) > 4 * tol || [x, y].some(({ sweep }) => Math.abs(Math.abs(sweep) - Math.PI) > 0.05)) return null;
  const l = gap(x.c, y.c);
  return { c: [(x.c[0] + y.c[0]) / 2, (x.c[1] + y.c[1]) / 2], r: (x.r + y.r) / 2, half: l / 2, way: [(y.c[0] - x.c[0]) / l, (y.c[1] - x.c[1]) / l] };
}

/** 마주 보는 두 면이 함께 덮는 자리(첫째 면 위의 점) */
function meet(f: Flat, a: Pad, g: Flat, b: Pad, eps: number): { pts: V3[]; area: number; mid: V3 } | null {
  // 변이 많은 쪽은 칸에 나눠 둔 것을 그대로 쓰고, 적은 쪽을 그 좌표로 옮긴다
  const [big, small, on, of] = f.soup.s.length >= g.soup.s.length ? [f, g, a, b] : [g, f, b, a];
  const lift = dot(of.n, of.c);
  const to = (x: number, y: number): P2 => [0, 1].map((k) => x * dot(big.e[k as 0], small.e[0]) + y * dot(big.e[k as 0], small.e[1]) + lift * dot(big.e[k as 0], of.n)) as P2;
  const s = new Float64Array(small.soup.s.length);
  for (let k = 0; k < s.length; k += 2) s.set(to(small.soup.s[k]!, small.soup.s[k + 1]!), k);
  const r = common(big.soup, new Soup(s), eps);
  if (!r) return null;
  const [rise, level] = [dot(on.n, on.c), dot(a.n, a.c)];
  const back = ([x, y]: P2): V3 => {
    const q = scaled([0, 0, 0], [x, big.e[0]], [y, big.e[1]], [rise, on.n]);
    return scaled(q, [level - dot(a.n, q), a.n]);
  };
  return { pts: r.pts.map(back), area: r.area, mid: back(r.mid) };
}

const said = ({ r, half, depth, through }: Hole, mm: number, sink?: Mouth['sink']): PlateMouth => ({ d: fine(2 * r * mm), ...(half ? { len: fine(2 * (r + half) * mm) } : {}), depth: fine(depth * mm), ...(through ? { through: true } : {}), ...(sink ? { sink: { d: fine(2 * sink.r * mm), angle: Math.round(sink.angle) } } : {}) });
const fine = (v: number): number => Number(v.toFixed(3));

/** 한 자리의 네모: 두 판의 결 가운데 작게 감싸는 쪽으로 */
function boxed({ pads, pts }: Seat): { e: [V3, V3]; lo: P2; size: P2 } {
  let best: { e: [V3, V3]; lo: P2; size: P2 } | null = null;
  for (const set of pads) {
    const { e } = [...set][0]!;
    const lo: P2 = [Infinity, Infinity], hi: P2 = [-Infinity, -Infinity];
    for (const q of pts) for (const k of [0, 1] as const) [lo[k], hi[k]] = [Math.min(lo[k], dot(e[k], q)), Math.max(hi[k], dot(e[k], q))];
    const size: P2 = [hi[0] - lo[0], hi[1] - lo[1]];
    if (!best || size[0] * size[1] < best.size[0] * best.size[1] * (1 - 1e-6)) best = size[0] >= size[1] ? { e, lo, size } : { e: [e[1], e[0]], lo: [lo[1], lo[0]], size: [size[1], size[0]] };
  }
  return best!;
}

/** 575차: 자리(네 모퉁이)가 놓인 곧은 변에 칠한 재질. 변을 따라 겹친 데가 있는 것만. near: 자리가 그 변에서 떨어질 수 있는 거리. 583차: 칠한 데가 있는 변마다 하나씩(칠하지 않은 데에 닿았으면 mats가 비었다) */
function painted(x: Body, corners: readonly V3[], near: number, names: readonly string[], mm: number): (PlateTouch & { partly: boolean })[] {
  const { p, level } = x;
  // 579차: 엣지 테이프는 판의 변에만 붙인다
  if (p.bar) return [];
  const at = corners.map((q) => x.local(q));
  const { parts } = p.rings.find((r) => r.layer === 'OUTLINE')!;
  const by = new Map<number, (typeof p.rims)[number][]>();
  for (const r of p.rims) {
    const l = by.get(r.part);
    if (l) l.push(r);
    else by.set(r.part, [r]);
  }
  return [...by].flatMap(([part, rims]) => {
    const { a, b, round } = parts[part]!;
    if (round) return [];
    const l = gap(a, b);
    const [dx, dy] = [(b[0] - a[0]) / l, (b[1] - a[1]) / l];
    if (at.some(([x, y]) => Math.abs((x - a[0]) * dy - (y - a[1]) * dx) > near + 2 * level)) return [];
    let [low, high] = [Infinity, -Infinity];
    for (const [x, y] of at) {
      const s = (x - a[0]) * dx + (y - a[1]) * dy;
      [low, high] = [Math.min(low, s), Math.max(high, s)];
    }
    const met = (from: number, to: number): boolean => Math.min(to, high) - Math.max(from, low) > 2 * level;
    if (!met(0, l)) return [];
    return [{
      edge: fine(l * mm),
      mats: [...new Set(rims.flatMap(({ mat, from, to }) => (met(from, to) ? [names[mat] ?? ''] : [])))].filter(Boolean),
      spans: rims.map(({ mat, from, to, thin }) => ({ mat: names[mat] ?? '', from: from / l, to: to / l, ...(thin ? { thin } : {}) })),
      partly: rims.some((r) => r.thin || r.to - r.from < (1 - 1e-6) * l),
    }];
  });
}

/** 두 판의 자리들 → 붙은 꼴과 구멍의 짝. 붙은 것이 아니면 null */
function joined(A: Body, B: Body, all: readonly Seat[], mm: number, plugs: readonly PlateTenon[], names: readonly string[], lap: Lap | null, doves: readonly PlateDove[]): PlateJoin | null {
  const tol = Math.max(MATE_MM / mm, 4 * A.p.tol, 4 * B.p.tol);
  const wide = (0.98 * PAD_MM) / mm;
  const seats = all.map((s) => ({ s, ...boxed(s) })).filter(({ s, size }) => size[1] >= wide && s.area / size[0] >= wide);
  /** 파고든 깊이: 겹친 데의 속이 정말 두 판의 살인 것만 */
  const bitten = ({ s: { n, lo, mid, pts } }: (typeof seats)[number]): boolean =>
    lo < -tol && [mid, ...pts.slice(0, 8).map((q): V3 => [(q[0] + mid[0]) / 2, (q[1] + mid[1]) / 2, (q[2] + mid[2]) / 2])].some((q) => [0.25, 0.75].every((t) => [A, B].every((x) => x.solid(scaled(q, [t * lo, n])))));
  const touch = seats.filter(({ s }) => s.lo >= -tol && s.hi <= tol).sort((x, y) => wider(x.s, y.s));
  /** 578차: 장부의 끝면이 구멍 둘레의 겉면보다 들어간 깊이는 파고든 깊이가 아니다. 옆이나 모퉁이가 겹친 만큼을 장부의 맞춤이 말한다 */
  const sunk = ({ s: { lo, pads } }: (typeof seats)[number]): boolean => plugs.some((t) => Math.abs(-lo * mm - t.long) <= tol * mm && ![...pads[t.of === 'a' ? 1 : 0]].some((f) => f.role === 'cut'));
  // 떨어진 거리가 0.01 mm 안에서 같으면 넓은 쪽(놓은 자세의 자릿수 오차로 뒤바뀌지 않게)
  const far = (v: number): number => Math.round(100 * mm * v);
  // 587차: 넓이가 같으면 더 깊이 파고든 쪽(전에는 셈의 끝자리로 골라, 옮겨 놓은 같은 짝에서 깊이가 다르게 적혔다)
  const bites = seats.filter((x) => bitten(x) && !sunk(x)).sort((x, y) => wider(x.s, y.s) || far(x.s.lo) - far(y.s.lo));
  const apart = seats.filter(({ s }) => s.hi > tol).sort((x, y) => far(x.s.hi) - far(y.s.hi) || wider(x.s, y.s));
  const main = touch[0] ?? bites[0] ?? apart[0];
  if (!main) return null;
  const use = touch.length || bites.length ? [...touch, ...bites] : apart;
  const roles = ({ s }: (typeof seats)[number]): [Role, Role] => s.pads.map((set) => ([...set].some((f) => f.role === 'cut') ? 'cut' : [...set][0]!.role)) as [Role, Role];
  // 홈에 끼운 판은 홈의 벽보다 겉면에 넓게 닿을 수도 있다
  const [ra, rb] = roles(touch.find((x) => roles(x).includes('cut')) ?? main);
  const kind: PlateJoin['kind'] = lap ? (lap.kind === 'notch' ? 'groove' : lap.kind) : plugs.length || doves.length || ra === 'cut' || rb === 'cut' ? 'groove' : ra === 'bevel' || rb === 'bevel' ? 'bevel' : ra === 'face' && rb === 'face' ? 'faces' : ra === 'edge' && rb === 'edge' ? 'ends' : 'edge';
  // a: 옆면을 댄 판, 끼운 판
  const swap = lap ? lap.first === 1 : plugs.length ? plugs[0]!.of === 'b' : doves.length ? doves[0]!.of === 'b' : kind === 'edge' ? rb === 'edge' : kind === 'groove' && ra === 'cut' && rb !== 'cut';
  const pairs: PlatePair[] = [];
  let dim = false;
  for (const { s, e, lo, size } of use) {
    const q = (p: ArrayLike<number>): P2 => [dot(e[0], p), dot(e[1], p)];
    const mouths = s.pads.map((set) => [...new Set([...set].flatMap((f) => f.mouths))]) as [Mouth[], Mouth[]];
    const covered = (set: ReadonlySet<Flat>, p: V3): boolean => [...set].some((f) => f.soup.has([dot(f.e[0], p), dot(f.e[1], p)], tol));
    const inside = mouths.map((l, k) => l.map((m) => covered(s.pads[k ? 0 : 1], m.p)));
    if (mouths.some((l) => l.length)) {
      const reach = APART_MM / mm;
      const cells = new Grid<number>(reach);
      mouths[1].forEach((m, j) => cells.put(q(m.p), j));
      const near: { i: number; j: number; by: P2; d: number }[] = [];
      mouths[0].forEach((m, i) => {
        const at = q(m.p);
        for (const j of cells.near(at)) {
          if (!inside[0]![i] && !inside[1]![j]) continue;
          const to = q(mouths[1][j]!.p);
          const by: P2 = [Math.abs(to[0] - at[0]), Math.abs(to[1] - at[1])];
          const d = Math.hypot(...by);
          if (d <= reach) near.push({ i, j, by, d });
        }
      });
      const done = [new Set<number>(), new Set<number>()] as const;
      const made: { at: P2; pair: PlatePair }[] = [];
      for (const { i, j, by, d } of near.sort((x, y) => x.d - y.d || x.i - y.i || x.j - y.j)) {
        if (done[0].has(i) || done[1].has(j)) continue;
        done[0].add(i);
        done[1].add(j);
        const [m, w] = [mouths[0][i]!, mouths[1][j]!];
        const [h, k] = [m.hole, w.hole];
        h.met = k.met = true;
        (h.by ??= []).push(B.at);
        (k.by ??= []).push(A.at);
        const alike = 2 * Math.abs(h.r - k.r) <= tol && 2 * Math.abs(h.half + h.r - k.half - k.r) <= tol && (!m.way || !w.way || Math.abs(dot(m.way, w.way)) > 0.999);
        const [open, shut] = h.through ? [h, k] : [k, h];
        const screw = !h.half && !k.half && open.through && !shut.through && open.r > shut.r && open.r <= SCREW * shut.r + tol / 2;
        const what = d > tol ? 'off' : alike ? 'fit' : screw ? 'screw' : 'size';
        const [a, b] = [said(h, mm, m.sink), said(k, mm, w.sink)];
        made.push({ at: q(m.p), pair: { what, ...(swap ? { a: b, b: a } : { a, b }), ...(what === 'off' ? { by: [fine(by[0] * mm), fine(by[1] * mm)] } : {}), p: scaled(m.p, [0.5, w.p], [-0.5, m.p]) } });
      }
      mouths.forEach((l, k) =>
        l.forEach((m, i) => {
          if (!inside[k]![i] || done[k as 0].has(i) || m.hole.held?.includes(k ? A : B)) return;
          m.hole.met = true;
          (m.hole.by ??= []).push(k ? A.at : B.at);
          made.push({ at: q(m.p), pair: { what: 'only', [(k === 1) !== swap ? 'b' : 'a']: said(m.hole, mm, m.sink), p: m.p } });
        }),
      );
      // 587차: 한 줄에 놓인 것은 옆으로 간 차례로. 줄을 셈의 끝자리로 가르지 않는다
      for (const { pair } of made.sort((x, y) => (Math.abs(x.at[0] - y.at[0]) > 1e-6 / mm ? x.at[0] - y.at[0] : x.at[1] - y.at[1]))) pairs.push(pair);
    }
    dim ||= [A, B].some((x) => x.p.dark.some((p) => {
      const [u, v] = q(p);
      const h = dot(s.n, p) - dot(s.n, s.pts[0]!);
      return [h, h - s.lo, h - s.hi].some((g) => Math.abs(g) <= 2 * x.level) && u >= lo[0] && u <= lo[0] + size[0] && v >= lo[1] && v <= lo[1] + size[1];
    }));
  }
  const fourOf = ({ e, lo, size, s }: (typeof seats)[number]): V3[] => {
    const rise = dot(s.n, s.pts[0]!);
    const corner = (x: number, y: number): V3 => scaled([0, 0, 0], [lo[0] + x * size[0], e[0]], [lo[1] + y * size[1], e[1]], [rise, s.n]);
    return [corner(0, 0), corner(1, 0), corner(1, 1), corner(0, 1)];
  };
  const reachOf = ({ s }: (typeof seats)[number]): number => Math.max(Math.abs(s.lo), Math.abs(s.hi));
  const [first, second] = swap ? [B, A] : [A, B];
  /** 576차: 물린 자리에서 상대에 닿은 변마다 칠한 재질 */
  const lapped = (k: 0 | 1): ReturnType<typeof painted> => use.flatMap((x) => ([...x.s.pads[k]].some((f) => f.role === 'edge') ? painted(k ? B : A, fourOf(x), reachOf(x), names, mm) : []));
  const met = lap ? [lapped(swap ? 1 : 0), lapped(swap ? 0 : 1)] as const : [kind === 'edge' || kind === 'ends' ? painted(first, fourOf(main), reachOf(main), names, mm) : [], kind === 'ends' ? painted(second, fourOf(main), reachOf(main), names, mm) : []] as const;
  const mats = met.map((l) => [...new Set(l.flatMap((x) => x.mats))]) as [string[], string[]];
  const some = met.map((l) => (l.some((x) => x.partly) ? l.map(({ partly: _, ...x }) => x) : [])) as [PlateTouch[], PlateTouch[]];
  const { four, size, e } = lap?.box ? framed(lap.box) : { four: fourOf(main), size: main.size, e: main.e };
  const axis = (v: V3): string => ['X', 'Y', 'Z'].find((_, k) => Math.abs(v[k]!) > 0.99999) ?? '';
  return {
    kind,
    a: (swap ? B : A).at,
    b: (swap ? A : B).at,
    size: [fine(size[0] * mm), fine(size[1] * mm)],
    axes: [axis(e[0]), axis(e[1])],
    at: four.flat(),
    ...(!touch.length && !bites.length ? { gap: fine(main.s.hi * mm) } : {}),
    ...(bites.length ? { bite: fine(-bites[0]!.s.lo * mm) } : {}),
    pairs,
    ...(plugs.length ? { tenons: plugs.map((x): PlateTenon => (swap ? { ...x, of: x.of === 'a' ? 'b' : 'a' } : x)) } : {}),
    ...(doves.length ? { doves: doves.map((x): PlateDove => (swap ? { ...x, of: x.of === 'a' ? 'b' : 'a' } : x)) } : {}),
    ...(lap ? { teeth: lap.teeth.map((x): PlateTooth => ({ ...x, of: (x.of === 1) !== swap ? 'b' : 'a' })), ...(lap.bare ? { bare: swap ? [lap.bare[1], lap.bare[0]] : lap.bare } : {}) } : {}),
    ...(dim ? { dim: true } : {}),
    ...(mats.some((l) => l.length) ? { rims: { ...(mats[0].length ? { a: mats[0] } : {}), ...(mats[1].length ? { b: mats[1] } : {}) } } : {}),
    ...(some.some((l) => l.length) ? { some: { ...(some[0].length ? { a: some[0] } : {}), ...(some[1].length ? { b: some[1] } : {}) } } : {}),
  };
}

/** 576차: 네 모퉁이 → 긴 쪽이 앞에 오는 네모와 그 두 쪽 */
function framed(l: readonly V3[]): { four: V3[]; size: P2; e: [V3, V3] } {
  const way = (i: number, j: number): V3 => [0, 1, 2].map((k) => l[j]![k]! - l[i]![k]!) as V3;
  const [x, y] = [way(0, 1), way(0, 3)];
  const size: P2 = [Math.hypot(...x), Math.hypot(...y)];
  return size[0] >= size[1] ? { four: [...l], size, e: [unit(x), unit(y)] } : { four: [l[0]!, l[3]!, l[2]!, l[1]!], size: [size[1], size[0]], e: [unit(y), unit(x)] };
}

/** 578차: 판의 면과 변. 장부로 든 판에서만 찾고, 여러 판이 한 그룹에 든 것은 그 그룹의 그물을 나눠 쓴다 */
function shellsOf(bodies: readonly Body[], faces: Faces): (body: number) => Shell {
  const made = new Map<number, Shell>();
  const nets = new Map<number, Net>();
  return (body) => {
    let x = made.get(body);
    if (!x) {
      const { node, own, tol } = bodies[body]!.p;
      let net = nets.get(node);
      if (!net) nets.set(node, (net = netOf(faces, new Map(), node, tol)));
      made.set(body, (x = shellOf(faces, net, own ? new Set(own) : null)));
    }
    return x;
  };
}
/**
 * 578차: 어깨 없이 두 끝이 저마다 막힌 자리에 든 조각이면, 두 자리를 더한 깊이의 여유를 적는다. 한 끝이 바닥에 겹쳤어도 모두 더해 남으면 치우친 것이고(그 끝의 깊이는 겹친 것으로), 모자라면 두 끝 모두 들어가지 않는 것이다.
 * n: 끝이 든 구멍이 밖을 보는 쪽, tol: 한 줄로 볼 거리
 */
function floating(l: readonly { x: Seated; tenon: PlateTenon; n: V3 }[], tol: number): void {
  // 같은 줄에 놓인 끝끼리: 넣는 쪽으로 누른 자리가 같다
  const spots = new Weld(tol);
  const by = new Map<number, typeof l[number][]>();
  for (const x of l) {
    const id = spots.id(scaled(x.x.c, [-dot(x.x.c, x.n), x.n]));
    const same = by.get(id);
    if (same) same.push(x);
    else by.set(id, [x]);
  }
  // 네 변이 모두 든 밑판은 두 쌍이다: 마주 보는 끝끼리
  const pairs = [...by.values()].flatMap((all) => all.flatMap((p) => { const l = all.filter((q) => dot(p.n, q.n) < -0.9999); return l.length === 1 && all.indexOf(p) < all.indexOf(l[0]!) ? [[p, l[0]!] as const] : []; }));
  for (const [p, q] of pairs) {
    const [a, b] = [p.tenon.room[2]!, q.tenon.room[2]!];
    const both = fine(a + b);
    for (const [{ tenon }, own, other] of [[p, a, b], [q, b, a]] as const) {
      if (both < 0) tenon.room[2] = both;
      else if (own < 0) {
        tenon.room[2] = both;
        tenon.over = [tenon.over?.[0] ?? 0, tenon.over?.[1] ?? 0, -own];
      } else if (other) tenon.both = both;
    }
  }
}

/** 붙은 판의 짝과, 입구에 붙은 판이 없는 옆면 구멍. bare(597차): 뺄 수 있는 부품인지 받아, 그것을 빼면 붙은 판이 없을 구멍이 있는 판들을 준다 */
export function matesOf({ pieces, paints, faces }: Pick<PlateSheet, 'pieces' | 'paints' | 'faces'>, mm: number): { joins: PlateJoin[]; lone: PlateLone[]; bare(loose: (p: PlatePiece) => boolean): NonNullable<PlateGoods['mouths']> } {
  const bodies = pieces.flatMap((l, row) => l.map((p, nth) => new Body(p, [row, nth], mm)));
  const pads: { body: number; pad: Pad }[] = [];
  bodies.forEach(({ p }, body) => {
    for (const pad of p.pads) pads.push({ body, pad });
  });
  // 상자마다 떨어진 것과 파고든 것을 찾을 만큼 넉넉히(저마다 절반씩)
  const box = new Float64Array(6 * pads.length);
  pads.forEach(({ body, pad: { edges } }, i) => {
    const more = Math.max((2 * NEAR_MM) / mm, RISE_MM / 2 / mm, bodies[body]!.p.size[2] / 2 + MATE_MM / mm);
    for (let a = 0; a < 3; a++) {
      let [lo, hi] = [Infinity, -Infinity];
      for (let k = a; k < edges.length; k += 3) [lo, hi] = [Math.min(lo, edges[k]!), Math.max(hi, edges[k]!)];
      box[6 * i + a] = lo - more;
      box[6 * i + a + 3] = hi + more;
    }
  });
  const found = new Map<number, Seat[]>();
  /** 576차: 붙은 것으로 보기에는 멀지만 RISE_MM 안에서 마주 보는 면의 짝(덜 들어간 어깨 등) */
  const loose = new Map<number, [i: number, j: number][]>();
  const rise = RISE_MM / mm;
  /** 마주 보는 두 면의 자리를 into에 더한다. late: loose에 미뤄 둔 것을 볼 차례 */
  const see = (i: number, j: number, into: Map<number, Seat[]>, late: boolean): void => {
    let [x, y] = [pads[i]!, pads[j]!];
    if (x.body === y.body || dot(x.pad.n, y.pad.n) > -0.999) return;
    if (x.body > y.body) [x, y] = [y, x];
    const [A, B] = [bodies[x.body]!, bodies[y.body]!];
    const tol = Math.max(MATE_MM / mm, 4 * A.p.tol, 4 * B.p.tol);
    /** 첫째 판의 면 위의 점이 둘째 판의 면에서 떨어진 거리 */
    const away = (q: V3): number => dot(y.pad.n, q) - dot(y.pad.n, y.pad.c);
    const [near, deep] = [Math.max(NEAR_MM / mm, tol), Math.min(A.p.size[2], B.p.size[2]) + tol];
    const [least, far] = late ? [near, rise] : [-Infinity, near];
    const key = x.body * bodies.length + y.body;
    const later = (): void => {
      if (late) return;
      const l = loose.get(key);
      if (l) l.push([i, j]);
      else loose.set(key, [[i, j]]);
    };
    // 두 평면의 거리로 먼 것을 미리 뺀다. 조금 기울었으면 둘째 면의 크기만큼 넉넉히
    const plane = dot(x.pad.n, y.pad.c) - dot(x.pad.n, x.pad.c);
    const skew = Math.sqrt(Math.max(0, 1 - dot(x.pad.n, y.pad.n) ** 2)) * Math.hypot(...[0, 1, 2].map((a) => box[6 * j + a + 3]! - box[6 * j + a]! + box[6 * i + a + 3]! - box[6 * i + a]!));
    if (plane - skew > Math.max(near, rise) || plane + skew < -deep) return;
    if (plane - skew > far) return later();
    const [f, g] = [A.flat(x.pad), B.flat(y.pad)];
    const seat = f && g && meet(f, x.pad, g, y.pad, 0.02 / mm);
    if (!seat) return;
    let [lo, hi] = [Infinity, -Infinity];
    for (const q of seat.pts) [lo, hi] = [Math.min(lo, away(q)), Math.max(hi, away(q))];
    if (hi - lo > tol || hi < -deep || lo <= least) return;
    if (lo > far) return later();
    const list = into.get(key) ?? [];
    if (!list.length) into.set(key, list);
    // 한 평면의 조각들은 한 자리로
    const same = list.find((s) => dot(s.n, x.pad.n) > 0.9999 && Math.abs(s.lo - lo) <= tol && Math.abs(dot(s.n, s.pts[0]!) - dot(s.n, seat.pts[0]!)) <= tol);
    if (!same) list.push({ n: x.pad.n, pads: [new Set([f]), new Set([g])], pts: seat.pts, area: seat.area, lo, hi, mid: seat.mid, most: seat.area, bits: [{ mid: seat.mid, area: seat.area }] });
    else {
      same.pads[0].add(f);
      same.pads[1].add(g);
      for (const q of seat.pts) same.pts.push(q);
      same.bits.push({ mid: seat.mid, area: seat.area });
      same.area += seat.area;
      [same.lo, same.hi] = [Math.min(same.lo, lo), Math.max(same.hi, hi)];
      if (seat.area > same.most) [same.most, same.mid] = [seat.area, seat.mid];
    }
  };
  touching(box, (i, j) => see(i, j, found, false));
  const shells = faces && shellsOf(bodies, faces);
  // 573차: 구멍마다 그 자리에 든 장부. 붙은 판에만 적는다
  const sockets = bodies.flatMap((b, body) => b.sockets().map((s) => ({ body, s })));
  const plugs = new Map<number, PlateTenon[]>();
  if (sockets.length && shells) {
    const near = new Float64Array(6 * (pads.length + sockets.length));
    pads.forEach(({ pad: { edges } }, i) => {
      for (let a = 0; a < 3; a++) {
        let [lo, hi] = [Infinity, -Infinity];
        for (let k = a; k < edges.length; k += 3) [lo, hi] = [Math.min(lo, edges[k]!), Math.max(hi, edges[k]!)];
        [near[6 * i + a], near[6 * i + a + 3]] = [lo, hi];
      }
    });
    sockets.forEach(({ s }, i) => near.set(socketBox(s, mm), 6 * (pads.length + i)));
    /** 구멍과 판의 짝마다: 구멍에 닿은 면들과, 입구 위에 뜬 면들의 높이 */
    const meets = new Map<string, { key: number; hole: number; body: number; walls: Pad[]; rises: number[] }>();
    touching(near, (i, j) => {
      const [k, hole] = [Math.min(i, j), Math.max(i, j) - pads.length];
      if (hole < 0 || k >= pads.length) return;
      const [{ body, pad }, { body: into, s }] = [pads[k]!, sockets[hole]!];
      const key = Math.min(body, into) * bodies.length + Math.max(body, into);
      if (body === into || !found.has(key)) return;
      const id = `${hole}|${body}`;
      const x = meets.get(id) ?? { key, hole, body, walls: [], rises: [] };
      if (!x.walls.length) meets.set(id, x);
      x.walls.push(pad);
      const long = insertion(s, pad);
      if (dot(pad.n, s.n) < -0.9999 && long < bodies[body]!.level && -long <= RISE_MM / mm) x.rises.push(-long);
    });
    const walls = new Map<number, ReturnType<typeof wallsOf>>();
    const done = new Set<string>();
    /** 578차: 막힌 구멍에 어깨 없이 든 끝들(판마다) */
    const tips = new Map<number, { x: Seated; tenon: PlateTenon; n: V3 }[]>();
    for (const { key, hole, body, walls: touched, rises } of [...meets.values()].sort((a, b) => a.hole - b.hole || a.body - b.body)) {
      const { body: into, s } = sockets[hole]!;
      // 뚫린 구멍을 지나 양쪽으로 나온 판은 두 끝이 저마다 잡힌다
      const one = `${into}|${s.id}|${body}`;
      if (s.through && done.has(one)) continue;
      const [A, B] = [bodies[body]!, bodies[into]!];
      const view = viewOf(s);
      /** 구멍 속에 든 변이 있는 면만 */
      const inner: V3[] = [];
      for (const { edges } of touched)
        for (let k = 0; k < edges.length; k += 6) {
          const [p, q] = [0, 3].map((d): V3 => [edges[k + d]!, edges[k + d + 1]!, edges[k + d + 2]!]) as [V3, V3];
          if (reaches(s, view, p, q, A.level, mm)) for (const x of [p, q]) if (view.deep(x) > A.level) inner.push(x);
        }
      if (!inner.length) continue;
      if (!walls.has(hole)) walls.set(hole, wallsOf(s, B));
      const shut = walls.get(hole);
      if (!shut) continue;
      const shell = shells(body);
      const fuzz = Math.max(0.02 / mm, 4 * A.p.tol, 4 * B.p.tol);
      const from = new Set(inner.map((q) => shell.net.weld.id(q, false)).filter((v) => v >= 0));
      for (const peg of pegsIn(shell, view, from, RISE_MM / mm, A.level, fuzz)) {
        const x = tenonIn(s, shut, A, peg, rises, fuzz, mm);
        if (!x) continue;
        done.add(one);
        if (s.hole) {
          s.hole.met = true;
          (s.hole.held ??= []).push(A);
          (s.hole.by ??= []).push(A.at);
        }
        const tenon: PlateTenon = { of: body < into ? 'a' : 'b', ...x.tenon };
        const list = plugs.get(key);
        if (list) list.push(tenon);
        else plugs.set(key, [tenon]);
        if (x.shoulder || s.through) continue;
        const mine = tips.get(body);
        if (mine) mine.push({ x, tenon, n: s.n });
        else tips.set(body, [{ x, tenon, n: s.n }]);
      }
    }
    for (const [body, l] of tips) if (l.length > 1) floating(l, 4 * bodies[body]!.level);
  }
  /** 576차: 서로 파여 물린 맞춤. 파인 면이 닿은 짝에서만 떨어진 면까지 본다 */
  const wide = new Map<number, Seat[]>();
  const lapped = (key: number, seats: readonly Seat[]): Lap | null => {
    if (plugs.has(key) || !seats.some((s) => s.pads.some((set) => [...set].some((f) => f.dug)))) return null;
    for (const [i, j] of loose.get(key) ?? []) see(i, j, wide, true);
    const [A, B] = [bodies[Math.floor(key / bodies.length)]!, bodies[key % bodies.length]!];
    const near = [...seats, ...(wide.get(key) ?? [])].flatMap(({ n, pads: [f, g], lo, mid, area, bits }): Contact[] => {
      const of = (test: (f: Flat) => boolean): [boolean, boolean] => [[...f].some(test), [...g].some(test)];
      const c = { n, dug: of((f) => f.dug), sunk: of((f) => f.role === 'cut'), away: lo };
      // 파인 면끼리 만난 데가 여러 군데면 저마다
      return c.dug[0] && c.dug[1] ? bits.map((b) => ({ ...c, ...b })) : [{ ...c, area, mid }];
    });
    return lapOf(A, B, near, Math.max(0.02 / mm, 4 * A.p.tol, 4 * B.p.tol), mm);
  };
  /** 584차: 주먹장 홈에 끼운 혀 */
  const doved = (key: number): PlateDove[] => {
    const at = [Math.floor(key / bodies.length), key % bodies.length] as const;
    const two = [bodies[at[0]]!, bodies[at[1]]!] as const;
    if (!shells || plugs.has(key)) return [];
    return ([0, 1] as const).flatMap((k) => {
      const [own, other] = [two[k], two[1 - k]!];
      if (!own.channels().length) return [];
      const { net, own: mine } = shells(at[1 - k]!);
      const edges: [V3, V3][] = [];
      // 한 평면을 나눠 그린 선은 모서리가 아니다
      for (const f of mine ?? net.rim.keys()) eachEdge(net, f, (i, j, _key, g) => void (g < f && (g < 0 || Math.abs(dot(faces!.n[f]!, faces!.n[g]!)) < 0.9999) && edges.push([net.weld.p[i]!, net.weld.p[j]!])));
      return own.channels().flatMap((c): PlateDove[] => {
        const x = doveIn(c, edges, (q) => other.solid(q), Math.max(own.level, other.level), Math.max(0.02 / mm, 4 * own.p.tol, 4 * other.p.tol), mm);
        return x ? [{ of: k ? 'a' : 'b', ...x }] : [];
      });
    });
  };
  const joins: PlateJoin[] = [];
  for (const [key, seats] of [...found].sort((a, b) => a[0] - b[0])) {
    const j = joined(bodies[Math.floor(key / bodies.length)]!, bodies[key % bodies.length]!, seats, mm, plugs.get(key) ?? [], paints, lapped(key, seats), doved(key));
    if (j) joins.push(j);
  }
  /** 그 판의 옆면 구멍들 가운데 고른 것 */
  const mouths = (b: Body, take: (h: Hole) => boolean): [Hole, PlateLone['holes'][number]][] => {
    const holes = new Map<Hole, Mouth>();
    for (const m of b.mouths()) if (m.hole.edge && take(m.hole) && !holes.has(m.hole)) holes.set(m.hole, m);
    return [...holes].map(([hole, { p, sink }]) => [hole, { ...said(hole, mm, sink), p }]);
  };
  const lone = bodies.flatMap((b): PlateLone[] => {
    const holes = mouths(b, (h) => !h.met);
    return holes.length ? [{ a: b.at, holes: holes.map((x) => x[1]) }] : [];
  });
  const bare = (loose: (p: PlatePiece) => boolean): NonNullable<PlateGoods['mouths']> => bodies.flatMap((b) => {
    const holes = mouths(b, (h) => !h.met || !!h.by?.every(loose));
    return holes.some(([h]) => h.met) ? [{ a: b.at, holes: holes.map(([h, x]) => ({ ...x, by: h.by ?? [] })) }] : [];
  });
  return { joins, lone, bare };
}
