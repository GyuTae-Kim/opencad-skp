// @vitest-environment jsdom
/**
 * 264차: 파일에서 온 글 안전 감사(새 주제 — 보안 쪽 견딤). 사용자가 연 SKP 파일 안의 글(태그·태그 폴더·재질·장면·그룹·컴포넌트 정의 이름, 속성 사전의 이름·열쇠·값,
 * 모형 이름·설명, 분류 체계, 장소, 무늬 파일 이름, 글(문자)·치수 글, 단면 이름, 경고 속 꾸러미 항목 이름, 해석기 알림)과 파일 이름은 남이 만든 것일 수 있다.
 * 기준: 이 글이 화면·속성·내보내기에 들어갈 때
 * (가) HTML로 풀리지 않는다(글 마디·textContent·속성 값으로만 — h()의 html 속성·innerHTML에는 앱 상수·아이콘만),
 * (나) 위험한 속성이 걸리지 않는다(href·src는 앱이 만든 주소뿐 — 그림은 blob 주소, 고리는 http·https, style·on* 속성에 파일 글 없음),
 * (다) 내보내기·복사 글이 그 꼴을 지킨다(그림 저장 덧그림 SVG는 XMLSerializer — 파일 글 없음, 복사는 측정 기록뿐 — 표 꼴 복사 없음·칸 머리가 수식 글자가 아님),
 * (라) 아주 긴 이름(10만 자)·제어 문자·짝 없는 서로게이트로 멈추지 않고, 방향 바꿈 글자(U+202E)는 파일 글 묶음(span[translate="no"]) 안에 갇힌다 —
 *     264차 고침: 앱 글을 뒤에 잇는 섞은 글(i18n.ts mixNodes — 상태 막대·아래 띠·알림·여는 중 덮개·경고)의 파일 글 묶음에 방향 가두기가 없어(styles.css)
 *     이름의 U+202E가 그 뒤 앱 글(「· 그룹 · 면 3」·「여는 중…」·「파일을 열지 못했습니다」)까지 거꾸로 보이게 했다. 인쇄 쪽 머리(「이름 · 날짜」 — exporter.ts printImage)는
 *     한 글 마디라 이름을 파일 글 묶음으로 나눴다.
 * 실제 앱(SkpViewerApp + 번역층 + 실제 코어 뷰어 — 가짜 WebGL2, 해석 워커는 같은 스레드 — retain262 꼴)에서 해석 워커가 예제 바이트를 실제로 푼 결과의 이름 칸에
 * 공격 글을 넣어 화면에 올리고, 패널 탭(태그·재질·구성·찾기·선택·속성 사전 전체 값·정보)·장면 탭·상태 막대·아래 띠·알림·여는 중 덮개·최근 문서 줄·복사·그림 저장을 연다.
 * jsdom은 그림을 받지 않아 onerror·onload가 돌지 않으므로 DOM(속성 이름·요소)으로 단언하고, 방향 가두기는 배치가 없어 스타일 규칙과 마디 자리로 본다.
 */
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { FakeGL, fake2d } from '../fakegl/fakegl';
import { sampleSkpBytes } from '../../src/app/sample';
import { installLocalization } from '../../src/app/i18n';
import { SkpViewerApp } from '../../src/app/app';
import { exportFileName } from '../../src/app/exportimage';
import type { ParseResult } from '../../src/app/protocol';
import type { SkpDoc } from '../../src/app/doc';
import type { MeasureToolResult } from '../../src/app/measure';
import type { RecentEntry } from '../../src/app/recent';

// ───────────────────────── 공격 글 ─────────────────────────

/** 10만 자 이름(메모리에서 한 번 — 태그 꼴 글을 품는다) */
const LONG = '<i>긴</i>'.repeat(12_500);
const RLO = '‮';
const P = {
  img: '<img src=x onerror=globalThis.__xss=1>',
  svg: '"><svg onload=globalThis.__xss=1>',
  js: 'javascript:globalThis.__xss=1',
  csv: '=HYPERLINK("http://x")',
  rlo: `${RLO}gpj.exe`,
  ctl: '제어\u0000\u0001\u0007\u001b\u001f\r\n\t끝',
  sur: '\uD800짝 없는\uDFFF',
} as const;
const NAMES: readonly string[] = Object.values(P);
const pick = (i: number): string => NAMES[i % NAMES.length]!;
/** 이름이 열쇠인 칸(재질·장면)은 두 바퀴째부터 차례를 붙여 겹치지 않게 */
const uniq = (i: number): string => (i < NAMES.length ? pick(i) : `${pick(i)} ${i}`);
/** 스크립트가 돌았다면 남길 흔적·파일 글이 들어가면 안 되는 속성 값의 표시 */
const MARK = /globalThis|__xss|HYPERLINK|javascript:/;

