// @vitest-environment jsdom
/**
 * 291차: 화면 낭독기 알림 홍수·누락 견딤 감사(WCAG 4.1.3 Status Messages — STEP 288·NC 276·DWG 399차와 같은 주제).
 * 화면 낭독기(VoiceOver·TalkBack·NVDA) 사용자는 알림 칸(aria-live·role=status·role=alert)이 바뀔 때마다 그 글을 듣는다. 실제 앱 틀(SkpViewerApp.mount)에
 * 견본 문서·가짜 뷰어(누른 자리 밑 면 위 점 — putlive251·uilang238 꼴)·실제 측정 도구·패널을 붙이고, 앱 뿌리의 MutationObserver로 흉내 한 걸음(한 틀 — 그 틀의
 * 다음 프레임 부름까지)마다 「읽힐 알림」을 센다. 셈 꼴은 Chromium 접근성 트리 꼴: 칸이 앞 걸음에 트리에 있었고(숨김·aria-hidden·display none 조상 없음) 지금
 * 켜져 있으며(aria-live off 아님) 그 안 마디가 바뀌면 알림, 칸이 글과 함께 새로 트리에 들면(숨김 → 보임·새로 붙음) status·polite는 알리지 않고(화면 낭독기가 버리는
 * 「칸 생김」) alert만 알린다.
 * (가) 측정 중 마우스 옮기기 60번·궤도 끌기 60번·찾기 칸 글자 10자·여는 중 진행 60번 동안 알림 1번 밑(멈춘 뒤 한 번), (나) 같은 찾기 결과·같은 파일 다시 열기·
 * 사라진 뒤 같은 잠깐 알림도 읽힘, (다) role=alert는 오류·경고만(알림 상자 + 소스 글), (라) 띠를 쓰는 화면에서 패널을 연 채 잰 결과를 두 칸이 읽지 않음,
 * (마) 숨었다 보인 칸(고른 것 카드 처음 고름·측정 띠 첫 안내·잠깐 알림·측정값 칸 알림·안내 알림 상자·여는 중 제목·새 판 띠)도 한 박자 뒤 읽힘.
 * 어긴 것 목록 전체를 메시지로 낸다. 시계는 앱을 붙이고 측정 도구를 받은 뒤 가짜(setTimeout·rAF)로, 파일 끝에 관찰자·가짜 시계·측정 도구·덧그림을 거둔다(ci-guard 18·19).
 */
import { readdirSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import type { CameraState } from 'opencad-viewer3d/camera';
import { skpToScene } from '../../src/index';
import { createDoc, type Selection, type SkpDoc } from '../../src/app/doc';
import { SAMPLE_NAME, sampleSkpBytes } from '../../src/app/sample';
import { SkpViewerApp } from '../../src/app/app';
import type { MeasureTool, MeasureToolResult, MeasureViewer } from '../../src/app/measure';
import { Overlay } from '../../src/app/overlay';
import type { Panel } from '../../src/app/panel';
import type { Vcb } from '../../src/app/vcb';
import { decomment } from '../decomment';

type Query = { matches: boolean } | null;
/** 시험에서 부르는 앱 안쪽 */
interface Inner {
  doc: SkpDoc | null;
  panel: Panel;
  panelOpen: boolean;
  viewer: MeasureViewer | null;
  overlay: Overlay | null;
  measureTool: MeasureTool | null;
  vcb: Vcb;
  bandQuery: Query;
  coarseQuery: Query;
  els: {
    viewHost: HTMLElement;
    measureBar: HTMLElement;
    measureText: HTMLElement;
    notice: HTMLElement;
  };
  refreshChrome(): void;
  refreshStatus(): void;
  showNotice(kind: 'error' | 'warn' | 'info', title: string, text: string, light?: boolean): boolean;
  closeNotice(): void;
  setBusy(name: string | null, fraction?: number, stage?: string): void;
  flashMeasure(text: string): void;
  onCamera(c: CameraState): void;
  onMeasure(m: MeasureToolResult | null): void;
}

const SAMPLE = sampleSkpBytes(undefined, (s) => s);
const W = 200;
const FOV = (40 * Math.PI) / 180;
/** 위에서 본 평행 투영(가짜 뷰어 카메라) */
const TOP: CameraState = { target: [0, 0, 0], distance: W / 2 / Math.tan(FOV / 2), yaw: 0, pitch: Math.PI / 2, projection: 'orthographic', fovY: FOV };

const REGION = '[aria-live], [role="status"], [role="alert"], [role="log"]';
/** 트리에 있나: 자신·조상에 숨김(hidden)·aria-hidden·display none이 없다 */
function inTree(el: Element): boolean {
  if (!el.isConnected) return false;
  for (let e: Element | null = el; e; e = e.parentElement)
    if (e.hasAttribute('hidden') || e.getAttribute('aria-hidden') === 'true' || (e as HTMLElement).style?.display === 'none') return false;
  return true;
}
const cellName = (el: Element): string => `${el.localName}.${[...el.classList].join('.')}`;
const textOf = (el: Element): string => (el.textContent ?? '').replace(/\s+/g, ' ').trim();

interface Said {
  cell: string;
  text: string;
}
const brief = (said: readonly Said[]): string => said.map((s) => `${s.cell} 「${s.text.slice(0, 40)}」`).join(', ') || '없음';

/** 파일 끝에 끊는 관찰자 */
const observers: MutationObserver[] = [];

/** 앱 뿌리의 읽힐 알림: step()은 앞 걸음 뒤 바뀐 칸 가운데 읽힐 것(칸 이름·글) */
function listen(root: Element): () => Said[] {
  const was = new WeakMap<Element, boolean>();
  const mark = (): void => {
    for (const r of root.querySelectorAll(REGION)) was.set(r, inTree(r));
  };
  const obs = new MutationObserver(() => {});
  obs.observe(root, { subtree: true, childList: true, characterData: true });
  observers.push(obs);
  mark();
  return () => {
    const changed = new Set<Element>();
    const fresh = new Set<Element>();
    for (const r of obs.takeRecords()) {
      const t = r.target instanceof Element ? r.target : r.target.parentElement;
      const cell = t?.closest(REGION);
      if (cell) changed.add(cell);
      for (const n of r.addedNodes) if (n instanceof Element) for (const x of [n, ...n.querySelectorAll(REGION)]) if (x.matches(REGION)) fresh.add(x);
    }
    const out: Said[] = [];
    for (const c of changed)
      if (was.get(c) && !fresh.has(c) && inTree(c) && c.getAttribute('aria-live') !== 'off' && textOf(c)) out.push({ cell: cellName(c), text: textOf(c) });
    // alert는 새로 트리에 들어도(붙음·숨김 → 보임) 읽힌다
    for (const c of root.querySelectorAll('[role="alert"]'))
      if (inTree(c) && (!was.get(c) || fresh.has(c)) && textOf(c)) out.push({ cell: cellName(c), text: textOf(c) });
    mark();
    return out;
  };
}

/** 조건을 시간으로 기다린다(진짜 시계 — 마감 5초, 공용 규칙 13번) */
async function until(ok: () => boolean, ms = 5000): Promise<void> {
  for (const end = Date.now() + ms; !ok() && Date.now() < end; ) await new Promise((r) => setTimeout(r, 10));
  if (!ok()) throw new Error(`${ms} ms 안에 기다린 일이 일어나지 않음: ${String(ok)}`);
}

let inner: Inner | null = null;

/** 앱 틀에 견본 문서를 연 꼴로(패널 열림 — matchMedia 없는 jsdom의 처음 꼴) */
function mountApp(): { app: SkpViewerApp; a: Inner; root: HTMLElement; d: SkpDoc } {
  history.replaceState(null, '', '/opencad-skp/');
  const root = document.body.appendChild(document.createElement('div'));
  root.id = 'app';
  const app = new SkpViewerApp(root);
  app.mount();
  const a = app as unknown as Inner;
  inner = a;
  const d = createDoc(SAMPLE_NAME, SAMPLE.length, { scene: skpToScene(SAMPLE, { name: SAMPLE_NAME, outline: true }), ms: 12 });
  a.doc = d;
  a.panel.show(d);
  a.refreshChrome();
  return { app, a, root, d };
}

/** 가짜 뷰어(측정 도구 몫 — 카메라 바뀜은 시험이 알린다)와 실제 덧그림을 앱 자리에 */
function addViewer(a: Inner): { ptr(type: string, x: number, y: number, buttons?: number): void; orbit(c: CameraState): void } {
  const canvas = document.createElement('canvas');
  Object.defineProperty(canvas, 'clientWidth', { get: () => W });
  Object.defineProperty(canvas, 'clientHeight', { get: () => W });
  a.els.viewHost.append(canvas);
  const cams = new Set<(c: CameraState) => void>();
  let cam = TOP;
  const viewer = {
    canvas,
    pick: (x: number, y: number) => ({ kind: 'mesh', id: 'fake', index: 0, point: [x - W / 2, W / 2 - y, 0] }),
    getCamera: () => cam,
    onCameraChange: (cb: (c: CameraState) => void) => {
      cams.add(cb);
      return () => cams.delete(cb);
    },
    getRenderMode: () => 'wireframe',
    section: null,
    viewCubeSize: 0,
    setViewCubeSize: () => {},
    // 고르기 강조(앱 paintSelection — 고른 것 카드 시험)
    isVisible: () => true,
    highlight: () => {},
    highlightRanges: () => {},
    setHighlightSegments: () => {},
  };
  const overlay = new Overlay(a.els.viewHost);
  overlay.attach(viewer as never);
  a.viewer = viewer as unknown as MeasureViewer;
  a.overlay = overlay;
  return {
    ptr(type, x, y, buttons = 0) {
      const e = new MouseEvent(type, { clientX: x, clientY: y, button: 0, buttons, bubbles: true });
      Object.defineProperty(e, 'pointerId', { value: 1 });
      Object.defineProperty(e, 'pointerType', { value: 'mouse' });
      canvas.dispatchEvent(e);
      overlay.paintNow();
    },
    orbit(c) {
      cam = c;
      for (const cb of cams) cb(c);
      a.onCamera(c);
      overlay.paintNow();
    },
  };
}

/** 가짜 시계: 앱이 거는 시계·다음 프레임 부름(측정 도구를 받은 뒤 — 받기는 진짜 시계로 기다린다) */
const fakeClock = (): void => void vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'requestAnimationFrame', 'cancelAnimationFrame'] });

