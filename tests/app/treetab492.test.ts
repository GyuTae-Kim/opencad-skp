// @vitest-environment jsdom
/**
 * 492차 — 구성 나무의 Tab 차례 줄(README 302차 판단 거리 「곁에서 본 것: 다시 그린 나무의 Tab 차례 줄이 고른 줄이 아니라 첫 줄」).
 * 근거: WAI-ARIA APG Tree View 키보드 — 「If a node is selected before the tree receives focus, focus is set on the selected node.」
 * (고른 줄이 없으면 첫 줄). 나무는 로빙 tabindex라 Tab으로 들어오는 줄 = tabindex 0인 줄 하나(그 줄의 보이기 체크도 함께).
 * 실제 앱(SkpViewerApp + 실제 코어 뷰어, 대역은 캔버스 문맥만 — inp302 꼴)·rowdoc 모형(그룹 Row 안 Far·Near).
 *
 * 507차(끝의 두 묶음 — 합성 모형 wideDoc): 부모의 처음 200개(CHILD_LIMIT) 밖 아이를 3D·찾은 줄·다른 탭에서 골라도 나무에 그 줄이 나오고 보이게 구르는지,
 * 같은 일을 하는 길(숨기기 단추 · 나무 체크 · 분리해서 보기 · 모두 보이기 · 장면, 단면 줄 · 도구 막대 · 장면)이 같은 결과인지, 좌표 글이 단위와 상관없이 같은 눈금인지
 *
 * 508차(끝의 네 묶음 — 합성 모형 tagDoc): 꺼진 태그를 단 그룹의 안쪽(다른 태그)이 숨는지, 숨긴 그룹을 분리하면 보이는지, 글·보조점만 든 태그를 켜고 끌 수 있는지,
 * 보기를 바꾸는 열여섯 길이 장면 재생을 멈추고 「보기를 움직였음」을 같은 뜻으로 적는지(510차 — 그 묶음 끝: 뷰 큐브의 빈 자리를 누르면 코어처럼 아무것도 바꾸지 않는지)
 *
 * 509차(끝 묶음): 재생 중 그리기 방식·단면·태그·숨김·주석·그림자를 바꾸는 스물세 길이, 그것을 기억하는 장면이 재생에 있으면 멈추고 없으면 이어 가며 바꾼 것이 남는지
 *
 * 514차(맨 끝 묶음 — 실제 해석기로 읽은 합성 SKP tagSkp): 태그를 끄는 길(태그 체크·폴더 체크·장면 탭·장면 재생)이 같은 화면(3D 항목·글 라벨·치수 끝 표시·패널 체크)을 만들고
 * 되돌리면 처음과 같은지, 표준 뷰 길(키·메뉴·뷰 큐브)이 보통·걷기·2점 투시·평행·측정 중 어느 상태에서도 같은 카메라·도구 상태를 남기는지(셈 — 어긋남 0)
 *
 * 517차(맨 끝 묶음 — 두 꼴로 쓴 합성 SKP matModel): 같은 면의 재질을 3D에서 면을 골라 보든(선택 탭 「재질」·「뒷면 재질」) 재질 탭에서 재질을 골라 보든(강조한 그물)
 * 같은지. 전에는 뒷면에만 쓴 재질 줄(면 수가 적어 목록 뒤)이 그물 → 재질 지도를 덮어써, 앞 A·뒤 B 면과 앞 없음·뒤 B 면의 「재질」이 B였다(면 셋 가운데 둘)
 *
 * 518차(맨 끝 세 묶음 — 두 꼴로 쓴 합성 SKP): 재질 탭에서 고른 재질의 면 수가 목록 줄·선택 탭 정보 줄·한 줄 설명에서 같은지(전에는 선택 탭이 앞면 수만 — 뒷면에만 쓴 재질은 「면 0」),
 * 단위 설정 아홉에서 줄자 길이 글과 정보 탭 「단위」·「단위 형식」·「범위 크기」 단위가 맞는지(셈 — 어긋남 0), 단면 기호 글(「A」)이 기호 화살 끝에 보이고 단면 기호 보이기·태그·장면 숨김을
 * 기호 선분과 함께 따르는지(전에는 기호 글이 화면 어디에도 없었다)
 *
 * 519차(맨 끝 묶음 — 두 꼴로 쓴 합성 SKP grpSecModel·mat518): 그룹·컴포넌트 안 단면의 기호 글이 그 그룹을 숨기는 다섯 길(숨기기 단추·나무 체크·분리해서 보기·태그·장면)에서
 * 기호 선분과 함께 숨고(셈 — 어긋남 0), 그림 저장(실제 renderExport — 2D 문맥의 fillText를 셈)에 화면과 같은 글이 찍히는지. 전에는 「글·치수·측정 넣기」를 끄면
 * 기호 선분은 3D 그림에 남고 기호 글만 빠졌다. 같은 재질을 앞뒤에 칠한 면은 「면 1」뿐인 셈이 재질을 고를 때 강조하는 면 수(면 + 뒷면)와 맞는지(결정 — README 519차)
 *
 * 522차(맨 끝 묶음 — 508차 합성 모형 tagDoc): 분리를 푸는 길이 같은 상태를 남기는지 — 아래 띠 「분리 풀기」를 고른 채 누름 · 3D 빈 곳 누름/Esc/고른 줄 다시 누름으로
 * 고른 것을 지운 뒤 누름(전에는 아무 일도 없었다) · 나무 체크로 숨긴 것을 모두 다시 켬(전에는 단추가 「분리 풀기」로 남아 다음 누름이 분리만 풀었다)
 *
 * 549차(맨 끝 묶음 — 두 꼴로 쓴 합성 SKP): 그림자를 기억하는 장면을 고르거나 그림자를 켜고 끄면 정보 탭 「위치·그림자」가 3D와 같은 설정을 적는지(전에는 파일의 설정 그대로),
 * 한 번 센 수(정보·선택 탭)와 놓인 것마다 센 수(태그 탭)가 손셈과 맞고 그 뜻을 적는지
 *
 * 550차(맨 끝 묶음 — 두 꼴로 쓴 합성 SKP): 재질 탭에 그린 면이 없는 재질도 나와 정보 탭 재질 수와 맞는지, 선택 탭이 파일의 불투명도·무늬 크기를 적는지,
 * 파일이 면에 드리우는 그림자를 껐을 때 까닭을 적는지
 *
 * 551차(맨 끝 묶음 — 두 꼴로 쓴 합성 SKP): 장면을 어떤 차례로 오가도 단면이 같은지(활성 단면과 「단면으로 자르기」는 따로), 선택 탭의 넓이·부피가 손셈과 두 꼴에서
 * 같은지(단위가 적히지 않은 모형, 면 하나가 뒤집힌 상자, 축마다 늘리고 거울로 놓은 것), 색을 바꾼 무늬를 적는지
 */
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import type { CameraState, Pick3d, Scene3d, Viewer3d } from 'opencad-viewer3d';
import { cameraBasis } from 'opencad-viewer3d/camera';
import { cubeHit, cubeLayout } from 'opencad-viewer3d/viewcube';
import { FakeGL, fake2d } from '../fakegl/fakegl';
import { createDoc, selectionIds, selectionText, type Selection, type SkpDoc } from '../../src/app/doc';
import { nodeDefinition, nodeName } from '../../src/app/tree';
import { SkpViewerApp } from '../../src/app/app';
import { cubePicks } from '../../src/app/scenecam';
import { HISTORY_SETTLE_MS } from '../../src/app/history';
import { CHILD_LIMIT } from '../../src/app/panel';
import { edgesFrom, facesFrom } from '../../src/entities';
import type { SkpDefinition, SkpEntities, SkpInstance, SkpModel } from '../../src/model';
import { buildSceneParts } from '../../src/scene';
import { skpToScene } from '../../src/index';
import { IDENTITY13, dimPoint, edge, entities, face, guideLines, guidePoints, instance, linearDims, modelDat, skpFile, texts, vertex } from '../build';
import { rowDoc } from './rowdoc';
import { mfcOf, vffOf, type Model, type Shadow } from '../twowriters';
import { hiddenOnlyNotice } from '../../src/worker/notice';

interface Inner {
  doc: SkpDoc | null;
  viewer: { dispose(): void; sections: readonly unknown[]; host: HTMLElement; canvas: HTMLCanvasElement; isVisible(id: string): boolean; getCamera(): CameraState; setCamera(c: CameraState): void } | null;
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
  setTagVisible(name: string, on: boolean): void;
  setPanelOpen(on: boolean): void;
  applyPage(i: number): number;
  setShowHidden(on: boolean, objects?: boolean): void;
  // 508차
  sliding: boolean;
  userMoved: boolean;
  hiddenRanges: ReadonlyMap<number, readonly { start: number; count: number }[]>;
  toggleSlideshow(): void;
  setWalk(on: boolean): void;
  showEntityTab(): void;
  setAllTagsVisible(on: boolean): void;
  // 517차
  setPickMode(mode: 'face'): void;
}

const frames = new Map<number, FrameRequestCallback>();
let frameId = 0;
const undo: (() => void)[] = [];
const uncaught: unknown[] = [];
const onError = (e: Event): void => void uncaught.push((e as ErrorEvent).error ?? (e as PromiseRejectionEvent).reason ?? e);
const spies: { mock: { calls: unknown[][]; results: { type: string; value: unknown }[] }; mockRestore(): void }[] = [];
let a: Inner;

/**
 * 다시 그리기를 기다린다: DOM이 매크로 작업 네 차례 잇달아 조용할 때까지, 마감 5초(공용 규칙 13번).
 * 569차(시간만): 한 번 걸러 setImmediate로 — setTimeout(0)은 1 ms 넘게 쉰다. 앱이 0 ms 시계 안에서 또 거는 0 ms 시계까지는 기다린다
 */
