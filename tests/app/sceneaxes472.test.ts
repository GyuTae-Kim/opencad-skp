// @vitest-environment jsdom
/**
 * 472차(사용자 결정 12-10 — 462차 결정 거리를 리드 추천안대로): 정보 탭 「위치·그림자」의 장면 규칙 안내(infotab.ts)는 장면 축(p.axes)과
 * 문서 축(d.axes)이 1e-15 꼴 수 찌꺼기만 다르면 같은 축으로 본다 — 원점·빨강·초록·파랑 칸의 수마다 상대 허용 오차 1e-9(1보다 작은 수는
 * 1에 대해 — 단위 벡터 성분·0 가까운 원점). 전에는 `JSON.stringify` 열쇠로 견줘 찌꺼기만 다른 장면에도 「파일과 다른 축을 기억하는 장면」
 * 안내가 떴다(462차가 지금 동작으로 굳힘 — sceneaxes462 찌꺼기 줄).
 * 해석기(vffroot.ts axesValue)는 기본 축과 칸 합 1e-12 안이면 null(기본 축)로 내므로, 그 밖의 1e-11 꼬리가 남은 축은 기본 축과 견준다.
 * 실제 앱(SkpViewerApp.mount + 실제 코어 뷰어 — 캔버스 문맥만 가짜 WebGL2, sceneaxes462 틀)의 setDoc으로 열고 정보 탭 글을 본다.
 * 대조: 1e-6 다른 축은 그대로 안내. 파일 끝에 바꾼 프로토타입·전역을 되돌린다(공용 규칙 18·19번).
 */
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { FakeGL, fake2d } from '../fakegl/fakegl';
import { edge, entities, f64, face, modelDat, skpFile, tlv, vertex } from '../build';
import { mfcFile, squareEntities, type MfcPageSpec } from '../mfcwrite';
import { createDoc, type SkpDoc } from '../../src/app/doc';
import { skpToScene } from '../../src/index';
import { SkpViewerApp } from '../../src/app/app';

/** 정보 탭의 장면 규칙 안내 첫머리 */
const HINT = '그리기 축을 기억하는 장면을 고르면';

/** 시험에서 부르는 앱 안쪽 */
interface Inner {
  viewer: { dispose(): void } | null;
  measureTool: { dispose(): void } | null;
  panel: { el: HTMLElement; show(d: SkpDoc | null): void };
  ensureViewer(): Promise<boolean>;
  setDoc(d: SkpDoc): Promise<void>;
  setPanelOpen(on: boolean): void;
  closeNotice(): void;
}

/** 삼각형 하나 */
const tri = (): Uint8Array =>
  entities(undefined, {
    vertices: [vertex(1, 0, 0, 0), vertex(2, 1, 0, 0), vertex(3, 0, 1, 0)],
    edges: [edge(4, 1, 2), edge(5, 2, 3), edge(6, 3, 1)],
    faces: [
      face(
        7,
        [0, 0, 1, 0],
        [
          [
            [4, false],
            [5, false],
            [6, false],
          ],
        ],
      ),
    ],
  });

