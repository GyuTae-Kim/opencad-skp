/** 판 부품의 이름과 옆면 구멍·홈, 넓은 면의 원뿔과 V홈 등(573차)을 적는 글(목록의 세부와 CSV — platesview.ts, 두 판 견주기 — versusview.ts). 572차에 platesview.ts에서 옮겼다 */
import { fileText as F, joinMixed, mix, nameText, type Mixed } from './filetext';
import { fmtCount, fmtNum } from './format';
import { mixText, uiText } from './i18n';
import type { SideCut } from '../convert/sidecuts';
import { twinNo } from './partno';
import type { PlateBarWork, PlateBore, PlateCarve, PlateMill, PlateRim, PlateRimSpan, PlateRow, PlateShape, PlateSlot } from './protocol';

/** 이름들(앞의 셋까지) */
export function names(r: { readonly names: readonly string[] }): Mixed {
  const first = joinMixed(r.names.slice(0, 3).map((n) => [nameText(n)]), ', ');
  return r.names.length > 3 ? mix`${first} 외 ${fmtCount(r.names.length - 3)}개` : first;
}
export const app = (s: string): Mixed => [{ file: s, ui: true }];
/** 591차: 화면의 묶음을 인쇄할 쪽에도 쓴다 — 인쇄할 쪽은 번역층이 보지 않으므로 앱 글을 지금 언어로 바꿔 넣는다. 이미 옮긴 칸(data-i18n-skip)은 그대로 둔다 */
export function inked<T extends Element>(el: T): T {
  if (el.hasAttribute('data-i18n-skip')) return el;
  for (const x of el.childNodes)
    if (x.nodeType === Node.TEXT_NODE) x.nodeValue = uiText(x.nodeValue!);
    else if (x instanceof Element) inked(x);
  return el;
}
/** 변의 이름(PlateBore.side 차례, 끝은 574차 PlateRimSpan) */
const SIDES = ['왼쪽 변', '오른쪽 변', '위쪽 변', '아래쪽 변', '비스듬한 변', '휜 변'] as const;
/** 적는 글이 같은 것끼리 */
export function alike<T extends object>(l: readonly T[], key: (x: T) => unknown[]): T[][] {
  const by = new Map<string, T[]>();
  for (const x of l) {
    const k = key(x).join('|');
    const same = by.get(k);
    if (same) same.push(x);
    else by.set(k, [x]);
  }
  return [...by.values()];
}
// 틀 안의 틀은 옮겨지지 않는다 — 먼저 옮겨서 끼운다
export const put = (m: Mixed): ReturnType<typeof F> => F(mixText(m));
/** 변의 이름. 변이 판의 길이·폭보다 짧으면(꺾인 판) 어느 변인지 길이로 알린다 */
const sideName = ({ size }: Pick<PlateRow, 'size'>, { side, edge }: Pick<PlateBore, 'side' | 'edge'>, n: (mm: number) => string): Mixed | ReturnType<typeof F> =>
  side < 4 && Math.abs(edge - size[side < 2 ? 1 : 0]) < 0.15 ? app(SIDES[side]) : put(mix`${app(SIDES[side])}(길이 ${n(edge)})`);
/** 570차: 다른 홈·구멍과 이어진 것 */
const tied = (x: { joined?: true }, said: Mixed): Mixed => (x.joined ? mix`${put(said)}(이어짐)` : said);
type Num = (mm: number) => string;
type Bit = string | ReturnType<typeof F>;
/** 한 마디에 든 것들의 자리를 잇는 글이나, 자리들을 한꺼번에 적는 꼴(588차 가공 도면 — 같은 간격이면 첫 자리와 간격으로) */
export type Seats = string | ((at: readonly number[]) => Bit);
const seats = (at: readonly number[], n: Num, sep: Seats): Bit => (typeof sep === 'string' ? at.map(n).join(sep) : sep(at));
/** 577차: 재단한 판에서의 값(convert/sidecuts.ts — 줄의 것과 같은 차례)과 그 수를 적는 꼴 */
export interface Sawn<X> {
  cut: readonly SideCut<X>[];
  n: Num;
}
/** 577차: 재단한 판에서는 달라지는 것만 뒤에 붙인다. own: 한 묶음의 재단한 값들, bits: 마감과 달라진 글들, quiet: 같으면 아무 말도 붙이지 않는다(넓은 면의 가공) */
const sawn = <X,>(said: Mixed, own: readonly SideCut<X>[], bits: (l: readonly X[]) => Mixed[], quiet = false): Mixed => {
  if (own[0] === 'gone') return mix`${put(said)}(테이프에만 있어 재단한 판에는 없음)`;
  if (own[0] === 'edge') return mix`${put(said)}(재단한 판의 끝에 걸려 자리를 적지 않음)`;
  const l = bits(own as readonly X[]);
  if (!l.length && quiet) return said;
  return l.length ? mix`${put(said)}(재단한 판에서는 ${put(joinMixed(l.map((x) => [put(x)]), ', '))})` : mix`${put(said)}(재단한 판에서도 같음)`;
};
/** 줄의 것 → 재단한 판의 것 */
const pairs = <X,>(l: readonly X[], by: Sawn<X> | undefined): ReadonlyMap<X, SideCut<X>> => new Map(by ? l.map((x, i): [X, SideCut<X>] => [x, by.cut[i] ?? x]) : []);
/** 573차: 구멍의 지름. 입구가 접시 자리면 그 지름과 각도 */
export const boreWide = (d: number, sink: PlateBore['sink'], n: Num): Bit => (sink ? put(mix`${n(d)}(입구는 접시 자리로 ${n(sink.d)}, ${fmtCount(sink.angle)}°)`) : n(d));
/** 구멍의 깊이. 573차: 끝이 뾰족하면 곧은 데까지의 깊이와 뾰족한 끝까지의 깊이를 갈라 적는다 */
export const boreDeep = ({ depth, through, tip }: Pick<PlateBore, 'depth' | 'through' | 'tip'>, n: Num): Bit =>
  through ? put(mix`${n(depth)}(관통)`)
  : !tip ? n(depth)
  : depth ? put(mix`${n(depth)}(곧은 데까지, 뾰족한 끝까지는 ${n(tip.depth)}, 끝의 각 ${fmtCount(tip.angle)}°)`)
  : put(mix`${n(tip.depth)}(곧은 데 없이 뾰족한 끝까지, 끝의 각 ${fmtCount(tip.angle)}°)`);
