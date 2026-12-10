// @vitest-environment jsdom
/**
 * 267차: 끝값 장면 견딤 감사(새 주제 — 빈·아주 작은·아주 큰·원점에서 아주 먼 모델).
 * 기준: 망가지지는 않았지만 끝에 있는 모델 — (1) 빈 모델, (2) 모서리 하나·점 하나(범위 크기가 두 축·세 축에서 0), (3) 아주 작은 모델(전체 0.001 mm),
 * (4) 아주 큰 모델(한 변 1e9 mm), (5) 원점에서 아주 먼 모델(좌표 1e10 mm·크기 몇 m — 해석기가 먼 형상을 묶음 원점 둘레로 적는 꼴),
 * (6) 한 장면만(전환·지연 0)·장면 0·태그 0·재질 0, (7) 범위(scene.bounds)가 깨진 모델 — 을 열면
 * (가) 잡히지 않은 예외·끝나지 않는 반복이 없고 NaN·Infinity·undefined가 화면 글·속성·카메라에 없으며,
 * (나) 처음 보기·전체 보기·안개·단면 밀대 끝(0·1000)·그림 저장 창·정보 탭 범위 글이 쓸 만한 값을 내고,
 * (다) 아주 큰·아주 작은 길이·넓이·부피 글이 지수 꼴·NaN 없이 읽히며(아주 작은 값은 SketchUp 꼴 반올림 표시 「~」), 분수 줄이기가 곧 끝나고,
 * (라) 원점에서 먼 모델에서 처음 카메라·정보 탭 좌표·줄자 거리·Tab 후보·라벨 가림 열쇠가 앱 쪽 셈에서 정밀도를 잃지 않는다.
 * 실제 앱(SkpViewerApp + 실제 코어 뷰어 — 가짜 WebGL2, 해석 워커는 같은 스레드 — filetext264 꼴)에서 해석 워커가 예제 바이트를 실제로 푼 결과를
 * 경우마다 메모리에서 바꿔(좌표 배율·옮김·형상 바꾸기 — 큰 메시를 새로 만들지 않는다) 연다.
 * 고친 것(.runtime/r267/progress.md 표): 정보 탭 범위 글이 0.001 mm 모형에서 「0 × 0 × 0 mm」이던 것(infotab.ts — 짧은 모형은 소수 자리를 늘림),
 * 장면 하나·전환·지연 0인 모형의 장면 재생이 같은 장면을 0 ms마다 다시 적용하던 것(app.ts slideNext — 한 번 보인 뒤 멈춤),
 * 원점에서 먼 모형에서 좌표 크기에 비례한 같은 점 허용치(1e-9 × 1e10 mm = 10 mm)가 5 mm 떨어진 줄자 둘째 점·Tab 후보를 같은 점으로 보던 것
 * (snap.ts coordScale — 1 km보다 먼 좌표는 1 km 자리 허용치), 라벨·치수 끝 표시 가림 열쇠가 눈 자리를 7자리로 적어 1 m 안 옮김을 같은 보기로 보던 것(annotations.ts frameKey).
 */
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { projectToScreen, type CameraState, type ViewFrame } from 'opencad-viewer3d/camera';
import { FakeGL, fake2d } from '../fakegl/fakegl';
import { sampleSkpBytes } from '../../src/app/sample';
import { SkpViewerApp } from '../../src/app/app';
import { measureText, type SkpDoc } from '../../src/app/doc';
import type { ParseResult } from '../../src/app/protocol';
import type { MeasureToolResult } from '../../src/app/measure';
import { emptySceneNotice } from '../../src/worker/notice';
import { fmtNum, fmtPt } from '../../src/app/format';
import { DEFAULT_UNITS, formatArea, formatLength, formatVolume, type UnitsDisplay } from '../../src/app/units';
import { snapCandidates } from '../../src/app/snap';
import { frameKey } from '../../src/app/annotations';

type V = [number, number, number];

// ───────────────────────── 끝값 경우(해석 결과를 메모리에서 바꾼다) ─────────────────────────

/** 원점에서 먼 모델의 옮김(mm — 지도 좌표 꼴 1e10·4e9) */
const FAR: V = [1e10, 4e9, 0];
/** 예제의 가장 긴 변(mm) — 처음 경우(보통)에서 읽는다 */
let baseSize = 0;

type Meta = Record<string, unknown> & {
  camera?: { eye: number[]; target: number[]; height?: number };
  pages?: ({ camera?: { eye: number[]; target: number[]; height?: number } } & Record<string, unknown>)[];
  texts?: { point?: number[]; textPoint?: number[]; font?: { worldHeight?: number } }[];
  dimensions?: { textPoint: number[]; value: number; font?: { worldHeight?: number } }[];
  sectionPlanes?: { plane: number[]; size: number }[];
  annotationMarks?: Record<string, { geom: Float64Array; span: Float64Array }>;
  treeInfo?: { size: Float32Array; area: Float64Array; volume?: Float64Array };
  axes?: { origin: number[] } | null;
};

