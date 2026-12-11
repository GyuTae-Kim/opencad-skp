// @vitest-environment jsdom
/**
 * 492차 — 받지 않은 측정값 글을 둔 채 창을 측정 띠 경계 밑으로 좁히면(README 321차 판단으로 둔 것) 칸이 숨으며 친 글을 버렸는지.
 * 근거: WCAG 2.2 Understanding 1.4.10 Reflow — 「Content can be presented without loss of information or functionality」, 실패 기법 F102
 * 「Failure of Success Criterion 1.4.10 due to content disappearing and not being available when content has reflowed」.
 * 실제 앱(가짜 WebGL2 — reentry321 꼴)·rowdoc 모형, 줄자를 켜고 점·결과 없이(띠에서는 결과·시작점이 있어야 칸이 보이는 설계 — tool.vcbInBand)
 * 넓은 화면 칸에 글을 친 뒤 띠 화면 질의(`(max-width …), (pointer: coarse)`)를 바꾼다. 기다림은 조건과 마감 시간(공용 규칙 13번), 시계는 파일 끝에 끈다(18번).
 */
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { FakeGL, fake2d } from '../fakegl/fakegl';
import type { SkpDoc } from '../../src/app/doc';
import { SkpViewerApp } from '../../src/app/app';
import { rowDoc } from './rowdoc';

interface Inner {
  doc: SkpDoc | null;
  viewer: { dispose(): void } | null;
  measureTool: { mode: string | null; dispose(): void } | null;
  vcb: { el: HTMLElement; input: HTMLInputElement; editing: boolean; shown: boolean; begin(first?: string): void; submit(): void; cancel(): void };
  els: { measureBar: HTMLElement };
  ensureViewer(): Promise<boolean>;
  setDoc(d: SkpDoc): Promise<void>;
  toggleMeasure(on: boolean): void;
}

const frames = new Map<number, FrameRequestCallback>();
let frameId = 0;
const undo: (() => void)[] = [];
const uncaught: unknown[] = [];
const onError = (e: Event): void => void uncaught.push((e as ErrorEvent).error ?? (e as PromiseRejectionEvent).reason ?? e);
const spies: { mock: { results: { type: string; value: unknown }[] }; mockRestore(): void }[] = [];
let a: Inner;

/** 띠 화면 질의(좁은 창·손가락)만 바꿀 수 있는 matchMedia 대역 — 앱이 단 change 듣개를 쥔다 */
let band = false;
const bandListeners: ((e: Event) => void)[] = [];
const isBand = (q: string): boolean => q.includes('max-width') && q.includes('pointer: coarse');
function setBand(on: boolean): void {
  band = on;
  for (const f of bandListeners) f(new Event('change'));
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
      if (!ok()) throw new Error(what);
    },
    { timeout: 5_000, interval: 5 },
  );
}

/** 걸린 그리기 틀을 done이 설 때까지 돌린다(마감 시간 안) */
async function pump(done: () => boolean, maxMs: number): Promise<void> {
  for (const end = Date.now() + maxMs; !done() && Date.now() < end; ) {
    const list = [...frames.values()];
    frames.clear();
    for (const cb of list) cb(performance.now());
    await new Promise((r) => setTimeout(r, 0));
  }
}

/** 지금 측정값 칸 한 줄: 글·칸 보임·입력 중·aria-invalid·놓인 자리 */
function snap(): string {
  const v = a.vcb;
  const where = v.el.parentElement === a.els.measureBar ? '띠 안' : '3D 보기 쪽';
  return `글「${v.input.value}」·칸 ${v.shown ? '보임' : '숨음'}·입력 중 ${v.editing}·aria-invalid ${v.input.getAttribute('aria-invalid')}·${where}`;
}

