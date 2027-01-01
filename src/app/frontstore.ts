/**
 * 636차: 「앞판의 줄과 틈 맞추기」(frontview.ts)에 넣은 것의 기억(DOM 없음). 이 파일에서만 맞는다(rowstore.ts와 같다): 가구 번호와 부품으로 적는다.
 *
 * - 길이는 mm다. 넣지 않은 칸은 null이고, 앱은 그것을 짐작하지 않는다(덮는 폭의 한계가 비었으면 견주지 않았다고 말한다)
 * - 읽은 값은 하나씩 확인한다
 */
import type { Middle } from '../convert/frames';
import type { N } from './frontjob';

export interface KeptFront {
  /** 어느 벽인가: 그 벽의 첫 가구의 번호. 고르지 않았으면 첫 벽 */
  wall: N;
  /** 맞출 장의 가구 번호 */
  ref: N;
  gap: N;
  /** 이만큼까지는 맞추려던 것으로 본다. 넣지 않았으면 처음 값 */
  limit: N;
  /** 가로 줄은 맞추고 세로 줄은 두나(또는 거꾸로) */
  rows: boolean;
  cols: boolean;
  hold: boolean;
  lap: N;
  cup: N;
  /** 637차: 짠 앞판의 가운데 가로대와 살이 따라갈 것 */
  middle: Middle;
  /** 맞추지 않을 변과 맞출 변(frontjob.ts Near.keys · Apart.keys) */
  turn: string[];
}
export const freshFront = (): KeptFront => ({ wall: null, ref: null, gap: null, limit: null, rows: true, cols: true, hold: false, lap: null, cup: null, middle: 'even', turn: [] });
type Obj = Record<string, unknown>;
const long = (v: unknown, zero = false): N => (typeof v === 'number' && (zero ? v >= 0 : v > 0) && v <= 1e4 ? v : null);
const unit = (v: unknown): N => (typeof v === 'number' && Number.isInteger(v) && v >= 0 && v < 1e6 ? v : null);
/** 넣은 것이 있나 */
export const filledFront = (k: KeptFront): boolean => k.wall !== null || k.ref !== null || k.gap !== null || k.limit !== null || !k.rows || !k.cols || k.hold || k.lap !== null || k.cup !== null || k.middle !== 'even' || k.turn.length > 0;
export const packFront = (k: KeptFront): Obj => ({
  ...(k.wall === null ? {} : { w: k.wall }), ...(k.ref === null ? {} : { a: k.ref }), ...(k.gap === null ? {} : { g: k.gap }), ...(k.limit === null ? {} : { l: k.limit }), ...(k.rows ? {} : { r: 0 }), ...(k.cols ? {} : { c: 0 }), ...(k.hold ? { h: 1 } : {}),
  ...(k.lap === null ? {} : { o: k.lap }), ...(k.cup === null ? {} : { u: k.cup }), ...(k.middle === 'even' ? {} : { m: k.middle }), ...(k.turn.length ? { t: k.turn } : {}),
});
export function readFront(v: unknown): KeptFront | null {
  if (typeof v !== 'object' || v === null || Array.isArray(v)) return null;
  const e = v as Obj;
  const turn = Array.isArray(e.t) ? [...new Set(e.t.filter((x): x is string => typeof x === 'string' && x.length > 0 && x.length <= 400))] : [];
  const out: KeptFront = { wall: unit(e.w), ref: unit(e.a), gap: long(e.g), limit: long(e.l), rows: e.r !== 0, cols: e.c !== 0, hold: e.h === 1, lap: long(e.o, true), cup: long(e.u, true), middle: e.m === 'lo' || e.m === 'hi' ? e.m : 'even', turn };
  return filledFront(out) ? out : null;
}
