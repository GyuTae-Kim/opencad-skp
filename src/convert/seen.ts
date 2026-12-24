/**
 * 567차: 판의 넓은 쪽에서 곧게 내려다볼 때 면마다 보이는 몫(순수 셈). plates.ts가 겉면이 아닌 면에 다른 면이 덮일 수 있을 때만 부른다.
 *
 * - 보이는 자리: 그 자리 위에 다른 면이 하나도 없는 곳. 566차까지는 가장 바깥 겉면에 덮였는지만 보아, 넓은 면의 홈 밑으로 지나가는 옆면 구멍의 바닥을 홈의 바닥처럼 세었다.
 * - 닫힌 입체에서 덮는 것은 늘 아래를 보는 면이므로(빈 데를 지나 처음 만나는 면) 그 면만 견준다. 한 면의 일부만 덮이면 보이는 몫을 볼록한 조각들로 돌려준다.
 * - 셈의 양: 자리를 반씩 나눠 덮는 면이 여덟 안쪽인 칸에서만 짝을 견준다. 나눠도 줄지 않는 것(한자리에 겹겹이 쌓인 것)은 더 나누지 않는다.
 */
import type { P2 } from './dxf';
import { areaOf, gap, roundOf, turn } from './outline';

/** 눌러 본 볼록한 조각(반시계)과 그 면 */
export interface Flap {
  f: number;
  p: P2[];
  /** 587차: 덮는 것으로 쓸 때 한 번만 셈해 두는 두른 네모와, 변마다의 줄(바깥이 +) */
  box?: Box;
  lines?: readonly (readonly [number, number, number])[];
}
export type Box = readonly [x0: number, y0: number, x1: number, y1: number];
export function boxOf(p: readonly P2[]): Box {
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (const [x, y] of p) {
    if (x < x0) x0 = x;
    if (x > x1) x1 = x;
    if (y < y0) y0 = y;
    if (y > y1) y1 = y;
  }
  return [x0, y0, x1, y1];
}
/** 네모들을 모두 두른 네모 */
export const joined = (l: readonly Box[]): Box => l.reduce(([x0, y0, x1, y1], b): Box => [Math.min(x0, b[0]), Math.min(y0, b[1]), Math.max(x1, b[2]), Math.max(y1, b[3])], [Infinity, Infinity, -Infinity, -Infinity]);
/** 두 네모가 slack 안쪽으로 가깝거나 겹치나 */
export const meets = (a: Box, b: Box, slack: number): boolean => a[0] <= b[2] + slack && a[2] >= b[0] - slack && a[1] <= b[3] + slack && a[3] >= b[1] - slack;
/** 변마다 바깥이 위쪽(+)인 줄: 반시계로 도는 변의 오른쪽 */
const linesOf = (p: readonly P2[]): [number, number, number][] =>
  p.map((a, k) => {
    const b = p[(k + 1) % p.length]!;
    const [x, y] = [b[1] - a[1], a[0] - b[0]];
    const l = Math.hypot(x, y) || 1;
    return [x / l, y / l, (a[0] * x + a[1] * y) / l];
  });

/**
 * 한 면의 세모들(점 번호 셋씩) → 볼록한 조각들. 세모 그대로 견주면 길고 가는 면의 대각선마다 실오라기가 남는다
 * (덮는 쪽과 덮이는 쪽의 대각선이 엇갈려서 — 둥근 구멍의 벽이 그렇다). 한 조각은 꼭짓점 32개까지만 모은다.
 */
export function convex(tri: readonly number[], q: (i: number) => P2, tol: number): P2[][] {
  const polys: number[][] = [];
  const side = new Map<number, number>();
  const key = (a: number, b: number): number => a * 0x4000000 + b;
  for (let k = 0; k < tri.length; k += 3) {
    const [a, b, c] = [tri[k]!, tri[k + 1]!, tri[k + 2]!];
    if (a === b || b === c || c === a) continue;
    const p = turn(q(a), q(b), q(c)) < 0 ? [a, c, b] : [a, b, c];
    p.forEach((v, i) => side.set(key(v, p[(i + 1) % 3]!), polys.length));
    polys.push(p);
  }
  const up = polys.map((_, i) => i);
  const find = (i: number): number => {
    while (up[i] !== i) i = up[i] = up[up[i]!]!;
    return i;
  };
  /** 거기서 안쪽으로 꺾이지 않나 */
  const bulges = (a: number, b: number, c: number): boolean => turn(q(a), q(b), q(c)) >= (-tol / 100) * (gap(q(a), q(b)) + gap(q(b), q(c)));
  for (const [k, i] of side) {
    const [a, b] = [Math.floor(k / 0x4000000), k % 0x4000000];
    const j = a < b ? side.get(key(b, a)) : undefined;
    if (j === undefined) continue;
    const [m, n] = [find(i), find(j)];
    if (m === n || polys[m]!.length + polys[n]!.length > 34) continue;
    // m은 a → b를, n은 b → a를 지난다
    const [p, r] = [polys[m]!, polys[n]!];
    const [x, y] = [p.indexOf(b), r.indexOf(a)];
    const [first, second] = [[...p.slice(x), ...p.slice(0, x)], [...r.slice(y), ...r.slice(0, y)]];
    // first: b … a, second: a … b
    if (first[first.length - 1] !== a || second[second.length - 1] !== b) continue;
    if (!bulges(first[first.length - 2]!, a, second[1]!) || !bulges(second[second.length - 2]!, b, first[1]!)) continue;
    polys[m] = [...first, ...second.slice(1, -1)];
    up[n] = m;
  }
  return polys.flatMap((p, i) => (up[i] === i ? [p.map(q)] : []));
}

