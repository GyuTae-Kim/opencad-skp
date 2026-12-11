// @vitest-environment jsdom
/**
 * 488차: 패널 크기 기억(src/app/layout.ts storeLayout)의 모르는 칸 — 486차 안내 기억(guidestore)과 같은 꼴인지 실제 앱으로 셈.
 * 근거: Protocol Buffers 언어 안내 「Unknown Fields」(486차 인용 — 주소는 .runtime/r488/progress.md): 새 판이 더한 칸은 옛 판에 모르는 칸이 되고,
 * 읽을 때 지니고 다시 쓸 때 그대로 낸다. 전에는 readLayout이 아는 칸(panelWidth·sheet)만 새 객체로 돌려주고 storeLayout이 그 위에 덮어 써,
 * 이 앱보다 새 판 탭이 더한 칸을 이 탭이 가르개로 크기를 쓸 때 지웠다.
 * 실제 앱(가짜 WebGL2·가짜 미디어 질의 — 넓은 화면)에서 「다른 탭」이 저장소에 쓴 뒤 이 탭이 가르개 다음 단계(stepPanelSize)·두 번 누르기(처음 크기)로 쓴다.
 * 대조: 아는 칸의 잘못된 값은 지금처럼 이 탭 값으로·`__proto__` 칸은 옮기지 않음·배열 같은 깨진 저장 글은 지금처럼 새로 씀.
 */
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { FakeGL, fake2d } from '../fakegl/fakegl';
import { LAYOUT_KEY } from '../../src/app/layout';
import { SkpViewerApp } from '../../src/app/app';

/** 시험에서 부르는 앱 안쪽 */
interface Inner {
  layout: { panelWidth?: number; sheet?: number };
  els: { resizer: HTMLElement };
  stepPanelSize(): void;
}

const undo: (() => void)[] = [];
let a: Inner;

const stored = (): Record<string, unknown> => JSON.parse(localStorage.getItem(LAYOUT_KEY) ?? 'null') as Record<string, unknown>;
/** 가르개 다음 크기 단계(넓은 화면 — 패널 폭) */
const step = (): void => a.stepPanelSize();
/** 가르개 두 번 누르기(처음 크기 — 이 화면 꼴의 칸을 지움) */
const dbl = (): void => void a.els.resizer.dispatchEvent(new MouseEvent('dblclick', { bubbles: true }));

/** 읽기(JSON.parse — 되풀이 없는 해석)는 되지만 다시 쓰기(JSON.stringify — 되부름)는 스택이 넘치는 깊이 */
const DEEP = 1_000_000;
type See = (s: Record<string, unknown>) => [unknown, unknown];
/** [이름, 다른 탭이 쓴 저장 글, 이 탭이 할 일, 저장 글에서 [본 것, 바라는 것]] */
const CASES: [string, string, () => void, See][] = [
  [
    '새 판 탭이 더한 칸(dock·toolbar)은 이 탭이 패널 폭을 바꿔 써도 남는다',
    JSON.stringify({ panelWidth: 300, dock: 'left', toolbar: { rows: 2 } }),
    step,
    (s) => [[typeof s.panelWidth, s.dock, s.toolbar], ['number', 'left', { rows: 2 }]],
  ],
  ['두 번 누르기(처음 크기)로 폭을 지워도 모르는 칸은 남는다', JSON.stringify({ panelWidth: 480, future: 1 }), dbl, (s) => [s, { future: 1 }]],
  ['다른 탭의 시트 높이(아는 칸)와 모르는 칸이 함께 남는다', JSON.stringify({ sheet: 0.7, x: true }), step, (s) => [[s.sheet, s.x, typeof s.panelWidth], [0.7, true, 'number']]],
  ['대조: 아는 칸의 잘못된 값(글 폭)은 지금처럼 이 탭 값으로', JSON.stringify({ panelWidth: 'wide' }), step, (s) => [typeof s.panelWidth, 'number']],
  [
    '대조: `__proto__` 칸은 옮기지 않는다(원형을 바꾸지 않음)',
    '{"__proto__":{"polluted":1}}',
    step,
    (s) => [[JSON.stringify(s).includes('polluted'), ({} as { polluted?: unknown }).polluted], [false, undefined]],
  ],
  ['대조: 배열 같은 깨진 저장 글은 지금처럼 새로 쓴다(번호 칸 0)', '[1,2]', step, (s) => [Object.keys(s), ['panelWidth']]],
  [
    '대조: 다시 쓸 수 없을 만큼 깊은 모르는 칸(JSON.stringify RangeError)은 빼고 쓴다 — 크기 저장이 막히지 않음(301차 깊은 중첩 견딤)',
    `{"junk":${'['.repeat(DEEP)}${']'.repeat(DEEP)}}`,
    step,
    (s) => [Object.keys(s), ['panelWidth']],
  ],
];

beforeAll(() => {
  vi.stubGlobal('matchMedia', (q: string) => ({
    matches: false,
    media: q,
    onchange: null,
    addEventListener() {},
    removeEventListener() {},
    addListener() {},
    removeListener() {},
    dispatchEvent: () => true,
  }));
  vi.stubGlobal(
    'ResizeObserver',
    class {
      observe(): void {}
      unobserve(): void {}
      disconnect(): void {}
    },
  );
  vi.stubGlobal('requestAnimationFrame', () => 0);
  vi.stubGlobal('cancelAnimationFrame', () => {});
  const getContext = HTMLCanvasElement.prototype.getContext;
  HTMLCanvasElement.prototype.getContext = function (this: HTMLCanvasElement, type: string) {
    if (type === 'webgl2') return new FakeGL(this);
    return type === '2d' ? fake2d() : null;
  } as typeof getContext;
  undo.push(() => (HTMLCanvasElement.prototype.getContext = getContext));
  localStorage.removeItem(LAYOUT_KEY);
  history.replaceState(null, '', '/opencad-skp/');
  const root = document.body.appendChild(document.createElement('div'));
  root.id = 'app';
  const app = new SkpViewerApp(root);
  app.mount();
  a = app as unknown as Inner;
});

afterAll(() => {
  document.body.innerHTML = '';
  history.replaceState(null, '', '/');
  localStorage.removeItem(LAYOUT_KEY);
  for (const f of undo.splice(0).reverse()) f();
  vi.unstubAllGlobals();
});

describe('488차 실제 앱 — 패널 크기 기억이 다른(새 판) 탭의 모르는 칸을 지우지 않는다(근거 Protocol Buffers Unknown Fields)', () => {
  it.each(CASES)('%s', (_name, raw, act, see) => {
    localStorage.setItem(LAYOUT_KEY, raw);
    act();
    const [got, want] = see(stored());
    expect(got).toEqual(want);
  });
});