beforeAll(async () => {
  // 앱이 기다리지 않고 받는 조각(탭 몸통 — panel.ts loadPanelTabs, 측정 도구)을 미리 받아 둔다(ci-guard 5 — 둘 다 맨 위 곁효과 없음)
  await (await import('../../src/app/panel')).loadPanelTabs();
  await import('../../src/app/measure');
  if (typeof Element.prototype.scrollIntoView !== 'function') Element.prototype.scrollIntoView = () => {};
});
afterEach(() => {
  // 파일 끝 정리(ci-guard 18·19): 관찰자를 끊고, 가짜 시계를 되돌리고(걸린 가짜 시계는 버림), 측정 도구·덧그림을 거두고 문서를 비운다
  for (const o of observers.splice(0)) o.disconnect();
  vi.useRealTimers();
  const a = inner;
  inner = null;
  if (a) {
    a.measureTool?.dispose();
    a.measureTool = null;
    a.overlay?.dispose();
    a.overlay = null;
    a.viewer = null;
    a.doc = null;
  }
  document.body.innerHTML = '';
  history.replaceState(null, '', '/');
  vi.restoreAllMocks();
});

describe('291차 (가) 잦게 바뀌는 글 — 움직이는 동안 알림 칸 글이 1초에 여러 번 바뀌지 않고 멈춘 뒤 한 번', () => {
  it('측정 중 마우스 옮기기 60번(1초)은 툴팁 글을 보이기만 하고 알리지 않으며 멈춘 뒤 한 번 알린다, 궤도 끌기 60번은 알림 0', async () => {
    const { app, a, root } = mountApp();
    // 넓은 마우스 화면(측정 띠를 쓰지 않음)
    a.bandQuery = a.coarseQuery = { matches: false };
    const v = addViewer(a);
    app.toggleMeasure(true);
    await until(() => !!a.measureTool?.active);
    expect(a.measureTool?.active).toBe(true);
    fakeClock();
    const step = listen(root);
    const frame = (ms = 16): Said[] => (vi.advanceTimersByTime(ms), step());
    const bad: string[] = [];
    // 줄자 시작점 — 그 뒤 툴팁은 추정 이름과 시작점에서 커서까지 길이(그리기 틀마다 바뀜)
    v.ptr('pointermove', 40, 100);
    v.ptr('pointerdown', 40, 100, 1);
    v.ptr('pointerup', 40, 100);
    frame(1000);
    const tip = root.querySelector<HTMLElement>('.measure-tip');
    expect(tip?.style.display).toBe('block');
    const seen = new Set<string>();
    const moving: Said[] = [];
    for (let i = 1; i <= 60; i++) {
      v.ptr('pointermove', 40 + i, 100 + (i % 5));
      seen.add(tip!.textContent ?? '');
      moving.push(...frame());
    }
    // 보이는 글은 줄이지 않는다: 툴팁은 움직임마다 새 길이
    expect(seen.size).toBeGreaterThan(30);
    if (moving.length > 1) bad.push(`측정 중 마우스 60번(1초): 알림 ${moving.length}번 — ${brief(moving.slice(0, 3))} …`);
    const rest = frame(600).filter((s) => s.cell.includes('measure-tip'));
    if (rest.length !== 1 || rest[0]!.text !== textOf(tip!)) bad.push(`마우스를 멈춘 뒤 0.6초: 툴팁 알림 ${rest.length}번(지금 글 한 번이어야 — ${brief(rest)})`);
    // 궤도 끌기 60번(카메라 바뀜 — 측정 도구 다시 추정·앱 카메라 띠·이전 보기 기록)
    const orbit: Said[] = [];
    for (let i = 1; i <= 60; i++) {
      v.orbit({ ...TOP, yaw: i * 0.02 });
      orbit.push(...frame());
    }
    if (orbit.length > 1) bad.push(`궤도 끌기 60번(1초): 알림 ${orbit.length}번 — ${brief(orbit.slice(0, 3))}`);
    expect(bad).toEqual([]);
  });

  it('찾기 칸에 글자 10자(150 ms 간격 — 120 ms 미룸이 글자마다 걸림)는 찾은 수를 보이기만 하고 입력이 멈춘 뒤 한 번 알린다 — 같은 찾기를 다시 해도 알림((나))', async () => {
    const { a, root, d } = mountApp();
    d.panelTab = 'outline';
    a.panel.rerender();
    await until(() => !!root.querySelector('#outline-search'));
    const input = root.querySelector<HTMLInputElement>('#outline-search')!;
    expect(input).not.toBeNull();
    fakeClock();
    const step = listen(root);
    const frame = (ms = 16): Said[] => (vi.advanceTimersByTime(ms), step());
    const bad: string[] = [];
    const typed: Said[] = [];
    for (const ch of 'abcdefghij') {
      input.value += ch;
      input.dispatchEvent(new Event('input', { bubbles: true }));
      typed.push(...frame(150));
    }
    const note = root.querySelector<HTMLElement>('.search-note:not([hidden])');
    expect(note && textOf(note)).toBeTruthy();
    if (typed.length > 1) bad.push(`찾기 칸 글자 10자: 알림 ${typed.length}번 — ${brief(typed.slice(0, 3))} …`);
    const calm = frame(1000).filter((s) => s.cell.includes('search-note'));
    if (calm.length !== 1) bad.push(`입력이 멈춘 뒤 1초: 찾은 수 알림 ${calm.length}번(한 번이어야)`);
    // 같은 찾기 한 번 더(같은 글 — 같은 찾은 수)
    input.dispatchEvent(new Event('input', { bubbles: true }));
    const again = [...frame(150), ...frame(1000)].filter((s) => s.cell.includes('search-note'));
    if (again.length !== 1) bad.push(`같은 찾기 결과 두 번째: 알림 ${again.length}번(한 번이어야)`);
    expect(bad).toEqual([]);
  });
});