async function settle(): Promise<void> {
  let changed = false;
  const watch = new MutationObserver(() => {
    changed = true;
  });
  watch.observe(document, { subtree: true, childList: true, characterData: true, attributes: true });
  try {
    for (let quiet = 0, end = Date.now() + 5_000; quiet < 4 && Date.now() < end; ) {
      changed = false;
      await new Promise<void>((r) => void (quiet % 2 ? setImmediate(r) : setTimeout(r, 0)));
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
/** 569차(시간만): 줄은 모두 나무 상자의 바로 아래 아이다(첫 시험이 선택자로 찾은 것과 같은지 본다) — jsdom의 선택자 찾기는 줄 수천에서 한 번에 수백 ms */
const items = (): HTMLElement[] => {
  const out: HTMLElement[] = [];
  for (let x = tree().firstElementChild; x; x = x.nextElementSibling) if (x.getAttribute('role') === 'treeitem') out.push(x as HTMLElement);
  return out;
};
/**
 * 569차(시간만): 0 ~ n−1의 장면을 오가는 짧은 걸음 — 모든 순서쌍(같은 것 거듭도)과, start에서 갈 수 있는 모든 상태에서 모든 장면을 한 번은 지난다.
 * 아직 지나지 않은 것까지의 가장 짧은 길을 잇는다. 전에는 쌍마다 앞 것부터 다시 가서 2n²걸음이었고 상태 몇은 지나지 않았다. next: 상태에서 장면 k로 간 뒤의 상태
 */
function coverWalk(n: number, start: string, next: (state: string, k: number) => string): number[] {
  const steps = Array.from({ length: n }, (_, k) => k);
  const states = new Set([start]);
  for (const s of states) for (const k of steps) states.add(next(s, k));
  const left = new Set([...steps.flatMap((i) => steps.map((k) => `${i}→${k}`)), ...[...states].flatMap((s) => steps.map((k) => `${s} ${k}`))]);
  const out: number[] = [];
  for (let state = start; left.size; ) {
    const queue: { state: string; path: number[] }[] = [{ state, path: [] }];
    const seen = new Set<string>();
    for (const at of queue) {
      const last = at.path.at(-1) ?? out.at(-1);
      const k = steps.find((x) => left.has(`${last}→${x}`) || left.has(`${at.state} ${x}`));
      if (k === undefined) {
        for (const x of steps) if (seen.size < seen.add(`${next(at.state, x)} ${x}`).size) queue.push({ state: next(at.state, x), path: [...at.path, x] });
        continue;
      }
      for (const x of [...at.path, k]) {
        left.delete(`${out.at(-1)}→${x}`);
        left.delete(`${state} ${x}`);
        state = next(state, x);
        out.push(x);
      }
      break;
    }
  }
  return out;
}
/** 569차(시간만): 앱이 건 보기 기록 시계(HISTORY_SETTLE_MS + 30)를 그만큼 흐른 때로 곧바로 울린다(전에는 여덟 번 410 ms씩 실제로 기다렸다) */
function settleHistory(): void {
  const wait = HISTORY_SETTLE_MS + 30;
  const call = spies.flatMap((x) => x.mock.calls).findLast((c) => c[1] === wait);
  expect(call, '보기 기록 시계').toBeDefined();
  const now = performance.now() + wait;
  const clock = vi.spyOn(performance, 'now').mockReturnValue(now);
  try {
    (call![0] as () => void)();
  } finally {
    clock.mockRestore();
  }
}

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
    expect(items()).toEqual([...tree().querySelectorAll('[role=treeitem]')]);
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

// ───────────────────────── 508차 ─────────────────────────

/**
 * 태그·숨김이 겹친 모형: 「바깥」(태그 가) 안에 「속 나」(태그 나) · 「속 다」(태그 없음), 모형 바로 아래 「딴것」(태그 나), 파일에서 숨긴 「숨은 것」(태그 없음).
 * 노드 차례 = 바깥 0 · 딴것 1 · 숨은 것 2 · 속 나 3 · 속 다 4. split이 거짓이면 안쪽 둘은 나누지 않은 깊은 노드(그물 안 구간)
 */
/** loose: 모형에 바로 놓인 형상(판 하나 — 나무 탭의 「모형에 바로 놓인 형상」 줄)도 둔다(528차). own: 「바깥」에 바로 든 판도 둔다(555차) */
function tagDoc(split: boolean, off: string[] = [], more: Record<string, unknown> = {}, loose = false, own = false): SkpDoc {
  const square = (layer?: number): SkpEntities => ({
    ...nothing(),
    points: Float64Array.from([0, 0, 0, 0, 1, 0, 0, 1, 1, 0, 0, 1]),
    faces: facesFrom([{ loops: [[0, 1, 2, 3]], normal: [1, 0, 0], flags: 0, loopEdges: [[0, 1, 2, 3]], ...(layer ? { layer } : {}) }]),
    edges: edgesFrom([0, 1, 2, 3].map((j) => ({ a: j, b: (j + 1) % 4, flags: 0 }))),
  });
  const inst = (definition: number, x: number, name: string, layer?: number, flags = 0): SkpInstance => ({ definition, matrix: at(x), flags, kind: 'group', name, ...(layer ? { layer } : {}) });
  const defs = new Map<number, SkpDefinition>([
    [10, { id: 10, name: '판', kind: 'group', entities: square() }],
    [11, { id: 11, name: '조립', kind: 'group', entities: { ...(own ? square() : nothing()), instances: [inst(10, 2, '속 나', 3), inst(10, 4, '속 다')] } }],
  ]);
  const model: SkpModel = {
    materials: new Map(),
    layers: new Map([[1, 'Layer0'], [2, '가'], [3, '나'], [4, '글만']]),
    defaultLayer: 1,
    definitions: defs,
    root: { ...(loose ? square() : nothing()), instances: [inst(11, 0, '바깥', 2), inst(10, 10, '딴것', 3), inst(10, 20, '숨은 것', undefined, 1)] },
    counts: { vertices: 0, edges: 0, faces: 4, instances: 5 },
    warnings: [],
  };
  const p = buildSceneParts(model, new Map(), 1, { outline: true, extras: true, ...(split ? {} : { maxSplitItems: 3 }) });
  for (const t of p.tags) t.visible = !off.includes(t.name);
  const scene: Scene3d = { name: 't', units: 'inch', meshes: p.meshes, lines: p.lines, meta: { tree: p.tree, outline: p.outline, faceRuns: p.faceRuns, tagStats: p.tags, extraItems: p.extras, ...more } };
  if (p.bounds) scene.bounds = p.bounds;
  return createDoc('tag.skp', 1, { scene, ms: 1 });
}
const NODES = ['바깥', '딴것', '숨은 것', '속 나', '속 다'];
/** 3D에 (뷰어가 그리는) 면이 남은 노드 이름 */
function seen(): string[] {
  const d = a.doc!;
  const t = d.tree!;
  const out = new Set<string>();
  t.runItem.forEach((item, r) => {
    const id = d.scene.meshes[item]?.id;
    const start = t.runStart[r]!;
    if (id && a.viewer!.isVisible(id) && !a.hiddenRanges.get(item)?.some((x) => x.start <= start && start < x.start + x.count)) out.add(nodeName(t, t.runNode[r]!));
  });
  return NODES.filter((n) => out.has(n));
}
const footBtn = (label: string): HTMLElement => [...document.querySelectorAll<HTMLElement>('.pfoot button')].find((b) => b.textContent === label)!;
const noticeText = (): string => {
  const n = document.querySelector<HTMLElement>('.notice')!;
  return n.hidden ? '' : n.querySelector('.notice-text')!.textContent!;
};

describe('508차: 그룹의 태그를 끄면 안쪽은 제 태그가 켜져 있어도 숨는다(SketchUp — 전에는 다른 태그를 단 안쪽이 그대로 남았다)', () => {
  it.each([['안쪽도 따로 나눈 장면', true], ['안쪽은 한 그물 안 구간', false]] as const)('%s: 태그 줄 · 「모두 숨기기」 · 장면 · 파일에서 숨긴 태그', async (_name, split) => {
    const bad: string[] = [];
    const see = (what: string, want: string[]): void => {
      if (JSON.stringify(seen()) !== JSON.stringify(want)) bad.push(`${what}: 보임 ${JSON.stringify(seen())} — ${JSON.stringify(want)}이어야`);
    };
    const all = ['딴것', '속 나', '속 다'];
    await show(tagDoc(split, [], { pages: [{ name: '가 숨김', hiddenTags: ['가'] }, { name: '보임', hiddenTags: [] }] }));
    tab('tags').click();
    const row = (name: string): HTMLInputElement => document.querySelector<HTMLInputElement>(`#pbody input[data-tag="${name}"]`)!;
    see('처음', all);
    row('가').click();
    see('「가」 끔', ['딴것']);
    row('나').click();
    see('「가」·「나」 끔', []);
    row('가').click();
    see('「나」만 끔', ['속 다']);
    row('나').click();
    see('둘 다 켬', all);
    a.applyPage(0);
    see('장면 「가 숨김」', ['딴것']);
    a.applyPage(1);
    see('장면 「보임」', all);
    await show(tagDoc(split, ['가']));
    see('파일에서 「가」 숨김', ['딴것']);
    a.setAllTagsVisible(true);
    see('「모두 보기」', all);
    expect(bad, bad.join('\n')).toEqual([]);
    expect(uncaught).toEqual([]);
  });
});

describe('508차: 숨긴 그룹을 「분리해서 보기」하면 그 그룹이 보인다(전에는 빈 화면 — STEP 앱 512차 꼴)', () => {
  const node5 = (name: string): number => NODES.indexOf(name);
  const off = (name: string): void => (a.setExpanded(0, true), tab('outline').click(), rowOf(node5(name))!.querySelector('input')!.click());
  const isolate = (name: string): void => {
    a.setExpanded(0, true);
    tab('outline').click();
    rowOf(node5(name))!.click();
    footBtn('분리해서 보기').click();
  };
  /** 넷째 = 분리한 동안 보이는 것, 다섯째 = 푼 뒤(없으면 모두) — 555차: 분리하기 전에 숨긴 것은 풀어도 숨은 채 */
  const ROUTES: [string, string, () => void, string[], string[]?][] = [
    ['그 줄의 체크를 끈 그룹', '딴것', () => off('딴것'), ['딴것']],
    ['바깥 그룹의 체크를 끈 안쪽 그룹', '속 다', () => off('바깥'), ['속 다']],
    ['장면이 숨긴 그룹', '딴것', () => void a.applyPage(0), ['딴것']],
    ['안쪽을 하나씩 모두 숨긴 그룹', '바깥', () => (off('속 나'), off('속 다')), ['속 나', '속 다']],
    ['안쪽 하나만 숨긴 그룹(숨긴 안쪽은 그대로)', '바깥', () => off('속 나'), ['속 다'], ['딴것', '속 다']],
    ['파일에서 숨긴 그룹(숨긴 형상으로 — 푸는 순간 도로 꺼짐)', '숨은 것', () => {}, ['숨은 것']],
  ];
  it.each(ROUTES)('%s', async (_name, name, before, want, after = ['딴것', '속 나', '속 다']) => {
    await show(tagDoc(false, [], { pages: [{ name: '딴것 숨김', hiddenNodes: [1] }] }));
    before();
    isolate(name);
    expect(seen()).toEqual(want);
    expect(noticeText()).toBe('');
    footBtn('분리 풀기').click();
    expect([seen(), a.doc!.showHidden, a.doc!.showHiddenObjects]).toEqual([after, false, false]);
    expect(uncaught).toEqual([]);
  });

  it('태그가 꺼진 그룹: 태그는 그대로 두고 어느 태그인지 알린다 — 그 태그를 켜면 그것만 보인다', async () => {
    await show(tagDoc(false, ['가']));
    isolate('속 다');
    expect(seen()).toEqual([]);
    expect(noticeText()).toContain('가');
    tab('tags').click();
    document.querySelector<HTMLInputElement>('#pbody input[data-tag="가"]')!.click();
    expect(seen()).toEqual(['속 다']);
  });

  it('546차: 태그가 꺼져 3D에 없는 그룹은 구성 탭 줄도 흐리다 — 안쪽 줄 · 찾은 줄까지, 체크는 그대로(전에는 보이는 줄과 같았다)', async () => {
    await show(tagDoc(false));
    a.setExpanded(0, true);
    tab('outline').click();
    const dim = (): string[] => NODES.filter((_, n) => rowOf(n)?.classList.contains('dimmed'));
    expect(dim()).toEqual([]);
    a.setTagVisible('가', false);
    // 「바깥」의 태그가 「가」이고 안쪽은 「나」와 기본 태그
    const inside = ['바깥', '속 나', '속 다'];
    expect(seen()).toEqual(['딴것']);
    expect(dim()).toEqual(inside);
    expect(inside.map((n) => rowOf(node5(n))!.querySelector('input')!.checked)).toEqual(inside.map(() => true));
    const find = (q: string): void => ((a.doc!.outlineQuery = q), a.panel.rerender());
    find('속');
    const found = [...document.querySelectorAll<HTMLElement>('#pbody .search-row')];
    expect(found.map((r) => [NODES[Number(r.dataset.node)], r.classList.contains('dimmed')])).toEqual([['속 나', true], ['속 다', true]]);
    find('');
    a.setTagVisible('가', true);
    expect(dim()).toEqual([]);
    // 기본 태그를 꺼도 안쪽은 바깥 태그를 따른다(「속 다」는 3D에 남는다)
    a.setTagVisible('Layer0', false);
    expect([dim(), seen()]).toEqual([['숨은 것'], ['딴것', '속 나', '속 다']]);
    expect(uncaught).toEqual([]);
  });
});

describe('508차: 형상 없이 글·보조점만 든 태그도 켜고 끌 수 있다(전에는 「비어 있음」으로 막혀 「모두 보기」로도 안 나왔다)', () => {
  it.each([
    ['글', { texts: [{ text: '메모', point: [1, 1, 1], leaderType: 'none', tag: '글만', hidden: false, node: -1 }] }, {}],
    ['보조점', {}, { points: [{ id: 'skp-guide-points-0', positions: Float32Array.from([1, 1, 1]), group: '글만' }] }],
  ] as const)('%s', async (_name, more, scene) => {
    const d0 = tagDoc(false, ['글만'], more);
    const d = createDoc('tag.skp', 1, { scene: { ...d0.scene, ...(scene as unknown as Partial<Scene3d>) }, ms: 1 });
    await show(d);
    tab('tags').click();
    const row = (): HTMLInputElement => document.querySelector<HTMLInputElement>('#pbody input[data-tag="글만"]')!;
    expect([row().disabled, row().checked]).toEqual([false, false]);
    [...document.querySelectorAll<HTMLElement>('#pbody button')].find((b) => b.textContent === '모두 보기')!.click();
    expect([row().checked, d.hiddenTags.has('글만')]).toEqual([true, false]);
    row().click();
    expect(d.hiddenTags.has('글만')).toBe(true);
    // 정말 빈 태그는 그대로
    await show(tagDoc(false));
    tab('tags').click();
    expect(row().disabled).toBe(true);
  });
});

describe('508차: 보기를 바꾸는 길은 모두 장면 재생을 멈추고 「보기를 움직였음」을 같은 뜻으로 적는다', () => {
  const size: [string, PropertyDescriptor | undefined][] = [];
  beforeAll(async () => {
    for (const [k, v] of [['clientWidth', 800], ['clientHeight', 600]] as const) {
      size.push([k, Object.getOwnPropertyDescriptor(HTMLElement.prototype, k)]);
      Object.defineProperty(HTMLElement.prototype, k, { configurable: true, get: () => v });
    }
    const cam = (x: number) => ({ eye: [x, -30, 10], target: [5, 0, 0], up: [0, 0, 1], perspective: true, fovY: 35 });
    await show(tagDoc(false, [], { pages: [{ name: '하나', camera: cam(0) }, { name: '둘', camera: cam(20) }] }));
  });
  afterAll(() => {
    for (const [k, d] of size) if (d) Object.defineProperty(HTMLElement.prototype, k, d);
    else Reflect.deleteProperty(HTMLElement.prototype, k);
  });
  const key = (k: string, code = ''): void => void a.viewer!.canvas.dispatchEvent(new KeyboardEvent('keydown', { key: k, code, bubbles: true, cancelable: true }));
  const btn = (label: string): HTMLElement => [...document.querySelectorAll<HTMLElement>('.toolbar button, .cam-bar button')].find((b) => b.getAttribute('aria-label') === label || b.textContent === label)!;
  const menu = (item: string): void => {
    btn('표준 뷰 메뉴').click();
    [...document.querySelectorAll<HTMLElement>('[role=menu] button')].find((b) => b.textContent!.startsWith(item))!.click();
  };
  const ptr = (el: Element, type: string, x: number, y: number, o: PointerEventInit = {}): void =>
    void el.dispatchEvent(
      Object.defineProperties(new MouseEvent(type, { bubbles: true, cancelable: true, button: 0, buttons: type === 'pointerup' ? 0 : 1, clientX: x, clientY: y, ...o }), {
        pointerId: { value: 1 },
        pointerType: { value: o.pointerType ?? 'mouse' },
      }),
    );
  const cube = (o: PointerEventInit, ...at: [number, number][]): void => {
    const c = a.viewer!.host.querySelector('.v3d-cube')!;
    ptr(c, 'pointerdown', ...at[0]!, o);
    for (const p of at.slice(1)) ptr(c, 'pointermove', ...p, o);
    ptr(c, 'pointerup', ...at.at(-1)!, o);
  };
  const mid = (type: string): void => ptr(a.viewer!.canvas, type, 400, 300, { button: 1, buttons: type === 'pointerup' ? 0 : 4 });
  /** [길, 할 일, 하고 난 뒤 「보기를 움직였음」 — null이면 전 값 그대로, 카메라가 그대로여도 되는 길] */
  const WAYS: [string, () => void, boolean | null][] = [
    ['키 F', () => key('f'), false],
    ['키 1', () => key('1'), false],
    ['도구 막대 「전체 보기」', () => btn('전체 보기 (F)').click(), false],
    ['표준 뷰 메뉴 「위」', () => menu('위'), false],
    ['뷰 큐브 누르기', () => cube({}, [48, 48]), false],
    ['가운데 단추 두 번', () => ['pointerdown', 'pointerup', 'pointerdown', 'pointerup'].forEach(mid), false],
    ['뷰 큐브 끌기', () => cube({}, [48, 48], [60, 52], [80, 56]), true],
    ['표준 뷰 메뉴 「확대」', () => menu('확대'), true],
    ['표준 뷰 메뉴 「모형을 위로」', () => menu('모형을 위로'), true],
    ['「이전 보기」', () => btn('이전 보기(카메라 기록)').click(), true],
    ['「다음 보기」', () => btn('다음 보기(카메라 기록)').click(), true],
    ['나무 줄 두 번 누르기(맞춰 보기)', () => void rowOf(1)!.dispatchEvent(new MouseEvent('dblclick', { bubbles: true })), true],
    ['시야각', () => {
      const r = document.querySelector<HTMLInputElement>('.fov-range')!;
      r.value = r.value === '50' ? '40' : '50';
      r.dispatchEvent(new Event('input', { bubbles: true }));
    }, true],
    ['「평행」', () => btn('평행 투영').click(), null],
    ['「원근」', () => btn('원근 투영').click(), null],
    ['「2점 투시」', () => btn('2점 투시').click(), true],
  ];
  it.each([true, false])('재생을 켠 채 길마다(전에 움직였음 = %s)', async (moved) => {
    const bad: string[] = [];
    tab('outline').click();
    for (const [name, go, want] of WAYS) {
      // 앞 길의 카메라 움직임을 끝내고, 이전·다음 보기는 보기 기록 두 칸을 만든다(멈춤 HISTORY_SETTLE_MS)
      for (const dx of name.endsWith('보기」') && name.startsWith('「') ? [1, 2] : []) {
        a.viewer!.setCamera({ ...a.viewer!.getCamera(), shiftX: 0, shiftY: 0, yaw: 0.4 * dx });
        let k = 0;
        await pump(() => ++k > 2, 1_000);
        settleHistory();
      }
      if (name === '「다음 보기」') btn('이전 보기(카메라 기록)').click();
      a.toggleSlideshow();
      a.userMoved = moved;
      if (!a.sliding) bad.push(`${name}: 재생이 켜지지 않음(시험 틀)`);
      go();
      if (a.sliding) bad.push(`${name}: 장면 재생이 멈추지 않음(다음 장면이 덮음)`);
      if (a.userMoved !== (want ?? moved)) bad.push(`${name}: 「보기를 움직였음」 ${a.userMoved} — ${want ?? moved}이어야`);
      if (a.sliding) a.toggleSlideshow();
    }
    expect(bad, bad.join('\n')).toEqual([]);
    expect(uncaught).toEqual([]);
  });

  it('보기를 바꾸지 않는 누름은 깃발을 건드리지 않는다: 손가락으로 접힌 큐브를 펴는 첫 누름 · 걷는 중 걷기 키(움직임)', () => {
    // 코어는 만들 때 잰 크기(jsdom은 0)로 큐브를 펼지 정한다
    Object.assign(a.viewer!, { cssW: 800, cssH: 600 });
    a.userMoved = true;
    cube({ pointerType: 'touch' }, [48, 48]);
    expect([a.userMoved, (a.viewer as unknown as { viewCubeExpanded: boolean }).viewCubeExpanded], '큐브 펴기').toEqual([true, true]);
    ptr(a.viewer!.canvas, 'pointerdown', 10, 10, { pointerType: 'touch' });
    ptr(a.viewer!.canvas, 'pointerup', 10, 10, { pointerType: 'touch' });
    a.setWalk(true);
    key('w', 'KeyW');
    const walked = a.userMoved;
    a.setWalk(false);
    expect(walked, '걷는 중 W — 시트를 열면 전체 보기로 덮임').toBe(true);
  });

  it('510차: 뷰 큐브의 빈 자리(고를 면·모서리·꼭짓점이 없는 네 구석, 편 손가락 큐브의 윤곽 밖)를 누르면 코어처럼 보기도 깃발도 그대로', () => {
    const v = a.viewer! as unknown as Viewer3d;
    const app = a as unknown as { sceneFit: unknown };
    const bad: string[] = [];
    /** 휴대폰 세로 화면처럼 장면이 시야각을 넓혀 둔 상태(넓힌 1.2 — 장면 0.6)와 확대해 둔 보기 */
    const widen = (): object => {
      v.setCamera({ ...v.getCamera(), fovY: 1.2 });
      const fit = { ref: 1.6, scale: 2, baseFovY: 0.6, projection: 'perspective' as const, fovY: 1.2 };
      app.sceneFit = fit;
      a.userMoved = true;
      return fit;
    };
    const kept = (name: string, fit: object): void => {
      if (!a.userMoved) bad.push(`${name}: 「보기를 움직였음」을 지움(시트 높이가 바뀌면 확대해 둔 보기를 전체 보기로 덮음)`);
      if (v.getCamera().fovY !== 1.2) bad.push(`${name}: 시야각 ${v.getCamera().fovY.toFixed(2)} — 넓힌 1.2 그대로여야(보기가 좁아짐)`);
      if (app.sceneFit !== fit) bad.push(`${name}: 장면 맞춤을 버림(휴대폰을 돌려도 다시 맞추지 않음)`);
    };
    const s = v.viewCubeSize;
    for (const [name, at] of [['왼쪽 위', [1, 1]], ['오른쪽 위', [s - 2, 2]], ['왼쪽 아래', [3, s - 3]], ['오른쪽 아래', [s - 1, s - 1]]] as [string, [number, number]][]) {
      const fit = widen();
      if (cubeHit(cameraBasis(v.getCamera()), cubeLayout(s), ...at)) bad.push(`${name}: 빈 자리가 아님(시험 틀)`);
      cube({}, at);
      kept(`마우스 ${name}`, fit);
    }
    // 큐브 칸을 7화소 눈금으로 훑어: 앱이 표준 뷰로 본 누름(cubePicks — 「움직였음」을 지움) = 코어가 실제로 표준 뷰로 옮긴 누름(setViewDir)
    const moveTo = vi.spyOn(v, 'setViewDir');
    const cam0 = { ...v.getCamera(), yaw: 0.7, pitch: 0.4 };
    app.sceneFit = null;
    let hits = 0;
    for (let x = 0; x < s; x += 7)
      for (let y = 0; y < s; y += 7) {
        v.setCamera(cam0);
        a.userMoved = true;
        moveTo.mockClear();
        const want = cubePicks(v, x, y, false);
        hits += Number(want);
        cube({}, [x, y]);
        if (moveTo.mock.calls.length !== Number(want) || a.userMoved === want) bad.push(`(${x}, ${y}): 코어 표준 뷰 ${moveTo.mock.calls.length}번 · 앱 판정 ${want} · 움직였음 ${a.userMoved}`);
      }
    moveTo.mockRestore();
    if (!(hits > 50 && hits < Math.ceil(s / 7) ** 2 - 50)) bad.push(`눈금 ${hits}칸이 면 — 큐브 안팎을 모두 훑어야(시험 틀)`);
    // 손가락: 접힌 큐브를 펴고(첫 누름) 편 큐브의 윤곽에서 붙는 거리보다 먼 구석을 누르면 코어는 고르지 않고 접는다
    Object.assign(v, { cssW: 800, cssH: 600 });
    const fit = widen();
    cube({ pointerType: 'touch' }, [48, 48]);
    const open = v.viewCubeExpanded;
    cube({ pointerType: 'touch' }, [1, 1]);
    if (!open || v.viewCubeExpanded) bad.push(`손가락: 큐브 ${open ? '' : '펴지지 않음 · '}${v.viewCubeExpanded ? '접히지 않음' : ''}(시험 틀)`);
    kept('손가락 편 큐브의 구석', fit);
    // 고를 것이 있는 자리는 508차 그대로: 넓힌 시야각을 먼저 되돌리고 「움직였음」을 지운다
    widen();
    cube({}, [s / 2, s / 2]);
    if (a.userMoved || app.sceneFit !== null || !(v.getCamera().fovY < 1.2)) bad.push(`가운데 면: ${a.userMoved} · ${String(app.sceneFit)} · ${v.getCamera().fovY} — 508차 그대로여야`);
    expect(bad, bad.join('\n')).toEqual([]);
    expect(uncaught).toEqual([]);
  });
});

describe('509차: 재생 중 사람이 바꾼 것을 다음 장면이 덮지 않는다 — 장면이 기억하는 것이면 재생을 멈추고, 기억하지 않으면 이어 간다', () => {
  type Any = Record<string, any>;
  const app = (): Any => a as unknown as Any;
  const d = (): SkpDoc => a.doc!;
  const btn = (label: string): HTMLElement => [...document.querySelectorAll<HTMLElement>('.toolbar button')].find((b) => b.getAttribute('aria-label') === label)!;
  const more = (item: string): void => {
    document.querySelector<HTMLElement>('.toolbar button[aria-label^="보기 설정"]')!.click();
    [...document.querySelectorAll<HTMLElement>('[role=menu] button')].find((b) => b.textContent!.startsWith(item))!.click();
  };
  const inPanel = (k: string, sel: string, label = ''): void => {
    tab(k).click();
    [...document.querySelectorAll<HTMLElement>(`#pbody ${sel}`)].find((b) => !label || b.textContent === label || b.getAttribute('aria-label') === label)!.click();
  };
  const sections = (): string => JSON.stringify(a.viewer!.sections);
  const nodes = (): string => JSON.stringify([[...d().hiddenNodes], [...d().hiddenOutline]]);
  const tags = (): string => JSON.stringify([[...d().hiddenTags].sort(), [...d().hiddenFolders]]);
  const pickRow = (): void => (tab('outline').click(), rowOf(1)!.click());
  const axisOn = (): void => app().setSectionAxis('x');
  const hide = (): void => (unhide(), void d().hiddenNodes.add(1));
  const unhide = (): void => app().unhideAll();
  /** [길, 할 일, 바뀐 값 읽기, 재생 전에 둘 것] */
  const WAYS: [string, () => void, () => unknown, (() => void)?][] = [
    ['그리기 방식 「와이어프레임」', () => btn('그리기: 와이어프레임').click(), () => app().renderMode],
    ['「좌표축」', () => btn('좌표축 보이기').click(), () => app().axesOn],
    ...(['외곽선', '뒤 모서리', '태그 색', '그림자', '안개'] as const).map((n, i): [string, () => void, () => unknown] => [`보기 설정 「${n}」`, () => more(n), () => app()[['profilesOn', 'backEdgesOn', 'colorByTag', 'shadowsOn', 'fogOn'][i]!]]),
    ['「X축 단면」', () => btn('X축 단면').click(), sections],
    ['단면 위치', () => {
      const r = document.querySelector<HTMLInputElement>('.sec-range')!;
      r.value = r.value === '300' ? '700' : '300';
      r.dispatchEvent(new Event('input', { bubbles: true }));
    }, sections, axisOn],
    ['단면 「뒤집기」', () => btn('자르는 쪽 뒤집기').click(), sections, axisOn],
    ['단면 「채우기」', () => btn('잘린 면 채우기(닫힌 입체 — 파일 스타일의 단면 채우기를 따름)').click(), () => app().sectionFill, axisOn],
    ['「단면 끔」', () => btn('단면 보기 끄기').click(), sections, axisOn],
    ['파일 단면 줄', () => inPanel('tags', '.swatch.sec'), sections],
    ['「파일 단면 모두 끄기」', () => inPanel('tags', 'button', '파일 단면 모두 끄기'), sections, () => (app().setFileSection(null), app().setFileSection(0))],
    ['「글 보기」', () => inPanel('tags', 'input', '글 보기'), () => d().showTexts],
    ['「단면 기호 보기」', () => inPanel('tags', 'input', '단면 기호 보기'), () => d().showSectionPlanes],
    ['태그 체크', () => inPanel('tags', 'input[data-tag="가"]'), tags],
    ['태그 「모두 숨기기」', () => inPanel('tags', 'button', '모두 숨기기'), tags],
    ['태그 폴더', () => app().setFolderVisible(0, d().hiddenFolders.has(0)), tags],
    ['구성 줄 체크', () => (tab('outline').click(), rowOf(1)!.querySelector('input')!.click()), nodes, unhide],
    ['「숨기기」', () => (pickRow(), footBtn('숨기기').click()), nodes, unhide],
    ['「분리해서 보기」', () => (pickRow(), footBtn('분리해서 보기').click()), nodes, unhide],
    ['「모두 보이기」', () => (tab('outline').click(), app().panel.rerender(), footBtn('모두 보이기').click()), nodes, hide],
  ];
  const cam = (x: number): unknown => ({ eye: [x, -30, 10], target: [5, 0, 0], up: [0, 0, 1], perspective: true, fovY: 35 });
  const style = { faceStyle: 'shaded', edges: true, xray: false, profiles: false, backEdges: false, colorByTag: false, axes: true, texts: true, dimensions: true, guides: true, sectionPlanes: true, sectionCuts: true, sectionFill: true, fog: false };
  const open = async (all: boolean): Promise<void> => {
    const keep = all ? { hiddenTags: [], hiddenFolders: [], hiddenNodes: [], sectionPlanes: [], style, shadow: { display: false } } : {};
    await show(
      tagDoc(false, [], {
        pages: [{ name: '하나', camera: cam(0), ...keep }, { name: '둘', camera: cam(20), ...keep }, { name: '재생 밖', includeInAnimation: false, hiddenTags: [], hiddenNodes: [], sectionPlanes: [], style, shadow: { display: false } }],
        tagFolders: [{ name: '폴더', visible: true, parent: -1 }],
        texts: [{ text: '메모', point: [1, 1, 1], leaderType: 'none', tag: 'Layer0', hidden: false, node: -1 }],
        sectionPlanes: [{ name: '가로', plane: [0, 0, -1, 0.5], active: false, tag: 'Layer0', hidden: false, node: -1, size: 2 }],
      }),
    );
  };
  it.each([['다 기억하는 장면', true], ['카메라만 기억하는 장면', false]] as const)('%s', async (_name, all) => {
    const bad: string[] = [];
    await open(all);
    for (const [name, go, read, before] of WAYS) {
      a.toggleSlideshow();
      // 재생이 첫 장면을 건 뒤에 둔다(보기만 — 재생은 그대로 이어지는 중)
      before?.();
      if (!app().sliding) a.toggleSlideshow(), before?.();
      const start = read();
      go();
      const now = read();
      if (Object.is(now, start)) bad.push(`${name}: 바뀐 것이 없음(시험 틀) ${String(start)}`);
      if (app().sliding !== !all) bad.push(`${name}: 재생 ${app().sliding ? '이어짐' : '멈춤'}`);
      if (app().sliding) (a as unknown as { applyPage(i: number, s: boolean): number }).applyPage(d().page === 0 ? 1 : 0, true);
      if (!Object.is(read(), now)) bad.push(`${name}: 다음 장면이 덮음`);
      if (app().sliding) a.toggleSlideshow();
    }
    expect(bad, bad.join('\n')).toEqual([]);
    expect(uncaught).toEqual([]);
  });
});

// ───────────────────────── 514차 ─────────────────────────

/**
 * 실제 해석기로 읽는 합성 SKP: 태그 A(폴더 F 안)·B, 모형 바로 아래 삼각형(B)·그룹 G(A — 안에 삼각형과 글 「in G」)·글 TA(A)·TB(B, 지시선)·T0(태그 없음)·
 * 선형 치수(A, 닫힌 화살)·보조선·보조점(A), 장면 P0(A 숨김)·P1(폴더 F 숨김)·P2(모두 보임 — 숨긴 태그만 기억)
 */
function tagSkp(): SkpDoc {
  const tri = (layer?: number): { vertices: Uint8Array[]; edges: Uint8Array[]; faces: Uint8Array[] } => {
    const o = layer ? { layer } : {};
    return {
      vertices: [vertex(1, 0, 0, 0), vertex(2, 10, 0, 0), vertex(3, 0, 10, 0)],
      edges: [edge(4, 1, 2, o), edge(5, 2, 3, o), edge(6, 3, 1, o)],
      faces: [face(7, [0, 0, 1, 0], [[[4, true], [5, true], [6, true]]], o)],
    };
  };
  const bytes = skpFile(
    modelDat({
      tags: [
        { id: 1, name: 'Layer0' },
        { id: 2, name: 'A' },
        { id: 3, name: 'B' },
      ],
      defaultLayer: 1,
      tagFolders: [{ id: 50, name: 'F', tags: [2] }],
      definitions: [{ name: 'D', entities: entities(60, { ...tri(), extra: [texts([{ id: 61, text: 'in G', point: dimPoint(1, [1, 1, 0]), leaderType: 0 }])] }) }],
      root: entities(undefined, {
        ...tri(3),
        groups: [instance(10, 60, [...IDENTITY13.slice(0, 9), 20, 0, 0, 1], { layer: 2 })],
        extra: [
          texts([
            { id: 20, text: 'TA', point: dimPoint(1, [5, 5, 0]), leaderType: 0, layer: 2 },
            { id: 21, text: 'TB', point: dimPoint(1, [2, 8, 0]), leader: [3, 3, 0], leaderType: 2, layer: 3 },
            { id: 22, text: 'T0', point: dimPoint(1, [8, 1, 0]), leaderType: 0 },
          ]),
          linearDims([{ id: 23, start: dimPoint(1, [0, -5, 0]), end: dimPoint(1, [10, -5, 0]), offset: 1, layer: 2, arrow: 3 }]),
          guideLines([{ id: 24, point: [0, 15, 0], direction: [1, 0, 0], range: [0, 10], layer: 2 }]),
          guidePoints([{ id: 25, point: [3, 3, 3], layer: 2 }]),
        ],
      }),
      pages: {
        list: [
          { id: 70, name: 'P0', flags: 0x20, tags: [2] },
          { id: 71, name: 'P1', flags: 0x20, folders: [50] },
          { id: 72, name: 'P2', flags: 0x20 },
        ],
      },
    }),
  );
  return createDoc('tags514.skp', bytes.length, { scene: skpToScene(bytes, { name: 'tags514.skp', outline: true }), ms: 1 });
}

describe('514차: 같은 일을 하는 길은 같은 화면 — 태그 끄기(태그 체크·폴더 체크·장면 탭·장면 재생), 표준 뷰(키·메뉴·뷰 큐브)', () => {
  type Any = Record<string, any>;
  const app = (): Any => a as unknown as Any;
  const size: [string, PropertyDescriptor | undefined][] = [];
  beforeAll(() => {
    // 라벨·뷰 큐브는 화면 크기가 있어야 놓인다(jsdom은 0)
    for (const [k, v] of [['clientWidth', 800], ['clientHeight', 600]] as const) {
      size.push([k, Object.getOwnPropertyDescriptor(HTMLElement.prototype, k)]);
      Object.defineProperty(HTMLElement.prototype, k, { configurable: true, get: () => v });
    }
  });
  afterAll(() => {
    for (const [k, d] of size) if (d) Object.defineProperty(HTMLElement.prototype, k, d);
    else Reflect.deleteProperty(HTMLElement.prototype, k);
  });
  const frame = async (): Promise<void> => {
    let n = 0;
    await pump(() => ++n > 3, 5_000);
  };

  it('태그: 태그 체크 = 장면 탭 = 장면 재생(A 숨김), 폴더 체크 = 장면 탭(폴더 F 숨김) — 3D 항목·글 라벨·치수 끝 표시·패널 체크가 같고, 되돌리면 처음과 같다', async () => {
    await show(tagSkp());
    tab('tags').click();
    const d = (): SkpDoc => a.doc!;
    const look = async (): Promise<{ view: string; panel: string }> => {
      await frame();
      const ids = [...d().scene.meshes.map((m) => m.id), ...d().scene.lines.map((l) => l.id), ...(d().scene.points ?? []).map((p) => p.id)];
      const view = JSON.stringify({
        items: ids.filter((id) => a.viewer!.isVisible(id)),
        labels: a.labels!.placements.map((p) => a.labels!.itemList[p.item]!.text).sort(),
        marks: app().marks.drawnCount,
      });
      const panel = JSON.stringify(
        [...document.querySelectorAll<HTMLInputElement>('#pbody input[data-tag], #pbody input[data-folder]')].map((c) => `${c.dataset.tag ?? `폴더 ${c.dataset.folder}`}:${c.checked}:${!!c.closest('.dimmed')}`),
      );
      return { view, panel };
    };
    const check = (sel: string): void => document.querySelector<HTMLInputElement>(`#pbody ${sel}`)!.click();
    const page = (i: number): void => document.querySelector<HTMLElement>(`.scene-tab[data-page="${i}"]`)!.click();
    const base = await look();
    const bad: string[] = [];
    // 장면 재생: P2에서 ▶ → 다음 장면 P0을 건 뒤 멈춘다
    const play = (): void => (page(2), document.querySelector<HTMLElement>('.scene-play')!.click());
    const stop = (): void => void (app().sliding && document.querySelector<HTMLElement>('.scene-play')!.click());
    const GROUPS: [string, [string, () => void, () => void][]][] = [
      [
        'A 숨김',
        [
          ['태그 체크 A', () => check('input[data-tag="A"]'), () => check('input[data-tag="A"]')],
          ['장면 탭 P0', () => page(0), () => page(2)],
          ['장면 재생 → P0', play, () => (stop(), page(2))],
        ],
      ],
      [
        '폴더 F 숨김',
        [
          ['폴더 체크 F', () => check('input[data-folder="0"]'), () => check('input[data-folder="0"]')],
          ['장면 탭 P1', () => page(1), () => page(2)],
        ],
      ],
    ];
    const views: string[] = [];
    for (const [group, routes] of GROUPS) {
      let first: { view: string; panel: string } | null = null;
      for (const [name, go, back] of routes) {
        go();
        const got = await look();
        if (app().sliding) stop();
        if (got.view === base.view) bad.push(`${group} · ${name}: 화면이 그대로(시험 틀)`);
        if (first && got.view !== first.view) bad.push(`${group} · ${name}: 화면 ${got.view} — 첫 길 ${first.view}`);
        if (first && got.panel !== first.panel) bad.push(`${group} · ${name}: 패널 ${got.panel} — 첫 길 ${first.panel}`);
        first ??= got;
        back();
        const again = await look();
        if (again.view !== base.view || again.panel !== base.panel) bad.push(`${group} · ${name}: 되돌린 뒤 ${again.view} ${again.panel}`);
      }
      views.push(first!.view);
    }
    // 폴더 F에는 태그 A만 들어 있어 두 무리의 화면도 같다(패널은 A 체크가 꺼진 꼴과 흐린 꼴로 다르다)
    if (views[0] !== views[1]) bad.push(`A 숨김 ${views[0]} — 폴더 F 숨김 ${views[1]}`);
    expect(JSON.parse(views[0]!).labels).toEqual(['T0', 'TB']);
    expect(bad, bad.join('\n')).toEqual([]);
    expect(uncaught).toEqual([]);
  });

  it('표준 뷰: 키 · 표준 뷰 메뉴 · 뷰 큐브가 보통 · 걷기 · 2점 투시 · 평행 · 측정 중에 같은 카메라와 도구 상태를 남긴다', async () => {
    await show(tagSkp());
    const v = (): Viewer3d => a.viewer! as unknown as Viewer3d;
    const key = (k: string): void => void a.viewer!.canvas.dispatchEvent(new KeyboardEvent('keydown', { key: k, bubbles: true, cancelable: true }));
    const btn = (label: string): HTMLElement => [...document.querySelectorAll<HTMLElement>('.toolbar button, .cam-bar button')].find((b) => b.getAttribute('aria-label') === label || b.textContent === label)!;
    const menu = (item: string): void => {
      btn('표준 뷰 메뉴').click();
      [...document.querySelectorAll<HTMLElement>('[role=menu] button')].find((b) => b.textContent!.startsWith(item))!.click();
    };
    const ptr = (el: Element, type: string, x: number, y: number): void =>
      void el.dispatchEvent(
        Object.defineProperties(new MouseEvent(type, { bubbles: true, cancelable: true, button: 0, buttons: type === 'pointerup' ? 0 : 1, clientX: x, clientY: y }), {
          pointerId: { value: 1 },
          pointerType: { value: 'mouse' },
        }),
      );
    /** 지금 카메라의 뷰 큐브에서 그 방향(면 가운데)을 고르는 자리를 눌러 본다 */
    const cube = (dir: readonly number[]): boolean => {
      const s = v().viewCubeSize;
      const b = cameraBasis(v().getCamera());
      for (let x = 0; x < s; x++)
        for (let y = 0; y < s; y++) {
          const hit = cubeHit(b, cubeLayout(s), x, y);
          if (!hit || hit.dir.some((c, i) => Math.abs(c - dir[i]!) > 1e-9)) continue;
          const el = a.viewer!.host.querySelector('.v3d-cube')!;
          ptr(el, 'pointerdown', x, y);
          ptr(el, 'pointerup', x, y);
          return true;
        }
      return false;
    };
    const r = (x: number | undefined): number => Math.round((x ?? 0) * 1e4) / 1e4;
    const state = async (): Promise<string> => {
      await frame();
      const c = v().getCamera();
      const pressed = (label: string): string | null => btn(label)?.getAttribute('aria-pressed') ?? null;
      return JSON.stringify({
        camera: [r(c.yaw), r(c.pitch), c.projection, r(c.distance), r(c.shiftX), r(c.shiftY), r(c.fovY), ...c.target.map(r)],
        walking: app().walking,
        navigation: v().navigation,
        twoPoint: app().twoPointOn,
        userMoved: a.userMoved,
        sceneFit: !!app().sceneFit,
        measuring: !!app().measureTool?.active,
        pressed: ['걷기', '원근 투영', '평행 투영', '2점 투시'].map(pressed),
      });
    };
    const start = async (mode: string): Promise<void> => {
      if (app().walking) app().setWalk(false);
      if (app().twoPointOn) app().setTwoPoint(false);
      app().setMeasureMode(null);
      app().setProjection('perspective');
      v().setCamera({ ...v().getCamera(), yaw: 0.7, pitch: mode === 'twoPoint' ? 0.1 : 0.4, shiftX: 0, shiftY: 0 });
      a.userMoved = true;
      if (mode === 'walk') app().setWalk(true);
      if (mode === 'twoPoint') app().setTwoPoint(true);
      if (mode === 'ortho') app().setProjection('orthographic');
      if (mode === 'measure') app().setMeasureMode('distance');
      await frame();
    };
    const VIEWS: [string, string, string, number[], number][] = [
      ['위', '5', '위', [0, 0, 1], Math.PI / 2],
      ['앞', '1', '앞', [0, -1, 0], 0],
    ];
    const bad: string[] = [];
    for (const mode of ['plain', 'walk', 'twoPoint', 'ortho', 'measure'])
      for (const [name, k, item, dir, pitch] of VIEWS) {
        // 2점 투시(앙각 0)에서는 큐브의 윗면이 보이지 않아 누를 수 없다
        if (mode === 'twoPoint' && dir[2]) continue;
        await start(mode);
        key(k);
        const byKey = await state();
        await start(mode);
        menu(item);
        const byMenu = await state();
        await start(mode);
        if (!cube(dir)) bad.push(`${mode} · ${name}: 큐브에서 그 면을 찾지 못함(시험 틀)`);
        const byCube = await state();
        if (Math.abs(v().getCamera().pitch - pitch) > 1e-6) bad.push(`${mode} · ${name}: 앙각 ${v().getCamera().pitch}(시험 틀)`);
        if (byMenu !== byKey) bad.push(`${mode} · ${name}: 메뉴 ${byMenu} — 키 ${byKey}`);
        if (byCube !== byKey) bad.push(`${mode} · ${name}: 큐브 ${byCube} — 키 ${byKey}`);
      }
    await start('plain');
    expect(bad, bad.join('\n')).toEqual([]);
    expect(uncaught).toEqual([]);
  });
});

/** 517차: 면 셋 — 앞 A·뒤 B / 앞 A만 / 앞 없음·뒤 B(B는 뒷면에만 쓰여 재질 목록에서 A 뒤) */
function matModel(): Model {
  const sq = (x: number): [number, number, number][] => [[x, 0, 0], [x + 10, 0, 0], [x + 10, 10, 0], [x, 10, 0]];
  return {
    materials: [
      { name: 'A빨강', rgb: [200, 0, 0] },
      { name: 'B파랑', rgb: [0, 0, 200] },
    ],
    root: {
      pts: [...sq(0), ...sq(20), ...sq(40)],
      faces: [
        { loops: [[0, 1, 2, 3]], mat: 0, back: 1 },
        { loops: [[4, 5, 6, 7]], mat: 0 },
        { loops: [[8, 9, 10, 11]], back: 1 },
      ],
    },
  };
}

describe('517차: 같은 면의 재질 — 3D에서 면을 골라도, 재질 탭에서 재질을 골라도 같다(SketchUp 엔티티 정보는 면의 앞·뒷면 재질을 따로 보인다)', () => {
  it.each([
    ['2021+', vffOf],
    ['2020 이하', mfcOf],
  ] as const)('%s 꼴: 면마다 「재질」은 앞면, 「뒷면 재질」은 앞과 다른 뒷면 — 재질 탭에서 고른 재질이 강조하는 그물과 같은 면들', async (_name, write) => {
    const bytes = write(matModel());
    await show(createDoc('mat517.skp', bytes.length, { scene: skpToScene(bytes, { name: 'mat517.skp', outline: true, extras: true }), ms: 1 }));
    const d = a.doc!;
    a.setPickMode('face');
    const rows = (): Record<string, string> => {
      const out: Record<string, string> = {};
      for (const dt of document.querySelectorAll('#pbody dl dt')) out[dt.textContent ?? ''] = dt.nextElementSibling?.textContent ?? '';
      return out;
    };
    /** 3D에서 그 그물의 면을 눌러 고른 뒤 선택 탭의 재질 두 칸 */
    const byPick = new Map<string, [string | undefined, string | undefined]>();
    for (const m of d.scene.meshes) {
      a.onPick({ id: m.id, kind: 'mesh', index: 0 } as Pick3d);
      a.showEntityTab();
      await settle();
      expect(a.doc!.selection?.kind).toBe('face');
      const r = rows();
      byPick.set(m.id, [r['재질'], r['뒷면 재질']]);
    }
    // 면마다 그물 하나(앞·뒷면 재질이 서로 달라 묶음이 갈린다) — 왼쪽(x)부터 면 0·1·2
    const minX = (id: string): number => Math.min(...d.scene.meshes.find((m) => m.id === id)!.positions.filter((_, i) => i % 3 === 0));
    expect([...byPick].sort(([p], [q]) => minX(p) - minX(q)).map(([, two]) => two)).toEqual([
      ['A빨강', 'B파랑'],
      ['A빨강', undefined],
      ['기본 재질', 'B파랑'],
    ]);
    // 재질 탭에서 재질을 고르면 강조하는 그물 = 3D에서 고른 면의 재질 두 칸 가운데 하나가 그 재질인 그물
    for (const name of ['A빨강', 'B파랑']) {
      a.select({ kind: 'material', name });
      await settle();
      const lit = [...(a.doc!.selection ? selectionIds(a.doc!, a.doc!.selection) : [])].sort();
      const picked = [...byPick].filter(([, two]) => two.includes(name)).map(([id]) => id).sort();
      expect(lit).toEqual(picked);
    }
    expect(uncaught).toEqual([]);
  });
});

/**
 * 518차: 면 여섯 — 앞 A·뒤 B / 앞 A만 / 앞 없음·뒤 B / 앞 C·뒤 C / 앞 B만 / 앞 A·뒤 D(B는 뒷면 둘·앞면 하나, D는 뒷면에만,
 * C는 한 면의 두 쪽 — 해석기는 앞과 같은 뒷면을 따로 세지 않는다)
 */
function mat518(): Model {
  const sq = (x: number): [number, number, number][] => [[x, 0, 0], [x + 10, 0, 0], [x + 10, 10, 0], [x, 10, 0]];
  return {
    materials: [
      { name: 'A빨강', rgb: [200, 0, 0] },
      { name: 'B파랑', rgb: [0, 0, 200] },
      { name: 'C초록', rgb: [0, 160, 0] },
      { name: 'D노랑', rgb: [220, 200, 0] },
    ],
    root: {
      pts: [...sq(0), ...sq(20), ...sq(40), ...sq(60), ...sq(80), ...sq(100)],
      faces: [
        { loops: [[0, 1, 2, 3]], mat: 0, back: 1 },
        { loops: [[4, 5, 6, 7]], mat: 0 },
        { loops: [[8, 9, 10, 11]], back: 1 },
        { loops: [[12, 13, 14, 15]], mat: 2, back: 2 },
        { loops: [[16, 17, 18, 19]], mat: 1 },
        { loops: [[20, 21, 22, 23]], mat: 0, back: 3 },
      ],
    },
  };
}

describe('518차: 같은 재질의 면 수 — 재질 탭 줄과 선택 탭(정보 줄·한 줄 설명)이 같은 수(앞면 「면 n」·뒷면 「뒷면 n」)', () => {
  it.each([
    ['2021+', vffOf],
    ['2020 이하', mfcOf],
  ] as const)('%s 꼴: 앞·뒷면에 쓴 재질을 골라도 선택 탭이 재질 탭 줄과 같은 수(전에는 앞면 수만 — 뒷면에만 쓴 재질은 「면 0」)', async (_name, write) => {
    const bytes = write(mat518());
    await show(createDoc('mat518.skp', bytes.length, { scene: skpToScene(bytes, { name: 'mat518.skp', outline: true, extras: true }), ms: 1 }));
    const rows = (): Record<string, string> => {
      const out: Record<string, string> = {};
      for (const dt of document.querySelectorAll('#pbody dl dt')) out[dt.textContent ?? ''] = dt.nextElementSibling?.textContent ?? '';
      return out;
    };
    const got: Record<string, [string, string, string]> = {};
    for (const name of ['A빨강', 'B파랑', 'C초록', 'D노랑']) {
      tab('tags').click();
      await settle();
      const list = document.querySelector<HTMLElement>(`#pbody .prow.pick[data-sel="m:${name}"] .count`)?.textContent ?? '(줄 없음)';
      a.select({ kind: 'material', name });
      a.showEntityTab();
      await settle();
      const r = rows();
      const info = [r['면'] !== undefined ? `면 ${r['면']}` : '', r['뒷면'] !== undefined ? `뒷면 ${r['뒷면']}` : ''].filter(Boolean).join(' · ');
      got[name] = [list, info, selectionText(a.doc!, a.doc!.selection)];
    }
    expect(got).toEqual({
      A빨강: ['면 3', '면 3', '재질 A빨강 · 면 3'],
      B파랑: ['면 1 · 뒷면 2', '면 1 · 뒷면 2', '재질 B파랑 · 면 1 · 뒷면 2'],
      C초록: ['면 1', '면 1', '재질 C초록 · 면 1'],
      D노랑: ['뒷면 1', '뒷면 1', '재질 D노랑 · 뒷면 1'],
    });
    expect(uncaught).toEqual([]);
  });
});

/** 518차: 가로 1,000 mm · 세로 500 mm 판 하나(파일은 인치)와 단위 설정(UnitsOptions — LengthUnit·LengthFormat·LengthPrecision) */
function unitModel(unit: number, format: number, precision: number): Model {
  const L = 1000 / 25.4;
  const W = 500 / 25.4;
  return {
    root: { pts: [[0, 0, 0], [L, 0, 0], [L, W, 0], [0, W, 0]], faces: [{ loops: [[0, 1, 2, 3]] }] },
    options: [['UnitsOptions', [['LengthUnit', { i32: unit }], ['LengthFormat', { i32: format }], ['LengthPrecision', { i32: precision }]]]],
  };
}

describe('518차: 측정 도구의 길이 글과 정보 탭 단위(단위·단위 형식)가 같은 모형에서 같은 단위', () => {
  const size: [string, PropertyDescriptor | undefined][] = [];
  beforeAll(() => {
    // 측정 도구의 화면 점은 보기 크기가 있어야 잡힌다(jsdom은 0)
    for (const [k, v] of [['clientWidth', 800], ['clientHeight', 600]] as const) {
      size.push([k, Object.getOwnPropertyDescriptor(HTMLElement.prototype, k)]);
      Object.defineProperty(HTMLElement.prototype, k, { configurable: true, get: () => v });
    }
  });
  afterAll(() => {
    for (const [k, d] of size) if (d) Object.defineProperty(HTMLElement.prototype, k, d);
    else Reflect.deleteProperty(HTMLElement.prototype, k);
  });
  /**
   * [이름, LengthUnit, LengthFormat, LengthPrecision, 정보 탭 「단위」, 「단위 형식」, 「범위 크기」 단위, 줄자 글(1,000 mm)] — SketchUp 단위 칸 값(0 인치·1 피트·2 mm·3 cm·4 m·5 야드,
   * 0 십진·1 건축·2 공학·3 분수). 「범위 크기」는 좌표 글이라 「단위」 줄이 적은 좌표 단위(다르면 「· 좌표 …」, 같으면 모형 단위)로 쓴다(267·507차 — 0.1 mm 눈금)
   */
  const CASES: [string, number, number, number, string, string, string, string][] = [
    ['십진 인치', 0, 0, 2, 'in', '인치 · 십진 · 소수 2자리', 'in', '거리 ~ 39.37"'],
    ['십진 피트', 1, 0, 2, 'ft · 좌표 in', '피트 · 십진 · 소수 2자리', 'in', "거리 ~ 3.28'"],
    ['십진 mm', 2, 0, 0, 'mm', 'mm · 십진 · 소수 0자리', 'mm', '거리 1000 mm'],
    ['십진 cm', 3, 0, 1, 'cm · 좌표 mm', 'cm · 십진 · 소수 1자리', 'mm', '거리 100.0 cm'],
    ['십진 m', 4, 0, 3, 'm', 'm · 십진 · 소수 3자리', 'm', '거리 1.000 m'],
    ['십진 야드', 5, 0, 2, 'yd · 좌표 in', '야드 · 십진 · 소수 2자리', 'in', '거리 ~ 1.09 yd'],
    ['건축', 0, 1, 4, 'in', '건축(피트·인치·분수) · 1/16"', 'in', '거리 ~ 3\' 3 3/8"'],
    ['공학', 1, 2, 2, 'ft · 좌표 in', '공학(소수 피트) · 소수 2자리', 'in', "거리 ~ 3.28'"],
    ['분수', 0, 3, 3, 'in', '분수 인치 · 1/8"', 'in', '거리 ~ 39 3/8"'],
  ];
  it.each([
    ['2021+', vffOf],
    ['2020 이하', mfcOf],
  ] as const)('%s 꼴: 단위 설정 아홉 — 줄자로 잰 1,000 mm 글이 정보 탭의 단위·단위 형식과 같은 단위', async (_name, write) => {
    const app = a as unknown as Inner & { setMeasureMode(m: 'tape' | null): void; measureTool: { keyHover(x: number, y: number): string; keyPlace(shift: boolean): string } | null };
    const got: string[] = [];
    const want: string[] = [];
    for (const [name, unit, format, precision, unitRow, formatRow, boxUnit, tape] of CASES) {
      const bytes = write(unitModel(unit, format, precision));
      await show(createDoc(`unit518-${unit}-${format}.skp`, bytes.length, { scene: skpToScene(bytes, { name: 'unit518.skp', outline: true }), ms: 1 }));
      tab('info').click();
      await settle();
      const row = (k: string): string => [...document.querySelectorAll('#pbody .prop-row')].find((x) => x.querySelector('.k')?.textContent === k)?.querySelector('.v')?.textContent ?? '(없음)';
      const info = [row('단위'), row('단위 형식'), row('범위 크기').replace(/^.* /, '')];
      // 줄자: 판의 두 끝점(장면 좌표 — 범위 최소, 최소 + 가로)을 키보드 가상 커서로 찍는다. 가짜 WebGL은 화면 고르기를 못 해 그 자리 추정(끝점)만 대역으로 준다(267차 꼴)
      app.setMeasureMode('tape');
      let n = 0;
      await pump(() => ++n > 3, 5_000);
      const b = a.doc!.scene.bounds!;
      const tool = app.measureTool!;
      let cur: number[] = b.min;
      const snapAt = vi.spyOn(tool as unknown as { snapAt(): unknown }, 'snapAt').mockImplementation(() => ({ kind: 'endpoint', point: [...cur], label: '끝점' }));
      const said: string[] = [];
      try {
        for (const p of [b.min, [b.max[0], b.min[1], b.min[2]]]) {
          cur = p;
          tool.keyHover(400, 300);
          said.push(tool.keyPlace(false));
        }
      } finally {
        snapAt.mockRestore();
      }
      app.setMeasureMode(null);
      await settle();
      got.push(`${name}: ${info.join(' | ')} | ${said[1]!.replace(/ \(.*$/, '')}`);
      want.push(`${name}: ${unitRow} | ${formatRow} | ${boxUnit} | ${tape}`);
    }
    expect(got).toEqual(want);
    expect(uncaught).toEqual([]);
  });
});

/** 518차: 판 하나(100 × 100인치)와 단면 평면 둘 — A(x = 50, 태그 Layer0), B(y = 50, 태그 「단면 태그」) — 장면 「A 숨김」은 단면 A를 숨긴다 */
function secModel(): Model {
  return {
    layers: [{ name: 'Layer0' }, { name: '단면 태그' }],
    root: {
      pts: [[0, 0, 0], [100, 0, 0], [100, 100, 0], [0, 100, 0]],
      faces: [{ loops: [[0, 1, 2, 3]] }],
      sections: [
        { plane: [1, 0, 0, -50], name: '단면 A', symbol: 'A' },
        { plane: [0, 1, 0, -50], name: '단면 B', symbol: 'B', layer: 1 },
      ],
    },
    pages: [
      { name: 'A 숨김', hidden: [{ kind: 'section', index: 0 }] },
      { name: '모두', hidden: [] },
    ],
  };
}

describe('518차: 단면 기호 글(「A」 등) — 기호 화살 끝에 보이고, 단면 기호 보이기·태그·장면 숨김을 기호 선분과 함께 따른다', () => {
  type Any = Record<string, any>;
  const app = (): Any => a as unknown as Any;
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
  /** 그림 틀을 돌린 뒤 화면에 놓인 단면 기호 글과, 기호 선분 묶음이 보이는지 */
  async function look(): Promise<string> {
    let n = 0;
    await pump(() => ++n > 3, 5_000);
    const d = a.doc!;
    const items = app().labels.itemList as { text: string; kind: string }[];
    const texts = (app().labels.placements as { item: number }[]).filter((p) => items[p.item]!.kind === 'section').map((p) => items[p.item]!.text).sort();
    const lines = d.scene.lines.filter((l) => d.annotationKind.get(l.id) === 'sectionPlanes' && a.viewer!.isVisible(l.id)).length;
    return `${texts.join('') || '없음'} · 기호 선분 ${lines}`;
  }

  it.each([
    ['2021+', vffOf],
    ['2020 이하', mfcOf],
  ] as const)('%s 꼴: 기호마다 글 둘, 끄고 켜기·태그·장면이 기호 선분과 같은 때 숨는다(전에는 기호 글이 화면 어디에도 없었다)', async (_name, write) => {
    const bytes = write(secModel());
    await show(createDoc('sec518.skp', bytes.length, { scene: skpToScene(bytes, { name: 'sec518.skp', outline: true }), ms: 1 }));
    const d = a.doc!;
    // 해석기: 기호 글·자리 둘(화살 끝 너머 — 남는 쪽)
    const metaPlanes = d.sectionPlanesRaw as { symbol?: string; symbolAt?: number[][]; plane: number[] }[];
    expect(metaPlanes.map((p) => p.symbol)).toEqual(['A', 'B']);
    for (const p of metaPlanes) for (const q of p.symbolAt!) expect(p.plane[0]! * q[0]! + p.plane[1]! * q[1]! + p.plane[2]! * q[2]! + p.plane[3]!).toBeGreaterThan(0);
    // 543차부터 전체 보기는 단면 기호를 빼고 맞춰 기호 끝이 화면 밖일 수 있다 — 글 넷이 다 화면에 들게 두 배로 물러난 자리에서 본다
    await look();
    const cam = a.viewer!.getCamera();
    a.viewer!.setCamera({ ...cam, distance: cam.distance * 2 });
    const seen: string[] = [await look()];
    app().setAnnotationVisible('sectionPlanes', false);
    seen.push(await look());
    app().setAnnotationVisible('sectionPlanes', true);
    seen.push(await look());
    app().setTagVisible('단면 태그', false);
    seen.push(await look());
    app().setTagVisible('단면 태그', true);
    seen.push(await look());
    a.applyPage(0);
    seen.push(await look());
    a.applyPage(1);
    seen.push(await look());
    expect(seen).toEqual(['AABB · 기호 선분 2', '없음 · 기호 선분 0', 'AABB · 기호 선분 2', 'AA · 기호 선분 1', 'AABB · 기호 선분 2', 'BB · 기호 선분 1', 'AABB · 기호 선분 2']);
    expect(uncaught).toEqual([]);
  });
});

/** 519차: 판 하나 · 그룹 G((200, 0) — 태그 「G태그」, 안에 단면 「G」) · 컴포넌트 K 둘((0, 200)·(50, 200) — 정의 안 단면 「K」) · 장면 「G 숨김」(G 인스턴스)·「모두」 */
function grpSecModel(): Model {
  const sq = (s: number): [number, number, number][] => [[0, 0, 0], [s, 0, 0], [s, s, 0], [0, s, 0]];
  const T = (x: number, y: number): number[] => [1, 0, 0, 0, 1, 0, 0, 0, 1, x, y, 0, 1];
  return {
    layers: [{ name: 'Layer0' }, { name: 'G태그' }],
    defs: [
      { name: 'G정의', kind: 'group', ents: { pts: sq(10), faces: [{ loops: [[0, 1, 2, 3]] }], sections: [{ plane: [1, 0, 0, -5], name: '단면 G', symbol: 'G' }] } },
      { name: 'K정의', kind: 'component', ents: { pts: sq(10), faces: [{ loops: [[0, 1, 2, 3]] }], sections: [{ plane: [0, 1, 0, -5], name: '단면 K', symbol: 'K' }] } },
    ],
    root: {
      pts: sq(100),
      faces: [{ loops: [[0, 1, 2, 3]] }],
      insts: [
        { kind: 'group', def: 0, m: T(200, 0), name: 'G', layer: 1 },
        { kind: 'component', def: 1, m: T(0, 200), name: 'K1' },
        { kind: 'component', def: 1, m: T(50, 200), name: 'K2' },
      ],
    },
    pages: [
      { name: 'G 숨김', hidden: [{ kind: 'instance', index: 0 }] },
      { name: '모두', hidden: [] },
    ],
  };
}

describe('519차: 그룹 안 단면의 기호 글 — 그룹을 숨기는 길마다 기호 선분과 함께 숨고, 그림 저장에도 화면과 같은 글(「글·치수·측정 넣기」를 꺼도)', () => {
  type Any = Record<string, any>;
  const app = (): Any => a as unknown as Any;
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
  const foot = (label: string): HTMLElement => [...document.querySelectorAll<HTMLElement>('.pfoot button')].find((b) => b.textContent === label)!;
  const check = (n: number): HTMLInputElement => rowOf(n)!.querySelector('input')!;
  /** 실제 그림 저장(renderExport — 앱의 exportContext)이 2D 문맥에 쓴 글. 3D 그림·완성 그림은 대역(가짜 WebGL은 화소를 내지 않는다) */
  async function exported(overlays: boolean): Promise<string> {
    const { renderExport } = await import('../../src/app/exporter');
    const v = a.viewer as unknown as Any;
    const shot = v.toBlob;
    v.toBlob = async () => new Blob([new Uint8Array(8)], { type: 'image/png' });
    const drawn: string[] = [];
    const getContext = HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext = function (this: HTMLCanvasElement, type: string, ...rest: unknown[]) {
      if (type !== '2d') return (getContext as (...x: unknown[]) => unknown).call(this, type, ...rest);
      const g = fake2d() as unknown as Any;
      return new Proxy(g, { get: (t, k) => (k === 'fillText' ? (s: string) => void drawn.push(s) : t[k as string]), set: (t, k, val) => ((t[k as string] = val), true) });
    } as typeof getContext;
    const toBlob = HTMLCanvasElement.prototype.toBlob;
    HTMLCanvasElement.prototype.toBlob = function (cb: BlobCallback) {
      cb(new Blob([new Uint8Array(8)], { type: 'image/png' }));
    } as typeof toBlob;
    vi.stubGlobal('createImageBitmap', async () => ({ width: 800, height: 600, close() {} }));
    try {
      await renderExport(app().exportContext(), { ratio: 1, transparent: false, overlays });
    } finally {
      HTMLCanvasElement.prototype.getContext = getContext;
      HTMLCanvasElement.prototype.toBlob = toBlob;
      v.toBlob = shot;
    }
    return drawn.sort().join('') || '없음';
  }
  /** 화면의 단면 기호 글 · 보이는 기호 선분 묶음 수 · 그림 저장(넣기 켬 · 끔)의 글 */
  async function look(): Promise<string> {
    let n = 0;
    await pump(() => ++n > 3, 5_000);
    const d = a.doc!;
    const items = app().labels.itemList as { text: string; kind: string }[];
    const texts = (app().labels.placements as { item: number }[]).filter((p) => items[p.item]!.kind === 'section').map((p) => items[p.item]!.text).sort();
    const lines = d.scene.lines.filter((l) => d.annotationKind.get(l.id) === 'sectionPlanes' && a.viewer!.isVisible(l.id)).length;
    return `${texts.join('') || '없음'} · 선분 ${lines} · 그림 ${await exported(true)} · 넣기 끔 ${await exported(false)}`;
  }

  it.each([
    ['2021+', vffOf],
    ['2020 이하', mfcOf],
  ] as const)('%s 꼴: 숨기기 단추 · 나무 체크 · 분리해서 보기 · 태그 · 장면 — 화면 글 = 그림 저장 글(전에는 넣기를 끄면 기호 글만 빠졌다)', async (_name, write) => {
    const bytes = write(grpSecModel());
    await show(createDoc('grpsec519.skp', bytes.length, { scene: skpToScene(bytes, { name: 'grpsec519.skp', outline: true }), ms: 1 }));
    tab('outline').click();
    await settle();
    // 해석기: 기호 자리는 놓인 자리(세계 좌표 — G는 (200, 0) 옆, K는 인스턴스마다). 544차부터 기호 사각형의 긴 변 끝(판 한 변 10 + 여유 0.7씩)
    expect((a.doc!.sectionPlanesRaw as { symbol: string; symbolAt: number[][] }[]).map((p) => `${p.symbol}@${Math.round(p.symbolAt[0]![0]!)},${Math.round(p.symbolAt[0]![1]!)}`)).toEqual(['G@209,11', 'K@-1,209', 'K@49,209']);
    const all = 'GGKKKK · 선분 2 · 그림 GGKKKK · 넣기 끔 GGKKKK';
    const noG = 'KKKK · 선분 1 · 그림 KKKK · 넣기 끔 KKKK';
    const seen: [string, string][] = [['처음', await look()]];
    const G = node('G');
    const K1 = node('K1');
    const step = async (name: string, act: () => void | Promise<void>): Promise<void> => {
      await act();
      await settle();
      seen.push([name, await look()]);
    };
    await step('G 숨기기', () => (a.select({ kind: 'node', index: G }), settle().then(() => foot('숨기기').click())));
    await step('모두 보이기', () => foot('모두 보이기').click());
    await step('G 체크 끔', () => check(G).click());
    await step('G 체크 켬', () => check(G).click());
    await step('K1 숨기기', () => (a.select({ kind: 'node', index: K1 }), settle().then(() => foot('숨기기').click())));
    await step('모두 보이기 ', () => foot('모두 보이기').click());
    await step('K1 분리', () => (a.select({ kind: 'node', index: K1 }), settle().then(() => foot('분리해서 보기').click())));
    await step('분리 풀기', () => (foot('분리 풀기').click(), a.select(null)));
    await step('G태그 끔', () => app().setTagVisible('G태그', false));
    await step('G태그 켬', () => app().setTagVisible('G태그', true));
    await step('장면 G 숨김', () => void a.applyPage(0));
    await step('장면 모두', () => void a.applyPage(1));
    await step('단면 기호 끔', () => app().setAnnotationVisible('sectionPlanes', false));
    await step('단면 기호 켬', () => app().setAnnotationVisible('sectionPlanes', true));
    expect(seen).toEqual([
      ['처음', all],
      ['G 숨기기', noG],
      ['모두 보이기', all],
      ['G 체크 끔', noG],
      ['G 체크 켬', all],
      ['K1 숨기기', 'GGKK · 선분 2 · 그림 GGKK · 넣기 끔 GGKK'],
      ['모두 보이기 ', all],
      ['K1 분리', 'KK · 선분 1 · 그림 KK · 넣기 끔 KK'],
      ['분리 풀기', all],
      ['G태그 끔', noG],
      ['G태그 켬', all],
      ['장면 G 숨김', noG],
      ['장면 모두', all],
      ['단면 기호 끔', '없음 · 선분 0 · 그림 없음 · 넣기 끔 없음'],
      ['단면 기호 켬', all],
    ]);
    expect(uncaught).toEqual([]);
  });

  it('결정(앞뒤 같은 재질): 재질 탭 줄의 「면 n」 + 「뒷면 n」 = 그 재질을 고를 때 강조하는 면 수 — 앞뒤에 같은 C를 칠한 면은 「면 1」 하나(두 꼴)', async () => {
    const bad: string[] = [];
    for (const [form, write] of [['2021+', vffOf], ['2020 이하', mfcOf]] as const) {
      const bytes = write(mat518());
      await show(createDoc('mat519.skp', bytes.length, { scene: skpToScene(bytes, { name: 'mat519.skp', outline: true, extras: true }), ms: 1 }));
      for (const name of ['A빨강', 'B파랑', 'C초록', 'D노랑']) {
        tab('tags').click();
        await settle();
        const list = document.querySelector<HTMLElement>(`#pbody .prow.pick[data-sel="m:${name}"] .count`)?.textContent ?? '';
        const counted = [...list.matchAll(/\d+/g)].reduce((n, m) => n + Number(m[0]), 0);
        a.select({ kind: 'material', name });
        await settle();
        // 면마다 네모 하나(삼각형 둘)
        const d = a.doc!;
        const lit = [...selectionIds(d, d.selection!)].reduce((n, id) => n + (d.scene.meshes.find((m) => m.id === id)?.indices?.length ?? 0) / 6, 0);
        if (counted !== lit) bad.push(`${form} ${name}: 목록 「${list}」 ≠ 강조한 면 ${lit}`);
      }
    }
    expect(bad).toEqual([]);
    expect(uncaught).toEqual([]);
  });
});

// ───────────────────────── 522차 ─────────────────────────

describe('522차: 분리를 푸는 길은 같은 상태 — 「분리 풀기」를 고른 것을 지운 뒤(3D 빈 곳 누름 · Esc · 고른 줄 다시 누름) 눌러도, 나무 체크로 숨긴 것을 모두 켜도', () => {
  const node5 = (name: string): number => NODES.indexOf(name);
  const isolate = (name: string): void => {
    a.setExpanded(0, true);
    tab('outline').click();
    rowOf(node5(name))!.click();
    footBtn('분리해서 보기').click();
  };
  const esc = (): void => void a.viewer!.canvas.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true }));
  const ROUTES: [string, (name: string) => void][] = [
    ['고른 채(대조)', () => {}],
    ['3D 빈 곳을 눌러 고른 것을 지운 뒤', () => a.onPick(null)],
    ['Esc로 고른 것을 지운 뒤', esc],
    ['나무에서 고른 줄을 다시 눌러 지운 뒤', (name) => rowOf(node5(name))!.click()],
  ];
  it.each(ROUTES)('%s', async (_name, clear) => {
    const bad: string[] = [];
    // 「숨은 것」은 파일에서 숨긴 그룹 — 분리하며 켠 「숨긴 형상 보기」도 풀면 도로 끈다(508차)
    for (const name of ['딴것', '숨은 것']) {
      await show(tagDoc(false));
      isolate(name);
      await settle();
      clear(name);
      await settle();
      const sel = a.doc!.selection;
      const label = footBtn('분리 풀기')?.textContent ?? null;
      footBtn('분리 풀기')?.click();
      await settle();
      const got = JSON.stringify({ seen: seen(), isolated: (a as unknown as { isolated: boolean }).isolated, ghost: a.doc!.showHidden || a.doc!.showHiddenObjects, iso: footBtn('분리 풀기')?.textContent ?? null });
      const want = JSON.stringify({ seen: ['딴것', '속 나', '속 다'], isolated: false, ghost: false, iso: null });
      if (label !== '분리 풀기') bad.push(`${name}: 고른 것을 지운 뒤 「분리 풀기」 단추 없음(시험 틀)`);
      if (got !== want) bad.push(`${name}(고른 것 ${sel ? sel.kind : '없음'}): 「분리 풀기」 뒤 ${got}`);
    }
    expect(bad, bad.join('\n')).toEqual([]);
    expect(uncaught).toEqual([]);
  });

  it('555차: 풀면 분리하기 전 그대로 — 먼저 숨긴 것 · 장면이 숨긴 것 · 분리한 동안 숨긴 것은 숨은 채이고 「모두 보이기」가 모두 보인다(전에는 분리를 풀기만 해도 모두 나타났다)', async () => {
    const press = async (label: string): Promise<void> => (footBtn(label).click(), settle());
    const check = (name: string): void => (a.setExpanded(0, true), tab('outline').click(), rowOf(node5(name))!.querySelector('input')!.click());
    const bad: string[] = [];
    const see = (what: string, want: string[], on: boolean): void => {
      const got = [seen(), (a as unknown as { isolated: boolean }).isolated];
      if (JSON.stringify(got) !== JSON.stringify([want, on])) bad.push(`${what}: ${JSON.stringify(got)} — ${JSON.stringify([want, on])}이어야`);
    };
    for (const split of [true, false]) {
      const doc = async (): Promise<unknown> => show(tagDoc(split, [], { pages: [{ name: '딴것 숨김', hiddenNodes: [1] }] }, true, true));
      const rest = ['바깥', '딴것', '속 나', '속 다'];
      await doc();
      check('딴것');
      isolate('속 다');
      see('딴것을 숨기고 속 다 분리', ['속 다'], true);
      await press('분리 풀기');
      see('풀기', rest.filter((n) => n !== '딴것'), false);
      await press('모두 보이기');
      see('모두 보이기', rest, false);
      // 세 번 되풀이해도 같다
      a.select(null);
      for (let i = 0; i < 3; i++) {
        isolate('속 나');
        await press('분리 풀기');
        a.select(null);
      }
      see('세 번 분리했다 풀기', rest, false);
      await doc();
      a.applyPage(0);
      isolate('속 다');
      await press('분리 풀기');
      see('장면이 숨긴 딴것', rest.filter((n) => n !== '딴것'), false);
      await doc();
      isolate('바깥');
      check('속 나');
      see('분리한 동안 속 나를 숨김', ['바깥', '속 다'], true);
      await press('분리 풀기');
      see('풀면 속 나만 숨은 채', ['바깥', '딴것', '속 다'], false);
      // 먼저 숨긴 것이 남아도, 분리가 숨긴 것을 체크로 모두 켜면 분리는 끝난다
      await doc();
      check('딴것');
      isolate('바깥');
      document.querySelector<HTMLInputElement>('#pbody input[data-outline="0"]')!.click();
      if (split) check('숨은 것');
      else for (const n of [...a.doc!.hiddenNodes].filter((x) => x !== 1)) rowOf(n)!.querySelector('input')!.click();
      see('체크로 모두 켬', rest.filter((n) => n !== '딴것'), false);
    }
    expect(bad, bad.join('\n')).toEqual([]);
    expect(uncaught).toEqual([]);
  });

  it('555차: 벽이 바로 든 「방」 안에 「의자」 하나뿐인 모형 — 의자를 분리하고 고른 것을 지워도 「분리 풀기」가 남고, 의자를 껐다 켜도 벽은 숨은 채다', async () => {
    const plate: SkpEntities = { ...nothing(), points: Float64Array.from([0, 0, 0, 0, 1, 0, 0, 1, 1, 0, 0, 1]), faces: facesFrom([{ loops: [[0, 1, 2, 3]], normal: [1, 0, 0], flags: 0, loopEdges: [[0, 1, 2, 3]] }]), edges: edgesFrom([0, 1, 2, 3].map((j) => ({ a: j, b: (j + 1) % 4, flags: 0 }))) };
    const inst = (definition: number, x: number, name: string): SkpInstance => ({ definition, matrix: at(x), flags: 0, kind: 'group', name });
    const definitions = new Map<number, SkpDefinition>([
      [10, { id: 10, name: '의자', kind: 'group', entities: plate }],
      [11, { id: 11, name: '방', kind: 'group', entities: { ...plate, instances: [inst(10, 2, '의자')] } }],
    ]);
    const model: SkpModel = { materials: new Map(), layers: new Map([[1, 'Layer0']]), defaultLayer: 1, definitions, root: { ...nothing(), instances: [inst(11, 0, '방')] }, counts: { vertices: 0, edges: 0, faces: 2, instances: 2 }, warnings: [] };
    for (const split of [true, false]) {
      const p = buildSceneParts(model, new Map(), 1, { outline: true, extras: true, ...(split ? {} : { maxSplitItems: 1 }) });
      const scene: Scene3d = { name: 't', units: 'inch', meshes: p.meshes, lines: p.lines, meta: { tree: p.tree, outline: p.outline, faceRuns: p.faceRuns, tagStats: p.tags, extraItems: p.extras }, ...(p.bounds ? { bounds: p.bounds } : {}) };
      await show(createDoc('room.skp', 1, { scene, ms: 1 }));
      const t = a.doc!.tree!;
      const shown = (): string[] =>
        [0, 1].filter((n) => [...t.runItem].some((item, r) => {
          const id = a.doc!.scene.meshes[item]?.id;
          const start = t.runStart[r]!;
          return t.runNode[r] === n && !!id && a.viewer!.isVisible(id) && !a.hiddenRanges.get(item)?.some((x) => x.start <= start && start < x.start + x.count);
        })).map((n) => nodeName(t, n));
      expect(shown()).toEqual(['방', '의자']);
      a.setExpanded(0, true);
      tab('outline').click();
      rowOf(1)!.click();
      footBtn('분리해서 보기').click();
      expect(shown()).toEqual(['의자']);
      a.select(null);
      const chair = (): HTMLInputElement => rowOf(1)!.querySelector('input')!;
      chair().click();
      chair().click();
      expect(shown()).toEqual(['의자']);
      footBtn('분리 풀기').click();
      expect([shown(), footBtn('분리 풀기')]).toEqual([['방', '의자'], undefined]);
    }
    expect(uncaught).toEqual([]);
  });

  it('555차: 안쪽 그룹을 분리하면 바깥 그룹에 바로 든 형상도 숨는다(전에는 남아 「고른 것만 보입니다」가 아니었다) — 바깥 그룹을 껐다 켜거나 풀면 다시 보인다', async () => {
    const bad: string[] = [];
    for (const split of [true, false]) {
      await show(tagDoc(split, [], {}, true, true));
      const all = seen();
      if (!all.includes('바깥')) bad.push('바깥에 바로 든 판이 없음(시험 틀)');
      for (const name of ['속 나', '속 다']) {
        isolate(name);
        if (JSON.stringify(seen()) !== JSON.stringify([name])) bad.push(`${name} 분리(나눔 ${split}): ${JSON.stringify(seen())}`);
        // 맞춰 볼 범위도 고른 것만
        const b = (a.viewer as unknown as { fitBounds: { min: number[]; max: number[] } }).fitBounds;
        const x = name === '속 나' ? 2 : 4;
        if (Math.abs(b.min[0]! - x) > 1e-6 || Math.abs(b.max[0]! - x) > 1e-6) bad.push(`${name} 분리: 맞춤 범위 ${b.min[0]}~${b.max[0]}`);
        footBtn('분리 풀기').click();
        if (JSON.stringify(seen()) !== JSON.stringify(all)) bad.push(`${name} 풀기: ${JSON.stringify(seen())}`);
      }
      isolate('속 나');
      const row = (): HTMLInputElement => rowOf(0)!.querySelector('input')!;
      row().click();
      if (seen().length) bad.push(`바깥을 끔: ${JSON.stringify(seen())}`);
      row().click();
      if (JSON.stringify(seen()) !== JSON.stringify(['바깥', '속 나'])) bad.push(`바깥을 다시 켬: ${JSON.stringify(seen())}`);
    }
    expect(bad, bad.join('\n')).toEqual([]);
    expect(uncaught).toEqual([]);
  });

  it('분리한 뒤 나무 체크로 숨긴 것을 모두 다시 켠 길도 「분리 풀기」와 같은 상태 — 다음 누름이 다시 분리한다', async () => {
    const bad: string[] = [];
    for (const name of ['딴것', '속 다']) {
      const state = (): string => JSON.stringify({ seen: seen(), isolated: (a as unknown as { isolated: boolean }).isolated, btn: footBtn('분리 풀기')?.textContent ?? footBtn('분리해서 보기')?.textContent ?? null });
      await show(tagDoc(false));
      isolate(name);
      await settle();
      footBtn('분리 풀기').click();
      await settle();
      const byButton = state();
      await show(tagDoc(false));
      isolate(name);
      await settle();
      const hidden = [...a.doc!.hiddenNodes];
      if (!hidden.length) bad.push(`${name}: 분리가 숨긴 노드 없음(시험 틀)`);
      a.setExpanded(0, true);
      for (const n of hidden) rowOf(n)!.querySelector('input')!.click();
      await settle();
      const byChecks = state();
      if (byChecks !== byButton) bad.push(`${name}: 체크로 모두 켬 ${byChecks} — 「분리 풀기」 ${byButton}`);
    }
    expect(bad, bad.join('\n')).toEqual([]);
    expect(uncaught).toEqual([]);
  });

  /**
   * 528차(522차가 세지 않은 것 — 합성 모형에 바로 놓인 형상이 없었음): 분리는 모형에 바로 놓인 형상(나무 탭 맨 위 「모형에 바로 놓인 형상」 줄 — hiddenOutline)도 숨기고,
   * 그 줄 체크를 나무 노드 체크와 함께 모두 다시 켜면(어느 차례든) 「분리 풀기」와 같은 상태 — 바로 놓인 형상도 다시 보이고 다음 누름이 다시 분리한다
   */
  it('분리가 숨긴 바로 놓인 형상(나무의 loose 줄)도 체크로 켜는 길 — 노드 먼저·loose 줄 먼저 모두 「분리 풀기」와 같은 상태', async () => {
    const bad: string[] = [];
    const looseSeen = (): boolean => {
      const d = a.doc!;
      const t = d.tree!;
      let on = false;
      t.runItem.forEach((item, r) => {
        const id = d.scene.meshes[item]?.id;
        const start = t.runStart[r]!;
        if (t.runNode[r] === -1 && id && a.viewer!.isVisible(id) && !a.hiddenRanges.get(item)?.some((x) => x.start <= start && start < x.start + x.count)) on = true;
      });
      return on;
    };
    const state = (): string =>
      JSON.stringify({ seen: seen(), loose: looseSeen(), isolated: (a as unknown as { isolated: boolean }).isolated, btn: footBtn('분리 풀기')?.textContent ?? footBtn('분리해서 보기')?.textContent ?? null });
    for (const name of ['딴것', '속 다'])
      for (const looseFirst of [false, true]) {
        const at = `${name}(${looseFirst ? 'loose 줄 먼저' : '노드 먼저'})`;
        await show(tagDoc(false, [], {}, true));
        const start = state();
        if (!start.includes('"loose":true')) bad.push(`${at}: 처음부터 바로 놓인 형상이 안 보임(시험 틀) ${start}`);
        isolate(name);
        await settle();
        const loose = a.doc!.outline.findIndex((r) => r.kind === 'loose');
        if (loose < 0 || !a.doc!.hiddenOutline.has(loose) || looseSeen()) bad.push(`${at}: 분리가 바로 놓인 형상을 숨기지 않음 ${state()}`);
        footBtn('분리 풀기').click();
        await settle();
        const byButton = state();
        await show(tagDoc(false, [], {}, true));
        isolate(name);
        await settle();
        const hidden = [...a.doc!.hiddenNodes];
        a.setExpanded(0, true);
        const looseBox = (): HTMLInputElement | null => tree().querySelector<HTMLInputElement>(`input[data-outline="${loose}"]`);
        if (!looseBox()) bad.push(`${at}: 나무 탭에 바로 놓인 형상 줄 체크 없음`);
        if (looseFirst) looseBox()?.click();
        for (const n of hidden) rowOf(n)!.querySelector('input')!.click();
        if (!looseFirst) looseBox()?.click();
        await settle();
        const byChecks = state();
        if (byChecks !== byButton) bad.push(`${at}: 체크로 모두 켬 ${byChecks} — 「분리 풀기」 ${byButton}`);
      }
    expect(bad, bad.join('\n')).toEqual([]);
    expect(uncaught).toEqual([]);
  });
});

