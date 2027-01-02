// @vitest-environment jsdom
/**
 * 295차: 숫자 칸 경계값 견딤 감사 — 사용자는 숫자 칸에 글자를 치거나 붙여 넣는다(빈 칸·공백만·-0·0·음수·1e309·1e-400·NaN·Infinity·아주 큰 수·소수점 둘·
 * 로캘 쉼표·전각 숫자·단위 글·아주 긴 글). SKP의 숫자 칸(.runtime/r295/progress.md 표 F1~F6): 측정값 칸(줄자 길이 F1·각도기 각도 F2 — units.ts parseLength·parseAngle),
 * 단면 위치·시야각 범위 막대(F3·F4 — 브라우저 값 다듬기), 구성 찾기 칸(F5 — 수도 글로 거름). 그림 저장 크기는 라디오(수 칸 아님 — F6, 셈 밖).
 * 기준: (가) 무한대·NaN·아주 큰 수가 칸을 지나 계산(안내점·안내선·카메라·단면)에 들어가 멈춤·던짐·빈 화면이 되지 않는다(덧그림 속성에 NaN·Infinity 없음),
 * (나) 0·빈 칸이 뜻 없는 칸에서 조용히 받아들여지지 않는다(말풍선·aria-invalid), (다) 로캘 쉼표·전각 숫자·앞뒤 공백·단위 글처럼 뜻이 분명한 꼴을 버리거나
 * 틀리게 읽지 않는다, (라) 칸을 떠난 뒤(Enter) 칸에 보이는 값이 앱이 쓰는 값이다, (마) 아주 긴 글이 칸 밖(알림·저장소)으로 그대로 가지 않고 앱이 느려지지 않는다.
 * (A2) 294차 패널 가르개 화살표 되풀이의 크기 저장(멈춘 뒤 0.3초 시계)은 그 안에 탭이 숨거나 떠나도(visibilitychange hidden — 떠날 때는 pagehide 앞) 한 번 쓴다.
 * 고친 것: (다) 전각 ASCII 꼴(숫자·마침표·쉼표·빼기·단위 글자 — U+FF01~FF5E)을 측정값 칸이 읽지 못하던 것(units.ts signed 한 곳),
 * (A2) 되풀이가 멈춘 뒤 0.3초 안에 탭을 숨기거나 닫으면 가르개 크기가 첫 누름 크기로 남던 것(조이스틱의 숨김 듣기 하나에 앱 부름 — 새 듣개 없음).
 * 실제 앱(가짜 WebGL2·가짜 그림 틀, 예제 모형 — keyrepeat294 꼴), 시계는 가짜(앱이 거는 시계만), 진짜 시계 기다림은 조건과 마감 시간(공용 규칙 13번).
 * 시험 글의 특수 글자는 이스케이프 글로(공용 규칙 15번). 파일 끝에 가짜 시계·감시·바꾼 속성을 되돌린다(공용 규칙 18·19번). 어긴 것은 목록 전체를 메시지로
 */
import { readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { FakeGL, fake2d } from '../fakegl/fakegl';
import { skpToScene } from '../../src/index';
import { createDoc, type SkpDoc } from '../../src/app/doc';
import { SAMPLE_NAME, sampleSkpBytes } from '../../src/app/sample';
import { SkpViewerApp } from '../../src/app/app';
import { applyMessage, protractorResult, tapeResult } from '../../src/app/measure';
import { formatAngle, formatLength, mmPerSceneUnit, parseAngle, parseLength, usesDecimalComma } from '../../src/app/units';
import { LAYOUT_KEY } from '../../src/app/layout';

const ROOT = resolve(__dirname, '../..');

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

/** 다시 그리기를 기다린다(진짜 시계): DOM이 매크로 작업 네 차례 잇달아 조용할 때까지, 마감 5초(공용 규칙 13번) */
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
      frame();
      quiet = changed ? 0 : quiet + 1;
    }
  } finally {
    watch.disconnect();
  }
}

/** 조건이 설 때까지(진짜 시계 — 마감 5초, 공용 규칙 13번) */
async function until(ok: () => boolean, what: string): Promise<void> {
  await vi.waitFor(
    () => {
      frame();
      if (!ok()) throw new Error(what);
    },
    { timeout: 5_000, interval: 5 },
  );
}

