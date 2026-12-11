/**
 * 파일별 안내 기억: 줄자·각도기로 둔 안내점·안내선을 파일 내용 지문(SHA-256, 16진 64글자)을 열쇠로 이 브라우저 localStorage의 한 열쇠에 둔다.
 * 같은 파일을 다시 열면(새로 고침, 다른 파일을 열었다 돌아오기, 최근 문서) measure.ts가 되살린다. 파일 이름·경로는 두지 않는다(지문만).
 *
 * - 파일 GUIDE_FILES_MAX개까지 두고, 넘거나 저장 글이 GUIDE_STORE_MAX_CHARS를 넘으면 오래 쓰지 않은(안내를 바꾸거나 되살린 때가 먼) 파일부터 버린다.
 *   한 파일은 안내점·안내선 각 50개(measure.ts 한도)라 많아야 10 KB쯤이다.
 * - 안내를 모두 지우면 그 파일 항목을 뺀다(항목이 하나도 없으면 열쇠도 지운다).
 * - 숨긴 안내(25차 Edit › Hide)는 그 번호를 함께 두어 숨긴 채 되살린다(숨긴 것이 없으면 꼴이 예전과 같고, 예전 항목은 모두 보이는 것으로 읽는다).
 * - 저장이 막히면(사생활 보호 창·저장 공간 가득) 오래된 파일 절반을 버리고 한 번 더 해 보고, 그래도 안 되면 그만둔다 — 앱은 그대로 돌고 이번 세션만 기억한다.
 * - 읽은 값은 모양을 확인한다(열쇠 꼴, 수가 아닌 좌표, 길이 0 방향은 버린다). 좌표는 자르지 않고 그대로 둔다(되살린 안내에 그대로 붙게).
 * - 486차: 이 판이 모르는 칸(새 판이 더한 맨 위·항목 칸)은 다시 쓸 때 그대로 둔다(Protocol Buffers 「Unknown Fields」 꼴 — 옛 탭이 새 판 칸을 지우지 않게).
 *   이 앱보다 새 저장 판(수 v > 1)은 꼴을 몰라 읽지 않고 쓰지도 않는다(새 판 값을 덮지 않음 — 이 탭은 이번 세션만 기억).
 *
 * 이 모듈은 측정 도구 조각(measure.ts)에서만 가져온다 — 첫 화면 JS 밖.
 */
import type { V3 } from 'opencad-viewer3d/math';
import type { GuideLine } from './snap';

/** 저장 열쇠(안내 보이기 설정 'opencad-skp.guides'와 다르다) */
export const GUIDE_STORE_KEY = 'opencad-skp.guides-by-file';
/** 기억하는 파일 수 */
export const GUIDE_FILES_MAX = 40;
/** 저장 글 길이 한도(localStorage는 보통 5백만 글자 — 다른 설정과 나눠 쓴다) */
export const GUIDE_STORE_MAX_CHARS = 400_000;

/** 기억한 안내 */
export interface SavedGuides {
  pts: V3[];
  lns: GuideLine[];
  /** 숨긴 안내(25차 Edit › Hide — pts·lns에 든 객체 그대로, 없으면 빈 목록) */
  hid: (V3 | GuideLine)[];
}

/**
 * 저장 꼴: 파일 지문 → { t: 마지막으로 쓴 시각(ms), p: 안내점 [x, y, z], l: 안내선 [점 x, y, z, 방향 x, y, z],
 * hp·hl: 숨긴 안내점·안내선의 p·l 번호(25차 — 숨긴 것이 있을 때만. 앞 판은 이 칸을 모르고 모두 보인다) }
 */
interface Entry {
  t: number;
  p: number[][];
  l: number[][];
  hp?: number[];
  hl?: number[];
  /** 486차: 이 판이 모르는 칸(다시 쓸 때 그대로) */
  [unknownField: string]: unknown;
}

type Files = Record<string, Entry>;

