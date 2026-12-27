/**
 * 601차: 작업장에서 부품마다 한 표시의 셈(DOM 없음) — 잘랐음 · 가공함 · 조립함. 화면은 shopview.ts, 적고 읽는 것은 keep.ts, 고친 파일로 잇는 것을 부르는 곳은 furnview.ts다.
 *
 * - 표시는 부품 하나마다다(줄과 그 줄의 몇째). 이름표의 「몇째/모두」, 원판 배치의 자리, 가구가 모두 같은 몇째를 쓰므로, 어디에서 표시해도 가구마다 · 원판마다 남은 수가 같은 표시에서 나온다
 * - 뒤의 단계를 표시한 부품은 앞의 단계도 한 것으로 본다: 조립한 부품은 이미 잘랐다. 한 것으로 본 단계는 따로 적지 않으므로, 잘못 누른 것을 다시 누르면 누르기 전으로 돌아간다
 * - 구멍도 홈도 엣지도 없는 부품은 가공할 것에 세지 않는다
 * - 이 파일에서는 자리(노드)로 알아본다. 다른 파일로는 번호로 잇는다: 그대로인 부품만 같은 번호다(partnos.ts). 같은 번호의 부품이 여럿이면 GUID의 길이 같은 것, 같은 가구의 것, 남은 것의 차례로 준다.
 *   같은 번호의 부품은 서로 바꿔도 같지만 조립한 것은 그 가구에 붙어 있으므로, 다른 가구의 것에 줄 때는 조립함을 풀고 그렇다고 말한다
 * - 이을 부품이 없는 표시는 푼 것으로 적어 둔다(번호, 크기, 개수). 이미 자른 판이 남는다는 뜻이라, 사람이 보았다고 할 때까지 보인다
 * - 602차: 자르기 시작한 원판의 배치도 표시와 함께 둔다(laid.ts). 고친 파일로는 표시를 먼저 잇고, 그 답(Carried)으로 배치의 자리를 잇는다
 * - 619차: 사람이 더한 단계(엣지 · 포장 등)는 4부터다. 앞뒤가 없고 저마다 따로지만, 하나라도 했으면 이미 잘랐다. 이름은 이 파일의 표시와 함께 둔다(extra)
 * - 619차: 표시하거나 푼 때를 부품과 단계마다 적는다(when). 두 기기에서 따로 표시한 것을 합칠 때 늦게 누른 쪽을 쓴다: 전에는 더 나아간 쪽을 써서, 한쪽에서 잘못 눌러 푼 것이 되살아났다. 때를 적기 전의 표시는 가장 오래된 것으로 본다
 * - 일의 양: 표시한 수와 그 번호의 부품 수에 비례한다
 */
import type { Laid } from './laid';
import type { LoadRec } from './loads';

/** 1 잘랐음, 2 가공함, 3 조립함. 619차: 4부터는 사람이 더한 단계 */
export type Stage = 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8;
export const STAGES = [1, 2, 3] as const;
/** 더할 수 있는 단계들 */
export const EXTRAS = [4, 5, 6, 7, 8] as const;
export interface ExtraStage {
  id: (typeof EXTRAS)[number];
  name: string;
  /** 엣지를 고른 부품만 센다 */
  edge?: true;
}
/** 누른 단계들(비트 0부터). 0이면 표시하지 않음 */
export type Mask = number;
const bit = (s: Stage): Mask => 1 << (s - 1);
/** 그 단계까지 했는가 */
export const did = (m: Mask, s: Stage): boolean => (s === 1 ? m > 0 : s > 3 ? !!(m & bit(s)) : (m & 7) >= bit(s));
export const marked = (m: Mask, s: Stage): Mask => m | bit(s);
/** 자른 것을 풀면 모두 풀린다. 더한 단계는 그것만 */
export const cleared = (m: Mask, s: Stage): Mask => (s === 1 ? 0 : s > 3 ? m & ~bit(s) : (m & (bit(s) - 1)) | (m & ~7));
/** 세 단계 가운데 가장 뒤의 것(없으면 0) */
export const levelOf = (m: Mask): 0 | 1 | 2 | 3 => (m & 4 ? 3 : m & 2 ? 2 : m ? 1 : 0);
/** 부품 한 장(이 파일에서의 자리와 GUID의 길의 지문)의 단계마다 마지막으로 누른 때(초). 표시한 것은 +, 푼 것은 −, 모르면 0 */
export interface Timed {
  at: string;
  path: string;
  t: readonly number[];
}