/**
 * 350차(공용 규칙 13번 — 고정 200 ms 대신): 찾기 칸 input 뒤 미룬 다시 그리기(infotab.ts searchBox 120 ms)가 돌 때까지(진짜 시계, 마감 3초 — keyrepeat294와 같은 꼴).
 * 다시 그리기는 늘 찾은 수 칸(.search-note)의 aria-live를 다시 쓰고 칸 글이 비면 숨기므로 숨김이 지금 칸 글과 맞는 바뀜을 본다. input을 보낸 바로 뒤에 부른다
 */
function refilled(box: HTMLInputElement): Promise<void> {
  const note = box.closest('.search-box')?.parentElement?.querySelector<HTMLElement>('.search-note');
  expect(note, '찾은 수 칸').toBeTruthy();
  return new Promise((done, fail) => {
    const watch = new MutationObserver(() => {
      if (note!.hidden !== !box.value) return;
      clearTimeout(end);
      watch.disconnect();
      done();
    });
    const end = setTimeout(() => {
      watch.disconnect();
      fail(new Error('찾기 칸 미룬 다시 그리기가 3초 안에 돌지 않음'));
    }, 3_000);
    watch.observe(note!, { attributes: true, attributeFilter: ['aria-live'] });
  });
}

/** 가짜 시계(앱이 거는 시계만 — 그림 틀은 위 가짜, performance.now는 진짜라 걸린 시간을 잰다) */
const fakeClock = (): void => void vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'setInterval', 'clearInterval'] });

interface Tool {
  mode: string | null;
  result: { kind: string; distance?: number; angle?: number } | null;
  guidePts: number[][];
  guideLns: { point: number[]; dir: number[] }[];
  setResult(r: unknown): void;
  dispose(): void;
}
interface Viewer {
  canvas: HTMLCanvasElement;
  fov: number;
  setSectionPosition(t: number): void;
  getCamera(): Record<string, unknown>;
  dispose(): void;
}
/** 시험에서 부르는 앱 안쪽 */
interface Inner {
  doc: SkpDoc | null;
  viewer: Viewer | null;
  measureTool: Tool | null;
  layout: { panelWidth?: number; sheet?: number };
  vcb: { el: HTMLFormElement; input: HTMLInputElement; kind: string; editing: boolean; begin(first?: string): void };
  els: { resizer: HTMLElement };
  ensureViewer(): Promise<boolean>;
  setDoc(d: SkpDoc): Promise<void>;
  toggleMeasure(on?: boolean): void;
  toggleProtractor(on?: boolean): void;
  submitValue(value: number, kind: string): string | null;
}

const SAMPLE = sampleSkpBytes(undefined, (s) => s);
const sampleDoc = (): SkpDoc => createDoc(SAMPLE_NAME, SAMPLE.length, { scene: skpToScene(SAMPLE, { name: SAMPLE_NAME, outline: true }), ms: 12 });

const undo: (() => void)[] = [];
const uncaught: unknown[] = [];
const onError = (e: Event): void => void uncaught.push((e as ErrorEvent).error ?? (e as PromiseRejectionEvent).reason ?? e);
let a: Inner;

/** 로그·메시지에 넣는 글(특수 글자는 이스케이프 꼴, 긴 글은 앞만) */
const esc = (t: string): string => {
  const e = (t.length > 24 ? t.slice(0, 8) : t).replace(/[^\x20-\x7e가-힣·]/g, (c) => `\\u${c.charCodeAt(0).toString(16).padStart(4, '0')}`);
  return t.length > 24 ? `${e}...(${t.length}자)` : `「${e}」`;
};

/** 아주 긴 글(수천 자 붙여넣기) — 수만 · 수 뒤 꼬리(읽기 정규식 되짚기가 가장 긴 꼴, 271차 표) */
const LONG = 5_000;
const LONG_DIGITS = '1'.repeat(LONG);
const LONG_TAIL = `${'1'.repeat(LONG - 1)}!`;
/** 긴 글이 그대로 담겼는지 볼 조각 */
const LONG_MARK = '1'.repeat(200);

