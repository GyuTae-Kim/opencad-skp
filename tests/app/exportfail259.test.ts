// @vitest-environment jsdom
/**
 * 259차: 내보내기·복사·공유·전체 화면 실패 견딤 감사(STEP 257차와 같은 주제 — 258차 저장소 실패의 짝, 기능 쪽 견딤).
 * 기준: 그림 저장 상자(PNG 저장·공유·인쇄)·측정 결과 글 복사·전체 화면을 눌렀는데 브라우저가 거절하거나 실패해도 앱은
 * (가) 잡히지 않은 예외·약속 거부가 없고, (나) 이미 있는 실패 알림(「그림을 저장하지 못했습니다」·「복사하지 못했습니다」·「… 파일을 열지 못했습니다」)으로 알리며
 *     실패 때 성공 알림이 뜨지 않고(공유 창을 사용자가 닫은 AbortError는 알림 없이 조용히), (다) 「그림 만드는 중…」·누른 버튼 막음이 남지 않아 다시 누를 수 있고
 *     그림 저장 상자는 닫히거나 다시 쓸 수 있으며, (라) 내보내기 통계(trackExport — 상자의 track)는 성공했을 때만 남고,
 *     (마) 만든 임시 주소(URL.createObjectURL)는 쓴 뒤 거둔다(실패 길 포함).
 * (ㄱ) 소스 글: src에서 그림 만들기·복사·공유·전체 화면·임시 주소·통계에 닿는 코드 줄을 파일마다 표(.runtime/r259/progress.md)와 견주고(표 밖에 새 자리가 생기면 실패),
 *     임시 주소를 만드는 파일마다 거두는 부름이 있는지, 전체 화면 부름마다 거부를 받는지, 고친 줄 넷이 있는지 본다.
 * (ㄴ) 실제 앱(SkpViewerApp.mount + 실제 코어 뷰어 — 캔버스 그리기 문맥만 가짜 WebGL2, 해석 워커는 같은 스레드 — storagefail258 꼴)에서 버튼을 눌러 본다:
 *     그림 저장 — 코어 toBlob 거절·던짐·null, 2배 크기에서 거절(화소 비율 되돌림), 캔버스 toBlob null·던짐, 내려받기·인쇄의 createObjectURL 던짐,
 *     공유 AbortError·NotAllowedError·TypeError와 성공·PNG 저장 성공(대조), 복사 — 클립보드 API 없음·writeText NotAllowedError·execCommand false·없음·던짐,
 *     전체 화면 — requestFullscreen·exitFullscreen 거부, 문서 그림 주소 — 열 때 createObjectURL이 중간에 던짐, 다시 칠한 견본 주소(release.ts) — createObjectURL 던짐.
 *     큰 캔버스는 만들지 않는다(실패는 모두 가짜). 경우마다 가짜를 원래대로 돌린다.
 */
import { readFileSync, readdirSync } from 'node:fs';
import { resolve, sep } from 'node:path';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { FakeGL, fake2d } from '../fakegl/fakegl';
import { SAMPLE_NAME, sampleSkpBytes } from '../../src/app/sample';
import { tapeResult } from '../../src/app/measure';
import { swapSwatches } from '../../src/app/release';
import { SkpViewerApp } from '../../src/app/app';
import type { DocImages, SkpDoc } from '../../src/app/doc';

// ───────────────────────── (ㄱ) 소스 글 ─────────────────────────

