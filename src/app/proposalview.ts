/**
 * 615차: 「마감 바꿔 보기」의 「제안서」(누를 때 받는 조각) — 안마다의 그림과 금액, 치수가 든 정면도와 평면도, 마감재 표를 한 벌로 인쇄한다(브라우저의 인쇄 창에서 PDF로 저장). 종이는 proposalpaper.ts다.
 * 전에는 3D 보기를 안마다 캡처해 다른 프로그램에서 표지와 금액, 치수를 붙여야 했다.
 *
 * - 무엇이 들고 빠지는지를 내기 전에 보인다. 재료비 · 품 · 이윤 · 부품 번호 · 철물 · 파일의 이름은 고를 수 없이 늘 빠진다
 * - 금액은 고객이 낼 합계뿐이고(견적서의 셈), 치수는 전체와 장마다의 폭(616차), 앞에서 보이는 빈 데뿐이다(안쪽의 치수와 판의 두께는 부품의 크기를 드러낸다). 다 셈하지 못한 안은 적지 않는다. 인쇄하기 전에 어느 안의 금액이 왜 빠지는지 말한다
 * - 그림은 고른 방향마다 처음 모형을, 안마다는 첫째 방향에서 찍는다. 첫째 방향은 표지에, 나머지는 「모습」에 놓는다. 지금 숨긴 것은 그림에도 없다
 * - 업체의 이름과 로고, 받는 사람, 날짜, 조건은 「견적서」에 적은 것을 쓴다. 제목과 소개 글, 고객이 볼 재질의 이름, 넣지 않을 것은 이 파일의 것으로 기억한다. 고른 방향은 기억하지 않는다
 */
import type { Box3, CameraState, Viewer3d } from 'opencad-viewer3d';
import { metadataForLanguage } from '../../site/i18n-core.mjs';
import { pace } from './apartmesh';
import { safeStorage } from './backdrop';
import { h } from './dom';
import { printPages } from './exporter';
import { visibleParts } from './exportparts';
import { fileText as F, isolateText, joinMixed, mix, type Mixed, nameText } from './filetext';
import type { FinishView } from './finishview';
import { ROLES, type Role, ROLE_KEYS, targetOf } from './finishjob';
import { fmtCount, nameOrder } from './format';
import { mixNodes, mixText, uiText } from './i18n';
import { moneyText } from './money';
import { folder } from './packlay';
import { hint } from './panel';
import { loadPaper, savePaper } from './paperstore';
import { MARGIN, PAPERS } from './printscale';
import { type Chip, LEFT_OUT, type Pitch, pitchPages, said } from './proposalpaper';
import { loadFirm } from './quotestore';
import type { QuoteView } from './quoteview';
import { type Plan, planOf, sheetOf, turnOf } from './sizelay';
import { gather, sizeSvg, sizeText } from './sizeview';
import { plainUnit } from './units';
import { lotMark } from './neststore';

export interface ProposalHost {
  finish: FinishView;
  quote(): Promise<QuoteView | null>;
  viewer(): Viewer3d | null;
  camera(box: Box3): CameraState | null;
  draw(): void;
  /** 630차: 칸에 넣을 가전의 표(정하지 않았으면 null) */
  niches(cls: string): Promise<HTMLElement | null>;
}
/** 넣을 것들 */
const PARTS = { views: '고른 방향의 그림', plan: '치수가 든 정면도와 평면도', options: '안마다의 그림', price: '안마다의 금액', table: '마감재 표', seats: '가전이 들어갈 자리', terms: '조건' } as const;
type Part = keyof typeof PARTS;
const VIEWS = 6;
/** 그림의 화소: 종이의 폭에서 200 dpi쯤 */
const WIDE = 1500;
const SKIP = { 'data-i18n-skip': '' };

/** 고객에게는 안쪽의 치수와 판의 두께를 적지 않는다. 앞에서 두 면이 다 보이는 빈 데(윗장과 상판 사이 같은 것)만 남긴다: 문과 문의 틈으로 보이는 선반은 아니다 */
export function outside(p: Plan): Plan {
  const seen = (axis: 0 | 1, u: number, from: number, to: number): number => p.views[0].reduce((s, { a, b, hidden }) => s + (hidden || Math.abs(a[axis] - u) > 0.1 || Math.abs(b[axis] - u) > 0.1 ? 0 : Math.max(0, Math.min(Math.max(a[1 - axis]!, b[1 - axis]!), to) - Math.max(Math.min(a[1 - axis]!, b[1 - axis]!), from))), 0);
  const open = (axis: 0 | 1) => (g: Plan['widths'][number]): boolean => [g.a, g.b].every((u) => seen(axis, u, g.from, g.to) >= Math.min(WIDTH, 0.9 * (g.to - g.from)));
  return { ...p, widths: p.widths.filter(open(0)), heights: p.heights.filter(open(1)), plates: [] };
}
/** 보이는 선이 이만큼은 이어져야 빈 데로 본다(mm) */
const WIDTH = 100;

