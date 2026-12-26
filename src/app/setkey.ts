/** 613차: 철물 구멍의 틀(setstore.ts)의 열쇠와, 틀을 기억해 두었는지. 판 부품 탭이 틀의 조각을 받기 전에 묻는다 */
export const SETS_KEY = 'opencad-skp.holesets';
export function anySets(storage: Pick<Storage, 'getItem'> | null): boolean {
  try {
    // 모두 지우면 빈 목록이 남는다
    return /"l":\[\{/.test(storage?.getItem(SETS_KEY) ?? '');
  } catch {
    return false;
  }
}
