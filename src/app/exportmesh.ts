/**
 * 559차: 「3D 파일 저장」 창 — 지금 화면에 보이는 것만, 또는 고른 것만 STL·OBJ·GLB로 저장·공유한다(처음 열 때 받는 조각).
 * 전에는 STL 변환 쪽에서 파일을 다시 골라야 했고, 거기서는 막 열었을 때 보이는 것만 담겨 앱에서 끄거나 분리한 것을 반영할 길이 없었다.
 *
 * - 화면이 쥔 장면은 큰 모형이면 무늬를 놓고 법선·무늬 좌표를 줄인 것이라 저장에 쓰지 않는다. 연 파일(doc.source)을 새 해석 워커에서 다시 읽고(변환 쪽과 같은
 *   MeshMaker), 화면에서 센 범위(exportparts.ts)만 적는다. 모두 보이는 때의 결과는 변환 쪽과 바이트까지 같다.
 * - 만드는 동안 화면은 멈추지 않는다. 「취소」·✕·Esc·새 문서는 워커를 끝낸다. 크기로 막지 않고, 기기가 못 잡으면 워커의 메모리 글을 알린다.
 * - 저장해도 창을 닫지 않는다: 넣지 않은 것(숨긴 것·옮긴 거리·휜 무늬·해석 경고)을 변환 쪽과 같은 글로 남긴다.
 */
import { MeshMaker } from '../convert/make';
import { MeshRefused, meshSummary, type MeshFile } from '../convert/rules';
import type { SkpDoc } from './doc';
import { h, icon } from './dom';
import { downloadBlob } from './exporter';
import { exportScope, scopeEmpty } from './exportparts';
import { fileText, type Mixed } from './filetext';
import { formatBytes } from './format';
import { errorParts, mixNodes } from './i18n';
import { closeWatch, focusIfLost } from './kbd';
import type { MeshCut, MeshFormat } from './protocol';

export interface MeshDialogHost {
  doc(): SkpDoc | null;
  /** 560차: 지금 켜진 단면(없으면 빈 목록 — 「단면으로 자른 모양으로」 칸을 보이지 않는다) */
  cuts(): MeshCut[];
  /** 연 곳이 사라졌을 때 초점을 둘 곳(3D 보기) */
  home(): HTMLElement | null | undefined;
  notify(error: Mixed): void;
  /** 저장·공유를 마쳤다(방문 통계) */
  track(format: MeshFormat): void;
}

/** 이 형식의 파일을 공유 창에 넘길 수 있나(받는 형식은 브라우저마다 다르다 — 그림 공유와 달리 형식마다 묻는다) */
function canShare(file: File): boolean {
  try {
    return typeof navigator.share === 'function' && typeof navigator.canShare === 'function' && navigator.canShare({ files: [file] });
  } catch {
    return false;
  }
}

const FORMATS: readonly (readonly [MeshFormat, string, string])[] = [
  ['stl', 'STL', '형상만(3D 프린팅)'],
  ['obj', 'OBJ', '형상만'],
  ['glb', 'GLB', '재질과 무늬까지'],
];

export class MeshDialog {
  private el: HTMLElement | null = null;
  private readonly opts = { format: 'stl' as MeshFormat, picked: false, edges: false, cut: false };
  private opener: HTMLElement | null = null;
  private back: (() => void) | null = null;
  /** 만드는 중인 일(닫거나 취소하면 끝낸다) */
  private maker: MeshMaker | null = null;
  /** 공유 창이 떠 있다(그 사이 또 누르면 브라우저가 거절한다) */
  private sharing = false;

  constructor(
    private readonly host: MeshDialogHost,
    private readonly parent: HTMLElement,
  ) {}

  /** 560차: 단면을 켜고 끄면 열린 창의 칸도 맞춘다 */
  refresh: () => void = () => {};

  get isOpen(): boolean {
    return !!this.el;
  }

  close(): void {
    const el = this.el;
    if (!el) return;
    this.stop();
    this.back?.();
    this.back = null;
    // 초점이 상자 안(또는 아무 데도 없음)이었을 때만 연 곳으로 돌려준다(그림 저장 창과 같다)
    const active = document.activeElement;
    const restore = !active || active === document.body || el.contains(active);
    el.remove();
    this.el = null;
    const o = this.opener;
    this.opener = null;
    if (restore) for (const t of [o, this.host.home()]) focusIfLost(t);
  }

  private stop(): void {
    const m = this.maker;
    this.maker = null;
    m?.release();
  }

