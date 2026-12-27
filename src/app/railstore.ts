/**
 * 625차: 「서랍과 레일」(railview.ts)에 넣은 것의 기억(DOM 없음). 레일의 표와 봐줄 차이는 쓰는 철물의 것이라 이 브라우저 localStorage의 한 열쇠에 두고 어디서나 쓴다. 서랍마다 실을 무게와 고른 레일, 살 레일은 파일의 것이다(keep.ts).
 *
 * - 처음에는 표가 비어 있다: 회사마다 달라 앱이 짐작하지 않는다. 단위는 mm와 kg으로 적는다(인치 모형의 화면은 in과 lb)
 * - 넣지 않은 칸은 null이다. 0으로 보지 않고 그 견줌을 하지 않는다
 * - 읽은 값은 하나씩 확인한다. 저장이 막히면 이 창에서만 쓴다. 이 앱보다 새 판(v > 1)이 적은 것은 읽지도 쓰지도 않는다. 모르는 칸은 다시 쓸 때 그대로 둔다
 */
export type N = number | null;
/** 레일 한 조(좌우 둘)의 한 길이 */
export interface Rail {
  name: string;
  /** 닫은 길이 */
  long: N;
  /** 한 조가 견디는 하중(kg) */
  kg: N;
  /** 다 뺐을 때 나오는 거리 */
  out: N;
  /** 한쪽에 드는 틈: 장의 옆에서 상자의 바깥까지. inner면 상자의 안쪽까지(밑에 다는 레일) */
  gap: N;
  inner: boolean;
  /** 상자의 옆판에 드는 높이와, 레일의 뒤에 남길 여유 */
  tall: N;
  back: N;
}
export interface RailBook {
  rails: Rail[];
  /** 상자의 폭이 이만큼은 달라도 된다(mm. 넣지 않으면 딱 맞아야 한다) */
  play: N;
  /** 표의 하중에 서랍의 제 무게까지 든다 */
  gross: boolean;
  /** 바닥판의 처짐을 폭의 몇 분의 1까지 봐주나 */
  least: N;
}
export const RAIL_KEY = 'opencad-skp.rails';
export const MOST = { rows: 200, name: 60, long: 1e5, kg: 1e4, least: 1e4, dense: 1e3 } as const;
export const freshRails = (): RailBook => ({ rails: [], play: null, gross: true, least: null });
/** 저장이 막혔을 때 이 창의 것 */
let session: RailBook | null = null;
/** 처음으로(시험) */
export const resetRails = (): void => void (session = null);

type Obj = Record<string, unknown>;
const list = (v: unknown): unknown[] => (Array.isArray(v) ? v : []);
const real = (v: unknown, most: number, zero = false): N => (typeof v === 'number' && (zero ? v >= 0 : v > 0) && v <= most ? v : null);
function stored(storage: Pick<Storage, 'getItem'> | null): Obj | null {
  try {
    const v: unknown = JSON.parse(storage?.getItem(RAIL_KEY) ?? 'null');
    const all = typeof v === 'object' && v !== null && !Array.isArray(v) ? (v as Obj) : {};
    return typeof all.v === 'number' && all.v > 1 ? null : all;
  } catch {
    return {};
  }
}
const read = (e: Obj): RailBook => ({
  rails: list(e.r).slice(0, MOST.rows).map((x): Rail => { const [name, long, kg, out, gap, inner, tall, back] = list(x); return { name: typeof name === 'string' ? name.slice(0, MOST.name) : '', long: real(long, MOST.long), kg: real(kg, MOST.kg), out: real(out, MOST.long), gap: real(gap, MOST.long, true), inner: inner === 1, tall: real(tall, MOST.long), back: real(back, MOST.long, true) }; }),
  play: real(e.p, MOST.long, true), gross: e.g !== false, least: real(e.s, MOST.least),
});
const pack = (b: RailBook): Obj => ({ r: b.rails.map((x) => [x.name, x.long, x.kg, x.out, x.gap, +x.inner, x.tall, x.back]), p: b.play, g: b.gross, s: b.least });
export const loadRails = (storage: Pick<Storage, 'getItem'> | null): RailBook => read(session ? pack(session) : (stored(storage) ?? {}));
/** 고친다. 저장하지 못했으면 false */
export function editRails(storage: Storage | null, edit: (b: RailBook) => void): boolean {
  const all = stored(storage);
  const book = loadRails(storage);
  edit(book);
  session = book;
  if (!storage || !all) return false;
  try {
    storage.setItem(RAIL_KEY, JSON.stringify({ ...all, v: 1, ...pack(book) }));
  } catch {
    // 이 창에서만 쓴다
    return false;
  }
  session = null;
  return true;
}

// ───────────────────────── 파일의 것 ─────────────────────────

export interface KeptRails {
  /** 실을 물건의 밀도(kg/L)와, 모든 서랍에 쓸 레일의 이름의 지문 */
  dense: N;
  pick: string;
  /** 서랍(첫 부품 — keep.ts ways와 같은 글)마다 직접 넣은 물건의 무게(kg, 넣지 않았으면 null)와 고른 레일의 이름의 지문(빈 글이면 pick대로) */
  own: [id: string, kg: N, pick: string][];
  /** 발주 목록에 넣은 레일: 이름, 길이(mm), 조의 수 */
  buy: [name: string, long: number, sets: number][];
}
export const freshKept = (): KeptRails => ({ dense: null, pick: '', own: [], buy: [] });
const mark = (v: unknown): string => (typeof v === 'string' && /^[0-9a-f]{8}$/.test(v) ? v : '');
export const someRails = (k: KeptRails): boolean => k.dense !== null || !!k.pick || k.own.length > 0 || k.buy.length > 0;
export const packRails = (k: KeptRails): Obj => ({ ...(k.dense === null ? {} : { d: k.dense }), ...(k.pick ? { p: k.pick } : {}), ...(k.own.length ? { o: k.own } : {}), ...(k.buy.length ? { b: k.buy } : {}) });
export function readRails(v: unknown): KeptRails | null {
  if (typeof v !== 'object' || v === null || Array.isArray(v)) return null;
  const e = v as Obj;
  const out: KeptRails = {
    dense: real(e.d, MOST.dense), pick: mark(e.p),
    own: list(e.o).flatMap((x): KeptRails['own'] => { const [id, kg, pick] = list(x); const [w, p] = [real(kg, MOST.kg, true), mark(pick)]; return typeof id === 'string' && /^(?:[0-9a-f]{8}|@[\w/-]{1,60})(?:~\d{1,5})?$/.test(id) && (w !== null || p) ? [[id, w, p]] : []; }),
    buy: list(e.b).flatMap((x): KeptRails['buy'] => { const [name, long, sets] = list(x); const l = real(long, MOST.long); return typeof name === 'string' && l !== null && Number.isInteger(sets) && (sets as number) > 0 ? [[name.slice(0, MOST.name), l, sets as number]] : []; }),
  };
  return someRails(out) ? out : null;
}
/** 고친 파일로 이을 때: 이 파일에서의 자리로만 아는 서랍은 뺀다. 살 수는 그 파일에서 다시 센다 */
export const lastingRails = (k: KeptRails | undefined): KeptRails | undefined => { const out = k && { ...k, own: k.own.filter(([id]) => !/[@~]/.test(id)), buy: [] }; return out && someRails(out) ? out : undefined; };
