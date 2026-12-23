/**
 * 565차: 「판 부품」 탭의 「원판에 앉히기」 — 찾은 판 부품을 원판에 앉혀 몇 장이 드는지, 장마다 어떻게 놓이는지를 그림으로 보이고 배치한 DXF와 CSV로 저장한다.
 * 셈은 convert/nest.ts(파일을 다시 읽지 않는다), DXF는 convert/nestdxf.ts. 목록·DXF·CSV의 앞 단추는 이 묶음과 상관없이 전과 같다.
 *
 * - 원판 크기·톱날 폭·가장자리 여유의 처음 값은 흔한 크기로 정해 둔 것이다(미터 모형 2440 × 1220 · 4 · 10 mm, 피트·인치 모형 96 × 48 · 1/8 · 1/4 in). 단위를 붙여 칠 수 있다
 * - 셈과 DXF 쓰기는 화면이 멈추지 않게 조금씩 나눠 하고 멈출 수 있다. 부품이나 장수가 많아도 자르지 않는다 — 그림은 몇 장씩 「더 보기」로 끝까지
 */
import { nestSteps, type NestPlan, type NestSheet } from '../convert/nest';
import { nestDxfSteps } from '../convert/nestdxf';
import { MESH_MIME } from '../convert/rules';
import type { SkpDoc } from './doc';
import { h } from './dom';
import { downloadBlob } from './exporter';
import { fileText as F, isAppName, joinMixed, mix, nameText, type Mixed } from './filetext';
import { fmtCount, fmtNum, formatBytes } from './format';
import { mixNodes, mixText, uiText } from './i18n';
import { moreBtn } from './more';
import { groupSection, hint } from './panel';
import { nameOf, num, save, table, text } from './partscsv';
import type { PlateList, PlateLoop, PlateRow } from './protocol';
import { DEFAULT_UNITS, parseLength, plainUnit, usesDecimalComma, type UnitsDisplay } from './units';

/** 탭이 넘기는 몫 */
export interface NestHost {
  /** 탭을 다시 그린다 */
  show(): void;
  track(format: 'dxf' | 'csv'): void;
}
const FIELDS = ['length', 'width', 'kerf', 'trim'] as const;
type Field = (typeof FIELDS)[number];
/** 칸의 이름({0}은 단위) */
const label = (f: Field, unit: string): string =>
  f === 'length' ? `원판 길이(${unit})` : f === 'width' ? `원판 폭(${unit})` : f === 'kerf' ? `톱날 폭(${unit})` : `가장자리 여유(${unit})`;
/** 정해 둔 처음 값(피트·인치 모형은 분수 — 소수점을 쓰는 법이 언어마다 달라도 같게 읽힌다) */
const FIRST: Readonly<Record<'mm' | 'in', Record<Field, string>>> = {
  mm: { length: '2440', width: '1220', kerf: '4', trim: '10' },
  in: { length: '96', width: '48', kerf: '1/8', trim: '1/4' },
};
/** 한 번에 그리는 원판 그림과 앉히지 못한 줄의 수 */
const SHEETS = 10;
const LEFT = 50;
/** 화면에 돌려주기까지 한 번에 셈하는 시간(ms) */
const SLICE = 12;

/** 줄의 이름: 많은 것 하나와 나머지 수(DXF 글과 같은 꼴) */
const title = (r: PlateRow): Mixed => (r.names.length > 1 ? mix`${nameText(r.names[0]!)} +${r.names.length - 1}` : [nameText(r.names[0]!)]);
/** 이름 하나의 글(CSV·DXF) */
const plain = (s: string): string => (isAppName(s) ? uiText(s) : s);

