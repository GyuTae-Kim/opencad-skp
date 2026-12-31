/**
 * 631차: 벽에 다는 장의 고정(순수 셈, DOM 없음) — 장과 속에 넣을 물건의 무게가 고정 하나하나를 얼마나 끌어내리고 벽에서 뽑는지, 넣은 표의 값으로 몇 개가 들고 어디에 놓을 수 있는지. 무게와 문을 연 자세는 bearjob.ts의 것이고, 벽과 바닥은 설치도(install.ts)의 것이다. 화면은 hangview.ts, 그림과 종이는 hangpaper.ts, 기억은 hangstore.ts다.
 * 전에는 장과 물건의 무게를 어림하고, 벽 속의 각재에 닿는 자리와 나사의 수를 사람이 셈해 벽에 먹줄을 쳤다.
 *
 * - 견디는 값과 여유는 사람이 넣은 것만 쓴다. 비었으면 셈하지 않고 무엇이 비었는지 준다(lacks). 벽의 재료가 견디는지는 보지 않는다
 * - 힘: 장은 휘지 않는 한 몸이고 뒤의 아래 변을 벽에 대고 돈다. 뽑는 힘은 아래 변에서의 높이에 비례한다(위의 것이 더 진다). 아래로 끄는 힘은 고르게 나누고, 무게중심이 고정들의 가운데에서 벗어난 만큼을 멀리 있는 것에 더한다. 고정이 둘이면 지렛대의 셈과 같다(619차)
 * - 결정(2026-12-28 — 원칙: 떨어지는 쪽으로 틀리지 않는다): 한 고정이 두 힘을 함께 받으므로, 견디는 값에 견준 두 몫을 더한 것이 1을 넘지 않아야 한다
 * - 놓을 수 있는 데: 나사는 벽에 닿는 판(가로대, 덧댄 판, 벽에 붙은 뒤판)을 지나는 데만이고, 지나는 판의 어느 끝에서도 넣은 거리만큼 안이다. 벽에서 뜬 뒤판에는 놓지 않는다. 걸이는 세운 판의 안쪽 곁, 걸이 레일은 장의 폭 안이다. 각재가 있는 벽이면 각재의 가운데에만 놓는다
 * - 개수: 가로로 둘부터 늘려 처음으로 드는 수다. 각재처럼 자리가 정해진 것은 모든 나눔을 대어 보고, 어디나 놓는 벽은 두 끝에서부터 고르게 벌린다
 * - 일의 양: 장마다 벽에 가까운 판의 칸 수 × 판의 삼각형, 자리의 나눔(열둘까지 2의 거듭제곱, 넘으면 하나씩 옮겨 봄) × 자세 다섯
 */
import type { Lying } from '../convert/bears';
import type { Drawer, Hinge } from '../convert/clash';
import type { V3 } from '../convert/remesh';
import { G } from '../convert/tip';
import { type Frame, runsAt, type Seen, seenIn } from '../convert/unmake';
import { type BearAsk, type Pose, sagAll, type Sagged, tipAll, type Tipped } from './bearjob';
import { type Model, settled } from './checkjob';
import type { FurnView } from './furnview';
import type { Layout } from './install';
import type { Fix, Goods, HangBook, N, Studs } from './hangstore';
import type { PlateList } from './protocol';
import { actsOf, type Way } from '../convert/slides';

const [U, V, Z] = [0, 1, 2] as const;
/** 벽에 닿은 것으로 볼 틈, 이어 붙은 것으로 볼 틈(mm) */
const [TIGHT, SEAM] = [1, 1];
/** 이보다 두껍게 이어지면 선반이나 칸막이가 앞을 막은 데다: 나사를 박지 못한다 */
const DEEP = 60;
/** 벽에 가까운 판으로 볼 거리, 세운 판으로 볼 가장 두껍고 낮은 것, 비스듬한 판을 나눠 볼 칸(mm) */
const [NEAR, POST, FINE] = [80, [60, 150], 8] as const;
/** 물건을 싣지 않는 윗판으로 볼 위 끝에서의 거리, 나란히 닿은 장으로 볼 틈 */
const [LID, BESIDE] = [60, 3];
/** 작은 서랍의 널로 볼 가장 두꺼운 것과, 바닥 널의 변에 닿은 것으로 볼 틈(mm) */
const [THIN, EDGE] = [40, 12];
/** 모든 나눔을 대어 볼 자리의 수 */
const EVERY = 12;
/** 문을 여는 쪽의 차례 */
const WAYS: readonly Hinge[] = ['left', 'right', 'up', 'down'];
/** 자세마다, 그 장에 없으면 대신할 자세의 차례 */
const LIKE: Readonly<Record<Pose, readonly Pose[]>> = { shut: ['shut'], doors: ['doors', 'shut'], one: ['one', 'shut'], drawers: ['drawers', 'one', 'shut'], all: ['all', 'drawers', 'one', 'doors', 'shut'] };
const dot = (a: ArrayLike<number>, b: ArrayLike<number>): number => a[0]! * b[0]! + a[1]! * b[1]! + a[2]! * b[2]!;

/** 힘 하나(N)와 자리: 벽을 따라, 벽에서 앞으로 */
export interface Pull {
  n: number;
  u: number;
  v: number;
}
/** 고정의 자리: 벽을 따라, 높이 */
export interface Dot {
  u: number;
  z: number;
}
/** 고정 하나가 받는 힘(N) */
export interface Force {
  down: number;
  out: number;
}
export type Rect = readonly [u0: number, u1: number, z0: number, z1: number];
/** 힘들의 합과 모멘트들: 개수와 자리를 바꿔 보는 동안 다시 더하지 않는다 */
interface Sums {
  n: number;
  nu: number;
  nv: number;
  nuv: number;
}
const sumsOf = (loads: readonly Pull[]): Sums => loads.reduce<Sums>((s, { n, u, v }) => ({ n: s.n + n, nu: s.nu + n * u, nv: s.nv + n * v, nuv: s.nuv + n * u * v }), { n: 0, nu: 0, nv: 0, nuv: 0 });
/** 고정마다 받는 힘. low: 벽에 닿는 아래 변의 높이 */
export const forcesOf = (loads: readonly Pull[], at: readonly Dot[], low: number): Force[] => heldBy(sumsOf(loads), at, low);
function heldBy(load: Sums, at: readonly Dot[], low: number): Force[] {
  const n = at.length;
  const [mu, mz] = [at.reduce((s, p) => s + p.u, 0) / n, at.reduce((s, p) => s + p.z, 0) / n];
  const { n: all, nv: lean } = load;
  const twist = load.nu - mu * all;
  const far = at.reduce((s, p) => s + (p.u - mu) ** 2 + (p.z - mz) ** 2, 0);
  const tall = at.map((p) => p.z - low);
  const sum = tall.reduce((s, h) => s + h * h, 0);
  const mid = tall.reduce((s, h, k) => s + h * h * at[k]!.u, 0) / sum;
  const wide = tall.reduce((s, h, k) => s + h * h * (at[k]!.u - mid) ** 2, 0);
  const side = load.nuv - mid * lean;
  return at.map((p, k) => ({
    down: Math.hypot(all / n + (far > 1e-6 ? (twist * (p.u - mu)) / far : 0), far > 1e-6 ? (twist * (p.z - mz)) / far : 0),
    out: Math.max(0, tall[k]! * (lean / sum + (wide > 1e-6 ? (side * (p.u - mid)) / wide : 0))),
  }));
}

