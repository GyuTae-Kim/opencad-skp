/**
 * 378차(작업자가 고름 — 오류 뒤 회복 흐름): 최근 문서 저장소(IndexedDB) 연결을 브라우저가 닫은 뒤에도 다음 부름이 다시 연다.
 * 전에는 연 연결을 약속으로 한 번만 쥐고(src/app/recent.ts idbBackend) 판 올림(versionchange)·열기 실패 때만 버려, 브라우저가 연결을 닫으면
 * (사이트 데이터 지움·저장소 오류 — 강제 닫기, 닫힌 연결의 transaction()은 InvalidStateError) 새로 고칠 때까지 모든 부름이 실패했다:
 * 최근 문서 목록이 비고, 새로 연 파일을 기억하지 못하고, 남아 있는 사본을 누르면 거짓 「이 브라우저에 저장해 둔 사본이 지워졌습니다」
 * (app.ts openRecent — 저장소 open이 null).
 * 가짜 IndexedDB는 multitab268 꼴(열 때마다 새 연결, 닫힌 연결의 transaction은 InvalidStateError) + 브라우저가 닫기(forceClose — close 사건).
 */
import { describe, expect, it } from 'vitest';
import { RECENT_STORE, RecentStore, idbBackend, recentId } from '../../src/app/recent';

type Handler = ((ev: Event) => void) | null;
interface FakeReq {
  result: unknown;
  error: unknown;
  onsuccess: Handler;
  onerror: Handler;
  onblocked?: Handler;
  onupgradeneeded?: Handler;
}
interface FakeStore {
  getAll(): FakeReq;
  getAllKeys(): FakeReq;
  get(key: string): FakeReq;
  put(value: unknown, key?: string): FakeReq;
  delete(key: string): FakeReq;
  clear(): FakeReq;
}

/** 작은 가짜 IndexedDB: 열 때마다 새 연결(plan의 앞에서 꺼낸 끝 꼴 — 비면 열림) */
class FakeIdb {
  /** 최근 문서 줄(keyPath id) */
  readonly rows = new Map<string, unknown>();
  /** 파일 바이트(열쇠 = 줄 id) */
  readonly bytes = new Map<string, unknown>();
  readonly stores = new Set<string>();
  plan: ('error' | 'ok')[] = [];
  /** 열기 요청 수 */
  opens = 0;
  /** 연 연결(다시 열 때마다 하나) */
  readonly conns: FakeDb[] = [];
  open(): FakeReq {
    const req: FakeReq = { result: undefined, error: null, onsuccess: null, onerror: null, onblocked: null, onupgradeneeded: null };
    const end = this.plan.shift() ?? 'ok';
    this.opens++;
    setTimeout(() => {
      if (end === 'error') {
        // 열기 자체가 실패(storagefail258 꼴 — 이 창에서는 열 수 없음)
        req.error = new DOMException('이 창에서는 IndexedDB를 열 수 없다', 'InvalidStateError');
        req.onerror?.(new Event('error'));
        return;
      }
      const fresh = this.stores.size === 0;
      const d = new FakeDb(this);
      this.conns.push(d);
      req.result = d;
      if (fresh) req.onupgradeneeded?.(new Event('upgradeneeded'));
      req.onsuccess?.(new Event('success'));
    }, 0);
    return req;
  }
}
class FakeDb {
  onversionchange: Handler = null;
  onclose: Handler = null;
  closed = false;
  /** 닫힌 연결이 아닌 다른 까닭으로 transaction이 던질 오류 이름(null이면 던지지 않음) */
  fail: string | null = null;
  readonly objectStoreNames: { contains(name: string): boolean };
  constructor(private readonly idb: FakeIdb) {
    this.objectStoreNames = { contains: (name) => idb.stores.has(name) };
  }
  createObjectStore(name: string): void {
    this.idb.stores.add(name);
  }
  transaction(): FakeTx {
    if (this.closed) throw new DOMException('The database connection is closing.', 'InvalidStateError');
    if (this.fail) throw new DOMException('저장소가 없다', this.fail);
    return new FakeTx(this.idb);
  }
  close(): void {
    this.closed = true;
  }
  /** 브라우저가 연결을 닫음(강제 닫기 — 닫힘 표시 뒤 close 사건) */
  forceClose(): void {
    this.closed = true;
    this.onclose?.(new Event('close'));
  }
}
class FakeTx {
  oncomplete: Handler = null;
  onerror: Handler = null;
  onabort: Handler = null;
  error: unknown = null;
  private left = 0;
  private over = false;
  /** 끝날 때 한꺼번에 적는 쓰기 */
  private readonly writes: (() => void)[] = [];
  constructor(private readonly idb: FakeIdb) {
    setTimeout(() => this.check(), 0);
  }
  objectStore(name: string): FakeStore {
    const map = name === RECENT_STORE ? this.idb.rows : this.idb.bytes;
    const ask = (read: () => unknown, write?: () => void): FakeReq => {
      const r: FakeReq = { result: undefined, error: null, onsuccess: null, onerror: null };
      this.left++;
      setTimeout(() => {
        if (this.over) return;
        r.result = read();
        if (write) this.writes.push(write);
        r.onsuccess?.(new Event('success'));
        this.left--;
        this.check();
      }, 0);
      return r;
    };
    return {
      getAll: () => ask(() => [...map.values()]),
      getAllKeys: () => ask(() => [...map.keys()]),
      get: (key) => ask(() => map.get(key)),
      put: (value, key) => ask(() => key, () => void map.set(key ?? (value as { id: string }).id, value)),
      delete: (key) => ask(() => undefined, () => void map.delete(key)),
      clear: () => ask(() => undefined, () => map.clear()),
    };
  }
  abort(): void {
    this.over = true;
    this.onabort?.(new Event('abort'));
  }
  private check(): void {
    if (this.over || this.left) return;
    this.over = true;
    for (const w of this.writes) w();
    this.oncomplete?.(new Event('complete'));
  }
}

