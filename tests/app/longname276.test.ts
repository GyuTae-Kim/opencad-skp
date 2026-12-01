// @vitest-environment jsdom
/**
 * 276차: 파일에서 온 아주 긴 이름 넘침 견딤 감사. SKP 파일에서 온 이름(파일 이름·그룹·컴포넌트·정의·재질·장면·태그·태그 폴더·단면 이름, 속성 사전 이름·열쇠·값,
 * 경고 속 꾸러미 항목 이름, 최근 문서 이름)은 띄어쓰기 없이 아주 길 수 있다(컴포넌트 이름 200자 `Component#1234_ASSEMBLY_…`, 한·중·일 이름 300자, 경로 꼴, 결합 문자).
 * 기준: (가) 320 px 폭에서도 이름 칸이 창·패널보다 넓어져 가로로 밀리거나 버튼·칩이 밖으로 밀리지 않는다(WCAG 1.4.10 — flex·grid 항목의 min-width: auto는
 *     끊을 곳 없는 이름 통째의 min-content라, 줄바꿈 칸은 overflow-wrap: anywhere(min-content를 줄임) 또는 min-width: 0, 말줄임 칸은 그 칸이 블록 칸이고 넘침 숨김·말줄임·줄바꿈 금지),
 * (나) 말줄임으로 잘리는 이름은 전체를 볼 길(풀이 title·자세히·고르기)이 있다, (다) 줄 높이 고정 가상 목록 — SKP 구성 나무는 가상 목록이 아니다(줄 수 한도·「더 보기」),
 * (라) 이름이 들어가는 틀(「"{0}" 파일을 열지 못했습니다」·「{0} 여는 중…」·이름 뒤 칩·종류 칸·인쇄 날짜)의 뒤 글이 아주 긴 이름에서도 보인다.
 * 276차 고침(어긴 칸 10 → 0, 새 원문 0): 여는 중 덮개 제목(이름 묶음만 한 줄 말줄임, 「여는 중…」은 다음 줄로라도)·고른 것 카드·단면 줄 끝 태그·정의 표 이름·경고 줄·
 * 속성 사전 이름·열쇠·겹친 것 목록 이름·인쇄 쪽 머리는 줄바꿈(anywhere), 장면 카드 이름은 span.scene-name으로 떼어 말줄임(뒤 「활성」 칩이 카드 밖으로 밀렸다).
 * jsdom은 배치를 재지 않으므로 (1) styles.css 규칙 글(선언 덮기·상속 — 241차 읽개 꼴)로 칸마다 판정하고, (2) 실제 앱(SkpViewerApp + 번역층 — uilang214 꼴, 해석 워커·뷰어 없이
 * 예제 문서의 이름 칸에 긴 이름을 넣어 연 것)에서 그 칸이 그 선택자에 맞는 요소이고, 전체 이름 길과 뒤 글이 DOM에 있는지 본다.
 */
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import type { Pick3d, PickGroupKey } from 'opencad-viewer3d';
import type { Scene3d } from 'opencad-viewer3d/types';
import { skpToScene } from '../../src/index';
import { createDoc, pickDeepest, type SkpDoc } from '../../src/app/doc';
import { SAMPLE_NAME, sampleSkpBytes } from '../../src/app/sample';
import { installLocalization } from '../../src/app/i18n';
import { SkpViewerApp } from '../../src/app/app';
import { fileText, mix, type FileText, type Mixed } from '../../src/app/filetext';
import { PickList, type PickListViewer } from '../../src/app/picklist';
import type { Panel } from '../../src/app/panel';
import type { RecentEntry } from '../../src/app/recent';
import { childrenOf } from '../../src/app/tree';
import { rowDoc } from './rowdoc';

// ───────────────────────── 아주 긴 이름(빈칸 없음) ─────────────────────────

/** 컴포넌트 꼴 200자 */
const ASM = `Component#1234_ASSEMBLY_${'0123456789ABCDEF'.repeat(12)}`.slice(0, 200);
/** 한·중·일 300자 */
const CJK = '부품名前コンポーネント組立'.repeat(25).slice(0, 300);
/** 경로 꼴(그림·꾸러미 항목) */
const PATH = `C:\\Users\\${'very_long_folder_'.repeat(8)}\\textures\\${'very_long'.repeat(12)}.jpg`;
/** 결합 문자(e + 양음 부호) 120쌍 */
const COMB = `e${String.fromCharCode(0x301)}`.repeat(120);
const FILE = `${ASM}.skp`;

// ───────────────────────── (1) styles.css 규칙(241차 읽개 꼴 — 주석 뺌, @media 조건 쌓음) ─────────────────────────

