// @vitest-environment jsdom
/**
 * 303차: 새 판 배포 뒤 열린 탭 견딤 감사(NC 289·STEP 301차와 같은 주제) — 앱은 차수마다 main에 배포되고 사용자는 앱 탭을 연 채(모형·장면·측정 상태로) 새 판을 맞는다.
 * 기준: (가) 옛 탭이 새 배포 뒤 받는 나눠 받는 조각·워커 스크립트가 없으면(404) 알아듣는 글과 새로 고침 길, (나) 한 탭의 「새로 고침」(SKIP_WAITING)이 옛 캐시를 지운 뒤
 * 다른 옛 탭도 같은 안내를 받고 그 탭의 「새로 고침」이 실제로 다시 읽음, (다) 새 판 띠는 하나·초점을 빼앗지 않음·판 A→B→C에도 누를 수 있음·「나중에」 뒤 같은 판은 다시 뜨지 않음,
 * (라) 설치가 조각 하나 404·용량 부족이면 새 판을 쓰지 않고 옛 판 그대로(반쯤 담긴 캐시 없음), (마) 옛 워커 캐시에 새 판 쪽이 섞이지 않아 오프라인에서 옛 판이 온전히 열림,
 * (바) 판이 바뀌어도 캐시가 쌓이지 않고 같은 출처의 다른 앱 캐시·최근 문서(IndexedDB)는 그대로.
 * (ㄱ) 서비스 워커: tools/sw-template.js를 가짜 self·caches·fetch로 돌린다(pwa.test 꼴 — 판 A·B·C가 같은 캐시 저장소를 쓰고, addAll은 브라우저처럼 한꺼번에).
 * (ㄴ) 실제 앱(jsdom): 해석 워커 스크립트를 받지 못하는 가짜 Worker(응답 없이 글 없는 error 사건 — 브라우저의 404 꼴)로 파일 열기,
 *     site-kit registerServiceWorker + 가짜 SwContainer(navigator.serviceWorker로도 둔다)로 offerUpdate. jsdom은 탐색하지 않아 앱의 다시 읽기는 가상 콘솔 「Not implemented: navigation」으로 센다.
 * 어긴 것 목록 전체를 메시지로 낸다. 파일 끝에 바꾼 전역(Worker·fetch·navigator.serviceWorker·창·프로세스 듣기·가상 콘솔 듣기)을 되돌린다(공용 18·19번 — 남은 시계는 setupFiles가 비운다).
 */
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { fillTemplate } from 'opencad-site-kit/pwa/sw-plugin';
import { registerServiceWorker, type SwContainer, type SwRegistration, type SwWorker } from 'opencad-site-kit/pwa/client';
import { chunkFailText } from '../../src/app/core';
import { catchNavigations } from './navigations';

// ───────────────────────── (ㄱ) 서비스 워커 ─────────────────────────

const SCOPE = 'https://x.test/app/';
const TEMPLATE = readFileSync(resolve(__dirname, '../../tools/sw-template.js'), 'utf8');

/** 판 하나의 배포 파일(주소 → 글): 쪽 둘(뿌리·언어 쪽 — <base href="../">와 공유 그림), 첫 화면 스크립트·스타일, 나눠 받는 조각(측정·해석 워커), 앱 정보 */
function deploy(v: string): Map<string, string> {
  const head = `<link rel="stylesheet" href="./assets/index-${v}.css"><script type="module" src="./assets/index-${v}.js"></script>`;
  return new Map([
    [SCOPE, `<!doctype html><title>${v}</title>${head}`],
    [`${SCOPE}en/`, `<!doctype html><base href="../"><meta property="og:image" content="${SCOPE}assets/i18n/en/og/opencad.jpg"><title>${v}</title>${head}`],
    [`${SCOPE}assets/index-${v}.js`, `entry ${v}`],
    [`${SCOPE}assets/index-${v}.css`, `css ${v}`],
    [`${SCOPE}assets/measure-${v}.js`, `measure ${v}`],
    [`${SCOPE}assets/parse.worker-${v}.js`, `parse ${v}`],
    [`${SCOPE}manifest.webmanifest`, `{"v":"${v}"}`],
  ]);
}
/** 판의 미리 담을 목록(tools/site.mjs precache 꼴 — 앱 뿌리 기준 상대, 주소 차례) */
const precacheOf = (v: string): string[] => ['./', `assets/index-${v}.css`, `assets/index-${v}.js`, `assets/measure-${v}.js`, `assets/parse.worker-${v}.js`, 'en/', 'manifest.webmanifest'];
/** 그 판의 쪽이 부르는 조각 전부(첫 화면 + 나눠 받는 조각) */
const chunksOf = (v: string): string[] => precacheOf(v).filter((p) => p.startsWith('assets/'));

