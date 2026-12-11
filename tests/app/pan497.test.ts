// @vitest-environment jsdom
/**
 * 497차(리드 결정 12-11 — STEP 501차 꼴 + 490차 「남음」 열넷째):
 * ① 끌지 않는 화면 이동(WCAG 2.5.7 끄는 동작·2.5.1 몸짓 — README 179차 후보 「임의 자리 확대·옮기기는 두 손가락만」): 확대·축소는 318차가 표준 뷰 메뉴에 두었고,
 *    3D 임의 화면 이동은 오른쪽·가운데 끌기(마우스)·두 손가락 끌기(손가락)뿐이었다. 근거 WCAG 2.2 Understanding 2.5.7(STEP 501차가 읽은 것 — 인용만:
 *    「the map has up/down/left/right buttons to move the view」). 표준 뷰 메뉴 「확대」·「축소」 다음(메뉴 끝)에 「모형을 왼쪽으로」·「오른쪽으로」·「위로」·「아래로」
 *    (모형이 화면에서 그쪽으로 — 끌기와 같은 방향, 화면 높이의 1/5씩). 계산은 장면 카메라 조각(scenecam.ts panView — 코어 cameraBasis, 굴림 포함 · 렌즈 이동 그대로),
 *    걷는 중엔 두지 않음(확대·축소와 같은 갈래), 확대·축소처럼 장면 재생 멈춤·「보기를 움직였음」.
 * ② 335차 판단 거리 「되돌리기 남은 시간 글 없음(매초 바꿔 말하면 끼어듦)」: WCAG 2.2.6 Understanding 「Timeouts should be displayed to the user once at the beginning
 *    of the related task or process and not at each step.」 — 매초 바꾸지 않는 것은 같고, 몇 초인지 한 번 말하는 글이 없었다 → 지운 알림 글에 「10초 안에 되돌릴 수 있습니다.」 한 번.
 *    (같은 줄의 「파일별 안내 기억이 지워짐을 알리는 글 없음」은 같은 문서 「keep the user data for at least 20 hours」·「within the content provider's knowledge or control」로
 *    풀림 — 같음: 시간으로 지우지 않고 브라우저 지움은 앱 밖 — 가드는 expiry335 자료 자리 표.)
 * 실제 앱(SkpViewerApp.mount + 실제 코어 뷰어 — 캔버스 문맥만 가짜 WebGL2, gestures318·undo317 꼴), 기다림은 조건과 마감 시간(공용 규칙 13번),
 * 지운 뒤 1초 셈은 모아 두고 시험이 울린다(undo317 꼴), 파일 끝에 가짜·전역을 되돌린다(공용 규칙 18·19번).
 */
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { cameraBasis, computeFrame, projectToScreen, type CameraState } from 'opencad-viewer3d/camera';
import { FakeGL, fake2d } from '../fakegl/fakegl';
import { catalogs } from '../../site/i18n.mjs';
import { skpToScene } from '../../src/index';
import { createDoc, type SkpDoc } from '../../src/app/doc';
import { SAMPLE_NAME, sampleSkpBytes } from '../../src/app/sample';
import { LAYOUT_KEY } from '../../src/app/layout';
import { RecentStore, recentId, type RecentBackend, type RecentData, type RecentEntry } from '../../src/app/recent';
import * as CAM from '../../src/app/scenecam';
import { SkpViewerApp } from '../../src/app/app';

/** 장면 카메라 조각의 panView(고치기 전 셈에서도 typecheck가 서게 이름으로 꺼냄 — 없으면 undefined) */
type PanView = (c: CameraState, dx: number, dy: number) => CameraState;
const panView = (dx: number, dy: number, c: CameraState): CameraState => ((CAM as Record<string, unknown>).panView as PanView)(c, dx, dy);

const LANGS = ['en', 'ja', 'zh-CN', 'de'] as const;
const dict = (lang: string): Record<string, string> => (catalogs as Record<string, Record<string, string>>)[lang] ?? {};
const UNDO_TIME = '10초 안에 되돌릴 수 있습니다.';

