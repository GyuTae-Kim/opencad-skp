// @vitest-environment jsdom
/**
 * 279차: 브라우저 쪽 번역(Chrome·Edge 「이 페이지 번역」) 견딤 감사. 앱은 다섯 언어를 스스로 내지만 그 밖 언어 사용자는 브라우저 번역을 켠다 — 번역기는 글 마디를
 * `<font style="vertical-align: inherit;"><font>번역 글</font></font>`로 바꿔 넣고 원래 마디는 DOM에서 뗀다. 이 파일의 번역기 흉내(translatePage)가 같은 꼴로
 * 문서 글 마디(translate="no"·script·style·번역기 font 밖)와 제목을 옮기고, 그 뒤 새로 붙은 글은 새로 옮기며, 제가 넣은 글·제목이 남의 손에 바뀌면 다시 옮긴다
 * (동적 글 번역 — 다시 옮김 수에 한도를 두어, 앱 번역층과 서로 다시 부르면 그 한도에서 멈추고 센다).
 * (가) 번역을 켠 뒤 앱이 값을 고치면(진척 %·고른 것·장면·측정값·문서 이름) 보이는 글에 새 값이 있다 — 번역 없이 같은 차례로 그린 칸과 표시 글자를 뺀 글이 같다.
 * (나) 앱 번역층(MutationObserver)이 번역기 font 안 글과 번역기가 바꾼 제목을 되옮기지 않는다 — 영어 화면을 한국어로 옮기는 번역기(앱 사전 원문과 같은 글을 낸다)에서
 *      번역기 글이 그대로 남고 서로 다시 부르지 않는다(앱이 값을 고치거나 앱 언어를 바꿔도). 번역을 켜지 않은 보통 화면은 그대로(번역층이 화면 글·제목을 옮긴다).
 * (다) 번역되면 뜻이 깨지는 글(문서 이름·장면 이름·컴포넌트 정의 이름·구성 나무 줄 이름·단면 이름·덧그림 글·단축키·휴대폰 고른 것 카드 이름)이 translate="no" 안이다.
 * (라) 복사 글은 화면 글이 아니라 앱 상태로 만든다(번역을 켜도 같다). (마) <html lang>이 화면 언어와 같다.
 * 기다림은 조건과 마감 시간(공용 규칙 13번). 앱·타이머를 만든 시험이라 파일 끝에 기다리는 시계를 모두 비운다(공용 규칙 18번).
 */
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import type { Viewer3d } from 'opencad-viewer3d';
import type { CameraState } from 'opencad-viewer3d/camera';
import { normalize, translate } from '../../site/i18n-core.mjs';
import { skpToScene } from '../../src/index';
import { createDoc, type SkpDoc } from '../../src/app/doc';
import { SAMPLE_NAME, sampleSkpBytes } from '../../src/app/sample';
import { installLocalization } from '../../src/app/i18n';
import { isAppName } from '../../src/app/filetext';
import { APP_TITLE, SkpViewerApp } from '../../src/app/app';
import { AnnotationLabels } from '../../src/app/annotations';
import { KeyPick } from '../../src/app/keypick';
import type { MeasureTool, MeasureViewer } from '../../src/app/measure';
import { Overlay } from '../../src/app/overlay';
import type { Panel } from '../../src/app/panel';

/** 시험에서 부르는 앱 안쪽 */
interface Inner {
  doc: SkpDoc | null;
  panel: Panel;
  panelOpen: boolean;
  viewer: MeasureViewer | null;
  overlay: Overlay | null;
  measureTool: MeasureTool | null;
  keyPick: KeyPick | null;
  phoneQuery: { matches: boolean } | null;
  bandQuery: { matches: boolean } | null;
  coarseQuery: { matches: boolean } | null;
  els: { viewHost: HTMLElement; busyStage: HTMLElement; stMain: HTMLElement; stSel: HTMLElement; measureText: HTMLElement; selText: HTMLElement };
  refreshChrome(): void;
  refreshStatus(): void;
  refreshToolbar(): void;
  renderSceneTabs(): void;
  setBusy(name: string | null, fraction?: number, stage?: string): void;
  toggleThemeMenu(): void;
}