interface Net {
  files: Map<string, string>;
  online: boolean;
  /** 설치 담기가 저장 공간 부족으로 거절됨 */
  quota: boolean;
}
type Stores = Map<string, Map<string, Response>>;
const keyOf = (r: unknown): string => (typeof r === 'string' ? r : (r as { url: string }).url);
const titleOf = (html: string): string => html.match(/<title>(\w)<\/title>/)?.[1] ?? '?';

/** 판 v의 서비스 워커(tools/sw-template.js)를 가짜 self·caches·fetch·Request로 돌린다. stores는 판끼리 함께 쓰는 캐시 저장소 */
function worker(v: string, net: Net, stores: Stores, active: boolean) {
  const on = new Map<string, (e: unknown) => void>();
  const log = { skipWaiting: 0, claim: 0, idb: 0 };
  const fetchNet = async (r: unknown): Promise<Response> => {
    if (!net.online) throw new TypeError('Failed to fetch');
    const body = net.files.get(keyOf(r).replace(/\?.*$/, ''));
    const res = body === undefined ? new Response('Not Found', { status: 404 }) : new Response(body);
    // 같은 출처 응답(브라우저의 type 'basic')
    Object.defineProperty(res, 'type', { value: 'basic' });
    return res;
  };
  const caches = {
    open: async (n: string) => {
      let box = stores.get(n);
      if (!box) stores.set(n, (box = new Map()));
      const b = box;
      return {
        put: async (r: unknown, res: Response) => void b.set(keyOf(r), res),
        match: async (r: unknown) => b.get(keyOf(r))?.clone(),
        // 브라우저 addAll처럼 한꺼번에: 하나라도 받지 못하거나(404) 넣지 못하면(용량) 아무것도 넣지 않고 거부
        addAll: async (rs: unknown[]) => {
          const got: [string, Response][] = [];
          for (const r of rs) {
            const res = await fetchNet(r);
            if (!res.ok) throw new TypeError(`Request failed (${res.status})`);
            got.push([keyOf(r), res]);
          }
          if (net.quota) throw new DOMException('저장 공간이 모자란다', 'QuotaExceededError');
          for (const [k, res] of got) b.set(k, res);
        },
      };
    },
    keys: async () => [...stores.keys()],
    delete: async (n: string) => stores.delete(n),
  };
  /** 워커 안 Request(상대 주소는 워커 자리 — 앱 뿌리 — 기준) */
  class Req {
    readonly url: string;
    constructor(u: string) {
      this.url = new URL(u, SCOPE).href;
    }
  }
  const self = {
    location: { origin: 'https://x.test' },
    registration: { scope: SCOPE, active: active ? {} : null },
    clients: { claim: async () => void log.claim++ },
    skipWaiting: async () => void log.skipWaiting++,
    addEventListener: (t: string, f: (e: unknown) => void) => void on.set(t, f),
  };
  // 판 바뀜(설치·활성)은 최근 문서·공유 받기 자리(IndexedDB)를 열지 않는다 — 열면 센다
  const idb = {
    open: () => {
      log.idb++;
      throw new Error('판 바뀜이 IndexedDB를 열었다');
    },
  };
  new Function('self', 'caches', 'fetch', 'indexedDB', 'Request', fillTemplate(TEMPLATE, { version: v.repeat(16), precache: precacheOf(v) }))(self, caches, fetchNet, idb, Req);
  const life = async (type: 'install' | 'activate'): Promise<void> => {
    let p: Promise<unknown> = Promise.resolve();
    on.get(type)!({ waitUntil: (x: Promise<unknown>) => (p = x) });
    await p;
  };
  /** 요청 하나(가로채지 않으면 undefined) — 상태와 글, 거부면 'fail'(브라우저는 그 받기를 실패로) */
  const fire = async (path: string, navigate = false): Promise<{ status: number | 'fail'; text: string } | undefined> => {
    let p: Promise<Response> | undefined;
    on.get('fetch')!({ request: { url: SCOPE + path, method: 'GET', mode: navigate ? 'navigate' : 'no-cors', headers: new Headers() }, respondWith: (x: Promise<Response>) => (p = x) });
    if (!p) return undefined;
    try {
      const r = await p;
      return { status: r.status, text: await r.text() };
    } catch {
      return { status: 'fail', text: '' };
    }
  };
  return { install: () => life('install'), activate: () => life('activate'), message: (data: unknown) => on.get('message')!({ data }), fire, log, cache: `opencad-skp-${v.repeat(16)}` };
}

