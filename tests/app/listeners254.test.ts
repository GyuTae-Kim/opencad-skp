// @vitest-environment jsdom
/**
 * 254차: 모형을 다시 열 때마다 쌓이는 듣기·관찰자 감사(STEP 252·DWG 364차와 같은 주제 — 접근성 감사 밖의 기능 쪽).
 * 기준: 앱이 사는 동안 한 번 다는 듣기·관찰자는 괜찮다. 모형을 열 때마다·패널·탭을 다시 그릴 때마다·창을 열 때마다·측정을 켤 때마다 window·document·오래 사는 칸
 * (3D 보기 칸·앱 뿌리·측정 띠 같은 this.els 앱 칸)에 다는 듣기(addEventListener)·관찰자(MutationObserver·ResizeObserver·matchMedia change)는 그것이 사라질 때 떼거나 다시 달지 않아야 한다
 * (떼지 않으면 열 때마다 쌓여 옛 모형·옛 칸을 붙잡고, 한 사건에 옛 처리기가 거듭 돈다).
 * (ㄱ) 실제 앱(SkpViewerApp.mount + main.ts처럼 번역층 + 실제 코어 뷰어 — 캔버스 그리기 문맥만 가짜 WebGL2, tests/fakegl)에서 예제 모형을 다섯 번 열고
 *     (openBlob이 해석 뒤 부르는 setDoc — 해석 워커는 jsdom에 없다) 살아 있는 듣기·관찰자 수가 둘째와 다섯째 뒤 같은지 본다. 측정(줄자·각도기) 켜고 끄기,
 *     패널 탭 다시 그리기, 바로 가기 안내·그림 저장 창·보기 설정 메뉴·표준 뷰 메뉴·겹친 것 목록 열고 닫기는 세 번씩, 인쇄는 두 번(afterprint·60초 뒤) — 회차마다 같은지.
 *     셈: EventTarget 듣기를 감싸 대상(window·document·문서에 붙은 칸 — 3D 보기 칸·앱 칸)·사건·캡처마다 처리기 수(같은 사건·처리기·캡처는 한 번 — DOM 규칙,
 *     `{ once: true }`는 셈 밖, 떼어진 칸은 셈 밖), matchMedia는 change 듣기 수, 관찰자는 observe 뒤 disconnect 전인 것 수.
 * (ㄴ) 소스 글 셈: 다는 자리 표(.runtime/r254/progress.md 표 A·B·C)와 src를 견줘, 표 밖에 새 자리가 생기면(없어지면) 실패한다 —
 *     창·문서 듣기·matchMedia·관찰자는 줄마다(표 A), 칸에 직접 다는 듣기는 함수 몸통마다 줄 수(표 B·C).
 * 254차는 쌓이는 자리가 없어 고친 것이 없다(코어 node_modules 안 듣기는 실제 뷰어로 함께 세고 보고만).
 */
import { readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { resolve, sep } from 'node:path';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { FakeGL, fake2d } from '../fakegl/fakegl';
import { skpToScene } from '../../src/index';
import { createDoc, type SkpDoc } from '../../src/app/doc';
import { SAMPLE_NAME, sampleSkpBytes } from '../../src/app/sample';
import { installLocalization } from '../../src/app/i18n';
import { SkpViewerApp } from '../../src/app/app';
import type { MeasureTool } from '../../src/app/measure';
import type { PickList } from '../../src/app/picklist';
import type { ExportDialog } from '../../src/app/exporter';
import type { Panel } from '../../src/app/panel';
import { decomment } from '../decomment';

// ───────────────────────── (ㄱ) 살아 있는 듣기 세기 ─────────────────────────

/** window 꼴 대상(전역·jsdom 창 — 둘 다 이것 하나로 센다) */
const WIN = { name: 'window' };
/** 대상 → 「사건(캡처)」 → 처리기 */
const live = new Map<object, Map<string, Set<unknown>>>();
const isWin = (t: unknown): boolean => t === window || t === globalThis || t === document.defaultView;
function note(t: object, type: string, fn: unknown, opts: unknown, on: boolean): void {
  if (!fn) return;
  if (on && typeof opts === 'object' && opts !== null && (opts as AddEventListenerOptions).once) return;
  const target = isWin(t) ? WIN : t;
  const key = `${type}${(typeof opts === 'boolean' ? opts : typeof opts === 'object' && opts !== null && !!(opts as EventListenerOptions).capture) ? ' 캡처' : ''}`;
  let m = live.get(target);
  if (!m) live.set(target, (m = new Map()));
  let s = m.get(key);
  if (!s) m.set(key, (s = new Set()));
  if (on) s.add(fn);
  else s.delete(fn);
}

/** matchMedia 흉내(jsdom에 없다 — 코어 움직임 줄이기·화소 비율과 앱 미디어 질의가 change를 듣는다): 늘 맞지 않음(넓은 마우스 화면) */
class FakeMql {
  readonly matches = false;
  onchange: unknown = null;
  constructor(readonly media: string) {}
  addEventListener(type: string, fn: unknown): void {
    note(this, type, fn, undefined, true);
  }
  removeEventListener(type: string, fn: unknown): void {
    note(this, type, fn, undefined, false);
  }
  addListener(fn: unknown): void {
    note(this, 'change', fn, undefined, true);
  }
  removeListener(fn: unknown): void {
    note(this, 'change', fn, undefined, false);
  }
  dispatchEvent(): boolean {
    return true;
  }
}

/** 살아 있는 관찰자(observe 뒤 disconnect 전) */
const liveObs = { MutationObserver: new Set<object>(), ResizeObserver: new Set<object>() };
/** ResizeObserver 흉내(jsdom에 없다 — 코어 뷰어·덧그림 층·측정 도구 막대 버튼이 쓴다) */
class FakeRO {
  constructor(readonly cb: unknown) {}
  observe(): void {
    liveObs.ResizeObserver.add(this);
  }
  unobserve(): void {}
  disconnect(): void {
    liveObs.ResizeObserver.delete(this);
  }
}

let host: HTMLElement | null = null;
/** 대상의 무리: 떼어진 칸·워커 등은 null(셈 밖) */
function group(t: object): string | null {
  if (t === WIN) return 'window';
  if (t === document) return 'document';
  if (t instanceof FakeMql) return 'matchMedia';
  if (t instanceof Node) return !t.isConnected ? null : host?.contains(t) ? '3D 보기 칸' : '앱 칸';
  return null;
}
/** 지금 살아 있는 듣기·관찰자 수(「무리 사건」 → 수) */
function snap(): Record<string, number> {
  const out: Record<string, number> = {};
  for (const [t, m] of live) {
    const g = group(t);
    if (!g) continue;
    for (const [k, s] of m) if (s.size) out[`${g} ${k}`] = (out[`${g} ${k}`] ?? 0) + s.size;
  }
  for (const [k, s] of Object.entries(liveObs)) if (s.size) out[`관찰자 ${k}`] = s.size;
  return out;
}
const total = (s: Record<string, number>): number => Object.values(s).reduce((a, b) => a + b, 0);

/** 번역층·다시 그리기를 기다린다: DOM이 매크로 작업 네 차례 잇달아 조용할 때까지, 마감 5초(uilang214 tick 꼴 — 공용 규칙 13번) */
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
      quiet = changed ? 0 : quiet + 1;
    }
  } finally {
    watch.disconnect();
  }
}
/** 조건을 시간으로 기다린 뒤 다시 그리기를 기다린다(마감 5초 — 지나면 던진다) */
async function until(ok: () => boolean, ms = 5000): Promise<void> {
  for (const end = Date.now() + ms; !ok() && Date.now() < end; ) await new Promise((r) => setTimeout(r, 10));
  if (!ok()) throw new Error(`${ms} ms 안에 기다린 일이 일어나지 않음: ${String(ok)}`);
  await settle();
}

/** 시험에서 부르는 앱 안쪽 */
interface Inner {
  doc: SkpDoc | null;
  viewer: { canvas: HTMLCanvasElement; dispose(): void } | null;
  measureTool: MeasureTool | null;
  pickList: PickList | null;
  exportDialog: ExportDialog | null;
  shortcutsClose: (() => void) | null;
  menu: HTMLElement | null;
  panel: Panel;
  els: { viewHost: HTMLElement; viewBtn: HTMLButtonElement };
  ensureViewer(): Promise<boolean>;
  setDoc(d: SkpDoc): Promise<void>;
  toggleMoreMenu(): void;
  toggleViewMenu(btn: HTMLButtonElement): void;
  openShortcuts(): void;
  savePng(): void;
  toggleMeasure(on?: boolean): void;
  toggleProtractor(on?: boolean): void;
}

const SAMPLE = sampleSkpBytes(undefined, (s) => s);
/** 예제 모형 문서(열 때마다 새로 — 해석기가 주는 꼴 그대로) */
const sampleDoc = (): SkpDoc => createDoc(SAMPLE_NAME, SAMPLE.length, { scene: skpToScene(SAMPLE, { name: SAMPLE_NAME, outline: true }), ms: 12 });

