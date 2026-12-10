// @vitest-environment jsdom
/**
 * 464차(STEP 469·470차 꼴 — 한 입력 길이 채운 앱 필드를 새 문서가 읽음 / 어떤 길로 켤 때만 비우는 기억): SkpViewerApp의 앱 필드 가운데
 * 파일 A에서 사용자가 만든 상태가 파일 B를 연 뒤에도 B 화면에 보이는지 실제 앱(SkpViewerApp.mount + 실제 코어 뷰어 — 캔버스 문맥만 가짜 WebGL2,
 * sceneaxes462·profilewidth460 꼴)으로 센다. 새 문서는 모든 여는 길(고르기·끌어 놓기·최근 문서·주소·예제)이 지나는 openBlob → setDoc 하나로 올린다.
 * 코드 읽기(맞음): setDoc이 측정 기록(measureLog)을 비우고 측정 도구 clear()가 안내를 다시 구하며(refreshHint), 분리 켬 기억(isolatedOn)을 끈다 —
 * 측정 결과(d.measure)는 문서마다. 그래서 B에는 A의 측정 기록·측정 결과·분리 켬이 남지 않는다(가드 — 앱 코드 0).
 * 파일 끝에 바꾼 프로토타입·전역을 되돌린다(공용 규칙 18·19번).
 */
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { FakeGL, fake2d } from '../fakegl/fakegl';
import { createDoc, type SkpDoc } from '../../src/app/doc';
import { skpToScene } from '../../src/index';
import { sampleSkpBytes } from '../../src/app/sample';
import { tapeResult } from '../../src/app/measure';
import { SkpViewerApp } from '../../src/app/app';

/** 시험에서 부르는 앱 안쪽 */
interface Inner {
  viewer: { dispose(): void } | null;
  measureTool: { dispose(): void; active: boolean } | null;
  doc: SkpDoc | null;
  panel: { el: HTMLElement; show(d: SkpDoc | null): void };
  els: { measureBar: HTMLElement; measureText: HTMLElement; measureCopy: HTMLButtonElement; measureLogBtn: HTMLButtonElement; measureLog: HTMLElement };
  measureHint: string | null;
  readonly measureLogList: readonly unknown[];
  readonly isolated: boolean;
  ensureViewer(): Promise<boolean>;
  ensureMeasureTool(): Promise<unknown>;
  setDoc(d: SkpDoc): Promise<void>;
  setPanelOpen(on: boolean): void;
  closeNotice(): void;
  toggleMeasure(on?: boolean): void;
  onMeasure(m: unknown): void;
  select(sel: { kind: 'node'; index: number } | null): void;
  isolateSelection(): void;
}

const BYTES = sampleSkpBytes();
let serial = 0;
/** 예제 바이트로 새 문서(이름만 다름 — 파일 A·B) */
const newDoc = (tag: string): SkpDoc => {
  const name = `새문서${tag}${++serial}.skp`;
  return createDoc(name, BYTES.length, { scene: skpToScene(BYTES, { name, outline: true, extras: true }), ms: 1 });
};

const undo: (() => void)[] = [];
const uncaught: string[] = [];
const onError = (e: Event): void => void uncaught.push(String((e as ErrorEvent).error ?? (e as PromiseRejectionEvent).reason ?? e));
let a: Inner;

/** 파일 B(또는 A)를 앱이 여는 길 그대로 setDoc으로 올리고 그 문서의 탭을 그린다 */
async function open(tag: string, tab: SkpDoc['panelTab'] = 'entity'): Promise<SkpDoc> {
  const d = newDoc(tag);
  await a.setDoc(d);
  if (a.doc !== d) throw new Error(`시험 틀 — ${d.name}이(가) 화면 문서가 아님`);
  d.panelTab = tab;
  a.panel.show(d);
  return d;
}

const isoBtn = (): HTMLButtonElement | null => a.panel.el.querySelector<HTMLButtonElement>('.pfoot [data-key="isolate"]');

