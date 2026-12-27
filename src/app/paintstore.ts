/**
 * 622차: 칠하기(paintview.ts)에 넣은 것의 기억(DOM 없음). 도료의 이름과 바르는 횟수 · 칠하는 넓이 · 버리는 몫 · 통의 크기, 한 번에 늘어놓을 수 있는 자리는 작업장의 것이라 이 브라우저 localStorage의 한 열쇠에 두고 어디서나 쓴다.
 * 무엇을 칠하는지는 파일의 것이다(keep.ts). 재질의 이름은 적지 않고 지문만 둔다.
 *
 * - 처음에는 도료가 없고 칸은 비어 있다: 앱이 짐작하지 않는다. 단위는 m²와 L로 적는다(인치 모형의 화면은 ft²와 갤런)
 * - 읽은 값은 하나씩 확인한다. 저장이 막히면 이 창에서만 쓴다. 이 앱보다 새 판(v > 1)이 적은 것은 읽지도 쓰지도 않는다. 모르는 칸은 다시 쓸 때 그대로 둔다
 */
/** 면을 고른 것: 비트 0 앞, 1 뒤, 2 옆, 3 안쪽(convert/coats.ts COAT_SIDES의 차례) */
export type Faces = number;
export const ALL: Faces = 0b1111;
/** 처음 고른 면: 안쪽(구멍과 홈)은 뺀다 */
export const FIRST: Faces = 0b0111;
/** 도료 하나. 넣지 않은 값은 null이다. cover: 1 L로 한 번 칠하는 넓이(m²), loss: 버리는 몫(%), can: 한 통(L) */
export interface Paint {
  name: string;
  coats: number | null;
  cover: number | null;
  loss: number | null;
  can: number | null;
}

export const PAINT_KEY = 'opencad-skp.paints';
/** 도료의 수와 이름의 길이, 횟수, 1 L로 칠하는 넓이(m²), 통(L), 자리(mm²) */
export const MOST = { paints: 12, name: 60, coats: 20, cover: 1000, can: 1000, room: 1e9 } as const;
export interface PaintBook {
  paints: Paint[];
  /** 한 번에 늘어놓을 수 있는 자리(mm²) */
  room: number | null;
}
/** 저장이 막혔을 때 이 창의 것 */
let session: PaintBook | null = null;
/** 처음으로(시험) */
export const resetPaints = (): void => void (session = null);

type Obj = Record<string, unknown>;
const obj = (v: unknown): Obj | null => (typeof v === 'object' && v !== null && !Array.isArray(v) ? (v as Obj) : null);
const list = (v: unknown): unknown[] => (Array.isArray(v) ? v : []);
const within = (v: unknown, most: number, least = 0): v is number => typeof v === 'number' && Number.isFinite(v) && v >= least && v <= most;
function stored(storage: Pick<Storage, 'getItem'> | null): Obj | null {
  try {
    const all = obj(JSON.parse(storage?.getItem(PAINT_KEY) ?? 'null')) ?? {};
    return typeof all.v === 'number' && all.v > 1 ? null : all;
  } catch {
    return {};
  }
}
const read = (e: Obj): PaintBook => ({
  paints: list(e.l).flatMap((x): Paint[] => {
    const [name, coats, cover, loss, can] = list(x);
    return typeof name === 'string' ? [{ name: name.slice(0, MOST.name), coats: within(coats, MOST.coats, 1) && Number.isInteger(coats) ? coats : null, cover: within(cover, MOST.cover) && cover > 0 ? cover : null, loss: within(loss, 99) ? loss : null, can: within(can, MOST.can) && can > 0 ? can : null }] : [];
  }).slice(0, MOST.paints),
  room: within(e.r, MOST.room) && e.r > 0 ? e.r : null,
});
const pack = ({ paints, room }: PaintBook): Obj => ({ l: paints.map((x) => [x.name, x.coats, x.cover, x.loss, x.can]), r: room });
export const loadPaints = (storage: Pick<Storage, 'getItem'> | null): PaintBook => (session ? read(pack(session)) : read(stored(storage) ?? {}));
/** 고친다. 저장하지 못했으면 false */
export function editPaints(storage: Storage | null, edit: (book: PaintBook) => void): boolean {
  const all = stored(storage);
  const book = loadPaints(storage);
  edit(book);
  session = book;
  if (!storage || !all) return false;
  try {
    storage.setItem(PAINT_KEY, JSON.stringify({ ...all, v: 1, ...pack(book) }));
  } catch {
    // 이 창에서만 쓴다
    return false;
  }
  session = null;
  return true;
}

// ───────────────────────── 파일의 것 ─────────────────────────

/** 무엇을 칠하나(paintjob.ts PaintPick). mats: 재질의 지문(빈 글은 칠하지 않은 것), rows: 줄의 지문(paintjob.ts marksOf)과 고친 면 */
export interface KeptPaint {
  mats: string[];
  unit: number | null;
  faces: number;
  glue: boolean;
  rows: [string, number][];
}
const isMark = (v: unknown): v is string => typeof v === 'string' && /^(?:[0-9a-f]{8})?$/.test(v);
export const packPaint = (k: KeptPaint): unknown[] => [k.mats, k.unit, k.faces, k.glue ? 1 : 0, k.rows];
export function readPaint(v: unknown): KeptPaint | null {
  if (!Array.isArray(v)) return null;
  const [mats, unit, faces, glue, rows] = v as unknown[];
  const out: KeptPaint = {
    mats: list(mats).filter(isMark), unit: within(unit, 1e6) && Number.isInteger(unit) ? unit : null, faces: within(faces, ALL) && Number.isInteger(faces) ? faces : 0, glue: glue === 1,
    rows: list(rows).flatMap((x): [string, number][] => { const [mark, f] = list(x); return typeof mark === 'string' && /^[0-9a-f]{8}(?:~\d{1,4})?$/.test(mark) && within(f, ALL) && Number.isInteger(f) ? [[mark, f]] : []; }),
  };
  return out.mats.length || out.rows.length ? out : null;
}
