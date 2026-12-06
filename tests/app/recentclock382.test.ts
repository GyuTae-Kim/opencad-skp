// @vitest-environment jsdom
/**
 * 382차(DWG 484차 꼴): 처음 화면을 켜 둔 채(탭을 숨기지 않고) 시간이 흐르면 최근 문서 줄 시각 글(「방금」·「n분 전」·「n시간 전」 → 하루 넘으면 날짜)이
 * 그린 때 값으로 남았다 — 375차는 탭이 다시 보일 때만 다시 그려, 「방금」이 한 시간 뒤에도 「방금」, 「23시간 전」이 하루가 지나도 날짜로 바뀌지 않았다.
 * 실제 앱(SkpViewerApp.mount — 처음 화면만, 3D 보기는 만들지 않음)에서 최근 문서 저장소를 메모리 바탕(목록 읽기 수를 셈)으로 바꾸고 가짜 시계(타이머·Date·performance)로
 * 시간을 흘려 (가) 줄 글이 바뀌는 때 1 ms 앞까지 그대로·그때 바뀌는지, 저장소를 다시 읽지 않고 줄·초점이 그대로인지(그 자리에서 고쳐 씀),
 * (나) 탭이 숨은 동안 고쳐 쓰지 않고 돌아오면(375차 다시 그리기) 다음 바뀜 때에 다시 바뀌는지, (다) 처음 화면이 숨은 동안(문서 열림) 고쳐 쓰지 않는지,
 * (라) 하루 넘은 줄(날짜 — 바뀌지 않음)만 남으면 시계를 걸지 않는지, (마) 다음 바뀜 셈(recentNextChange)의 경계를 본다. 어긴 것 목록 전체를 메시지로 낸다.
 * 가짜 시계는 시험마다 걸고 그 시험 finally에서 되돌린다(isolation354). 파일 끝에 바꾼 프로토타입·전역·문서 보임 상태를 되돌린다(공용 규칙 18·19번).
 */
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { FakeGL, fake2d } from '../fakegl/fakegl';
import { RecentStore, recentId, recentNextChange, recentTimeText, type RecentBackend, type RecentData, type RecentEntry } from '../../src/app/recent';
import { SkpViewerApp } from '../../src/app/app';

/** 마이크로 작업만 비운다(가짜 시계 동안 — 약속 사슬; 공용 규칙 13번 예외 꼴) */
async function flush(): Promise<void> {
  for (let i = 0; i < 20; i++) await Promise.resolve();
}

/** 메모리 바탕: 목록 읽기(entries) 수를 센다(recenttime375 꼴) */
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

interface Inner {
  recent: RecentStore;
  recentCard: HTMLElement;
  els: { start: HTMLElement };
  refreshRecent(): Promise<void>;
  closeNotice(): void;
}

const undo: (() => void)[] = [];
const uncaught: string[] = [];
const onError = (e: Event): void => void uncaught.push(String((e as ErrorEvent).error ?? (e as PromiseRejectionEvent).reason ?? e));
let a: Inner;

const MIN = 60_000;
const HOUR = 60 * MIN;
const DAY = 24 * HOUR;
/** 가짜 시계: 타이머와 두 시계(벽·단조)를 함께(clock358 ⑤ — 한쪽만 가짜 아님) */
const fake = (): void => void vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'Date', 'performance'] });
/** 그린 줄: [이름, 시각 글] */
const rows = (): string[][] =>
  [...document.querySelectorAll('.recent-list .recent-row')].map((li) => [li.querySelector('.recent-name')?.textContent ?? '', li.querySelector('.recent-meta span')?.textContent ?? '']);
const rowEls = (): Element[] => [...document.querySelectorAll('.recent-list .recent-row')];
const J = (v: unknown): string => JSON.stringify(v);

/** 탭 보이기·숨기기(문서 visibilityState·hidden과 visibilitychange — hiddentab286 꼴) */
function setVisible(on: boolean): void {
  Object.defineProperty(document, 'hidden', { configurable: true, get: () => !on });
  Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => (on ? 'visible' : 'hidden') });
  document.dispatchEvent(new Event('visibilitychange'));
}

/** 새 바탕에 이름·나이(ms 전)·크기로 넣고 앱이 그것을 쓰게 한다(그려 둠 — 가짜 시계 안이라 마이크로 작업만 비움) */
async function fresh(list: [name: string, ago: number, size: number][]): Promise<CountBackend> {
  const m = new CountBackend();
  const now = Date.now();
  for (const [name, ago, size] of list) await m.put({ id: recentId(name, size), name, size, time: now - ago }, new Blob([new Uint8Array(size).fill(size)]));
  a.recent = new RecentStore(m);
  a.closeNotice();
  await a.refreshRecent();
  await flush();
  return m;
}

/** 그 줄의 날짜 글(하루 넘은 줄 — 앱과 같은 함수로) */
const dateOf = (m: CountBackend, name: string, size: number): string => {
  const t = m.rows.get(recentId(name, size))!.time;
  return recentTimeText(t, t + 2 * DAY);
};

