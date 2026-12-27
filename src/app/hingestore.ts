/**
 * 623차: 문의 경첩과 쇼바(hingeview.ts)에 넣은 것의 기억(DOM 없음). 경첩의 표와 쇼바의 표, 자리의 한계는 쓰는 철물의 것이라 이 브라우저 localStorage의 한 열쇠에 두고 어디서나 쓴다. 문마다 따로 넣은 무게와 고른 쇼바는 파일의 것이다(keep.ts).
 *
 * - 처음에는 표가 비어 있다: 회사마다 달라 앱이 짐작하지 않는다. 단위는 mm와 kg, kg·mm로 적는다(인치 모형의 화면은 in과 lb, lb·in)
 * - 읽은 값은 하나씩 확인한다. 저장이 막히면 이 창에서만 쓴다. 이 앱보다 새 판(v > 1)이 적은 것은 읽지도 쓰지도 않는다. 모르는 칸은 다시 쓸 때 그대로 둔다
 */
/** 경첩의 표 한 줄: 이 높이 · 폭 · 무게까지면 n개. null은 가리지 않는다. n이 0이면 아직 넣지 않은 줄 */
export interface Rule {
  tall: number | null;
  wide: number | null;
  kg: number | null;
  n: number;
}
/** 쇼바 하나: 이름과, n개를 달 때 견디는 값(kg·mm)의 폭 */
export interface Stay {
  name: string;
  lo: number | null;
  hi: number | null;
  n: number;
}
export interface HingeBook {
  rules: Rule[];
  /** 626차: 위아래로 여는 문의 표. 높이 대신 폭과 무게로 가르는 회사가 많아 따로 둔다 */
  flaps: Rule[];
  stays: Stay[];
  /** 문 끝에서 경첩의 가운데까지 가장 가깝게 · 가장 멀게, 두 경첩 사이의 가장 먼 거리(mm) */
  near: number | null;
  far: number | null;
  gap: number | null;
  /** 쇼바의 값에 쓰는 높이와, 손잡이의 무게를 두 번 세나 */
  tall: 'body' | 'door';
  twice: boolean;
  /** 드는 힘을 셈할 가장 큰 각(도) */
  open: number;
}
export const HINGE_KEY = 'opencad-skp.hinges';
export const MOST = { rows: 60, name: 60, long: 1e5, kg: 1e4, lf: 1e8, n: 20, open: 170 } as const;
export const freshHinges = (): HingeBook => ({ rules: [], flaps: [], stays: [], near: null, far: null, gap: null, tall: 'body', twice: false, open: 90 });
/** 저장이 막혔을 때 이 창의 것 */
let session: HingeBook | null = null;
/** 처음으로(시험) */
export const resetHinges = (): void => void (session = null);

