// @vitest-environment jsdom
/**
 * 484차: 다른 사이트 받기 실패 알림의 「원래 주소 열기」(유입 ④-1 — 새 창으로 그 파일 주소를 엶)도 접근 이름 끝에 새 창 예고 — WCAG 기법 G201
 * (새 창을 열기 전에 미리 알림, 보기 1 — 링크 글에 새 창으로 열린다는 말을 붙임; 483차가 시작 화면 바닥 둘을 고친 꼴, NC 497차와 같음).
 * 「원래 주소 열기(새 창)」 꼴의 있는 원문이 없어 새 원문 하나(사전 넷 — 「(새 창)」 번역은 그 언어 사전의 있는 「…(새 창)」 값 꼴 그대로).
 * 보이는 글은 이름 안에 그대로 든다(2.5.3 이름 속 보이는 글 — 483차가 찾은 꼴). 같은 화면에 같은 이름으로 다른 곳에 가는 링크가 없다(names316 (가) 꼴).
 * 실제 앱(newwindow483 틀 — 한국어 쪽과 언어 쪽 /en/·/de/에서 main.ts처럼 번역층을 건 뒤, 가짜 fetch가 TypeError를 던지는 다른 사이트 받기).
 * 일본어·중국어는 사전 값으로 센다(보이는 글 값 + 그 언어의 「(새 창)」 꼴).
 */
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { SkpViewerApp } from '../../src/app/app';
import { installLocalization } from '../../src/app/i18n';

const dict = (lang: string): Record<string, string> => JSON.parse(readFileSync(resolve(__dirname, `../../site/locales/${lang}.json`), 'utf8')) as Record<string, string>;
const EN = dict('en');
const DE = dict('de');
const TEXT = '원래 주소 열기';
const NAME = '원래 주소 열기(새 창)';
const URL_ = 'https://files.example/dir/blocked.skp';

/** [쪽, 쪽 주소, 원문 → 그 쪽 글, 새 창 예고] */
const PAGES: [string, string, (k: string) => string, RegExp][] = [
  ['한국어 쪽', '/opencad-skp/', (k) => k, /새 창/],
  ['영어 쪽', '/opencad-skp/en/', (k) => EN[k] ?? `(en.json에 「${k}」 없음)`, /new window/i],
  ['독일어 쪽', '/opencad-skp/de/', (k) => DE[k] ?? `(de.json에 「${k}」 없음)`, /neues Fenster/i],
];

/** [언어, 그 언어 사전의 「(새 창)」 꼴 — 있는 「GitHub 소스 코드(새 창)」 값의 끝과 같음] */
const SUFFIX: [string, string][] = [
  ['en', ' (new window)'],
  ['de', ' (neues Fenster)'],
  ['ja', '（新しいウィンドウ）'],
  ['zh-CN', '（新窗口）'],
];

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

/** 링크의 접근 이름(aria-labelledby → aria-label → 글 → title — newwindow483 꼴) */
function nameOf(el: Element): string {
  const by = el.getAttribute('aria-labelledby');
  if (by) return by.split(/\s+/).map((id) => document.getElementById(id)?.textContent ?? '').join(' ').trim();
  return el.getAttribute('aria-label')?.trim() || (el.textContent ?? '').replace(/\s+/g, ' ').trim() || el.getAttribute('title')?.trim() || '';
}

interface Inner {
  closeNotice(): void;
  openUrl(url: string, given?: string, crossOrigin?: boolean): Promise<void>;
}

let root: HTMLElement;
let app: Inner;
const uncaught: unknown[] = [];
const onError = (e: Event): void => void uncaught.push((e as ErrorEvent).error ?? (e as PromiseRejectionEvent).reason ?? e);

beforeAll(async () => {
  window.addEventListener('error', onError);
  window.addEventListener('unhandledrejection', onError);
  history.replaceState(null, '', '/opencad-skp/');
  root = document.body.appendChild(document.createElement('div'));
  root.id = 'app';
  const made = new SkpViewerApp(root);
  made.mount();
  app = made as unknown as Inner;
  await settle();
});
afterAll(() => {
  window.removeEventListener('error', onError);
  window.removeEventListener('unhandledrejection', onError);
  document.body.innerHTML = '';
  history.replaceState(null, '', '/');
  vi.unstubAllGlobals();
});

describe('484차 받기 실패 알림 「원래 주소 열기」 — 접근 이름 끝에 새 창 예고(G201)', () => {
  it.each(PAGES)('%s — 이름은 「원래 주소 열기(새 창)」 번역, 보이는 글이 이름 안에, 같은 이름의 다른 곳 링크 0', async (_page, path, tr, told) => {
    history.replaceState(null, '', path);
    const dispose = await installLocalization(root);
    try {
      await settle();
      // 다른 사이트 받기가 TypeError(CORS 막힘·연결 끊김을 가를 수 없음)로 실패 — 알림에 「원래 주소 열기」
      vi.stubGlobal('fetch', async () => Promise.reject(new TypeError('Failed to fetch')));
      try {
        await app.openUrl(URL_, 'blocked.skp', true);
        await settle();
      } finally {
        vi.unstubAllGlobals();
      }
      const link = root.querySelector<HTMLAnchorElement>('a.notice-link');
      expect(link, '알림의 원래 주소 링크').not.toBeNull();
      const got = { name: nameOf(link!), text: (link!.textContent ?? '').trim(), href: link!.getAttribute('href'), target: link!.target, noopener: /\bnoopener\b/.test(link!.rel) };
      expect(got).toEqual({ name: tr(NAME), text: tr(TEXT), href: URL_, target: '_blank', noopener: true });
      expect(told.test(got.name)).toBe(true);
      expect(got.name.toLowerCase()).toContain(got.text.toLowerCase());
      // 같은 이름으로 다른 곳에 가는 링크가 이 화면에 없다
      const same = [...root.querySelectorAll('a')].filter((a) => nameOf(a) === got.name).map((a) => a.getAttribute('href'));
      expect(same).toEqual([URL_]);
      expect(uncaught).toEqual([]);
    } finally {
      app.closeNotice();
      dispose();
      history.replaceState(null, '', '/opencad-skp/');
    }
  });

  it.each(SUFFIX)('%s 사전 — 새 원문 값은 보이는 글 값 + 그 언어의 「(새 창)」 꼴', (lang, suffix) => {
    const d = dict(lang);
    expect([d[NAME], d['GitHub 소스 코드(새 창)']?.endsWith(suffix)]).toEqual([`${d[TEXT]}${suffix}`, true]);
  });
});
