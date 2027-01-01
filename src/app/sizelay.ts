/**
 * 590차: 가구 전체의 치수 도면(sizeview.ts)의 셈 — 어느 쪽을 앞으로 볼지, 전체 크기와 칸의 안쪽 치수를 재고, 앞 · 위 · 오른쪽에서 본 그림을 축척에 맞춰 종이에 놓는다(DOM 없음). 선과 가림은 convert/hide.ts.
 *
 * - 앞: 3D 보기의 「앞」(SketchUp의 앞쪽 보기)이다. 가구가 돌려져 놓여 있으면(세운 면의 넓이 반 넘게가 같은 각으로 돌아 있으면) 그 면에 맞춰 돌려서 그린다: 비스듬히 보면 폭과 깊이가 그 가구의 것이 아니다
 * - 전체 크기는 그린 것을 두른 상자다. 판과 각재만 두른 것이 다르면(손잡이 · 발) 그 축에 따로 적는다. 끝이 둥근 데이고 그 값이 원의 것이 아닐 수 있으면(SketchUp은 원을 꺾은선으로 그린다) 「≈」를 붙인다
 * - 칸: 모로 선 판(옆판 · 칸막이)과 누운 판(선반 · 밑판), 각재가 앞에서 볼 때 차지하는 네모에서, 서로 닿아 한 덩이인 것끼리 마주 본 두 면 사이를 잰다. 앞을 보는 판(문 · 뒤판)은 벽이 아니다.
 *   서랍처럼 닿지 않는 것은 제 덩이에서 따로 재므로 몸통의 안쪽 폭이 서랍 옆판에서 끊기지 않는다. 3 mm까지의 틈(핀에 얹은 선반)은 닿은 것으로 본다. 바닥에 선 덩이는 바닥에서 첫 판까지의 높이도 재고,
 *   덩이끼리의 사이(아래장과 벽장, 나란히 놓은 두 장)도 잰다. 판이 아니어도 위아래나 좌우로 곧게 뻗은 것(둥근 다리)은 앞에서 보면 꼭 네모라 벽으로 본다
 * - 616차: 가구를 나눈 것을 주면(Ask.unit) 가구마다의 폭을 앞에서 본 그림의 아래와 위에 한 줄로 이어 적는다(제안서). 바닥에 가까운 것은 아래, 위에 걸린 것은 위다
 * - 같은 두 면 사이는 한 번만 적는다. 그림에 자리가 없으면 적지 않고 그 수를 돌려준다
 * - 셈의 양: 띠(판의 끝에서 나눈 높이)마다 거기 놓인 판의 수. 이름 하나가 보는 자리는 스물 안쪽이다
 */
import type { P2 } from '../convert/dxf';
import { Boxes, linesOf, type Frame, type Line2, shapeOf, Weld } from '../convert/hide';
import { SCALES, Taken } from './drawlay';

type V3 = [number, number, number];
/** 부품 하나: 목록의 줄(판도 각재도 아니면 −1)과 삼각형(아홉 수씩, mm) */
export interface Body {
  row: number;
  tris: Float64Array;
  /** 616차: 부품들의 몇째인가(sizeview.ts gather) */
  part?: number;
}
export interface Ask {
  bodies: readonly Body[];
  /** 그려진 모서리와 숨겨 둔 모서리(여섯 수씩, mm) */
  edges: Float64Array;
  silent: Float64Array;
  /** 줄마다의 길이 · 폭 · 두께와 각재인가 */
  rows: readonly { size: readonly number[]; bar?: boolean }[];
  /** 3D 보기의 앞에서 반시계로 몇 번 돌아가 앞으로 볼까(1 = 오른쪽, 2 = 뒤, 3 = 왼쪽) */
  side: number;
  /** 돌려 놓인 가구를 그 면에 맞춘다 */
  align: boolean;
  /** 616차: 그 부품이 든 가구의 번호. 폭을 적지 않을 것이면 0 */
  unit?: (part: number) => number;
}
/** 두 면 사이: a에서 b까지, 그 사이가 비어 있는 데는 from에서 to까지 */
export interface Gap {
  a: number;
  b: number;
  from: number;
  to: number;
  /** 둥근 데에서 잰 것이라 어림이다 */
  about?: true;
}
export interface Plan {
  /** 가구가 돌아 있는 각(도, 반시계). 맞춘 것이 아니어도 */
  tilt: number;
  size: V3;
  /** 끝이 둥근 데라 어림인 축 */
  round: [boolean, boolean, boolean];
  /** 판과 각재만 두른 것: 축마다 시작과 끝. 전체와 같으면 null */
  own: [P2 | null, P2 | null, P2 | null];
  /** 앞 · 위 · 오른쪽(왼쪽 아래가 0, 0) */
  views: [Line2[], Line2[], Line2[]];
  /** 안쪽 폭과 안쪽 높이 */
  widths: Gap[];
  heights: Gap[];
  /** 앞에서 볼 때 모로 보이는 판: 두께의 축(0 폭 쪽 · 1 높이 쪽), 네모 */
  plates: { axis: 0 | 1; thick: number; box: [number, number, number, number] }[];
  /** 보는 방향에 비스듬히 놓여 줄어 보이는 부품의 수 */
  askew: number;
  /** 616차: 앞에서 본 가구마다의 두 끝(왼쪽부터). low: 바닥에 가까운 줄들, high: 위에 걸린 줄 */
  units?: { low: P2[][]; high: P2[][] };
}

