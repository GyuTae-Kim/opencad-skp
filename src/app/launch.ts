/**
 * 주소 인자 → 처음에 열 것(순수 함수).
 *   ?open=<파일 주소>  그 파일을 바로 연다. 받는 규칙은 공용 규칙(opencad-site-kit/open-url resolveOpenUrl): 같은 사이트 주소는 지금처럼 바로(url),
 *                      다른 사이트는 https 공개 파일만 받기 전에 확인 창으로(remote — GitHub 파일 쪽 주소는 원본 파일 주소로 바꾼다).
 *                      http·https 밖 주소(스크립트·data·file·blob)·다른 사이트 http·사용자 이름·암호가 든 주소는 까닭 글(openRefusal)
 *   ?sample                 예제를 바로 연다
 *   ?shared=<열쇠>          홈 화면 앱이 공유 받은 파일(서비스 워커가 최근 문서 IndexedDB에 넣은 것)을 연다 —
 *                           최근 문서 id(이름:크기), 한 번 쓸 자리(shared:…), 실패(:none 파일 없음 · :error 저장 실패).
 *                           &files=<n>: 한 번에 공유한 파일 수(526차 — 둘 이상일 때만 서비스 워커가 붙임, 첫 파일만 넣음)
 */
import { resolveOpenUrl, type OpenUrlRefusal } from 'opencad-site-kit/open-url';
import { fileText, mix, type Mixed } from './filetext';
import { baseName, downloadName } from './format';

export type LaunchRequest =
  | { kind: 'none' }
  | { kind: 'sample' }
  | { kind: 'url'; url: string; name: string }
  /** 다른 사이트의 https 파일 — 받기 전에 확인 창(host)으로 고른 뒤에만 받는다 */
  | { kind: 'remote'; url: string; name: string; host: string }
  /** files: 한 번에 공유한 파일 수(둘 이상일 때만 — 526차, 연 뒤 「놓은 파일 N개 가운데 …」) */
  | { kind: 'shared'; key: string; files?: number }
  /** message: 알림 글(주소 인자 글은 파일 글 자리 — 53차) */
  | { kind: 'error'; message: Mixed };

/** 받지 않는 파일 주소의 까닭 글(시작 주소 ?open=과 처음 화면 「주소로 열기」 창이 같이 쓴다 — open은 넣은 값 그대로) */
export function openRefusal(reason: OpenUrlRefusal, open: string): Mixed {
  if (reason === 'empty') return ['open 인자에 열 파일 주소가 없습니다.'];
  if (reason === 'scheme') return ['http·https 주소의 파일만 열 수 있습니다.'];
  if (reason === 'insecure') return ['다른 사이트의 파일은 https 주소만 열 수 있습니다.'];
  if (reason === 'credentials') return ['사용자 이름·암호가 든 주소는 열 수 없습니다.'];
  return mix`열 파일 주소를 읽지 못했습니다: ${fileText(open)}`;
}

/**
 * 받을 주소 끝의 파일 이름(%풀기 — 풀 수 없으면 그대로, 없으면 model.skp).
 * 524차: 끝 마디를 푼 뒤 경로 나눔 앞은 떼고 제어 글자·앞뒤 빈칸을 걷는다(format.ts downloadName — 자동화 API openUrl·서버 이름과 한 규칙, RFC 6266 §4.3).
 * 전에는 떼고 나서 풀어 %2F·%5C 든 끝 마디(Firebase·GCS 받기 주소 …/o/models%2Fhouse.skp)가 문서 이름 「models/house.skp」·그림 「models_house.png」였고
 * 같은 주소를 자동화 API로 열면 「house.skp」였다
 */
export function urlName(url: string): string {
  return downloadName(null, baseName(new URL(url).pathname)) || 'model.skp';
}

export function parseLaunch(search: string, base: string): LaunchRequest {
  // 304차: 인자 이름은 대소문자를 가리지 않는다(손으로 고친 링크·휴대폰 자동 대문자의 ?Open=·?SAMPLE·?Shared= — 전에는 시작 화면만 말없이 떴다).
  // 값은 그대로, 같은 이름이 둘이면 처음 것(get). app.ts launch의 ?shared 지우기도 같은 기준
  const params = new URLSearchParams();
  try {
    for (const [k, v] of new URLSearchParams(search)) params.append(k.toLowerCase(), v);
  } catch {
    return { kind: 'none' };
  }
  const open = params.get('open');
  if (open !== null) {
    const t = resolveOpenUrl(open, base);
    if (!t.ok) return { kind: 'error', message: openRefusal(t.reason, open) };
    const name = urlName(t.url);
    return t.crossOrigin ? { kind: 'remote', url: t.url, name, host: t.host } : { kind: 'url', url: t.url, name };
  }
  const shared = params.get('shared');
  if (shared !== null) {
    if (!shared) return { kind: 'error', message: ['공유 받은 파일을 찾지 못했습니다.'] };
    const files = Number(params.get('files'));
    return Number.isSafeInteger(files) && files > 1 ? { kind: 'shared', key: shared, files } : { kind: 'shared', key: shared };
  }
  if (params.has('sample')) return { kind: 'sample' };
  return { kind: 'none' };
}

/**
 * 485차: 설치 앱 launchQueue로 파일 없이 온 주소(launch_handler focus-existing — 열린 창은 그대로, targetURL만)를 처음 열 것으로 넘기는 처리(main.ts).
 * 첫 시작에도 쪽 주소와 같은 targetURL이 온다(Web App Launch 규격 — 모든 시작이 LaunchParams를 넣음) — 그 하나는 건너뛴다(처음 launch가 이미 엶).
 * 다른 주소·두 번째 같은 주소는 parseLaunch 그대로, 열 것 없는 주소(앱 아이콘으로 다시 켬)는 부르지 않는다. 전에는 창만 앞으로 오고 ?open=을 열지 않았다
 */
export function launchTargets(first: string, base: string, go: (req: LaunchRequest) => void): (url: string) => void {
  let pending: string | null = first;
  return (url) => {
    const again = url === pending;
    pending = null;
    if (again) return;
    let search: string;
    try {
      search = new URL(url).search;
    } catch {
      return;
    }
    const req = parseLaunch(search, base);
    if (req.kind !== 'none') go(req);
  };
}
