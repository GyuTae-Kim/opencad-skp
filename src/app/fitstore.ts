/**
 * 616차: 현장에서 잰 벽(fitjob.ts Site)을 적는 꼴과, 이름 붙여 이 브라우저에 기억하고 파일로 주고받기(DOM 없음). 파일마다 지금 쓰는 값은 keep.ts가 같은 꼴로 적는다.
 *
 * - 재지 않은 값은 null로 적는다: 0으로 읽지 않는다. 길이는 mm이라 모형의 단위와 상관없이 같은 벽이다
 * - 가져온 것은 이름과 내용이 모두 같으면 하나로 두고, 이름만 같으면 번호를 붙인다
 * - 읽은 값은 하나씩 확인한다. 저장이 막히면 이 창에서만 쓴다. 이 앱보다 새 판(v > 1)이 적은 것은 읽지도 쓰지도 않는다
 */
import type { Corner, FitRules, N, Side, Site, ThingKind } from './fitjob';

export const SITES_KEY = 'opencad-skp.sites';
/** 이름의 길이 */
export const NAME = 60;
export interface NamedSite {
  name: string;
  site: Site;
}
/** 이 파일의 벽마다: 벽을 알아볼 글(놓인 첫 가구)과 잰 값. mat: 필러의 재질의 지문(빈 글이면 칠하지 않음), thick: 두께(mm) */
export interface KeptFit {
  walls: { key: string; name: string; site: Site }[];
  rules: FitRules;
  mat: string;
  thick: number;
  /** 628차: 맞춰 본 벽(walls의 key). 다른 고침과 이어서 할 때 이 벽에 맞춘다. 629차: 여럿이면 함께 맞춘다 */
  on?: string[];
  /** 629차: 가구를 나란히 놓을 벽(고르지 않았으면 없다)과, 귀의 장마다 사람이 고른 벽 */
  base?: string;
  corners?: [unit: string, wall: string][];
  /** 630차: 가구에 든 판마다 사람이 고른 것: 상판으로 보고 벽까지 깎나 */
  tops?: [id: string, on: boolean][];
}
export const FIRST_RULES: Readonly<FitRules> = { least: 10, most: 100, place: 'mid', room: 5, inset: 50, sides: true, between: true, top: true, kick: true, trim: true };

type Obj = Record<string, unknown>;
const obj = (v: unknown): Obj | null => (typeof v === 'object' && v !== null && !Array.isArray(v) ? (v as Obj) : null);
const list = (v: unknown): unknown[] => (Array.isArray(v) ? v : []);
const real = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v) && Math.abs(v) < 1e6;
const maybe = (v: unknown): N => (real(v) ? v : null);
/** 적는 차례. 늘리면 뒤에 더한다 */
const KINDS: readonly ThingKind[] = ['post', 'pipe', 'outlet', 'vent'];
const SIDES: readonly Side[] = ['back', 'left', 'right'];
const row = (v: unknown, n: number): N[] => { const l = list(v); return Array.from({ length: n }, (_, k) => maybe(l[k])); };
const some = (l: readonly N[]): boolean => l.some((v) => v !== null);
const cornerOf = ({ a, b, c, deep, by, long }: Corner): N[] => [a, b, c, deep, by, long];
export const packSite = (s: Site): Obj => ({
  w: s.widths.map((x) => [x.z, x.w, x.l]), c: s.corners.map(cornerOf), f: s.floor.map((x) => [x.x, x.back, x.front]), h: s.ceiling.map((x) => [x.x, x.h]), b: s.bow.map((x) => [x.x, x.out]),
  t: s.things.map((x) => [KINDS.indexOf(x.kind), SIDES.indexOf(x.on), x.x, x.z, x.w, x.h, x.d]),
  ...(s.beside?.some((l) => l.length) ? { e: s.beside.map((l) => l.map((x) => [x.x, x.out])) } : {}),
});
export function readSite(v: unknown): Site | null {
  const e = obj(v);
  if (!e) return null;
  const rows = (k: string, n: number): N[][] => list(e[k]).map((x) => row(x, n)).filter(some);
  const beside = [0, 1].map((k) => list(list(e.e)[k]).map((x) => row(x, 2)).filter(some).map(([x, out]) => ({ x: x!, out: out! }))) as NonNullable<Site['beside']>;
  const corner = (k: number): Corner => { const [a, b, c, deep, by, long] = row(list(e.c)[k], 6) as [N, N, N, N, N, N]; return { a, b, c, deep, by, long }; };
  return {
    widths: rows('w', 3).map(([z, w, l]) => ({ z: z!, w: w!, l: l! })), corners: [corner(0), corner(1)],
    floor: rows('f', 3).map(([x, back, front]) => ({ x: x!, back: back!, front: front! })), ceiling: rows('h', 2).map(([x, h]) => ({ x: x!, h: h! })), bow: rows('b', 2).map(([x, out]) => ({ x: x!, out: out! })),
    things: list(e.t).flatMap((x) => { const [k, on, ...l] = list(x); const [kind, side] = [KINDS[k as number], SIDES[on as number]]; const [a, z, w, h, d] = row(l, 5) as [N, N, N, N, N]; return kind && side ? [{ kind, on: side, x: a, z, w, h, d }] : []; }),
    ...(beside.some((l) => l.length) ? { beside } : {}),
  };
}
/** 하나라도 잰 값이 있나 */
export const measured = (s: Site): boolean => some([...s.widths.flatMap((x) => [x.w, x.l]), ...s.corners.flatMap(cornerOf), ...s.floor.flatMap((x) => [x.back, x.front]), ...s.ceiling.map((x) => x.h), ...s.bow.map((x) => x.out), ...(s.beside ?? []).flat().map((x) => x.out)]) || s.things.length > 0;

