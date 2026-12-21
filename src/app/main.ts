import { installLocalization } from './i18n';
/**
 * 앱 입구: 스타일을 불러오고, 앱을 붙이고, 주소 인자(?sample, ?open=)를 처리한다.
 * 자동 확인용으로 window.opencadApp을 둔다.
 */
import './styles.css';
import { initAnalytics } from 'opencad-site-kit/analytics';
import { OPENCAD_ANALYTICS } from 'opencad-site-kit/presets/opencad';
import { acceptEmbeddedFiles } from 'opencad-site-kit/embed/app';
import { SkpViewerApp, type AppSnapshot } from './app';
import { launchTargets, parseLaunch } from './launch';
import { canUseServiceWorker, consumeLaunchFiles, registerServiceWorker, whenVisible, type SwContainer } from 'opencad-site-kit/pwa/client';

export interface OpencadAppHandle {
  /** 지금 상태(복사본) */
  state(): AppSnapshot;
  readonly ready: boolean;
  readonly busy: boolean;
  /** 문서를 열고 장면을 뷰어에 올렸는지 */
  readonly parsed: boolean;
  readonly docName: string | null;
  openSample(): Promise<void>;
  openUrl(url: string): Promise<void>;
  readonly app: SkpViewerApp;
}

declare global {
  interface Window {
    opencadApp?: OpencadAppHandle;
  }
}

const root = document.getElementById('app');
if (root) {
  initAnalytics(OPENCAD_ANALYTICS, 'skp');
  const app = new SkpViewerApp(root);
  app.mount();
  window.opencadApp = {
    state: () => app.snapshot(),
    get ready() {
      return app.snapshot().ready;
    },
    get busy() {
      return app.snapshot().busy;
    },
    get parsed() {
      return app.snapshot().parsed;
    },
    get docName() {
      return app.snapshot().docName;
    },
    openSample: () => app.openSample(),
    openUrl: (url: string) => app.openUrl(url),
    app,
  };
  // 304차: 상대 ?open= 주소는 쪽의 기준 주소로 푼다 — 언어 쪽(/en/ 등)은 <base href="../">(앱 뿌리)라 한국어 쪽과 같은 파일
  // (전에는 지금 주소로 풀어 언어를 바꾼 뒤 새로 고치거나 언어 쪽 링크를 열면 /en/ 아래 없는 파일을 받았다)
  // 485차: 처음 쪽 주소(launch가 ?shared를 지우기 전) — 설치 앱 첫 시작의 같은 targetURL을 한 번 건너뛸 기준
  const startUrl = location.href;
  void app.launch(parseLaunch(location.search, document.baseURI));
  // 데스크톱 설치 앱으로 연 .skp(file_handlers). 312차: 여럿이면 첫 파일을 연 뒤 안내(openFirst — 끌어 놓기·넣은 화면과 같게, 전에는 나머지를 말없이 버렸다)
  // 485차: 열린 설치 앱에 링크로 온 주소(launch_handler focus-existing — 파일 없이 targetURL)도 연다(launchTargets — 첫 시작의 같은 주소는 한 번 건너뜀)
  consumeLaunchFiles(
    (files) => void app.openFirst(files),
    launchTargets(startUrl, document.baseURI, (req) => void app.launch(req)),
  );
  // 다른 웹페이지에 넣었을 때(iframe) 부모 페이지가 넘기는 .skp(여럿이면 첫 파일). 열기를 마치면 풀리는 Promise를 돌려줘 부모가 끝을 안다
  // 305차: 여럿이면 끌어 놓기처럼 연 뒤 안내(openFirst — 전에는 나머지를 말없이 버렸다), 크기는 거르지 않고 앱의 열기가 독립 앱과 같은 길로(527차부터 앱도 크기로 거절하지 않음)
  // (전에는 site-kit 기본 상한 1 GiB에 걸려 앱이 여는 1~1.5 GiB 파일을 부모에만 too-large로 알리고 화면은 아무 일 없었다 — 2026-11-02 크기로 거절하지 않음)
  acceptEmbeddedFiles((files) => app.openFirst(files), { accept: ['.skp'], maxBytes: Infinity });
  // 오프라인·새 판 알림(공용 도구 — 배포 빌드만, 개발 서버는 늘 새 파일을 준다. 앱으로 돌아오면 새 판 확인). 워커는 앱 뿌리(assets의 한 단계 위)의 sw.js
  // (경로를 변수로 둔다 — new URL('…', import.meta.url) 꼴은 Vite가 묶을 파일로 바꾸려 한다)
  const swPath = '../sw.js';
  if (import.meta.env.PROD && canUseServiceWorker(location, navigator))
    void registerServiceWorker(navigator.serviceWorker as unknown as SwContainer, new URL(swPath, import.meta.url), (apply) => app.offerUpdate(apply), undefined, { onVisible: whenVisible });
  // 번역층(228차: 사전을 받지 못하면 앱 알림 상자에 알리고 다시 시도 — 첫 사전이면 한국어로 세운 뒤)
  void installLocalization(root, (...a) => app.loadFailed(...a));
}