describe('291차 (마)(다)(라)(나) — 숨었다 보인 칸·role=alert·두 칸·같은 글 다시', () => {
  it('고른 것 카드·측정 띠·잠깐 알림·측정값 칸·알림 상자·여는 중 제목·새 판 띠가 숨었다 보이면 한 박자 뒤 읽히고, 안내 알림은 status·오류는 alert, 패널을 연 띠 화면의 결과는 한 칸, 여는 중 진행 60번은 알림 0', async () => {
    const { app, a, root, d } = mountApp();
    // 띠를 쓰는 화면(휴대폰·손가락 기기), 패널 닫음(고른 것 카드가 뜸)
    a.bandQuery = a.coarseQuery = { matches: true };
    a.panelOpen = false;
    a.refreshChrome();
    // 측정 도구를 먼저 받아 둔다(받기는 진짜 시계) — 끈 채로 시작
    addViewer(a);
    app.toggleMeasure(true);
    await until(() => !!a.measureTool?.active);
    app.toggleMeasure(false);
    await until(() => !a.measureTool?.active);
    fakeClock();
    const step = listen(root);
    const frame = (ms = 16): Said[] => (vi.advanceTimersByTime(ms), step());
    const bad: string[] = [];
    /** 칸이 뜬 틀(읽히지 않음)과 0.2초 안 뒤 틀에서 그 칸 알림 수 */
    const later = (cell: string): number => [...frame(), ...frame(100), ...frame(100)].filter((s) => s.cell.includes(cell)).length;

    // ① 고른 것 카드 처음 고름
    app.select({ kind: 'material', name: d.materials[0]!.name } as Selection);
    const card = later('mb-text');
    if (card < 1) bad.push('(마) 고른 것 카드 처음 고름: 카드와 함께 트리에 든 글이 0.2초 안에 읽히지 않음');
    app.select(null);
    frame();
    // ② 측정을 켤 때 첫 안내(측정 띠와 함께)
    app.toggleMeasure(true);
    await vi.advanceTimersByTimeAsync(0);
    expect([a.measureTool?.active, a.els.measureBar.hidden]).toEqual([true, false]);
    if (later('mb-text') < 1) bad.push('(마) 측정을 켤 때 측정 띠 첫 안내가 0.2초 안에 읽히지 않음');
    // ③ 측정 띠 잠깐 알림(숨은 칸에 넣고 보임) — 사라진 뒤 같은 알림도
    a.flashMeasure('복사했습니다');
    if (later('measure-flash') < 1) bad.push('(마) 측정 띠 잠깐 알림 처음: 0.2초 안에 읽히지 않음');
    frame(2000);
    a.flashMeasure('복사했습니다');
    if (later('measure-flash') < 1) bad.push('(나)(마) 사라진 뒤 같은 잠깐 알림: 0.2초 안에 읽히지 않음');
    // ④ 측정값 칸 알림(넓은 화면 자리 — 칸이 3D 보기 오른쪽 아래, 친 것 없이 넣기)
    a.bandQuery = a.coarseQuery = { matches: false };
    a.refreshStatus();
    a.vcb.input.value = '';
    a.vcb.el.dispatchEvent(new Event('submit', { cancelable: true }));
    if (later('vcb-msg') < 1) bad.push('(마) 측정값 칸 알림(넣지 못한 까닭): 0.2초 안에 읽히지 않음');
    a.bandQuery = a.coarseQuery = { matches: true };
    a.refreshStatus();
    frame();
    // ⑤ 알림 상자: 안내(2점 투시 거절 꼴)는 role=status이고 한 박자 뒤 읽힘, 오류는 role=alert로 뜰 때 읽힘
    a.showNotice('info', '2점 투시로 바꿀 수 없습니다', '옆에서 보도록 돌린 뒤 다시 켜세요.', true);
    const infoRole = a.els.notice.getAttribute('role');
    if (infoRole !== 'status') bad.push(`(다) 안내 알림 상자 role=${infoRole}(오류가 아닌 안내는 status)`);
    if (later('notice') < 1) bad.push('(마) 안내 알림 상자가 0.2초 안에 읽히지 않음');
    a.closeNotice();
    frame();
    a.showNotice('error', '측정 도구를 열 수 없습니다', '다시 시도하세요.');
    const errRole = a.els.notice.getAttribute('role');
    if (errRole !== 'alert') bad.push(`(다) 오류 알림 상자 role=${errRole}(오류는 alert)`);
    if (later('notice') < 1) bad.push('오류 알림 상자가 읽히지 않음');
    a.closeNotice();
    frame();
    // ⑥ 띠를 쓰는 화면에서 패널을 연 채 잰 결과: 측정 띠 글과 패널 아래 띠가 같은 결과를 함께 읽지 않는다(한 칸만)
    app.setPanelOpen(true);
    frame(300);
    a.onMeasure({ kind: 'tape', a: [0, 0, 0], b: [30, 40, 0], distance: 50, dx: 30, dy: 40, dz: 0 });
    const value = textOf(a.els.measureText.querySelector('.mb-value')!);
    expect(value).toMatch(/50/);
    const both = frame().filter((s) => s.text.includes(value));
    if (both.length !== 1) bad.push(`(라) 패널을 연 띠 화면의 결과 「${value}」: ${both.length}칸이 읽음 — ${brief(both)}`);
    app.setPanelOpen(false);
    app.toggleMeasure(false);
    frame(300);
    // ⑦ 여는 중 제목: 덮개와 함께 뜬 제목이 읽히고, 진행 60번(1초)은 알림 0, 같은 파일 다시 열기도 읽힘
    a.setBusy('같은.skp', 0.05, '읽는 중');
    if (later('busy-title') < 1) bad.push('(마) 여는 중 덮개 제목 「… 여는 중…」이 0.2초 안에 읽히지 않음');
    const progress: Said[] = [];
    for (let i = 1; i <= 60; i++) {
      a.setBusy('같은.skp', i / 60, i < 30 ? '읽는 중' : '올리는 중');
      progress.push(...frame());
    }
    if (progress.length) bad.push(`(가) 여는 중 진행 60번(1초): 알림 ${progress.length}번 — ${brief(progress.slice(0, 3))}`);
    a.setBusy(null);
    frame();
    a.setBusy('같은.skp', 0, '읽는 중');
    if (later('busy-title') < 1) bad.push('(나)(마) 같은 파일 다시 열기: 제목이 0.2초 안에 읽히지 않음');
    a.setBusy(null);
    frame();
    // ⑧ 새 판 띠
    app.offerUpdate(() => {});
    if (later('update-bar') < 1) bad.push('(마) 새 판 띠가 0.2초 안에 읽히지 않음');
    expect(bad).toEqual([]);
  });
});

