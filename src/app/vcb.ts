/**
 * 측정값 칸(VCB — SketchUp 오른쪽 아래 "측정값" 상자): 줄자에서 지금 길이, 각도기에서 지금 각도를 보이고, 값을 쳐서 Enter로 넣는다.
 *
 * 이 뷰어는 모형을 고치지 않으므로, SketchUp 줄자·각도기에서 값을 쳐 안내(안내점·안내선)를 두는 쓰임만 옮겼다(measure.ts applyLength·applyAngle):
 *   - 줄자: 시작점을 찍고 커서를 잴 방향(끝점·모서리·축 고정)으로 둔 채 숫자를 치면 이 칸에 들어가고, Enter로 시작점에서 그 길이에 안내점을 찍는다.
 *     시작점이 모서리 위(끝점·중간점이 아닌 곳)면 안내점 대신 그 모서리와 나란한 안내선을 커서 쪽으로 그 거리만큼 띄워 둔다.
 *   - 각도기: 중심과 기준 방향을 찍고 커서를 돌릴 쪽에 둔 채 각도(도, 경사 1:6)를 치면 중심을 지나 기준 방향에서 그만큼 돈 안내선을 둔다.
 *   - 다 잰 뒤 값을 치면 그 결과의 방향으로 넣는다(커서가 없는 손가락 기기는 이쪽 — 반대쪽은 앞의 −로만 친다).
 *   안내는 보기 전용 표시(모형에 넣지 않음)이고 안내점은 끝점처럼, 안내선은 모서리처럼 붙으므로, "이 벽 모서리에서 900 mm 떨어진 곳"에서 다시 잴 수 있다.
 *   안내 수와 모두 지우기(✕), 고른 안내가 있으면 그 하나를 지우는 단추(휴지통 — 키보드는 Delete)도 이 칸에 둔다.
 * 길이는 모형 단위로 읽는다(units.ts parseLength — 단위를 붙여도 되고, 쉼표는 화면 언어를 따른다). 각도는 parseAngle(도·경사 1:6).
 * 자판은 inputmode를 두지 않아 글 자판이다: 앞의 −(반대쪽)·경사의 :·단위 글자·' " / 를 받는데, 소수 자판(inputmode decimal)은 −를 약속하지 않고 :가 없다.
 * 휴대폰 자판이 화면을 확대하지 않게 손가락 기기의 글 크기는 16px(CSS).
 * 칸 안의 Esc는 입력만 그만두고(측정 점은 그대로), Enter·Esc 뒤에는 부른 쪽이 정한 곳으로 초점을 돌려준다.
 */
import { h, icon } from './dom';
import { sayLive } from './flash';
import { leaveDisabled } from './kbd';
import { composing } from './keys';
import { DEFAULT_UNITS, parseAngle, parseLength, usesDecimalComma, type UnitsDisplay } from './units';

/** 칸이 받는 값: 줄자 길이 · 각도기 각도 */
export type VcbKind = 'length' | 'angle';

/**
 * 칸 종류별 글. bad(못 읽은 값)는 받는 꼴의 예시를 든다(245차 — WCAG 3.3.3: 전에는 「길이를 읽지 못했습니다」뿐이라 무엇을 치면 되는지 몰랐다).
 * 예시는 parseLength·parseAngle이 읽는 꼴이고, 사전 값도 그 언어 화면에서 칸이 읽는 꼴(독일어는 소수 쉼표 — usesDecimalComma)
 */
const KIND_TEXT: Readonly<Record<VcbKind, { label: string; title: string; go: string; empty: string; bad: string }>> = {
  length: { label: '길이', title: '길이를 치고 Enter: 시작점에서 그 길이에 안내점을 찍습니다', go: '길이 넣기', empty: '길이를 치세요', bad: '길이를 읽지 못했습니다 — 수로 치세요(예: 1200 · 1.2 m · 5\'6")' },
  angle: { label: '각도', title: '각도(도, 경사 1:6)를 치고 Enter: 중심을 지나 그 각도로 돈 안내선을 둡니다', go: '각도 넣기', empty: '각도를 치세요', bad: '각도를 읽지 못했습니다 — 도나 경사로 치세요(예: 30 · 22.5° · 1:6)' },
};

