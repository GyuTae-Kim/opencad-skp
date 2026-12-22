/**
 * 3D 뷰어 코어와 측정 도구를 문서를 열 때 나눠 받기(app/core.ts): 앱 입구(src/app/main.ts)에서 정적 가져오기로 닿는 모듈은 코어 입구(opencad-viewer3d)와
 * 무거운 모듈(viewer·renderer 등)을 값으로 가져오지 않는다(`import type`만). 값은 작은 코어 모듈만, 입구는 core.ts의 import()로만.
 * 측정 도구(measure.ts·snap.ts와 코어 inference)도 첫 화면 그래프 밖에 두고 core.ts의 import()로만 받는다(앱은 measurehints.ts의 키 규칙만).
 * 이 규칙이 깨지면 번들러가 코어 전체나 측정 도구를 첫 화면 JS에 다시 넣는다.
 *
 * src/ 전체가 아니라 main.ts에서 닿는 그래프만 본다 — 해석기 입구(src/index.ts)와 워커는 다른 묶음이다(워커는 new URL로 만든다).
 * verbatimModuleSyntax라 `import { type A } from '…'`는 빈 가져오기(모듈을 그대로 불러온다)로 남으므로 값 가져오기로 센다.
 */
import { existsSync, readFileSync, statSync } from 'node:fs';
import { dirname, join, relative, resolve } from 'node:path';
import { describe, expect, it, vi } from 'vitest';

const ROOT = resolve(__dirname, '../..');
const CORE = join(ROOT, 'node_modules/opencad-viewer3d/src');
/**
 * 첫 화면에서 바로 가져와도 되는 코어 모듈(작고 다른 코어 모듈을 거의 끌어오지 않는다 — inference는 측정 도구 조각과 함께 받는다).
 * extent는 코어 0.31.0에서 bounds의 itemExtent·itemsExtent를 옮긴 작은 모듈이다(bounds가 같은 이름으로 다시 내보내 그래프에 닿는다 — bounds·math만 가져오고,
 * 앱은 그 함수를 쓰지 않아 첫 화면 JS는 같다). viewkeys는 코어 0.54.0에서 camera의 표준 뷰 이름·키 표를 옮긴 아무것도 가져오지 않는 모듈이다
 * (camera가 같은 객체를 다시 내보낸다 — 60차)
 */
const SMALL = new Set(['camera', 'pointer', 'viewcube', 'theme', 'section', 'types', 'math', 'bounds', 'extent', 'viewkeys']);
/** 문서를 열 때 나눠 받는 앱 모듈(첫 화면 그래프에 없어야 한다 — release.ts는 큰 모형 놓기·문맥 잃음과 되찾음) */
const SPLIT_APP = [
  'src/app/measure.ts',
  'src/app/snap.ts',
  'src/app/release.ts',
  'src/app/sections.ts',
  'src/app/keypick.ts',
  'src/app/sun.ts',
  'src/app/picklist.ts',
  'src/app/annotations.ts',
  // 유입 ④-2: 공유용 HTML(공용 요소 원문 약 30 KB를 품음 — 단추를 누를 때 받는다)
  'src/app/sharehtml.ts',
];

/** 주석을 뺀 글(주석 속 예시를 가져오기로 세지 않게) */
const stripComments = (t: string): string => t.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:'"\\])\/\/.*$/gm, '$1');

/** 값으로 가져오는(또는 다시 내보내는) 정적 지정자들 — `import type`·`export type`은 뺀다 */
function staticSpecs(text: string): string[] {
  const t = stripComments(text);
  const out: string[] = [];
  for (const m of t.matchAll(/^\s*import\s+(type\s+)?(?:[\w*{}\s,$]+?\s+from\s+)?['"]([^'"]+)['"]/gm)) if (!m[1]) out.push(m[2]!);
  for (const m of t.matchAll(/^\s*export\s+(type\s+)?(?:\*(?:\s+as\s+\w+)?|\{[\w\s,$]*\})\s+from\s+['"]([^'"]+)['"]/gm)) if (!m[1]) out.push(m[2]!);
  return out;
}

