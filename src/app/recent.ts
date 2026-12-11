/**
 * 최근 문서: 고른 파일(또는 끌어다 놓은 파일)을 연 뒤 이 브라우저의 IndexedDB에만 저장한다(서버로 보내지 않는다).
 * 휴대폰 브라우저는 뒤로 보낸 탭(특히 WebGL 페이지)을 버렸다가 돌아오면 다시 읽어, 열어 둔 파일을 다시 골라야 한다 —
 * 시작 화면의 최근 문서에서 바로 다시 연다.
 *
 * - 새것부터 8개까지, 60 MB보다 큰 파일은 저장하지 않는다(예제 모형도 저장하지 않는다).
 * - 같은 이름·같은 크기는 한 항목(다시 열면 시간만 새로).
 * - 목록은 이름·크기·시간만 읽는다(파일 바이트는 따로 두어, 목록을 그릴 때 수백 MB를 읽지 않게).
 * - 파일은 고른 File(Blob) 그대로 저장한다 — 브라우저가 IndexedDB 쪽으로 옮겨 적어 화면이 바이트를 통째로 읽지 않는다.
 *   Blob을 받지 않는 저장소면 바이트(ArrayBuffer)로 다시 해 본다. 꺼낼 때는 둘 다 올 수 있다(예전 항목과 서비스 워커가 넣은 공유 파일은 ArrayBuffer).
 * - IndexedDB를 쓸 수 없으면(비공개 창 등) 조용히 빈 목록.
 * 순서·개수·크기 규칙은 저장소 바탕(RecentBackend)을 바꿔 끼워 시험한다.
 */

import { nameOrder } from './format';

export interface RecentEntry {
  /** `${이름}:${크기}` */
  id: string;
  name: string;
  /** 바이트 */
  size: number;
  /** 마지막으로 연 시각(ms) */
  time: number;
}

/** 저장소 바탕: 이름·크기·시간(목록)과 파일 바이트를 따로 둔다 */
export interface RecentBackend {
  entries(): Promise<RecentEntry[]>;
  /** 항목과 파일(Blob 또는 바이트)을 함께 저장(같은 id는 바꾼다) */
  put(entry: RecentEntry, data: RecentData): Promise<void>;
  /** 항목만 바꾼다(시간 새로) */
  touch(entry: RecentEntry): Promise<void>;
  /** 저장한 파일(바이트로 저장한 것도 Blob으로 감싸 낸다 — 워커로는 Blob을 넘긴다) */
  data(id: string): Promise<Blob | null>;
  /** 바이트 저장소의 열쇠들(최근 문서 id와 한 번 쓸 자리 shared:…) */
  dataKeys(): Promise<string[]>;
  remove(ids: readonly string[]): Promise<void>;
  clear(): Promise<void>;
}

export const RECENT_MAX = 8;
export const RECENT_MAX_BYTES = 60 * 1024 * 1024;
export const RECENT_DB = 'opencad-skp';
export const RECENT_STORE = 'recent';
/** 파일 바이트(목록과 따로) */
export const RECENT_DATA_STORE = 'recent-data';

export const recentId = (name: string, size: number): string => `${name}:${size}`;

/** 저장한 파일: Blob(File) 또는 바이트(예전 항목·서비스 워커가 넣은 공유 파일) */
export type RecentData = Blob | ArrayBuffer;

/** 최근 문서 id(이름:크기) → 이름. 한 번 쓸 자리(shared:시각:이름)도 이름을 꺼낸다 */
export function nameOfRecentId(id: string): string {
  if (id.startsWith('shared:')) return id.replace(/^shared:\d+:/, '') || 'shared.skp';
  const i = id.lastIndexOf(':');
  return (i > 0 && /^\d+$/.test(id.slice(i + 1)) ? id.slice(0, i) : id) || 'shared.skp';
}

/** 한 번 쓸 자리(공유 받은 큰 파일 shared:시각:이름)를 버리는 나이: 앱이 열면 곧바로 꺼내 지우므로, 이만큼 남은 것은 열다 멈춘 탭의 사본이다 */
export const SHARED_MAX_AGE_MS = 10 * 60_000;