/** 장면 전체를 세계 p → k·p + t로 옮긴다(형상·범위·카메라·글·치수·단면·치수 끝 표시·나무 정보 크기 — 해석기처럼 먼 자리는 묶음 원점으로) */
function remap(res: ParseResult, k: number, t: V): void {
  const s = res.scene;
  const P = (p: readonly number[]): V => [p[0]! * k + t[0], p[1]! * k + t[1], p[2]! * k + t[2]];
  const geo = (g: { positions: Float32Array; origin?: V }): void => {
    for (let i = 0; i < g.positions.length; i++) g.positions[i] = g.positions[i]! * k;
    const o = P(g.origin ?? [0, 0, 0]);
    if (o.some((x) => x !== 0)) g.origin = o;
  };
  for (const g of [...s.meshes, ...s.lines, ...(s.points ?? [])]) geo(g as { positions: Float32Array; origin?: V });
  if (s.bounds) s.bounds = { min: P(s.bounds.min), max: P(s.bounds.max) };
  const m = s.meta as Meta;
  const cam = (c: { eye: number[]; target: number[]; height?: number } | undefined): void => {
    if (!c) return;
    c.eye = P(c.eye);
    c.target = P(c.target);
    if (typeof c.height === 'number') c.height *= k;
  };
  cam(m.camera);
  for (const p of m.pages ?? []) cam(p.camera);
  for (const x of m.texts ?? []) {
    if (x.point) x.point = P(x.point);
    if (x.textPoint) x.textPoint = P(x.textPoint);
    if (x.font?.worldHeight) x.font.worldHeight *= k;
  }
  for (const x of m.dimensions ?? []) {
    x.textPoint = P(x.textPoint);
    x.value *= k;
    if (x.font?.worldHeight) x.font.worldHeight *= k;
  }
  for (const x of m.sectionPlanes ?? []) {
    const [a, b, c, d] = x.plane as [number, number, number, number];
    x.plane = [a, b, c, d * k - (a * t[0] + b * t[1] + c * t[2])];
    x.size *= k;
  }
  for (const x of Object.values(m.annotationMarks ?? {})) {
    for (let i = 0; i + 2 < x.geom.length; i += 9) x.geom.set(P([x.geom[i]!, x.geom[i + 1]!, x.geom[i + 2]!]), i);
    for (let i = 0; i < x.span.length; i++) x.span[i] = x.span[i]! * k;
  }
  const ti = m.treeInfo;
  if (ti) {
    for (let i = 0; i < ti.size.length; i++) ti.size[i] = ti.size[i]! * k;
    for (let i = 0; i < ti.area.length; i++) ti.area[i] = ti.area[i]! * k * k;
    if (ti.volume) for (let i = 0; i < ti.volume.length; i++) ti.volume[i] = ti.volume[i]! * k * k * k;
  }
  if (m.axes?.origin) m.axes.origin = P(m.axes.origin);
}

/** 모서리 하나·점 하나뿐인 모델(나무·주석·장면·태그·재질 없음) */
function lone(res: ParseResult, kind: 'edge' | 'point'): void {
  const s = res.scene;
  const m = s.meta as Meta;
  s.meshes = [];
  delete s.textures;
  if (kind === 'edge') {
    s.lines = [{ id: 'e267', name: '모서리', positions: Float32Array.of(0, 0, 0, 1000, 0, 0), color: [0, 0, 0, 1], group: 'Layer0' }];
    s.points = [];
    s.bounds = { min: [0, 0, 0], max: [1000, 0, 0] };
  } else {
    s.lines = [];
    s.points = [{ id: 'p267', name: '점', positions: Float32Array.of(500, 500, 500), color: [0, 0, 0, 1], size: 5, group: 'Layer0' }];
    s.bounds = { min: [500, 500, 500], max: [500, 500, 500] };
    delete m.camera;
  }
  for (const key of ['tree', 'outline', 'treeInfo', 'extraItems', 'faceRuns', 'annotationItems', 'annotationMarks', 'attributes', 'modelAttrs', 'tagFolders', 'activePage']) delete m[key];
  Object.assign(m, { texts: [], dimensions: [], sectionPlanes: [], pages: [], tagStats: [], materialStats: [], tags: [], faces: 0, edges: kind === 'edge' ? 1 : 0, definitions: 0, instances: 0, materials: 0, triangles: 0, segments: kind === 'edge' ? 1 : 0 });
  delete res.images;
}

/** 장면 하나(전환·지연 0)·태그 0·재질 0 */
function single(res: ParseResult): void {
  const m = res.scene.meta as Meta;
  m.pages = [{ ...m.pages![0]!, transition: 0, delay: 0 }];
  Object.assign(m, { activePage: 0, tagStats: [], materialStats: [], tags: [], tagFolders: [], materials: 0 });
}