const SRC = resolve(__dirname, '../../src');
const read = (f: string): string => readFileSync(resolve(SRC, f), 'utf8');
/** 그림 만들기·복사·공유·전체 화면·임시 주소·통계에 닿는 줄(리드 셈 grep과 같은 꼴) */
const SITE = /toBlob\(|convertToBlob\(|clipboard\.|execCommand\(|navigator\.share|requestFullscreen|createObjectURL|revokeObjectURL|trackExport\(|\.download =/;
/** progress.md 표의 자리: 파일마다 닿는 코드 줄 수(주석 줄 빼고) */
const SITES: Record<string, number> = {
  // 589차 조립 그림의 인쇄: 코어 toBlob(거절하면 run이 받아 묶음 안 role=alert에 「그림을 만들지 못했습니다」)·주소 만들기·인쇄 쪽을 걷을 때 풀기
  'app/apartview.ts': 3,
  // 문서 그림 주소 만들기(makeUrl)·그림 저장 상자 통계·전체 화면·문서 그림 주소 풀기, 유입 ④-2 공유용 HTML 통계(trackExport('html') — 내려받기는 exporter.ts downloadBlob),
  // 558차 컴포넌트 목록 CSV 통계(trackExport('csv') — 내려받기는 같은 downloadBlob)
  // 559차 3D 파일 저장 통계(trackExport('stl'·'obj') — 내려받기는 같은 downloadBlob)
  // 600차 도면 한 벌 통계(trackExport — 내려받기는 같은 downloadBlob, 인쇄는 printPages)
  'app/app.ts': 8,
  // 클립보드 API 쓰기·숨긴 글 칸 execCommand
  'app/clipboard.ts': 2,
  // 문서 그림 주소를 만들다 던지면 만든 주소 풀기(259차)
  'app/doc.ts': 1,
  // 561차 +2: 축척이 있는 인쇄의 코어 toBlob(renderPaper — 던지거나 거절하면 같은 catch)과 한 쪽 캔버스 toBlob(null이면 Error)
  // 코어 toBlob·덧그림 SVG 주소 만들기·풀기·캔버스 toBlob·공유 되는지·내려받기 주소·이름·풀기·인쇄 주소·풀기·공유
  'app/exporter.ts': 13,
  // 559차 3D 파일 저장 창: 공유 되는지·공유(거부 AbortError는 조용히, 그 밖은 알림 — 닫은 창이면 알리지 않음)
  'app/exportmesh.ts': 2,
  // 600차 음영 그림: 코어 toBlob과 오려 낸 캔버스 toBlob(null이면 Error — 둘 다 「도면을 그리지 못했습니다」)
  'app/sheetshot.ts': 2,
  // 600차 음영 그림의 주소 만들기 · 풀기(인쇄한 뒤나, 인쇄하지 못했을 때)
  'app/sheetsview.ts': 2,
  // 605차 견적서의 로고: 고른 그림의 임시 주소 만들기 · 풀기(읽지 못하면 「그림 파일을 읽지 못했습니다.」)
  'app/quoteview.ts': 2,
  // 615차 제안서: 3D 보기를 찍는 코어 toBlob(실패는 부르는 쪽의 catch — 「제안서를 만들지 못했습니다.」), 더한 방향과 종이의 그림 주소 만들기 · 풀기(빼거나 다시 찾을 때, 인쇄한 뒤나 인쇄하지 못했을 때)
  'app/finishstand.ts': 1,
  // 616차: 넣은 그림을 줄이는 동안의 주소 만들기 · 풀기(finally). 읽지 못하면 부르는 쪽이 「그림 파일을 읽지 못했습니다.」
  'app/finishpics.ts': 2,
  'app/proposalview.ts': 6,
  // 견본 주소 만들기 되는지·만들기·앞 주소 풀기
  'app/release.ts': 3,
  // SKP STL 변환 쪽(convert/tool.ts): 내려받기 주소 만들기·4초 뒤 풀기(saveBlob — 앱 exporter.ts downloadBlob과 같은 길), 통계 하나(track — 파일 하나·ZIP이 함께, 558차)
  'convert/tool.ts': 3,
  // 558차 GLB 무늬를 PNG로(convertToBlob — 실패는 그 재질만 평균색 + 알림 줄, 메모리 부족은 그 파일 실패)
  // 559차 거칠기·금속 그림을 한 장으로 묶기(convertToBlob — 실패는 그 그림만 빼고 알림 줄)
  'convert/glbjob.ts': 2,
  // 워커 견본 PNG(convertToBlob — 실패는 견본 없음)
  'worker/textures.ts': 1,
};
const isComment = (t: string): boolean => t.startsWith('*') || t.startsWith('/*') || t.startsWith('//');

describe('259차: 내보내기·복사·공유·전체 화면 자리(소스 글)', () => {
  it('닿는 코드 줄은 표의 파일·수 그대로이고, 임시 주소를 만드는 파일은 거두며, 전체 화면 부름은 거부를 받고, 고친 줄 넷이 있다', () => {
    const files = (readdirSync(SRC, { recursive: true }) as string[]).filter((f) => f.endsWith('.ts')).map((f) => f.split(sep).join('/'));
    const found: Record<string, number> = {};
    for (const f of files)
      for (const line of read(f).split('\n')) if (!isComment(line.trim()) && SITE.test(line)) found[f] = (found[f] ?? 0) + 1;
    expect(found).toEqual(SITES);
    // (마) 임시 주소를 만드는 파일마다 거두는 부름이 있다
    for (const f of Object.keys(found)) if (read(f).includes('URL.createObjectURL(')) expect(read(f), f).toContain('URL.revokeObjectURL(');
    // (가) 전체 화면 켜고 끄기는 약속 거부를 받는다(iOS Safari 등 — void로 버리면 잡히지 않은 거부)
    const fs = read('app/app.ts').split('\n').filter((l) => /(?:request|exit)Fullscreen\?\.\(/.test(l));
    expect(fs).toHaveLength(2);
    expect(fs.filter((l) => !l.includes('.catch(() => {})'))).toEqual([]);
    // 고친 줄: 공유 창을 닫으면 통계 없이 끝냄 · 숨긴 글 칸은 finally에서 지움 · 문서 그림 주소를 만들다 던지면 만든 주소를 풂 · 견본 주소를 만들지 못하면 원래 견본
    expect(read('app/exporter.ts')).toMatch(/if \(why !== 'AbortError'\) throw e;\n(?:\s*\/\/.*\n)*\s*status\.textContent = '';\n\s*return;\n/);
    expect(read('app/clipboard.ts')).toMatch(/\} finally \{\n(?:\s*\/\/.*\n)*\s*ta\.remove\(\);\n/);
    expect(read('app/doc.ts')).toMatch(/\} catch \(e\) \{\n(?:\s*\/\/.*\n)*\s*for \(const u of urls\) URL\.revokeObjectURL\(u\);\n\s*throw e;\n/);
    expect(read('app/release.ts')).toMatch(/try \{\n\s*url = URL\.createObjectURL\(blob\);\n\s*\} catch \{\n(?:\s*\/\/.*\n)*\s*return false;\n/);
  });
});

// ───────────────────────── 해석 워커를 같은 스레드에서(storagefail258 꼴) ─────────────────────────

/** 지금 해석 워커(ParseClient가 만든 것 — 끝내면 null) */
let current: FakeParseWorker | null = null;
/** 워커 쪽 self 흉내: 워커 모듈이 onmessage를 달고 postMessage로 답한다 */
const scope = {
  onmessage: null as ((ev: MessageEvent) => unknown) | null,
  postMessage(data: unknown): void {
    const w = current;
    if (w) setTimeout(() => w.deliver(data), 0);
  },
};
/** 해석 워커 흉내(같은 스레드). 풀기·지문 워커는 만들지 못한다(해석기가 같은 스레드에서 푼다) */
class FakeParseWorker {
  onmessage: ((ev: MessageEvent) => void) | null = null;
  onerror: ((ev: ErrorEvent) => void) | null = null;
  private dead = false;
  constructor(url: URL | string) {
    if (!String(url).includes('parse.worker')) throw new Error('이 시험은 해석 워커만 흉내 낸다');
    current = this;
  }
  postMessage(data: unknown): void {
    if (this.dead) return;
    setTimeout(() => void scope.onmessage?.({ data } as MessageEvent), 0);
  }
  deliver(data: unknown): void {
    if (!this.dead) this.onmessage?.({ data } as MessageEvent);
  }
  terminate(): void {
    this.dead = true;
    if (current === this) current = null;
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

// ───────────────────────── 가짜(임시 주소·그림 풀기·캔버스 toBlob·공유·클립보드·전체 화면) ─────────────────────────

/** 임시 주소: 만든 것·거둔 것을 적고, failFrom번째 부름부터 던진다(메모리) */
const urls = { n: 0, failFrom: Infinity, made: [] as string[], revoked: new Set<string>() };
const resetUrls = (): void => {
  urls.failFrom = Infinity;
  urls.made = [];
};
/** 만든 뒤 거두지 않은 임시 주소 */
const leftUrls = (): string[] => urls.made.filter((u) => !urls.revoked.has(u));

/** 캔버스 toBlob(jsdom에는 없다 — 그림 바이트), 'null'이면 그림을 주지 않음, { error }면 던짐(jsdom DOMException은 Error가 아니라 감싼다) */
let canvasBlob: 'ok' | 'null' | { error: unknown } = 'ok';
/** 공유 결과(성공이면 null) */
let shareFail: Error | null = null;
let shares = 0;

/** 시험에서 부르는 앱 안쪽 */
interface Inner {
  doc: SkpDoc | null;
  viewer: ({ dispose(): void } & Record<string, unknown>) | null;
  measureTool: { dispose(): void } | null;
  busy: boolean;
  parsingSeq: number;
  exportDialog: { isOpen: boolean } | null;
  measureLog: unknown[];
  panel: { refreshSelection(): void };
  els: { busy: HTMLElement; start: HTMLElement; notice: HTMLElement; moreBtn: HTMLButtonElement };
  ensureViewer(): Promise<boolean>;
  openFile(file: File): Promise<void>;
  closeNotice(): void;
  closeMenu(): void;
}

const SAMPLE = sampleSkpBytes();
const undo: (() => void)[] = [];
/** 잡히지 않은 예외·약속 거부(process·창) */
const uncaught: string[] = [];
let app: Inner;

/** (다) 여는 중 덮개·해석 표시가 남지 않음 */
const idle = (a: Inner, what: string): void => void expect.soft([a.els.busy.hidden, a.busy, a.parsingSeq], `${what} — 여는 중 덮개·해석 표시가 남지 않음`).toEqual([true, false, 0]);

/** 알림 상자: [보이는가, 보이는 글](닫으면 글은 남지만 숨는다) */
const notice = (a: Inner): [boolean, string] => (a.els.notice.hidden ? [false, ''] : [true, a.els.notice.textContent ?? '']);

/** 그림 저장 상자와 그 안 버튼 */
const dialogEl = (): HTMLElement | null => document.querySelector<HTMLElement>('.export-dialog');
const dialogBtn = (label: string): HTMLButtonElement => {
  const b = [...(dialogEl()?.querySelectorAll<HTMLButtonElement>('.ex-acts button') ?? [])].find((x) => (x.textContent ?? '').includes(label));
  expect(b, `그림 저장 상자의 「${label}」 버튼`).toBeTruthy();
  return b!;
};

/** 통계: 상자가 성공했다고 알린 갈래(host.track — 앱은 trackExport로 넘긴다) */
const tracked: string[] = [];

/** 도구 막대 「그림 저장」 버튼을 눌러 상자를 연다(처음에는 그림 저장 조각을 받는다) */
async function openDialog(a: Inner): Promise<void> {
  const b = document.querySelector<HTMLButtonElement>('button.tbtn[aria-label="그림 저장"]');
  expect(b, '도구 막대 「그림 저장」 버튼').toBeTruthy();
  b!.click();
  await until(() => !!dialogEl(), '그림 저장 상자가 열리기를');
  // 통계: 상자에 넘긴 host.track을 감싸 적는다(앱이 넘긴 trackExport는 그대로 부른다)
  const host = (a.exportDialog as unknown as { host: { track(kind: string): void; wrapped?: true } }).host;
  if (!host.wrapped) {
    const orig = host.track.bind(host);
    host.track = (kind: string) => {
      tracked.push(kind);
      orig(kind);
    };
    host.wrapped = true;
  }
  await settle();
}

/** 상자 버튼을 누르고 끝날 때까지(누르는 동안 막고 끝나면 푼다) */
async function press(label: string, what: string): Promise<HTMLButtonElement> {
  const b = dialogBtn(label);
  b.click();
  expect.soft(b.disabled, `${what} — 누르는 동안 그 버튼을 막음`).toBe(true);
  await until(() => !b.disabled, `${what} 끝나기를`);
  await settle();
  return b;
}

/** 실패한 그림 저장: (나) 이미 있는 알림 · (다) 상자 그대로·버튼 풀림·「그림 만드는 중…」 없음 · (라) 통계 없음 · (마) 남은 주소 없음 */
function expectExportFailed(a: Inner, b: HTMLButtonElement, what: string, detail?: string): void {
  const [shown, text] = notice(a);
  expect.soft([shown, a.els.notice.getAttribute('role'), text.includes('그림을 저장하지 못했습니다')], `${what} (나) 알림(${text})`).toEqual([true, 'alert', true]);
  if (detail) expect.soft(text, `${what} (나) 알림의 까닭`).toContain(detail);
  const box = dialogEl();
  const acts = [...(box?.querySelectorAll<HTMLButtonElement>('.ex-acts button') ?? [])];
  expect.soft(
    [!!box && box === b.closest('.export-dialog'), app.exportDialog?.isOpen, b.disabled, acts.filter((x) => x.disabled).length, box?.querySelector('.ex-status')?.textContent],
    `${what} (다) 상자는 그대로 열려 다시 누를 수 있음`,
  ).toEqual([true, true, false, 0, '']);
  expect.soft(tracked, `${what} (라) 통계 없음`).toEqual([]);
  expect.soft(leftUrls(), `${what} (마) 거두지 않은 임시 주소 없음`).toEqual([]);
}

/** 경우 사이: 알림·통계·주소 기록·가짜를 비운다 */
function clear(a: Inner): void {
  a.closeNotice();
  tracked.length = 0;
  resetUrls();
  canvasBlob = 'ok';
  shareFail = null;
  delete a.viewer!.toBlob;
}

/** 패널 아래 띠 「최근 측정」의 「모두 복사」 버튼을 눌러 그 알림 글을 돌려준다 */
async function copyAll(a: Inner, what: string): Promise<string> {
  a.closeNotice();
  const b = [...document.querySelectorAll<HTMLButtonElement>('details.measure-history .pbar button')].find((x) => x.textContent === '모두 복사');
  expect(b, `${what} 「모두 복사」 버튼`).toBeTruthy();
  b!.click();
  await until(() => !a.els.notice.hidden, `${what} 복사 결과 알림을`);
  await settle();
  expect.soft(document.querySelectorAll('textarea').length, `${what} (다) 숨긴 글 칸이 남지 않음`).toBe(0);
  return a.els.notice.textContent ?? '';
}

/** 「보기 설정」 메뉴의 「전체 화면」 항목(없으면 null) */
function fullscreenItem(a: Inner): HTMLButtonElement | null {
  a.els.moreBtn.click();
  return [...document.querySelectorAll<HTMLButtonElement>('.menu .menu-item')].find((x) => x.textContent?.includes('전체 화면')) ?? null;
}

describe('259차: 실제 앱 — 그림 저장·공유·복사·전체 화면이 실패해도 알리고 다시 누를 수 있으며 성공만 통계에 남는다', () => {
  beforeAll(async () => {
    // 앱이 기다리지 않고 받는 조각(탭 몸통·측정 도구·치수 끝 표시·문맥 복구·예제 만들기·속성 사전 칸·그림 저장)을 미리 받아 둔다(ci-guard 5 — 모두 맨 위 곁효과 없음)
    await (await import('../../src/app/panel')).loadPanelTabs();
    for (const m of [import('../../src/app/dimmarks'), import('../../src/app/attrview'), import('../../src/app/exporter')]) await m;
    // 해석 워커 모듈: 맨 위에서 self를 쥐므로(const ctx = self) 불러오는 동안만 self를 흉내 칸으로
    const selfDesc = Object.getOwnPropertyDescriptor(globalThis, 'self');
    Object.defineProperty(globalThis, 'self', { value: scope, configurable: true, writable: true });
    try {
      await import('../../src/worker/parse.worker');
    } finally {
      if (selfDesc) Object.defineProperty(globalThis, 'self', selfDesc);
      else Reflect.deleteProperty(globalThis, 'self');
    }
    expect(typeof scope.onmessage).toBe('function');
    vi.stubGlobal('Worker', FakeParseWorker);
    // jsdom Blob에는 arrayBuffer가 없다(해석기가 읽는다 — FileReader로)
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
    // 임시 주소(jsdom에 없다 — 문서의 견본·미리보기, 그림 저장): 만든 것·거둔 것을 적는다
    const u = URL as unknown as Record<string, unknown>;
    const saved = [u.createObjectURL, u.revokeObjectURL];
    u.createObjectURL = (): string => {
      if (++urls.n >= urls.failFrom) throw new RangeError('Out of memory');
      const url = `blob:r259/${urls.n}`;
      urls.made.push(url);
      return url;
    };
    u.revokeObjectURL = (url: string): void => void urls.revoked.add(url);
    undo.push(() => ([u.createObjectURL, u.revokeObjectURL] = saved));
    // ResizeObserver·matchMedia(jsdom에 없다 — 코어 뷰어·덧그림 층·앱 미디어 질의; 넓은 화면·시스템 설정은 밝게)
    vi.stubGlobal(
      'ResizeObserver',
      class {
        observe(): void {}
        unobserve(): void {}
        disconnect(): void {}
      },
    );
    vi.stubGlobal('matchMedia', (media: string) => ({ matches: false, media, onchange: null, addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {}, dispatchEvent: () => true }));
    // 캔버스 그리기 문맥: webgl2는 가짜 WebGL2(캔버스마다 하나), 2d는 가짜 2D(뷰 큐브·그림 저장 합치기)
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
    // 잡히지 않은 예외·약속 거부를 모은다(vitest도 따로 잡아 실행을 실패로 한다)
    const onRejection = (r: unknown): void => void uncaught.push(`약속 거부: ${String(r)}`);
    const onException = (e: unknown): void => void uncaught.push(`예외: ${String(e)}`);
    const onWinError = (e: ErrorEvent): void => void uncaught.push(`창 오류: ${String(e.error ?? e.message)}`);
    const onWinRejection = (e: PromiseRejectionEvent): void => void uncaught.push(`창 약속 거부: ${String(e.reason)}`);
    process.on('unhandledRejection', onRejection);
    process.on('uncaughtException', onException);
    window.addEventListener('error', onWinError);
    window.addEventListener('unhandledrejection', onWinRejection);
    undo.push(() => {
      process.off('unhandledRejection', onRejection);
      process.off('uncaughtException', onException);
      window.removeEventListener('error', onWinError);
      window.removeEventListener('unhandledrejection', onWinRejection);
    });
    // 앱을 세우고 예제를 연다(처음 화면 「예제 열기」 버튼)
    history.replaceState(null, '', '/opencad-skp/');
    const root = document.body.appendChild(document.createElement('div'));
    root.id = 'app';
    const s = new SkpViewerApp(root);
    s.mount();
    app = s as unknown as Inner;
    expect(await app.ensureViewer()).toBe(true);
    await until(() => !!app.measureTool, '측정 도구를 만드는 중');
    await settle();
    const b = [...app.els.start.querySelectorAll('button')].find((x) => (x.textContent ?? '').trim() === '예제 열기');
    b!.click();
    await until(() => !!app.doc && !app.busy, '예제를 여는 중');
    await settle();
    expect(app.doc?.name).toBe(SAMPLE_NAME);
  });
  afterAll(() => {
    app?.measureTool?.dispose();
    app?.viewer?.dispose();
    document.body.innerHTML = '';
    history.replaceState(null, '', '/');
    for (const f of undo.splice(0).reverse()) f();
    vi.unstubAllGlobals();
  });

  it('그림 저장 — 코어·캔버스 toBlob 거절·던짐·null, 2배 크기, 내려받기·인쇄 주소 던짐, 공유 거절·취소: 알리고 상자·버튼이 다시 쓰이며 성공만 통계, 주소는 거둔다', async () => {
    const a = app;
    const errs = uncaught.length;
    const v = a.viewer!;
    // 그림 풀기(jsdom에 없다): Blob이 아니면 브라우저처럼 TypeError로 거절
    const bitmap = Object.getOwnPropertyDescriptor(globalThis, 'createImageBitmap');
    Object.defineProperty(globalThis, 'createImageBitmap', {
      configurable: true,
      writable: true,
      value: async (src: unknown) => {
        if (!(src instanceof Blob)) throw new TypeError("Failed to execute 'createImageBitmap': The provided value is not of type 'Blob'");
        return { width: 4, height: 3, close() {} };
      },
    });
    const toBlob = HTMLCanvasElement.prototype.toBlob;
    HTMLCanvasElement.prototype.toBlob = function (this: HTMLCanvasElement, cb: BlobCallback) {
      if (typeof canvasBlob === 'object') throw canvasBlob.error;
      const out = canvasBlob === 'null' ? null : new Blob([new Uint8Array(8)], { type: 'image/png' });
      setTimeout(() => cb(out), 0);
    } as typeof toBlob;
    // 공유(Web Share Level 2 — 파일을 받는 브라우저): 상자를 열 때 「공유」 버튼을 넣는다
    const nav = navigator as unknown as Record<string, unknown>;
    Object.defineProperty(nav, 'canShare', { configurable: true, value: () => true });
    Object.defineProperty(nav, 'share', {
      configurable: true,
      value: async () => {
        shares++;
        if (shareFail) throw shareFail;
      },
    });
    // 내려받기: a[download] 누르기를 적는다(jsdom은 옮겨 가지 못한다)
    const click = HTMLAnchorElement.prototype.click;
    const downloads: { name: string; href: string }[] = [];
    HTMLAnchorElement.prototype.click = function (this: HTMLAnchorElement) {
      downloads.push({ name: this.download, href: this.href });
    };
    try {
      await openDialog(a);
      clear(a);
      // 코어 toBlob 거절(문맥을 잃은 동안 — 코어 0.114.0 글)
      v.toBlob = () => Promise.reject(new Error('3D 보기 문맥이 없어 그림을 만들 수 없습니다'));
      expectExportFailed(a, await press('PNG 저장', '코어 toBlob 거절'), '코어 toBlob 거절', '3D 보기 문맥이 없어 그림을 만들 수 없습니다');
      clear(a);
      // 코어 toBlob이 곧바로 던짐(그리기 문맥을 얻지 못함 등)
      v.toBlob = () => {
        throw new TypeError("Cannot read properties of null (reading 'drawImage')");
      };
      expectExportFailed(a, await press('PNG 저장', '코어 toBlob 던짐'), '코어 toBlob 던짐');
      clear(a);
      // 코어 toBlob이 그림 없이(null) 끝남 → 그림 풀기 TypeError
      v.toBlob = () => Promise.resolve(null);
      expectExportFailed(a, await press('PNG 저장', '코어 toBlob null'), '코어 toBlob null');
      clear(a);
      // 2배 크기(배율을 키운 내보내기 — 휴대폰 캔버스 한도에서 흔함)에서 거절: 화소 비율을 되돌린다
      const ratio = window.devicePixelRatio;
      const seen: number[] = [];
      v.toBlob = () => {
        seen.push(window.devicePixelRatio);
        return Promise.reject(new Error('그림을 만들지 못했습니다'));
      };
      const radios = [...(dialogEl()?.querySelectorAll<HTMLInputElement>('input[name="export-size"]') ?? [])];
      expect(radios).toHaveLength(2);
      radios[1]!.click();
      expectExportFailed(a, await press('PNG 저장', '2배 크기 거절'), '2배 크기 거절', '그림을 만들지 못했습니다');
      expect.soft([seen, window.devicePixelRatio], '2배 크기 거절 — 그리는 동안만 2, 끝나면 되돌림').toEqual([[2], ratio]);
      radios[0]!.click();
      clear(a);
      // 캔버스 toBlob null(합친 캔버스가 너무 큼 — 넓이 한도)
      canvasBlob = 'null';
      expectExportFailed(a, await press('PNG 저장', '캔버스 toBlob null'), '캔버스 toBlob null', '그림을 만들지 못했습니다');
      clear(a);
      // 캔버스 toBlob 던짐(더럽혀진 캔버스 — SecurityError)
      canvasBlob = { error: new DOMException('Tainted canvases may not be exported.', 'SecurityError') };
      expectExportFailed(a, await press('PNG 저장', '캔버스 toBlob 던짐'), '캔버스 toBlob 던짐');
      clear(a);
      // 내려받기 주소를 만들지 못함(메모리): 내려받기 고리가 남지 않음
      v.toBlob = () => Promise.resolve(new Blob([new Uint8Array(8)], { type: 'image/png' }));
      urls.failFrom = urls.n + 1;
      expectExportFailed(a, await press('PNG 저장', '내려받기 주소 던짐'), '내려받기 주소 던짐', 'Out of memory');
      expect.soft([downloads.length, document.querySelectorAll('a[download]').length], '내려받기 주소 던짐 — 내려받지 않음·고리 없음').toEqual([0, 0]);
      clear(a);
      // 인쇄 주소를 만들지 못함: 인쇄 쪽이 남지 않음
      v.toBlob = () => Promise.resolve(new Blob([new Uint8Array(8)], { type: 'image/png' }));
      urls.failFrom = urls.n + 1;
      expectExportFailed(a, await press('인쇄', '인쇄 주소 던짐'), '인쇄 주소 던짐', 'Out of memory');
      expect.soft(document.querySelectorAll('.print-sheet').length, '인쇄 주소 던짐 — 인쇄 쪽 없음').toBe(0);
      clear(a);
      // 공유: 사용자가 공유 창을 닫음(AbortError) — 알림 없이 조용히, 통계 없음, 상자 그대로
      v.toBlob = () => Promise.resolve(new Blob([new Uint8Array(8)], { type: 'image/png' }));
      shareFail = new DOMException('Share canceled', 'AbortError');
      const before = shares;
      const sb = await press('공유', '공유 취소');
      expect.soft(shares - before, '공유 취소 — 공유 창을 한 번 엶').toBe(1);
      expect.soft(notice(a), '공유 취소 (나) 알림 없이 조용히').toEqual([false, '']);
      expect.soft([app.exportDialog?.isOpen, sb.disabled, dialogEl()?.querySelector('.ex-status')?.textContent], '공유 취소 (다) 상자 그대로·버튼 풀림').toEqual([true, false, '']);
      expect.soft(tracked, '공유 취소 (라) 통계 없음(공유하지 않았다)').toEqual([]);
      expect.soft(leftUrls(), '공유 취소 (마)').toEqual([]);
      clear(a);
      // 나눌 수 없는 파일(TypeError)
      v.toBlob = () => Promise.resolve(new Blob([new Uint8Array(8)], { type: 'image/png' }));
      shareFail = new TypeError('Failed to share: files cannot be shared');
      expectExportFailed(a, await press('공유', '공유 TypeError'), '공유 TypeError');
      clear(a);
      // 508차 거절(NotAllowedError — 그림을 만드는 사이 누름 시간이 지남): 실패가 아니라 한 번 더 누르라고 알리고, 그 누름은 다시 만들지 않고 곧바로 공유 창을 연다
      const denied = new DOMException('Must be handling a user gesture to perform a share request.', 'NotAllowedError');
      let made = 0;
      v.toBlob = () => (made++, Promise.resolve(new Blob([new Uint8Array(8)], { type: 'image/png' })));
      const status = (): string | null | undefined => dialogEl()?.querySelector('.ex-status')?.textContent;
      const again = '그림이 준비되었습니다. "공유"를 한 번 더 누르세요.';
      shareFail = denied;
      const nb = await press('공유', '공유 거절 첫 번째');
      expect.soft([status(), notice(a)[0], nb.disabled, app.exportDialog?.isOpen, made, tracked], '공유 거절 — 알림 대신 한 번 더 누르라고').toEqual([again, false, false, true, 1, []]);
      shareFail = null;
      await press('공유', '공유 거절 뒤 한 번 더');
      expect.soft([status(), notice(a)[0], made, tracked], '한 번 더 — 만들어 둔 그림으로 공유').toEqual(['', false, 1, ['share']]);
      clear(a);
      // 보기·선택이 바뀌었으면 만들어 둔 것을 쓰지 않는다
      v.toBlob = () => (made++, Promise.resolve(new Blob([new Uint8Array(8)], { type: 'image/png' })));
      shareFail = denied;
      made = 0;
      await press('공유', '공유 거절 — 선택 바꾸기 전');
      const notes = dialogEl()!.querySelector<HTMLInputElement>('input[type=checkbox]:checked')!;
      notes.click();
      await press('공유', '공유 거절 — 선택 바꾼 뒤');
      expect.soft([status(), made], '선택을 바꾸면 새로 만든다').toEqual([again, 2]);
      // 곧바로 열어도 거절이면 브라우저 정책 — 날 영어 글 대신 다음 할 일을 알린다
      expectExportFailed(a, await press('공유', '공유 막힘'), '공유 막힘', '브라우저가 공유를 막았습니다. "PNG 저장"으로 저장한 뒤 그 파일을 공유하세요.');
      expect.soft(made, '공유 막힘 — 다시 만들지 않음').toBe(2);
      notes.click();
      clear(a);
      // 대조: 공유 성공 — 통계 share, 상자는 그대로(다른 앱으로도 보낼 수 있게)
      v.toBlob = () => Promise.resolve(new Blob([new Uint8Array(8)], { type: 'image/png' }));
      await press('공유', '공유 성공');
      expect.soft([tracked, notice(a)[0], app.exportDialog?.isOpen], '공유 성공 — 통계 share·알림 없음·상자 그대로').toEqual([['share'], false, true]);
      clear(a);
      // 대조: PNG 저장 성공 — 내려받기 한 번·통계 png·상자 닫힘, 내려받기 주소는 4초 뒤 거둔다
      v.toBlob = () => Promise.resolve(new Blob([new Uint8Array(8)], { type: 'image/png' }));
      const timers = vi.spyOn(globalThis, 'setTimeout');
      try {
        await press('PNG 저장', 'PNG 저장 성공');
        expect.soft([downloads.length, downloads[0]?.name.endsWith('.png'), tracked, notice(a)[0], app.exportDialog?.isOpen, dialogEl()], 'PNG 저장 성공').toEqual([1, true, ['png'], false, false, null]);
        const later = timers.mock.calls.flatMap((c, i) => (c[1] === 4000 ? [i] : []));
        expect.soft(later.length, 'PNG 저장 성공 (마) 4초 뒤 거두기 하나').toBe(1);
        expect.soft([leftUrls(), downloads[0]?.href], 'PNG 저장 성공 — 거두기 전에는 내려받기 주소 하나').toEqual([[downloads[0]?.href], downloads[0]?.href]);
        // 4초를 기다리지 않고 그 거두기를 부르고, 진짜 시계는 끈다(가짜 주소를 되돌린 뒤 돌지 않게)
        for (const i of later) {
          (timers.mock.calls[i]![0] as unknown as () => void)();
          clearTimeout(timers.mock.results[i]!.value as ReturnType<typeof setTimeout>);
        }
        expect.soft(leftUrls(), 'PNG 저장 성공 (마) 4초 뒤 거둠').toEqual([]);
      } finally {
        timers.mockRestore();
      }
      // 닫힌 상자는 다시 연다(같은 상자)
      clear(a);
      await openDialog(a);
      expect.soft([app.exportDialog?.isOpen, dialogBtn('PNG 저장').disabled], '다시 열기 — 상자를 다시 씀').toEqual([true, false]);
      (dialogEl()?.querySelector<HTMLButtonElement>('.ex-head button') ?? null)?.click();
      expect.soft(dialogEl(), '✕로 닫음').toBeNull();
    } finally {
      clear(a);
      HTMLAnchorElement.prototype.click = click;
      Reflect.deleteProperty(nav, 'share');
      Reflect.deleteProperty(nav, 'canShare');
      HTMLCanvasElement.prototype.toBlob = toBlob;
      if (bitmap) Object.defineProperty(globalThis, 'createImageBitmap', bitmap);
      else Reflect.deleteProperty(globalThis, 'createImageBitmap');
    }
    await settle();
    expect(uncaught.slice(errs), '(가) 잡히지 않은 예외·약속 거부 없음').toEqual([]);
  });

  it('복사 — 클립보드 API 없음·writeText 거절·execCommand false·없음·던짐: 실패는 「복사하지 못했습니다」만(성공 알림 없음), 숨긴 글 칸이 남지 않고 다시 누를 수 있다', async () => {
    const a = app;
    const errs = uncaught.length;
    // 패널 아래 띠 「최근 측정」에 결과 하나(줄자 1,000 mm)
    a.measureLog = [tapeResult([0, 0, 0], [1000, 0, 0])];
    a.panel.refreshSelection();
    await settle();
    const nav = navigator as unknown as Record<string, unknown>;
    const doc = document as unknown as Record<string, unknown>;
    const writeText = (fail: boolean): void =>
      void Object.defineProperty(nav, 'clipboard', {
        configurable: true,
        value: { writeText: async () => (fail ? Promise.reject(new DOMException('Write permission denied.', 'NotAllowedError')) : undefined) },
      });
    /** execCommand: 참·거짓을 돌려줌, { error }면 던짐(jsdom DOMException은 Error가 아니라 감싼다), null이면 없음 */
    const exec = (v: boolean | { error: unknown } | null): void => {
      if (v === null) Reflect.deleteProperty(doc, 'execCommand');
      else doc.execCommand = () => {
        if (typeof v === 'object') throw v.error;
        return v;
      };
    };
    const ok = (t: string, what: string): void => void expect.soft([t.includes('복사했습니다'), t.includes('복사하지 못했습니다')], `${what} — 「복사했습니다」(${t})`).toEqual([true, false]);
    const failed = (t: string, what: string): void => {
      expect.soft([t.includes('복사하지 못했습니다'), t.includes('복사했습니다'), a.els.notice.getAttribute('role')], `${what} (나) 「복사하지 못했습니다」만(${t})`).toEqual([true, false, 'alert']);
    };
    try {
      // 대조: 클립보드 API
      writeText(false);
      ok(await copyAll(a, '클립보드 API'), '클립보드 API');
      // 클립보드 API 없음(보안 맥락이 아님·iframe) + execCommand false
      Reflect.deleteProperty(nav, 'clipboard');
      exec(false);
      failed(await copyAll(a, 'API 없음·execCommand false'), 'API 없음·execCommand false');
      // writeText 거절(NotAllowedError) → 숨긴 글 칸으로 돌아가 됨
      writeText(true);
      exec(true);
      ok(await copyAll(a, 'writeText 거절·execCommand true'), 'writeText 거절·execCommand true');
      // writeText 거절 + execCommand false
      exec(false);
      failed(await copyAll(a, 'writeText 거절·execCommand false'), 'writeText 거절·execCommand false');
      // execCommand 없음(폐기 예정 API — jsdom처럼 없는 환경)
      Reflect.deleteProperty(nav, 'clipboard');
      exec(null);
      failed(await copyAll(a, 'API 없음·execCommand 없음'), 'API 없음·execCommand 없음');
      // execCommand 던짐(막힌 문맥 — SecurityError)
      exec({ error: new DOMException('execCommand denied', 'SecurityError') });
      failed(await copyAll(a, 'execCommand 던짐'), 'execCommand 던짐');
      // 다시 누르면 된다(막힘 없음)
      writeText(false);
      ok(await copyAll(a, '다시 누름'), '다시 누름');
    } finally {
      Reflect.deleteProperty(nav, 'clipboard');
      exec(null);
      a.closeNotice();
      a.measureLog = [];
      a.panel.refreshSelection();
    }
    await settle();
    expect(uncaught.slice(errs), '(가) 잡히지 않은 예외·약속 거부 없음').toEqual([]);
  });

  it('전체 화면 — requestFullscreen·exitFullscreen 거부: 잡히지 않은 거부 없이 메뉴 표시는 실제 상태 그대로, 다시 누를 수 있다', async () => {
    const a = app;
    const errs = uncaught.length;
    const d = document as unknown as Record<string, unknown>;
    const el = document.documentElement as unknown as Record<string, unknown>;
    let full: Element | null = null;
    const asks: string[] = [];
    Object.defineProperty(d, 'fullscreenEnabled', { configurable: true, get: () => true });
    Object.defineProperty(d, 'fullscreenElement', { configurable: true, get: () => full });
    el.requestFullscreen = () => {
      asks.push('request');
      return Promise.reject(new DOMException('Permissions check failed', 'NotAllowedError'));
    };
    d.exitFullscreen = () => {
      asks.push('exit');
      return Promise.reject(new TypeError('Not in fullscreen mode'));
    };
    try {
      for (const round of [1, 2]) {
        const item = fullscreenItem(a);
        expect.soft(item?.getAttribute('aria-checked'), `${round}번째 — 메뉴의 「전체 화면」은 꺼짐`).toBe('false');
        item?.click();
        await settle();
      }
      expect.soft(asks, '거부돼도 다시 누르면 다시 청함').toEqual(['request', 'request']);
      // 전체 화면인 동안 끄기 거부
      full = document.documentElement;
      const item = fullscreenItem(a);
      expect.soft(item?.getAttribute('aria-checked'), '전체 화면인 동안 — 켜짐').toBe('true');
      item?.click();
      await settle();
      expect.soft(asks.at(-1), '끄기를 청함').toBe('exit');
    } finally {
      a.closeMenu();
      Reflect.deleteProperty(d, 'fullscreenEnabled');
      Reflect.deleteProperty(d, 'fullscreenElement');
      Reflect.deleteProperty(el, 'requestFullscreen');
      Reflect.deleteProperty(d, 'exitFullscreen');
    }
    expect(uncaught.slice(errs), '(가) 잡히지 않은 예외·약속 거부 없음').toEqual([]);
  });

  it('문서 그림 주소 — 열 때 createObjectURL이 중간에 던지면(메모리) 알리고 앞 문서는 그대로, 만든 주소는 거두며 다시 열 수 있다', async () => {
    const a = app;
    const errs = uncaught.length;
    const prev = a.doc;
    try {
      resetUrls();
      // 셋째 주소부터 던짐(예제는 모형·재질 셋·컴포넌트·장면 둘의 그림 — 둘을 만든 뒤)
      urls.failFrom = urls.n + 3;
      await a.openFile(new File([SAMPLE as BlobPart], 'model.skp'));
      await settle();
      const [shown, text] = notice(a);
      expect.soft([shown, text.includes('model.skp'), text.includes('파일을 열지 못했습니다')], `(나) 열기 실패 알림(${text})`).toEqual([true, true, true]);
      expect.soft(a.doc, '(나) 앞 문서는 그대로').toBe(prev);
      idle(a, '주소 던짐');
      expect.soft([urls.made.length, leftUrls()], '(마) 던지기 전에 만든 주소 둘을 거둠').toEqual([2, []]);
      // 다시 열면 열린다
      resetUrls();
      a.closeNotice();
      await a.openFile(new File([SAMPLE as BlobPart], 'model.skp'));
      await settle();
      expect.soft([a.doc?.name, notice(a)[0]], '다시 열기 — 열림·알림 없음').toEqual(['model.skp', false]);
      idle(a, '다시 열기');
    } finally {
      resetUrls();
      a.closeNotice();
    }
    expect(uncaught.slice(errs), '(가) 잡히지 않은 예외·약속 거부 없음').toEqual([]);
  });

  it('다시 칠한 견본 주소(release.ts swapSwatches) — createObjectURL이 던지면 원래 견본을 두고 던지지 않는다(손질 결과 주기가 잡히지 않은 거부로 끝나지 않게)', () => {
    const images = { materials: new Map([['잔디', { name: '잔디', url: 'blob:old' }]]), urls: ['blob:old'] } as unknown as DocImages;
    const png = [{ folder: '잔디', png: new Uint8Array(8) }];
    try {
      resetUrls();
      urls.failFrom = urls.n + 1;
      let n = -1;
      expect(() => (n = swapSwatches(images, png))).not.toThrow();
      expect([n, images.materials.get('잔디')?.url, images.urls, urls.revoked.has('blob:old')], '주소를 만들지 못하면 바꾸지 않음(원래 견본·주소 그대로)').toEqual([0, 'blob:old', ['blob:old'], false]);
      // 대조: 만들면 새 주소로 바꾸고 앞 주소는 거둔다
      resetUrls();
      n = swapSwatches(images, png);
      expect([n, images.materials.get('잔디')?.url === urls.made[0], images.urls, urls.revoked.has('blob:old')]).toEqual([1, true, [urls.made[0]], true]);
    } finally {
      resetUrls();
    }
  });
});
