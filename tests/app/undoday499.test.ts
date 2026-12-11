// @vitest-environment jsdom
/**
 * 499차(리드 결정 12-11 — 앱 공통, STEP 503 꼴): 최근 문서를 지운 알림의 「되돌리기」를 24시간 남긴다.
 * 지운 최근 문서(이 브라우저에 저장한 파일 사본)를 되살리는 길은 그 알림의 「되돌리기」뿐이다 — WCAG 2.2.1 Understanding(STEP 503이 읽은 것 — 인용만)
 * 「If the user has no other means of discovering the same information (or performing the same function), then each message would need to meet this success criterion」.
 * 전에는 10초를 1초마다 세고 올림·초점·숨은 탭 동안 처음 10초로 되돌렸다(246·317·335차) — 끄기·고치기·늘이기 어느 것도 아니어서, 올리지도 초점을 두지도 않는 사용자는
 * 10초 뒤 되돌릴 길을 잃었다. 이제 「20 Hour Exception」(20시간 넘음 — STEP 503과 같은 24시간, setTimeout 한도 안)으로 한 번 시계를 걸고, ✕·되돌리기·다른 알림이 덮으면
 * 그 자리에서 단추를 떼고 시계를 거둬 쥔 바이트를 놓는다(전에는 10초 셈이 끝날 때 놓음). 497차 글 「10초 안에 되돌릴 수 있습니다.」는 뺀다 — 같은 Understanding 2.2.6
 * 「keep the user data for at least 20 hours」(497차가 읽은 것 — 인용만)대로 20시간 넘게 남기면 알릴 시간 제한이 아니다. 알림 글은 「최근 문서에서 지웠습니다」 + 지운 파일 이름.
 * 함께: 화면 이동 메뉴 넷 번역을 앱 공통 기준(STEP 501 원문 — 리드 결정)으로 — zh-CN 「向左移动模型」 꼴 → 「模型左移」 꼴.
 * 실제 앱(SkpViewerApp.mount + 실제 코어 뷰어 — 캔버스 문맥만 가짜 WebGL2, pan497·undo317 꼴), 시계는 setTimeout·clearTimeout 감싸기로 1초 셈과 20시간 넘는 시계만 모으고
 * 그 밖 시계는 그대로, 기다림은 조건과 마감 시간(공용 규칙 13번), 파일 끝에 가짜·전역을 되돌린다(공용 규칙 18·19번).
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { FakeGL, fake2d } from '../fakegl/fakegl';
import { catalogs } from '../../site/i18n.mjs';
import { LAYOUT_KEY } from '../../src/app/layout';
import { RecentStore, recentId, type RecentBackend, type RecentData, type RecentEntry } from '../../src/app/recent';
import { SkpViewerApp } from '../../src/app/app';

const ROOT = join(__dirname, '../..');
/** 주석 줄(//·/*·*)을 뺀 코드 글 */
const code = (p: string): string => readFileSync(join(ROOT, p), 'utf8').replace(/^\s*(?:\/\/|\/?\*).*$/gm, '');
const HOUR = 60 * 60 * 1000;
const LANGS = ['en', 'de', 'ja', 'zh-CN'] as const;
const dict = (lang: string): Record<string, string> => (catalogs as Record<string, Record<string, string>>)[lang] ?? {};
const OLD_TIME = '10초 안에 되돌릴 수 있습니다.';

/** 화면 이동 메뉴 넷 — 앱 공통 기준 값(STEP 501 원문, 리드 결정 12-11) */
const PAN_STD: [string, Record<(typeof LANGS)[number], string>][] = [
  ['모형을 왼쪽으로', { en: 'Move model left', de: 'Modell nach links verschieben', ja: 'モデルを左へ移動', 'zh-CN': '模型左移' }],
  ['모형을 오른쪽으로', { en: 'Move model right', de: 'Modell nach rechts verschieben', ja: 'モデルを右へ移動', 'zh-CN': '模型右移' }],
  ['모형을 위로', { en: 'Move model up', de: 'Modell nach oben verschieben', ja: 'モデルを上へ移動', 'zh-CN': '模型上移' }],
  ['모형을 아래로', { en: 'Move model down', de: 'Modell nach unten verschieben', ja: 'モデルを下へ移動', 'zh-CN': '模型下移' }],
];