/** 부품 하나를 알아보는 것. at: 이 파일에서의 자리, path: 맨 위부터의 GUID의 지문, own: 그것의 GUID의 지문(없으면 빈 글) */
export interface PieceId {
  at: string;
  path: string;
  own: string;
}
export interface DonePiece extends PieceId {
  no: number;
  mask: Mask;
  /** 가구의 번호(들지 않았으면 0). 앞 판에서 이을 때만 −1: 어느 가구인지 모른다 */
  unit: number;
}
/** 앞 판에서 표시했지만 이 판에서 푼 것. gone: 그런 부품이 없다, fewer: 개수가 줄었다, apart: 같은 가구의 것으로 이어지지 않아 조립함만 풀었다 */
export interface LostMark {
  no: number;
  why: 'gone' | 'fewer' | 'apart';
  /** 길이 · 폭 · 두께(mm) */
  size: readonly number[];
  /** 단계마다의 개수(가장 뒤의 것으로) */
  n: readonly [cut: number, worked: number, built: number];
}
export interface KeptDone {
  list: readonly DonePiece[];
  lost?: readonly LostMark[];
  /** 푼 것을 보았다 */
  seen?: true;
  /** 앞 판의 표시를 이은 것이다: 새로 자를 것을 셀 때 잘랐다고 표시한 것만 자른 것으로 본다 */
  from?: true;
  /** 표시할 때 본 원판 배치의 지문 */
  plan?: string;
  /** 602차: 자르기 시작한 원판과 원재의 배치 */
  laid?: Laid;
  /** 606차: 이름표를 뽑거나 실은 묶음들(loads.ts) */
  load?: LoadRec;
  /** 608차: 현장에 설치한 것들(installs.ts) */
  put?: LoadRec;
  /** 619차: 사람이 더한 단계들과, 누른 때 */
  extra?: readonly ExtraStage[];
  when?: readonly Timed[];
  /** 621차: 다시 만든 것들(remakejob.ts). 622차: 뺀 기록이 무엇이고 언제 뺐는지도 둔다 — 전에는 두 기기의 것을 합치면 한쪽에서 뺀 기록이 되살아났다 */
  redo?: readonly Redo[];
  unredo?: readonly Unredo[];
}
/** 622차: 뺀 기록. 앞의 셋은 기록의 것이고(redoKey), off는 뺀 때(초) */
export type Unredo = Pick<Redo, 't' | 'no' | 'nth'> & { off: number };
/** 621차: 한 장을 다시 만든 기록. 이름은 적지 않는다 */
export interface Redo {
  /** 이 파일에서의 자리(고친 파일로 이은 것은 비었다)와 GUID의 길의 지문 */
  at: string;
  path: string;
  /** 그때의 번호와 몇째(1부터) */
  no: number;
  nth: number;
  /** 까닭(remakejob.ts REASONS의 차례)과 날(「2026-12-27」), 누른 때(초) */
  why: number;
  day: string;
  t: number;
  /** 켠 장의 번호와, 온 데(remakejob.ts FROMS의 차례) */
  sheet: number;
  from: number;
  /** 다시 산 철물: 종류의 지문과 수 */
  goods?: readonly (readonly [key: string, n: number])[];
  /** 622차: 뺐다가 되돌린 때(초) */
  back?: number;
}
type Redone = Pick<KeptDone, 'redo' | 'unredo'>;
const redoKey = (x: Pick<Redo, 't' | 'no' | 'nth'>): string => `${x.t} ${x.no} ${x.nth}`;
/** 그 기록을 마지막으로 적거나 되돌린 때 */
const keptAt = (x: Redo): number => Math.max(x.t, x.back ?? 0);
const packed = (redo: readonly Redo[], unredo: readonly Unredo[]): Redone => ({ ...(redo.length ? { redo: [...redo].sort((p, q) => p.t - q.t) } : {}), ...(unredo.length ? { unredo } : {}) });
/** 두 기기의 기록을 모은다. 같은 것은 한 번만. 622차: 한쪽에서 뺀 것은 다른 쪽에서 그 뒤에 되돌리지 않았으면 빠진다. 같은 때면 뺀 것이 뒤다 */
export function mergeRedo(...sides: readonly Redone[]): Redone {
  const [live, off] = [new Map<string, Redo>(), new Map<string, Unredo>()];
  for (const { redo = [], unredo = [] } of sides) {
    for (const x of redo) { const had = live.get(redoKey(x)); if (!had) live.set(redoKey(x), x); else if (keptAt(x) > keptAt(had)) live.set(redoKey(x), { ...had, back: x.back! }); }
    for (const x of unredo) if (!(off.get(redoKey(x))!?.off >= x.off)) off.set(redoKey(x), x);
  }
  for (const [key, { off: at }] of off) { const x = live.get(key); if (x && keptAt(x) > at) off.delete(key); else live.delete(key); }
  return packed([...live.values()], [...off.values()]);
}
/** 622차: 누르거나 되돌려 달라진 기록에 때를 적는다. was: 누르기 전, now: 누른 뒤의 기록(뺀 것의 때는 보지 않는다) */
export function settledRedo(was: Redone, now: Redone, at: number): Redone {
  const off = new Map([...(was.unredo ?? []), ...(now.unredo ?? [])].map((x) => [redoKey(x), x] as const));
  const redo = (now.redo ?? []).map((x) => { const gone = off.get(redoKey(x)); if (!gone) return x; off.delete(redoKey(x)); return keptAt(x) > gone.off ? x : { ...x, back: Math.max(at, gone.off + 1) }; });
  const own = new Set(redo.map(redoKey));
  for (const x of was.redo ?? []) if (!own.has(redoKey(x))) { const { t, no, nth } = x; off.set(redoKey(x), { t, no, nth, off: Math.max(at, keptAt(x)) }); }
  return packed(redo, [...off.values()]);
}
/** 지금 목록 */
export interface Pieces {
  /** 줄마다의 번호와 개수 */
  rows: readonly { no: number; count: number }[];
  id(row: number, nth: number): PieceId;
  unit(row: number, nth: number): number;
}
export const keyOf = (row: number, nth: number): string => `${row} ${nth}`;
/** 부품마다의 표시(표시한 것만)와, 지금 목록에 없는 부품의 것(숨겼거나 고른 것만 찾았다) */
export interface Marks {
  of: Map<string, Mask>;
  rest: DonePiece[];
}

