/**
 * 600차: 「도면」 탭(누를 때 받는 조각) — 장면(Scene)들을 표제란과 도면 목록이 있는 도면 한 벌로 인쇄하고(PDF로도), 선으로 낸 장면은 실제 크기의 DXF로 저장한다.
 * SketchUp을 쓰는 사람은 평면 · 입면 · 상세를 장면으로 만들어 두는데, 전에는 한 화면씩만 인쇄할 수 있었고 표제란도 목록도 없었다
 *
 * - 셈은 sheetscene.ts, 쪽은 sheetlay.ts, 음영 그림은 sheetshot.ts, 고른 것을 기억하는 것은 sheetstore.ts다. 연 파일의 장면에서 바로 셈하고 파일을 다시 읽지 않는다
 * - 장면마다 넣을지, 차례, 이름, 축척, 선으로 낼지 음영으로 낼지, 종이의 방향을 고른다. 장면이 없는 파일이면 앞 · 위 · 오른쪽 · 등각에서 시작한다
 * - 몇 쪽인지는 만들기 전에 안다. 조금씩 나눠 만들고 멈출 수 있다. 만드는 동안 보이는 것이나 언어가 바뀌었으면 서로 다른 때의 쪽이 섞이므로 인쇄하지 않는다
 * - 장면마다의 축척은 보이는 것의 범위를 재야 알 수 있어, 탭을 연 뒤 차례로 채운다
 */
import type { Viewer3d } from 'opencad-viewer3d';
import { VIEW_LABELS } from 'opencad-viewer3d/viewkeys';
import type { DxfLoop, DxfText, P2 } from '../convert/dxf';
import { dxfSteps } from '../convert/dxf';
import { MESH_MIME } from '../convert/rules';
import { buildZip } from '../convert/zip';
import { pace } from './apartmesh';
import { safeStorage } from './backdrop';
import type { SkpDoc } from './doc';
import { h } from './dom';
import { downloadBlob, printPages } from './exporter';
import { safeFileStem } from './exportimage';
import { visibleParts } from './exportparts';
import { fileText as F, joinMixed, mix, type Mixed } from './filetext';
import { fmtCount } from './format';
import { mixNodes, mixText, uiText } from './i18n';
import { lotMark } from './neststore';
import { folder } from './packlay';
import { groupSection, hint } from './panel';
import { loadPaper } from './paperstore';
import { nameOf } from './partscsv';
import { MARGIN, PAPERS, parseScale, scaleName, whyNoScale } from './printscale';
import type { MeshCut } from './protocol';
import { indexPage, type Paper, PAPER_NAMES, SHEET_CSS, type Per, PERS, type Picture, sheetPage, sheetsOf, linesSvg, type Slot, slotsOf, type Title, type Turn } from './sheetlay';
import { cutsOf, drawScene, type Fit, fitScene, gatherScene, hasTurning, type Lines, noScale, posed, PX, sameKey, type Seen, seenOf, type Solids, STANDARD, type Standard, standardOf, type Subject, subjectOf } from './sheetscene';
import { shootScene } from './sheetshot';
import { type Kind, loadSheets, type KeptRow, saveSheets } from './sheetstore';
import { mmPerSceneUnit, usesDecimalComma } from './units';

export interface SheetsHost {
  viewer(): Viewer3d | null;
  /** 화면에 켜진 단면 */
  cuts(): MeshCut[];
  /** 찍느라 바꾼 뷰어를 지금 문서대로 */
  restore(): void;
  /** 방문 통계 */
  track(kind: 'print' | 'dxf'): void;
}
/** 고르는 축척 */
const SCALES = [1, 2, 5, 10, 20, 25, 30, 50, 100, 200] as const;
interface Row extends KeptRow {
  /** 장면의 차례나 표준 보기 */
  of: number | Standard;
  name: Mixed;
  subject: Subject;
  /** 보이는 것의 범위. 아직 재지 않았으면 undefined */
  seen?: Seen | null;
  /** 602차: 그림(선 · 음영)이 처음 값이다: 면에 똑바로 선 장면인 것을 알면 선으로 바꾼다 */
  fresh?: boolean;
}
const SKIP = { 'data-i18n-skip': '' } as const;

