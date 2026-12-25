/**
 * 591차: 「판 부품」 탭의 「작업 묶음 인쇄」(누를 때 받는 조각) — 치수 도면 · 조립 그림 · 부품표 · 가공 도면 · 원판 배치 · 각재 자르기 · 가공 합계 가운데 고른 것을 한 번에 인쇄한다(PDF로도).
 * 전에는 저마다의 단추를 차례로 눌러 따로 인쇄해야 했고, 종이와 재는 기준이 서로 어긋날 수 있었다.
 *
 * - 쪽은 저마다의 묶음이 내준다(pack). 단추로 따로 낸 종이와 같은 글과 그림이다. 여기서는 부품표와 첫 쪽만 만든다
 * - 고르는 것은 하나다: 종이, 재는 기준(마감 · 재단), 앞 판과 견줘 고른 부품만인지(recut.ts). 기준이 늘 정해져 있는 것(완성된 가구의 치수 도면, 재단 크기로 앉힌 원판 배치)은 첫 쪽에 무엇으로 쟀는지 적는다
 * - 차례는 늘 같고 저마다 새 쪽에서 시작한다. 첫 쪽에 무엇이 몇 쪽부터인지, 쪽마다 문서 이름 · 날짜 · 이름 · 몇째 쪽인지를 머리에 적는다. 쪽을 인쇄하기 전에 스스로 나누므로(packlay.ts) 수가 맞는다
 * - 넣을 것이 없는 것(원판에 앉히지 않았다)은 빼고, 뺐다고 탭과 첫 쪽에 적는다
 * - 조금씩 나눠 만들고 멈출 수 있다. 그사이 목록 · 고른 부품 · 테이프 · 보이는 것 · 언어가 바뀌었으면 서로 다른 때의 쪽이 섞이므로 인쇄하지 않는다
 * - 이름표는 용지가 달라 넣지 않는다
 */
import type { ApartView } from './apartview';
import { pace } from './apartmesh';
import type { BarView } from './barview';
import type { SkpDoc } from './doc';
import { h } from './dom';
import type { DrawView } from './drawview';
import type { EdgeView } from './edgeview';
import { printPages } from './exporter';
import { visibleParts } from './exportparts';
import { fileText as F, joinMixed, type Mixed, nameText } from './filetext';
import { fmtCount, fmtNum } from './format';
import { mixNodes, mixText, uiText } from './i18n';
import type { NestView } from './nestview';
import { pagesOf } from './packlay';
import { groupSection, hint } from './panel';
import { names, rimTexts, rowNotes } from './platetext';
import { MARGIN, PAPERS } from './printscale';
import type { PlateList, PlateRow } from './protocol';
import type { RecutView } from './recut';
import type { SizeView } from './sizeview';
import { plainUnit, type UnitsDisplay } from './units';
import type { WorksView } from './worksview';

/** 탭이 넘기는 몫. sizes · apart: 누를 때 받는 묶음(받지 못했으면 알리고 null) */
export interface PackHost {
  sizes(): Promise<SizeView | null>;
  apart(): Promise<ApartView | null>;
  draws: DrawView;
  nest: NestView;
  bars: BarView;
  works: WorksView;
}
const NAMES = { size: '치수 도면', apart: '조립 그림', parts: '부품표', draw: '가공 도면', nest: '원판 배치', bars: '각재 자르기', sums: '가공 합계' } as const;
type Key = keyof typeof NAMES;
const KEYS = Object.keys(NAMES) as Key[];
/** 넣지 못하는 까닭과, 넣으려면 할 일 */
const WHYS: Partial<Record<Key, readonly [why: string, how: string]>> = {
  size: ['보이는 부품이 없음', ''],
  apart: ['3D 보기를 찍지 못함', ''],
  parts: ['고른 부품이 없음', ''],
  draw: ['가공이 있는 부품이 없음', ''],
  nest: ['원판에 앉히지 않음', '「원판에 앉히기」에서 배치하면 넣습니다.'],
  bars: ['각재를 자르는 셈을 하지 않음', '「각재 자르기」에서 셈하면 넣습니다.'],
  sums: ['고른 부품이 없음', ''],
};
/** 넣지 못한 것과 그 까닭 */
const left = (key: Key): Mixed => joinMixed([[NAMES[key]], [WHYS[key]![0]]]);
/** 종이의 1 mm(CSS px) */
const PX = 96 / 25.4;
/** 쪽마다 아래에 남기는 높이(mm): 인쇄할 때의 글자 폭이 화면과 조금 달라 줄이 하나쯤 늘어도 넘치지 않게 */
const SPARE = 5;

