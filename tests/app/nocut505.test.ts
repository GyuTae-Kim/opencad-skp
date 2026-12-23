// @vitest-environment jsdom
/**
 * 505차 — 사용자 원칙(2026-11-02 「처리는 로컬이니 파일 크기로 거절하거나 자르지 말 것」)의 나머지 한도를 실제 앱(SkpViewerApp.mount, 합성 SKP)에서 셈:
 * (ㄱ) 선택 탭 속성 사전: 사전 하나의 열쇠 1,000·사전 200 밖은 「…개는 더 있어 줄였습니다」 글뿐이라 볼 길이 없었고, 요약의 열쇠 수도 자른 수였다 —
 *     처음 1,000·200만 그리고 「… n개 더 보기」(구성 나무와 같은 글)로 끝까지, 요약의 수는 전체. 키보드로 누르면 초점은 새로 보인 첫 것으로.
 * (ㄴ) 같은 정의 모두 고르기 → 맞춰 보기: 앞 5,000 인스턴스의 범위만 세어 그 밖의 인스턴스가 화면 밖이었다 — 모두 센다.
 * 재질 목록(2,000 밖)은 biglist352가 본다. 기다림은 조건과 마감 시간(공용 규칙 13번), 파일 끝에 가짜를 되돌린다(18·19번).
 * 513차 (ㄷ) 단면 평면: 해석기가 1,000개에서 멈춰(경고 글뿐) 그 뒤 단면은 목록·기호에 없고, 끝의 활성 단면도 빠져 파일을 열면 자르지 않았다 — 모두 담고,
 *     태그 탭 목록은 처음 2,000줄 뒤 「… n개 더 보기」로 끝까지(누른 단면이 다시 그려도 그 자리에 그대로).
 * 514차 (ㅁ) 문자·치수·보조선: 해석기가 각 2만 개에서 멈춰(경고 글뿐) 그 뒤 것은 라벨·태그 탭의 수·선 어디에도 없었고, 보조선이 2만 개를 채우면 보조점은
 *     하나도 담지 않았다 — 모두 담고, 끝 글도 그 자리를 보면 라벨로 놓인다.
 * 515차 (ㅂ) 긴 글: 라벨(annotations.ts)이 문자·치수 글을 2,000자에서 자르고 「…」를 붙여, 그 뒤는 화면 라벨·그림 저장 어디에도 없었다(문자는 고를 수 없어
 *     다른 칸에도 없음) — 글 전체를 라벨로.
 * 516차 (ㅅ) 장면이 다시 보이는 숨긴 개체: 해석기가 노드 200개까지만 노드마다 따로 그물을 두어, 그 뒤 개체는 그 장면을 골라도 숨은 채였다(경고 글뿐) —
 *     (태그, 재질) 묶음 하나에 모으고 노드 몫은 나무 구간으로 가른다(그 장면이 다시 보이지 않거나 사용자가 숨긴 노드는 구간째 숨김). 두 꼴(2021+·2020 이하) 모두.
 * 517차 (ㅇ) 숨긴 개체의 숨긴 형상(반투명 「숨긴 형상 보기」): 해석기가 숨긴 인스턴스도 노드마다 따로 나눠 숨긴 형상 그물·모서리가 개체마다 생겼다 —
 *     숨긴 판 1,200개면 항목 2,400개(큰 장면 기준 1,500을 넘어 나눠 올리고 스타일 외곽선을 처음에 끔), 판 200개만 되어도 숨긴 형상 보기의 그리기 호출 11 → 214.
 *     감싼 칸의 숨긴 묶음(모형 바로 아래면 따로 둔 숨긴 형상 칸)에 모으고 노드 몫은 나무 구간으로 가른다. 두 꼴 모두.
 * 520차 (ㅈ) 모서리 선분: 해석기가 보통 300만·부드러운·숨긴 200만 선분에서 그 뒤 배치의 모서리를 건너뛰고 「모형이 너무 커서 일부만 그렸습니다」를 띄웠다 —
 *     실제 파일 훑기의 15 MB 모형이 닿았다. 두 한도를 뺐다(파일 끝 describe — 해석기만 본다).
 * 528차 (ㅊ) 면 정점: 해석기가 펼친 면 정점 1,200만에서 그 배치와 뒤 배치를 모두(면·모서리째) 건너뛰고 알림 상자를 띄웠고, 숨긴 면 정점 400만에서 넘는 묶음을 건너뛰었다 —
 *     두 한도를 뺐다(파일 끝 describe — 해석기만 본다).
 * 529차 (ㅋ) 해석기에 남은 한도 셋: 장면이 다시 보이는 숨긴 개체 정점 200만(넘는 개체는 그 장면에서도 숨은 채)·주석 선분 100만(넘는 주석은 선 없이)·
 *     2020 이하 정의 100만(정의 목록이 넘으면 아무것도 그리지 않고 손상 알림) — 셋을 뺐다(파일 끝 describe — 해석기만 본다).
 * 535차 (ㅌ) 위치의 도시·나라 이름: 해석기가 256자에서 잘랐고(두 꼴), 2021+는 1,024바이트를 넘는 이름을 통째로 버려 정보 탭 「장소」 줄에 이름 끝이 없거나 나라가 빠졌다 —
 *     이름 전체를 넘긴다(깨진 길이는 읽기가 이미 파일 끝·꼬리표 끝에서 막는다). 두 꼴 모두.
 * 568차: 옛 한도를 넘는 큰 입력(주석 2만씩·선분 305만·정점 1,200만·400만·200만·보조선 100만)은 CI에서만 그 크기이고, 개발 컴퓨터에서는 작게 돌린다(bigsize.ts).
 * 536차 (ㅍ) 글꼴 이름: 해석기가 256자에서 잘랐다(두 꼴) — 이름은 화면 라벨의 CSS 글꼴에만 닿고 그 글은 따로 64자라 보이는 차이는 없었지만 지키는 것도 없어
 *     이름 전체를 넘긴다. 같은 셈에서 그림 저장의 라벨 글꼴이 canvas가 버리는 꼴(뒤에 var(--font))이라 글꼴이 있는 라벨이 모두 10px sans-serif로
 *     그려지던 것을 함께 본다. 두 꼴 모두.
 */
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { DEFAULT_FOV } from 'opencad-viewer3d/camera';
import type { AnnotationLabels } from '../../src/app/annotations';
import { SkpViewerApp } from '../../src/app/app';
import { createDoc, isBigScene, pickDeepest, selectionRanges, type Selection, type SkpDoc } from '../../src/app/doc';
import { isSplit } from '../../src/app/tree';
import { ATTR_DICT_LIMIT, ATTR_KEY_LIMIT } from '../../src/app/entity';
import { labelOps } from '../../src/app/exportimage';
import { frameFor } from '../../src/app/overlay';
import { LIST_LIMIT } from '../../src/app/panel';
import { skpToScene } from '../../src/index';
import { damageNotice } from '../../src/worker/notice';
import {
  IDENTITY13,
  dimPoint,
  edge,
  entities,
  face,
  guideLines,
  guidePoints,
  instance,
  linearDims,
  modelDat,
  sectionPlanes,
  skpFile,
  texts,
  val,
  vertex,
  type AttrDictsSpec,
} from '../build';
import { bigIn } from '../bigsize';
import { FakeGL, fake2d } from '../fakegl/fakegl';
import { mfcOf, vffOf, type Model } from '../twowriters';
import { tlv } from '../build';
import { MFC_MAX_RECORDS } from '../../src/mfcmodel';
import { cidOf, indexOf, pack } from '../../src/mfcstate';

const KEYS = 2_500;
const DICTS = 250;
/** 볼트 5,200개: 5,199개는 x 0~5,198인치에 하나씩, 끝 하나는 x 100,000인치 */
const BOLTS = 5_200;
const FAR = 100_000;
/** 513차: 모형 바로 아래 단면 평면 수(끝 것이 파일에서 활성) */
const SECTIONS = 2_600;
/** 514차: 모형 바로 아래 문자·선형 치수·보조선 수(옛 한도 2만을 넘음)와 그 뒤 보조점 수 */
const ANN = bigIn(20_050, 1_050);
const GUIDE_POINTS = 50;
/** 515차: 긴 문자의 줄 수(줄마다 27자 — 모두 2,000자를 훨씬 넘음)와 글을 바꾼 선형 치수 글의 자 수 */
const LONG_LINES = 300;
const DIM_CHARS = 3_000;