export interface VcbOptions {
  /** 친 값(길이는 mm, 각도는 도 — 음수면 반대쪽) → 못 넣었으면 알릴 글, 넣었으면 null */
  onSubmit: (value: number, kind: VcbKind) => string | null;
  /** 안내점 지우기 단추 */
  onClearGuides: () => void;
  /** 고른 안내 하나 지우기 단추(고른 안내가 있을 때만 보인다) */
  onDeleteGuide?: () => void;
  /** 입력을 마친 뒤(Enter로 넣음·Esc) 초점을 둘 곳 — 없으면 칸에서 초점만 뺀다 */
  returnFocus?: () => void;
  /** 3D 보기(초점을 쥔 안내 수 ✕·휴지통이 숨을 때 옮길 곳 — 150차) */
  view?: () => HTMLElement | null | undefined;
}

/** 측정값 칸에 넣기 시작하는 키(수정 키 없이): 숫자·소수점·쉼표·빼기 */
export function vcbStartKey(e: Pick<KeyboardEvent, 'key' | 'ctrlKey' | 'metaKey' | 'altKey'>): boolean {
  if (e.ctrlKey || e.metaKey || e.altKey) return false;
  return /^[0-9.,-]$/.test(e.key);
}

let vcbSeq = 0;

export class Vcb {
  readonly el: HTMLFormElement;
  readonly input: HTMLInputElement;
  private readonly msg: HTMLElement;
  private readonly clearBtn: HTMLButtonElement;
  private readonly delBtn: HTMLButtonElement;
  private readonly guideCount: HTMLElement;
  private readonly label: HTMLLabelElement;
  private readonly goBtn: HTMLButtonElement;
  private units: UnitsDisplay = DEFAULT_UNITS;
  private kindValue: VcbKind = 'length';
  private live = '';
  private editingValue = false;
  /**
   * 403차(DWG 504차 꼴): 칸을 누를 때 보이던 지금 값 글(친 것이 아님). 칸에 초점이 있는 동안 지금 값이 바뀌면(커서가 3D 보기로 돌아감 — 입력 중이라 칸 글은
   * 덮지 않는다) 칸에 남은 옛 반올림 글(「~ 3728 mm」)이 지금 값 글과 달라져, 전에는 손대지 않은 채 Enter하면 그 글을 친 값으로 넣었다(3727.6 → 3728)
   */
  private shownAtFocus = '';

