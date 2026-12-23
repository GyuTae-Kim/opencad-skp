/**
 * 571차: 「판 부품」 탭의 「이름표 인쇄」 — 찾은 판 부품마다(개수만큼) 이름표를 한 장씩 만들어 이름표 용지에 맞춰 인쇄한다. 파일을 다시 읽지 않는다.
 *
 * - 이름표: 번호(부품 목록·DXF·CSV·재단 배치와 같다), 몇째/모두(「맞닿는 판과 구멍 맞춤」의 [몇째/모두]와 같다), 이름, 길이 × 폭 × 두께, 재질, 작은 윤곽 그림(DXF와 같은 쪽에서 본 모양), 결의 방향.
 *   결은 재단 배치와 같은 규칙(부품의 긴 쪽)이고, 배치에서 돌려도 되게 한 부품에는 적지 않는다
 * - 용지: 종이, 가로·세로 칸 수, 이름표의 너비·높이, 칸 사이를 넣는다. 종이의 가운데에 놓으므로 왼쪽과 오른쪽, 위와 아래의 여백이 같은 용지에 맞는다. 처음 값은 정해 둔 것이다. 넣은 값은 이 창을 닫을 때까지 남는다
 * - 긴 이름은 자르지 않는다: 칸에 들어갈 때까지 줄을 바꾸고 글자를 줄인다(fitText — 글자 폭은 여러 글꼴에서 잰 위끝으로 셈한다)
 */
import { h } from './dom';
import type { SkpDoc } from './doc';
import { printPages } from './exporter';
import { isAppName, isolateText } from './filetext';
import { fmtCount, fmtNum } from './format';
import { uiText } from './i18n';
import { nestLength } from './neststore';
import { groupSection, hint } from './panel';
import { PAPERS } from './printscale';
import type { PlateList, PlateLoop } from './protocol';
import { plainUnit, usesDecimalComma, type UnitsDisplay } from './units';

/** 용지(mm) */
export interface LabelPaper {
  paper: string;
  cols: number;
  rows: number;
  width: number;
  height: number;
  gapX: number;
  gapY: number;
  /** 첫 장에서 건너뛸 칸 */
  skip: number;
}
type Field = Exclude<keyof LabelPaper, 'paper'>;
const LENGTHS = ['width', 'height', 'gapX', 'gapY'] as const;
const FIRST: Readonly<Record<'mm' | 'in', Record<Field, string>>> = {
  mm: { cols: '3', rows: '8', width: '62', height: '32', gapX: '2', gapY: '2', skip: '0' },
  in: { cols: '3', rows: '8', width: '2 7/16', height: '1 1/4', gapX: '1/16', gapY: '1/16', skip: '0' },
};
/** 넣은 값: 다른 파일을 열어도 이 창에서는 남는다 */
const typed: Record<'mm' | 'in', Record<Field, string> & { paper: string }> = { mm: { ...FIRST.mm, paper: 'a4p' }, in: { ...FIRST.in, paper: 'a4p' } };
/** 처음 값으로(시험) */
export const resetLabels = (): void => (['mm', 'in'] as const).forEach((u) => Object.assign(typed[u], FIRST[u], { paper: 'a4p' }));

