/**
 * 609차: 여러 현장의 부품을 모아 한 번에 재단하기의 셈(DOM 없음). 화면은 poolview.ts, 앉히는 셈은 convert/nest.ts poolSteps, 이 브라우저에 두는 것은 poolstore.ts다.
 * 전에는 파일 하나의 부품만 원판에 앉혔다. 작은 현장이 서넛이면 저마다 원판의 끝을 남겨 버렸다.
 *
 * - 현장(Job)은 그 파일에서 낸 부품 목록이다: 번호, 재단 크기, 재질, 윤곽, 엣지, 부품 하나하나의 자리. SKP를 다시 열지 않아도 앉히고 자르고 이름표를 뽑는다. 파일로 저장하면 「부품 목록 파일」이다
 * - 모은 것은 목록 하나로 짓는다(PoolList). 원판 배치와 굳은 원판, 이름표, 작업장 화면이 파일 하나일 때와 같은 셈을 쓴다. 번호는 현장의 차례 × SITE + 그 파일의 번호이고 「가-12」로 적는다(partno.ts).
 *   현장의 차례는 다시 쓰지 않는다: 뺀 현장의 글자를 새 현장에 주면 붙여 둔 이름표와 섞인다
 * - 재질: 이름과 두께(0.1 mm까지)가 같은 판만 저절로 함께 앉힌다. 이름이 다르거나 두께가 조금 다르거나 재질을 칠하지 않은 것은 묻고, 고른 것만 합친다
 * - 표시(잘랐음)와 굳은 원판은 모음의 것이다. 표시는 저마다의 파일의 것으로도 옮겨 적는다(backOf). 여러 벌이면 모든 벌을 자른 부품만 그 파일에서 자른 것이다
 * - 그 파일에서 이미 잘랐거나 자르기 시작한 원판에 든 부품은 앉히지 않는다(skip): 두 번 자르게 된다
 * - 현장을 빼거나 고친 파일로 바꿔도 이미 자른 원판은 그대로다(laid.ts dropped · carryLaid)
 * - 610차: 줄마다 가공 도면에 쓸 것(구멍과 홈의 자리, 재단한 판에서의 것)과 부품 하나의 가공, 현장마다 철물의 종류와 개수도 담는다. 그 파일을 열지 않아도 작업장 화면에 그 부품의 도면이 나오고, 엣지와 철물과 가공의 값도 현장마다 나눈다.
 *   앞(609차)에 모은 것에는 없으므로, 그런 현장은 그렇다고 말한다
 * - 611차: 각재도 모은다. 목록에서는 모든 판의 뒤에 온다(파일 하나일 때와 같다). 단면과 재질의 이름이 같은 것만 한 원재에서 자르고(barview.ts), 이름이 다르거나 칠하지 않은 각재는 현장마다 따로다. 앞에 모은 것에는 수만 있어 그렇다고 말한다
 * - 614차: 철물 구멍의 틀을 기억해 두었으면 줄마다 든 묶음(「경첩 A 2/3」과 빠진 자리)도 담는다. 모은 때의 답이라, 틀을 고쳤으면 그 파일을 다시 더한다
 * - 616차: 앞을 보는 판들의 자리(fronts)와 고른 무늬 묶음(groups)도 담는다. 모은 채 묶음을 고치고 새로 묶을 수 있고, 고친 것은 그 파일의 기억에도 적는다. 앞에 모은 것에는 없으므로 전처럼 그 파일에서 고친다
 * - 623차: 그 파일의 「칠하기」에서 고른 부품마다 한 번 칠할 넓이와 뒤집는지도 담는다(coat · flip). 모은 채 칠하는 시간과 도료를 셈한다. 고르지 않은 현장과 앞에 모은 것에는 없으므로 그렇다고 말한다
 * - 627차: 그 파일의 「서랍과 레일」에서 발주에 넣은 레일(rails)과, 그 파일에서 펴 본 「가구마다 확인」의 답(survey)도 담는다. 답은 모은 때의 것이고 갈래마다의 수뿐이다: 낱낱은 그 파일에서 본다
 * - 길이는 모두 mm이다. 윤곽은 그 파일의 단위로 두고, 목록을 지을 때 모음의 단위로 바꾼다(도면층 이름의 깊이까지)
 * - 일의 양: 부품의 수와 윤곽의 조각 수의 합
 */
import { type Found, type HoleSet, setsIn } from '../convert/holesets';
import { type FrontPiece, frontRect, type MatchAsk } from '../convert/match';
import { nestLots, type TurnPick } from '../convert/nest';
import { depthName } from '../convert/dxf';
import { carryLaid, cutKeys, dropped, isHeld, type Laid, type LaidSheet, packLaid, readLaid, type Spot, tidy } from './laid';
import type { Rip } from './drawview';
import type { PlateCut } from './edgeview';
import { isDay } from './leaddates';
import { fileText as F, joinMixed, type Mixed } from './filetext';
import type { KeptMatch } from './keep';
import type { Board, Boards, Odd } from './matchjob';
import { SITE, siteLetter } from './partno';
import type { SetsReport } from './setjob';
import { pack, read } from './setstore';
import { ALL, type Brief } from './surveyjob';
import type { PlateBarWork, PlateBore, PlateCarve, PlateList, PlateLoop, PlateMill, PlateMiters, PlateRim, PlateRow, PlateShape, PlateSlot } from './protocol';
import type { SideCuts } from '../convert/sidecuts';
import { longWork, WORK_KINDS, type WorkKind } from './costs';
import type { Unit } from './owners';
import { fileMark, type Sought, type Tagger } from './piecetag';
import { carryMarks, type DonePiece, type KeptDone, keyOf, levelOf, type Mask, mergeExtras, packDone, type PieceId, type Pieces, readDone, readMarks, type Redo, renamed, stamped, writeMarks } from './shopmarks';

