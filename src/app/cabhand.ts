/**
 * 618차: 보관한 장의 좌우를 뒤집을 때 거울 모양이 따로 있어야 하는 철물을 찾는다(순수 셈, DOM 없음). 판과 구멍은 뒤집어 다시 켜면 되지만, 산 철물은 거울에 비춘 것이 없으면 달 수 없다. 뒤집는 것은 워커의 convert/cabs.ts mirrorBody다.
 *
 * - 거울에 비춘 것을 돌려 처음 것에 포갤 수 있으면 좌우가 없는 것이다. 돌리는 법은 장의 축을 따라 직각씩인 스물넷이다: 철물은 거의 장과 나란히 달린다. 비스듬히 단 것은 포개지지 않아 좌우가 있는 것으로 나올 수 있다
 * - 일의 양: 철물마다 꼭짓점의 수 × 스물넷
 */
import type { CabBody } from './protocol';

const TOL = 2000;
const found = new WeakMap<CabBody, string[]>();
/** 좌우가 있는 철물의 이름들 */
export function handedIrons(body: CabBody): string[] {
  let got = found.get(body);
  if (!got) found.set(body, (got = seek(body)));
  return got;
}
function seek({ nodes, faces, tris, irons }: CabBody): string[] {
  const group = new Map(irons.flatMap((l, g) => l.map((n) => [n, g] as const)));
  const of = nodes.map((_, n) => { for (let k = n; k >= 0; k = nodes[k]![0]) { const g = group.get(k); if (g !== undefined) return g; } return -1; });
  const points = irons.map((): number[][] => []);
  for (let k = 0, at = 0; k < faces.length; at += 9 * faces[k + 2]!, k += 3) { const g = of[faces[k + 1]!]!; if (g >= 0) for (let j = at; j < at + 9 * faces[k + 2]!; j += 3) points[g]!.push([tris[j]!, tris[j + 1]!, tris[j + 2]!]); }
  const names = irons.flatMap((l, g) => {
    if (!points[g]!.length || !handed(points[g]!)) return [];
    const n = l.map((x) => nodes[x]!).find((x) => x[2] || x[3]);
    return [n ? n[2] || n[3] : ''];
  });
  return [...new Set(names)];
}
const TURNS: readonly (readonly [readonly number[], readonly number[]])[] = [[0, 1, 2], [1, 2, 0], [2, 0, 1], [0, 2, 1], [2, 1, 0], [1, 0, 2]].flatMap((axes, k) => [0, 1, 2, 3, 4, 5, 6, 7].flatMap((s) => { const sign = [0, 1, 2].map((c) => (s & (1 << c) ? -1 : 1)); return (k < 3 ? 1 : -1) * sign.reduce<number>((m, v) => m * v, 1) < 0 ? [[axes, sign] as const] : []; }));
/** 거울에 비춘 것을 어떻게 돌려도 처음 것에 포개지지 않나 */
function handed(l: readonly number[][]): boolean {
  const [lo, hi] = [0, 1].map((e) => [0, 1, 2].map((c) => l.reduce((m, p) => (e ? Math.max(m, p[c]!) : Math.min(m, p[c]!)), e ? -Infinity : Infinity))) as [number[], number[]];
  const own = l.map((p) => p.map((v, c) => 2 * v - lo[c]! - hi[c]!));
  const cells = new Map<string, number[][]>();
  const key = (p: readonly number[], d: readonly number[] = [0, 0, 0]): string => p.map((v, c) => Math.floor(v / TOL) + d[c]!).join();
  for (const p of own) { const k = key(p); const had = cells.get(k); if (!had) cells.set(k, [p]); else if (!had.some((q) => q.every((v, c) => Math.abs(v - p[c]!) < 1))) had.push(p); }
  const has = (p: readonly number[]): boolean => { for (let x = -1; x < 2; x++) for (let y = -1; y < 2; y++) for (let z = -1; z < 2; z++) if (cells.get(key(p, [x, y, z]))?.some((q) => q.every((v, c) => Math.abs(v - p[c]!) <= TOL))) return true; return false; };
  const some = [...cells.values()].flat();
  return !TURNS.some(([axes, sign]) => axes.every((a, c) => Math.abs(hi[a]! - lo[a]! - hi[c]! + lo[c]!) <= TOL) && some.every((p) => has(axes.map((a, c) => sign[c]! * p[a]!))));
}