const SAMPLE = sampleSkpBytes(undefined, (s) => s);
const sampleDoc = (name: string): SkpDoc => createDoc(name, SAMPLE.length, { scene: skpToScene(SAMPLE, { name, outline: true }), ms: 12 });
const EN = JSON.parse(readFileSync(resolve(__dirname, '../../site/locales/en.json'), 'utf8')) as Record<string, string>;
const tag = (el: Element): string => el.localName + [...el.classList].map((c) => `.${c}`).join('');

/** 번역기가 다시 옮기는 수의 한도(앱과 서로 다시 부르면 여기서 멈춘다) */
const CAP = 200;
interface Translator {
  /** 처음 옮긴 뒤, 제가 넣은 글이 남의 손에 바뀌어 다시 옮긴 수(글 마디·제목) */
  readonly rounds: { text: number; title: number };
  readonly capped: boolean;
  /** 번역기 font 안 글 가운데 번역기가 넣은 글과 달라진 것(앱이 되옮김) */
  changed(): string[];
  stop(): void;
}

/**
 * 번역기 흉내(Chrome·Edge 꼴): 글 마디를 font 두 겹(바깥 style="vertical-align: inherit;")의 새 글 마디로 바꾸고 원래 마디는 뗀다. 제목도 옮긴다.
 * 그 뒤 새로 붙은 글 마디는 새로 옮기고, 제가 넣은 글(font 안)·제목이 바뀌면 바뀐 글을 다시 옮긴다(한도 CAP)
 */
function translatePage(to: (s: string) => string): Translator {
  const mine = new WeakMap<Text, string>();
  const rounds = { text: 0, title: 0 };
  let capped = false;
  const titleEl = document.querySelector('title');
  let lastTitle = '';
  const skip = (t: Text): boolean => !t.parentElement || !!t.parentElement.closest('[translate="no"], script, style, title, font') || !t.data.trim();
  const wrap = (t: Text): void => {
    if (skip(t)) return;
    const outer = document.createElement('font');
    outer.setAttribute('style', 'vertical-align: inherit;');
    const inner = outer.appendChild(document.createElement('font'));
    const out = inner.appendChild(document.createTextNode(to(t.data)));
    mine.set(out, out.data);
    t.replaceWith(outer);
  };
  const walk = (root: Node): void => {
    const list: Text[] = [];
    const tw = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
    for (let n = tw.nextNode(); n; n = tw.nextNode()) list.push(n as Text);
    for (const t of list) wrap(t);
  };
  const putTitle = (): void => {
    lastTitle = to(document.title);
    document.title = lastTitle;
  };
  const again = (kind: 'text' | 'title'): boolean => {
    rounds[kind]++;
    if (rounds.text + rounds.title < CAP) return true;
    capped = true;
    watch.disconnect();
    return false;
  };
  const watch = new MutationObserver((records) => {
    for (const r of records) {
      if (capped) return;
      if (titleEl && (r.target === titleEl || titleEl.contains(r.target))) {
        if (document.title !== lastTitle && again('title')) putTitle();
        continue;
      }
      if (r.type === 'childList') {
        for (const n of r.addedNodes) {
          if (n.nodeType === Node.TEXT_NODE) wrap(n as Text);
          else if (n instanceof Element && n.localName !== 'font') walk(n);
        }
      } else if (r.type === 'characterData') {
        const t = r.target as Text;
        const had = mine.get(t);
        if (had === undefined) {
          if (t.isConnected) wrap(t);
        } else if (t.isConnected && t.data !== had && again('text')) {
          const v = to(t.data);
          mine.set(t, v);
          t.data = v;
        }
      }
    }
  });
  walk(document.body);
  putTitle();
  watch.observe(document, { subtree: true, childList: true, characterData: true });
  return {
    rounds,
    get capped() {
      return capped;
    },
    changed: () =>
      [...document.querySelectorAll('font > font')].flatMap((f) =>
        [...f.childNodes].filter((n): n is Text => n instanceof Text && mine.get(n) !== n.data).map((n) => `${tag(f.parentElement!.parentElement!)} «${mine.get(n)}» → «${n.data}»`),
      ),
    stop: () => watch.disconnect(),
  };
}
/** 사전에 없는 언어(베트남어 꼴): 원래 글 앞에 표시 글자를 붙인다 */
const VI = (s: string): string => '[vi]' + s;
const strip = (s: string): string => s.split('[vi]').join('');
/** 영어 화면을 한국어로 옮기는 번역기: 사전 영어 값이면 그 한국어 원문(번역기가 앱 원문과 같은 글을 낼 때), 앱 이름으로 끝나는 제목은 한국어 앱 이름, 그 밖은 표시 글자 */
const KO = new Map(Object.entries(EN).map(([k, v]) => [normalize(v), k]));
const TO_KO = (s: string): string => {
  const key = KO.get(normalize(s));
  if (key) return (s.match(/^\s*/)?.[0] ?? '') + key + (s.match(/\s*$/)?.[0] ?? '');
  const site = translate(APP_TITLE, 'en');
  return s.endsWith(site) ? s.slice(0, -site.length) + APP_TITLE : '[ko]' + s;
};