/** 코어 입구를 받는 import() 수(타입 자리 typeof import(…)는 뺀다) */
const dynamicCore = (text: string): number => [...stripComments(text).matchAll(/(?<!typeof )import\(\s*'opencad-viewer3d(?:\/[\w-]+)?'\s*\)/g)].length;
/** 동적 import()의 지정자들(타입 자리는 뺀다) */
const dynamicSpecs = (text: string): string[] => [...stripComments(text).matchAll(/(?<!typeof )\bimport\(\s*['"]([^'"]+)['"]\s*\)/g)].map((m) => m[1]!);

type Reader = (path: string) => string | null;
const diskReader: Reader = (p) => (existsSync(p) && statSync(p).isFile() ? readFileSync(p, 'utf8') : null);

/** 지정자 → 따라갈 파일(코드가 아니면 null). coreName: 코어 모듈이면 그 이름(입구는 'index') */
function resolveSpec(from: string, spec: string, read: Reader): { file: string | null; coreName?: string } {
  if (spec === 'opencad-viewer3d') return { file: join(CORE, 'index.ts'), coreName: 'index' };
  const sub = /^opencad-viewer3d\/([\w-]+)$/.exec(spec);
  if (sub) return { file: join(CORE, `${sub[1]}.ts`), coreName: sub[1]! };
  if (!spec.startsWith('.')) return { file: null };
  const base = resolve(dirname(from), spec);
  const inCore = base.startsWith(CORE + '/');
  for (const cand of [base, `${base}.ts`, join(base, 'index.ts')]) {
    if (!/\.(ts|mjs|js)$/.test(cand) || read(cand) === null) continue;
    return inCore ? { file: cand, coreName: relative(CORE, cand).replace(/\.ts$/, '') } : { file: cand };
  }
  return { file: null };
}

/** 입구에서 정적 가져오기로 닿는 파일과 코어 모듈 */
function walk(entry: string, read: Reader = diskReader): { files: Set<string>; core: Set<string> } {
  const files = new Set<string>();
  const core = new Set<string>();
  const todo = [entry];
  while (todo.length) {
    const f = todo.pop()!;
    if (files.has(f)) continue;
    const text = read(f);
    if (text === null) continue;
    files.add(f);
    for (const spec of staticSpecs(text)) {
      const r = resolveSpec(f, spec, read);
      if (r.coreName) core.add(r.coreName);
      if (r.file && !files.has(r.file)) todo.push(r.file);
    }
  }
  return { files, core };
}

