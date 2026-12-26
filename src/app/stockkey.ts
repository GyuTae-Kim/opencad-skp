/** 610차: 장부(stockstore.ts)의 열쇠와, 장부를 쓰고 있는지. 판 부품 탭이 장부의 조각을 받기 전에 묻는다 */
export const STOCK_KEY = 'opencad-skp.stock';
export function anyStock(storage: Pick<Storage, 'getItem'> | null): boolean {
  try {
    return !!storage?.getItem(STOCK_KEY);
  } catch {
    return false;
  }
}
