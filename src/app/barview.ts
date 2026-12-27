/**
 * 579차: 「판 부품」 탭의 「각재 자르기」 — 단면과 재질이 같은 각재끼리 묶어 같은 길이의 원재 몇 개가 드는지, 어느 원재에서 무엇을 자르는지(셈은 convert/lengths.ts). 줄을 누른 각재의 면 이름을 3D 보기에 적는 것도 여기 있다.
 *
 * - 원재 길이와 톱날 폭의 처음 값은 흔한 것으로 정해 둔 것이다(미터 모형 3600 · 4 mm, 피트·인치 모형 96 · 1/8 in). 단위를 붙여 칠 수 있다. 593차: 셈에 쓴 값은 이 브라우저에 기억한다(barstore.ts)
 * - 번호는 부품 목록 · DXF · CSV · 이름표와 같다. 앞 판과 견줘 고른 부품만(recut.ts) 쓰는 중이면 그 개수로 센다
 * - 원재보다 긴 부재는 까닭과 함께 따로 적는다
 * - 581차: 비스듬히 자른 끝이 든 원재는 왼쪽부터의 차례와 자리를 적는다. 그림 · 글 · CSV · 인쇄가 모두 BarStock.order에서 나오고, 위쪽 · 아래쪽 · 앞쪽 · 뒤쪽은 그림에서 본 쪽이다(부재의 면 이름이 아니다)
 * - 582차: 원재 길이는 여럿을 세미콜론으로 나눠 적을 수 있고 묶음마다 다르게도 적는다. 모든 묶음이 같은 길이 하나로 자르면 셈과 글, CSV, 인쇄가 전과 같고, 아니면 원재마다의 길이와 묶음마다 사는 길이의 합을 적는다
 * - 598차: 설계가 바뀌어 남은 각재(recut.ts)도 「남은 토막부터 쓰기」에서 골라 쓴다(spares.ts — 원판 배치와 같은 길). 쓸 수 있는 데는 구멍도 홈도 비스듬한 끝도 없는 가장 긴 데 하나이고, 자리는 남은 부품의 왼쪽 끝에서 잰다.
 *   어느 부품을 켜는지는 배치도 · CSV · 인쇄 · 이름표에 적고, 「이 배치로 켰습니다」를 누르면 다음에 열어도 재료로 나오지 않는다
 * - 602차: 하나라도 잘랐다고 표시한 원재는 굳는다(원판과 같다 — laid.ts · laidbars.ts). 다시 셈해도 번호와 자리가 그대로이고 나머지 각재만 새로 앉힌다. 작업장 화면이 원재마다 보이고 표시한다(boardsOf)
 * - 598차: 가구가 여럿이면 원재마다 자르는 각재가 어느 가구의 것인지 원판 배치와 같은 꼴로 적는다. 같은 번호의 각재는 서로 바꿔도 같으므로 앞 원재부터 가구 번호의 차례로 준다(owners.ts seater — 이름표의 몇째와 같다)
 * - 611차: 여러 현장을 모은 목록(poolview.ts)도 이것으로 자른다. 번호에 현장의 글자를 붙이고, 가구 번호 대신 현장을 적는다
 * - 581차: 가진 토막은 단면과 재질마다 길이와 개수로 적는다. 자르면 없어지므로 이 파일을 열어 둔 동안만 남는다. 토막도 비스듬한 끝도 없으면 답은 전과 같은 글이다
 */
import { type BarGroup, barGroups, type BarLaid, type BarLot, barLots, type BarStock, lengthsOf } from '../convert/lengths';
import { OFFCUT } from '../convert/nest';
import { safeStorage } from './backdrop';
import { type BarValues, loadBars, type ReadBar, saveBars } from './barstore';
import { type BarCut, inLine, type Lean, type Scrap, SLACK } from '../convert/sawing';
import type { SkpDoc } from './doc';
import { h } from './dom';
import { printPages } from './exporter';
import { fileText as F, isAppName, joinMixed, mix, nameText, type Mixed } from './filetext';
import { fmtCount, fmtNum } from './format';
import { mixNodes, mixText, uiText } from './i18n';
import { moreBtn } from './more';
import { type Owners, seater, type Unit, unitNos } from './owners';
import { lotMark, NEST_FIRST, nestLength } from './neststore';
import { hatched, offSize, sheetMark, sheetSvg, type ShopSheet, type StockSheet } from './nestview';
import { screenSegment, svgEl, type Overlay } from './overlay';
import { groupSection, hint } from './panel';
import { noOf, noText, noTextOf, SITE, siteLetter } from './partno';
import { nameOf, num, save, table, text } from './partscsv';
import { barHoles, barOf, barRests, joinBars, numbered, type Numbered, placesOf, rangeOf } from './laidbars';
import { aimOf, cutKeys, handed, idKey, isHeld, type Laid, type LaidSheet, outOf, seatLaid, spoiled, type Spot } from './laid';
import { FACES } from './platetext';
import type { PartPrints, PlateList, PlateRow } from './protocol';
import type { RecutView, Spare } from './recut';
import { type KeptDone, keyOf, type Pieces, readMarks } from './shopmarks';
import type { OneBase } from './remakejob';
import { facesOf, type SpareLot, spareName, Spares } from './spares';
import { plainUnit, usesDecimalComma, type UnitsDisplay } from './units';

type Field = 'length' | 'kerf';
const FIRST: Readonly<Record<'mm' | 'in', Record<Field, string>>> = { mm: { length: '3600', kerf: NEST_FIRST.mm.kerf }, in: { length: NEST_FIRST.in.length, kerf: NEST_FIRST.in.kerf } };
/** 582차: 길이를 여럿 적는 보기 */
const MANY = { mm: '2400; 3000; 3600', in: '96; 120; 144' } as const;
const NO_LENGTH = '0보다 큰 길이를 넣으세요.';
/** 다시 쓸 만한 남는 길이(mm). 판재의 토막과 같은 길이로 본다 */
const worthOf = (unit: 'mm' | 'in'): number => OFFCUT[unit][1] * (unit === 'in' ? 25.4 : 1);
/**
 * 582차: 원재 길이 칸의 글 → 살 수 있는 길이들(mm, 짧은 것부터 한 번씩). 못 읽으면 알릴 글
 * 나누는 것은 세미콜론과 「、」, 빈칸이 뒤따르는 쉼표다(어느 것이든 전에는 못 읽던 글이다). 붙여 적은 쉼표는 언어에 따라 소수점이나 천 단위인데,
 * 「2400,3000」처럼 나누면 저마다 원재로 쓸 만한 길이(300 mm나 12 in부터)이면 2400.3이나 600900으로 읽지 않고 되묻는다
 */
export function stockLengths(typed: string, unit: 'mm' | 'in', comma: boolean): number[] | string {
  const read = (s: string): number | null => nestLength('length', s, unit, comma);
  const list = typed.split(/[;；、]|[,，]\s+/).filter((s) => s.trim());
  if (list.some((s) => { const l = s.split(/[,，]/); return l.length > 1 && l.every((x) => (read(x) ?? 0) >= worthOf(unit)); })) return `쉼표를 붙여 적으면 소수점과 가릴 수 없습니다. 길이가 여럿이면 세미콜론(;)으로 나눠 적으세요. 예: ${MANY[unit]}`;
  const mm = list.map(read);
  return mm.length && mm.every((v) => v !== null) ? lengthsOf(mm) : NO_LENGTH;
}
/** 이 창에서 친 값 */
const typed: Partial<Record<'mm' | 'in', BarValues>> = {};
/** 처음으로(시험) */
export const resetBars = (): void => (['mm', 'in'] as const).forEach((u) => delete typed[u]);
/** 한 번에 그리는 배치의 수 */
const STOCKS = 20;
/** 한 번에 펴는 토막 묶음의 수 */
const GROUPS = 10;
const KEY = 'bar-faces';

const title = (r: PlateRow): Mixed => (r.names.length > 1 ? mix`${nameText(r.names[0]!)} +${r.names.length - 1}` : [nameText(r.names[0]!)]);
/** 같은 단면으로 볼 차이(mm — lengths.ts와 같다) */
const SAME = 0.1001;
const NO_SPARES: readonly Spare[] = [];
/** 598차: 원재의 왼쪽 끝에서 쓸 수 있는 데까지 */
const fromOf = ({ at }: Pick<BarStock, 'at'>): number => at?.[0] ?? 0;
/** 남은 부품의 일부만 쓸 수 있다 */
const partly = ({ at, scrap }: BarStock): boolean => !!at && at[1] - scrap! > 0.05;
/** 남은 부품에서 쓰는 데. n: 길이를 적는 꼴 */
const partSaid = ({ at, scrap }: BarStock, n: (mm: number) => string, unit: string): string => `왼쪽 끝에서 ${n(at![0])}~${n(at![0] + scrap!)} ${unit}만 씀`;
/** 원재의 길이: 남은 부품이면 부품의 것 */
const wholeOf = (x: BarStock, stock: number): number => x.at?.[1] ?? x.scrap ?? x.long ?? stock;
const put = (m: Mixed): ReturnType<typeof F> => F(mixText(m));
const range = (nos: readonly number[]): string => rangeOf(nos, fmtCount);

/** 그림에서 본 쪽(sawing.ts Lean.to의 차례) */
const WAYS = ['위쪽', '앞쪽', '아래쪽', '뒤쪽'] as const;
/** 581차: 놓은 차례를 그림에서 본 쪽으로. 모두 앞뒤로만 기울었으면 옆에서 본 모습으로 돌려 기운 것이 보이게 한다. high: 그림의 위아래에 놓인 단면의 변 */
function seen({ size }: Pick<BarLot, 'size'>, { order }: Pick<BarStock, 'order'>): { cuts: BarCut[]; high: number } | null {
  if (!order) return null;
  const turn = order.every((c) => c.ends.every((e) => e.every((l) => l.to % 2)));
  return { cuts: turn ? order.map((c) => ({ ...c, ends: c.ends.map((e) => e.map(({ to, by }) => ({ to: (to - 1) as Lean['to'], by }))) as BarCut['ends'] })) : order, high: size[turn ? 1 : 0] };
}
/** 그 끝을 어떻게 자르나. side: 단면의 두 변(그림의 위아래, 앞뒤) */
const cutSaid = (end: Lean[], side: readonly [number, number]): Mixed =>
  end.length ? joinMixed(end.map(({ to, by }) => mix`직각에서 ${fmtNum((Math.atan2(by, side[to % 2]!) * 180) / Math.PI, 1)}°, 짧은 쪽은 ${F(uiText(WAYS[to]))}`)) : ['직각'];
const sidesOf = (lot: BarLot, high: number): [number, number] => (high === lot.size[0] ? [...lot.size] : [lot.size[1], lot.size[0]]);