/** 같은 파일에서: 자리로. 숨긴 채 고친 파일로 이은 것은 자리를 모르므로 번호와 GUID의 길로 */
export function readMarks({ list }: Pick<KeptDone, 'list'>, now: Pieces): Marks {
  const out: Marks = { of: new Map(), rest: [] };
  if (!list.length) return out;
  const at = new Map<string, string>();
  const paths = new Map<string, string[]>();
  const loose = new Set(list.flatMap((x) => (x.at || !x.path ? [] : [`${x.no} ${x.path}`])));
  now.rows.forEach(({ no, count }, row) => {
    for (let k = 0; k < count; k++) {
      const id = now.id(row, k);
      at.set(id.at, keyOf(row, k));
      const path = `${no} ${id.path}`;
      if (loose.has(path)) paths.set(path, [...(paths.get(path) ?? []), keyOf(row, k)]);
    }
  });
  for (const x of list) {
    let key = x.at ? at.get(x.at) : undefined;
    if (!x.at) key = paths.get(`${x.no} ${x.path}`)?.find((k) => !out.of.has(k));
    if (key === undefined) out.rest.push(x);
    else out.of.set(key, x.mask);
  }
  return out;
}
/** 적을 것. 번호의 차례 */
export function writeMarks({ of, rest }: Marks, now: Pieces): DonePiece[] {
  const out = [...rest];
  for (const [key, mask] of of) {
    const [row, nth] = key.split(' ').map(Number) as [number, number];
    if (mask) out.push({ no: now.rows[row]!.no, mask, ...now.id(row, nth), unit: now.unit(row, nth) });
  }
  return out.sort((a, b) => a.no - b.no);
}

