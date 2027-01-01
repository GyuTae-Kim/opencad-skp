/**
 * 619차: 이름표의 QR에 적는 글(DOM 없음) — 부품 한 장을 알아볼 것만 적고, 읽은 글에서 지금 목록의 그 한 장을 찾는다. 만드는 것은 qr.ts, 읽는 것은 scan.ts, 화면은 shopview.ts다.
 *
 * - 적는 것: 파일 내용의 지문의 앞 여덟 글자(현장), 부품 번호, 몇째/모두, 가구 번호, 그 한 장의 GUID의 길의 지문, 여러 벌이면 몇째 벌. 파일과 부품의 이름, 주소(URL)는 적지 않는다: 다른 앱으로 읽으면 뜻 없는 글이다
 * - 같은 부품이 넷이면 글도 넷이다. 한 장을 읽고 넷을 표시하지 않게
 * - 같은 파일이면 번호와 지문으로 그 한 장을, 고친 파일이면 지문이 이어지는 한 장을 찾는다. 이어진 부품의 번호가 다르면 크기나 구멍이 달라진 것이다: 앞 판의 이름표가 붙은 판을 새 부품으로 여기지 않게 그렇다고 준다
 * - GUID가 없는 파일에서 다른 파일의 이름표를 읽으면 번호만 맞는 것이라 짐작(guess)이다
 */
import type { Pieces } from './shopmarks';

export interface Tag {
  file: string;
  no: number;
  /** 몇째(1부터)와 모두 */
  nth: number;
  count: number;
  unit: number;
  /** GUID의 길의 지문. 없으면 빈 글 */
  path: string;
  /** 몇째 벌(모은 목록에서 여러 벌일 때) */
  set?: number;
}
const HEAD = 'OCS1';
export const fileMark = (key: string | null | undefined): string => (key ?? '').slice(0, 8).toUpperCase();
/** 숫자와 영어 대문자, 빗금과 줄표뿐이라 QR이 작다 */
export const tagText = ({ file, no, nth, count, unit, path, set }: Tag): string => [HEAD, file || '-', no, `${nth}-${count}`, unit, path.toUpperCase() || '-', ...(set ? [set] : [])].join('/');
/** 읽은 글 → 부품. 이 앱의 것이 아니면 null, 이 앱의 새 판이 적은 것이면 'new' */
export function readTag(s: string): Tag | 'new' | null {
  const text = s.normalize('NFKC').trim().toUpperCase();
  if (!/^OCS\d+\//.test(text)) return null;
  const [head, file = '', no = '', nths = '', unit = '', path = '', set, more] = text.split('/');
  if (head !== HEAD) return 'new';
  const whole = (v: string): number => (/^\d{1,9}$/.test(v) ? Number(v) : NaN);
  const [nth, count] = nths.split('-').map(whole) as [number, number | undefined];
  const out = { no: whole(no), nth, count: count ?? NaN, unit: whole(unit), ...(set === undefined ? {} : { set: whole(set) }) };
  if (more !== undefined || !/^(?:[0-9A-F]{8}|-)$/.test(file) || !/^(?:[0-9A-F]{8}|-)$/.test(path) || Object.values(out).some((v) => !Number.isInteger(v)) || out.no < 1 || out.nth < 1 || out.nth > out.count) return null;
  return { ...out, file: file === '-' ? '' : file, path: path === '-' ? '' : path.toLowerCase() };
}
/** 찾은 한 장. was: 이름표의 번호가 지금과 다르다(moved면 고친 파일에서 달라진 부품, 아니면 두 기기의 번호가 다름), moved: 고친 파일로 이어졌다(was가 없으면 번호가 같을 뿐이고, 크기까지 그대로인지는 모른다), guess: 번호만 맞다 */
export interface Sought {
  row: number;
  nth: number;
  was?: number;
  moved?: true;
  guess?: true;
}
/** other: 다른 모형의 것이거나 고친 모형에서 없어진 것, gone: 이 파일의 것인데 지금 목록에 없다(숨겼거나 뺐다) */
export type Lost = { why: 'other' | 'gone' };
/** 한 파일의 목록에서 찾는다. file: 이 파일의 지문의 앞 글자 */
export function seekTag(t: Tag, file: string, now: Pieces): Sought | Lost {
  const own = !!t.file && t.file === file;
  const row = now.rows.findIndex((r) => r.no === t.no);
  const count = row < 0 ? 0 : now.rows[row]!.count;
  if (t.path) {
    const same = (r: number, k: number): boolean => now.id(r, k).path === t.path;
    // 한 노드에 여럿 든 것은 지문이 같다: 적힌 몇째부터
    if (row >= 0 && t.nth <= count && same(row, t.nth - 1)) return { row, nth: t.nth - 1, ...(own ? {} : { moved: true as const }) };
    for (const r of [...(row >= 0 ? [row] : []), ...now.rows.keys()]) for (let k = 0; k < now.rows[r]!.count; k++) if (same(r, k)) return { row: r, nth: k, ...(now.rows[r]!.no === t.no ? {} : { was: t.no }), ...(own ? {} : { moved: true as const }) };
    return { why: own ? 'gone' : 'other' };
  }
  if (own) return row >= 0 && t.nth <= count ? { row, nth: t.nth - 1 } : { why: 'gone' };
  return row >= 0 && t.nth <= count && count === t.count && !now.id(row, t.nth - 1).path ? { row, nth: t.nth - 1, guess: true } : { why: 'other' };
}
/** 목록마다 한 장의 글을 내고, 읽은 것을 찾는 것(파일 하나나 여러 현장의 모음) */
export interface Tagger {
  of(row: number, nth: number): Tag | null;
  find(t: Tag): Sought | Lost;
}
export const taggerOf = (key: string | null, now: () => Pieces): Tagger => ({
  of: (row, nth) => { const p = now(); const r = p.rows[row]!; return { file: fileMark(key), no: r.no, nth: nth + 1, count: r.count, unit: p.unit(row, nth), path: p.id(row, nth).path }; },
  find: (t) => seekTag(t, fileMark(key), now()),
});
