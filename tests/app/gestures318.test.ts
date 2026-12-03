// @vitest-environment jsdom
/**
 * 318차: 한 손가락·한 번 누름으로 다 되는지 감사(WCAG 2.5.1 몸짓·2.5.4 움직임 작동 — NC 304·STEP 315·DWG 426차와 같은 주제).
 * 한 손만 쓰거나 손 떨림·보조 기구(스타일러스 하나·스위치·머리 마우스)를 쓰는 사람은 두 손가락 집기·벌리기·길 그리기를 못 한다.
 * (가) 여러 손가락 몸짓으로만 되는 일마다 한 손가락·한 번 누름 길이 화면에 있다(휴대폰에는 키보드가 없다), (나) 쓸어 넘기기로만 되는 일 0,
 * (다) 기기 움직임(DeviceMotion·DeviceOrientation) 듣기 0, (라) 그 길은 이름 있는 메뉴 항목·단추이고 손가락 과녁, (마) 다섯 언어, (바) 몸짓은 그대로(길을 덧붙임).
 * 끌기 자체(둘러보기·걷기 고개·정밀 조준·가르개·범위 칸)는 2.5.7 차수(239차) 판정을 따른다.
 * 고친 것(.runtime/r318/progress.md 표 G1): 휴대폰에서 3D 보기 확대·축소가 두 손가락 집기뿐이었다(휠·Ctrl+휠이 없다) — 표준 뷰 메뉴 끝에 「확대」·「축소」
 * (코어 zoomBy 0.8·1.25 — 대상점 둘레 거리만, 방향·대상점 그대로). 첫 화면 JS 여유가 없어 메뉴 항목 만들기째 늦게 받는 장면 카메라 조각(scenecam.ts)으로 옮겼다.
 * 실제 앱(가짜 WebGL2·휴대폰 가짜 미디어 질의 — buttons300 꼴), 기다림은 조건과 마감 시간(공용 규칙 13번), 파일 끝에 가짜·시계를 되돌린다(공용 규칙 18번).
 */
import { readFileSync, readdirSync } from 'node:fs';
import { join, resolve, sep } from 'node:path';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { FakeGL, fake2d } from '../fakegl/fakegl';
import { skpToScene } from '../../src/index';
import { createDoc, type SkpDoc } from '../../src/app/doc';
import { SAMPLE_NAME, sampleSkpBytes } from '../../src/app/sample';
import { LAYOUT_KEY } from '../../src/app/layout';
import { SkpViewerApp } from '../../src/app/app';

const ROOT = resolve(__dirname, '../..');
const read = (p: string): string => readFileSync(join(ROOT, p), 'utf8');

/** 어긴 것 목록(시험이 어긴 것 전체를 메시지로 낸다) */
function checker(): { see(what: string, ok: boolean): void; bad: string[] } {
  const bad: string[] = [];
  return { bad, see: (what, ok) => void (ok || bad.push(what)) };
}

// ───────────────────────── (ㄱ) 소스 글 ─────────────────────────

