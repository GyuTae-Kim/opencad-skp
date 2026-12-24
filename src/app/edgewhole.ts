/**
 * 583차: 엣지로 고른 재질을 변의 일부에만 칠한 데를 사람이 「그 변 모두」로 정한 것(순수 셈) — edgeview.ts가 목록에 입히고, 목록·치수·이름표·DXF·CSV·붙는 자리·앞 판과의 견줌이 모두 입힌 것을 쓴다.
 *
 * - 테이프는 대개 변 하나에 끝까지 붙이지만, 모형에는 다른 판에 가려지는 데를 빼고 칠하거나 조금 모자라게 칠한 것이 흔하다. 어느 쪽인지는 파일에 없으므로 앱이 정하지 않고, 사람이 정한 변만 바꾼다. 정한 것이 없으면 받은 목록을 그대로 돌려준다
 * - 변 하나는 윤곽의 토막 하나다. 끝까지 파내 윤곽이 꺾인 데는 저마다 다른 변이다(rims.ts). 정하면 그 변의 길이와 두께 모두에 그 재질만 있는 것이 된다: 거기의 다른 재질은 테이프 아래에 가려지는 것으로 보고 뺀다
 * - 알아보는 것(지문)은 재질의 이름과 부품의 크기, 변의 길이, 칠한 구간이다. 그래서 같은 부품은 모두, 거울 짝과 뒤집어 놓은 것, 크기와 칠한 자리가 같은 다른 부품까지 함께 정해지고, 파일을 다시 열거나 다른 데를 고친 판을 열어도 남는다. 크기나 칠한 자리가 바뀌면 다시 정한다
 * - 한 변에서 둘을 정해 두었으면 더 길게 칠한 것 하나만 쓴다(화면에서는 하나를 고르면 다른 하나가 꺼진다). 변이 낱개마다 다른 부품은 묻지 않는다
 * - 앞 판과의 견줌: 짝은 워커가 모형 그대로 짓는다(convert/versus.ts). 지금 판에서 정한 변은 앞 판의 같은 변도 모두인 것으로 본다. 한 판만 넓히면 그림이 아니라 정한 것 때문에 「달라짐」이 된다. 앞 판의 그 변에 그 재질이 아예 없으면 그대로 「없음 → 변 모두」다.
 *   앞 판의 변이 저마다의 지문으로 정해져 있으면 그것도 쓴다. 그러고 나서 달라진 것이 없으면 「옆면 재질만 다른 부품」에서 「그대로인 부품」(개수가 다르면 「개수만 다른 부품」)으로 옮긴다
 */
import type { Seg } from '../convert/dxf';
import { lotMark } from './neststore';
import { alikeKinds, facings, seatsOf } from './platetext';
import type { PlateJoin, PlateList, PlateLoop, PlateRim, PlateRimSpan, PlateRow, PlateTouch, PlateVersus, VersusItem } from './protocol';

/** 이보다 짧은 빈틈은 글에서도 끝까지로 적는다(platetext.ts rimSaid) */
const GAP = 0.15;
/** 0.1 mm 칸으로. 칸의 경계를 1/64인치의 배수와 0.05 mm의 배수에서 비켜 둔다: 같은 부품이 마지막 자리의 오차로 다른 칸에 들지 않게 */
const cell = (mm: number): number => Math.floor(mm * 10 + 0.5078125);
const round = (v: number): number => Number(v.toFixed(3));

