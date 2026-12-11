/**
 * 패널 크기(순수 함수): 넓은 화면의 오른쪽 패널 폭, 좁은 화면의 아래 시트 높이(작업 영역에 대한 비율).
 * 끌어서 바꾼 크기는 이 브라우저에만 기억한다(localStorage — 못 쓰면 이번 창에서만).
 */

export const PANEL_WIDTH_DEFAULT = 330;
export const PANEL_WIDTH_MIN = 240;
export const PANEL_WIDTH_MAX = 720;
/** 아래 시트 기본 높이(작업 영역 높이에 대한 비율) */
export const SHEET_DEFAULT = 0.46;
export const SHEET_MIN_PX = 120;
export const SHEET_MAX = 0.85;
/** 3D 보기에 늘 남길 높이(px) */
export const VIEW_MIN_PX = 80;

export const LAYOUT_KEY = 'opencad-skp.layout';

/**
 * 가르개를 끌지 않고 눌러 고르는 크기 단계(44차 — WCAG 2.5.7 끌기 대신 한 번 누르기, 키보드는 Enter): 패널 폭(px)·시트 높이(비율).
 * 지금보다 큰 첫 단계로, 가장 크면 가장 작은 단계로 돌아간다(창에 맞춘 제한은 부르는 쪽이 clamp로)
 */
export const PANEL_WIDTH_STEPS = [PANEL_WIDTH_MIN, PANEL_WIDTH_DEFAULT, 480] as const;
export const SHEET_STEPS = [0.3, SHEET_DEFAULT, 0.7] as const;

export function nextSize(cur: number, steps: readonly number[], eps: number): number {
  return steps.find((s) => s > cur + eps) ?? steps[0]!;
}

/** 패널 폭: 240~720px, 그리고 창 폭의 70%를 넘지 않게 */
export function clampPanelWidth(w: number, viewportW: number): number {
  const max = Math.max(PANEL_WIDTH_MIN, Math.min(PANEL_WIDTH_MAX, Math.floor(viewportW * 0.7)));
  if (!Number.isFinite(w)) return Math.min(PANEL_WIDTH_DEFAULT, max);
  return Math.round(Math.min(max, Math.max(PANEL_WIDTH_MIN, w)));
}

/** 시트 높이 비율: 120px 이상, 3D 보기 80px 이상 남게, 85% 이하 */
export function clampSheetFraction(f: number, workspaceH: number): number {
  if (!(workspaceH > 0)) return SHEET_DEFAULT;
  const min = Math.min(0.5, SHEET_MIN_PX / workspaceH);
  const max = Math.max(min, Math.min(SHEET_MAX, 1 - VIEW_MIN_PX / workspaceH));
  if (!Number.isFinite(f)) return Math.min(max, Math.max(min, SHEET_DEFAULT));
  return Math.min(max, Math.max(min, f));
}

export interface StoredLayout {
  panelWidth?: number;
  sheet?: number;
}

interface StorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}

function storage(): StorageLike | null {
  try {
    return globalThis.localStorage ?? null;
  } catch {
    return null;
  }
}

/**
 * 488차: 저장 읽기 한 곳 — 아는 칸(유한한 수만)과 모르는 칸(이 앱보다 새 판 탭이 더한 칸 — 다시 쓸 때 그대로 낸다, `__proto__`는 빼고).
 * 486차 안내 기억(guidestore)과 같은 꼴(Protocol Buffers Unknown Fields). 전에는 아는 칸만 돌려줘 storeLayout이 새 판 칸을 지웠다
 */
function readStored(s: StorageLike | null): { known: StoredLayout; rest: Record<string, unknown> } {
  try {
    const raw = s?.getItem(LAYOUT_KEY);
    if (!raw) return { known: {}, rest: {} };
    const o = JSON.parse(raw) as Record<string, unknown>;
    const known: StoredLayout = {};
    if (typeof o.panelWidth === 'number' && Number.isFinite(o.panelWidth)) known.panelWidth = o.panelWidth;
    if (typeof o.sheet === 'number' && Number.isFinite(o.sheet)) known.sheet = o.sheet;
    const keep = typeof o === 'object' && !Array.isArray(o);
    const rest = keep ? Object.fromEntries(Object.entries(o).filter(([k]) => k !== 'panelWidth' && k !== 'sheet' && k !== '__proto__')) : {};
    return { known, rest };
  } catch {
    return { known: {}, rest: {} };
  }
}

export function readLayout(s: StorageLike | null = storage()): StoredLayout {
  return readStored(s).known;
}

/**
 * 268차: 넘긴 칸만 저장소의 지금 값에 합쳐 쓴다(undefined면 그 칸을 지움) — 다른 탭이 그 사이 바꾼 다른 칸을 이 창의 옛 값으로 덮지 않게.
 * 292차: 썼으면 true(못 쓰면 이번 창에서만 — 부르는 쪽이 못 쓴 칸을 다음 쓰기에 함께 넘긴다)
 */
export function storeLayout(l: StoredLayout, s: StorageLike | null = storage()): boolean {
  // 488차: 모르는 칸(rest)도 그대로 낸다(아는 칸은 읽은 값 위에 넘긴 칸). 다시 쓸 수 없을 만큼 깊은 모르는 칸(JSON.stringify RangeError —
  // 301차 깊은 중첩 견딤)이면 모르는 칸만 빼고 쓴다(크기 저장이 막히지 않게)
  const { known, rest } = readStored(s);
  const next = { ...known, ...l };
  let text: string;
  try {
    text = JSON.stringify({ ...rest, ...next });
  } catch {
    text = JSON.stringify(next);
  }
  try {
    s?.setItem(LAYOUT_KEY, text);
    return !!s;
  } catch {
    /* 저장소를 못 쓰면 이번 창에서만 */
    return false;
  }
}