/** 묶음에 넣을 것 하나: 이름과 새 쪽에서 시작하는 것들 */
interface Part {
  key: Key;
  docs: HTMLElement[];
}

/** 부품표: 줄마다 번호 · 이름 · 크기 · 개수, 있으면 재질과 엣지, 비고 */
export function partsPage(o: { list: Pick<PlateList, 'rows'>; units: UnitsDisplay; edges: Pick<EdgeView, 'cut' | 'cutting' | 'chosen'>; count: (row: number) => number }): HTMLElement {
  const { list, edges } = o;
  const { per, name: unit } = plainUnit(o.units);
  // 가공 도면과 같은 자리까지
  const n = (mm: number): string => fmtNum(mm / per, 2 + Math.ceil(Math.log10(per)));
  const area = (s: readonly number[]): string => `${s.map(n).join(' × ')} ${unit}`;
  const taped = (r: PlateRow): Mixed => joinMixed(rimTexts({ mats: r.mats, rims: (r.rims ?? []).filter((x) => edges.chosen.has(x.mat)) }, edges.chosen, n, unit));
  const rows = list.rows.flatMap((r, row) => {
    const count = o.count(row);
    if (!count) return [];
    const cut = edges.cut(row);
    const lost = cut && 'why' in cut ? cut.why : null;
    return [{ row, r, count, cut: !edges.cutting ? '' : cut && !('why' in cut) ? area([...cut.size, r.size[2]]) : lost === null ? area(r.size) : '', edge: taped(r), notes: rowNotes(r, lost) }];
  });
  const [clad, edged, noted] = [rows.some((x) => x.r.mats.length), rows.some((x) => x.edge.length), rows.some((x) => x.notes.length)];
  const heads = ['번호', '이름', ...(edges.cutting ? ['마감 크기', '재단 크기'] : ['크기']), '개수', ...(clad ? ['재질'] : []), ...(edged ? ['엣지'] : []), ...(noted ? ['비고'] : [])];
  const td = (cls: string, ...x: (string | Node)[]): HTMLElement => h('td', cls ? { class: cls } : {}, ...x);
  return h(
    'div',
    { class: 'print-list print-table' },
    h('h1', {}, uiText('부품표')),
    h(
      'table',
      {},
      h('thead', {}, h('tr', {}, ...heads.map((x) => h('th', {}, uiText(x))))),
      h('tbody', {}, ...rows.map(({ row, r, count, cut, edge, notes }) => h(
        'tr',
        {},
        td('', String(row + 1)),
        td('is-name', ...mixNodes(names(r))),
        td('is-size', area(r.size)),
        edges.cutting ? td('is-size', cut) : null,
        td('', ...mixNodes([count < r.count ? `${fmtCount(count)}개(모두 ${fmtCount(r.count)}개 가운데)` : `${fmtCount(count)}개`])),
        clad ? td('is-name', ...mixNodes(joinMixed(r.mats.map((x) => [nameText(x)]), ', '))) : null,
        edged ? td('is-name', ...mixNodes(edge)) : null,
        noted ? td('is-name', notes.join(' · ')) : null,
      ))),
    ),
  );
}

export class PackView {
  private list: PlateList | null = null;
  private readonly on = new Set<Key>(KEYS);
  private paper: string;
  /** 재는 기준. 처음에는 재단 크기: 한 묶음에 든 원판 배치와 가공 합계가 재단 크기다 */
  private sawn = true;
  private worked = false;
  /** 만드는 일을 멈추는 표 */
  private turn = 0;
  private busy = false;
  private said: Mixed[] = [];
  private failed = '';
  private told = '';
  private body: HTMLElement | null = null;

  constructor(
    private readonly host: PackHost,
    private readonly d: SkpDoc,
    private readonly edges: EdgeView,
    private readonly recut: Pick<RecutView, 'picks' | 'notice'>,
  ) {
    this.paper = ['in', 'ft', 'yd'].includes(plainUnit(d.units).name) ? 'letterp' : 'a4p';
  }

