// @vitest-environment jsdom
/**
 * 503차 — 490차 「남음」 목록의 둘을 근거로 셈:
 * (ㄱ) `Intl.PluralRules`(347차 사용자 결정 거리): CLDR Language Plural Rules 표(기수 — en·de는 one 「i = 1 and v = 0」·other, ja·ko·zh는 other 하나)와
 *     MDN Intl.PluralRules(「other」는 형태가 하나뿐인 언어에도 쓰임)대로, 앱 다섯 언어의 범주가 표와 같은지 굳힌다. 한국어·일본어·중국어는 나눌 열쇠가 없고,
 *     영어·독일어는 1이 될 수 있는 글이 347차 「이름: 수」 꼴(모든 범주에 맞음 — 「1 + 복수」 0은 plural347이 굳힘) — 풀림(같음).
 * (ㄴ) 여는 동안 갈아 끼워지는 영역(실제 앱 — SkpViewerApp.mount, 받기는 가짜 fetch): MDN progressbar role(「include the aria-describedby attribute …
 *     and set the aria-busy attribute to true on the region」)·MDN aria-busy(「set aria-busy="true" until loading is complete」 — 둘 다 권고)대로
 *     3D 보기(.view-host)와 옆 패널(모델 트리)이 여는 동안 aria-busy="true"·aria-describedby=진행 막대 id, 덮개(제목 알림 칸)는 그 밖,
 *     끝나면(「취소」·받기 실패) 둘 다 거둔다. 대조: 열기 전에는 없음.
 * 기다림은 조건과 마감 시간(공용 규칙 13번), 파일 끝에 가짜 fetch·주소를 되돌린다(18·19번).
 */
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { parseLaunch, type LaunchRequest } from '../../src/app/launch';
import { SkpViewerApp } from '../../src/app/app';

// ───────────────────────── (ㄱ) 복수 범주 ─────────────────────────

/** [앱 언어, CLDR 기수 범주(차례 없이), 1의 범주] — CLDR charts 46 language_plural_rules */
const PLURALS: [string, string[], string][] = [
  ['ko', ['other'], 'other'],
  ['en', ['one', 'other'], 'one'],
  ['de', ['one', 'other'], 'one'],
  ['ja', ['other'], 'other'],
  ['zh-CN', ['other'], 'other'],
];

describe('503차 (ㄱ) Intl.PluralRules — 다섯 언어 범주가 CLDR 표와 같음(나눌 열쇠는 en·de의 one뿐)', () => {
  it.each(PLURALS)('%s: 범주 %j · 1은 %s', (lang, cats, one) => {
    const r = new Intl.PluralRules(lang);
    expect([...r.resolvedOptions().pluralCategories].sort()).toEqual(cats);
    expect(r.select(1)).toBe(one);
    // 0·2는 모든 앱 언어에서 other(늘 2 이상인 글의 복수 꼴이 맞는 까닭)
    expect([r.select(0), r.select(2)]).toEqual(['other', 'other']);
  });
});

// ───────────────────────── (ㄴ) 여는 동안 영역 ─────────────────────────

interface Inner {
  busy: boolean;
  panel: { el: HTMLElement };
  els: { viewHost: HTMLElement; busy: HTMLElement; busyTitle: HTMLElement; busyCancel: HTMLButtonElement; notice: HTMLElement };
  launch(req: LaunchRequest): Promise<void>;
  closeNotice(): void;
}

/** 실제 망 없음: slow는 끊을 때까지 받는 중(끊으면 AbortError), 그 밖은 받기 실패(TypeError) */
function fakeFetch(input: RequestInfo | URL, init?: RequestInit): Promise<Response> {
  const url = String(input);
  if (url.endsWith('/slow.skp'))
    return new Promise((_, reject) => init?.signal?.addEventListener('abort', () => reject(new DOMException('The operation was aborted.', 'AbortError'))));
  return Promise.reject(new TypeError('Failed to fetch'));
}

/** 다시 그리기를 기다린다: DOM이 매크로 작업 네 차례 잇달아 조용할 때까지, 마감 5초(공용 규칙 13번) */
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