/** 원판 한 장의 그림: 부품을 감싸는 네모와 번호, 끝까지 자르는 줄 */
export function sheetSvg({ pieces, cuts }: NestSheet, length: number, width: number): string {
  const n = (v: number): string => String(+v.toFixed(2));
  // 폭 300 px쯤으로 보인다: 번호는 11 px쯤, 작은 부품에서는 줄이고 5 px이 안 되면 적지 않는다(아래 글에 모두 있다)
  const most = Math.max(length, width) / 27;
  // 부품은 한 길에 모아 그린다(작은 부품이 한 장에 수천 개여도 요소는 몇 개)
  const parts: string[] = [];
  const out: string[] = [];
  for (const { row, x, y, dx, dy } of pieces) {
    parts.push(`M${n(x)} ${n(width - y - dy)}h${n(dx)}v${n(dy)}h${n(-dx)}z`);
    const no = String(row + 1);
    const size = Math.min(most, 0.8 * dy, (1.4 * dx) / no.length);
    if (size > 0.45 * most) out.push(`<text x="${n(x + dx / 2)}" y="${n(width - y - dy / 2 + 0.36 * size)}" font-size="${n(size)}">${no}</text>`);
  }
  const lines = cuts.map(([x0, y0, x1, y1]) => `M${n(x0)} ${n(width - y0)}L${n(x1)} ${n(width - y1)}`).join('');
  return `<svg viewBox="0 0 ${n(length)} ${n(width)}" aria-hidden="true"><rect class="nest-board" width="${n(length)}" height="${n(width)}"/><path class="nest-part" d="${parts.join('')}"/>${out.join('')}<path class="nest-cut" d="${lines}"/></svg>`;
}

/** 앉히지 못한 까닭 */
const WHYS = { big: '원판에 들어가지 않음', grain: '돌리면 들어가지만 결 방향을 지켜야 함' } as const;

/** 배치 CSV: 앉힌 부품마다 한 줄(장 번호와 자리), 앉히지 못한 것은 끝에 장 번호 없이 */
export function nestCsv(plan: NestPlan, rows: readonly PlateRow[], u: UnitsDisplay, lang: string): string {
  const comma = usesDecimalComma(lang);
  const { per, name: unit } = plainUnit(u);
  const digits = Math.ceil(2 + Math.log10(per));
  const len = (mm: number): string => num(mm / per, digits, comma);
  const line = (no: string, row: number, count: number, at: string[], notes: string[]): string[] => {
    const r = rows[row]!;
    return [no, String(row + 1), text(r.names.map(plain).join(' / ')), String(count), ...at, len(r.size[2]), text(unit), text(r.mats.map(plain).join(' / ')), text(notes.map(uiText).join(' · '))];
  };
  let no = 0;
  const lines: string[][] = [];
  for (const { sheets, over } of plan.groups)
    for (const { pieces } of sheets) {
      no++;
      for (const { row, x, y, dx, dy, turned } of pieces) lines.push(line(String(no), row, 1, [x, y, dx, dy].map(len), [...(turned ? ['90° 돌림'] : []), ...(over.has(row) ? ['뒤집어 놓음'] : [])]));
    }
  for (const { row, count, why } of plan.left) lines.push(line('', row, count, ['', '', len(rows[row]!.size[0]), len(rows[row]!.size[1])], ['앉히지 못함', WHYS[why]]));
  return table(['원판', '번호', '이름', '개수', '왼쪽에서', '아래에서', '가로', '세로', '두께', '단위', '재질', '비고'], lines, comma);
}

export class NestView {
  private readonly unit: 'mm' | 'in';
  private readonly typed: Record<Field, string>;
  private turn = false;
  private list: PlateList | null = null;
  private shapes: readonly (readonly PlateLoop[])[] = [];
  private plan: NestPlan | null = null;
  /** 도는 일(멈추면 바뀐다) */
  private job: object | null = null;
  private failed = false;
  private shown = SHEETS;
  private leftShown = LEFT;
  private said: Mixed[] = [];
  private body: HTMLElement | null = null;

  constructor(
    private readonly host: NestHost,
    private readonly d: SkpDoc,
  ) {
    this.unit = ['in', 'ft', 'yd'].includes(plainUnit(d.units).name) ? 'in' : 'mm';
    this.typed = { ...FIRST[this.unit] };
  }

  /** 찾은 목록이 바뀌었다: 앞 배치는 버리고 친 값은 둔다 */
  set(list: PlateList | null, shapes: readonly (readonly PlateLoop[])[] = []): void {
    this.stop();
    this.list = list;
    this.shapes = shapes;
    this.plan = null;
    this.failed = false;
    this.said = [];
  }

  /** 도는 셈을 멈춘다 */
  stop(): void {
    this.job = null;
  }

  /** 조금씩 셈한다. 처음 한 몫에 끝나지 않으면 기다리는 글을 보인다. 멈췄으면 null */
  private async run<T>(steps: Generator<void, T>): Promise<T | null> {
    const job = (this.job = {});
    for (let first = true; ; first = false) {
      const end = performance.now() + SLICE;
      do {
        const r = steps.next();
        if (r.done) {
          this.job = null;
          return r.value;
        }
      } while (performance.now() < end);
      if (first) this.host.show();
      await new Promise<void>((r) => setTimeout(r, 0));
      if (this.job !== job) return null;
    }
  }

