/**
 * 599차: 재단 의뢰표(orderview.ts)의 서식들을 이 브라우저 localStorage의 한 열쇠에 기억한다. 업체마다의 서식이라 파일과 상관없이 어디서나 쓴다
 *
 * - 서식의 이름과 칸의 머리 글, 업체가 부르는 재질의 이름은 사람이 적은 그대로 둔다. 연 파일의 재질 이름은 두지 않고 지문만 둔다(neststore.ts lotMark)
 * - 다른 기기나 다른 사람에게 주는 파일(JSON)도 같은 꼴이고 서식 하나가 든다. 재질의 지문이 같으면 거기서도 같은 이름으로 바뀐다
 * - 고칠 때마다 지금 저장된 것을 다시 읽어 그 서식만 바꾼다: 다른 창에서 고친 다른 서식은 그대로다
 * - 읽은 값은 하나씩 확인한다. 모르는 칸은 버리고, 읽을 칸이 하나도 없는 서식은 읽지 않는다. 저장이 막히면 이 창에서만 쓴다. 이 앱보다 새 판(v > 1)이 적은 것은 읽지도 쓰지도 않는다. 모르는 값은 다시 쓸 때 그대로 둔다
 */
import { DIGITS, EDGES, type Field, FIELDS, firstForm, LINES, type OrderColumn, type OrderForm, PARTS, SORTS, SPLITS, UNITS } from './order';

export const ORDER_KEY = 'opencad-skp.orders';
export interface Orders {
  /** 고른 서식의 id */
  now: string;
  forms: OrderForm[];
  /** 기억한 서식이 하나도 없다 */
  first?: true;
}
/** 저장이 막혔을 때 이 창의 것 */
let session: Orders | null = null;
/** 처음으로(시험) */
export const resetOrders = (): void => void (session = null);

type Obj = Record<string, unknown>;
const obj = (v: unknown): Obj | null => (typeof v === 'object' && v !== null && !Array.isArray(v) ? (v as Obj) : null);
const list = (v: unknown): unknown[] => (Array.isArray(v) ? v : []);
const str = (v: unknown): string => (typeof v === 'string' ? v : '');
function stored(storage: Pick<Storage, 'getItem'> | null): Obj | null {
  try {
    const all = obj(JSON.parse(storage?.getItem(ORDER_KEY) ?? 'null')) ?? {};
    return typeof all.v === 'number' && all.v > 1 ? null : all;
  } catch {
    return {};
  }
}
const isField = (v: unknown): v is Field => typeof v === 'string' && Object.hasOwn(FIELDS, v);
/** 고르는 값: 모르는 것이면 처음 값 */
const one = <T extends string>(of: Readonly<Record<T, string>>, v: unknown, first: T): T => (typeof v === 'string' && Object.hasOwn(of, v) ? (v as T) : first);

/** 적는 꼴. 처음 값과 같은 것도 적는다: 처음 값을 바꿔도 앞에 만든 서식은 그대로다 */
const pack = (f: OrderForm): Obj => ({
  id: f.id, name: f.name, cols: f.cols.map((c) => [c.what, c.head, ...(c.what === 'text' ? [c.text ?? ''] : [])]), lines: f.lines, split: f.split, sort: f.sort, parts: f.parts,
  unit: f.unit, digits: f.digits, edge: f.edge, mark: f.mark, grain: f.grain, free: f.free, bare: f.bare, mats: [...f.mats],
});
function read(v: unknown): OrderForm | null {
  const x = obj(v);
  if (!x) return null;
  const cols = list(x.cols).flatMap((c): OrderColumn[] => {
    const [what, head, text] = list(c);
    return isField(what) ? [{ what, head: str(head), ...(what === 'text' ? { text: str(text) } : {}) }] : [];
  });
  if (!cols.length) return null;
  const first = firstForm(str(x.id), str(x.name));
  return {
    ...first, cols, lines: one(LINES, x.lines, first.lines), split: one(SPLITS, x.split, first.split), sort: one(SORTS, x.sort, first.sort), parts: one(PARTS, x.parts, first.parts), unit: one(UNITS, x.unit, first.unit),
    digits: one(DIGITS, x.digits, first.digits), edge: one(EDGES, x.edge, first.edge), mark: str(x.mark), grain: str(x.grain), free: str(x.free), bare: x.bare === true,
    mats: new Map(list(x.mats).flatMap((m): [string, string][] => { const [key, name] = list(m); return typeof key === 'string' && /^[0-9a-f]{8}$/.test(key) && str(name) ? [[key, str(name)]] : []; })),
  };
}

const FIRST = 'first';
/** 기억한 서식들. 하나도 없으면 처음 서식 하나 */
export function loadOrders(storage: Pick<Storage, 'getItem'> | null): Orders {
  if (session) return { now: session.now, forms: session.forms.map(copyForm) };
  const all = stored(storage) ?? {};
  const seen = new Set<string>();
  const forms = list(all.l).flatMap((v) => { const f = read(v); return f && f.id && !seen.has(f.id) ? (seen.add(f.id), [f]) : []; });
  if (!forms.length) return { now: FIRST, forms: [firstForm(FIRST)], first: true };
  return { now: forms.find((f) => f.id === all.now)?.id ?? forms[0]!.id, forms };
}
export const copyForm = (f: OrderForm): OrderForm => ({ ...f, cols: f.cols.map((c) => ({ ...c })), mats: new Map(f.mats) });
/** 고친다. 저장하지 못했으면 false */
export function editOrders(storage: Storage | null, edit: (o: Orders) => void): boolean {
  const all = stored(storage);
  const o = loadOrders(storage);
  edit(o);
  if (!o.forms.length) o.forms.push(firstForm(FIRST));
  session = o;
  if (!storage || !all) return false;
  try {
    storage.setItem(ORDER_KEY, JSON.stringify({ ...all, v: 1, now: o.now, l: o.forms.map(pack) }));
  } catch {
    // 이 창에서만 쓴다
    return false;
  }
  session = null;
  return true;
}
/** 겹치지 않는 id */
export function freshId(forms: readonly Pick<OrderForm, 'id'>[]): string {
  const had = new Set(forms.map((f) => f.id));
  let n = Date.now();
  while (had.has(n.toString(36))) n++;
  return n.toString(36);
}

const APP = 'opencad-skp';
export const orderFile = (f: OrderForm): string => JSON.stringify({ app: APP, type: 'order', v: 1, form: pack(f) }, null, 1);
/** 가져온 파일의 글 → 서식. 이 앱의 서식 파일이 아니거나 읽을 칸이 없으면 null */
export function readOrder(text: string): OrderForm | null {
  try {
    const all = obj(JSON.parse(text.replace(/^\ufeff/, '')));
    return all?.app === APP && all.type === 'order' && all.v === 1 ? read(all.form) : null;
  } catch {
    return null;
  }
}
