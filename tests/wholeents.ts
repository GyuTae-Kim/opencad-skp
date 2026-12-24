/**
 * 583차: 엣지를 변의 일부에만 칠한 판과, 그 변들을 처음부터 끝까지 칠한 판을 함께 짓는 도우미(시험 전용 — 앱의 셈을 쓰지 않는다).
 * 앞의 것을 「그 변 모두」로 정한 답이 뒤의 것의 답과 같아야 한다
 */
import type { P2 } from './plateents';
import { panelEnts, type Paint, type Panel } from './riments';
import type { Ents } from './twowriters';

/** 재질의 번호: 0 넓은 면, 1·2 옆면. 이름은 부르는 쪽이 준다 */
type Mat = number | undefined;
/** 변 하나: 두 끝과 호의 가운데(호면), 나눈 자리(0~1)마다의 재질. 두께를 나눴으면 아래와 위 */
interface Side { mid?: P2; cuts: number[]; mats: (readonly [low: Mat, high: Mat])[] }
export interface WholePart { corners: P2[]; sides: Side[]; thick: number; tags: string[] }

const lens = ({ corners, sides }: WholePart, i: number): number => {
  const [a, b, c] = [corners[i]!, corners[(i + 1) % corners.length]!, sides[i]!.mid];
  const l = Math.hypot(a[0] - b[0], a[1] - b[1]);
  return c ? 2 * Math.hypot(a[0] - c[0], a[1] - c[1]) * Math.asin(l / 2 / Math.hypot(a[0] - c[0], a[1] - c[1])) : l;
};
/** 그 변에 일부만 칠한 재질마다 칠한 길이 */
export function partly(p: WholePart, i: number): Map<number, number> {
  const { cuts, mats } = p.sides[i]!;
  const at = [0, ...cuts, 1];
  const out = new Map<number, number>();
  for (const m of new Set(mats.flat())) {
    if (m === undefined) continue;
    const own = mats.map((l) => l.includes(m));
    const len = own.reduce((s, x, k) => s + (x ? at[k + 1]! - at[k]! : 0), 0) * lens(p, i);
    // 0.15 mm보다 덜 모자란 것은 끝까지 칠한 것이다
    if (mats.every(([a, b], k) => !own[k] || (a === m && b === m)) && lens(p, i) - len < 0.15) continue;
    out.set(m, len);
  }
  return out;
}
/** 엣지로 고른 재질 가운데 그 변에 가장 길게 칠한 것(길이가 같으면 이름이 앞서는 것). 없으면 undefined */
export function winner(p: WholePart, i: number, chosen: readonly number[], names: readonly string[]): Mat {
  const l = [...partly(p, i)].filter(([m]) => chosen.includes(m)).sort((x, y) => (Math.abs(x[1] - y[1]) > 1e-3 ? y[1] - x[1] : names[x[0]]! < names[y[0]]! ? -1 : 1));
  return l[0]?.[0];
}
/** 그 변들을 끝까지 칠한 판(점과 선은 그대로다) */
export const filled = (p: WholePart, by: (i: number) => Mat): WholePart => ({ ...p, sides: p.sides.map((s, i) => { const m = by(i); return m === undefined ? s : { ...s, mats: s.mats.map(() => [m, m] as const) }; }) });

/** 모형으로. rev: 앞뒤를 뒤집어 그린 면, hole: 네모난 관통 구멍(시계 방향) — 돌리거나 뒤집어 포개지지 않게 */
export function wholeEnts({ corners, sides, thick }: WholePart, face: Mat, { rev = false, hole }: { rev?: boolean; hole?: P2[] } = {}): Ents {
  const outline: P2[] = [], arcs: NonNullable<Panel['arcs']> = [], paint: Paint[][] = [];
  sides.forEach(({ mid, cuts, mats }, i) => {
    const [a, b] = [corners[i]!, corners[(i + 1) % corners.length]!];
    const at = (t: number): P2 => {
      if (!mid) return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
      const [p, q] = [a, b].map((v) => Math.atan2(v[1] - mid[1], v[0] - mid[0])) as [number, number];
      const turn = ((q - p) % (2 * Math.PI) + 2 * Math.PI) % (2 * Math.PI);
      const r = Math.hypot(a[0] - mid[0], a[1] - mid[1]);
      return [mid[0] + r * Math.cos(p + turn * t), mid[1] + r * Math.sin(p + turn * t)];
    };
    [0, ...cuts].forEach((t, k) => {
      arcs[outline.length] = mid ? { id: i, c: mid } : undefined;
      outline.push(at(t));
      paint.push(mats[k]!.map((out) => ({ ...(rev ? { rev } : {}), out })));
    });
  });
  const wide: Paint = { ...(rev ? { rev } : {}), out: face };
  return panelEnts({ outline, arcs, levels: [{ z: 0 }, { z: thick / 2 }, { z: thick }], paint, one: outline.map(() => true), top: wide, bottom: wide, ...(hole ? { holes: [{ pts: hole, paint: hole.map(() => ({})) }] } : {}) });
}