describe('303차 (ㄱ) 서비스 워커 — 판 A → B → C', () => {
  it('설치·활성 → 새 배포 뒤 옛 워커 탭의 쪽·조각·오프라인(마) → 새 판 설치 실패(라) → 설치·다른 탭 새로 고침·활성(바) → 옛 탭 옛 조각(나) → 판 C', async () => {
    const bad: string[] = [];
    const others = ['opencad-nc-0123456789abcdef', 'opencad-step-0123456789abcdef'];
    const stores: Stores = new Map(others.map((n) => [n, new Map([[`${SCOPE}x`, new Response('다른 앱')]])]));
    const net: Net = { files: deploy('a'), online: true, quota: false };
    const text = async (cache: string, url: string): Promise<string> => (await stores.get(cache)?.get(url)?.clone().text()) ?? '(없음)';

    // 판 A 처음 설치(맡은 워커 없음 — 바로 쓴다)·활성
    const a = worker('a', net, stores, false);
    await a.install();
    await a.activate();
    if (a.log.skipWaiting !== 1 || a.log.claim !== 1) bad.push(`처음 설치 skipWaiting ${a.log.skipWaiting}·claim ${a.log.claim}(1·1이어야)`);
    if (stores.get(a.cache)?.size !== 7) bad.push(`판 A 캐시 ${stores.get(a.cache)?.size}개(미리 담을 목록 7)`);
    // 같은 판의 쪽은 받은 것으로 캐시를 새로 한다(CDN 묵은 쪽으로 담겼어도 고쳐짐 — 넣기 길은 그대로)
    stores.get(a.cache)!.set(SCOPE, new Response('<!doctype html><title>z</title><script type="module" src="./assets/index-z.js"></script>'));
    await a.fire('', true);
    if (titleOf(await text(a.cache, SCOPE)) !== 'a') bad.push('같은 판(A)의 쪽을 받고도 캐시의 묵은 쪽을 고치지 않음');

    // 판 B 배포: 옛 워커(A)가 맡은 탭이 온라인에서 다시 읽는다 — 쪽은 네트워크 먼저(새 쪽)이고 그 첫 화면 조각도 받는다
    net.files = deploy('b');
    for (const [path, nav] of [['', true], ['en/', true], ['assets/index-b.js', false], ['assets/index-b.css', false]] as const) {
      const r = await a.fire(path, nav);
      if (r?.status !== 200 || !r.text.includes('b')) bad.push(`옛 워커가 새 판 ${path || './'}를 받지 못함(${r?.status})`);
    }
    // (마) 옛 판 캐시의 쪽은 옛 판 그대로여야 오프라인에서 옛 판이 온전히 열린다(쪽이 부르는 조각을 모두 그 캐시에서)
    for (const url of [SCOPE, `${SCOPE}en/`]) {
      const v = titleOf(await text(a.cache, url));
      if (v !== 'a') bad.push(`(마) 옛 판(A) 캐시의 쪽 ${url.slice(SCOPE.length) || './'}이 판 ${v} 쪽으로 바뀜(옛 워커가 새 판 쪽을 옛 캐시에 넣음)`);
    }
    net.online = false;
    for (const path of ['', 'en/']) {
      const page = await a.fire(path, true);
      const v = titleOf(page?.text ?? '');
      const missing: string[] = [];
      for (const c of v === '?' ? [] : chunksOf(v)) if ((await a.fire(c))?.status !== 200) missing.push(c);
      if (v !== 'a' || missing.length) bad.push(`(마) 오프라인 ${path || './'}: 판 ${v} 쪽, 받지 못한 조각 ${missing.join(' ') || '0'}(옛 판 A가 온전히 열려야)`);
    }
    net.online = true;

    // (라) 판 B 설치: 조각 하나 404 → 설치 실패(새 판 안 씀·반쯤 담긴 캐시 없음), 옛 판 그대로
    const files = deploy('b');
    files.delete(`${SCOPE}assets/measure-b.js`);
    net.files = files;
    const b404 = worker('b', net, stores, true);
    const r404 = await b404.install().then(
      () => '설치됨',
      () => '거부',
    );
    if (r404 !== '거부' || b404.log.skipWaiting) bad.push(`(라) 조각 하나 404에 ${r404}·skipWaiting ${b404.log.skipWaiting}`);
    if (stores.get(b404.cache)?.size) bad.push(`(라) 404 뒤 반쯤 담긴 새 판 캐시 ${stores.get(b404.cache)?.size}개`);
    // 용량 부족
    net.files = deploy('b');
    net.quota = true;
    const bQuota = worker('b', net, stores, true);
    const rQuota = await bQuota.install().then(
      () => '설치됨',
      () => '거부',
    );
    net.quota = false;
    if (rQuota !== '거부' || bQuota.log.skipWaiting) bad.push(`(라) 용량 부족에 ${rQuota}·skipWaiting ${bQuota.log.skipWaiting}`);
    if (stores.get(bQuota.cache)?.size) bad.push(`(라) 용량 부족 뒤 반쯤 담긴 새 판 캐시 ${stores.get(bQuota.cache)?.size}개`);
    // 그동안 옛 탭은 옛 판 그대로(옛 조각을 옛 캐시에서 — 네트워크에는 판 B뿐)
    for (const c of chunksOf('a')) if ((await a.fire(c))?.status !== 200) bad.push(`(라) 설치 실패 뒤 옛 탭이 옛 조각 ${c}을 받지 못함`);

    // 판 B 설치(앞 판이 맡음 — 기다린다) → 다른 탭이 「새로 고침」(SKIP_WAITING) → 활성
    const b = worker('b', net, stores, true);
    await b.install();
    if (b.log.skipWaiting) bad.push('앞 판이 맡은 채 새 판이 알림을 기다리지 않고 바로 바꿈');
    b.message({ type: 'SKIP_WAITING' });
    await b.activate();
    if (b.log.skipWaiting !== 1 || b.log.claim !== 1) bad.push(`새로 고침 뒤 skipWaiting ${b.log.skipWaiting}·claim ${b.log.claim}(1·1이어야)`);
    // (바) 옛 판 캐시(와 실패한 설치가 남긴 빈 캐시)는 지우고, 다른 앱 캐시는 그대로, 최근 문서(IndexedDB)는 열지도 않는다
    const want = [...others, b.cache].sort();
    if (JSON.stringify([...stores.keys()].sort()) !== JSON.stringify(want)) bad.push(`(바) 활성 뒤 캐시 ${[...stores.keys()].sort().join(' ')}(${want.join(' ')}이어야)`);
    for (const n of others) if (stores.get(n)?.size !== 1) bad.push(`(바) 다른 앱 캐시 ${n}이 바뀜`);
    if (a.log.idb + b.log.idb + b404.log.idb + bQuota.log.idb) bad.push(`(바) 판 바뀜이 IndexedDB를 ${a.log.idb + b.log.idb}번 열었음`);
    // (나) 새 워커가 맡은 옛 탭(판 A 쪽)이 옛 조각을 찾는다 — 캐시에 없고 네트워크의 404를 그대로 넘긴다(앱이 안내 — (ㄴ)), 새 판 캐시에 담지 않는다
    for (const c of ['assets/measure-a.js', 'assets/parse.worker-a.js']) {
      const r = await b.fire(c);
      if (r?.status !== 404) bad.push(`(나) 새 워커가 옛 조각 ${c}에 ${r?.status}(404 그대로여야 — 앱이 알아듣는 글을 낸다)`);
      if (stores.get(b.cache)?.has(SCOPE + c)) bad.push(`(나) 옛 조각 ${c}의 404를 새 판 캐시에 담음`);
    }

    // 판 C까지: 캐시는 지금 판 하나(판마다 쌓이지 않음)
    net.files = deploy('c');
    const c = worker('c', net, stores, true);
    await c.install();
    c.message({ type: 'SKIP_WAITING' });
    await c.activate();
    const wantC = [...others, c.cache].sort();
    if (JSON.stringify([...stores.keys()].sort()) !== JSON.stringify(wantC)) bad.push(`(바) 판 C 활성 뒤 캐시 ${[...stores.keys()].sort().join(' ')}(${wantC.join(' ')}이어야)`);
    expect(bad, bad.join('\n')).toEqual([]);
  });
});

