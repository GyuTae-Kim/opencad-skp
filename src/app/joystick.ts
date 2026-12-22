/**
 * 휴대폰 걷기용 화면 조이스틱(코어 setWalkInput): 원판 위에서 손잡이를 끌면 위·아래 = 앞·뒤, 왼쪽·오른쪽 = 옆으로 걷는다.
 * 떼거나 취소되면 멈춘다. 둘러보기(한 손가락 끌기)와 두 손가락 몸짓은 3D 보기가 그대로 받는다(조이스틱 밖).
 */
import { h } from './dom';

/** 가운데 둘레 이 비율 안은 멈춤(손가락 떨림) */
export const STICK_DEADZONE = 0.12;

/** 원판 지름(px — styles.css .walk-stick) */
const STICK_PX = 112;

/**
 * 손잡이 자리(가운데에서 dx·dy 화소, 아래가 +) → 걷기 입력(−1~1). 반지름 밖은 원 위로 자르고, 데드존 안은 0,
 * 데드존 밖은 0부터 다시 늘려 살짝 밀어도 천천히 움직이게
 */
export function stickInput(dx: number, dy: number, radius: number): { forward: number; right: number } {
  const r = Math.max(1, radius);
  let x = dx / r;
  let y = dy / r;
  const l = Math.hypot(x, y);
  if (!(l > STICK_DEADZONE) || !Number.isFinite(l)) return { forward: 0, right: 0 };
  const k = Math.min(1, (l - STICK_DEADZONE) / (1 - STICK_DEADZONE)) / l;
  x *= k;
  y *= k;
  return { forward: -y || 0, right: x || 0 };
}

export class WalkStick {
  readonly el: HTMLElement;
  private readonly knob: HTMLElement;
  private active: number | null = null;
  /** 걷는 중(손가락 기기) — 자리가 모자라 숨은 동안에도 참(place) */
  private on = false;