/** src 아래 .ts 파일(src 기준 경로) */
const SRC_FILES = (readdirSync(join(ROOT, 'src'), { recursive: true }) as string[]).filter((f) => f.endsWith('.ts')).map((f) => f.split(sep).join('/'));
/** (다) 기기 움직임을 듣는 꼴: 사건 이름 글·on 속성·사건 생성자 */
const MOTION = /(['"`])(?:devicemotion|deviceorientation(?:absolute)?)\1|\bon(?:devicemotion|deviceorientation)\b|\bDevice(?:Motion|Orientation)Event\b/;
/** (나) 쓸어 넘기기·여러 손가락을 따로 듣는 꼴(터치·Safari 몸짓 사건) — 앱은 포인터 사건만 듣는다 */
const SWIPE = /(['"`])(?:touchstart|touchmove|touchend|gesturestart|gesturechange|gestureend)\1|\bon(?:touchstart|touchmove|gesturestart)\b/;

describe('318차 (ㄱ) 소스 글 — 기기 움직임·쓸어 넘기기 듣기 0, 몸짓 표의 한 손가락 길 자리', () => {
  it('(다)·(나) src에 기기 움직임 듣기·터치/몸짓 사건 듣기가 없다(있으면 끌 길과 단추 길이 함께 있어야 — 2.5.4)', () => {
    const c = checker();
    expect(SRC_FILES.length, 'src .ts 파일').toBeGreaterThan(50);
    for (const f of SRC_FILES)
      read(`src/${f}`)
        .split('\n')
        .forEach((line, i) => {
          c.see(`src/${f}:${i + 1} 기기 움직임 듣기: ${line.trim()}`, !MOTION.test(line));
          c.see(`src/${f}:${i + 1} 터치·몸짓 사건 듣기: ${line.trim()}`, !SWIPE.test(line));
        });
    expect(c.bad, c.bad.join('\n')).toEqual([]);
  });

  it('(가) 두 손가락 일의 한 손가락 길: 조이스틱은 누른 자리로 곧 걷고(G3·G4), 걷기 두 번 누르기 서기(G5), 면 두 번 눌러 맞춰 보기(G2), 가르개 한 번 누름 크기 단계(G10), 메뉴 항목 44px(라)', () => {
    const c = checker();
    const stick = read('src/app/joystick.ts');
    const down = stick.slice(stick.indexOf("this.el.addEventListener('pointerdown'"), stick.indexOf("this.el.addEventListener('pointermove'"));
    c.see('G3·G4 조이스틱 누름에서 곧 move(e) — 누른 자리로 걷기(끌지 않아도)', /\n\s+move\(e\);\n/.test(down));
    c.see('G5 걷기 두 번 누르기 서기(tapToStand: true — pages.ts walkOptionsFor)', (read('src/app/pages.ts').match(/tapToStand: true/g) ?? []).length === 2);
    const app = read('src/app/app.ts');
    c.see('G2 면·모서리 두 번 누르기 → 맞춰 보기(그 자리를 가운데로)', app.includes("if (e?.clicks === 2 && (sel?.kind === 'face' || sel?.kind === 'edge')) this.zoomToSelection();"));
    c.see('G2 고른 것 카드 「자세히」 → 좁은 화면 맞춰 보기', /if \(this\.narrow\) requestAnimationFrame\(\(\) => requestAnimationFrame\(\(\) => this\.doc === d && this\.zoomToSelection\(\)\)\);/.test(app));
    c.see('G10 가르개 한 번 누르기 → 다음 크기 단계', app.includes('if (!moved && e.detail < 2) this.stepPanelSize();'));
    const css = read('src/app/styles.css');
    c.see('(라) 손가락 기기 메뉴 항목 min-height 44px', /@media \(pointer: coarse\) \{\n {2}\.menu-item \{\n {4}height: auto;\n {2}\}\n\n {2}\.menu-item,\n[\s\S]*?\{\n {4}min-height: 44px;\n {2}\}/.test(css));
    expect(c.bad, c.bad.join('\n')).toEqual([]);
  });

  it('(마) 새 길의 글 「확대」·「축소」가 사전 넷에 있고 한국어가 남지 않는다', () => {
    const c = checker();
    for (const lang of ['en', 'ja', 'de', 'zh-CN']) {
      const d = JSON.parse(read(`site/locales/${lang}.json`)) as Record<string, string>;
      for (const k of ['확대', '축소']) {
        const v = d[k];
        c.see(`${lang}: 「${k}」 없음`, typeof v === 'string' && v.length > 0);
        if (typeof v === 'string') c.see(`${lang}: 「${k}」 값에 한글이 남음(${v})`, !/[가-힣]/.test(v));
      }
    }
    expect(c.bad, c.bad.join('\n')).toEqual([]);
  });
});

// ───────────────────────── 휴대폰 흉내(buttons300 꼴) ─────────────────────────

/** 지금 화면: 휴대폰 세로(폭 390·높이 844, 손가락 기기) */
const scr = { w: 390, h: 844, coarse: true };
function feature(f: string): boolean {
  const w = /^\(max-width:\s*([\d.]+)px\)$/.exec(f);
  if (w) return scr.w <= Number(w[1]);
  const h = /^\(max-height:\s*([\d.]+)px\)$/.exec(f);
  if (h) return scr.h <= Number(h[1]);
  if (f === '(pointer: coarse)') return scr.coarse;
  return f === '(prefers-reduced-motion: reduce)';
}
const evalQuery = (q: string): boolean => q.split(',').some((alt) => alt.trim().split(/\s+and\s+/).every((f) => feature(f.trim())));
const fakeMql = (media: string): MediaQueryList =>
  ({
    media,
    get matches() {
      return evalQuery(media);
    },
    onchange: null,
    addEventListener() {},
    removeEventListener() {},
    addListener() {},
    removeListener() {},
    dispatchEvent: () => true,
  }) as unknown as MediaQueryList;

type PtrInit = MouseEventInit & { pointerType: string; pointerId: number };
/** 포인터 사건(jsdom — 마우스 사건에 포인터 칸을 붙임) */
const ptr = (type: string, init: PtrInit): MouseEvent =>
  Object.assign(new MouseEvent(type, { bubbles: true, cancelable: true, composed: true, ...init }), { pointerType: init.pointerType, pointerId: init.pointerId, isPrimary: true });
const rect = (left: number, top: number, width: number, height: number): DOMRect =>
  ({ left, top, width, height, x: left, y: top, right: left + width, bottom: top + height, toJSON: () => ({}) }) as DOMRect;

const frames = new Map<number, FrameRequestCallback>();
let frameId = 0;
/** 다시 그리기를 기다린다: DOM이 매크로 작업 네 차례 잇달아 조용할 때까지, 마감 5초(공용 규칙 13번) */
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
/** 조건이 설 때까지(마감 5초) */
async function until(ok: () => boolean, what: string): Promise<void> {
  await vi.waitFor(
    () => {
      if (!ok()) throw new Error(what);
    },
    { timeout: 5_000, interval: 5 },
  );
}

// ───────────────────────── 실제 앱 ─────────────────────────

interface Cam {
  target: number[];
  distance: number;
  yaw: number;
  pitch: number;
  projection: string;
}
type Walk = { forward: number; right: number };
interface Inner {
  doc: SkpDoc | null;
  viewer: ({ canvas: HTMLCanvasElement; navigation: string; getCamera(): Cam; setCamera(c: Cam): void; setWalkInput(i: Walk): void; dispose(): void } & Record<string, unknown>) | null;
  measureTool: { dispose(): void } | null;
  stick: { el: HTMLElement };
  menu: HTMLElement | null;
  userMoved: boolean;
  els: { viewBtn: HTMLButtonElement };
  ensureViewer(): Promise<boolean>;
  setDoc(d: SkpDoc): Promise<void>;
  setWalk(on: boolean): void;
  setProjection(p: 'perspective' | 'orthographic'): void;
  closeMenu(): void;
}
const SAMPLE = sampleSkpBytes(undefined, (s) => s);
const sampleDoc = (): SkpDoc => createDoc(SAMPLE_NAME, SAMPLE.length, { scene: skpToScene(SAMPLE, { name: SAMPLE_NAME, outline: true }), ms: 12 });

const undo: (() => void)[] = [];
const uncaught: unknown[] = [];
const onError = (e: Event): void => void uncaught.push((e as ErrorEvent).error ?? (e as PromiseRejectionEvent).reason ?? e);
const spies: { mock: { results: { type: string; value: unknown }[] }; mockRestore(): void }[] = [];
let a: Inner;

/** 표준 뷰 메뉴를 열어 항목 [이름, 단추]를 준다(닫혀 있으면 연다) */
function openViewMenu(): [string, HTMLButtonElement][] {
  if (a.menu) a.closeMenu();
  a.els.viewBtn.click();
  const m = a.menu;
  if (!m || m.getAttribute('aria-label') !== '표준 뷰') return [];
  return [...m.querySelectorAll<HTMLButtonElement>('.menu-item')].map((b) => [b.querySelector('.menu-label')?.textContent ?? '', b]);
}
const near = (x: number, y: number): boolean => Math.abs(x - y) <= 1e-9 * Math.max(1, Math.abs(x), Math.abs(y));

beforeAll(async () => {
  // 공용 규칙 18번: 이 파일이 건 시계를 끝에 모두 끈다
  for (const host of new Set<object>([globalThis, window])) spies.push(vi.spyOn(host as typeof globalThis, 'setTimeout'), vi.spyOn(host as typeof globalThis, 'setInterval'));
  // 앱이 기다리지 않고 받는 조각을 미리 받아 둔다(ci-guard 5 — buttons300이 미리 받는 것과 같은 모듈, 모두 맨 위 곁효과 없음)
  await (await import('../../src/app/panel')).loadPanelTabs();
  for (const m of [import('../../src/app/measure'), import('../../src/app/dimmarks'), import('../../src/app/release'), import('../../src/app/attrview'), import('../../src/app/picklist')]) await m;
  for (const k of ['innerWidth', 'innerHeight'] as const) {
    const own = Object.getOwnPropertyDescriptor(window, k);
    Object.defineProperty(window, k, { configurable: true, get: () => (k === 'innerWidth' ? scr.w : scr.h) });
    undo.push(() => (own ? Object.defineProperty(window, k, own) : Reflect.deleteProperty(window, k)));
  }
  vi.stubGlobal(
    'ResizeObserver',
    class {
      observe(): void {}
      unobserve(): void {}
      disconnect(): void {}
    },
  );
  vi.stubGlobal('matchMedia', fakeMql);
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
  localStorage.removeItem(LAYOUT_KEY);
  history.replaceState(null, '', '/opencad-skp/');
  const root = document.body.appendChild(document.createElement('div'));
  root.id = 'app';
  const app = new SkpViewerApp(root);
  app.mount();
  a = app as unknown as Inner;
  expect(await a.ensureViewer()).toBe(true);
  await until(() => !!a.measureTool, '측정 도구를 만드는 중');
  await a.setDoc(sampleDoc());
  await settle();
});
afterAll(() => {
  a?.closeMenu();
  a?.measureTool?.dispose();
  a?.viewer?.dispose();
  document.body.innerHTML = '';
  history.replaceState(null, '', '/');
  localStorage.removeItem(LAYOUT_KEY);
  for (const f of undo.splice(0).reverse()) f();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  frames.clear();
  for (const s of spies.splice(0)) {
    for (const r of s.mock.results)
      if (r.type === 'return') {
        clearTimeout(r.value as ReturnType<typeof setTimeout>);
        clearInterval(r.value as ReturnType<typeof setInterval>);
      }
    s.mockRestore();
  }
});

describe('318차 실제 앱(휴대폰 세로·손가락 기기) — 두 손가락 일을 한 손가락 한 번 누름으로', () => {
  it('(가) G1 표준 뷰 메뉴 「확대」·「축소」: 한 번 누름이 두 손가락 집기와 같은 일(거리만 0.8·1.25배 — 대상점·방향·투영 그대로, 원근·평행), 장면 재생 멈춤·「보기를 움직였음」', () => {
    const c = checker();
    const v = a.viewer!;
    expect(a.doc, '문서').not.toBeNull();
    for (const proj of ['perspective', 'orthographic'] as const) {
      a.setProjection(proj);
      // 처음 보기 옮김이 남아 있으면 끝에서 멈춘 카메라로(코어 setCamera는 움직임을 버린다)
      v.setCamera(v.getCamera());
      const c0 = v.getCamera();
      for (const [label, factor] of [
        ['확대', 0.8],
        ['축소', 1.25],
      ] as const) {
        const before = v.getCamera();
        a.userMoved = false;
        const items = openViewMenu();
        const names = items.map(([n]) => n);
        c.see(`${proj}: 표준 뷰 메뉴가 열리지 않음`, items.length > 0);
        c.see(`${proj}: 메뉴 이름이 겹침(${names.join('·')})`, new Set(names).size === names.length);
        const hit = items.find(([n]) => n === label)?.[1];
        c.see(`${proj}: 표준 뷰 메뉴에 「${label}」 없음(${names.join('·')})`, !!hit);
        if (!hit) {
          a.closeMenu();
          continue;
        }
        c.see(`${proj} 「${label}」: role=menuitem이 아님(${hit.getAttribute('role')})`, hit.getAttribute('role') === 'menuitem');
        c.see(`${proj} 「${label}」: 꺼져 있음`, !hit.disabled);
        c.see(`${proj} 「${label}」: 접근 이름이 보이는 글과 다름`, !hit.hasAttribute('aria-label') || hit.getAttribute('aria-label') === label);
        hit.click();
        const after = v.getCamera();
        c.see(`${proj} 「${label}」: 메뉴가 닫히지 않음`, !a.menu);
        c.see(`${proj} 「${label}」: 거리 ${before.distance} → ${after.distance}(${factor}배여야)`, near(after.distance, before.distance * factor));
        c.see(`${proj} 「${label}」: 대상점이 바뀜`, after.target.every((x, k) => near(x, before.target[k]!)));
        c.see(`${proj} 「${label}」: 방향이 바뀜`, near(after.yaw, before.yaw) && near(after.pitch, before.pitch));
        c.see(`${proj} 「${label}」: 투영이 바뀜(${after.projection})`, after.projection === proj);
        c.see(`${proj} 「${label}」: 「보기를 움직였음」이 아님(시트 높이가 바뀌면 전체 보기로 덮인다)`, a.userMoved);
      }
      // 확대 뒤 축소 = 처음 거리(0.8 × 1.25)
      c.see(`${proj}: 확대·축소 뒤 거리가 처음과 다름(${c0.distance} → ${v.getCamera().distance})`, near(v.getCamera().distance, c0.distance));
    }
    a.setProjection('perspective');
    expect(c.bad, c.bad.join('\n')).toEqual([]);
    expect(uncaught, '잡히지 않은 오류').toEqual([]);
  });

  it('(가) G3·G4 걷기: 조이스틱을 누른 자리로 곧 앞·옆으로 걷고(끌지 않음) 떼면 멈춘다, 걷는 중 표준 뷰 메뉴에는 확대·축소가 없다(앞뒤는 조이스틱)', () => {
    const c = checker();
    const v = a.viewer!;
    a.setWalk(true);
    const el = a.stick.el;
    c.see('걷기: 조이스틱이 보이지 않음(휴대폰 손가락 기기)', !el.hidden);
    c.see('걷기: 코어가 걷기가 아님', v.navigation === 'walk');
    const own = Object.getOwnPropertyDescriptor(el, 'getBoundingClientRect');
    el.getBoundingClientRect = () => rect(0, 0, 112, 112);
    const seen: Walk[] = [];
    const spy = vi.spyOn(v, 'setWalkInput').mockImplementation((i: Walk) => void seen.push(i));
    try {
      for (const [name, x, y, want] of [
        ['위(앞)', 56, 4, 'forward'],
        ['아래(뒤)', 56, 108, 'back'],
        ['오른쪽(옆)', 108, 56, 'right'],
      ] as const) {
        seen.length = 0;
        el.dispatchEvent(ptr('pointerdown', { clientX: x, clientY: y, button: 0, buttons: 1, pointerType: 'touch', pointerId: 9 }));
        const w = seen.at(-1);
        const ok = !!w && (want === 'forward' ? w.forward > 0.5 : want === 'back' ? w.forward < -0.5 : w.right > 0.5);
        c.see(`조이스틱 ${name}을 누르기만 해도 걸어야(${JSON.stringify(w)})`, ok);
        el.dispatchEvent(ptr('pointerup', { clientX: x, clientY: y, button: 0, buttons: 0, pointerType: 'touch', pointerId: 9 }));
        const u = seen.at(-1);
        c.see(`조이스틱 ${name}에서 떼면 멈춰야(${JSON.stringify(u)})`, !!u && u.forward === 0 && u.right === 0);
      }
    } finally {
      spy.mockRestore();
      if (own) Object.defineProperty(el, 'getBoundingClientRect', own);
      else Reflect.deleteProperty(el, 'getBoundingClientRect');
    }
    const names = openViewMenu().map(([n]) => n);
    c.see(`걷는 중 표준 뷰 메뉴가 열리지 않음`, names.length > 0);
    c.see(`걷는 중 표준 뷰 메뉴에 확대·축소가 있음(${names.join('·')})`, !names.includes('확대') && !names.includes('축소'));
    a.closeMenu();
    a.setWalk(false);
    c.see('걷기를 끈 뒤 코어가 둘러보기가 아님', v.navigation === 'orbit');
    expect(c.bad, c.bad.join('\n')).toEqual([]);
    expect(uncaught, '잡히지 않은 오류').toEqual([]);
  });
});