describe('549차: 정보 탭 — 장면의 그림자 설정과 셈의 뜻', () => {
  const at = (month: number, day: number, hour: number): number => Date.UTC(2026, month - 1, day, hour) / 1000;
  const seoul: Shadow = { time: at(12, 22, 12), city: 'Seoul', country: 'Korea', lon: 126.978, lat: 37.5665, tz: 9, north: [0, 1, 0], light: 80, dark: 45, display: true };
  /** 네모 하나짜리 정의를 셋 놓고 뿌리에 네모 하나 — 한 번 센 면 2, 놓인 것마다 센 면 4 */
  const quad = { pts: [[0, 0, 0], [10, 0, 0], [10, 10, 0], [0, 10, 0]] as [number, number, number][], faces: [{ loops: [[0, 1, 2, 3]] }] };
  const put = (x: number): number[] => [1, 0, 0, 0, 1, 0, 0, 0, 1, x, 0, 0, 1];
  const model: Model = {
    layers: [{ name: 'Layer0' }],
    defs: [{ name: '판', kind: 'component', ents: quad }],
    root: { ...quad, insts: [20, 40, 60].map((x) => ({ kind: 'component' as const, def: 0, m: put(x), name: `판 ${x}` })) },
    shadow: seoul,
    pages: [
      { name: '여름', shadow: { ...seoul, time: at(6, 21, 8) }, transition: 0 },
      { name: '끔', shadow: { ...seoul, display: false }, transition: 0 },
      { name: '시드니', shadow: { ...seoul, time: at(6, 21, 12), city: 'Sydney', country: 'Australia', lon: 151.2093, lat: -33.8688, tz: 10, north: [0.5, Math.sqrt(0.75), 0] }, transition: 0 },
      { name: '카메라만', camera: { eye: [0, -100, 50], target: [0, 0, 0], up: [0, 0, 1] }, transition: 0 },
    ],
  };
  type Lit = { shadowsOn: boolean; setShadows(on: boolean): void };
  const cell = (name: string): string | undefined => [...document.querySelectorAll('#pbody .prop-row')].find((r) => r.querySelector('dt')?.textContent === name)?.querySelector('dd')?.textContent ?? undefined;
  const cells = (): (string | undefined)[] => ['그림자 날짜·시각', '그림자 보이기', '장소', '시간대', '북쪽 각', '해 고도·방위', '그림자를 정한 장면'].map(cell);
  const open = async (format: 'vff' | 'mfc'): Promise<void> => {
    const bytes = format === 'vff' ? vffOf(model) : mfcOf(model);
    await show(createDoc(`sun549-${format}.skp`, bytes.length, { scene: skpToScene(bytes, { name: 'sun549.skp', outline: true }), ms: 1 }));
    a.setPanelOpen(true);
    tab('info').click();
    await settle();
  };

  it.each(['vff', 'mfc'] as const)('%s: 장면을 고르면 그 장면의 날짜·시각·장소·켜짐·해, 그림자를 기억하지 않는 장면은 그대로', async (format) => {
    await open(format);
    expect(cells()).toEqual(['2026-12-22 12:00', '켬', 'Seoul, Korea', 'UTC+9', undefined, '28.6° · 172°', undefined]);
    a.applyPage(0);
    await settle();
    expect(cells()).toEqual(['2026-06-21 08:00', '켬', 'Seoul, Korea', 'UTC+9', undefined, '30.6° · 82.7°', '여름']);
    a.applyPage(1);
    await settle();
    expect(cells()).toEqual(['2026-12-22 12:00', '끔', 'Seoul, Korea', 'UTC+9', undefined, '28.6° · 172°', '끔']);
    a.applyPage(2);
    await settle();
    const sydney = ['2026-06-21 12:00', '켬', 'Sydney, Australia', 'UTC+10', '30°', '32.7° · 359.2°', '시드니'];
    expect(cells()).toEqual(sydney);
    a.applyPage(3);
    await settle();
    expect(cells()).toEqual(sydney);
    expect(uncaught).toEqual([]);
  });

  it('정보 탭을 연 채 그림자를 끄고 켜면 「그림자 보이기」가 따른다', async () => {
    await open('vff');
    const lit = a as unknown as Lit;
    lit.setShadows(false);
    await settle();
    expect([lit.shadowsOn, cell('그림자 보이기')]).toEqual([false, '끔']);
    lit.setShadows(true);
    await settle();
    expect([lit.shadowsOn, cell('그림자 보이기')]).toEqual([true, '켬']);
  });

  it.each(['vff', 'mfc'] as const)('%s: 정보·선택 탭의 면 2(한 번 센 수)와 태그 탭의 면 4(놓인 것마다)를 뜻과 함께', async (format) => {
    await open(format);
    const note = '면·모서리·인스턴스는 같은 정의를 여러 번 놓아도 한 번만 센 수입니다.';
    const text = (): string => document.getElementById('pbody')!.textContent!;
    expect([cell('면'), cell('인스턴스'), cell('컴포넌트 정의')]).toEqual(['2', '3', '1']);
    expect(text()).toContain(note);
    tab('entity').click();
    await settle();
    expect(cell('면')).toBe('2');
    expect(text()).toContain(note);
    tab('tags').click();
    await settle();
    expect(text()).toContain('면 4');
    expect(text()).not.toContain(note);
  });
});

