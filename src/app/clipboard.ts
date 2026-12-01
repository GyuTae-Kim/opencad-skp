/**
 * 글 복사: 클립보드 API(보안 맥락), 안 되면 숨긴 글 칸을 골라 execCommand('copy')로. 됐으면 true.
 */
export async function copyText(text: string): Promise<boolean> {
  try {
    if (navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
    /* 권한이 없거나 보안 맥락이 아님 — 아래로 */
  }
  try {
    const ta = document.createElement('textarea');
    ta.value = text;
    ta.setAttribute('readonly', '');
    ta.style.cssText = 'position:fixed;left:-9999px;top:0;opacity:0;';
    // 284차: 글 칸 select()는 브라우저가 초점을 그 칸으로 옮긴다 — 지운 뒤 누른 버튼으로 되돌린다(전에는 초점이 문서 처음(body)으로 떨어져 다음 Tab이 처음부터였다, WCAG 2.4.3)
    const was = document.activeElement;
    document.body.append(ta);
    try {
      ta.select();
      return document.execCommand('copy');
    } finally {
      // 259차: execCommand가 없거나 던져도(폐기 예정 API — 없는 환경·막힌 문맥) 숨긴 글 칸을 지운다(남으면 보이지 않는 Tab 칸이 복사마다 쌓였다)
      ta.remove();
      if (was instanceof HTMLElement && document.activeElement !== was) was.focus({ preventScroll: true });
    }
  } catch {
    return false;
  }
}