const FRONT: Frame = [[1, 0, 0], [0, 0, 1], [0, -1, 0]];
const TOP: Frame = [[1, 0, 0], [0, 1, 0], [0, 0, 1]];
const RIGHT: Frame = [[0, 1, 0], [0, 0, 1], [1, 0, 0]];
/** 같은 면으로 볼 거리, 닿은 것으로 볼 틈(mm) */
const SAME = 0.05;
const TOUCH = 3;
/** 사이가 이보다 짧게 이어지면 칸이 아니다(상판이 옆으로 내민 데, 반선반의 두께만큼의 띠) */
const CELL = 40;
/** 판과 각재가 전체의 이만큼은 되어야 따로 적는다(상판만 판이고 다리가 둥근 식탁에 상판의 두께를 높이로 적지 않게) */
const MOST = 0.75;

/** 이보다 작은 각(도)은 반올림으로 본다 */
const NIL = 1e-3;
/** 세운 면들이 도는 각(도, −45~45). 한 각에 모인 넓이가 반이 되지 않으면 0 */
export function turnOf(bodies: readonly Body[]): number {
  const all: [deg: number, area: number][] = [];
  const bins = new Float64Array(360);
  let sum = 0;
  for (const { tris: t } of bodies)
    for (let k = 0; k < t.length; k += 9) {
      const [ux, uy, uz, wx, wy, wz] = [t[k + 3]! - t[k]!, t[k + 4]! - t[k + 1]!, t[k + 5]! - t[k + 2]!, t[k + 6]! - t[k]!, t[k + 7]! - t[k + 1]!, t[k + 8]! - t[k + 2]!];
      const [x, y, z] = [uy * wz - uz * wy, uz * wx - ux * wz, ux * wy - uy * wx];
      const flat = Math.hypot(x, y);
      if (!flat || Math.abs(z) > 0.01 * flat) continue;
      const deg = (Math.atan2(y, x) * 180) / Math.PI;
      const at = deg - 90 * Math.round(deg / 90);
      all.push([at, flat]);
      bins[Math.floor((at + 45) * 4) % 360]! += flat;
      sum += flat;
    }
  const near = (i: number): number => bins[(i + 359) % 360]! + bins[i]! + bins[(i + 1) % 360]!;
  let best = 0;
  for (let i = 1; i < 360; i++) if (near(i) > near(best)) best = i;
  if (!sum || near(best) < 0.5 * sum) return 0;
  const mid = (best + 0.5) / 4 - 45;
  let [area, turn] = [0, 0];
  for (const [deg, a] of all) {
    const d = deg - mid - 90 * Math.round((deg - mid) / 90);
    if (Math.abs(d) > 0.4) continue;
    area += a;
    turn += a * d;
  }
  const out = mid + (finer(all, mid) ?? turn / area);
  // 45°로 놓은 것은 어느 쪽으로 펴도 되지만 늘 같은 쪽이어야 한다: 반올림에 갈리면 같은 가구를 따로 셈한 앞(furniture.ts frontOf)과 도면이 90° 어긋난다(592차 검토)
  return Math.abs(out) < NIL ? 0 : out > 45 + NIL ? out - 90 : out <= -45 + NIL ? out + 90 : out;
}

/** 633차: 그 둘레(±0.4°)에서 가장 넓은 면들이 나란한 각. 반을 넘게 차지하는 각이 없으면 null: 그때는 모두의 평균이다. 끝을 0.6° 비스듬히 자른 상판이 든 장은 평균이 0.0025° 끌려가, 3 m 떨어진 상판의 변이 벽에서 0.13 mm 떨어진 것으로 보여 그 벽에 맞추지 않았다 */
function finer(all: readonly [deg: number, area: number][], mid: number): number | null {
  const [WIDE, STEP] = [0.4, 0.01];
  const bins = new Float64Array(2 * Math.round(WIDE / STEP) + 2);
  const near = all.flatMap(([deg, a]) => { const d = deg - mid - 90 * Math.round((deg - mid) / 90); return Math.abs(d) > WIDE ? [] : [[d, a] as const]; });
  let sum = 0;
  for (const [d, a] of near) { bins[1 + Math.floor((d + WIDE) / STEP)]! += a; sum += a; }
  let at = 1;
  const trio = (i: number): number => bins[i - 1]! + bins[i]! + (bins[i + 1] ?? 0);
  for (let i = 2; i < bins.length; i++) if (trio(i) > trio(at)) at = i;
  if (trio(at) < 0.51 * sum) return null;
  const from = (at - 2) * STEP - WIDE;
  let [area, turn] = [0, 0];
  for (const [d, a] of near) if (d >= from && d <= from + 3 * STEP) { area += a; turn += a * d; }
  return area ? turn / area : null;
}

type Box6 = [number, number, number, number, number, number];
function boxOf(t: Float64Array): Box6 {
  const b: Box6 = [Infinity, Infinity, Infinity, -Infinity, -Infinity, -Infinity];
  for (let k = 0; k < t.length; k++) {
    const c = k % 3;
    if (t[k]! < b[c]!) b[c] = t[k]!;
    if (t[k]! > b[c + 3]!) b[c + 3] = t[k]!;
  }
  return b;
}
const join = (l: readonly Box6[]): Box6 => l.reduce((a, b): Box6 => [Math.min(a[0], b[0]), Math.min(a[1], b[1]), Math.min(a[2], b[2]), Math.max(a[3], b[3]), Math.max(a[4], b[4]), Math.max(a[5], b[5])], [Infinity, Infinity, Infinity, -Infinity, -Infinity, -Infinity]);