interface Inner {
  doc: SkpDoc | null;
  viewer: {
    getCamera(): { target: number[] };
    dispose(): void;
    isVisible(id: string): boolean;
    hiddenRanges(id: string): { start: number; count: number }[];
    renderNow(): void;
    stats: { drawCalls: number };
  } | null;
  measureTool: { dispose(): void } | null;
  panel: { el: HTMLElement };
  ensureViewer(): Promise<boolean>;
  setDoc(d: SkpDoc): Promise<void>;
  applySelection(sel: Selection | null, reveal: boolean): void;
  hideSelection(): void;
  setShowHidden(on: boolean, objects?: boolean): void;
  showEntityTab(): void;
  zoomToSelection(): void;
  labels: AnnotationLabels | null;
  applyPage(index: number): number;
}

const tri = {
  vertices: [vertex(1, 0, 0, 0), vertex(2, 1, 0, 0), vertex(3, 0, 1, 0)],
  edges: [edge(4, 1, 2), edge(5, 2, 3), edge(6, 3, 1)],
  faces: [face(7, [0, 0, 1, 0], [[[4, false], [5, false], [6, false]]])],
};
const at = (x: number): number[] => [...IDENTITY13.slice(0, 9), x, 0, 0, 1];
const pad = (n: number): string => String(n).padStart(4, '0');

/** 모형 ⊃ 부품 Keys(사전 하나에 열쇠 2,500)·Dicts(사전 250)·그룹 Row(볼트 5,200) */
function doc(): SkpDoc {
  const keys: AttrDictsSpec = [['Params', Array.from({ length: KEYS }, (_, i) => [`k${pad(i)}`, val.i32(i)] as [string, Uint8Array])]];
  const dicts: AttrDictsSpec = Array.from({ length: DICTS }, (_, i) => [`D${pad(i)}`, [['v', val.i32(i)]]] as AttrDictsSpec[number]);
  const bytes = skpFile(
    modelDat({
      definitions: [
        { name: 'Part', entities: entities(50, tri) },
        { name: 'Bolt', entities: entities(60, tri) },
        { name: 'Row', entities: entities(70, { components: Array.from({ length: BOLTS }, (_, i) => instance(1000 + i, 60, at(i === BOLTS - 1 ? FAR : i))) }) },
      ],
      root: entities(undefined, {
        components: [instance(10, 50, IDENTITY13, { name: 'Keys', attrs: keys }), instance(11, 50, IDENTITY13, { name: 'Dicts', attrs: dicts }), instance(12, 70, IDENTITY13, { name: 'Row' })],
      }),
    }),
  );
  return createDoc('nocut.skp', bytes.length, { scene: skpToScene(bytes, { name: 'nocut.skp', outline: true }), ms: 1 });
}

/** 513차: 삼각형 하나와 모형 바로 아래 단면 평면 SECTIONS개(z = i/100인치 — 끝 것이 활성) */
function sectionDoc(): SkpDoc {
  const list = Array.from({ length: SECTIONS }, (_, i) => ({ id: 20_000 + i, plane: [0, 0, 1, -i / 100] as [number, number, number, number], name: `S${pad(i)}`, symbol: String(i) }));
  const bytes = skpFile(modelDat({ root: entities(undefined, { ...tri, extra: [sectionPlanes(list)], activeSection: 20_000 + SECTIONS - 1 }) }));
  return createDoc('sections.skp', bytes.length, { scene: skpToScene(bytes, { name: 'sections.skp', outline: true }), ms: 1 });
}

/** 514차: 삼각형 하나와 모형 바로 아래 문자(y 0)·선형 치수(y 10)·보조선(y 20) ANN개씩(x = 2i인치)과 보조점(y 30) GUIDE_POINTS개 */
function annotationDoc(): SkpDoc {
  let id = 30_000;
  const p = (i: number, y: number): [number, number, number] => [i * 2, y, 0];
  const extra = [
    texts(Array.from({ length: ANN }, (_, i) => ({ id: id++, text: `T${i}`, point: dimPoint(1, p(i, 0)), leaderType: 0 }))),
    linearDims(Array.from({ length: ANN }, (_, i) => ({ id: id++, start: dimPoint(1, p(i, 10)), end: dimPoint(1, [i * 2 + 1, 10, 0]), offset: 0.5 }))),
    guideLines(Array.from({ length: ANN }, (_, i) => ({ id: id++, point: p(i, 20), direction: [1, 0, 0] as [number, number, number], range: [0, 1] as [number, number] }))),
    guidePoints(Array.from({ length: GUIDE_POINTS }, (_, i) => ({ id: id++, point: p(i, 30) }))),
  ];
  const bytes = skpFile(modelDat({ root: entities(undefined, { ...tri, extra }) }));
  return createDoc('annotations.skp', bytes.length, { scene: skpToScene(bytes, { name: 'annotations.skp', outline: true }), ms: 1 });
}

/** 515차: 삼각형 하나와 긴 문자 하나(원점)·글을 바꾼 선형 치수 하나(x 10,000인치 — 큰 글 상자와 겹쳐 숨지 않게 따로 본다) */
const longText = Array.from({ length: LONG_LINES }, (_, i) => `줄 ${pad(i)} ${'x'.repeat(20)}`).join('\n');
const dimText = `${'치'.repeat(DIM_CHARS - 1)}끝`;
function longTextDoc(): SkpDoc {
  const extra = [
    texts([{ id: 40_000, text: longText, point: dimPoint(1, [0, 0, 0]), leaderType: 0 }]),
    linearDims([{ id: 40_001, text: dimText, start: dimPoint(1, [FAR / 10, 0, 0]), end: dimPoint(1, [FAR / 10 + 1, 0, 0]), offset: 0.5 }]),
  ];
  const bytes = skpFile(modelDat({ root: entities(undefined, { ...tri, extra }) }));
  return createDoc('long.skp', bytes.length, { scene: skpToScene(bytes, { name: 'long.skp', outline: true }), ms: 1 });
}

/** 516차: 장면이 다시 보이는 모형 숨김 판 수(옛 노드 한도 200을 넘음) */
const REVEAL = 250;
/**
 * 516차: 판 정의 하나를 보이는 판 하나(원점)와 모형에서 숨긴 판 REVEAL개(x = 12(k+1)인치 — 모두 원점에서 100 m 안이라 먼 칸 묶음이 없다)로 놓는다. 장면 A는 아무것도 숨기지 않고(숨긴 판이 모두 다시 보임),
 * B는 숨긴 판을 모두, C는 짝수 번째를 숨긴다
 */
function revealModel(): Model {
  const all = Array.from({ length: REVEAL }, (_, k) => k);
  const cam = { eye: [0, -50, 10] as [number, number, number], target: [0, 0, 0] as [number, number, number], up: [0, 0, 1] as [number, number, number], perspective: true, fov: 35 };
  return {
    defs: [{ name: '판', kind: 'component', ents: { pts: [[0, 0, 0], [10, 0, 0], [10, 10, 0], [0, 10, 0]], faces: [{ loops: [[0, 1, 2, 3]] }] } }],
    root: { insts: [{ kind: 'component', def: 0, m: IDENTITY13, name: '보이는 판' }, ...all.map((k) => ({ kind: 'component' as const, def: 0, m: [...IDENTITY13.slice(0, 9), 12 * (k + 1), 0, 0, 1], name: `숨긴 판 ${k}`, hidden: true }))] },
    pages: [
      { name: 'A', camera: cam, hidden: [] },
      { name: 'B', camera: cam, hidden: all.map((k) => ({ kind: 'instance' as const, index: k + 1 })) },
      { name: 'C', camera: cam, hidden: all.filter((k) => k % 2 === 0).map((k) => ({ kind: 'instance' as const, index: k + 1 })) },
    ],
  };
}

/** 517차: 숨긴 판 수 — 모형 바로 아래와 보이는 그룹 「묶음」 안에 같은 수(둘 다 나누는 단계 안이라 전에는 모두 노드마다 따로 나뉘었다) */
const GHOSTS = 600;
/** 517차: 「묶음」 그룹을 놓는 y(인치) — 판 y 0~10과 가른다 */
const GHOST_ROW = 100;
/** 517차: 숨긴 판 간격(인치) — 판 GHOSTS개가 모두 원점에서 100 m 안(먼 칸 묶음이 없다) */
const GHOST_STEP = 6;
/**
 * 517차: 보이는 판 하나(원점)와 숨긴 판 GHOSTS개(x = GHOST_STEP·(k+1)인치 — 판은 10인치라 서로 겹친다)를 모형 바로 아래에, 보이는 그룹 「묶음」(y = GHOST_ROW) 안에 같은 꼴의 숨긴 판 GHOSTS개.
 * 「묶음」 자기 형상은 판 하나(원점 — 그룹이 형상을 갖게)
 */
