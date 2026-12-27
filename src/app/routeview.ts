/**
 * 624차: 「원판에 앉히기」의 「라우터 프로그램」(누를 때 받는 조각) — 공구와 고른 것을 넣으면 배치한 원판마다 G코드를 짓고, 공구의 길을 그려 보이고, 프로그램과 세팅 종이를 낸다. 셈은 routejob.ts, 값의 기억은 routestore.ts다.
 * 전에는 배치 DXF를 다른 프로그램에 넣어 구멍과 홈, 따내기의 깊이와 공구를 부품마다 다시 짜야 했다.
 *
 * - 공구와 이송, 깊이는 비어 있다. 앱이 짐작하지 않고, 비어 있으면 무엇이 비었는지 말한다. 지을 수 없는 원판은 까닭을 말하고 짓지 않는다
 * - 잰 두께는 묶음마다 넣고 기억하지 않는다. 나머지는 이 브라우저에 기억한다
 * - 앱은 클램프와 진공의 자리, 공구를 물린 길이를 모른다: 처음에는 허공에서 돌려 보라고 화면과 종이, 프로그램의 머리에 적는다
 * - 원판이 많아도 화면이 멈추지 않게 나눠 셈하고, 값을 고치면 하던 셈은 버린다
 */
import { CHANGES, type Gcode, NOTES } from '../convert/gcode';
import { pathOf, type RouteStop, type RouteWhat } from '../convert/route';
import { buildZip } from '../convert/zip';
import { pace } from './apartmesh';
import { safeStorage } from './backdrop';
import type { SkpDoc } from './doc';
import { h } from './dom';
import { downloadBlob, printPages } from './exporter';
import { fileText as F, joinMixed, mix, type Mixed } from './filetext';
import { fmtCount, fmtNum } from './format';
import { mixNodes, mixText, uiText } from './i18n';
import { moreBtn } from './more';
import { readPrice } from './money';
import { hint } from './panel';
import { noOf, noTextOf, SITE } from './partno';
import { nameOf, num } from './partscsv';
import { held } from './press';
import { loadPaper } from './paperstore';
import { PAPERS } from './printscale';
import { askOf, fieldsOf, type Lack, needsOf, partOf, type Program, programsOf, type RouteInput, type ToolField, type Undone } from './routejob';
import { CORNER_NAMES, lookSvg, routePages, type RouteSheet, routeStyle, routeSvg } from './routepaper';
import { type BookTool, editRoute, EXTS, freshTool, holePick, loadRoute, type N, pickHole, type RouteBook, TOPS } from './routestore';
import { DEFAULT_UNITS, parseLength, usesDecimalComma } from './units';

export interface RouteHost {
  /** 지금의 배치(없으면 null) */
  input(): RouteInput | null;
  /** 프로그램을 받았다(셀 때는 배치 DXF와 한 갈래다) */
  track(): void;
  /** 여러 현장의 모음인가(id가 겹치지 않게) */
  pool: boolean;
}
const SKIP = { 'data-i18n-skip': '' };
/** 한 번에 보이는 프로그램의 수 */
const SHOWN = 6;
const FIELD_NAMES: Readonly<Record<ToolField, string>> = { d: '지름', flute: '날 길이', rpm: '회전수', feed: '깎는 이송', plunge: '내려가는 이송', step: '한 번에 파는 깊이', tip: '뾰족한 끝의 길이' };
const WHATS: Readonly<Record<RouteWhat, string>> = { hole: '구멍', pocket: '홈과 막힌 따내기', inner: '뚫린 따내기', outer: '바깥 자르기' };
const LACKS: Readonly<Record<Lack['why'], string>> = {
  nothing: '깎을 부품이 없습니다. 이미 자른 부품은 뺍니다.', old: '구멍과 홈의 자리를 담지 않은 모음이 있습니다. 그 현장의 파일을 다시 더하세요.', tools: '공구를 넣으세요.', cut: '바깥과 뚫린 따내기를 자를 끝밀을 고르세요.', pocket: '홈과 막힌 따내기를 팔 끝밀을 고르세요.',
  aside: '한 번에 옆으로 옮기는 폭을 넣으세요.', half: '한 번에 옆으로 옮기는 폭은 공구 지름의 절반까지입니다.', through: '받침판에 들어가는 깊이를 넣으세요. 들어가지 않으면 0입니다.', safe: '안전 높이를 넣으세요.', hold: '부품이 움직이지 않게 남길 것의 크기를 넣으세요.', thin: '남길 다리나 겹이 판보다 두껍습니다.',
  hole: '무엇으로 뚫을지 고르세요', blank: '빈 칸을 채우세요', twice: '같은 번호의 공구가 둘 있습니다', thick: '원판을 잰 두께를 넣으세요', far: '잰 두께가 그린 두께와 너무 다릅니다. 다른 원판의 것이 아닌지 보세요',
};
const STOPS: Readonly<Record<RouteStop['why'], string>> = {
  size: '재단 크기를 셈하지 못해 자르는 윤곽이 없습니다', lost: '윤곽이나 홈의 고리를 읽지 못했습니다', close: '부품 사이가 공구보다 좁습니다. 「톱날 폭」을 공구의 지름 이상으로 하고 다시 배치하세요', reach: '비스듬히 트인 홈을 끝까지 파면 공구가 옆 부품에 닿습니다. 「톱날 폭」을 이만큼 더 넓히고 다시 배치하세요',
  narrow: '공구가 들어가지 않는 좁은 데가 있습니다', sharp: '뾰족한 안쪽 귀에 살이 남습니다. 「공구보다 뾰족한 안쪽 귀」에서 어떻게 할지 고르세요', flute: '날이 파는 깊이보다 짧습니다', tip: '드릴의 끝이 반대쪽으로 나옵니다', deep: '잰 두께로는 홈이나 막힌 구멍이 반대쪽까지 뚫립니다', fit: '구멍의 지름과 맞지 않습니다', tabs: '다리를 둘 자리가 모자랍니다. 수나 폭을 줄이세요',
  hole: LACKS.hole, pocket: LACKS.pocket, cut: LACKS.cut, aside: LACKS.aside,
};
const UNDONE: Readonly<Record<keyof Undone, string>> = { bore: '옆면 구멍', slot: '옆면 홈', side: '옆면의 그 밖의 가공', sink: '접시 자리', groove: 'V홈 · 주먹장 홈 · T홈', slope: '비스듬한 옆면(가장 바깥 크기로 자름)', tilt: '비스듬히 깎인 데', cavity: '속이 빈 데', unread: '크기를 읽지 못한 구멍이나 홈', skip: '뚫지 않기로 한 구멍', down: '아래를 보는 면의 구멍과 홈' };
/** 있는지만 아는 것 */
const PLAIN: ReadonlySet<keyof Undone> = new Set(['side', 'slope', 'tilt', 'cavity']);
const HOLD_NAMES = { tabs: '다리를 남기기', skin: '얇은 겹을 남기기', none: '남기지 않기' } as const;
const SHARP_NAMES = { stop: '그런 원판은 짓지 않기', leave: '공구의 둥글기만큼 남기기', bone: '귀를 더 파기' } as const;
const CHANGE_NAMES = { m6g43: 'T · M6 · G43 H', m6: 'T · M6', stop: '멈추고(M0) 손으로 바꾸기', split: '공구마다 파일을 나누기' } as const;
const AIR = '처음에는 Z를 원판 위로 올려 허공에서 움직여 보세요. 클램프와 진공의 자리, 공구를 물린 길이는 앱이 모릅니다.';
const NOTES_TEXT = [AIR, '원점과 Z의 0을 종이에 적힌 자리에 맞췄는지, 공구의 번호와 지름이 표와 같은지 보세요.', '원판의 두께를 재서 넣은 값과 같은지 보세요.'] as const;