  set(list: PlateList | null): void {
    this.stop();
    this.list = list;
    this.said = [];
    this.failed = '';
  }
  /** 만들던 것을 멈춘다(접기, 다시 찾기, 다른 문서) */
  stop(): void {
    this.turn++;
    this.busy = false;
  }

  /** 만들 개수: 고른 부품만 쓰는 중이면 고른 것만 */
  private count(row: number): number {
    const picks = this.recut.picks();
    return picks ? (picks.get(row)?.length ?? 0) : this.list!.rows[row]!.count;
  }
  /** 이 목록에서 고를 수 있는 것: 원판 배치와 각재 자르기는 만들 판과 각재가 있을 때만 */
  private keys(): Key[] {
    const has = (bar: boolean): boolean => this.list!.rows.some((r, i) => !!r.bar === bar && this.count(i) > 0);
    return KEYS.filter((k) => (k === 'nest' ? has(false) : k === 'bars' ? has(true) : true));
  }
  /** 만들기 전에 이미 아는, 넣을 것이 없는 것 */
  private empty(key: Key): boolean {
    const { nest, bars, draws } = this.host;
    return key === 'nest' ? !nest.now() : key === 'bars' ? !bars.now() : key === 'draw' ? !draws.chosen(this.worked).rows.length : (key === 'parts' || key === 'sums') && !this.list!.rows.some((_, i) => this.count(i));
  }
  /** 넣을 것들과 적어도 몇 쪽인지(첫 쪽까지) */
  private least(): number {
    const own = this.keys().filter((k) => this.on.has(k) && !this.empty(k));
    return own.length && 1 + own.reduce((n, k) => n + (k === 'draw' ? this.host.draws.chosen(this.worked).rows.length : 1), 0);
  }
  /** 이것이 달라지면 만들던 쪽과 맞지 않는다 */
  private sign(): readonly unknown[] {
    const { list, edges, recut, host } = this;
    return [list, recut.picks(), edges.seen(list!), edges.rows(list!.rows), edges.chosen, host.nest.now(), host.bars.now(), document.documentElement.lang, JSON.stringify(visibleParts(this.d))];
  }

  // ───────────────────────── 만들기 ─────────────────────────

  /** 저마다의 묶음에서 쪽이 될 것을 받는다. 넣을 것이 없으면 빈 목록, 받지 못했거나 멈췄으면 null */
  private async docs(key: Key, alive: () => boolean, drops: (() => void)[], step: () => void): Promise<HTMLElement[] | null> {
    const { host, paper } = this;
    const list = this.edges.seen(this.list!);
    if (key === 'size') {
      const view = await host.sizes();
      const page = view && alive() ? await view.pack(paper, alive) : null;
      return view && (page ? [page] : []);
    }
    if (key === 'apart') {
      const view = await host.apart();
      const got = view && alive() ? await view.pack(paper, alive) : null;
      if (got) drops.push(got.drop);
      return view && (got ? [got.sheet] : []);
    }
    if (key === 'parts') {
      return [partsPage({ list, units: this.d.units, edges: this.edges, count: (row) => this.count(row) })];
    }
    if (key === 'draw') {
      const { rows } = host.draws.chosen(this.worked);
      const { sawn } = this;
      return (await pace((function* () {
        const out: HTMLElement[] = [];
        for (const x of rows) {
          out.push(h('div', { class: 'print-draws' }, host.draws.page(x, paper, sawn)));
          step();
          yield;
        }
        return out;
      })(), alive)) ?? null;
    }
    const page = key === 'nest' ? await pace(host.nest.pack(), alive) : key === 'bars' ? host.bars.pack() : host.works.pack();
    return page ? [page] : [];
  }

