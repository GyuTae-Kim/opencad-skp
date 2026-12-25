/** 594차: 부품의 번호(DOM 없음). 처음에는 목록의 차례이고, 앞에 뽑은 종이나 파일의 번호를 이어 가면(partnos.ts) 줄에 적힌 것이다. 번호를 적는 데는 모두 이것을 쓴다 */
import type { PlateRow } from './protocol';

type Rows = readonly Pick<PlateRow, 'no'>[];
export const noOf = (rows: Rows, row: number): number => rows[row]?.no ?? row + 1;
/** 거울로만 맞는 줄의 번호 */
export const twinNo = (r: Pick<PlateRow, 'twin' | 'twinNo'>): number => r.twinNo ?? r.twin! + 1;

/** 작은 것부터, 이어진 것은 「1~4」 */
export function runsOf(nos: readonly number[]): [from: number, to: number][] {
  const out: [number, number][] = [];
  for (const v of [...nos].sort((a, b) => a - b)) {
    const last = out[out.length - 1];
    if (last && last[1] === v - 1) last[1] = v;
    else out.push([v, v]);
  }
  return out;
}
export const runText = (l: readonly (readonly [number, number])[]): string => l.map(([a, b]) => (a === b ? `${a}` : `${a}~${b}`)).join(', ');
