/**
 * 618차: 누운 판의 처짐(순수 셈, DOM 없음) — 네모난 판 하나를 받치는 자리와 고르게 놓인 하중, 두 쪽의 탄성 계수로 가장 처지는 만큼을 낸다. 받치는 자리를 형상에서 읽는 것은 bears.ts, 고르고 적는 것은 app/bearjob.ts다.
 *
 * - 얇은 판의 굽힘을 네모 조각으로 나눠 푼다(조각의 네 귀마다 처짐과 두 기울기와 비틀림, 가로와 앞뒤의 3차식의 곱 16항. 634차: 12항이던 때는 앞뒤의 기울기가 가로로 곧아, 깊이에 비해 촘촘히 받친 판의 트인 앞이 헛되이 처졌다 — 간격 190에 깊이 580이면 1.2%, 1,200이면 18%). 양 끝만 얹힌 판은 보의 식 5qL⁴ ÷ 384EI, 물린 것은 qL⁴ ÷ 384EI 그대로고, 뒤나 네 변을 함께 받친 판, 다보 넷, 가운데 칸막이, 내민 끝도 같은 셈이다. 식마다 따로 두면 섞인 받침에서 어느 식인지 골라야 한다
 * - 푸아송 비는 0으로 본다: 양 끝만 얹힌 판이 보의 식과 같아지고, 0.3으로 볼 때보다 조금 더 처진다(안전한 쪽). 결이 있는 재료의 비틀림은 두 계수의 기하 평균의 반과 큰 계수의 16분의 1 가운데 작은 것이다(스스로 정함, 안전한 쪽)
 * - 앞 띠처럼 판을 따라 붙인 것은 판과 합친 단면의 굽힘에서 판만의 것을 뺀 만큼 그 줄을 뻣뻣하게 한다. 띠에서 먼 쪽은 띠가 없는 판에 가깝게 처지므로 온 단면이 함께 버틴다고 보는 식보다 더 처진다
 * - 한 자리에 몰린 무게(619차)는 그 자리에 조각의 귀를 두고 거기에 싣는다. 넓은 물건도 한 점에 실은 것으로 보아 조금 더 처진다(안전한 쪽)
 * - 얹힌 자리는 누르기만 한다: 판이 들리는 자리는 받치지 않는 것으로 하고 다시 푼다
 * - 일의 양: 조각의 수(판마다 몇백) × 짧은 쪽의 조각 수의 제곱
 */
export interface Hold {
  /** 받치는 자리: 판의 왼쪽 앞 귀에서 x(긴 쪽이 아니라 가로)와 y(앞에서 뒤로). 줄이거나 점이면 두 끝이 같다 */
  x0: number;
  x1: number;
  y0: number;
  y1: number;
  /** 물렸다: 그 줄에서 판이 돌지 못한다 */
  fixed?: true;
  /** 얹혔을 뿐이라 들릴 수 있다 */
  loose?: true;
}
export interface Rib {
  /** 판을 따라간 줄: y의 자리와 x의 두 끝, 더해지는 뻣뻣함(N·mm²) */
  y: number;
  x0: number;
  x1: number;
  ei: number;
}
export interface SagAsk {
  size: readonly [x: number, y: number, t: number];
  /** 가로와 앞뒤의 탄성 계수(N/mm²) */
  e: readonly [number, number];
  /** 고르게 놓인 하중(N/mm²) */
  q: number;
  holds: readonly Hold[];
  ribs?: readonly Rib[];
  /** 619차: 한 자리에 몰린 힘(N) */
  spots?: readonly { x: number; y: number; n: number }[];
}
export interface Sag {
  /** 가장 처진 만큼(mm)과 그 자리 */
  most: number;
  at: [x: number, y: number];
}
/** 한 쪽의 조각 수 */
const FINE = [12, 6] as const;
/** 같은 줄로 볼 거리(mm) */
const SAME = 0.5;