export class SheetsView {
  private rows: Row[] = [];
  private paper: Paper;
  private per: Per = 1;
  private who = '';
  private job = '';
  private bare = false;
  private failed = false;
  private turn = 0;
  private busy = false;
  private measuring = 0;
  private said: Mixed[] = [];
  private error = '';
  private told = '';
  private body: HTMLElement | null = null;

  constructor(
    private readonly host: SheetsHost,
    private readonly d: SkpDoc,
  ) {
    this.paper = loadPaper(d.units).slice(0, -1) as Paper;
    this.load();
  }

  // ───────────────────────── 고른 것 ─────────────────────────

  private load(): void {
    const { d } = this;
    const v = this.host.viewer();
    const now = v?.getCamera();
    if (!v || !now) return;
    const first = (of: Row['of'], name: Mixed, mark: string, subject: Subject): Row => ({ of, name, mark, subject, on: true, title: '', scale: '', kind: noScale(subject) ? 'shade' : 'line', turn: 'l', fresh: true });
    const all = d.pages.length
      ? d.pages.map((p, i) => first(i, p.unnamed ? [p.name] : [F(p.name)], lotMark(`${p.name}\n${d.pages.slice(0, i).filter((q) => q.name === p.name).length}`), subjectOf(d, p, now)))
      : STANDARD.map((k) => first(k, [VIEW_LABELS[k]], lotMark(k), standardOf(k, v.fitBounds, now)));
    const kept = loadSheets(safeStorage(), d.name, new Set(all.map((r) => r.mark)));
    [this.paper, this.per, this.who, this.job, this.bare] = [kept.paper ?? this.paper, kept.per ?? 1, kept.who, kept.job, kept.bare];
    const by = new Map(all.map((r) => [r.mark, r]));
    const old = kept.rows.flatMap((k) => { const r = by.get(k.mark); by.delete(k.mark); return r ? [{ ...r, ...k, fresh: false }] : []; });
    // 새 장면은 뒤에
    this.rows = [...old, ...by.values()];
  }
  /** 장면이 기억하지 않는 것은 화면을 따르므로 지금 화면으로 다시 잡는다 */
  private renew(): void {
    const { d } = this;
    const v = this.host.viewer();
    const now = v?.getCamera();
    if (v && now) for (const r of this.rows) r.subject = { ...(typeof r.of === 'number' ? subjectOf(d, d.pages[r.of]!, now) : standardOf(r.of, v.fitBounds, now)), flat: r.subject.flat };
  }
  private keep(): void {
    const { paper, per, who, job, bare } = this;
    this.failed = !saveSheets(safeStorage(), this.d.name, { paper, per, who, job, bare, rows: this.rows.map(({ mark, on, title, scale, kind, turn }) => ({ mark, on, title, scale, kind, turn })) });
  }
  /** 고쳤다. draw: 줄이 늘거나 자리가 바뀌었다 */
  private set(edit: () => void, draw = false): void {
    if (this.busy) return;
    edit();
    this.keep();
    [this.said, this.error] = [[], ''];
    if (draw) this.draw();
    else this.tell();
  }
  private get chosen(): Row[] {
    return this.rows.filter((r) => r.on);
  }
  private title(r: Row): Mixed {
    return r.title ? [F(r.title)] : r.name;
  }
  private slot(r: Row): Slot {
    return slotsOf(this.paper, r.turn, this.per)[0]!;
  }
  /** 고른 축척. null이면 저절로, NaN이면 읽지 못한 글 */
  private want(r: Row): number | null {
    return r.scale && !noScale(r.subject) ? (parseScale(r.scale) ?? NaN) : null;
  }
  private lay(r: Row, seen: Seen | null, want = this.want(r)): Fit {
    return fitScene(r.subject, seen, this.slot(r).size, want, mmPerSceneUnit(this.d.scene.units));
  }
  /** 도면 목록까지 모두 몇 쪽인가. 목록이 길면 더 늘 수 있다 */
  private pages(): number {
    const n = sheetsOf(this.chosen, this.per).length;
    return n && n + (this.bare ? 0 : 1);
  }

  // ───────────────────────── 재기 ─────────────────────────