/** [메뉴 글, dx, dy(화면 높이의 몇 배 — 모형이 오른쪽·위로 +)] */
const PAN_ITEMS: [string, number, number][] = [
  ['모형을 왼쪽으로', -0.2, 0],
  ['모형을 오른쪽으로', 0.2, 0],
  ['모형을 위로', 0, 0.2],
  ['모형을 아래로', 0, -0.2],
];

// ───────────────────────── ① 화면 이동 계산(scenecam panView) ─────────────────────────

/** [이름, 방위각, 앙각, 굴림(라디안), 투영, 렌즈 이동 shiftY, dx, dy] */
const PAN: [string, number, number, number, 'perspective' | 'orthographic', number, number, number][] = [
  ['원근 · 정면 · 왼쪽', 0, 0, 0, 'perspective', 0, -0.2, 0],
  ['원근 · 비스듬 · 오른쪽', 0.7, 0.4, 0, 'perspective', 0, 0.2, 0],
  ['원근 · 비스듬 · 위', 0.7, 0.4, 0, 'perspective', 0, 0, 0.2],
  ['평행 · 비스듬 · 아래', -1.1, -0.3, 0, 'orthographic', 0, 0, -0.2],
  ['평행 · 굴림 0.5 · 오른쪽', 0.3, 0.2, 0.5, 'orthographic', 0, 0.2, 0],
  ['원근 · 굴림 -0.8 · 위', 2, 0.9, -0.8, 'perspective', 0, 0, 0.2],
  ['2점 투시(앙각 0 · 렌즈 이동 0.3) · 위', 1.2, 0, 0, 'perspective', 0.3, 0, 0.2],
];
const W = 800;
const H = 600;

describe('497차 ① 화면 이동 계산 — 모형이 화면에서 그쪽으로 화면 높이의 dx·dy배(보는 방향·거리·굴림·렌즈 이동 그대로)', () => {
  it.each(PAN)('%s', (_n, yaw, pitch, roll, projection, shiftY, dx, dy) => {
    const cam: CameraState = { target: [10, -5, 3], distance: 50, yaw, pitch, roll, projection, fovY: 0.8, shiftY };
    const sphere = { center: [10, -5, 3], radius: 20 };
    const next = panView(dx, dy, cam);
    const at0 = projectToScreen(computeFrame(cam, W, H, sphere), cam.target)!;
    const at = projectToScreen(computeFrame(next, W, H, sphere), cam.target)!;
    expect(at[0] - at0[0]).toBeCloseTo(dx * H, 6);
    expect(at[1] - at0[1]).toBeCloseTo(-dy * H, 6);
    expect([next.distance, next.yaw, next.pitch, next.roll, next.fovY, next.projection, next.shiftY]).toEqual([50, yaw, pitch, roll, 0.8, projection, shiftY]);
    // 받은 카메라는 그대로(새 대상점)
    expect(cam.target).toEqual([10, -5, 3]);
  });
});

// ───────────────────────── 실제 앱 ─────────────────────────

/** 메모리 바탕 최근 문서 저장소(undo317 꼴 — 지우기·되돌리기에 쓰는 것만) */
class MemBackend implements RecentBackend {
  rows = new Map<string, RecentEntry>();
  bytes = new Map<string, RecentData>();
  async entries(): Promise<RecentEntry[]> {
    return [...this.rows.values()].map((e) => ({ ...e }));
  }
  async put(entry: RecentEntry, data: RecentData): Promise<void> {
    this.rows.set(entry.id, { ...entry });
    this.bytes.set(entry.id, data);
  }
  async touch(entry: RecentEntry): Promise<void> {
    this.rows.set(entry.id, { ...entry });
  }
  async data(id: string): Promise<Blob | null> {
    const v = this.bytes.get(id);
    return v instanceof Blob ? v : v ? new Blob([v]) : null;
  }
  async dataKeys(): Promise<string[]> {
    return [...this.bytes.keys()];
  }
  async remove(ids: readonly string[]): Promise<void> {
    for (const id of ids) {
      this.rows.delete(id);
      this.bytes.delete(id);
    }
  }
  async clear(): Promise<void> {
    this.rows.clear();
    this.bytes.clear();
  }
}