  /** 칸의 값(mm). 읽지 못했거나 쓸 수 없으면 그 칸과 까닭 */
  private read(): Record<Field, number> | { field: Field; why: string } {
    const comma = usesDecimalComma(document.documentElement.lang);
    const units: UnitsDisplay = { ...DEFAULT_UNITS, lengthUnit: this.unit === 'in' ? 'inch' : 'mm' };
    const out = { length: 0, width: 0, kerf: 0, trim: 0 };
    for (const field of FIELDS) {
      const mm = parseLength(this.typed[field], units, comma);
      const big = field === 'length' || field === 'width';
      if (mm === null || mm < 0 || (big && !mm)) return { field, why: big ? '0보다 큰 길이를 넣으세요.' : '0이거나 0보다 큰 길이를 넣으세요.' };
      out[field] = mm;
    }
    return 2 * out.trim < Math.min(out.length, out.width) ? out : { field: 'trim', why: '가장자리 여유를 빼면 원판에 남는 자리가 없습니다.' };
  }

  private async start(form: HTMLElement): Promise<void> {
    const v = this.read();
    if ('why' in v) return this.refuse(form, v.field, v.why);
    this.plan = null;
    this.failed = false;
    this.said = [];
    this.shown = SHEETS;
    this.leftShown = LEFT;
    try {
      this.plan = await this.run(nestSteps(this.list!.rows, { ...v, turn: this.turn }));
      if (!this.plan) return;
    } catch (e) {
      console.error(e);
      this.failed = true;
      this.job = null;
    }
    this.host.show();
  }

  /** 잘못 친 칸을 알리고 그 칸으로 */
  private refuse(form: HTMLElement, field: Field, why: string): void {
    const input = form.querySelector<HTMLInputElement>(`[data-nest=${field}]`)!;
    const error = form.querySelector<HTMLElement>('.nest-error')!;
    error.replaceChildren(why);
    error.hidden = false;
    input.setAttribute('aria-invalid', 'true');
    input.setAttribute('aria-describedby', error.id);
    input.focus();
    input.select();
  }

  // ───────────────────────── 화면 ─────────────────────────

  render(body: HTMLElement): void {
    const busy = !!this.job;
    const form = h('form', { class: 'nest-form', novalidate: true });
    const error = h('p', { class: 'nest-error', id: 'nest-error', role: 'alert', hidden: true });
    const box = (f: Field): HTMLElement => {
      const input = h('input', { type: 'text', class: 'nest-input', 'data-nest': f, autocomplete: 'off', autocapitalize: 'off', autocorrect: 'off', spellcheck: 'false', enterkeyhint: 'go' });
      input.value = this.typed[f];
      // 셈하는 동안에도 초점은 그대로 둔다
      input.readOnly = busy;
      input.addEventListener('input', () => {
        this.typed[f] = input.value;
        // 고쳐 치면 앞 까닭은 거둔다
        if (error.hidden) return;
        error.hidden = true;
        for (const x of form.querySelectorAll('[aria-invalid]')) {
          x.removeAttribute('aria-invalid');
          x.removeAttribute('aria-describedby');
        }
      });
      return h('label', { class: 'nest-field' }, h('span', {}, label(f, this.unit)), input);
    };
    const turn = h('input', { type: 'checkbox' });
    turn.checked = this.turn;
    turn.disabled = busy;
    turn.addEventListener('change', () => (this.turn = turn.checked));
    // 셈하는 동안에는 같은 자리가 취소 단추(키보드 초점이 그 자리에 남는다)
    const go = h('button', { class: `mini-btn ${busy ? 'nest-stop' : 'nest-go'}`, type: busy ? 'button' : 'submit' }, busy ? '취소' : '배치하기');
    if (busy)
      go.addEventListener('click', () => {
        this.stop();
        this.host.show();
      });
    form.append(h('div', { class: 'nest-fields' }, ...FIELDS.map(box)), h('label', { class: 'prow opt' }, turn, h('span', { class: 'name' }, '부품을 90° 돌려도 됨(결이 없는 판)')), error, h('div', { class: 'file-acts' }, go));
    form.addEventListener('submit', (e) => {
      e.preventDefault();
      if (!busy) void this.start(form);
    });
    const { plan } = this;
    const status = h('p', { class: 'cmp-status', role: 'status' });
    if (busy) status.textContent = plan ? '배치 DXF를 만드는 중…' : '원판에 앉히는 중…';
    else if (this.failed) status.textContent = '배치하지 못했습니다. 값을 바꿔 다시 해 보세요.';
    else if (plan) status.textContent = plan.sheets ? `원판 ${fmtCount(plan.sheets)}장에 부품 ${fmtCount(plan.count)}개 · 쓴 넓이 ${fmtNum(100 * plan.share, 0)} %` : '원판에 앉힐 수 있는 부품이 없습니다.';
    this.body = h(
      'div',
      { class: 'nest' },
      hint('톱으로 한쪽 끝에서 다른 쪽 끝까지 곧게 자르는 배치입니다. 부품을 감싸는 네모로 앉히고, 두께와 재질이 같은 부품끼리 한 원판에 놓습니다.'),
      hint('처음 값은 흔한 크기로 정해 둔 것입니다. 쓰는 원판과 톱에 맞게 고치세요. 결은 원판의 길이 방향이고 부품의 긴 쪽을 결에 맞춥니다.'),
      form,
      status,
      plan ? this.result(plan) : null,
    );
    body.append(groupSection('원판에 앉히기', this.body));
    this.say();
  }