/** 번역층·다시 그리기를 기다린다: DOM이 매크로 작업 네 차례 잇달아 조용할 때까지, 마감 5초(공용 규칙 13번) */
async function tick(): Promise<void> {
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
/** 조건을 마감 시간 안에서 기다린 뒤 번역층을 기다린다 */
async function until(ok: () => boolean, ms = 5000): Promise<void> {
  for (const end = Date.now() + ms; !ok() && Date.now() < end; ) await new Promise((r) => setTimeout(r, 0));
  if (!ok()) throw new Error(`${ms} ms 안에 기다린 일이 일어나지 않음: ${String(ok)}`);
  await tick();
}

/** 가짜 뷰어(uilang238 꼴): 캔버스 한 변 200 CSS 화소, 위에서 본 평행 투영 — 측정 도구가 누른 자리 밑 점을 읽는다 */
const SIDE = 200;
const FOV = (40 * Math.PI) / 180;
const TOP: CameraState = { target: [0, 0, 0], distance: SIDE / 2 / Math.tan(FOV / 2), yaw: 0, pitch: Math.PI / 2, projection: 'orthographic', fovY: FOV };
type FakeCore = MeasureViewer & Pick<Viewer3d, 'setKeyboardSnap' | 'handleKey' | 'pickCandidates' | 'claimPointer' | 'setPickPreview' | 'viewCubeSize' | 'setViewCubeSize'>;
function fakeViewer(a: Inner): { press(x: number, y: number): void } {
  const canvas = document.createElement('canvas');
  Object.defineProperty(canvas, 'clientWidth', { get: () => SIDE });
  Object.defineProperty(canvas, 'clientHeight', { get: () => SIDE });
  a.els.viewHost.append(canvas);
  const viewer: FakeCore = {
    canvas,
    pick: (x, y) => ({ kind: 'mesh', id: 'fake', index: 0, point: [x - SIDE / 2, SIDE / 2 - y, 0] }),
    getCamera: () => TOP,
    onCameraChange: () => () => {},
    getRenderMode: () => 'wireframe',
    section: null,
    keyboardCursor: null,
    setKeyboardSnap: () => {},
    handleKey: () => false,
    pickCandidates: () => [],
    claimPointer: () => false,
    setPickPreview: () => {},
    viewCubeSize: 0,
    setViewCubeSize: () => {},
  };
  const overlay = new Overlay(a.els.viewHost);
  overlay.attach(viewer as never);
  a.viewer = viewer;
  a.overlay = overlay;
  a.keyPick = new KeyPick(viewer as unknown as Viewer3d, a.els.viewHost, () => a.doc, a as never);
  a.refreshToolbar();
  const ptr = (type: string, x: number, y: number, buttons = 0): void => {
    const e = new MouseEvent(type, { clientX: x, clientY: y, button: 0, buttons, bubbles: true });
    Object.defineProperty(e, 'pointerId', { value: 1 });
    Object.defineProperty(e, 'pointerType', { value: 'mouse' });
    canvas.dispatchEvent(e);
  };
  return {
    press(x, y) {
      ptr('pointermove', x, y);
      ptr('pointerdown', x, y, 1);
      ptr('pointerup', x, y);
      overlay.paintNow();
    },
  };
}
/** 이 앱의 가짜 뷰어·측정 도구·가상 커서를 거둔다(다음 앱이 붙은 뒤에도 남지 않게) */
function unhook(a: Inner): void {
  a.keyPick?.set(false);
  a.keyPick = null;
  a.measureTool?.dispose();
  a.measureTool = null;
  a.overlay?.dispose();
  a.overlay = null;
  a.viewer = null;
  a.doc = null;
}

let dispose: (() => void) | undefined;
/** 앱 틀을 붙이고 main.ts처럼 번역층을 건다(제목 요소는 index.html처럼 앱 이름으로 둔다) */
async function mountApp(path: string): Promise<{ app: SkpViewerApp; a: Inner }> {
  dispose?.();
  dispose = undefined;
  document.body.innerHTML = '';
  history.replaceState(null, '', path);
  document.title = APP_TITLE;
  const root = document.body.appendChild(document.createElement('div'));
  root.id = 'app';
  const app = new SkpViewerApp(root);
  app.mount();
  dispose = await installLocalization(root, (...x) => app.loadFailed(...x));
  await tick();
  return { app, a: app as unknown as Inner };
}

const copies: string[] = [];
const spies: { mock: { results: { type: string; value: unknown }[] }; mockRestore(): void }[] = [];
let clip: PropertyDescriptor | undefined;
let ownScroll = false;
beforeAll(async () => {
  // 앱이 기다리지 않고 받는 조각(탭 몸통·속성 사전 칸·측정 도구·그림 저장 창·바로 가기 안내 창)을 미리 받아 둔다(ci-guard 5 — 모두 맨 위 곁효과 없음)
  await (await import('../../src/app/panel')).loadPanelTabs();
  for (const m of [import('../../src/app/attrview'), import('../../src/app/measure'), import('../../src/app/exporter'), import('../../src/app/shortcuts')]) await m;
  if (typeof Element.prototype.scrollIntoView !== 'function') {
    Element.prototype.scrollIntoView = () => {};
    ownScroll = true;
  }
  // 복사 글을 받아 둔다(클립보드 API)
  clip = Object.getOwnPropertyDescriptor(navigator, 'clipboard');
  Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText: async (t: string) => void copies.push(t) } });
  // 공용 규칙 18번: 이 파일이 건 시계를 끝에 모두 끈다
  for (const host of new Set<object>([globalThis, window])) spies.push(vi.spyOn(host as typeof globalThis, 'setTimeout'), vi.spyOn(host as typeof globalThis, 'setInterval'));
});
afterEach(() => {
  dispose?.();
  dispose = undefined;
  document.body.innerHTML = '';
  history.replaceState(null, '', '/');
});
afterAll(() => {
  for (const s of spies.splice(0)) {
    for (const r of s.mock.results)
      if (r.type === 'return') {
        clearTimeout(r.value as ReturnType<typeof setTimeout>);
        clearInterval(r.value as ReturnType<typeof setInterval>);
      }
    s.mockRestore();
  }
  if (clip) Object.defineProperty(navigator, 'clipboard', clip);
  else Reflect.deleteProperty(navigator, 'clipboard');
  if (ownScroll) Reflect.deleteProperty(Element.prototype, 'scrollIntoView');
});

