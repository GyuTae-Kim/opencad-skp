// @vitest-environment jsdom
/**
 * 280차: WCAG 2.2 새 기준 셋 감사 — 3.3.7 중복 입력(A)·3.2.6 일관된 도움말(A)·1.3.4 화면 방향(AA).
 * 3.3.7: 같은 과정(그림 저장 상자·단면 만들기·구성 찾기) 안에서 앞서 고르거나 넣은 값을 다시 넣게 하지 않는다 — 상자를 닫았다 다시 열거나,
 *   단면을 끄고 다시 켜거나 다른 축·파일 단면을 갔다 와도 앞 값이 그대로(예외: 앞 값이 더는 맞지 않을 때 — 2배 크기가 없는 동안, 새 문서).
 * 3.2.6: 도움 길(제목 막대 「설정」 메뉴의 키보드 바로 가기·`?` 키·OpenCAD 도구·GitHub 링크)이 처음 화면·문서 화면·그림 저장 상자·바로 가기 안내·
 *   휴대폰 화면에서 같은 차례 자리에 있다.
 * 1.3.4: 매니페스트·CSS·코드가 화면 방향을 막지 않는다(orientation 없음, 방향 질의·잠금 부름 없음, 휴대폰 가로 질의가 큰 칸을 숨기지 않음).
 * 고친 것(.runtime/r280/progress.md 표 A): R2 그림 저장 상자가 2배 크기가 없는 동안 연 뒤 고른 2배를 지움, R5·R6 단면을 끄거나 다른 축·파일 단면으로
 * 갔다 오면 위치·뒤집기가 가운데·그대로로 돌아감. 실제 앱(가짜 WebGL2·가짜 그림 틀 — print278 꼴), 기다림은 조건과 마감 시간(공용 규칙 13번),
 * 파일 끝에 이 파일이 건 시계를 모두 끈다(공용 규칙 18번).
 */
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import type { CameraState } from 'opencad-viewer3d/camera';
import { FakeGL, fake2d } from '../fakegl/fakegl';
import { skpToScene } from '../../src/index';
import { createDoc, type SkpDoc } from '../../src/app/doc';
import { SAMPLE_NAME, sampleSkpBytes } from '../../src/app/sample';
import { SkpViewerApp } from '../../src/app/app';
import { sectionMenu, type SectionMenuHost } from '../../src/app/scenecam';

const ROOT = resolve(__dirname, '../..');
const read = (p: string): string => readFileSync(join(ROOT, p), 'utf8');

// ───────────────────────── 실제 앱(가짜 WebGL2·가짜 그림 틀) ─────────────────────────

const frames = new Map<number, FrameRequestCallback>();
let frameId = 0;
function frame(): void {
  const due = [...frames.values()];
  frames.clear();
  const t = performance.now();
  for (const cb of due) cb(t);
}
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

interface Inner {
  doc: SkpDoc | null;
  viewer: ({ canvas: HTMLCanvasElement; getCamera(): CameraState; dispose(): void; section: { axis: string | null; t: number; flip: boolean } | null } & Record<string, unknown>) | null;
  measureTool: { dispose(): void } | null;
  menu: HTMLElement | null;
  shortcutsClose: (() => void) | null;
  els: { themeBtn: HTMLButtonElement; secRange: HTMLInputElement };
  ensureViewer(): Promise<boolean>;
  setDoc(d: SkpDoc): Promise<void>;
  closeMenu(): void;
  applyFileSections(list: readonly unknown[]): void;
  applyPage(index: number): number;
  snapshot(): { section: { axis: string | null; t: number; flip: boolean } | null; fileSections: number[] };
}
const SAMPLE = sampleSkpBytes(undefined, (s) => s);
const sampleDoc = (): SkpDoc => createDoc(SAMPLE_NAME, SAMPLE.length, { scene: skpToScene(SAMPLE, { name: SAMPLE_NAME, outline: true }), ms: 12 });