function ghostModel(): Model {
  const row = (name: string) => Array.from({ length: GHOSTS }, (_, k) => ({ kind: 'component' as const, def: 0, m: [...IDENTITY13.slice(0, 9), GHOST_STEP * (k + 1), 0, 0, 1], name: `${name} ${k}`, hidden: true }));
  const sq = { pts: [[0, 0, 0], [10, 0, 0], [10, 10, 0], [0, 10, 0]] as [number, number, number][], faces: [{ loops: [[0, 1, 2, 3]] }] };
  return {
    defs: [
      { name: '판', kind: 'component', ents: sq },
      { name: '묶음', kind: 'group', ents: { ...sq, insts: row('안 숨긴 판') } },
    ],
    root: {
      insts: [
        { kind: 'group', def: 1, m: [...IDENTITY13.slice(0, 9), 0, GHOST_ROW, 0, 1], name: '묶음' },
        { kind: 'component', def: 0, m: IDENTITY13, name: '보이는 판' },
        ...row('숨긴 판'),
      ],
    },
  };
}

/** 535차: 256자를 넘는 도시(ASCII 322자)와 나라(한글 601자 — UTF-8 1,803바이트, 2021+의 옛 1,024바이트 문턱도 넘음) — 끝 글자가 남는지 보게 「끝」으로 맺는다 */
const PLACE_CITY = `${'Llanfair'.repeat(40)}-끝`;
const PLACE_COUNTRY = `${'나라'.repeat(300)}끝`;
/** 535차: 사각형 하나와 위치·그림자 설정(긴 도시·나라 이름) */
function placeModel(): Model {
  return {
    layers: [{ name: 'Layer0' }],
    root: { pts: [[0, 0, 0], [10, 0, 0], [10, 10, 0], [0, 10, 0]], faces: [{ loops: [[0, 1, 2, 3]] }] },
    shadow: { time: 1_600_000_000, city: PLACE_CITY, country: PLACE_COUNTRY, lon: 127, lat: 37.5, tz: 9, north: [0, 1, 0], light: 80, dark: 20 },
  };
}

/** 536차: 256자를 넘는 글꼴 이름(301자 — 끝 글자가 남는지 보게 「끝」으로 맺는다)과 실제 파일에 흔한 이름 */
const LONG_FACE = `${'Noto Sans '.repeat(30)}끝`;
/** 536차: 사각형 하나, 긴 이름 글꼴(굵게 24pt)의 화면 문자와 Tahoma(기울임 12pt)의 선형 치수 */
function fontModel(): Model {
  return {
    layers: [{ name: 'Layer0' }],
    root: {
      pts: [[0, 0, 0], [10, 0, 0], [10, 10, 0], [0, 10, 0]],
      faces: [{ loops: [[0, 1, 2, 3]] }],
      texts: [{ text: '화면 글', type: 0, screen: [0.25, 0.25], font: 0 }],
      dims: [{ start: { vertex: 0 }, end: { vertex: 1 }, normal: [0, 0, 1], xaxis: [1, 0, 0], alignment: 0, offset: -3, font: 1 }],
    },
    fonts: [{ face: LONG_FACE, points: 24, bold: true }, { face: 'Tahoma', points: 12, italic: true }],
  };
}