/** 고정마다 아래로 받는 힘(옆으로 밀리는 몫은 뺀다): 모두 더하면 온 무게다 */
function fallsOf({ n: all, nu }: Sums, at: readonly Dot[]): number[] {
  const n = at.length;
  const [mu, mz] = [at.reduce((s, p) => s + p.u, 0) / n, at.reduce((s, p) => s + p.z, 0) / n];
  const far = at.reduce((s, p) => s + (p.u - mu) ** 2 + (p.z - mz) ** 2, 0);
  return at.map((p) => all / n + (far > 1e-6 ? ((nu - mu * all) * (p.u - mu)) / far : 0));
}

// ───────────────────────── 놓을 수 있는 데 ─────────────────────────

/** 벽 쪽에서 본 칸들: 칸마다 벽에 닿은 판들(글)과 이어진 두께, 벽에서 뜬 거리 */
export interface Grid {
  us: number[];
  zs: number[];
  own: string[];
  thick: Float64Array;
  gap: Float64Array;
}
const uniq = (l: number[]): number[] => l.sort((a, b) => a - b).filter((v, k) => !k || v - l[k - 1]! > 0.02);
/** boards: 벽의 틀(벽을 따라 · 벽에서 앞으로 · 위)에서 본 멈춘 판들, back: 가장 뒤의 면 */
export function gridOf(boards: readonly Seen[], back: number): Grid {
  const near = boards.map((s, id) => ({ s, id })).filter(({ s }) => s.lo[V] < back + NEAR);
  const flat = near.every(({ s }) => s.square);
  const cut = (c: 0 | 2): number[] => {
    const l = uniq(near.flatMap(({ s }) => (s.square ? s.cuts[c]! : [s.lo[c], s.hi[c]])));
    return flat ? l : l.flatMap((v, k) => { const w = (l[k + 1] ?? v) - v; const n = Math.max(1, Math.ceil(w / FINE)); return Array.from({ length: k + 1 < l.length ? n : 1 }, (_, i) => v + (w * i) / n); });
  };
  const [us, zs] = [cut(U), cut(Z)];
  const [nu, nz] = [Math.max(0, us.length - 1), Math.max(0, zs.length - 1)];
  const out: Grid = { us, zs, own: new Array<string>(nu * nz).fill(''), thick: new Float64Array(nu * nz), gap: new Float64Array(nu * nz).fill(Infinity) };
  for (let i = 0; i < nu; i++) {
    const u = us[i]! + (us[i + 1]! - us[i]!) * 0.5137;
    const over = near.filter(({ s }) => s.lo[U] < u && s.hi[U] > u).map(({ s, id }) => { const l: number[] = []; for (let k = 0; k < s.q.length; k += 9) if (Math.min(s.q[k]!, s.q[k + 3]!, s.q[k + 6]!) <= u && Math.max(s.q[k]!, s.q[k + 3]!, s.q[k + 6]!) >= u) l.push(k); return { s, id, l }; });
    for (let j = 0; j < nz; j++) {
      const z = zs[j]! + (zs[j + 1]! - zs[j]!) * 0.4893;
      const runs = over.flatMap(({ s, id, l }) => { if (s.lo[Z] > z || s.hi[Z] < z) return []; const r = runsAt(s.q, l, V, U, Z, u, z); return Array.from({ length: r.length >> 1 }, (_, k) => ({ a: r[2 * k]!, b: r[2 * k + 1]!, id })); }).sort((p, q) => p.a - q.a);
      const [first, ...rest] = runs;
      if (!first) continue;
      let end = first.b;
      const ids = [first.id];
      for (const r of rest) { if (r.a > end + SEAM) break; end = Math.max(end, r.b); ids.push(r.id); }
      const k = i * nz + j;
      [out.own[k], out.thick[k], out.gap[k]] = [[...new Set(ids)].sort((p, q) => p - q).join(), end - first.a, first.a - back];
    }
  }
  return out;
}
/** 그 칸을 나사가 지날 수 있나 */
const drives = (g: Grid, k: number, thin: N): boolean => g.gap[k]! <= TIGHT && g.thick[k]! <= DEEP && (thin === null || g.thick[k]! >= thin - 0.05);
type Span = readonly [number, number];
/** 높이 z에서 나사의 가운데가 설 수 있는 구간들: 지나는 판들이 둘레 edge 안에서 달라지지 않는다 */
export function spansAt(g: Grid, z: number, edge: number, thin: N): Span[] {
  const nz = g.zs.length - 1;
  if (nz < 1 || z - edge < g.zs[0]! - 1e-6 || z + edge > g.zs[nz]! + 1e-6) return [];
  const js: number[] = [];
  for (let j = 0; j < nz; j++) if (g.zs[j + 1]! > z - edge + 1e-6 && g.zs[j]! < z + edge - 1e-6) js.push(j);
  if (!js.length) { const j = g.zs.findIndex((v, k) => k < nz && v <= z && g.zs[k + 1]! >= z); if (j < 0) return []; js.push(j); }
  const out: [number, number, string][] = [];
  for (let i = 0; i < g.us.length - 1; i++) {
    const own = g.own[i * nz + js[0]!]!;
    if (!own || !js.every((j) => g.own[i * nz + j] === own && drives(g, i * nz + j, thin))) continue;
    const last = out[out.length - 1];
    if (last && last[2] === own && last[1] === g.us[i]!) last[1] = g.us[i + 1]!;
    else out.push([g.us[i]!, g.us[i + 1]!, own]);
  }
  return out.flatMap(([a, b]): Span[] => (b - a >= 2 * edge ? [[a + edge, b - edge]] : []));
}
/** 구간들에서 그 높이에 걸린 네모를 뺀다 */
function without(spans: readonly Span[], blocks: readonly Rect[], z: number): Span[] {
  return blocks.reduce<Span[]>((l, [u0, u1, z0, z1]) => (z <= z0 || z >= z1 ? l : l.flatMap(([a, b]): Span[] => (b <= u0 || a >= u1 ? [[a, b]] : [...(a <= u0 ? [[a, u0] as const] : []), ...(b >= u1 ? [[u1, b] as const] : [])]))), [...spans]);
}
const inside = (l: readonly Span[], u: number): boolean => l.some(([a, b]) => u >= a - 1e-6 && u <= b + 1e-6);

