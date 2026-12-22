// @vitest-environment jsdom
/**
 * 495차(STEP 500차 꼴 — NFD 이름 찾기): macOS에서 만든 SketchUp 모형은 그룹·컴포넌트·태그 이름을 한글 자모를 푼 꼴(NFD)로 담을 수 있고,
 * 한글 입력기로 치는 찾는 글은 모은 꼴(NFC)이다. 두 꼴은 화면에 같은 글자로 보이지만 코드 단위가 달라 `toLowerCase().includes`만으로 견주면
 * 못 찾는다(W3C Character Model: String Matching §2.2.1·§3.2.2.3 — STEP 500차 인용). 이 앱은 302차부터 찾는 글(normalizeQuery)과
 * 나무 이름·정의·태그(쥔 folded)를 모두 NFC·소문자로 접어 견준다(코드 읽기). 실제 앱의 구성 탭 찾기 칸에 글을 쳐서 찾은 수 글로 센다 —
 * NFD 이름·정의·태그를 NFC 글로 찾는지, 대조(NFD 찾는 글·대소문자·NFC 이름·없는 이름)와 보이는 이름 글자가 받은 그대로(NFD)인지.
 * 실제 앱(가짜 WebGL2), 파일 끝에 가짜·시계·감시를 되돌린다(공용 규칙 18번).
 */
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import type { Scene3d } from 'opencad-viewer3d';
import { FakeGL, fake2d } from '../fakegl/fakegl';
import { createDoc, type SkpDoc } from '../../src/app/doc';
import { SkpViewerApp } from '../../src/app/app';
import { edgesFrom, facesFrom } from '../../src/entities';
import type { SkpDefinition, SkpEdge, SkpEntities, SkpFace, SkpInstance, SkpModel } from '../../src/model';
import { buildSceneParts } from '../../src/scene';
import { skpToScene } from '../../src/index';
import { mfcOf, vffOf, type Ents, type Model } from '../twowriters';

const nfd = (s: string): string => s.normalize('NFD');

const at = (x: number): Float64Array => Float64Array.from([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, x, 0, 0, 1]);

/** 1×1 정사각형 면 하나 */
function square(): SkpEntities {
  const edges: SkpEdge[] = [0, 1, 2, 3].map((j) => ({ a: j, b: (j + 1) % 4, flags: 0 }));
  const faces: SkpFace[] = [{ loops: [[0, 1, 2, 3]], normal: [1, 0, 0], flags: 0, loopEdges: [[0, 1, 2, 3]] }];
  return { points: Float64Array.from([0, 0, 0, 0, 1, 0, 0, 1, 1, 0, 0, 1]), faces: facesFrom(faces), edges: edgesFrom(edges), instances: [] };
}

const EMPTY: SkpEntities = { points: new Float64Array(), faces: facesFrom([]), edges: edgesFrom([]), instances: [] };

/**
 * 모형 바로 아래 넷: NFD 이름 그룹 「서랍장」, NFD 정의 이름 「문짝」의 컴포넌트(이름 X1), NFD 태그 「가구」를 단 컴포넌트 「Chair」, NFC 이름 그룹 「선반」(대조)
 */
function nfdDoc(): SkpDoc {
  const defs = new Map<number, SkpDefinition>([
    [1, { id: 1, name: 'G1', kind: 'group', entities: square() }],
    [2, { id: 2, name: nfd('문짝'), entities: square() }],
    [3, { id: 3, name: 'D3', entities: square() }],
    [4, { id: 4, name: 'G4', kind: 'group', entities: square() }],
  ]);
  const kids: SkpInstance[] = [
    { definition: 1, matrix: at(0), flags: 0, kind: 'group', name: nfd('서랍장') },
    { definition: 2, matrix: at(3), flags: 0, kind: 'component', name: 'X1' },
    { definition: 3, matrix: at(6), flags: 0, kind: 'component', layer: 2, name: 'Chair' },
    { definition: 4, matrix: at(9), flags: 0, kind: 'group', name: '선반' },
  ];
  const model: SkpModel = {
    materials: new Map(),
    layers: new Map<number, string>([
      [1, 'Layer0'],
      [2, nfd('가구')],
    ]),
    defaultLayer: 1,
    definitions: defs,
    root: { ...EMPTY, instances: kids },
    counts: { vertices: 0, edges: 0, faces: 4, instances: 4 },
    warnings: [],
  };
  const p = buildSceneParts(model, new Map(), 1, { outline: true });
  const meta: Record<string, unknown> = { tree: p.tree, outline: p.outline, faceRuns: p.faceRuns, tagStats: p.tags, materialStats: p.materials };
  const scene: Scene3d = { name: 'nfd', units: 'inch', meshes: p.meshes, lines: p.lines, meta };
  if (p.bounds) scene.bounds = p.bounds;
  return createDoc(`${nfd('한글')}.skp`, 1, { scene, ms: 1 });
}