describe('코어 나눠 받기', () => {
  it('main.ts에서 닿는 값 가져오기는 작은 코어 모듈만, 코어 입구는 core.ts의 import()로만', () => {
    const { files, core } = walk(join(ROOT, 'src/app/main.ts'));
    const rel = [...files].map((f) => relative(ROOT, f));
    // 그래프가 실제로 앱을 따라갔는지
    expect(rel).toContain('src/app/app.ts');
    expect(rel).toContain('src/app/measurehints.ts');
    expect(rel).toContain('src/app/core.ts');
    // 측정 도구(줄자·각도기·추정·안내 두기)는 첫 화면 그래프 밖
    expect(rel.filter((f) => SPLIT_APP.includes(f))).toEqual([]);
    // 해석기 입구·워커는 첫 화면 그래프에 없다
    expect(rel.filter((f) => f === 'src/index.ts' || f.includes('/worker/'))).toEqual([]);
    expect([...core].filter((n) => !SMALL.has(n)).sort()).toEqual([]);
    // 227차: 코어 camera(와 그것이 끌어오는 math·bounds)는 첫 화면 그래프 밖(아래 장면 카메라 나눠 받기) — 첫 화면에 남는 작은 코어 모듈은 표준 뷰 이름·키 표(viewkeys)
    expect(core.has('viewkeys')).toBe(true);
    let dynamic = 0;
    const bad: string[] = [];
    for (const f of files) {
      if (f.startsWith(CORE)) continue;
      const n = dynamicCore(readFileSync(f, 'utf8'));
      if (!n) continue;
      if (f.endsWith('/src/app/core.ts')) dynamic += n;
      else bad.push(relative(ROOT, f));
    }
    expect(bad).toEqual([]);
    // 코어 입구와 뷰 큐브 모듈(54차 — 면 글 번역을 코어와 함께 받는다) 둘
    expect(dynamic).toBe(2);
    // 뷰 큐브 모듈은 첫 화면 그래프에 없다(코어 0.44.0부터 손가락 큐브로 커졌다 — 코어 조각과 함께 받는다)
    expect(core.has('viewcube')).toBe(false);
    // 코어 theme 모듈도 첫 화면 그래프에 없다(66차 — 코어 뷰어가 쓰는 대비 함수까지 첫 화면 조각에 들었다. 앱은 바탕 색 값만 둔다, linecontrast.ts)
    expect(core.has('theme')).toBe(false);
    // 코어 pointer 모듈도 첫 화면 그래프에 없다(103차 — 앱의 끌기 시작 거리 dragStartPx 하나로 그 모듈이 첫 화면 조각에 들어 코어의 거르기 몫까지 실렸다.
    // 앱은 코어 입구와 함께 받은 dragStartPx를 쓴다 — loadViewerCore)
    expect(core.has('pointer')).toBe(false);
    // 측정 도구 조각도 core.ts의 import() 하나로만 받는다
    const measureDyn: string[] = [];
    for (const f of files) if (!f.startsWith(CORE) && dynamicSpecs(readFileSync(f, 'utf8')).includes('./measure')) measureDyn.push(relative(ROOT, f));
    expect(measureDyn).toEqual(['src/app/core.ts']);
    // 큰 모형 놓기·문맥 복구 조각도 core.ts의 import() 하나로만
    const releaseDyn: string[] = [];
    for (const f of files) if (!f.startsWith(CORE) && dynamicSpecs(readFileSync(f, 'utf8')).includes('./release')) releaseDyn.push(relative(ROOT, f));
    expect(releaseDyn).toEqual(['src/app/core.ts']);
    // 파일 단면 계산(55차 — 구간 단면)도 코어와 함께 core.ts의 import() 하나로만
    const sectionsDyn: string[] = [];
    for (const f of files) if (!f.startsWith(CORE) && dynamicSpecs(readFileSync(f, 'utf8')).includes('./sections')) sectionsDyn.push(relative(ROOT, f));
    expect(sectionsDyn).toEqual(['src/app/core.ts']);
    // 키보드 고르기(56차 — 가상 커서·겹친 것 고르기 돌리기)와 해 조명·안개 계산(56차에 첫 화면에서 뺐다)도 코어와 함께 core.ts의 import() 하나로만
    // 57차: 겹친 것 고르기 목록과 글·치수 라벨(첫 화면에서 뺐다)도
    for (const spec of ['./keypick', './sun', './picklist', './annotations']) {
      const dyn: string[] = [];
      for (const f of files) if (!f.startsWith(CORE) && dynamicSpecs(readFileSync(f, 'utf8')).includes(spec)) dyn.push(relative(ROOT, f));
      expect(dyn, spec).toEqual(['src/app/core.ts']);
    }
  });

  it('훑기는 인라인 type만 쓴 가져오기와 다시 내보내기도 값 가져오기로 잡는다', () => {
    const files: Record<string, string> = {
      '/x/a.ts': "import { b } from './b';\nimport type { Viewer3d } from 'opencad-viewer3d';\n// import { Viewer3d } from 'opencad-viewer3d';\n",
      '/x/b.ts': "import {\n  type Pick3d,\n} from 'opencad-viewer3d';\nexport { c } from './c';\nexport const b = 1;\n",
      '/x/c.ts': "export * from 'opencad-viewer3d/renderer';\nexport type { X } from 'opencad-viewer3d/viewer';\nexport const c = 2;\n",
    };
    const { files: seen, core } = walk('/x/a.ts', (p) => files[p] ?? null);
    expect([...seen].sort()).toEqual(['/x/a.ts', '/x/b.ts', '/x/c.ts']);
    expect([...core].sort()).toEqual(['index', 'renderer']);
    expect(dynamicCore("type Core = typeof import('opencad-viewer3d');\nconst p = import('opencad-viewer3d');")).toBe(1);
    expect(dynamicSpecs("type M = typeof import('./measure');\nconst m = () => import('./measure');\n// import('./x')")).toEqual(['./measure']);
  });

  it('코어 입구를 한 번만 받고 같은 모듈을 준다', async () => {
    const { loadViewerCore } = await import('../../src/app/core');
    const a = loadViewerCore();
    expect(loadViewerCore()).toBe(a);
    const got = await a;
    // 60차: 입구 이름공간 대신 앱이 쓰는 것만 넘긴다(번들러가 입구의 다른 내보내기를 코어 조각에 남기지 않게).
    // 103차: 끌기 시작 거리(dragStartPx — 코어 뷰어가 쓰는 pointer 모듈의 같은 함수)도 — 첫 화면이 pointer 모듈을 바로 가져오지 않게
    expect(Object.keys(got)).toEqual(['Viewer3d', 'dragStartPx']);
    const m = await import('opencad-viewer3d');
    expect(got.Viewer3d).toBe(m.Viewer3d);
    expect(got.dragStartPx).toBe((await import('opencad-viewer3d/pointer')).dragStartPx);
    expect(['mouse', 'pen', 'touch', ''].map((t) => got.dragStartPx(t))).toEqual([4, 4, 10, 4]);
    // 앱이 바로 가져온 작은 모듈과 코어가 같은 객체를 쓴다(뷰 이름 번역이 코어 그림에도 닿게, 테마 색이 같게)
    const { VIEW_LABELS } = await import('opencad-viewer3d/camera');
    expect(m.VIEW_LABELS).toBe(VIEW_LABELS);
    expect((await import('opencad-viewer3d/viewkeys')).VIEW_LABELS).toBe(VIEW_LABELS);
    const { DARK_THEME } = await import('opencad-viewer3d/theme');
    expect(m.DARK_THEME).toBe(DARK_THEME);
    // 뷰 큐브 면 글은 코어와 함께 받은 객체를 번역층에 맡긴다(한국어면 그대로, 다시 맡겨도 원래 글을 지킨다)
    const { CUBE_FACES } = await import('opencad-viewer3d/viewcube');
    const { localizeCubeFaces } = await import('../../src/app/i18n');
    expect(CUBE_FACES.map((f) => f.label)).toEqual(['앞', '뒤', '오른쪽', '왼쪽', '위', '아래']);
    localizeCubeFaces(CUBE_FACES);
    expect(CUBE_FACES.map((f) => f.label)).toEqual(['앞', '뒤', '오른쪽', '왼쪽', '위', '아래']);
    // 첫 화면용으로 앱이 둔 단면 수 한도가 코어와 같다
    const { MAX_SECTION_PLANES } = await import('../../src/app/doc');
    expect(MAX_SECTION_PLANES).toBe(m.MAX_SECTION_PLANES);
    // 파일 단면 계산(sections.ts)은 코어를 받으면 함께 있다(55차)
    const { fileSections, pickListing, annotating } = await import('../../src/app/core');
    expect(typeof fileSections?.sectionPlanesFor).toBe('function');
    // 겹친 것 고르기 목록·글·치수 라벨도 함께 있다(57차)
    expect(typeof pickListing?.PickList).toBe('function');
    expect(typeof annotating?.AnnotationLabels).toBe('function');
    // 227차: 장면 카메라 조각(scenecam.ts — 장면 카메라·맞춰 보기·덧그림 층)도 함께 있다 — 문서를 연 뒤(뷰어가 있을 때) 부르는 자리마다 값이 있다
    const { sceneCamera } = await import('../../src/app/core');
    expect(typeof sceneCamera?.pagePlan).toBe('function');
    expect(sceneCamera?.Overlay).toBe((await import('../../src/app/overlay')).Overlay);
  });
});

