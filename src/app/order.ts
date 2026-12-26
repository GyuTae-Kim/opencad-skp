/**
 * 599차: 재단 의뢰표의 셈(DOM 없음) — 부품들과 서식 하나로 시트마다의 줄과 칸을 만든다. 화면은 orderview.ts, 서식을 기억하고 주고받는 것은 orderstore.ts, 파일로 적는 것은 convert/xlsx.ts와 partscsv.ts다
 *
 * - 칸의 값은 부품 목록과 부품 CSV가 쓰는 것 그대로다(번호 · 재단 크기 · 결 · 비고). 수는 그 단위의 수로, 나머지는 글로 둔다
 * - 줄은 부품 목록의 줄(같은 부품)에서 시작해 가구마다나 하나씩으로 나눈다. 어떻게 나누고 묶어도 개수의 합은 처음과 같다
 * - 「적는 것이 같은 부품끼리」는 번호와 이름, 가구만 다른 줄을 하나로 묶는다. 서식에 칸이 없어도 재질과 두께가 다르면 묶지 않는다
 * - 변의 엣지는 그 쪽의 변을 모두 덮은 것만 다 붙인 것으로 적고, 일부만 덮었으면 「(일부)」를 붙인다. 네 변의 칸으로 말할 수 없는 것(비스듬한 변과 휜 변, 안쪽 구멍의 둘레)은 비고에 적는다
 * - 서식대로는 적지 못하는 것(없는 칸, 반올림으로 달라진 크기, 셈하지 못한 재단 크기)은 warns에 모은다. 빠진 것이 있는 표를 다 된 표처럼 보이지 않게
 * - 셈의 양: 부품의 개수와 칸의 수의 곱에 비례한다
 */
import { isAppName } from './filetext';
import { fmtCount } from './format';
import { uiText } from './i18n';
import { lotMark } from './neststore';

/** 칸에 넣을 것. text: 서식에 적어 둔 글, blank: 비운 칸 */
export const FIELDS = {
  no: '번호',
  name: '이름',
  furn: '가구 번호',
  suite: '가구 이름',
  mat: '재질',
  thick: '두께',
  sawLong: '재단 길이',
  sawWide: '재단 폭',
  long: '마감 길이',
  wide: '마감 폭',
  unit: '단위',
  count: '개수',
  grain: '결',
  top: '위쪽 변 엣지',
  low: '아래쪽 변 엣지',
  left: '왼쪽 변 엣지',
  right: '오른쪽 변 엣지',
  longs: '긴 변 엣지 수',
  shorts: '짧은 변 엣지 수',
  tape: '엣지 재질',
  holes: '구멍 수',
  grooves: '홈과 네모 자리 수',
  note: '비고',
  text: '정한 글',
  blank: '빈 칸',
} as const;
export type Field = keyof typeof FIELDS;
/** 고르는 것들. 첫째가 처음 값이다 */
export const LINES = { part: '같은 부품끼리 한 줄(부품 목록과 같음)', same: '적는 것이 같은 부품끼리 한 줄', furn: '같은 부품을 가구마다 한 줄', each: '하나씩 한 줄' } as const;
export const SPLITS = { '': '나누지 않음', mat: '재질과 두께마다', furn: '가구마다' } as const;
export const SORTS = { no: '번호', mat: '재질, 두께, 길이', long: '긴 것부터', furn: '가구' } as const;
export const PARTS = { all: '판과 각재 모두', flat: '판만', bar: '각재만' } as const;
export const UNITS = { '': '모형의 단위', mm: 'mm', cm: 'cm', in: 'in' } as const;
/** 열쇠의 점: 수로만 된 열쇠는 적은 차례와 상관없이 앞에 온다 */
export const DIGITS = { '': '모두 적음', '.2': '소수 둘째 자리까지', '.1': '소수 첫째 자리까지', '.0': '정수로' } as const;
export const EDGES = { name: '재질의 이름', thick: '테이프의 두께', mark: '정한 표시' } as const;

