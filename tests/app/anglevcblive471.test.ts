// @vitest-environment jsdom
/**
 * 471차(470차가 코드 읽기로만 본 둘 — WCAG 2.2 SC 4.1.3 Status Messages): 각도기 결과와 측정값 칸(VCB) Enter 결과가
 * 지금 화면에서 보이는 알림 칸 하나에 꼭 한 번 드는지 센다(470차 measurelive470은 줄자 두 점 결과만 셈).
 * 넓은 화면·마우스에서 패널을 닫으면 측정 띠(`.measure-bar`)는 CSS로 숨고 결과는 상태 줄 고른 것 칸(`stSel`)에 보인다 —
 * 470차 `refreshSelBar` 조건이 측정 중이면 띠 화면이 아닐 때 그 칸을 알림으로 켠다. 대조: 넓은 화면·패널 열림(패널 아래 띠)·좁은 화면·손가락(측정 띠).
 * 각도기 결과는 세 번째 점 누름이 부르는 같은 길(setResult → onResult), 측정값 칸은 칸에 글을 치고 Enter(폼 제출 → submitValue → applyValue → setResult) —
 * 칸 넣기의 방향은 앞 결과로 잡는다(measure.ts applyLength·applyAngle의 「다 잰 뒤」 갈래 — 커서 추정 점 없이).
 * 470차 「위험」(측정 중 상태 줄이 안내도 알림): 한 동작(측정 켬·결과 넣기·Enter)에 보이는 알림 칸 글이 바뀐 번수를 MutationObserver 묶음마다 세어
 * 두 번을 넘지 않는지도 본다(같은 묶음 안 여러 바꿈은 한 번 — 화면 읽기 프로그램은 바뀐 뒤 글을 읽는다).
 * jsdom은 미디어 조건과 CSS display를 셈하지 않는다 — measurelive470 꼴로 matchMedia 대역과 styles.css 규칙 모형(cssHidden)을 둔다.
 * 실제 앱(SkpViewerApp.mount + 실제 코어 뷰어 — 캔버스 문맥만 가짜 WebGL2). 파일 끝에 바꾼 프로토타입·전역을 되돌린다(공용 규칙 18·19번).
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { FakeGL, fake2d } from '../fakegl/fakegl';
import { createDoc, type SkpDoc } from '../../src/app/doc';
import { skpToScene } from '../../src/index';
import { sampleSkpBytes } from '../../src/app/sample';
import { protractorResult, tapeResult } from '../../src/app/measure';
import { SkpViewerApp } from '../../src/app/app';

/** 시험에서 부르는 앱 안쪽 */
interface Inner {
  viewer: { dispose(): void } | null;
  doc: SkpDoc | null;
  panel: { el: HTMLElement };
  measureTool: { mode: string | null; setResult(r: unknown): void; dispose(): void } | null;
  els: { stSel: HTMLElement; measureBar: HTMLElement; camBar: HTMLElement };
  vcb: { el: HTMLElement; input: HTMLInputElement; begin(first?: string): void; setLive(text: string): void };
  ensureViewer(): Promise<boolean>;
  setDoc(d: SkpDoc): Promise<void>;
  setPanelOpen(on: boolean): void;
  closeCamBar(): void;
  closeNotice(): void;
  select(sel: null): void;
  toggleMeasure(on?: boolean): void;
  toggleProtractor(on?: boolean): void;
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

/** styles.css 띠 화면(측정 띠가 보이는 화면) — 앱의 bandQuery와 같은 글이어야 한다(첫 시험) */
const BAND = '(max-width: 759.98px), (pointer: coarse)';
/** styles.css 좁은 화면(아래 시트) 덩이 */
const NARROW_MQ = '(max-width: 759.98px)';

/** 미디어 물음 한 마디 — 폭·높이·포인터·호버만 셈하고 나머지는 거짓(measurelive470 꼴) */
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
  ['측정 띠는 기본 숨김', /\n\.measure-bar \{[^}]*\n {2}display: none;/],
  ['띠 화면에서만 보임', /\n@media \(max-width: 759\.98px\), \(pointer: coarse\) \{\n {2}\.measure-bar:not\(\[hidden\]\) \{\n {4}display: flex;/],
  ['고르기 도구 안내 카드는 넓은 화면에서도 보임', /\n\.measure-bar\.sel-bar\.is-guide:not\(\[hidden\]\) \{\n {2}display: flex;/],
  ['빈 상태 줄 고른 것 칸은 숨김', /\n\.st-sel:empty \{\n {2}display: none;/],
  ['좁은 화면 아래 시트가 열리면 상태 줄 고른 것 칸은 숨김', /\n@media \(max-width: 759\.98px\) \{(?:(?!\n\})[\s\S])*\n {2}\.app\.panel-open \.st-sel \{\n {4}display: none;/],
];

/** 결과를 넣는 길: 각도기 결과(세 번째 점) · 측정값 칸 Enter 길이(줄자) · 측정값 칸 Enter 각도(각도기) */
type Way = 'angle' | 'vcb-length' | 'vcb-angle';

/** [이름, 길, 화면, 패널 열림, 값(각도 도·길이 mm — 차례마다 달라 앞 결과와 글이 겹치지 않게)] — 모두 보이는 알림 칸 꼭 하나가 결과를 받아야 한다 */
const CASES: [string, Way, Screen, boolean, number][] = [
  ['각도기 결과 · 넓은 화면·마우스 · 패널 닫힘(측정 띠는 CSS로 숨음)', 'angle', WIDE, false, 30],
  ['각도기 결과 · 넓은 화면·마우스 · 패널 열림(대조 — 패널 아래 띠)', 'angle', WIDE, true, 40],
  ['각도기 결과 · 좁은 화면·손가락 · 패널 닫힘(대조 — 측정 띠)', 'angle', NARROW, false, 50],
  ['측정값 칸 Enter 길이 · 넓은 화면·마우스 · 패널 닫힘(측정 띠는 CSS로 숨음)', 'vcb-length', WIDE, false, 700],
  ['측정값 칸 Enter 길이 · 넓은 화면·마우스 · 패널 열림(대조 — 패널 아래 띠)', 'vcb-length', WIDE, true, 750],
  ['측정값 칸 Enter 길이 · 좁은 화면·손가락 · 패널 닫힘(대조 — 측정 띠)', 'vcb-length', NARROW, false, 800],
  ['측정값 칸 Enter 각도 · 넓은 화면·마우스 · 패널 닫힘(측정 띠는 CSS로 숨음)', 'vcb-angle', WIDE, false, 25],
  ['측정값 칸 Enter 각도 · 넓은 화면·마우스 · 패널 열림(대조 — 패널 아래 띠)', 'vcb-angle', WIDE, true, 35],
  ['측정값 칸 Enter 각도 · 좁은 화면·손가락 · 패널 닫힘(대조 — 측정 띠)', 'vcb-angle', NARROW, false, 45],
];

/** 한 동작에 알림 칸 글이 바뀌어도 되는 번수(470차 「위험」 — 넘으면 결정 거리) */
const MAX_READS = 2;

/** 중심 원점·기준 방향 +x·평면 xy에서 deg만큼 돈 각도기 결과 */
const arc = (deg: number): unknown => {
  const r = (deg * Math.PI) / 180;
  return protractorResult([0, 0, 0], [1000, 0, 0], [1000 * Math.cos(r), 1000 * Math.sin(r), 0], [0, 0, 1]);
};

const BYTES = sampleSkpBytes();
const undo: (() => void)[] = [];
const uncaught: string[] = [];
const onError = (e: Event): void => void uncaught.push(String((e as ErrorEvent).error ?? (e as PromiseRejectionEvent).reason ?? e));
let a: Inner;

/** 조건을 시간 안에서 기다린다(공용 규칙 13번 — 횟수가 아니라 시간과 조건) */
async function until(ok: () => boolean, what: string): Promise<void> {
  await vi.waitFor(
    () => {
      if (!ok()) throw new Error(what);
    },
    { timeout: 5_000, interval: 5 },
  );
}

const LIVE = '[aria-live], [role="status"], [role="alert"], [role="log"]';

/** 지금 보이는 알림 칸(aria-live가 off가 아님·role status/alert/log, 숨은 조상·CSS로 숨는 띠 없음)과 그 글 */
function liveNow(): Map<Element, string> {
  const m = new Map<Element, string>();
  for (const el of document.querySelectorAll(LIVE)) {
    if (el.getAttribute('aria-live') === 'off') continue;
    if (el.closest('[hidden], [aria-hidden="true"]') || cssHidden(el)) continue;
    m.set(el, el.textContent ?? '');
  }
  return m;
}

/** 알림 칸이 될 수 있는 모든 칸의 글(꺼진 칸도 — 알림이 켜지기만 하고 글이 같으면 읽히지 않는다) */
function textsNow(): Map<Element, string> {
  const m = new Map<Element, string>();
  for (const el of document.querySelectorAll(LIVE)) m.set(el, el.textContent ?? '');
  return m;
}

/** 한 동작 동안 보이는 알림 칸 글이 바뀐 번수를 센다(MutationObserver 묶음마다 — 그 묶음 끝 글이 앞 글과 다르고 비지 않은 칸 하나에 한 번) */
function watchReads(): () => number {
  let last = textsNow();
  let n = 0;
  const tally = (): void => {
    for (const [el, t] of liveNow()) if (t.trim() !== '' && t !== (last.get(el) ?? '')) n++;
    last = textsNow();
  };
  const mo = new MutationObserver(tally);
  mo.observe(document.body, { subtree: true, childList: true, characterData: true, attributes: true, attributeFilter: ['aria-live', 'hidden', 'class'] });
  return () => {
    if (mo.takeRecords().length) tally();
    mo.disconnect();
    return n;
  };
}

/** 측정값 칸에서 글쇠를 누른다 — Enter는 브라우저처럼 막히지 않았으면 칸이 든 폼을 제출한다(vcbtext465 꼴 — jsdom은 Enter로 폼을 스스로 제출하지 않는다) */
function key(k: 'Enter'): void {
  const ev = new KeyboardEvent('keydown', { key: k, code: k, keyCode: 13, bubbles: true, cancelable: true, composed: true });
  a.vcb.input.dispatchEvent(ev);
  if (!ev.defaultPrevented) (a.vcb.el as HTMLFormElement).requestSubmit();
}

/** 측정값 칸에 글을 치고 Enter */
function typeEnter(text: string): void {
  const v = a.vcb;
  v.begin('');
  v.input.value = text;
  v.input.dispatchEvent(new InputEvent('input', { bubbles: true, inputType: 'insertText', data: text }));
  key('Enter');
}

const label = (el: Element): string => (typeof el.className === 'string' && el.className ? el.className : (el.getAttribute('role') ?? el.tagName));

describe('471차: 실제 앱 — 각도기 결과·측정값 칸 Enter 결과는 화면마다 보이는 알림 칸 꼭 하나에 든다', () => {
  beforeAll(async () => {
    // 앱이 기다리지 않고 받는 조각을 미리 받아 둔다(ci-guard 5 — measurelive470과 같은 묶음, 모두 맨 위 곁효과 없음)
    await (await import('../../src/app/panel')).loadPanelTabs();
    for (const m of [import('../../src/app/measure'), import('../../src/app/dimmarks'), import('../../src/app/release'), import('../../src/app/sample'), import('../../src/app/attrview')]) await m;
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
    const name = '각도알림471.skp';
    const d = createDoc(name, BYTES.length, { scene: skpToScene(BYTES, { name, outline: true, extras: true }), ms: 1 });
    await a.setDoc(d);
    expect(a.doc).toBe(d);
  });

  afterAll(() => {
    a?.toggleMeasure(false);
    a?.measureTool?.dispose();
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

  it.each(CASES)('%s: 보이는 알림 칸 꼭 하나가 결과를 받고, 한 동작에 두 번 넘게 읽히지 않는다', async (name, way, screen, panelOn, value) => {
    const errs = uncaught.length;
    const tool = way === 'vcb-length' ? 'tape' : 'protractor';
    const toggle = (on: boolean): void => (tool === 'tape' ? a.toggleMeasure(on) : a.toggleProtractor(on));
    setScreen(screen);
    a.closeCamBar();
    a.select(null);
    const e = a.els;
    const onReads = watchReads();
    toggle(true);
    await until(() => a.measureTool?.mode === tool && !e.measureBar.hidden, '측정 켬');
    const readsOn = onReads();
    a.setPanelOpen(panelOn);
    if (a.panel.el.hidden === panelOn || e.measureBar.hidden) throw new Error(`시험 틀 — 패널 숨김 ${a.panel.el.hidden}·측정 띠 숨김 ${e.measureBar.hidden}`);
    if (way !== 'angle') {
      // 칸 넣기의 방향이 될 앞 결과(줄자 1000 · 각도기 90°)를 먼저 넣는다 — 이 넣기는 셈 밖
      const s = e.stSel.textContent ?? '';
      a.measureTool!.setResult(way === 'vcb-length' ? tapeResult([0, 0, 0], [1000, 0, 0]) : arc(90));
      await until(() => !!a.doc?.measure && (e.stSel.textContent ?? '') !== s, '앞 결과');
      if (a.vcb.el.hidden || a.vcb.el.closest('[hidden]') || cssHidden(a.vcb.el)) throw new Error('시험 틀 — 측정값 칸이 보이지 않음');
    }
    const m0 = a.doc?.measure ?? null;
    const before = liveNow();
    const status0 = e.stSel.textContent ?? '';
    const reads = watchReads();
    if (way === 'angle') a.measureTool!.setResult(arc(value));
    else typeEnter(String(value));
    await until(() => !!a.doc?.measure && a.doc.measure !== m0 && (e.stSel.textContent ?? '') !== status0, '결과');
    const readsDo = reads();
    const status1 = e.stSel.textContent ?? '';
    const after = liveNow();
    const got = [...after].filter(([el, t]) => t.trim() !== '' && t !== (before.get(el) ?? ''));
    console.info(
      `각도알림471 | ${name} | 상태 줄 「${status1.slice(0, 40)}」·측정 띠 CSS 숨김 ${cssHidden(e.measureBar)} | 글이 바뀐 알림 칸 ${got.length}: ${got.map(([el, t]) => `${label(el)} 「${t.slice(0, 60)}」`).join(' · ')} | 읽힘 번수 — 측정 켬 ${readsOn}·결과 ${readsDo}`,
    );
    toggle(false);
    expect(uncaught.slice(errs)).toEqual([]);
    expect(got.length, `${name}: 결과 「${status1}」를 받은 보이는 알림 칸 수`).toBe(1);
    expect([readsOn, readsDo].every((n) => n <= MAX_READS), `${name}: 한 동작에 읽힌 번수 — 측정 켬 ${readsOn}·결과 ${readsDo}`).toBe(true);
  });
});
