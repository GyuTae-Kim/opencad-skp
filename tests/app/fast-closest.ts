// 시험 도우미(시험 파일이 아니다): jsdom closest를 그 시험 파일 동안만 DOM 규칙 그대로의 matches 오르기로 바꿔 둔다(시간만 — 결과는 같다)
/**
 * 275·276차(CI 시간 — 단언 그대로): jsdom의 closest(nwsapi 2.2 `_closest`)는 부를 때마다 선택자 글을 처음부터 다시 푼다(`parse` — 같은 nwsapi의 matches는 컴파일한 선택자를 다시 쓴다).
 * 번역층(src/app/i18n.ts update)이 글 마디·요소마다 긴 SKIP 목록으로, 다른 언어 화면 시험의 한글 자리 훑기(uilang214.cases.ts hangulSpots)가 요소마다 파일 글 칸 목록으로 closest를 불러,
 * 그 다시 풀기가 시험 파일 CPU 시간의 절반 가까이였다(275차 uilang238 표본 — nwsapi parse 46%, 276차 uilang214·214b 표본 — jsdom closest 77·74%, 그 안 parse 45·42%).
 * 브라우저의 closest는 원생 코드라 jsdom 몫이므로, DOM 규칙의 closest(자기부터 조상으로 올라가며 처음 맞는 요소)를 matches로 그대로 짜 둔다 — 조상마다 같은 nwsapi match를 쓰므로 결과가 같고 선택자 풀이만 한 번.
 * :scope가 든 선택자는 원래 것으로(nwsapi `_closest`는 :scope를 부른 요소로 바꿔 읽는다 — 조상에서 matches로 견주면 뜻이 달라진다)
 */
import { afterAll, beforeAll } from 'vitest';

/** 부른 시험 파일의 beforeAll에서 Element.prototype.closest를 바꾸고 afterAll에서 되돌린다(시험 파일 맨 위·describe 밖에서 한 번 부른다) */
export function fastClosest(): void {
  let native: typeof Element.prototype.closest | undefined;
  beforeAll(() => {
    const orig = (native = Element.prototype.closest);
    Element.prototype.closest = function (this: Element, selectors: string): Element | null {
      if (String(selectors).includes(':scope')) return orig.call(this, selectors) as Element | null;
      for (let el: Element | null = this; el; el = el.parentElement) if (el.matches(selectors)) return el;
      return null;
    } as typeof orig;
  });
  afterAll(() => {
    if (native) Element.prototype.closest = native;
  });
}