/** 번호마다 자른 개수: 표시한 것과, 앞에서 이미 푼 것(자른 판은 남아 있다) */
export function cutCounts({ list, lost = [] }: KeptDone): Map<number, number> {
  const out = new Map<number, number>();
  const add = (no: number, n: number): void => {
    out.set(no, (out.get(no) ?? 0) + n);
  };
  for (const x of list) if (x.mask) add(x.no, 1);
  for (const x of lost) if (x.why !== 'apart') add(x.no, x.n[0] + x.n[1] + x.n[2]);
  return out;
}

/** 이은 것. to: 앞의 표시마다 지금의 부품(keyOf), hid: 숨겨서 목록에 없는 부품의 것 */
export interface Carried {
  marks: Marks;
  lost: LostMark[];
  to: ReadonlyMap<DonePiece, string>;
  hid: ReadonlySet<DonePiece>;
}
/** 앞 판의 표시를 지금 목록에. from: 지금 줄마다 앞 판의 번호(그대로인 부품이 없으면 0), sizes: 앞 판의 번호마다의 크기, unseen: 그것이 지금 파일에 있지만 숨겨서 목록에 없는가 */
export function carryMarks(was: KeptDone, from: readonly number[], sizes: ReadonlyMap<number, readonly number[]>, now: Pieces, unseen: (x: PieceId) => boolean): Carried {
  const [to, hid] = [new Map<DonePiece, string>(), new Set<DonePiece>()];
  const marks: Marks = { of: new Map(), rest: [] };
  const lost: LostMark[] = [];
  const rowOf = new Map(from.flatMap((no, row) => (no ? [[no, row] as const] : [])));
  const by = new Map<number, DonePiece[]>();
  const put = (x: DonePiece): void => {
    const l = by.get(x.no);
    if (l) l.push(x);
    else by.set(x.no, [x]);
  };
  for (const x of was.list) if (x.mask) put(x);
  const add = (no: number, why: LostMark['why'], size: readonly number[], n: LostMark['n']): void => {
    const had = lost.findIndex((x) => x.no === no && x.why === why);
    if (had < 0) lost.push({ no, why, size, n });
    else lost[had] = { ...lost[had]!, n: [n[0] + lost[had]!.n[0], n[1] + lost[had]!.n[1], n[2] + lost[had]!.n[2]] };
  };
  const lose = (no: number, why: LostMark['why'], l: readonly DonePiece[]): void => {
    if (!l.length) return;
    const n: [number, number, number] = [0, 0, 0];
    for (const x of l) n[levelOf(x.mask) - 1]!++;
    add(no, why, sizes.get(no) ?? [], n);
  };
  for (const { no, why, size, n } of was.lost ?? []) {
    // 앞에서 이미 푼 것: 그 부품이 있으면 자른 판을 다시 쓴다. 전에는 개수만 줄었어도 이제 없으면 없는 것이다
    if (why === 'apart') continue;
    if (rowOf.has(no)) n.forEach((c, k) => { for (let i = 0; i < c; i++) put({ no, mask: k ? 3 : 1, at: '', path: '', own: '', unit: -1 }); });
    else add(no, 'gone', size, n);
  }
  for (const [no, all] of by) {
    const row = rowOf.get(no);
    let left = [...all].sort((a, b) => levelOf(b.mask) - levelOf(a.mask) || b.mask - a.mask);
    if (row === undefined) {
      for (const x of left) if (unseen(x)) (hid.add(x), marks.rest.push({ ...x, at: '', unit: Math.max(0, x.unit) }));
      lose(no, 'gone', left.filter((x) => !unseen(x)));
      continue;
    }
    const { no: next, count } = now.rows[row]!;
    const free = new Set(Array.from({ length: count }, (_, k) => k));
    /** 열쇠가 같은 부품에. 주지 못한 것을 남긴다 */
    const give = (mine: (x: DonePiece) => string, own: (nth: number) => string, mask: (x: DonePiece) => Mask = (x) => x.mask): DonePiece[] => {
      const at = new Map<string, number[]>();
      for (const k of free) {
        const key = own(k);
        const l = at.get(key);
        if (l) l.push(k);
        else if (key) at.set(key, [k]);
      }
      return left.filter((x) => {
        const key = mine(x);
        const k = key ? at.get(key)?.shift() : undefined;
        if (k === undefined) return true;
        free.delete(k);
        marks.of.set(keyOf(row, k), mask(x));
        to.set(x, keyOf(row, k));
        return false;
      });
    };
    left = give((x) => x.path, (k) => now.id(row, k).path);
    left = left.filter((x) => {
      if (!unseen(x)) return true;
      marks.rest.push({ ...x, no: next, at: '', unit: Math.max(0, x.unit) });
      hid.add(x);
      return false;
    });
    left = give((x) => (x.unit < 0 ? '' : `${x.unit}`), (k) => `${now.unit(row, k)}`);
    // 같은 번호의 남은 부품에: 자른 판은 그대로 쓰지만 조립함은 그 가구의 것이 아니다
    const moved = left;
    left = give(() => '-', () => '-', (x) => (did(x.mask, 3) ? (x.mask & ~7) | 3 : x.mask));
    const stay = new Set(left);
    lose(no, 'apart', moved.filter((x) => !stay.has(x) && did(x.mask, 3)));
    lose(no, 'fewer', left);
  }
  return { marks, lost: lost.sort((a, b) => a.no - b.no), to, hid };
}

