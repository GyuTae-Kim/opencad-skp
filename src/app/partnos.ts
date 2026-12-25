/**
 * 594차: 이미 뽑은 이름표와 도면의 부품 번호를 고친 파일에서도 이어 간다(DOM 없음). 적고 찾는 것은 keep.ts, 부르는 것은 furnview.ts, 적힌 번호를 읽는 것은 partno.ts다.
 *
 * 작업장은 판을 자르고 이름표를 붙인 뒤에 설계가 바뀐 파일을 다시 받는다. 전에는 번호가 목록의 차례라 판 하나만 끼어도 뒤의 번호가 모두 밀려, 붙어 있는 이름표의 14가 오늘 표의 14가 아니었다. 결정:
 * - 번호는 종이나 파일로 뽑은 때부터 기억한다. 뽑지 않은 번호는 아무도 갖고 있지 않으므로 처음처럼 목록의 차례다
 * - 그대로인 부품은 같은 번호다. 그대로인지는 두 판 견주기의 「그대로인 부품」과 같은 셈(convert/alike.ts)으로 가린다: 이름과 놓인 자리는 보지 않고, 구멍 하나만 더해도 다른 부품이다
 * - 달라졌거나 새로 생긴 부품은 지금까지 쓴 가장 큰 번호의 다음부터다. 없어진 번호는 다른 부품에 주지 않는다. 지웠던 부품이 돌아오면 전의 번호다
 * - 이름표의 「몇째/모두」는 지금 목록의 것이다. 같은 번호의 부품은 서로 바꿔도 같으므로 몇째를 앞의 것과 잇지 않고, 개수가 달라진 번호를 앞의 개수와 함께 말한다
 * - 같은 파일에서 「원처럼 그려진 다각형을 원 · 호로」만 바꾼 것은 부품이 달라진 것이 아니므로 첫째 부품의 자리로 알아본다
 */
import { type Mark, type Reading, type Twin, twinRows } from '../convert/alike';
import { lotMark } from './neststore';
import { noOf } from './partno';
import type { PartPrint, PartPrints, PlateBarWork, PlateRow } from './protocol';

export interface KeptPart {
  no: number;
  /** 마지막으로 뽑은 때의 개수. 그 뒤에 뽑을 때 목록에 없었으면 0 */
  count: number;
  /** 첫째 부품의 자리(이 파일에서만 맞으므로 다른 파일로 이어 가면 비운다)와 GUID의 지문 */
  at: string;
  own: string;
  print: PartPrint;
}
export interface KeptParts {
  /** 같은 것으로 본 차이(mm) */
  same: number;
  list: readonly KeptPart[];
}
type Row = Pick<PlateRow, 'nodes' | 'bits' | 'count'>;
export interface Numbered {
  nos: number[];
  /** 줄마다 이어받은 것(새 번호면 null) */
  from: (KeptPart | null)[];
  kept: KeptParts;
}
/** 앞에 뽑은 것과 지금의 다른 점 */
export interface PartDiff {
  /** 그대로인 부품의 종 수, 새 번호들, 지금 목록에 없는 번호들, 개수가 달라진 번호들 */
  stay: number;
  fresh: number[];
  gone: number[];
  counts: [no: number, was: number, now: number][];
}

const twinOf = ({ still: [l, w, t, deep, spin, one, far], mats, cut: [holes, cuts], marks }: PartPrint): Twin => ({
  size: [l!, w!, t!], deep: deep!, spin: spin!, far: [one!, far!], mats, holes, cuts: { length: cuts },
  marks: marks.flatMap(([kind, z, size, up, ...at]) => Array.from({ length: at.length / 2 }, (_, k): Mark => ({ p: [at[2 * k]!, at[2 * k + 1]!], z, kind, size, up, weak: false }))),
});
const read = (p: PartPrint, more: Partial<Reading> = {}): Reading => ({ rep: twinOf(p), bar: !!p.bar, ...(p.works ? { works: () => p.works! } : {}), ...more });
/** 줄의 첫째 부품: 이 파일에서의 자리 */
const spotOf = ({ nodes, bits = [] }: Row): string => (nodes.length ? `${nodes[0]}` : bits[0] ? `${bits[0].node}/${bits[0].tris[0]}/${bits[0].tris[1]}` : '');