/** 놓지 못하거나 모자란 까닭: 벽에 닿는 판이 없음 · 지나는 판이 얇음 · 놓을 데가 없음 · 각재가 하나도 들지 않음 · 하나뿐 · 걸이를 달 세운 판이 없음 · 모두 써도 모자람 · 가장 넓은 간격을 넘음 */
export type Miss = 'gap' | 'thin' | 'room' | 'none' | 'one' | 'post' | 'few' | 'most';
export interface Plan {
  dots: Dot[];
  /** 고정마다 모든 자세에서 가장 큰 힘과 몫 */
  force: Force[];
  share: number[];
  worst: number;
  pose: Pose;
  miss: Miss | null;
  /** 까닭의 값: 뜬 거리나 가장 두꺼운 두께(mm) */
  by?: number;
}
export interface PlaceAsk {
  fix: Fix;
  factor: number;
  poses: readonly { pose: Pose; loads: readonly Pull[] }[];
  /** 멈춘 판들을 두른 네모. 아래는 벽에 닿은 판의 아래 끝이다: 장이 거기를 축으로 돈다 */
  box: Rect;
  boards: readonly Seen[];
  back: number;
  /** 각재의 가운데들. null이면 어디나 */
  studs: readonly number[] | null;
  wide: N;
  /** 피할 네모들(띄울 거리까지 넓힌 것) */
  blocks: readonly Rect[];
}
/** 고정들이 받는 몫 */
function sharesOf({ fix, factor, box }: Pick<PlaceAsk, 'fix' | 'factor' | 'box'>, poses: readonly { pose: Pose; load: Sums }[], dots: readonly Dot[]): Pick<Plan, 'force' | 'share' | 'worst' | 'pose'> {
  const force = dots.map((): Force => ({ down: 0, out: 0 }));
  const share = dots.map(() => 0);
  let [worst, pose]: [number, Pose] = [0, 'shut'];
  for (const p of poses) heldBy(p.load, dots, box[2]).forEach((f, k) => {
    const s = factor * (f.down / (fix.hold! * G) + f.out / fix.pull!);
    force[k] = { down: Math.max(force[k]!.down, f.down), out: Math.max(force[k]!.out, f.out) };
    share[k] = Math.max(share[k]!, s);
    if (s > worst + 1e-9) [worst, pose] = [s, p.pose];
  });
  return { force, share, worst, pose };
}
/** 묶은 장 하나가 벽에 지는 것 */
export interface Share {
  /** 그 장의 폭에 든 고정의 수 */
  n: number;
  /** 그 장의 무게와 물건에서 제 고정들이 지는 아래쪽 힘을 뺀 것의 크기(N): 장끼리 죄는 데로 넘어간다. 모든 자세에서 가장 큰 것 */
  pass: number;
  /** 제 고정만으로는 들지 못하는 까닭: 고정이 없음 · 세로 한 줄뿐이라 돎 · 혼자 셈한 몫(1을 넘음). 들면 null */
  alone: 'none' | 'line' | number | null;
}
/**
 * 묶은 장마다 제 몫을 셈한다. 묶어서 든다는 답은 장끼리 죈 나사가 버틸 때의 것이라, 장 하나를 먼저 걸면 그 장의 고정만 남는다.
 * loads: 자세마다, 장마다의 힘. joints: 왼쪽부터 이웃한 두 장의 사이마다 넘어가는 아래쪽 힘(셋 넘게 한 줄로 이었을 때만 — 둘이면 장마다의 것과 같다)
 */
