// @vitest-environment jsdom
/**
 * 377차: 파일별 안내를 이 브라우저에 기억하지 못한 알림(292차 — 「이 브라우저에 안내점·안내선을 기억하지 못했습니다(저장 공간 부족·비공개 창 등). 파일을 다시 열면
 * 이번에 둔 안내는 없습니다.」)은 저장 공간이 다시 생겨 다음 안내 바뀜이 모두 쓰인 뒤에도 그대로 남았다 — 다시 열면 안내가 되살아나는데 화면은 「없습니다」였다
 * (375·376차 「상태가 바뀌어도 낡는 화면 글」의 남은 짝). 실제 앱(SkpViewerApp.mount + 실제 코어 뷰어 — 캔버스 문맥만 가짜 WebGL2, storagefail292 꼴)에서
 * jsdom localStorage의 Storage.prototype.setItem을 QuotaExceededError로 던지게 했다 풀고 안내를 더해 (가) 다시 쓰이면 그 알림이 걷히고 ✕에 있던 초점이 문서(body)로
 * 빠지지 않는지, (나) 그 알림이 아닌 알림(무거운 오류)은 쓰기가 다시 되어도 그대로이고 같은 실패 알림은 거듭하지 않는지(292차 — 세션에 한 번) 본다.
 * 어긴 것 목록 전체를 메시지로 낸다. 파일 끝에 바꾼 프로토타입·전역을 되돌린다(공용 규칙 18·19번 — 남은 시계는 setupFiles도 비운다).
 */
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { FakeGL, fake2d } from '../fakegl/fakegl';
import { GUIDE_STORE_KEY } from '../../src/app/guidestore';
import { GUIDES_NOT_SAVED } from '../../src/app/measure';
import { SkpViewerApp } from '../../src/app/app';

// ───────────────────────── 기다리기(공용 규칙 13번) ─────────────────────────

/** DOM이 매크로 작업 네 차례 잇달아 조용할 때까지, 마감 5초(storagefail292 꼴) */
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

/** 조건이 설 때까지(마감 5초). 서지 않으면 false */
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

// ───────────────────────── 저장소 흉내 ─────────────────────────

/** 참이면 localStorage 쓰기가 QuotaExceededError로 던진다(저장 공간 가득) */
let full = false;

// ───────────────────────── 앱 ─────────────────────────

/** 시험에서 부르는 측정 도구 안쪽 */
interface Tool {
  fileKey: string | null;
  openFile(print: ArrayBuffer | null): void;
  addGuidePoint(p: [number, number, number]): unknown;
  notifyGuides(): void;
  dispose(): void;
}
/** 시험에서 부르는 앱 안쪽 */
interface Inner {
  viewer: { dispose(): void } | null;
  measureTool: Tool | null;
  els: { notice: HTMLElement };
  ensureViewer(): Promise<boolean>;
  showNotice(kind: string, title: unknown, text: unknown, light?: boolean): boolean;
  closeNotice(): void;
}

/** 측정 도구에 넘기는 파일 지문(32바이트)과 그 열쇠 */
const PRINT = new Uint8Array(32).fill(3).buffer;
const KEY = '03'.repeat(32);

const undo: (() => void)[] = [];
const uncaught: string[] = [];
const onError = (e: Event): void => void uncaught.push(String((e as ErrorEvent).error ?? (e as PromiseRejectionEvent).reason ?? e));
let a: Inner;

const J = (v: unknown): string => JSON.stringify(v);
/** 알림: [숨음, 제목] */
const notice = (): [boolean, string] => [a.els.notice.hidden === true, a.els.notice.querySelector('.notice-text b')?.textContent ?? ''];
/** 저장된 그 파일의 안내점 */
const storedPts = (): number[][] | undefined => (JSON.parse(localStorage.getItem(GUIDE_STORE_KEY) ?? 'null') as { files?: Record<string, { p: number[][] }> } | null)?.files?.[KEY]?.p;
/** 안내점 하나를 더하고 알린다(측정 도구가 곧바로 기억한다) */
function addGuide(x: number): void {
  a.measureTool!.addGuidePoint([x, 0, 0]);
  a.measureTool!.notifyGuides();
}

