// @vitest-environment jsdom
/**
 * 345차 (A): 값 위젯 감사(NC 331·STEP 342·DWG 453차와 같은 주제 — WCAG 4.1.2 이름·역할·값, 2.1.1, 4.1.3·2.2.2).
 * 값 위젯 넷(.runtime/r345/value-table.md): 단면 위치 막대(input range 0~1000 — 한 칸 0.1%, 값 글 「12.3%」)·시야각 막대(range 10~120 — 값 글은 옆에 보이는 「35°」 그대로)·
 * 여는 중 진행 막대(role=progressbar 0~100 — 값 글 없이 aria-valuenow, 보이는 「단계 · 42%」와 같은 퍼센트로 읽힘)·패널 가르개(role=separator 초점 받음 — 「320px」·「45%」).
 * 측정값 칸(vcb)·구성 찾기 칸은 글 칸(textbox — 값은 친 글 그대로)이라 셈 밖, 장면 재생·그림자 시각은 막대가 없다(단추·글).
 * 기준: ① 접근 값이 사람이 읽는 꼴(단위·퍼센트 — 보이는 값 글이 있으면 그 글과 같음), ② 다섯 언어에서 같은 수·기호 글(낱말 없음 — 번역층이 옮기지 않고 236차 수 꼴 고정)·이름은 그 언어,
 * ③ 옮기거나 저절로(축·뒤집기·장면 넘김·새 문서·카메라) 바뀔 때 값 글도 그 값으로 — 「값이 실제로 바뀐 속성」만 센다(같은 값을 다시 넣은 것 빼고 — NC 331 시험 흠),
 * ④ 값이 바뀌는 동안 알림 칸(aria-live·status·alert) 글이 바뀌지 않음, ⑤ 화살표·PageUp/Down·Home·End를 앱 창 키가 가져가지 않고(걷는 중 포함) 브라우저 기본 걸음의 값으로 앱이 옮김.
 * 판정: 어김 0 — 고침 없음, 이 시험이 지킨다. 기다림은 조건과 마감 시간(공용 규칙 13번), 파일 끝에 앱 시계를 비운다(18·19번).
 */
import { readFileSync, readdirSync } from 'node:fs';
import { join, resolve, sep } from 'node:path';
import { afterAll, beforeAll, describe, expect, it, vi, type MockInstance } from 'vitest';
import type { CameraState } from 'opencad-viewer3d/camera';
import { FakeGL, fake2d } from '../fakegl/fakegl';
import { skpToScene } from '../../src/index';
import { createDoc, type SkpDoc } from '../../src/app/doc';
import { SAMPLE_NAME, sampleSkpBytes } from '../../src/app/sample';
import { installLocalization } from '../../src/app/i18n';
import { SkpViewerApp } from '../../src/app/app';
import { fastClosest } from './fast-closest';

// 367차(시간만 — 시험·단언 그대로): 이 파일 동안만 jsdom closest를 matches 오르기로 하고 같은 DOM 판 동안 답을 기억한다(다섯 언어로 바꿀 때 번역층이
// 글 마디마다 부르는 closest의 선택자 다시 풀기 — 275·276·279차 uilang 꼴, tests/app/fast-closest.ts)
fastClosest({ memo: true });