/** 610차: 가공 도면(drawview.ts)에 쓸 것. 자리와 고리의 차례는 그 파일의 줄과 같다 */
export type JobDraw = Pick<PlateRow, 'works' | 'bores' | 'slots' | 'carves' | 'seats' | 'mills' | 'side' | 'hidden' | 'slope' | 'tilt' | 'cavity'> & {
  /** 거울 모양인 부품의 번호(그 파일의 것) */
  twin?: number;
  /** 재단한 판에서의 구멍과 홈(마감과 같으면 없다), 그 판의 왼쪽 아래와 고리들 */
  sides?: SideCuts;
  sawn?: PlateMill[];
  at?: [number, number];
  loops?: (PlateLoop | null)[];
  /** 614차: 든 철물 구멍의 묶음들 */
  kits?: JobKit[];
  /** 617차: 눕혀 켤 변들 */
  rips?: Rip[];
};
/** 614차: 철물 구멍의 묶음 하나(convert/holesets.ts Found에서 글에 쓰는 것). of: Job.kits의 몇째 틀인가(놓인 자리마다 달리 본 것이면 여럿) */
export type JobKit = Pick<Found, 'face' | 'spots' | 'edge'> & { of: number[]; mate?: true; flipped?: true };
/** 610차: 철물의 한 종류: 종류의 지문(goods.ts GoodKind.key), 이름, 크기(mm), 재질, 한 벌의 개수, 그 가운데 뒤집어 놓은 것 */
export interface JobGood {
  mark: string;
  name: string;
  size: number[];
  mats: string[];
  n: number;
  flip?: number;
}
/** 611차: 그 파일에서 고른 무늬를 이을 묶음. row: rows의 몇째 */
export type JobMatch = Pick<MatchAsk, 'name' | 'grain' | 'join' | 'pieces'>;
/** 616차: 앞을 보는 판 하나. id: 묶음에 적는 글(KeptMatch.ids), row · nth: rows의 몇째와 그 부품의 몇째, unit: 가구 번호(나누지 않았으면 0), lead: 문이나 서랍의 앞판, plane: 같은 면의 번호, 나머지는 앞에서 본 자리(convert/match.ts FrontPiece) */
export type JobFront = Pick<FrontPiece, 'row' | 'nth' | 'at' | 'way' | 'seen'> & { id: string; unit: number; plane: number; lead?: true };
/** 부품 하나: 그 파일에서의 자리와 든 가구. skip: 앉히지 않는다(1 그 파일에서 이미 잘랐다, 2 그 파일에서 자르기 시작한 원판에 들었다) */
export interface JobPiece extends PieceId {
  unit: number;
  skip?: 1 | 2;
  /** 623차: 한 번 칠할 넓이(mm²)와, 앞뒤를 모두 칠해 뒤집나 */
  coat?: number;
  flip?: true;
}
export interface JobRow {
  no: number;
  /** 611차: 각재와 그 비스듬한 두 끝 */
  bar?: true;
  miters?: PlateMiters;
  names: string[];
  who?: number[];
  /** 마감 크기 */
  size: [number, number, number];
  /** 재단 크기나, 셈하지 못한 까닭 */
  cut?: [number, number] | string;
  mats: string[];
  holes: number;
  depths: number[];
  /** 엣지로 고른 변만 */
  rims?: PlateRim[];
  /** 가공할 것이 있다 */
  work?: true;
  /** 그 파일에서 정해 둔 90° 돌리기 */
  turn?: TurnPick;
  /** 615차: 크기를 바꾸며 긴 쪽이 바뀌어 짧은 쪽이 결이다 */
  cross?: true;
  /** 마감 윤곽(이름표의 그림), 자르는 윤곽(마감과 같으면 없다), 고른 변(마감 윤곽 위 · 재단 윤곽 위). 그 파일의 단위 */
  shape: PlateLoop[];
  saw?: PlateLoop[];
  edge?: PlateLoop[];
  bold?: PlateLoop[];
  /** 610차: 없으면 앞에 모은 것이라 그리지 못한다 */
  draw?: JobDraw;
  /** 610차: 부품 하나의 가공: 갈래마다의 개수나 길이(mm) */
  sums?: [kind: WorkKind, n: number][];
  pieces: JobPiece[];
}
export interface Job {
  /** 현장의 차례(1부터). 다시 쓰지 않는다 */
  id: number;
  /** 파일의 내용의 지문. 구하지 못했으면 빈 글: 표시를 그 파일로 옮겨 적지 못한다 */
  key: string;
  file: string;
  /** 현장의 이름 */
  site: string;
  sets: number;
  rush?: true;
  /** 620차: 약속한 날과 재료가 들어오는 날(날의 번호 — leaddates.ts) */
  due?: number;
  ready?: number;
  unit: 'mm' | 'in';
  rows: JobRow[];
  /** 가구 번호와 이름 */
  units: [no: number, name: string][];
  /** 엣지의 도면층과 재질, 테이프의 두께(mm, 넣지 않았으면 0) */
  tapes: [layer: string, mat: string, thick: number][];
  /** 610차: 철물. 없으면 앞에 모은 것이거나 세지 못한 것이다 */
  goods?: JobGood[];
  /** 627차: 그리지 않아 살 레일: 이름, 닫은 길이(mm), 조의 수 */
  rails?: [name: string, long: number, sets: number][];
  /** 631차: 발주 목록에 넣은 벽 고정 */
  fixes?: [name: string, n: number][];
  /** 627차: 가구마다 확인한 답(surveyjob.ts Brief). 그 파일에서 펴 보지 않았으면 없다 */
  survey?: Brief[];
  /** 611차: 무늬를 이을 묶음들(그 파일에서 고친다) */
  match?: JobMatch[];
  /** 616차: 앞을 보는 판들과, 비스듬하거나 앞을 보지 않는 판(rows의 몇째 · 몇째 · 까닭), 고른 묶음들. fronts가 없으면 앞에 모은 것이라 match를 그대로 쓴다 */
  fronts?: JobFront[];
  odd?: [row: number, nth: number, why: Odd][];
  groups?: KeptMatch[];
  /** 614차: 줄에 든 묶음의 틀들(JobKit.of) */
  kits?: HoleSet[];
  /** 611차 전에 모아 담지 않은 각재의 수 */
  bars?: number;
  /** 그 파일의 기억(keep.ts packKept). 이 브라우저에서 지워졌거나 다른 기기에서 열었을 때 표시와 함께 되살린다 */
  rec?: unknown;
}
/** 묶음 하나를 가리키는 글: 현장의 차례와 묶음의 열쇠 */
export type LotId = string;
export interface Pool {
  jobs: Job[];
  /** 다음 현장의 차례 */
  next: number;
  /** 현장마다 되도록 이어서 */
  each?: true;
  /** 어느 묶음을 어느 묶음과 함께 앉히나. 빈 글은 따로 */
  same: Map<LotId, LotId>;
  done: KeptDone;
  /** 뺀 현장들(잘라 낸 자리와 재료비의 몫을 부르는 데 쓴다) */
  gone: [id: number, site: string][];
  letters: 'ko' | 'en';
  /** 610차: 장부(stock.ts)에 적는 이 모음의 이름 */
  title?: string;
  /** 620차: 공정 시간과 납기의 시작하는 날(없으면 오늘)과, 받은 차례대로 하는가(없으면 약속한 날이 급한 것부터) */
  lead?: { from?: number; queue?: true };
}
export const emptyPool = (letters: Pool['letters']): Pool => ({ jobs: [], next: 1, same: new Map(), done: { list: [] }, gone: [], letters });
export const jobNo = (id: number, no: number): number => id * SITE + no;
export const siteOf = (no: number): number => Math.floor(no / SITE);
/** 현장마다의 색(부품을 칠한 옅은 색). 가까운 차례끼리 멀게 */
const TINTS = ['#cfe3ff', '#ffe0b8', '#cdeccd', '#f6cfe0', '#ddd3f7', '#fff0a8', '#c5ecee', '#ecd6c3'];
export const tintOf = (id: number): string => TINTS[(id - 1) % TINTS.length]!;

// ───────────────────────── 재질 맞추기 ─────────────────────────

export interface JobLot {
  id: LotId;
  job: Job;
  key: string;
  thick: number;
  mats: string[];
  rows: number[];
  count: number;
}
export const lotsOf = (job: Job): JobLot[] => nestLots(job.rows).map(({ key, rows, thick, mats }) => ({ id: `${job.id}|${key}`, job, key, thick, mats, rows, count: rows.reduce((n, r) => n + job.rows[r]!.pieces.length, 0) * job.sets }));
/** 앞뒤 재질이 다른 판은 이름이 같은 판(두께만 조금 다른 것)하고만 합칠 수 있다: 이름이 다르면 어느 면이 어느 면인지 모른다 */
export const joinable = (a: Pick<JobLot, 'mats'>, b: Pick<JobLot, 'mats'>): boolean => (a.mats.length < 2 && b.mats.length < 2) || alike(a.mats, b.mats);
/** 앞뒤가 뒤바뀐 것까지 같은 이름들인가 */
const alike = (a: readonly string[], b: readonly string[]): boolean => a.length === b.length && a.every((x) => b.includes(x)) && b.every((x) => a.includes(x));
/** 묶음마다 어느 묶음의 판에 앉히나. 저절로 합치는 것은 이름이 있고 같은 것뿐이다 */
export function boardsOf(pool: Pick<Pool, 'jobs' | 'same'>, lots: readonly JobLot[] = pool.jobs.flatMap(lotsOf)): Map<LotId, JobLot> {
  const at = new Map(lots.map((x) => [x.id, x]));
  const out = new Map<LotId, JobLot>();
  const find = (x: JobLot, seen: ReadonlySet<LotId>): JobLot => {
    const to = pool.same.get(x.id);
    if (to === '') return x;
    const y = to === undefined ? undefined : at.get(to);
    if (y && !seen.has(y.id) && joinable(x, y)) return find(y, new Set([...seen, x.id]));
    // 같은 이름과 두께인 앞의 것
    if (!x.mats.length) return x;
    const first = lots.find((o) => o.mats.length && pool.same.get(o.id) !== '' && Math.abs(o.thick - x.thick) <= 0.1001 && alike(o.mats, x.mats));
    return !first || first === x || seen.has(first.id) ? x : find(first, new Set([...seen, x.id]));
  };
  for (const x of lots) out.set(x.id, find(x, new Set()));
  return out;
}
/** 같은 판인지 물을 것: 다른 현장에 두께가 비슷한(1 mm까지) 판이 있는데 이름이 다르거나 없거나, 두께가 조금 다른 것. with: 고를 수 있는 것들 */
export function asksOf(pool: Pick<Pool, 'jobs' | 'same'>): { lot: JobLot; to: JobLot; picks: JobLot[]; chosen: boolean }[] {
  const lots = pool.jobs.flatMap(lotsOf);
  const to = boardsOf(pool, lots);
  return lots.flatMap((lot, i) => {
    const picks = lots.slice(0, i).filter((o) => o.job !== lot.job && joinable(o, lot) && Math.abs(o.thick - lot.thick) <= 1.0001);
    const now = to.get(lot.id)!;
    return picks.length || pool.same.has(lot.id) || (now !== lot && now.job !== lot.job) ? [{ lot, to: now, picks: now !== lot && !picks.includes(now) ? [now, ...picks] : picks, chosen: pool.same.has(lot.id) }] : [];
  });
}

// ───────────────────────── 목록 하나로 ─────────────────────────

/** 도면층 이름의 깊이와 폭을 다른 단위로: POCKET_0.5 → POCKET_12.7. 각(A90)과 말(TIP)은 그대로 */
export const layerIn = (layer: string, k: number, unit: 'mm' | 'in'): string =>
  layer.split('_').map((s, i) => { const m = i ? /^([WR]?)(\d+(?:\.\d+)?)(X\d+)?$/.exec(s) : null; return m && !/^EDGE/.test(layer) ? `${m[1]}${depthName(Number(m[2]) * k, unit)}${m[3] ?? ''}` : s; }).join('_');
