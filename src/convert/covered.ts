/**
 * 640차: 다른 판의 끝이 덮은 구멍의 임자(순수 셈, DOM 없음) — 경첩의 받침이 문 뒤의 선반과 높이가 겹치면 선반의 마구리가 받침의 구멍 하나를 덮는다(swap.ts · inside.ts · fronts.ts · resize.ts).
 * 전에는 덮인 구멍을 모두 그 선반의 것으로 보았다: 문을 떼면 받침의 구멍이 남고, 문을 옮기면 둘 가운데 하나만 남고, 선반을 빼거나 올리면 받침의 구멍을 메우거나 데리고 갔다.
 *
 * - mate: 그 판의 마구리에 짝이 있다. joint: 같은 높이 · 같은 굵기의 구멍이 그 판의 끝에 더 있고, 맞은편 끝의 판에도 같은 자리에 있다. 둘은 그 판의 이음이다
 * - row · facing: 그 가운데 하나만. none: 아무것도 없다
 * - 받침의 구멍: 컵의 높이를 사이에 두고 마주 본 같은 굵기의 둘이고, 둘 다 다른 판의 이음이 아니다
 */
import type { Box } from './resize';

export type Claim = 'mate' | 'joint' | 'row' | 'facing' | 'none';
interface Hole { k: number; box: Box }
/** 판마다의 네모와 구멍, 몸통의 판들 */
export interface Boards { box(k: number): Box; holesOf(k: number): readonly Hole[]; boards: readonly number[] }
type Axis = 0 | 1 | 2;
const AXES = [0, 1, 2] as const;
const mid = (b: Box, c: Axis): number => (b[0][c] + b[1][c]) / 2;
const long = (b: Box, c: Axis): number => b[1][c] - b[0][c];
const meet = (a: Box, b: Box, by: number): boolean => AXES.every((c) => a[0][c] <= b[1][c] + by && a[1][c] >= b[0][c] - by);
const thin = (b: Box, l: readonly Axis[]): Axis => l.reduce((m, c) => (long(b, c) < long(b, m) ? c : m));
/** 줄로 볼 가장 넓은 간격(mm) */
const PITCH = 100;
const RANK: readonly Claim[] = ['none', 'facing', 'row', 'joint', 'mate'];

/** 덮은 판이 없으면 null. 여러 판이 덮었으면 가장 분명한 것. beside: 볼 판만(뚫린 구멍이면 이쪽 면에 댄 것) */
export function claimOf({ box, holesOf, boards }: Boards, h: Hole, beside: (o: number) => boolean = () => true): Claim | null {
  let best = -1;
  for (const o of boards) {
    const b = box(o);
    if (o === h.k || !meet(b, h.box, 0.5) || !beside(o)) continue;
    const claim = ((): Claim => {
      if (holesOf(o).some((m) => meet(m.box, h.box, 1) && AXES.filter((c) => Math.abs(mid(m.box, c) - mid(h.box, c)) < 1).length >= 2)) return 'mate';
      /** 구멍을 낸 판의 두께, 덮은 판의 두께, 그 끝을 따라가는 쪽 */
      const n = thin(box(h.k), AXES);
      const t = thin(b, AXES.filter((c) => c !== n));
      const u = AXES.find((c) => c !== n && c !== t)!;
      const like = (q: Hole): boolean => Math.abs(mid(q.box, t) - mid(h.box, t)) < 1 && Math.abs(long(q.box, u) - long(h.box, u)) < 0.3 && meet(b, q.box, 0.5);
      const apart = (q: Hole): number => Math.abs(mid(q.box, u) - mid(h.box, u));
      /** 고른 간격의 줄에 든 구멍: 선반을 얹은 줄 구멍은, 줄 밖에 따로 낸 구멍이 그 선반의 것이라는 까닭이 아니다 */
      const lined = (q: Hole): boolean => {
        // 칸막이는 두 면에 줄이 있다: 같은 면의 것만
        const at = holesOf(q.k).filter((x) => Math.abs(mid(x.box, n) - mid(q.box, n)) < 0.3 && Math.abs(mid(x.box, u) - mid(q.box, u)) < 0.3 && Math.abs(long(x.box, u) - long(q.box, u)) < 0.3).map((x) => mid(x.box, t)).sort((x, y) => x - y);
        const m = at.findIndex((v) => Math.abs(v - mid(q.box, t)) < 0.01);
        return [m - 2, m - 1, m].some((k) => k >= 0 && k + 2 < at.length && at[k + 1]! - at[k]! <= PITCH && Math.abs(at[k + 2]! - 2 * at[k + 1]! + at[k]!) < 0.2);
      };
      const row = holesOf(h.k).some((q) => q !== h && apart(q) > 3 && like(q) && !lined(q));
      const facing = boards.some((p) => p !== o && p !== h.k && (mid(box(p), n) - mid(b, n)) * (mid(box(h.k), n) - mid(b, n)) < 0 && meet(box(p), b, 1) && holesOf(p).some((q) => apart(q) < 1 && like(q)));
      return row ? (facing ? 'joint' : 'row') : facing ? 'facing' : 'none';
    })();
    best = Math.max(best, RANK.indexOf(claim));
  }
  return best < 0 ? null : RANK[best]!;
}
/** 컵의 높이 v(축 t)를 사이에 두고 마주 본 구멍: 같은 굵기이고 앞뒤 자리가 같다 */
export const twinOf = <H extends Hole>(h: H, list: readonly H[], v: number, t: Axis): H | undefined => list.find((q) => q !== h && Math.abs(mid(q.box, 1) - mid(h.box, 1)) < 1 && Math.abs(long(q.box, t) - long(h.box, t)) < 0.3 && Math.abs(mid(q.box, t) + mid(h.box, t) - 2 * v) < 1.5);
/** 그 판의 이음이 분명한가 */
export const fixes = (c: Claim | null | undefined): boolean => c === 'mate' || c === 'joint';