/** 598차: 각재 하나: 그 줄의 몇째이고 어느 가구의 것인가 */
interface Seat {
  k: number;
  u: Unit | null;
}
/** 원재마다, 줄마다 자르는 각재들. 똑같은 원재가 여럿이면(times) 모두의 것을 이어서 */
export type BarSeats = ReadonlyMap<BarStock, ReadonlyMap<number, readonly Seat[]>>;
/** 원재마다 자를 것의 CSV: 같은 배치의 원재는 한 묶음이고, 부재마다 한 줄. 원재보다 긴 것은 끝에 원재 번호 없이. 581차: 비스듬한 끝이 든 원재는 놓은 차례대로 하나에 한 줄이고 끝 칸에 자리와 두 끝, 가진 토막을 적었거나 원재의 길이가 여럿이면(582차) 끝 칸에 원재의 길이 */
export function barsCsv(lots: readonly BarLot[], rows: readonly PlateRow[], u: UnitsDisplay, lang: string, stock = 0, /** 598차: 남은 부품을 켠 원재의 이름과, 원재마다 자르는 각재들의 가구 */ names: ReadonlyMap<BarStock, string> = new Map(), seats: BarSeats | null = null): string {
  const comma = usesDecimalComma(lang);
  const { per, name: unit } = plainUnit(u);
  const len = (mm: number): string => num(mm / per, Math.ceil(2 + Math.log10(per)), comma);
  const plain = (l: readonly string[]): string => text(l.map((s) => (isAppName(s) ? uiText(s) : s)).join(' / '));
  const site = !!seats && [...seats.values()].some((x) => [...x.values()].some((l) => l.some(({ u }) => u?.site)));
  const [placed, own] = [lots.some((x) => x.stocks.some((s) => s.order)), lots.some((x) => x.scraps || x.buy || x.stocks.some((s) => s.laid && s.long !== undefined))];
  const line = (at: string, times: string, lot: BarLot, row: number, n: number, left: string, note: string, more: string[] = [], long = '', who: readonly Seat[] = []): string[] => [
    text(at), times, noOf(rows, row) < SITE ? String(noOf(rows, row)) : text(noTextOf(rows, row)), plain(rows[row]!.names), String(n), len(rows[row]!.size[0]), ...lot.size.map(len), left, text(unit), plain(lot.mats), text(note),
    ...(placed ? [0, 1, 2, 3, 4].map((k) => more[k] ?? '') : []), ...(own ? [long] : []), ...(seats ? [text(who.map(({ u }) => (u?.site ? siteLetter(u.no) : (u?.no ?? '-'))).join(', '))] : []),
  ];
  return table(
    ['원재', '원재 수', '번호', '이름', '원재 1개에서 자를 개수', '길이', '단면 폭', '단면 두께', '원재 1개에 남는 길이', '단위', '재질', '비고', ...(placed ? ['자르는 차례', '왼쪽 끝의 자리', '오른쪽 끝의 자리', '왼쪽 끝 자르기', '오른쪽 끝 자르기'] : []), ...(own ? ['원재 길이'] : []), ...(seats ? [site ? '현장의 글자' : '가구 번호'] : [])],
    [
      ...numbered(lots).flatMap(({ lot, stock: x, nos }) => {
        const [at, left, note, long] = [rangeOf(nos, String), len(x.left), x.scrap === undefined ? '' : [names.get(x) ?? uiText('남은 토막'), ...(partly(x) ? [uiText(partSaid(x, len, unit))] : [])].join(' · '), len(wholeOf(x, stock))];
        const s = seen(lot, x);
        const by = fromOf(x);
        const own = (row: number): readonly Seat[] => seats?.get(x)?.get(row) ?? [];
        /** 놓은 차례의 k째 각재: 그 줄의 몇째로 나온 것인가 */
        const nth = (k: number): Seat[] => { const { row } = s!.cuts[k]!; const [j, n] = [s!.cuts.slice(0, k).filter((c) => c.row === row).length, x.cuts.find((c) => c.row === row)!.n]; return own(row).filter((_, i) => i % n === j); };
        return s
          ? s.cuts.map((c, k) => line(at, String(x.times), lot, c.row, 1, left, note, [String(k + 1), len(by + c.from), len(by + c.to), ...c.ends.map((e) => text(mixText(cutSaid(e, sidesOf(lot, s.high)))))], long, nth(k)))
          : x.cuts.map(({ row, n }) => line(at, String(x.times), lot, row, n, left, note, [], long, own(row)));
      }),
      ...lots.flatMap((lot) => lot.over.map(({ row, n }) => line('', '', lot, row, n, '', uiText('원재보다 김')))),
    ],
    comma,
  );
}

/**
 * 581차: 비스듬한 끝이 들었거나 가진 토막인 원재의 그림. 토막도 새 원재와 같은 축척으로 그린다
 * 높이는 실제보다 크게 그리므로(전과 같다) 비스듬한 끝도 알아볼 만큼은 기울인다: 맞댄 두 끝은 가운데를, 나머지는 가장 긴 데를 제자리에 두고 짧은 쪽만 더 짧게
 */
function barSvg(cuts: readonly BarCut[], long: number, view: number, scrap: boolean, noAt: (row: number) => number | string, /** 598차: 쓸 수 있는 데(왼쪽 끝과 길이) */ room: readonly [number, number] | null = null, /** 602차: 굳은 원재의 못 쓰는 자리와 빈 자리, 그 길이의 글 */ laid: Pick<BarLaid, 'used' | 'free'> | null = null, say: (mm: number) => string = String, /** 622차: 번호 뒤에 더할 말 */ more: (c: BarCut) => string = () => ''): string {
  const n = (v: number): string => String(+v.toFixed(2));
  const [tall, most] = [view / 16, view / 27];
  const [parts, lines, out]: [string[], string[], string[]] = [[], [], []];
  const shown = view / 50;
  const met = (k: number): boolean => k > 0 && k < cuts.length && cuts[k]!.from < cuts[k - 1]!.to;
  const near = (k: number): number => (cuts[k] ? 0.4 * (cuts[k]!.to - cuts[k]!.from) : Infinity);
  cuts.forEach((c, k) => {
    const { row, from, to, ends } = c;
    // 왼쪽 끝과 오른쪽 끝의 위 · 아래 모퉁이
    const x = [from, to].map((at, e) => {
      const way = e ? -1 : 1;
      const joint = met(k + e);
      const lean = (l: Lean): number => Math.max(l.by, Math.min(shown, near(k), joint ? near(k + 2 * e - 1) : Infinity));
      const [top, low] = [0, 2].map((side) => ends[e]!.reduce((s, l) => {
        if (l.to % 2) return s;
        const by = lean(l);
        return s - (joint ? (way * (by - l.by)) / 2 : 0) + (l.to === side ? way * by : 0);
      }, at)) as [number, number];
      for (const l of ends[e]!) if (l.to % 2) lines.push(`<path class="${l.to === 1 ? 'bar-front' : 'nest-cut'}" d="M${n(at + way * lean(l))} 0V${n(tall)}"/>`);
      return [top, low] as const;
    }) as [readonly [number, number], readonly [number, number]];
    parts.push(`M${n(x[0][0])} 0L${n(x[1][0])} 0L${n(x[1][1])} ${n(tall)}L${n(x[0][1])} ${n(tall)}z`);
    const no = [noAt(row), more(c)].filter(Boolean).join(' · ');
    const size = Math.min(most, 0.8 * tall, (1.4 * (to - from)) / no.length);
    if (size > 0.45 * most) out.push(`<text x="${n((from + to) / 2)}" y="${n(tall / 2 + 0.36 * size)}" font-size="${n(size)}">${no}</text>`);
  });
  const label = (cls: string, x: number, dx: number, text: string): void => {
    const size = Math.min(0.75 * most, 0.8 * tall, (1.6 * dx) / text.length);
    if (size > 0.4 * most) out.push(`<text class="${cls}" x="${n(x + dx / 2)}" y="${n(tall / 2 + 0.36 * size)}" font-size="${n(size)}">${text}</text>`);
  };
  for (const p of laid?.used ?? []) label('nest-gone', p.x, p.dx, noText(p.no));
  for (const p of laid?.free ?? []) label('nest-rest-size', p.x, p.dx, say(p.dx));
  const free = (laid?.free ?? []).map((p) => `M${n(p.x)} 0h${n(p.dx)}v${n(tall)}h${n(-p.dx)}z`).join('');
  const dead = hatched([...(room ? [[0, 0, room[0], tall], [room[0] + room[1], 0, long - room[0] - room[1], tall]] as const : []), ...(laid?.used ?? []).map((p) => [p.x, 0, p.dx, tall] as const)], tall, most);
  return `<svg viewBox="0 0 ${n(view)} ${n(tall)}" aria-hidden="true"><rect class="nest-board${scrap ? ' nest-scrap' : ''}" width="${n(long)}" height="${n(tall)}"/>${dead && `<path class="nest-dead" d="${dead}"/>`}${free && `<path class="nest-rest" d="${free}"/>`}<path class="nest-part" d="${parts.join('')}"/>${lines.join('')}${out.join('')}</svg>`;
}

/** 원재에서 뒤집거나 돌려 놓지 않은 까닭(protocol.ts PlateMiters.fixed) */
const FIXED = {
  sides: '옆면의 재질이 서로 달라 뒤집거나 돌려 놓지 않음',
  run: '두 끝까지 이어진 홈이나 비스듬한 면, 읽지 못한 데가 있어 뒤집거나 돌려 놓지 않음',
  both: '한 끝이 두 쪽으로 기울어 맞대지 않음',
} as const;
/** 581차: 가진 토막 한 갈래의 칸 */
interface ScrapBox {
  length: string;
  count: string;
}
const blank = (b: ScrapBox): boolean => !b.length.trim();
/** 582차: 살 수 있는 길이가 여럿인 묶음 */
const many = (x: BarLot): boolean => (x.buy?.from.length ?? 0) > 1;
type Cell = (id: string, name: string, value: string, set: (v: string) => void) => HTMLElement;

export class BarView {
  private readonly unit: 'mm' | 'in';
  private list: PlateList | null = null;
  /** stock: 적은 길이 가운데 가장 긴 것, from: 위 칸의 길이들, own: 582차 길이를 따로 적은 묶음 */
  private lots: { lots: BarLot[]; stock: number; from: number[]; own: { group: BarGroup; from: number[] }[]; kerf: number; rows: PlateRow[]; picks: ReturnType<RecutView['picks']>; asked: boolean; /** 598차: 셈할 때의 남는 부품과, 그것을 골랐으면 고르지 않고 셈했을 때의 묶음들 */ spares: readonly Spare[]; without: BarLot[] | null; /** 602차: 굳은 원재에 놓인 각재마다 그 줄의 몇째인가 */ nth: ReadonlyMap<BarCut, number> } | null = null;
  /** 598차: 남는 각재와 줄마다의 지문, 고르는 칸을 만든 바탕, 켰다고 기억했나, 남은 부품을 켠 원재의 이름과 그것을 적은 언어의 글 하나 */
  private readonly spares = new Spares<BarLot[], BarStock>(() => this.host.owners?.() ?? null, { bar: true, sheets: (lots) => lots.flatMap((x) => x.stocks), part: (x) => (x.laid ? undefined : x.part) });
  private prints: PartPrints | null = null;
  private used: { rows: PlateRow[]; picks: ReturnType<RecutView['picks']>; spares: readonly Spare[] } | null = null;
  private burnt = false;
  private named: { lots: BarLot[]; said: string; of: Map<BarStock, string> } | null = null;
  private seated: { lots: BarLot[]; units: Owners['units'] | null; of: BarSeats } | null = null;
  /** 581차: 가진 토막을 적는 묶음(모든 각재의)과, 묶음마다 적은 토막. 582차: 묶음마다 적은 원재 길이. 목록을 다시 읽어도 같은 단면과 재질의 것은 남는다 */
  private groups: (BarGroup & { key: string })[] = [];
  private readonly scraps = new Map<string, ScrapBox[]>();
  private readonly own = new Map<string, string>();
  private ownOpen = false;
  private ownShown = GROUPS;
  private scrapsOpen = false;
  private scrapsShown = GROUPS;
  private shown = STOCKS;
  private said: Mixed[] | null = null;
  /** 602차: 셈을 새로 할 때마다 는다. 빈 자리에도 앉히나, 토막으로 자른 원재들과 굳어서 칸에서 뺀 것 */
  round = 0;
  private fill = false;
  private readonly sawn = new Map<number, { key: string; long: number }>();
  private typedNos = new Map<number, { key: string; long: number }>();
  private aim: ReturnType<RecutView['picks']> = null;
  private skipped: ReadonlySet<string> = new Set();
  private body: HTMLElement | null = null;
  private g: SVGGElement | null = null;

  constructor(
    private readonly host: { overlay(): Overlay | null; show(): void; track(format: 'csv'): void; /** 594차: 부품 번호를 적은 종이를 인쇄했다 */ out?(): void; /** 598차: 가구를 나눈 것과 켠 남은 부품을 기억하는 데(아직 받지 않았으면 null) */ owners?(): Owners | null; /** 602차: 이 파일에 기억한 것을 되살리는 중이면 기다릴 것 */ wait?(): Promise<unknown> | null; /** 611차: 여러 현장을 모은 목록이다 */ site?: true },
    private readonly d: SkpDoc,
    private readonly recut?: Pick<RecutView, 'picks' | 'notice'> & Partial<Pick<RecutView, 'spares' | 'had' | 'leftovers'>>,
  ) {
    this.unit = ['in', 'ft', 'yd'].includes(plainUnit(d.units).name) ? 'in' : 'mm';
  }

