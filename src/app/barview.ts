/**
 * 579차: 「판 부품」 탭의 「각재 자르기」 — 단면과 재질이 같은 각재끼리 묶어 같은 길이의 원재 몇 개가 드는지, 어느 원재에서 무엇을 자르는지(셈은 convert/lengths.ts). 줄을 누른 각재의 면 이름을 3D 보기에 적는 것도 여기 있다.
 *
 * - 원재 길이와 톱날 폭의 처음 값은 흔한 것으로 정해 둔 것이다(미터 모형 3600 · 4 mm, 피트·인치 모형 96 · 1/8 in). 단위를 붙여 칠 수 있다. 593차: 셈에 쓴 값은 이 브라우저에 기억한다(barstore.ts)
 * - 번호는 부품 목록 · DXF · CSV · 이름표와 같다. 앞 판과 견줘 고른 부품만(recut.ts) 쓰는 중이면 그 개수로 센다
 * - 원재보다 긴 부재는 까닭과 함께 따로 적는다
 * - 581차: 비스듬히 자른 끝이 든 원재는 왼쪽부터의 차례와 자리를 적는다. 그림 · 글 · CSV · 인쇄가 모두 BarStock.order에서 나오고, 위쪽 · 아래쪽 · 앞쪽 · 뒤쪽은 그림에서 본 쪽이다(부재의 면 이름이 아니다)
 * - 582차: 원재 길이는 여럿을 세미콜론으로 나눠 적을 수 있고 묶음마다 다르게도 적는다. 모든 묶음이 같은 길이 하나로 자르면 셈과 글, CSV, 인쇄가 전과 같고, 아니면 원재마다의 길이와 묶음마다 사는 길이의 합을 적는다
 * - 581차: 가진 토막은 단면과 재질마다 길이와 개수로 적는다. 자르면 없어지므로 이 파일을 열어 둔 동안만 남는다. 토막도 비스듬한 끝도 없으면 답은 전과 같은 글이다
 */
import { type BarGroup, barGroups, type BarLot, barLots, type BarStock, lengthsOf } from '../convert/lengths';
import { OFFCUT } from '../convert/nest';
import { safeStorage } from './backdrop';
import { type BarValues, loadBars, type ReadBar, saveBars } from './barstore';
import { type BarCut, inLine, type Lean, type Scrap } from '../convert/sawing';
import type { SkpDoc } from './doc';
import { h } from './dom';
import { printPages } from './exporter';
import { fileText as F, isAppName, joinMixed, mix, nameText, type Mixed } from './filetext';
import { fmtCount, fmtNum } from './format';
import { mixNodes, mixText, uiText } from './i18n';
import { moreBtn } from './more';
import { lotMark, NEST_FIRST, nestLength } from './neststore';
import { sheetSvg } from './nestview';
import { screenSegment, svgEl, type Overlay } from './overlay';
import { groupSection, hint } from './panel';
import { noOf } from './partno';
import { nameOf, num, save, table, text } from './partscsv';
import { FACES } from './platetext';
import type { PlateList, PlateRow } from './protocol';
import type { RecutView } from './recut';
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
const put = (m: Mixed): ReturnType<typeof F> => F(mixText(m));
/** 묶음마다 그 앞에 든 원재의 수(원재의 번호는 모든 묶음에 이어진다) */
const numbered = (lots: readonly BarLot[]): { lot: BarLot; stock: BarStock; from: number; to: number }[] => {
  let at = 0;
  return lots.flatMap((lot) => lot.stocks.map((stock) => ({ lot, stock, from: at + 1, to: (at += stock.times) })));
};
const range = (from: number, to: number): string => (from === to ? fmtCount(from) : `${fmtCount(from)}~${fmtCount(to)}`);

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

