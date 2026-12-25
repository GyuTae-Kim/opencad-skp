/**
 * 593차: 도면을 인쇄할 종이를 이 브라우저 localStorage의 한 열쇠에 기억한다 — 치수 도면(sizeview.ts), 조립 그림(apartview.ts), 가공 도면(drawview.ts), 작업 묶음(packview.ts)의 처음 값이 된다.
 * 종이는 인쇄기의 것이라 파일마다가 아니라 어디서나 쓴다. 미터 모형과 피트 · 인치 모형은 따로다. 저장이 막히면 이 창에서만 남고, 이 앱보다 새 판(v > 1)이 적은 것은 읽지도 쓰지도 않는다
 */
import { safeStorage } from './backdrop';
import { PAPERS } from './printscale';
import { plainUnit, type UnitsDisplay } from './units';

export const PAPER_KEY = 'opencad-skp.paper';
type Side = 'mm' | 'in';
const session: Partial<Record<Side, string>> = {};

const sideOf = (u: UnitsDisplay): Side => (['in', 'ft', 'yd'].includes(plainUnit(u).name) ? 'in' : 'mm');
function stored(): Record<string, unknown> | null {
  try {
    const all: unknown = JSON.parse(safeStorage()?.getItem(PAPER_KEY) ?? 'null');
    if (typeof all !== 'object' || all === null || Array.isArray(all)) return {};
    const { v } = all as { v?: unknown };
    return typeof v === 'number' && v > 1 ? null : (all as Record<string, unknown>);
  } catch {
    return {};
  }
}
/** 마지막에 고른 종이. 없으면 A4 세로나 Letter 세로 */
export function loadPaper(u: UnitsDisplay): string {
  const side = sideOf(u);
  const had = session[side] ?? stored()?.[side];
  return typeof had === 'string' && Object.hasOwn(PAPERS, had) ? had : side === 'in' ? 'letterp' : 'a4p';
}
export function savePaper(u: UnitsDisplay, paper: string): void {
  const side = sideOf(u);
  session[side] = paper;
  const all = stored();
  if (!all) return;
  try {
    safeStorage()?.setItem(PAPER_KEY, JSON.stringify({ ...all, v: 1, [side]: paper }));
  } catch {
    // 이 창에서만 쓴다
  }
}
