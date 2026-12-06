// @vitest-environment jsdom
/**
 * 376차: 연결이 끊긴 동안 받지 못한 자리의 끊긴 까닭 글(313차 offlineText — 「인터넷 연결이 끊겼습니다. 연결되면 다시 시도하세요.」)은 연결이 돌아와도 그대로 남았다 —
 * 다시 이어졌는데 알림(늦은 조각·언어 사전 받기 실패 loadFailed, ?open= 받기)과 패널 탭 몸통 받기 실패 글이 「끊겼습니다」였다(375차 「돌아와도 낡는 글」과 같은 꼴).
 * 실제 앱(SkpViewerApp.mount — 3D 보기는 만들지 않음)에서 navigator.onLine을 바꾸고 창 online 사건을 보내 (가) 알림 글 칸의 까닭이 걷히고 제목·다시 시도는 남는지,
 * (나) 탭 몸통 받기 실패 글의 까닭이 걷히고 다시 시도는 남는지, (다) 까닭 글이 아닌 알림(온라인 받기 실패 「HTTP 404」)과 실패 글 없는 패널 몸통은 그대로인지 본다.
 * 어긴 것 목록 전체를 메시지로 낸다. 파일 끝에 바꾼 프로토타입·전역·navigator.onLine을 되돌린다(공용 규칙 18·19번 — 남은 시계는 setupFiles도 비운다).
 */
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { FakeGL, fake2d } from '../fakegl/fakegl';
import { SkpViewerApp } from '../../src/app/app';
import { rowDoc } from './rowdoc';

// ───────────────────────── 기다리기(공용 규칙 13번) ─────────────────────────

/** DOM이 매크로 작업 네 차례 잇달아 조용할 때까지, 마감 5초(recenttime375 꼴) */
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

// ───────────────────────── 연결 흉내 ─────────────────────────

/** 끊긴 동안 받지 못한 까닭 글(313차 — panel.ts offlineText) */
const OFFLINE = '인터넷 연결이 끊겼습니다. 연결되면 다시 시도하세요.';
/** 연결: 거짓이면 navigator.onLine 거짓·fetch 거절 */
let online = true;
/** 이어진 때 fetch 답(받기 실패 — 304차 길) */
const fakeFetch = async (): Promise<Response> => {
  if (!online) throw new TypeError('Failed to fetch');
  return { ok: false, status: 404, blob: async () => new Blob([]) } as unknown as Response;
};
/** 연결이 돌아옴: navigator.onLine 참 + 창 online 사건(브라우저 꼴) */
function reconnect(): void {
  online = true;
  window.dispatchEvent(new Event('online'));
}

// ───────────────────────── 앱 ─────────────────────────

type Doc = ReturnType<typeof rowDoc>;
interface Inner {
  els: { notice: HTMLElement };
  doc: Doc | null;
  panel: { el: HTMLElement; show(d: Doc | null): void };
  loadFailed(name: string, retry: () => unknown, error: unknown): void;
  openUrl(url: string): Promise<void>;
  closeNotice(): void;
  refreshChrome(): void;
}

const undo: (() => void)[] = [];
const uncaught: string[] = [];
const onError = (e: Event): void => void uncaught.push(String((e as ErrorEvent).error ?? (e as PromiseRejectionEvent).reason ?? e));
let a: Inner;

const J = (v: unknown): string => JSON.stringify(v);
const labels = (root: Element): string => [...root.querySelectorAll('button')].map((b) => b.getAttribute('aria-label') ?? b.textContent ?? '').join('·');
/** 알림: [숨음, 제목, 글 칸, 버튼] */
const notice = (): [boolean, string, string, string] => {
  const n = a.els.notice;
  return [n.hidden === true, n.querySelector('.notice-text b')?.textContent ?? '', n.querySelector('.notice-text > span')?.textContent ?? '', labels(n)];
};
/** 패널 몸통과 그 안 받기 실패 글(몸통의 다른 안내 글 p.hint와 가른다 — offline313 꼴) */
const body = (): HTMLElement => a.panel.el.querySelector<HTMLElement>('.pbody')!;
const hint = (): string | null => [...body().querySelectorAll<HTMLElement>('p.hint')].find((p) => p.textContent?.includes('불러오지 못했습니다'))?.textContent ?? null;

