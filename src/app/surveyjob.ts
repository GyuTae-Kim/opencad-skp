/**
 * 626차: 가구마다의 답을 한 줄로 모은다(DOM 없음) — 만들기 전 점검 · 경첩 · 쇼바 · 레일 · 선반의 휨 · 넘어짐 · 벽과의 맞음 · 재단과 철물의 빠진 값. 저마다의 화면(checkview.ts · hingeview.ts · railview.ts · fitview.ts)이 낸 말(Told)을 가구마다 나눠 담을 뿐 새로 셈하지 않는다. 화면은 surveyview.ts, 종이와 CSV는 surveypaper.ts다.
 * 전에는 저마다 다른 화면에 있어, 고객에게 넘기기 전에 무엇을 보았고 무엇을 보지 않았는지 알 수 없었다.
 *
 * - 답은 넷이다: 살필 것(look) · 보지 않은 것이 있음(blind) · 넣은 값에서 살필 것 없음(ok) · 해당 없음(none). 하나라도 보지 않았으면 ok가 아니다. 값을 넣지 않은 것, 셈에서 빠진 부품, 끈 갈래, 실패한 셈이 모두 보지 않은 것이다
 * - 살필 것이 있어도 보지 않은 것을 함께 말한다. none은 볼 것이 정말 없을 때(문이 없는 장의 경첩)만이다
 * - 두 가구에 걸친 것(서로 파고든 판)은 두 줄에 모두 적고, 어느 가구에도 들지 않은 부품의 것은 줄을 따로 둔다
 * - 일의 양: 화면들이 한 말의 수
 */
import type { Find } from './checkjob';
import { fileText as F, joinMixed, type Mixed, mix } from './filetext';
import { fmtCount } from './format';
import type { Unit } from './furnview';
import { mixText } from './i18n';