  /**
   * onHidden(295차): 탭이 숨을 때(아래 숨김 듣기 — 앱이 미룬 저장을 곧바로 쓴다, 새 듣개 없이).
   * onShown(375차): 다시 보일 때(같은 듣기 — 앱이 처음 화면 최근 문서 줄의 시각 글을 다시 그린다)
   */
  constructor(
    private readonly onInput: (i: { forward: number; right: number }) => void,
    private readonly onHidden?: () => void,
    private readonly onShown?: () => void,
  ) {
    this.knob = h('div', { class: 'stick-knob' });
    this.el = h('div', { class: 'walk-stick', role: 'application', 'aria-label': '걷기 조이스틱: 위로 끌면 앞으로, 옆으로 끌면 옆으로 걷습니다', hidden: true }, this.knob);
    const move = (e: PointerEvent): void => {
      const r = this.el.getBoundingClientRect();
      const radius = r.width / 2;
      let dx = e.clientX - (r.left + radius);
      let dy = e.clientY - (r.top + radius);
      const l = Math.hypot(dx, dy);
      if (l > radius) {
        dx *= radius / l;
        dy *= radius / l;
      }
      this.knob.style.transform = `translate(${dx.toFixed(1)}px, ${dy.toFixed(1)}px)`;
      this.onInput(stickInput(dx, dy, radius));
    };
    this.el.addEventListener('pointerdown', (e) => {
      if (this.active !== null) return;
      // 300차: 주 버튼(손가락·펜 끝·마우스 왼쪽)으로만 잡는다 — 전에는 마우스 오른쪽·가운데 버튼·펜 옆 버튼 누름도 걷기를 시작하고,
      // 그 누름의 브라우저 메뉴가 떼기(pointerup)를 가져가면 손을 뗀 뒤에도 계속 걸었다
      if (e.button !== 0) return;
      e.preventDefault();
      e.stopPropagation();
      this.active = e.pointerId;
      try {
        this.el.setPointerCapture(e.pointerId);
      } catch {
        /* 붙잡지 못해도 움직임은 받는다 */
      }
      this.el.classList.add('on');
      move(e);
    });
    this.el.addEventListener('pointermove', (e) => {
      if (e.pointerId !== this.active) return;
      // 300차: 마우스 주 버튼을 뗐는데 떼기가 오지 않았으면(Mac Ctrl+누르기 — 브라우저 메뉴가 떼기를 가져감) 뗀 것으로(전에는 버튼 없이 지나가도 걸었다)
      if (e.pointerType === 'mouse' && !(e.buttons & 1)) return this.release();
      move(e);
    });
    const end = (e: PointerEvent): void => {
      if (e.pointerId !== this.active) return;
      this.release();
    };
    this.el.addEventListener('pointerup', end);
    this.el.addEventListener('pointercancel', end);
    this.el.addEventListener('lostpointercapture', end);
    // 286차: 탭이 숨으면(다른 탭·앱, 화면 꺼짐) 뗀 것으로 본다 — 숨을 때 pointerup·pointercancel이 오지 않으면 돌아온 뒤에도 계속 걷고
    // 손잡이가 앞 누름에 묶여 새 누름을 받지 않았다(걷기 키는 코어가 숨김에 뗀다)
    // 295차: 숨을 때 앱의 미룬 저장도(규격은 탭을 닫거나 떠날 때 pagehide 앞에 visibilitychange hidden을 보낸다 — 닫힌 탭에서는 시계가 더 돌지 않는다)
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'hidden' && this.active !== null) this.release();
      if (document.visibilityState === 'hidden') this.onHidden?.();
      else if (document.visibilityState === 'visible') this.onShown?.();
    });
  }

  /** 손잡이를 가운데로 돌리고 멈춘다 */
  release(): void {
    this.active = null;
    this.el.classList.remove('on');
    this.knob.style.transform = '';
    this.onInput({ forward: 0, right: 0 });
  }

  /** 296차: 잡은 조이스틱을 뗀 것으로(휴대폰을 돌릴 때 — 앱 창 resize). 잡지 않았으면 아무 일 없음 */
  stop(): void {
    if (this.active !== null) this.release();
  }

  setVisible(on: boolean): void {
    if (!on && this.active !== null) this.release();
    this.on = on;
    this.el.hidden = !on;
  }

  /**
   * 카메라 띠 위에 둔다(띠 높이는 화면 폭·글 줄 수에 따라 다르다 — 글을 바꾼 뒤에 잰다). 544차: 장면 탭 아래로 자리가 모자라면
   * 넓고 낮은 화면(휴대폰 가로)은 띠를 오른쪽으로 비켜 그 왼쪽에(beside), 좁은 화면(시트를 올림)은 띠의 안내 글을 접고(tight) 남은 높이만큼 줄인다.
   * 그래도 64px이 안 되면 숨긴다(시트를 내리면 다시 보임). 545차: 글을 접은 띠도 장면 탭까지 올라오면(시트를 끝까지 올려 3D 보기가 80~110px) 같이 숨긴다(away).
   * 전에는 휴대폰 가로와 360×640의 시트에서 조이스틱이 장면 탭을 덮어 탭을 누를 수 없었다
   */
  place(bar: HTMLElement, tabs: HTMLElement): void {
    bar.classList.remove('beside', 'tight', 'away');
    const stage = this.el.parentElement;
    if (!this.on || !stage) return;
    const above = (): number => (bar.hidden ? 0 : bar.offsetHeight) + 22;
    const room = stage.clientHeight - (tabs.hidden ? 0 : tabs.offsetTop + tabs.offsetHeight) - 8;
    let bottom = above();
    let size = STICK_PX;
    if (stage.clientHeight) {
      if (!bar.hidden && room - bottom < size) {
        const beside = stage.clientWidth >= 500;
        bar.classList.add(beside ? 'beside' : 'tight');
        bottom = beside ? 10 : above();
      }
      size = Math.min(size, room - bottom);
      // 띠의 아래 여백 10px·장면 탭과의 틈 0까지 — room·above의 여유(8·22px)를 뺀다
      bar.classList.toggle('away', !bar.hidden && room < above() - 20);
    }
    if (size < 64 && this.active !== null) this.release();
    this.el.hidden = size < 64;
    Object.assign(this.el.style, { bottom: `${bottom}px`, width: `${size}px`, height: `${size}px` });
  }
}
