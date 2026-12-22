// @vitest-environment jsdom
/**
 * 322차: 저절로 움직이거나 바뀌는 내용 감사(WCAG 2.2.2 일시 정지·멈춤·숨김, 2.3.1 세 번 번쩍임 — NC 308차와 같은 주제).
 * 주의력·읽기·전정 장애 사용자에게 저절로 움직이는 것은 다른 내용을 읽지 못하게 하고, 화면 낭독기는 저절로 바뀌는 글을 거듭 읽는다.
 * (가) 문서를 열고 시간을 흘려도 저절로 시작하는 움직임 0(장면 재생·카메라 날기·그림 틀 고리) — 장면 재생은 사용자가 ▶로 켜고(이름 「장면 재생」·눌림 — 316차)
 *     키(Esc·Space)·3D 누름·휠로 멈춘다,
 * (나) 장면 재생 중 화면 낭독기가 읽을 알림 0 — 패널 아래 띠(버튼 줄이 든 알림 칸 — 251차가 늘 새로 넣음)를 장면마다 다시 넣어 버튼 이름을 장면마다 읽었다(고침:
 *     재생 동안 그 칸의 알림을 끄고 멈추면 켬). 패널을 닫은 고른 것 카드는 같은 글이라 0, 멈춘 뒤 바뀐 글은 그대로 읽힘,
 * (다) 깜박임 0 — styles.css @keyframes·animation은 여는 중 모름 꼴 막대 하나(504차 — 불러오는 동안만, WCAG 2.2.2 Note 4 essential), 전환은 상태가 바뀔 때만 0.2초 밑, src/app setInterval 0,
 * (라) 번쩍임 — 전환·지연 0인 장면(모형 「장면 전환 사용」 끔 + 지연 0)은 0 ms마다 장면(배경·그림 꼴·카메라)을 바꿔 1초에 셋을 훨씬 넘을 수 있었다(고침: 장면 하나 보이는 시간 하한) —
 *     실제 앱에서 그런 모형을 3초 재생해 1초 창마다 장면 바꿈 ≤ 3, 재생은 이어짐,
 * (마) 긴 전환(539차 — 전에는 카메라를 4초에서 잘라 옮김): 파일의 전환 시간 동안 옮기고, 재생을 멈추면(■·휠) 카메라도 그 자리에서 멈추며, 스스로 끝난 재생은 마지막 장면 자리까지 간다.
 * (바) 이어 재생(540차 — 전에는 다음 장면으로 건너뜀): 장면으로 옮기는 중에 멈췄거나 장면을 고르고 곧바로 ▶를 누르면 그 장면부터, 다 옮긴 뒤 멈췄으면 전처럼 다음 장면부터 재생한다.
 * (사) 2점 투시(541차): 2점 투시 장면으로 옮기다 멈추면 아직 기운 카메라라 「2점 투시」 눌림이 아니고(전에는 눌림), 그때 누르면 보던 높이 그대로 2점 투시가 되며,
 *     떠나다 멈추거나 이전 보기로 돌아오거나 2점 투시로 저장한 파일을 열어도 돌리면 렌즈 이동이 남지 않는다,
 * 셈 꼴(알림): liveregion291 꼴 — 칸이 앞 걸음에 트리에 있었고 지금 켜져 있으며(aria-live off 아님) 그 안 마디가 바뀌면 알림, 글과 함께 새로 든 칸은 alert만.
 * 판정 표: .runtime/r322/progress.md. 실제 앱(가짜 WebGL2·가짜 그림 틀 — motion309·hiddentab286 꼴). 파일 끝에 시계·가짜를 되돌린다(공용 규칙 18·19번).
 */
