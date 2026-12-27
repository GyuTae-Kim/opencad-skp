/**
 * 624차: 원판 배치 → 라우터 프로그램(DOM 없음). 배치한 장마다 무엇을 넣어야 하는지 보고, 다 있으면 깎는 길(convert/route.ts)과 글(convert/gcode.ts)을 짓는다. 화면은 routeview.ts, 종이는 routepaper.ts다
 *
 * - 원판마다 하나, 아래를 보는 면에도 구멍이나 홈이 있으면 그 부품마다 뒤집어 놓고 파는 것을 하나 더. 뒤집는 것은 좌우다(짧은 변을 마주 보는 짧은 변의 자리로): 배치에서 「뒤집어 놓음」과 같은 뜻이다
 * - 이미 자른 부품은 원판의 프로그램에서 뺀다. 뒤집어 놓고 파는 것은 자른 다음의 일이라 「가공함」으로 표시할 때까지 남는다. 하지 않는 것(옆면의 구멍 · 접시 자리 · V홈 …)은 부품마다 세어 준다
 * - 구멍의 갈래는 지름을 작은 것부터 늘어놓고 바로 앞 갈래의 첫 것과 견줘 묶는다(반올림한 글로 묶으면 경계의 값이 갈린다)
 */
import { type Gcode, gcodeOf, type GcodeStyle } from '../convert/gcode';
import { flipsOf, hasDown, type Routed, type RoutePart, type RouteRules, type RouteSeat, routeSteps, type RouteTool } from '../convert/route';
import type { Seg } from '../convert/dxf';
import type { Mixed } from './filetext';
import { untold } from './platetext';
import type { PlateLoop, PlateRow } from './protocol';
import { type BookTool, holePick, type N, type RouteBook } from './routestore';

export interface RouteBoard {
  no: number;
  /** 묶음의 열쇠 */
  key: string;
  name: Mixed;
  what: Mixed;
  size: readonly [length: number, width: number];
  thick: number;
  seats: readonly (Omit<RouteSeat, 'part'> & { row: number })[];
  /** 이미 자른 부품 가운데 아직 가공하지 않은 것: 원판의 프로그램에서는 빼지만, 뒤집어 놓고 파는 일은 자른 다음에 한다 */
  cut: readonly (Omit<RouteSeat, 'part'> & { row: number })[];
}
/** 줄 하나의 구멍과 홈(PlateRow의 것). 모은 현장의 옛 모음처럼 모르면 null */
export type RouteWorks = Pick<PlateRow, 'mills' | 'carves' | 'seats' | 'bores' | 'slots' | 'side' | 'hidden' | 'slope' | 'tilt' | 'cavity'>;
export interface RouteInput {
  boards: readonly RouteBoard[];
  /** 자르는 윤곽(파일 단위. 테이프의 두께를 뺀 것) */
  loops: readonly (readonly PlateLoop[])[];
  /** 재단 크기의 줄들 */
  rows: readonly PlateRow[];
  works(row: number): RouteWorks | null;
  unit: 'mm' | 'in';
}
/** 하지 않는 것마다의 수 */
export type Undone = Partial<Record<'bore' | 'slot' | 'side' | 'sink' | 'groove' | 'slope' | 'tilt' | 'cavity' | 'unread' | 'skip' | 'down', number>>;
export interface Program {
  board: RouteBoard;
  /** 뒤집어 놓고 파는 것이면 그 줄과 놓는 쪽, 그 부품의 수 */
  flip?: { row: number; over: boolean; count: number };
  size: readonly [number, number];
  /** 줄마다의 자리(Routed의 seat) */
  seats: readonly number[];
  got: Routed;
  code: Gcode | null;
  /** 줄 → 하지 않는 것 */
  undone: Map<number, Undone>;
}
/** 넣어야 할 것 */
export interface Needs {
  holes: { d: number; through: boolean; count: number }[];
  pocket: boolean;
  lots: { key: string; what: Mixed; thick: number }[];
  /** 구멍과 홈의 자리를 모르는 줄이 있다 */
  old: boolean;
  any: boolean;
}

