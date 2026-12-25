/** 590차: 치수 도면의 시험이 함께 쓰는 상자와 기둥(시험 전용 — 앱의 셈을 쓰지 않는다). 삼각형은 아홉 수씩, 모서리는 여섯 수씩(mm) */
export type Box = readonly [x0: number, y0: number, z0: number, x1: number, y1: number, z1: number];
type P3 = [number, number, number];

const FACES = [[0, 2, 3, 1], [4, 5, 7, 6], [0, 1, 5, 4], [2, 6, 7, 3], [0, 4, 6, 2], [1, 3, 7, 5]];
const EDGES = [[0, 1], [2, 3], [4, 5], [6, 7], [0, 2], [1, 3], [4, 6], [5, 7], [0, 4], [1, 5], [2, 6], [3, 7]];
const corner = (b: Box, k: number): P3 => [b[k & 1 ? 3 : 0], b[k & 2 ? 4 : 1], b[k & 4 ? 5 : 2]];

/** 상자의 삼각형. turn: 네모를 나누는 금의 쪽, flip: 뒤집힌 면 */
export const boxTris = (b: Box, turn = 0, flip = false): Float64Array =>
  Float64Array.from(FACES.flatMap((f) => {
    const q = f.map((_, k) => corner(b, f[(k + turn) % 4]!));
    if (flip) q.reverse();
    return [q[0]!, q[1]!, q[2]!, q[0]!, q[2]!, q[3]!].flat();
  }));
export const boxEdges = (b: Box): number[] => EDGES.flatMap(([p, q]) => [...corner(b, p!), ...corner(b, q!)]);

/** 세운 기둥: 옆면의 선은 부드러워 모서리에 없다. phase: 첫 점의 각(도) */
export function post([x, y, z]: P3, r: number, h: number, n = 24, phase = 0): { tris: Float64Array; edges: number[] } {
  const at = (k: number, up: number): P3 => {
    const t = (2 * Math.PI * k) / n + (phase * Math.PI) / 180;
    return [x + r * Math.cos(t), y + r * Math.sin(t), z + up];
  };
  const tris: number[] = [];
  const edges: number[] = [];
  for (let k = 0; k < n; k++) {
    tris.push(...at(k, 0), ...at(k + 1, 0), ...at(k + 1, h), ...at(k, 0), ...at(k + 1, h), ...at(k, h));
    if (k > 1) tris.push(...at(0, 0), ...at(k, 0), ...at(k - 1, 0), ...at(0, h), ...at(k - 1, h), ...at(k, h));
    edges.push(...at(k, 0), ...at(k + 1, 0), ...at(k, h), ...at(k + 1, h));
  }
  return { tris: Float64Array.from(tris), edges };
}
export const run = <T>(g: Generator<void, T>): T => {
  let r = g.next();
  while (!r.done) r = g.next();
  return r.value;
};