/** 486차: 이 판이 아는 칸(맨 위·항목) — 그 밖은 모르는 칸 */
const KNOWN_TOP: ReadonlySet<string> = new Set(['v', 'files']);
const KNOWN_ENTRY: ReadonlySet<string> = new Set(['t', 'p', 'l', 'hp', 'hl']);

/** 486차: 모르는 칸만(아는 칸과 `__proto__`는 빼고 — 원형을 바꾸지 않게) */
const unknownOf = (x: object, known: ReadonlySet<string>): Record<string, unknown> =>
  Object.fromEntries(Object.entries(x).filter(([k]) => !known.has(k) && k !== '__proto__'));

/** 486차: 읽은 저장 — 파일 목록, 맨 위 모르는 칸, 이 앱보다 새 판인지(그러면 읽지도 쓰지도 않는다) */
interface Store {
  files: Files;
  rest: Record<string, unknown>;
  newer: boolean;
}

/** 이 모듈이 쓰는 저장소 기능(removeItem이 없으면 빈 꼴을 쓴다) */
export type GuideStorage = Pick<Storage, 'getItem' | 'setItem'> & Partial<Pick<Storage, 'removeItem'>>;

/** 파일 지문 열쇠 꼴(SHA-256 16진) */
export const isGuideKey = (k: unknown): k is string => typeof k === 'string' && /^[0-9a-f]{64}$/.test(k);

/** SHA-256 바이트 → 16진 열쇠 */
export function digestHex(b: ArrayBuffer | ArrayBufferView): string {
  const u = b instanceof ArrayBuffer ? new Uint8Array(b) : new Uint8Array(b.buffer, b.byteOffset, b.byteLength);
  let s = '';
  for (const x of u) s += x.toString(16).padStart(2, '0');
  return s;
}

const finite = (a: unknown, n: number): a is number[] => Array.isArray(a) && a.length === n && a.every((v) => typeof v === 'number' && Number.isFinite(v));

/**
 * 301차: 저장된 안내 칸 하나(점 n = 3·선 n = 6) — 모양이 다른 안내(수 아닌 좌표·개수가 다름·길이 0 방향·겹친 배열)만 빼고 숨긴 번호(h)를 남은 차례로 옮긴다
 * (이상한 번호만 버림). 배열이 아니면 빈 칸. [안내, 숨긴 번호]
 */
function pick(a: unknown, n: number, h: unknown): [number[][], number[]] {
  const hid = new Set(Array.isArray(h) ? h : []);
  const out: number[][] = [];
  const at: number[] = [];
  if (Array.isArray(a))
    a.forEach((x, i) => {
      if (!finite(x, n) || (n === 6 && !(Math.hypot(x[3]!, x[4]!, x[5]!) > 0))) return;
      if (hid.has(i)) at.push(out.length);
      out.push(x);
    });
  return [out, at];
}

/** 저장된 파일 목록(못 읽거나 모양이 다르면 빈 목록 — 301차: 항목은 칸마다 보고 이상한 칸·안내만 뺀다) */
export function readGuideFiles(storage: GuideStorage | null): Files {
  return readStore(storage).files;
}

