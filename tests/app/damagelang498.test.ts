// @vitest-environment jsdom
/**
 * 498차 — 일부만 읽은 파일 알림(worker/notice.ts damageNotice)의 둘째 문장이 다른 언어 화면에서 한국어로 남던 것(339차 판단 거리, WCAG 3.1.2 부분 언어 —
 * 「When no other language has been specified for a phrase or passage of text, its human language is the default human language of the web page」:
 * lang 없는 한국어 문장은 영어 화면에서 영어 소리로 읽힌다). 사전 틀 「… 그렸습니다. {0}」이 뒤의 해석기 경고를 자리 값으로 그대로 끼웠다(사이트 키트 translate —
 * 틀이 잡은 값은 옮기지 않음). 경고가 없으면 「… 그렸습니다. 」가 그 틀에도 통째 열쇠에도 맞지 않아 첫 문장까지 한국어였다.
 * 진짜 App(SkpViewerApp.mount + 번역층 — 해석 워커·뷰어 없이)에 다섯 언어로 그 알림을 띄워(앱이 워커 알림을 그리는 showNotice 길) 알림 본문을 센다:
 * 다른 언어 화면은 한글 0·첫 문장이 사전 값·날 영어 까닭 글은 lang="en" 마디 그대로, 한국어 화면은 보이는 글(빈칸을 모은 글)이 예전과 같음.
 * 기다림은 조건과 마감 시간(공용 규칙 13번), 파일 끝에 주소·문서를 되돌린다(18·19번).
 */
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { SkpViewerApp } from '../../src/app/app';
import type { Mixed } from '../../src/app/filetext';
import { installLocalization } from '../../src/app/i18n';
import { damageNotice } from '../../src/worker/notice';

const HEAD = '파일이 잘렸거나 깨진 곳이 있어 읽을 수 있는 부분만 그렸습니다.';
const HANGUL = /[가-힣]/;
const RAW = 'incorrect header check';
/** [경우, 해석기 경고(없으면 '') ] — 경고 꼴: 까닭 머리 + 날 영어 까닭 · 통째 열쇠(「 — 」 든) · 항목 이름 틀 · 수 꼬리 · 경고 없음 */
const WARNS: [string, string][] = [
  ['까닭 머리 + 날 영어 까닭 글', `model.dat를 끝까지 풀지 못해 앞부분만 읽었습니다(${RAW})`],
  ['통째 열쇠(가름 「 — 」 든 경고)', 'model.dat가 잘렸거나 압축이 깨져 앞부분만 읽었습니다 — 일부 형상이 빠졌을 수 있습니다'],
  ['항목 이름 틀', 'ZIP 항목이 잘렸습니다: model.dat'],
  ['수 꼬리', '면 목록이 깨져 뒷부분을 읽지 못했습니다 (3개)'],
  ['경고 없음', ''],
];
const LANGS = ['ko', 'en', 'ja', 'zh-CN', 'de'] as const;
const CATALOG: Record<string, Record<string, string>> = Object.fromEntries(
  LANGS.filter((c) => c !== 'ko').map((c) => [c, JSON.parse(readFileSync(resolve(__dirname, `../../site/locales/${c}.json`), 'utf8')) as Record<string, string>]),
);

interface Inner {
  els: { notice: HTMLElement };
  showNotice(kind: 'info' | 'warn' | 'error', title: string | Mixed, text: string | Mixed): boolean;
  closeNotice(): void;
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

const uncaught: unknown[] = [];
const onError = (e: Event): void => void uncaught.push((e as ErrorEvent).error ?? (e as PromiseRejectionEvent).reason ?? e);
beforeAll(() => {
  window.addEventListener('error', onError);
  window.addEventListener('unhandledrejection', onError);
});
afterAll(() => {
  window.removeEventListener('error', onError);
  window.removeEventListener('unhandledrejection', onError);
  document.body.innerHTML = '';
  history.replaceState(null, '', '/');
});

describe.each(LANGS)('498차 일부만 읽은 파일 알림 — %s 화면', (code) => {
  let a: Inner;
  let dispose: (() => void) | null = null;
  beforeAll(async () => {
    history.replaceState(null, '', code === 'ko' ? '/opencad-skp/' : `/opencad-skp/${code}/`);
    const root = document.body.appendChild(document.createElement('div'));
    root.id = 'app';
    const app = new SkpViewerApp(root);
    app.mount();
    a = app as unknown as Inner;
    dispose = await installLocalization(root);
    await settle();
  });
  afterAll(() => {
    a?.closeNotice();
    dispose?.();
    dispose = null;
    document.body.innerHTML = '';
    history.replaceState(null, '', '/opencad-skp/');
  });

  it.each(WARNS)('%s', async (_what, warn) => {
    const errs = uncaught.length;
    a.closeNotice();
    const n = damageNotice({ warnings: warn ? [warn] : [], meta: { damaged: true } }, 'f.skp')!;
    a.showNotice('warn', n.title, n.text);
    await until(() => !a.els.notice.hidden, '알림');
    await settle();
    const body = a.els.notice.querySelector('.notice-text')!.children[1] as HTMLElement;
    const text = (body.textContent ?? '').replace(/\s+/g, ' ').trim();
    const raw = [...body.querySelectorAll<HTMLElement>('[lang]')].map((e) => `${e.lang}|${e.textContent}`);
    if (code === 'ko') {
      // 한국어 화면: 보이는 글(빈칸을 모은 글)은 예전과 같다
      expect([text, raw]).toEqual([warn ? `${HEAD} ${warn}` : HEAD, warn.includes(RAW) ? [`en|${RAW}`] : []]);
    } else {
      const head = CATALOG[code]![HEAD];
      expect([HANGUL.test(text), head !== undefined && text.startsWith(head), raw], text).toEqual([false, true, warn.includes(RAW) ? [`en|${RAW}`] : []]);
    }
    expect(uncaught.slice(errs)).toEqual([]);
  });
});