describe('505차 실제 앱 — 크기로 자르던 나머지 한도', () => {
  const undo: (() => void)[] = [];
  const ko = (n: number): string => n.toLocaleString('ko-KR');
  let a: Inner;
  let d: SkpDoc;

  beforeAll(async () => {
    await (await import('../../src/app/panel')).loadPanelTabs();
    for (const m of [import('../../src/app/measure'), import('../../src/app/dimmarks'), import('../../src/app/release'), import('../../src/app/attrview')]) await m;
    vi.stubGlobal('ResizeObserver', class { observe(): void {} unobserve(): void {} disconnect(): void {} });
    // 움직임 줄이기만 맞음(코어가 카메라를 바로 옮김)
    vi.stubGlobal('matchMedia', (q: string) => ({ media: q, matches: q === '(prefers-reduced-motion: reduce)', onchange: null, addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {}, dispatchEvent: () => true }));
    vi.stubGlobal('requestAnimationFrame', () => 1);
    vi.stubGlobal('cancelAnimationFrame', () => {});
    const gls = new WeakMap<HTMLCanvasElement, unknown>();
    const getContext = HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext = function (this: HTMLCanvasElement, type: string) {
      if (type !== 'webgl2') return type === '2d' ? fake2d() : null;
      if (!gls.has(this)) gls.set(this, new FakeGL(this));
      return gls.get(this);
    } as typeof getContext;
    undo.push(() => (HTMLCanvasElement.prototype.getContext = getContext));
    if (typeof Element.prototype.scrollIntoView !== 'function') {
      Element.prototype.scrollIntoView = () => {};
      undo.push(() => Reflect.deleteProperty(Element.prototype, 'scrollIntoView'));
    }
    const root = document.body.appendChild(document.createElement('div'));
    root.id = 'app';
    const app = new SkpViewerApp(root);
    app.mount();
    a = app as unknown as Inner;
    expect(await a.ensureViewer()).toBe(true);
    await vi.waitFor(() => expect(a.measureTool).toBeTruthy(), { timeout: 5_000, interval: 10 });
    d = doc();
    await a.setDoc(d);
  });
  afterAll(() => {
    a?.measureTool?.dispose();
    a?.viewer?.dispose();
    document.body.innerHTML = '';
    for (const f of undo.splice(0).reverse()) f();
    vi.unstubAllGlobals();
  });

  /** 그 이름의 윗단계 항목을 골라 선택 탭을 보이고 속성 사전 칸(처음에는 조각을 받은 뒤 — 조건 기다림)을 돌려준다 */
  async function attrsOf(name: string): Promise<HTMLElement> {
    const i = d.tree!.names.indexOf(name);
    expect(i, name).toBeGreaterThanOrEqual(0);
    a.applySelection({ kind: 'node', index: i }, false);
    a.showEntityTab();
    return vi.waitFor(
      () => {
        const box = [...a.panel.el.querySelectorAll<HTMLElement>('section')].find((s) => s.querySelector('h3')?.textContent === '속성 사전');
        if (!box) throw new Error(`${name} 속성 사전 칸`);
        return box;
      },
      { timeout: 5_000, interval: 5 },
    );
  }
  const more = (box: HTMLElement): HTMLButtonElement | null => [...box.querySelectorAll<HTMLButtonElement>('button')].find((b) => /더 보기$/.test(b.textContent ?? '')) ?? null;

  it(`(ㄱ) 사전 하나의 열쇠 ${KEYS}개: 요약은 전체 수, 처음 ${ATTR_KEY_LIMIT}줄 뒤 「… n개 더 보기」로 끝까지 — 초점은 새로 보인 첫 줄`, async () => {
    const box = await attrsOf('Keys');
    const rows = (): HTMLElement[] => [...box.querySelectorAll<HTMLElement>('.prop-row')];
    expect([box.querySelector('summary .count')?.textContent, rows().length, more(box)?.textContent]).toEqual([`${ko(KEYS)}개`, ATTR_KEY_LIMIT, `… ${ko(KEYS - ATTR_KEY_LIMIT)}개 더 보기`]);
    more(box)!.focus();
    more(box)!.click();
    expect([rows().length, more(box)?.textContent, document.activeElement === rows()[ATTR_KEY_LIMIT]]).toEqual([2 * ATTR_KEY_LIMIT, `… ${ko(KEYS - 2 * ATTR_KEY_LIMIT)}개 더 보기`, true]);
    more(box)!.focus();
    more(box)!.click();
    expect([rows().length, more(box)]).toEqual([KEYS, null]);
    expect(document.activeElement, '새로 보인 첫 줄').toBe(rows()[2 * ATTR_KEY_LIMIT]);
    expect([rows().at(-1)!.querySelector('dt')?.textContent, rows().at(-1)!.querySelector('dd')?.textContent]).toEqual([`k${pad(KEYS - 1)}`, String(KEYS - 1)]);
    // 줄은 모두 그 사전의 dl 안(171차 꼴)
    expect(new Set(rows().map((r) => r.parentElement!.tagName))).toEqual(new Set(['DL']));
  });

  it(`(ㄱ) 사전 ${DICTS}개: 처음 ${ATTR_DICT_LIMIT}개 뒤 「… n개 더 보기」로 끝까지 — 새로 보인 첫 사전의 요약으로`, async () => {
    const box = await attrsOf('Dicts');
    const dicts = (): HTMLElement[] => [...box.querySelectorAll<HTMLElement>('details.attr-dict')];
    expect([dicts().length, more(box)?.textContent]).toEqual([ATTR_DICT_LIMIT, `… ${ko(DICTS - ATTR_DICT_LIMIT)}개 더 보기`]);
    more(box)!.focus();
    more(box)!.click();
    expect([dicts().length, more(box), dicts().at(-1)!.querySelector('summary')?.firstElementChild?.textContent]).toEqual([DICTS, null, `D${pad(DICTS - 1)}`]);
    expect(document.activeElement).toBe(dicts()[ATTR_DICT_LIMIT]!.querySelector('summary'));
  });

  it(`(ㄴ) 같은 정의 인스턴스 ${BOLTS}개 맞춰 보기: 끝 인스턴스(x ${FAR}인치)까지 든 범위의 가운데를 본다`, () => {
    expect(d.tree!.count).toBe(3 + BOLTS);
    a.applySelection({ kind: 'definition', name: 'Bolt' }, false);
    a.zoomToSelection();
    const b = d.scene.bounds!;
    const want = (b.min[0] + b.max[0]) / 2;
    const got = a.viewer!.getCamera().target[0]!;
    expect(Math.abs(got - want) / (b.max[0] - b.min[0]), `카메라 초점 x ${got} / 모두의 가운데 ${want}`).toBeLessThan(0.01);
  });

  it('513차 (ㄹ) 구간을 버린 큰 나무(구간 200만 넘음 — 여기서는 깃발만 세움)의 따로 숨길 수 없는 단계: 나무 눈이 막혔으면 아래 띠에도 「숨기기」가 없다', () => {
    const t = d.tree!;
    const row = t.names.indexOf('Row');
    const bolt = [...Array(t.count).keys()].find((n) => t.parent[n] === row && !isSplit(t, n))!;
    expect(bolt, '나누지 않은 볼트 노드').toBeGreaterThan(row);
    const was = t.runsDropped;
    (t as { runsDropped: boolean }).runsDropped = true;
    try {
      d.expanded.add(row);
      a.applySelection({ kind: 'node', index: bolt }, true);
      a.panel.el.querySelector<HTMLButtonElement>('#ptab-outline')!.click();
      const eye = a.panel.el.querySelector<HTMLInputElement>(`[data-node="${bolt}"] input[type=checkbox]`);
      const hide = [...a.panel.el.querySelectorAll<HTMLButtonElement>('.foot-acts button')].find((b) => b.dataset.key === 'hide') ?? null;
      const isolate = [...a.panel.el.querySelectorAll<HTMLButtonElement>('.foot-acts button')].find((b) => b.dataset.key === 'isolate') ?? null;
      // 첫 셈: 나무 눈은 막혔는데(「위 단계를 숨기세요」) 「숨기기」는 있고, 누르면 숨지 않은 채 고른 것만 지웠다
      expect([eye?.disabled, hide, !!isolate]).toEqual([true, null, true]);
      // 다른 길(호스트 hideSelection)로 불러도 숨기지 못하는 것은 고른 것을 그대로 둔다
      a.hideSelection();
      expect([d.selection, d.hiddenNodes.size]).toEqual([{ kind: 'node', index: bolt }, 0]);
    } finally {
      (t as { runsDropped: boolean }).runsDropped = was;
      d.expanded.delete(row);
      a.applySelection(null, false);
    }
  });

  it(`513차 (ㄷ) 단면 평면 ${SECTIONS}개: 모두 담고 끝의 활성 단면으로 자르며, 태그 탭 목록은 처음 ${LIST_LIMIT}줄 뒤 「… n개 더 보기」로 끝까지 — 누른 단면은 다시 그려도 그 자리`, async () => {
    const s = sectionDoc();
    await a.setDoc(s);
    // 첫 셈: 장면의 단면 수·「너무 많아」 경고·파일을 열 때 적용한 단면(끝 것이 활성)
    expect([s.sectionPlanes.length, (s.scene.warnings ?? []).filter((w) => w.includes('단면')), s.fileSections]).toEqual([SECTIONS, [], [SECTIONS - 1]]);
    a.panel.el.querySelector<HTMLButtonElement>('#ptab-tags')!.click();
    // 단면 평면 절(제목 「단면 평면 2,600개」)의 줄과 「더 보기」 — 태그 탭의 다른 목록(태그·재질)은 빼고
    const box = (): HTMLElement => [...a.panel.el.querySelectorAll<HTMLElement>('section.psec')].find((x) => x.querySelector('h3')?.textContent === `단면 평면 ${ko(SECTIONS)}개`)!;
    const rows = (): HTMLButtonElement[] => [...box().querySelectorAll<HTMLButtonElement>('.plist button.prow')];
    const moreOf = (): HTMLButtonElement | null => box().querySelector<HTMLButtonElement>('.more-btn');
    expect([rows().length, moreOf()?.textContent]).toEqual([LIST_LIMIT, `… ${ko(SECTIONS - LIST_LIMIT)}개 더 보기`]);
    moreOf()!.focus();
    moreOf()!.click();
    expect([rows().length, moreOf(), document.activeElement === rows()[LIST_LIMIT]]).toEqual([SECTIONS, null, true]);
    const last = (): HTMLButtonElement => rows().at(-1)!;
    expect([last().querySelector('.name')?.textContent, last().getAttribute('aria-pressed')]).toEqual([`S${pad(SECTIONS - 1)}`, 'true']);
    // 끝 단면을 눌러 끈다 → 패널을 다시 그려도 줄은 모두 그대로, 초점은 그 줄
    last().focus();
    last().click();
    expect([s.fileSections, rows().length, last().getAttribute('aria-pressed'), document.activeElement === last()]).toEqual([[], SECTIONS, 'false', true]);
  });

  it(`514차 (ㅁ) 문자·치수·보조선 ${ANN}개씩과 보조점 ${GUIDE_POINTS}개: 모두 담고(태그 탭의 수·라벨·선), 끝 글도 그 자리를 보면 라벨로 놓인다`, async () => {
    const s = annotationDoc();
    await a.setDoc(s);
    const segs = (head: string): number => s.scene.lines.filter((l) => l.id.startsWith(head)).reduce((n, l) => n + l.positions.length / 6, 0);
    const points = (s.scene.points ?? []).reduce((n, q) => n + q.positions.length / 3, 0);
    // 첫 셈: 문자·치수·보조선 선분 20,000, 보조점 0(보조선이 한도를 먼저 채움), 「너무 많아」 경고 셋
    expect([s.texts.length, s.dimensions.length, segs('skp-guides-'), points, (s.scene.warnings ?? []).filter((w) => w.includes('너무 많아'))]).toEqual([
      ANN,
      ANN,
      ANN,
      GUIDE_POINTS,
      [],
    ]);
    // 태그 탭 「보기」 절의 글·치수 수
    a.panel.el.querySelector<HTMLButtonElement>('#ptab-tags')!.click();
    const count = (name: string): string | null | undefined =>
      [...a.panel.el.querySelectorAll<HTMLElement>('label.prow.opt')].find((r) => r.querySelector('.name')?.textContent === name)?.querySelector('.count')?.textContent;
    expect([count('글 보기'), count('치수 보기')]).toEqual([`${ko(ANN)}개`, `${ko(ANN)}개`]);
    // 라벨은 모두 받고, 끝 글 자리를 내려다보면(평행 투영, 세로 10인치) 그 글이 놓인다
    const l = a.labels!;
    expect(l.size).toBe(2 * ANN);
    const end = s.texts.at(-1)!.point!;
    l.paint(frameFor({ target: [end[0], end[1], end[2]], distance: 5 / Math.tan(DEFAULT_FOV / 2), yaw: 0, pitch: Math.PI / 2, projection: 'orthographic', fovY: DEFAULT_FOV }, 800, 600));
    expect(l.placements.map((p) => l.itemList[p.item]!.text)).toContain(`T${ANN - 1}`);
  });

  it(`515차 (ㅂ) 긴 글: 문자 ${LONG_LINES}줄(${longText.length.toLocaleString('en-US')}자)·치수 글 ${DIM_CHARS.toLocaleString('en-US')}자 — 화면 라벨과 그림 저장 명령은 글 전체`, async () => {
    const s = longTextDoc();
    await a.setDoc(s);
    // 해석기는 전에도 글 전체를 넘겼다 — 라벨 자료가 2,000자 + 「…」였다
    expect([s.texts[0]!.text, s.dimensions[0]!.text]).toEqual([longText, dimText]);
    const l = a.labels!;
    expect(l.itemList.map((it) => it.text.length)).toEqual([longText.length, DIM_CHARS]);
    expect(l.itemList.map((it) => it.text)).toEqual([longText, dimText]);
    // 그 자리를 내려다보면(평행 투영) 그 라벨이 놓이고, 화면 라벨 글과 그림 저장 명령의 줄도 글 전체
    const look = (x: number): { lines: string[]; shown: string[] } => {
      l.paint(frameFor({ target: [x, 0, 0], distance: 50 / Math.tan(DEFAULT_FOV / 2), yaw: 0, pitch: Math.PI / 2, projection: 'orthographic', fovY: DEFAULT_FOV }, 800, 600));
      const shown = [...document.querySelectorAll<HTMLElement>('.anno-label')].filter((el) => el.style.display !== 'none').map((el) => el.textContent ?? '');
      const ops = labelOps(l.placements, l.itemList);
      expect(ops).toHaveLength(1);
      return { lines: ops[0]!.lines, shown };
    };
    const t = look(0);
    expect([t.shown, t.lines.length, t.lines.at(-1)]).toEqual([[longText], LONG_LINES, `줄 ${pad(LONG_LINES - 1)} ${'x'.repeat(20)}`]);
    const m = look(FAR / 10);
    expect([m.shown, m.lines]).toEqual([[dimText], [dimText]]);
  });

  it.each([
    ['2021+', vffOf],
    ['2020 이하', mfcOf],
  ] as const)(
    `516차 (ㅅ) %s 꼴: 장면이 다시 보이는 숨긴 판 ${REVEAL}개 — 그 장면에서 모두 보이고 그리기 호출은 판 수만큼 늘지 않으며, 숨기는 장면·사용자가 숨긴 판은 구간째 숨는다`,
    async (_, write) => {
      const bytes = write(revealModel());
      const d = createDoc('reveal.skp', bytes.length, { scene: skpToScene(bytes, { name: 'reveal.skp', outline: true, extras: true }), ms: 1 });
      await a.setDoc(d);
      const s = d.scene;
      const revealMeshes = s.meshes.filter((m) => m.id.startsWith('skp-reveal-'));
      const revealIds = new Set([...revealMeshes, ...s.lines.filter((l) => l.id.startsWith('skp-reveal-'))].map((x) => x.id));
      const items = (s.meta as { revealItems?: { node: number; ids: string[] }[] }).revealItems ?? [];
      // 해석기: 숨긴 판마다 노드 하나(전에는 200개까지), 그림은 그물·모서리 묶음 하나씩을 함께 쓴다(전에는 노드마다 둘). 한도 경고 없음
      expect([items.length, revealIds.size, items.every((r) => r.ids.length === 2 && r.ids.every((id) => revealIds.has(id))), (s.warnings ?? []).filter((w) => w.includes('다시 보이는'))]).toEqual([
        REVEAL,
        2,
        true,
        [],
      ]);
      const v = a.viewer!;
      // 판 k의 왼쪽 끝 x = 12(k + 1)인치 — 장면 단위는 다시 보이기 그물의 가장 작은 x(판 0)로 잰다
      let unit = Infinity;
      for (const m of revealMeshes) for (let i = 0; i < m.positions.length; i += 3) unit = Math.min(unit, m.positions[i]! / 12);
      /** 삼각형이 덮는 판 번호(삼각형의 가장 작은 x = 그 판의 왼쪽 끝 — 사각형을 나눈 두 삼각형 모두 왼쪽 꼭짓점을 하나는 든다) */
      const squareOf = (m: (typeof revealMeshes)[number], t: number): number => {
        let x = Infinity;
        for (let k = 0; k < 3; k++) x = Math.min(x, m.positions[m.indices![3 * t + k]! * 3]!);
        return Math.round(x / (12 * unit)) - 1;
      };
      /** 지금 보이는 다시 보이기 삼각형이 덮는 판 번호(숨긴 구간은 빼고) */
      const shown = (): number[] => {
        const out = new Set<number>();
        for (const m of revealMeshes) {
          if (!v.isVisible(m.id)) continue;
          const hid = v.hiddenRanges(m.id);
          for (let t = 0; t < m.indices!.length / 3; t++) if (!hid.some((r) => t >= r.start && t < r.start + r.count)) out.add(squareOf(m, t));
        }
        return [...out].sort((p, q) => p - q);
      };
      const draws = (): number => {
        v.renderNow();
        return v.stats.drawCalls;
      };
      const all = Array.from({ length: REVEAL }, (_, k) => k);
      const odd = all.filter((k) => k % 2 === 1);
      const base = draws();
      expect(shown()).toEqual([]);
      // A: 숨긴 판 모두(전에는 앞 200개) — 그리기 호출은 그물·모서리 묶음 몫만 는다(전에는 판 200개에 +216)
      a.applyPage(0);
      expect(shown()).toEqual(all);
      expect(draws() - base).toBeLessThan(10);
      // B: 모두 숨김, C: 홀수 번째만
      a.applyPage(1);
      expect(shown()).toEqual([]);
      a.applyPage(2);
      expect(shown()).toEqual(odd);
      // 판 3의 삼각형을 누르면 그 판(노드)을 고르고, 강조는 다시 보이기 그물에서 그 판의 두 삼각형
      const node = d.tree!.names.indexOf('숨긴 판 3');
      const mesh = revealMeshes[0]!;
      let tri = -1;
      for (let t = 0; t < mesh.indices!.length / 3 && tri < 0; t++) if (squareOf(mesh, t) === 3) tri = t;
      expect(pickDeepest(d, { id: mesh.id, kind: 'mesh', index: tri } as Parameters<typeof pickDeepest>[1])).toBe(node);
      const hl = selectionRanges(d, { kind: 'node', index: node })?.get(mesh.id) ?? [];
      expect(hl.reduce((n, r) => n + r.count, 0)).toBe(2);
      // 보기에서 그 판을 숨기면 그 판만 숨는다(같은 그물의 다른 판은 그대로)
      a.applySelection({ kind: 'node', index: node }, false);
      a.hideSelection();
      expect(shown()).toEqual(odd.filter((k) => k !== 3));
    },
  );

  it.each([
    ['2021+', vffOf],
    ['2020 이하', mfcOf],
  ] as const)(
    `517차 (ㅇ) %s 꼴: 숨긴 판 ${GHOSTS * 2}개(모형 바로 아래·보이는 그룹 안 반반) — 숨긴 형상 항목은 판 수만큼 늘지 않고, 숨긴 형상 보기에서 모두 보이며 판마다 숨기고 고른다`,
    async (_, write) => {
      const bytes = write(ghostModel());
      const d = createDoc('ghost.skp', bytes.length, { scene: skpToScene(bytes, { name: 'ghost.skp', outline: true, extras: true }), ms: 1 });
      const s = d.scene;
      // 해석기: 숨긴 형상 묶음은 (칸, 태그, 재질)마다 — 모형 바로 아래 몫과 「묶음」 몫 그물·모서리 둘씩(전에는 판마다 둘). 큰 장면이 아니다
      const ghostMeshes = s.meshes.filter((m) => d.extras!.hidden.has(m.id));
      expect([d.extras!.hidden.size, ghostMeshes.length, isBigScene(d), s.meshes.length + s.lines.length]).toEqual([4, 2, false, 8]);
      await a.setDoc(d);
      const v = a.viewer!;
      // 판 k의 왼쪽 끝 x = GHOST_STEP·(k + 1)인치 — 장면 단위는 숨긴 형상 그물의 가장 작은 x(판 0)로 잰다
      let unit = Infinity;
      for (const m of ghostMeshes) for (let i = 0; i < m.positions.length; i += 3) unit = Math.min(unit, m.positions[i]! / GHOST_STEP);
      /** 삼각형이 덮는 판: 「묶음」 안이면 GHOSTS + 번호 */
      const squareOf = (m: (typeof ghostMeshes)[number], t: number): number => {
        let x = Infinity;
        let y = Infinity;
        for (let k = 0; k < 3; k++) {
          const p = m.indices![3 * t + k]! * 3;
          x = Math.min(x, m.positions[p]!);
          y = Math.min(y, m.positions[p + 1]!);
        }
        return Math.round(x / (GHOST_STEP * unit)) - 1 + (y >= (GHOST_ROW / 2) * unit ? GHOSTS : 0);
      };
      /** 지금 보이는 숨긴 형상 삼각형이 덮는 판(숨긴 구간은 빼고) */
      const shown = (): number[] => {
        const out = new Set<number>();
        for (const m of ghostMeshes) {
          if (!v.isVisible(m.id)) continue;
          const hid = v.hiddenRanges(m.id);
          for (let t = 0; t < m.indices!.length / 3; t++) if (!hid.some((r) => t >= r.start && t < r.start + r.count)) out.add(squareOf(m, t));
        }
        return [...out].sort((p, q) => p - q);
      };
      const draws = (): number => {
        v.renderNow();
        return v.stats.drawCalls;
      };
      const all = Array.from({ length: GHOSTS * 2 }, (_, k) => k);
      const base = draws();
      expect(shown()).toEqual([]);
      // 552차: 판은 숨긴 그룹이라 숨긴 형상 보기로는 보이지 않는다. 숨긴 개체 보기: 판 모두 — 그리기 호출은 숨긴 형상 묶음 몫만 는다
      a.setShowHidden(true);
      expect(shown()).toEqual([]);
      a.setShowHidden(false);
      a.setShowHidden(true, true);
      expect(shown()).toEqual(all);
      expect(draws() - base).toBeLessThan(10);
      // 모형 바로 아래 판 3의 삼각형을 누르면 그 판(노드)을 고르고, 강조는 그 판의 두 삼각형
      const node = d.tree!.names.indexOf('숨긴 판 3');
      const top = ghostMeshes.find((m) => squareOf(m, 0) < GHOSTS)!;
      let tri = -1;
      for (let t = 0; t < top.indices!.length / 3 && tri < 0; t++) if (squareOf(top, t) === 3) tri = t;
      expect(pickDeepest(d, { id: top.id, kind: 'mesh', index: tri } as Parameters<typeof pickDeepest>[1])).toBe(node);
      expect((selectionRanges(d, { kind: 'node', index: node })?.get(top.id) ?? []).reduce((n, r) => n + r.count, 0)).toBe(2);
      // 그 판을 숨기면 그 판만, 「묶음」을 숨기면 그 안의 판 모두가 숨는다
      a.applySelection({ kind: 'node', index: node }, false);
      a.hideSelection();
      expect(shown()).toEqual(all.filter((k) => k !== 3));
      a.applySelection({ kind: 'node', index: d.tree!.names.indexOf('묶음') }, false);
      a.hideSelection();
      expect(shown()).toEqual(all.filter((k) => k !== 3 && k < GHOSTS));
      a.setShowHidden(false, true);
      expect(shown()).toEqual([]);
    },
  );

  it.each([
    ['2021+', vffOf],
    ['2020 이하', mfcOf],
  ] as const)('535차 (ㅌ) %s 꼴: 위치의 도시·나라 이름이 256자를 넘어도 정보 탭 「장소」 줄에 끝까지(2021+ 1,024바이트 넘는 이름도 버리지 않음)', async (_, write) => {
    const bytes = write(placeModel());
    const d = createDoc('place.skp', bytes.length, { scene: skpToScene(bytes, { name: 'place.skp', outline: true }), ms: 1 });
    expect([d.location?.city, d.location?.country]).toEqual([PLACE_CITY, PLACE_COUNTRY]);
    await a.setDoc(d);
    a.panel.el.querySelector<HTMLButtonElement>('#ptab-info')!.click();
    const v = await vi.waitFor(
      () => {
        const r = [...a.panel.el.querySelectorAll<HTMLElement>('.prop-row')].find((x) => x.querySelector('.k')?.textContent === '장소');
        if (!r) throw new Error('정보 탭 「장소」 줄');
        return r.querySelector<HTMLElement>('.v')!;
      },
      { timeout: 5_000, interval: 5 },
    );
    const want = `${PLACE_CITY}, ${PLACE_COUNTRY}`;
    expect([v.textContent?.length, v.textContent, v.title]).toEqual([want.length, want, want]);
  });

  it.each([
    ['2021+', vffOf],
    ['2020 이하', mfcOf],
  ] as const)('536차 (ㅍ) %s 꼴: 글꼴 이름은 256자를 넘어도 문서에 끝까지, 그림 저장의 라벨 글꼴은 canvas가 읽는 꼴(var() 없음 — 크기·굵기·기울임 그대로)', async (_, write) => {
    const bytes = write(fontModel());
    const d = createDoc('font.skp', bytes.length, { scene: skpToScene(bytes, { name: 'font.skp', outline: true }), ms: 1 });
    // 해석기: 글꼴 이름 전체(전에는 256자에서 자름 — 「끝」이 없었다)
    expect([d.texts[0]!.font?.face, d.dimensions[0]!.font?.face]).toEqual([LONG_FACE, 'Tahoma']);
    await a.setDoc(d);
    const l = a.labels!;
    // 화면 라벨의 CSS 글꼴: 다듬은 이름 64자(깨진 파일 보호 — 실제 이름은 Windows LOGFONT 31자 안) 뒤에 앱 글꼴
    const face64 = LONG_FACE.slice(0, 64);
    expect(l.itemList.map((it) => it.family)).toEqual([`"${face64}", var(--font)`, '"Tahoma", var(--font)']);
    // 사각형을 내려다보면(평행 투영) 화면 문자와 치수 글이 놓이고, 그림 저장 명령의 글꼴은 CSS 변수 없이 기본 글꼴 목록을 뒤에 둔다
    // (canvas font는 var()를 풀지 못해 그 값을 통째로 버리고 10px sans-serif로 그렸다 — 실제 파일의 라벨은 모두 글꼴이 있다)
    l.paint(frameFor({ target: [5, 5, 0], distance: 20 / Math.tan(DEFAULT_FOV / 2), yaw: 0, pitch: Math.PI / 2, projection: 'orthographic', fovY: DEFAULT_FOV }, 800, 600));
    const ops = labelOps(l.placements, l.itemList);
    const fonts = Object.fromEntries(ops.map((o) => [o.lines.join('\n'), o.font]));
    const dimLine = ops.find((o) => o.lines[0] !== '화면 글')?.lines.join('\n') ?? '(치수 글 없음)';
    expect(fonts).toEqual({ '화면 글': `700 32px "${face64}", system-ui, sans-serif`, [dimLine]: 'italic 16px "Tahoma", system-ui, sans-serif' });
  });

  // 537차: 그림 저장의 라벨 대체 글꼴이 늘 system-ui, sans-serif라 화면 라벨(파일 글꼴 뒤 var(--font) — 앱 글꼴 목록)과 달랐다. 내장 브라우저(Chrome 156, macOS)에서
  // 이 기기에 없는 파일 글꼴(실제 파일 라벨 636개 가운데 휴먼엑스포·AppleSDGothicNeoB00·한컴 고딕 130개)의 16px 「1,200 mm」가 화면 67.66px · 그림 71.13px(일본어 화면 81.01px)
  it('537차 (ㅎ) 그림 저장(실제 renderExport)의 라벨 대체 글꼴은 화면 라벨과 같은 --font 실제 값(화면 언어마다) — 전에는 늘 system-ui, sans-serif', async () => {
    type Any = Record<string, any>;
    const app = a as unknown as Any;
    const bytes = vffOf(fontModel());
    await a.setDoc(createDoc('font537.skp', bytes.length, { scene: skpToScene(bytes, { name: 'font537.skp', outline: true }), ms: 1 }));
    const l = a.labels!;
    l.paint(frameFor({ target: [5, 5, 0], distance: 20 / Math.tan(DEFAULT_FOV / 2), yaw: 0, pitch: Math.PI / 2, projection: 'orthographic', fovY: DEFAULT_FOV }, 800, 600));
    expect(l.placements).toHaveLength(2);
    /** 실제 그림 저장이 2D 문맥에 글을 쓸 때의 font 목록(넣기 켬). 3D 그림·완성 그림은 대역(가짜 WebGL은 화소를 내지 않는다) */
    const exported = async (): Promise<string[]> => {
      const { renderExport } = await import('../../src/app/exporter');
      const v = app.viewer as Any;
      const shot = v.toBlob;
      v.toBlob = async () => new Blob([new Uint8Array(8)], { type: 'image/png' });
      const fonts: string[] = [];
      const getContext = HTMLCanvasElement.prototype.getContext;
      HTMLCanvasElement.prototype.getContext = function (this: HTMLCanvasElement, type: string, ...rest: unknown[]) {
        if (type !== '2d') return (getContext as (...x: unknown[]) => unknown).call(this, type, ...rest);
        const g = fake2d() as unknown as Any;
        return new Proxy(g, { get: (t, k) => (k === 'fillText' ? () => void fonts.push(String(t.font)) : t[k as string]), set: (t, k, val) => ((t[k as string] = val), true) });
      } as typeof getContext;
      const toBlob = HTMLCanvasElement.prototype.toBlob;
      HTMLCanvasElement.prototype.toBlob = function (cb: BlobCallback) {
        cb(new Blob([new Uint8Array(8)], { type: 'image/png' }));
      } as typeof toBlob;
      // 이 시험 안에서 되돌린다(뒤 시험이 기대지 않게 — 354차 격리)
      const bitmap = (globalThis as Any).createImageBitmap;
      (globalThis as Any).createImageBitmap = async () => ({ width: 800, height: 600, close() {} });
      try {
        await renderExport(app.exportContext(), { ratio: 1, transparent: false, overlays: true });
      } finally {
        HTMLCanvasElement.prototype.getContext = getContext;
        HTMLCanvasElement.prototype.toBlob = toBlob;
        v.toBlob = shot;
        if (bitmap) (globalThis as Any).createImageBitmap = bitmap;
        else Reflect.deleteProperty(globalThis, 'createImageBitmap');
      }
      return [...new Set(fonts)].sort();
    };
    const face64 = LONG_FACE.slice(0, 64);
    // styles.css의 :root(한국어 등)·html:lang(ja) 값
    const KO = "'Pretendard', 'Apple SD Gothic Neo', 'Malgun Gothic', 'Noto Sans KR', system-ui, sans-serif";
    const JA = '-apple-system, "Hiragino Kaku Gothic ProN", "Yu Gothic", sans-serif';
    const root = document.documentElement;
    const seen: string[][] = [];
    try {
      for (const list of [KO, JA]) {
        root.style.setProperty('--font', list);
        seen.push(await exported());
      }
      root.style.removeProperty('--font');
      seen.push(await exported());
    } finally {
      root.style.removeProperty('--font');
    }
    const want = (list: string): string[] => [`700 32px "${face64}", ${list}`, `italic 16px "Tahoma", ${list}`];
    // 스타일이 없는 곳(--font 없음)만 기본 목록
    expect(seen).toEqual([want(KO), want(JA), want('system-ui, sans-serif')]);
  });
});

