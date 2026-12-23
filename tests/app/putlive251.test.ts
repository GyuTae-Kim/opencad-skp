// @vitest-environment jsdom
/**
 * 251차: 247차가 남긴 거듭 알림(WCAG 4.1.3 Status Messages) — 측정 띠 결과 글·고른 것 카드 글(상태 갱신 refreshStatus 18곳마다)과 패널 아래 띠(고르기·보이기 갱신마다)는
 * 앱이 같은 상태로 다시 그릴 때도 같은 글을 새 마디로 넣어, 알림 칸(aria-live)이 그대로인 글을 화면 읽기 프로그램이 거듭 읽을 수 있었다.
 * 고침: 공통 도우미 putLive(dom.ts)가 알림 칸마다 지난번에 넣은 마디의 열쇠(넣기 전 outerHTML·글 + 지금 화면 언어)를 두고 앞에서부터 같은 마디는 그대로, 처음 달라진 마디부터 바꾼다.
 * 칸의 마디 수가 기록과 다르면(앱 밖에서 고침) 통째로, 언어가 바뀌면 통째로, 버튼·접기 머리가 든 마디(처리기 — 옛 상태를 잡음)는 늘 새로 넣는다.
 * 실제 앱 틀(SkpViewerApp.mount)에 main.ts처럼 번역층을 걸고(uilang238 꼴), 앱이 다시 그리는 길(상태 갱신·나무 펼침·보이기 갱신·기록 지우기·결과)을 부른 뒤
 * MutationObserver로 세 칸 안 바뀜을 센다. 측정은 측정 도구 조각(실제 MeasureTool)을 가짜 뷰어(누른 자리 밑 면 위 점 — uilang238 꼴을 줄임)로 켠다.
 * 기다림은 조건과 마감 시간(공용 규칙 13번 — 번역층·다시 그리기는 DOM이 잇달아 조용할 때까지).
 */
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { afterEach, beforeAll, describe, expect, it } from 'vitest';
import type { CameraState } from 'opencad-viewer3d/camera';
import { skpToScene } from '../../src/index';
import { createDoc, type Selection, type SkpDoc } from '../../src/app/doc';
import { SAMPLE_NAME, sampleSkpBytes } from '../../src/app/sample';
import { installLocalization } from '../../src/app/i18n';
import { SkpViewerApp } from '../../src/app/app';
import { h, putLive } from '../../src/app/dom';
import type { MeasureTool, MeasureToolResult, MeasureViewer } from '../../src/app/measure';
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
  els: { viewHost: HTMLElement; measureBar: HTMLElement; measureText: HTMLElement; selBar: HTMLElement; selText: HTMLElement };
  refreshChrome(): void;
  refreshStatus(): void;
  onMeasure(m: MeasureToolResult | null): void;
}

/** 바뀜 기록(칸 class·바뀜 꼴) — 앞서 받은 기록은 버리고 그 뒤 것만 */
function watch(...els: HTMLElement[]): () => string[] {
  const obs = new MutationObserver(() => {});
  for (const el of els) obs.observe(el, { subtree: true, childList: true, characterData: true });
  const name = (n: Node): string => (n instanceof Element ? `${n.localName}${n.className ? `.${String(n.className).split(' ').join('.')}` : ''}` : '#text');
  return () =>
    obs.takeRecords().flatMap((r) =>
      r.type === 'characterData'
        ? [`글 ${name(r.target.parentElement ?? r.target)}`]
        : [...[...r.removedNodes].map((n) => `뗌 ${name(n)}`), ...[...r.addedNodes].map((n) => `넣음 ${name(n)}`)],
    );
}