/** 휴대폰 화면(좁은 폭·손가락 기기)으로 띄울지 — 앱은 만들 때 미디어 질의를 읽는다 */
let phone = false;
const PHONE = /max-width: 759\.98px|pointer: coarse/;
const undo: (() => void)[] = [];
const uncaught: unknown[] = [];
const onError = (e: Event): void => void uncaught.push((e as ErrorEvent).error ?? (e as PromiseRejectionEvent).reason ?? e);
const spies: { mock: { results: { type: string; value: unknown }[] }; mockRestore(): void }[] = [];
let a: Inner;

function mount(): Inner {
  document.body.innerHTML = '';
  const root = document.body.appendChild(document.createElement('div'));
  root.id = 'app';
  const app = new SkpViewerApp(root);
  app.mount();
  return app as unknown as Inner;
}

beforeAll(async () => {
  // 공용 규칙 18번: 이 파일이 건 시계를 끝에 모두 끈다
  for (const host of new Set<object>([globalThis, window])) spies.push(vi.spyOn(host as typeof globalThis, 'setTimeout'), vi.spyOn(host as typeof globalThis, 'setInterval'));
  // 앱이 기다리지 않고 받는 조각을 미리 받아 둔다(ci-guard 5 — 모두 맨 위 곁효과 없음)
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
    matches: phone && PHONE.test(media),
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
  // 기기 화소 비율(그림 저장 상자의 2배 크기는 비율 2 아래에서만 있다 — exportimage.ts exportSizes)
  const dpr = Object.getOwnPropertyDescriptor(window, 'devicePixelRatio');
  undo.push(() => (dpr ? Object.defineProperty(window, 'devicePixelRatio', dpr) : Reflect.deleteProperty(window, 'devicePixelRatio')));
  window.addEventListener('error', onError);
  window.addEventListener('unhandledrejection', onError);
  undo.push(() => {
    window.removeEventListener('error', onError);
    window.removeEventListener('unhandledrejection', onError);
  });
  history.replaceState(null, '', '/opencad-skp/');
  a = mount();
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
  for (const s of spies.splice(0)) {
    for (const r of s.mock.results)
      if (r.type === 'return') {
        clearTimeout(r.value as ReturnType<typeof setTimeout>);
        clearInterval(r.value as ReturnType<typeof setInterval>);
      }
    s.mockRestore();
  }
});

// ───────────────────────── 3.2.6 도움 길 ─────────────────────────

/** 도움 길과 그 앞뒤 큰 칸(모든 화면 상태에 있는 것) — 문서 차례로 견준다 */
const PLACES: [string, () => Element | null][] = [
  ['로고(처음 화면)', () => document.querySelector('.titlebar .brand')],
  ['열기', () => document.querySelector('.titlebar .tbtn.primary')],
  ['도움: 설정(키보드 바로 가기)', () => a.els.themeBtn],
  ['도움: OpenCAD 도구', () => document.querySelector('.titlebar a.tbtn[href="https://gyutae-kim.github.io/opencad"]')],
  ['도움: GitHub', () => document.querySelector('.titlebar a.tbtn[href^="https://github.com/"]')],
  ['도구 막대', () => document.querySelector('.toolbar')],
  ['상태 막대', () => document.querySelector('.statusbar')],
];
/** 지금 화면 상태의 도움 길 차례(없는 것·숨은 것은 표시) */
function helpOrder(bad: string[], state: string): string[] {
  const found = PLACES.map(([name, get]) => [name, get()] as const);
  for (const [name, el] of found) {
    if (!el) bad.push(`${state}: ${name} 없음`);
    else if (name.startsWith('도움') && el.closest('[hidden]')) bad.push(`${state}: ${name} 숨음`);
  }
  return found
    .filter((f): f is readonly [string, Element] => !!f[1])
    .sort((x, y) => (x[1].compareDocumentPosition(y[1]) & Node.DOCUMENT_POSITION_FOLLOWING ? -1 : 1))
    .map(([name]) => name);
}
/** 「설정」 메뉴 안 「키보드 바로 가기」 자리(항목 차례) */
async function shortcutsItemAt(): Promise<string> {
  a.els.themeBtn.click();
  await settle();
  const items = [...(a.menu?.querySelectorAll('[role^="menuitem"]') ?? [])].map((x) => x.textContent ?? '');
  a.closeMenu();
  await settle();
  const at = items.findIndex((t) => t.includes('키보드 바로 가기'));
  return `${at}/${items.length}`;
}
/** `?` 키가 바로 가기 안내를 여는가(열었으면 닫는다) */
async function helpKeyOpens(): Promise<boolean> {
  document.body.dispatchEvent(new KeyboardEvent('keydown', { key: '?', bubbles: true, cancelable: true }));
  let opened = false;
  try {
    await until(() => !!document.querySelector('.sc-backdrop'), '바로 가기 안내가 열리기를');
    opened = true;
  } catch {
    opened = false;
  }
  a.shortcutsClose?.();
  await settle();
  return opened;
}