  set(list: PlateList | null, prints: PartPrints | null = null): void {
    this.clear();
    [this.list, this.prints] = [list, prints];
    this.lots = this.said = this.used = null;
    this.burnt = this.fill = false;
    this.shown = STOCKS;
    this.groups = barGroups(list?.rows ?? []).map((g) => ({ ...g, key: JSON.stringify([g.size.map((v) => v.toFixed(1)), g.mats]) + (list!.rows[g.rows[0]!]!.lot ?? '') }));
    for (const { key } of this.groups) if (!this.own.has(key)) this.own.set(key, this.values().lots.get(lotMark(key)) ?? '');
  }

  // ───────────────────────── 3D 보기의 면 이름 ─────────────────────────

  /** 그 줄의 첫째 각재에서 앞쪽 면 · 위쪽 면 · 왼쪽 끝면이 어디인지 화살과 글로 */
  mark(row: number): void {
    this.clear();
    const r = this.list?.rows[row];
    const o = this.host.overlay();
    if (!r?.frame || !o) return;
    const f = r.frame;
    const at = (k: number): number[] => f.slice(3 * k, 3 * k + 3);
    const c = [0, 1, 2].map((k) => (f[k]! + f[3 + k]!) / 2);
    const long = Math.hypot(f[0]! - f[3]!, f[1]! - f[4]!, f[2]! - f[5]!);
    const g = (this.g = svgEl('g', { class: 'bar-faces' }));
    const marks = ([4, 2, 0] as const).map((face) => {
      const from = at(face);
      const way = from.map((v, k) => v - c[k]!);
      const l = Math.hypot(way[0]!, way[1]!, way[2]!) || 1;
      const lines = [0, 1].map((k) => svgEl('path', { fill: 'none', stroke: k ? 'currentColor' : '#ffffff', 'stroke-width': k ? 2 : 4.5, 'stroke-linejoin': 'round', 'stroke-linecap': 'round' }));
      const name = svgEl('text', { fill: 'currentColor', stroke: '#ffffff', 'stroke-width': 4, 'stroke-linejoin': 'round', 'paint-order': 'stroke' });
      name.textContent = uiText(FACES[face]);
      g.append(...lines, name);
      return { from, to: from.map((v, k) => v + (way[k]! / l) * 0.16 * long), lines, name };
    });
    o.svg.append(g);
    o.set(KEY, (view) => {
      for (const { from, to, lines, name } of marks) {
        const s = screenSegment(view, from, to);
        name.setAttribute('visibility', s ? 'visible' : 'hidden');
        if (!s) {
          for (const p of lines) p.setAttribute('d', '');
          continue;
        }
        const [x, y, u, v] = s;
        const l = Math.hypot(u - x, v - y);
        // 보는 쪽으로 곧게 선 화살은 점이 되므로 글만 옆에
        const [dx, dy] = l > 1 ? [(u - x) / l, (v - y) / l] : [0, -1];
        const head = l > 12 ? `M${(u - 7 * dx - 4 * dy).toFixed(1)} ${(v - 7 * dy + 4 * dx).toFixed(1)}L${u.toFixed(1)} ${v.toFixed(1)}L${(u - 7 * dx + 4 * dy).toFixed(1)} ${(v - 7 * dy - 4 * dx).toFixed(1)}` : '';
        for (const p of lines) p.setAttribute('d', `M${x.toFixed(1)} ${y.toFixed(1)}L${u.toFixed(1)} ${v.toFixed(1)}${head}`);
        // 옆으로 난 화살은 글이 화살 끝에서 시작하거나 끝나게: 말이 길어도 화살을 덮지 않는다
        name.setAttribute('text-anchor', Math.abs(dx) < 0.4 ? 'middle' : dx > 0 ? 'start' : 'end');
        name.setAttribute('x', (u + 7 * dx).toFixed(1));
        name.setAttribute('y', (v + 14 * dy + 4).toFixed(1));
      }
    });
  }
  clear(): void {
    if (!this.g) return;
    this.g.remove();
    this.host.overlay()?.set(KEY, null);
    this.g = null;
  }

  // ───────────────────────── 원재에서 자르기 ─────────────────────────

  /** 598차: 고른 부품이나 남는 부품이 바뀌었으면 고르는 칸을 다시 가른다 */
  private use(): NonNullable<BarView['used']> {
    const { rows } = this.list!;
    const [picks, spares] = [this.recut?.picks() ?? null, this.recut?.spares?.() ?? NO_SPARES];
    if (this.used?.rows !== rows || this.used.picks !== picks || (this.used.spares !== spares && (spares.length || this.used.spares.length))) {
      this.used = { rows, picks, spares };
      this.spares.set(spares, this.spareLots(), (row) => this.count(row), (row) => { const p = this.prints?.rows[row]; return p ? facesOf(p.one) : '?'; }, () => 0);
      if (this.spares.any) this.scrapsOpen = true;
    }
    return this.used;
  }
  private spareLots(): SpareLot[] {
    return this.groups.map(({ key, rows, size: [w, t] }) => ({ key, rows, like: ([, a, b]: readonly number[]) => Math.abs(Math.max(a!, b!) - w) <= SAME && Math.abs(Math.min(a!, b!) - t) <= SAME }));
  }
  /** 자를 개수 */
  private count(row: number): number {
    const picks = this.recut?.picks() ?? null;
    return picks ? (picks.get(row)?.length ?? 0) : this.list!.rows[row]!.count;
  }
  /** 598차: 남은 부품을 켠 원재마다의 이름 */
  private names({ lots }: Pick<NonNullable<BarView['lots']>, 'lots'>): Map<BarStock, string> {
    const said = uiText('남은 부품 모두 고르기');
    if (this.named?.lots !== lots || this.named.said !== said) this.named = { lots, said, of: new Map([...lots.flatMap((x) => x.stocks).flatMap((x): [BarStock, string][] => (x.laid?.from ? [[x, spareName({ no: x.laid.from.no, units: x.laid.from.unit === undefined ? undefined : [x.laid.from.unit] }, 0)]] : [])), ...this.spares.names(lots)]) };
    return this.named.of;
  }
  /** 598차: 원재마다 자르는 각재들. 셈이나 가구를 나눈 것이 바뀌면 다시 */
  private seat({ lots, rows, nth }: NonNullable<BarView['lots']>): BarSeats {
    const o = this.owners();
    if (this.seated?.lots !== lots || this.seated.units !== (o?.units ?? null)) {
      const next = seater((row) => rows[row]!.count, this.aim, o, new Set([...nth].map(([c, k]) => keyOf(c.row, k))));
      const of = new Map<BarStock, Map<number, Seat[]>>();
      for (const x of lots.flatMap((l) => l.stocks)) {
        if (x.laid) {
          const own = new Map<number, Seat[]>();
          for (const c of x.laid.spots) {
            const k = nth.get(c);
            own.set(c.row, [...(own.get(c.row) ?? []), k === undefined ? next(c.row) : { k, u: o?.owner(c.row, k) ?? null }]);
          }
          of.set(x, own);
        } else of.set(x, new Map(x.cuts.map(({ row, n }) => [row, Array.from({ length: n * x.times }, () => next(row))])));
      }
      this.seated = { lots, units: o?.units ?? null, of };
    }
    return this.seated.of;
  }
  /** 598차: 가구를 나눈 것이 달라졌다: 셈은 두고 적은 것만 다시 */
  regroup(): void {
    const made = this.lots;
    if (made) this.body?.querySelector('.nest-out')?.replaceWith(this.result(made));
  }
  /** 598차: 지금 셈에서 그 줄의 몇째 각재를 켤 남은 부품의 이름(원재나 토막에서 자르면 빈 글). 이름표가 쓴다 */
  fromOf(): (row: number, nth: number) => string {
    const made = this.now();
    const names = made && this.names(made);
    if (!names?.size) return () => '';
    const at = new Map<string, string>();
    const seats = this.seat(made!);
    for (const [x, name] of names) for (const [row, l] of seats.get(x)!) for (const { k } of l) at.set(`${row} ${k}`, name);
    return (row, nth) => at.get(`${row} ${nth}`) ?? '';
  }

  private comma(): boolean {
    return usesDecimalComma(document.documentElement.lang);
  }
  private readonly read: ReadBar = (field, text, comma) => {
    if (field === 'length') { const l = stockLengths(text, this.unit, comma); return typeof l === 'string' ? null : l; }
    const mm = nestLength('kerf', text, this.unit, comma);
    return mm === null ? null : [mm];
  };
  private values(): BarValues {
    return (typed[this.unit] ??= loadBars(safeStorage(), this.unit, this.comma(), FIRST[this.unit], this.read));
  }
  /** 칸을 읽는다. 잘못된 칸이 있으면 그 칸과 까닭. what: 접는 틀의 칸이면 어느 틀의 몇째 묶음인가 */
  private entered(): { from: number[]; kerf: number; own: Map<number, { from: number[]; list: Scrap[]; parts: Scrap[] }>; apart: { group: BarGroup; from: number[] }[]; parts: boolean } | { field: string; why: string; what?: 'own' | 'scraps'; g: number } {
    const v = this.values();
    const from = stockLengths(v.length, this.unit, this.comma());
    if (typeof from === 'string') return { field: 'length', why: from, g: 0 };
    const kerf = nestLength('kerf', v.kerf, this.unit, this.comma());
    if (kerf === null) return { field: 'kerf', why: '0이거나 0보다 큰 길이를 넣으세요.', g: 0 };
    /** 줄마다 그 묶음에 살 수 있는 길이와 적은 토막 */
    const own = new Map<number, { from: number[]; list: Scrap[]; parts: Scrap[] }>();
    const apart: { group: BarGroup; from: number[] }[] = [];
    for (const [g, group] of this.groups.entries()) {
      const { key, rows: of } = group;
      const text = this.own.get(key) ?? '';
      const lengths: number[] | string = text.trim() ? stockLengths(text, this.unit, this.comma()) : from;
      if (typeof lengths === 'string') return { what: 'own', g, field: `own-${g}`, why: lengths };
      if (lengths !== from) apart.push({ group, from: lengths });
      const box = { from: lengths, list: [] as Scrap[], parts: [] as Scrap[] };
      for (const [i, b] of (this.scraps.get(key) ?? []).entries()) {
        if (blank(b)) continue;
        const long = nestLength('length', b.length, this.unit, this.comma());
        const count = b.count.trim();
        const wrong = long == null ? 'length' : !/^\d+$/.test(count) || !Number(count) ? 'count' : null;
        if (wrong) return { what: 'scraps', g, field: `scrap-${wrong}-${g}-${i}`, why: wrong === 'length' ? NO_LENGTH : '1 이상의 정수를 넣으세요.' };
        box.list.push({ long: long!, n: Number(count) });
      }
      for (const row of of) own.set(row, box);
    }
    this.use();
    const stock = this.spares.stock();
    if ('wrong' in stock) return { what: 'scraps', g: this.groups.findIndex(({ key }) => key === stock.lot), field: `spare-${stock.wrong}`, why: '1부터 남은 개수까지의 정수를 넣으세요.' };
    for (const { key, rows: of } of this.groups) for (const { length, count, part, room } of stock.get(key) ?? []) own.get(of[0]!)!.parts.push({ long: room[2], n: count, part, at: [room[0], length] });
    return { from, kerf, own, apart, parts: stock.size > 0 };
  }
  /** 604차: 지금 적힌 원재 가운데 가장 긴 것보다 긴 각재들(만들기 전 점검). 칸의 값이 잘못됐으면 그 까닭 */
  tooLong(): { row: number; long: number; room: number }[] | { why: string } {
    const v = this.entered();
    if ('why' in v) return v;
    return [...v.own].flatMap(([row, { from }]) => { const [long, room] = [this.list!.rows[row]!.size[0], from.reduce((m, x) => Math.max(m, x), 0)]; return long > room + 0.02 ? [{ row, long, room }] : []; });
  }
  /** 이 파일에 기억한 것을 되살리는 중이면 그것까지: 굳은 원재를 모른 채 셈하지 않게. 기다리는 동안 다시 그렸으면 새 칸으로 */
  private async submit(form: HTMLElement): Promise<void> {
    const wait = this.host.wait?.();
    if (wait) {
      const { list } = this;
      await wait;
      if (this.list !== list || !this.body?.isConnected) return;
      form = this.body.querySelector('form')!;
    }
    this.start(form);
  }
  private start(form: HTMLElement | null): boolean {
    // 602차: 굳은 원재에 쓴 토막과 남은 부품을 뺀 다음의 것으로
    const held = this.hold();
    const v = this.entered();
    if ('field' in v) {
      if (!form) return false;
      const { what, g, field, why } = v;
      // 접혀 있거나 아직 펴지 않은 묶음의 칸이면 편다
      if (what) {
        this[`${what}Open`] = true;
        if (g >= this[`${what}Shown`]) {
          this[`${what}Shown`] = g + 1;
          this.host.show();
          form = this.body!.querySelector('form')!;
        }
        form.querySelector<HTMLDetailsElement>(`.nest-${what}`)!.open = true;
      }
      this.refuse(form, field, why);
      return false;
    }
    const { from, kerf, own, apart, parts } = v;
    const { picks, spares } = this.used!;
    const { rows } = this.list!;
    const kept = this.values();
    for (const { key } of this.groups) kept.lots.set(lotMark(key), this.own.get(key) ?? '');
    saveBars(safeStorage(), this.unit, this.comma(), kept, this.read);
    const asked = [...own.values()].some((x) => x.list.length);
    // 모든 묶음이 같은 길이 하나로 자르면 전과 같은 답이다
    const all = lengthsOf([...own.values()].flatMap((x) => x.from));
    const one = all.length < 2;
    const count = this.aimed(held);
    const desk = this.desk();
    this.skipped = desk ? outOf(this.aim, desk.pieces, cutKeys(desk.done), (row) => !!rows[row]!.bar) : new Set();
    const fill = !!held && this.fill;
    const cut = (more: boolean): BarLot[] => {
      const given = new Set<Scrap[]>();
      // 고른 부품만 셀 때 묶음이 갈라져도 토막은 한 번만 준다
      const hand = (list: readonly number[]): Scrap[] => {
        const box = own.get(list[0]!)!;
        if (given.has(box.list)) return [];
        given.add(box.list);
        return [...(fill ? barHoles(held.stocks, (k) => held.list[k]!.group.rows.includes(list[0]!)) : []), ...(more ? box.parts : []), ...box.list];
      };
      const lots = barLots(rows, one ? all[0]! : ([row]) => own.get(row!)!.from, kerf, count, hand);
      return held ? joinBars(lots, held.list, rows, kerf) : lots;
    };
    const lots = cut(parts);
    this.spares.began(lots);
    this.lots = { lots, stock: all[all.length - 1] ?? 0, from: one ? all : from, own: one ? [] : apart, kerf, rows, picks, asked, spares, without: parts ? cut(false) : null, nth: held?.nth ?? new Map() };
    this.shown = STOCKS;
    this.said = null;
    this.burnt = false;
    this.round++;
    this.began();
    this.host.show();
    if (form) this.body?.querySelector<HTMLElement>('.bar-go')?.focus({ preventScroll: true });
    return true;
  }

