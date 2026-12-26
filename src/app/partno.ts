/** 594차: 부품의 번호(DOM 없음). 처음에는 목록의 차례이고, 앞에 뽑은 종이나 파일의 번호를 이어 가면(partnos.ts) 줄에 적힌 것이다. 번호를 적는 데는 모두 이것을 쓴다 */
import { fmtCount } from './format';
import type { PlateRow } from './protocol';

type Rows = readonly Pick<PlateRow, 'no'>[];
export const noOf = (rows: Rows, row: number): number => rows[row]?.no ?? row + 1;
/**
 * 609차: 여러 현장을 모은 목록(pool.ts)의 번호는 현장의 차례 × SITE + 그 파일의 번호다. 종이와 화면에는 현장의 글자를 붙여 「가-12」로 적는다: 두 현장의 12번은 다른 부품이다.
 * 글자는 모음을 처음 만든 언어의 것(가나다나 ABC)으로 고정한다. 언어를 바꿔도 붙여 둔 이름표와 같게
 */
export const SITE = 1_000_000;
const HANGUL = '가나다라마바사아자차카타파하';
let letters: 'ko' | 'en' = 'ko';
export const setLetters = (v: 'ko' | 'en'): void => void (letters = v);
/** 1 → 가, 14 → 하, 15 → 가가 */
export function siteLetter(k: number): string {
  const l = letters === 'ko' ? HANGUL : 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';
  return k < 1 ? '' : siteLetter(Math.floor((k - 1) / l.length)) + l[(k - 1) % l.length]!;
}
export const noText = (no: number): string => (no < SITE ? String(no) : `${siteLetter(Math.floor(no / SITE))}-${no % SITE}`);
export const noTextOf = (rows: Rows, row: number): string => noText(noOf(rows, row));
/** 이름표에서 읽은 글 → 번호. 「12 (3/4)」처럼 몇째도 적혀 있으면 앞의 수만. 모은 목록에서 글자 없이 친 수는 그 번호가 하나뿐일 때만 */
export function readNo(typed: string, rows: Rows): number {
  const s = typed.normalize('NFKC').toUpperCase();
  const nos = rows.map((_, i) => noOf(rows, i));
  const sited = /^\s*([가-힣A-Z]+)\s*[-–]?\s*(\d+)/.exec(s);
  if (sited && nos.some((x) => x >= SITE)) return nos.find((x) => noText(x) === `${sited[1]}-${Number(sited[2])}`) ?? NaN;
  const no = Number(/^\D*(\d+)/.exec(s)?.[1] ?? NaN);
  const same = nos.filter((x) => x % SITE === no);
  return same.length === 1 ? same[0]! : NaN;
}
/** 거울로만 맞는 줄의 번호 */
export const twinNo = (r: Pick<PlateRow, 'twin' | 'twinNo'>): number => r.twinNo ?? r.twin! + 1;

/** 606차: 번호와 개수 「23 × 4」. 좁은 칸에서 곱하기와 수가 다른 줄로 갈리지 않게 붙임 빈칸으로 */
export const timesText = (no: number, n: number): string => (n > 1 ? `${noText(no)}\u00a0×\u00a0${fmtCount(n)}` : noText(no));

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
