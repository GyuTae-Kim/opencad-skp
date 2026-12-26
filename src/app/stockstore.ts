/**
 * 610차: 가진 재료의 장부(stock.ts)를 이 브라우저 localStorage의 한 열쇠에 둔다. 창고는 하나라 파일마다가 아니라 어디서나 쓴다.
 *
 * - 사람이 적은 재료와 사는 곳의 이름, 모형에서 옮긴 재질과 철물의 이름을 그대로 둔다: 지문만으로는 주문할 수 없다. 화면에서 그렇다고 말한다
 * - 고칠 때마다 적힌 것을 다시 읽어 고친다: 다른 창에서 적은 줄을 잃지 않는다. 저장이 막히면 이 창에서만 쓴다
 * - 이 앱보다 새 판(v > 1)이 적은 것이나 읽을 수 없는 것은 덮어쓰지 않는다. 몇 줄만 빼고 읽으면 가진 수가 틀리기 때문이다. 모르는 칸은 다시 쓸 때 그대로 둔다
 */
import { emptyStock, packStock, readStock, type Stock } from './stock';
import { STOCK_KEY } from './stockkey';

export { STOCK_KEY };
/** 저장이 막혔을 때 이 창의 것 */
let session: Stock | null = null;
/** 처음으로(시험) */
export const resetStock = (): void => void (session = null);

type Obj = Record<string, unknown>;
/** 적힌 것. 없으면 빈 것, 읽을 수 없으면 null */
function stored(storage: Pick<Storage, 'getItem'> | null): { all: Obj; book: Stock } | null {
  try {
    const text = storage?.getItem(STOCK_KEY);
    if (!text) return { all: {}, book: emptyStock() };
    const all = JSON.parse(text) as Obj;
    const book = all.v === 1 ? readStock(all) : null;
    return book && { all, book };
  } catch {
    return null;
  }
}
/** 장부. locked: 적힌 것을 읽을 수 없어 고칠 수 없다 */
export function loadStock(storage: Pick<Storage, 'getItem'> | null): { book: Stock; locked: boolean } {
  if (session) return { book: session, locked: false };
  const got = stored(storage);
  return { book: got?.book ?? emptyStock(), locked: !got };
}
/** 고친다. fresh: 적힌 것을 버리고 새로 적는다(파일에서 가져옴). 저장하지 못했으면 false */
export function editStock(storage: Storage | null, edit: (book: Stock) => void, fresh = false): boolean {
  const got = stored(storage);
  if (!got && !session && !fresh) return false;
  const book = session ?? got?.book ?? emptyStock();
  edit(book);
  try {
    if (!storage) throw new Error('저장소 없음');
    storage.setItem(STOCK_KEY, JSON.stringify({ ...got?.all, v: 1, ...packStock(book) }));
  } catch {
    session = book;
    return false;
  }
  session = null;
  return true;
}
