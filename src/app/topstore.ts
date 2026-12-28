/**
 * 627차: 「상판을 나누고 잇기」(topview.ts)에 넣은 것의 기억(DOM 없음). 원판의 크기와 이음의 한도는 쓰는 재료의 것이라 이 브라우저 localStorage의 한 열쇠에 두고 어디서나 쓴다. 사람이 정한 이음은 파일의 것이다(keep.ts tops)
 *
 * - 원판 · 톱날 · 구멍까지 · 끝까지는 처음 값이 있다. 사람이 고친 칸(own)을 적어 두고, 고치지 않은 것은 앱이 정한 처음 값이라고 화면과 종이에 적는다
 * - 넣지 않은 한도는 null이다: 보지 않았다고 말한다
 * - 읽은 값은 하나씩 확인한다. 저장이 막히면 이 창에서만 쓴다. 이 앱보다 새 판(v > 1)이 적은 것은 읽지도 쓰지도 않는다
 */
import type { Corner, Grain, N, Seam, TopRules } from './topjob';

export interface TopBook extends TopRules {
  sheets: { l: number; w: number }[];
  /** 사람이 고친 칸들 */
  own: string[];
}
/** 사람이 정한 것: 상판마다의 이음(null이면 앱이 찾은 자리), 나누지 않는다. 628차: 이음의 자리는 처음 모형의 앞 변에서 잰 것이다. 벽에 맞춰 끝이 나간 상판에서 넣었으면 0보다 작을 수 있다 */
export interface KeptTop {
  id: string;
  seams: Seam[] | null;
  off: boolean;
}
export const TOP_KEY = 'opencad-skp.tops';
export const MOST = { sheets: 12, long: 1e5, kg: 1e4, seams: 60 } as const;
/** 처음 값: 흔한 원판 하나와 톱날, 구멍에서 100 mm(4 in), 끝에서 300 mm(12 in) */
export const freshTops = (inch: boolean): TopBook => ({ sheets: [inch ? { l: 2438.4, w: 1219.2 } : { l: 2440, w: 1220 }], trim: 0, kerf: inch ? 3.175 : 4, spare: 0, grain: 'leg', corner: 'both', hole: inch ? 101.6 : 100, end: inch ? 304.8 : 300, near: null, off: null, long: null, kg: null, own: [] });
let session: TopBook | null = null;
/** 처음으로(시험) */
export const resetTops = (): void => void (session = null);

