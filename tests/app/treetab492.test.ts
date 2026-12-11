// @vitest-environment jsdom
/**
 * 492차 — 구성 나무의 Tab 차례 줄(README 302차 판단 거리 「곁에서 본 것: 다시 그린 나무의 Tab 차례 줄이 고른 줄이 아니라 첫 줄」).
 * 근거: WAI-ARIA APG Tree View 키보드 — 「If a node is selected before the tree receives focus, focus is set on the selected node.」
 * (고른 줄이 없으면 첫 줄). 나무는 로빙 tabindex라 Tab으로 들어오는 줄 = tabindex 0인 줄 하나(그 줄의 보이기 체크도 함께).
 * 실제 앱(SkpViewerApp + 실제 코어 뷰어, 대역은 캔버스 문맥만 — inp302 꼴)·rowdoc 모형(그룹 Row 안 Far·Near).
 */
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import type { Pick3d } from 'opencad-viewer3d';
import { FakeGL, fake2d } from '../fakegl/fakegl';
import type { Selection, SkpDoc } from '../../src/app/doc';
import { nodeDefinition, nodeName } from '../../src/app/tree';
import { SkpViewerApp } from '../../src/app/app';
import { rowDoc } from './rowdoc';

interface Inner {
  doc: SkpDoc | null;
  viewer: { dispose(): void } | null;
  measureTool: { dispose(): void } | null;
  panel: { rerender(): void };
  ensureViewer(): Promise<boolean>;
  setDoc(d: SkpDoc): Promise<void>;
  onPick(p: Pick3d | null, e?: { altKey?: boolean }): void;
  select(sel: Selection | null): void;
  setExpanded(n: number, on: boolean): void;
}

const frames = new Map<number, FrameRequestCallback>();
let frameId = 0;
const undo: (() => void)[] = [];
const uncaught: unknown[] = [];
const onError = (e: Event): void => void uncaught.push((e as ErrorEvent).error ?? (e as PromiseRejectionEvent).reason ?? e);
const spies: { mock: { results: { type: string; value: unknown }[] }; mockRestore(): void }[] = [];
let a: Inner;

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

/** 걸린 그리기 틀을 done이 설 때까지 돌린다(마감 시간 안) */
async function pump(done: () => boolean, maxMs: number): Promise<void> {
  for (const end = Date.now() + maxMs; !done() && Date.now() < end; ) {
    const list = [...frames.values()];
    frames.clear();
    for (const cb of list) cb(performance.now());
    await new Promise((r) => setTimeout(r, 0));
  }
}

/** 찾기 칸에 글을 넣고(입력 사건) 미룬 다시 그리기(120 ms)가 걸렸으면 그 자리에서 돌린다 */
function typeSearch(value: string): void {
  const input = document.getElementById('outline-search') as HTMLInputElement;
  const base = window.setTimeout;
  let refill: (() => void) | null = null;
  window.setTimeout = ((fn: () => void, ms?: number) => {
    if (ms === 120) {
      refill = fn;
      return 0;
    }
    return base(fn, ms);
  }) as typeof window.setTimeout;
  try {
    input.value = value;
    input.dispatchEvent(new Event('input', { bubbles: true }));
  } finally {
    window.setTimeout = base;
  }
  (refill as (() => void) | null)?.();
}

const tab = (k: string): HTMLElement => document.getElementById(`ptab-${k}`)!;
const tree = (): HTMLElement => document.querySelector<HTMLElement>('#pbody [role=tree]')!;
const items = (): HTMLElement[] => [...tree().querySelectorAll<HTMLElement>('[role=treeitem]')];

/** 모형 나무에서 이름(없으면 정의 이름)이 name인 노드 */
function node(name: string): number {
  const t = a.doc!.tree!;
  for (let n = 0; n < t.count; n++) if ((nodeName(t, n) || nodeDefinition(t, n)) === name) return n;
  throw new Error(`노드 없음: ${name}`);
}

/** Tab 차례 줄(tabindex 0) — 하나여야 하고, 줄 안 보이기 체크도 그 줄 것만 Tab 차례 */
function tabStop(): string {
  const on = items().filter((x) => x.tabIndex === 0);
  expect(on, 'Tab 차례 줄 수').toHaveLength(1);
  const boxes = [...tree().querySelectorAll<HTMLInputElement>('input[type=checkbox]')].filter((x) => x.tabIndex === 0);
  expect(boxes.map((b) => b.closest('[role=treeitem]'))).toEqual([on[0]]);
  return on[0] === items()[0] ? `첫 줄(${on[0]!.dataset.node})` : `노드 ${on[0]!.dataset.node}`;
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
  vi.stubGlobal('matchMedia', (q: string) => ({
    media: q,
    matches: q.includes('prefers-reduced-motion: reduce'),
    onchange: null,
    addEventListener: () => {},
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
  let finished = false;
  const p = a.setDoc(rowDoc()).then(() => void (finished = true));
  await pump(() => finished, 10_000);
  await p;
  await settle();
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

/** 꼴: pick = 고를 노드 이름(null이면 고른 것 없음), act = 고른 뒤 할 일, want = Tab 차례 줄이어야 할 노드 이름(null이면 첫 줄) */
const CASES: { name: string; pick: string | null; act: () => void; want: string | null }[] = [
  { name: '고른 뒤 나무를 다시 그림(패널 다시 그리기 — 장면·찾기 지움·펼침이 지나는 길)', pick: 'Near', act: () => a.panel.rerender(), want: 'Near' },
  { name: '고른 뒤 찾기 글을 넣었다 지움', pick: 'Near', act: () => (typeSearch('Ne'), typeSearch('')), want: 'Near' },
  { name: '나무를 그린 뒤 고르기만 바뀜(3D 누름·선택 탭 길 — 나무는 다시 그리지 않음)', pick: 'Far', act: () => {}, want: 'Far' },
  { name: '대조: 고른 것 없음 — 첫 줄', pick: null, act: () => a.panel.rerender(), want: null },
];

describe('구성 나무에 Tab으로 들어오면 고른 줄(492차 — WAI-ARIA APG Tree View, 302차 판단 거리 곁)', () => {
  it.each(CASES)('$name', async ({ pick, act, want }) => {
    a.select(null);
    a.setExpanded(node('Row'), true);
    tab('outline').click();
    await settle();
    if (pick) a.select({ kind: 'node', index: node(pick) });
    await settle();
    act();
    await settle();
    expect(tabStop()).toBe(want ? `노드 ${node(want)}` : `첫 줄(${items()[0]!.dataset.node})`);
    expect(uncaught).toEqual([]);
  });
});