/** 573차: 홈의 폭과, 네모가 아닌 단면. 579차: 모퉁이가 둥근 자리는 모퉁이의 반지름 */
export function slotWide(wide: number, shape: PlateShape | undefined, n: Num, corner?: PlateSlot['corner']): Bit {
  if (corner) return corner.some ? put(mix`${n(wide)}(모퉁이 ${fmtCount(corner.some)}개만 둥글고 반지름 ${n(corner.r)})`) : put(mix`${n(wide)}(모퉁이 반지름 ${n(corner.r)})`);
  if (!shape) return n(wide);
  const { form, foot, neck = 0, angle = 0 } = shape;
  if (form === 'tee') return put(mix`${n(wide)}(T홈, 속의 폭 ${n(foot)}, 속은 깊이 ${n(neck)}부터)`);
  if (form === 'dove') return put(mix`${n(wide)}(주먹장 홈, 바닥의 폭 ${n(foot)})`);
  return foot ? put(mix`${n(wide)}(V홈, 바닥의 폭 ${n(foot)}, 각 ${fmtCount(angle)}°)`) : put(mix`${n(wide)}(V홈, 각 ${fmtCount(angle)}°)`);
}
/** 585차: 넓은 면 홈의 길이. 둥글거나 다른 홈과 만난 끝이 있으면 그것도 */
export function runLong(len: number, shape: Pick<PlateShape, 'round' | 'met'> | undefined, n: Num): Bit {
  const { round, met } = shape ?? {};
  if (round && met) return put(mix`${n(len)}(한쪽 끝은 둥글고 다른 끝은 다른 홈과 만남)`);
  if (round) return round > 1 ? put(mix`${n(len)}(두 끝이 둥긂)`) : put(mix`${n(len)}(한쪽 끝이 둥긂)`);
  if (met) return met > 1 ? put(mix`${n(len)}(두 끝이 다른 홈과 만남)`) : put(mix`${n(len)}(한쪽 끝이 다른 홈과 만남)`);
  return n(len);
}
/** 585차: 넓은 면 홈의 깊이. 접는 선이면 남은 두께도 */
export const runDeep = (depth: number, shape: PlateShape | undefined, n: Num): Bit => (shape?.fold === undefined ? n(depth) : put(mix`${n(depth)}(접는 선, 남은 두께 ${n(shape.fold)})`));
/** 573차: 접시 자리의 깊이. 겉면보다 낮은 데서 시작하면 그 깊이부터 */
export const sinkDeep = ({ depth, from }: Pick<PlateCarve, 'depth' | 'from'>, n: Num): Bit => (from ? put(mix`${n(depth)}(${n(from)}부터)`) : n(depth));
/** 573차: 넓은 면의 끝이 뾰족한 구멍, 접시 자리, V홈·주먹장 홈·T홈: 크기가 같은 것끼리 한 마디. 577차: 테이프를 붙일 변까지 트인 홈은 재단한 판에서의 길이도 */
export function carveTexts(carves: readonly PlateCarve[], n: Num, unit: string, by?: Sawn<PlateCarve>): Mixed[] {
  const cut = pairs(carves, by);
  const say = (x: PlateCarve, many: number): Mixed => {
    const { kind, depth, tip = 0, angle = 0, shape, d = 0, hole = 0, len = 0, wide = 0 } = x;
    if (kind === 'tip') return mix`끝이 뾰족한 구멍 ${fmtCount(many)}개: 지름 ${n(d)}, 깊이 ${boreDeep({ depth, tip: { depth: tip, angle } }, n)} ${unit}`;
    if (kind === 'sink') return mix`접시 자리 ${fmtCount(many)}개: 입구 지름 ${n(d)}, 구멍 지름 ${n(hole)}, 깊이 ${sinkDeep(x, n)} ${unit}, 각 ${fmtCount(angle)}°`;
    return mix`넓은 면 홈 ${fmtCount(many)}개: 길이 ${runLong(len, shape, n)}, 폭 ${slotWide(wide, shape, n)}, 깊이 ${runDeep(depth, shape, n)} ${unit}`;
  };
  return alike(carves, (x) => [!!x.back, mixText(say(x, 1)), by?.n((cut.get(x) as PlateCarve).len ?? 0)]).map((l) => {
    const m = say(l[0]!, l.length);
    const said = l[0]!.back ? mix`${put(m)}(뒷면)` : m;
    const { len = 0 } = l[0]!;
    return by ? sawn(said, [cut.get(l[0]!)!], ([now]) => (by.n(len) === by.n(now!.len ?? 0) ? [] : [mix`홈 길이 ${by.n(now!.len!)}`]), true) : said;
  });
}
/** 588차: 적는 글이 같은지 견줄 열쇠(자리와 고리의 번호는 뺀다). 글을 만들어 견주면 구멍마다 한 번씩 옮겨야 한다 */
export const sameKey = (x: object, n: Num): string => JSON.stringify(x, (k, v: unknown) => (k === 'on' || k === 'at' || k === 'isles' || k === 'runs' ? undefined : typeof v === 'number' ? n(v) : v));
/** 같은 수를 거듭 적지 않는다(구멍이 많은 판에는 같은 지름과 깊이가 되풀이된다) */
export function remembered(n: Num): Num {
  const had = new Map<number, string>();
  return (v) => {
    let s = had.get(v);
    if (s === undefined) had.set(v, (s = n(v)));
    return s;
  };
}
/** 588차: 서로 이어진 네모난 홈은 저마다 하나로 */
export const millBits = (x: PlateMill): (PlateMill & { joined?: true })[] => (x.kind === 'pocket' && x.runs ? x.runs.map((run) => ({ kind: x.kind, ...(x.back ? { back: x.back } : {}), depth: x.depth, on: x.on, ...run, joined: true })) : [x]);
/** 588차: 적는 차례: 둥근 것부터, 뚫린 것부터, 앞면의 것부터, 작은 것부터(고리의 차례는 놓인 자세에 따라 다르다) */
export function millSort<X>(l: readonly X[], of: (x: X) => PlateMill): X[] {
  const value = (x: PlateMill): number[] => [x.d === undefined ? 1 : 0, x.kind === 'hole' ? 0 : 1, x.odd ? 1 : 0, x.back ? 1 : 0, x.d ?? 0, x.wide ?? 0, x.len ?? 0, x.depth];
  return l.map((x) => ({ x, v: value(of(x)) })).sort((p, q) => p.v.reduce((s, v, k) => s || v - q.v[k]!, 0)).map((p) => p.x);
}
/**
 * 588차: 넓은 면에 곧게 판 구멍과 홈: 크기가 같은 것끼리 한 마디. 값은 가공 합계와 같은 것이다(PlateRow.mills)
 * 전에는 줄에 구멍의 개수와 홈의 깊이만 적어, 부품 하나를 들고 일하는 사람이 어느 날을 쓸지 알 수 없었다. by: 테이프를 붙일 변까지 트인 홈은 재단한 판에서의 크기도
 */
