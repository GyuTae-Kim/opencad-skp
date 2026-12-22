/** 가까운 점 찾기(561차 앞 판과 견주기에서 뗐다). 견주기(compare.ts·comparenotes.ts, 인치)와 저장할 그물 다듬기(convert/cut.ts·bend.ts, 장면 단위)가 쓴다 */

export const MM = 25.4;
/** 같은 자리로 보는 거리(인치) = 0.1 mm */
export const TOL = 0.1 / MM;
/** 4×4 열 우선 */
export type M4 = Float64Array;

export function point(m: M4, x: number, y: number, z: number): [number, number, number] {
  return [m[0]! * x + m[4]! * y + m[8]! * z + m[12]!, m[1]! * x + m[5]! * y + m[9]! * z + m[13]!, m[2]! * x + m[6]! * y + m[10]! * z + m[14]!];
}

/** 점 찾기: 칸(허용 거리보다 넓다)마다 묶어 두고 이웃 칸까지 본다 — 칸 경계에 걸친 점도 놓치지 않는다 */
export class Grid {
  private readonly head = new Map<number, number>();
  private readonly next: number[] = [];
  readonly at: number[] = [];
  /** cell: 칸 너비 — 찾을 거리의 몇 배면 대개 한 칸만 본다 */
  constructor(private readonly cell = 4 * TOL) {}
  private static key(i: number, j: number, k: number): number {
    return Math.imul(i, 73856093) ^ Math.imul(j, 19349663) ^ Math.imul(k, 83492791);
  }
  get size(): number {
    return this.next.length;
  }
  add(x: number, y: number, z: number): number {
    const c = this.cell;
    const key = Grid.key(Math.floor(x / c), Math.floor(y / c), Math.floor(z / c));
    const n = this.next.length;
    this.next.push(this.head.get(key) ?? -1);
    this.head.set(key, n);
    this.at.push(x, y, z);
    return n;
  }
  /** r 안의 점을 모두 알린다 */
  each(x: number, y: number, z: number, r: number, fn: (n: number, d: number) => void): void {
    const c = this.cell;
    const seen: number[] = [];
    for (let i = Math.floor((x - r) / c); i <= Math.floor((x + r) / c); i++)
      for (let j = Math.floor((y - r) / c); j <= Math.floor((y + r) / c); j++)
        for (let k = Math.floor((z - r) / c); k <= Math.floor((z + r) / c); k++) {
          const key = Grid.key(i, j, k);
          // 다른 칸이 같은 열쇠를 낼 수 있다 — 한 번만 본다
          if (seen.includes(key)) continue;
          seen.push(key);
          for (let n = this.head.get(key) ?? -1; n >= 0; n = this.next[n]!) {
            const d = Math.hypot(this.at[3 * n]! - x, this.at[3 * n + 1]! - y, this.at[3 * n + 2]! - z);
            if (d <= r) fn(n, d);
          }
        }
  }
  /** r 안에서 가장 가까운 점(없으면 -1) */
  near(x: number, y: number, z: number, r: number): number {
    let best = -1;
    let at = Infinity;
    this.each(x, y, z, r, (n, d) => {
      if (d < at || (d === at && n < best)) {
        best = n;
        at = d;
      }
    });
    return best;
  }
}
