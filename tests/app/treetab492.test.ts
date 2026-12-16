// @vitest-environment jsdom
/**
 * 492차 — 구성 나무의 Tab 차례 줄(README 302차 판단 거리 「곁에서 본 것: 다시 그린 나무의 Tab 차례 줄이 고른 줄이 아니라 첫 줄」).
 * 근거: WAI-ARIA APG Tree View 키보드 — 「If a node is selected before the tree receives focus, focus is set on the selected node.」
 * (고른 줄이 없으면 첫 줄). 나무는 로빙 tabindex라 Tab으로 들어오는 줄 = tabindex 0인 줄 하나(그 줄의 보이기 체크도 함께).
 * 실제 앱(SkpViewerApp + 실제 코어 뷰어, 대역은 캔버스 문맥만 — inp302 꼴)·rowdoc 모형(그룹 Row 안 Far·Near).
 *
 * 507차(끝의 두 묶음 — 합성 모형 wideDoc): 부모의 처음 200개(CHILD_LIMIT) 밖 아이를 3D·찾은 줄·다른 탭에서 골라도 나무에 그 줄이 나오고 보이게 구르는지,
 * 같은 일을 하는 길(숨기기 단추 · 나무 체크 · 분리해서 보기 · 모두 보이기 · 장면, 단면 줄 · 도구 막대 · 장면)이 같은 결과인지, 좌표 글이 단위와 상관없이 같은 눈금인지
 */
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import type { Pick3d, Scene3d } from 'opencad-viewer3d';
import { FakeGL, fake2d } from '../fakegl/fakegl';
import { createDoc, type Selection, type SkpDoc } from '../../src/app/doc';
import { nodeDefinition, nodeName } from '../../src/app/tree';
import { SkpViewerApp } from '../../src/app/app';
import { CHILD_LIMIT } from '../../src/app/panel';
import { edgesFrom, facesFrom } from '../../src/entities';
import type { SkpDefinition, SkpEntities, SkpInstance, SkpModel } from '../../src/model';
import { buildSceneParts } from '../../src/scene';
import { rowDoc } from './rowdoc';