function loopsIn(l: readonly PlateLoop[], from: 'mm' | 'in', to: 'mm' | 'in'): PlateLoop[] {
  if (from === to) return [...l];
  const k = to === 'mm' ? 25.4 : 1 / 25.4;
  const at = (p: readonly [number, number]): [number, number] => [p[0] * k, p[1] * k];
  return l.map((x) => ({
    ...x,
    layer: layerIn(x.layer, k, to),
    ...(x.deep === undefined ? {} : { deep: x.deep * k }),
    ...(x.tall === undefined ? {} : { tall: x.tall * k }),
    ...(x.corner ? { corner: { ...x.corner, r: x.corner.r * k } } : {}),
    segs: x.segs.map((s) => (s.kind === 'line' ? { ...s, a: at(s.a), b: at(s.b) } : { ...s, c: at(s.c), r: s.r * k })),
  }));
}
/** 모은 목록의 줄 하나가 어느 현장의 어느 줄인가. own: 줄의 몇째마다 [그 파일의 몇째, 몇째 벌] */
export interface PoolRow {
  job: Job;
  row: number;
  own: (readonly [nth: number, copy: number])[];
}
export interface PoolList {
  list: PlateList;
  at: PoolRow[];
  /** 재단 크기의 줄들과 줄마다의 재단 크기 */
  sawn: PlateRow[];
  cuts: (PlateCut | null)[];
  shapes: PlateLoop[][];
  saws: PlateLoop[][];
  edges: PlateLoop[][];
  bolds: PlateLoop[][];
  chosen: Set<string>;
  /** 엣지의 도면층마다 재질과 테이프의 두께(mm) */
  tapes: [layer: string, mat: string, thick: number][];
  pieces: Pieces;
  /** 611차: 현장마다의 무늬 묶음. 벌마다 하나씩이다 */
  match: MatchAsk[];
  /** 현장들(모은 차례)과, 이름표에 적을 현장 · 가구 */
  units: Unit[];
  owner(row: number, nth: number): Unit | null;
  whose(row: number, nth: number): Unit | null;
}
export const pieceAt = (job: Pick<Job, 'id'>, copy: number, p: PieceId): PieceId => ({ at: `${job.id}.${copy}:${p.at}`, path: p.path && markOf(`${job.id}.${copy} ${p.path}`), own: p.own && markOf(`${job.id}.${copy} ${p.own}`) });
function markOf(s: string): string {
  let a = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) a = Math.imul(a ^ s.charCodeAt(i), 0x01000193);
  return (a >>> 0).toString(16).padStart(8, '0');
}
/** 619차: 모은 목록의 이름표의 QR. 글은 그 부품이 든 파일의 것이라, 모음에서 뽑은 이름표를 그 파일의 작업장에서도 읽는다. 여러 벌이면 몇째 벌인지까지 */
export function poolTagger({ jobs }: Pick<Pool, 'jobs'>, { at }: Pick<PoolList, 'at'>): Tagger {
  const pieceOf = (row: number, nth: number): { job: Job; r: number; n: number; copy: number } => { const { job, row: r, own } = at[row]!; const [n, copy] = own[nth]!; return { job, r, n, copy }; };
  return {
    of: (row, nth) => { const { job, r, n, copy } = pieceOf(row, nth); const x = job.rows[r]!; return { file: fileMark(job.key), no: x.no, nth: n + 1, count: x.pieces.length, unit: x.pieces[n]!.unit, path: x.pieces[n]!.path, ...(job.sets > 1 ? { set: copy + 1 } : {}) }; },
    find: (t) => {
      const mine = jobs.filter((x) => t.file && fileMark(x.key) === t.file);
      let near: Sought | null = null;
      for (const [row, { job, row: r, own }] of at.entries()) {
        const same = mine.includes(job);
        const x = job.rows[r]!;
        for (const [nth, [n, copy]] of own.entries()) {
          const p = x.pieces[n]!;
          if (t.path ? p.path !== t.path : !same || x.no !== t.no || n !== t.nth - 1) continue;
          const got: Sought = { row, nth, ...(x.no === t.no ? {} : { was: t.no }), ...(same ? {} : { moved: true as const }), ...(t.set === undefined && job.sets > 1 ? { guess: true as const } : {}) };
          if (copy === (t.set ?? 1) - 1 && same && n === t.nth - 1) return got;
          if (copy === (t.set ?? 1) - 1) near ??= got;
        }
      }
      return near ?? { why: mine.length ? 'gone' : 'other' };
    },
  };
}
/** 현장의 어느 부품인가 */
export const jobAt = (at: string): { job: number; copy: number; at: string } | null => { const m = /^(\d+)\.(\d+):(.*)$/.exec(at); return m && { job: Number(m[1]), copy: Number(m[2]), at: m[3]! }; };

export function poolList(pool: Pick<Pool, 'jobs' | 'same'>, unit: 'mm' | 'in'): PoolList {
  const boards = boardsOf(pool);
  const layers = new Map<string, { layer: string; thick: number }>();
  for (const job of pool.jobs) for (const [, mat, thick] of job.tapes) if (!layers.has(mat)) layers.set(mat, { layer: `EDGE_${layers.size + 1}`, thick });
  const out: Pick<PoolList, 'at' | 'sawn' | 'cuts' | 'shapes' | 'saws' | 'edges' | 'bolds'> & { rows: PlateRow[] } = { at: [], sawn: [], cuts: [], shapes: [], saws: [], edges: [], bolds: [], rows: [] };
  const units: Unit[] = pool.jobs.map((job) => ({ no: job.id, name: [F(job.site)], own: [], site: true }));
  const names = new Map<string, Unit>();
  pool.jobs.forEach((job, k) => {
    names.set(`${job.id} 0`, units[k]!);
    for (const [no, name] of job.units) names.set(`${job.id} ${no}`, { no: job.id * 1e5 + no, name: joinMixed([[F(job.site)], [`가구 ${no}`], ...(name ? [[F(name)]] : [])]) as Mixed, own: [], site: true });
  });
  // 각재는 모든 판의 뒤에
  for (const bar of [false, true]) pool.jobs.forEach((job) => {
    const tape = new Map(job.tapes.map(([layer, mat]) => [layer, layers.get(mat)!.layer]));
    const own = (l: readonly PlateLoop[] = []): PlateLoop[] => loopsIn(l, job.unit, unit).map((x) => (tape.has(x.layer) ? { ...x, layer: tape.get(x.layer)! } : x));
    const lotOf = new Map(lotsOf(job).flatMap((x) => x.rows.map((r) => [r, x] as const)));
    job.rows.forEach((r, row) => {
      if (!!r.bar !== bar) return;
      const lot = lotOf.get(row);
      const to = lot && boards.get(lot.id)!;
      const list = Array.from({ length: job.sets }, (_, c) => r.pieces.flatMap((p, nth) => (p.skip && c === 0 ? [] : [[nth, c] as const]))).flat();
      // 합친 판이면 그 판의 이름과 두께로. 이름이 같아도 따로 앉힐 것은 가르는 글을 단다
      const joined = to !== lot;
      const alone = !to ? (r.mats.length ? '' : `#${job.id}`) : to.mats.length && pool.same.get(to.id) !== '' ? '' : `#${to.id}`;
      const made: PlateRow = {
        names: r.names, ...(r.who ? { who: list.map(([nth]) => r.who![nth] ?? 0) } : {}), count: list.length, size: to && joined && Math.abs(to.thick - r.size[2]) > 0.1001 ? [r.size[0], r.size[1], to.thick] : r.size,
        ...(r.bar ? { bar: true as const, ...(r.miters ? { miters: r.miters } : {}) } : r.cross ? { cross: true as const } : {}), mats: to && joined && to.mats.length < 2 ? to.mats : r.mats, edges: [], ...(r.rims ? { rims: r.rims } : {}), tags: [], nodes: [], holes: r.holes, depths: r.depths, no: jobNo(job.id, r.no), ...(alone ? { lot: alone } : {}),
      };
      out.rows.push(made);
      out.sawn.push(Array.isArray(r.cut) ? { ...made, size: [r.cut[0], r.cut[1], made.size[2]] } : made);
      out.cuts.push(r.cut === undefined ? null : typeof r.cut === 'string' ? { why: r.cut } : { size: r.cut });
      out.at.push({ job, row, own: list });
      const shape = own(r.shape);
      out.shapes.push(shape);
      const [edge, bold] = [own(r.edge), own(r.bold ?? r.edge)];
      out.edges.push(edge);
      out.bolds.push(bold);
      out.saws.push([...(r.saw ? own(r.saw) : shape), ...bold]);
    });
  });
  const { at, rows, ...rest } = out;
  const lines = new Map(at.map((x, row) => [`${x.job.id} ${x.row}`, row]));
  const match = pool.jobs.flatMap((job) => spreadMatch(at, job, (job.match ?? []).map((m) => ({ ...m, pieces: m.pieces.map((p) => ({ ...p, row: lines.get(`${job.id} ${p.row}`)! })) }))));
  return {
    ...rest,
    at,
    match,
    list: { rows, other: [], rough: 0, guessed: 0, size: [0, 0], unit },
    chosen: new Set(layers.keys()),
    tapes: [...layers].map(([mat, { layer, thick }]) => [layer, mat, thick]),
    units,
    pieces: {
      rows: rows.map(({ no, count }) => ({ no: no!, count })),
      id: (row, nth) => { const { job, row: r, own } = at[row]!; const [n, copy] = own[nth]!; return pieceAt(job, copy, job.rows[r]!.pieces[n]!); },
      unit: (row) => at[row]!.job.id,
    },
    owner: (row) => units.find((u) => u.no === at[row]?.job.id) ?? null,
    whose: (row, nth) => { const { job, row: r, own } = at[row]!; const { unit: u } = job.rows[r]!.pieces[own[nth]![0]]!; return names.get(`${job.id} ${u}`) ?? names.get(`${job.id} 0`)!; },
  };
}