describe('550차: 재질 탭·선택 탭의 재질 값과 그림자가 없는 까닭', () => {
  type V3 = [number, number, number];
  const sq = (x: number): V3[] => [[x, 0, 0], [x + 10, 0, 0], [x + 10, 10, 0], [x, 10, 0]];
  const tex = (width: number, height: number): { file: string; width: number; height: number; avg: V3 } => ({ file: 'a.png', width, height, avg: [160, 80, 60] });
  /** 뿌리 네모 넷(재질 없음·빨강·옅은 유리·벽돌) + 놓지 않은 정의에만 쓴 재질·쓰지 않는 재질 둘 — 파일의 재질은 여섯 */
  const model: Model = {
    layers: [{ name: 'Layer0' }],
    materials: [
      { name: '빨강', rgb: [200, 30, 30] },
      { name: '옅은 유리', rgb: [30, 30, 200], opacity: 0.05 },
      { name: '벽돌', rgb: [160, 80, 60], texture: tex(10, 5) },
      { name: '놓지 않은 것에만', rgb: [250, 250, 10] },
      { name: '안 쓰는 색', rgb: [10, 200, 10], opacity: 0.35 },
      { name: '안 쓰는 무늬', rgb: [90, 90, 90], texture: tex(3, 3) },
    ],
    defs: [{ name: '놓지 않음', kind: 'component', ents: { pts: sq(0), faces: [{ loops: [[0, 1, 2, 3]], mat: 3 }] } }],
    root: {
      pts: [...sq(0), ...sq(20), ...sq(40), ...sq(60)],
      faces: [undefined, 0, 1, 2].map((mat, i) => ({ loops: [[0, 1, 2, 3].map((v) => v + 4 * i)], ...(mat === undefined ? {} : { mat }) })),
    },
    options: [['UnitsOptions', [['LengthUnit', { i32: 3 }], ['LengthFormat', { i32: 0 }], ['LengthPrecision', { i32: 1 }]]]],
  };
  const open = async (m: Model, format: 'vff' | 'mfc'): Promise<void> => {
    const bytes = format === 'vff' ? vffOf(m) : mfcOf(m);
    await show(createDoc(`mat550-${format}.skp`, bytes.length, { scene: skpToScene(bytes, { name: 'mat550.skp', outline: true, extras: true }), ms: 1 }));
    a.setPanelOpen(true);
  };
  const cell = (name: string): string | undefined => [...document.querySelectorAll('#pbody .prop-row')].find((r) => r.querySelector('dt')?.textContent === name)?.querySelector('dd')?.textContent ?? undefined;

  it.each(['vff', 'mfc'] as const)('%s: 그린 면이 없는 재질도 「면 0」으로 나오고, 제목의 수가 정보 탭 「재질」과 같다', async (format) => {
    await open(model, format);
    tab('info').click();
    await settle();
    expect(cell('재질')).toBe('6');
    tab('tags').click();
    await settle();
    const rows = [...document.querySelectorAll<HTMLElement>('#pbody .prow.pick[data-sel^="m:"]')];
    expect(rows.map((r) => [r.querySelector('.name')!.textContent, r.querySelector('.count')!.textContent])).toEqual([
      ['기본 재질', '면 1'],
      ['벽돌', '면 1'],
      ['빨강', '면 1'],
      ['옅은 유리', '면 1'],
      ['놓지 않은 것에만', '면 0'],
      ['안 쓰는 무늬', '면 0'],
      ['안 쓰는 색', '면 0'],
    ]);
    expect([...document.querySelectorAll('#pbody h3, #pbody h4')].map((h) => h.textContent)).toContain('재질 6개');
    const row = (name: string): HTMLElement => rows.find((r) => r.querySelector('.name')!.textContent === name)!;
    expect(row('안 쓰는 색').title).toBe('안 쓰는 색: 보이는 면에 쓰지 않은 재질');
    expect(row('빨강').title).toBe('빨강 — 누르면 이 재질의 면을 강조합니다');
    // 입힌 면이 없으니 「평균색으로 그렸다」고 말하지 않는다
    expect([...row('안 쓰는 무늬').querySelectorAll('.chip')].map((c) => c.textContent)).toEqual(['무늬']);
    expect([...row('벽돌').querySelectorAll('.chip')].map((c) => c.textContent)).toEqual(['무늬 · 평균색']);
    expect(uncaught).toEqual([]);
  });

  it.each(['vff', 'mfc'] as const)('558차 %s: 모서리만 있는 태그·그룹의 줄은 「모서리 n」(전에는 「면 0」이라 빈 것과 같아 보였다), 면이 있으면 전처럼 면 수, 빈 태그는 「비어 있음」', async (format) => {
    const at = (x: number): number[] => [1, 0, 0, 0, 1, 0, 0, 0, 1, x, 0, 0, 1];
    await open({
      layers: ['Layer0', '선만', '면과 선', '빈 태그'].map((name) => ({ name })),
      defs: [
        { name: '축선', kind: 'group', ents: { pts: sq(0), loose: [[0, 1], [1, 2], [2, 3]], edge: () => ({ layer: 1 }) } },
        { name: '판', kind: 'group', ents: { pts: sq(0), faces: [{ loops: [[0, 1, 2, 3]], layer: 2 }], edge: () => ({ layer: 2 }) } },
      ],
      root: { insts: [{ kind: 'group', def: 0, name: '축선', m: at(0) }, { kind: 'group', def: 1, name: '판', m: at(20) }] },
    }, format);
    tab('tags').click();
    await settle();
    const tags = [...document.querySelectorAll<HTMLElement>('#pbody [data-tagrow]')].map((r) => [r.dataset.tagrow, r.querySelector('.count')!.textContent, r.title]);
    expect(tags.slice(1)).toEqual([
      ['선만', '모서리 3', '선만: 면 0 · 모서리 3'],
      ['면과 선', '면 1', '면과 선: 면 1 · 모서리 4'],
      ['빈 태그', '비어 있음', '빈 태그: 그릴 것이 없는 태그'],
    ]);
    tab('outline').click();
    await settle();
    const rows = (): (string | null)[][] => [...document.querySelectorAll<HTMLElement>('#pbody [data-node]')].map((r) => [r.querySelector('.name')!.firstChild!.textContent, r.querySelector('.count')!.textContent]);
    expect(rows()).toEqual([['축선', '모서리 3'], ['판', '면 1']]);
    // 고른 것 설명도 같은 수
    document.querySelector<HTMLElement>('#pbody [data-node="0"]')!.click();
    await settle();
    expect(selectionText(a.doc!, a.doc!.selection)).toMatch(/축선.* · 모서리 3$/);
    expect(uncaught).toEqual([]);
  });

  it('재질 줄에 초점을 두고 고르면, 아래 띠(고른 것)를 그린 뒤에 그 줄을 보이게 굴린다(전에는 띠가 생기며 초점 줄이 가려졌다)', async () => {
    await open(model, 'vff');
    tab('tags').click();
    await settle();
    const base = Element.prototype.scrollIntoView;
    const seen: [string | undefined, boolean][] = [];
    Element.prototype.scrollIntoView = function (this: HTMLElement) {
      seen.push([this.dataset.sel, !document.querySelector<HTMLElement>('.pfoot')!.hidden]);
    };
    try {
      const row = document.querySelector<HTMLElement>('#pbody [data-sel="m:안 쓰는 색"]')!;
      row.focus();
      row.click();
      expect([seen, document.activeElement === row]).toEqual([[['m:안 쓰는 색', true]], true]);
      // 초점이 다른 데 있으면(3D에서 고름) 목록을 굴리지 않는다
      seen.length = 0;
      document.getElementById('ptab-tags')!.focus();
      a.select({ kind: 'material', name: '빨강' });
      expect(seen).toEqual([]);
    } finally {
      Element.prototype.scrollIntoView = base;
    }
  });

  it.each(['vff', 'mfc'] as const)('%s: 선택 탭은 파일의 불투명도와 무늬 한 장의 크기를 적는다', async (format) => {
    await open(model, format);
    const got: Record<string, (string | undefined)[]> = {};
    for (const m of model.materials!) {
      a.select({ kind: 'material', name: m.name });
      a.showEntityTab();
      await settle();
      got[m.name] = ['면', '색', '불투명도', '무늬', '무늬 크기'].map(cell);
    }
    expect(got).toEqual({
      빨강: ['1', 'RGB 200, 30, 30', undefined, undefined, undefined],
      '옅은 유리': ['1', 'RGB 30, 30, 200', '5 %(3D는 15 %)', undefined, undefined],
      벽돌: ['1', 'RGB 160, 80, 60', undefined, '그림 재질(3D는 평균색)', '25.4 cm × 12.7 cm'],
      '놓지 않은 것에만': ['0', 'RGB 250, 250, 10', undefined, undefined, undefined],
      '안 쓰는 색': ['0', 'RGB 10, 200, 10', '35 %', undefined, undefined],
      '안 쓰는 무늬': ['0', 'RGB 90, 90, 90', undefined, undefined, '~ 7.6 cm × ~ 7.6 cm'],
    });
    expect(uncaught).toEqual([]);
  });

  it.each(['vff', 'mfc'] as const)('%s: 해가 떠 있는데 파일이 면에 드리우는 그림자를 껐으면 그 까닭을 적는다', async (format) => {
    const seoul: Shadow = { time: Date.UTC(2026, 11, 22, 12) / 1000, city: 'Seoul', country: 'Korea', lon: 126.978, lat: 37.5665, tz: 9, north: [0, 1, 0], light: 80, dark: 45, display: true };
    const why = '파일에서 면에 드리우는 그림자를 꺼 두어 그림자를 그리지 않습니다.';
    const night = '이 시각에는 해가 지평선 아래에 있어 그림자를 그리지 않습니다.';
    const text = async (shadow: Shadow): Promise<[boolean, boolean]> => {
      await open({ ...model, shadow }, format);
      tab('info').click();
      await settle();
      const t = document.getElementById('pbody')!.textContent!;
      return [t.includes(why), t.includes(night)];
    };
    expect(await text({ ...seoul, onFaces: false })).toEqual([true, false]);
    // 땅에만 껐으면 면 그림자는 그대로 보인다, 끈 그림자·밤에는 다른 까닭
    expect(await text({ ...seoul, onFaces: true, onGround: false })).toEqual([false, false]);
    expect(await text({ ...seoul, onFaces: false, display: false })).toEqual([false, false]);
    expect(await text({ ...seoul, onFaces: false, time: Date.UTC(2026, 11, 22, 1) / 1000 })).toEqual([false, true]);
  });
});