export function millTexts(mills: readonly PlateMill[], n: Num, unit: string, by?: Sawn<PlateMill>): Mixed[] {
  const say = ({ kind, back, d, len = 0, wide = 0, depth, round, corner, odd, joined }: PlateMill & { joined?: true }, count: number): Mixed => {
    const [long, across] = [runLong(len, round ? { round } : undefined, n), slotWide(wide, undefined, n, corner)];
    if (kind === 'hole')
      return d !== undefined ? mix`넓은 면 관통 구멍 ${fmtCount(count)}개: 지름 ${n(d)} ${unit}`
        : odd ? mix`넓은 면 네모나지 않은 관통 구멍 ${fmtCount(count)}개: 두른 네모의 길이 ${n(len)}, 폭 ${n(wide)} ${unit}`
        : mix`넓은 면 둥글지 않은 관통 구멍 ${fmtCount(count)}개: 길이 ${long}, 폭 ${across} ${unit}`;
    const said = tied(joined ? { joined } : {}, d !== undefined ? mix`넓은 면 막힌 구멍 ${fmtCount(count)}개: 지름 ${n(d)}, 깊이 ${n(depth)} ${unit}`
      : odd ? mix`넓은 면 네모나지 않은 홈 ${fmtCount(count)}개: 두른 네모의 길이 ${n(len)}, 폭 ${n(wide)}, 깊이 ${n(depth)} ${unit}`
      : mix`넓은 면 홈 ${fmtCount(count)}개: 길이 ${long}, 폭 ${across}, 깊이 ${n(depth)} ${unit}`);
    return back ? mix`${put(said)}(뒷면)` : said;
  };
  // 재단한 판의 것: 이어진 홈은 저마다의 것끼리(재단한 고리를 다시 가르지 못했으면 모른다)
  const all = mills.flatMap((x, i): { x: PlateMill & { joined?: true }; now?: PlateMill | null }[] => {
    const bits = millBits(x);
    if (!by) return bits.map((b) => ({ x: b }));
    const cut = millBits(by.cut[i] as PlateMill);
    return bits.map((b, k) => ({ x: b, now: cut.length === bits.length ? cut[k]! : null }));
  });
  const later = ({ x, now }: (typeof all)[number]): Mixed[] => {
    if (!by || now === undefined) return [];
    if (!now) return [['길이가 다름']];
    const differ = (k: 'd' | 'len' | 'wide'): boolean => x[k] !== undefined && now[k] !== undefined && by.n(x[k]) !== by.n(now[k]);
    return [...(differ('d') ? [mix`지름 ${by.n(now.d!)}`] : []), ...(differ('len') ? [x.kind === 'hole' ? mix`구멍 길이 ${by.n(now.len!)}` : mix`홈 길이 ${by.n(now.len!)}`] : []), ...(differ('wide') ? [mix`폭 ${by.n(now.wide!)}`] : [])];
  };
  const sorted = millSort(all, (a) => a.x);
  const [own, sawnBy] = [remembered(n), by && remembered(by.n)];
  return alike(sorted, ({ x, now }) => [sameKey(x, own), sawnBy && (now ? sameKey(now, sawnBy) : '')]).map((l) => {
    const [said, bits] = [say(l[0]!.x, l.length), later(l[0]!)];
    return bits.length ? mix`${put(said)}(재단한 판에서는 ${put(joinMixed(bits.map((x) => [put(x)]), ', '))})` : said;
  });
}
/** 588차: 크기를 적은 넓은 면의 것(mills · carves)에 들지 않은 관통 구멍의 수와 홈의 깊이들(mm). 크기를 읽지 못한 비스듬한 자리의 바닥 등이다 */
export function untold({ holes, depths, mills = [], carves = [] }: Pick<PlateRow, 'holes' | 'depths' | 'mills' | 'carves'>): { holes: number; depths: number[] } {
  const told = [...mills.flatMap((x) => (x.kind === 'pocket' ? [x.depth] : [])), ...carves.flatMap((x) => (x.kind === 'groove' ? [x.depth] : []))];
  return { holes: holes - mills.filter((x) => x.kind === 'hole').length, depths: depths.filter((v) => !told.some((d) => Math.abs(d - v) < 0.06)) };
}
/** 옆면 구멍: 변과 크기, 앞면에서의 거리가 같은 것끼리 한 마디. 577차: 재단한 판에서의 깊이와 자리를 뒤에 */
export function boreTexts(r: Pick<PlateRow, 'size'>, bores: readonly PlateBore[], n: (mm: number) => string, unit: string, sep: Seats = ', ', by?: Sawn<PlateBore>): Mixed[] {
  const cut = pairs(bores, by);
  const sized = ({ d, depth, tip, sink }: PlateBore, m: Num): unknown[] => [m(d), m(depth), tip && [m(tip.depth), tip.angle], sink && [m(sink.d), sink.angle]];
  const later = (x: PlateBore): unknown[] => {
    const now = cut.get(x);
    return typeof now === 'object' ? [...sized(now, by!.n), !!now.through] : [now];
  };
  return alike(bores, (x) => [x.side, n(x.edge), n(x.z), !!x.through, !!x.joined, ...sized(x, n), ...later(x)]).map((l) => {
    const { side, d, z, sink } = l[0]!;
    const name = sideName(r, l[0]!, n);
    const [across, deep] = [boreWide(d, sink, n), boreDeep(l[0]!, n)];
    const at = seats(l.map((x) => x.at), n, sep);
    const said = tied(l[0]!, side < 2
      ? mix`${name} 구멍 ${fmtCount(l.length)}개: 지름 ${across}, 깊이 ${deep}, 앞면에서 ${n(z)}, 아래 끝에서 ${at} ${unit}`
      : mix`${name} 구멍 ${fmtCount(l.length)}개: 지름 ${across}, 깊이 ${deep}, 앞면에서 ${n(z)}, 왼쪽 끝에서 ${at} ${unit}`);
    if (!by) return said;
    return sawn(said, l.map((x) => cut.get(x)!), (now) => {
      const [was, own, m] = [l[0]!, now[0]!, by.n];
      const ats = (k: readonly PlateBore[]): Bit => seats(k.map((x) => x.at), m, sep);
      return [
        ...(mixText([boreWide(was.d, was.sink, m)]) === mixText([boreWide(own.d, own.sink, m)]) ? [] : [was.sink && !own.sink ? mix`지름 ${m(own.d)}(접시 자리 없음)` : mix`지름 ${boreWide(own.d, own.sink, m)}`]),
        ...(mixText([boreDeep(was, m)]) === mixText([boreDeep(own, m)]) ? [] : [mix`깊이 ${boreDeep(own, m)}`]),
        ...(mixText([ats(l)]) === mixText([ats(now)]) ? [] : [side < 2
          ? mix`아래 끝에서 ${ats(now)}`
          : mix`왼쪽 끝에서 ${ats(now)}`]),
      ];
    });
  });
}
/** 끝이 트인 홈이 어디부터 어디까지인가 */
const slotFrom = ({ side, open }: Pick<PlateSlot, 'side' | 'open'>, long: string): Mixed =>
  open === 3 ? ['끝에서 끝까지']
  : side < 2 ? (open === 1 ? [`아래 끝부터 길이 ${long}`] : [`위 끝부터 길이 ${long}`])
  : open === 1 ? [`왼쪽 끝부터 길이 ${long}`] : [`오른쪽 끝부터 길이 ${long}`];