export class ProposalView {
  private views: { at: CameraState; url: string }[] = [];
  private busy = false;
  private told: Mixed[] = [];
  private failed = '';
  private turn = 0;
  /** 마지막으로 그렸을 때 옛 답이었나 */
  private old = false;
  /** 빼기로 한 안(−1: 처음) */
  private readonly skip = new Set<number>();

  constructor(private readonly host: ProposalHost) {}

  reset(): void {
    this.turn++;
    this.busy = false;
    for (const { url } of this.views) URL.revokeObjectURL(url);
    [this.views, this.told, this.failed] = [[], [], ''];
    this.skip.clear();
  }
  private get kept(): NonNullable<ReturnType<FinishView['pitchKept']>> {
    return this.host.finish.pitchKept();
  }
  private on(p: Part): boolean {
    return !this.kept.off?.includes(p);
  }
  private get lang(): string {
    return document.documentElement.lang || 'ko';
  }
  private scale(v: Viewer3d): number {
    return Math.min(4, Math.max(1, WIDE / Math.max(1, v.canvas.clientWidth)));
  }

  // ───────────────────────── 화면 ─────────────────────────

  render(): HTMLElement {
    const { finish } = this.host;
    const { kept, busy } = this;
    this.old = finish.old;
    const field = (name: string, x: HTMLElement, wide = false): HTMLElement => h('label', { class: `nest-field${wide ? ' quote-wide' : ''}` }, h('span', {}, name), x);
    const title = h('input', { type: 'text', class: 'nest-input', 'data-finish': 'pitch-title', 'data-i18n-keep': 'placeholder', placeholder: uiText('가구 제안서'), maxlength: '120', autocomplete: 'off', spellcheck: 'false' });
    title.value = kept.title ?? '';
    title.addEventListener('input', () => finish.keepPitch({ title: title.value }, true));
    title.addEventListener('change', () => finish.keepPitch({ title: title.value.trim() }));
    const note = h('textarea', { class: 'nest-input', 'data-finish': 'pitch-note', rows: 3, maxlength: '2000', spellcheck: 'false' });
    note.value = kept.note ?? '';
    note.addEventListener('input', () => finish.keepPitch({ note: note.value }, true));
    note.addEventListener('change', () => finish.keepPitch({ note: note.value }));
    const check = (key: string, on: boolean, name: Mixed, set: (on: boolean) => void): HTMLElement => { const x = h('input', { type: 'checkbox', 'data-finish': key }); x.checked = on; x.disabled = busy; x.addEventListener('change', () => { set(x.checked); this.host.draw(); }); return h('label', { class: 'prow opt' }, x, h('span', { class: 'name', ...SKIP }, ...mixNodes(name))); };
    const all = finish.options().map((_, i) => this.name(i - 1));
    const button = (key: string, name: string, run: () => void, off = false, attrs: Record<string, string> = {}): HTMLButtonElement => { const b = h('button', { class: 'mini-btn', type: 'button', 'data-finish': key, disabled: off || busy, ...attrs }, name); b.addEventListener('click', run); return b; };
    const paper = h('select', { class: 'nest-input', 'data-finish': 'pitch-paper' }, ...Object.entries(PAPERS).map(([value, [, , name]]) => h('option', { value }, name)));
    paper.value = loadPaper(finish.d.units);
    paper.addEventListener('change', () => savePaper(finish.d.units, paper.value));
    const { inside, gone } = this.contents();
    const whys = this.priceless();
    const mats = this.materials();
    return h('div', { class: 'pitch', role: 'group', 'aria-label': '제안서' },
      h('h4', { class: 'nest-head' }, '제안서'),
      hint('고객에게 보일 것만 한 벌로 인쇄합니다. 인쇄 창에서 「PDF로 저장」을 고르면 파일이 됩니다. 업체의 이름과 로고, 받는 사람, 날짜, 조건은 「견적서」에 적은 것을 씁니다.'),
      h('div', { class: 'nest-fields' }, field('제목', title), field('종이', paper)),
      field('소개 글', note, true),
      h('h4', { class: 'nest-head' }, '그림의 방향'),
      hint(`3D 보기를 돌려 놓고 더합니다. ${fmtCount(VIEWS)}개까지이고, 하나도 없으면 지금 보는 방향입니다. 안마다의 그림은 첫째 방향에서 찍습니다.`),
      h('div', { class: 'file-acts' }, button('pitch-view', '지금 보는 방향 더하기', () => void this.add(), !this.host.viewer() || this.views.length >= VIEWS)),
      ...(this.views.length ? [h('ul', { class: 'pitch-thumbs' }, ...this.views.map(({ url }, k) => h('li', {}, h('img', { src: url, alt: uiText(`방향 ${k + 1}`) }), button(`pitch-del-${k}`, '빼기', () => { URL.revokeObjectURL(url); this.views.splice(k, 1); this.host.draw(); }, false, { 'aria-label': `방향 ${k + 1} 빼기` }))))] : []),
      h('h4', { class: 'nest-head' }, '넣을 안'),
      ...all.map((name, i) => check(`pitch-option-${i}`, !this.skip.has(i - 1), [F(name)], (on) => { this.skip[on ? 'delete' : 'add'](i - 1); })),
      h('h4', { class: 'nest-head' }, '넣을 것'),
      ...(Object.keys(PARTS) as Part[]).filter((p) => p !== 'seats' || finish.seated).map((p) => check(`pitch-${p}`, this.on(p), [PARTS[p]], (on) => finish.keepPitch({ off: [...(kept.off ?? []).filter((x) => x !== p), ...(on ? [] : [p])] }))),
      ...(mats.length ? [this.labels(mats)] : []),
      h('h4', { class: 'nest-head' }, '종이에 드는 것'),
      h('p', { class: 'hint pitch-in', ...SKIP }, ...mixNodes(said(inside))),
      h('h4', { class: 'nest-head' }, '종이에 없는 것'),
      h('p', { class: 'hint pitch-out', ...SKIP }, ...mixNodes(said(gone))),
      ...(whys.length ? [h('ul', { class: 'nest-left pitch-whys', ...SKIP }, ...whys.map((m) => h('li', {}, ...mixNodes(m))))] : []),
      h('p', { class: 'nest-error', role: 'alert', hidden: !this.failed }, this.failed),
      h('div', { class: 'file-acts' }, button('pitch-print', '제안서 인쇄', () => void this.print(), !this.host.viewer())),
      h('div', { class: 'pitch-said', role: 'status', ...SKIP }, ...(busy ? [h('p', { class: 'hint' }, uiText('제안서를 만드는 중…'))] : this.told.map((m) => h('p', { class: 'hint' }, ...mixNodes(m))))),
    );
  }
  /** 고객이 볼 재질의 이름 */
  private labels(mats: readonly string[]): HTMLElement {
    const { finish } = this.host;
    return h('details', { class: 'nest-turns' }, h('summary', { 'data-finish': 'pitch-labels' }, '고객이 볼 재질의 이름'), h('ul', { class: 'sums-list sets-list' }, ...mats.map((s, k) => {
      const mark = lotMark(s);
      const x = h('input', { type: 'text', class: 'nest-input', 'data-finish': `pitch-label-${k}`, 'data-i18n-keep': 'placeholder', placeholder: mixText([nameText(s)]), maxlength: '80', autocomplete: 'off', spellcheck: 'false' });
      x.value = this.kept.labels?.find(([m]) => m === mark)?.[1] ?? '';
      x.addEventListener('change', () => { const v = x.value.trim(); finish.keepPitch({ labels: [...(this.kept.labels ?? []).filter(([m]) => m !== mark), ...(v ? [[mark, v] as const] : [])] }); });
      return h('li', {}, h('label', { class: 'nest-turn' }, h('span', SKIP, ...mixNodes([nameText(s)])), x));
    })));
  }
  private async add(): Promise<void> {
    const v = this.host.viewer();
    if (!v) return;
    const at = this.framed(v);
    const { turn } = this;
    this.failed = '';
    try {
      const blob = await this.host.finish.shoot(-1, at, Math.min(1, 320 / Math.max(1, v.canvas.clientWidth)));
      if (!blob || turn !== this.turn) return;
      this.views.push({ at, url: URL.createObjectURL(blob) });
    } catch (e) {
      console.error(e);
      if (turn !== this.turn) return;
      this.failed = '그림을 만들지 못했습니다';
    }
    this.host.draw();
  }

