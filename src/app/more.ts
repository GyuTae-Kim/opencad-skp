/**
 * 「… n개 더 보기」 버튼(505차 속성 사전, 506차 정의 표·장면·경고 — 구성 나무와 같은 글·꼴, 새 원문 0). 탭 몸통 조각(infotab.ts)과 속성 사전 조각(attrview.ts)이 함께 쓴다.
 * 사용자 원칙(2026-11-02): 크기로 자르지 않는다 — 처음에는 몇 개만 그리고, 나머지는 이 버튼으로 끝까지.
 */
import { h } from './dom';
import { fmtCount } from './format';

/**
 * total 가운데 shown까지 그린 목록 뒤에 둘 버튼(다 그렸으면 null). 누르면 draw(from, to)가 step개를 이어 그리고 새로 보인 첫 칸을 돌려준다.
 * 키보드로 누르면 초점은 그 칸으로(352차 찾은 줄 꼴 — 버튼은 이은 줄 아래 화면 밖으로 밀린다). 글자 줄처럼 초점을 받지 않는 칸은 받게 해 둔다
 */
export function moreBtn(total: number, shown: number, step: number, draw: (from: number, to: number) => HTMLElement): HTMLElement | null {
  if (shown >= total) return null;
  let at = shown;
  const label = (): string => `… ${fmtCount(total - at)}개 더 보기`;
  const b = h('button', { class: 'mini-btn more-btn' }, label());
  b.addEventListener('click', () => {
    const had = document.activeElement === b;
    const from = at;
    at = Math.min(total, from + step);
    const first = draw(from, at);
    if (at < total) b.textContent = label();
    else b.remove();
    if (!had) return;
    if (!first.matches('button, summary')) first.tabIndex = -1;
    first.focus({ preventScroll: true });
  });
  return b;
}
