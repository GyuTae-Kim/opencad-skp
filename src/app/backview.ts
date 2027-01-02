/**
 * 635차: 고친 가구를 보는 동안의 「SketchUp으로 되돌리기」(누를 때 받는 조각) — 앱에서 고친 가구를 SketchUp이 여는 COLLADA 파일(.dae)로 저장한다. 적고 다시 풀어 견주는 것은 워커가 한다(convert/backjob.ts). 여기서는 무엇을 담을지 묻고, 담지 못하는 것과 달라진 것을 저장하기 전에 말한다.
 * 전에는 앱에서 크기 · 벽 · 구멍 · 이음까지 고쳐도 설계한 사람의 SketchUp 파일은 옛것이라, 같은 일을 손으로 다시 했다.
 *
 * - 먼저 만들고, 담지 못하는 것을 본 다음 저장한다. 다시 풀어 견준 것이 화면의 가구와 다르면 저장할 것이 없다
 * - 무엇이 달라졌는지는 글로도 저장한다: 가구마다의 폭 · 높이 · 깊이, 부품의 새 크기와 구멍, 더하거나 없어진 부품
 * - 638차: 무늬 그림은 .dae 곁의 파일이라 함께 압축해 준다. 무늬가 없는 가구면 .dae 그대로다
 * - SKP를 고치거나 쓰지 않는다. SketchUp을 켜서 열어 본 것이 아니므로 처음 한 번은 빈 모형에서 열어 재어 보라고 말한다
 */
import type { MeshFile } from '../convert/rules';
import type { SkpDoc } from './doc';
import { h } from './dom';
import { downloadBlob } from './exporter';
import { fileText as F, joinMixed, mix, type Mixed } from './filetext';
import { fmtCount, fmtNum, formatBytes } from './format';
import type { FurnView, Unit } from './furnview';
import { mixNodes, mixText, uiText } from './i18n';
import { standing, unitsOf } from './loadworld';
import { moreBtn } from './more';
import { unitText } from './owners';
import { hint } from './panel';
import { nameOf } from './partscsv';
import { put } from './platetext';
import type { BackAsk, BackReport } from './protocol';
import { plainUnit } from './units';

export interface BackHost {
  show(): void;
  make(ask: BackAsk, step: (f: number) => void): Promise<MeshFile | { why: Mixed }>;
  /** 처음 모형의 가구들(지은 부엌이면 그것) */
  furn: FurnView;
  d: SkpDoc;
  /** 차례로 한 고침의 이름 */
  did: readonly string[];
  /** 파일에 붙일 이름 */
  name: string;
}
const SKIP = { 'data-i18n-skip': '' };
/** 이 앱이 확인하지 못한 것 */
const CAUTION = 'SketchUp을 켜서 열어 본 것은 아닙니다. 처음 한 번은 빈 모형에서 열어 줄자로 재어 보고 쓰세요. 그룹과 컴포넌트를 SketchUp이 어느 것으로 여는지, 부드러운 모서리를 법선으로 알아보는지, 나눠 적은 조각이 한 면으로 합쳐지는지는 확인하지 못했습니다.';
const HOW = 'SketchUp에서 「파일 > 가져오기」를 누르고 파일의 종류를 COLLADA(.dae)로 고릅니다. 「Options」의 「Merge Coplanar Faces」는 처음처럼 켜 두세요. 구멍이 있거나 오목한 면은 조각으로 나눠 적었는데, 이 칸이 재질이 같은 한 평면의 조각을 한 면으로 합칩니다. 끄면 나눈 선이 남고, 켜 두면 한 평면에서 일부러 나눠 그린 선도 지워질 수 있습니다. 이름에 띄어쓰기나 기호가 있으면 규격에 맞지 않는다고 물을 수 있는데, 그대로 가져오면 이름이 지켜집니다.';
const WRONG: Readonly<Record<BackReport['wrong'][number]['why'], string>> = { name: '이름이 다름', tree: '그룹의 짜임이 다름', points: '꼭짓점의 자리가 다름', area: '면의 넓이나 재질이 다름', volume: '부피나 면의 앞뒤가 다름', paint: '재질의 색이 다름', unit: '단위나 위쪽이 다름', print: '무늬의 자리가 다름' };
/** 638차: 무늬 그림을 함께 담은 파일 */
const UNZIP = '먼저 압축을 풀고, .dae와 textures 폴더를 같은 자리에 둔 채 .dae를 가져오세요. 압축을 풀지 않고 열거나 .dae만 옮기면 무늬가 없이 열립니다. 무늬 그림의 크기와 자리를 SketchUp이 그대로 읽는지는 확인하지 못했으니, 처음 한 번은 나뭇결의 쪽과 크기를 보세요.';
const LINES = 30;

