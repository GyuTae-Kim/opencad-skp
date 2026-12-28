/**
 * 627차: 누운 판을 이음의 줄을 따라 여러 토막으로 자른다(순수 셈, DOM 없음) — 판의 면들을 줄에 세운 평면으로 나누고, 잘린 자리에 새 면을 채운다. fit.ts가 부른다(FitAsk.splits). 어디를 자를지는 app/topjob.ts가 정한다.
 *
 * - 줄은 위에서 본 선분이고 판의 한쪽 둘레에서 맞은 둘레까지다. 그 선분에 닿는 면만 나눈다: ㄷ자의 다른 줄은 같은 평면에 걸려도 그대로다
 * - 새 면은 잘린 면들이 남긴 선분을 이어 채운다. 밑의 홈이나 기운 뒤 변이 지나가면 그 꼴대로다. 이어지지 않거나 구멍에 걸치면 자르지 않는다(hit)
 * - 면의 조각이 어느 토막의 것인지는 위에서 본 토막의 윤곽으로 정한다
 * - 길이는 mm다. 일의 양: 줄의 수 × 면의 꼭짓점의 수 + 잘린 선분의 수의 제곱
 */
import type { P2 } from './dxf';
import type { V3 } from './remesh';

export interface Side {
  loops: V3[][];
  /** 밖을 보는 쪽 */
  m: V3;
  /** 처음의 몇째 면인가(재질을 따른다) */
  from: number;
}
/** 모서리 하나. curve: 든 곡선의 번호(0이면 곧은 것) */
export type Edge = [a: V3, b: V3, curve?: number];
const dot = (a: ArrayLike<number>, b: ArrayLike<number>): number => a[0]! * b[0]! + a[1]! * b[1]! + a[2]! * b[2]!;
const add = (a: ArrayLike<number>, b: ArrayLike<number>, k: number): V3 => [a[0]! + k * b[0]!, a[1]! + k * b[1]!, a[2]! + k * b[2]!];
const cross = (a: ArrayLike<number>, b: ArrayLike<number>): V3 => [a[1]! * b[2]! - a[2]! * b[1]!, a[2]! * b[0]! - a[0]! * b[2]!, a[0]! * b[1]! - a[1]! * b[0]!];
const unit = (a: V3): V3 => { const l = Math.hypot(a[0], a[1], a[2]) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
const apart = (a: V3, b: V3): number => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
/** 줄 위로 볼 거리(모형의 좌표는 32비트다)와, 잘린 선분의 끝이 같은 점인 거리, 안쪽을 볼 때 들어갈 거리(mm) */
const [ON, SAME, IN] = [0.003, 0.03, 0.05];
/** 고리가 두른 넓이의 두 배(m 쪽에서 보아 반시계면 양수) */
const wide = (l: readonly V3[], m: V3): number => dot(l.reduce<V3>((s, p, k) => add(s, cross(p, l[(k + 1) % l.length]!), 1), [0, 0, 0]), m);
const holds = (r: readonly P2[], [x, y]: P2): boolean => { let yes = false; r.forEach((a, k) => { const b = r[(k + 1) % r.length]!; if (a[1] > y !== b[1] > y && x < a[0] + ((b[0] - a[0]) * (y - a[1])) / (b[1] - a[1])) yes = !yes; }); return yes; };
const near = (r: readonly P2[], p: P2): number => (holds(r, p) ? 0 : r.reduce((m, a, k) => { const b = r[(k + 1) % r.length]!; const s = [b[0] - a[0], b[1] - a[1]] as const; const l = s[0] * s[0] + s[1] * s[1]; const t = l ? Math.min(1, Math.max(0, ((p[0] - a[0]) * s[0] + (p[1] - a[1]) * s[1]) / l)) : 0; return Math.min(m, Math.hypot(a[0] + t * s[0] - p[0], a[1] + t * s[1] - p[1])); }, Infinity));
/** 면의 평면의 두 축 */
const flatOf = (m: V3): ((p: V3) => P2) => { const e = unit(cross(Math.abs(m[2]) < 0.9 ? [0, 0, 1] : [1, 0, 0], m)); const f = cross(m, e); return (p) => [dot(p, e), dot(p, f)]; };

/** chords: 자를 줄들(위에서 본 두 끝), rings: 토막들의 윤곽, axes: 위에서 본 두 축(axes[0] × axes[1] = 위). 토막마다의 면과 모서리 */
export function severOf(faces: readonly Side[], lines: readonly Edge[], chords: readonly (readonly [P2, P2])[], rings: readonly (readonly P2[])[], axes: readonly [V3, V3]): { faces: Side[]; edges: Edge[] }[] | 'hit' {
  const up = cross(axes[0], axes[1]);
  const seen = (p: V3): P2 => [dot(p, axes[0]), dot(p, axes[1])];
  // 새 면은 앞변의 엣지가 아니라 판의 재질이다: 밑면이나 윗면을 따른다
  const like = faces.reduce((b, f, i) => { const v = Math.abs(dot(f.m, up)) > 0.99 ? Math.abs(wide(f.loops[0]!, f.m)) + (dot(f.m, up) < 0 ? 1 : 0) : -1; return v > b.v ? { v, i } : b; }, { v: -1, i: 0 }).i;
  let now: Side[] = faces.map((f) => ({ ...f }));
  let edges: Edge[] = lines.map((e) => [...e]);
  const fresh: Edge[] = [];
  for (const [a, b] of chords) {
    const long = Math.hypot(b[0] - a[0], b[1] - a[1]);
    const d = [(b[0] - a[0]) / long, (b[1] - a[1]) / long] as const;
    const far = (p: V3): number => { const [x, y] = seen(p); const v = d[0] * (y - a[1]) - d[1] * (x - a[0]); return Math.abs(v) <= ON ? 0 : v; };
    const along = (p: V3): number => { const [x, y] = seen(p); return d[0] * (x - a[0]) + d[1] * (y - a[1]); };
    const within = (p: V3): boolean => { const t = along(p); return t > -SAME && t < long + SAME; };
    /** 두 점의 사이에서 줄과 만나는 점 */
    const mid = (p: V3, q: V3): V3 | null => { const [s, t] = [far(p), far(q)]; if (!(s * t < 0)) return null; const x = add(p, add(q, p, -1), s / (s - t)); return within(x) ? x : null; };
    const section: Edge[] = [];
    /** 나뉘지 않은 면에서 줄 위에 놓인 변: 안쪽 귀나 판의 귀에서 끝나는 이음은 거기 있던 모서리로 닫힌다 */
    const spare: Edge[] = [];
    const next: Side[] = [];
    for (const f of now) {
      const outer = f.loops.reduce((m, l) => (Math.abs(wide(l, f.m)) > Math.abs(wide(m, f.m)) ? l : m));
      for (const l of f.loops) if (l !== outer && l.some((p, k) => mid(p, l[(k + 1) % l.length]!) || (!far(p) && within(p)))) return 'hit';
      const nodes = new Set<V3>();
      const ring = outer.flatMap((p, k) => { const x = mid(p, outer[(k + 1) % outer.length]!); if (!far(p) && within(p)) nodes.add(p); if (x) nodes.add(x); return x ? [p, x] : [p]; });
      const order = [...nodes].sort((p, q) => along(p) - along(q) || dot(p, up) - dot(q, up));
      const [first, last] = [order[0], order.at(-1)];
      if (order.length < 2 || !first || !last || apart(first, last) < SAME) { next.push(f); continue; }
      let parts: V3[][] = [ring];
      // 줄을 따라 두 점씩: 그 사이가 면의 안이다
      const cuts = order.length === 2 ? [[first, last] as const] : order.length % 2 ? null : Array.from({ length: order.length / 2 }, (_, k) => [order[2 * k]!, order[2 * k + 1]!] as const);
      const lay = (): void => ring.forEach((p, k) => { const q = ring[(k + 1) % ring.length]!; if (nodes.has(p) && nodes.has(q) && !far(p) && !far(q)) spare.push([p, q]); });
      if (!cuts) { if (ring.every((p) => far(p) >= 0) || ring.every((p) => far(p) <= 0)) { lay(); next.push(f); continue; } return 'hit'; }
      for (const [p, q] of cuts) {
        parts = parts.flatMap((l) => {
          const [i, j] = [l.indexOf(p), l.indexOf(q)].sort((x, y) => x - y) as [number, number];
          if (i < 0) return [l];
          const [one, two] = [l.slice(i, j + 1), [...l.slice(j), ...l.slice(0, i + 1)]];
          // 한쪽이 줄 위의 변뿐이면 나뉘지 않는다
          if (![one, two].every((x) => x.some((v) => far(v)))) return [l];
          section.push([p, q]);
          return [one, two];
        });
      }
      if (parts.length < 2) { lay(); next.push(f); continue; }
      const flat = flatOf(f.m);
      const seats = parts.map((l) => ({ loops: [l], flat: l.map(flat) }));
      for (const l of f.loops) if (l !== outer) { const to = seats.find((s) => holds(s.flat, flat(l[0]!))); if (!to) return 'hit'; to.loops.push(l); }
      for (const s of seats) next.push({ ...f, loops: s.loops });
    }
    if (!section.length) return 'hit';
    // ── 잘린 자리의 고리 ──
    const left = section.filter(([p, q]) => apart(p, q) > 1e-6);
    while (left.length) {
      const [p, q] = left.pop()!;
      const loop = [p, q];
      while (apart(loop.at(-1)!, loop[0]!) > SAME) {
        const end = loop.at(-1)!;
        const meets = ([u, v]: Edge): boolean => apart(u, end) <= SAME || apart(v, end) <= SAME;
        const k = left.findIndex(meets);
        const before = loop.at(-2)!;
        const [u, v] = (k < 0 ? spare.find((x) => meets(x) && apart(x[0], before) > SAME && apart(x[1], before) > SAME) : left.splice(k, 1)[0]) ?? [];
        if (!u || !v || loop.length > section.length + spare.length + 2) return 'hit';
        loop.push(apart(u, end) <= SAME ? v : u);
      }
      loop.pop();
      if (loop.length < 3) return 'hit';
      // 두 토막에 하나씩, 서로 마주 본다
      const m = add([axes[0][0] * -d[1], axes[0][1] * -d[1], axes[0][2] * -d[1]], axes[1], d[0]);
      const ccw = wide(loop, m) > 0 ? loop : [...loop].reverse();
      next.push({ loops: [ccw], m, from: like }, { loops: [[...ccw].reverse()], m: [0 - m[0], 0 - m[1], 0 - m[2]], from: like });
      loop.forEach((x, k) => fresh.push([x, loop[(k + 1) % loop.length]!]));
    }
    now = next;
    edges = edges.flatMap(([p, q, c]): Edge[] => { const x = mid(p, q); return x ? [[p, x, c], [x, q, c]] : [[p, q, c]]; });
  }
  const out = rings.map((): { faces: Side[]; edges: Edge[] } => ({ faces: [], edges: [] }));
  const whose = (p: P2): number => rings.reduce((b, r, k) => { const v = near(r, p); return v < b.v - 1e-9 ? { v, k } : b; }, { v: Infinity, k: 0 }).k;
  for (const f of now) {
    // 면의 안쪽의 한 점: 가장 긴 변의 가운데에서 면의 안으로, 판의 살 쪽으로
    const outer = f.loops.reduce((m, l) => (Math.abs(wide(l, f.m)) > Math.abs(wide(m, f.m)) ? l : m));
    const turn = wide(outer, f.m) > 0 ? 1 : -1;
    const k = outer.reduce((m, p, i) => (apart(p, outer[(i + 1) % outer.length]!) > apart(outer[m]!, outer[(m + 1) % outer.length]!) + 1e-6 ? i : m), 0);
    const [p, q] = [outer[k]!, outer[(k + 1) % outer.length]!];
    const inward = unit(cross(f.m, add(q, p, -1)));
    out[whose(seen(add(add(add(p, add(q, p, -1), 0.5), inward, turn * IN), f.m, 0 - IN)))]!.faces.push(f);
  }
  for (const [p, q, c] of edges) out[whose(seen(add(p, add(q, p, -1), 0.5)))]!.edges.push([p, q, c]);
  // 이음의 모서리는 두 토막의 것이다. 판의 귀에서 끝나는 이음은 거기 있던 모서리를 함께 쓴다
  const had = (l: readonly Edge[], [p, q]: Edge): boolean => l.some(([u, v]) => (apart(u, p) < SAME && apart(v, q) < SAME) || (apart(u, q) < SAME && apart(v, p) < SAME));
  for (const [p, q] of fresh) { const x = seen(add(p, add(q, p, -1), 0.5)); rings.forEach((r, k) => { if (near(r, x) < SAME && !had(out[k]!.edges, [p, q])) out[k]!.edges.push([p, q]); }); }
  return out.some((x) => x.faces.length < 4) ? 'hit' : out;
}
