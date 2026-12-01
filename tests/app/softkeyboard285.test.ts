// @vitest-environment jsdom
/**
 * 285차: 휴대폰 화면 자판(소프트 키보드) 견딤 감사 — 휴대폰·태블릿에서 글 칸에 초점이 가면 화면 자판이 열려 보이는 화면(visualViewport)이 화면 높이의 40~50%로 준다.
 * iOS Safari는 레이아웃 높이를 줄이지 않고(100dvh 그대로) 보이는 화면만 줄이며, 문서·.app·3D 보기가 overflow: hidden인 앱에서 3D 보기 아래에 붙은 absolute 칸
 * (측정 띠 안 측정값 칸 — 휴대폰에서 값을 치는 칸)을 보이는 화면으로 밀어 주지 못한다(리드 기준). Android Chrome은 기본으로 보이는 화면만 줄인다.
 * (가) 측정값 칸에 초점이 가 자판이 열리면 칸·넣기 버튼·알림 말풍선이 보이는 화면 안 — 브라우저가 밀어 주었으면 앱은 올리지 않고(두 번 올리지 않음),
 *     두 손가락 확대 중·초점이 칸 밖·자판을 닫으면 제자리,
 * (나) 칸이 받는 글과 자판 꼴(type·inputmode·autocapitalize·spellcheck·enterkeyhint)이 맞는다 — 찾기는 대소문자를 가리지 않아 자동 대문자가 결과를 바꾸지 않는다,
 * (다) 자판의 Enter(완료·찾기)로 칸을 끝낼 수 있고, 자판을 닫아도(blur) 친 값을 버리거나 측정 상태를 깨지 않는다,
 * (라) 자판이 열려 창 높이가 줄어도(레이아웃을 줄이는 브라우저 — innerHeight·resize) 측정 띠·시트를 닫거나 초점 칸을 없애지 않는다.
 * 고친 것(.runtime/r285/progress.md 표 A): F1 — 측정 도구가 보이는 화면을 따라 3D 보기의 --kb-lift(가린 만큼)를 두고 측정 띠·측정값 칸이 그만큼 올라간다(measure.ts·styles.css),
 * F2 — 구성 찾기 칸의 Enter가 아무 일도 하지 않아 손가락 기기에서 자판이 찾은 목록을 가린 채 남았다 — 손가락 기기면 자판을 내린다(infotab.ts).
 * 실제 앱(가짜 WebGL2·가짜 그림 틀·가짜 보이는 화면 — zoominput283·clipboard284 꼴), 기다림은 조건과 마감 시간(공용 규칙 13번),
 * 파일 끝에 이 파일이 건 시계를 모두 끄고(공용 규칙 18번 — 19번 공용 설정과 함께) 바꾼 창 크기·보이는 화면을 되돌린다.
 */
import { readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { FakeGL, fake2d } from '../fakegl/fakegl';
import { skpToScene } from '../../src/index';
import { createDoc, type OutlineRow, type SkpDoc } from '../../src/app/doc';
import { SAMPLE_NAME, sampleSkpBytes } from '../../src/app/sample';
import { SkpViewerApp } from '../../src/app/app';
import { tapeResult } from '../../src/app/measure';
import { searchOutline } from '../../src/app/search';

const ROOT = resolve(__dirname, '../..');
const read = (p: string): string => readFileSync(join(ROOT, p), 'utf8');

/** 가짜 그림 틀: 쌓아 두고 frame()이 그때 쌓인 것을 한 번씩 돌린다(던진 것은 모아 끝에 본다) */
const frames = new Map<number, FrameRequestCallback>();
let frameId = 0;
const frameErrors: unknown[] = [];
function frame(): void {
  const due = [...frames.values()];
  frames.clear();
  const t = performance.now();
  for (const cb of due)
    try {
      cb(t);
    } catch (e) {
      frameErrors.push(e);
    }
}

/** 다시 그리기를 기다린다: DOM이 매크로 작업 네 차례 잇달아 조용할 때까지, 마감 5초(공용 규칙 13번) */
async function settle(): Promise<void> {
  let changed = false;
  const watch = new MutationObserver(() => {
    changed = true;
  });
  watch.observe(document, { subtree: true, childList: true, characterData: true, attributes: true });
  try {
    for (let quiet = 0, end = Date.now() + 5_000; quiet < 4 && Date.now() < end; ) {
      changed = false;
      await new Promise((r) => setTimeout(r, 0));
      frame();
      quiet = changed ? 0 : quiet + 1;
    }
  } finally {
    watch.disconnect();
  }
}
/** 조건이 설 때까지(마감 5초) */
async function until(ok: () => boolean, what: string): Promise<void> {
  await vi.waitFor(
    () => {
      frame();
      if (!ok()) throw new Error(what);
    },
    { timeout: 5_000, interval: 5 },
  );
}

// ───────────────────────── 화면·자판 ─────────────────────────

/** 휴대폰 세로(iPhone 13 꼴 390×844): 레이아웃 높이, 3D 보기 위·아래 끝(제목·도구 막대 88px, 상태 막대·안전 여백 60px — 패널 닫힘) */
const LAYOUT_H = 844;
const STAGE = { top: 88, bottom: 784 };
/** 화면 자판 높이(글 자판 + 낱말 줄 — 화면 높이의 40%) */
const KB = 336;
/** 측정 띠·넓은 화면 측정값 칸의 아래 여백(styles.css bottom: 10px) */
const GAP = 10;

/** 가짜 보이는 화면(visualViewport): 자판이 열리면 높이가 줄고, 브라우저가 보이는 화면을 밀면 offsetTop이 는다 */
class FakeViewport extends EventTarget {
  width = 390;
  height = LAYOUT_H;
  offsetLeft = 0;
  offsetTop = 0;
  pageLeft = 0;
  pageTop = 0;
  scale = 1;
}
const vv = new FakeViewport();
/** 자판 높이 kb(0이면 닫힘)·브라우저가 민 거리 pan·두 손가락 확대 scale로 보이는 화면을 바꾸고 resize·scroll을 보낸다 */
function viewport(kb: number, pan = 0, scale = 1): void {
  vv.height = LAYOUT_H - kb;
  vv.offsetTop = pan;
  vv.scale = scale;
  vv.dispatchEvent(new Event('resize'));
  vv.dispatchEvent(new Event('scroll'));
}
/** 손가락 기기(휴대폰 — 좁은 화면·측정 띠·손가락 질의가 모두 맞음)인지. false면 넓은 마우스 화면 */
let touch = true;
/** 창 크기(innerWidth·innerHeight) */
const scr = { w: 390, h: LAYOUT_H };

// ───────────────────────── 실제 앱 ─────────────────────────

interface Tool {
  mode: string | null;
  guidePts: number[][];
  setResult(r: unknown): void;
  dispose(): void;
}
interface Inner {
  doc: SkpDoc | null;
  viewer: ({ canvas: HTMLCanvasElement; dispose(): void } & Record<string, unknown>) | null;
  measureTool: Tool | null;
  stageEl: HTMLElement | null;
  panelOpen: boolean;
  vcb: { input: HTMLInputElement; el: HTMLFormElement; shown: boolean; editing: boolean };
  els: { measureBar: HTMLElement };
  ensureViewer(): Promise<boolean>;
  setDoc(d: SkpDoc): Promise<void>;
  toggleMeasure(on?: boolean): void;
  setPanelOpen(on: boolean): void;
}
const SAMPLE = sampleSkpBytes(undefined, (s) => s);
const sampleDoc = (): SkpDoc => createDoc(SAMPLE_NAME, SAMPLE.length, { scene: skpToScene(SAMPLE, { name: SAMPLE_NAME, outline: true }), ms: 12 });
/** 이 파일이 쓰는 줄자 결과(1,000 mm — 다 잰 뒤 친 길이는 이 방향으로) */
const R1 = tapeResult([0, 0, 0], [1000, 0, 0]);

const undo: (() => void)[] = [];
const uncaught: unknown[] = [];
const onError = (e: Event): void => void uncaught.push((e as ErrorEvent).error ?? (e as PromiseRejectionEvent).reason ?? e);
const spies: { mock: { results: { type: string; value: unknown }[] }; mockRestore(): void }[] = [];
let a: Inner;

/** 어긴 것 목록(시험이 어긴 것 전체를 메시지로 낸다) */
function checker(): { see(what: string, ok: boolean): void; bad: string[] } {
  const bad: string[] = [];
  return { bad, see: (what, ok) => void (ok || bad.push(what)) };
}
/** 요소를 짧게 이른다(초점 자리 메시지) */
const desc = (el: Element | null): string => (el ? `${el.localName}${el.id ? `#${el.id}` : el.className ? `.${String(el.className).split(' ')[0]}` : ''}` : 'null');
/** 칸에 글을 친다(값 + input 사건) */
function typeIn(el: HTMLInputElement, text: string): void {
  el.value = text;
  el.dispatchEvent(new Event('input', { bubbles: true }));
}
/** 자판의 Enter(완료) — 글 칸 하나인 form의 암묵 제출(브라우저가 submit 사건을 보낸다) */
function enterSubmit(form: HTMLFormElement): void {
  form.requestSubmit();
}
/** keydown을 대상에 보낸다 */
function key(target: EventTarget, init: KeyboardEventInit): KeyboardEvent {
  const e = new KeyboardEvent('keydown', { bubbles: true, cancelable: true, composed: true, ...init });
  target.dispatchEvent(e);
  return e;
}
/** 3D 보기의 자판 올림(--kb-lift, px — 없으면 0) */
const lift = (): number => parseFloat(a.stageEl!.style.getPropertyValue('--kb-lift')) || 0;
/** 측정 띠 아래 끝(레이아웃 좌표 — 3D 보기 아래 끝 − bottom(styles.css calc(10px + var(--kb-lift, 0px)))) */
const barBottom = (): number => STAGE.bottom - (GAP + lift());
/** 보이는 화면 아래 끝(레이아웃 좌표) */
const visibleBottom = (): number => vv.offsetTop + vv.height;
/** 줄자를 켜고 다 잰 결과를 두어 측정 띠 둘째 줄에 측정값 칸을 보인다(손가락 기기는 결과·안내가 있을 때만) */
async function measuring(): Promise<void> {
  const t = a.measureTool!;
  if (t.mode !== 'tape') a.toggleMeasure(true);
  await settle();
  t.setResult(R1);
  await until(() => a.vcb.shown && a.els.measureBar.contains(a.vcb.el) && !a.els.measureBar.hidden, '측정 띠 안 측정값 칸');
}

beforeAll(async () => {
  // 공용 규칙 18번: 이 파일이 건 시계를 끝에 모두 끈다(19번 공용 설정과 함께 — 겹쳐도 둘 다 같은 시계를 비움)
  for (const host of new Set<object>([globalThis, window])) spies.push(vi.spyOn(host as typeof globalThis, 'setTimeout'), vi.spyOn(host as typeof globalThis, 'setInterval'));
  // 앱이 기다리지 않고 받는 조각을 미리 받아 둔다(ci-guard 5 — clipboard284가 미리 받는 것과 같은 모듈, 맨 위 곁효과 없음)
  await (await import('../../src/app/panel')).loadPanelTabs();
  for (const m of [
    import('../../src/app/measure'),
    import('../../src/app/dimmarks'),
    import('../../src/app/release'),
    import('../../src/app/attrview'),
    import('../../src/app/exporter'),
    import('../../src/app/shortcuts'),
    import('../../src/app/picklist'),
  ])
    await m;
  // 휴대폰 창 크기와 보이는 화면(측정 도구를 만들기 전에 — 측정 도구가 보이는 화면을 듣는다). 파일 끝에 되돌린다
  for (const k of ['innerWidth', 'innerHeight'] as const) {
    const own = Object.getOwnPropertyDescriptor(window, k);
    Object.defineProperty(window, k, { configurable: true, get: () => (k === 'innerWidth' ? scr.w : scr.h) });
    undo.push(() => (own ? Object.defineProperty(window, k, own) : Reflect.deleteProperty(window, k)));
  }
  const ownVv = Object.getOwnPropertyDescriptor(window, 'visualViewport');
  Object.defineProperty(window, 'visualViewport', { configurable: true, get: () => vv });
  undo.push(() => (ownVv ? Object.defineProperty(window, 'visualViewport', ownVv) : Reflect.deleteProperty(window, 'visualViewport')));
  vi.stubGlobal(
    'ResizeObserver',
    class {
      observe(): void {}
      unobserve(): void {}
      disconnect(): void {}
    },
  );
  // 손가락 휴대폰: 좁은 화면·손가락 질의가 모두 맞는다(touch가 false면 모두 맞지 않는 넓은 마우스 화면)
  vi.stubGlobal('matchMedia', (media: string) => ({
    media,
    get matches() {
      return touch && /\(pointer: coarse\)|\(max-width: 759\.98px\)/.test(media);
    },
    onchange: null,
    addEventListener() {},
    removeEventListener() {},
    addListener() {},
    removeListener() {},
    dispatchEvent: () => true,
  }));
  vi.stubGlobal('requestAnimationFrame', (cb: FrameRequestCallback) => {
    frames.set(++frameId, cb);
    return frameId;
  });
  vi.stubGlobal('cancelAnimationFrame', (id: number) => void frames.delete(id));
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
  await until(() => !!a.measureTool, '측정 도구를 만드는 중');
  await a.setDoc(sampleDoc());
  await settle();
  // 3D 보기 자리(jsdom은 레이아웃이 없다 — 앱이 읽는 값만): 패널을 닫은 휴대폰 세로
  a.stageEl!.getBoundingClientRect = () => ({ x: 0, y: STAGE.top, left: 0, top: STAGE.top, right: 390, bottom: STAGE.bottom, width: 390, height: STAGE.bottom - STAGE.top, toJSON: () => ({}) }) as DOMRect;
});
afterAll(() => {
  a?.measureTool?.dispose();
  a?.viewer?.dispose();
  document.body.innerHTML = '';
  history.replaceState(null, '', '/');
  for (const f of undo.splice(0).reverse()) f();
  vi.unstubAllGlobals();
  frames.clear();
  for (const s of spies.splice(0)) {
    for (const r of s.mock.results)
      if (r.type === 'return') {
        clearTimeout(r.value as ReturnType<typeof setTimeout>);
        clearInterval(r.value as ReturnType<typeof setInterval>);
      }
    s.mockRestore();
  }
});

describe('285차: 실제 앱 — 측정 띠 안 측정값 칸과 화면 자판', () => {
  it('(가) 칸에 초점이 가 자판이 열리면 칸·넣기 버튼·알림 말풍선이 보이는 화면 안 — 밀어 준 만큼은 올리지 않고, 확대 중·초점이 칸 밖·자판을 닫으면 제자리', async () => {
    const c = checker();
    const errs = uncaught.length;
    touch = true;
    await measuring();
    const input = a.vcb.input;
    const go = a.vcb.el.querySelector<HTMLButtonElement>('.vcb-btn[type=submit]');
    const msg = a.vcb.el.querySelector<HTMLElement>('.vcb-msg');
    // 넣기 버튼·알림 말풍선은 칸과 같은 측정 띠 안(띠와 함께 움직인다 — 말풍선은 칸 위 bottom: calc(100% + 6px))
    c.see('넣기 버튼·알림 말풍선이 측정 띠 안', !!go && !!msg && a.els.measureBar.contains(go) && a.els.measureBar.contains(msg));
    const at = (what: string): string => `${what}: 띠 아래 끝 ${barBottom()} · 보이는 화면 아래 끝 ${visibleBottom()} · --kb-lift ${lift()}`;
    try {
      // 1. 칸을 눌러 초점(자판이 아직 열리기 전) → 자판이 열리고 브라우저가 밀어 주지 않음(iOS — 리드 기준)
      input.focus();
      c.see(`칸에 초점(${desc(document.activeElement)})`, document.activeElement === input);
      c.see(at('자판 열리기 전 — 제자리'), lift() === 0);
      viewport(KB);
      c.see(at(`자판 ${KB}px·밀어 주지 않음 — 띠가 보이는 화면 안`), barBottom() <= visibleBottom());
      c.see(at('올림은 가린 만큼(3D 보기 아래 끝 − 보이는 화면 아래 끝)'), lift() === STAGE.bottom - (LAYOUT_H - KB));
      // 2. 못 읽는 값을 넣으면 말풍선이 뜨고 칸에 초점이 남는다(자판도) — 올림 그대로
      typeIn(input, 'abc');
      enterSubmit(a.vcb.el);
      await settle();
      c.see(`못 읽는 값: 말풍선이 보임·칸에 초점(${desc(document.activeElement)})`, !!msg && !msg.hidden && document.activeElement === input);
      c.see(at('못 읽는 값 뒤 — 띠가 보이는 화면 안'), barBottom() <= visibleBottom());
      // 3. 브라우저가 보이는 화면을 다 밀어 주면(Android Chrome 꼴) 앱은 올리지 않는다 — 두 번 올리지 않음
      viewport(KB, KB - (LAYOUT_H - STAGE.bottom));
      c.see(at('브라우저가 다 밀어 줌 — 올리지 않음'), lift() === 0 && barBottom() <= visibleBottom());
      // 4. 조금만 밀어 주면 나머지만
      viewport(KB, 100);
      c.see(at('100px만 밀어 줌 — 나머지만 올림'), lift() === STAGE.bottom - (100 + LAYOUT_H - KB) && barBottom() <= visibleBottom());
      // 5. 두 손가락 확대 중(보이는 화면이 작아도 자판이 아님)에는 올리지 않는다
      viewport(KB, 0, 2);
      c.see(at('두 손가락 확대 중 — 올리지 않음'), lift() === 0);
      viewport(KB);
      c.see(at('확대를 풀면 다시 올림'), lift() > 0);
      // 6. 초점이 칸 밖(3D 보기)으로 가면 다음 보이는 화면 바뀜에 제자리
      a.viewer!.canvas.focus();
      viewport(KB);
      c.see(at(`초점이 칸 밖(${desc(document.activeElement)}) — 제자리`), lift() === 0);
      // 7. 칸에 다시 초점(자판이 이미 열린 채 — 보이는 화면은 그대로)이면 초점만으로 다시 올림
      input.focus();
      c.see(at('자판이 열린 채 칸에 다시 초점 — 올림'), lift() === STAGE.bottom - (LAYOUT_H - KB));
      // 8. 자판을 닫으면 제자리
      viewport(0);
      c.see(at('자판 닫음 — 제자리'), lift() === 0);
    } finally {
      viewport(0);
      a.viewer!.canvas.focus();
      a.toggleMeasure(false);
      await settle();
    }
    expect(c.bad, `어긴 것 ${c.bad.length}`).toEqual([]);
    expect([frameErrors, uncaught.slice(errs)], '잡히지 않은 예외 없음').toEqual([[], []]);
  });

  it('(나) 칸 성질 — 측정값 칸은 글 자판(−·:·단위 글자)·완료·자동 고침 끔, 찾기 칸은 찾기 자판 — 찾기는 대소문자를 가리지 않아 자동 대문자가 결과를 바꾸지 않는다', async () => {
    touch = true;
    a.setPanelOpen(true);
    await settle();
    document.querySelector<HTMLButtonElement>('#ptab-outline')?.click();
    await until(() => !!document.querySelector('#outline-search'), '구성 찾기 칸');
    const props = (el: Element | null): Record<string, string | null> => {
      const out: Record<string, string | null> = {};
      for (const k of ['type', 'inputmode', 'autocapitalize', 'autocomplete', 'spellcheck', 'enterkeyhint', 'readonly']) out[k] = el?.getAttribute(k) ?? null;
      return out;
    };
    // 측정값 칸: inputmode 없음(글 자판 — iOS 소수·숫자 자판에는 −가 없고 :가 없다), 자동 대문자·고침·맞춤법 끔, Enter는 완료
    expect(props(a.vcb.input), '측정값 칸').toEqual({ type: 'text', inputmode: null, autocapitalize: 'off', autocomplete: 'off', spellcheck: 'false', enterkeyhint: 'done', readonly: null });
    // 구성 찾기 칸: 찾기 자판(Enter는 찾기), 자동 완성·맞춤법 끔. autocapitalize는 없다 — 찾기가 대소문자를 가리지 않아 둠(아래)
    expect(props(document.querySelector('#outline-search')), '구성 찾기 칸').toEqual({ type: 'search', inputmode: null, autocapitalize: null, autocomplete: 'off', spellcheck: 'false', enterkeyhint: null, readonly: null });
    // 자동 대문자(첫 글자)·모두 대문자로 친 찾기 글이 같은 결과(표본 이름은 한글뿐이라 영어 이름 줄을 만든다 — 찾기 칸이 쓰는 같은 함수)
    const rows = [
      { index: 0, name: 'pipe 50', definition: null, tag: 'Plumbing', kind: 'group' },
      { index: 1, name: 'Pipe elbow', definition: 'PIPE-ELBOW', tag: '', kind: 'component' },
      { index: 2, name: '배관', definition: 'pipe run', tag: '', kind: 'component' },
      { index: 3, name: 'Duct', definition: null, tag: 'HVAC', kind: 'group' },
    ] as unknown as OutlineRow[];
    const forms = ['pipe', 'Pipe', 'PIPE'];
    const results = forms.map((q) => searchOutline(rows, q).rows.map((r) => r.index).join());
    expect(results, `찾기 ${forms.join(' · ')}`).toEqual(['0,1,2', '0,1,2', '0,1,2']);
    a.setPanelOpen(false);
    await settle();
  });
});

describe('285차: 실제 앱 — 자판의 Enter·자판 닫기(blur)·창 높이 줄어듦', () => {
  it('(다) 측정값 칸: 자판의 Enter(완료)로 넣고 자판을 내린다, 자판을 닫으면(blur) 친 값은 칸에 남고(넣지 않음 — 245차 설계) 측정 상태 그대로, 다시 Enter로 넣는다', async () => {
    const c = checker();
    const errs = uncaught.length;
    touch = true;
    await measuring();
    const t = a.measureTool!;
    const input = a.vcb.input;
    try {
      // 1. Enter(완료): 결과 방향 1,200 mm에 안내점, 손가락 기기는 자판만 내림(초점이 칸 밖), 칸은 지금 값으로
      const g0 = t.guidePts.length;
      input.focus();
      typeIn(input, '1200');
      enterSubmit(a.vcb.el);
      await settle();
      c.see(`Enter: 안내점 ${g0} → ${t.guidePts.length}`, t.guidePts.length === g0 + 1);
      c.see(`Enter: 자판을 내림(초점 ${desc(document.activeElement)})`, document.activeElement !== input);
      c.see(`Enter: 칸은 지금 값(「${input.value}」 — 입력 중 ${a.vcb.editing})·알림 없음`, !a.vcb.editing && !input.hasAttribute('aria-invalid'));
      // 2. 자판 닫기(blur — iOS 「완료」 막대·칸 밖 누름): 친 값은 칸에 남고 넣지 않는다, 측정 상태(도구·결과·안내) 그대로
      const g1 = t.guidePts.length;
      const measure0 = JSON.stringify(a.doc!.measure);
      input.focus();
      typeIn(input, '750');
      input.blur();
      input.dispatchEvent(new Event('change', { bubbles: true }));
      await settle();
      c.see(`blur: 친 값 「${input.value}」이 칸에 남음(입력 중 ${a.vcb.editing})`, input.value === '750' && a.vcb.editing);
      c.see(`blur: 넣지 않음(안내점 ${g1} → ${t.guidePts.length})`, t.guidePts.length === g1);
      c.see(`blur: 측정 상태 그대로(도구 ${t.mode}·결과 ${JSON.stringify(a.doc!.measure) === measure0}·띠 ${!a.els.measureBar.hidden}·칸 ${a.vcb.shown})`, t.mode === 'tape' && JSON.stringify(a.doc!.measure) === measure0 && !a.els.measureBar.hidden && a.vcb.shown);
      // 3. 다시 칸에 초점 → 남은 값 그대로 Enter로 넣는다
      input.focus();
      c.see(`다시 초점: 남은 값 「${input.value}」`, input.value === '750');
      enterSubmit(a.vcb.el);
      await settle();
      c.see(`다시 Enter: 안내점 ${g1} → ${t.guidePts.length}`, t.guidePts.length === g1 + 1);
    } finally {
      a.viewer!.canvas.focus();
      a.toggleMeasure(false);
      await settle();
    }
    expect(c.bad, `어긴 것 ${c.bad.length}`).toEqual([]);
    expect([frameErrors, uncaught.slice(errs)], '잡히지 않은 예외 없음').toEqual([[], []]);
  });

  it('(다) 구성 찾기 칸: 손가락 기기에서 자판의 Enter(찾기)로 자판을 내리고(찾은 목록·글 그대로), 조합 중 Enter·마우스 기기 Enter는 초점 그대로', async () => {
    const c = checker();
    const errs = uncaught.length;
    try {
      for (const [name, coarse, composing, keep] of [
        ['손가락 기기 Enter', true, false, false],
        ['손가락 기기 조합 중 Enter(입력기 몫)', true, true, true],
        ['마우스 기기 Enter', false, false, true],
      ] as const) {
        touch = true;
        a.setPanelOpen(true);
        await settle();
        document.querySelector<HTMLButtonElement>('#ptab-outline')?.click();
        await until(() => !!document.querySelector('#outline-search'), '구성 찾기 칸');
        const search = document.querySelector<HTMLInputElement>('#outline-search')!;
        search.focus();
        typeIn(search, 'a');
        touch = coarse;
        const e = key(search, { key: 'Enter', code: 'Enter', isComposing: composing, keyCode: composing ? 229 : 13 });
        const now = document.querySelector<HTMLInputElement>('#outline-search');
        c.see(`${name}: 초점 ${desc(document.activeElement)} — ${keep ? '칸에 남음' : '자판을 내림(칸 밖)'}`, (document.activeElement === search) === keep);
        c.see(`${name}: 막지 않음·찾기 글 그대로(「${now?.value}」·문서 ${a.doc!.outlineQuery})`, !e.defaultPrevented && now?.value === 'a' && a.doc!.outlineQuery === 'a');
        touch = true;
        typeIn(now ?? search, '');
        await settle();
      }
    } finally {
      touch = true;
      a.setPanelOpen(false);
      await settle();
    }
    expect(c.bad, `어긴 것 ${c.bad.length}`).toEqual([]);
    expect([frameErrors, uncaught.slice(errs)], '잡히지 않은 예외 없음').toEqual([[], []]);
  });

  it('(라) 자판이 열려 창 높이가 줄어도(레이아웃을 줄이는 브라우저 — innerHeight 844 → 508 · resize) 측정 띠·측정값 칸·초점·친 값·측정 상태와 시트·찾기 칸이 그대로', async () => {
    const c = checker();
    const errs = uncaught.length;
    touch = true;
    await measuring();
    const t = a.measureTool!;
    const input = a.vcb.input;
    const shrink = async (h: number): Promise<void> => {
      scr.h = h;
      window.dispatchEvent(new Event('resize'));
      await settle();
    };
    try {
      // 1. 측정값 칸에 친 채 창 높이가 줄었다 돌아옴
      input.focus();
      typeIn(input, '12');
      const before = JSON.stringify([t.mode, a.doc!.measure, t.guidePts.length]);
      for (const h of [LAYOUT_H - KB, LAYOUT_H]) {
        await shrink(h);
        c.see(`높이 ${h}: 측정 띠 ${!a.els.measureBar.hidden}·칸 ${a.vcb.shown}·띠 안 ${a.els.measureBar.contains(a.vcb.el)}`, !a.els.measureBar.hidden && a.vcb.shown && a.els.measureBar.contains(a.vcb.el));
        c.see(`높이 ${h}: 초점 ${desc(document.activeElement)}·친 값 「${input.value}」`, document.activeElement === input && input.value === '12');
        c.see(`높이 ${h}: 측정 상태 그대로`, JSON.stringify([t.mode, a.doc!.measure, t.guidePts.length]) === before);
      }
      input.blur();
      typeIn(input, '');
      a.viewer!.canvas.focus();
      a.toggleMeasure(false);
      await settle();
      // 2. 시트(패널)의 구성 찾기 칸에 친 채 창 높이가 줄었다 돌아옴
      a.setPanelOpen(true);
      await settle();
      document.querySelector<HTMLButtonElement>('#ptab-outline')?.click();
      await until(() => !!document.querySelector('#outline-search'), '구성 찾기 칸');
      const search = document.querySelector<HTMLInputElement>('#outline-search')!;
      search.focus();
      typeIn(search, 'a');
      for (const h of [LAYOUT_H - KB, LAYOUT_H]) {
        await shrink(h);
        c.see(`높이 ${h}: 시트 열림 ${a.panelOpen}·초점 ${desc(document.activeElement)}·찾기 글 「${search.value}」`, a.panelOpen && document.activeElement === search && search.value === 'a');
      }
      typeIn(search, '');
    } finally {
      scr.h = LAYOUT_H;
      window.dispatchEvent(new Event('resize'));
      a.setPanelOpen(false);
      a.toggleMeasure(false);
      await settle();
    }
    expect(c.bad, `어긴 것 ${c.bad.length}`).toEqual([]);
    expect([frameErrors, uncaught.slice(errs)], '잡히지 않은 예외 없음').toEqual([[], []]);
  });
});

describe('285차: 소스 글 — 칸 성질·자리(정적)', () => {
  /** 주석을 뺀 styles.css, 선택자 목록이 정확히 sel인 규칙 본문(파일 차례로 첫 것 — 이 시험이 보는 선택자는 모두 @media 밖이 먼저) */
  const css = read('src/app/styles.css').replace(/\/\*[\s\S]*?\*\//g, '');
  const block = (sel: string): string => {
    for (const m of css.matchAll(/([^{}]+)\{([^{}]*)\}/g)) if (m[1]!.trim() === sel) return m[2]!;
    return '';
  };
  /** 주석을 뺀 본문의 선언 목록 */
  const decls = (body: string): string[] =>
    body
      .replace(/\/\*[\s\S]*?\*\//g, '')
      .split(';')
      .map((s) => s.trim())
      .filter(Boolean);

  it('(가) 측정 띠·넓은 화면 측정값 칸은 3D 보기 아래 10px에 자판 올림(--kb-lift)을 더한 자리(앞 줄은 var를 모르는 브라우저 몫), 띠 안 측정값 칸은 띠를 따른다', () => {
    const bad: string[] = [];
    for (const sel of ['.measure-bar', '.vcb']) {
      const bottoms = decls(block(sel)).filter((d) => /^bottom\s*:/.test(d));
      if (bottoms.join(' | ') !== 'bottom: 10px | bottom: calc(10px + var(--kb-lift, 0px))') bad.push(`${sel} { ${bottoms.join('; ')} }`);
      if (!/position:\s*absolute/.test(block(sel))) bad.push(`${sel}: absolute가 아님`);
    }
    if (!decls(block('.measure-bar .vcb')).includes('bottom: auto')) bad.push('.measure-bar .vcb: bottom auto(띠를 따름)가 아님');
    expect(bad).toEqual([]);
  });

  it('(나) 손가락 기기 글 칸은 16px(iOS가 칸에 들어갈 때 화면을 키우지 않음)이고, 자판을 띄우지 않을 칸(속성 전체 값·복사용 숨긴 칸)은 읽기 전용', () => {
    const coarse = /@media \(pointer: coarse\) \{([\s\S]*?)\n\}/g;
    const inCoarse = [...css.matchAll(coarse)].map((m) => m[1]!).join('\n');
    for (const sel of ['.vcb-input', '.search-input']) expect(inCoarse, sel).toMatch(new RegExp(`\\${sel} \\{[^}]*font-size: 16px`));
    expect(read('src/app/attrview.ts')).toMatch(/h\('textarea', \{ class: 'attr-full', readonly: true,/);
    expect(read('src/app/clipboard.ts')).toMatch(/ta\.setAttribute\('readonly', ''\);/);
    // 앱 높이는 100dvh(화면 자판으로 줄지 않음 — 올림은 측정 도구가 보이는 화면으로), viewport는 확대를 막지 않는다(283차)
    expect(decls(block('.app'))).toEqual(expect.arrayContaining(['height: 100%', 'height: 100dvh']));
    expect(read('index.html')).toMatch(/<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover" \/>/);
  });
});