// ───────────────────────── 3.3.7 그림 저장 상자·단면 ─────────────────────────

const exportBox = (): HTMLElement | null => document.querySelector('.export-dialog');
async function openExport(): Promise<HTMLElement> {
  document.querySelector<HTMLButtonElement>('button.tbtn[aria-label="그림 저장"]')!.click();
  await until(() => !!exportBox(), '그림 저장 상자가 열리기를');
  return exportBox()!;
}
async function closeExport(): Promise<void> {
  exportBox()?.querySelector<HTMLButtonElement>('.ex-head .icon-btn')?.click();
  await settle();
}
/** 상자의 고른 것: 크기(화면·2배)·배경 투명·글 넣기(556차 「장면 틀 안만」은 틀이 보일 때만 — 여기서는 숨어 있다) */
function exportChoice(el: HTMLElement): string {
  const sizes = [...el.querySelectorAll<HTMLInputElement>('input[name="export-size"]')].map((i) => (i.checked ? '●' : '○'));
  const [clear, marks] = [...el.querySelectorAll<HTMLInputElement>('.ex-opt:not([hidden]) > input[type="checkbox"]')].map((i) => i.checked);
  return `크기 ${sizes.join('')} · 투명 ${clear ? '켬' : '끔'} · 글 ${marks ? '켬' : '끔'}`;
}
const setDpr = (v: number): void => void Object.defineProperty(window, 'devicePixelRatio', { configurable: true, get: () => v });
const button = (label: string): HTMLButtonElement => document.querySelector<HTMLButtonElement>(`button[aria-label="${label}"]`)!;
/** 지금 단면(축·위치·뒤집기) */
function sectionNow(): string {
  const s = a.viewer!.section;
  return s ? `${s.axis} ${s.t.toFixed(3)} ${s.flip ? '뒤집음' : '그대로'}` : '끔';
}
async function sectionAt(value: string): Promise<void> {
  a.els.secRange.value = value;
  a.els.secRange.dispatchEvent(new Event('input', { bubbles: true }));
  await settle();
}
async function press(label: string): Promise<void> {
  const b = button(label);
  expect(b, `버튼 「${label}」`).toBeTruthy();
  b.click();
  await settle();
}

