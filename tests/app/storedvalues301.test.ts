// @vitest-environment jsdom
/**
 * 301차: 저장된 값 읽기 견딤 감사(NC 287·STEP 299·DWG 410차와 같은 주제). 사용자의 브라우저 저장소에는 앱이 지금 판에서 쓰지 않은 값이 들 수 있다 —
 * 저장이 끊겨 잘린 JSON, 다른 판 탭·같은 이름 열쇠를 쓰는 다른 글, 개발자 도구로 고친 값(숫자 자리에 글·Infinity(1e400)·음수·아주 큰 수·배열 자리에 객체·null·깊은 중첩).
 * 기준: (가) 이상한 값을 읽어도 오류 없이 기본값으로 열리고, 칸 하나·안내 하나가 이상하면 그것만 버리고 나머지는 살린다(NaN·잡히지 않은 오류·흰 화면이면 어김),
 *     (나) 이상한 값을 그대로 다시 써 남기거나 사용자 값(특히 파일별 안내)을 말없이 지우면 어김(읽어 고친 값을 쓰는 것은 맞다),
 *     (다) 옛 판 꼴(25차 전 숨김 칸 없는 안내 항목)은 그대로 살린다, (라) 다른 탭이 이상한 값을 쓴 뒤(storage 사건 — 앱은 듣지 않고 다음 쓰기에 읽어 합친다)도 (가)와 같다,
 *     (마) 큰 값·깊은 중첩에도 멈추지 않는다.
 * 찾은 것(고치기 전): 파일별 안내(guidestore.ts readGuideFiles)가 항목의 칸 하나(시각이 글·점이나 선 칸이 객체)가 이상하면 항목을 통째로 버려 그 파일의 멀쩡한 안내를 되살리지 않고
 * 다른 파일을 열어 쓸 때 저장소에서 말없이 지웠고, 숨긴 번호 하나가 이상하면 숨김을 모두 풀었고, 다른 파일 항목 안의 이상한 안내는 다시 쓸 때 그대로 남았으며,
 * 깊게 겹친 배열 안내가 남아 다시 쓸 때 JSON.stringify가 RangeError를 던져(저장의 try 밖) 파일을 열면 잡히지 않은 거절·안내를 두면 오류가 나고 안내 기억이 멈췄다.
 * 시험은 어긴 것을 모두 모아 한 번에 낸다(목록 전체가 메시지). 파일 끝에 저장소·가짜·감시를 되돌린다(18·19번).
 */
import { readFileSync, readdirSync } from 'node:fs';
import { resolve } from 'node:path';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { FakeGL, fake2d } from '../fakegl/fakegl';
import { FILE_BACKGROUND_KEY } from '../../src/app/backdrop';
import { formatBytes } from '../../src/app/format';
import { GUIDE_STORE_KEY, loadGuides, readGuideFiles, saveGuides } from '../../src/app/guidestore';
import { CHAR_KEYS_KEY } from '../../src/app/keys';
import { LAYOUT_KEY, PANEL_WIDTH_MAX, PANEL_WIDTH_MIN, clampPanelWidth } from '../../src/app/layout';
import { GUIDES_SHOWN_KEY } from '../../src/app/measure';
import { recentTimeText, sortRecent, type RecentEntry } from '../../src/app/recent';
import { THEME_KEY } from '../../src/app/theme';
import { SkpViewerApp } from '../../src/app/app';
import type { GuideLine } from '../../src/app/snap';

type V3 = [number, number, number];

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

/** 시험에서 부르는 측정 도구 안쪽 */
interface Tool {
  fileKey: string | null;
  guidePts: V3[];
  guideLns: GuideLine[];
  hidGuides: ReadonlySet<unknown>;
  guidesShown: boolean;
  openFile(print: ArrayBuffer | null): void;
  addGuidePoint(p: V3): V3;
  notifyGuides(): void;
  dispose(): void;
}
/** 시험에서 부르는 앱 안쪽 */
interface Inner {
  viewer: { dispose(): void } | null;
  measureTool: Tool | null;
  theme: string;
  fileBg: boolean;
  charKeysAnywhere: boolean;
  layout: { panelWidth?: number; sheet?: number };
  els: { resizer: HTMLElement };
  ensureViewer(): Promise<boolean>;
  stepPanelSize(to?: 'min' | 'max'): void;
}