  // ───────────────────────── 602차: 굳은 원재 ─────────────────────────

  private desk(): { pieces: Pieces; done: KeptDone } | null {
    return this.host.owners?.()?.desk?.() ?? null;
  }
  private groupOf(row: number): (BarGroup & { key: string }) | undefined {
    return this.groups.find((g) => g.rows.includes(row));
  }
  /** 적어 둔 원재들을 지금 목록에 되살린다 */
  private revived(bars: readonly LaidSheet[], { pieces, done }: { pieces: Pieces; done: KeptDone }) {
    const { rows } = this.list!;
    const { list: seated, taken, again } = seatLaid(bars, pieces, cutKeys(done), (row, s) => !!rows[row]!.bar && Math.abs(rows[row]!.size[0] - s.dx) < 0.02);
    const nth = new Map<BarCut, number>();
    const marks = new Map(this.groups.map((g) => [lotMark(g.key), g]));
    // 살 수 있는 길이가 지금과 다르면 그 길이를 적는다
    const now = stockLengths(this.values().length, this.unit, this.comma());
    const lengths = typeof now === 'string' ? [] : now;
    const plain = lengths.length === 1 && this.groups.every(({ key }) => !this.own.get(key)?.trim());
    const list = seated.map((x) => ({ group: (x.pieces.length ? this.groupOf(x.pieces[0]!.row) : undefined) ?? marks.get(x.of.lot) ?? { size: [x.of.thick, x.of.board.width] as [number, number], mats: [] as string[], rows: [] as number[] }, stock: barOf(x, nth, !plain || Math.abs(x.of.board.length - lengths[0]!) > 0.01) }));
    return { list, seated, stocks: list.map((x) => x.stock), nth, taken, again };
  }
  /** 굳은 원재들(없으면 null). 거기에 쓴 남은 부품과 적은 토막은 이미 켠 것이다 */
  private hold(): ReturnType<BarView['revived']> | null {
    this.use();
    const desk = this.desk();
    const cuts = desk ? cutKeys(desk.done) : new Set<string>();
    const held = desk?.done.laid?.bars?.filter((x) => isHeld(x, cuts)) ?? [];
    const parts = new Map<string, number>();
    for (const { from } of held) if (from && !from.burnt) parts.set(String(from.no), (parts.get(String(from.no)) ?? 0) + 1);
    this.spares.hold(parts);
    const nos = new Set(held.map((x) => x.no));
    for (const { no } of held) {
      const t = this.typedNos.get(no);
      if (!t || this.sawn.has(no)) continue;
      this.sawn.set(no, t);
      this.addScrap(t.key, t.long, -1);
    }
    for (const [no, t] of this.sawn) if (!nos.has(no)) {
      this.sawn.delete(no);
      this.addScrap(t.key, t.long, 1);
    }
    return held.length ? this.revived(held, desk!) : null;
  }
  /** 적은 토막의 개수를 고친다 */
  private addScrap(key: string, long: number, by: number): void {
    const list = this.scraps.get(key) ?? [];
    const b = list.find((x) => Math.abs((nestLength('length', x.length, this.unit, this.comma()) ?? NaN) - long) < 0.06);
    if (b) b.count = String(Math.max(0, (Number(b.count.trim()) || 0) + by));
    else if (by > 0) list.push({ length: num(long / (this.unit === 'in' ? 25.4 : 1), this.unit === 'in' ? 3 : 1, this.comma()), count: String(by) });
    this.scraps.set(key, list.filter((x) => x !== b || b.count !== '0'));
  }
  /** 줄마다 새로 자를 개수를 내는 셈(nestview.ts와 같다) */
  private aimed(held: Pick<ReturnType<BarView['revived']>, 'taken' | 'again'> | null): (row: number) => number {
    const { picks } = this.used!;
    const desk = this.desk();
    this.aim = desk ? aimOf(picks, held?.again ?? new Set(), desk.pieces, cutKeys(desk.done), this.recut?.had ?? (() => false)) : picks;
    return (row) => this.wants(row).filter((k) => !held?.taken.has(keyOf(row, k))).length;
  }
  private wants(row: number): readonly number[] {
    return this.aim ? (this.aim.get(row) ?? []) : Array.from({ length: this.list!.rows[row]!.count }, (_, k) => k);
  }
  /** 새로 셈한 다음: 이미 자른 각재가 새 원재에 들었으면 굳히지 않은 것으로 두고, 적어 둔 배치가 있었으면 고쳐 적는다 */
  private began(): void {
    const desk = this.desk();
    const made = this.lots!;
    this.typedNos = new Map(numbered(made.lots).flatMap(({ stock: x, nos }) => (x.scrap === undefined || x.laid || x.part !== undefined ? [] : nos.map((no) => [no, { key: this.groupOf(x.cuts[0]!.row)!.key, long: x.scrap! }] as const))));
    if (!desk) return;
    this.release(made, desk);
    if (desk.done.laid) this.host.owners!()!.lay!(this.record()!);
  }
  /** 원재 하나하나에 놓인 것들(똑같은 원재는 저마다) */
  private bars(made: NonNullable<BarView['lots']>): (Numbered & { no: number; own: (BarCut & Seat)[] })[] {
    const seats = this.seat(made);
    return numbered(made.lots).flatMap((x) => {
      const list = placesOf(x.stock, made.rows, made.kerf);
      const each = new Map(x.stock.cuts.map(({ row, n }) => [row, n]));
      return x.nos.map((no, rep) => {
        const met = new Map<number, number>();
        return { ...x, no, own: list.map((c) => {
          const j = met.get(c.row) ?? 0;
          met.set(c.row, j + 1);
          return { ...c, ...seats.get(x.stock)!.get(c.row)![rep * each.get(c.row)! + j]! };
        }) };
      });
    }).sort((a, b) => a.no - b.no);
  }
  /** 지금 배치를 적을 꼴로. 원판의 것은 앞에 적은 그대로다 */
  record(): Laid | null {
    const [made, desk] = [this.now(), this.desk()];
    if (!made || !desk) return null;
    const { pieces, done } = desk;
    const whose = this.spares.whose(made.lots);
    const bars = this.bars(made).map(({ lot, stock: x, no, own }): LaidSheet => {
      const { laid, hand, scrap, at } = x;
      const part = whose.get(x);
      const from = laid?.from ?? (part && { ...part, ...(this.burnt ? { burnt: true as const } : {}) });
      const row = own[0]?.row;
      const known = done.laid?.bars?.find((b) => b.no === no);
      return {
        no, lot: row === undefined ? (known?.lot ?? '') : lotMark(this.groupOf(row)!.key), thick: lot.size[0],
        board: { length: laid?.long ?? wholeOf(x, made.stock), width: lot.size[1], kerf: laid?.kerf ?? made.kerf, trim: 0 },
        ...(scrap === undefined ? {} : { scrap: { length: scrap, width: 0, ...(at ? { room: [at[0], 0, scrap, 0] as const } : {}) } }),
        ...(from ? { from } : {}), ...(hand ? { hand } : {}),
        spots: [...own.map((c): Spot => ({ ...pieces.id(c.row, c.k), no: pieces.rows[c.row]!.no, unit: pieces.unit(c.row, c.k), x: c.from, y: 0, dx: c.to - c.from, dy: 0, ...(c.ends.some((e) => e.length) ? { ends: c.ends } : {}) })), ...((laid ? [...laid.used, ...laid.gone] : []) as Spot[])],
        cuts: [], rest: [],
      };
    });
    const { sheets = [], out } = done.laid ?? {};
    return { sheets, ...(bars.length ? { bars } : {}), ...(out ? { out } : {}), ...(this.skipped.size ? { barsOut: [...this.skipped] } : {}) };
  }
  /** 적어 둔 원재를 셈 없이 그대로 보인다. 지금 부품과 맞지 않으면 false */
  restore(): boolean {
    if (!this.list) return false;
    if (this.now()) return true;
    const laid = this.desk()?.done.laid;
    return !!laid?.bars?.length && this.follow(laid, false);
  }
  /** sure: 부품이 빠져 있어도 */
  follow(laid: Laid, sure = true): boolean {
    const desk = this.desk();
    this.use();
    const v = this.entered();
    if (!desk || !laid.bars?.length || 'field' in v) return false;
    const cuts = cutKeys(desk.done);
    const got = this.revived(laid.bars, desk);
    if (!sure && got.seated.some((x) => !isHeld(x.of, cuts) && (x.moved || x.free.length || x.used.some((s) => !s.gone)))) return false;
    this.aimed(got);
    const { rows } = this.list!;
    const { of } = readMarks(desk.done, desk.pieces);
    const out = new Set(laid.barsOut);
    const lots = joinBars([], got.list, rows, v.kerf);
    const lengths = lengthsOf([...v.own.values()].flatMap((x) => x.from));
    if (sure) for (const [i, l] of (this.lots?.lots ?? []).entries()) { const to = lots.find((x) => x.size.join() === l.size.join() && x.mats.join() === l.mats.join()); if (to) to.over = l.over; else if (l.over.length) lots.splice(i, 0, { ...l, stocks: [], count: 0, parts: 0, long: 0 }); }
    else for (const g of this.groups) {
      const over = g.rows.flatMap((row) => { const n = this.wants(row).filter((k) => !got.taken.has(keyOf(row, k)) && !of.has(keyOf(row, k)) && !out.has(desk.pieces.id(row, k).at)).length; return n ? [{ row, n }] : []; });
      if (!over.length) continue;
      // 원재보다 긴 것뿐이 아니면 다시 셈해야 한다
      const most = v.own.get(g.rows[0]!)!.from.at(-1)!;
      if (over.some(({ row }) => rows[row]!.size[0] <= most + SLACK)) return false;
      const to = lots.find((x) => x.size.join() === g.size.join() && x.mats.join() === g.mats.join());
      if (to) to.over = over;
      else lots.push({ size: g.size, mats: g.mats, stocks: [], count: 0, parts: 0, long: 0, sure: false, over });
    }
    const one = lengths.length < 2;
    const { picks, spares } = this.used!;
    this.lots = { lots, stock: lengths[lengths.length - 1] ?? 0, from: one ? lengths : v.from, own: one ? [] : v.apart, kerf: v.kerf, rows, picks, asked: false, spares, without: null, nth: got.nth };
    this.burnt = false;
    this.skipped = out;
    if (!sure) [this.shown, this.said, this.typedNos] = [STOCKS, null, new Map()];
    return true;
  }
  /** 아직 어느 원재에도 없는, 자르지 않은 각재의 수. 셈한 뒤에 표시를 푼 것도 센다 */
  loose(): number {
    const [made, desk] = [this.now(), this.desk()];
    if (!made || !desk) return 0;
    const at = new Set([...this.seat(made).values()].flatMap((own) => [...own].flatMap(([row, l]) => l.map(({ k }) => keyOf(row, k)))));
    const { of } = readMarks(desk.done, desk.pieces);
    const all = made.rows.reduce((s, r, row) => s + (r.bar ? Array.from({ length: r.count }, (_, k) => k).filter((k) => !at.has(keyOf(row, k)) && !of.has(keyOf(row, k)) && !this.skipped.has(desk.pieces.id(row, k).at)).length : 0), 0);
    return Math.max(0, all - made.lots.reduce((s, l) => s + l.over.reduce((m, x) => m + x.n, 0), 0));
  }
  locked(no: number, on: boolean): Laid | null {
    const laid = this.record();
    return laid && { ...laid, bars: handed(laid.bars ?? [], no, on) };
  }
  spoilt(row: number, nth: number): Laid | null {
    const [laid, id] = [this.record(), this.desk()?.pieces.id(row, nth)];
    return laid && { ...laid, bars: spoiled(laid.bars ?? [], id!.at) };
  }
  /** 622차: 각재 하나만 다시 켤 바탕(remakejob.ts — nestview.ts oneOf와 같다) */
  oneOf(row: number): OneBase | { why: string } {
    // 굳은 원재에 쓴 토막을 칸에서 먼저 뺀다
    this.hold();
    const v = this.entered();
    if ('field' in v) return { why: v.why };
    const { rows } = this.list!;
    const [group, long] = [this.groupOf(row)!, rows[row]!.size[0]];
    const [desk, mark] = [this.desk(), lotMark(group.key)];
    const laid = this.record() ?? desk?.done.laid ?? null;
    const cuts = desk ? cutKeys(desk.done) : new Set<string>();
    const mine = laid?.bars?.filter((x) => x.lot === mark) ?? [];
    const { from, list } = v.own.get(row)!;
    const alone = barLots(rows, long, v.kerf, (r) => (r === row ? 1 : 0))[0]?.stocks[0]?.order?.[0];
    const loose = (no: number): number => mine.filter((x) => x.from?.no === no && !x.from.burnt && !isHeld(x, cuts)).length;
    return {
      lot: mark, thick: group.size[0], mats: group.mats, size: [long, 0], turn: false, laid, bar: { ends: alone?.ends ?? [[], []], side: group.size[1] },
      board: { length: from.find((x) => x >= long - SLACK) ?? from.at(-1)!, width: 0, kerf: v.kerf, trim: 0 },
      typed: list.map((b) => ({ length: b.long, width: 0, n: b.n, spoken: mine.filter((x) => x.scrap && !x.from && !isHeld(x, cuts) && Math.abs(x.scrap.length - b.long) < SAME).length })),
      rests: mine.filter((x) => isHeld(x, cuts)).flatMap((x) => barRests(x).flatMap(([at, l], rest) => (l >= this.worth - SLACK ? [{ no: x.no, rest, x: at, length: l, width: 0, kerf: x.board.kerf, over: false }] : []))),
      parts: this.spares.offers(this.recut?.leftovers?.() ?? NO_SPARES, this.spareLots(), (r) => { const p = this.prints?.rows[r]; return p ? facesOf(p.one) : '?'; }, () => 0, group.key, loose),
    };
  }
  /** 622차: 다시 켤 원재에 쓴 토막이 「남은 토막부터 쓰기」의 것이면 그 칸에서 뺄 수 있게 */
  lent(no: number, row: number, [long]: readonly number[]): void {
    this.typedNos.set(no, { key: this.groupOf(row)!.key, long: long! });
  }
  /** 622차: 적은 원재 하나의 그림. mine: 다시 만들 것의 자리(PieceId.at) */
  picOf(x: LaidSheet, mine: ReadonlySet<string>, again: string): string {
    const desk = this.desk()!;
    const { list: [one] } = seatLaid([x], desk.pieces, new Set(x.spots.map((s) => idKey(s))), () => true);
    const stock = barOf(one!, new Map(), true);
    const { long, spots } = stock.laid!;
    const own = new Set(one!.pieces.flatMap((p) => (mine.has(p.at) ? [p.x] : [])));
    return barSvg(spots, long, long, !!x.scrap, (row) => noTextOf(this.list!.rows, row), stock.at ? [stock.at[0], stock.scrap!] : null, stock.laid, (mm) => this.len(mm), (c) => (own.has(c.from) ? again : ''));
  }
  /** 622차: 두 끝을 어떻게 자르나. 두 끝이 모두 직각이면 빈 목록 */
  endsOf({ ends }: Pick<Spot, 'ends'>, row: number): Mixed[] {
    const { size: [w, t] } = this.groupOf(row)!;
    if (!ends?.some((e) => e.length)) return [];
    const left = mix`왼쪽 끝: ${put(cutSaid(ends[0], [w, t]))}`;
    return [left, mix`오른쪽 끝: ${put(cutSaid(ends[1], [w, t]))}`];
  }
  touch(keys: ReadonlySet<string>): void {
    const made = this.now();
    if (made) for (const [x, own] of this.seat(made)) if (x.hand === 'off' && [...own].some(([row, l]) => l.some(({ k }) => keys.has(keyOf(row, k))))) delete x.hand;
  }
  loosen(): void {
    const [made, desk] = [this.now(), this.desk()];
    if (made && desk) this.release(made, desk);
  }
  /** 이미 자른 각재가 들었어도 굳지 않은 것으로 둔다: 어느 원재에서 잘랐는지 모른다. 똑같은 원재 여럿은 하나씩으로 나눈다(굳는 것은 저마다다) */
  private release(made: NonNullable<BarView['lots']>, { pieces, done }: { pieces: Pieces; done: KeptDone }): void {
    const { of } = readMarks(done, pieces);
    const seats = this.seat(made);
    for (const lot of made.lots)
      lot.stocks = lot.stocks.flatMap((x) => {
        if (x.laid && done.laid) return [x];
        delete x.hand;
        const met = [...seats.get(x)!].some(([row, l]) => l.some(({ k }) => of.has(keyOf(row, k))));
        return !met ? [x] : x.times === 1 ? [Object.assign(x, { hand: 'off' as const })] : Array.from({ length: x.times }, (_, i): BarStock => ({ ...x, times: 1, hand: 'off', ...(x.nos ? { nos: [x.nos[i]!] } : {}) }));
      });
    this.seated = this.named = null;
  }
  begin(): Promise<boolean> {
    return Promise.resolve(!!this.list?.rows.some((r) => r.bar) && this.start(null));
  }
  refill(): Promise<boolean> {
    const was = this.fill;
    this.fill = true;
    const ok = this.begin();
    this.fill = was;
    return ok;
  }
  private locked_: { made: BarView['lots']; done: KeptDone | undefined; of: Set<number> } | null = null;
  /** 이름을 적을 때마다 다시 세지 않게 */
  private locksNow(): Set<number> {
    const [made, done] = [this.lots, this.desk()?.done];
    if (this.locked_?.made !== made || this.locked_?.done !== done) this.locked_ = { made, done, of: made ? this.locks(made) : new Set() };
    return this.locked_!.of;
  }
  /** 굳은 원재의 번호들 */
  private locks(made: NonNullable<BarView['lots']>): Set<number> {
    const desk = this.desk();
    if (!desk) return new Set();
    const { of } = readMarks(desk.done, desk.pieces);
    return new Set(this.bars(made).flatMap(({ stock: { hand, laid }, no, own }) => (hand === 'on' || (hand !== 'off' && (laid?.used.some((s) => s.gone) || own.some((c) => of.has(keyOf(c.row, c.k))))) ? [no] : [])));
  }
  /** 작업장 화면이 쓸 원재들(원판과 같은 꼴). 배치도의 높이는 길이의 1/16이다 */
  boardsOf(): { sheets: ShopSheet[]; sign: string } | null {
    const made = this.now();
    if (!made) return null;
    const [names, locks, unit] = [this.names(made), this.locks(made), plainUnit(this.d.units).name];
    const no = (row: number): string => noTextOf(made.rows, row);
    const sheets = this.bars(made).map(({ lot, stock: x, no: at, own }): ShopSheet => {
      const long = wholeOf(x, made.stock);
      const by = fromOf(x);
      const shown = seen(lot, x)?.cuts.map((c) => ({ ...c, from: by + c.from, to: by + c.to })) ?? own;
      return {
        no: at, held: locks.has(at), free: (x.laid?.free ?? []).map((p) => `${this.len(p.dx)} ${unit}`),
        name: `${at}번 원재`,
        what: joinMixed([...(names.has(x) ? [[F(names.get(x)!)]] : x.scrap === undefined ? [] : [['남은 토막']]), this.what(lot), [`길이 ${this.len(long)} ${unit}`]]),
        size: [long, long / 16],
        svg: () => barSvg(shown, long, long, x.scrap !== undefined, no, x.at ? [by, x.scrap!] : null, x.laid, (mm) => this.len(mm)),
        pieces: own.map((c) => ({ row: c.row, nth: c.k, x: c.from, y: 0, dx: c.to - c.from, dy: long / 16 })),
      };
    });
    return { sheets, sign: lotMark(JSON.stringify(sheets.map((s) => s.pieces.map((p) => [p.row, p.x, p.dx])))) };
  }
  /** 굳은 원재에 대한 말 */
  private heldNotes(made: NonNullable<BarView['lots']>): string[] {
    const locks = [...this.locks(made)];
    return locks.length ? [`굳은 원재: ${rangeOf(locks, fmtCount)}번. 자르기 시작한 원재라 다시 셈해도 번호와 자리가 그대로이고, 나머지 각재만 새로 앉힙니다.`] : [];
  }
  private holeForm(): HTMLElement[] {
    const desk = this.desk();
    const cuts = desk ? cutKeys(desk.done) : new Set<string>();
    const held = desk?.done.laid?.bars?.filter((x) => isHeld(x, cuts)) ?? [];
    const holes = held.length ? this.revived(held, desk!).stocks.filter((x) => x.laid!.free.length) : [];
    if (!holes.length) return [];
    const box = h('input', { type: 'checkbox', class: 'nest-fill' });
    box.checked = this.fill;
    box.addEventListener('change', () => (this.fill = box.checked));
    const unit = plainUnit(this.d.units).name;
    return [
      h('div', { class: 'nest-holes', role: 'group', 'aria-label': '굳은 원재의 빈 자리' },
        h('p', { class: 'hint', 'data-i18n-skip': '' }, ...mixNodes(mix`굳은 원재에서 부품이 없어진 자리: ${F(holes.map((x) => mixText([`${x.nos![0]!}번 원재의 빈 자리 ${x.laid!.free.map((p) => this.len(p.dx)).join(', ')} ${unit}`])).join(' · '))}`)),
        h('label', { class: 'prow opt' }, box, h('span', { class: 'name' }, '그 자리에도 새 각재를 앉히기'))),
    ];
  }