export class BackView {
  private only = false;
  private plain = false;
  /** 638차: 무늬 그림도 담는다 */
  private pics = true;
  private busy = false;
  private step = 0;
  private failed: Mixed = [];
  private said: Mixed = [];
  private made: { file: MeshFile; report: BackReport } | null = null;
  private live: HTMLElement | null = null;
  private gone = false;

  constructor(private readonly host: BackHost) {}

  /** 보던 가구를 떠났다 */
  drop(): void {
    this.gone = true;
  }
  private get per(): { per: number; name: string } {
    return plainUnit(this.host.d.units);
  }
  private readonly n = (mm: number): string => fmtNum(mm / this.per.per, 1 + Math.ceil(Math.log10(this.per.per)));
  private len(mm: number): string {
    return `${this.n(mm)} ${this.per.name}`;
  }
  private size(l: readonly number[]): string {
    return `${l.map(this.n).join(' × ')} ${this.per.name}`;
  }

  /** 처음 가구마다의 든 부품과 앞 */
  private async units(): Promise<BackAsk['units']> {
    const { furn, d } = this.host;
    if (!(await furn.ready())) return [];
    const out: BackAsk['units'] = [];
    for (const u of unitsOf(furn)) {
      const own = u.own.filter((i) => furn.aparts[i]);
      if (!own.length) continue;
      const g = standing(d, furn, own, u);
      let r = g.next();
      while (!r.done) r = g.next();
      const { right, front } = r.value.at;
      out.push({ no: u.no, own: [...own], right: [right[0]!, right[1]!], front: [front[0]!, front[1]!] });
    }
    return out;
  }
  private async make(): Promise<void> {
    if (this.busy) return;
    [this.busy, this.failed, this.said, this.made, this.step] = [true, [], [], null, 0];
    this.redraw();
    try {
      const ask: BackAsk = { loose: uiText('모형에 바로 놓인 형상'), when: `${new Date().toISOString().slice(0, 19)}Z`, units: await this.units(), ...(this.only ? { only: true as const } : {}), ...(this.plain ? { plain: true as const } : {}), ...(this.pics ? { zip: this.fileName('.dae') } : {}) };
      const file = await this.host.make(ask, (f) => { this.step = f; const bar = this.live?.querySelector('progress'); if (bar) bar.value = f; });
      if (this.gone) return;
      if ('why' in file) this.failed = file.why;
      else if (!file.back) this.failed = ['파일을 만들지 못했습니다.'];
      else if (file.back.wrong.length) this.failed = mix`지은 파일을 다시 읽어 보니 화면의 가구와 달라 저장하지 않습니다: ${put(joinMixed(file.back.wrong.slice(0, 4).map(({ why, name }): Mixed => (name ? mix`${F(name)} ${put([WRONG[why]])}` : [WRONG[why]])), ', '))}`;
      else if (!file.blob.size) this.failed = [this.only ? '처음 모형과 달라진 가구가 없습니다.' : '담을 면이 없습니다.'];
      else this.made = { file, report: file.back };
    } catch (e) {
      console.error(e);
      if (this.gone) return;
      this.failed = ['파일을 만들지 못했습니다.'];
    }
    this.busy = false;
    this.redraw();
    this.live?.querySelector<HTMLElement>(this.made ? '[data-back="save"]' : '[data-back="make"]')?.focus({ preventScroll: true });
  }

  // ───────────────────────── 글 ─────────────────────────

