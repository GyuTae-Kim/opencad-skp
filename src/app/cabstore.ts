/**
 * 617차: 장의 보관함(DOM 없음) — 늘 쓰는 장의 모양(protocol.ts CabBody)과 바꿀 수 있는 크기를 이 브라우저의 IndexedDB에 두고, 파일로 주고받는다. 이 기기 밖으로 나가지 않는다. 화면은 runview.ts, 옮기고 짓는 것은 워커의 convert/cabs.ts다.
 *
 * - 길이는 모두 mm이라 어느 단위의 파일에서 보관했든 같은 크기다
 * - 재질은 이름과 색으로 담는다. 보관함에 이름은 같고 색이 다른 재질이 이미 있으면 새로 들어오는 것의 이름에 번호를 붙인다: 다른 파일의 「화이트」끼리 한 재질로 묶여 같은 원판에 앉지 않게
 * - 읽은 값은 하나씩 확인한다(차례와 수가 맞지 않으면 그 장을 버린다). 저장이 막히면 이 창에서만 쓴다. 이 앱보다 새 판(v > 1)이 적은 것은 읽지 않는다
 */
import type { CabBody } from './protocol';
import type { Limit } from './runjob';

const [DB, STORE] = ['opencad-skp-cabs', 'cabs'];
export const KINDS = { base: '아래장', wall: '위장', tall: '키큰장' } as const;
export type CabKind = keyof typeof KINDS;
export const HANDS = { none: '문의 쪽 없음', left: '왼쪽 문', right: '오른쪽 문' } as const;
export type Hand = keyof typeof HANDS;
/** 이름의 길이 */
export const NAME = 60;
export interface Cab {
  id: string;
  name: string;
  kind: CabKind;
  hand: Hand;
  /** 보관할 때의 폭 · 깊이 · 높이와, 저마다 바꿀 수 있는 한계 */
  size: [number, number, number];
  lim: [Limit, Limit, Limit];
  body: CabBody;
}

type Obj = Record<string, unknown>;
const obj = (v: unknown): Obj | null => (typeof v === 'object' && v !== null && !Array.isArray(v) ? (v as Obj) : null);
const list = (v: unknown): unknown[] => (Array.isArray(v) ? v : []);
const real = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);
const whole = (v: unknown, lo: number, hi: number): v is number => Number.isInteger(v) && (v as number) >= lo && (v as number) < hi;

// ───────────────────────── 글로 옮기기 ─────────────────────────

