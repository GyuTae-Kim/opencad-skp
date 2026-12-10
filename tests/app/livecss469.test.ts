// @vitest-environment jsdom
/**
 * 469차(468차가 세지 않은 둘 — WCAG 2.2 SC 4.1.3 Status Messages): 그룹·컴포넌트를 고른 결과(상태 줄 「고른 것: …」)가
 * 지금 화면에서 보이는 알림 칸 하나에 꼭 한 번 드는지 센다 — 0이면 화면 읽기 프로그램이 결과를 못 듣고, 둘이면 거듭 듣는다.
 *  (ㄴ) 넓은 화면·마우스: 고른 것 카드(`.measure-bar.sel-bar`)는 styles.css 기본 `display: none`이고 띠 화면 미디어
 *       `(max-width: 759.98px), (pointer: coarse)`에서만 보인다(고르기 도구 안내 카드만 넓은 화면에서도) — 그 안의 aria-live만 있으면 못 읽는다.
 *  (ㄱ) 좁은 화면·손가락: 카메라 띠 열림·패널 닫힘(468차가 넓은 화면에서 고친 조건)에서 상태 줄 칸 하나가 알리는지.
 * jsdom은 미디어 조건과 CSS display를 셈하지 않는다 — 그래서 앱이 읽는 matchMedia는 화면 값(폭·높이·포인터)으로 셈하는 대역을 두고,
 * 알림 칸이 보이는지는 styles.css의 해당 규칙만 흉내 낸 모형(cssHidden)으로 거른다. 모형이 기대는 규칙 글은 첫 시험이 styles.css에서 그대로 찾는다.
 * 실제 앱(SkpViewerApp.mount + 실제 코어 뷰어 — 캔버스 문맥만 가짜 WebGL2, selannounce468 꼴). 파일 끝에 바꾼 프로토타입·전역을 되돌린다(공용 규칙 18·19번).
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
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

/** 화면: 폭·높이(CSS px)와 손가락 기기 */
interface Screen {
  w: number;
  h: number;
  coarse: boolean;
}
const WIDE: Screen = { w: 1280, h: 800, coarse: false };
const NARROW: Screen = { w: 390, h: 760, coarse: true };
let scr: Screen = WIDE;

/** styles.css 띠 화면(측정 띠·고른 것 카드가 보이는 화면) — 앱의 bandQuery와 같은 글이어야 한다(첫 시험) */
const BAND = '(max-width: 759.98px), (pointer: coarse)';
/** styles.css 좁은 화면(아래 시트) 덩이 */
const NARROW_MQ = '(max-width: 759.98px)';

/** 미디어 물음 한 마디 — 폭·높이·포인터·호버만 셈하고 나머지(움직임 줄이기·대비·색 체계·홈 화면 앱 등)는 거짓(468차 꼴) */
function feature(part: string): boolean {
  const p = part.trim();
  if (p === 'screen' || p === 'all') return true;
  const m = /^\(\s*([a-z-]+)\s*(?::\s*([^)]*))?\)$/.exec(p);
  if (!m) return false;
  const k = m[1];
  const v = (m[2] ?? '').trim();
  const px = Number.parseFloat(v);
  if (k === 'max-width') return scr.w <= px;
  if (k === 'min-width') return scr.w >= px;
  if (k === 'max-height') return scr.h <= px;
  if (k === 'min-height') return scr.h >= px;
  if (k === 'pointer' || k === 'any-pointer') return v === (scr.coarse ? 'coarse' : 'fine');
  if (k === 'hover' || k === 'any-hover') return v === (scr.coarse ? 'none' : 'hover');
  return false;
}

/** 쉼표는 「또는」, and는 「그리고」 */
const evalMedia = (q: string): boolean =>
  q.split(',').some((c) => {
    const s = c.trim();
    return !/^not\b/.test(s) && s.replace(/^only\s+/, '').split(/\s+and\s+/).every(feature);
  });

type MqFn = (ev: { matches: boolean; media: string }) => void;
interface Mq {
  media: string;
  last: boolean;
  fns: Set<MqFn>;
  onchange: MqFn | null;
}
const mqs: Mq[] = [];