  open(): void {
    this.close();
    if (!this.host.doc()) return;
    const active = document.activeElement;
    this.opener = active instanceof HTMLElement && active !== document.body ? active : null;
    const o = this.opts;
    const status = h('div', { class: 'ex-status', 'aria-live': 'polite' });
    const bar = h('progress', { max: 1, 'aria-label': '3D 파일 만드는 중…', style: 'width:100%', hidden: true });
    /** 만들어 둔 파일: 고른 것·보이는 것이 그대로면 다시 만들지 않는다(누름 시간이 지나 거절된 공유를 다시 누를 때 — 그림 저장 508차 꼴) */
    let made: { key: string; file: MeshFile } | null = null;

    const radio = (name: string, on: boolean, label: string, small: string | null, set: () => void): HTMLElement => {
      const input = h('input', { type: 'radio', name });
      input.checked = on;
      input.addEventListener('change', () => {
        set();
        sync();
      });
      return h('label', { class: 'ex-opt' }, input, h('span', {}, label), small ? h('small', {}, small) : null);
    };
    const edgeBox = h('input', { type: 'checkbox' });
    edgeBox.checked = o.edges;
    edgeBox.addEventListener('change', () => (o.edges = edgeBox.checked));
    const edges = h('label', { class: 'ex-opt' }, edgeBox, h('span', {}, '모서리 선 넣기'));
    const cutBox = h('input', { type: 'checkbox' });
    cutBox.checked = o.cut;
    cutBox.addEventListener('change', () => {
      o.cut = cutBox.checked;
      sync();
    });
    const cut = h('label', { class: 'ex-opt' }, cutBox, h('span', {}, '단면으로 자른 모양으로'));
    const about = h('p', { class: 'ex-status' });
    const btn = (label: string, ico: string, cls: string, run: () => void): HTMLButtonElement => {
      const b = h('button', { class: `btn${cls}`, html: `${icon(ico, 16)}<span>${label}</span>` });
      b.addEventListener('click', run);
      return b;
    };
    const save = btn('저장', 'drop', ' primary', () => void run('save'));
    const share = btn('공유', 'share', '', () => void run('share'));
    const cancel = btn('취소', 'close', '', () => {
      this.stop();
      busy(false);
      lines(['저장을 취소했습니다.']);
    });
    // 낮은 화면은 두 묶음을 나란히 둔다(styles.css .ex-side)
    const form = [
      h('div', { class: 'ex-side' }, h('fieldset', { class: 'ex-group' }, h('legend', {}, '형식'), ...FORMATS.map(([f, label, small]) => radio('mesh-format', o.format === f, label, small, () => (o.format = f)))), edges),
      h(
        'div',
        { class: 'ex-side' },
        h(
          'fieldset',
          { class: 'ex-group' },
          h('legend', {}, '담을 것'),
          radio('mesh-scope', !o.picked, '화면에 보이는 것만', null, () => (o.picked = false)),
          radio('mesh-scope', o.picked, '고른 것만', null, () => (o.picked = true)),
        ),
        cut,
      ),
    ];
    /** 형식에 맞춰 모서리 선 칸과 공유 단추를, 켜진 단면이 있으면 자르기 칸을 보인다 */
    const sync = (): void => {
      edges.hidden = o.format !== 'glb';
      cut.hidden = !this.host.cuts().length;
      about.textContent = o.cut && !cut.hidden ? '켜진 단면이 자른 모양으로 저장합니다. 닫힌 입체는 자른 자리를 막습니다. 그리기 방식은 담지 않습니다.' : '단면으로 자른 자리와 그리기 방식은 담지 않습니다. 잘린 것도 온전한 모양으로 저장합니다.';
      share.hidden = !canShare(new File([new Uint8Array(1)], `x.${o.format}`, { type: TYPES[o.format] }));
    };
    const busy = (on: boolean): void => {
      const had = el.contains(document.activeElement);
      for (const x of el.querySelectorAll('input')) x.disabled = on;
      // 만드는 동안은 「취소」만
      sync();
      save.hidden = on;
      if (on) share.hidden = true;
      cancel.hidden = bar.hidden = !on;
      bar.removeAttribute('value');
      // 숨은 단추에 있던 초점을 쓸 수 있는 단추로(문서로 빠지면 Esc가 듣지 않는다)
      if (had) (on ? cancel : save).focus({ preventScroll: true });
    };
    // 앱 글뿐인 줄은 번역층이 옮기고, 파일 글이 섞인 줄은 지금 언어로 섞는다
    const lines = (...list: Mixed[]): void => {
      status.replaceChildren(...list.filter((x) => x.length).map((x) => (x.length === 1 && typeof x[0] === 'string' ? h('div', {}, x[0]) : h('div', { 'data-i18n-skip': '' }, ...mixNodes(x)))));
      // 낮은 화면(휴대폰 가로)은 창 안이 구른다 — 알림이 단추 아래에 가려지지 않게
      status.scrollIntoView?.({ block: 'nearest' });
    };

    const run = async (kind: 'save' | 'share'): Promise<void> => {
      const d = this.host.doc();
      if (!d?.source || this.maker || this.sharing) return;
      const format = o.format;
      const wire = format === 'glb' && o.edges;
      if (o.picked && !d.selection) {
        lines(['고른 것이 없습니다. 3D 보기나 구성 탭에서 고른 뒤 다시 누르세요.']);
        return;
      }
      const scope = exportScope(d, { sel: o.picked ? d.selection : null, pictures: format === 'glb', edges: wire });
      if (scopeEmpty(d, scope)) {
        // 모형에 놓은 그림뿐이면 까닭이 다르다(STL·OBJ는 변환 쪽처럼 그림을 담지 않는다)
        const picture = format !== 'glb' && !scopeEmpty(d, exportScope(d, { sel: o.picked ? d.selection : null, pictures: true, edges: false }));
        lines([picture ? '모형에 놓은 그림은 GLB로만 저장할 수 있습니다.' : o.picked ? '고른 것에 저장할 수 있는 보이는 면이 없습니다.' : '화면에 저장할 수 있는 면이 없습니다.']);
        return;
      }
      const cuts = o.cut ? this.host.cuts() : [];
      if (cuts.length) scope.cuts = cuts;
      const key = JSON.stringify([format, scope]);
      let file = made?.key === key ? made.file : null;
      const again = !!file;
      if (!file) {
        const maker = (this.maker = new MeshMaker());
        busy(true);
        lines(['3D 파일 만드는 중…']);
        try {
          file = await maker.make(new File([d.source], d.name), { format }, (f) => (bar.value = f), scope);
        } catch (e) {
          if (this.maker !== maker) return;
          lines();
          this.host.notify(e instanceof MeshRefused ? e.failure.text : errorParts(e));
        }
        // 그 사이 취소했거나 창을 닫았거나 다른 문서를 열었으면 내보내지 않는다
        if (this.maker !== maker) return;
        this.stop();
        busy(false);
        if (!file) return;
        made = { key, file };
      }
      const f = new File([file.blob], file.name, { type: file.blob.type });
      if (kind === 'save') downloadBlob(f, f.name);
      else {
        this.sharing = true;
        try {
          await navigator.share({ files: [f], title: f.name });
        } catch (e) {
          // 창을 닫았거나 다른 파일을 열었으면 앞 파일의 실패를 알리지 않는다
          if (this.el !== el) return;
          const why = (e as { name?: string })?.name;
          if (why === 'AbortError') lines();
          else if (why === 'NotAllowedError' && !again) lines(['파일이 준비되었습니다. "공유"를 한 번 더 누르세요.']);
          else this.host.notify(why === 'NotAllowedError' ? ['브라우저가 공유를 막았습니다. "저장"으로 저장한 뒤 그 파일을 공유하세요.'] : errorParts(e));
          return;
        } finally {
          this.sharing = false;
        }
      }
      this.host.track(format);
      lines(
        [fileText(f.name)],
        [`${meshSummary(file)} · ${formatBytes(f.size)}`],
        ...(file.notice ? [file.notice.title, file.notice.text] : []),
        ...(file.warnings ?? []),
        ...[file.open, file.bent, file.note].flatMap((x): Mixed[] => (x ? [[x]] : [])),
      );
    };

    const closeBtn = h('button', { class: 'icon-btn', title: '닫기', 'aria-label': '닫기', html: icon('close') });
    closeBtn.addEventListener('click', () => this.close());
    cancel.hidden = true;
    const el = h(
      'div',
      { class: 'export-dialog ex-mesh', role: 'dialog', 'aria-label': '3D 파일 저장', 'aria-modal': 'false' },
      h('div', { class: 'ex-head' }, h('b', { role: 'heading', 'aria-level': '2' }, '3D 파일 저장'), closeBtn),
      ...form,
      about,
      h('div', { class: 'ex-acts' }, save, share, cancel),
      bar,
      status,
    );
    el.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        this.close();
      }
    });
    this.back = closeWatch(() => this.close());
    this.refresh = () => {
      // 만드는 중이면 끝난 뒤 busy가 맞춘다
      if (this.el === el && !this.maker) sync();
    };
    sync();
    this.parent.append(el);
    this.el = el;
    save.focus();
  }
}

const TYPES: Readonly<Record<MeshFormat, string>> = { stl: 'model/stl', obj: 'model/obj', glb: 'model/gltf-binary' };
