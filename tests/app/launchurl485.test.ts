// @vitest-environment jsdom
/**
 * 485차 ③: 열린 설치 앱에 링크로 온 주소(manifest launch_handler client_mode focus-existing — 창은 그대로, 파일 없이 LaunchParams.targetURL만)를 연다.
 * 근거: WICG Web App Launch Handler 규격(launch 알고리즘 — 주소는 .runtime/r485/progress.md) — 모든 시작이 LaunchParams(targetURL = 시작 주소)를 launchQueue에 넣는다(첫 시작 navigate-new 포함).
 * 그래서 첫 시작에는 쪽 주소와 같은 targetURL이 와 main.ts의 처음 launch와 겹친다 → 그 같은 주소 하나만 건너뛰고, 다른 주소·두 번째 같은 주소는 parseLaunch → launch.
 * 전에는 main.ts가 consumeLaunchFiles에 주소 처리(onUrl)를 넘기지 않아 창만 앞으로 오고 ?open=을 열지 않았다(README 312차 남은 것 (2)).
 * 실제 입구(src/app/main.ts)를 앱·번역층·통계·넣은 화면·PWA 공용 조각만 가짜로 바꿔 불러온다(launch.ts parseLaunch는 실제).
 */
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';

interface Req {
  kind: string;
  name?: string;
  host?: string;
}

/** onUrl로 온 열기(처음 launch 뒤) */
const launches: Req[] = [];
/** main.ts가 consumeLaunchFiles에 넘긴 주소 처리 */
let onUrl: ((url: string) => void) | undefined;

const APP = '/opencad-skp/';
/** [이름, 시작 주소, launchQueue로 온 주소(차례대로), 기대 열기(처음 launch 뒤)] */
const CASES: [string, string, string[], string[]][] = [
  ['첫 시작의 같은 주소 하나는 건너뜀(처음 launch가 이미 엶)', `${APP}?open=models/a.skp`, [`${APP}?open=models/a.skp`], []],
  ['열린 창에 다른 ?open= 링크 — 그 파일을 엶', `${APP}?open=models/a.skp`, [`${APP}?open=models/a.skp`, `${APP}?open=models/b.skp`], ['url b.skp']],
  ['같은 링크를 나중에 다시 — 두 번째는 엶', `${APP}?open=models/a.skp`, [`${APP}?open=models/a.skp`, `${APP}?open=models/a.skp`], ['url a.skp']],
  ['주소만(앱 아이콘으로 다시 켬) — 아무것도 열지 않음', APP, [APP, APP], []],
  ['다른 사이트 https 링크 — 받기 전 확인 창 갈래', APP, [APP, `${APP}?open=https://files.example/c.skp`], ['remote c.skp files.example']],
  ['?sample 링크 — 예제', APP, [APP, `${APP}?sample`], ['sample']],
  ['첫 시작 알림 없이 다른 주소가 먼저 — 엶', APP, [`${APP}?open=models/d.skp`], ['url d.skp']],
];

beforeAll(() => {
  vi.doMock('../../src/app/app', () => ({
    SkpViewerApp: class {
      mount(): void {}
      snapshot(): object {
        return {};
      }
      launch(req: Req): Promise<void> {
        launches.push(req);
        return Promise.resolve();
      }
      openFirst(): Promise<boolean> {
        return Promise.resolve(true);
      }
      loadFailed(): void {}
      offerUpdate(): void {}
    },
  }));
  vi.doMock('../../src/app/i18n', () => ({ installLocalization: () => Promise.resolve() }));
  vi.doMock('opencad-site-kit/analytics', () => ({ initAnalytics: () => {} }));
  vi.doMock('opencad-site-kit/embed/app', () => ({ acceptEmbeddedFiles: () => {} }));
  vi.doMock('opencad-site-kit/pwa/client', async (importOriginal) => ({
    ...(await importOriginal<object>()),
    consumeLaunchFiles: (_open: unknown, url?: (u: string) => void) => {
      onUrl = url;
      return true;
    },
  }));
});
afterAll(() => {
  vi.doUnmock('../../src/app/app');
  vi.doUnmock('../../src/app/i18n');
  vi.doUnmock('opencad-site-kit/analytics');
  vi.doUnmock('opencad-site-kit/embed/app');
  vi.doUnmock('opencad-site-kit/pwa/client');
  vi.resetModules();
  history.replaceState(null, '', '/');
});

const show = (r: Req): string => [r.kind, r.name, r.host].filter(Boolean).join(' ');

describe('485차 ③ 설치 앱 launchQueue 주소(focus-existing)', () => {
  it.each(CASES)('%s', async (_name, start, urls, want) => {
    vi.resetModules();
    onUrl = undefined;
    history.replaceState(null, '', start);
    const root = document.body.appendChild(document.createElement('div'));
    root.id = 'app';
    try {
      await import('../../src/app/main');
      launches.length = 0;
      // 위 `onUrl = undefined` 뒤라 형 좁히기가 import 안의 대입을 모른다 — 넓은 형으로
      const take = onUrl as ((url: string) => void) | undefined;
      for (const u of urls) take?.(new URL(u, location.origin).href);
      await Promise.resolve();
      expect(launches.map(show)).toEqual(want);
    } finally {
      root.remove();
      Reflect.deleteProperty(globalThis, 'opencadApp');
    }
  });
});