type Obj = Record<string, unknown>;
const list = (v: unknown): unknown[] => (Array.isArray(v) ? v : []);
const real = (v: unknown, most: number): number | null => (typeof v === 'number' && v > 0 && v <= most ? v : null);
const count = (v: unknown): number => (Number.isInteger(v) && (v as number) > 0 && (v as number) <= MOST.n ? (v as number) : 0);
function stored(storage: Pick<Storage, 'getItem'> | null): Obj | null {
  try {
    const v: unknown = JSON.parse(storage?.getItem(HINGE_KEY) ?? 'null');
    const all = typeof v === 'object' && v !== null && !Array.isArray(v) ? (v as Obj) : {};
    return typeof all.v === 'number' && all.v > 1 ? null : all;
  } catch {
    return {};
  }
}
const rulesOf = (v: unknown): Rule[] => list(v).slice(0, MOST.rows).map((x): Rule => { const [tall, wide, kg, n] = list(x); return { tall: real(tall, MOST.long), wide: real(wide, MOST.long), kg: real(kg, MOST.kg), n: count(n) }; });
const read = (e: Obj): HingeBook => ({
  rules: rulesOf(e.r), flaps: rulesOf(e.f),
  stays: list(e.s).slice(0, MOST.rows).map((x): Stay => { const [name, lo, hi, n] = list(x); return { name: typeof name === 'string' ? name.slice(0, MOST.name) : '', lo: real(lo, MOST.lf), hi: real(hi, MOST.lf), n: count(n) || 1 }; }),
  near: real(e.a, MOST.long), far: real(e.b, MOST.long), gap: real(e.c, MOST.long), tall: e.t === 'door' ? 'door' : 'body', twice: e.w === true, open: real(e.o, MOST.open) ?? 90,
});
const pack = (b: HingeBook): Obj => ({ r: b.rules.map((x) => [x.tall, x.wide, x.kg, x.n]), f: b.flaps.map((x) => [x.tall, x.wide, x.kg, x.n]), s: b.stays.map((x) => [x.name, x.lo, x.hi, x.n]), a: b.near, b: b.far, c: b.gap, t: b.tall, w: b.twice, o: b.open });
export const loadHinges = (storage: Pick<Storage, 'getItem'> | null): HingeBook => read(session ? pack(session) : (stored(storage) ?? {}));
/** 고친다. 저장하지 못했으면 false */
export function editHinges(storage: Storage | null, edit: (b: HingeBook) => void): boolean {
  const all = stored(storage);
  const book = loadHinges(storage);
  edit(book);
  session = book;
  if (!storage || !all) return false;
  try {
    storage.setItem(HINGE_KEY, JSON.stringify({ ...all, v: 1, ...pack(book) }));
  } catch {
    // 이 창에서만 쓴다
    return false;
  }
  session = null;
  return true;
}

/** 붙여넣은 표의 한 줄: 칸은 탭이나 쌍반점, 없으면 빈칸 둘부터로 나눈다. 숫자 뒤의 단위는 버린다. 빈 칸과 줄표는 가리지 않는다는 뜻이다. 읽지 못하면 null */
export function splitLine(line: string, comma: boolean): (number | null | string)[] | null {
  const cells = line.split(/\t|;/.test(line) ? /[\t;]/ : /\s{2,}/).map((s) => s.trim());
  if (cells.every((s) => !s)) return null;
  return cells.map((s) => {
    const t = s.normalize('NFKC').replace(/^[≤<~]\s*/, '');
    if (!t || /^[-–—]$/.test(t)) return null;
    const plain = comma ? t.replace(/\.(?=\d{3}(?!\d))/g, '').replace(',', '.') : t.replace(/,(?=\d{3}(?!\d))/g, '');
    const m = /^(\d{1,9}(?:\.\d{1,6})?)\s*(?:mm|cm|in|kg|lbs?|개|["″])?$/i.exec(plain);
    return m ? Number(m[1]) : s;
  });
}

// ───────────────────────── 파일의 것 ─────────────────────────

/** 문(keep.ts ways와 같은 글), 따로 붙는 무게(kg), 쇼바의 이름의 지문(고르지 않았으면 빈 글)과 수(0이면 처음대로) */
export type KeptHung = [door: string, add: number, stay: string, n: number];
export const readHung = (v: unknown): KeptHung[] => list(v).flatMap((x): KeptHung[] => {
  const [id, add, stay, n] = list(x);
  return typeof id === 'string' && /^(?:[0-9a-f]{8}|@[\w/-]{1,60})(?:~\d{1,5})?$/.test(id) && typeof add === 'number' && add >= 0 && add <= MOST.kg && typeof stay === 'string' && /^(?:[0-9a-f]{8})?$/.test(stay) && (n === 0 || count(n)) && (add || stay) ? [[id, add, stay, n as number]] : [];
});
/** 고친 파일로 이을 때: 이 파일에서의 자리로만 아는 문은 뺀다 */
export const lastingHung = (l: readonly KeptHung[] | undefined): KeptHung[] | undefined => { const own = l?.filter(([id]) => !/[@~]/.test(id)); return own?.length ? own : undefined; };