/** 한 꼴: 파일 A에서 상태를 만들고 → 파일 B를 열어 → B에서 보이는 것(어긋난 것 목록 — 비면 맞음) */
type Flow = (log: string[]) => Promise<string[]>;

/** ① 최근 측정 기록(측정 띠 기록 단추·펼친 목록): A의 두 측정이 B의 「최근 측정 기록 N개」에 남는지 */
const measureLogFlow: Flow = async (log) => {
  await open('A');
  a.toggleMeasure(true);
  if (!a.measureTool?.active) throw new Error('시험 틀 — A에서 줄자가 켜지지 않음');
  // 측정 도구가 결과를 알리는 길(onResult → onMeasure) 그대로
  a.onMeasure(tapeResult([0, 0, 0], [1000, 0, 0]));
  a.onMeasure(tapeResult([0, 0, 0], [0, 250, 0]));
  a.els.measureLogBtn.click();
  const e = a.els;
  if (a.measureLogList.length !== 2 || e.measureLogBtn.title !== '최근 측정 기록 2개' || e.measureLog.hidden) throw new Error(`시험 틀 — A 기록(${a.measureLogList.length}·${e.measureLogBtn.title}·숨김 ${e.measureLog.hidden})`);
  await open('B');
  // A에서 좁힌 값과 따로 B 값을 새로 읽는다(타입 좁힘이 await를 건너 남지 않게)
  const countB: number = a.measureLogList.length;
  const titleB: string = e.measureLogBtn.title;
  const hiddenB: boolean = e.measureLog.hidden;
  log.push(`B 기록 ${countB}개 · 단추 「${titleB}」 꺼짐 ${e.measureLogBtn.disabled} · 목록 숨김 ${hiddenB} · 줄 ${e.measureLog.querySelectorAll('li').length}`);
  const wrong: string[] = [];
  if (countB !== 0) wrong.push(`B 기록 ${countB}개`);
  if (titleB !== '최근 측정 기록') wrong.push(`B 기록 단추 「${titleB}」`);
  if (!e.measureLogBtn.disabled) wrong.push('B 기록 단추가 켜짐');
  if (!hiddenB) wrong.push('B에 A의 기록 목록이 펼쳐짐');
  a.toggleMeasure(false);
  return wrong;
};

/** ② 측정 띠 결과·복사(측정을 켠 채 새 문서): A의 결과 글이 B의 측정 띠에 남는지 — B에는 A에서 측정 전 안내가 보여야 한다 */
const measureResultFlow: Flow = async (log) => {
  await open('A');
  a.toggleMeasure(true);
  const hint0 = a.measureHint;
  a.onMeasure(tapeResult([0, 0, 0], [1234, 0, 0]));
  const e = a.els;
  const shownA = e.measureText.querySelector('.mb-value')?.textContent ?? '';
  if (!shownA || e.measureBar.hidden || e.measureCopy.disabled) throw new Error(`시험 틀 — A 측정 띠 결과(「${shownA}」·띠 숨김 ${e.measureBar.hidden}·복사 꺼짐 ${e.measureCopy.disabled})`);
  const b = await open('B');
  const text = e.measureText.textContent ?? '';
  log.push(`A 결과 「${shownA}」 → B 띠 「${text}」 · 안내 「${a.measureHint}」(A 측정 전 「${hint0}」) · B 결과 ${String(b.measure ?? null)} · 복사 꺼짐 ${e.measureCopy.disabled} · 띠 숨김 ${e.measureBar.hidden}`);
  const wrong: string[] = [];
  if (e.measureBar.hidden || !a.measureTool?.active) wrong.push('B에서 줄자가 꺼짐(도구는 켜 둔다)');
  if (b.measure) wrong.push('B 문서에 A의 측정 결과');
  if (e.measureText.querySelector('.mb-value') || text.includes(shownA)) wrong.push(`B 측정 띠에 A 결과 「${text}」`);
  if (!e.measureCopy.disabled) wrong.push('B 복사 단추가 켜짐');
  if (a.measureHint !== hint0 || !text.includes(hint0 ?? '\u0000')) wrong.push(`B 안내 「${a.measureHint}」 ≠ 측정 전 「${hint0}」`);
  a.toggleMeasure(false);
  return wrong;
};

