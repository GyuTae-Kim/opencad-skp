/**
 * 624차: 라우터 프로그램(routeview.ts)에 넣은 공구와 고른 것의 기억(DOM 없음). 작업장의 라우터는 파일마다 다르지 않으므로 이 브라우저 localStorage의 한 열쇠에 둔다.
 *
 * - 처음에는 공구가 없고 칸이 비어 있다: 이송과 회전수를 앱이 짐작하지 않는다. 길이는 mm, 이송은 mm/분으로 적는다(인치 모형의 화면은 in과 in/분)
 * - 잰 두께는 기억하지 않는다: 원판을 들일 때마다 다르다
 * - 공구는 번호(T)로 가리킨다. 구멍은 지름과 뚫렸는지로 가린다: 지름은 0.05 mm까지 같으면 같은 것이다
 * - 읽은 값은 하나씩 확인한다. 저장이 막히면 이 창에서만 쓴다. 이 앱보다 새 판(v > 1)이 적은 것은 읽지도 쓰지도 않는다. 모르는 칸은 다시 쓸 때 그대로 둔다
 */
import { CHANGES, type CornerKey, CORNERS, type GcodeStyle, NOTES } from '../convert/gcode';
import type { RouteRules } from '../convert/route';

export type N = number | null;
export interface BookTool {
  kind: 'mill' | 'drill';
  no: N;
  d: N;
  flute: N;
  rpm: N;
  feed: N;
  plunge: N;
  step: N;
  tip: N;
  /** 625차: 끝밀이 비스듬히 들어가는 각(도). 비우면 곧게 내려간다 */
  ramp?: N;
}
/** 구멍 하나의 고른 것. no: 공구의 번호, 0이면 뚫지 않는다 */
export interface BookHole {
  d: number;
  through: boolean;
  no: number;
}
export const EXTS = ['nc', 'tap', 'ngc', 'cnc', 'txt'] as const;
export interface RouteBook {
  tools: BookTool[];
  holes: BookHole[];
  pocket: N;
  cut: N;
  aside: N;
  through: N;
  safe: N;
  hold: RouteRules['hold'];
  count: N;
  width: N;
  thick: N;
  under: N;
  skin: N;
  sharp: RouteRules['corner'];
  climb: boolean;
  unit: GcodeStyle['unit'] | null;
  corner: CornerKey;
  axis: GcodeStyle['axis'];
  zero: GcodeStyle['zero'];
  change: GcodeStyle['change'];
  note: GcodeStyle['note'];
  percent: boolean;
  arcs: boolean;
  ext: (typeof EXTS)[number];
}
export const ROUTE_KEY = 'opencad-skp.route';
/** 칸마다의 가장 큰 값 */
export const TOPS = { no: 999, d: 200, flute: 500, rpm: 1e5, feed: 1e5, plunge: 1e5, step: 500, tip: 100, ramp: 45, aside: 200, through: 20, safe: 500, count: 40, width: 200, thick: 100, under: 1e4, skin: 20, tools: 60, holes: 200 } as const;
const HOLDS = ['tabs', 'skin', 'none'] as const;
const SHARPS = ['stop', 'leave', 'bone'] as const;
export const freshTool = (kind: BookTool['kind'], no: number): BookTool => ({ kind, no, d: null, flute: null, rpm: null, feed: null, plunge: null, step: null, tip: null });
export const freshRoute = (): RouteBook => ({ tools: [], holes: [], pocket: null, cut: null, aside: null, through: null, safe: null, hold: 'tabs', count: null, width: null, thick: null, under: null, skin: null, sharp: 'stop', climb: true, unit: null, corner: 'fl', axis: 'x', zero: 'top', change: 'm6g43', note: 'paren', percent: false, arcs: true, ext: 'nc' });
let session: RouteBook | null = null;
/** 처음으로(시험) */
export const resetRoute = (): void => void (session = null);