  // ───────────────────────── 모으기 ─────────────────────────

  /** 지금 보는 방향. 멀리서 보고 있으면 보이는 것이 그림에 꽉 차게 당긴다. 가까이 다가간 것은 그대로 */
  private framed(v: Viewer3d): CameraState {
    const at = v.getCamera();
    const { scene } = this.host.finish.d;
    const [min, max] = [[Infinity, Infinity, Infinity], [-Infinity, -Infinity, -Infinity]];
    for (const [item, ranges] of visibleParts(this.host.finish.d)) {
      const m = scene.meshes[item];
      if (!m) continue;
      const { positions: P, origin: o = [0, 0, 0], indices: I } = m;
      const add = (i: number): void => { for (let c = 0; c < 3; c++) { const x = P[3 * i + c]! + o[c]!; if (x < min[c]!) min[c] = x; if (x > max[c]!) max[c] = x; } };
      for (const { start, count } of ranges ?? [{ start: 0, count: (I?.length ?? P.length / 3) / 3 }]) for (let k = 3 * start; k < 3 * (start + count); k++) add(I ? I[k]! : k);
    }
    const near = min[0]! <= max[0]! ? this.host.camera({ min: min as Box3['min'], max: max as Box3['max'] }) : null;
    return near && near.distance < at.distance ? near : at;
  }
  /** 고객에게는 「처음」이 아니라 「기본안」 */
  private name(k: number): string {
    return k < 0 ? uiText('기본안') : this.host.finish.nameOf(k);
  }