/** 버릴 한 번 쓸 자리: 지금 열 것(keep)은 두고, 시각이 maxAge보다 멀거나(앞뒤 모두) 읽을 수 없는 것 */
export function staleSharedKeys(keys: readonly string[], keep: string | null, now: number, maxAge = SHARED_MAX_AGE_MS): string[] {
  return keys.filter((k) => {
    if (typeof k !== 'string' || !k.startsWith('shared:') || k === keep) return false;
    const t = Number(/^shared:(\d+):/.exec(k)?.[1]);
    return !Number.isFinite(t) || Math.abs(now - t) > maxAge;
  });
}

/** 저장할 수 있는 크기인지(빈 파일·60 MB 초과는 아님) */
export const canKeepRecent = (size: number): boolean => Number.isFinite(size) && size > 0 && size <= RECENT_MAX_BYTES;

/** 새것부터(같은 시각이면 이름 차례 — 348차: 화면 언어의 자연 순서 nameOrder, 전에는 실행 환경 기본 지역), 모양이 이상한 항목은 뺀다 */
export function sortRecent(list: readonly RecentEntry[]): RecentEntry[] {
  return list
    .filter((e) => e && typeof e.id === 'string' && typeof e.name === 'string' && Number.isFinite(e.size) && Number.isFinite(e.time))
    .map(({ id, name, size, time }) => ({ id, name, size, time }))
    .sort((a, b) => b.time - a.time || nameOrder(a.name, b.name));
}

/** 개수 한도를 넘어 지울 항목 id(오래된 것부터) */
export function overflowIds(list: readonly RecentEntry[], max = RECENT_MAX): string[] {
  return sortRecent(list)
    .slice(Math.max(0, max))
    .map((e) => e.id);
}

