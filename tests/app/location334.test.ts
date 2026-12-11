// @vitest-environment jsdom
/**
 * 334차: (A) 위치 알림 감사(WCAG 2.4.8 위치 — AAA라 어김이 아닌 판단 거리, NC 320차와 같은 주제) + (B) CI Node 판 맞춤 감사.
 * (A) 인지 장애·화면 낭독기·확대 사용자는 화면 한 부분만 보며 지금 자리를 잃기 쉽다 — 「지금 무엇을 보고 있는가」가 화면과 보조 기술에 닿아야 한다.
 * 실제 앱(가짜 WebGL2·matchMedia·그림 틀 — navorder332 꼴)에 예제 모형(장면 여럿·의자 안 다리 컴포넌트 — 있는 표본)을 열고
 * (가) 위치 자리(문서 제목·제목 막대 파일 이름·장면 탭 줄·패널 탭·정보 탭 장면 카드·구성 나무·선택 탭·상태 줄·고른 것 카드·측정 띠·카메라 띠·단면·장면 재생·3D 누르기 방식)마다
 * (나) 깊은 개체(가장 깊은 노드·그 안 면)를 고르거나 장면을 바꿨을 때 지금 장면·탭·모드·고른 것·위치 경로가 화면 어딘가에 있고
 * (다) aria-selected·aria-pressed·aria-checked·접근 이름으로 닿는지, (라) 문서 제목이 모형·언어를 따르는지, (마) 영어로 바꿔도 그대로인지·위치 원문이 사전 넷에 있는지 단언한다.
 * 판단 거리(화면 어딘가에는 있어 고치지 않음)는 JUDGE 표 — 지금 꼴과 같은지 견준다(바뀌면 표를 고친다).
 * (B) 워크플로 setup-node 다섯이 모두 같은 작업의 checkout 뒤(같은 조건)이고 `.nvmrc`(22)를 읽는지, checkout이 sparse·path 없이 저장소 뿌리를 받는지,
 * src·tests·tools·scripts·워크플로가 Node 23·24에만 있는 것을 쓰지 않는지(로컬 24 · CI 22 틈).
 * 어긴 것 목록 전체를 메시지로. 파일 끝에 이 파일이 건 시계·가짜를 되돌린다(공용 규칙 18·19번). 기다림은 조건과 마감 시간(13번).
 */
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import type { Pick3d } from 'opencad-viewer3d';
import { FakeGL, fake2d } from '../fakegl/fakegl';
import { skpToScene } from '../../src/index';
import { createDoc, nodePathNames, nodeSelection, pickDeepest, type Selection, type SkpDoc } from '../../src/app/doc';
import { triangleCount } from '../../src/app/faces';
import { nodePath } from '../../src/app/tree';
import { SAMPLE_NAME, sampleSkpBytes } from '../../src/app/sample';
import { APP_TITLE, SkpViewerApp } from '../../src/app/app';
import { installLocalization } from '../../src/app/i18n';

const ROOT = resolve(__dirname, '../..');
const read = (p: string): string => readFileSync(join(ROOT, p), 'utf8');

/** 어긴 것 목록(시험이 어긴 것 전체를 메시지로 낸다) */
function checker(): { see(what: string, ok: boolean): void; bad: string[] } {
  const bad: string[] = [];
  return { bad, see: (what, ok) => void (ok || bad.push(what)) };
}

// ───────────────────────── (B) 소스 글 — Node 판 한곳 ─────────────────────────

interface Step {
  job: string;
  text: string;
}
/** 워크플로 글 → 작업마다 단계(jobs: 아래 2칸 작업 머리, 6칸 「- 」 단계 머리) */
function stepsOf(src: string): Step[] {
  const out: Step[] = [];
  let inJobs = false;
  let job = '';
  for (const line of src.split('\n')) {
    if (/^jobs:\s*$/.test(line)) inJobs = true;
    else if (inJobs && /^ {2}[A-Za-z][\w-]*:\s*$/.test(line)) job = line.trim().slice(0, -1);
    else if (inJobs && job && /^ {6}- /.test(line)) out.push({ job, text: line });
    else if (out.length && out[out.length - 1]!.job === job) out[out.length - 1]!.text += `\n${line}`;
  }
  return out;
}
const ifOf = (s: Step): string | null => /\n {8}if: (.+)/.exec(s.text)?.[1]?.trim() ?? null;