/** 저마다 옮겨 가운뎃점으로 잇는다: 이은 글을 통째로 옮기면 가운데 조각이 남는다 */
const listed = (l: readonly Mixed[]): ReturnType<typeof F> => F(l.map((m) => mixText(m)).join(' · '));

export class RouteView {
  private readonly unit: 'mm' | 'in';
  private book: RouteBook;
  private readonly real = new Map<string, number>();
  private readonly bad = new Map<string, string>();
  private readonly folds: Record<string, boolean> = {};
  private body: HTMLElement | null = null;
  private live: HTMLElement | null = null;
  private lost = false;
  private job: object | null = null;
  private failed = false;
  private shown = SHOWN;
  private said: Mixed = [];
  /** 지은 것과 그것을 지은 바탕 */
  private made: { sign: string; programs: Program[]; ask: ReturnType<typeof askOf>; input: RouteInput } | null = null;

  constructor(private readonly host: RouteHost, private readonly d: SkpDoc, unit: 'mm' | 'in') {
    this.unit = unit;
    this.book = loadRoute(safeStorage());
  }
  private get comma(): boolean {
    return usesDecimalComma(document.documentElement.lang);
  }
  private get per(): number {
    return this.unit === 'in' ? 25.4 : 1;
  }
  /** 화면의 길이 */
  private n(mm: number): string {
    return fmtNum(mm / this.per, this.unit === 'in' ? 3 : 1);
  }
  private long(mm: number): string {
    return `${this.n(mm)} ${this.unit}`;
  }
  private get id(): string {
    return this.host.pool ? 'pool-route-error' : 'route-error';
  }

  // ───────────────────────── 칸 ─────────────────────────