export function sharesIn(cabs: readonly { box: Rect; foot: number }[], poses: readonly { pose: Pose; loads: readonly (readonly Pull[])[] }[], dots: readonly Dot[], { fix, factor }: Pick<PlaceAsk, 'fix' | 'factor'>): { shares: Share[]; joints: number[] } {
  const past = (v: number, a: number, b: number): number => Math.max(a - v, v - b, 0);
  const home = dots.map(({ u, z }) => cabs.reduce((m, { box: b }, k) => { const v = past(u, b[0], b[1]) + past(z, b[2], b[3]); return v < m[0] ? ([v, k] as const) : m; }, [Infinity, -1] as readonly [number, number])[1]);
  const gone = poses.map(({ loads }) => {
    const falls = fallsOf(sumsOf(loads.flat()), dots);
    return cabs.map((_, k) => loads[k]!.reduce((s, f) => s + f.n, 0) - falls.reduce((s, v, i) => (home[i] === k ? s + v : s), 0));
  });
  const most = (f: (l: number[]) => number): number => gone.reduce((m, l) => Math.max(m, Math.abs(f(l))), 0);
  const shares = cabs.map(({ box, foot }, k): Share => {
    const own = dots.filter((_, i) => home[i] === k);
    const pass = most((l) => l[k]!);
    if (!own.length) return { n: 0, pass, alone: 'none' };
    if (own.every((p) => Math.abs(p.u - own[0]!.u) < 1)) return { n: own.length, pass, alone: 'line' };
    const { worst } = sharesOf({ fix, factor, box: [box[0], box[1], foot, box[3]] }, poses.map(({ pose, loads }) => ({ pose, load: sumsOf(loads[k]!) })), own);
    return { n: own.length, pass, alone: worst > 1 + 1e-9 ? worst : null };
  });
  const chain = cabs.length > 2 && cabs.every(({ box }, k) => !k || Math.abs(box[0] - cabs[k - 1]!.box[1]) <= BESIDE);
  return { shares, joints: chain ? cabs.slice(1).map((_, k) => most((l) => l.slice(0, k + 1).reduce((s, v) => s + v, 0))) : [] };
}
/** n개를 구간들의 두 끝에서부터 고르게. 막힌 데면 가장 가까운 빈 데로 */
function spread(l: readonly Span[], n: number): number[] {
  const [a, b] = [l[0]![0], l[l.length - 1]![1]];
  return Array.from({ length: n }, (_, k) => { const u = a + ((b - a) * k) / (n - 1); return inside(l, u) ? u : l.flatMap((s) => [...s]).reduce((m, v) => (Math.abs(v - u) < Math.abs(m - u) ? v : m), Infinity); });
}
function* choose(l: readonly number[], n: number, from = 0): Generator<number[]> {
  if (!n) { yield []; return; }
  for (let k = from; k <= l.length - n; k++) for (const rest of choose(l, n - 1, k + 1)) yield [l[k]!, ...rest];
}
/** 자리가 많아 모든 나눔을 대어 볼 수 없을 때: 고르게 벌린 것에서 하나씩 옮기며 나아지는 동안. of: 몫(놓을 수 없으면 Infinity) */
function settle(seats: readonly number[], n: number, of: (l: readonly number[]) => number): number[] | null {
  let best: number[] | null = null;
  let low = Infinity;
  const see = (l: number[]): boolean => { const v = of(l); if (v >= low - 1e-9) return false; [best, low] = [l, v]; return true; };
  // 두 끝에서부터 고르게 벌린 것과, 그 한 부분에 모은 것들에서 시작한다
  for (let a = 0; a <= seats.length - n; a++) for (let b = seats.length - 1; b >= a + n - 1; b--) { const l = Array.from({ length: n }, (_, k) => seats[a + Math.round((k * (b - a)) / (n - 1))]!); if (new Set(l).size === n) see(l); }
  for (let on = !!best; on; ) {
    on = false;
    const from: readonly number[] = best!;
    for (let k = 0; k < n && !on; k++) for (const v of seats) if (!from.includes(v) && see([...from.filter((_, i) => i !== k), v].sort((p, q) => p - q))) { on = true; break; }
  }
  return best;
}
/** 드는 개수와 자리 */
export function placeFix(ask: PlaceAsk): Plan {
  const { fix, box: [u0, u1, low, top], boards, back, studs, wide, blocks } = ask;
  const edge = fix.edge ?? 0;
  const poses = ask.poses.map(({ pose, loads }) => ({ pose, load: sumsOf(loads) }));
  const none = (miss: Miss, by?: number): Plan => ({ dots: [], force: [], share: [], worst: Infinity, pose: 'shut', miss, ...(by === undefined ? {} : { by }) });
  /** 줄마다: 이어진 구간(어디나)이거나 정해진 자리들 */
  let rowsFrom: (z: number) => Span[];
  let highs: number[];
  if (fix.kind === 'screw') {
    const grid = gridOf(boards, back);
    rowsFrom = (z) => without(spansAt(grid, z, edge, fix.thin), blocks, z);
    // 놓을 수 있는 가장 높은 줄들: 지나는 판들의 위 끝마다 그 끝에서 edge만큼, 막힌 네모의 아래. 아랫줄이 거기에 오게 하는 높이도
    const under = [...grid.zs.map((z) => z - edge), ...blocks.map(([, , z0]) => z0)];
    const deep = fix.row === null ? 0 : Math.floor((top - low) / fix.row);
    highs = fix.drop !== null ? [top - fix.drop] : uniq(Array.from({ length: deep + 1 }, (_, k) => under.map((z) => z + k * (fix.row ?? 0))).flat()).filter((z) => z > low + edge && z < top).reverse();
    if (!highs.some((z) => rowsFrom(z).length)) {
      const touch = grid.own.flatMap((s, k) => (s && grid.gap[k]! <= TIGHT && grid.thick[k]! <= DEEP ? [grid.thick[k]!] : []));
      if (!touch.length) return none('gap', grid.gap.reduce((m, v, k) => (grid.thick[k]! <= DEEP ? Math.min(m, v) : m), Infinity));
      const most = touch.reduce((m, v) => Math.max(m, v), 0);
      return fix.thin !== null && most < fix.thin - 0.05 ? none('thin', most) : none('room');
    }
  } else {
    highs = [top - (fix.drop ?? 0)];
    const z = highs[0]!;
    if (fix.kind === 'rail') rowsFrom = () => without(u1 - u0 >= 2 * edge ? [[u0 + edge, u1 - edge]] : [], blocks, z);
    else {
      const posts = boards.filter((s) => s.hi[U] - s.lo[U] <= POST[0] && s.hi[Z] - s.lo[Z] >= POST[1] && s.lo[Z] < z && s.hi[Z] > z && s.lo[V] < back + NEAR);
      const at = uniq(posts.flatMap((s) => [s.hi[U] + edge, s.lo[U] - edge])).filter((u) => u > u0 && u < u1 && !posts.some((s) => u > s.lo[U] - edge + 0.05 && u < s.hi[U] + edge - 0.05));
      if (!at.length) return none('post');
      rowsFrom = () => without(at.map((u) => [u, u] as const), blocks, z);
    }
  }
  const fixed = fix.kind === 'hanger' || studs !== null;
  /** 정해진 자리들 가운데 그 줄에 놓을 수 있는 것 */
  const seatsIn = (l: readonly Span[]): number[] => (studs === null ? uniq(l.map(([a]) => a)) : fix.kind === 'hanger' ? uniq(l.map(([a]) => a)).filter((u) => studs.some((s) => Math.abs(s - u) <= (wide ?? 0) / 2 + 1e-6)) : uniq(studs.filter((s) => inside(l, s))));
  const gap = fix.gap ?? 0;
  const good = (us: readonly number[]): boolean => us.every((u, k) => !k || u - us[k - 1]! >= gap - 1e-6);
  let over = false;
  const near = (us: readonly number[]): boolean => { const ok = fix.most === null || us.every((u, k) => !k || u - us[k - 1]! <= fix.most! + 1e-6); over ||= !ok; return ok; };
  let best: Plan | null = null;
  let most = 0;
  /** 놓을 데가 같으면 높은 줄이 늘 낫다(지렛대가 길다): 낮은 줄에서 다시 견주지 않는다 */
  const tried = new Set<string>();
  const take = (us: readonly number[], zs: readonly number[]): Plan => { const dots = zs.flatMap((z) => us.map((u): Dot => ({ u, z }))); return { dots, ...sharesOf(ask, poses, dots), miss: null }; };
  /** 더 나은가: 드는 것, 적은 것, 몫이 작은 것 */
  const see = (p: Plan): void => {
    const ok = p.worst <= 1 + 1e-9;
    const had = best && best.worst <= 1 + 1e-9;
    if (!best || (ok && !had) || (ok === !!had && (ok ? p.dots.length < best.dots.length || (p.dots.length === best.dots.length && p.worst < best.worst - 1e-6) : p.worst < best.worst - 1e-9))) best = p;
  };
  for (const z0 of highs) {
    let had = best as Plan | null;
    const enough = had && had.worst <= 1 + 1e-9 ? had.dots.length : Infinity;
    // 높은 줄부터 본다. 가장 적은 둘이면 더 내려가지 않는다
    if (enough <= 2) break;
    const zs: number[] = [];
    let open = rowsFrom(z0);
    for (let z = z0; open.length; ) {
      zs.push(z);
      const seats = fixed ? seatsIn(open) : [];
      most = Math.max(most, fixed ? seats.length : open.length && open[open.length - 1]![1] - open[0]![0] > 0 ? 2 : 1);
      const long = fixed ? seats.length : Math.floor((open[open.length - 1]![1] - open[0]![0] + 1e-6) / Math.max(gap, 1)) + 1;
      const key = `${zs.length} ${fixed ? seats.join() : open.join(';')}`;
      for (let n = tried.has(key) ? Infinity : 2; n <= long; n++) {
        had = best as Plan | null;
        if (had && had.worst <= 1 + 1e-9 && n * zs.length > had.dots.length) break;
        if (!fixed) { const us = spread(open, n); if (good(us) && near(us)) see(take(us, zs)); }
        else if (seats.length <= EVERY) { for (const us of choose(seats, n)) if (good(us) && near(us)) see(take(us, zs)); }
        else { const us = settle(seats, n, (l) => (good(l) && near(l) ? take(l, zs).worst : Infinity)); if (us) see(take(us, zs)); }
      }
      tried.add(key);
      if (fix.kind !== 'screw' || fix.row === null) break;
      z -= fix.row;
      if (z <= low + edge) break;
      const next = rowsFrom(z);
      // 줄마다 같은 자리에 놓는다
      open = open.flatMap(([a, b]) => next.flatMap(([c, d]): Span[] => (Math.max(a, c) <= Math.min(b, d) ? [[Math.max(a, c), Math.min(b, d)]] : [])));
    }
  }
  const got = best as Plan | null;
  if (!got) return none(over ? 'most' : most === 0 ? (fixed && studs ? 'none' : 'room') : most === 1 && studs ? 'one' : 'room');
  return got.worst > 1 + 1e-9 ? { ...got, miss: 'few' } : got;
}

