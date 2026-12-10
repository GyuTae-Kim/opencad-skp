// @vitest-environment jsdom
/**
 * 460차: 파일을 바꿔도 남는 상태(DWG 638~643차 꼴 ①) — 외곽선 굵기. 새 문서를 올릴 때(`app.ts` setDoc → applyStyleLooks(스타일, 처음))
 * 외곽선·뒤 모서리·태그 색 켜기는 스타일에 칸이 없으면 끔으로 되돌리는데, 외곽선 굵기는 칸이 없으면(옛 판 파일 — 외곽선 켜기 비트만 있고 굵기 칸이 없음,
 * 2021+에서 굵기 칸이 없거나 범위 밖) 앞 파일의 굵기를 그대로 썼다 — 굵기 5인 파일 A 뒤에 연 파일 B가 혼자 열 때(2 — README 「외곽선 굵기는 2 또는 스타일 굵기」)와
 * 다르게 5로 그려진다. 실제 앱(SkpViewerApp.mount + 실제 코어 뷰어 — 캔버스 문맥만 가짜 WebGL2, guidesaved377 꼴)의 setDoc으로 열고,
 * 코어 setRenderOptions에 넘긴 외곽선 굵기를 본다. 어긴 것 목록 전체를 메시지로 낸다. 파일 끝에 바꾼 프로토타입·전역을 되돌린다(공용 규칙 18·19번).
 */
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { FakeGL, fake2d } from '../fakegl/fakegl';
import { edge, entities, face, i32, modelDat, skpFile, u8, vertex } from '../build';
import { mfcFile, squareEntities } from '../mfcwrite';
import { createDoc, type SkpDoc } from '../../src/app/doc';
import { skpToScene } from '../../src/index';
import { SkpViewerApp } from '../../src/app/app';

/** 코어에 넘긴 외곽선(끄면 null) */
type Profiles = { width: number } | null;

/** 시험에서 부르는 앱 안쪽 */
interface Inner {
  viewer: { dispose(): void; setRenderOptions(o: { profiles?: Profiles }): void } | null;
  measureTool: { dispose(): void } | null;
  ensureViewer(): Promise<boolean>;
  setDoc(d: SkpDoc): Promise<void>;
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

/** 2021+: 모형 렌더링 레코드(0x734f 외곽선 켜기 · 0x7350 외곽선 굵기 — styles.ts KEYS) */
const file2021 = (rendering: [number, Uint8Array][]): Uint8Array => skpFile(modelDat({ root: tri(), lengthUnit: 0, rendering }));

/** 앞 파일 A: 외곽선 켬·굵기 5 */
const A = (): Uint8Array => file2021([
  [0x734f, u8(1)],
  [0x7350, i32(5)],
]);

/** 뒤 파일 B: 외곽선 켬, 굵기는 파일에 없음(이름, 바이트) */
const NO_WIDTH: [string, () => Uint8Array][] = [
  ['2021+ 굵기 칸 없음', () => file2021([[0x734f, u8(1)]])],
  ['2021+ 굵기 0(범위 밖)', () => file2021([
    [0x734f, u8(1)],
    [0x7350, i32(0)],
  ])],
  ['옛 판(2020 이하 — 외곽선 켜기 비트만)', () => mfcFile({ schemas: 'v20', root: squareEntities(), rendering: { profiles: true } })],
];

/** 대조: 굵기가 있는 뒤 파일(이름, 바이트, 그 굵기) */
const WITH_WIDTH: [string, () => Uint8Array, number][] = [
  ['2021+ 굵기 3', () => file2021([
    [0x734f, u8(1)],
    [0x7350, i32(3)],
  ]), 3],
  ['2021+ 굵기 5(A와 같음)', A, 5],
];

const undo: (() => void)[] = [];
const uncaught: string[] = [];
const onError = (e: Event): void => void uncaught.push(String((e as ErrorEvent).error ?? (e as PromiseRejectionEvent).reason ?? e));
let a: Inner;
/** 마지막으로 코어에 넘긴 외곽선 */
let last: Profiles | undefined;
/** 혼자 열 때의 외곽선 굵기(이름 → 굵기, 끄면 null) */
const alone = new Map<string, number | null>();

let serial = 0;
/** 바이트를 해석해 실제 앱 setDoc으로 올리고, 그 뒤 코어에 넘긴 외곽선 굵기(끄면 null) */
async function open(bytes: Uint8Array): Promise<number | null> {
  const d = createDoc(`외곽선${++serial}.skp`, bytes.length, { scene: skpToScene(bytes, { outline: true }), ms: 1 });
  last = undefined;
  await a.setDoc(d);
  // setDoc 안에서 바뀐 값(흐름 좁히기가 앞 줄의 undefined로 보지 않게 형을 다시 준다)
  const got = last as Profiles | undefined;
  if (got === undefined) throw new Error('시험 틀 — setDoc이 외곽선을 넘기지 않음');
  return got?.width ?? null;
}

describe('460차: 실제 앱 — 외곽선 굵기는 앞 파일 것을 쓰지 않는다', () => {
  beforeAll(async () => {
    // 앱이 기다리지 않고 받는 조각을 미리 받아 둔다(ci-guard 5 — guidesaved377과 같은 묶음, 모두 맨 위 곁효과 없음)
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
    const v = a.viewer!;
    const set = v.setRenderOptions.bind(v);
    v.setRenderOptions = (o) => {
      if ('profiles' in o) last = o.profiles ?? null;
      set(o);
    };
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

  it('혼자 열기(앞 파일 없음 — 앱 처음 굵기): 굵기 없는 파일은 2, A는 5', async () => {
    const bad: string[] = [];
    const errs = uncaught.length;
    for (const [name, bytes] of NO_WIDTH) {
      const w = await open(bytes());
      alone.set(name, w);
      if (w !== 2) bad.push(`${name} 혼자 — 굵기 ${w} (README: 2 또는 스타일 굵기)`);
    }
    const wa = await open(A());
    if (wa !== 5) bad.push(`시험 틀 — A 굵기 ${wa}`);
    for (const e of uncaught.slice(errs)) bad.push(`잡히지 않음 — ${e}`);
    console.info(`외곽선460 | 혼자 | ${[...alone].map(([k, w]) => `${k} ${w}`).join(' / ')} | A ${wa}`);
    expect(bad, `어긴 것 ${bad.length}:\n${bad.join('\n')}`).toEqual([]);
  });

  it.each(NO_WIDTH)('A(굵기 5) 뒤에 연 %s는 혼자 열 때와 같은 굵기', async (name, bytes) => {
    const errs = uncaught.length;
    expect(await open(A()), '시험 틀 — A 굵기').toBe(5);
    const w = await open(bytes());
    console.info(`외곽선460 | A 뒤 | ${name} ${w} (혼자 ${alone.get(name)})`);
    expect(uncaught.slice(errs)).toEqual([]);
    expect(w, `${name}: A 뒤 ${w} · 혼자 ${alone.get(name)}`).toBe(alone.get(name));
  });

  it.each(WITH_WIDTH)('대조: A 뒤에 연 %s는 그 파일의 굵기', async (name, bytes, width) => {
    expect(await open(A()), '시험 틀 — A 굵기').toBe(5);
    expect(await open(bytes()), name).toBe(width);
  });
});
