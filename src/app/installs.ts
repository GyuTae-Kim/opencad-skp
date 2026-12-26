/**
 * 608차: 설치도(installview.ts)에서 고른 것과 「설치함」으로 표시한 것을 기억하는 꼴(DOM 없음). 적고 읽는 것은 keep.ts, 고친 파일로 잇는 것은 furnview.ts다.
 *
 * - 고른 것(InstallRules): 벽인지 놓을 것인지, 사람이 고친 차례, 드나드는 문의 크기. 이 파일의 것이다
 * - 「설치함」은 놓을 것 하나마다의 기록이다. 현장에 보낼 묶음(loads.ts LoadRec)과 같은 꼴로 적어, 든 부품을 고친 파일로 잇는 셈(carryLoads)을 함께 쓴다. 가구면 가구 번호로, 아니면 알아볼 글의 지문(goods의 첫 열쇠)으로 찾는다
 * - 설치한 뒤 설계에서 달라졌거나 없어진 부품은 기록의 gone에 남는다: 화면이 그렇다고 말한다
 */
import type { Role } from './install';
import type { LoadRec, LoadSpot, SavedLoad } from './loads';
import { lotMark } from './neststore';
import type { Pieces } from './shopmarks';

export interface InstallRules {
  as: (readonly [key: string, role: Role])[];
  /** 고친 차례(놓을 것들의 열쇠). 비었으면 앱이 정한 차례 */
  order: string[];
  /** 드나드는 문의 폭과 높이(mm). 0은 넣지 않은 것 */
  door: [number, number];
}
export const freshInstall = (): InstallRules => ({ as: [], order: [], door: [0, 0] });
export const plainInstall = (r: InstallRules): boolean => !r.as.length && !r.order.length && !r.door.some(Boolean);

const KEY = /^(?:u\d{1,9}|p(?:[0-9a-f]{8}|@[\w/-]{1,60}))$/;
const list = (v: unknown): unknown[] => (Array.isArray(v) ? v : []);
const isKey = (v: unknown): v is string => typeof v === 'string' && KEY.test(v);
const size = (v: unknown): number => (typeof v === 'number' && Number.isFinite(v) && v > 0 && v < 1e6 ? v : 0);
const PACKED: readonly Role[] = ['wall', 'item', 'skip'];
export const packInstall = (r: InstallRules): unknown => [r.as.map(([k, v]) => [k, PACKED.indexOf(v)]), r.order, r.door];
/** 읽은 값은 하나씩 확인한다 */
export function readInstall(v: unknown): InstallRules | null {
  const [as, order, door] = list(v);
  const out: InstallRules = { as: list(as).flatMap((x) => { const [k, i] = list(x); const role = PACKED[i as number]; return isKey(k) && role ? [[k, role] as const] : []; }), order: list(order).filter(isKey), door: [size(list(door)[0]), size(list(door)[1])] };
  return plainInstall(out) ? null : out;
}
/** 다른 파일로 이을 때: 이 파일에서의 자리로만 적은 것은 그 파일에서 다른 것일 수 있다 */
export function lastingInstall(r: InstallRules | undefined): InstallRules | undefined {
  if (!r) return r;
  const own = (k: string): boolean => !k.includes('@');
  const out: InstallRules = { ...r, as: r.as.filter(([k]) => own(k)), order: r.order.filter(own) };
  return plainInstall(out) ? undefined : out;
}

// ───────────────────────── 설치함 ─────────────────────────

/** 표시할 것: 열쇠와 가구 번호(가구가 아니면 −1), 든 부품들(줄과 몇째) */
export interface Putting {
  key: string;
  unit: number;
  own: readonly (readonly [row: number, nth: number])[];
}
const markOf = (key: string): string => lotMark(key.slice(1));
const isFor = (x: SavedLoad, p: Pick<Putting, 'key' | 'unit'>): boolean => (p.unit >= 0 ? x.kind === 'whole' && x.unit === p.unit : x.kind === 'solo' && x.goods[0]?.[0] === markOf(p.key));
export const putOf = (rec: LoadRec | undefined, p: Pick<Putting, 'key' | 'unit'>): SavedLoad | undefined => rec?.loads.find((x) => isFor(x, p));
/** 표시하거나 푼 기록. 하나도 없으면 undefined */
export function togglePut(rec: LoadRec | undefined, p: Putting, now: Pieces): LoadRec | undefined {
  const had = rec?.loads ?? [];
  const rest = had.filter((x) => !isFor(x, p));
  if (rest.length < had.length) return rest.length ? { sign: '', loads: rest } : undefined;
  const no = had.reduce((n, x) => Math.max(n, x.no), 0) + 1;
  const spots = p.own.map(([row, nth]): LoadSpot => ({ ...now.id(row, nth), no: now.rows[row]!.no, unit: now.unit(row, nth) }));
  const one: SavedLoad = { no, kind: p.unit >= 0 ? 'whole' : 'solo', unit: Math.max(0, p.unit), spots, goods: p.unit >= 0 ? [] : [[markOf(p.key), 1]], size: null, kg: null, on: true };
  return { sign: '', loads: [...had, one] };
}
/** 표시했지만 지금 놓을 것에 없는 것들 */
export const strayPuts = (rec: LoadRec | undefined, all: readonly Pick<Putting, 'key' | 'unit'>[]): SavedLoad[] => rec?.loads.filter((x) => !all.some((p) => isFor(x, p))) ?? [];
/** 두 기기의 표시를 더한다: 어느 쪽에서든 설치했으면 설치한 것이다 */
export function mergePuts(mine: LoadRec | undefined, theirs: LoadRec | undefined): LoadRec | undefined {
  if (!mine || !theirs) return mine ?? theirs;
  const same = (a: SavedLoad, b: SavedLoad): boolean => a.kind === b.kind && (a.kind === 'whole' ? a.unit === b.unit : a.goods[0]?.[0] === b.goods[0]?.[0]);
  let no = mine.loads.reduce((n, x) => Math.max(n, x.no), 0);
  return { sign: '', loads: [...mine.loads, ...theirs.loads.filter((x) => !mine.loads.some((y) => same(x, y))).map((x) => ({ ...x, no: ++no }))] };
}
