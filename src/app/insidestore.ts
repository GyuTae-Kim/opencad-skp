/**
 * 638차: 「장 안의 선반과 칸막이」(insideview.ts)에 넣은 것의 기억(DOM 없음). 이 파일에서만 맞는다(frontstore.ts와 같다): 선반과 칸막이는 부품의 표시로, 칸은 두 판과 바닥의 표시로 적는다.
 *
 * - 길이는 mm다. 선반의 높이는 그 칸의 바닥에서 밑면까지, 칸막이는 오른쪽으로 옮길 만큼이다
 * - 읽은 값은 하나씩 확인한다
 */
import type { N } from './frontjob';

/** 더할 선반: 어느 칸에, 무엇과 같은 것을, 어느 높이에 */
export interface KeptShelf { cell: string; like: string; z: number }
export interface KeptInside {
  /** 어느 가구인가: 가구의 번호 */
  unit: N;
  shelves: Record<string, number>;
  off: string[];
  posts: Record<string, number>;
  adds: KeptShelf[];
  /** 이보다 낮은 칸은 말한다 */
  least: N;
}
export const freshInside = (): KeptInside => ({ unit: null, shelves: {}, off: [], posts: {}, adds: [], least: null });
type Obj = Record<string, unknown>;
const key = (v: unknown): v is string => typeof v === 'string' && v.length > 0 && v.length <= 1_200;
const long = (v: unknown): v is number => typeof v === 'number' && Math.abs(v) <= 1e4;
const obj = (v: unknown): Obj => (typeof v === 'object' && v !== null && !Array.isArray(v) ? (v as Obj) : {});
/** 바꿀 것이 있나 */
export const changesInside = (k: KeptInside): boolean => Object.keys(k.shelves).length + k.off.length + Object.keys(k.posts).length + k.adds.length > 0;
/** 넣은 것이 있나 */
export const filledInside = (k: KeptInside): boolean => changesInside(k) || k.unit !== null || k.least !== null;
export const packInside = (k: KeptInside): Obj => ({
  ...(k.unit === null ? {} : { u: k.unit }), ...(Object.keys(k.shelves).length ? { s: k.shelves } : {}), ...(k.off.length ? { o: k.off } : {}), ...(Object.keys(k.posts).length ? { p: k.posts } : {}),
  ...(k.adds.length ? { a: k.adds.map((x) => [x.cell, x.like, x.z]) } : {}), ...(k.least === null ? {} : { l: k.least }),
});
export function readInside(v: unknown): KeptInside | null {
  const e = obj(v);
  const lengths = (x: unknown): Record<string, number> => Object.fromEntries(Object.entries(obj(x)).filter((y): y is [string, number] => key(y[0]) && long(y[1])));
  const out: KeptInside = {
    unit: typeof e.u === 'number' && Number.isInteger(e.u) && e.u >= 0 && e.u < 1e6 ? e.u : null, shelves: lengths(e.s), off: Array.isArray(e.o) ? [...new Set(e.o.filter(key))] : [], posts: lengths(e.p),
    adds: Array.isArray(e.a) ? e.a.flatMap((x: unknown): KeptShelf[] => (Array.isArray(x) && key(x[0]) && key(x[1]) && long(x[2]) && x[2] >= 0 ? [{ cell: x[0], like: x[1], z: x[2] }] : [])) : [],
    least: long(e.l) && e.l > 0 ? e.l : null,
  };
  return filledInside(out) ? out : null;
}