/** 486차: 저장 읽기 한 곳 — 파일 목록(readGuideFiles)과 맨 위 모르는 칸, 새 판인지 */
function readStore(storage: GuideStorage | null): Store {
  const none: Store = { files: {}, rest: {}, newer: false };
  let raw: string | null = null;
  try {
    raw = storage?.getItem(GUIDE_STORE_KEY) ?? null;
  } catch {
    return none;
  }
  if (!raw) return none;
  let data: unknown;
  try {
    data = JSON.parse(raw);
  } catch {
    return none;
  }
  const d = data as { v?: unknown; files?: unknown } | null;
  // 486차: 이 앱보다 새 판(수 v > 1)은 꼴을 몰라 읽지 않고 쓰지도 않는다(saveGuides — 새 판 값을 덮지 않게). 판이 없거나 깨진 값은 전처럼 빈 목록(새로 씀)
  if (typeof d?.v === 'number' && d.v > 1) return { ...none, newer: true };
  const files = d?.files;
  if (d?.v !== 1 || !files || typeof files !== 'object') return none;
  const out: Files = {};
  for (const [k, e] of Object.entries(files as Record<string, unknown>)) {
    const x = e as Partial<Record<keyof Entry, unknown>> | null;
    if (!isGuideKey(k) || !x || typeof x !== 'object') continue;
    // 301차: 칸마다 — 시각이 수가 아니면 가장 오래된 것(0)으로, 점·선 칸은 모양이 다른 안내만 빼고, 남은 안내가 없을 때만 항목을 뺀다. 전에는 칸 하나가 이상하면
    // 항목을 통째로 버려 그 파일의 멀쩡한 안내를 되살리지 않고 다른 파일을 열어 쓸 때 말없이 지웠고, 숨긴 번호 하나가 이상하면 숨김을 모두 풀었고, 다른 항목의
    // 이상한 안내를 그대로 다시 썼으며, 깊게 겹친 배열 안내가 남아 다시 쓸 때 JSON.stringify가 RangeError를 던졌다(저장의 try 밖 — 파일 열기에 잡히지 않은 거절)
    const [p, hp] = pick(x.p, 3, x.hp);
    const [l, hl] = pick(x.l, 6, x.hl);
    if (!p.length && !l.length) continue;
    // 486차: 모르는 칸은 그대로 지닌다(다시 쓸 때 냄)
    const entry: Entry = { ...unknownOf(x, KNOWN_ENTRY), t: typeof x.t === 'number' && Number.isFinite(x.t) ? x.t : 0, p, l };
    if (hp.length) entry.hp = hp;
    if (hl.length) entry.hl = hl;
    out[k] = entry;
  }
  return { files: out, rest: unknownOf(d as object, KNOWN_TOP), newer: false };
}

/** 기억한 그 파일의 안내(없거나 비었으면 null). 점·선은 maxPoints·maxLines개까지(새것 쪽), 모양이 다른 것은 뺀다. 숨긴 안내는 숨긴 채(hid) */
export function loadGuides(storage: GuideStorage | null, key: string, maxPoints = 50, maxLines = 50): SavedGuides | null {
  const e = readGuideFiles(storage)[key];
  if (!e) return null;
  const hp = new Set(e.hp ?? []), hl = new Set(e.hl ?? []);
  const hidden = new Set<V3 | GuideLine>();
  let pts: V3[] = [];
  e.p.forEach((p, i) => {
    if (!finite(p, 3)) return;
    const v: V3 = [p[0]!, p[1]!, p[2]!];
    pts.push(v);
    if (hp.has(i)) hidden.add(v);
  });
  pts = pts.slice(-maxPoints);
  let lns: GuideLine[] = [];
  e.l.forEach((l, i) => {
    if (!finite(l, 6)) return;
    const d = Math.hypot(l[3]!, l[4]!, l[5]!);
    if (!(d > 0)) return;
    const g: GuideLine = { point: [l[0]!, l[1]!, l[2]!], dir: [l[3]! / d, l[4]! / d, l[5]! / d] };
    lns.push(g);
    if (hl.has(i)) hidden.add(g);
  });
  lns = lns.slice(-maxLines);
  const hid = [...pts, ...lns].filter((g) => hidden.has(g));
  return pts.length || lns.length ? { pts, lns, hid } : null;
}

/** 오래 쓰지 않은 것부터 차례(새것이 앞) */
const byAge = (files: Files): string[] => Object.keys(files).sort((a, b) => files[b]!.t - files[a]!.t || (a < b ? -1 : 1));

/** 저장 글(파일도 맨 위 모르는 칸도 없으면 null). 486차: 맨 위 모르는 칸(rest)도 그대로 낸다 */
function serialize(files: Files, rest: Record<string, unknown>): string | null {
  return Object.keys(files).length || Object.keys(rest).length ? JSON.stringify({ ...rest, v: 1, files }) : null;
}