let a: Inner;
const uncaught: unknown[] = [];
const onError = (e: Event): void => void uncaught.push((e as ErrorEvent).error ?? (e as PromiseRejectionEvent).reason ?? e);
/** 두 영역의 [aria-busy, aria-describedby] */
const regions = (): (string | null)[][] => [a.els.viewHost, a.panel.el].map((r) => [r.getAttribute('aria-busy'), r.getAttribute('aria-describedby')]);
const NONE = [
  [null, null],
  [null, null],
];

/** 그 주소로 시작 물음을 처리한다 — 끝을 기다리는 약속은 객체에 담아 돌려준다(async 함수가 약속을 그대로 돌려주면 받는 동안 끝나지 않는다 — openurl 꼴) */
async function openAt(path: string): Promise<{ done: Promise<void> }> {
  history.replaceState(null, '', path);
  a.closeNotice();
  const done = a.launch(parseLaunch(location.search, document.baseURI));
  await settle();
  return { done };
}

beforeAll(async () => {
  vi.stubGlobal('fetch', fakeFetch);
  window.addEventListener('error', onError);
  window.addEventListener('unhandledrejection', onError);
  history.replaceState(null, '', '/opencad-skp/');
  const root = document.body.appendChild(document.createElement('div'));
  root.id = 'app';
  const app = new SkpViewerApp(root);
  app.mount();
  a = app as unknown as Inner;
  await settle();
});
afterAll(() => {
  window.removeEventListener('error', onError);
  window.removeEventListener('unhandledrejection', onError);
  document.body.innerHTML = '';
  history.replaceState(null, '', '/');
  vi.unstubAllGlobals();
});

/** [끝내는 길, 연 주소, 끝내기] */
const ENDS: [string, string, () => void][] = [
  ['「취소」', '/opencad-skp/?open=/models/slow.skp', () => a.els.busyCancel.click()],
  ['받기 실패', '/opencad-skp/?open=/models/fail.skp', () => undefined],
];

describe('503차 (ㄴ) 여는 동안 3D 보기·옆 패널 aria-busy + 진행 막대 aria-describedby(실제 앱)', () => {
  it('열기 전(처음 화면)에는 두 영역 모두 aria-busy·aria-describedby 없음', () => {
    expect(a.busy).toBe(false);
    expect(regions()).toEqual(NONE);
  });

  it('받는 동안: 두 영역 aria-busy="true"·aria-describedby가 진행 막대(id 하나·role progressbar), 덮개와 제목 알림 칸은 aria-busy 영역 밖', async () => {
    const errs = uncaught.length;
    const { done } = await openAt('/opencad-skp/?open=/models/slow.skp');
    await until(() => a.busy && !a.els.busy.hidden, '덮개');
    const got = regions();
    expect(got.map((r) => r[0])).toEqual(['true', 'true']);
    const id = got[0][1];
    expect(got[1][1]).toBe(id);
    expect(id, '진행 막대 id').toBeTruthy();
    expect(document.querySelectorAll(`[id="${id}"]`).length).toBe(1);
    const bar = document.getElementById(id!)!;
    expect(bar.getAttribute('role')).toBe('progressbar');
    expect(a.els.busy.contains(bar)).toBe(true);
    expect(a.els.busy.closest('[aria-busy="true"]'), '덮개').toBeNull();
    expect(a.els.busyTitle.closest('[aria-busy="true"]'), '제목 알림 칸').toBeNull();
    a.els.busyCancel.click();
    await done;
    await settle();
    expect(uncaught.length).toBe(errs);
  });

  it.each(ENDS)('%s로 끝나면 두 영역의 aria-busy·aria-describedby를 거둔다', async (_way, path, end) => {
    const errs = uncaught.length;
    const { done } = await openAt(path);
    end();
    await done;
    await until(() => !a.busy && a.els.busy.hidden === true, '덮개 숨음');
    await settle();
    expect(regions()).toEqual(NONE);
    expect(uncaught.length).toBe(errs);
  });
});