// ───────────────────────── (ㄴ) 실제 앱 ─────────────────────────

type AppModule = typeof import('../../src/app/app');
/** 시험에서 보는 앱 안쪽 */
interface Inner {
  els: { notice: HTMLElement; updateBar: HTMLElement; start: HTMLElement };
}

let mod: AppModule;
/** 만든 해석 워커 주소 */
const made: string[] = [];
/** 다음 해석 워커의 일: lost — 스크립트를 받지 못함(응답 없이 글 없는 error 사건 — 브라우저의 404 꼴), crash — 진행 알림 하나 뒤 죽음(메모리 부족 꼴) */
let mode: 'lost' | 'crash' = 'lost';
class FakeParseWorker {
  onmessage: ((ev: MessageEvent) => void) | null = null;
  onerror: ((ev: Event) => void) | null = null;
  onmessageerror: ((ev: Event) => void) | null = null;
  private readonly how = mode;
  constructor(url: URL | string) {
    made.push(String(url));
    if (this.how === 'lost') setTimeout(() => this.onerror?.(new Event('error')), 0);
  }
  postMessage(data: unknown): void {
    const m = data as { id?: number; type?: string };
    if (this.how !== 'crash' || m.type !== 'open') return;
    setTimeout(() => {
      this.onmessage?.(new MessageEvent('message', { data: { id: m.id, type: 'progress', fraction: 0.1, stage: '그림 꺼내는 중' } }));
      this.onerror?.(new Event('error'));
    }, 0);
  }
  terminate(): void {}
}

