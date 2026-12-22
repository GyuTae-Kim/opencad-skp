/**
 * 공유용 HTML로 저장(유입 ④-2 — 공용 모듈 opencad-site-kit/share-html): 연 원본 SKP 파일 바이트를 그대로 품은 HTML 한 파일을 내려받는다.
 * 받는 사람은 그 HTML을 아무 브라우저에서 열면 OpenCAD SKP 뷰어로 모형을 본다(설치 없음 — 보기 화면은 인터넷에서 앱을 불러온다).
 * 이 조각은 공용 요소 원문(약 30 KB)을 품어 첫 화면 JS에 넣지 않고 누를 때 받는다(app.ts saveShareHtml).
 */
import { SHARE_HTML_MAX_BYTES, ShareHtmlError, shareHtml, shareHtmlName, type ShareLanguage } from 'opencad-site-kit/share-html';
import { downloadBlob } from './exporter';
import { baseName, isSkpName } from './format';

/** 공유 파일 머리 줄·앱 화면 언어로 쓸 수 있는 언어(그 밖은 한국어 — 공용 모듈 기본) */
const LANGS: readonly string[] = ['ko', 'en', 'ja', 'zh-CN', 'de'];

/**
 * 523차: 공유용 HTML에 품는 원본 이름 — 받는 쪽은 이 이름으로 넣은 앱(main.ts acceptEmbeddedFiles: .skp만 받고 경로 글자 든 이름은 거름)에 넘긴다.
 * 전에는 문서 이름 그대로라 .skp로 끝나지 않는 문서(주소 끝 이름 「download」·휴대폰에서 거르지 않고 고른 파일·SketchUp 백업 .skb)의 공유 파일은 받는 쪽이
 * 「unsupported」, 주소 끝 경로 글자(%2F — 304차 문서 이름 a/b.skp)는 「bad-request」로 열지 못했다(다른 열기 길은 모두 엶).
 * 마지막 마디·앞뒤 빈칸 없이(받는 쪽이 다듬는 꼴), .skb는 .skp로(SketchUp 백업은 확장자를 .skp로 바꿔 연다), 그 밖은 .skp를 붙인다. 이름이 비면 model.skp
 */
export function shareName(name: string): string {
  const base = baseName(name).trim();
  const stem = base.replace(/\.sk[pb]$/i, '').trim();
  return !stem ? 'model.skp' : isSkpName(base) ? base : `${stem}.skp`;
}

/**
 * 원본 파일을 공유용 HTML(이름 = 품은 이름 + .html — shareName)로 내려받는다. 언어는 지금 화면 언어(번역층이 둔 html lang).
 * 200 MiB보다 큰 파일은 공용 모듈이 한도 넘음으로 거절한다(559차부터 앱은 크기와 상관없이 원본을 쥔다. source가 없으면 크기로 가른다). 던지는 것은 ShareHtmlError(빈 파일·한도 넘음)와 읽기·만들기 오류
 */
export async function saveShareHtml(name: string, source: Blob | undefined, size: number): Promise<void> {
  if (!source) throw new ShareHtmlError(size > SHARE_HTML_MAX_BYTES ? 'too-large' : 'empty');
  const lang = document.documentElement.lang;
  const file = shareName(name);
  const blob = await shareHtml({ app: 'skp', name: file, data: source, lang: (LANGS.includes(lang) ? lang : 'ko') as ShareLanguage });
  downloadBlob(blob, shareHtmlName(file));
}

/** 알림 글: 빈 파일·한도 넘음은 그 까닭(사전 원문), 그 밖은 null — 앱의 저장 실패 글(errorParts) */
export function shareFailText(e: unknown): string | null {
  if (!(e instanceof ShareHtmlError)) return null;
  return e.code === 'empty' ? '빈 파일은 공유용 HTML로 만들 수 없습니다.' : '200 MB보다 큰 파일은 공유용 HTML로 만들 수 없습니다.';
}
