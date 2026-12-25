/** 593차: 파일마다 기억한 것(keep.ts)이 있는지만 본다. 「판 부품」 탭은 이것으로 가구 나누기의 조각을 미리 받을지 정한다 */
import { safeStorage } from './backdrop';
import type { Kept } from './keep';

export const KEEP_KEY = 'opencad-skp.by-file';
/** 저장이 막혔거나 지문이 없을 때 이 창의 것. 열쇠는 파일의 지문이나 문서의 번호 */
export const session = new Map<string, Kept>();
export const anyKept = (): boolean => {
  try {
    return session.size > 0 || !!safeStorage()?.getItem(KEEP_KEY);
  } catch {
    return false;
  }
};