  /** 만들기 시작한다 */
  start(): void {
    if (this.list && !this.busy) void this.make();
  }
  private async make(): Promise<void> {
    const turn = ++this.turn;
    const alive = (): boolean => turn === this.turn;
    const { d, paper } = this;
    const [w, tall] = PAPERS[paper]!;
    this.busy = true;
    this.said = [];
    this.failed = '';
    const sign = this.sign();
    const least = this.least();
    let done = 0;
    const step = (): void => {
      const bar = this.body?.querySelector('progress');
      if (bar && alive()) bar.value = Math.min(1, ++done / (2 * least));
    };
    this.tell();
    const drops: (() => void)[] = [];
    const drop = (): void => drops.splice(0).forEach((f) => f());
    // 화면 밖에서 종이의 폭으로 놓고 잰다
    const frame = h('div', { class: 'pack-frame', style: `width:${w - 2 * MARGIN}mm`, 'aria-hidden': 'true', 'data-i18n-skip': '', translate: 'no' });
    let printed = false;
    try {
      const parts: Part[] = [];
      const missing: Key[] = [];
      for (const key of this.keys().filter((k) => this.on.has(k))) {
        const docs = this.empty(key) ? [] : await this.docs(key, alive, drops, step);
        if (!alive()) return;
        if (!docs) return this.stop();
        if (docs.length) parts.push({ key, docs });
        else missing.push(key);
      }
      document.body.append(frame);
      const date = new Date().toLocaleDateString(document.documentElement.lang || undefined);
      const head = (name: string): HTMLElement => h('p', { class: 'pack-top' }, h('span', {}, ...mixNodes([F(d.name)]), ` · ${date}`), h('b', {}, name ? `${uiText(name)} · ` : '', h('span', { class: 'pack-no' }, '000 / 000')));
      const page = (name: string, x: HTMLElement): HTMLElement => h('section', { class: 'pack-page' }, head(name), x);
      const pages: { key: Key; pages: HTMLElement[] }[] = [];
      const cut = (name: string, doc: HTMLElement): HTMLElement[] => {
        doc.classList.remove('print-sheet');
        // 종이의 크기와 문서 이름은 묶음의 것을 쓴다
        doc.querySelectorAll('style, .draw-doc').forEach((x) => x.remove());
        const top = head(name);
        frame.replaceChildren(top, doc);
        const room = (tall - 2 * MARGIN - SPARE) * PX - (doc.getBoundingClientRect().top - frame.getBoundingClientRect().top);
        const own = pagesOf(doc, room).map((x) => page(name, x));
        frame.replaceChildren();
        return own;
      };
      const whole = this.recut.picks() ? [this.whole()] : [];
      const steps = function* (): Generator<void, true> {
        for (const { key, docs } of parts) {
          const own: HTMLElement[] = [];
          for (const doc of docs) {
            if (key === 'size' || key === 'apart') doc.prepend(...whole.map((x) => x.cloneNode(true)));
            for (const x of cut(NAMES[key], doc)) own.push(x);
            step();
            yield;
          }
          pages.push({ key, pages: own });
        }
        return true;
      };
      if (!(await pace(steps(), alive))) return;
      // 첫 쪽이 한 쪽을 넘으면 그만큼 뒤로 민다
      let first = cut('', this.cover(pages, missing, 1));
      if (first.length > 1) first = cut('', this.cover(pages, missing, first.length));
      const all = [...first, ...pages.flatMap((x) => x.pages)];
      all.forEach((x, i) => (x.querySelector('.pack-no')!.textContent = `${i + 1} / ${all.length}`));
      if (this.sign().some((x, i) => x !== sign[i])) {
        this.stop();
        this.failed = '만드는 동안 바뀐 것이 있어 인쇄하지 않았습니다. 다시 누르세요.';
        return;
      }
      const sheet = h('div', { class: 'print-sheet print-pack', 'aria-hidden': 'true', 'data-i18n-skip': '', translate: 'no' }, h('style', {}, `@page{size:${w}mm ${tall}mm;margin:${MARGIN}mm}`), ...all);
      this.stop();
      this.said = [[`모두 ${fmtCount(all.length)}쪽`], ...missing.map(left)];
      printed = true;
      printPages(sheet, sheet.querySelector('img') ?? undefined, drop);
    } catch (e) {
      console.error(e);
      if (!alive()) return;
      this.stop();
      this.failed = '작업 묶음을 만들지 못했습니다.';
    } finally {
      frame.remove();
      if (!printed) drop();
      if (!this.busy) this.tell();
    }
  }
  /** 고른 부품만 쓰는 중에도 가구 전체인 쪽에 */
  private whole(): HTMLElement {
    return h('p', { class: 'draw-basis' }, uiText('고른 부품만이 아니라 가구 전체입니다.'));
  }
  /** 첫 쪽: 무엇이 몇 쪽부터인지, 무엇으로 쟀는지, 넣지 않은 것 */
  private cover(parts: readonly { key: Key; pages: readonly HTMLElement[] }[], missing: readonly Key[], own: number): HTMLElement {
    const { edges } = this;
    const picks = this.recut.picks();
    const chosen = picks && [...picks.values()].reduce((s, l) => s + l.length, 0);
    const count = (bar: boolean): [kinds: number, all: number] => { const l = this.list!.rows.filter((r) => !!r.bar === bar); return [l.length, l.reduce((s, r) => s + r.count, 0)]; };
    const [[flat, flats], [bar, bars]] = [count(false), count(true)];
    const basis: Record<Key, string> = { size: '마감 크기', apart: '마감 크기', parts: '마감 크기와 재단 크기', draw: this.sawn ? '재단 크기' : '마감 크기', nest: '재단 크기', bars: '', sums: '재단 크기' };
    let from = own + 1;
    return h(
      'div',
      { class: 'print-list print-cover' },
      h('h1', {}, uiText('작업 묶음')),
      h('p', { class: 'draw-size' }, ...mixNodes([F(this.d.name)])),
      h('p', {}, ...mixNodes(joinMixed([...(flat ? [[`판 부품 ${fmtCount(flat)}종, 모두 ${fmtCount(flats)}개`]] : []), ...(bar ? [[`각재 ${fmtCount(bar)}종, 모두 ${fmtCount(bars)}개`]] : [])]))),
      chosen ? h('p', {}, ...mixNodes([`앞 판과 견줘 고른 부품 ${fmtCount(chosen)}개만 씁니다. 번호는 「부품」 목록의 번호 그대로입니다.`])) : null,
      h(
        'table',
        {},
        h('thead', {}, h('tr', {}, ...['들어 있는 것', '쪽', ...(edges.cutting ? ['재는 기준'] : [])].map((x) => h('th', {}, uiText(x))))),
        h('tbody', {}, ...parts.map(({ key, pages }) => {
          const at = from;
          from += pages.length;
          return h('tr', {}, h('td', {}, uiText(NAMES[key])), h('td', {}, pages.length > 1 ? `${at}~${from - 1}` : String(at)), edges.cutting ? h('td', {}, uiText(basis[key])) : null);
        })),
      ),
      ...(missing.length ? [h('p', {}, uiText('넣지 않은 것')), h('ul', {}, ...missing.map((k) => h('li', {}, ...mixNodes(left(k)))))] : []),
      h('p', { class: 'draw-how' }, uiText('번호는 부품 목록·DXF·이름표·가공 도면과 같습니다.')),
      h('p', { class: 'draw-how' }, uiText('도면에서 재지 말고 적힌 값을 쓰세요.')),
    );
  }