export const packFit = (f: KeptFit): Obj => ({ w: f.walls.map((x) => [x.key, x.name, packSite(x.site)]), r: [f.rules.least, f.rules.most, ['mid', 'left', 'right'].indexOf(f.rules.place), f.rules.room, f.rules.inset, ...[f.rules.sides, f.rules.between, f.rules.top, f.rules.kick, f.rules.trim, f.rules.notch ?? true].map(Number)], m: f.mat, t: f.thick, ...(f.on?.length ? { o: f.on.length > 1 ? f.on : f.on[0]! } : {}), ...(f.base ? { b: f.base } : {}), ...(f.corners?.length ? { c: f.corners } : {}), ...(f.tops?.length ? { p: f.tops.map(([id, on]) => [id, +on]) } : {}) });
const isWall = (v: unknown): v is string => typeof v === 'string' && /^(?:u\d{1,9}|p(?:[0-9a-f]{8}|@[\w/-]{1,60}))$/.test(v);
export function readFit(v: unknown): KeptFit | null {
  const e = obj(v);
  if (!e) return null;
  const walls = list(e.w).flatMap((x): KeptFit['walls'] => { const [key, name, site] = list(x); const got = readSite(site); return isWall(key) && typeof name === 'string' && got ? [{ key, name: name.slice(0, NAME), site: got }] : []; });
  const [lo, hi, place, room, inset, ...takes] = list(e.r);
  const size = (x: unknown, first: number): number => (real(x) && x >= 0 && x < 1e5 ? x : first);
  const F = FIRST_RULES;
  const rules: FitRules = { least: size(lo, F.least), most: size(hi, F.most), place: (['mid', 'left', 'right'] as const)[place as number] ?? 'mid', room: size(room, F.room), inset: size(inset, F.inset), sides: takes[0] !== 0, between: takes[1] !== 0, top: takes[2] !== 0, kick: takes[3] !== 0, trim: takes[4] !== 0, ...(takes[5] === 0 ? { notch: false } : {}) };
  const on = [e.o].flat().filter((x, k, l): x is string => isWall(x) && walls.some((y) => y.key === x) && l.indexOf(x) === k);
  const corners = list(e.c).flatMap((x): [string, string][] => { const [a, b] = list(x); return isWall(a) && isWall(b) ? [[a, b]] : []; });
  const tops = list(e.p).flatMap((x): [string, boolean][] => { const [id, v] = list(x); return typeof id === 'string' && /^(?:[0-9a-f]{8}|@[\w/-]{1,60})(?:~\d{1,5})?$/.test(id) && (v === 0 || v === 1) ? [[id, v === 1]] : []; });
  return { walls, rules, mat: typeof e.m === 'string' && /^(?:[0-9a-f]{8})?$/.test(e.m) ? e.m : '', thick: real(e.t) && e.t > 0 && e.t < 500 ? e.t : 0, ...(on.length ? { on } : {}), ...(isWall(e.b) && walls.some((x) => x.key === e.b) ? { base: e.b } : {}), ...(corners.length ? { corners } : {}), ...(tops.length ? { tops } : {}) };
}
/** 다른 파일로 이을 때: 그 파일에서의 자리로만 적은 벽은 다른 벽일 수 있다 */
export const lastingFit = (f: KeptFit | undefined): KeptFit | undefined => { const walls = f?.walls.filter((x) => !x.key.includes('@')) ?? []; const on = f?.on?.filter((k) => !k.includes('@')); const tops = f?.tops?.filter(([id]) => !/[@~]/.test(id)); return f && walls.length ? { ...f, walls, ...(f.on ? { on } : {}), ...(f.tops ? { tops } : {}) } : undefined; };