interface Case {
  name: string;
  /** 경우 꼴(지시문 (1)~(7)) */
  kind: string;
  shape: ((res: ParseResult, name: string) => void) | null;
}

const CASES: Case[] = [
  { name: 'normal.skp', kind: '보통(예제 그대로)', shape: null },
  { name: 'tiny.skp', kind: '(3) 전체 0.001 mm', shape: (r) => remap(r, 0.001 / baseSize, [0, 0, 0]) },
  { name: 'huge.skp', kind: '(4) 한 변 1e9 mm', shape: (r) => remap(r, 1e9 / baseSize, [0, 0, 0]) },
  { name: 'far.skp', kind: '(5) 좌표 1e10 mm', shape: (r) => remap(r, 1, FAR) },
  { name: 'edge.skp', kind: '(2)(6) 모서리 하나·장면 0·태그 0·재질 0', shape: (r) => lone(r, 'edge') },
  { name: 'point.skp', kind: '(2)(6) 점 하나(범위 크기 0)', shape: (r) => lone(r, 'point') },
  { name: 'one.skp', kind: '(6) 장면 하나·태그 0·재질 0', shape: single },
  {
    name: 'broken.skp',
    kind: '(7) 범위가 깨짐',
    shape: (r) => void (r.scene.bounds = { min: [NaN, 0, 0], max: [Infinity, 1, 1] }),
  },
];

// ───────────────────────── 해석 워커를 같은 스레드에서(filetext264 꼴 — 다음 결과 하나를 바꾼다) ─────────────────────────

let current: FakeParseWorker | null = null;
let shapeNext: ((res: ParseResult, name: string) => void) | null = null;
let nameNext = '';
const scope = {
  onmessage: null as ((ev: MessageEvent) => unknown) | null,
  postMessage(data: unknown): void {
    const w = current;
    if (w) setTimeout(() => w.deliver(data), 0);
  },
};
/** 해석 워커 흉내(같은 스레드). 풀기·지문·손질 워커는 만들지 못한다(같은 스레드에서 하거나 화면에서 한다) */
class FakeParseWorker {
  onmessage: ((ev: MessageEvent) => void) | null = null;
  onerror: ((ev: ErrorEvent) => void) | null = null;
  private dead = false;
  constructor(url: URL | string) {
    if (!String(url).includes('parse.worker')) throw new Error('이 시험은 해석 워커만 흉내 낸다');
    current = this;
  }
  postMessage(data: unknown): void {
    if (this.dead) return;
    setTimeout(() => void scope.onmessage?.({ data } as MessageEvent), 0);
  }
  deliver(data: unknown): void {
    if (this.dead) return;
    const m = data as { type?: string; result?: ParseResult };
    if (m?.type === 'done' && m.result && shapeNext) {
      const f = shapeNext;
      shapeNext = null;
      f(m.result, nameNext);
    }
    this.onmessage?.({ data } as MessageEvent);
  }
  terminate(): void {
    this.dead = true;
    if (current === this) current = null;
  }
}

// ───────────────────────── 실제 앱 ─────────────────────────

/** 번역층·다시 그리기를 기다린다: DOM이 매크로 작업 네 차례 잇달아 조용할 때까지, 마감 5초(공용 규칙 13번) */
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

/** 조건이 설 때까지(마감 5초 — 공용 규칙 13번) */
async function until(ok: () => boolean, what: string): Promise<void> {
  await vi.waitFor(
    () => {
      if (!ok()) throw new Error(what);
    },
    { timeout: 5_000, interval: 5 },
  );
}

/** 시험에서 부르는 앱 안쪽 */
interface Inner {
  doc: SkpDoc | null;
  viewer:
    | ({
        canvas: HTMLCanvasElement;
        getCamera(): CameraState;
        fit(animate?: boolean): Promise<boolean>;
        setFog(f: unknown): void;
        readonly section: { t: number; position: number } | null;
        dispose(): void;
      } & Record<string, unknown>)
    | null;
  measureTool:
    | ({
        mode: string | null;
        result: MeasureToolResult | null;
        pointCount: number;
        snapAt(...a: unknown[]): unknown;
        place(x: number, y: number, type: string): void;
        overlay: { frame(): ViewFrame | null };
        dispose(): void;
      } & Record<string, unknown>)
    | null;
  busy: boolean;
  sliding: boolean;
  userMoved: boolean;
  exportDialog: { isOpen: boolean } | null;
  els: { notice: HTMLElement; secRange: HTMLInputElement; stWarn: HTMLElement; sceneTabs: HTMLElement };
  ensureViewer(): Promise<boolean>;
  openFile(file: File): Promise<void>;
  setPanelOpen(on: boolean): void;
  setSectionAxis(axis: 'x' | 'y' | 'z' | null): void;
  setFogOn(on: boolean): void;
  savePng(): void;
  startSlideshow(): void;
  stopSlideshow(): void;
  applyPage(index: number, fromSlideshow?: boolean): number;
  toggleMeasure(on?: boolean): void;
}