  /** 598차: 이 배치로 켰다: 쓴 남은 부품을 기억해 다음부터 뺀다(nestview.ts burn과 같다) */
  private burn(made: NonNullable<BarView['lots']>): void {
    const all = this.spares.whose(made.lots).size;
    const lost = this.spares.burn(made.lots, false);
    this.host.owners?.()?.pinParts?.();
    this.burnt = this.scrapsOpen = true;
    this.said = [
      ...(all > lost ? [`재료로 쓴 남은 부품 ${fmtCount(all - lost)}개를 기억했습니다. 다음에 이 파일을 열어도 고르는 칸에 나오지 않습니다. 「남은 토막부터 쓰기」에서 되돌릴 수 있습니다.`] : []),
      ...(lost ? [`번호를 뽑은 적이 없는 남은 부품 ${fmtCount(lost)}개는 이 파일을 열어 둔 동안만 뺍니다.`] : []),
    ].map((s) => [s]);
    this.host.show();
    this.body?.querySelector<HTMLElement>('.bar-csv')?.focus({ preventScroll: true });
  }

  private refuse(form: HTMLElement, field: string, why: string): void {
    const input = form.querySelector<HTMLInputElement>(`[data-bar="${field}"]`)!;
    const error = form.querySelector<HTMLElement>('.nest-error')!;
    error.replaceChildren(why);
    error.hidden = false;
    input.setAttribute('aria-invalid', 'true');
    input.setAttribute('aria-describedby', error.id);
    input.focus();
    input.select();
  }