type Obj = Record<string, unknown>;
const obj = (v: unknown): Obj => (typeof v === 'object' && v !== null && !Array.isArray(v) ? (v as Obj) : {});
const list = (v: unknown): unknown[] => (Array.isArray(v) ? v : []);
/** 0도 되는 칸: 받침판에 들어가는 깊이, 드릴의 끝, 부품의 짧은 쪽 */
const real = (v: unknown, most: number, zero = false): N => (typeof v === 'number' && (zero ? v >= 0 : v > 0) && v <= most ? v : null);
const whole = (v: unknown, most: number): N => { const n = real(v, most); return n !== null && Number.isInteger(n) ? n : null; };
const one = <T,>(all: readonly T[], v: unknown, first: T): T => all.find((x) => x === v) ?? first;
function stored(storage: Pick<Storage, 'getItem'> | null): Obj | null {
  try {
    const all = obj(JSON.parse(storage?.getItem(ROUTE_KEY) ?? 'null'));
    return typeof all.v === 'number' && all.v > 1 ? null : all;
  } catch {
    return {};
  }
}
const FIELDS = ['d', 'flute', 'rpm', 'feed', 'plunge', 'step', 'tip'] as const;
export function readRoute(v: unknown): RouteBook {
  const e = obj(v);
  const was = freshRoute();
  return {
    tools: list(e.tools).slice(0, TOPS.tools).map((x): BookTool => { const t = obj(x); return { kind: t.kind === 'drill' ? 'drill' : 'mill', no: whole(t.no, TOPS.no), ...(Object.fromEntries(FIELDS.map((f) => [f, real(t[f], TOPS[f], f === 'tip')])) as Pick<BookTool, (typeof FIELDS)[number]>), ...(real(t.ramp, TOPS.ramp) === null ? {} : { ramp: real(t.ramp, TOPS.ramp) }) }; }),
    holes: list(e.holes).slice(0, TOPS.holes).flatMap((x): BookHole[] => { const [d, through, no] = list(x); const [size, pick] = [real(d, 1e4), no === 0 ? 0 : whole(no, TOPS.no)]; return size === null || pick === null ? [] : [{ d: size, through: through === 1, no: pick }]; }),
    pocket: whole(e.pocket, TOPS.no), cut: whole(e.cut, TOPS.no), aside: real(e.aside, TOPS.aside), through: real(e.through, TOPS.through, true), safe: real(e.safe, TOPS.safe),
    hold: one(HOLDS, e.hold, was.hold), count: whole(e.count, TOPS.count), width: real(e.width, TOPS.width), thick: real(e.thick, TOPS.thick), under: real(e.under, TOPS.under), skin: real(e.skin, TOPS.skin),
    sharp: one(SHARPS, e.sharp, was.sharp), climb: e.climb !== false, unit: e.unit === 'mm' || e.unit === 'in' ? e.unit : null, corner: one(CORNERS, e.corner, was.corner), axis: e.axis === 'y' ? 'y' : 'x', zero: e.zero === 'table' ? 'table' : 'top',
    change: one(CHANGES, e.change, was.change), note: one(NOTES, e.note, was.note), percent: e.percent === true, arcs: e.arcs !== false, ext: one(EXTS, e.ext, was.ext),
  };
}
const pack = (b: RouteBook): Obj => ({ ...b, holes: b.holes.map((x) => [x.d, x.through ? 1 : 0, x.no]) });
export const loadRoute = (storage: Pick<Storage, 'getItem'> | null): RouteBook => (session ? structuredClone(session) : readRoute(stored(storage)));
/** 고친다. 저장하지 못했으면 false */
export function editRoute(storage: Storage | null, edit: (b: RouteBook) => void): boolean {
  const all = stored(storage);
  const book = loadRoute(storage);
  edit(book);
  session = book;
  if (!storage || !all) return false;
  try {
    storage.setItem(ROUTE_KEY, JSON.stringify({ ...all, v: 1, ...pack(book) }));
  } catch {
    return false;
  }
  session = null;
  return true;
}
/** 그 구멍에 고른 것(0: 뚫지 않음, null: 고르지 않음) */
export const holePick = (b: RouteBook, d: number, through: boolean): N => b.holes.find((x) => x.through === through && Math.abs(x.d - d) < 0.05)?.no ?? null;
export function pickHole(b: RouteBook, d: number, through: boolean, no: N): void {
  b.holes = [...b.holes.filter((x) => !(x.through === through && Math.abs(x.d - d) < 0.05)), ...(no === null ? [] : [{ d, through, no }])].slice(-TOPS.holes);
}
