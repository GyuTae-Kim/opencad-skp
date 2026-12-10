// @vitest-environment jsdom
/**
 * 467차(466차 후보 표의 남은 다섯 가운데 ①~④ — 리드가 정함): 사용자에게 가장 잘 보이는 것부터 실제 앱(SkpViewerApp + 코어 뷰어, annotsnap466 꼴 —
 * 가짜 WebGL2·가짜 그림 틀)으로 센다. ②(옛 판 반지름 치수 x축 0 — mfcradial426)·③(글·주석 위치 벡터 — 423차 판정)은 이미 굳어 뺐다.
 * ④ 이미지 개체 모서리의 놓은 뒤 넘침(README 432·433차 「세지 않음」): 434차가 장면 쌓기(buildSceneParts — 놓은 범위 상자가 유한하지 않거나
 *   Float32 밖인 배치는 그리지 않고 알림)에서 고쳐 imageover434가 장면 단위로 굳혔지만, 앱 화면(장면 맞춤 카메라·정보 탭 범위 크기)으로는 세지 않았다.
 *   여기서: 넘친 이미지 배치를 둔 문서의 카메라가 이미지 없는 문서와 같고 유한한지, 정보 탭에 무한·NaN 글이 없는지.
 * ① 수 아닌 위치 값(439·440차 — 함수 단위 시험만): 해석기(scene-meta locationMeta)를 거친 값과 meta.location에 바로 넣은 값(앱 doc readLocation만 거름)
 *   모두 정보 탭에 「NaN」·「Infinity」·「undefined」 글이 없는지.
 * 셈(467차): ④ 셋·① 일곱 모두 0(넘친 이미지는 빠지고 알림 하나, 카메라는 이미지 없는 문서와 같음 / 수 아닌 위치는 행이 빠짐) — 앱 코드는 바꾸지 않고 가드로 굳힌다.
 */
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import type { CameraState } from 'opencad-viewer3d/camera';
import { FakeGL, fake2d } from '../fakegl/fakegl';
import { skpToScene } from '../../src/index';
import { createDoc, type SkpDoc } from '../../src/app/doc';
import { SAMPLE_NAME, sampleSkpBytes } from '../../src/app/sample';
import { SkpViewerApp } from '../../src/app/app';
import type { SkpDefinition, SkpEntities, SkpModel } from '../../src/model';
import { buildSceneParts } from '../../src/scene';
import { edgesFrom, facesFrom } from '../../src/entities';
import { locationMeta } from '../../src/scene-meta';

type Scene = ReturnType<typeof skpToScene>;
const SKIPPED = '정의·변환이 없는 인스턴스를 건너뛰었습니다';
/** 정보 탭에 나오면 안 되는 글 */
const BAD = /NaN|Infinity|undefined|∞/;

// ───────────────────────── 합성 모형(imageover434 꼴) ─────────────────────────

function ents(o: Partial<SkpEntities> = {}): SkpEntities {
  return { points: new Float64Array(), faces: facesFrom([]), edges: edgesFrom([]), instances: [], ...o };
}

/** 고른 배율 s로 키우기(열 우선) */
const place = (s: number): Float64Array => Float64Array.from([s, 0, 0, 0, 0, s, 0, 0, 0, 0, s, 0, 0, 0, 0, 1]);

/** 바닥(z=0)에 놓인 정사각 면 하나(한 변 w) — 원점에서 x0만큼 */
function quad(x0: number, w: number): SkpEntities {
  return ents({
    points: Float64Array.from([x0, 0, 0, x0 + w, 0, 0, x0 + w, w, 0, x0, w, 0]),
    faces: facesFrom([{ loops: [[0, 1, 2, 3]], normal: [0, 0, 1], flags: 0 }]),
  });
}

/** 바깥의 멀쩡한 면(-50~-40) + 이미지(그림 면 한 변 4)를 배율 s 배치 n겹 안에(n = 0이면 이미지 없음) */
function imageModel(n: number, s: number): SkpModel {
  const defs = new Map<number, SkpDefinition>([[1, { id: 1, name: 'Image', entities: quad(0, 4), kind: 'image' }]]);
  for (let k = 2; k <= n; k++) {
    const e = ents();
    e.instances = [{ definition: k - 1, matrix: place(s), flags: 0, kind: k - 1 === 1 ? 'image' : 'component' }];
    defs.set(k, { id: k, name: `C${k}`, entities: e });
  }
  const root = quad(-50, 10);
  if (n > 0) root.instances = [{ definition: n, matrix: place(s), flags: 0, kind: n === 1 ? 'image' : 'component' }];
  return {
    materials: new Map(),
    layers: new Map([[1, 'Layer0']]),
    defaultLayer: 1,
    definitions: defs,
    root,
    counts: { vertices: 0, edges: 0, faces: 0, instances: root.instances.length },
    warnings: [],
  };
}