/** 꼭 지나갈 자리들 사이를 고르게 나눈다. 가운데가 가장 처지는 때가 많아 사이마다 짝수로 */
function linesOf(long: number, must: readonly number[], n: number): number[] {
  const keep = [0, long];
  for (const v of must) if (v > SAME && v < long - SAME && !keep.some((k) => Math.abs(k - v) < SAME)) keep.push(v);
  keep.sort((a, b) => a - b);
  return keep.flatMap((a, i) => { const b = keep[i + 1]; if (b === undefined) return [a]; const k = 2 * Math.max(1, Math.round(((b - a) / long) * (n / 2))); return Array.from({ length: k }, (_, j) => a + ((b - a) * j) / k); });
}
/** 길이 a인 토막의 3차식 넷(처음 끝의 값 · 기울기, 맞은 끝의 값 · 기울기): 그것끼리 · 기울기끼리 · 굽음끼리의 적분과, 하중 1의 몫 */
interface Span { m: number[][]; g: number[][]; b: number[][]; f: number[] }
function spanOf(a: number): Span {
  const [q, r] = [a * a, 2 * a * a];
  const grid = (k: number, l: readonly number[][]): number[][] => l.map((x) => x.map((v) => v * k));
  return {
    m: grid(a / 420, [[156, 22 * a, 54, -13 * a], [22 * a, 4 * q, 13 * a, -3 * q], [54, 13 * a, 156, -22 * a], [-13 * a, -3 * q, -22 * a, 4 * q]]),
    g: grid(1 / 30 / a, [[36, 3 * a, -36, 3 * a], [3 * a, 4 * q, -3 * a, 0 - q], [-36, -3 * a, 36, -3 * a], [3 * a, 0 - q, -3 * a, 4 * q]]),
    b: grid(1 / a ** 3, [[12, 6 * a, -12, 6 * a], [6 * a, 2 * r, -6 * a, r], [-12, -6 * a, 12, -6 * a], [6 * a, r, -6 * a, 2 * r]]),
    f: [a / 2, q / 12, a / 2, 0 - q / 12],
  };
}
/** 토막의 s(0 ~ 1) 자리에서 네 식의 값 */
const valueAt = (a: number, s: number): number[] => [1 - 3 * s * s + 2 * s ** 3, a * (s - 2 * s * s + s ** 3), 3 * s * s - 2 * s ** 3, a * (s ** 3 - s * s)];
/** 조각의 16개: 가로의 네 식과 앞뒤의 네 식의 곱. 차례는 [가로의 몇째, 앞뒤의 몇째] */
const BOTH = [0, 1, 2, 3].flatMap((i) => [0, 1, 2, 3].map((j) => [i, j] as const));
interface Piece { k: number[][]; f: number[]; /** 조각 안의 점들에서 본 값 */ see: { x: number; y: number; n: number[] }[] }
/** 조각 하나(폭 a, 깊이 b)의 뻣뻣함과 하중 1의 몫. 두 쪽이 모두 3차식이라, 한 쪽으로만 휘는 판은 깊이와 상관없이 보의 답 그대로다 */
function pieceOf(a: number, b: number, dx: number, dy: number, dk: number): Piece {
  const [u, v] = [spanOf(a), spanOf(b)];
  const at = [0.25, 0.5, 0.75];
  return {
    k: BOTH.map(([i, j]) => BOTH.map(([p, q]) => dx * u.b[i]![p]! * v.m[j]![q]! + dy * u.m[i]![p]! * v.b[j]![q]! + 4 * dk * u.g[i]![p]! * v.g[j]![q]!)),
    f: BOTH.map(([i, j]) => u.f[i]! * v.f[j]!),
    see: at.flatMap((s) => at.map((t) => { const [p, q] = [valueAt(a, s), valueAt(b, t)]; return { x: a * s, y: b * t, n: BOTH.map(([i, j]) => p[i]! * q[j]!) }; })),
  };
}

