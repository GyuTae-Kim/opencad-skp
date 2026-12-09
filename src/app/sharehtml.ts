/**
 * 공유용 HTML로 저장(유입 ④-2 — 공용 모듈 opencad-site-kit/share-html): 연 원본 SKP 파일 바이트를 그대로 품은 HTML 한 파일을 내려받는다.
 * 받는 사람은 그 HTML을 아무 브라우저에서 열면 OpenCAD SKP 뷰어로 모형을 본다(설치 없음 — 보기 화면은 인터넷에서 앱을 불러온다).
 * 이 조각은 공용 요소 원문(약 30 KB)을 품어 첫 화면 JS에 넣지 않고 누를 때 받는다(app.ts saveShareHtml).
 */
import { SHARE_HTML_MAX_BYTES, ShareHtmlError, shareHtml, shareHtmlName, type ShareLanguage } from 'opencad-site-kit/share-html';
import { downloadBlob } from './exporter';

/** 공유 파일 머리 줄·앱 화면 언어로 쓸 수 있는 언어(그 밖은 한국어 — 공용 모듈 기본) */
const LANGS: readonly string[] = ['ko', 'en', 'ja', 'zh-CN', 'de'];

/**
 * 원본 파일을 공유용 HTML(이름 = 원본 이름 + .html)로 내려받는다. 언어는 지금 화면 언어(번역층이 둔 html lang).
 * source가 없으면(200 MiB보다 커 쥐지 않은 문서 — app.ts SHARE_KEEP_BYTES) 크기로 한도 넘음. 던지는 것은 ShareHtmlError(빈 파일·한도 넘음)와 읽기·만들기 오류
 */
export async function saveShareHtml(name: string, source: Blob | undefined, size: number): Promise<void> {
  if (!source) throw new ShareHtmlError(size > SHARE_HTML_MAX_BYTES ? 'too-large' : 'empty');
  const lang = document.documentElement.lang;
  const blob = await shareHtml({ app: 'skp', name, data: source, lang: (LANGS.includes(lang) ? lang : 'ko') as ShareLanguage });
  downloadBlob(blob, shareHtmlName(name));
}

/** 알림 글: 빈 파일·한도 넘음은 그 까닭(사전 원문), 그 밖은 null — 앱의 저장 실패 글(errorParts) */
export function shareFailText(e: unknown): string | null {
  if (!(e instanceof ShareHtmlError)) return null;
  return e.code === 'empty' ? '빈 파일은 공유용 HTML로 만들 수 없습니다.' : '200 MB보다 큰 파일은 공유용 HTML로 만들 수 없습니다.';
}
