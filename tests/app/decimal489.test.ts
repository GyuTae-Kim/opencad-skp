// @vitest-environment jsdom
/**
 * 489차: 측정값 칸(VCB)이 화면 언어의 소수 쉼표 글(「2,5」)과 점 소수 글(「2.5」)을 같은 값으로 읽는지 — 실제 앱(SkpViewerApp, vcbtext465 꼴 —
 * 가짜 WebGL2·가짜 그림 틀, 예제 모형)의 칸에 글을 치고 Enter를 눌러 넣기(submitValue)가 받은 값을 본다.
 * 근거(STEP 495 결정과 같은 갈래 — 인용만): 파일이 적은 값은 적힌 그대로, 앱이 만든 수만 화면 언어 꼴이고 복사·칸 글은 묶음 없는 점 소수다.
 * 이 앱의 측정 글·복사 글은 화면 언어와 상관없이 점 소수(236차)라, 칸은 점 소수 글을 어느 언어에서나 소수로 읽어야 하고(독일어 화면의 「2.5」가 2나 25가 되면
 * 앱이 복사한 글을 붙여 넣은 값이 언어마다 달라짐), 묶음 없는 쉼표 하나(「2,5」)도 소수로 읽는다(271차 — 묶음 쉼표·스위스 천 단위 거절 규칙은 그대로).
 * 셈(489차): 표의 꼴 모두 같은 값 — 앱 코드는 바꾸지 않고 가드로 굳힌다. 기대 값은 손으로 셈한 mm·도(parseLength·parseAngle을 부르지 않음).
 * 시험 글의 특수 글자는 모두 이스케이프 글로 쓴다(공용 규칙 15번 — 날 글자 0).
 */
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { FakeGL, fake2d } from '../fakegl/fakegl';
import { skpToScene } from '../../src/index';
import { createDoc, type SkpDoc } from '../../src/app/doc';
import { SAMPLE_NAME, sampleSkpBytes } from '../../src/app/sample';
import { DEFAULT_UNITS, type UnitsDisplay } from '../../src/app/units';
import { SkpViewerApp } from '../../src/app/app';

/** 모형 단위(SketchUp 모형 정보 › 단위) — 단위 없는 수를 읽는 단위 */
const MODELS = {
  mm: DEFAULT_UNITS,
  m: { ...DEFAULT_UNITS, lengthUnit: 'm', lengthPrecision: 3 } as UnitsDisplay,
} as const;
type Model = keyof typeof MODELS;
/** 화면 언어 — de만 소수 쉼표(usesDecimalComma), en·ko는 점 */
type Lang = 'ko' | 'de' | 'en';

/** [꼴, 친 글, 모형 단위, 화면 언어, 받아야 할 mm(손 셈)] */
type LenRow = readonly [name: string, text: string, model: Model, lang: Lang, mm: number];
const LENGTHS: readonly LenRow[] = [
  ['점 소수 — 독일어 화면', '2.5', 'mm', 'de', 2.5],
  ['쉼표 소수 — 독일어 화면', '2,5', 'mm', 'de', 2.5],
  ['점 소수 — 영어 화면', '2.5', 'mm', 'en', 2.5],
  ['쉼표 소수 — 영어 화면', '2,5', 'mm', 'en', 2.5],
  ['점 소수 — 한국어 화면', '2.5', 'mm', 'ko', 2.5],
  ['점 소수 cm — 독일어 화면', '12.5 cm', 'mm', 'de', 125],
  ['쉼표 소수 cm — 독일어 화면', '12,5 cm', 'mm', 'de', 125],
  ['점 소수 m — 독일어 화면', '1.5 m', 'mm', 'de', 1500],
  ['점 소수 — 독일어 화면 · m 모형', '0.25', 'm', 'de', 250],
  ['쉼표 소수 — 독일어 화면 · m 모형', '0,25', 'm', 'de', 250],
  ['앱 측정 글(반올림 표시 · 점 소수) — 독일어 화면', '~ 2.5 mm', 'mm', 'de', 2.5],
];

/** [꼴, 친 글, 화면 언어, 받아야 할 도(손 셈)] */
type AngRow = readonly [name: string, text: string, lang: Lang, deg: number];
const ANGLES: readonly AngRow[] = [
  ['점 소수 — 독일어 화면', '22.5°', 'de', 22.5],
  ['쉼표 소수 — 독일어 화면', '22,5°', 'de', 22.5],
  ['점 소수 — 영어 화면', '22.5', 'en', 22.5],
  ['쉼표 소수 — 영어 화면', '22,5', 'en', 22.5],
];

const close = (got: number | null, want: number): boolean => got !== null && Math.abs(got - want) <= 1e-9 * Math.max(1, Math.abs(want));

// ───────────────────────── 실제 앱(vcbtext465 꼴) ─────────────────────────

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

/** 조건이 설 때까지(마감 5초 — 공용 규칙 13번) */
async function until(ok: () => boolean, what: string): Promise<void> {
  await vi.waitFor(
    () => {
      if (!ok()) throw new Error(what);
    },
    { timeout: 5_000, interval: 5 },
  );
}

/** 시험에서 부르는 앱 안쪽 */
interface Inner {
  doc: SkpDoc | null;
  viewer: { dispose(): void } | null;
  measureTool: { mode: string | null; dispose(): void } | null;
  vcb: { el: HTMLElement; input: HTMLInputElement; editing: boolean; begin(first?: string): void; setLive(text: string): void; setKind(kind: 'length' | 'angle'): void };
  ensureViewer(): Promise<boolean>;
  setDoc(d: SkpDoc): Promise<void>;
  toggleMeasure(on?: boolean): void;
  submitValue(value: number, kind: string): string | null;
}