/** 566차: 옆면의 네모난 홈과 구멍: 변과 크기, 앞면에서의 거리가 같은 것끼리 한 마디. 끝이 트인 것은 그 끝부터의 길이로. 577차: 재단한 판에서 달라지는 것을 뒤에 */
export function slotTexts(r: Pick<PlateRow, 'size'>, slots: readonly PlateSlot[], n: (mm: number) => string, unit: string, sep: Seats = ', ', by?: Sawn<PlateSlot>): Mixed[] {
  const cut = pairs(slots, by);
  const say = (l: readonly PlateSlot[]): Mixed => {
    const { side, len, depth, z, open, through, round, tip } = l[0]!;
    const wide = slotWide(l[0]!.wide, l[0]!.shape, n, l[0]!.corner);
    const name = sideName(r, l[0]!, n);
    const long = n(len);
    const deep = through ? put(mix`${n(depth)}(관통)`) : n(depth);
    if (open) {
      const from = slotFrom(l[0]!, long);
      // 570차: 바닥이 반원인 것 — 깊이는 가장 깊은 데까지
      if (round === 'floor') return mix`${name} 바닥이 둥근 홈 ${fmtCount(l.length)}개: ${put(from)}, 폭 ${wide}, 깊이 ${deep}, 앞면에서 홈까지 ${n(z)} ${unit}`;
      // 569차: 트이지 않은 끝만 반원인 것 — 길이는 트인 끝에서 둥근 끝까지
      if (round) return mix`${name} 한쪽 끝만 둥근 홈 ${fmtCount(l.length)}개: ${put(from)}, 폭 ${wide}, 깊이 ${deep}, 앞면에서 홈까지 ${n(z)} ${unit}`;
      return mix`${name} 홈 ${fmtCount(l.length)}개: ${put(from)}, 폭 ${wide}, 깊이 ${deep}, 앞면에서 홈까지 ${n(z)} ${unit}`;
    }
    const at = seats(l.map((x) => x.at), n, sep);
    if (round === 'floor')
      return side < 2
        ? mix`${name} 바닥이 둥근 홈 ${fmtCount(l.length)}개: 길이 ${long}, 폭 ${wide}, 깊이 ${deep}, 앞면에서 홈까지 ${n(z)}, 아래 끝에서 홈까지 ${at} ${unit}`
        : mix`${name} 바닥이 둥근 홈 ${fmtCount(l.length)}개: 길이 ${long}, 폭 ${wide}, 깊이 ${deep}, 앞면에서 홈까지 ${n(z)}, 왼쪽 끝에서 홈까지 ${at} ${unit}`;
    // 570차: 두 끝이 막힌 채 한쪽만 반원인 것 — 길이는 곧은 끝에서 둥근 끝까지
    if (round === 'end') {
      const end = put([side < 2 ? (tip === 1 ? '아래쪽 끝' : '위쪽 끝') : tip === 1 ? '왼쪽 끝' : '오른쪽 끝']);
      return side < 2
        ? mix`${name} 한쪽 끝만 둥근 홈 ${fmtCount(l.length)}개: 길이 ${long}, 폭 ${wide}, 깊이 ${deep}, 앞면에서 홈까지 ${n(z)}, 아래 끝에서 홈까지 ${at} ${unit}, 둥근 쪽은 ${end}`
        : mix`${name} 한쪽 끝만 둥근 홈 ${fmtCount(l.length)}개: 길이 ${long}, 폭 ${wide}, 깊이 ${deep}, 앞면에서 홈까지 ${n(z)}, 왼쪽 끝에서 홈까지 ${at} ${unit}, 둥근 쪽은 ${end}`;
    }
    // 567차: 두 끝이 반원인 것(도미노) — 길이는 둥근 끝에서 끝까지
    if (round)
      return side < 2
        ? mix`${name} 끝이 둥근 홈 ${fmtCount(l.length)}개: 길이 ${long}, 폭 ${wide}, 깊이 ${deep}, 앞면에서 홈까지 ${n(z)}, 아래 끝에서 홈까지 ${at} ${unit}`
        : mix`${name} 끝이 둥근 홈 ${fmtCount(l.length)}개: 길이 ${long}, 폭 ${wide}, 깊이 ${deep}, 앞면에서 홈까지 ${n(z)}, 왼쪽 끝에서 홈까지 ${at} ${unit}`;
    return side < 2
      ? mix`${name} 홈 ${fmtCount(l.length)}개: 길이 ${long}, 폭 ${wide}, 깊이 ${deep}, 앞면에서 홈까지 ${n(z)}, 아래 끝에서 홈까지 ${at} ${unit}`
      : mix`${name} 홈 ${fmtCount(l.length)}개: 길이 ${long}, 폭 ${wide}, 깊이 ${deep}, 앞면에서 홈까지 ${n(z)}, 왼쪽 끝에서 홈까지 ${at} ${unit}`;
  };
  const sized = (x: PlateSlot, m: Num): unknown[] => [m(x.len), m(x.depth), m(x.z), x.open, mixText([slotWide(x.wide, x.shape, m, x.corner)])];
  const later = (x: PlateSlot): unknown[] => {
    const now = cut.get(x);
    return typeof now === 'object' ? [...sized(now, by!.n), !!now.through] : [now];
  };
  return alike(slots, (x) => [x.side, n(x.edge), !!x.through, x.round, x.tip, !!x.joined, ...sized(x, n), ...later(x)]).map((l) => {
    const said = tied(l[0]!, say(l));
    if (!by) return said;
    return sawn(said, l.map((x) => cut.get(x)!), (now) => {
      const [was, own, m] = [l[0]!, now[0]!, by.n];
      const ats = (k: readonly PlateSlot[]): Bit => seats(k.map((x) => x.at), m, sep);
      const wide = (x: PlateSlot): Bit => slotWide(x.wide, x.shape, m, x.corner);
      const deep = (x: PlateSlot): Bit => (x.through ? put(mix`${m(x.depth)}(관통)`) : m(x.depth));
      const long = m(own.len);
      return [
        ...(own.open ? (mixText(slotFrom(was, m(was.len))) === mixText(slotFrom(own, long)) ? [] : [slotFrom(own, long)]) : long === m(was.len) ? [] : [mix`홈 길이 ${long}`]),
        ...(mixText([wide(was)]) === mixText([wide(own)]) ? [] : [mix`폭 ${wide(own)}`]),
        ...(mixText([deep(was)]) === mixText([deep(own)]) ? [] : [mix`깊이 ${deep(own)}`]),
        ...(m(was.z) === m(own.z) ? [] : [mix`앞면에서 홈까지 ${m(own.z)}`]),
        ...(own.open || mixText([ats(l)]) === mixText([ats(now)]) ? [] : [own.side < 2
          ? mix`아래 끝에서 홈까지 ${ats(now)}`
          : mix`왼쪽 끝에서 홈까지 ${ats(now)}`]),
      ];
    });
  });
}

