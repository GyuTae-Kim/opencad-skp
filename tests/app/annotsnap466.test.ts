// @vitest-environment jsdom
/**
 * 466차(README 「남은 일」 431차 줄 (1) — 「붙기·측정이 주석 자리(글 붙는 점·지시선·치수 점)를 후보로 쓰는지는 코드 읽기만 했습니다 — 다음 차수에 시험으로 셈」):
 * 실제 앱(SkpViewerApp, vcbtext465 꼴 — 가짜 WebGL2·가짜 그림 틀, 예제 모형)에서 같은 예제 모형을 주석 없이(A)·글 둘과 치수 하나를 더해(B) 열고
 * 같은 카메라·같은 화면 점에서 줄자의 붙잡기 후보(measure.ts snapCandidatesAt)를 견준다.
 * 코드 읽기: 붙잡기는 장면 그물·선분(snap.ts itemOf — scene.meshes·scene.lines)·코어 고르기·측정 안내만 읽고, 글·치수(meta.texts·meta.dimensions)는
 * 덧그림 층 DOM 라벨(app/annotations.ts)이라 후보가 되지 않는다 — 그래서 그리기가 빼는(넘친) 주석 자리도 후보가 될 길이 없다.
 * 셈(466차): 주석 자리 여섯·화면 격자 35점 모두 A와 B의 후보가 같고 주석 자리에 붙은 후보 0 — 앱 코드는 바꾸지 않고 가드로 굳힌다.
 * 둘레 고르기는 앱 시간 예산(진짜 시계)에 달려 후보를 셀 때마다 시계를 멈춘다(tests/clock342 ③).
 */
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import type { CameraState, ViewFrame } from 'opencad-viewer3d/camera';
import { FakeGL, fake2d } from '../fakegl/fakegl';
import { skpToScene } from '../../src/index';
import { createDoc, type SkpDoc } from '../../src/app/doc';
import { SAMPLE_NAME, sampleSkpBytes } from '../../src/app/sample';
import { screenPoint } from '../../src/app/overlay';
import type { Snap } from '../../src/app/snap';
import { SkpViewerApp } from '../../src/app/app';

type V3 = [number, number, number];
type Field = 'point' | 'textPoint' | 'start' | 'end';
/** [꼴, 주석, 칸, 카메라 대상점에서 띄운 자리(카메라 거리의 몫)] — 모형 꼭짓점과 겹치지 않는 몫 */
type Spot = readonly [name: string, item: 'text' | 'note' | 'dim', field: Field, off: V3];
const SPOTS: readonly Spot[] = [
  ['지시선 글의 붙는 점', 'text', 'point', [0.031, -0.027, 0.023]],
  ['지시선 글의 글 자리', 'text', 'textPoint', [0.037, -0.021, 0.041]],
  ['지시선 없는 글의 자리', 'note', 'point', [-0.033, 0.029, -0.019]],
  ['선형 치수의 시작 점', 'dim', 'start', [-0.029, -0.034, 0.027]],
  ['선형 치수의 끝 점', 'dim', 'end', [0.026, 0.033, 0.027]],
  ['선형 치수의 글 자리', 'dim', 'textPoint', [-0.015, -0.005, 0.036]],
];
const LABEL = '주석466';
/** 화면 격자(640×480 보기 — 80화소 간격 7×5) */
const W = 640;
const H = 480;
const GRID: readonly [number, number][] = [40, 120, 200, 280, 360, 440, 520, 600].slice(0, 7).flatMap((x) => [40, 140, 240, 340, 440].map((y): [number, number] => [x, y]));

// ───────────────────────── 실제 앱(vcbtext465 꼴) ─────────────────────────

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
  viewer: { dispose(): void; getCamera(): CameraState; setCamera(c: CameraState): void } | null;
  measureTool: { mode: string | null; overlay: { frame(): ViewFrame | null }; snapCandidatesAt(x: number, y: number, pointerType?: string): Snap[]; dispose(): void } | null;
  ensureViewer(): Promise<boolean>;
  setDoc(d: SkpDoc): Promise<void>;
  toggleMeasure(on?: boolean): void;
}

const SAMPLE = sampleSkpBytes(undefined, (s) => s);
const plain = (): SkpDoc => createDoc(`a-${SAMPLE_NAME}`, SAMPLE.length, { scene: skpToScene(SAMPLE, { name: SAMPLE_NAME, outline: true }), ms: 12 });

/** 카메라 대상점에서 띄운 세계 점 */
const spotPoint = (cam: CameraState, off: V3): V3 => off.map((o, i) => cam.target[i]! + o * cam.distance) as V3;

/** 같은 예제 모형 + 글 둘(지시선·지시선 없음)·선형 치수 하나 */
function annotated(cam: CameraState): SkpDoc {
  const scene = skpToScene(SAMPLE, { name: SAMPLE_NAME, outline: true });
  const at = (item: Spot[1], field: Field): V3 => spotPoint(cam, SPOTS.find((s) => s[1] === item && s[2] === field)![3]);
  const meta = (scene.meta ?? {}) as Record<string, unknown>;
  meta.texts = [
    { text: `${LABEL} 지시선`, point: at('text', 'point'), textPoint: at('text', 'textPoint'), leaderType: 'pushpin' },
    { text: `${LABEL} 글`, point: at('note', 'point'), leaderType: 'none' },
  ];
  meta.dimensions = [{ kind: 'linear', start: at('dim', 'start'), end: at('dim', 'end'), textPoint: at('dim', 'textPoint'), text: '', value: 123 }];
  (scene as { meta?: unknown }).meta = meta;
  return createDoc(`b-${SAMPLE_NAME}`, SAMPLE.length, { scene, ms: 12 });
}