const SAMPLE = sampleSkpBytes();
const skp = (name: string): File => new File([SAMPLE as BlobPart], name);
const undo: (() => void)[] = [];
/** 잡히지 않은 예외·약속 거부(process·창) */
const uncaught: string[] = [];
let a: Inner;
/** 보통 경우의 처음 카메라 대상점·범위(먼 모델의 기대 값 — 실행에서 읽는다) */
let baseTarget: V = [0, 0, 0];
let baseMin: V = [0, 0, 0];

/** 보고 한 줄: 콘솔과 시험 meta */
function note(task: { meta: object }, line: string): void {
  const m = task.meta as Record<string, unknown>;
  m.extreme267 = [...((m.extreme267 as string[] | undefined) ?? []), line];
  console.info(`[267차] ${line}`);
}

/** 화면 글·속성·입력 값에 든 깨진 수 글 */
const BAD = /NaN|Infinity|undefined/;
function badTexts(): string[] {
  const out: string[] = [];
  const w = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  for (let n = w.nextNode(); n; n = w.nextNode()) if (BAD.test(n.nodeValue ?? '')) out.push(`글 「${(n.nodeValue ?? '').slice(0, 80)}」`);
  for (const el of document.body.querySelectorAll('*')) {
    for (const at of el.attributes) if (BAD.test(at.value)) out.push(`${el.localName}[${at.name}]=${at.value.slice(0, 80)}`);
    if (el instanceof HTMLInputElement && BAD.test(el.value)) out.push(`${el.localName}.value=${el.value}`);
  }
  return out;
}

/** 카메라 수(방위·앙각·거리·시야각·대상점)가 모두 유한하고 거리가 양수인지 */
const camOk = (c: CameraState): boolean => [c.yaw, c.pitch, c.distance, c.fovY, ...c.target].every(Number.isFinite) && c.distance > 0;
const camText = (c: CameraState): string => `거리 ${c.distance.toPrecision(4)} · 대상점 ${c.target.map((x) => x.toPrecision(12)).join(', ')}`;

/** 정보 탭 줄(이름 → 값) */
async function infoRows(): Promise<Map<string, string>> {
  const b = document.querySelector<HTMLButtonElement>('#ptab-info');
  expect(b, '패널 「정보」 탭').toBeTruthy();
  b!.click();
  await settle();
  return new Map([...document.querySelectorAll('.prop-row')].map((r) => [r.querySelector('dt')?.textContent ?? '', r.querySelector('dd')?.textContent ?? '']));
}

/** 경우 하나를 연다(바꾼 해석 결과) — 걸린 ms */
async function open(c: Pick<Case, 'name' | 'shape'>): Promise<number> {
  shapeNext = c.shape;
  nameNext = c.name;
  const t0 = performance.now();
  await a.openFile(skp(c.name));
  await until(() => !a.busy, `${c.name} 여는 중`);
  await settle();
  return performance.now() - t0;
}