const pack = (a: Int32Array | Float32Array): string => { let s = ''; for (const c of new Uint8Array(a.buffer, a.byteOffset, a.byteLength)) s += String.fromCharCode(c); return btoa(s); };
function unpack<T extends Int32Array | Float32Array>(v: unknown, C: new (b: ArrayBuffer | ArrayLike<number>) => T): T | null {
  // 브라우저의 저장소에서 온 것은 배열 그대로다. 다른 창에서 온 것이어도 읽는다
  if (ArrayBuffer.isView(v)) return Object.prototype.toString.call(v) === `[object ${C.name}]` ? (v instanceof C ? v : new C(v as unknown as ArrayLike<number>)) : null;
  if (typeof v !== 'string') return null;
  try {
    const s = atob(v);
    if (s.length % 4) return null;
    const b = new Uint8Array(s.length);
    for (let k = 0; k < s.length; k++) b[k] = s.charCodeAt(k);
    return new C(b.buffer);
  } catch {
    return null;
  }
}
const ARRAYS = ['faces', 'tris', 'segs', 'ends'] as const;
function readBody(v: unknown): CabBody | null {
  const e = obj(v);
  if (!e) return null;
  const nodes = list(e.nodes).map((x) => list(x));
  const n = nodes.length;
  if (!n || nodes.some(([up, kind, name, def], k) => !whole(up, k ? 0 : -1, k || 1) || (k === 0 && up !== -1) || !whole(kind, 0, 8) || typeof name !== 'string' || typeof def !== 'string')) return null;
  const mats = list(e.mats).map((x) => list(x));
  if (mats.some(([name, color, textured]) => typeof name !== 'string' || list(color).length !== 4 || !list(color).every((c) => real(c) && c >= 0 && c <= 1) || typeof textured !== 'boolean')) return null;
  const meshes = list(e.meshes).map((x) => list(x));
  if (meshes.some(([a, b]) => !whole(a, -1, mats.length) || (b !== null && !whole(b, -1, mats.length)))) return null;
  const sets = list(e.sets);
  if (!sets.every((x) => whole(x, 0, 3))) return null;
  const [faces, tris, segs, ends] = ARRAYS.map((k) => unpack(e[k], Int32Array)) as (Int32Array | null)[];
  const [size, axes] = [unpack(e.size, Float32Array), unpack(e.axes, Float32Array)];
  if (!faces || !tris || !segs || !ends || !size || !axes || faces.length % 3 || segs.length % 3 || ends.length !== 2 * segs.length || size.length !== 3 * n || axes.length !== 9 * n || !size.every(Number.isFinite) || !axes.every(Number.isFinite)) return null;
  let sum = 0;
  for (let k = 0; k < faces.length; k += 3) { if (!whole(faces[k], 0, meshes.length) || !whole(faces[k + 1], 0, n) || faces[k + 2]! < 1) return null; sum += faces[k + 2]!; }
  if (!sum || 9 * sum !== tris.length) return null;
  for (let k = 0; k < segs.length; k += 3) if (!whole(segs[k], 0, sets.length) || !whole(segs[k + 1], 0, n)) return null;
  const irons = list(e.irons).map((l) => list(l));
  if (irons.some((l) => !l.every((x) => whole(x, 0, n)))) return null;
  const kits = list(e.kits).flatMap((x) => { const k = obj(x); const at = list(k?.at); return at.length && at.length % 3 === 0 && at.every(real) ? [{ at: at as number[], ...(k!.run === true ? { run: true as const } : {}) }] : []; });
  return { nodes: nodes as CabBody['nodes'], size, axes, mats: mats as CabBody['mats'], meshes: meshes as CabBody['meshes'], faces, tris, sets: sets as number[], segs, ends, irons: irons as number[][], kits, low: real(e.low) && e.low >= 0 && e.low < 1e4 ? e.low : 0 };
}
const length = (v: unknown): v is number => real(v) && v > 0 && v < 1e5;
function readLimit(v: unknown, size: number): Limit {
  const [lo, hi, step] = list(v);
  return length(lo) && length(hi) && hi >= lo && length(step) ? { lo, hi, step } : { lo: size, hi: size, step: 1 };
}
export function readCab(v: unknown): Cab | null {
  const e = obj(v);
  const size = list(e?.size);
  if (!e || typeof e.id !== 'string' || !/^[\w-]{1,40}$/.test(e.id) || typeof e.name !== 'string' || !e.name.trim() || size.length !== 3 || !size.every(length)) return null;
  const body = readBody(e.body);
  const lim = list(e.lim);
  return body && { id: e.id, name: e.name.trim().slice(0, NAME), kind: e.kind === 'wall' || e.kind === 'tall' ? e.kind : 'base', hand: e.hand === 'left' || e.hand === 'right' ? e.hand : 'none', size: size as Cab['size'], lim: [0, 1, 2].map((c) => readLimit(lim[c], (size as number[])[c]!)) as Cab['lim'], body };
}
const packLim = (c: Cab): number[][] => c.lim.map((l) => [l.lo, l.hi, l.step]);

const APP = 'opencad-skp';
export const cabsFile = (l: readonly Cab[]): string => JSON.stringify({ app: APP, type: 'cabs', v: 1, l: l.map((c) => ({ ...c, lim: packLim(c), body: { ...c.body, size: pack(c.body.size), axes: pack(c.body.axes), ...Object.fromEntries(ARRAYS.map((k) => [k, pack(c.body[k])])) } })) });
/** 가져온 파일의 글 → 장들. 이 앱의 보관함이 아니거나 읽을 것이 없으면 null */
export function readCabs(text: string): Cab[] | null {
  try {
    const all = obj(JSON.parse(text.replace(/^\ufeff/, '')));
    const l = all?.app === APP && all.type === 'cabs' && all.v === 1 ? list(all.l).flatMap((x) => readCab(x) ?? []) : [];
    return l.length ? l : null;
  } catch {
    return null;
  }
}

// ───────────────────────── 더하기 ─────────────────────────