/** 원재마다 자를 것의 CSV: 같은 배치의 원재는 한 묶음이고, 부재마다 한 줄. 원재보다 긴 것은 끝에 원재 번호 없이. 581차: 비스듬한 끝이 든 원재는 놓은 차례대로 하나에 한 줄이고 끝 칸에 자리와 두 끝, 가진 토막을 적었거나 원재의 길이가 여럿이면(582차) 끝 칸에 원재의 길이 */
export function barsCsv(lots: readonly BarLot[], rows: readonly PlateRow[], u: UnitsDisplay, lang: string, stock = 0): string {
  const comma = usesDecimalComma(lang);
  const { per, name: unit } = plainUnit(u);
  const len = (mm: number): string => num(mm / per, Math.ceil(2 + Math.log10(per)), comma);
  const plain = (l: readonly string[]): string => text(l.map((s) => (isAppName(s) ? uiText(s) : s)).join(' / '));
  const [placed, own] = [lots.some((x) => x.stocks.some((s) => s.order)), lots.some((x) => x.scraps || x.buy)];
  const line = (at: string, times: string, lot: BarLot, row: number, n: number, left: string, note: string, more: string[] = [], long = ''): string[] => [
    text(at), times, String(noOf(rows, row)), plain(rows[row]!.names), String(n), len(rows[row]!.size[0]), ...lot.size.map(len), left, text(unit), plain(lot.mats), text(note && uiText(note)),
    ...(placed ? [0, 1, 2, 3, 4].map((k) => more[k] ?? '') : []), ...(own ? [long] : []),
  ];
  return table(
    ['원재', '원재 수', '번호', '이름', '원재 1개에서 자를 개수', '길이', '단면 폭', '단면 두께', '원재 1개에 남는 길이', '단위', '재질', '비고', ...(placed ? ['자르는 차례', '왼쪽 끝의 자리', '오른쪽 끝의 자리', '왼쪽 끝 자르기', '오른쪽 끝 자르기'] : []), ...(own ? ['원재 길이'] : [])],
    [
      ...numbered(lots).flatMap(({ lot, stock: x, from, to }) => {
        const [at, left, note, long] = [from === to ? String(from) : `${from}~${to}`, len(x.left), x.scrap === undefined ? '' : '남은 토막', len(x.scrap ?? x.long ?? stock)];
        const s = seen(lot, x);
        return s
          ? s.cuts.map((c, k) => line(at, String(x.times), lot, c.row, 1, left, note, [String(k + 1), len(c.from), len(c.to), ...c.ends.map((e) => text(mixText(cutSaid(e, sidesOf(lot, s.high)))))], long))
          : x.cuts.map(({ row, n }) => line(at, String(x.times), lot, row, n, left, note, [], long));
      }),
      ...lots.flatMap((lot) => lot.over.map(({ row, n }) => line('', '', lot, row, n, '', '원재보다 김'))),
    ],
    comma,
  );
}

/**
 * 581차: 비스듬한 끝이 들었거나 가진 토막인 원재의 그림. 토막도 새 원재와 같은 축척으로 그린다
 * 높이는 실제보다 크게 그리므로(전과 같다) 비스듬한 끝도 알아볼 만큼은 기울인다: 맞댄 두 끝은 가운데를, 나머지는 가장 긴 데를 제자리에 두고 짧은 쪽만 더 짧게
 */