/**
 * 579차: 각재의 면(PlateBarWork.face 차례) — 긴 쪽을 가로로, 앞쪽 면이 보이게 놓은 모양(DXF)에서 본 쪽.
 * 사전에서 「왼쪽 끝」은 문장 속의 꼴(at the left end)이고 「뒷면」은 면의 뒤쪽들이라, 줄 앞에 홀로 서는 이름은 따로 둔다
 */
export const FACES = ['왼쪽 끝면', '오른쪽 끝면', '위쪽 면', '아래쪽 면', '앞쪽 면', '뒤쪽 면', '비스듬한 면'] as const;
type BarKind = 'hole' | 'sink' | 'tenon' | 'odd' | 'floor' | 'end' | 'oblong' | 'slot';
const barKind = ({ kind, round }: PlateBarWork): BarKind => (kind === 'hole' || kind === 'sink' || kind === 'tenon' || kind === 'odd' ? kind : round === 'floor' || round === 'end' ? round : round ? 'oblong' : 'slot');
/** 크기를 한 문장으로(나라마다 낱말의 차례와 꼴이 달라 마디로 나누지 않는다) */
function barSize(w: PlateBarWork, n: Num): Mixed {
  const { kind, d = 0, len = 0, wide = 0, thick = 0, corner, hole = 0, angle = 0, through, full, shape, tip, sink, open } = w;
  const depth = w.depth ?? 0;
  if (kind === 'hole') return mix`지름 ${boreWide(d, sink, n)}, 깊이 ${boreDeep({ depth, tip, ...(through ? { through } : {}) }, n)}`;
  if (kind === 'sink') return mix`입구 지름 ${n(d)}, 구멍 지름 ${n(hole)}, 각 ${fmtCount(angle)}°, 깊이 ${sinkDeep({ ...w, depth }, n)}`;
  if (kind === 'tenon') return mix`폭 ${n(wide)}, 두께 ${n(thick)}, 길이 ${n(len)}`;
  const across = full ? put(mix`${n(wide)}(면의 폭 모두)`) : slotWide(wide, shape, n, corner);
  const deep = through ? put(mix`${n(depth)}(관통)`) : n(depth);
  if (open === 3) return mix`끝에서 끝까지, 폭 ${across}, 깊이 ${deep}`;
  if (open === 1) return mix`왼쪽 끝부터 길이 ${n(len)}, 폭 ${across}, 깊이 ${deep}`;
  if (open === 2) return mix`오른쪽 끝부터 길이 ${n(len)}, 폭 ${across}, 깊이 ${deep}`;
  return mix`길이 ${runLong(len, shape, n)}, 폭 ${across}, 깊이 ${kind === 'groove' ? runDeep(depth, shape, n) : deep}`;
}
/** 크기 뒤에 자리를 붙인다: l은 크기가 같은 것들. 쉼표가 언어마다 달라 자리의 짝마다 한 문장으로 둔다 */
function barSeat(l: readonly PlateBarWork[], n: Num, sep: Seats): Mixed {
  const { face, kind, open, full } = l[0]!;
  const [size, a, b] = [put(barSize(l[0]!, n)), seats(l.map((w) => w.at[0]), n, sep), n(l[0]!.at[1])];
  const [end, front] = [face < 2, face === 4 || face === 5];
  if (kind === 'tenon') return mix`${size}, 앞쪽 면에서 장부까지 ${b}, 아래쪽 면에서 장부까지 ${a}`;
  if (kind !== 'slot')
    return end ? mix`${size}, 앞쪽 면에서 ${b}, 아래쪽 면에서 ${a}`
      : front ? mix`${size}, 왼쪽 끝에서 ${a}, 아래쪽 면에서 ${b}`
      : mix`${size}, 왼쪽 끝에서 ${a}, 앞쪽 면에서 ${b}`;
  // 끝까지 이어진 것(open)은 길이 쪽 자리를, 면의 폭 모두인 것(full)은 폭 쪽 자리를 적지 않는다
  if (open)
    return full ? barSize(l[0]!, n)
      : front ? mix`${size}, 아래쪽 면에서 홈까지 ${b}`
      : mix`${size}, 앞쪽 면에서 홈까지 ${b}`;
  if (full)
    return end ? mix`${size}, 아래쪽 면에서 홈까지 ${a}`
      : mix`${size}, 왼쪽 끝에서 홈까지 ${a}`;
  return end ? mix`${size}, 앞쪽 면에서 홈까지 ${b}, 아래쪽 면에서 홈까지 ${a}`
    : front ? mix`${size}, 왼쪽 끝에서 홈까지 ${a}, 아래쪽 면에서 홈까지 ${b}`
    : mix`${size}, 왼쪽 끝에서 홈까지 ${a}, 앞쪽 면에서 홈까지 ${b}`;
}
/** 면 이름. 어깨나 따낸 자리의 바닥에 난 것은 얼마나 들어간 데인지 */
const faceName = (face: PlateBarWork['face']): ReturnType<typeof F> => F(uiText(FACES[face]));
const barFace = ({ face, sunk }: PlateBarWork, n: Num): ReturnType<typeof F> => (sunk ? put(mix`${faceName(face)}(${n(sunk)} 들어간 데)`) : faceName(face));
/**
 * 579차: 각재의 가공: 면과 크기가 같은 것끼리 한 마디. 자리는 부재의 가장 바깥에서 — 길이는 왼쪽 끝에서, 앞뒤와 두 끝의 높이는 아래쪽 면에서, 위아래와 두 끝의 두께 쪽은 앞쪽 면에서.
 * 구멍은 가운데까지, 홈은 가까운 벽까지(「홈까지」)
 */