  /** 담지 못하는 것 */
  private lost({ lost: x }: BackReport): Mixed[] {
    return ([
      [x.textures, `무늬 그림이 든 재질 ${fmtCount(x.textures)}가지: 이름과 평균 색만 담고 그림은 빠집니다`],
      [x.back, `뒷면에 다른 재질을 칠한 면 ${fmtCount(x.back)}개: 뒷면의 재질이 빠집니다`],
      [x.tags[0], `태그 ${fmtCount(x.tags[0])}가지: 붙어 있던 ${fmtCount(x.tags[1])}개가 태그 없이 들어갑니다`],
      [x.hidden, `숨겼거나 끈 태그의 면 ${fmtCount(x.hidden)}개: 넣지 않습니다`],
      [x.dynamic, `동적 컴포넌트 ${fmtCount(x.dynamic)}개: 모양만 담고 속성이 빠집니다`],
      [x.attrs, `그 밖의 속성이 든 것 ${fmtCount(x.attrs)}개: 속성이 빠집니다`],
      [x.pictures, `모형에 놓은 그림 ${fmtCount(x.pictures)}장: 넣지 않습니다`],
      [x.wires, `면 없이 선만 그린 그룹 ${fmtCount(x.wires)}개: 넣지 않습니다`],
      [x.scenes, `장면 ${fmtCount(x.scenes)}개: 넣지 않습니다`],
      [x.notes, `글과 치수 ${fmtCount(x.notes)}개: 넣지 않습니다`],
      [x.guides, '보조선: 넣지 않습니다'],
      [x.sections, `단면 ${fmtCount(x.sections)}개: 넣지 않습니다`],
      [x.locked, `잠근 것 ${fmtCount(x.locked)}개: 잠금이 풀립니다`],
      [x.boards, `항상 카메라를 보는 컴포넌트 ${fmtCount(x.boards)}개: 놓인 자리에 멈춰 있습니다`],
      [+x.loose, '모형이 커서 그룹의 짜임을 읽지 못했습니다: 면만 담깁니다'],
    ] as [number, string][]).flatMap(([n, t]) => (n ? [[t]] : []));
  }
  /** 담았지만 달라지는 것 */
  private minded({ raw, split, renamed, forked, warped }: BackReport): Mixed[] {
    return ([
      [split, `구멍이 있거나 오목한 면 ${fmtCount(split)}개: 조각으로 나눠 적습니다. 가져올 때 「Merge Coplanar Faces」를 켜 두세요. 끄면 나눈 선이 남습니다`],
      [warped, `원근으로 비튼 무늬가 있는 면 ${fmtCount(warped)}개: 세모로 나눠 적습니다. 세모 속의 무늬는 조금 달라질 수 있습니다`],
      [raw, `둘레를 한 줄로 잇지 못한 면 ${fmtCount(raw)}개: 세모로 나뉘어 들어갑니다`],
      [renamed, `이름 ${fmtCount(renamed)}개: 쓸 수 없는 글자를 _로 바꿉니다`],
      [forked, `컴포넌트 ${fmtCount(forked)}가지: 고치면서 모양이나 색이 달라져 「이름#1」처럼 나뉩니다`],
    ] as [number, string][]).flatMap(([n, t]) => (n ? [[t]] : []));
  }
  /** 달라진 것: 가구마다의 크기와 자리, 부품 */
  private changed({ units, parts }: BackReport): { units: Mixed[]; parts: Mixed[] } {
    const all: ReadonlyMap<number, Unit> = new Map(unitsOf(this.host.furn).map((u) => [u.no, u]));
    const whole = (u: Unit | undefined): Mixed => (u?.name.length ? [F(unitText(u))] : ['가구']);
    const one = (name: string, was: number, now: number): Mixed[] => (Math.abs(was - now) <= 0.05 ? [] : [mix`${put([name])} ${F(`${this.n(was)} → ${this.len(now)}`)}`]);
    const went = (by: number, more: (v: string) => string, less: (v: string) => string): Mixed[] => (Math.abs(by) <= 0.05 ? [] : [[(by > 0 ? more : less)(this.len(Math.abs(by)))]]);
    return {
      units: units.map(({ no, was, now, by }) => {
        const l = [...one('폭', was[0], now[0]), ...one('높이', was[2], now[2]), ...one('깊이', was[1], now[1]), ...went(by[0], (v) => `오른쪽으로 ${v} 옮김`, (v) => `왼쪽으로 ${v} 옮김`), ...went(by[1], (v) => `앞으로 ${v} 옮김`, (v) => `뒤로 ${v} 옮김`), ...went(by[2], (v) => `위로 ${v} 옮김`, (v) => `아래로 ${v} 옮김`)];
        return mix`${put(whole(all.get(no)))}: ${put(l.length ? joinMixed(l, ', ') : ['크기는 그대로이고 부품이나 구멍이 달라짐'])}`;
      }),
      parts: parts.map(({ what, name, count, was, now, holes }) => {
        const own = mix`${put([name ? F(name) : '이름 없는 부품'])} × ${F(fmtCount(count))}`;
        const cut: Mixed = holes ? mix`구멍과 홈 ${F(`${fmtCount(holes[0])} → ${fmtCount(holes[1])}`)}` : [];
        if (what === 'new') return mix`더함: ${put(own)}, ${F(this.size(now!))}`;
        if (what === 'gone') return mix`없어짐: ${put(own)}, ${F(this.size(was!))}`;
        if (what === 'holes') return mix`${put(own)}: ${put(cut)}`;
        return mix`${put(own)}: ${F(`${this.size(was!)} → ${this.size(now!)}`)}${put(cut.length ? mix`, ${put(cut)}` : [])}`;
      }),
    };
  }
  private note(r: BackReport): string {
    const { units, parts } = this.changed(r);
    const part = (title: string, l: readonly Mixed[]): string[] => (l.length ? ['', uiText(title), ...l.map((m) => `- ${mixText(m)}`)] : []);
    return [
      `${this.host.name} · ${new Date().toLocaleDateString(document.documentElement.lang || undefined)}`,
      `${uiText('한 고침')}: ${this.host.did.map((x) => uiText(x)).join(', ')}`,
      ...part('달라진 가구', units), ...part('달라진 부품', parts), ...part('담지 못하는 것', this.lost(r)), ...part('살필 것', this.minded(r)),
      '', uiText('SketchUp에서 여는 법'), ...(r.images ? [uiText(UNZIP)] : []), uiText(HOW), uiText(CAUTION), '',
    ].join('\r\n');
  }

