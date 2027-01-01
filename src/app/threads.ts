/**
 * 633차: 조명의 전선을 조립의 어느 단계에서 끼우나(순수 셈, DOM 없음) — 전선은 구멍을 낸 판이 모두 선 다음에야 지나가고, 뒤판으로 막기 전이라야 두 쪽에서 손이 닿는다. 길과 구멍은 lightjob.ts가 낸 것이고, 적는 곳은 조립 설명서(stepview.ts)다.
 * 전에는 설명서에 전선이 없어, 뒤판을 붙인 다음에야 전선을 끼우지 않은 것을 알았다.
 *
 * - 자리는 모두 장면의 좌표에 mm를 곱한 것이다: 홈과 구멍을 낸 가구에서도 같은 자리라, 부품은 그 자리를 품은 판으로 찾는다
 * - 뒤판이나 그 앞에 덧댄 판을 붙이는 단계의 앞에 지나는 판이 모두 서 있으면 그 단계의 앞(before). 뒤판을 먼저 붙이는 차례면 마지막 판을 붙인 다음 앞에서(front). 막는 판이 없으면 그냥 그다음(after)
 * - 옆 장으로 넘어가는 전선은 장을 나란히 세운 다음의 일이라 한 장의 단계에 적지 않는다(across)
 * - 일의 양: 부품의 삼각형 수, 전선마다 단계의 수 × 지나는 판의 수
 */
import type { V3 } from '../convert/remesh';
import type { Mixed } from './filetext';

/** 가구 번호(나누지 않았으면 0)와 자리 */
export interface Spot {
  unit: number;
  at: V3;
}
export interface LampAt extends Spot {
  text: Mixed;
}
export interface WireAt {
  /** 어디에서 어디로, 얼마나 긴 전선인가 */
  text: Mixed;
  /** 시작한 조명(lamps의 몇째). 스위치면 −1 */
  lamp: number;
  /** 구멍마다, 그리고 두 끝 */
  holes: Spot[];
  ends: Spot[];
  path: V3[];
  stuck: boolean;
}
export interface Threads {
  lamps: LampAt[];
  wires: WireAt[];
  /** 빈 값이 있거나 셈하지 못해, 적지 못한 조명이나 전선이 있다 */
  lacks: boolean;
  /** 부딪히거나 모자란 것이 있다: 이대로는 홈과 구멍을 낼 수 없다 */
  bad: boolean;
  /** 이 가구에는 아직 홈과 구멍을 내지 않았다 */
  uncut: boolean;
}
type Span3 = { lo: V3; hi: V3 };
/** 막는 판으로 볼 가장 두꺼운 것과 가장 좁은 폭, 좌표의 끝자리(mm) */
const [THIN, WIDE, GRAIN] = [45, 100, 0.5];
export type Frame3 = readonly [right: V3, front: V3, up: V3];
const dot = (a: readonly number[], b: readonly number[]): number => a[0]! * b[0]! + a[1]! * b[1]! + a[2]! * b[2]!;
export const into = (f: Frame3, p: readonly number[]): V3 => f.map((v) => dot(v, p)) as V3;
/** 부품마다 그 틀에서의 상자 */
export const spansOf = (f: Frame3, parts: readonly ArrayLike<number>[]): Span3[] => parts.map((t) => {
  const [lo, hi]: [V3, V3] = [[Infinity, Infinity, Infinity], [-Infinity, -Infinity, -Infinity]];
  for (let k = 0; k + 2 < t.length; k += 3) for (let c = 0; c < 3; c++) { const v = f[c]![0]! * t[k]! + f[c]![1]! * t[k + 1]! + f[c]![2]! * t[k + 2]!; lo[c] = Math.min(lo[c]!, v); hi[c] = Math.max(hi[c]!, v); }
  return { lo, hi };
});
/** 그 자리를 품은 것 가운데 가장 얇은 것. 없으면 −1 */
export function holderOf(p: V3, spans: readonly Span3[]): number {
  let [best, thin] = [-1, Infinity];
  spans.forEach(({ lo, hi }, i) => {
    if (p.some((v, c) => v < lo[c]! - GRAIN || v > hi[c]! + GRAIN)) return;
    const t = ([0, 1, 2] as const).reduce((m, c) => Math.min(m, hi[c] - lo[c]), Infinity);
    if (t < thin) [best, thin] = [i, t];
  });
  return best;
}
/** 전선이 지나는 면의 뒤에 서서 그 길을 덮는 판들. 틀의 둘째 축은 앞쪽이다 */
export function backsOf(path: readonly V3[], spans: readonly Span3[]): number[] {
  if (!path.length) return [];
  const [lo, hi] = [0, 1].map((e) => [0, 1, 2].map((c) => path.reduce((m, p) => (e ? Math.max(m, p[c]!) : Math.min(m, p[c]!)), e ? -Infinity : Infinity))) as [number[], number[]];
  return spans.flatMap((s, i) => (s.hi[1] - s.lo[1] <= THIN && s.hi[0] - s.lo[0] >= WIDE && s.hi[2] - s.lo[2] >= WIDE && s.hi[1] <= lo[1]! + GRAIN && ([0, 2] as const).every((c) => Math.min(s.hi[c], hi[c]! + 1) - Math.max(s.lo[c], lo[c]! - 1) > 0) ? [i] : []));
}
/** 단계 하나: 앞에 놓인 것과 이번에 놓는 것 */
export interface Stage {
  before: ReadonlySet<number>;
  now: ReadonlySet<number>;
}
/** 어느 단계에서 끼우나. 지나는 판이 한꺼번에 서는 단계가 없으면 null */
export function whenOf(stages: readonly Stage[], need: readonly number[], backs: readonly number[]): { at: number; how: 'before' | 'after' | 'front' } | null {
  let first = -1;
  for (const [k, { before, now }] of stages.entries()) {
    if (need.every((i) => before.has(i)) && backs.some((i) => now.has(i))) return { at: k, how: 'before' };
    if (first < 0 && need.every((i) => before.has(i) || now.has(i))) first = k;
  }
  return first < 0 ? null : { at: first, how: backs.some((i) => stages[first]!.before.has(i) || stages[first]!.now.has(i)) ? 'front' : 'after' };
}
