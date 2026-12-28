/**
 * 630차: 「가전이 들어갈 자리」(nicheview.ts)에 넣은 것의 기억(DOM 없음). 가전의 표와 봐줄 처짐은 어느 파일에서나 쓰므로 이 브라우저 localStorage의 한 열쇠에 두고, 어느 칸에 무엇을 넣을지는 파일의 것이다(keep.ts).
 *
 * - 표는 비어 있다: 앱은 제품의 치수를 짐작하지도 넣어 두지도 않는다. 설명서에서 옮긴 것만 쓴다. 단위는 mm · cm² · kg · 도로 적는다(인치 모형의 화면은 in · in² · lb)
 * - 넣지 않은 칸은 null이다. 0으로 보지 않고 그 견줌을 「보지 않음」으로 말한다
 * - 칸은 가구 번호와, 그 가구를 앞에서 본 네모에서의 자리(왼쪽 · 아래에서의 비율)로 적는다: 크기를 바꾸거나 벽에 맞춘 가구에서도 같은 칸을 찾는다
 * - 읽은 값은 하나씩 확인한다. 저장이 막히면 이 창에서만 쓴다. 이 앱보다 새 판(v > 1)이 적은 것은 읽지도 쓰지도 않는다. 모르는 칸은 다시 쓸 때 그대로 둔다
 */
export type N = number | null;
/** 문을 여는 쪽: 모름 · 문이 없음 · 왼쪽 경첩 · 오른쪽 경첩 · 양쪽으로 · 아래로 */
export const SWINGS = ['', 'none', 'left', 'right', 'both', 'down'] as const;
export type Swing = (typeof SWINGS)[number];
/** 콘센트: 모름 · 어디나 · 몸 뒤에는 안 됨 */
export const PLUGS = ['', 'any', 'aside'] as const;
export type Plug = (typeof PLUGS)[number];
/** 수로 넣는 칸들. 차례가 저장하는 차례다: 늘리면 뒤에 더한다 */
export const SIZES = ['w', 'h', 'd', 'rw', 'rh', 'rd', 'side', 'top', 'back', 'thick', 'face', 'deg', 'out', 'vtop', 'vlow', 'vback', 'kg'] as const;
export type Size = (typeof SIZES)[number];
export interface Appliance extends Record<Size, N> {
  name: string;
  swing: Swing;
  plug: Plug;
}
export interface NicheBook {
  items: Appliance[];
  /** 바닥판의 처짐을 폭의 몇 분의 1까지 봐주나 */
  least: N;
}
export const NICHE_KEY = 'opencad-skp.niches';
export const MOST = { name: 60, long: 1e4, area: 1e5, kg: 1e4, deg: 180, least: 1e4 } as const;
/** 0도 되는 칸 */
export const ZERO: ReadonlySet<Size> = new Set(['side', 'top', 'back', 'out', 'vtop', 'vlow', 'vback']);
export const mostOf = (k: Size): number => (k === 'deg' ? MOST.deg : k === 'kg' ? MOST.kg : k[0] === 'v' ? MOST.area : MOST.long);
export const blankOne = (name = ''): Appliance => ({ name, swing: '', plug: '', ...(Object.fromEntries(SIZES.map((k) => [k, null])) as Record<Size, N>) });
/** 저장이 막혔을 때 이 창의 것 */
let session: NicheBook | null = null;
/** 처음으로(시험) */
export const resetNiches = (): void => void (session = null);