interface Rule {
  sels: string[];
  body: string;
  media: string[];
}
function readRules(src: string, media: string[] = [], out: Rule[] = []): Rule[] {
  for (let i = 0; ; ) {
    const open = src.indexOf('{', i);
    if (open < 0) return out;
    let depth = 1;
    let j = open + 1;
    for (; j < src.length && depth; j++) depth += src[j] === '{' ? 1 : src[j] === '}' ? -1 : 0;
    const head = src.slice(i, open).trim();
    const inner = src.slice(open + 1, j - 1);
    if (head.startsWith('@media')) readRules(inner, [...media, head.slice(6).trim()], out);
    else if (!head.startsWith('@')) out.push({ sels: head.split(',').map((s) => s.trim()), body: inner, media });
    i = j;
  }
}
const CSS = readFileSync(resolve(__dirname, '../../src/app/styles.css'), 'utf8');
const RULES = readRules(CSS.replace(/\/\*[\s\S]*?\*\//g, ''));

interface Form {
  name: string;
  w: number;
  h: number;
  coarse: boolean;
  print: boolean;
}
const PHONE: Form = { name: '휴대폰 320px(손가락)', w: 320, h: 640, coarse: true, print: false };
const PHONE390: Form = { name: '휴대폰 390px(손가락)', w: 390, h: 844, coarse: true, print: false };
const WIDE: Form = { name: '넓은 화면(마우스 1280px)', w: 1280, h: 800, coarse: false, print: false };
const PRINT: Form = { name: '인쇄 쪽', w: 700, h: 1000, coarse: false, print: true };
function feature(f: string, m: Form): boolean {
  const t = f.trim();
  if (t === 'print') return m.print;
  if (t === 'screen' || t === 'all') return t === 'all' || !m.print;
  const q = t.match(/^\(\s*([\w-]+)\s*:\s*([^)]*?)\s*\)$/);
  if (!q) return false;
  const [, k, v] = q as unknown as [string, string, string];
  if (k === 'pointer') return v === (m.coarse ? 'coarse' : 'fine');
  if (k === 'max-width') return m.w <= parseFloat(v);
  if (k === 'min-width') return m.w >= parseFloat(v);
  if (k === 'max-height') return m.h <= parseFloat(v);
  if (k === 'min-height') return m.h >= parseFloat(v);
  return false;
}
const mediaMatch = (q: string, m: Form): boolean => q.split(',').some((part) => part.split(/\s+and\s+/).every((f) => feature(f, m)));
function declsOf(body: string, out = new Map<string, string>()): Map<string, string> {
  for (const d of body.split(';')) {
    const c = d.indexOf(':');
    if (c > 0) out.set(d.slice(0, c).trim(), d.slice(c + 1).trim());
  }
  return out;
}
/** 선택자들(앞이 낮음)이 그 꼴에서 받는 선언 — 맞는 규칙을 선택자 차례·원문 차례로 덮음 */
function decls(m: Form, sels: readonly string[]): Map<string, string> {
  const out = new Map<string, string>();
  for (const sel of sels) for (const r of RULES) if (r.sels.includes(sel) && r.media.every((q) => mediaMatch(q, m))) declsOf(r.body, out);
  return out;
}
/** 상속되는 속성(조상 규칙에서 받는 것) */
const INHERITED = ['white-space', 'overflow-wrap', 'word-wrap', 'word-break'];

/** 이름 칸: clip = 한 줄 말줄임, wrap = 줄바꿈 */
interface NameCell {
  id: string;
  what: string;
  /** 칸 규칙 선택자(앞이 낮음 — 뒤가 덮음). 칸에 제 규칙이 없으면 빈 목록 */
  sel: readonly string[];
  /** 상속 속성을 받는 조상 규칙(먼 것부터) */
  up?: readonly string[];
  /** 부모 규칙(display — flex·grid면 min-width: auto 판정) */
  parent?: readonly string[];
  /** 표 칸 안(자동 배치 — 칸 min-content가 표 폭을 정한다) */
  table?: true;
  /** 칸이 블록 칸(figcaption·div 등 — display 선언 없이도 말줄임이 듣는다) */
  block?: true;
  /** 이름 뒤에 앱 글·칩·종류 칸이 같은 부모 안에 이어진다(라) */
  tail?: true;
  way: 'clip' | 'wrap';
  /** 판정할 꼴(기본 넓은 화면·휴대폰 320px) */
  forms?: readonly Form[];
}

/** 이름 칸 28(N15 무늬 견본은 보이는 글이 없어 풀이 title만 — 아래 DOM 시험). 번호는 .runtime/r276/progress.md 표 A */
const CELLS: readonly NameCell[] = [
  { id: 'N1', what: '제목 막대 문서 이름', sel: ['.docname'], parent: ['.titlebar'], way: 'clip' },
  { id: 'N2', what: '여는 중 덮개 제목의 파일 이름(뒤 「여는 중…」)', sel: [".busy-title > [translate='no']"], parent: ['.busy-title'], tail: true, way: 'clip' },
  { id: 'N3', what: '알림 제목·글의 파일 이름(틀 꼬리)', sel: ['.notice-text'], parent: ['.notice'], tail: true, way: 'wrap' },
  { id: 'N4', what: '상태 막대 고른 것', sel: ['.st-sel'], up: ['.statusbar'], parent: ['.statusbar'], way: 'clip' },
  { id: 'N5', what: '패널 아래 띠 고른 것', sel: ['.pfoot'], parent: ['.panel'], way: 'wrap' },
  // 200차가 폭 360px 아래만 anywhere(.measure-bar .mb-text) — 360~759px 휴대폰·손가락 태블릿 카드는 없었다
  { id: 'N6', what: '고른 것 카드 이름·정의·태그', sel: ['.mb-text', '.measure-bar .mb-text'], parent: ['.measure-bar', '.measure-bar:not([hidden])'], way: 'wrap' },
  { id: 'N7', what: '장면 탭', sel: ['.scene-tab'], parent: ['.scene-list'], way: 'clip' },
  { id: 'N8', what: '장면 카드 이름(뒤 「활성」 칩)', sel: ['.scene-name'], up: ['.scene-cap'], parent: ['.scene-cap'], tail: true, way: 'clip' },
  { id: 'N9', what: '장면 그림 이름', sel: ['.scene-card figcaption'], parent: ['.scene-card'], block: true, way: 'clip' },
  { id: 'N10', what: '태그 이름', sel: ['.prow .name'], parent: ['.prow'], tail: true, way: 'clip' },
  { id: 'N11', what: '태그 폴더 이름', sel: ['.prow .name', '.prow.folder .name'], parent: ['.prow'], tail: true, way: 'clip' },
  { id: 'N12', what: '단면 이름', sel: ['.prow .name', '.swatch.sec + .name'], parent: ['.prow'], tail: true, way: 'wrap' },
  { id: 'N13', what: '단면 줄 끝 태그 이름', sel: ['.prow .count', ".prow .count[translate='no']"], parent: ['.prow'], way: 'wrap' },
  { id: 'N14', what: '재질 이름', sel: ['.prow .name'], parent: ['.prow'], tail: true, way: 'clip' },
  { id: 'N16', what: '윗단계 줄 이름(정의·태그)', sel: ['.prow .name'], parent: ['.prow'], tail: true, way: 'clip' },
  { id: 'N17', what: '구성 나무 줄 이름(정의·태그)', sel: ['.prow .name'], parent: ['.prow', '.prow.trow'], tail: true, way: 'clip' },
  { id: 'N18', what: '찾은 줄 경로', sel: ['.search-row .name .path'], up: ['.prow .name'], parent: ['.prow .name'], way: 'clip' },
  { id: 'N19', what: '정의 표 정의 이름', sel: ['.def-cell', 'button.def-cell'], table: true, way: 'wrap' },
  { id: 'N20', what: '고른 것 탭 값(이름·정의·태그·재질·경로)', sel: ['.prop-row .v'], parent: ['.prop-row'], way: 'wrap' },
  { id: 'N21', what: '정보 탭 값(파일·모형 이름·설명·장소)', sel: ['.prop-row .v'], parent: ['.prop-row'], way: 'wrap' },
  { id: 'N22', what: '경고 줄 꾸러미 항목 이름', sel: ['.warns li'], up: ['.warns'], way: 'wrap' },
  { id: 'N23', what: '속성 사전 이름(뒤 칩·개수)', sel: [], up: ['.attr-dict > summary'], parent: ['.attr-dict > summary'], tail: true, way: 'wrap' },
  { id: 'N24', what: '속성 사전 열쇠', sel: ['.prop-row .k', '.attr-dict .k'], parent: ['.prop-row'], way: 'wrap' },
  { id: 'N25', what: '속성 사전 값', sel: ['.prop-row .v'], parent: ['.prop-row'], way: 'wrap' },
  { id: 'N26', what: '전체 값 칸', sel: ['.attr-full'], block: true, way: 'wrap' },
  { id: 'N27', what: '겹친 것 목록 이름(뒤 종류 칸)', sel: ['.menu-item .menu-label'], parent: ['.menu-item'], tail: true, way: 'wrap' },
  { id: 'N28', what: '최근 문서 이름', sel: ['.recent-name'], parent: ['.recent-open'], way: 'wrap' },
  { id: 'N29', what: '인쇄 쪽 머리 이름(뒤 「 · 날짜」)', sel: ['.print-cap'], block: true, tail: true, way: 'wrap', forms: [PRINT] },
];

const FLEXY = /^(inline-)?(flex|grid)$/;
/** 그 꼴에서 칸이 어기는 까닭(없으면 빈 목록). 숨은 꼴(display: none)은 건너뜀 */
function cellFaults(c: NameCell, m: Form): string[] {
  const d = new Map<string, string>();
  for (const sel of c.up ?? []) for (const [k, v] of decls(m, [sel])) if (INHERITED.includes(k)) d.set(k, v);
  for (const [k, v] of decls(m, c.sel)) d.set(k, v);
  if (d.get('display') === 'none') return [];
  const p = c.parent ? decls(m, c.parent) : new Map<string, string>();
  // 부모가 flex·grid면 칸은 블록화된 항목. min-width: auto가 폭을 막는 것은 가로 주축 flex(세로 flex에서 폭은 교차 축 — 늘임)와 grid
  const inFlex = FLEXY.test(p.get('display') ?? '');
  const column = /column/.test(`${p.get('flex-direction') ?? ''} ${p.get('flex-flow') ?? ''}`);
  const sized = inFlex && !(/flex$/.test(p.get('display') ?? '') && column);
  const ws = d.get('white-space') ?? 'normal';
  const wrapWord = d.get('overflow-wrap') ?? d.get('word-wrap') ?? 'normal';
  const out: string[] = [];
  if (c.way === 'clip') {
    if (!/^(hidden|clip)$/.test(d.get('overflow') ?? d.get('overflow-x') ?? '')) out.push('넘침 숨김 없음');
    if (d.get('text-overflow') !== 'ellipsis') out.push('말줄임 없음');
    if (ws !== 'nowrap') out.push('줄바꿈 금지 없음');
    // 말줄임은 블록 칸의 글에만 듣는다: 칸이 flex·grid면 글 마디가 익명 항목이 되어 듣지 않고, inline 칸(span)은 flex 항목이거나 inline-block·block이어야
    const disp = d.get('display');
    if (disp && FLEXY.test(disp)) out.push(`칸이 ${disp}(글 마디는 익명 항목 — 말줄임이 듣지 않음)`);
    else if (!disp && !inFlex && !c.block) out.push('inline 칸(말줄임이 듣지 않음)');
    // flex 항목: min-width: 0(또는 줄지 않는 칸이면 px 최대 폭)
    if (sized && d.get('min-width') !== '0' && !/^\d+(\.\d+)?px$/.test(d.get('max-width') ?? '')) out.push('flex 항목 min-width: auto');
    // 뒤 글: 부모가 flex가 아니면 부모가 줄을 바꿀 수 있어야 뒤 글이 다음 줄로
    if (c.tail && !inFlex && (p.get('white-space') ?? 'normal') === 'nowrap') out.push('부모 줄바꿈 금지(뒤 글이 잘림)');
  } else {
    if (/^(nowrap|pre)$/.test(ws)) out.push(`줄바꿈 금지(${ws})`);
    const anywhere = wrapWord === 'anywhere' || d.get('word-break') === 'break-all';
    if (!anywhere && wrapWord !== 'break-word' && d.get('word-break') !== 'break-word') out.push('긴 낱말 줄바꿈 없음(overflow-wrap)');
    // 표 자동 배치·flex·grid 항목은 min-content가 폭을 정한다 — anywhere(min-content를 줄임) 또는 min-width: 0
    if (c.table && !anywhere) out.push('표 칸 min-content(anywhere 아님)');
    if (sized && !anywhere && d.get('min-width') !== '0') out.push('flex 항목 min-width: auto');
    const flex = (d.get('flex') ?? '').split(/\s+/);
    if (sized && (flex[0] === 'none' || d.get('flex-shrink') === '0' || (flex.length >= 2 && flex[1] === '0' && !/px$/.test(flex[2] ?? ''))))
      out.push(`flex 항목이 줄지 않음(flex: ${d.get('flex') ?? ''})`);
  }
  return out;
}

describe('276차 (1) styles.css — 파일에서 온 이름 칸 28이 아주 긴 이름에서 창·패널 밖으로 넘치지 않는다(넓은 화면·휴대폰 390·320px·인쇄 쪽)', () => {
  it('칸마다 말줄임(블록 칸 + 넘침 숨김·말줄임·줄바꿈 금지 + flex 항목 min-width: 0) 또는 줄바꿈(anywhere 또는 min-width: 0, 줄어드는 항목) — 어긴 칸 0(276차 전 10)', () => {
    const faults: string[] = [];
    for (const c of CELLS) {
      // 칸 규칙이 styles.css에 있다(선택자 글이 바뀌면 이 표를 맞춘다)
      for (const sel of [...c.sel, ...(c.up ?? []), ...(c.parent ?? [])]) if (!RULES.some((r) => r.sels.includes(sel))) faults.push(`${c.id} ${c.what}: 규칙 ${sel} 없음`);
      for (const m of c.forms ?? [WIDE, PHONE390, PHONE]) for (const f of cellFaults(c, m)) faults.push(`${c.id} ${c.what} — ${m.name}: ${f}`);
    }
    expect(CELLS.length).toBe(28);
    expect(faults).toEqual([]);
  });

  it('위 판정은 어긴 꼴을 잡는다(모음 시험 — 고치기 전 꼴의 규칙 글)', () => {
    const was = (body: string, c: NameCell, sel: string): string[] => {
      const keep = RULES.splice(0, RULES.length);
      RULES.push(...readRules(`${sel} { ${body} }`), ...keep.filter((r) => !r.sels.includes(sel)));
      try {
        return cellFaults(c, WIDE);
      } finally {
        RULES.splice(0, RULES.length, ...keep);
      }
    };
    const mb = CELLS.find((c) => c.id === 'N6')!;
    expect(was('display: flex; flex: 1 1 auto; flex-direction: column; min-width: 0; line-height: 1.3;', mb, '.mb-text')).toEqual(['긴 낱말 줄바꿈 없음(overflow-wrap)']);
    const label = CELLS.find((c) => c.id === 'N27')!;
    expect(was('flex: 1 1 auto;', label, '.menu-item .menu-label')).toEqual(['긴 낱말 줄바꿈 없음(overflow-wrap)', 'flex 항목 min-width: auto']);
    const cap: NameCell = { id: 'N8 전', what: '장면 카드 이름 칸(flex)', sel: ['.scene-cap'], parent: ['button.scene-card'], way: 'clip' };
    expect(cellFaults(cap, WIDE)).toEqual(['칸이 flex(글 마디는 익명 항목 — 말줄임이 듣지 않음)']);
  });
});

// ───────────────────────── (2) 실제 앱 ─────────────────────────

/** 시험에서 부르는 앱 안쪽 */
interface Inner {
  doc: SkpDoc | null;
  panel: Panel;
  els: { docName: HTMLElement; busyTitle: HTMLElement; notice: HTMLElement; stSel: HTMLElement; selBar: HTMLElement; selText: HTMLElement; sceneTabs: HTMLElement };
  refreshChrome(): void;
  refreshStatus(): void;
  renderSceneTabs(): void;
  setBusy(name: string | FileText | null): void;
  showNotice(kind: 'error', title: Mixed, text: string): boolean;
  setPanelOpen(on: boolean): void;
  recentRow(e: RecentEntry, now: number): HTMLElement;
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
      quiet = changed ? 0 : quiet + 1;
    }
  } finally {
    watch.disconnect();
  }
}
/** 조건이 설 때까지(마감 5초) */
const until = (ok: () => boolean, what: string): Promise<void> =>
  vi.waitFor(
    () => {
      if (!ok()) throw new Error(what);
    },
    { timeout: 5_000, interval: 5 },
  );

