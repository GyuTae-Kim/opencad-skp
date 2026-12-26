/**
 * 613차: 철물 구멍의 틀(setsview.ts)을 이 브라우저 localStorage의 한 열쇠에 기억한다. 쓰는 철물은 작업장의 것이라 파일마다가 아니라 어디서나 쓴다. 처음에는 비어 있다: 어느 회사의 규격도 앱에 넣지 않는다.
 *
 * - 다른 기기로 옮기는 파일(JSON)도 같은 꼴이다. 더할 때 이름과 내용이 모두 같은 것은 하나로 두고, 이름만 같으면 번호를 붙인다
 * - 길이는 mm이다. 모형의 단위와 상관없이 같은 틀이다
 * - 읽은 값은 하나씩 확인하고 읽을 수 없는 틀은 버린다. 저장이 막히면 이 창에서만 쓴다. 이 앱보다 새 판(v > 1)이 적은 것은 읽지도 쓰지도 않는다. 모르는 칸은 다시 쓸 때 그대로 둔다
 */
import type { HoleSet, SetHole, SetSide } from '../convert/holesets';
import type { V3 } from '../convert/remesh';
import { SETS_KEY } from './setkey';

/** 이름의 길이 */
export const NAME = 60;
let session: HoleSet[] | null = null;
/** 처음으로(시험) */
export const resetSets = (): void => void (session = null);

type Obj = Record<string, unknown>;
const obj = (v: unknown): Obj | null => (typeof v === 'object' && v !== null && !Array.isArray(v) ? (v as Obj) : null);
const list = (v: unknown): unknown[] => (Array.isArray(v) ? v : []);
const real = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v) && Math.abs(v) < 1e6;
function stored(storage: Pick<Storage, 'getItem'> | null): Obj | null {
  try {
    const all = obj(JSON.parse(storage?.getItem(SETS_KEY) ?? 'null')) ?? {};
    return typeof all.v === 'number' && all.v > 1 ? null : all;
  } catch {
    return {};
  }
}
const packSide = ({ holes, edge }: SetSide): unknown => [edge ? 1 : 0, holes.map((x) => [x.d, x.depth ?? 0, x.u, x.v])];
function readSide(v: unknown): SetSide | null {
  const [edge, l] = list(v);
  const holes = list(l).map((x): SetHole | null => {
    const [d, depth, u, w] = list(x);
    // 깊이 0은 뚫린 것이다
    return real(d) && d > 0 && real(depth) && depth >= 0 && real(u) && real(w) ? { d, depth: depth || null, u, v: w } : null;
  });
  return holes.length && holes.every((x): x is SetHole => !!x) ? { edge: edge === 1, holes } : null;
}
const point = (v: unknown): V3 | null => { const l = list(v); return l.length === 3 && l.every(real) ? (l as unknown as V3) : null; };
/** 614차: 모은 현장(pool.ts)에도 같은 꼴로 담는다 */
export const pack = (s: HoleSet): Obj => ({
  i: s.id, n: s.name, s: packSide(s.side), ...(s.hand ? { h: 1 } : {}), ...(s.pitch ? { p: s.pitch } : {}),
  ...(s.mate ? { m: [packSide(s.mate.side), s.mate.o, s.mate.u, s.mate.v] } : {}), ...(s.goods ? { g: s.goods } : {}),
});
export function read(v: unknown): HoleSet | null {
  const e = obj(v);
  const side = readSide(e?.s);
  if (!e || !side || typeof e.n !== 'string' || !e.n.trim() || typeof e.i !== 'string' || !e.i) return null;
  const [ms, mo, mu, mv] = list(e.m);
  const [mate, o, u, w] = [readSide(ms), point(mo), point(mu), point(mv)];
  return {
    id: e.i.slice(0, 40), name: e.n.trim().slice(0, NAME), side, hand: e.h === 1, ...(real(e.p) && e.p > 0 && side.holes.length > 2 ? { pitch: e.p } : {}),
    ...(mate && o && u && w ? { mate: { side: mate, o, u, v: w } } : {}), ...(typeof e.g === 'string' && e.g.length < 200 && e.g ? { goods: e.g } : {}),
  };
}
const readAll = (v: unknown): HoleSet[] => { const seen = new Set<string>(); return list(v).flatMap((x) => { const s = read(x); return s && !seen.has(s.id) ? (seen.add(s.id), [s]) : []; }); };

export function loadSets(storage: Pick<Storage, 'getItem'> | null): HoleSet[] {
  return session ? structuredClone(session) : readAll(stored(storage)?.l);
}
/** 통째로 바꾼다. 저장하지 못했으면 false */
export function saveSets(storage: Storage | null, sets: readonly HoleSet[]): boolean {
  const all = stored(storage);
  session = structuredClone([...sets]);
  if (!storage || !all) return false;
  try {
    storage.setItem(SETS_KEY, JSON.stringify({ ...all, v: 1, l: sets.map(pack) }));
  } catch {
    return false;
  }
  session = null;
  return true;
}
/** 겹치지 않는 이름: 같은 이름이 있으면 번호를 붙인다 */
export function freshName(name: string, had: readonly Pick<HoleSet, 'name'>[]): string {
  const names = new Set(had.map((x) => x.name));
  let [now, k] = [name, 2];
  while (names.has(now)) now = `${name.slice(0, NAME - 5)} (${k++})`;
  return now;
}
export function freshSet(had: readonly Pick<HoleSet, 'id'>[]): string {
  const ids = new Set(had.map((x) => x.id));
  let n = Date.now();
  while (ids.has(n.toString(36))) n++;
  return n.toString(36);
}
const APP = 'opencad-skp';
export const setsFile = (sets: readonly HoleSet[]): string => JSON.stringify({ app: APP, type: 'holesets', v: 1, l: sets.map(pack) }, null, 1);
/** 가져온 파일의 글 → 틀들. 이 앱의 틀 파일이 아니거나 읽을 틀이 없으면 null */
export function readSets(text: string): HoleSet[] | null {
  try {
    const all = obj(JSON.parse(text.replace(/^\ufeff/, '')));
    const l = all?.app === APP && all.type === 'holesets' && all.v === 1 ? readAll(all.l) : [];
    return l.length ? l : null;
  } catch {
    return null;
  }
}
const near = (a: readonly number[], b: readonly number[]): boolean => a.length === b.length && a.every((v, k) => Math.abs(v - b[k]!) < 1e-6);
const flat = ({ holes, edge }: SetSide): number[] => [edge ? 1 : 0, ...holes.flatMap((x) => [x.d, x.depth ?? 0, x.u, x.v])];
/** id만 다른 같은 틀인가 */
const same = (a: HoleSet, b: HoleSet): boolean =>
  a.name === b.name && a.hand === b.hand && a.goods === b.goods && (a.pitch ?? 0) === (b.pitch ?? 0) && near(flat(a.side), flat(b.side)) && !a.mate === !b.mate && (!a.mate || !b.mate || near([...flat(a.mate.side), ...a.mate.o, ...a.mate.u, ...a.mate.v], [...flat(b.mate.side), ...b.mate.o, ...b.mate.u, ...b.mate.v]));
/** 가져온 것을 더한다. 내용까지 같은 것은 두지 않는다 */
export function joinSets(had: readonly HoleSet[], more: readonly HoleSet[]): { sets: HoleSet[]; added: number } {
  const sets = [...had];
  for (const x of more) if (!sets.some((y) => same(x, y))) sets.push({ ...x, id: sets.some((y) => y.id === x.id) ? freshSet(sets) : x.id, name: freshName(x.name, sets) });
  return { sets, added: sets.length - had.length };
}