export function barTexts(works: readonly PlateBarWork[], n: Num, unit: string, sep: Seats = ', '): Mixed[] {
  const own = (w: PlateBarWork): unknown[] => [w.face, w.kind, w.sunk && n(w.sunk), w.round, w.tipped, !!w.joined, w.short, w.angle, w.open, mixText([put(barSize(w, n))]), n(w.at[1])];
  return alike(works, own).map((l): Mixed => {
    const w = l[0]!;
    if (w.kind === 'shape') return ['네모가 아닌 데가 윤곽에 더 있음(DXF에서 확인)'];
    const name = barFace(w, n);
    if (w.kind === 'miter') return mix`${name} 비스듬히 자름: 직각에서 ${fmtNum(w.angle ?? 0, 1)}°, 짧은 쪽은 ${faceName(w.short ?? 2)}`;
    return barTail(w, barLine(w, l.length, put(barSeat(l, n, sep)), n, unit));
  });
}
/** 어느 끝이 둥근지와, 다른 것과 이어졌는지를 뒤에 붙인다 */
function barTail(w: PlateBarWork, line: Mixed): Mixed {
  if (w.kind === 'tenon') return line;
  const [low, high]: [Mixed, Mixed] = w.face < 2 ? [['아래쪽 끝'], ['위쪽 끝']] : [['왼쪽 끝'], ['오른쪽 끝']];
  return tied(w, w.tipped ? mix`${put(line)}, 둥근 쪽은 ${put(w.tipped === 1 ? low : high)}` : line);
}
/** 591차: 자리를 뺀 글(자리는 도면의 표에 따로 적는다) */
export const barSaid = (w: PlateBarWork, count: number, n: Num, unit: string): Mixed => barTail(w, barWork(w, count, n, unit));
/** 면과 갈래, 개수, 크기나 자리의 글(said) */
function barLine(w: PlateBarWork, count: number, said: ReturnType<typeof F>, n: Num, unit: string): Mixed {
  const [name, kind] = [barFace(w, n), barKind(w)];
  if (kind === 'tenon') return mix`${name} 장부: ${said} ${unit}`;
  return kind === 'hole' ? mix`${name} 구멍 ${fmtCount(count)}개: ${said} ${unit}`
    : kind === 'sink' ? mix`${name} 접시 자리 ${fmtCount(count)}개: ${said} ${unit}`
    : kind === 'odd' ? mix`${name} 네모나지 않은 홈 ${fmtCount(count)}개: ${said} ${unit}`
    : kind === 'floor' ? mix`${name} 바닥이 둥근 홈 ${fmtCount(count)}개: ${said} ${unit}`
    : kind === 'end' ? mix`${name} 한쪽 끝만 둥근 홈 ${fmtCount(count)}개: ${said} ${unit}`
    : kind === 'oblong' ? mix`${name} 끝이 둥근 홈 ${fmtCount(count)}개: ${said} ${unit}`
    : mix`${name} 홈 ${fmtCount(count)}개: ${said} ${unit}`;
}
/** 580차: 각재의 가공 몇 개를 자리 없이 면과 크기로만 */
export const barWork = (w: PlateBarWork, count: number, n: Num, unit: string): Mixed => barLine(w, count, put(barSize(w, n)), n, unit);
/** 두 판 견주기: 크기가 다르고 자리를 견줄 수 없는 각재에서는 면과 자리 없이 규격과 개수만 */
export function barSums(sums: readonly { spec: PlateBarWork; was: number; now: number }[], n: Num, unit: string): Mixed[] {
  return sums.map(({ spec, was, now }): Mixed => {
    if (spec.kind === 'miter') return mix`비스듬히 자른 끝 ${fmtCount(was)}개 → ${fmtCount(now)}개: 직각에서 ${fmtNum(spec.angle ?? 0, 1)}°`;
    const [said, kind] = [put(barSize(spec, n)), barKind(spec)];
    return kind === 'hole' ? mix`구멍 ${fmtCount(was)}개 → ${fmtCount(now)}개: ${said} ${unit}`
      : kind === 'sink' ? mix`접시 자리 ${fmtCount(was)}개 → ${fmtCount(now)}개: ${said} ${unit}`
      : kind === 'tenon' ? mix`장부 ${fmtCount(was)}개 → ${fmtCount(now)}개: ${said} ${unit}`
      : kind === 'odd' ? mix`네모나지 않은 홈 ${fmtCount(was)}개 → ${fmtCount(now)}개: ${said} ${unit}`
      : kind === 'floor' ? mix`바닥이 둥근 홈 ${fmtCount(was)}개 → ${fmtCount(now)}개: ${said} ${unit}`
      : kind === 'end' ? mix`한쪽 끝만 둥근 홈 ${fmtCount(was)}개 → ${fmtCount(now)}개: ${said} ${unit}`
      : kind === 'oblong' ? mix`끝이 둥근 홈 ${fmtCount(was)}개 → ${fmtCount(now)}개: ${said} ${unit}`
      : mix`홈 ${fmtCount(was)}개 → ${fmtCount(now)}개: ${said} ${unit}`;
  });
}

