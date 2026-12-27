/**
 * 586차: 「판 부품」 탭의 「가공 합계」 — 목록의 구멍과 홈을 규격마다 모두 더해 개수와 길이로 보이고 CSV로 낸다(셈은 worksum.ts). 단추를 누를 때만 셈한다.
 *
 * - 더하는 부품은 목록에 있는 것(화면에 보이는 것이나 고른 것)이고, 앞 판과 견줘 고른 부품만 쓰는 중이면(recut.ts) 그 개수로 더한다
 * - 합계에 들지 않은 것이 있으면 맨 위에 적는다
 * - 테이프의 두께나 엣지로 고른 재질이 바뀌면 탭이 다시 그린다(platesview.ts)
 * - 587차: 줄을 누르면 그 줄에 든 부품을 3D 보기에서 모두 강조하고 다시 누르면 푼다. 합계에 들지 않은 것의 줄도 같다. 고른 부품만 쓰는 중이면 그 부품만 강조한다.
 *   강조하는 동안 그 줄이 없어지거나 든 부품이 달라지면(테이프의 두께를 바꾼 것 등) 강조도 푼다(stale)
 */
import { h } from './dom';
import type { SkpDoc } from './doc';
import type { EdgeView } from './edgeview';
import { fileText as F, joinMixed, type Mixed } from './filetext';
import { fmtCount, fmtNum } from './format';
import { mixNodes } from './i18n';
import { moreBtn } from './more';
import { groupSection, hint } from './panel';
import { nameOf, save } from './partscsv';
import type { PlateBit, PlateList } from './protocol';
import type { RecutView } from './recut';
import { plainUnit } from './units';
import { inked } from './platetext';
import { allNumbers, rowNumbers, sumsCsv, type WorkGroup, type WorkSums, workSums } from './worksum';

/** 갈래마다 한 번에 그리는 줄의 수와, 한 줄에 적는 부품 번호의 묶음 수(CSV에는 모두 적는다) */
const [LINES, NUMBERS] = [50, 12];
const SKIP = { 'data-i18n-skip': '' };
/** 강조할 것: 통째로 부품인 노드와, 노드의 일부인 부품 */
export interface Lit {
  nodes: number[];
  bits?: PlateBit[];
}
/** 줄 하나에 든 것: 부품 줄과, 부품이 아닌 것의 줄 */
type Held = Pick<WorkSums['missing'][number], 'rows' | 'others'>;

const added = (sums: WorkSums): string => `부품 ${fmtCount(sums.kinds)}종 ${fmtCount(sums.parts)}개의 가공을 더했습니다.`;

export class WorksView {
  private list: PlateList | null = null;
  private said: Mixed | null = null;
  /** 갈래마다 지금까지 그린 줄의 수 */
  private shown = new Map<string, number>();
  private body: HTMLElement | null = null;
  /** 누른 줄의 열쇠와 그때 강조한 것 */
  private at: string | null = null;
  private lit: Lit = { nodes: [] };

  constructor(
    /** light: 그것들을 3D 보기에서 강조한다(null이면 푼다) */
    private readonly host: { track(format: 'csv'): void; light(x: Lit | null): void; /** 613차: 철물 구멍의 묶음(setsview.ts). count: 줄마다 더할 부품의 수 */ sets?(count: (row: number) => number): WorkGroup | null },
    private readonly d: Pick<SkpDoc, 'units' | 'name'>,
    private readonly edges: EdgeView,
    private readonly recut: RecutView,
  ) {}

  set(list: PlateList | null): void {
    this.clear();
    this.list = list;
    this.said = null;
    this.shown.clear();
  }