  private edit(set: (b: RouteBook) => void, again?: string): void {
    this.lost = !editRoute(safeStorage(), set);
    this.book = loadRoute(safeStorage());
    this.said = [];
    if (again) this.refold(again);
    this.redraw();
  }
  /** kind — long: 길이(mm), feed: 이송, plain: 수, count: 정수. zero: 0도 된다 */
  private cell(key: string, name: Mixed, value: N, kind: 'long' | 'feed' | 'plain' | 'count', most: number, set: (v: N) => void, zero = false): HTMLElement {
    const x = h('input', { type: 'text', inputmode: kind === 'count' ? 'numeric' : kind === 'long' ? 'text' : 'decimal', class: 'nest-input', 'data-route': key, maxlength: '14', autocomplete: 'off', autocapitalize: 'off', spellcheck: 'false', enterkeyhint: 'done', ...(this.bad.has(key) ? { 'aria-invalid': 'true', 'aria-describedby': this.id } : {}) });
    const per = kind === 'long' || kind === 'feed' ? this.per : 1;
    x.value = value === null ? '' : num(value / per, kind === 'long' ? 4 : 1, this.comma);
    x.addEventListener('change', () => {
      const typed = x.value.trim();
      const got = !typed ? null : kind === 'long' ? parseLength(typed, { ...DEFAULT_UNITS, lengthUnit: this.unit === 'in' ? 'inch' : 'mm' }, this.comma) : ((v) => (v === null ? null : Number(v) * per))(readPrice(typed, this.comma));
      const small = got === null || (zero ? got < 0 : got <= 0);
      const why = !typed ? '' : small ? (zero ? '값을 읽지 못했습니다. 0이나 0보다 큰 수를 넣으세요.' : '값을 읽지 못했습니다. 0보다 큰 수를 넣으세요.') : got! > most || (kind === 'count' && !Number.isInteger(got)) ? (kind === 'count' ? `1부터 ${fmtCount(most)}까지의 정수를 넣으세요.` : `${fmtCount(Math.floor(most / per))}보다 크지 않은 수를 넣으세요.`) : '';
      if (why) { this.bad.set(key, why); x.setAttribute('aria-invalid', 'true'); x.setAttribute('aria-describedby', this.id); } else { this.bad.delete(key); x.removeAttribute('aria-invalid'); x.removeAttribute('aria-describedby'); }
      this.tellBad();
      if (!why) set(got);
    });
    return h('label', { class: 'nest-field' }, h('span', SKIP, ...mixNodes(name)), x);
  }
  private tellBad(): void {
    const error = this.body?.querySelector<HTMLElement>(`#${this.id}`);
    const [first] = this.bad.values();
    if (error) { error.hidden = !first; error.textContent = first ? uiText(first) : ''; }
  }
  private select(key: string, name: Mixed, options: readonly (readonly [string, Mixed])[], value: string, set: (v: string) => void): HTMLElement {
    const x = h('select', { class: 'nest-input', 'data-route': key }, ...options.map(([v, text]) => h('option', { value: v, ...SKIP }, mixText(text))));
    x.value = value;
    x.addEventListener('change', () => set(x.value));
    return h('label', { class: 'nest-field' }, h('span', SKIP, ...mixNodes(name)), x);
  }
  private check(key: string, name: string, on: boolean, set: (v: boolean) => void): HTMLElement {
    const x = h('input', { type: 'checkbox', 'data-route': key });
    x.checked = on;
    x.addEventListener('change', () => set(x.checked));
    return h('label', { class: 'prow opt' }, x, h('span', { class: 'name' }, name));
  }
  private button(key: string, name: string, run: () => void, more: Record<string, string> = {}): HTMLButtonElement {
    const b = h('button', { class: 'mini-btn', type: 'button', 'data-route': key, ...more }, name);
    b.addEventListener('click', run);
    return b;
  }
  private readonly fills = new Map<string, () => (Node | string)[]>();
  private fold(id: string, title: string, open: boolean, fill: () => (Node | string)[]): HTMLElement {
    this.fills.set(id, fill);
    const el = h('details', { class: 'nest-turns', open: this.folds[id] ?? open }, h('summary', { 'data-route': `fold-${id}` }, title), h('div', { 'data-route-part': id }, ...fill()));
    el.addEventListener('toggle', () => { this.folds[id] = el.open; });
    return el;
  }
  /** 칸 묶음 하나만 다시 그리고, 앞의 칸으로 돌아간다 */
  private refold(id: string): void {
    if (held(this.fills.get(id)!, () => this.refold(id))) return;
    const el = this.body?.querySelector<HTMLElement>(`[data-route-part="${id}"]`);
    if (!el) return;
    const old = document.activeElement as HTMLElement | null;
    const at = old && el.contains(old) ? old.dataset.route : undefined;
    el.replaceChildren(...this.fills.get(id)!());
    if (at) (el.querySelector<HTMLElement>(`[data-route="${at}"]`) ?? el.querySelector<HTMLElement>('button'))?.focus({ preventScroll: true });
  }