/** 그 현장의 묶음들(row: 모은 목록의 줄, nth: 그 파일의 몇째)을 벌마다 앉힐 꼴로. 이미 잘라 앉히지 않는 판은 뺀다: 두 번 자르게 된다. 하나만 남으면 이을 것이 없다 */
export const spreadMatch = (at: readonly PoolRow[], job: Job, asks: readonly Pick<MatchAsk, 'name' | 'grain' | 'join' | 'pieces'>[]): MatchAsk[] => Array.from({ length: job.sets }, (_, c) => asks.flatMap((m): MatchAsk[] => {
  const pieces = m.pieces.flatMap((p, k): FrontPiece[] => { const nth = at[p.row]!.own.findIndex(([n, copy]) => n === p.nth && copy === c); return nth < 0 ? [] : [{ ...p, nth, no: k + 1 }]; });
  if (pieces.length < 2) return [];
  const whole = pieces.length === m.pieces.length;
  return [{ ...m, name: `${siteLetter(job.id)}·${m.name}${job.sets > 1 ? `·${c + 1}` : ''}`, ...(whole ? {} : { all: m.pieces.length }), pieces: whole ? pieces.map(({ no: _, ...p }) => (void _, p)) : pieces }];
})).flat();
/** 616차: 그 현장의 앞을 보는 판들(row: 모은 목록의 줄, nth: 그 파일의 몇째). 담지 않았으면 null */
export function boardsFor(p: Pick<PoolList, 'at' | 'list'>, job: Job): Boards | null {
  if (!job.fronts) return null;
  const line = new Map(p.at.flatMap((x, row) => (x.job === job ? [[x.row, row] as const] : [])));
  const units = new Map(job.units.map(([no, name]) => [no, { no, name: name ? [F(name)] : [], own: [] as number[] }]));
  const all = job.fronts.map(({ id, unit, plane, lead, row: own, ...x }): Board => {
    const row = line.get(own)!;
    const [L, W] = job.rows[own]!.size;
    const piece: FrontPiece = { ...x, row };
    return { id, row, nth: x.nth, unit: units.get(unit) ?? null, front: !!lead, plane, piece, rect: frontRect(piece, [0, 0, L, W]) };
  });
  return { all, odd: new Map((job.odd ?? []).map(([row, nth, why]) => [keyOf(line.get(row)!, nth), why])) };
}

// ───────────────────────── 표시를 저마다의 파일로 ─────────────────────────

/** 모음에서 그 현장의 부품마다의 표시: 그 파일에서의 자리 → 표시. 여러 벌이면 가장 덜 한 벌의 것 */
function masksOf({ done }: Pick<Pool, 'done'>, job: Job): Map<string, Mask> {
  const by = new Map<string, Mask[]>();
  for (const x of done.list) {
    const p = jobAt(x.at);
    if (p?.job === job.id) by.set(p.at, [...(by.get(p.at) ?? []), x.mask]);
  }
  return new Map([...by].flatMap(([at, l]) => (l.length < job.sets ? [] :
    // 619차: 더한 단계는 모든 벌에서 한 것만
    [[at, (l.reduce((a, b) => (levelOf(b) < levelOf(a) ? b : a)) & 7) | (l.reduce((a, b) => a & b) & ~7) || 1] as const])));
}
/** 그 파일에 적을 표시. had: 지금 그 파일에 적힌 것. 달라질 것이 없으면 null */
export function backOf(pool: Pick<Pool, 'done'>, job: Job, had: KeptDone | null | undefined): KeptDone | null {
  // 619차: 단계는 이름으로 잇는다. 모음에서 더한 것과 그 파일에서 더한 것의 차례가 다를 수 있다
  const { extra, to } = mergeExtras(had?.extra ?? [], pool.done.extra ?? []);
  const masks = new Map([...masksOf(pool, job)].map(([at, m]) => [at, renamed(m, to)] as const));
  const mine = new Map(job.rows.flatMap((r) => r.pieces.flatMap((p) => (p.skip ? [] : [[p.at, { r, p }] as const]))));
  const rest = (had?.list ?? []).filter((x) => !mine.has(x.at));
  const list: DonePiece[] = [...rest, ...[...masks].flatMap(([at, mask]): DonePiece[] => { const x = mine.get(at); return x ? [{ no: x.r.no, mask, at, path: x.p.path, own: x.p.own, unit: x.p.unit }] : []; })].sort((a, b) => a.no - b.no);
  const was = new Map((had?.list ?? []).map((x) => [x.at, x.mask]));
  if (list.length === was.size && list.every((x) => was.get(x.at) === x.mask)) return null;
  const when = stamped(had?.when, was, new Map(list.map((x) => [x.at, x.mask])), Math.floor(Date.now() / 1000), (at) => mine.get(at)?.p.path ?? '');
  return { ...(had ?? {}), list, ...(extra.length ? { extra } : {}), ...(when.length ? { when } : {}) };
}
/** 그 파일에서 그사이 표시한 것을 모음에 맞춘다: 모음에서 자른 부품의 표시를 고쳤으면 그대로, 그 파일에서 따로 자른 부품은 앉힐 것에서 뺀다. 여러 벌이면 어느 벌인지 몰라 보지 않는다. 바뀐 것이 없으면 false */
export function syncJob(pool: Pool, job: Job, done: KeptDone | null | undefined): boolean {
  if (job.sets > 1 || !done) return false;
  const { extra, to } = mergeExtras(pool.done.extra ?? [], done.extra ?? []);
  if (extra.length > (pool.done.extra?.length ?? 0)) pool.done = { ...pool.done, extra };
  const file = new Map(done.list.map((x) => [x.at, renamed(x.mask, to)]));
  const started = startedIn(done);
  const now = new Map(pool.done.list.flatMap((x) => { const p = jobAt(x.at); return p?.job === job.id ? [[p.at, x] as const] : []; }));
  const [masks, out] = [new Map<string, Mask>(), new Set<string>()];
  let changed = false;
  for (const p of job.rows.flatMap((r) => r.pieces)) {
    const [f, had] = [file.get(p.at) ?? 0, now.get(p.at)];
    if (had) {
      if (had.mask !== f) masks.set(had.at, f);
      continue;
    }
    const skip = f ? 1 : started.has(p.at) ? 2 : undefined;
    if (skip === p.skip) continue;
    if (!p.skip) out.add(pieceAt(job, 0, p).at);
    changed = true;
    if (skip) p.skip = skip;
    else delete p.skip;
  }
  if (masks.size) pool.done = tidy({ ...pool.done, list: pool.done.list.flatMap((x) => { const m = masks.get(x.at); return m === undefined ? [x] : m ? [{ ...x, mask: m }] : []; }) });
  if (out.size && pool.done.laid) pool.done = tidy({ ...pool.done, laid: dropped(pool.done.laid, cutKeys(pool.done), (s) => out.has(s.at)) });
  return changed || masks.size > 0;
}
/** 그 파일에서 자르기 시작한 원판에 든 부품들의 자리 */
export function startedIn(done: KeptDone | null | undefined): Set<string> {
  if (!done?.laid) return new Set();
  const cuts = cutKeys(done);
  return new Set([...done.laid.sheets, ...(done.laid.bars ?? [])].filter((x) => isHeld(x, cuts)).flatMap((x) => x.spots.flatMap((s) => (s.gone || !s.at ? [] : [s.at]))));
}

// ───────────────────────── 빼고 바꾸기 ─────────────────────────

