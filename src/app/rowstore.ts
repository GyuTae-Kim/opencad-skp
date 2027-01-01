/**
 * 634차: 「이어진 장의 폭 나누기」(rowview.ts)에 넣은 것의 기억(DOM 없음). 이 파일에서만 맞는다(sizestore.ts와 같다): 가구 번호와 부품으로 적는다.
 *
 * - 길이는 mm다. 넣지 않은 칸은 null이고, 앱은 그것을 짐작하지 않는다(가장 좁은 폭이 비었으면 견주지 않았다고 말한다)
 * - 줄에 선 것마다의 값은 줄이 달라도 한데 둔다: 다른 줄을 골랐다 돌아와도 남는다
 * - 읽은 값은 하나씩 확인한다
 */
import type { N } from './rowjob';

export interface RowItem {
  /** 줄에 선 것(rowjob.ts Member.key) */
  key: string;
  to: N;
  share: boolean;
  lo: N;
  hi: N;
}
export interface KeptRow {
  /** 어느 줄인가(rowjob.ts Row.key). 비었으면 첫 줄 */
  at: string;
  /** 줄의 새 길이 */
  long: N;
  hold: 'left' | 'right';
  how: 'even' | 'ratio';
  /** 장 속의 칸을 나누는 법 */
  split: 'even' | 'ratio';
  /** 선이 맞은 다른 줄도 함께 */
  follow: boolean;
  /** 줄어든 칸을 가로지르는 철물은 새 길이로 자르거나 바꾼다 */
  cut: boolean;
  items: RowItem[];
  /** 구멍과 따낸 자리 가운데 처음에 정한 것과 반대로 할 것: 판(부품의 글)과 왼쪽부터 몇째 */
  flip: [id: string, nth: number][];
}
export const freshRow = (): KeptRow => ({ at: '', long: null, hold: 'left', how: 'even', split: 'even', follow: true, cut: false, items: [], flip: [] });
export const blankItem = (key: string): RowItem => ({ key, to: null, share: false, lo: null, hi: null });
type Obj = Record<string, unknown>;
const list = (v: unknown): unknown[] => (Array.isArray(v) ? v : []);
const long = (v: unknown, zero = false): N => (typeof v === 'number' && (zero ? v >= 0 : v > 0) && v <= 1e5 ? v : null);
const word = (v: unknown, most: number): v is string => typeof v === 'string' && v.length > 0 && v.length <= most;
const count = (v: unknown): v is number => typeof v === 'number' && Number.isInteger(v) && v >= 0 && v < 1e6;
export const packRow = (k: KeptRow): Obj => ({
  a: k.at, ...(k.long === null ? {} : { l: k.long }), ...(k.hold === 'right' ? { r: 1 } : {}), ...(k.how === 'ratio' ? { p: 1 } : {}), ...(k.split === 'ratio' ? { q: 1 } : {}), ...(k.follow ? {} : { f: 0 }), ...(k.cut ? { c: 1 } : {}),
  i: k.items.map((x) => [x.key, x.to, +x.share, x.lo, x.hi]), ...(k.flip.length ? { h: k.flip } : {}),
});
export function readRow(v: unknown): KeptRow | null {
  if (typeof v !== 'object' || v === null || Array.isArray(v)) return null;
  const e = v as Obj;
  const items = list(e.i).flatMap((x): RowItem[] => { const [key, to, share, lo, hi] = list(x); return word(key, 300) ? [{ key, to: long(to), share: share === 1, lo: long(lo, true), hi: long(hi) }] : []; });
  const out: KeptRow = {
    at: word(e.a, 300) ? e.a : '', long: long(e.l), hold: e.r === 1 ? 'right' : 'left', how: e.p === 1 ? 'ratio' : 'even', split: e.q === 1 ? 'ratio' : 'even', follow: e.f !== 0, cut: e.c === 1,
    items: items.filter((x) => x.to !== null || x.share || x.lo !== null || x.hi !== null), flip: list(e.h).flatMap((x): KeptRow['flip'] => { const [id, nth] = list(x); return word(id, 300) && count(nth) ? [[id, nth]] : []; }),
  };
  return out.items.length || out.long !== null || out.flip.length ? out : null;
}