  /** 장면마다 보이는 것의 범위를 차례로 잰다 */
  private async measure(): Promise<void> {
    const turn = ++this.measuring;
    const alive = (): boolean => turn === this.measuring && !!this.body?.isConnected;
    const view = this;
    const { d } = this;
    for (const r of this.rows) {
      if (r.seen !== undefined || r.subject.camera.projection === 'perspective') continue;
      try {
        const seen = await pace((function* () {
          // 누른 것이 먼저 그려지게
          yield;
          const own = posed(d, r.subject);
          view.flatten(r, own);
          yield;
          return yield* seenOf(own, visibleParts(own), cutsOf(r.subject, view.host.cuts()), r.subject.camera);
        })(), alive);
        if (!seen) return;
        r.seen = seen;
        if (r.fresh && r.subject.flat) r.kind = 'line';
      } catch (e) {
        // 재지 못하면 장면의 틀에 맞춘다
        console.error(e);
        r.seen = null;
      }
      this.tell();
    }
  }
  /** 602차: 모형의 축과 비스듬한 장면이면 보이는 면에 똑바로 섰는지 본다. 일의 양은 보이는 삼각형의 수다 */
  private flatten(r: Row, own: SkpDoc): void {
    if (noScale({ camera: r.subject.camera }) === 'skew') r.subject.flat = !whyNoScale(own, r.subject.camera);
  }
  /** 숨기거나 켠 것, 단면이 바뀌었다: 장면이 기억하지 않는 것은 화면을 따르므로 다시 잰다 */
  changed(): void {
    if (this.busy) return;
    this.renew();
    for (const r of this.rows) [r.seen, r.subject.flat] = [undefined, undefined];
    if (this.body?.isConnected) void this.measure();
  }

  // ───────────────────────── 만들기 ─────────────────────────

