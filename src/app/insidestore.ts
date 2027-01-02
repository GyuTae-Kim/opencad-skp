/**
 * 638차: 「장 안의 선반 · 서랍 · 칸막이」(insideview.ts)에 넣은 것의 기억(DOM 없음). 이 파일에서만 맞는다(frontstore.ts와 같다): 선반과 칸막이는 부품의 표시로, 칸은 두 판과 바닥의 표시로 적는다.
 *
 * - 길이는 mm다. 선반의 높이는 그 칸의 바닥에서 밑면까지, 칸막이는 오른쪽으로 옮길 만큼이다
 * - 읽은 값은 하나씩 확인한다
 */
import type { N } from './frontjob';

/** 더할 선반: 어느 칸에, 무엇과 같은 것을, 어느 높이에 */
export interface KeptShelf { cell: string; like: string; z: number }
/** 639차: 쌓인 서랍 한 줄. tall: 처음부터 있던 서랍의 앞판의 높이, off: 뺀 것, adds: 더할 서랍(like: 본보기, on: 이 서랍의 바로 위에. 빈 글이면 맨 아래), even: 모두 고르게, snap: 통만 줄 구멍에 맞춤. 640차 box: 통의 새 높이(adds의 것은 저마다), top: 통의 위쪽 구멍이 위 끝을 따라간다 */
export interface KeptStack { tall: Record<string, number>; off: string[]; adds: { like: string; on: string; tall: N; box?: number }[]; gap: N; even?: true; snap?: true; box: Record<string, number>; top?: true }
export const freshStack = (): KeptStack => ({ tall: {}, off: [], adds: [], gap: null, box: {} });
export interface KeptInside {
  /** 어느 가구인가: 가구의 번호 */
  unit: N;
  shelves: Record<string, number>;
  off: string[];
  posts: Record<string, number>;
  adds: KeptShelf[];
  /** 이보다 낮은 칸은 말한다 */
  least: N;
  /** 639차: 서랍의 줄마다. 줄은 두 판과 맨 아래 서랍의 표시로 적는다 */
  stacks: Record<string, KeptStack>;
}
export const freshInside = (): KeptInside => ({ unit: null, shelves: {}, off: [], posts: {}, adds: [], least: null, stacks: {} });
type Obj = Record<string, unknown>;
const key = (v: unknown): v is string => typeof v === 'string' && v.length > 0 && v.length <= 1_200;
const long = (v: unknown): v is number => typeof v === 'number' && Math.abs(v) <= 1e4;
const obj = (v: unknown): Obj => (typeof v === 'object' && v !== null && !Array.isArray(v) ? (v as Obj) : {});
/** 그 줄에 넣은 것이 있나 */
export const changesStack = (k: KeptStack): boolean => Object.keys(k.tall).length + Object.keys(k.box).length + k.off.length + k.adds.length > 0 || k.gap !== null || !!k.even;
/** 바꿀 것이 있나 */
export const changesInside = (k: KeptInside): boolean => Object.keys(k.shelves).length + k.off.length + Object.keys(k.posts).length + k.adds.length > 0 || Object.values(k.stacks).some(changesStack);
/** 넣은 것이 있나 */
export const filledInside = (k: KeptInside): boolean => changesInside(k) || k.unit !== null || k.least !== null;
export const packInside = (k: KeptInside): Obj => ({
  ...(k.unit === null ? {} : { u: k.unit }), ...(Object.keys(k.shelves).length ? { s: k.shelves } : {}), ...(k.off.length ? { o: k.off } : {}), ...(Object.keys(k.posts).length ? { p: k.posts } : {}),
  ...(k.adds.length ? { a: k.adds.map((x) => [x.cell, x.like, x.z]) } : {}), ...(k.least === null ? {} : { l: k.least }),
  ...(Object.values(k.stacks).some((x) => changesStack(x) || x.snap || x.top) ? { d: Object.fromEntries(Object.entries(k.stacks).flatMap(([at, x]) => (changesStack(x) || x.snap || x.top ? [[at, { ...(Object.keys(x.tall).length ? { t: x.tall } : {}), ...(x.off.length ? { o: x.off } : {}), ...(x.adds.length ? { a: x.adds.map((y) => [y.like, y.on, y.tall, ...(y.box === undefined ? [] : [y.box])]) } : {}), ...(x.gap === null ? {} : { g: x.gap }), ...(x.even ? { e: 1 } : {}), ...(x.snap ? { s: 1 } : {}), ...(Object.keys(x.box).length ? { b: x.box } : {}), ...(x.top ? { p: 1 } : {}) }]] : []))) } : {}),
});
export function readInside(v: unknown): KeptInside | null {
  const e = obj(v);
  const lengths = (x: unknown): Record<string, number> => Object.fromEntries(Object.entries(obj(x)).filter((y): y is [string, number] => key(y[0]) && long(y[1])));
  const out: KeptInside = {
    unit: typeof e.u === 'number' && Number.isInteger(e.u) && e.u >= 0 && e.u < 1e6 ? e.u : null, shelves: lengths(e.s), off: Array.isArray(e.o) ? [...new Set(e.o.filter(key))] : [], posts: lengths(e.p),
    adds: Array.isArray(e.a) ? e.a.flatMap((x: unknown): KeptShelf[] => (Array.isArray(x) && key(x[0]) && key(x[1]) && long(x[2]) && x[2] >= 0 ? [{ cell: x[0], like: x[1], z: x[2] }] : [])) : [],
    least: long(e.l) && e.l > 0 ? e.l : null,
    stacks: Object.fromEntries(Object.entries(obj(e.d)).flatMap(([at, x]): [string, KeptStack][] => {
      if (!key(at)) return [];
      const own = obj(x);
      const tall = (y: unknown): y is number => long(y) && y > 0;
      return [[at, {
        tall: Object.fromEntries(Object.entries(lengths(own.t)).filter(([, y]) => y > 0)), off: Array.isArray(own.o) ? [...new Set(own.o.filter(key))] : [],
        adds: Array.isArray(own.a) ? own.a.flatMap((y: unknown) => (Array.isArray(y) && key(y[0]) && typeof y[1] === 'string' && y[1].length <= 1_200 ? [{ like: y[0], on: y[1], tall: tall(y[2]) ? y[2] : null, ...(tall(y[3]) ? { box: y[3] } : {}) }] : [])) : [],
        gap: long(own.g) && own.g >= 0 ? own.g : null, ...(own.e === 1 ? { even: true as const } : {}), ...(own.s === 1 ? { snap: true as const } : {}),
        box: Object.fromEntries(Object.entries(lengths(own.b)).filter(([, y]) => y > 0)), ...(own.p === 1 ? { top: true as const } : {}),
      }]];
    })),
  };
  return filledInside(out) ? out : null;
}