type Obj = Record<string, unknown>;
const list = (v: unknown): unknown[] => (Array.isArray(v) ? v : []);
const real = (v: unknown, most: number, zero = false): N => (typeof v === 'number' && (zero ? v >= 0 : v > 0) && v <= most ? v : null);
const one = <T extends string>(v: unknown, l: readonly T[], or: T): T => l.find((x) => x === v) ?? or;
export const GRAINS: readonly Grain[] = ['leg', 'one', 'any'];
export const CORNERS: readonly Corner[] = ['both', 'butt', 'mitre'];
const FIELDS = ['sheets', 'trim', 'kerf', 'spare', 'grain', 'corner', 'hole', 'end', 'near', 'off', 'long', 'kg'] as const;
export type Field = (typeof FIELDS)[number];
function stored(storage: Pick<Storage, 'getItem'> | null): Obj | null {
  try {
    const v: unknown = JSON.parse(storage?.getItem(TOP_KEY) ?? 'null');
    const all = typeof v === 'object' && v !== null && !Array.isArray(v) ? (v as Obj) : {};
    return typeof all.v === 'number' && all.v > 1 ? null : all;
  } catch {
    return {};
  }
}
/** 고친 칸만 읽는다: 나머지는 그 모형의 단위의 처음 값이다 */
function read(e: Obj, inch: boolean): TopBook {
  const was = freshTops(inch);
  const own = list(e.o).filter((x): x is Field => FIELDS.includes(x as Field));
  const has = (k: Field): boolean => own.includes(k);
  const sheets = list(e.s).slice(0, MOST.sheets).flatMap((x) => { const [l, w] = list(x).map((v) => real(v, MOST.long)); return l && w ? [{ l, w }] : []; });
  const num = (k: Field & keyof TopRules, v: unknown, most: number, zero = false): N => (has(k) ? real(v, most, zero) : (was[k] as N));
  return {
    sheets: has('sheets') && sheets.length ? sheets : was.sheets, trim: num('trim', e.t, MOST.long, true) ?? 0, kerf: num('kerf', e.k, MOST.long, true) ?? 0, spare: num('spare', e.p, MOST.long, true) ?? 0,
    grain: has('grain') ? one(e.g, GRAINS, was.grain) : was.grain, corner: has('corner') ? one(e.c, CORNERS, was.corner) : was.corner,
    hole: num('hole', e.h, MOST.long, true), end: num('end', e.e, MOST.long, true), near: num('near', e.n, MOST.long, true), off: num('off', e.f, MOST.long, true), long: num('long', e.l, MOST.long), kg: num('kg', e.w, MOST.kg), own,
  };
}
const pack = (b: TopBook): Obj => ({ s: b.sheets.map((x) => [x.l, x.w]), t: b.trim, k: b.kerf, p: b.spare, g: b.grain, c: b.corner, h: b.hole, e: b.end, n: b.near, f: b.off, l: b.long, w: b.kg, o: b.own });
export const loadTops = (storage: Pick<Storage, 'getItem'> | null, inch: boolean): TopBook => read(session ? pack(session) : (stored(storage) ?? {}), inch);
/** 고친다. 저장하지 못했으면 false */
export function editTops(storage: Storage | null, inch: boolean, field: Field, edit: (b: TopBook) => void): boolean {
  const all = stored(storage);
  const book = loadTops(storage, inch);
  edit(book);
  if (!book.own.includes(field)) book.own.push(field);
  session = book;
  if (!storage || !all) return false;
  try {
    storage.setItem(TOP_KEY, JSON.stringify({ ...all, v: 1, ...pack(book) }));
  } catch {
    // 이 창에서만 쓴다
    return false;
  }
  session = null;
  return true;
}

// ───────────────────────── 파일의 것 ─────────────────────────

const HOWS = ['first', 'last', 'mitre'] as const;
export const packTops = (l: readonly KeptTop[]): unknown[] => l.map((x) => [x.id, x.seams?.map((s) => ('leg' in s ? [0, s.leg, s.s] : [1, s.at, HOWS.indexOf(s.how)])) ?? 0, +x.off]);
export const readTops = (v: unknown): KeptTop[] => list(v).flatMap((e): KeptTop[] => {
  const [id, seams, off] = list(e);
  if (typeof id !== 'string' || !/^(?:[0-9a-f]{8}|@[\w/-]{1,60})(?:~\d{1,5})?$/.test(id)) return [];
  const own = Array.isArray(seams) ? (seams as unknown[]).slice(0, MOST.seams).flatMap((x): Seam[] => { const [kind, k, w] = list(x); const at = Number.isInteger(k) && (k as number) >= 0 && (k as number) < 3 ? (k as number) : null; const s = typeof w === 'number' && Math.abs(w) <= MOST.long ? w : null; const how = HOWS[w as number]; return at === null ? [] : kind === 0 && s !== null ? [{ leg: at, s }] : kind === 1 && how && at < 2 ? [{ at, how }] : []; }) : null;
  return [{ id, seams: own, off: off === 1 }];
});
/** 다른 파일로 이을 때: 그 파일에서의 자리로만 아는 판은 뺀다 */
export const lastingTops = (l: readonly KeptTop[] | undefined): KeptTop[] | undefined => { const own = l?.filter((x) => !/[@~]/.test(x.id)); return own?.length ? own : undefined; };