/** 지금 목록의 번호. was: 이 파일의 것(own이면 맨 앞)과 앞 판들의 것(새로 쓴 것부터). 없으면 null */
export function* numbering(rows: readonly Row[], prints: PartPrints, was: readonly KeptParts[], own: boolean): Generator<void, Numbered | null> {
  if (!was.some((x) => x.list.length)) return null;
  const now = prints.rows.map(({ one, turn, ways }) => read(one, { ...(turn ? { turn: twinOf(turn) } : {}), ...(ways ? { ways: () => ways } : {}) }));
  yield;
  const from: (KeptPart | null)[] = rows.map(() => null);
  const all = new Map<number, KeptPart>();
  for (const [f, { same, list }] of was.entries()) {
    const mine = own && !f;
    // 새로 쓴 파일이 앞 판의 것까지 갖고 있다. 같은 번호가 다른 부품이면(한 파일을 따로 고친 두 판) 새것이 임자다
    const fresh = list.filter((x) => !all.has(x.no));
    for (const x of fresh) all.set(x.no, mine ? x : { ...x, at: '' });
    const left = from.flatMap((x, i) => (x ? [] : [i]));
    if (!left.length || !fresh.length) continue;
    const taken = new Set<number>();
    const give = (i: number, k: number): void => {
      if (from[i] || taken.has(k)) return;
      from[i] = all.get(fresh[k]!.no)!;
      taken.add(k);
    };
    for (const { a, b } of yield* twinRows(left.map((i) => now[i]!), fresh.map((x) => read(x.print)), Math.max(prints.same, same))) give(left[a]!, b);
    if (!mine) continue;
    const spots = new Map(fresh.map((x, k) => [x.at, k]));
    for (const i of left) {
      const k = from[i] ? undefined : spots.get(spotOf(rows[i]!) || ' ');
      if (k !== undefined && fresh[k]!.print.still.slice(0, 3).every((v, c) => Math.abs(v - prints.rows[i]!.one.still[c]!) <= 1)) give(i, k);
    }
  }
  let next = [...all.keys()].reduce((m, v) => Math.max(m, v), 0);
  return { nos: from.map((x) => x?.no ?? ++next), from, kept: { same: was.reduce((m, x) => Math.max(m, x.same), 0), list: [...all.values()] } };
}

/** 번호를 뽑았다: 지금의 번호와 개수를 적은 것. guid: 노드의 GUID, some: 고른 것만 찾은 목록이라 목록에 없는 것이나 줄어든 것을 모른다, unseen: 숨겨서 목록에 없는 것인가 */
export function pinned(rows: readonly Row[], prints: PartPrints, had: Numbered | null, guid: (node: number) => string, some: boolean, unseen: (own: string) => boolean = () => false): Numbered {
  const nos = had?.nos ?? rows.map((_, i) => i + 1);
  const old = new Map(had?.kept.list.map((x) => [x.no, x]));
  const from = rows.map((r, i): KeptPart => {
    const g = guid(r.nodes[0] ?? r.bits?.[0]?.node ?? -1);
    return { no: nos[i]!, count: some ? Math.max(r.count, old.get(nos[i]!)?.count ?? 0) : r.count, at: spotOf(r), own: g && lotMark(g), print: prints.rows[i]!.one };
  });
  const mine = new Map(from.map((x) => [x.no, x]));
  const rest = (had?.kept.list ?? []).flatMap((x) => (mine.has(x.no) ? [] : [some || (x.own && unseen(x.own)) ? x : { ...x, count: 0 }]));
  return { nos, from, kept: { same: Math.max(prints.same, had?.kept.same ?? 0), list: [...from, ...rest].sort((a, b) => a.no - b.no) } };
}

