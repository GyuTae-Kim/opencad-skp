/**
 * 599차: 「판 부품」 탭의 「재단 의뢰표」(누를 때 받는 조각) — 재단 업체가 받는 표의 꼴로 부품을 적어 엑셀 파일(XLSX)과 CSV로 낸다. 전에는 부품 CSV의 칸이 정해져 있어 업체마다의 표에 손으로 옮겨 적어야 했다
 * 셈은 order.ts, 서식을 기억하는 것은 orderstore.ts, 엑셀 파일을 적는 것은 convert/xlsx.ts다
 *
 * - 칸을 고르고, 차례를 바꾸고, 머리 글을 고친 것이 서식이다. 고칠 때마다 이 브라우저에 기억하고 다음 파일에서도 쓴다. 어느 업체의 서식도 앱에 넣어 두지 않는다
 * - 저장하기 전에 표의 앞 몇 줄과, 서식대로는 적지 못하는 것을 보인다. 저장한 것은 보이는 것과 같은 셈이다
 * - 번호 · 재단 크기 · 결 · 비고 · 구멍의 수는 목록과 CSV, 이름표, 가공 합계가 쓰는 것 그대로다. 고른 부품만 쓰는 중이면(recut.ts) 그 부품만이다
 * - 엣지는 고른 재질(edgeview.ts)만이고, 그 쪽의 변을 모두 덮었는지는 바깥 윤곽의 변의 길이와 견준다
 * - 600차: 업체가 준 견본 파일의 머리 줄에서 서식을 만든다(ordersample.ts)
 * - CSV와 복사하는 글은 수식으로 읽힐 글머리를 막는다(partscsv.ts). 엑셀 파일의 글 칸은 식이 아니므로 이름 그대로다
 */
import { lineSide } from '../convert/sides';
import { xlsx } from '../convert/xlsx';
import { safeStorage } from './backdrop';
import { copyText } from './clipboard';
import type { SkpDoc } from './doc';
import { h } from './dom';
import type { EdgeView } from './edgeview';
import { downloadBlob } from './exporter';
import { fileText as F, joinMixed, mix, type Mixed, nameText } from './filetext';
import { fmtCount } from './format';
import type { FurnView, Unit } from './furnview';
import { mixNodes, mixText, uiText } from './i18n';
import { pickSkp } from './infotab';
import type { NestView } from './nestview';
import { lotMark } from './neststore';
import { type Cell, DIGITS, EDGES, edgeWays, type Field, FIELDS, headOf, LINES, order, type Order, type OrderForm, type OrderPart, type OrderTape, type OrderUnit, PARTS, SORTS, SPLITS, UNITS } from './order';
import { copyForm, editOrders, freshId, loadOrders, orderFile, type Orders, readOrder } from './orderstore';
import { SAMPLE_ACCEPT, SampleView } from './ordersample';
import { groupSection, hint } from './panel';
import { noOf } from './partno';
import { guarded, nameOf, num, save, table, text } from './partscsv';
import { barTexts, rowNotes } from './platetext';
import type { PlateList, PlateLoop, PlateRow } from './protocol';
import type { RecutView } from './recut';
import { plainUnit, usesDecimalComma } from './units';
import { workItems } from './worksum';

/** 탭이 넘기는 몫. out: 부품 번호를 적은 파일을 내보냈다 */
export interface OrderHost {
  nest: Pick<NestView, 'grainOf'>;
  out(): void;
  track(format: 'csv'): void;
}
const SKIP = { 'data-i18n-skip': '' };
/** 미리 보이는 줄의 수와, 변을 모두 덮은 것으로 볼 빈틈(mm — platetext.ts rimSaid와 같다) */
const [ROWS, GAP] = [5, 0.15];
const HOLES: readonly string[] = ['through', 'blind', 'bore', 'barHole'];
const GROOVES: readonly string[] = ['groove', 'slot', 'barSlot', 'pocket', 'mortise', 'barPocket', 'odd'];

