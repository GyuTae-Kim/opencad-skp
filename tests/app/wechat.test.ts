// @vitest-environment jsdom
/**
 * 유입 ⑤ 위챗 안에서 열기 — 앱의 위챗 알림 띠(공용 모듈 opencad-site-kit/wechat — 다섯 OpenCAD 앱 공통 사양):
 * (ㄱ) 정적: 위챗 모듈은 위챗(MicroMessenger)일 때만·다른 웹페이지에 넣은 화면(iframe) 밖에서만 나눠 받는다 — 그 갈래 뒤 import() 한 자리, 값 가져오기 0(첫 화면 JS)
 * (ㄴ) 실제 앱(SkpViewerApp.mount — 해석 워커·뷰어 없이): 위챗 밖이면 띠 없음 · 위챗이면 처음 화면 카드 맨 위에 띠(role=note·번역층이 건너뜀·안내 쪽 링크),
 *     화면 언어를 바꾸면 띠도 그 언어(하나만), 닫으면 떼어지고 언어를 바꿔도·같은 탭에서 앱을 다시 세워도 다시 뜨지 않는다.
 * 사용자 에이전트는 navigator에 자기 속성으로 덮고 파일 끝에 지운다, 닫음 기록(sessionStorage)도 지운다(공용 규칙 18·19번). 기다림은 조건과 마감 시간(13번).
 */
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { afterAll, describe, expect, it, vi } from 'vitest';
import { WECHAT_NOTICE_KEY, WECHAT_TEXT } from 'opencad-site-kit/wechat';
import { SkpViewerApp } from '../../src/app/app';
import { installLocalization } from '../../src/app/i18n';

const SRC = resolve(__dirname, '../../src');
const read = (f: string): string => readFileSync(resolve(SRC, f), 'utf8');
const WECHAT_UA = 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 MicroMessenger/8.0.47(0x18002f2c) NetType/WIFI Language/zh_CN';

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
const until = async (ok: () => boolean, what: string): Promise<void> =>
  vi.waitFor(
    () => {
      if (!ok()) throw new Error(what);
    },
    { timeout: 5_000, interval: 5 },
  );

/** 그 사용자 에이전트로 앱을 새로 세운다(앞 앱 칸은 지운다) */
function mountWith(ua: string | null): HTMLElement {
  document.body.innerHTML = '';
  if (ua === null) Reflect.deleteProperty(navigator, 'userAgent');
  else Object.defineProperty(navigator, 'userAgent', { value: ua, configurable: true });
  history.replaceState(null, '', '/opencad-skp/');
  const root = document.body.appendChild(document.createElement('div'));
  root.id = 'app';
  new SkpViewerApp(root).mount();
  return root;
}
const bars = (): HTMLElement[] => [...document.querySelectorAll<HTMLElement>('.opencad-wechat-notice')];

afterAll(() => {
  Reflect.deleteProperty(navigator, 'userAgent');
  sessionStorage.removeItem(WECHAT_NOTICE_KEY);
  document.body.innerHTML = '';
  document.documentElement.lang = 'ko';
  history.replaceState(null, '', '/');
});

describe('유입 ⑤ (ㄱ) 정적 — 위챗 모듈은 위챗·iframe 밖에서만 나눠 받는다', () => {
  it('그 갈래 뒤 import() 한 자리, 값 가져오기 0', () => {
    const app = read('app/app.ts');
    const load = app.slice(app.indexOf('  private loadWeChat(): void {'), app.indexOf('  private placeWeChat(): void {'));
    expect(load).toMatch(/^ {2}private loadWeChat\(\): void \{\n\s*if \(isFramed\(\) \|\| !\/MicroMessenger\/i\.test\(navigator\.userAgent\)\) return;\n\s*void import\('opencad-site-kit\/wechat'\)\.then\(/);
    expect(app.match(/(?<!typeof )import\('opencad-site-kit\/wechat'\)/g)).toHaveLength(1);
    // 값으로 가져오는 정적 import 0(형만 — 지워진다)
    expect(app).not.toMatch(/^import (?!type )[^\n]*'opencad-site-kit\/wechat'/m);
    expect(app).toMatch(/^import type \{ WeChatLanguage \} from 'opencad-site-kit\/wechat';$/m);
  });
});

describe('유입 ⑤ (ㄴ) 실제 앱 — 처음 화면 위챗 알림 띠', () => {
  it('위챗 밖이면 띠가 없다', async () => {
    mountWith(null);
    await settle();
    expect(bars()).toEqual([]);
  });

  it('위챗이면 처음 화면 카드 맨 위에 띠, 화면 언어를 바꾸면 그 언어로(하나만), 닫으면 다시 뜨지 않는다', async () => {
    sessionStorage.removeItem(WECHAT_NOTICE_KEY);
    const root = mountWith(WECHAT_UA);
    await until(() => bars().length === 1, '위챗 띠');
    const card = root.querySelector('.start-card')!;
    let bar = bars()[0]!;
    expect([card.firstElementChild === bar, bar.getAttribute('role'), bar.lang, bar.hasAttribute('data-i18n-skip')]).toEqual([true, 'note', 'ko', true]);
    expect(bar.textContent).toContain(WECHAT_TEXT.ko.message);
    expect(bar.querySelector('a')?.getAttribute('href')).toBe('https://gyutae-kim.github.io/opencad-dwgdxf/wechat/');
    // 화면 언어 바꾸기(공용 언어 메뉴 — 번역층이 languagechange를 알린다)
    const dispose = await installLocalization(root);
    try {
      document.querySelector<HTMLButtonElement>('.language-list [data-language="zh-CN"]')!.click();
      await until(() => document.documentElement.lang === 'zh-CN' && bars()[0]?.lang === 'zh-CN', '중국어 띠');
      await settle();
      bar = bars()[0]!;
      expect([bars().length, card.firstElementChild === bar, bar.textContent?.includes(WECHAT_TEXT['zh-CN'].message)]).toEqual([1, true, true]);
      expect(bar.querySelector('a')?.getAttribute('href')).toBe('https://gyutae-kim.github.io/opencad-dwgdxf/wechat/zh-CN/');
      // 닫기: 떼어지고, 언어를 바꿔도 다시 놓지 않는다
      bar.querySelector<HTMLButtonElement>(`button[aria-label="${WECHAT_TEXT['zh-CN'].close}"]`)!.click();
      expect([bars().length, sessionStorage.getItem(WECHAT_NOTICE_KEY)]).toEqual([0, '1']);
      document.querySelector<HTMLButtonElement>('.language-list [data-language="de"]')!.click();
      await until(() => document.documentElement.lang === 'de', '독일어');
      await settle();
      expect(bars()).toEqual([]);
    } finally {
      dispose();
    }
    // 같은 탭에서 앱을 다시 세워도(새로 고침 꼴) 닫은 띠는 뜨지 않는다
    mountWith(WECHAT_UA);
    await settle();
    expect(bars()).toEqual([]);
  });
});