type Axes = readonly number[];
const DEFAULT: Axes = [0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0, 1];
/** 원점만 옮긴 축(파일 단위) */
const MOVED: Axes = [10, 20, -1, 1, 0, 0, 0, 1, 0, 0, 0, 1];
/** 원점을 옮기고 빨강 = −Y, 초록 = −X */
const TURNED: Axes = [30, 40, 0, 0, -1, 0, -1, 0, 0, 0, 0, 1];
/** 찌꺼기 — MOVED에서 빨강 축 y 성분만 1e-15(462차 꼴) */
const MOVED_AXIS_RESIDUE: Axes = [10, 20, -1, 1, 1e-15, 0, 0, 1, 0, 0, 0, 1];
/** 찌꺼기 — MOVED에서 원점 x만 끝자리 하나(10 → 10.000000000000002) */
const MOVED_ORIGIN_RESIDUE: Axes = [10.000000000000002, 20, -1, 1, 0, 0, 0, 1, 0, 0, 0, 1];
/** 찌꺼기 — TURNED에서 빨강·초록 축의 0 자리에 ±1e-15 */
const TURNED_RESIDUE: Axes = [30, 40, 0, 1e-15, -1, 0, -1, -1e-15, 0, 0, 0, 1];
/** 기본 축에서 빨강 축 y 성분만 1e-11(해석기의 기본 축 판정 1e-12 밖이라 축이 남음 — 허용 오차 1e-9 안) */
const NEAR_DEFAULT: Axes = [0, 0, 0, 1, 1e-11, 0, 0, 1, 0, 0, 0, 1];
/** 대조 — MOVED에서 빨강 축 y 성분 1e-6 */
const MOVED_AXIS_1E6: Axes = [10, 20, -1, 1, 1e-6, 0, 0, 1, 0, 0, 0, 1];
/** 대조 — MOVED에서 원점 x 10 → 10.00001(상대 1e-6) */
const MOVED_ORIGIN_1E6: Axes = [10.00001, 20, -1, 1, 0, 0, 0, 1, 0, 0, 0, 1];
/** 대조 — 기본 축에서 빨강 축 y 성분 1e-6 */
const DEFAULT_1E6: Axes = [0, 0, 0, 1, 1e-6, 0, 0, 1, 0, 0, 0, 1];

/** 2021+ 모형 그리기 축 절(01fc → 4650 — brokenaxes421 꼴) */
const axesSection = (a: Axes): Uint8Array =>
  tlv(0x01fc, tlv(0x4650, tlv(0x4651, f64(...a.slice(0, 3))), tlv(0x4652, f64(...a.slice(3, 6))), tlv(0x4653, f64(...a.slice(6, 9))), tlv(0x4654, f64(...a.slice(9, 12)))));

/** 2021+: 모형 축 절(null이면 절 없음)과 축 깃발(0x8) 장면 하나 */
const f2021 =
  (model: Axes | null, page: Axes, lengthUnit = 0) =>
  (): Uint8Array =>
    skpFile(
      modelDat({
        root: tri(),
        lengthUnit,
        ...(model ? { sections: [axesSection(model)] } : {}),
        pages: { list: [{ id: 60, name: 'P', flags: 0x8, axes: [...page] }] },
      }),
    );

/** 2020 이하: 모형 꼬리 CSketchCS(null이면 기본 꼴)와 축 깃발(0x8) 장면 하나 */
const f20 =
  (model: Axes | null, page: Axes) =>
  (): Uint8Array => {
    const p: MfcPageSpec = { name: 'P', flags: 0x8, axes: [...page] };
    return mfcFile({ schemas: 'v20', root: squareEntities(), ...(model ? { axes: [...model] } : {}), pages: [p] });
  };

/** 수 찌꺼기만 다른 같은 축(이름, 바이트) — 장면 규칙 안내 0 */
const RESIDUE: [string, () => Uint8Array][] = [
  ['2021+ 옮긴 축 — 장면 빨강 축 y 1e-15(462차 꼴)', f2021(MOVED, MOVED_AXIS_RESIDUE)],
  ['2021+ 옮긴 축 — 장면 원점 x 끝자리 하나', f2021(MOVED, MOVED_ORIGIN_RESIDUE)],
  ['2021+ 옮긴 축 — mm 모형·장면 빨강 축 y 1e-15', f2021(MOVED, MOVED_AXIS_RESIDUE, 2)],
  ['2021+ 돌린 축 — 장면 0 자리에 ±1e-15', f2021(TURNED, TURNED_RESIDUE)],
  ['2021+ 기본 축 — 모형 절 없음·장면만 1e-11 꼬리', f2021(null, NEAR_DEFAULT)],
  ['2021+ 기본 축 — 모형만 1e-11 꼬리·장면 기본 축', f2021(NEAR_DEFAULT, DEFAULT)],
  ['2020 이하 옮긴 축 — 장면 빨강 축 y 1e-15', f20(MOVED, MOVED_AXIS_RESIDUE)],
  ['2020 이하 옮긴 축 — 모형 원점 x 끝자리 하나', f20(MOVED_ORIGIN_RESIDUE, MOVED)],
];