  render(body: HTMLElement): void {
    const { list, unit } = this;
    if (!list) return;
    this.use();
    // 고른 부품이나 남는 부품이 바뀌었으면 앞 셈은 맞지 않는다
    if (this.lots && !this.now()) this.lots = this.said = null;
    const v = this.values();
    const form = h('form', { class: 'nest-form bar-form', novalidate: true });
    const error = h('p', { class: 'nest-error', id: this.host.site ? 'pool-bar-error' : 'bar-error', role: 'alert', hidden: true });
    const cell: Cell = (id, name, value, set) => {
      const input = h('input', { type: 'text', class: 'nest-input', 'data-bar': id, autocomplete: 'off', autocapitalize: 'off', autocorrect: 'off', spellcheck: 'false', enterkeyhint: 'go' });
      input.value = value;
      input.addEventListener('input', () => {
        set(input.value);
        if (error.hidden) return;
        error.hidden = true;
        for (const x of form.querySelectorAll('[aria-invalid]')) ['aria-invalid', 'aria-describedby'].forEach((a) => x.removeAttribute(a));
      });
      return h('label', { class: 'nest-field' }, h('span', {}, name), input);
    };
    const field = (f: Field, name: string): HTMLElement => cell(f, name, v[f], (x) => (v[f] = x));
    form.append(h('div', { class: 'nest-fields' }, field('length', `원재 길이(${unit})`), field('kerf', `톱날 폭(${unit})`)), ...(this.groups.length > 1 ? [this.ownForm(cell)] : []), this.scrapForm(cell), ...this.holeForm(), error, h('div', { class: 'file-acts' }, h('button', { class: 'mini-btn bar-go', type: 'submit' }, '원재 셈하기')));
    form.addEventListener('submit', (e) => {
      e.preventDefault();
      void this.submit(form);
    });
    const made = this.lots;
    const status = h('p', { class: 'cmp-status bar-sum', role: 'status' });
    if (made) {
      const [n, parts] = [made.lots.reduce((s, x) => s + x.count, 0), made.lots.reduce((s, x) => s + x.parts, 0)];
      const own = this.names(made).size;
      const used = made.lots.reduce((s, x) => s + (x.scraps?.used ?? 0), 0) - own;
      status.textContent = own ? (used ? `남은 부품 ${fmtCount(own)}개, 남은 토막 ${fmtCount(used)}개, 새 원재 ${fmtCount(n)}개에서 각재 ${fmtCount(parts)}개` : `남은 부품 ${fmtCount(own)}개와 새 원재 ${fmtCount(n)}개에서 각재 ${fmtCount(parts)}개`) : used ? (n ? `남은 토막 ${fmtCount(used)}개와 새 원재 ${fmtCount(n)}개에서 각재 ${fmtCount(parts)}개` : `남은 토막 ${fmtCount(used)}개에서 각재 ${fmtCount(parts)}개`) : n ? `원재 ${fmtCount(n)}개에서 각재 ${fmtCount(parts)}개` : '이 원재에서 자를 수 있는 각재가 없습니다.';
    }
    this.body = h(
      'div',
      { class: 'nest bars' },
      hint('단면과 재질이 같은 각재끼리 한 원재에서 자릅니다. 비스듬히 자른 두 끝이 나란하면 맞대어 놓아 톱질 한 번으로 자릅니다.'),
      hint('처음 값은 흔한 크기로 정해 둔 것입니다. 쓰는 원재와 톱에 맞게 고치세요.'),
      hint('셈에 쓴 값은 이 브라우저에 기억해 두고 다음에도 씁니다.'),
      hint(`같은 단면을 여러 길이로 살 수 있으면 세미콜론(;)으로 나눠 모두 적으세요. 예: ${MANY[unit]}. 단면마다 어느 길이를 몇 개 살지 셈합니다.`),
      ...(this.recut?.notice() ?? []),
      form,
      status,
      made ? this.result(made) : null,
    );
    body.append(groupSection('각재 자르기', this.body));
  }

  /** 묶음마다의 칸을 GROUPS개씩 펴서 접는 틀에 넣는다 */
  private each(el: HTMLElement, shown: 'ownShown' | 'scrapsShown', row: (k: number) => HTMLElement[]): void {
    const { groups } = this;
    const add = (k: number): HTMLElement => {
      const box = h('fieldset', { class: 'nest-lot' }, h('legend', { 'data-i18n-skip': '' }, ...mixNodes(this.what(groups[k]!))), ...row(k));
      el.insertBefore(box, el.querySelector(':scope > .more-btn'));
      return box;
    };
    const to = Math.min(this[shown], groups.length);
    for (let k = 0; k < to; k++) add(k);
    const more = moreBtn(groups.length, to, GROUPS, (from, end) => {
      this[shown] = end;
      const first = add(from);
      for (let k = from + 1; k < end; k++) add(k);
      return first;
    });
    if (more) el.append(more);
  }

  /** 582차: 묶음마다 다른 원재 길이 */
  private ownForm(cell: Cell): HTMLElement {
    const { groups, own } = this;
    const head = h('summary');
    const count = (): void => {
      const n = groups.reduce((s, { key }) => s + (own.get(key)?.trim() ? 1 : 0), 0);
      head.textContent = n ? `묶음마다 다른 원재 길이 · ${fmtCount(n)}개 고침` : '묶음마다 다른 원재 길이';
    };
    count();
    const el = h('details', { class: 'nest-own', open: this.ownOpen }, head, hint('단면이나 재질에 따라 살 수 있는 길이가 다르면 여기에 적습니다. 비워 둔 칸은 위의 「원재 길이」를 따릅니다.'));
    el.addEventListener('toggle', () => (this.ownOpen = el.open));
    this.each(el, 'ownShown', (k) => {
      const { key } = groups[k]!;
      return [cell(`own-${k}`, `원재 길이(${this.unit})`, own.get(key) ?? '', (v) => {
        own.set(key, v);
        count();
      })];
    });
    return el;
  }

  /** 581차: 가진 토막부터 쓰기 */
  private scrapForm(cell: Cell): HTMLElement {
    const { groups } = this;
    const head = h('summary');
    const count = (): void => {
      const n = groups.reduce((s, { key }) => s + (this.scraps.get(key) ?? []).filter((b) => !blank(b)).length, this.spares.chosen);
      head.textContent = n ? `남은 토막부터 쓰기 · ${fmtCount(n)}갈래` : '남은 토막부터 쓰기';
    };
    count();
    const tail = this.spares.tail(false, () => {
      this.host.show();
      this.body?.querySelector<HTMLElement>('.nest-spare-all')?.focus({ preventScroll: true });
    }, () => {
      // 이 배치에 쓴 것을 모두 되돌렸으면 다시 켰다고 할 수 있다
      if (this.lots && !this.spares.burning(this.lots.lots)) [this.burnt, this.said] = [false, null];
      this.host.show();
      (this.body?.querySelector<HTMLElement>('.nest-unburn') ?? this.body?.querySelector<HTMLElement>('.nest-spare-all'))?.focus({ preventScroll: true });
    });
    const el = h('details', { class: 'nest-scraps', open: this.scrapsOpen }, head, ...tail, hint('가진 토막의 길이와 개수를 적으면 그 토막부터 자르고 모자라는 만큼만 새 원재를 셉니다. 토막은 자르면 없어지므로 기억하지 않고 이 파일을 열어 둔 동안만 씁니다.'));
    el.addEventListener('toggle', () => (this.scrapsOpen = el.open));
    this.each(el, 'scrapsShown', (k) => {
      const { key } = groups[k]!;
      const list = this.scraps.get(key) ?? [];
      this.scraps.set(key, list);
      const rows = h('div');
      const plus = h('button', { class: 'mini-btn nest-more', type: 'button' }, '토막 더하기');
      const draw = (): void =>
        rows.replaceChildren(
          ...list.map((b, i) => {
            const set = (f: keyof ScrapBox) => (v: string): void => {
              b[f] = v;
              count();
            };
            const del = h('button', { class: 'mini-btn nest-del', type: 'button', 'aria-label': `토막 ${fmtCount(i + 1)} 지우기` }, '지우기');
            del.addEventListener('click', () => {
              list.splice(i, 1);
              count();
              draw();
              // 지운 자리의 다음 줄로, 없으면 더하는 단추로
              (rows.children[i]?.querySelector<HTMLElement>('.nest-del') ?? plus).focus();
            });
            return h('div', { class: 'nest-scrap-row', role: 'group', 'aria-label': `토막 ${fmtCount(i + 1)}` }, cell(`scrap-length-${k}-${i}`, `길이(${this.unit})`, b.length, set('length')), cell(`scrap-count-${k}-${i}`, '개수', b.count, set('count')), del);
          }),
        );
      plus.addEventListener('click', () => {
        list.push({ length: '', count: '1' });
        draw();
        rows.lastElementChild!.querySelector('input')!.focus();
      });
      draw();
      const spares = this.spares.form(key, false, (l) => `${this.len(l)} ${plainUnit(this.d.units).name}`, count, (id, value, set) => cell(id, '쓸 개수', value, set));
      return [...(spares ? [spares] : []), rows, plus];
    });
    return el;
  }

  /** 파일 단위로 적은 길이 */
  private len(mm: number): string {
    const { per } = plainUnit(this.d.units);
    return fmtNum(mm / per, 1 + Math.ceil(Math.log10(per)));
  }
  private what({ size, mats }: Pick<BarLot, 'size' | 'mats'>): Mixed {
    return joinMixed([[`단면 ${this.len(size[0])} × ${this.len(size[1])} ${plainUnit(this.d.units).name}`], ...(mats.length ? [mix`재질 ${joinMixed(mats.map((x) => [nameText(x)]), ', ')}`] : [])]);
  }
  private get worth(): number {
    return worthOf(this.unit);
  }
  /** 582차: 살 수 있는 길이들을 적는 칸의 꼴로 */
  private lens(list: readonly number[]): Mixed {
    return [`원재 길이 ${list.map((v) => this.len(v)).join('; ')} ${plainUnit(this.d.units).name}`];
  }