export interface OrderColumn {
  what: Field;
  /** 머리 글. 비었으면 칸의 이름을 지금 언어로 */
  head: string;
  /** what이 text일 때 줄마다 적을 글 */
  text?: string;
}
export interface OrderForm {
  id: string;
  name: string;
  cols: OrderColumn[];
  lines: keyof typeof LINES;
  split: keyof typeof SPLITS;
  sort: keyof typeof SORTS;
  parts: keyof typeof PARTS;
  unit: keyof typeof UNITS;
  digits: keyof typeof DIGITS;
  edge: keyof typeof EDGES;
  /** 정한 표시와, 결을 지킬 부품 · 돌려도 되는 부품에 적을 글. 비었으면 처음 글 */
  mark: string;
  grain: string;
  free: string;
  /** 머리 줄을 넣지 않는다 */
  bare: boolean;
  /** 재질의 지문 → 업체가 부르는 이름 */
  mats: Map<string, string>;
}
const FIRST: readonly Field[] = ['no', 'name', 'mat', 'thick', 'sawLong', 'sawWide', 'count', 'grain', 'top', 'low', 'left', 'right', 'note'];
export const firstForm = (id: string, name = ''): OrderForm => ({ id, name, cols: FIRST.map((what) => ({ what, head: '' })), lines: 'part', split: '', sort: 'no', parts: 'all', unit: '', digits: '', edge: 'name', mark: '', grain: '', free: '', bare: false, mats: new Map() });

/** 한 쪽의 변에 붙인 엣지. whole: 그 쪽의 변을 모두 덮었다, thick: 테이프의 두께(mm, 모르면 0) */
export interface OrderTape {
  mat: string;
  thick: number;
  whole: boolean;
}
export interface OrderUnit {
  no: number;
  name: string;
}
/** 부품 목록의 줄 하나 */
export interface OrderPart {
  no: number;
  names: readonly string[];
  mats: readonly string[];
  bar: boolean;
  /** 마감 크기(mm)와 재단한 길이 · 폭(셈하지 못했으면 null) */
  size: readonly [number, number, number];
  cut: readonly [number, number] | null;
  /** 결을 지키나. cross(615차): 결이 짧은 쪽(폭 방향)이다 */
  grain: boolean | 'cross';
  /** 왼쪽 · 오른쪽 · 위쪽 · 아래쪽 */
  sides: readonly (readonly OrderTape[])[];
  /** 엣지로 고른 재질 모두 */
  tapes: readonly string[];
  holes: number;
  grooves: number;
  /** 지금 언어로 */
  notes: readonly string[];
  /** 낱개마다: 어느 가구의 것인지(어느 가구에도 들지 않았으면 null)와 names의 몇째인지 */
  each: readonly { unit: OrderUnit | null; who: number }[];
}
export type Cell = string | number;
export interface OrderSheet {
  name: string;
  rows: Cell[][];
  /** 줄마다의 개수 */
  counts: number[];
}
export interface Order {
  head: string[];
  sheets: OrderSheet[];
  /** 넣은 부품의 개수 */
  count: number;
  warns: string[];
}
/** 엣지를 고른 것과 두께를 넣은 것. rimmed: 옆면에 칠한 재질이 있다 */
export interface OrderAbout {
  per: number;
  unit: string;
  comma: boolean;
  rimmed: boolean;
  taped: boolean;
  cutting: boolean;
  /** 가구를 나눴다 */
  split: boolean;
}

const NONE = '어느 가구에도 들지 않음';
const shown = (s: string): string => (isAppName(s) ? uiText(s) : s);
const uniq = <T,>(l: readonly T[]): T[] => [...new Set(l)];
/** 앞의 것부터 견준다 */
const compare = (a: readonly (string | number)[], b: readonly (string | number)[]): number => {
  for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) return a[i]! < b[i]! ? -1 : 1;
  return 0;
};
/** 부품 하나와, 한 줄에 드는 것들 */
interface Item {
  p: OrderPart;
  u: OrderUnit | null;
  who: number;
}
type Line = Item[];
const EDGED: readonly Field[] = ['left', 'right', 'top', 'low'];
/** 부품을 알아보는 칸: 이것만 다르면 같은 것을 자르는 것이다 */
const WHO: readonly Field[] = ['no', 'name', 'furn', 'suite', 'count'];

/**
 * 606차: 「긴 변」은 길이 방향의 변(위쪽과 아래쪽)이다. 길이와 폭이 같거나 테이프를 빼고 나면 길이가 더 짧아지는 판은 크기만 보고 어느 변인지 알 수 없어, 두 쪽의 엣지가 다르면 비고에 변의 길이로 밝힌다.
 * 받는 사람이 엣지를 반대쪽에 붙이지 않게. finish: 마감 크기, saw: 재단 크기(mm)
 */