describe('패널 탭 몸통 나눠 받기(226차 — 첫 화면 조각 줄이기, NC 210차 꼴)', () => {
  it('처음 탭(태그·재질) 밖 탭 몸통(구성·선택·정보)은 정보 탭 조각(infotab.ts)에만 있고 첫 화면에서는 panel.ts의 import() 한 곳으로만 받는다 — 첫 화면 그래프에 다시 들어오면 실패', async () => {
    const { files } = walk(join(ROOT, 'src/app/main.ts'));
    const rel = [...files].map((f) => relative(ROOT, f));
    expect(rel).toContain('src/app/panel.ts');
    // 47차 속성 사전 칸·52차 정보 탭·226차 구성·선택 탭 몸통은 첫 화면 그래프 밖
    expect(rel.filter((f) => f === 'src/app/infotab.ts' || f === 'src/app/attrview.ts')).toEqual([]);
    // 첫 화면 모듈 가운데 탭 몸통 조각을 받는 곳은 panel.ts 하나, 속성 사전 칸은 선택 탭 몸통(탭 몸통 조각 안)에서만 받는다
    const dyn = (spec: string): string[] =>
      [...files].filter((f) => !f.startsWith(CORE) && dynamicSpecs(readFileSync(f, 'utf8')).includes(spec)).map((f) => relative(ROOT, f));
    expect(dyn('./infotab')).toEqual(['src/app/panel.ts']);
    expect(dyn('./attrview')).toEqual([]);
    expect(dynamicSpecs(readFileSync(join(ROOT, 'src/app/infotab.ts'), 'utf8'))).toEqual(['./attrview']);
    // 옮긴 몸통 함수는 panel.ts에 정의가 없다(정의를 되살리면 첫 화면 조각에 다시 실린다 — 부르는 줄 `tabs.renderOutline(` 꼴은 정의가 아님)
    const panel = stripComments(readFileSync(join(ROOT, 'src/app/panel.ts'), 'utf8'));
    const BODIES = ['renderOutline', 'outlineRow', 'bindPick', 'pickBar', 'renderTree', 'searchBox', 'searchRow', 'nodeRow', 'renderDefinitions', 'renderEntity', 'renderInfo', 'treeBox', 'roveTree', 'foundText', 'countKind'];
    expect(BODIES.filter((n) => new RegExp(`^\\s*(?:private\\s+|export\\s+)?(?:function\\s+|const\\s+)?${n}\\s*[(<=]`, 'm').test(panel))).toEqual([]);
    // 탭 몸통 조각이 내보내는 것: 구성·선택·정보 탭 몸통(패널이 부르는 셋)과 구성 탭 줄의 태그 꺼짐(546차 — 줄이 이 조각에만 있어 첫 화면에 싣지 않는다), 561차 견줄 SKP 고르기(견주기 탭의 「다른 파일…」도 씀)
    expect(Object.keys(await import('../../src/app/infotab')).sort()).toEqual(['infoSections', 'pickSkp', 'renderEntity', 'renderOutline', 'rowTagOff']);
  });
});