/** 값 꼴: [이름, 친 글, 줄자 뜻, 각도기 뜻] — 뜻 = 같은 값을 뜻하는 ASCII 글, null = 거절(못 읽은 값 글), 'empty' = 친 것 없음 글, 'zero' = 0이 아닌 값 글 */
type Meaning = string | null | 'empty' | 'zero';
const VALUES: readonly (readonly [name: string, text: string, length: Meaning, angle: Meaning])[] = [
  ['빈 칸', '', 'empty', 'empty'],
  ['공백만', '   ', 'empty', 'empty'],
  ['-0', '-0', 'zero', 'zero'],
  ['0', '0', 'zero', 'zero'],
  ['음수(반대쪽 — 설계)', '-300', '-300', '-300'],
  ['1e309', '1e309', null, null],
  ['1e-400', '1e-400', null, null],
  ['NaN', 'NaN', null, null],
  ['Infinity', 'Infinity', null, null],
  ['아주 큰 수', '99999999999', '99999999999', null],
  ['소수점 둘', '1.2.3', null, null],
  ['로캘 쉼표', '1,5', '1.5', '1.5'],
  ['전각 숫자·마침표', String.fromCharCode(0xff11, 0xff12, 0xff0e, 0xff15), '12.5', '12.5'],
  ['전각 빼기·단위', String.fromCharCode(0xff0d, 0xff11, 0xff12, 0xff4d, 0xff4d), '-12mm', null],
  ['전각 쉼표', String.fromCharCode(0xff11, 0xff0c, 0xff15), '1.5', '1.5'],
  ['단위 글', '12mm', '12mm', null],
  ['피트인치', "5'6\"", "5'6\"", null],
  ['앞뒤 공백', '  1200\t', '1200', '1200'],
  ['아주 긴 글(수)', LONG_DIGITS, null, null],
  ['아주 긴 글(꼬리)', LONG_TAIL, null, null],
];

/** 문서 안 덧그림·라벨의 속성에 NaN·Infinity가 있는 요소 수(계산이 칸을 지나 그림에 샌 흔적) */
function nanAttrs(): number {
  let n = 0;
  for (const el of document.querySelectorAll('svg *, [style]'))
    for (const at of el.attributes) if (/NaN|Infinity/.test(at.value)) n++;
  return n;
}

/** 탭 숨김(visibilitychange hidden — 사건 동안만 hidden, keyrepeat294 꼴) */
function hide(): void {
  Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => 'hidden' });
  try {
    document.dispatchEvent(new Event('visibilitychange'));
  } finally {
    Reflect.deleteProperty(document, 'visibilityState');
  }
}

/** 차수 기록(NUMEDGE295_REPORT에 .runtime 경로를 줄 때만 — CI는 쓰지 않음) */
const report: string[] = [];