beforeAll(async () => {
  // 공용 규칙 18번: 이 파일이 건 시계를 끝에 모두 끈다
  for (const host of new Set<object>([globalThis, window])) spies.push(vi.spyOn(host as typeof globalThis, 'setTimeout'), vi.spyOn(host as typeof globalThis, 'setInterval'));
  // 앱이 기다리지 않고 받는 조각을 미리 받아 둔다(ci-guard 5 — 모두 맨 위 곁효과 없음)
  await (await import('../../src/app/panel')).loadPanelTabs();
  for (const m of [import('../../src/app/measure'), import('../../src/app/dimmarks'), import('../../src/app/release'), import('../../src/app/attrview'), import('../../src/app/picklist')]) await m;
  vi.stubGlobal(
    'ResizeObserver',
    class {
      observe(): void {}
      unobserve(): void {}
      disconnect(): void {}
    },
  );
  // 넓은 화면·마우스에서 시작(측정값 칸이 3D 보기 오른쪽 아래에 늘 보임) — 띠 화면 질의만 setBand로 바꾼다
  vi.stubGlobal('matchMedia', (media: string) => ({
    media,
    get matches() {
      return isBand(media) ? band : false;
    },
    onchange: null,
    addEventListener: (_: string, f: (e: Event) => void) => void (isBand(media) && bandListeners.push(f)),
    removeEventListener: () => {},
    addListener: () => {},
    removeListener: () => {},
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
  let finished = false;
  const p = a.setDoc(rowDoc()).then(() => void (finished = true));
  await pump(() => finished, 10_000);
  await p;
  await settle();
  expect(bandListeners.length, '시험 틀: 앱이 띠 화면 질의를 듣는다').toBeGreaterThan(0);
});

afterAll(() => {
  a?.measureTool?.dispose();
  a?.viewer?.dispose();
  document.body.innerHTML = '';
  history.replaceState(null, '', '/');
  for (const f of undo.splice(0).reverse()) f();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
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

/** 꼴: typed = 넓은 화면 칸에 친 글(null이면 치지 않음), enter = 넣어 봄(받지 않으면 오류 알림과 글이 남는 길), cancel = Esc로 그만둠, steps = 띠 화면 바꿈 차례, want = 끝 snap */
const CASES: { name: string; typed: string | null; enter: boolean; cancel: boolean; steps: boolean[]; want: string }[] = [
  { name: '받지 않은 글을 둔 채 좁힘 — 띠 안 칸에 글·오류 그대로', typed: 'abc', enter: true, cancel: false, steps: [true], want: '글「abc」·칸 보임·입력 중 true·aria-invalid true·띠 안' },
  { name: '받지 않은 글을 둔 채 좁혔다 다시 넓힘 — 글·오류 그대로', typed: 'abc', enter: true, cancel: false, steps: [true, false], want: '글「abc」·칸 보임·입력 중 true·aria-invalid true·3D 보기 쪽' },
  { name: '넣지 않고 치던 글(12)을 둔 채 좁힘 — 글 그대로', typed: '12', enter: false, cancel: false, steps: [true], want: '글「12」·칸 보임·입력 중 true·aria-invalid null·띠 안' },
  { name: '대조: 친 글 없음 — 좁히면 칸 숨음(띠는 결과·시작점이 있어야 칸 — 설계 그대로)', typed: null, enter: false, cancel: false, steps: [true], want: '글「」·칸 숨음·입력 중 false·aria-invalid null·띠 안' },
  { name: '대조: 친 글을 Esc로 그만둔 뒤 좁힘 — 칸 숨음', typed: 'abc', enter: false, cancel: true, steps: [true], want: '글「」·칸 숨음·입력 중 false·aria-invalid null·띠 안' },
];

describe('받지 않은 측정값 글을 둔 채 창을 측정 띠 경계 밑으로 좁혀도 글이 남는다(492차 — WCAG 1.4.10·F102, 321차 판단으로 둔 것)', () => {
  it.each(CASES)('$name', async ({ typed, enter, cancel, steps, want }) => {
    setBand(false);
    a.toggleMeasure(false);
    await settle();
    a.toggleMeasure(true);
    await until(() => a.measureTool?.mode === 'tape', '줄자');
    await settle();
    expect(a.vcb.shown, '시험 틀: 넓은 화면 측정값 칸').toBe(true);
    if (typed !== null) {
      a.vcb.input.focus();
      a.vcb.begin(typed[0]);
      a.vcb.input.value = typed;
      a.vcb.input.dispatchEvent(new Event('input', { bubbles: true }));
      if (enter) a.vcb.submit();
      if (cancel) a.vcb.cancel();
      await settle();
    }
    for (const on of steps) {
      setBand(on);
      await settle();
    }
    expect(snap()).toBe(want);
    expect(uncaught).toEqual([]);
  });
});
