/**
 * 574차: 이름표 용지(labelview.ts)의 칸을 읽고, 인쇄에 쓴 값을 이 브라우저 localStorage의 한 열쇠에 기억한다 — 종이, 칸 수, 이름표의 크기, 칸 사이. 재단 배치의 값(neststore.ts)과 같은 규칙이다.
 *
 * - 인쇄에 쓴 값만 둔다(잘못 친 값은 남지 않는다). 미터 모형과 피트·인치 모형은 따로. 「첫 장에서 비울 칸」은 그 용지 한 장에만 맞는 값이라 기억하지 않는다.
 * - 친 글 그대로 둔다. 소수점을 쓰는 법이 다른 언어로 바꿨으면 점이나 쉼표가 든 글만 그 언어의 수로 고쳐 준다. 읽을 수 없거나 종이에 들어가지 않으면 모두 처음 값.
 * - 저장이 막히면 이번 창에서만 쓴다. 이 앱보다 새 판(v > 1)이 적은 것은 읽지도 쓰지도 않는다. 모르는 칸은 다시 쓸 때 그대로 둔다.
 */
import { fmtCount } from './format';
import { nestLength } from './neststore';
import { num } from './partscsv';
import { PAPERS } from './printscale';

/** 용지(mm) */
export interface LabelPaper {
  paper: string;
  cols: number;
  rows: number;
  width: number;
  height: number;
  gapX: number;
  gapY: number;
  /** 첫 장에서 건너뛸 칸 */
  skip: number;
}
export type LabelField = Exclude<keyof LabelPaper, 'paper'>;
/** 칸에 친 글 */
export type LabelTyped = Record<keyof LabelPaper, string>;
const LENGTHS = ['width', 'height', 'gapX', 'gapY'] as const;
const KEPT = ['cols', 'rows', ...LENGTHS] as const;
export const LABEL_KEY = 'opencad-skp.labels';
/** 정해 둔 처음 값(피트·인치 모형은 Letter) */
export const LABEL_FIRST: Readonly<Record<'mm' | 'in', LabelTyped>> = {
  mm: { paper: 'a4p', cols: '3', rows: '8', width: '62', height: '32', gapX: '2', gapY: '2', skip: '0' },
  in: { paper: 'letterp', cols: '3', rows: '8', width: '2 7/16', height: '1 1/4', gapX: '1/16', gapY: '1/16', skip: '0' },
};

const lengthOf = (field: (typeof LENGTHS)[number], s: string, unit: 'mm' | 'in', comma: boolean): number | null => nestLength(field === 'width' || field === 'height' ? 'length' : 'trim', s, unit, comma);
/** 칸의 글 → mm. 쓸 수 없으면 그 칸과 까닭 */
export function readLabels(v: LabelTyped, unit: 'mm' | 'in', comma: boolean): LabelPaper | { field: LabelField; why: string } {
  const p: LabelPaper = { paper: v.paper, cols: 0, rows: 0, width: 0, height: 0, gapX: 0, gapY: 0, skip: 0 };
  for (const field of ['cols', 'rows'] as const) {
    const s = v[field].normalize('NFKC').trim();
    if (!/^\d{1,3}$/.test(s) || !Number(s)) return { field, why: '1부터 999까지의 정수를 넣으세요.' };
    p[field] = Number(s);
  }
  for (const field of LENGTHS) {
    const mm = lengthOf(field, v[field], unit, comma);
    if (mm === null) return { field, why: field === 'width' || field === 'height' ? '0보다 큰 길이를 넣으세요.' : '0이거나 0보다 큰 길이를 넣으세요.' };
    p[field] = mm;
  }
  const [w, tall] = PAPERS[p.paper]!;
  if (p.cols * p.width + (p.cols - 1) * p.gapX > w + 0.01) return { field: 'width', why: '이름표가 종이의 너비를 넘습니다. 칸 수나 너비를 줄이세요.' };
  if (p.rows * p.height + (p.rows - 1) * p.gapY > tall + 0.01) return { field: 'height', why: '이름표가 종이의 높이를 넘습니다. 칸 수나 높이를 줄이세요.' };
  const skip = v.skip.normalize('NFKC').trim() || '0';
  if (!/^\d+$/.test(skip) || Number(skip) >= p.cols * p.rows) return { field: 'skip', why: `0부터 ${fmtCount(p.cols * p.rows - 1)}까지의 정수를 넣으세요.` };
  p.skip = Number(skip);
  return p;
}

