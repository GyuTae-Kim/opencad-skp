/**
 * 567차: 판의 넓은 쪽에서 곧게 내려다볼 때 면마다 보이는 몫(순수 셈). plates.ts가 겉면이 아닌 면에 다른 면이 덮일 수 있을 때만 부른다.
 *
 * - 보이는 자리: 그 자리 위에 다른 면이 하나도 없는 곳. 566차까지는 가장 바깥 겉면에 덮였는지만 보아, 넓은 면의 홈 밑으로 지나가는 옆면 구멍의 바닥을 홈의 바닥처럼 세었다.
 * - 닫힌 입체에서 덮는 것은 늘 아래를 보는 면이므로(빈 데를 지나 처음 만나는 면) 그 면만 견준다. 한 면의 일부만 덮이면 보이는 몫을 볼록한 조각들로 돌려준다.
 * - 셈의 양: 자리를 반씩 나눠 덮는 면이 여덟 안쪽인 칸에서만 짝을 견준다. 나눠도 줄지 않는 것(한자리에 겹겹이 쌓인 것)은 더 나누지 않는다.
 */
import type { P2 } from './dxf';
import { areaOf, roundOf } from './outline';

/** 눌러 본 볼록한 조각(반시계)과 그 면 */
export interface Flap {
  f: number;
  p: P2[];
}

/** 볼록한 조각을 곧은 줄 하나로 가른다: 줄(dx·x + dy·y = d)의 아래쪽과 위쪽. 한쪽이 없으면 null */
function split(p: P2[], dx: number, dy: number, d: number): [P2[] | null, P2[] | null] {
  const h = p.map((v) => v[0] * dx + v[1] * dy - d);
  if (h.every((v) => v <= 0)) return [p, null];
  if (h.every((v) => v >= 0)) return [null, p];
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
      for (const { f, p } of l) split(p, k ? 0 : 1, k, d).forEach((q, i) => q && out[i]!.push({ f, p: q }));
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
    const edges = c.p.map((a, k): [number, number, number] => {
      const b = c.p[(k + 1) % c.p.length]!;
      // 바깥이 위쪽(+): 반시계로 도는 변의 오른쪽
      const [x, y] = [b[1] - a[1], a[0] - b[0]];
      const l = Math.hypot(x, y) || 1;
      return [x / l, y / l, (a[0] * x + a[1] * y) / l];
    });
    let both: P2[] | null = p;
    for (const e of edges) if (both) both = split(both, ...e)[0];
    if (!both || thin(both, tol) || high(c.f, middle(both)) <= high(f, middle(both))) return [p];
    keep(hid, f, both);
    const left: P2[][] = [];
    let rest: P2[] | null = p;
    for (const e of edges) {
      if (!rest) break;
      const [inside, outside] = split(rest, ...e);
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
        for (const c of cs) rest = rest.flatMap((q) => minus(f, q, c));
        for (const q of rest) keep(seen, f, q);
      }
  }
  return { seen, hid };
}