const SAMPLE = sampleSkpBytes(undefined, (s) => s);
/** 예제 모형 문서(모형 단위만 바꿈 — 앱은 문서를 열 때 칸에 그 단위를 준다) */
const sampleDoc = (model: Model): SkpDoc => {
  const d = createDoc(`${model}-${SAMPLE_NAME}`, SAMPLE.length, { scene: skpToScene(SAMPLE, { name: SAMPLE_NAME, outline: true }), ms: 12 });
  d.units = MODELS[model];
  return d;
};

const undo: (() => void)[] = [];
const uncaught: unknown[] = [];
const onError = (e: Event): void => void uncaught.push((e as ErrorEvent).error ?? (e as PromiseRejectionEvent).reason ?? e);
let a: Inner;
let model: Model | null = null;
/** 넣기(submitValue)가 받은 [값, 종류] — 흉내 넣기는 받은 값만 적고 넣었다고 답한다 */
const got: [number, string][] = [];

/** 칸에서 글쇠를 누른다 — Enter는 브라우저처럼 막히지 않았으면 칸이 든 폼을 제출한다(jsdom은 Enter로 폼을 스스로 제출하지 않는다) */
function key(k: 'Enter' | 'Escape'): void {
  const code = k === 'Enter' ? 13 : 27;
  const ev = new KeyboardEvent('keydown', { key: k, code: k, keyCode: code, bubbles: true, cancelable: true, composed: true });
  a.vcb.input.dispatchEvent(ev);
  if (k === 'Enter' && !ev.defaultPrevented) (a.vcb.el as HTMLFormElement).requestSubmit();
}

/** 그 모형 단위 문서를 열고 줄자를 켠다(이미 그 문서·줄자면 그대로) */
async function ready(m: Model): Promise<void> {
  if (model !== m) {
    if (a.measureTool?.mode) {
      a.toggleMeasure(false);
      await settle();
    }
    await a.setDoc(sampleDoc(m));
    frame();
    await settle();
    model = m;
  }
  if (a.measureTool?.mode !== 'tape') {
    a.toggleMeasure(true);
    await settle();
  }
  expect([a.doc!.units, a.measureTool!.mode], `${m} 모형 · 줄자`).toEqual([MODELS[m], 'tape']);
}

/** 칸에 글을 치고 Enter → 넣기가 받은 [값, 종류](부르지 않았으면 null)·알림 글 */
function type(text: string, lang: Lang): { value: [number, string] | null; calls: number; msg: string } {
  got.length = 0;
  const v = a.vcb;
  const spy = vi.spyOn(a, 'submitValue').mockImplementation((value: number, kind: string) => {
    got.push([value, kind]);
    return null;
  });
  const before = document.documentElement.lang;
  try {
    document.documentElement.lang = lang;
    v.setLive('');
    v.begin('');
    v.input.value = text;
    v.input.dispatchEvent(new InputEvent('input', { bubbles: true, inputType: 'insertText', data: text }));
    key('Enter');
    frame();
    const msg = v.el.querySelector<HTMLElement>('.vcb-msg')!;
    return { value: got.length ? got[0]! : null, calls: got.length, msg: msg.hidden ? '' : (msg.textContent ?? '') };
  } finally {
    spy.mockRestore();
    document.documentElement.lang = before;
    v.begin('');
    key('Escape');
  }
}

describe('489차: 실제 앱 — 측정값 칸이 소수 쉼표 글과 점 소수 글을 언어와 상관없이 같은 값으로 읽음', () => {
  beforeAll(async () => {
    // 앱이 기다리지 않고 받는 조각을 미리 받아 둔다(ci-guard 5 — 모두 맨 위 곁효과 없음)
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
    vi.stubGlobal('matchMedia', (media: string) => ({
      media,
      matches: media === '(prefers-reduced-motion: reduce)',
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
    expect(await a.ensureViewer()).toBe(true);
    await until(() => !!a.measureTool, '측정 도구를 만드는 중');
  });
  afterAll(() => {
    a?.measureTool?.dispose();
    a?.viewer?.dispose();
    document.body.innerHTML = '';
    history.replaceState(null, '', '/');
    for (const f of undo.splice(0).reverse()) f();
    vi.unstubAllGlobals();
    frames.clear();
  });

  it.each(LENGTHS)('길이 %s: %j (%s 모형 · %s 화면) → %d mm로 넣고 알림 없음', async (_name, text, m, lang, mm) => {
    await ready(m);
    const r = type(text, lang);
    expect([r.calls, r.value?.[1], close(r.value?.[0] ?? null, mm), r.msg], `${text} → ${r.value?.[0]}`).toEqual([1, 'length', true, '']);
    expect([frameErrors, uncaught]).toEqual([[], []]);
  });

  it.each(ANGLES)('각도 %s: %j (%s 화면) → %d도로 넣고 알림 없음', async (_name, text, lang, deg) => {
    await ready('mm');
    a.vcb.setKind('angle');
    try {
      const r = type(text, lang);
      expect([r.calls, r.value?.[1], close(r.value?.[0] ?? null, deg), r.msg], `${text} → ${r.value?.[0]}`).toEqual([1, 'angle', true, '']);
    } finally {
      a.vcb.setKind('length');
    }
    expect([frameErrors, uncaught]).toEqual([[], []]);
  });
});