const undo: (() => void)[] = [];
const uncaught: unknown[] = [];
const onError = (e: Event): void => void uncaught.push((e as ErrorEvent).error ?? (e as PromiseRejectionEvent).reason ?? e);
let a: Inner;
let cam: CameraState;
/** A(주석 없음)에서 센 후보 — 화면 점 열쇠 → 후보 글 */
const before = new Map<string, string>();
/** 주석 자리의 화면 점(A 카메라) */
const spotScreen = new Map<string, [number, number]>();

/** 줄자의 붙잡기 후보(시계를 멈추고 — 둘레 고르기 시간 예산이 부하에 달리지 않게) */
function candidates(x: number, y: number): Snap[] {
  const clock = vi.spyOn(performance, 'now').mockReturnValue(1_000);
  try {
    return a.measureTool!.snapCandidatesAt(x, y, 'mouse');
  } finally {
    clock.mockRestore();
  }
}
const sig = (list: readonly Snap[]): string => JSON.stringify(list.map((s) => [s.kind, s.point, s.id ?? null, s.prim ?? null]));
const keyOf = (x: number, y: number): string => `${x.toFixed(3)},${y.toFixed(3)}`;
const near = (p: readonly number[], q: readonly number[]): boolean => Math.hypot(p[0]! - q[0]!, p[1]! - q[1]!, p[2]! - q[2]!) <= 1e-9 * Math.max(1, Math.hypot(q[0]!, q[1]!, q[2]!));

/** 문서를 열고 줄자를 켠다 */
async function open(d: SkpDoc): Promise<void> {
  if (a.measureTool?.mode) {
    a.toggleMeasure(false);
    await settle();
  }
  await a.setDoc(d);
  frame();
  await settle();
  a.toggleMeasure(true);
  frame();
  await settle();
  expect(a.measureTool!.mode).toBe('tape');
}

describe('466차: 실제 앱 — 글·치수 자리는 줄자의 붙잡기 후보가 되지 않음(주석을 더해도 후보가 같음)', () => {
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
    // jsdom은 배치를 하지 않아 보기 크기가 0 — 덧그림 투영 프레임(overlay.frame)이 서게 캔버스에 640×480을 준다
    Object.defineProperty(HTMLCanvasElement.prototype, 'clientWidth', { configurable: true, get: () => W });
    Object.defineProperty(HTMLCanvasElement.prototype, 'clientHeight', { configurable: true, get: () => H });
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

    // A: 주석 없는 예제 모형 — 카메라·주석 자리의 화면 점·후보를 적어 둔다
    await open(plain());
    cam = JSON.parse(JSON.stringify(a.viewer!.getCamera())) as CameraState;
    const f = a.measureTool!.overlay.frame();
    expect(f, '투영 프레임(640×480)').not.toBeNull();
    for (const [name, , , off] of SPOTS) {
      const s = screenPoint(f!, spotPoint(cam, off), 0);
      expect(s, `${name} — 화면 안`).not.toBeNull();
      spotScreen.set(name, s!);
    }
    for (const [x, y] of [...GRID, ...spotScreen.values()]) before.set(keyOf(x, y), sig(candidates(x, y)));

    // B: 같은 모형 + 글 둘·치수 하나, 같은 카메라
    await open(annotated(cam));
    a.viewer!.setCamera(cam);
    frame();
    await settle();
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

  it('시험 틀: A의 격자에 붙잡기 후보가 있고, B는 주석 셋을 들고 라벨로 그리며 카메라가 A와 같다', () => {
    expect([...before.values()].some((s) => s !== '[]'), 'A 격자의 후보').toBe(true);
    const meta = (a.doc!.scene as { meta?: Record<string, unknown[]> }).meta!;
    expect([meta.texts?.length, meta.dimensions?.length]).toEqual([2, 1]);
    expect(document.body.textContent ?? '').toContain(LABEL);
    expect(JSON.parse(JSON.stringify(a.viewer!.getCamera()))).toEqual(cam);
    expect([frameErrors, uncaught]).toEqual([[], []]);
  });

  it.each(SPOTS)('%s(%s · %s): 그 화면 점의 후보가 A와 같고 주석 자리에 붙은 후보 0', (name, _item, _field, off) => {
    const [x, y] = spotScreen.get(name)!;
    const list = candidates(x, y);
    const p = spotPoint(cam, off);
    expect(sig(list), `${name} (${x}, ${y})`).toBe(before.get(keyOf(x, y)));
    expect(list.filter((s) => near(s.point, p)).map((s) => s.kind)).toEqual([]);
    expect(list.every((s) => s.point.every(Number.isFinite))).toBe(true);
  });

  it('화면 격자 35점: 주석을 더해도 후보가 모두 같다', () => {
    const differ = GRID.filter(([x, y]) => sig(candidates(x, y)) !== before.get(keyOf(x, y)));
    expect(GRID).toHaveLength(35);
    expect(differ).toEqual([]);
    expect([frameErrors, uncaught]).toEqual([[], []]);
  });
});
