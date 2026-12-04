// @vitest-environment jsdom
/**
 * 342차 (A): 파일 글 방향 가둠 감사(WCAG 1.3.2 의미 있는 차례(A) — NC 328차와 같은 주제, 속임 이름 「사진 + U+202E + gpj.exe」 꼴 — Trojan Source 계열).
 * 파일·사용자에게서 온 글(파일·모형 이름, 태그·재질·그룹·컴포넌트·장면 이름)이 오른쪽에서 왼쪽으로 쓰는 글자나 눈에 안 보이는 방향 제어 글자를 품을 때
 * 둘레 앱 글(「"{이름}" 파일을 열지 못했습니다」·「{이름} - OpenCAD SketchUp 뷰어」·「최근 문서에서 지우기: {이름}」·「{이름} 보이기」)의 차례를 뒤집거나 섞지 않는지.
 * 마디는 264차 CSS(`[translate='no'] { unicode-bidi: isolate }`)가 가두지만 속성·제목 글은 CSS로 못 가둔다 — FSI(U+2068)…PDI(U+2069)로 감싼다(filetext.ts isolateText).
 * 가둠 글자 짝이 맞지 않는 이름(닫지 않은 RLI·짝 없는 PDI)은 마디에서도 칸의 가둠을 새어 나가므로 짝을 맞춘다(bidiEdges) — 섞은 글 마디는 dir="auto"도.
 * (가) 소스: 264차 CSS 가둠·src/app에 방향 제어 글자 날 글자 0·짝 맞춤·가둠 함수(이름 넷과 왼쪽 글자 이름)·고친 자리 꼴(표 .runtime/r342/bidi-table.md).
 * (나) 실제 앱(idref340 꼴 — 가짜 WebGL2·matchMedia·그림 틀)에 왼쪽 글자 이름과 이름 넷(① 아랍 글자 ② U+202E ③ 닫지 않은 U+2067 ④ 짝 없는 U+2069 뒤 U+202E)을 흘린다:
 *     여는 중 덮개·문서 제목·제목 막대 풀이·장면 탭·태그·재질 탭·구성 탭(나무·찾기 경로)·고른 뒤(상태 막대·아래 띠·선택 탭)·고른 것 카드·정보 탭·알림·최근 문서 줄·인쇄 쪽 머리.
 *     판정 — 속성·제목: 이름이 든 줄은 이름만(둘레 앱 글 없음)이거나 그 이름이 FSI…PDI 안이고 줄 전체 가둠 글자 짝이 맞음 /
 *     마디: 이름은 가둔 묶음(translate="no"·dir) 안이고 묶음 안 짝이 맞음(제 블록인 flex·grid 칸·단추·dd·dt는 새어 나갈 곳이 없어 짝 셈 밖 — OWN_BLOCK 표, styles.css로 확인),
 *     섞은 글 묶음(data-i18n-skip 안 class 없는 span[translate="no"])은 dir="auto" / 왼쪽 글자뿐인 이름은 그대로(FSI·PDI·dir 0 — 보이는 글·화면 낭독 글·복사 글이 바뀌지 않음).
 * 시험 글의 방향 글자는 모두 String.fromCharCode(공용 규칙 15번). 기다림은 조건과 마감 시간(13번), 시각은 고정 값(진짜 시계를 앱에 넘기지 않음 — clock342),
 * 파일 끝에 시계·가짜를 되돌린다(18·19번).
 */
