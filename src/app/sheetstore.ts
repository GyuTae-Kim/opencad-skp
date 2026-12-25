/**
 * 600차: 「도면 한 벌」(sheetsview.ts)에서 고르고 적은 것을 이 브라우저 localStorage의 한 열쇠에 기억한다(DOM 없음)
 *
 * - 종이 · 한 장에 놓을 수 · 작성자는 어디서나, 건명과 장면마다의 것(차례 · 넣을지 · 이름 · 축척 · 그림 · 방향)은 파일마다다
 * - 파일은 이름으로 알아본다: 설계를 고쳐 다시 저장한 파일에서도 그대로 이어 쓴다. 이름이 같은 다른 파일의 것을 쓰지 않게, 이름이 같은 장면이 하나는 있어야 한다
 * - 파일과 장면의 이름은 두지 않고 지문만 둔다(neststore.ts lotMark). 사람이 적은 것은 그대로 둔다. 오래 쓰지 않은 파일부터 FILES개까지만
 * - 읽은 값은 하나씩 확인한다. 저장이 막히면 이 창에서만 쓰고, 이 앱보다 새 판(v > 1)이 적은 것은 읽지도 쓰지도 않는다. 모르는 칸은 그대로 둔다
 */
import { lotMark } from './neststore';
import type { Paper, Per, Turn } from './sheetlay';

export const SHEETS_KEY = 'opencad-skp.sheets';
const FILES = 60;
export type Kind = 'line' | 'shade';
/** 장면 하나에서 고른 것. mark: 장면 이름의 지문 */
export interface KeptRow {
  mark: string;
  on: boolean;
  title: string;
  /** 고른 축척의 글. 빈 글은 저절로 */
  scale: string;
  kind: Kind;
  turn: Turn;
}
export interface KeptSheets {
  paper?: Paper;
  per?: Per;
  who: string;
  /** 도면 목록을 넣지 않는다 */
  bare: boolean;
  job: string;
  rows: KeptRow[];
}
let session: { file: string; kept: KeptSheets } | null = null;
/** 처음으로(시험) */
export const resetSheets = (): void => void (session = null);

type Obj = Record<string, unknown>;
const obj = (v: unknown): Obj | null => (typeof v === 'object' && v !== null && !Array.isArray(v) ? (v as Obj) : null);
const list = (v: unknown): unknown[] => (Array.isArray(v) ? v : []);
const str = (v: unknown): string => (typeof v === 'string' ? v : '');
function stored(storage: Pick<Storage, 'getItem'> | null): Obj | null {
  try {
    const all = obj(JSON.parse(storage?.getItem(SHEETS_KEY) ?? 'null')) ?? {};
    return typeof all.v === 'number' && all.v > 1 ? null : all;
  } catch {
    return {};
  }
}
const readRow = (v: unknown): KeptRow[] => {
  const [mark, on, title, scale, kind, turn] = list(v);
  return typeof mark === 'string' && /^[0-9a-f]{8}$/.test(mark) ? [{ mark, on: on !== 0, title: str(title), scale: str(scale), kind: kind === 'shade' ? 'shade' : 'line', turn: turn === 'p' ? 'p' : 'l' }] : [];
};
/** marks: 지금 파일의 장면들. 이름이 같은 파일이라도 겹치는 장면이 없으면 다른 파일로 본다 */
export function loadSheets(storage: Pick<Storage, 'getItem'> | null, file: string, marks: ReadonlySet<string>): KeptSheets {
  if (session?.file === file) return session.kept;
  const all = stored(storage) ?? {};
  const own = obj(obj(all.files)?.[lotMark(file)]);
  const rows = list(own?.l).flatMap(readRow);
  const mine = rows.some((r) => marks.has(r.mark));
  return {
    ...(all.paper === 'a4' || all.paper === 'a3' || all.paper === 'letter' ? { paper: all.paper } : {}), ...(all.per === 1 || all.per === 2 || all.per === 4 ? { per: all.per } : {}),
    who: str(all.who), bare: all.bare === true, job: mine ? str(own?.job) : '', rows: mine ? rows : [],
  };
}
/** 저장하지 못했으면 false */
export function saveSheets(storage: Storage | null, file: string, k: KeptSheets, now = Date.now()): boolean {
  session = { file, kept: k };
  const all = stored(storage);
  if (!storage || !all) return false;
  const key = lotMark(file);
  const { [key]: old, ...others } = obj(all.files) ?? {};
  const time = (v: unknown): number => { const t = obj(v)?.t; return typeof t === 'number' && Number.isFinite(t) ? t : 0; };
  const kept = Object.entries(others).sort((a, b) => time(b[1]) - time(a[1])).slice(0, FILES - 1);
  const mine = { ...obj(old), t: now, job: k.job, l: k.rows.map((r) => [r.mark, r.on ? 1 : 0, r.title, r.scale, r.kind, r.turn]) };
  try {
    storage.setItem(SHEETS_KEY, JSON.stringify({ ...all, v: 1, paper: k.paper, per: k.per, who: k.who, bare: k.bare, files: { [key]: mine, ...Object.fromEntries(kept) } }));
  } catch {
    // 이 창에서만 쓴다
    return false;
  }
  session = null;
  return true;
}
