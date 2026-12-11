// @vitest-environment jsdom
/**
 * 483차: 시작 화면 바닥 새 창 링크 둘(「OpenCAD 도구 목록」·「GitHub」)의 접근 이름 끝에 새 창 예고 — WCAG 기법 G201(새 창을 열기 전에 미리 알림,
 * 보기 1 — 링크 글에 새 창으로 열린다는 말을 붙임; NC 497차와 같은 꼴). 327차는 AAA(3.2.5)라 「사용자 결정 거리」로 두었다 — 제목 막대 둘은 이미 「…(새 창)」이고
 * 바닥 둘만 보이는 글 그대로라 말없이 새 창으로 갔다. 고침은 있는 원문(「OpenCAD 도구 목록(새 창)」·「GitHub 소스 코드(새 창)」)을 이름으로 써 새 원문 0.
 * 실제 앱(openurllang474 틀 — 한국어 쪽과 언어 쪽 /en/에서 main.ts처럼 번역층을 건 뒤 이름). 보이는 글은 이름 안에 그대로 든다(2.5.3 이름 속 보이는 글).
 */
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { SkpViewerApp } from '../../src/app/app';
import { installLocalization } from '../../src/app/i18n';

const dict = (lang: string): Record<string, string> => JSON.parse(readFileSync(resolve(__dirname, `../../site/locales/${lang}.json`), 'utf8')) as Record<string, string>;
const EN = dict('en');
const DE = dict('de');
const TOOLS = 'OpenCAD 도구 목록(새 창)';
const REPO = 'GitHub 소스 코드(새 창)';
/**
 * [쪽, 쪽 주소, 원문 → 그 쪽 글, 새 창 예고]. 영어·독일어는 바닥 링크 보이는 글(「OpenCAD 도구 목록」)의 번역이 같은 뜻의 「…(새 창)」 번역과 낱말이 달라
 * (en 「Tool List」 대 「tools list」, de 「Toolliste」 대 「Tools-Liste」) 이름 속 보이는 글(2.5.3)이 깨지므로 보이는 글 번역을 「(새 창)」 쪽 낱말로 맞춘다
 */
const PAGES: [string, string, (k: string) => string, RegExp][] = [
  ['한국어 쪽', '/opencad-skp/', (k) => k, /새 창/],
  ['영어 쪽', '/opencad-skp/en/', (k) => EN[k] ?? `(en.json에 「${k}」 없음)`, /new window/i],
  ['독일어 쪽', '/opencad-skp/de/', (k) => DE[k] ?? `(de.json에 「${k}」 없음)`, /neues Fenster/i],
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

/** 링크의 접근 이름(aria-labelledby → aria-label → 글 → title — linkpurpose327 꼴) */
function nameOf(el: Element): string {
  const by = el.getAttribute('aria-labelledby');
  if (by) return by.split(/\s+/).map((id) => document.getElementById(id)?.textContent ?? '').join(' ').trim();
  return el.getAttribute('aria-label')?.trim() || (el.textContent ?? '').replace(/\s+/g, ' ').trim() || el.getAttribute('title')?.trim() || '';
}

let root: HTMLElement;
const uncaught: unknown[] = [];
const onError = (e: Event): void => void uncaught.push((e as ErrorEvent).error ?? (e as PromiseRejectionEvent).reason ?? e);

beforeAll(async () => {
  window.addEventListener('error', onError);
  window.addEventListener('unhandledrejection', onError);
  history.replaceState(null, '', '/opencad-skp/');
  root = document.body.appendChild(document.createElement('div'));
  root.id = 'app';
  new SkpViewerApp(root).mount();
  await settle();
});
afterAll(() => {
  window.removeEventListener('error', onError);
  window.removeEventListener('unhandledrejection', onError);
  document.body.innerHTML = '';
  history.replaceState(null, '', '/');
  vi.unstubAllGlobals();
});

describe('483차 시작 화면 새 창 링크 — 접근 이름 끝에 새 창 예고(G201)', () => {
  it.each(PAGES)('%s — 바닥 두 링크 이름이 있는 원문 「…(새 창)」, 첫 화면 새 창 링크는 모두 예고', async (_page, path, tr, told) => {
    history.replaceState(null, '', path);
    const dispose = await installLocalization(root);
    try {
      await settle();
      const blank = [...root.querySelectorAll<HTMLAnchorElement>('a[target="_blank"]')];
      // 바닥 둘(제목 막대 tbtn 밖)
      const foot = blank.filter((l) => !l.classList.contains('tbtn'));
      const got = foot.map((l) => ({ href: l.getAttribute('href') ?? '', name: nameOf(l), text: (l.textContent ?? '').trim() }));
      expect(got.map((g) => g.name)).toEqual([tr(TOOLS), tr(REPO)]);
      // 보이는 글이 이름 안에 그대로(대소문자 무시)
      for (const g of got) expect(g.name.toLowerCase(), `${g.text} → ${g.name}`).toContain(g.text.toLowerCase());
      // 첫 화면 새 창 링크 넷(제목 막대 둘·바닥 둘)이 모두 새 창을 미리 알리고 noopener
      expect(blank.map((l) => [told.test(nameOf(l)), /\bnoopener\b/.test(l.rel)])).toEqual(blank.map(() => [true, true]));
      expect(blank.length).toBe(4);
      expect(uncaught).toEqual([]);
    } finally {
      dispose();
      history.replaceState(null, '', '/opencad-skp/');
    }
  });
});