// ───────────────────────── 이름 붙여 기억하기 ─────────────────────────

let session: NamedSite[] | null = null;
/** 처음으로(시험) */
export const resetSites = (): void => void (session = null);
function stored(storage: Pick<Storage, 'getItem'> | null): Obj | null {
  try {
    const all = obj(JSON.parse(storage?.getItem(SITES_KEY) ?? 'null')) ?? {};
    return typeof all.v === 'number' && all.v > 1 ? null : all;
  } catch {
    return {};
  }
}
const readAll = (v: unknown): NamedSite[] => list(v).flatMap((x): NamedSite[] => { const [name, site] = list(x); const got = readSite(site); return typeof name === 'string' && name.trim() && got ? [{ name: name.trim().slice(0, NAME), site: got }] : []; });
export const loadSites = (storage: Pick<Storage, 'getItem'> | null): NamedSite[] => (session ? structuredClone(session) : readAll(stored(storage)?.l));
/** 저장하지 못했으면 false: 이 창에서만 쓴다 */
export function saveSites(storage: Storage | null, sites: readonly NamedSite[]): boolean {
  const had = stored(storage);
  session = structuredClone(sites) as NamedSite[];
  if (!storage || !had) return false;
  try {
    storage.setItem(SITES_KEY, JSON.stringify({ ...had, v: 1, l: session.map((x) => [x.name, packSite(x.site)]) }));
  } catch {
    return false;
  }
  session = null;
  return true;
}
const APP = 'opencad-skp';
export const sitesFile = (sites: readonly NamedSite[]): string => JSON.stringify({ app: APP, type: 'sites', v: 1, l: sites.map((x) => [x.name, packSite(x.site)]) }, null, 1);
/** 가져온 파일의 글 → 잰 벽들. 이 앱의 파일이 아니거나 읽을 것이 없으면 null */
export function readSites(text: string): NamedSite[] | null {
  try {
    const all = obj(JSON.parse(text.replace(/^\ufeff/, '')));
    const l = all?.app === APP && all.type === 'sites' && all.v === 1 ? readAll(all.l) : [];
    return l.length ? l : null;
  } catch {
    return null;
  }
}
const equal = (a: unknown, b: unknown): boolean => (Array.isArray(a) && Array.isArray(b) ? a.length === b.length && a.every((v, i) => equal(v, b[i])) : a === b);
export function joinSites(had: readonly NamedSite[], more: readonly NamedSite[]): { sites: NamedSite[]; added: NamedSite[] } {
  const sites = [...had];
  const added: NamedSite[] = [];
  const same = (a: NamedSite, b: NamedSite): boolean => a.name === b.name && equal(Object.values(packSite(a.site)), Object.values(packSite(b.site)));
  for (const x of more) {
    if (sites.some((y) => same(x, y))) continue;
    let name = x.name;
    for (let k = 2; sites.some((y) => y.name === name); k++) name = `${x.name.slice(0, NAME - 5)} (${k})`;
    const one = { name, site: x.site };
    sites.push(one);
    added.push(one);
  }
  return { sites, added };
}
