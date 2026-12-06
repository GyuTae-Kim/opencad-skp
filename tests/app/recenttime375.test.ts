// @vitest-environment jsdom
/**
 * 375차: 처음 화면 최근 문서 줄의 시각 글(「방금」·「n분 전」·「n시간 전」)은 목록을 그린 때 값으로 남았다 — 다른 탭·앱에 다녀와도(하루 뒤에도) 다시 그리지 않아
 * 어제 연 파일이 「방금」이었고, 그 사이 다른 탭이 연 문서도 목록에 없었다. 실제 앱(SkpViewerApp.mount — 처음 화면만, 3D 보기는 만들지 않음)에서 최근 문서 저장소를
 * 메모리 바탕(목록 읽기 수를 셈)으로 바꿔 탭을 숨겼다 보이면 (가) 줄 시각 글이 지금 시각으로 다시 그려지는지(시계는 건드리지 않고 줄 시각을 두 시간 앞으로 옮겨
 * 두 시간이 흐른 것과 같게 — 글은 「지금 − 줄 시각」으로 정해진다), (나) 그 사이 다른 탭이 넣은 문서가 보이는지, (다) 초점이 줄 안이었으면 줄 안에 남는지,
 * (라) 숨을 때·문서가 열려 처음 화면이 숨은 동안은 저장소를 읽지 않는지 본다. 어긴 것 목록 전체를 메시지로 낸다.
 * 파일 끝에 바꾼 프로토타입·전역·문서 보임 상태를 되돌린다(공용 규칙 18·19번 — 남은 시계는 setupFiles도 비운다).
 */
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { FakeGL, fake2d } from '../fakegl/fakegl';
import { RecentStore, recentId, type RecentBackend, type RecentData, type RecentEntry } from '../../src/app/recent';
import { SkpViewerApp } from '../../src/app/app';

// ───────────────────────── 기다리기(공용 규칙 13번) ─────────────────────────

/** DOM이 매크로 작업 네 차례 잇달아 조용할 때까지, 마감 5초(clearall364 꼴) */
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

/** 메모리 바탕: 목록 읽기(entries) 수를 센다 */
class CountBackend implements RecentBackend {
  rows = new Map<string, RecentEntry>();
  bytes = new Map<string, RecentData>();
  reads = 0;
  async entries(): Promise<RecentEntry[]> {
    this.reads++;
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

// ───────────────────────── 앱 ─────────────────────────

interface Inner {
  recent: RecentStore;
  recentCard: HTMLElement;
  els: { start: HTMLElement; notice: HTMLElement };
  refreshRecent(): Promise<void>;
  closeNotice(): void;
}

const undo: (() => void)[] = [];
const uncaught: string[] = [];
const onError = (e: Event): void => void uncaught.push(String((e as ErrorEvent).error ?? (e as PromiseRejectionEvent).reason ?? e));
let a: Inner;

const MIN = 60_000;
const HOUR = 60 * MIN;
/** 그린 줄: [이름, 시각 글] */
const rows = (): string[][] =>
  [...document.querySelectorAll('.recent-list .recent-row')].map((li) => [li.querySelector('.recent-name')?.textContent ?? '', li.querySelector('.recent-meta span')?.textContent ?? '']);
const J = (v: unknown): string => JSON.stringify(v);

/** 탭 보이기·숨기기(문서 visibilityState·hidden과 visibilitychange — hiddentab286 꼴) */
function setVisible(on: boolean): void {
  Object.defineProperty(document, 'hidden', { configurable: true, get: () => !on });
  Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => (on ? 'visible' : 'hidden') });
  document.dispatchEvent(new Event('visibilitychange'));
}

/** 새 바탕에 이름·나이(ms 전)·크기로 넣고 앱이 그것을 쓰게 한다(그려 둠) */
async function fresh(list: [name: string, ago: number, size: number][]): Promise<CountBackend> {
  const m = new CountBackend();
  const now = Date.now();
  for (const [name, ago, size] of list) await m.put({ id: recentId(name, size), name, size, time: now - ago }, new Blob([new Uint8Array(size).fill(size)]));
  a.recent = new RecentStore(m);
  a.closeNotice();
  await a.refreshRecent();
  await settle();
  return m;
}