const SAMPLE = sampleSkpBytes(undefined, (s) => s);
const UNITS = skpToScene(SAMPLE, { name: SAMPLE_NAME }).units;

/** 합성 모형 → 장면(src/index.ts sceneFrom의 장면 꼴 — 그물·선분·점·범위·맞춤 범위·경고) */
function imageDoc(name: string, n: number, s: number): SkpDoc {
  const p = buildSceneParts(imageModel(n, s), new Map(), 1);
  const scene: Scene = { name, units: UNITS, meshes: p.meshes, lines: p.lines, warnings: [...p.warnings], meta: { format: 'SketchUp', faceRuns: p.faceRuns } };
  if (p.points.length) scene.points = p.points;
  if (p.bounds) scene.bounds = p.bounds;
  scene.fitRange = 'visible';
  return createDoc(name, 1_000, { scene, ms: 12 });
}

/** [꼴, 배치 겹 n, 배율] — 넘치면 이미지는 빠지고 장면 맞춤은 이미지 없는 문서와 같아야 한다 */
const OVER: readonly (readonly [string, number, number])[] = [
  ['배율 1e13 세 겹 — 모서리 4e39(Float32 밖)', 3, 1e13],
  ['배율 1e13 스물다섯 겹 — 모서리 무한(f64 넘침)', 25, 1e13],
  ['배율 1e200 두 겹 — 곱한 배치에 무한·NaN', 2, 1e200],
];

// ───────────────────────── 위치 값 ─────────────────────────

/** shadow = 그림자 설정(해석기 칸), geo = GeoReference 사전, direct = meta.location에 바로(해석기를 거치지 않음) */
interface Loc {
  shadow?: Record<string, unknown>;
  geo?: Record<string, unknown>;
  direct?: Record<string, unknown>;
}
/** [꼴, 값, 「위도·경도」 행이 있어야 하는지] */
const LOCS: readonly (readonly [string, Loc, boolean])[] = [
  ['그림자 위경도 NaN', { shadow: { city: 'Seoul', latitude: NaN, longitude: NaN } }, false],
  ['그림자 위경도 ±무한', { shadow: { latitude: Infinity, longitude: -Infinity } }, false],
  ['위도만 NaN(경도 127)', { shadow: { latitude: NaN, longitude: 127 } }, false],
  ['지리 참조 위경도 NaN·무한', { shadow: { latitude: 37.5, longitude: 127 }, geo: { UsesGeoReferencing: true, Latitude: NaN, Longitude: Infinity } }, false],
  ['시간대 NaN·북쪽 NaN(위경도는 멀쩡)', { shadow: { latitude: 37.5, longitude: 127, tz: NaN, north: [NaN, NaN, 0] } }, true],
  ['meta.location에 바로 NaN·±무한', { direct: { georeferenced: true, latitude: NaN, longitude: Infinity, tz: -Infinity, northAngle: NaN } }, false],
  ['meta.location에 바로 수 꼴 글·undefined', { direct: { latitude: 'NaN', longitude: '127', tz: 'x', northAngle: undefined } }, false],
];

function locDoc(i: number, l: Loc): SkpDoc {
  const scene = skpToScene(SAMPLE, { name: SAMPLE_NAME, outline: true });
  const meta = (scene.meta ?? {}) as Record<string, unknown>;
  meta.location = l.direct ?? locationMeta({ shadowInfo: l.shadow, properties: l.geo ? { GeoReference: l.geo } : undefined } as Parameters<typeof locationMeta>[0]);
  (scene as { meta?: unknown }).meta = meta;
  return createDoc(`loc${i}-${SAMPLE_NAME}`, SAMPLE.length, { scene, ms: 12 });
}

// ───────────────────────── 실제 앱(annotsnap466 꼴) ─────────────────────────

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
  viewer: { dispose(): void; getCamera(): CameraState } | null;
  measureTool: { dispose(): void } | null;
  ensureViewer(): Promise<boolean>;
  setDoc(d: SkpDoc): Promise<void>;
  showInfoTab(): void;
}

const undo: (() => void)[] = [];
const uncaught: unknown[] = [];
const onError = (e: Event): void => void uncaught.push((e as ErrorEvent).error ?? (e as PromiseRejectionEvent).reason ?? e);
let a: Inner;
/** 이미지 없는 문서(A)·멀쩡한 이미지 문서(B)의 카메라 */
let camA: CameraState;
let camB: CameraState;
let infoA = '';

/** 문서를 열고(장면 맞춤) 카메라를 JSON으로 떠 둔다(무한·NaN은 null이 된다) */
async function open(d: SkpDoc): Promise<CameraState> {
  await a.setDoc(d);
  frame();
  await settle();
  return JSON.parse(JSON.stringify(a.viewer!.getCamera())) as CameraState;
}

/** 정보 탭을 열고 화면 글 */
async function infoText(): Promise<string> {
  a.showInfoTab();
  frame();
  await settle();
  return document.body.textContent ?? '';
}

