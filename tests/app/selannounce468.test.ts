// @vitest-environment jsdom
/**
 * 468차(STEP 475차 꼴 — 사용자 동작의 결과로 보이는 상태 글이 화면 읽기 프로그램 알림 영역에 빠지는 자리, WCAG 2.2 SC 4.1.3 Status Messages):
 * 넓은 화면·마우스에서 그룹·컴포넌트를 고르면 상태 줄에 「고른 것: …」이 보이고, 그 결과는 패널이 열려 있으면 패널 아래 띠가,
 * 패널이 닫혀 있으면 고른 것 카드가 알린다(둘 다 aria-live). 그런데 카메라 띠(보기 설정·걷기)가 열려 있으면 카드는 그 자리를 비켜 숨는다
 * (refreshSelBar의 `e.camBar.hidden` 조건) — 패널도 닫혔으면 고른 결과가 상태 줄에만 보이고 어느 알림 칸에도 들지 않았다.
 * 실제 앱(SkpViewerApp.mount + 실제 코어 뷰어 — 캔버스 문맥만 가짜 WebGL2, newdocstate464 꼴)으로 고르기 전후 보이는 알림 칸의 글이
 * 바뀌었는지 센다(대조: 패널 열림 + 카메라 띠 열림 · 패널 닫힘 + 카메라 띠 닫힘).
 * 파일 끝에 바꾼 프로토타입·전역을 되돌린다(공용 규칙 18·19번).
 */
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { FakeGL, fake2d } from '../fakegl/fakegl';
import { createDoc, type SkpDoc } from '../../src/app/doc';
import { skpToScene } from '../../src/index';
import { sampleSkpBytes } from '../../src/app/sample';
import { SkpViewerApp } from '../../src/app/app';

/** 시험에서 부르는 앱 안쪽 */
interface Inner {
  viewer: { dispose(): void } | null;
  doc: SkpDoc | null;
  panel: { el: HTMLElement };
  els: { stSel: HTMLElement; selBar: HTMLElement; camBar: HTMLElement };
  ensureViewer(): Promise<boolean>;
  setDoc(d: SkpDoc): Promise<void>;
  setPanelOpen(on: boolean): void;
  openCamBar(): void;
  closeCamBar(): void;
  closeNotice(): void;
  select(sel: { kind: 'node'; index: number } | null): void;
}

const BYTES = sampleSkpBytes();

const undo: (() => void)[] = [];
const uncaught: string[] = [];
const onError = (e: Event): void => void uncaught.push(String((e as ErrorEvent).error ?? (e as PromiseRejectionEvent).reason ?? e));
let a: Inner;

/** 지금 보이는 알림 칸(aria-live가 off가 아님·role status/alert/log, 숨은 조상 없음)과 그 글 */
function liveNow(): Map<Element, string> {
  const m = new Map<Element, string>();
  for (const el of document.querySelectorAll('[aria-live], [role="status"], [role="alert"], [role="log"]')) {
    if (el.getAttribute('aria-live') === 'off') continue;
    if (el.closest('[hidden], [aria-hidden="true"]')) continue;
    m.set(el, el.textContent ?? '');
  }
  return m;
}

const label = (el: Element): string => (typeof el.className === 'string' && el.className ? el.className : (el.getAttribute('role') ?? el.tagName));

/** 넓은 화면·마우스: [이름, 패널 열림, 카메라 띠 열림] — 셋 모두 고른 결과가 보이는 알림 칸에 들어야 한다 */
const CASES: [string, boolean, boolean][] = [
  ['패널 닫힘 · 카메라 띠 닫힘(대조 — 고른 것 카드)', false, false],
  ['패널 열림 · 카메라 띠 열림(대조 — 패널 아래 띠)', true, true],
  ['패널 닫힘 · 카메라 띠 열림', false, true],
];