/** Node 23·24에서 처음 들어온 것(22에 없음 — 이터레이터 도우미·type stripping·require(esm)은 22에도 있어 뺌, NC 320차 확인) */
const NODE24_ONLY = ['RegExp\\.escape', 'Float16Array', 'Error\\.isError', 'Promise\\.try', 'Math\\.sumPrecise', 'features\\.typescript', 'URLPattern', 'Atomics\\.pause', 'import\\.meta\\.main'];
const SELF = 'location334.test.ts';

describe('334차 (B) Node 판 — `.nvmrc` 한곳, 워크플로 setup-node 다섯이 checkout 뒤에서 읽음, Node 24 전용 쓰임 0', () => {
  it('setup-node는 모두 node-version-file: .nvmrc(판 글자 없음)·같은 작업의 앞 checkout(같은 조건·sparse·path 없음) 뒤, .nvmrc = 22, engines 없음', () => {
    const c = checker();
    const nvmrc = join(ROOT, '.nvmrc');
    c.see(`.nvmrc 있음`, existsSync(nvmrc));
    if (existsSync(nvmrc)) c.see(`.nvmrc 내용 ${JSON.stringify(readFileSync(nvmrc, 'utf8'))} — 22(판을 올리지 않음)`, readFileSync(nvmrc, 'utf8') === '22\n');
    // engines는 넣지 않는다(잠금 파일 뿌리 항목과 어긋나고 >=22는 24도 받는다 — NC 320차 판단)
    c.see('package.json engines 없음', !('engines' in (JSON.parse(read('package.json')) as object)));
    const files = (readdirSync(join(ROOT, '.github/workflows')) as string[]).filter((f) => /\.ya?ml$/.test(f)).sort();
    let setups = 0;
    for (const f of files) {
      const src = read(`.github/workflows/${f}`);
      c.see(`${f}: node-version 글자 판(node-version-file 밖)`, !/\bnode-version:/.test(src));
      const steps = stepsOf(src);
      steps.forEach((s, i) => {
        if (!/uses: actions\/setup-node@/.test(s.text)) return;
        setups++;
        const at = `${f} ${s.job} 단계 ${i + 1}`;
        c.see(`${at}: node-version-file: .nvmrc 아님`, /\n {10}node-version-file: \.nvmrc\n/.test(`${s.text}\n`));
        const co = steps
          .slice(0, i)
          .filter((x) => x.job === s.job && /uses: actions\/checkout@/.test(x.text))
          .pop();
        c.see(`${at}: 같은 작업 앞에 checkout 없음`, !!co);
        if (!co) return;
        // checkout에 조건이 있으면 setup-node도 같은 조건(checkout을 건너뛸 때 .nvmrc가 없다)
        c.see(`${at}: checkout 조건 ${ifOf(co)} ≠ setup-node 조건 ${ifOf(s)}`, ifOf(co) === null || ifOf(co) === ifOf(s));
        c.see(`${at}: checkout이 저장소 뿌리를 다 받지 않음(sparse·path·repository)`, !/sparse-checkout|\n {10}path:|\n {10}repository:/.test(co.text));
      });
    }
    c.see(`setup-node 단계 ${setups} — 다섯(ci 1·deploy 3·휴대폰 검사 1)`, setups === 5);
    expect(c.bad, `어긴 것 ${c.bad.length}`).toEqual([]);
  });

  it('src·tests·tools·scripts·워크플로에 Node 23·24에만 있는 것 0(CI는 22)', () => {
    const re = new RegExp(NODE24_ONLY.join('|'));
    const hits: string[] = [];
    const walk = (dir: string): void => {
      for (const n of readdirSync(join(ROOT, dir)) as string[]) {
        const p = `${dir}/${n}`;
        if (statSync(join(ROOT, p)).isDirectory()) walk(p);
        else if (/\.(ts|mts|js|mjs|cjs|ya?ml|sh)$/.test(n) && n !== SELF) {
          const m = re.exec(read(p));
          if (m) hits.push(`${p}: ${m[0]}`);
        }
      }
    };
    for (const d of ['src', 'tests', 'tools', 'scripts', '.github']) if (existsSync(join(ROOT, d))) walk(d);
    expect(hits, hits.join('\n')).toEqual([]);
  });
});