function fakeMatchMedia(media: string): unknown {
  const q: Mq = { media, last: evalMedia(media), fns: new Set(), onchange: null };
  mqs.push(q);
  return {
    media,
    get matches(): boolean {
      return evalMedia(media);
    },
    get onchange(): MqFn | null {
      return q.onchange;
    },
    set onchange(f: MqFn | null) {
      q.onchange = f;
    },
    addEventListener: (_t: string, f: MqFn): void => void q.fns.add(f),
    removeEventListener: (_t: string, f: MqFn): void => void q.fns.delete(f),
    addListener: (f: MqFn): void => void q.fns.add(f),
    removeListener: (f: MqFn): void => void q.fns.delete(f),
    dispatchEvent: (): boolean => true,
  };
}

/** 창 크기·기기를 바꾼다 — 값이 바뀐 미디어 물음의 change를 브라우저처럼 부른다 */
function setScreen(s: Screen): void {
  scr = s;
  for (const q of mqs) {
    const now = evalMedia(q.media);
    if (now === q.last) continue;
    q.last = now;
    const ev = { matches: now, media: q.media };
    for (const f of [...q.fns]) f(ev);
    q.onchange?.(ev);
  }
}

/** styles.css가 지금 화면에서 숨기는지 — 알림 칸이 드는 띠의 규칙만(규칙 글은 RULES가 styles.css에서 찾는다) */
function cssHidden(el: Element): boolean {
  for (let x: Element | null = el; x; x = x.parentElement) {
    if (x.matches('.measure-bar') && !x.matches('.measure-bar.sel-bar.is-guide') && !evalMedia(BAND)) return true;
    if (x.matches('.st-sel:empty')) return true;
    if (x.matches('.st-sel') && evalMedia(NARROW_MQ) && x.closest('.app.panel-open')) return true;
  }
  return false;
}