describe('280차: WCAG 2.2 새 기준 셋 — 실제 앱', () => {
  it('3.2.6 도움 길: 처음 화면·문서 화면·그림 저장 상자·바로 가기 안내에서 같은 차례 자리이고, 「설정」 메뉴 안 자리와 ? 키도 같다', async () => {
    const bad: string[] = [];
    await settle();
    const start = helpOrder(bad, '처음 화면');
    const startItem = await shortcutsItemAt();
    if (!(await helpKeyOpens())) bad.push('처음 화면: ? 키가 바로 가기 안내를 열지 않음');
    await a.setDoc(sampleDoc());
    frame();
    await settle();
    const states: [string, string[], string][] = [['문서 화면', helpOrder(bad, '문서 화면'), await shortcutsItemAt()]];
    if (!(await helpKeyOpens())) bad.push('문서 화면: ? 키가 바로 가기 안내를 열지 않음');
    await openExport();
    states.push(['그림 저장 상자를 연 동안', helpOrder(bad, '그림 저장 상자'), await shortcutsItemAt()]);
    await closeExport();
    document.body.dispatchEvent(new KeyboardEvent('keydown', { key: '?', bubbles: true, cancelable: true }));
    await until(() => !!document.querySelector('.sc-backdrop'), '바로 가기 안내가 열리기를');
    states.push(['바로 가기 안내를 연 동안', helpOrder(bad, '바로 가기 안내'), startItem]);
    a.shortcutsClose?.();
    await settle();
    expect.soft(start.filter((n) => n.startsWith('도움')).length, '도움 길 셋을 찾음').toBe(3);
    for (const [state, order, item] of states) {
      if (order.join(' → ') !== start.join(' → ')) bad.push(`${state}: 차례 ${order.join(' → ')} (처음 화면 ${start.join(' → ')})`);
      if (item !== startItem) bad.push(`${state}: 설정 메뉴의 키보드 바로 가기 자리 ${item} (처음 화면 ${startItem})`);
    }
    expect.soft(uncaught, '잡히지 않은 오류').toEqual([]);
    expect(bad, '어긴 것 목록').toEqual([]);
  });

  it('3.3.7 그림 저장 상자: 닫고 다시 열어도 고른 크기·배경·글 넣기가 그대로이고, 2배 크기가 없는 동안 열었다가 다시 생기면 고른 2배가 돌아온다', async () => {
    const bad: string[] = [];
    setDpr(1);
    let box = await openExport();
    const first = exportChoice(box);
    const radios = box.querySelectorAll<HTMLInputElement>('input[name="export-size"]');
    expect(radios.length, '비율 1 — 화면 크기·2배 크기').toBe(2);
    radios[1]!.click();
    for (const c of box.querySelectorAll<HTMLInputElement>('.ex-opt:not([hidden]) > input[type="checkbox"]')) c.click();
    const chosen = exportChoice(box);
    expect.soft(chosen, '고름(2배·투명 켬·글 끔)').toBe('크기 ○● · 투명 켬 · 글 끔');
    expect.soft(first, '처음 값').toBe('크기 ●○ · 투명 끔 · 글 켬');
    await closeExport();
    box = await openExport();
    if (exportChoice(box) !== chosen) bad.push(`닫고 다시 염: ${exportChoice(box)} (고른 것 ${chosen})`);
    await closeExport();
    // 2배 크기가 없는 동안(비율 2 — 화면 확대·다른 모니터): 화면 크기 하나(예외 — 앞 값이 맞지 않음)
    setDpr(2);
    box = await openExport();
    expect.soft(exportChoice(box), '비율 2 — 크기 하나(고른 채)').toBe('크기 ● · 투명 켬 · 글 끔');
    await closeExport();
    // 다시 비율 1: 고른 2배가 돌아와야 한다(고치기 전에는 화면 크기로 — 다시 골라야 했다)
    setDpr(1);
    box = await openExport();
    if (exportChoice(box) !== chosen) bad.push(`2배가 없는 동안 연 뒤 다시 염: ${exportChoice(box)} (고른 것 ${chosen})`);
    // 처음 값으로 되돌려 둔다(다음 시험이 같은 상자를 쓴다)
    box.querySelectorAll<HTMLInputElement>('input[name="export-size"]')[0]!.click();
    for (const c of box.querySelectorAll<HTMLInputElement>('.ex-opt:not([hidden]) > input[type="checkbox"]')) c.click();
    await closeExport();
    expect.soft(uncaught, '잡히지 않은 오류').toEqual([]);
    expect(bad, '어긴 것 목록').toEqual([]);
  });

  it('3.3.7 단면 만들기: 끄고 다시 켜거나 다른 축·파일 단면을 갔다 와도 그 축의 위치·뒤집기가 그대로(처음 켜는 축·새 문서는 가운데), 구성 찾기 글도 탭을 갔다 와도 그대로', async () => {
    const bad: string[] = [];
    const want = (what: string, now: string): void => {
      const got = sectionNow();
      if (got !== now) bad.push(`${what}: ${got} (바란 것 ${now})`);
    };
    await press('X축 단면');
    want('X 처음 켬', 'x 0.500 그대로');
    await sectionAt('300');
    await press('자르는 쪽 뒤집기');
    want('X 옮기고 뒤집음', 'x 0.300 뒤집음');
    await press('단면 보기 끄기');
    want('끔', '끔');
    await press('X축 단면');
    want('끄고 X 다시 켬', 'x 0.300 뒤집음');
    await press('X축 단면');
    want('X 한 번 더 누름', 'x 0.300 뒤집음');
    await press('Y축 단면');
    want('Y 처음 켬', 'y 0.500 그대로');
    await sectionAt('800');
    await press('X축 단면');
    want('Y 갔다 X', 'x 0.300 뒤집음');
    await press('Y축 단면');
    want('X 갔다 Y', 'y 0.800 그대로');
    // 파일 단면(장면이 쓰는 길 — 빈 목록이면 끔)으로 갔다가 Y
    a.applyFileSections([]);
    await settle();
    want('파일 단면(빈 목록)으로 바꿈', '끔');
    await press('Y축 단면');
    want('파일 단면 갔다 Y', 'y 0.800 그대로');
    await press('단면 보기 끄기');
    // 구성 찾기 칸: 친 글이 탭을 갔다 와도 그대로
    const tab = async (k: string): Promise<void> => {
      const b = document.querySelector<HTMLButtonElement>(`#ptab-${k}`);
      expect(b, `패널 「${k}」 탭`).toBeTruthy();
      b!.click();
      await settle();
    };
    await tab('outline');
    const find = document.querySelector<HTMLInputElement>('#outline-search')!;
    expect(find, '구성 찾기 칸').toBeTruthy();
    find.value = '벽';
    find.dispatchEvent(new Event('input', { bubbles: true }));
    await tab('tags');
    await tab('outline');
    const again = document.querySelector<HTMLInputElement>('#outline-search')?.value;
    if (again !== '벽') bad.push(`구성 찾기: 탭 갔다 오니 「${again}」 (친 글 「벽」)`);
    // 새 문서(새 과정): 처음 켜는 축은 가운데
    await a.setDoc(sampleDoc());
    frame();
    await settle();
    await press('X축 단면');
    want('새 문서 X', 'x 0.500 그대로');
    await press('단면 보기 끄기');
    expect.soft(uncaught, '잡히지 않은 오류').toEqual([]);
    expect(bad, '어긴 것 목록').toEqual([]);
  });

  // 532차: 코어는 축 방향 파일 단면(SketchUp 단면은 흔히 면에 붙여 축 방향 — 예제 「단면」 장면의 x = 4.2 m 평면)도 축 단면(axis)으로 알려,
  // 그 장면을 고르면 「X축 단면」 단추·단면 메뉴 항목·단면 메뉴 단추 글자 X가 눌린 채 보였고, 그 단추를 누르면 끄지 않고 파일 단면을 그 자리 축 단면으로 바꿨다.
  // 축 단면 기억(위 3.3.7)에도 파일 단면 자리가 들어가 다른 축을 갔다 X를 켜면 처음 켜는 X인데 파일 단면 자리·뒤집기였다
  // 533차: 자동 확인 state().section.axis도 코어 값(파일 단면에도 「x」)이라 화면 단추와 어긋났다 — 같은 판단(파일 단면이 켜져 있으면 null, 위치·뒤집기는 그 평면)
  it('532차 축 방향 파일 단면(예제 「단면」 장면)은 축 단추·단면 메뉴 항목이 눌리지 않고, 축 단추는 축 단면을 켜며 축 기억에 파일 단면이 들지 않는다', async () => {
    await a.setDoc(sampleDoc());
    frame();
    await settle();
    const d = a.doc!;
    const page = d.pages.findIndex((p) => p.name === '단면');
    expect(page, '예제 「단면」 장면').toBeGreaterThanOrEqual(0);
    const AXES = ['단면 보기 끄기', 'X축 단면', 'Y축 단면', 'Z축 단면'];
    const shown = (): string => {
      const pressed = AXES.filter((l) => button(l).getAttribute('aria-pressed') === 'true');
      const badge = document.querySelector<HTMLElement>('.sec-badge')!;
      const checked = sectionMenu(a as unknown as SectionMenuHost)
        .filter((i) => i.checked && !i.toggle)
        .map((i) => i.label.slice(0, 2));
      return `눌림 [${pressed.join(',')}] · 글자 ${badge.hidden ? '없음' : badge.textContent} · 메뉴 [${checked.join(',')}]`;
    };
    const fileScene = async (): Promise<void> => {
      a.applyPage(page);
      frame();
      await settle();
      // 시험 틀: 파일 단면이 켜졌고 코어는 그 평면을 X축 단면으로 알린다
      expect([d.fileSections.length, a.viewer!.section?.axis]).toEqual([1, 'x']);
    };
    await fileScene();
    expect(shown(), '「단면」 장면').toBe('눌림 [] · 글자 없음 · 메뉴 []');
    expect(button('단면 보기').getAttribute('aria-pressed'), '단면 메뉴 단추는 눌림(단면이 켜짐)').toBe('true');
    const core = a.viewer!.section!;
    expect(a.snapshot().section, '자동 확인 state().section — 파일 단면은 축 없이').toEqual({ axis: null, t: core.t, flip: core.flip });
    await press('Y축 단면');
    expect([a.snapshot().section?.axis, a.snapshot().fileSections], '자동 확인 state() — Y축 단면').toEqual(['y', []]);
    expect([sectionNow(), d.fileSections.length, shown()]).toEqual(['y 0.500 그대로', 0, '눌림 [Y축 단면] · 글자 Y · 메뉴 [Y축]']);
    await press('X축 단면');
    expect(sectionNow(), '파일 단면을 갔다 처음 켜는 X는 가운데').toBe('x 0.500 그대로');
    await sectionAt('200');
    await fileScene();
    expect(shown(), '축 단면에서 「단면」 장면으로').toBe('눌림 [] · 글자 없음 · 메뉴 []');
    await press('X축 단면');
    expect([sectionNow(), d.fileSections.length, shown()], '파일 단면일 때 X를 누르면 앞서 둔 X 축 단면').toEqual(['x 0.200 그대로', 0, '눌림 [X축 단면] · 글자 X · 메뉴 [X축]']);
    await press('단면 보기 끄기');
    expect(shown()).toBe('눌림 [단면 보기 끄기] · 글자 없음 · 메뉴 [단면]');
    expect.soft(uncaught, '잡히지 않은 오류').toEqual([]);
  });

  it('3.2.6 휴대폰 화면(좁은 폭·손가락 기기)에서도 도움 길 차례·설정 메뉴 안 자리가 같다', async () => {
    const bad: string[] = [];
    const wide = helpOrder(bad, '문서 화면(넓음)');
    const wideItem = await shortcutsItemAt();
    a.measureTool?.dispose();
    a.viewer?.dispose();
    phone = true;
    try {
      a = mount();
      await settle();
      const narrow = helpOrder(bad, '휴대폰 처음 화면');
      if (narrow.join(' → ') !== wide.join(' → ')) bad.push(`휴대폰: 차례 ${narrow.join(' → ')} (넓은 화면 ${wide.join(' → ')})`);
      const item = await shortcutsItemAt();
      if (item !== wideItem) bad.push(`휴대폰: 설정 메뉴의 키보드 바로 가기 자리 ${item} (넓은 화면 ${wideItem})`);
    } finally {
      phone = false;
    }
    expect.soft(uncaught, '잡히지 않은 오류').toEqual([]);
    expect(bad, '어긴 것 목록').toEqual([]);
  });
});

