/**
 * 593차: 각재 자르기(barview.ts)에 쓴 값을 이 브라우저 localStorage의 한 열쇠에 기억한다 — 원재 길이, 톱날 폭, 묶음마다 따로 적은 원재 길이. 재단 배치의 값(neststore.ts)과 같은 규칙이다.
 * 살 수 있는 원재는 작업장의 것이라 파일마다가 아니라 어디서나 쓴다. 가진 토막은 자르면 없어지므로 기억하지 않는다
 *
 * - 셈에 쓴 값만 둔다. 미터 모형과 피트 · 인치 모형은 따로. 친 글 그대로 두고, 소수점을 쓰는 법이 다른 언어로 바꿨으면 점이나 쉼표가 든 글만 그 언어의 수로 고쳐 준다
 * - 묶음은 단면과 재질의 지문으로 알아본다(재질의 이름은 두지 않는다). 새로 쓴 것부터 100묶음까지
 * - 읽을 수 없는 칸은 처음 값, 읽을 수 없는 묶음은 버린다. 저장이 막히면 이 창에서만 쓴다. 이 앱보다 새 판(v > 1)이 적은 것은 읽지도 쓰지도 않는다. 모르는 칸은 그대로 둔다
 */
import { num } from './partscsv';

export const BAR_KEY = 'opencad-skp.bars';
const LOTS = 100;
const LONG = 200;
type Unit = 'mm' | 'in';
export interface BarValues {
  length: string;
  kerf: string;
  /** 묶음의 지문 → 원재 길이의 글 */
  lots: Map<string, string>;
}
/** 칸의 글 → 길이들(mm). 읽지 못하면 null */
export type ReadBar = (field: 'length' | 'kerf', text: string, comma: boolean) => readonly number[] | null;

type Obj = Record<string, unknown>;
const obj = (v: unknown): Obj | null => (typeof v === 'object' && v !== null && !Array.isArray(v) ? (v as Obj) : null);
function stored(storage: Pick<Storage, 'getItem'> | null): Obj | null {
  try {
    const all = obj(JSON.parse(storage?.getItem(BAR_KEY) ?? 'null')) ?? {};
    return typeof all.v === 'number' && all.v > 1 ? null : all;
  } catch {
    return {};
  }
}
export function loadBars(storage: Pick<Storage, 'getItem'> | null, unit: Unit, comma: boolean, first: Readonly<Record<'length' | 'kerf', string>>, read: ReadBar): BarValues {
  const mine = obj(stored(storage)?.[unit]) ?? {};
  const was = mine.c === true;
  const text = (field: 'length' | 'kerf', v: unknown): string | null => {
    const mm = typeof v === 'string' && v.length <= LONG ? read(field, v, was) : null;
    if (!mm) return null;
    return was === comma || !/[.,]/.test(v as string) ? (v as string) : mm.map((x) => num(unit === 'in' ? x / 25.4 : x, 5, comma)).join('; ');
  };
  const f = Array.isArray(mine.f) ? (mine.f as unknown[]) : [];
  const lots = new Map<string, string>();
  for (const x of Array.isArray(mine.l) ? (mine.l as unknown[]) : []) {
    const [mark, v] = Array.isArray(x) ? (x as unknown[]) : [];
    const s = typeof mark === 'string' && /^[0-9a-f]{8}$/.test(mark) ? text('length', v) : null;
    if (s !== null) lots.set(mark as string, s);
  }
  return { length: text('length', f[0]) ?? first.length, kerf: text('kerf', f[1]) ?? first.kerf, lots };
}
/** 셈에 쓴 값을 기억한다. lots에 든 묶음만 바꾸고(빈 것은 지운다) 다른 파일의 묶음은 둔다 */
export function saveBars(storage: Storage | null, unit: Unit, comma: boolean, { length, kerf, lots }: BarValues, read: ReadBar): void {
  const all = stored(storage);
  if (!all) return;
  const keep = loadBars(storage, unit, comma, { length, kerf }, read).lots;
  for (const [mark, s] of lots) {
    keep.delete(mark);
    if (s.trim()) keep.set(mark, s);
  }
  try {
    storage?.setItem(BAR_KEY, JSON.stringify({ ...all, v: 1, [unit]: { ...obj(all[unit]), f: [length, kerf], c: comma, l: [...keep].slice(-LOTS) } }));
  } catch {
    // 이 창에서만 쓴다
  }
}