/**
 * 520차 (ㅈ) 모서리 선분 수: 해석기가 펼친 모서리를 보통 300만·부드러운·숨긴 200만 선분에서 멈춰 그 뒤 배치의 모서리를 건너뛰고(면은 그대로),
 * 알림 상자 「모형이 너무 커서 일부만 그렸습니다」를 띄웠다. 실제 파일 훑기(1,493개)에서 SketchUp 2026이 쓴 15 MB 모형 하나가 닿았다
 * (보통 약 519만·부드러운·숨긴 약 386만 선분 — 보통 모서리 42 %가 빠짐). 두 한도를 뺐다(잰 값은 README "개발"의 520차).
 */
describe('520차 (ㅈ) 모서리를 선분 수로 자르지 않음', () => {
  it('보통 305만·부드러운 213.5만 선분(옛 한도 300만·200만을 넘음): 모두 담고 한도 경고·알림이 없다', () => {
    // 정의 하나에 면 밖 모서리 1,700개(앞 1,000개 보통, 뒤 700개 부드러움)를 3,050번 놓음
    const NORMAL = 1_000;
    const SOFT = 700;
    const PLACE = bigIn(3_050, 60);
    const pts = Array.from({ length: NORMAL + SOFT + 1 }, (_, i) => [i % 100, Math.floor(i / 100) * 2 + (i % 2), 0] as [number, number, number]);
    const model: Model = {
      defs: [
        {
          name: '선 묶음',
          kind: 'component',
          ents: { pts, loose: Array.from({ length: NORMAL + SOFT }, (_, i) => [i, i + 1] as [number, number]), edge: (a) => (a >= NORMAL ? { soft: true } : {}) },
        },
      ],
      root: { insts: Array.from({ length: PLACE }, (_, k) => ({ kind: 'component' as const, def: 0, m: [...IDENTITY13.slice(0, 9), (k % 50) * 120, Math.floor(k / 50) * 60, 0, 1] })) },
    };
    const s = skpToScene(vffOf(model), { name: 'edges.skp', outline: true, extras: true });
    const extra = (s.meta as { extraItems?: { soft: string[]; hidden: string[]; softSegments: number } }).extraItems!;
    const ghost = new Set([...extra.soft, ...extra.hidden]);
    const segs = (keep: (id: string) => boolean): number => s.lines.filter((l) => keep(l.id)).reduce((n, l) => n + l.positions.length / 6, 0);
    expect([segs((id) => !ghost.has(id)), segs((id) => extra.soft.includes(id)), extra.softSegments]).toEqual([NORMAL * PLACE, SOFT * PLACE, SOFT * PLACE]);
    expect([(s.warnings ?? []).filter((w) => w.includes('모서리')), s.meta?.limited, damageNotice(s, 'edges.skp')]).toEqual([[], undefined, null]);
  });
});