const near = (a: readonly number[], b: readonly number[]): boolean => a.every((v, k) => Math.abs(v - b[k]!) < 0.012);
/** 이름은 같고 색이 다른 재질에 번호를 붙인 것 */
function sorted(body: CabBody, had: ReadonlyMap<string, readonly number[]>): CabBody {
  const mats = body.mats.map(([name, color, textured]): CabBody['mats'][number] => {
    let to = name;
    for (let k = 2; had.has(to) && !near(had.get(to)!, color); k++) to = `${name} (${k})`;
    return [to, color, textured];
  });
  return mats.some((m, k) => m[0] !== body.mats[k]![0]) ? { ...body, mats } : body;
}
/** 보관함의 재질마다의 색 */
export const matsOf = (l: readonly Cab[]): Map<string, readonly [number, number, number, number]> => new Map(l.flatMap((c) => c.body.mats.map((m) => [m[0], m[1]] as const)));
const same = (a: ArrayLike<number>, b: ArrayLike<number>): boolean => { if (a.length !== b.length) return false; for (let k = 0; k < a.length; k++) if (a[k] !== b[k]) return false; return true; };
/** 보관함에 더한다. 이름과 모양이 모두 같으면 하나로 두고, 이름만 같으면 번호를 붙인다 */
export function joinCabs(had: readonly Cab[], more: readonly Cab[], idOf: () => string): { cabs: Cab[]; added: Cab[] } {
  const cabs = [...had];
  const added: Cab[] = [];
  for (const x of more) {
    if (cabs.some((c) => c.name === x.name && c.kind === x.kind && c.hand === x.hand && same(c.body.tris, x.body.tris) && same(packLim(c).flat(), packLim(x).flat()))) continue;
    let name = x.name;
    for (let k = 2; cabs.some((c) => c.name === name); k++) name = `${x.name.slice(0, NAME - 5)} (${k})`;
    const one = { ...x, id: cabs.some((c) => c.id === x.id) ? idOf() : x.id, name, body: sorted(x.body, matsOf(cabs)) };
    cabs.push(one);
    added.push(one);
  }
  return { cabs, added };
}

// ───────────────────────── 이 브라우저에 ─────────────────────────

async function run<T>(mode: IDBTransactionMode, go: (s: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  const db = await new Promise<IDBDatabase>((ok, no) => {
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
/** 채우던 벽을 적는 열쇠. 장의 id로는 쓸 수 없는 글이다 */
const DRAFT = '#draft';
/** 이 창에서만 쓰는 것: 저장이 막혔을 때 */
let session: { cabs: Cab[]; draft: unknown } | null = null;
/** 처음으로(시험) */
export const resetCabs = (): void => void (session = null);
export async function loadCabs(): Promise<{ cabs: Cab[]; draft: unknown }> {
  if (session) return session;
  try {
    const [keys, all] = [await run('readonly', (s) => s.getAllKeys()), await run('readonly', (s) => s.getAll() as IDBRequest<unknown[]>)];
    const at = keys.indexOf(DRAFT);
    // 놓은 차례대로
    const l = all.flatMap((v, k) => { if (k === at) return []; const c = readCab(v); return c ? [{ c, no: Number(obj(v)?.no) || 0 }] : []; });
    return { cabs: l.sort((a, b) => a.no - b.no).map((x) => x.c), draft: at < 0 ? null : all[at] };
  } catch {
    return (session = { cabs: [], draft: null });
  }
}
/** 두지 못했으면 false: 이 창에서만 쓴다. was: 두기 전의 것 */
export async function saveCabs(cabs: readonly Cab[], was: readonly Cab[]): Promise<boolean> {
  if (session) session.cabs = [...cabs];
  try {
    for (const c of was) if (!cabs.some((x) => x.id === c.id)) await run('readwrite', (s) => s.delete(c.id));
    for (const [no, c] of cabs.entries()) if (was[no] !== c) await run('readwrite', (s) => s.put({ ...c, lim: packLim(c), no: no + 1 }, c.id));
    return !session;
  } catch {
    session = { cabs: [...cabs], draft: session?.draft ?? null };
    return false;
  }
}
export async function saveDraft(draft: unknown): Promise<void> {
  if (session) { session.draft = draft; return; }
  try {
    await run('readwrite', (s) => s.put(draft, DRAFT));
  } catch {
    // 장은 그대로 두고, 채우던 벽만 이 창에서만 쓴다
  }
}
