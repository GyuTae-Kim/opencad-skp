// @vitest-environment jsdom
/**
 * 260차: 주소로 받는 값 견딤 감사(STEP 258·NC 243차와 같은 주제 — 기능·보안 쪽 견딤).
 * 기준: 앱이 주소에서 받는 값 — 시작 물음(?open=·?sample·?shared= — main.ts가 parseLaunch로 넘긴다), 주소 끝 파일 이름(launch.ts decodeURIComponent·app.ts openUrl),
 * 언어 마디(i18n.ts currentLanguage·languageUrl) — 이 깨졌거나 이상하거나 남이 만든 것이어도 앱은
 * (가) 잡히지 않은 예외·약속 거부가 없고, (나) ?open=이 받을 수 없는 주소(다른 출처·javascript:·data:·file:·blob:·빈 값·잘못된 주소 글, 받기 TypeError·404)면
 *     이미 있는 알림(「주소의 파일을 열 수 없습니다」·「"…" 파일을 받지 못했습니다」)으로 알리고 여는 중 덮개가 남지 않으며, (다) 남이 만든 이름이 HTML로 풀리지 않고(글로),
 * (라) 아주 긴 주소(128 KiB 물음 — 568차 전에는 1 MiB)·아주 많은 인자도 멈추지 않고, (마) 한 번 쓰는 인자(?shared)는 쓴 뒤 주소에서 지운다(다른 인자·해시는 쓴 글 그대로),
 * (바) 모르는·깨진 언어 마디는 한국어로 열고 앱을 멈추지 않는다.
 * (ㄱ) 소스 글: src에서 주소 값에 닿는 코드 줄(리드 셈 grep 꼴)을 파일마다 표(.runtime/r260/progress.md)와 견주고(표 밖에 새 자리가 생기면 실패),
 *     주소 끝 이름 풀기·주소 바꾸기가 try 안인지, 보기 링크(hashchange)가 없는지, 고친 줄 둘을 본다.
 * (ㄴ) 실제 앱(SkpViewerApp.mount + 실제 코어 뷰어 — 캔버스 그리기 문맥만 가짜 WebGL2, 해석 워커는 같은 스레드 — storagefail258 꼴)을 그 주소에 두고
 *     main.ts처럼 launch(parseLaunch(location.search, location.href))를 부른다. 받기는 가짜 fetch(실제 네트워크 없음). 긴 물음은 한 번만(메모리에서 만든다).
 * (ㄷ) 앱 틀 + 번역층(main.ts처럼)을 모르는·깨진 언어 마디에 세우고, 주소를 바꾸지 못하는 창(replaceState가 SecurityError)에서 언어를 바꾼다.
 * 경우마다 주소를 다시 두고, 끝나면 주소·가짜(fetch·replaceState 등)를 원래대로 돌린다.
 */
import { readFileSync, readdirSync } from 'node:fs';
import { resolve, sep } from 'node:path';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { FakeGL, fake2d } from '../fakegl/fakegl';
import { SAMPLE_NAME, sampleSkpBytes } from '../../src/app/sample';
import { parseLaunch, type LaunchRequest } from '../../src/app/launch';
import { installLocalization } from '../../src/app/i18n';
import { SkpViewerApp } from '../../src/app/app';
import type { SkpDoc } from '../../src/app/doc';

// ───────────────────────── (ㄱ) 소스 글 ─────────────────────────