describe('375차: 실제 앱 — 탭이 다시 보이면 처음 화면 최근 문서 줄의 시각 글을 지금 시각으로 다시 그린다', () => {
  beforeAll(() => {
    vi.stubGlobal(
      'ResizeObserver',
      class {
        observe(): void {}
        unobserve(): void {}
        disconnect(): void {}
      },
    );
    vi.stubGlobal('matchMedia', (media: string) => ({ matches: false, media, onchange: null, addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {}, dispatchEvent: () => true }));
    const getContext = HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext = function (this: HTMLCanvasElement, type: string) {
      return type === 'webgl2' ? new FakeGL(this) : type === '2d' ? fake2d() : null;
    } as typeof getContext;
    undo.push(() => (HTMLCanvasElement.prototype.getContext = getContext));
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
  });

  afterAll(() => {
    a?.closeNotice();
    Reflect.deleteProperty(document, 'hidden');
    Reflect.deleteProperty(document, 'visibilityState');
    document.body.innerHTML = '';
    history.replaceState(null, '', '/');
    for (const f of undo.reverse()) f();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it('(가)·(나)·(다) 숨었다 돌아오면 줄 시각 글은 지금 시각으로, 그 사이 다른 탭이 넣은 문서도 보이고, 줄 안 초점은 줄 안에', async () => {
    const bad: string[] = [];
    const errs = uncaught.length;
    const m = await fresh([
      ['a.skp', 30_000, 11],
      ['b.skp', 5 * MIN + 30_000, 12],
    ]);
    if (J(rows()) !== J([['a.skp', '방금'], ['b.skp', '5분 전']])) bad.push(`시험 틀 — 그린 줄 ${J(rows())}`);
    a.recentCard.querySelector<HTMLButtonElement>('.recent-open')?.focus();
    setVisible(false);
    // 숨은 두 시간: 시계 대신 줄 시각을 두 시간 앞으로(시각 글은 「지금 − 줄 시각」이라 같음), 그 사이 다른 탭이 문서 하나를 엶
    for (const e of m.rows.values()) e.time -= 2 * HOUR;
    await m.put({ id: recentId('c.skp', 13), name: 'c.skp', size: 13, time: m.rows.get(recentId('a.skp', 11))!.time + 2 * HOUR - 10 * MIN }, new Blob([new Uint8Array(13)]));
    setVisible(true);
    if (!(await until(() => rows().length === 3))) bad.push(`(나) 돌아와도 다른 탭이 넣은 「c.skp」가 목록에 없음 — 그린 줄 ${J(rows())}`);
    await settle();
    const want = [
      ['c.skp', '10분 전'],
      ['a.skp', '2시간 전'],
      ['b.skp', '2시간 전'],
    ];
    if (J(rows()) !== J(want)) bad.push(`(가) 돌아온 뒤 그린 줄 ${J(rows())} — ${J(want)}이어야(그린 때 값 「방금」·「5분 전」이 남으면 안 됨)`);
    const f = document.activeElement;
    if (!f?.classList.contains('recent-open') || !a.recentCard.contains(f)) bad.push(`(다) 다시 그린 뒤 초점이 줄 밖 — ${f?.tagName ?? '없음'}.${f?.className ?? ''}`);
    for (const e of uncaught.slice(errs)) bad.push(`잡히지 않음 — ${e}`);
    expect(bad, `어긴 것 ${bad.length}:\n${bad.join('\n')}`).toEqual([]);
  });

  it('(라) 지킴 확인: 숨을 때와, 문서가 열려 처음 화면이 숨은 동안 돌아올 때는 저장소를 읽지 않는다(목록 그대로)', async () => {
    const bad: string[] = [];
    const errs = uncaught.length;
    const m = await fresh([['a.skp', 30_000, 11]]);
    const before = m.reads;
    setVisible(false);
    await settle();
    if (m.reads !== before) bad.push(`숨을 때 저장소 읽기 ${m.reads - before}번(0이어야)`);
    a.els.start.hidden = true;
    try {
      setVisible(true);
      await settle();
    } finally {
      a.els.start.hidden = false;
    }
    if (m.reads !== before) bad.push(`처음 화면이 숨은 동안 돌아올 때 저장소 읽기 ${m.reads - before}번(0이어야)`);
    if (J(rows()) !== J([['a.skp', '방금']])) bad.push(`목록이 바뀜 ${J(rows())}`);
    for (const e of uncaught.slice(errs)) bad.push(`잡히지 않음 — ${e}`);
    expect(bad, `어긴 것 ${bad.length}:\n${bad.join('\n')}`).toEqual([]);
  });
});