  /** 칸의 이름과 단위 */
  private named(name: string, unit: string = this.unit): Mixed {
    return mix`${F(uiText(name))}(${F(unit)})`;
  }
  private feedUnit(): Mixed {
    return [this.unit === 'in' ? 'in/분' : 'mm/분'];
  }
  private toolName(t: BookTool): Mixed {
    // 세 조각을 빈칸으로 이으면 가운데 글이 옮겨지지 않는다
    return [F([`T${t.no ?? '?'}`, uiText(t.kind === 'drill' ? '드릴' : '끝밀'), ...(t.d === null ? [] : [this.long(t.d)])].join(' '))];
  }
  private toolsForm(): (Node | string)[] {
    const { tools } = this.book;
    const row = (t: BookTool, i: number): HTMLElement => {
      const own = (set: (x: BookTool) => void, again = false): void => { this.edit((b) => set(b.tools[i]!), again ? 'tools' : undefined); this.refold('works'); };
      const cell = (f: ToolField): HTMLElement => {
        const kind = f === 'rpm' ? 'plain' : f === 'feed' || f === 'plunge' ? 'feed' : 'long';
        return this.cell(`tool-${i}-${f}`, this.named(FIELD_NAMES[f], kind === 'plain' ? uiText('번/분') : kind === 'feed' ? mixText(this.feedUnit()) : this.unit), t[f], kind, TOPS[f], (v) => own((x) => { x[f] = v; }), f === 'tip');
      };
      const del = this.button(`tool-${i}-del`, '지우기', () => {
        for (const k of [...this.bad.keys()]) if (k.startsWith('tool-')) this.bad.delete(k);
        this.tellBad();
        this.edit((b) => { b.tools.splice(i, 1); }, 'tools');
        this.refold('works');
        (this.body?.querySelector<HTMLElement>(`[data-route="tool-${i}-del"]`) ?? this.body?.querySelector<HTMLElement>('[data-route="add-mill"]'))?.focus({ preventScroll: true });
      }, { 'aria-label': mixText(joinMixed([this.toolName(t), [F(uiText('지우기'))]])), 'data-i18n-keep': 'aria-label' });
      return h('fieldset', { class: 'nest-lot route-tool' }, h('legend', SKIP, ...mixNodes([t.kind === 'drill' ? '드릴' : '끝밀'])), h('div', { class: 'nest-fields' },
        this.cell(`tool-${i}-no`, ['공구 번호(T)'], t.no, 'count', TOPS.no, (v) => own((x) => { x.no = v; })),
        ...fieldsOf(t.kind).map(cell), ...(t.kind === 'mill' ? [this.cell(`tool-${i}-ramp`, this.named('비스듬히 들어가는 각', '°'), t.ramp ?? null, 'plain', TOPS.ramp, (v) => own((x) => { if (v === null) delete x.ramp; else x.ramp = v; }))] : [])), h('div', { class: 'file-acts' }, del));
    };
    const add = (kind: BookTool['kind']): void => {
      const no = tools.reduce((m, t) => Math.max(m, t.no ?? 0), 0) + 1;
      this.edit((b) => { b.tools.push(freshTool(kind, Math.min(no, TOPS.no))); }, 'tools');
      this.refold('works');
      this.body?.querySelector<HTMLElement>(`[data-route="tool-${this.book.tools.length - 1}-d"]`)?.focus();
    };
    return [
      ...tools.map(row),
      h('div', { class: 'file-acts' }, this.button('add-mill', '끝밀 더하기', () => add('mill')), this.button('add-drill', '드릴 더하기', () => add('drill'))),
      hint('쓰는 공구의 자료에 적힌 값을 넣으세요. 날 길이는 자루가 판에 닿지 않고 들어가는 깊이이고, 뾰족한 끝의 길이는 드릴의 끝에서 제 지름이 되는 데까지입니다(평평하면 0). 뚫는 구멍은 그만큼 더 내려갑니다.'),
      hint('들어가는 각을 비우면 끝밀이 곧게 내려갑니다. 넣으면 길의 처음을 오가며 그 각으로 내려갑니다. 지름이 같은 끝밀로 뚫는 구멍은 각이 있어도 곧게 내려갑니다.'),
    ];
  }
  private worksForm(): (Node | string)[] {
    const input = this.host.input();
    if (!input) return [];
    const { book } = this;
    const needs = needsOf(input, this.partsOf(input));
    const mills = book.tools.filter((t) => t.kind === 'mill' && t.no !== null);
    const opts = (l: readonly BookTool[]): (readonly [string, Mixed])[] => l.map((t) => [String(t.no), this.toolName(t)] as const);
    const pick = (key: string, name: Mixed, l: readonly BookTool[], no: N, set: (v: N) => void, more: readonly (readonly [string, Mixed])[] = []): HTMLElement => {
      const all = [['', ['고르세요']] as const, ...opts(l), ...more];
      return this.select(key, name, all, all.some(([v]) => v === String(no ?? '')) ? String(no ?? '') : '', (v) => set(v === '' ? null : Number(v)));
    };
    return [
      ...(needs.holes.length ? [h('div', { class: 'nest-fields route-holes' }, ...needs.holes.map((x, i) => pick(`hole-${i}`, [F(`${uiText(x.through ? '관통 구멍' : '막힌 구멍')} ${this.long(x.d)} × ${fmtCount(x.count)}`)],
        book.tools.filter((t) => t.no !== null && t.d !== null && (t.kind === 'drill' ? Math.abs(t.d - x.d) <= 0.1 : t.d <= x.d + 0.1)), holePick(book, x.d, x.through), (v) => this.edit((b) => pickHole(b, x.d, x.through, v)), [['0', ['뚫지 않음']]])))] : []),
      h('div', { class: 'nest-fields' },
        ...(needs.pocket ? [pick('pocket', ['홈과 막힌 따내기'], mills, book.pocket, (v) => this.edit((b) => { b.pocket = v; }))] : []),
        pick('cut', ['뚫린 따내기와 바깥'], mills, book.cut, (v) => this.edit((b) => { b.cut = v; })),
        this.cell('aside', this.named('한 번에 옆으로 옮기는 폭'), book.aside, 'long', TOPS.aside, (v) => this.edit((b) => { b.aside = v; }))),
      hint('구멍에는 지름이 같은 드릴이나, 구멍보다 작은 끝밀을 고릅니다. 끝밀은 구멍의 둘레를 돌아 팝니다. 막힌 구멍은 그린 깊이까지 드릴의 제 지름이 들어갑니다.'),
    ];
  }
  private setupForm(): (Node | string)[] {
    const input = this.host.input();
    if (!input) return [];
    const { book } = this;
    const { lots } = needsOf(input, this.partsOf(input));
    return [
      h('div', { class: 'nest-fields route-lots' }, ...lots.map((x, i) => this.cell(`thick-${i}`, joinMixed([this.named('잰 두께'), x.what]), this.real.get(x.key) ?? null, 'long', 500, (v) => { if (v === null) this.real.delete(x.key); else this.real.set(x.key, v); this.redraw(); }))),
      hint('원판을 재서 넣으세요. 원판마다 달라 기억하지 않습니다. 홈의 깊이는 윗면에서 그린 그대로이고, 뚫는 깊이만 잰 두께를 따릅니다.'),
      h('div', { class: 'nest-fields' },
        this.select('corner', ['원점의 귀'], Object.entries(CORNER_NAMES).map(([v, s]) => [v, [s]] as const), book.corner, (v) => this.edit((b) => { b.corner = v as RouteBook['corner']; })),
        this.select('axis', ['원판의 긴 쪽'], [['x', ['X 방향으로 놓음']], ['y', ['Y 방향으로 놓음']]], book.axis, (v) => this.edit((b) => { b.axis = v as RouteBook['axis']; })),
        this.select('zero', ['Z의 0'], [['top', ['원판의 윗면']], ['table', ['받침판의 윗면']]], book.zero, (v) => this.edit((b) => { b.zero = v as RouteBook['zero']; })),
        this.cell('safe', this.named('안전 높이'), book.safe, 'long', TOPS.safe, (v) => this.edit((b) => { b.safe = v; })),
        this.cell('through', this.named('받침판에 들어가는 깊이'), book.through, 'long', TOPS.through, (v) => this.edit((b) => { b.through = v; }), true)),
      hint('안전 높이는 원판의 윗면에서 잽니다. 옮길 때마다 거기까지 들고, 거기에서부터 내려가는 이송으로 들어갑니다. 원판의 「긴 쪽」은 배치도의 가로 방향입니다.'),
    ];
  }
  private holdForm(): (Node | string)[] {
    const { book } = this;
    const long = (key: 'width' | 'thick' | 'under' | 'skin', name: string): HTMLElement => this.cell(key, this.named(name), book[key], 'long', TOPS[key], (v) => this.edit((b) => { b[key] = v; }));
    return [
      h('div', { class: 'nest-fields' },
        this.select('hold', ['부품이 움직이지 않게'], Object.entries(HOLD_NAMES).map(([v, s]) => [v, [s]] as const), book.hold, (v) => this.edit((b) => { b.hold = v as RouteBook['hold']; }, 'hold')),
        ...(book.hold === 'tabs' ? [this.cell('count', ['부품마다 다리의 수'], book.count, 'count', TOPS.count, (v) => this.edit((b) => { b.count = v; })), long('width', '다리의 폭'), long('thick', '다리의 두께'), long('under', '짧은 쪽이 이보다 작은 부품에만')] : book.hold === 'skin' ? [long('skin', '남길 겹의 두께')] : [])),
      hint(book.hold === 'tabs' ? '다리는 곧은 변에 고르게 두고, 옆 부품과 한 줄로 자르는 데에서는 함께 남깁니다. 크기를 비워 두면 모든 부품에 둡니다. 따낸 조각에도 둡니다.' : book.hold === 'skin' ? '바깥과 조각이 남는 따내기를 이 두께만 남기고 팝니다. 떼어 낸 뒤 손으로 다듬으세요.' : '다 잘린 부품과 조각은 날에 걸려 튈 수 있습니다. 진공으로 작은 것까지 잡히는지 보세요.'),
      h('div', { class: 'nest-fields' },
        this.select('sharp', ['공구보다 뾰족한 안쪽 귀'], Object.entries(SHARP_NAMES).map(([v, s]) => [v, [s]] as const), book.sharp, (v) => this.edit((b) => { b.sharp = v as RouteBook['sharp']; })),
        this.select('climb', ['깎는 쪽'], [['1', ['내려 깎기']], ['0', ['올려 깎기']]], book.climb ? '1' : '0', (v) => this.edit((b) => { b.climb = v === '1'; }))),
      hint('돌아가는 공구는 뾰족한 안쪽 귀를 끝까지 파지 못합니다. 「귀를 더 파기」는 끼우는 판이 들어가게 귀를 공구의 둥글기만큼 지나 팝니다. 내려 깎기는 바깥을 시계 방향으로 돕니다(오른쪽으로 도는 공구).'),
    ];
  }
  private textForm(): (Node | string)[] {
    const { book } = this;
    return [
      h('div', { class: 'nest-fields' },
        this.select('unit', ['프로그램의 단위'], [['mm', ['mm(G21)']], ['in', ['in(G20)']]], book.unit ?? this.unit, (v) => this.edit((b) => { b.unit = v as 'mm' | 'in'; })),
        this.select('change', ['공구 바꾸기'], CHANGES.map((v) => [v, v === 'stop' || v === 'split' ? [CHANGE_NAMES[v]] : [F(CHANGE_NAMES[v])]] as const), book.change, (v) => this.edit((b) => { b.change = v as RouteBook['change']; })),
        this.select('note', ['설명의 꼴'], NOTES.map((v) => [v, [F(v === 'paren' ? '( )' : ';')]] as const), book.note, (v) => this.edit((b) => { b.note = v as RouteBook['note']; })),
        this.select('ext', ['파일의 끝 이름'], EXTS.map((v) => [v, [F(`.${v}`)]] as const), book.ext, (v) => this.edit((b) => { b.ext = v as RouteBook['ext']; }))),
      this.check('percent', '앞뒤에 % 적기', book.percent, (v) => this.edit((b) => { b.percent = v; })),
      this.check('lines', '원호 대신 짧은 곧은 줄로 적기', !book.arcs, (v) => this.edit((b) => { b.arcs = !v; })),
      hint('곧은 줄(G0 · G1)과 원호(G2 · G3, 가운데는 시작점에서 잰 것)만 씁니다. 구멍 사이클은 쓰지 않습니다. 컨트롤러의 자료와 견줘 고르세요.'),
    ];
  }