describe('장면 카메라 나눠 받기(227차 — 첫 화면 조각 줄이기 둘째)', () => {
  /** pages.ts에서 장면 카메라 조각(scenecam.ts)으로 옮긴 카메라 갈래(코어 camera를 쓰는 함수와 그 갈래의 카메라 상태 함수) */
  const MOVED = [
    'cameraFromSkp',
    'rollFromUp',
    'twoPointCamera',
    'freshDocCamera',
    'isTwoPoint',
    'withFov',
    'sceneCoverageScale',
    'widenFov',
    'fitSceneCamera',
    'refitSceneCamera',
    'unwidenSceneCamera',
    'restoreSceneCamera',
    'baseFovOf',
    'minVisiblePx',
    'cameraShowsBox',
    'initialView',
    'initialCamera',
    'pagePlan',
    'easeInOut',
    'transitionProgress',
    'transitionCamera',
  ];
  const MOVED_CONST = ['MIN_FOV_DEG', 'MAX_FOV_DEG', 'TWO_POINT_MAX_PITCH_DEG', 'SCENE_REF_ASPECT', 'PORTRAIT_FULL_ASPECT', 'PORTRAIT_MAX_FOV_DEG'];

  it('코어 camera·math·bounds와 그것을 값으로 쓰는 앱 쪽(장면 카메라·맞춰 보기·덧그림 층)은 첫 화면 그래프 밖이고 장면 카메라 조각은 core.ts의 import() 한 곳으로만 받는다 — 첫 화면 그래프에 다시 들어오면 실패', async () => {
    const { files, core } = walk(join(ROOT, 'src/app/main.ts'));
    const rel = [...files].map((f) => relative(ROOT, f));
    // 읽기 함수(doc.ts가 문서를 만들 때 부름)와 필드 초기값의 sameSceneFit은 pages.ts에 남아 첫 화면에 있다
    expect(rel).toContain('src/app/pages.ts');
    expect(rel.filter((f) => ['src/app/scenecam.ts', 'src/app/view.ts', 'src/app/overlay.ts'].includes(f))).toEqual([]);
    // 코어 camera는 그래프에 있으면 코어 뷰어가 쓰는 궤도·이동·확대 함수까지 모듈 글이 통째로 첫 화면 조각에 실렸다(그것이 끌어오는 math·bounds·extent도)
    expect(['camera', 'math', 'bounds', 'extent'].filter((n) => core.has(n))).toEqual([]);
    const dyn = (spec: string): string[] =>
      [...files].filter((f) => !f.startsWith(CORE) && dynamicSpecs(readFileSync(f, 'utf8')).includes(spec)).map((f) => relative(ROOT, f));
    expect(dyn('./scenecam')).toEqual(['src/app/core.ts']);
    // 옮긴 것은 pages.ts에 정의가 없고, pages.ts는 코어를 값으로 가져오지 않는다(되살리면 코어 camera가 첫 화면 조각에 다시 실린다)
    const pages = stripComments(readFileSync(join(ROOT, 'src/app/pages.ts'), 'utf8'));
    expect([...MOVED, ...MOVED_CONST].filter((n) => new RegExp(`^\\s*export\\s+(?:function|const)\\s+${n}\\b`, 'm').test(pages))).toEqual([]);
    expect(staticSpecs(pages).filter((s) => s.startsWith('opencad-viewer3d'))).toEqual([]);
    // 장면 카메라 조각이 내보내는 것: 옮긴 것과, 맞춰 보기(view.ts)·덧그림 층(overlay.ts)을 같은 값으로
    const m: Record<string, unknown> = await import('../../src/app/scenecam');
    expect(MOVED.filter((n) => typeof m[n] !== 'function')).toEqual([]);
    expect(MOVED_CONST.filter((n) => typeof m[n] !== 'number')).toEqual([]);
    const view = await import('../../src/app/view');
    expect(m.cameraForBox).toBe(view.cameraForBox);
    expect(m.keepViewOnHeightChange).toBe(view.keepViewOnHeightChange);
    expect(m.Overlay).toBe((await import('../../src/app/overlay')).Overlay);
  });
});

