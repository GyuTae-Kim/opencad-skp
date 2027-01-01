/**
 * 632차: 「가구 속의 조명」(lightview.ts)에 넣은 것의 기억(DOM 없음). 프로파일 · 띠 · 안정기의 표와 여유, 남길 살, 전선 구멍은 쓰는 물건의 것이라 이 브라우저 localStorage의 한 열쇠에 두고, 조명과 안정기와 스위치를 어디에 달지는 파일의 것이다(keep.ts).
 *
 * - 표는 비어 있다: 용량과 자를 수 있는 간격, 먹일 수 있는 길이, 여유는 앱이 짐작하지도 넣어 두지도 않는다. 길이는 mm로 적는다(인치 모형의 화면은 in)
 * - 넣지 않은 칸은 null이다. 0으로 보지 않고, 그것이 드는 셈은 하지 않으며 무엇이 비었는지 말한다
 * - 판에서의 자리는 처음 모형의 판의 끝에서 잰 것이다(holestore.ts와 같다). 판은 부품의 GUID의 길의 지문으로 알아본다
 * - 읽은 값은 하나씩 확인한다. 저장이 막히면 이 창에서만 쓴다. 이 앱보다 새 판(v > 1)이 적은 것은 읽지도 쓰지도 않는다. 모르는 칸은 다시 쓸 때 그대로 둔다
 */
export type N = number | null;
/** 홈에 파 넣음 · 면에 붙임 */
export const SINKS = ['sunk', 'face'] as const;
export type Sink = (typeof SINKS)[number];
/** 수로 넣는 칸들. 차례가 저장하는 차례다: 늘리면 뒤에 더한다. w: 폭, deep: 깊이(붙이는 것이면 나온 높이), cap: 끝마개 하나의 길이, bar: 파는 길이 */
export const PROFILE = ['w', 'deep', 'cap', 'bar'] as const;
/** watt: 1 m당 용량(W), volt: 전압, step: 자를 수 있는 간격, most: 한쪽에서 먹일 수 있는 가장 긴 길이, roll: 파는 한 감의 길이 */
export const TAPE = ['watt', 'volt', 'step', 'most', 'roll'] as const;
/** volt: 전압, watt: 용량(W), l · w · h: 길이 · 폭 · 높이 */
export const DRIVER = ['volt', 'watt', 'l', 'w', 'h'] as const;
/** spare: 안정기의 용량 가운데 남겨 둘 몫(%), left: 홈이나 구멍의 둘레에 남길 살, hole: 전선 구멍의 지름, back: 뒤판의 앞면에서 전선 구멍의 가운데까지, slack: 전선마다 더할 여분, kerf: 프로파일을 자르는 톱날의 폭 */
export const RULES = ['spare', 'left', 'hole', 'back', 'slack', 'kerf'] as const;
export interface Profile extends Record<(typeof PROFILE)[number], N> { name: string; kind: Sink }
export interface Tape extends Record<(typeof TAPE)[number], N> { name: string }
export interface Driver extends Record<(typeof DRIVER)[number], N> { name: string }
export type Rule = (typeof RULES)[number];
export interface LightBook extends Record<Rule, N> {
  profiles: Profile[];
  tapes: Tape[];
  drivers: Driver[];
}
export const LIGHT_KEY = 'opencad-skp.lights';
export const MOST = { name: 60, long: 1e5, watt: 1e5, volt: 1e3, list: 400 } as const;
/** 비워도 셈하는 칸(0도 된다) */
export const ZERO: ReadonlySet<string> = new Set(['cap', 'spare', 'left', 'slack', 'kerf']);
export const mostOf = (k: string): number => (k === 'watt' ? MOST.watt : k === 'volt' ? MOST.volt : k === 'spare' ? 99 : MOST.long);
const blank = <K extends string>(l: readonly K[]): Record<K, N> => Object.fromEntries(l.map((k) => [k, null])) as Record<K, N>;
export const blankProfile = (name = ''): Profile => ({ name, kind: 'sunk', ...blank(PROFILE) });
export const blankTape = (name = ''): Tape => ({ name, ...blank(TAPE) });
export const blankDriver = (name = ''): Driver => ({ name, ...blank(DRIVER) });

/** 저장이 막혔을 때 이 창의 것 */
let session: LightBook | null = null;
/** 처음으로(시험) */
export const resetLights = (): void => void (session = null);

