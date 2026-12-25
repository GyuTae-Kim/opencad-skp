/**
 * 600차 검토: 「도면 한 벌」에서 보는 방향으로 놓인 치수를 가려낸다(순수 셈). 평행 투영에서 재는 두 점이 종이에서 겹쳐 보이면 치수선은 점으로 줄고 보조선과 글만 남는다.
 * 남은 글이 다른 치수선의 끝에 붙으면 그 치수로 잘못 읽히므로, 글 · 치수선 · 보조선 · 끝 표시를 모두 뺀다
 *
 * 어느 선이 어느 치수의 것인지는 해석기가 적지 않으므로, 선과 끝 표시를 적은 차례에서 되찾는다(scene-annotations.ts linearLines, scene.ts의 반지름 · 지름).
 * - 치수마다 치수선이 먼저이고, 그 두 끝에 닿는 보조선이 뒤다. 보조선마다 그 끝에 같은 방향의 넘침 표시가 하나씩 있어, 다음 치수의 치수선이 닿아 있어도 가른다
 * - 반지름과 지름은 치수선 뒤에 호 위의 점에서 글까지의 선이 올 수 있다. 그 선은 늘 그 치수의 글 자리에서 끝난다
 * - 치수선의 끝 표시는 넘침 표시 뒤이고, 바깥을 본다
 * - 셈의 양: 선분과 표시의 수에 비례한다
 */
import type { LineSet3d } from 'opencad-viewer3d/types';
import { Weld } from '../convert/hide';
import type { SkpAnnotationMarks, SkpDimensionMeta } from '../meta';
import { KIND_OVERSHOOT } from './dimmarks';

type V3 = ArrayLike<number>;
/** 보이는 길이가 잰 길이의 이 몫보다 짧으면 겹쳐 보이는 것이다 */
const ALONG = 0.02;
const sub = (a: V3, b: V3): V3 => [a[0]! - b[0]!, a[1]! - b[1]!, a[2]! - b[2]!];
const len = (a: V3): number => Math.hypot(a[0]!, a[1]!, a[2]!);
const far = (a: V3, b: V3): number => len(sub(a, b));
const unit = (v: V3): V3 => { const l = len(v); return [v[0]! / l, v[1]! / l, v[2]! / l]; };
/** 잰 방향이 보는 방향(단위)과 나란한가. 길이가 없으면 아니다 */
export function runsAlong(v: V3, back: V3): boolean {
  const l = len(v);
  return l > 0 && Math.hypot(v[1]! * back[2]! - v[2]! * back[1]!, v[2]! * back[0]! - v[0]! * back[2]!, v[0]! * back[1]! - v[1]! * back[0]!) < ALONG * l;
}

/** a에서 b까지가 반지름 · 지름 치수의 선이고, b에서 end까지가 그 글로 잇는 선인가 */
export type Leads = (a: V3, b: V3, end: V3) => boolean;
export function leadFinder(dims: readonly SkpDimensionMeta[]): Leads {
  const round = dims.filter((d) => d.kind !== 'linear' && d.direction);
  let most = 0;
  for (const { textPoint: at, value } of round) most = Math.max(most, value, Math.abs(at[0]), Math.abs(at[1]), Math.abs(at[2]));
  // 선은 32비트 수다
  const tol = Math.max(1e-9, 1e-6 * most);
  const weld = new Weld(tol);
  const own = new Map<number, SkpDimensionMeta[]>();
  for (const d of round) {
    const id = weld.id(...d.textPoint);
    const l = own.get(id);
    if (l) l.push(d);
    else own.set(id, [d]);
  }
  return (a, b, end) => !!own.get(weld.id(end[0]!, end[1]!, end[2]!))?.some(({ kind, direction, value, lineSpan }) => {
    const u = direction!;
    if (far(sub(b, a), [u[0] * value, u[1] * value, u[2] * value]) > 4 * tol) return false;
    // 해석기는 글이 호 밖의 앞쪽에 있을 때만 잇는다. 글이 그 선 위에 놓였으면 앞 끝에서 글까지의 길이도 안다
    const r = kind === 'diameter' ? value / 2 : value;
    const v = sub(end, [b[0]! - r * u[0], b[1]! - r * u[1], b[2]! - r * u[2]]);
    const on = v[0]! * u[0] + v[1]! * u[1] + v[2]! * u[2];
    return on > -4 * tol && len(v) > r - 4 * tol && Math.abs(len(v) - on) <= 4 * tol === !!lineSpan && (!lineSpan || Math.abs(far(end, a) - lineSpan[0]) <= 4 * tol);
  });
}

/** 치수선 묶음 하나에서 보는 방향으로 놓인 치수의 선분과 끝 표시의 번호 */
export function alongParts(l: Pick<LineSet3d, 'positions' | 'origin'>, m: SkpAnnotationMarks | undefined, back: V3, leads: Leads): { lines: Set<number>; marks: Set<number> } {
  const p = l.positions;
  const o = l.origin;
  const count = p.length / 6;
  const at = (s: number, end: 0 | 1): V3 => [0, 1, 2].map((k) => p[6 * s + 3 * end + k]! + (o ? o[k]! : 0));
  const same = (s: number, e: 0 | 1, t: number, f: 0 | 1): boolean => [0, 1, 2].every((k) => p[6 * s + 3 * e + k] === p[6 * t + 3 * f + k]);
  const out = { lines: new Set<number>(), marks: new Set<number>() };
  let next = 0;
  /** 다음 표시가 길이 long인 치수의 것으로 q에서 v 쪽을 보는가 */
  const fits = (over: boolean, q: V3, v: V3, long: number): boolean => {
    if (!m || next >= m.kind.length || (m.kind[next] === KIND_OVERSHOOT) !== over) return false;
    const g = m.geom.subarray(9 * next, 9 * next + 6);
    const tol = 1e-5 * (long + len(q));
    return Math.abs(m.span[next]! - long) <= tol && far(g.subarray(0, 3), q) <= tol && far(g.subarray(3, 6), unit(v)) <= 1e-3 + tol / len(v);
  };
  for (let s = 0; s < count; ) {
    const [a, b] = [at(s, 0), at(s, 1)];
    const [line, flip] = [sub(b, a), sub(a, b)];
    const long = len(line);
    const mark = next;
    const take = (over: boolean, q: V3, v: V3): boolean => fits(over, q, v, long) && !!++next;
    let end = s + 1;
    for (const e of [0, 1] as const) if (end < count && same(end, 1, s, e) && take(true, e ? b : a, sub(at(end, 1), at(end, 0)))) end++;
    // 길이와 폭은 앞 끝부터, 지름은 호 위의 점부터. 반지름은 호 위의 점에만
    if (take(false, a, flip)) take(false, b, line);
    else if (take(false, b, line)) take(false, a, flip);
    if (end === s + 1 && end < count && same(end, 0, s, 1)) {
      const q = at(end, 1);
      const v = sub(q, b);
      // 다음 표시가 그 선의 두 끝에 놓인 것이면 새 치수의 치수선이다
      if (leads(a, b, q) && !fits(false, q, v, len(v)) && !fits(false, b, sub(b, q), len(v))) end++;
    }
    if (runsAlong(line, back)) {
      for (let k = s; k < end; k++) out.lines.add(k);
      for (let k = mark; k < next; k++) out.marks.add(k);
    }
    s = end;
  }
  return out;
}
