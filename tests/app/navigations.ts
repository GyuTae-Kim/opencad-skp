/**
 * 346차 (B) 시험 중 콘솔 잡음: jsdom은 탐색(location.reload — 「새로 고침」 단추·메뉴·새 판 띠)을 하지 않고 가상 콘솔에 jsdomError
 * 「Not implemented: navigation (except hash changes)」를 낸다. jsdom 기본 가상 콘솔은 그것을 Node 콘솔로 바로 보내 — vitest 콘솔 묶음 밖이라
 * 어느 시험 것인지도 안 보이고 `vi.spyOn(console, 'error')`로도 받지 못한다 — PR 실행 조각 로그에 쌓인 호출 줄째 11줄씩 남았다(345차 #391: 일곱 덩이 77줄).
 * location.reload는 jsdom에서 바꿀 수 없는 속성이라 대역을 둘 수 없다 — swupdate303·standalone312가 듣던 그 가상 콘솔에서 탐색 알림만 받아 세고
 * (그 시험이 수를 단언), 다른 jsdomError는 기본 전달 그대로 보낸다. 끝에 기본 전달을 되돌린다.
 * 이것을 부를 때 이미 단 듣개(기본 전달)는 탐색 알림을 받지 않으므로, 시험이 스스로 다는 듣개는 이것을 부른 뒤에 단다.
 */

type OnError = (e: Error) => void;
/** jsdom 가상 콘솔(EventEmitter)에서 쓰는 것 */
interface VirtualConsoleLike {
  listeners(e: 'jsdomError'): OnError[];
  on(e: 'jsdomError', f: OnError): void;
  off(e: 'jsdomError', f: OnError): void;
}

const NAVIGATION = /^Not implemented: navigation\b/;

/** 탐색 알림을 받아 센다(restore까지). 다른 jsdomError는 기본 전달로 */
export function catchNavigations(): { readonly count: number; restore(): void } {
  const vc = (globalThis as unknown as { jsdom: { virtualConsole: VirtualConsoleLike } }).jsdom.virtualConsole;
  const forward = vc.listeners('jsdomError');
  for (const f of forward) vc.off('jsdomError', f);
  let count = 0;
  const take: OnError = (e) => {
    if (NAVIGATION.test(e.message)) count++;
    else for (const f of forward) f(e);
  };
  vc.on('jsdomError', take);
  let done = false;
  return {
    get count() {
      return count;
    },
    restore() {
      if (done) return;
      done = true;
      vc.off('jsdomError', take);
      for (const f of forward) vc.on('jsdomError', f);
    },
  };
}

/** act(동기 — 누르기)가 낸 탐색 알림 수 */
export function navigationsDuring(act: () => void): number {
  const nav = catchNavigations();
  try {
    act();
    return nav.count;
  } finally {
    nav.restore();
  }
}