/** 파일 지문(32바이트 — 한 바이트를 되풀이)과 그 열쇠 */
const print = (b: number): ArrayBuffer => new Uint8Array(32).fill(b).buffer;
const keyOf = (b: number): string => b.toString(16).padStart(2, '0').repeat(32);
/** 깊게 겹친 빈 배열 글 */
const deep = (n: number): string => '['.repeat(n) + ']'.repeat(n);

const undo: (() => void)[] = [];
const uncaught: string[] = [];
const apps: Inner[] = [];
/** 이 파일이 시작할 때의 localStorage(파일 끝에 그대로 되돌린다 — 18·19번) */
const lsBefore = new Map<string, string>();

async function mountApp(): Promise<{ a: Inner; root: HTMLElement }> {
  history.replaceState(null, '', '/opencad-skp/');
  const root = document.body.appendChild(document.createElement('div'));
  root.id = 'app';
  const app = new SkpViewerApp(root);
  app.mount();
  const a = app as unknown as Inner;
  apps.push(a);
  expect(await a.ensureViewer()).toBe(true);
  await until(() => !!a.measureTool, '측정 도구를 만드는 중');
  await settle();
  return { a, root };
}

/** 다른 탭이 이 저장소에 쓴 것처럼 바꾸고 이 탭에 storage 사건을 보낸다 */
function otherTab(key: string, value: string): void {
  const oldValue = localStorage.getItem(key);
  localStorage.setItem(key, value);
  window.dispatchEvent(new StorageEvent('storage', { key, oldValue, newValue: value, storageArea: localStorage }));
}

/** 되살린 안내(글): 점 x,y,z · 선 점,방향 — 숨긴 것은 「숨김」 */
function restored(t: Tool): string {
  const h = (g: unknown): string => (t.hidGuides.has(g) ? ' 숨김' : '');
  return [...t.guidePts.map((g) => `점 ${g.join()}${h(g)}`), ...t.guideLns.map((g) => `선 ${[...g.point, ...g.dir].join()}${h(g)}`)].join(' | ');
}

/** 저장소의 안내 묶음 글을 그대로 읽은 파일 목록(앱의 읽기 함수를 거치지 않음 — 다시 쓴 값을 본다) */
function rawFiles(): Record<string, { t?: unknown; p?: unknown; l?: unknown; hp?: unknown; hl?: unknown }> {
  try {
    return (JSON.parse(localStorage.getItem(GUIDE_STORE_KEY) ?? 'null') as { files?: Record<string, never> } | null)?.files ?? {};
  } catch (e) {
    return { 읽기실패: { t: String(e) } };
  }
}
/** 값 줄임 글(깊게 겹쳐 JSON 글로 못 바꾸면 그렇다고 — 시험 도움이 RangeError로 멈추지 않게) */
function brief(v: unknown, n = 80): string {
  try {
    return String(JSON.stringify(v)).slice(0, n);
  } catch (e) {
    return `(글로 못 바꿈 — ${String(e).slice(0, 40)})`;
  }
}
/** 저장된 안내 하나(글): 수 배열이면 쉼표로, 겹친 배열·다른 값은 짧게(Array.join은 겹친 배열을 되불러 깊으면 멈춘다) */
const one = (x: unknown): string => (Array.isArray(x) ? (x.every((v) => typeof v === 'number') ? x.join() : '(겹친 배열)') : String(x).slice(0, 20));
/** 다시 쓴 항목마다 이상한 값(수 셋·여섯이 아닌 안내, 수 아닌 시각, 0 이상 정수가 아닌 숨긴 번호) */
function rawProblems(): string[] {
  const out: string[] = [];
  for (const [k, e] of Object.entries(rawFiles())) {
    const okList = (a: unknown, n: number): boolean => Array.isArray(a) && a.every((x) => Array.isArray(x) && x.length === n && x.every((v) => typeof v === 'number' && Number.isFinite(v)));
    const okIdx = (a: unknown): boolean => a === undefined || (Array.isArray(a) && a.every((i) => Number.isInteger(i) && i >= 0));
    if (typeof e.t !== 'number' || !okList(e.p, 3) || !okList(e.l, 6) || !okIdx(e.hp) || !okIdx(e.hl)) out.push(`${k.slice(0, 4)}… ${brief(e)}`);
  }
  return out;
}