/** 글을 저장(null이면 열쇠를 지운다). 됐으면 true */
function write(storage: GuideStorage, text: string | null): boolean {
  try {
    if (text !== null) storage.setItem(GUIDE_STORE_KEY, text);
    else if (storage.removeItem) storage.removeItem(GUIDE_STORE_KEY);
    else storage.setItem(GUIDE_STORE_KEY, '');
    return true;
  } catch {
    return false;
  }
}

/** 288차: 이 탭이 마지막으로 쓰거나 되살린 그 파일의 안내(saveGuides의 바탕 — 같은 파일을 다른 탭이 그 사이 고쳤는지 견준다) */
export interface GuideBase {
  pts: readonly (readonly number[])[];
  lns: readonly GuideLine[];
  hid: ReadonlySet<unknown>;
}

/** 합친 안내도 한 종류마다 새것 쪽 이만큼(loadGuides 기본·measure.ts 한도와 같은 수) */
const MERGED_MAX = 50;

/** 안내점·안내선 → 저장 꼴 수(점 x, y, z · 선은 점 셋과 방향 셋) */
const pointNums = (p: readonly number[]): number[] => [p[0]!, p[1]!, p[2]!];
const lineNums = (l: GuideLine): number[] => [l.point[0], l.point[1], l.point[2], l.dir[0], l.dir[1], l.dir[2]];

/**
 * 288차: 같은 파일을 두 탭에서 고칠 때 — 이 탭 안내(mine·숨김 mh)를 이 탭이 마지막으로 쓴 바탕(base·bh)과 그 사이 다른 탭이 쓴 저장 값(st·숨긴 번호 sh)에 견주어 합친다.
 * 다른 탭이 지운 것(바탕에 있고 저장에 없음)은 빼고, 다른 탭이 더한 것(저장에 있고 바탕·이 탭에 없음)은 뒤에 두며, 숨김은 이 탭이 바꿨으면 이 탭 것·아니면 저장 값
 * (전에는 이 탭 안내로 통째로 바꿔 다른 탭이 둔 안내·숨김이 사라지고 다른 탭이 지운 안내가 되살아났다). 다른 탭이 쓰지 않았으면(저장 = 바탕) mine 그대로(차례까지).
 * 새것 쪽 MERGED_MAX개까지. [안내, 숨긴 번호]
 */
function mergeIn(mine: number[][], mh: boolean[], base: number[][], bh: boolean[], st: number[][], sh: number[] | undefined, n: number): [number[][], number[]] {
  const id = (a: readonly number[]): string => a.join();
  const was = new Map<string, boolean>(base.map((x, i) => [id(x), bh[i]!]));
  const now = new Map<string, [number[], boolean]>();
  st.forEach((x, i) => {
    if (finite(x, n)) now.set(id(x), [x, !!sh?.includes(i)]);
  });
  const out: [number[], boolean][] = [];
  const seen = new Set<string>();
  mine.forEach((x, i) => {
    const k = id(x);
    const b = was.get(k);
    const s = now.get(k);
    seen.add(k);
    if (b === undefined) out.push([x, mh[i]!]);
    else if (s) out.push([x, mh[i] !== b ? mh[i]! : s[1]]);
  });
  for (const [k, s] of now) if (!was.has(k) && !seen.has(k)) out.push(s);
  const keep = out.slice(-MERGED_MAX);
  return [keep.map((e) => e[0]), keep.flatMap((e, i) => (e[1] ? [i] : []))];
}