/** 번역층·다시 그리기를 기다린다: DOM이 매크로 작업 네 차례 잇달아 조용할 때까지, 마감 5초(uilang238 tick 꼴) */
async function tick(): Promise<void> {
  let changed = false;
  const watcher = new MutationObserver(() => {
    changed = true;
  });
  watcher.observe(document, { subtree: true, childList: true, characterData: true, attributes: true });
  try {
    for (let quiet = 0, end = Date.now() + 5_000; quiet < 4 && Date.now() < end; ) {
      changed = false;
      await new Promise((r) => setTimeout(r, 0));
      quiet = changed ? 0 : quiet + 1;
    }
  } finally {
    watcher.disconnect();
  }
}
/** 조건을 시간으로 기다린 뒤 번역층을 기다린다(마감 5초 — 지나면 던진다) */
async function until(ok: () => boolean, ms = 5000): Promise<void> {
  for (const end = Date.now() + ms; !ok() && Date.now() < end; ) await new Promise((r) => setTimeout(r, 10));
  if (!ok()) throw new Error(`${ms} ms 안에 기다린 일이 일어나지 않음: ${String(ok)}`);
  await tick();
}
/** 공용 언어 메뉴로 바꾼다(사전을 받은 뒤 앱 languagechange까지) */
async function choose(code: string): Promise<void> {
  document.querySelector<HTMLButtonElement>(`.language-list [data-language="${code}"]`)!.click();
  await until(() => document.documentElement.lang === code);
}

/** 가짜 뷰어(uilang238 꼴을 줄임 — 측정 도구 몫만): 캔버스 한 변 200 CSS 화소, 위에서 본 평행 투영 */
function fakeViewer(a: Inner): void {
  const W = 200;
  const FOV = (40 * Math.PI) / 180;
  const top: CameraState = { target: [0, 0, 0], distance: W / 2 / Math.tan(FOV / 2), yaw: 0, pitch: Math.PI / 2, projection: 'orthographic', fovY: FOV };
  const canvas = document.createElement('canvas');
  Object.defineProperty(canvas, 'clientWidth', { get: () => W });
  Object.defineProperty(canvas, 'clientHeight', { get: () => W });
  a.els.viewHost.append(canvas);
  const viewer = {
    canvas,
    pick: (x: number, y: number) => ({ kind: 'mesh', id: 'fake', index: 0, point: [x - W / 2, W / 2 - y, 0] }),
    getCamera: () => top,
    onCameraChange: () => () => {},
    getRenderMode: () => 'wireframe',
    section: null,
    viewCubeSize: 0,
    setViewCubeSize: () => {},
  };
  const overlay = new Overlay(a.els.viewHost);
  overlay.attach(viewer as never);
  a.viewer = viewer as unknown as MeasureViewer;
  a.overlay = overlay;
}

const SAMPLE = sampleSkpBytes(undefined, (s) => s);
let dispose: (() => void) | undefined;
beforeAll(async () => {
  // 앱이 기다리지 않고 받는 조각(탭 몸통 — panel.ts loadPanelTabs, 측정 도구 — core.ts loadMeasure)을 미리 받아 둔다(ci-guard 5 — 둘 다 맨 위 곁효과 없음)
  await (await import('../../src/app/panel')).loadPanelTabs();
  await import('../../src/app/measure');
  if (typeof Element.prototype.scrollIntoView !== 'function') Element.prototype.scrollIntoView = () => {};
});
afterEach(() => {
  dispose?.();
  dispose = undefined;
  document.body.innerHTML = '';
  history.replaceState(null, '', '/');
});

