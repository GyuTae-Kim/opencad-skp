/**
 * 598차: 재료비 셈(costview.ts)에 넣은 값과 통화를 이 브라우저 localStorage의 한 열쇠에 기억한다. 원판과 각재, 엣지, 철물의 값은 작업장의 것이라 파일마다가 아니라 어디서나 쓴다.
 * 이 파일에 넣은 값은 파일의 것으로도 따로 둔다(keep.ts): 다음 견적에서 값을 고쳐도 앞 견적의 값은 그대로다
 *
 * - 재질과 철물의 이름은 두지 않고 지문만 둔다(costkey.ts). 새로 넣은 것부터 2,000개까지
 * - 다른 기기로 옮기는 파일(JSON)도 같은 꼴이다. 통화가 서로 다르면 섞지 않는다
 * - 읽은 값은 하나씩 확인한다. 저장이 막히면 이 창에서만 쓴다. 이 앱보다 새 판(v > 1)이 적은 것은 읽지도 쓰지도 않는다. 모르는 칸은 다시 쓸 때 그대로 둔다
 */
import { isCostKey } from './costkey';
import { type Currency, isCurrency, isPrice } from './money';

export const COST_KEY = 'opencad-skp.prices';
const MOST = 2000;
export interface Book {
  currency: Currency;
  /** 값의 열쇠 → 값의 글. 새로 넣은 것이 뒤다 */
  prices: Map<string, string>;
}
/** 저장이 막혔을 때 이 창의 것 */
let session: Book | null = null;
/** 처음으로(시험) */
export const resetBook = (): void => void (session = null);

type Obj = Record<string, unknown>;
const obj = (v: unknown): Obj | null => (typeof v === 'object' && v !== null && !Array.isArray(v) ? (v as Obj) : null);
function stored(storage: Pick<Storage, 'getItem'> | null): Obj | null {
  try {
    const all = obj(JSON.parse(storage?.getItem(COST_KEY) ?? 'null')) ?? {};
    return typeof all.v === 'number' && all.v > 1 ? null : all;
  } catch {
    return {};
  }
}
const read = ({ s, p }: Obj): Book => ({
  currency: isCurrency(s) ? s : '',
  prices: new Map((Array.isArray(p) ? (p as unknown[]) : []).flatMap((x): [string, string][] => { const [key, price] = Array.isArray(x) ? (x as unknown[]) : []; return isCostKey(key) && isPrice(price) ? [[key, price]] : []; })),
});
const pack = ({ currency, prices }: Book): Obj => ({ s: currency, p: [...prices].slice(-MOST) });

export function loadBook(storage: Pick<Storage, 'getItem'> | null): Book {
  return session ? { ...session, prices: new Map(session.prices) } : read(stored(storage) ?? {});
}
/** 고친다. 같은 열쇠를 다른 창이 적었으면 나중 것이 남고, 다른 열쇠는 둔다. 저장하지 못했으면 false */
export function editBook(storage: Storage | null, edit: (book: Book) => void): boolean {
  const all = stored(storage);
  const book = loadBook(storage);
  edit(book);
  session = book;
  if (!storage || !all) return false;
  try {
    storage.setItem(COST_KEY, JSON.stringify({ ...all, v: 1, ...pack(book) }));
  } catch {
    // 이 창에서만 쓴다
    return false;
  }
  session = null;
  return true;
}

const APP = 'opencad-skp';
export const bookFile = (book: Book): string => JSON.stringify({ app: APP, type: 'prices', v: 1, ...pack(book) });
/** 가져온 파일의 글 → 값들. 이 앱의 값 파일이 아니거나 읽을 값이 없으면 null */
export function readBook(text: string): Book | null {
  let all: Obj | null;
  try {
    all = obj(JSON.parse(text.replace(/^\ufeff/, '')));
  } catch {
    return null;
  }
  if (all?.app !== APP || all.type !== 'prices' || all.v !== 1) return null;
  const book = read(all);
  return book.prices.size ? book : null;
}