  // ───────────────────────── 탭 ─────────────────────────

  /** 상태와 단추만 다시 쓴다(칸의 초점은 그대로) */
  private tell(): void {
    const { body, busy } = this;
    if (!body || !this.list) return;
    const least = this.least();
    const error = body.querySelector<HTMLElement>('.nest-error')!;
    const failed = this.failed || (busy || this.keys().some((k) => this.on.has(k)) ? '' : '넣을 것을 하나 이상 고르세요.');
    error.hidden = !failed;
    if (error.textContent !== failed) error.textContent = failed;
    const said: Mixed[] = busy ? [['쪽을 만드는 중…']] : this.said.length ? this.said : least ? [[`적어도 ${fmtCount(least)}쪽`]] : [];
    const told = JSON.stringify(said.map(mixText));
    if (told !== this.told) body.querySelector('.pack-said')!.replaceChildren(...said.map((m) => h('p', { class: 'hint' }, ...mixNodes(m))));
    this.told = told;
    const bar = body.querySelector('progress')!;
    bar.hidden = !busy;
    if (!busy) bar.value = 0;
    for (const x of body.querySelectorAll<HTMLInputElement | HTMLSelectElement>('input, select')) x.disabled = busy;
    const go = body.querySelector<HTMLButtonElement>('.pack-go')!;
    go.textContent = busy ? '취소' : '인쇄';
    go.disabled = !busy && !least;
    for (const key of this.keys()) {
      const why = body.querySelector<HTMLElement>(`[data-why="${key}"]`);
      if (why) why.hidden = !this.empty(key);
    }
    const count = body.querySelector('.pack-count');
    if (count) count.textContent = `${fmtCount(this.host.draws.chosen(this.worked).rows.length)}쪽 이상`;
  }