  /** 넣을 안들의 번호(−1: 처음) */
  private get picked(): number[] {
    return this.host.finish.options().flatMap((_, i) => (this.skip.has(i - 1) ? [] : [i - 1]));
  }
  /** 금액을 적지 못하는 안과 까닭 */
  private priceless(): Mixed[] {
    if (!this.on('options') || !this.on('price')) return [];
    const got = this.host.finish.compared();
    if (!got || this.host.finish.old) return [['금액을 넣으려면 위에서 「셈하기」를 먼저 누르세요. 지금 인쇄하면 금액 없이 나옵니다.']];
    return this.picked.flatMap((k): Mixed[] => { const x = got[k + 1]!; return x.price === null ? [mix`${F(this.name(k))}: 금액을 적지 않습니다. ${joinMixed(x.whys)}`] : []; });
  }
  private contents(): { inside: Mixed[]; gone: Mixed[] } {
    const { picked } = this;
    const n = Math.max(1, this.views.length);
    const has: Record<Part, Mixed> = { views: [`${uiText(PARTS.views)} ${fmtCount(n)}`], plan: [PARTS.plan], options: [F(`${uiText(PARTS.options)} ${fmtCount(picked.length)}`)], price: [PARTS.price], table: [PARTS.table], seats: [PARTS.seats], terms: [PARTS.terms] };
    const keys = (Object.keys(PARTS) as Part[]).filter((p) => (p !== 'price' || this.on('options')) && (p !== 'seats' || this.host.finish.seated));
    return { inside: [['표지(제목, 받는 사람, 날짜, 업체, 로고)'], ...keys.filter((p) => this.on(p)).map((p) => (p === 'views' ? [F(mixText(has[p]))] : has[p]))], gone: [...LEFT_OUT.map((s): Mixed => [s]), ...keys.filter((p) => !this.on(p)).map((p): Mixed => [PARTS[p]])] };
  }
  /** 갈래마다, 고른 안마다의 재질 */
  private table(): { role: Role; cells: string[][] }[] {
    const { finish } = this.host;
    const { parts, swaps } = finish.painted();
    return ROLE_KEYS.filter((r) => r !== 'other').flatMap((role) => {
      const own = parts.filter((p) => p.role === role);
      if (!own.length) return [];
      return [{ role, cells: this.picked.map((k) => [...new Set(own.flatMap((p) => p.face.filter(Boolean).map((s) => (k < 0 ? s : (targetOf(p, s, swaps[k]!) ?? s)))))]) }];
    });
  }
  private materials(): string[] {
    return [...new Set(this.table().flatMap((r) => r.cells.flat()))].sort(nameOrder);
  }
  private chip = (s: string): Chip => { const label = this.kept.labels?.find(([m]) => m === lotMark(s))?.[1]; const pic = this.host.finish.picOf(s); return { ...(pic ? { pic } : {}), name: label ? [F(label)] : s ? [nameText(s)] : ['칠하지 않은 면'], color: s ? this.host.finish.colorOf(s) : '#ffffff' }; };
  private changes(k: number): Pitch['options'][number]['changes'] {
    const { parts, swaps } = this.host.finish.painted();
    if (k < 0) return [];
    const seen = new Map<string, Pitch['options'][number]['changes'][number]>();
    for (const p of parts) for (const s of p.face) { const to = targetOf(p, s, swaps[k]!); if (to !== null && p.role !== 'other') seen.set(JSON.stringify([p.role, s, to]), { what: ROLES[p.role], from: this.chip(s), to: this.chip(to) }); }
    return [...seen.values()];
  }
  private async plan(alive: () => boolean): Promise<Pitch['plan']> {
    const { d, furn } = this.host.finish;
    const list = this.host.finish.listed();
    if (!list) return null;
    const got = await pace((function* () {
      const side = yield* furn.facing(furn.units[0] ?? furn.whole);
      const own = yield* gather(d, list, new Map(visibleParts(d)), furn.aparts);
      if (!own.bodies.length) return null;
      // 장마다의 폭은 같은 쪽을 보는 것만: 옆 벽의 장은 앞에서 보면 깊이다
      const tilt = turnOf(own.bodies);
      const unit = new Map<number, number>();
      for (const u of furn.units) {
        const mine = new Set(u.own);
        const bodies = own.bodies.filter((b) => mine.has(b.part!));
        if (bodies.length && Math.abs(turnOf(bodies) - tilt) < 0.5 && (yield* furn.facing(u)) % 2 === side % 2) for (const i of u.own) unit.set(i, u.no);
      }
      return yield* planOf({ ...own, side, align: true, unit: (part) => unit.get(part) ?? 0 });
    })(), alive);
    if (!got) return null;
    const [w, tall] = PAPERS[loadPaper(d.units)]!;
    const { per, name } = plainUnit(d.units);
    const n = (mm: number): string => sizeText(mm, per);
    const sheet = sheetOf(outside(got), [w - 2 * MARGIN, tall - 2 * MARGIN - 45], false, [uiText('앞에서 본 모양'), uiText('위에서 본 모양'), uiText('오른쪽에서 본 모양')], n);
    const [a, b, c] = got.size.map((v, i) => `${got.round[i] ? '≈ ' : ''}${n(v)}`);
    // 좁아서 그림에 적지 못한 폭이 있으면 모두 글로도 적는다
    const rows = sheet.narrow ? [...(got.units?.low ?? []).map((l) => ['아래쪽 장의 폭(왼쪽부터)', l] as const), ...(got.units?.high ?? []).map((l) => ['위쪽 장의 폭(왼쪽부터)', l] as const)] : [];
    return { svg: sizeSvg(sheet), size: joinMixed([mix`폭 ${F(a!)} × 깊이 ${F(b!)} × 높이 ${F(c!)} ${F(name)}`, ...rows.map(([say, l]) => mix`${F(uiText(say))}: ${F(`${l.map(([p, q]) => n(q - p)).join(', ')} ${name}`)}`)]) };
  }
  /** 종이에 적을 것 모두. urls: 다 쓴 뒤 놓을 그림의 주소 */
  private async pitch(alive: () => boolean, urls: string[]): Promise<Pitch | null> {
    const { finish } = this.host;
    const v = this.host.viewer();
    if (!v) return null;
    const { d, furn } = finish;
    const { kept } = this;
    const scale = this.scale(v);
    const shoot = async (k: number, at: CameraState): Promise<string> => { const b = await finish.shoot(k, at, scale); if (!b) return ''; const url = URL.createObjectURL(b); urls.push(url); return url; };
    const cameras = this.views.length ? this.views.map((x) => x.at) : [this.framed(v)];
    const views: string[] = [];
    for (const at of cameras) { views.push(await shoot(-1, at)); if (!alive()) return null; }
    const got = finish.old ? null : finish.compared();
    const lead = got?.[1 + (this.picked[0] ?? -1)];
    const options: Pitch['options'] = [];
    if (this.on('options')) for (const k of this.picked) {
      const x = this.on('price') ? got?.[k + 1] : undefined;
      const currency = got?.[0]?.trial?.currency ?? '';
      const money = (n: bigint): string => moneyText(n, currency, this.lang);
      const by = x?.price != null && lead?.price != null && x !== lead ? x.price - lead.price : 0n;
      options.push({ name: this.name(k), pic: k < 0 ? views[0]! : await shoot(k, cameras[0]!), changes: this.changes(k), price: x?.price == null ? '' : money(x.price), more: by ? mixText(by > 0n ? mix`${F(this.name(this.picked[0]!))}보다 ${F(money(by))} 더` : mix`${F(this.name(this.picked[0]!))}보다 ${F(money(-by))} 덜`) : '' });
      if (!alive()) return null;
    }
    const plan = this.on('plan') ? await this.plan(alive) : null;
    if (!alive()) return null;
    const firm = loadFirm(safeStorage());
    const quote = furn.kept?.quote;
    const rows = this.on('table') ? this.table() : [];
    const day = quote?.date ? new Date(`${quote.date}T12:00:00`) : new Date();
    void d;
    return {
      title: kept.title || uiText('가구 제안서'), note: kept.note ?? '', to: quote?.to ?? '', date: day.toLocaleDateString(this.lang),
      firm: { name: firm.name, contact: firm.contact, logo: firm.logo }, cover: views[0] ?? '', views: this.on('views') ? views.slice(1) : [], plan, options,
      tax: got?.[0]?.trial?.quote?.tax !== undefined && got[0].trial.quote.tax !== 'none' ? '부가세 포함' : '',
      table: rows.length ? { heads: this.picked.map((k) => this.name(k)), rows: rows.map((r) => ({ role: ROLES[r.role], cells: r.cells.map((l) => l.map(this.chip)) })) } : null,
      seats: this.on('seats') ? await this.host.niches('print-list pitch-doc pitch-table print-table') : null,
      terms: this.on('terms') ? (quote?.terms ?? firm.terms) : '',
    };
  }