type Run = { from: number; to: number; thin?: true };
/** 한 재질을 일부에만 칠한 변. seg: 윤곽의 몇째 토막, len: 칠한 길이(mm) */
export interface SomeEdge {
  seg: number;
  mat: string;
  side: PlateRimSpan['side'];
  edge: number;
  len: number;
  thin: boolean;
  key: string;
}
/** 변 하나에 칠한 구간들 → 일부면 지문과 길이. 끝까지 칠했으면 null */
function partOf(mat: string, size: readonly number[], edge: number, runs: readonly Run[]): Pick<SomeEdge, 'len' | 'thin' | 'key'> | null {
  const len = runs.reduce((s, r) => s + r.to - r.from, 0);
  const thin = runs.some((r) => r.thin);
  if (!thin && runs.length < 2 && edge - len < GAP) return null;
  const said = (flip: boolean): string =>
    runs
      .map((r): Run => (flip ? { ...r, from: edge - r.to, to: edge - r.from } : r))
      .sort((a, b) => a.from - b.from)
      .map((r) => `${cell(r.from)}-${cell(r.to)}${r.thin ? '!' : ''}`)
      .join();
  // 어느 끝에서 쟀는지는 그 판을 놓은 쪽일 뿐이다
  const [a, b] = [said(false), said(true)];
  return { len, thin, key: lotMark([mat, ...size.map(cell), cell(edge), a < b ? a : b].join('|')) };
}
/** 일부에만 칠한 변들. 낱개마다 다르면 묻지 않는다 */
export function someEdges(rims: readonly PlateRim[] | undefined, size: readonly number[], chosen: ReadonlySet<string>): SomeEdge[] {
  if (!rims || rims.some((r) => r.vary || r.mixed)) return [];
  return rims.flatMap(({ mat, spans }) => {
    if (!chosen.has(mat)) return [];
    const by = new Map<number, PlateRimSpan[]>();
    for (const s of spans) if (s.on) by.set(s.on[0], [...(by.get(s.on[0]) ?? []), s]);
    return [...by].flatMap(([seg, l]) => {
      const { edge, side } = l[0]!;
      const x = partOf(mat, size, edge, l.map(({ on, thin }) => ({ from: on![1] * edge, to: on![2] * edge, ...(thin ? { thin } : {}) })));
      return x ? [{ seg, mat, side, edge, ...x }] : [];
    });
  });
}
/** 변마다 쓸 것 하나: 더 길게 칠한 것 */
export function taking<T extends Pick<SomeEdge, 'seg' | 'mat' | 'len'>>(l: readonly T[]): Map<number, T> {
  const by = new Map<number, T>();
  for (const x of l) {
    const y = by.get(x.seg);
    if (!y || x.len > y.len + 1e-3 || (x.len > y.len - 1e-3 && x.mat < y.mat)) by.set(x.seg, x);
  }
  return by;
}

/** 정한 변을 끝까지로. outline: 그 줄의 윤곽(없으면 칠한 선만 남긴다 — 글에는 쓰지 않는다) */
function whole<R extends Pick<PlateRow, 'rims' | 'edges' | 'count'>>(row: R, by: ReadonlyMap<number, Pick<SomeEdge, 'mat'>>, outline?: readonly Seg[]): R {
  if (!by.size) return row;
  const gone = new Set<string>();
  const rims = (row.rims ?? []).flatMap((r): PlateRim[] => {
    if (!r.spans.some((s) => s.on && by.has(s.on[0]))) return [r];
    const { around: _, ...rest } = r;
    const done = new Set<number>();
    const spans = r.spans.flatMap((s): PlateRimSpan[] => {
      const seg = s.on?.[0];
      if (seg === undefined || !by.has(seg)) return [s];
      if (by.get(seg)!.mat !== r.mat || done.has(seg)) return [];
      done.add(seg);
      const own = r.spans.filter((x) => x.on?.[0] === seg);
      return [{ side: s.side, edge: s.edge, len: s.edge, ...(own.some((x) => x.slant) ? { slant: true as const } : {}), on: [seg, 0, 1], segs: outline?.[seg] ? [outline[seg]] : own.flatMap((x) => x.segs) }];
    });
    if (!spans.length && !r.inner) {
      gone.add(r.mat);
      return [];
    }
    const sum = spans.reduce((s, x) => s + x.len, 0);
    const around = !!r.girth && Math.abs(sum - r.girth) < 0.01 && !spans.some((s) => s.thin);
    const len = around ? r.girth! : round(sum);
    return [{ ...rest, len, all: round(r.all + (len - r.len) * row.count), spans: spans.sort((a, b) => a.side - b.side || b.edge - a.edge || b.len - a.len), ...(around ? { around } : {}) }];
  });
  rims.sort((a, b) => b.len - a.len || (b.inner ?? 0) - (a.inner ?? 0) || (a.mat < b.mat ? -1 : 1));
  return { ...row, rims, edges: row.edges.filter((m) => !gone.has(m)) };
}