/** 볼록한 조각을 곧은 줄 하나로 가른다: 줄(dx·x + dy·y = d)의 아래쪽과 위쪽. 한쪽이 없으면 null */
function split(p: P2[], dx: number, dy: number, d: number): [P2[] | null, P2[] | null] {
  // 587차: 가르지 않는 것이 거의 모두라 그것부터 배열 없이 본다
  let below = true, above = true;
  for (let k = 0; k < p.length; k++) {
    const h = p[k]![0] * dx + p[k]![1] * dy - d;
    if (!(h <= 0)) below = false;
    if (!(h >= 0)) above = false;
  }
  if (below) return [p, null];
  if (above) return [null, p];
  const h = p.map((v) => v[0] * dx + v[1] * dy - d);
  const [low, high]: [P2[], P2[]] = [[], []];
  p.forEach((a, k) => {
    const j = (k + 1) % p.length;
    const [b, s, t] = [p[j]!, h[k]!, h[j]!];
    if (s <= 0) low.push(a);
    if (s >= 0) high.push(a);
    if (s * t < 0) {
      const w = s / (s - t);
      const m: P2 = [a[0] + (b[0] - a[0]) * w, a[1] + (b[1] - a[1]) * w];
      low.push(m);
      high.push(m);
    }
  });
  return [low.length > 2 ? low : null, high.length > 2 ? high : null];
}
/** 폭이 tol보다 좁은 실오라기인가 */
const thin = (p: readonly P2[], tol: number): boolean => areaOf(p) <= (tol * roundOf(p)) / 2;
const middle = (p: readonly P2[]): P2 => [p.reduce((s, v) => s + v[0], 0) / p.length, p.reduce((s, v) => s + v[1], 0) / p.length];

/** 덮는 것을 자리로 반씩 나눈다. 두 쪽의 합이 그다지 늘지 않을 때만 */
function halves(flaps: readonly Flap[], covers: readonly Flap[]): [Flap[], Flap[]][] | null {
  const at = covers.map((c) => middle(c.p));
  const reach = [0, 1].map((k) => at.reduce((m, v) => Math.max(m, v[k]!), -Infinity) - at.reduce((m, v) => Math.min(m, v[k]!), Infinity));
  for (const k of reach[0]! >= reach[1]! ? [0, 1] : [1, 0]) {
    const d = at.map((v) => v[k]!).sort((x, y) => x - y)[at.length >> 1]!;
    const cut = (l: readonly Flap[]): [Flap[], Flap[]] => {
      const out: [Flap[], Flap[]] = [[], []];
      for (const x of l) split(x.p, k ? 0 : 1, k, d).forEach((q, i) => q && out[i]!.push(q === x.p ? x : { f: x.f, p: q }));
      return out;
    };
    const c = cut(covers);
    if (c[0].length + c[1].length > 1.25 * covers.length || !c[0].length || !c[1].length) continue;
    const s = cut(flaps);
    return [[s[0], c[0]], [s[1], c[1]]];
  }
  return null;
}

/** 면마다 덮이지 않은 조각들과 덮인 조각들(없으면 그 면이 없다). high: 그 면의 평면이 그 자리에서 놓인 높이 */
export function uncovered(flaps: Flap[], covers: Flap[], high: (f: number, p: P2) => number, tol: number): { seen: Map<number, P2[][]>; hid: Map<number, P2[][]> } {
  const [seen, hid] = [new Map<number, P2[][]>(), new Map<number, P2[][]>()];
  const keep = (m: Map<number, P2[][]>, f: number, p: P2[]): void => {
    const l = m.get(f);
    if (l) l.push(p);
    else m.set(f, [p]);
  };
  /** p에서 c가 위에 덮은 몫을 뺀다 */
  const minus = (f: number, p: P2[], c: Flap): P2[][] => {
    const edges = (c.lines ??= linesOf(c.p));
    let both: P2[] | null = p;
    for (const e of edges) if (both) both = split(both, e[0], e[1], e[2])[0];
    if (!both || high(c.f, middle(both)) <= high(f, middle(both))) return [p];
    // 실오라기만큼 덮은 것은 반올림으로 비어져 나온 것이니 두되, 조각이 제 몸도 그만큼 가늘면 덮인 것이다
    if (!thin(both, tol)) keep(hid, f, both);
    else if (!thin(p, 4 * tol)) return [p];
    const left: P2[][] = [];
    let rest: P2[] | null = p;
    for (const e of edges) {
      if (!rest) break;
      const [inside, outside] = split(rest, e[0], e[1], e[2]);
      if (outside && !thin(outside, tol)) left.push(outside);
      rest = inside;
    }
    return left;
  };
  const todo: [Flap[], Flap[], number][] = [[flaps, covers, 0]];
  while (todo.length) {
    const [fs, cs, deep] = todo.pop()!;
    if (!fs.length) continue;
    const two = cs.length > 8 && deep < 40 ? halves(fs, cs) : null;
    if (two) for (const [a, b] of two) todo.push([a, b, deep + 1]);
    else
      for (const { f, p } of fs) {
        let rest = [p];
        const mine = boxOf(p);
        for (const c of cs) {
          // 587차: 두른 네모가 떨어져 있으면 뺄 것이 없다
          if (!meets((c.box ??= boxOf(c.p)), mine, tol)) continue;
          rest = rest.flatMap((q) => minus(f, q, c));
        }
        for (const q of rest) keep(seen, f, q);
      }
  }
  return { seen, hid };
}