/** 파일 하나(a.skp 10바이트)를 기억해 둔 저장소 */
async function remembered(): Promise<{ idb: FakeIdb; store: RecentStore }> {
  const idb = new FakeIdb();
  const store = new RecentStore(idbBackend(idb as unknown as IDBFactory));
  expect(await store.add('a.skp', new Blob([new Uint8Array(10)]), 1_000), '처음 기억').toBe(true);
  expect(idb.conns.length, '처음 연결 하나').toBe(1);
  return { idb, store };
}

describe('378차: 브라우저가 최근 문서 저장소 연결을 닫은 뒤 다음 부름이 다시 연다', () => {
  it('(가) 닫힌 뒤 목록·남은 사본 다시 열기·새 파일 기억이 모두 되고, 다시 연 연결은 하나', async () => {
    const { idb, store } = await remembered();
    idb.conns[0]!.forceClose();
    const list = await store.list();
    const got = await store.open(recentId('a.skp', 10), 2_000);
    const added = await store.add('b.skp', new Blob([new Uint8Array(20)]), 3_000);
    const after = await store.list();
    expect.soft(list.map((e) => e.name), '① 닫힌 뒤 목록(전: 빈 목록)').toEqual(['a.skp']);
    expect.soft(got?.entry.name ?? null, '② 남은 사본 다시 열기(전: null — 「사본이 지워졌습니다」 거짓 알림)').toBe('a.skp');
    expect.soft(added, '③ 새로 연 파일 기억(전: false)').toBe(true);
    expect.soft(after.map((e) => e.name), '③ 기억한 뒤 목록(새것부터)').toEqual(['b.skp', 'a.skp']);
    expect.soft(idb.conns.length, '④ 다시 연 연결은 하나 — 부를 때마다 새로 열지 않음').toBe(2);
    expect.soft(idb.conns[1]?.closed, '④ 다시 연 연결은 열린 채(다음 부름이 다시 씀)').toBe(false);
  });

  it('(나) 닫힌 연결을 함께 만난 두 부름도 연결을 하나만 다시 연다(먼저 다시 연 것을 버리지 않음)', async () => {
    const { idb, store } = await remembered();
    idb.conns[0]!.forceClose();
    const [x, y] = await Promise.all([store.list(), store.list()]);
    expect.soft(x.map((e) => e.name), '첫 부름').toEqual(['a.skp']);
    expect.soft(y.map((e) => e.name), '둘째 부름').toEqual(['a.skp']);
    expect.soft(idb.conns.length, '다시 연 연결 하나(셋이면 둘째 부름이 첫 부름의 새 연결을 버림)').toBe(2);
  });

  it('(다) 열기 자체의 실패는 한 번 더 열지 않고 그대로(다음 부름이 새로 연다 — 있던 길), 닫힌 연결이 아닌 오류도 다시 열지 않는다', async () => {
    const idb = new FakeIdb();
    const store = new RecentStore(idbBackend(idb as unknown as IDBFactory));
    idb.plan = ['error'];
    expect.soft(await store.list(), '열기 실패 — 빈 목록').toEqual([]);
    expect.soft(idb.opens, '열기 실패 — 열기 요청 하나(다시 열기 없음)').toBe(1);
    expect.soft(await store.add('a.skp', new Blob([new Uint8Array(10)]), 1_000), '다음 부름은 새로 열어 기억').toBe(true);
    expect.soft(idb.opens, '다음 부름 — 열기 요청 둘째').toBe(2);
    idb.conns[0]!.fail = 'NotFoundError';
    expect.soft(await store.list(), '닫힌 연결이 아닌 오류 — 빈 목록').toEqual([]);
    expect.soft(idb.opens, '닫힌 연결이 아닌 오류 — 다시 열지 않음').toBe(2);
  });
});