describe('251차 putLive(dom.ts) — 알림 칸에 같은 마디는 그대로', () => {
  it('앞에서부터 같은 마디는 그대로 두고 처음 달라진 마디부터 바꾸며, 모두 같으면 손대지 않는다 — 버튼 든 마디는 늘 새로, 앱 밖에서 마디 수가 바뀌었거나 언어가 바뀌면 통째로, 마디 없이 부르면 비움', () => {
    const lang = document.documentElement.lang;
    const el = document.body.appendChild(h('div', { 'aria-live': 'polite' }));
    const said = watch(el);
    putLive(el, h('b', { class: 'v' }, '거리 5 mm'), h('span', { class: 's' }, 'dx 3 mm'));
    expect(said()).toEqual(['넣음 b.v', '넣음 span.s']);
    const [v, s] = [...el.childNodes];
    // 같은 상태로 다시: 바뀜 0, 마디 그대로
    putLive(el, h('b', { class: 'v' }, '거리 5 mm'), h('span', { class: 's' }, 'dx 3 mm'));
    expect(said()).toEqual([]);
    expect([...el.childNodes]).toEqual([v, s]);
    // 번역층이 그대로 둔 마디의 글을 제자리에서 옮겨도(nodeValue) 넣기 전 원문 열쇠로 견줘 그대로
    v!.firstChild!.nodeValue = 'Distance 5 mm';
    said();
    putLive(el, h('b', { class: 'v' }, '거리 5 mm'), h('span', { class: 's' }, 'dx 3 mm'));
    expect(said()).toEqual([]);
    expect(el.textContent).toBe('Distance 5 mmdx 3 mm');
    // 뒤 마디만 바뀜: 앞 마디 그대로, 그 마디부터
    putLive(el, h('b', { class: 'v' }, '거리 5 mm'), h('span', { class: 's' }, 'dx 4 mm'), '끝');
    expect(said()).toEqual(['뗌 span.s', '넣음 span.s', '넣음 #text']);
    expect(el.firstChild).toBe(v);
    // 글(문자열) 마디도 같은 글이면 그대로
    const text = el.lastChild;
    putLive(el, h('b', { class: 'v' }, '거리 5 mm'), h('span', { class: 's' }, 'dx 4 mm'), '끝');
    expect(said()).toEqual([]);
    expect(el.lastChild).toBe(text);
    // 버튼이 든 마디(처리기 — 옛 상태를 잡음)는 늘 새로, 그 뒤 마디도 새로(앞에서부터), 앞 마디는 그대로
    const acts = (): HTMLElement => h('div', { class: 'acts' }, h('button', {}, '숨기기'));
    putLive(el, h('b', { class: 'v' }, '거리 5 mm'), acts(), '끝');
    said();
    putLive(el, h('b', { class: 'v' }, '거리 5 mm'), acts(), '끝');
    expect(said()).toEqual(['뗌 #text', '뗌 div.acts', '넣음 div.acts', '넣음 #text']);
    expect(el.firstChild).toBe(v);
    // 접기 머리(details·summary — toggle 처리기)도 늘 새로
    const det = (): HTMLElement => h('details', { class: 'log' }, h('summary', {}, '최근 측정 1개'));
    putLive(el, h('b', { class: 'v' }, '거리 5 mm'), det());
    said();
    putLive(el, h('b', { class: 'v' }, '거리 5 mm'), det());
    expect(said()).toEqual(['뗌 details.log', '넣음 details.log']);
    // 앱 밖에서 칸을 고쳤으면(마디 수가 기록과 다름) 통째로
    el.append(h('i', {}, '밖'));
    said();
    putLive(el, h('b', { class: 'v' }, '거리 5 mm'));
    expect(said()).toEqual(['뗌 i', '뗌 details.log', '뗌 b.v', '넣음 b.v']);
    // 화면 언어가 바뀌면 열쇠가 달라 통째로(앞 언어로 옮긴 마디를 두지 않음)
    const w = el.firstChild;
    document.documentElement.lang = lang === 'de' ? 'ja' : 'de';
    putLive(el, h('b', { class: 'v' }, '거리 5 mm'));
    expect(said()).toEqual(['뗌 b.v', '넣음 b.v']);
    expect(el.firstChild).not.toBe(w);
    document.documentElement.lang = lang;
    // 마디 없이 부르면 비우고(숨는 칸), 다시 넣으면 모두 새로 — 빈 칸을 거듭 비워도 바뀜 0
    putLive(el);
    expect([el.childNodes.length, said().length]).toEqual([0, 1]);
    putLive(el);
    expect(said()).toEqual([]);
    putLive(el, h('b', { class: 'v' }, '거리 5 mm'));
    expect(said()).toEqual(['넣음 b.v']);
  });
});

