/**
 * 측정 띠 알림(복사했습니다, 안내 두기 켬 등): 잠깐 보이고 사라진다.
 * 종류(kind)를 붙여 띄운 알림은 그 종류로만 거둘 수 있다(다른 알림은 그대로 둔다 — 21차까지는 잠글 방향이 없다는 알림을
 * 잠금이 걸리면 거뒀다. 22차부터 그때는 측정 띠 위에 잠글 방향 고르기 줄을 연다).
 * 166차(WCAG 2.2.1 — 연장): 마우스·펜을 알림 위에 올린 동안은 사라지지 않고, 떠나면 그 시간을 처음부터 다시 잰다
 * (측정 띠 화면의 복사 결과는 다시 볼 곳이 없다).
 * 246차(같은 기준 — 키보드): 알림에는 초점을 받는 칸이 없어(읽기만) 키보드 사용자의 자리는 알림을 띄운 버튼이다 — 띄울 때 키보드 초점(:focus-visible)이 든 버튼에
 * 초점이 남은 동안은 때가 되어도 더 두고, 그 버튼에서 초점이 떠나면 처음 시간을 다시 잰다(키보드로 복사했다가 실패한 글이 그 버튼 위에서 1.6초 뒤 사라졌다).
 * 마우스·손가락으로 누른 버튼의 초점은 :focus-visible이 아니라 보통 화면은 그대로다
 */
export class FlashNote {
  private readonly el: HTMLElement;
  private timer: ReturnType<typeof setTimeout> | null = null;
  private kind: string | null = null;
  /** 보이는 시간(떠나면 다시 이만큼)과 포인터가 알림 위에 있는지(166차) */
  private ms = 0;
  private held = false;
  /** 246차: 띄울 때 키보드 초점이 든 버튼(없으면 null) */
  private anchor: Element | null = null;

  constructor(el: HTMLElement) {
    this.el = el;
    el.addEventListener('pointerenter', () => {
      this.held = true;
      this.stopTimer();
    });
    el.addEventListener('pointerleave', () => {
      this.held = false;
      if (!el.hidden) this.arm();
    });
    // 246차: 띄운 버튼에서 초점이 떠나면(어디로든) 처음 시간을 다시 — 올린 동안이면 포인터가 떠날 때 잰다
    el.ownerDocument.addEventListener('focusout', (e) => {
      if (e.target !== this.anchor) return;
      this.anchor = null;
      if (!el.hidden && !this.held) this.arm();
    });
    // 286차(WCAG 2.2.1·4.1.3): 탭이 숨은 동안은 시계를 멈추고(arm이 걸지 않음) 다시 보이면 처음 시간을 다시 잰다(알림 칸 하나에 듣기 하나).
    // 숨은 탭의 시계도 늦춰질 뿐 돌아, 숨기 직전·숨은 동안 뜬 알림(탭을 바꿔 거절된 「복사하지 못했습니다」 등)이 사용자가 돌아오기 전에 사라졌다
    el.ownerDocument.addEventListener('visibilitychange', () => {
      if (!el.hidden && !this.held) this.arm();
    });
  }

  /**
   * 글을 ms 동안 보인다(떠 있던 알림은 바꾼다 — 포인터가 위에 있으면 떠날 때까지).
   * 222차: 띄우는 길은 모두 사용자 동작(복사·안내 두기 버튼)이라, 떠 있거나 숨은 칸에 남은 같은 글이면 한 프레임 비웠다 다시 넣는다(sayLive — 거듭 복사도 다시 읽힘)
   */
  show(text: string, ms = 1600, kind: string | null = null): void {
    sayLive(this.el, text, true);
    this.el.hidden = false;
    this.kind = kind;
    this.ms = ms;
    this.anchor = keyFocus(this.el.ownerDocument);
    this.stopTimer();
    if (!this.held) this.arm();
  }

  private arm(): void {
    this.stopTimer();
    // 286차: 숨은 동안은 걸지 않는다(보이면 위 visibilitychange 듣기가 다시 건다 — 띄운 버튼에 초점이 남아 다시 거는 사슬도 숨은 동안 멈춤)
    if (this.el.ownerDocument.visibilityState === 'hidden') return;
    // 246차: 때가 되어도 띄운 버튼에 초점이 그대로면 그만큼 더 둔다(버튼이 지워져 떠남이 오지 않아도 다음 때에 거둔다)
    this.timer = setTimeout(() => (this.anchor && this.anchor === this.el.ownerDocument.activeElement ? this.arm() : this.hide()), this.ms);
  }

  /** 그 종류 알림이 떠 있으면 거둔다 */
  drop(kind: string): void {
    if (this.kind === kind && !this.el.hidden) this.hide();
  }

  private hide(): void {
    this.stopTimer();
    this.el.hidden = true;
    this.kind = null;
    // 올린 채 거둬도 숨은 칸에는 떠남이 오지 않을 수 있다 — 다음 알림은 다시 시간을 잰다
    this.held = false;
    this.anchor = null;
  }

  private stopTimer(): void {
    if (this.timer === null) return;
    clearTimeout(this.timer);
    this.timer = null;
  }
}

