/**
 * 615차: 마감의 안(finishview.ts)에 쓰는, 파일에 없는 재질의 이름과 색을 이 브라우저 localStorage의 한 열쇠에 기억한다. 작업장이 쓰는 마감재라 파일마다가 아니라 어디서나 쓴다. 안마다 무엇을 무엇으로 바꾸는지는 파일의 것으로 둔다(keep.ts)
 *
 * - 이름은 사람이 적은 것이다. 파일의 재질 이름은 두지 않는다. 새로 적은 것부터 200개까지
 * - 읽은 값은 하나씩 확인한다. 저장이 막히면 이 창에서만 쓴다. 이 앱보다 새 판(v > 1)이 적은 것은 읽지도 쓰지도 않는다. 모르는 칸은 다시 쓸 때 그대로 둔다
 */
export const FINISH_KEY = 'opencad-skp.finishes';
const MOST = 200;
export const LONG = 80;
export interface Paint {
  name: string;
  /** #rrggbb */
  color: string;
}
type Obj = Record<string, unknown>;
const obj = (v: unknown): Obj | null => (typeof v === 'object' && v !== null && !Array.isArray(v) ? (v as Obj) : null);
let session: Paint[] | null = null;
/** 처음으로(시험) */
export const resetPaints = (): void => void (session = null);
function stored(storage: Pick<Storage, 'getItem'> | null): Obj | null {
  try {
    const all = obj(JSON.parse(storage?.getItem(FINISH_KEY) ?? 'null')) ?? {};
    return typeof all.v === 'number' && all.v > 1 ? null : all;
  } catch {
    return {};
  }
}
const isColor = (v: unknown): v is string => typeof v === 'string' && /^#[0-9a-f]{6}$/.test(v);
export function loadPaints(storage: Pick<Storage, 'getItem'> | null): Paint[] {
  if (session) return session.map((x) => ({ ...x }));
  const l = stored(storage)?.l;
  const seen = new Set<string>();
  return (Array.isArray(l) ? (l as unknown[]) : []).flatMap((x): Paint[] => {
    const [name, color] = Array.isArray(x) ? (x as unknown[]) : [];
    if (typeof name !== 'string' || !name.trim() || name.length > LONG || !isColor(color) || seen.has(name)) return [];
    seen.add(name);
    return [{ name, color }];
  });
}
/** 저장하지 못했으면 false: 이 창에서만 쓴다 */
export function savePaints(storage: Storage | null, list: readonly Paint[]): boolean {
  const had = stored(storage);
  session = list.slice(-MOST).map((x) => ({ ...x }));
  if (!storage || !had) return false;
  try {
    storage.setItem(FINISH_KEY, JSON.stringify({ ...had, v: 1, l: session.map((x) => [x.name, x.color]) }));
  } catch {
    return false;
  }
  session = null;
  return true;
}
/** #rrggbb → 0~1 */
export const rgbaOf = (color: string): [number, number, number, number] => [...[1, 3, 5].map((k) => parseInt(color.slice(k, k + 2), 16) / 255), 1] as [number, number, number, number];
export const hexOf = (c: readonly number[]): string => `#${[0, 1, 2].map((k) => Math.round(255 * Math.min(1, Math.max(0, c[k]!))).toString(16).padStart(2, '0')).join('')}`;