  // ───────────────────────── 셈 ─────────────────────────

  private cached: { input: RouteInput; parts: Map<number, ReturnType<typeof partOf>> } | null = null;
  private partsOf(input: RouteInput): Map<number, ReturnType<typeof partOf>> {
    if (this.cached?.input !== input) this.cached = { input, parts: new Map([...new Set(input.boards.flatMap((b) => [...b.seats, ...b.cut].map((s) => s.row)))].map((row) => [row, partOf(input, row)])) };
    return this.cached.parts;
  }
  /** 프로그램에 적을 부품의 번호: 아스키로만. 모은 현장은 앞에 현장의 차례를 붙인다 */
  private part(input: RouteInput, row: number): string {
    const no = noOf(input.rows, row);
    return no < SITE ? String(no) : `S${Math.floor(no / SITE)}-${no % SITE}`;
  }
  private async run(input: RouteInput, ask: ReturnType<typeof askOf>, sign: string): Promise<void> {
    const job = {};
    this.job = job;
    this.failed = false;
    const alive = (): boolean => this.job === job;
    try {
      const programs = await pace(programsOf(input, this.partsOf(input), ask, {
        head: (b, flip) => [flip ? `PART ${this.part(input, flip.row)} TURNED OVER LEFT TO RIGHT, QTY ${flip.count}` : `SHEET ${b.no}`],
        part: (row) => this.part(input, row),
      }), alive);
      if (!alive() || !programs) return;
      this.made = { sign, programs, ask, input };
    } catch (e) {
      console.error(e);
      if (!alive()) return;
      this.failed = true;
      this.made = null;
    }
    this.job = null;
    this.redraw();
  }
  /** 답이 달라졌는지 볼 글 */
  private sign(input: RouteInput): string {
    return JSON.stringify([this.book, [...this.real], input.boards.map((b) => [b.no, b.size, b.seats, b.cut])]);
  }

