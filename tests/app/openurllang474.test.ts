// @vitest-environment jsdom
/**
 * 474차 — 시작 주소 ?open=이 받지 않는 주소일 때의 까닭 알림이 언어 쪽에서도 그 언어인지(진짜 App — SkpViewerApp.mount, 해석 워커·뷰어 없이).
 * main.ts는 launch를 부른 뒤 같은 차례에 번역층을 건다(installLocalization). 다른 사이트 확인 창(openRemote)은 사전 받기를 기다린 뒤 그리지만,
 * 받지 않는 주소(parseLaunch → error)의 알림은 launch 안에서 곧바로 그린다 — 언어 쪽(/en/)과 한국어 쪽(대조)에서 알림 제목·본문을 센다.
 * 기다림은 조건과 마감 시간(공용 규칙 13번), 파일 끝에 가짜 fetch·주소를 되돌린다(18·19번).
 */
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { parseLaunch, type LaunchRequest } from '../../src/app/launch';
import { SkpViewerApp } from '../../src/app/app';
import { installLocalization } from '../../src/app/i18n';

const EN = JSON.parse(readFileSync(resolve(__dirname, '../../site/locales/en.json'), 'utf8')) as Record<string, string>;
const TITLE = '주소의 파일을 열 수 없습니다';
/** [경우, ?open 값, 한국어 까닭 글(사전 열쇠 그대로)] */
const REFUSED: [string, string, string][] = [
  ['다른 사이트 http', 'http://files.example/m.skp', '다른 사이트의 파일은 https 주소만 열 수 있습니다.'],
  ['javascript:', 'javascript:alert(1)', 'http·https 주소의 파일만 열 수 있습니다.'],
  ['빈 값', '%20', 'open 인자에 열 파일 주소가 없습니다.'],
];
const HANGUL = /[가-힣]/;

interface Inner {
  urlDialog: (() => void) | null;
  els: { notice: HTMLElement };
  launch(req: LaunchRequest): Promise<void>;
  closeNotice(): void;
}

/** 실제 망 없음: 받기는 모두 실패(이 시험의 주소는 받지 않아야 한다) */
const fetched: string[] = [];
async function fakeFetch(input: RequestInfo | URL): Promise<Response> {
  fetched.push(String(input));
  throw new TypeError('Failed to fetch');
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
let root: HTMLElement;
const uncaught: unknown[] = [];
const onError = (e: Event): void => void uncaught.push((e as ErrorEvent).error ?? (e as PromiseRejectionEvent).reason ?? e);
const notice = (): { shown: boolean; title: string; text: string } => {
  const n = a.els.notice;
  return { shown: !n.hidden, title: n.querySelector('.notice-text > b')?.textContent ?? '', text: n.querySelector('.notice-text > span')?.textContent ?? '' };
};

/** main.ts처럼: 그 주소에 두고 launch를 부른 뒤 같은 차례에 번역층을 건다. 알림이 뜨고 DOM이 조용해진 때의 제목·본문 */
async function launchLocalized(path: string): Promise<{ shown: boolean; title: string; text: string }> {
  history.replaceState(null, '', path);
  a.closeNotice();
  fetched.length = 0;
  const done = a.launch(parseLaunch(location.search, document.baseURI));
  const dispose = await installLocalization(root);
  try {
    await done;
    await until(() => notice().shown, '까닭 알림');
    await settle();
    return notice();
  } finally {
    dispose();
    a.closeNotice();
    history.replaceState(null, '', '/opencad-skp/');
  }
}

beforeAll(async () => {
  vi.stubGlobal('fetch', fakeFetch);
  window.addEventListener('error', onError);
  window.addEventListener('unhandledrejection', onError);
  history.replaceState(null, '', '/opencad-skp/');
  root = document.body.appendChild(document.createElement('div'));
  root.id = 'app';
  const app = new SkpViewerApp(root);
  app.mount();
  a = app as unknown as Inner;
  await settle();
});
afterAll(() => {
  window.removeEventListener('error', onError);
  window.removeEventListener('unhandledrejection', onError);
  a?.urlDialog?.();
  document.body.innerHTML = '';
  history.replaceState(null, '', '/');
  vi.unstubAllGlobals();
});

describe('474차 ?open= 받지 않는 주소의 까닭 알림 — 화면 언어', () => {
  it.each(REFUSED)('언어 쪽(/en/) %s: 알림 제목·본문이 사전의 영어 값', async (_what, open, ko) => {
    const errs = uncaught.length;
    const got = await launchLocalized(`/opencad-skp/en/?open=${open}`);
    expect(got).toEqual({ shown: true, title: EN[TITLE], text: EN[ko] });
    expect([fetched.length, uncaught.slice(errs)]).toEqual([0, []]);
  });

  it('언어 쪽(/en/) 읽지 못하는 주소(이름 조각이 든 까닭 글): 제목·본문에 한글 없음, 주소 글은 그대로', async () => {
    const got = await launchLocalized('/opencad-skp/en/?open=http://[::1');
    expect([got.shown, HANGUL.test(got.title), HANGUL.test(got.text), got.text.endsWith('http://[::1')], got.text).toEqual([true, false, false, true]);
  });

  it.each(REFUSED)('한국어 쪽(대조) %s: 알림 제목·본문이 한국어 원문', async (_what, open, ko) => {
    const got = await launchLocalized(`/opencad-skp/?open=${open}`);
    expect(got).toEqual({ shown: true, title: TITLE, text: ko });
  });
});