  private result(plan: NestPlan): HTMLElement {
    const { rows } = this.list!;
    const { per, name: unit } = plainUnit(this.d.units);
    const n = (mm: number): string => fmtNum(mm / per, 1 + Math.ceil(Math.log10(per)));
    const skip = { 'data-i18n-skip': '' };
    const what = (g: NestPlan['groups'][number]): Mixed => joinMixed([[`두께 ${n(g.thick)} ${unit}`], ...(g.mats.length ? [mix`재질 ${joinMixed(g.mats.map((x) => [nameText(x)]), ', ')}`] : [])]);
    const out = h('div', { class: 'nest-out' });
    if (plan.sheets) {
      out.append(
        h('ul', { class: 'nest-lots', ...skip }, ...plan.groups.map((g) => h('li', {}, ...mixNodes(joinMixed([what(g), [`원판 ${fmtCount(g.sheets.length)}장`]]))))),
        hint('어림한 배치입니다. 다르게 앉히면 원판이 더 적게 들 수도 있습니다.'),
      );
      const acts = h('div', { class: 'file-acts' });
      for (const [text, run, cls] of [['배치 DXF 저장', () => void this.saveDxf(plan), 'nest-dxf'], ['배치 CSV 받기', () => this.saveCsv(plan), 'nest-csv']] as const) {
        const b = h('button', { class: `mini-btn ${cls}` }, text);
        b.addEventListener('click', run);
        acts.append(b);
      }
      out.append(acts, h('div', { class: 'nest-said', role: 'status', ...skip }));
    }
    if (plan.left.length) {
      const ul = h('ul', { class: 'nest-left', ...skip });
      const add = (k: number): HTMLElement => {
        const { row, count, why } = plan.left[k]!;
        const { size } = rows[row]!;
        const li = h('li', {}, ...mixNodes(joinMixed([mix`${row + 1}. ${title(rows[row]!)}`, [`${fmtCount(count)}개`], [`${n(size[0])} × ${n(size[1])} ${unit}`], [WHYS[why]]])));
        ul.append(li);
        return li;
      };
      const to = Math.min(this.leftShown, plan.left.length);
      for (let k = 0; k < to; k++) add(k);
      out.append(h('h4', { class: 'nest-head' }, `앉히지 못한 부품 ${fmtCount(plan.left.reduce((s, x) => s + x.count, 0))}개`), hint(`가장자리 여유를 뺀 자리는 ${n(plan.setup.length - 2 * plan.setup.trim)} × ${n(plan.setup.width - 2 * plan.setup.trim)} ${unit}입니다.`), ul);
      const more = moreBtn(plan.left.length, to, LEFT, (from, end) => {
        this.leftShown = end;
        const first = add(from);
        for (let k = from + 1; k < end; k++) add(k);
        return first;
      });
      if (more) out.append(more);
    }
    if (!plan.sheets) return out;
    // 원판마다: 몇째·묶음, 그림, 든 부품의 수
    const all = plan.groups.flatMap((g) => g.sheets.map((sheet) => ({ g, sheet })));
    const { length, width } = plan.setup;
    const ul = h('ul', { class: 'nest-sheets' });
    const add = (k: number): HTMLElement => {
      const { g, sheet } = all[k]!;
      const counts = new Map<number, number>();
      for (const { row } of sheet.pieces) counts.set(row, (counts.get(row) ?? 0) + 1);
      const has = [...counts].sort((a, b) => a[0] - b[0]);
      const parts = has.map(([row, c]): Mixed => mix`${row + 1}. ${title(rows[row]!)} × ${fmtCount(c)}`);
      const over = has.filter(([row]) => g.over.has(row)).map(([row]) => row + 1);
      const li = h(
        'li',
        {},
        h('h4', { class: 'nest-head', ...skip }, ...mixNodes(joinMixed([[`${k + 1}번 원판`], what(g)]))),
        h('div', { role: 'img', 'aria-label': `${k + 1}번 원판의 배치도`, html: sheetSvg(sheet, length, width) }),
        h('p', { class: 'hint' }, `부품 ${fmtCount(sheet.pieces.length)}개 · 쓴 넓이 ${fmtNum((100 * sheet.area) / (length * width), 0)} %`),
        h('p', { class: 'nest-parts', ...skip }, ...mixNodes(joinMixed(parts, ', '))),
        over.length ? h('p', { class: 'hint nest-over' }, `뒤집어 놓은 부품: ${over.join(', ')}`) : null,
      );
      ul.append(li);
      return li;
    };
    const to = Math.min(this.shown, all.length);
    for (let k = 0; k < to; k++) add(k);
    out.append(ul);
    const more = moreBtn(all.length, to, SHEETS, (from, end) => {
      this.shown = end;
      const first = add(from);
      for (let k = from + 1; k < end; k++) add(k);
      return first;
    });
    if (more) out.append(more);
    out.append(
      hint('배치도의 번호는 「부품」 목록의 번호이고, 점선은 끝까지 자르는 자리입니다.'),
      hint('배치 DXF에는 원판의 테두리를 도면층 SHEET에 따로 둡니다. 앞뒤 재질이 다른 부품은 같은 재질이 위로 오게 뒤집어 놓습니다.'),
    );
    return out;
  }

