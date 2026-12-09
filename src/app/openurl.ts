/**
 * 파일 주소로 열기(유입 ④-1 — 공용 규칙 opencad-site-kit/open-url): 다른 사이트 파일을 받기 전 확인 창과 처음 화면 「주소로 열기」 창.
 * 두 창은 바로 가기 안내(shortcuts.ts)와 같은 모달 꼴이다 — 어두운 바탕 위 상자(role=dialog·aria-modal=true), 열린 동안 parent의 다른 칸은 inert,
 * Esc·뒤로 버튼(closeWatch)·「취소」로 닫고(바깥 누르기로는 닫지 않음 — 아래 modal), 닫으면 연 곳에 초점을 돌려준다.
 * 앱 창 키(app.ts onKey)는 창이 열린 동안 상자 밖 키를 뒤로 보내지 않는다(바로 가기 안내와 같은 규칙).
 */
import { resolveOpenUrl, type OpenUrlTarget } from 'opencad-site-kit/open-url';
import { h } from './dom';
import { fileText, mix, type Mixed } from './filetext';
import { mixNodes } from './i18n';
import { closeWatch } from './kbd';
import { openRefusal } from './launch';

/**
 * 모달 상자 한 벌: 제목과 본문 칸(main — 굴리는 글 칸 .ou-body와 단추 줄 .ou-actions를 담은 div·form). first에 첫 초점.
 * 돌려준 close(ok)는 한 번만 done(ok)을 부른다(닫은 뒤 부르면 아무 일 없음)
 */
function modal(parent: HTMLElement, title: string, main: HTMLElement, first: HTMLElement, done: (ok: boolean) => void): (ok: boolean) => void {
  const opener = document.activeElement as HTMLElement | null;
  const box = h('div', { class: 'sc-box ou-box', role: 'dialog', 'aria-modal': 'true', 'aria-labelledby': 'ou-title' }, h('div', { class: 'sc-head' }, h('h2', { id: 'ou-title' }, title)), main);
  const backdrop = h('div', { class: 'sc-backdrop' }, box);
  // 열린 동안 parent의 다른 칸(앱 화면·공용 띠)은 inert(바로 가기 안내 165차 꼴). 이미 inert인 칸은 건드리지 않는다
  const back = [...parent.children].filter((el) => !el.hasAttribute('inert'));
  for (const el of back) el.setAttribute('inert', '');
  let closed = false;
  const close = (ok: boolean): void => {
    if (closed) return;
    closed = true;
    unwatch();
    backdrop.remove();
    // 연 곳에 초점을 돌려주기 전에 푼다(inert 안은 초점을 받지 않는다). 돌려주는 초점은 스크롤 없이(357차 꼴)
    for (const el of back) el.removeAttribute('inert');
    if (opener && opener.isConnected && typeof opener.focus === 'function') opener.focus({ preventScroll: true });
    done(ok);
  };
  // 뒤로 버튼·뒤로 몸짓은 Esc와 같은 「취소」(290차 꼴). 바깥(어두운 바탕) 누르기로는 닫지 않는다 — 바로 가기 안내(읽기만)와 달리
  // 넣던 주소·받을 링크(취소하면 주소의 ?open을 지운다)를 잘못 누른 한 번에 잃지 않게(248차 — 바깥 누름 닫기는 값을 버리지 않는다)
  const unwatch = closeWatch(() => close(false));
  box.addEventListener('keydown', (e) => {
    if (e.key !== 'Escape') return;
    e.preventDefault();
    e.stopPropagation();
    close(false);
  });
  parent.append(backdrop);
  first.focus();
  return close;
}

/** 다른 사이트 받기 실패(TypeError — 그 사이트의 CORS 막힘과 연결 끊김을 가를 수 없다)의 알림 글: 두 까닭과 내려받아 직접 열 길 */
export const remoteFailText = (url: string): Mixed =>
  mix`${fileText(new URL(url).host)}에서 파일을 받지 못했습니다. 그 사이트가 다른 사이트의 파일 읽기를 막았거나 인터넷 연결이 끊겼습니다. 파일을 내려받아 직접 여십시오.`;

/**
 * 다른 사이트의 파일을 받기 전 확인 창(시작 주소 ?open=이 다른 사이트의 https 파일일 때 — 사용자가 고르지 않은 받기는 하지 않는다).
 * 사이트 이름(host — 국제화 도메인은 xn-- 꼴 그대로라 닮은 글자로 속이지 못한다)과 받을 주소 전체(고정폭, 길면 줄 바꿈)를 보인다.
 * 닫히면 done(「열기」면 true, 「취소」·Esc·뒤로면 false). 첫 초점은 「취소」(고르지 않고 Enter를 쳐도 받지 않는다). 돌려준 함수는 「취소」(앱 창 키의 상자 밖 Esc)
 */