/** 셈 기록(차수 보고용 — 아래 R254_REPORT) */
const report: Record<string, unknown> = {};
const undo: (() => void)[] = [];
let dispose: (() => void) | undefined;
let inner: Inner | null = null;
beforeAll(async () => {
  // 앱이 기다리지 않고 받는 조각(탭 몸통·측정 도구·치수 끝 표시·문맥 복구·바로 가기 안내·그림 저장 창)을 미리 받아 둔다(ci-guard 5 — 모두 맨 위 곁효과 없음)
  await (await import('../../src/app/panel')).loadPanelTabs();
  for (const m of [import('../../src/app/measure'), import('../../src/app/dimmarks'), import('../../src/app/release'), import('../../src/app/shortcuts'), import('../../src/app/exporter'), import('../../src/app/attrview')]) await m;
  // 듣기 감싸기: jsdom EventTarget 원형(칸·문서·jsdom 창)과, 전역이 따로 쥔 창 함수(vitest jsdom은 창 함수를 전역에 묶어 둔다)
  let proto: object | null = document;
  while (proto && !Object.prototype.hasOwnProperty.call(proto, 'addEventListener')) proto = Object.getPrototypeOf(proto);
  const wrap = (o: Record<string, unknown>): void => {
    const add = o.addEventListener as (...x: unknown[]) => unknown;
    const remove = o.removeEventListener as (...x: unknown[]) => unknown;
    o.addEventListener = function (this: object, type: string, fn: unknown, opts?: unknown) {
      note(this ?? WIN, type, fn, opts, true);
      return add.call(this, type, fn, opts);
    };
    o.removeEventListener = function (this: object, type: string, fn: unknown, opts?: unknown) {
      note(this ?? WIN, type, fn, opts, false);
      return remove.call(this, type, fn, opts);
    };
    undo.push(() => {
      o.addEventListener = add;
      o.removeEventListener = remove;
    });
  };
  wrap(proto as Record<string, unknown>);
  for (const w of new Set<object>([globalThis, window])) if (Object.prototype.hasOwnProperty.call(w, 'addEventListener')) wrap(w as Record<string, unknown>);
  // 관찰자: MutationObserver는 jsdom 것을 그대로 쓰고 observe·disconnect만 센다, ResizeObserver·matchMedia는 흉내
  const mo = MutationObserver.prototype;
  const observe = mo.observe;
  const disconnect = mo.disconnect;
  mo.observe = function (this: MutationObserver, t: Node, o?: MutationObserverInit) {
    liveObs.MutationObserver.add(this);
    return observe.call(this, t, o);
  };
  mo.disconnect = function (this: MutationObserver) {
    liveObs.MutationObserver.delete(this);
    return disconnect.call(this);
  };
  undo.push(() => {
    mo.observe = observe;
    mo.disconnect = disconnect;
  });
  vi.stubGlobal('ResizeObserver', FakeRO);
  vi.stubGlobal('matchMedia', (q: string) => new FakeMql(q));
  // 캔버스 그리기 문맥: webgl2는 가짜 WebGL2(캔버스마다 하나), 2d는 가짜 2D(뷰 큐브)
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
});
afterAll(() => {
  const a = inner;
  a?.measureTool?.dispose();
  a?.viewer?.dispose();
  dispose?.();
  document.body.innerHTML = '';
  history.replaceState(null, '', '/');
  for (const f of undo.splice(0).reverse()) f();
  vi.unstubAllGlobals();
});

describe('254차: 실제 앱 — 모형을 다시 열고 창·측정·메뉴를 거듭 열고 닫아도 살아 있는 듣기·관찰자 수가 그대로', () => {
  it('예제 모형을 다섯 번 열어도 둘째와 다섯째 뒤 같고, 측정 켜고 끄기·패널 탭 다시 그리기·창·메뉴·겹친 것 목록 열고 닫기·인쇄는 회차마다 같다(창·메뉴는 닫으면 열기 전과 같다)', async () => {
    // 감싸기가 창·문서·칸 듣기를 센다(같은 처리기를 두 번 달면 한 번, 떼면 0)
    const probe = (): void => {};
    const before = snap();
    window.addEventListener('r254', probe);
    window.addEventListener('r254', probe);
    document.addEventListener('r254', probe, true);
    document.body.addEventListener('r254', probe);
    expect(snap()).toEqual({ ...before, 'window r254': 1, 'document r254 캡처': 1, '앱 칸 r254': 1 });
    window.removeEventListener('r254', probe);
    document.removeEventListener('r254', probe, true);
    document.body.removeEventListener('r254', probe);
    expect(snap()).toEqual(before);

    history.replaceState(null, '', '/opencad-skp/');
    const root = document.body.appendChild(document.createElement('div'));
    root.id = 'app';
    const app = new SkpViewerApp(root);
    app.mount();
    dispose = await installLocalization(root, (...x) => app.loadFailed(...x));
    await settle();
    const a = app as unknown as Inner;
    inner = a;
    expect(await a.ensureViewer()).toBe(true);
    await until(() => !!a.measureTool);
    expect(a.measureTool).not.toBeNull();
    host = a.els.viewHost;

    // ① 모형 열기 다섯 번
    const opened: Record<string, number>[] = [];
    for (let i = 0; i < 5; i++) {
      const d = sampleDoc();
      await a.setDoc(d);
      await settle();
      expect(a.doc).toBe(d);
      opened.push(snap());
    }
    const s2 = opened[1]!;
    expect(opened[4], '모형 열기 2번째 → 5번째').toEqual(s2);
    // 셈이 비지 않는다: 앱·측정 도구의 창 키(캡처 둘)·창 blur·끌어 놓기, 3D 보기 칸 누름(앱·측정 도구·겹친 것 목록), 미디어 질의 change(앱 넷 — 281차 coarse + 코어), 관찰자(번역층 둘·덧그림 층·측정 도구 막대·코어)
    expect(s2['window keydown 캡처']).toBeGreaterThanOrEqual(2);
    expect(s2['window blur']).toBeGreaterThanOrEqual(1);
    expect(s2['window drop']).toBe(1);
    expect(s2['3D 보기 칸 pointerdown']).toBeGreaterThanOrEqual(3);
    expect(s2['matchMedia change']).toBeGreaterThanOrEqual(3);
    expect(s2['관찰자 MutationObserver']).toBeGreaterThanOrEqual(2);
    expect(s2['관찰자 ResizeObserver']).toBeGreaterThanOrEqual(3);
    report['모형 열기 1·2·5번째 뒤 합'] = [opened[0]!, s2, opened[4]!].map(total);
    report['모형 열기 2번째 뒤'] = s2;

    /** run을 n번 하고 회차마다 센 것(첫 회와 끝 회가 같아야) */
    const rounds = async (what: string, n: number, run: () => Promise<void>, same: boolean): Promise<void> => {
      const base = snap();
      const got: Record<string, number>[] = [];
      for (let i = 0; i < n; i++) {
        await run();
        got.push(snap());
      }
      expect(got[n - 1], `${what} — 1회 → ${n}회`).toEqual(got[0]);
      if (same) expect(got[0], `${what} — 열기 전과`).toEqual(base);
      report[`${what} — 앞·회차 합`] = [total(base), ...got.map(total)];
    };

    // ② 측정 켜고 끄기(줄자 → 각도기 → 끔)
    await rounds('측정 켜고 끄기', 3, async () => {
      a.toggleMeasure(true);
      await until(() => a.measureTool?.mode === 'tape');
      a.toggleProtractor(true);
      await until(() => a.measureTool?.mode === 'protractor');
      a.toggleProtractor(false);
      await until(() => !a.measureTool?.active);
    }, false);
    // ③ 패널 탭 다시 그리기(구성·선택·정보·태그 — 탭 몸통은 다시 그릴 때마다 새 칸)
    await rounds('패널 탭 다시 그리기', 3, async () => {
      for (const tab of ['outline', 'entity', 'info', 'tags'] as const) {
        a.doc!.panelTab = tab;
        a.panel.rerender();
        await settle();
      }
    }, true);
    // ④ 바로 가기 안내(모달 — 열 때 조각을 받는다)
    await rounds('바로 가기 안내 열고 닫기', 3, async () => {
      a.openShortcuts();
      await until(() => !!a.shortcutsClose);
      a.shortcutsClose!();
      await until(() => !a.shortcutsClose);
    }, true);
    // ⑤ 그림 저장 창(다시 누르면 닫음)
    await rounds('그림 저장 창 열고 닫기', 3, async () => {
      a.savePng();
      await until(() => !!a.exportDialog?.isOpen);
      a.savePng();
      await until(() => !a.exportDialog?.isOpen);
    }, true);
    // ⑥ 메뉴 둘: 연 동안은 바깥 누르기·밖 초점 닫기의 창 듣기 둘이 다음 차례에 붙고(kbd.ts closeOutside), 닫으면 뗀다
    const menu = (open: () => void, close: () => void) => async (): Promise<void> => {
      const s = snap();
      open();
      await until(() => (snap()['window focusin 캡처'] ?? 0) > (s['window focusin 캡처'] ?? 0));
      expect(a.menu).not.toBeNull();
      expect([snap()['window pointerdown 캡처'] ?? 0, snap()['window focusin 캡처'] ?? 0]).toEqual([(s['window pointerdown 캡처'] ?? 0) + 1, (s['window focusin 캡처'] ?? 0) + 1]);
      close();
      await until(() => !a.menu);
    };
    await rounds('보기 설정 메뉴 열고 닫기', 3, menu(() => a.toggleMoreMenu(), () => a.toggleMoreMenu()), true);
    await rounds('표준 뷰 메뉴 열고 닫기', 3, menu(() => a.toggleViewMenu(a.els.viewBtn), () => a.toggleViewMenu(a.els.viewBtn)), true);
    // ⑦ 겹친 것 목록(고르기 도구 — 창 resize는 열 때 바로, 바깥 닫기 둘은 다음 차례)
    await rounds('겹친 것 목록 열고 닫기', 3, async () => {
      const s = snap();
      expect(a.pickList!.open(20, 20, 'mouse')).toBe(true);
      await until(() => (snap()['window focusin 캡처'] ?? 0) > (s['window focusin 캡처'] ?? 0));
      expect(snap()['window resize']).toBe((s['window resize'] ?? 0) + 1);
      a.pickList!.close();
      await settle();
    }, true);
    // ⑧ 인쇄: 인쇄 쪽을 붙이고 afterprint를 달았다가 afterprint(1회)·60초 뒤(2회)에 뗀다
    const { printImage } = await import('../../src/app/exporter');
    const u = URL as unknown as Record<string, unknown>;
    const urls = [u.createObjectURL, u.revokeObjectURL];
    u.createObjectURL = () => 'blob:r254';
    u.revokeObjectURL = () => {};
    const print = vi.spyOn(window, 'print').mockImplementation(() => {});
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
    try {
      const base = snap();
      const got: Record<string, number>[] = [];
      for (const after of [true, false]) {
        printImage(new Blob(['r254']), SAMPLE_NAME);
        const img = document.querySelector<HTMLImageElement>('.print-sheet img');
        if (img && !img.complete) img.dispatchEvent(new Event('load'));
        expect(snap()['window afterprint']).toBe((base['window afterprint'] ?? 0) + 1);
        if (after) window.dispatchEvent(new Event('afterprint'));
        vi.runOnlyPendingTimers();
        expect(document.querySelector('.print-sheet')).toBeNull();
        got.push(snap());
      }
      expect(got).toEqual([base, base]);
      expect(print).toHaveBeenCalledTimes(2);
      report['인쇄(afterprint·60초 뒤) — 앞·회차 합'] = [total(base), ...got.map(total)];
    } finally {
      vi.useRealTimers();
      print.mockRestore();
      [u.createObjectURL, u.revokeObjectURL] = urls;
    }
    // 차수 기록용 셈(R254_REPORT에 W 안 .runtime 경로를 줄 때만 — CI는 쓰지 않음)
    const out = process.env.R254_REPORT;
    if (out) writeFileSync(out, `${JSON.stringify(report, null, 1)}\n`);
  });
});