  private result(made: NonNullable<BarView['lots']>): HTMLElement {
    const { lots, stock, rows } = made;
    const skip = { 'data-i18n-skip': '' };
    const out = h('div', { class: 'nest-out' });
    const all = numbered(lots);
    if (all.length) {
      const csv = h('button', { class: 'mini-btn bar-csv', type: 'button' }, '자르기 CSV 받기');
      csv.addEventListener('click', () => {
        const name = nameOf(this.d.name, '-bars.csv');
        save(barsCsv(lots, rows, this.d.units, document.documentElement.lang, stock, this.names(made), this.owners() && this.seat(made)), name);
        if (this.owners()) this.host.owners!()!.pin?.();
        this.said = [[F(name)]];
        this.say();
        this.host.track('csv');
      });
      const print = h('button', { class: 'mini-btn bar-print', type: 'button' }, '자르기 인쇄');
      print.addEventListener('click', () => {
        printPages(this.sheet(made));
        if (this.owners()) this.host.owners!()!.pin?.();
        this.host.out?.();
      });
      const own = this.spares.whose(lots).size > 0 && !this.burnt;
      const burn = h('button', { class: 'mini-btn bar-burn', type: 'button' }, '이 배치로 켰습니다');
      burn.addEventListener('click', () => this.burn(made));
      out.append(this.sums(made), ...this.heldNotes(made).map((s) => h('p', { class: 'hint nest-held' }, s)), ...this.notes(made).map((s) => hint(s)), ...(own ? [hint('이 배치대로 자른 뒤 「이 배치로 켰습니다」를 누르면 재료로 쓴 남은 부품을 기억해 다음부터 뺍니다. 누르지 않으면 다음에 열었을 때 다시 남은 부품으로 나옵니다.')] : []), h('div', { class: 'file-acts' }, csv, print, ...(own ? [burn] : [])), h('div', { class: 'nest-said', role: 'status', ...skip }, ...this.told()));
    } else if (made.asked || made.without) out.append(...this.notes(made).map((s) => hint(s)));
    const over = lots.flatMap((lot) => lot.over);
    if (over.length) out.append(...this.overs(made));
    for (const [title, list] of this.fixes(made)) out.append(h('h4', { class: 'nest-head' }, title), list);
    if (!all.length) return out;
    const ul = h('ul', { class: 'nest-sheets bar-stocks' });
    const add = (k: number): HTMLElement => {
      const { lot, stock: x, nos } = all[k]!;
      const s = seen(lot, x);
      const li = h(
        'li',
        {},
        h('h4', { class: 'nest-head', ...skip }, ...mixNodes(this.stockName(all[k]!))),
        h('div', { role: 'img', 'aria-label': x.scrap === undefined || x.part !== undefined ? `${range(nos)}번 원재의 배치도` : `${range(nos)}번 원재(남은 토막)의 배치도`, html: this.drawn(made, x, s?.cuts) }),
        h('p', { class: 'nest-parts', ...skip }, ...mixNodes(this.stockParts(made, x))),
        s ? h('details', { class: 'bar-order' }, h('summary', {}, '자르는 차례와 자리'), this.steps(made, lot, s, fromOf(x))) : null,
      );
      ul.append(li);
      return li;
    };
    const to = Math.min(this.shown, all.length);
    for (let k = 0; k < to; k++) add(k);
    out.append(ul);
    const more = moreBtn(all.length, to, STOCKS, (from, end) => {
      this.shown = end;
      const first = add(from);
      for (let k = from + 1; k < end; k++) add(k);
      return first;
    });
    if (more) out.append(more);
    return out;
  }

  // 화면과 인쇄가 같은 글과 그림을 쓴다

  private sums({ lots, asked }: NonNullable<BarView['lots']>): HTMLElement {
    const own = ({ stocks }: BarLot): number => stocks.reduce((s, y) => s + (y.part === undefined ? 0 : 1), 0);
    const line = (x: BarLot): Mixed => {
      const kept = x.stocks.reduce((s, y) => s + (y.left >= this.worth ? y.times : 0), 0);
      const rest = x.scraps?.rest.reduce((s, y) => s + y.n, 0) ?? 0;
      return joinMixed([
        this.what(x),
        ...(x.scraps ? [...(own(x) ? [[`남은 부품 ${fmtCount(own(x))}개`]] : []), ...(x.scraps.used > own(x) ? [[`남은 토막 ${fmtCount(x.scraps.used - own(x))}개`]] : []), ...(x.count ? [[`새 원재 ${fmtCount(x.count)}개`]] : [])] : [[`원재 ${fmtCount(x.count)}개`]]),
        ...(x.buy && x.count ? [[this.bought(x)], [`사는 길이의 합 ${this.len(x.buy.long)} ${plainUnit(this.d.units).name}`]] : []),
        [`각재 ${fmtCount(x.parts)}개`],
        ...(many(x) ? (x.count ? [[x.sure ? '사는 길이를 더 줄일 수 없음' : '어림한 배치']] : []) : !x.scraps ? [[x.sure ? '더 적은 원재로는 자를 수 없음' : '어림한 배치']] : x.count ? [[x.sure ? '새 원재를 더 줄일 수 없음' : '어림한 배치']] : []),
        ...(asked && kept ? [[`다시 쓸 만한 남는 것 ${fmtCount(kept)}개`]] : []),
        ...(rest ? [[`쓰지 않은 토막 ${fmtCount(rest)}개`]] : []),
      ]);
    };
    return h('ul', { class: 'nest-lots', 'data-i18n-skip': '' }, ...lots.filter((x) => x.stocks.length).map((x) => h('li', {}, ...mixNodes(line(x)))));
  }
  /** 582차: 어느 길이를 몇 개 사나 */
  private bought({ stocks }: BarLot): string {
    const by = new Map<string, number>();
    for (const x of stocks) if (x.long !== undefined) by.set(this.len(x.long), (by.get(this.len(x.long)) ?? 0) + x.times);
    return [...by].map(([long, n]) => `${long} ${plainUnit(this.d.units).name} × ${fmtCount(n)}`).join(', ');
  }
  /** 598차: 남은 부품을 써서 새 원재가 얼마나 줄었나. 살 길이가 여럿이면 사는 길이로 */
  private savedSaid({ lots, without }: NonNullable<BarView['lots']>): string {
    const [was, now] = [without!, lots];
    if (now.some(many)) {
      const [a, b] = [was, now].map((l) => l.reduce((s, x) => s + (x.buy?.long ?? 0), 0)) as [number, number];
      const unit = plainUnit(this.d.units).name;
      return a - b > 0.05 ? `남은 부품을 써서 사는 길이의 합이 ${this.len(a - b)} ${unit} 줄었습니다(${this.len(a)} → ${this.len(b)} ${unit}).` : `남은 부품을 써도 사는 길이의 합은 ${this.len(b)} ${unit} 그대로입니다.`;
    }
    const [a, b] = [was, now].map((l) => l.reduce((s, x) => s + x.count, 0)) as [number, number];
    return b < a ? `남은 부품을 써서 새 원재가 ${fmtCount(a - b)}개 줄었습니다(${fmtCount(a)}개 → ${fmtCount(b)}개).` : `남은 부품을 써도 새 원재는 ${fmtCount(b)}개 그대로입니다.`;
  }
  private notes(made: NonNullable<BarView['lots']>): string[] {
    const { lots, asked, without } = made;
    const own = this.names(made).size;
    const used = lots.some((x) => x.stocks.some((s) => s.scrap !== undefined && s.part === undefined));
    const tried = lots.some((x) => x.scraps?.used);
    const lean = lots.some((x) => x.stocks.some((s) => s.order?.some((c) => c.ends.some((e) => e.length))));
    const [one, more] = [lots.filter((x) => !many(x)), lots.filter((x) => many(x) && x.count)];
    return [
      ...(more.length ? ['값은 셈하지 않고 사는 길이의 합을 가장 먼저 줄입니다. 합이 같으면 원재의 수를, 그다음 원재에서 쓰는 길이를 줄이고, 그래도 같으면 남는 것이 한 원재에 길게 모이게 합니다.'] : []),
      ...(more.some((x) => !x.sure) ? ['어림한 배치는 다르게 자르면 사는 길이의 합이 더 짧을 수도 있습니다.'] : []),
      ...(more.some((x) => x.sure && !x.buy!.all) ? ['각재가 많은 단면은 사는 길이의 합 다음의 것을 어림해 고릅니다.'] : []),
      ...(one.some((x) => !x.sure) ? ['어림한 배치는 다르게 자르면 원재가 더 적게 들 수도 있습니다.'] : []),
      ...(own ? [this.savedSaid(made)] : without ? ['고른 남은 각재는 쓰지 않았습니다. 거기에 드는 각재가 없습니다.'] : []),
      ...(lots.some((x) => x.stocks.some((s) => s.laid?.free.length)) ? [`굳은 원재에서 부품이 없어진 자리의 길이(${plainUnit(this.d.units).name}, 원재 번호마다): ${numbered(lots).flatMap(({ stock: s, nos }) => (s.laid?.free.length ? [`${nos[0]!}: ${s.laid.free.map((p) => this.len(p.dx)).join(', ')}`] : [])).join(' · ')}`] : []),
      ...(own && lots.some((x) => x.stocks.some(partly)) ? ['남은 부품은 그 이름표의 앞쪽 면이 보이게 놓은 것이고, 자리는 그 부품의 왼쪽 끝에서 잰 것입니다. 빗금 친 데는 구멍이나 홈, 비스듬한 끝이 있어 쓰지 않습니다.'] : []),
      ...(tried
        ? [
            ...(one.some((x) => x.scraps?.used) ? ['새 원재의 수를 가장 먼저 줄이고, 그다음 새 원재에서 쓰는 길이를, 그다음 쓰는 토막의 수를 줄입니다. 새 원재를 길게 남겨야 다음에 쓰기 좋기 때문입니다.'] : []),
            ...(lots.some((x) => x.scraps && !x.scraps.all) ? ['각재가 많으면 토막에 넣을 것을 어림해 고르므로, 다르게 자르면 새 원재를 더 길게 남길 수도 있습니다.'] : []),
          ]
        : []),
      ...(asked && !used
          ? ['적은 토막은 쓰지 않았습니다. 토막에 드는 각재가 없습니다.']
          : []),
      ...(asked && lots.some((x) => x.stocks.some((s) => s.left >= this.worth)) ? [`다시 쓸 만한 것은 남는 길이가 ${OFFCUT[this.unit][1]} ${this.unit} 이상인 것입니다.`] : []),
      ...(lean ? ['비스듬한 톱질은 톱날이 길이로 더 넓게 지나가므로(45°에서 약 1.4배) 그만큼 더 뺍니다. 비스듬한 끝에서 잰 남는 길이는 짧은 쪽의 길이입니다.', '배치도의 비스듬한 끝은 알아보기 쉽게 실제보다 더 기울여 그립니다. 앞쪽이 짧은 끝은 실선, 뒤쪽이 짧은 끝은 점선입니다. 위쪽, 아래쪽, 앞쪽, 뒤쪽은 배치도에서 본 쪽이고, 부품 목록의 면 이름이 아닙니다.'] : []),
    ];
  }
  private part(rows: PlateRow[], row: number, k: number): Mixed {
    return [put(mix`${F(noTextOf(rows, row))}. ${title(rows[row]!)}`), ` × ${fmtCount(k)}`];
  }
  private overs({ lots, rows }: NonNullable<BarView['lots']>): HTMLElement[] {
    const over = lots.flatMap((lot) => lot.over);
    return [h('h4', { class: 'nest-head' }, `원재보다 긴 각재 ${fmtCount(over.reduce((s, x) => s + x.n, 0))}개`), hint('더 긴 원재를 쓰거나 이어 붙여야 합니다.'), h('ul', { class: 'nest-left', 'data-i18n-skip': '' }, ...over.map(({ row, n: k }) => h('li', {}, ...mixNodes(joinMixed([this.part(rows, row, k), [`길이 ${this.len(rows[row]!.size[0])} ${plainUnit(this.d.units).name}`]])))))];
  }
  /** 뒤집거나 돌려 놓지 않은 각재: 맞대지 않은 것과, 같은 부재끼리는 놓인 그대로 맞댄 것(583차) */
  private fixes({ lots, rows }: NonNullable<BarView['lots']>): (readonly [title: string, list: HTMLElement])[] {
    const stocks = lots.flatMap((x) => x.stocks);
    const list = [...new Set(stocks.flatMap((s) => s.cuts.map((c) => c.row)))].filter((row) => rows[row]!.miters?.fixed).sort((a, b) => a - b);
    const met = new Set(stocks.flatMap(({ order = [] }) => order.flatMap(({ row }, i) => (i && order[i - 1]!.row === row && rows[row]!.miters && inLine(rows[row]!.miters) ? [row] : []))));
    return ([['맞대지 않고 가장 긴 데의 길이로 센 각재', list.filter((row) => !met.has(row))], ['뒤집지 않고 같은 부재끼리만 맞댄 각재', list.filter((row) => met.has(row))]] as const).flatMap(([title0, l]) =>
      l.length ? [[title0, h('ul', { class: 'nest-left bar-fixed', 'data-i18n-skip': '' }, ...l.map((row) => h('li', {}, ...mixNodes(joinMixed([[put(mix`${F(noTextOf(rows, row))}. ${title(rows[row]!)}`)], [FIXED[rows[row]!.miters!.fixed!]]])))))] as const] : [],
    );
  }
  private stockName({ lot, stock: x, nos }: Numbered): Mixed {
    const s = seen(lot, x);
    const unit = plainUnit(this.d.units).name;
    const name = this.lots && this.names(this.lots).get(x);
    return joinMixed([
      [x.scrap === undefined || name ? `${range(nos)}번 원재` : `${range(nos)}번 원재(남은 토막)`],
      ...(this.lots && nos.some((no) => this.locksNow().has(no)) ? [['굳음']] : []),
      ...(name ? [[F(name)]] : []),
      this.what(lot),
      ...((x.scrap ?? x.long) === undefined ? [] : [[`길이 ${this.len(wholeOf(x, 0))} ${unit}`]]),
      ...(partly(x) ? [[partSaid(x, (mm) => this.len(mm), unit)]] : []),
      ...(x.times > 1 ? [[`${fmtCount(x.times)}개를 똑같이`]] : []),
      ...(x.laid && this.lots && Math.abs(x.laid.kerf - this.lots.kerf) > 1e-3 ? [[`톱날 폭 ${this.len(x.laid.kerf)} ${unit}`]] : []),
      ...(s && lot.size[0] - lot.size[1] > 0.1 ? [[`배치도의 위아래는 단면의 ${this.len(s.high)} ${unit} 쪽`]] : []),
    ]);
  }
  private stockParts(made: NonNullable<BarView['lots']>, x: BarStock): Mixed {
    const { rows, asked } = made;
    const seats = this.owners() && this.seat(made).get(x);
    // 앱 글 조각은 따로 옮겨 끼운다(nestview.ts와 같다)
    const whose = (row: number): Mixed => (seats ? [' (', F(unitNos(seats.get(row)!.map(({ u }) => u))), ')'] : []);
    const kept = asked && x.left >= this.worth;
    return joinMixed([...x.cuts.map((c): Mixed => [...this.part(rows, c.row, c.n), ...whose(c.row)]), [put([kept ? `남는 길이 ${this.len(x.left)} ${plainUnit(this.d.units).name}(다시 쓸 만함)` : `남는 길이 ${this.len(x.left)} ${plainUnit(this.d.units).name}`])]], ', ');
  }
  private drawn({ rows, stock, kerf, lots }: NonNullable<BarView['lots']>, x: BarStock, cuts?: readonly BarCut[]): string {
    // 길이가 여럿이면 쓴 것 가운데 가장 긴 것에 맞춘다
    const longs = lots.flatMap((l) => l.stocks.map((s) => wholeOf(s, stock)));
    const view = longs.reduce((m, v) => Math.max(m, v), lots.some((l) => l.buy) || !lots.some((l) => l.count) ? 0 : stock);
    const [long, by] = [wholeOf(x, stock), fromOf(x)];
    const no = (row: number): string => noTextOf(rows, row);
    const flat = placesOf(x, rows, kerf);
    if (!cuts && view === long && x.scrap === undefined && !x.laid) return sheetSvg({ pieces: flat.map((c) => ({ row: c.row, x: c.from, y: 0, dx: c.to - c.from, dy: long / 16, turned: false })), cuts: [], area: 0, rest: [] }, long, long / 16, [], null, undefined, no);
    return barSvg(cuts?.map((c) => (by ? { ...c, from: by + c.from, to: by + c.to } : c)) ?? flat, long, view, x.scrap !== undefined, no, x.at ? [by, x.scrap!] : null, x.laid, (mm) => this.len(mm));
  }
  private steps({ rows }: NonNullable<BarView['lots']>, lot: BarLot, { cuts, high }: NonNullable<ReturnType<typeof seen>>, by: number): HTMLElement {
    const [side, unit] = [sidesOf(lot, high), plainUnit(this.d.units).name];
    const left = (end: Lean[]): Mixed => mix`왼쪽 끝: ${put(cutSaid(end, side))}`;
    const right = (end: Lean[]): Mixed => mix`오른쪽 끝: ${put(cutSaid(end, side))}`;
    return h(
      'ol',
      // 부품 번호와 헷갈리지 않게 차례 번호는 적지 않는다(적은 차례가 놓는 차례다)
      { role: 'list', 'data-i18n-skip': '' },
      ...cuts.map((c) => h('li', {}, ...mixNodes(joinMixed([[put(mix`${F(noTextOf(rows, c.row))}. ${title(rows[c.row]!)}`)], [`${this.len(by + c.from)}~${this.len(by + c.to)} ${unit}`], ...(c.ends.some((e) => e.length) ? [left(c.ends[0]), right(c.ends[1])] : [['두 끝 직각']])])))),
    );
  }