/** 574차: 재질 하나를 칠한 변과 길이: 긴 쪽의 변부터. 변의 일부면 그 변의 길이와 함께, 비스듬한 변과 휜 변은 곳의 수와 길이의 합으로 */
export function rimSaid({ len, spans, around, inner, vary }: Pick<PlateRim, 'len' | 'spans' | 'around' | 'inner' | 'vary'>, n: Num): Mixed {
  // 조각마다 따로 옮긴다: 쉼표나 +로 이은 글을 한 틀로 옮기면 뒤의 것이 한국어로 남는다
  const part = (m: Mixed, thin: boolean): Mixed => [put(thin ? mix`${put(m)}(두께의 일부만)` : m)];
  const sides = ([2, 3, 0, 1, 4, 5] as const).flatMap((side): Mixed[] => {
    const l = spans.filter((s) => s.side === side);
    if (!l.length) return [];
    const name = app(SIDES[side]);
    if (side < 4) return [joinMixed([name, joinMixed(l.map((s) => part(s.edge - s.len < 0.15 ? [n(s.len)] : mix`${n(s.edge)} 가운데 ${n(s.len)}`, !!s.thin)), ' + ')], ' ')];
    return [false, true].flatMap((some): Mixed[] => {
      const own = l.filter((s) => !!s.thin === some);
      const [k, sum] = [fmtCount(own.length), n(own.reduce((v, s) => v + s.len, 0))];
      return own.length ? [part(own.length < 2 ? joinMixed([name, [sum]], ' ') : side === 4 ? mix`비스듬한 변 ${k}곳 ${sum}` : mix`휜 변 ${k}곳 ${sum}`, some)] : [];
    });
  });
  const said = joinMixed([...(around ? [part(mix`둘레 모두 ${n(len)}`, false)] : sides), ...(inner ? [part(mix`안쪽 구멍 둘레 ${n(inner)}`, false)] : [])], ', ');
  return vary ? mix`${put(said)}(낱개마다 다름)` : said;
}
/** 574차: 줄에 적을 옆면 재질: 엣지로 고른 것과, 넓은 면에 없는 것 */
export const rimsShown = (r: Pick<PlateRow, 'rims' | 'mats'>, edging: ReadonlySet<string>): PlateRim[] => (r.rims ?? []).filter((x) => edging.has(x.mat) || !r.mats.includes(x.mat));
export function rimTexts(r: Pick<PlateRow, 'rims' | 'mats'>, edging: ReadonlySet<string>, n: Num, unit: string): Mixed[] {
  return rimsShown(r, edging).map((x) => (edging.has(x.mat) ? mix`엣지 ${nameText(x.mat)}: ${put([put(rimSaid(x, n)), ` ${unit}`])}` : mix`옆면 재질 ${nameText(x.mat)}: ${put([put(rimSaid(x, n)), ` ${unit}`])}`));
}
export const seatsOf = (l: readonly PlateRim[]): Set<string> => new Set(l.flatMap((r) => r.spans.map((s) => `${r.mat}|${s.side}`)));
/**
 * 크기가 달라 포개지 못한 두 판: 어느 쪽을 왼쪽·위쪽으로 놓았는지는 저마다라, 앞 판을 뒤집거나 돌려 지금 판과 변이 가장 많이 맞는 쪽으로 읽는다.
 * 584차: 구멍·홈과 따낸 데로 정해진 쪽(ways)이 있으면 그 가운데서만 고른다. 칠한 쪽만 보면 엣지를 맞은편 변으로 옮긴 것이 뒤집힌 판으로 읽혀 아무 말이 없다.
 * 없으면(둥근 판, 윤곽이 크게 달라진 것) 모두 보고, 긴 쪽이 바뀌었을 수 있는 짝(정사각이거나 앞 판의 길이가 지금 폭으로 남은 것)은 90° 돌린 쪽도 본다
 */
const facing = (a: PlateRow, b: PlateRow, ways?: readonly number[]): PlateRim[] => facings(a, b, ways)[0]!;
/** 볼 수 있는 쪽 모두. 많이 맞는 것부터 */
export function facings(a: PlateRow, b: PlateRow, ways?: readonly number[]): PlateRim[][] {
  const [was, has] = [a.rims ?? [], seatsOf(b.rims ?? [])];
  const near = (x: number, y: number): boolean => Math.abs(x - y) < 0.15;
  const cross = [a, b].some((r) => near(r.size[0], r.size[1])) || near(a.size[0], b.size[1]) || near(a.size[1], b.size[0]);
  const turn = ({ side }: PlateRimSpan, k: number): PlateRimSpan['side'] => {
    if (side > 3) return side;
    const s = k & 4 ? 3 - side : side;
    return (s < 2 ? (k & 1 ? 1 - s : s) : k & 2 ? 5 - s : s) as PlateRimSpan['side'];
  };
  const fit = (k: number): number => was.reduce((v, r) => v + r.spans.filter((s) => has.has(`${r.mat}|${turn(s, k)}`)).length, 0);
  const all = (ways ?? (cross ? [0, 1, 2, 3, 4, 5, 6, 7] : [0, 1, 2, 3])).map((k) => ({ k, fit: fit(k) })).sort((x, y) => y.fit - x.fit);
  return all.map(({ k }) => was.map((r) => ({ ...r, spans: r.spans.map((s) => ({ ...s, side: turn(s, k) })) })));
}
/** 583차: 크기만 빼면 칠한 꼴이 같은가: 재질과 쪽마다 끝까지인지, 두께의 일부인지 */
export function alikeKinds(a: readonly PlateRim[] = [], b: readonly PlateRim[] = []): boolean {
  const [p, q] = [a, b].map((l) => l.flatMap((x) => x.spans.map((s) => `${x.mat}|${s.side}|${s.edge - s.len < 0.15}|${!!s.thin}`))) as [string[], string[]];
  return p.length === q.length && p.every((s) => { const i = q.indexOf(s); if (i >= 0) q.splice(i, 1); return i >= 0; });
}
/**
 * 574차: 크기만 다른 두 판에서 칠한 변이 다른가(길이는 크기를 따라 달라지므로 보지 않는다).
 * each(584차): 윤곽의 꼴이 같고 놓인 쪽을 안다 — 따낸 데로 나뉜 변마다, 끝까지 칠했는지와 일부만 칠했는지까지 본다
 */
