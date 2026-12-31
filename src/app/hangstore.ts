/**
 * 631차: 「벽에 다는 장의 고정」(hangview.ts)에 넣은 것의 기억(DOM 없음). 고정하는 법의 표와 여유의 배수는 쓰는 철물의 것이라 이 브라우저 localStorage의 한 열쇠에 두고, 어느 장을 거는지와 속의 무게, 벽의 각재는 파일의 것이다(keep.ts).
 *
 * - 표는 비어 있다: 하나가 견디는 값과 여유는 앱이 짐작하지도 넣어 두지도 않는다. 단위는 mm · kg · N으로 적는다(인치 모형의 화면은 in · lb · lbf)
 * - 넣지 않은 칸은 null이다. 0으로 보지 않고, 그것이 드는 셈은 하지 않으며 무엇이 비었는지 말한다
 * - 읽은 값은 하나씩 확인한다. 저장이 막히면 이 창에서만 쓴다. 이 앱보다 새 판(v > 1)이 적은 것은 읽지도 쓰지도 않는다. 모르는 칸은 다시 쓸 때 그대로 둔다
 */
export type N = number | null;
/** 나사가 뒤판이나 가로대를 지남 · 세운 판에 다는 걸이 철물 · 벽을 따라 가는 걸이 레일 */
export const HOWS = ['screw', 'hanger', 'rail'] as const;
export type FixKind = (typeof HOWS)[number];
/** 수로 넣는 칸들. 차례가 저장하는 차례다: 늘리면 뒤에 더한다. hold: 하나가 견디는 무게(kg), pull: 하나가 견디는 앞으로 뽑는 힘(N), gap · most: 가로로 가장 좁은 · 넓은 간격, row: 두 줄의 세로 간격, edge: 판의 끝에서, drop: 장의 위 끝에서, thin: 지나는 판의 가장 얇은 두께 */
export const SIZES = ['hold', 'pull', 'gap', 'most', 'row', 'edge', 'drop', 'thin'] as const;
export type Size = (typeof SIZES)[number];
export interface Fix extends Record<Size, N> {
  name: string;
  kind: FixKind;
}
export interface HangBook {
  fixes: Fix[];
  /** 여유의 배수: 드는 힘에 곱한다 */
  factor: N;
  /** 콘센트와 배관에서 띄울 거리 */
  clear: N;
}
export const HANG_KEY = 'opencad-skp.hangs';
export const MOST = { name: 60, long: 1e4, kg: 1e5, force: 1e7, factor: 100, list: 200 } as const;
export const mostOf = (k: Size): number => (k === 'hold' ? MOST.kg : k === 'pull' ? MOST.force : MOST.long);
/** 0도 되는 칸 */
export const ZERO: ReadonlySet<Size> = new Set(['edge', 'drop']);
export const blankFix = (name = ''): Fix => ({ name, kind: 'screw', ...(Object.fromEntries(SIZES.map((k) => [k, null])) as Record<Size, N>) });
/** 저장이 막혔을 때 이 창의 것 */
let session: HangBook | null = null;
/** 처음으로(시험) */
export const resetHangs = (): void => void (session = null);

type Obj = Record<string, unknown>;
const list = (v: unknown): unknown[] => (Array.isArray(v) ? v : []);
const real = (v: unknown, most: number, zero = false): N => (typeof v === 'number' && (zero ? v >= 0 : v > 0) && v <= most ? v : null);
function stored(storage: Pick<Storage, 'getItem'> | null): Obj | null {
  try {
    const v: unknown = JSON.parse(storage?.getItem(HANG_KEY) ?? 'null');
    const all = typeof v === 'object' && v !== null && !Array.isArray(v) ? (v as Obj) : {};
    return typeof all.v === 'number' && all.v > 1 ? null : all;
  } catch {
    return {};
  }
}
const read = (e: Obj): HangBook => ({
  fixes: list(e.l).map((x): Fix => { const [name, kind, ...l] = list(x); return { ...blankFix(typeof name === 'string' ? name.slice(0, MOST.name) : ''), kind: HOWS.find((k) => k === kind) ?? 'screw', ...(Object.fromEntries(SIZES.map((k, i) => [k, real(l[i], mostOf(k), ZERO.has(k))])) as Record<Size, N>) }; }),
  factor: real(e.f, MOST.factor), clear: real(e.c, MOST.long, true),
});
const pack = (b: HangBook): Obj => ({ l: b.fixes.map((x) => [x.name, x.kind, ...SIZES.map((k) => x[k])]), f: b.factor, c: b.clear });
export const loadHangs = (storage: Pick<Storage, 'getItem'> | null): HangBook => read(session ? pack(session) : (stored(storage) ?? {}));
/** 고친다. 저장하지 못했으면 false */
export function editHangs(storage: Storage | null, edit: (b: HangBook) => void): boolean {
  const all = stored(storage);
  const book = loadHangs(storage);
  edit(book);
  session = book;
  if (!storage || !all) return false;
  try {
    storage.setItem(HANG_KEY, JSON.stringify({ ...all, v: 1, ...pack(book) }));
  } catch {
    // 이 창에서만 쓴다
    return false;
  }
  session = null;
  return true;
}