/** 시간을 흘리고(가짜 시계 — 울린 시계의 약속까지) 마이크로 작업을 비운다 */
async function pass(ms: number): Promise<void> {
  await vi.advanceTimersByTimeAsync(ms);
  await flush();
}

describe('382차: 실제 앱 — 처음 화면을 켜 둔 채 시간이 흐르면 최근 문서 줄 시각 글이 바뀌는 때에 바뀐다', () => {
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

  it('(가) 켜 둔 채 30초·30분이 흐르면 바뀌는 줄 글이 그때 바뀐다(1 ms 앞까지 그대로) — 저장소를 다시 읽지 않고 줄·초점 그대로', async () => {
    const bad: string[] = [];
    const errs = uncaught.length;
    fake();
    try {
      const m = await fresh([
        ['a.skp', 30_000, 11],
        ['b.skp', 5 * MIN + 30_000, 12],
        ['c.skp', 2 * HOUR + 30 * MIN, 13],
        ['d.skp', DAY - 30_000, 14],
        ['e.skp', 3 * DAY, 15],
      ]);
      const dd = dateOf(m, 'd.skp', 14);
      const de = dateOf(m, 'e.skp', 15);
      const first = [
        ['a.skp', '방금'],
        ['b.skp', '5분 전'],
        ['c.skp', '2시간 전'],
        ['d.skp', '23시간 전'],
        ['e.skp', de],
      ];
      if (J(rows()) !== J(first)) bad.push(`시험 틀 — 그린 줄 ${J(rows())}`);
      const els = rowEls();
      const reads = m.reads;
      const btn = a.recentCard.querySelector<HTMLButtonElement>('.recent-open');
      btn?.focus();
      await pass(30_000 - 1);
      if (J(rows()) !== J(first)) bad.push(`(가) 29.999초 뒤(바뀔 때 1 ms 앞) 줄이 바뀜 ${J(rows())}`);
      await pass(1);
      const at30s = [
        ['a.skp', '1분 전'],
        ['b.skp', '6분 전'],
        ['c.skp', '2시간 전'],
        ['d.skp', dd],
        ['e.skp', de],
      ];
      if (J(rows()) !== J(at30s)) bad.push(`(가) 30초 뒤 줄 ${J(rows())} — ${J(at30s)}이어야(「방금」·「5분 전」·「23시간 전」이 남으면 안 됨)`);
      await pass(30 * MIN - 30_000);
      const at30m = [
        ['a.skp', '30분 전'],
        ['b.skp', '35분 전'],
        ['c.skp', '3시간 전'],
        ['d.skp', dd],
        ['e.skp', de],
      ];
      if (J(rows()) !== J(at30m)) bad.push(`(가) 30분 뒤 줄 ${J(rows())} — ${J(at30m)}이어야`);
      if (m.reads !== reads) bad.push(`(가) 시간이 흘러 고쳐 쓰는 동안 저장소 읽기 ${m.reads - reads}번(0이어야 — 그 자리에서 고쳐 씀)`);
      const now = rowEls();
      if (now.length !== els.length || now.some((li, i) => li !== els[i])) bad.push('(가) 줄을 새로 만듦(그 자리에서 글만 고쳐 써야 — 화면 읽기·초점 그대로)');
      if (!btn || document.activeElement !== btn) bad.push(`(가) 초점이 첫 줄 열기 단추를 떠남 — ${document.activeElement?.tagName ?? '없음'}.${document.activeElement?.className ?? ''}`);
    } finally {
      vi.useRealTimers();
    }
    for (const e of uncaught.slice(errs)) bad.push(`잡히지 않음 — ${e}`);
    expect(bad, `어긴 것 ${bad.length}:\n${bad.join('\n')}`).toEqual([]);
  });

  it('(나)·(다)·(라) 탭이 숨은 동안·처음 화면이 숨은 동안 고쳐 쓰지 않고, 돌아오면 다음 바뀜 때에 다시 바뀌며, 하루 넘은 줄만이면 시계를 걸지 않는다', async () => {
    const bad: string[] = [];
    const errs = uncaught.length;
    const mo = new MutationObserver(() => {});
    fake();
    try {
      await fresh([
        ['a.skp', 30_000, 11],
        ['b.skp', 5 * MIN + 30_000, 12],
        ['c.skp', 2 * HOUR + 30 * MIN, 13],
      ]);
      const list = a.recentCard.querySelector('.recent-list')!;
      mo.observe(list, { subtree: true, childList: true, characterData: true });
      // (나) 숨은 두 시간 — 그 사이 바뀔 때가 지나도 고쳐 쓰지 않는다
      setVisible(false);
      await pass(2 * HOUR);
      const hiddenWrites = mo.takeRecords().length;
      if (hiddenWrites) bad.push(`(나) 탭이 숨은 동안 줄을 고쳐 씀 ${hiddenWrites}번(0이어야)`);
      setVisible(true);
      await pass(0);
      const back = [
        ['a.skp', '2시간 전'],
        ['b.skp', '2시간 전'],
        ['c.skp', '4시간 전'],
      ];
      if (J(rows()) !== J(back)) bad.push(`(나) 돌아온 뒤 줄 ${J(rows())} — ${J(back)}이어야(375차 다시 그리기)`);
      // 다음 바뀜: c가 5시간이 되는 30분 뒤(그 1 ms 앞까지 그대로 — a·b는 3시간까지 54분 넘게 남음)
      await pass(30 * MIN - 1);
      if (J(rows()) !== J(back)) bad.push(`(나) 돌아온 뒤 다음 바뀜 1 ms 앞에 줄이 바뀜 ${J(rows())}`);
      await pass(1);
      const next = [
        ['a.skp', '2시간 전'],
        ['b.skp', '2시간 전'],
        ['c.skp', '5시간 전'],
      ];
      if (J(rows()) !== J(next)) bad.push(`(나) 돌아온 뒤 다음 바뀜 때 줄 ${J(rows())} — ${J(next)}이어야(시계를 다시 걸어야)`);
      // (다) 문서가 열려 처음 화면이 숨은 동안 — 바뀔 때가 지나도 고쳐 쓰지 않는다
      mo.takeRecords();
      a.els.start.hidden = true;
      try {
        await pass(HOUR);
      } finally {
        a.els.start.hidden = false;
      }
      const startWrites = mo.takeRecords().length;
      if (startWrites) bad.push(`(다) 처음 화면이 숨은 동안 줄을 고쳐 씀 ${startWrites}번(0이어야)`);
      if (J(rows()) !== J(next)) bad.push(`(다) 처음 화면이 숨은 동안 줄이 바뀜 ${J(rows())}`);
      // (라) 하루 넘은 줄(날짜 — 다시 바뀌지 않음)만 남으면 시계 0
      const before = vi.getTimerCount();
      const old = await fresh([['e.skp', 3 * DAY, 15]]);
      const armed = vi.getTimerCount() - before;
      if (armed !== 0) bad.push(`(라) 하루 넘은 줄만인데 시계 ${armed}개를 걸었음(0이어야)`);
      if (J(rows()) !== J([['e.skp', dateOf(old, 'e.skp', 15)]])) bad.push(`(라) 그린 줄 ${J(rows())}`);
    } finally {
      mo.disconnect();
      setVisible(true);
      vi.useRealTimers();
    }
    for (const e of uncaught.slice(errs)) bad.push(`잡히지 않음 — ${e}`);
    expect(bad, `어긴 것 ${bad.length}:\n${bad.join('\n')}`).toEqual([]);
  });
});