const W = 1, B = 2;
/** 무작위 판 하나. no: 크기가 서로 겹치지 않게 */
export function wholePart(roll: () => number, no: number): WholePart {
  const pick = <X,>(l: readonly X[]): X => l[Math.floor(roll() * l.length)]!;
  const tags: string[] = [];
  const [L, D] = [430 + 160 * no + pick([0, 12.7, 31.75, 7.35]), 170 + 45 * no + pick([0, 3.175, 9.2])];
  const kind = pick(['네모', '네모', '따냄', '모따기', '둥근 모서리']);
  const corners: P2[] = [[0, 0], [L, 0], [L, D], [0, D]];
  const mids = new Map<number, P2>();
  if (kind === '따냄') corners.splice(1, 0, [150, 0], [150, 24], [230, 24], [230, 0]);
  if (kind === '모따기') corners.splice(2, 1, [L, D - 40], [L - 40, D]);
  if (kind === '둥근 모서리') {
    corners.splice(2, 1, [L, D - 40], [L - 40, D]);
    mids.set(2, [L - 40, D - 40]);
  }
  if (kind !== '네모') tags.push(kind);
  const part: WholePart = { corners, sides: [], thick: pick([12, 18, 25]), tags };
  corners.forEach((_, i) => {
    const mid = mids.get(i);
    part.sides.push({ ...(mid ? { mid } : {}), cuts: [], mats: [] });
    const l = lens(part, i);
    const one = (m: Mat): readonly [Mat, Mat] => [m, m];
    /** 둥근 모서리는 여섯 토막으로 그린다 */
    const [n, side] = [6, part.sides[i]!];
    if (mid) {
      side.cuts = Array.from({ length: n - 1 }, (_, k) => (k + 1) / n);
      const [m, k] = [pick([undefined, undefined, W, W]), pick([2, 4, 6])];
      side.mats = Array.from({ length: n }, (_, j) => one(j < k ? m : undefined));
      if (m && k < n) tags.push('휜 변의 일부');
      return;
    }
    const m = pick([W, W, B]);
    const how = pick(['없음', '모두', '모두', '한쪽 빔', '한쪽 빔', '1 mm 모자람', '가운데 빔', '두 재질', '두께의 일부', '두께와 길이의 일부']);
    const t = 0.2 + 0.6 * roll();
    if (how === '없음' || how === '모두') side.mats = [one(how === '모두' ? m : undefined)];
    else if (how === '한쪽 빔') [side.cuts, side.mats] = [[t], roll() < 0.5 ? [one(m), one(undefined)] : [one(undefined), one(m)]];
    else if (how === '1 mm 모자람') [side.cuts, side.mats] = [[1 - 1 / l], [one(m), one(undefined)]];
    else if (how === '가운데 빔') [side.cuts, side.mats] = [[t / 2, t], [one(m), one(undefined), one(m)]];
    else if (how === '두 재질') [side.cuts, side.mats] = [[t], [one(W), one(B)]];
    else if (how === '두께의 일부') side.mats = [pick([[m, undefined], [undefined, m], [W, B]] as const)];
    else [side.cuts, side.mats] = [[t], [[m, undefined], one(roll() < 0.5 ? m : undefined)]];
    if (how !== '없음' && how !== '모두') tags.push(how);
  });
  return part;
}