export function edgeWays(sides: OrderPart['sides'], finish: readonly number[], saw: readonly number[], len: (mm: number) => string, unit: string): string[] {
  /** 그 쪽의 두 변에 붙인 것이 다른 쪽의 두 변과 같은가 */
  const said = (k: number): string => sides[k]!.map((t) => `${t.mat}\n${t.whole}`).join('\t');
  const [a, b, c, d] = [0, 1, 2, 3].map(said);
  if ((a === c && b === d) || (a === d && b === c) || [finish, saw].every(([l, w]) => l! - w! >= 1)) return [];
  const [l, w] = [len(saw[0]!), len(saw[1]!)];
  // 재단한 뒤에도 길이와 폭이 같으면 어느 쪽이 길이인지는 결이 말한다
  if (l === w) return [uiText('긴 변(위쪽과 아래쪽)은 길이 방향의 변이고 짧은 변(왼쪽과 오른쪽)은 폭 방향의 변임')];
  return [uiText(`긴 변(위쪽과 아래쪽)은 길이가 ${l} ${unit}인 변이고 짧은 변(왼쪽과 오른쪽)은 ${w} ${unit}인 변임`)];
}

export const headOf = ({ what, head }: OrderColumn): string => head || (what === 'text' || what === 'blank' ? '' : uiText(FIELDS[what]));
/** 재질을 업체의 이름으로 */
export const namer = (form: Pick<OrderForm, 'mats'>): ((mat: string) => string) => (mat) => form.mats.get(lotMark(mat)) || shown(mat);

