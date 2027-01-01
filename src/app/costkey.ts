/**
 * 598차: 재료비 셈에서 값을 기억하는 열쇠(DOM 없음). 다른 파일의 같은 원판 · 각재 · 엣지 · 철물이면 같은 열쇠다.
 *
 * - 재질의 이름은 연 파일의 글이라 지문만 넣는다. 크기는 0.1 mm로 반올림한 수 그대로 넣어, 지문이 우연히 같아도 다른 크기의 값을 쓰지 않는다
 * - 길이로 파는 것은 1 m의 값과 1 ft의 값을 따로 둔다
 */
import { lotMark } from './neststore';

/** 0.05에서 끝나는 치수가 끝자리 때문에 갈리지 않게 조금 비켜 반올림한다(goods.ts와 같다) */
const tenth = (mm: number): string => String(Math.round(10 * mm + 0.137) / 10);
const mats = (l: readonly string[]): string => lotMark(JSON.stringify([...l].sort((a, b) => (a < b ? -1 : a > b ? 1 : 0))));
export type Run = 'm' | 'ft';
export const boardKey = (l: readonly string[], thick: number, length: number, width: number): string => `b|${tenth(thick)}|${tenth(length)}x${tenth(width)}|${mats(l)}`;
export const barKey = (l: readonly string[], [w, t]: readonly [number, number], length: number): string => `r|${tenth(w)}x${tenth(t)}|${tenth(length)}|${mats(l)}`;
export const edgeKey = (mat: string, run: Run): string => `e|${run}|${lotMark(mat)}`;
/** mark: 철물의 종류의 지문(goods.ts GoodKind.key) */
export const goodsKey = (mark: string): string => `g|${mark}`;
/** 632차: 모형에 그리지 않고 발주에 넣은 것(벽 고정 · 조명)의 지문: 이름이 같으면 다른 파일에서도 같은 물건이다 */
export const fixMark = (name: string): string => lotMark(JSON.stringify(['fix', name]));
export const workKey = (kind: string, run?: Run): string => `w|${kind}${run ? `|${run}` : ''}`;
/** 622차: 도료 한 통. 이름의 지문과 통의 크기(L) */
export const paintKey = (name: string, can: number): string => `p|${lotMark(name.trim().toLowerCase())}|${Number(can.toFixed(4))}`;
export const isCostKey = (v: unknown): v is string => typeof v === 'string' && v.length < 80 && /^[bregwp]\|[\w.|]+$/.test(v);