interface Inner {
  doc: SkpDoc | null;
  viewer: { dispose(): void; sections: readonly unknown[] } | null;
  labels: { itemList: readonly { text: string }[]; placements: readonly { item: number }[] } | null;
  els: { secBtns: Map<string, HTMLElement>; panelBtn: HTMLElement };
  measureTool: { dispose(): void } | null;
  panel: { rerender(): void };
  ensureViewer(): Promise<boolean>;
  setDoc(d: SkpDoc): Promise<void>;
  onPick(p: Pick3d | null, e?: { altKey?: boolean; clicks?: number }): void;
  select(sel: Selection | null): void;
  setExpanded(n: number, on: boolean): void;
  collapseAll(): void;
  setPanelOpen(on: boolean): void;
  applyPage(i: number): number;
  setShowHidden(on: boolean): void;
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

/** 앱 문서를 바꾼다 */
async function show(d: SkpDoc): Promise<void> {
  let finished = false;
  const p = a.setDoc(d).then(() => void (finished = true));
  await pump(() => finished, 10_000);
  await p;
  await settle();
}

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
  await show(rowDoc());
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

// ───────────────────────── 507차 ─────────────────────────

const at = (x: number, y = 0): Float64Array => Float64Array.from([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, x, y, 0, 1]);
const nothing = (): SkpEntities => ({ points: new Float64Array(0), faces: facesFrom([]), edges: edgesFrom([]), instances: [] });

/** 그룹 「조립 A」·「조립 B」 안에 낱 면 판(컴포넌트) n개씩 — 판은 나누지 않은 깊은 노드(그물 안 구간). meta는 해석기가 주는 칸(글·단면·장면)을 더한다 */
function wideDoc(n: number, meta: Record<string, unknown> = {}, units: Scene3d['units'] = 'inch'): SkpDoc {
  const face = { loops: [[0, 1, 2, 3]], normal: [1, 0, 0] as [number, number, number], flags: 0, loopEdges: [[0, 1, 2, 3]] };
  const slat: SkpEntities = {
    ...nothing(),
    points: Float64Array.from([0, 0, 0, 0, 1, 0, 0, 1, 1, 0, 0, 1]),
    faces: facesFrom([face]),
    edges: edgesFrom([0, 1, 2, 3].map((j) => ({ a: j, b: (j + 1) % 4, flags: 0 }))),
  };
  const inst = (definition: number, matrix: Float64Array, kind: SkpInstance['kind'], name: string): SkpInstance => ({ definition, matrix, flags: 0, kind, name });
  const defs = new Map<number, SkpDefinition>([
    [1, { id: 1, name: '판', entities: slat }],
    [2, { id: 2, name: '조립', kind: 'group', entities: { ...nothing(), instances: Array.from({ length: n }, (_, i) => inst(1, at(i * 2), 'component', `부품 ${i}`)) } }],
  ]);
  const model: SkpModel = {
    materials: new Map(),
    layers: new Map([[1, 'Layer0']]),
    defaultLayer: 1,
    definitions: defs,
    root: { ...nothing(), instances: [inst(2, at(0), 'group', '조립 A'), inst(2, at(0, 5), 'group', '조립 B')] },
    counts: { vertices: 0, edges: 0, faces: 2 * n, instances: 2 * n + 2 },
    warnings: [],
  };
  const p = buildSceneParts(model, new Map(), 1, { outline: true, maxSplitItems: 10 });
  const scene: Scene3d = { name: 't', units, meshes: p.meshes, lines: p.lines, meta: { tree: p.tree, outline: p.outline, faceRuns: p.faceRuns, tagStats: p.tags, ...meta } };
  if (p.bounds) scene.bounds = p.bounds;
  return createDoc('wide.skp', 1, { scene, ms: 1 });
}

/** 노드 n의 면을 누른 3D 고르기 */
function pickOn(n: number): Pick3d {
  const d = a.doc!;
  const t = d.tree!;
  const r = t.runNode.findIndex((x, i) => x === n && t.runItem[i]! < t.meshCount);
  return { id: d.scene.meshes[t.runItem[r]!]!.id, kind: 'mesh', index: t.runStart[r]!, raw: t.runStart[r]!, point: [0, 1, 0] } as unknown as Pick3d;
}
const rowOf = (n: number): HTMLElement | null => tree().querySelector<HTMLElement>(`[data-node="${n}"]`);
/** 나무에 그린 줄 — 노드 차례 구간과 「더 보기」 글 */
function shape(): string[] {
  const out: string[] = [];
  let from = -1;
  let last = -1;
  const flush = (): void => {
    if (from >= 0) out.push(from === last ? `${from}` : `${from}~${last}`);
    from = -1;
  };
  for (const x of items()) {
    const n = x.dataset.node === undefined ? -1 : Number(x.dataset.node);
    if (from >= 0 && n === last + 1) last = n;
    else {
      flush();
      if (n < 0) out.push(x.textContent!);
      else from = last = n;
    }
  }
  flush();
  return out;
}

describe('507차: 부모의 처음 200개 밖 아이를 골라도 나무에 그 줄이 나온다(전에는 조상만 펼치고 줄이 없었다)', () => {
  const N = 2000;
  /** 조립 A(노드 0)의 k째 부품 */
  const kid = (k: number): number => a.doc!.tree!.firstChild[0]! + k;
  const scrolled: string[] = [];
  let base: Element['scrollIntoView'];
  beforeAll(async () => {
    await show(wideDoc(N));
    base = Element.prototype.scrollIntoView;
    Element.prototype.scrollIntoView = function (this: HTMLElement) {
      scrolled.push(this.dataset.node ?? this.className);
    };
  });
  afterAll(() => {
    Element.prototype.scrollIntoView = base;
  });

  /** 길: 고르기까지 — 나무를 모두 접고 고른 것 없이 시작 */
  const ROUTES: [string, (n: number) => void | Promise<void>][] = [
    ['3D 누르기(Alt — 가장 안쪽)', (n) => (tab('outline').click(), a.onPick(pickOn(n), { altKey: true }))],
    ['3D 두 번 누르기(고른 그룹에 들어가기)', (n) => (tab('outline').click(), a.select({ kind: 'outline', index: 0 }), a.onPick(pickOn(n), { clicks: 2 }))],
    ['찾은 줄을 고르고 찾기 글 지움', (n) => (tab('outline').click(), typeSearch(`부품 ${n - kid(0)}`), rowOf(n)!.click(), typeSearch(''))],
    ['정보 탭에서 3D로 고른 뒤 구성 탭 열기', (n) => (tab('info').click(), a.onPick(pickOn(n), { altKey: true }), void (scrolled.length = 0), tab('outline').click())],
    ['패널을 닫고 3D로 고른 뒤 패널 열기', (n) => (tab('outline').click(), a.setPanelOpen(false), a.onPick(pickOn(n), { altKey: true }), void (scrolled.length = 0), a.setPanelOpen(true))],
  ];
  it.each(ROUTES)('%s', async (_name, go) => {
    const n = kid(1321);
    a.select(null);
    a.collapseAll();
    scrolled.length = 0;
    await go(n);
    await settle();
    expect(a.doc!.selection).toEqual({ kind: 'node', index: n });
    const row = rowOf(n);
    expect([!!row, row?.classList.contains('sel'), row?.getAttribute('aria-selected'), row?.tabIndex, row?.getAttribute('aria-posinset'), row?.getAttribute('aria-setsize')]).toEqual([true, true, 'true', 0, '1322', String(N)]);
    expect(scrolled.at(-1), '보이게 굴린 줄').toBe(String(n));
    // 앞에서부터 모두 잇지 않는다 — 윗단계 둘 + 처음 200 + 고른 줄이 든 200 + 「더 보기」 둘
    expect(items().length).toBe(2 + CHILD_LIMIT * 2 + 2);
    expect(uncaught).toEqual([]);
  });

  it('따로 그린 묶음 앞·뒤의 「더 보기」로 빠짐·겹침 없이 이어지고, 다시 그려도 그대로 — 다른 묶음의 줄을 고르면 그리로', async () => {
    await show(wideDoc(3000));
    const f = kid(0);
    const b = kid(3000) - 1;
    const more = (i: number): HTMLElement => tree().querySelectorAll<HTMLElement>('.more-btn')[i]!;
    const press = (i: number): void => (more(i).focus(), more(i).click());
    const seen = (): number[] => items().filter((x) => x.dataset.node !== undefined && Number(x.dataset.node) >= f && Number(x.dataset.node) <= b).map((x) => Number(x.dataset.node) - f);
    tab('outline').click();
    a.onPick(pickOn(f + 1450), { altKey: true });
    // 펼친 A(노드 0) → 처음 200 · 앞 틈 1,200 · 1,400~1,599 · 뒤 1,400 → B(노드 1)
    expect(shape()).toEqual(['0', `${f}~${f + 199}`, '… 1,200개 더 보기', `${f + 1400}~${f + 1599}`, '… 1,400개 더 보기', '1']);
    expect(more(0).getAttribute('aria-posinset')).toBe('201');
    expect(more(1).getAttribute('aria-posinset')).toBe('1601');
    const kept = shape();
    a.panel.rerender();
    expect(shape()).toEqual(kept);
    // 처음 200 안의 줄을 고르면 다시 그리지 않고 묶음도 그대로
    a.onPick(pickOn(f + 5), { altKey: true });
    expect(shape()).toEqual(kept);
    // 뒤를 잇는다: 새 첫 줄로 초점, 묶음이 1,000 늘어남
    press(1);
    expect(document.activeElement).toBe(rowOf(f + 1600));
    expect(shape()).toEqual(['0', `${f}~${f + 199}`, '… 1,200개 더 보기', `${f + 1400}~${f + 2599}`, '… 400개 더 보기', '1']);
    // 앞 틈을 잇는다: 1,000(나머지 200) → 다 이음 — 겹친 줄·빠진 줄 없음
    press(0);
    expect(document.activeElement).toBe(rowOf(f + 200));
    expect(shape()).toEqual(['0', `${f}~${f + 1199}`, '… 200개 더 보기', `${f + 1400}~${f + 2599}`, '… 400개 더 보기', '1']);
    press(0);
    expect(shape()).toEqual(['0', `${f}~${f + 2599}`, '… 400개 더 보기', '1']);
    expect(seen()).toEqual(Array.from({ length: 2600 }, (_, i) => i));
    // 다른 묶음: 새 문서에서 450째 다음 699째(끝 묶음 — 뒤 「더 보기」 없음)
    await show(wideDoc(700));
    tab('outline').click();
    a.onPick(pickOn(f + 450), { altKey: true });
    expect(shape()).toEqual(['0', `${f}~${f + 199}`, '… 200개 더 보기', `${f + 400}~${f + 599}`, '… 100개 더 보기', '1']);
    a.onPick(pickOn(f + 699), { altKey: true });
    expect(shape()).toEqual(['0', `${f}~${f + 199}`, '… 400개 더 보기', `${f + 600}~${f + 699}`, '1']);
    a.panel.rerender();
    expect(shape(), '다시 그려도 그대로').toEqual(['0', `${f}~${f + 199}`, '… 400개 더 보기', `${f + 600}~${f + 699}`, '1']);
    // 줄 수 한도(처음 4,000 — 문서 childLimit의 -3)에 걸린 부모도: 한도 뒤의 B 안 줄을 고르면 B와 그 묶음을 그린다
    a.doc!.childLimit.set(-3, 50);
    const g = a.doc!.tree!.firstChild[1]!;
    a.onPick(pickOn(g + 250), { altKey: true });
    expect(rowOf(g + 250)?.classList.contains('sel')).toBe(true);
    expect(shape()).toEqual(['0', `${f}~${f + 48}`, '… 551개 더 보기', `${f + 600}~${f + 699}`, '1', '… 200개 더 보기', `${g + 200}~${g + 399}`, '… 300개 더 보기']);
    expect(uncaught).toEqual([]);
  });
});

describe('507차: 같은 일을 하는 길은 같은 결과', () => {
  const size: [string, PropertyDescriptor | undefined][] = [];
  beforeAll(() => {
    // 라벨은 화면 크기가 있어야 놓인다(jsdom은 0)
    for (const [k, v] of [['clientWidth', 800], ['clientHeight', 600]] as const) {
      size.push([k, Object.getOwnPropertyDescriptor(HTMLElement.prototype, k)]);
      Object.defineProperty(HTMLElement.prototype, k, { configurable: true, get: () => v });
    }
  });
  afterAll(() => {
    for (const [k, d] of size) if (d) Object.defineProperty(HTMLElement.prototype, k, d);
    else Reflect.deleteProperty(HTMLElement.prototype, k);
  });
  /** 그림 틀을 돌린 뒤 화면에 놓인 모형 글 */
  async function labels(): Promise<string[]> {
    let n = 0;
    await pump(() => ++n > 3, 5_000);
    return a.labels!.placements.map((p) => a.labels!.itemList[p.item]!.text).sort();
  }
  const text = (t: string, node: number, hidden = false): Record<string, unknown> => ({ text: t, point: [1, 1 + node * 5, 1], leaderType: 'none', tag: 'Layer0', hidden, node });
  const foot = (label: string): HTMLElement => [...document.querySelectorAll<HTMLElement>('.pfoot button')].find((b) => b.textContent === label)!;
  const check = (n: number): HTMLInputElement => rowOf(n)!.querySelector('input')!;
  const state = (): string | undefined => [...document.querySelectorAll('#pbody .prop-row')].find((x) => x.querySelector('.k')?.textContent === '상태')?.querySelector('.v')?.textContent ?? undefined;

  it('숨기기: 단추 · 나무 체크 · 분리해서 보기 · 장면이 숨긴 그룹의 글(라벨)도 숨기고, 모두 보이기 · 체크로 되돌리면 다시 보인다(전에는 단추·체크만 글이 떠 있었다)', async () => {
    await show(wideDoc(5, { texts: [text('A 글', 0), text('B 글', 1)], pages: [{ name: '숨김', hiddenNodes: [0] }, { name: '보임', hiddenNodes: [] }] }));
    tab('outline').click();
    expect(await labels()).toEqual(['A 글', 'B 글']);
    const both = ['A 글', 'B 글'];
    const ROUTES: [string, () => void, () => void][] = [
      ['아래 띠 「숨기기」 → 「모두 보이기」', () => (a.select({ kind: 'outline', index: 0 }), foot('숨기기').click()), () => foot('모두 보이기').click()],
      ['나무 체크 끔 → 켬', () => check(0).click(), () => check(0).click()],
      ['「분리해서 보기」(B) → 나무 체크로 A 켬', () => (a.select({ kind: 'outline', index: 1 }), foot('분리해서 보기').click()), () => check(0).click()],
      ['장면 → 다른 장면', () => void a.applyPage(0), () => void a.applyPage(1)],
    ];
    const bad: string[] = [];
    for (const [name, hide, back] of ROUTES) {
      hide();
      const off = await labels();
      if (JSON.stringify(off) !== '["B 글"]') bad.push(`${name}: 숨긴 뒤 글 ${JSON.stringify(off)}`);
      back();
      const on = await labels();
      if (JSON.stringify(on) !== JSON.stringify(both)) bad.push(`${name}: 되돌린 뒤 글 ${JSON.stringify(on)}`);
      foot('모두 보이기')?.click();
      foot('분리 풀기')?.click();
      a.select(null);
    }
    expect(bad, bad.join('\n')).toEqual([]);
    expect(uncaught).toEqual([]);
  });

  it('「숨긴 형상 보기」는 모형에서 숨긴 글도 곧바로 보이고 숨긴다', async () => {
    await show(wideDoc(5, { texts: [text('보통 글', 0), text('숨긴 글', 1, true)] }));
    expect(await labels()).toEqual(['보통 글']);
    a.setShowHidden(true);
    expect(await labels()).toEqual(['보통 글', '숨긴 글']);
    a.setShowHidden(false);
    expect(await labels()).toEqual(['보통 글']);
  });

  it('선택 탭 「상태 숨김」은 「모두 보이기」 뒤 사라진다 — 윗단계 그룹·깊은 부품 모두(전에는 윗단계만 남음)', async () => {
    await show(wideDoc(5));
    for (const [sel, n] of [[{ kind: 'outline', index: 0 }, 0], [{ kind: 'node', index: a.doc!.tree!.firstChild[0]! }, a.doc!.tree!.firstChild[0]!]] as [Selection, number][]) {
      a.setExpanded(0, true);
      tab('outline').click();
      a.select(sel);
      check(n).click();
      tab('entity').click();
      expect(state(), sel.kind).toBe('숨김');
      foot('모두 보이기').click();
      expect(state(), sel.kind).toBeUndefined();
    }
  });

  it('단면: 패널 줄로 켠 파일 단면은 줄 · 「파일 단면 모두 끄기」 · 도구 막대 끔 · X축 · 장면 어느 길로 꺼도 줄이 꺼진 꼴(전에는 도구 막대로 끄면 줄이 눌린 채)', async () => {
    const plane = { name: '가', plane: [1, 0, 0, -1], active: false, tag: '', hidden: false, node: -1, size: 1 };
    await show(wideDoc(5, { sectionPlanes: [plane], pages: [{ name: '단면 없음', sectionPlanes: [] }] }));
    tab('tags').click();
    const line = (): HTMLElement => document.querySelector('#pbody .swatch.sec')!.closest('button')!;
    const allOff = (): HTMLElement | undefined => [...document.querySelectorAll<HTMLElement>('#pbody button')].find((b) => b.textContent === '파일 단면 모두 끄기');
    const look = (): unknown[] => [line().getAttribute('aria-pressed'), !!allOff(), a.doc!.fileSections.length];
    const bad: string[] = [];
    const ROUTES: [string, () => void, number][] = [
      ['줄 다시 누르기', () => line().click(), 0],
      ['파일 단면 모두 끄기', () => allOff()!.click(), 0],
      ['도구 막대 단면 끔', () => a.els.secBtns.get('off')!.click(), 0],
      ['도구 막대 X축(파일 단면을 대신함)', () => a.els.secBtns.get('x')!.click(), 1],
      ['단면 없는 장면', () => void a.applyPage(0), 0],
    ];
    for (const [name, off, planes] of ROUTES) {
      line().click();
      if (JSON.stringify(look()) !== '["true",true,1]') bad.push(`${name}: 켠 꼴 ${JSON.stringify(look())}`);
      off();
      if (JSON.stringify(look()) !== '["false",false,0]' || a.viewer!.sections.length !== planes) bad.push(`${name}: 끈 꼴 ${JSON.stringify(look())} · 자르는 평면 ${a.viewer!.sections.length}`);
      a.els.secBtns.get('off')!.click();
    }
    expect(bad, bad.join('\n')).toEqual([]);
    expect(uncaught).toEqual([]);
  });

  it('좌표 글: 같은 모형은 파일 단위가 mm·inch·m 어느 것이어도 0.1 mm 안 눈금(정보 탭 범위·그리기 축 원점, 아래 띠 「점」 — 전에는 모두 소수 1자리라 m이면 0.1 m)', async () => {
    const MM: Record<string, number> = { mm: 1, inch: 25.4, m: 1000 };
    const want = [1234.5, 19.05, 60.96];
    const got: string[] = [];
    const bad: string[] = [];
    for (const u of ['mm', 'inch', 'm'] as const) {
      const p = want.map((x) => x / MM[u]!);
      const axes = { origin: p, x: [0, 1, 0], y: [-1, 0, 0], z: [0, 0, 1] };
      const d = wideDoc(3, { axes }, u);
      d.scene.bounds = { min: [0, 0, 0], max: p as [number, number, number] };
      await show(d);
      a.onPick({ ...pickOn(d.tree!.firstChild[0]!), point: p } as unknown as Pick3d, { altKey: true });
      tab('info').click();
      const row = (k: string): string => [...document.querySelectorAll('#pbody .prop-row')].find((x) => x.querySelector('.k')?.textContent === k)?.querySelector('.v')?.textContent ?? '';
      const lines = [row('범위 크기'), row('최대'), row('그리기 축 원점'), [...document.querySelectorAll('.pfoot .dim')].map((x) => x.textContent!).find((x) => x.startsWith('점 ')) ?? ''];
      got.push(lines.join(' | '));
      for (const t of lines) {
        const v = (t.match(/[\d.]+/g) ?? []).map(Number);
        if (v.length !== 3 || v.some((x, i) => Math.abs(x * MM[u]! - want[i]!) > 0.1)) bad.push(`${u}: 「${t}」`);
      }
    }
    expect(bad, bad.join('\n')).toEqual([]);
    expect(got[2]).toBe('1.2345 × 0.0191 × 0.061 m | 1.2345, 0.0191, 0.061 | 1.2345, 0.0191, 0.061 m | 점 1.2345, 0.0191, 0.061 m');
  });
});
