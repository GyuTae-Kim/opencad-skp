/**
 * 633차: 「위에서 놓는 인덕션과 개수대」(dropview.ts)에 넣은 것의 기억(DOM 없음). 기구의 표와 두 기구의 사이, 파낼 자리의 여유는 어느 파일에서나 쓰므로 이 브라우저 localStorage의 한 열쇠에 두고, 어느 상판의 어디에 놓을지는 파일의 것이다(keep.ts).
 *
 * - 표는 비어 있다: 앱은 기구의 치수도 띄울 거리도 짐작하거나 넣어 두지 않는다. 설명서에서 옮긴 것만 쓴다. 길이는 mm로 적는다(인치 모형의 화면은 in)
 * - 넣지 않은 칸은 null이다. 0으로 보지 않고, 그것이 드는 견줌은 하지 않으며 무엇이 비었는지 말한다
 * - 놓을 자리는 밑의 장의 끝에서 구멍의 가운데까지와, 상판의 앞(뒤) 끝에서 구멍의 앞(뒤) 변까지로 적는다: 크기를 바꾸거나 벽에 맞춘 가구에서도 그 끝에서 다시 잰다
 * - 읽은 값은 하나씩 확인한다. 저장이 막히면 이 창에서만 쓴다. 이 앱보다 새 판(v > 1)이 적은 것은 읽지도 쓰지도 않는다. 모르는 칸은 다시 쓸 때 그대로 둔다
 */
export type N = number | null;
export const KINDS = ['hob', 'sink'] as const;
export type DropKind = (typeof KINDS)[number];
/** 수로 넣는 칸들. 차례가 저장하는 차례다: 늘리면 뒤에 더한다. w · d · h 본체(h는 상판의 윗면에서 밑까지), c · e · r 구멍의 폭 · 깊이 · 귀의 반지름, f · g 테두리의 바깥 폭 · 깊이, front · back · side 구멍에서 상판의 끝까지, under 밑에 비울 높이, air 본체의 둘레에 비울 틈, px · py · pd · ph 배수구, qx · qy 전선, ox · oy(634차) 구멍의 왼쪽 변과 앞 변에서 본체의 왼쪽 끝과 앞 끝까지(비면 가운데) */
export const SIZES = ['w', 'd', 'h', 'c', 'e', 'r', 'f', 'g', 'front', 'back', 'side', 'under', 'air', 'px', 'py', 'pd', 'ph', 'qx', 'qy', 'ox', 'oy'] as const;
export type Size = (typeof SIZES)[number];
export interface Drop extends Record<Size, N> {
  name: string;
  kind: DropKind;
}
export const RULES = ['gap', 'slack', 'keep'] as const;
/** gap 두 구멍의 사이, slack 파낼 자리의 둘레에 둘 여유, keep 파낸 판에 남길 폭 */
export type Rule = (typeof RULES)[number];
export interface DropBook extends Record<Rule, N> {
  items: Drop[];
}
export const DROP_KEY = 'opencad-skp.drops';
export const MOST = { name: 60, long: 1e4, items: 200, seats: 200 } as const;
/** 0도 되는 칸 */
export const ZERO: ReadonlySet<Size | Rule> = new Set(['r', 'front', 'back', 'side', 'under', 'air', 'px', 'py', 'qx', 'qy', 'ox', 'oy', 'gap', 'slack', 'keep']);
export const blankDrop = (name = '', kind: DropKind = 'hob'): Drop => ({ name, kind, ...(Object.fromEntries(SIZES.map((k) => [k, null])) as Record<Size, N>) });
/** 저장이 막혔을 때 이 창의 것 */
let session: DropBook | null = null;
/** 처음으로(시험) */
export const resetDrops = (): void => void (session = null);

type Obj = Record<string, unknown>;
const list = (v: unknown): unknown[] => (Array.isArray(v) ? v : []);
const real = (v: unknown, zero = false): N => (typeof v === 'number' && (zero ? v >= 0 : v > 0) && v <= MOST.long ? v : null);
function stored(storage: Pick<Storage, 'getItem'> | null): Obj | null {
  try {
    const v: unknown = JSON.parse(storage?.getItem(DROP_KEY) ?? 'null');
    const all = typeof v === 'object' && v !== null && !Array.isArray(v) ? (v as Obj) : {};
    return typeof all.v === 'number' && all.v > 1 ? null : all;
  } catch {
    return {};
  }
}
const read = (e: Obj): DropBook => ({
  items: list(e.l).slice(0, MOST.items).map((x): Drop => {
    const [name, kind, ...l] = list(x);
    return { ...blankDrop(typeof name === 'string' ? name.slice(0, MOST.name) : '', KINDS.find((k) => k === kind) ?? 'hob'), ...(Object.fromEntries(SIZES.map((k, i) => [k, real(l[i], ZERO.has(k))])) as Record<Size, N>) };
  }),
  ...(Object.fromEntries(RULES.map((k) => [k, real(e[k], true)])) as Record<Rule, N>),
});
const pack = (b: DropBook): Obj => ({ l: b.items.map((x) => [x.name, x.kind, ...SIZES.map((k) => x[k])]), ...Object.fromEntries(RULES.map((k) => [k, b[k]])) });
export const loadDrops = (storage: Pick<Storage, 'getItem'> | null): DropBook => read(session ? pack(session) : (stored(storage) ?? {}));
/** 고친다. 저장하지 못했으면 false */
export function editDrops(storage: Storage | null, edit: (b: DropBook) => void): boolean {
  const all = stored(storage);
  const book = loadDrops(storage);
  edit(book);
  session = book;
  if (!storage || !all) return false;
  try {
    storage.setItem(DROP_KEY, JSON.stringify({ ...all, v: 1, ...pack(book) }));
  } catch {
    // 이 창에서만 쓴다
    return false;
  }
  session = null;
  return true;
}

