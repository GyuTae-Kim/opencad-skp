/**
 * 586차: 「판 부품」 탭의 「가공 합계」 — 목록의 구멍과 홈을 규격마다 모두 더해 개수와 길이로 보이고 CSV로 낸다(셈은 worksum.ts). 단추를 누를 때만 셈한다.
 *
 * - 더하는 부품은 목록에 있는 것(화면에 보이는 것이나 고른 것)이고, 앞 판과 견줘 고른 부품만 쓰는 중이면(recut.ts) 그 개수로 더한다
 * - 합계에 들지 않은 것이 있으면 맨 위에 적는다
 * - 테이프의 두께나 엣지로 고른 재질이 바뀌면 탭이 다시 그린다(platesview.ts)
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
import type { PlateList } from './protocol';
import type { RecutView } from './recut';
import { plainUnit } from './units';
import { rowNumbers, sumsCsv, type WorkGroup, workSums } from './worksum';

/** 갈래마다 한 번에 그리는 줄의 수와, 한 줄에 적는 부품 번호의 묶음 수(CSV에는 모두 적는다) */
const [LINES, NUMBERS] = [50, 12];
const SKIP = { 'data-i18n-skip': '' };

export class WorksView {
  private list: PlateList | null = null;
  private said: Mixed | null = null;
  /** 갈래마다 지금까지 그린 줄의 수 */
  private shown = new Map<string, number>();
  private body: HTMLElement | null = null;

  constructor(
    private readonly host: { track(format: 'csv'): void },
    private readonly d: Pick<SkpDoc, 'units' | 'name'>,
    private readonly edges: EdgeView,
    private readonly recut: RecutView,
  ) {}

  set(list: PlateList | null): void {
    this.list = list;
    this.said = null;
    this.shown.clear();
  }

  render(body: HTMLElement): void {
    const { list, d, edges } = this;
    if (!list) return;
    const sums = workSums(edges.seen(list), edges, this.recut.picks());
    const { per, name: unit } = plainUnit(d.units);
    const n = (mm: number): string => fmtNum(mm / per, 1 + Math.ceil(Math.log10(per)));
    const csv = h('button', { class: 'mini-btn sums-csv', type: 'button' }, '가공 합계 CSV 받기');
    csv.addEventListener('click', () => {
      const name = nameOf(d.name, '-machining.csv');
      save(sumsCsv(sums, d.units, document.documentElement.lang), name);
      this.said = [F(name)];
      this.say();
      this.host.track('csv');
    });
    const line = (what: Mixed, more: Mixed, count: string): HTMLElement => h('li', { class: 'prow opt edge-row' }, h('span', { class: 'name', ...SKIP }, ...mixNodes(what), more.length ? h('small', {}, ...mixNodes(more)) : null), h('span', { class: 'count' }, count));
    const group = ({ title, lines }: WorkGroup): HTMLElement[] => {
      const ul = h('ul', { class: 'sums-list' });
      const add = (k: number): HTMLElement => {
        const x = lines[k]!;
        const el = line(x.say(n, unit), joinMixed([...(x.len === undefined ? [] : [[`길이의 합 ${n(x.len)} ${unit}`]]), rowNumbers(x.rows, NUMBERS)]), `${fmtCount(x.count)}개`);
        ul.append(el);
        return el;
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
    const has = (...titles: string[]): boolean => sums.groups.some((g) => titles.includes(g.title));
    this.body = h(
      'div',
      { class: 'nest sums cmp-list' },
      ...this.recut.notice(),
      h('p', { class: 'cmp-status', role: 'status' }, `부품 ${fmtCount(sums.kinds)}종 ${fmtCount(sums.parts)}개의 가공을 더했습니다.`),
      ...(sums.missing.length
        ? [h('h4', { class: 'nest-head' }, '합계에 들지 않았거나 따로 볼 것'), h('ul', { class: 'sums-list sums-missing' }, ...sums.missing.map((x) => line([x.why], x.rows.length ? rowNumbers(x.rows, NUMBERS) : [], x.works ? `${fmtCount(x.count)}개` : `부품 ${fmtCount(x.count)}개`)))]
        : []),
      ...sums.groups.flatMap(group),
      hint('부품의 개수를 곱해 더한 것입니다. 지름, 폭, 깊이가 0.1 mm보다 적게 다른 것은 같은 규격으로 세고 가장 많은 값을 적습니다. 가공하는 시간과 값은 셈하지 않습니다.'),
      has('넓은 면의 홈', '옆면 홈', '각재의 홈', '넓은 면의 네모 자리', '옆면의 네모 자리', '각재의 네모 자리') ? hint('길이가 폭의 3배 이상이거나 두 끝이 모두 트였거나 끝이 둥근 것은 홈으로 보고 길이를 더합니다. 그 밖의 네모난 것은 네모 자리로 크기마다 셉니다.') : null,
      list.rows.some((r) => r.mills?.some((x) => x.runs)) ? hint('같은 깊이로 서로 이어진 네모난 홈은 저마다 하나로 세고 입구의 중심선에서 길이를 잽니다. 다른 홈에서 멈춘 끝은 두 중심선이 만나는 점까지입니다.') : null,
      has('윤곽을 도는 길이') ? hint('윤곽을 도는 길이는 부품마다 자르는 선의 길이입니다. 날의 지름과 들어가고 나오는 길은 넣지 않았습니다. 둥근 관통 구멍은 구멍의 개수에도 세었으니 드릴로 뚫으면 그 둘레는 빼세요.') : null,
      edges.cutting ? hint('테이프의 두께를 넣은 부품은 재단한 판의 크기로 더했습니다. 엣지의 길이는 마감 크기로 잰 것입니다.') : null,
      list.rows.some((r) => r.rims) && !has('엣지') ? hint('엣지의 길이는 「옆면 재질과 엣지」에서 엣지로 고른 재질만 더합니다.') : null,
      h('div', { class: 'file-acts' }, csv),
      h('div', { class: 'nest-said', role: 'status', ...SKIP }),
    );
    this.say();
    body.append(groupSection('가공 합계', this.body));
  }

  private say(): void {
    this.body?.querySelector('.nest-said')?.replaceChildren(...(this.said ? [h('p', { class: 'hint' }, ...mixNodes(this.said))] : []));
  }
}