const scaled = (s: Seg, k: number): Seg => (s.kind === 'line' ? { kind: 'line', a: [s.a[0] * k, s.a[1] * k], b: [s.b[0] * k, s.b[1] * k] } : s.kind === 'circle' ? { kind: 'circle', c: [s.c[0] * k, s.c[1] * k], r: s.r * k } : { ...s, c: [s.c[0] * k, s.c[1] * k], r: s.r * k });
/** 줄 하나를 깎을 부품으로(mm) */
export function partOf(input: RouteInput, row: number): RoutePart | null {
  const works = input.works(row);
  if (!works) return null;
  const k = input.unit === 'in' ? 25.4 : 1;
  const loops = input.loops[row]!.map((l): PlateLoop => (k === 1 ? l : { ...l, segs: l.segs.map((s) => scaled(s, k)) }));
  const tips = (works.carves ?? []).flatMap((c, i) => { const on = works.seats?.[i]?.[0]; return c.kind === 'tip' && on !== undefined && c.d ? [{ on, d: c.d, depth: c.depth, back: !!c.back }] : []; });
  return { size: input.rows[row]!.size, loops, mills: works.mills ?? [], tips };
}
export function needsOf(input: RouteInput, parts: ReadonlyMap<number, RoutePart | null>): Needs {
  const out: Needs = { holes: [], pocket: false, lots: [], old: false, any: false };
  const seen: { d: number; through: boolean; count: number }[] = [];
  for (const b of input.boards) {
    const flat = b.cut.filter(({ row, over }) => { const p = parts.get(row); return !p || hasDown(p, over); });
    if (!b.seats.length && !flat.length) continue;
    out.any = true;
    if (!out.lots.some((x) => x.key === b.key)) out.lots.push({ key: b.key, what: b.what, thick: b.thick });
    for (const [k, { row, over }] of [...b.seats, ...flat].entries()) {
      const p = parts.get(row);
      if (!p) { out.old = true; continue; }
      // 이미 자른 부품은 아래를 보던 면의 것만 남았다
      const left = k >= b.seats.length;
      for (const m of p.mills) {
        if (left && (m.kind === 'hole' || !!m.back === over)) continue;
        if (m.d !== undefined && !m.isles) seen.push({ d: m.d, through: m.kind === 'hole', count: 1 }); else if (m.kind === 'pocket') out.pocket = true;
      }
      for (const t of p.tips) if (!left || t.back !== over) seen.push({ d: t.d, through: false, count: 1 });
    }
  }
  for (const x of seen.sort((a, b) => +a.through - +b.through || a.d - b.d)) { const last = out.holes.at(-1); if (last && last.through === x.through && x.d - last.d < 0.05) last.count++; else out.holes.push({ ...x }); }
  return out;
}

export const TOOL_FIELDS = ['d', 'flute', 'rpm', 'feed', 'plunge', 'step', 'tip'] as const;
export type ToolField = (typeof TOOL_FIELDS)[number];
/** 비었거나 맞지 않는 것 */
export type Lack =
  | { why: 'tools' | 'cut' | 'pocket' | 'aside' | 'half' | 'through' | 'safe' | 'hold' | 'thin' | 'old' | 'nothing' }
  | { why: 'hole'; d: number; through: boolean }
  | { why: 'blank'; no: N; fields: ToolField[] }
  | { why: 'twice'; no: number }
  | { why: 'thick'; what: Mixed }
  | { why: 'far'; what: Mixed; real: number; drawn: number };