/** 구성 탭에서 고를 윗단계 노드(이름 = 방향 바꿈 글)·10만 자 이름 노드 */
let rloNode = -1;
let longNode = -1;

/** 해석 결과의 이름 칸에 공격 글을 넣는다(예제를 실제로 푼 결과 — 꼴은 그대로, 글만) */
function poison(res: ParseResult): void {
  const scene = res.scene;
  const m = scene.meta as Record<string, unknown>;
  m.modelName = P.svg;
  m.modelDescription = LONG;
  m.classifications = [P.csv, P.js];
  m.location = { city: P.img, country: P.rlo, georeferenced: false };
  if (m.style && typeof m.style === 'object') (m.style as Record<string, unknown>).name = P.svg;
  const tree = m.tree as { names: string[]; definitionNames: string[]; tagNames: string[]; parent: Int32Array };
  tree.names.forEach((_, i) => (tree.names[i] = pick(i)));
  tree.definitionNames.forEach((_, i) => (tree.definitionNames[i] = pick(i + 3)));
  tree.tagNames.forEach((_, i) => (tree.tagNames[i] = pick(i + 5)));
  const roots = [...tree.parent.keys()].filter((i) => tree.parent[i] === -1);
  [longNode, rloNode] = [roots[0]!, roots[1]!];
  tree.names[longNode] = LONG;
  tree.names[rloNode] = P.rlo;
  // 윗단계 목록 줄은 나무 노드와 같은 이름(윗단계 노드를 고르면 그 줄로 고른다 — doc.ts nodeSelection)
  for (const [i, o] of (m.outline as Record<string, unknown>[]).entries())
    Object.assign(o, { name: typeof o.node === 'number' && o.node >= 0 ? tree.names[o.node] : pick(i + 1), definition: pick(i + 2), tag: pick(i + 4) });
  (m.pages as Record<string, unknown>[]).forEach((p, i) => Object.assign(p, { name: uniq(i + 4), description: pick(i) }));
  const folders = m.tagFolders as Record<string, unknown>[];
  folders.forEach((f, i) => (f.name = pick(i + 2)));
  folders.push({ name: P.rlo, visible: true, parent: -1 });
  const tags = m.tagStats as Record<string, unknown>[];
  NAMES.forEach((name, k) => tags.push({ name, faces: 1, edges: 1, visible: true, folder: k % 2 ? folders.length - 1 : -1, lineStyle: pick(k + 1) }));
  (m.materialStats as Record<string, unknown>[]).forEach((x, i) => (x.name = uniq(i)));
  for (const k of ['texts', 'dimensions'] as const) (m[k] as Record<string, unknown>[] | undefined)?.forEach((t, i) => (t.text = pick(i + 1)));
  (m.sectionPlanes as Record<string, unknown>[] | undefined)?.forEach((s, i) => Object.assign(s, { name: pick(i + 4), tag: pick(i) }));
  const attrs = (m.attributes ??= []) as unknown[];
  attrs.push({ [P.img]: { [P.svg]: P.js, [P.csv]: 'https://example.com/?q=<b>', [P.rlo]: LONG, [P.ctl]: P.sur } });
  m.modelAttrs = attrs.length - 1;
  // 경고: 꾸러미 항목 이름(끝)·까닭 글 속 항목 이름(괄호 안 — 뒤에 앱 글 「)」)·파일 글만인 경고
  (scene.warnings ??= []).push(
    `재질 파일을 읽지 못했습니다: materials/${P.rlo}/material.xml`,
    `model.dat를 끝까지 풀지 못해 앞부분만 읽었습니다(ZIP 항목이 잘렸습니다: ${P.rlo})`,
    `스타일 파일을 읽지 못했습니다: ${P.img}`,
    P.csv,
  );
  const images = res.images as { materials?: { name: string }[]; scenes?: { name: string }[] } | undefined;
  images?.materials?.forEach((x, i) => (x.name = pick(i)));
  images?.scenes?.forEach((x, i) => (x.name = pick(i + 2)));
  res.notice = { title: ['꾸러미 항목 ', { file: P.rlo }, '을(를) 고쳐 읽었습니다'], text: [{ file: P.img }, ' — 앞부분만 읽었습니다'] };
}

// ───────────────────────── 해석 워커를 같은 스레드에서(retain262 꼴 — 다음 결과 하나에 공격 글을 넣는다) ─────────────────────────

