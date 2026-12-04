// @vitest-environment jsdom
/**
 * 302차: 긴 동기 일이 입력을 막는 자리(INP) 견딤 감사(NC 288·STEP 300차와 같은 주제).
 * 사용자는 큰 모형(구성 요소 수천~1만·면 수십만·태그 수백·장면 수십)을 열고 곧바로 모델 트리·찾기 칸·장면 탭·태그·고르기를 누른다.
 * 해석·풀기는 워커에서 돌지만 입력 하나가 부르는 메인 스레드 일(나무 다시 그리기·찾기·숨김 구간 합치기·장면 바꿈)이 구성 요소 수에 비례하면
 * 그 사이 누른 것이 늦게 반응한다. 기준: (가) 입력 하나가 큰 모형에서 200 ms를 넘으면 어김 후보, (나) 연 직후 한 번에 오래 막힘,
 * (다) 긴 일 동안 진행 표시 없음, (라) 입력마다 같은 값으로 같은 큰 일을 되풀이하면 어김(쥔 값 다시 쓰기), (마) 고침은 결과(차례·값·보이기)를 바꾸지 않는다.
 * 시험은 시간이 아니라 일의 수(정렬·글 다듬기·사전 순 견주기 부름 수)를 단언해 러너 빠르기에 흔들리지 않게 하고, 어긴 것 목록 전체를 메시지로 낸다.
 * 큰 모형 재기(INP302_BIG=1 — `--reporter=default`로 콘솔 표가 보인다)는 입력마다 한 번 performance.now()로 앱 함수 시간을 잰다(CI에서는 건너뜀 — 저부하).
 * 찾은 것(고치기 전, 노드 1만·볼트·너트 4000이 한 그물): 깊은 노드 구간 합치기(tree.ts mergeNodeRanges)가 노드마다 쌓인 목록을 다시 정렬해 k²
 * (같은 정의 모두 고르기 351 ms·너트 4000을 숨긴 장면 1183 ms·그 뒤 숨기기 체크 500 ms·숨긴 형상 보기 365 ms), 찾기 칸이 글자마다 노드 이름·정의·태그를
 * 다시 다듬었고, 나무를 다시 그릴 때마다 같은 나무로 정의별 개수 표(사전 순 정렬)·종류 수를 다시 셌으며, 장면 바꿈이 곧 다시 그릴 나무 줄의 보이기를 한 번 더 맞췄다.
 * 실제 앱(가짜 WebGL2), 파일 끝에 가짜·시계·감시를 되돌린다(공용 규칙 18번).
 */
import { readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import type { IndexRange, Pick3d, Scene3d } from 'opencad-viewer3d';
import { FakeGL, fake2d } from '../fakegl/fakegl';
import { createDoc, type Selection, type SkpDoc } from '../../src/app/doc';
import { Panel } from '../../src/app/panel';
import { SEARCH_LIMIT, normalizeQuery, searchTree } from '../../src/app/search';
import { mergeNodeRanges, nodeDefinition, nodeName, nodeRanges, nodeTag, normalizeRanges, treeDefinitionCounts, type TreeData, type TreeView } from '../../src/app/tree';
import { SkpViewerApp } from '../../src/app/app';
import { edgesFrom, facesFrom } from '../../src/entities';
import type { SkpDefinition, SkpEdge, SkpEntities, SkpFace, SkpInstance, SkpModel } from '../../src/model';
import { buildSceneParts } from '../../src/scene';

const BIG = !!process.env.INP302_BIG;

// ───────────────────────── 합성 모형(rowdoc.ts 꼴 — 이진 파일 없이 해석기 모형에서 장면을 만든다) ─────────────────────────

const at = (x: number, y = 0, z = 0): Float64Array => Float64Array.from([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, x, y, z, 1]);

/** 낱 면 판 n장(x 방향 0.2 간격의 1×1 정사각형 — 면 n·모서리 4n) */
function slats(n: number): SkpEntities {
  const points: number[] = [];
  const edges: SkpEdge[] = [];
  const faces: SkpFace[] = [];
  for (let k = 0; k < n; k++) {
    const x = k * 0.2;
    const b = points.length / 3;
    const e = edges.length;
    points.push(x, 0, 0, x, 1, 0, x, 1, 1, x, 0, 1);
    for (let j = 0; j < 4; j++) edges.push({ a: b + j, b: b + ((j + 1) % 4), flags: 0 });
    faces.push({ loops: [[b, b + 1, b + 2, b + 3]], normal: [1, 0, 0], flags: 0, loopEdges: [[e, e + 1, e + 2, e + 3]] });
  }
  return { points: Float64Array.from(points), faces: facesFrom(faces), edges: edgesFrom(edges), instances: [] };
}

interface Shape {
  /** 볼트·너트 쌍 수(기본 태그·기본 재질 — 한 그물 안에서 번갈아 놓여 깊은 노드 구간이 섞인다) */
  bolts: number;
  /** 태그를 단 부품 수 */
  parts: number;
  /** 부품 정의 수 */
  partDefs: number;
  /** 태그 수 */
  tags: number;
  /** 정의마다 면 수 */
  faces: number;
  /** 장면 수(짝수 장면은 너트를 모두 숨기고 태그 100개를 숨김) */
  pages: number;
  /** 나눌 항목 수 한도(해석기 maxSplitItems — 작은 모형도 큰 모형처럼 조립 아래를 나누지 않은 깊은 노드로) */
  maxSplit?: number;
}

/** 볼트 정의 이름(같은 정의 모두 고르기 — 인스턴스 bolts개) */
const BOLT = '볼트 M8';

/**
 * 큰 조립: 모형 바로 아래 그룹 「조립 A」 하나(따로 나눈 노드) 안에 컴포넌트 2·bolts + parts개(나누지 않은 깊은 노드 — 그물 안 구간).
 * 볼트·너트는 기본 태그에서 번갈아, 부품은 태그 tags개·정의 partDefs개를 돌려 쓴다. 장면은 태그·너트를 숨긴다
 */
function bigDoc(s: Shape): SkpDoc {
  const defs = new Map<number, SkpDefinition>();
  defs.set(1, { id: 1, name: BOLT, entities: slats(s.faces) });
  defs.set(2, { id: 2, name: '너트 M8', entities: slats(s.faces) });
  for (let k = 0; k < s.partDefs; k++) defs.set(3 + k, { id: 3 + k, name: `부품 ${String(k).padStart(4, '0')}`, entities: slats(s.faces) });
  const layers = new Map<number, string>([[1, 'Layer0']]);
  for (let k = 0; k < s.tags; k++) layers.set(2 + k, `태그 ${k}`);
  const kids: SkpInstance[] = [];
  const n = 2 * s.bolts + s.parts;
  for (let i = 0; i < n; i++) {
    const m = at((i % 100) * 3, Math.floor(i / 100) * 3);
    if (i < 2 * s.bolts) kids.push({ definition: i % 2 ? 2 : 1, matrix: m, flags: 0, kind: 'component', name: `${i % 2 ? '너트' : '볼트'} ${i >> 1}` });
    else {
      const j = i - 2 * s.bolts;
      kids.push({ definition: 3 + (j % s.partDefs), matrix: m, flags: 0, kind: 'component', layer: 2 + (j % s.tags), name: `부품 ${j}` });
    }
  }
  const asm = 3 + s.partDefs;
  defs.set(asm, { id: asm, name: '조립', kind: 'group', entities: { ...slats(0), instances: kids } });
  const model: SkpModel = {
    materials: new Map(),
    layers,
    defaultLayer: 1,
    definitions: defs,
    root: { ...slats(0), instances: [{ definition: asm, matrix: at(0), flags: 0, kind: 'group', name: '조립 A' }] },
    counts: { vertices: 0, edges: 0, faces: n * s.faces, instances: n + 1 },
    warnings: [],
  };
  const p = buildSceneParts(model, new Map(), 1, { outline: true, ...(s.maxSplit ? { maxSplitItems: s.maxSplit } : {}) });
  const meta: Record<string, unknown> = { tree: p.tree, outline: p.outline, faceRuns: p.faceRuns, tagStats: p.tags, materialStats: p.materials };
  const first = p.tree ? p.tree.firstChild[0]! : -1;
  const nuts = first < 0 ? [] : Array.from({ length: s.bolts }, (_, k) => first + 2 * k + 1);
  meta.pages = Array.from({ length: s.pages }, (_, k) => ({
    name: `장면 ${String(k + 1).padStart(2, '0')}`,
    hiddenTags: Array.from({ length: Math.min(100, s.tags) }, (_, j) => `태그 ${(k * 10 + j) % s.tags}`),
    ...(k % 2 ? {} : { hiddenNodes: nuts }),
  }));
  const scene: Scene3d = { name: 'big', units: 'inch', meshes: p.meshes, lines: p.lines, meta };
  if (p.bounds) scene.bounds = p.bounds;
  return createDoc('큰 조립.skp', 1, { scene, ms: 1 });
}

// ───────────────────────── 실제 앱 ─────────────────────────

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
  collapseAll(): void;
  setPickMode(m: 'open' | 'deepest' | 'face'): void;
  setNodeVisible(n: number, on: boolean): void;
  isolateSelection(): void;
  unhideAll(): void;
  setTagVisible(name: string, on: boolean): void;
  setAllTagsVisible(on: boolean): void;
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

/** 걸린 그리기 틀을 돌린다(done이 설 때까지, 마감 시간 안) — 틀 수와 가장 긴 틀 하나의 시간 */
async function pump(done: () => boolean, maxMs: number): Promise<{ frames: number; worst: number }> {
  let n = 0;
  let worst = 0;
  for (const end = Date.now() + maxMs; !done() && Date.now() < end; ) {
    const list = [...frames.values()];
    frames.clear();
    for (const cb of list) {
      const t = performance.now();
      cb(t);
      worst = Math.max(worst, performance.now() - t);
      n++;
    }
    await new Promise((r) => setTimeout(r, 0));
  }
  return { frames: n, worst };
}

/** 앱 문서를 바꾸고 나눠 올리기가 끝날 때까지 틀을 돌린다 */
async function show(d: SkpDoc): Promise<{ sync: number; frames: number; worst: number }> {
  let finished = false;
  const t = performance.now();
  const p = a.setDoc(d).then(() => void (finished = true));
  const sync = performance.now() - t;
  const f = await pump(() => finished, 600_000);
  await p;
  await settle();
  return { sync, ...f };
}

/** 찾기 칸에 글을 넣고(입력 사건) 미룬 다시 그리기를 그 자리에서 돌린다 — 다시 그리기 시간 */
function typeSearch(value: string): number {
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
  expect(refill, '찾기 칸 미룸(120 ms)').not.toBeNull();
  const t = performance.now();
  (refill as unknown as () => void)();
  return performance.now() - t;
}

const tab = (k: string): HTMLElement => document.getElementById(`ptab-${k}`)!;

/** 깊은 노드 n의 첫 삼각형을 3D에서 누른 것(그물 구간) */
function pickOf(d: SkpDoc, n: number): Pick3d {
  const t = d.tree!;
  const r = t.runFirst[n]!;
  const item = t.runItem[r]!;
  return { kind: 'mesh', id: d.scene.meshes[item]!.id, index: t.runStart[r]!, point: [0, 0, 0] } as Pick3d;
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

// ───────────────────────── 일의 수(CI — 중간 모형, 시간이 아니라 부름 수) ─────────────────────────

const ROOT = resolve(__dirname, '../..');
const read = (p: string): string => readFileSync(join(ROOT, p), 'utf8');

/** run 동안 proto[key]를 부른 수(감시는 곧 되돌린다) */
function calls(proto: object, key: string, run: () => void): number {
  const spy = vi.spyOn(proto as Record<string, () => unknown>, key);
  try {
    run();
    return spy.mock.calls.length;
  } finally {
    spy.mockRestore();
  }
}

/** 고치기 전 찾기(302차 전 search.ts — 노드마다 이름·정의·태그를 글자마다 다듬음): 결과 견주기용 */
function oldSearch(t: TreeData, query: string, limit = SEARCH_LIMIT): { nodes: number[]; total: number } {
  const q = normalizeQuery(query);
  const has = (text: string): boolean => text.normalize('NFC').toLocaleLowerCase().includes(q);
  const nodes: number[] = [];
  let total = 0;
  if (!q) return { nodes, total };
  for (let i = 0; i < t.count; i++) {
    if (!(has(nodeName(t, i)) || has(nodeDefinition(t, i)) || has(nodeTag(t, i)))) continue;
    total++;
    if (nodes.length < limit) nodes.push(i);
  }
  return { nodes, total };
}

/** 고치기 전 구간 합치기(302차 전 tree.ts — 노드마다 쌓인 목록을 다시 정렬·합침): 결과 견주기용 */
function oldMerge(t: TreeView, scene: Scene3d, nodes: Iterable<number>): Map<number, IndexRange[]> {
  const out = new Map<number, IndexRange[]>();
  for (const n of nodes)
    for (const [it, list] of nodeRanges(t, scene, n)) {
      const cur = out.get(it);
      if (cur) {
        cur.push(...list);
        normalizeRanges(cur);
      } else out.set(it, list);
    }
  return out;
}

/** 볼트·너트 쌍 300(같은 그물에서 번갈아)·부품 200(태그 30·정의 100)·장면 4 — 노드 801, 조립 아래는 나누지 않은 깊은 노드(큰 모형 꼴) */
const MID: Shape = { bolts: 300, parts: 200, partDefs: 100, tags: 30, faces: 2, pages: 4, maxSplit: 100 };

describe('302차 일의 수 — 입력 하나가 같은 큰 일을 되풀이하지 않는다(실제 앱 — 중간 모형)', () => {
  let d: SkpDoc;
  let kids: number[] = [];
  beforeAll(async () => {
    d = bigDoc(MID);
    await show(d);
    const t = d.tree!;
    kids = Array.from({ length: t.childCount[0]! }, (_, k) => t.firstChild[0]! + k);
  });

  it('(가)(라) 같은 그물 안 깊은 노드 구간은 항목마다 한 번 정렬해 합친다 — 같은 정의 모두 고르기·장면 숨김·숨긴 노드가 많을 때 숨기기 체크', async () => {
    expect(kids.length).toBe(2 * MID.bolts + MID.parts);
    // 큰 모형 꼴: 조립 아래 노드는 자기 그물이 없다(그물 안 구간 — 숨기기·강조가 구간 합치기를 탄다)
    expect([d.tree!.splitDepth, kids.filter((n) => d.tree!.meshFirst[n]! >= 0).length]).toEqual([1, 0]);
    const bad: string[] = [];
    const sorts = (what: string, run: () => void): void => {
      const n = calls(Array.prototype, 'sort', run);
      // 고치기 전: 같은 그물(면·모서리 묶음 둘)에 든 노드마다 한 번 — 볼트·너트 300이면 약 600번
      if (n > 10) bad.push(`${what}: 배열 정렬 ${n}번(한도 10 — 같은 그물 노드 ${MID.bolts})`);
    };
    sorts('같은 정의 모두 고르기(볼트 300)', () => a.select({ kind: 'definition', name: BOLT }));
    a.select(null);
    await settle();
    sorts('장면 1(너트 300 숨김)', () => a.applyPage(0));
    await settle();
    sorts('숨긴 노드 300에 하나 더 숨기기 체크', () => a.setNodeVisible(kids[0]!, false));
    await settle();
    sorts('숨긴 형상 보기 켜기(숨긴 노드 301 그대로)', () => a.setShowHidden(true));
    await settle();
    a.setShowHidden(false);
    a.unhideAll();
    await settle();
    expect(bad, bad.join('\n')).toEqual([]);
    expect(uncaught).toEqual([]);
  });

  it('(라) 찾기 칸: 둘째 글자부터는 노드 이름·정의·태그를 다시 다듬지 않는다(찾는 글만)', async () => {
    tab('outline').click();
    await settle();
    typeSearch('볼');
    await settle();
    const bad: string[] = [];
    for (const q of ['볼트', '볼트 1', '너트', 'm8', '태그 3']) {
      const n = calls(String.prototype, 'normalize', () => typeSearch(q));
      // 고치기 전: 노드마다 이름·정의·태그 셋까지(맞지 않는 노드 3번) — 노드 801이면 2000번 넘게
      if (n > 4) bad.push(`「${q}」: 글 다듬기 ${n}번(한도 4 — 노드 ${d.tree!.count})`);
    }
    typeSearch('');
    await settle();
    expect(bad, bad.join('\n')).toEqual([]);
    expect(uncaught).toEqual([]);
  });

  it('(라) 나무 다시 그리기는 같은 나무의 정의별 개수 표를 다시 셈하지 않고, 장면 바꿈은 나무 줄 보이기 맞추기를 다시 그리기 한 번으로', async () => {
    tab('outline').click();
    await settle();
    a.setExpanded(0, true);
    await settle();
    const bad: string[] = [];
    for (const [what, run] of [
      ['나무 다시 그리기(펼친 조립 — 줄 201)', () => a.panel.rerender()],
      ['› 접기', () => a.setExpanded(0, false)],
      ['› 펼치기', () => a.setExpanded(0, true)],
      ['누르기 방식 바꿈', () => a.setPickMode('deepest')],
    ] as [string, () => void][]) {
      // 348차: 이름 차례는 Intl.Collator(nameOrder — format.ts)로 견준다 — localeCompare 부름과 Collator compare 읽기를 함께 센다
      let collated = 0;
      const lc = calls(String.prototype, 'localeCompare', () => {
        const spy = vi.spyOn(Intl.Collator.prototype, 'compare', 'get');
        try {
          run();
        } finally {
          collated += spy.mock.calls.length;
          spy.mockRestore();
        }
      });
      // 고치기 전: 다시 그릴 때마다 정의 102개를 사전 순으로(같은 개수끼리) 다시 정렬
      if (lc + collated > 0) bad.push(`${what}: 정의 표 사전 순 견주기 ${lc + collated}번(한도 0 — 정의 ${MID.partDefs + 2})`);
      await settle();
    }
    a.setPickMode('open');
    await settle();
    /** run 동안 나무 줄이 붙은 패널 몸통에서 보이기 맞추기(줄마다 체크·흐림)를 한 수 — 비운 몸통에서 부른 것은 세지 않는다 */
    const full = (run: () => void): number => {
      const base = Panel.prototype.refreshVisibility;
      let n = 0;
      Panel.prototype.refreshVisibility = function (this: Panel): void {
        if (document.querySelector('#pbody .tree [data-node]')) n++;
        base.call(this);
      };
      try {
        run();
      } finally {
        Panel.prototype.refreshVisibility = base;
      }
      return n;
    };
    for (const [what, run] of [
      ['장면 2(태그만 숨김)', () => a.applyPage(1)],
      ['장면 1(너트 300 숨김)', () => a.applyPage(0)],
      ['태그 하나 숨기기 체크', () => a.setTagVisible('태그 3', false)],
      ['태그 하나 보이기 체크', () => a.setTagVisible('태그 3', true)],
    ] as [string, () => void][]) {
      const n = full(run);
      // 고치기 전 장면: 태그 적용이 떼어 낼 나무 줄을 한 번 맞추고 다시 그린 줄을 또 맞춤(2번)
      if (n !== 1) bad.push(`${what}: 나무 줄 보이기 맞추기 ${n}번(1번이어야)`);
      await settle();
    }
    a.unhideAll();
    await settle();
    expect(bad, bad.join('\n')).toEqual([]);
    expect(uncaught).toEqual([]);
  });

  it('(마) 결과 그대로: 찾은 노드·합친 구간·정의 표 차례·Tab 차례 줄·보이기 체크가 고치기 전 셈과 같다', async () => {
    const t = d.tree!;
    const bad: string[] = [];
    const eq = (what: string, x: unknown, y: unknown): void => {
      if (JSON.stringify(x) !== JSON.stringify(y)) bad.push(`${what}: ${JSON.stringify(x).slice(0, 120)} ≠ ${JSON.stringify(y).slice(0, 120)}`);
    };
    for (const q of ['볼', '볼트 1', ' M8 ', '너트 29', '태그 3', '부품 0001', '조립', '(이름', 'ㅂ', '볼트'.normalize('NFD'), 'BOLT', '없는 이름'])
      for (const limit of [SEARCH_LIMIT, 7]) eq(`찾기 「${q}」 한도 ${limit}`, searchTree(t, q, limit), oldSearch(t, q, limit));
    const bolts = kids.filter((_, i) => i < 2 * MID.bolts && i % 2 === 0);
    const sets: [string, number[]][] = [
      ['볼트', bolts],
      ['너트', kids.filter((_, i) => i < 2 * MID.bolts && i % 2 === 1)],
      ['조립 아래 모두', kids],
      ['셋째마다 거꾸로', kids.filter((_, i) => i % 3 === 0).reverse()],
      ['조립과 그 아래', [0, ...kids.slice(0, 50)]],
    ];
    for (const [what, nodes] of sets) eq(`구간 합치기 ${what}`, [...mergeNodeRanges(t, d.scene, nodes)], [...oldMerge(t, d.scene, nodes)]);
    // 나무 정의 표(다시 그려도 같은 차례·개수)
    tab('outline').click();
    await settle();
    const want = treeDefinitionCounts(t)
      .slice(0, 500)
      .map((x) => `${x.name}=${x.count}`);
    const table = (): string[] => [...document.querySelectorAll('.ptable tbody tr')].map((tr) => `${tr.querySelector('.def-cell')!.textContent}=${tr.querySelector('.num')!.textContent!.replace(/\D/g, '')}`);
    eq('정의 표(처음)', table(), want);
    a.panel.rerender();
    eq('정의 표(다시 그림)', table(), want);
    // 종류 수 글(그룹·컴포넌트 n — 모든 단계)도 다시 그려도 같다
    const note = (): string => document.querySelector('#pbody .psec .hint')?.textContent ?? '';
    const before = note();
    a.panel.rerender();
    eq('종류 수 글(다시 그림)', note(), before);
    if (!before.includes('그룹 1 · 컴포넌트 800')) bad.push(`종류 수 글: ${before}`);
    // 장면 뒤 보이기 체크·흐림이 문서 상태와 같다
    a.applyPage(0);
    await settle();
    for (const el of document.querySelectorAll<HTMLElement>('.tree [data-node]')) {
      const n = Number(el.dataset.node);
      const cb = el.querySelector<HTMLInputElement>('input[type=checkbox]')!;
      if (cb.checked === d.hiddenNodes.has(n)) bad.push(`장면 1 뒤 노드 ${n} 체크 ${cb.checked}`);
    }
    a.unhideAll();
    await settle();
    expect(bad, bad.join('\n')).toEqual([]);
    expect(uncaught).toEqual([]);
  });

  it('정적: 구간 합치기는 노드 고리 밖에서 한 번 정렬, 찾기는 쥔 다듬은 글로, 나무 정의 표·종류 수는 나무마다 쥠, 장면 바꿈의 태그 적용은 뷰어 묶음만', () => {
    const bad: string[] = [];
    /** head부터 그 함수 끝(맨 위 함수는 줄 머리 「}」, 클래스 메서드는 두 칸 들인 「}」)까지 */
    const body = (src: string, head: string, end = '\n}\n'): string => {
      const at = src.indexOf(head);
      if (at < 0) return '';
      const stop = src.indexOf(end, at);
      return src.slice(at, stop < 0 ? undefined : stop);
    };
    const merge = body(read('src/app/tree.ts'), 'export function mergeNodeRanges(');
    // 고치기 전 꼴: 노드 고리 안 「cur.push(...list); normalizeRanges(cur);」(노드마다 쌓인 목록을 다시 정렬)
    if (!merge || /normalizeRanges\(cur\);\s*\}\s*else/.test(merge) || [...merge.matchAll(/normalizeRanges\(/g)].length !== 1)
      bad.push('tree.ts mergeNodeRanges: 노드 고리 안에서 정렬(항목마다 한 번이어야)');
    const search = body(read('src/app/search.ts'), 'export function searchTree(');
    if (/\bhas\(nodeName\(/.test(search) || !/WeakMap|folded/.test(read('src/app/search.ts'))) bad.push('search.ts searchTree: 노드마다 글을 다시 다듬음(쥔 글 없음)');
    const info = read('src/app/infotab.ts');
    const render = body(info, 'function renderTree(');
    if (/countKind\(t, [02]\)|treeDefinitionCounts\(t\)/.test(render)) bad.push('infotab.ts renderTree: 그릴 때마다 정의 표·종류 수를 다시 셈');
    const page = body(read('src/app/app.ts'), '  applyPage(index: number', '\n  }\n');
    if (!/this\.applyTagVisibility\(false\)/.test(page)) bad.push('app.ts applyPage: 태그 적용이 패널 보이기 맞추기·라벨 거르기를 다시 그리기 앞에서 한 번 더 함');
    expect(bad, bad.join('\n')).toEqual([]);
  });
});

// ───────────────────────── 큰 모형 재기(INP302_BIG=1 — 입력마다 한 번, CI에서는 건너뜀) ─────────────────────────

describe.runIf(BIG)('302차 큰 모형 재기(입력마다 한 번 — 앱 함수 시간 표)', () => {
  it(
    '구성 요소 1만·면 20만·태그 300·정의 1902·장면 30: 입력마다 메인 스레드 시간',
    async () => {
      const rows: { 입력: string; ms: number; 덧: string }[] = [];
      const put = (입력: string, ms: number, 덧 = ''): void => {
        rows.push({ 입력, ms: Math.round(ms * 10) / 10, 덧 });
        console.log(`INP302 ${입력} · ${Math.round(ms * 10) / 10} ms${덧 ? ` · ${덧}` : ''}`);
      };
      const time = (입력: string, run: () => unknown, 덧 = ''): number => {
        const t = performance.now();
        run();
        const ms = performance.now() - t;
        put(입력, ms, 덧);
        return ms;
      };
      const shape: Shape = { bolts: 4000, parts: 2000, partDefs: 1900, tags: 300, faces: 20, pages: 30 };
      const t0 = performance.now();
      let d!: SkpDoc;
      time('(재기 준비) 합성 모형 만들기 — 해석기 몫, 셈 밖', () => (d = bigDoc(shape)));
      const t = d.tree!;
      const kids = Array.from({ length: t.childCount[0]! }, (_, k) => t.firstChild[0]! + k);
      put(
        '(모형)',
        0,
        `노드 ${t.count} · 그물 ${d.scene.meshes.length} · 선분 묶음 ${d.scene.lines.length} · 태그 ${d.tags.length} · 장면 ${d.pages.length} · 나눔 단계 ${t.splitDepth} · 조립 아래 ${kids.length}`,
      );
      time('(나) 문서 만들기 createDoc(결과 받은 뒤 메인 스레드)', () => (d = createDoc('큰 조립.skp', 1, { scene: d.scene, ms: 1 })));
      const up = await show(d);
      put('(나) 장면 올리기 setDoc 동기 몫(패널·장면 탭 그리기 포함)', up.sync, `나눠 올리기 틀 ${up.frames} · 가장 긴 틀 ${Math.round(up.worst)} ms(코어 그리기 포함)`);
      // 구성 탭(나무) — 처음 그리기
      time('구성 탭 누름(나무 처음 그리기)', () => tab('outline').click());
      await settle();
      time('나무 › 펼치기(조립 A — 자식 1만, 처음 200줄)', () => a.setExpanded(0, true));
      await settle();
      d.childLimit.set(0, 4000);
      time('나무 「더 보기」(4000줄까지 — 나무 줄 수 한도)', () => a.panel.rerender());
      await settle();
      time('나무 줄 누름(깊은 노드 고르기 — 강조·목록 강조)', () => (document.querySelector(`[data-node="${kids[10]}"]`) as HTMLElement).click());
      await settle();
      time('찾기 칸 첫 글자 「볼」(글자마다 나무 훑기)', () => put('  ↳ 다시 그리기', typeSearch('볼')));
      await settle();
      time('찾기 칸 「볼트」', () => put('  ↳ 다시 그리기', typeSearch('볼트')));
      await settle();
      time('찾기 칸 「볼트 1」', () => put('  ↳ 다시 그리기', typeSearch('볼트 1')));
      await settle();
      time('찾기 칸 「부」(맞는 것 500개 넘음)', () => put('  ↳ 다시 그리기', typeSearch('부')));
      await settle();
      time('찾기 칸 비움(나무로 돌아감)', () => put('  ↳ 다시 그리기', typeSearch('')));
      await settle();
      time('모두 접기', () => a.collapseAll());
      await settle();
      a.setPickMode('deepest');
      await settle();
      time('3D 누름(가장 안쪽 — 접힌 조상 펼침 → 나무 다시 그리기)', () => a.onPick(pickOf(d, kids[20]!)));
      await settle();
      time('같은 정의 모두 고르기(볼트 4000 — 정의 표 줄 누름)', () => a.select({ kind: 'definition', name: BOLT }));
      await settle();
      time('깊은 노드 숨기기 체크(하나)', () => a.setNodeVisible(kids[30]!, false));
      await settle();
      time('깊은 노드 보이기 체크(하나)', () => a.setNodeVisible(kids[30]!, true));
      await settle();
      a.select({ kind: 'node', index: kids[40]! });
      await settle();
      time('분리해서 보기(깊은 노드 — 형제 9999 숨김)', () => a.isolateSelection());
      await settle();
      time('분리 풀기(모두 보이기)', () => a.unhideAll());
      await settle();
      time('장면 탭 누름(장면 1 — 너트 4000·태그 100 숨김, 구성 탭)', () => a.applyPage(0));
      await settle();
      time('장면 숨김 뒤 깊은 노드 숨기기 체크(숨긴 노드 4001)', () => a.setNodeVisible(kids[0]!, false));
      await settle();
      time('장면 탭 누름(장면 2 — 태그 100 숨김)', () => a.applyPage(1));
      await settle();
      time('태그·재질 탭 누름', () => tab('tags').click());
      await settle();
      time('태그 하나 숨기기 체크', () => a.setTagVisible('태그 5', false));
      await settle();
      time('태그 모두 숨기기', () => a.setAllTagsVisible(false));
      await settle();
      time('태그 모두 보기', () => a.setAllTagsVisible(true));
      await settle();
      time('숨긴 형상 보기 켜기(보기 설정)', () => a.setShowHidden(true));
      await settle();
      a.select({ kind: 'node', index: kids[50]! });
      await settle();
      time('선택 탭 누름(깊은 노드 정보)', () => tab('entity').click());
      await settle();
      time('선택 탭에서 다른 노드 고르기', () => a.select({ kind: 'node', index: kids[60]! }));
      await settle();
      time('정보 탭 누름(장면 카드 30)', () => tab('info').click());
      await settle();
      put('(재기 전체)', performance.now() - t0, `오류 ${uncaught.length}`);
      const over = rows.filter((r) => !r.입력.startsWith('(') && r.ms > 200).map((r) => `${r.입력} ${r.ms} ms`);
      console.log(`INP302 200 ms 넘음 ${over.length}: ${over.join(' | ')}`);
      expect(uncaught).toEqual([]);
    },
    900_000,
  );
});
