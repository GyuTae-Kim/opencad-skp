// @vitest-environment jsdom
/**
 * 364차: 처음 화면 최근 문서 카드의 「모두 지우기」는 되돌릴 바이트를 쥐는 동안(317차 hold — 60 MB까지 읽음) 기다린다.
 * 그 사이 새로 저장된 최근 문서(그 사이 연 파일·다른 탭이 넣은 것)·다시 연 문서·새 한 번 쓸 자리(공유 받은 큰 파일)까지
 * 끝에 clear가 지워, 되돌리기에도 없이 말없이 사라졌다(DWG 470 꼴 — 기다리는 처리기가 그 사이 바뀐 것을 덮음).
 * 실제 앱(SkpViewerApp.mount — 처음 화면만, 3D 보기는 만들지 않음)에서 최근 문서 저장소를 메모리 바탕(바이트 읽기를 문으로 잡음)으로 바꿔
 * (가) 누를 때 있던 것만 지우고 그 사이 넣은·다시 연·새 한 번 쓸 자리는 두는지, (나) 되돌리기가 지운 것만 돌리고 그 사이 것을 덮지 않는지,
 * (다) 그 사이 바뀐 것이 없으면 지금처럼 저장소를 통째로 비우는지(지킴 확인) 본다. 어긴 것 목록 전체를 메시지로 낸다.
 * 파일 끝에 바꾼 프로토타입·전역을 되돌린다(공용 규칙 18·19번 — 남은 시계는 setupFiles도 비운다).
 */
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { FakeGL, fake2d } from '../fakegl/fakegl';
import { RecentStore, recentId, type RecentBackend, type RecentData, type RecentEntry } from '../../src/app/recent';
import { SkpViewerApp } from '../../src/app/app';

// ───────────────────────── 기다리기(공용 규칙 13번) ─────────────────────────

/** DOM이 매크로 작업 네 차례 잇달아 조용할 때까지, 마감 5초(undo317 꼴) */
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

/** 메모리 바탕: 바이트 읽기(data)를 문(gate)으로 잡아 「모두 지우기」가 쥐는 동안을 만든다. 비우기 수를 센다 */
class GateBackend implements RecentBackend {
  rows = new Map<string, RecentEntry>();
  bytes = new Map<string, RecentData>();
  /** 문이 닫힌 동안 바이트 읽기를 기다리는 수 */
  waiting = 0;
  clears = 0;
  private gate: Promise<void> | null = null;
  private open: (() => void) | null = null;
  close(): void {
    this.gate = new Promise((r) => (this.open = r));
  }
  release(): void {
    this.open?.();
    this.gate = null;
  }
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
    if (this.gate) {
      this.waiting++;
      await this.gate;
      this.waiting--;
    }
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
    this.clears++;
    this.rows.clear();
    this.bytes.clear();
  }
}

// ───────────────────────── 앱 ─────────────────────────

interface Inner {
  recent: RecentStore;
  recentCard: HTMLElement;
  els: { notice: HTMLElement };
  refreshRecent(): Promise<void>;
  closeNotice(): void;
}

const undo: (() => void)[] = [];
const uncaught: string[] = [];
const onError = (e: Event): void => void uncaught.push(String((e as ErrorEvent).error ?? (e as PromiseRejectionEvent).reason ?? e));
let a: Inner;

const rows = (): string[] => [...document.querySelectorAll('.recent-list .recent-name')].map((x) => x.textContent ?? '');
const undoBtn = (): HTMLButtonElement | undefined => [...a.els.notice.querySelectorAll<HTMLButtonElement>('button')].find((b) => b.textContent === '되돌리기');
const J = (v: unknown): string => JSON.stringify(v);
const SHARED_OLD = 'shared:1:old.skp';
const SHARED_NEW = 'shared:2:new.skp';

/** 새 바탕에 이름·나이(ms 전)·크기로 넣고(한 번 쓸 자리 하나 함께) 앱이 그것을 쓰게 한다 */
async function fresh(list: [name: string, ago: number, size: number][]): Promise<GateBackend> {
  const m = new GateBackend();
  const now = Date.now();
  for (const [name, ago, size] of list) await m.put({ id: recentId(name, size), name, size, time: now - ago }, new Blob([new Uint8Array(size).fill(size)]));
  m.bytes.set(SHARED_OLD, new Uint8Array(3).buffer);
  a.recent = new RecentStore(m);
  a.closeNotice();
  await a.refreshRecent();
  await settle();
  return m;
}

/** 「모두 지우기」를 누르고 바이트 쥐기가 문에 걸릴 때까지 */
async function clickClear(m: GateBackend): Promise<boolean> {
  m.close();
  a.recentCard.querySelector<HTMLButtonElement>('.recent-clear')!.click();
  return until(() => m.waiting > 0);
}

