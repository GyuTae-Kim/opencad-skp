/**
 * 579차: 「판 부품」 탭의 「각재 자르기」 — 단면과 재질이 같은 각재끼리 묶어 같은 길이의 원재 몇 개가 드는지, 어느 원재에서 무엇을 자르는지(셈은 convert/lengths.ts). 줄을 누른 각재의 면 이름을 3D 보기에 적는 것도 여기 있다.
 *
 * - 원재 길이와 톱날 폭의 처음 값은 흔한 것으로 정해 둔 것이다(미터 모형 3600 · 4 mm, 피트·인치 모형 96 · 1/8 in). 단위를 붙여 칠 수 있다. 친 값은 이 창에서만 남는다
 * - 번호는 부품 목록 · DXF · CSV · 이름표와 같다. 앞 판과 견줘 고른 부품만(recut.ts) 쓰는 중이면 그 개수로 센다
 * - 두 끝을 비스듬히 자르는 각재도 가장 긴 데의 길이로 센다. 원재보다 긴 부재는 까닭과 함께 따로 적는다
 */
import { type BarLot, barLots, type BarStock } from '../convert/lengths';
import type { SkpDoc } from './doc';
import { h } from './dom';
import { fileText as F, isAppName, joinMixed, mix, nameText, type Mixed } from './filetext';
import { fmtCount, fmtNum } from './format';
import { mixNodes, mixText, uiText } from './i18n';
import { moreBtn } from './more';
import { NEST_FIRST, nestLength } from './neststore';
import { sheetSvg } from './nestview';
import { screenSegment, svgEl, type Overlay } from './overlay';
import { groupSection, hint } from './panel';
import { nameOf, num, save, table, text } from './partscsv';
import { FACES } from './platetext';
import type { PlateList, PlateRow } from './protocol';
import type { RecutView } from './recut';
import { plainUnit, usesDecimalComma, type UnitsDisplay } from './units';

type Field = 'length' | 'kerf';
const FIELDS: readonly Field[] = ['length', 'kerf'];
const FIRST: Readonly<Record<'mm' | 'in', Record<Field, string>>> = { mm: { length: '3600', kerf: NEST_FIRST.mm.kerf }, in: { length: NEST_FIRST.in.length, kerf: NEST_FIRST.in.kerf } };
/** 이 창에서 친 값 */
const typed: Partial<Record<'mm' | 'in', Record<Field, string>>> = {};
/** 처음으로(시험) */
export const resetBars = (): void => (['mm', 'in'] as const).forEach((u) => delete typed[u]);
/** 한 번에 그리는 배치의 수 */
const STOCKS = 20;
const KEY = 'bar-faces';

const title = (r: PlateRow): Mixed => (r.names.length > 1 ? mix`${nameText(r.names[0]!)} +${r.names.length - 1}` : [nameText(r.names[0]!)]);
const put = (m: Mixed): ReturnType<typeof F> => F(mixText(m));
/** 묶음마다 그 앞에 든 원재의 수(원재의 번호는 모든 묶음에 이어진다) */
const numbered = (lots: readonly BarLot[]): { lot: BarLot; stock: BarStock; from: number; to: number }[] => {
  let at = 0;
  return lots.flatMap((lot) => lot.stocks.map((stock) => ({ lot, stock, from: at + 1, to: (at += stock.times) })));
};
const range = (from: number, to: number): string => (from === to ? fmtCount(from) : `${fmtCount(from)}~${fmtCount(to)}`);

/** 원재마다 자를 것의 CSV: 같은 배치의 원재는 한 묶음이고, 부재마다 한 줄. 원재보다 긴 것은 끝에 원재 번호 없이 */
export function barsCsv(lots: readonly BarLot[], rows: readonly PlateRow[], u: UnitsDisplay, lang: string): string {
  const comma = usesDecimalComma(lang);
  const { per, name: unit } = plainUnit(u);
  const len = (mm: number): string => num(mm / per, Math.ceil(2 + Math.log10(per)), comma);
  const plain = (l: readonly string[]): string => text(l.map((s) => (isAppName(s) ? uiText(s) : s)).join(' / '));
  const line = (at: string, times: string, lot: BarLot, row: number, n: number, left: string, note: string): string[] => [text(at), times, String(row + 1), plain(rows[row]!.names), String(n), len(rows[row]!.size[0]), ...lot.size.map(len), left, text(unit), plain(lot.mats), text(note && uiText(note))];
  return table(
    ['원재', '원재 수', '번호', '이름', '원재 1개에서 자를 개수', '길이', '단면 폭', '단면 두께', '원재 1개에 남는 길이', '단위', '재질', '비고'],
    [
      ...numbered(lots).flatMap(({ lot, stock, from, to }) => stock.cuts.map(({ row, n }) => line(from === to ? String(from) : `${from}~${to}`, String(stock.times), lot, row, n, len(stock.left), ''))),
      ...lots.flatMap((lot) => lot.over.map(({ row, n }) => line('', '', lot, row, n, '', '원재보다 김'))),
    ],
    comma,
  );
}

