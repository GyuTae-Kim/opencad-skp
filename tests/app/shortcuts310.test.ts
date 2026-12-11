// @vitest-environment jsdom
/**
 * 310차: 단축키 도움말과 실제 동작 일치 감사 — 키보드 바로 가기 안내(src/app/shortcuts.ts SHORTCUTS)·버튼 풍선 글·aria-keyshortcuts·카메라 띠 걷기 안내에
 * 적힌 키가 실제로 그 일을 하는지. (가) 적혔는데 아무 일도 하지 않거나 다른 일을 하는 키, (나) 일을 하는데 표에 없는 키(소스 글의 키 비교 — 표 밖은 까닭과 함께 OFF_TABLE),
 * (다) ⌘·Ctrl·Option 표기와 판(Mac·Windows 흉내 — 앱 guideKey·측정 도구 opts.guideKey, guideKeyFor('MacIntel') = 'Alt'), (라) 자판 배치(한글 입력·QWERTZ·AZERTY — 글자 판정,
 * 걷기만 자리 판정), (마) 네 언어 사전의 표 줄·풍선 글이 같은 키 이름(독일어 Strg·Umschalt·Eingabe·Leertaste 등은 같은 키), (바) 고친 것은 글·aria만(키 동작 그대로).
 * 실제 앱(가짜 WebGL2·가짜 그림 틀, 예제 모형 — keyrepeat272 꼴)에 표 줄마다 그 키를 보내 일의 수·상태를 단언하고, 모든 표 줄을 본 것을 끝에 센다.
 * 판정 표: .runtime/r310/progress.md. 고친 것: 카메라 띠 걷기 안내 「Q/E: 위아래」 → 「E/Q: 위아래」(한국어·일본어 上下·중국어 上下가 Q를 위로 읽음 — 코어는 E 위·Q 아래),
 * 걷는 동안 캔버스 aria-keyshortcuts를 뺌(코어가 걷기면 가상 커서 키를 받지 않아 적힌 Enter가 듣지 않음). (B) 워크플로 모든 작업에 timeout-minutes.
 * 파일 끝에 이 파일이 건 시계를 모두 끄고(공용 규칙 18번 — 19번 공용 설정과 함께) 가짜를 되돌린다.
 */