  // ───────────────────────── 화면 ─────────────────────────

  private redraw(): void {
    const { live } = this;
    if (!live) return;
    const at = (document.activeElement as HTMLElement | null)?.dataset.back;
    const had = live.contains(document.activeElement);
    live.replaceChildren(...this.answered());
    if (had && at) live.querySelector<HTMLElement>(`[data-back="${at}"]`)?.focus({ preventScroll: true });
  }
  private button(key: string, name: string, run: () => void, off = false): HTMLButtonElement {
    const b = h('button', { class: 'mini-btn', type: 'button', 'data-back': key, disabled: off }, name);
    b.addEventListener('click', run);
    return b;
  }
  private list(title: string, l: readonly Mixed[]): HTMLElement[] {
    if (!l.length) return [];
    const ul = h('ul', { class: 'nest-lots', ...SKIP });
    const add = (k: number): HTMLElement => { const li = h('li', { tabindex: '-1' }, ...mixNodes(l[k]!)); ul.append(li); return li; };
    const to = Math.min(LINES, l.length);
    for (let k = 0; k < to; k++) add(k);
    const more = moreBtn(l.length, to, LINES, (from, end) => { const first = add(from); for (let k = from + 1; k < end; k++) add(k); return first; });
    return [h('h4', { class: 'nest-head' }, title), ul, ...(more ? [more] : [])];
  }
  private answered(): HTMLElement[] {
    const { busy, failed, made } = this;
    const said = h('p', { class: 'cmp-status', role: 'status', ...SKIP }, ...mixNodes(busy ? ['파일을 만들고 다시 읽어 견주는 중…'] : this.said));
    const out: HTMLElement[] = [h('div', { class: 'file-acts' }, this.button('make', '파일 만들기', () => void this.make(), busy)), ...(failed.length ? [h('p', { class: 'nest-error', role: 'alert', ...SKIP }, ...mixNodes(failed))] : [])];
    if (made) {
      const r = made.report;
      const { units, parts } = this.changed(r);
      const lost = this.lost(r);
      out.push(
        h('p', {}, `다시 읽어 견주었습니다. 놓인 것 ${fmtCount(r.nodes)}개, 컴포넌트 ${fmtCount(r.defs)}가지(여러 번 쓴 것 ${fmtCount(r.shared)}가지), 재질 ${fmtCount(r.paints)}가지의 자리와 크기, 넓이, 부피, 이름이 화면의 가구와 같습니다.`),
        ...this.list('담지 못하는 것', lost), ...(lost.length ? [] : [h('p', {}, '담지 못하는 것이 없습니다.')]), ...this.list('살필 것', this.minded(r)),
        ...this.list('달라진 가구', units), ...this.list('달라진 부품', parts),
        h('div', { class: 'file-acts' }, this.button('save', '저장', () => this.save()), this.button('note', '달라진 것을 글로 저장', () => this.saveNote())),
        h('p', { class: 'hint', ...SKIP }, `${this.saved(r)} · ${formatBytes(made.file.blob.size)}`),
        ...(r.images ? [h('p', {}, `무늬 그림 ${fmtCount(r.images)}장을 .dae와 함께 압축 파일 하나에 담았습니다.`)] : []),
        h('h4', { class: 'nest-head' }, 'SketchUp에서 여는 법'), ...(r.images ? [hint(UNZIP)] : []), hint(HOW), hint(CAUTION),
      );
    }
    out.push(said);
    if (busy) out.push(h('progress', { max: 1, value: this.step, 'aria-label': '파일을 만들고 다시 읽어 견주는 중…', style: 'width:100%' }));
    return out;
  }
  private fileName(tail: string): string {
    return nameOf(`${this.host.name}.skp`, tail);
  }
  /** 저장할 이름: 무늬 그림을 담았으면 압축 파일이다 */
  private saved(r: BackReport): string {
    return this.fileName(r.images ? '.zip' : '.dae');
  }
  private save(): void {
    const { made } = this;
    if (!made) return;
    const name = this.saved(made.report);
    downloadBlob(new Blob([made.file.blob], { type: made.report.images ? 'application/zip' : 'model/vnd.collada+xml' }), name);
    this.said = [F(name)];
    this.redraw();
  }
  private saveNote(): void {
    const { made } = this;
    if (!made) return;
    downloadBlob(new Blob(['\uFEFF', this.note(made.report)], { type: 'text/plain;charset=utf-8' }), this.fileName('-changes.txt'));
    this.said = [F(this.fileName('-changes.txt'))];
    this.redraw();
  }
  private forget(): void {
    if (!this.made && !this.failed.length) return;
    [this.made, this.failed, this.said] = [null, [], []];
    this.redraw();
  }