type Obj = Record<string, unknown>;
const list = (v: unknown): unknown[] => (Array.isArray(v) ? v : []);
export const real = (v: unknown, most: number, zero = false): N => (typeof v === 'number' && (zero ? v >= 0 : v > 0) && v <= most ? v : null);
function stored(storage: Pick<Storage, 'getItem'> | null): Obj | null {
  try {
    const v: unknown = JSON.parse(storage?.getItem(NICHE_KEY) ?? 'null');
    const all = typeof v === 'object' && v !== null && !Array.isArray(v) ? (v as Obj) : {};
    return typeof all.v === 'number' && all.v > 1 ? null : all;
  } catch {
    return {};
  }
}
const read = (e: Obj): NicheBook => ({
  items: list(e.l).map((x): Appliance => {
    const [name, swing, plug, ...l] = list(x);
    return { ...blankOne(typeof name === 'string' ? name.slice(0, MOST.name) : ''), swing: SWINGS.find((s) => s === swing) ?? '', plug: PLUGS.find((s) => s === plug) ?? '', ...(Object.fromEntries(SIZES.map((k, i) => [k, real(l[i], mostOf(k), ZERO.has(k))])) as Record<Size, N>) };
  }),
  least: real(e.s, MOST.least),
});
const pack = (b: NicheBook): Obj => ({ l: b.items.map((x) => [x.name, x.swing, x.plug, ...SIZES.map((k) => x[k])]), s: b.least });
export const loadNiches = (storage: Pick<Storage, 'getItem'> | null): NicheBook => read(session ? pack(session) : (stored(storage) ?? {}));
/** 고친다. 저장하지 못했으면 false */
export function editNiches(storage: Storage | null, edit: (b: NicheBook) => void): boolean {
  const all = stored(storage);
  const book = loadNiches(storage);
  edit(book);
  session = book;
  if (!storage || !all) return false;
  try {
    storage.setItem(NICHE_KEY, JSON.stringify({ ...all, v: 1, ...pack(book) }));
  } catch {
    // 이 창에서만 쓴다
    return false;
  }
  session = null;
  return true;
}

// ───────────────────────── 파일의 것 ─────────────────────────

/** 칸 하나를 가리키는 법. u: 가구 번호(나누지 않은 모형이면 0), v: 두 가구 사이의 빈 데면 오른쪽 가구, x · z: 앞에서 본 가구의 네모에서의 자리(0 ~ 1). own: 파일에 그린 가전이면 그 부품들을 알아볼 글(furnview.ts markOf) */
export interface Seat {
  u: number;
  v?: number;
  x: number;
  z: number;
  own?: string[];
}
/** 넣을 가전의 이름의 지문(없으면 아직 고르지 않음)과 칸 */
export interface KeptNiche {
  item: string;
  at: Seat;
}
const count = (v: unknown): v is number => typeof v === 'number' && Number.isInteger(v) && v >= 0 && v < 1e9;
const part = (v: unknown): v is string => typeof v === 'string' && /^(?:[0-9a-f]{8}|@[\w/-]{1,60})$/.test(v);
const share = (v: unknown): v is number => typeof v === 'number' && v > -5 && v < 5;
export const packSeats = (l: readonly KeptNiche[]): unknown[] => l.map(({ item, at }) => [item, at.u, at.v ?? 0, +at.x.toFixed(4), +at.z.toFixed(4), ...(at.own ? [at.own] : [])]);
export const readSeats = (v: unknown): KeptNiche[] => list(v).flatMap((x): KeptNiche[] => {
  const [item, u, w, a, b, own] = list(x);
  const parts = list(own).filter(part);
  return typeof item === 'string' && /^(?:[0-9a-f]{8})?$/.test(item) && count(u) && count(w) && share(a) && share(b) ? [{ item, at: { u, ...(w ? { v: w } : {}), x: a, z: b, ...(parts.length ? { own: parts } : {}) } }] : [];
});
/** 고친 파일로 이을 때: 이 파일에서의 자리로만 아는 부품은 뺀다 */
export const lastingSeats = (l: readonly KeptNiche[] | undefined): KeptNiche[] | undefined => {
  const out = l?.flatMap((x): KeptNiche[] => { if (!x.at.own) return [x]; const own = x.at.own.filter((s) => !s.startsWith('@')); return own.length ? [{ ...x, at: { ...x.at, own } }] : []; });
  return out?.length ? out : undefined;
};