/** 최근 문서 시각 글: 방금 · n분 전 · n시간 전 · 날짜(YYYY-MM-DD, 그 시각 지역 날짜) */
export function recentTimeText(time: number, now: number): string {
  const dt = now - time;
  if (!Number.isFinite(dt)) return '';
  if (dt < 60_000) return '방금';
  if (dt < 3_600_000) return `${Math.floor(dt / 60_000)}분 전`;
  if (dt < 86_400_000) return `${Math.floor(dt / 3_600_000)}시간 전`;
  const d = new Date(time);
  // 날짜로 나타낼 수 없는 시각(깨진 기록의 범위 밖 수)은 위 수가 아닌 때처럼 빈 글
  if (Number.isNaN(d.getTime())) return '';
  const p = (n: number): string => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

/**
 * 382차: recentTimeText 글이 다음에 바뀌기까지 ms — 방금은 1분이 찰 때, n분 전은 n+1분, n시간 전은 n+1시간(24시간이면 날짜). 날짜(하루 넘음)·수가 아님은 바뀌지 않는다(Infinity)
 */
export function recentNextChange(time: number, now: number): number {
  const dt = now - time;
  if (!(dt < 86_400_000) || !Number.isFinite(dt)) return Infinity;
  const step = dt < 3_600_000 ? 60_000 : 3_600_000;
  return (Math.max(0, Math.floor(dt / step)) + 1) * step - dt;
}

/**
 * 266차: 시계를 뒤로 돌려 지금(now) 뒤로 적힌 다른 항목(미래 시각)은 지금 바로 앞으로 고쳐 적는다(미래 항목끼리 차례는 그대로 — 시각 고정).
 * 방금 연 것(id)이 맨 앞이라 넘친 것 지우기가 그것을 지우지 않는다(전에는 목록이 차 있으면 방금 연 파일이 곧바로 지워지고, 다시 연 파일은 맨 뒤로 갔다).
 * 고쳐 적기에 실패해도 그대로 간다. 고친 목록(새것부터)
 */
async function pinFuture(b: RecentBackend, list: readonly RecentEntry[], id: string, now: number): Promise<RecentEntry[]> {
  const out = sortRecent(list);
  let i = 0;
  for (const e of out) if (e.id !== id && e.time >= now) await b.touch(Object.assign(e, { time: now - ++i })).catch(() => undefined);
  return out;
}

export class RecentStore {
  constructor(private readonly backend: RecentBackend | null = idbBackend()) {}

  /** 새것부터 최대 8개(못 읽으면 빈 목록) */
  async list(): Promise<RecentEntry[]> {
    if (!this.backend) return [];
    try {
      return sortRecent(await this.backend.entries()).slice(0, RECENT_MAX);
    } catch {
      return [];
    }
  }

  /** 연 파일 저장(크기 한도 밖이면 저장하지 않음 — Blob을 받지 않는 저장소면 바이트로 한 번 더). 저장했으면 true */
  async add(name: string, data: RecentData, now = Date.now()): Promise<boolean> {
    // Blob은 size, 바이트는 byteLength
    const size = (data as Blob).size ?? (data as ArrayBuffer).byteLength;
    if (!this.backend || !canKeepRecent(size)) return false;
    try {
      const entry: RecentEntry = { id: recentId(name, size), name, size, time: now };
      const b = this.backend;
      const put = (): Promise<void> => b.put(entry, data).catch(async () => b.put(entry, data instanceof Blob ? await data.arrayBuffer() : data));
      // 484차: 저장 공간이 차면(QuotaExceededError — MDN 저장 한도: try…catch로 처리, 버릴 때는 가장 오래 쓰지 않은 것부터 LRU) 가장 오래된 최근 문서부터
      // 새 파일 크기만큼 지우고 한 번 더(되풀이 0). 넘침이 아니거나 지울 옛 항목이 없으면 그대로 실패(전에는 넘침도 삼켜 새 파일을 기억하지 못했다)
      await put().catch(async (e: unknown) => {
        if (!(e instanceof DOMException && e.name === 'QuotaExceededError')) throw e;
        const old: string[] = [];
        let freed = 0;
        for (const x of sortRecent(await b.entries()).reverse()) {
          if (freed >= size) break;
          if (x.id === entry.id) continue;
          old.push(x.id);
          freed += x.size;
        }
        if (!old.length) throw e;
        await b.remove(old);
        await put();
      });
      const extra = overflowIds(await pinFuture(this.backend, await this.backend.entries(), entry.id, now));
      if (extra.length) await this.backend.remove(extra);
      return true;
    } catch {
      /* 저장 공간을 쓸 수 없는 환경(비공개 창·저장 공간 부족 등) */
      return false;
    }
  }

  /** 저장한 파일(다시 열기 — 시간을 새로 한다). 없으면 null(줄은 있는데 바이트가 없거나 다른 꼴이면 그 줄도 지운다) */
  async open(id: string, now = Date.now()): Promise<{ entry: RecentEntry; data: Blob } | null> {
    if (!this.backend) return null;
    try {
      const list = await this.backend.entries();
      const entry = list.find((e) => e.id === id);
      const data = entry ? await this.backend.data(id) : null;
      if (!entry || !data) {
        // 깨진 기록: 다시 그린 목록에 남아 누를 때마다 찾지 못하지 않게(바이트 읽기가 실패한 때는 아래 catch — 줄을 둔다)
        if (entry) await this.backend.remove([id]).catch(() => undefined);
        return null;
      }
      const fresh = { ...entry, time: now };
      await this.backend.touch(fresh).catch(() => undefined);
      await pinFuture(this.backend, list, id, now);
      return { entry: fresh, data };
    } catch {
      return null;
    }
  }

  /** 한 번 쓸 자리(공유 받은 큰 파일, shared:…)의 파일을 꺼내고 지운다. 없으면 null */
  async take(key: string): Promise<Blob | null> {
    if (!this.backend) return null;
    try {
      const data = await this.backend.data(key);
      await this.backend.remove([key]).catch(() => undefined);
      return data;
    } catch {
      return null;
    }
  }

  /** 앱을 열 때: 남은 한 번 쓸 자리(열다 멈춘 탭의 공유 받은 큰 파일 사본)를 지운다. keep = 지금 열 열쇠. 지운 수 */
  async sweepShared(keep: string | null, now = Date.now()): Promise<number> {
    if (!this.backend) return 0;
    try {
      const stale = staleSharedKeys(await this.backend.dataKeys(), keep, now);
      if (stale.length) await this.backend.remove(stale);
      return stale.length;
    } catch {
      return 0;
    }
  }

  async remove(id: string): Promise<void> {
    try {
      await this.backend?.remove([id]);
    } catch {
      /* 못 지우면 그대로 */
    }
  }

  async clear(): Promise<void> {
    try {
      await this.backend?.clear();
    } catch {
      /* 못 지우면 그대로 */
    }
  }

  /** 364차: 「모두 지우기」를 누를 때 저장소에 있던 것(항목·바이트 열쇠 — clearSeen). 못 읽으면 null(그때는 지금처럼 모두 지운다) */
  async snapshot(): Promise<{ entries: RecentEntry[]; keys: string[] } | null> {
    try {
      return this.backend ? { entries: await this.backend.entries(), keys: await this.backend.dataKeys() } : null;
    } catch {
      return null;
    }
  }

  /**
   * 364차: 「모두 지우기」 — 누를 때(snapshot) 있던 것만 지운다. 되돌릴 바이트를 쥐는 동안(hold — 60 MB까지 읽음) 새로 넣거나 다시 열어
   * 시각이 바뀐 문서(그 사이 연 파일·다른 탭이 넣은 것)와 새 한 번 쓸 자리는 둔다 — 전에는 clear가 그것까지 지워 되돌리기에도 없었다.
   * 그 사이 바뀐 것이 없거나 snapshot이 없으면 지금처럼 clear
   */
  async clearSeen(seen: { entries: readonly RecentEntry[]; keys: readonly string[] } | null): Promise<void> {
    const b = this.backend;
    try {
      if (!b) return;
      if (seen) {
        const was = new Map(seen.entries.map((e) => [e.id, e.time]));
        const keep = new Set((await b.entries()).filter((e) => !was.has(e.id) || !Object.is(was.get(e.id), e.time)).map((e) => e.id));
        for (const k of await b.dataKeys()) if (!was.has(k) && !seen.keys.includes(k)) keep.add(k);
        if (keep.size) return await b.remove([...new Set([...was.keys(), ...seen.keys])].filter((k) => !keep.has(k)));
      }
      await b.clear();
    } catch {
      /* 못 지우면 그대로 */
    }
  }

  /**
   * 317차: 지우기(✕·「모두 지우기」 — id가 null이면 모두) 전에 되돌릴 줄(저장소 그대로)과 바이트를 쥐고 되돌리기를 돌려준다.
   * 크기 합이 한 파일 한도(RECENT_MAX_BYTES)를 넘으면 바이트를 읽지 않고 null(휴대폰 탭에 큰 할당을 만들지 않는다 — 되돌리기 없이 지금처럼 지운다). 없거나 못 읽어도 null.
   * 되돌리기는 원래 이름·크기·마지막 연 시각 그대로 바이트(예전 항목·공유 파일과 같은 꼴 — Blob을 받지 않는 저장소에도 들어감)로 다시 넣는다 —
   * 그 사이 다른 탭이 같은 문서를 넣었으면 그것을 둔다(288차 두 탭). 못 넣으면 그대로
   */
  async hold(id: string | null): Promise<(() => Promise<void>) | null> {
    const b = this.backend!;
    try {
      const list = (await b.entries()).filter((e) => !id || e.id === id);
      if (!list.length || list.reduce((n, e) => n + e.size, 0) > RECENT_MAX_BYTES) return null;
      const bytes = await Promise.all(list.map(async (e) => (await b.data(e.id))!.arrayBuffer()));
      return async () => {
        try {
          for (const [i, e] of list.entries()) if (!(await b.entries()).some((x) => x.id === e.id)) await b.put(e, bytes[i]!);
        } catch {
          /* 못 넣으면 그대로 */
        }
      };
    } catch {
      return null;
    }
  }
}

// ───────────────────────── IndexedDB ─────────────────────────

const done = <T>(r: IDBRequest<T>): Promise<T> =>
  new Promise((resolve, reject) => {
    r.onsuccess = () => resolve(r.result);
    r.onerror = () => reject(r.error);
  });

const finished = (t: IDBTransaction): Promise<void> =>
  new Promise((resolve, reject) => {
    t.oncomplete = () => resolve();
    t.onerror = () => reject(t.error);
    t.onabort = () => reject(t.error ?? new Error('IndexedDB 기록이 취소되었습니다'));
  });

/** IndexedDB 바탕(없거나 못 열면 각 호출이 실패 → RecentStore가 조용히 넘긴다) */
export function idbBackend(given?: IDBFactory): RecentBackend | null {
  let factory = given;
  try {
    factory ??= globalThis.indexedDB;
  } catch {
    /* 막힌 환경(샌드박스 틀 등)은 읽기만 해도 오류 */
  }
  if (!factory) return null;
  const idb = factory;
  let db: Promise<IDBDatabase> | null = null;
  const open = (): Promise<IDBDatabase> => {
    db ??= new Promise<IDBDatabase>((resolve, reject) => {
      let req: IDBOpenDBRequest;
      try {
        req = idb.open(RECENT_DB, 1);
      } catch (e) {
        reject(e);
        return;
      }
      req.onupgradeneeded = () => {
        const d = req.result;
        if (!d.objectStoreNames.contains(RECENT_STORE)) d.createObjectStore(RECENT_STORE, { keyPath: 'id' });
        if (!d.objectStoreNames.contains(RECENT_DATA_STORE)) d.createObjectStore(RECENT_DATA_STORE);
      };
      req.onsuccess = () => {
        const d = req.result;
        // 다른 탭이 판을 올리려 하면 닫아 막지 않는다(다음 호출이 다시 연다)
        d.onversionchange = () => {
          d.close();
          db = null;
        };
        resolve(d);
      };
      req.onerror = () => reject(req.error);
      req.onblocked = () => reject(new Error('IndexedDB가 다른 탭에 막혔습니다'));
    }).catch((e: unknown) => {
      db = null;
      throw e;
    });
    return db;
  };
  /**
   * 378차: 기록을 연다 — 쥔 연결이 닫혀 있으면(브라우저가 닫음: 사이트 데이터 지움·저장소 오류 — 강제 닫기, transaction()이 InvalidStateError)
   * 그 연결을 버리고 한 번만 다시 연다. 전에는 판 올림·열기 실패 때만 버려 새로 고칠 때까지 모든 부름이 실패했다(목록이 비고·새로 연 파일을 기억하지 못하고·
   * 남은 사본을 누르면 거짓 「사본이 지워졌습니다」). 함께 만난 부름은 먼저 다시 연 연결을 함께 쓴다(같은 약속일 때만 버림). 열기 실패·다른 오류는 그대로 던진다
   */
  const tx = async (stores: string | string[], mode: IDBTransactionMode): Promise<IDBTransaction> => {
    const held = open();
    const d = await held;
    try {
      return d.transaction(stores, mode);
    } catch (e) {
      if (!(e instanceof DOMException && e.name === 'InvalidStateError')) throw e;
      if (db === held) db = null;
      return (await open()).transaction(stores, mode);
    }
  };
  const both = [RECENT_STORE, RECENT_DATA_STORE];
  return {
    async entries() {
      const t = await tx(RECENT_STORE, 'readonly');
      return (await done(t.objectStore(RECENT_STORE).getAll())) as RecentEntry[];
    },
    async put(entry, data) {
      const t = await tx(both, 'readwrite');
      // 292차: 바이트 쓰기가 바로 던지면(Blob을 받지 않는 저장소 — DataCloneError) 기록을 취소한다 — 전에는 앞의 줄 쓰기만 저절로 적혀,
      // 바이트로 한 번 더도 못 넣으면 넣지 못한 파일이 목록에 남아 누르면 「찾지 못했습니다」였다
      try {
        t.objectStore(RECENT_STORE).put(entry);
        t.objectStore(RECENT_DATA_STORE).put(data, entry.id);
      } catch (e) {
        t.abort();
        throw e;
      }
      await finished(t);
    },
    async touch(entry) {
      const t = await tx(RECENT_STORE, 'readwrite');
      t.objectStore(RECENT_STORE).put(entry);
      await finished(t);
    },
    async data(id) {
      const t = await tx(RECENT_DATA_STORE, 'readonly');
      const v = await done(t.objectStore(RECENT_DATA_STORE).get(id));
      return v instanceof Blob ? v : v instanceof ArrayBuffer ? new Blob([v]) : null;
    },
    async dataKeys() {
      const t = await tx(RECENT_DATA_STORE, 'readonly');
      return ((await done(t.objectStore(RECENT_DATA_STORE).getAllKeys())) as IDBValidKey[]).filter((k): k is string => typeof k === 'string');
    },
    async remove(ids) {
      const t = await tx(both, 'readwrite');
      for (const id of ids) {
        t.objectStore(RECENT_STORE).delete(id);
        t.objectStore(RECENT_DATA_STORE).delete(id);
      }
      await finished(t);
    },
    async clear() {
      const t = await tx(both, 'readwrite');
      t.objectStore(RECENT_STORE).clear();
      t.objectStore(RECENT_DATA_STORE).clear();
      await finished(t);
    },
  };
}