function barSvg(cuts: readonly BarCut[], long: number, view: number, scrap: boolean, noAt: (row: number) => number): string {
  const n = (v: number): string => String(+v.toFixed(2));
  const [tall, most] = [view / 16, view / 27];
  const [parts, lines, out]: [string[], string[], string[]] = [[], [], []];
  const shown = view / 50;
  const met = (k: number): boolean => k > 0 && k < cuts.length && cuts[k]!.from < cuts[k - 1]!.to;
  const room = (k: number): number => (cuts[k] ? 0.4 * (cuts[k]!.to - cuts[k]!.from) : Infinity);
  cuts.forEach(({ row, from, to, ends }, k) => {
    // 왼쪽 끝과 오른쪽 끝의 위 · 아래 모퉁이
    const x = [from, to].map((at, e) => {
      const way = e ? -1 : 1;
      const joint = met(k + e);
      const lean = (l: Lean): number => Math.max(l.by, Math.min(shown, room(k), joint ? room(k + 2 * e - 1) : Infinity));
      const [top, low] = [0, 2].map((side) => ends[e]!.reduce((s, l) => {
        if (l.to % 2) return s;
        const by = lean(l);
        return s - (joint ? (way * (by - l.by)) / 2 : 0) + (l.to === side ? way * by : 0);
      }, at)) as [number, number];
      for (const l of ends[e]!) if (l.to % 2) lines.push(`<path class="${l.to === 1 ? 'bar-front' : 'nest-cut'}" d="M${n(at + way * lean(l))} 0V${n(tall)}"/>`);
      return [top, low] as const;
    }) as [readonly [number, number], readonly [number, number]];
    parts.push(`M${n(x[0][0])} 0L${n(x[1][0])} 0L${n(x[1][1])} ${n(tall)}L${n(x[0][1])} ${n(tall)}z`);
    const no = String(noAt(row));
    const size = Math.min(most, 0.8 * tall, (1.4 * (to - from)) / no.length);
    if (size > 0.45 * most) out.push(`<text x="${n((from + to) / 2)}" y="${n(tall / 2 + 0.36 * size)}" font-size="${n(size)}">${no}</text>`);
  });
  return `<svg viewBox="0 0 ${n(view)} ${n(tall)}" aria-hidden="true"><rect class="nest-board${scrap ? ' nest-scrap' : ''}" width="${n(long)}" height="${n(tall)}"/><path class="nest-part" d="${parts.join('')}"/>${lines.join('')}${out.join('')}</svg>`;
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
  private lots: { lots: BarLot[]; stock: number; from: number[]; own: { group: BarGroup; from: number[] }[]; kerf: number; rows: PlateRow[]; picks: ReturnType<RecutView['picks']>; asked: boolean } | null = null;
  /** 581차: 가진 토막을 적는 묶음(모든 각재의)과, 묶음마다 적은 토막. 582차: 묶음마다 적은 원재 길이. 목록을 다시 읽어도 같은 단면과 재질의 것은 남는다 */
  private groups: (BarGroup & { key: string })[] = [];
  private readonly scraps = new Map<string, ScrapBox[]>();
  private readonly own = new Map<string, string>();
  private ownOpen = false;
  private ownShown = GROUPS;
  private scrapsOpen = false;
  private scrapsShown = GROUPS;
  private shown = STOCKS;
  private said: Mixed | null = null;
  private body: HTMLElement | null = null;
  private g: SVGGElement | null = null;

  constructor(
    private readonly host: { overlay(): Overlay | null; show(): void; track(format: 'csv'): void; /** 594차: 부품 번호를 적은 종이를 인쇄했다 */ out?(): void },
    private readonly d: SkpDoc,
    private readonly recut?: Pick<RecutView, 'picks' | 'notice'>,
  ) {
    this.unit = ['in', 'ft', 'yd'].includes(plainUnit(d.units).name) ? 'in' : 'mm';
  }

  set(list: PlateList | null): void {
    this.clear();
    this.list = list;
    this.lots = this.said = null;
    this.shown = STOCKS;
    this.groups = barGroups(list?.rows ?? []).map((g) => ({ ...g, key: JSON.stringify([g.size.map((v) => v.toFixed(1)), g.mats]) }));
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
  private start(form: HTMLElement): void {
    const v = this.values();
    const from = stockLengths(v.length, this.unit, this.comma());
    if (typeof from === 'string') return this.refuse(form, 'length', from);
    const kerf = nestLength('kerf', v.kerf, this.unit, this.comma());
    if (kerf === null) return this.refuse(form, 'kerf', '0이거나 0보다 큰 길이를 넣으세요.');
    /** 줄마다 그 묶음에 살 수 있는 길이와 적은 토막 */
    const own = new Map<number, { from: number[]; list: Scrap[] }>();
    const apart: { group: BarGroup; from: number[] }[] = [];
    /** 접혀 있거나 아직 펴지 않은 묶음의 칸이면 편다 */
    const refuse = (g: number, what: 'own' | 'scraps', field: string, why: string): void => {
      this[`${what}Open`] = true;
      if (g >= this[`${what}Shown`]) {
        this[`${what}Shown`] = g + 1;
        this.host.show();
        form = this.body!.querySelector('form')!;
      }
      form.querySelector<HTMLDetailsElement>(`.nest-${what}`)!.open = true;
      this.refuse(form, field, why);
    };
    for (const [g, group] of this.groups.entries()) {
      const { key, rows: of } = group;
      const text = this.own.get(key) ?? '';
      const lengths: number[] | string = text.trim() ? stockLengths(text, this.unit, this.comma()) : from;
      if (typeof lengths === 'string') return refuse(g, 'own', `own-${g}`, lengths);
      if (lengths !== from) apart.push({ group, from: lengths });
      const box = { from: lengths, list: [] as Scrap[] };
      for (const [i, b] of (this.scraps.get(key) ?? []).entries()) {
        if (blank(b)) continue;
        const long = nestLength('length', b.length, this.unit, this.comma());
        const count = b.count.trim();
        const wrong = long == null ? 'length' : !/^\d+$/.test(count) || !Number(count) ? 'count' : null;
        if (wrong) return refuse(g, 'scraps', `scrap-${wrong}-${g}-${i}`, wrong === 'length' ? NO_LENGTH : '1 이상의 정수를 넣으세요.');
        box.list.push({ long: long!, n: Number(count) });
      }
      for (const row of of) own.set(row, box);
    }
    const { rows } = this.list!;
    for (const { key } of this.groups) v.lots.set(lotMark(key), this.own.get(key) ?? '');
    saveBars(safeStorage(), this.unit, this.comma(), v, this.read);
    const picks = this.recut?.picks() ?? null;
    const asked = [...own.values()].some((x) => x.list.length);
    // 고른 부품만 셀 때 묶음이 갈라져도 토막은 한 번만 준다
    const hand = (list: readonly number[]): Scrap[] => own.get(list[0]!)!.list.splice(0);
    // 모든 묶음이 같은 길이 하나로 자르면 전과 같은 답이다
    const all = lengthsOf([...own.values()].flatMap((x) => x.from));
    const one = all.length < 2;
    this.lots = {
      lots: barLots(rows, one ? all[0]! : ([row]) => own.get(row!)!.from, kerf, (i) => (picks ? (picks.get(i)?.length ?? 0) : rows[i]!.count), hand),
      stock: all[all.length - 1]!, from: one ? all : from, own: one ? [] : apart, kerf, rows, picks, asked,
    };
    this.shown = STOCKS;
    this.said = null;
    this.host.show();
    this.body?.querySelector<HTMLElement>('.bar-go')?.focus({ preventScroll: true });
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
    // 고른 부품이 바뀌었으면 앞 셈은 맞지 않는다
    if (this.lots && !this.now()) this.lots = this.said = null;
    const v = this.values();
    const form = h('form', { class: 'nest-form bar-form', novalidate: true });
    const error = h('p', { class: 'nest-error', id: 'bar-error', role: 'alert', hidden: true });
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
    form.append(h('div', { class: 'nest-fields' }, field('length', `원재 길이(${unit})`), field('kerf', `톱날 폭(${unit})`)), ...(this.groups.length > 1 ? [this.ownForm(cell)] : []), this.scrapForm(cell), error, h('div', { class: 'file-acts' }, h('button', { class: 'mini-btn bar-go', type: 'submit' }, '원재 셈하기')));
    form.addEventListener('submit', (e) => {
      e.preventDefault();
      this.start(form);
    });
    const made = this.lots;
    const status = h('p', { class: 'cmp-status bar-sum', role: 'status' });
    if (made) {
      const [n, parts] = [made.lots.reduce((s, x) => s + x.count, 0), made.lots.reduce((s, x) => s + x.parts, 0)];
      const used = made.lots.reduce((s, x) => s + (x.scraps?.used ?? 0), 0);
      status.textContent = used ? (n ? `남은 토막 ${fmtCount(used)}개와 새 원재 ${fmtCount(n)}개에서 각재 ${fmtCount(parts)}개` : `남은 토막 ${fmtCount(used)}개에서 각재 ${fmtCount(parts)}개`) : n ? `원재 ${fmtCount(n)}개에서 각재 ${fmtCount(parts)}개` : '이 원재에서 자를 수 있는 각재가 없습니다.';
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
      const n = groups.reduce((s, { key }) => s + (this.scraps.get(key) ?? []).filter((b) => !blank(b)).length, 0);
      head.textContent = n ? `남은 토막부터 쓰기 · ${fmtCount(n)}갈래` : '남은 토막부터 쓰기';
    };
    count();
    const el = h('details', { class: 'nest-scraps', open: this.scrapsOpen }, head, hint('가진 토막의 길이와 개수를 적으면 그 토막부터 자르고 모자라는 만큼만 새 원재를 셉니다. 토막은 자르면 없어지므로 기억하지 않고 이 파일을 열어 둔 동안만 씁니다.'));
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
      return [rows, plus];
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
        save(barsCsv(lots, rows, this.d.units, document.documentElement.lang, stock), name);
        this.said = [F(name)];
        this.say();
        this.host.track('csv');
      });
      const print = h('button', { class: 'mini-btn bar-print', type: 'button' }, '자르기 인쇄');
      print.addEventListener('click', () => {
        printPages(this.sheet(made));
        this.host.out?.();
      });
      out.append(this.sums(made), ...this.notes(made).map((s) => hint(s)), h('div', { class: 'file-acts' }, csv, print), h('div', { class: 'nest-said', role: 'status', ...skip }, ...this.told()));
    } else if (made.asked) out.append(...this.notes(made).map((s) => hint(s)));
    const over = lots.flatMap((lot) => lot.over);
    if (over.length) out.append(...this.overs(made));
    for (const [title, list] of this.fixes(made)) out.append(h('h4', { class: 'nest-head' }, title), list);
    if (!all.length) return out;
    const ul = h('ul', { class: 'nest-sheets bar-stocks' });
    const add = (k: number): HTMLElement => {
      const { lot, stock: x, from, to } = all[k]!;
      const s = seen(lot, x);
      const li = h(
        'li',
        {},
        h('h4', { class: 'nest-head', ...skip }, ...mixNodes(this.stockName(all[k]!))),
        h('div', { role: 'img', 'aria-label': x.scrap === undefined ? `${range(from, to)}번 원재의 배치도` : `${range(from, to)}번 원재(남은 토막)의 배치도`, html: this.drawn(made, x, s?.cuts) }),
        h('p', { class: 'nest-parts', ...skip }, ...mixNodes(this.stockParts(made, x))),
        s ? h('details', { class: 'bar-order' }, h('summary', {}, '자르는 차례와 자리'), this.steps(made, lot, s)) : null,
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
    const line = (x: BarLot): Mixed => {
      const kept = x.stocks.reduce((s, y) => s + (y.left >= this.worth ? y.times : 0), 0);
      const rest = x.scraps?.rest.reduce((s, y) => s + y.n, 0) ?? 0;
      return joinMixed([
        this.what(x),
        ...(x.scraps ? [...(x.scraps.used ? [[`남은 토막 ${fmtCount(x.scraps.used)}개`]] : []), ...(x.count ? [[`새 원재 ${fmtCount(x.count)}개`]] : [])] : [[`원재 ${fmtCount(x.count)}개`]]),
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
  private notes({ lots, asked }: NonNullable<BarView['lots']>): string[] {
    const used = lots.some((x) => x.scraps?.used);
    const lean = lots.some((x) => x.stocks.some((s) => s.order));
    const [one, more] = [lots.filter((x) => !many(x)), lots.filter((x) => many(x) && x.count)];
    return [
      ...(more.length ? ['값은 셈하지 않고 사는 길이의 합을 가장 먼저 줄입니다. 합이 같으면 원재의 수를, 그다음 원재에서 쓰는 길이를 줄이고, 그래도 같으면 남는 것이 한 원재에 길게 모이게 합니다.'] : []),
      ...(more.some((x) => !x.sure) ? ['어림한 배치는 다르게 자르면 사는 길이의 합이 더 짧을 수도 있습니다.'] : []),
      ...(more.some((x) => x.sure && !x.buy!.all) ? ['각재가 많은 단면은 사는 길이의 합 다음의 것을 어림해 고릅니다.'] : []),
      ...(one.some((x) => !x.sure) ? ['어림한 배치는 다르게 자르면 원재가 더 적게 들 수도 있습니다.'] : []),
      ...(used
        ? [
            ...(one.some((x) => x.scraps?.used) ? ['새 원재의 수를 가장 먼저 줄이고, 그다음 새 원재에서 쓰는 길이를, 그다음 쓰는 토막의 수를 줄입니다. 새 원재를 길게 남겨야 다음에 쓰기 좋기 때문입니다.'] : []),
            ...(lots.some((x) => x.scraps && !x.scraps.all) ? ['각재가 많으면 토막에 넣을 것을 어림해 고르므로, 다르게 자르면 새 원재를 더 길게 남길 수도 있습니다.'] : []),
          ]
        : asked
          ? ['적은 토막은 쓰지 않았습니다. 토막에 드는 각재가 없습니다.']
          : []),
      ...(asked && lots.some((x) => x.stocks.some((s) => s.left >= this.worth)) ? [`다시 쓸 만한 것은 남는 길이가 ${OFFCUT[this.unit][1]} ${this.unit} 이상인 것입니다.`] : []),
      ...(lean ? ['비스듬한 톱질은 톱날이 길이로 더 넓게 지나가므로(45°에서 약 1.4배) 그만큼 더 뺍니다. 비스듬한 끝에서 잰 남는 길이는 짧은 쪽의 길이입니다.', '배치도의 비스듬한 끝은 알아보기 쉽게 실제보다 더 기울여 그립니다. 앞쪽이 짧은 끝은 실선, 뒤쪽이 짧은 끝은 점선입니다. 위쪽, 아래쪽, 앞쪽, 뒤쪽은 배치도에서 본 쪽이고, 부품 목록의 면 이름이 아닙니다.'] : []),
    ];
  }
  private part(rows: PlateRow[], row: number, k: number): Mixed {
    return [put(mix`${noOf(rows, row)}. ${title(rows[row]!)}`), ` × ${fmtCount(k)}`];
  }
  private overs({ lots, rows }: NonNullable<BarView['lots']>): HTMLElement[] {
    const over = lots.flatMap((lot) => lot.over);
    return [h('h4', { class: 'nest-head' }, `원재보다 긴 각재 ${fmtCount(over.reduce((s, x) => s + x.n, 0))}개`), hint('더 긴 원재를 쓰거나 이어 붙여야 합니다.'), h('ul', { class: 'nest-left', 'data-i18n-skip': '' }, ...over.map(({ row, n: k }) => h('li', {}, ...mixNodes(joinMixed([this.part(rows, row, k), [`길이 ${this.len(rows[row]!.size[0])} ${plainUnit(this.d.units).name}`]])))))];
  }
  /** 뒤집거나 돌려 놓지 않은 각재: 맞대지 않은 것과, 같은 부재끼리는 놓인 그대로 맞댄 것(583차) */
  private fixes({ lots, rows }: NonNullable<BarView['lots']>): (readonly [title: string, list: HTMLElement])[] {
    const stocks = lots.flatMap((x) => x.stocks);
    const list = [...new Set(stocks.flatMap((s) => s.cuts.map((c) => c.row)))].filter((row) => rows[row]!.miters?.fixed).sort((a, b) => a - b);
    const met = new Set(stocks.flatMap(({ order = [] }) => order.flatMap(({ row }, i) => (i && order[i - 1]!.row === row && inLine(rows[row]!.miters!) ? [row] : []))));
    return ([['맞대지 않고 가장 긴 데의 길이로 센 각재', list.filter((row) => !met.has(row))], ['뒤집지 않고 같은 부재끼리만 맞댄 각재', list.filter((row) => met.has(row))]] as const).flatMap(([title0, l]) =>
      l.length ? [[title0, h('ul', { class: 'nest-left bar-fixed', 'data-i18n-skip': '' }, ...l.map((row) => h('li', {}, ...mixNodes(joinMixed([[put(mix`${noOf(rows, row)}. ${title(rows[row]!)}`)], [FIXED[rows[row]!.miters!.fixed!]]])))))] as const] : [],
    );
  }
  private stockName({ lot, stock: x, from, to }: ReturnType<typeof numbered>[number]): Mixed {
    const s = seen(lot, x);
    const unit = plainUnit(this.d.units).name;
    return joinMixed([
      [x.scrap === undefined ? `${range(from, to)}번 원재` : `${range(from, to)}번 원재(남은 토막)`],
      this.what(lot),
      ...((x.scrap ?? x.long) === undefined ? [] : [[`길이 ${this.len((x.scrap ?? x.long)!)} ${unit}`]]),
      ...(x.times > 1 ? [[`${fmtCount(x.times)}개를 똑같이`]] : []),
      ...(s && lot.size[0] - lot.size[1] > 0.1 ? [[`배치도의 위아래는 단면의 ${this.len(s.high)} ${unit} 쪽`]] : []),
    ]);
  }
  private stockParts({ rows, asked }: NonNullable<BarView['lots']>, x: BarStock): Mixed {
    const kept = asked && x.left >= this.worth;
    return joinMixed([...x.cuts.map((c): Mixed => this.part(rows, c.row, c.n)), [put([kept ? `남는 길이 ${this.len(x.left)} ${plainUnit(this.d.units).name}(다시 쓸 만함)` : `남는 길이 ${this.len(x.left)} ${plainUnit(this.d.units).name}`])]], ', ');
  }
  private drawn({ rows, stock, kerf, lots }: NonNullable<BarView['lots']>, x: BarStock, cuts?: readonly BarCut[]): string {
    // 길이가 여럿이면 쓴 것 가운데 가장 긴 것에 맞춘다
    const longs = lots.flatMap((l) => l.stocks.map((s) => s.scrap ?? s.long ?? stock));
    const view = longs.reduce((m, v) => Math.max(m, v), lots.some((l) => l.buy) ? 0 : stock);
    const long = x.scrap ?? x.long ?? stock;
    const no = (row: number): number => noOf(rows, row);
    const [pieces, flat]: [Parameters<typeof sheetSvg>[0]['pieces'], BarCut[]] = [[], []];
    let at = 0;
    for (const { row, n } of cuts ? [] : x.cuts)
      for (let k = 0; k < n; k++) {
        const dx = rows[row]!.size[0];
        pieces.push({ row, x: at, y: 0, dx, dy: long / 16, turned: false });
        flat.push({ row, from: at, to: at + dx, ends: [[], []] });
        at += dx + kerf;
      }
    return !cuts && view === long && x.scrap === undefined ? sheetSvg({ pieces, cuts: [], area: 0, rest: [] }, long, long / 16, [], null, undefined, no) : barSvg(cuts ?? flat, long, view, x.scrap !== undefined, no);
  }
  private steps({ rows }: NonNullable<BarView['lots']>, lot: BarLot, { cuts, high }: NonNullable<ReturnType<typeof seen>>): HTMLElement {
    const [side, unit] = [sidesOf(lot, high), plainUnit(this.d.units).name];
    const left = (end: Lean[]): Mixed => mix`왼쪽 끝: ${put(cutSaid(end, side))}`;
    const right = (end: Lean[]): Mixed => mix`오른쪽 끝: ${put(cutSaid(end, side))}`;
    return h(
      'ol',
      // 부품 번호와 헷갈리지 않게 차례 번호는 적지 않는다(적은 차례가 놓는 차례다)
      { role: 'list', 'data-i18n-skip': '' },
      ...cuts.map((c) => h('li', {}, ...mixNodes(joinMixed([[put(mix`${noOf(rows, c.row)}. ${title(rows[c.row]!)}`)], [`${this.len(c.from)}~${this.len(c.to)} ${unit}`], ...(c.ends.some((e) => e.length) ? [left(c.ends[0]), right(c.ends[1])] : [['두 끝 직각']])])))),
    );
  }

  /** 591차: 지금 고른 부품으로 셈한 것(없거나 고른 부품이 바뀌었으면 null) */
  now(): NonNullable<BarView['lots']> | null {
    return this.lots && this.lots.picks === (this.recut?.picks() ?? null) ? this.lots : null;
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
          return h('li', {}, h('h4', {}, ...mixNodes(this.stockName(k))), h('div', { html: this.drawn(made, k.stock, s?.cuts) }), h('p', {}, ...mixNodes(this.stockParts(made, k.stock))), s ? this.steps(made, k.lot, s) : null);
        }),
      ),
    );
  }

  private told(): HTMLElement[] {
    return this.said ? [h('p', { class: 'hint' }, ...mixNodes(this.said))] : [];
  }
  private say(): void {
    this.body?.querySelector('.nest-said')?.replaceChildren(...this.told());
  }
}