  /** 강조하는 중인 것(없으면 null) */
  now(): Lit | null {
    return this.at === null ? null : this.lit;
  }
  /** 누른 줄의 표시를 지운다(3D 보기의 강조는 부르는 쪽이 푼다) */
  clear(): void {
    this.at = null;
    this.mark();
  }
  private mark(): void {
    for (const b of this.body?.querySelectorAll<HTMLElement>('.sum-row') ?? []) b.setAttribute('aria-pressed', String(b.dataset.sum === this.at));
  }
  private sums(list: PlateList): WorkSums {
    const picks = this.recut.picks();
    const sums = workSums(this.edges.seen(list), this.edges, picks);
    const sets = this.host.sets?.((row) => (picks ? (picks.get(row)?.length ?? 0) : list.rows[row]!.count));
    return sets ? { ...sums, groups: [...sums.groups, sets] } : sums;
  }
  /** 줄에 든 부품들. 고른 부품만 쓰는 중이면 그것만 */
  private held({ rows, others = [] }: Held): Lit {
    const { list } = this;
    const picks = this.recut.picks();
    const nodes: number[] = [], bits: PlateBit[] = [];
    const add = (r: Pick<PlateList['rows'][number], 'nodes' | 'bits'>, l: Iterable<number>): void => {
      for (const k of l) if (k < r.nodes.length) nodes.push(r.nodes[k]!);
      else bits.push(r.bits![k - r.nodes.length]!);
    };
    const all = (r: Pick<PlateList['rows'][number], 'nodes' | 'bits'>): Iterable<number> => Array(r.nodes.length + (r.bits?.length ?? 0)).keys();
    for (const k of rows) add(list!.rows[k]!, picks?.get(k) ?? all(list!.rows[k]!));
    for (const k of others) add(list!.other[k]!, all(list!.other[k]!));
    return bits.length ? { nodes, bits } : { nodes };
  }
  /** 강조하는 동안 그 줄이 없어졌거나 든 부품이 달라졌나 */
  stale(): boolean {
    const { list, at, lit } = this;
    if (at === null || !list) return false;
    const { groups, missing } = this.sums(list);
    const x: Held | undefined = missing.find((m) => m.why === at) ?? groups.flatMap((g) => g.lines).find((l) => l.key === at);
    const now = x && this.held(x);
    const same = <X,>(a: readonly X[] = [], b: readonly X[] = []): boolean => a.length === b.length && a.every((v, k) => v === b[k]);
    return !now || !same(now.nodes, lit.nodes) || !same(now.bits, lit.bits);
  }

  render(body: HTMLElement): void {
    const { list, d } = this;
    if (!list) return;
    const sums = this.sums(list);
    const { n, unit } = this.nums();
    const csv = h('button', { class: 'mini-btn sums-csv', type: 'button' }, '가공 합계 CSV 받기');
    csv.addEventListener('click', () => {
      const name = nameOf(d.name, '-machining.csv');
      save(sumsCsv(sums, d.units, document.documentElement.lang), name);
      this.said = [F(name)];
      this.say();
      this.host.track('csv');
    });
    const line = (key: string, held: Held, what: Mixed, more: Mixed, count: string): { li: HTMLElement; b: HTMLElement } => {
      const b = h('button', { class: 'cmp-row sum-row', type: 'button', 'data-sum': key, 'aria-pressed': String(this.at === key) }, h('span', { class: 'cmp-name', ...SKIP }, ...mixNodes(what)), h('span', { class: 'count' }, count), more.length ? h('small', SKIP, ...mixNodes(more)) : null);
      b.addEventListener('click', () => {
        this.at = this.at === key ? null : key;
        if (this.at) this.lit = this.held(held);
        this.mark();
        this.host.light(this.now());
      });
      return { li: h('li', {}, b), b };
    };
    const group = ({ title, lines }: WorkGroup): HTMLElement[] => {
      const ul = h('ul', { class: 'sums-list' });
      const add = (k: number): HTMLElement => {
        const x = lines[k]!;
        const { li, b } = line(x.key, x, x.say(n, unit), joinMixed([...(x.len === undefined ? [] : [[`길이의 합 ${n(x.len)} ${unit}`]]), rowNumbers(x.rows, NUMBERS, sums.nos)]), `${fmtCount(x.count)}개`);
        ul.append(li);
        return b;
      };
      const to = Math.min(this.shown.get(title) ?? LINES, lines.length);
      for (let k = 0; k < to; k++) add(k);
      const more = moreBtn(lines.length, to, LINES, (from, end) => {
        this.shown.set(title, end);
        const first = add(from);
        for (let k = from + 1; k < end; k++) add(k);
        return first;
      });
      return [h('h4', { class: 'nest-head' }, title), ul, ...(more ? [more] : [])];
    };
    this.body = h(
      'div',
      { class: 'nest sums cmp-list' },
      ...this.recut.notice(),
      h('p', { class: 'cmp-status', role: 'status' }, added(sums)),
      hint('줄을 누르면 그 줄에 든 부품을 3D 보기에서 모두 강조합니다. 다시 누르면 강조를 풉니다.'),
      ...(sums.missing.length
        ? [h('h4', { class: 'nest-head' }, '합계에 들지 않았거나 따로 볼 것'), h('ul', { class: 'sums-list sums-missing' }, ...sums.missing.map((x) => line(x.why, x, [x.why], x.rows.length ? rowNumbers(x.rows, NUMBERS, sums.nos) : [], x.works ? `${fmtCount(x.count)}개` : `부품 ${fmtCount(x.count)}개`).li))]
        : []),
      ...sums.groups.flatMap(group),
      ...this.hints(list, sums),
      h('div', { class: 'file-acts' }, csv),
      h('div', { class: 'nest-said', role: 'status', ...SKIP }),
    );
    this.say();
    body.append(groupSection('가공 합계', this.body));
  }
  /** 길이를 적는 꼴과 단위 */
  private nums(): { n: (mm: number) => string; unit: string } {
    const { per, name: unit } = plainUnit(this.d.units);
    return { n: (mm) => fmtNum(mm / per, 1 + Math.ceil(Math.log10(per))), unit };
  }
  /** 어떻게 더했는지(화면과 인쇄가 같은 글) */
  private hints(list: PlateList, sums: WorkSums): HTMLElement[] {
    const { edges } = this;
    const has = (...titles: string[]): boolean => sums.groups.some((g) => titles.includes(g.title));
    return [
      hint('부품의 개수를 곱해 더한 것입니다. 지름, 폭, 깊이가 0.1 mm보다 적게 다른 것은 같은 규격으로 세고 가장 많은 값을 적습니다. 가공하는 시간은 「공정 시간과 납기」에서 셈합니다. 값은 「재료비 셈」에서 넣습니다.'),
      has('넓은 면의 홈', '옆면 홈', '각재의 홈', '넓은 면의 네모 자리', '옆면의 네모 자리', '각재의 네모 자리') ? hint('길이가 폭의 3배 이상이거나 두 끝이 모두 트였거나 끝이 둥근 것은 홈으로 보고 길이를 더합니다. 그 밖의 네모난 것은 네모 자리로 크기마다 셉니다.') : null,
      list.rows.some((r) => r.mills?.some((x) => x.runs)) ? hint('같은 깊이로 서로 이어진 네모난 홈은 저마다 하나로 세고 입구의 중심선에서 길이를 잽니다. 다른 홈에서 멈춘 끝은 두 중심선이 만나는 점까지입니다.') : null,
      has('윤곽을 도는 길이') ? hint('윤곽을 도는 길이는 부품마다 자르는 선의 길이입니다. 날의 지름과 들어가고 나오는 길은 넣지 않았습니다. 둥근 관통 구멍은 구멍의 개수에도 세었으니 드릴로 뚫으면 그 둘레는 빼세요.') : null,
      edges.cutting ? hint('테이프의 두께를 넣은 부품은 재단한 판의 크기로 더했습니다. 엣지의 길이는 마감 크기로 잰 것입니다.') : null,
      list.rows.some((r) => r.rims) && !has('엣지') ? hint('엣지의 길이는 「옆면 재질과 엣지」에서 엣지로 고른 재질만 더합니다.') : null,
    ].flatMap((x) => x ?? []);
  }