describe('251차: 실제 앱 틀 — 세 알림 칸은 같은 상태로 다시 그려도 마디가 그대로, 바뀐 마디만 바뀌고, 언어를 바꾸면 통째로', () => {
  it('고른 것 카드 글·패널 아래 띠(고른 재질)와 측정 띠 결과 글·패널 아래 띠(측정 안내·결과): 상태 갱신·나무 펼침·보이기 갱신·기록 지우기에 바뀜 0, 축 성분만 바뀐 결과는 그 마디만, 언어 바꿈은 통째로 — 새 언어에서도 같은 상태면 바뀜 0', async () => {
    history.replaceState(null, '', '/opencad-skp/');
    const root = document.body.appendChild(document.createElement('div'));
    root.id = 'app';
    const app = new SkpViewerApp(root);
    app.mount();
    dispose = await installLocalization(root, (...x) => app.loadFailed(...x));
    await tick();
    const a = app as unknown as Inner;
    const d = createDoc(SAMPLE_NAME, SAMPLE.length, { scene: skpToScene(SAMPLE, { name: SAMPLE_NAME, outline: true }), ms: 12 });
    expect(d.materials.length).toBeGreaterThan(0);
    expect(d.tree?.count ?? 0).toBeGreaterThan(0);
    a.doc = d;
    a.panel.show(d);
    a.panelOpen = false;
    a.refreshChrome();
    const sel = a.els.selText;
    const mt = a.els.measureText;
    const foot = a.panel.el.querySelector<HTMLElement>('.pfoot')!;
    /** 같은 상태로 다시 그리는 앱 길: 상태 갱신(안내 수·틀 갱신 — refreshStatus 18곳), 나무 펼침(패널 다시 그리기 — 두 번 그림·상태 갱신), 보이기 갱신, 기록 지우기(기록이 비었을 때) */
    const redraw = (clear = true): void => {
      a.refreshStatus();
      app.setExpanded(0, true);
      a.panel.refreshVisibility();
      if (clear) app.clearMeasureLog();
    };

    // ① 고른 재질(버튼 줄 없음): 카드 글·아래 띠의 고른 것 줄
    app.select({ kind: 'material', name: d.materials[0]!.name } as Selection);
    await tick();
    expect([a.els.selBar.hidden, foot.hidden, sel.childNodes.length > 0, foot.childNodes.length > 0]).toEqual([false, false, true, true]);
    let said = watch(sel, foot);
    redraw();
    expect(said()).toEqual([]);
    // 언어를 바꾸면(공용 언어 메뉴 — 앱 languagechange가 패널·상태를 다시 그림) 두 칸 모두 새 마디
    const oldSel = [...sel.childNodes];
    const oldFoot = [...foot.childNodes];
    await choose('en');
    for (const [el, old] of [
      [sel, oldSel],
      [foot, oldFoot],
    ] as const) {
      expect(el.childNodes.length).toBeGreaterThan(0);
      expect([...el.childNodes].filter((n) => old.includes(n))).toEqual([]);
    }
    // 새 언어에서도 같은 상태로 다시 그리면 바뀜 0(번역층이 제자리에서 옮긴 마디 그대로)
    said = watch(sel, foot);
    redraw();
    expect(said()).toEqual([]);

    // ② 측정(실제 측정 도구 — 가짜 뷰어): 고른 것을 풀고 줄자를 켠다. 카드는 숨으며 비움, 측정 띠 결과 글은 안내
    app.select(null);
    fakeViewer(a);
    app.toggleMeasure(true);
    await until(() => !!a.measureTool?.active);
    expect([a.els.selBar.hidden, sel.childNodes.length, a.els.measureBar.hidden, mt.childNodes.length > 0, foot.hidden]).toEqual([true, 0, false, true, false]);
    said = watch(mt, foot);
    redraw();
    expect(said()).toEqual([]);
    // 결과(측정 도구 onResult → 앱 onMeasure): 측정 띠 결과·축, 아래 띠 결과 줄·최근 측정
    const r = (dx: number, dy: number): MeasureToolResult => ({ kind: 'tape', a: [0, 0, 0], b: [dx, dy, 0], distance: Math.hypot(dx, dy), dx, dy, dz: 0 });
    a.onMeasure(r(30, 40));
    await tick();
    expect(mt.childNodes.length).toBe(2);
    const line = foot.firstChild;
    said = watch(mt);
    const fs = watch(foot);
    redraw(false);
    expect(said()).toEqual([]);
    // 아래 띠: 바뀐 마디는 최근 측정(버튼·접기 머리 — 늘 새로)뿐이고 뗀 것과 넣은 것이 같은 수, 결과 줄 마디는 그대로
    const footSaid = fs();
    expect(footSaid.length).toBeGreaterThan(0);
    expect([...new Set(footSaid)].sort()).toEqual(['넣음 details.measure-history', '뗌 details.measure-history']);
    expect(footSaid.filter((x) => x.startsWith('뗌')).length).toBe(footSaid.filter((x) => x.startsWith('넣음')).length);
    expect(foot.firstChild).toBe(line);
    // 거리는 같고 축 성분만 바뀐 결과: 측정 띠는 축 마디만 새로(거리 마디 그대로)
    const [value, axes] = [...mt.childNodes];
    said = watch(mt);
    a.onMeasure(r(40, 30));
    expect(said()).toEqual(['뗌 span.mb-sub', '넣음 span.mb-sub']);
    expect(mt.firstChild).toBe(value);
    expect(mt.childNodes[1]).not.toBe(axes);
    await tick();
    // 언어를 바꾸면 측정 띠 결과 글도 통째로
    const oldMt = [...mt.childNodes];
    await choose('ko');
    expect(mt.childNodes.length).toBe(2);
    expect([...mt.childNodes].filter((n) => oldMt.includes(n))).toEqual([]);
    a.measureTool?.dispose();
    a.measureTool = null;
    a.overlay?.dispose();
    a.overlay = null;
    a.viewer = null;
    a.doc = null;
  });
});

