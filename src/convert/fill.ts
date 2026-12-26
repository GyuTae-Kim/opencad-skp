/**
 * 614차: 고리들로 두른 평평한 면을 삼각형으로 채운다(순수 셈, DOM 없음). 치수를 바꾼 부품(resize.ts)의 면은 꼭짓점이 저마다 달리 움직여 모형의 삼각형을 그대로 쓸 수 없다.
 *
 * - 구멍마다 바깥 고리로 가는 다리를 놓아 고리 하나로 만들고, 볼록한 귀를 하나씩 떼어 낸다. 꼭짓점은 새로 만들지 않으므로 이웃한 면과 변이 그대로 맞는다
 * - 채운 넓이가 고리의 넓이와 다르면(고리가 서로 엇갈렸다) null이다
 * - 일의 양: 꼭짓점의 수의 제곱까지
 */
import type { P2 } from './dxf';
import { areaOf } from './outline';

interface Knot {
  i: number;
  p: P2;
  prev: Knot;
  next: Knot;
}
const turn = (a: P2, b: P2, c: P2): number => (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
const same = (a: P2, b: P2): boolean => a[0] === b[0] && a[1] === b[1];
/** 점이 세모(반시계) 안이나 변 위에 있나 */
const within = (a: P2, b: P2, c: P2, p: P2): boolean => turn(a, b, p) >= 0 && turn(b, c, p) >= 0 && turn(c, a, p) >= 0;

function ringOf(ids: readonly number[], q: (i: number) => P2): Knot {
  const l = ids.map((i): Knot => ({ i, p: q(i) }) as Knot);
  l.forEach((k, j) => { k.next = l[(j + 1) % l.length]!; k.prev = l[(j + l.length - 1) % l.length]!; });
  return l[0]!;
}
function* walk(from: Knot): Generator<Knot> {
  let k = from;
  do { yield k; k = k.next; } while (k !== from);
}
/** 고리의 안쪽으로 가는 선인가(그 꼭짓점에서) */
const inward = (a: Knot, b: P2): boolean => (turn(a.prev.p, a.p, a.next.p) > 0 ? turn(a.p, b, a.next.p) <= 0 && turn(a.p, a.prev.p, b) <= 0 : turn(a.p, b, a.prev.p) > 0 || turn(a.p, a.next.p, b) > 0);
const crosses = (a: P2, b: P2, c: P2, d: P2): boolean => {
  if (same(a, c) || same(a, d) || same(b, c) || same(b, d)) return false;
  return turn(a, b, c) * turn(a, b, d) <= 0 && turn(c, d, a) * turn(c, d, b) <= 0 && !(turn(a, b, c) === 0 && turn(a, b, d) === 0 && (Math.max(a[0], b[0]) < Math.min(c[0], d[0]) || Math.max(c[0], d[0]) < Math.min(a[0], b[0]) || Math.max(a[1], b[1]) < Math.min(c[1], d[1]) || Math.max(c[1], d[1]) < Math.min(a[1], b[1])));
};
/** 두 꼭짓점을 다리로 잇는다: 오가는 두 변이 생긴다 */
function bridge(a: Knot, b: Knot): void {
  const [a2, b2] = [{ i: a.i, p: a.p } as Knot, { i: b.i, p: b.p } as Knot];
  [a2.next, a.next.prev] = [a.next, a2];
  [b2.prev, b.prev.next] = [b.prev, b2];
  [a.next, b.prev] = [b, a];
  [b2.next, a2.prev] = [a2, b2];
}

/** loops: 안쪽을 왼쪽에 둔 고리들(바깥은 반시계, 구멍은 시계). 삼각형의 꼭짓점 번호(셋씩, 반시계) */
export function fillLoops(loops: readonly (readonly number[])[], q: (i: number) => P2): number[] | null {
  const sized = loops.map((ids) => ({ ids, area: areaOf(ids.map(q)) }));
  const [outers, holes] = [sized.filter((x) => x.area > 0), sized.filter((x) => x.area < 0)];
  if (!outers.length) return null;
  const out: number[] = [];
  // 바깥 고리가 여럿이면 구멍은 그것이 든 가장 작은 것에
  const has = (l: readonly number[], p: P2): boolean => { let on = false; l.forEach((i, k) => { const [a, b] = [q(i), q(l[(k + 1) % l.length]!)]; if (a[1] > p[1] !== b[1] > p[1] && p[0] < a[0] + ((b[0] - a[0]) * (p[1] - a[1])) / (b[1] - a[1])) on = !on; }); return on; };
  const owner = holes.map(({ ids }) => (outers.length < 2 ? outers[0]! : outers.filter((o) => has(o.ids, q(ids[0]!))).sort((a, b) => a.area - b.area)[0]));
  if (owner.some((o) => !o)) return null;
  for (const o of outers) {
    let ring = ringOf(o.ids, q);
    // 오른쪽 끝이 먼 구멍부터 잇는다
    const mine = holes.filter((_, k) => owner[k] === o).map(({ ids }) => [...walk(ringOf(ids, q))].reduce((m, k) => (k.p[0] > m.p[0] || (k.p[0] === m.p[0] && k.p[1] < m.p[1]) ? k : m))).sort((a, b) => b.p[0] - a.p[0]);
    const later = mine.map((k) => [...walk(k)]);
    for (const [n, k] of mine.entries()) {
      const near = [...walk(ring)].map((x) => ({ x, d: Math.hypot(x.p[0] - k.p[0], x.p[1] - k.p[1]) })).sort((a, b) => a.d - b.d);
      const edges = [...walk(ring), ...later.slice(n).flat()];
      const hit = near.find(({ x }) => inward(x, k.p) && inward(k, x.p) && !edges.some((e) => crosses(x.p, k.p, e.p, e.next.p)));
      if (!hit) return null;
      bridge(hit.x, k);
      ring = hit.x;
    }
    // 귀 떼기. 납작한 귀(한 줄에 놓인 셋)는 남은 것이 없을 때만 버린다
    let left = [...walk(ring)].length;
    let [k, stuck] = [ring, 0];
    while (left > 3) {
      const [a, b, c] = [k.prev, k, k.next];
      const s = turn(a.p, b.p, c.p);
      let ear = s > 1e-9;
      if (ear) for (let x = c.next; x !== a; x = x.next) if (turn(x.prev.p, x.p, x.next.p) <= 0 && !same(x.p, a.p) && !same(x.p, b.p) && !same(x.p, c.p) && within(a.p, b.p, c.p, x.p)) { ear = false; break; }
      if (ear || (stuck > left && Math.abs(s) <= 1e-9)) {
        if (ear) out.push(a.i, b.i, c.i);
        [a.next, c.prev] = [c, a];
        left--;
        [k, stuck] = [c.next, 0];
        continue;
      }
      if (++stuck > 2 * left + 2) return null;
      k = c;
    }
    if (turn(k.prev.p, k.p, k.next.p) > 1e-9) out.push(k.prev.i, k.i, k.next.i);
  }
  let made = 0;
  for (let t = 0; t < out.length; t += 3) made += turn(q(out[t]!), q(out[t + 1]!), q(out[t + 2]!)) / 2;
  const want = sized.reduce((n, x) => n + x.area, 0);
  return Math.abs(made - want) <= 1e-6 * want + 1e-6 ? out : null;
}