/** 앞에서 본 네모: 가로 x0~x1, 높이 z0~z1, 깊이 v0~v1 */
interface Rect {
  x0: number;
  x1: number;
  z0: number;
  z1: number;
  v0: number;
  v1: number;
  /** 왼쪽 끝과 오른쪽 끝이 둥근 데라 어림이다 */
  left?: boolean;
  right?: boolean;
  /** 몇째 덩이인가 */
  lump?: number;
}
/** 틈을 메운다: 가로로 뻗은 것은 가로 끝을, 세로로 선 것은 세로 끝을 이웃한 면까지(3 mm까지) */
function close(rects: Rect[], ways: readonly (readonly [boolean, boolean])[]): void {
  const pad = TOUCH + SAME;
  const tree = new Boxes(Float32Array.from(rects.flatMap((r) => [r.x0 - pad, r.z0 - pad, r.x1 + pad, r.z1 + pad, 0])));
  const next = rects.map((r) => ({ ...r }));
  rects.forEach((r, i) => {
    tree.query(r.x0, r.z0, r.x1, r.z1, 0, (j) => {
      const o = rects[j]!;
      if (i === j || Math.min(r.v1, o.v1) - Math.max(r.v0, o.v0) < SAME) return;
      const n = next[i]!;
      if (ways[i]![0] && Math.min(r.z1, o.z1) - Math.max(r.z0, o.z0) > SAME) {
        if (r.x0 > o.x1 && r.x0 - o.x1 <= TOUCH) n.x0 = Math.min(n.x0, o.x1);
        if (r.x1 < o.x0 && o.x0 - r.x1 <= TOUCH) n.x1 = Math.max(n.x1, o.x0);
      }
      if (ways[i]![1] && Math.min(r.x1, o.x1) - Math.max(r.x0, o.x0) > SAME) {
        if (r.z0 > o.z1 && r.z0 - o.z1 <= TOUCH) n.z0 = Math.min(n.z0, o.z1);
        if (r.z1 < o.z0 && o.z0 - r.z1 <= TOUCH) n.z1 = Math.max(n.z1, o.z0);
      }
    });
  });
  next.forEach((r, i) => (rects[i] = r));
}
/** 서로 닿은 것끼리 */
function lumps(rects: readonly Rect[]): Rect[][] {
  const up = rects.map((_, i) => i);
  const root = (i: number): number => {
    while (up[i] !== i) i = up[i] = up[up[i]!]!;
    return i;
  };
  const tree = new Boxes(Float32Array.from(rects.flatMap((r) => [r.x0 - 1, r.z0 - 1, r.x1 + 1, r.z1 + 1, 0])));
  const meet = (a0: number, a1: number, b0: number, b1: number): boolean => Math.min(a1, b1) - Math.max(a0, b0) >= -SAME;
  rects.forEach((r, i) => tree.query(r.x0, r.z0, r.x1, r.z1, 0, (j) => {
    const o = rects[j]!;
    if (j > i && meet(r.x0, r.x1, o.x0, o.x1) && meet(r.z0, r.z1, o.z0, o.z1) && meet(r.v0, r.v1, o.v0, o.v1)) up[root(j)] = root(i);
  }));
  const by = new Map<number, Rect[]>();
  rects.forEach((r, i) => by.set(root(i), [...(by.get(root(i)) ?? []), r]));
  return [...by.values()];
}
/** 592차: 두 면의 자리로 사이를 찾는 표. 두 자리가 저마다 SAME 안이면 같은 사이다. 반올림한 자리만 견주면 0.1 mm 다른 두 칸이 하나가 되거나 끝수만 다른 한 칸이 둘로 갈린다 */
class Seats {
  private readonly by = new Map<string, Gap[]>();
  find({ a, b }: Pick<Gap, 'a' | 'b'>): Gap | undefined {
    const [i, j] = [Math.round(a / SAME), Math.round(b / SAME)];
    for (let u = i - 1; u <= i + 1; u++)
      for (let v = j - 1; v <= j + 1; v++) for (const g of this.by.get(`${u},${v}`) ?? []) if (Math.abs(g.a - a) <= SAME && Math.abs(g.b - b) <= SAME) return g;
    return undefined;
  }
  add(g: Gap): void {
    const key = `${Math.round(g.a / SAME)},${Math.round(g.b / SAME)}`;
    const l = this.by.get(key);
    if (l) l.push(g);
    else this.by.set(key, [g]);
  }
}
/** 높이의 띠마다 가로로 이웃한 두 네모 사이. 같은 사이가 이어지면 하나로. pair: 재지 않을 짝을 거른다 */
function gapsOf(rects: readonly Rect[], pair: (a: Rect, b: Rect) => boolean = () => true): Gap[] {
  const levels: number[] = [];
  for (const z of rects.flatMap((r) => [r.z0, r.z1]).sort((a, b) => a - b)) if (!levels.length || z - levels.at(-1)! > SAME) levels.push(z);
  const starts = [...rects].sort((a, b) => a.z0 - b.z0);
  const out: Gap[] = [];
  let open = new Seats();
  let active: Rect[] = [];
  let next = 0;
  for (let i = 0; i + 1 < levels.length; i++) {
    const [lo, hi] = [levels[i]!, levels[i + 1]!];
    const mid = (lo + hi) / 2;
    active = active.filter((r) => r.z1 > mid);
    for (; next < starts.length && starts[next]!.z0 < mid; next++) {
      const r = starts[next]!;
      if (r.z1 <= mid) continue;
      let at = active.length;
      while (at && active[at - 1]!.x0 > r.x0) at--;
      active.splice(at, 0, r);
    }
    const now = new Seats();
    let last: Rect | null = null;
    for (const r of active) {
      // 마주 보는 두 면이라야 한다(앞뒤로 어긋난 것은 사이가 아니다)
      if (last && r.x0 - last.x1 > SAME && Math.min(last.v1, r.v1) - Math.max(last.v0, r.v0) > SAME && pair(last, r)) {
        const had = open.find({ a: last.x1, b: r.x0 });
        if (had) had.to = hi;
        const g = had ?? { a: last.x1, b: r.x0, from: lo, to: hi, ...(last.right || r.left ? { about: true as const } : {}) };
        if (!had) out.push(g);
        now.add(g);
      }
      if (!last || r.x1 > last.x1) last = r;
    }
    open = now;
  }
  return out;
}
/** 같은 두 면 사이는 가장 길게 이어진 데 하나만 */
function once(l: readonly Gap[]): Gap[] {
  const seats = new Seats();
  const best: Gap[] = [];
  // 긴 것부터 보므로 먼저 든 것이 남을 것이다
  for (const g of l.filter((x) => x.to - x.from >= CELL && x.b - x.a > TOUCH).sort((p, q) => q.to - q.from - (p.to - p.from))) {
    if (seats.find(g)) continue;
    seats.add(g);
    best.push(g);
  }
  return best.sort((p, q) => (q.b - q.a) * (q.to - q.from) - (p.b - p.a) * (p.to - p.from));
}

