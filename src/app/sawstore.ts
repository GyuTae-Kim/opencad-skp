/**
 * 612차: 원판을 켜는 차례(sawview.ts)에 쓰는 톱의 한계와 고른 것을 이 브라우저 localStorage의 한 열쇠에 기억한다. 작업장의 톱은 파일마다 다르지 않다.
 *
 * - 길이는 친 글 그대로 두고, 미터 모형과 피트 · 인치 모형을 따로 둔다. 소수점을 쓰는 법이 다른 언어로 바꿨으면 그 언어의 수로 고쳐 준다(neststore.ts와 같은 규칙). 빈 글은 한계 없음이다
 * - 읽은 값은 하나씩 확인한다. 저장이 막히면 이 창에서만 쓴다. 이 앱보다 새 판(v > 1)이 적은 것은 읽지도 쓰지도 않는다. 모르는 칸은 다시 쓸 때 그대로 둔다
 */
import { nestLength } from './neststore';
import { num } from './partscsv';

export const SAW_KEY = 'opencad-skp.saw';
export const SAW_LIMITS = ['far', 'long'] as const;
export type SawLimit = (typeof SAW_LIMITS)[number];
export const SAW_FIRST = ['auto', 'rip', 'cross'] as const;
export interface SawPick {
  first: (typeof SAW_FIRST)[number];
  /** 조기대의 가장 먼 자리와 톱의 가장 긴 켜기(친 글) */
  limit: Record<SawLimit, string>;
  /** 남는 토막의 가장자리까지 걷는다 · 배치도 인쇄와 이름표에 차례를 적는다 */
  tidy: boolean;
  print: boolean;
  /** 한 번에 겹쳐 켤 장수(1이면 겹치지 않는다) */
  stack: number;
}
/** 겹칠 수 있는 가장 많은 장수 */
export const STACK = 20;
const LONG = 40;
type Obj = Record<string, unknown>;
const obj = (v: unknown): Obj | null => (typeof v === 'object' && v !== null && !Array.isArray(v) ? (v as Obj) : null);
let session: Obj | null = null;
/** 처음으로(시험) */
export const resetSaw = (): void => void (session = null);
function stored(storage: Pick<Storage, 'getItem'> | null): Obj | null {
  try {
    const all = obj(JSON.parse(storage?.getItem(SAW_KEY) ?? 'null')) ?? {};
    return typeof all.v === 'number' && all.v > 1 ? null : all;
  } catch {
    return {};
  }
}
export function loadSaw(storage: Pick<Storage, 'getItem'> | null, unit: 'mm' | 'in', comma: boolean): SawPick {
  const all = session ?? stored(storage) ?? {};
  const mine = obj(all[unit]) ?? {};
  const text = (v: unknown): string => {
    if (typeof v !== 'string' || !v || v.length > LONG) return '';
    const mm = nestLength('length', v, unit, mine.c === true);
    if (mm === null) return '';
    return (mine.c === true) === comma || !/[.,]/.test(v) ? v : num(unit === 'in' ? mm / 25.4 : mm, 5, comma);
  };
  const first = SAW_FIRST.find((x) => x === all.f) ?? 'auto';
  const n = all.n;
  return { first, limit: { far: text(mine.a), long: text(mine.b) }, tidy: all.t === true, print: all.p === true, stack: typeof n === 'number' && Number.isInteger(n) && n > 1 && n <= STACK ? n : 1 };
}
/** 저장하지 못했으면 false: 이 창에서만 쓴다 */
export function saveSaw(storage: Storage | null, unit: 'mm' | 'in', comma: boolean, p: SawPick): boolean {
  const had = stored(storage);
  const all: Obj = { ...(session ?? had ?? {}), v: 1, f: p.first, t: p.tidy, p: p.print, n: p.stack };
  all[unit] = { ...obj(all[unit]), a: p.limit.far, b: p.limit.long, c: comma };
  session = all;
  if (!storage || !had) return false;
  try {
    storage.setItem(SAW_KEY, JSON.stringify(all));
  } catch {
    return false;
  }
  session = null;
  return true;
}