describe('301차: 저장된 값 읽기 견딤 — 이상한 값은 그것만 버리고 기본값으로 열며, 사용자 값을 말없이 지우거나 이상한 값을 다시 쓰지 않는다', { timeout: 30_000 }, () => {
  beforeAll(async () => {
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i)!;
      lsBefore.set(k, localStorage.getItem(k)!);
    }
    localStorage.clear();
    // 앱이 기다리지 않고 받는 조각(탭 몸통·측정 도구·치수 끝 표시·문맥 복구·예제·속성 사전 칸)을 미리 받아 둔다(ci-guard 5 — 모두 맨 위 곁효과 없음)
    await (await import('../../src/app/panel')).loadPanelTabs();
    for (const m of [import('../../src/app/measure'), import('../../src/app/dimmarks'), import('../../src/app/release'), import('../../src/app/sample'), import('../../src/app/attrview')]) await m;
    // 워커는 쓰지 않는다(이 시험은 파일을 해석하지 않는다 — 측정 도구에 지문만 넘김)
    vi.stubGlobal(
      'Worker',
      class {
        onmessage = null;
        onerror = null;
        postMessage(): void {}
        terminate(): void {}
      },
    );
    const u = URL as unknown as Record<string, unknown>;
    const urls = [u.createObjectURL, u.revokeObjectURL];
    u.createObjectURL = () => 'blob:r301';
    u.revokeObjectURL = () => {};
    undo.push(() => ([u.createObjectURL, u.revokeObjectURL] = urls));
    vi.stubGlobal(
      'ResizeObserver',
      class {
        observe(): void {}
        unobserve(): void {}
        disconnect(): void {}
      },
    );
    vi.stubGlobal('matchMedia', (media: string) => ({
      matches: false,
      media,
      onchange: null,
      addEventListener() {},
      removeEventListener() {},
      addListener() {},
      removeListener() {},
      dispatchEvent: () => true,
    }));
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
    const onRejection = (r: unknown): void => void uncaught.push(`약속 거부: ${String(r)}`);
    const onException = (e: unknown): void => void uncaught.push(`예외: ${String(e)}`);
    const onWinError = (e: ErrorEvent): void => void uncaught.push(`창 오류: ${String(e.error ?? e.message)}`);
    process.on('unhandledRejection', onRejection);
    process.on('uncaughtException', onException);
    window.addEventListener('error', onWinError);
    undo.push(() => {
      process.off('unhandledRejection', onRejection);
      process.off('uncaughtException', onException);
      window.removeEventListener('error', onWinError);
    });
  });
  afterAll(() => {
    for (const a of apps) {
      a.measureTool?.dispose();
      a.viewer?.dispose();
    }
    localStorage.clear();
    for (const [k, v] of lsBefore) localStorage.setItem(k, v);
    document.body.innerHTML = '';
    history.replaceState(null, '', '/');
    for (const f of undo.splice(0).reverse()) f();
    vi.unstubAllGlobals();
  });

  it('(가)(나)(마) 실제 앱: 시작 전 설정 열쇠(패널 크기·테마·파일 배경·한 글자 단축키·안내 보이기)에 이상한 값 — 기본값·자른 값으로 열리고 NaN·오류 없이, 열기만으로 다시 쓰지 않으며 크기를 바꾸면 고친 값만 쓴다', async () => {
    const errs = uncaught.length;
    const bad: string[] = [];
    const want = (ok: boolean, what: string): void => void (ok || bad.push(what));
    const vw = window.innerWidth;
    // [이름, 넣을 값, 열린 뒤 패널 폭 CSS 변수(없으면 '')] — 테마는 늘 시스템(밝음), 배경·단축키·안내 보이기는 늘 켬(넣은 값이 '0'이 아님)
    const cases: [string, Record<string, string>, string][] = [
      ['잘린 JSON·다른 글', { [LAYOUT_KEY]: '{"panelWidth":4', [THEME_KEY]: 'dar', [FILE_BACKGROUND_KEY]: 'false', [CHAR_KEYS_KEY]: '', [GUIDES_SHOWN_KEY]: '{"v":1' }, ''],
      ['엉뚱한 형(null·배열·객체)', { [LAYOUT_KEY]: 'null', [THEME_KEY]: '["dark"]', [FILE_BACKGROUND_KEY]: 'null', [CHAR_KEYS_KEY]: '0 ', [GUIDES_SHOWN_KEY]: '[0]' }, ''],
      ['칸 형 다름·범위 밖 수', { [LAYOUT_KEY]: '{"panelWidth":-1e300,"sheet":"0.5","extra":[1,2]}', [THEME_KEY]: 'DARK', [FILE_BACKGROUND_KEY]: '1e400', [CHAR_KEYS_KEY]: 'NaN', [GUIDES_SHOWN_KEY]: '-0' }, `${PANEL_WIDTH_MIN}px`],
      ['아주 큰 수·깊은 중첩·큰 값', { [LAYOUT_KEY]: `{"panelWidth":1e300,"sheet":${deep(100_000)}}`, [THEME_KEY]: 'x'.repeat(1_000_000), [FILE_BACKGROUND_KEY]: deep(100_000), [CHAR_KEYS_KEY]: '{}', [GUIDES_SHOWN_KEY]: 'Infinity' }, `${clampPanelWidth(1e300, vw)}px`],
    ];
    for (const [name, values, panel] of cases) {
      localStorage.clear();
      for (const [k, v] of Object.entries(values)) localStorage.setItem(k, v);
      const t0 = performance.now();
      const { a, root } = await mountApp();
      const ms = performance.now() - t0;
      try {
        want(a.theme === 'light' && document.documentElement.dataset.theme === 'light', `${name}: 테마 — 시스템(밝음)이어야(앱 ${a.theme} · 문서 ${document.documentElement.dataset.theme})`);
        want(a.fileBg && a.charKeysAnywhere && a.measureTool!.guidesShown, `${name}: 켬 설정 — 배경 ${a.fileBg} · 단축키 ${a.charKeysAnywhere} · 안내 보이기 ${a.measureTool!.guidesShown}`);
        const w = root.style.getPropertyValue('--panel-w');
        want(w === panel, `${name}: 패널 폭 CSS 변수 '${w}' — '${panel}'이어야`);
        const now = a.els.resizer.getAttribute('aria-valuenow') ?? '';
        want(/^\d+$/.test(now) && Number(now) >= PANEL_WIDTH_MIN && Number(now) <= PANEL_WIDTH_MAX, `${name}: 가르개 aria-valuenow '${now}'`);
        want(!/NaN|Infinity/.test(`${root.getAttribute('style') ?? ''} ${a.els.resizer.getAttribute('aria-valuetext') ?? ''}`), `${name}: 크기 글에 NaN·Infinity`);
        want(!/\bNaN\b/.test(root.textContent ?? ''), `${name}: 화면 글에 NaN`);
        // (나) 열기만으로 다시 쓰지 않음(사용자 값을 바꾸지 않는다)
        const changed = Object.entries(values).filter(([k, v]) => localStorage.getItem(k) !== v).map(([k]) => k);
        want(!changed.length, `${name}: 열기만으로 다시 쓴 열쇠 ${changed.join(', ')}`);
        // (나) 크기를 바꾸면 읽어 고친 값만 합쳐 쓴다(형 다른 아는 칸·Infinity는 빠지고 수만).
        // 488차: 모르는 칸(extra — 새 판 탭이 더했을 수 있는 칸)은 그대로 남긴다(Protocol Buffers Unknown Fields — tests/app/layoutkeep488.test.ts)
        a.stepPanelSize();
        let stored: unknown;
        try {
          stored = JSON.parse(localStorage.getItem(LAYOUT_KEY) ?? 'null');
        } catch {
          stored = '읽을 수 없음';
        }
        const vals = stored && typeof stored === 'object' && !Array.isArray(stored) ? Object.entries(stored) : [];
        const okVal = ([k, v]: [string, unknown]): boolean => (k === 'panelWidth' || k === 'sheet' ? typeof v === 'number' && Number.isFinite(v) : k === 'extra' && JSON.stringify(v) === '[1,2]');
        want(vals.length > 0 && vals.every(okVal), `${name}: 크기를 바꾼 뒤 저장 값 ${String(localStorage.getItem(LAYOUT_KEY)).slice(0, 80)}`);
        const pw = (stored as { panelWidth?: number } | null)?.panelWidth;
        want(typeof pw === 'number' && pw >= PANEL_WIDTH_MIN && pw <= PANEL_WIDTH_MAX, `${name}: 바꾼 패널 폭 ${pw}`);
        // (마) 큰 값·깊은 중첩에도 첫 화면이 멈추지 않음(앱을 세우는 데 — 느슨한 한도, 잰 값은 메시지에)
        want(ms < 4_000, `${name}: 앱을 세우는 데 ${ms.toFixed(0)} ms`);
      } finally {
        root.remove();
      }
    }
    expect(bad, '(가)(나)(마) 설정 열쇠 어긴 것').toEqual([]);
    expect(uncaught.slice(errs), '(가) 잡히지 않은 예외·약속 거부').toEqual([]);
  });

  it('(가)(나)(다) 실제 앱 — 파일별 안내: 칸·안내·숨긴 번호 하나가 이상하면 그것만 버리고 나머지는 되살리며, 다른 파일을 열어 써도 그 기억을 말없이 지우거나 이상한 안내를 다시 쓰지 않는다', async () => {
    const errs = uncaught.length;
    const bad: string[] = [];
    const want = (ok: boolean, what: string): void => void (ok || bad.push(what));
    const K = keyOf(0x07), Y = keyOf(0xab), Z = keyOf(0xcd), G = keyOf(0x31), Q = keyOf(0x12);
    const files = {
      // 시각이 글(개발자 도구로 고친 값) — 안내 하나하나도 섞임(null·글·수 둘·Infinity), 길이 0 방향·객체 선
      [K]: { t: '어제', p: [[1, 2, 3], null, 'x', [4, 5], [7, 8, 9], '@INF@', [1e300, 0, 0]], l: [[0, 0, 0, 1, 0, 0], [0, 0, 0, 0, 0, 0], { a: 1 }, [0, 0, 5, 0, 1, 0]], hp: [4], hl: [3] },
      // 선 칸이 배열 자리에 객체, 숨긴 번호에 글 하나
      [Y]: { t: 1_000, p: [[9, 9, 9], [8, 8, 8]], l: { 0: [0, 0, 0, 1, 0, 0] }, hp: [1, 'x'] },
      // 숨긴 번호에 음수·소수
      [Z]: { t: 2_000, p: [[3, 3, 3], [4, 4, 4]], l: [], hp: [0, -1, 2.5] },
      // 다른 파일 항목 안의 이상한 안내(다시 쓸 때 남으면 (나) 어김)
      [G]: { t: 1_500, p: [[2, 2, 2], null, 'x', [1, 2]], l: [[0, 0, 0, 0, 0, 0]], hp: [0] },
      // (다) 25차 전 꼴(숨김 칸 없음) — 그대로 남아야
      [Q]: { t: 500, p: [[6, 6, 6]], l: [[1, 1, 1, 0, 0, 1]] },
      // 열쇠 꼴 아님(지문과 맞을 수 없음 — 버려도 됨)
      NOT_A_KEY: { t: 1, p: [[1, 1, 1]], l: [] },
    };
    localStorage.clear();
    localStorage.setItem(GUIDE_STORE_KEY, JSON.stringify({ v: 1, files }).replace('"@INF@"', '[1e400,0,0]'));
    const { a, root } = await mountApp();
    try {
      const t = a.measureTool!;
      const open = async (b: number): Promise<string> => {
        t.openFile(print(b));
        await until(() => t.fileKey === keyOf(b), `지문 ${keyOf(b).slice(0, 4)}…`);
        await settle();
        return restored(t);
      };
      let got = await open(0x07);
      const wantK = '점 1,2,3 | 점 7,8,9 숨김 | 점 1e+300,0,0 | 선 0,0,0,1,0,0 | 선 0,0,5,0,1,0 숨김';
      want(got === wantK, `(가) 시각이 글인 파일 — 멀쩡한 안내는 되살아나야(되살림: '${got}' · 바람: '${wantK}')`);
      got = await open(0xab);
      want(got === '점 9,9,9 | 점 8,8,8 숨김', `(가) 선 칸이 객체인 파일 — 점과 숨김은 되살아나야(되살림: '${got}')`);
      got = await open(0xcd);
      want(got === '점 3,3,3 숨김 | 점 4,4,4', `(가) 숨긴 번호 하나가 이상한 파일 — 나머지 숨김은 그대로(되살림: '${got}')`);
      // 이 파일에 안내를 하나 더 둔다(저장소를 읽어 합쳐 다시 씀)
      try {
        t.addGuidePoint([5, 5, 5]);
        t.notifyGuides();
      } catch (e) {
        bad.push(`안내 두기가 던짐: ${String(e)}`);
      }
      const raw = rawFiles();
      const pts = (k: string): string => (Array.isArray(raw[k]?.p) ? (raw[k]!.p as unknown[]).map(one).join(' | ') : `없음(${brief(raw[k] ?? null, 60)})`);
      // (나) 다른 파일의 기억을 말없이 지우지 않음
      want(pts(K).startsWith('1,2,3 | 7,8,9'), `(나) 시각이 글이던 파일 기억이 남아야(저장: ${pts(K)})`);
      want(pts(Y) === '9,9,9 | 8,8,8', `(나) 선 칸이 객체이던 파일 기억이 남아야(저장: ${pts(Y)})`);
      want(pts(Z) === '3,3,3 | 4,4,4 | 5,5,5', `이 파일 — 되살린 것과 새 안내(저장: ${pts(Z)})`);
      // (나) 이상한 안내는 다시 쓰지 않음(멀쩡한 것만), (다) 옛 꼴은 그대로
      want(pts(G) === '2,2,2', `(나) 다른 파일 항목의 이상한 안내를 다시 씀(저장: ${pts(G)})`);
      want(pts(Q) === '6,6,6' && brief(raw[Q]?.l) === '[[1,1,1,0,0,1]]', `(다) 25차 전 꼴 항목(저장: ${brief(raw[Q] ?? null)})`);
      const probs = rawProblems();
      want(!probs.length, `(나) 다시 쓴 저장 값에 이상한 값 — ${probs.join(' / ')}`);
      want(!/\bNaN\b/.test(root.innerHTML), '(가) 화면(덧그림 포함)에 NaN');
    } finally {
      root.remove();
    }
    expect(bad, '(가)(나)(다) 파일별 안내 어긴 것').toEqual([]);
    expect(uncaught.slice(errs), '(가) 잡히지 않은 예외·약속 거부').toEqual([]);
  });

  it('(가)(라) 실제 앱 — 깊게 겹친 안내: 시작 전에 있거나 다른 탭이 쓴 뒤(storage 사건)에도 파일 열기·안내 두기가 오류 없이 기억하고, 다른 탭이 쓴 이상한 크기·테마는 이 탭을 흔들지 않는다', async () => {
    const errs = uncaught.length;
    const bad: string[] = [];
    const want = (ok: boolean, what: string): void => void (ok || bad.push(what));
    const K = keyOf(0x07), W = keyOf(0xee), V = keyOf(0x55);
    localStorage.clear();
    // 다른 파일 W의 안내에 1만 단계로 겹친 배열(20 KB) — JSON.parse는 되지만 그대로 다시 쓰면 JSON.stringify가 RangeError
    localStorage.setItem(GUIDE_STORE_KEY, JSON.stringify({ v: 1, files: { [K]: { t: 1, p: [[1, 0, 0]], l: [] }, [W]: { t: 2, p: [[1, 1, 1], '@DEEP@'], l: [] } } }).replace('"@DEEP@"', deep(10_000)));
    const { a, root } = await mountApp();
    try {
      const t = a.measureTool!;
      t.openFile(print(0x07));
      await until(() => t.fileKey === K, '지문을 받는 중');
      await settle();
      want(restored(t) === '점 1,0,0', `(가) 깊은 중첩이 다른 파일에 있어도 이 파일 안내는 되살아나야(되살림: '${restored(t)}')`);
      want(rawProblems().length === 0 && brief(rawFiles()[W]?.p) === '[[1,1,1]]', `(가) 파일을 열어 되살린 첫 쓰기 — 깊은 중첩만 빼고 써야(W 저장: ${brief(rawFiles()[W]?.p ?? null, 60)})`);
      // (라) 다른 탭: 같은 파일에 안내를 더하고, 다른 파일 V에 깊은 중첩, 크기 묶음에 형 다른 칸·깊은 중첩, 테마에 엉뚱한 글
      const data = { v: 1, files: { [K]: { t: Date.now(), p: [[1, 0, 0], [2, 0, 0]], l: [] }, [V]: { t: Date.now(), p: [[7, 7, 7], '@DEEP@'], l: [] } } };
      otherTab(GUIDE_STORE_KEY, JSON.stringify(data).replace('"@DEEP@"', deep(10_000)));
      otherTab(LAYOUT_KEY, `{"panelWidth":"wide","sheet":-3,"x":${deep(10_000)}}`);
      otherTab(THEME_KEY, '{"theme":"dark"}');
      await settle();
      try {
        t.addGuidePoint([3, 0, 0]);
        t.notifyGuides();
      } catch (e) {
        bad.push(`(라) 안내 두기가 던짐: ${String(e).slice(0, 80)}`);
      }
      const raw = rawFiles();
      const pts = (k: string): string => (Array.isArray(raw[k]?.p) ? (raw[k]!.p as unknown[]).map(one).sort().join(' | ') : '없음');
      want(pts(K) === '1,0,0 | 2,0,0 | 3,0,0', `(라) 이 탭 안내와 다른 탭이 더한 안내가 모두 남아야(저장: ${pts(K)})`);
      want(pts(V) === '7,7,7', `(라) 다른 탭이 쓴 다른 파일 — 깊은 중첩만 빼고 남아야(저장: ${pts(V)})`);
      want(!rawProblems().length, `(라) 다시 쓴 저장 값에 이상한 값 — ${rawProblems().join(' / ')}`);
      a.stepPanelSize();
      const lay = localStorage.getItem(LAYOUT_KEY) ?? '';
      // 488차: 모르는 칸 x는 다시 쓸 수 있으면 그대로 남고(Protocol Buffers Unknown Fields — layoutkeep488), 엔진이 그 깊이를 다시 쓰지 못하면(JSON.stringify RangeError) 그 칸만 빠진다 — 어느 쪽이든 아는 칸은 수만, 저장은 막히지 않음
      const lm = /^\{(?:"x":(\[+\]+),)?"sheet":-3,"panelWidth":\d+\}$/.exec(lay);
      want(!!lm && (lm[1] === undefined || lm[1] === deep(10_000)), `(라) 다른 탭이 쓴 크기 묶음 — 이 탭이 쓴 뒤 형 다른 아는 칸은 빠지고 수만, 모르는 칸은 그대로(저장: ${lay.slice(0, 80)})`);
      want(a.theme === 'light' && document.documentElement.dataset.theme === 'light', `(라) 다른 탭이 쓴 엉뚱한 테마를 따르지 않음(${a.theme})`);
    } finally {
      root.remove();
    }
    expect(bad, '(가)(라) 깊은 중첩·다른 탭 어긴 것').toEqual([]);
    expect(uncaught.slice(errs), '(가)(라) 잡히지 않은 예외·약속 거부').toEqual([]);
  });

  it('(가)(마) 읽기 함수: 안내 많은 파일은 새것 쪽 50, 저장 글 수 MB도 멈추지 않고, 깊은 중첩이 남아도 저장이 던지지 않으며, 최근 문서의 이상한 줄은 목록에서 빠진다', () => {
    const bad: string[] = [];
    const want = (ok: boolean, what: string): void => void (ok || bad.push(what));
    const st = new Map<string, string>();
    const box = { getItem: (k: string) => st.get(k) ?? null, setItem: (k: string, v: string) => void st.set(k, v), removeItem: (k: string) => void st.delete(k) };
    // 깊은 중첩이 다른 파일에 남은 채 저장(전에는 JSON.stringify RangeError가 saveGuides 밖으로)
    st.set(GUIDE_STORE_KEY, JSON.stringify({ v: 1, files: { [keyOf(0xee)]: { t: 1, p: ['@DEEP@'], l: [] } } }).replace('"@DEEP@"', deep(10_000)));
    let ok: unknown;
    try {
      ok = saveGuides(box, keyOf(0x07), [[1, 2, 3]], [], 1_000);
    } catch (e) {
      ok = `던짐 ${String(e).slice(0, 60)}`;
    }
    want(ok === true && loadGuides(box, keyOf(0x07))?.pts.length === 1, `깊은 중첩이 남은 저장소에 쓰기 — ${String(ok)}`);
    // 아주 많은 안내(한 파일 1만 개)와 수 MB 묶음(파일 40 × 점 1,200 — 약 2 MB)
    const files: Record<string, { t: number; p: number[][]; l: number[][] }> = {};
    for (let f = 0; f < 40; f++) files[keyOf(f + 0x40)] = { t: f, p: Array.from({ length: 1_200 }, (_, i) => [i * 1.234567, i * 2.345678, f]), l: [] };
    files[keyOf(0x07)] = { t: 99, p: Array.from({ length: 10_000 }, (_, i) => [i, 0, 0]), l: [] };
    st.set(GUIDE_STORE_KEY, JSON.stringify({ v: 1, files }));
    const chars = st.get(GUIDE_STORE_KEY)!.length;
    let t0 = performance.now();
    const n = Object.keys(readGuideFiles(box)).length;
    const g = loadGuides(box, keyOf(0x07));
    const readMs = performance.now() - t0;
    want(n === 41 && g?.pts.length === 50 && g.pts.at(-1)?.join() === '9999,0,0', `많은 안내 — 파일 ${n}개 · 되살린 점 ${g?.pts.length}개(새것 쪽 50 — 끝 ${g?.pts.at(-1)?.join()})`);
    t0 = performance.now();
    saveGuides(box, keyOf(0x07), g!.pts, [], 100);
    const saveMs = performance.now() - t0;
    want(readMs < 2_000 && saveMs < 3_000, `수 MB(${chars} 글자) 읽기 ${readMs.toFixed(0)} ms · 쓰기 ${saveMs.toFixed(0)} ms`);
    // 최근 문서(IndexedDB): 형 다른 줄은 빼고, 크기 음수·시각 범위 밖은 글로 NaN 없이
    const T = Date.UTC(2026, 11, 2);
    const list = [
      { id: 'a.skp:10', name: 'a.skp', size: 10, time: T },
      { id: 5, name: 'b', size: 1, time: T },
      { id: 'c', name: null, size: 1, time: T },
      { id: 'd', name: 'd', size: '1', time: T },
      { id: 'e', name: 'e', size: 1, time: Number.NaN },
      null,
      { id: 'f.skp:-5', name: 'f.skp', size: -5, time: 1e300 },
    ] as unknown as RecentEntry[];
    const names = sortRecent(list).map((e) => e.name).join();
    want(names === 'f.skp,a.skp', `최근 문서 형 다른 줄 빼기(${names})`);
    const texts = [formatBytes(-5), recentTimeText(1e300, T), recentTimeText(-1e300, T), formatBytes(Number.POSITIVE_INFINITY)];
    want(texts.join('|') === '—|방금||—', `최근 문서 글 — ${texts.join('|')}`);
    expect(bad, '(가)(마) 읽기 함수 어긴 것').toEqual([]);
  });

  it('(정적) 읽는 한 곳(readGuideFiles)에서 칸마다 보고 항목을 칸 하나로 통째 버리지 않으며, 저장소를 지우는 길은 그대로 둘(안내를 모두 지움·테마를 시스템으로)', () => {
    const dir = resolve(__dirname, '../../src/app');
    const src = (f: string): string => readFileSync(resolve(dir, f), 'utf8');
    const bad: string[] = [];
    if (src('guidestore.ts').includes('!Array.isArray(x.p) || !Array.isArray(x.l)) continue')) bad.push('guidestore.ts — 점·선 칸 하나가 배열이 아니면 항목을 통째로 버림(옛 줄)');
    const removers = readdirSync(dir)
      .filter((f) => f.endsWith('.ts') && /\.removeItem\(/.test(src(f)))
      .sort();
    if (removers.join() !== 'guidestore.ts,theme.ts') bad.push(`저장소 열쇠를 지우는 파일 ${removers.join()} — guidestore.ts·theme.ts 둘이어야(새 지우는 길 금지)`);
    expect(bad).toEqual([]);
  });
});