/** cssHidden이 흉내 내는 styles.css 규칙 — [까닭, 규칙 글] */
const RULES: [string, RegExp][] = [
  ['측정 띠·고른 것 카드는 기본 숨김', /\n\.measure-bar \{[^}]*\n {2}display: none;/],
  ['띠 화면에서만 보임', /\n@media \(max-width: 759\.98px\), \(pointer: coarse\) \{\n {2}\.measure-bar:not\(\[hidden\]\) \{\n {4}display: flex;/],
  ['고르기 도구 안내 카드는 넓은 화면에서도 보임', /\n\.measure-bar\.sel-bar\.is-guide:not\(\[hidden\]\) \{\n {2}display: flex;/],
  ['빈 상태 줄 고른 것 칸은 숨김', /\n\.st-sel:empty \{\n {2}display: none;/],
  ['좁은 화면 아래 시트가 열리면 상태 줄 고른 것 칸은 숨김', /\n@media \(max-width: 759\.98px\) \{(?:(?!\n\})[\s\S])*\n {2}\.app\.panel-open \.st-sel \{\n {4}display: none;/],
];

/** [이름, 화면, 패널 열림, 카메라 띠 열림] — 모두 보이는 알림 칸 꼭 하나가 고른 결과를 받아야 한다 */
const CASES: [string, Screen, boolean, boolean][] = [
  ['(ㄴ) 넓은 화면·마우스 · 패널 닫힘 · 카메라 띠 닫힘(고른 것 카드는 CSS로 숨음)', WIDE, false, false],
  ['넓은 화면·마우스 · 패널 닫힘 · 카메라 띠 열림(대조 — 468차 상태 줄)', WIDE, false, true],
  ['넓은 화면·마우스 · 패널 열림 · 카메라 띠 닫힘(대조 — 패널 아래 띠)', WIDE, true, false],
  ['(ㄱ) 좁은 화면·손가락 · 패널 닫힘 · 카메라 띠 열림', NARROW, false, true],
  ['좁은 화면·손가락 · 패널 닫힘 · 카메라 띠 닫힘(대조 — 고른 것 카드)', NARROW, false, false],
  ['좁은 화면·손가락 · 패널 열림 · 카메라 띠 닫힘(대조 — 아래 시트 띠)', NARROW, true, false],
];

const BYTES = sampleSkpBytes();
const undo: (() => void)[] = [];
const uncaught: string[] = [];
const onError = (e: Event): void => void uncaught.push(String((e as ErrorEvent).error ?? (e as PromiseRejectionEvent).reason ?? e));
let a: Inner;

/** 지금 보이는 알림 칸(aria-live가 off가 아님·role status/alert/log, 숨은 조상·CSS로 숨는 띠 없음)과 그 글 */
function liveNow(): Map<Element, string> {
  const m = new Map<Element, string>();
  for (const el of document.querySelectorAll('[aria-live], [role="status"], [role="alert"], [role="log"]')) {
    if (el.getAttribute('aria-live') === 'off') continue;
    if (el.closest('[hidden], [aria-hidden="true"]') || cssHidden(el)) continue;
    m.set(el, el.textContent ?? '');
  }
  return m;
}

const label = (el: Element): string => (typeof el.className === 'string' && el.className ? el.className : (el.getAttribute('role') ?? el.tagName));

describe('469차: 실제 앱 — 고른 결과는 화면마다 보이는 알림 칸 꼭 하나에 든다', () => {
  beforeAll(async () => {
    // 앱이 기다리지 않고 받는 조각을 미리 받아 둔다(ci-guard 5 — selannounce468과 같은 묶음, 모두 맨 위 곁효과 없음)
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
    vi.stubGlobal('matchMedia', fakeMatchMedia);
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
    scr = WIDE;
    const root = document.body.appendChild(document.createElement('div'));
    root.id = 'app';
    const app = new SkpViewerApp(root);
    app.mount();
    a = app as unknown as Inner;
    expect(await a.ensureViewer()).toBe(true);
    const name = '고른알림469.skp';
    const d = createDoc(name, BYTES.length, { scene: skpToScene(BYTES, { name, outline: true, extras: true }), ms: 1 });
    await a.setDoc(d);
    expect(a.doc).toBe(d);
  });

  afterAll(() => {
    a?.closeNotice();
    a?.viewer?.dispose();
    document.body.innerHTML = '';
    history.replaceState(null, '', '/');
    scr = WIDE;
    for (const f of undo.reverse()) f();
    vi.unstubAllGlobals();
  });

  it('시험 모형: cssHidden이 흉내 내는 규칙이 styles.css에 그대로 있고, 앱의 띠 화면 물음이 그 미디어 글과 같다', () => {
    const css = readFileSync(join(__dirname, '../../src/app/styles.css'), 'utf8');
    const missing = RULES.filter(([, re]) => !re.test(css)).map(([why]) => why);
    expect(missing, 'styles.css 규칙이 바뀌었으면 cssHidden 모형도 함께 맞춘다').toEqual([]);
    expect(mqs.map((q) => q.media)).toContain(BAND);
  });

  it.each(CASES)('%s: 그룹을 고르면 보이는 알림 칸 꼭 하나가 고른 결과를 받는다', (name, screen, panelOn, camOn) => {
    const errs = uncaught.length;
    setScreen(screen);
    a.setPanelOpen(panelOn);
    if (camOn) a.openCamBar();
    else a.closeCamBar();
    a.select(null);
    const e = a.els;
    if (a.panel.el.hidden === panelOn || e.camBar.hidden === camOn) throw new Error(`시험 틀 — 패널 숨김 ${a.panel.el.hidden}·카메라 띠 숨김 ${e.camBar.hidden}`);
    const before = liveNow();
    const status0 = e.stSel.textContent ?? '';
    // 3D 누름(selectPicked)과 목록 줄이 지나는 같은 applySelection 길(468차 꼴)
    a.select({ kind: 'node', index: 0 });
    const status1 = e.stSel.textContent ?? '';
    if (!status1.startsWith('고른 것') || status1 === status0) throw new Error(`시험 틀 — 상태 줄 「${status0}」 → 「${status1}」`);
    const after = liveNow();
    const got = [...after].filter(([el, t]) => t.trim() !== '' && t !== (before.get(el) ?? ''));
    console.info(`고른알림469 | ${name} | 카드 숨김 ${e.selBar.hidden}·CSS 숨김 ${cssHidden(e.selBar)} | 글이 바뀐 알림 칸 ${got.length}: ${got.map(([el, t]) => `${label(el)} 「${t.slice(0, 60)}」`).join(' · ')}`);
    a.select(null);
    a.closeCamBar();
    expect(uncaught.slice(errs)).toEqual([]);
    expect(got.length, `${name}: 고른 결과 「${status1}」를 받은 보이는 알림 칸 수`).toBe(1);
  });
});