/** 보는 방향에 비스듬히 놓인 것인가: 면적의 큰 몫이 축과 나란하지 않은 한 방향을 본다. 둥근 것은 방향이 흩어져 있어 아니다 */
function slanted(t: Float64Array): boolean {
  const by = new Map<string, { area: number; off: boolean }>();
  for (let k = 0; k < t.length; k += 9) {
    const [ux, uy, uz, wx, wy, wz] = [t[k + 3]! - t[k]!, t[k + 4]! - t[k + 1]!, t[k + 5]! - t[k + 2]!, t[k + 6]! - t[k]!, t[k + 7]! - t[k + 1]!, t[k + 8]! - t[k + 2]!];
    const n = [uy * wz - uz * wy, uz * wx - ux * wz, ux * wy - uy * wx];
    const area = Math.hypot(...n);
    if (!area) continue;
    const u = n.map((v) => v / area);
    const first = u.find((v) => Math.abs(v) > 0.01)!;
    const key = u.map((v) => Math.round((50 * v) / Math.sign(first)) || 0).join();
    const had = by.get(key);
    if (had) had.area += area;
    else by.set(key, { area, off: !u.some((v) => Math.abs(v) > 1 - 1e-6) });
  }
  const [main, ...rest] = [...by.values()].sort((a, b) => b.area - a.area);
  const sum = rest.reduce((s, x) => s + x.area, 0);
  return !!main && (main.off && main.area > 0.2 * (sum + main.area) || rest.some((x) => x.off && x.area > 0.2 * sum));
}
/** 그 축으로 곧게 뻗었는가: 점이 모두 두 끝에 있다 */
const straight = (t: Float64Array, axis: number, lo: number, hi: number): boolean => {
  for (let k = axis; k < t.length; k += 3) if (t[k]! - lo > SAME && hi - t[k]! > SAME) return false;
  return true;
};

/** 그 축의 끝이 둥근 데라 어림인가: 끝에 놓인 점이 모두 부드럽게 이어진 면의 점이고, 원의 끝에 꼭 놓인 점도 곧은 변도 없다 */
function roundEnd(bodies: readonly Float64Array[], { weld, normals, tol }: { weld: Weld; normals: V3[][]; tol: number }, axis: number, end: number): boolean {
  const seen = new Set<number>();
  for (const t of bodies)
    for (let k = axis; k < t.length; k += 3)
      if (Math.abs(t[k]! - end) < 2 * tol) {
        const id = weld.id(t[k - axis]!, t[k - axis + 1]!, t[k - axis + 2]!);
        if (id >= normals.length) return false;
        seen.add(id);
      }
  const from = (i: number, j: number): V3 => [0, 1, 2].map((c) => weld.at[3 * j + c]! - weld.at[3 * i + c]!) as V3;
  const dot = (a: V3, b: V3): number => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  for (const id of seen) {
    const l = normals[id]!;
    const facing = l.map((n) => Math.abs(n[axis]!));
    const [lo, hi] = [facing.reduce((a, b) => Math.min(a, b)), facing.reduce((a, b) => Math.max(a, b))];
    // 꼭짓점이 원의 끝에 놓였으면 두 면이 고르게 벌어진다: 그 값은 원의 것이다
    if (hi - lo < 1e-3) return false;
    // 끝에 납작한 면이 있으면 원을 나눈 한 칸인지, 곧은 변인지(모서리만 둥글린 판) 본다: 휜 쪽으로 이웃한 칸보다 길면 곧은 변이다
    const k = facing.findIndex((v, i) => v > 1 - 1e-7 && facing[i ^ 1]! < 1 - 1e-7);
    if (k < 0) continue;
    const [m, n] = [l[k]!, l[k ^ 1]!];
    const line: V3 = [m[1] * n[2] - m[2] * n[1], m[2] * n[0] - m[0] * n[2], m[0] * n[1] - m[1] * n[0]];
    const far = Math.hypot(...line);
    const off = (j: number): [along: number, across: number] => {
      const d = from(id, j);
      const along = Math.abs(dot(d, line)) / far;
      return [along, Math.sqrt(Math.max(0, dot(d, d) - along * along))];
    };
    let [wide, next] = [0, Infinity];
    for (const j of seen) wide = Math.max(wide, off(j)[1]);
    for (let j = 0; j < normals.length; j++) {
      if (seen.has(j)) continue;
      const [along, across] = off(j);
      if (along < 4 * tol) next = Math.min(next, across);
    }
    if (wide > 1.5 * next) return false;
  }
  return seen.size > 0;
}