describe('551차: 장면의 단면·넓이와 부피·색을 바꾼 무늬', () => {
  type Pt = [number, number, number];
  const RING = [[0, 3, 2, 1], [4, 5, 6, 7], [0, 1, 5, 4], [3, 7, 6, 2], [0, 4, 7, 3], [1, 2, 6, 5]];
  /** 10 × 20 × 30인치 상자(넓이 2200, 부피 6000) — flip번째 면은 뒤집고, 열린 상자는 바닥이 없다 */
  const box = (flip = -1, open = false): NonNullable<Model['defs']>[number]['ents'] => ({
    pts: [[0, 0, 0], [10, 0, 0], [10, 20, 0], [0, 20, 0], [0, 0, 30], [10, 0, 30], [10, 20, 30], [0, 20, 30]] as Pt[],
    faces: RING.map((l, i) => ({ loops: [i === flip ? [...l].reverse() : l] })).slice(open ? 1 : 0),
  });
  const put = (x: number, [sx, sy, sz] = [1, 1, 1]): number[] => [sx!, 0, 0, 0, sy!, 0, 0, 0, sz!, x, 0, 0, 1];
  const open = async (m: Model, format: 'vff' | 'mfc'): Promise<void> => {
    const bytes = format === 'vff' ? vffOf(m) : mfcOf(m);
    await show(createDoc(`m551-${format}.skp`, bytes.length, { scene: skpToScene(bytes, { name: 'm551.skp', outline: true, extras: true }), ms: 1 }));
    a.setPanelOpen(true);
  };
  const cell = (name: string): string | undefined => [...document.querySelectorAll('#pbody .prop-row')].find((r) => r.querySelector('dt')?.textContent === name)?.querySelector('dd')?.textContent ?? undefined;

  const look = (planes: boolean, cuts: boolean): NonNullable<Model['render']> => ({ mode: 2, background: [255, 255, 255], foreground: [0, 0, 0], front: [255, 255, 255], back: [150, 160, 170], sections: { planes, cuts } });
  const pages: NonNullable<Model['pages']> = [
    { name: '단면 A', sections: [{ index: 0 }] },
    { name: '단면 B', sections: [{ index: 1 }] },
    { name: '단면 없음', sections: [] },
    { name: '자르기 끔', render: look(true, false) },
    { name: '자르기 켬', render: look(true, true) },
    { name: '끔과 B', render: look(true, false), sections: [{ index: 1 }] },
    { name: '켬과 A', render: look(true, true), sections: [{ index: 0 }] },
    { name: '빈 장면' },
  ].map((p) => ({ ...p, transition: 0 }));
  const cutModel = (cuts: boolean): Model => ({
    layers: [{ name: 'Layer0' }],
    root: { ...box(), sections: [{ plane: [0, 0, -1, 15], name: 'A', symbol: 'A', active: true }, { plane: [0, -1, 0, 12], name: 'B', symbol: 'B' }] },
    render: look(true, cuts),
    pages,
  });
  const names = (): string => a.doc!.fileSections.map((i) => a.doc!.sectionPlanes.find((s) => s.index === i)!.name).join();

  it.each([['vff', true], ['mfc', true], ['vff', false], ['mfc', false]] as const)('%s(연 때 자르기 %s): 장면을 어떤 차례로 오가도 단면은 기억하는 것만 따른다', async (format, cuts) => {
    await open(cutModel(cuts), format);
    let on: boolean = cuts;
    let active = 'A';
    expect(names()).toBe(on ? active : '');
    const wrong: string[] = [];
    let was = '연 뒤';
    const go = (i: number): void => {
      const p = pages[i]!;
      a.applyPage(i);
      if (p.sections) active = p.sections.map((s) => 'AB'[s.index]).join();
      if (p.render) on = p.render.sections!.cuts;
      const want = on ? active : '';
      if (names() !== want || a.viewer!.sections.length !== (want ? 1 : 0)) wrong.push(`${was} → ${p.name}: ${names() || '없음'} ≠ ${want || '없음'}`);
      was = p.name;
    };
    // 모든 순서쌍 · 모든 상태(자르기 | 활성 단면)에서 모든 장면
    const after = (state: string, k: number): string => {
      const [o, s] = state.split('|');
      const p = pages[k]!;
      return `${p.render ? p.render.sections!.cuts : o}|${p.sections ? p.sections.map((x) => 'AB'[x.index]).join() : s}`;
    };
    coverWalk(pages.length, `${on}|${active}`, after).forEach(go);
    expect(wrong).toEqual([]);
    expect(uncaught).toEqual([]);
  });

  it('직접 켜고 끈 단면·축 단면은 자르기를 끈 장면 뒤에도 바로 자르고, 자르기를 켠 장면이 지우지 않는다', async () => {
    await open(cutModel(true), 'vff');
    const c = a as unknown as { setFileSection(index: number | null): void; setSectionAxis(axis: 'x' | null): void; viewer: { section: { axis?: string } | null } };
    const page = (name: string): number => a.applyPage(pages.findIndex((p) => p.name === name));
    page('자르기 끔');
    c.setFileSection(1);
    expect(names()).toBe('B');
    page('자르기 켬');
    expect(names()).toBe('B');
    c.setFileSection(null);
    page('자르기 켬');
    expect(names()).toBe('');
    // 자르기를 끈 장면에서 누른 「끔」은 보이지 않는 활성 단면을 지우지 않는다
    page('켬과 A');
    page('자르기 끔');
    c.setSectionAxis(null);
    page('자르기 켬');
    expect(names()).toBe('A');
    // 축 단면은 파일 단면을 대신하고, 자르기가 켜진 그대로인 장면에서 남는다
    c.setSectionAxis('x');
    page('자르기 켬');
    page('빈 장면');
    expect([names(), c.viewer.section?.axis]).toEqual(['', 'x']);
    page('자르기 끔');
    expect([names(), a.viewer!.sections.length]).toEqual(['', 0]);
  });

  const units = (length: number, more: [string, { i32: number }][] = []): NonNullable<Model['options']> => [['UnitsOptions', [['LengthUnit', { i32: length }], ['LengthFormat', { i32: 0 }], ['LengthPrecision', { i32: 1 }], ...more]]];
  const solids = (options: NonNullable<Model['options']>): Model => ({
    layers: [{ name: 'Layer0' }],
    materials: [
      { name: '벽돌', rgb: [160, 80, 60], texture: { file: 'a.png', width: 10, height: 5, avg: [160, 80, 60] } },
      { name: '파란 벽돌', rgb: [40, 80, 200], texture: { file: 'a.png', width: 10, height: 5, avg: [160, 80, 60], colorize: 0 } },
    ],
    defs: [{ name: '상자', kind: 'group', ents: { ...box(), faces: box().faces!.map((f, i) => ({ ...f, mat: i % 2 })) } }, { name: '뒤집힘', kind: 'group', ents: box(2) }, { name: '열림', kind: 'group', ents: box(-1, true) }],
    root: {
      insts: [
        { kind: 'group', def: 0, m: put(0), name: '그대로' },
        { kind: 'group', def: 0, m: put(40, [-2, 3, 0.5]), name: '늘리고 거울' },
        { kind: 'group', def: 1, m: put(60), name: '한 면 뒤집힘' },
        { kind: 'group', def: 2, m: put(80), name: '열림' },
      ],
    },
    options,
  });
  /** 놓인 것마다 [넓이, 부피](손셈: 인치² · 인치³) — 늘린 상자는 20 × 60 × 15 */
  const HAND: Record<string, [number, number | null]> = { 그대로: [2200, 6000], '늘리고 거울': [4800, 18000], '한 면 뒤집힘': [2200, 6000], 열림: [2000, null] };

  it.each([
    ['cm(넓이·부피 단위 없음)', units(3), 2.54, 'cm'],
    ['인치(넓이·부피 단위 없음)', units(0), 1, 'in'],
    ['cm(넓이 cm² · 부피 cm³)', units(3, [['AreaUnit', { i32: 3 }], ['AreaPrecision', { i32: 2 }], ['VolumeUnit', { i32: 3 }], ['VolumePrecision', { i32: 2 }]]), 2.54, 'cm'],
  ] as const)('선택 탭의 넓이·부피는 손셈과 같고 2021+와 2020 이하가 같다 — %s', async (_, options, per, symbol) => {
    const want = Object.fromEntries(Object.entries(HAND).map(([k, [s, v]]) => [k, [`${(s * per ** 2).toFixed(2)} ${symbol}²`, v === null ? undefined : `${(v * per ** 3).toFixed(2)} ${symbol}³`]]));
    for (const format of ['vff', 'mfc'] as const) {
      await open(solids(options as NonNullable<Model['options']>), format);
      const got: Record<string, (string | undefined)[]> = {};
      for (const k of Object.keys(HAND)) {
        a.select({ kind: 'node', index: node(k) });
        a.showEntityTab();
        await settle();
        got[k] = [cell('면 넓이 합'), cell('부피')].map((t) => t?.replace('~ ', ''));
      }
      expect(got, format).toEqual(want);
    }
  });

  it.each(['vff', 'mfc'] as const)('%s: 색을 바꾼 무늬 재질은 그 표시를 적는다(그대로인 무늬에는 없다)', async (format) => {
    await open(solids(units(3)), format);
    const got: Record<string, (string | undefined)[]> = {};
    for (const name of ['벽돌', '파란 벽돌']) {
      a.select({ kind: 'material', name });
      a.showEntityTab();
      await settle();
      got[name] = [cell('색'), cell('무늬 색')];
    }
    expect(got).toEqual({ 벽돌: ['RGB 160, 80, 60', undefined], '파란 벽돌': ['RGB 40, 80, 200', '재질 색으로 바꿈'] });
  });
});