/** 622차: 뺀 현장이나 없앤 벌의 것을 뺀, 다시 만든 기록들 */
const redosBut = ({ done: { redo } }: Pick<Pool, 'done'>, mine: (x: Redo) => boolean): Pick<KeptDone, 'redo'> => (redo ? { redo: redo.filter((x) => !mine(x)) } : {});
/** 현장을 뺀다. 이미 자른 원판은 그대로이고, 그 현장의 부품은 자른 자리나 빈 자리가 된다 */
export function removeJob(pool: Pool, id: number): void {
  const job = pool.jobs.find((x) => x.id === id);
  if (!job) return;
  const mine = (at: string): boolean => jobAt(at)?.job === id;
  const { laid } = pool.done;
  const list = pool.done.list.filter((x) => !mine(x.at));
  // 잘라 낸 자리로 굳는 원판이 있으므로 표시를 거두기 전의 것으로 센다
  pool.done = tidy({ ...pool.done, list, ...redosBut(pool, (x) => siteOf(x.no) === id), ...(laid ? { laid: dropped(laid, cutKeys(pool.done), (s) => mine(s.at)) } : {}) });
  pool.jobs = pool.jobs.filter((x) => x !== job);
  for (const [a, b] of [...pool.same]) if (a.startsWith(`${id}|`) || b.startsWith(`${id}|`)) pool.same.delete(a);
  if (pool.done.laid && !pool.gone.some(([x]) => x === id)) pool.gone.push([id, job.site]);
}
/** 벌 수를 고친다. 없앤 벌의 부품은 뺀 현장의 것과 같다 */
export function setSets(pool: Pool, job: Job, sets: number): void {
  const mine = (at: string): boolean => { const p = jobAt(at); return p?.job === job.id && p.copy >= sets; };
  if (sets < job.sets) {
    const { laid } = pool.done;
    pool.done = tidy({ ...pool.done, list: pool.done.list.filter((x) => !mine(x.at)), ...redosBut(pool, (x) => mine(x.at)), ...(laid ? { laid: dropped(laid, cutKeys(pool.done), (s) => mine(s.at)) } : {}) });
  }
  job.sets = sets;
}
const near = (a: readonly number[], b: readonly number[]): boolean => a.length === b.length && a.every((v, i) => Math.abs(v - b[i]!) < 0.05);
/** 두 목록에서 그대로인 부품인가. 번호는 고친 파일에서도 그대로인 부품에만 이어지지만(partnos.ts), 기억이 지워진 파일의 번호는 목록의 차례일 뿐이라 크기와 구멍까지 본다 */
const same = (a: JobRow, b: JobRow): boolean => !a.bar === !b.bar && near(a.size, b.size) && a.holes === b.holes && near(a.depths, b.depths) && alike(a.mats, b.mats);
/** 고친 파일로 바꾼다. 차례(글자)와 이름, 벌 수는 그대로이고 이미 자른 원판도 그대로다. next의 id · site · sets는 보지 않는다. 표시를 잇지 못한 부품의 수를 준다 */
export function replaceJob(pool: Pool, id: number, next: Job): number {
  const k = pool.jobs.findIndex((x) => x.id === id);
  const old = pool.jobs[k]!;
  // 616차: 고친 파일에서 묶은 적이 없으면 모음에서 고른 묶음을 잇는다: 그 파일에 아직 있는 판끼리만
  const ids = new Set(next.fronts?.map((x) => x.id));
  const groups = next.groups ?? old.groups?.flatMap((g) => { const own = g.ids.filter((id) => ids.has(id)); return own.length > 1 ? [{ ...g, ids: own }] : []; });
  const job: Job = { ...next, id, site: old.site, sets: old.sets, ...(old.rush ? { rush: true } : {}), ...(old.due ? { due: old.due } : {}), ...(old.ready ? { ready: old.ready } : {}), ...(groups?.length || next.groups ? { groups } : {}) };
  const mine = (x: Pick<Spot, 'no'>): boolean => siteOf(x.no) === id;
  const was: KeptDone = { ...pool.done, list: pool.done.list.filter(mine) };
  const cuts = cutKeys(pool.done);
  const jobs = [...pool.jobs];
  jobs[k] = job;
  // 모음에서 자른 부품은 그 파일의 기억에도 잘랐다고 적혀 있다: 뺄 것이 아니다
  const cutHere = new Map<number, DonePiece[]>();
  for (const x of was.list) cutHere.set(x.no, [...(cutHere.get(x.no) ?? []), x]);
  for (const r of job.rows) {
    const own = cutHere.get(jobNo(id, r.no)) ?? [];
    // 같은 자리의 것부터, 그다음은 같은 번호의 아무것이나
    for (const exact of [true, false]) for (const p of r.pieces) {
      const k = p.skip === 1 ? own.findIndex((x) => !exact || (!!x.path && x.path === pieceAt(job, 0, p).path)) : -1;
      if (k >= 0) { own.splice(k, 1); delete p.skip; }
    }
  }
  const { pieces: now, at } = poolList({ jobs, same: pool.same }, job.unit);
  const before = new Map(old.rows.map((r) => [r.no, r]));
  const from = at.map((x) => { const r = x.job.rows[x.row]!; const o = before.get(r.no); return x.job === job && o && same(o, r) ? jobNo(id, r.no) : 0; });
  const got = carryMarks(was, from, new Map(old.rows.map((r) => [jobNo(id, r.no), r.size])), now, () => false);
  const others = pool.done.list.filter((x) => !mine(x));
  const { laid } = pool.done;
  let next_: Laid | undefined;
  if (laid) {
    // 다른 현장의 자리는 건드리지 않는다: 이 현장의 자리만 잇고 제자리에 도로 놓는다
    const own = (l: readonly LaidSheet[]): LaidSheet[] => l.map((x) => ({ ...x, ...(isHeld(x, cuts) ? { hand: 'on' as const } : {}), spots: x.spots.filter(mine) }));
    const moved = carryLaid({ sheets: own(laid.sheets), ...(laid.bars ? { bars: own(laid.bars) } : {}) }, was, got, from, now, () => false);
    const back = (l: readonly LaidSheet[], to: readonly LaidSheet[]): LaidSheet[] => l.map((x, i) => { const own = [...to[i]!.spots]; return { ...x, spots: x.spots.map((s) => (mine(s) ? own.shift()! : s)) }; });
    next_ = { ...laid, sheets: back(laid.sheets, moved.sheets), ...(laid.bars ? { bars: back(laid.bars, moved.bars!) } : {}) };
  }
  pool.jobs = jobs;
  const list = writeMarks(got.marks, now);
  pool.done = tidy({ ...pool.done, list: [...others, ...list].sort((a, b) => a.no - b.no), ...(got.lost.length ? { lost: [...(pool.done.lost ?? []).filter((x) => siteOf(x.no) !== id), ...got.lost], seen: undefined } : {}), ...(pool.done.redo ? { redo: pool.done.redo.map((x) => (mine(x) ? { ...x, at: '' } : x)) } : {}), ...(next_ ? { laid: next_ } : {}) });
  for (const [a, b] of [...pool.same]) { const has = (l: LotId): boolean => !l || jobs.some((j) => lotsOf(j).some((x) => x.id === l)); if (!has(a) || !has(b)) pool.same.delete(a); }
  return got.lost.reduce((n, x) => n + x.n[0] + x.n[1] + x.n[2], 0);
}
/** 고친 파일로 보이는 현장: 부품의 GUID가 절반 넘게 이어진다. 없으면 null. GUID가 없는 파일은 알 수 없다 */
export function kinOf(pool: Pick<Pool, 'jobs'>, next: Pick<Job, 'key' | 'rows'>): Job | null {
  const has = new Set(next.rows.flatMap((r) => r.pieces.flatMap((p) => p.path || [])));
  let best: Job | null = null;
  let most = 0;
  for (const job of pool.jobs) {
    const own = [...new Set(job.rows.flatMap((r) => r.pieces.flatMap((p) => p.path || [])))];
    const hits = own.filter((x) => has.has(x)).length;
    if (job.key !== next.key && 2 * hits >= Math.max(1, own.length) && hits > most) [best, most] = [job, hits];
  }
  return best;
}