/** 대조: 허용 오차 밖으로 다른 축(이름, 바이트) — 장면 규칙 안내 */
const OVER: [string, () => Uint8Array][] = [
  ['2021+ 옮긴 축 — 장면 빨강 축 y 1e-6', f2021(MOVED, MOVED_AXIS_1E6)],
  ['2021+ 옮긴 축 — 장면 원점 x 10.00001', f2021(MOVED, MOVED_ORIGIN_1E6)],
  ['2021+ 기본 축 — 모형 절 없음·장면만 1e-6 꼬리', f2021(null, DEFAULT_1E6)],
  ['2020 이하 옮긴 축 — 장면 빨강 축 y 1e-6', f20(MOVED, MOVED_AXIS_1E6)],
];

const undo: (() => void)[] = [];
const uncaught: string[] = [];
const onError = (e: Event): void => void uncaught.push(String((e as ErrorEvent).error ?? (e as PromiseRejectionEvent).reason ?? e));
let a: Inner;

let serial = 0;
/** 바이트를 해석해 실제 앱 setDoc으로 올리고 정보 탭을 그린 뒤, 장면 규칙 안내가 있는지 */
async function hintOf(bytes: Uint8Array): Promise<boolean> {
  const d = createDoc(`장면축472-${++serial}.skp`, bytes.length, { scene: skpToScene(bytes, { outline: true }), ms: 1 });
  await a.setDoc(d);
  // 시험 틀: 장면이 축을 기억하고(칸 있음), 열 때 그리기 축을 정한 장면은 없다(있으면 견줌과 상관없이 안내가 뜬다)
  if (d.pages.length !== 1 || d.pages[0]!.axes === undefined) throw new Error(`시험 틀 — 축을 기억하는 장면 없음(${d.pages.length})`);
  if (d.axesPage !== null) throw new Error('시험 틀 — 열 때 장면이 그리기 축을 정함');
  d.panelTab = 'info';
  a.panel.show(d);
  const text = a.panel.el.textContent ?? '';
  if (!text.includes(d.name)) throw new Error('시험 틀 — 정보 탭에 파일 이름이 없음');
  return text.includes(HINT);
}

describe('472차: 실제 앱 — 정보 탭 장면 규칙 안내는 수 찌꺼기만 다른 축을 같은 축으로 본다', () => {
  beforeAll(async () => {
    // 앱이 기다리지 않고 받는 조각을 미리 받아 둔다(ci-guard 5 — sceneaxes462와 같은 묶음, 모두 맨 위 곁효과 없음)
    await (await import('../../src/app/panel')).loadPanelTabs();
    for (const m of [import('../../src/app/dimmarks'), import('../../src/app/release'), import('../../src/app/sample'), import('../../src/app/attrview')]) await m;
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
    localStorage.clear();
    undo.push(() => localStorage.clear());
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
    a.setPanelOpen(true);
  });

  afterAll(() => {
    a?.closeNotice();
    a?.measureTool?.dispose();
    a?.viewer?.dispose();
    document.body.innerHTML = '';
    history.replaceState(null, '', '/');
    for (const f of undo.reverse()) f();
    vi.unstubAllGlobals();
  });

  it.each(RESIDUE)('찌꺼기만 다른 같은 축: %s — 안내 0', async (name, bytes) => {
    const errs = uncaught.length;
    const hint = await hintOf(bytes());
    console.info(`장면축472 | 찌꺼기 | ${name} | 안내 ${hint}`);
    expect(uncaught.slice(errs)).toEqual([]);
    expect(hint, `${name}: 수 찌꺼기만 다른데 「파일과 다른 축」 안내`).toBe(false);
  });

  it.each(OVER)('대조 — 허용 오차 밖: %s — 안내', async (name, bytes) => {
    const errs = uncaught.length;
    const hint = await hintOf(bytes());
    console.info(`장면축472 | 다름 | ${name} | 안내 ${hint}`);
    expect(uncaught.slice(errs)).toEqual([]);
    expect(hint, `${name}: 다른 축인데 안내 없음`).toBe(true);
  });
});
