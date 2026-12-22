// @vitest-environment jsdom
/**
 * 330차: 약어·전문 용어 풀이 감사(WCAG 3.1.4 약어 + 3.1.3 낯선 낱말 — 둘 다 AAA라 어김이 아닌 판단 거리, NC 316차와 같은 주제).
 * 인지 장애·3D 모형을 처음 보는 사람·외국어 사용자는 「dx」·「GUID」·「RGB」 같은 약어를 모르면 그 칸을 읽지 못한다.
 * (가) 앱 UI에 보이는 약어마다 풀이 자리(같은 칸 title·aria-label·둘레 글·도움말) — 화면 어디에도 풀이가 없던 셋만 고쳤다:
 *   G1 줄자 결과 축 성분 dx·dy·dz — 패널 아래 띠(넓은 화면·패널을 연 화면) 결과 줄의 title(글은 측정 도구 조각 axesNote — 첫 화면 JS를 늘리지 않게;
 *      측정 띠(좁은 화면·손가락)에도 달면 첫 화면 JS가 여유 21 B를 넘어 결정 거리였다 — 494차가 측정 띠 축 칸 묶음에도 같은 title로 고침:
 *      WCAG 2.2 Understanding 3.1.4 Situation A — 모든 나옴에 풀이 장치, 332차 덜기·첫 화면 허용으로 바이트 까닭은 풀림),
 *   G2 선택 탭 GUID·정의 GUID 칸 이름, G3 재질 색 값 RGB 칸 이름(정보 탭 조각 — 칸 이름 dt의 title)
 * (나) 전문 용어가 처음 나오는 자리의 풀이(표), (다) 사용자 문서 글(이름·태그·재질·GUID 값)은 셈 밖, (라) 새 원문 셋은 사전 넷에서 약어를 품고 풀이가 있다,
 * (마) 보이는 화면 그대로(title만 — 새 듣개 0). 셈 밖: 단위 기호·키 이름, 코어 안(3D 보기 안 글·뷰 큐브·코어 오류 글), site-kit 안.
 * 판정 표: .runtime/r330/abbr-table.md. 실제 앱(nontext326 꼴 — 가짜 WebGL2·그림 틀). 파일 끝에 시계·가짜를 되돌린다(공용 규칙 18·19번).
 */
import { readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { FakeGL, fake2d } from '../fakegl/fakegl';
import { catalogs } from '../../site/i18n.mjs';
import { skpToScene } from '../../src/index';
import { createDoc, type Selection, type SkpDoc } from '../../src/app/doc';
import type { MeasureToolResult } from '../../src/app/measure';
import { SAMPLE_NAME, sampleSkpBytes } from '../../src/app/sample';
import { SkpViewerApp } from '../../src/app/app';
import { installLocalization } from '../../src/app/i18n';

const ROOT = resolve(__dirname, '../..');
const read = (f: string): string => readFileSync(join(ROOT, f), 'utf8');
const HANGUL = /[가-힣]/;
const LANGS = ['en', 'ja', 'zh-CN', 'de'] as const;

/** 어긴 것 목록(시험이 어긴 것 전체를 메시지로 낸다) */
function checker(): { see(what: string, ok: boolean): void; bad: string[] } {
  const bad: string[] = [];
  return { bad, see: (what, ok) => void (ok || bad.push(what)) };
}

/** 고친 셋의 풀이 글(사전 열쇠 — 「약어: 풀이」) */
const AXES_NOTE = 'dx·dy·dz: 빨강·초록·파랑 축 방향 길이';
const GUID_NOTE = 'GUID: 개체마다 붙은 고유 번호(전역 고유 식별자)';
const RGB_NOTE = 'RGB: 빨강·초록·파랑 세 값(0~255)';

type Verdict = '같은 칸' | '둘레 글' | '고침' | '판단 거리' | '결정 거리' | '셈 밖';
/** (가) 약어 표: [약어, 파일, 화면에 나오는 원문 조각, 풀이 자리, 판정] */
const ABBR: [abbr: string, file: string, snippet: string, where: string, verdict: Verdict][] = [
  ['.skp', 'src/app/app.ts', "'SketchUp 파일 열기 (.skp)'", '같은 칸 title(SketchUp 파일)', '같은 칸'],
  ['SKP', 'site/metadata.json', '"OpenCAD 무료 SKP 뷰어 | SketchUp 파일 3D 보기"', '같은 쪽 제목(SketchUp 파일)', '같은 칸'],
  ['PNG', 'src/app/exporter.ts', "'PNG 저장'", '창 제목 「그림 저장」·도구 막대 풍선 글 「지금 화면을 그림으로 저장…」', '둘레 글'],
  ['PNG', 'src/app/exporter.ts', "'배경 투명(PNG)'", '창 제목 「그림 저장」', '둘레 글'],
  ['ZIP', 'src/index.ts', 'SketchUp 꾸러미(ZIP)가 깨졌습니다: ${found.error}', '같은 칸 괄호 앞(꾸러미)', '같은 칸'],
  ['ZIP64', 'src/zip.ts', "'ZIP64 꾸러미는 아직 읽지 못합니다'", '바깥 알림 「SketchUp 꾸러미(ZIP)가 깨졌습니다: {0}」', '둘레 글'],
  ['DEFLATE', 'src/inflate.ts', "'DEFLATE: 입력이 잘렸습니다'", '압축 방식 이름(진단) — 바깥 알림 「model.dat를 끝까지 풀지 못해 앞부분만 읽었습니다({0})」', '판단 거리'],
  ['TLV', 'src/tlv.ts', 'TLV 머리가 잘렸습니다', '형식 안 꼬리표 이름(진단) — 바깥 경고 「깨져 뒷부분을 읽지 못함」', '판단 거리'],
  ['VFF', 'src/index.ts', '2021 이후 꼴(VFF + ZIP)인데 판이', '꾸러미 꼴 이름(진단) — 같은 글 「2021~2027 형식으로 읽어 봅니다」', '판단 거리'],
  ['CVersionMap', 'src/mfcmodel.ts', 'CVersionMap이 너무 깁니다', '기록 이름(진단) — 바깥 알림 「읽지 못함」', '판단 거리'],
  ['CRelationship', 'src/mfcmodel.ts', "'아직 읽지 못하는 기록 CRelationship(정의 관계)'", '같은 칸 괄호(정의 관계)', '같은 칸'],
  ['GUID', 'src/app/entity.ts', "add('GUID', text(e.guid), undefined, true);", '없음 → 칸 이름 title(G2)', '고침'],
  ['GUID', 'src/app/entity.ts', "add('정의 GUID', text(e.definitionGuid), undefined, true)", '없음 → 칸 이름 title(G2)', '고침'],
  ['RGB', 'src/app/doc.ts', "{ label: '색', value: `RGB ${m.color", '칸 이름 「색」뿐 → 칸 이름 title(G3)', '고침'],
  ['rgb()', 'src/app/panel.ts', "'aria-label': rgbCss(t.color), title: '태그 색'", '풍선 글(설명) 「태그 색」·재질 색 칸 RGB 풀이(G3) — 패널은 첫 화면 JS', '판단 거리'],
  ['dx·dy·dz', 'src/app/doc.ts', 'return `dx ${f(m.dx)} · dy ${f(m.dy)} · dz ${f(m.dz)}`;', '없음 → 패널 아래 띠 결과 줄 title(G1 — 넓은 화면·패널을 연 화면)', '고침'],
  ['dx·dy·dz(측정 띠)', 'src/app/app.ts', "const sub = axes ? [h('span', { class: 'mb-sub', title: this.measureTool?.axesNote }, ...axes", '없음 → 측정 띠 축 칸 묶음 title(494차 — 패널 아래 띠 결과 줄 G1과 같은 풀이; 손가락 기기 풍선 글은 브라우저 몫)', '고침'],
  ['dx·dy·dz(기록 줄)', 'src/app/app.ts', "h('span', {}, measureLine(m, d.units, mm))", '같은 결과를 잰 결과 줄 title(G1) — 기록 줄 둘에는 없음(첫 화면 JS)', '판단 거리'],
  ['3D', 'src/app/app.ts', "'SketchUp 파일을 브라우저에서 3D로 보기'", '없음 — 일상어(3차원), 쓰는 원문 80개 넘게', '판단 거리'],
  ['2D', 'src/worker/textures.ts', "'2D 그리기 문맥이 없습니다'", '브라우저 그리기 기능 고장(진단)', '판단 거리'],
  ['JavaScript·WebGL2', 'index.html', 'JavaScript와 WebGL2를 지원하는 최신 브라우저가 필요합니다.', '둘레 글(최신 브라우저) — 기술 이름', '둘레 글'],
  ['MIT', 'src/app/app.ts', "'OpenCAD 오픈소스 프로젝트(MIT) · '", '둘레 글(오픈소스 프로젝트) — 허가 이름, 「MIT 허가」 풀이 없음', '판단 거리'],
  ['X·Y·Z(단면 축)', 'src/app/app.ts', "'aria-label': `${axis.toUpperCase()}축 단면`", '같은 칸 이름(축)·풍선 글(수직인 단면)', '같은 칸'],
  ['X-ray', 'src/app/app.ts', "['xray', 'X-ray', 'xray'],", '없음 — 풍선 글 「그리기: X-ray」(풀이는 새 원문 + 첫 화면 JS)', '결정 거리'],
  // 유입 ④-2: 정보 탭 「공유용 HTML로 저장」 — 같은 칸 풍선 글이 「브라우저에서 바로 보는 HTML 파일 하나」(웹 쪽 파일)로 풀고, 아래 안내 줄이 그 안에 파일이 든다고 말함
  ['HTML', 'src/app/infotab.ts', "'공유용 HTML로 저장'", '같은 칸 풍선 글(브라우저에서 바로 보는 HTML 파일 하나)·아래 안내 줄', '둘레 글'],
  // 559차: 정보 탭 「3D 파일 저장…」의 형식 이름과 목록 표의 「CSV 받기」
  ['STL·OBJ·GLB', 'src/app/infotab.ts', "title: 'STL·OBJ·GLB 파일이나 2D 윤곽(DXF)으로 저장합니다. ", '같은 칸 글(3D 파일 저장…) — 파일 형식 이름, 창에서는 형식마다 담기는 것을 옆에 적음', '둘레 글'],
  // 562차: 「3D 파일 저장」 창의 DXF 형식과 그 작은 글(풀이)
  ['DXF', 'src/app/infotab.ts', '2D 윤곽(DXF)으로 저장합니다. ', '앞말(2D 윤곽)이 풀이 — 파일 형식 이름', '둘레 글'],
  ['CNC', 'src/app/exportmesh.ts', "['dxf', 'DXF', '2D 윤곽(CNC·레이저)'],", '같은 칸의 2D 윤곽·레이저 — 이 형식을 쓰는 사람의 기계 이름', '둘레 글'],
  ['CSV', 'src/app/panel.ts', "title: '재질마다 앞면과 뒷면의 면 수와 넓이를 적은 표 파일입니다. ", '같은 칸 풍선 글(표 파일)', '같은 칸'],
  ['WebGL2(코어 글)', 'node_modules/opencad-viewer3d/src/viewer.ts', "'이 브라우저는 WebGL2를 지원하지 않아 3D 보기를 열 수 없습니다'", '코어 안', '셈 밖'],
];
/** (나) 전문 용어 표: [용어, 파일, 처음 나오는 자리 원문 조각, 풀이 자리, 판정] */
const TERMS: [term: string, file: string, snippet: string, where: string, verdict: Verdict][] = [
  ['시야각', 'src/app/app.ts', "title: '세로 시야각(도)'", '풍선 글은 방향·단위뿐 — 일상 한자말(보이는 범위의 각)', '판단 거리'],
  ['원근·평행 투영', 'src/app/app.ts', "tbtn('원근', 'persp', '원근 투영'", '풍선 글은 온 이름뿐(풀이는 새 원문 둘 + 첫 화면 JS)', '판단 거리'],
  ['돌리기(orbit)', 'src/app/app.ts', "'왼쪽 끌기 돌리기 · 오른쪽 끌기 옮기기", '쉬운 말 — 처음 화면 손 안내', '같은 칸'],
  ['단면', 'src/app/app.ts', '수직인 단면(+${axis.toUpperCase()} 쪽을 잘라 냄)', '같은 칸 풍선 글(잘라 냄)', '같은 칸'],
  ['그룹·컴포넌트(정의·인스턴스)', 'src/app/app.ts', '재질과 그룹·컴포넌트를 살펴보세요', 'SketchUp 용어 — 풀이 없음(새 원문 여럿)', '판단 거리'],
  ['태그', 'src/app/app.ts', '태그를 켜고 끄고', '둘레 글(하는 일 — 켜고 끄기)', '둘레 글'],
  ['장면', 'src/app/infotab.ts', "'누르면 그 장면으로 바꿉니다(카메라·숨긴 태그·숨긴 개체·단면·스타일·그림자·그리기 축 중 장면이 기억하는 것)", '같은 칸 풀이(장면이 기억하는 것)', '같은 칸'],
  ['스타일', 'src/app/app.ts', "'파일 스타일의 배경 색·하늘·지면으로 보기(끄면 앱 테마 배경)'", '둘레 글(배경 색·하늘·지면) — 스타일 자체 풀이 없음', '판단 거리'],
  ['안개', 'src/app/scenecam.ts', "{ label: '안개',", '없음 — 일상어, 같은 메뉴 다른 항목은 괄호 풀이(외곽선·뒤 모서리·주변 가림)', '판단 거리'],
  ['와이어프레임·숨은 선', 'src/app/app.ts', "['wireframe', '와이어프레임', 'wireframe'],", '풍선 글 「그리기: <이름>」뿐', '판단 거리'],
  ['등각', 'src/app/app.ts', "7 등각)'", '없음(표준 뷰 이름)', '판단 거리'],
  ['2점 투시', 'src/app/app.ts', "'2점 투시: 세로선을 곧게(수평으로 보고 렌즈를 위아래로 옮김)'", '같은 칸 풍선 글', '같은 칸'],
  ['주변 가림', 'src/app/scenecam.ts', "'주변 가림(구석·틈 어둡게)'", '같은 칸 괄호', '같은 칸'],
  ['뷰 큐브', 'node_modules/opencad-viewer3d/src/viewer.ts', "cube.title = '뷰 큐브: 면·모서리·구석을 누르면 그 방향으로 봅니다';", '코어 풍선 글(번역층이 옮김)', '같은 칸'],
];
/** 고친 자리(고친 뒤 소스 글 — 고치기 전에는 없다) */
const FIXES: [file: string, snippet: string][] = [
  ['src/app/measure.ts', `export const AXES_NOTE = '${AXES_NOTE}';`],
  ['src/app/measure.ts', 'readonly axesNote = AXES_NOTE;'],
  ['src/app/panel.ts', 'readonly measureTool?: { readonly axesNote: string } | null;'],
  ['src/app/panel.ts', "h('span', { class: 'dim', title: this.host.measureTool?.axesNote }, axes)"],
  ['src/app/infotab.ts', `GUID: '${GUID_NOTE}'`],
  ['src/app/infotab.ts', `RGB: '${RGB_NOTE}'`],
];

describe('330차 소스 글 — (가) 약어 표·(나) 용어 표가 소스에 있고, 고친 셋의 풀이가 사전 넷에 있다', () => {
  it('표의 원문 조각·고친 자리가 그 파일에 있고, 새 원문 셋은 「약어: 풀이」 꼴로 다섯 언어 모두 약어를 품는다', () => {
    const c = checker();
    for (const [what, file, snippet, , verdict] of [...ABBR, ...TERMS]) c.see(`표 ${what}(${verdict}) — ${file}에 ${snippet}`, read(file).includes(snippet));
    for (const [file, snippet] of FIXES) c.see(`고친 자리 없음 — ${file}: ${snippet}`, read(file).includes(snippet));
    const counts = (v: Verdict): number => [...ABBR, ...TERMS].filter((r) => r[4] === v).length;
    c.see(`표 셈: 약어 ${ABBR.length}·용어 ${TERMS.length}·고침 ${counts('고침')}·결정 거리 ${counts('결정 거리')}`, ABBR.length === 30 && TERMS.length === 14 && counts('고침') === 5 && counts('결정 거리') === 1); // 494차: 측정 띠 dx·dy·dz 결정 거리 → 고침
    for (const [abbr, note] of [['dx·dy·dz', AXES_NOTE], ['GUID', GUID_NOTE], ['RGB', RGB_NOTE]] as const) {
      c.see(`(라) 원문 꼴 ${note}`, note.startsWith(`${abbr}: `) && HANGUL.test(note));
      for (const lang of LANGS) {
        const v = (catalogs[lang] as Record<string, string>)[note];
        c.see(`(라) ${lang} ${note} → ${v}`, !!v && !HANGUL.test(v) && v.startsWith(abbr) && v.length > abbr.length + 8);
      }
    }
    expect(c.bad, `어긴 것 ${c.bad.length}`).toEqual([]);
  });
});

// ───────────────────────── 실제 앱 틀(nontext326 꼴) ─────────────────────────

const frames = new Map<number, FrameRequestCallback>();
let frameId = 0;
function frame(): void {
  const due = [...frames.values()];
  frames.clear();
  const t = performance.now();
  for (const cb of due) cb(t);
}
/** DOM이 매크로 작업 네 차례 잇달아 조용할 때까지, 마감 5초(공용 규칙 13번) */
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
      frame();
      quiet = changed ? 0 : quiet + 1;
    }
  } finally {
    watch.disconnect();
  }
}
async function until(ok: () => boolean, what: string): Promise<void> {
  await vi.waitFor(
    () => {
      frame();
      if (!ok()) throw new Error(what);
    },
    { timeout: 5_000, interval: 5 },
  );
}

