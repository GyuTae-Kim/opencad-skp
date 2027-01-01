/**
 * 632차: 판의 한 면에 네모난 홈을 판다(순수 셈, DOM 없음) — 판의 면들에서 홈의 입구를 덜어 낸 면과 홈의 바닥 · 벽, 모서리를 준다. 가구 속의 조명(app/lightjob.ts)의 프로파일이 들 자리이고, fit.ts가 부른다(FitAsk.cuts의 deep). 구멍은 fit.ts가 뚫는다.
 *
 * - 두 끝이 막힌 홈과, 한쪽이나 두 끝이 판의 끝까지 열린 홈이다. 열린 끝은 판의 그 변까지 이어 판다: 변이 비스듬해도 그 변에서 끝난다. 변이 둘에 걸치면 파지 않는다(edge)
 * - 홈의 자리에 다른 구멍 · 홈 · 반대 면에서 파고든 것이 있으면 파지 않고 까닭을 준다(hit). 바닥보다 얕게 남는 살은 부르는 쪽이 본다
 * - 새 면은 홈을 판 면의 재질을 따른다(부르는 쪽)
 * - 일의 양: 판의 면의 꼭짓점의 수
 */
import type { P2 } from './dxf';
import { insideOf, type NotchFace } from './notch';
import type { V3 } from './remesh';

export interface Grooved {
  /** 바뀐 면(faces의 몇째)마다 새 고리들 */
  faces: { k: number; parts: V3[][][] }[];
  /** 홈의 바닥과 벽 */
  fresh: { loop: V3[]; m: V3 }[];
  /** 홈을 판 면(faces의 몇째) */
  like: number;
  /** 새 모서리와, 열린 끝에서 없어진 판의 모서리(두 점씩) */
  edges: [V3, V3][];
  gone: [V3, V3][];
}
const dot = (a: ArrayLike<number>, b: ArrayLike<number>): number => a[0]! * b[0]! + a[1]! * b[1]! + a[2]! * b[2]!;
const add = (a: ArrayLike<number>, b: ArrayLike<number>, k: number): V3 => [a[0]! + k * b[0]!, a[1]! + k * b[1]!, a[2]! + k * b[2]!];
const cross = (a: ArrayLike<number>, b: ArrayLike<number>): V3 => [a[1]! * b[2]! - a[2]! * b[1]!, a[2]! * b[0]! - a[0]! * b[2]!, a[0]! * b[1]! - a[1]! * b[0]!];
const has = (l: readonly P2[], [x, y]: P2): boolean => { let on = false; l.forEach((a, k) => { const b = l[(k + 1) % l.length]!; if (a[1] > y !== b[1] > y && x < a[0] + ((b[0] - a[0]) * (y - a[1])) / (b[1] - a[1])) on = !on; }); return on; };
const wide = (l: readonly P2[]): number => Math.abs(l.reduce((s, p, k) => { const q = l[(k + 1) % l.length]!; return s + p[0] * q[1] - q[0] * p[1]; }, 0));

/**
 * ring: 홈의 네모 [처음 끝의 한쪽, 맞은 끝의 한쪽, 맞은 끝의 다른 쪽, 처음 끝의 다른 쪽]. n: 홈을 파는 면이 보는 쪽(길이 1), deep: 깊이. open: 처음 끝과 맞은 끝이 판의 끝까지 열렸나. tol: 0.01 mm쯤. 길이는 모두 좌표의 단위다
 */