  constructor(private readonly opts: VcbOptions) {
    const id = `vcb-${++vcbSeq}`;
    this.input = h('input', {
      id,
      class: 'vcb-input',
      type: 'text',
      enterkeyhint: 'done',
      autocomplete: 'off',
      autocapitalize: 'off',
      // 337차(입력 칸 꼴 감사 — NC 323차 꼴): iOS 자동 고침이 친 단위 글자(mm·ft 등)를 낱말로 바꾸지 않게 — spellcheck=false는 밑줄만 끈다
      autocorrect: 'off',
      spellcheck: 'false',
      'aria-describedby': `${id}-msg`,
      title: KIND_TEXT.length.title,
    });
    this.msg = h('span', { id: `${id}-msg`, class: 'vcb-msg', role: 'status', 'aria-live': 'polite', hidden: true });
    const go = h('button', { class: 'vcb-btn', type: 'submit', title: KIND_TEXT.length.go, 'aria-label': KIND_TEXT.length.go, html: icon('enter', 16) });
    this.goBtn = go;
    this.label = h('label', { class: 'vcb-label', for: id }, KIND_TEXT.length.label);
    // 안내점 지우기: 수를 함께 보인다. 324차(WCAG 3.2.4): 아이콘은 같은 일(보기 설정 메뉴 「이 파일의 안내 모두 지우기」)·고른 안내 지우기와 같은 휴지통 —
    // 전에는 ✕라 같은 측정 띠 안 측정 끝내기 ✕와 같은 그림이 다른 일을 했다(보이는 글·이름·풀이는 그대로)
    this.guideCount = h('span', { class: 'vcb-gn' });
    this.clearBtn = h('button', { class: 'vcb-btn vcb-clear', hidden: true }, this.guideCount);
    this.clearBtn.insertAdjacentHTML('beforeend', icon('trash', 12));
    this.clearBtn.addEventListener('click', () => {
      this.opts.onClearGuides();
      this.setGuides(0);
    });
    // 고른 안내 하나 지우기(휴대폰은 Delete가 없어 이 단추로 — 고른 안내가 있을 때만)
    this.delBtn = h('button', { class: 'vcb-btn vcb-del', hidden: true, html: icon('trash', 16) });
    this.delBtn.addEventListener('click', () => {
      this.opts.onDeleteGuide?.();
      this.setSelected(null);
    });
    this.el = h(
      'form',
      { class: 'vcb', role: 'group', 'aria-label': '측정값', hidden: true, novalidate: true },
      this.label,
      this.input,
      go,
      this.delBtn,
      this.clearBtn,
      this.msg,
    );
    this.el.addEventListener('submit', (e) => {
      e.preventDefault();
      this.submit();
    });
    this.input.addEventListener('focus', () => {
      if (this.editingValue) return;
      this.editingValue = true;
      this.shownAtFocus = this.input.value;
      // 지금 값이 들어 있으면 통째로 골라 두어, 치면 바뀐다(SketchUp 측정값 칸처럼)
      this.input.select();
    });
    this.input.addEventListener('input', () => this.setMessage(null));
    this.input.addEventListener('blur', () => {
      // 아무것도 바꾸지 않고 나가면 다시 지금 값을 보이고 그 알림(친 것이 없음 등)도 거둔다(245차 — 전에는 칸이 맞는 지금 값으로 돌아간 뒤에도 말풍선·aria-invalid가 남아
      // 화면 읽기가 지금 값을 잘못된 값으로 읽었다, WCAG 3.3.1). 친 글이 남은 채 나가면 그 글이 칸에 보이는 동안 알림도 남는다
      // 403차: 누를 때 보이던 글 그대로(지금 값이 그 사이 바뀜)도 친 것이 없음 — 새 지금 값으로 돌아간다
      if (this.input.value !== this.live && this.input.value !== this.shownAtFocus && this.input.value.trim()) return;
      this.stopEditing();
      this.setMessage(null);
    });
    this.input.addEventListener('keydown', (e) => {
      // 265차: 입력기 조합 중 Esc(조합 끝내기·취소)는 입력기 몫 — 전에는 입력을 그만둬 친 글을 지금 값으로 덮었다
      if (e.key !== 'Escape' || composing(e)) return;
      // 측정 점은 그대로 두고 입력만 그만둔다(창의 Esc 차례로 가지 않게)
      e.preventDefault();
      e.stopPropagation();
      this.cancel();
    });
  }

  /** 입력 중인지(친 글이 있어 지금 값으로 덮지 않는다) */
  get editing(): boolean {
    return this.editingValue;
  }

  get shown(): boolean {
    return !this.el.hidden;
  }

  show(on: boolean): void {
    if (this.el.hidden === !on) return;
    this.el.hidden = !on;
    if (!on) {
      this.stopEditing();
      this.setMessage(null);
    }
  }

