// @vitest-environment jsdom
/**
 * 383차(DWG 485차 꼴): 패널 가르개(넓은 화면 패널 폭·좁은 화면 시트 높이)를 포인터로 누른 채 탭이 숨으면(앱 바꾸기·탭 바꾸기·화면 끔 — 브라우저가
 * pointerup·pointercancel을 보내지 않음) 끌기가 남았다: 끈 크기를 저장소에 쓰지 않아(숨은 채 탭을 닫으면 잃음) 끄는 꼴(dragging — 손잡이 강조)이 남았고,
 * 펜은 300차 「단추를 뗀 마우스면 끝냄」 밖이라 같은 펜으로 돌아와 단추 없이 손잡이 위를 지나기만 해도 패널 폭이 펜을 따라왔다
 * (숨김에 놓던 것은 286차 조이스틱·295차 화살표 되풀이·379차 측정·고르기 장부뿐).
 * 실제 앱(SkpViewerApp.mount — 처음 화면만, 3D 보기는 만들지 않음)에서 (가) 마우스·(나) 펜·손가락으로 끄는 중 숨으면 그때 끝내고 끈 크기를 한 번 쓰는지,
 * 돌아와 단추 없이 지나도 크기가 그대로인지, (다) 지킴 — 끌지 않을 때 숨으면 쓰지 않고, 숨지 않은 끌기는 그대로(뗄 때 한 번 씀)인지 본다.
 * 어긴 것 목록 전체를 메시지로 낸다. 기다림 없음(사건은 곧바로 돈다). 파일 끝에 바꾼 전역·문서 보임 상태·저장소를 되돌린다(공용 규칙 18·19번).
 */
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { FakeGL, fake2d } from '../fakegl/fakegl';
import { LAYOUT_KEY } from '../../src/app/layout';
import { SkpViewerApp } from '../../src/app/app';

/** 포인터 사건(jsdom — 마우스 사건에 포인터 칸을 붙임, hiddenpress379 꼴) */
const ptr = (type: string, init: MouseEventInit & { pointerType: string; pointerId: number }): MouseEvent =>
  Object.assign(new MouseEvent(type, { bubbles: true, cancelable: true, composed: true, ...init }), { pointerType: init.pointerType, pointerId: init.pointerId, isPrimary: true });

/** 탭 보이기·숨기기(문서 visibilityState·hidden과 visibilitychange — hiddentab286 꼴). 숨을 때 pointercancel·pointerup은 보내지 않는다 */
function setVisible(on: boolean): void {
  Object.defineProperty(document, 'hidden', { configurable: true, get: () => !on });
  Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => (on ? 'visible' : 'hidden') });
  document.dispatchEvent(new Event('visibilitychange'));
}

interface Inner {
  layout: { panelWidth?: number; sheet?: number };
  els: { resizer: HTMLElement; workspace: HTMLElement };
  applyLayout(): void;
}

const undo: (() => void)[] = [];
const uncaught: string[] = [];
const onError = (e: Event): void => void uncaught.push(String((e as ErrorEvent).error ?? (e as PromiseRejectionEvent).reason ?? e));
let a: Inner;

const rect = (left: number, top: number, width: number, height: number): DOMRect =>
  ({ left, top, width, height, x: left, y: top, right: left + width, bottom: top + height, toJSON: () => ({}) }) as DOMRect;
const stored = (): { panelWidth?: number; sheet?: number } => JSON.parse(localStorage.getItem(LAYOUT_KEY) ?? '{}') as { panelWidth?: number; sheet?: number };
/** 가르개에 포인터 사건 하나(작업 영역 오른쪽 끝 1024 — 폭 = 1024 − x) */
const at = (type: string, init: MouseEventInit & { pointerType: string; pointerId: number }): void => void a.els.resizer.dispatchEvent(ptr(type, { clientY: 300, ...init }));
const dragging = (): boolean => a.els.resizer.classList.contains('dragging');

/** 어긴 것 목록과 크기 쓰기 셈(저장소 setItem 가운데 크기 열쇠만) */
function checker(): { see(what: string, ok: boolean): void; bad: string[]; writes(): number; done(): void } {
  const bad: string[] = [];
  const set = vi.spyOn(Storage.prototype, 'setItem');
  localStorage.removeItem(LAYOUT_KEY);
  delete a.layout.panelWidth;
  a.applyLayout();
  const from = set.mock.calls.length;
  return {
    bad,
    see: (what, ok) => void (ok || bad.push(what)),
    writes: () => set.mock.calls.slice(from).filter(([k]) => k === LAYOUT_KEY).length,
    done: () => set.mockRestore(),
  };
}