  // ───────────────────────── 인쇄 ─────────────────────────

  private async print(): Promise<void> {
    if (this.busy) return;
    // 화면에 보인 뒤 다른 묶음에서 값을 고쳤다: 보인 것과 다른 종이를 내지 않는다
    if (this.on('options') && this.on('price') && this.host.finish.old && !this.old) {
      this.failed = '값이나 원판을 고쳤습니다. 「셈하기」를 누르면 다시 셈합니다.';
      return this.host.draw();
    }
    const turn = ++this.turn;
    const alive = (): boolean => turn === this.turn;
    const { d } = this.host.finish;
    [this.busy, this.failed, this.told] = [true, '', []];
    this.host.draw();
    const urls: string[] = [];
    let fold: ReturnType<typeof folder> | null = null;
    let sent = false;
    try {
      const x = await this.pitch(alive, urls);
      if (!x) return;
      const size = loadPaper(d.units);
      const [w, tall] = PAPERS[size]!;
      const { cut } = (fold = folder(size));
      const top = (): HTMLElement => h('p', { class: 'pack-top' }, h('span', {}, x.title), h('b', {}, h('span', { class: 'pack-no' }, '00 / 00')));
      const pages = pitchPages(x).flatMap((doc, i) => cut(doc, i ? top() : undefined).map((y) => h('section', { class: 'pack-page' }, i ? top() : null, y)));
      pages.forEach((p, i) => { const no = p.querySelector('.pack-no'); if (no) no.textContent = `${i + 1} / ${pages.length}`; });
      const sheet = h('div', { class: 'print-sheet print-pack print-pitch', 'aria-hidden': 'true', ...SKIP, translate: 'no' }, h('style', {}, `@page{size:${w}mm ${tall}mm;margin:${MARGIN}mm}`), ...pages);
      // 그림을 모두 받은 다음에 인쇄 창을 연다
      await Promise.all([...sheet.querySelectorAll('img')].map((img) => img.decode?.().catch(() => undefined)));
      if (!alive()) return;
      // PDF의 이름에 모형 파일의 이름이 가지 않게(quoteview.ts와 같다)
      document.title = [x.title, x.to.split('\n')[0]!].filter(Boolean).join(' ');
      sent = true;
      printPages(sheet, undefined, () => { urls.forEach((u) => URL.revokeObjectURL(u)); document.title = `${isolateText(d.name)} - ${metadataForLanguage('ko').siteName}`; });
      this.told = [[`모두 ${fmtCount(pages.length)}쪽`]];
    } catch (e) {
      console.error(e);
      if (alive()) this.failed = '제안서를 만들지 못했습니다.';
    } finally {
      fold?.drop();
      if (!sent) urls.forEach((u) => URL.revokeObjectURL(u));
      if (alive()) { this.busy = false; this.host.draw(); }
    }
  }
}