export function grooveOf(faces: readonly NotchFace[], ring: readonly V3[], n: V3, deep: number, open: readonly [boolean, boolean], tol: number): Grooved | 'miss' | 'edge' | 'hit' {
  const long = add(ring[1]!, ring[0]!, -1);
  const size = Math.hypot(...long);
  const u = long.map((v) => v / size) as V3;
  const v = cross(n, u);
  const flat = (p: ArrayLike<number>): P2 => [dot(p, u), dot(p, v)];
  const own = ring.map(flat);
  const [s0, s1] = [own[0]![0], own[1]![0]];
  const [t0, t1] = [Math.min(own[0]![1], own[2]![1]), Math.max(own[0]![1], own[2]![1])];
  const mid: P2 = [(s0 + s1) / 2, (t0 + t1) / 2];
  const level = dot(ring[0]!, n);
  const outerOf = (loops: readonly V3[][]): V3[] => loops.reduce((b, l) => (wide(l.map(flat)) > wide(b.map(flat)) ? l : b));
  const like = faces.findIndex(({ loops, m }) => dot(m, n) > 0.9999 && Math.abs(dot(loops[0]![0]!, n) - level) < 5 * tol && has(outerOf(loops).map(flat), mid));
  if (like < 0) return 'miss';
  const top = faces[like]!;
  const h = dot(top.loops[0]![0]!, n);
  const outer = outerOf(top.loops);
  const lift = ([s, t]: P2, z: number): V3 => add(add([n[0] * z, n[1] * z, n[2] * z], u, s), v, t);

  // ── 열린 끝: 홈의 두 옆줄이 만나는 판의 변 ──
  /** 그 변의 몇째 토막인가와, 토막을 따라가는 차례로 만나는 두 점 */
  interface Mouth { at: number; first: V3; last: V3 }
  const mouthAt = (way: -1 | 1): Mouth | null => {
    const hit = (t: number): { at: number; s: number } | null => {
      let best: { at: number; s: number } | null = null;
      outer.forEach((p, k) => {
        const [a, b] = [flat(p), flat(outer[(k + 1) % outer.length]!)];
        if (a[1] > t === b[1] > t) return;
        const s = a[0] + ((b[0] - a[0]) * (t - a[1])) / (b[1] - a[1]);
        if ((s - mid[0]) * way > 0 && (!best || (s - best.s) * way < 0)) best = { at: k, s };
      });
      return best;
    };
    const [a, b] = [hit(t0), hit(t1)];
    if (!a || !b || a.at !== b.at) return null;
    const [p, q] = [lift([a.s, t0], h), lift([b.s, t1], h)];
    const from = outer[a.at]!;
    return Math.hypot(...add(p, from, -1)) < Math.hypot(...add(q, from, -1)) ? { at: a.at, first: p, last: q } : { at: a.at, first: q, last: p };
  };
  const mouths = ([-1, 1] as const).map((way, k) => (open[k] ? mouthAt(way) : undefined));
  if (mouths.includes(null)) return 'edge';
  const [A, B] = mouths as [Mouth | undefined, Mouth | undefined];
  if (A && B && A.at === B.at) return 'edge';
  const atLow = (x: Mouth): [V3, V3] => (flat(x.first)[1] < flat(x.last)[1] ? [x.first, x.last] : [x.last, x.first]);
  const [a0, a1] = A ? atLow(A) : [lift([s0, t0], h), lift([s0, t1], h)];
  const [b0, b1] = B ? atLow(B) : [lift([s1, t0], h), lift([s1, t1], h)];
  /** 홈의 입구(위에서 보아 반시계) */
  const quad = [a0, b0, b1, a1] as const;
  const seen = quad.map(flat);

  // ── 그 자리에 다른 것이 있나 ──
  /** 조금 줄인 네모: 열린 끝의 변과 딱 맞닿은 것은 걸린 것이 아니다 */
  const slim = seen.map(([s, t]): P2 => { const c = seen.reduce<P2>((m, p) => [m[0] + p[0] / 4, m[1] + p[1] / 4], [0, 0]); const pull = (x: number, to: number): number => x + Math.sign(to - x) * Math.min(tol, Math.abs(to - x) / 2); return [pull(s, c[0]), pull(t, c[1])]; });
  const enters = (l: readonly V3[], deeper: number): boolean => l.some((p, k) => {
    const q = l[(k + 1) % l.length]!;
    const got = insideOf(slim, flat(p), flat(q));
    if (!got) return has(slim, flat(p)) && Math.max(dot(p, n), dot(q, n)) > deeper;
    const [x, y] = got.map((t) => dot(p, n) + t * (dot(q, n) - dot(p, n))) as [number, number];
    return Math.max(x, y) > deeper;
  });
  const floor = h - deep;
  for (const l of top.loops) if (enters(l, floor) || (l !== outer && has(l.map(flat), mid))) return l === outer ? 'edge' : 'hit';
  for (const [k, { loops, m }] of faces.entries()) {
    if (k === like) continue;
    if (Math.abs(dot(m, n)) > 0.9999) {
      const z = dot(loops[0]![0]!, n);
      // 바닥과 꼭 같은 높이도 뚫린 것이다
      if (z < floor - tol || z > h + tol) continue;
      if (loops.some((l) => enters(l, -Infinity)) || loops.reduce((on, l) => (has(l.map(flat), mid) ? !on : on), false)) return 'hit';
    } else if (loops.some((l) => enters(l, floor + tol))) return 'hit';
  }

  // ── 판의 면들 ──
  const out: Grooved = { faces: [], fresh: [], like, edges: [], gone: [] };
  const inner = top.loops.filter((l) => l !== outer);
  /** 입구의 한 점에서 홈의 맞은 끝으로 가서 다른 점으로 돌아오는 길 */
  const near = (p: V3, q: V3): boolean => Math.hypot(...add(p, q, -1)) < tol / 10;
  const partner = (p: V3): V3 => (near(p, a0) ? b0 : near(p, a1) ? b1 : near(p, b0) ? a0 : a1);
  if (!A && !B) out.faces.push({ k: like, parts: [[outer, [...quad].reverse(), ...inner]] });
  else if (A && B) {
    // 두 끝이 열리면 면이 둘로 나뉜다
    const walk = (from: Mouth, to: Mouth): V3[] => { const l = [from.last]; for (let k = (from.at + 1) % outer.length; ; k = (k + 1) % outer.length) { l.push(outer[k]!); if (k === to.at) break; } l.push(to.first); return l; };
    const halves = [walk(A, B), walk(B, A)];
    out.faces.push({ k: like, parts: halves.map((l) => [l, ...inner.filter((x) => has(l.map(flat), flat(x[0]!)))]) });
  } else {
    const x = (A ?? B)!;
    out.faces.push({ k: like, parts: [[outer.flatMap((p, k) => (k === x.at ? [p, x.first, partner(x.first), partner(x.last), x.last] : [p])), ...inner]] });
  }
  const down = (p: V3): V3 => add(p, n, 0 - deep);
  for (const x of [A, B]) {
    if (!x) continue;
    // 판의 끝의 면에서도 홈의 단면을 덜어 낸다
    let found = false;
    for (const [k, { loops, m }] of faces.entries()) {
      if (k === like || Math.abs(dot(m, n)) > 1e-3) continue;
      for (const [j, l] of loops.entries()) {
        const at = l.findIndex((p, i) => {
          const q = l[(i + 1) % l.length]!;
          const d = add(q, p, -1);
          const len = Math.hypot(...d);
          return len > tol && [x.first, x.last].every((c) => { const w = dot(add(c, p, -1), d) / len; return w > 0 - tol && w < len + tol && Math.hypot(...add(add(c, p, -1), d, 0 - w / len)) < 5 * tol; });
        });
        if (at < 0) continue;
        if (found) return 'hit';
        found = true;
        // 이웃한 면은 같은 변을 거꾸로 지난다
        const [p, q] = [x.last, x.first];
        const d = add(p, q, -1);
        const len = Math.hypot(...d);
        const e = d.map((c) => c / len) as V3;
        const see = (c: V3): P2 => [dot(add(c, q, -1), e), dot(c, n)];
        const box: P2[] = [[tol, floor + tol], [len - tol, floor + tol], [len - tol, h - tol], [tol, h - tol]];
        if (loops.some((r) => r.some((c, i) => insideOf(box, see(c), see(r[(i + 1) % r.length]!)) !== null)) || !has(l.map(see), [len / 2, floor - tol])) return 'hit';
        const next = l.flatMap((c, i) => (i === at ? [c, p, down(p), down(q), q] : [c]));
        const had = out.faces.find((f) => f.k === k);
        const now = [loops.map((r, i) => (i === j ? next : r))];
        if (had) return 'hit';
        out.faces.push({ k, parts: now });
      }
    }
    if (!found) return 'hit';
    out.gone.push([x.first, x.last]);
  }

  // ── 바닥과 벽 ──
  const low = quad.map(down);
  out.fresh.push({ loop: low, m: [...n] as V3 });
  quad.forEach((p, k) => {
    const j = (k + 1) % 4;
    // 1: 맞은 끝, 3: 처음 끝
    if ((k === 1 && B) || (k === 3 && A)) { out.edges.push([low[k]!, low[j]!]); return; }
    const q = quad[j]!;
    const way = add(q, p, -1);
    const m = cross(n, way);
    const len = Math.hypot(...m);
    // 벽은 홈의 속을 본다
    out.fresh.push({ loop: [low[k]!, p, q, low[j]!], m: m.map((c) => c / len) as V3 });
    out.edges.push([p, q], [low[k]!, low[j]!]);
  });
  quad.forEach((p, k) => out.edges.push([p, low[k]!]));
  return out;
}