// ───────────────────────── (ㄴ) 소스 글 셈 ─────────────────────────

/** 표 A 줄(progress.md 표 A — 창·문서 듣기 A·matchMedia M·관찰자 O): 그 줄의 소스 글. 떼는 줄은 「뗌」 */
type RowA = readonly [row: string, code: RegExp];
/** 창·문서 듣기(window·document·ownerDocument·전역 — 다는 줄·떼는 줄, 측정 도구의 on·capture 도우미로 창에 다는 줄) */
const GLOBAL = /(?:\bwindow|\bdocument|\.ownerDocument|\bglobalThis|\bself)\.(?:add|remove)EventListener\(|\bon(?:<\w+>)?\(window,|\bcapture(?:<\w+>)?\(window,/;
/** 관찰자 만들기·끊기 */
const OBS = /\bnew (?:Mutation|Resize|Intersection|Performance)Observer\(|\.disconnect\(\)/;
/** 미디어 질의와 그 change 듣기 */
const MEDIA = /\bmatchMedia\(|\.addListener\(|\.removeListener\(|(?:Query|\))\??\.(?:add|remove)EventListener\(/;
/** 없어야 하는 꼴(시간 고리·끊기 신호 — 쓰면 표에 더한다) */
const NONE = /\bsetInterval\(|\bAbortController\b|\bsignal\s*:/;
const LINES: Record<'global' | 'obs' | 'media', Record<string, RowA[]>> = {
  global: {
    'app/app.ts': [
      ['A1', /^\s*window\.addEventListener\('keydown', \(ev\) => this\.onKey\(ev\), true\);$/],
      ['A2', /^\s*window\.addEventListener\($/],
      ['A3', /^\s*window\.addEventListener\('dragenter', \(e\) => \{$/],
      ['A4', /^\s*window\.addEventListener\('dragover', \(e\) => \{$/],
      ['A5', /^\s*window\.addEventListener\('dragleave', \(e\) => \{$/],
      ['A6', /^\s*window\.addEventListener\('drop', \(e\) => \{$/],
      // 270차: 끌기 뒤 첫 포인터 움직임에 남은 끌어 놓기 덮개를 걷는다(앱이 사는 동안 하나 — 떼지 않음)
      ['A15', /^\s*window\.addEventListener\('pointermove', \(\) => \{$/],
      ['A7', /^\s*window\.addEventListener\('resize', \(\) => \{$/],
      // 376차: 연결이 돌아오면 받기 실패 글의 끊긴 까닭을 걷는다(앱이 사는 동안 하나 — 떼지 않음)
      ['A21', /^\s*window\.addEventListener\('online', \(\) => \{$/],
      // 286차: 장면 재생이 숨은 탭에서 넘길 때가 되면 다음 보임까지 한 번 듣기(once — 넘기면 떨어짐, 쌓이지 않음)
      ['A20', /^\s*document\.addEventListener\('visibilitychange', \(\) => this\.slideNext\(\), \{ once: true \}\);$/],
    ],
    'app/exporter.ts': [
      ['A14 뗌', /^\s*window\.removeEventListener\('afterprint', done\);$/],
      ['A14', /^\s*window\.addEventListener\('afterprint', done\);$/],
    ],
    'app/flash.ts': [
      ['A10', /^\s*el\.ownerDocument\.addEventListener\('focusout', \(e\) => \{$/],
      // 286차: 탭이 숨은 동안 알림 시계를 멈추고 보이면 다시 잰다(알림 칸 하나에 하나 — 앱이 사는 동안, 떼지 않음)
      ['A18', /^\s*el\.ownerDocument\.addEventListener\('visibilitychange', \(\) => \{$/],
    ],
    // 286차: 탭이 숨으면 누르던 걷기 조이스틱을 뗀 것으로(조이스틱 하나 — 앱이 사는 동안, 떼지 않음)
    'app/joystick.ts': [['A19', /^\s*document\.addEventListener\('visibilitychange', \(\) => \{$/]],
    'app/kbd.ts': [
      ['A11', /^\s*window\.addEventListener\('pointerdown', away, true\);$/],
      ['A12', /^\s*window\.addEventListener\('focusin', away, true\);$/],
      ['A11 뗌', /^\s*window\.removeEventListener\('pointerdown', away, true\);$/],
      ['A12 뗌', /^\s*window\.removeEventListener\('focusin', away, true\);$/],
    ],
    'app/measure.ts': [
      // 283차: 안내 두기 키를 누른 채 돌린 휠은 3D 보기 밖(브라우저 확대 Ctrl+휠)도 — 캔버스 휠 대신 창 캡처(측정 도구가 사는 동안 하나 — off 목록이 뗌)
      ['A17', /^\s*window\.addEventListener\('wheel', wheel, \{ capture: true, passive: true \}\);$/],
      ['A17 뗌', /^\s*this\.off\.push\(\(\) => window\.removeEventListener\('wheel', wheel, \{ capture: true \}\)\);$/],
      ['A8', /^\s*on\(window, 'blur', \(\) => \{$/],
      // 277차: 문서를 떠날 때(pagehide — 페이지 되살림 캐시)도 누르고 있음을 뗀 것으로(측정 도구가 사는 동안 하나 — off 목록의 도우미 줄이 뗌)
      ['A16', /^\s*on\(window, 'pagehide', \(\) => \{$/],
      ['A9',/^\s*capture<KeyboardEvent>\(window, 'keydown', \(e\) => \{$/],
    ],
    // 601차: 작업장 화면이 열린 동안 다른 앱을 보고 오면 브라우저가 푼 화면 켜 두기를 다시 켠다(닫을 때 뗀다)
    'app/shopview.ts': [
      ['A22 뗌', /^\s*document\.removeEventListener\('visibilitychange', this\.seen\);$/],
      ['A22', /^\s*document\.addEventListener\('visibilitychange', this\.seen\);$/],
    ],
    // 619차: 누르는 중인지만 적는다(앱이 떠 있는 동안 한 번만 단다)
    'app/press.ts': [['A25', /^\s*for \(const \[type, act\] of all\) window\.addEventListener\(type, act, true\);$/]],
    // 610차 발주 목록: 누르는 동안만 창에서 손을 떼는 것을 듣고, 떼면 둘 다 뗀다
    'app/stockview.ts': [
      ['A23 뗌', /^\s*window\.removeEventListener\('pointerup', off\);$/],
      ['A24 뗌', /^\s*window\.removeEventListener\('pointercancel', off\);$/],
      ['A23', /^\s*window\.addEventListener\('pointerup', off\);$/],
      ['A24', /^\s*window\.addEventListener\('pointercancel', off\);$/],
    ],
    'app/picklist.ts': [
      ['A13', /^\s*window\.addEventListener\('resize', resize\);$/],
      ['A13 뗌', /^\s*window\.removeEventListener\('resize', resize\);$/],
    ],
  },
  obs: {
    'app/i18n.ts': [
      ['O1', /^\s*const observer = new MutationObserver\(records => \{$/],
      ['O2', /^\s*const titleObserver = new MutationObserver\(\(\) => \{$/],
      ['O1·O2 뗌', /^\s*observer\.disconnect\(\); titleObserver\.disconnect\(\); control\.dispose\(\);$/],
    ],
    'app/measure.ts': [
      ['O3 뗌(앞 것)', /^\s*this\.barFit\?\.disconnect\(\);$/],
      ['O3', /^\s*this\.barFit = typeof ResizeObserver === 'function' \? new ResizeObserver\(\(\) => this\.fitToolbarSelectAll\(\)\) : null;$/],
      ['O3 뗌', /^\s*this\.barFit\?\.disconnect\(\);$/],
    ],
    'app/overlay.ts': [
      ['O4', /^\s*this\.ro = new ResizeObserver\(\(\) => this\.invalidate\(\)\);$/],
      ['O4 뗌', /^\s*this\.ro\?\.disconnect\(\);$/],
    ],
    // 603차: 조립 설명서의 단계가 화면에 가까워지면 그림을 그린다. 접거나 다른 문서를 열 때와, 단계를 다시 그릴 때 앞의 것을 뗀다
    'app/stepview.ts': [
      ['O5 뗌', /^\s*this\.watch\?\.disconnect\(\);$/],
      ['O5 뗌', /^\s*this\.watch\?\.disconnect\(\);$/],
      ['O5 뗌', /^\s*this\.watch\?\.disconnect\(\);$/],
      ['O5', /^\s*this\.watch = new IntersectionObserver\(\(l\) => l\.forEach\(/],
    ],
  },
  media: {
    'app/app.ts': [
      ['M1', /^const media = \(q: string\): MediaQueryList \| null => \(typeof matchMedia === 'function' \? matchMedia\(q\) : null\);$/],
      ['M2', /^\s*media\('\(prefers-color-scheme: dark\)'\)\?\.addEventListener\('change', \(e\) => \{$/],
      ['M3', /^\s*this\.phoneQuery\?\.addEventListener\('change', /],
      ['M4', /^\s*this\.bandQuery\?\.addEventListener\('change', /],
      // 281차: 입력 방식(손가락 ↔ 마우스·키보드)이 바뀌면 조이스틱·걷기·측정 안내를 다시(앱이 사는 동안 하나 — 떼지 않음)
      ['M7', /^\s*this\.coarseQuery\?\.addEventListener\('change', \(\) => \{$/],
    ],
    // 285차: 구성 찾기 칸의 Enter(화면 자판 찾기)마다 손가락 기기인지 그때 읽는다(손가락이면 자판만 내림 — 듣기가 아니라 떼지 않음)
    // 561차: 견줄 SKP를 고르는 순간의 손가락 판정(M9 — app.ts chooseFile과 같은 까닭, 듣기가 아님)
    'app/infotab.ts': [['M9', /^\s*const input = h\('input', \{ type: 'file', hidden: true, .*matchMedia\('\(pointer: coarse\)'\)\.matches \? null : accept \}\);$/], ['M8', /^\s*if \(!composing\(e\) && typeof matchMedia === 'function' && matchMedia\('\(pointer: coarse\)'\)\.matches\) input\.blur\(\);$/]],
    'app/texlimits.ts': [
      ['M5', /^\s*out\.coarse = matchMedia\('\(pointer: coarse\)'\)\.matches;$/],
      ['M5', /^\s*out\.narrow = matchMedia\('\(max-width: 760px\)'\)\.matches;$/],
    ],
    'app/theme.ts': [['M6', /matchMedia\('\(prefers-color-scheme: dark\)'\)\.matches;$/]],
  },
};
const PATTERN = { global: GLOBAL, obs: OBS, media: MEDIA } as const;

/** 표 몫(줄 수): A 창·문서 듣기(글자 꼴)·M 미디어 질의 change·B 오래 사는 칸·C 셈 밖(새 칸) */
type Parts = Partial<Record<'A' | 'M' | 'B' | 'C', number>>;
/** 표 B·C(칸에 직접 다는 듣기 — addEventListener가 든 줄): 함수 몸통(from 글부터 to 글 앞까지, to가 없으면 파일 끝)마다 표 묶음과 몫 */
interface Slice {
  from: string;
  to: string | null;
  row: string;
  parts: Parts;
}
/** 파일마다 몸통 목록과 몸통 밖 줄(rest — 그 묶음과 몫) */
const ADD_SITES: Record<string, { slices: Slice[]; rest?: { row: string; parts: Parts } }> = {
  'app/app.ts': {
    slices: [
      // 323차: 제목 막대 맨 앞 건너뛰기 링크 click(앱 평생 하나 — WCAG 2.4.1, 본문 첫 칸으로 초점) 28 → 29
      { from: '  mount(): void {', to: '  private buildStart(): HTMLElement {', row: 'B1', parts: { B: 29 } },
      // 유입 ④-1: 처음 화면 「주소로 열기」 click(앱 평생 하나) 3 → 4
      { from: '  private buildStart(): HTMLElement {', to: '  private buildRecent(): HTMLElement {', row: 'B1', parts: { B: 4 } },
      { from: '  private buildRecent(): HTMLElement {', to: '  private async refreshRecent(): Promise<void> {', row: 'B1', parts: { B: 1 } },
      { from: '  private recentRow(', to: '  async openRecent(', row: 'C1', parts: { C: 2 } },
      // 293차: 앱 뿌리 dragstart(앱이 그린 그림은 끌지 않음 — 앱 평생 하나, B1). 376차: 창 online(A21) A 8 → 9
      { from: '  private bindWindow(): void {', to: '  chooseFile(): void {', row: 'A1~A7·A15·A21·M2~M4·M7·B1', parts: { A: 9, M: 4, B: 1 } },
      // 508차: 뷰 큐브 누름 듣기를 보기 바탕의 캡처 듣기에 합침 7 → 6
      { from: '  private watchCanvas(', to: '  private onPick(', row: 'B2', parts: { B: 6 } },
      { from: '  private renderMeasureLog(): void {', to: '  select(sel: Selection | null): void {', row: 'C1', parts: { C: 3 } },
      { from: '  private renderSceneTabs(): void {', to: '  stepPage(delta: 1 | -1): void {', row: 'C1', parts: { C: 3 } },
      { from: '  private bindResizer(): void {', to: '  savePng(): void {', row: 'B3', parts: { B: 7 } },
      { from: '  private openMenu(', to: '  private menuOff:', row: 'C1', parts: { C: 2 } },
      { from: '  private showNotice(', to: '  private noticeText(): void {', row: 'C1', parts: { C: 1 } },
    ],
    // 286차: 몸통 밖 — slideNext의 숨은 탭 기다림(A20)
    rest: { row: 'A20', parts: { A: 1 } },
  },
  'app/attrview.ts': { slices: [], rest: { row: 'C7', parts: { C: 1 } } },
  // 505차 속성 사전 「… n개 더 보기」 click — 506차에 정의 표·장면·경고와 함께 쓰는 more.ts로(칸을 다시 그리면 단추째 바뀜 — 전체 값 보기와 같음)
  'app/more.ts': { slices: [], rest: { row: 'C7', parts: { C: 1 } } },
  // 561차 견주기 탭: 다른 파일·CSV·끄기 단추 하나(도우미)·보일 것 체크 change·이전/다음·목록 줄 click(탭을 다시 그리면 칸째 바뀜)
  'app/compareview.ts': { slices: [], rest: { row: 'C11', parts: { C: 4 } } },
  // 563차 판 부품 탭: 단추 하나(도우미)·라디오와 체크 change·목록 줄 click(탭을 다시 그리면 칸째 바뀜)
  // 597차 +1: 철물의 조각을 다시 넣거나 빼는 단추 click(〃)
  'app/platesview.ts': { slices: [], rest: { row: 'C11', parts: { C: 8 } } },
  // 574차 옆면 재질과 엣지: 재질 체크 change(탭을 다시 그리면 칸째 바뀜)
  'app/edgeview.ts': { slices: [], rest: { row: 'C11', parts: { C: 4 } } },
  // 572차 앞 판의 부품과 견주기: 단추 하나(도우미)·목록 줄 click(탭을 다시 그리면 칸째 바뀜)
  'app/versusview.ts': { slices: [], rest: { row: 'C11', parts: { C: 2 } } },
  // 579차 각재 자르기: 칸 input·폼 submit·CSV click(탭을 다시 그리면 칸째 바뀜). 581차: 가진 토막의 접는 머리·지우기·더하기, 인쇄. 582차: 묶음마다 다른 원재 길이의 접는 머리
  // 598차 +1: 남은 각재로 잘랐다는 단추 click
  // 602차 +1: 굳은 원재의 빈 자리에도 앉히기 change
  'app/barview.ts': { slices: [], rest: { row: 'C11', parts: { C: 10 } } },
  // 598차 재료비 셈: 통화 change · 값의 칸 input, change, keydown · 기억한 값으로 · 비용 더하기, 지우기 · 아래 단추들 click(〃)
  'app/costview.ts': { slices: [], rest: { row: 'C11', parts: { C: 8 } } },
  // 599차 재단 의뢰표: 고르는 칸 change · 글 칸 input · 단추 click · 머리 글 change · 접는 머리 toggle · 서식 change · 볼 시트 change(〃)
  'app/orderview.ts': { slices: [], rest: { row: 'C11', parts: { C: 7 } } },
  // 600차 업체 견본: 칸마다의 넣을 것 change · 단추 click · 시트와 머리 줄 change · 두 줄 change(〃)
  'app/ordersample.ts': { slices: [], rest: { row: 'C11', parts: { C: 5 } } },
  // 600차 도면 한 벌: 고르는 칸 change · 글 칸 input · 단추 click · 넣을 장면 change · 축척 change · 목록 change(〃)
  'app/sheetsview.ts': { slices: [], rest: { row: 'C11', parts: { C: 6 } } },
  // 601차 작업장: 큰 단추 하나(도우미) · 번호 칸 input · 폼 submit · 상자 keydown · 배치도 click(상자와 함께 떼어짐), 탭의 단추 하나(도우미) · 남은 것만 change · 단계 change(〃), 창의 visibilitychange(A22)
  // 619차 +3: 단계 더하기의 submit · 「빼기」 click · 펴고 접기 toggle(〃)
  // 621차 +2: 다시 만든 기록의 단추(도우미)와 3D에서 고른 부품 다시 만들기 click
  'app/shopview.ts': { slices: [], rest: { row: 'A22·C11', parts: { A: 1, C: 13 } } },
  // 621차 다시 만들기: 단추(도우미) click, 날 · 짝까지 · 철물의 change와 수의 input(다시 그리면 칸째 바뀜)
  'app/remakeview.ts': { slices: [], rest: { row: 'C11', parts: { C: 5 } } },
  // 619차 QR을 읽는 자리의 단추 click(〃)
  'app/scan.ts': { slices: [], rest: { row: 'C11', parts: { C: 1 } } },
  // 604차 만들기 전 점검: 띠의 단추(도우미) · 찾은 줄 · 묶음의 단추(도우미) click, 경첩 쪽 · 값 · 볼 것 · 종이 change(〃. 띠는 끝내면 칸째 뗀다)
  // 618차 +3: 「가구의 폭 바꿔 보기」 click, 재질마다의 값 · 판마다의 무게 change(〃)
  // 619차 +3: 「판의 두께 바꿔 보기」 click, 판마다의 몰린 무게와 그 자리 change(〃)
  'app/checkview.ts': { slices: [], rest: { row: 'C11', parts: { C: 13 } } },
  // 606차 포장과 출고: 값의 칸(도우미) · 켜고 끄는 칸(도우미) · 싸는 법 change, 단추(도우미) click, 펴고 접는 묶음 toggle(그 칸과 함께 사라진다). 607차: 현장의 이름과 부품을 옮길 칸(도우미) change
  // 608차 설치도: 단추(도우미) click, 문의 크기(도우미) · 종이 · 무엇으로 볼지 change, 펴고 접는 묶음 toggle(그 칸과 함께 사라진다)
  'app/installview.ts': { slices: [], rest: { row: 'C11', parts: { C: 5 } } },
  // 609차 여러 현장: 단추(도우미) · 원판 값의 CSV click, 앉히는 법 · 종이 · 이름 · 벌 수 · 급함 · 같은 판인지 · 원판 값 change, 접는 머리 둘 toggle(탭을 다시 그리면 칸째 바뀜)
  // 616차 +1: 묶음을 고칠 현장 change
  'app/poolview.ts': { slices: [], rest: { row: 'C11', parts: { C: 12 } } },
  // 610차 가진 재료와 발주: 단추(도우미) click, 칸(도우미) · 몫 · 장부의 재료 · 받을 날 · 종이 · 값도 적기 · 들고난 까닭 · 갈래 · 남은 토막 change, 더하는 칸 input, 접는 묶음 toggle, 묶음의 pointerdown과 창의 pointerup · pointercancel(손을 떼면 둘 다 뗀다)
  // 611차 나란한 문짝의 무늬 잇기: 단추(도우미) click, 고르는 칸(도우미) · 문짝 사이 change, 더할 번호의 칸 keydown(다시 그리면 칸째 바뀜)
  'app/matchview.ts': { slices: [], rest: { row: 'C11', parts: { C: 4 } } },
  'app/press.ts': { slices: [], rest: { row: 'A25', parts: { A: 1 } } },
  'app/stockview.ts': { slices: [], rest: { row: 'A23·A24·C11', parts: { A: 2, C: 13 } } },
  'app/loadview.ts': { slices: [], rest: { row: 'C11', parts: { C: 7 } } },
  // 605차 견적서: 글과 값의 칸(도우미) input · change, 고르는 칸(도우미) · 넣을 가구 · 날짜 · 종이 · 달라진 것 change, 여러 줄 글 input · change, 단추(도우미) click(〃)
  // 620차 공정 시간과 납기: 단추(도우미) click, 수와 날짜의 칸(도우미) · 볼 날 · 하는 공정 · 날짜마다의 날 · 늘리기 · 시각 · 현장의 차례의 change, 걸린 시간의 submit, 접는 묶음(도우미) toggle(다시 그리면 칸째 바뀜)
  // 622차 +3: 끼울 공정의 이름 · 어디에 끼우나 · 체크(도우미)의 change
  'app/leadview.ts': { slices: [], rest: { row: 'C11', parts: { C: 14 } } },
  // 622차 칠하기: 단추(도우미) click, 체크와 수의 칸(도우미) · 가구 · 부품마다 고치기 · 도료의 이름의 change, 접는 묶음 toggle(다시 그리면 칸째 바뀜)
  'app/paintview.ts': { slices: [], rest: { row: 'C11', parts: { C: 7 } } },
  // 623차 문의 경첩과 쇼바: 단추(도우미) click, 수의 칸(도우미) · 쇼바의 이름 · 높이 · 체크 · 고른 쇼바의 change, 접는 묶음 toggle(다시 그리면 칸째 바뀜)
  'app/hingeview.ts': { slices: [], rest: { row: 'C11', parts: { C: 7 } } },
  // 624차 라우터 프로그램: 단추 · 값의 칸 · 고르는 칸 · 체크(도우미)와 접는 묶음(다시 그리면 칸째 바뀜)
  'app/routeview.ts': { slices: [], rest: { row: 'C11', parts: { C: 5 } } },
  // 625차 콘센트와 전선 구멍: 단추 · 고르는 칸 · 길이의 칸(도우미)과 체크. 서랍과 레일: 단추 · 수의 칸 · 고르는 칸(도우미) · 레일의 이름 · 체크와 접는 묶음(다시 그리면 칸째 바뀜)
  // 627차 상판을 나누고 잇기: 단추 · 고르기 · 칸(도우미)과 이 상판을 나눔, 접기, 그래도 나눌 판(다시 그리면 칸째 바뀜)
  'app/topview.ts': { slices: [], rest: { row: 'C11', parts: { C: 6 } } },
  'app/holeview.ts': { slices: [], rest: { row: 'C11', parts: { C: 4 } } },
  'app/railview.ts': { slices: [], rest: { row: 'C11', parts: { C: 6 } } },
  // 626차 가구마다 확인: 단추(도우미) click과 낱낱의 말을 넣을지의 change(다시 그리면 칸째 바뀜)
  'app/surveyview.ts': { slices: [], rest: { row: 'C11', parts: { C: 2 } } },
  // 620차 +1: 다 되는 날도 적기 change
  'app/quoteview.ts': { slices: [], rest: { row: 'C11', parts: { C: 11 } } },
  // 603차 조립 설명서: 단계의 단추(도우미) click · 가구와 종이 change · 묶음의 단추(도우미) click(탭이나 단계를 다시 그리면 칸째 바뀜)
  'app/stepview.ts': { slices: [], rest: { row: 'C11', parts: { C: 4 } } },
  // 586차 가공 합계: CSV click(탭을 다시 그리면 칸째 바뀜). 587차: 줄마다 click(강조 — 새로 만든 단추에 한 번)
  'app/worksview.ts': { slices: [], rest: { row: 'C11', parts: { C: 2 } } },
  // 578차 다시 자를 부품만 앉히기: 갈래 체크 change·단추 둘 click(탭을 다시 그리면 칸째 바뀜)
  // 595차 +2 이미 자른 개수의 칸 input과 접는 머리 toggle(〃), 남은 부품 고르기 change와 모두 고르기 click
  'app/recut.ts': { slices: [], rest: { row: 'C11', parts: { C: 5 } } },
  // 596차 +1 켠 것 되돌리기 click, 철물 목록: 고르기 change·줄·모두 고르기·CSV click·접는 머리 toggle(〃)
  'app/spares.ts': { slices: [], rest: { row: 'C11', parts: { C: 3 } } },
  // 597차 +4: 세는 층의 단추 · 고른 묶음 click, 소품과 통째로 빼기 change(〃)
  'app/goodsview.ts': { slices: [], rest: { row: 'C11', parts: { C: 11 } } },
  // 565차 재단 배치: 칸 input·체크 change·취소 click·저장 단추 click·폼 submit(탭을 다시 그리면 칸째 바뀜), 567차 「처음 값으로」 click
  // 602차 +2: 굳은 원판의 빈 자리에도 앉히기 change, 원판마다 굳히기 click. 611차 +1: 무늬 잇기의 접는 머리 toggle
  // 612차 +5: 켜는 차례의 톱의 한계 · 체크 · 먼저 켤 쪽 change, 접는 머리와 원판마다의 차례 toggle(다시 그리면 칸째 바뀜). 613차 +1: 굳은 원판의 남는 토막의 체크(도우미) change
  'app/nestview.ts': { slices: [], rest: { row: 'C11', parts: { C: 24 } } },
  // 613차 철물 구멍의 틀: 단추(도우미) · 본보기 · 결과의 줄 · 남은 구멍의 줄 click, 체크(도우미) · 고르는 칸(도우미) · 이름 · 표의 칸 change, 접는 묶음 셋 toggle(다시 그리면 칸째 바뀜)
  'app/setsview.ts': { slices: [], rest: { row: 'C11', parts: { C: 11 } } },
  // 614차 크기를 바꾼 가구: 단추(도우미) · 달라진 부품의 줄 click, 칸(도우미) · 고르는 칸(도우미) · 가구 고르기 · 겹쳐 보기 change, 접는 묶음(도우미) toggle(다시 그리면 칸째 바뀜). platesview.ts +1: 처음 모형으로 돌아가기 click
  // 615차 +1: 얹은 선반을 가까운 구멍에 맞추기 change
  // 631차 +1: 겹치거나 벌어진 가구를 누르면 3D에서 강조
  'app/resizeview.ts': { slices: [], rest: { row: 'C11', parts: { C: 9 } } },
  // 631차 벽에 다는 장의 고정: 단추 · 수의 칸 · 고르는 칸(도우미)과 이름, 각재의 자리, 체크 둘, 접는 묶음 둘(다시 그리면 칸째 바뀜)
  'app/hangview.ts': { slices: [], rest: { row: 'C11', parts: { C: 9 } } },
  // 632차 가구 속의 조명: 단추 · 수의 칸 · 고르는 칸 · 체크(도우미)와 이름, 접는 묶음(다시 그리면 칸째 바뀜)
  'app/lightview.ts': { slices: [], rest: { row: 'C11', parts: { C: 6 } } },
  // 633차 위에서 놓는 인덕션과 개수대: 단추 · 길이의 칸 · 고르는 칸(도우미)과 이름, 파내기, 접는 묶음(〃)
  'app/dropview.ts': { slices: [], rest: { row: 'C11', parts: { C: 6 } } },
  // 634차 이어진 장의 폭 나누기: 단추 · 길이의 칸 · 고르는 칸 · 체크(도우미), 접는 묶음, 달라진 부품의 줄(〃)
  'app/rowview.ts': { slices: [], rest: { row: 'C11', parts: { C: 6 } } },
  // 636차 앞판의 줄과 틈 맞추기: 단추 · 길이의 칸 · 고르는 칸 · 체크(도우미), 표의 번호 단추(〃)
  'app/frontview.ts': { slices: [], rest: { row: 'C11', parts: { C: 5 } } },
  // 638차 장 안의 선반 · 서랍 · 칸막이: 단추 · 길이의 칸 · 고르는 칸(도우미), 선반의 이름 단추(〃)
  // 639차: 서랍의 이름 단추, 통만 줄 구멍에 맞추는 체크 +2
  // 640차: 위쪽 구멍이 위 끝을 따라가는 체크 +1
  'app/insideview.ts': { slices: [], rest: { row: 'C11', parts: { C: 7 } } },
  // 637차 짠 문의 홈과 장부: 단추 · 길이의 칸 · 고르는 칸 · 체크(도우미), 표의 번호 단추(〃)
  'app/doorview.ts': { slices: [], rest: { row: 'C11', parts: { C: 5 } } },
  // 635차 SketchUp으로 되돌리기: 단추(도우미), 담을 것 고르기, 이름의 체크
  'app/backview.ts': { slices: [], rest: { row: 'C11', parts: { C: 4 } } },
  // 615차 마감 바꿔 보기: 단추(도우미) click, 칸 여섯과 고르는 칸(도우미)의 input · change, 접는 묶음(도우미) toggle. 제안서: 단추(도우미) click, 칸 다섯의 input · change(다시 그리면 칸째 바뀜)
  // 616차 +1: 넣은 그림이 덮는 폭과 높이 change
  'app/finishview.ts': { slices: [], rest: { row: 'C11', parts: { C: 11 } } },
  'app/proposalview.ts': { slices: [], rest: { row: 'C11', parts: { C: 8 } } },
  // 617차 우리 장으로 벽 채우기: 단추(도우미) click, 고르는 칸 · 길이 · 이름의 칸(도우미) · 보관할 가구 · 체크 · 나누는 법의 change, 접는 묶음(도우미) toggle
  // 618차 +1: 줄마다의 좌우 뒤집기 change(〃)
  'app/runview.ts': { slices: [], rest: { row: 'C11', parts: { C: 9 } } },
  // 616차 현장 벽에 맞추기: 단추(도우미) click, 고르는 칸과 길이의 칸(도우미) · 이름 · 체크의 change, 접는 묶음(도우미) toggle
  // 630차 +1: 가구의 묶음에 든 상판의 change
  'app/fitview.ts': { slices: [], rest: { row: 'C11', parts: { C: 7 } } },
  // 630차 가전이 들어갈 자리: 단추 · 수의 칸 · 고르는 칸(도우미)과 이름, 접는 묶음 둘(다시 그리면 칸째 바뀜)
  'app/nicheview.ts': { slices: [], rest: { row: 'C11', parts: { C: 6 } } },
  // 571차 맞닿는 판과 구멍 맞춤: 목록 줄 click·CSV click, 이름표 인쇄: 칸 input·종이 change·폼 submit(탭을 다시 그리면 칸째 바뀜)
  'app/joinview.ts': { slices: [], rest: { row: 'C11', parts: { C: 2 } } },
  // 593차 +2 가구 넣기·찍는 차례 change
  // 619차 +1: 「QR 넣기」 change(〃)
  'app/labelview.ts': { slices: [], rest: { row: 'C11', parts: { C: 6 } } },
  // 588차 가공 도면 인쇄: 번호 칸 input·종이와 기준 change·체크 change·폼 submit(탭을 다시 그리면 칸째 바뀜)
  'app/drawview.ts': { slices: [], rest: { row: 'C11', parts: { C: 4 } } },
  // 589차 조립 그림: 번호 보이기 change·막대 input과 change·종이 change·인쇄 click(탭을 다시 그리면 칸째 바뀜)
  // 590차 +1 몇째까지 change. 치수 도면: 종이·앞으로 볼 쪽·가려진 선·바로 놓기 change·단추 click(〃)
  'app/apartview.ts': { slices: [], rest: { row: 'C11', parts: { C: 7 } } },
  'app/sizeview.ts': { slices: [], rest: { row: 'C11', parts: { C: 6 } } },
  // 592차 가구 나누기: 번호 change·줄·안을 나누기·처음 나눈 대로 click(〃). 치수 도면과 조립 그림의 가구 고르기 change 하나씩, 작업 묶음의 나눠 넣기·가구 번호 둘
  'app/furnview.ts': { slices: [], rest: { row: 'C11', parts: { C: 4 } } },
  // 593차 이 파일에서 고친 것: 단추 하나(도우미) click(내용을 다시 그리면 단추째 바뀜)
  'app/keepview.ts': { slices: [], rest: { row: 'C11', parts: { C: 1 } } },
  // 591차 작업 묶음: 넣을 것·가공이 있는 부품만·종이·재는 기준 change·인쇄(만드는 동안은 취소) click(〃)
  'app/packview.ts': { slices: [], rest: { row: 'C11', parts: { C: 7 } } },
  // 561차 그림 저장 창의 「인쇄 크기」: 축척·종이 change, 직접 넣기 input, 「들어가는 축척으로」 click(창을 닫으면 상자째 떼어짐)
  'app/printscale.ts': { slices: [], rest: { row: 'C2', parts: { C: 4 } } },
  'app/exporter.ts': {
    slices: [
      { from: 'export function printImage(', to: 'export class ExportDialog {', row: 'A14·C2', parts: { A: 1, C: 1 } },
      { from: '  open(): void {', to: null, row: 'C2', parts: { C: 5 } },
    ],
  },
  // 559차: 3D 파일 저장 창(열 때마다 새 상자 — 라디오·체크 change·단추·닫기 click·상자 keydown, 닫으면 상자째 떼어짐)
  // 560차: 단면으로 자른 모양 체크 change 5 → 6. 563차: 원처럼 그려진 다각형 체크 change 6 → 7
  'app/exportmesh.ts': { slices: [], rest: { row: 'C2', parts: { C: 7 } } },
  'app/flash.ts': { slices: [{ from: '  constructor(el: HTMLElement) {', to: '  show(text: string', row: 'B4·A10·A18', parts: { B: 2, A: 2 } }] },
  // 유입 ④-1: 정보 탭 파일 절 「링크 복사」 click(탭을 다시 그리면 단추째 바뀜) 22 → 23. 유입 ④-2: 「공유용 HTML로 저장」 click 23 → 24
  // 559차: 「3D 파일 저장…」 click 25 → 26
  // 561차: 「앞 판과 견주기…」 click, 고르는 칸의 change·cancel(고르면 뗌) 26 → 29
  // 563차: 「판 부품 목록…」 click 29 → 30
  // 600차 +1: 「도면 한 벌…」 단추
  'app/infotab.ts': { slices: [], rest: { row: 'C3', parts: { C: 31 } } },
  'app/joystick.ts': { slices: [], rest: { row: 'B5·A19', parts: { B: 5, A: 1 } } },
  'app/kbd.ts': { slices: [{ from: 'export function closeOutside(', to: 'export function setRange(', row: 'A11·A12', parts: { A: 2 } }] },
  'app/measure.ts': {
    slices: [
      { from: '    private readonly viewer: MeasureViewer,', to: '  get active(): boolean {', row: 'B8·A17', parts: { B: 1, A: 1 } },
      { from: '  mountLockMenu(', to: '  get lockMenuOpen(): boolean {', row: 'B9', parts: { B: 3 } },
      // 285차: 측정값 칸이 화면 자판을 따라 올라가게 보이는 화면(visualViewport resize·scroll)과 칸 focusin을 한 줄 고리로(측정 도구가 사는 동안 — off 목록이 뗌)
      { from: '  mountUndo(host: HTMLElement): void {', to: '  private reveal(): void {', row: 'B9', parts: { B: 2 } },
      { from: '  mountGuideDelete(host: HTMLElement): void {', to: '  mountToolbarSelectAll(gap: HTMLElement): void {', row: 'B9', parts: { B: 3 } },
      { from: '  mountToolbarSelectAll(gap: HTMLElement): void {', to: '  fitToolbarSelectAll(): void {', row: 'B9', parts: { B: 1 } },
      { from: 'function capture<', to: null, row: 'B8', parts: { B: 1 } },
    ],
  },
  // 559차: 재질 탭 「CSV 받기」 click 15 → 16
  'app/panel.ts': { slices: [{ from: '  constructor(private readonly host: PanelHost) {', to: '  show(d: SkpDoc | null): void {', row: 'B7', parts: { B: 2 } }], rest: { row: 'C4', parts: { C: 16 } } },
  'app/picklist.ts': {
    slices: [
      { from: '  constructor(', to: '  get enabled(): boolean {', row: 'B10', parts: { B: 7 } },
      { from: '  private show(items', to: '  private previewItem(', row: 'A13·C5', parts: { A: 1, C: 5 } },
    ],
  },
  // 유입 ④-1: 파일 주소 창(열 때마다 새 상자 — 상자 keydown, 단추·form·칸 — 닫으면 상자째 떼어짐, C10)
  'app/openurl.ts': { slices: [], rest: { row: 'C10', parts: { C: 6 } } },
  'app/shortcuts.ts': { slices: [], rest: { row: 'C6', parts: { C: 4 } } },
  'app/vcb.ts': { slices: [], rest: { row: 'B6', parts: { B: 7 } } },
  'inflatepipe.ts': { slices: [], rest: { row: 'C8', parts: { C: 5 } } },
  // 560차: 변환 쪽 형식 칸들의 change 한 줄 — 「모서리 선 넣기」를 GLB에서만 보임(쪽이 사는 동안, 쪽 틀의 칸)
  'convert/page.ts': { slices: [], rest: { row: 'B10', parts: { B: 1 } } },
  // SKP STL 변환 쪽(앱 밖 도구 쪽 skp-stl-converter/): 쪽 틀의 칸·문서 끌어 놓기 듣기를 다는 도우미 한 줄(쪽이 사는 동안 — dispose가 떼는 함수 목록으로 모두 뗌, B10),
  // 결과 줄마다 새로 만드는 내려받기 단추 click(줄을 다시 그리면 단추째 바뀜, C9)
  'convert/tool.ts': {
    slices: [{ from: '  const on = <K extends keyof HTMLElementEventMap>(', to: '  for (const el of spec.inputs) on(el,', row: 'B10', parts: { B: 1 } }],
    rest: { row: 'C9', parts: { C: 1 } },
  },
};
const sum = (p: Parts | undefined): number => Object.values(p ?? {}).reduce((a, b) => a + b, 0);

const SRC = resolve(__dirname, '../../src');
/** 주석을 뺀 소스 글(줄 차례는 그대로 — keytrap249·pointercancel248 꼴) */
const code = decomment;
const ADD = /addEventListener\(/;
const lineCount = (s: string, re: RegExp): number => s.split('\n').filter((l) => re.test(l)).length;

describe('254차 감사 표 — 듣기·관찰자 다는 자리(소스 글)', () => {
  it('src의 창·문서 듣기·matchMedia·관찰자 자리가 모두 표 A에 들고, 칸에 다는 듣기는 함수 몸통마다 줄 수가 표 B·C와 같다 — 새 자리는 표에 더해야 통과, 시간 고리·끊기 신호는 없다', () => {
    const files = (readdirSync(SRC, { recursive: true }) as string[]).filter((f) => f.endsWith('.ts')).map((f) => f.split(sep).join('/'));
    expect(files.length).toBeGreaterThan(40);
    const src = Object.fromEntries(files.map((f) => [f, code(readFileSync(resolve(SRC, f), 'utf8'))]));
    // 표 A: 무리마다 파일·줄이 표와 같고 차례대로 그 줄
    for (const g of ['global', 'obs', 'media'] as const) {
      const found: Record<string, string[]> = {};
      for (const f of files) {
        const lines = src[f]!.split('\n').filter((l) => PATTERN[g].test(l));
        if (lines.length) found[f] = lines;
      }
      expect(Object.fromEntries(Object.entries(found).map(([f, l]) => [f, l.length])), g).toEqual(Object.fromEntries(Object.entries(LINES[g]).map(([f, rows]) => [f, rows.length])));
      for (const [f, rows] of Object.entries(LINES[g])) rows.forEach(([row, re], i) => expect(found[f]?.[i], `표 ${row} — ${f}`).toMatch(re));
    }
    // 273차: 끊기 신호는 주소 파일 받기 하나(app.ts openUrl — fetch의 signal, 듣기를 떼는 신호가 아니다: 필드·만들기·fetch 세 줄). 시간 고리는 없다
    expect(Object.fromEntries(files.filter((f) => NONE.test(src[f]!)).map((f) => [f, lineCount(src[f]!, NONE)]))).toEqual({ 'app/app.ts': 3 });
    // 표 B·C: addEventListener 줄 — 파일마다 몸통 줄 수의 합 + 몸통 밖(rest) = 파일 줄 수, 표에 없는 파일은 0
    const counted: Record<string, number> = {};
    for (const f of files) {
      const n = lineCount(src[f]!, ADD);
      if (n) counted[f] = n;
    }
    expect(counted).toEqual(Object.fromEntries(Object.entries(ADD_SITES).map(([f, s]) => [f, s.slices.reduce((a, x) => a + sum(x.parts), 0) + sum(s.rest?.parts)])));
    for (const [f, s] of Object.entries(ADD_SITES)) {
      const text = src[f]!;
      let inSlices = 0;
      for (const x of s.slices) {
        expect(text.split(x.from).length - 1, `${f}: ${x.from}`).toBe(1);
        const at = text.indexOf(x.from);
        const end = x.to === null ? text.length : text.indexOf(x.to, at + x.from.length);
        expect(end, `${f}: ${x.to}`).toBeGreaterThan(at);
        const n = lineCount(text.slice(at, end), ADD);
        expect(n, `표 ${x.row} — ${f} ${x.from.trim()}`).toBe(sum(x.parts));
        inSlices += n;
      }
      expect(lineCount(text, ADD) - inSlices, `${f} 몸통 밖`).toBe(sum(s.rest?.parts));
    }
    // 셈(progress.md): 창·문서 듣기 다는 줄 21(A1~A21 — A15는 270차, A16은 277차, A17은 283차, A18~A20은 286차 탭 숨김, A21은 376차 연결 돌아옴)·떼는 줄 5(A11·A12·A13·A14·A17 — 측정 도구 A8·A16·A9는 off 목록의 도우미 줄이 뗌, A20은 once), matchMedia 줄 9(M1~M8 — M7은 281차, M8은 285차), 관찰자 만들기 4·끊기 4줄.
    // addEventListener 줄 173 = 창 글자 꼴 18(A — window 14·document 2·ownerDocument 2) + change 4(M) + 오래 사는 칸 82(B) + 셈 밖 69(C) — 283차: 측정 도구 휠이 캔버스(B8)에서 창(A17)으로, 285차: 측정값 칸 화면 자판 따라가기(B9), 286차: 탭 숨김 셋(A18~A20), 293차: 앱 뿌리 dragstart(B1), 323차: 건너뛰기 링크 click(B1), 376차: 창 online(A21)
    const rowsOf = (g: 'global' | 'obs' | 'media'): string[] => Object.values(LINES[g]).flatMap((r) => r.map(([row]) => row));
    expect(rowsOf('global').filter((r) => !r.includes('뗌')).sort()).toEqual(['A1', 'A10', 'A11', 'A12', 'A13', 'A14', 'A15', 'A16', 'A17', 'A18', 'A19', 'A2', 'A20', 'A21', 'A22', 'A23', 'A24', 'A25', 'A3', 'A4', 'A5', 'A6', 'A7', 'A8', 'A9']);
    expect(rowsOf('global').filter((r) => r.includes('뗌')).sort()).toEqual(['A11 뗌', 'A12 뗌', 'A13 뗌', 'A14 뗌', 'A17 뗌', 'A22 뗌', 'A23 뗌', 'A24 뗌']);
    expect(rowsOf('media')).toHaveLength(10);
    expect([rowsOf('obs').filter((r) => !r.includes('뗌')).length, rowsOf('obs').filter((r) => r.includes('뗌')).length]).toEqual([5, 7]);
    const parts = Object.values(ADD_SITES).flatMap((s) => [...s.slices.map((x) => x.parts), ...(s.rest ? [s.rest.parts] : [])]);
    const by = (k: keyof Parts): number => parts.reduce((a, p) => a + (p[k] ?? 0), 0);
    // SKP STL 변환 쪽: 오래 사는 칸 +1(B10)·셈 밖 +1(C9) — 173 → 175
    // 유입 ④-1 파일 주소로 열기: 오래 사는 칸 +1(B1 처음 화면 단추)·셈 밖 +7(C3 링크 복사 1·C10 파일 주소 창 6) — 175 → 183.
    // 유입 ④-2 공유용 HTML: 셈 밖 +1(C3 정보 탭 단추) — 184
    // 508차 뷰 큐브 누름 듣기를 보기 바탕 것에 합침: 오래 사는 칸 −1(B2)
    // 558차 컴포넌트 목록 CSV: 셈 밖 +1(C3 구성 탭 단추)
    // 559차 3D 파일 저장: 셈 밖 +7(C2 창 5·C3 정보 탭 단추 1·C4 재질 탭 단추 1)
    // 560차 단면으로 자른 모양·변환 쪽의 모서리 선: 셈 밖 +1(C2 창의 체크)·오래 사는 칸 +1(B10 변환 쪽 형식 칸)
    // 561차 앞 판과 견주기·축척이 있는 인쇄: 셈 밖 +11(C11 견주기 탭 4·C2 인쇄 크기 4·C3 정보 탭 3)
    // 563차 판 부품 목록: 셈 밖 +5(C11 판 부품 탭 3·C2 저장 창 1·C3 정보 탭 1)
    // 565차 재단 배치: 셈 밖 +5(C11)
    // 566차 묶음마다 다른 원판: 셈 밖 +2(C11 — 접는 머리·돌리기 고르기)
    // 567차 재단 배치의 「처음 값으로」: 셈 밖 +1(C11)
    // 568차 부품마다 90° 돌리기: 셈 밖 +2(C11 — 접는 머리·고르기)
    // 569차 남은 토막부터 쓰기: 셈 밖 +3(C11 — 접는 머리·지우기·더하기)
    // 571차 맞닿는 판의 줄과 이름표 인쇄: 셈 밖 +5(C11)
    // 572차 앞 판의 부품과 견주기: 셈 밖 +2(C11)
    // 575차 엣지 테이프의 두께 칸: 셈 밖 +1(C11)
    // 578차 다시 자를 부품만 앉히기: 셈 밖 +3(C11)
    // 579차 각재 자르기: 셈 밖 +3(C11)
    // 581차 각재 자르기의 가진 토막과 인쇄: 셈 밖 +4(C11)
    // 582차 묶음마다 다른 원재 길이: 셈 밖 +1(C11)
    // 583차 「그 변 모두」 고르기와 모두 고르기: 셈 밖 +2(C11)
    // 586차 가공 합계: 셈 밖 +1(C11), 587차 그 줄 누르기: 셈 밖 +1(C11)
    // 588차 가공 도면 인쇄: 셈 밖 +4(C11)
    // 589차 조립 그림: 셈 밖 +5(C11)
    // 590차 조립 그림의 몇째와 치수 도면: 셈 밖 +6(C11)
    // 591차 작업 묶음: 셈 밖 +5(C11)
    // 592차 가구 나누기와 가구 고르기: 셈 밖 +8(C11)
    // 603차 조립 설명서: 셈 밖 +4(C11)
    // 604차 만들기 전 점검: 셈 밖 +7(C11). 605차 견적서: +10. 606차 포장과 출고: +5. 607차 현장의 이름과 부품 옮기기: +2. 608차 설치도: +5. 609차 여러 현장: +11. 610차 가진 재료와 발주: +13과 창 +2(A23·A24). 611차 무늬 잇기: +5. 612차 켜는 차례: +5. 613차 철물 구멍의 틀: +11과 남는 토막 +1. 614차 크기를 바꾼 가구: +8. 615차 마감 바꿔 보기와 제안서, 얹은 선반: +19. 616차 현장 벽에 맞추기: +6과 모은 현장의 묶음 +1, 재질의 그림 +1. 617차 우리 장으로 벽 채우기: +8. 618차 처짐과 넘어짐, 좌우 뒤집기: +4. 619차 이름표의 QR과 단계 더하기, 몰린 무게: +8
    // 622차 칠하기와 사이에 끼울 공정: 셈 밖 +10(C11) · 623차 문의 경첩과 쇼바: +7(C11) · 624차 라우터 프로그램: +7(C11 — 조각을 받지 못했을 때의 단추와 접기까지) · 625차 구멍과 서랍: +10(C11) · 626차 가구마다 확인: +2(C11) · 627차 상판을 나누고 잇기: +6, 나무 조각: +2(C11) · 628차 함께 고치는 것: +2(C11) · 630차 가전이 들어갈 자리: +6, 묶음에 든 상판: +1(C11) · 631차 벽에 다는 장의 고정: +9, 겹치거나 벌어진 가구: +1(C11) · 632차 가구 속의 조명: +6(C11) · 633차 위에서 놓는 인덕션과 개수대: +6(C11) · 634차 이어진 장의 폭 나누기: +6(C11)
    // 635차 SketchUp으로 되돌리기: +3, 그 단추 +1(C11)
    // 636차 앞판의 줄과 틈 맞추기: +5(C11)
    // 640차 통의 높이: +1(C11)
    // 639차 쌓인 서랍: +2(C11)
    // 638차 장 안의 선반 · 서랍 · 칸막이: +4, 무늬 그림도 담는 체크 +1(C11)
    // 637차 짠 문의 홈과 장부: +5(C11)
    // 620차 공정 시간과 납기: 셈 밖 +11, 견적서의 다 되는 날 +1(C11)
    // 593차 이름표의 가구와 이 파일에서 고친 것: 셈 밖 +3(C11)
    // 595차 이미 자른 개수와 남은 부품: 셈 밖 +4(C11)
    expect([by('A'), by('M'), by('B'), by('C'), Object.values(counted).reduce((a, b) => a + b, 0)]).toEqual([22, 4, 84, 482, 592]);
    // 셈이 비지 않는 대조: 꼴들이 잡을 것은 잡고 다른 낱말은 잡지 않는다
    for (const s of ['document.addEventListener("x", f)', 'el.ownerDocument.removeEventListener(`x`, f)', "on<KeyboardEvent>(window, 'k', f)", 'self.addEventListener(t, f)']) expect(GLOBAL.test(s), s).toBe(true);
    expect(GLOBAL.test("cv.addEventListener('pointerdown', f)") || GLOBAL.test('this.windowEl.addEventListener(t, f)')).toBe(false);
    expect(OBS.test('const o = new IntersectionObserver(f)') && OBS.test('ro.disconnect()') && !OBS.test('port.disconnected')).toBe(true);
    expect(MEDIA.test("mq.addListener(f)") && MEDIA.test("this.bandQuery?.removeEventListener('change', f)") && !MEDIA.test("cb.addEventListener('change', f)")).toBe(true);
    expect(NONE.test('const t = setInterval(f, 9)') && NONE.test('fetch(u, { signal: c.signal })') && !NONE.test('const signals = 1;')).toBe(true);
    expect(code('// window.addEventListener(\nconst a = 1;')).not.toMatch(GLOBAL);
  });
});