  render(el: HTMLElement): void {
    const scope = (on: boolean, name: string): HTMLElement => { const x = h('input', { type: 'radio', name: 'back-scope', 'data-back': on ? 'only' : 'all' }); x.checked = this.only === on; x.addEventListener('change', () => { this.only = on; this.forget(); }); return h('label', { class: 'prow opt' }, x, h('span', { class: 'name' }, name)); };
    const plain = h('input', { type: 'checkbox', 'data-back': 'plain' });
    plain.checked = this.plain;
    plain.addEventListener('change', () => { this.plain = plain.checked; this.forget(); });
    const pics = h('input', { type: 'checkbox', 'data-back': 'pics' });
    pics.checked = this.pics;
    pics.addEventListener('change', () => { this.pics = pics.checked; this.forget(); });
    this.live = h('div', {});
    el.append(h('div', { class: 'back-box' },
      h('h4', { class: 'nest-head' }, 'SketchUp으로 되돌리기'),
      hint('고친 가구를 SketchUp이 여는 COLLADA 파일(.dae)로 저장합니다. 그룹과 컴포넌트의 짜임, 이름, 자리와 축, 구멍 난 면과 모서리, 재질의 이름과 색, 무늬를 담습니다. 원점과 축은 처음 모형 그대로입니다. SketchUp 파일(.skp)은 고치지 않습니다.'),
      h('div', { role: 'radiogroup', 'aria-label': '파일에 담을 것' }, scope(false, '보이는 것 모두'), scope(true, '처음 모형과 달라진 가구만')),
      h('label', { class: 'prow opt' }, pics, h('span', { class: 'name' }, '무늬 그림도 담는다(.dae와 그림을 압축 파일 하나로)')),
      h('label', { class: 'prow opt' }, plain, h('span', { class: 'name' }, '이름의 띄어쓰기와 기호를 _로 바꾼다(규격 검사에 걸리지 않게)')),
      this.live));
    this.redraw();
  }
}