export class BarView {
  private readonly unit: 'mm' | 'in';
  private list: PlateList | null = null;
  private lots: { lots: BarLot[]; stock: number; kerf: number; rows: PlateRow[]; picks: ReturnType<RecutView['picks']> } | null = null;
  private shown = STOCKS;
  private said: Mixed | null = null;
  private body: HTMLElement | null = null;
  private g: SVGGElement | null = null;

  constructor(
    private readonly host: { overlay(): Overlay | null; show(): void; track(format: 'csv'): void },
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
  private values(): Record<Field, string> {
    return (typed[this.unit] ??= { ...FIRST[this.unit] });
  }
  private start(form: HTMLElement): void {
    const v = this.values();
    const mm = FIELDS.map((f) => nestLength(f, v[f], this.unit, this.comma()));
    const bad = mm.indexOf(null);
    if (bad >= 0) {
      const input = form.querySelector<HTMLInputElement>(`[data-bar="${FIELDS[bad]}"]`)!;
      const error = form.querySelector<HTMLElement>('.nest-error')!;
      error.replaceChildren(FIELDS[bad] === 'length' ? '0보다 큰 길이를 넣으세요.' : '0이거나 0보다 큰 길이를 넣으세요.');
      error.hidden = false;
      input.setAttribute('aria-invalid', 'true');
      input.setAttribute('aria-describedby', error.id);
      input.focus();
      input.select();
      return;
    }
    const { rows } = this.list!;
    const picks = this.recut?.picks() ?? null;
    this.lots = { lots: barLots(rows, mm[0]!, mm[1]!, (i) => (picks ? (picks.get(i)?.length ?? 0) : rows[i]!.count)), stock: mm[0]!, kerf: mm[1]!, rows, picks };
    this.shown = STOCKS;
    this.said = null;
    this.host.show();
    this.body?.querySelector<HTMLElement>('.bar-go')?.focus({ preventScroll: true });
  }

  render(body: HTMLElement): void {
    const { list, unit } = this;
    if (!list) return;
    // 고른 부품이 바뀌었으면 앞 셈은 맞지 않는다
    if (this.lots && this.lots.picks !== (this.recut?.picks() ?? null)) this.lots = this.said = null;
    const v = this.values();
    const form = h('form', { class: 'nest-form bar-form', novalidate: true });
    const error = h('p', { class: 'nest-error', id: 'bar-error', role: 'alert', hidden: true });
    const cell = (f: Field, name: string): HTMLElement => {
      const input = h('input', { type: 'text', class: 'nest-input', 'data-bar': f, autocomplete: 'off', autocapitalize: 'off', autocorrect: 'off', spellcheck: 'false', enterkeyhint: 'go' });
      input.value = v[f];
      input.addEventListener('input', () => {
        v[f] = input.value;
        if (error.hidden) return;
        error.hidden = true;
        for (const x of form.querySelectorAll('[aria-invalid]')) ['aria-invalid', 'aria-describedby'].forEach((a) => x.removeAttribute(a));
      });
      return h('label', { class: 'nest-field' }, h('span', {}, name), input);
    };
    form.append(h('div', { class: 'nest-fields' }, cell('length', `원재 길이(${unit})`), cell('kerf', `톱날 폭(${unit})`)), error, h('div', { class: 'file-acts' }, h('button', { class: 'mini-btn bar-go', type: 'submit' }, '원재 셈하기')));
    form.addEventListener('submit', (e) => {
      e.preventDefault();
      this.start(form);
    });
    const made = this.lots;
    const status = h('p', { class: 'cmp-status bar-sum', role: 'status' });
    if (made) {
      const [n, parts] = [made.lots.reduce((s, x) => s + x.count, 0), made.lots.reduce((s, x) => s + x.parts, 0)];
      status.textContent = n ? `원재 ${fmtCount(n)}개에서 각재 ${fmtCount(parts)}개` : '이 원재에서 자를 수 있는 각재가 없습니다.';
    }
    this.body = h(
      'div',
      { class: 'nest bars' },
      hint('단면과 재질이 같은 각재끼리 한 원재에서 자릅니다. 두 끝을 비스듬히 자르는 각재도 가장 긴 데의 길이로 셉니다.'),
      hint('처음 값은 흔한 크기로 정해 둔 것입니다. 쓰는 원재와 톱에 맞게 고치세요.'),
      ...(this.recut?.notice() ?? []),
      form,
      status,
      made ? this.result(made) : null,
    );
    body.append(groupSection('각재 자르기', this.body));
  }

  private result({ lots, stock, kerf, rows }: NonNullable<BarView['lots']>): HTMLElement {
    const { per, name: unit } = plainUnit(this.d.units);
    const n = (mm: number): string => fmtNum(mm / per, 1 + Math.ceil(Math.log10(per)));
    const skip = { 'data-i18n-skip': '' };
    const out = h('div', { class: 'nest-out' });
    const what = (lot: BarLot): Mixed => joinMixed([[`단면 ${n(lot.size[0])} × ${n(lot.size[1])} ${unit}`], ...(lot.mats.length ? [mix`재질 ${joinMixed(lot.mats.map((x) => [nameText(x)]), ', ')}`] : [])]);
    const part = (row: number, k: number): Mixed => [put(mix`${row + 1}. ${title(rows[row]!)}`), ` × ${fmtCount(k)}`];
    const all = numbered(lots);
    if (all.length) {
      const csv = h('button', { class: 'mini-btn bar-csv', type: 'button' }, '자르기 CSV 받기');
      csv.addEventListener('click', () => {
        const name = nameOf(this.d.name, '-bars.csv');
        save(barsCsv(lots, rows, this.d.units, document.documentElement.lang), name);
        this.said = [F(name)];
        this.say();
        this.host.track('csv');
      });
      out.append(
        h('ul', { class: 'nest-lots', ...skip }, ...lots.filter((x) => x.count).map((x) => h('li', {}, ...mixNodes(joinMixed([what(x), [`원재 ${fmtCount(x.count)}개`], [`각재 ${fmtCount(x.parts)}개`], [x.sure ? '더 적은 원재로는 자를 수 없음' : '어림한 배치']]))))),
        ...(lots.some((x) => !x.sure) ? [hint('어림한 배치는 다르게 자르면 원재가 더 적게 들 수도 있습니다.')] : []),
        h('div', { class: 'file-acts' }, csv),
        h('div', { class: 'nest-said', role: 'status', ...skip }, ...this.told()),
      );
    }
    const over = lots.flatMap((lot) => lot.over);
    if (over.length) out.append(h('h4', { class: 'nest-head' }, `원재보다 긴 각재 ${fmtCount(over.reduce((s, x) => s + x.n, 0))}개`), hint('더 긴 원재를 쓰거나 이어 붙여야 합니다.'), h('ul', { class: 'nest-left', ...skip }, ...over.map(({ row, n: k }) => h('li', {}, ...mixNodes(joinMixed([part(row, k), [`길이 ${n(rows[row]!.size[0])} ${unit}`]]))))));
    if (!all.length) return out;
    const ul = h('ul', { class: 'nest-sheets bar-stocks' });
    const add = (k: number): HTMLElement => {
      const { lot, stock: x, from, to } = all[k]!;
      const tall = stock / 16;
      let at = 0;
      const pieces = x.cuts.flatMap(({ row, n: c }) =>
        Array.from({ length: c }, () => {
          const dx = rows[row]!.size[0];
          const p = { row, x: at, y: 0, dx, dy: tall, turned: false };
          at += dx + kerf;
          return p;
        }),
      );
      const li = h(
        'li',
        {},
        h('h4', { class: 'nest-head', ...skip }, ...mixNodes(joinMixed([[`${range(from, to)}번 원재`], what(lot), ...(x.times > 1 ? [[`${fmtCount(x.times)}개를 똑같이`]] : [])]))),
        h('div', { role: 'img', 'aria-label': `${range(from, to)}번 원재의 배치도`, html: sheetSvg({ pieces, cuts: [], area: 0, rest: [] }, stock, tall) }),
        h('p', { class: 'nest-parts', ...skip }, ...mixNodes(joinMixed([...x.cuts.map((c): Mixed => part(c.row, c.n)), [put([`남는 길이 ${n(x.left)} ${unit}`])]], ', '))),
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
  private told(): HTMLElement[] {
    return this.said ? [h('p', { class: 'hint' }, ...mixNodes(this.said))] : [];
  }
  private say(): void {
    this.body?.querySelector('.nest-said')?.replaceChildren(...this.told());
  }
}