// ───────────────────────── 모형에서 ─────────────────────────

/** 비어서 셈하지 않은 것: 고정하는 법을 고르지 않음 · 견디는 무게 · 뽑는 힘 · 여유 · 가로 간격 · 끝에서의 거리 · 위 끝에서의 거리 · 속의 무게 · 각재의 자리 · 각재의 폭 · 벽에 닿지 않음 */
export type Lack = 'fix' | 'hold' | 'pull' | 'factor' | 'gap' | 'edge' | 'drop' | 'goods' | 'studs' | 'wide' | 'wall';
/** 셈에 넣지 못한 것: 밀도를 모르는 판, 무게를 모르는 철물, 콘센트와 배관을 넣지 않은 벽, 지나는 판의 두께를 넣지 않음, 물건을 놓을 판이 없음, 묶은 장끼리 죄는 나사 */
export type Blind = 'dense' | 'iron' | 'things' | 'thin' | 'shelf' | 'tie';
/** 함께 셈한 장 하나(묶었으면 여럿) */
export interface Rig {
  /** model.units의 몇째들과 lay.spots의 몇째들 */
  units: number[];
  spots: number[];
  wall: number;
  fix: Fix | null;
  box: Rect;
  /** 벽에 닿은 판의 아래 끝: 장이 거기를 축으로 돈다 */
  foot: number;
  /** 장의 무게와 속의 물건(kg), 물건을 놓은 선반과 서랍의 수. 모르는 판과 철물이 있으면 그 수 */
  kg: number;
  goods: number;
  shelves: number;
  vague: number;
  bare: number;
  /** 무게중심이 벽에서 떨어진 거리(닫은 채) */
  out: number;
  lacks: Lack[];
  blinds: Blind[];
  /** 셈하지 못했으면 null */
  plan: Plan | null;
  /** 묶은 장마다(units의 차례)와 그 사이마다. 묶지 않았거나 들지 못하면 비었다 */
  shares: Share[];
  joints: number[];
}
export interface HangAsk {
  model: Model;
  lay: Layout;
  list: PlateList;
  furn: Pick<FurnView, 'aparts'>;
  /** 거는 장들(model.units의 몇째)과 저마다의 고정하는 법, 속의 무게 */
  hung: ReadonlyMap<number, { fix: Fix | null; goods: Goods }>;
  book: HangBook;
  tie: boolean;
  /** 벽(lay.walls의 몇째)마다 */
  studs: (wall: number) => Studs;
  /** 벽에 난 것들(모형의 자리). null이면 그 벽에 넣지 않았다 */
  things: (wall: number) => readonly (readonly V3[])[] | null;
  heavy: Pick<BearAsk, 'd' | 'iron'>;
  way: (key: string) => Way;
}
/** 자리를 재는 왼쪽 끝: 그린 벽이면 벽의 끝, 아니면 첫 가구의 왼쪽 */
export const refOf = ({ walls, spots }: Pick<Layout, 'walls' | 'spots'>, wall: number): number => { const w = walls[wall]!; return w.real ? w.span[0] : w.spots.reduce((m, i) => Math.min(m, spots[i]!.box.u0), Infinity); };
/** 각재의 가운데들. 어디나면 null, 넣지 않았으면 undefined */
export function studsIn({ how, first, pitch, at }: Studs, ref: number, end: number): number[] | null | undefined {
  if (how === 'any') return null;
  if (how === 'list') return at.length ? at.map((v) => ref + v).sort((a, b) => a - b) : undefined;
  if (how !== 'even' || first === null || pitch === null) return undefined;
  return Array.from({ length: Math.max(0, Math.floor((end - ref - first) / pitch + 1e-6) + 1) }, (_, k) => ref + first + k * pitch);
}
/** 앱이 벽에 건 것으로 본 가구(lay.spots의 몇째) */
export const seemsHung = (lay: Pick<Layout, 'spots'>, spot: number): boolean => lay.spots[spot]?.how === 'hung';
export const spotOf = (model: Model, lay: Pick<Layout, 'spots'>, unit: number): number => lay.spots.findIndex((s) => s.thing.unit === (model.units[unit]!.unit?.no ?? 1));