/** 붙는 자리의 판 하나: 정한 변에 닿았으면 그 재질만 */
function touched(l: readonly PlateTouch[], size: readonly number[], on: (x: SomeEdge) => boolean): string[] | null {
  let any = false;
  const mats = l.flatMap(({ edge, mats, spans }, seg) => {
    const some = [...new Set(spans.map((s) => s.mat))].flatMap((mat): SomeEdge[] => {
      const x = partOf(mat, size, edge, spans.flatMap((s) => (s.mat === mat ? [{ ...s, from: s.from * edge, to: s.to * edge }] : [])));
      return x ? [{ seg, mat, side: 4, edge, ...x }] : [];
    });
    const got = taking(some.filter(on)).get(seg);
    if (got) any = true;
    return got ? [got.mat] : mats;
  });
  return any ? [...new Set(mats)] : null;
}
/** 목록에 입힌다. 정한 변이 없으면 받은 목록 그대로. chosen: 엣지로 고른 재질, on: 정한 것의 지문 */
export function wholeList(list: PlateList, shapes: readonly (readonly PlateLoop[])[], chosen: ReadonlySet<string>, on: (key: string) => boolean): PlateList {
  const rows = list.rows.map((r, i) => (r.bar || !r.rims ? r : whole(r, taking(someEdges(r.rims, r.size, chosen).filter((x) => on(x.key))), shapes[i]?.find((l) => l.layer === 'OUTLINE')?.segs)));
  if (rows.every((r, i) => r === list.rows[i])) return list;
  const mats = (j: PlateJoin, k: 'a' | 'b'): string[] | null => {
    const row = j[k][0];
    return j.some?.[k] && rows[row] !== list.rows[row] ? touched(j.some[k], rows[row]!.size, (x) => chosen.has(x.mat) && on(x.key)) : null;
  };
  const joins = list.joins?.map((j): PlateJoin => {
    const [a, b] = [mats(j, 'a'), mats(j, 'b')];
    if (!a && !b) return j;
    const [p, q] = [a ?? j.rims?.a ?? [], b ?? j.rims?.b ?? []];
    return { ...j, rims: { ...(p.length ? { a: p } : {}), ...(q.length ? { b: q } : {}) } };
  });
  return { ...list, rows, ...(joins ? { joins } : {}) };
}