interface Cam {
  target: number[];
  distance: number;
  yaw: number;
  pitch: number;
  roll?: number;
  fovY: number;
  projection: string;
}
interface Inner {
  doc: SkpDoc | null;
  viewer: ({ navigation: string; getCamera(): Cam; setCamera(c: Cam): void; dispose(): void } & Record<string, unknown>) | null;
  measureTool: { dispose(): void } | null;
  menu: HTMLElement | null;
  userMoved: boolean;
  recent: RecentStore;
  els: { viewBtn: HTMLButtonElement; notice: HTMLElement };
  ensureViewer(): Promise<boolean>;
  setDoc(d: SkpDoc): Promise<void>;
  setWalk(on: boolean): void;
  setProjection(p: 'perspective' | 'orthographic'): void;
  stopSlideshow(): void;
  closeMenu(): void;
  closeNotice(): void;
  refreshRecent(): Promise<void>;
  dropRecent(id: string | null): Promise<void>;
}

/** DOM이 매크로 작업 네 차례 잇달아 조용할 때까지, 마감 5초(공용 규칙 13번) */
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

/** 지운 뒤 1초 셈(setTimeout 1000 ms)을 모아 시험이 울린다 — 그 밖 시계는 그대로(undo317 꼴) */
const ticks: (() => void)[] = [];
function holdTicks(): () => void {
  const real = globalThis.setTimeout;
  const spy = vi.spyOn(globalThis, 'setTimeout').mockImplementation(((fn: unknown, ms?: number, ...rest: unknown[]) =>
    ms === 1000 && typeof fn === 'function' ? (ticks.push(fn as () => void), 0) : (real as (...x: unknown[]) => unknown)(fn, ms, ...rest)) as unknown as typeof setTimeout);
  return () => {
    spy.mockRestore();
    ticks.length = 0;
  };
}

const SAMPLE = sampleSkpBytes(undefined, (s) => s);
const sampleDoc = (): SkpDoc => createDoc(SAMPLE_NAME, SAMPLE.length, { scene: skpToScene(SAMPLE, { name: SAMPLE_NAME, outline: true }), ms: 12 });

const undo: (() => void)[] = [];
const uncaught: unknown[] = [];
const onError = (e: Event): void => void uncaught.push((e as ErrorEvent).error ?? (e as PromiseRejectionEvent).reason ?? e);
let a: Inner;

/** 표준 뷰 메뉴를 열어 항목 [이름, 단추]를 준다 */
function openViewMenu(): [string, HTMLButtonElement][] {
  if (a.menu) a.closeMenu();
  a.els.viewBtn.click();
  const m = a.menu;
  if (!m || m.getAttribute('aria-label') !== '표준 뷰') return [];
  return [...m.querySelectorAll<HTMLButtonElement>('.menu-item')].map((b) => [b.querySelector('.menu-label')?.textContent ?? '', b]);
}
const near = (x: number, y: number, scale: number): boolean => Math.abs(x - y) <= 1e-9 * Math.max(1, Math.abs(scale));

beforeAll(async () => {
  // 앱이 기다리지 않고 받는 조각을 미리 받아 둔다(ci-guard 5 — gestures318이 미리 받는 것과 같은 모듈, 모두 맨 위 곁효과 없음)
  await (await import('../../src/app/panel')).loadPanelTabs();
  for (const m of [import('../../src/app/measure'), import('../../src/app/dimmarks'), import('../../src/app/release'), import('../../src/app/attrview'), import('../../src/app/picklist')]) await m;
  // jsdom Blob에는 arrayBuffer가 없을 수 있다(지우기 전에 되돌릴 바이트 읽기 — undo317 꼴 FileReader로)
  if (typeof Blob.prototype.arrayBuffer !== 'function') {
    Blob.prototype.arrayBuffer = function (this: Blob): Promise<ArrayBuffer> {
      return new Promise((ok, fail) => {
        const fr = new FileReader();
        fr.onload = () => ok(fr.result as ArrayBuffer);
        fr.onerror = () => fail(fr.error);
        fr.readAsArrayBuffer(this);
      });
    };
    undo.push(() => Reflect.deleteProperty(Blob.prototype, 'arrayBuffer'));
  }
  vi.stubGlobal(
    'ResizeObserver',
    class {
      observe(): void {}
      unobserve(): void {}
      disconnect(): void {}
    },
  );
  vi.stubGlobal('matchMedia', (media: string) => ({ matches: false, media, onchange: null, addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {}, dispatchEvent: () => true }));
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
});