/** 값 위젯 표(열쇠 = 클래스 첫 낱말): 역할·범위·걸음·이름(한국어 화면). 가르개 범위는 창 폭으로 셈(null) */
const WIDGETS: Record<string, { role: string; min: string | null; max: string | null; step: string | null; name: string }> = {
  'sec-range': { role: 'slider', min: '0', max: '1000', step: '1', name: '단면 위치' },
  'fov-range': { role: 'slider', min: '10', max: '120', step: '1', name: '시야각(도)' },
  // 589차 조립 그림의 떨어뜨리기 막대는 이 화면들에 없다(값 글 「40%」는 apart589 시험이 본다)
  bar: { role: 'progressbar', min: '0', max: '100', step: null, name: '해석 진행률' },
  resizer: { role: 'separator', min: null, max: null, step: null, name: '패널 크기 바꾸기(끌기·누르기·화살표 키, 두 번 누르면 처음 크기)' },
};
/** 값 위젯 고르개: 값을 가진 역할과 그 기본 요소, 초점 받는 가르개(APG Window Splitter — 메뉴 구분선은 초점이 없어 값이 없다) */
const VALUE = 'input[type=range], input[type=number], progress, meter, [role=slider], [role=progressbar], [role=spinbutton], [role=scrollbar], [role=meter], [role=separator][tabindex]';
/** 알림 칸 */
const LIVE = '[aria-live]:not([aria-live="off"]), [role=status], [role=alert], [role=log], [role=timer], [role=marquee]';
/** src에서 값 위젯을 만드는 꼴(가르개는 아래 DOM 표가 본다) */
const MAKES = /type: '(?:range|number)'|role: '(?:slider|progressbar|spinbutton|meter|scrollbar)'|\bh\('(?:progress|meter)'|createElement\('(?:progress|meter)'\)/g;
const CODES = ['en', 'ja', 'zh-CN', 'de', 'ko'] as const;
const KEYS = ['ArrowRight', 'ArrowUp', 'ArrowLeft', 'ArrowDown', 'PageUp', 'PageDown', 'Home', 'End'] as const;

/** 가짜 그림 틀: 쌓아 두고 frame()이 그때 쌓인 것을 한 번씩 돌린다(던진 것은 모아 끝에 본다) */
const frames = new Map<number, FrameRequestCallback>();
let frameId = 0;
const frameErrors: unknown[] = [];
function frame(): void {
  const due = [...frames.values()];
  frames.clear();
  const t = performance.now();
  for (const cb of due)
    try {
      cb(t);
    } catch (e) {
      frameErrors.push(e);
    }
}

/** 번역층·다시 그리기를 기다린다: DOM이 매크로 작업 네 차례 잇달아 조용할 때까지, 마감 5초(공용 규칙 13번) */
async function settle(): Promise<void> {
  let changed = false;
  const watch = new MutationObserver(() => {
    changed = true;
  });
  watch.observe(document, { subtree: true, childList: true, characterData: true, attributes: true });
  try {
    for (let quiet = 0, end = Date.now() + 5_000; quiet < 4 && Date.now() < end; ) {
      changed = false;
      await new Promise((r) => setTimeout(r, 0));
      quiet = changed ? 0 : quiet + 1;
    }
  } finally {
    watch.disconnect();
  }
}

/** 조건이 설 때까지(마감 5초 — 공용 규칙 13번). 기다리는 동안 그림 틀도 돌린다 */
async function until(ok: () => boolean, what: string): Promise<void> {
  await vi.waitFor(
    () => {
      frame();
      if (!ok()) throw new Error(what);
    },
    { timeout: 5_000, interval: 5 },
  );
}

/** 시험에서 부르는 앱 안쪽 */
interface Inner {
  doc: SkpDoc | null;
  walking: boolean;
  flying: boolean;
  viewer:
    | (Record<string, unknown> & {
        canvas: HTMLCanvasElement;
        fov: number;
        section: { axis: string | null; t: number } | null;
        getCamera(): CameraState;
        setCamera(c: CameraState): void;
        getProjection(): string;
        dispose(): void;
      })
    | null;
  measureTool: { dispose(): void } | null;
  els: { secRange: HTMLInputElement; fovRange: HTMLInputElement; fovValue: HTMLElement; resizer: HTMLElement; busy: HTMLElement; busyStage: HTMLElement; camBar: HTMLElement };
  ensureViewer(): Promise<boolean>;
  setDoc(d: SkpDoc): Promise<void>;
  setSectionAxis(axis: 'x' | 'y' | 'z' | null): void;
  flipSection(): void;
  openCamBar(): void;
  setWalk(on: boolean): void;
  setPanelOpen(on: boolean): void;
  setBusy(name: string | null, fraction?: number, stage?: string): void;
  stepPage(delta: 1 | -1): void;
}

const SAMPLE = sampleSkpBytes(undefined, (s) => s);
/** 예제 모형 문서(장면 넷 — 셋째는 파일 단면 평면, 넷째는 평행 투영) */
const sampleDoc = (): SkpDoc => createDoc(SAMPLE_NAME, SAMPLE.length, { scene: skpToScene(SAMPLE, { name: SAMPLE_NAME, outline: true }), ms: 12 });

const undo: (() => void)[] = [];
const uncaught: unknown[] = [];
const onError = (e: Event): void => void uncaught.push((e as ErrorEvent).error ?? (e as PromiseRejectionEvent).reason ?? e);
const timerSpies: MockInstance[] = [];
let a: Inner;
let dispose: (() => void) | undefined;
/** 문서를 열기 전 단면 막대(값·값 글) */
let beforeDoc: [string, string | null] = ['', null];

/** 값 위젯 표: 지금 DOM의 값 위젯마다 역할·범위·걸음·이름 */
function widgets(): Record<string, { role: string; min: string | null; max: string | null; step: string | null; name: string }> {
  const implicit = (el: Element): string =>
    el.getAttribute('role') ?? (el instanceof HTMLInputElement ? (el.type === 'range' ? 'slider' : 'spinbutton') : el.tagName === 'PROGRESS' ? 'progressbar' : 'meter');
  return Object.fromEntries(
    [...document.querySelectorAll(VALUE)].map((el) => {
      const input = el instanceof HTMLInputElement;
      const fixed = el.classList.contains('resizer');
      return [
        el.classList[0] ?? el.tagName.toLowerCase(),
        {
          role: implicit(el),
          min: fixed ? null : input ? (el as HTMLInputElement).min : el.getAttribute('aria-valuemin'),
          max: fixed ? null : input ? (el as HTMLInputElement).max : el.getAttribute('aria-valuemax'),
          step: input ? (el as HTMLInputElement).step : null,
          name: el.getAttribute('aria-label') ?? '',
        },
      ];
    }),
  );
}

/** 단면 막대: 값·값 글이 코어 단면 자리(없으면 막대 값)와 맞는지 — 어긴 것 글 */
function secAgrees(where: string): string[] {
  const r = a.els.secRange;
  const s = a.viewer!.section;
  const pos = s ? Math.round(Math.min(1, Math.max(0, s.t)) * 1000) : Number(r.value);
  const bad: string[] = [];
  if (r.value !== String(pos)) bad.push(`${where}: 단면 막대 값 ${r.value} ≠ 코어 자리 ${pos}`);
  if (r.getAttribute('aria-valuetext') !== `${pos / 10}%`) bad.push(`${where}: 단면 값 글 「${r.getAttribute('aria-valuetext')}」 ≠ 「${pos / 10}%」`);
  return bad;
}
/** 시야각 막대: 값·값 글·옆 값 글이 코어 시야각과 맞는지 */
function fovAgrees(where: string): string[] {
  const r = a.els.fovRange;
  const fov = Math.round(a.viewer!.fov);
  const bad: string[] = [];
  if (r.value !== String(fov)) bad.push(`${where}: 시야각 막대 값 ${r.value} ≠ 코어 ${fov}`);
  if (r.getAttribute('aria-valuetext') !== `${fov}°`) bad.push(`${where}: 시야각 값 글 「${r.getAttribute('aria-valuetext')}」 ≠ 「${fov}°」`);
  if (a.els.fovValue.textContent !== r.getAttribute('aria-valuetext')) bad.push(`${where}: 보이는 값 글 「${a.els.fovValue.textContent}」 ≠ 값 글`);
  return bad;
}

/** 속성 값이 실제로 바뀐 것만 센다(같은 값을 다시 넣은 기록은 빼고 — NC 331 시험 흠): 「열쇠: 앞 → 뒤」 */
function attrWatch(els: Record<string, Element>, attr: string): () => string[] {
  const recs: MutationRecord[] = [];
  const mo = new MutationObserver((ms) => void recs.push(...ms));
  for (const el of Object.values(els)) mo.observe(el, { attributes: true, attributeFilter: [attr], attributeOldValue: true });
  return () => {
    recs.push(...mo.takeRecords());
    mo.disconnect();
    const out: string[] = [];
    for (const [k, el] of Object.entries(els)) {
      const mine = recs.filter((r) => r.target === el);
      mine.forEach((r, i) => {
        const next = i + 1 < mine.length ? mine[i + 1]!.oldValue : el.getAttribute(attr);
        if (r.oldValue !== next) out.push(`${k}: ${r.oldValue} → ${next}`);
      });
    }
    return out;
  };
}
/** 보이는 알림 칸의 글 바뀜(마디 넣고 빼기·글 마디)을 모은다 */
function liveWatch(): () => string[] {
  const got: string[] = [];
  const take = (ms: MutationRecord[]): void => {
    for (const m of ms) {
      const t = m.target.nodeType === 1 ? (m.target as Element) : m.target.parentElement;
      const r = t?.closest(LIVE);
      if (r && !r.closest('[hidden]')) got.push(`${r.className || r.getAttribute('role')} ${m.type}`);
    }
  };
  const mo = new MutationObserver(take);
  mo.observe(document, { subtree: true, childList: true, characterData: true });
  return () => {
    take(mo.takeRecords());
    mo.disconnect();
    return got;
  };
}

/** 앱 창 키(app.ts onKey)가 부르는 할 일과 코어 키가 받음 — 이동 키 하나 동안 불린 것 */
const APP_ACTS = ['openShortcuts', 'chooseFile', 'cancelOpen', 'toggleGrid', 'stepPage', 'toggleMeasure', 'setWalk', 'setMeasureMode', 'applySelection', 'unwidenScene'];
function watcher(): { called(): string[]; restore(): void } {
  type Host = Record<string, (...args: unknown[]) => unknown>;
  const spies: [string, MockInstance][] = APP_ACTS.map((n) => [`app.${n}`, vi.spyOn(a as unknown as Host, n)]);
  for (const n of ['fit', 'setView']) spies.push([`viewer.${n}`, vi.spyOn(a.viewer! as unknown as Host, n)]);
  const key = vi.spyOn(a.viewer! as unknown as Host, 'handleKey');
  return {
    called: () => [
      ...spies.filter(([, s]) => s.mock.calls.length > 0).map(([n]) => n),
      ...(key.mock.results.some((r) => r.type === 'return' && r.value === true) ? ['viewer.handleKey(받음)'] : []),
    ],
    restore: () => {
      for (const [, s] of spies) s.mockRestore();
      key.mockRestore();
    },
  };
}

/** 브라우저(Chromium RangeInputType)의 막대 키 기본 걸음: ←↓ −step, →↑ +step, PageDown·PageUp ∓ max((max − min)/10, step), Home min, End max */
function stepOf(el: HTMLInputElement, key: string): number {
  const [min, max, step, v] = [Number(el.min), Number(el.max), Number(el.step) || 1, Number(el.value)];
  if (key === 'Home') return min;
  if (key === 'End') return max;
  const big = Math.max((max - min) / 10, step);
  const d: Record<string, number> = { ArrowRight: step, ArrowUp: step, ArrowLeft: -step, ArrowDown: -step, PageUp: big, PageDown: -big };
  return Math.min(max, Math.max(min, v + d[key]!));
}
/** 막대에 이동 키 하나: 앱 창 키가 가져가지 않았으면 브라우저 기본 걸음처럼 값을 옮겨 input을 보낸다. 어긴 것 글과 옮긴 값 */
function keyOn(where: string, el: HTMLInputElement, key: string): { bad: string[]; to: number } {
  el.focus();
  const w = watcher();
  const bad: string[] = [];
  let to = Number(el.value);
  try {
    const e = new KeyboardEvent('keydown', { key, code: key, bubbles: true, cancelable: true });
    el.dispatchEvent(e);
    const why = [...w.called(), ...(e.defaultPrevented ? ['기본 동작 막음'] : []), ...(document.activeElement !== el ? ['초점 옮김'] : [])];
    if (why.length) bad.push(`${where} ${key}: ${why.join(', ')}`);
    else {
      to = stepOf(el, key);
      el.value = String(to);
      el.dispatchEvent(new Event('input', { bubbles: true }));
    }
    el.dispatchEvent(new KeyboardEvent('keyup', { key, code: key, bubbles: true, cancelable: true }));
  } finally {
    w.restore();
  }
  return { bad, to };
}

/** 공용 언어 메뉴로 바꾼다(사전을 받은 뒤 html lang까지 — invisible343 꼴) */
async function choose(code: string): Promise<void> {
  document.querySelector<HTMLButtonElement>(`.language-list [data-language="${code}"]`)!.click();
  await until(() => document.documentElement.lang === code, `${code} 화면`);
  await settle();
}

beforeAll(async () => {
  // 공용 규칙 18번: 이 파일이 건 앱 시계를 끝에 모두 끈다(19번 공용 설정과 함께)
  for (const host of new Set<object>([globalThis, window])) timerSpies.push(vi.spyOn(host as typeof globalThis, 'setTimeout'), vi.spyOn(host as typeof globalThis, 'setInterval'));
  // 앱이 기다리지 않고 받는 조각을 미리 받아 둔다(ci-guard 5 — altgr344와 같은 모듈, 맨 위 곁효과 없음)
  await (await import('../../src/app/panel')).loadPanelTabs();
  for (const m of [import('../../src/app/measure'), import('../../src/app/dimmarks'), import('../../src/app/release'), import('../../src/app/attrview'), import('../../src/app/exporter')]) await m;
  vi.stubGlobal(
    'ResizeObserver',
    class {
      observe(): void {}
      unobserve(): void {}
      disconnect(): void {}
    },
  );
  // 움직임 줄이기만 참(장면 넘김 카메라가 곧바로 끝 자리로 — 코어 animate 'auto'), 다른 질의(좁은 화면·손가락 등)는 거짓
  vi.stubGlobal('matchMedia', (media: string) => ({
    media,
    matches: /prefers-reduced-motion:\s*reduce/.test(media),
    onchange: null,
    addEventListener() {},
    removeEventListener() {},
    addListener() {},
    removeListener() {},
    dispatchEvent: () => true,
  }));
  vi.stubGlobal('requestAnimationFrame', (cb: FrameRequestCallback) => {
    frames.set(++frameId, cb);
    return frameId;
  });
  vi.stubGlobal('cancelAnimationFrame', (id: number) => void frames.delete(id));
  const gls = new WeakMap<HTMLCanvasElement, unknown>();
  const getContext = HTMLCanvasElement.prototype.getContext;
  HTMLCanvasElement.prototype.getContext = function (this: HTMLCanvasElement, type: string) {
    if (type === 'webgl2') {
      if (!gls.has(this)) gls.set(this, new FakeGL(this));
      return gls.get(this);
    }
    return type === '2d' ? fake2d() : null;
  } as typeof getContext;
  undo.push(() => (HTMLCanvasElement.prototype.getContext = getContext));
  if (typeof Element.prototype.scrollIntoView !== 'function') {
    Element.prototype.scrollIntoView = () => {};
    undo.push(() => Reflect.deleteProperty(Element.prototype, 'scrollIntoView'));
  }
  window.addEventListener('error', onError);
  window.addEventListener('unhandledrejection', onError);
  undo.push(() => {
    window.removeEventListener('error', onError);
    window.removeEventListener('unhandledrejection', onError);
  });
  history.replaceState(null, '', '/opencad-skp/');
  const root = document.body.appendChild(document.createElement('div'));
  root.id = 'app';
  const app = new SkpViewerApp(root);
  app.mount();
  a = app as unknown as Inner;
  dispose = await installLocalization(root);
  beforeDoc = [a.els.secRange.value, a.els.secRange.getAttribute('aria-valuetext')];
  expect(await a.ensureViewer()).toBe(true);
  await until(() => !!a.measureTool, '측정 도구를 만드는 중');
  await a.setDoc(sampleDoc());
  frame();
  await settle();
});
afterAll(() => {
  if (a?.walking) a.setWalk(false);
  a?.measureTool?.dispose();
  a?.viewer?.dispose();
  dispose?.();
  document.body.innerHTML = '';
  history.replaceState(null, '', '/');
  for (const f of undo.splice(0).reverse()) f();
  vi.unstubAllGlobals();
  frames.clear();
  for (const s of timerSpies.splice(0)) {
    for (const r of s.mock.results)
      if (r.type === 'return') {
        clearTimeout(r.value as ReturnType<typeof setTimeout>);
        clearInterval(r.value as ReturnType<typeof setInterval>);
      }
    s.mockRestore();
  }
});

describe('345차 (가) 값 위젯 표', () => {
  it('src에서 값 위젯을 만드는 자리는 app.ts 셋(단면 위치·시야각 막대·진행 막대)과 조립 그림의 떨어뜨리기 막대(589차)와 STL 변환 쪽 진행 막대 — 새 값 위젯은 값 글과 함께 이 표에', () => {
    const src = resolve(__dirname, '../../src');
    const got: Record<string, number> = {};
    for (const f of readdirSync(src, { recursive: true }) as string[]) {
      if (!f.endsWith('.ts')) continue;
      const n = (readFileSync(join(src, f), 'utf8').match(MAKES) ?? []).length;
      if (n) got[`src/${f.split(sep).join('/')}`] = n;
    }
    // SKP STL 변환 쪽(앱 밖 도구 쪽 skp-stl-converter/): 파일 줄마다 진행 막대 하나(<progress max=1> — 이름은 그 줄 파일 이름 aria-labelledby, 값 글 없이 value 0~1·
    // 화면 읽기는 퍼센트, 옆에 보이는 글 「변환하는 중…」, 알림 칸 밖 — 상태 칸은 시작과 끝만). 앱 화면의 위 셋과 따로(tests/convert/page)
    // 559차 3D 파일 저장 창의 진행 막대 하나(<progress max=1>, 이름 「3D 파일 만드는 중…」 — 변환 쪽과 같은 꼴, 알림 칸 밖)
    // 561차 견주기 탭의 진행 막대 하나(<progress max=1>, 이름 「앞 판과 견주기」 — 곁의 상태 줄이 단계를 말함)
    // 563차 판 부품 탭의 진행 막대 하나(<progress max=1>, 이름 「판 부품 찾는 중…」 — 곁의 상태 줄과 같은 글)
    // 572차 앞 판과 견준 부품의 진행 막대 하나(<progress max=1>, 이름 「앞 판의 부품과 견주는 중…」 — 곁의 상태 줄과 같은 글)
    // 591차 작업 묶음의 진행 막대 하나(<progress max=1>, 이름 「쪽을 만드는 중…」 — 곁의 상태 줄과 같은 글)
    // 600차 도면 한 벌의 진행 막대 하나(<progress max=1>, 이름 「도면을 그리는 중…」 — 곁의 상태 줄과 같은 글)
    // 609차 여러 현장의 진행 막대 하나(<progress max=1>, 이름 「파일을 읽는 중…」 — 곁의 상태 줄이 파일의 이름을 말한다)
    // 615차 마감 바꿔 보기의 진행 막대 하나(<progress max=1>, 이름 「셈하는 중…」 — 곁의 상태 줄과 같은 글)
    // 617차 우리 장으로 벽 채우기의 진행 막대 하나(이름은 보관하는 중 · 짓는 중 — 곁의 상태 줄과 같은 글)
    // 616차 현장 벽에 맞추기의 진행 막대 하나(<progress max=1>, 이름 「필러를 더해 짓는 중…」 — 곁의 상태 줄과 같은 글)
    // 614차 크기를 바꾼 가구의 진행 막대 하나(<progress max=1>, 이름 「새 크기로 짓는 중…」 — 곁의 상태 줄과 같은 글)
    // 635차 SketchUp으로 되돌리기의 진행 막대 하나(<progress max=1>, 이름 「파일을 만들고 다시 읽어 견주는 중…」 — 곁의 상태 줄과 같은 글)
    // 636차 앞판의 줄과 틈 맞추기의 진행 막대 하나(<progress max=1>, 이름 「앞판을 짓는 중…」 — 곁의 상태 줄과 같은 글)
    // 638차 장 안의 선반 · 서랍 · 칸막이의 진행 막대 하나(<progress max=1>, 이름 「가구를 짓는 중…」 — 곁의 상태 줄과 같은 글)
    // 637차 짠 문의 홈과 장부의 진행 막대 하나(<progress max=1>, 이름 「문을 짓는 중…」 — 곁의 상태 줄과 같은 글)
    expect(got).toEqual({ 'src/app/apartview.ts': 1, 'src/app/app.ts': 3, 'src/app/backview.ts': 1, 'src/app/compareview.ts': 1, 'src/app/doorview.ts': 1, 'src/app/dropview.ts': 1, 'src/app/exportmesh.ts': 1, 'src/app/finishview.ts': 1, 'src/app/fitview.ts': 1, 'src/app/frontview.ts': 1, 'src/app/holeview.ts': 1, 'src/app/insideview.ts': 1, 'src/app/lightview.ts': 1, 'src/app/packview.ts': 1, 'src/app/platesview.ts': 1, 'src/app/poolview.ts': 1, 'src/app/resizeview.ts': 1, 'src/app/rowview.ts': 1, 'src/app/runview.ts': 1, 'src/app/sheetsview.ts': 1, 'src/app/topview.ts': 1, 'src/app/versusview.ts': 1, 'src/convert/tool.ts': 1 });
  });
});

describe('345차 (나) 실제 앱', { timeout: 30_000 }, () => {
  it('① 값 위젯 넷의 표(역할·범위·걸음·이름)와 접근 값이 사람이 읽는 꼴(단위·퍼센트, 보이는 값 글과 같음) — 문서 전에도', async () => {
    // 문서를 열기 전(꺼진 단면 막대): 날 수 「500」이 아니라 「50%」
    expect(beforeDoc, '문서 전 단면 막대').toEqual(['500', '50%']);
    a.setPanelOpen(true);
    a.openCamBar();
    a.setSectionAxis('x');
    await settle();
    expect(widgets()).toEqual(WIDGETS);
    const bad: string[] = [...secAgrees('단면 켬'), ...fovAgrees('카메라 띠')];
    if (!/^\d+(?:\.\d)?%$/.test(a.els.secRange.getAttribute('aria-valuetext') ?? '')) bad.push('단면 값 글 꼴');
    // 가르개: 값 글 = 값 + 단위(넓은 화면 px), 범위 안
    const r = a.els.resizer;
    const [now, min, max] = ['aria-valuenow', 'aria-valuemin', 'aria-valuemax'].map((k) => Number(r.getAttribute(k)));
    if (r.hidden || r.getAttribute('aria-valuetext') !== `${now}px` || !(min! <= now! && now! <= max!)) bad.push(`가르개 값 글 「${r.getAttribute('aria-valuetext')}」 ${min}~${now}~${max}`);
    // 진행 막대: 값 글 없이 0~100 aria-valuenow(화면 읽기 프로그램이 퍼센트로 읽음) = 보이는 「단계 · N%」의 N
    const bar = document.querySelector<HTMLElement>('.busy [role=progressbar]')!;
    a.setBusy(SAMPLE_NAME, 0.42, '읽기');
    if (bar.hasAttribute('aria-valuetext') || bar.getAttribute('aria-valuenow') !== '42' || !a.els.busyStage.textContent!.endsWith('· 42%')) bad.push(`진행 막대 ${bar.getAttribute('aria-valuenow')} · 「${a.els.busyStage.textContent}」`);
    a.setBusy(null);
    await settle();
    expect(bad, bad.join('\n')).toEqual([]);
    expect([frameErrors, uncaught]).toEqual([[], []]);
  });

  it('③④ 옮기거나 저절로 바뀔 때 값 글이 그 값으로(실제로 바뀐 속성만 셈), 그동안 알림 칸 글은 그대로', async () => {
    const bad: string[] = [];
    const { secRange: sec, fovRange: fov } = a.els;
    const bar = document.querySelector<HTMLElement>('.busy [role=progressbar]')!;
    const changes = attrWatch({ sec, fov }, 'aria-valuetext');
    const nows = attrWatch({ bar }, 'aria-valuenow');
    const live = liveWatch();
    // 단면: 끌기(input) 다섯
    a.setSectionAxis('x');
    await settle();
    for (const v of [250, 123, 999, 0, 500]) {
      sec.value = String(v);
      sec.dispatchEvent(new Event('input', { bubbles: true }));
      frame();
      bad.push(...secAgrees(`끌기 ${v}`));
    }
    // 시야각: 끌기(input) 넷과 저절로(장면·카메라가 바꾼 시야각) 둘
    a.openCamBar();
    for (const v of [10, 60, 120, 35]) {
      fov.value = String(v);
      fov.dispatchEvent(new Event('input', { bubbles: true }));
      frame();
      bad.push(...fovAgrees(`시야각 끌기 ${v}`));
    }
    for (const deg of [50, 35]) {
      a.viewer!.setCamera({ ...a.viewer!.getCamera(), fovY: (deg * Math.PI) / 180 });
      frame();
      bad.push(...fovAgrees(`카메라 시야각 ${deg}`));
    }
    // 진행 막대: 진척 셋(같은 제목 — 알림 칸 그대로), 숨긴 뒤 새 열기는 0부터(앞 값이 남지 않음)
    const shown = live();
    a.setBusy(SAMPLE_NAME, 0.1, '읽기');
    const live2 = liveWatch();
    for (const f of [0.3, 0.6, 0.9]) a.setBusy(SAMPLE_NAME, f, '읽기');
    a.setBusy(null);
    a.setBusy(SAMPLE_NAME, 0, '읽기');
    if (bar.getAttribute('aria-valuenow') !== '0') bad.push(`새 열기 진행 막대 ${bar.getAttribute('aria-valuenow')} — 앞 값`);
    a.setBusy(null);
    await settle();
    expect(shown, '④ 단면·시야각이 바뀌는 동안 알림 칸').toEqual([]);
    const busyLive = live2().filter((x) => !/busy-title/.test(x));
    expect(busyLive, '④ 진척 동안 알림 칸(덮개 제목 밖)').toEqual([]);
    // 실제로 바뀐 값 글(같은 값을 다시 넣은 것 빼고): 단면 다섯(켤 때 50% → 끌기 25·12.3·99.9·0·50 — 마지막은 처음과 같지만 바뀜으로 셈)·시야각
    const real = changes();
    expect(real.filter((x) => x.startsWith('sec:')).length, real.join('\n')).toBeGreaterThanOrEqual(5);
    expect(real.filter((x) => x.startsWith('fov:')).length, real.join('\n')).toBeGreaterThanOrEqual(5);
    expect(nows(), '진행 막대 값(실제 바뀜)').toEqual(['bar: 42 → 10', 'bar: 10 → 30', 'bar: 30 → 60', 'bar: 60 → 90', 'bar: 90 → 0']);
    // 축·뒤집기·끔·장면 넘김 넷(셋째는 파일 단면 평면, 넷째는 평행 투영 — 시야각 막대 꺼짐)·새 문서
    a.setSectionAxis('y');
    await settle();
    bad.push(...secAgrees('축 y'));
    a.flipSection();
    await settle();
    bad.push(...secAgrees('뒤집기'));
    a.setSectionAxis(null);
    await settle();
    bad.push(...secAgrees('끔'));
    for (let i = 1; i <= 4; i++) {
      a.stepPage(1);
      await until(() => !a.flying, `장면 넘김 ${i}`);
      await settle();
      bad.push(...secAgrees(`장면 넘김 ${i}`));
      if (!a.els.camBar.hidden) bad.push(...fovAgrees(`장면 넘김 ${i}`));
    }
    await a.setDoc(sampleDoc());
    frame();
    await settle();
    bad.push(...secAgrees('새 문서'));
    expect(bad, bad.join('\n')).toEqual([]);
    expect([frameErrors, uncaught]).toEqual([[], []]);
  });

  it('⑤ 화살표·PageUp/Down·Home·End: 단면·시야각 막대(걷는 중 포함)에서 앱 창 키가 가져가지 않고, 기본 걸음의 값으로 앱이 옮김', async () => {
    const bad: string[] = [];
    const { secRange: sec, fovRange: fov } = a.els;
    a.setSectionAxis('z');
    await settle();
    let moved = 0;
    for (const key of KEYS) {
      if (key === 'PageUp' || key === 'Home') sec.value = '500';
      const was = sec.value;
      const { bad: b, to } = keyOn('단면 막대', sec, key);
      bad.push(...b, ...secAgrees(`단면 막대 ${key}`));
      if (Math.round(a.viewer!.section!.t * 1000) !== to) bad.push(`단면 막대 ${key}: 코어 자리 ${a.viewer!.section!.t} ≠ ${to / 1000}`);
      if (String(to) !== was) moved++;
    }
    a.setSectionAxis(null);
    a.openCamBar();
    await settle();
    for (const walking of [false, true]) {
      a.setWalk(walking);
      await settle();
      expect(a.walking, '걷기').toBe(walking);
      for (const key of KEYS) {
        if (key === 'PageUp' || key === 'Home') fov.value = '60';
        frame();
        const was = fov.value;
        const { bad: b, to } = keyOn(`시야각 막대${walking ? '(걷는 중)' : ''}`, fov, key);
        frame();
        bad.push(...b, ...fovAgrees(`시야각 막대 ${key}`));
        if (Math.round(a.viewer!.fov) !== to) bad.push(`시야각 막대 ${key}: 코어 ${a.viewer!.fov} ≠ ${to}`);
        if (String(to) !== was) moved++;
      }
    }
    a.setWalk(false);
    await settle();
    expect(bad, bad.join('\n')).toEqual([]);
    // 헛돌지 않게: 막대 셋 × 키 여덟 가운데 값이 옮긴 것(끝에 닿은 키 빼고)
    expect(moved).toBeGreaterThanOrEqual(18);
    expect([frameErrors, uncaught]).toEqual([[], []]);
  });

  it('② 다섯 언어: 값 글은 같은 수·기호 글(낱말 없음 — 번역층이 옮기지 않음), 이름은 그 언어', async () => {
    const bad: string[] = [];
    a.setPanelOpen(true);
    a.openCamBar();
    a.setSectionAxis('x');
    await settle();
    const els = { sec: a.els.secRange, fov: a.els.fovRange, resizer: a.els.resizer } as const;
    const texts = (): string[] => Object.values(els).map((el) => el.getAttribute('aria-valuetext') ?? '');
    const ko = texts();
    for (const t of ko) if (!/^\d+(?:\.\d+)?(?:%|°|px)$/.test(t)) bad.push(`ko 값 글 꼴 「${t}」`);
    for (const code of CODES) {
      await choose(code);
      const now = texts();
      if (JSON.stringify(now) !== JSON.stringify(ko)) bad.push(`${code} 값 글 ${JSON.stringify(now)} ≠ ${JSON.stringify(ko)}`);
      for (const [k, el] of Object.entries(els)) {
        const name = el.getAttribute('aria-label') ?? '';
        if (!name || (code !== 'ko' && /[가-힣]/.test(name))) bad.push(`${code} ${k} 이름 「${name}」`);
      }
      const bar = document.querySelector<HTMLElement>('.busy [role=progressbar]')!.getAttribute('aria-label') ?? '';
      if (!bar || (code !== 'ko' && /[가-힣]/.test(bar))) bad.push(`${code} 진행 막대 이름 「${bar}」`);
    }
    expect(document.documentElement.lang).toBe('ko');
    expect(bad, bad.join('\n')).toEqual([]);
    expect([frameErrors, uncaught]).toEqual([[], []]);
  });
});