describe('382차: recentNextChange — 줄 시각 글이 다음에 바뀌기까지(ms)', () => {
  it('(마) 경계 표와 훑기: 돌려준 때 1 ms 앞까지 글 그대로·그때 바뀜, 날짜(하루 넘음)·수 아님은 Infinity', () => {
    const bad: string[] = [];
    const t = Date.UTC(2026, 11, 7, 3, 4, 5, 678);
    const table: [dt: number, want: number][] = [
      [0, MIN],
      [59_999, 1],
      [MIN, MIN],
      [MIN + 1, MIN - 1],
      [HOUR - 1, 1],
      [HOUR, HOUR],
      [HOUR + 1, HOUR - 1],
      [DAY - 1, 1],
      [DAY, Infinity],
      [5 * DAY, Infinity],
      // 시계를 뒤로 돌려 미래 시각(266차 — 「방금」): 1분이 차는 때
      [-5_000, MIN + 5_000],
    ];
    for (const [dt, want] of table) {
      const got = recentNextChange(t, t + dt);
      if (got !== want) bad.push(`dt ${dt}: ${got} — ${want}이어야`);
    }
    for (const [time, now] of [
      [Number.NaN, t],
      [t, Number.NaN],
      [Number.POSITIVE_INFINITY, t],
    ])
      if (recentNextChange(time, now) !== Infinity) bad.push(`수 아님 ${time}·${now}: ${recentNextChange(time, now)}`);
    // 훑기: 2분 앞 미래부터 하루 + 1시간까지 — 돌려준 때가 처음 바뀌는 때
    let seen = 0;
    for (let dt = -2 * MIN; dt <= DAY + HOUR; dt += 7_919) {
      const w = recentNextChange(t, t + dt);
      const s = recentTimeText(t, t + dt);
      if (w === Infinity) {
        if (recentTimeText(t, t + dt + 30 * DAY) !== s) bad.push(`dt ${dt}: Infinity인데 글이 바뀜`);
        continue;
      }
      seen++;
      if (!(w >= 1) || recentTimeText(t, t + dt + w - 1) !== s || recentTimeText(t, t + dt + w) === s) bad.push(`dt ${dt}: ${w} ms — 그 앞 「${recentTimeText(t, t + dt + w - 1)}」·그때 「${recentTimeText(t, t + dt + w)}」(지금 「${s}」)`);
    }
    if (seen < 10_000) bad.push(`시험 틀 — 훑은 바뀌는 자리 ${seen}`);
    expect(bad, `어긴 것 ${bad.length}:\n${bad.slice(0, 20).join('\n')}`).toEqual([]);
  });
});