// ───────────────────────── ② 지운 알림 — 되돌릴 수 있는 시간을 한 번 ─────────────────────────

/** [이름, 지울 id(null = 모두 지우기)] */
const DROPS: [string, string | null][] = [
  ['✕ 한 줄(r1.skp)', recentId('r1.skp', 11)],
  ['모두 지우기', null],
];

// 499차: 되돌리기를 24시간 남겨(WCAG 2.2.1 20 Hour Exception — STEP 503 꼴, tests/app/undoday499) 20시간 넘게 남기면 2.2.6도 알릴 시간 제한이 아니라
// 497차 시간 글을 뺐다 — 아래 둘은 기대를 새 동작(시간 글 0·옛 열쇠 0, 매초 바꾸지 않음은 그대로)으로 바꿈
describe('497차 ② 최근 문서를 지운 알림 — 시간 글(499차부터 0 — 24시간), 매초 바꾸지 않음', () => {
  it.each(DROPS)('%s: 알림 글에 「10초 안에 되돌릴 수 있습니다.」 0(499차), 셈이 돌아도 글 그대로', async (_n, id) => {
    const bad: string[] = [];
    const back = holdTicks();
    try {
      const m = new MemBackend();
      const now = Date.now();
      await m.put({ id: recentId('r1.skp', 11), name: 'r1.skp', size: 11, time: now }, new Blob([new Uint8Array(11).fill(1)]));
      await m.put({ id: recentId('r2.skp', 12), name: 'r2.skp', size: 12, time: now - 60_000 }, new Blob([new Uint8Array(12).fill(2)]));
      a.recent = new RecentStore(m);
      a.closeNotice();
      await a.refreshRecent();
      await a.dropRecent(id);
      await settle();
      const box = a.els.notice;
      const text = (): string => box.querySelector('.notice-text')?.textContent ?? '';
      const undoBtn = [...box.querySelectorAll('button')].find((b) => b.textContent === '되돌리기');
      if (box.hidden || !undoBtn) bad.push(`시험 틀: 지운 알림·되돌리기 없음(${box.hidden ? '알림 숨음' : text()})`);
      const first = text();
      const count = first.split(UNDO_TIME).length - 1;
      if (count !== 0) bad.push(`알림 글에 옛 시간 글 ${count}번(499차부터 0 — 24시간) — 「${first}」`);
      if (id && !first.includes('r1.skp')) bad.push(`지운 파일 이름이 없음 — 「${first}」`);
      // 1초 셈이 돌아도(499차부터 셈 0) 글은 그대로(매초 바꿔 말하지 않음 — not at each step)
      for (let i = 0; i < 3; i++) ticks.shift()?.();
      if (text() !== first) bad.push(`셈이 돈 뒤 글이 바뀜 「${first}」 → 「${text()}」`);
    } finally {
      back();
      a.closeNotice();
    }
    expect(bad, bad.join('\n')).toEqual([]);
    expect(uncaught, '잡히지 않은 오류').toEqual([]);
  });

  it('497차 원문이 네 사전에서 빠짐(499차 — 쓰는 곳 0)', () => {
    const bad = LANGS.filter((l) => UNDO_TIME in dict(l)).map((l) => `${l}: ${dict(l)[UNDO_TIME]}`);
    expect(bad, bad.join('\n')).toEqual([]);
  });
});

// ───────────────────────── ① 표준 뷰 메뉴 ─────────────────────────