/** 붙여 넣는 글의 칸: 줄 바꿈이나 탭이 든 글은 따옴표로 */
const pasted = (s: string): string => { const v = guarded(s); return /[\t\r\n"]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v; };

export class OrderView {
  private list: PlateList | null = null;
  private shapes: readonly (readonly PlateLoop[])[] = [];
  private forms: Orders = { now: '', forms: [] };
  private sheet = 0;
  private failed = false;
  private said: Mixed[] = [];
  /** 지운 서식과 그 자리(되돌리기) */
  private gone: { form: OrderForm; at: number; alone: boolean } | null = null;
  private body: HTMLElement | null = null;
  private made: { parts: OrderPart[]; rimmed: boolean } | null = null;
  private busy = false;
  private turn = 0;
  /** 펴 둔 것: 서식 고치기(기억한 서식이 없으면 처음부터), 재질의 이름 */
  private readonly unfolded: { edit?: boolean; mats?: boolean } = {};
  private readonly sample = new SampleView(
    (focus) => { this.said = []; this.draw(); if (focus) this.land(focus); },
    (form, name) => {
      // 줄마다 같은 글(의뢰인)은 견본에서 알 수 없다: 넣을 칸을 펴서 보인다
      const own = form.cols.findIndex((c) => c.what === 'text');
      if (own >= 0) this.unfolded.edit = true;
      this.add(form, mix`견본의 칸으로 서식을 만들었습니다: ${F(name)}`);
      if (own >= 0) this.said.push(['줄마다 적을 글은 견본에서 알 수 없어 비워 두었습니다. 「서식 고치기」에서 넣으세요.']);
      this.tell();
      this.land(own >= 0 ? `text-${own}` : 'name');
    },
  );

  constructor(
    private readonly host: OrderHost,
    private readonly d: SkpDoc,
    private readonly edges: EdgeView,
    private readonly recut: Pick<RecutView, 'picks' | 'notice'>,
    private readonly furn: Pick<FurnView, 'units' | 'owner' | 'ready' | 'pin'>,
  ) {}

  set(list: PlateList | null, shapes: readonly (readonly PlateLoop[])[] = []): void {
    this.turn++;
    [this.list, this.shapes, this.made, this.sheet, this.said, this.gone, this.busy] = [list, shapes, null, 0, [], null, false];
  }
  /** 가구를 나눈 것이 달라졌다 */
  regroup(): void {
    this.made = null;
    this.tell();
  }

  // ───────────────────────── 셈 ─────────────────────────

  private get lang(): string {
    return document.documentElement.lang || 'ko';
  }
  private get form(): OrderForm {
    return this.forms.forms.find((f) => f.id === this.forms.now) ?? this.forms.forms[0]!;
  }
  /** 네 쪽의 변마다 붙인 엣지(왼쪽 · 오른쪽 · 위쪽 · 아래쪽) */
  private sides(r: PlateRow, row: number): OrderTape[][] {
    const { edges } = this;
    const per = this.list!.unit === 'in' ? 25.4 : 1;
    const long = [0, 0, 0, 0, 0];
    for (const s of this.shapes[row]?.find((l) => l.layer === 'OUTLINE')?.segs ?? []) if (s.kind === 'line') long[lineSide(s.a, s.b)]! += per * Math.hypot(s.b[0] - s.a[0], s.b[1] - s.a[1]);
    return [0, 1, 2, 3].map((side) => (r.rims ?? []).flatMap(({ mat, spans }): OrderTape[] => {
      const own = edges.chosen.has(mat) ? spans.filter((s) => s.side === side) : [];
      return own.length ? [{ mat, thick: edges.tape(mat), whole: !own.some((s) => s.thin) && long[side]! - own.reduce((n, s) => n + s.len, 0) < GAP }] : [];
    }));
  }
  private gather(): { parts: OrderPart[]; rimmed: boolean } {
    const { edges, furn, d } = this;
    const list = edges.seen(this.list!);
    const picks = this.recut.picks();
    const { per, name: unit } = plainUnit(d.units);
    const comma = usesDecimalComma(this.lang);
    const len = (mm: number): string => num(mm / per, Math.ceil(2 + Math.log10(per)), comma);
    const counts = list.rows.map(() => ({ holes: 0, grooves: 0 }));
    for (const { kind, exact, count, row } of workItems(list, edges, null).items) {
      if (HOLES.includes(kind) || (kind === 'contour' && exact === '1')) counts[row]!.holes += count;
      if (GROOVES.includes(kind)) counts[row]!.grooves += count;
    }
    const units = new Map<Unit, OrderUnit>();
    const unitOf = (u: Unit | null): OrderUnit | null => {
      if (!u) return null;
      let x = units.get(u);
      if (!x) units.set(u, (x = { no: u.no, name: mixText(u.name) }));
      return x;
    };
    const parts = list.rows.map((r, row): OrderPart => {
      const cut = edges.cut(row);
      const turn = !r.bar && this.host.nest.grainOf(row);
      const rims = r.bar ? [] : (r.rims ?? []).filter((x) => edges.chosen.has(x.mat));
      const sides = r.bar ? [[], [], [], []] : this.sides(r, row);
      const notes = [
        ...rowNotes(r, cut && 'why' in cut ? cut.why : null),
        ...(rims.some((x) => x.mixed || x.vary) ? [uiText('엣지를 붙인 변이 낱개마다 다름')] : []),
        ...(rims.some((x) => x.spans.some((s) => s.side > 3)) ? [uiText('비스듬하거나 휜 변에도 엣지가 있음')] : []),
        ...(rims.some((x) => x.inner) ? [uiText('안쪽 구멍의 둘레에도 엣지가 있음')] : []),
        ...edgeWays(sides, r.size, cut && 'size' in cut ? cut.size : r.size, len, unit),
        // 각재를 비스듬히 자르는 각은 크기의 칸으로 말할 수 없다
        ...(r.bar ? barTexts((r.works ?? []).filter((w) => w.kind === 'miter'), len, unit).map(mixText) : []),
      ];
      return {
        no: noOf(list.rows, row), names: r.names, mats: r.mats, bar: !!r.bar, size: r.size, cut: !cut ? [r.size[0], r.size[1]] : 'why' in cut ? null : cut.size,
        grain: !!r.bar || (turn === 'cross' ? 'cross' : !turn), sides, tapes: rims.map((x) => x.mat), holes: Math.round(counts[row]!.holes / r.count), grooves: Math.round(counts[row]!.grooves / r.count), notes,
        each: [...(picks ? (picks.get(row) ?? []) : Array(r.count).keys())].map((k) => ({ unit: unitOf(furn.owner(row, k)), who: r.who?.[k] ?? 0 })),
      };
    });
    return { parts, rimmed: list.rows.some((r) => r.rims) };
  }
  /** 지금 서식의 표. 저장하고 복사할 때는 부품부터 다시 모은다(made): 다른 묶음에서 고친 결이 이 묶음을 다시 그리지 않아도 이름표와 같게 */
  private build(): Order {
    const { parts, rimmed } = (this.made ??= this.gather());
    const { per, name: unit } = plainUnit(this.d.units);
    return order(this.form, parts, { per, unit, comma: usesDecimalComma(this.lang), rimmed, taped: this.edges.chosen.size > 0, cutting: this.edges.cutting, split: this.furn.units.length > 0 });
  }

  // ───────────────────────── 내기 ─────────────────────────

  private file(tail: string): string {
    return nameOf(this.d.name, `-order${tail}`);
  }
  private number(v: number): string {
    return num(v, 12, usesDecimalComma(this.lang));
  }
  csv(): string {
    const { head, sheets } = this.build();
    const cell = (v: Cell): string => (typeof v === 'number' ? this.number(v) : v && text(v));
    const comma = usesDecimalComma(this.lang);
    const all = sheets.flatMap((s) => s.rows.map((r) => r.map(cell)));
    return this.form.bare ? table([], all, comma).replace(/^\ufeff\r\n/, '\ufeff') : table(head.map((raw) => ({ raw })), all, comma);
  }
  /** 보이는 시트를 붙여 넣을 글로 */
  paste(): string {
    const { head, sheets } = this.build();
    const rows = [...(this.form.bare ? [] : [head]), ...(sheets[this.sheet] ?? sheets[0])?.rows ?? []];
    return rows.map((r) => r.map((v) => (typeof v === 'number' ? this.number(v) : pasted(v))).join('\t')).join('\r\n');
  }
  xlsx(): Promise<Blob> {
    const { head, sheets } = this.build();
    return xlsx((sheets.length ? sheets : [{ name: uiText('부품'), rows: [] }]).map(({ name, rows }) => ({ name, rows: [...(this.form.bare ? [] : [head]), ...rows] })));
  }
  /** 저장한 뒤: 번호를 기억하고 센다. 통계에는 표의 갈래가 하나뿐이라 엑셀 파일도 CSV로 센다 */
  private saved(name: string): void {
    this.said = [[F(name)]];
    this.tell();
    this.host.track('csv');
    if (this.furn.units.length && this.form.cols.some((c) => c.what === 'furn')) this.furn.pin();
    if (this.form.cols.some((c) => c.what === 'no')) this.host.out();
  }
  private async saveXlsx(): Promise<void> {
    if (this.busy) return;
    this.made = null;
    const { turn } = this;
    const name = this.file('.xlsx');
    this.busy = true;
    try {
      const blob = await this.xlsx();
      if (turn !== this.turn) return;
      downloadBlob(blob, name);
      this.saved(name);
    } catch (e) {
      console.error(e);
      if (turn !== this.turn) return;
      this.said = [['엑셀 파일을 만들지 못했습니다.']];
      this.tell();
    } finally {
      if (turn === this.turn) this.busy = false;
    }
  }

  // ───────────────────────── 고치기 ─────────────────────────

  private store(edit: (o: Orders) => void): void {
    this.failed = !editOrders(safeStorage(), edit);
    this.forms = loadOrders(safeStorage());
  }
  /** 지금 서식을 고친다. draw: 칸이 늘거나 줄거나 자리가 바뀌었다 */
  private change(edit: (f: OrderForm) => void, draw = false): void {
    const mine = copyForm(this.form);
    edit(mine);
    if (this.gone) this.gone.alone = false;
    this.store((o) => {
      const at = o.forms.findIndex((f) => f.id === mine.id);
      if (at < 0) o.forms.push(mine);
      else o.forms[at] = mine;
      o.now = mine.id;
    });
    this.said = [];
    if (draw) this.draw();
    else this.tell();
  }
  private add(form: OrderForm, said: Mixed): void {
    this.store((o) => {
      const id = freshId(o.forms);
      o.forms.push({ ...form, id });
      o.now = id;
    });
    [this.said, this.sheet, this.gone] = [[said], 0, null];
    this.draw();
  }
  private async take(file: File): Promise<void> {
    const { turn } = this;
    let got: OrderForm | null = null;
    try {
      got = readOrder(await file.text());
    } catch (e) {
      console.error(e);
    }
    if (turn !== this.turn) return;
    if (got) this.add(got, mix`서식을 가져왔습니다: ${F(got.name || uiText('이름 없는 서식'))}`);
    else {
      this.said = [['이 앱에서 저장한 서식 파일이 아니거나 읽을 칸이 없습니다. 바뀐 것은 없습니다.']];
      this.tell();
    }
    this.land('form-in');
  }
  /** 600차: 업체의 견본 */
  private async look(file: File): Promise<void> {
    const { turn } = this;
    const why = await this.sample.read(file);
    if (!why || turn !== this.turn) return;
    this.said = why;
    this.draw();
    this.land(why.length ? 'sample-in' : 'sample-row');
  }
  /** 다시 그린 뒤 그 칸이나 단추로 */
  private land(id: string): void {
    const x = this.body?.querySelector<HTMLElement>(`[data-order="${id}"]`);
    x?.focus({ preventScroll: true });
    // 앞줄 아래의 알림이 늘거나 줄면 아래의 칸들이 밀린다. 다른 언어에서는 번역층이 글을 바꾼 다음에 자리가 정해진다
    if (x) queueMicrotask(() => x.scrollIntoView?.({ block: 'nearest' }));
  }

  // ───────────────────────── 탭 ─────────────────────────

  render(host: HTMLElement): void {
    if (!this.list) return;
    this.body = h('div', { class: 'nest order' });
    host.append(groupSection('재단 의뢰표', this.body));
    // 엣지나 결, 고른 부품이 바뀌었을 수 있다. 다른 창에서 고친 서식도
    this.made = null;
    this.forms = loadOrders(safeStorage());
    // 고쳐 둔 서식이 있으면 고르고 받기만 하면 된다. 처음이면 무엇을 고칠 수 있는지 펴서 보인다
    this.unfolded.edit ??= !!this.forms.first;
    this.draw();
    const { turn } = this;
    void this.furn.ready().then(() => { if (turn === this.turn) this.regroup(); });
  }
  private select<T extends string>(id: string, label: string, of: Readonly<Record<T, string>>, now: T, set: (f: OrderForm, v: T) => void, draw = false): HTMLElement {
    const x = h('select', { class: 'nest-input', 'data-order': id }, ...(Object.keys(of) as T[]).map((k) => h('option', { value: k }, of[k])));
    x.value = now;
    x.addEventListener('change', () => this.change((f) => set(f, x.value as T), draw));
    return h('label', { class: 'nest-field' }, h('span', {}, label), x);
  }
  private input(id: string, label: Mixed, value: string, empty: string, set: (f: OrderForm, v: string) => void): HTMLElement {
    const x = h('input', { type: 'text', class: 'nest-input', 'data-order': id, autocomplete: 'off', autocapitalize: 'off', autocorrect: 'off', spellcheck: 'false', placeholder: empty || null });
    x.value = value;
    x.addEventListener('input', () => this.change((f) => set(f, x.value)));
    return h('label', { class: 'nest-field' }, h('span', SKIP, ...mixNodes(label)), x);
  }
  private button(id: string, name: string, run: () => void, attrs: Record<string, string | boolean> = {}): HTMLButtonElement {
    const b = h('button', { class: 'mini-btn', type: 'button', 'data-order': id, ...attrs }, name);
    b.addEventListener('click', run);
    return b;
  }
  /** 칸마다의 줄 */
  private column(i: number, { what, head, text: own = '' }: OrderForm['cols'][number], many: number): HTMLElement {
    const move = (to: number): void => {
      this.change((f) => { f.cols.splice(to, 0, ...f.cols.splice(i, 1)); }, true);
      // 끝에 닿으면 그 단추는 누를 수 없다
      this.land(to < i ? (to ? `up-${to}` : 'down-0') : to < many - 1 ? `down-${to}` : `up-${to}`);
    };
    const drop = (): void => {
      this.change((f) => { f.cols.splice(i, 1); }, true);
      this.land(many > 1 ? `del-${Math.min(i, many - 2)}` : 'col-add');
    };
    return h(
      'li',
      { class: 'order-col' },
      h('span', { class: 'order-no', 'aria-hidden': 'true' }, fmtCount(i + 1)),
      this.select(`what-${i}`, '넣을 것', FIELDS, what, (f, v) => { const c = f.cols[i]!; f.cols[i] = { what: v, head: c.head, ...(v === 'text' ? { text: c.text ?? '' } : {}) }; }, true),
      this.input(`head-${i}`, ['머리 글'], head, headOf({ what, head: '' }), (f, v) => { f.cols[i]!.head = v; }),
      what === 'text' ? this.input(`text-${i}`, ['줄마다 적을 글'], own, '', (f, v) => { f.cols[i]!.text = v; }) : null,
      h(
        'div',
        { class: 'order-moves' },
        this.button(`up-${i}`, '위로', () => move(i - 1), { 'aria-label': `칸 ${fmtCount(i + 1)} 위로`, disabled: !i }),
        this.button(`down-${i}`, '아래로', () => move(i + 1), { 'aria-label': `칸 ${fmtCount(i + 1)} 아래로`, disabled: i === many - 1 }),
        this.button(`del-${i}`, '지우기', drop, { 'aria-label': `칸 ${fmtCount(i + 1)} 지우기`, disabled: many === 1 }),
      ),
    );
  }
  private shapesOf(form: OrderForm): HTMLElement[] {
    const { cols } = form;
    const bare = h('input', { type: 'checkbox', 'data-order': 'bare' });
    bare.checked = !form.bare;
    bare.addEventListener('change', () => this.change((f) => { f.bare = !bare.checked; }));
    const has = (...l: Field[]): boolean => cols.some((c) => l.includes(c.what));
    return [
      h('h4', { class: 'nest-head' }, '표의 칸'),
      h('ol', { class: 'order-cols' }, ...cols.map((c, i) => this.column(i, c, cols.length))),
      h('div', { class: 'file-acts' }, this.button('col-add', '칸 더하기', () => {
        this.change((f) => { f.cols.push({ what: (Object.keys(FIELDS) as Field[]).find((k) => !has(k)) ?? 'blank', head: '' }); }, true);
        this.body!.querySelector<HTMLElement>(`[data-order="what-${this.form.cols.length - 1}"]`)!.focus();
      })),
      h('h4', { class: 'nest-head' }, '줄과 시트'),
      // 고를 것의 글이 길어 한 줄을 모두 쓴다
      h('div', { class: 'order-wide' }, this.select('lines', '줄 나누기', LINES, form.lines, (f, v) => { f.lines = v; })),
      h(
        'div',
        { class: 'nest-fields order-picks' },
        this.select('split', '시트 나누기', SPLITS, form.split, (f, v) => { f.split = v; }),
        this.select('sort', '줄의 차례', SORTS, form.sort, (f, v) => { f.sort = v; }),
        this.select('parts', '넣을 부품', PARTS, form.parts, (f, v) => { f.parts = v; }),
      ),
      h('label', { class: 'prow opt' }, bare, h('span', { class: 'name' }, '첫 줄에 머리 글 넣기')),
      h('h4', { class: 'nest-head' }, '적는 법'),
      h(
        'div',
        { class: 'nest-fields order-picks' },
        this.select('unit', '크기의 단위', UNITS, form.unit, (f, v) => { f.unit = v; }),
        this.select('digits', '크기의 자릿수', DIGITS, form.digits, (f, v) => { f.digits = v; }),
        this.select('edge', '변의 엣지에 적을 것', EDGES, form.edge, (f, v) => { f.edge = v; }, true),
        form.edge === 'mark' ? this.input('mark', ['엣지의 표시'], form.mark, 'O', (f, v) => { f.mark = v; }) : null,
        ...(has('grain') ? [
          this.input('grain', ['결을 지킬 부품에 적을 글'], form.grain, uiText('길이 방향'), (f, v) => { f.grain = v; }),
          this.input('free', ['돌려도 되는 부품에 적을 글'], form.free, uiText('방향 상관없음'), (f, v) => { f.free = v; }),
        ] : []),
      ),
      ...(has('grain') ? [hint('결은 부품의 긴 쪽이고, 짧은 쪽을 결에 맞춘 부품은 「폭 방향」으로 적습니다. 돌려도 되는 부품은 「원판에 앉히기」에서 고릅니다.')] : []),
    ];
  }
  /** 이 파일의 재질마다 업체가 부르는 이름 */
  private names(form: OrderForm): HTMLElement | null {
    const list = this.list!;
    const mats = [...new Set([...list.rows.flatMap((r) => r.mats), ...this.edges.chosen])];
    if (!mats.length) return null;
    const here = new Set(mats.map(lotMark));
    const away = [...form.mats.keys()].filter((k) => !here.has(k)).length;
    return this.fold(
      'mats',
      '재질의 이름 바꿔 적기',
      hint('업체가 부르는 이름을 넣으면 재질과 엣지를 그 이름으로 적습니다. 비워 두면 모형의 이름입니다. 서식에는 모형의 재질 이름을 두지 않고 지문만 둡니다.'),
      ...(away ? [hint(`이 파일에 없는 재질 ${fmtCount(away)}개의 이름도 이 서식에 있습니다.`)] : []),
      h('div', { class: 'nest-fields order-picks' }, ...mats.map((mat, i) => this.input(`mat-${i}`, [nameText(mat)], form.mats.get(lotMark(mat)) ?? '', '', (f, v) => {
        if (v) f.mats.set(lotMark(mat), v);
        else f.mats.delete(lotMark(mat));
      }))),
    );
  }
  /** 접는 묶음. 다시 그려도 펴 둔 채다 */
  private fold(what: 'edit' | 'mats', name: string, ...kids: (HTMLElement | null)[]): HTMLElement {
    const el = h('details', { class: `nest-turns order-${what}`, open: !!this.unfolded[what] }, h('summary', {}, name), ...kids);
    el.addEventListener('toggle', () => { this.unfolded[what] = el.open; });
    return el;
  }
  private picker(form: OrderForm): HTMLElement[] {
    const { forms } = this.forms;
    const called = (f: OrderForm): string => f.name || uiText('이름 없는 서식');
    const pick = h('select', { class: 'nest-input', 'data-order': 'form' }, ...forms.map((f) => h('option', { value: f.id, ...SKIP }, called(f))));
    pick.value = form.id;
    pick.addEventListener('change', () => {
      this.store((o) => { if (o.forms.some((f) => f.id === pick.value)) o.now = pick.value; });
      [this.said, this.sheet, this.gone] = [[], 0, null];
      this.draw();
    });
    const into = this.button('sample-in', '업체 견본에서 서식 만들기…', () => pickSkp(into, (f) => void this.look(f), SAMPLE_ACCEPT));
    const name = this.input('name', ['서식의 이름'], form.name, uiText('이름 없는 서식'), (f, v) => {
      f.name = v;
      pick.selectedOptions[0]!.text = called(f);
    });
    return [
      h('div', { class: 'nest-fields' }, h('label', { class: 'nest-field' }, h('span', {}, '서식'), pick), name),
      h(
        'div',
        { class: 'file-acts' },
        this.button('form-add', '서식 더하기', () => {
          this.add({ ...copyForm(form), name: uiText(`서식 ${fmtCount(forms.length + 1)}`) }, ['지금 서식을 본떠 새 서식을 만들었습니다.']);
          this.land('name');
        }),
        this.button('form-del', '서식 지우기', () => {
          this.gone = { form: copyForm(form), at: forms.findIndex((f) => f.id === form.id), alone: forms.length < 2 };
          this.store((o) => {
            o.forms = o.forms.filter((f) => f.id !== form.id);
            o.now = o.forms[Math.min(this.gone!.at, o.forms.length - 1)]?.id ?? '';
          });
          [this.said, this.sheet] = [[mix`서식을 지웠습니다: ${F(called(form))}`], 0];
          this.draw();
          this.land('form-back');
        }),
        this.gone && this.button('form-back', '지운 서식 되돌리기', () => {
          const { form: back, at, alone } = this.gone!;
          this.gone = null;
          this.store((o) => {
            // 하나뿐인 것을 지워 그 자리에 놓인 처음 서식은 치운다(고쳤으면 alone이 아니다)
            o.forms = alone && o.forms.length < 2 ? [] : o.forms.filter((f) => f.id !== back.id);
            o.forms.splice(at, 0, back);
            o.now = back.id;
          });
          this.said = [['지운 서식을 되돌렸습니다.']];
          this.draw();
          this.land('form-del');
        }),
        into,
      ),
      this.sample.render() ?? hint('업체가 준 견본 파일(엑셀이나 CSV)이 있으면 그 머리 줄로 칸을 맞춥니다. 파일은 이 브라우저 안에서만 읽습니다.'),
    ];
  }
  /** 다시 그린다. 치던 칸의 초점은 그대로 */
  private draw(): void {
    const { body, form } = this;
    if (!body || !this.list) return;
    const old = document.activeElement;
    const at = old instanceof HTMLElement && body.contains(old) ? old.dataset.order : undefined;
    const into = this.button('form-in', '서식 파일 가져오기…', () => pickSkp(into, (f) => void this.take(f), '.json,application/json'));
    body.replaceChildren(
      hint('부품을 재단 업체가 받는 표의 꼴로 적습니다. 칸을 고르고 차례와 머리 글을 맞춘 서식은 이 브라우저에 기억해 다음 파일에도 씁니다.'),
      ...this.recut.notice(),
      ...this.picker(form),
      h('h4', { class: 'nest-head' }, '미리 보기'),
      h('p', { class: 'cmp-status order-sum', role: 'status', ...SKIP }),
      h('div', { class: 'order-show' }),
      h(
        'div',
        { class: 'file-acts' },
        this.button('xlsx', '엑셀 파일(XLSX) 받기', () => void this.saveXlsx()),
        this.button('csv', '의뢰표 CSV 받기', () => {
          this.made = null;
          const name = this.file('.csv');
          save(this.csv(), name);
          this.saved(name);
        }),
        this.button('copy', '표 복사', () => {
          const { turn } = this;
          this.made = null;
          void copyText(this.paste()).then((ok) => {
            if (turn !== this.turn) return;
            this.said = [[ok ? '보이는 시트를 복사했습니다. 표 프로그램에 붙여 넣으세요.' : '복사하지 못했습니다']];
            this.tell();
          });
        }),
      ),
      h('div', { class: 'nest-said order-said', role: 'status', ...SKIP }),
      this.fold('edit', '서식 고치기', ...this.shapesOf(form), this.names(form), h('h4', { class: 'nest-head' }, '서식 옮기기'), h('div', { class: 'file-acts' }, this.button('form-out', '서식 파일로 저장', () => {
        const name = nameOf(this.form.name || 'opencad', '-order.json');
        downloadBlob(new Blob([orderFile(this.form)], { type: 'application/json' }), name);
        this.said = [[F(name)]];
        this.tell();
      }), into)),
    );
    this.tell();
    if (at) this.land(at);
  }
  /** 표의 앞 몇 줄과, 서식대로는 적지 못하는 것만 다시 쓴다(치는 칸은 그대로) */
  private tell(): void {
    const { body } = this;
    if (!body || !this.list) return;
    const { head, sheets, count, warns } = this.build();
    this.sheet = Math.min(this.sheet, Math.max(0, sheets.length - 1));
    const now = sheets[this.sheet];
    const show = body.querySelector<HTMLElement>('.order-show')!;
    const rows = sheets.reduce((n, s) => n + s.rows.length, 0);
    const sum = joinMixed([...(sheets.length > 1 ? [[`시트 ${fmtCount(sheets.length)}장`]] : []), [`줄 ${fmtCount(rows)}개`], [`부품 ${fmtCount(count)}개`]]);
    const td = (v: Cell): HTMLElement => h('td', typeof v === 'number' ? { class: 'is-num' } : {}, typeof v === 'number' ? this.number(v) : v);
    const pick = sheets.length > 1 ? h('select', { class: 'nest-input', 'data-order': 'sheet' }, ...sheets.map((s, i) => h('option', { value: String(i), ...SKIP }, s.name))) : null;
    if (pick) {
      pick.value = String(this.sheet);
      pick.addEventListener('change', () => {
        this.sheet = Number(pick.value);
        this.tell();
      });
    }
    const old = document.activeElement;
    const at = old instanceof HTMLElement && show.contains(old) ? old.dataset.order : undefined;
    // 가로로 굴리던 자리는 그대로
    const left = show.querySelector('.order-table')?.scrollLeft ?? 0;
    const view = h(
      'div',
      { class: 'order-table', tabindex: '0', role: 'group', 'aria-label': '의뢰표의 앞줄', 'data-order': 'table' },
      h('table', SKIP, this.form.bare ? null : h('thead', {}, h('tr', {}, ...head.map((s) => h('th', { scope: 'col' }, s)))), h('tbody', {}, ...(now?.rows ?? []).slice(0, ROWS).map((r) => h('tr', {}, ...r.map(td))))),
    );
    show.replaceChildren(
      ...(pick ? [h('label', { class: 'nest-field' }, h('span', {}, '볼 시트'), pick)] : []),
      view,
      ...((now?.rows.length ?? 0) > ROWS ? [hint(`이 시트에 ${fmtCount(now!.rows.length - ROWS)}줄 더 있습니다.`)] : []),
      ...(warns.length ? [h('ul', { class: 'nest-left order-warns' }, ...warns.map((s) => h('li', {}, s)))] : []),
    );
    view.scrollLeft = left;
    if (at) this.land(at);
    // 같은 글을 다시 넣으면 화면 읽기가 거듭 읽는다
    const total = body.querySelector<HTMLElement>('.order-sum')!;
    if (total.textContent !== mixText(sum)) total.replaceChildren(...mixNodes(sum));
    for (const id of ['xlsx', 'csv', 'copy']) body.querySelector<HTMLButtonElement>(`[data-order="${id}"]`)!.disabled = !rows;
    const said = [...this.said, ...(this.failed ? [['서식을 이 브라우저에 기억하지 못했습니다. 이 창에서만 씁니다.']] : [])];
    const el = body.querySelector<HTMLElement>('.order-said')!;
    const told = JSON.stringify(said.map(mixText));
    if (el.dataset.told !== told) el.replaceChildren(...said.map((m) => h('p', { class: 'hint' }, ...mixNodes(m))));
    el.dataset.told = told;
  }
}