/** 견주는 앞 판의 목록의 번호를 뽑은 것으로 보는 것. 다른 기기나 이 앱의 전 판에서 뽑은 이름표의 번호는 그 목록의 차례다 */
export const partsOf = (rows: readonly PlateRow[], prints: PartPrints): KeptParts => ({
  same: prints.same,
  list: rows.flatMap((r, i) => (noOf(rows, i) ? [{ no: noOf(rows, i), count: r.count, at: '', own: '', print: prints.rows[i]!.one }] : [])),
});

/** 앞에 뽑은 것과 다른 점(없으면 null). unseen: 이 파일에 있지만 숨겨서 목록에 없는 것인가 */
export function diffOf(rows: readonly Row[], { nos, from, kept }: Numbered, unseen: (own: string) => boolean, some: boolean): PartDiff | null {
  const met = new Set(from.flatMap((x) => (x ? [x.no] : [])));
  const out: PartDiff = {
    stay: met.size,
    fresh: nos.filter((_, i) => !from[i]),
    gone: kept.list.flatMap((x) => (x.count && !met.has(x.no) && !(x.own ? unseen(x.own) : some) ? [x.no] : [])),
    counts: some ? [] : from.flatMap((x, i): PartDiff['counts'] => (x && x.count !== rows[i]!.count ? [[x.no, x.count, rows[i]!.count]] : [])).sort((a, b) => a[0] - b[0]),
  };
  return out.fresh.length || out.gone.length || out.counts.length ? out : null;
}

// ───────────────────────── 적는 꼴 ─────────────────────────

export const packParts = ({ same, list }: KeptParts): unknown => ({
  s: same,
  l: list.map(({ no, count, at, own, print: p }) => [no, count, at, own, p.still, p.mats, p.cut, p.marks, p.bar ? 1 : 0, ...(p.works ? [p.works] : [])]),
});
const isNum = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);
const isMark = (v: unknown): boolean => {
  const [kind, z, size, up, ...at] = Array.isArray(v) ? (v as unknown[]) : [];
  return typeof kind === 'string' && isNum(z) && isNum(size) && (up === 0 || up === 1 || up === -1) && at.length > 0 && at.length % 2 === 0 && at.every(isNum);
};
const isWork = (v: unknown): v is PlateBarWork => { const w = v as Partial<PlateBarWork> | null; return typeof w === 'object' && !!w && isNum(w.face) && typeof w.kind === 'string' && Array.isArray(w.at) && w.at.length === 2 && w.at.every(isNum); };
/** 하나라도 읽지 못하면 모두 버린다: 그 번호를 다른 부품에 주게 된다 */
export function readParts(v: unknown): KeptParts | null {
  const { s, l } = (typeof v === 'object' && v ? v : {}) as { s?: unknown; l?: unknown };
  if (!isNum(s) || !Array.isArray(l) || !l.length) return null;
  const list: KeptPart[] = [];
  const seen = new Set<number>();
  for (const x of l as unknown[]) {
    if (!Array.isArray(x)) return null;
    const [no, count, at, own, still, mats, cut, marks, bar, works] = x as unknown[];
    const nums = (a: unknown, n: number): a is number[] => Array.isArray(a) && a.length === n && a.every(isNum);
    if (!Number.isSafeInteger(no) || (no as number) < 1 || seen.has(no as number) || !Number.isSafeInteger(count) || (count as number) < 0 || typeof at !== 'string' || typeof own !== 'string') return null;
    if (!nums(still, 7) || !nums(cut, 2) || !Array.isArray(mats) || mats.length !== 3 || mats.some((m) => typeof m !== 'string') || !Array.isArray(marks) || !marks.every(isMark) || (works !== undefined && !(Array.isArray(works) && works.every(isWork)))) return null;
    seen.add(no as number);
    list.push({ no: no as number, count: count as number, at, own, print: { still, mats: mats as PartPrint['mats'], cut: cut as unknown as PartPrint['cut'], marks: marks as PartPrint['marks'], ...(bar === 1 ? { bar: true } : {}), ...(works ? { works: works as PlateBarWork[] } : {}) } });
  }
  return { same: s, list };
}