// ───────────────────────── (A) 실제 앱 틀(navorder332 꼴) ─────────────────────────

interface Scr {
  w: number;
  h: number;
  coarse: boolean;
}
const WIDE: Scr = { w: 1280, h: 800, coarse: false };
const NARROW: Scr = { w: 700, h: 800, coarse: false };
const PORTRAIT: Scr = { w: 390, h: 844, coarse: true };
const scr: Scr = { ...WIDE };
function feature(f: string): boolean {
  const w = /^\(max-width:\s*([\d.]+)px\)$/.exec(f);
  if (w) return scr.w <= Number(w[1]);
  const h = /^\(max-height:\s*([\d.]+)px\)$/.exec(f);
  if (h) return scr.h <= Number(h[1]);
  if (f === '(pointer: coarse)') return scr.coarse;
  return false;
}
const evalQuery = (q: string): boolean => q.split(',').some((alt) => alt.trim().split(/\s+and\s+/).every((f) => feature(f.trim())));

type MqlListener = (e: { matches: boolean; media: string }) => void;
const mqls: FakeMql[] = [];
/** matchMedia 흉내: matches는 그때 잰다, change는 맞음이 바뀐 질의에만 */
class FakeMql {
  onchange: MqlListener | null = null;
  private readonly fns = new Set<MqlListener>();
  private last: boolean;
  constructor(readonly media: string) {
    this.last = evalQuery(media);
    mqls.push(this);
  }
  get matches(): boolean {
    return evalQuery(this.media);
  }
  addEventListener(t: string, f: MqlListener): void {
    if (t === 'change') this.fns.add(f);
  }
  removeEventListener(t: string, f: MqlListener): void {
    if (t === 'change') this.fns.delete(f);
  }
  addListener(f: MqlListener): void {
    this.fns.add(f);
  }
  removeListener(f: MqlListener): void {
    this.fns.delete(f);
  }
  dispatchEvent(): boolean {
    return true;
  }
  update(): void {
    const m = this.matches;
    if (m === this.last) return;
    this.last = m;
    const e = { matches: m, media: this.media };
    for (const f of [...this.fns]) f(e);
    this.onchange?.(e);
  }
}
function setScreen(next: Scr): void {
  const resized = next.w !== scr.w || next.h !== scr.h;
  Object.assign(scr, next);
  if (resized) window.dispatchEvent(new Event('resize'));
  for (const m of [...mqls]) m.update();
}

const frames = new Map<number, FrameRequestCallback>();
let frameId = 0;
function frame(): void {
  const due = [...frames.values()];
  frames.clear();
  const t = performance.now();
  for (const cb of due) cb(t);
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
      frame();
      quiet = changed ? 0 : quiet + 1;
    }
  } finally {
    watch.disconnect();
  }
}
async function until(ok: () => boolean, what: string): Promise<void> {
  await vi.waitFor(
    () => {
      frame();
      if (!ok()) throw new Error(what);
    },
    { timeout: 5_000, interval: 5 },
  );
}