/** 623차: 그 현장에서 칠할 넓이(mm², 모든 벌). 칠할 부품을 담지 않았으면 0 */
export const coatOf = ({ rows, sets }: Pick<Job, 'rows' | 'sets'>): number => sets * rows.reduce((s, r) => r.pieces.reduce((n, p) => n + (p.coat ?? 0), s), 0);
/** 현장마다 앉힐 판과 원재에서 자를 각재, 뺀 부품의 수 */
export function countsOf(job: Job): { all: number; bars: number; cut: number; started: number } {
  const of = (bar: boolean): JobPiece[] => job.rows.flatMap((r) => (!!r.bar === bar ? r.pieces : []));
  const [flat, bars] = [of(false), of(true)];
  const skip = (l: readonly JobPiece[], v: 1 | 2): number => l.filter((p) => p.skip === v).length;
  const left = (l: readonly JobPiece[]): number => l.length * job.sets - skip(l, 1) - skip(l, 2);
  return { all: left(flat), bars: left(bars), cut: skip(flat, 1) + skip(bars, 1), started: skip(flat, 2) + skip(bars, 2) };
}
/** 그 파일의 목록에서 현장 하나를 낸다 */
export function jobOf(o: {
  key: string; file: string; list: Pick<PlateList, 'rows' | 'unit'>; shapes: readonly (readonly PlateLoop[])[];
  edges: { chosen: ReadonlySet<string>; cutting: boolean; cut(row: number): PlateCut | null; loops(row: number): PlateLoop[]; bold(row: number): PlateLoop[]; drawing(row: number, sawn: boolean): { loops: readonly (PlateLoop | null)[]; from: readonly [number, number] }; pieces(): PlateLoop[][]; layers(): [mat: string, layer: string][]; tape(mat: string): number };
  pieces: Pieces; done: KeptDone | null; works: (row: number) => boolean; /** 617차 */ rips?(row: number): Rip[]; turn: (row: number) => TurnPick | undefined; owner(row: number, nth: number): { no: number } | null; units: readonly { no: number; name: string }[]; rec?: unknown;
  /** 610차 */
  sums(row: number): [WorkKind, number][]; goods: JobGood[] | null;
  /** 611차 */
  match?: readonly MatchAsk[];
  /** 616차: 앞을 보는 판들과 고른 묶음들(고른 적이 없으면 undefined) */
  fronts?: Boards | null;
  groups?: readonly KeptMatch[] | undefined;
  /** 614차: 철물 구멍의 틀과 찾은 묶음들 */
  sets?: Pick<SetsReport, 'sets' | 'found'> | null;
  /** 627차 */
  rails?: readonly (readonly [string, number, number])[] | undefined;
  fixes?: readonly (readonly [string, number])[] | undefined;
  survey?: Brief[] | null;
  /** 623차: 부품마다(shopmarks.ts keyOf) 한 번 칠할 넓이 */
  coats?: ReadonlyMap<string, { area: number; flip: boolean }> | null;
}): Job {
  const { list: l, edges, pieces, done } = o;
  const cuts = readMarks(done ?? { list: [] }, pieces).of;
  const started = startedIn(done);
  const saws = edges.cutting ? edges.pieces() : null;
  const taped = new Set(edges.layers().map((x) => x[1]));
  const lean = (r: PlateRim): PlateRim => { const { holes: _, spans, ...rest } = r; void _; return { ...rest, spans: spans.map((s) => ({ ...s, segs: [] })) }; };
  // 쓰인 틀만 담는다
  const used = [...new Set((o.sets?.found ?? []).flatMap(setsIn))].sort((a, b) => a - b);
  const kitsOf = (row: number): JobKit[] => (o.sets?.found ?? []).flatMap((f) => (f.row === row ? [{ of: setsIn(f).map((k) => used.indexOf(k)), face: f.face, edge: f.edge, spots: f.spots.map((s) => ({ ...s, at: Math.min(s.at, 0) })), ...(f.mate ? { mate: true as const } : {}), ...(f.flipped ? { flipped: true as const } : {}) }] : []));
  const drawn = (r: PlateRow, row: number, cut: PlateCut | null): JobDraw => {
    const kits = kitsOf(row);
    const rips = o.rips?.(row) ?? [];
    const sized = cut && !('why' in cut) ? cut : null;
    const { loops, from } = edges.drawing(row, true);
    const own = Object.fromEntries((['works', 'bores', 'slots', 'carves', 'seats', 'mills', 'side', 'hidden', 'slope', 'tilt', 'cavity'] as const).flatMap((k) => (r[k] === undefined ? [] : [[k, r[k]]]))) as JobDraw;
    return { ...own, ...(r.twin === undefined ? {} : { twin: r.twinNo ?? r.twin + 1 }), ...(sized?.sides ? { sides: sized.sides } : {}), ...(sized?.mills ? { sawn: sized.mills } : {}), ...(sized ? { at: [from[0], from[1]], loops: [...loops] } : {}), ...(kits.length ? { kits } : {}), ...(rips.length ? { rips } : {}) };
  };
  const rows = l.rows.flatMap((r, row): JobRow[] => {
    if (!r.count) return [];
    const cut = edges.cut(row);
    const sums = o.sums(row);
    const [rims, edge] = [(r.rims ?? []).filter((x) => edges.chosen.has(x.mat)).map(lean), edges.loops(row)];
    const turn = o.turn(row);
    return [{
      no: pieces.rows[row]!.no, ...(r.bar ? { bar: true as const, ...(r.miters ? { miters: r.miters } : {}) } : {}), names: r.names, ...(r.who ? { who: r.who } : {}), size: r.size, mats: r.mats, holes: r.holes, depths: r.depths, shape: [...(o.shapes[row] ?? [])],
      ...(cut ? { cut: 'why' in cut ? cut.why : cut.size } : {}), ...(rims.length ? { rims } : {}), ...(o.works(row) ? { work: true } : {}), ...(turn ? { turn } : {}), ...(r.cross ? { cross: true as const } : {}),
      ...(edge.length ? { edge } : {}), ...(saws ? { saw: saws[row]!.filter((x) => !taped.has(x.layer)), ...(edge.length ? { bold: edges.bold(row) } : {}) } : {}),
      draw: drawn(r, row, cut), ...(sums.length ? { sums } : {}),
      pieces: Array.from({ length: r.count }, (_, k): JobPiece => { const id = pieces.id(row, k); const skip = cuts.get(keyOf(row, k)) ? 1 : started.has(id.at) ? 2 : undefined; const coat = o.coats?.get(keyOf(row, k)); return { ...id, unit: o.owner(row, k)?.no ?? 0, ...(skip ? { skip } : {}), ...(coat ? { coat: Math.round(coat.area), ...(coat.flip ? { flip: true as const } : {}) } : {}) }; }),
    }];
  });
  // 개수가 0인 줄은 뺐으므로 줄을 다시 센다
  const line = new Map(l.rows.flatMap((r, row) => (r.count ? [row] : [])).map((row, k) => [row, k]));
  const match = (o.match ?? []).map(({ name, grain, join, pieces }): JobMatch => ({ name, grain, join, pieces: pieces.map((p) => ({ ...p, row: line.get(p.row)! })) }));
  const fronts = o.fronts?.all.flatMap(({ id, unit, plane, front, piece }): JobFront[] => { const row = line.get(piece.row); return row === undefined ? [] : [{ id, row, nth: piece.nth, unit: unit?.no ?? 0, plane, at: [piece.at[0], piece.at[1]], way: piece.way, seen: piece.seen, ...(front ? { lead: true as const } : {}) }]; });
  const odd = [...(o.fronts?.odd ?? [])].flatMap(([key, why]): NonNullable<Job['odd']> => { const [r, nth] = key.split(' ').map(Number) as [number, number]; const row = line.get(r); return row === undefined ? [] : [[row, nth, why]]; });
  return { id: 0, key: o.key, file: o.file, site: o.file.replace(/\.[^./\\]+$/, ''), sets: 1, unit: l.unit, rows, units: o.units.map((u) => [u.no, u.name]), tapes: edges.layers().map(([mat, layer]) => [layer, mat, edges.tape(mat)]), ...(o.goods ? { goods: o.goods } : {}), ...(o.rails?.length ? { rails: o.rails.map((x) => [...x]) } : {}), ...(o.fixes?.length ? { fixes: o.fixes.map((x) => [...x]) } : {}), ...(o.survey?.length ? { survey: o.survey } : {}), ...(match.length ? { match } : {}), ...(fronts ? { fronts, ...(odd.length ? { odd } : {}), ...(o.groups ? { groups: o.groups.map((g) => ({ ...g, ids: [...g.ids] })) } : {}) } : {}), ...(used.length ? { kits: used.map((k) => o.sets!.sets[k]!) } : {}), ...(o.rec ? { rec: o.rec } : {}) };
}
/** 614차: 그 줄에 든 묶음들을 글로 적을 꼴로(setjob.ts rowSaid) */
export const kitsIn = (job: Pick<Job, 'kits' | 'rows'>, row: number): Pick<SetsReport, 'sets' | 'found'> => ({
  sets: job.kits ?? [],
  found: (job.rows[row]?.draw?.kits ?? []).map(({ of, mate, flipped, ...x }): Found => ({ ...x, set: of[0]!, mate: !!mate, flipped: !!flipped, row: 0, frames: [], ...(of.length > 1 ? { as: new Map(of.map((k, i) => [i, k])) } : {}) })),
});
/** 줄마다 남은 표시: 현장마다 자를 것이 몇 개 남았나 */
export function leftIn(pool: Pick<Pool, 'done'>, p: PoolList): Map<number, [left: number, all: number]> {
  const { of } = readMarks(pool.done, p.pieces);
  const out = new Map<number, [number, number]>();
  p.at.forEach(({ job, own }, row) => own.forEach((_, k) => {
    let n = out.get(job.id);
    if (!n) out.set(job.id, (n = [0, 0]));
    n[1]++;
    if (!of.get(keyOf(row, k))) n[0]++;
  }));
  return out;
}

// ───────────────────────── 적는 꼴 ─────────────────────────

const APP = 'opencad-skp';
/** 611차: 각재가 든 것은 꼴 2다. 앞 판의 앱은 각재를 판으로 읽으므로, 읽지 않고 새로 고치라고 말하게 */
const formOf = (jobs: readonly Job[]): 1 | 2 => (jobs.some((x) => x.rows.some((r) => r.bar)) ? 2 : 1);
const flat = ({ kits, ...job }: Job): Record<string, unknown> => ({ ...job, ...(kits ? { kits: kits.map(pack) } : {}) });
export const jobFile = (job: Job): string => `${JSON.stringify({ app: APP, kind: 'parts', v: formOf([job]), job: flat(job) })}\n`;
export const poolFile = (pool: Pool): string => `${JSON.stringify({ app: APP, kind: 'pool', v: formOf(pool.jobs), ...packPool(pool) })}\n`;
const packPool = ({ jobs, next, each, same, done, gone, letters, title, lead }: Pool): Record<string, unknown> => ({ jobs: jobs.map(flat), next, ...(each ? { each } : {}), ...(title ? { title } : {}), ...(lead ? { lead } : {}), same: [...same], done: { ...packDone(done), ...(done.laid ? { n: packLaid(done.laid) } : {}) }, gone, letters });