/** 메모리 바탕 최근 문서 저장소(pan497 꼴 — 지우기·되돌리기에 쓰는 것만) */
class MemBackend implements RecentBackend {
  rows = new Map<string, RecentEntry>();
  bytes = new Map<string, RecentData>();
  async entries(): Promise<RecentEntry[]> {
    return [...this.rows.values()].map((e) => ({ ...e }));
  }
  async put(entry: RecentEntry, data: RecentData): Promise<void> {
    this.rows.set(entry.id, { ...entry });
    this.bytes.set(entry.id, data);
  }
  async touch(entry: RecentEntry): Promise<void> {
    this.rows.set(entry.id, { ...entry });
  }
  async data(id: string): Promise<Blob | null> {
    const v = this.bytes.get(id);
    return v instanceof Blob ? v : v ? new Blob([v]) : null;
  }
  async dataKeys(): Promise<string[]> {
    return [...this.bytes.keys()];
  }
  async remove(ids: readonly string[]): Promise<void> {
    for (const id of ids) {
      this.rows.delete(id);
      this.bytes.delete(id);
    }
  }
  async clear(): Promise<void> {
    this.rows.clear();
    this.bytes.clear();
  }
}

interface Inner {
  viewer: { dispose(): void } | null;
  measureTool: { dispose(): void } | null;
  recent: RecentStore;
  els: { notice: HTMLElement };
  ensureViewer(): Promise<boolean>;
  closeNotice(): void;
  showNotice(kind: 'error' | 'warn' | 'info', title: string, text: string, light?: boolean): boolean;
  refreshRecent(): Promise<void>;
  dropRecent(id: string | null): Promise<void>;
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
/** 조건이 설 때까지(마감 5초) — 섰으면 true */
async function until(ok: () => boolean): Promise<boolean> {
  try {
    await vi.waitFor(
      () => {
        if (!ok()) throw new Error('아직');
      },
      { timeout: 5_000, interval: 5 },
    );
    return true;
  } catch {
    return false;
  }
}

/** 1초 셈(setTimeout 1000 ms)과 20시간 넘는 시계를 모은다(울리지 않음 — 시험이 울림), clearTimeout은 모은 시계를 거둔다. 그 밖 시계는 그대로 */
const ticks: (() => void)[] = [];
const long = new Map<number, () => void>();
let nextId = 900_000_000;
function holdTimers(): () => void {
  const realSet = globalThis.setTimeout;
  const realClear = globalThis.clearTimeout;
  const set = vi.spyOn(globalThis, 'setTimeout').mockImplementation(((fn: unknown, ms?: number, ...rest: unknown[]) => {
    if (typeof fn === 'function' && ms === 1000) return ticks.push(fn as () => void), 0;
    if (typeof fn === 'function' && (ms ?? 0) > 20 * HOUR) return long.set(++nextId, fn as () => void), nextId;
    return (realSet as (...x: unknown[]) => unknown)(fn, ms, ...rest);
  }) as unknown as typeof setTimeout);
  const clear = vi.spyOn(globalThis, 'clearTimeout').mockImplementation(((id?: unknown) => {
    if (typeof id === 'number' && long.has(id)) long.delete(id);
    else (realClear as (x: unknown) => void)(id);
  }) as unknown as typeof clearTimeout);
  return () => {
    set.mockRestore();
    clear.mockRestore();
    ticks.length = 0;
    long.clear();
  };
}

const undo: (() => void)[] = [];
const uncaught: unknown[] = [];
const onError = (e: Event): void => void uncaught.push((e as ErrorEvent).error ?? (e as PromiseRejectionEvent).reason ?? e);
let a: Inner;

const rows = (): string[] => [...document.querySelectorAll('.recent-list .recent-name')].map((x) => x.textContent ?? '');
const noticeText = (): string => (a.els.notice.querySelector('.notice-text')?.textContent ?? '').replace(/\s+/g, ' ').trim();
const undoBtn = (): HTMLButtonElement | undefined => [...a.els.notice.querySelectorAll<HTMLButtonElement>('button')].find((b) => b.textContent === '되돌리기');

/** 두 줄을 넣고 앱이 그 저장소를 쓰게 한 뒤 id(null = 모두 지우기)를 지운다 */
async function dropOne(id: string | null): Promise<MemBackend> {
  const m = new MemBackend();
  const now = Date.now();
  await m.put({ id: recentId('r1.skp', 11), name: 'r1.skp', size: 11, time: now }, new Blob([new Uint8Array(11).fill(1)]));
  await m.put({ id: recentId('r2.skp', 12), name: 'r2.skp', size: 12, time: now - 60_000 }, new Blob([new Uint8Array(12).fill(2)]));
  a.recent = new RecentStore(m);
  a.closeNotice();
  await a.refreshRecent();
  await settle();
  await a.dropRecent(id);
  await settle();
  return m;
}

beforeAll(async () => {
  // 앱이 기다리지 않고 받는 조각을 미리 받아 둔다(ci-guard 5 — pan497이 미리 받는 것과 같은 모듈, 모두 맨 위 곁효과 없음)
  await (await import('../../src/app/panel')).loadPanelTabs();
  for (const m of [import('../../src/app/measure'), import('../../src/app/dimmarks'), import('../../src/app/release'), import('../../src/app/attrview'), import('../../src/app/picklist')]) await m;
  // jsdom Blob에는 arrayBuffer가 없을 수 있다(지우기 전에 되돌릴 바이트 읽기 — undo317 꼴 FileReader로)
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
  localStorage.removeItem(LAYOUT_KEY);
  history.replaceState(null, '', '/opencad-skp/');
  const root = document.body.appendChild(document.createElement('div'));
  root.id = 'app';
  const app = new SkpViewerApp(root);
  app.mount();
  a = app as unknown as Inner;
  expect(await a.ensureViewer()).toBe(true);
  expect(await until(() => !!a.measureTool), '측정 도구를 만드는 중').toBe(true);
  await settle();
});
afterAll(() => {
  a?.closeNotice();
  a?.measureTool?.dispose();
  a?.viewer?.dispose();
  document.body.innerHTML = '';
  history.replaceState(null, '', '/');
  localStorage.removeItem(LAYOUT_KEY);
  for (const f of undo.splice(0).reverse()) f();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

// ───────────────────────── 실제 앱: 지운 알림 ─────────────────────────

/** [이름, 지울 id(null = 모두 지우기), 되돌린 뒤 줄] */
const DROPS: [string, string | null][] = [
  ['✕ 한 줄(r1.skp)', recentId('r1.skp', 11)],
  ['모두 지우기', null],
];

type Act = (u: HTMLButtonElement) => void;
/** 24시간 시계를 울린다(울린 것은 모은 표에서 뺌) */
const fireLong: Act = () => {
  for (const [k, f] of [...long]) {
    long.delete(k);
    f();
  }
};
const pressUndo: Act = (u) => u.click();
/** 지운 뒤 하는 일 → [이름, 할 일, 그 뒤 되돌리기 단추가 붙어 있어야 하는지, 그 뒤 남은 20시간 넘는 시계 수] */
const AFTER: [string, Act, boolean, number][] = [
  ['아무것도 하지 않고 1초 셈을 모두(30번까지) 울림 — 올림·초점·숨은 탭 없이 10초 넘게 지남', () => void Array.from({ length: 30 }, () => ticks.shift()?.()), true, 1],
  ['20시간 넘는 시계가 울림(24시간)', fireLong, false, 0],
  ['알림 ✕로 닫음', () => (a.els.notice.lastElementChild as HTMLElement | null)?.click(), false, 0],
  ['다른 알림(오류)이 덮음', () => void a.showNotice('error', '다른 알림', '글'), false, 0],
  ['되돌리기를 누름', pressUndo, false, 0],
];
const CASES: [string, string | null, Act, boolean, number][] = DROPS.flatMap(([n, id]) => AFTER.map(([what, act, keep, left]): [string, string | null, Act, boolean, number] => [`${n} → ${what}`, id, act, keep, left]));

describe('499차: 최근 문서를 지운 알림 — 되돌리기 24시간(WCAG 2.2.1 20 Hour Exception, STEP 503 꼴)', () => {
  it.each(DROPS)('%s: 알림 글은 「최근 문서에서 지웠습니다」 + 지운 파일 이름 — 몇 초 글 0', async (_n, id) => {
    const bad: string[] = [];
    const errs = uncaught.length;
    const back = holdTimers();
    try {
      await dropOne(id);
      const t = noticeText();
      if (a.els.notice.hidden || !undoBtn()) bad.push(`시험 틀: 지운 알림·되돌리기 없음(${t})`);
      if (/\d\s*초/.test(t)) bad.push(`알림 글에 몇 초 글이 남음 — 「${t}」`);
      if (id && !t.includes('r1.skp')) bad.push(`지운 파일 이름이 없음 — 「${t}」`);
      if (!t.startsWith('최근 문서에서 지웠습니다')) bad.push(`알림 제목 — 「${t}」`);
    } finally {
      back();
      a.closeNotice();
    }
    for (const e of uncaught.slice(errs)) bad.push(`잡히지 않음 — ${e}`);
    expect(bad, bad.join('\n')).toEqual([]);
  });

  it.each(CASES)('%s', async (_n, id, act, keep, left) => {
    const bad: string[] = [];
    const errs = uncaught.length;
    const back = holdTimers();
    try {
      await dropOne(id);
      const u = undoBtn();
      if (!u) bad.push('시험 틀: 지운 뒤 되돌리기 없음');
      else {
        if (long.size !== 1 || ticks.length !== 0) bad.push(`지운 뒤 시계: 20시간 넘는 것 ${long.size}·1초 셈 ${ticks.length}(하나·0이어야 — 매초 세지 않고 한 번)`);
        act(u);
        await settle();
        if (u.isConnected !== keep) bad.push(`뒤 되돌리기 단추 ${u.isConnected ? '붙어 있음' : '떨어짐'}(${keep ? '남아야' : '떼야 — 쥔 바이트를 놓음'})`);
        if (long.size !== left) bad.push(`뒤 20시간 넘는 시계 ${long.size}(${left}이어야 — 닫히면 거둠)`);
        if (ticks.length) bad.push(`뒤 1초 셈이 남음 ${ticks.length}`);
        if (act === pressUndo && !(await until(() => rows().length === 2))) bad.push(`되돌리기를 눌러도 줄이 돌아오지 않음 [${rows().join(', ')}]`);
      }
    } finally {
      back();
      a.closeNotice();
    }
    for (const e of uncaught.slice(errs)) bad.push(`잡히지 않음 — ${e}`);
    expect(bad, bad.join('\n')).toEqual([]);
  });
});

// ───────────────────────── 사전·소스 글 ─────────────────────────

describe('499차: 사전 — 옛 시간 글 열쇠 0, 화면 이동 메뉴 넷은 앱 공통 기준 값', () => {
  it.each(LANGS)('%s: 「10초 안에 되돌릴 수 있습니다.」 열쇠 없음', (lang) => {
    expect(Object.keys(dict(lang)).filter((k) => k === OLD_TIME)).toEqual([]);
  });

  it.each(PAN_STD)('「%s」: 네 사전 값이 기준(STEP 501 원문)과 같음', (key, want) => {
    expect(Object.fromEntries(LANGS.map((l) => [l, dict(l)[key]]))).toEqual(want);
  });
});

describe('499차: 소스 글 — 되돌리기 시간 상수 하나(20시간 넘고 setTimeout 한도 2^31 − 1 ms 안)', () => {
  it('app.ts에 `const RECENT_UNDO_MS = 24 * 60 * 60 * 1000;` 하나, 값이 20시간 넘고 2^31 − 1 이하, 옛 1초 셈 꼴 0', () => {
    const app = code('src/app/app.ts');
    expect(app.match(/const RECENT_UNDO_MS = 24 \* 60 \* 60 \* 1000;/g)).toHaveLength(1);
    const m = /const RECENT_UNDO_MS = ([\d ]+(?:\* [\d ]+)*);/.exec(app);
    const ms = (m?.[1] ?? '0').split('*').reduce((x, y) => x * Number(y.trim()), 1);
    expect(ms).toBeGreaterThan(20 * HOUR);
    expect(ms).toBeLessThanOrEqual(2 ** 31 - 1);
    expect(app).not.toContain("box.matches(':hover,:focus-within')");
    expect(app).not.toContain(OLD_TIME);
  });
});