interface Inner {
  doc: SkpDoc | null;
  viewer: { canvas: HTMLCanvasElement; dispose(): void } | null;
  measureTool: { active: boolean; dispose(): void } | null;
  panel: { el: HTMLElement; show(d: SkpDoc | null): void };
  els: { measureText: HTMLElement };
  ensureViewer(): Promise<boolean>;
  setDoc(d: SkpDoc): Promise<void>;
  setPanelOpen(on: boolean): void;
  toggleMeasure(on?: boolean): void;
  onMeasure(m: MeasureToolResult | null): void;
  select(sel: Selection | null): void;
  toggleMoreMenu(): void;
  closeMenu(): void;
  stopSlideshow(): void;
}

const SAMPLE = sampleSkpBytes(undefined, (s) => s);

/** 약어 꼴 낱말(두 글자 넘는 대문자·숫자+대문자·줄자 축 성분) — 단어 안 조각(OpenCAD·GitHub)은 빼고 */
const TOKEN = /(?<![A-Za-z0-9])(?:\d[A-Z]|[A-Z]{2,}\d*|d[xyz])(?![A-Za-z])/g;
/** 표에 있는 약어 꼴 낱말(KB·MB·GB는 단위 — 셈 밖) */
const KNOWN = new Set(['3D', '2D', 'DXF', 'GUID', 'RGB', 'dx', 'dy', 'dz', 'MIT', 'PNG', 'SKP', 'HTML', 'STL', 'OBJ', 'GLB', 'CSV', 'KB', 'MB', 'GB']);
/** 고친 셋: 약어 꼴 · 풀이 글 · 풀이가 닿는 칸 */
const FIXED = [
  { abbr: 'dx·dy·dz', re: /^d[xyz]$/, note: AXES_NOTE },
  { abbr: 'GUID', re: /^GUID$/, note: GUID_NOTE },
  { abbr: 'RGB', re: /^RGB$/, note: RGB_NOTE },
];
const ATTRS = ['title', 'aria-label', 'aria-description', 'alt', 'placeholder'];
/** 요소 자신의 글(곧은 글 마디 + 이름·풀이 속성) */
const ownText = (el: Element): string =>
  [...[...el.childNodes].filter((n) => n.nodeType === 3).map((n) => n.textContent ?? ''), ...ATTRS.map((a) => el.getAttribute(a) ?? '')].join(' ');