/** 모형을 재고 세 방향의 선을 낸다. 조금씩 나눠 돈다 */
export function* planOf(ask: Ask): Generator<void, Plan> {
  const tilt = turnOf(ask.bodies);
  yield;
  const quarter = ((ask.side % 4) + 4) % 4;
  const turn = ask.align ? (tilt * Math.PI) / 180 : 0;
  // 네 쪽은 꼭 맞는 값으로(sin 180°의 끝수가 남지 않게)
  const [c, s] = [[Math.cos(turn), Math.sin(turn)], [-Math.sin(turn), Math.cos(turn)], [-Math.cos(turn), -Math.sin(turn)], [Math.sin(turn), -Math.cos(turn)]][quarter] as P2;
  const place = (a: Float64Array): Float64Array => {
    const out = new Float64Array(a.length);
    for (let k = 0; k < a.length; k += 3) {
      out[k] = c * a[k]! + s * a[k + 1]!;
      out[k + 1] = c * a[k + 1]! - s * a[k]!;
      out[k + 2] = a[k + 2]!;
    }
    return out;
  };
  const tris = ask.bodies.map((b) => place(b.tris));
  const boxes = tris.map(boxOf);
  const all = join(boxes);
  /** 전체의 왼쪽 앞 아래를 0으로 */
  const home = (a: Float64Array): Float64Array => {
    for (let k = 0; k < a.length; k++) a[k]! -= all[k % 3]!;
    return a;
  };
  tris.forEach(home);
  for (const b of boxes) for (let k = 0; k < 6; k++) b[k]! -= all[k % 3]!;
  yield;
  const shape = yield* shapeOf(tris, home(place(ask.edges)), home(place(ask.silent)));
  const views = [] as Line2[][];
  for (const f of [FRONT, TOP, RIGHT]) views.push(yield* linesOf(shape, f));
  const size: V3 = [all[3] - all[0], all[4] - all[1], all[5] - all[2]];

  // ── 둥근 끝 ──
  const weld = new Weld(shape.tol);
  const normals: V3[][] = [];
  for (const { p, normals: l } of shape.round) {
    const id = weld.id(p[0], p[1], p[2]);
    normals[id] = [...(normals[id] ?? []), ...l.map((n): V3 => [n[0], n[1], n[2]])];
  }
  const points = { weld, normals, tol: shape.tol };
  const round: [boolean, boolean, boolean] = [false, false, false];
  for (const axis of [0, 1, 2])
    for (const end of [0, size[axis]!]) {
      round[axis] ||= roundEnd(tris, points, axis, end);
      yield;
    }

  // ── 판과 각재 ──
  const rects: Rect[] = [];
  const ways: [boolean, boolean][] = [];
  const plates: Plan['plates'] = [];
  let askew = 0;
  for (const [i, { row }] of ask.bodies.entries()) {
    if (i % 64 === 63) yield;
    const [r, b, t] = [row < 0 ? null : ask.rows[row]!, boxes[i]!, tris[i]!];
    const d = [b[3] - b[0], b[4] - b[1], b[5] - b[2]] as V3;
    const [own, laid] = [[...(r?.size ?? [])], [...d]].map((l) => l.sort((x, y) => x - y)) as [number[], number[]];
    // 크기가 목록과 같으면 축에 나란히 놓인 것이다
    const fits = !!r && own.every((v, k) => Math.abs(v - laid[k]!) <= 0.2);
    if (r && !fits && slanted(t)) {
      askew++;
      continue;
    }
    const thin = d[0] <= d[1] && d[0] <= d[2] ? 0 : d[1] <= d[2] ? 1 : 2;
    if (r && !r.bar && thin === 1) continue;
    const upright = !fits && straight(t, 2, b[2], b[5]);
    if (!fits && !upright && !straight(t, 0, b[0], b[3])) continue;
    const about = (end: number): boolean => upright && roundEnd([t], points, 0, end);
    rects.push({ x0: b[0], x1: b[3], z0: b[2], z1: b[5], v0: b[1], v1: b[4], ...(about(b[0]) ? { left: true } : {}), ...(about(b[3]) ? { right: true } : {}) });
    const plate = !!r && !r.bar;
    ways.push([!plate || thin === 2, !plate || thin === 0]);
    if (plate) plates.push({ axis: thin ? 1 : 0, thick: d[thin]!, box: [b[0], b[2], b[3], b[5]] });
  }
  close(rects, ways);
  let [widths, heights]: [Gap[], Gap[]] = [[], []];
  const flip = (r: Rect): Rect => ({ x0: r.z0, x1: r.z1, z0: r.x0, z1: r.x1, v0: r.v0, v1: r.v1, ...(r.lump === undefined ? {} : { lump: r.lump }) });
  const own = lumps(rects);
  const hulls: Rect[] = [];
  for (const l of own) {
    yield;
    for (const r of l) r.lump = hulls.length;
    hulls.push(l.reduce((m, r) => ({ x0: Math.min(m.x0, r.x0), x1: Math.max(m.x1, r.x1), z0: Math.min(m.z0, r.z0), z1: Math.max(m.z1, r.z1), v0: Math.min(m.v0, r.v0), v1: Math.max(m.v1, r.v1) })));
    if (l.length < 2) continue;
    widths = widths.concat(gapsOf(l));
    const b = hulls.at(-1)!;
    const floor: Rect[] = b.z0 < SAME ? [{ x0: b.x0, x1: b.x1, z0: -1, z1: 0, v0: -Infinity, v1: Infinity }] : [];
    heights = heights.concat(gapsOf([...l, ...floor].map(flip)));
  }
  // 덩이끼리의 사이. 앞에서 볼 때 다른 덩이의 안에 든 것(몸통 속의 서랍, 문의 손잡이)은 뺀다
  if (own.length > 1) {
    const tree = new Boxes(Float32Array.from(hulls.flatMap((r) => [r.x0 - 1, r.z0 - 1, r.x1 + 1, r.z1 + 1, 0])));
    const top = own.filter((_, i) => {
      const a = hulls[i]!;
      let held = false;
      tree.query(a.x0, a.z0, a.x1, a.z1, 0, (j) => {
        const b = hulls[j]!;
        const inside = i !== j && a.x0 >= b.x0 - SAME && a.x1 <= b.x1 + SAME && a.z0 >= b.z0 - SAME && a.z1 <= b.z1 + SAME;
        // 앞뒤로 나란한 같은 크기의 둘은 서로의 안이다: 하나는 남긴다
        return (held ||= inside && ((a.x1 - a.x0) * (a.z1 - a.z0) < (b.x1 - b.x0) * (b.z1 - b.z0) - 1 || j < i));
      });
      return !held;
    });
    yield;
    const all = top.flat();
    const apart = (a: Rect, b: Rect): boolean => a.lump !== b.lump;
    widths = widths.concat(gapsOf(all, apart));
    heights = heights.concat(gapsOf(all.map(flip), apart));
  }
  const held = join(boxes.filter((_, i) => ask.bodies[i]!.row >= 0));
  const most = [0, 1, 2].every((k) => held[k + 3]! - held[k]! >= MOST * size[k]!);
  const alone = [0, 1, 2].map((k): P2 | null => (!most || (held[k]! < SAME && held[k + 3]! > size[k]! - SAME) ? null : [held[k]!, held[k + 3]!])) as Plan['own'];
  const units = ask.unit && unitsOf(ask.bodies, ask.unit, boxes);
  return { tilt, size, round, own: alone, views: views as Plan['views'], widths: once(widths), heights: once(heights), plates, askew, ...(units ? { units } : {}) };
}