type Obj = Record<string, unknown>;
const list = (v: unknown): unknown[] => (Array.isArray(v) ? v : []);
const real = (v: unknown, k: string): N => (typeof v === 'number' && (ZERO.has(k) ? v >= 0 : v > 0) && v <= mostOf(k) ? v : null);
const word = (v: unknown): string => (typeof v === 'string' ? v.slice(0, MOST.name) : '');
const row = <K extends string>(keys: readonly K[], l: readonly unknown[]): Record<K, N> => Object.fromEntries(keys.map((k, i) => [k, real(l[i], k)])) as Record<K, N>;
function stored(storage: Pick<Storage, 'getItem'> | null): Obj | null {
  try {
    const v: unknown = JSON.parse(storage?.getItem(LIGHT_KEY) ?? 'null');
    const all = typeof v === 'object' && v !== null && !Array.isArray(v) ? (v as Obj) : {};
    return typeof all.v === 'number' && all.v > 1 ? null : all;
  } catch {
    return {};
  }
}
const read = (e: Obj): LightBook => ({
  profiles: list(e.p).map((x): Profile => { const [name, kind, ...l] = list(x); return { name: word(name), kind: SINKS.find((k) => k === kind) ?? 'sunk', ...row(PROFILE, l) }; }),
  tapes: list(e.t).map((x): Tape => { const [name, ...l] = list(x); return { name: word(name), ...row(TAPE, l) }; }),
  drivers: list(e.d).map((x): Driver => { const [name, ...l] = list(x); return { name: word(name), ...row(DRIVER, l) }; }),
  ...row(RULES, list(e.r)),
});
const pack = (b: LightBook): Obj => ({
  p: b.profiles.map((x) => [x.name, x.kind, ...PROFILE.map((k) => x[k])]), t: b.tapes.map((x) => [x.name, ...TAPE.map((k) => x[k])]), d: b.drivers.map((x) => [x.name, ...DRIVER.map((k) => x[k])]), r: RULES.map((k) => b[k]),
});
export const loadLights = (storage: Pick<Storage, 'getItem'> | null): LightBook => read(session ? pack(session) : (stored(storage) ?? {}));
/** 고친다. 저장하지 못했으면 false */
export function editLights(storage: Storage | null, edit: (b: LightBook) => void): boolean {
  const all = stored(storage);
  const book = loadLights(storage);
  edit(book);
  session = book;
  if (!storage || !all) return false;
  try {
    storage.setItem(LIGHT_KEY, JSON.stringify({ ...all, v: 1, ...pack(book) }));
  } catch {
    // 이 창에서만 쓴다
    return false;
  }
  session = null;
  return true;
}

// ───────────────────────── 파일의 것 ─────────────────────────