/** 246차: 지금 키보드 초점이 든 버튼 — 버튼 밖(3D 보기 등)·:focus-visible 아님(마우스·손가락으로 누름)·그 선택자를 모르는 브라우저는 null */
function keyFocus(doc: Document): Element | null {
  const a = doc.activeElement;
  if (a?.localName !== 'button') return null;
  try {
    return a.matches(':focus-visible') ? a : null;
  } catch {
    return null;
  }
}

/**
 * 측정 띠(그 안의 잠깐 알림)가 지금 보이는지(154차): 띠가 켜져 있고(hidden 아님 — 측정 중) 띠를 쓰는 화면(app.ts bandQuery —
 * styles.css .measure-bar와 같은 미디어 질의: 좁은 화면·손가락 기기)일 때만. 넓은 마우스 화면은 스타일시트가 띠를 늘 display: none으로 두어
 * 띠 잠깐 알림이 보이지도 읽히지도 않는다. matchMedia가 없으면(null) 보이지 않는 것으로 본다
 */
export const barShown = (bar: HTMLElement, band: MediaQueryList | null): boolean => !bar.hidden && !!band?.matches;

/**
 * 알림 상자에 복사 결과를 띄워도 되는지(154차): 비었거나 안내(info)거나 앞 복사 결과(own)일 때만. 알림 상자는 한 칸이라
 * 떠 있는 경고·오류(해석 경고·열기 오류 등 — 다시 열기 전에는 다시 볼 수 없는 글)를 덮어쓰면 잃으므로 두고, 그때 복사 결과는 띄우지 않는다.
 * 159차: 앱 showNotice가 모든 가벼운 글(복사 결과·2점 투시 거절·문맥 잃음·되찾는 중 안내)에 이 판정을 쓴다 — own은 「떠 있는 글이 가벼운 글」
 */
export const noticeFree = (box: HTMLElement, kind: string | undefined, own: boolean): boolean => !!box.hidden || own || kind === 'info';

/** 222차: 알림 칸마다 마지막으로 넣은 글(넣은 원문 — 번역층이 옮긴 칸도 이것으로 견준다)과 다시 넣을 프레임(0이면 없음) */
const lastSaid = new WeakMap<HTMLElement, { text: string; frame: number }>();

/**
 * 222차 다시 알리기(221차 측정 띠 꼴을 칸 하나로 묶음 — WCAG 4.1.3): 알림 칸(role=status·aria-live)에 글을 넣는다. aria-live는 같은 글로 바뀌면 다시 알리지 않으므로
 * again(사용자가 같은 동작을 거듭함 — 같은 자리 Enter·거듭 복사·같은 값 거듭 넣기)이고 앞서 넣은 글과 같으면 칸을 비웠다 다음 프레임에 다시 넣는다.
 * 앱이 스스로 넣는 글(again 없음 — 가라앉은 자리 글·언어 바꿈·거두기)은 같아도 그대로 둔다(알림이 늘어 시끄러워지지 않게).
 * 어느 쪽이든 앞서 비운 프레임은 거둔다(그 사이 넣은 글·비움을 덮지 않는다 — 한 프레임 안 거듭은 한 번). requestAnimationFrame이 없으면 그대로 넣는다.
 * 측정 띠·상태 줄의 221차 「잠글 방향이 없습니다」는 다시 그리는 조립 글의 한 조각이라 측정 도구 상태(noLockAgain)로 같은 규칙을 따른다
 */
export function sayLive(el: HTMLElement, text: string, again = false): void {
  // 291차: 숨은 칸에 넣으면(부른 쪽이 곧 보임 — 측정 띠 잠깐 알림·측정값 칸 알림) 칸이 트리에 든 뒤 다시 붙인다(sayShown)
  if (el.hidden && text) sayShown(el);
  const last = lastSaid.get(el);
  if (last?.frame) cancelAnimationFrame(last.frame);
  let frame = 0;
  if (again && text && last?.text === text && typeof requestAnimationFrame === 'function') {
    el.textContent = '';
    frame = requestAnimationFrame(() => {
      lastSaid.set(el, { text, frame: 0 });
      el.textContent = text;
    });
  } else el.textContent = text;
  lastSaid.set(el, { text, frame });
}

/**
 * 291차 (마)(WCAG 4.1.3): 글이 든 채 숨김에서 보이거나 떼었다 붙인 알림 칸(role=status·aria-live polite)은 칸과 글이 함께 접근성 트리에 들어
 * 화면 낭독기가 바뀜으로 읽지 않는다(칸 생김만 — alert만 뜰 때 읽힘). 칸이 트리에 든 뒤(0.1초) 든 마디를 그대로 떼었다 다시 붙여 바뀜으로 읽게 한다 —
 * 보이는 글은 그대로이고, 번역층은 마디마다 옮긴 기록이 있어 다시 옮기지 않는다(i18n.ts update). 그때 칸이 숨었으면 그대로
 */
export function sayShown(el: Element): void {
  setTimeout(() => {
    if (!el.closest('[hidden]')) el.replaceChildren(...el.childNodes);
  }, 100);
}