/** 이만큼 높이 뜬 것은 걸린 것이고(install.ts와 같다), 앞면이 이만큼 앞뒤로 떨어지면 다른 줄이다(mm) */
const [HUNG, APART] = [200, 300];
/** 가구마다의 두 끝을 겹치지 않는 줄로. 하나뿐이면 전체의 폭과 같으므로 없다 */
function unitsOf(bodies: readonly Body[], unit: (part: number) => number, boxes: readonly Box6[]): Plan['units'] {
  const by = new Map<number, Box6>();
  bodies.forEach(({ part }, i) => { const no = part === undefined ? 0 : unit(part); if (no) { const had = by.get(no); by.set(no, had ? join([had, boxes[i]!]) : boxes[i]!); } });
  if (by.size < 2) return undefined;
  const lines = (l: readonly Box6[]): P2[][] => {
    const out: { y: number; row: P2[] }[] = [];
    // 앞에 놓인 것부터. 앞뒤로 떨어진 것(섬과 벽의 장)은 저마다의 줄이다
    for (const b of [...l].sort((p, q) => p[1] - q[1] || p[0] - q[0])) {
      const had = out.find((r) => b[1] - r.y < APART && r.row.every(([x0, x1]) => Math.min(x1, b[3]) - Math.max(x0, b[0]) < 0.5));
      if (had) had.row.push([b[0], b[3]]);
      else out.push({ y: b[1], row: [[b[0], b[3]]] });
    }
    return out.map((r) => r.row.sort((p, q) => p[0] - q[0]));
  };
  const all = [...by.values()];
  return { low: lines(all.filter((b) => b[2] <= HUNG)), high: lines(all.filter((b) => b[2] > HUNG)) };
}

// ───────────────────────── 종이 ─────────────────────────

export interface Word {
  /** 가운데의 자리 */
  at: P2;
  tall: number;
  text: string;
  /** 왼쪽으로 눕혀 아래에서 위로 읽는다 */
  turned?: true;
}
/** 종이의 mm(왼쪽 아래가 0, 0 — y는 위로). 선은 네 수씩 */
export interface Sheet {
  scale: number;
  size: P2;
  solid: number[];
  dashed: number[];
  dims: number[];
  words: Word[];
  /** 자리가 없어 적지 못한 안쪽 치수와, 가린 선을 끄고 있어 적지 않은 것 */
  lost: number;
  unseen: number;
  /** 591차: 자리가 없어 적지 못한 칸의 안쪽 치수(판 두께는 그림 아래에 모두 적으므로 넣지 않는다) */
  missed: { axis: 0 | 1; gap: Gap }[];
  /** 616차: 자리가 없어 적지 못한 가구의 폭의 수 */
  narrow: number;
}
/** 치수의 글 높이, 그림의 이름, 한 줄의 자리, 그림 사이(mm) */
const [TALL, CAP, ROW, GAPX, BETWEEN] = [2.6, 3, 7, 13, 11];
const wideOf = (s: string, tall: number): number => 0.62 * tall * s.length;

const lineTo = (l: number[], [a, b]: P2, [c, d]: P2): void => {
  l.push(a, b, c, d);
};