/** (가) 칸: 진척 단계·상태 막대 모형 수·상태 막대 고른 것·측정 띠 글·제목 막대 문서 이름·장면 탭·패널 */
const CELLS = ['진척 단계', '상태 막대', '고른 것', '측정 띠', '문서 이름', '장면 탭', '패널'] as const;

/**
 * (가)(라) 차례: 예제 문서·정보 탭·측정 결과 하나·여는 중 10% → (번역 흉내) → 여는 중 42% → 덮개 거둠 → 고른 것·장면·측정 결과 둘·복사·문서 이름 바꿈.
 * 칸을 세 번 찍는다(번역 전·42% 뒤·끝)
 */
async function liveRun(to: ((s: string) => string) | null): Promise<{ shots: string[][]; copies: string[]; fonts: number; tr: Translator | null }> {
  copies.length = 0;
  const { app, a } = await mountApp('/opencad-skp/');
  const d = sampleDoc(SAMPLE_NAME);
  const cells = (): string[] =>
    [a.els.busyStage, a.els.stMain, a.els.stSel, a.els.measureText, document.querySelector('.docname'), document.querySelector('.scene-tabs'), a.panel.el].map((el) => strip(el?.textContent ?? '').replace(/\s+/g, ' ').trim());
  a.doc = d;
  a.refreshChrome();
  a.renderSceneTabs();
  d.panelTab = 'info';
  a.panel.show(d);
  a.refreshStatus();
  const fv = fakeViewer(a);
  app.toggleMeasure(true);
  await until(() => !!a.measureTool?.active);
  fv.press(100, 100);
  fv.press(150, 100);
  a.setBusy(SAMPLE_NAME, 0.1, '파일 읽는 중');
  await tick();
  const shots = [cells()];
  const tr = to ? translatePage(to) : null;
  await tick();
  const fonts = document.querySelectorAll('font').length;
  a.setBusy(SAMPLE_NAME, 0.42, '해석 준비 중');
  await tick();
  shots.push(cells());
  a.setBusy(null);
  d.selection = { kind: 'node', index: 1 };
  a.refreshStatus();
  d.page = 2;
  a.renderSceneTabs();
  a.panel.rerender();
  fv.press(100, 100);
  fv.press(100, 160);
  app.copyMeasure('current');
  a.doc = sampleDoc('번역 시험 집.skp');
  a.refreshChrome();
  await tick();
  shots.push(cells());
  tr?.stop();
  unhook(a);
  return { shots, copies: [...copies], fonts, tr };
}