// ───────────────────────── 파일의 것 ─────────────────────────

/** 가로의 자리: 밑의 장의 가운데 · 다른 가구(후드를 단 장)의 가운데 · 끝에서 잰 것 · 상판에 이미 난 구멍 */
export const HOWS = ['mid', 'unit', 'hand', 'hole'] as const;
export type How = (typeof HOWS)[number];
export interface DropSeat {
  /** 기구의 이름의 지문(없으면 아직 고르지 않음) */
  item: string;
  /** 밑의 장의 가구 번호(나누지 않은 모형이면 0). 이 장의 앞에서 본다 */
  unit: number;
  /** 상판(부품의 GUID의 길의 지문). 비었으면 그 장을 가장 많이 덮은 것 */
  id: string;
  how: How;
  /** hand: 장의 왼쪽(오른쪽) 끝에서 구멍의 가운데까지 */
  x: N;
  /** 상판의 앞(뒤) 끝에서 구멍의 앞(뒤) 변까지. 비었으면 기구의 앞에서 띄울 거리 */
  y: N;
  far: [boolean, boolean];
  /** unit: 가운데를 맞출 가구의 번호, hole: 몇째 구멍(왼쪽부터) */
  to: number;
}
export interface KeptDrop {
  seats: DropSeat[];
  /** 가로대와 윗판을 파낸다 */
  notch: boolean;
  buy: [name: string, n: number][];
}
export const freshDrop = (): KeptDrop => ({ seats: [], notch: false, buy: [] });
export const someDrop = (k: KeptDrop): boolean => !!(k.seats.length || k.notch || k.buy.length);
const count = (v: unknown): v is number => typeof v === 'number' && Number.isInteger(v) && v >= 0 && v < 1e9;
const plank = (v: unknown): v is string => typeof v === 'string' && /^(?:(?:[0-9a-f]{8}|@[\w/-]{1,60})(?:~\d{1,5})?)?$/.test(v);
const spot = (v: unknown): N => (typeof v === 'number' && Math.abs(v) <= MOST.long ? v : null);
export const packDrop = (k: KeptDrop): unknown => ({ s: k.seats.map((x) => [x.item, x.unit, x.id, x.how, x.x, x.y, +x.far[0] + 2 * +x.far[1], x.to]), ...(k.notch ? { n: 1 } : {}), ...(k.buy.length ? { b: k.buy } : {}) });
export function readDrop(v: unknown): KeptDrop | null {
  const e = typeof v === 'object' && v !== null ? (v as Obj) : {};
  const out: KeptDrop = {
    seats: list(e.s).slice(0, MOST.seats).flatMap((x): DropSeat[] => {
      const [item, unit, id, how, a, b, far, to] = list(x);
      const own = HOWS.find((q) => q === how);
      return typeof item === 'string' && /^(?:[0-9a-f]{8})?$/.test(item) && count(unit) && plank(id) && own && count(to) ? [{ item, unit, id, how: own, x: spot(a), y: spot(b), far: [far === 1 || far === 3, far === 2 || far === 3], to }] : [];
    }),
    notch: e.n === 1,
    buy: list(e.b).flatMap((x): KeptDrop['buy'] => { const [name, n] = list(x); return typeof name === 'string' && name && name.length <= 200 && count(n) && n > 0 ? [[name, n]] : []; }),
  };
  return someDrop(out) ? out : null;
}
/** 고친 파일로 이을 때: 이 파일에서의 자리로만 아는 상판은 다시 찾게 하고, 살 수는 그 파일에서 다시 센다 */
export function lastingDrop(k: KeptDrop | undefined): KeptDrop | undefined {
  const out = k && { ...k, seats: k.seats.map((x) => (/[@~]/.test(x.id) ? { ...x, id: '' } : x)), buy: [] };
  return out && someDrop(out) ? out : undefined;
}