  /**
   * 카메라 띠(bar)가 열린 동안 띠 위에 둔다(184차 — 넓은 화면은 칸이 3D 보기 오른쪽 아래, 띠는 아래 가운데라 같은 높이에서 겹쳐, 띠가 DOM 뒤면 칸에 친 값·초점이
   * 통째로 가려졌다 — WCAG 2.4.11. app.ts 조이스틱처럼 띠 높이를 재어 띠 위 6px). 칸이 숨었거나 측정 띠 안(띠를 쓰는 화면)이거나 띠가 닫히면 인라인 자리를 지워 styles.css 자리
   */
  liftAbove(bar: HTMLElement): void {
    const on = this.shown && !bar.hidden && !this.el.closest('.measure-bar');
    this.el.style.bottom = on ? `${bar.offsetHeight + 16}px` : '';
  }

  /** 받는 값(줄자 길이 · 각도기 각도) */
  get kind(): VcbKind {
    return this.kindValue;
  }

  /** 받는 값 바꾸기: 라벨·안내를 바꾸고, 입력 중이던 글은 버린다 */
  setKind(kind: VcbKind): void {
    if (kind === this.kindValue) return;
    this.kindValue = kind;
    const t = KIND_TEXT[kind];
    this.label.textContent = t.label;
    this.input.title = t.title;
    this.goBtn.title = t.go;
    this.goBtn.setAttribute('aria-label', t.go);
    this.live = '';
    this.stopEditing();
    this.setMessage(null);
  }

  /** 모형 단위(단위 없이 친 길이를 이 단위로 읽는다) */
  setUnits(u: UnitsDisplay): void {
    this.units = u;
  }

  /** 지금 값 글(입력 중이 아니면 칸에 보인다) */
  setLive(text: string): void {
    this.live = text;
    if (!this.editingValue) this.input.value = text;
  }

  /**
   * 안내점·안내선 수(있으면 지우기 버튼 — 한 가지만 있으면 그 이름, 둘 다 있으면 "안내 n"). 244차(WCAG 2.5.3): 이름은 보이는 글(따로 달지 않음 — 173차 꼴),
   * 무엇을 하는지는 풀이(title — 화면 읽기 설명). 전에는 풀이가 이름이라 영어·중국어·독일어에서 수 차례가 달라 보이는 글을 품지 않았고, 둘 다 있으면 다섯 언어 모두 「안내 n」을 품지 않았다
   */
  setGuides(points: number, lines = 0): void {
    const p = Math.max(0, points | 0);
    const l = Math.max(0, lines | 0);
    const n = p + l;
    this.clearBtn.hidden = !(n > 0);
    this.leave(this.clearBtn);
    this.guideCount.textContent = !n ? '' : !l ? `안내점 ${p}` : !p ? `안내선 ${l}` : `안내 ${n}`;
    this.clearBtn.title = !l ? `안내점 ${p}개 지우기` : !p ? `안내선 ${l}개 지우기` : `안내점 ${p}개와 안내선 ${l}개 지우기`;
  }

  /** 고른 안내(안내점·안내선, 없으면 null): 있으면 그 하나를 지우는 단추를 보인다 */
  setSelected(kind: 'point' | 'line' | null): void {
    this.delBtn.hidden = !kind;
    this.leave(this.delBtn);
    if (!kind) return;
    const t = kind === 'point' ? '고른 안내점 지우기' : '고른 안내선 지우기';
    this.delBtn.title = `${t} (Delete)`;
    this.delBtn.setAttribute('aria-label', t);
  }

  /**
   * 초점을 쥔 안내 수 ✕·휴지통이 숨으면(누르기·그 버튼에서 친 키 — 브라우저 focus fixup이 초점을 문서로 보낸다, 150차 — 148차 꼴): 칸이 측정 띠 안이면
   * 지운 안내를 되살리는 되돌리기(반대 동작 — 134차 되돌리기·다시 하기 꼴, 띠 안에서만 보임)로, 아니면 3D 보기로(returnFocus·136차 고른 것 카드 지우기와 같은 곳 —
   * 남는 넣기·안내 수 ✕는 반대 동작이 아님)
   */
  private leave(b: HTMLButtonElement): void {
    if (document.activeElement === b) leaveDisabled(b, this.el.closest('.measure-bar') ? this.el.querySelector<HTMLElement>('.vcb-undo') : null, this.opts.view?.());
  }