export const KINDS = { check: '만들기 전 점검', hinge: '경첩', stay: '쇼바', rail: '레일', sag: '선반의 휨', tip: '넘어짐', wall: '벽과의 맞음', blank: '재단과 철물의 빠진 값', seat: '가전의 자리', hang: '벽에 거는 고정', lamp: '가구 속의 조명', drop: '위에서 놓는 기구' } as const;
export type Kind = keyof typeof KINDS;
export const ALL = Object.keys(KINDS) as Kind[];
const PLAIN = { ok: '살필 것 없음', none: '해당 없음' } as const;
export type State = 'look' | 'blind' | keyof typeof PLAIN;
/** 누르면 갈 데: 어느 화면의 어느 줄이나 칸 */
export interface Goto {
  view: 'check' | 'hinge' | 'rail' | 'fit' | 'niche' | 'hang' | 'light' | 'drop' | 'edges' | 'furn' | 'goods' | 'nest' | 'bars';
  /** 그 화면이 줄이나 칸을 찾는 열쇠 */
  key?: string;
  find?: Find;
  place?: number;
}
export interface Item {
  /** 무엇이(부품의 이름). 빈 목록이면 가구 전체다 */
  names: readonly Mixed[];
  text: Mixed;
  go: Goto;
}
/** 화면 하나가 가구 하나의 한 갈래에 대해 한 말. n: 본(볼) 것의 수. unit이 undefined면 모든 가구, null이면 가구를 나누지 않은 모형 */
export interface Told {
  unit: Unit | null | undefined | 'loose';
  kind: Kind;
  n?: number;
  finds?: readonly Item[];
  blinds?: readonly Item[];
  /** 견주지 않은 것 가운데 넣지 않아도 되는 값의 것 */
  notes?: readonly Mixed[];
  /** 경첩이나 레일일 수도 있는 작은 것이 이 가구에 있다 */
  unsure?: true;
}
export interface Cell {
  n: number;
  finds: Item[];
  blinds: Item[];
  notes: Mixed[];
}
export interface Row {
  unit: Unit | null | 'loose';
  cells: Record<Kind, Cell>;
}
/** 627차: 모은 현장(pool.ts)에 담는 꼴: 가구 번호(나누지 않았으면 0, 어느 가구에도 들지 않은 부품이면 −1)와, 갈래마다(ALL의 차례) 살필 것과 보지 않은 것의 수, 볼 것이 있었나. 말은 언어마다 다르므로 담지 않는다 */
export type Brief = [unit: number, cells: [look: number, blind: number, any: 0 | 1][]];
export const briefOf = (rows: readonly Row[]): Brief[] => rows.map((r) => [r.unit === 'loose' ? -1 : (r.unit?.no ?? 0), ALL.map((k) => { const c = r.cells[k]; return [c.finds.length, c.blinds.length, c.n ? 1 : 0]; })]);
/** 표의 짧은 이름과 기호의 뜻 */
export const SHORT: Readonly<Record<Kind, string>> = { check: '점검', hinge: '경첩', stay: '쇼바', rail: '레일', sag: '휨', tip: '넘어짐', wall: '벽', blank: '빠진 값', seat: '가전', hang: '벽걸이', lamp: '조명', drop: '기구' };
export const LEGEND = '●는 살필 것, ?는 보지 않은 것이 있음, ✓는 넣은 값에서 살필 것이 없음, –는 해당하는 것이 없음입니다.';
export const LOOSE = '어느 가구에도 들지 않은 부품';
export const signOf = (look: number, blind: number, s: State): string => (s === 'ok' ? '✓' : s === 'none' ? '–' : [look ? `●${fmtCount(look)}` : '', blind ? `?${fmtCount(blind)}` : ''].filter(Boolean).join('\u00a0'));
export const stateOf = (c: Cell): State => (c.finds.length ? 'look' : c.blinds.length ? 'blind' : c.n ? 'ok' : 'none');
const sameGo = (a: Goto, b: Goto): boolean => a.view === b.view && a.find === b.find;
/** 모은 말과, 이미 이은 이름들: 재질이 없는 판 수천 장도 한 말이라 이름마다 다시 훑지 않는다 */
type Texts = Map<string, { item: Item & { names: Mixed[] }; known: Set<string> }>;
/** 같은 말끼리 모은다: 이름을 잇는다 */
function gather(to: Item[], x: Item, texts: Texts): void {
  const key = `${mixText(x.text)}\n${x.names.length ? 1 : 0}`;
  let had = texts.get(key);
  if (!had || !sameGo(had.item.go, x.go)) {
    had = { item: { ...x, names: [] }, known: new Set() };
    texts.set(key, had);
    to.push(had.item);
  }
  for (const m of x.names) { const name = mixText(m); if (!had.known.has(name)) { had.known.add(name); had.item.names.push(m); } }
}
/** 가구마다의 줄. units가 비었으면 모형 전체가 한 줄이다 */
export function rowsOf(units: readonly Unit[], told: readonly Told[]): Row[] {
  const fresh = (unit: Row['unit']): Row => ({ unit, cells: Object.fromEntries(ALL.map((k): [Kind, Cell] => [k, { n: 0, finds: [], blinds: [], notes: [] }])) as Record<Kind, Cell> });
  const rows = new Map<Row['unit'], Row>((units.length ? units : [null]).map((u) => [u, fresh(u)]));
  const every = [...rows.values()];
  const loose = fresh('loose');
  const seen = new Map<Cell, { by: [Texts, Texts]; notes: Set<string> }>();
  for (const t of told) for (const row of t.unit === undefined ? every : [t.unit === 'loose' ? loose : (rows.get(t.unit) ?? loose)]) {
    const c = row.cells[t.kind];
    const { by, notes } = seen.get(c) ?? { by: [new Map(), new Map()], notes: new Set<string>() };
    seen.set(c, { by, notes });
    c.n += t.n ?? 0;
    for (const x of t.finds ?? []) gather(c.finds, x, by[0]);
    for (const x of t.blinds ?? []) gather(c.blinds, x, by[1]);
    for (const m of t.notes ?? []) { const say = mixText(m); if (!notes.has(say)) { notes.add(say); c.notes.push(m); } }
  }
  // 볼 것이 없다는 말은 문이나 서랍을 알아보지 못했을 까닭이 없을 때만 한다
  for (const unit of new Set(told.flatMap((t) => (t.unsure ? [t.unit] : [])))) {
    const row = unit === undefined || unit === 'loose' ? undefined : rows.get(unit);
    if (!row) continue;
    const none = (k: Kind): boolean => stateOf(row.cells[k]) === 'none';
    for (const kind of [...(none('hinge') ? (['hinge', 'stay'] as const) : []), ...(none('rail') ? (['rail'] as const) : [])]) if (none(kind)) row.cells[kind].blinds.push({ names: [], text: [kind !== 'rail' ? '문을 찾지 못함: 나무 조각인지 철물인지 모르는 작은 것이 경첩이면 「철물 목록」에서 고르세요' : '서랍을 찾지 못함: 나무 조각인지 철물인지 모르는 작은 것이 레일이면 「철물 목록」에서 고르세요'], go: { view: 'goods' } });
  }
  return ALL.some((k) => loose.cells[k].finds.length || loose.cells[k].blinds.length) ? [...every, loose] : every;
}
/** 먼저 넣을 값: 보지 않은 까닭이 같은 것끼리, 많은 가구의 것부터 */
export function missing(rows: readonly Row[]): { kind: Kind; text: Mixed; go: Goto; rows: number }[] {
  const by = new Map<string, { kind: Kind; text: Mixed; go: Goto; rows: number }>();
  for (const r of rows) for (const k of ALL) for (const x of r.cells[k].blinds) {
    const key = `${k} ${mixText(x.text)}`;
    const had = by.get(key);
    if (had) had.rows++;
    else by.set(key, { kind: k, text: x.text, go: x.go, rows: 1 });
  }
  return [...by.values()].sort((a, b) => b.rows - a.rows);
}
/** 이름은 셋까지 */
const NAMED = 3;
export const itemText = ({ names, text }: Item): Mixed => (names.length ? mix`${F(mixText(joinMixed([...names.slice(0, NAMED), ...(names.length > NAMED ? [[`외 ${fmtCount(names.length - NAMED)}개`]] : [])], ', ')))}: ${F(mixText(text))}` : text);
/** 칸 하나의 답: 「살필 것 2 · 보지 않은 것 1」 */
export const cellText = (c: Cell): Mixed => sayOf(c.finds.length, c.blinds.length, stateOf(c));
export const sayOf = (look: number, blind: number, s: State): Mixed => {
  const dark: Mixed = [`보지 않은 것 ${fmtCount(blind)}가지`];
  return s === 'look' ? joinMixed([[`살필 것 ${fmtCount(look)}가지`], ...(blind ? [dark] : [])]) : s === 'blind' ? dark : [PLAIN[s]];
};
/** 모두의 수: 살필 것이 있는 줄, 보지 않은 것이 있는 줄, 둘 다 없는 줄 */
export function sumOf(rows: readonly Row[]): { look: number; blind: number; ok: number } {
  const has = (r: Row, k: 'finds' | 'blinds'): boolean => ALL.some((x) => r.cells[x][k].length > 0);
  return { look: rows.filter((r) => has(r, 'finds')).length, blind: rows.filter((r) => has(r, 'blinds')).length, ok: rows.filter((r) => !has(r, 'finds') && !has(r, 'blinds')).length };
}