/**
 * 528차 (ㅊ) 면 정점 수: 해석기가 펼친 면 정점을 보통 1,200만·숨긴 면(숨긴 형상 보기) 400만에서 멈췄다 — 보통 면은 한도를 넘는 배치에서 그 배치와 뒤 배치를 모두
 * (면·모서리째) 건너뛰고 알림 상자 「모형이 너무 커서 일부만 그렸습니다」, 숨긴 면은 넘는 묶음만 건너뛰고 경고 「부드러운 모서리·숨긴 형상이 너무 많아 일부만 담았습니다」.
 * 269차 표 (ㄹ)(ㅁ)의 「그리기·메모리 몫 — 잰 값 없음」이었는데 사용자 정책(크기로 자르지 않고 기기가 못 잡으면 메모리 부족으로 안내 — oom.ts)과 부딪쳐 뺐다
 * (면 배열은 형식 배열이라 못 잡으면 메모리 꼴 오류 → 269차 메모리 글). 실제 시험(옛 한도를 넘는 그물)이라 메모리를 수백 MB 잡는다 — 모서리는 부드러움으로 두어 줄인다.
 */
describe('528차 (ㅊ) 면을 정점 수로 자르지 않음', () => {
  /** 정점 1,000개짜리 볼록 다각형 면 하나(모서리는 부드러움 — 숨긴 형상 보기를 끄거나 숨긴 인스턴스 안이면 그리지 않는다) */
  const RING = 1_000;
  const ring = Array.from({ length: RING }, (_, i) => [50 * Math.cos((2 * Math.PI * i) / RING), 50 * Math.sin((2 * Math.PI * i) / RING), 0] as [number, number, number]);
  const model = (place: number, hidden: boolean): Model => ({
    defs: [
      { name: '고리 판', kind: 'component', ents: { pts: ring, faces: [{ loops: [ring.map((_, i) => i)] }], edge: () => ({ soft: true }) } },
      // 맨 뒤에 놓는 표시 삼각형(보통 모서리) — 앞 배치가 한도에 걸리면 빠졌다
      { name: '표시', kind: 'component', ents: { pts: [[0, 0, 10], [1, 0, 10], [0, 1, 10]], faces: [{ loops: [[0, 1, 2]] }] } },
    ],
    root: {
      insts: [
        ...Array.from({ length: place }, () => ({ kind: 'component' as const, def: 0, m: IDENTITY13, hidden })),
        { kind: 'component' as const, def: 1, m: IDENTITY13, hidden },
      ],
    },
  });
  const verts = (meshes: { id: string; positions: ArrayLike<number> }[], keep: (id: string) => boolean): number => meshes.filter((g) => keep(g.id)).reduce((n, g) => n + g.positions.length / 3, 0);

  it('보통 면 정점 1,200.1만(옛 한도 1,200만을 넘음)과 뒤 표시 삼각형: 모두 담고 한도 경고·알림이 없다', () => {
    const PLACE = bigIn(12_001, 61);
    const s = skpToScene(vffOf(model(PLACE, false)), { name: 'faces.skp' });
    const segs = s.lines.reduce((n, l) => n + l.positions.length / 6, 0);
    expect([verts(s.meshes, () => true), segs]).toEqual([RING * PLACE + 3, 3]);
    expect([(s.warnings ?? []).filter((w) => /한도|너무/.test(w)), s.meta?.limited, damageNotice(s, 'faces.skp')]).toEqual([[], undefined, null]);
  });

  it('숨긴 인스턴스의 숨긴 면 정점 400.1만(옛 한도 400만을 넘음)과 뒤 숨긴 표시 삼각형: 숨긴 형상 보기에 모두 담고 경고가 없다', () => {
    const PLACE = bigIn(4_001, 61);
    const s = skpToScene(vffOf(model(PLACE, true)), { name: 'hidden.skp', extras: true });
    const hidden = new Set((s.meta as { extraItems?: { hidden: string[] } }).extraItems!.hidden);
    const segs = s.lines.filter((l) => hidden.has(l.id)).reduce((n, l) => n + l.positions.length / 6, 0);
    expect([verts(s.meshes, (id) => hidden.has(id)), verts(s.meshes, (id) => !hidden.has(id)), segs]).toEqual([RING * PLACE + 3, 0, 3]);
    expect([(s.warnings ?? []).filter((w) => /한도|너무/.test(w)), s.meta?.limited, damageNotice(s, 'hidden.skp')]).toEqual([[], undefined, null]);
  });
});

