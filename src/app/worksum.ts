/**
 * 586차: 「판 부품」 탭의 「가공 합계」의 셈과 CSV — 부품 목록의 구멍과 홈을 개수까지 곱해 규격마다 더한다(견적을 내거나 날을 챙기는 사람이 먼저 묻는 수). 화면은 worksview.ts다. 시간은 셈하지 않는다(기계마다 다르다). 598차: 여기서 센 것에 사람이 넣은 값을 곱하는 것은 costview.ts다.
 *
 * - 더하는 값은 목록의 줄에 적은 값과 같은 것이다(넓은 면의 곧은 구멍과 홈만 줄에 지름과 폭이 없다 — PlateRow.mills). 테이프의 두께를 넣은 부품은 재단한 판에서의 값으로, 재단 크기를 셈하지 못한 부품은 마감 값으로 더하고 그렇게 했다고 적는다
 * - 같은 규격: 지름 · 폭 · 깊이가 저마다 0.1 mm보다 적게 다른 것(부품을 묶는 규칙과 같다). 가장 많은 값을 적고, 그 값에서 재므로 조금씩 다른 것이 줄줄이 한데 묶이지 않는다
 * - 길이가 폭의 3배 이상이거나, 두 끝이 모두 트였거나, 날이 한 번 지나간 꼴(끝이나 바닥이 둥근 것, V홈 · 주먹장 홈 · T홈)이면 홈으로 보고 폭과 깊이마다 길이를 더한다. 그 밖의 네모는 네모 자리로 크기마다 센다.
 *   각재에서 면의 폭을 모두 가로지른 것(반턱 등)은 어느 쪽으로 날이 지나가는지 모르므로 네모 자리다
 * - 같은 깊이로 서로 이어진 네모난 홈은 저마다 하나로 센다(PlateMill.runs). 가를 수 없는 꼴이면 개수만 세고 길이를 더하지 않았다고 적는다
 * - 더하지 못한 것(missing)은 까닭마다 부품의 개수와 번호를 함께 낸다. 빠진 것이 있는데 다 더한 것처럼 보이지 않게, 화면과 CSV 모두 맨 앞에 둔다
 * - 셈의 양: 목록의 구멍과 홈의 갈래 수에 비례한다(부품의 개수와는 상관없다). 규격은 값의 차례로 늘어놓고 0.1 mm 안의 이웃만 본다
 */
import { LONG } from '../convert/mouths';
import type { EdgeView } from './edgeview';
import { fileText as F, joinMixed, mix, nameText, type Mixed } from './filetext';
import { fmtCount, fmtNum } from './format';
import { mixText, uiText } from './i18n';
import { noOf, runsOf, runText } from './partno';
import { num, table, text } from './partscsv';
import { boreDeep, boreWide, put, runDeep, sinkDeep, slotWide } from './platetext';
import type { PlateBarWork, PlateList, PlateLoop, PlateRow, PlateShape, PlateSlot } from './protocol';
import type { Picks } from './recut';
import { plainUnit, usesDecimalComma, type UnitsDisplay } from './units';

type Num = (mm: number) => string;
/** 규격 하나의 줄. count: 개수(부품의 개수를 곱한 것), len: 길이의 합(mm), rows: 든 부품 줄 */
export interface WorkLine {
  /** 587차: 다시 그려도 같은 규격의 줄을 알아보는 열쇠 */
  key: string;
  say: (n: Num, unit: string) => Mixed;
  count: number;
  len?: number;
  rows: number[];
  d?: number;
  wide?: number;
  depth?: number;
}
export interface WorkGroup {
  title: string;
  lines: WorkLine[];
}
export interface WorkSums {
  groups: WorkGroup[];
  /** 합계에 들지 않았거나 따로 볼 것. count: 부품의 개수(works면 구멍 · 홈의 개수), others(587차): 부품이 아닌 것이면 PlateList.other의 몇째인지 */
  missing: { why: string; count: number; works?: true; rows: number[]; others?: number[] }[];
  /** 더한 부품의 줄 수와 개수 */
  kinds: number;
  parts: number;
  /** 594차: 줄마다의 번호(이어받은 것이 있을 때만) */
  nos?: readonly number[];
}