describe('497차 ① 실제 앱 — 표준 뷰 메뉴의 끌지 않는 한 번 누름 화면 이동 넷', () => {
  beforeAll(async () => {
    await a.setDoc(sampleDoc());
    await settle();
  });

  it('차례: 표준 뷰 목록 → 확대 → 축소 → 모형을 왼쪽으로·오른쪽으로·위로·아래로(메뉴 끝) — 이름 겹침 0, 모두 menuitem·켜짐', () => {
    const items = openViewMenu();
    const names = items.map(([n]) => n);
    a.closeMenu();
    const i = names.indexOf('확대');
    expect(names.slice(i), names.join('·')).toEqual(['확대', '축소', ...PAN_ITEMS.map(([l]) => l)]);
    expect(new Set(names).size, names.join('·')).toBe(names.length);
    expect(items.slice(i + 2).map(([, b]) => [b.getAttribute('role'), b.disabled])).toEqual(PAN_ITEMS.map(() => ['menuitem', false]));
  });

  it.each(['perspective', 'orthographic'] as const)(
    '%s: 넷마다 한 번 누름 = 대상점이 −(화면 오른쪽·dx + 화면 위·dy)·화면 높이 — 거리·방향·굴림·투영 그대로, 장면 재생 멈춤·「보기를 움직였음」·메뉴 닫힘',
    (proj) => {
      const bad: string[] = [];
      const v = a.viewer!;
      a.setProjection(proj);
      // 처음 보기 옮김이 남아 있으면 끝에서 멈춘 카메라로(코어 setCamera는 움직임을 버린다)
      v.setCamera(v.getCamera());
      for (const [label, dx, dy] of PAN_ITEMS) {
        const before = v.getCamera();
        a.userMoved = false;
        const stop = vi.spyOn(a, 'stopSlideshow');
        const hit = openViewMenu().find(([n]) => n === label)?.[1];
        if (!hit) {
          bad.push(`${proj}: 표준 뷰 메뉴에 「${label}」 없음`);
          a.closeMenu();
          stop.mockRestore();
          continue;
        }
        hit.click();
        const after = v.getCamera();
        const b = cameraBasis(before as unknown as CameraState);
        const h = 2 * before.distance * Math.tan(before.fovY / 2);
        const want = before.target.map((t, k) => t - (b.right[k]! * dx + b.up[k]! * dy) * h);
        if (!after.target.every((x, k) => near(x, want[k]!, h))) bad.push(`${proj} 「${label}」: 대상점 ${JSON.stringify(after.target)} — ${JSON.stringify(want)}이어야`);
        const same = [after.distance, after.yaw, after.pitch, after.roll ?? 0, after.fovY, after.projection];
        const was = [before.distance, before.yaw, before.pitch, before.roll ?? 0, before.fovY, before.projection];
        if (JSON.stringify(same) !== JSON.stringify(was)) bad.push(`${proj} 「${label}」: 거리·방향·굴림·시야각·투영이 바뀜 ${JSON.stringify(was)} → ${JSON.stringify(same)}`);
        if (stop.mock.calls.length !== 1) bad.push(`${proj} 「${label}」: 장면 재생 멈춤 ${stop.mock.calls.length}번(한 번이어야)`);
        if (!a.userMoved) bad.push(`${proj} 「${label}」: 「보기를 움직였음」이 아님(시트 높이가 바뀌면 전체 보기로 덮인다)`);
        if (a.menu) bad.push(`${proj} 「${label}」: 메뉴가 닫히지 않음`);
        stop.mockRestore();
      }
      a.setProjection('perspective');
      expect(bad, bad.join('\n')).toEqual([]);
      expect(uncaught, '잡히지 않은 오류').toEqual([]);
    },
  );

  it('걷는 중 표준 뷰 메뉴에는 넷도 없다(확대·축소와 같은 갈래 — 앞뒤·옆은 조이스틱·키)', () => {
    a.setWalk(true);
    const names = openViewMenu().map(([n]) => n);
    a.closeMenu();
    a.setWalk(false);
    expect(names.length, '걷는 중 표준 뷰 메뉴가 열리지 않음').toBeGreaterThan(0);
    expect(names.filter((n) => n === '확대' || n === '축소' || PAN_ITEMS.some(([l]) => l === n))).toEqual([]);
  });

  it('새 원문 넷이 네 사전에 있고 한글 없이 서로 다른 값', () => {
    const bad: string[] = [];
    for (const lang of LANGS) {
      const vals = PAN_ITEMS.map(([k]) => dict(lang)[k]);
      for (const [i, v] of vals.entries()) if (!v || /[가-힣]/.test(v)) bad.push(`${lang} ${PAN_ITEMS[i]![0]}: ${v ?? '없음'}`);
      if (new Set(vals).size !== vals.length) bad.push(`${lang}: 같은 값 ${vals.join(' · ')}`);
    }
    expect(bad, bad.join('\n')).toEqual([]);
  });
});