  /** 591차: 지금 고른 부품으로 셈한 것(없거나 고른 부품이 바뀌었으면 null). 598차: 남는 부품이 바뀌어도 */
  now(): NonNullable<BarView['lots']> | null {
    if (!this.lots) return null;
    const { picks, spares } = this.use();
    return this.lots.picks === picks && (this.lots.spares === spares || !(spares.length || this.lots.spares.length)) ? this.lots : null;
  }
  /** 598차: 재료비 셈(costview.ts)에 쓸 것. 묶음마다 새로 살 원재의 길이와 수, 자른 각재의 길이(토막에서 자른 것까지, 0.001 mm의 정수)를 가구마다, 원재보다 길어 자르지 못한 각재의 수. 셈하지 않았으면 null */
  usage(): { lots: { say: (long: number) => Mixed; size: readonly [number, number]; mats: readonly string[]; buys: [long: number, n: number][]; by: Map<Unit | null, number> }[]; over: number } | null {
    const made = this.now();
    if (!made) return null;
    const { lots, rows, stock } = made;
    const seats = this.seat(made);
    return {
      lots: lots.map((lot) => {
        const [buys, by] = [new Map<number, number>(), new Map<Unit | null, number>()];
        for (const x of lot.stocks) {
          if (x.scrap === undefined) buys.set(x.long ?? stock, (buys.get(x.long ?? stock) ?? 0) + x.times);
          for (const [row, l] of seats.get(x)!) for (const { u } of l) by.set(u, (by.get(u) ?? 0) + Math.round(1000 * rows[row]!.size[0]));
        }
        return { say: (long) => joinMixed([this.what(lot), [`길이 ${this.len(long)} ${plainUnit(this.d.units).name}`]]), size: lot.size, mats: lot.mats, buys: [...buys].sort((a, b) => b[0] - a[0]), by };
      }),
      over: lots.reduce((s, x) => s + x.over.reduce((m, y) => m + y.n, 0), 0),
    };
  }
  /** 610차: 발주 목록에 쓸 원재들과 원재보다 긴 각재의 수(nestview.ts stock과 같다) */
  stock(): { sheets: StockSheet[]; left: number } | null {
    const [made, desk] = [this.now(), this.desk()];
    if (!made || !desk) return null;
    const cuts = cutKeys(desk.done);
    const marks = readMarks(desk.done, desk.pieces).of;
    const locks = this.locks(made);
    const sheets = this.bars(made).map(({ lot, stock: x, no, own }): StockSheet => {
      const { used = [], gone = [] } = x.laid ?? {};
      const cut = [...own.map((c) => marks.has(keyOf(c.row, c.k))), ...used.map((s) => !!s.gone || cuts.has(idKey(s as Spot)))];
      const by = new Map<Unit | null, number>();
      for (const c of own) by.set(c.u, (by.get(c.u) ?? 0) + Math.round(1000 * (c.to - c.from)));
      const size = [wholeOf(x, made.stock)];
      return {
        no, key: JSON.stringify([lot.size, lot.mats]), mats: lot.mats, dims: [...lot.size], size, turn: false, off: x.scrap !== undefined, part: x.part !== undefined || !!x.laid?.from,
        cut: !locks.has(no) || !cut.includes(true) ? 0 : cut.includes(false) ? 1 : 2, rest: x.left >= this.worth ? [offSize([x.left], this.unit)] : [], by,
        mark: sheetMark(no, size, [...own.map((c) => [c.from, c.to - c.from]), ...[...used, ...gone].map((p) => [p.x, p.dx])]),
      };
    });
    return { sheets, left: made.lots.reduce((s, x) => s + x.over.reduce((m, y) => m + y.n, 0), 0) };
  }
  /** 가구를 나눈 것(나누지 않았으면 null) */
  private owners(): Owners | null {
    const o = this.host.owners?.() ?? null;
    return o?.units.length ? o : null;
  }
  /** 591차: 작업 묶음에 넣을 쪽. 셈하지 않았으면 null */
  pack(): HTMLElement | null {
    const made = this.now();
    return made && this.sheet(made, true);
  }
  /** 581차: 모든 원재를 접지 않고 적은 인쇄 쪽. bare: 문서 이름과 날짜는 빼고 */
  private sheet(made: NonNullable<BarView['lots']>, bare = false): HTMLElement {
    const { lots, from, own, kerf } = made;
    const unit = plainUnit(this.d.units).name;
    const said = (s: string): HTMLElement => h('p', {}, uiText(s));
    const over = lots.some((x) => x.over.length) ? this.overs(made) : [];
    for (const el of over.slice(0, 2)) el.replaceChildren(uiText(el.textContent!));
    return h(
      'div',
      { class: 'print-sheet print-parts print-bars', 'data-i18n-skip': '' },
      h('h1', {}, uiText('각재 자르기')),
      h('p', {}, ...(bare ? [] : [...mixNodes([F(this.d.name)]), ` · ${new Date().toLocaleDateString(document.documentElement.lang || undefined)}`, h('br', {})]), ...mixNodes(joinMixed([...(own.length < this.groups.length ? [this.lens(from)] : []), [`톱날 폭 ${this.len(kerf)} ${unit}`]]))),
      ...own.map((x) => h('p', {}, ...mixNodes(joinMixed([this.what(x.group), this.lens(x.from)])))),
      this.sums(made),
      ...this.notes(made).map(said),
      ...over,
      ...this.fixes(made).flatMap(([title, list]) => [h('h4', {}, uiText(title)), list]),
      h(
        'ul',
        { class: 'nest-sheets' },
        ...numbered(lots).map((k) => {
          const s = seen(k.lot, k.stock);
          return h('li', {}, h('h4', {}, ...mixNodes(this.stockName(k))), h('div', { html: this.drawn(made, k.stock, s?.cuts) }), h('p', {}, ...mixNodes(this.stockParts(made, k.stock))), s ? this.steps(made, k.lot, s, fromOf(k.stock)) : null);
        }),
      ),
    );
  }

  private told(): HTMLElement[] {
    return (this.said ?? []).map((m) => h('p', { class: 'hint' }, ...mixNodes(m)));
  }
  private say(): void {
    this.body?.querySelector('.nest-said')?.replaceChildren(...this.told());
  }
}