/** 글자 폭의 위끝(글자 높이의 배): 다섯 언어의 글꼴에서 보통·굵은 글씨로 잰 값보다 작지 않게. 일본어 글꼴은 그리스·키릴 글자도 1이고, 그림글자는 작을수록 넓다 */
const wide = (c: string): number =>
  /[\p{Mn}\p{Cf}]/u.test(c) ? 0 : /[\u{1f000}-\u{1ffff}]/u.test(c) ? 1.4 : /[ !()[\]{}|.,:;'Iijlft]/.test(c) ? 0.45 : /[WmŴÆŒæœ™‰]/.test(c) ? 1.15 : /[A-LN-ZÀ-ÅÇ-ÖØ-Þ]/.test(c) ? 0.85 : /[a-z0-9"#$*+\-/<=>?\\^_`~ß-åç-ÿ°·×]/.test(c) ? 0.72 : 1;
/**
 * 너비가 room(글자 높이의 배)인 칸에서 몇 줄이 되는지: 낱말은 빈칸에서만 넘기고, 한 줄보다 긴 낱말만 가운데서 나눈다(overflow-wrap: anywhere).
 * 한글·한자는 글자마다 나뉘니 이보다 줄이 적다. 줄의 끝이나 처음에 못 오는 부호가 있어 나눈 줄에는 한 글자쯤 남는다
 */
function linesOf(words: readonly (readonly number[])[], room: number): number {
  let [lines, at] = [1, 0];
  for (const w of words) {
    const all = w.reduce((n, c) => n + c, 0);
    if (at && at + 0.45 + all <= room) at += 0.45 + all;
    else {
      if (at) [lines, at] = [lines + 1, 0];
      if (all <= room) at = all;
      else for (const c of w) if (at && at + c > room - 1) [lines, at] = [lines + 1, c]; else at += c;
    }
  }
  return lines;
}
/** 칸(mm)에 다 들어가는 글자 높이(mm): most에서 줄여 간다. one이면 줄을 바꾸지 않는 칸(CSS nowrap) */
export function fitText(s: string, width: number, height: number, most: number, one = false): number {
  const words = (one ? [s] : s.trim().split(/[ \t\r\n]+/)).map((w) => [...w].map(wide));
  for (let size = Math.min(most, height / 1.2); ; size *= 0.94) {
    const room = width / size;
    if (one ? words[0]!.reduce((n, c) => n + c, 0) <= room : linesOf(words, room) * 1.2 * size <= height + 1e-9) return size;
  }
}
const mmText = (v: number): string => `${+v.toFixed(3)}mm`;
/** 앞에서 보이는 윤곽·구멍·홈(573차: 접시 자리와 V홈 등의 입구도)의 길(파일 단위, 왼쪽 아래가 0, 0 — y는 위로) */
function outlinePath(loops: readonly PlateLoop[]): string {
  const n = (v: number): string => String(+v.toFixed(3));
  const at = ([x, y]: readonly [number, number]): string => `${n(x)} ${n(-y)}`;
  return loops
    .filter((l) => /^(OUTLINE$|HOLES$|POCKET|DRILL|SINK|VEE|DOVETAIL|TSLOT)/.test(l.layer))
    .flatMap((l) =>
      l.segs.map((s) => {
        if (s.kind === 'line') return `M${at(s.a)}L${at(s.b)}`;
        const { c, r } = s;
        if (s.kind === 'circle') return `M${at([c[0] - r, c[1]])}a${n(r)} ${n(r)} 0 1 0 ${n(2 * r)} 0a${n(r)} ${n(r)} 0 1 0 ${n(-2 * r)} 0`;
        // 호는 반시계(y가 위) → 그림에서는 sweep 0
        const p = (t: number): [number, number] => [c[0] + r * Math.cos(t), c[1] + r * Math.sin(t)];
        const span = (((s.to - s.from) % (2 * Math.PI)) + 2 * Math.PI) % (2 * Math.PI);
        return `M${at(p(s.from))}A${n(r)} ${n(r)} 0 ${span > Math.PI ? 1 : 0} 0 ${at(p(s.to))}`;
      }),
    )
    .join('');
}

/** 이름표 하나의 글(그림 빼고) */
export interface LabelText {
  no: string;
  nth: string;
  name: string;
  size: string;
  mats: string;
  grain: boolean;
  /** 그림이 될 줄 */
  row: number;
}
export function labelTexts({ rows }: Pick<PlateList, 'rows'>, u: UnitsDisplay, free: (row: number) => boolean): LabelText[] {
  const { per, name: unit } = plainUnit(u);
  const n = (mm: number): string => fmtNum(mm / per, 1 + Math.ceil(Math.log10(per)));
  const plain = (s: string): string => (isAppName(s) ? uiText(s) : isolateText(s));
  return rows.flatMap((r, row) => {
    const same = { no: String(row + 1), size: `${r.size.map(n).join(' × ')} ${unit}`, mats: r.mats.map(plain).join(' / '), grain: !free(row), row };
    return Array.from({ length: r.count }, (_, k) => ({ ...same, nth: `${fmtCount(k + 1)}/${fmtCount(r.count)}`, name: plain(r.names[r.who?.[k] ?? 0]!) }));
  });
}
/** 이름표 하나: 칸의 크기에 맞춘 상자들. 넓으면 그림이 오른쪽, 높으면 아래 */
function labelNode(t: LabelText, w: number, ht: number): HTMLElement {
  const pad = Math.min(2, 0.07 * Math.min(w, ht));
  const [W, H] = [w - 2 * pad, ht - 2 * pad];
  const flat = W >= 1.3 * H;
  const [tw, th] = flat ? [0.63 * W, H] : [W, 0.58 * H];
  const box = (cls: string, x: number, y: number, bw: number, bh: number, size: number, ...kids: (Node | string)[]): HTMLElement =>
    h('div', { class: cls, style: `left:${mmText(pad + x)};top:${mmText(pad + y)};width:${mmText(bw)};height:${mmText(bh)};font-size:${mmText(size)}` }, ...kids);
  const text = (cls: string, y: number, share: number, most: number, s: string, one = false): HTMLElement | null => (s ? box(cls, 0, y * th, tw, share * th, fitText(s, tw, share * th, most * th, one), s) : null);
  const no = fitText(`${t.no} ${t.nth}`, tw, 0.28 * th, 0.24 * th, true);
  const [fx, fy, fw, fh] = flat ? [tw + 0.03 * W, 0, 0.34 * W, H] : [0, th + 0.03 * H, W, 0.39 * H];
  const grain = t.grain ? Math.min(0.17 * fh, 3.2) : 0;
  const pic = box('label-pic', fx, fy, fw, fh - grain, 1);
  const use = `<svg aria-hidden="true"><use href="#label-shape-${t.row}"/></svg>`;
  pic.innerHTML = use;
  return h(
    'div',
    { class: 'label', style: `width:${mmText(w)};height:${mmText(ht)}` },
    box('label-no', 0, 0, tw, 0.28 * th, no, h('b', {}, t.no), ` ${t.nth}`),
    text('label-name', 0.3, 0.34, 0.16, t.name),
    text('label-size', 0.66, 0.16, 0.13, t.size, true),
    text('label-mats', 0.83, 0.17, 0.1, t.mats),
    pic,
    grain ? box('label-grain', fx, fy + fh - grain, fw, grain, 0.8 * grain, `← ${uiText('결')} →`) : null,
  );
}
/** 윤곽 그림을 한 번씩만 적은 것. use로 부른 그림에는 바깥 조상을 적은 CSS 규칙이 닿지 않아 선은 속성으로 적는다 */
function shapesNode(shapes: readonly (readonly PlateLoop[])[], rows: readonly number[], list: Pick<PlateList, 'rows' | 'unit'>): HTMLElement {
  const per = list.unit === 'in' ? 25.4 : 1;
  const el = h('div', { class: 'label-shapes', 'aria-hidden': 'true' });
  const all = rows.map((row) => {
    const [l, w] = list.rows[row]!.size.map((v) => v / per) as [number, number];
    const m = 0.01 * l;
    return `<symbol id="label-shape-${row}" viewBox="${[-m, -w - m, l + 2 * m, w + 2 * m].map((v) => +v.toFixed(3)).join(' ')}"><path fill="none" stroke="#000" vector-effect="non-scaling-stroke" d="${outlinePath(shapes[row] ?? [])}"/></symbol>`;
  });
  // 줄 번호와 좌표뿐이다(파일 글 없음)
  const svg = `<svg width="0" height="0">${all.join('')}</svg>`;
  el.innerHTML = svg;
  return el;
}
/** 인쇄할 쪽들. 종이 가운데에 칸을 놓고, 첫 장은 skip칸을 비운다 */
export function labelSheet(texts: readonly LabelText[], shapes: readonly (readonly PlateLoop[])[], list: Pick<PlateList, 'rows' | 'unit'>, p: LabelPaper): HTMLElement {
  const [w, tall] = PAPERS[p.paper]!;
  const [x0, y0] = [(w - p.cols * p.width - (p.cols - 1) * p.gapX) / 2, (tall - p.rows * p.height - (p.rows - 1) * p.gapY) / 2];
  const sheet = h('div', { class: 'print-sheet print-labels', 'aria-hidden': 'true', 'data-i18n-skip': '', translate: 'no' }, h('style', {}, `@page{size:${w}mm ${tall}mm;margin:0}`), shapesNode(shapes, [...new Set(texts.map((t) => t.row))], list));
  let page: HTMLElement | null = null;
  const room = p.cols * p.rows;
  texts.forEach((t, i) => {
    const k = (i + p.skip) % room;
    // 마지막 쪽 뒤에 빈 쪽이 나오지 않게 종이보다 조금 낮게
    if (!page || !k) sheet.append((page = h('div', { class: 'label-page', style: `width:${w}mm;height:${tall - 0.5}mm` })));
    const el = labelNode(t, p.width, p.height);
    el.style.left = mmText(x0 + (k % p.cols) * (p.width + p.gapX));
    el.style.top = mmText(y0 + Math.floor(k / p.cols) * (p.height + p.gapY));
    page.append(el);
  });
  return sheet;
}

export class LabelView {
  private readonly unit: 'mm' | 'in';
  private list: PlateList | null = null;
  private shapes: readonly (readonly PlateLoop[])[] = [];

  constructor(
    private readonly d: SkpDoc,
    /** 재단 배치에서 돌려도 되게 한 부품인가 */
    private readonly free: (row: number) => boolean,
  ) {
    this.unit = ['in', 'ft', 'yd'].includes(plainUnit(d.units).name) ? 'in' : 'mm';
  }

  set(list: PlateList | null, shapes: readonly (readonly PlateLoop[])[] = []): void {
    this.list = list;
    this.shapes = shapes;
  }

  /** 칸의 값(mm). 쓸 수 없으면 그 칸과 까닭 */
  private read(): LabelPaper | { field: Field; why: string } {
    const v = typed[this.unit];
    const comma = usesDecimalComma(document.documentElement.lang);
    const p: LabelPaper = { paper: v.paper, cols: 0, rows: 0, width: 0, height: 0, gapX: 0, gapY: 0, skip: 0 };
    for (const field of ['cols', 'rows'] as const) {
      const s = v[field].normalize('NFKC').trim();
      if (!/^\d{1,3}$/.test(s) || !Number(s)) return { field, why: '1부터 999까지의 정수를 넣으세요.' };
      p[field] = Number(s);
    }
    for (const field of LENGTHS) {
      const size = field === 'width' || field === 'height';
      const mm = nestLength(size ? 'length' : 'trim', v[field], this.unit, comma);
      if (mm === null) return { field, why: size ? '0보다 큰 길이를 넣으세요.' : '0이거나 0보다 큰 길이를 넣으세요.' };
      p[field] = mm;
    }
    const [w, tall] = PAPERS[p.paper]!;
    if (p.cols * p.width + (p.cols - 1) * p.gapX > w + 0.01) return { field: 'width', why: '이름표가 종이의 너비를 넘습니다. 칸 수나 너비를 줄이세요.' };
    if (p.rows * p.height + (p.rows - 1) * p.gapY > tall + 0.01) return { field: 'height', why: '이름표가 종이의 높이를 넘습니다. 칸 수나 높이를 줄이세요.' };
    const skip = v.skip.normalize('NFKC').trim() || '0';
    if (!/^\d+$/.test(skip) || Number(skip) >= p.cols * p.rows) return { field: 'skip', why: `0부터 ${fmtCount(p.cols * p.rows - 1)}까지의 정수를 넣으세요.` };
    p.skip = Number(skip);
    return p;
  }

  render(body: HTMLElement): void {
    const list = this.list;
    if (!list) return;
    const v = typed[this.unit];
    const texts = labelTexts(list, this.d.units, this.free);
    const form = h('form', { class: 'nest-form label-form', novalidate: true });
    const error = h('p', { class: 'nest-error', id: 'label-error', role: 'alert', hidden: true });
    const sum = h('p', { class: 'cmp-status label-sum', role: 'status' });
    const show = h('div', { class: 'label-show', 'aria-hidden': 'true', 'data-i18n-skip': '' });
    const calm = (): void => {
      error.hidden = true;
      for (const x of form.querySelectorAll('[aria-invalid]')) {
        x.removeAttribute('aria-invalid');
        x.removeAttribute('aria-describedby');
      }
    };
    let last = '';
    /** 몇 장인지와 첫 이름표의 본 */
    const update = (): void => {
      const p = this.read();
      show.replaceChildren();
      const said = 'why' in p ? '' : `이름표 ${fmtCount(texts.length)}장 · 종이 ${fmtCount(Math.ceil((p.skip + texts.length) / (p.cols * p.rows)))}장`;
      // 같은 글을 다시 넣으면 화면 읽기가 거듭 읽는다(칸의 글은 번역층이 바꾸므로 넣은 글과 견준다)
      if (said !== last) sum.textContent = last = said;
      if ('why' in p || !texts.length) return;
      // 탭의 폭(약 72 mm)보다 넓은 이름표는 줄여 보인다
      const k = Math.min(1, 72 / p.width);
      const el = labelNode(texts[0]!, p.width, p.height);
      el.style.transform = `scale(${+k.toFixed(4)})`;
      show.style.height = mmText(p.height * k);
      show.append(shapesNode(this.shapes, [texts[0]!.row], list), el);
    };
    const cell = (f: Field, name: string): HTMLElement => {
      const input = h('input', { type: 'text', class: 'nest-input', 'data-label': f, autocomplete: 'off', autocapitalize: 'off', autocorrect: 'off', spellcheck: 'false', enterkeyhint: 'go' });
      input.value = v[f];
      input.addEventListener('input', () => {
        v[f] = input.value;
        calm();
        update();
      });
      return h('label', { class: 'nest-field' }, h('span', {}, name), input);
    };
    const paper = h('select', { class: 'nest-input', 'data-label': 'paper' }, ...Object.entries(PAPERS).map(([value, [, , name]]) => h('option', { value }, name)));
    paper.value = v.paper;
    paper.addEventListener('change', () => {
      v.paper = paper.value;
      calm();
      update();
    });
    const u = this.unit;
    form.append(
      h('div', { class: 'nest-fields' }, h('label', { class: 'nest-field' }, h('span', {}, '종이'), paper), cell('skip', '첫 장에서 비울 칸'), cell('cols', '가로 칸 수'), cell('rows', '세로 칸 수'), cell('width', `이름표 너비(${u})`), cell('height', `이름표 높이(${u})`), cell('gapX', `가로 사이(${u})`), cell('gapY', `세로 사이(${u})`)),
      error,
      sum,
      show,
      h('div', { class: 'file-acts' }, h('button', { class: 'mini-btn label-go', type: 'submit' }, '인쇄')),
    );
    form.addEventListener('submit', (e) => {
      e.preventDefault();
      const p = this.read();
      if ('why' in p) {
        const input = form.querySelector<HTMLInputElement>(`[data-label="${p.field}"]`)!;
        error.replaceChildren(p.why);
        error.hidden = false;
        input.setAttribute('aria-invalid', 'true');
        input.setAttribute('aria-describedby', error.id);
        input.focus();
        input.select();
      } else printPages(labelSheet(texts, this.shapes, list, p));
    });
    update();
    body.append(
      groupSection(
        '이름표 인쇄',
        h(
          'div',
          { class: 'nest labels' },
          hint('부품 하나마다 이름표를 한 장씩 만듭니다. 번호는 「부품」 목록·DXF·CSV·재단 배치와 같고, 그 옆은 같은 부품 가운데 몇째인지입니다. 윤곽은 DXF와 같은 쪽에서 본 모양입니다.'),
          hint('결은 부품의 긴 쪽으로 적습니다. 「원판에 앉히기」에서 돌려도 되게 한 부품에는 적지 않습니다.'),
          form,
          hint('종이의 가운데에 놓으므로 마주 보는 여백이 서로 같은 이름표 용지에 맞습니다. 처음 값은 정해 둔 것이니 쓰는 용지에 맞게 고치고, 인쇄 창에서 배율은 100%, 여백은 없음으로 두세요.'),
        ),
      ),
    );
  }
}