describe('측정 도구 나눠 받기', () => {
  it('측정 도구 조각을 한 번만 받고, 앱이 쓰는 키 규칙은 첫 화면 모듈(measurehints)과 같은 것', async () => {
    const { loadMeasure } = await import('../../src/app/core');
    const a = loadMeasure();
    expect(loadMeasure()).toBe(a);
    const m = await a;
    expect(typeof m.MeasureTool).toBe('function');
    const hints = await import('../../src/app/measurehints');
    expect(m.guideKeyFor).toBe(hints.guideKeyFor);
    // 잠금·안내 두기 키 안내 글과 잠근 방향 이름은 도구를 켠 뒤에만 쓰므로 조각에 있다(15차 — 첫 화면에는 키 고르기만)
    expect(Object.keys(hints).sort()).toEqual(['guideKeyFor']);
    const snap = await import('../../src/app/snap');
    expect(m.lockName({ kind: 'perpendicular', label: snap.FACE_PERPENDICULAR_LABEL })).toBe('facePerpendicular');
  });

  it('onceImport: 받는 동안·받은 뒤는 같은 약속, 받지 못하면 다음 부름에서 다시 받는다', async () => {
    const { onceImport } = await import('../../src/app/core');
    let n = 0;
    let fail = true;
    const load = onceImport(async () => {
      n++;
      if (fail) throw new TypeError('Failed to fetch dynamically imported module: http://x/assets/measure-x.js');
      return 'ok';
    });
    const p1 = load();
    expect(load()).toBe(p1);
    await expect(p1).rejects.toThrow(/dynamically imported/);
    expect(n).toBe(1);
    fail = false;
    const p2 = load();
    expect(p2).not.toBe(p1);
    await expect(p2).resolves.toBe('ok');
    expect(load()).toBe(p2);
    expect(n).toBe(2);
  });

  it('FirstUse: 받는 동안 여러 번 눌러도 받기는 한 번, 마지막으로 바란 것을 켜고 다시 누르면 거둔다', async () => {
    const { FirstUse } = await import('../../src/app/core');
    let resolve!: () => void;
    const load = vi.fn(() => new Promise<void>((r) => (resolve = r)));
    const done = vi.fn();
    const f = new FirstUse<'tape' | 'protractor'>(load, done);
    expect(f.wanted).toBeNull();
    f.request(null);
    expect(load).not.toHaveBeenCalled();
    f.request('tape');
    f.request('protractor');
    f.request('tape');
    expect(load).toHaveBeenCalledTimes(1);
    expect(f.loading).toBe(true);
    expect(f.wanted).toBe('tape');
    resolve();
    await Promise.resolve();
    await Promise.resolve();
    expect(done).toHaveBeenCalledWith('tape', null);
    expect(f.loading).toBe(false);
    expect(f.wanted).toBeNull();
    // 받는 동안 같은 단추를 다시 눌러 거두면 받은 뒤 켜지 않는다
    f.request('tape');
    f.request(null);
    expect(f.wanted).toBeNull();
    resolve();
    await Promise.resolve();
    await Promise.resolve();
    expect(done).toHaveBeenLastCalledWith(null, null);
    expect(load).toHaveBeenCalledTimes(2);
  });

  it('FirstUse: 받지 못하면 바란 것과 오류를 넘기고, 다음 누르기에서 다시 받는다', async () => {
    const { FirstUse } = await import('../../src/app/core');
    const err = new TypeError('Importing a module script failed.');
    const load = vi.fn().mockRejectedValueOnce(err).mockResolvedValueOnce(undefined);
    const done = vi.fn();
    const f = new FirstUse<'tape'>(load, done);
    f.request('tape');
    // 369차(CI — 실시간 기다림): 5 ms마다 묻는다(간격을 주지 않으면 vitest 기본 50 ms — 조건이 서도 다음 물음까지 진짜 시계로 기다렸다). 마감(기본 1초) 그대로
    await vi.waitFor(() => expect(done).toHaveBeenCalledWith('tape', err), { interval: 5 });
    expect(f.loading).toBe(false);
    f.request('tape');
    await vi.waitFor(() => expect(done).toHaveBeenLastCalledWith('tape', null), { interval: 5 });
    expect(load).toHaveBeenCalledTimes(2);
  });

  it('조각 받기 실패를 알아보고 쉬운 안내를 준다(연결 끊김·새 판)', async () => {
    const { chunkFailText, isChunkLoadError } = await import('../../src/app/core');
    expect(isChunkLoadError(new TypeError('Failed to fetch dynamically imported module: https://x/assets/measure-a.js'))).toBe(true);
    expect(isChunkLoadError(new TypeError('error loading dynamically imported module: https://x/assets/measure-a.js'))).toBe(true);
    expect(isChunkLoadError(new TypeError('Importing a module script failed.'))).toBe(true);
    expect(isChunkLoadError(new Error('이 브라우저는 WebGL2를 지원하지 않아 3D 보기를 열 수 없습니다'))).toBe(false);
    expect(isChunkLoadError(null)).toBe(false);
    expect(chunkFailText('measure', false)).toMatch(/연결/);
    expect(chunkFailText('measure', true)).toMatch(/새로 고친/);
    expect(chunkFailText('viewer', false)).toMatch(/3D 보기/);
    expect(new Set([chunkFailText('measure', false), chunkFailText('measure', true), chunkFailText('viewer', false), chunkFailText('viewer', true)]).size).toBe(4);
  });
});