/**
 * 529차 (ㅋ) 해석기에 남은 한도 셋(269차 표 (ㄷ)·514·516차가 그대로 둔 것): ① 장면이 다시 보이는 모형 숨김 인스턴스의 정점 200만 — 넘는 배치부터 뒤 개체는
 * 그 장면을 골라도 숨은 채이고 경고 「장면에서 다시 보이는 숨긴 개체가 너무 커서(…) 일부는 장면에서도 숨긴 채 둡니다」만. ② 주석 선분 100만 — 넘는 주석부터 뒤 주석은
 * 선 없이 라벨·목록만, 경고 「주석 선분이 너무 많아(…) 일부 주석은 선을 그리지 않았습니다」. ③ 2020 이하 정의 100만 — 모형 본문의 정의 목록이 넘으면 형상 앞에서
 * 멈춰 아무것도 그리지 않고 손상 알림(「파일이 잘렸거나 깨진 곳이 있어…」 — 2021+는 한도 없음). 사용자 정책(크기로 자르지 않고 기기가 못 잡으면 메모리 부족 — oom.ts)대로
 * 셋을 뺐다. ③은 정의 100만이 든 2020 이하 파일을 읽으면 heap을 수 GB 잡아(빈 정의 하나가 약 3.9 KB — README "개발"의 529차) 여기서는 묶은 수(묶음 번호·차례)가
 * 칸 한도까지 맞는지만 본다 — 전에는 묶음 2^21(약 210만)부터 묶은 수가 안전한 정수를 넘어 차례가 틀렸다(정의 100만 한도가 그 앞에서 막았다).
 */