/** 선반이나 밑판에서 물건을 놓을 깊이(앞 끝에서). 뒤의 절반에 선 넓은 판(들어온 뒤판)이 있으면 그 앞면까지다. 없으면 온 깊이 */
export function roomOn({ lo, size }: Pick<Lying, 'lo' | 'size'>, boards: readonly Seen[]): number {
  const [x0, x1, top, back] = [lo[0], lo[0] + size[0], lo[2] + size[2], lo[1] + size[1]];
  const up = boards.filter((s) => s.hi[1] - s.lo[1] <= THIN && s.lo[1] > lo[1] + size[1] / 2 && s.lo[1] < back && s.lo[2] < top + LID && s.hi[2] > top + LID);
  const over = (s: Seen): number => Math.max(0, Math.min(s.hi[0], x1) - Math.max(s.lo[0], x0));
  // 이은 뒤판은 같은 면의 것을 더한다
  return up.reduce((m, s) => (up.reduce((w, q) => (Math.abs(q.lo[1] - s.lo[1]) < 1 ? w + over(q) : w), 0) > 0.6 * size[0] ? Math.min(m, s.lo[1] - lo[1]) : m), size[1]);
}
/**
 * 좁거나 얕아 통으로 읽히지 않은 서랍(clash.ts tray는 위에서 본 트인 자리의 몫을 보아, 판이 자리의 절반을 차지하는 작은 통을 놓친다).
 * 바닥 널의 네 변에 선 널이 둘러 있고 양옆 널의 위에 얹힌 것이 없으면 서랍이다. 놓치면 그 속의 물건과 서랍을 뺀 자세가 빠져, 모자란 고정을 든다고 한다
 */
export function smallTrays({ ask: { own }, sight, fronts }: { ask: { own: readonly number[] }; sight: { of(i: number): Seen }; fronts: Pick<Model['units'][number]['fronts'], 'drawers' | 'leaves'> }, solids: readonly { board: boolean }[]): Drawer[] {
  const taken = new Set(fronts.drawers.flatMap((x) => [...x.own, ...x.along]));
  const doors = new Set(fronts.leaves.flatMap((x) => [...x.own, ...x.along]));
  const free = own.filter((i) => !taken.has(i) && solids[i]!.board).map((i) => ({ i, s: sight.of(i) }));
  const wide = (s: Seen, c: 0 | 1 | 2): number => s.hi[c] - s.lo[c];
  const roof = free.reduce((m, x) => (doors.has(x.i) ? m : Math.max(m, x.s.hi[2])), -Infinity);
  const lying = free.filter(({ s }) => wide(s, 2) <= THIN && wide(s, 0) > THIN && wide(s, 1) > THIN);
  const out: Drawer[] = [];
  for (const { i, s: b } of lying) {
    const by = (c: 0 | 1, end: 0 | 1, most: N): typeof free => free.filter(({ i: j, s }) => {
      const o = c ? 0 : 1;
      const at = end ? b.hi[c] : b.lo[c];
      return j !== i && wide(s, c) <= THIN && s.hi[2] > b.hi[2] + 20 && s.hi[2] < roof - 5 && s.lo[2] <= b.hi[2] + 5 && (most === null || wide(s, 2) <= most)
        && (end ? s.lo[c] <= at + EDGE && s.hi[c] >= at - 1 : s.hi[c] >= at - EDGE && s.lo[c] <= at + 1)
        && Math.min(s.hi[o], b.hi[o]) - Math.max(s.lo[o], b.lo[o]) > 0.6 * wide(b, o);
    });
    // 칸을 이루는 칸막이는 선반이나 윗판을 받친다
    const holds = ({ s }: (typeof free)[number]): boolean => lying.some(({ s: q }) => Math.abs(q.lo[2] - s.hi[2]) < 1.5 && [0, 1].every((c) => Math.min(q.hi[c]!, s.hi[c]!) - Math.max(q.lo[c]!, s.lo[c]!) > 1));
    const [left, right] = [by(0, 0, null), by(0, 1, null)].map((l) => l.filter((x) => !holds(x))) as [typeof free, typeof free];
    const tall = [...left, ...right].reduce((m, x) => Math.max(m, wide(x.s, 2)), 0);
    const [face, rear] = [by(1, 0, tall + 150), by(1, 1, tall + 60)];
    if (![left, right, face, rear].every((l) => l.length)) continue;
    const ring = [{ i, s: b }, ...left, ...right, ...rear];
    const hull = (l: typeof free): [V3, V3] => [[0, 1, 2].map((c) => l.reduce((m, x) => Math.min(m, x.s.lo[c]!), Infinity)) as V3, [0, 1, 2].map((c) => l.reduce((m, x) => Math.max(m, x.s.hi[c]!), -Infinity)) as V3];
    const [lo, hi] = hull(ring);
    const inner = free.filter(({ s }) => [0, 1, 2].every((c) => s.lo[c]! > lo[c]! - 1 && s.hi[c]! < hi[c]! + 1));
    // 통에 덧댄 앞판도: 통의 앞에 붙어 통을 가린다
    const lids = free.filter(({ s }) => wide(s, 1) <= THIN && Math.abs(s.hi[1] - lo[1]) < 1.5 && wide(s, 2) <= tall + 150 && Math.min(s.hi[0], hi[0]) - Math.max(s.lo[0], lo[0]) > 0.6 * (hi[0] - lo[0]) && Math.min(s.hi[2], hi[2]) - Math.max(s.lo[2], lo[2]) > 0.6 * (hi[2] - lo[2]));
    const all = new Set([...ring, ...face, ...inner, ...lids].map((x) => x.i));
    // 크기는 앞판까지다(통으로 읽힌 것과 같다)
    const [from, to] = hull(free.filter((x) => all.has(x.i)));
    if (!out.some((x) => x.own.some((j) => all.has(j)))) out.push({ own: [...all], along: [], rails: [], lo: from, hi: to });
  }
  return out;
}