export function confirmRemoteOpen(parent: HTMLElement, host: string, url: string, done: (ok: boolean) => void): () => void {
  const open = h('button', { class: 'btn primary' }, '열기');
  const cancel = h('button', { class: 'btn' }, '취소');
  // 본문은 사이트 이름을 끼운 앱 글(이름 자리는 번역하지 않는다 — 번역층이 건너뛰고 지금 언어로 옮겨 넣는다. 열린 동안 언어 메뉴는 inert라 바뀌지 않는다)
  const text: Mixed = mix`${fileText(host)}에서 파일을 받아 이 브라우저에서 엽니다. 파일은 OpenCAD 서버를 거치지 않지만, 그 사이트에는 이 기기의 인터넷 주소(IP)가 전해집니다.`;
  const main = h(
    'div',
    { class: 'ou-main' },
    h('div', { class: 'ou-body' }, h('p', { 'data-i18n-skip': '' }, ...mixNodes(text)), h('p', { class: 'ou-url', translate: 'no' }, url)),
    h('div', { class: 'ou-actions' }, open, cancel),
  );
  const close = modal(parent, '다른 사이트의 파일 열기', main, cancel, done);
  open.addEventListener('click', () => close(true));
  cancel.addEventListener('click', () => close(false));
  return () => close(false);
}

/**
 * 처음 화면 「주소로 열기」 창: 파일 주소(type=url)를 넣고 「열기」(칸에서 Enter도 — form 넣기). 받는 규칙은 시작 주소 ?open=과 같고(resolveOpenUrl — 상대 주소는 base 기준),
 * 받지 않는 주소면 같은 까닭 글을 칸 아래에 보이고 창을 둔다(aria-invalid·aria-describedby). 닫히면 done(받을 주소, 「취소」·Esc·뒤로면 null) —
 * 사용자가 직접 넣은 주소라 다른 사이트도 확인 창은 없다. 돌려준 함수는 「취소」(앱 창 키의 상자 밖 Esc)
 */
export function askOpenAddress(parent: HTMLElement, base: string, done: (target: OpenUrlTarget | null) => void): () => void {
  let picked: OpenUrlTarget | null = null;
  const input = h('input', {
    class: 'ou-input',
    type: 'url',
    // 사용자 자신에 관한 칸이 아니다(337차 꼴 — 자동 완성 목록이 칸을 덮지 않게), 주소라 자동 대문자·자동 고침·맞춤법 밑줄 끔
    autocomplete: 'off',
    autocapitalize: 'off',
    autocorrect: 'off',
    spellcheck: 'false',
    enterkeyhint: 'go',
    'aria-describedby': 'ou-hint',
  });
  const error = h('p', { class: 'ou-error', id: 'ou-error', role: 'alert', 'data-i18n-skip': '', hidden: true });
  const go = h('button', { class: 'btn primary', type: 'submit' }, '열기');
  const cancel = h('button', { class: 'btn' }, '취소');
  // 칸은 type=url이지만 같은 사이트 상대 주소도 받으므로 브라우저 꼴 검사는 끈다(novalidate — 까닭 글은 아래 fail)
  const form = h(
    'form',
    { class: 'ou-main', novalidate: true },
    h('div', { class: 'ou-body' }, h('label', { class: 'ou-label' }, h('span', {}, '파일 주소'), input), h('p', { class: 'ou-hint', id: 'ou-hint' }, 'GitHub 파일 주소도 됩니다'), error),
    h('div', { class: 'ou-actions' }, go, cancel),
  );
  const close = modal(parent, '주소로 열기', form, input, (ok) => done(ok ? picked : null));
  const fail = (why: Mixed): void => {
    error.replaceChildren(...mixNodes(why));
    error.hidden = false;
    input.setAttribute('aria-invalid', 'true');
    input.setAttribute('aria-describedby', 'ou-hint ou-error');
    input.focus();
  };
  form.addEventListener('submit', (e) => {
    e.preventDefault();
    const t = resolveOpenUrl(input.value, base);
    if (!t.ok) return fail(t.reason === 'empty' ? ['열 파일 주소를 넣으세요.'] : openRefusal(t.reason, input.value.trim()));
    picked = t;
    close(true);
  });
  // 고친 글을 치면 앞 까닭 글은 거둔다(맞는 값을 잘못된 값으로 읽지 않게 — 245차 측정값 칸 꼴)
  input.addEventListener('input', () => {
    if (error.hidden) return;
    error.hidden = true;
    error.replaceChildren();
    input.removeAttribute('aria-invalid');
    input.setAttribute('aria-describedby', 'ou-hint');
  });
  cancel.addEventListener('click', () => close(false));
  return () => close(false);
}