/** 가짜 서비스 워커 쪽(SwContainer) — navigator.serviceWorker로도 둔다(앱이 누를 때 이 쪽을 맡은 워커를 본다) */
interface Container extends SwContainer {
  controller: unknown;
  change(): void;
}
function container(reg: SwRegistration): Container {
  const changes: (() => void)[] = [];
  return {
    controller: { name: 'A' },
    register: async () => reg,
    addEventListener: (_: string, f: () => void) => void changes.push(f),
    change: () => changes.forEach((f) => f()),
  };
}
let swNow: Container | undefined;
/** 가짜 새 판 워커(state·SKIP_WAITING 받은 것·statechange 울리기) */
function swWorker(name: string, state = 'installed'): SwWorker & { name: string; state: string; msgs: unknown[]; fire(): void } {
  let fn: () => void = () => {};
  const w = { name, state, msgs: [] as unknown[], postMessage: (m: unknown) => void w.msgs.push(m), addEventListener: (_: string, f: () => void) => void (fn = f), fire: () => fn() };
  return w;
}

/** jsdom 가상 콘솔(탐색 — location.reload — 은 「Not implemented: navigation」으로 알린다) */
interface VirtualConsoleLike {
  on(e: 'jsdomError', f: (err: Error) => void): void;
  off(e: 'jsdomError', f: (err: Error) => void): void;
}
const vc = (globalThis as unknown as { jsdom: { virtualConsole: VirtualConsoleLike } }).jsdom.virtualConsole;
let navigations = 0;
const onJsdomError = (e: Error): void => {
  if (/navigation/.test(e.message)) navigations++;
};
let nav: ReturnType<typeof catchNavigations> | undefined;
const uncaught: string[] = [];
const onRejection = (r: unknown): void => void uncaught.push(`약속 거부: ${String(r)}`);
const onException = (e: unknown): void => void uncaught.push(`예외: ${String(e)}`);
const onWinError = (e: ErrorEvent): void => void uncaught.push(`창 오류: ${String(e.error ?? e.message)}`);