  /** 고른 안내 지우기 단추가 보이는지 */
  get selectedShown(): boolean {
    return !this.delBtn.hidden;
  }

  /** 키보드로 친 첫 글자부터 입력을 시작한다(칸에 초점) */
  begin(first = ''): void {
    if (this.el.hidden) return;
    this.editingValue = true;
    // 403차: 키보드로 새로 치기 시작 — 앞서 누를 때 보이던 글은 잊는다(칸 글이 친 첫 글자)
    this.shownAtFocus = '';
    this.setMessage(null);
    this.input.value = first;
    this.input.focus({ preventScroll: true });
    const n = this.input.value.length;
    try {
      this.input.setSelectionRange(n, n);
    } catch {
      /* 고르기를 못 하는 입력 칸 */
    }
  }

  /** 친 값 넣기(Enter·넣기 단추) */
  submit(): void {
    const text = this.input.value.trim();
    const t = KIND_TEXT[this.kindValue];
    // 보이던 지금 값을 그대로 넣으면(칸만 누르고 Enter) 친 것이 없다.
    // 222차: 넣기의 알림 셋은 사용자 동작의 답이라 고치지 않고 거듭 넣어 같은 알림이 나오면 다시 알린다(setMessage again)
    // 403차: 칸을 누를 때 보이던 글 그대로도(그 뒤 지금 값이 바뀌었어도) 친 것이 없다
    if (!text || text === this.live.trim() || text === this.shownAtFocus.trim()) {
      this.setMessage(t.empty, true);
      return;
    }
    // 쉼표는 화면 언어를 따른다(독일어는 소수 쉼표, 그 밖은 1,500 = 천오백)
    const comma = usesDecimalComma(document.documentElement.lang);
    const value = this.kindValue === 'angle' ? parseAngle(text, comma) : parseLength(text, this.units, comma);
    if (value === null) {
      this.setMessage(t.bad, true);
      return;
    }
    const err = this.opts.onSubmit(value, this.kindValue);
    if (err) {
      this.setMessage(err, true);
      return;
    }
    this.finish();
  }

  /** 입력 그만두기(Esc) */
  cancel(): void {
    this.finish();
  }

  /**
   * 넣음·Esc 뒤: 지금 값으로 돌아가며 알림을 거둔다(245차 — 넣지 못한 까닭(커서 방향·시작점) 뒤 고치지 않고 다시 넣어 들어가면 전에는 거두지 않아,
   * 칸이 지금 값으로 돌아간 뒤에도 말풍선·aria-invalid가 남았다 — WCAG 3.3.1)
   */
  private finish(): void {
    this.stopEditing();
    this.setMessage(null);
    if (this.opts.returnFocus) this.opts.returnFocus();
    else this.input.blur();
  }

  private stopEditing(): void {
    this.editingValue = false;
    this.input.value = this.live;
  }

  /**
   * 알림 글(null이면 거둔다). again(222차 — 사용자가 같은 값을 거듭 넣음): 같은 알림이면 한 프레임 비웠다 다시 넣는다(flash.ts sayLive — 칸이 스스로 거두는
   * 비움은 again 없이, 비운 프레임도 거둔다)
   */
  private setMessage(text: string | null, again = false): void {
    sayLive(this.msg, text ?? '', again);
    this.msg.hidden = !text;
    // 값이 있어야 한다: 빈 글("")은 ARIA에서 false라 화면 읽기에 잘못된 값으로 전해지지 않았다(161차 — 빨간 테두리는 [aria-invalid] 고르기라 그대로)
    if (text) this.input.setAttribute('aria-invalid', 'true');
    else this.input.removeAttribute('aria-invalid');
  }
}