/** 잰 두께가 그린 것과 이만큼 넘게 다르면 다른 판으로 본다(mm) */
export const FAR = 2;
/** 그 공구에 넣을 칸: 드릴은 내려가기만 하고, 끝밀은 끝이 평평하다 */
export const fieldsOf = (kind: BookTool['kind']): ToolField[] => TOOL_FIELDS.filter((f) => f !== (kind === 'drill' ? 'feed' : 'tip'));
const blanks = (t: BookTool): ToolField[] => fieldsOf(t.kind).filter((f) => t[f] === null);
/** 넣은 것이 다 있으면 규칙과 공구를, 아니면 모자란 것을. real: 묶음마다 잰 두께 */
export function askOf(book: RouteBook, needs: Needs, real: ReadonlyMap<string, number>, unit: 'mm' | 'in'): { lacks: Lack[]; tools: RouteTool[]; rules(key: string): RouteRules; style: GcodeStyle } {
  const lacks: Lack[] = [];
  if (!needs.any) lacks.push({ why: 'nothing' });
  if (needs.old) lacks.push({ why: 'old' });
  if (!book.tools.length) lacks.push({ why: 'tools' });
  const at = (no: N): number | null => { const i = no === null ? -1 : book.tools.findIndex((t) => t.no === no); return i < 0 ? null : i; };
  const mill = (no: N): number | null => { const i = at(no); return i !== null && book.tools[i]!.kind === 'mill' ? i : null; };
  const [cut, pocket] = [mill(book.cut), mill(book.pocket)];
  const holes = needs.holes.map((x) => ({ ...x, no: holePick(book, x.d, x.through) }));
  const used = new Set([cut, ...(needs.pocket ? [pocket] : []), ...holes.map((x) => at(x.no))].filter((i) => i !== null));
  for (const i of used) { const t = book.tools[i]!; const fields = blanks(t); if (fields.length) lacks.push({ why: 'blank', no: t.no, fields }); if (t.no !== null && book.tools.findIndex((x) => x.no === t.no) !== book.tools.findLastIndex((x) => x.no === t.no) && !lacks.some((x) => x.why === 'twice' && x.no === t.no)) lacks.push({ why: 'twice', no: t.no }); }
  if (book.tools.length) {
    for (const x of holes) if (x.no === null || (x.no !== 0 && at(x.no) === null)) lacks.push({ why: 'hole', d: x.d, through: x.through });
    if (needs.pocket && pocket === null) lacks.push({ why: 'pocket' });
    if (cut === null) lacks.push({ why: 'cut' });
  }
  /** 옆으로 넓혀 가며 파는 공구들 */
  const wide = [...(needs.pocket && pocket !== null ? [pocket] : []), ...holes.flatMap((x) => { const i = at(x.no); return i !== null && !x.through && book.tools[i]!.kind === 'mill' && (book.tools[i]!.d ?? 0) < x.d - 0.1 ? [i] : []; })];
  if (wide.length) { if (book.aside === null) lacks.push({ why: 'aside' }); else if (wide.some((i) => book.tools[i]!.d !== null && book.aside! > book.tools[i]!.d! / 2 + 1e-6)) lacks.push({ why: 'half' }); }
  if (book.through === null) lacks.push({ why: 'through' });
  if (book.safe === null) lacks.push({ why: 'safe' });
  if (book.hold === 'tabs' ? book.count === null || book.width === null || book.thick === null : book.hold === 'skin' && book.skin === null) lacks.push({ why: 'hold' });
  for (const { key, what, thick } of needs.lots) {
    const T = real.get(key);
    if (T === undefined) lacks.push({ why: 'thick', what });
    else if (Math.abs(T - thick) > FAR) lacks.push({ why: 'far', what, real: T, drawn: thick });
    else if ((book.hold === 'tabs' && (book.thick ?? 0) >= T - 0.5) || (book.hold === 'skin' && (book.skin ?? 0) >= T - 0.5)) { if (!lacks.some((x) => x.why === 'thin')) lacks.push({ why: 'thin' }); }
  }
  const tools = book.tools.map((t): RouteTool => ({ kind: t.kind, no: t.no ?? 0, d: t.d ?? 0, flute: t.flute ?? 0, rpm: t.rpm ?? 0, feed: t.feed ?? 1, plunge: t.plunge ?? 1, step: t.step ?? 1, tip: t.kind === 'drill' ? (t.tip ?? 0) : 0, ...(t.kind === 'mill' && t.ramp ? { ramp: t.ramp } : {}) }));
  return {
    lacks, tools,
    rules: (key) => ({
      thick: real.get(key) ?? 0, through: book.through ?? 0, hole: (d, through) => { const no = holePick(book, d, through); return no === 0 ? 'none' : at(no); }, pocket, cut, aside: book.aside ?? 0,
      hold: book.hold, tabs: { count: book.count ?? 0, width: book.width ?? 0, thick: book.thick ?? 0, under: book.under }, skin: book.skin ?? 0, corner: book.sharp, climb: book.climb,
    }),
    style: { unit: book.unit ?? unit, corner: book.corner, axis: book.axis, zero: book.zero, safe: book.safe ?? 0, change: book.change, note: book.note, percent: book.percent, arcs: book.arcs },
  };
}