/** 이보다 적게 다르면 같은 규격이다(mm). 값은 소수 셋째 자리까지다 */
const SAME = 0.1;
const TITLES = {
  through: '넓은 면의 관통 구멍',
  blind: '넓은 면의 막힌 구멍',
  bore: '옆면 구멍',
  barHole: '각재의 구멍',
  sink: '접시 자리',
  groove: '넓은 면의 홈',
  slot: '옆면 홈',
  barSlot: '각재의 홈',
  pocket: '넓은 면의 네모 자리',
  mortise: '옆면의 네모 자리',
  barPocket: '각재의 네모 자리',
  odd: '네모나지 않은 자리(두른 네모의 크기)',
  tenon: '각재의 장부',
  miter: '각재의 비스듬히 자른 끝',
  contour: '윤곽을 도는 길이',
  edge: '엣지',
} as const;
type Kind = keyof typeof TITLES;

/** 더할 것 하나. nums: 0.1 mm 안에서 같게 볼 값들(mm), exact: 꼭 같아야 하는 꼴, more: 그 규격에서 가장 많은 것의 것을 적는 값(각) */
interface Item {
  kind: Kind;
  exact: string;
  nums: number[];
  count: number;
  len?: number;
  row: number;
  say: (v: readonly number[], n: Num, unit: string) => Mixed;
  cols?: (v: readonly number[]) => Pick<WorkLine, 'd' | 'wide' | 'depth'>;
}

/** 값이 가까운 것끼리: 가장 많은 값부터 그 값에서 0.1 mm 안의 것을 모은다 */
function gathered(items: readonly Item[], k = 0, at: readonly number[] = []): { items: readonly Item[]; at: readonly number[] }[] {
  if (k === items[0]!.nums.length) return [{ items, at }];
  const by = new Map<number, Item[]>();
  for (const x of items) {
    const l = by.get(x.nums[k]!);
    if (l) l.push(x);
    else by.set(x.nums[k]!, [x]);
  }
  const values = [...by].map(([v, l]) => ({ v, l, n: l.reduce((s, x) => s + x.count, 0), done: false })).sort((a, b) => a.v - b.v);
  const place = new Map(values.map((x, i) => [x, i]));
  return [...values].sort((a, b) => b.n - a.n || a.v - b.v).flatMap((top) => {
    if (top.done) return [];
    const got: Item[] = [];
    for (const step of [-1, 1])
      for (let i = place.get(top)! + (step > 0 ? 0 : -1); values[i] && Math.round(Math.abs(values[i]!.v - top.v) * 1e3) < SAME * 1e3; i += step) {
        const x = values[i]!;
        if (x.done) continue;
        x.done = true;
        for (const y of x.l) got.push(y);
      }
    return gathered(got, k + 1, [...at, top.v]);
  });
}