/** 판의 두께의 처음 쪽 면(왼쪽 · 앞 · 아래)과 맞은 쪽 면 */
export type Face = 0 | 1;
/** 조명 한 줄 */
export interface Lamp {
  /** 판 */
  id: string;
  side: Face;
  /** 고른 끝(앞이나 뒤, 앞을 보는 판이면 아래나 위)에서 프로파일의 가운데까지 */
  off: N;
  far: boolean;
  /** 칸마다 두 끝(왼쪽 · 오른쪽, 세로로 달면 아래 · 위)에서 띄울 거리 */
  ends: [N, N];
  /** 프로파일과 띠의 이름의 지문 */
  profile: string;
  tape: string;
  /** 전선이 나가는 끝: 처음 끝 · 맞은 끝 · 두 끝 */
  feed: 0 | 1 | 2;
  /** 전선이 그 자리에서 판을 뚫고 맞은 면으로 나간다. 아니면 단 면을 따라 뒤로 간다 */
  through: boolean;
  /** 같은 판 모두에(옆을 보는 판은 안쪽이 저마다 달라 되지 않는다) */
  all: boolean;
  /** 달지 않을 칸(왼쪽이나 아래에서 몇째) */
  skip: number[];
  /** 물릴 안정기(places의 몇째). −1이면 고르지 않음 */
  to: number;
}
/** 판의 면에서의 자리. x: 옆으로나 앞뒤로, y: 앞뒤나 위아래로(holestore.ts와 같다) */
export interface Seat {
  id: string;
  side: Face;
  x: N;
  y: N;
  far: [boolean, boolean];
}
/** 안정기 하나. turn: 긴 쪽을 그림의 세로로 */
export interface Place extends Seat { driver: string; turn: boolean }
/** 스위치나 센서 하나: 판을 뚫는 둥근 구멍. side는 전선이 나가는 면이다 */
export interface Switch extends Seat { d: N; to: number }
export interface KeptLight {
  lamps: Lamp[];
  places: Place[];
  switches: Switch[];
  /** 발주 목록에 넣은 것: 이름과 개수 */
  buy: [name: string, n: number][];
}
export const freshLight = (): KeptLight => ({ lamps: [], places: [], switches: [], buy: [] });
export const someLight = (k: KeptLight): boolean => k.lamps.length + k.places.length + k.switches.length + k.buy.length > 0;
const known = (v: unknown): v is string => typeof v === 'string' && /^(?:[0-9a-f]{8}|@[\w/-]{1,60})(?:~\d{1,5})?$/.test(v);
const mark = (v: unknown): string => (typeof v === 'string' && /^[0-9a-f]{8}$/.test(v) ? v : '');
const count = (v: unknown): v is number => typeof v === 'number' && Number.isInteger(v) && v >= 0 && v < 1e9;
/** 자리는 처음 모형의 끝에서 잰 것이라 0보다 작을 수 있다 */
const far = (v: unknown): N => (typeof v === 'number' && Math.abs(v) <= MOST.long ? v : null);
const packSeat = (x: Seat): unknown[] => [x.id, x.side, x.x, x.y, +x.far[0] + 2 * +x.far[1]];
const readSeat = (l: readonly unknown[]): Seat | null => { const [id, side, x, y, bits] = l; const b = count(bits) ? bits : 0; return known(id) ? { id, side: side === 1 ? 1 : 0, x: far(x), y: far(y), far: [(b & 1) > 0, (b & 2) > 0] } : null; };
export const packLight = (k: KeptLight): Obj => ({
  ...(k.lamps.length ? { l: k.lamps.map((x) => [x.id, x.side, x.off, x.ends[0], x.ends[1], x.profile, x.tape, x.feed, +x.far + 2 * +x.through + 4 * +x.all, x.to, x.skip]) } : {}),
  ...(k.places.length ? { p: k.places.map((x) => [...packSeat(x), x.driver, +x.turn]) } : {}), ...(k.switches.length ? { s: k.switches.map((x) => [...packSeat(x), x.d, x.to]) } : {}), ...(k.buy.length ? { b: k.buy } : {}),
});
export function readLight(v: unknown): KeptLight | null {
  if (typeof v !== 'object' || v === null || Array.isArray(v)) return null;
  const e = v as Obj;
  const places = list(e.p).flatMap((x): Place[] => { const l = list(x); const seat = readSeat(l); return seat ? [{ ...seat, driver: mark(l[5]), turn: l[6] === 1 }] : []; });
  const to = (n: unknown): number => (count(n) && n < places.length ? n : -1);
  const out: KeptLight = {
    lamps: list(e.l).flatMap((x): Lamp[] => {
      const [id, side, off, a, b, profile, tape, feed, bits, at, skip] = list(x);
      const f = count(bits) ? bits : 0;
      return known(id) ? [{ id, side: side === 1 ? 1 : 0, off: far(off), far: (f & 1) > 0, ends: [real(a, 'cap'), real(b, 'cap')], profile: mark(profile), tape: mark(tape), feed: feed === 1 || feed === 2 ? feed : 0, through: (f & 2) > 0, all: (f & 4) > 0, skip: list(skip).filter(count).slice(0, MOST.list), to: to(at) }] : [];
    }),
    places,
    switches: list(e.s).flatMap((x): Switch[] => { const l = list(x); const seat = readSeat(l); return seat ? [{ ...seat, d: real(l[5], 'w'), to: to(l[6]) }] : []; }),
    buy: list(e.b).flatMap((x): KeptLight['buy'] => { const [name, n] = list(x); return typeof name === 'string' && count(n) && n > 0 ? [[name.slice(0, 2 * MOST.name), n]] : []; }),
  };
  return someLight(out) ? out : null;
}
/** 고친 파일로 이을 때: 이 파일에서의 자리로만 아는 판의 것은 빼고, 살 수는 그 파일에서 다시 센다 */
export function lastingLight(k: KeptLight | undefined): KeptLight | undefined {
  if (!k) return undefined;
  const lasts = (x: { id: string }): boolean => !/[@~]/.test(x.id);
  const at = new Map<number, number>();
  const places = k.places.filter((x, i) => lasts(x) && !!at.set(i, at.size));
  const to = (n: number): number => at.get(n) ?? -1;
  const out: KeptLight = { lamps: k.lamps.filter(lasts).map((x) => ({ ...x, to: to(x.to) })), places, switches: k.switches.filter(lasts).map((x) => ({ ...x, to: to(x.to) })), buy: [] };
  return someLight(out) ? out : undefined;
}
