/**
 * 573차: 앱 시험의 그림 틀(requestAnimationFrame)을 곧바로 돌린다. jsdom은 진짜 화면처럼 1/60초마다 돌려, 파일을 하나 열 때마다 아무 일 없이 한 틀씩 기다렸다.
 * 한 번에 모아 부르고, 부르는 동안 건 것은 다음 틀로 넘기고, 앞의 것이 취소한 것은 부르지 않는 차례는 jsdom과 같다. 콜백이 던진 것은 삼키지 않고 시계에서 던져 실행을 실패시킨다.
 * 제 그림 틀을 끼우는 시험(vi.stubGlobal)은 이 위에 얹혔다가 이것으로 돌아온다. file-end-timers.ts 뒤에 읽혀, 파일이 끝나면 남은 틀도 함께 비워진다.
 */
if (typeof document !== 'undefined') {
  const later = globalThis.setTimeout;
  const wait = new Map<number, FrameRequestCallback>();
  let last = 0;
  let due = false;
  const run = (): void => {
    due = false;
    const now = performance.now();
    for (const id of [...wait.keys()]) {
      const fn = wait.get(id);
      wait.delete(id);
      try {
        fn?.(now);
      } catch (e) {
        later(() => {
          throw e;
        }, 0);
      }
    }
  };
  globalThis.requestAnimationFrame = (fn) => {
    wait.set(++last, fn);
    if (!due) later(run, 0);
    due = true;
    return last;
  };
  globalThis.cancelAnimationFrame = (id) => void wait.delete(id);
}
