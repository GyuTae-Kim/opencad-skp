// @vitest-environment jsdom
/**
 * 317차: 되돌리기 어려운 일·실수 회복 감사(NC 303차와 같은 주제). 휴대폰에서 옆 단추를 잘못 누른 한 번이 다시 만들 수 없는 사용자 자료
 * (최근 문서 — 이 브라우저에 저장한 파일 사본)를 말없이 지우지 않는지(.runtime/r317/progress.md 표 — 일 13, 어김 2).
 * 실제 앱(SkpViewerApp.mount + 실제 코어 뷰어 — 캔버스 문맥만 가짜 WebGL2)에서 최근 문서 저장소를 메모리 바탕(바이트 읽기 수를 셈)으로 바꿔
 * (가)·(다) ✕ 한 줄·「모두 지우기」를 한 번 누른 뒤 되돌리기가 있고 누르면 차례·크기·마지막 연 시각·바이트가 원래대로인지,
 * (나) 되돌리기 없이 시간이 지나면(10초 — 알림에 초점이 든 동안은 멈춤, WCAG 2.2.1 246차 꼴; 499차부터 24시간 한 번 — 20 Hour Exception) 지금처럼 사라지는지,
 * (다-2) 크기 합이 한 파일 한도(60 MB)를 넘는 「모두 지우기」는 바이트를 읽지 않고 되돌리기 없이 지금처럼 지우는지,
 * (다) 그 사이 다른 탭이 같은 문서를 다시 넣었으면 되돌리기가 그것을 덮지 않는지, (바) 못 지웠으면(258차 — 그대로) 줄이 남고 되돌리기가 저장소를 바꾸지 않는지,
 * 지킴 확인: 안내 모두 지우기는 되돌리면 저장(파일별 안내 기억)까지 돌아오는지, (마) 새 글이 네 사전에 있는지 본다.
 * 1초 셈은 setTimeout 감싸기로 모아 시험이 하나씩 울린다(그 밖 시계는 그대로). 어긴 것 목록 전체를 메시지로 낸다.
 * 파일 끝에 바꾼 프로토타입·가짜·전역을 되돌린다(공용 규칙 18·19번 — 남은 시계는 setupFiles도 비운다).
 */
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { FakeGL, fake2d } from '../fakegl/fakegl';
import { catalogs } from '../../site/i18n.mjs';
import { GUIDE_STORE_KEY } from '../../src/app/guidestore';
import { RecentStore, recentId, type RecentBackend, type RecentData, type RecentEntry } from '../../src/app/recent';
import { SkpViewerApp } from '../../src/app/app';

// ───────────────────────── 기다리기(공용 규칙 13번) ─────────────────────────

/** DOM이 매크로 작업 네 차례 잇달아 조용할 때까지, 마감 5초(storagefail292 꼴) */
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

/** 조건이 설 때까지(마감 5초). 서지 않으면 false */
async function until(ok: () => boolean): Promise<boolean> {
  try {
    await vi.waitFor(
      () => {
        if (!ok()) throw new Error('아직');
      },
      { timeout: 5_000, interval: 5 },
    );
    return true;
  } catch {
    return false;
  }
}

// ───────────────────────── 최근 문서 저장소 흉내 ─────────────────────────

/** 메모리 바탕(IndexedDB 대신 — resize296 꼴): 바이트 읽기 수를 세고 지우기를 거절하게 할 수 있다 */
class MemBackend implements RecentBackend {
  rows = new Map<string, RecentEntry>();
  bytes = new Map<string, RecentData>();
  /** data() 부름 수 */
  reads = 0;
  /** 지우기·비우기를 거절한다 */
  refuse = false;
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
    this.reads++;
    const v = this.bytes.get(id);
    return v instanceof Blob ? v : v ? new Blob([v]) : null;
  }
  async dataKeys(): Promise<string[]> {
    return [...this.bytes.keys()];
  }
  async remove(ids: readonly string[]): Promise<void> {
    if (this.refuse) throw new DOMException('지우기 거절', 'UnknownError');
    for (const id of ids) {
      this.rows.delete(id);
      this.bytes.delete(id);
    }
  }
  async clear(): Promise<void> {
    if (this.refuse) throw new DOMException('비우기 거절', 'UnknownError');
    this.rows.clear();
    this.bytes.clear();
  }
}

