/**
 * 574차: 엣지로 세기로 고른 옆면 재질을 이 브라우저 localStorage의 한 열쇠에 기억한다(edgeview.ts). 재단 배치의 값(neststore.ts)과 같은 규칙이다.
 *
 * - 재질 이름은 연 파일의 글이라 그대로 두지 않고 지문(FNV-1a 32비트)만 둔다. 새로 고른 것부터 100개까지. 고르기를 끈 재질은 지운다.
 * - 575차: 고른 재질의 테이프 두께(mm)도 지문과 함께 둔다(t). 넣지 않았으면 그 칸이 없어 저장한 글이 전과 같다. 고르기를 끄면 지우고, 이번 창에서 다시 고르면 되살린다.
 * - 583차: 「그 변 모두」로 정한 변은 변의 지문(edgewhole.ts)만 둔다(w). 정한 것이 없으면 그 칸이 없다. 새로 정한 것부터 2,000개까지이고, 재질을 엣지에서 꺼도 남아 다시 고르면 되살아난다.
 * - 저장이 막히면 이번 창에서만 쓴다. 읽은 값은 하나씩 확인하고, 이 앱보다 새 판(v > 1)이 적은 것은 읽지도 쓰지도 않는다. 모르는 칸은 다시 쓸 때 그대로 둔다.
 */
import { lotMark } from './neststore';

export const EDGE_KEY = 'opencad-skp.edges';
const MOST = 100;
/** 저장이 막혔을 때 이번 창의 것: 지문 → 골랐나 */
const session = new Map<string, boolean>();
/** 이번 창에서 넣은 두께: 지문 → mm */
const thick = new Map<string, number>();
/** 이번 창에서 「그 변 모두」로 정하거나 끈 변의 지문 */
const whole = new Map<string, boolean>();
const MOST_WHOLE = 2000;
/** 처음으로(시험) */
export const resetEdges = (): void => [session, thick, whole].forEach((m) => m.clear());

type Obj = Record<string, unknown>;
function stored(storage: Pick<Storage, 'getItem'> | null): Obj | null {
  try {
    const all: unknown = JSON.parse(storage?.getItem(EDGE_KEY) ?? 'null');
    if (typeof all !== 'object' || all === null || Array.isArray(all)) return {};
    return typeof (all as Obj).v === 'number' && ((all as Obj).v as number) > 1 ? null : (all as Obj);
  } catch {
    return {};
  }
}
const marksOf = (all: Obj | null, at: 'm' | 'w' = 'm'): string[] => {
  const l = all?.[at];
  return Array.isArray(l) ? [...new Set((l as unknown[]).filter((x): x is string => typeof x === 'string' && /^[0-9a-f]{8}$/.test(x)))] : [];
};

/** 이름들 가운데 엣지로 고른 것 */
export function loadEdges(storage: Pick<Storage, 'getItem'> | null, names: Iterable<string>): Set<string> {
  const marks = new Set(marksOf(stored(storage)));
  return new Set([...names].filter((s) => session.get(lotMark(s)) ?? marks.has(lotMark(s))));
}
const thickOf = (all: Obj | null, mark: string): number => {
  const v = typeof all?.t === 'object' && all.t !== null && Object.hasOwn(all.t, mark) ? (all.t as Obj)[mark] : 0;
  return thick.get(mark) ?? (typeof v === 'number' && Number.isFinite(v) && v > 0 ? v : 0);
};
/** 575차: 고른 것의 테이프 두께(mm). 넣지 않은 것은 없다 */
export function loadThick(storage: Pick<Storage, 'getItem'> | null, names: Iterable<string>): Map<string, number> {
  const all = stored(storage);
  return new Map([...names].map((s): [string, number] => [s, thickOf(all, lotMark(s))]).filter(([, v]) => v));
}
/** 595차: 재질의 지문 → 엣지로 골랐으면 테이프의 두께(mm), 아니면 0. 이 파일에 없는 재질도 묻는다 */
export function loadTapes(storage: Pick<Storage, 'getItem'> | null): (mark: string) => number {
  const all = stored(storage);
  const marks = new Set(marksOf(all));
  return (mark) => ((session.get(mark) ?? marks.has(mark)) ? thickOf(all, mark) : 0);
}
/** 고른 재질의 두께(0이면 지운다) */
export function saveThick(storage: Storage | null, name: string, mm: number): void {
  thick.set(lotMark(name), mm);
  saveEdge(storage, name, true);
}
/** 고르거나 끈다. 다른 창에서 고른 것은 둔다 */
export function saveEdge(storage: Storage | null, name: string, on: boolean): void {
  const mark = lotMark(name);
  session.set(mark, on);
  const all = stored(storage);
  if (!all) return;
  const m = [...marksOf(all).filter((x) => x !== mark), ...(on ? [mark] : [])].slice(-MOST);
  const { t: _, ...rest } = all;
  const t = Object.fromEntries(m.map((x) => [x, thickOf(all, x)] as const).filter(([, v]) => v));
  try {
    storage?.setItem(EDGE_KEY, JSON.stringify({ ...rest, v: 1, m, ...(Object.keys(t).length ? { t } : {}) }));
  } catch {
    // 이번 창에서만 쓴다
  }
}
/** 583차: 「그 변 모두」로 정한 변인가 */
export function loadWhole(storage: Pick<Storage, 'getItem'> | null): (key: string) => boolean {
  const had = new Set(marksOf(stored(storage), 'w'));
  const now = new Map(whole);
  return (key) => now.get(key) ?? had.has(key);
}
/** 정하거나 끈다. 다른 창에서 정한 것은 둔다 */
export function saveWhole(storage: Storage | null, on: readonly string[], off: readonly string[]): void {
  for (const x of off) whole.set(x, false);
  for (const x of on) whole.set(x, true);
  const all = stored(storage);
  if (!all) return;
  const drop = new Set([...on, ...off]);
  const { w: _, ...rest } = all;
  const w = [...marksOf(all, 'w').filter((x) => !drop.has(x)), ...new Set(on)].slice(-MOST_WHOLE);
  try {
    storage?.setItem(EDGE_KEY, JSON.stringify({ ...rest, v: 1, m: marksOf(all), ...(w.length ? { w } : {}) }));
  } catch {
    // 이번 창에서만 쓴다
  }
}