describe('377차: 실제 앱 — 안내를 기억하지 못한 알림은 다시 기억하면 걷힌다', () => {
  beforeAll(async () => {
    // 앱이 기다리지 않고 받는 조각(탭 몸통·측정 도구·치수 끝 표시·문맥 복구·예제·속성 사전 칸)을 미리 받아 둔다(ci-guard 5 — 모두 맨 위 곁효과 없음)
    await (await import('../../src/app/panel')).loadPanelTabs();
    for (const m of [import('../../src/app/dimmarks'), import('../../src/app/release'), import('../../src/app/sample'), import('../../src/app/attrview')]) await m;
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
    // jsdom localStorage: 쓰기를 던지게 바꿀 수 있게(Storage.prototype)
    localStorage.clear();
    const proto = Object.getPrototypeOf(localStorage) as Storage;
    const setItem = proto.setItem;
    proto.setItem = function (this: Storage, k: string, v: string): void {
      if (full) throw new DOMException('저장 공간이 모자란다', 'QuotaExceededError');
      setItem.call(this, k, v);
    };
    undo.push(() => {
      proto.setItem = setItem;
      localStorage.clear();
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
    expect(await a.ensureViewer()).toBe(true);
    expect(await until(() => !!a.measureTool), '측정 도구를 만드는 중').toBe(true);
    a.measureTool!.openFile(PRINT);
    expect(await until(() => a.measureTool!.fileKey === KEY), '지문을 받는 중').toBe(true);
    await settle();
  });

  afterAll(() => {
    full = false;
    a?.closeNotice();
    a?.measureTool?.dispose();
    a?.viewer?.dispose();
    document.body.innerHTML = '';
    history.replaceState(null, '', '/');
    for (const f of undo.reverse()) f();
    vi.unstubAllGlobals();
  });

  it('(가) 못 쓰면 알림이 뜨고, 저장 공간이 다시 생겨 다음 안내 바뀜이 모두 쓰이면 그 알림이 걷히며 ✕에 있던 초점은 문서(body)로 빠지지 않는다', async () => {
    const bad: string[] = [];
    const errs = uncaught.length;
    full = true;
    try {
      addGuide(1);
    } finally {
      full = false;
    }
    await settle();
    if (J(notice()) !== J([false, GUIDES_NOT_SAVED])) bad.push(`시험 틀 — 못 쓴 뒤 알림 ${J(notice())}`);
    if (storedPts() !== undefined) bad.push(`시험 틀 — 못 쓴 동안 저장 값 ${J(storedPts())}`);
    const x = a.els.notice.querySelector<HTMLButtonElement>('button[aria-label="알림 닫기"]');
    x?.focus();
    if (!x || document.activeElement !== x) bad.push('시험 틀 — 알림 ✕에 초점을 두지 못함');
    // 저장 공간이 다시 생긴 뒤 다음 안내 바뀜: 못 쓴 안내까지 모두 쓰인다(292차) — 「다시 열면 없습니다」는 이제 거짓
    addGuide(2);
    await settle();
    if (J(storedPts()) !== J([[1, 0, 0], [2, 0, 0]])) bad.push(`시험 틀 — 다시 쓸 수 있게 된 뒤 쓴 안내 ${J(storedPts())}`);
    if (!notice()[0]) bad.push(`다시 기억한 뒤 알림 ${J(notice())} — 「다시 열면 없습니다」가 거짓이 되었으니 걷혀야`);
    if (document.activeElement === document.body || document.activeElement === null) bad.push('다시 기억한 뒤 초점이 문서(body)로 빠짐 — ✕처럼 3D 보기·처음 화면 단추로 가야');
    for (const e of uncaught.slice(errs)) bad.push(`잡히지 않음 — ${e}`);
    expect(bad, `어긴 것 ${bad.length}:\n${bad.join('\n')}`).toEqual([]);
  });

  it('(나) 지킴 확인: 그 알림이 아닌 알림(무거운 오류)은 쓰기가 다시 되어도 그대로, 다시 못 써도 같은 실패 알림은 거듭하지 않는다(292차 — 세션에 한 번)', async () => {
    const bad: string[] = [];
    const errs = uncaught.length;
    const title = '그림을 저장하지 못했습니다';
    a.showNotice('error', title, '');
    await settle();
    if (J(notice()) !== J([false, title])) bad.push(`시험 틀 — 오류 알림 ${J(notice())}`);
    full = true;
    try {
      addGuide(3);
    } finally {
      full = false;
    }
    await settle();
    if (J(notice()) !== J([false, title])) bad.push(`다시 못 쓴 뒤 알림 ${J(notice())} — 오류 알림 그대로여야(같은 실패 알림은 세션에 한 번, 가벼운 글은 오류를 덮지 않음)`);
    addGuide(4);
    await settle();
    if (J(storedPts()) !== J([[1, 0, 0], [2, 0, 0], [3, 0, 0], [4, 0, 0]])) bad.push(`시험 틀 — 다시 쓴 안내 ${J(storedPts())}`);
    if (J(notice()) !== J([false, title])) bad.push(`다시 기억한 뒤 알림 ${J(notice())} — 그 알림이 아닌 오류 알림은 그대로여야`);
    a.closeNotice();
    for (const e of uncaught.slice(errs)) bad.push(`잡히지 않음 — ${e}`);
    expect(bad, `어긴 것 ${bad.length}:\n${bad.join('\n')}`).toEqual([]);
  });
});