let current: FakeParseWorker | null = null;
let poisonNext = false;
const scope = {
  onmessage: null as ((ev: MessageEvent) => unknown) | null,
  postMessage(data: unknown): void {
    const w = current;
    if (w) setTimeout(() => w.deliver(data), 0);
  },
};
/** 해석 워커 흉내(같은 스레드). 풀기·지문·손질 워커는 만들지 못한다(같은 스레드에서 하거나 화면에서 한다) */
class FakeParseWorker {
  onmessage: ((ev: MessageEvent) => void) | null = null;
  onerror: ((ev: ErrorEvent) => void) | null = null;
  private dead = false;
  constructor(url: URL | string) {
    if (!String(url).includes('parse.worker')) throw new Error('이 시험은 해석 워커만 흉내 낸다');
    current = this;
  }
  postMessage(data: unknown): void {
    if (this.dead) return;
    setTimeout(() => void scope.onmessage?.({ data } as MessageEvent), 0);
  }
  deliver(data: unknown): void {
    if (this.dead) return;
    const m = data as { type?: string; result?: ParseResult };
    if (m?.type === 'done' && m.result && poisonNext) {
      poisonNext = false;
      poison(m.result);
    }
    this.onmessage?.({ data } as MessageEvent);
  }
  terminate(): void {
    this.dead = true;
    if (current === this) current = null;
  }
}

// ───────────────────────── 실제 앱 ─────────────────────────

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
  viewer: ({ dispose(): void } & Record<string, unknown>) | null;
  measureTool: { dispose(): void } | null;
  busy: boolean;
  exportDialog: { isOpen: boolean } | null;
  panel: { rerender(): void };
  els: { busy: HTMLElement; busyTitle: HTMLElement; notice: HTMLElement; stSel: HTMLElement; docName: HTMLElement; sceneTabs: HTMLElement };
  ensureViewer(): Promise<boolean>;
  openFile(file: File): Promise<void>;
  setPanelOpen(on: boolean): void;
  onMeasure(m: MeasureToolResult | null): void;
  copyMeasure(which: number | 'all' | 'current'): void;
  recentRow(e: RecentEntry, now: number): HTMLElement;
  loadFailed(name: string, retry: () => unknown, error: unknown, key?: string): void;
}

const SAMPLE = sampleSkpBytes();
const skp = (name: string): File => new File([SAMPLE as BlobPart], name);
const CSS = readFileSync(resolve(__dirname, '../../src/app/styles.css'), 'utf8');
const undo: (() => void)[] = [];
/** 잡히지 않은 예외·약속 거부(process·창) */
const uncaught: string[] = [];
let app: Inner;
let dispose: (() => void) | undefined;
/** 만든 임시 주소의 Blob(그림 저장 덧그림 SVG 글을 읽는다) */
const blobs: Blob[] = [];
/** 클립보드에 쓴 글 */
const copied: string[] = [];
/** 섞은 글 칸(앱 글이 파일 글 뒤에 이어짐)의 그때 모습 — (라)에서 방향 바꿈 글자 자리를 본다 */
const spots = new Map<string, Element>();
/** 걸린 시간(ms) — 보고 */
const times: Record<string, number> = {};
/** 그림 저장 덧그림 SVG 글 */
const svgTexts: string[] = [];
let downloadName = '';

/** 보고 한 줄: 콘솔과 시험 meta */
function note(task: { meta: object }, line: string): void {
  const m = task.meta as Record<string, unknown>;
  m.filetext264 = [...((m.filetext264 as string[] | undefined) ?? []), line];
  console.info(`[264차] ${line}`);
}

/** Blob 글(jsdom Blob에는 text가 없을 수 있다 — FileReader로) */
const blobText = (b: Blob): Promise<string> =>
  new Promise((ok, fail) => {
    const fr = new FileReader();
    fr.onload = () => ok(String(fr.result));
    fr.onerror = () => fail(fr.error);
    fr.readAsText(b);
  });

/**
 * (가)·(나) 지금 문서 전체를 훑는다: on* 속성·스크립트를 돌릴 요소가 없고, 그림 src는 앱이 만든 blob 주소, 고리는 http·https,
 * style·href·src 값에 파일 글(표시 MARK)이 없고, 공격 글의 스크립트 흔적(globalThis.__xss)이 없다
 */
function scan(what: string): void {
  const bad: string[] = [];
  for (const el of document.body.querySelectorAll('*')) {
    for (const at of el.attributes) {
      if (/^on/i.test(at.name)) bad.push(`${el.localName}[${at.name}]`);
      if ((at.name === 'style' || at.name === 'href' || at.name === 'src' || at.name === 'xlink:href') && MARK.test(at.value)) bad.push(`${el.localName}[${at.name}]=${at.value.slice(0, 60)}`);
    }
    if (/^(script|iframe|object|embed|frame|base|meta|link)$/.test(el.localName)) bad.push(el.localName);
  }
  for (const img of document.body.querySelectorAll('img')) if (!img.getAttribute('src')?.startsWith('blob:')) bad.push(`img src=${img.getAttribute('src')}`);
  for (const a of document.body.querySelectorAll<HTMLAnchorElement>('a[href]')) if (!/^https?:$/.test(new URL(a.href).protocol)) bad.push(`a href=${a.getAttribute('href')}`);
  expect.soft(bad, `${what} — (가)(나) HTML로 풀린 파일 글·위험한 속성·주소 없음`).toEqual([]);
  expect.soft((globalThis as { __xss?: unknown }).__xss, `${what} — 공격 글의 스크립트가 돌지 않음`).toBeUndefined();
}