  /** 저장한 것을 알린다 */
  private say(): void {
    this.body?.querySelector('.nest-said')?.replaceChildren(...this.said.map((m) => h('p', { class: 'hint' }, ...mixNodes(m))));
  }

  private async saveDxf(plan: NestPlan): Promise<void> {
    if (this.job) return;
    const { rows, unit } = this.list!;
    const word = uiText('원판 {0}/{1} · 두께 {2}');
    const thick = plan.groups.map((g) => [`${num(g.thick / (unit === 'in' ? 25.4 : 1), unit === 'in' ? 4 : 2, false)} ${unit}`, ...g.mats.map(plain)].join(' · '));
    const words = { names: rows.map((r) => mixText(title(r))), sheet: (no: number, g: number): string => word.replace('{0}', () => String(no)).replace('{1}', () => String(plan.sheets)).replace('{2}', () => thick[g]!) };
    try {
      const dxf = await this.run(nestDxfSteps(plan, this.shapes, rows.map((r) => r.size), unit, words));
      if (dxf === null) return;
      const blob = new Blob([dxf], { type: MESH_MIME.dxf });
      const name = nameOf(this.d.name, '-sheets.dxf');
      downloadBlob(blob, name);
      this.host.track('dxf');
      this.done(joinMixed([[F(name)], [formatBytes(blob.size)]]));
    } catch (e) {
      console.error(e);
      this.job = null;
      this.done(['배치 DXF를 만들지 못했습니다.']);
    }
  }

  private saveCsv(plan: NestPlan): void {
    const name = nameOf(this.d.name, '-sheets.csv');
    save(nestCsv(plan, this.list!.rows, this.d.units, document.documentElement.lang), name);
    this.host.track('csv');
    this.done([F(name)]);
  }

  private done(said: Mixed): void {
    this.said = [said];
    // 나눠 적느라 기다리는 글을 보였으면 다시 그린다
    if (this.body?.querySelector('.nest-stop')) this.host.show();
    else this.say();
  }
}