// ───────────────────────── 1.3.4 화면 방향(정적) ─────────────────────────

/** styles.css 규칙(주석 뺌, @media 조건 쌓음 — print278 꼴) */
function readRules(src: string, media: string[] = [], out: { sels: string[]; body: string; media: string[] }[] = []): typeof out {
  for (let i = 0; ; ) {
    const open = src.indexOf('{', i);
    if (open < 0) return out;
    let depth = 1;
    let j = open + 1;
    for (; j < src.length && depth; j++) depth += src[j] === '{' ? 1 : src[j] === '}' ? -1 : 0;
    const head = src.slice(i, open).trim();
    const inner = src.slice(open + 1, j - 1);
    if (head.startsWith('@media')) readRules(inner, [...media, head.slice(6).trim()], out);
    else if (!head.startsWith('@')) out.push({ sels: head.split(',').map((s) => s.trim()), body: inner, media });
    i = j;
  }
}
function srcFiles(dir: string): string[] {
  return readdirSync(dir).flatMap((n) => {
    const p = join(dir, n);
    return statSync(p).isDirectory() ? srcFiles(p) : /\.(ts|css|html)$/.test(n) ? [p] : [];
  });
}
/** 숨기면 앱을 못 쓰게 되는 큰 칸 */
const BIG = new Set(['#app', '.app', '.titlebar', '.toolbar', '.workspace', '.stage', '.panel', '.statusbar', '.measure-bar', '.vcb', '.walk-stick', '.cam-bar', '.start']);