/** 가장 처진 만큼. 받침이 모자라 판이 떨어지면 null */
export function sagOf({ size: [L, D, t], e: [ex, ey], q, holds, ribs = [], spots = [] }: SagAsk): Sag | null {
  const xs = linesOf(L, [...holds.flatMap((h) => [h.x0, h.x1]), ...ribs.flatMap((r) => [r.x0, r.x1]), ...spots.map((s) => s.x)], FINE[0]);
  const ys = linesOf(D, [...holds.flatMap((h) => [h.y0, h.y1]), ...ribs.map((r) => r.y), ...spots.map((s) => s.y)], FINE[1]);
  const inertia = t ** 3 / 12;
  const g = ex === ey ? ex / 2 : Math.min(Math.sqrt(ex * ey) / 2, Math.max(ex, ey) / 16);
  // 짧은 쪽을 따라 번호를 매겨 띠를 좁힌다
  const turn = xs.length < ys.length;
  const [nx, ny] = [xs.length, ys.length];
  // 귀마다 처짐 · 가로의 기울기 · 앞뒤의 기울기 · 비틀림 넷
  const no = (i: number, j: number): number => 4 * (turn ? j * nx + i : i * ny + j);
  const n = 4 * nx * ny;
  const band = 4 * ((turn ? nx : ny) + 2);
  const base = new Float64Array(n * band);
  const load = new Float64Array(n);
  const add = (r: number, c: number, v: number): void => { if (r >= c) base[r * band + (c - r + band - 1)]! += v; };
  const made = new Map<string, Piece>();
  const pieces: { at: number[]; p: Piece; x: number; y: number }[] = [];
  for (let i = 0; i + 1 < nx; i++) for (let j = 0; j + 1 < ny; j++) {
    const [a, b] = [xs[i + 1]! - xs[i]!, ys[j + 1]! - ys[j]!];
    const key = `${a.toFixed(6)} ${b.toFixed(6)}`;
    let p = made.get(key);
    if (!p) made.set(key, (p = pieceOf(a, b, ex * inertia, ey * inertia, g * inertia)));
    const at = BOTH.map(([p, r]) => no(i + (p >> 1), j + (r >> 1)) + (p & 1) + 2 * (r & 1));
    at.forEach((r, m) => { load[r]! += q * p!.f[m]!; at.forEach((c, o) => add(r, c, p!.k[m]![o]!)); });
    pieces.push({ at, p, x: xs[i]!, y: ys[j]! });
  }
  const near = (l: readonly number[], v: number): number => l.reduce((m, x, i) => (Math.abs(x - v) < Math.abs(l[m]! - v) ? i : m), 0);
  for (const s of spots) load[no(near(xs, s.x), near(ys, s.y))]! += s.n;
  const all = Math.abs(q) * L * D + spots.reduce((n, s) => n + Math.abs(s.n), 0);
  for (const r of ribs) {
    const j = near(ys, r.y);
    for (let i = near(xs, r.x0); i < near(xs, r.x1); i++) {
      const a = xs[i + 1]! - xs[i]!;
      const s = r.ei / a ** 3;
      const k = [[12, 6 * a, -12, 6 * a], [6 * a, 4 * a * a, -6 * a, 2 * a * a], [-12, -6 * a, 12, -6 * a], [6 * a, 2 * a * a, -6 * a, 4 * a * a]];
      const at = [no(i, j), no(i, j) + 1, no(i + 1, j), no(i + 1, j) + 1];
      at.forEach((x, m) => at.forEach((y, o) => add(x, y, s * k[m]![o]!)));
    }
  }
  /** 멈춘 것: 처짐과 기울기의 번호. loose면 들릴 수 있다 */
  const still = new Map<number, boolean>();
  const stop = (k: number, loose: boolean): void => void still.set(k, (still.get(k) ?? true) && loose);
  /** 634차: 이웃한 두 귀가 모두 받쳐졌으면 그 사이의 줄도(네 귀면 그 사이의 면도) 처지지 않는다: 그 줄을 따라간 기울기와 비틀림도 막는다 */
  const lain: [of: number[], stop: number[]][] = [];
  const tie = (of: number[], ways: number[]): void => void lain.push([of, of.flatMap((k) => ways.map((w) => k + w))]);
  for (const h of holds) {
    const [i0, i1, j0, j1] = [near(xs, h.x0), near(xs, h.x1), near(ys, h.y0), near(ys, h.y1)];
    for (let i = i0; i <= i1; i++) for (let j = j0; j <= j1; j++) {
      stop(no(i, j), !!h.loose);
      if (h.fixed) { stop(no(i, j) + 1, false); stop(no(i, j) + 2, false); }
      if (i < i1) tie([no(i, j), no(i + 1, j)], h.fixed ? [1, 3] : [1]);
      if (j < j1) tie([no(i, j), no(i, j + 1)], h.fixed ? [2, 3] : [2]);
      if (i < i1 && j < j1) tie([no(i, j), no(i + 1, j), no(i, j + 1), no(i + 1, j + 1)], [3]);
    }
  }
  /** 들려서 놓은 데 */
  const off = new Set<number>();
  for (let round = 0; ; round++) {
    const a = Float64Array.from(base);
    const x = Float64Array.from(load);
    const flat = lain.flatMap(([of, more]) => (of.every((k) => still.has(k)) ? more : []));
    for (const k of new Set([...still.keys(), ...flat])) { for (let c = Math.max(0, k - band + 1); c <= k; c++) a[k * band + (c - k + band - 1)] = +(c === k); for (let r = k + 1; r < Math.min(n, k + band); r++) a[r * band + (k - r + band - 1)] = 0; x[k] = 0; }
    if (!solve(a, x, n, band)) return null;
    // 얹힌 자리에서 받치는 힘이 아래로 당기면 거기는 들린다
    const [up, down]: [number[], number[]] = [[], [...off].filter((k) => x[k]! > 1e-9 * L)];
    for (const [k, loose] of still) if (loose) { let f = 0 - load[k]!; for (let c = Math.max(0, k - band + 1); c < Math.min(n, k + band); c++) f += (c <= k ? base[k * band + (c - k + band - 1)]! : base[c * band + (k - c + band - 1)]!) * x[c]!; if (f > 1e-9 * all) up.push(k); }
    // 놓은 데가 다시 내려앉으면 도로 받친다
    if ((up.length || down.length) && round < 24 && still.size + down.length - up.length > 2) { for (const k of up) { still.delete(k); off.add(k); } for (const k of down) { still.set(k, true); off.delete(k); } continue; }
    let best: Sag = { most: 0, at: [0, 0] };
    const see = (w: number, px: number, py: number): void => { if (w > best.most) best = { most: w, at: [px, py] }; };
    for (let i = 0; i < nx; i++) for (let j = 0; j < ny; j++) see(x[no(i, j)]!, xs[i]!, ys[j]!);
    for (const { at, p, x: px, y: py } of pieces) for (const g of p.see) see(at.reduce((s, k, m) => s + x[k]! * g.n[m]!, 0), px + g.x, py + g.y);
    // 받침이 모자라면 끝수만으로 풀려 터무니없이 처진다
    return Number.isFinite(best.most) && best.most < 10 * Math.max(L, D) ? best : null;
  }
}
/** 띠 행렬을 LLᵀ로 푼다. 뻣뻣하지 않은 데가 있으면 false */
function solve(a: Float64Array, x: Float64Array, n: number, band: number): boolean {
  let top = 0;
  for (let r = 0; r < n; r++) top = Math.max(top, a[r * band + band - 1]!);
  for (let r = 0; r < n; r++) {
    const from = Math.max(0, r - band + 1);
    for (let c = from; c <= r; c++) {
      let s = a[r * band + (c - r + band - 1)]!;
      const own = s;
      for (let k = Math.max(from, c - band + 1); k < c; k++) s -= a[r * band + (k - r + band - 1)]! * a[c * band + (k - c + band - 1)]!;
      if (c < r) a[r * band + (c - r + band - 1)] = s / a[c * band + band - 1]!;
      else { if (!(s > 1e-9 * own)) return false; a[r * band + band - 1] = Math.sqrt(s); }
    }
  }
  for (let r = 0; r < n; r++) { let s = x[r]!; for (let k = Math.max(0, r - band + 1); k < r; k++) s -= a[r * band + (k - r + band - 1)]! * x[k]!; x[r] = s / a[r * band + band - 1]!; }
  for (let r = n - 1; r >= 0; r--) { let s = x[r]!; for (let k = r + 1; k < Math.min(n, r + band); k++) s -= a[k * band + (r - k + band - 1)]! * x[k]!; x[r] = s / a[r * band + band - 1]!; }
  return true;
}
/** 판과 붙인 띠의 합친 단면이 판만보다 더 버티는 만큼(N·mm²). off: 두 단면의 가운데의 높이 차, wide: 판의 깊이 */
export function ribOf(board: { e: number; wide: number; t: number }, rib: { e: number; wide: number; tall: number }, off: number): number {
  const [a, b] = [board.e * board.wide * board.t, rib.e * rib.wide * rib.tall];
  return (rib.e * rib.wide * rib.tall ** 3) / 12 + ((a * b) / (a + b)) * off ** 2;
}
