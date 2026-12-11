// @vitest-environment jsdom
/**
 * 343차 (A): 보이지 않는 글자 감사(NC 329차와 같은 주제 — 표 .runtime/r343/invisible-table.md).
 * ㉠ 앱이 화면에만 쓰려고 붙이는 보이지 않는 글자(342차 isolateText·bidiEdges의 FSI U+2068·PDI U+2069, 섞은 글 자리 글자 U+E000~)가 값으로 새지 않는지:
 *    그림 저장 내려받기·공유 이름, 최근 문서 기록(이름·id)과 ✕ 지우기 열쇠, 언어를 바꿨다 되돌린 뒤 document.title(제목을 다시 읽어 쓰는 번역층 — 가둠 글자가 쌓이지 않음),
 *    찾기 — 나무 줄·찾은 줄 이름 마디의 글(사람이 골라 복사하는 글)을 찾기 칸에 넣으면 그 줄을 찾는다(고친 것: search.ts normalizeQuery가 앞끝 FSI·뒤끝 PDI만 벗김).
 *    이름 넷은 342차 bidi342와 같다(① 아랍 글자 ② U+202E ③ 닫지 않은 U+2067 ④ 짝 없는 U+2069 뒤 U+202E) — 파일 이름 속 원래 글자는 사용자 자료라 셈 밖.
 * ㉡ 파일 이름에 든 보이지 않는 글자(뒤 U+200B·뒤 빈칸·앞 U+FEFF·가운데 U+00AD·U+200B뿐·U+200D만 다른 둘)로 실제 열기 길(openFile → 해석 워커 — 같은 스레드 흉내,
 *    reopen287 꼴)을 지나 열리는지(SKP 앱은 이름이 아니라 내용으로 가린다), 문서 이름·최근 문서는 원문 그대로인지, 그림 저장 이름이 확장자를 떼는지.
 *    결정 거리(보이지 않는 글자만 다른 이름을 같게 볼지·찾기가 건너뛸지·보이지 않는 글자뿐인 이름을 빈 이름으로 볼지)는 단언하지 않는다.
 * 보이지 않는 글자는 모두 String.fromCharCode로(공용 규칙 15번), 기다림은 조건과 마감 시간(13번), 파일 끝에 시계·가짜를 되돌린다(18·19번).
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
import { exportFileName } from '../../src/app/exportimage';
import { bidiEdges, isolateText } from '../../src/app/filetext';
import { RecentStore, recentId, type RecentBackend, type RecentEntry } from '../../src/app/recent';
import { normalizeQuery } from '../../src/app/search';
import { fastClosest } from './fast-closest';

// 366차(시간만 — 시험·단언 그대로): 이 파일 동안만 jsdom closest를 matches 오르기로 하고 같은 DOM 판 동안 답을 기억한다(언어를 바꿨다 되돌릴 때 번역층이
// 글 마디마다 부르는 closest의 선택자 다시 풀기 — 275·276·279차 uilang 꼴, tests/app/fast-closest.ts)
fastClosest({ memo: true });

const ROOT = resolve(__dirname, '../..');
const read = (f: string): string => readFileSync(join(ROOT, f), 'utf8');
const C = (...c: number[]): string => String.fromCharCode(...c);
const FSI = C(0x2068);
const PDI = C(0x2069);
/** 앱이 붙이는 표시 글자(가둠 LRI·RLI·FSI·PDI, 섞은 글 자리 U+E000~U+F8FF) — 앱이 다듬어 만든 값(그림 저장 이름)에 있으면 안 된다 */
const MARKS = new RegExp(`[${C(0x2066)}-${C(0x2069)}${C(0xe000)}-${C(0xf8ff)}]`);
const count = (s: string, c: string): number => s.split(c).length - 1;
/** ㉠ 이름 넷(bidi342와 같음) */
const NAMES: [string, string][] = [
  ['① 오른쪽 글자', `${C(0x645, 0x62b, 0x627, 0x644)}.skp`],
  ['② U+202E', `a${C(0x202e)}gnp.skp`],
  ['③ 닫지 않은 U+2067', `x${C(0x2067)}y.skp`],
  ['④ 짝 없는 U+2069 뒤 U+202E', `x${C(0x2069, 0x202e)}y.skp`],
];
/** ㉡ 보이지 않는 글자가 든 파일 이름: [갈래, 이름, 확장자가 있는 이름인지] */
const HIDDEN: [string, string, boolean][] = [
  ['뒤 U+200B', `a.skp${C(0x200b)}`, true],
  ['뒤 빈칸', 'a.skp ', true],
  ['앞 U+FEFF', `${C(0xfeff)}a.skp`, true],
  ['가운데 U+00AD', `a${C(0xad)}b.skp`, true],
  ['U+200B뿐', C(0x200b), false],
  ['U+200D만 다른 둘 — 보통', 'a.skp', true],
  ['U+200D만 다른 둘 — U+200D', `a${C(0x200d)}.skp`, true],
];