import { readFileSync, readdirSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { FakeGL, fake2d } from '../fakegl/fakegl';
import { skpToScene } from '../../src/index';
import { createDoc, type SkpDoc } from '../../src/app/doc';
import { sampleSkpBytes } from '../../src/app/sample';
import { SkpViewerApp } from '../../src/app/app';
import { installLocalization } from '../../src/app/i18n';
import * as filetext from '../../src/app/filetext';

const ROOT = resolve(__dirname, '../..');
const read = (f: string): string => readFileSync(join(ROOT, f), 'utf8');
const C = (...c: number[]): string => String.fromCharCode(...c);
const FSI = C(0x2068);
const PDI = C(0x2069);
/** 시험 이름: [갈래, 파일 이름] — 방향 글자는 글자 번호로만 */
const NAMES: [string, string][] = [
  ['① 오른쪽 글자', `${C(0x645, 0x62b, 0x627, 0x644)}.skp`],
  ['② U+202E', `a${C(0x202e)}gnp.skp`],
  ['③ 닫지 않은 U+2067', `x${C(0x2067)}y.skp`],
  ['④ 짝 없는 U+2069 뒤 U+202E', `x${C(0x2069, 0x202e)}y.skp`],
];
const PLAIN = 'plain-342.skp';

/** 가둠 글자 짝(시험 쪽 셈 — 앱 함수와 따로): [짝 없는 PDI 수, 닫지 않은 LRI·RLI·FSI 수] */
function edges(s: string): [number, number] {
  let open = 0;
  let lead = 0;
  for (let i = 0; i < s.length; i++) {
    const c = s.charCodeAt(i);
    if (c >= 0x2066 && c <= 0x2068) open++;
    else if (c === 0x2069) {
      if (open) open--;
      else lead++;
    }
  }
  return [lead, open];
}
const balanced = (s: string): string => {
  const [lead, open] = edges(s);
  return FSI.repeat(lead) + s + PDI.repeat(open);
};
const wrapped = (s: string): string => FSI + balanced(s) + PDI;

// ───────────────────────── (가) 소스 ─────────────────────────

/** 고친 자리: [파일, 꼴, 무엇] — 바뀌면 표(.runtime/r342/bidi-table.md)와 함께 고친다 */
const SITES: [string, RegExp, string][] = [
  ['src/app/i18n.ts', /const files = raw\.map\(isolateText\);/, 'mixText — 속성 글의 파일 글 FSI…PDI'],
  ['src/app/i18n.ts', /el\.textContent = bidiEdges\(file\);/, 'mixNodes — 섞은 글 묶음 짝 맞춤'],
  ['src/app/i18n.ts', /if \(bidiText\(file\)\) el\.dir = 'auto';/, 'mixNodes — 섞은 글 묶음 dir="auto"'],
  ['src/app/i18n.ts', /isAppName\(name\) \? uiText\(name\) : isolateText\(name\)/, 'uiName — 이름 칸·나무 줄 풀이·찾기 경로'],
  ['src/app/app.ts', /document\.title = `\$\{isolateText\(d\.name\)\} - \$\{APP_TITLE\}`;/, '문서 제목'],
  ['src/app/app.ts', /e\.docName\.title = d \? `\$\{isolateText\(d\.name\)\} \(/, '제목 막대 풀이'],
  ['src/app/app.ts', /'aria-label': `최근 문서에서 지우기: \$\{isolateText\(e\.name\)\}`/, '최근 문서 ✕ 이름'],
  ['src/app/app.ts', /translate: r\.file \? 'no' : null \}, r\.file \? bidiEdges\(r\.value\) : r\.value\)/, '고른 것 카드 사실 값(태그 → 재질)'],
  ['src/app/exporter.ts', /h\('span', \{ translate: 'no', dir: bidiText\(title\) \? 'auto' : null \}, bidiEdges\(title\)\)/, '인쇄 쪽 머리(이름 · 날짜)'],
];

describe('342차 (가) 소스 — 264차 마디 가둠·날 방향 글자 0·짝 맞춤·가둠 함수·고친 자리', () => {
  it('styles.css 가둠 그대로, src/app에 방향 제어 글자 날 글자 0, 함수가 이름 넷을 가두고 왼쪽 글자 이름은 그대로, 고친 자리 꼴', () => {
    const bad: string[] = [];
    if (!/^\[translate='no'\] \{\n {2}unicode-bidi: isolate;\n\}/m.test(read('src/app/styles.css'))) bad.push("styles.css — [translate='no'] { unicode-bidi: isolate } 없음(264차)");
    const raw = new RegExp(`[${C(0x202a)}-${C(0x202e)}${C(0x2066)}-${C(0x2069)}]`, 'g');
    for (const f of readdirSync(join(ROOT, 'src/app')).filter((x) => /\.(ts|css)$/.test(x))) {
      const n = read(`src/app/${f}`).match(raw)?.length ?? 0;
      if (n) bad.push(`src/app/${f} — 방향 제어 글자 날 글자 ${n}(이스케이프·글자 번호로 — 공용 규칙 15번)`);
    }
    const { bidiEdges, bidiText, isolateText } = filetext as unknown as Record<string, ((s: string) => string) | undefined>;
    if (typeof bidiEdges !== 'function' || typeof isolateText !== 'function' || typeof bidiText !== 'function') bad.push('filetext.ts — bidiEdges·bidiText·isolateText 없음');
    else {
      for (const plain of [PLAIN, '한글 모형.skp', 'Model (2).skp', '']) {
        if (isolateText(plain) !== plain || bidiEdges(plain) !== plain || bidiText(plain)) bad.push(`왼쪽 글자 이름 「${plain}」이 바뀜`);
      }
      const want: [string, string, string][] = [
        [NAMES[0]![1], NAMES[0]![1], FSI + NAMES[0]![1] + PDI],
        [NAMES[1]![1], NAMES[1]![1], FSI + NAMES[1]![1] + PDI],
        [NAMES[2]![1], NAMES[2]![1] + PDI, FSI + NAMES[2]![1] + PDI + PDI],
        [NAMES[3]![1], FSI + NAMES[3]![1], FSI + FSI + NAMES[3]![1] + PDI],
      ];
      for (const [i, [name, edge, iso]] of want.entries()) {
        if (bidiEdges(name) !== edge) bad.push(`${NAMES[i]![0]}: bidiEdges 짝 맞춤이 다름`);
        if (isolateText(name) !== iso) bad.push(`${NAMES[i]![0]}: isolateText가 FSI…PDI로 감싸지 않음`);
        if (!bidiText(name)) bad.push(`${NAMES[i]![0]}: 가둘 글로 보지 않음`);
        if (edges(isolateText(name)).some(Boolean)) bad.push(`${NAMES[i]![0]}: 가둔 글의 짝이 맞지 않음`);
      }
      // 히브리 글자·방향 표시(U+200F)·아랍 글자 표시(U+061C)도 가둘 글
      for (const s of [C(0x5e9, 0x5dc, 0x5d5, 0x5dd), `a${C(0x200f)}b`, `a${C(0x61c)}b`]) if (!bidiText(s)) bad.push(`${s.length}글자 — 가둘 글로 보지 않음`);
    }
    for (const [f, re, what] of SITES) if (!re.test(read(f))) bad.push(`${f} — ${what} 꼴 없음`);
    const infotab = read('src/app/infotab.ts').match(/\.map\(\(x\) => isolateText\(x!\)\)\.join\(' · '\)/g)?.length ?? 0;
    if (infotab !== 3) bad.push(`src/app/infotab.ts — 줄 덧글(정의 · 태그)을 가두는 자리 ${infotab}(윗단계·찾기·나무 줄 3)`);
    expect(bad, bad.join('\n')).toEqual([]);
  });
});

// ───────────────────────── (나) 실제 앱 틀(idref340 꼴) ─────────────────────────

/** matchMedia 흉내(넓은 화면 — change는 내지 않는다) */
class FakeMql {
  onchange = null;
  constructor(readonly media: string) {}
  get matches(): boolean {
    return false;
  }
  addEventListener(): void {}
  removeEventListener(): void {}
  addListener(): void {}
  removeListener(): void {}
  dispatchEvent(): boolean {
    return true;
  }
}
const frames = new Map<number, FrameRequestCallback>();
let frameId = 0;
/** 그림 틀(시각은 고정 값 — 진짜 시계를 앱에 넘기지 않는다) */
function frame(): void {
  const due = [...frames.values()];
  frames.clear();
  for (const cb of due) cb(0);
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
  measureTool: { dispose(): void } | null;
  recentCard: HTMLElement;
  recentList: HTMLElement;
  panel: { show(d: SkpDoc | null): void };
  recentRow(e: { id: string; name: string; size: number; time: number }, now: number): HTMLElement;
  ensureViewer(): Promise<boolean>;
  setDoc(d: SkpDoc): Promise<void>;
  setPanelOpen(on: boolean): void;
  setBusy(name: string | null, fraction?: number, stage?: string): void;
  select(sel: { kind: 'node'; index: number } | null): void;
  showNotice(kind: 'error', title: filetext.Mixed, text: string): boolean;
  stopSlideshow(): void;
}

const SAMPLE = sampleSkpBytes(undefined, (s) => s);
/** 고정 시각(최근 문서 줄 — 앱에 진짜 시계를 넘기지 않는다) */
const NOW = Date.UTC(2026, 11, 4, 12, 0, 0);

/** 예제 장면의 이름 칸(윗단계 그룹과 그 첫 자식·새 태그·첫 재질·첫 장면)을 이 이름으로 — 파일 이름도 */
function docNamed(name: string): { d: SkpDoc; root: number } {
  const scene = skpToScene(SAMPLE, { name, outline: true });
  const m = scene.meta as unknown as Record<string, unknown>;
  const tree = m.tree as { names: string[]; parent: Int32Array };
  const root = [...tree.parent.keys()].find((i) => tree.parent[i] === -1 && tree.parent.includes(i))!;
  tree.names[root] = name;
  tree.names[tree.parent.indexOf(root)] = name;
  for (const o of (m.outline as Record<string, unknown>[] | undefined) ?? []) if (o.node === root) o.name = name;
  (m.tagStats as Record<string, unknown>[]).push({ name, faces: 1, edges: 1, visible: true, folder: -1 });
  (m.materialStats as Record<string, unknown>[])[0]!.name = name;
  (m.pages as Record<string, unknown>[])[0]!.name = name;
  return { d: createDoc(name, SAMPLE.length, { scene, ms: 12 }), root };
}

const ATTRS = ['title', 'aria-label', 'aria-description', 'placeholder', 'alt'];
const CSS = read('src/app/styles.css');
/**
 * 제 블록이라 새어 나갈 곳이 없는 파일 글 묶음(묶음 안 짝 셈 밖): [고르개, 까닭, styles.css에서 확인할 부모 규칙(없으면 HTML 기본 — 단추·dd·dt)].
 * flex·grid 칸은 블록이 되어 제 문단 — 닫지 않은 가둠·덮어쓰기가 그 칸 끝에서 닫힌다
 */
const OWN_BLOCK: [string, string, RegExp | null][] = [
  ['.prow > .name', '패널 줄(.prow — flex)의 이름 칸', /\n\.prow \{\n {2}display: flex;/],
  ['.prow > .count', '패널 줄(.prow — flex)의 단면 태그 칸', /\n\.prow \{\n {2}display: flex;/],
  ['.recent-open > .recent-name', '최근 문서 열기 단추(grid)의 이름 칸', /\n\.recent-open \{\n {2}display: grid;/],
  ['.scene-cap > .scene-name', '장면 카드 머리(flex)의 이름 칸', /\n\.scene-cap \{\n {2}display: flex;/],
  ['.titlebar > .docname', '제목 막대(flex)의 문서 이름 칸', /\n\.titlebar \{\n {2}display: flex;/],
  ['button[translate="no"]', '단추(원자 칸 — 제 글은 제 안에서)', null],
  ['dd.v', '정보 줄 값 칸(dd — 블록)', null],
  ['dt.k', '속성 사전 열쇠 칸(dt — 블록)', null],
];
const brief = (el: Element): string => {
  const cls = el.getAttribute('class')?.trim().split(/\s+/)[0];
  return `${el.localName}${el.id ? `#${el.id}` : cls ? `.${cls}` : ''}`;
};

/** 지금 문서 전체에서 이 이름을 본다 — 이름이 보인 자리 수 */
function audit(label: string, state: string, name: string, bad: Set<string>): number {
  const stem = name.slice(0, -4);
  let seen = 0;
  const lines = (where: string, value: string): void => {
    for (const line of value.split('\n')) {
      if (!line.includes(stem)) continue;
      seen++;
      // 이름만인 줄(둘레 앱 글 없음 — 장면 풀이 「이름\n설명」·값 칸 풀이)
      if (line === name || line === balanced(name)) continue;
      if (line.split(wrapped(name)).join('').includes(stem)) bad.add(`${label} · ${state}: ${where} — 이름이 FSI…PDI 밖`);
      const [lead, open] = edges(line);
      if (lead || open) bad.add(`${label} · ${state}: ${where} — 가둠 글자 짝(짝 없는 PDI ${lead}·닫지 않은 ${open})`);
    }
  };
  lines('document.title', document.title);
  for (const el of document.body.querySelectorAll('*'))
    for (const at of ATTRS) {
      const v = el.getAttribute(at);
      if (v?.includes(stem)) lines(`${brief(el)}[${at}]`, v);
    }
  const w = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  for (let n = w.nextNode(); n; n = w.nextNode()) {
    if (!(n.nodeValue ?? '').includes(stem)) continue;
    seen++;
    const p = n.parentElement!;
    const iso = p.closest('[translate="no"], [dir], bdi');
    if (!iso) {
      bad.add(`${label} · ${state}: ${brief(p)} 글 — 가둔 묶음 밖`);
      continue;
    }
    const [lead, open] = edges(iso.textContent ?? '');
    if ((lead || open) && !OWN_BLOCK.some(([sel]) => iso.matches(sel))) bad.add(`${label} · ${state}: ${brief(iso)} 묶음 — 가둠 글자 짝(짝 없는 PDI ${lead}·닫지 않은 ${open})`);
    if (iso.localName === 'span' && !iso.getAttribute('class') && iso.closest('[data-i18n-skip]') && iso.getAttribute('dir') !== 'auto') bad.add(`${label} · ${state}: ${brief(iso.parentElement!)} 안 섞은 글 묶음 — dir="auto" 없음`);
  }
  return seen;
}

/** 왼쪽 글자 이름: 앱 글·속성·제목에 FSI·PDI가 없고 dir을 단 파일 글 묶음이 없다 */
function untouched(state: string, bad: Set<string>): void {
  const marks = new RegExp(`[${FSI}${PDI}]`);
  if (marks.test(document.title)) bad.add(`왼쪽 글자 · ${state}: document.title에 FSI·PDI`);
  for (const el of document.body.querySelectorAll('*')) for (const at of ATTRS) if (marks.test(el.getAttribute(at) ?? '')) bad.add(`왼쪽 글자 · ${state}: ${brief(el)}[${at}]에 FSI·PDI`);
  if (marks.test(document.body.textContent ?? '')) bad.add(`왼쪽 글자 · ${state}: 화면 글에 FSI·PDI`);
  const dirs = document.body.querySelectorAll('span[translate="no"][dir]').length;
  if (dirs) bad.add(`왼쪽 글자 · ${state}: dir 단 파일 글 묶음 ${dirs}`);
}

const undo: (() => void)[] = [];
const uncaught: unknown[] = [];
const onError = (e: Event): void => void uncaught.push((e as ErrorEvent).error ?? (e as PromiseRejectionEvent).reason ?? e);
const spies: { mock: { results: { type: string; value: unknown }[] }; mockRestore(): void }[] = [];
let a: Inner;
let dispose: (() => void) | undefined;
let printImage: (b: Blob, title: string) => void;

beforeAll(async () => {
  // 공용 규칙 18번: 이 파일이 건 시계를 끝에 모두 끈다(인쇄 쪽 60초 걷기 등 — 19번 공용 설정과 함께)
  for (const host of new Set<object>([globalThis, window])) spies.push(vi.spyOn(host as typeof globalThis, 'setTimeout'), vi.spyOn(host as typeof globalThis, 'setInterval'));
  // 앱이 기다리지 않고 받는 조각을 미리 받아 둔다(ci-guard 5 — idref340과 같은 모듈, 맨 위 곁효과 없음)
  await (await import('../../src/app/panel')).loadPanelTabs();
  for (const m of [import('../../src/app/measure'), import('../../src/app/dimmarks'), import('../../src/app/release'), import('../../src/app/attrview'), import('../../src/app/picklist'), import('../../src/app/scenecam')]) await m;
  printImage = (await import('../../src/app/exporter')).printImage;
  vi.stubGlobal(
    'ResizeObserver',
    class {
      observe(): void {}
      unobserve(): void {}
      disconnect(): void {}
    },
  );
  vi.stubGlobal('matchMedia', (q: string) => new FakeMql(q));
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
  // 인쇄 쪽(임시 주소·인쇄 창 — jsdom에 없음)
  const u = URL as unknown as Record<string, unknown>;
  const saved = [u.createObjectURL, u.revokeObjectURL];
  u.createObjectURL = (): string => 'blob:r342/1';
  u.revokeObjectURL = (): void => undefined;
  undo.push(() => ([u.createObjectURL, u.revokeObjectURL] = saved));
  const print = vi.spyOn(window, 'print').mockImplementation(() => undefined);
  undo.push(() => print.mockRestore());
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
  expect(await a.ensureViewer()).toBe(true);
  await until(() => !!a.measureTool, '측정 도구를 만드는 중');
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

/** 본 상태(차례대로) */
const STATES = ['여는 중 덮개', '문서 연 뒤(제목·제목 막대·장면 탭)', '태그·재질 탭', '구성 탭(나무)', '구성 탭(찾기 경로)', '고른 뒤(상태 막대·아래 띠·선택 탭)', '고른 것 카드', '정보 탭', '알림', '최근 문서 줄', '인쇄 쪽 머리'];

/** 이름 하나를 앱의 모든 자리에 흘리며 상태마다 look(상태)을 부른다 */
async function flow(name: string, look: (state: string) => void): Promise<void> {
  a.setBusy(name, 0.25, '읽는 중');
  await settle();
  look(STATES[0]!);
  a.setBusy(null);
  const { d, root } = docNamed(name);
  await a.setDoc(d);
  a.setPanelOpen(false);
  await settle();
  look(STATES[1]!);
  a.setPanelOpen(true);
  d.expanded.add(root);
  for (const [tab, state] of [
    ['tags', STATES[2]!],
    ['outline', STATES[3]!],
  ] as const) {
    d.panelTab = tab;
    a.panel.show(d);
    await settle();
    look(state);
  }
  d.outlineQuery = name.slice(0, -4);
  a.panel.show(d);
  await settle();
  look(STATES[4]!);
  d.outlineQuery = '';
  a.select({ kind: 'node', index: root });
  d.panelTab = 'entity';
  a.panel.show(d);
  await settle();
  look(STATES[5]!);
  a.setPanelOpen(false);
  await settle();
  look(STATES[6]!);
  a.setPanelOpen(true);
  d.panelTab = 'info';
  a.panel.show(d);
  await settle();
  look(STATES[7]!);
  a.showNotice('error', filetext.mix`"${filetext.fileText(name)}" 파일을 열지 못했습니다`, '');
  await settle();
  look(STATES[8]!);
  a.recentCard.hidden = false;
  a.recentList.replaceChildren(a.recentRow({ id: `${name}:1`, name, size: 1, time: NOW - 60_000 }, NOW));
  await settle();
  look(STATES[9]!);
  a.recentList.replaceChildren();
  a.recentCard.hidden = true;
  printImage(new Blob([new Uint8Array(4)], { type: 'image/png' }), name);
  look(STATES[10]!);
  window.dispatchEvent(new Event('afterprint'));
  await settle();
}

describe('342차 (나) 실제 앱 — 왼쪽 글자 이름은 그대로, 이름 넷은 둘레 앱 글의 차례를 뒤집지 않음', () => {
  it('여는 중 덮개·문서 제목·제목 막대·장면 탭·태그·재질·구성(나무·찾기)·고른 뒤·카드·정보 탭·알림·최근 문서·인쇄 쪽 머리', async () => {
    const bad = new Set<string>();
    const errs = uncaught.length;
    // 제 블록 표의 부모 규칙이 styles.css 그대로인지
    for (const [sel, why, re] of OWN_BLOCK) if (re && !re.test(CSS)) bad.add(`OWN_BLOCK 「${sel}」(${why}) — styles.css 부모 규칙이 flex·grid가 아님`);
    // 왼쪽 글자 이름(먼저 — 뒤 이름의 흔적이 없을 때)
    await flow(PLAIN, (state) => untouched(state, bad));
    // 이름 넷
    const seen: Record<string, number[]> = {};
    for (const [label, name] of NAMES) {
      seen[label] = [];
      await flow(name, (state) => seen[label]!.push(audit(label, state, name, bad)));
    }
    for (const [label, n] of Object.entries(seen)) for (const [i, k] of n.entries()) if (!k) bad.add(`시험 틀: ${label} · ${STATES[i]} — 이름이 보인 자리 0`);
    expect([...bad], `어긴 것 ${bad.size}\n${[...bad].join('\n')}`).toEqual([]);
    expect(uncaught.slice(errs), '잡히지 않은 예외 없음').toEqual([]);
  });
});
