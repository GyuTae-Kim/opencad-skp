/**
 * 606차: 묶음의 무게(loadview.ts)에 쓰는 재질마다의 밀도와, 612차: 철물마다 하나의 무게를 이 브라우저 localStorage의 한 열쇠에 기억한다. 작업장에서 쓰는 재료의 것이라 파일마다가 아니라 어디서나 쓴다.
 *
 * - 재질과 철물의 이름은 두지 않고 지문만 둔다(철물은 goods.ts의 열쇠: 정의의 이름과 크기, 재질). 새로 넣은 것부터 500개씩. 값은 kg/m³와 kg, 탄성 계수(618차)는 N/mm²의 글이다(피트 · 인치 모형에서는 lb/ft³와 lb로 보이고 바꿔 적는다)
 * - 읽은 값은 하나씩 확인한다. 저장이 막히면 이 창에서만 쓴다. 이 앱보다 새 판(v > 1)이 적은 것은 읽지도 쓰지도 않는다. 모르는 칸은 다시 쓸 때 그대로 둔다
 */
import { isPrice } from './money';

export const LOAD_KEY = 'opencad-skp.loads';
const MOST = 500;
/** 재질의 밀도(d)와 철물 하나의 무게(g). 618차: 결을 따라간 탄성 계수(e)와 결에 직각인 것(x) */
type Part = 'd' | 'g' | 'e' | 'x';
/** 저장이 막혔을 때 이 창의 것 */
let session: Partial<Record<Part, Map<string, string>>> = {};
/** 처음으로(시험) */
export const resetHeavy = (): void => void (session = {});

type Obj = Record<string, unknown>;
const obj = (v: unknown): Obj | null => (typeof v === 'object' && v !== null && !Array.isArray(v) ? (v as Obj) : null);
function stored(storage: Pick<Storage, 'getItem'> | null): Obj | null {
  try {
    const all = obj(JSON.parse(storage?.getItem(LOAD_KEY) ?? 'null')) ?? {};
    return typeof all.v === 'number' && all.v > 1 ? null : all;
  } catch {
    return {};
  }
}
const isMark = (v: unknown): v is string => typeof v === 'string' && /^[0-9a-f]{8}$/.test(v);
/** 재질의 지문 → 밀도(kg/m³). part가 g이면 철물의 지문 → 하나의 무게(kg) */
export function loadHeavy(storage: Pick<Storage, 'getItem'> | null, part: Part = 'd'): Map<string, string> {
  if (session[part]) return new Map(session[part]);
  const l = stored(storage)?.[part];
  return new Map((Array.isArray(l) ? (l as unknown[]) : []).flatMap((x): [string, string][] => { const [mark, v] = Array.isArray(x) ? (x as unknown[]) : []; return isMark(mark) && isPrice(v) && Number(v) > 0 ? [[mark, v]] : []; }));
}
/** 고친다(빈 글이면 지운다). 저장하지 못했으면 false */
export function editHeavy(storage: Storage | null, mark: string, value: string, part: Part = 'd'): boolean {
  const all = stored(storage);
  const now = loadHeavy(storage, part);
  now.delete(mark);
  if (value) now.set(mark, value);
  session[part] = now;
  if (!storage || !all) return false;
  try {
    storage.setItem(LOAD_KEY, JSON.stringify({ ...all, v: 1, [part]: [...now].slice(-MOST) }));
  } catch {
    // 이 창에서만 쓴다
    return false;
  }
  delete session[part];
  return true;
}
