/**
 * 594차: 이미 뽑은 이름표와 도면의 부품 번호를 고친 파일에서도 이어 간다(DOM 없음). 적고 찾는 것은 keep.ts, 부르는 것은 furnview.ts, 적힌 번호를 읽는 것은 partno.ts다.
 *
 * 작업장은 판을 자르고 이름표를 붙인 뒤에 설계가 바뀐 파일을 다시 받는다. 전에는 번호가 목록의 차례라 판 하나만 끼어도 뒤의 번호가 모두 밀려, 붙어 있는 이름표의 14가 오늘 표의 14가 아니었다. 결정:
 * - 번호는 종이나 파일로 뽑은 때부터 기억한다. 뽑지 않은 번호는 아무도 갖고 있지 않으므로 처음처럼 목록의 차례다
 * - 그대로인 부품은 같은 번호다. 그대로인지는 두 판 견주기의 「그대로인 부품」과 같은 셈(convert/alike.ts)으로 가린다: 이름과 놓인 자리는 보지 않고, 구멍 하나만 더해도 다른 부품이다
 * - 달라졌거나 새로 생긴 부품은 지금까지 쓴 가장 큰 번호의 다음부터다. 없어진 번호는 다른 부품에 주지 않는다. 지웠던 부품이 돌아오면 전의 번호다
 * - 이름표의 「몇째/모두」는 지금 목록의 것이다. 같은 번호의 부품은 서로 바꿔도 같으므로 몇째를 앞의 것과 잇지 않고, 개수가 달라진 번호를 앞의 개수와 함께 말한다
 * - 같은 파일에서 「원처럼 그려진 다각형을 원 · 호로」만 바꾼 것은 부품이 달라진 것이 아니므로 첫째 부품의 자리로 알아본다
 * - 595차: 앞 판의 파일이 없어도 새로 자를 것과 남는 것을 안다(redoOf — 고르는 것은 두 판 견주기와 함께 recut.ts). 이미 뽑은 것을 모두 자른 것으로 보고, 뽑기만 한 것은 사람이 개수를 고친다.
 *   견주는 바탕은 이 판을 처음 뽑기 전의 개수(was)다: 고친 파일에서 이름표를 뽑고 다음 날 다시 열어도 무엇이 새로 자를 것인지 그대로다
 * - 597차: 철물이라 목록에서 뺀 조각에도 전에 뽑은 번호가 있을 수 있다. 번호는 뺀 것까지 모두 놓고 잇고(numberingCut), 뺀 것의 번호는 그대로 맡아 둔다: 다른 부품에 주지 않고, 없어졌다거나 남는다고 말하지 않는다.
 *   철물을 빼고 뽑은 개수인지도 적는다(as). 그 표시가 없으면(전의 앱이나 철물까지 뽑은 것) 철물과 크기가 같은 나무의 앞 개수를 알 수 없으므로, 지금보다 많았다고도 남는다고도 말하지 않고 모자라는 것만 말한다
 * - 596차: 새 부품의 재료로 켜 버린 남은 부품의 수(used)도 둔다. 사람이 「이 배치로 켰습니다」를 눌렀을 때만이다. 이 판을 뽑지 않은 채 다음 판으로 넘어가면 앞 개수에서 뺀다: 뽑았으면 앞 개수가 이미 지금 쓰는 것뿐이다
 */
import type { Cut } from './aside';
import { hopeOf, type Mark, onlyWorks, type Reading, type Twin, twinRows } from '../convert/alike';
import { lotMark } from './neststore';
import { noOf } from './partno';
import type { PartClear, PartPrint, PartPrints, PlateBarWork, PlateRow, VersusItem } from './protocol';
import type { OldPart } from './recut';