export function rimsMoved(a: PlateRow, b: PlateRow, ways?: readonly number[], each = false): boolean {
  const old = facing(a, b, ways);
  if (each) return !alikeKinds(old, b.rims);
  const [was, now] = [seatsOf(old), seatsOf(b.rims ?? [])];
  return was.size !== now.size || [...was].some((x) => !now.has(x));
}
/** 574차: 두 판에서 달라진 옆면 재질마다 앞 판의 변 → 지금 변. laid: 앞 판의 것을 지금 판의 쪽으로 옮긴 것 */
export function rimChanges(a: PlateRow, b: PlateRow, laid: readonly PlateRim[] | undefined, edging: ReadonlySet<string>, n: Num, unit: string, ways?: readonly number[]): Mixed[] {
  const now = b.rims ?? [];
  const was = laid ?? facing(a, b, ways);
  const said = (l: readonly PlateRim[], mat: string): Mixed => {
    const x = l.find((r) => r.mat === mat);
    return x ? [put(rimSaid(x, n)), ` ${unit}`] : app('없음');
  };
  return [...new Set([...now, ...was].map((r) => r.mat))]
    // 그 판의 넓은 면과 같은 것은 목록에도 적지 않는다(판을 통째로 다시 칠한 것은 재질이 바뀐 것으로 족하다)
    .filter((mat) => edging.has(mat) || [[was, a.mats] as const, [now, b.mats] as const].some(([l, faces]) => !faces.includes(mat) && l.some((r) => r.mat === mat)))
    .flatMap((mat): Mixed[] => {
      const [p, q] = [put(said(was, mat)), put(said(now, mat))];
      if (p.file === q.file) return [];
      return [edging.has(mat) ? mix`엣지 ${nameText(mat)}: ${p} → ${q}` : mix`옆면 재질 ${nameText(mat)}: ${p} → ${q}`];
    });
}

/** 자리와 크기를 적지 못한 옆면의 구멍·홈. 바깥 옆면에 닿지 않는 것(567차 — 막힌 T홈 등)은 옆면이라고 하지 않는다 */
export const sideNote = (r: PlateRow): string =>
  // 579차: 각재는 네 면을 다 보므로 옆면과 속을 가르지 않는다
  r.bar ? (r.works ? '그 밖에 읽지 못한 구멍이나 홈이 더 있음(윤곽에 없음)' : '읽지 못한 구멍이나 홈이 있음(윤곽에 없음)')
  : r.hidden ? (r.bores || r.slots ? '그 밖에 판 속에 가려진 홈이 더 있음(윤곽에 없음)' : '판 속에 가려진 홈이 있음(윤곽에 없음)')
  : (r.bores || r.slots ? '그 밖에 옆면에 구멍이나 홈이 더 있음(윤곽에 없음)' : '옆면에 구멍이나 홈이 있음(윤곽에 없음)');
/** 570차: 이어진 것을 나눠 적은 줄에 붙이는 글(없으면 null). 579차: 각재는 앞뒤의 것도 */
export const tieNote = (r: PlateRow): string | null => r.bar ? (r.works?.some((x) => x.joined) ? '서로 이어진 구멍과 홈은 저마다 그 면에서 잰 깊이로 적음' : null) : (r.bores?.some((x) => x.joined) || r.slots?.some((x) => x.joined) ? '이어진 옆면 홈·구멍은 저마다 옆면에서 잰 깊이로 나눠 적음' : null);
/** 넓은 면의 읽지 못한 비스듬한 데. 읽은 것이 있으면(573차) 그 밖에 더 있다는 말로 */
export const tiltNote = (r: PlateRow): string => (r.bar ? '비스듬히 깎인 데가 더 있음(윤곽에 없음)' : r.carves ? '그 밖에 넓은 면에 비스듬히 깎인 데가 더 있음(윤곽에 없음)' : '넓은 면에 비스듬히 깎인 데가 있음(윤곽에 없음)');
/** 비스듬한 옆면. 579차: 각재에서는 끝을 자른 각을 따로 적으므로 그 밖의 모깎기·둥글림이다 */
export const slopeNote = (r: PlateRow): string => (r.bar ? '모서리가 깎이거나 둥글려져 있음(가장 바깥이 윤곽)' : '옆면이 비스듬함(가장 바깥이 윤곽)');
/** 575차: 재단 크기를 셈하지 못한 까닭. 577차: 옆면 구멍이나 홈이 있으면 그 자리도 셈하지 못했다 */
export const lostNote = (r: Pick<PlateRow, 'bores' | 'slots'>, why: string): Mixed => (r.bores || r.slots ? mix`재단 크기와 옆면 구멍·홈의 자리를 셈하지 못함(${put([why])})` : mix`재단 크기를 셈하지 못함(${put([why])})`);
export const CAVITY = '속에 막힌 빈 데가 있음(크기는 바깥, 윤곽에 없음)';
/** 615차: 크기를 바꾸며 긴 쪽이 바뀐 판 */
export const CROSS = '결은 짧은 쪽을 따라감(크기를 바꾸며 긴 쪽이 바뀜)';
/** 비고에 적을 것들(지금 언어로). why: 재단 크기를 셈하지 못한 까닭. 591차: CSV와 작업 묶음의 부품표가 같은 글을 쓴다 */
export const rowNotes = (r: PlateRow, why: string | null): string[] =>
  [why === null ? '' : mixText(lostNote(r, why)), r.cross ? CROSS : '', r.twin === undefined ? '' : `${twinNo(r)}번과 거울 모양`, tieNote(r) ?? '', r.side ? sideNote(r) : '', r.slope ? slopeNote(r) : '', r.tilt ? tiltNote(r) : '', r.cavity ? CAVITY : ''].filter(Boolean).map(uiText);