describe('383차: 실제 앱 — 패널 가르개를 누른 채 탭이 숨으면(떼기·취소 사건 없이) 그때 끌기를 끝내고 끈 크기를 쓴다', () => {
  beforeAll(() => {
    vi.stubGlobal(
      'ResizeObserver',
      class {
        observe(): void {}
        unobserve(): void {}
        disconnect(): void {}
      },
    );
    vi.stubGlobal('matchMedia', (media: string) => ({ matches: false, media, onchange: null, addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {}, dispatchEvent: () => true }));
    const getContext = HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext = function (this: HTMLCanvasElement, type: string) {
      return type === 'webgl2' ? new FakeGL(this) : type === '2d' ? fake2d() : null;
    } as typeof getContext;
    undo.push(() => (HTMLCanvasElement.prototype.getContext = getContext));
    window.addEventListener('error', onError);
    window.addEventListener('unhandledrejection', onError);
    undo.push(() => {
      window.removeEventListener('error', onError);
      window.removeEventListener('unhandledrejection', onError);
    });
    localStorage.removeItem(LAYOUT_KEY);
    history.replaceState(null, '', '/opencad-skp/');
    const root = document.body.appendChild(document.createElement('div'));
    root.id = 'app';
    const app = new SkpViewerApp(root);
    app.mount();
    a = app as unknown as Inner;
    const ws = a.els.workspace;
    ws.getBoundingClientRect = () => rect(0, 50, 1024, 700);
    undo.push(() => Reflect.deleteProperty(ws, 'getBoundingClientRect'));
  });

  afterAll(() => {
    Reflect.deleteProperty(document, 'hidden');
    Reflect.deleteProperty(document, 'visibilityState');
    document.body.innerHTML = '';
    localStorage.removeItem(LAYOUT_KEY);
    history.replaceState(null, '', '/');
    for (const f of undo.reverse()) f();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it('(가) 마우스로 끄는 중 숨으면 그때 끝내고 끈 폭을 한 번 쓴다 — 숨은 채 탭을 닫아도 끈 폭이 남고, 끄는 꼴이 남지 않는다', () => {
    const { see, bad, writes, done } = checker();
    try {
      at('pointerdown', { pointerType: 'mouse', pointerId: 1, button: 0, buttons: 1, clientX: 700 });
      at('pointermove', { pointerType: 'mouse', pointerId: 1, buttons: 1, clientX: 640 });
      const w = a.layout.panelWidth;
      see(`시험 틀 — 끈 폭 ${w}(384여야)`, w === 384);
      see('시험 틀 — 끄는 중(dragging)', dragging());
      setVisible(false);
      see('숨음 — 끄는 꼴(dragging)이 남음', !dragging());
      see(`숨음 — 크기 쓰기 ${writes()}번(1번이어야)`, writes() === 1);
      see(`숨음 — 저장된 폭 ${stored().panelWidth}(${w}이어야 — 숨은 채 탭을 닫으면 끈 폭을 잃음)`, stored().panelWidth === w);
      setVisible(true);
      // 돌아와 단추를 뗀 채 손잡이 위를 지나감 — 크기·쓰기 그대로
      at('pointermove', { pointerType: 'mouse', pointerId: 1, buttons: 0, clientX: 560 });
      see(`돌아와 지나감 — 폭 ${a.layout.panelWidth}(${w} 그대로여야)·쓰기 ${writes()}번(1번이어야)`, a.layout.panelWidth === w && writes() === 1);
    } finally {
      done();
    }
    expect(bad, `어긴 것 ${bad.length}:\n${bad.join('\n')}`).toEqual([]);
    expect(uncaught).toEqual([]);
  });

  it('(나) 펜·손가락으로 끄는 중 숨으면 끝낸다 — 같은 펜으로 돌아와 단추 없이 지나도 패널 폭이 따라오지 않고, 다음 손가락 누름은 새 끌기로', () => {
    const { see, bad, writes, done } = checker();
    try {
      at('pointerdown', { pointerType: 'pen', pointerId: 5, button: 0, buttons: 1, clientX: 700 });
      at('pointermove', { pointerType: 'pen', pointerId: 5, buttons: 1, clientX: 640 });
      const w = a.layout.panelWidth;
      see(`시험 틀 — 펜으로 끈 폭 ${w}(384여야)`, w === 384);
      setVisible(false);
      see('펜: 숨음 — 끄는 꼴(dragging)이 남음', !dragging());
      see(`펜: 숨음 — 저장된 폭 ${stored().panelWidth}(${w}이어야)`, stored().panelWidth === w);
      setVisible(true);
      // 같은 펜이 단추 없이(떠서) 손잡이 위를 지나감
      at('pointermove', { pointerType: 'pen', pointerId: 5, buttons: 0, clientX: 560 });
      see(`펜: 돌아와 떠서 지나감 — 폭 ${a.layout.panelWidth}(${w} 그대로여야 — 펜을 따라옴)`, a.layout.panelWidth === w);
      const n = writes();
      at('pointerdown', { pointerType: 'touch', pointerId: 9, button: 0, buttons: 1, clientX: 700 });
      at('pointermove', { pointerType: 'touch', pointerId: 9, buttons: 1, clientX: 620 });
      const w2 = a.layout.panelWidth;
      see(`시험 틀 — 손가락으로 끈 폭 ${w2}(404여야)`, w2 === 404);
      setVisible(false);
      see('손가락: 숨음 — 끄는 꼴(dragging)이 남음', !dragging());
      see(`손가락: 숨음 — 크기 쓰기 ${writes() - n}번(1번이어야)·저장된 폭 ${stored().panelWidth}(${w2}이어야)`, writes() - n === 1 && stored().panelWidth === w2);
      setVisible(true);
      // 돌아와 새 손가락으로 누르고 끌지 않고 뗌 — 새 끌기(움직임 없음)는 크기를 바꾸지 않고 끝난다
      at('pointerdown', { pointerType: 'touch', pointerId: 10, button: 0, buttons: 1, clientX: 700 });
      see('손가락: 돌아와 새로 누름 — 끄는 중', dragging());
      at('pointerup', { pointerType: 'touch', pointerId: 10, button: 0, buttons: 0, clientX: 700 });
      see(`손가락: 돌아와 누르고 뗌 — 폭 ${a.layout.panelWidth}(${w2} 그대로여야)·끄는 꼴 ${dragging()}`, a.layout.panelWidth === w2 && !dragging());
    } finally {
      done();
    }
    expect(bad, `어긴 것 ${bad.length}:\n${bad.join('\n')}`).toEqual([]);
    expect(uncaught).toEqual([]);
  });

  it('(다) 지킴: 끌지 않을 때 숨으면 쓰지 않고, 숨지 않은 끌기는 그대로(뗄 때 한 번), 뗀 뒤 숨어도 더 쓰지 않는다', () => {
    const { see, bad, writes, done } = checker();
    try {
      setVisible(false);
      setVisible(true);
      see(`끌지 않고 숨었다 돌아옴 — 크기 쓰기 ${writes()}번(0이어야)`, writes() === 0);
      at('pointerdown', { pointerType: 'mouse', pointerId: 1, button: 0, buttons: 1, clientX: 700 });
      at('pointermove', { pointerType: 'mouse', pointerId: 1, buttons: 1, clientX: 600 });
      see('끄는 동안 쓰지 않음', writes() === 0);
      at('pointerup', { pointerType: 'mouse', pointerId: 1, button: 0, buttons: 0, clientX: 600 });
      see(`뗌 — 쓰기 ${writes()}번(1번이어야)·저장된 폭 ${stored().panelWidth}(424여야)·끄는 꼴 ${dragging()}`, writes() === 1 && stored().panelWidth === 424 && !dragging());
      setVisible(false);
      setVisible(true);
      see(`뗀 뒤 숨었다 돌아옴 — 쓰기 ${writes()}번(1번 그대로여야)`, writes() === 1);
    } finally {
      done();
    }
    expect(bad, `어긴 것 ${bad.length}:\n${bad.join('\n')}`).toEqual([]);
    expect(uncaught).toEqual([]);
  });
});
