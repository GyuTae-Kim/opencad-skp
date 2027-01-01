/**
 * 637차: 「짠 문의 홈과 장부」(doorview.ts)에 넣은 것의 기억(DOM 없음). 이 파일에서만 맞는다(frontstore.ts와 같다): 문은 부품의 표시로 적는다.
 *
 * - 길이는 mm다. 넣지 않은 칸은 null이고, 앱은 그것을 짐작하지 않는다: 넣지 않은 것은 보지 않았다고 말한다
 * - 읽은 값은 하나씩 확인한다
 */
import type { N } from './frontjob';

/** 칸에 든 것이 무엇인가. solid: 통판(계절에 따라 움직임), sheet: 합판과 MDF, glass: 유리. 고르지 않았으면 모르는 것이다 */
export type Fill = 'solid' | 'sheet' | 'glass';
/** 길이의 칸들. deep: 홈의 깊이, room: 알판의 끝에서 홈 바닥까지(한 변), play: 홈의 폭에서 알판의 두께를 뺀 것, ten: 장부의 길이, shy: 장부의 바깥쪽 어깨 · hold: 밀렸을 때도 물려야 할 길이, swell: 통판의 한 변에 필요한 여유, glass: 유리의 한 변에 필요한 여유, cup: 컵과 홈 사이에 남길 살, screw: 컵의 가운데에서 나사까지의 높이 */
export const LENGTHS = ['deep', 'room', 'play', 'ten', 'shy', 'hold', 'swell', 'glass', 'cup', 'screw'] as const;
export type Length = (typeof LENGTHS)[number];
export interface KeptDoors {
  /** 어느 벽인가: 그 벽의 첫 가구의 번호 */
  wall: N;
  len: Record<Length, N>;
  /** 문(Face.key)마다 칸에 든 것 */
  fill: Record<string, Fill>;
  /** 홈을 넣지 않을 문 */
  skip: string[];
}
const none = (): Record<Length, N> => Object.fromEntries(LENGTHS.map((k) => [k, null])) as Record<Length, N>;
export const freshDoors = (): KeptDoors => ({ wall: null, len: none(), fill: {}, skip: [] });
type Obj = Record<string, unknown>;
const long = (v: unknown): N => (typeof v === 'number' && v >= 0 && v <= 1e4 ? v : null);
const FILLS: readonly string[] = ['solid', 'sheet', 'glass'] satisfies Fill[];
const key = (v: unknown): v is string => typeof v === 'string' && v.length > 0 && v.length <= 400;
/** 넣은 것이 있나 */
export const filledDoors = (k: KeptDoors): boolean => k.wall !== null || LENGTHS.some((x) => k.len[x] !== null) || Object.keys(k.fill).length > 0 || k.skip.length > 0;
export const packDoors = (k: KeptDoors): Obj => {
  const len = LENGTHS.flatMap((x) => (k.len[x] === null ? [] : [[x, k.len[x]] as const]));
  return { ...(k.wall === null ? {} : { w: k.wall }), ...(len.length ? { l: Object.fromEntries(len) } : {}), ...(Object.keys(k.fill).length ? { f: k.fill } : {}), ...(k.skip.length ? { s: k.skip } : {}) };
};
export function readDoors(v: unknown): KeptDoors | null {
  if (typeof v !== 'object' || v === null || Array.isArray(v)) return null;
  const e = v as Obj;
  const obj = (x: unknown): Obj => (typeof x === 'object' && x !== null && !Array.isArray(x) ? (x as Obj) : {});
  const l = obj(e.l);
  const out: KeptDoors = {
    wall: typeof e.w === 'number' && Number.isInteger(e.w) && e.w >= 0 && e.w < 1e6 ? e.w : null,
    len: Object.fromEntries(LENGTHS.map((x) => [x, long(l[x])])) as Record<Length, N>,
    fill: Object.fromEntries(Object.entries(obj(e.f)).filter(([k, x]) => key(k) && typeof x === 'string' && FILLS.includes(x))) as Record<string, Fill>,
    skip: Array.isArray(e.s) ? [...new Set(e.s.filter(key))] : [],
  };
  return filledDoors(out) ? out : null;
}