/** 저장한 파일 바이트(Blob·ArrayBuffer) */
const bytesOf = async (v: RecentData | undefined): Promise<number[]> => (v ? [...new Uint8Array(v instanceof Blob ? await v.arrayBuffer() : v)] : []);
/** 저장소 전체(id·이름·크기·시각·바이트 — id 차례) */
async function snap(m: MemBackend): Promise<string> {
  const out: unknown[] = [];
  for (const [id, e] of [...m.rows].sort(([x], [y]) => x.localeCompare(y))) out.push([id, e.name, e.size, e.time, await bytesOf(m.bytes.get(id))]);
  return JSON.stringify(out);
}

// ───────────────────────── 앱 ─────────────────────────

interface Tool {
  fileKey: string | null;
  openFile(print: ArrayBuffer | null): void;
  addGuidePoint(p: [number, number, number]): unknown;
  notifyGuides(): void;
  clearGuides(forget?: boolean): void;
  undo(): boolean;
  dispose(): void;
}
interface Inner {
  viewer: { dispose(): void } | null;
  measureTool: Tool | null;
  recent: RecentStore;
  recentCard: HTMLElement;
  els: { start: HTMLElement; notice: HTMLElement };
  ensureViewer(): Promise<boolean>;
  refreshRecent(): Promise<void>;
  closeNotice(): void;
}

/** 측정 도구에 넘기는 파일 지문(32바이트)과 그 열쇠(storagefail292 꼴) */
const PRINT = new Uint8Array(32).fill(7).buffer;
const KEY = '07'.repeat(32);
const MB = 1024 * 1024;

const undo: (() => void)[] = [];
const uncaught: string[] = [];
const onError = (e: Event): void => void uncaught.push(String((e as ErrorEvent).error ?? (e as PromiseRejectionEvent).reason ?? e));
let a: Inner;

const rows = (): string[] => [...document.querySelectorAll('.recent-list .recent-name')].map((x) => x.textContent ?? '');
/** 그 차례 줄의 ✕를 마우스 한 번 누름(detail 1) */
const del = (i: number): void => void document.querySelectorAll<HTMLButtonElement>('.recent-list .recent-del')[i]?.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true, detail: 1 }));
const noticeShown = (): boolean => !a.els.notice.hidden;
const noticeTitle = (): string => a.els.notice.querySelector('.notice-text b')?.textContent ?? '';
const undoBtn = (): HTMLButtonElement | undefined => [...a.els.notice.querySelectorAll<HTMLButtonElement>('button')].find((b) => b.textContent === '되돌리기');
const J = (v: unknown): string => JSON.stringify(v);

/** 새 메모리 바탕에 이름·나이(ms 전)·크기(바이트 — 내용은 seed로 채움)로 넣고 앱이 그것을 쓰게 한다. 줄 크기만 크게(meta)도 */
async function fresh(list: [name: string, ago: number, size: number, meta?: number][]): Promise<MemBackend> {
  const m = new MemBackend();
  const now = Date.now();
  for (const [name, ago, size, meta] of list) {
    const s = meta ?? size;
    await m.put({ id: recentId(name, s), name, size: s, time: now - ago }, new Blob([new Uint8Array(size).fill(size % 251)]));
  }
  a.recent = new RecentStore(m);
  a.closeNotice();
  await a.refreshRecent();
  await settle();
  return m;
}