/**
 * 552차: 「숨긴 형상 보기」(면·모서리·주석)와 「숨긴 개체 보기」(그룹·컴포넌트)는 SketchUp에서 따로 켜는 보기 둘이고(도움말 "Softening, Smoothing, and Hiding Geometry" —
 * View > Hidden Geometry · View > Hidden Objects) 스타일의 값이라 장면이 기억한다. 전에는 한 칸이었고 파일의 값도 따르지 않았다
 */
describe('552차: 숨긴 형상 보기·숨긴 개체 보기를 따로, 파일과 장면이 기억한 대로', () => {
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
  type Look = [geometry: boolean, objects: boolean];
  const LOOKS: Look[] = [[false, false], [true, false], [false, true], [true, true]];
  const quad = (x: number): [number, number, number][] => [[x, 0, 0], [x + 10, 0, 0], [x + 10, 10, 0], [x, 10, 0]];
  /** 네모 둘: 0..10은 보통, 20..30은 면·모서리·글 모두 숨김 */
  const two = (name: string): Model['root'] => ({
    pts: [...quad(0), ...quad(20)],
    faces: [{ loops: [[0, 1, 2, 3]] }, { loops: [[4, 5, 6, 7]], hidden: true }],
    edge: (p) => (p >= 4 ? { hidden: true } : {}),
    texts: [{ text: `${name} 글`, at: [5, 5, 0], leader: [0, 0, 4], type: 2 }, { text: `${name} 숨긴 글`, at: [25, 5, 0], leader: [0, 0, 4], type: 2, hidden: true }],
  });
  const render = ([hiddenGeometry, hiddenObjects]: readonly [boolean, boolean?]): NonNullable<Model['render']> => ({ mode: 2, background: [255, 255, 255], foreground: [0, 0, 0], front: [255, 255, 255], back: [150, 160, 170], hiddenGeometry, ...(hiddenObjects === undefined ? {} : { hiddenObjects }) });
  const model = (open: readonly [boolean, boolean?], pages: NonNullable<Model['pages']> = []): Model => ({
    layers: [{ name: 'Layer0' }],
    defs: [{ name: '정의', kind: 'group', ents: two('그룹') }],
    root: { ...two('바로'), insts: [{ kind: 'group', def: 0, m: [1, 0, 0, 0, 1, 0, 0, 0, 1, 40, 0, 0, 1], name: '숨긴 그룹', hidden: true }] },
    camera: { eye: [35, 5, 200], target: [35, 5, 0], up: [0, 1, 0], perspective: false, height: 120 },
    render: render(open),
    pages,
  });
  const sceneOf = (m: Model, format: 'vff' | 'mfc'): Scene3d => skpToScene(format === 'vff' ? vffOf(m) : mfcOf(m), { name: 'm552.skp', outline: true, extras: true });
  const open = async (m: Model, format: 'vff' | 'mfc'): Promise<void> => {
    await show(createDoc(`m552-${format}.skp`, 1, { scene: sceneOf(m, format), ms: 1 }));
    a.setPanelOpen(true);
    tab('tags').click();
    await settle();
  };
  /** 보이는 것: 면 네모의 왼쪽 x(인치), 모서리 네모의 왼쪽 x, 화면에 놓인 글 */
  const look = async (): Promise<unknown[]> => {
    const d = a.doc!;
    const per = 1 / (d.scene.bounds!.max[0] / 10 || 1);
    const xs = (pos: Float32Array, origin: readonly number[] | null | undefined): number[] => Array.from(pos.filter((_, k) => k % 3 === 0), (x) => x + (origin?.[0] ?? 0));
    const left = (at: number[]): number[] => [...new Set(at.map((x) => Math.floor((x * per + 1e-3) / 20) * 20))].sort((p, q) => p - q);
    const faces = d.scene.meshes.flatMap((m) => (a.viewer!.isVisible(m.id) ? xs(m.positions, m.origin) : []));
    const edges = d.scene.lines.flatMap((l) => (a.viewer!.isVisible(l.id) && /edges/.test(l.id) ? xs(l.positions, l.origin) : []));
    let n = 0;
    await pump(() => ++n > 3, 5_000);
    return [left(faces), left(edges), a.labels!.placements.map((p) => a.labels!.itemList[p.item]!.text).sort()];
  };
  /** 손으로 적은 답: 숨긴 그룹 안의 숨긴 형상은 둘 다 켜야 보인다 */
  const want = ([g, o]: Look): unknown[] => {
    const at = [0, ...(g ? [20] : []), ...(o ? [40] : []), ...(g && o ? [60] : [])];
    return [at, at, ['바로 글', ...(g ? ['바로 숨긴 글'] : []), ...(o ? ['그룹 글'] : []), ...(g && o ? ['그룹 숨긴 글'] : [])].sort()];
  };
  const box = (name: string): HTMLInputElement => document.querySelector<HTMLInputElement>(`#pbody input[aria-label="${name}"]`)!;
  const row = (name: string): unknown[] => [box(name).checked, box(name).disabled, box(name).closest('label')!.querySelector('.count')!.textContent];

  it.each(['vff', 'mfc'] as const)('%s: 연 스타일의 값대로 열리고(전에는 늘 끈 채), 칸 둘이 제 것만 켜고 끈다', async (format) => {
    for (const l of LOOKS) {
      await open(model(l), format);
      expect(await look(), `연 값 ${l}`).toEqual(want(l));
      expect([row('숨긴 형상 보기'), row('숨긴 개체 보기')], `칸 ${l}`).toEqual([[l[0], false, '면 2 · 선분 8'], [l[1], false, '면 1 · 선분 4']]);
      const now: Look = [...l];
      for (const [name, i] of [['숨긴 형상 보기', 0], ['숨긴 개체 보기', 1], ['숨긴 형상 보기', 0]] as const) {
        box(name).click();
        now[i] = !now[i];
        await settle();
        expect(await look(), `${l}에서 ${name} → ${now}`).toEqual(want(now));
      }
    }
    expect(uncaught).toEqual([]);
  });

  it.each(['vff', 'mfc'] as const)('%s: 장면을 어떤 차례로 오가도 스타일을 기억한 장면의 값, 기억하지 않은 장면은 그대로 — 사람이 바꾼 것도 다음 장면이 되돌린다', async (format) => {
    const pages: NonNullable<Model['pages']> = [...LOOKS.map((l, i) => ({ name: `장면 ${i}`, transition: 0, render: render(l) })), { name: '스타일 없음', transition: 0 }];
    await open(model([false, true], pages), format);
    let now: Look = [false, true];
    expect(await look()).toEqual(want(now));
    let was = -1;
    for (const k of coverWalk(pages.length, 'false,true', (s, i) => LOOKS[i]?.join() ?? s)) {
      a.applyPage(k);
      now = LOOKS[k] ?? now;
      if ([a.doc!.showHidden, a.doc!.showHiddenObjects].join() !== now.join()) expect.fail(`${was} → ${k}: ${a.doc!.showHidden}·${a.doc!.showHiddenObjects} ≠ ${now}`);
      was = k;
    }
    for (const [i, l] of LOOKS.entries()) {
      a.setShowHidden(!l[0]);
      a.setShowHidden(!l[1], true);
      expect(await look(), `사람 ${i}`).toEqual(want([!l[0], !l[1]]));
      a.applyPage(i);
      expect(await look(), `장면 ${i}`).toEqual(want(l));
    }
    expect(uncaught).toEqual([]);
  });

  it('숨긴 개체 값이 없는 파일(2020 전 — 보기가 하나)은 숨긴 형상 값을 함께 따른다', async () => {
    for (const on of [false, true]) {
      await open(model([on]), 'mfc');
      expect(await look()).toEqual(want([on, on]));
    }
  });

  it('장면이 다시 보이게 한 그룹: 숨긴 개체 보기의 흐린 그림과 겹치지 않고, 그 안의 숨긴 면은 숨긴 형상 보기로 흐리게 보인다', async () => {
    await open(model([false, false], [{ name: '모두 보임', transition: 0, hidden: [] }]), 'vff');
    a.applyPage(0);
    for (const l of LOOKS) {
      a.setShowHidden(l[0]);
      a.setShowHidden(l[1], true);
      const d = a.doc!;
      const faces = d.scene.meshes.filter((m) => a.viewer!.isVisible(m.id));
      // 흐린(숨긴 형상) 면 가운데 구간으로 가려지지 않은 것
      const ghosts = faces.filter((m) => d.extras!.hidden.has(m.id) && !a.hiddenRanges.has(d.scene.meshes.indexOf(m))).map((m) => d.extras!.hidden.get(m.id));
      expect([faces.some((m) => m.id.startsWith('skp-reveal-')), ghosts.sort()], String(l)).toEqual([true, l[0] ? (l[1] ? [1, 3] : [1]) : []]);
    }
  });

  it('분리해서 보기: 숨긴 그룹은 숨긴 개체 보기만, 숨긴 면만 든 숨긴 그룹은 둘 다 켰다가 풀면 도로 — 그 사이 사람이 바꾼 칸은 남는다', async () => {
    const m = model([false, false]);
    m.defs!.push({ name: '숨긴 면만', kind: 'group', ents: { pts: quad(0), faces: [{ loops: [[0, 1, 2, 3]], hidden: true }], edge: () => ({ hidden: true }) } });
    m.root.insts!.push({ kind: 'group', def: 1, m: [1, 0, 0, 0, 1, 0, 0, 0, 1, 80, 0, 0, 1], name: '숨긴 면만 든 숨긴 그룹', hidden: true });
    const shown = (): boolean[] => [a.doc!.showHidden, a.doc!.showHiddenObjects];
    for (const [name, on] of [['숨긴 그룹', [false, true]], ['숨긴 면만 든 숨긴 그룹', [true, true]]] as const) {
      await open(m, 'vff');
      a.select({ kind: 'node', index: node(name) });
      footBtn('분리해서 보기').click();
      expect(shown(), name).toEqual(on);
      footBtn('분리 풀기').click();
      expect(shown(), `${name} 풀기`).toEqual([false, false]);
      footBtn('분리해서 보기').click();
      a.setShowHidden(true);
      footBtn('분리 풀기').click();
      expect(shown(), `${name} 사람이 켠 칸`).toEqual([true, false]);
    }
    expect(uncaught).toEqual([]);
  });

  it('「모두 숨겨져 있습니다」 안내는 켤 칸의 이름을 적고, 스타일이 이미 보이면 뜨지 않는다', () => {
    const hiddenFace: Model['root'] = { pts: quad(0), faces: [{ loops: [[0, 1, 2, 3]], hidden: true }], edge: () => ({ hidden: true }) };
    const plain: Model['root'] = { pts: quad(0), faces: [{ loops: [[0, 1, 2, 3]] }] };
    const group = (ents: Model['root'], l: Look): Model => ({ layers: [{ name: 'Layer0' }], defs: [{ name: '정의', kind: 'group', ents }], root: { insts: [{ kind: 'group', def: 0, m: [1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0, 1], name: '숨긴 그룹', hidden: true }] }, render: render(l) });
    const ask = (m: Model): string[] => {
      const n = hiddenOnlyNotice(sceneOf(m, 'vff'), 'm.skp');
      return n ? [...JSON.stringify(n.text).matchAll(/숨긴 (형상|개체) 보기/g)].map((x) => x[1]!) : ['없음'];
    };
    const got = (make: (l: Look) => Model): string[] => LOOKS.map((l) => ask(make(l)).join());
    expect(got((l) => ({ layers: [{ name: 'Layer0' }], root: hiddenFace, render: render(l) }))).toEqual(['형상', '없음', '형상', '없음']);
    expect(got((l) => group(plain, l))).toEqual(['개체', '개체', '없음', '없음']);
    expect(got((l) => group(hiddenFace, l))).toEqual(['형상,개체', '개체', '형상', '없음']);
  });
});
