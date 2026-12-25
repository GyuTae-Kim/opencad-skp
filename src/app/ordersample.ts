/**
 * 600차: 재단 의뢰표(orderview.ts)의 「업체 견본에서 서식 만들기」 — 업체가 준 CSV나 엑셀 파일의 머리 줄을 읽어 서식의 칸을 맞춘다. 전에는 칸을 하나씩 더하고 머리 글을 손으로 옮겨 적어야 했다
 * 표를 읽는 것은 convert/tableread.ts, 머리 글을 맞추는 셈은 orderwords.ts다
 *
 * - 파일은 이 브라우저 안에서만 읽고, 만든 서식에는 머리 글만 남는다(견본의 값은 두지 않는다)
 * - 머리 줄이 몇째 줄인지와 시트는 찾은 것을 고쳐 고를 수 있다
 * - 앱이 정할 수 없는 말은 견본의 값과 함께 보이고 사람이 고른다. 고르지 않은 칸이 있으면 서식을 만들지 않는다. 모르는 말은 머리 글만 있는 빈 칸으로 둔다
 */
import { type Grid, readTable, Unread, WHY } from '../convert/tableread';
import { h } from './dom';
import { fileText as F, mix, type Mixed } from './filetext';
import { fmtCount } from './format';
import { mixNodes, uiText } from './i18n';
import { type Field, FIELDS, firstForm, type OrderForm } from './order';
import { findHead, type SampleColumn, sampleColumns, settle, type Spot } from './orderwords';
import { hint } from './panel';

export const SAMPLE_ACCEPT = '.csv,.tsv,.txt,.xlsx,.xlsm,text/csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';
/** 머리 줄을 고를 때 한 번에 보이는 줄과, 줄마다 보이는 글 */
const [ROWS, WIDE] = [20, 48];
const SKIP = { 'data-i18n-skip': '' } as const;

export class SampleView {
  private name = '';
  private grids: Grid[] = [];
  private sheet = 0;
  private spot: Spot | null = null;
  private cols: SampleColumn[] = [];
  private picks: (Field | null)[] = [];
  private shown = ROWS;
  /** 고르지 않고 만들려고 했다 */
  private asked = false;
  private turn = 0;

  constructor(
    /** 다시 그린다. 그린 뒤 초점을 둘 곳(data-order) */
    private readonly draw: (focus?: string) => void,
    private readonly make: (form: OrderForm, name: string) => void,
  ) {}

  get open(): boolean {
    return this.grids.length > 0;
  }
  close(): void {
    this.turn++;
    this.grids = [];
  }
  /** 견본을 읽는다. 읽지 못했으면 까닭과 할 일, 그사이 닫거나 다른 것을 골랐으면 null, 읽었으면 빈 목록 */
  async read(file: File): Promise<Mixed[] | null> {
    const turn = ++this.turn;
    let why: string = WHY.broken;
    try {
      const b = new Uint8Array(await file.arrayBuffer());
      if (turn !== this.turn) return null;
      const grids = readTable(b, (g) => findHead(g)?.worth ?? 0);
      this.name = file.name;
      this.grids = grids;
      // 아는 말이 가장 많은 시트
      let most = -1;
      grids.forEach((g, i) => { const n = findHead(g)?.worth ?? 0; if (n > most) [most, this.sheet] = [n, i]; });
      this.look(findHead(grids[this.sheet]!));
      return [];
    } catch (e) {
      if (e instanceof Unread) why = e.why;
      else console.error(e);
    }
    return turn === this.turn ? [mix`견본을 읽지 못했습니다: ${F(uiText(why))}`, ['엑셀 통합 문서(XLSX)나 CSV로 저장해 고르세요.']] : null;
  }
  private look(spot: Spot | null): void {
    const g = this.grids[this.sheet]!;
    this.spot = spot;
    this.cols = spot ? sampleColumns(g, spot) : [];
    this.picks = this.cols.map(({ guess: x }) => (!x ? 'blank' : 'sure' in x ? x.sure : null));
    this.asked = false;
    // 고른 줄은 늘 목록에 있다
    this.shown = Math.max(ROWS, (spot?.row ?? 0) + 1);
  }
  private get left(): number {
    return this.picks.filter((x) => !x).length;
  }
  private build(): void {
    if (this.left) {
      this.asked = true;
      this.draw(`sample-${this.picks.indexOf(null)}`);
      return;
    }
    // 크기의 칸에 적힌 단위가 모두 같을 때만 그 단위로
    const units = new Set(this.cols.flatMap((c) => (c.unit ? [c.unit] : [])));
    const { name } = this;
    const form: OrderForm = {
      ...firstForm('', name.replace(/\.[^.]*$/, '')),
      cols: this.cols.map(({ head }, i) => ({ what: this.picks[i]!, head, ...(this.picks[i] === 'text' ? { text: '' } : {}) })),
      unit: units.size === 1 ? [...units][0]! : '',
    };
    this.close();
    this.make(form, name);
  }