  /** 이것이 달라지면 만들던 쪽과 맞지 않는다 */
  private sign(): string {
    return JSON.stringify([visibleParts(this.d), this.host.cuts(), document.documentElement.lang]);
  }
  stop(): void {
    this.turn++;
    this.measuring++;
    this.busy = false;
  }
  /** 장면들을 차례로 그린다. 모습이 같은 장면이 이어지면 모은 것을 나눠 쓴다 */
  private *steps(rows: readonly Row[], own: boolean, step: () => void, each: (r: Row, x: { lines: Lines; fit: Fit; posed: SkpDoc; cuts: MeshCut[] }) => void): Generator<void, true> {
    const { d } = this;
    let last: { key: string; solids: Solids } | null = null;
    for (const r of rows) {
      yield;
      const doc = posed(d, r.subject);
      const parts = visibleParts(doc);
      const cuts = cutsOf(r.subject, this.host.cuts());
      const line = own || r.kind === 'line';
      this.flatten(r, doc);
      // 잰 뒤에 숨긴 것이 있을 수 있다
      r.seen = r.subject.camera.projection === 'perspective' ? null : yield* seenOf(doc, parts, cuts, r.subject.camera);
      const fit = this.lay(r, r.seen, own ? null : undefined);
      const key = sameKey(parts, cuts, fit.camera, hasTurning(doc, parts), line);
      const solids: Solids = last?.key === key ? last.solids : yield* gatherScene(doc, parts, cuts, fit.camera, line);
      last = { key, solids };
      step();
      yield;
      const lines = yield* drawScene(doc, solids, cuts, fit, this.slot(r).size, d.scene.bounds ?? { min: [0, 0, 0], max: [1, 1, 1] }, !line);
      each(r, { lines, fit, posed: doc, cuts });
      step();
    }
    return true;
  }
  /** 긴 일을 한다. 끝까지 갔으면 true. 그사이 그만두었거나 다른 문서를 열었으면 버린다 */
  private async work(many: number, run: (alive: () => boolean, step: () => void) => Promise<Mixed[] | null>, failed: string): Promise<void> {
    const turn = ++this.turn;
    const alive = (): boolean => turn === this.turn;
    this.busy = true;
    this.measuring++;
    this.renew();
    [this.said, this.error] = [[], ''];
    this.tell();
    let done = 0;
    const step = (): void => {
      const bar = this.body?.querySelector('progress');
      if (bar && alive()) bar.value = Math.min(1, ++done / Math.max(1, 2 * many));
    };
    const sign = this.sign();
    try {
      const said = await run(() => alive(), step);
      if (!alive()) return;
      if (said && sign === this.sign()) this.said = said;
    } catch (e) {
      console.error(e);
      if (alive()) this.error = failed;
    } finally {
      if (alive()) {
        this.busy = false;
        this.tell();
        void this.measure();
      }
    }
  }
  private print(): void {
    const { d, per, paper, host } = this;
    const rows = this.chosen;
    const urls: string[] = [];
    const drop = (): void => urls.splice(0).forEach((u) => URL.revokeObjectURL(u));
    let printed = false;
    void this.work(rows.length, async (alive, step) => {
      const sign = this.sign();
      const pictures: Picture[] = [];
      const shots: { k: number; r: Row; fit: Fit; posed: SkpDoc; cuts: MeshCut[] }[] = [];
      const got = await pace(this.steps(rows, false, step, (r, { lines, fit, posed: own, cuts }) => {
        if (r.kind === 'shade') shots.push({ k: pictures.length, r, fit, posed: own, cuts });
        pictures.push({ no: pictures.length + 1, name: this.title(r), scale: fit.scale, url: null, svg: linesSvg(lines) });
      }), alive);
      if (!got) return null;
      for (const { k, r, fit, posed: own, cuts } of shots) {
        const v = host.viewer();
        if (!v || !alive()) return null;
        const url = URL.createObjectURL(await shootScene(v, own, r.subject, cuts, fit.camera, this.slot(r).size, () => host.restore()));
        urls.push(url);
        pictures[k]!.url = url;
        // 그림을 풀 때까지: 다 받기 전에 인쇄 창을 열면 빈자리로 찍힌다
        const img = h('img', { src: url, alt: '' });
        await img.decode?.();
      }
      if (!alive()) return null;
      if (this.sign() !== sign) {
        this.error = '만드는 동안 바뀐 것이 있어 인쇄하지 않았습니다. 다시 누르세요.';
        return null;
      }
      const title: Title = { job: this.job, who: this.who, file: d.name, units: d.units };
      const sheets = sheetsOf(pictures.map((x, i) => ({ ...x, turn: rows[i]!.turn })), per);
      // 목록이 한 쪽을 넘으면 그만큼 뒤로 민다
      const index = (first: number): HTMLElement[] => {
        const fold = folder(`${paper}${rows[0]!.turn}`);
        let page = first;
        const list = sheets.flatMap(({ own }) => { page++; return own.map(({ no, name, scale }) => ({ no, name, scale, shade: rows[no - 1]!.kind === 'shade', page })); });
        try {
          return fold.cut(indexPage(list, title)).map((x) => h('section', { class: `sheet-list is-${rows[0]!.turn}` }, x));
        } finally {
          fold.drop();
        }
      };
      let front = this.bare ? [] : index(1);
      if (front.length > 1) front = index(front.length);
      const pages = front.length + sheets.length;
      const all = [...front, ...sheets.map(({ turn: way, own }, i) => sheetPage({ paper, turn: way, per, own, title, page: front.length + i + 1, pages }))];
      const pageRule = (name: string, way: Turn): string => { const [w, tall] = PAPERS[`${paper}${way}`]!; return `@page${name}{size:${w}mm ${tall}mm;margin:${MARGIN}mm}`; };
      // 이름 있는 쪽을 모르는 브라우저는 첫 쪽의 방향으로 모두 찍는다
      const style = h('style', {}, [pageRule('', rows[0]!.turn), pageRule(' sheet-l', 'l'), pageRule(' sheet-p', 'p'), SHEET_CSS].join('\n'));
      printed = true;
      printPages(h('div', { class: 'print-sheet print-sheets', 'aria-hidden': 'true', 'data-i18n-skip': '', translate: 'no' }, style, ...all), undefined, drop);
      host.track('print');
      return [[`모두 ${fmtCount(pages)}쪽`]];
    }, '도면을 그리지 못했습니다.').finally(() => { if (!printed) drop(); });
  }
  private dxf(): void {
    const { d, host } = this;
    const nos = new Map(this.chosen.map((r, i) => [r, i + 1]));
    const rows = this.chosen.filter((r) => r.kind === 'line' && !noScale(r.subject));
    const unit = d.units.lengthUnit === 'inch' || d.units.lengthUnit === 'feet' || d.units.lengthUnit === 'yard' ? 'in' : 'mm';
    void this.work(rows.length, async (alive, step) => {
      const files: { name: string; text: string }[] = [];
      const view = this;
      const got = await pace((function* () {
        const made: { r: Row; lines: Lines; scale: number }[] = [];
        yield* view.steps(rows, true, step, (r, { lines, fit }) => { if (fit.scale !== null) made.push({ r, lines, scale: fit.scale }); });
        for (const { r, lines, scale } of made) {
          const { loops, texts, size } = sheetDxf(lines, scale / (unit === 'in' ? 25.4 : 1));
          files.push({ name: `${safeFileStem(`${nos.get(r)} ${mixText(view.title(r))}`, '.dxf')}.dxf`, text: yield* dxfSteps(loops, size, unit, texts) });
        }
        return true;
      })(), alive);
      if (!got) return null;
      const enc = new TextEncoder();
      const one = files.length === 1;
      const blob = one ? new Blob([files[0]!.text], { type: MESH_MIME.dxf }) : await buildZip(files.map(({ name, text }) => ({ name, data: enc.encode(text) })));
      if (!alive()) return null;
      const name = one ? nameOf(d.name, `-${files[0]!.name}`) : nameOf(d.name, '-drawings.zip');
      downloadBlob(blob, name);
      host.track('dxf');
      return [[F(name)]];
    }, 'DXF를 만들지 못했습니다.');
  }