  // ───────────────────────── 답 ─────────────────────────

  /** 「무엇: 까닭 (수)」 */
  private told(head: readonly Mixed[], why: string, value = ''): Mixed {
    const said: Mixed = head.length ? mix`${listed(head)}: ${F(uiText(why))}` : [why];
    return value ? mix`${said} (${F(value)})` : said;
  }
  /** 부품의 번호 */
  private no(input: RouteInput, row: number): Mixed {
    return [`${noTextOf(input.rows, row)}번`];
  }
  private lackText(l: Lack): Mixed {
    const why = LACKS[l.why];
    switch (l.why) {
      case 'hole': return this.told([[l.through ? '관통 구멍' : '막힌 구멍'], [F(this.long(l.d))]], why);
      case 'blank': return this.told([[F(`T${l.no ?? '?'}`)]], why, l.fields.map((f) => uiText(FIELD_NAMES[f])).join(', '));
      case 'twice': return this.told([[F(`T${l.no}`)]], why);
      case 'thick': return this.told([l.what], why);
      case 'far': return this.told([l.what], why, `${this.long(l.real)} ≠ ${this.long(l.drawn)}`);
      default: return [why];
    }
  }
  private stopText(p: Program, x: RouteStop, input: RouteInput): Mixed {
    const tool = 'tool' in x ? this.book.tools[x.tool] : undefined;
    const head = [this.no(input, p.seats[x.seat]!), ...('other' in x ? [this.no(input, p.seats[x.other]!)] : []), ...('what' in x ? [[WHATS[x.what]]] : []), ...(tool ? [this.toolName(tool)] : [])];
    const value = x.why === 'close' ? `${this.long(Math.max(0, x.gap))} < ${this.long(x.need)}` : x.why === 'reach' ? this.long(Math.ceil(10 * x.by) / 10) : x.why === 'narrow' ? this.long(Math.round(10 * x.d) / 10) : x.why === 'sharp' ? this.long(x.by) : x.why === 'flute' ? `${this.long(tool?.flute ?? 0)} < ${this.long(x.need)}` : 'need' in x ? this.long(x.need) : 'd' in x ? this.long(x.d) : '';
    return this.told(head, STOPS[x.why], value);
  }
  /** 줄마다의 하지 않는 것 */
  private undoneText(p: Program, input: RouteInput): Mixed[] {
    return [...p.undone].map(([row, x]) => [listed([this.no(input, row), ...(Object.entries(x) as [keyof Undone, number][]).map(([k, n]): Mixed => [F(`${uiText(UNDONE[k])}${PLAIN.has(k) ? '' : ` × ${fmtCount(n)}`}`)])])]);
  }
  private leftText(p: Program, input: RouteInput): Mixed[] {
    return p.got.lefts.map((x) => [listed([this.no(input, p.seats[x.seat]!), [WHATS[x.what]], ['귀에 남는 살'], [F(`${this.long(x.by)} × ${fmtCount(x.count)}`)]])]);
  }
  private title(p: Program, input: RouteInput): Mixed {
    return p.flip ? joinMixed([[`${noTextOf(input.rows, p.flip.row)}번 부품을 뒤집어 놓고`], [`${fmtCount(p.flip.count)}개`], p.board.what]) : joinMixed([p.board.name, p.board.what]);
  }
  /** 공구마다의 줄: 이름, 길이, 시간 */
  private toolLines(p: Program): { t: BookTool; look: number; cut: number; minutes: number }[] {
    return p.code!.tools.map((x) => ({ t: this.book.tools[x.tool]!, look: x.tool, cut: x.cut, minutes: x.minutes }));
  }
  private span(c: Gcode): string {
    const [x0, y0, x1, y1] = c.box;
    return `X ${this.n(x0)} ~ ${this.n(x1)} · Y ${this.n(y0)} ~ ${this.n(y1)} · Z ${this.n(c.low)}`;
  }
  private names(p: Program, input: RouteInput): string[] {
    const stem = p.flip ? `part-${this.part(input, p.flip.row)}-back` : `sheet-${p.board.no}`;
    // 뒤집어 파는 것이 묶음마다 둘이면 원판의 번호로 가른다
    const twin = p.flip && this.made!.programs.some((q) => q !== p && q.flip?.row === p.flip!.row) ? `-${p.board.no}${p.flip.over ? '' : 'f'}` : '';
    return p.code!.files.map((f, i) => nameOf(this.d.name, `-${stem}${twin}${f.tool === null ? '' : `-${i + 1}-T${this.book.tools[f.tool]!.no}`}.${this.book.ext}`));
  }
  private picture(p: Program, input: RouteInput): string {
    const one = p.flip ? [{ row: p.flip.row, x: 0, y: 0, turned: false }] : p.board.seats;
    return routeSvg(p.size, p.got.ops, this.made!.ask.tools, one.map((s) => { const [l, w] = input.rows[s.row]!.size; return { x: s.x, y: s.y, dx: s.turned ? w : l, dy: s.turned ? l : w, no: noTextOf(input.rows, s.row) }; }), this.made!.ask.style);
  }
  private savePrograms(p: Program, input: RouteInput): void {
    const names = this.names(p, input);
    p.code!.files.forEach((f, i) => downloadBlob(new Blob([f.text], { type: 'text/plain;charset=us-ascii' }), names[i]!));
    this.host.track();
    this.say([F(names.join(', '))]);
  }
  private async saveAll(): Promise<void> {
    const { made } = this;
    if (!made) return;
    const enc = new TextEncoder();
    const list = made.programs.filter((p) => p.code).flatMap((p) => { const names = this.names(p, made.input); return p.code!.files.map((f, i) => ({ name: names[i]!, data: enc.encode(f.text) })); });
    try {
      const blob = await buildZip(list);
      const name = nameOf(this.d.name, '-router.zip');
      downloadBlob(blob, name);
      this.host.track();
      this.say([F(name)]);
    } catch (e) {
      console.error(e);
      this.say(['프로그램을 묶지 못했습니다. 원판마다 받으세요.']);
    }
  }
  private say(m: Mixed): void {
    this.said = m;
    this.live?.querySelector('.route-said')?.replaceChildren(...mixNodes(m));
  }
  private factsOf(p: Program): [string, string][] {
    const { style } = this.made!.ask;
    const T = this.real.get(p.board.key)!;
    const [L, W] = p.size;
    return [
      [uiText('원점'), mixText(joinMixed([[CORNER_NAMES[style.corner]], [style.axis === 'x' ? '긴 쪽을 X로' : '긴 쪽을 Y로'], [style.zero === 'top' ? 'Z 0은 원판의 윗면' : 'Z 0은 받침판의 윗면']]))],
      [uiText('크기'), `${this.n(L)} × ${this.n(W)} × ${this.n(T)} ${this.unit}`],
      ...(p.flip ? [[uiText('뒤집는 쪽'), uiText('왼쪽 끝과 오른쪽 끝이 바뀌게 뒤집고, 여기 보이는 대로 놓습니다.')] as [string, string]] : []),
      [uiText('공구가 가는 자리'), `${this.span(p.code!)} ${this.unit}`],
      [uiText('안전 높이'), this.long(style.safe)],
      [uiText('받침판에 들어가는 깊이'), this.long(this.book.through ?? 0)],
      ...((l) => (l.length ? [[uiText('비스듬히 들어가는 각'), l.map((t) => `T${t.no} ${fmtNum(t.ramp!, 1)}°`).join(' · ')] as [string, string]] : []))(this.toolLines(p).map((x) => x.t).filter((t) => t.kind === 'mill' && t.ramp)),
    ];
  }
  private stepsOf(p: Program): Mixed[] {
    const out: { what: RouteWhat; tool: number; count: number; long: number }[] = [];
    for (const o of p.got.ops) { const last = out.at(-1); const long = pathOf(o) * o.zs.length; if (last && last.what === o.what && last.tool === o.tool) { last.count++; last.long += long; } else out.push({ what: o.what, tool: o.tool, count: 1, long }); }
    return out.map((x) => [listed([[WHATS[x.what]], this.toolName(this.book.tools[x.tool]!), [F(`× ${fmtCount(x.count)}`)]])]);
  }
  private time(minutes: number): string {
    const s = Math.max(1, Math.round(60 * minutes));
    return mixText([s < 60 ? `${s}초` : `${fmtCount(Math.floor(s / 60))}분 ${fmtCount(s % 60)}초`]);
  }
  private speed(v: number): string {
    return `${fmtNum(v / this.per, 0)} ${mixText(this.feedUnit())}`;
  }
  private meters(mm: number): string {
    return this.unit === 'in' ? `${fmtNum(mm / 304.8, 1)} ft` : `${fmtNum(mm / 1000, 1)} m`;
  }
  private print(): void {
    const { made } = this;
    if (!made) return;
    const sheets = made.programs.filter((p) => p.code).map((p): RouteSheet => ({
      title: mixText(this.title(p, made.input)), files: this.names(p, made.input), facts: this.factsOf(p), svg: this.picture(p, made.input),
      tools: this.toolLines(p).map(({ t, cut, minutes }) => [mixText(this.toolName(t)), this.long(t.d!), this.long(t.flute!), fmtCount(t.rpm!), t.feed === null ? '–' : this.speed(t.feed), this.speed(t.plunge!), this.meters(cut), this.time(minutes)]),
      steps: this.stepsOf(p).map((m) => mixText(m)), undone: [...this.undoneText(p, made.input), ...this.leftText(p, made.input)].map((m) => mixText(m)),
    }));
    const [w, tall] = PAPERS[loadPaper(this.d.units)]!;
    printPages(h('div', { class: 'print-sheet print-steps print-checks print-route', 'aria-hidden': 'true', ...SKIP, translate: 'no' }, h('style', {}, routeStyle(w, tall)), routePages(this.d.name, sheets, NOTES_TEXT.map(uiText))));
  }