beforeAll(async () => {
  // 앱이 기다리지 않고 받는 조각(코어 입구·측정 도구·놓기 — openBlob이 받기 시작)을 미리 받아 둔다(ci-guard 5 — 맨 위 곁효과 없음)
  const core = await import('../../src/app/core');
  await Promise.all([core.loadViewerCore(), core.loadMeasure(), core.loadRelease()]);
  mod = await import('../../src/app/app');
  vi.stubGlobal('Worker', FakeParseWorker);
  Object.defineProperty(navigator, 'serviceWorker', { configurable: true, get: () => swNow });
  // 346차: 탐색 알림은 이 파일이 받는다(기본 전달이 CI 로그에 쌓인 호출 줄을 남기지 않게 — 수는 아래 듣개 navigations로 단언). 듣개는 그 뒤에 단다
  nav = catchNavigations();
  vc.on('jsdomError', onJsdomError);
  process.on('unhandledRejection', onRejection);
  process.on('uncaughtException', onException);
  window.addEventListener('error', onWinError);
});
afterAll(() => {
  document.body.innerHTML = '';
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  Reflect.deleteProperty(navigator, 'serviceWorker');
  swNow = undefined;
  vc.off('jsdomError', onJsdomError);
  nav?.restore();
  process.off('unhandledRejection', onRejection);
  process.off('uncaughtException', onException);
  window.removeEventListener('error', onWinError);
});

function mount(): { app: InstanceType<AppModule['SkpViewerApp']>; a: Inner } {
  document.body.innerHTML = '';
  const root = document.body.appendChild(document.createElement('div'));
  root.id = 'app';
  const app = new mod.SkpViewerApp(root);
  app.mount();
  return { app, a: app as unknown as Inner };
}
const noticeTitle = (n: HTMLElement): string => n.querySelector('.notice-text b')?.textContent ?? '';
const noticeText = (n: HTMLElement): string => n.querySelector('.notice-text > span')?.textContent ?? '';
const labels = (n: HTMLElement): string[] => [...n.querySelectorAll('button')].map((b) => b.getAttribute('aria-label') ?? b.textContent ?? '');

