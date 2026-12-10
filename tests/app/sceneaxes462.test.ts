// @vitest-environment jsdom
/**
 * 462차(461차 다음 후보 (가)): 정보 탭 「위치·그림자」의 장면 규칙 안내(infotab.ts 167~168)는 장면 축(p.axes)과 문서 축(d.axes)을
 * `JSON.stringify` 열쇠로 견준다 — 같은 축인데 열쇠 차례·없는 칸·수 꼴(−0·축 길이)만 달라 「파일과 다른 축을 기억하는 장면」으로 세는지
 * 실제 앱(SkpViewerApp.mount + 실제 코어 뷰어 — 캔버스 문맥만 가짜 WebGL2, profilewidth460 꼴)의 setDoc으로 열고 정보 탭 글을 본다.
 * 코드 읽기: 해석기 넷(2021+ 모형 절 01fc·장면 714f, 2020 이하 모형 꼬리·장면 CSketchCS)이 모두 vffroot.ts axesValue 하나(단위 벡터로,
 * 기본 축이면 null — 모형은 칸 없음으로)로 짓고, meta는 scene-meta.ts axesMeta, 문서·장면은 pages.ts readAxes 한 꼴({ origin, x, y, z })로 옮긴다 —
 * 열쇠 차례·없는 칸이 갈릴 수 없고 −0은 JSON 글에서 0이다. 그래서 같은 축이면 안내 0, 다른 축이면 안내(대조).
 * 기본 아닌 축의 수 찌꺼기(1e-15 꼴)는 462차에 다른 축으로 셌다(결정 거리 — 지금 동작만 굳힘). 472차: 사용자 결정(12-10)으로 같은 축으로 보게
 * 고쳤다 — infotab.ts는 이제 JSON 열쇠가 아니라 칸의 수마다 상대 허용 오차 1e-9로 견준다(찌꺼기 줄의 기대도 바꿈, 자세한 꼴은 sceneaxes472).
 * 파일 끝에 바꾼 프로토타입·전역을 되돌린다(공용 규칙 18·19번).
 */
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { FakeGL, fake2d } from '../fakegl/fakegl';
import { edge, entities, f64, face, modelDat, skpFile, tlv, vertex } from '../build';
import { mfcFile, squareEntities, type MfcPageSpec } from '../mfcwrite';
import { createDoc, type SkpDoc } from '../../src/app/doc';
import { skpToScene } from '../../src/index';
import { SkpViewerApp } from '../../src/app/app';

/** 정보 탭의 장면 규칙 안내(infotab.ts 176 첫머리) */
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
/** 원점을 옮기고 빨강 = −Y, 초록 = −X(sceneaxes.test 꼴) */
const TURNED: Axes = [30, 40, 0, 0, -1, 0, -1, 0, 0, 0, 0, 1];
/** TURNED와 같은 축 — 0 자리를 모두 −0으로 */
const TURNED_NEG0: Axes = [30, 40, -0, -0, -1, -0, -1, -0, -0, -0, -0, 1];
/** MOVED와 같은 축 — 세 축 길이만 다름(해석기가 단위로 맞춤) */
const MOVED_LONG: Axes = [10, 20, -1, 2, 0, 0, 0, 3, 0, 0, 0, 0.5];
/** MOVED에서 빨강 축 y 성분만 1e-15(수 찌꺼기) */
const MOVED_RESIDUE: Axes = [10, 20, -1, 1, 1e-15, 0, 0, 1, 0, 0, 0, 1];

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