describe('291차 (다) role=alert는 오류·경고만(소스 글)', () => {
  const dir = resolve(__dirname, '../../src/app');
  /** 주석을 뺀 소스 글(주석 낱말을 세지 않게 — 290차 시험 틀 잘못) */
  const code = decomment;
  it("src/app에서 'alert'를 쓰는 곳은 알림 상자(처음 칸·종류로 고르는 줄)·속성 사전 칸 받기 실패·탭 몸통 받기 실패·「주소로 열기」 창의 받지 않는 주소 까닭(유입 ④-1)·판 부품을 찾지 못한 까닭(563차)·앞 판의 부품과 견주지 못한 까닭(572차)·조립 그림을 만들지 못한 까닭(589차)·치수 도면을 그리지 못한 까닭(590차)·조립 차례를 정하지 못한 까닭(603차)·작업 묶음을 만들지 못한 까닭(591차)·읽지 못한 값(598차)·가구 번호로 쓸 수 없는 값 까닭(592차)·재단 배치의 쓸 수 없는 값 까닭(565차)·이름표 용지의 쓸 수 없는 값 까닭(571차)·엣지 테이프의 읽을 수 없는 두께 까닭(575차)·각재 자르기의 쓸 수 없는 값 까닭(579차)·이미 자른 개수의 쓸 수 없는 값 까닭(595차)·작업장 화면의 없는 번호 까닭(601차)·철물을 세지 못한 까닭(596차)·모으지 못한 까닭과 읽지 못한 값(609차)·장부에 적지 못한 까닭(610차)·무늬를 이을 묶음에 더하지 못한 까닭(611차)·톱의 한계로 받지 못한 까닭(612차)·철물 구멍의 틀에 받지 못한 까닭(613차)뿐 — 알림 상자는 안내(info)를 status로", () => {
    const counts: Record<string, number> = {};
    for (const f of readdirSync(dir).filter((x) => x.endsWith('.ts'))) {
      const n = (code(readFileSync(resolve(dir, f), 'utf8')).match(/'alert'/g) ?? []).length;
      if (n) counts[f] = n;
    }
    const app = code(readFileSync(resolve(dir, 'app.ts'), 'utf8'));
    const bad: string[] = [];
    if (JSON.stringify(counts) !== JSON.stringify({ 'apartview.ts': 1, 'app.ts': 2, 'attrview.ts': 1, 'backview.ts': 1, 'barview.ts': 1, 'checkview.ts': 1, 'compareview.ts': 1, 'costview.ts': 1, 'doorview.ts': 2, 'drawview.ts': 1, 'dropview.ts': 2, 'edgeview.ts': 1, 'finishview.ts': 2, 'fitview.ts': 3, 'frontview.ts': 2, 'furnview.ts': 1, 'goodsview.ts': 1, 'hangview.ts': 2, 'hingeview.ts': 2, 'holeview.ts': 2, 'insideview.ts': 2, 'installview.ts': 3, 'labelview.ts': 1, 'leadview.ts': 1, 'lightview.ts': 2, 'loadview.ts': 2, 'matchview.ts': 1, 'nestview.ts': 3, 'nicheview.ts': 2, 'openurl.ts': 1, 'packview.ts': 1, 'paintview.ts': 1, 'panel.ts': 1, 'platesview.ts': 2, 'poolview.ts': 2, 'proposalview.ts': 1, 'quoteview.ts': 2, 'railview.ts': 2, 'recut.ts': 1, 'remakeview.ts': 3, 'resizeview.ts': 1, 'routeview.ts': 2, 'rowview.ts': 2, 'runview.ts': 1, 'setsview.ts': 1, 'sheetsview.ts': 1, 'shopview.ts': 4, 'sizeview.ts': 1, 'stepview.ts': 1, 'stockview.ts': 1, 'topview.ts': 2, 'versusview.ts': 1 })) bad.push(`'alert' 자리 ${JSON.stringify(counts)}`);
    if (!app.includes("n.setAttribute('role', kind === 'info' ? 'status' : 'alert');")) bad.push('showNotice가 role을 종류로 고르지 않음(안내도 alert)');
    expect(bad).toEqual([]);
  });
});

