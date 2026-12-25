/** 603차 · 604차: 네모 덩이의 표로 가구를 짓는 도우미(시험 전용 — 앱의 셈을 쓰지 않는다). 길이는 mm, x 오른쪽 · y 뒤 · z 위 */
export type B = readonly [x0: number, y0: number, z0: number, x1: number, y1: number, z1: number];
export interface Block { name: string; boxes: B[]; path?: number[] }
/** 네모에서 네모들을 파낸 나머지 */
export const cut = (from: B, ...holes: B[]): B[] => holes.reduce<B[]>((l, h) => l.flatMap((b) => {
  const lo = [0, 1, 2].map((c) => Math.max(b[c]!, h[c]!));
  const hi = [0, 1, 2].map((c) => Math.min(b[c + 3]!, h[c + 3]!));
  if (lo.some((v, c) => v >= hi[c]!)) return [b];
  const out: B[] = [];
  const r = [...b];
  for (let c = 0; c < 3; c++) {
    if (r[c]! < lo[c]!) out.push(r.with(c + 3, lo[c]!) as unknown as B);
    r[c] = lo[c]!;
    if (r[c + 3]! > hi[c]!) out.push(r.with(c, hi[c]!) as unknown as B);
    r[c + 3] = hi[c]!;
  }
  return out;
}), [from]);
export const part = (name: string, box: B, ...holes: B[]): Block => ({ name, boxes: cut(box, ...holes) });
/** 겉면의 삼각형 */
export function mesh({ boxes }: Pick<Block, 'boxes'>): Float64Array {
  const cuts = [0, 1, 2].map((c) => [...new Set(boxes.flatMap((b) => [b[c]!, b[c + 3]!]))].sort((a, b) => a - b));
  const full = (at: readonly number[]): boolean => at.every((v, c) => v >= 0 && v + 1 < cuts[c]!.length) && boxes.some((b) => at.every((v, c) => cuts[c]![v]! >= b[c]! && cuts[c]![v + 1]! <= b[c + 3]!));
  const out: number[] = [];
  for (let i = 0; i + 1 < cuts[0]!.length; i++) for (let j = 0; j + 1 < cuts[1]!.length; j++) for (let k = 0; k + 1 < cuts[2]!.length; k++) {
    const at = [i, j, k];
    if (!full(at)) continue;
    for (let a = 0; a < 3; a++) for (const s of [0, 1]) {
      if (full(at.with(a, at[a]! + (s ? 1 : -1)))) continue;
      const [b, c] = [(a + 1) % 3, (a + 2) % 3];
      const p = (u: number, v: number): number[] => { const q = [0, 0, 0]; q[a] = cuts[a]![at[a]! + s]!; q[b] = cuts[b]![at[b]! + u]!; q[c] = cuts[c]![at[c]! + v]!; return q; };
      const q = [p(0, 0), p(1, 0), p(1, 1), p(0, 1)];
      if (!s) q.reverse();
      out.push(...q[0]!, ...q[1]!, ...q[2]!, ...q[0]!, ...q[2]!, ...q[3]!);
    }
  }
  return Float64Array.from(out);
}
/** 조금씩 도는 셈을 끝까지 */
export const run = <T,>(g: Generator<void, T>): T => { for (;;) { const r = g.next(); if (r.done) return r.value; } };