/** 찾는 글 · 찾은 수 · 무엇을 보는지 */
const CASES: [string, number, string][] = [
  ['서랍', 1, 'NFD 이름 그룹을 NFC 글로'],
  ['문짝', 1, 'NFD 정의 이름을 NFC 글로'],
  ['가구', 1, 'NFD 태그 이름을 NFC 글로'],
  [nfd('서랍'), 1, '대조: NFD 찾는 글'],
  ['CHAIR', 1, '대조: 대소문자'],
  ['ｃｈａｉｒ', 1, '555차: 전각으로 친 글'],
  ['ｘ１', 1, '555차: 전각 소문자·숫자'],
  ['선반', 1, '대조: NFC 이름'],
  ['없는 이름', 0, '대조: 없는 이름'],
];

interface Inner {
  viewer: { dispose(): void } | null;
  measureTool: { dispose(): void } | null;
  ensureViewer(): Promise<boolean>;
  setDoc(d: SkpDoc): Promise<void>;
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

/** 앱 문서를 바꾸고 나눠 올리기가 끝날 때까지 틀을 돌린다(마감 시간 안) */
async function show(d: SkpDoc): Promise<void> {
  let finished = false;
  const p = a.setDoc(d).then(() => void (finished = true));
  for (const end = Date.now() + 10_000; !finished && Date.now() < end; ) {
    const list = [...frames.values()];
    frames.clear();
    for (const cb of list) cb(performance.now());
    await new Promise((r) => setTimeout(r, 0));
  }
  await p;
  await settle();
}

/** 찾기 칸에 글을 넣고(입력 사건) 미룬 다시 그리기(120 ms)를 그 자리에서 돌린다 */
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
  expect(refill, '찾기 칸 미룸(120 ms)').not.toBeNull();
  (refill as unknown as () => void)();
}

/** 보이는 찾은 수 글 */
const foundNote = (): string =>
  [...document.querySelectorAll<HTMLElement>('.search-note')]
    .filter((el) => !el.hidden)
    .map((el) => el.textContent ?? '')
    .join(' | ');

const foundCount = (): number | null => {
  const t = foundNote();
  if (t === '찾은 항목이 없습니다.') return 0;
  const m = /^찾은 항목 (\d+)개$/.exec(t);
  return m ? Number(m[1]) : null;
};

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
  await show(nfdDoc());
  document.getElementById('ptab-outline')!.click();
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