/** 패널 탭을 누른다 */
async function tab(k: string): Promise<void> {
  const b = document.querySelector<HTMLButtonElement>(`#ptab-${k}`);
  expect(b, `패널 「${k}」 탭`).toBeTruthy();
  b!.click();
  await settle();
}

/** 방향 바꿈 글자가 든 글 마디 */
function rloTexts(root: Node): Text[] {
  const out: Text[] = [];
  const w = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  for (let n = w.nextNode(); n; n = w.nextNode()) if ((n.nodeValue ?? '').includes(RLO)) out.push(n as Text);
  return out;
}

describe('264차: 실제 앱 — 파일에서 온 글은 글로만 들어가고 위험한 속성·주소가 없으며, 복사·그림 저장 글이 꼴을 지키고, 방향 바꿈 글자는 갇힌다', () => {
  beforeAll(async () => {
    // 앱이 기다리지 않고 받는 조각(탭 몸통·치수 끝 표시·속성 사전 칸·그림 저장·문맥 복구)을 미리 받아 둔다(ci-guard 5 — 모두 맨 위 곁효과 없음)
    await (await import('../../src/app/panel')).loadPanelTabs();
    for (const m of [import('../../src/app/dimmarks'), import('../../src/app/attrview'), import('../../src/app/exporter'), import('../../src/app/release')]) await m;
    // 해석 워커 모듈: 맨 위에서 self를 쥐므로(const ctx = self) 불러오는 동안만 self를 흉내 칸으로
    const selfDesc = Object.getOwnPropertyDescriptor(globalThis, 'self');
    Object.defineProperty(globalThis, 'self', { value: scope, configurable: true, writable: true });
    try {
      await import('../../src/worker/parse.worker');
    } finally {
      if (selfDesc) Object.defineProperty(globalThis, 'self', selfDesc);
      else Reflect.deleteProperty(globalThis, 'self');
    }
    expect(typeof scope.onmessage).toBe('function');
    vi.stubGlobal('Worker', FakeParseWorker);
    // jsdom Blob에는 arrayBuffer가 없다(해석기가 읽는다 — FileReader로)
    if (typeof Blob.prototype.arrayBuffer !== 'function') {
      Blob.prototype.arrayBuffer = function (this: Blob): Promise<ArrayBuffer> {
        return new Promise((ok, fail) => {
          const fr = new FileReader();
          fr.onload = () => ok(fr.result as ArrayBuffer);
          fr.onerror = () => fail(fr.error);
          fr.readAsArrayBuffer(this);
        });
      };
      undo.push(() => Reflect.deleteProperty(Blob.prototype, 'arrayBuffer'));
    }
    // 임시 주소(jsdom에 없다 — 문서의 견본·미리보기·그림 저장): 만든 Blob을 적는다
    const u = URL as unknown as Record<string, unknown>;
    const saved = [u.createObjectURL, u.revokeObjectURL];
    u.createObjectURL = (b: Blob): string => `blob:r264/${blobs.push(b)}`;
    u.revokeObjectURL = (): void => undefined;
    undo.push(() => ([u.createObjectURL, u.revokeObjectURL] = saved));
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
    // 클립보드(jsdom에 없다): 쓴 글을 적는다
    Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText: async (t: string) => void copied.push(t) } });
    undo.push(() => Reflect.deleteProperty(navigator, 'clipboard'));
    const onRejection = (r: unknown): void => void uncaught.push(`약속 거부: ${String(r)}`);
    const onException = (e: unknown): void => void uncaught.push(`예외: ${String(e)}`);
    const onWinError = (e: ErrorEvent): void => void uncaught.push(`창 오류: ${String(e.error ?? e.message)}`);
    const onWinRejection = (e: PromiseRejectionEvent): void => void uncaught.push(`창 약속 거부: ${String(e.reason)}`);
    process.on('unhandledRejection', onRejection);
    process.on('uncaughtException', onException);
    window.addEventListener('error', onWinError);
    window.addEventListener('unhandledrejection', onWinRejection);
    undo.push(() => {
      process.off('unhandledRejection', onRejection);
      process.off('uncaughtException', onException);
      window.removeEventListener('error', onWinError);
      window.removeEventListener('unhandledrejection', onWinRejection);
    });
    history.replaceState(null, '', '/opencad-skp/');
    const root = document.body.appendChild(document.createElement('div'));
    root.id = 'app';
    const s = new SkpViewerApp(root);
    s.mount();
    app = s as unknown as Inner;
    dispose = await installLocalization(root, (...x) => app.loadFailed(...x));
    expect(await app.ensureViewer()).toBe(true);
    await until(() => !!app.measureTool, '측정 도구를 만드는 중');
    await settle();
  });
  afterAll(() => {
    app?.measureTool?.dispose();
    app?.viewer?.dispose();
    dispose?.();
    document.body.innerHTML = '';
    history.replaceState(null, '', '/');
    for (const f of undo.splice(0).reverse()) f();
    vi.unstubAllGlobals();
    Reflect.deleteProperty(globalThis, '__xss');
  });

  it('(가)(나)(다) 공격 글 이름의 문서를 열어 패널 탭·장면 탭·상태 막대·알림·최근 문서 줄·복사·그림 저장을 다 열어도 글로만 들어가고 위험한 속성이 없으며 복사·그림 저장 글이 꼴을 지킨다', async ({ task }) => {
    const a = app;
    const errs = uncaught.length;
    const quiet = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    try {
      // 열지 못한 파일(SKP가 아님): 이름이 든 알림(「"이름" 파일을 열지 못했습니다」)
      await a.openFile(new File([new TextEncoder().encode('not a sketchup file')], `${P.img}${P.rlo}.skp`));
      await until(() => !a.busy && !a.els.notice.hidden, '열지 못한 파일의 알림을');
      await settle();
      expect.soft(a.els.notice.textContent, '열지 못한 파일 알림에 이름이 글로').toContain(P.img);
      spots.set('열지 못한 파일 알림', a.els.notice.cloneNode(true) as Element);
      scan('열지 못한 파일 알림');

      // 공격 글 문서: 여는 중 덮개 제목(「이름 여는 중…」)부터
      poisonNext = true;
      const name = `${P.svg}${P.rlo}.skp`;
      const t0 = performance.now();
      const opening = a.openFile(skp(name));
      spots.set('여는 중 덮개 제목', a.els.busyTitle.cloneNode(true) as Element);
      await opening;
      await until(() => a.doc?.name === name && !a.busy, '공격 글 문서를 여는 중');
      await settle();
      times['열기'] = performance.now() - t0;
      const d = a.doc!;
      expect(d.tree, '나무(예제)').toBeTruthy();
      expect.soft([d.tree!.names[longNode], d.tree!.names[rloNode], d.modelName, d.modelDescription === LONG], '공격 글이 문서에').toEqual([LONG, P.rlo, P.svg, true]);
      // 해석기 알림(꾸러미 항목 이름) — 뒤에 앱 글
      spots.set('해석기 알림', a.els.notice.cloneNode(true) as Element);
      // 342차: 문서 제목·최근 문서 ✕ 이름(속성 글 — CSS로 못 가둠)은 가둘 이름을 FSI(U+2068)…PDI(U+2069)로 감싼다(filetext.ts isolateText — bidi342)
      const iso = `${String.fromCharCode(0x2068)}${name}${String.fromCharCode(0x2069)}`;
      expect.soft([a.els.docName.textContent, document.title.startsWith(`${iso} - `)], '제목 막대·문서 제목에 이름이 글로(제목은 가둠)').toEqual([name, true]);
      expect.soft(a.els.sceneTabs.textContent, '장면 탭 줄에 장면 이름이 글로').toContain(P.rlo);
      scan('연 뒤(제목 막대·장면 탭·해석기 알림)');

      // 패널: 태그·재질(처음 탭)
      let t = performance.now();
      a.setPanelOpen(true);
      await settle();
      times['태그·재질 탭'] = performance.now() - t;
      const body = document.querySelector<HTMLElement>('.panel')!;
      expect.soft([P.img, P.svg, P.csv, P.ctl, P.sur].filter((x) => !body.textContent!.includes(x)), '태그·재질 탭에 공격 글이 글로').toEqual([]);
      scan('태그·재질 탭');
      // 구성(나무) — 10만 자 이름 줄
      t = performance.now();
      await tab('outline');
      times['구성 탭'] = performance.now() - t;
      const longRow = document.querySelector<HTMLElement>(`[data-node="${longNode}"]`);
      expect.soft([longRow?.querySelector('.name')?.textContent?.startsWith(LONG), longRow?.title.startsWith(LONG)], '10만 자 이름 줄(글·풀이)').toEqual([true, true]);
      scan('구성 탭(나무)');
      // 찾기(경로 줄)
      d.outlineQuery = '<img';
      a.panel.rerender();
      await settle();
      expect.soft(document.querySelectorAll('.search-row').length, '찾은 줄').toBeGreaterThan(0);
      scan('구성 탭(찾기)');
      d.outlineQuery = '';
      a.panel.rerender();
      await settle();
      // 선택(고른 것 없음 — 모형·속성 사전), 전체 값 보기(긴 값)
      t = performance.now();
      await tab('entity');
      await until(() => !!document.querySelector('.attr-dict'), '속성 사전 칸을');
      for (const more of document.querySelectorAll<HTMLButtonElement>('.attr-more')) more.click();
      await until(() => !!document.querySelector('textarea.attr-full'), '전체 값 칸을');
      await settle();
      times['선택 탭(속성 사전)'] = performance.now() - t;
      const full = [...document.querySelectorAll<HTMLTextAreaElement>('textarea.attr-full')].map((x) => x.value);
      expect.soft(full.includes(LONG), '전체 값 칸에 10만 자 값 그대로').toBe(true);
      const dict = document.querySelector('.attr-dict')!;
      expect.soft([P.img, P.svg, P.js, P.csv].filter((x) => !dict.textContent!.includes(x)), '속성 사전 이름·열쇠·값(주소 꼴 값도 글 — 고리 없음)').toEqual([]);
      expect.soft(dict.querySelectorAll('a').length, '속성 사전 값은 고리로 만들지 않음').toBe(0);
      scan('선택 탭(모형·속성 사전)');
      // 구성 탭에서 방향 바꿈 이름 줄을 고른다 — 상태 막대·아래 띠「고른 것」·선택 탭
      await tab('outline');
      document.querySelector<HTMLElement>(`[data-node="${rloNode}"]`)!.click();
      await settle();
      expect.soft(d.selection, '고른 것').not.toBeNull();
      spots.set('상태 막대 고른 것', a.els.stSel.cloneNode(true) as Element);
      spots.set('패널 아래 띠 고른 것', document.querySelector('.pfoot')!.cloneNode(true) as Element);
      scan('고른 뒤(상태 막대·아래 띠)');
      await tab('entity');
      scan('선택 탭(고른 것)');
      // 정보(파일·장소·장면·경고)
      t = performance.now();
      await tab('info');
      times['정보 탭'] = performance.now() - t;
      const warns = document.querySelector('ul.warns');
      expect.soft(warns?.textContent, '정보 탭 경고에 꾸러미 항목 이름').toContain(P.rlo);
      if (warns) spots.set('정보 탭 경고', warns.cloneNode(true) as Element);
      expect.soft([P.img, P.rlo, P.csv, P.js].filter((x) => !document.querySelector('.panel')!.textContent!.includes(x)), '정보 탭(장소·분류·장면)에 공격 글이 글로').toEqual([]);
      scan('정보 탭');

      // 최근 문서 줄(파일 이름)
      const row = a.recentRow({ id: `${name}:1`, name, size: 1, time: Date.now() }, Date.now());
      document.body.append(row);
      expect.soft([row.querySelector('.recent-name')?.textContent, row.querySelector('.recent-del')?.getAttribute('aria-label')?.endsWith(`: ${iso}`)], '최근 문서 줄 — 글·이름 속성(속성은 가둠)').toEqual([name, true]);
      scan('최근 문서 줄');
      row.remove();

      // (다) 복사: 측정 기록(음수 성분 포함) — 표 꼴이 아니고 칸 머리가 수식 글자가 아님, 파일 글 없음
      a.onMeasure({ kind: 'tape', a: [0, 0, 0], b: [1000, 0, 0], distance: 1000, dx: 1000, dy: 0, dz: 0 });
      a.onMeasure({ kind: 'tape', a: [1000, 0, 0], b: [0, -500, 0], distance: 1118, dx: -1000, dy: -500, dz: 0 });
      a.copyMeasure('all');
      await until(() => copied.length > 0, '복사를');
      await settle();
      const lines = copied[0]!.split('\n');
      expect.soft(lines.length, '복사한 줄 수(측정 기록 둘)').toBe(2);
      expect.soft(lines.filter((l) => /^[=+\-@\t\r]/.test(l) || l.includes('\t')), '(다) 표 꼴(탭 나눔)이 아니고 줄 머리가 수식 글자(= + - @ 탭 CR)가 아님').toEqual([]);
      expect.soft(NAMES.filter((x) => copied[0]!.includes(x)), '(다) 복사 글에 파일 글 없음(측정 값만)').toEqual([]);

      // (다) 그림 저장(PNG — 덧그림 SVG는 XMLSerializer로 그림에 합친다): 내려받기 이름은 문서 이름 + .png
      const v = a.viewer!;
      v.toBlob = () => Promise.resolve(new Blob([new Uint8Array(8)], { type: 'image/png' }));
      const bitmap = Object.getOwnPropertyDescriptor(globalThis, 'createImageBitmap');
      Object.defineProperty(globalThis, 'createImageBitmap', { configurable: true, writable: true, value: async () => ({ width: 4, height: 3, close() {} }) });
      const toBlob = HTMLCanvasElement.prototype.toBlob;
      HTMLCanvasElement.prototype.toBlob = function (this: HTMLCanvasElement, cb: BlobCallback) {
        setTimeout(() => cb(new Blob([new Uint8Array(8)], { type: 'image/png' })), 0);
      } as typeof toBlob;
      const click = HTMLAnchorElement.prototype.click;
      HTMLAnchorElement.prototype.click = function (this: HTMLAnchorElement) {
        downloadName = this.download;
      };
      const timers = vi.spyOn(globalThis, 'setTimeout');
      const made = blobs.length;
      try {
        document.querySelector<HTMLButtonElement>('button.tbtn[aria-label="그림 저장"]')!.click();
        await until(() => !!document.querySelector('.export-dialog'), '그림 저장 상자가 열리기를');
        await settle();
        scan('그림 저장 상자');
        const png = [...document.querySelectorAll<HTMLButtonElement>('.export-dialog .ex-acts button')].find((x) => (x.textContent ?? '').includes('PNG 저장'))!;
        png.click();
        await until(() => !!downloadName, 'PNG 저장을');
        await settle();
        // 4초 뒤 거두기는 기다리지 않고 부르고 진짜 시계는 끈다(가짜 주소를 되돌린 뒤 돌지 않게)
        for (const [i, c] of timers.mock.calls.entries())
          if (c[1] === 4000) {
            (c[0] as unknown as () => void)();
            clearTimeout(timers.mock.results[i]!.value as ReturnType<typeof setTimeout>);
          }
      } finally {
        timers.mockRestore();
        HTMLAnchorElement.prototype.click = click;
        HTMLCanvasElement.prototype.toBlob = toBlob;
        if (bitmap) Object.defineProperty(globalThis, 'createImageBitmap', bitmap);
        else Reflect.deleteProperty(globalThis, 'createImageBitmap');
        delete v.toBlob;
      }
      expect.soft(downloadName, '(다) 내려받기 이름 = exportFileName(282차: 앱이 safeFileStem으로 다듬은 문서 이름 + .png — exportname282)').toBe(exportFileName(name, false, false));
      // 인쇄 쪽 머리(「이름 · 날짜」 — 이름 뒤에 앱이 쓴 날짜): 상자를 다시 열어 「인쇄」
      v.toBlob = () => Promise.resolve(new Blob([new Uint8Array(8)], { type: 'image/png' }));
      Object.defineProperty(globalThis, 'createImageBitmap', { configurable: true, writable: true, value: async () => ({ width: 4, height: 3, close() {} }) });
      HTMLCanvasElement.prototype.toBlob = function (this: HTMLCanvasElement, cb: BlobCallback) {
        setTimeout(() => cb(new Blob([new Uint8Array(8)], { type: 'image/png' })), 0);
      } as typeof toBlob;
      const print = vi.spyOn(window, 'print').mockImplementation(() => undefined);
      const later = vi.spyOn(globalThis, 'setTimeout');
      try {
        document.querySelector<HTMLButtonElement>('button.tbtn[aria-label="그림 저장"]')!.click();
        await until(() => !!document.querySelector('.export-dialog'), '그림 저장 상자가 다시 열리기를');
        [...document.querySelectorAll<HTMLButtonElement>('.export-dialog .ex-acts button')].find((x) => (x.textContent ?? '').includes('인쇄'))!.click();
        await until(() => !!document.querySelector('.print-sheet .print-cap'), '인쇄 쪽을');
        const cap = document.querySelector('.print-sheet .print-cap')!;
        expect.soft(cap.textContent?.startsWith(`${name} · `), '인쇄 쪽 머리 — 이름 그대로·뒤에 날짜').toBe(true);
        spots.set('인쇄 쪽 머리', cap.cloneNode(true) as Element);
        scan('인쇄 쪽');
        // 인쇄 끝(afterprint)으로 쪽을 거두고, afterprint가 오지 않는 브라우저를 위한 60초 뒤 거두기는 진짜 시계에서 끈다
        window.dispatchEvent(new Event('afterprint'));
        for (const [i, c] of later.mock.calls.entries()) if (c[1] === 60_000) clearTimeout(later.mock.results[i]!.value as ReturnType<typeof setTimeout>);
        expect.soft(document.querySelector('.print-sheet'), '인쇄 끝에 쪽을 거둠').toBeNull();
        await settle();
      } finally {
        later.mockRestore();
        print.mockRestore();
        HTMLCanvasElement.prototype.toBlob = toBlob;
        if (bitmap) Object.defineProperty(globalThis, 'createImageBitmap', bitmap);
        else Reflect.deleteProperty(globalThis, 'createImageBitmap');
        delete v.toBlob;
      }
      for (const b of blobs.slice(made)) if (b.type === 'image/svg+xml') svgTexts.push(await blobText(b));
      for (const s of svgTexts) {
        // jsdom XMLSerializer는 앱이 단 xmlns(exporter.ts drawOverlaySvg)를 이름공간 선언과 함께 한 번 더 쓴다(DOM Parsing 명세 그대로 — 브라우저는 같은 값이면 한 번만) — 그 하나만 모아 XML로 읽는다
        const svg = new DOMParser().parseFromString(s.replace(/^(<svg[^>]*?) xmlns="http:\/\/www\.w3\.org\/2000\/svg"([^>]*? xmlns="http:\/\/www\.w3\.org\/2000\/svg")/, '$1$2'), 'image/svg+xml');
        expect.soft([svg.querySelector('parsererror'), [...svg.querySelectorAll('*')].some((el) => [...el.attributes].some((at) => /^on/i.test(at.name))), NAMES.some((x) => s.includes(x))], '(다) 덧그림 SVG — 바른 XML·on* 없음·파일 글 없음').toEqual([null, false, false]);
      }
      scan('그림 저장 뒤');
      note(task, `걸린 시간(ms): ${Object.entries(times).map(([k, ms]) => `${k} ${ms.toFixed(0)}`).join(' · ')} · 덧그림 SVG ${svgTexts.length}개`);
    } finally {
      quiet.mockRestore();
    }
    expect(uncaught.slice(errs), '(가) 잡히지 않은 예외·약속 거부 없음').toEqual([]);
  });

  it('(라) 앱 글이 뒤에 이어지는 섞은 글 칸에서 방향 바꿈 글자는 파일 글 묶음(span[translate="no"]) 안이고 그 묶음은 방향을 가두며(unicode-bidi: isolate), 10만 자·제어 문자·짝 없는 서로게이트로 멈추지 않는다', () => {
    // 264차 고침: 파일 글 묶음의 방향 가두기(styles.css) — 없으면 이름의 U+202E가 문단 끝까지(뒤에 이은 앱 글까지) 방향을 뒤집는다
    expect.soft(/^\[translate='no'\] \{\n {2}unicode-bidi: isolate;\n\}/m.test(CSS), "styles.css — 파일 글 묶음 [translate='no']에 unicode-bidi: isolate").toBe(true);
    expect([...spots.keys()], '섞은 글 칸을 다 봤음').toEqual(['열지 못한 파일 알림', '여는 중 덮개 제목', '해석기 알림', '상태 막대 고른 것', '패널 아래 띠 고른 것', '정보 탭 경고', '인쇄 쪽 머리']);
    for (const [what, el] of spots) {
      const texts = rloTexts(el);
      expect.soft(texts.length, `${what} — 방향 바꿈 글자가 든 파일 글`).toBeGreaterThan(0);
      expect.soft(texts.filter((n) => !n.parentElement?.matches('span[translate="no"]')).map((n) => n.parentElement?.outerHTML.slice(0, 80)), `${what} — 방향 바꿈 글자는 파일 글 묶음 안`).toEqual([]);
      // 그 묶음 뒤에 앱 글이 이어진다(가두지 않으면 그 글까지 뒤집힌다 — 이 칸이 고침의 과녁)
      expect.soft(texts.some((n) => !!n.parentElement?.nextSibling?.textContent?.trim()), `${what} — 파일 글 묶음 뒤에 앱 글`).toBe(true);
    }
    // 10만 자·제어 문자·짝 없는 서로게이트: 글 그대로 화면에(바꾸거나 자르지 않음 — 나무 줄·모형 설명은 통째, 속성 값은 2,000자에서 줄이고 전체 값 칸에 통째)
    const all = document.body.textContent ?? '';
    expect.soft([all.includes(LONG), all.includes(P.ctl), all.includes(P.sur)], '긴 이름·제어 문자·짝 없는 서로게이트가 글 그대로').toEqual([true, true, true]);
    expect.soft(times['열기'], '10만 자 이름이 든 문서 열기(마감 5초 안 — 멈추지 않음)').toBeLessThan(5_000);
    expect(uncaught, '(가) 잡히지 않은 예외·약속 거부 없음').toEqual([]);
  });
});