interface Inner {
  doc: SkpDoc | null;
  viewer: { dispose(): void } | null;
  measureTool: { dispose(): void } | null;
  menu: HTMLElement | null;
  els: { secMenuBtn: HTMLButtonElement };
  ensureViewer(): Promise<boolean>;
  setDoc(d: SkpDoc): Promise<void>;
  setPanelOpen(on: boolean): void;
  applyPage(index: number): number;
  stepPage(delta: 1 | -1): void;
  selectPicked(d: SkpDoc, p: Pick3d | null, sel: Selection | null): void;
  onPick(p: Pick3d | null): void;
  setPickMode(mode: 'open' | 'deepest' | 'face'): void;
  showEntityTab(): void;
  showInfoTab(): void;
  toggleMeasure(on?: boolean): void;
  setWalk(on: boolean): void;
  closeCamBar(): void;
  setSectionAxis(axis: 'x' | 'y' | 'z' | null): void;
  startSlideshow(): void;
  stopSlideshow(): void;
  closeMenu(): void;
}

const SAMPLE = sampleSkpBytes(undefined, (s) => s);
const sampleDoc = (): SkpDoc => createDoc(SAMPLE_NAME, SAMPLE.length, { scene: skpToScene(SAMPLE, { name: SAMPLE_NAME, outline: true }), ms: 12 });

/**
 * 판단 거리(화면 어딘가에는 있어 고치지 않음): [자리, 지금 꼴, 까닭] — 아래 실제 앱 값과 같은지 견준다.
 * 495차: 앞 둘(면·모서리 경로)은 풀림 — WCAG 2.2 Understanding 2.4.8 「Information about the user's location … is available」(충분 기법 G65 빵 부스러기 등 —
 * 모든 자리에 보이라는 문장 없음): 선택 탭 「위치」에 경로가 있어 기준과 같다(이 표가 그 동작의 가드)
 */
const JUDGE: [place: string, now: boolean, why: string][] = [
  ['상태 줄·패널 아래 띠 — 면·모서리를 고르면 위치 경로', false, '선택 탭 「위치」 줄에 있음(상태 줄은 면·넓이·재질·태그 — 노드를 고르면 「위치」가 듦)'],
  ['고른 것 카드(휴대폰) — 위치 경로', false, '카드는 이름과 치수·태그·재질 넷까지, 「자세히」 한 번이면 선택 탭 「위치」(상태 줄에도 「위치」 — 좁으면 말줄임)'],
  ['단면 메뉴 단추(좁은 화면) — 보이는 축 글자가 접근 이름에', false, '이름은 「단면 보기」+눌림, 축은 메뉴 항목 aria-checked로 닿음(보이기만 하는 글자)'],
];

let a: Inner;
let root: HTMLElement;
let dispose: (() => void) | undefined;
const undo: (() => void)[] = [];
const uncaught: unknown[] = [];
const onError = (e: Event): void => void uncaught.push((e as ErrorEvent).error ?? (e as PromiseRejectionEvent).reason ?? e);
const spies: { mock: { results: { type: string; value: unknown }[] }; mockRestore(): void }[] = [];