describe('295차: 실제 앱 — 숫자 칸 경계값', () => {
  beforeAll(async () => {
    // 앱이 기다리지 않고 받는 조각을 미리 받아 둔다(ci-guard 5 — 모두 맨 위 곁효과 없음, keyrepeat294와 같은 목록)
    await (await import('../../src/app/panel')).loadPanelTabs();
    for (const m of [import('../../src/app/measure'), import('../../src/app/dimmarks'), import('../../src/app/release'), import('../../src/app/attrview'), import('../../src/app/exporter'), import('../../src/app/shortcuts')]) await m;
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
    localStorage.clear();
    history.replaceState(null, '', '/opencad-skp/');
    const root = document.body.appendChild(document.createElement('div'));
    root.id = 'app';
    const app = new SkpViewerApp(root);
    app.mount();
    a = app as unknown as Inner;
    expect(await a.ensureViewer()).toBe(true);
    // 3D 보기 크기(jsdom 캔버스는 0 — 측정 도구 덧그림 틀이 없으면 그리지 않는다, keyrepeat294 꼴)
    const cv = a.viewer!.canvas;
    Object.defineProperty(cv, 'clientWidth', { configurable: true, get: () => 800 });
    Object.defineProperty(cv, 'clientHeight', { configurable: true, get: () => 600 });
    undo.push(() => {
      Reflect.deleteProperty(cv, 'clientWidth');
      Reflect.deleteProperty(cv, 'clientHeight');
    });
    await until(() => !!a.measureTool, '측정 도구를 만드는 중');
    await a.setDoc(sampleDoc());
    frame();
    await settle();
  });
  afterAll(() => {
    const out = process.env.NUMEDGE295_REPORT;
    if (out) writeFileSync(out, `${report.join('\n')}\n`);
    // 파일 끝 정리(ci-guard 18·19): 가짜 시계·감시를 되돌리고 측정 도구·뷰어를 거두고 문서·저장소를 비운다
    vi.useRealTimers();
    vi.restoreAllMocks();
    a?.measureTool?.dispose();
    a?.viewer?.dispose();
    document.body.innerHTML = '';
    document.documentElement.lang = 'ko';
    localStorage.clear();
    history.replaceState(null, '', '/');
    for (const f of undo.splice(0).reverse()) f();
    vi.unstubAllGlobals();
    frames.clear();
  });

  it('F1·F2 측정값 칸(줄자 길이·각도기 각도): 값마다 input·change·Enter — 계산이 끝나고 칸·말풍선·aria-invalid·앱이 쓰는 값·저장소가 기준대로(한국어·독일어 화면)', async () => {
    const bad: string[] = [];
    const set = vi.spyOn(Storage.prototype, 'setItem');
    const submit = vi.spyOn(a, 'submitValue');
    const v = a.vcb;
    const msgEl = v.el.querySelector<HTMLElement>('.vcb-msg')!;
    const units = a.doc!.units;
    const mmPer = mmPerSceneUnit(a.doc!.scene.units);
    try {
      for (const kind of ['length', 'angle'] as const) {
        // 도구를 새로 켜고 다 잰 결과를 둔다(넣기는 그 결과의 방향 — 커서 없는 손가락 기기 꼴)
        a.toggleMeasure(false);
        if (kind === 'length') a.toggleMeasure(true);
        else a.toggleProtractor(true);
        await until(() => a.measureTool?.mode === (kind === 'length' ? 'tape' : 'protractor'), '도구');
        const tool = a.measureTool!;
        tool.setResult(kind === 'length' ? tapeResult([0, 0, 0], [1000, 0, 0]) : protractorResult([0, 0, 0], [1000, 0, 0], [0, 1000, 0], [0, 0, 1]));
        // 밖에서 둔 결과는 다시 그리기를 부르지 않는다 — 덧그림 틀 하나를 불러 측정값 칸이 지금 값(결과)을 받게 한다
        (a as unknown as { overlay: { invalidate(): void } }).overlay.invalidate();
        await until(() => v.kind === kind && !!v.input.value, `측정값 칸 ${kind}`);
        // 못 읽은 값·친 것 없음 글(코드에서 — 손으로 세지 않음)
        const put = (text: string): { called: boolean; value: number | null; ret: string | null; msg: string; shown: string; invalid: string | null; editing: boolean; ms: number } => {
          submit.mockClear();
          v.begin('');
          v.input.value = text;
          v.input.dispatchEvent(new InputEvent('input', { bubbles: true, inputType: 'insertFromPaste' }));
          v.input.dispatchEvent(new Event('change', { bubbles: true }));
          const t0 = performance.now();
          const e = new KeyboardEvent('keydown', { key: 'Enter', code: 'Enter', bubbles: true, cancelable: true, composed: true });
          v.input.dispatchEvent(e);
          // jsdom이 하지 않는 브라우저 기본 동작: 한 줄 칸 Enter 암묵 제출(막히지 않았을 때만)
          if (!e.defaultPrevented) v.el.requestSubmit();
          const ms = performance.now() - t0;
          frame();
          frame();
          const c = submit.mock.calls[0];
          return {
            called: !!c,
            value: c ? (c[0] as number) : null,
            ret: c ? ((submit.mock.results[0]?.value as string | null) ?? null) : null,
            msg: msgEl.hidden ? '' : (msgEl.textContent ?? ''),
            shown: v.input.value,
            invalid: v.input.getAttribute('aria-invalid'),
            editing: v.editing,
            ms,
          };
        };
        const badMsg = put('abc').msg;
        const emptyMsg = put('').msg;
        if (!badMsg || !emptyMsg) bad.push(`${kind}: 못 읽은 값·친 것 없음 글을 찾지 못함(「${badMsg}」·「${emptyMsg}」)`);
        const zeroMsg = applyMessage('zero', kind === 'angle');
        fakeClock();
        try {
          for (const lang of ['ko', 'de'] as const) {
            document.documentElement.lang = lang;
            const comma = usesDecimalComma(lang);
            for (const [name, text, lm, am] of VALUES) {
              const meaning = kind === 'length' ? lm : am;
              const r = put(text);
              // 계산이 끝나는지: 앱이 건 시계를 2초 흘리고 그림 틀을 돌린다(던짐은 끝에 모아 봄)
              await vi.advanceTimersByTimeAsync(2_000);
              frame();
              const where = `${kind} ${lang} ${name} ${esc(text)}`;
              const want = meaning === null || meaning === 'empty' || meaning === 'zero' ? null : kind === 'length' ? parseLength(meaning, units, comma) : parseAngle(meaning, comma);
              const res = tool.result;
              const live = !res ? '' : kind === 'length' ? formatLength((res.distance ?? NaN) * mmPer, units) : formatAngle(res.angle ?? NaN, units);
              report.push(`${where} | 넣기 ${r.called ? (r.ret === null ? `받음 ${r.value}` : `거절(넣기) ${r.ret}`) : '거절(칸)'} | 말풍선 ${r.msg || '없음'} | aria-invalid ${r.invalid} | 칸 ${esc(r.shown)} | ${r.ms.toFixed(1)} ms`);
              if (r.ms > 1_000) bad.push(`(마) ${where}: 넣기 ${r.ms.toFixed(0)} ms — 느림`);
              if (r.msg.includes(LONG_MARK) || r.msg.length > 300) bad.push(`(마) ${where}: 말풍선이 친 글을 담음(${r.msg.length}자)`);
              if (meaning === 'empty' || meaning === 'zero' || meaning === null) {
                const m = meaning === 'empty' ? emptyMsg : meaning === 'zero' ? zeroMsg : badMsg;
                if (r.called && r.ret === null) bad.push(`(${meaning === null ? '가' : '나'}) ${where}: 받으면 안 되는 값을 넣음(${r.value})`);
                if (r.msg !== m) bad.push(`(나) ${where}: 말풍선 「${esc(r.msg)}」 — 「${m}」이어야`);
                if (r.invalid !== 'true') bad.push(`(나) ${where}: aria-invalid ${r.invalid}`);
                if (r.shown !== text || !r.editing) bad.push(`(나) ${where}: 친 글이 칸에 남아 다시 칠 수 있어야(칸 ${esc(r.shown)} · 입력 중 ${r.editing})`);
              } else {
                if (!r.called || r.ret !== null) bad.push(`(다) ${where}: 뜻이 분명한 꼴(「${meaning}」 = ${want})을 버림(${r.called ? `넣기 거절 ${r.ret}` : `칸 거절 「${r.msg}」`})`);
                else {
                  if (r.value !== want) bad.push(`(다) ${where}: ${r.value}로 읽음 — ${want}이어야`);
                  if (!Number.isFinite(r.value)) bad.push(`(가) ${where}: 유한하지 않은 값 ${r.value}`);
                  if (r.msg || r.invalid !== null) bad.push(`(라) ${where}: 넣은 뒤에도 말풍선 「${r.msg}」·aria-invalid ${r.invalid}`);
                  if (r.editing || r.shown !== live) bad.push(`(라) ${where}: 넣은 뒤 칸 ${esc(r.shown)} ≠ 앱이 쓰는 값 「${live}」(입력 중 ${r.editing})`);
                  if (kind === 'length' && Math.abs((res?.distance ?? NaN) * mmPer - Math.abs(want!)) > 1e-9 * Math.max(1, Math.abs(want!))) bad.push(`(라) ${where}: 결과 거리 ${(res?.distance ?? NaN) * mmPer} mm ≠ 넣은 ${want}`);
                }
              }
            }
          }
        } finally {
          vi.useRealTimers();
          document.documentElement.lang = 'ko';
        }
        // (가) 넣은 안내가 모두 유한하고 덧그림에 NaN·Infinity가 없다
        const coords = [...tool.guidePts.flat(), ...tool.guideLns.flatMap((l) => [...l.point, ...l.dir])];
        if (!coords.every(Number.isFinite)) bad.push(`(가) ${kind}: 유한하지 않은 안내 좌표 ${coords.filter((x) => !Number.isFinite(x)).length}`);
        await settle();
        if (nanAttrs()) bad.push(`(가) ${kind}: 덧그림·라벨 속성의 NaN·Infinity ${nanAttrs()}`);
        a.toggleMeasure(false);
        await settle();
      }
      // (마) 저장소에 긴 글이 그대로 가지 않는다(넣기·안내 저장 모두)
      for (const c of set.mock.calls) if (String(c[1]).includes(LONG_MARK)) bad.push(`(마) 저장소 ${String(c[0])}에 친 긴 글이 그대로`);
    } finally {
      set.mockRestore();
      submit.mockRestore();
      vi.useRealTimers();
    }
    expect(bad, bad.join('\n')).toEqual([]);
    expect([frameErrors, uncaught]).toEqual([[], []]);
  });

  it('F3·F4 범위 막대(단면 위치·시야각): 값마다 input·change — 브라우저 값 다듬기로 앱이 받는 수는 늘 유한·범위 안이고 막대가 보이는 값이 앱이 쓰는 값', async () => {
    const bad: string[] = [];
    const v = a.viewer!;
    const sec = document.querySelector<HTMLInputElement>('.sec-range')!;
    const fov = document.querySelector<HTMLInputElement>('.fov-range')!;
    expect([!!sec, !!fov], '범위 막대 둘').toEqual([true, true]);
    const pos = vi.spyOn(v, 'setSectionPosition');
    fakeClock();
    try {
      for (const [name, text] of VALUES) {
        for (const [el, what] of [
          [sec, '단면 위치'],
          [fov, '시야각'],
        ] as const) {
          pos.mockClear();
          const t0 = performance.now();
          el.value = text;
          el.dispatchEvent(new Event('input', { bubbles: true }));
          el.dispatchEvent(new Event('change', { bubbles: true }));
          await vi.advanceTimersByTimeAsync(500);
          frame();
          const ms = performance.now() - t0;
          const where = `${what} ${name} ${esc(text)} → 막대 ${el.value}`;
          if (ms > 1_000) bad.push(`(마) ${where}: ${ms.toFixed(0)} ms`);
          if (el === sec) {
            const got = pos.mock.calls.at(-1)?.[0];
            if (typeof got !== 'number' || !Number.isFinite(got) || got < 0 || got > 1) bad.push(`(가) ${where}: 앱이 단면 위치 ${got}을 넘김`);
            else if (got !== Number(el.value) / 1000) bad.push(`(라) ${where}: 막대 ${el.value} ≠ 앱이 쓰는 ${got}`);
            report.push(`${where} | 단면 ${got}`);
          } else {
            const f = v.fov;
            if (!Number.isFinite(f) || f < 10 - 1e-9 || f > 120 + 1e-9) bad.push(`(가) ${where}: 시야각 ${f}`);
            else if (Math.round(f) !== Number(el.value)) bad.push(`(라) ${where}: 막대 ${el.value} ≠ 앱 시야각 ${f}`);
            const cam = JSON.stringify(v.getCamera());
            if (/null|NaN|Infinity/.test(cam)) bad.push(`(가) ${where}: 카메라 ${cam.slice(0, 120)}`);
            report.push(`${where} | 시야각 ${f}`);
          }
        }
      }
    } finally {
      vi.useRealTimers();
      pos.mockRestore();
    }
    await settle();
    expect(bad, bad.join('\n')).toEqual([]);
    expect([frameErrors, uncaught]).toEqual([[], []]);
  });

  it('F5 구성 찾기 칸: 수·긴 글을 쳐도 칸 값 = 앱이 거르는 글, 찾은 수 글은 친 글을 담지 않고 저장소에 쓰지 않으며 느려지지 않는다', async () => {
    const bad: string[] = [];
    document.querySelector<HTMLButtonElement>('#ptab-outline')?.click();
    await settle();
    const box = (): HTMLInputElement | null => document.querySelector<HTMLInputElement>('#outline-search');
    expect(box(), '구성 찾기 칸').toBeTruthy();
    const set = vi.spyOn(Storage.prototype, 'setItem');
    let cleared: Promise<void> | undefined;
    fakeClock();
    try {
      for (const [name, text] of VALUES) {
        const t0 = performance.now();
        box()!.value = text;
        box()!.dispatchEvent(new Event('input', { bubbles: true }));
        box()!.dispatchEvent(new Event('change', { bubbles: true }));
        await vi.advanceTimersByTimeAsync(1_500);
        frame();
        const ms = performance.now() - t0;
        const where = `찾기 ${name} ${esc(text)}`;
        // 찾은 수 글은 찾기 칸과 같은 마디(infotab.ts section — 찾기 칸·풀이·찾은 수·목록)
        const note = box()?.closest('.search-box')?.parentElement?.querySelector<HTMLElement>('.search-note');
        const said = note && !note.hidden ? (note.textContent ?? '') : '';
        report.push(`${where} | 찾은 수 ${said ? esc(said) : '숨김'} | ${ms.toFixed(1)} ms`);
        if (a.doc!.outlineQuery !== box()!.value) bad.push(`(라) ${where}: 칸 ${esc(box()!.value)} ≠ 앱이 거르는 글 ${esc(a.doc!.outlineQuery)}`);
        if (said.includes(LONG_MARK) || said.length > 200) bad.push(`(마) ${where}: 찾은 수 글이 친 글을 담음(${said.length}자)`);
        if (ms > 1_000) bad.push(`(마) ${where}: ${ms.toFixed(0)} ms`);
      }
      for (const c of set.mock.calls) if (String(c[1]).includes(LONG_MARK)) bad.push(`(마) 찾기: 저장소 ${String(c[0])}에 친 긴 글`);
    } finally {
      vi.useRealTimers();
      set.mockRestore();
      const b = box();
      if (b) {
        b.value = '';
        b.dispatchEvent(new Event('input', { bubbles: true }));
        cleared = refilled(b);
      }
    }
    await cleared;
    await settle();
    expect(bad, bad.join('\n')).toEqual([]);
    expect([frameErrors, uncaught]).toEqual([[], []]);
  });

  it('(A2) 패널 가르개 화살표 되풀이가 멈춘 뒤 0.3초 안에 탭이 숨거나(visibilitychange hidden) 떠나면(hidden 뒤 pagehide) 그때 크기를 곧바로 한 번 쓴다', async () => {
    const bad: string[] = [];
    const rz = a.els.resizer;
    const stored = (): number | undefined => ((JSON.parse(localStorage.getItem(LAYOUT_KEY) ?? 'null') ?? {}) as { panelWidth?: number }).panelWidth;
    for (const how of ['hidden', 'hidden+pagehide'] as const) {
      const set = vi.spyOn(Storage.prototype, 'setItem');
      const writes = (): number => set.mock.calls.filter((c) => c[0] === LAYOUT_KEY).length;
      fakeClock();
      try {
        rz.focus();
        const key = (repeat: boolean): void => void rz.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowLeft', code: 'ArrowLeft', repeat, bubbles: true, cancelable: true, composed: true }));
        key(false);
        await vi.advanceTimersByTimeAsync(33);
        for (let i = 0; i < 10; i++) {
          key(true);
          await vi.advanceTimersByTimeAsync(33);
        }
        rz.dispatchEvent(new KeyboardEvent('keyup', { key: 'ArrowLeft', code: 'ArrowLeft', bubbles: true, cancelable: true, composed: true }));
        set.mockClear();
        // 멈춘 뒤 0.1초(시계 0.3초 안)에 숨기·떠나기
        await vi.advanceTimersByTimeAsync(100);
        hide();
        if (how === 'hidden+pagehide') window.dispatchEvent(new Event('pagehide'));
        const atLeave = writes();
        const kept = stored();
        if (atLeave !== 1) bad.push(`(A2) ${how}: 숨거나 떠날 때 크기 쓰기 ${atLeave}번 — 곧바로 한 번이어야(닫히는 탭은 시계가 더 돌지 않는다)`);
        if (kept !== a.layout.panelWidth) bad.push(`(A2) ${how}: 그때 저장된 폭 ${kept} ≠ 화면 ${a.layout.panelWidth}(첫 누름 크기로 남음)`);
        await vi.advanceTimersByTimeAsync(1_000);
        if (writes() !== 1) bad.push(`(A2) ${how}: 0.3초 시계까지 합한 쓰기 ${writes()}번 — 한 번이어야`);
        report.push(`가르개 ← 되풀이 뒤 ${how}: 떠날 때 쓰기 ${atLeave} · 1초 뒤까지 ${writes()} · 저장 폭 ${kept} · 화면 ${a.layout.panelWidth}`);
      } finally {
        vi.useRealTimers();
        set.mockRestore();
      }
    }
    // 미룬 것이 없으면 숨어도 쓰지 않는다(숨김마다 쓰지 않게)
    const set = vi.spyOn(Storage.prototype, 'setItem');
    try {
      hide();
      if (set.mock.calls.some((c) => c[0] === LAYOUT_KEY)) bad.push('(A2) 미룬 크기가 없는데 숨김에 크기를 씀');
    } finally {
      set.mockRestore();
    }
    expect(bad, bad.join('\n')).toEqual([]);
    expect([frameErrors, uncaught]).toEqual([[], []]);
  });
});