/** 같은 축(이름, 바이트) — 장면 규칙 안내 0 */
const SAME: [string, () => Uint8Array][] = [
  ['2021+ 옮긴 축 — 모형·장면 같음', f2021(MOVED, MOVED)],
  ['2021+ 옮긴 축 — mm 모형(원점 × 25.4)', f2021(MOVED, MOVED, 2)],
  ['2021+ 기본 축 — 모형 절 기본 축·장면 기본 축', f2021(DEFAULT, DEFAULT)],
  ['2021+ 기본 축 — 모형 절 없음·장면 기본 축', f2021(null, DEFAULT)],
  ['2021+ 돌린 축 — 모형은 0 자리가 −0', f2021(TURNED_NEG0, TURNED)],
  ['2021+ 옮긴 축 — 모형 축 길이만 다름', f2021(MOVED_LONG, MOVED)],
  ['2020 이하 옮긴 축 — 모형 꼬리·장면 같음', f20(MOVED, MOVED)],
  ['2020 이하 기본 축 — 모형 꼬리·장면 기본 축', f20(DEFAULT, DEFAULT)],
  ['2020 이하 돌린 축 — 장면은 0 자리가 −0', f20(TURNED, TURNED_NEG0)],
];

/** 대조: 다른 축(이름, 바이트) — 장면 규칙 안내 */
const DIFF: [string, () => Uint8Array][] = [
  ['2021+ 모형 옮긴 축·장면 돌린 축', f2021(MOVED, TURNED)],
  ['2021+ 모형 옮긴 축·장면 기본 축(되돌림)', f2021(MOVED, DEFAULT)],
  ['2021+ 모형 절 없음·장면 옮긴 축', f2021(null, MOVED)],
  ['2020 이하 모형 꼬리 옮긴 축·장면 돌린 축', f20(MOVED, TURNED)],
];

const undo: (() => void)[] = [];
const uncaught: string[] = [];
const onError = (e: Event): void => void uncaught.push(String((e as ErrorEvent).error ?? (e as PromiseRejectionEvent).reason ?? e));
let a: Inner;

let serial = 0;
/** 바이트를 해석해 실제 앱 setDoc으로 올리고 정보 탭을 그린 뒤, 장면 규칙 안내가 있는지 */
async function hintOf(bytes: Uint8Array): Promise<boolean> {
  const d = createDoc(`장면축${++serial}.skp`, bytes.length, { scene: skpToScene(bytes, { outline: true }), ms: 1 });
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

describe('462차: 실제 앱 — 정보 탭 장면 규칙 안내는 같은 축을 「다름」으로 세지 않는다', () => {
  beforeAll(async () => {
    // 앱이 기다리지 않고 받는 조각을 미리 받아 둔다(ci-guard 5 — profilewidth460과 같은 묶음, 모두 맨 위 곁효과 없음)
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

  it.each(SAME)('같은 축: %s — 안내 0', async (name, bytes) => {
    const errs = uncaught.length;
    const hint = await hintOf(bytes());
    console.info(`장면축462 | 같음 | ${name} | 안내 ${hint}`);
    expect(uncaught.slice(errs)).toEqual([]);
    expect(hint, `${name}: 같은 축인데 장면 규칙 안내`).toBe(false);
  });

  it.each(DIFF)('대조 — 다른 축: %s — 안내', async (name, bytes) => {
    const errs = uncaught.length;
    const hint = await hintOf(bytes());
    console.info(`장면축462 | 다름 | ${name} | 안내 ${hint}`);
    expect(uncaught.slice(errs)).toEqual([]);
    expect(hint, `${name}: 다른 축인데 안내 없음`).toBe(true);
  });

  // 472차: 사용자 결정(12-10 — 리드 추천안)으로 수 찌꺼기는 같은 축(상대 허용 오차 1e-9)으로 보게 고쳐 기대를 바꿨다(전에는 다른 축으로 세어 안내가 떴다 —
  // 찌꺼기 꼴 여럿과 대조는 tests/app/sceneaxes472.test.ts)
  it('수 찌꺼기(472차 결정 — 같은 축): 장면 빨강 축 y 성분 1e-15만 다르면 같은 축으로 보아 안내 0', async () => {
    const hint = await hintOf(f2021(MOVED, MOVED_RESIDUE)());
    console.info(`장면축462 | 찌꺼기 1e-15 | 안내 ${hint}`);
    expect(hint, '수 찌꺼기만 다른 축은 같은 축(472차 — 사용자 결정 12-10)').toBe(false);
  });
});