export interface KeptPart {
  no: number;
  /** 마지막으로 뽑은 때의 개수. 그 뒤에 뽑을 때 목록에 없었으면 0 */
  count: number;
  /** 첫째 부품의 자리(이 파일에서만 맞으므로 다른 파일로 이어 가면 비운다)와 GUID의 지문 */
  at: string;
  own: string;
  print: PartPrint;
  /** 595차: 그때 부품마다 든 가구의 번호(0은 어느 가구에도 들지 않음). 가구를 나누지 않았으면 없다 */
  units?: readonly number[];
  /** 597차: wood 철물의 조각을 빼고 센 개수다, iron 철물의 번호라 맡아 두기만 한다(개수 0) */
  as?: 'wood' | 'iron';
}
export type Made = readonly [no: number, count: number, units?: readonly number[]];
export interface KeptParts {
  /** 같은 것으로 본 차이(mm) */
  same: number;
  list: readonly KeptPart[];
  /** 595차: 이 판을 처음 뽑기 전의 개수(없으면 list의 것)와, 이미 자른 개수를 사람이 고친 번호들 */
  was?: readonly Made[];
  fix?: readonly Made[];
  /** 596차: 새 부품의 재료로 켜 버린 남은 부품의 수 */
  used?: readonly Made[];
}
/** 596차: 재료로 켠 수를 by만큼 더한다(되돌리면 뺀다) */
export function burn(kept: KeptParts, no: number, by: number): KeptParts {
  const { used: had = [], ...rest } = kept;
  const n = Math.max(0, (had.find((x) => x[0] === no)?.[1] ?? 0) + by);
  const used = [...had.filter((x) => x[0] !== no), ...(n ? [[no, n] as const] : [])].sort((a, b) => a[0] - b[0]);
  return { ...rest, ...(used.length ? { used } : {}) };
}
/** 이 판을 뽑기 전에 뽑은 개수와 그 가구들. 이미 자른 것으로 본다 */
const firstOf = ({ list, was }: KeptParts): Map<number, Made> => new Map((was ?? list.map((x): Made => [x.no, x.count, x.units])).map((x) => [x[0], x]));
/** 이미 자른 개수를 고친다. 처음 것과 같으면 고치지 않은 것이다 */
export function refit(kept: KeptParts, no: number, count: number): KeptParts {
  const { fix: had = [], ...rest } = kept;
  const fix = [...had.filter((x) => x[0] !== no), ...((firstOf(kept).get(no)?.[1] ?? 0) === count ? [] : [[no, count] as const])];
  return { ...rest, ...(fix.length ? { fix } : {}) };
}
/** 601차: 앞 판에서 잘랐다고 표시했으면 그것만 자른 것으로 본다. cuts: 번호마다 표시한 개수, of: 그 판에서 뽑은 번호들 */
export function cutOnly(kept: KeptParts, cuts: ReadonlyMap<number, number>, of: KeptParts): KeptParts {
  const theirs = new Set(of.list.map((x) => x.no));
  const { fix: _, ...rest } = kept;
  void _;
  const fix = [...firstOf(kept).values()].flatMap(([no, n]): Made[] => (theirs.has(no) && (cuts.get(no) ?? 0) !== n ? [[no, cuts.get(no) ?? 0]] : []));
  return { ...rest, ...(fix.length ? { fix } : {}) };
}
type Row = Pick<PlateRow, 'nodes' | 'bits' | 'count'>;
export interface Numbered {
  nos: number[];
  /** 줄마다 이어받은 것(새 번호면 null) */
  from: (KeptPart | null)[];
  kept: KeptParts;
  /** 597차: 앞에 뽑은 개수에 지금은 목록에서 뺀 철물이 들었을 번호들. 같은 크기의 나무가 목록에 남아 있으면 그 번호는 nos에도 있다 */
  aside?: ReadonlySet<number>;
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

/** 지금 목록의 번호. was: 이 파일의 것(own이면 맨 앞)과 앞 판들의 것(새로 쓴 것부터). 없으면 null. bare(597차): 이어받을 것이 없으면 번호를 붙이지 않을 줄(0) */
export function* numbering(rows: readonly Row[], prints: PartPrints, was: readonly KeptParts[], own: boolean, bare: (row: number) => boolean = () => false): Generator<void, Numbered | null> {
  if (!was.some((x) => x.list.length)) return null;
  const now = prints.rows.map(({ one, turn, ways }) => read(one, { ...(turn ? { turn: twinOf(turn) } : {}), ...(ways ? { ways: () => ways } : {}) }));
  yield;
  const from: (KeptPart | null)[] = rows.map(() => null);
  const all = new Map<number, KeptPart>();
  for (const [f, { same, list, was: before, used }] of was.entries()) {
    const mine = own && !f;
    const gone = new Map(mine || before ? [] : used?.map((x) => [x[0], x[1]]));
    // 새로 쓴 파일이 앞 판의 것까지 갖고 있다. 같은 번호가 다른 부품이면(한 파일을 따로 고친 두 판) 새것이 임자다
    const fresh = list.filter((x) => !all.has(x.no));
    for (const x of fresh) all.set(x.no, mine ? x : { ...x, at: '', count: Math.max(0, x.count - (gone.get(x.no) ?? 0)) });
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
  return { nos: from.map((x, i) => x?.no ?? (bare(i) ? 0 : ++next)), from, kept: { same: was.reduce((m, x) => Math.max(m, x.same), 0), list: [...all.values()], ...(own && was[0]!.was ? { was: was[0]!.was } : {}), ...(own && was[0]!.fix ? { fix: was[0]!.fix } : {}), ...(own && was[0]!.used ? { used: was[0]!.used } : {}) } };
}

/** 597차: 철물의 조각을 뺀 목록의 번호 */
export function* numberingCut({ full, whole, list, from, to }: Pick<Cut, 'full' | 'whole' | 'list' | 'from' | 'to'>, was: readonly KeptParts[], own: boolean): Generator<void, Numbered | null> {
  // 일부만 뺀 줄은 남은 것의 자리로 알아본다
  const got = yield* numbering(full.rows.map((r, i) => list.rows[to[i]!] ?? r), whole!, was, own, (i) => to[i]! < 0);
  if (!got) return null;
  const aside = new Set(full.rows.flatMap((r, i) => (r.count > (list.rows[to[i]!]?.count ?? 0) && got.from[i] && !got.from[i]!.as ? [got.nos[i]!] : [])));
  return { nos: from.map((i) => got.nos[i]!), from: from.map((i) => got.from[i]!), kept: got.kept, ...(aside.size ? { aside } : {}) };
}
/** 597차: 앞 개수(was)에 철물이 몇 개 들었는지 모르면 지금(now)보다 많았다고 보지 않는다 */
const woodOf = (aside: Numbered['aside'], no: number, was: number, now = 0): number => (aside?.has(no) ? Math.min(was, now) : was);

/** 번호를 뽑았다: 지금의 번호와 개수를 적은 것. guid: 노드의 GUID, some: 고른 것만 찾은 목록이라 목록에 없는 것이나 줄어든 것을 모른다, unseen: 숨겨서 목록에 없는 것인가, wood(597차): 철물의 조각을 뺀 목록이다 */
export function pinned(rows: readonly Row[], prints: PartPrints, had: Numbered | null, guid: (node: number) => string, some: boolean, unseen: (own: string) => boolean = () => false, units: (row: number) => readonly number[] | undefined = () => undefined, wood = false): Numbered {
  const nos = had?.nos ?? rows.map((_, i) => i + 1);
  const old = new Map(had?.kept.list.map((x) => [x.no, x]));
  const from = rows.map((r, i): KeptPart => {
    const g = guid(r.nodes[0] ?? r.bits?.[0]?.node ?? -1);
    const { one } = prints.rows[i]!;
    // 595차: 성한 네모는 먼저 뽑은 이름표의 윤곽과 같은 쪽에서 본 것으로 둔다(이미 자른 판에 붙어 있는 것이다)
    const clear = old.get(nos[i]!)?.print.clear;
    return { no: nos[i]!, count: some ? Math.max(r.count, old.get(nos[i]!)?.count ?? 0) : r.count, at: spotOf(r), own: g && lotMark(g), print: clear && one.clear ? { ...one, clear } : one, ...(units(i) ? { units: units(i)! } : {}), ...(wood ? { as: 'wood' as const } : {}) };
  });
  const mine = new Map(from.map((x) => [x.no, x]));
  const rest = (had?.kept.list ?? []).flatMap((x): KeptPart[] => (mine.has(x.no) ? [] : [had!.aside?.has(x.no) ? { ...x, count: 0, as: 'iron' } : some || (x.own && unseen(x.own)) ? x : { ...x, count: 0 }]));
  const list = [...from, ...rest].sort((a, b) => a.no - b.no);
  // 개수가 그대로면 적지 않는다(처음 뽑은 판을 다시 뽑은 것)
  const now = new Map(list.map((x) => [x.no, x.count]));
  const was = had && [...firstOf(had.kept).values()].map(([no, n, ...rest]): Made => [no, woodOf(had.aside, no, n, now.get(no)), ...rest]);
  const same = !was || (!had.kept.was && was.length === list.length && was.every(([no, n]) => now.get(no) === n));
  return { nos, from, kept: { same: Math.max(prints.same, had?.kept.same ?? 0), list, ...(same ? {} : { was }), ...(had?.kept.fix ? { fix: had.kept.fix } : {}), ...(had?.kept.used ? { used: had.kept.used } : {}) } };
}

/** 견주는 앞 판의 목록의 번호를 뽑은 것으로 보는 것. had(597차): 그 판에서 뽑은 것을 기억하고 있으면 그것. 다른 기기나 이 앱의 전 판에서 뽑은 이름표의 번호는 그 목록의 차례다 */
export function partsOf(rows: readonly PlateRow[], prints: PartPrints, had: KeptParts | null = null): KeptParts {
  const list = rows.flatMap((r, i): KeptPart[] => (noOf(rows, i) ? [{ no: noOf(rows, i), count: r.count, at: '', own: '', print: prints.rows[i]!.one }] : []));
  const seen = new Set(list.map((x) => x.no));
  // 597차: 그 판의 목록에 없는 번호(뺀 철물의 것이나 이미 없어진 것)도 다른 부품에 주지 않게
  return { same: prints.same, list: [...list, ...(had?.list ?? []).flatMap((x) => (seen.has(x.no) ? [] : [{ ...x, at: '', own: '', count: 0 }]))] };
}

/** 앞에 뽑은 것과 다른 점(없으면 null). unseen: 이 파일에 있지만 숨겨서 목록에 없는 것인가 */
export function diffOf(rows: readonly Row[], { nos, from, kept, aside }: Numbered, unseen: (own: string) => boolean, some: boolean): PartDiff | null {
  const met = new Set(from.flatMap((x) => (x ? [x.no] : [])));
  const out: PartDiff = {
    stay: met.size,
    fresh: nos.filter((_, i) => !from[i]),
    gone: kept.list.flatMap((x) => (x.count && !met.has(x.no) && !aside?.has(x.no) && !(x.own ? unseen(x.own) : some) ? [x.no] : [])),
    counts: some ? [] : from.flatMap((x, i): PartDiff['counts'] => (x && woodOf(aside, x.no, x.count, rows[i]!.count) !== rows[i]!.count ? [[x.no, x.count, rows[i]!.count]] : [])).sort((a, b) => a[0] - b[0]),
  };
  return out.fresh.length || out.gone.length || out.counts.length ? out : null;
}

/** 595차: 이미 뽑은 것과 견준 줄들(두 판 견주기와 같은 꼴)과, 그 앞쪽이 가리키는 부품들 */
export interface Redo {
  items: VersusItem[];
  old: OldPart[];
  /** 번호마다 자른 것으로 보는 개수와, 사람이 고치기 전의 것 */
  made: { no: number; size: readonly number[]; count: number; first: number }[];
}
/** 지금 모형에서 물을 것: 숨겨서 목록에 없는 것인가, 줄의 첫째 부품의 GUID의 지문, 줄의 부품들이 든 가구의 번호 */
export interface Asked {
  unseen?(own: string): boolean;
  guid?(row: number): string;
  units?(row: number): readonly number[] | undefined;
}
/** 한 번에 포개 볼 짝의 수. 이보다 많으면 나머지는 새로 자를 것으로 둔다 */
const PAIRS = 100_000;
/** 가까운 것부터: 옆면 재질만 다름, 더 뚫기만 하면 됨, 있던 구멍까지 다름 */
const NEARS = ['edge', 'add', 'drill'] as const;
/** 포개 본 답: 자른 개수를 고칠 때마다 다시 셈하지 않는다 */
const kins = new WeakMap<PartPrint, WeakMap<PartPrint, ReturnType<typeof onlyWorks>>>();
/** 새로 자를 것과 남는 것. 596차: 조금씩 나눠 셈한다. 일의 양은 크기가 같은 짝의 수이고, 그 가운데 돌려 포개 보는 것은 가까울 수 있는 짝뿐이다 */
export function* redoSteps(rows: readonly Row[], prints: PartPrints, { nos, kept, aside }: Numbered, { unseen = () => false, guid = () => '', units = () => undefined }: Asked = {}): Generator<void, Redo> {
  const [first, fix] = [firstOf(kept), new Map((kept.fix ?? []).map((x) => [x[0], x[1]]))];
  const row = new Map(nos.map((no, i) => [no, i]));
  const known = new Set(kept.list.map((x) => x.no));
  // 앞의 것들: 기억한 번호와, 아직 뽑지 않았는데 자른 개수를 적은 새 번호
  const parts = [...kept.list, ...nos.flatMap((no, i): KeptPart[] => (known.has(no) ? [] : [{ no, count: 0, at: '', own: '', print: prints.rows[i]!.one }]))].sort((a, b) => a.no - b.no);
  const was = (no: number): number => woodOf(aside, no, first.get(no)?.[1] ?? 0, rows[row.get(no) ?? -1]?.count);
  const count = ({ no }: KeptPart): number => fix.get(no) ?? was(no);
  /** 앞의 것과 줄마다 짝이 없는 개수 */
  const left = parts.map((x) => (row.has(x.no) || !unseen(x.own) ? count(x) : 0));
  const need = rows.map((r) => r.count);
  interface Link { k: number; i: number; how: ReturnType<typeof onlyWorks>; n: [was: number, now: number] }
  const links: Link[] = [];
  const join = (k: number, i: number, how: Link['how']): void => {
    const n = Math.min(left[k]!, need[i]!);
    if (!n) return;
    links.push({ k, i, how, n: [n, n] });
    [left[k], need[i]] = [left[k]! - n, need[i]! - n];
  };
  parts.forEach(({ no }, k) => void (row.has(no) && join(k, row.get(no)!, null)));
  // 구멍과 홈이나 옆면 재질만 다른 것: 같은 GUID인 것부터
  const same = Math.max(prints.same, kept.same);
  const sized = (k: number, i: number): boolean => { const [a, b] = [parts[k]!.print.still, prints.rows[i]!.one.still]; return Math.abs(a[0]! - b[0]!) <= same && Math.abs(a[1]! - b[1]!) <= same && Math.abs(a[2]! - b[2]!) <= same && parts[k]!.no !== nos[i]; };
  const [olds, news]: [Reading[], Reading[]] = [[], []];
  const pair = (k: number, i: number): [Reading, Reading] => [(olds[k] ??= read(parts[k]!.print)), (news[i] ??= read(prints.rows[i]!.one, prints.rows[i]!.ways ? { ways: () => prints.rows[i]!.ways! } : {}))];
  const kin = (k: number, i: number): Link['how'] => {
    const [a, b] = [parts[k]!.print, prints.rows[i]!];
    if (!sized(k, i)) return null;
    let mine = kins.get(a);
    if (!mine) kins.set(a, (mine = new WeakMap()));
    let how = mine.get(b.one);
    if (how === undefined && asked++ < PAIRS) mine.set(b.one, (how = onlyWorks(...pair(k, i), same)));
    return how ?? null;
  };
  let asked = 0;
  const [ks, is] = [parts.flatMap((_, k) => (left[k] ? [k] : [])), rows.flatMap((_, i) => (need[i] ? [i] : []))];
  const owns = new Map(ks.flatMap((k) => (parts[k]!.own ? [[parts[k]!.own, k] as const] : [])));
  for (const i of is) {
    const k = owns.get(guid(i));
    if (k !== undefined && kin(k, i)) join(k, i, kin(k, i));
    yield;
  }
  // 짝이 여럿이어도 답은 같다: 더 뚫기만 하면 되는 것은 어느 것을 뚫어도 되고, 있던 구멍까지 다른 것은 어느 것이든 사람이 보고 정한다. 가까운 것, 개수가 같은 것부터
  const [from, to] = [ks.filter((k) => left[k]), is.filter((i) => need[i])];
  const [had, wants] = [[...left], [...need]];
  /** 줄마다 크기가 같은 앞의 것들: 3 × 자리 + 기껏해야 NEARS의 몇째인가 */
  const near: Int32Array[] = [];
  for (const i of to) {
    near.push(Int32Array.from(from.flatMap((k) => (sized(k, i) && !parts[k]!.print.bar === !prints.rows[i]!.one.bar ? [3 * k + NEARS.indexOf(hopeOf(...pair(k, i), same))] : []))));
    yield;
  }
  let paused = 0;
  for (const [way, how] of NEARS.entries()) for (const even of [true, false]) for (const [at, i] of to.entries()) {
    for (const x of near[at]!) {
      const k = Math.floor(x / 3);
      // 이미 짝이 다 찬 것은 포개 보지 않는다
      if (!need[i] || !left[k] || x % 3 > way || (had[k] === wants[i]) !== even) continue;
      if (kin(k, i) === how) join(k, i, how);
      if (asked < paused + 32) continue;
      paused = asked;
      yield;
    }
    yield;
  }
  // 남은 개수: 똑같은 것이 있으면 그 줄에서, 없으면 하나뿐인 짝에서 늘거나 준 것이다
  const tie = (l: Link[]): Link | undefined => l.find((x) => !x.how) ?? (l.length === 1 ? l[0] : undefined);
  for (const [side, rest, of] of [[0, left, 'k'], [1, need, 'i']] as const) {
    const by = new Map<number, Link[]>();
    for (const x of links) by.set(x[of], [...(by.get(x[of]) ?? []), x]);
    for (const [at, l] of by) {
      const x = tie(l);
      if (x && rest[at]) [x.n[side], rest[at]] = [x.n[side] + rest[at], 0];
    }
  }
  const items = [
    ...links.map(({ k, i, how, n: [was, now] }): VersusItem => ({ what: how ? (how === 'edge' ? 'edge' : 'drill') : was === now ? 'same' : 'count', was: [{ row: k, n: was }], now: [{ row: i, n: now }], ...(how === 'add' ? { add: true } : {}) })),
    ...is.flatMap((i): VersusItem[] => (need[i] ? [{ what: 'new', was: [], now: [{ row: i, n: need[i]! }] }] : [])),
    ...ks.flatMap((k): VersusItem[] => (left[k] ? [{ what: 'gone', was: [{ row: k, n: left[k]! }], now: [] }] : [])),
  ];
  return {
    items,
    made: parts.flatMap((x) => (row.has(x.no) || (!aside?.has(x.no) && x.as !== 'iron') ? [{ no: x.no, size: x.print.still.slice(0, 3), count: count(x), first: was(x.no) }] : [])),
    old: parts.map(({ no, print, units: all }): OldPart => {
      // 같은 번호의 부품은 서로 바꿔도 같으므로 남는 것은 지금은 쓰지 않는 가구의 것부터
      const rest = [...(first.get(no)?.[2] ?? all ?? [])];
      const used = (row.has(no) ? (units(row.get(no)!) ?? []) : []).flatMap((u) => { const at = rest.indexOf(u); return at < 0 ? [] : rest.splice(at, 1); });
      return { no, print, ...(rest.length + used.length ? { units: [...rest, ...used] } : {}) };
    }),
  };
}
export function redoOf(...asked: Parameters<typeof redoSteps>): Redo {
  const steps = redoSteps(...asked);
  for (;;) {
    const r = steps.next();
    if (r.done) return r.value;
  }
}

// ───────────────────────── 적는 꼴 ─────────────────────────

export const packParts = ({ same, list, was, fix, used }: KeptParts): unknown => ({
  s: same,
  l: list.map(({ no, count, at, own, print: p, units, as }) => [no, count, at, own, p.still, p.mats, p.cut, p.marks, p.bar ? 1 : 0, p.works ?? [], p.clear ?? 0, units ?? 0, as === 'iron' ? 2 : 1].slice(0, as ? 13 : units ? 12 : p.clear ? 11 : p.works ? 10 : 9)),
  ...(was ? { w: was.map((x) => (x[2] ? x : x.slice(0, 2))) } : {}),
  ...(fix ? { f: fix } : {}),
  ...(used ? { u: used } : {}),
});
const isNum = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);
const isMark = (v: unknown): boolean => {
  const [kind, z, size, up, ...at] = Array.isArray(v) ? (v as unknown[]) : [];
  return typeof kind === 'string' && isNum(z) && isNum(size) && (up === 0 || up === 1 || up === -1) && at.length > 0 && at.length % 2 === 0 && at.every(isNum);
};
const isWork = (v: unknown): v is PlateBarWork => { const w = v as Partial<PlateBarWork> | null; return typeof w === 'object' && !!w && isNum(w.face) && typeof w.kind === 'string' && Array.isArray(w.at) && w.at.length === 2 && w.at.every(isNum); };
const isUnits = (v: unknown): v is number[] => Array.isArray(v) && v.every((x) => Number.isSafeInteger(x) && (x as number) >= 0);
const isClear = (v: unknown): boolean => Array.isArray(v) && v.length === 8 && v.slice(0, 4).every((x) => isNum(x) && x >= 0) && v.slice(4).every((x) => typeof x === 'string');
/** 하나라도 읽지 못하면 모두 버린다: 그 번호를 다른 부품에 주게 된다 */
export function readParts(v: unknown): KeptParts | null {
  const { s, l, w, f, u } = (typeof v === 'object' && v ? v : {}) as Record<string, unknown>;
  if (!isNum(s) || !Array.isArray(l) || !l.length) return null;
  const list: KeptPart[] = [];
  const seen = new Set<number>();
  for (const x of l as unknown[]) {
    if (!Array.isArray(x)) return null;
    const [no, count, at, own, still, mats, cut, marks, bar, works, clear, units, as] = x as unknown[];
    const nums = (a: unknown, n: number): a is number[] => Array.isArray(a) && a.length === n && a.every(isNum);
    if (!Number.isSafeInteger(no) || (no as number) < 1 || seen.has(no as number) || !Number.isSafeInteger(count) || (count as number) < 0 || typeof at !== 'string' || typeof own !== 'string') return null;
    if (!nums(still, 7) || !nums(cut, 2) || !Array.isArray(mats) || mats.length !== 3 || mats.some((m) => typeof m !== 'string') || !Array.isArray(marks) || !marks.every(isMark) || (works !== undefined && !(Array.isArray(works) && works.every(isWork))) || (clear && !isClear(clear)) || (units && !isUnits(units))) return null;
    seen.add(no as number);
    list.push({ no: no as number, count: count as number, at, own, print: { still, mats: mats as PartPrint['mats'], cut: cut as unknown as PartPrint['cut'], marks: marks as PartPrint['marks'], ...(bar === 1 ? { bar: true } : {}), ...(works && bar === 1 ? { works: works as PlateBarWork[] } : {}), ...(clear ? { clear: clear as unknown as PartClear } : {}) }, ...(units ? { units: units as number[] } : {}), ...(as === 1 ? { as: 'wood' } : as === 2 ? { as: 'iron' } : {}) });
  }
  // 이미 자른 개수는 읽지 못하면 마지막에 뽑은 개수로 본다
  const made = (v: unknown): v is Made[] => Array.isArray(v) && v.length > 0 && v.every((x) => Array.isArray(x) && isUnits(x.slice(0, 2)) && x.length > 1 && (x[2] === undefined || isUnits(x[2])));
  return { same: s, list, ...(made(w) ? { was: w } : {}), ...(made(f) ? { fix: f } : {}), ...(made(u) ? { used: u } : {}) };
}
