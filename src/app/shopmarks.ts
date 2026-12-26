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
 * - 일의 양: 표시한 수와 그 번호의 부품 수에 비례한다
 */
import type { Laid } from './laid';
import type { LoadRec } from './loads';

/** 1 잘랐음, 2 가공함, 3 조립함 */
export type Stage = 1 | 2 | 3;
export const STAGES: readonly Stage[] = [1, 2, 3];
/** 누른 단계들(비트 0부터). 0이면 표시하지 않음 */
export type Mask = number;
const bit = (s: Stage): Mask => 1 << (s - 1);
/** 그 단계까지 했는가 */
export const did = (m: Mask, s: Stage): boolean => m >= bit(s);
export const marked = (m: Mask, s: Stage): Mask => m | bit(s);
export const cleared = (m: Mask, s: Stage): Mask => m & (bit(s) - 1);
/** 가장 뒤의 단계(없으면 0) */
export const levelOf = (m: Mask): 0 | Stage => (m & 4 ? 3 : m & 2 ? 2 : m & 1 ? 1 : 0);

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
    let left = [...all].sort((a, b) => b.mask - a.mask);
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
    left = give(() => '-', () => '-', (x) => (did(x.mask, 3) ? 3 : x.mask));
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
const WHYS: readonly LostMark['why'][] = ['gone', 'fewer', 'apart'];
export const packDone = ({ list, lost, seen, from, plan }: KeptDone): Record<string, unknown> => ({
  l: list.map((x) => [x.no, x.mask, x.at, x.path, x.own, x.unit]),
  ...(lost?.length ? { x: lost.map((x) => [x.no, WHYS.indexOf(x.why), x.size, x.n]) } : {}),
  ...(seen ? { s: true } : {}),
  ...(from ? { f: true } : {}),
  ...(plan ? { p: plan } : {}),
});
/** 읽은 값은 하나씩 확인하고, 읽지 못한 표시는 버린다 */
export function readDone(v: unknown): KeptDone | null {
  const e = (typeof v === 'object' && v ? v : {}) as Record<string, unknown>;
  if (!Array.isArray(e.l)) return null;
  const list = (e.l as unknown[]).flatMap((x): DonePiece[] => {
    const [no, mask, at, path, own, unit] = Array.isArray(x) ? (x as unknown[]) : [];
    return whole(no) && no > 0 && whole(mask, 7) && mask > 0 && typeof at === 'string' && at.length < 60 && isMark(path) && isMark(own) && whole(unit) ? [{ no, mask, at, path, own, unit }] : [];
  });
  const nums = (a: unknown, n: number): a is number[] => Array.isArray(a) && a.length === n && a.every((x) => typeof x === 'number' && Number.isFinite(x) && x >= 0);
  const lost = (Array.isArray(e.x) ? (e.x as unknown[]) : []).flatMap((x): LostMark[] => {
    const [no, why, size, n] = Array.isArray(x) ? (x as unknown[]) : [];
    return whole(no) && whole(why, 2) && (nums(size, 3) || nums(size, 0)) && nums(n, 3) && n.every((c) => whole(c)) ? [{ no, why: WHYS[why]!, size, n: n as unknown as LostMark['n'] }] : [];
  });
  return { list, ...(lost.length ? { lost } : {}), ...(e.s === true ? { seen: true as const } : {}), ...(e.f === true ? { from: true as const } : {}), ...(isMark(e.p) && e.p ? { plan: e.p } : {}) };
}