/** 앞 판과 견준 줄. old: 정한 변을 입힌 앞 판의 부품(지금 판에서 본 쪽으로) */
export type WholeItem = VersusItem & { old?: PlateRow };
/** 지금 판에서 정한 변 가운데 앞 판의 같은 변(재질과 쪽이 같고 길이가 가장 가까운 것)을 찾아 함께 넓힌다 */
function follow(rims: readonly PlateRim[], old: PlateRow, now: readonly SomeEdge[], edging: ReadonlySet<string>, on: (key: string) => boolean, laid: boolean, grown: readonly number[] = []): PlateRow {
  const some = someEdges(rims, old.size, edging);
  const own = some.filter((x) => on(x.key));
  const more = now.flatMap((x) => {
    // 584차: 크기가 바뀐 판에서 같은 변의 길이는 그대로거나 판이 바뀐 만큼 다르다. 따낸 데로 한쪽이 여러 변으로 나뉜 판에서 그 가운데 다른 변을 넓히지 않게
    const like = some.filter((y) => y.mat === x.mat && (laid ? y.seg === x.seg : y.side === x.side && grown.some((d) => Math.abs(Math.abs(y.edge - x.edge) - d) < GAP)));
    return like.length ? [like.reduce((m, y) => (Math.abs(y.edge - x.edge) < Math.abs(m.edge - x.edge) ? y : m))] : [];
  });
  // 지금 판에서 정한 것이 먼저다
  return whole({ ...old, rims: [...rims] }, new Map([...taking(own), ...more.map((x): [number, SomeEdge] => [x.seg, x])]));
}
/** 크기나 윤곽이 달라 포개지 못한 짝: 앞 판을 뒤집거나 돌려 읽는 쪽마다 넓혀 보고, 지금 판과 칠한 변이 가장 덜 다른 쪽으로 */
function read(a: PlateRow, raw: PlateRow, b: PlateRow, now: readonly SomeEdge[], edging: ReadonlySet<string>, on: (key: string) => boolean, ways?: readonly number[]): PlateRow {
  const has = seatsOf(b.rims ?? []);
  const grown = [0, ...[0, 1].flatMap((i) => [0, 1].map((j) => Math.abs(a.size[i]! - raw.size[j]!)))];
  let best: { row: PlateRow; off: number } | null = null;
  for (const rims of facings(a, raw, ways)) {
    const row = follow(rims, a, now, edging, on, false, grown);
    const own = seatsOf(row.rims!);
    const off = [...own].filter((x) => !has.has(x)).length + [...has].filter((x) => !own.has(x)).length;
    if (!best || off < best.off) best = { row, off };
  }
  return best!.row;
}
const ORDER: readonly VersusItem['what'][] = ['cut', 'drill', 'edge', 'new', 'gone', 'unsure', 'count', 'same'];
/** 옆면 재질이 같은가: 재질마다 변의 쪽과 길이, 안쪽 구멍의 둘레 */
function sameRims(a: readonly PlateRim[], b: readonly PlateRim[]): boolean {
  if (a.length !== b.length) return false;
  return a.every((x) => {
    const y = b.find((r) => r.mat === x.mat);
    const near = (p: number, q: number): boolean => Math.abs(p - q) < GAP;
    return !!y && x.spans.length === y.spans.length && near(x.inner ?? 0, y.inner ?? 0) && x.spans.every((s) => y.spans.some((t) => (s.on && t.on ? s.on[0] === t.on[0] && near(s.on[1] * s.edge, t.on[1] * t.edge) && near(s.on[2] * s.edge, t.on[2] * t.edge) : s.side === t.side) && near(s.len, t.len) && !!s.thin === !!t.thin));
  });
}
/** 옆면 재질의 이름이 모두 같은가 */
function alikeMats(a: PlateRow, b: PlateRow): boolean {
  const [p, q] = [a, b].map((r) => new Set([...(r.rims ?? []).map((x) => x.mat), ...r.edges])) as [Set<string>, Set<string>];
  return p.size === q.size && [...p].every((m) => q.has(m));
}
/** 견준 것에 입힌다. 달라진 줄이 없으면 받은 것 그대로. from: 입힌 뒤의 줄마다 받은 것의 몇째였나. rows: 모형 그대로의 지금 부품, wide: 입힌 것 */
export function wholeVersus(v: PlateVersus, rows: readonly PlateRow[], wide: readonly PlateRow[], edging: ReadonlySet<string>, on: (key: string) => boolean): { v: PlateVersus; from: readonly number[]; any: boolean } {
  let any = false;
  const items = v.items.map((x): WholeItem => {
    const [p, q] = [x.was[0], x.now[0]];
    if (!p || !q || x.what === 'unsure' || x.what === 'same' || x.what === 'count') return x;
    const [a, raw, b] = [v.rows[p.row]!, rows[q.row]!, wide[q.row]!];
    if (a.bar || raw.bar) return x;
    const now = raw === b ? [] : [...taking(someEdges(raw.rims, raw.size, edging).filter((y) => on(y.key))).values()];
    if (!now.length && !someEdges(a.rims, a.size, edging).some((y) => on(y.key))) return x;
    any = true;
    const flat = !x.diff?.size && !x.diff?.thick && !x.diff?.form;
    // 옆면 재질까지 포개진 짝은 앞 판의 것이 지금 판의 것과 같다
    const old = x.rims ? follow(x.rims, a, now, edging, on, true) : flat && x.spots && !x.diff?.edges ? { ...a, rims: b.rims, edges: b.edges } : read(a, raw, b, now, edging, on, x.ways);
    // 어느 쪽으로 읽었는지까지 정한 것이다(글에서 다시 뒤집어 보지 않게)
    // 585차: 두께의 다른 쪽에 칠한 변 가운데 정하고도 남은 것
    const { halves: apart, ...given } = x;
    const halves = apart?.filter((seg) => b.rims?.some((r) => r.spans.some((s) => s.thin && s.on?.[0] === seg)));
    const out: WholeItem = { ...given, ...(halves?.length ? { halves } : {}), old, rims: old.rims ?? [], ...(x.ways ? { ways: [0] } : {}) };
    if (!flat && !x.rims) {
      // 포개 보지 못한 짝은 옆면 재질의 이름과 칠한 꼴만 견준 것이다(convert/versus.ts): 입힌 것으로 다시 본다
      const { edges, ...diff } = x.diff!;
      return { ...out, diff: !alikeMats(old, b) || (edges && !alikeKinds(old.rims, b.rims)) ? { ...diff, edges: true } : diff };
    }
    if (!x.diff?.edges || !x.rims || !sameRims(old.rims!, b.rims ?? [])) return out;
    // 584차: 받은 것부터 변과 길이가 같았으면 두께의 어느 쪽을 칠했는지가 다른 것이다. 그런 변이 남아 있으면 그대로 다르다
    // 585차: 어느 변이 그런지는 워커가 알려 준다(halves). 다른 변도 함께 달라졌으면 받은 것만으로는 알 수 없어, 그 변을 「그 변 모두」로 정하고 나면 「그대로」로 적었다
    if (halves?.length || (!apart && sameRims(x.rims, raw.rims ?? []) && b.rims?.some((r) => r.spans.some((s) => s.thin)))) return out;
    // 홈의 벽처럼 변이 아닌 데의 재질이 다르면 그대로 다르다
    const hid = (m: string, r: PlateRow): boolean => !!r.rims?.some((y) => y.mat === m);
    const [e0, e1] = x.edges ?? [[], []];
    if ([...e0.filter((m) => !e1.includes(m)).map((m) => hid(m, a)), ...e1.filter((m) => !e0.includes(m)).map((m) => hid(m, raw))].includes(false)) return out;
    const { edges: _, ...diff } = x.diff;
    const { rims: _r, edges: _e, ...rest } = out;
    if (x.what !== 'edge') return { ...rest, diff };
    const n = (l: readonly { n: number }[]): number => l.reduce((s, y) => s + y.n, 0);
    const { diff: _d, by: _b, lines, ...kept } = rest;
    // 그대로인 것은 앞 판의 부품을 겹쳐 그리지 않는다
    return n(x.was) === n(x.now) ? { ...kept, what: 'same' } : { ...kept, what: 'count', ...(lines ? { lines } : {}) };
  });
  if (!any) return { v, from: v.items.map((_, i) => i), any };
  const row = (x: VersusItem): number => (x.now[0] ?? x.was[0])!.row;
  const from = items.map((_, i) => i).sort((i, j) => ORDER.indexOf(items[i]!.what) - ORDER.indexOf(items[j]!.what) || row(items[i]!) - row(items[j]!) || i - j);
  return { v: { ...v, items: from.map((i) => items[i]!) }, from, any };
}