describe('495차 NFD 이름 찾기 — 구성 탭 찾기 칸(실제 앱)', () => {
  it.each(CASES)('「%s」 → 찾은 항목 %i개(%s)', (query, want) => {
    typeSearch(query);
    expect([foundCount(), foundNote()]).toEqual([want, want ? `찾은 항목 ${want}개` : '찾은 항목이 없습니다.']);
    expect(uncaught).toEqual([]);
  });

  it('556차: 재질·설명으로 찾은 줄은 까닭을 앱 글(옮김) + 파일 글(그대로)로 보인다', async () => {
    const d = nfdDoc();
    d.treeInfo = { ...d.treeInfo!, attrs: new Int32Array(4).fill(-1), definitionAttrs: new Int32Array(4).fill(-1), definitionDescription: d.tree!.definitionNames.map((n) => (n === 'D3' ? '정의 이음새' : '')) };
    d.meshMaterial.set(d.scene.meshes[0]!.id, nfd('오크'));
    const openOutline = async (doc: SkpDoc): Promise<void> => {
      await show(doc);
      document.getElementById('ptab-outline')!.click();
      await settle();
    };
    await openOutline(d);
    const why = (): (string | null)[] => [...document.querySelectorAll('.search-row .name')].map((e) => e.querySelector('.why')?.textContent ?? null);
    typeSearch('오크');
    const first = why();
    expect(first.length).toBeGreaterThan(0);
    expect(new Set(first)).toEqual(new Set([`재질 · ${nfd('오크')}`]));
    typeSearch('이음새');
    expect(why()).toEqual(['설명 · 정의 이음새']);
    typeSearch('chair');
    expect(why(), '이름으로 맞은 줄에는 까닭 없음').toEqual([null]);
    typeSearch('');
    await openOutline(nfdDoc());
    expect(uncaught).toEqual([]);
  });

  it('557차: 찾은 줄도 나무 줄처럼 모형에서 숨긴 것과 태그가 꺼진 것을 가르고, 그룹 밖 형상은 재질로 찾아 끝줄에 둔다(두 꼴)', async () => {
    const at13 = (x: number): number[] => [1, 0, 0, 0, 1, 0, 0, 0, 1, x, 0, 0, 1];
    const quad: Ents = { pts: [[0, 0, 0], [10, 0, 0], [10, 10, 0], [0, 10, 0]], faces: [{ loops: [[0, 1, 2, 3]], mat: 0 }] };
    const m: Model = {
      layers: [{ name: 'Layer0' }, { name: '꺼진 태그', hidden: true }],
      materials: [{ name: '오크', rgb: [200, 150, 90] }],
      defs: [
        { name: '의자', kind: 'component', ents: quad },
        { name: 'Group#1', kind: 'group', ents: { insts: [{ kind: 'component', def: 0, name: '안 의자', m: at13(0) }] } },
      ],
      root: {
        ...quad,
        insts: [
          { kind: 'group', def: 1, name: '숨긴 방', m: at13(60), hidden: true },
          { kind: 'component', def: 0, name: '보임', m: at13(20) },
          { kind: 'component', def: 0, name: '숨은 것', m: at13(40), hidden: true },
          { kind: 'component', def: 0, name: '태그 끔', m: at13(80), layer: 1 },
        ],
      },
    };
    const rows = (): string[] =>
      [...document.querySelectorAll<HTMLElement>('.panel [role=treeitem]')].map((e) => {
        const cls = ['model-hidden', 'dimmed', 'empty'].filter((c) => e.classList.contains(c));
        const chips = [...e.querySelectorAll('.chip')].map((c) => c.textContent);
        return [e.querySelector('.name')!.firstChild!.textContent, ...cls, ...chips].join(' ');
      });
    const HIDDEN = 'model-hidden 숨김';
    for (const bytes of [vffOf(m), mfcOf(m)]) {
      await show(createDoc('숨김.skp', 1, { scene: skpToScene(bytes, { name: '숨김', outline: true, extras: true }), ms: 1 }));
      document.getElementById('ptab-outline')!.click();
      await settle();
      const loose = '모형에 바로 놓인 형상';
      // 나무 줄(견줄 것): 숨긴 방은 접힌 채
      expect(rows().sort()).toEqual([loose, `숨긴 방 ${HIDDEN}`, '보임', `숨은 것 ${HIDDEN}`, '태그 끔 dimmed'].sort());
      typeSearch('오크');
      const got = rows();
      // 숨긴 그룹 안의 것도 숨긴 것이다. 그룹 밖 형상은 끝줄
      expect([...got].sort()).toEqual([loose, `안 의자 ${HIDDEN}`, '보임', `숨은 것 ${HIDDEN}`, '태그 끔 dimmed'].sort());
      expect(got.at(-1)).toBe(loose);
      expect(foundNote()).toBe('찾은 항목 5개');
      const all = [...document.querySelectorAll<HTMLElement>('.panel [role=treeitem]')];
      expect(all.map((e) => [e.getAttribute('aria-posinset'), e.getAttribute('aria-setsize')].join('/'))).toEqual(['1/5', '2/5', '3/5', '4/5', '5/5']);
      expect(new Set(all.map((e) => e.querySelector('.why')?.textContent))).toEqual(new Set(['재질 · 오크']));
      typeSearch('보임');
      expect(rows()).toEqual(['보임']);
      typeSearch('');
    }
    await show(nfdDoc());
    document.getElementById('ptab-outline')!.click();
    await settle();
    expect(uncaught).toEqual([]);
  });

  it('보이는 이름 글자는 받은 그대로(NFD) — 찾기는 견줄 때만 접는다', async () => {
    typeSearch('서랍');
    await settle();
    const panel = document.getElementById('ptab-outline')!.closest('#app')!;
    const text = panel.textContent ?? '';
    expect([text.includes(nfd('서랍장')), text.includes('서랍장')]).toEqual([true, false]);
    typeSearch('');
    await settle();
    expect(foundNote()).toBe('');
    expect(uncaught).toEqual([]);
  });
});