  /** 591차: 작업 묶음에 넣을 쪽. 줄과 부품 번호를 줄이지 않는다 */
  pack(): HTMLElement {
    const list = this.list!;
    const sums = this.sums(list);
    const { n, unit } = this.nums();
    const cells = (...l: (string | (string | Node)[])[]): HTMLElement => h('tr', {}, ...l.map((x) => h('td', SKIP, ...(typeof x === 'string' ? [x] : x))));
    const table = (heads: string[], rows: HTMLElement[]): HTMLElement => h('table', {}, h('thead', {}, h('tr', {}, ...heads.map((x) => h('th', {}, x)))), h('tbody', {}, ...rows));
    return inked(h(
      'div',
      { class: 'print-list print-sums' },
      h('h1', {}, '가공 합계'),
      h('p', {}, added(sums)),
      ...(sums.missing.length ? [h('h4', {}, '합계에 들지 않았거나 따로 볼 것'), table(['까닭', '개수', '부품 번호'], sums.missing.map((x) => cells(mixNodes([x.why]), mixNodes([x.works ? `${fmtCount(x.count)}개` : `부품 ${fmtCount(x.count)}개`]), allNumbers(x.rows, sums.nos))))] : []),
      ...sums.groups.flatMap(({ title, lines }) => [
        h('h4', {}, title),
        table(['규격', '개수', '길이의 합', '부품 번호'], lines.map((x) => cells(mixNodes(x.say(n, unit)), mixNodes([`${fmtCount(x.count)}개`]), x.len === undefined ? '' : `${n(x.len)} ${unit}`, allNumbers(x.rows, sums.nos)))),
      ]),
      ...this.hints(list, sums),
    ));
  }

  private say(): void {
    this.body?.querySelector('.nest-said')?.replaceChildren(...(this.said ? [h('p', { class: 'hint' }, ...mixNodes(this.said))] : []));
  }
}