/** 예제 문서의 이름 칸에 긴 이름을 넣는다(꼴은 그대로, 글만) — 구성 첫 윗단계 노드·정의·태그·재질·장면·태그 폴더·단면·속성 사전·경고 */
function lengthen(scene: Scene3d): { node: number } {
  const m = scene.meta as Record<string, unknown>;
  const tree = m.tree as { names: string[]; definitionNames: string[]; tagNames: string[]; parent: Int32Array };
  const node = [...tree.parent.keys()].find((i) => tree.parent[i] === -1)!;
  tree.names[node] = ASM;
  tree.definitionNames.forEach((_, i) => (tree.definitionNames[i] = `${CJK}${i}`));
  tree.tagNames.forEach((_, i) => (tree.tagNames[i] = `${PATH}${i}`));
  (m.tagStats as Record<string, unknown>[])[0]!.name = PATH;
  (m.tagFolders as Record<string, unknown>[])[0]!.name = CJK;
  (m.materialStats as Record<string, unknown>[])[0]!.name = COMB;
  const pages = m.pages as Record<string, unknown>[];
  pages[0]!.name = CJK;
  m.activePage = 0;
  for (const s of (m.sectionPlanes as Record<string, unknown>[] | undefined) ?? []) Object.assign(s, { name: ASM, tag: PATH });
  const attrs = (m.attributes ??= []) as unknown[];
  attrs.push({ [ASM]: { [CJK]: PATH } });
  m.modelAttrs = attrs.length - 1;
  (scene.warnings ??= []).push(`재질 파일을 읽지 못했습니다: materials/${ASM}/material.xml`);
  return { node };
}