// ───────────────────────── (가) 함수·소스 ─────────────────────────

/** 값 자리(내려받기·공유·복사·주소·최근 문서·저장·정렬·찾기) — 이 꼴이 든 줄에 표시 글자 함수가 함께 있으면 표시 글자가 값으로 간다 */
const SINK = /\.download\s*=|downloadBlob\(|new File\(|navigator\.share\(|copyText\(|writeText\(|replaceState\(|pushState\(|recentId\(|localeCompare\(|nameOrder\(|setItem\(|\.put\(|normalizeQuery\(|search(?:Tree|Outline)\(|recent\.(?:add|remove|open)\(/;
const DISPLAY = /\b(?:isolateText|bidiEdges|uiName|mixText|statusTitle|keyPickName)\(/;

describe('343차 (가) 함수·소스 — 표시 글자 함수가 값 자리에 닿지 않음, 찾는 글은 앱이 붙인 앞뒤 가둠 글자를 벗김', () => {
  it('src/app 값 자리 줄에 표시 글자 함수 0 · 그림 저장 이름에 표시 글자 0 · 화면 이름 글(isolateText·bidiEdges)로 찾아도 원문 이름과 같은 찾는 글', () => {
    const bad: string[] = [];
    for (const f of readdirSync(join(ROOT, 'src/app')).filter((x) => x.endsWith('.ts'))) {
      read(`src/app/${f}`)
        .split('\n')
        .forEach((l, i) => {
          if (!/^\s*(?:\/\/|\*|\/\*)/.test(l) && SINK.test(l) && DISPLAY.test(l)) bad.push(`src/app/${f}:${i + 1} — 값 자리에 표시 글자 함수: ${l.trim().slice(0, 90)}`);
        });
    }
    for (const [label, name] of NAMES) {
      for (const [ratio, clear] of [
        [false, false],
        [true, true],
      ] as const) {
        const out = exportFileName(name, ratio, clear);
        if (MARKS.test(out)) bad.push(`${label}: 그림 저장 이름에 가둠·자리 글자`);
      }
      // 사람이 화면 이름 마디를 골라 복사한 글(속성·마디 isolateText, 섞은 글 마디 bidiEdges)과 앞뒤 빈칸
      for (const [how, shown] of [
        ['isolateText', isolateText(name)],
        ['bidiEdges', bidiEdges(name)],
        ['isolateText + 빈칸', ` ${isolateText(name)} `],
      ] as const) {
        if (normalizeQuery(shown) !== normalizeQuery(name)) bad.push(`${label}: ${how} 글로 찾는 글이 원문과 다름(앞 FSI ${count(normalizeQuery(shown), FSI)}·뒤 PDI ${count(normalizeQuery(shown), PDI)})`);
      }
    }
    // 343차는 앞뒤 끝만 벗기고 글 속 가둠 글자·다른 보이지 않는 글자는 그대로 뒀다(같게 볼지는 결정 거리). 501차가 그 결정 거리를 근거로 풂 — 찾기는 기본 무시 글자
    // (Default_Ignorable_Code_Point — 가둠 글자·U+200B 포함)를 어디서든 건너뜀(W3C Character Model: String Matching §2.9·Firefox 82 찾기, tests/app/invisible501.test.ts)
    for (const [s, want] of [
      [`a${FSI}b${PDI}c`, 'abc'],
      [`${PDI}ab`, 'ab'],
      [`ab${FSI}`, 'ab'],
      [`a${C(0x200b)}b`, 'ab'],
      [`${C(0x200b)}ab`, 'ab'],
    ] as const)
      if (normalizeQuery(s) !== want) bad.push(`글자 ${[...s].length}개 글 — 기본 무시 글자를 건너뛰지 않음`);
    // ㉡ 그림 저장 이름(실제 앱은 (나) ㉠에서 exportFileName(문서 이름 원문)을 쓰는 것을 본다): 확장자 뒤·앞의 보이지 않는 글자가 있어도 확장자를 떼고 .png
    for (const [label, name, ext] of HIDDEN) {
      const out = exportFileName(name, false, false);
      if (!out.endsWith('.png') || (ext && /\.skp/i.test(out)) || MARKS.test(out)) bad.push(`㉡ ${label}: 그림 저장 이름이 확장자를 떼지 못함(${[...out].length}글자)`);
    }
    expect(bad, bad.join('\n')).toEqual([]);
  });
});

// ───────────────────────── (나) 실제 앱 틀 ─────────────────────────

/** 시험 도우미·워커 흉내가 쓰는 시계(아래 시계 장부 밖) */
const realTimeout = setTimeout;
/** 해석 워커 모듈의 self 흉내(같은 스레드 — reopen287 꼴): 모듈이 onmessage를 달고 postMessage로 답한다 */
let parser: FakeWorker | null = null;
const scope = {
  onmessage: null as ((ev: MessageEvent) => unknown) | null,
  postMessage(data: unknown): void {
    const w = parser;
    if (w) realTimeout(() => w.deliver(data), 0);
  },
};
class FakeWorker {
  onmessage: ((ev: MessageEvent) => void) | null = null;
  onerror: ((ev: Event) => void) | null = null;
  onmessageerror: ((ev: Event) => void) | null = null;
  constructor(url: URL | string) {
    // 풀기·지문 워커는 만들지 못한다(해석 워커 모듈이 같은 스레드에서 푼다 — 작은 예제는 지문 워커를 따로 두지 않는다)
    if (!String(url).includes('parse.worker')) throw new Error('이 시험은 해석 워커만 흉내 낸다');
    parser = this;
  }
  postMessage(data: unknown): void {
    if (parser === this) realTimeout(() => void scope.onmessage?.({ data } as MessageEvent), 0);
  }
  deliver(data: unknown): void {
    if (parser === this) this.onmessage?.({ data } as MessageEvent);
  }
  terminate(): void {
    if (parser === this) parser = null;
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
      await new Promise((r) => realTimeout(r, 0));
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
  viewer: ({ dispose(): void; toBlob?: () => Promise<Blob> } & Record<string, unknown>) | null;
  measureTool: { dispose(): void } | null;
  exportDialog: { close(): void } | null;
  recent: RecentStore;
  els: { busy: HTMLElement };
  panel: { show(d: SkpDoc | null): void };
  ensureViewer(): Promise<boolean>;
  openFile(file: File): Promise<boolean>;
  setDoc(d: SkpDoc): Promise<void>;
  setPanelOpen(on: boolean): void;
  stopSlideshow(): void;
}

const SAMPLE = sampleSkpBytes(undefined, (s) => s);

/** 메모리 최근 문서 바탕(embed305 꼴): 줄과 바이트를 따로 */
const rows = new Map<string, RecentEntry>();
function memBackend(): RecentBackend {
  const bytes = new Map<string, Blob>();
  return {
    entries: async () => [...rows.values()].map((e) => ({ ...e })),
    put: async (e: RecentEntry, d: Blob | ArrayBuffer) => {
      rows.set(e.id, { ...e });
      bytes.set(e.id, d instanceof Blob ? d : new Blob([d]));
    },
    touch: async (e: RecentEntry) => void rows.set(e.id, { ...e }),
    data: async (id: string) => bytes.get(id) ?? null,
    dataKeys: async () => [...bytes.keys()],
    remove: async (ids: readonly string[]) => {
      for (const id of ids) {
        rows.delete(id);
        bytes.delete(id);
      }
    },
    clear: async () => {
      rows.clear();
      bytes.clear();
    },
  };
}

/** 예제 장면의 윗단계 그룹과 그 첫 자식 이름을 이 이름으로(bidi342 docNamed 꼴 — 나무 줄·찾은 줄) */
function docNamed(name: string): { d: SkpDoc; root: number } {
  const scene = skpToScene(SAMPLE, { name, outline: true });
  const tree = (scene.meta as unknown as Record<string, unknown>).tree as { names: string[]; parent: Int32Array };
  const root = [...tree.parent.keys()].find((i) => tree.parent[i] === -1 && tree.parent.includes(i))!;
  tree.names[root] = name;
  tree.names[tree.parent.indexOf(root)] = name;
  return { d: createDoc(name, SAMPLE.length, { scene, ms: 12 }), root };
}

const undo: (() => void)[] = [];
const uncaught: unknown[] = [];
const onError = (e: Event): void => void uncaught.push((e as ErrorEvent).error ?? (e as PromiseRejectionEvent).reason ?? e);
const spies: { mock: { results: { type: string; value: unknown }[] }; mockRestore(): void }[] = [];
/** 내려받기(a[download] 누름)와 공유(navigator.share)가 받은 것 */
const downloads: string[] = [];
const shares: { file: string; title: string | undefined }[] = [];
let a: Inner;
let dispose: (() => void) | undefined;

/** 실제 열기 길로 연다(기다리지 않고 열고 — 열기는 그림 틀 한 번을 기다린다) — 열린 문서와 최근 문서 기록까지 */
async function open(name: string): Promise<SkpDoc> {
  const before = a.doc;
  const going = a.openFile(new File([SAMPLE as BlobPart], name));
  await until(() => !!a.doc && a.doc !== before && a.els.busy.hidden === true, `${JSON.stringify(name)} 여는 중`);
  expect(await going, `${JSON.stringify(name)} — 열림`).toBe(true);
  await until(() => rows.has(recentId(name, SAMPLE.length)), `${JSON.stringify(name)} — 최근 문서 기록`);
  await settle();
  return a.doc!;
}
/** 도구 막대 「그림 저장」 상자에서 버튼(label)을 누르고 done이 설 때까지(exportname282 꼴) */
async function exportBy(label: string, done: () => boolean, what: string): Promise<void> {
  if (!document.querySelector('.export-dialog')) document.querySelector<HTMLButtonElement>('button.tbtn[aria-label="그림 저장"]')!.click();
  await until(() => !!document.querySelector('.export-dialog'), `${what} — 그림 저장 상자`);
  const b = [...document.querySelectorAll<HTMLButtonElement>('.export-dialog .ex-acts button')].find((x) => (x.textContent ?? '').includes(label));
  expect(b, `${what} — 「${label}」 버튼`).toBeTruthy();
  b!.click();
  await until(done, `${what} — 「${label}」 끝`);
  await settle();
}
/** 공용 언어 메뉴로 바꾼다(사전을 받은 뒤 html lang까지 — titlelang252 꼴) */
async function choose(code: string): Promise<void> {
  document.querySelector<HTMLButtonElement>(`.language-list [data-language="${code}"]`)!.click();
  await until(() => document.documentElement.lang === code, `${code} 화면`);
  await settle();
}

beforeAll(async () => {
  // 공용 규칙 18번: 이 파일이 건 앱 시계를 끝에 모두 끈다(되돌리기 1초 셈 등 — 19번 공용 설정과 함께)
  for (const host of new Set<object>([globalThis, window])) spies.push(vi.spyOn(host as typeof globalThis, 'setTimeout'), vi.spyOn(host as typeof globalThis, 'setInterval'));
  // 앱이 기다리지 않고 받는 조각을 미리 받아 둔다(ci-guard 5 — reopen287·exportname282와 같은 모듈, 맨 위 곁효과 없음)
  await (await import('../../src/app/panel')).loadPanelTabs();
  for (const m of [import('../../src/app/measure'), import('../../src/app/dimmarks'), import('../../src/app/release'), import('../../src/app/attrview'), import('../../src/app/exporter')]) await m;
  // 해석 워커 모듈: 맨 위에서 self를 쥐므로 불러오는 동안만 self를 흉내 칸으로(reopen287 꼴)
  const selfDesc = Object.getOwnPropertyDescriptor(globalThis, 'self');
  Object.defineProperty(globalThis, 'self', { value: scope, configurable: true, writable: true });
  try {
    await import('../../src/worker/parse.worker');
  } finally {
    if (selfDesc) Object.defineProperty(globalThis, 'self', selfDesc);
    else Reflect.deleteProperty(globalThis, 'self');
  }
  expect(typeof scope.onmessage).toBe('function');
  vi.stubGlobal('Worker', FakeWorker);
  // jsdom Blob에는 arrayBuffer가 없다(해석기가 읽는다)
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
  vi.stubGlobal(
    'ResizeObserver',
    class {
      observe(): void {}
      unobserve(): void {}
      disconnect(): void {}
    },
  );
  vi.stubGlobal('matchMedia', (media: string) => ({ matches: false, media, onchange: null, addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {}, dispatchEvent: () => true }));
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
  // 캔버스 toBlob·그림 풀기·임시 주소(jsdom에 없다 — exportname282 꼴)
  const toBlob = HTMLCanvasElement.prototype.toBlob;
  HTMLCanvasElement.prototype.toBlob = function (this: HTMLCanvasElement, cb: BlobCallback) {
    realTimeout(() => cb(new Blob([new Uint8Array(8)], { type: 'image/png' })), 0);
  } as typeof toBlob;
  undo.push(() => (HTMLCanvasElement.prototype.toBlob = toBlob));
  const bitmap = Object.getOwnPropertyDescriptor(globalThis, 'createImageBitmap');
  Object.defineProperty(globalThis, 'createImageBitmap', { configurable: true, writable: true, value: async () => ({ width: 4, height: 3, close() {} }) });
  undo.push(() => (bitmap ? Object.defineProperty(globalThis, 'createImageBitmap', bitmap) : Reflect.deleteProperty(globalThis, 'createImageBitmap')));
  const u = URL as unknown as Record<string, unknown>;
  const saved = [u.createObjectURL, u.revokeObjectURL];
  let made = 0;
  u.createObjectURL = (): string => `blob:r343/${++made}`;
  u.revokeObjectURL = (): void => {};
  undo.push(() => ([u.createObjectURL, u.revokeObjectURL] = saved));
  if (typeof HTMLImageElement.prototype.decode !== 'function') {
    HTMLImageElement.prototype.decode = () => Promise.resolve();
    undo.push(() => Reflect.deleteProperty(HTMLImageElement.prototype, 'decode'));
  }
  if (typeof Element.prototype.scrollIntoView !== 'function') {
    Element.prototype.scrollIntoView = () => {};
    undo.push(() => Reflect.deleteProperty(Element.prototype, 'scrollIntoView'));
  }
  // 내려받기: a[download] 누름을 적는다(jsdom은 옮겨 가지 못한다)
  const click = HTMLAnchorElement.prototype.click;
  HTMLAnchorElement.prototype.click = function (this: HTMLAnchorElement) {
    downloads.push(this.download);
  };
  undo.push(() => (HTMLAnchorElement.prototype.click = click));
  // 공유(파일을 받는 브라우저): 상자를 열 때 「공유」 버튼을 넣는다
  const nav = navigator as unknown as Record<string, unknown>;
  Object.defineProperty(nav, 'canShare', { configurable: true, value: () => true });
  Object.defineProperty(nav, 'share', { configurable: true, value: async (d: ShareData) => void shares.push({ file: d.files?.[0]?.name ?? '', title: d.title }) });
  undo.push(() => {
    Reflect.deleteProperty(nav, 'canShare');
    Reflect.deleteProperty(nav, 'share');
  });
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
  a.recent = new RecentStore(memBackend());
  dispose = await installLocalization(root);
  expect(await a.ensureViewer()).toBe(true);
  await until(() => !!a.measureTool, '측정 도구를 만드는 중');
  a.viewer!.toBlob = () => Promise.resolve(new Blob([new Uint8Array(8)], { type: 'image/png' }));
  await settle();
});
afterAll(() => {
  if (a?.viewer) delete a.viewer.toBlob;
  a?.stopSlideshow();
  a?.measureTool?.dispose();
  a?.viewer?.dispose();
  dispose?.();
  document.body.innerHTML = '';
  history.replaceState(null, '', '/');
  for (const f of undo.splice(0).reverse()) f();
  // 공용 규칙 19번: 워커·matchMedia·그림 틀·ResizeObserver 가짜를 되돌린다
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

describe('343차 (나) 실제 앱', { timeout: 30_000 }, () => {
  it('㉠ 이름 넷: 그림 저장·공유 이름·최근 문서(이름·id·✕ 열쇠)·언어를 바꿨다 되돌린 제목에 앱이 붙인 글자가 새지 않음', async () => {
    const bad: string[] = [];
    const errs = uncaught.length;
    /** 그림 저장·공유 이름 = exportFileName(원문) — 앱 표시 글자 0(버튼 글이 한국어인 화면에서) */
    const exportsOf = async (label: string, name: string): Promise<void> => {
      const want = exportFileName(name, false, false);
      const dl = downloads.length;
      await exportBy('PNG 저장', () => downloads.length > dl, `${label} PNG 저장`);
      const sh = shares.length;
      await exportBy('공유', () => shares.length > sh, `${label} 공유`);
      a.exportDialog?.close();
      for (const [where, got] of [
        ['내려받기 a[download]', downloads[dl]],
        ['공유 File 이름', shares[sh]?.file],
        ['공유 제목', shares[sh]?.title],
      ] as const) {
        if (got !== want) bad.push(`${label} ${where}: exportFileName(원문)과 다름`);
        if (MARKS.test(got ?? '')) bad.push(`${label} ${where}: 가둠·자리 글자`);
      }
    };
    let ko = '';
    for (const [label, name] of NAMES) {
      const d = await open(name);
      if (d.name !== name) bad.push(`${label}: 문서 이름이 원문과 다름`);
      const row = rows.get(recentId(name, SAMPLE.length));
      if (!row || row.name !== name) bad.push(`${label}: 최근 문서 기록 이름이 원문과 다름(${row ? [...row.name].length : '없음'})`);
      // 제목: 연 뒤와 언어를 바꾼 뒤(한국어 ↔ 영어를 번갈아 — 번역층이 제목을 다시 읽어 쓴다) 앱이 붙인 FSI·PDI가 쌓이지 않음
      const head = `${isolateText(name)} - `;
      const marks = [count(isolateText(name), FSI), count(isolateText(name), PDI)].join('·');
      if (!document.title.startsWith(head)) bad.push(`${label}: 연 뒤 제목이 「가둔 이름 - 앱 이름」이 아님`);
      const was = document.documentElement.lang;
      if (was === 'ko') {
        ko ||= document.title.slice(head.length);
        await exportsOf(label, name);
      }
      const next = was === 'ko' ? 'en' : 'ko';
      await choose(next);
      const now = [count(document.title, FSI), count(document.title, PDI)].join('·');
      if (now !== marks || !document.title.startsWith(head)) bad.push(`${label} · ${was} → ${next}: 제목 FSI·PDI ${now} — ${marks}여야(가둔 이름으로 시작)`);
      if (next === 'ko') {
        if (document.title !== head + ko) bad.push(`${label}: 한국어로 바꾼 제목이 「가둔 이름 - 한국어 앱 이름」이 아님`);
        await exportsOf(label, name);
      }
    }
    // 최근 문서 ✕: 지우는 열쇠는 원문 id(✕ 이름표의 FSI…PDI는 화면 이름만) — ② 줄을 지우면 그 줄만 빠진다
    const [label2, name2] = NAMES[1]!;
    const recentRow = [...document.querySelectorAll('.recent-row')].find((r) => r.querySelector('.recent-name')?.textContent === name2);
    if (!recentRow) bad.push(`${label2}: 최근 문서 줄 없음`);
    else {
      const del = recentRow.querySelector<HTMLButtonElement>('.recent-del')!;
      if (!(del.getAttribute('aria-label') ?? '').includes(isolateText(name2))) bad.push(`${label2}: ✕ 이름표에 가둔 이름이 없음(시험 틀)`);
      del.click();
      await until(() => !rows.has(recentId(name2, SAMPLE.length)), `${label2} ✕ 지우기`);
      await settle();
      for (const [l, n] of NAMES) if (n !== name2 && !rows.has(recentId(n, SAMPLE.length))) bad.push(`${l}: ② ✕가 다른 줄을 지움`);
    }
    expect(bad, `어긴 것 ${bad.length}\n${bad.join('\n')}`).toEqual([]);
    expect(uncaught.slice(errs), '잡히지 않은 예외 없음').toEqual([]);
  });

  it('㉠ 찾기: 나무 줄·찾은 줄 이름 마디의 글(골라 복사하는 글 — 앱이 붙인 FSI…PDI 포함)을 찾기 칸에 넣으면 그 줄을 찾는다', async () => {
    const bad: string[] = [];
    const errs = uncaught.length;
    a.setPanelOpen(true);
    for (const [label, name] of NAMES) {
      const { d, root } = docNamed(name);
      await a.setDoc(d);
      d.panelTab = 'outline';
      d.expanded.add(root);
      a.panel.show(d);
      await settle();
      // 나무 줄 이름 칸의 첫 마디 글(이름 — 덧글 small 앞)
      const copied = document.querySelector(`.prow[data-node="${root}"] > .name`)?.firstChild?.nodeValue ?? null;
      if (copied === null) {
        bad.push(`${label}: 나무 줄 이름 마디 없음(시험 틀)`);
        continue;
      }
      if (copied === name) bad.push(`${label}: 나무 줄 이름 마디에 가둠 글자가 없음(시험 틀 — 342차 uiName)`);
      for (const [where, q] of [
        ['나무 줄 이름 마디', copied],
        ['나무 줄 이름 마디 + 앞뒤 빈칸(세 번 눌러 고름)', ` ${copied}\n`],
      ] as const) {
        d.outlineQuery = q;
        a.panel.show(d);
        await settle();
        if (!document.querySelector(`.search-row[data-node="${root}"]`)) bad.push(`${label}: ${where}를 찾기 칸에 넣으면 그 줄을 찾지 못함`);
      }
      // 찾은 줄 이름 마디를 다시 복사해 찾아도 같다
      const again = document.querySelector(`.search-row[data-node="${root}"] > .name`)?.firstChild?.nodeValue;
      if (again) {
        d.outlineQuery = again;
        a.panel.show(d);
        await settle();
        if (!document.querySelector(`.search-row[data-node="${root}"]`)) bad.push(`${label}: 찾은 줄 이름 마디로 찾지 못함`);
      }
      d.outlineQuery = '';
    }
    expect(bad, `어긴 것 ${bad.length}\n${bad.join('\n')}`).toEqual([]);
    expect(uncaught.slice(errs), '잡히지 않은 예외 없음').toEqual([]);
  });

  it('㉡ 보이지 않는 글자가 든 파일 이름: 실제 열기 길로 내용으로 열리고(확장자로 거르지 않음), 문서 이름·최근 문서는 원문', async () => {
    const bad: string[] = [];
    const errs = uncaught.length;
    for (const [label, name] of HIDDEN) {
      const d = await open(name);
      if (d.name !== name) bad.push(`${label}: 문서 이름이 원문과 다름`);
      if (!d.scene || !d.tree) bad.push(`${label}: 모형을 읽지 않음`);
      const row = rows.get(recentId(name, SAMPLE.length));
      if (!row || row.name !== name) bad.push(`${label}: 최근 문서 기록이 원문 이름이 아님`);
    }
    expect(bad, `어긴 것 ${bad.length}\n${bad.join('\n')}`).toEqual([]);
    expect(uncaught.slice(errs), '잡히지 않은 예외 없음').toEqual([]);
  });
});