describe('279차: 브라우저 쪽 번역(번역기가 글 마디를 font로 바꿔 넣음)', () => {
  it('(가)(라) 번역을 켠 뒤 앱이 진척 %·고른 것·장면·측정값·문서 이름을 고치면 보이는 글이 번역 없이 그린 칸과 같고(표시 글자 뺌), 복사 글도 같다', async () => {
    const plain = await liveRun(null);
    const seen = await liveRun(VI);
    const bad: string[] = [];
    if (seen.fonts < 20) bad.push(`흉내: 번역기 font ${seen.fonts}개뿐`);
    if (!plain.shots[1]![0]!.includes('42%')) bad.push(`흉내: 진척 단계에 42% 없음 «${plain.shots[1]![0]}»`);
    const moved = CELLS.filter((_, i) => plain.shots[0]![i] !== plain.shots[2]![i]);
    if (moved.length < 3) bad.push(`흉내: 값이 바뀐 칸 ${moved.length}개(${moved.join('·')}) — 셋 이상이어야`);
    for (const [k, shot] of plain.shots.entries())
      CELLS.forEach((name, i) => {
        if (seen.shots[k]![i] !== shot[i]) bad.push(`(가) ${['번역 전', '42% 뒤', '끝'][k]} ${name}: 번역 뒤 «${seen.shots[k]![i]}» ≠ 번역 없이 «${shot[i]}»`);
      });
    if (!plain.copies.length) bad.push('흉내: 복사 글 없음');
    if (JSON.stringify(seen.copies) !== JSON.stringify(plain.copies)) bad.push(`(라) 복사 글: 번역 뒤 ${JSON.stringify(seen.copies)} ≠ 번역 없이 ${JSON.stringify(plain.copies)}`);
    if (seen.tr && (seen.tr.capped || seen.tr.rounds.text || seen.tr.rounds.title)) bad.push(`(나) 사전에 없는 언어: 다시 옮김 글 ${seen.tr.rounds.text}·제목 ${seen.tr.rounds.title}${seen.tr.capped ? ' (한도)' : ''}`);
    expect(bad).toEqual([]);
  });

  it('(나)(마) 영어 화면을 한국어로 옮기는 번역기: 앱 번역층이 번역기 글·제목을 되옮기지 않고 서로 다시 부르지 않는다(값을 고치거나 앱 언어를 바꿔도), 번역 없는 보통 화면은 그대로', async () => {
    const { a } = await mountApp('/opencad-skp/en/');
    const bad: string[] = [];
    const d = sampleDoc(SAMPLE_NAME);
    a.doc = d;
    a.refreshChrome();
    a.renderSceneTabs();
    d.panelTab = 'info';
    a.panel.show(d);
    a.refreshStatus();
    // 앱 setDoc이 쓰는 제목(한국어 앱 이름으로 끝남) — 번역층이 화면 언어로
    document.title = `${d.name} - ${APP_TITLE}`;
    await tick();
    const en = `${d.name} - ${translate(APP_TITLE, 'en')}`;
    if (document.documentElement.lang !== 'en') bad.push(`(마) html lang ${document.documentElement.lang} ≠ en`);
    if (document.title !== en) bad.push(`보통 화면: 제목 «${document.title}» ≠ «${en}»`);
    const main = a.els.stMain.textContent ?? '';
    if (!main || /[가-힣]/.test(main)) bad.push(`보통 화면: 상태 막대 «${main}»가 영어가 아님`);
    if ([...document.querySelectorAll('.language-list [data-language]')].some((b) => !b.getAttribute('lang'))) bad.push('(마) 언어 목록 항목에 lang 없음');
    const tr = translatePage(TO_KO);
    await tick();
    const look = (when: string, titles = 0): void => {
      const back = tr.changed();
      if (back.length) bad.push(`(나) ${when}: 번역기 글을 되옮긴 칸 ${back.length}개 — ${back.slice(0, 6).join(' / ')}`);
      if (tr.capped || tr.rounds.text || tr.rounds.title > titles)
        bad.push(`(나) ${when}: 다시 옮김 글 ${tr.rounds.text}·제목 ${tr.rounds.title}${tr.capped ? `(한도 ${CAP}에 닿아 멈춤 — 서로 다시 부름)` : ''}`);
    };
    look('번역 뒤');
    if (!document.querySelector('font')) bad.push('흉내: 번역기 font 없음');
    if (document.title !== TO_KO(en)) bad.push(`(나) 제목 «${document.title}» ≠ 번역기 글 «${TO_KO(en)}»`);
    // 앱이 값을 고침(새 글 마디 — 번역기가 새로 옮긴다)
    a.setBusy(SAMPLE_NAME, 0.42, '해석 준비 중');
    a.setBusy(null);
    d.selection = { kind: 'node', index: 1 };
    a.refreshStatus();
    await tick();
    look('고른 것을 바꾼 뒤');
    // 번역을 켠 채 앱 언어를 바꿈(공용 언어 메뉴) — 제목은 앱이 새 언어로 한 번 다시 쓰고 번역기가 그것을 한 번 옮긴다
    document.querySelector<HTMLButtonElement>('.language-list [data-language="de"]')!.click();
    await until(() => document.documentElement.lang === 'de');
    look('앱 언어를 바꾼 뒤', 1);
    if (document.documentElement.lang !== 'de') bad.push(`(마) 언어를 바꾼 뒤 html lang ${document.documentElement.lang}`);
    tr.stop();
    unhook(a);
    expect(bad).toEqual([]);
  });

  it('(다) 문서 이름·장면 이름(탭·카드)·컴포넌트 정의 이름·구성 나무 줄 이름·태그 탭 이름(단면)·덧그림 글 층·단축키·휴대폰 고른 것 카드 이름이 translate="no" 안(앱 번역층이 파일 글로 건너뛰는 칸과 같게)', async () => {
    const { a } = await mountApp('/opencad-skp/');
    const d = sampleDoc(SAMPLE_NAME);
    const missing: string[] = [];
    const seen = new Map<string, number>();
    const need = (what: string, els: Iterable<Element>): void => {
      let n = 0;
      for (const el of els) {
        if (!(el.textContent ?? '').trim()) continue;
        n++;
        if (!el.closest('[translate="no"]')) missing.push(`${what}: ${tag(el)} «${(el.textContent ?? '').trim().slice(0, 40)}»`);
      }
      seen.set(what, n);
    };
    const named = (el: Element, at: string): boolean => {
      const i = Number(el.closest<HTMLElement>(`[${at}]`)?.getAttribute(at));
      return Number.isInteger(i) && !!d.pages[i] && !d.pages[i]!.unnamed;
    };
    a.doc = d;
    a.refreshChrome();
    a.renderSceneTabs();
    need('문서 이름(제목 막대)', document.querySelectorAll('.titlebar .docname'));
    need('장면 탭(이름 있는 장면)', [...document.querySelectorAll('.scene-tabs .scene-tab')].filter((b) => named(b, 'data-page')));
    d.panelTab = 'info';
    a.panel.show(d);
    await tick();
    need('장면 카드 이름(이름 있는 장면)', [...a.panel.el.querySelectorAll('.scene-card .scene-name')].filter((s) => !d.pages.find((p) => p.name === s.textContent)?.unnamed));
    d.panelTab = 'outline';
    a.panel.rerender();
    await tick();
    need('컴포넌트 정의 이름', a.panel.el.querySelectorAll('.def-cell'));
    need('구성 나무 줄 이름', a.panel.el.querySelectorAll('[role=tree] .name'));
    // 태그 탭: 태그·폴더·단면 이름(앱 켜기 줄 .opt는 앱 글)
    d.panelTab = 'tags';
    a.panel.rerender();
    await tick();
    need('태그 탭 이름(태그·폴더·단면)', a.panel.el.querySelectorAll('.plist .prow:not(.opt) .name'));
    need('단면 이름', [...a.panel.el.querySelectorAll('.plist .prow .swatch.sec')].map((s) => s.nextElementSibling!).filter((n) => n.matches('.name')));
    a.toggleThemeMenu();
    await tick();
    need('단축키(앱 설정 메뉴)', document.querySelectorAll('.menu kbd'));
    a.toggleThemeMenu();
    a.phoneQuery = a.bandQuery = a.coarseQuery = { matches: true };
    a.panelOpen = false;
    a.refreshChrome();
    // 이름 있는(파일 글) 구성 마디를 고른다 — 이름이 없으면 카드는 앱 자리 글(「(이름 없음)」 — 번역해도 됨)
    const names = d.tree?.names ?? [];
    d.selection = { kind: 'node', index: Math.max(0, names.findIndex((n, i) => i > 0 && !!n && !isAppName(n))) };
    a.refreshStatus();
    await tick();
    need('휴대폰 고른 것 카드 이름', [...a.els.selText.querySelectorAll('.mb-name')].filter((el) => !isAppName(el.textContent ?? '')));
    const labels = document.body.appendChild(document.createElement('div'));
    const anno = new AnnotationLabels({ labels, set: () => {}, invalidate: () => {} } as never);
    if (!anno.el.closest('[translate="no"]')) missing.push(`덧그림 글 층: ${tag(anno.el)}`);
    const empty = [...seen].filter(([, n]) => !n).map(([w]) => w);
    unhook(a);
    expect({ missing, empty }).toEqual({ missing: [], empty: [] });
  });
});