/** 깊이. 뚫린 것이면 그렇다고 */
const deepSaid = (depth: number, through: boolean, n: Num): ReturnType<typeof F> | string => (through ? put(mix`${n(depth)}(관통)`) : n(depth));
/** 둥근 구멍 */
function hole(kind: Kind, row: number, count: number, x: { d: number; depth: number; through?: true; tip?: { depth: number; angle: number }; sink?: { d: number; angle: number } }): Item {
  const { d, depth, through, tip, sink } = x;
  return {
    kind, row, count, exact: `${!!through}|${!!tip}|${!!sink}`, nums: [d, depth, tip?.depth ?? 0, sink?.d ?? 0],
    say: ([v, deep, end, mouth], n, unit) => mix`${put(mix`지름 ${boreWide(v!, sink && { d: mouth!, angle: sink.angle }, n)}, 깊이 ${boreDeep({ depth: deep!, tip: tip && { depth: end!, angle: tip.angle }, ...(through ? { through } : {}) }, n)}`)} ${unit}`,
    cols: ([v, deep, end]) => ({ d: v!, depth: tip ? end! : deep! }),
  };
}
function sunk(row: number, count: number, x: { d?: number; hole?: number; depth?: number; from?: number; angle?: number }): Item {
  return {
    kind: 'sink', row, count, exact: '', nums: [x.d!, x.hole!, x.depth!, x.from ?? 0],
    say: ([d, own, depth, from], n, unit) => mix`${put(mix`입구 지름 ${n(d!)}, 구멍 지름 ${n(own!)}, 각 ${fmtCount(x.angle ?? 0)}°, 깊이 ${sinkDeep({ depth: depth!, ...(from ? { from } : {}) }, n)}`)} ${unit}`,
    cols: ([d, , depth]) => ({ d: d!, depth: depth! }),
  };
}
type Ends = PlateSlot['round'] | 1 | 2;
/** 네모난 단면의 끝이나 바닥이 둥근 것 */
const rounded = (round: Ends): Mixed[] => (round === 'floor' ? [['바닥이 둥긂']] : round === 'end' || round === 1 ? [['한쪽 끝이 둥긂']] : round ? [['두 끝이 둥긂']] : []);
/** 홈이나 네모 자리. V홈 등은 끝의 꼴을 가르지 않는다(같은 날로 같은 깊이를 지나간다) */
function slot(kinds: readonly [run: Kind, box: Kind], row: number, count: number, x: { len: number; wide: number; depth: number; /** 두 끝이 모두 트였다 */ open?: boolean; through?: true; round?: Ends; shape?: PlateShape; corner?: PlateSlot['corner']; full?: true }): Item {
  const { len, wide, depth, open, through, round, shape, corner, full } = x;
  if (!full && (shape || round || open || len >= LONG * wide - 1e-3))
    return {
      kind: kinds[0], row, count, len: len * count, exact: `${!!through}|${shape ? `${shape.form}|${!!shape.foot}|${shape.fold !== undefined}` : (round ?? '')}|${corner?.some ?? !!corner}`,
      nums: [wide, depth, shape?.foot ?? 0, shape?.neck ?? 0, corner?.r ?? 0, shape?.fold ?? 0],
      say: ([w, deep, foot, neck, r, fold], n, unit) => {
        const own = shape && { ...shape, foot: foot!, ...(shape.neck === undefined ? {} : { neck: neck! }), ...(shape.fold === undefined ? {} : { fold: fold! }) };
        return joinMixed([mix`${put(mix`폭 ${slotWide(w!, own, n, corner && { ...corner, r: r! })}, 깊이 ${through ? deepSaid(deep!, true, n) : runDeep(deep!, own, n)}`)} ${unit}`, ...rounded(shape ? undefined : round)]);
      },
      cols: ([w, deep]) => ({ wide: w!, depth: deep! }),
    };
  return {
    kind: kinds[1], row, count, exact: `${!!through}|${corner?.some ?? !!corner}|${!!full}`, nums: [len, wide, depth, corner?.r ?? 0],
    say: ([l, w, deep, r], n, unit) => mix`${put(mix`길이 ${n(l!)}, 폭 ${full ? put(mix`${n(w!)}(면의 폭 모두)`) : slotWide(w!, undefined, n, corner && { ...corner, r: r! })}, 깊이 ${deepSaid(deep!, !!through, n)}`)} ${unit}`,
    cols: ([, w, deep]) => ({ wide: w!, depth: deep! }),
  };
}
const odd = (row: number, count: number, { len = 0, wide = 0, depth = 0, through }: Pick<PlateBarWork, 'len' | 'wide' | 'depth' | 'through'>): Item => ({
  kind: 'odd', row, count, exact: String(!!through), nums: [len, wide, depth],
  say: ([l, w, deep], n, unit) => mix`${put(mix`길이 ${n(l!)}, 폭 ${n(w!)}, 깊이 ${deepSaid(deep!, !!through, n)}`)} ${unit}`,
  cols: ([, w, deep]) => ({ wide: w!, depth: deep! }),
});
/** 고리를 도는 길이(파일 단위) */
export const roundLen = ({ segs }: Pick<PlateLoop, 'segs'>): number =>
  segs.reduce((s, x) => s + (x.kind === 'line' ? Math.hypot(x.b[0] - x.a[0], x.b[1] - x.a[1]) : x.r * (x.kind === 'circle' ? 2 * Math.PI : (((x.to - x.from) % (2 * Math.PI)) + 2 * Math.PI) % (2 * Math.PI))), 0);