beforeAll(async () => {
  // 공용 규칙 18번: 이 파일이 건 시계를 끝에 모두 끈다(19번 공용 설정과 함께)
  for (const host of new Set<object>([globalThis, window])) spies.push(vi.spyOn(host as typeof globalThis, 'setTimeout'), vi.spyOn(host as typeof globalThis, 'setInterval'));
  // 앱이 기다리지 않고 받는 조각을 미리 받아 둔다(ci-guard 5 — navorder332와 같은 모듈, 맨 위 곁효과 없음)
  await (await import('../../src/app/panel')).loadPanelTabs();
  for (const m of [import('../../src/app/measure'), import('../../src/app/dimmarks'), import('../../src/app/release'), import('../../src/app/attrview'), import('../../src/app/picklist'), import('../../src/app/scenecam'), import('../../src/app/shortcuts')]) await m;
  vi.stubGlobal(
    'ResizeObserver',
    class {
      observe(): void {}
      unobserve(): void {}
      disconnect(): void {}
    },
  );
  vi.stubGlobal('matchMedia', (q: string) => new FakeMql(q));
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
  root = document.body.appendChild(document.createElement('div'));
  root.id = 'app';
  const app = new SkpViewerApp(root);
  app.mount();
  a = app as unknown as Inner;
  dispose = await installLocalization(root);
  await settle();
});
afterAll(() => {
  a?.stopSlideshow();
  a?.measureTool?.dispose();
  a?.viewer?.dispose();
  dispose?.();
  document.body.innerHTML = '';
  history.replaceState(null, '', '/');
  for (const f of undo.splice(0).reverse()) f();
  // 공용 규칙 19번: matchMedia·그림 틀·ResizeObserver 가짜를 되돌린다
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

const $ = <E extends Element = HTMLElement>(sel: string): E | null => document.querySelector<E>(sel);
const $$ = (sel: string): HTMLElement[] => [...document.querySelectorAll<HTMLElement>(sel)];
const text = (el: Element | null | undefined): string => (el?.textContent ?? '').replace(/\s+/g, ' ').trim();
/** 탭 줄: 고른 탭(aria-selected=true)들 */
const selectedTabs = (list: string): HTMLElement[] => $$(`${list} [role="tab"]`).filter((t) => t.getAttribute('aria-selected') === 'true');
/** 선택 탭 이름·값 줄의 값(이름 칸 원문) */
const entityRow = (label: string): string | null => {
  const r = $$('#pbody .prop-row').find((x) => text(x.querySelector('.k')) === label);
  return r ? text(r.querySelector('.v')) : null;
};

describe('334차 (A) 실제 앱 — 지금 장면·탭·모드·고른 것·위치 경로가 화면과 보조 기술에 닿는다', () => {
  it('(가)~(마): 예제 모형 — 문서 제목·장면 바꿈·패널 탭·가장 깊은 노드와 그 안 면·휴대폰 카드·측정·걷기·단면·장면 재생·누르기 방식·영어', async () => {
    const c = checker();
    const errs = uncaught.length;
    setScreen(WIDE);
    expect(await a.ensureViewer()).toBe(true);
    await until(() => !!a.measureTool, '측정 도구를 만드는 중');
    await a.setDoc(sampleDoc());
    await settle();
    const d = a.doc!;
    const t = d.tree!;
    c.see(`시험 틀: 문서 ${d.name}·장면 ${d.pages.length}·나무 ${t?.count}`, d.pages.length > 2 && !!t);

    // (라) 문서 제목·제목 막대 파일 이름(넓은 화면 — 좁으면 숨고 정보 탭 「이름」·문서 제목)
    c.see(`(라) 문서 제목 ${document.title}`, document.title === `${SAMPLE_NAME} - ${APP_TITLE}`);
    c.see(`(가) 제목 막대 파일 이름 ${text($('.titlebar .docname'))}`, text($('.titlebar .docname')) === SAMPLE_NAME && !$('.titlebar .docname')!.closest('[aria-hidden="true"]'));

    // (나)·(다) 장면 탭 줄: 이름 붙은 tablist, 지금 장면 하나만 aria-selected·Tab 차례 — 고르기·PageDown으로 바꾸면 따라감
    c.see(`(다) 장면 탭 줄 이름 ${$('.scene-list')?.getAttribute('aria-label')}`, $('.scene-list')?.getAttribute('role') === 'tablist' && $('.scene-list')?.getAttribute('aria-label') === '장면');
    for (const [how, go, want] of [
      ['고르기', () => a.applyPage(1), 1],
      ['PageDown', () => a.stepPage(1), 2],
    ] as const) {
      go();
      await settle();
      const sel = selectedTabs('.scene-list');
      const tab = sel[0];
      c.see(
        `(나) 장면 ${how} → 고른 탭 ${sel.map((x) => x.dataset.page).join(',')}(지금 ${d.page})·이름 ${text(tab)}`,
        d.page === want && sel.length === 1 && tab?.dataset.page === String(want) && text(tab) === d.pages[want]!.name && tab.tabIndex === 0 && tab.classList.contains('on'),
      );
    }

    // 패널 정보 탭: 탭 줄(aria-selected)·탭 패널 이름, 파일 「이름」 줄, 장면 카드 눌림(지금 장면)
    a.showInfoTab();
    await settle();
    const infoSel = selectedTabs('.ptabs');
    c.see(`(다) 패널 탭 줄 이름 ${$('.ptabs')?.getAttribute('aria-label')}·고른 탭 ${infoSel.map((x) => x.id).join(',')}`, $('.ptabs')?.getAttribute('aria-label') === '패널 탭' && infoSel.length === 1 && infoSel[0]!.id === 'ptab-info');
    c.see(`(다) 탭 패널 이름 = 고른 탭(${$('#pbody')?.getAttribute('aria-labelledby')})`, $('#pbody')?.getAttribute('role') === 'tabpanel' && $('#pbody')?.getAttribute('aria-labelledby') === 'ptab-info');
    c.see(`(가) 정보 탭 파일 「이름」 ${entityRow('이름')}(좁은 화면의 파일 이름 자리)`, entityRow('이름') === SAMPLE_NAME);
    const cards = $$('#pbody .scene-card[aria-pressed]');
    const pressed = cards.filter((x) => x.getAttribute('aria-pressed') === 'true');
    c.see(`(다) 정보 탭 장면 카드 눌림 ${pressed.length}/${cards.length} — 지금 장면 ${d.page}`, cards.length === d.pages.length && pressed.length === 1 && cards.indexOf(pressed[0]!) === d.page);

    // (나) 가장 깊은 노드(모형 > … > 다리): 구성 나무(aria-selected·aria-level·조상 펼침), 상태 줄 「위치」, 선택 탭 「위치」
    let deep = 0;
    for (let n = 0; n < t.count; n++) if (nodePath(t, n).length > nodePath(t, deep).length) deep = n;
    const names = nodePathNames(d, deep);
    const where = names.slice(0, -1).join(' › ');
    c.see(`시험 틀: 가장 깊은 노드 ${names.join(' › ')}(깊이 ${names.length})`, names.length >= 2);
    // 3D 고르기 길(조상을 펼친다) → 구성 탭 단추 누르기(사용자 길)
    a.selectPicked(d, null, nodeSelection(d, deep));
    await settle();
    $('#ptab-outline')?.click();
    await settle();
    const item = $(`#pbody [role="treeitem"][data-node="${deep}"]`);
    c.see(`(다) 구성 나무 깊은 줄 aria-selected ${item?.getAttribute('aria-selected')}·aria-level ${item?.getAttribute('aria-level')}`, item?.getAttribute('aria-selected') === 'true' && item.getAttribute('aria-level') === String(names.length));
    for (const n of nodePath(t, deep).slice(0, -1)) c.see(`(다) 조상 ${n} 줄 펼침`, $(`#pbody [data-node="${n}"]`)?.getAttribute('aria-expanded') === 'true');
    c.see(`(나) 상태 줄 「위치 ${where}」 — ${text($('.st-sel'))}`, text($('.st-sel')).includes(`위치 ${where}`));
    $('#ptab-entity')?.click();
    await settle();
    c.see(`(다) 선택 탭 고름 ${selectedTabs('.ptabs').map((x) => x.id).join(',')}`, selectedTabs('.ptabs')[0]?.id === 'ptab-entity' && $('#pbody')?.getAttribute('aria-labelledby') === 'ptab-entity');
    c.see(`(나) 선택 탭 「위치」 ${entityRow('위치')}`, entityRow('위치') === where);

    // (나) 그 노드 안 면(3D 누르기 「면·모서리」): 선택 탭 「위치」 = 면을 낸 노드까지
    a.setPickMode('face');
    await settle();
    const modes = $$('#pbody .seg-mini button');
    c.see(`(다) 3D 누르기 방식 눌림 ${modes.filter((b) => b.getAttribute('aria-pressed') === 'true').map(text).join(',')}`, modes.filter((b) => b.getAttribute('aria-pressed') === 'true').map(text).join() === '면·모서리');
    let pick: Pick3d | null = null;
    for (const m of d.scene.meshes) {
      for (let i = 0, k = triangleCount(m); i < k && !pick; i++) {
        const p: Pick3d = { kind: 'mesh', id: m.id, index: i, raw: i, point: [0, 0, 0] };
        if (pickDeepest(d, p) === deep) pick = p;
      }
      if (pick) break;
    }
    c.see('시험 틀: 깊은 노드의 면을 누를 자리', !!pick);
    a.onPick(pick);
    await settle();
    c.see(`시험 틀: 면을 고름(${d.selection?.kind})`, d.selection?.kind === 'face');
    c.see(`(나) 면 — 선택 탭 「위치」 ${entityRow('위치')}`, entityRow('위치') === names.join(' › '));
    const facePathInStatus = text($('.st-sel')).includes(names.join(' › ')) || text($('.pfoot')).includes(names.join(' › '));
    a.setPickMode('open');

    // 휴대폰 세로·패널 닫음: 고른 것 카드(이름·live 글) — 경로는 「자세히」 한 번 뒤 선택 탭
    a.setPanelOpen(false);
    setScreen(PORTRAIT);
    a.selectPicked(d, null, nodeSelection(d, deep));
    await settle();
    const card = $('.sel-bar');
    const cardText = text(card?.querySelector('.mb-text'));
    c.see(`(가) 고른 것 카드 보임·이름 「고른 것」·live 글 ${cardText}`, !!card && !card.hidden && card.getAttribute('aria-label') === '고른 것' && card.querySelector('.mb-text')?.getAttribute('aria-live') === 'polite' && cardText.includes(names[names.length - 1]!));
    const cardPath = cardText.includes(where);
    ($('.sel-bar .sel-more') as HTMLButtonElement | null)?.click();
    await settle();
    c.see(`(나) 카드 「자세히」 → 선택 탭 「위치」 ${entityRow('위치')}`, selectedTabs('.ptabs')[0]?.id === 'ptab-entity' && entityRow('위치') === where);
    a.setPanelOpen(false);

    // 좁은 화면 단면: 메뉴 단추 눌림 + 메뉴 항목 aria-checked(축) — 보이는 축 글자는 이름 밖(판단 거리)
    setScreen(NARROW);
    a.setSectionAxis('x');
    await settle();
    const secBtn = a.els.secMenuBtn;
    c.see(`(다) 단면 메뉴 단추 눌림 ${secBtn.getAttribute('aria-pressed')}·글자 ${text(secBtn.querySelector('.sec-badge'))}`, secBtn.getAttribute('aria-pressed') === 'true' && text(secBtn.querySelector('.sec-badge')) === 'X');
    const badgeInName = (secBtn.getAttribute('aria-label') ?? '').includes('X');
    secBtn.click();
    const checked = [...(a.menu?.querySelectorAll('[aria-checked="true"]') ?? [])].map(text);
    c.see(`(다) 단면 메뉴 고른 항목 ${checked.join(',')}`, checked.some((x) => x.startsWith('X축')));
    a.closeMenu();
    a.setSectionAxis(null);

    // 넓은 화면 모드: 측정(도구 단추 눌림·상태 줄 도구 이름)·걷기(카메라 띠 이름·눌림)·단면 축 단추·장면 재생
    setScreen(WIDE);
    a.toggleMeasure(true);
    await settle();
    const tape = $$('.toolbar button').find((b) => (b.getAttribute('title') ?? '').startsWith('줄자 (T)'));
    c.see(`(다) 측정 — 줄자 단추 눌림 ${tape?.getAttribute('aria-pressed')}·띠 이름 ${$('.measure-bar[role="group"]')?.getAttribute('aria-label')}·상태 줄 ${text($('.st-sel'))}`, tape?.getAttribute('aria-pressed') === 'true' && $('.measure-bar[role="group"]')?.getAttribute('aria-label') === '측정' && text($('.st-sel')).startsWith('줄자'));
    a.toggleMeasure(false);
    a.setWalk(true);
    await settle();
    const cam = $('.cam-bar');
    const walk = [...(cam?.querySelectorAll('button') ?? [])].find((b) => (b.getAttribute('title') ?? '').startsWith('걷기(1인칭)'));
    c.see(`(다) 걷기 — 카메라 띠 보임·이름 ${cam?.getAttribute('aria-label')}·걷기 눌림 ${walk?.getAttribute('aria-pressed')}`, !!cam && !cam.hidden && cam.getAttribute('aria-label') === '카메라' && walk?.getAttribute('aria-pressed') === 'true');
    a.setWalk(false);
    a.closeCamBar();
    a.setSectionAxis('y');
    await settle();
    const axis = $$('.toolbar button[aria-label$="축 단면"]').filter((b) => b.getAttribute('aria-pressed') === 'true');
    c.see(`(다) 단면 — 눌린 축 단추 ${axis.map((b) => b.getAttribute('aria-label')).join(',')}`, axis.length === 1 && axis[0]!.getAttribute('aria-label') === 'Y축 단면');
    a.setSectionAxis(null);
    a.startSlideshow();
    await settle();
    c.see(`(다) 장면 재생 눌림 ${$('.scene-play')?.getAttribute('aria-pressed')}·고른 탭 ${selectedTabs('.scene-list').length}`, $('.scene-play')?.getAttribute('aria-pressed') === 'true' && selectedTabs('.scene-list').length === 1);
    a.stopSlideshow();
    await settle();

    // 판단 거리 표 = 지금 꼴
    const now: Record<string, boolean> = { [JUDGE[0]![0]]: facePathInStatus, [JUDGE[1]![0]]: cardPath, [JUDGE[2]![0]]: badgeInName };
    for (const [place, want, why] of JUDGE) c.see(`판단 거리 표 「${place}」 지금 ${now[place]} — 표 ${want}(${why}) — 바뀌었으면 표를 고친다`, now[place] === want && why.length > 0);

    // (마) 영어: 문서 제목은 앱 이름만 옮기고 모형 이름 그대로, 지금 장면·패널 탭 고름 그대로
    a.setPanelOpen(true);
    await settle();
    const page = d.page;
    (document.querySelector('.language-list [data-language="en"]') as HTMLButtonElement).click();
    await until(() => document.documentElement.lang === 'en', '영어로 바뀜');
    await settle();
    const en = JSON.parse(read('site/locales/en.json')) as Record<string, string>;
    c.see(`(마) 영어 문서 제목 ${document.title}`, document.title === `${SAMPLE_NAME} - ${en[APP_TITLE]}`);
    const enTab = selectedTabs('.scene-list');
    c.see(`(마) 영어 — 고른 장면 탭 ${enTab.map((x) => x.dataset.page).join(',')}(지금 ${page})·패널 탭 ${selectedTabs('.ptabs').length}`, enTab.length === 1 && enTab[0]!.dataset.page === String(page) && selectedTabs('.ptabs').length === 1);
    c.see(`(마) 영어 장면 탭 줄 이름 ${$('.scene-list')?.getAttribute('aria-label')}`, $('.scene-list')?.getAttribute('aria-label') === en['장면']);
    // 위치 자리 원문(접근 이름·칸 이름·틀)이 사전 넷에 있다
    for (const lang of ['en', 'ja', 'zh-CN', 'de']) {
      const dict = JSON.parse(read(`site/locales/${lang}.json`)) as Record<string, string>;
      for (const k of [APP_TITLE, '장면', '패널 탭', '위치', '고른 것', '고른 것: {0}', '측정', '카메라', '단면 보기']) c.see(`(마) ${lang} 사전에 「${k}」 없음`, typeof dict[k] === 'string' && dict[k]!.length > 0);
    }
    expect(c.bad, `어긴 것 ${c.bad.length}`).toEqual([]);
    expect(uncaught.slice(errs), '잡히지 않은 예외 없음').toEqual([]);
  });
});