/** 종이의 자리(폭 · 높이 mm)에 세 그림을 놓는다. names: 세 그림의 이름, n: 길이의 글 */
export function sheetOf(p: Plan, [w, h]: P2, hidden: boolean, names: readonly [string, string, string], n: (mm: number) => string): Sheet {
  const [W, D, H] = p.size;
  const more = [Math.max(p.own[1] ? 2 : 1, (p.own[0] ? 2 : 1) + (p.units?.low.length ?? 0)), p.own[2] ? 2 : 1] as const;
  const GAPY = BETWEEN + ROW * (p.units?.high.length ?? 0);
  const [left, low] = [3 + ROW * more[1], 3 + ROW * more[0]];
  const need = Math.max((W + D) / (w - left - GAPX - 3), (D + H) / (h - low - GAPY - CAP - 4));
  const scale = SCALES.find((s) => s >= need - 1e-9) ?? Math.ceil(need / 1000) * 1000;
  const [k, sheet]: [number, Sheet] = [1 / scale, { scale, size: [left + (W + D) / scale + GAPX + 3, low + (H + D) / scale + GAPY + CAP + 4], solid: [], dashed: [], dims: [], words: [], lost: 0, unseen: 0, missed: [], narrow: 0 }];
  const at: [P2, P2, P2] = [[left, low], [left, low + H * k + GAPY], [left + W * k + GAPX, low]];
  const drawn = new Taken();
  p.views.forEach((l, i) => {
    const [x, y] = at[i]!;
    for (const { a, b, hidden: hid } of l) {
      if (hid && !hidden) continue;
      const q = [x + a[0] * k, y + a[1] * k, x + b[0] * k, y + b[1] * k] as const;
      lineTo(hid ? sheet.dashed : sheet.solid, [q[0], q[1]], [q[2], q[3]]);
      if (!i) drawn.add([Math.min(q[0], q[2]) - 0.1, Math.min(q[1], q[3]) - 0.1, Math.max(q[0], q[2]) + 0.1, Math.max(q[1], q[3]) + 0.1], false);
    }
  });
  const [high, deep] = [[H, D, H], [W, W, D]];
  const words = new Taken();
  /** 앞에서 본 그림의 이름이 끝나는 데 */
  let past = 0;
  names.forEach((text, i) => {
    // 한글과 한자는 높이만큼 넓다
    const half = (CAP * [...text].reduce((v, ch) => v + (ch.codePointAt(0)! >= 0x1100 ? 1 : 0.65), 0)) / 2;
    let x = at[i]![0] + Math.max((deep[i]! * k) / 2, half);
    if (i === 2) {
      // 얇은 가구의 오른쪽 그림은 이름보다 좁다: 앞의 이름과 겹치지 않게 비키고, 종이가 남으면 넓히고, 모자라면 왼쪽으로 당긴다
      x = Math.max(at[2][0] + (D * k) / 2, past + 2 + half);
      sheet.size[0] = Math.max(sheet.size[0], Math.min(w, x + half + 0.5));
      x = Math.min(x, sheet.size[0] - half - 0.5);
    } else if (!i) past = x + half;
    const c: P2 = [x, at[i]![1] + high[i]! * k + 1.5 + CAP / 2];
    sheet.words.push({ at: c, tall: CAP, text });
    words.add([c[0] - half, c[1] - CAP / 2, c[0] + half, c[1] + CAP / 2], true);
  });

  // ── 치수선 ──
  const rules = new Taken();
  /** 길이 쪽이 가로(0)인가 세로(1)인가에 따라 자리를 바꾼다 */
  const xy = (axis: 0 | 1, u: number, v: number): P2 => (axis ? [v, u] : [u, v]);
  const stroke = (a: P2, b: P2): void => {
    lineTo(sheet.dims, a, b);
    rules.add([Math.min(a[0], b[0]) - 0.2, Math.min(a[1], b[1]) - 0.2, Math.max(a[0], b[0]) + 0.2, Math.max(a[1], b[1]) + 0.2], true);
  };
  /** 화살 끝: u에서 to 쪽으로 벌어진다 */
  const tip = (axis: 0 | 1, u: number, v: number, to: 1 | -1, short: boolean): void => {
    if (short) lineTo(sheet.dims, xy(axis, u - 0.7, v - 0.7), xy(axis, u + 0.7, v + 0.7));
    else for (const side of [1, -1]) lineTo(sheet.dims, xy(axis, u, v), xy(axis, u + 1.7 * to, v + 0.5 * side));
  };
  const boxAt = ([x, y]: P2, text: string, axis: 0 | 1): readonly [number, number, number, number] => {
    const [a, b] = [wideOf(text, TALL) / 2 + 0.2, TALL / 2 + 0.1];
    return axis ? [x - b, y - a, x + b, y + a] : [x - a, y - b, x + a, y + b];
  };
  const write = (c: P2, text: string, axis: 0 | 1): void => {
    words.add(boxAt(c, text, axis), true);
    sheet.words.push({ at: c, tall: TALL, text, ...(axis ? { turned: true as const } : {}) });
  };
  /** 글의 가운데: 가로 치수는 선의 위에, 세로 치수는 선의 왼쪽에 */
  const over = (axis: 0 | 1, u: number, v: number): P2 => xy(axis, u, axis ? v - TALL / 2 - 0.6 : v + TALL / 2 + 0.6);
  /** 그림 밖의 치수. from: 도형의 끝(이음선이 시작하는 데) */
  const outer = (axis: 0 | 1, a: number, b: number, v: number, from: number, text: string): void => {
    for (const u of [a, b]) stroke(xy(axis, u, from - 1), xy(axis, u, v - 1));
    stroke(xy(axis, a, v), xy(axis, b, v));
    const short = b - a < 5;
    tip(axis, a, v, 1, short);
    tip(axis, b, v, -1, short);
    const wide = wideOf(text, TALL);
    write(over(axis, b - a > wide ? (a + b) / 2 : b + wide / 2 + 1, v), text, axis);
  };
  const say = (mm: number, axis: number): string => `${p.round[axis] ? '≈ ' : ''}${n(mm)}`;
  for (const [i, axis, view] of [[0, 0, 0], [2, 1, 0], [1, 0, 2]] as const) {
    const o = at[view]!;
    const [u, v] = [o[axis], o[1 - axis]!];
    const own = p.own[i];
    const under = i ? 0 : ROW * (p.units?.low.length ?? 0);
    if (own) outer(axis, u + own[0] * k, u + own[1] * k, v - under - ROW, v, n(own[1] - own[0]));
    outer(axis, u, u + p.size[i]! * k, v - under - ROW * (own ? 2 : 1), v, say(p.size[i]!, i));
  }
  // ── 616차: 가구마다의 폭 ──
  const each = (row: readonly P2[], v: number, from: number): void => {
    const u = at[0][0];
    for (const [a, b] of row) {
      const [x, y] = [u + a * k, u + b * k];
      for (const q of [x, y]) stroke([q, from], [q, v + (v < from ? -1 : 1)]);
      stroke([x, v], [y, v]);
      tip(0, x, v, 1, y - x < 5);
      tip(0, y, v, -1, y - x < 5);
      const text = n(b - a);
      const wide = wideOf(text, TALL);
      // 좁은 장은 글을 세워 선 아래에
      const down: P2 = [(x + y) / 2, v - wide / 2 - 0.7];
      if (y - x > wide + 0.4) write(over(0, (x + y) / 2, v), text, 0);
      else if (wide <= ROW - 1 && y - x > TALL && words.hits(boxAt(down, text, 1)) !== null) write(down, text, 1);
      else sheet.narrow++;
    }
  };
  p.units?.low.forEach((row, i) => each(row, at[0][1] - ROW * (i + 1), at[0][1] - 1));
  p.units?.high.forEach((row, i) => each(row, at[0][1] + H * k + 1.5 + CAP + ROW * i + 2.6, at[0][1] + H * k + 1));

  // ── 앞에서 본 그림의 안쪽 ──
  const [ox, oy] = at[0];
  /** 가린 선을 그리지 않을 때: 그 면이 보이는가 */
  const plain = hidden ? null : p.views[0].filter((l) => !l.hidden);
  const shown = (axis: 0 | 1, u: number, from: number, to: number): boolean => !plain || plain.some(({ a, b }) => Math.abs(a[axis]! - u) < 2 * SAME && Math.abs(b[axis]! - u) < 2 * SAME && Math.min(Math.max(a[1 - axis]!, b[1 - axis]!), to) - Math.max(Math.min(a[1 - axis]!, b[1 - axis]!), from) > 1);
  /** 글과 선이 다른 것과 겹치지 않는 자리 가운데 도형의 선을 가장 적게 가리는 것 */
  const seat = (axis: 0 | 1, text: string, tries: readonly { u: number; v: number; line: readonly [number, number][] }[]): (typeof tries)[number] | null => {
    let [best, least] = [null as (typeof tries)[number] | null, Infinity];
    for (const t of tries) {
      const b = boxAt(over(axis, t.u, t.v), text, axis);
      if (words.hits(b) === null || rules.hits(b) === null) continue;
      if (t.line.some(([a, c]) => { const [q, r] = [xy(axis, a, t.v - 0.3), xy(axis, c, t.v + 0.3)]; return words.hits([q[0], q[1], r[0], r[1]]) === null; })) continue;
      const hits = drawn.hits(b) ?? 0;
      if (hits < least) [best, least] = [t, hits];
      if (!hits) break;
    }
    return best;
  };
  const inner = (axis: 0 | 1, g: Gap): void => {
    if (!shown(axis, g.a, g.from, g.to) || !shown(axis, g.b, g.from, g.to)) return void sheet.unseen++;
    const [o, q] = axis ? [oy, ox] : [ox, oy];
    const [a, b, from, to] = [o + g.a * k, o + g.b * k, q + g.from * k, q + g.to * k];
    const text = `${g.about ? '≈ ' : ''}${n(g.b - g.a)}`;
    const wide = wideOf(text, TALL);
    const room = TALL + 1.2;
    const vs = to - from > room + 0.6 ? [0.5, 0.3, 0.7, 0.15, 0.85, 0.4, 0.6].map((t) => from + (axis ? room : 0.4) + t * (to - from - room - 0.4)) : [];
    const found = b - a > wide + 0.4 ? seat(axis, text, vs.flatMap((v) => [0.5, 0.25, 0.75].flatMap((t) => (t === 0.5 || (b - a) / 4 > wide / 2 + 0.3 ? [{ u: a + t * (b - a), v, line: [[a, b] as [number, number]] }] : [])))) : null;
    if (!found) {
      sheet.lost++;
      sheet.missed.push({ axis, gap: g });
      return;
    }
    stroke(xy(axis, a, found.v), xy(axis, b, found.v));
    const short = b - a < 5;
    tip(axis, a, found.v, 1, short);
    tip(axis, b, found.v, -1, short);
    write(over(axis, found.u, found.v), text, axis);
  };
  for (let i = 0; i < Math.max(p.widths.length, p.heights.length); i++) {
    if (p.widths[i]) inner(0, p.widths[i]!);
    if (p.heights[i]) inner(1, p.heights[i]!);
  }
  // 판 두께: 방향과 두께마다 한 번, 두 바깥에서 가리키는 화살로
  const thick = new Map<string, Plan['plates']>();
  for (const x of p.plates) {
    const key = `${x.axis}|${n(x.thick)}`;
    thick.set(key, [...(thick.get(key) ?? []), x]);
  }
  for (const l of thick.values()) {
    const { axis } = l[0]!;
    const seen = l.map(({ box }) => ({ a: box[axis]!, b: box[axis + 2]!, from: box[1 - axis]!, to: box[3 - axis]! })).filter((g) => shown(axis, g.a, g.from, g.to) && shown(axis, g.b, g.from, g.to));
    if (!seen.length) {
      sheet.unseen++;
      continue;
    }
    const text = n(l[0]!.thick);
    const wide = wideOf(text, TALL);
    const [o, q] = axis ? [oy, ox] : [ox, oy];
    let found: { u: number; v: number; line: readonly [number, number][] } | null = null;
    let ends: P2 = [0, 0];
    for (const g of seen.sort((x, y) => y.to - y.from - (x.to - x.from)).slice(0, 12)) {
      const [a, b] = [o + g.a * k, o + g.b * k];
      ends = [a, b];
      found = seat(axis, text, [0.12, 0.88, 0.25, 0.75, 0.4, 0.6].flatMap((t) => [1, -1].map((side) => ({ u: side > 0 ? b + 1.5 + wide / 2 : a - 1.5 - wide / 2, v: q + (g.from + t * (g.to - g.from)) * k, line: [[side > 0 ? a - 3 : a - 2.5 - wide, a], [b, side > 0 ? b + 2.5 + wide : b + 3]] as [number, number][] }))));
      if (found) break;
    }
    if (!found) {
      sheet.lost++;
      continue;
    }
    for (const [a, b] of found.line) stroke(xy(axis, a, found.v), xy(axis, b, found.v));
    tip(axis, ends[0], found.v, -1, false);
    tip(axis, ends[1], found.v, 1, false);
    write(over(axis, found.u, found.v), text, axis);
  }
  return sheet;
}