describe('251차 고친 자리(소스 글)', () => {
  const read = (f: string): string => readFileSync(resolve(__dirname, '../../src/app', f), 'utf8');
  /** 주석을 뺀 소스 글 */
  const code = (s: string): string => s.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|\s)\/\/.*$/gm, '$1');
  it('세 알림 칸은 putLive로만 쓰고(옛 replaceChildren·append·innerHTML 없음), 숨으면 마디 없이 불러 비운다 — src에서 putLive를 부르는 칸은 셋뿐', () => {
    const app = read('app.ts');
    const bar = app.slice(app.indexOf('  private refreshMeasureBar('), app.indexOf('  snapshot(): AppSnapshot'));
    const card = app.slice(app.indexOf('  private refreshSelBar('), app.indexOf('  private placeVcb('));
    const panel = read('panel.ts');
    const foot = panel.slice(panel.indexOf('  private renderFoot('), panel.indexOf('const MAX_FILE_SECTIONS'));
    expect(foot.length).toBeGreaterThan(100);
    expect(bar).not.toMatch(/\bt\.(replaceChildren|append|textContent)\b/);
    expect(bar).toContain('if (!on) putLive(e.measureText);');
    expect(bar.match(/putLive\(t, /g)).toHaveLength(2);
    expect(card).not.toMatch(/selText\.(replaceChildren|append|textContent)\b/);
    expect(card).toContain('if (!on) putLive(e.selText);');
    expect(card.match(/putLive\(e\.selText, /g)).toHaveLength(2);
    expect(foot).not.toMatch(/\bf\.(innerHTML|append|replaceChildren|textContent)\b/);
    expect(foot).toContain('putLive(f, ...lines);');
    expect(foot.match(/putLive\(f\);/g)).toHaveLength(1);
    // 부르는 자리: app.ts 6(측정 띠 결과 글 셋·카드 글 셋)·panel.ts 2(아래 띠) — 다른 칸에 쓰면 이 셈과 README 표를 함께
    // 468차: + app.ts 3(상태 줄 고른 것 칸 — 카메라 띠가 카드 자리를 쓰고 패널도 닫혔을 때 알림 칸, selannounce468)
    const calls = (f: string): string[] => code(read(f)).match(/putLive\((\w+(?:\.\w+)*)/g) ?? [];
    expect([...calls('app.ts'), ...calls('panel.ts')].sort()).toEqual(['putLive(e.measureText', 'putLive(e.selText', 'putLive(e.selText', 'putLive(e.selText', 'putLive(e.stSel', 'putLive(e.stSel', 'putLive(e.stSel', 'putLive(f', 'putLive(f', 'putLive(t', 'putLive(t'].sort());
    for (const f of ['attrview.ts', 'exporter.ts', 'infotab.ts', 'keypick.ts', 'measure.ts', 'vcb.ts', 'flash.ts', 'i18n.ts']) expect(code(read(f)), f).not.toContain('putLive(');
    // 도우미: 언어(documentElement.lang)를 열쇠에, 버튼·접기 머리·입력·링크가 든 마디는 열쇠 없음(늘 새로), 마디 수가 다르면 통째로
    const dom = read('dom.ts');
    expect(dom).toMatch(/export function putLive\(el: Element, \.\.\.nodes: \(Node \| string\)\[\]\): void \{/);
    expect(dom).toContain('document.documentElement.lang');
    expect(dom).toMatch(/const LIVE_FRESH = 'button, summary, input, select, textarea, a';/);
  });
});