const AROUND = ['바깥 윤곽', '둥글지 않은 관통 구멍의 둘레', '둥근 관통 구멍의 둘레'] as const;

/** 부품 줄마다의 것. n: 더할 개수 */
function barItems(r: PlateRow, row: number, count: number): Item[] {
  return (r.works ?? []).flatMap((w): Item[] => {
    const { kind, d = 0, len = 0, wide = 0, depth = 0, thick = 0, angle = 0 } = w;
    if (kind === 'hole') return [hole('barHole', row, count, { d, depth, ...(w.through ? { through: true } : {}), ...(w.tip ? { tip: w.tip } : {}), ...(w.sink ? { sink: w.sink } : {}) })];
    if (kind === 'sink') return [sunk(row, count, w)];
    if (kind === 'odd') return [odd(row, count, w)];
    if (kind === 'slot' || kind === 'groove') return [slot(['barSlot', 'barPocket'], row, count, { ...w, len, wide, depth, open: w.open === 3 })];
    if (kind === 'tenon') return [{ kind, row, count, exact: '', nums: [wide, thick, len], say: ([a, b, c], n, unit) => mix`${put(mix`폭 ${n(a!)}, 두께 ${n(b!)}, 길이 ${n(c!)}`)} ${unit}`, cols: ([a]) => ({ wide: a! }) }];
    if (kind === 'miter') return [{ kind, row, count, exact: angle.toFixed(1), nums: [], say: () => mix`직각에서 ${fmtNum(angle, 1)}°` }];
    return [];
  });
}

