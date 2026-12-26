/**
 * 609차: 모은 현장들(pool.ts)을 이 브라우저의 IndexedDB에 둔다. 며칠에 걸쳐 자르므로 창을 닫아도 남아야 하고, 윤곽까지 들어 localStorage에 두기에는 크다. 함께 앉히기로 고른 재질의 짝은 localStorage에 지문으로만 둔다.
 *
 * - 저장하는 것은 하나다(지금의 모음). 따로 남기려면 파일로 저장한다. 저장이 막혔으면 이 창에서만 쓴다
 * - 거듭 적으면 마지막 것만 남게 앞의 것이 끝난 다음에 적는다
 */
const [DB, STORE, KEY] = ['opencad-skp-pool', 'pool', 'now'];
export const SAME_KEY = 'opencad-skp.same-boards';
const MOST = 500;

function open(): Promise<IDBDatabase> {
  return new Promise((ok, no) => {
    let r: IDBOpenDBRequest;
    try {
      r = indexedDB.open(DB, 1);
    } catch (e) {
      return no(e as Error);
    }
    r.onupgradeneeded = () => { r.result.createObjectStore(STORE); };
    r.onsuccess = () => ok(r.result);
    r.onerror = () => no(r.error ?? new Error('저장소를 열지 못함'));
    r.onblocked = () => no(new Error('저장소가 막힘'));
  });
}
async function run<T>(mode: IDBTransactionMode, go: (s: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  const db = await open();
  try {
    return await new Promise<T>((ok, no) => {
      const t = db.transaction(STORE, mode);
      const r = go(t.objectStore(STORE));
      t.oncomplete = () => ok(r.result);
      t.onerror = t.onabort = () => no(t.error ?? new Error('저장하지 못함'));
    });
  } finally {
    db.close();
  }
}
/** 적어 둔 글. 없거나 읽을 수 없으면 null */
export async function loadPool(): Promise<string | null> {
  try {
    const got = await run<unknown>('readonly', (s) => s.get(KEY) as IDBRequest<unknown>);
    return typeof got === 'string' ? got : null;
  } catch {
    return null;
  }
}
let line: Promise<boolean> = Promise.resolve(true);
let next: string | null | undefined;
/** 적는다(null이면 지운다). 두지 못했으면 false */
export function savePool(text: string | null): Promise<boolean> {
  const idle = next === undefined;
  next = text;
  if (!idle) return line;
  return (line = line.then(async () => {
    const now = next!;
    next = undefined;
    try {
      await (now === null ? run('readwrite', (s) => s.delete(KEY)) : run('readwrite', (s) => s.put(now, KEY)));
      return true;
    } catch {
      return now === null;
    }
  }));
}

/** 같은 판으로 고른 짝들의 지문. 새로 고른 것이 뒤다 */
export function loadSame(storage: Pick<Storage, 'getItem'> | null): [string, string][] {
  try {
    const v = JSON.parse(storage?.getItem(SAME_KEY) ?? '[]') as unknown;
    return (Array.isArray(v) ? (v as unknown[]) : []).flatMap((x): [string, string][] => (Array.isArray(x) && x.length === 2 && x.every((s) => typeof s === 'string' && /^[0-9a-f]{8}$/.test(s)) ? [x as [string, string]] : []));
  } catch {
    return [];
  }
}
/** on: 같은 판으로 골랐다, 아니면 따로로 고쳤다 */
export function saveSame(storage: Storage | null, a: string, b: string, on: boolean): void {
  const l = loadSame(storage).filter(([x, y]) => !((x === a && y === b) || (x === b && y === a)));
  if (on) l.push([a, b]);
  try {
    storage?.setItem(SAME_KEY, JSON.stringify(l.slice(-MOST)));
  } catch {
    // 이번에만 쓴다
  }
}