describe('364차: 실제 앱 — 「모두 지우기」가 기다리는 사이 새로 저장된 최근 문서를 함께 지우지 않는다', () => {
  beforeAll(() => {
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
    document.body.innerHTML = '';
    history.replaceState(null, '', '/');
    for (const f of undo.reverse()) f();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it('(가)·(나) 쥐는 사이 연 파일·다시 연 문서·새 공유 사본은 남고, 되돌리기는 지운 것만 돌린다', async () => {
    const bad: string[] = [];
    const errs = uncaught.length;
    // r1은 1초 전(새 파일 저장의 미래 시각 고치기 pinFuture가 건드리지 않게)
    const m = await fresh([
      ['r1.skp', 1_000, 11],
      ['r2.skp', 60_000, 12],
    ]);
    if (J(rows()) !== J(['r1.skp', 'r2.skp'])) bad.push(`시험 틀 [${rows().join(', ')}]`);
    if (!(await clickClear(m))) bad.push('「모두 지우기」가 되돌릴 바이트를 읽지 않음(시험 틀)');
    // 쥐는 사이: 새 파일을 열어 저장(keepRecent → add)·r2를 다시 엶(open → 시각 새로)·공유 받은 큰 파일 사본이 들어옴
    const now = Date.now();
    await a.recent.add('new.skp', new Blob([new Uint8Array(5).fill(5)]), now);
    const r2 = m.rows.get(recentId('r2.skp', 12))!;
    await m.touch({ ...r2, time: now + 1 });
    m.bytes.set(SHARED_NEW, new Uint8Array(4).buffer);
    m.release();
    if (!(await until(() => !!undoBtn()))) bad.push('「모두 지우기」 뒤 되돌리기가 뜨지 않음(시험 틀)');
    await settle();
    const kept = [...m.rows.keys()].sort();
    if (!m.rows.has(recentId('new.skp', 5)) || !m.bytes.has(recentId('new.skp', 5))) bad.push(`(가) 누른 뒤 연 파일 「new.skp」의 저장 사본이 함께 지워짐 — 남은 줄 [${kept.join(', ')}]`);
    if (m.rows.get(recentId('r2.skp', 12))?.time !== now + 1 || !m.bytes.has(recentId('r2.skp', 12))) bad.push('(가) 누른 뒤 다시 연 「r2.skp」가 함께 지워짐');
    if (!m.bytes.has(SHARED_NEW)) bad.push('(가) 누른 뒤 들어온 공유 받은 사본이 함께 지워짐(열기 전에 사라짐)');
    if (m.rows.has(recentId('r1.skp', 11)) || m.bytes.has(recentId('r1.skp', 11))) bad.push('(가) 누를 때 있던 「r1.skp」가 남음(지워야)');
    if (m.bytes.has(SHARED_OLD)) bad.push('(가) 누를 때 있던 한 번 쓸 자리가 남음(지금처럼 지워야)');
    if (J(rows()) !== J(['r2.skp', 'new.skp'])) bad.push(`(가) 다시 그린 목록 [${rows().join(', ')}] — r2·new만 남아야`);
    const u = undoBtn();
    if (u) {
      u.click();
      if (!(await until(() => m.rows.has(recentId('r1.skp', 11))))) bad.push('(나) 되돌리기가 지운 「r1.skp」를 돌리지 않음');
      await settle();
      if (m.rows.get(recentId('r2.skp', 12))?.time !== now + 1) bad.push('(나) 되돌리기가 다시 연 「r2.skp」를 옛 시각으로 덮음');
      if (!m.rows.has(recentId('new.skp', 5))) bad.push('(나) 되돌린 뒤 「new.skp」가 없음');
    }
    for (const e of uncaught.slice(errs)) bad.push(`잡히지 않음 — ${e}`);
    expect(bad, `어긴 것 ${bad.length}:\n${bad.join('\n')}`).toEqual([]);
  });

  it('(다) 지킴 확인: 쥐는 사이 바뀐 것이 없으면 지금처럼 저장소를 통째로 비운다(한 번 쓸 자리 포함)', async () => {
    const bad: string[] = [];
    const errs = uncaught.length;
    const m = await fresh([
      ['r1.skp', 0, 11],
      ['r2.skp', 60_000, 12],
    ]);
    if (!(await clickClear(m))) bad.push('「모두 지우기」가 되돌릴 바이트를 읽지 않음(시험 틀)');
    m.release();
    if (!(await until(() => a.recentCard.hidden === true))) bad.push('「모두 지우기」가 목록을 비우지 않음');
    await settle();
    if (m.rows.size || m.bytes.size) bad.push(`(다) 저장소가 남음 — 줄 ${m.rows.size}·바이트 ${m.bytes.size}`);
    if (m.clears !== 1) bad.push(`(다) 통째 비우기 ${m.clears}번(1번이어야 — 지금처럼)`);
    if (!undoBtn()) bad.push('(다) 되돌리기가 없음');
    for (const e of uncaught.slice(errs)) bad.push(`잡히지 않음 — ${e}`);
    expect(bad, `어긴 것 ${bad.length}:\n${bad.join('\n')}`).toEqual([]);
  });
});