/** 이 프로그램이 그 줄에서 하지 않는 것. face: 뒤집어 놓고 파는 것이면 이미 다른 프로그램이 한 것은 세지 않는다 */
function undoneOf(r: PlateRow, w: RouteWorks, part: RoutePart, over: boolean, none: (d: number, through: boolean) => boolean, flipped: boolean): Undone {
  const out: Undone = {};
  const put = (k: keyof Undone, n: number): void => { if (n) out[k] = (out[k] ?? 0) + n; };
  const round = [...part.mills.flatMap((m) => (m.d !== undefined && !m.isles ? [{ d: m.d, through: m.kind === 'hole', up: m.kind === 'hole' || !!m.back === over }] : [])), ...part.tips.map((t) => ({ d: t.d, through: false, up: t.back === over }))];
  put('skip', round.filter((x) => x.up && !(flipped && x.through) && none(x.d, x.through)).length);
  if (flipped) return out;
  put('bore', w.bores?.length ?? 0);
  put('slot', w.slots?.length ?? 0);
  put('side', w.side && !w.hidden ? 1 : 0);
  put('sink', (w.carves ?? []).filter((c) => c.kind === 'sink').length);
  put('groove', (w.carves ?? []).filter((c) => c.kind === 'groove').length);
  put('slope', w.slope ? 1 : 0);
  put('tilt', w.tilt ? 1 : 0);
  put('cavity', w.cavity ? 1 : 0);
  const left = untold({ holes: r.holes, depths: r.depths, mills: w.mills, carves: w.carves });
  // 끝이 뾰족한 구멍의 깊이는 carves에 있다
  const told = (w.carves ?? []).flatMap((c) => (c.kind === 'tip' ? [c.depth, c.tip ?? c.depth] : []));
  put('unread', Math.max(0, left.holes) + left.depths.filter((v) => !told.some((d) => Math.abs(d - v) < 0.06)).length);
  put('down', part.mills.filter((m) => m.kind === 'pocket' && !!m.back !== over).length + part.tips.filter((t) => t.back !== over).length);
  return out;
}

/** 원판마다의 프로그램과, 뒤집어 놓고 팔 부품의 것 */
export function* programsOf(input: RouteInput, parts: ReadonlyMap<number, RoutePart | null>, ask: ReturnType<typeof askOf>, words: { head(b: RouteBoard, flip: Program['flip']): readonly string[]; part(row: number): string }): Generator<void, Program[]> {
  const out: Program[] = [];
  const rows = [...new Set(input.boards.flatMap((b) => [...b.seats, ...b.cut].map((s) => s.row)))];
  const at = new Map(rows.map((r, i) => [r, i]));
  const own = rows.map((r) => parts.get(r)!);
  const flips: (Program['flip'] & { board: RouteBoard })[] = [];
  const make = function* (board: RouteBoard, seats: readonly RouteSeat[], size: readonly [number, number], flip?: Program['flip']): Generator<void, void> {
    const rules = ask.rules(board.key);
    const got = yield* routeSteps(own, seats, rules, ask.tools, flip ? 'face' : undefined);
    const nos = seats.map((s) => rows[s.part]!);
    const code = got.stops.length ? null : gcodeOf({ board: [size[0], size[1], rules.thick], ops: got.ops, tools: ask.tools, style: ask.style, head: words.head(board, flip), part: (i) => words.part(nos[i]!) });
    const undone = new Map<number, Undone>();
    for (const s of seats) { const row = rows[s.part]!; if (undone.has(row)) continue; const x = undoneOf(input.rows[row]!, input.works(row)!, own[s.part]!, s.over, (d, through) => rules.hole(d, through) === 'none', !!flip); if (Object.keys(x).length) undone.set(row, x); }
    out.push({ board, ...(flip ? { flip } : {}), size, seats: nos, got, code, undone });
  };
  for (const board of input.boards) {
    const placed = (l: RouteBoard['cut']): RouteSeat[] => l.map(({ row, ...s }) => ({ ...s, part: at.get(row)! }));
    const seats = placed(board.seats);
    if (seats.length) yield* make(board, seats, board.size);
    // 같은 번호의 부품을 여러 장에서 뒤집어 파도 프로그램은 하나다(두께를 잰 묶음이 같으면)
    for (const f of flipsOf(own, [...seats, ...placed(board.cut)])) { const row = rows[f.part]!; const had = flips.find((x) => x.row === row && x.over === f.over && x.board.key === board.key); if (had) had.count += f.seats.length; else flips.push({ row, over: f.over, count: f.seats.length, board }); }
    yield;
  }
  for (const { board, ...flip } of flips) {
    const [l, w] = input.rows[flip.row]!.size;
    yield* make(board, [{ part: at.get(flip.row)!, x: 0, y: 0, turned: false, over: flip.over, half: false }], [l, w], flip);
  }
  return out;
}