/** 남은 수. of: 부품들, work: 가공할 것이 있는 줄인가 */
export interface Left {
  /** 단계마다 [남은 것, 모두] */
  n: readonly [readonly [left: number, all: number], readonly [left: number, all: number], readonly [left: number, all: number]];
}
/** 619차: 더한 단계 하나의 [남은 것, 모두]. edge: 엣지를 고른 줄인가 */
export function leftExtra(marks: ReadonlyMap<string, Mask>, of: Iterable<readonly [row: number, nth: number]>, x: ExtraStage, edge: (row: number) => boolean): [left: number, all: number] {
  const n: [number, number] = [0, 0];
  for (const [row, nth] of of) if (!x.edge || edge(row)) { n[1]++; if (!did(marks.get(keyOf(row, nth)) ?? 0, x.id)) n[0]++; }
  return n;
}
export function leftOf(marks: ReadonlyMap<string, Mask>, of: Iterable<readonly [row: number, nth: number]>, work: (row: number) => boolean): Left['n'] {
  const n: [[number, number], [number, number], [number, number]] = [[0, 0], [0, 0], [0, 0]];
  for (const [row, nth] of of) {
    const m = marks.get(keyOf(row, nth)) ?? 0;
    for (const s of STAGES) {
      if (s === 2 && !work(row)) continue;
      n[s - 1]![1]++;
      if (!did(m, s)) n[s - 1]![0]++;
    }
  }
  return n;
}
/** 같은 부품 가운데 다음에 표시할 것(by > 0)이나 풀 것. order: 고를 차례(원판의 차례 등). 표시할 때는 앞 단계까지 한 것부터, 풀 때는 뒤 단계를 하지 않은 것 가운데 마지막 것부터 */
export function nextOf(marks: ReadonlyMap<string, Mask>, row: number, order: readonly number[], stage: Stage, by: 1 | -1): number {
  let best = -1;
  let far = -1;
  order.forEach((nth) => {
    const m = marks.get(keyOf(row, nth)) ?? 0;
    if (did(m, stage) !== by < 0) return;
    const v = by > 0 ? levelOf(m) : 3 - levelOf(m);
    if (v > far || (by < 0 && v === far)) [best, far] = [nth, v];
  });
  return best;
}

// ───────────────────────── 적는 꼴 ─────────────────────────