  private field(label: string, x: HTMLElement): HTMLElement {
    return h('label', { class: 'nest-field' }, h('span', {}, label), x);
  }
  private column({ head, value, guess }: SampleColumn, i: number): HTMLElement {
    const short = value.length > WIDE ? `${value.slice(0, WIDE)}…` : value;
    const ask = guess && 'ask' in guess ? guess.ask : [];
    const option = (k: Field): HTMLElement => h('option', { value: k }, FIELDS[k]);
    const all = Object.keys(FIELDS) as Field[];
    const x = h(
      'select',
      { class: 'nest-input', 'data-order': `sample-${i}` },
      ...(ask.length
        ? [h('option', { value: '' }, '고르세요'), h('optgroup', { label: '이 가운데 하나' }, ...ask.map(option)), h('optgroup', { label: '다른 것' }, ...all.filter((k) => !ask.includes(k)).map(option))]
        : all.map(option)),
    );
    const now = this.picks[i];
    x.value = now ?? '';
    if (!now && this.asked) x.setAttribute('aria-invalid', 'true');
    x.addEventListener('change', () => {
      this.picks[i] = (x.value || null) as Field | null;
      if (this.picks[i]) this.picks = settle(this.cols, this.picks, i);
      this.draw(`sample-${i}`);
    });
    return h(
      'li',
      { class: `order-pair${now ? '' : ' is-open'}` },
      h('span', { class: 'order-word' }, h('b', SKIP, ...mixNodes(head ? [F(head)] : [uiText('머리 글 없음')])), value ? h('small', SKIP, ...mixNodes(mix`견본의 값 ${F(short)}`)) : null),
      this.field('넣을 것', x),
    );
  }
  render(): HTMLElement | null {
    if (!this.open) return null;
    const { grids, spot, cols, left } = this;
    const g = grids[this.sheet]!;
    const button = (id: string, name: string, run: () => void): HTMLElement => {
      const b = h('button', { class: 'mini-btn', type: 'button', 'data-order': id }, name);
      b.addEventListener('click', run);
      return b;
    };
    const sheets = h('select', { class: 'nest-input', 'data-order': 'sample-sheet' }, ...grids.map((x, i) => h('option', { value: String(i), ...SKIP }, x.name)));
    sheets.value = String(this.sheet);
    sheets.addEventListener('change', () => {
      this.sheet = Number(sheets.value);
      this.look(findHead(this.grids[this.sheet]!));
      this.draw('sample-sheet');
    });
    const line = (cells: readonly string[]): string => { const s = cells.filter(Boolean).join(' | ').replace(/\s+/g, ' '); return s.length > WIDE ? `${s.slice(0, WIDE)}…` : s; };
    const rows = h('select', { class: 'nest-input', 'data-order': 'sample-row' }, ...(spot ? [] : [h('option', { value: '' }, '고르세요')]), ...g.rows.slice(0, this.shown).map((r, i) => h('option', { value: String(i), ...SKIP }, `${r.at + 1}: ${line(r.cells)}`)));
    rows.value = spot ? String(spot.row) : '';
    rows.addEventListener('change', () => {
      if (rows.value) this.look({ row: Number(rows.value), two: false });
      this.draw('sample-row');
    });
    const two = h('input', { type: 'checkbox', 'data-order': 'sample-two' });
    two.checked = !!spot?.two;
    two.disabled = !spot;
    two.addEventListener('change', () => {
      this.look({ row: this.spot!.row, two: two.checked });
      this.draw('sample-two');
    });
    const none = cols.filter((c, i) => !c.guess && this.picks[i] === 'blank').length;
    const said = !spot
      ? '머리 줄을 찾지 못했습니다. 칸의 이름이 적힌 줄을 고르세요.'
      : left ? `칸 ${fmtCount(cols.length)}개 가운데 ${fmtCount(left)}개는 뜻이 하나가 아닙니다. 무엇인지 고르세요.`
      : `칸 ${fmtCount(cols.length)}개를 모두 정했습니다.`;
    return h(
      'div',
      { class: 'order-sample', role: 'group', 'aria-label': '견본에서 읽은 칸' },
      h('h4', { class: 'nest-head' }, '견본에서 읽은 칸'),
      h('p', { class: 'hint', ...SKIP }, ...mixNodes([F(this.name)])),
      h('div', { class: 'nest-fields' }, grids.length > 1 ? this.field('견본의 시트', sheets) : null, this.field('머리 줄', rows)),
      g.rows.length > this.shown ? h('div', { class: 'file-acts' }, button('sample-more', '머리 줄 후보 더 보기', () => { this.shown += ROWS; this.draw('sample-row'); })) : null,
      h('label', { class: 'prow opt' }, two, h('span', { class: 'name' }, '머리 글이 두 줄')),
      h('p', { class: `cmp-status order-asked${this.asked && left ? ' is-bad' : ''}`, role: 'status' }, said),
      ...(none ? [hint(`앱이 모르는 말 ${fmtCount(none)}개는 머리 글만 있는 빈 칸으로 둡니다.`)] : []),
      h('ol', { class: 'order-pairs' }, ...cols.map((c, i) => this.column(c, i))),
      h('div', { class: 'file-acts' }, spot ? button('sample-make', '이 칸들로 서식 만들기', () => this.build()) : null, button('sample-close', '그만두기', () => { this.close(); this.draw('sample-in'); })),
    );
  }
}