import { readFileSync, readdirSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { FakeGL, fake2d } from '../fakegl/fakegl';
import { skpToScene } from '../../src/index';
import { createDoc, type Selection, type SkpDoc } from '../../src/app/doc';
import { SAMPLE_NAME, sampleSkpBytes } from '../../src/app/sample';
import { SkpViewerApp } from '../../src/app/app';
import { slideDurationMs } from '../../src/app/pages';

const ROOT = resolve(__dirname, '../..');
const APP_DIR = join(ROOT, 'src/app');

/** 어긴 것 목록(시험이 어긴 것 전체를 메시지로 낸다) */
function checker(): { see(what: string, ok: boolean): void; bad: string[] } {
  const bad: string[] = [];
  return { bad, see: (what, ok) => void (ok || bad.push(what)) };
}

/** 1초 창(앞 끝 포함·뒤 끝 뺌)마다 든 때의 가장 큰 수 */
function perSecond(times: readonly number[]): number {
  let most = 0;
  for (const t of times) most = Math.max(most, times.filter((u) => u >= t && u < t + 1000).length);
  return most;
}

// ───────────────────────── 소스 글: 깜박임·번쩍임 ─────────────────────────

describe('322차 소스 글 — 깜박임 0, 장면 바꿈 간격 하한 (다)(라)', () => {
  it('(다) styles.css에 @keyframes·움직이는 animation은 여는 중 모름 꼴 막대(bar-slide) 하나, 전환은 0.2초 밑(상태가 바뀔 때 한 번), src/app에 setInterval·Web Animations 0', () => {
    const c = checker();
    const css = readFileSync(join(APP_DIR, 'styles.css'), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
    const frames = [...css.matchAll(/@keyframes\s+([\w-]+)/g)].map((m) => m[1]);
    c.see(`@keyframes ${frames.join(', ')}(스스로 되풀이할 수 있는 움직임 — bar-slide 하나만)`, frames.join() === 'bar-slide');
    for (const m of css.matchAll(/(?:^|[;{\s])animation(?:-[\w-]+)?\s*:\s*([^;}]+)/g)) c.see(`animation: ${m[1]!.trim()}(none·bar-slide만)`, /^(none|bar-slide)\b/.test(m[1]!.trim()));
    const trans = [...css.matchAll(/(?:^|[;{\s])transition\s*:\s*([^;}]+)/g)].map((m) => m[1]!.trim());
    c.see(`시험 틀: 전환 ${trans.length}(다섯 넘게 — 파서)`, trans.length >= 5);
    for (const v of trans) for (const s of v.matchAll(/(\d*\.?\d+)(m?s)\b/g)) c.see(`transition: ${v} — ${s[0]}(0.2초 밑)`, Number(s[1]) / (s[2] === 'ms' ? 1000 : 1) < 0.2);
    const ts = readdirSync(APP_DIR).filter((f) => f.endsWith('.ts'));
    for (const f of ts)
      readFileSync(join(APP_DIR, f), 'utf8')
        .split('\n')
        .forEach((l, i) => {
          if (/^\s*(\/\/|\*|\/\*)/.test(l)) return;
          if (/\bsetInterval\(|\.animate\(|\bblink\b/.test(l)) c.see(`${f}:${i + 1} ${l.trim().slice(0, 100)}(되풀이 시계·움직임)`, false);
        });
    expect(c.bad, `어긴 것 ${c.bad.length}`).toEqual([]);
  });

  it('(라) 장면 하나 보이는 시간: 전환·지연 0이어도 1초에 셋 넘게 바꾸지 않는다(하한) — 보통 값은 그대로(전환 + 지연 — 539차부터 긴 전환도)', () => {
    const c = checker();
    for (const [delay, t] of [
      [0, 0],
      [0, 0.1],
      [0.05, 0],
      [0.2, 0.1],
    ] as const) {
      const ms = slideDurationMs({ delay }, t);
      c.see(`지연 ${delay}초·전환 ${t}초 → ${ms} ms(1초에 ${(1000 / Math.max(ms, 1)).toFixed(1)}번 — 셋 밑이어야)`, ms > 1000 / 3);
    }
    c.see('지연 3·전환 2 → 5000', slideDurationMs({ delay: 3 }, 2) === 5000);
    c.see('지연 없음(1초)·전환 10 → 11000(539차 — 전에는 4초에서 잘라 5000)', slideDurationMs({}, 10) === 11_000);
    c.see('지연 1·전환 1 → 2000(예제 모형)', slideDurationMs({ delay: 1 }, 1) === 2000);
    expect(c.bad, `어긴 것 ${c.bad.length}`).toEqual([]);
  });
});

// ───────────────────────── 실제 앱 틀 ─────────────────────────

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
/** 걸린 그림 틀을 다 돌린다(열 번까지 — 시계 기다림 아님). 돌린 뒤 남은 틀 수 */
function drain(): number {
  for (let i = 0; i < 10 && frames.size; i++) frame();
  return frames.size;
}
/** 가짜 시계(그림 틀은 손으로 — 위 frame) */
const fake = (): void => void vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'Date', 'performance'] });
/** DOM이 매크로 작업 네 차례 잇달아 조용할 때까지, 마감 5초(공용 규칙 13번 — 진짜 시계에서만) */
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
async function until(ok: () => boolean, what: string): Promise<void> {
  await vi.waitFor(
    () => {
      frame();
      if (!ok()) throw new Error(what);
    },
    { timeout: 5_000, interval: 5 },
  );
}

// 알림 셈(liveregion291 꼴)
const REGION = '[aria-live], [role="status"], [role="alert"], [role="log"]';
/** 트리에 있나: 자신·조상에 숨김(hidden)·aria-hidden·display none이 없다 */
function inTree(el: Element): boolean {
  if (!el.isConnected) return false;
  for (let e: Element | null = el; e; e = e.parentElement) if (e.hasAttribute('hidden') || e.getAttribute('aria-hidden') === 'true' || (e as HTMLElement).style?.display === 'none') return false;
  return true;
}
const textOf = (el: Element): string => (el.textContent ?? '').replace(/\s+/g, ' ').trim();
const observers: MutationObserver[] = [];
/** 앱 뿌리의 읽힐 알림: step()은 앞 걸음 뒤 바뀐 칸 가운데 읽힐 것(칸·글) */
function listen(root: Element): () => string[] {
  const was = new WeakMap<Element, boolean>();
  const mark = (): void => {
    for (const r of root.querySelectorAll(REGION)) was.set(r, inTree(r));
  };
  const obs = new MutationObserver(() => {});
  obs.observe(root, { subtree: true, childList: true, characterData: true });
  observers.push(obs);
  mark();
  return () => {
    const changed = new Set<Element>();
    const fresh = new Set<Element>();
    for (const r of obs.takeRecords()) {
      const t = r.target instanceof Element ? r.target : r.target.parentElement;
      const cell = t?.closest(REGION);
      if (cell) changed.add(cell);
      for (const n of r.addedNodes) if (n instanceof Element) for (const x of [n, ...n.querySelectorAll(REGION)]) if (x.matches(REGION)) fresh.add(x);
    }
    const out: string[] = [];
    for (const c of changed)
      if (was.get(c) && !fresh.has(c) && inTree(c) && c.getAttribute('aria-live') !== 'off' && textOf(c)) out.push(`${c.localName}.${[...c.classList].join('.')} 「${textOf(c).slice(0, 40)}」`);
    for (const c of root.querySelectorAll('[role="alert"]')) if (inTree(c) && (!was.get(c) || fresh.has(c)) && textOf(c)) out.push(`alert 「${textOf(c).slice(0, 40)}」`);
    mark();
    return out;
  };
}

interface Cam {
  target: number[];
  yaw: number;
  pitch: number;
  distance: number;
  shiftY?: number;
}
interface Inner {
  doc: SkpDoc | null;
  viewer: { canvas: HTMLCanvasElement; getCamera(): Cam; setCamera(c: Cam): void; flyTo(...a: unknown[]): Promise<boolean>; dispose(): void } | null;
  measureTool: { dispose(): void } | null;
  panel: { el: HTMLElement };
  sliding: boolean;
  flying: boolean;
  els: { sceneTabs: HTMLElement };
  ensureViewer(): Promise<boolean>;
  setDoc(d: SkpDoc): Promise<void>;
  setPanelOpen(on: boolean): void;
  select(sel: Selection | null): void;
  applyPage(index: number, fromSlideshow?: boolean): number;
  startSlideshow(): void;
  stopSlideshow(): void;
  openCamBar(): void;
  viewBack(): void;
  snapshot(): { twoPoint: boolean };
}

const SAMPLE = sampleSkpBytes(undefined, (s) => s);
/** 예제 모형(장면 넷 — 전환 1초·지연 1초). times를 주면 장면마다 그 전환·지연(0·0은 모형 「장면 전환 사용」 끔 + 지연 0과 같은 꼴), loop가 거짓이면 한 바퀴 재생 */
function sampleDoc(times?: { transition: number; delay: number }, loop = true): SkpDoc {
  const scene = skpToScene(SAMPLE, { name: SAMPLE_NAME, outline: true });
  const m = scene.meta as unknown as { pages: Record<string, unknown>[]; animation?: Record<string, unknown> };
  if (times) m.pages = m.pages.map((p) => ({ ...p, ...times }));
  if (!loop) m.animation = { ...m.animation, loop: false };
  return createDoc(SAMPLE_NAME, SAMPLE.length, { scene, ms: 12 });
}
const camKey = (c: Cam): string => JSON.stringify([...c.target, c.yaw, c.pitch, c.distance].map((n) => Number(n.toFixed(6))));
const ptr = (type: string, buttons = 0): MouseEvent =>
  Object.assign(new MouseEvent(type, { bubbles: true, cancelable: true, button: 0, buttons, clientX: 300, clientY: 300 }), { pointerType: 'mouse', pointerId: 1, isPrimary: true });

const undo: (() => void)[] = [];
const uncaught: unknown[] = [];
const onError = (e: Event): void => void uncaught.push((e as ErrorEvent).error ?? (e as PromiseRejectionEvent).reason ?? e);
const spies: { mock: { results: { type: string; value: unknown }[] }; mockRestore(): void }[] = [];
let a: Inner;
let root: HTMLElement;
const playBtn = (): HTMLButtonElement | null => a.els.sceneTabs.querySelector<HTMLButtonElement>('.scene-play');
const foot = (): HTMLElement => a.panel.el.querySelector<HTMLElement>('.pfoot')!;

beforeAll(async () => {
  // 공용 규칙 18번: 이 파일이 건 시계를 끝에 모두 끈다(19번 공용 설정과 함께)
  for (const host of new Set<object>([globalThis, window])) spies.push(vi.spyOn(host as typeof globalThis, 'setTimeout'), vi.spyOn(host as typeof globalThis, 'setInterval'));
  // 앱이 기다리지 않고 받는 조각을 미리 받아 둔다(ci-guard 5 — motion309·hiddentab286과 같은 모듈, 맨 위 곁효과 없음)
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
  vi.stubGlobal(
    'ResizeObserver',
    class {
      observe(): void {}
      unobserve(): void {}
      disconnect(): void {}
    },
  );
  // 넓은 마우스 화면(어느 질의도 맞지 않음 — 움직임 줄이기 끔: 309차가 본 줄이기 켬과 다른 쪽)
  vi.stubGlobal('matchMedia', (media: string) => ({
    media,
    matches: false,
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
  root = document.body.appendChild(document.createElement('div'));
  root.id = 'app';
  const app = new SkpViewerApp(root);
  app.mount();
  a = app as unknown as Inner;
  expect(await a.ensureViewer()).toBe(true);
  await until(() => !!a.measureTool, '측정 도구를 만드는 중');
  await a.setDoc(sampleDoc());
  drain();
  await settle();
});
afterAll(() => {
  vi.useRealTimers();
  for (const o of observers.splice(0)) o.disconnect();
  a?.stopSlideshow();
  a?.measureTool?.dispose();
  a?.viewer?.dispose();
  document.body.innerHTML = '';
  history.replaceState(null, '', '/');
  for (const f of undo.splice(0).reverse()) f();
  // 공용 규칙 19번: matchMedia·그림 틀·ResizeObserver 가짜를 되돌린다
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

describe('322차 실제 앱 — 저절로 움직이거나 바뀌는 것', () => {
  it('(가) 문서를 연 뒤 1분: 장면 재생·카메라 날기·그림 틀 고리가 저절로 시작하지 않고, 재생은 ▶로 켜고 Esc·Space·3D 누름·휠로 멈춘다(이름 「장면 재생」·눌림)', async () => {
    const c = checker();
    const errs = uncaught.length;
    const v = a.viewer!;
    const d = a.doc!;
    c.see(`시험 틀: 예제 모형 장면 ${d.pages.length}(둘 넘게)`, d.pages.length > 1);
    const fly = vi.spyOn(v, 'flyTo');
    const page = d.page;
    const cam = camKey(v.getCamera());
    fake();
    try {
      for (let s = 0; s < 60; s++) {
        vi.advanceTimersByTime(1000);
        frame();
      }
      c.see(`1분 뒤 — 재생 ${a.sliding}·장면 ${page} → ${d.page}·카메라 날기 ${fly.mock.calls.length}`, !a.sliding && d.page === page && fly.mock.calls.length === 0);
      c.see('1분 뒤 — 카메라 그대로', camKey(v.getCamera()) === cam);
      c.see(`1분 뒤 — 그림 틀을 돌린 뒤 남은 틀 ${drain()}(고리 0)`, drain() === 0);
      c.see(`재생 단추 처음: 이름 「${playBtn()?.getAttribute('aria-label')}」·눌림 ${playBtn()?.getAttribute('aria-pressed')}`, playBtn()?.getAttribute('aria-label') === '장면 재생' && playBtn()?.getAttribute('aria-pressed') === 'false');
      const stops: [string, () => void][] = [
        ['Esc', () => v.canvas.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true }))],
        ['Space', () => document.body.dispatchEvent(new KeyboardEvent('keydown', { key: ' ', code: 'Space', bubbles: true, cancelable: true }))],
        ['3D 누름', () => [ptr('pointerdown', 1), ptr('pointerup')].forEach((e) => v.canvas.dispatchEvent(e))],
        ['휠', () => v.canvas.dispatchEvent(new WheelEvent('wheel', { deltaY: 10, bubbles: true, cancelable: true }))],
      ];
      for (const [what, stop] of stops) {
        playBtn()?.click();
        c.see(`▶(${what} 앞): 재생 ${a.sliding}·이름 「${playBtn()?.getAttribute('aria-label')}」·눌림 ${playBtn()?.getAttribute('aria-pressed')}`, a.sliding && playBtn()?.getAttribute('aria-label') === '장면 재생' && playBtn()?.getAttribute('aria-pressed') === 'true');
        vi.advanceTimersByTime(2500);
        frame();
        stop();
        c.see(`${what}: 재생 멈춤(재생 ${a.sliding}·눌림 ${playBtn()?.getAttribute('aria-pressed')})`, !a.sliding && playBtn()?.getAttribute('aria-pressed') === 'false');
      }
    } finally {
      a.stopSlideshow();
      fly.mockRestore();
      vi.useRealTimers();
    }
    drain();
    await settle();
    expect(c.bad, `어긴 것 ${c.bad.length}`).toEqual([]);
    expect([frameErrors, uncaught.slice(errs)], '잡히지 않은 예외 없음').toEqual([[], []]);
  });

  it('(나) 장면 재생 중 화면 낭독기가 읽을 알림 0 — 패널을 연 채 고른 그룹(아래 띠 버튼 줄)·패널을 닫은 고른 것 카드, 멈춘 뒤 바뀐 글은 그대로 읽힘', async () => {
    const c = checker();
    const errs = uncaught.length;
    const d = a.doc!;
    const t = d.tree!;
    const node = [...Array(t.count).keys()].find((i) => t.parent[i]! >= 0) ?? -1;
    const other = [...Array(t.count).keys()].find((i) => i !== node && t.parent[i]! >= 0) ?? -1;
    c.see(`시험 틀: 나무 노드 둘(${node}·${other})`, node >= 0 && other >= 0);
    a.setPanelOpen(true);
    a.select({ kind: 'node', index: node });
    drain();
    await settle();
    c.see(`시험 틀: 패널 열림·아래 띠 보임·버튼 줄(${foot().querySelectorAll('button').length})`, !a.panel.el.hidden && !foot().hidden && !!foot().querySelector('button'));
    const said: string[] = [];
    fake();
    try {
      for (const panel of [true, false]) {
        a.setPanelOpen(panel);
        drain();
        // 패널을 닫아 보인 고른 것 카드는 0.1초 뒤 한 번 읽힌다(291차 sayShown — 사용자가 닫은 일, 재생 밖) — 그 뒤부터 센다
        vi.advanceTimersByTime(200);
        const step = listen(root);
        playBtn()?.click();
        said.push(...step().map((x) => `패널 ${panel ? '열림' : '닫힘'} ▶: ${x}`));
        for (let k = 0; k < 4; k++) {
          vi.advanceTimersByTime(2000);
          drain();
          said.push(...step().map((x) => `패널 ${panel ? '열림' : '닫힘'} 장면 넘김 ${k + 1}: ${x}`));
        }
        c.see(`시험 틀: 패널 ${panel ? '열림' : '닫힘'} — 재생 중(${a.sliding})`, a.sliding);
        a.stopSlideshow();
        step();
      }
      // 멈춘 뒤: 패널 아래 띠 알림이 다시 켜져 있고, 바뀐 글(다른 노드 고름)은 읽힘
      a.setPanelOpen(true);
      drain();
      const step = listen(root);
      a.select({ kind: 'node', index: other });
      const after = step();
      c.see(`멈춘 뒤 아래 띠 aria-live ${foot().getAttribute('aria-live')}(polite)`, foot().getAttribute('aria-live') === 'polite');
      c.see(`멈춘 뒤 다른 것을 고르면 읽힘(${after.join(' / ') || '없음'})`, after.some((x) => x.startsWith('div.pfoot')));
    } finally {
      a.stopSlideshow();
      vi.useRealTimers();
      a.select(null);
    }
    c.see(`재생 중 읽힐 알림 ${said.length}: ${said.join(' / ')}`, said.length === 0);
    drain();
    await settle();
    expect(c.bad, `어긴 것 ${c.bad.length}`).toEqual([]);
    expect([frameErrors, uncaught.slice(errs)], '잡히지 않은 예외 없음').toEqual([[], []]);
  });

  it('(라) 전환·지연 0인 장면 넷을 3초 재생: 1초 창마다 장면 바꿈 셋 밑, 재생은 이어짐', async () => {
    const c = checker();
    const errs = uncaught.length;
    await a.setDoc(sampleDoc({ transition: 0, delay: 0 }));
    drain();
    await settle();
    const d = a.doc!;
    c.see(`시험 틀: 장면 ${d.pages.length}·지연 ${d.pages.map((p) => p.delay).join(',')}`, d.pages.length > 1 && d.pages.every((p) => p.delay === 0));
    const times: number[] = [];
    const apply = a.applyPage.bind(a);
    fake();
    // 0 ms 사슬이면 한 가짜 시각에 끝없이 돌므로 30번에서 끊는다(고치기 전 실패를 보이고 멈추게)
    const spy = vi.spyOn(a, 'applyPage').mockImplementation((i: number, from?: boolean) => {
      const s = apply(i, from);
      if (from) {
        times.push(performance.now());
        if (times.length >= 30) a.stopSlideshow();
      }
      return s;
    });
    try {
      const t0 = performance.now();
      playBtn()?.click();
      for (let s = 0; s < 300 && a.sliding; s++) {
        vi.advanceTimersByTime(10);
        frame();
      }
      const most = perSecond(times);
      const at = times.map((x) => Math.round(x - t0));
      c.see(`3초 동안 장면 바꿈 ${times.length}(때 ${at.slice(0, 12).join(',')} ms) — 1초 창에 가장 많이 ${most}(셋 밑이어야)`, most <= 3);
      c.see(`3초 뒤 재생 이어짐(${a.sliding})·바꿈 다섯 넘게(${times.length})`, a.sliding && times.length >= 5);
    } finally {
      a.stopSlideshow();
      spy.mockRestore();
      vi.useRealTimers();
    }
    drain();
    await settle();
    expect(c.bad, `어긴 것 ${c.bad.length}`).toEqual([]);
    expect([frameErrors, uncaught.slice(errs)], '잡히지 않은 예외 없음').toEqual([[], []]);
  });

  it('(마) 전환 10초·지연 0인 장면(539차): 카메라를 10초 동안 옮기고, ■·휠로 멈추면 카메라도 그 자리에서 멈추며, 한 바퀴 재생은 10초마다 넘겨 마지막 장면 자리에서 끝난다', async () => {
    const c = checker();
    const errs = uncaught.length;
    await a.setDoc(sampleDoc({ transition: 10, delay: 0 }, false));
    drain();
    await settle();
    const v = a.viewer!;
    const d = a.doc!;
    const n = d.pages.length;
    c.see(`시험 틀: 장면 ${n}·전환 ${d.pages.map((p) => p.transition).join(',')}`, n > 1 && d.pages.every((p) => p.transition === 10 && p.delay === 0));
    const fly = vi.spyOn(v, 'flyTo');
    const goal = (): Cam => fly.mock.calls.at(-1)![0] as Cam;
    const times: number[] = [];
    const apply = a.applyPage.bind(a);
    fake();
    const spy = vi.spyOn(a, 'applyPage').mockImplementation((i: number, from?: boolean) => {
      if (from) times.push(performance.now());
      return apply(i, from);
    });
    /** 0.1초씩 흘리며 그림 틀을 돌린다(그 사이 약속 알림도) */
    const run = async (seconds: number): Promise<void> => {
      for (let k = 0; k < seconds * 10; k++) {
        vi.advanceTimersByTime(100);
        frame();
        await Promise.resolve();
      }
    };
    try {
      // 멈춤 둘: 옮기는 중(5초)에 ■·휠
      for (const [what, stop] of [
        ['■', () => playBtn()?.click()],
        ['휠', () => v.canvas.dispatchEvent(new WheelEvent('wheel', { deltaY: 10, bubbles: true, cancelable: true }))],
      ] as const) {
        playBtn()?.click();
        c.see(`${what} 앞: 옮기는 길이 ${JSON.stringify(fly.mock.calls.at(-1)?.[2])} — 10초`, (fly.mock.calls.at(-1)?.[2] as { duration?: number } | undefined)?.duration === 10_000);
        await run(5);
        const mid = v.getCamera();
        c.see(`${what} 앞 5초: 아직 옮기는 중(${a.flying}) — 끝 자리 아님`, a.flying && Math.abs(mid.yaw - goal().yaw) > 1e-3);
        stop();
        c.see(`${what}: 재생·옮김 멈춤(재생 ${a.sliding}·옮김 ${a.flying})`, !a.sliding && !a.flying);
        await run(6);
        c.see(`${what} 뒤 6초: 카메라 방향이 멈춘 자리 그대로(${mid.yaw} → ${v.getCamera().yaw}, 끝 ${goal().yaw})`, Math.abs(v.getCamera().yaw - mid.yaw) < 1e-9);
        if (what === '■') c.see('■ 뒤 6초: 카메라 그대로', camKey(v.getCamera()) === camKey(mid));
      }
      // 한 바퀴: 처음 장면부터 10초마다, 끝 장면 자리에서 스스로 끝난다(마지막 그림 틀 앞에 시계가 울려도 끝 자리까지)
      a.applyPage(n - 1);
      await run(11);
      times.length = 0;
      playBtn()?.click();
      await run(10 * n + 1);
      const gaps = times.slice(1).map((t, i) => Math.round(t - times[i]!));
      c.see(`한 바퀴: 넘김 ${times.length}(장면 ${n})·간격 ${gaps.join(',')} ms — 10000씩`, times.length === n && gaps.every((g) => g === 10_000));
      c.see(`한 바퀴 뒤: 재생 ${a.sliding}·옮김 ${a.flying}·장면 ${String(d.page)}`, !a.sliding && !a.flying && d.page === n - 1);
      c.see(`한 바퀴 뒤: 카메라 ${camKey(v.getCamera())} — 끝 자리 ${camKey(goal())}`, camKey(v.getCamera()) === camKey(goal()));
    } finally {
      a.stopSlideshow();
      spy.mockRestore();
      fly.mockRestore();
      vi.useRealTimers();
    }
    drain();
    await settle();
    expect(c.bad, `어긴 것 ${c.bad.length}`).toEqual([]);
    expect([frameErrors, uncaught.slice(errs)], '잡히지 않은 예외 없음').toEqual([[], []]);
  });

  it('(바) 옮기는 중에 멈춘 뒤 ▶(540차): 그 장면부터 이어 재생하고(한 바퀴 재생의 마지막 장면도 보임), 다 옮긴 뒤 멈췄으면 다음 장면, 장면을 고르고 곧바로 ▶는 고른 장면부터, 새 문서는 처음부터', async () => {
    const c = checker();
    const errs = uncaught.length;
    await a.setDoc(sampleDoc({ transition: 2, delay: 1 }, false));
    drain();
    await settle();
    const v = a.viewer!;
    const n = a.doc!.pages.length;
    c.see(`시험 틀: 장면 ${n}`, n > 3);
    /** 재생이 건 장면 차례 */
    const slides: number[] = [];
    const apply = a.applyPage.bind(a);
    const fly = vi.spyOn(v, 'flyTo');
    const goal = (): Cam => fly.mock.calls.at(-1)![0] as Cam;
    fake();
    const spy = vi.spyOn(a, 'applyPage').mockImplementation((i: number, from?: boolean) => {
      if (from) slides.push(i);
      return apply(i, from);
    });
    const run = async (seconds: number): Promise<void> => {
      for (let k = 0; k < seconds * 10; k++) {
        vi.advanceTimersByTime(100);
        frame();
        await Promise.resolve();
      }
    };
    const play = (): void => (playBtn()?.click(), void 0);
    try {
      // 둘째 장면으로 옮기는 중(1초)에 멈춤 → ▶는 둘째 장면부터, 닿은 뒤 셋째
      a.applyPage(0);
      await run(3);
      play();
      await run(1);
      c.see(`옮기는 중 멈추기 앞: 장면 ${a.doc!.page}·옮김 ${a.flying}`, a.doc!.page === 1 && a.flying);
      play();
      await run(5);
      slides.length = 0;
      play();
      await run(2.5);
      c.see(`옮기는 중 멈춘 뒤 ▶: 건 장면 ${slides.join(',')} — 1(둘째)부터`, slides.join() === '1');
      c.see('옮기는 중 멈춘 뒤 ▶ 2.5초: 둘째 장면 자리', camKey(v.getCamera()) === camKey(goal()));
      await run(1);
      c.see(`이어서: 건 장면 ${slides.join(',')} — 1,2`, slides.join() === '1,2');
      // 셋째 장면에 닿은 뒤(지연 중) 멈춤 → ▶는 넷째
      await run(2);
      play();
      c.see(`지연 중 멈춤: 장면 ${a.doc!.page}·재생 ${a.sliding}·옮김 ${a.flying}`, a.doc!.page === 2 && !a.sliding && !a.flying);
      slides.length = 0;
      play();
      c.see(`지연 중 멈춘 뒤 ▶: 건 장면 ${slides.join(',')} — 3(넷째)`, slides.join() === '3');
      a.stopSlideshow();
      // 한 바퀴 재생(되풀이 끔): 마지막 장면으로 옮기는 중에 멈춤 → ▶는 마지막 장면을 보이고 끝남(전에는 처음부터 다시)
      a.applyPage(n - 2);
      await run(3);
      play();
      await run(1);
      play();
      slides.length = 0;
      play();
      await run(4);
      c.see(`마지막 장면으로 옮기다 멈춘 뒤 ▶: 건 장면 ${slides.join(',')}·재생 ${a.sliding} — ${n - 1} 하나로 끝`, slides.join() === String(n - 1) && !a.sliding);
      // 장면을 고르고 곧바로 ▶ → 고른 장면부터
      a.applyPage(0);
      await run(0.5);
      slides.length = 0;
      play();
      await run(3.5);
      c.see(`첫 장면을 고르고 곧바로 ▶: 건 장면 ${slides.join(',')} — 0,1`, slides.join() === '0,1');
      a.stopSlideshow();
    } finally {
      a.stopSlideshow();
      spy.mockRestore();
      fly.mockRestore();
      vi.useRealTimers();
    }
    // 옮기다 멈춘 채 새 문서를 열면 그 문서의 지금 장면 다음부터(멈춘 표시를 넘기지 않음)
    a.applyPage(0);
    await a.setDoc(sampleDoc(undefined, false));
    drain();
    await settle();
    const open = a.doc!.page;
    a.startSlideshow();
    c.see(`새 문서 ▶: 열 때 장면 ${String(open)} → ${String(a.doc!.page)}`, a.doc!.page === (open === null ? 0 : (open + 1) % n));
    a.stopSlideshow();
    drain();
    await settle();
    expect(c.bad, `어긴 것 ${c.bad.length}`).toEqual([]);
    expect([frameErrors, uncaught.slice(errs)], '잡히지 않은 예외 없음').toEqual([[], []]);
  });

  it('(사) 2점 투시(541차): 장면으로 옮기다 멈춘 기운 카메라는 눌림이 아니고 그때 누르면 보던 높이 그대로 2점 투시, 닿으면 눌림, 떠나다 멈춤·이전 보기·2점 투시로 저장한 파일도 돌리면 렌즈 이동이 남지 않는다', async () => {
    const c = checker();
    const errs = uncaught.length;
    /** 둘째 장면만 2점 투시로 저장한 예제 모형(첫 장면을 좌우로 뒤집은 자리 — 내려다보는 카메라라 렌즈 이동이 든다). first면 모형 카메라도 그것 */
    const doc = (first = false): SkpDoc => {
      const d = sampleDoc({ transition: 2, delay: 1 }, false);
      const m = d.scene.meta as unknown as { camera: unknown; pages: { camera: Record<string, unknown> }[] };
      const { eye, target } = m.pages[0]!.camera as { eye: number[]; target: number[] };
      const cam = { ...m.pages[0]!.camera, eye: [2 * target[0]! - eye[0]!, eye[1]!, eye[2]!], up: [0, 0, 1], twoPoint: true };
      m.pages[1]!.camera = cam;
      if (first) m.camera = cam;
      return createDoc(SAMPLE_NAME, SAMPLE.length, { scene: d.scene, ms: 12 });
    };
    await a.setDoc(doc());
    drain();
    await settle();
    const v = a.viewer!;
    a.openCamBar();
    const btn = [...root.querySelectorAll<HTMLButtonElement>('.mb-btn')].find((b) => b.textContent === '2점 투시')!;
    const shown = (): string => `눌림 ${btn.getAttribute('aria-pressed')}·상태 ${a.snapshot().twoPoint}`;
    const shift = (): number => v.getCamera().shiftY ?? 0;
    /** 조금 돌리기(앙각이 생겨 2점 투시가 끝남) — 542차: 렌즈가 옮겨 둔 만큼 앙각을 기울여, 화면 가운데에 보이던 방향이 그대로(전에는 그림이 그만큼 뛰었다) */
    const turn = (): void => {
      const from = { ...v.getCamera(), pitch: 0.3, yaw: v.getCamera().yaw + 0.2 } as Cam & { fovY: number };
      v.setCamera(from);
      frame();
      const want = 0.3 + Math.atan((from.shiftY ?? 0) * Math.tan(from.fovY / 2));
      c.see(`돌린 뒤 앙각 ${v.getCamera().pitch.toFixed(6)} — 렌즈 이동 ${(from.shiftY ?? 0).toFixed(3)}을 앙각으로(${want.toFixed(6)})`, Math.abs(v.getCamera().pitch - want) < 1e-9);
    };
    fake();
    const run = async (seconds: number): Promise<void> => {
      for (let k = 0; k < seconds * 10; k++) {
        vi.advanceTimersByTime(100);
        frame();
        await Promise.resolve();
      }
    };
    /** 첫 장면(보통 원근)에 닿은 뒤 ▶ 1초: 둘째 장면(2점 투시)으로 옮기는 중에 ■ */
    const half = async (): Promise<void> => {
      a.applyPage(0);
      await run(3);
      playBtn()?.click();
      await run(1);
      playBtn()?.click();
    };
    try {
      await half();
      const mid = v.getCamera();
      c.see(`시험 틀: 옮기다 멈춤(옮김 ${a.flying}) — 앙각 ${mid.pitch}·렌즈 이동 ${shift()}(둘 다 0 아님)`, !a.flying && Math.abs(mid.pitch) > 1e-3 && Math.abs(shift()) > 1e-3);
      c.see(`옮기다 멈춘 기운 카메라: ${shown()} — 꺼짐이어야`, shown() === '눌림 false·상태 false');
      // 누르면 켜진다: 앙각 0, 보던 대상점이 화면에서 같은 높이(눈은 그대로 — 화면 높이 = tan(눈에서 대상점을 본 각)/tan(시야/2) + 렌즈 이동)
      btn.click();
      const on = v.getCamera() as Cam & { fovY: number };
      const height = Math.tan(-mid.pitch) / Math.tan(on.fovY / 2) + shift();
      c.see(`멈춘 뒤 「2점 투시」 누름: ${shown()}·앙각 ${on.pitch}`, shown() === '눌림 true·상태 true' && on.pitch === 0);
      c.see(`누른 뒤 대상점 높이 ${height.toFixed(6)} — 멈춘 때 ${(mid.shiftY ?? 0).toFixed(6)} 그대로`, Math.abs(height - (mid.shiftY ?? 0)) < 1e-6);
      // 다시 눌러 끄면 렌즈 이동 없이 보던 가운데 그대로(542차 — 전에는 앙각 0으로 남아 그림이 뛰었다)
      const lens = Math.atan(shift() * Math.tan(on.fovY / 2));
      btn.click();
      c.see(`다시 눌러 끔: ${shown()}·렌즈 이동 ${shift()}·앙각 ${v.getCamera().pitch.toFixed(6)}(${lens.toFixed(6)})`, shown() === '눌림 false·상태 false' && shift() === 0 && Math.abs(v.getCamera().pitch - lens) < 1e-9 && lens > 0.1);
      await half();
      turn();
      c.see(`옮기다 멈춘 뒤 돌림: 렌즈 이동 ${shift()}(0)·${shown()}`, shift() === 0 && shown() === '눌림 false·상태 false');
      // 끝까지 가면 켜짐, 돌리면 꺼지고 렌즈도 되돌아옴
      a.applyPage(1);
      await run(3);
      c.see(`닿음: ${shown()}·앙각 ${v.getCamera().pitch}·렌즈 이동 ${shift()}`, shown() === '눌림 true·상태 true' && v.getCamera().pitch === 0 && Math.abs(shift()) > 1e-3);
      turn();
      c.see(`닿은 뒤 돌림: 렌즈 이동 ${shift()}·${shown()}`, shift() === 0 && shown() === '눌림 false·상태 false');
      // 이전 보기로 2점 투시에 돌아옴 → 켜짐, 다시 돌리면 되돌아옴
      await run(2);
      a.viewBack();
      await run(1);
      c.see(`이전 보기로 돌아옴: ${shown()}·렌즈 이동 ${shift()}`, shown() === '눌림 true·상태 true' && Math.abs(shift()) > 1e-3);
      turn();
      c.see(`이전 보기 뒤 돌림: 렌즈 이동 ${shift()}(0)`, shift() === 0);
      // 2점 투시 장면을 떠나다 멈춤
      a.applyPage(1);
      await run(3);
      playBtn()?.click();
      await run(1);
      playBtn()?.click();
      c.see(`시험 틀: 떠나다 멈춤 — 렌즈 이동 ${shift()}(0 아님)·앙각 ${v.getCamera().pitch}`, Math.abs(shift()) > 1e-3 && Math.abs(v.getCamera().pitch) > 1e-3);
      c.see(`떠나다 멈춤: ${shown()} — 꺼짐`, shown() === '눌림 false·상태 false');
      turn();
      c.see(`떠나다 멈춘 뒤 돌림: 렌즈 이동 ${shift()}(0)`, shift() === 0);
    } finally {
      a.stopSlideshow();
      vi.useRealTimers();
    }
    // 파일 카메라는 모형을 보여 줄 때만 쓴다(initialView) — jsdom은 캔버스 크기가 0이라 이 자리만 800 × 600으로
    for (const [k, value] of [['clientWidth', 800], ['clientHeight', 600]] as const) Object.defineProperty(v.canvas, k, { configurable: true, value });
    try {
      await a.setDoc(doc(true));
      drain();
      await settle();
    } finally {
      for (const k of ['clientWidth', 'clientHeight']) Reflect.deleteProperty(v.canvas, k);
    }
    c.see(`2점 투시로 저장한 파일을 엶: ${shown()}·렌즈 이동 ${shift()}`, shown() === '눌림 true·상태 true' && Math.abs(shift()) > 1e-3);
    turn();
    c.see(`2점 투시 파일을 돌림: 렌즈 이동 ${shift()}(0)·${shown()}`, shift() === 0 && shown() === '눌림 false·상태 false');
    drain();
    await settle();
    expect(c.bad, `어긴 것 ${c.bad.length}`).toEqual([]);
    expect([frameErrors, uncaught.slice(errs)], '잡히지 않은 예외 없음').toEqual([[], []]);
  });
});