const isMark = (v: unknown): v is string => typeof v === 'string' && /^(?:[0-9a-f]{8})?$/.test(v);
const whole = (v: unknown, most = 1e9): v is number => typeof v === 'number' && Number.isInteger(v) && v >= 0 && v <= most;
const MOST = 2 ** 8 - 1;
const WHYS: readonly LostMark['why'][] = ['gone', 'fewer', 'apart'];
export const packDone = ({ list, lost, seen, from, plan, extra, when, redo, unredo }: KeptDone): Record<string, unknown> => ({
  l: list.map((x) => [x.no, x.mask, x.at, x.path, x.own, x.unit]),
  ...(lost?.length ? { x: lost.map((x) => [x.no, WHYS.indexOf(x.why), x.size, x.n]) } : {}),
  ...(seen ? { s: true } : {}),
  ...(from ? { f: true } : {}),
  ...(plan ? { p: plan } : {}),
  ...(extra?.length ? { e: extra.map((x) => [x.id, x.name, ...(x.edge ? [1] : [])]) } : {}),
  ...(when?.length ? { t: when.map((x) => [x.at, x.path, ...x.t]) } : {}),
  ...(redo?.length ? { r: redo.map((x) => [x.at, x.path, x.no, x.nth, x.why, x.day, x.t, x.sheet, x.from, x.goods ?? [], ...(x.back ? [x.back] : [])]) } : {}),
  ...(unredo?.length ? { u: unredo.map((x) => [x.t, x.no, x.nth, x.off]) } : {}),
});
/** 읽은 값은 하나씩 확인하고, 읽지 못한 표시는 버린다 */
export function readDone(v: unknown): KeptDone | null {
  const e = (typeof v === 'object' && v ? v : {}) as Record<string, unknown>;
  if (!Array.isArray(e.l)) return null;
  const list = (e.l as unknown[]).flatMap((x): DonePiece[] => {
    const [no, mask, at, path, own, unit] = Array.isArray(x) ? (x as unknown[]) : [];
    return whole(no) && no > 0 && whole(mask, MOST) && mask > 0 && typeof at === 'string' && at.length < 60 && isMark(path) && isMark(own) && whole(unit) ? [{ no, mask, at, path, own, unit }] : [];
  });
  const nums = (a: unknown, n: number): a is number[] => Array.isArray(a) && a.length === n && a.every((x) => typeof x === 'number' && Number.isFinite(x) && x >= 0);
  const lost = (Array.isArray(e.x) ? (e.x as unknown[]) : []).flatMap((x): LostMark[] => {
    const [no, why, size, n] = Array.isArray(x) ? (x as unknown[]) : [];
    return whole(no) && whole(why, 2) && (nums(size, 3) || nums(size, 0)) && nums(n, 3) && n.every((c) => whole(c)) ? [{ no, why: WHYS[why]!, size, n: n as unknown as LostMark['n'] }] : [];
  });
  const extra = (Array.isArray(e.e) ? (e.e as unknown[]) : []).flatMap((x): ExtraStage[] => { const [id, name, edge] = Array.isArray(x) ? (x as unknown[]) : []; const own = EXTRAS.find((v) => v === id); return own && typeof name === 'string' && name.trim() && name.length <= STAGE_NAME ? [{ id: own, name, ...(edge === 1 ? { edge: true as const } : {}) }] : []; }).filter((x, k, l) => l.findIndex((y) => y.id === x.id) === k);
  const when = (Array.isArray(e.t) ? (e.t as unknown[]) : []).flatMap((x): Timed[] => { const [at, path, ...t] = Array.isArray(x) ? (x as unknown[]) : []; return typeof at === 'string' && at && at.length < 60 && isMark(path) && t.length <= 8 && t.every((v): v is number => typeof v === 'number' && Number.isInteger(v) && Math.abs(v) < 1e11) ? [{ at, path, t }] : []; });
  const redo = (Array.isArray(e.r) ? (e.r as unknown[]) : []).flatMap((x): Redo[] => {
    const [at, path, no, nth, why, day, t, sheet, from, goods, back] = Array.isArray(x) ? (x as unknown[]) : [];
    if (typeof at !== 'string' || at.length >= 60 || !isMark(path) || !whole(no) || !no || !whole(nth) || !nth || !whole(why, 3) || typeof day !== 'string' || !/^\d{4}-\d\d-\d\d$/.test(day) || !whole(t, 1e11) || !whole(sheet) || !whole(from, 4)) return [];
    const own = (Array.isArray(goods) ? (goods as unknown[]) : []).flatMap((y): [string, number][] => { const [key, n] = Array.isArray(y) ? (y as unknown[]) : []; return typeof key === 'string' && /^[\w.|-]{1,80}$/.test(key) && whole(n, 9999) && n > 0 ? [[key, n]] : []; });
    return [{ at, path, no, nth, why, day, t, sheet, from, ...(own.length ? { goods: own } : {}), ...(whole(back, 1e11) && back ? { back } : {}) }];
  });
  const unredo = (Array.isArray(e.u) ? (e.u as unknown[]) : []).flatMap((x): Unredo[] => { const [t, no, nth, off] = Array.isArray(x) ? (x as unknown[]) : []; return whole(t, 1e11) && whole(no) && no > 0 && whole(nth) && nth > 0 && whole(off, 1e11) ? [{ t, no, nth, off }] : []; });
  return { list, ...(redo.length ? { redo } : {}), ...(unredo.length ? { unredo } : {}), ...(extra.length ? { extra } : {}), ...(when.length ? { when } : {}), ...(lost.length ? { lost } : {}), ...(e.s === true ? { seen: true as const } : {}), ...(e.f === true ? { from: true as const } : {}), ...(isMark(e.p) && e.p ? { plan: e.p } : {}) };
}