export function order(form: OrderForm, all: readonly OrderPart[], about: OrderAbout): Order {
  const per = form.unit === '' ? about.per : { mm: 1, cm: 10, in: 25.4 }[form.unit];
  const unit = form.unit || about.unit;
  const digits = form.digits === '' ? Math.ceil(2 + Math.log10(per)) : Number(form.digits.slice(1));
  // 모두 적으면 부품 CSV와 같은 수다. 자릿수를 줄이면 반은 올린다(559.55 → 559.6: 이진수로는 559.55가 조금 모자라 내려간다)
  const len = (mm: number): number => Number((mm / per + (form.digits === '' ? 0 : 1e-9)).toFixed(digits));
  const said = (v: Cell): string => (typeof v === 'number' ? (about.comma ? String(v).replace('.', ',') : String(v)) : v);
  const named = namer(form);
  // 가구를 나누지 않은 모형이면 시트도 나누지 않는다
  const split = form.split === 'furn' && !about.split ? '' : form.split;
  const matOf = (p: OrderPart): string => uniq(p.mats.map(named)).join(' / ');
  const has = new Set(form.cols.map((c) => c.what));

  const own = all.filter((p) => p.each.length && (form.parts === 'all' || p.bar === (form.parts === 'bar')));
  const byNo = (a: Item, b: Item): number => compare([a.u?.no ?? Infinity], [b.u?.no ?? Infinity]);
  const lines = own.flatMap((p): Line[] => {
    const items = p.each.map(({ unit: u, who }): Item => ({ p, u, who })).sort(byNo);
    if (form.lines === 'each') return items.map((x) => [x]);
    if (form.lines !== 'furn' && split !== 'furn') return [items];
    const by = new Map<number, Line>();
    for (const x of items) {
      const line = by.get(x.u?.no ?? 0);
      if (line) line.push(x);
      else by.set(x.u?.no ?? 0, [x]);
    }
    return [...by.values()];
  });
  const keyOf = ([first]: Line): (string | number)[] => {
    const { p, u } = first!;
    const [size, id] = [[-p.size[0], -p.size[1]], [p.no, u?.no ?? Infinity]];
    if (form.sort === 'mat') return [p.bar ? 1 : 0, matOf(p), p.size[2], ...size, ...id];
    if (form.sort === 'long') return [...size, matOf(p), p.size[2], ...id];
    return form.sort === 'furn' ? [id[1]!, id[0]!] : id;
  };
  const sorted = lines.map((line) => ({ line, key: keyOf(line) })).sort((a, b) => compare(a.key, b.key));

  // 시트마다: 재질과 두께(각재는 단면), 또는 가구
  const sheets = new Map<string, { name: string; key: (string | number)[]; lines: Line[] }>();
  for (const { line } of sorted) {
    const { p, u } = line[0]!;
    const size = (p.bar ? [p.size[1], p.size[2]] : [p.size[2]]).map((v) => said(len(v))).join(' × ');
    const [name, key]: [string, (string | number)[]] =
      split === 'mat' ? [[matOf(p) || uiText('재질 없음'), size, unit].join(' '), [p.bar ? 1 : 0, matOf(p), p.size[2], p.bar ? p.size[1] : 0]]
      : split === 'furn' ? [u ? `${u.no} ${u.name}`.trim() : uiText(NONE), [u?.no ?? Infinity]]
      : [uiText('부품'), []];
    const sheet = sheets.get(name);
    if (sheet) sheet.lines.push(line);
    else sheets.set(name, { name, key, lines: [line] });
  }

  const say = (t: OrderTape): Cell => (form.edge === 'mark' ? form.mark || 'O' : form.edge === 'thick' && t.thick ? len(t.thick) : named(t.mat));
  const some = (t: OrderTape): string => (t.whole ? said(say(t)) : uiText('{0}(일부)').replace('{0}', () => said(say(t))));
  const covered = (p: OrderPart, sides: readonly number[]): number => sides.reduce((n, k) => n + (p.sides[k]!.some((t) => t.whole) ? 1 : 0), 0);
  const cell = ({ what, text = '' }: OrderColumn, line: Line): Cell => {
    const { p } = line[0]!;
    const units = line.map((x) => x.u);
    if (what === 'no') { const l = uniq(line.map((x) => x.p.no)).sort((a, b) => a - b); return l.length > 1 ? l.join(', ') : l[0]!; }
    // 이름은 부품 목록에 적은 차례대로
    if (what === 'name') {
      const by = new Map<OrderPart, Set<number>>();
      for (const x of line) by.set(x.p, (by.get(x.p) ?? new Set()).add(x.who));
      return uniq([...by].flatMap(([o, own]) => o.names.filter((_, i) => own.has(i)))).map(shown).join(' / ');
    }
    if (what === 'furn') {
      const [l, loose] = [units.flatMap((u) => (u ? [u.no] : [])), units.filter((u) => !u).length];
      const nos = uniq(l);
      if (nos.length === 1 && !loose) return nos[0]!;
      if (!nos.length) return about.split ? uiText(NONE) : '';
      const many = new Map<number, number>();
      for (const no of l) many.set(no, (many.get(no) ?? 0) + 1);
      const times = (n: number): string => (n > 1 ? ` × ${n}` : '');
      return [...[...many].map(([no, n]) => `${no}${times(n)}`), ...(loose ? [`${uiText(NONE)}${times(loose)}`] : [])].join(', ');
    }
    if (what === 'suite') return uniq(units.flatMap((u) => (u ? [u.name] : []))).join(' / ');
    if (what === 'mat') return matOf(p);
    if (what === 'thick') return len(p.size[2]);
    if (what === 'long' || what === 'wide') return len(p.size[what === 'long' ? 0 : 1]);
    if (what === 'sawLong' || what === 'sawWide') return p.cut ? len(p.cut[what === 'sawLong' ? 0 : 1]) : '';
    if (what === 'unit') return unit;
    if (what === 'count') return units.length;
    if (what === 'grain') return p.grain === 'cross' ? uiText('폭 방향') : p.grain ? form.grain || uiText('길이 방향') : form.free || uiText('방향 상관없음');
    if (what === 'longs' || what === 'shorts') return covered(p, what === 'longs' ? [2, 3] : [0, 1]);
    if (what === 'tape') return uniq(p.tapes.map(named)).join(' / ');
    if (what === 'holes' || what === 'grooves') return p[what];
    if (what === 'note') return p.notes.join(' · ');
    if (what === 'text') return /^(?:0|[1-9]\d{0,14})$/.test(text) ? Number(text) : text;
    if (what === 'blank') return '';
    const l = p.sides[EDGED.indexOf(what)]!;
    return l.length === 1 && l[0]!.whole ? say(l[0]!) : l.map(some).join(' / ');
  };

  const out = [...sheets.values()].sort((a, b) => compare(a.key, b.key)).map(({ name, lines: l }) => {
    let mine: Line[] = l;
    if (form.lines === 'same') {
      const by = new Map<string, Line>();
      for (const x of l) {
        const { p } = x[0]!;
        const key = JSON.stringify([p.bar, matOf(p), p.size[2], ...form.cols.filter((c) => !WHO.includes(c.what)).map((c) => cell(c, x))]);
        const had = by.get(key);
        if (had) for (const y of x) had.push(y);
        else by.set(key, [...x]);
      }
      mine = [...by.values()].map((x) => x.sort(byNo));
    }
    return { name, rows: mine.map((x) => form.cols.map((c) => cell(c, x))), counts: mine.map((x) => x.length), lines: mine };
  });

  // 서식대로는 적지 못하는 것
  const warns: string[] = [];
  const kinds = (on: (p: OrderPart) => boolean): number => own.reduce((n, p) => n + (on(p) ? 1 : 0), 0);
  const pieces = (on: (p: OrderPart) => boolean): number => all.reduce((n, p) => n + (on(p) ? p.each.length : 0), 0);
  const any = (...l: Field[]): boolean => l.some((x) => has.has(x));
  const edgy = any(...EDGED, 'longs', 'shorts');
  if (form.parts !== 'all') { const n = pieces((p) => p.bar !== (form.parts === 'bar')); if (n) warns.push(form.parts === 'flat' ? `각재 ${fmtCount(n)}개는 넣지 않습니다.` : `판 ${fmtCount(n)}개는 넣지 않습니다.`); }
  const many = has.has('count') ? 0 : out.reduce((n, s) => n + s.counts.filter((c) => c > 1).length, 0);
  if (many) warns.push(`「개수」 칸이 없는데 부품이 둘 넘게 든 줄이 ${fmtCount(many)}개 있습니다.`);
  const mixed = (l: readonly Line[]): boolean => (!has.has('mat') && new Set(l.map((x) => matOf(x[0]!.p))).size > 1) || (!has.has('thick') && new Set(l.map((x) => len(x[0]!.p.size[2]))).size > 1);
  if (out.some((s) => mixed(s.lines))) warns.push('재질이나 두께가 다른 부품이 한 시트에 있는데 그것을 적는 칸이 없습니다.');
  else if (out.length > 1 && (split === 'mat' ? mixed(out.flatMap((s) => s.lines)) : !any('furn', 'suite'))) warns.push('CSV에는 시트가 없습니다. 재질과 두께, 가구를 적는 칸이 없으면 CSV에서는 어느 시트의 줄인지 알 수 없습니다.');
  if (form.lines === 'furn' && split !== 'furn' && about.split && !any('furn', 'suite')) warns.push('가구마다 줄을 나눴는데 어느 가구의 것인지 적는 칸이 없습니다.');
  if (any('sawLong', 'sawWide')) {
    const lost = kinds((p) => !p.cut);
    if (lost) warns.push(`재단 크기를 셈하지 못한 부품 ${fmtCount(lost)}종은 재단 길이와 폭을 비웠습니다. 까닭은 「부품」 목록에 있습니다.`);
    if (about.taped && !about.cutting && kinds((p) => p.tapes.length > 0)) warns.push('테이프의 두께를 넣지 않아 재단 크기가 마감 크기와 같습니다. 두께는 「옆면 재질과 엣지」에서 넣습니다.');
  }
  const sizes = (p: OrderPart): number[] => [...(has.has('long') ? [p.size[0]] : []), ...(has.has('wide') ? [p.size[1]] : []), ...(has.has('thick') ? [p.size[2]] : []), ...(p.cut && has.has('sawLong') ? [p.cut[0]] : []), ...(p.cut && has.has('sawWide') ? [p.cut[1]] : [])];
  const off = kinds((p) => sizes(p).some((v) => Math.abs(len(v) * per - v) > 0.05 + 1e-6));
  if (off) warns.push(`반올림해 크기가 0.05 mm보다 많이 달라진 부품이 ${fmtCount(off)}종 있습니다.`);
  if (edgy && about.rimmed && !about.taped) warns.push('엣지로 고른 재질이 없어 엣지 칸이 비었습니다. 「옆면 재질과 엣지」에서 고르세요.');
  if (!edgy && kinds((p) => p.tapes.length > 0)) warns.push('엣지를 붙일 부품이 있는데 어느 변인지 적는 칸이 없습니다.');
  const partly = edgy ? kinds((p) => p.sides.some((l) => l.some((t) => !t.whole))) : 0;
  if (partly) warns.push(`변의 일부에만 엣지가 있는 부품이 ${fmtCount(partly)}종 있습니다. 변의 칸에는 「(일부)」를 붙이고, 변의 수에는 넣지 않습니다.`);
  if (form.edge === 'thick' && any(...EDGED) && kinds((p) => p.sides.some((l) => l.some((t) => !t.thick)))) warns.push('두께를 넣지 않은 테이프는 재질의 이름을 적었습니다.');
  if (any('furn', 'suite') && !about.split) warns.push('가구가 하나뿐이거나 나누지 못한 모형이라 가구의 칸이 비었습니다.');
  const mute = has.has('note') ? 0 : kinds((p) => p.notes.length > 0);
  if (mute) warns.push(`비고에 적을 것이 있는 부품이 ${fmtCount(mute)}종 있는데 「비고」 칸이 없습니다.`);
  return { head: form.cols.map(headOf), sheets: out.map(({ name, rows, counts }) => ({ name, rows, counts })), count: own.reduce((n, p) => n + p.each.length, 0), warns };
}