/** ③ 분리해서 보기(켬 기억 isolatedOn): A에서 분리한 채 B를 열면 B의 분리 단추가 「분리 풀기」로 남고 첫 누름이 「모두 보이기」가 되는지 */
const isolateFlow: Flow = async (log) => {
  const A = await open('A');
  a.select({ kind: 'node', index: 0 });
  if (isoBtn()?.textContent !== '분리해서 보기') throw new Error(`시험 틀 — A 분리 단추 「${isoBtn()?.textContent}」`);
  a.isolateSelection();
  const hidA = A.hiddenNodes.size + A.hiddenOutline.size;
  if (!a.isolated || hidA === 0 || isoBtn()?.textContent !== '분리 풀기') throw new Error(`시험 틀 — A 분리(${a.isolated}·숨김 ${hidA}·「${isoBtn()?.textContent}」)`);
  const B = await open('B');
  const isoB = a.isolated;
  a.select({ kind: 'node', index: 0 });
  const btnB = isoBtn()?.textContent ?? null;
  a.isolateSelection();
  const hidB = B.hiddenNodes.size + B.hiddenOutline.size;
  log.push(`A 숨김 ${hidA} → B 분리 켬 ${isoB} · B 단추 「${btnB}」 · B 첫 누름 뒤 분리 ${a.isolated}·숨김 ${hidB}`);
  const wrong: string[] = [];
  if (isoB) wrong.push('B를 열자마자 분리 켬');
  if (btnB !== '분리해서 보기') wrong.push(`B 분리 단추 「${btnB}」`);
  if (!a.isolated || hidB !== hidA) wrong.push(`B 첫 누름이 분리가 아님(분리 ${a.isolated}·숨김 ${hidB} — A ${hidA})`);
  a.isolateSelection();
  a.select(null);
  return wrong;
};

const FLOWS: [string, Flow][] = [
  ['최근 측정 기록', measureLogFlow],
  ['측정 띠 결과·안내', measureResultFlow],
  ['분리해서 보기 켬', isolateFlow],
];

describe('464차: 실제 앱 — 파일 A에서 만든 상태가 파일 B 화면에 남지 않는다', () => {
  beforeAll(async () => {
    // 앱이 기다리지 않고 받는 조각을 미리 받아 둔다(ci-guard 5 — sceneaxes462와 같은 묶음, 모두 맨 위 곁효과 없음)
    await (await import('../../src/app/panel')).loadPanelTabs();
    for (const m of [import('../../src/app/dimmarks'), import('../../src/app/release'), import('../../src/app/sample'), import('../../src/app/attrview')]) await m;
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
    localStorage.clear();
    undo.push(() => localStorage.clear());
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
    a.setPanelOpen(true);
    // 측정 도구 조각(처음 켤 때 받음)을 먼저 받아 둔다 — 받기 전 켬은 바람만 남는다(measureFirstUse)
    expect(await a.ensureMeasureTool()).toBeTruthy();
  });

  afterAll(() => {
    a?.closeNotice();
    a?.measureTool?.dispose();
    a?.viewer?.dispose();
    document.body.innerHTML = '';
    history.replaceState(null, '', '/');
    for (const f of undo.reverse()) f();
    vi.unstubAllGlobals();
  });

  it.each(FLOWS)('%s: A에서 만든 상태가 B에 남지 않음', async (name, flow) => {
    const errs = uncaught.length;
    const log: string[] = [];
    const wrong = await flow(log);
    console.info(`새문서464 | ${name} | ${log.join(' | ')}`);
    expect(uncaught.slice(errs)).toEqual([]);
    expect(wrong, `${name}: 파일 A의 상태가 파일 B에 남음`).toEqual([]);
  });
});