/** 더한 단계의 이름의 가장 긴 길이 */
export const STAGE_NAME = 20;

// ───────────────────────── 619차: 누른 때와 합치기 ─────────────────────────

const ALL: readonly Stage[] = [...STAGES, ...EXTRAS];
/** 표시가 달라진 부품에 때를 적는다. was와 now: 자리(at) → 표시, off: 사람이 푼 단계. 뒤의 단계만 눌러 잘린 것으로 보던 부품은 표시만으로는 무엇을 푼 것인지 모른다: 「엣지」를 푼 것이면 저쪽에서 자른 것까지 풀지 않는다 */
export function stamped(when: readonly Timed[] | undefined, was: ReadonlyMap<string, Mask>, now: ReadonlyMap<string, Mask>, at: number, pathOf: (at: string) => string, off: Stage | null = null): Timed[] {
  const out = new Map<string, { path: string; t: number[] }>((when ?? []).map((x) => [x.at, { path: x.path, t: [...x.t] }]));
  for (const key of new Set([...was.keys(), ...now.keys()])) {
    const [a, b] = [was.get(key) ?? 0, now.get(key) ?? 0];
    if (a === b) continue;
    const { t } = out.get(key) ?? { t: [] as number[] };
    // 620차: 앞 단계를 푼 것은 뒤 단계까지 푼 것이다. 이 기기에서 하지 않은 단계에도 적어야, 앞 단계를 다시 누른 뒤에도 저쪽의 앞선 표시가 되살아나지 않는다
    const undone = off !== null && did(a, off) && !did(b, off);
    for (const s of ALL) {
      const on = !(a & bit(s)) && !!(b & bit(s));
      const gone = (!!(a & bit(s)) && !(b & bit(s))) || (undone && !(b & bit(s)) && (s === off || off === 1 || (s <= 3 && s > off!)));
      if (on || gone) { while (t.length < s) t.push(0); t[s - 1] = on ? at : 0 - at; }
    }
    out.set(key, { path: pathOf(key), t });
  }
  return [...out].map(([k, x]) => ({ at: k, ...x }));
}
/** 621차: 다시 만들 부품들의 모든 단계를 그때 푼 것으로 적는다. 표시하지 않은 단계에도 적어야, 앞의 판에 다른 기기에서 한 표시가 합칠 때 새 판에 붙지 않는다 */
export function voided(when: readonly Timed[] | undefined, ids: readonly Pick<PieceId, 'at' | 'path'>[], at: number): Timed[] {
  const own = new Set(ids.map((x) => x.at));
  return [...(when ?? []).filter((x) => !own.has(x.at)), ...ids.map(({ at: spot, path }): Timed => ({ at: spot, path, t: ALL.map(() => 0 - at) }))];
}
/** 합칠 한쪽 */
export interface MarkSide {
  of: ReadonlyMap<string, Mask>;
  when: ReadonlyMap<string, readonly number[]>;
}
/** 합친 것. more: 이 기기에 새로 더해진 부품의 수, less: 한쪽이 풀어서 풀린 것(그것을 한 쪽과 단계) */
export interface Merged {
  of: Map<string, Mask>;
  when: Map<string, number[]>;
  more: number;
  less: { at: string; mine: Mask; theirs: Mask; now: Mask }[];
}
/** 두 기기의 표시를 합친다: 단계마다 늦게 누른 쪽. 표시한 것과 푼 것이 같은 때면 표시한 것 */
export function mergeMarks(mine: MarkSide, theirs: MarkSide): Merged {
  const out: Merged = { of: new Map(), when: new Map(), more: 0, less: [] };
  for (const at of new Set([...mine.of.keys(), ...theirs.of.keys(), ...mine.when.keys(), ...theirs.when.keys()])) {
    const sides = [mine, theirs].map((x) => ({ m: x.of.get(at) ?? 0, t: x.when.get(at) ?? [] }));
    /** 단계마다 표시한 때와 푼 때(없으면 −1). 때를 모르는 표시는 0이다. 적힌 때와 표시가 어긋나면 표시를 믿는다 */
    const [on, off] = [ALL.map(() => -1), ALL.map(() => -1)];
    for (const { m, t } of sides) ALL.forEach((s, k) => {
      const v = Math.abs(t[k] ?? 0);
      if (m & bit(s)) on[k] = Math.max(on[k]!, v);
      // 620차: 「잘랐음」을 푼 뒤 더한 단계만 다시 눌렀으면 잘린 것으로 보이지만, 푼 것은 푼 것이다: 그 앞에 저쪽에서 한 단계까지 되살아났다
      else if (v && (t[k]! < 0 || !did(m, s))) off[k] = Math.max(off[k]!, v);
    });
    let now = 0;
    ALL.forEach((s, k) => {
      // 뒤에 앞 단계를 풀었으면 이 단계도 풀린 것이다. 더한 단계의 앞은 잘랐음뿐이다
      const last = ALL.slice(0, k + 1).reduce((v, q, i) => (q === s || q === 1 || (s <= 3 && q <= 3) ? Math.max(v, off[i]!) : v), -1);
      if (on[k]! >= 0 && on[k]! >= last) now |= bit(s);
    });
    const [a, b] = sides.map((x) => x.m) as [Mask, Mask];
    if (now) out.of.set(at, now);
    const t = ALL.map((s, k) => (now & bit(s) ? Math.max(0, on[k]!) : off[k]! > 0 ? 0 - off[k]! : 0));
    while (t.length && !t.at(-1)) t.pop();
    if (t.length) out.when.set(at, t);
    if (ALL.some((s) => did(now, s) && !did(a, s))) out.more++;
    if (ALL.some((s) => !did(now, s) && (did(a, s) || did(b, s)))) out.less.push({ at, mine: a, theirs: b, now });
  }
  return out;
}
/** 더한 단계들을 합친다: 이름이 같으면 같은 단계. to: 저쪽의 단계 → 이쪽의 단계(자리가 없으면 0) */
export function mergeExtras(mine: readonly ExtraStage[], theirs: readonly ExtraStage[]): { extra: ExtraStage[]; to: Map<number, number>; full: string[] } {
  const extra = [...mine];
  const [to, full] = [new Map<number, number>(), [] as string[]];
  for (const x of theirs) {
    const same = extra.find((y) => y.name.trim().toLowerCase() === x.name.trim().toLowerCase());
    const free = EXTRAS.find((id) => !extra.some((y) => y.id === id));
    if (same) to.set(x.id, same.id);
    else if (free) { extra.push({ ...x, id: free }); to.set(x.id, free); }
    else { full.push(x.name); to.set(x.id, 0); }
  }
  return { extra: extra.sort((a, b) => a.id - b.id), to, full };
}
/** 저쪽의 표시와 때를 이쪽의 단계로. 자리가 없는 단계만 한 것은 잘랐음으로 남는다 */
export const renamed = (m: Mask, to: ReadonlyMap<number, number>): Mask => { const low = m & 7; const high = EXTRAS.reduce((v, id) => { const own = m & bit(id) ? (to.get(id) ?? 0) : 0; return own ? v | bit(own as Stage) : v; }, 0); return low | high || (m ? 1 : 0); };
export const retimed = (t: readonly number[], to: ReadonlyMap<number, number>): number[] => { const out: number[] = Array.from(t.slice(0, 3)); while (out.length < 3) out.push(0); for (const id of EXTRAS) { const own = to.get(id) ?? 0; if (own && t[id - 1]) { while (out.length < own) out.push(0); out[own - 1] = t[id - 1]!; } } return out; };