let a: Inner;
let d: SkpDoc;
let node = -1;
let dispose: (() => void) | undefined;
const undo: (() => void)[] = [];

/** el(또는 그 조상)의 풀이 title */
const titleOf = (el: Element | null): string => (el?.closest('[title]') as HTMLElement | null)?.title ?? '';
/** 이름 묶음 뒤(같은 부모 안 다음 마디들)의 글 */
const after = (el: Element | null): string => {
  let s = '';
  for (let n = el?.nextSibling ?? null; n; n = n.nextSibling) s += n.textContent ?? '';
  return s.trim();
};

describe('276차 (2) 실제 앱 — 아주 긴 이름의 문서를 열어 이름 칸마다 선택자·전체 이름 길·뒤 글을 본다', () => {
  beforeAll(async () => {
    // 앱이 기다리지 않고 받는 조각(탭 몸통·속성 사전 칸·그림 저장)을 미리(ci-guard 5 — 맨 위 곁효과 없음)
    await (await import('../../src/app/panel')).loadPanelTabs();
    await import('../../src/app/attrview');
    await import('../../src/app/exporter');
    if (typeof Element.prototype.scrollIntoView !== 'function') {
      Element.prototype.scrollIntoView = () => {};
      undo.push(() => Reflect.deleteProperty(Element.prototype, 'scrollIntoView'));
    }
    const u = URL as unknown as Record<string, unknown>;
    const saved = [u.createObjectURL, u.revokeObjectURL];
    u.createObjectURL = (): string => 'blob:r276/1';
    u.revokeObjectURL = (): void => undefined;
    undo.push(() => ([u.createObjectURL, u.revokeObjectURL] = saved));
    history.replaceState(null, '', '/opencad-skp/');
    const root = document.body.appendChild(document.createElement('div'));
    root.id = 'app';
    const s = new SkpViewerApp(root);
    s.mount();
    a = s as unknown as Inner;
    dispose = await installLocalization(root);
    const bytes = sampleSkpBytes();
    const scene = skpToScene(bytes, { name: SAMPLE_NAME, outline: true });
    node = lengthen(scene).node;
    d = createDoc(FILE, bytes.length, { scene, ms: 12 });
    a.doc = d;
    a.refreshChrome();
    a.renderSceneTabs();
    a.refreshStatus();
    await settle();
  });
  afterAll(() => {
    dispose?.();
    document.body.innerHTML = '';
    history.replaceState(null, '', '/');
    for (const f of undo.splice(0).reverse()) f();
  });

  it('제목 막대·여는 중 덮개·알림·장면 탭·최근 문서 줄·인쇄 쪽 머리(N1·N2·N3·N7·N28·N29)', async () => {
    // N1: 말줄임 — 풀이에 전체
    expect(a.els.docName.matches('.docname')).toBe(true);
    expect([a.els.docName.textContent, a.els.docName.title.startsWith(FILE)]).toEqual([FILE, true]);
    // N7: 장면 탭 — 풀이에 전체
    const tab = a.els.sceneTabs.querySelector<HTMLElement>('.scene-tab[data-page="0"]')!;
    expect([tab.matches('.scene-list > .scene-tab'), tab.textContent, tab.title.startsWith(CJK)]).toEqual([true, CJK, true]);
    // N2: 이름 묶음만 말줄임 칸, 뒤 「여는 중…」은 묶음 밖 글 마디(제목 칸은 줄을 바꾼다)
    a.setBusy(FILE);
    const name = a.els.busyTitle.querySelector(":scope > [translate='no']");
    expect([a.els.busyTitle.matches('.busy-title'), name?.textContent, after(name)]).toEqual([true, FILE, '여는 중…']);
    expect(a.els.busyTitle.getAttribute('aria-live'), '제목 칸은 알림 칸 — 화면 읽기는 전체 이름').toBe('polite');
    a.setBusy(null);
    // N3: 알림 제목 — 이름 묶음 뒤 「" 파일을 열지 못했습니다」(줄바꿈 칸)
    a.showNotice('error', mix`"${fileText(FILE)}" 파일을 열지 못했습니다`, '');
    const title = a.els.notice.querySelector('.notice-text b')!;
    const nm = title.querySelector("[translate='no']");
    expect([nm?.textContent, after(nm)]).toEqual([FILE, '" 파일을 열지 못했습니다']);
    // N28: 최근 문서 줄 — 줄바꿈 칸, 지우기 이름에도 전체
    const row = a.recentRow({ id: `${FILE}:1`, name: FILE, size: 1, time: Date.now() }, Date.now());
    document.body.append(row);
    expect([row.querySelector('.recent-open .recent-name')?.textContent, row.querySelector('.recent-del')?.getAttribute('aria-label')?.endsWith(FILE)]).toEqual([FILE, true]);
    row.remove();
    // N29: 인쇄 쪽 머리 — 이름 묶음 뒤 「 · 날짜」
    const { printImage } = await import('../../src/app/exporter');
    const print = vi.spyOn(window, 'print').mockImplementation(() => undefined);
    const later = vi.spyOn(globalThis, 'setTimeout');
    try {
      printImage(new Blob([new Uint8Array(8)], { type: 'image/png' }), FILE);
      const cap = document.querySelector('.print-sheet p.print-cap');
      const span = cap?.querySelector(":scope > [translate='no']") ?? null;
      expect([span?.textContent, /^· \S/.test(after(span))]).toEqual([FILE, true]);
      window.dispatchEvent(new Event('afterprint'));
      for (const [i, c] of later.mock.calls.entries()) if (c[1] === 60_000) clearTimeout(later.mock.results[i]!.value as ReturnType<typeof setTimeout>);
      expect(document.querySelector('.print-sheet')).toBeNull();
    } finally {
      later.mockRestore();
      print.mockRestore();
    }
  });

  it('패널 태그·재질(N10·N11·N12·N13·N14·N15), 구성(N17·N18·N19), 정보(N8·N21·N22), 선택(N4·N5·N20·N23·N24·N25), 고른 것 카드(N6)', async () => {
    a.setPanelOpen(true);
    d.panelTab = 'tags';
    a.panel.show(d);
    await settle();
    const body = a.panel.el;
    // N10: 태그 줄 — 말줄임, 줄 풀이에 전체
    const tagName = [...body.querySelectorAll('label.prow > .name')].find((x) => x.textContent === PATH)!;
    expect([!!tagName, titleOf(tagName).startsWith(PATH)]).toEqual([true, true]);
    // N11: 태그 폴더 줄
    const folder = [...body.querySelectorAll('label.prow.folder > .name')].find((x) => x.textContent === CJK)!;
    expect([!!folder, titleOf(folder).includes(CJK)]).toEqual([true, true]);
    // N12·N13: 단면 줄 — 이름(줄바꿈)·끝 태그(파일 글 칸, 줄바꿈)
    const secName = body.querySelector('.swatch.sec + .name');
    const secTag = body.querySelector(".prow .count[translate='no']");
    expect([secName?.textContent, secTag?.textContent]).toEqual([ASM, PATH]);
    // N14·N15: 재질 줄 — 말줄임, 줄 풀이에 전체(무늬 견본은 풀이만)
    const mat = [...body.querySelectorAll('button.prow > .name')].find((x) => x.textContent === COMB)!;
    expect([!!mat, titleOf(mat).startsWith(COMB)]).toEqual([true, true]);
    for (const img of body.querySelectorAll<HTMLElement>('img.swatch.tex')) expect(img.title, 'N15 무늬 견본 풀이').toMatch(/^무늬 그림: /);

    // 구성: N17 나무 줄(풀이에 전체)·N19 정의 표(줄바꿈 칸 — tr 풀이에도)·N18 찾은 줄(풀이에 이름 — 경로)
    d.panelTab = 'outline';
    a.panel.show(d);
    await settle();
    const treeRow = body.querySelector<HTMLElement>(`.prow.trow[data-node="${node}"]`)!;
    expect([treeRow.querySelector(':scope > .name')?.firstChild?.textContent, treeRow.title.startsWith(ASM)]).toEqual([ASM, true]);
    const defCell = [...body.querySelectorAll('table.ptable td > button.def-cell')].find((x) => x.textContent?.startsWith(CJK))!;
    expect([!!defCell, titleOf(defCell).includes(CJK)]).toEqual([true, true]);
    d.outlineQuery = ASM.slice(0, 40);
    a.panel.rerender();
    await settle();
    const found = body.querySelector<HTMLElement>(`.search-row[data-node="${node}"]`)!;
    expect([!!found.querySelector('.name'), found.title.startsWith(ASM)]).toEqual([true, true]);
    d.outlineQuery = '';

    // 정보: N8 장면 카드(이름 칸 span.scene-name 뒤 「활성」 칩, 카드 풀이에 전체)·N21 파일 이름 줄·N22 경고 줄
    d.panelTab = 'info';
    a.panel.show(d);
    await until(() => !!body.querySelector('.scene-card'), '정보 탭 장면 카드를');
    await settle();
    const card = body.querySelector<HTMLElement>('button.scene-card')!;
    const sceneName = card.querySelector('.scene-cap > .scene-name');
    expect([sceneName?.textContent, sceneName?.nextElementSibling?.matches('.chip'), after(sceneName), card.title.startsWith(CJK)]).toEqual([CJK, true, '활성', true]);
    expect([...body.querySelectorAll('.prop-row .v')].some((v) => v.textContent === FILE), 'N21 정보 탭 파일 이름 줄').toBe(true);
    const warn = [...body.querySelectorAll('ul.warns > li')].find((li) => li.textContent?.includes(ASM));
    expect(warn?.querySelector("[translate='no']")?.textContent, 'N22 경고 줄 꾸러미 항목 이름').toBe(`materials/${ASM}/material.xml`);

    // 선택(고른 것 없음 — 모형 속성 사전): N23 사전 이름 뒤 칩·개수, N24 열쇠(dt), N25 값(dd 풀이에 전체)
    d.panelTab = 'entity';
    a.panel.show(d);
    await until(() => !!body.querySelector('.attr-dict'), '속성 사전 칸을');
    await settle();
    const dict = [...body.querySelectorAll('.attr-dict')].find((x) => x.querySelector('summary')?.textContent?.startsWith(ASM))!;
    const dictName = dict.querySelector(":scope > summary > [translate='no']");
    expect([dictName?.textContent, dictName?.nextElementSibling?.matches('.chip')]).toEqual([ASM, true]);
    const key = dict.querySelector('.prop-row > dt.k');
    expect([key?.textContent, key?.getAttribute('translate'), titleOf(dict.querySelector('.prop-row > dd.v > span'))]).toEqual([CJK, 'no', PATH]);

    // 노드를 고른다: N4 상태 막대(풀이에 전체)·N5 아래 띠·N20 선택 탭 이름 줄
    d.selection = { kind: 'node', index: node };
    a.panel.rerender();
    a.refreshStatus();
    await settle();
    expect([a.els.stSel.matches('.statusbar > .st-sel'), a.els.stSel.title.includes(ASM)]).toEqual([true, true]);
    expect(body.ownerDocument.querySelector('.pfoot')?.textContent, 'N5 아래 띠').toContain(ASM);
    expect([...body.querySelectorAll('.prop-row .v')].some((v) => v.textContent === ASM), 'N20 선택 탭 이름 줄').toBe(true);
    // N6: 패널을 닫으면 고른 것 카드(줄바꿈 칸 .mb-text 안 이름)
    a.setPanelOpen(false);
    a.refreshStatus();
    await settle();
    expect([a.els.selBar.hidden, a.els.selText.matches('.measure-bar > .mb-text'), a.els.selText.querySelector('.mb-name')?.textContent]).toEqual([false, true, ASM]);
    d.selection = null;
    a.setPanelOpen(true);
    a.refreshStatus();
    await settle();
  });

  it('겹친 것 목록(N27): 아주 긴 이름 줄도 이름 칸(.menu-label) 뒤에 종류 칸(.menu-kind)이 같은 항목 안에 남는다', () => {
    const rd = rowDoc();
    const t = rd.tree!;
    // 윗단계 노드를 고르면 윗단계 줄 이름(createDoc이 만든 줄 — 나무 이름과 같음)으로 적는다
    t.names.forEach((_, i) => (t.names[i] = ASM));
    for (const r of rd.outline) (r as { name: string }).name = ASM;
    const cv = document.createElement('canvas');
    document.body.append(cv);
    cv.getBoundingClientRect = () => ({ left: 0, top: 0, width: 320, height: 400, right: 320, bottom: 400, x: 0, y: 0, toJSON: () => ({}) });
    const row = childrenOf(t, -1)[0]!;
    const picks: Pick3d[] = [];
    for (const mesh of rd.scene.meshes) {
      const p: Pick3d = { kind: 'mesh', id: mesh.id, index: 0, point: [0.5, 0.5, 0.5] };
      if (pickDeepest(rd, p) !== null && picks.length < 2) picks.push(p);
    }
    expect([row >= 0, picks.length > 0]).toEqual([true, true]);
    const view = {
      canvas: cv,
      pickCandidates: (_x: number, _y: number, _o: { group?: PickGroupKey | null }) => picks,
      claimPointer: () => true,
      setPickPreview: () => undefined,
      keyboardCursor: null,
    } as unknown as PickListViewer;
    const pl = new PickList(view, () => rd, { allowed: () => true, choose: () => undefined });
    pl.set(true);
    try {
      expect(pl.open(160, 200, 'mouse')).toBe(true);
      const item = document.querySelector('.pick-list .menu-item')!;
      const label = item.querySelector(':scope > .menu-label');
      expect([label?.textContent?.includes(ASM), label?.nextElementSibling?.matches('.menu-kind'), !!after(label)]).toEqual([true, true, true]);
    } finally {
      pl.set(false);
      document.querySelector('.pick-list')?.remove();
      cv.remove();
    }
  });
});
