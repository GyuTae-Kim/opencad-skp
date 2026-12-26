/**
 * 누르는 동안 다시 그리지 않기(619차).
 *
 * 칸에 값을 치고 바로 곁의 단추를 누르면, 누르는 순간 칸이 초점을 잃어 값이 들어가고 묶음이 다시 그려진다. 그러면 누르던 단추가 새것으로 바뀌어 누름(click)이 사라지고, 다른 칸을 눌렀으면 초점이 사라진다.
 * 그래서 누르는 중에 부른 그리기는 손을 뗀 다음으로 미룬다. 단추의 일이 먼저 돌고, 그 일이 다시 그렸으면 미룬 것은 버린다.
 */
const PRESSED = 'button, summary, a, label, input:not([type="range"]), select, textarea';
let on = false;
/** 누르고 있는 것 */
let pressed: Element | null = null;
let tap: ReturnType<typeof setTimeout> | undefined;
/** 손가락을 뗀 다음 click을 기다리는 동안(ms). 두 번 누르기를 기다리는 브라우저의 300보다 길다 */
const TAP = 400;
const waiting = new Map<object, () => void>();
const sign = (x: Element): string => `${x.tagName} ${x.id} ${JSON.stringify((x as HTMLElement).dataset)}`;

function flush(): void {
  const old = document.activeElement;
  const mine = old && old !== document.body ? sign(old) : '';
  const runs = [...waiting.values()];
  waiting.clear();
  for (const run of runs) run();
  // 새로 그린 데의 같은 칸으로
  if (mine && !old!.isConnected && document.activeElement === document.body) [...document.querySelectorAll<HTMLElement>(old!.tagName)].find((x) => sign(x) === mine)?.focus({ preventScroll: true });
}
function free(): void {
  clearTimeout(tap);
  if (!pressed) return;
  pressed = null;
  // 누른 것(click)이 먼저다
  if (waiting.size) setTimeout(flush, 0);
}
function listen(): void {
  on = true;
  const all: [keyof WindowEventMap, (e: Event) => void][] = [
    ['pointerdown', (e) => { if ((e as PointerEvent).button === 0) pressed = e.target instanceof Element ? e.target.closest(PRESSED) : null; }],
    // 손가락이면 앞의 칸이 초점을 잃는 것도 click도 손을 뗀 뒤다. click이 오지 않는 누름(길게 누르기)이면 잠시 뒤에 푼다
    ['pointerup', (e) => { if ((e as PointerEvent).pointerType !== 'touch') free(); else if (pressed) { clearTimeout(tap); tap = setTimeout(free, TAP); } }],
    ['click', free], ['pointercancel', free], ['keydown', free],
    // 고르는 칸의 목록이나 오른쪽 단추의 차림표가 손을 뗀 것을 가져가면 고를 때나 다음에 움직일 때 안다
    ['change', (e) => { if (e.target === pressed) free(); }],
    ['pointermove', (e) => { if (!(e as PointerEvent).buttons && (e as PointerEvent).pointerType !== 'touch') free(); }],
  ];
  for (const [type, act] of all) window.addEventListener(type, act, true);
}
/** 누르는 중인가. 그때 칸에 초점을 주면 누른 칸이 초점을 얻지 못한다 */
export const pressing = (): boolean => !!pressed;
/** 누르는 중이면 run을 손을 뗀 다음으로 미루고 true. key마다 하나만 미룬다 */
export function held(key: object, run: () => void): boolean {
  if (!on) listen();
  if (!pressed) return waiting.delete(key), false;
  waiting.set(key, run);
  return true;
}