describe('295차: 정적 글 — 숫자 칸 목록·떠날 때 듣개', () => {
  const src = (p: string): string => readFileSync(join(ROOT, 'src/app', p), 'utf8');
  const all = readdirSync(join(ROOT, 'src/app'))
    .filter((f) => f.endsWith('.ts'))
    .map((f) => src(f))
    .join('\n');
  it('숫자를 받는 칸은 표 F1~F5 그대로다(새 칸이 생기면 이 감사의 값 꼴로 다시 본다): number 0 · range 3(589차 조립 그림의 떨어뜨리기 막대 — 0~100의 정수만) · text 72(638차 선반의 높이와 칸의 폭 — 값 꼴은 insideview638이 봄, 637차 짠 문의 홈과 장부 — 값 꼴은 doors637이 봄, 636차 앞판의 틈과 한계 — 값 꼴은 front636이 봄, 634차 이어진 장의 폭 — 값 꼴은 row634가 봄, 633차 위에서 놓는 기구의 길이와 이름 — 값 꼴은 drop633이 봄, 632차 가구 속의 조명의 값과 이름 — 값 꼴은 light632가 봄, 631차 벽에 다는 고정의 값과 이름, 각재의 자리 — 값 꼴은 hang631이 봄, 630차 가전의 크기와 이름 — 값 꼴은 niche630이 봄, 627차 원판과 이음의 한도, 이음의 자리 — 값 꼴은 topview627이 봄, 625차 구멍의 길이와 서랍과 레일의 수, 레일의 이름 — 값 꼴은 holeview625와 railview625가 봄, 624차 라우터 프로그램의 값 — 값 꼴은 routeview624가 봄, 623차 문의 경첩과 쇼바의 수와 쇼바의 이름 — 값 꼴은 hingeview623이 봄, 622차 칠하기의 수와 도료의 이름, 끼울 공정의 이름 — 값 꼴은 paintview622와 leadview620이 봄, 621차 다시 살 철물의 수 — 값 꼴은 remakeview621이 봄, 620차 공정 시간과 납기의 수 — 값 꼴은 leadview620이 봄, 619차 판마다의 몰린 무게와 그 자리, 더할 단계의 이름, 618차 처짐과 넘어짐의 재질마다의 값과 판마다의 무게 — 값 꼴은 checks604가 봄, 617차 우리 장으로 벽 채우기의 길이와 이름 — 값 꼴은 runview617이 봄, 616차 재질의 그림이 덮는 크기, 현장에서 잰 길이와 벽의 이름 — 값 꼴은 fitview616이 봄, 615차 마감 바꿔 보기의 이름과 재료의 값 · 금액, 제안서의 제목과 이름 — 값 꼴은 finishview615가 봄, 614차 크기를 바꾼 가구의 크기와 표 — 값 꼴은 resizeview614가 봄, 613차 철물 구멍의 틀의 이름과 구멍마다의 수 — 값 꼴은 setsview613이 봄, 612차 켜는 차례의 톱의 한계와 겹칠 장수 — 값 꼴은 sawview612가 봄, 611차 무늬를 이을 묶음의 문짝 사이와 더할 부품 번호 — 값 꼴은 matchview611이 봄, 610차 가진 재료와 발주의 이름 · 수 · 길이 · 값 — 값 꼴은 stockview610이 봄, 609차 여러 현장의 이름 · 벌 수 · 원판 값 — 값 꼴은 poolview609가 봄, 608차 설치도의 문의 크기 — 값 꼴은 installview608이 봄, 607차 현장의 이름 — 수가 아니라 글만 받는다, 606차 포장과 출고의 한계와 밀도 — 값 꼴은 loadview606이 봄, 605차 견적서의 값 — 값 꼴은 quoteview605가 봄, 604차 만들기 전 점검의 값 — 값 꼴은 checks604가 봄, 601차 작업장 화면의 이름표의 번호 — 값 꼴은 shopview601이 봄, 600차 도면 한 벌의 글과 축척 직접 넣기 — 값 꼴은 printscale561 parseScale과 sheetsview600이 봄, 599차 재단 의뢰표 — 수가 아니라 글만 받는다, 598차 재료비의 값 — 값 꼴은 cost598이 봄, 595차 이미 자른 개수 — 값 꼴은 redo595가 봄, 592차 가구 번호와 넣을 가구 번호 — 값 꼴은 apart589가 봄, 측정값 칸, 561차 축척 직접 넣기 — 값 꼴은 printscale561이 봄, 565차 재단 배치 칸 — 값 꼴은 platesview563이 봄, 571차 이름표 용지 칸 — 값 꼴은 joinview571이 봄, 575차 테이프 두께 — 값 꼴은 thick575가 봄, 579차 각재 자르기 칸 — 값 꼴은 bars579가 봄, 588차 가공 도면의 번호 칸 — 값 꼴은 draws588이 봄) · 찾기 search 1', () => {
    const count = (re: RegExp): number => all.match(re)?.length ?? 0;
    expect([count(/type: 'number'/g), count(/type: 'range'/g), count(/type: 'text'/g), count(/type: 'search'/g)]).toEqual([0, 3, 72, 1]);
  });
  it('(A2) 새 듣개 없이: 앱의 pagehide 듣개 0 · 숨김 듣기는 조이스틱·알림 칸·장면 재생 한 자리씩 그대로(hiddentab286·listeners254 표)', () => {
    const n = (p: string, ev: string): number => src(p).split(`addEventListener('${ev}'`).length - 1;
    expect([n('app.ts', 'pagehide'), n('app.ts', 'visibilitychange'), n('joystick.ts', 'visibilitychange'), n('flash.ts', 'visibilitychange')]).toEqual([0, 1, 1, 1]);
  });
});
