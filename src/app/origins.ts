/**
 * 628차: 다시 지은 가구(벽에 맞춤 · 구멍을 냄 · 상판을 나눔)의 부품마다 고치기 전의 어느 부품인가(순수 셈, DOM 없음). 가구 번호와 앞, 구멍과 이음의 자리가 이것으로 이어진다(furnview.ts).
 *
 * - 고친 장면의 구성 나무는 처음 것의 끝에 새 노드(필러 · 걸레받이 · 토막)만 더한 것이라, 처음 노드의 번호는 그대로다(convert/fit.ts). 노드 하나에 부품이 하나면 그것이다
 * - 한 그룹에 낱장으로 그린 판들은 노드로 가를 수 없고 목록의 차례도 크기에 따라 바뀐다. 같은 자리에 같은 크기인 것끼리 먼저 잇고, 남은 것(깎이거나 넓어진 것)은 상자가 가장 많이 겹친 것끼리 잇는다
 * - 일의 양: 부품의 수 + 한 노드 안에서 크기가 달라진 부품의 수의 제곱
 */
import { Grid } from '../grid';
import { type Apart, boxOf } from './apartmesh';
import type { SkpDoc } from './doc';
import { mmPerSceneUnit } from './units';

type V3 = [number, number, number];
export interface Made {
  d: Pick<SkpDoc, 'scene' | 'tree'>;
  aparts: readonly Apart[];
}
/** 부품이 든 노드. 노드로 된 부품이면 그 노드다 */
const holder = ({ node, path }: Apart): number => (node >= 0 ? node : (path.at(-1) ?? -1));
/** 같은 자리로 볼 거리(mm) */
const SAME = 0.05;

/** of: 고친 뒤의 부품마다 고치기 전의 부품(없으면 −1), cut: 토막이면 그것을 낸 처음 부품(아니면 −1). pieces: 새 노드마다 그것을 낸 부품(더한 판이면 −1) */
export function originsOf(was: Made, now: Made, pieces: readonly number[]): { of: number[]; cut: number[] } {
  const count = was.d.tree?.count ?? 0;
  const of = now.aparts.map(() => -1);
  const cut = now.aparts.map(() => -1);
  const groups = new Map<number, [number[], number[]]>();
  const put = (a: Apart, i: number, side: 0 | 1): void => { const at = holder(a); let g = groups.get(at); if (!g) groups.set(at, (g = [[], []])); g[side].push(i); };
  was.aparts.forEach((a, i) => put(a, i, 0));
  now.aparts.forEach((a, i) => { const at = holder(a); if (at >= count && at >= 0) cut[i] = pieces[at - count] ?? -1; else put(a, i, 1); });
  const mm = mmPerSceneUnit(now.d.scene.units);
  for (const [olds, news] of groups.values()) {
    if (olds.length === 1 && news.length === 1) { of[news[0]!] = olds[0]!; continue; }
    if (!olds.length || !news.length) continue;
    const box = (x: Made, i: number): { min: V3; max: V3 } => { const { min, max } = boxOf(x.d, x.aparts[i]!); return { min: min.map((v) => v * mm) as V3, max: max.map((v) => v * mm) as V3 }; };
    const [a, b] = [olds.map((i) => box(was, i)), news.map((i) => box(now, i))];
    const used = new Set<number>();
    const spots = new Grid(1);
    for (const x of a) spots.add(...x.min);
    b.forEach((x, k) => {
      let best = -1;
      spots.each(...x.min, SAME, (n) => { if (!used.has(n) && (best < 0 || n < best) && a[n]!.max.every((v, c) => Math.abs(v - x.max[c]!) < SAME)) best = n; });
      if (best >= 0) { used.add(best); of[news[k]!] = olds[best]!; }
    });
    // 크기가 달라진 것: 두 상자가 겹친 몫이 큰 짝부터
    const size = ({ min, max }: { min: V3; max: V3 }): number => max.reduce((m, v, c) => m * (v - min[c]!), 1);
    const both = b.flatMap((x, k) => (of[news[k]!]! >= 0 ? [] : a.flatMap((y, n) => {
      if (used.has(n)) return [];
      const lap = x.min.reduce((m, v, c) => m * Math.max(0, Math.min(x.max[c]!, y.max[c]!) - Math.max(v, y.min[c]!)), 1);
      return lap > 0.3 * Math.min(size(x), size(y)) ? [{ k, n, part: lap / (size(x) + size(y) - lap) }] : [];
    }))).sort((p, q) => q.part - p.part || p.k - q.k || p.n - q.n);
    for (const { k, n } of both) if (of[news[k]!]! < 0 && !used.has(n)) { used.add(n); of[news[k]!] = olds[n]!; }
  }
  return { of, cut };
}