import { readFileSync, readdirSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { cameraEye } from 'opencad-viewer3d/camera';
import { FakeGL, fake2d } from '../fakegl/fakegl';
import { catalogs, translate } from '../../site/i18n.mjs';
import { skpToScene } from '../../src/index';
import { createDoc, type SkpDoc } from '../../src/app/doc';
import { SAMPLE_NAME, sampleSkpBytes } from '../../src/app/sample';
import { SkpViewerApp } from '../../src/app/app';
import { guideKeyFor } from '../../src/app/measurehints';
import { SHORTCUTS, openShortcutsDialog } from '../../src/app/shortcuts';

const ROOT = resolve(__dirname, '../..');
const APP_DIR = join(ROOT, 'src/app');
const LANGS = ['en', 'de', 'ja', 'zh-CN'] as const;

/** 어긴 것 목록(시험이 어긴 것 전체를 메시지로 낸다) */
function checker(): { see(what: string, ok: boolean): void; bad: string[] } {
  const bad: string[] = [];
  return { bad, see: (what, ok) => void (ok || bad.push(what)) };
}

// ───────────────────────── 표 ─────────────────────────

/** 본 표 줄(줄 글 + 키) — 끝에 모든 줄을 보았는지 센다 */
const covered = new Set<string>();
const rowId = (label: string, keys: readonly string[]): string => `${keys.join(' ')} — ${label}`;
/** 표 줄 하나(글 머리·키로 찾는다 — 키가 바뀌면 그 줄을 다시 본다). 없거나 둘이면 어김 */
function row(c: ReturnType<typeof checker>, prefix: string, keys: string[]): boolean {
  const found = SHORTCUTS.flatMap((g) => g.items).filter((it) => it.label.startsWith(prefix) && it.keys.join('\u0001') === keys.join('\u0001'));
  c.see(`표 줄 「${prefix}…」 키 ${keys.join(' ')}: ${found.length}줄(하나여야 — 표가 바뀌었으면 이 시험의 그 줄을 다시 본다)`, found.length === 1);
  if (found.length === 1) covered.add(rowId(found[0]!.label, found[0]!.keys));
  return found.length === 1;
}

const NAME: Record<string, string> = { Escape: 'Esc', ArrowLeft: '←', ArrowRight: '→', ArrowUp: '↑', ArrowDown: '↓', ' ': 'Space', Control: 'Ctrl', Meta: '⌘', Alt: 'Option' };
/** KeyboardEvent.key → 표 키 이름 */
const keyName = (k: string): string => NAME[k] ?? (k.length === 1 ? k.toUpperCase() : k);

/** 표가 적은 키 이름: 칩을 +로 나눈 것(0~9는 숫자 열), 줄 글에 든 키 이름(「Enter·Space로 고르기」 등) */
function tableNames(): Set<string> {
  const s = new Set<string>();
  for (const g of SHORTCUTS)
    for (const it of g.items) {
      for (const chip of it.keys) for (const part of chip === '0~9' ? [...'0123456789'] : chip.split('+')) s.add(part);
      for (const m of it.label.matchAll(/Space|Enter|Tab|Esc|Shift|Ctrl|Option|⌘/g)) s.add(m[0]);
    }
  return s;
}

/** 표에 없어도 되는 키와 까닭(소스 글에서 찾은 키) */
const OFF_TABLE: Record<string, string> = {
  Process: '입력기 조합 중 글자 키 — 물리 키(code)의 라틴 글자로 바꿔 그 글자 키 줄로 읽는다(keys.ts latinKeyEvent·charKeyOutside)',
  ContextMenu: '메뉴 키 — Shift+F10 줄과 같은 일(picklist.ts). 칩 글은 번역층 밖이라 「메뉴 키」를 표에 넣지 않음(142차), README 키 표에는 있음',
  // 490차: 일을 하는 키가 아니라 「누르기만 해서는 장면 재생을 멈추지 않는 수정 키」 목록에 든 자리(app.ts 재생 멈춤 줄 — UI Events key 값 §3.2 수정 키)
  AltGraph: 'AltGr 수정 키 — 장면 재생 중 이것만 누르면 재생을 멈추지 않는 목록에만 있음(Shift·Ctrl·Alt·Meta와 같음, 490차). 단축키가 아니라 표에 넣지 않음',
};

/** 앱 소스의 키 처리 자리가 비교하는 키(표 이름) → 자리(파일:줄) */
function sourceKeys(): Map<string, string[]> {
  const out = new Map<string, string[]>();
  const add = (k: string, at: string): void => void out.set(keyName(k), [...(out.get(keyName(k)) ?? []), at]);
  for (const f of readdirSync(APP_DIR).filter((x) => x.endsWith('.ts')).sort()) {
    const src = readFileSync(join(APP_DIR, f), 'utf8');
    const lineOf = (i: number): string => `${f}:${src.slice(0, i).split('\n').length}`;
    for (const m of src.matchAll(/\.key\s*(?:===|!==)\s*'([^']*)'/g)) add(m[1]!, lineOf(m.index!));
    for (const m of src.matchAll(/\.code\s*===\s*'Key([A-Z])'/g)) add(m[1]!, lineOf(m.index!));
    for (const m of src.matchAll(/\[((?:'[^']*'\s*,\s*)*'[^']*')\]\.includes\((?:k|e\.key|ev\.key)\)/g)) for (const q of m[1]!.matchAll(/'([^']*)'/g)) add(q[1]!, lineOf(m.index!));
    for (const m of src.matchAll(/const LIST_KEYS = new Set\(\[([^\]]*)\]\)/g)) for (const q of m[1]!.matchAll(/'([^']*)'/g)) add(q[1]!, lineOf(m.index!));
    for (const m of src.matchAll(/const ARROW_AXES[^{]*\{([^}]*)\}/g)) for (const q of m[1]!.matchAll(/(\w+):/g)) add(q[1]!, lineOf(m.index!));
  }
  return out;
}

/** 번역 글에 그 키 이름이 있는지(독일어 Strg·Umschalt·Eingabe·Leertaste, 중국어 空格 등 같은 키의 그 언어 이름 포함) */
const ALIAS: Record<string, RegExp> = { Shift: /Shift|Umschalt/, Ctrl: /Ctrl|Strg/, Enter: /Enter|Eingabe/, Space: /Space|Leertaste|空格|スペース/, Esc: /Esc/, Tab: /Tab/, Option: /Option/, '⌘': /⌘/ };
const hasKey = (text: string, token: string): boolean =>
  (ALIAS[token] ?? new RegExp(`(^|[^A-Za-z0-9])${token.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}([^A-Za-z0-9]|$)`)).test(text);
/** 한국어 글에 든 키 이름 */
const keyTokens = (text: string): string[] => [...new Set([...text.matchAll(/Space|Enter|Tab|Esc|Shift|Ctrl|Option|⌘|(?<![A-Za-z])[XYZL](?![A-Za-z])/g)].map((m) => m[0]))];

/** 키가 적힌 풍선 글·안내 줄(소스 글 그대로)과 그 글이 적은 키 */
const WRITTEN: [file: string, text: string, keys: string[]][] = [
  ['app.ts', '전체 보기 (F)', ['F']],
  ['app.ts', '바닥 격자 (F7)', ['F7']],
  ['app.ts', '줄자 (T): 두 점 거리 — 끝점·중간점·모서리·면에 붙고, 축·모서리와 나란한 방향이면 그 선에 고정(Shift·화살표로 잠금) · Esc 지우기', ['T', 'Shift', 'Esc']],
  ['app.ts', '각도기: 중심 → 기준 방향 → 잴 방향(Shift = 평면 고정·방향 잠금) · Esc 지우기', ['Shift', 'Esc']],
  ['app.ts', '왼쪽 끌기 돌리기 · 오른쪽 끌기 옮기기 · 휠 확대 · F 전체 보기 · 1~7 표준 뷰 · F7 격자', ['F', '1', '7', 'F7']],
  ['infotab.ts', 'F: 전체 보기 · 1~7: 앞·뒤·왼쪽·오른쪽·위·아래·등각 · F7: 격자 · Ctrl/⌘+O: 열기', ['F', '1', '7', 'F7', 'Ctrl', '⌘', 'O']],
];

/** 「키/키…: 낱말」 짝 조각(카메라 띠 걷기 안내 — W/S·↑/↓: 앞뒤 · E/Q: 위아래) */
function pairs(text: string): { a: string; b: string; words: string }[] {
  return text.split(/\s+·\s+/).flatMap((seg) => {
    const m = /^([A-Z])\/([A-Z])[^:：]*[:：]\s*(.+)$/.exec(seg.trim());
    return m ? [{ a: m[1]!, b: m[2]!, words: m[3]! }] : [];
  });
}
/**
 * 키 짝 조각 모두: 「키/키: 낱말」 꼴은 그 낱말, 「Q/E로 위아래」·「up and down with Q/E」처럼 쌍점 없이 낱말과 함께 쓴 꼴(중력 켬 안내·중력 단추 풍선 글)은
 * 그 조각 글 전체 — 둘 다 먼저 나오는 낱말이 첫 키의 일로 읽힌다
 */
function keyPairs(text: string): { a: string; b: string; words: string }[] {
  return text.split(/\s+·\s+/).flatMap((seg) => {
    const colon = /^([A-Z])\/([A-Z])[^:：]*[:：]\s*(.+)$/.exec(seg.trim());
    if (colon) return [{ a: colon[1]!, b: colon[2]!, words: colon[3]! }];
    return [...seg.matchAll(/(?<![A-Za-z])([A-Z])\/([A-Z])(?![A-Za-z])/g)].map((m) => ({ a: m[1]!, b: m[2]!, words: seg }));
  });
}
/** 짝 낱말(앞에 오는 것이 첫 키의 일): 위·아래, 앞·뒤 */
const UP_WORDS: Record<string, [string, string]> = { ko: ['위', '아래'], en: ['up', 'down'], de: ['hoch', 'runter'], ja: ['上', '下'], 'zh-CN': ['上', '下'] };
const FWD_WORDS: Record<string, [string, string]> = { ko: ['앞', '뒤'], en: ['forward', 'back'], de: ['vor', 'zurück'], ja: ['前', '後'], 'zh-CN': ['前', '后'] };
/** 낱말 둘 가운데 먼저 나오는 쪽(0·1, 하나라도 없으면 -1) */
function firstOf(words: string, [x, y]: [string, string]): number {
  const i = words.indexOf(x);
  const j = words.indexOf(y);
  return i < 0 || j < 0 ? -1 : i < j ? 0 : 1;
}

/** 워크플로 작업(jobs: 밑 두 칸 들여 쓴 이름)과 그 글 */
function jobs(text: string): { name: string; body: string }[] {
  const at = text.indexOf('\njobs:\n');
  const out: { name: string; body: string }[] = [];
  if (at < 0) return out;
  for (const line of text.slice(at + 7).split('\n')) {
    const m = /^ {2}([a-z][\w-]*):\s*$/.exec(line);
    if (m) out.push({ name: m[1]!, body: '' });
    else if (out.length) out[out.length - 1]!.body += `${line}\n`;
  }
  return out;
}

// ───────────────────────── 실제 앱 ─────────────────────────

/** 가짜 그림 틀: 쌓아 두고 frame()이 그때 쌓인 것을 한 번씩 돌린다(던진 것은 모아 끝에 본다) */
const frames = new Map<number, FrameRequestCallback>();
let frameId = 0;
const frameErrors: unknown[] = [];
function frame(): void {
  const due = [...frames.values()];
  frames.clear();
  const t = performance.now();
  for (const cb of due)
    try {
      cb(t);
    } catch (e) {
      frameErrors.push(e);
    }
}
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

interface Lock {
  kind: string;
  axis?: string;
}
interface Cam {
  target: number[];
  yaw: number;
  pitch: number;
  distance: number;
}
interface Viewer {
  canvas: HTMLCanvasElement;
  gridVisible: boolean;
  keyboardCursor: { x: number; y: number } | null;
  readonly navigation: string;
  fit(): Promise<boolean>;
  setView(n: string): Promise<boolean>;
  getCamera(): Cam;
  dispose(): void;
}
interface Tool {
  mode: string | null;
  pointCount: number;
  inferenceLock: Lock | null;
  planeAxis: string | null;
  guideMode: boolean;
  guides: readonly unknown[];
  selectedGuideCount: number;
  snapAt(...a: unknown[]): unknown;
  place(x: number, y: number, type: string): void;
  keyPlace(shift: boolean): string;
  keyCycle(e: KeyboardEvent): string | null;
  undo(): boolean;
  redo(): boolean;
  selectAllGuides(): boolean;
  selectNone(): boolean;
  setGuideMode(on: boolean): void;
  clearGuides(forget?: boolean): void;
  dispose(): void;
}
/** 시험에서 부르는 앱 안쪽 */
interface Inner {
  doc: SkpDoc | null;
  viewer: Viewer | null;
  measureTool: Tool | null;
  keyPick: object | null;
  pickList: object | null;
  shortcutsClose: (() => void) | null;
  walking: boolean;
  menu: HTMLElement | null;
  layout: { panelWidth?: number; sheet?: number };
  vcb: { el: HTMLElement; input: HTMLInputElement; shown: boolean; editing: boolean; kind: string; submit(): void };
  els: { themeBtn: HTMLButtonElement; resizer: HTMLElement; sceneTabs: HTMLElement; camText: HTMLElement; gravityBtn: HTMLButtonElement };
  ensureViewer(): Promise<boolean>;
  setDoc(d: SkpDoc): Promise<void>;
  toggleMeasure(on?: boolean): void;
  toggleProtractor(on?: boolean): void;
  chooseFile(): void;
  cancelOpen(): void;
  submitValue(value: number, kind: string): string | null;
  setWalk(on: boolean): void;
  setWalkGravity(on: boolean): void;
  setWalkCollide(on: boolean): void;
  applyPage(i: number): number;
}

const SAMPLE = sampleSkpBytes(undefined, (s) => s);
/** 예제 모형 문서(구성 나무·장면 넷 포함) */
const sampleDoc = (): SkpDoc => createDoc(SAMPLE_NAME, SAMPLE.length, { scene: skpToScene(SAMPLE, { name: SAMPLE_NAME, outline: true }), ms: 12 });

const undo: (() => void)[] = [];
const uncaught: unknown[] = [];
const onError = (e: Event): void => void uncaught.push((e as ErrorEvent).error ?? (e as PromiseRejectionEvent).reason ?? e);
const spies: { mock: { results: { type: string; value: unknown }[] }; mockRestore(): void }[] = [];
let a: Inner;
const inner = (o: object): Record<string, unknown> => o as unknown as Record<string, unknown>;

/** 대상에 keydown을 보낸다(창 캡처 — 앱 창 키 — 를 거쳐 대상까지) */
const press = (target: EventTarget, init: KeyboardEventInit): KeyboardEvent => {
  const e = new KeyboardEvent('keydown', { bubbles: true, cancelable: true, composed: true, ...init });
  target.dispatchEvent(e);
  return e;
};
const release = (target: EventTarget, init: KeyboardEventInit): KeyboardEvent => {
  const e = new KeyboardEvent('keyup', { bubbles: true, cancelable: true, composed: true, ...init });
  target.dispatchEvent(e);
  return e;
};
const lockName = (l: Lock | null): string => (l ? `${l.kind}:${l.axis ?? ''}` : '없음');

/**
 * 판 흉내: 앱이 Mac에서 만들어지면 안내 두기 키가 Option(앱 guideKey — 창 keyup 판정, 측정 도구 opts.guideKey — 안내 두기·모두 고르기·고르기 수정 키)이다.
 * 두 값을 그 판 값으로 바꾸고 되돌리는 함수를 준다(navigator.platform을 앱을 만들기 전에 바꾸는 것과 같은 값 — guideKeyFor 판정은 아래 시험이 본다)
 */
function platform(mac: boolean): () => void {
  const opts = inner(a.measureTool!).opts as { guideKey?: string };
  const was = [inner(a).guideKey, opts.guideKey];
  inner(a).guideKey = mac ? 'Alt' : 'Control';
  opts.guideKey = mac ? 'Alt' : 'Control';
  return () => {
    inner(a).guideKey = was[0];
    opts.guideKey = was[1] as string | undefined;
  };
}

/** 줄자를 새로 켜고 시작점 하나를 찍는다(화면 고르기 대신 추정을 준다 — keyrepeat272 꼴). 방향을 잡는 중(directing) */
async function tapeWithStart(): Promise<Tool> {
  a.toggleMeasure(false);
  a.toggleMeasure(true);
  await until(() => a.measureTool?.mode === 'tape', '줄자');
  const tool = a.measureTool!;
  const snap = vi.spyOn(tool, 'snapAt').mockImplementation(() => ({ kind: 'endpoint', point: [1000, 1000, 0], label: '끝점' }));
  try {
    tool.place(400, 300, 'mouse');
  } finally {
    snap.mockRestore();
  }
  await settle();
  return tool;
}
/** 측정 도구를 끄고 가상 커서를 끈다(다음 줄을 깨끗한 상태로) */
async function plain(): Promise<void> {
  a.toggleMeasure(false);
  a.toggleProtractor(false);
  const cv = a.viewer!.canvas;
  cv.focus();
  for (let i = 0; i < 3 && a.viewer!.keyboardCursor; i++) press(cv, { key: 'Escape', code: 'Escape' });
  await settle();
}
/** 패널 탭을 누른다 */
async function tab(k: string): Promise<void> {
  document.querySelector<HTMLButtonElement>(`#ptab-${k}`)?.click();
  await settle();
}
const treeRows = (): HTMLElement[] => [...document.querySelectorAll<HTMLElement>('[role="tree"] [role="treeitem"]')];

beforeAll(async () => {
  // 공용 규칙 18번: 이 파일이 건 시계를 끝에 모두 끈다(19번 공용 설정과 함께 — 겹쳐도 둘 다 같은 시계를 비움)
  for (const host of new Set<object>([globalThis, window])) spies.push(vi.spyOn(host as typeof globalThis, 'setTimeout'), vi.spyOn(host as typeof globalThis, 'setInterval'));
  // 앱이 기다리지 않고 받는 조각을 미리 받아 둔다(ci-guard 5 — keyrepeat272·motion309가 미리 받는 것과 같은 모듈, 맨 위 곁효과 없음)
  await (await import('../../src/app/panel')).loadPanelTabs();
  for (const m of [
    import('../../src/app/measure'),
    import('../../src/app/dimmarks'),
    import('../../src/app/release'),
    import('../../src/app/attrview'),
    import('../../src/app/exporter'),
    import('../../src/app/picklist'),
  ])
    await m;
  vi.stubGlobal(
    'ResizeObserver',
    class {
      observe(): void {}
      unobserve(): void {}
      disconnect(): void {}
    },
  );
  vi.stubGlobal('matchMedia', (media: string) => ({
    media,
    matches: media === '(prefers-reduced-motion: reduce)',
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
  // 3D 보기 크기(jsdom 캔버스는 0 — 측정 도구 덧그림 틀이 없으면 찍지 않는다, keyrepeat272 꼴)
  const cv = a.viewer!.canvas;
  Object.defineProperty(cv, 'clientWidth', { configurable: true, get: () => 800 });
  Object.defineProperty(cv, 'clientHeight', { configurable: true, get: () => 600 });
  undo.push(() => {
    Reflect.deleteProperty(cv, 'clientWidth');
    Reflect.deleteProperty(cv, 'clientHeight');
  });
  await until(() => !!a.measureTool && !!a.keyPick, '측정 도구·키보드 고르기를 만드는 중');
  await a.setDoc(sampleDoc());
  frame();
  await settle();
});
afterAll(() => {
  a?.measureTool?.dispose();
  a?.viewer?.dispose();
  document.body.innerHTML = '';
  history.replaceState(null, '', '/');
  try {
    localStorage.clear();
  } catch {
    /* 없음 */
  }
  for (const f of undo.splice(0).reverse()) f();
  // 공용 규칙 19번: 그림 틀·matchMedia·ResizeObserver 가짜를 되돌린다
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

describe('310차 소스 글 — 키 처리 자리의 키·풍선 글·aria가 표와 같고, 네 언어가 같은 키 이름', () => {
  it('(나) 앱 키 처리 자리(.key·.code 비교·키 배열)의 키는 모두 표에 있다 — 표 밖 키는 까닭과 함께, 캔버스 aria-keyshortcuts의 키도 표에', () => {
    const c = checker();
    const names = tableNames();
    const found = sourceKeys();
    c.see(`시험 틀: 소스에서 찾은 키 ${found.size}(열다섯 넘게)`, found.size > 15);
    for (const [k, at] of found) c.see(`${k} — ${[...new Set(at)].join(', ')}: 표에 없음(표에 넣거나 OFF_TABLE에 까닭)`, names.has(k) || k in OFF_TABLE);
    for (const k of Object.keys(OFF_TABLE)) c.see(`OFF_TABLE ${k}: 소스에서 찾지 못함(묵은 줄)`, found.has(k));
    // 표 줄: 키와 글이 있고, 같은 글·같은 키 줄이 둘이 아니다
    const ids = SHORTCUTS.flatMap((g) => g.items.map((it) => rowId(it.label, it.keys)));
    c.see(`표 줄 ${ids.length}개에 겹친 줄`, new Set(ids).size === ids.length);
    const keypick = readFileSync(join(APP_DIR, 'keypick.ts'), 'utf8');
    const aria = /const KEY_SHORTCUTS = '([^']*)';/.exec(keypick)?.[1] ?? '';
    c.see('시험 틀: keypick.ts KEY_SHORTCUTS', aria.length > 0);
    for (const k of aria.split(' ').filter(Boolean)) c.see(`aria-keyshortcuts ${k}: 표에 없음`, names.has(keyName(k)));
    // 풍선 글·안내 줄: 소스 글 그대로이고 적은 키가 표에 있다
    for (const [file, text, keys] of WRITTEN) {
      c.see(`${file}: 「${text}」 글이 없음(바뀌었으면 이 표를 다시 본다)`, readFileSync(join(APP_DIR, file), 'utf8').includes(`'${text}'`));
      for (const k of keys) c.see(`「${text}」의 ${k}: 표에 없음`, names.has(k));
    }
    expect(c.bad, `어긴 것 ${c.bad.length}`).toEqual([]);
  });

  it('(다) 판 판정: Apple 기기는 Option, 그 밖은 Ctrl — 시험의 Mac 흉내가 쓰는 값', () => {
    expect([guideKeyFor('MacIntel'), guideKeyFor('macOS'), guideKeyFor('iPhone'), guideKeyFor('Win32'), guideKeyFor('Linux x86_64'), guideKeyFor('')]).toEqual(['Alt', 'Alt', 'Alt', 'Control', 'Control', 'Control']);
  });

  it('(마) 네 언어: 표 줄·풍선 글의 번역이 있고 한글이 남지 않으며 같은 키 이름을 적는다 — 칩은 번역층 밖(translate=no)이고 안내 창에 표 차례 그대로', () => {
    const c = checker();
    const texts = [...SHORTCUTS.flatMap((g) => [g.title, ...g.items.map((it) => it.label)]), ...WRITTEN.map(([, t]) => t)];
    for (const text of texts)
      for (const code of LANGS) {
        const v = catalogs[code]?.[text];
        c.see(`${code} 「${text}」 번역 없음`, !!v);
        if (!v) continue;
        c.see(`${code} 「${text}」 → 「${v}」 한글이 남음`, !/[가-힣]/.test(v));
        for (const k of [...keyTokens(text), ...(WRITTEN.find(([, t]) => t === text)?.[2] ?? [])]) c.see(`${code} 「${text}」 → 「${v}」: 키 ${k}가 없음`, hasKey(v, k));
      }
    const host = document.body.appendChild(document.createElement('div'));
    const close = openShortcutsDialog(host, () => {});
    try {
      const chips = [...host.querySelectorAll('kbd')];
      c.see(`안내 창 칩 차례(${chips.map((k) => k.textContent).join(' ')})가 표와 다름`, chips.map((k) => k.textContent).join('\u0001') === SHORTCUTS.flatMap((g) => g.items.flatMap((it) => it.keys)).join('\u0001'));
      c.see('안내 창 칩에 translate=no가 아닌 것', chips.length > 0 && chips.every((k) => k.getAttribute('translate') === 'no'));
    } finally {
      close();
      host.remove();
    }
    expect(c.bad, `어긴 것 ${c.bad.length}`).toEqual([]);
  });

  it('(B) 워크플로 셋의 모든 작업에 timeout-minutes(10분 이상) — 멈춘 작업이 기본 360분 동안 검사를 붙잡지 않게(310차)', () => {
    const c = checker();
    const dir = join(ROOT, '.github/workflows');
    let n = 0;
    for (const f of ['ci.yml', 'deploy.yml', 'mobile-validation.yml'])
      for (const j of jobs(readFileSync(join(dir, f), 'utf8'))) {
        n++;
        const m = /^ {4}timeout-minutes: (\d+)\s*$/m.exec(j.body);
        c.see(`${f} ${j.name}: 작업 timeout-minutes 없음`, !!m);
        // 340차 예외: ci.yml triage(조각 가르기)는 작업 목록을 읽기만 한다(체크아웃·npm·시험 없음 — 가장 긴 꼴 약 1분, structure320 표) — 「최소 10분」은 npm·시험이
        // 러너마다 흔들리는 작업의 몫이라 여기는 5분(NC 326차와 같게 — 멈춘 gh가 실행 끝을 5분 넘게 붙잡지 않게)
        const min = f === 'ci.yml' && j.name === 'triage' ? 5 : 10;
        if (m) c.see(`${f} ${j.name}: timeout-minutes ${m[1]}(${min} 이상이어야 — 가장 긴 실제 시간 × 3, 최소 10분 · triage는 5분)`, Number(m[1]) >= min);
      }
    c.see(`시험 틀: 작업 ${n}개(ci 2·deploy 4·mobile 1 — 일곱이어야, 340차 triage)`, n === 7);
    expect(c.bad, `어긴 것 ${c.bad.length}`).toEqual([]);
  });
});

describe('310차 실제 앱 — 표 줄마다 그 키를 보내면 적힌 일이 일어난다', () => {
  it('보기·파일: F·1~7·F7·PageUp/PageDown·Ctrl/⌘+O·T·?·Esc 차례(한글 입력·AZERTY 숫자 줄 포함)', async () => {
    const c = checker();
    const errs = uncaught.length;
    await plain();
    const v = a.viewer!;
    const cv = v.canvas;
    cv.focus();
    // F 전체 보기(한글 입력 ㄹ = KeyF)
    if (row(c, '전체 보기', ['F'])) {
      const fit = vi.spyOn(v, 'fit').mockImplementation(() => Promise.resolve(true));
      try {
        for (const init of [{ key: 'f', code: 'KeyF' }, { key: 'F', code: 'KeyF', shiftKey: true }, { key: 'ㄹ', code: 'KeyF' }]) {
          const n = fit.mock.calls.length;
          press(cv, init);
          c.see(`F(${init.key}·${init.code}) → 전체 보기 ${fit.mock.calls.length - n}번`, fit.mock.calls.length - n === 1);
        }
      } finally {
        fit.mockRestore();
      }
    }
    // 1~7 표준 뷰: 줄 글의 차례(앞 · 뒤 · 왼쪽 · 오른쪽 · 위 · 아래 · 남동 등각)와 같은 뷰. AZERTY 숫자 줄 &(Digit1)는 글자 판정이라 아니고 Shift+&(1)은 앞
    const views = ['1', '2', '3', '4', '5', '6', '7'];
    if (row(c, '앞 · 뒤 · 왼쪽', views)) {
      const label = SHORTCUTS.flatMap((g) => g.items).find((it) => it.keys.join() === views.join())!.label;
      const WORD: Record<string, string> = { 앞: 'front', 뒤: 'back', 왼쪽: 'left', 오른쪽: 'right', 위: 'top', 아래: 'bottom', '남동 등각': 'seIso' };
      const want = label.split(' · ').map((w) => WORD[w] ?? `?${w}`);
      const view = vi.spyOn(v, 'setView').mockImplementation(() => Promise.resolve(true));
      try {
        for (const k of views) press(cv, { key: k, code: `Digit${k}` });
        c.see(`1~7 → ${view.mock.calls.map((x) => x[0]).join(' ')} · 표 글 ${want.join(' ')}`, view.mock.calls.map((x) => x[0]).join() === want.join());
        view.mockClear();
        press(cv, { key: '&', code: 'Digit1' });
        press(cv, { key: '1', code: 'Digit1', shiftKey: true });
        c.see(`AZERTY &(Digit1)·Shift+&(1) → ${view.mock.calls.map((x) => x[0]).join(' ')}(front 하나여야 — 글자 판정)`, view.mock.calls.map((x) => x[0]).join() === 'front');
      } finally {
        view.mockRestore();
      }
    }
    // F7 격자
    if (row(c, '바닥 격자 켜고 끄기', ['F7'])) {
      const g0 = v.gridVisible;
      press(cv, { key: 'F7', code: 'F7' });
      const g1 = v.gridVisible;
      press(cv, { key: 'F7', code: 'F7' });
      c.see(`F7 → 격자 ${g0} → ${g1} → ${v.gridVisible}`, g1 === !g0 && v.gridVisible === g0);
    }
    // PageUp·PageDown 이전·다음 장면(키와 글을 차례로 짝짓는다)
    if (row(c, '이전 · 다음 장면', ['PageUp', 'PageDown'])) {
      c.see(`시험 틀: 예제 모형 장면 ${a.doc!.pages.length}(셋 넘게)`, a.doc!.pages.length >= 3);
      a.applyPage(1);
      cv.focus();
      press(cv, { key: 'PageDown', code: 'PageDown' });
      const down = a.doc!.page;
      press(cv, { key: 'PageUp', code: 'PageUp' });
      c.see(`장면 1에서 PageDown → ${down}(2여야), PageUp → ${a.doc!.page}(1이어야)`, down === 2 && a.doc!.page === 1);
      await settle();
      cv.focus();
    }
    // Ctrl+O·⌘+O 열기: 판을 가리지 않는다(Windows·Mac 흉내 모두, 한글 입력 ㅐ = KeyO)
    if (row(c, '파일 열기', ['Ctrl+O', '⌘+O'])) {
      const open = vi.spyOn(a, 'chooseFile').mockImplementation(() => {});
      try {
        for (const mac of [false, true]) {
          const back = platform(mac);
          try {
            for (const init of [{ key: 'o', code: 'KeyO', ctrlKey: true }, { key: 'o', code: 'KeyO', metaKey: true }, { key: 'ㅐ', code: 'KeyO', ctrlKey: true }]) {
              const n = open.mock.calls.length;
              press(cv, init);
              c.see(`${mac ? 'Mac' : 'Windows'} ${init.ctrlKey ? 'Ctrl' : '⌘'}+${init.key} → 열기 ${open.mock.calls.length - n}번`, open.mock.calls.length - n === 1);
            }
          } finally {
            back();
          }
        }
      } finally {
        open.mockRestore();
      }
    }
    // T 줄자 켜고 끄기(한글 입력 ㅅ = KeyT)
    if (row(c, '줄자 켜고 끄기', ['T'])) {
      const mode = (): string | null => a.measureTool!.mode;
      press(cv, { key: 't', code: 'KeyT' });
      const on = mode();
      press(cv, { key: 'T', code: 'KeyT', shiftKey: true });
      const off = mode();
      press(cv, { key: 'ㅅ', code: 'KeyT' });
      const on2 = mode();
      press(cv, { key: 'ㅅ', code: 'KeyT' });
      c.see(`T → ${on} → ${off} · ㅅ(KeyT) → ${on2} → ${mode()}`, on === 'tape' && off === null && on2 === 'tape' && mode() === null);
      await plain();
    }
    // ? 이 안내 열기
    if (row(c, '이 안내 열기', ['?'])) {
      cv.focus();
      press(cv, { key: '?', code: 'Slash', shiftKey: true });
      await until(() => !!a.shortcutsClose, '바로 가기 안내');
      c.see('? → 안내 상자', !!document.querySelector('[aria-modal="true"]'));
      a.shortcutsClose!();
      await settle();
    }
    // Esc 차례: 여는 중이면 취소 → 측정 점 지우기 → 측정 끄기 → 고른 것 지우기
    if (row(c, '여는 중이면 취소', ['Esc'])) {
      const cancel = vi.spyOn(a, 'cancelOpen').mockImplementation(() => {});
      inner(a).busy = true;
      try {
        press(cv, { key: 'Escape', code: 'Escape' });
        c.see(`여는 중 Esc → 그만 열기 ${cancel.mock.calls.length}번`, cancel.mock.calls.length === 1);
      } finally {
        inner(a).busy = false;
        cancel.mockRestore();
      }
      const tool = await tapeWithStart();
      cv.focus();
      press(cv, { key: 'Escape', code: 'Escape' });
      c.see(`줄자 점 하나에서 Esc → 점 ${tool.pointCount}·도구 ${tool.mode}(점 0·줄자 그대로)`, tool.pointCount === 0 && tool.mode === 'tape');
      let n = 0;
      while (a.measureTool!.mode && n < 5) {
        press(cv, { key: 'Escape', code: 'Escape' });
        n++;
      }
      c.see(`그다음 Esc ${n}번 → 줄자 ${a.measureTool!.mode}(꺼져야)`, a.measureTool!.mode === null && n > 0);
      await tab('outline');
      treeRows()[0]?.click();
      await settle();
      const picked = a.doc!.selection !== null;
      cv.focus();
      press(cv, { key: 'Escape', code: 'Escape' });
      c.see(`고른 것(${picked}) 뒤 Esc → 고른 것 ${a.doc!.selection === null ? '지움' : '남음'}`, picked && a.doc!.selection === null);
    }
    await settle();
    expect(c.bad, `어긴 것 ${c.bad.length}`).toEqual([]);
    expect([frameErrors, uncaught.slice(errs)], '잡히지 않은 예외 없음').toEqual([[], []]);
  });

  it('줄자·각도기: 측정값 칸 숫자·Shift·화살표 잠금·가상 커서(Enter·화살표·X Y Z·L·Tab·Esc)·마우스 스냅 Tab·안내 두기 키(Windows Ctrl·Mac Option)', async () => {
    const c = checker();
    const errs = uncaught.length;
    const v = a.viewer!;
    const cv = v.canvas;
    // 0~9·Enter: 줄자 시작점 뒤 친 숫자는 측정값 칸(길이), Enter는 한 줄 칸의 브라우저 암묵 제출(jsdom은 하지 않아 submit — keyrepeat272 꼴)
    if (row(c, '줄자 시작점을 찍은 뒤', ['0~9', 'Enter'])) {
      await tapeWithStart();
      c.see(`시험 틀: 측정값 칸 보임 ${a.vcb.shown}`, a.vcb.shown);
      cv.focus();
      const submit = vi.spyOn(a, 'submitValue').mockImplementation(() => null);
      try {
        press(cv, { key: '5', code: 'Digit5' });
        c.see(`줄자 시작점 뒤 5 → 칸 ${a.vcb.editing ? '입력 중' : '아님'}·글 「${a.vcb.input.value}」·종류 ${a.vcb.kind}·초점 칸 ${document.activeElement === a.vcb.input}`, a.vcb.editing && a.vcb.input.value === '5' && a.vcb.kind === 'length' && document.activeElement === a.vcb.input);
        c.see('측정값 칸이 form 안 한 줄 칸(Enter 암묵 제출)', a.vcb.input.form === a.vcb.el);
        a.vcb.submit();
        c.see(`Enter(제출) → 넣기 ${submit.mock.calls.map((x) => x[1]).join(' ')}(length 하나)`, submit.mock.calls.length === 1 && submit.mock.calls[0]![1] === 'length');
      } finally {
        submit.mockRestore();
      }
      await plain();
    }
    if (row(c, '각도기 기준 방향을 찍은 뒤', ['0~9', 'Enter'])) {
      a.toggleProtractor(true);
      await until(() => a.measureTool?.mode === 'protractor', '각도기');
      const tool = a.measureTool!;
      // 중심·기준 방향을 찍은 상태(화면 고르기 대신 점을 둔다)
      inner(tool).pts = [
        [0, 0, 0],
        [1000, 0, 0],
      ];
      inner(tool).normal = [0, 0, 1];
      await settle();
      cv.focus();
      const submit = vi.spyOn(a, 'submitValue').mockImplementation(() => null);
      try {
        press(cv, { key: '3', code: 'Digit3' });
        c.see(`각도기 기준 방향 뒤 3 → 칸 ${a.vcb.editing}·글 「${a.vcb.input.value}」·종류 ${a.vcb.kind}`, a.vcb.editing && a.vcb.input.value === '3' && a.vcb.kind === 'angle');
        a.vcb.submit();
        c.see(`Enter(제출) → 넣기 ${submit.mock.calls.map((x) => x[1]).join(' ')}(angle 하나)`, submit.mock.calls.length === 1 && submit.mock.calls[0]![1] === 'angle');
      } finally {
        submit.mockRestore();
      }
      await plain();
    }
    // Shift: 각도기 중심 전에는 커서 밑 평면 고정(누르는 동안), 줄자 방향을 잡는 동안은 누르고 있음(잠글 방향은 커서 밑 추정 — jsdom에는 없어 누름 상태로)
    if (row(c, '각도기: 지금 평면에 고정', ['Shift'])) {
      a.toggleProtractor(true);
      await until(() => a.measureTool?.mode === 'protractor', '각도기');
      const tool = a.measureTool!;
      inner(tool).hoverPlane = [0, 0, 1];
      cv.focus();
      press(cv, { key: 'Shift', code: 'ShiftLeft', shiftKey: true });
      const held = inner(tool).planeLock;
      release(cv, { key: 'Shift', code: 'ShiftLeft' });
      c.see(`각도기 중심 전 Shift → 평면 ${JSON.stringify(held)} · 떼면 ${JSON.stringify(inner(tool).planeLock)}`, JSON.stringify(held) === '[0,0,1]' && inner(tool).planeLock === null);
      await plain();
    }
    if (row(c, '줄자 끝점·각도기 방향을 잡는 동안: 누르고 있으면', ['Shift'])) {
      const tool = await tapeWithStart();
      cv.focus();
      press(cv, { key: 'Shift', code: 'ShiftLeft', shiftKey: true });
      const held = inner(tool).shiftDown;
      release(cv, { key: 'Shift', code: 'ShiftLeft' });
      c.see(`줄자 방향 잡는 동안 Shift → 누름 ${held} · 떼면 ${inner(tool).shiftDown}`, held === true && inner(tool).shiftDown === false);
      await plain();
    }
    // → ← ↑(가상 커서를 끈 동안): 빨강·녹색·파랑 축(줄 글 차례), 다시 누르면 풀기, 각도기 중심 전에는 그 축 평면
    if (row(c, '줄자 끝점·각도기 방향을 잡는 동안(가상 커서를 끈 동안): 빨강', ['→', '←', '↑'])) {
      const tool = await tapeWithStart();
      cv.focus();
      const got: string[] = [];
      for (const key of ['ArrowRight', 'ArrowLeft', 'ArrowUp']) {
        press(cv, { key, code: key });
        got.push(lockName(tool.inferenceLock));
        press(cv, { key, code: key });
        got.push(lockName(tool.inferenceLock));
      }
      c.see(`줄자 → ← ↑(두 번씩) → ${got.join(' ')}`, got.join() === 'axis:x,없음,axis:y,없음,axis:z,없음');
      a.toggleMeasure(false);
      a.toggleProtractor(true);
      await until(() => a.measureTool?.mode === 'protractor', '각도기');
      cv.focus();
      const plane: (string | null)[] = [];
      for (const key of ['ArrowRight', 'ArrowLeft', 'ArrowUp']) {
        press(cv, { key, code: key });
        plane.push(a.measureTool!.planeAxis);
      }
      press(cv, { key: 'ArrowUp', code: 'ArrowUp' });
      plane.push(a.measureTool!.planeAxis);
      c.see(`각도기 중심 전 → ← ↑ ↑ → 평면 ${plane.join(' ')}`, plane.join() === 'x,y,z,');
      await plain();
    }
    // ↓ · L: 모서리와 나란히·수직 잠금 — 잠글 방향이 없으면(jsdom에는 지나간 모서리가 없다) 그 알림(220차)
    const edgeLock = (tool: Tool): boolean => (!!tool.inferenceLock && tool.inferenceLock.kind !== 'axis') || inner(tool).noLock === true;
    if (row(c, '줄자 끝점·각도기 방향을 잡는 동안(가상 커서를 끈 동안): 모서리', ['↓'])) {
      const tool = await tapeWithStart();
      cv.focus();
      press(cv, { key: 'ArrowDown', code: 'ArrowDown' });
      c.see(`줄자 ↓ → 잠금 ${lockName(tool.inferenceLock)}·잠글 방향 없음 알림 ${String(inner(tool).noLock)}`, edgeLock(tool));
      await plain();
    }
    // Enter(가상 커서를 끈 동안): 켜기, 켠 동안 Enter는 커서 자리에 점 찍기
    if (row(c, '줄자·각도기를 켠 동안 3D 보기에 초점이 있을 때', ['Enter'])) {
      a.toggleMeasure(true);
      await until(() => a.measureTool?.mode === 'tape', '줄자');
      const tool = a.measureTool!;
      cv.focus();
      const place = vi.spyOn(tool, 'keyPlace').mockImplementation(() => '');
      try {
        press(cv, { key: 'Enter', code: 'Enter' });
        const on = !!v.keyboardCursor;
        press(cv, { key: 'Enter', code: 'Enter' });
        c.see(`줄자 Enter → 커서 ${on} · Enter → 찍기 ${place.mock.calls.length}번`, on && place.mock.calls.length === 1);
      } finally {
        place.mockRestore();
      }
      await plain();
    }
    // 커서를 켠 동안 화살표는 커서 옮기기(Shift와 함께도), 방향 잠금은 하지 않음
    if (row(c, '줄자·각도기의 가상 커서를 켠 동안: 커서 옮기기', ['←', '→', '↑', '↓'])) {
      const tool = await tapeWithStart();
      cv.focus();
      press(cv, { key: 'Enter', code: 'Enter' });
      const step = vi.spyOn(v as unknown as { keyRecompute(keep?: boolean): void }, 'keyRecompute');
      try {
        const n0 = step.mock.calls.length;
        for (const init of [{ key: 'ArrowLeft' }, { key: 'ArrowRight' }, { key: 'ArrowUp' }, { key: 'ArrowDown' }, { key: 'ArrowRight', shiftKey: true }]) press(cv, { code: init.key, ...init });
        c.see(`커서 켠 동안 화살표 다섯(Shift+→ 포함) → 옮김 ${step.mock.calls.length - n0}번·잠금 ${lockName(tool.inferenceLock)}(5·없음)`, step.mock.calls.length - n0 === 5 && !tool.inferenceLock && !!v.keyboardCursor);
      } finally {
        step.mockRestore();
      }
      await plain();
    }
    // X·Y·Z(커서를 켠 동안): 빨강·녹색·파랑 축 — 적힌 글자 판정(독일어 QWERTZ의 Z는 KeyY 자리, 한글 ㅌ은 KeyX)
    if (row(c, '줄자·각도기의 가상 커서를 켠 동안 방향을 잡을 때: 빨강', ['X', 'Y', 'Z'])) {
      const tool = await tapeWithStart();
      cv.focus();
      press(cv, { key: 'Enter', code: 'Enter' });
      const got: string[] = [];
      for (const init of [
        { key: 'x', code: 'KeyX' },
        { key: 'y', code: 'KeyY' },
        { key: 'z', code: 'KeyZ' },
        { key: 'z', code: 'KeyZ' },
        { key: 'z', code: 'KeyY' },
        { key: 'ㅌ', code: 'KeyX' },
      ]) {
        press(cv, init);
        got.push(lockName(tool.inferenceLock));
      }
      c.see(`커서 켠 동안 x y z z · QWERTZ z(KeyY) · ㅌ(KeyX) → ${got.join(' ')}`, got.join() === 'axis:x,axis:y,axis:z,없음,axis:z,axis:x');
      await plain();
    }
    if (row(c, '줄자·각도기의 가상 커서를 켠 동안 방향을 잡을 때: 모서리', ['L'])) {
      const tool = await tapeWithStart();
      cv.focus();
      press(cv, { key: 'Enter', code: 'Enter' });
      const e = press(cv, { key: 'l', code: 'KeyL' });
      c.see(`커서 켠 동안 L → 잠금 ${lockName(tool.inferenceLock)}·잠글 방향 없음 알림 ${String(inner(tool).noLock)}·기본 동작 막음 ${e.defaultPrevented}`, edgeLock(tool) && e.defaultPrevented);
      await plain();
    }
    // Tab·Shift+Tab(커서를 켠 동안): 측정 도구 후보 돌리기가 받는다(둘 이상일 때 — 그 판정은 도구 몫이라 받는 길만), 받지 않으면 초점 이동(막지 않음)
    if (row(c, '줄자·각도기의 가상 커서를 켠 동안: 커서 자리에 겹친', ['Tab', 'Shift+Tab'])) {
      a.toggleMeasure(true);
      await until(() => a.measureTool?.mode === 'tape', '줄자');
      const tool = a.measureTool!;
      cv.focus();
      press(cv, { key: 'Enter', code: 'Enter' });
      // 실제 판정 그대로: 도구가 받으면(커서 자리 후보 둘 이상) 막고, 받지 않으면 초점 이동(막지 않음)
      const real = vi.spyOn(tool, 'keyCycle');
      const free = press(cv, { key: 'Tab', code: 'Tab' });
      const took = real.mock.results.at(-1)?.value as string | null | undefined;
      real.mockRestore();
      c.see(`커서 켠 동안 Tab → 도구 후보 ${took === null ? '없음' : `받음(${String(took)})`}·막음 ${free.defaultPrevented}`, took === undefined ? false : took === null ? !free.defaultPrevented : free.defaultPrevented);
      const cyc = vi.spyOn(tool, 'keyCycle').mockImplementation((e: KeyboardEvent) => (e.key === 'Tab' ? (e.shiftKey ? '앞 후보' : '다음 후보') : null));
      try {
        press(cv, { key: 'Tab', code: 'Tab' });
        press(cv, { key: 'Tab', code: 'Tab', shiftKey: true });
        const tabs = cyc.mock.calls.filter(([e]) => e.key === 'Tab').map(([e]) => (e.shiftKey ? 'Shift+Tab' : 'Tab'));
        c.see(`후보 둘 이상인 Tab·Shift+Tab → 도구 후보 돌리기 ${tabs.join(' ')}`, tabs.join() === 'Tab,Shift+Tab');
      } finally {
        cyc.mockRestore();
      }
      await plain();
    }
    if (row(c, '줄자·각도기의 가상 커서를 켠 동안: 찍은 점', ['Esc'])) {
      const tool = await tapeWithStart();
      cv.focus();
      press(cv, { key: 'Enter', code: 'Enter' });
      press(cv, { key: 'Escape', code: 'Escape' });
      const first = [tool.pointCount, !!v.keyboardCursor];
      press(cv, { key: 'Escape', code: 'Escape' });
      c.see(`커서 켠 동안 점 하나에서 Esc → 점·커서 ${first.join('·')}(0·켬) → Esc → 커서 ${!!v.keyboardCursor}·도구 ${tool.mode}`, first.join() === '0,true' && !v.keyboardCursor && tool.mode === 'tape');
      await plain();
    }
    // 마우스 스냅 Tab·Shift+Tab(커서를 끈 동안): 측정 도구 마우스 후보 돌리기(cycleKey)가 받는다
    if (row(c, '줄자·각도기 마우스 스냅', ['Tab', 'Shift+Tab'])) {
      a.toggleMeasure(true);
      await until(() => a.measureTool?.mode === 'tape', '줄자');
      const tool = a.measureTool!;
      cv.focus();
      const cyc = vi.spyOn(tool as unknown as { cycleKey(e: KeyboardEvent): boolean }, 'cycleKey').mockImplementation(() => true);
      try {
        press(cv, { key: 'Tab', code: 'Tab' });
        press(cv, { key: 'Tab', code: 'Tab', shiftKey: true });
        const tabs = cyc.mock.calls.map(([e]) => (e.shiftKey ? 'Shift+Tab' : 'Tab'));
        c.see(`마우스 스냅 Tab·Shift+Tab → 후보 돌리기 ${tabs.join(' ')}`, tabs.join() === 'Tab,Shift+Tab');
      } finally {
        cyc.mockRestore();
      }
      await plain();
    }
    // 안내 두기(그 키만 눌렀다 떼기): Windows·Linux Ctrl, Mac Option — 다른 판의 키는 바꾸지 않는다
    if (row(c, '줄자·각도기: 안내 두기 켜고 끄기', ['Ctrl', 'Option'])) {
      a.toggleMeasure(true);
      await until(() => a.measureTool?.mode === 'tape', '줄자');
      const tool = a.measureTool!;
      cv.focus();
      const tap = (key: 'Control' | 'Alt'): boolean => {
        const g = tool.guideMode;
        const mod = key === 'Control' ? { ctrlKey: true } : { altKey: true };
        press(cv, { key, code: `${key}Left`, ...mod });
        release(cv, { key, code: `${key}Left` });
        return tool.guideMode !== g;
      };
      for (const mac of [false, true]) {
        const back = platform(mac);
        try {
          const ctrl = tap('Control');
          const opt = tap('Alt');
          c.see(`${mac ? 'Mac' : 'Windows'}: Ctrl 눌렀다 떼기 바꿈 ${ctrl} · Option 바꿈 ${opt}`, mac ? !ctrl && opt : ctrl && !opt);
        } finally {
          back();
          tool.setGuideMode(false);
        }
      }
      await plain();
    }
    await settle();
    expect(c.bad, `어긴 것 ${c.bad.length}`).toEqual([]);
    expect([frameErrors, uncaught.slice(errs)], '잡히지 않은 예외 없음').toEqual([[], []]);
  });

  it('안내 고르기(줄자·각도기를 끈 동안): Delete·Backspace 지우기·수정 키 누르기·Ctrl+A/⌘+A·Ctrl+T/⌘+Shift+A(판마다 그 판 키)·되돌리기·다시 하기', async () => {
    const c = checker();
    const errs = uncaught.length;
    await plain();
    const tool = a.measureTool!;
    const cv = a.viewer!.canvas;
    const two = (): void => {
      tool.clearGuides();
      (tool as unknown as { addGuidePoint(p: number[]): unknown }).addGuidePoint([100, 0, 0]);
      (tool as unknown as { addGuidePoint(p: number[]): unknown }).addGuidePoint([200, 0, 0]);
      tool.selectNone();
    };
    if (row(c, '눌러서 고른 안내점·안내선 지우기', ['Delete', 'Backspace'])) {
      for (const key of ['Delete', 'Backspace']) {
        two();
        tool.selectAllGuides();
        const sel = tool.selectedGuideCount;
        cv.focus();
        press(cv, { key, code: key });
        c.see(`안내 둘을 고른 뒤 ${key} → 안내 ${tool.guides.length}(고른 것 ${sel} — 0이어야)`, sel === 2 && tool.guides.length === 0);
      }
    }
    if (row(c, '줄자·각도기를 끈 동안 안내를 누르거나 끌기', ['Ctrl', 'Option', 'Shift'])) {
      // 누르기·끌기의 수정 키는 포인터 사건이라 그 판정 함수로(측정 도구 guideSelectOp — 앱 누르기·고르기 상자가 쓴다)
      const { guideSelectOp } = await import('../../src/app/measure');
      const win = [guideSelectOp({ ctrlKey: true }, 'Control'), guideSelectOp({ shiftKey: true }, 'Control'), guideSelectOp({ shiftKey: true, ctrlKey: true }, 'Control'), guideSelectOp({ altKey: true }, 'Control')];
      const mac = [guideSelectOp({ altKey: true }, 'Alt'), guideSelectOp({ shiftKey: true }, 'Alt'), guideSelectOp({ shiftKey: true, altKey: true }, 'Alt'), guideSelectOp({ ctrlKey: true }, 'Alt')];
      c.see(`Windows Ctrl·Shift·Shift+Ctrl·Alt → ${win.join(' ')}`, win.join() === 'add,toggle,subtract,replace');
      c.see(`Mac Option·Shift·Shift+Option·Ctrl → ${mac.join(' ')}`, mac.join() === 'add,toggle,subtract,replace');
    }
    // 모두 고르기·모두 풀기: Windows·Linux는 Ctrl+A·Ctrl+T, Mac은 ⌘+A·⌘+Shift+A — 다른 판의 칩은 그 판에서 받지 않는다(브라우저 몫)
    const allRow = row(c, '줄자·각도기를 끈 동안: 보이는 안내점', ['Ctrl+A', '⌘+A']);
    const noneRow = row(c, '줄자·각도기를 끈 동안: 고른 것 모두 풀기', ['Ctrl+T', '⌘+Shift+A']);
    if (allRow && noneRow)
      for (const mac of [false, true]) {
        const back = platform(mac);
        try {
          const own = mac ? { metaKey: true } : { ctrlKey: true };
          const other = mac ? { ctrlKey: true } : { metaKey: true };
          const p = mac ? 'Mac' : 'Windows';
          two();
          cv.focus();
          const wrongAll = press(cv, { key: 'a', code: 'KeyA', ...other });
          c.see(`${p} 다른 판 ${mac ? 'Ctrl' : '⌘'}+A → 고른 안내 ${tool.selectedGuideCount}·막음 ${wrongAll.defaultPrevented}(0·아니어야)`, tool.selectedGuideCount === 0 && !wrongAll.defaultPrevented);
          const okAll = press(cv, { key: 'a', code: 'KeyA', ...own });
          c.see(`${p} ${mac ? '⌘' : 'Ctrl'}+A → 고른 안내 ${tool.selectedGuideCount}(2)·막음 ${okAll.defaultPrevented}`, tool.selectedGuideCount === 2 && okAll.defaultPrevented);
          const wrongNone = mac ? press(cv, { key: 't', code: 'KeyT', ctrlKey: true }) : press(cv, { key: 'a', code: 'KeyA', metaKey: true, shiftKey: true });
          c.see(`${p} 다른 판 모두 풀기 키 → 고른 안내 ${tool.selectedGuideCount}(2 그대로)·줄자 ${tool.mode}·막음 ${wrongNone.defaultPrevented}`, tool.selectedGuideCount === 2 && tool.mode === null && !wrongNone.defaultPrevented);
          const okNone = mac ? press(cv, { key: 'a', code: 'KeyA', metaKey: true, shiftKey: true }) : press(cv, { key: 't', code: 'KeyT', ctrlKey: true });
          c.see(`${p} ${mac ? '⌘+Shift+A' : 'Ctrl+T'} → 고른 안내 ${tool.selectedGuideCount}(0)·막음 ${okNone.defaultPrevented}`, tool.selectedGuideCount === 0 && okNone.defaultPrevented);
          // 한글 입력(ㅁ = KeyA)도 그 판 키
          press(cv, { key: 'ㅁ', code: 'KeyA', ...own });
          c.see(`${p} 한글 ㅁ(KeyA)+${mac ? '⌘' : 'Ctrl'} → 고른 안내 ${tool.selectedGuideCount}(2)`, tool.selectedGuideCount === 2);
        } finally {
          back();
          tool.selectNone();
        }
      }
    // 되돌리기·다시 하기: Ctrl·⌘ 모두(판을 가리지 않음), 다시 하기는 Ctrl+Y·Ctrl+Shift+Z·⌘+Shift+Z
    const undoRow = row(c, '안내점·안내선을 두거나 지운 것 되돌리기', ['Ctrl+Z', '⌘+Z']);
    const redoRow = row(c, '되돌린 안내 다시 하기', ['Ctrl+Y', 'Ctrl+Shift+Z', '⌘+Shift+Z']);
    if (undoRow && redoRow) {
      const u = vi.spyOn(tool, 'undo').mockImplementation(() => true);
      const r = vi.spyOn(tool, 'redo').mockImplementation(() => true);
      try {
        for (const mac of [false, true]) {
          const back = platform(mac);
          try {
            const seen: string[] = [];
            for (const [what, init] of [
              ['Ctrl+Z', { key: 'z', code: 'KeyZ', ctrlKey: true }],
              ['⌘+Z', { key: 'z', code: 'KeyZ', metaKey: true }],
              ['Ctrl+Y', { key: 'y', code: 'KeyY', ctrlKey: true }],
              ['Ctrl+Shift+Z', { key: 'Z', code: 'KeyZ', ctrlKey: true, shiftKey: true }],
              ['⌘+Shift+Z', { key: 'z', code: 'KeyZ', metaKey: true, shiftKey: true }],
            ] as const) {
              const nu = u.mock.calls.length;
              const nr = r.mock.calls.length;
              cv.focus();
              press(cv, init);
              seen.push(`${what}=${u.mock.calls.length - nu ? 'undo' : ''}${r.mock.calls.length - nr ? 'redo' : ''}`);
            }
            c.see(`${mac ? 'Mac' : 'Windows'} 되돌리기 키 → ${seen.join(' ')}`, seen.join() === 'Ctrl+Z=undo,⌘+Z=undo,Ctrl+Y=redo,Ctrl+Shift+Z=redo,⌘+Shift+Z=redo');
          } finally {
            back();
          }
        }
      } finally {
        u.mockRestore();
        r.mockRestore();
      }
    }
    tool.clearGuides();
    await settle();
    expect(c.bad, `어긴 것 ${c.bad.length}`).toEqual([]);
    expect([frameErrors, uncaught.slice(errs)], '잡히지 않은 예외 없음').toEqual([[], []]);
  });

  it('3D 보기 키보드 고르기(줄자·각도기를 끈 동안): 화살표·Tab·Enter·Esc·Shift+F10, 캔버스 aria-keyshortcuts의 키는 모두 커서를 켠다', async () => {
    const c = checker();
    const errs = uncaught.length;
    await plain();
    const v = a.viewer!;
    const cv = v.canvas;
    if (row(c, '3D 보기에 초점이 있을 때(줄자·각도기를 끈 동안): 가상 커서 켜기', ['←', '→', '↑', '↓'])) {
      cv.focus();
      press(cv, { key: 'ArrowRight', code: 'ArrowRight' });
      const on = !!v.keyboardCursor;
      const step = vi.spyOn(v as unknown as { keyRecompute(keep?: boolean): void }, 'keyRecompute');
      try {
        for (const init of [{ key: 'ArrowLeft' }, { key: 'ArrowUp' }, { key: 'ArrowDown' }, { key: 'ArrowRight', shiftKey: true }]) press(cv, { code: init.key, ...init });
        c.see(`→ → 커서 ${on} · 화살표 넷(Shift+→ 포함) → 옮김 ${step.mock.calls.length}번`, on && step.mock.calls.length === 4);
      } finally {
        step.mockRestore();
      }
    }
    if (row(c, '가상 커서를 켠 동안: 커서 자리에 겹친 면', ['Tab', 'Shift+Tab'])) {
      const ann = vi.spyOn(v as unknown as { keyAnnounce(r: string): void }, 'keyAnnounce');
      try {
        const t1 = press(cv, { key: 'Tab', code: 'Tab' });
        const t2 = press(cv, { key: 'Tab', code: 'Tab', shiftKey: true });
        const cyc = ann.mock.calls.filter(([r]) => r === 'cycle').length;
        c.see(`커서 켠 동안 Tab·Shift+Tab → 후보 차례 알림 ${cyc}번·막음 ${t1.defaultPrevented}·${t2.defaultPrevented}`, cyc === 2 && t1.defaultPrevented && t2.defaultPrevented);
      } finally {
        ann.mockRestore();
      }
    }
    if (row(c, '가상 커서를 켠 동안: 지금 차례의 것 고르기', ['Enter'])) {
      const commit = vi.spyOn(v as unknown as { keyCommit(e: KeyboardEvent): void }, 'keyCommit').mockImplementation(() => {});
      try {
        press(cv, { key: 'Enter', code: 'Enter' });
        c.see(`커서 켠 동안 Enter → 고르기 ${commit.mock.calls.length}번`, commit.mock.calls.length === 1);
      } finally {
        commit.mockRestore();
      }
    }
    if (row(c, '가상 커서 끄기', ['Esc'])) {
      await tab('outline');
      treeRows()[0]?.click();
      await settle();
      const sel = a.doc!.selection;
      cv.focus();
      if (!v.keyboardCursor) press(cv, { key: 'ArrowRight', code: 'ArrowRight' });
      press(cv, { key: 'Escape', code: 'Escape' });
      const off = !v.keyboardCursor && a.doc!.selection === sel && sel !== null;
      const t = press(cv, { key: 'Tab', code: 'Tab' });
      press(cv, { key: 'Escape', code: 'Escape' });
      c.see(`커서 켠 동안 Esc → 커서 끔·고른 것 그대로 ${off} · 그 뒤 Tab 막음 ${t.defaultPrevented}(초점 이동) · Esc → 고른 것 ${a.doc!.selection === null ? '지움' : '남음'}`, off && !t.defaultPrevented && a.doc!.selection === null);
    }
    if (row(c, '3D 보기에 초점이 있을 때(줄자·각도기를 끈 동안): 겹친 면', ['Shift+F10'])) {
      for (const init of [{ key: 'F10', code: 'F10', shiftKey: true }, { key: 'ContextMenu', code: 'ContextMenu' }]) {
        cv.focus();
        press(cv, init);
        const open = !!inner(a.pickList!).menu;
        press(document.activeElement ?? cv, { key: 'Escape', code: 'Escape' });
        c.see(`${init.shiftKey ? 'Shift+F10' : '메뉴 키(표 밖 — OFF_TABLE)'} → 겹친 것 목록 ${open} · Esc → 닫힘 ${!inner(a.pickList!).menu}·3D 보기 초점 ${document.activeElement === cv}`, open && !inner(a.pickList!).menu && document.activeElement === cv);
      }
    }
    // aria-keyshortcuts(고르기·줄자 방식, 걷지 않을 때): 적힌 키마다 꺼진 커서를 켠다
    const aria = cv.getAttribute('aria-keyshortcuts') ?? '';
    c.see(`캔버스 aria-keyshortcuts 「${aria}」`, aria === 'ArrowLeft ArrowRight ArrowUp ArrowDown Enter');
    for (const k of aria.split(' ').filter(Boolean)) {
      for (let i = 0; i < 3 && v.keyboardCursor; i++) press(cv, { key: 'Escape', code: 'Escape' });
      cv.focus();
      press(cv, { key: k, code: k });
      c.see(`aria ${k} → 커서 ${!!v.keyboardCursor}`, !!v.keyboardCursor);
    }
    await plain();
    await settle();
    expect(c.bad, `어긴 것 ${c.bad.length}`).toEqual([]);
    expect([frameErrors, uncaught.slice(errs)], '잡히지 않은 예외 없음').toEqual([[], []]);
  });

  it('목록·메뉴·패널: 장면 탭·패널 탭 ←→, 메뉴·나무 ↑↓·Home·End, 나무 →←(펼치기·첫 아이·접기·부모), 가르개 Enter·Home·End', async () => {
    const c = checker();
    const errs = uncaught.length;
    await plain();
    if (row(c, '장면 탭·패널 탭 사이 옮기기', ['←', '→'])) {
      for (const [what, list] of [
        ['장면 탭', [...a.els.sceneTabs.querySelectorAll<HTMLElement>('.scene-tab')]],
        ['패널 탭', [...document.querySelectorAll<HTMLElement>('[role="tab"][id^="ptab-"]')]],
      ] as const) {
        c.see(`시험 틀: ${what} ${list.length}(둘 넘게)`, list.length >= 2);
        if (list.length < 2) continue;
        list[0]!.focus();
        press(list[0]!, { key: 'ArrowRight', code: 'ArrowRight' });
        const right = document.activeElement === list[1];
        press(document.activeElement!, { key: 'ArrowLeft', code: 'ArrowLeft' });
        c.see(`${what} → 다음 ${right} · ← 앞 ${document.activeElement === list[0]} · 버튼(Enter·Space 누름) ${list[0]!.localName}`, right && document.activeElement === list[0] && list[0]!.localName === 'button');
      }
      await settle();
    }
    if (row(c, '메뉴 항목·그룹·컴포넌트 나무 줄 사이 옮기기', ['↑', '↓', 'Home', 'End'])) {
      a.els.themeBtn.click();
      await settle();
      const items = [...document.querySelectorAll<HTMLElement>('.menu .menu-item')].filter((b) => !(b as HTMLButtonElement).disabled);
      c.see(`시험 틀: 앱 설정 메뉴 항목 ${items.length}(셋 넘게)`, items.length >= 3 && items.includes(document.activeElement as HTMLElement));
      const at = (): number => items.indexOf(document.activeElement as HTMLElement);
      const i0 = at();
      press(document.activeElement!, { key: 'ArrowDown', code: 'ArrowDown' });
      const down = at();
      press(document.activeElement!, { key: 'End', code: 'End' });
      const end = at();
      press(document.activeElement!, { key: 'Home', code: 'Home' });
      const home = at();
      press(document.activeElement!, { key: 'ArrowUp', code: 'ArrowUp' });
      const up = at();
      c.see(`메뉴 ↓ ${i0}→${down} · End ${end} · Home ${home} · ↑(처음에서 끝으로) ${up}`, down === i0 + 1 && end === items.length - 1 && home === 0 && up === items.length - 1);
      press(document.activeElement!, { key: 'Tab', code: 'Tab' });
      c.see(`메뉴 Tab → 닫힘 ${!a.menu}`, !a.menu);
      await tab('outline');
      const rows = treeRows();
      c.see(`시험 틀: 나무 줄 ${rows.length}(셋 넘게)`, rows.length >= 3);
      rows[0]!.focus();
      press(rows[0]!, { key: 'ArrowDown', code: 'ArrowDown' });
      const r1 = treeRows().indexOf(document.activeElement as HTMLElement);
      press(document.activeElement!, { key: 'End', code: 'End' });
      const rEnd = treeRows().indexOf(document.activeElement as HTMLElement);
      press(document.activeElement!, { key: 'Home', code: 'Home' });
      const rHome = treeRows().indexOf(document.activeElement as HTMLElement);
      c.see(`나무 ↓ ${r1}(1) · End ${rEnd}(${treeRows().length - 1}) · Home ${rHome}(0)`, r1 === 1 && rEnd === treeRows().length - 1 && rHome === 0);
    }
    if (row(c, '그룹·컴포넌트 나무: 펼치기', ['→', '←'])) {
      await tab('outline');
      const node = treeRows().find((r) => r.hasAttribute('aria-expanded'))?.dataset.node;
      c.see('시험 틀: 펼칠 수 있는 나무 줄', !!node);
      const byNode = (n: string | undefined): HTMLElement | undefined => treeRows().find((r) => r.dataset.node === n);
      const key = async (n: string | undefined, k: string): Promise<void> => {
        byNode(n)?.focus();
        press(byNode(n) ?? document.body, { key: k, code: k });
        frame();
        await settle();
      };
      if (node) {
        if (byNode(node)!.getAttribute('aria-expanded') === 'true') await key(node, 'ArrowLeft');
        const closed = byNode(node)?.getAttribute('aria-expanded');
        await key(node, 'ArrowRight');
        const opened = byNode(node)?.getAttribute('aria-expanded');
        const level = Number(byNode(node)?.getAttribute('aria-level'));
        await key(node, 'ArrowRight');
        const child = document.activeElement as HTMLElement;
        const childLevel = Number(child.getAttribute('aria-level'));
        // 첫 아이가 펼친 줄이면 ←는 그 줄을 접으므로 한 번 더
        if (child.getAttribute('aria-expanded') === 'true') await key(child.dataset.node, 'ArrowLeft');
        await key(child.dataset.node, 'ArrowLeft');
        const parent = (document.activeElement as HTMLElement).dataset.node;
        await key(node, 'ArrowLeft');
        c.see(
          `나무 → 펼침 ${closed}→${opened} · → 첫 아이 단계 ${level}→${childLevel} · ← 부모 ${parent === node} · ← 접음 ${byNode(node)?.getAttribute('aria-expanded')}`,
          closed === 'false' && opened === 'true' && childLevel === level + 1 && parent === node && byNode(node)?.getAttribute('aria-expanded') === 'false',
        );
      }
    }
    if (row(c, '패널 크기 가르개', ['Enter', 'Home', 'End'])) {
      const rz = a.els.resizer;
      rz.focus();
      press(rz, { key: 'Home', code: 'Home' });
      const min = a.layout.panelWidth;
      press(rz, { key: 'End', code: 'End' });
      const max = a.layout.panelWidth;
      press(rz, { key: 'Enter', code: 'Enter' });
      const next = a.layout.panelWidth;
      c.see(`가르개 Home ${min} · End ${max} · Enter(다음 단계) ${next}`, typeof min === 'number' && typeof max === 'number' && min < max && next !== max);
    }
    await settle();
    expect(c.bad, `어긴 것 ${c.bad.length}`).toEqual([]);
    expect([frameErrors, uncaught.slice(errs)], '잡히지 않은 예외 없음').toEqual([[], []]);
  });

  it('걷기: W S ↑ ↓ 앞·뒤, A D 옆, ← → 돌기, E Q PageUp PageDown 위·아래(표 짝 차례 = 코어), Shift 빠르게, Esc 끝 — 카메라 띠 안내의 짝(다섯 언어)과 걷는 동안 aria-keyshortcuts', async () => {
    const c = checker();
    const errs = uncaught.length;
    await plain();
    const v = a.viewer!;
    const cv = v.canvas;
    // 앞 보기(수평으로 봄 — 앞 방향이 눈 → 대상점의 수평 성분과 같다; 움직임 줄이기 가짜라 바로 옮긴다)
    (a as unknown as { setView(n: string): void }).setView('front');
    frame();
    a.setWalk(true);
    a.setWalkGravity(false);
    a.setWalkCollide(false);
    frame();
    cv.focus();
    c.see(`시험 틀: 걷기 ${a.walking}·코어 ${v.navigation}`, a.walking && v.navigation === 'walk');
    /** 그 키를 눌러 한 그림(첫 그림은 1/60초) 움직인 것: 대상점 옮김·앞 방향·돌기 */
    const move = (init: KeyboardEventInit): { d: number[]; fwd: number[]; yaw: number } => {
      frame();
      inner(v).walkT = 0;
      const c0 = v.getCamera();
      const t0 = [...c0.target];
      const e0 = cameraEye(c0 as never);
      press(cv, init);
      frame();
      const c1 = v.getCamera();
      release(cv, { key: init.key, code: init.code });
      frame();
      return { d: c1.target.map((x, i) => x - t0[i]!), fwd: t0.map((x, i) => x - e0[i]!), yaw: c1.yaw - c0.yaw };
    };
    const dot = (p: number[], q: number[]): number => p.reduce((s, x, i) => s + x * q[i]!, 0);
    const len = (p: number[]): number => Math.hypot(...p);
    const sign = (x: number): string => (Math.abs(x) < 1e-12 ? '0' : x > 0 ? '+' : '-');
    if (row(c, '앞 · 뒤로', ['W', 'S', '↑', '↓'])) {
      const got = (['KeyW', 'KeyS', 'ArrowUp', 'ArrowDown'] as const).map((code) => {
        const m = move({ key: code.startsWith('Key') ? code.slice(3).toLowerCase() : code, code });
        return sign(dot(m.d, m.fwd));
      });
      // AZERTY: 걷기는 자리 판정(코어 e.code — 관례) — Z 글자(KeyW 자리)가 앞
      const az = move({ key: 'z', code: 'KeyW' });
      c.see(`W S ↑ ↓ → 앞 방향 ${got.join(' ')}(+ - + -) · AZERTY z(KeyW) ${sign(dot(az.d, az.fwd))}(+)`, got.join('') === '+-+-' && sign(dot(az.d, az.fwd)) === '+');
    }
    if (row(c, '옆으로', ['A', 'D'])) {
      const ma = move({ key: 'a', code: 'KeyA' });
      const md = move({ key: 'd', code: 'KeyD' });
      c.see(`A·D → 서로 반대(${sign(dot(ma.d, md.d))})이고 앞 방향과 수직(${dot(ma.d, ma.fwd).toExponential(1)})`, len(ma.d) > 0 && dot(ma.d, md.d) < 0 && Math.abs(dot(ma.d, ma.fwd)) < 1e-6 * len(ma.d) * len(ma.fwd) + 1e-9);
    }
    if (row(c, '돌기', ['←', '→'])) {
      const l = move({ key: 'ArrowLeft', code: 'ArrowLeft' });
      const r = move({ key: 'ArrowRight', code: 'ArrowRight' });
      c.see(`← → → 돌기 ${sign(l.yaw)} ${sign(r.yaw)}(서로 반대)`, l.yaw * r.yaw < 0);
    }
    let upKey = '';
    if (row(c, '위 · 아래로(중력을 끈 때)', ['E', 'Q', 'PageUp', 'PageDown'])) {
      const z = (['KeyE', 'KeyQ', 'PageUp', 'PageDown'] as const).map((code) => sign(move({ key: code.startsWith('Key') ? code.slice(3).toLowerCase() : code, code }).d[2]!));
      upKey = z[0] === '+' ? 'E' : z[1] === '+' ? 'Q' : '';
      c.see(`E Q PageUp PageDown → 높이 ${z.join(' ')}(표 짝 차례: + - + -)`, z.join('') === '+-+-');
    }
    if (row(c, '빠르게', ['Shift'])) {
      const slow = len(move({ key: 'w', code: 'KeyW' }).d);
      const fast = len(move({ key: 'W', code: 'KeyW', shiftKey: true }).d);
      c.see(`Shift+W ÷ W = ${(fast / slow).toFixed(2)}(약 3)`, fast / slow > 2.5 && fast / slow < 3.5);
    }
    // 카메라 띠 걷기 안내(중력 끔·켬)와 중력 단추 풍선 글: 키 짝은 첫 키가 먼저 나오는 낱말 — 다섯 언어 모두 코어와 같아야(W 앞, 높이가 오르는 키가 위).
    // 「키/키: 낱말」 꼴과 「Q/E로 위아래」·「up and down with Q/E」 꼴(쌍점 없이 낱말과 함께 — 리드 검토가 찾은 중력 켬 줄) 모두(keyPairs)
    const sub = (): string => a.els.camText.querySelector('.mb-sub')?.textContent ?? '';
    const hintOff = sub();
    a.setWalkGravity(true);
    const hintOn = sub();
    a.setWalkGravity(false);
    const hints = [
      ['중력 끔 안내', hintOff],
      ['중력 켬 안내', hintOn],
      ['중력 단추 풍선 글', a.els.gravityBtn.title],
    ] as const;
    c.see(
      `시험 틀: 걷기 안내 「${hintOff}」·「${hintOn}」·중력 단추 「${a.els.gravityBtn.title}」 · 위로 가는 키 ${upKey}`,
      pairs(hintOff).length >= 2 && hints.every(([, h]) => keyPairs(h).some((p) => p.a === 'E' || p.a === 'Q')) && upKey !== '',
    );
    for (const [what, hint] of hints)
      for (const code of ['ko', ...LANGS]) {
      const text = code === 'ko' ? hint : translate(hint, code);
      c.see(`${code} ${what} 번역 없음`, code === 'ko' || (!!text && text !== hint));
      for (const p of keyPairs(text)) {
        const keys = [p.a, p.b].sort().join('');
        const spec: { words: [string, string]; first: string; second: string } | null =
          keys === 'EQ' ? { words: UP_WORDS[code]!, first: upKey, second: upKey === 'E' ? 'Q' : 'E' } : keys === 'SW' ? { words: FWD_WORDS[code]!, first: 'W', second: 'S' } : null;
        if (!spec) continue;
        const f = firstOf(p.words, spec.words);
        c.see(
          `${code} ${what} 「${p.a}/${p.b} … ${p.words}」 — 첫 키 ${p.a}가 「${f < 0 ? '?' : spec.words[f]}」로 읽힘(코어: ${spec.first} ${spec.words[0]}·${spec.second} ${spec.words[1]})`,
          f >= 0 && p.a === (f === 0 ? spec.first : spec.second),
        );
      }
    }
    // 걷는 동안 캔버스 aria-keyshortcuts: 코어는 걷기면 가상 커서 키를 받지 않아(Enter는 아무 일도 하지 않고 화살표는 걷기·돌기) 적지 않는다
    {
      cv.focus();
      const e = press(cv, { key: 'Enter', code: 'Enter' });
      const cursor = !!v.keyboardCursor;
      c.see(`걷는 동안 Enter → 커서 ${cursor}·막음 ${e.defaultPrevented}(아무 일도 하지 않음)`, !cursor && !e.defaultPrevented);
      c.see(`걷는 동안 aria-keyshortcuts 「${cv.getAttribute('aria-keyshortcuts')}」 — 듣지 않는 가상 커서 키(Enter)를 적음`, !cv.hasAttribute('aria-keyshortcuts'));
      // T(줄자)는 걷기를 끝내고 줄자를 켠다(app.ts setMeasureMode — 측정과 걷기는 함께 켜지 않음): 걷지 않으니 aria를 다시 적는다
      press(cv, { key: 't', code: 'KeyT' });
      c.see(
        `걷는 동안 T(줄자) → 걷기 ${a.walking}·줄자 ${a.measureTool!.mode}·aria 「${cv.getAttribute('aria-keyshortcuts')}」(걷기 끝·줄자·다시 적음)`,
        !a.walking && a.measureTool!.mode === 'tape' && cv.getAttribute('aria-keyshortcuts') === 'ArrowLeft ArrowRight ArrowUp ArrowDown Enter',
      );
      press(cv, { key: 't', code: 'KeyT' });
      a.setWalk(true);
      c.see(`다시 걷기 → aria 「${cv.getAttribute('aria-keyshortcuts')}」`, a.walking && !cv.hasAttribute('aria-keyshortcuts'));
    }
    a.setWalkGravity(true);
    a.setWalkCollide(true);
    if (row(c, '걷기 끝내기', ['Esc'])) {
      cv.focus();
      press(cv, { key: 'Escape', code: 'Escape' });
      c.see(`걷는 동안 Esc → 걷기 ${a.walking}·aria 「${cv.getAttribute('aria-keyshortcuts')}」(다시 적음)`, !a.walking && cv.getAttribute('aria-keyshortcuts') === 'ArrowLeft ArrowRight ArrowUp ArrowDown Enter');
    }
    // 걷는 채 새 문서를 열면 걷기가 끝나고 aria도 돌아온다(문서 바꿈 길)
    a.setWalk(true);
    await a.setDoc(sampleDoc());
    frame();
    await settle();
    c.see(`걷는 채 새 문서 → 걷기 ${a.walking}·aria 「${a.viewer!.canvas.getAttribute('aria-keyshortcuts')}」`, !a.walking && a.viewer!.canvas.getAttribute('aria-keyshortcuts') === 'ArrowLeft ArrowRight ArrowUp ArrowDown Enter');
    expect(c.bad, `어긴 것 ${c.bad.length}`).toEqual([]);
    expect([frameErrors, uncaught.slice(errs)], '잡히지 않은 예외 없음').toEqual([[], []]);
  });

  it('표 줄을 모두 보았다(새 줄을 더하면 이 시험에 그 줄의 키 보내기를 더한다)', () => {
    const all = SHORTCUTS.flatMap((g) => g.items.map((it) => rowId(it.label, it.keys)));
    expect(all.filter((id) => !covered.has(id)), `본 줄 ${covered.size} / 표 줄 ${all.length}`).toEqual([]);
  });
});