describe('291차 (B) 워크플로 — Node 20 판 액션이 다시 들어오지 않고, 기준 보고서 작업은 배포 작업을 기다리지 않는다(소스 글)', () => {
  const dir = resolve(__dirname, '../../.github/workflows');
  const read = (f: string): string => readFileSync(resolve(dir, f), 'utf8');
  it('캐시 액션(cache·cache/restore·cache/save)은 v5 밑, 결과 올리기(upload-artifact)는 v6 밑이면 실패 — v4·upload-artifact v5는 Node 20 판(「Node.js 20 is deprecated」)', () => {
    const bad: string[] = [];
    let n = 0;
    for (const f of readdirSync(dir).filter((x) => /\.ya?ml$/.test(x)))
      for (const m of read(f).matchAll(/uses: (actions\/(cache(?:\/restore|\/save)?|upload-artifact)@v(\d+))/g)) {
        n++;
        if (Number(m[3]) < (m[2] === 'upload-artifact' ? 6 : 5)) bad.push(`${f}: ${m[1]}`);
      }
    expect(n).toBeGreaterThanOrEqual(10);
    expect(bad).toEqual([]);
  });
  it('deploy.yml 기준 보고서 작업은 needs 없이 같은 vite build로 스스로 빌드하고(배포 작업의 빌드 캐시를 받지 않음) 글꼴 기다림 10분·작업 15분', () => {
    const s = read('deploy.yml');
    const job = s.slice(s.indexOf('\n  baseline-reports:\n'));
    expect(job.length).toBeGreaterThan(100);
    expect(job).not.toMatch(/\n {4}needs:/);
    expect(job).toMatch(/\n {4}timeout-minutes: 15\n/);
    expect(job).toMatch(/\n {8}run: npx vite build\n/);
    expect(job).not.toContain('key: mobile-baseline-${{ github.sha }}');
    expect(job).toMatch(/Wait for mobile audit tools[^\n]*\n(?: {8}[^\n]*\n)*? {8}timeout-minutes: 10\n/);
  });
  it('297차 한글 글꼴 캐시: PR 휴대폰 검사의 받기만 앞 이미지 판 머리(restore-keys)로도 받고, 그 남기기·main 배포 받기·남기기는 정확한 열쇠만(NC 283차 꼴)', () => {
    // 워크플로를 단계로 나눠 noto-cjk 캐시 단계만(단계 앞 주석은 그 앞 단계 몫 — actions/cache 줄이 없는 단계는 빠짐)
    const steps = (f: string): string[] =>
      read(f)
        .split(/\n(?=\s*- (?:name|uses):)/)
        .filter((s) => /noto-cjk/.test(s) && /actions\/cache\/(?:restore|save)@/.test(s));
    const exact = /key: \$\{\{ steps\.glyph-key\.outputs\.key \}\}/;
    const bad: string[] = [];
    const pr = steps('mobile-validation.yml');
    const restores = pr.filter((s) => /cache\/restore@/.test(s));
    if (restores.length !== 1 || restores.some((s) => !exact.test(s) || !/restore-keys: \$\{\{ steps\.glyph-key\.outputs\.prefix \}\}/.test(s)))
      bad.push(`mobile-validation 글꼴 받기 ${restores.length}곳 — validate-mobile 하나, 정확한 열쇠 + 앞 머리 restore-keys여야`);
    const exactOnly = [...pr.filter((s) => /cache\/save@/.test(s)), ...steps('deploy.yml')];
    if (exactOnly.length !== 3) bad.push(`정확한 열쇠만 쓸 글꼴 캐시 단계 ${exactOnly.length}곳(PR 남기기 1·배포 받기 1·남기기 1이어야)`);
    for (const s of exactOnly) if (/restore-keys/.test(s) || !exact.test(s)) bad.push(`정확한 열쇠만이어야: ${s.trim().split('\n')[0]}`);
    const prefixes = read('mobile-validation.yml').split('echo "prefix=noto-cjk-${ImageOS:-}-$RUNNER_ARCH-" >> "$GITHUB_OUTPUT"').length - 1;
    if (prefixes !== 1) bad.push(`열쇠 단계 머리 출력 ${prefixes}곳(하나여야)`);
    // 앞 판 파일을 받으면(cache-hit false) 스크립트가 캐시 길 — apt·묶기(새 열쇠로 남기기)는 받은 파일을 풀지 못할 때만
    const sh = readFileSync(resolve(dir, '../korean-glyphs.sh'), 'utf8');
    if (!sh.includes('if [ -s "$c/files.tar" ] && sudo tar -xpf "$c/files.tar" -C / && sudo fc-cache -s; then')) bad.push('korean-glyphs.sh 캐시 길 줄이 바뀜');
    if (!sh.includes('if [ "$rc" = 0 ] && [ "${GLYPH_STAGE:-0}" = 1 ] && [ "$how" = image-lists ]; then')) bad.push('korean-glyphs.sh 묶기 조건(이미지 목록 apt 길만)이 바뀜');
    expect(bad).toEqual([]);
  });
  it('301차 main 배포: 시험은 PR CI와 같은 조각(같은 명령·조각 수), 빌드·시험 작업은 읽기 권한만, 올리기는 둘 다 통과한 뒤 빌드 작업이 남긴 같은 열쇠의 dist로(없으면 실패)', () => {
    const s = read('deploy.yml');
    const ci = read('ci.yml');
    /** 작업 하나의 글(다음 작업 머리 앞까지) */
    const job = (text: string, name: string): string => {
      const i = text.indexOf(`\n  ${name}:\n`);
      if (i < 0) return '';
      const rest = text.slice(i + 1);
      const j = rest.slice(1).search(/\n {2}[a-z][\w-]*:\n/);
      return j < 0 ? rest : rest.slice(0, j + 2);
    };
    const bad: string[] = [];
    const [build, test, deploy, ciTest] = [job(s, 'build'), job(s, 'test'), job(s, 'deploy'), job(ci, 'test')];
    if (!build || !test || !deploy || !ciTest) bad.push(`작업이 없음(build ${!!build} · test ${!!test} · deploy ${!!deploy} · ci test ${!!ciTest})`);
    // 같은 조각: matrix·이름·vitest 명령 줄이 ci.yml 시험 작업과 같다
    const shards = (t: string): string => /\n {8}shard: (\[[\d, ]+\])\n/.exec(t)?.[1] ?? '없음';
    const runLine = (t: string): string => /\n {6}- run: (npx vitest run --shard=[^\n]+)\n/.exec(t)?.[1] ?? '없음';
    const n = JSON.parse(shards(ciTest).replace('없음', '[]')).length as number;
    if (shards(test) !== shards(ciTest) || runLine(test) !== runLine(ciTest) || runLine(test) !== `npx vitest run --shard=\${{ matrix.shard }}/${n}` || !test.includes(`name: test (\${{ matrix.shard }}/${n})`))
      bad.push(`조각이 PR CI와 다름(배포 ${shards(test)} ${runLine(test)} · ci ${shards(ciTest)} ${runLine(ciTest)})`);
    if (/\n\s*- run: npm test\n/.test(s)) bad.push('배포에 조각 없는 전체 시험(npm test)이 남음');
    const runnerInfo = (t: string): string => /\n {6}- name: Runner info\n {8}run: \|\n {10}([^\n]+)\n/.exec(t)?.[1] ?? '없음';
    if (runnerInfo(test) === '없음' || runnerInfo(test) !== runnerInfo(ciTest)) bad.push(`조각 작업 러너 정보 줄(${runnerInfo(test)})`);
    if (!/\n {4}timeout-minutes: \d+\n/.test(test)) bad.push('조각 작업 timeout-minutes 없음');
    // 권한: build·test는 읽기만, deploy는 위(contents: write)를 받는다
    for (const [name, t] of [['build', build], ['test', test]] as const) if (!/\n {4}permissions:\n {6}contents: read\n/.test(t)) bad.push(`${name} 권한이 읽기만이 아님`);
    if (/\n {4}permissions:/.test(deploy) || !/\npermissions:\n {2}contents: write\n/.test(s)) bad.push('deploy 권한(위 contents: write를 받아야)');
    // 빌드는 휴대폰 검사가 받는 기준 빌드 열쇠로 남기고, 올리기는 둘 다 통과한 뒤 같은 열쇠로 받는다(없으면 실패)
    const key = 'key: mobile-baseline-${{ github.sha }}';
    if (!/\n {6}- run: npm run build\n/.test(build) || !build.includes('uses: actions/cache/save@v5') || !build.includes(key) || !/\n {6}- run: npm run test:seo\n/.test(build)) bad.push('build 작업(빌드·기준 빌드 캐시 남기기·두 검사)');
    if (!/\n {4}needs: \[build, test\]\n/.test(deploy)) bad.push('deploy가 needs [build, test]가 아님');
    if (!/uses: actions\/cache\/restore@v5\n {8}with:\n {10}path: dist\n {10}key: mobile-baseline-\$\{\{ github\.sha \}\}\n {10}fail-on-cache-miss: true\n/.test(deploy)) bad.push('deploy가 같은 열쇠의 dist를 fail-on-cache-miss로 받지 않음');
    // 488차: 올리기 액션이 판 태그(@v4)에서 커밋 SHA 고정(@84c30a85… # v4.1.0)으로 바뀜 — 판 글자 없이 액션 이름까지만 찾는다
    if (deploy.indexOf('Restore this commit') < 0 || deploy.indexOf('Restore this commit') > deploy.indexOf('peaceiris/actions-gh-pages@')) bad.push('deploy — dist 받기가 올리기 앞이 아님');
    // 휴대폰 검사는 PR 기준 커밋(= 이 main 커밋)의 같은 머리 열쇠로 받는다
    if (!mobile().includes('key: mobile-baseline-${{ github.event.pull_request.base.sha }}')) bad.push('휴대폰 검사가 받는 기준 빌드 열쇠가 바뀜');
    // 그대로 둘 것: 같은 이름 실행 묶음(concurrency)
    if (!/\nconcurrency:\n {2}group: pages\n {2}cancel-in-progress: true\n/.test(s)) bad.push('concurrency가 바뀜');
    expect(bad).toEqual([]);
    function mobile(): string {
      return read('mobile-validation.yml');
    }
  });
});