// ───────────────────────── 파일의 것 ─────────────────────────

/** 벽 하나의 받칠 데. any: 어디나(콘크리트), even: 첫 자리와 간격, list: 자리들. 자리는 벽의 왼쪽 끝에서 각재의 가운데까지 */
export interface Studs {
  how: '' | 'any' | 'even' | 'list';
  first: N;
  pitch: N;
  wide: N;
  at: number[];
}
/** 속에 넣을 무게(kg). each: 선반과 서랍마다 */
export interface Goods {
  kg: N;
  each: boolean;
}
export interface KeptHang {
  /** 모든 장에 쓸 고정하는 법의 이름의 지문 */
  fix: string;
  goods: Goods;
  /** 나란히 닿은 장을 하나로 묶어 단다 */
  tie: boolean;
  /** 벽(놓인 첫 가구의 글 — fitgather.ts와 같다)마다 */
  walls: [key: string, Studs][];
  /** 가구 번호(나누지 않은 모형이면 0)마다 사람이 고친 것: 거는가(null이면 앱이 고른 대로), 속의 무게, 고정하는 법 */
  own: { no: number; on: boolean | null; goods: Goods | null; fix: string }[];
  /** 발주 목록에 넣은 것: 이름과 개수 */
  buy: [name: string, n: number][];
}
export const noStuds = (): Studs => ({ how: '', first: null, pitch: null, wide: null, at: [] });
export const freshHang = (): KeptHang => ({ fix: '', goods: { kg: null, each: true }, tie: false, walls: [], own: [], buy: [] });
export const someHang = (k: KeptHang): boolean => !!k.fix || k.goods.kg !== null || k.tie || k.walls.length > 0 || k.own.length > 0 || k.buy.length > 0;
const mark = (v: unknown): string => (typeof v === 'string' && /^[0-9a-f]{8}$/.test(v) ? v : '');
const count = (v: unknown): v is number => typeof v === 'number' && Number.isInteger(v) && v >= 0 && v < 1e9;
const packGoods = (g: Goods | null): unknown => g && [g.kg, +g.each];
const readGoods = (v: unknown): Goods | null => (Array.isArray(v) ? { kg: real(v[0], MOST.kg, true), each: v[1] !== 0 } : null);
export const packHang = (k: KeptHang): Obj => ({
  ...(k.fix ? { f: k.fix } : {}), g: packGoods(k.goods), ...(k.tie ? { t: 1 } : {}), ...(k.walls.length ? { w: k.walls.map(([key, s]) => [key, s.how, s.first, s.pitch, s.wide, s.at]) } : {}),
  ...(k.own.length ? { o: k.own.map((x) => [x.no, x.on === null ? null : +x.on, packGoods(x.goods), x.fix]) } : {}), ...(k.buy.length ? { b: k.buy } : {}),
});
export function readHang(v: unknown): KeptHang | null {
  if (typeof v !== 'object' || v === null || Array.isArray(v)) return null;
  const e = v as Obj;
  const out: KeptHang = {
    fix: mark(e.f), goods: readGoods(e.g) ?? freshHang().goods, tie: e.t === 1,
    walls: list(e.w).flatMap((x): KeptHang['walls'] => {
      const [key, how, first, pitch, wide, at] = list(x);
      const to = (['any', 'even', 'list'] as const).find((h) => h === how) ?? '';
      return typeof key === 'string' && key.length < 200 ? [[key, { how: to, first: real(first, 1e5, true), pitch: real(pitch, MOST.long), wide: real(wide, MOST.long), at: list(at).flatMap((q) => real(q, 1e5, true) ?? []).slice(0, MOST.list) }]] : [];
    }),
    own: list(e.o).flatMap((x): KeptHang['own'] => { const [no, on, goods, fix] = list(x); return count(no) ? [{ no, on: on === 1 ? true : on === 0 ? false : null, goods: readGoods(goods), fix: mark(fix) }] : []; }),
    buy: list(e.b).flatMap((x): KeptHang['buy'] => { const [name, n] = list(x); return typeof name === 'string' && count(n) && n > 0 ? [[name.slice(0, MOST.name), n]] : []; }),
  };
  return someHang(out) ? out : null;
}
/** 고친 파일로 이을 때: 이 파일에서의 자리로만 아는 벽은 빼고, 살 수는 그 파일에서 다시 센다 */
export const lastingHang = (k: KeptHang | undefined): KeptHang | undefined => { const out = k && { ...k, walls: k.walls.filter(([key]) => !key.includes('@')), buy: [] }; return out && someHang(out) ? out : undefined; };