type Obj = Record<string, unknown>;
const obj = (v: unknown): Obj | null => (typeof v === 'object' && v !== null && !Array.isArray(v) ? (v as Obj) : null);
/** 저장한 글. 없거나 깨졌으면 빈 것, 새 판의 것이면 null */
function stored(storage: Pick<Storage, 'getItem'> | null): Obj | null {
  try {
    const all = obj(JSON.parse(storage?.getItem(LABEL_KEY) ?? 'null')) ?? {};
    return typeof all.v === 'number' && all.v > 1 ? null : all;
  } catch {
    return {};
  }
}
/** 기억한 값(쓸 수 없으면 처음 값) */
export function loadLabels(storage: Pick<Storage, 'getItem'> | null, unit: 'mm' | 'in', comma: boolean): LabelTyped {
  const mine = obj(stored(storage)?.[unit]) ?? {};
  const f = Array.isArray(mine.f) ? (mine.f as unknown[]) : [];
  const v = { ...LABEL_FIRST[unit], paper: mine.p } as LabelTyped;
  if (typeof v.paper !== 'string' || !Object.hasOwn(PAPERS, v.paper) || !KEPT.every((_, i) => typeof f[i] === 'string' && f[i].length <= 40)) return { ...LABEL_FIRST[unit] };
  const was = mine.c === true;
  KEPT.forEach((field, i) => {
    const s = (v[field] = f[i] as string);
    if (field === 'cols' || field === 'rows' || was === comma || !/[.,]/.test(s)) return;
    const mm = lengthOf(field, s, unit, was);
    if (mm !== null) v[field] = num(unit === 'in' ? mm / 25.4 : mm, 5, comma);
  });
  return 'why' in readLabels(v, unit, comma) ? { ...LABEL_FIRST[unit] } : v;
}
/** 593차: 가구가 여럿인 모형에서 이름표에 가구를 적는가(on)와, 가구마다 모아 찍는가(by). 처음에는 적고, 부품 번호의 차례다 */
export interface LabelUnits {
  on: boolean;
  by: boolean;
  /** 619차: 작업장에서 읽을 QR을 넣는가. 처음에는 넣지 않는다: 그림의 자리를 나눠 쓴다 */
  qr: boolean;
}
export function loadLabelUnits(storage: Pick<Storage, 'getItem'> | null): LabelUnits {
  const u = obj(stored(storage)?.u);
  return { on: u?.on !== false, by: u?.by === true, qr: u?.qr === true };
}
export function saveLabelUnits(storage: Storage | null, { on, by, qr }: LabelUnits): void {
  const all = stored(storage);
  if (!all) return;
  try {
    storage?.setItem(LABEL_KEY, JSON.stringify({ ...all, v: 1, u: { on, by, ...(qr ? { qr } : {}) } }));
  } catch {
    // 이번 창에서만 쓴다
  }
}
/** 인쇄에 쓴 값을 기억한다. 저장이 막혔으면 그대로 넘어간다 */
export function saveLabels(storage: Storage | null, unit: 'mm' | 'in', comma: boolean, v: LabelTyped): void {
  const all = stored(storage);
  if (!all) return;
  try {
    storage?.setItem(LABEL_KEY, JSON.stringify({ ...all, v: 1, [unit]: { ...obj(all[unit]), p: v.paper, f: KEPT.map((x) => v[x]), c: comma } }));
  } catch {
    // 이번 창에서만 쓴다
  }
}