const SRC = resolve(__dirname, '../../src');
const read = (f: string): string => readFileSync(resolve(SRC, f), 'utf8');
/** 주소 값에 닿는 줄(리드 셈 grep과 같은 꼴) */
const SITE = /location\.(?:hash|search|href)|URLSearchParams|hashchange|decodeURIComponent\(|history\.(?:replace|push)State/;
/** progress.md 표의 자리: 파일마다 닿는 코드 줄 수(주석 줄 빼고) */
const SITES: Record<string, number> = {
  // 자동 확인 openUrl의 기본 이름·?shared 지우기(260차 — 물음 조각·조각 거르기·주소 바꾸기).
  // 유입 ④-1 +6: 넘겨진 끝 주소 검사·받은 주소(링크 복사)의 기준 주소, 다른 사이트 확인 창 「취소」의 ?open 지우기(물음 조각·조각 거르기·주소 바꾸기 — try 안), 링크 복사의 앱 쪽 주소
  // 483차 +2: 문서를 바꿀 때(setDoc) 주소의 ?open 링크 풀기(parseLaunch(location.search, …))와 그 주소를 openUrl이 doc.url을 짓는 꼴로(location.href 기준) —
  // 링크 파일이 아닌 문서면 ?open 지우기(dropOpenArg — 「취소」 갈래와 같은 셈 한 곳, 주소 바꾸기는 try 안 그대로)
  'app/app.ts': 12,
  // 355차: 받은 파일 이름 풀기(downloadName — 주소 끝·서버 이름 %풀기, try 안)
  'app/format.ts': 1,
  // 처음 언어·처음 제목 원문·언어 바꾸기 주소·주소 바꾸기
  'app/i18n.ts': 4,
  // 물음 풀기(URLSearchParams 둘). 524차 −1: 주소 끝 이름 풀기는 format.ts downloadName으로(자동화 API·서버 이름과 한 규칙 — 그쪽 try 안 한 줄)
  'app/launch.ts': 2,
  // 시작 물음 넘기기. 485차 +1: 처음 쪽 주소(startUrl — 설치 앱 첫 시작의 같은 targetURL을 한 번 건너뛸 기준, 견주기만)
  'app/main.ts': 2,
};
const isComment = (t: string): boolean => t.startsWith('*') || t.startsWith('/*') || t.startsWith('//');
/** 그 줄이 try 안이다: 같은 줄에 `try {`가 있거나, 바로 위(3줄 안)에 `try {`가 있고 그 사이에 블록을 닫는 줄이 없다 */
function insideTry(lines: readonly string[], i: number): boolean {
  if (lines[i]!.includes('try {')) return true;
  for (let j = i - 1; j >= Math.max(0, i - 3); j--) {
    const t = lines[j]!.trim();
    if (t.startsWith('}')) return false;
    if (/(^|[\s;{])try \{$/.test(t)) return true;
  }
  return false;
}

describe('260차: 주소 값에 닿는 자리(소스 글)', () => {
  it('닿는 코드 줄은 표의 파일·수 그대로이고, 주소 끝 이름 풀기·주소 바꾸기는 try 안이며, 보기 링크(해시) 듣기는 없고, 고친 줄 둘이 있다', () => {
    const files = (readdirSync(SRC, { recursive: true }) as string[]).filter((f) => f.endsWith('.ts')).map((f) => f.split(sep).join('/'));
    const found: Record<string, number> = {};
    const bare: string[] = [];
    for (const f of files) {
      const lines = read(f).split('\n');
      lines.forEach((line, i) => {
        if (isComment(line.trim()) || !SITE.test(line)) return;
        found[f] = (found[f] ?? 0) + 1;
        if (/decodeURIComponent\(|history\.(?:replace|push)State/.test(line) && !insideTry(lines, i)) bare.push(`${f}:${i + 1} ${line.trim()}`);
      });
    }
    expect(found).toEqual(SITES);
    expect(bare).toEqual([]);
    // SKP에는 보기 링크(해시)가 없다 — hashchange를 듣는 자리 0
    expect(files.filter((f) => read(f).includes('hashchange'))).toEqual([]);
    // 고친 줄: ?shared 지우기는 launch에서 물음 조각만 걸러(빈 값도 — 다른 인자는 쓴 글 그대로) · 언어 바꾸기의 주소 바꾸기는 try
    // (304차: 이름은 대소문자를 가리지 않는다 — parseLaunch와 같은 기준, openlink304)
    const app = read('app/app.ts');
    const launch = app.slice(app.indexOf('  async launch(req: LaunchRequest)'), app.indexOf('  async openShared('));
    // 526차: 함께 온 공유 파일 수(&files=)도 ?shared와 함께 지운다
    expect(launch).toMatch(/const rest = all\.filter\(\(p\) => !\[\.\.\.new URLSearchParams\(p\)\.keys\(\)\]\.some\(\(k\) => k\.toLowerCase\(\) === 'shared' \|\| \(req\.kind === 'shared' && k\.toLowerCase\(\) === 'files'\)\)\);/);
    expect(app.slice(app.indexOf('  async openShared('))).not.toContain('searchParams.delete');
    expect(read('app/i18n.ts')).toMatch(/try \{ history\.replaceState\(history\.state,'',url\.pathname\+url\.search\+url\.hash\); \} catch \{/);
  });
});

// ───────────────────────── 해석 워커를 같은 스레드에서(storagefail258 꼴) ─────────────────────────

/** 지금 해석 워커(ParseClient가 만든 것 — 끝내면 null) */
let current: FakeParseWorker | null = null;
/** 워커 쪽 self 흉내: 워커 모듈이 onmessage를 달고 postMessage로 답한다 */
const scope = {
  onmessage: null as ((ev: MessageEvent) => unknown) | null,
  postMessage(data: unknown): void {
    const w = current;
    if (w) setTimeout(() => w.deliver(data), 0);
  },
};
/** 해석 워커 흉내(같은 스레드). 풀기·지문 워커는 만들지 못한다(해석기가 같은 스레드에서 푼다) */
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
    if (!this.dead) this.onmessage?.({ data } as MessageEvent);
  }
  terminate(): void {
    this.dead = true;
    if (current === this) current = null;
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

/** 주소창 꼴(브라우저가 고른 꼴로 견준다 — 주소 글을 그대로 두는지) */
const norm = (path: string): string => {
  const u = new URL(path, location.origin);
  return u.pathname + u.search + u.hash;
};
const where = (): string => location.pathname + location.search + location.hash;

// 잡히지 않은 예외·약속 거부(process·창 — vitest도 따로 잡아 실행을 실패로 한다)
const uncaught: string[] = [];
const onRejection = (r: unknown): void => void uncaught.push(`약속 거부: ${String(r)}`);
const onException = (e: unknown): void => void uncaught.push(`예외: ${String(e)}`);
const onWinError = (e: ErrorEvent): void => void uncaught.push(`창 오류: ${String(e.error ?? e.message)}`);
const onWinRejection = (e: PromiseRejectionEvent): void => void uncaught.push(`창 약속 거부: ${String(e.reason)}`);
beforeAll(() => {
  process.on('unhandledRejection', onRejection);
  process.on('uncaughtException', onException);
  window.addEventListener('error', onWinError);
  window.addEventListener('unhandledrejection', onWinRejection);
});
afterAll(() => {
  process.off('unhandledRejection', onRejection);
  process.off('uncaughtException', onException);
  window.removeEventListener('error', onWinError);
  window.removeEventListener('unhandledrejection', onWinRejection);
  history.replaceState(null, '', '/');
});

// ───────────────────────── (ㄴ) 실제 앱: 시작 물음 ─────────────────────────

/** 시험에서 부르는 앱 안쪽 */
interface Inner {
  doc: SkpDoc | null;
  viewer: { dispose(): void } | null;
  measureTool: { dispose(): void } | null;
  busy: boolean;
  parsingSeq: number;
  els: { busy: HTMLElement; busyTitle: HTMLElement; start: HTMLElement; notice: HTMLElement; docName: HTMLElement };
  ensureViewer(): Promise<boolean>;
  launch(req: LaunchRequest): Promise<void>;
  openUrl(url: string): Promise<void>;
  closeNotice(): void;
  loadFailed(name: string, retry: () => unknown, error: unknown, key?: string): void;
}

const SAMPLE = sampleSkpBytes();
/** 남이 만든 파일 이름(HTML로 풀리면 그림 마디가 생긴다) */
const EVIL = '<img src=x onerror=alert(1)>';

/** 가짜 fetch가 받은 주소와 그때 여는 중 덮개(제목 글·HTML로 풀린 마디가 있는지) */
const fetched: { url: string; title: string; html: boolean }[] = [];
let app: Inner;
/** 끝 이름으로 갈래: …cors.skp는 TypeError(같은 출처 주소가 다른 출처로 넘겨 CORS 거절), …missing.skp는 404, 그 밖은 예제 바이트 */
async function fakeFetch(input: RequestInfo | URL): Promise<Response> {
  const url = String(input);
  fetched.push({ url, title: app.els.busyTitle.textContent ?? '', html: !!app.els.busy.querySelector('img, [onerror]') });
  if (url.endsWith('cors.skp')) throw new TypeError('Failed to fetch');
  if (url.endsWith('missing.skp')) return { ok: false, status: 404, blob: async () => new Blob([]) } as unknown as Response;
  return { ok: true, status: 200, blob: async () => new Blob([SAMPLE as BlobPart]) } as unknown as Response;
}

/** 앱을 그 주소에 두고 main.ts처럼 시작 물음을 처리한다(끝날 때까지). 처리에 걸린 시간(ms) */
async function launchAt(path: string): Promise<number> {
  history.replaceState(null, '', path);
  app.closeNotice();
  fetched.length = 0;
  const t = performance.now();
  await app.launch(parseLaunch(location.search, location.href));
  const ms = performance.now() - t;
  await settle();
  return ms;
}
/** 알림 상자(제목 b·글 span) */
const notice = (): { shown: boolean; title: string; text: string } => {
  const n = app.els.notice;
  return { shown: !n.hidden, title: n.querySelector('.notice-text > b')?.textContent ?? '', text: n.querySelector('.notice-text > span')?.textContent ?? '' };
};
/** (나) 여는 중 덮개·해석 표시가 남지 않음 */
const idle = (what: string): void => void expect.soft([app.els.busy.hidden, app.busy, app.parsingSeq], `${what} — 여는 중 덮개·해석 표시가 남지 않음`).toEqual([true, false, 0]);

const undo: (() => void)[] = [];

describe('260차: 실제 앱 — 시작 물음이 깨졌거나 이상하거나 남이 만든 것이어도', () => {
  beforeAll(async () => {
    // 앱이 기다리지 않고 받는 조각(탭 몸통·측정 도구·치수 끝 표시·문맥 복구·예제 만들기·속성 사전 칸)을 미리 받아 둔다(ci-guard 5 — 모두 맨 위 곁효과 없음)
    await (await import('../../src/app/panel')).loadPanelTabs();
    for (const m of [import('../../src/app/measure'), import('../../src/app/dimmarks'), import('../../src/app/release'), import('../../src/app/attrview')]) await m;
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
    vi.stubGlobal('fetch', fakeFetch);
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
    // 그림 주소(jsdom에 없다 — 문서의 견본·미리보기)
    const u = URL as unknown as Record<string, unknown>;
    const urls = [u.createObjectURL, u.revokeObjectURL];
    u.createObjectURL = () => 'blob:r260';
    u.revokeObjectURL = () => {};
    undo.push(() => ([u.createObjectURL, u.revokeObjectURL] = urls));
    // ResizeObserver·matchMedia(jsdom에 없다 — 코어 뷰어·덧그림 층·앱 미디어 질의)
    vi.stubGlobal(
      'ResizeObserver',
      class {
        observe(): void {}
        unobserve(): void {}
        disconnect(): void {}
      },
    );
    vi.stubGlobal('matchMedia', (media: string) => ({ matches: false, media, onchange: null, addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {}, dispatchEvent: () => true }));
    // 캔버스 그리기 문맥: webgl2는 가짜 WebGL2(캔버스마다 하나), 2d는 가짜 2D(뷰 큐브)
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
    history.replaceState(null, '', '/opencad-skp/');
    const root = document.body.appendChild(document.createElement('div'));
    root.id = 'app';
    const made = new SkpViewerApp(root);
    made.mount();
    app = made as unknown as Inner;
    expect(await app.ensureViewer()).toBe(true);
    await until(() => !!app.measureTool, '측정 도구를 만드는 중');
    await settle();
  });
  afterAll(() => {
    app?.measureTool?.dispose();
    app?.viewer?.dispose();
    document.body.innerHTML = '';
    history.replaceState(null, '', '/');
    for (const f of undo.splice(0).reverse()) f();
    vi.unstubAllGlobals();
  });

  // 유입 ④-1: 다른 사이트 https 주소는 이제 확인 창 뒤 받는다(openurl.test) — 받지 않는 것은 다른 사이트 http·http(s) 밖 주소(공용 규칙 까닭 글)
  it('(나) ?open=이 받을 수 없는 주소(다른 사이트 http·javascript:·data:·file:·blob:·빈 값·잘못된 주소 글): 받지 않고 「주소의 파일을 열 수 없습니다」, 덮개 없음, 주소 그대로', async () => {
    const errs = uncaught.length;
    const before = app.doc;
    const INSECURE = '다른 사이트의 파일은 https 주소만 열 수 있습니다.';
    const SCHEME = 'http·https 주소의 파일만 열 수 있습니다.';
    const EMPTY = 'open 인자에 열 파일 주소가 없습니다.';
    const cases: [string, string][] = [
      ['?open=http://evil.example/m.skp', INSECURE],
      ['?open=javascript:alert(1)', SCHEME],
      ['?open=data:application/octet-stream;base64,AAAA', SCHEME],
      ['?open=file:///etc/passwd', SCHEME],
      // 이 출처의 blob: 주소도(남이 만든 것 — 받는 길은 http(s)만)
      [`?open=blob:${location.origin}/0f0f`, SCHEME],
      ['?open=', EMPTY],
      ['?open=%20', EMPTY],
      ['?open=http://[::1', '열 파일 주소를 읽지 못했습니다: http://[::1'],
    ];
    for (const [q, text] of cases) {
      await launchAt(`/opencad-skp/${q}#v`);
      expect.soft([fetched.length, notice()], q).toEqual([0, { shown: true, title: '주소의 파일을 열 수 없습니다', text }]);
      expect.soft(where(), `${q} — 주소 그대로(한 번 쓰는 인자가 아님)`).toBe(norm(`/opencad-skp/${q}#v`));
      idle(q);
    }
    expect.soft(app.doc, '앞 문서 그대로').toBe(before);
    expect(uncaught.slice(errs), '(가) 잡히지 않은 예외·약속 거부').toEqual([]);
  });

  it('(나) 같은 출처 주소를 받지 못함(받기 TypeError — 다른 출처로 넘겨 CORS 거절, 404): 「"…" 파일을 받지 못했습니다」와 까닭, 덮개 없음', async () => {
    const errs = uncaught.length;
    const cases: [string, string, string][] = [
      ['/cors.skp', 'cors.skp', 'Failed to fetch'],
      ['/x/missing.skp', 'missing.skp', 'HTTP 404'],
    ];
    for (const [path, name, why] of cases) {
      await launchAt(`/opencad-skp/?open=${path}`);
      expect.soft(fetched.map((f) => f.url), path).toEqual([location.origin + path]);
      expect.soft(notice(), path).toEqual({ shown: true, title: `"${name}" 파일을 받지 못했습니다`, text: why });
      idle(path);
    }
    expect(uncaught.slice(errs), '(가) 잡히지 않은 예외·약속 거부').toEqual([]);
  });

  it('(가)·(다) 주소 끝 이름: 풀 수 없는 %E0%A4%A는 그대로 쓰고, 남이 만든 <img …>는 글로(덮개 제목·문서 이름·창 제목·알림) — HTML로 풀리지 않는다', async () => {
    const errs = uncaught.length;
    // %25 꼴: 주소 경로가 글자 그대로 %E0%A4%A(decodeURIComponent가 URIError — 이름은 그대로)
    await launchAt('/opencad-skp/?open=/m%25E0%25A4%25A.skp');
    expect.soft([app.doc?.name, notice().shown, fetched.map((f) => f.url)], '풀 수 없는 이름').toEqual(['m%E0%A4%A.skp', false, [`${location.origin}/m%E0%A4%A.skp`]]);
    idle('풀 수 없는 이름');
    // 남이 만든 이름으로 연다(받기 성공)
    await launchAt(`/opencad-skp/?open=/${encodeURIComponent(EVIL)}.skp`);
    const name = `${EVIL}.skp`;
    expect.soft(fetched.map((f) => [f.title, f.html]), '(다) 여는 중 덮개 제목은 글').toEqual([[`${name} 여는 중…`, false]]);
    expect.soft([app.doc?.name, app.els.docName.textContent, document.title.startsWith(`${name} - `), notice().shown], '(다) 문서 이름·창 제목은 글').toEqual([name, name, true, false]);
    expect.soft([document.querySelector('[onerror]'), document.body.innerHTML.includes('<img src="x"')], '(다) HTML로 풀린 마디 없음').toEqual([null, false]);
    idle('남이 만든 이름');
    // 받지 못한 알림·잘못된 주소 글 알림에 든 남이 만든 글
    await launchAt(`/opencad-skp/?open=/${encodeURIComponent(EVIL)}missing.skp`);
    expect.soft(notice(), '(다) 받지 못한 알림').toEqual({ shown: true, title: `"${EVIL}missing.skp" 파일을 받지 못했습니다`, text: 'HTTP 404' });
    await launchAt(`/opencad-skp/?open=${encodeURIComponent(`http://[${EVIL}`)}`);
    expect.soft(notice(), '(다) 잘못된 주소 글 알림').toEqual({ shown: true, title: '주소의 파일을 열 수 없습니다', text: `열 파일 주소를 읽지 못했습니다: http://[${EVIL}` });
    expect.soft(app.els.notice.querySelector('img, [onerror]'), '(다) 알림에 HTML로 풀린 마디 없음').toBeNull();
    idle('알림');
    expect(uncaught.slice(errs), '(가) 잡히지 않은 예외·약속 거부').toEqual([]);
  });

  it('(가) ?sample의 이상한 값은 보지 않고 예제를 열며, 자동 확인 손잡이 openUrl(이름 없이)의 잘못된 주소 글은 부른 쪽이 거부를 받는다(덮개·알림 없음)', async () => {
    const errs = uncaught.length;
    await launchAt('/opencad-skp/?sample=%3Cscript%3E&sample=%E0%A4%A#x');
    expect.soft([app.doc?.name, notice().shown, where()], '?sample 이상한 값').toEqual([SAMPLE_NAME, false, norm('/opencad-skp/?sample=%3Cscript%3E&sample=%E0%A4%A#x')]);
    idle('?sample');
    fetched.length = 0;
    await expect(app.openUrl('http://[::1')).rejects.toMatchObject({ name: 'TypeError' });
    expect.soft([notice().shown, fetched.length, app.doc?.name], '자동 확인 손잡이 — 받지 않음·앞 문서 그대로').toEqual([false, 0, SAMPLE_NAME]);
    idle('자동 확인 손잡이');
    expect(uncaught.slice(errs), '(가) 잡히지 않은 예외·약속 거부').toEqual([]);
  });

  it('(마) ?shared는 쓴 뒤 주소에서 지운다 — 없는 열쇠·한 번 쓸 자리·빈 값·감싼 열쇠 이름의 :none도, 다른 인자·해시는 쓴 글 그대로', async () => {
    const errs = uncaught.length;
    const LOST = '이 브라우저에 저장해 둔 사본이 지워졌습니다. 파일을 다시 골라 여세요.';
    const cases: [string, string, { title: string; text: string }][] = [
      // 값 없는 ?sample·%20 꼴은 URLSearchParams로 다시 쓰면 sample=·+로 바뀐다
      ['?sample&q=a%20b&shared=nope.skp%3A1#view', '/opencad-skp/?sample&q=a%20b#view', { title: '"nope.skp" 파일을 찾지 못했습니다', text: LOST }],
      ['?shared=shared:123:big.skp', '/opencad-skp/', { title: '"big.skp" 파일을 찾지 못했습니다', text: '공유 받은 사본이 지워졌습니다. 다시 공유하거나 "열기"로 골라 주세요.' }],
      // 빈 값: 알림만 — 새로 고쳐도 또 알리지 않게 지운다
      ['?shared=#h', '/opencad-skp/#h', { title: '주소의 파일을 열 수 없습니다', text: '공유 받은 파일을 찾지 못했습니다.' }],
      ['?x=%7E&shar%65d=:none', '/opencad-skp/?x=%7E', { title: '공유 받은 파일을 열지 못했습니다', text: '공유에 파일이 없었습니다. .skp 파일을 공유해 주세요.' }],
    ];
    for (const [q, after, n] of cases) {
      const prev = app.doc;
      await launchAt(`/opencad-skp/${q}`);
      expect.soft(where(), `${q} (마) 주소`).toBe(norm(after));
      expect.soft(notice(), q).toEqual({ shown: true, ...n });
      expect.soft(app.doc, `${q} 앞 문서 그대로`).toBe(prev);
      idle(q);
    }
    expect(uncaught.slice(errs), '(가) 잡히지 않은 예외·약속 거부').toEqual([]);
  });

  it('(라) 128 KiB 물음·인자 2,000개: 멈추지 않고 끝나며(5초 안) ?shared 조각만 빠진다', async () => {
    const errs = uncaught.length;
    const many = Array.from({ length: 2000 }, (_, i) => `k${i}=${i}`).join('&');
    const keep = `?${many}&pad=${'x'.repeat(1 << 17)}`;
    const ms = await launchAt(`/opencad-skp/${keep}&shared=nope.skp%3A1#end`);
    expect.soft(ms, '(라) 처리 시간(ms)').toBeLessThan(5_000);
    // 긴 글을 실패 출력에 싣지 않게 참거짓·길이로 견준다
    expect.soft([location.search === keep, location.search.length - keep.length, location.hash], '(마) ?shared 조각만 빠짐').toEqual([true, 0, '#end']);
    expect.soft(notice(), '(라) 알림').toEqual({ shown: true, title: '"nope.skp" 파일을 찾지 못했습니다', text: '이 브라우저에 저장해 둔 사본이 지워졌습니다. 파일을 다시 골라 여세요.' });
    idle('긴 물음');
    expect(uncaught.slice(errs), '(가) 잡히지 않은 예외·약속 거부').toEqual([]);
  });
});

// ───────────────────────── (ㄷ) 앱 틀·번역층: 언어 마디 ─────────────────────────

const pick = (code: string): HTMLButtonElement => document.querySelector<HTMLButtonElement>(`[data-language="${code}"]`)!;
const trigger = (): HTMLButtonElement => document.querySelector<HTMLButtonElement>('.language-trigger')!;

describe('260차: 언어 마디 — 모르는·깨진 마디는 한국어로 열고, 주소를 바꾸지 못하는 창에서도 언어를 바꾼다', () => {
  let dispose: (() => void) | undefined;
  /** 앞 틀을 거둔다(번역층 닫기·칸 비우기·주소 처음으로) */
  function cleanup(): void {
    dispose?.();
    dispose = undefined;
    document.body.innerHTML = '';
    history.replaceState(null, '', '/');
  }
  afterAll(cleanup);

  /** 앱 틀과 번역층(main.ts처럼 — 사전을 받지 못한 알림은 앱 loadFailed로)을 그 주소에 새로 세운다 */
  async function mount(path: string): Promise<{ notice: HTMLElement; start: HTMLElement }> {
    cleanup();
    history.replaceState(null, '', path);
    const root = document.body.appendChild(document.createElement('div'));
    root.id = 'app';
    const made = new SkpViewerApp(root);
    made.mount();
    dispose = await installLocalization(root, (...x) => made.loadFailed(...x));
    await settle();
    return (made as unknown as Inner).els;
  }

  it('(바) 모르는 언어 마디(/xx/)·깨진 언어 마디(%E0%A4%A)·모르는 ?lang=: 한국어로 서고 알림 없이, 메뉴로 언어를 바꾸면 다른 인자·해시는 그대로', async () => {
    const errs = uncaught.length;
    for (const path of ['/opencad-skp/%E0%A4%A/?lang=%E0%A4%A', '/opencad-skp/?lang=xx', '/opencad-skp/xx/?sample&q=a%20b#view']) {
      const els = await mount(path);
      expect.soft([document.documentElement.lang, pick('ko')?.getAttribute('aria-checked'), els.notice.hidden, where()], path).toEqual(['ko', 'true', true, norm(path)]);
    }
    // 마지막(모르는 마디 /xx/)에서 메뉴로 영어: 이 컴퓨터(개발 서버) 꼴 앱 뿌리 /opencad-skp/en/(i18n.ts 202~205), 다른 인자·해시는 쓴 글 그대로
    pick('en').click();
    await until(() => document.documentElement.lang === 'en' && !trigger().disabled, '영어로 바꾸는 중');
    await settle();
    expect.soft([where(), pick('en').getAttribute('aria-checked')], '영어로').toEqual([norm('/opencad-skp/en/?sample&q=a%20b#view'), 'true']);
    expect(uncaught.slice(errs), '(가) 잡히지 않은 예외·약속 거부').toEqual([]);
  });

  it('(가) 주소를 바꾸지 못하는 창(history.replaceState가 SecurityError — 사이트 틀 sandbox 등)에서 언어를 바꾸면 주소는 그대로 두고 화면을 바꾸며 잡히지 않은 거부가 없다', async () => {
    const errs = uncaught.length;
    const path = '/opencad-skp/?sample#view';
    const els = await mount(path);
    const block = vi.spyOn(history, 'replaceState').mockImplementation(() => {
      throw new DOMException('이 창은 주소를 바꿀 수 없다', 'SecurityError');
    });
    try {
      pick('en').click();
      await until(() => block.mock.calls.length > 0 && !trigger().disabled, '영어로 바꾸는 중');
      await settle();
    } finally {
      block.mockRestore();
    }
    const korean = [...els.start.querySelectorAll('button')].filter((b) => /[가-힣]/.test(b.textContent ?? '')).map((b) => b.textContent);
    expect.soft([document.documentElement.lang, pick('en').getAttribute('aria-checked'), els.notice.hidden, where(), korean], '화면은 영어·주소는 그대로').toEqual(['en', 'true', true, norm(path), []]);
    expect(uncaught.slice(errs), '(가) 잡히지 않은 예외·약속 거부').toEqual([]);
  });
});