type Obj = Record<string, unknown>;
const obj = (v: unknown): Obj => (typeof v === 'object' && v !== null && !Array.isArray(v) ? (v as Obj) : {});
const list = (v: unknown): unknown[] => (Array.isArray(v) ? v : []);
const real = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);
const whole = (v: unknown, from = 0, most = SITE - 1): v is number => Number.isInteger(v) && (v as number) >= from && (v as number) <= most;
const word = (v: unknown, most = 1000): v is string => typeof v === 'string' && v.length <= most;
const words = (v: unknown): string[] | null => (list(v).every((x) => word(x)) && Array.isArray(v) ? (v as string[]) : null);
const isMark = (v: unknown): v is string => typeof v === 'string' && /^(?:[0-9a-f]{8})?$/.test(v);
const point = (v: unknown): v is [number, number] => Array.isArray(v) && v.length === 2 && v.every(real);
function readLoops(v: unknown): PlateLoop[] | null {
  if (v === undefined) return [];
  if (!Array.isArray(v)) return null;
  const out: PlateLoop[] = [];
  for (const x of v as unknown[]) {
    const { layer, segs, deep, tall, round, form, corner } = obj(x);
    if (!word(layer, 80) || !/^[\w.-]+$/.test(layer) || !Array.isArray(segs) || (deep !== undefined && !real(deep)) || (tall !== undefined && !real(tall))) return null;
    const own = (segs as unknown[]).map((s): PlateLoop['segs'][number] | null => { const { kind, a, b, c, r, from, to } = obj(s); return kind === 'line' && point(a) && point(b) ? { kind, a, b } : kind === 'circle' && point(c) && real(r) ? { kind, c, r } : kind === 'arc' && point(c) && real(r) && real(from) && real(to) ? { kind, c, r, from, to } : null; });
    if (own.some((s) => !s)) return null;
    const { r, some } = obj(corner);
    out.push({ layer, segs: own as PlateLoop['segs'], ...(real(deep) ? { deep } : {}), ...(real(tall) ? { tall } : {}), ...(round === true || round === 'end' || round === 'floor' ? { round } : {}), ...(form === 'vee' || form === 'dove' || form === 'tee' ? { form } : {}), ...(real(r) ? { corner: { r, ...(whole(some) ? { some } : {}) } as PlateLoop['corner'] } : {}) });
  }
  return out;
}
/** 610차: 도면에 쓸 것은 칸마다 꼴을 본다. 그림의 글에 들어가므로 수가 아닌 것은 받지 않는다. 하나라도 어긋나면 undefined */
type Read<T> = (v: unknown) => T | undefined;
const digit: Read<number> = (v) => (real(v) ? v : undefined);
const yes: Read<true> = (v) => (v === true ? true : undefined);
const one = <T>(...l: T[]): Read<T> => (v) => l.find((x) => x === v);
const many = <T>(read: Read<T>): Read<T[]> => (v) => { const l = Array.isArray(v) ? (v as unknown[]).map(read) : [undefined]; return l.includes(undefined) ? undefined : (l as T[]); };
const rec = <T>(need: Record<string, Read<unknown>>, may: Record<string, Read<unknown>>): Read<T> => (v) => {
  if (typeof v !== 'object' || v === null) return undefined;
  const [e, out] = [v as Obj, {} as Obj];
  for (const [l, must] of [[need, true], [may, false]] as const) for (const [k, read] of Object.entries(l)) {
    if (e[k] === undefined && !must) continue;
    if ((out[k] = read(e[k])) === undefined) return undefined;
  }
  return out as T;
};
const [deepAngle, corner] = [rec<{ depth: number; angle: number }>({ depth: digit, angle: digit }, {}), rec<NonNullable<PlateSlot['corner']>>({ r: digit }, { some: one(1, 2, 3) })];
const shaped = rec<PlateShape>({ form: one('vee', 'dove', 'tee'), foot: digit }, { neck: digit, angle: digit, round: one(1, 2), met: one(1, 2), fold: digit });
const [side, seat] = [one(0, 1, 2, 3, 4), many(digit)];
const bore = rec<PlateBore>({ side, edge: digit, at: digit, z: digit, d: digit, depth: digit, on: seat }, { through: yes, joined: yes, tip: deepAngle, sink: rec({ d: digit, angle: digit }, {}) });
const slot = rec<PlateSlot>({ side, edge: digit, at: digit, len: digit, wide: digit, depth: digit, z: digit, on: seat }, { open: one(1, 2, 3), through: yes, round: one<true | 'end' | 'floor'>(true, 'end', 'floor'), tip: one(1, 2), joined: yes, shape: shaped, corner });
const carve = rec<PlateCarve>({ kind: one('tip', 'sink', 'groove'), depth: digit }, { back: yes, from: digit, d: digit, hole: digit, tip: digit, angle: digit, len: digit, wide: digit, shape: shaped, on: digit });
const mill = rec<PlateMill>({ kind: one('hole', 'pocket'), depth: digit, on: digit }, { back: yes, d: digit, len: digit, wide: digit, round: one(1, 2), corner, odd: yes, open: yes, runs: many(rec({ len: digit, wide: digit }, {})), isles: seat });
const or = <T>(read: Read<T>): Read<T | 'gone' | 'edge'> => (v) => (v === 'gone' || v === 'edge' ? v : read(v));
const flag: Read<boolean> = (v) => (typeof v === 'boolean' ? v : undefined);
const face = one(0, 1, 2, 3, 4, 5, 6);
const barWork = rec<PlateBarWork>({ face, kind: one('hole', 'sink', 'slot', 'groove', 'odd', 'tenon', 'miter', 'shape'), at: (v) => (point(v) ? v : undefined) }, {
  d: digit, depth: digit, len: digit, wide: digit, thick: digit, corner, open: one(1, 2, 3), full: yes, through: yes, sunk: digit, joined: yes, round: one<true | 'end' | 'floor'>(true, 'end', 'floor'), tipped: one(1, 2), tip: deepAngle,
  sink: rec({ d: digit, angle: digit }, {}), shape: shaped, hole: digit, from: digit, angle: digit, short: one(2, 3, 4, 5),
});
const lean = many(rec<PlateMiters['ends'][0][number]>({ short: one(2, 3, 4, 5), by: digit }, {}));
const miterOf = rec<PlateMiters>({ ends: (v) => { const l = many(lean)(v); return l?.length === 2 ? l : undefined; } }, { fixed: one('sides', 'run', 'both') });
const spot3 = (v: unknown): [number, number, number] | undefined => { const l = many(digit)(v); return l?.length === 3 ? (l as [number, number, number]) : undefined; };
const kitOf = rec<JobKit>({
  of: (v) => { const l = many((x) => (whole(x) ? x : undefined))(v); return l?.length ? l : undefined; }, face: one(0, 1, 2, 3, 4, 5), edge: digit,
  spots: many(rec<Found['spots'][number]>({ at: one(-1, 0), p: spot3 }, { by: (v) => (point(v) ? v : undefined), d: digit, depth: (v) => { const { now } = obj(v); return now === null || real(now) ? { now } : undefined; } })),
}, { mate: yes, flipped: yes });
const drawing = rec<JobDraw>({}, {
  kits: many(kitOf),
  rips: many((v) => { const [at, deg, ...more] = list(v); return whole(at, 0, 3) && real(deg) && deg > 0 && deg < 90 && !more.length ? ([at, deg] as Rip) : undefined; }),
  works: many(barWork),
  bores: many(bore), slots: many(slot), carves: many(carve), seats: many(seat), mills: many(mill), side: flag, hidden: flag, slope: flag, tilt: flag, cavity: flag, twin: digit,
  sides: rec({}, { bores: many(or(bore)), slots: many(or(slot)), carves: many(carve) }), sawn: many(mill), at: (v) => (point(v) ? v : undefined),
  loops: (v) => { const l = Array.isArray(v) ? (v as unknown[]).map((x) => (x === null ? null : readLoops([x])?.[0])) : [undefined]; return l.includes(undefined) ? undefined : l; },
});
const goodOf = rec<JobGood>({ mark: (v) => (word(v, 40) && /^[0-9a-f]{8}$/.test(v) ? v : undefined), name: (v) => (word(v) ? v : undefined), size: seat, mats: (v) => words(v) ?? undefined, n: (v) => (whole(v, 1) ? v : undefined) }, { flip: (v) => (whole(v) ? v : undefined) });
const fixOf: Read<NonNullable<Job['fixes']>[number]> = (v) => { const [name, n, ...more] = list(v); return word(name, 200) && whole(n, 1) && !more.length ? [name, n] : undefined; };
const railOf: Read<NonNullable<Job['rails']>[number]> = (v) => { const [name, long, sets, ...more] = list(v); return word(name, 200) && real(long) && long > 0 && whole(sets, 1) && !more.length ? [name, long, sets] : undefined; };
/** 627차의 갈래의 수. 630차에 가전의 자리를, 631차에 벽에 거는 고정을 뒤에 더했다: 전에 저장한 모음에는 그 답이 없다 */
const OLD = 8;
const briefLine: Read<Brief> = (v) => { const [unit, cells] = list(v); const l = many((x): Brief[1][number] | undefined => { const [look, blind, any] = list(x); return whole(look) && whole(blind) && (any === 0 || any === 1) ? [look, blind, any] : undefined; })(cells); return whole(unit, -1) && l && l.length >= OLD && l.length <= ALL.length ? [unit, [...l, ...ALL.slice(l.length).map((): Brief[1][number] => [0, 0, 0])]] : undefined; };
const sumOf: Read<[WorkKind, number]> = (v) => { const [k, n] = list(v); const kind = WORK_KINDS.find((x) => x === k); return kind && real(n) && n > 0 && (longWork(kind) || Number.isInteger(n)) ? [kind, n] : undefined; };
function readRow(v: unknown): JobRow | null {
  const e = obj(v);
  const [names, mats, shape, saw, edge, bold] = [words(e.names), words(e.mats), readLoops(e.shape), readLoops(e.saw), readLoops(e.edge), readLoops(e.bold)];
  const { no, size, cut, holes, depths, who, work, turn, rims } = e;
  if (!whole(no, 1) || !names?.length || !mats || !shape || !saw || !edge || !bold || !whole(holes) || !list(depths).every(real)) return null;
  if (!Array.isArray(size) || size.length !== 3 || !size.every((x) => real(x) && x > 0) || !(cut === undefined || word(cut, 200) || (point(cut) && cut.every((x) => x > 0)))) return null;
  const pieces = list(e.pieces).map((x): JobPiece | null => { const { at, path, own, unit, skip, coat, flip } = obj(x); return word(at, 40) && isMark(path) && isMark(own) && whole(unit) ? { at, path, own, unit, ...(skip === 1 || skip === 2 ? { skip } : {}), ...(real(coat) && coat > 0 ? { coat, ...(flip === true ? { flip: true as const } : {}) } : {}) } : null; });
  if (!pieces.length || pieces.some((p) => !p)) return null;
  // 엣지는 이름과 길이의 글에만 쓴다. 윤곽은 edge와 bold에 있다
  const rim = list(rims).flatMap((x): PlateRim[] => { const { mat, len, all } = obj(x); return word(mat) && real(len) && real(all) && list(obj(x).spans).every((s) => { const { side, edge, len: l, segs } = obj(s); return whole(side, 0, 5) && real(edge) && real(l) && Array.isArray(segs); }) && Array.isArray(obj(x).spans) ? [x as PlateRim] : []; });
  const [draw, sums] = [drawing(e.draw), many(sumOf)(e.sums)];
  // 두 끝을 읽지 못한 각재는 버린다: 맞댄 자리를 모른 채 자르게 된다
  const miters = e.bar === true && e.miters !== undefined ? miterOf(e.miters) : undefined;
  if (e.bar === true && e.miters !== undefined && !miters) return null;
  return { no, ...(e.bar === true ? { bar: true as const, ...(miters ? { miters } : {}) } : {}), names, mats, holes, depths: list(depths) as number[], size: size as JobRow['size'], shape, pieces: pieces as JobPiece[], ...(cut === undefined ? {} : { cut: cut as NonNullable<JobRow['cut']> }), ...(Array.isArray(who) && who.every((x) => whole(x, 0, names.length - 1)) ? { who: who as number[] } : {}), ...(saw.length ? { saw } : {}), ...(edge.length ? { edge } : {}), ...(bold.length ? { bold } : {}), ...(work === true ? { work: true } : {}), ...(turn === '1' || turn === '0' || turn === '2' ? { turn } : {}), ...(e.cross === true ? { cross: true as const } : {}), ...(rim.length ? { rims: rim } : {}), ...(draw ? { draw } : {}), ...(sums?.length ? { sums } : {}) };
}
const matchOf = (rows: readonly (JobRow | null)[]): Read<JobMatch> => rec<JobMatch>({
  name: (v) => (word(v, 20) && /^[A-Z]+$/.test(v) ? v : undefined), grain: one('v', 'h'), join: one('gap', 'kerf'),
  pieces: (v) => { const l = many(rec<FrontPiece>({ row: (x) => (whole(x) && rows[x] && !rows[x]!.bar ? x : undefined), nth: (x) => (whole(x) ? x : undefined), at: (x) => (point(x) ? x : undefined), way: one(0, 1, 2, 3), seen: flag }, {}))(v); return l && l.length > 1 && l.every((p) => p.nth < rows[p.row]!.pieces.length) && new Set(l.map((p) => `${p.row} ${p.nth}`)).size === l.length ? l : undefined; },
}, {});
const frontOf = (rows: readonly (JobRow | null)[]): Read<JobFront> => rec<JobFront>({
  id: (v) => (typeof v === 'string' && ID.test(v) ? v : undefined), row: (v) => (whole(v) && rows[v] && !rows[v]!.bar ? v : undefined), nth: (v) => (whole(v) ? v : undefined),
  unit: (v) => (whole(v) ? v : undefined), plane: (v) => (whole(v) ? v : undefined), at: (v) => (point(v) ? v : undefined), way: one(0, 1, 2, 3), seen: flag,
}, { lead: yes });
/** 616차: 묶음에 적는 부품의 글(keep.ts와 같은 꼴) */
const ID = /^(?:[0-9a-f]{8}|@[\w/-]{1,60})(?:~\d{1,5})?$/;
const groupOf = rec<KeptMatch>({ ids: (v) => { const l = many((x) => (typeof x === 'string' && ID.test(x) ? x : undefined))(v); return l?.length ? l : undefined; }, grain: one('', 'v', 'h'), join: one('gap', 'kerf'), line: one('', 'v', 'h'), gap: (v) => (real(v) && v >= 0 && v < 1e5 ? v : undefined) }, {});
function readJob(v: unknown): Job | null {
  const { id, key, file, site, sets, rush, due, ready, unit, rows, units, tapes, bars, rec: kept, goods: had } = obj(v);
  const tools = list(obj(v).kits).map(read);
  const kits = tools.every((s): s is HoleSet => !!s) ? tools : [];
  const goods = many(goodOf)(had);
  const [rails, fixes, survey] = [many(railOf)(obj(v).rails), many(fixOf)(obj(v).fixes), many(briefLine)(obj(v).survey)];
  const own = list(rows).map(readRow);
  const match = list(obj(v).match).flatMap((x) => matchOf(own)(x) ?? []);
  if (!whole(id, 0, 900) || !word(key, 64) || !/^(?:[0-9a-f]{64})?$/.test(key) || !word(file) || !word(site) || !whole(sets, 1, 999) || (unit !== 'mm' && unit !== 'in') || own.some((r) => !r)) return null;
  if (new Set(own.map((r) => r!.no)).size < own.length) return null;
  const seats = many(frontOf(own))(obj(v).fronts)?.filter((x) => x.nth < own[x.row]!.pieces.length);
  const fronts = seats && new Set(seats.map((x) => x.id)).size === seats.length ? seats : undefined;
  const odd = list(obj(v).odd).flatMap((x): NonNullable<Job['odd']> => { const [row, nth, why] = list(x); return whole(row) && own[row] && whole(nth) && (why === 'lean' || why === 'side') ? [[row, nth, why]] : []; });
  const groups = many(groupOf)(obj(v).groups);
  // 틀이 없거나 구멍의 수가 다른 묶음은 버린다: 글에서 틀의 구멍을 차례로 부른다
  for (const r of own) {
    const draw = r!.draw;
    if (!draw?.kits) continue;
    const good = draw.kits.filter(({ of, mate, spots }) => of.every((k) => { const s = kits[k]; const side = mate ? s?.mate?.side : s?.side; return !!side && (s!.pitch && !mate ? spots.length > 0 : side.holes.length === spots.length); }));
    if (good.length) draw.kits = good;
    else delete draw.kits;
  }
  return {
    id, key, file, site, sets, unit, rows: own as JobRow[], ...(rush === true ? { rush: true } : {}), ...(isDay(due) ? { due } : {}), ...(isDay(ready) ? { ready } : {}),
    units: list(units).flatMap((x): [number, string][] => { const [no, name] = list(x); return whole(no, 1) && word(name) ? [[no, name]] : []; }),
    tapes: list(tapes).flatMap((x): Job['tapes'] => { const [layer, mat, thick] = list(x); return word(layer, 20) && word(mat) && real(thick) ? [[layer, mat, thick]] : []; }),
    ...(goods ? { goods } : {}), ...(rails?.length ? { rails } : {}), ...(fixes?.length ? { fixes } : {}), ...(survey?.length ? { survey } : {}), ...(match.length ? { match } : {}), ...(fronts ? { fronts, ...(odd.length ? { odd } : {}), ...(groups ? { groups } : {}) } : {}), ...(whole(bars, 1) ? { bars } : {}), ...(kits.length ? { kits } : {}), ...(kept ? { rec: kept } : {}),
  };
}
/** 파일의 글을 읽는다: 모음이거나 부품 목록. new: 이 앱보다 새 판이 적었다 */
export function readPool(text: string): { pool: Pool } | { job: Job } | 'new' | null {
  let e: Obj;
  try {
    e = obj(JSON.parse(text.replace(/^\ufeff/, '')));
  } catch {
    return null;
  }
  if (e.app !== APP || (e.kind !== 'pool' && e.kind !== 'parts')) return null;
  if (real(e.v) && e.v > 2) return 'new';
  if (e.kind === 'parts') { const job = readJob(e.job); return job && { job }; }
  const jobs = list(e.jobs).map(readJob);
  const done = readDone(e.done);
  if (jobs.some((x) => !x?.id) || new Set(jobs.map((x) => x!.id)).size < jobs.length || !done) return null;
  const laid = readLaid(obj(e.done).n);
  const most = jobs.reduce((m, x) => Math.max(m, x!.id), 0);
  return { pool: {
    jobs: jobs as Job[], next: whole(e.next, most + 1, 901) ? e.next : most + 1, ...(e.each === true ? { each: true } : {}), letters: e.letters === 'en' ? 'en' : 'ko', ...(word(e.title, 500) && e.title ? { title: e.title } : {}), ...((({ from, queue }): Pick<Pool, 'lead'> => (isDay(from) || queue === true ? { lead: { ...(isDay(from) ? { from } : {}), ...(queue === true ? { queue: true } : {}) } } : {}))(obj(e.lead))),
    same: new Map(list(e.same).flatMap((x): [string, string][] => { const [a, b] = list(x); return word(a, 2000) && word(b, 2000) ? [[a, b]] : []; })),
    gone: list(e.gone).flatMap((x): Pool['gone'] => { const [id, site] = list(x); return whole(id, 1, 900) && word(site) ? [[id, site]] : []; }),
    done: tidy({ ...done, ...(laid ? { laid } : {}) }),
  } };
}
