/**
 * 617차(616차의 fitview.ts에서 옮김): 벽에 선 가구 하나의 앞면과 밑판의 높이, 걸레받이, 바닥까지 온 옆판을 부품의 상자에서 읽는다(순수 셈, DOM 없음). 「현장 벽에 맞추기」와, 보관한 장으로 벽을 채우는 워커(convert/cabs.ts)가 함께 쓴다.
 */
import type { FitPart, FitUnit, P2 } from './fitjob';
import type { Box } from './install';

type Frame = { n: ArrayLike<number>; off: number };
/** 그 부품이 높이 z에서 차지한 앞뒤의 구간들. 5 mm마다 본다(앞을 따낸 옆판이면 걸레받이가 지나간다) */
function runsOf(t: Float64Array, w: Frame, box: FitPart['box'], z: number): P2[] {
  const flat: [P2, P2, P2][] = [];
  for (let k = 0; k < t.length; k += 9) {
    const [a, b, c] = [0, 3, 6].map((o): P2 => [t[k + o]! * w.n[0] + t[k + o + 1]! * w.n[1] - w.off, t[k + o + 2]!]) as [P2, P2, P2];
    if (Math.abs((b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0])) > 1 && Math.min(a[1], b[1], c[1]) <= z && Math.max(a[1], b[1], c[1]) >= z) flat.push([a, b, c]);
  }
  const side = (a: P2, b: P2, p: P2): number => (b[0] - a[0]) * (p[1] - a[1]) - (b[1] - a[1]) * (p[0] - a[0]);
  const on = (p: P2): boolean => flat.some(([a, b, c]) => { const l = [side(a, b, p), side(b, c, p), side(c, a, p)]; return l.every((v) => v >= 0) || l.every((v) => v <= 0); });
  const out: P2[] = [];
  const n = Math.max(1, Math.ceil((box.v1 - box.v0) / 5));
  for (let k = 0; k < n; k++) {
    const [v0, v1] = [box.v0 + ((box.v1 - box.v0) * k) / n, box.v0 + ((box.v1 - box.v0) * (k + 1)) / n];
    // 얇은 판(앞을 보는 판)은 옆에서 본 면이 없다: 상자를 다 찬 것으로 본다
    if (flat.length && !on([(v0 + v1) / 2, z])) continue;
    const last = out.at(-1);
    if (last && Math.abs(last[1] - v0) < 1e-6) last[1] = v1;
    else out.push([v0, v1]);
  }
  return out;
}
/** 가구의 앞면을 이루는 판인가: 앞을 보는 쪽(deep)으로 깊거나, 나머지 두 쪽이 다 넓다. 판으로 읽힌 손잡이는 아니다 */
export const faces = (b: FitPart['box'], deep: 'u' | 'v'): boolean => { const [d, w, t] = [b[`${deep}1`] - b[`${deep}0`], deep === 'v' ? b.u1 - b.u0 : b.v1 - b.v0, b.z1 - b.z0]; return d > 100 || (w > 60 && t > 60); };
/** 부품마다의 상자(벽의 틀, z는 바닥에서)와 삼각형(모형의 자리). floor: 바닥의 높이 */
export function standOf(parts: readonly (FitPart & { tris: Float64Array })[], box: Box, w: Frame, floor: number): Pick<FitUnit, 'face' | 'low' | 'kicked' | 'feet'> {
  const boards = parts.filter((p) => p.board);
  const [W, D] = [box.u1 - box.u0, box.v1 - box.v0];
  const lying = boards.filter(({ box: b }) => b.z1 - b.z0 < 0.2 * Math.min(b.u1 - b.u0, b.v1 - b.v0) && b.u1 - b.u0 > 0.5 * W && b.v1 - b.v0 > 0.5 * D);
  const low = lying.length ? lying.reduce((m, p) => Math.min(m, p.box.z0), Infinity) : null;
  const kicked = low !== null && boards.some(({ box: b }) => b.z0 <= 10 && b.z1 <= low + 5 && b.v1 - b.v0 < 60 && b.u1 - b.u0 > 0.5 * W && b.v0 > box.v0 + 0.5 * D);
  const feet = low === null ? [] : boards.flatMap((p) => (p.box.z0 < low - 5 && !(kicked && p.box.v1 - p.box.v0 < 60) ? [{ u0: p.box.u0, u1: p.box.u1, runs: runsOf(p.tris, w, p.box, (low + Math.max(0, p.box.z0)) / 2 + floor) }] : []));
  const front = boards.some((p) => faces(p.box, 'v')) ? boards.filter((p) => faces(p.box, 'v')) : boards;
  return { face: front.reduce((m, p) => Math.max(m, p.box.v1), -Infinity), low, kicked, ...(feet.length ? { feet } : {}) };
}