describe('280차: 1.3.4 화면 방향 — 매니페스트·CSS·코드', () => {
  it('매니페스트에 방향 고정이 없고, 방향 질의·방향 잠금 부름이 없으며, 휴대폰 가로(높이 낮은 손가락 기기) 질의는 큰 칸을 숨기지 않는다', () => {
    const bad: string[] = [];
    const manifest = JSON.parse(read('public/manifest.webmanifest')) as { orientation?: string };
    if (manifest.orientation !== undefined && !['any', 'natural'].includes(manifest.orientation)) bad.push(`매니페스트 orientation: ${manifest.orientation}`);
    if (/orientation/.test(read('index.html'))) bad.push('index.html에 orientation');
    const css = read('src/app/styles.css').replace(/\/\*[\s\S]*?\*\//g, '');
    const rules = readRules(css);
    expect.soft(rules.length, 'CSS 규칙을 읽음').toBeGreaterThan(300);
    for (const r of rules) if (r.media.some((m) => /orientation/.test(m))) bad.push(`방향 질의 @media ${r.media.join(' · ')} { ${r.sels.join(', ')} }`);
    let landscape = 0;
    for (const r of rules) {
      if (!r.media.some((m) => /max-height/.test(m) && /pointer: coarse/.test(m))) continue;
      landscape++;
      if (!/(?:^|;)\s*display\s*:\s*none/.test(r.body)) continue;
      for (const s of r.sels) {
        const last = s.split(/[\s>+~]+/).pop() ?? '';
        if (BIG.has(last)) bad.push(`휴대폰 가로 질의가 큰 칸을 숨김: ${s}`);
      }
    }
    expect.soft(landscape, '휴대폰 가로 질의 규칙을 찾음').toBeGreaterThan(0);
    for (const f of srcFiles(join(ROOT, 'src'))) {
      const t = readFileSync(f, 'utf8');
      for (const m of t.matchAll(/screen\.orientation|orientationchange|lockOrientation|orientation\.lock/g)) bad.push(`${f.slice(ROOT.length + 1)}: ${m[0]}`);
    }
    expect(bad, '어긴 것 목록').toEqual([]);
  });
});