  // ───────────────────────── 탭 ─────────────────────────

  private land(id: string): void {
    const x = this.body?.querySelector<HTMLElement>(`[data-sheet="${id}"]`);
    x?.focus({ preventScroll: true });
    if (x) queueMicrotask(() => x.scrollIntoView?.({ block: 'nearest' }));
  }
  private select<T extends string>(id: string, label: string, of: Readonly<Record<T, string>>, now: T, set: (v: T) => void, draw = false): HTMLElement {
    const x = h('select', { class: 'nest-input', 'data-sheet': id }, ...(Object.keys(of) as T[]).map((k) => h('option', { value: k }, of[k])));
    x.value = now;
    x.addEventListener('change', () => this.set(() => set(x.value as T), draw));
    return h('label', { class: 'nest-field' }, h('span', {}, label), x);
  }
  private input(id: string, label: string, value: string, empty: string, set: (v: string) => void): HTMLElement {
    const x = h('input', { type: 'text', class: 'nest-input', 'data-sheet': id, autocomplete: 'off', autocapitalize: 'off', autocorrect: 'off', spellcheck: 'false', placeholder: empty || null });
    x.value = value;
    x.addEventListener('input', () => this.set(() => set(x.value)));
    return h('label', { class: 'nest-field' }, h('span', {}, label), x);
  }
  private button(id: string, name: string, run: () => void, attrs: Record<string, string | boolean> = {}): HTMLButtonElement {
    const b = h('button', { class: 'mini-btn', type: 'button', 'data-sheet': id, ...attrs }, name);
    b.addEventListener('click', run);
    return b;
  }
  private row(r: Row, i: number): HTMLElement {
    const on = h('input', { type: 'checkbox', 'data-sheet': `on-${i}` });
    on.checked = r.on;
    on.addEventListener('change', () => this.set(() => (r.on = on.checked), true));
    const move = (to: number): void => {
      this.set(() => { this.rows.splice(to, 0, ...this.rows.splice(i, 1)); }, true);
      this.land(to < i ? (to ? `up-${to}` : 'down-0') : to < this.rows.length - 1 ? `down-${to}` : `up-${to}`);
    };
    // 면에 똑바로 선 장면인지는 잰 뒤에 안다: 칸을 두고 감춘다(tell)
    const free = r.subject.camera.projection === 'orthographic';
    const listed = !r.scale || SCALES.some((n) => scaleName(n) === r.scale);
    const scale = h('select', { class: 'nest-input', 'data-sheet': `scale-${i}` }, h('option', { value: '' }, '종이에 맞게'), ...SCALES.map((n) => h('option', { value: scaleName(n), ...SKIP }, scaleName(n))), h('option', { value: 'own' }, '직접 넣기'));
    scale.value = listed ? r.scale : 'own';
    scale.addEventListener('change', () => {
      this.set(() => (r.scale = scale.value === 'own' ? '1:15' : scale.value), true);
      if (scale.value === 'own') this.land(`own-${i}`);
    });
    const name = mixText(r.name);
    return h(
      'li',
      { class: 'sheet-row' },
      h('label', { class: 'prow opt' }, on, h('span', { class: 'name', ...SKIP }, ...mixNodes(r.name))),
      h('p', { class: 'hint sheet-about', 'data-about': String(i), ...SKIP }),
      ...(r.on ? [
        h(
          'div',
          { class: 'nest-fields' },
          this.input(`title-${i}`, '도면 이름', r.title, name, (v) => { r.title = v; }),
          this.select(`kind-${i}`, '그림', { line: '선', shade: '음영' }, r.kind, (v: Kind) => { [r.kind, r.fresh] = [v, false]; }),
          free ? h('label', { class: 'nest-field' }, h('span', {}, '축척'), scale) : null,
          free && !listed ? this.input(`own-${i}`, '축척 직접 넣기', r.scale, '1:15', (v) => { r.scale = v || '1:15'; }) : null,
          this.select(`turn-${i}`, '종이 방향', { l: '가로 방향', p: '세로 방향' }, r.turn, (v: Turn) => { r.turn = v; }),
        ),
      ] : []),
      h(
        'div',
        { class: 'order-moves' },
        this.button(`up-${i}`, '위로', () => move(i - 1), { 'aria-label': `${name} ${uiText('위로')}`, disabled: !i, 'data-i18n-keep': 'aria-label' }),
        this.button(`down-${i}`, '아래로', () => move(i + 1), { 'aria-label': `${name} ${uiText('아래로')}`, disabled: i === this.rows.length - 1, 'data-i18n-keep': 'aria-label' }),
      ),
    );
  }
  /** 그 그림이 어떻게 나오는지 */
  private about(r: Row): Mixed[] {
    const why = noScale(r.subject);
    const cut = cutsOf(r.subject, this.host.cuts()).length > 0;
    const along = r.seen === undefined ? 0 : this.lay(r, r.seen).along;
    const more: Mixed[] = [...(cut ? [['단면으로 자름']] : []), ...(along ? [[`보는 방향으로 놓인 치수 ${fmtCount(along)}개는 적지 않음`]] : [])];
    if (why === 'skew' && r.seen === undefined) return [['축척을 셈하는 중…']];
    if (why) return [[why === 'persp' ? '축척 없음: 원근으로 본 장면' : '축척 없음: 비스듬히 본 장면'], ...more];
    if (Number.isNaN(this.want(r))) return [['축척을 1:25처럼 적으세요.']];
    if (r.seen === undefined) return [['축척을 셈하는 중…']];
    const { scale, better } = this.lay(r, r.seen);
    const comma = usesDecimalComma(document.documentElement.lang);
    return [mix`축척 ${scaleName(scale!, comma)}`, ...(better ? [mix`종이를 넘어 가운데만 나옵니다. ${F(scaleName(better, comma))}이면 다 들어갑니다`] : []), ...more];
  }
  /** 상태만 다시 쓴다(칸의 초점은 그대로) */
  private tell(): void {
    const { body, busy } = this;
    if (!body) return;
    this.rows.forEach((r, i) => {
      const el = body.querySelector<HTMLElement>(`[data-about="${i}"]`);
      const text = r.on ? joinMixed(this.about(r)) : [];
      if (el && el.textContent !== mixText(text)) el.replaceChildren(...mixNodes(text));
      const own = body.querySelector(`[data-sheet="own-${i}"]`);
      for (const x of [own, body.querySelector(`[data-sheet="scale-${i}"]`)]) if (x) x.closest<HTMLElement>('.nest-field')!.hidden = !!noScale(r.subject);
      const kind = body.querySelector<HTMLSelectElement>(`[data-sheet="kind-${i}"]`);
      if (kind && kind.value !== r.kind) kind.value = r.kind;
      if (Number.isNaN(this.want(r))) own?.setAttribute('aria-invalid', 'true');
      else own?.removeAttribute('aria-invalid');
    });
    const rows = this.chosen;
    const bad = rows.some((r) => Number.isNaN(this.want(r)));
    const error = body.querySelector<HTMLElement>('.nest-error')!;
    const failed = this.error || (rows.length ? '' : '넣을 장면을 하나 이상 고르세요.');
    error.hidden = !failed;
    if (error.textContent !== failed) error.textContent = failed;
    const said: Mixed[] = [
      ...(busy ? [['도면을 그리는 중…']] : this.said.length ? this.said : rows.length ? [[`그림 ${fmtCount(rows.length)}개, 모두 ${fmtCount(this.pages())}쪽`]] : []),
      ...(this.failed ? [['고른 것을 이 브라우저에 기억하지 못했습니다. 이 창에서만 씁니다.']] : []),
    ];
    const told = JSON.stringify(said.map(mixText));
    if (told !== this.told) body.querySelector('.sheet-said')!.replaceChildren(...said.map((m) => h('p', { class: 'hint' }, ...mixNodes(m))));
    this.told = told;
    const bar = body.querySelector('progress')!;
    bar.hidden = !busy;
    if (!busy) bar.value = 0;
    for (const x of body.querySelectorAll<HTMLInputElement | HTMLSelectElement>('input, select')) x.disabled = busy;
    const go = body.querySelector<HTMLButtonElement>('[data-sheet="print"]')!;
    go.textContent = busy ? '취소' : '인쇄';
    go.disabled = !busy && (!rows.length || bad);
    body.querySelector<HTMLButtonElement>('[data-sheet="dxf"]')!.disabled = busy || bad || !rows.some((r) => r.kind === 'line' && !noScale(r.subject));
  }
  private draw(): void {
    const { body } = this;
    if (!body) return;
    const old = document.activeElement;
    const at = old instanceof HTMLElement && body.contains(old) ? old.dataset.sheet : undefined;
    const front = h('input', { type: 'checkbox', 'data-sheet': 'index' });
    front.checked = !this.bare;
    front.addEventListener('change', () => this.set(() => (this.bare = !front.checked)));
    body.replaceChildren(
      hint('SketchUp에서 만들어 둔 장면들을 표제란과 도면 목록이 있는 도면으로 묶어 인쇄합니다. 인쇄 창에서 PDF로 저장할 수도 있습니다.'),
      ...(this.d.pages.length ? [] : [hint('이 파일에는 장면이 없어 표준 뷰 넷에서 시작합니다.')]),
      h(
        'div',
        { class: 'nest-fields' },
        this.input('job', '건명', this.job, '', (v) => { this.job = v; }),
        this.input('who', '작성자', this.who, '', (v) => { this.who = v; }),
        this.select('paper', '종이', PAPER_NAMES, this.paper, (v) => { this.paper = v; }),
        this.select('per', '한 장에 놓을 그림', Object.fromEntries(PERS.map((n) => [n, `${fmtCount(n)}개`])) as Record<string, string>, String(this.per), (v) => { this.per = Number(v) as Per; }),
      ),
      h('label', { class: 'prow opt' }, front, h('span', { class: 'name' }, '첫 쪽에 도면 목록 넣기')),
      h('ol', { class: 'sheet-rows' }, ...this.rows.map((r, i) => this.row(r, i))),
      h('p', { class: 'nest-error', role: 'alert', hidden: true }),
      h('div', { class: 'sheet-said', role: 'status', ...SKIP }),
      h('progress', { max: 1, value: 0, 'aria-label': '도면을 그리는 중…', style: 'width:100%', hidden: true }),
      h(
        'div',
        { class: 'file-acts' },
        this.button('print', '인쇄', () => {
          if (!this.busy) return this.print();
          this.stop();
          this.tell();
          void this.measure();
        }),
        this.button('dxf', '선으로 낸 장면을 DXF로 저장', () => this.dxf()),
      ),
      hint('축척은 평행 투영으로 모형의 축과 나란히 보거나 보이는 면에 똑바로 선 장면에만 적습니다. 원근이나 비스듬히 본 그림은 자로 재면 틀립니다.'),
      hint('장면이 기억하지 않는 것(태그, 숨긴 것, 단면)은 지금 화면 그대로입니다. 안내선은 그리지 않습니다.'),
      hint('DXF는 실제 크기이고 장면마다 하나입니다. 보이는 선은 도면층 VISIBLE, 단면이 자른 자리는 SECTION, 치수선은 DIM, 글은 TEXT에 둡니다.'),
      hint('인쇄 창에서는 종이와 배율(100%)을 그대로 두세요. 바꾸면 축척이 어긋납니다.'),
    );
    this.told = '';
    this.tell();
    if (at) this.land(at);
  }
  render(host: HTMLElement): void {
    if (!this.rows.length) this.load();
    this.body = h('div', { class: 'nest sheets' });
    host.append(groupSection('도면 한 벌', this.body));
    this.draw();
    this.changed();
  }
}