const finiteCam = (c: CameraState): boolean => !JSON.stringify(c).includes('null');
const same = (p: CameraState, q: CameraState): boolean =>
  Math.abs(p.distance - q.distance) <= 1e-9 * Math.abs(q.distance) && p.target.every((v, i) => Math.abs(v - q.target[i]!) <= 1e-9 * Math.max(1, Math.abs(q.target[i]!)));
const meshFinite = (d: SkpDoc): boolean => d.scene.meshes.every((m) => Array.from(m.positions).every(Number.isFinite));

describe('467차: 실제 앱 — 넘친 이미지 개체·수 아닌 위치 값이 화면(장면 맞춤·정보 탭)에 무한·NaN으로 나오지 않음', () => {
  beforeAll(async () => {
    // 앱이 기다리지 않고 받는 조각을 미리 받아 둔다(ci-guard 5 — 모두 맨 위 곁효과 없음)
    await (await import('../../src/app/panel')).loadPanelTabs();
    for (const m of [import('../../src/app/measure'), import('../../src/app/dimmarks'), import('../../src/app/release'), import('../../src/app/attrview'), import('../../src/app/exporter')]) await m;
    vi.stubGlobal(
      'ResizeObserver',
      class {
        observe(): void {}
        unobserve(): void {}
        disconnect(): void {}
      },
    );
    vi.stubGlobal('matchMedia', (media: string) => ({
      media,
      matches: media === '(prefers-reduced-motion: reduce)',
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
    Object.defineProperty(HTMLCanvasElement.prototype, 'clientWidth', { configurable: true, get: () => 640 });
    Object.defineProperty(HTMLCanvasElement.prototype, 'clientHeight', { configurable: true, get: () => 480 });
    undo.push(() => {
      Reflect.deleteProperty(HTMLCanvasElement.prototype, 'clientWidth');
      Reflect.deleteProperty(HTMLCanvasElement.prototype, 'clientHeight');
    });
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

    camA = await open(imageDoc('a-image467.skp', 0, 1));
    infoA = await infoText();
    camB = await open(imageDoc('b-image467.skp', 1, 10));
  });
  afterAll(() => {
    a?.measureTool?.dispose();
    a?.viewer?.dispose();
    document.body.innerHTML = '';
    history.replaceState(null, '', '/');
    for (const f of undo.splice(0).reverse()) f();
    vi.unstubAllGlobals();
    frames.clear();
  });

  it('시험 틀: 이미지 없는 문서(A)와 멀쩡한 이미지 문서(B) — 카메라가 유한하고 서로 다르며(이미지가 맞춤에 듦) 정보 탭에 범위 크기', () => {
    expect([finiteCam(camA), finiteCam(camB)]).toEqual([true, true]);
    expect(same(camA, camB)).toBe(false);
    expect((a.doc!.scene.warnings ?? []).filter((w) => w === SKIPPED)).toEqual([]);
    expect(infoA).toContain('범위 크기');
    expect(infoA).not.toMatch(BAD);
    expect([frameErrors, uncaught]).toEqual([[], []]);
  });

  it.each(OVER)('④ %s: 이미지는 빠지고 「건너뜀」 알림 하나, 카메라는 A와 같고 유한, 정보 탭에 무한·NaN 0', async (name, n, s) => {
    const d = imageDoc(`over${n}-image467.skp`, n, s);
    const cam = await open(d);
    expect(a.doc).toBe(d);
    expect((d.scene.warnings ?? []).filter((w) => w === SKIPPED), name).toHaveLength(1);
    expect(meshFinite(d)).toBe(true);
    expect(finiteCam(cam), JSON.stringify(cam)).toBe(true);
    expect(same(cam, camA), `${JSON.stringify(cam)} / ${JSON.stringify(camA)}`).toBe(true);
    const text = await infoText();
    expect(text).toContain('범위 크기');
    expect(text.match(BAD)?.[0] ?? null).toBeNull();
    expect([frameErrors, uncaught]).toEqual([[], []]);
  });

  it('① 시험 틀: 멀쩡한 위치(37.5, 127)는 정보 탭에 「위도·경도」 행이 있다', async () => {
    await open(locDoc(0, { shadow: { city: 'Seoul', latitude: 37.5, longitude: 127, tz: 9 } }));
    const text = await infoText();
    expect(text).toContain('지리 참조');
    expect(text).toContain('위도·경도');
    expect(text).not.toMatch(BAD);
  });

  it.each(LOCS.map((c, i) => [...c, i + 1] as const))('① %s: 정보 탭에 「NaN」·「Infinity」·「undefined」 글 0', async (_name, loc, row, i) => {
    await open(locDoc(i, loc));
    const text = await infoText();
    expect(text).toContain('지리 참조');
    expect(text.includes('위도·경도')).toBe(row);
    expect(text.match(BAD)?.[0] ?? null).toBeNull();
    expect([frameErrors, uncaught]).toEqual([[], []]);
  });
});