  render(host: HTMLElement): void {
    if (!this.list) return;
    /** 고른 것이 바뀌었다: 앞의 말은 거둔다 */
    const set = (f: () => void) => (): void => {
      f();
      this.said = [];
      this.failed = '';
      this.tell();
    };
    const check = (key: Key): (HTMLElement | null)[] => {
      const box = h('input', { type: 'checkbox', 'data-pack': key });
      box.checked = this.on.has(key);
      box.addEventListener('change', set(() => (box.checked ? this.on.add(key) : this.on.delete(key))));
      const [why, how] = WHYS[key] ?? [];
      return [
        h('label', { class: 'prow opt' }, box, h('span', { class: 'name' }, NAMES[key]), key === 'draw' ? h('span', { class: 'count pack-count' }) : null),
        key === 'draw' ? h('label', { class: 'prow opt pack-sub' }, only, h('span', { class: 'name' }, '가공이 있는 부품만')) : null,
        why && key !== 'size' && key !== 'apart' ? h('p', { class: 'hint pack-why', 'data-why': key, hidden: true }, h('span', {}, why), ...(how ? [' · ', h('span', {}, how)] : [])) : null,
      ];
    };
    const only = h('input', { type: 'checkbox', 'data-pack': 'worked' });
    only.checked = this.worked;
    only.addEventListener('change', set(() => (this.worked = only.checked)));
    const paper = h('select', { class: 'nest-input', 'data-pack': 'paper' }, ...Object.entries(PAPERS).map(([value, [, , name]]) => h('option', { value }, name)));
    paper.value = this.paper;
    paper.addEventListener('change', set(() => (this.paper = paper.value)));
    const size = h('select', { class: 'nest-input', 'data-pack': 'basis' }, h('option', { value: 'cut' }, '재단 크기'), h('option', { value: 'finish' }, '마감 크기'));
    size.value = this.sawn ? 'cut' : 'finish';
    size.addEventListener('change', set(() => (this.sawn = size.value === 'cut')));
    const go = h('button', { class: 'mini-btn pack-go', type: 'button' }, '인쇄');
    go.addEventListener('click', () => {
      if (!this.busy) return this.start();
      this.stop();
      this.tell();
    });
    this.body = h(
      'div',
      { class: 'nest pack' },
      hint('고른 것을 늘 이 차례로 묶어 한 번에 인쇄합니다. 첫 쪽에 무엇이 몇 쪽부터인지, 쪽마다 문서 이름과 날짜, 쪽 번호를 적습니다. 인쇄 창에서 PDF로 저장할 수도 있습니다.'),
      ...this.recut.notice(),
      h('div', { role: 'group', 'aria-label': '넣을 것' }, ...this.keys().flatMap(check)),
      h(
        'div',
        { class: 'nest-fields' },
        h('label', { class: 'nest-field' }, h('span', {}, '종이'), paper),
        this.edges.cutting ? h('label', { class: 'nest-field' }, h('span', {}, '가공 도면을 재는 기준'), size) : null,
      ),
      h('p', { class: 'nest-error', role: 'alert', hidden: true }),
      h('div', { class: 'pack-said', role: 'status', 'data-i18n-skip': '' }),
      h('progress', { max: 1, value: 0, 'aria-label': '쪽을 만드는 중…', style: 'width:100%', hidden: true }),
      h('div', { class: 'file-acts' }, go),
      hint('치수 도면과 조립 그림은 저마다의 묶음에서 고른 대로 들어갑니다. 조립 그림은 지금 3D 보기에서 보는 방향이고, 떨어뜨려 놓았으면 떨어뜨린 그림입니다.'),
      ...(this.edges.cutting ? [hint('치수 도면과 조립 그림은 완성된 가구라 마감 크기이고, 원판 배치와 가공 합계는 재단 크기입니다. 부품표에는 둘 다 적습니다.')] : []),
      hint('이름표는 용지가 달라 넣지 않습니다. 「이름표 인쇄」에서 따로 인쇄하세요.'),
      hint('인쇄 창에서는 종이와 배율(100%)을 그대로 두세요. 바꾸면 쪽이 어긋납니다.'),
    );
    host.append(groupSection('작업 묶음 인쇄', this.body));
    this.told = '';
    this.tell();
  }
}