/** 실제 크기의 DXF: 종이의 mm에 k(축척 ÷ 파일 단위)를 곱한다 */
export function sheetDxf(l: Lines, k: number): { loops: DxfLoop[]; texts: DxfText[]; size: P2 } {
  const [w, tall] = l.size;
  const cut = (from: readonly number[], layer: string): DxfLoop[] => Array.from({ length: from.length / 4 }, (_, i) => ({ layer, segs: [{ kind: 'line', a: [from[4 * i]! * k, from[4 * i + 1]! * k], b: [from[4 * i + 2]! * k, from[4 * i + 3]! * k] }] }));
  const at = (x: number, y: number): P2 => [(x / PX) * k, (tall - y / PX) * k];
  const marks: DxfLoop[] = [];
  for (const { kind, x, y, dx, dy, nx, ny, size } of l.marks) {
    const line = (a: readonly [number, number], b: readonly [number, number]): void => { marks.push({ layer: 'DIM', segs: [{ kind: 'line', a: at(a[0], a[1]), b: at(b[0], b[1]) }] }); };
    // dimmarks.ts markPath와 같은 모양: 1 빗금 · 2 점 · 3 닫힌 화살 · 4 열린 화살 · 5 연장선 넘침
    if (kind === 5) line([x, y], [x + 0.6 * size * dx, y + 0.6 * size * dy]);
    else if (kind === 1) { const v = (size / 2) * Math.SQRT1_2; line([x - (dx + nx) * v, y - (dy + ny) * v], [x + (dx + nx) * v, y + (dy + ny) * v]); }
    else if (kind === 2) marks.push({ layer: 'DIM', segs: [{ kind: 'circle', c: at(x, y), r: (Math.max(1.5, size / 4) / PX) * k }] });
    else {
      const [c, s] = [Math.cos(Math.PI / 9) * 1.1 * size, Math.sin(Math.PI / 9) * 1.1 * size];
      const [a, b] = [[x - dx * c + nx * s, y - dy * c + ny * s], [x - dx * c - nx * s, y - dy * c - ny * s]] as [[number, number], [number, number]];
      line([x, y], a);
      line([x, y], b);
      if (kind === 3) line(a, b);
    }
  }
  const texts = l.words.flatMap(({ it, at: p }): DxfText[] => {
    const lines = it.text.split('\n');
    const r = (p.angle * Math.PI) / 180;
    const [cx, cy] = [p.box.x + p.box.w / 2, p.box.y + p.box.h / 2];
    return lines.map((text, i) => { const off = (i - (lines.length - 1) / 2) * 1.2 * p.px; return { at: at(cx - off * Math.sin(r), cy + off * Math.cos(r)), h: ((0.75 * p.px) / PX) * k, text, mid: true, ...(p.angle ? { angle: -p.angle } : {}) }; });
  });
  return { loops: [...cut(l.solid, 'VISIBLE'), ...cut(l.cut, 'SECTION'), ...cut(l.notes, 'DIM'), ...marks], texts, size: [w * k, tall * k] };
}