describe('529차 (ㅋ) 장면 다시 보이기·주석 선분·2020 이하 정의를 수로 자르지 않음', () => {
  /** 정점 1,000개짜리 볼록 다각형 면 하나(모서리는 부드러움 — 다시 보이기 모서리에는 넣지 않는다) */
  const RING = 1_000;
  const ring = Array.from({ length: RING }, (_, i) => [50 * Math.cos((2 * Math.PI * i) / RING), 50 * Math.sin((2 * Math.PI * i) / RING), 0] as [number, number, number]);

  it.each([
    ['2021+', vffOf],
    ['2020 이하', mfcOf],
  ] as const)('%s: 장면이 다시 보이는 숨긴 개체 정점 200.1만(옛 한도 200만을 넘음)과 뒤 숨긴 표시 삼각형 — 그 장면에서 모두 다시 보이고 경고가 없다', (_, write) => {
    const PLACE = bigIn(2_001, 61);
    const model: Model = {
      defs: [
        { name: '고리 판', kind: 'component', ents: { pts: ring, faces: [{ loops: [ring.map((_, i) => i)] }], edge: () => ({ soft: true }) } },
        // 맨 뒤에 놓는 숨긴 표시 삼각형(보통 모서리) — 앞 배치가 한도에 걸리면 다시 보이지 않았다
        { name: '표시', kind: 'component', ents: { pts: [[0, 0, 10], [1, 0, 10], [0, 1, 10]], faces: [{ loops: [[0, 1, 2]] }] } },
      ],
      root: {
        pts: [[200, 0, 0], [201, 0, 0], [200, 1, 0]],
        faces: [{ loops: [[0, 1, 2]] }],
        insts: [
          ...Array.from({ length: PLACE }, (_, k) => ({ kind: 'component' as const, def: 0, m: IDENTITY13, name: `숨긴 고리 ${k}`, hidden: true })),
          { kind: 'component' as const, def: 1, m: IDENTITY13, name: '숨긴 표시', hidden: true },
        ],
      },
      // 숨긴 개체를 기억하고 아무것도 숨기지 않는 장면 — 숨긴 개체가 모두 다시 보인다
      pages: [{ name: 'A', hidden: [] }],
    };
    const s = skpToScene(write(model), { name: 'reveal.skp', outline: true, extras: true });
    const sum = (list: { id: string; positions: ArrayLike<number> }[], per: number): number => list.filter((x) => x.id.startsWith('skp-reveal-')).reduce((n, x) => n + x.positions.length / per, 0);
    const items = (s.meta as { revealItems?: unknown[] }).revealItems ?? [];
    expect([sum(s.meshes, 3), sum(s.lines, 6), items.length]).toEqual([RING * PLACE + 3, 3, PLACE + 1]);
    expect([(s.warnings ?? []).filter((w) => /한도|너무/.test(w)), s.meta?.limited, damageNotice(s, 'reveal.skp')]).toEqual([[], undefined, null]);
  });

  it('주석 선분 100.0001만(보조선 1,000,001개 — 옛 한도 100만을 넘음): 끝 보조선까지 선을 그리고 경고가 없다', () => {
    const N = bigIn(1_000_001, 20_001);
    // 보조선 목록(1391)을 본 항목 하나로 빨리 짓는다(항목마다 guideLines로 지으면 10초 넘게 걸린다): 번호를 2^16 ~ 2^24로 두면 항목 길이가 같아,
    // 본 항목에서 표지 값(번호 0xabcdef·x·y)의 자리를 찾아 차례마다 번호(3바이트)·x(i % 1000)·y(i / 1000 내림)만 바꿔 찍는다
    const MARK = { id: 0xabcdef, x: 1234.5678, y: 8765.4321 };
    const one = guideLines([{ id: MARK.id, point: [MARK.x, MARK.y, 0], direction: [1, 0, 0], range: [0, 0.5] }]).subarray(6);
    const f64At = (v: number): number => {
      const pat = new Uint8Array(new Float64Array([v]).buffer);
      for (let i = 0; i + 8 <= one.length; i++) if (pat.every((b, k) => one[i + k] === b)) return i;
      throw new Error(`표지 ${v} 없음`);
    };
    const idAt = one.findIndex((b, i) => b === 0xef && one[i + 1] === 0xcd && one[i + 2] === 0xab);
    const [xAt, yAt] = [f64At(MARK.x), f64At(MARK.y)];
    const body = new Uint8Array(one.length * N);
    const dv = new DataView(body.buffer);
    for (let i = 0; i < N; i++) {
      const o = i * one.length;
      const id = 0x10000 + i;
      body.set(one, o);
      body[o + idAt] = id & 0xff;
      body[o + idAt + 1] = (id >> 8) & 0xff;
      body[o + idAt + 2] = id >> 16;
      dv.setFloat64(o + xAt, i % 1000, true);
      dv.setFloat64(o + yAt, Math.floor(i / 1000), true);
    }
    const bytes = skpFile(modelDat({ root: entities(undefined, { ...tri, extra: [tlv(0x1391, body)] }) }));
    const s = skpToScene(bytes, { name: 'guides.skp', outline: true });
    const guides = s.lines.filter((l) => l.id.startsWith('skp-guides-'));
    // 끝 보조선(CI에서 차례 1,000,000)만 가장 먼 줄(CI에서 y 1,000인치)에 있다(모두 원점에서 100 m 안이라 먼 칸 묶음이 없다)
    let maxY = -Infinity;
    for (const l of guides) for (let i = 1; i < l.positions.length; i += 3) maxY = Math.max(maxY, l.positions[i]!);
    expect([guides.reduce((n, l) => n + l.positions.length / 6, 0), maxY, guides.some((l) => l.origin)]).toEqual([N, (N - 1) / 1000, false]);
    expect([(s.warnings ?? []).filter((w) => /한도|너무/.test(w)), s.meta?.limited, damageNotice(s, 'guides.skp')]).toEqual([[], undefined, null]);
  });

  it('2020 이하 묶은 수(묶음 번호 × 자리값 + 차례)는 칸 한도까지 안전한 정수 — 묶음이 2^21(약 210만)을 넘어도 묶음 번호·차례가 그대로 돌아온다', () => {
    expect(MFC_MAX_RECORDS).toBeLessThan(2 ** 26);
    const cases: [cid: number, index: number][] = [
      [2 ** 21 + 1, 1],
      [2 ** 21 + 3, 12_345],
      [MFC_MAX_RECORDS, MFC_MAX_RECORDS - 1],
    ];
    const round = ([cid, i]: [number, number]): [boolean, number, number] => {
      const p = pack(cid, i);
      return [Number.isSafeInteger(p), cidOf(p), indexOf(p)];
    };
    expect(cases.map(round)).toEqual(cases.map(([cid, i]) => [true, cid, i]));
  });
});