/** 1초 셈(setTimeout 1000 ms)을 모아 시험이 울린다 — 499차: 20시간 넘는 시계(되돌리기 24시간)도 longs에 모음, 그 밖 시계는 그대로 */
const ticks: (() => void)[] = [];
const longs: (() => void)[] = [];
function holdTicks(): () => void {
  const real = globalThis.setTimeout;
  const spy = vi.spyOn(globalThis, 'setTimeout').mockImplementation(((fn: unknown, ms?: number, ...rest: unknown[]) =>
    ms === 1000 && typeof fn === 'function'
      ? (ticks.push(fn as () => void), 0)
      : (ms ?? 0) > 20 * 60 * 60 * 1000 && typeof fn === 'function'
        ? (longs.push(fn as () => void), 0)
        : (real as (...x: unknown[]) => unknown)(fn, ms, ...rest)) as unknown as typeof setTimeout);
  return () => {
    spy.mockRestore();
    ticks.length = 0;
    longs.length = 0;
  };
}
/** 모은 셈을 k번까지 울린다(울린 수) */
function tick(k: number): number {
  let i = 0;
  for (; i < k; i++) {
    const f = ticks.shift();
    if (!f) break;
    f();
  }
  return i;
}

describe('317차: 실제 앱 — 잘못 누른 한 번이 다시 만들 수 없는 최근 문서 사본을 말없이 지우지 않는다', () => {
  beforeAll(async () => {
    // 앱이 기다리지 않고 받는 조각을 미리 받아 둔다(ci-guard 5 — 모두 맨 위 곁효과 없음)
    await (await import('../../src/app/panel')).loadPanelTabs();
    for (const m of [import('../../src/app/measure'), import('../../src/app/dimmarks'), import('../../src/app/release'), import('../../src/app/sample'), import('../../src/app/attrview')]) await m;
    // jsdom Blob에는 arrayBuffer가 없을 수 있다(되돌릴 바이트 읽기 — FileReader로)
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
    const u = URL as unknown as Record<string, unknown>;
    const urls = [u.createObjectURL, u.revokeObjectURL];
    u.createObjectURL = () => 'blob:r317';
    u.revokeObjectURL = () => {};
    undo.push(() => ([u.createObjectURL, u.revokeObjectURL] = urls));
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
    localStorage.removeItem(GUIDE_STORE_KEY);
    history.replaceState(null, '', '/opencad-skp/');
    const root = document.body.appendChild(document.createElement('div'));
    root.id = 'app';
    const app = new SkpViewerApp(root);
    app.mount();
    a = app as unknown as Inner;
    expect(await a.ensureViewer()).toBe(true);
    expect(await until(() => !!a.measureTool), '측정 도구를 만드는 중').toBe(true);
    await settle();
  });

  afterAll(() => {
    a?.measureTool?.dispose();
    a?.viewer?.dispose();
    document.body.innerHTML = '';
    history.replaceState(null, '', '/');
    localStorage.removeItem(GUIDE_STORE_KEY);
    for (const f of undo.reverse()) f();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it('(가)·(다) ✕ 한 줄: 한 번 누르면 지금처럼 지우고 알림에 되돌리기 — 누르면 차례·크기·마지막 연 시각·바이트가 원래대로', async () => {
    const bad: string[] = [];
    const errs = uncaught.length;
    const back = holdTicks();
    try {
      const m = await fresh([
        ['r1.skp', 0, 11],
        ['r2.skp', 60_000, 12],
        ['r3.skp', 120_000, 13],
      ]);
      expect(rows(), '시험 틀').toEqual(['r1.skp', 'r2.skp', 'r3.skp']);
      const before = await snap(m);
      del(1);
      if (!(await until(() => rows().length === 2))) bad.push('✕가 줄을 지우지 않음(시험 틀)');
      await settle();
      if (m.rows.has(recentId('r2.skp', 12))) bad.push('(바) 지우기가 저장소에서 줄을 지우지 않음');
      const u = undoBtn();
      if (!noticeShown() || !u) bad.push(`(가) ✕ 한 번에 다시 만들 수 없는 저장 사본 「r2.skp」이 말없이 사라짐 — 알림 ${noticeShown() ? `「${a.els.notice.textContent}」` : '없음'}, 되돌리기 없음`);
      else {
        // (마) 화면 낭독기: 안내 알림은 role=status, 제목은 사전 원문, 글은 지운 파일 이름(파일 글)
        if (a.els.notice.getAttribute('role') !== 'status') bad.push(`(마) 알림 role ${a.els.notice.getAttribute('role')}(status여야)`);
        if (noticeTitle() !== '최근 문서에서 지웠습니다' || !(a.els.notice.textContent ?? '').includes('r2.skp')) bad.push(`(마) 알림 글 「${a.els.notice.textContent}」`);
        u.click();
        if (!(await until(() => rows().length === 3))) bad.push(`(다) 되돌리기를 눌러도 줄이 돌아오지 않음 [${rows().join(', ')}]`);
        await settle();
        if (J(rows()) !== J(['r1.skp', 'r2.skp', 'r3.skp'])) bad.push(`(다) 되돌린 차례 [${rows().join(', ')}]`);
        const after = await snap(m);
        if (after !== before) bad.push(`(다) 되돌린 저장소가 원래와 다름(id·이름·크기·시각·바이트)\n  전 ${before}\n  뒤 ${after}`);
        if (noticeShown()) bad.push('되돌린 뒤에도 알림이 떠 있음');
      }
    } finally {
      back();
    }
    for (const e of uncaught.slice(errs)) bad.push(`잡히지 않음 — ${e}`);
    expect(bad, `어긴 것 ${bad.length}:\n${bad.join('\n')}`).toEqual([]);
  });

  // 499차(WCAG 2.2.1 20 Hour Exception — STEP 503 꼴, undoday499): 10초·올림/초점 멈춤 → 24시간 한 번(1초 셈 없음) — 기대를 새 동작으로
  it('(나) 되돌리기 없이 24시간이 지나면 되돌리기 단추를 떼고(쥔 바이트를 놓음) 지운 것은 지금처럼 사라진다 — 초점이 들고 나도 1초 셈 없이 그 시계 하나(499차)', async () => {
    const bad: string[] = [];
    const errs = uncaught.length;
    const back = holdTicks();
    try {
      const m = await fresh([
        ['r1.skp', 0, 11],
        ['r2.skp', 60_000, 12],
      ]);
      del(0);
      if (!(await until(() => rows().length === 1))) bad.push('✕가 줄을 지우지 않음(시험 틀)');
      await settle();
      const u = undoBtn();
      if (!u) bad.push('(가) ✕ 한 번 뒤 되돌리기 없음');
      else {
        if (ticks.length !== 0 || longs.length !== 1) bad.push(`(나) 지운 뒤 시계: 1초 셈 ${ticks.length}·20시간 넘는 것 ${longs.length}(0·1이어야)`);
        // 초점이 되돌리기에 들고 나도 시계는 그대로(멈춤·처음으로 되돌림 없음 — 24시간이 그 몫)
        u.focus();
        tick(30);
        u.blur();
        tick(30);
        if (!noticeShown() || !u.isConnected) bad.push(`(나) 24시간 전에 알림 ${noticeShown() ? '있음' : '닫힘'}·되돌리기 ${u.isConnected ? '있음' : '없음'}(있어야)`);
        longs.shift()?.();
        if (u.isConnected) bad.push('(나) 24시간이 지나도 되돌리기 단추가 붙어 있음(쥔 바이트를 놓지 않음)');
        if (ticks.length || longs.length) bad.push(`(나) 뗀 뒤에도 셈이 남음 ${ticks.length + longs.length}`);
      }
      await settle();
      if (J(rows()) !== J(['r2.skp']) || m.rows.has(recentId('r1.skp', 11))) bad.push(`(나) 시간이 지난 뒤 [${rows().join(', ')}]·저장 ${[...m.rows.keys()].join(', ')} — r1이 지금처럼 사라져야`);
    } finally {
      back();
    }
    for (const e of uncaught.slice(errs)) bad.push(`잡히지 않음 — ${e}`);
    expect(bad, `어긴 것 ${bad.length}:\n${bad.join('\n')}`).toEqual([]);
  });

  it('(가)·(다)·(다-2) 「모두 지우기」: 크기 합이 한 파일 한도 안이면 되돌리기로 모두 원래대로, 넘으면 바이트를 읽지 않고 되돌리기 없이 지금처럼', async () => {
    const bad: string[] = [];
    const errs = uncaught.length;
    const back = holdTicks();
    try {
      let m = await fresh([
        ['r1.skp', 0, 11],
        ['r2.skp', 60_000, 12],
        ['r3.skp', 120_000, 13],
      ]);
      const before = await snap(m);
      a.recentCard.querySelector<HTMLButtonElement>('.recent-clear')!.click();
      if (!(await until(() => a.recentCard.hidden === true))) bad.push('「모두 지우기」가 목록을 비우지 않음(시험 틀)');
      await settle();
      if (m.rows.size) bad.push('(바) 「모두 지우기」가 저장소를 비우지 않음');
      const u = undoBtn();
      if (!u) bad.push('(가) 「모두 지우기」 한 번에 저장 사본 셋이 말없이 사라짐 — 되돌리기 없음');
      else {
        u.click();
        if (!(await until(() => rows().length === 3))) bad.push(`(다) 「모두 지우기」 되돌리기 뒤 [${rows().join(', ')}]`);
        await settle();
        if (J(rows()) !== J(['r1.skp', 'r2.skp', 'r3.skp'])) bad.push(`(다) 되돌린 차례 [${rows().join(', ')}]`);
        if ((await snap(m)) !== before) bad.push('(다) 「모두 지우기」 되돌린 저장소가 원래와 다름');
      }
      // (다-2) 줄 크기 합 70 MB(> 60 MB — 한 파일 한도): 바이트를 읽지 않고 되돌리기 없이 지운다(휴대폰 탭 메모리)
      m = await fresh([
        ['big1.skp', 0, 10, 40 * MB],
        ['big2.skp', 60_000, 10, 30 * MB],
      ]);
      m.reads = 0;
      a.recentCard.querySelector<HTMLButtonElement>('.recent-clear')!.click();
      if (!(await until(() => a.recentCard.hidden === true))) bad.push('(다-2) 큰 합 「모두 지우기」가 목록을 비우지 않음');
      await settle();
      if (m.reads) bad.push(`(다-2) 크기 합 70 MB인데 바이트를 ${m.reads}번 읽음(읽지 않아야 — 큰 할당)`);
      if (m.rows.size) bad.push('(다-2) 큰 합이면 지금처럼 지워야(저장소가 남음)');
      if (undoBtn() && noticeShown()) bad.push('(다-2) 큰 합인데 되돌리기가 뜸(쥐지 않은 것을 되돌릴 수 없음)');
    } finally {
      back();
    }
    for (const e of uncaught.slice(errs)) bad.push(`잡히지 않음 — ${e}`);
    expect(bad, `어긴 것 ${bad.length}:\n${bad.join('\n')}`).toEqual([]);
  });

  it('(다)·(바) 그 사이 다른 탭이 같은 문서를 다시 넣었으면 되돌리기가 덮지 않고, 못 지웠으면(저장소 거절) 줄이 그대로이고 되돌리기가 저장소를 바꾸지 않는다', async () => {
    const bad: string[] = [];
    const errs = uncaught.length;
    const back = holdTicks();
    try {
      const m = await fresh([
        ['r1.skp', 0, 11],
        ['r2.skp', 60_000, 12],
      ]);
      del(1);
      if (!(await until(() => rows().length === 1))) bad.push('✕가 줄을 지우지 않음(시험 틀)');
      await settle();
      const u = undoBtn();
      if (!u) bad.push('(가) ✕ 한 번 뒤 되돌리기 없음');
      else {
        // 다른 탭이 r2를 다시 열어 새 시각으로 넣음(같은 이름·크기 — 같은 id)
        const later = Date.now() + 1;
        await m.put({ id: recentId('r2.skp', 12), name: 'r2.skp', size: 12, time: later }, new Blob([new Uint8Array(12).fill(5)]));
        u.click();
        await settle();
        const r2 = m.rows.get(recentId('r2.skp', 12));
        if (r2?.time !== later || J(await bytesOf(m.bytes.get(recentId('r2.skp', 12)))) !== J(Array(12).fill(5))) bad.push(`(다) 되돌리기가 다른 탭이 넣은 r2를 덮음(시각 ${r2?.time} — ${later}이어야)`);
      }
      // (바) 지우기 거절(읽기는 되고 지우기만 — 드문 부분 실패): 지우기는 그대로 「못 지우면 그대로」(줄이 남음)이고, 뜬 되돌리기를 눌러도 저장소가 바뀌지 않는다
      // (그때 「지웠습니다」가 뜨는 것은 첫 화면 크기 한도로 막지 않았다 — .runtime/r317/progress.md 위험)
      const m2 = await fresh([['r9.skp', 0, 9]]);
      const kept = await snap(m2);
      m2.refuse = true;
      del(0);
      await settle();
      if (J(rows()) !== J(['r9.skp'])) bad.push(`(바) 지우기 거절 뒤 줄 [${rows().join(', ')}]`);
      undoBtn()?.click();
      await settle();
      if ((await snap(m2)) !== kept || J(rows()) !== J(['r9.skp'])) bad.push(`(바) 못 지운 뒤 되돌리기가 저장소·줄을 바꿈 [${rows().join(', ')}]`);
    } finally {
      back();
    }
    for (const e of uncaught.slice(errs)) bad.push(`잡히지 않음 — ${e}`);
    expect(bad, `어긴 것 ${bad.length}:\n${bad.join('\n')}`).toEqual([]);
  });

  it('지킴 확인: 안내 모두 지우기(측정값 칸 ✕·보기 설정 — 같은 clearGuides)는 되돌리면 파일별 안내 기억까지 돌아온다', async () => {
    const bad: string[] = [];
    const errs = uncaught.length;
    const t = a.measureTool!;
    const stored = (): unknown => (JSON.parse(localStorage.getItem(GUIDE_STORE_KEY) ?? 'null') as { files?: Record<string, { p: unknown }> } | null)?.files?.[KEY]?.p;
    t.openFile(PRINT);
    if (!(await until(() => t.fileKey === KEY))) bad.push('지문을 받지 못함(시험 틀)');
    t.addGuidePoint([1, 2, 3]);
    t.notifyGuides();
    if (J(stored()) !== J([[1, 2, 3]])) bad.push(`둔 안내 기억 ${J(stored())}(시험 틀)`);
    t.clearGuides();
    if (stored() !== undefined && J(stored()) !== J([])) bad.push(`모두 지운 뒤 기억 ${J(stored())}`);
    if (!t.undo()) bad.push('안내 모두 지우기를 되돌릴 수 없음');
    if (!(await until(() => J(stored()) === J([[1, 2, 3]])))) bad.push(`되돌린 뒤 기억 ${J(stored())} — [[1,2,3]]이어야`);
    t.clearGuides(true);
    for (const e of uncaught.slice(errs)) bad.push(`잡히지 않음 — ${e}`);
    expect(bad, `어긴 것 ${bad.length}:\n${bad.join('\n')}`).toEqual([]);
  });

  it('(마) 새 알림 제목·되돌리기 단추 글이 네 사전에 있고 값에 한글이 남지 않는다', () => {
    const bad: string[] = [];
    for (const lang of ['en', 'ja', 'zh-CN', 'de'])
      for (const key of ['최근 문서에서 지웠습니다', '되돌리기']) {
        const v = (catalogs as Record<string, Record<string, string>>)[lang]?.[key];
        if (!v || /[가-힣]/.test(v)) bad.push(`${lang}: 「${key}」 → ${J(v)}`);
      }
    expect(bad, `어긴 것 ${bad.length}:\n${bad.join('\n')}`).toEqual([]);
  });
});