describe('267차: 실제 앱 — 빈·아주 작은·아주 큰·원점에서 아주 먼 모델을 열어도 NaN·멈춤 없이 쓸 만한 값', () => {
  beforeAll(async () => {
    // 앱이 기다리지 않고 받는 조각(탭 몸통·측정 도구·치수 끝 표시·속성 사전 칸·그림 저장·문맥 복구)을 미리 받아 둔다(ci-guard 5 — 모두 맨 위 곁효과 없음)
    await (await import('../../src/app/panel')).loadPanelTabs();
    for (const m of [import('../../src/app/measure'), import('../../src/app/dimmarks'), import('../../src/app/attrview'), import('../../src/app/exporter'), import('../../src/app/release')]) await m;
    // 해석 워커 모듈: 맨 위에서 self를 쥐므로(const ctx = self) 불러오는 동안만 self를 흉내 칸으로
    const selfDesc = Object.getOwnPropertyDescriptor(globalThis, 'self');
    Object.defineProperty(globalThis, 'self', { value: scope, configurable: true, writable: true });
    try {
      await import('../../src/worker/parse.worker');
    } finally {
      if (selfDesc) Object.defineProperty(globalThis, 'self', selfDesc);
      else Reflect.deleteProperty(globalThis, 'self');
    }
    expect(typeof scope.onmessage).toBe('function');
    vi.stubGlobal('Worker', FakeParseWorker);
    // jsdom Blob에는 arrayBuffer가 없다(해석기가 읽는다 — FileReader로)
    if (typeof Blob.prototype.arrayBuffer !== 'function') {
      Blob.prototype.arrayBuffer = function (this: Blob): Promise<ArrayBuffer> {
        return new Promise((ok, fail) => {
          const fr = new FileReader();
          fr.onload = () => ok(fr.result as ArrayBuffer);
          fr.onerror = () => fail(fr.error);
          fr.readAsArrayBuffer(this);
        });
      };
      undo.push(() => Reflect.deleteProperty(Blob.prototype, 'arrayBuffer'));
    }
    // 임시 주소(jsdom에 없다 — 문서의 견본·미리보기)
    const u = URL as unknown as Record<string, unknown>;
    const saved = [u.createObjectURL, u.revokeObjectURL];
    let urls = 0;
    u.createObjectURL = (): string => `blob:r267/${++urls}`;
    u.revokeObjectURL = (): void => undefined;
    undo.push(() => ([u.createObjectURL, u.revokeObjectURL] = saved));
    vi.stubGlobal(
      'ResizeObserver',
      class {
        observe(): void {}
        unobserve(): void {}
        disconnect(): void {}
      },
    );
    vi.stubGlobal('matchMedia', (media: string) => ({ matches: false, media, onchange: null, addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {}, dispatchEvent: () => true }));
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
    const onRejection = (r: unknown): void => void uncaught.push(`약속 거부: ${String(r)}`);
    const onException = (e: unknown): void => void uncaught.push(`예외: ${String(e)}`);
    const onWinError = (e: ErrorEvent): void => void uncaught.push(`창 오류: ${String(e.error ?? e.message)}`);
    const onWinRejection = (e: PromiseRejectionEvent): void => void uncaught.push(`창 약속 거부: ${String(e.reason)}`);
    process.on('unhandledRejection', onRejection);
    process.on('uncaughtException', onException);
    window.addEventListener('error', onWinError);
    window.addEventListener('unhandledrejection', onWinRejection);
    undo.push(() => {
      process.off('unhandledRejection', onRejection);
      process.off('uncaughtException', onException);
      window.removeEventListener('error', onWinError);
      window.removeEventListener('unhandledrejection', onWinRejection);
    });
    history.replaceState(null, '', '/opencad-skp/');
    const root = document.body.appendChild(document.createElement('div'));
    root.id = 'app';
    const s = new SkpViewerApp(root);
    s.mount();
    a = s as unknown as Inner;
    expect(await a.ensureViewer()).toBe(true);
    await until(() => !!a.measureTool, '측정 도구를 만드는 중');
    // 3D 보기 캔버스 CSS 크기(앱의 덧그림 투영 프레임·처음 보기 종횡비가 읽는다 — resize263 꼴)
    const cv = a.viewer!.canvas;
    Object.defineProperty(cv, 'clientWidth', { configurable: true, get: () => 800 });
    Object.defineProperty(cv, 'clientHeight', { configurable: true, get: () => 600 });
    undo.push(() => {
      Reflect.deleteProperty(cv, 'clientWidth');
      Reflect.deleteProperty(cv, 'clientHeight');
    });
    await settle();
  });
  afterAll(() => {
    a?.stopSlideshow();
    a?.measureTool?.dispose();
    a?.viewer?.dispose();
    document.body.innerHTML = '';
    history.replaceState(null, '', '/');
    for (const f of undo.splice(0).reverse()) f();
    vi.unstubAllGlobals();
  });

  it('(가)(나) 경우마다 열어 처음 보기·전체 보기·단면 밀대 끝·안개·그림 저장 창·정보 탭을 써도 NaN·Infinity가 없고 값이 쓸 만하다 — 보통 모델은 예전 그대로', async ({ task }) => {
    const errs = uncaught.length;
    const quiet = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    try {
      for (const c of CASES) {
        const ms = await open(c);
        expect.soft(a.doc?.name, `${c.kind} — 열림`).toBe(c.name);
        const d = a.doc!;
        const v = a.viewer!;
        if (c.name === 'normal.skp') {
          a.setPanelOpen(true);
          await settle();
          const b = d.scene.bounds!;
          baseSize = Math.max(b.max[0] - b.min[0], b.max[1] - b.min[1], b.max[2] - b.min[2]);
          baseTarget = [...v.getCamera().target] as V;
          baseMin = [...b.min] as V;
        }
        // (나) 처음 보기
        const first = v.getCamera();
        expect.soft(camOk(first), `${c.kind} — 처음 카메라 유한(${camText(first)})`).toBe(true);
        const userMoved = a.userMoved;
        // (나) 정보 탭 범위 글
        const rows = await infoRows();
        const size = rows.get('범위 크기') ?? '(없음)';
        // (나) 전체 보기(F)
        await v.fit(false);
        const fitted = v.getCamera();
        expect.soft(camOk(fitted), `${c.kind} — 전체 보기 카메라 유한(${camText(fitted)})`).toBe(true);
        // (나) 단면 밀대 끝(0·1000) — 축마다(모서리·점 모델은 범위 크기 0인 축)
        const secs: string[] = [];
        for (const axis of ['x', 'y', 'z'] as const) {
          a.setSectionAxis(axis);
          for (const value of ['0', '1000']) {
            a.els.secRange.value = value;
            a.els.secRange.dispatchEvent(new Event('input', { bubbles: true }));
            const st = v.section;
            expect.soft(!!st && Number.isFinite(st.t) && Number.isFinite(st.position) && st.t >= 0 && st.t <= 1, `${c.kind} — 단면 ${axis} ${value}: 유한한 자리(t ${st?.t} · ${st?.position})`).toBe(true);
            secs.push(`${axis}${value}=${st ? st.t.toFixed(3) : '없음'}`);
          }
        }
        a.setSectionAxis(null);
        // (나) 안개(스타일 기본 거리 — 장면 범위 대각선)
        const fog = vi.spyOn(v, 'setFog');
        let fogText = '';
        try {
          a.setFogOn(true);
          const f = fog.mock.calls.at(-1)?.[0] as { start: number; end: number } | null | undefined;
          expect.soft(!!f && Number.isFinite(f.start) && Number.isFinite(f.end) && f.start >= 0 && f.end > f.start, `${c.kind} — 안개 거리 유한(${f?.start}~${f?.end})`).toBe(true);
          fogText = f ? `${f.start.toPrecision(3)}~${f.end.toPrecision(3)}` : '없음';
          a.setFogOn(false);
        } finally {
          fog.mockRestore();
        }
        // (나) 그림 저장 창(크기 칸)
        a.savePng();
        await until(() => !!a.exportDialog?.isOpen, `${c.kind} — 그림 저장 창`);
        await settle();
        expect.soft(badTexts(), `${c.kind} — 그림 저장 창을 연 화면에 NaN·Infinity·undefined 없음`).toEqual([]);
        a.savePng();
        await settle();
        // (가) 화면 전체
        expect.soft(badTexts(), `${c.kind} — 화면 글·속성에 NaN·Infinity·undefined 없음`).toEqual([]);
        note(task, `${c.kind}: 열기 ${ms.toFixed(0)} ms · 처음 ${userMoved ? '파일 카메라' : '전체 보기'}(${camText(first)}) · 전체 보기 ${camText(fitted)} · 범위 크기 ${size} · 최소 ${rows.get('최소') ?? '없음'} · 안개 ${fogText} · 단면 ${secs.join(' ')}`);
        // 경우마다의 기대
        const b = d.scene.bounds;
        if (c.name === 'normal.skp' && b) {
          // 보통 크기는 예전 꼴 그대로(소수 1자리)
          const want = `${fmtNum(b.max[0] - b.min[0], 1)} × ${fmtNum(b.max[1] - b.min[1], 1)} × ${fmtNum(b.max[2] - b.min[2], 1)} mm`;
          expect.soft(size, '보통 모델 — 범위 크기 예전 꼴').toBe(want);
          expect.soft(rows.get('최소'), '보통 모델 — 최소 예전 꼴').toBe(fmtPt(b.min, 1));
          expect.soft(userMoved, '보통 모델 — 처음 보기는 파일 카메라').toBe(true);
        }
        if (c.name === 'tiny.skp') {
          // (다) 0.001 mm 모델의 범위 크기가 「0 × 0 × 0」으로 뭉개지지 않는다(0이 아닌 변은 0이 아닌 수)
          const parts = size.replace(/ mm$/, '').split(' × ').map(Number);
          expect.soft(parts.length === 3 && parts.every((x) => x > 0), `아주 작은 모델 — 범위 크기가 0으로 뭉개지지 않음(${size})`).toBe(true);
          expect.soft(userMoved, '아주 작은 모델 — 처음 보기는 파일 카메라').toBe(true);
        }
        if (c.name === 'huge.skp') expect.soft(size, '아주 큰 모델 — 범위 크기 글(지수 꼴 없음)').toMatch(/^[\d,]+(\.\d)? × [\d,]+(\.\d)? × [\d,]+(\.\d)? mm$/);
        // 308차: 정보 탭 길이 글은 천 단위 쉼표 없이(측정 띠와 같은 꼴 — numdisplay308)
        if (c.name === 'edge.skp') expect.soft(size, '모서리 하나 — 범위 크기').toBe('1000 × 0 × 0 mm');
        if (c.name === 'point.skp') expect.soft(size, '점 하나 — 범위 크기').toBe('0 × 0 × 0 mm');
        if (c.name === 'one.skp') expect.soft(a.els.sceneTabs.querySelectorAll('[role="tab"]').length, '장면 하나 — 장면 탭 하나').toBe(1);
        if (c.name === 'broken.skp') {
          expect.soft(d.coreIssues.map((x) => x.code), '깨진 범위 — 코어가 형상에서 다시 셈(경고)').toContain('bounds');
          expect.soft(a.els.stWarn.hidden, '깨진 범위 — 상태 막대 경고').toBe(false);
        }
      }
      // (1) 빈 모델: 이미 있는 알림(「모형이 비어 있습니다」)·열려 있던 문서 그대로·덮개 닫힘
      const before = a.doc?.name;
      const ms = await open({
        name: 'empty.skp',
        shape: (r, name) => {
          const s = r.scene;
          s.meshes = [];
          s.lines = [];
          s.points = [];
          delete s.bounds;
          delete s.textures;
          (s.meta as Meta).definitions = 0;
          r.empty = emptySceneNotice(s, name);
        },
      });
      await until(() => !a.els.notice.hidden, '빈 모델 알림');
      expect.soft(a.els.notice.textContent, '(1) 빈 모델 — 이미 있는 알림').toContain('비어 있습니다');
      // 479차: 전에는 「열려 있던 문서 그대로」(before)를 기대로 굳혔다 — SketchUp은 빈 모형도 열어 열린 모형을 바꾸므로 그 모형이 문서가 된다(tests/app/emptyopen479)
      expect.soft(before, '(1) 빈 모델 — 앞 문서가 있었음(바뀌는지 보려면)').not.toBe('empty.skp');
      expect.soft(a.doc?.name, '(1) 빈 모델 — 그 모형이 문서가 됨(479차)').toBe('empty.skp');
      expect.soft(badTexts(), '(1) 빈 모델 — 화면에 NaN 없음').toEqual([]);
      note(task, `(1) 빈 모델: 끝남 ${ms.toFixed(0)} ms · 알림 「${(a.els.notice.textContent ?? '').slice(0, 60)}」 · 문서 ${a.doc?.name}`);
    } finally {
      quiet.mockRestore();
    }
    expect(uncaught.slice(errs), '(가) 잡히지 않은 예외·약속 거부 없음').toEqual([]);
  });

  it('(라) 원점에서 먼 모델(1e10 mm) — 처음 카메라·정보 탭 좌표가 옮긴 그대로이고, 5 mm 떨어진 두 점을 줄자로 재고 Tab 후보로 가르며, 0.1 m 옮긴 보기는 라벨 가림 열쇠가 바뀐다', async ({ task }) => {
    const errs = uncaught.length;
    await open({ name: 'far-measure.skp', shape: (r) => remap(r, 1, FAR) });
    const d = a.doc!;
    const v = a.viewer!;
    // 처음 카메라: 파일 카메라를 옮긴 그대로(앱 쪽 셈 — float64)
    const cam = v.getCamera();
    const want = baseTarget.map((x, i) => x + FAR[i]!);
    expect.soft(cam.target.map((x, i) => Math.abs(x - want[i]!)).every((e) => e <= 1e-6), `처음 카메라 대상점이 옮긴 그대로(${camText(cam)})`).toBe(true);
    // 정보 탭 최소 좌표(1 mm 아래까지)
    const rows = await infoRows();
    expect.soft(rows.get('최소'), '정보 탭 최소 좌표').toBe(fmtPt(baseMin.map((x, i) => x + FAR[i]!), 1));
    // 줄자: 5 mm 떨어진 두 점(끝점 추정 — 화면 고르기 대신 추정을 준다)
    a.toggleMeasure(true);
    await until(() => a.measureTool?.mode === 'tape', '줄자');
    const tool = a.measureTool!;
    const A: V = [FAR[0] + 1000, FAR[1] + 1000, 0];
    const B: V = [A[0] + 5, A[1], A[2]];
    const snaps = [A, B].map((point) => ({ kind: 'endpoint', point, label: '끝점' }));
    const snapAt = vi.spyOn(tool, 'snapAt').mockImplementation(() => snaps.shift() ?? null);
    try {
      tool.place(400, 300, 'mouse');
      tool.place(402, 300, 'mouse');
    } finally {
      snapAt.mockRestore();
    }
    const r = tool.result;
    const dist = r?.kind === 'tape' ? r.distance : null;
    expect.soft(dist, '줄자 — 5 mm 떨어진 둘째 점을 찍어 잰다(같은 점으로 보지 않음)').toBeCloseTo(5, 6);
    expect.soft(r ? measureText(r, d.units, 1) : '(결과 없음)', '줄자 — 거리 글').toBe('거리 5 mm');
    // Tab 후보: 5 mm 떨어진 안내점 둘은 후보 둘
    const f = tool.overlay.frame();
    expect(f, '덧그림 투영 프레임').toBeTruthy();
    const g1: V = [cam.target[0], cam.target[1], cam.target[2]];
    const g2: V = [g1[0] + 5, g1[1], g1[2]];
    const at = projectToScreen(f!, g1)!;
    const cands = snapCandidates(() => ({ frame: f!, x: at[0], y: at[1], pick: null, scene: null, guides: [g1, g2] }));
    expect.soft(cands.length, 'Tab 후보 — 5 mm 떨어진 안내점 둘').toBe(2);
    // 라벨·치수 끝 표시 가림 열쇠: 눈을 0.1 m 옮긴 보기는 다른 열쇠(같은 보기는 같은 열쇠)
    const moved: ViewFrame = { ...f!, eye: [f!.eye[0] + 100, f!.eye[1], f!.eye[2]] };
    expect.soft(frameKey(f!), '가림 열쇠 — 같은 보기').toBe(frameKey({ ...f! }));
    expect.soft(frameKey(moved), '가림 열쇠 — 0.1 m 옮긴 보기').not.toBe(frameKey(f!));
    a.toggleMeasure(false);
    note(task, `(라) 먼 모델: ${camText(cam)} · 최소 ${rows.get('최소')} · 줄자 ${dist ?? '결과 없음'}(점 ${tool.pointCount}) · Tab 후보 ${cands.length} · 눈 ${f!.eye.map((x) => x.toPrecision(12)).join(', ')}`);
    expect(uncaught.slice(errs), '잡히지 않은 예외 없음').toEqual([]);
  });

  it('(가)(6) 장면 하나(전환·지연 0) — 장면 재생이 같은 장면을 0 ms마다 다시 적용하지 않고 한 번 보인 뒤 멈춘다', async ({ task }) => {
    await open({ name: 'one-play.skp', shape: single });
    expect(a.doc!.pages.length).toBe(1);
    const apply = vi.spyOn(a, 'applyPage');
    // 369차(CI — 실시간 기다림): 장면 시간을 진짜 시계로 기다리지 않고 가짜 시계(넘기기 시계·Date)로 넘긴다 — 이 시험은 시간 길이가 아니라
    // 「멈출 때까지 같은 장면을 몇 번 적용하는가」를 본다(0 ms 사슬이면 가짜 시간 3초 동안 수십 번 — 또는 가짜 시계의 시계 수 한도에 걸려 던짐). 마감 3초·20 ms 걸음 그대로
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'Date'] });
    try {
      a.startSlideshow();
      // 322차: 장면 하나 보이는 시간은 0.5초 밑으로 내리지 않는다(WCAG 2.3.1 — motion322) — 전에는 100 ms 뒤 보았다. 멈출 때까지(마감 3초 — 공용 규칙 13번;
      // 0 ms 사슬이면 그동안 수십 번 적용)
      const t0 = Date.now();
      for (const end = t0 + 3000; a.sliding && Date.now() < end; ) vi.advanceTimersByTime(20);
      const n = apply.mock.calls.length;
      const still = a.sliding;
      a.stopSlideshow();
      note(task, `(6) 장면 하나 재생: 멈출 때까지 ${Date.now() - t0} ms(가짜 시계) 동안 장면 적용 ${n}번 · 재생 중 ${still}`);
      expect.soft(n, '멈출 때까지 장면 적용 수').toBeLessThanOrEqual(2);
      expect.soft(still, '한 번 보인 뒤 재생 멈춤').toBe(false);
    } finally {
      a.stopSlideshow();
      apply.mockRestore();
      vi.useRealTimers();
    }
  });

  it('(다) 아주 큰·아주 작은 길이·넓이·부피 글은 지수 꼴·NaN 없이 읽히고 아주 작은 값은 「~」, 분수 줄이기는 곧 끝난다', ({ task }) => {
    const units: UnitsDisplay[] = [
      DEFAULT_UNITS,
      { ...DEFAULT_UNITS, lengthUnit: 'm', lengthPrecision: 3 },
      { ...DEFAULT_UNITS, lengthUnit: 'inch', lengthPrecision: 2 },
      { ...DEFAULT_UNITS, lengthUnit: 'inch', lengthFormat: 'architectural', lengthPrecision: 6 },
      { ...DEFAULT_UNITS, lengthUnit: 'inch', lengthFormat: 'fractional', lengthPrecision: 6 },
      { ...DEFAULT_UNITS, lengthUnit: 'feet', lengthFormat: 'engineering', lengthPrecision: 2 },
    ];
    const t0 = performance.now();
    const seen: string[] = [];
    for (const u of units) {
      for (const mm of [0.001, 1e9, 1e10, -1e10]) {
        const s = formatLength(mm, u);
        expect.soft(s, `길이 ${mm} mm (${u.lengthFormat} ${u.lengthUnit})`).not.toMatch(/e[+-]|NaN|Infinity|^$/);
        if (mm === 0.001) expect.soft(s.startsWith('~ '), `0.001 mm는 반올림 표시(${s})`).toBe(true);
        seen.push(s);
      }
      for (const [mm2, mm3] of [
        [1e-6, 1e-9],
        [1e18, 1e27],
      ] as const) {
        const s = `${formatArea(mm2, u)} · ${formatVolume(mm3, u)}`;
        expect.soft(s, `넓이 ${mm2} mm² · 부피 ${mm3} mm³`).not.toMatch(/e[+-]|NaN|Infinity/);
        seen.push(s);
      }
    }
    expect.soft(fmtNum(1e10, 1), '정보 탭 수 꼴 — 1e10(308차: 천 단위 쉼표 없이)').toBe('10000000000');
    const ms = performance.now() - t0;
    expect.soft(ms, '글 만들기(분수 줄이기 포함)가 곧 끝남').toBeLessThan(500);
    note(task, `(다) ${seen.length}개 ${ms.toFixed(1)} ms — ${seen.slice(0, 8).join(' | ')} …`);
  });
});