/** 598차: 규격으로 묶기 전의 것. count와 len은 부품의 개수를 곱한 것이다. 재료비 셈(costview.ts)도 같은 것을 쓴다 */
export type WorkItem = Pick<Item, 'kind' | 'exact' | 'count' | 'len' | 'row'>;
export function workItems(list: PlateList, edges: Pick<EdgeView, 'cut' | 'cutLoops' | 'chosen'>, picks: Picks | null): { items: readonly WorkItem[] } {
  return gather(list, edges, picks);
}
function gather(list: PlateList, edges: Pick<EdgeView, 'cut' | 'cutLoops' | 'chosen'>, picks: Picks | null): { items: Item[]; missing: Map<string, WorkSums['missing'][number]>; kinds: number; parts: number } {
  const items: Item[] = [];
  const missing = new Map<string, WorkSums['missing'][number]>();
  const per = list.unit === 'in' ? 25.4 : 1;
  let [kinds, parts] = [0, 0];
  list.rows.forEach((r, row) => {
    const n = picks ? (picks.get(row)?.length ?? 0) : r.count;
    if (!n) return;
    kinds++;
    parts += n;
    const note = (why: string, count = n, works = false): void => {
      const had = missing.get(why);
      if (had) {
        had.count += count;
        had.rows.push(row);
      } else missing.set(why, { why, count, rows: [row], ...(works ? { works: true as const } : {}) });
    };
    if (r.side) note('크기를 읽지 못한 구멍이나 홈이 있음');
    if (r.tilt) note('비스듬히 깎인 데의 크기를 읽지 못함');
    if (r.cavity) note('속에 막힌 빈 데가 있음');
    const own: Item[] = [];
    if (r.bar) {
      for (const x of barItems(r, row, n)) own.push(x);
      if (r.works?.some((w) => w.kind === 'shape')) note('윤곽에 네모가 아닌 데가 더 있는 각재');
      if (r.slope) note('모서리를 깎거나 둥글린 데가 있음: 그 길이는 더하지 않음');
    } else {
      const cut = edges.cut(row);
      const now = cut && !('why' in cut) ? cut : null;
      if (cut && !now) note('재단 크기를 셈하지 못해 마감 크기로 더함');
      if (r.slope) note('옆면이 비스듬한 판: 윤곽에는 가장 바깥의 길이로 들었고, 비스듬히 깎는 길이는 더하지 않음');
      const lost = { gone: 0, edge: 0 };
      const sawn = <X extends object>(l: readonly (X | 'gone' | 'edge')[] = []): X[] => l.flatMap((x) => (typeof x === 'object' ? [x] : (lost[x]++, [])));
      for (const x of now?.mills ?? r.mills ?? []) {
        const { kind, d, depth, len = 0, wide = 0 } = x;
        const through = kind === 'hole';
        if (d !== undefined) own.push(hole(through ? 'through' : 'blind', row, n, { d, depth, ...(through ? { through } : {}) }));
        // 둥글지 않은 관통 구멍은 윤곽을 도는 길이로 센다
        else if (!through && x.runs) for (const run of x.runs) own.push(slot(['groove', 'pocket'], row, n, { ...run, depth }));
        else if (!through) own.push(x.odd ? odd(row, n, x) : slot(['groove', 'pocket'], row, n, { ...x, len, wide }));
      }
      for (const x of now?.sides?.carves ?? r.carves ?? []) {
        if (x.kind === 'tip') own.push(hole('blind', row, n, { d: x.d!, depth: x.depth, tip: { depth: x.tip!, angle: x.angle! } }));
        else if (x.kind === 'sink') own.push(sunk(row, n, x));
        else own.push(slot(['groove', 'pocket'], row, n, { ...x, len: x.len!, wide: x.wide! }));
      }
      for (const x of sawn(now?.sides?.bores ?? r.bores)) own.push(hole('bore', row, n, x));
      for (const x of sawn(now?.sides?.slots ?? r.slots)) own.push(slot(['slot', 'mortise'], row, n, { ...x, open: x.open === 3 }));
      if (lost.edge) note('재단한 판의 끝에 걸려 크기를 적지 않은 구멍·홈', lost.edge * n, true);
      if (lost.gone) note('테이프에만 있어 재단한 판에는 없는 구멍·홈', lost.gone * n, true);
      const loops = edges.cutLoops(row);
      const around = (what: 0 | 1 | 2, l: readonly number[]): void => {
        if (l.length) own.push({ kind: 'contour', row, count: n * l.length, len: n * per * l.reduce((s, k) => s + (loops[k] ? roundLen(loops[k]) : 0), 0), exact: String(what), nums: [r.size[2]], say: ([t], num, unit) => mix`${F(uiText(AROUND[what]))}, 두께 ${num(t!)} ${unit}` });
      };
      const holes = (r.mills ?? []).filter((x) => x.kind === 'hole');
      const inner = new Set(holes.map((x) => x.on));
      // 재단 크기를 셈하지 못한 부품은 마감 윤곽이 도면층 FINISH에 있다
      around(0, loops.flatMap(({ layer }, k) => ((layer === 'OUTLINE' || layer === 'FINISH') && !inner.has(k) ? [k] : [])));
      around(1, holes.flatMap((x) => (x.d === undefined ? [x.on] : [])));
      around(2, holes.flatMap((x) => (x.d === undefined ? [] : [x.on])));
      for (const { mat, len, all, inner: hollow = 0, vary, mixed } of r.rims ?? []) {
        if (!edges.chosen.has(mat)) continue;
        // 고른 것만 셀 때는 낱개의 길이를 모르므로 하나의 길이로 곱한다
        if (n < r.count && (vary || mixed)) note('엣지가 낱개마다 다른 부품: 하나의 길이로 곱함');
        const long = n < r.count ? len * n : all;
        if (long) own.push({ kind: 'edge', row, count: n, len: long, exact: `0|${mat}`, nums: [], say: () => [nameText(mat)] });
        if (hollow) own.push({ kind: 'edge', row, count: n, len: hollow * n, exact: `1|${mat}`, nums: [], say: () => mix`${nameText(mat)}: 안쪽 구멍 둘레` });
      }
    }
    if (own.some((x) => x.kind === 'odd')) note('네모나지 않은 자리: 개수만 세고 길이는 더하지 않음');
    for (const x of own) items.push(x);
  });
  return { items, missing, kinds, parts };
}