describe('468차: 실제 앱 — 넓은 화면에서 고른 결과가 상태 줄에만 보이고 알림 칸에 빠지지 않는다', () => {
  beforeAll(async () => {
    // 앱이 기다리지 않고 받는 조각을 미리 받아 둔다(ci-guard 5 — newdocstate464와 같은 묶음, 모두 맨 위 곁효과 없음)
    await (await import('../../src/app/panel')).loadPanelTabs();
    for (const m of [import('../../src/app/dimmarks'), import('../../src/app/release'), import('../../src/app/sample'), import('../../src/app/attrview')]) await m;
    vi.stubGlobal(
      'ResizeObserver',
      class {
        observe(): void {}
        unobserve(): void {}
        disconnect(): void {}
      },
    );
    // 모든 미디어 물음 거짓 — 넓은 화면·마우스(휴대폰·좁은 창·측정 띠 화면·손가락 기기 아님)
    vi.stubGlobal('matchMedia', (media: string) => ({ matches: false, media, onchange: null, addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {}, dispatchEvent: () => true }));
    const gls = new WeakMap<HTMLCanvasElement, unknown>();
    const getContext = HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext = function (this: HTMLCanvasElement, type: string) {
      if (type === 'webgl2') {
        if (!gls.has(this)) gls.set(this, new FakeGL(this));
        return gls.get(this);
      }
      return type === '2d' ? fake2d() : null;
    } as typeof getContext;
    undo.push(() => (HTMLCanvasElement.prototype.getContext = getContext));
    if (typeof Element.prototype.scrollIntoView !== 'function') {
      Element.prototype.scrollIntoView = () => {};
      undo.push(() => Reflect.deleteProperty(Element.prototype, 'scrollIntoView'));
    }
    localStorage.clear();
    undo.push(() => localStorage.clear());
    window.addEventListener('error', onError);
    window.addEventListener('unhandledrejection', onError);
    undo.push(() => {
      window.removeEventListener('error', onError);
      window.removeEventListener('unhandledrejection', onError);
    });
    history.replaceState(null, '', '/opencad-skp/');
    const root = document.body.appendChild(document.createElement('div'));
    root.id = 'app';
    const app = new SkpViewerApp(root);
    app.mount();
    a = app as unknown as Inner;
    expect(await a.ensureViewer()).toBe(true);
    const name = '고른알림468.skp';
    const d = createDoc(name, BYTES.length, { scene: skpToScene(BYTES, { name, outline: true, extras: true }), ms: 1 });
    await a.setDoc(d);
    expect(a.doc).toBe(d);
  });

  afterAll(() => {
    a?.closeNotice();
    a?.viewer?.dispose();
    document.body.innerHTML = '';
    history.replaceState(null, '', '/');
    for (const f of undo.reverse()) f();
    vi.unstubAllGlobals();
  });

  it.each(CASES)('%s: 그룹을 고르면 보이는 알림 칸 하나가 고른 결과를 받는다', (name, panelOn, camOn) => {
    const errs = uncaught.length;
    a.setPanelOpen(panelOn);
    if (camOn) a.openCamBar();
    else a.closeCamBar();
    a.select(null);
    const e = a.els;
    if (a.panel.el.hidden === panelOn || e.camBar.hidden === camOn) throw new Error(`시험 틀 — 패널 숨김 ${a.panel.el.hidden}·카메라 띠 숨김 ${e.camBar.hidden}`);
    const before = liveNow();
    const status0 = e.stSel.textContent ?? '';
    // 3D 누름(selectPicked)과 목록 줄이 지나는 같은 applySelection 길 — 알림 칸은 둘이 같다(reveal은 패널 목록 펼침만)
    a.select({ kind: 'node', index: 0 });
    const status1 = e.stSel.textContent ?? '';
    if (!status1.startsWith('고른 것') || status1 === status0) throw new Error(`시험 틀 — 상태 줄 「${status0}」 → 「${status1}」`);
    const after = liveNow();
    const got = [...after].filter(([el, t]) => t.trim() !== '' && t !== (before.get(el) ?? ''));
    console.info(`고른알림468 | ${name} | 상태 줄 「${status1}」 | 카드 숨김 ${e.selBar.hidden} | 글이 바뀐 알림 칸 ${got.length}: ${got.map(([el, t]) => `${label(el)} 「${t.slice(0, 60)}」`).join(' · ')}`);
    a.select(null);
    a.closeCamBar();
    expect(uncaught.slice(errs)).toEqual([]);
    expect(got.length, `${name}: 고른 결과 「${status1}」가 상태 줄에만 보이고 알림 칸에 없음`).toBeGreaterThan(0);
  });
});