export function* hangAll({ model: drawn, lay, list, furn, hung, book, tie, studs, things, heavy, way }: HangAsk): Generator<void, Rig[]> {
  // 상자보다 큰 앞판과 빼 둔 서랍도 서랍으로(점검과 같다)
  const plain = settled(drawn, way).model;
  const model: Model = { ...plain, units: plain.units.map((x, k) => { const more = hung.has(k) ? smallTrays(x, plain.solids) : []; const got = new Set(more.flatMap((q) => q.own)); return more.length ? { ...x, fronts: { ...x.fronts, drawers: [...x.fronts.drawers, ...more], leaves: x.fronts.leaves.filter((q) => !q.own.some((i) => got.has(i))) } } : x; }) };
  interface One { unit: number; spot: number; wall: number; fix: Fix | null; box: Rect; foot: number; back: number; boards: Seen[]; kg: number; goods: number; shelves: number; vague: number; bare: number; poses: { pose: Pose; loads: Pull[] }[][]; lack: boolean }
  const ones: One[] = [];
  const none = new Map<string, string>();
  for (const [unit, { fix, goods }] of hung) {
    const { ask: { own }, sight, fronts } = model.units[unit]!;
    const spot = spotOf(model, lay, unit);
    const wall = lay.spots[spot]?.wall ?? -1;
    const w = lay.walls[wall];
    const zero: Rect = [0, 0, 0, 0];
    if (!w) { ones.push({ unit, spot, wall: -1, fix, box: zero, foot: 0, back: 0, boards: [], kg: 0, goods: 0, shelves: 0, vague: 0, bare: 0, poses: [], lack: goods.kg === null }); continue; }
    const frame: Frame = [w.u, w.n, [0, 0, 1]];
    const moving = new Set([...fronts.leaves, ...fronts.drawers].flatMap((x) => [...x.own, ...x.along]));
    const boards = own.filter((i) => !moving.has(i) && model.solids[i]!.board).map((i) => seenIn(frame, model.solids[i]!.tris.map((v, k) => v - w.off * w.n[k % 3]!)));
    yield;
    const box = boards.reduce<[number, number, number, number]>((m, s) => [Math.min(m[0], s.lo[U]), Math.max(m[1], s.hi[U]), Math.min(m[2], s.lo[Z]), Math.max(m[3], s.hi[Z])], [Infinity, -Infinity, Infinity, -Infinity]);
    const back = boards.reduce((m, s) => Math.min(m, s.lo[V]), Infinity);
    // 옆판이 벽에서 들어가고 위의 가로대만 벽에 닿으면, 그 가로대의 아래가 축이다: 지렛대가 짧아 훨씬 세게 뽑힌다
    const foot = boards.reduce((m, s) => (s.lo[V] <= back + TIGHT ? Math.min(m, s.lo[Z]) : m), Infinity);
    // ── 속의 물건 ── 처짐은 셈하지 않는다(탄성 계수를 주지 않는다): 누운 판만 읽는다
    const alone: Model = { ...model, units: [model.units[unit]!] };
    const lying = yield* sagAll(alone, list, furn, { e: none, x: none, d: none, iron: () => null, own: () => 1, crossed: () => false }, { load: null, least: null, creep: 1, fixed: false, pull: null, push: null, high: null, sizes: [], steps: [1, 10] });
    const roof = own.filter((i) => !moving.has(i)).reduce((m, i) => Math.max(m, sight.of(i).hi[Z]), -Infinity);
    const deep = own.filter((i) => !moving.has(i)).reduce<[number, number]>((m, i) => [Math.min(m[0], sight.of(i).lo[1]), Math.max(m[1], sight.of(i).hi[1])], [Infinity, -Infinity]);
    // 윗판과, 깊이의 반도 되지 않는 가로대에는 싣지 않는다
    const shelves = lying.filter(({ lying: { drawer, lo, size } }) => drawer < 0 && lo[2] + size[2] < roof - LID && size[1] > 0.4 * (deep[1] - deep[0]));
    const seats = shelves.length + fronts.drawers.length;
    // 물건은 뒤판의 앞에만 놓인다
    const upright = own.filter((i) => !moving.has(i) && model.solids[i]!.board).map((i) => sight.of(i));
    const laid = shelves.map((x) => ({ ...x, lying: { ...x.lying, size: [x.lying.size[0], roomOn(x.lying, upright), x.lying.size[2]] as V3 } }));
    const kg = goods.kg ?? 0;
    const area = (l: Lying): number => l.size[0] * l.size[1];
    const whole = laid.reduce((s, x) => s + area(x.lying), 0) + fronts.drawers.reduce((s, x) => s + (x.hi[0] - x.lo[0]) * (x.hi[1] - x.lo[1]), 0);
    const share = (a: number): number => (goods.each ? kg : whole ? (kg * a) / whole : 0);
    const loaded: Sagged[] = laid.map((x) => ({ ...x, unit: 0, kg: share(area(x.lying)), lack: undefined as never }));
    const each = fronts.drawers.length ? fronts.drawers.reduce((s, x) => s + share((x.hi[0] - x.lo[0]) * (x.hi[1] - x.lo[1])), 0) / fronts.drawers.length : 0;
    const keys = new Map(model.doors.map((x) => [x.leaf, x.key]));
    const acts = actsOf(fronts, (x) => way(keys.get(x) ?? ''));
    // 경첩을 찾지 못한 문은 어느 쪽으로 열리는지 모른다: 모두 왼쪽으로 연 것과 모두 오른쪽으로 연 것을 본다. 무게가 가장 쏠리는 두 쪽이다
    const both = acts.swings.some((x) => x.sides.length > 1);
    const turned = (back: boolean): typeof acts => ({ ...acts, swings: acts.swings.map((x) => { const sides = WAYS.filter((s) => x.sides.includes(s)); return { ...x, sides: back ? sides.reverse() : sides }; }) });
    const tipped: Tipped[] = [];
    for (const one of both ? [turned(false), turned(true)] : [acts]) for (const x of yield* tipAll(alone, list, furn, { e: none, x: none, d: heavy.d, iron: heavy.iron, own: () => null, crossed: () => false }, { load: null, least: null, creep: 1, fixed: false, pull: each || null, push: null, high: null, hook: 0, sizes: [], steps: [1, 10] }, [one], loaded, new Set([0]))) tipped.push(x);
    const [first] = tipped;
    // 놓을 판이 없으면 장의 가운데에 실은 것으로 본다
    const lone: Pull[] = !seats && kg ? [{ n: kg * G, u: (box[0] + box[1]) / 2, v: (deep[1] - deep[0]) / 2 }] : [];
    const poses = tipped.map((x) => (x.hung ?? []).map(({ pose, loads }) => ({ pose, loads: [...lone, ...loads.map(({ kg: m, at }): Pull => { const p = [0, 1, 2].map((c) => at[0] * sight.frame[0][c]! + at[1] * sight.frame[1][c]! + at[2] * sight.frame[2][c]!); return { n: m * G, u: dot(p, w.u), v: dot(p, w.n) - w.off - back }; })] })));
    ones.push({ unit, spot, wall, fix, box, foot, back, boards, kg: first?.kg ?? 0, goods: goods.each ? kg * seats : kg, shelves: seats, vague: first?.vague ?? 0, bare: first?.bare ?? 0, poses, lack: goods.kg === null });
    yield;
  }
  // ── 나란히 닿은 장을 묶는다 ──
  const rigs: One[][] = [];
  for (const x of [...ones].sort((a, b) => a.wall - b.wall || a.box[0] - b.box[0])) {
    const had = tie && x.wall >= 0 ? rigs.find((l) => l.some((y) => y.wall === x.wall && y.fix === x.fix && Math.abs(y.back - x.back) <= BESIDE && x.box[0] - y.box[1] <= BESIDE && x.box[0] - y.box[1] >= 0 - BESIDE && Math.min(x.box[3], y.box[3]) - Math.max(x.box[2], y.box[2]) > 100)) : undefined;
    if (had) had.push(x); else rigs.push([x]);
  }
  const out: Rig[] = [];
  for (const l of rigs) {
    const [{ wall, fix }] = l as [One];
    // 아래 변은 묶은 것 가운데 가장 높은 것으로: 지렛대가 짧을수록 더 뽑힌다
    const box = l.reduce<Rect>(([a, b, c, d], { box: [p, q, r, t] }) => [Math.min(a, p), Math.max(b, q), Math.max(c, r), Math.min(d, t)], [Infinity, -Infinity, -Infinity, Infinity]);
    const foot = l.reduce((m, x) => Math.max(m, x.foot), -Infinity);
    const sum = (f: (x: One) => number): number => l.reduce((s, x) => s + f(x), 0);
    const w = lay.walls[wall];
    const lacks: Lack[] = [];
    const s = studs(wall);
    const ref = w ? refOf(lay, wall) : 0;
    const at = w ? studsIn(s, ref, Math.max(w.span[1], box[1])) : null;
    if (!w) lacks.push('wall');
    if (l.some((x) => x.lack)) lacks.push('goods');
    if (!fix) lacks.push('fix');
    else {
      for (const k of ['hold', 'pull', 'gap', 'edge'] as const) if (fix[k] === null) lacks.push(k);
      if (fix.kind !== 'screw' && fix.drop === null) lacks.push('drop');
      if (at && fix.kind === 'hanger' && s.wide === null) lacks.push('wide');
    }
    if (book.factor === null) lacks.push('factor');
    if (at === undefined) lacks.push('studs');
    const marks = w ? things(wall) : null;
    const blinds: Blind[] = [...(sum((x) => x.vague) ? ['dense' as const] : []), ...(sum((x) => x.bare) ? ['iron' as const] : []), ...(marks ? [] : ['things' as const]), ...(fix?.kind === 'screw' && fix.thin === null ? ['thin' as const] : []), ...(l.some((x) => !x.shelves) ? ['shelf' as const] : []), ...(l.length > 1 ? ['tie' as const] : [])];
    // 묶은 장은 저마다 그 자세이거나 거기에 가장 가까운 자세다: 옆 장의 문과 이 장의 서랍을 함께 연 것도 본다. 문을 두 쪽으로 열어 본 것은 두 벌이다
    const had = new Set(l.flatMap((x) => x.poses.flatMap((q) => q.map((p) => p.pose))));
    if (had.has('doors') && (had.has('one') || had.has('drawers'))) had.add('all');
    const poses = [0, 1].slice(0, Math.max(1, l.reduce((m, x) => Math.max(m, x.poses.length), 0))).flatMap((k) => [...had].map((pose) => ({ pose, each: l.map((x) => { const q = x.poses[k] ?? x.poses[0] ?? []; return LIKE[pose].flatMap((s2) => q.find((p) => p.pose === s2) ?? [])[0]?.loads ?? []; }) }))).map(({ pose, each }) => ({ pose, each, loads: each.flat() }));
    const shut = poses.find((p) => p.pose === 'shut')?.loads ?? [];
    const heft = shut.reduce((m, f) => m + f.n, 0);
    const clear = book.clear ?? 0;
    const blocks = (marks ?? []).map((ring): Rect => { const r = ring.reduce<Rect>(([a, b, c, d], p) => { const u = dot(p, w!.u); return [Math.min(a, u), Math.max(b, u), Math.min(c, p[2]), Math.max(d, p[2])]; }, [Infinity, -Infinity, Infinity, -Infinity]); return [r[0] - clear, r[1] + clear, r[2] - clear, r[3] + clear]; });
    const plan = lacks.length ? null : placeFix({ fix: fix!, factor: book.factor!, poses, box: [box[0], box[1], foot, box[3]], boards: l.flatMap((x) => x.boards), back: l.reduce((m, x) => Math.min(m, x.back), Infinity), studs: at as number[] | null, wide: s.wide, blocks });
    const { shares, joints } = l.length > 1 && plan && !plan.miss ? sharesIn(l, poses.map(({ pose, each }) => ({ pose, loads: each })), plan.dots, { fix: fix!, factor: book.factor! }) : { shares: [], joints: [] };
    out.push({ units: l.map((x) => x.unit), spots: l.map((x) => x.spot), wall, fix, box, foot, kg: sum((x) => x.kg), goods: sum((x) => x.goods), shelves: sum((x) => x.shelves), vague: sum((x) => x.vague), bare: sum((x) => x.bare), out: heft ? shut.reduce((m, f) => m + f.n * f.v, 0) / heft : 0, lacks, blinds, plan, shares, joints });
    yield;
  }
  return out;
}
export type State = 'lack' | 'no' | 'blind' | 'ok';
export const stateOf = (x: Pick<Rig, 'lacks' | 'blinds' | 'plan'>): State => (x.plan?.miss ? 'no' : x.lacks.length || !x.plan ? 'lack' : x.blinds.length ? 'blind' : 'ok');