export function workSums(list: PlateList, edges: Pick<EdgeView, 'cut' | 'cutLoops' | 'chosen'>, picks: Picks | null): WorkSums {
  const { items, missing, kinds, parts } = gather(list, edges, picks);
  const by = new Map<Kind, Map<string, Item[]>>();
  for (const x of items) {
    let kind = by.get(x.kind);
    if (!kind) by.set(x.kind, (kind = new Map()));
    const l = kind.get(x.exact);
    if (l) l.push(x);
    else kind.set(x.exact, [x]);
  }
  const groups = (Object.keys(TITLES) as Kind[]).flatMap((kind): WorkGroup[] => {
    const found = [...(by.get(kind) ?? [])].flatMap(([exact, l]) => gathered(l).map((x) => ({ ...x, exact })));
    if (!found.length) return [];
    found.sort((a, b) => a.at.reduce((d, v, k) => d || v - b.at[k]!, 0) || (a.exact < b.exact ? -1 : a.exact > b.exact ? 1 : 0));
    return [{ title: TITLES[kind], lines: found.map(({ items: l, at }): WorkLine => {
      // 각처럼 값에서 딸려 나오는 것은 가장 많은 것의 것을
      const most = l.reduce((m, x) => (x.count > m.count ? x : m));
      return { key: [kind, most.exact, ...at].join('|'), say: (n, unit) => most.say(at, n, unit), count: l.reduce((s, x) => s + x.count, 0), ...(most.len === undefined ? {} : { len: l.reduce((s, x) => s + x.len!, 0) }), rows: [...new Set(l.map((x) => x.row))], ...most.cols?.(at) };
    }) }];
  });
  const others = list.other.flatMap((x, i) => (x.why === 'void' ? [] : [i]));
  return { groups, missing: [...missing.values(), ...(others.length ? [{ why: '판이나 각재가 아니어서 부품 목록에 없는 것', count: others.reduce((s, i) => s + list.other[i]!.count, 0), rows: [], others }] : [])], kinds, parts, ...(list.rows.some((r) => r.no) ? { nos: list.rows.map((_, i) => noOf(list.rows, i)) } : {}) };
}

/** 부품 번호들. nos: 줄마다의 번호(없으면 차례 + 1) */
const runs = (rows: readonly number[], nos?: readonly number[]): [from: number, to: number][] => runsOf(rows.map((r) => nos?.[r] ?? r + 1));
/** 591차: 빠짐없이 적은 번호(CSV와 인쇄할 쪽) */
export const allNumbers = (rows: readonly number[], nos?: readonly number[]): string => runText(runs(rows, nos));
/** most: 이만큼만 적고 나머지는 수로 */
export function rowNumbers(rows: readonly number[], most: number, nos?: readonly number[]): Mixed {
  const l = runs(rows, nos);
  const rest = l.slice(most).reduce((s, [a, b]) => s + b - a + 1, 0);
  return rest ? [`부품 번호 ${runText(l.slice(0, most))} 외 ${fmtCount(rest)}종`] : [`부품 번호 ${runText(l)}`];
}

/** 가공 합계 CSV(partscsv.ts와 같은 꼴). 합계에 들지 않은 것을 맨 앞에 둔다. 지름 · 폭 · 깊이는 표에서 거르고 늘어놓을 수 있게 수로도 */
export function sumsCsv({ groups, missing, nos }: WorkSums, u: UnitsDisplay, lang: string): string {
  const comma = usesDecimalComma(lang);
  const { per, name: unit } = plainUnit(u);
  const len = (mm: number): string => num(mm / per, Math.ceil(2 + Math.log10(per)), comma);
  const cell = (v: number | undefined): string => (v === undefined ? '' : len(v));
  const rows = (l: readonly number[]): string => text(allNumbers(l, nos));
  return table(
    ['가공', '규격', '지름', '폭', '깊이', '개수', '길이의 합', '단위', '부품 번호'],
    [
      ...missing.map((x) => [text(uiText('합계에 들지 않았거나 따로 볼 것')), text(uiText(x.why)), '', '', '', String(x.count), '', '', rows(x.rows)]),
      ...groups.flatMap(({ title, lines }) => lines.map((x) => [text(uiText(title)), text(mixText(x.say(len, unit))), cell(x.d), cell(x.wide), cell(x.depth), String(x.count), cell(x.len), text(unit), rows(x.rows)])),
    ],
    comma,
  );
}