/**
 * 그 파일의 안내 기억하기(now = 지금 시각 ms — 오래된 것 버리기에 쓴다). 안내가 없으면 그 항목을 뺀다. hidden에 든 안내(pts·lns의 객체)는 숨긴 것으로 둔다.
 * base(288차 — 이 탭이 마지막으로 쓴 안내)를 주면 같은 파일을 다른 탭이 그 사이 고친 것과 합친다(mergeIn). 그 파일 기억이 없으면(넘쳐 버림·사이트 자료 지움 —
 * 다른 탭의 「모두 지움」과 가를 수 없다) 이 탭 것을 쓴다(합쳐 이 탭 안내를 지우지 않게). 주지 않으면 전처럼 이 탭 안내로 바꾼다(파일을 열어 되살린 첫 쓰기).
 * 파일 수·글 길이 한도를 넘으면 오래된 파일부터 버리고, 저장이 막히면 오래된 절반을 버려 한 번 더 해 본다. 저장했으면 true
 */
export function saveGuides(
  storage: GuideStorage | null,
  key: string,
  pts: readonly (readonly number[])[],
  lns: readonly GuideLine[],
  now: number,
  hidden?: ReadonlySet<unknown> | null,
  base?: GuideBase | null,
): boolean {
  if (!storage || !isGuideKey(key)) return false;
  // 486차: 이 앱보다 새 저장 판이면 쓰지 않는다(새 판 값을 덮지 않음 — persist가 이번 세션만 기억하고 한 번 알린다)
  const { files, rest, newer } = readStore(storage);
  if (newer) return false;
  const flags = (a: readonly unknown[], h: ReadonlySet<unknown> | null | undefined): boolean[] => a.map((x) => !!h?.has(x));
  const at = (f: boolean[]): number[] => f.flatMap((v, i) => (v ? [i] : []));
  let p = pts.map(pointNums);
  let l = lns.map(lineNums);
  let hp = at(flags(pts, hidden));
  let hl = at(flags(lns, hidden));
  const old = files[key];
  if (base && old) {
    [p, hp] = mergeIn(p, flags(pts, hidden), base.pts.map(pointNums), flags(base.pts, base.hid), old.p, old.hp, 3);
    [l, hl] = mergeIn(l, flags(lns, hidden), base.lns.map(lineNums), flags(base.lns, base.hid), old.l, old.hl, 6);
  }
  if (p.length || l.length) {
    // 486차: 그 항목의 모르는 칸은 그대로(아는 칸만 새 값 — 숨김을 모두 풀면 hp·hl은 빠짐)
    const e: Entry = { ...(old ? unknownOf(old, KNOWN_ENTRY) : {}), t: now, p, l };
    if (hp.length) e.hp = hp;
    if (hl.length) e.hl = hl;
    files[key] = e;
  } else if (old) delete files[key];
  else return true;
  // 266차: 시계를 뒤로 돌려 지금(now) 뒤로 적힌 다른 파일(미래 시각)은 지금 바로 앞으로(차례 그대로 — 시각 고정). 지금 파일이 가장 새것이라
  // 오래된 것 버리기가 그 사이 쓴 다른 파일을 먼저 버리지 않는다(전에는 시계를 돌린 뒤 쓴 파일이 진짜 오래된 파일보다 먼저 버려졌다)
  let i = 0;
  for (const k of byAge(files)) if (k !== key && files[k]!.t >= now) files[k]!.t = now - ++i;
  const order = byAge(files);
  for (const k of order.slice(GUIDE_FILES_MAX)) if (k !== key) delete files[k];
  let text = serialize(files, rest);
  // 글이 길면 오래된 것부터(지금 파일은 남긴다)
  for (let i = order.length - 1; text !== null && text.length > GUIDE_STORE_MAX_CHARS && i >= 0; i--) {
    const k = order[i]!;
    if (k === key || !files[k]) continue;
    delete files[k];
    text = serialize(files, rest);
  }
  if (write(storage, text)) return true;
  // 저장 공간이 모자라면 오래된 절반을 버리고 한 번 더
  const older = byAge(files).filter((k) => k !== key);
  for (const k of older.slice(Math.floor(older.length / 2))) delete files[k];
  return write(storage, serialize(files, rest));
}
