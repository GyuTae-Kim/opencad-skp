/**
 * 566차: 재단 배치(nestview.ts)에 쓴 값을 이 브라우저 localStorage의 한 열쇠에 기억한다 — 원판 길이·폭, 톱날 폭, 가장자리 여유, 돌려도 되는지, 묶음마다 따로 준 원판(569차: 톱날 폭과 가장자리 여유도).
 *
 * - 배치에 쓴 값만 둔다(잘못 친 값은 남지 않는다). 미터 모형과 피트·인치 모형은 따로 기억한다.
 * - 친 글 그대로 둔다(「5/32」·「2.44 m」). 소수점을 쓰는 법이 다른 언어로 바꿨으면 점이나 쉼표가 든 글만 그 언어의 수로 고쳐 준다.
 * - 묶음은 두께와 재질로 알아보는데, 재질 이름은 연 파일의 글이라 그대로 두지 않고 지문(FNV-1a 32비트)만 둔다. 새로 쓴 것부터 100묶음까지.
 * - 읽은 값은 하나씩 확인한다. 읽을 수 없는 칸은 처음 값, 읽을 수 없는 묶음은 버린다. 저장이 막히면 이번 창에서만 쓴다.
 * - 이 앱보다 새 판(v > 1)이 적은 것은 읽지도 쓰지도 않는다. 모르는 칸은 다시 쓸 때 그대로 둔다(guidestore.ts와 같은 규칙).
 */
import { num } from './partscsv';
import { DEFAULT_UNITS, parseLength, type UnitsDisplay } from './units';

export const NEST_KEY = 'opencad-skp.nest';
export const NEST_FIELDS = ['length', 'width', 'kerf', 'trim'] as const;
export type NestField = (typeof NEST_FIELDS)[number];
/** 묶음에 따로 준 원판: 빈 글은 모두의 값을 따른다 */
export interface OwnBoard {
  length: string;
  width: string;
  turn: '' | '1' | '0';
  kerf: string;
  trim: string;
}
export const NO_BOARD: Readonly<OwnBoard> = { length: '', width: '', turn: '', kerf: '', trim: '' };
export interface NestValues {
  typed: Record<NestField, string>;
  turn: boolean;
  /** 묶음의 지문 → 원판 */
  lots: Map<string, OwnBoard>;
}
/** 정해 둔 처음 값(피트·인치 모형은 분수 — 소수점을 쓰는 법이 언어마다 달라도 같게 읽힌다) */
export const NEST_FIRST: Readonly<Record<'mm' | 'in', Record<NestField, string>>> = {
  mm: { length: '2440', width: '1220', kerf: '4', trim: '10' },
  in: { length: '96', width: '48', kerf: '1/8', trim: '1/4' },
};
const LOTS = 100;
const LONG = 40;

const units = (unit: 'mm' | 'in'): UnitsDisplay => ({ ...DEFAULT_UNITS, lengthUnit: unit === 'in' ? 'inch' : 'mm' });
/** 칸의 글 → mm. 읽지 못했거나 그 칸에 쓸 수 없으면 null */
export function nestLength(field: NestField, text: string, unit: 'mm' | 'in', comma: boolean): number | null {
  const mm = parseLength(text, units(unit), comma);
  return mm === null || mm < 0 || (!mm && (field === 'length' || field === 'width')) ? null : mm;
}

/** 묶음의 지문 */
export function lotMark(key: string): string {
  let a = 0x811c9dc5;
  for (let i = 0; i < key.length; i++) a = Math.imul(a ^ key.charCodeAt(i), 0x01000193);
  return (a >>> 0).toString(16).padStart(8, '0');
}

type Obj = Record<string, unknown>;
const obj = (v: unknown): Obj | null => (typeof v === 'object' && v !== null && !Array.isArray(v) ? (v as Obj) : null);
/** 저장한 글. 없거나 깨졌으면 빈 것, 새 판의 것이면 null */
function stored(storage: Pick<Storage, 'getItem'> | null): Obj | null {
  try {
    const all = obj(JSON.parse(storage?.getItem(NEST_KEY) ?? 'null')) ?? {};
    return typeof all.v === 'number' && all.v > 1 ? null : all;
  } catch {
    return {};
  }
}

/** 기억한 값(읽을 수 없는 칸은 처음 값) */
export function loadNest(storage: Pick<Storage, 'getItem'> | null, unit: 'mm' | 'in', comma: boolean): NestValues {
  const mine = obj(stored(storage)?.[unit]) ?? {};
  const was = mine.c === true;
  /** 읽을 수 있는 글이면 지금 언어의 글로 */
  const text = (field: NestField, v: unknown): string | null => {
    if (typeof v !== 'string' || v.length > LONG) return null;
    const mm = nestLength(field, v, unit, was);
    if (mm === null) return null;
    return was === comma || !/[.,]/.test(v) ? v : num(unit === 'in' ? mm / 25.4 : mm, 5, comma);
  };
  const typed = { ...NEST_FIRST[unit] };
  const f = Array.isArray(mine.f) ? (mine.f as unknown[]) : [];
  NEST_FIELDS.forEach((field, i) => (typed[field] = text(field, f[i]) ?? typed[field]));
  const [length, width, , trim] = NEST_FIELDS.map((field) => nestLength(field, typed[field], unit, comma)!);
  // 하나씩은 읽혀도 함께 쓸 수 없으면 모두 처음 값
  if (2 * trim! >= Math.min(length!, width!)) Object.assign(typed, NEST_FIRST[unit]);
  const lots = new Map<string, OwnBoard>();
  for (const x of Array.isArray(mine.l) ? (mine.l as unknown[]) : []) {
    if (!Array.isArray(x) || typeof x[0] !== 'string' || !/^[0-9a-f]{8}$/.test(x[0])) continue;
    const [l, w, kerf, trim] = ([['length', 1], ['width', 2], ['kerf', 4], ['trim', 5]] as const).map(([field, i]) => ((x[i] ?? '') === '' ? '' : text(field, x[i])));
    const turn = (['', '1', '0'] as const).find((t) => t === x[3]);
    if (l != null && w != null && kerf != null && trim != null && turn !== undefined && (l || w || turn || kerf || trim)) lots.set(x[0], { length: l, width: w, turn, kerf, trim });
  }
  return { typed, turn: mine.t === true, lots };
}

/** 배치에 쓴 값을 기억한다. lots에 든 묶음만 바꾸고(빈 것은 지운다) 다른 파일의 묶음은 둔다. 저장이 막혔으면 그대로 넘어간다 */
export function saveNest(storage: Storage | null, unit: 'mm' | 'in', comma: boolean, { typed, turn, lots }: NestValues): void {
  const all = stored(storage);
  if (!all) return;
  const keep = loadNest(storage, unit, comma).lots;
  for (const [mark, own] of lots) {
    keep.delete(mark);
    if (own.length || own.width || own.turn || own.kerf || own.trim) keep.set(mark, own);
  }
  const l = [...keep].slice(-LOTS).map(([mark, own]) => [mark, own.length, own.width, own.turn, ...(own.kerf || own.trim ? [own.kerf, own.trim] : [])]);
  try {
    storage?.setItem(NEST_KEY, JSON.stringify({ ...all, v: 1, [unit]: { ...obj(all[unit]), f: NEST_FIELDS.map((x) => typed[x]), t: turn, c: comma, l } }));
  } catch {
    // 이번 창에서만 쓴다
  }
}