/** 풀이가 닿는가: 자신·조상의 title·aria-description, 정보 줄이면 그 줄 칸 이름(dt)의 title */
function reach(el: Element, note: string): string | null {
  for (let x: Element | null = el; x && x !== document.body; x = x.parentElement)
    if (x.getAttribute('title') === note || x.getAttribute('aria-description') === note) return x === el ? '같은 칸' : `조상 ${x.localName}.${x.getAttribute('class') ?? ''}`;
  if (el.closest('.prop-row')?.querySelector(':scope > .k')?.getAttribute('title') === note) return '같은 줄 칸 이름';
  return null;
}

const undo: (() => void)[] = [];
const uncaught: unknown[] = [];
const onError = (e: Event): void => void uncaught.push((e as ErrorEvent).error ?? (e as PromiseRejectionEvent).reason ?? e);
const spies: { mock: { results: { type: string; value: unknown }[] }; mockRestore(): void }[] = [];
let a: Inner;
let dispose: (() => void) | undefined;

beforeAll(async () => {
  // 공용 규칙 18번: 이 파일이 건 시계를 끝에 모두 끈다(19번 공용 설정과 함께)
  for (const host of new Set<object>([globalThis, window])) spies.push(vi.spyOn(host as typeof globalThis, 'setTimeout'), vi.spyOn(host as typeof globalThis, 'setInterval'));
  // 앱이 기다리지 않고 받는 조각을 미리 받아 둔다(ci-guard 5 — nontext326과 같은 모듈, 맨 위 곁효과 없음)
  await (await import('../../src/app/panel')).loadPanelTabs();
  for (const m of [import('../../src/app/measure'), import('../../src/app/dimmarks'), import('../../src/app/release'), import('../../src/app/attrview'), import('../../src/app/picklist'), import('../../src/app/scenecam')]) await m;
  vi.stubGlobal(
    'ResizeObserver',
    class {
      observe(): void {}
      unobserve(): void {}
      disconnect(): void {}
    },
  );
  // 넓은 마우스 화면(어느 질의도 맞지 않음 — 측정 결과 축 성분은 패널 아래 띠, 측정 띠는 DOM에만)
  vi.stubGlobal('matchMedia', (media: string) => ({
    media,
    matches: false,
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
  if (typeof Element.prototype.scrollIntoView !== 'function') {
    Element.prototype.scrollIntoView = () => {};
    undo.push(() => Reflect.deleteProperty(Element.prototype, 'scrollIntoView'));
  }
  const u = URL as unknown as Record<string, unknown>;
  const urls = [u.revokeObjectURL];
  u.revokeObjectURL = (): void => undefined;
  undo.push(() => ([u.revokeObjectURL] = urls));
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
  dispose = await installLocalization(root);
  await settle();
});
afterAll(() => {
  a?.stopSlideshow();
  a?.measureTool?.dispose();
  a?.viewer?.dispose();
  dispose?.();
  document.body.innerHTML = '';
  history.replaceState(null, '', '/');
  for (const f of undo.splice(0).reverse()) f();
  // 공용 규칙 19번: matchMedia·그림 틀·ResizeObserver 가짜를 되돌린다
  vi.unstubAllGlobals();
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

describe('330차 실제 앱 — 약어 꼴 낱말은 모두 표에 있고, 고친 셋(dx·dy·dz·GUID·RGB)은 칸마다 풀이 글이 닿는다', () => {
  it('첫 화면 · 줄자 결과(패널 아래 띠·측정 띠) · 선택 탭(컴포넌트 GUID·재질 RGB) · 정보 탭 · 보기 설정 메뉴', async () => {
    const c = checker();
    const errs = uncaught.length;
    const tally: string[] = [];
    /** 상태 하나: 약어 꼴 낱말을 모으고(사용자 문서 글·코어 안은 셈 밖), 고친 셋은 풀이가 닿는지 */
    const take = (state: string): Map<string, number> => {
      const hits = new Map<string, number>();
      for (const el of document.body.querySelectorAll('*')) {
        if (el.closest('.v3d, [translate="no"], svg, script, style')) continue;
        for (const m of ownText(el).matchAll(TOKEN)) {
          const t = m[0];
          c.see(`${state}: 표 밖 약어 「${t}」 — ${el.localName}.${el.getAttribute('class') ?? ''} 「${ownText(el).trim().slice(0, 40)}」`, KNOWN.has(t));
          const f = FIXED.find((x) => x.re.test(t));
          if (!f) continue;
          // 기록 줄(패널 「최근 측정」)의 dx·dy·dz는 패널 아래 띠 결과 줄 title이 풀이 자리(첫 화면 JS — 판단 거리).
          // 측정 띠(좁은 화면·손가락)는 494차부터 축 칸 묶음 title로 닿아야 한다(전에는 결정 거리로 뺌)
          const dxElse = f.abbr === 'dx·dy·dz' && el.closest('.ml-line') ? '기록 줄(판단 거리)' : null;
          const way = reach(el, f.note) ?? dxElse;
          hits.set(`${t} ${way ?? '풀이 없음'}`, (hits.get(`${t} ${way ?? '풀이 없음'}`) ?? 0) + 1);
          c.see(`${state}: ${f.abbr} 풀이가 닿지 않음 — ${el.localName}.${el.getAttribute('class') ?? ''} 「${(el.textContent ?? '').trim().slice(0, 40)}」`, !!way);
        }
      }
      tally.push(`${state} ${[...hits].map(([k, n]) => `${k} ${n}`).join('·') || '고친 셋 0'}`);
      return hits;
    };
    const count = (hits: Map<string, number>, re: RegExp): number => [...hits].filter(([k]) => re.test(k)).reduce((s, [, n]) => s + n, 0);

    // 1. 첫 화면(문서 없음)
    take('첫 화면');

    // 2. 문서 + 줄자 결과 — 패널을 열면 넓은 화면 결과 줄은 패널 아래 띠, 측정 띠는 좁은 화면 몫(DOM에는 있음)
    expect(await a.ensureViewer()).toBe(true);
    await until(() => !!a.measureTool, '측정 도구를 만드는 중');
    const d = createDoc(SAMPLE_NAME, SAMPLE.length, { scene: skpToScene(SAMPLE, { name: SAMPLE_NAME, outline: true }), ms: 12 });
    // 예제 모형은 GUID를 쓰지 않는다 — 컴포넌트 하나에 GUID·정의 GUID(사용자 문서 글 자리, 값은 셈 밖)
    const t = d.tree!;
    const info = d.treeInfo!;
    const node = [...t.kind.keys()].find((n) => t.kind[n] !== 0 && t.definition[n]! >= 0)!;
    c.see(`시험 틀: 컴포넌트 노드 ${node}·GUID 칸 ${info.guid.length}`, node !== undefined && info.guid.length > node);
    info.guid[node] = '0a1b2c3d-4e5f-4a6b-8c7d-9e0f1a2b3c4d';
    info.definitionGuid[t.definition[node]!] = '5f4e3d2c-1b0a-4f9e-8d7c-6b5a4f3e2d1c';
    await a.setDoc(d);
    a.setPanelOpen(true);
    a.toggleMeasure(true);
    await until(() => !!a.measureTool?.active, '줄자 켜기');
    a.onMeasure({ kind: 'tape', a: [0, 0, 0], b: [300, 400, 1200], distance: 1300, dx: 300, dy: 400, dz: 1200 });
    await settle();
    const measuring = take('줄자 결과');
    const sub = a.els.measureText.querySelector('.mb-sub');
    const dim = document.querySelector('.pfoot span.dim');
    c.see(`시험 틀: 측정 띠 축 칸 ${sub?.querySelectorAll('.mb-axis').length}(셋)`, sub?.querySelectorAll('.mb-axis').length === 3);
    c.see(`(494차) 측정 띠 축 칸 묶음 title 「${sub?.getAttribute('title')}」(패널 아래 띠와 같은 풀이여야)`, sub?.getAttribute('title') === AXES_NOTE);
    c.see(`(G1) 패널 아래 띠 축 줄 title 「${dim?.getAttribute('title')}」·글 「${dim?.textContent}」`, dim?.getAttribute('title') === AXES_NOTE && /^dx .+ · dy .+ · dz /.test(dim?.textContent ?? ''));
    c.see(`시험 틀: 줄자 결과 dx·dy·dz 셈 ${count(measuring, /^d[xyz] /)}(여섯 넘게 — 측정 띠 셋·패널 결과 줄·기록 줄)`, count(measuring, /^d[xyz] /) >= 6);

    // 3. 선택 탭 — 컴포넌트(GUID·정의 GUID 칸 이름)
    a.toggleMeasure(false);
    await settle();
    a.select({ kind: 'node', index: node });
    d.panelTab = 'entity';
    a.panel.show(d);
    await settle();
    const comp = take('선택 탭 — 컴포넌트');
    const guidKeys = [...a.panel.el.querySelectorAll('.prop-row > .k')].filter((k) => /GUID/.test(k.textContent ?? ''));
    c.see(`(G2) GUID 칸 이름 ${guidKeys.length}(둘 — GUID·정의 GUID) title ${guidKeys.map((k) => k.getAttribute('title')).join(' / ')}`, guidKeys.length === 2 && guidKeys.every((k) => k.getAttribute('title') === GUID_NOTE));
    c.see(`시험 틀: 컴포넌트 GUID 셈 ${count(comp, /^GUID /)}`, count(comp, /^GUID /) >= 2);

    // 4. 선택 탭 — 재질(색 값 RGB)
    a.select({ kind: 'material', name: d.materials[0]!.name });
    d.panelTab = 'entity';
    a.panel.show(d);
    await settle();
    const mat = take('선택 탭 — 재질');
    const rgbRow = [...a.panel.el.querySelectorAll('.prop-row')].find((r) => /^RGB /.test(r.querySelector('.v')?.textContent ?? ''));
    c.see(`(G3) 재질 색 칸 이름 「${rgbRow?.querySelector('.k')?.textContent}」 title 「${rgbRow?.querySelector('.k')?.getAttribute('title')}」`, rgbRow?.querySelector('.k')?.getAttribute('title') === RGB_NOTE);
    c.see(`시험 틀: 재질 RGB 셈 ${count(mat, /^RGB /)}`, count(mat, /^RGB /) >= 1);

    // 5. 정보 탭(모형 정보·통계·조작 도움말)
    d.panelTab = 'info';
    a.panel.show(d);
    await settle();
    take('정보 탭');

    // 6. 보기 설정 메뉴(설정 창 몫 — 외곽선·안개·2점 투시·시야각…)
    a.toggleMoreMenu();
    await settle();
    const items = document.querySelectorAll('.menu [role^=menuitem]').length;
    take('보기 설정 메뉴');
    c.see(`시험 틀: 보기 설정 메뉴 항목 ${items}(열 넘게)`, items > 10);
    a.closeMenu();
    await settle();

    expect(c.bad, `어긴 것 ${c.bad.length} · 셈 ${tally.join(' / ')}`).toEqual([]);
    expect(uncaught.slice(errs), '잡히지 않은 예외 없음').toEqual([]);
  });
});