  private redraw(): void {
    const { live } = this;
    if (!live || held(this, () => this.redraw())) return;
    const old = document.activeElement as HTMLElement | null;
    const at = old && live.contains(old) ? old.dataset.route : undefined;
    live.replaceChildren(...this.answered());
    if (at) live.querySelector<HTMLElement>(`[data-route="${at}"]`)?.focus({ preventScroll: true });
  }
  private answered(): HTMLElement[] {
    const input = this.host.input();
    const p = (m: Mixed, cls = 'hint'): HTMLElement => h('p', { class: cls, ...SKIP }, ...mixNodes(m));
    const ul = (l: readonly Mixed[], cls: string): HTMLElement => h('ul', { class: cls, ...SKIP }, ...l.map((m) => h('li', {}, ...mixNodes(m))));
    if (!input) return [];
    const ask = askOf(this.book, needsOf(input, this.partsOf(input)), this.real, this.unit);
    if (ask.lacks.length) { this.job = null; return [h('p', { class: 'cmp-status', role: 'status' }, '프로그램을 지으려면 아래를 채우세요.'), ul(ask.lacks.map((l) => this.lackText(l)), 'nest-lots route-lacks')]; }
    const sign = this.sign(input);
    if (this.made?.sign !== sign) {
      if (this.failed) return [h('p', { class: 'nest-error', role: 'alert' }, '프로그램을 짓지 못했습니다.')];
      void this.run(input, ask, sign);
      return [h('p', { class: 'cmp-status', role: 'status' }, '프로그램을 짓는 중…')];
    }
    const { programs } = this.made;
    const good = programs.filter((x) => x.code);
    const list = h('ul', { class: 'nest-sheets route-sheets' });
    const add = (k: number): HTMLElement => {
      const x = programs[k]!;
      const head = h('h4', { class: 'nest-head', ...SKIP }, ...mixNodes(this.title(x, input)));
      const li = h('li', {}, head);
      if (x.code) {
        const pic = h('div', { class: 'route-pic', role: 'img', 'aria-label': mixText(joinMixed([['공구 경로'], this.title(x, input)])), 'data-i18n-keep': 'aria-label' });
        // 수와 좌표뿐이다(파일 글 없음)
        pic.innerHTML = this.picture(x, input);
        li.append(pic, h('ul', { class: 'route-key', ...SKIP }, ...this.toolLines(x).map(({ t, look, cut, minutes }) => { const key = h('span', { class: 'route-look', 'aria-hidden': 'true', html: lookSvg(look) }); return h('li', {}, key, ...mixNodes(joinMixed([this.toolName(t), ...(cut > 0 ? [[F(this.meters(cut))]] : []), [F(this.time(minutes))]]))); })),
          p([F(`${this.span(x.code)} ${this.unit}`)]),
          ...(x.code.steep ? [p([`자리가 짧아 곧게 내려가는 데 ${fmtCount(x.code.steep)}곳`])] : []),
          ...(x.flip ? [p(['왼쪽 끝과 오른쪽 끝이 바뀌게 뒤집고, 여기 보이는 대로 놓습니다.'])] : []));
      } else if (x.got.stops.length) li.append(p(['짓지 않았습니다'], 'nest-error'), ul(x.got.stops.map((s) => this.stopText(x, s, input)), 'nest-lots route-stops'));
      else li.append(p(['깎을 것이 없습니다.']));
      const more = [...this.undoneText(x, input), ...this.leftText(x, input)];
      if (more.length) li.append(p(['이 프로그램이 하지 않는 것'], 'hint route-undone'), ul(more, 'nest-lots'));
      if (x.code) li.append(h('div', { class: 'file-acts' }, this.button(`save-${k}`, x.code.files.length > 1 ? '프로그램들 받기' : '프로그램 받기', () => this.savePrograms(x, input), { 'aria-label': mixText(joinMixed([['프로그램 받기'], this.title(x, input)])), 'data-i18n-keep': 'aria-label' })));
      list.append(li);
      return li;
    };
    const to = Math.min(this.shown, programs.length);
    for (let k = 0; k < to; k++) add(k);
    const more = moreBtn(programs.length, to, SHOWN, (from, end) => { this.shown = end; const first = add(from); for (let k = from + 1; k < end; k++) add(k); return first; });
    const stuck = programs.length - good.length;
    return [
      h('p', { class: 'cmp-status', role: 'status', ...SKIP }, ...mixNodes(joinMixed([[`지은 프로그램 ${fmtCount(good.length)}개`], ...(stuck ? [[`짓지 않은 것 ${fmtCount(stuck)}개`]] : [])]))),
      ...(good.length ? [h('p', { class: 'hint route-air' }, AIR), h('div', { class: 'file-acts' }, this.button('all', '모두 ZIP으로 받기', () => void this.saveAll()), this.button('print', '세팅 종이 인쇄', () => this.print()))] : []),
      h('p', { class: 'cmp-status route-said', role: 'status', ...SKIP }, ...mixNodes(this.said)),
      list, ...(more ? [more] : []),
      hint('선은 공구의 가운데가 가는 길이고 붉은 굵은 토막은 남기는 다리, 화살표는 원점과 X · Y입니다. 시간은 이송으로만 셈한 것이라 옮기는 시간과 공구를 바꾸는 시간은 들지 않습니다.'),
    ];
  }
  render(el: HTMLElement): void {
    this.book = loadRoute(safeStorage());
    this.bad.clear();
    this.live = h('div', { class: 'route-live' });
    const { book } = this;
    this.body = h('div', { class: 'route' },
      hint('배치한 원판마다 라우터에 걸 G코드를 짓습니다. 구멍, 홈, 뚫린 따내기, 바깥의 차례로 깎습니다. 공구와 이송은 비어 있습니다: 쓰는 공구의 자료에서 옮기세요.'),
      this.fold('tools', '공구', !book.tools.length, () => this.toolsForm()),
      this.fold('works', '하는 일마다의 공구', true, () => this.worksForm()),
      this.fold('setup', '원판과 원점', true, () => this.setupForm()),
      this.fold('hold', '남길 것과 안쪽 귀', true, () => this.holdForm()),
      this.fold('text', '프로그램의 글', false, () => this.textForm()),
      h('p', { class: 'nest-error', id: this.id, role: 'alert', hidden: true, ...SKIP }),
      ...(this.lost ? [hint('적은 것을 이 브라우저에 기억하지 못했습니다. 이 창에서만 씁니다.')] : []),
      this.live);
    el.replaceChildren(this.body);
    this.live.replaceChildren(...this.answered());
  }
}