describe('376차: 실제 앱 — 연결이 돌아오면 받기 실패 글의 끊긴 까닭(「인터넷 연결이 끊겼습니다…」)을 걷는다', () => {
  beforeAll(() => {
    vi.stubGlobal(
      'ResizeObserver',
      class {
        observe(): void {}
        unobserve(): void {}
        disconnect(): void {}
      },
    );
    vi.stubGlobal('matchMedia', (media: string) => ({ matches: false, media, onchange: null, addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {}, dispatchEvent: () => true }));
    vi.stubGlobal('fetch', fakeFetch);
    Object.defineProperty(navigator, 'onLine', { configurable: true, get: () => online });
    undo.push(() => Reflect.deleteProperty(navigator, 'onLine'));
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const getContext = HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext = function (this: HTMLCanvasElement, type: string) {
      return type === 'webgl2' ? new FakeGL(this) : type === '2d' ? fake2d() : null;
    } as typeof getContext;
    undo.push(() => (HTMLCanvasElement.prototype.getContext = getContext));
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
  });

  afterAll(() => {
    a?.closeNotice();
    online = true;
    document.body.innerHTML = '';
    history.replaceState(null, '', '/');
    for (const f of undo.reverse()) f();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it('(가) 알림: 늦은 조각 받기 실패(loadFailed)·?open= 받기 — 이어지면 글 칸의 끊긴 까닭이 걷히고 제목·다시 시도는 남는다', async () => {
    const bad: string[] = [];
    const errs = uncaught.length;
    // ① 늦은 조각 받기 실패(키보드 바로 가기 — 받는 이름 그대로 제목에)
    online = false;
    a.loadFailed('키보드 바로 가기', () => {}, new TypeError('Failed to fetch dynamically imported module'));
    await settle();
    const head = '키보드 바로 가기을(를) 불러오지 못했습니다.';
    if (J(notice()) !== J([false, head, OFFLINE, '다시 시도·알림 닫기'])) bad.push(`시험 틀 — 끊긴 동안 알림 ${J(notice())}`);
    reconnect();
    await settle();
    if (J(notice()) !== J([false, head, '', '다시 시도·알림 닫기'])) bad.push(`① 이어진 뒤 알림 ${J(notice())} — 끊긴 까닭이 걷히고 제목·다시 시도는 남아야`);
    a.closeNotice();
    // ② ?open= 링크 받기(끊기면 끊김 글과 다시 시도 — 313차)
    online = false;
    await a.openUrl('/models/house.skp');
    await settle();
    const open = '"house.skp" 파일을 받지 못했습니다';
    if (J(notice()) !== J([false, open, OFFLINE, '다시 시도·알림 닫기'])) bad.push(`시험 틀 — 끊긴 동안 ?open= 알림 ${J(notice())}`);
    reconnect();
    await settle();
    if (J(notice()) !== J([false, open, '', '다시 시도·알림 닫기'])) bad.push(`② 이어진 뒤 ?open= 알림 ${J(notice())} — 끊긴 까닭이 걷히고 제목·다시 시도는 남아야`);
    a.closeNotice();
    for (const e of uncaught.slice(errs)) bad.push(`잡히지 않음 — ${e}`);
    expect(bad, `어긴 것 ${bad.length}:\n${bad.join('\n')}`).toEqual([]);
  });

  it('(나) 패널 탭 몸통 받기 실패 글 — 이어지면 끊긴 까닭이 걷히고 다시 시도는 남는다', async () => {
    const bad: string[] = [];
    const errs = uncaught.length;
    // 탭 몸통 조각을 받지 못한 패널(받지 못함 깃발 — 받기를 부르지 않고 몸통을 실패 글로 그린다)
    online = false;
    const d = rowDoc();
    d.panelTab = 'info';
    (a.panel as unknown as { tabsFail: number }).tabsFail = 1;
    a.doc = d;
    a.refreshChrome();
    a.panel.show(d);
    await settle();
    const head = '정보을(를) 불러오지 못했습니다.';
    if (hint() !== `${head} ${OFFLINE}` || !labels(body()).includes('다시 시도')) bad.push(`시험 틀 — 끊긴 동안 몸통 「${hint()}」 · 버튼 ${labels(body())}`);
    reconnect();
    await settle();
    if (hint() !== head) bad.push(`이어진 뒤 몸통 글 「${hint()}」 — 「${head}」여야(끊긴 까닭이 걷혀야)`);
    if (!labels(body()).includes('다시 시도')) bad.push(`이어진 뒤 몸통 버튼 ${labels(body())} — 다시 시도가 남아야`);
    for (const e of uncaught.slice(errs)) bad.push(`잡히지 않음 — ${e}`);
    expect(bad, `어긴 것 ${bad.length}:\n${bad.join('\n')}`).toEqual([]);
  });

  it('(다) 지킴 확인: 까닭 글이 아닌 알림(온라인 받기 실패 「HTTP 404」)과 실패 글 없는 패널 몸통은 online 사건에 그대로', async () => {
    const bad: string[] = [];
    const errs = uncaught.length;
    online = true;
    await a.openUrl('/models/missing.skp');
    await settle();
    const want = [false, '"missing.skp" 파일을 받지 못했습니다', 'HTTP 404', '알림 닫기'];
    if (J(notice()) !== J(want)) bad.push(`시험 틀 — 온라인 받기 실패 알림 ${J(notice())}`);
    // 실패 글 없는 탭(태그 — 패널이 그린다)으로 바꿔 두고 몸통 첫 마디를 쥔다
    const d = a.doc!;
    d.panelTab = 'tags';
    a.panel.show(d);
    await settle();
    const first = body().firstElementChild;
    if (hint() !== null || !first) bad.push(`시험 틀 — 태그 탭 몸통 「${hint()}」 · 첫 마디 ${first?.tagName ?? '없음'}`);
    reconnect();
    await settle();
    if (J(notice()) !== J(want)) bad.push(`online 사건 뒤 알림 ${J(notice())} — 그대로여야`);
    if (body().firstElementChild !== first) bad.push('online 사건 뒤 실패 글 없는 패널 몸통을 다시 그림(그대로여야)');
    a.closeNotice();
    for (const e of uncaught.slice(errs)) bad.push(`잡히지 않음 — ${e}`);
    expect(bad, `어긴 것 ${bad.length}:\n${bad.join('\n')}`).toEqual([]);
  });
});