describe('303차 (ㄴ) 실제 앱', () => {
  it('(가) 해석 워커 스크립트를 받지 못하면(옛 워커 조각 404 — 응답 없는 글 없는 error) 조각 받기 실패 글과 다시 시도 → 또 받지 못하면 새로 고침, 고른 파일은 글만, 진행 알림 뒤 죽으면 메모리 글 그대로', async () => {
    const bad: string[] = [];
    vi.spyOn(console, 'error').mockImplementation(() => {});
    vi.stubGlobal('fetch', async () => ({ ok: true, status: 200, blob: async () => new Blob([new Uint8Array(64)]) }));
    const { app, a } = mount();
    const n = a.els.notice;
    const want = chunkFailText('viewer', true);
    made.length = 0;
    // 주소로 연 파일(다시 열 길 있음)
    mode = 'lost';
    await app.openUrl(`${SCOPE}models/house.skp`, 'house.skp');
    const first = [noticeTitle(n), noticeText(n), labels(n).join('·')];
    if (n.hidden || first[0] !== '"house.skp" 파일을 열지 못했습니다' || first[1] !== want || first[2] !== '다시 시도·알림 닫기')
      bad.push(`(가) 해석 워커 404(주소 파일): ${first.join(' | ')} — 「${want}」와 다시 시도여야`);
    // 다시 시도 → 또 받지 못함(같은 문서는 실패한 받기를 기억) → 버튼만 새로 고침
    const retry = [...n.querySelectorAll('button')].find((b) => b.textContent === '다시 시도');
    if (retry) {
      retry.click();
      // 369차(CI — 실시간 기다림): 5 ms마다 묻는다(간격을 주지 않으면 vitest 기본 50 ms — 조건이 서도 다음 물음까지 진짜 시계로 기다렸다). 마감 5초 그대로
      await vi.waitFor(() => expect(n.hidden).toBe(false), { timeout: 5_000, interval: 5 });
      await vi.waitFor(() => expect(made).toHaveLength(2), { timeout: 5_000, interval: 5 });
      await vi.waitFor(() => expect(noticeText(n)).not.toBe(''), { timeout: 5_000, interval: 5 });
      const again = [noticeText(n), labels(n).join('·')];
      if (again[0] !== want || again[1] !== '새로 고침·알림 닫기') bad.push(`(가) 다시 시도 뒤 또 받지 못함: ${again.join(' | ')} — 같은 글에 새로 고침이어야`);
    }
    // 고른 파일(바이트를 쥐지 않아 다시 열 길 없음): 글만
    await app.openFile(new File([new Uint8Array(64)], 'pick.skp'));
    const picked = [noticeTitle(n), noticeText(n), labels(n).join('·')];
    if (picked[1] !== want || picked[2] !== '알림 닫기') bad.push(`(가) 해석 워커 404(고른 파일): ${picked.join(' | ')} — 「${want}」(새로 고친 뒤 다시 열기)여야`);
    // 진행 알림을 받은 뒤 죽음(메모리 부족 꼴): 메모리 글 그대로(256·269차)
    mode = 'crash';
    await app.openFile(new File([new Uint8Array(64)], 'big.skp'));
    const crash = [noticeTitle(n), noticeText(n)];
    if (crash[1] !== '해석 워커가 멈췄습니다(메모리가 모자랄 수 있습니다)') bad.push(`응답 뒤 죽은 해석 워커: ${crash.join(' | ')} — 메모리 글이어야`);
    if (made.length !== 4) bad.push(`해석 워커 ${made.length}개 만듦(열기마다 새로 — 4)`);
    if (uncaught.length) bad.push(...uncaught);
    expect(bad, bad.join('\n')).toEqual([]);
  });

  it('(나)(다) 새 판 띠: 이 탭이 고르면 SKIP_WAITING 뒤 site-kit이 한 번 다시 읽고, 다른 탭이 먼저 골라 이 쪽도 새 판이 맡았으면 누름이 곧 다시 읽는다 — 띠 하나·초점 그대로·판 A→B→C에도 누를 수 있고 「나중에」 뒤 같은 판은 다시 뜨지 않는다', async () => {
    const bad: string[] = [];
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const applyBtn = (a: Inner): HTMLButtonElement => a.els.updateBar.querySelector<HTMLButtonElement>('.upd-apply')!;

    // ① 이 탭이 고름(앞 판이 맡은 채): SKIP_WAITING → 바뀜 알림 → site-kit이 한 번 다시 읽음(앱이 따로 다시 읽지 않음)
    {
      navigations = 0;
      const nb = swWorker('B');
      swNow = container({ waiting: nb, installing: null, addEventListener: () => {} });
      const { app, a } = mount();
      const here = a.els.start.querySelector('button')!;
      here.focus();
      const reload = vi.fn();
      await registerServiceWorker(swNow, 'sw.js', (apply) => app.offerUpdate(apply), reload);
      if (a.els.updateBar.hidden) bad.push('① 새 판 띠가 뜨지 않음');
      if (document.activeElement !== here) bad.push('① (다) 새 판 띠가 초점을 가져감');
      applyBtn(a).click();
      if (JSON.stringify(nb.msgs) !== '[{"type":"SKIP_WAITING"}]') bad.push(`① 기다리는 워커에 보낸 것 ${JSON.stringify(nb.msgs)}`);
      swNow.controller = nb;
      swNow.change();
      if (reload.mock.calls.length !== 1 || navigations !== 0) bad.push(`① 다시 읽기 site-kit ${reload.mock.calls.length}·앱 ${navigations}(1·0이어야)`);
    }

    // ② 다른 탭이 먼저 「새로 고침」: 새 워커가 활성·clients.claim으로 이 쪽도 맡는다(site-kit은 이 탭이 고르지 않아 다시 읽지 않음 — 맞음) → 이 탭의 띠 누름
    {
      navigations = 0;
      const nb = swWorker('B');
      swNow = container({ waiting: nb, installing: null, addEventListener: () => {} });
      const { app, a } = mount();
      const reload = vi.fn();
      await registerServiceWorker(swNow, 'sw.js', (apply) => app.offerUpdate(apply), reload);
      swNow.controller = nb;
      swNow.change();
      if (reload.mock.calls.length) bad.push('② 다른 탭이 고른 바뀜에 이 탭이 묻지 않고 다시 읽음');
      const ok = applyBtn(a);
      ok.click();
      if (reload.mock.calls.length + navigations !== 1)
        bad.push(`② (나)(다) 다른 탭이 새 판으로 바꾼 뒤 「새로 고침」 누름이 다시 읽지 않음(다시 읽기 site-kit ${reload.mock.calls.length}·앱 ${navigations}, 단추 ${ok.disabled ? '꺼짐' : '켜짐'}, 보낸 것 ${JSON.stringify(nb.msgs)}) — 누름이 조용히 아무 일도 하지 않음`);
    }

    // ③ 판 A→B→C: B의 「새로 고침」을 누른 사이 C가 설치되어 B가 쓸모없어짐(바뀜 알림 없음) → C를 알림
    {
      navigations = 0;
      const nb = swWorker('B');
      const nc = swWorker('C', 'installing');
      let found: () => void = () => {};
      let check: () => void = () => {};
      const reg = { waiting: nb as SwWorker | null, installing: null as SwWorker | null, addEventListener: (_: string, f: () => void) => void (found = f), update: async () => undefined };
      swNow = container(reg);
      const { app, a } = mount();
      const here = a.els.start.querySelector('button')!;
      await registerServiceWorker(swNow, 'sw.js', (apply) => app.offerUpdate(apply), vi.fn(), { onVisible: (f) => void (check = f) });
      applyBtn(a).click();
      here.focus();
      reg.installing = nc;
      found();
      nc.state = 'installed';
      reg.waiting = nc;
      reg.installing = null;
      nc.fire();
      const bars = document.querySelectorAll('.update-bar');
      if (bars.length !== 1 || a.els.updateBar.hidden) bad.push(`③ (다) 판 C 알림: 띠 ${bars.length}개·${a.els.updateBar.hidden ? '숨음' : '보임'}(하나·보임이어야)`);
      if (applyBtn(a).disabled) bad.push('③ (다) 판 C 알림의 「새로 고침」이 꺼진 채(B를 누른 뒤 그대로 — 누를 수 없음)');
      if (document.activeElement !== here) bad.push('③ (다) 판 C 알림이 초점을 가져감');
      applyBtn(a).click();
      if (JSON.stringify(nc.msgs) !== '[{"type":"SKIP_WAITING"}]') bad.push(`③ 판 C 누름이 보낸 것 ${JSON.stringify(nc.msgs)}`);
      // 「나중에」 뒤 같은 판(C)은 다시 뜨지 않는다(설치 알림이 다시 와도·앱으로 돌아와 새 판을 찾아도)
      [...a.els.updateBar.querySelectorAll('button')].find((b) => b.textContent === '나중에')!.click();
      nc.fire();
      check();
      await Promise.resolve();
      if (!a.els.updateBar.hidden) bad.push('③ (다) 「나중에」 뒤 같은 판 띠가 다시 뜸');
      if (navigations) bad.push(`③ 바뀌지 않은 쪽에서 앱이 다시 읽음 ${navigations}`);
    }
    if (uncaught.length) bad.push(...uncaught);
    expect(bad, bad.join('\n')).toEqual([]);
  });
});
