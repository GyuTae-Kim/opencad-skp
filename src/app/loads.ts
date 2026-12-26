/**
 * 606차: 현장에 보낼 묶음의 셈(DOM 없음) — 무엇을 몇 덩어리로 싸는가. 화면과 종이는 loadview.ts · loadpaper.ts, 작업장의 「실었음」은 shopview.ts, 적고 읽는 것은 keep.ts다.
 *
 * - 싸는 법은 사람이 고른다: 조립한 가구째, 부품으로 가구마다, 부품으로 크기가 비슷한 것끼리. 가구 하나만 달리할 수 있고, 따로 쌀 부품과 철물은 하나가 한 묶음이다. 한 묶음의 무게와 크기의 한계도 사람이 넣는다(없으면 가르지 않는다)
 * - 부품과 철물은 꼭 한 묶음에 든다. 조립한 채 가는 가구의 철물은 그 가구와 함께, 나머지 철물은 상자 하나다
 * - 부품으로 싸면 판을 눕혀 쌓은 크기다: 길이는 가장 긴 것, 폭은 가장 넓은 것, 높이는 층의 두께의 합. 두께가 같은 것은 한 층에 나란히, 줄에 길이가 남으면 이어 놓는다. 포장재는 넣지 않는다
 * - 한계는 넣기 전에 본다. 하나뿐이거나 조립한 가구라 가를 수 없으면 그대로 두고 넘었다고 한다(over)
 * - 크기는 놓는 쪽을 바꿀 수 있으므로 긴 쪽부터 견준다
 * - 이름표를 뽑거나 실으면 묶음들을 적어 둔다(LoadRec). 실은 묶음은 설계를 고쳐도 번호와 든 것이 그대로다. 싣지 않은 묶음은 그 가구에 드는 것이 그대로면 그대로고, 달라졌으면 그 가구의 것만 다시 싸며 번호는 쓰던 것부터 쓴다
 * - 607차: 사람이 다른 묶음으로 옮긴 부품(moved)은 적어 둔 묶음의 번호를 따라간다. 설계를 고쳐 다시 싸도 그 번호의 묶음에 들고, 그 번호를 쓰는 묶음이 없어졌으면 저희끼리 그 번호의 묶음이다. 한계를 넘어도 되돌리지 않고 넘었다고 한다
 * - 612차: 묶음의 무게에 철물의 무게도 넣는다. 사람이 종류마다 넣은 것만 쓰고, 넣지 않은 것은 몇 가지인지 센다(bare). 앞 판에서 실은 묶음의 무게에는 철물이 들지 않았다
 * - 일의 양: 부품의 수 × 한 묶음에 놓은 줄의 수(똑같은 부품은 앞의 것이 든 묶음부터 본다)
 */
import { carryMarks, type DonePiece, keyOf, type PieceId, type Pieces } from './shopmarks';

export const HOWS = { whole: '조립한 가구째', unit: '부품으로, 가구마다', size: '부품으로, 크기가 비슷한 것끼리' } as const;
export type How = keyof typeof HOWS;
/** 사람이 고른 것(이 파일의 것) */
export interface LoadRules {
  how: How;
  /** 조립한 채 갈지 부품으로 갈지를 how와 달리한 가구 번호들 */
  other: number[];
  /** 따로 쌀 것: 부품이면 「p번호」, 철물이면 「g종류의 지문」 */
  solo: string[];
  /** 한 묶음의 한계: 무게(kg)와, 긴 쪽부터의 크기(mm). 0은 한계 없음 */
  kg: number;
  size: [number, number, number];
  /** 607차: 이름표와 출고 목록에 적을 현장이나 고객의 이름. 빈 글이면 넣지 않은 것 */
  site: string;
}
export const freshRules = (): LoadRules => ({ how: 'whole', other: [], solo: [], kg: 0, size: [0, 0, 0], site: '' });
/** 현장의 이름의 길이 */
export const SITE = 200;

export interface LoadPart {
  /** 줄과 그 줄의 몇째(shopmarks.ts keyOf) */
  key: string;
  no: number;
  /** 가구 번호(들지 않았으면 0) */
  unit: number;
  /** 길이 · 폭 · 두께(mm) */
  size: readonly number[];
  /** 모르면 null */
  kg: number | null;
}
export interface LoadGood {
  key: string;
  unit: number;
  n: number;
}
export interface LoadWorld {
  parts: readonly LoadPart[];
  goods: readonly LoadGood[];
  /** 가구마다 조립한 채의 바깥 크기(따로 쌀 것은 빼고, 모르면 null). 나누지 않은 모형이면 0번 하나다 */
  units: readonly { no: number; size: readonly number[] | null }[];
  /** 철물의 종류마다의 크기(mm) */
  sizes: ReadonlyMap<string, readonly number[]>;
  /** 612차: 철물의 종류마다 하나의 무게(kg). 넣지 않은 것은 없다 */
  weights?: ReadonlyMap<string, number>;
  /** 무게를 적는 단위 하나의 kg(kg이면 1). 소수 첫째 자리로 맺은 것을 견주고 더한다 */
  per: number;
}
export interface Load {
  no: number;
  /** 조립한 채, 부품으로, 따로 싼 것 하나, 철물 상자 */
  kind: 'whole' | 'flat' | 'solo' | 'goods';
  /** 가구 번호. 0: 어느 가구에도 들지 않음(나누지 않은 모형이면 모두), −1: 여러 가구의 것 */
  unit: number;
  /** 부품들. 부품으로 쌌으면 밑에 놓을 것부터 */
  parts: readonly string[];
  goods: readonly (readonly [key: string, n: number])[];
  size: readonly number[] | null;
  kg: number | null;
  /** 612차: 무게를 넣지 않아 kg에 들지 않은 철물의 종류 수 */
  bare?: number;
  over: { kg?: true; size?: true };
  /** 실었다. 이 번호와 이 내용으로 이름표를 뽑았다 */
  on?: true;
  out?: true;
  /** 실은 뒤 설계에서 달라졌거나 없어진 부품: 그때의 번호와 개수 */
  gone?: readonly (readonly [no: number, n: number])[];
  /** 숨겨서 지금 목록에 없는 부품 */
  hid?: readonly LoadSpot[];
  /** 607차: parts 가운데 사람이 이 묶음으로 옮긴 것 */
  moved?: readonly string[];
}
/** 앱이 정한 대로 든 부품들 */
const ownOf = (x: Load): readonly string[] => { if (!x.moved) return x.parts; const moved = new Set(x.moved); return x.parts.filter((k) => !moved.has(k)); };
/** 소수 첫째 자리로 맺은 무게(적는 단위로) */
export const weighed = (kg: number, per: number): number => Math.round((kg / per) * 10 + 1e-6) / 10;

// ───────────────────────── 쌓기 ─────────────────────────

/** 같은 두께로 볼 차이(mm)와, 크기가 비슷한 것으로 볼 비율 */
const [EVEN, LIKE] = [0.05, 2 / 3];
interface Lane {
  y: number;
  wide: number;
  /** 다음 것을 놓을 자리(길이 쪽) */
  x: number;
}
interface Layer {
  thick: number;
  used: number;
  lanes: Lane[];
}
export interface Laid3 {
  part: LoadPart;
  x: number;
  y: number;
  layer: number;
}
/** 쌓는 중인 묶음 */
class Stack {
  long = 0;
  wide = 0;
  tall = 0;
  slim = Infinity;
  kg = 0;
  /** 무게를 모르는 것이 있다 */
  blank = false;
  readonly layers: Layer[] = [];
  readonly at: Laid3[] = [];

  /** 놓을 자리: 있던 줄의 끝, 있던 층의 새 줄, 새 층 */
  private seat([l, w, t]: readonly number[]): { layer: number; lane: number } {
    for (let i = 0; i < this.layers.length; i++) {
      const y = this.layers[i]!;
      if (Math.abs(y.thick - t!) > EVEN) continue;
      const lane = y.lanes.findIndex((r) => w! <= r.wide + EVEN && r.x + l! <= this.long + EVEN);
      if (lane >= 0) return { layer: i, lane };
      if (y.used + w! <= this.wide + EVEN && l! <= this.long + EVEN) return { layer: i, lane: -1 };
    }
    return { layer: -1, lane: -1 };
  }
  /** 놓을 수 있으면 놓는다. 비었으면 무엇이든 놓는다 */
  add(part: LoadPart, fits: (size: readonly number[], kg: number) => boolean, alike: boolean): boolean {
    const [l, w, t] = part.size as [number, number, number];
    const seat = this.seat(part.size);
    const [long, wide, tall, slim, kg] = [Math.max(this.long, l), Math.max(this.wide, w), this.tall + (seat.layer < 0 ? t : 0), Math.min(this.slim, w), this.kg + (part.kg ?? 0)];
    // 긴 것부터 놓으므로 지금 것이 가장 짧다
    if (this.at.length && (!fits([long, wide, tall], kg) || (alike && (l < LIKE * long - EVEN || slim < LIKE * wide - EVEN)))) return false;
    if (seat.layer < 0) this.layers.push({ thick: t, used: w, lanes: [{ y: 0, wide: w, x: l }] });
    else {
      const layer = this.layers[seat.layer]!;
      if (seat.lane < 0) {
        layer.lanes.push({ y: layer.used, wide: w, x: l });
        layer.used += w;
      } else layer.lanes[seat.lane]!.x += l;
    }
    const layer = seat.layer < 0 ? this.layers.length - 1 : seat.layer;
    const lane = this.layers[layer]!.lanes.at(seat.lane)!;
    this.at.push({ part, layer, x: lane.x - l, y: lane.y });
    [this.long, this.wide, this.tall, this.slim, this.kg] = [long, wide, tall, slim, kg];
    this.blank ||= part.kg === null;
    return true;
  }
  get size(): number[] {
    return [this.long, this.wide, this.tall];
  }
  /** 넓게 덮은 층이 밑에 */
  order(): string[] {
    const area = this.layers.map(() => 0);
    for (const { part, layer } of this.at) area[layer] = area[layer]! + part.size[0]! * part.size[1]!;
    return [...this.at.keys()].sort((a, b) => { const [p, q] = [this.at[a]!.layer, this.at[b]!.layer]; return p === q ? a - b : area[q]! - area[p]! || p - q; }).map((i) => this.at[i]!.part.key);
  }
}
/** 긴 것, 넓은 것부터. 똑같은 것은 잇달아 온다 */
const bigger = (a: LoadPart, b: LoadPart): number => b.size[0]! - a.size[0]! || b.size[1]! - a.size[1]! || b.size[2]! - a.size[2]! || a.no - b.no;
/** 그 부품들을 한 묶음으로 쌓은 것 */
export function stackOf(parts: readonly LoadPart[]): Stack {
  const s = new Stack();
  for (const x of [...parts].sort(bigger)) s.add(x, () => true, false);
  return s;
}
const dims = (size: readonly number[]): number[] => [...size].sort((a, b) => b - a);
/** 한계를 넘었나 */
function overOf(size: readonly number[] | null, kg: number | null, r: Pick<LoadRules, 'kg' | 'size'>, per: number): Load['over'] {
  const big = !!size && dims(size).some((v, i) => r.size[i as 0]! > 0 && v > r.size[i as 0]! + EVEN);
  return { ...(r.kg > 0 && kg !== null && weighed(kg, per) > weighed(r.kg, per) ? { kg: true as const } : {}), ...(big ? { size: true as const } : {}) };
}
function* stacks(parts: readonly LoadPart[], r: LoadRules, per: number, alike: boolean): Generator<void, Stack[]> {
  const out: Stack[] = [];
  const free = !r.kg && r.size.every((v) => !v);
  const fits = (size: readonly number[], kg: number): boolean => { const o = free ? {} : overOf(size, kg, r, per); return !o.kg && !o.size; };
  let [from, last]: [number, LoadPart | null] = [0, null];
  let n = 0;
  for (const x of [...parts].sort(bigger)) {
    // 똑같은 것이 들지 못한 묶음에는 이것도 들지 못한다: 묶음은 커지기만 한다
    if (!last || bigger(last, x) || last.kg !== x.kg) from = 0;
    while (from < out.length && !out[from]!.add(x, fits, alike)) from++;
    if (from === out.length) {
      const s = new Stack();
      s.add(x, fits, alike);
      out.push(s);
    }
    last = x;
    if (++n % 256 === 0) yield;
  }
  return out;
}

// ───────────────────────── 묶기 ─────────────────────────

/** 함께 묶는 것들 */
interface Group {
  id: string;
  kind: Load['kind'];
  unit: number;
  alike?: true;
  parts: LoadPart[];
  goods: [string, number][];
  size?: readonly number[] | null;
}
const merged = (l: readonly (readonly [string, number])[]): [string, number][] => {
  const by = new Map<string, number>();
  for (const [k, n] of l) by.set(k, (by.get(k) ?? 0) + n);
  return [...by].filter(([, n]) => n > 0);
};
const inOrder = (a: string, b: string): number => (a < b ? -1 : a > b ? 1 : 0);
const saidGoods = (l: readonly (readonly [string, number])[]): string => merged(l).sort((a, b) => inOrder(a[0], b[0])).join();
const sameGoods = (a: Load['goods'], b: Load['goods']): boolean => saidGoods(a) === saidGoods(b);
/** 따로 쌀 것의 열쇠 */
export const soloPart = (no: number): string => `p${no}`;
export const soloGood = (key: string): string => `g${key}`;
/** 그 가구를 조립한 채 싣는가 */
export const wholeUnit = (r: Pick<LoadRules, 'how' | 'other'>, no: number): boolean => (r.how === 'whole') !== r.other.includes(no);
/** 묶음을 가르는 데 쓴 것. 달라지면 부품으로 싼 묶음은 다시 싼다 */
export const signOf = (r: LoadRules): string => [r.how === 'size' ? 'size' : 'unit', r.kg, ...r.size].join();

/** had: 적어 둔 묶음들(지금 부품으로 바꾼 것). same: 그때와 가르는 법이 같다 */
export function* planLoads(w: LoadWorld, r: LoadRules, had: readonly Load[] = [], same = true): Generator<void, Load[]> {
  const held = had.filter((x) => x.on);
  const taken = new Set(held.flatMap((x) => x.parts));
  const solo = new Set(r.solo);
  // 몸통을 실은 가구에 더해진 것은 조립한 채 갈 수 없다
  const unitAt = new Map(w.parts.map((x) => [x.key, x.unit]));
  const gone = new Set(held.flatMap((x) => (x.kind === 'solo' || x.kind === 'goods' || (x.moved && !ownOf(x).length) ? [] : [x.unit, ...ownOf(x).map((k) => unitAt.get(k)!)])));
  // 607차: 사람이 옮긴 것과 그 묶음의 번호
  const partOf = new Map(w.parts.map((x) => [x.key, x]));
  const pins = new Map<number, LoadPart[]>();
  const away = new Set<string>();
  for (const x of had) if (!x.on) for (const key of x.moved ?? []) {
    const p = partOf.get(key);
    if (!p || taken.has(key) || away.has(key)) continue;
    away.add(key);
    pins.set(x.no, [...(pins.get(x.no) ?? []), p]);
  }
  const known = new Set(w.units.map((u) => u.no));
  const built = (no: number): boolean => known.has(no) && wholeUnit(r, no) && !gone.has(no);
  // 실은 철물을 뺀다: 함께 실은 가구의 것, 상자에 들 것, 아직 싣지 않은 가구의 것의 차례
  const left = w.goods.map((x) => ({ ...x }));
  for (const { goods, unit } of held)
    for (const [key, n] of goods) {
      let more = n;
      for (const pass of [0, 1, 2]) for (const x of left) if (x.key === key && (x.unit === unit ? 0 : built(x.unit) ? 2 : 1) === pass) { const by = Math.min(more, x.n); x.n -= by; more -= by; }
    }
  const byUnit = new Map<number, LoadPart[]>();
  const alone: LoadPart[] = [];
  for (const x of w.parts) {
    if (taken.has(x.key) || away.has(x.key)) continue;
    if (solo.has(soloPart(x.no))) alone.push(x);
    else (byUnit.get(x.unit) ?? byUnit.set(x.unit, []).get(x.unit)!).push(x);
  }
  yield;
  const groups: Group[] = [];
  const pool: Group = { id: 'size', kind: 'flat', unit: -1, alike: true, parts: [], goods: [] };
  for (const { no, size } of w.units) {
    const parts = byUnit.get(no) ?? [];
    if (built(no)) {
      const goods = left.filter((x) => x.unit === no && !solo.has(soloGood(x.key)));
      if (!parts.length && !goods.length) continue;
      groups.push({ id: `u${no}`, kind: 'whole', unit: no, parts: [...parts].sort((a, b) => a.no - b.no), goods: merged(goods.map((x) => [x.key, x.n])), size });
      for (const x of goods) x.n = 0;
    } else if (r.how === 'size') for (const x of parts) pool.parts.push(x);
    else if (parts.length) groups.push({ id: `u${no}`, kind: 'flat', unit: no, parts, goods: [] });
  }
  const loose = [...byUnit].flatMap(([no, l]) => (known.has(no) ? [] : l));
  if (r.how === 'size') for (const x of loose) pool.parts.push(x);
  else if (loose.length) groups.push({ id: 'rest', kind: 'flat', unit: 0, parts: loose, goods: [] });
  if (pool.parts.length) groups.push(pool);
  for (const x of alone.sort((a, b) => a.no - b.no)) groups.push({ id: `p ${x.key}`, kind: 'solo', unit: x.unit, parts: [x], goods: [] });
  for (const x of left) if (solo.has(soloGood(x.key))) { for (let i = 0; i < x.n; i++) groups.push({ id: `g ${x.key} ${x.unit} ${i}`, kind: 'solo', unit: x.unit, parts: [], goods: [[x.key, 1]], size: w.sizes.get(x.key) ?? null }); x.n = 0; }
  const box = merged(left.map((x) => [x.key, x.n]));
  if (box.length) groups.push({ id: 'goods', kind: 'goods', unit: -1, parts: [], goods: box, size: null });

  // 적어 둔 묶음 가운데 그대로 쓸 것과, 다시 쌀 가구에서 쓰던 번호
  const at = new Map(groups.flatMap((g) => g.parts.map((p) => [p.key, g] as const)));
  const was = new Map<Group, Load[]>();
  const put = (g: Group, x: Load): void => {
    const l = was.get(g);
    if (l) l.push(x);
    else was.set(g, [x]);
  };
  for (const x of had) {
    if (x.on) continue;
    const own = ownOf(x);
    const g = own.length || (x.moved && !x.goods.length) ? at.get(own.find((k) => at.has(k)) ?? '') : groups.find((q) => q.kind === x.kind && !q.parts.length && (x.kind === 'goods' || (!was.has(q) && sameGoods(q.goods, x.goods))));
    if (g) put(g, x);
  }
  const kgOf = (l: readonly LoadPart[]): number | null => (l.length && l.every((x) => x.kg !== null) ? l.reduce((n, x) => n + x.kg!, 0) : null);
  /** 부품과 철물의 무게. 부품 가운데 모르는 것이 있거나 아는 것이 하나도 없으면 null이다 */
  const mass = (l: readonly LoadPart[], goods: Load['goods']): Pick<Load, 'kg' | 'bare'> => {
    const own = goods.map(([key, n]) => ({ n, one: w.weights?.get(key) }));
    const bare = own.filter((x) => x.one === undefined).length;
    const iron = own.reduce((n, x) => n + x.n * (x.one ?? 0), 0);
    const kg = l.length ? kgOf(l) : null;
    return { kg: l.length ? kg === null ? null : kg + iron : bare < own.length ? iron : null, ...(bare ? { bare } : {}) };
  };
  const load = (g: Group, parts: readonly LoadPart[], order: readonly string[], size: readonly number[] | null): Load => {
    const m = mass(parts, g.goods);
    return { no: 0, kind: g.kind, unit: g.unit, parts: order, goods: g.goods, size, ...m, over: overOf(size, m.kg, r, w.per) };
  };
  const made: Load[] = [];
  const fresh: { load: Load; nos: number[] }[] = [];
  for (const g of groups) {
    const old = was.get(g) ?? [];
    const flat = g.kind === 'flat';
    if (old.length && old.every((x) => !x.gone && !x.hid && x.kind === g.kind) && old.reduce((n, x) => n + ownOf(x).length, 0) === g.parts.length && old.every((x) => ownOf(x).every((k) => at.get(k) === g)) && sameGoods(old.flatMap((x) => x.goods), g.goods) && (!flat || same)) {
      const again = old.map((x): Load => {
        const keys = ownOf(x);
        const own = keys.map((k) => partOf.get(k)!);
        return { ...load(g, own, keys, flat ? stackOf(own).size : own.length && g.kind === 'solo' ? own[0]!.size : (g.size ?? null)), no: x.no, ...(x.out ? { out: true as const } : {}) };
      });
      // 밀도를 고쳐 한계를 넘게 됐으면 다시 싼다
      if (!flat || again.every((x) => x.parts.length < 2 || (!x.over.kg && !x.over.size))) {
        for (const x of again) made.push(x);
        continue;
      }
    }
    const list = flat ? (yield* stacks(g.parts, r, w.per, !!g.alike)).map((s) => load(g, s.at.map((x) => x.part), s.order(), s.size)) : [load(g, g.parts, g.parts.map((x) => x.key), g.kind === 'solo' && g.parts.length ? g.parts[0]!.size : (g.size ?? null))];
    const nos = old.map((x) => x.no).sort((a, b) => a - b);
    for (const x of list) fresh.push({ load: x, nos: nos.splice(0, 1) });
    yield;
  }
  /** 607차: 옮긴 것을 넣는다. 조립한 가구에 함께 실은 부품은 크기에 넣지 않는다: 어디에 두는지 모른다 */
  const join = (x: Load, more: readonly LoadPart[]): Load => {
    const all = [...x.parts.map((k) => partOf.get(k)!), ...more];
    const s = x.kind === 'whole' ? null : stackOf(all);
    const { bare: _, ...rest } = x;
    void _;
    const [size, m] = [s && all.length ? s.size : x.size, mass(all, x.goods)];
    return { ...rest, parts: x.kind === 'flat' ? s!.order() : all.map((p) => p.key), moved: more.map((p) => p.key), size, ...m, over: overOf(size, m.kg, r, w.per) };
  };
  const lone = (no: number, l: readonly LoadPart[]): Load => ({ no, kind: 'flat', unit: l.every((p) => p.unit === l[0]!.unit) ? l[0]!.unit : -1, parts: [], goods: [], size: null, kg: null, over: {}, ...(had.some((x) => x.no === no && x.out && x.parts.length === l.length && !x.gone && !x.hid) ? { out: true as const } : {}) });
  return numbered([...held, ...made], fresh, pins, lone, join);
}
/** 번호를 붙인다: 쓰던 번호, 빈 번호의 차례. 실은 것 때문이 아니면 빈 번호를 남기지 않는다 */
function numbered(kept: readonly Load[], fresh: readonly { load: Load; nos: number[] }[], pins: ReadonlyMap<number, readonly LoadPart[]>, lone: (no: number, l: readonly LoadPart[]) => Load, join: (x: Load, l: readonly LoadPart[]) => Load): Load[] {
  const used = new Set(kept.map((x) => x.no));
  for (const { load, nos: [no] } of fresh) if (no && !used.has(no)) used.add((load.no = no));
  // 607차: 옮겨 둔 묶음이 없어졌으면 옮긴 것끼리. 그 번호를 다른 것에 주기 전에
  const alone = [...pins].flatMap(([no, l]) => (used.has(no) ? [] : [lone(no, l)]));
  for (const x of alone) used.add(x.no);
  let next = 1;
  const free = (): number => { while (used.has(next)) next++; used.add(next); return next; };
  for (const { load } of fresh) load.no ||= free();
  const all = [...kept, ...fresh.map((x) => x.load), ...alone].map((x) => { const l = pins.get(x.no); return l ? join(x, l) : x; }).sort((a, b) => a.no - b.no);
  for (let i = all.length - 1; i >= 0 && all[i]!.no > all.length; i--) {
    const x = all[i]!;
    if (x.on) continue;
    const { out: _, ...rest } = x;
    void _;
    all[i] = { ...rest, no: free() };
  }
  return all.sort((a, b) => a.no - b.no);
}

// ───────────────────────── 적어 두기 ─────────────────────────

/** 607차: 부품들을 옮긴 묶음들. to: 묶음의 번호나, 새 묶음(0), 앱이 정한 자리로(−1). 실은 묶음은 그대로 둔다. 이름표는 새로 뽑아야 한다 */
export function moveParts(loads: readonly Load[], keys: readonly string[], to: number): Load[] {
  const on = new Set(loads.flatMap((x) => (x.on ? x.parts : [])));
  const own = new Set(keys.filter((k) => !on.has(k)));
  if (!own.size || loads.some((x) => x.no === to && x.on)) return [...loads];
  const out = loads.flatMap((x): Load[] => {
    const less = x.parts.some((k) => own.has(k));
    if (!less && x.no !== to) return [x];
    const { out: _, moved = [], ...rest } = x;
    void _;
    const more = x.no === to ? [...own] : [];
    const by = [...moved.filter((k) => !own.has(k)), ...more];
    const parts = [...x.parts.filter((k) => !own.has(k)), ...more];
    return parts.length || x.goods.length ? [{ ...rest, parts, ...(by.length ? { moved: by } : {}) }] : [];
  });
  return to ? out : [...out, { no: loads.reduce((n, x) => Math.max(n, x.no), 0) + 1, kind: 'flat', unit: -1, parts: [...own], moved: [...own], goods: [], size: null, kg: null, over: {} }];
}
/** 적어 둔 부품 하나. by: 사람이 그 묶음으로 옮긴 것(607차) */
export interface LoadSpot extends PieceId {
  no: number;
  unit: number;
  by?: true;
}
export interface SavedLoad extends Omit<Load, 'parts' | 'over' | 'hid' | 'moved'> {
  spots: LoadSpot[];
}
export interface LoadRec {
  sign: string;
  loads: SavedLoad[];
  /** 607차: 이름표를 뽑을 때 적은 현장의 지문. 견적서의 받는 사람일 수 있어 글은 두지 않는다. 파일 이름을 적었으면 없다 */
  site?: string;
}
export const anyLoaded = (rec: LoadRec | undefined): boolean => !!rec?.loads.some((x) => x.on);
const cell = (key: string): [number, number] => key.split(' ').map(Number) as [number, number];
export const recordOf = (loads: readonly Load[], r: LoadRules, now: Pieces, site = ''): LoadRec => ({
  sign: signOf(r),
  loads: loads.map(({ parts, over: _, hid = [], moved: by, ...x }) => { void _; const moved = new Set(by); return { ...x, spots: [...parts.map((key): LoadSpot => { const [row, nth] = cell(key); return { ...now.id(row, nth), no: now.rows[row]!.no, unit: now.unit(row, nth), ...(moved.has(key) ? { by: true as const } : {}) }; }), ...hid] }; }),
  ...(site ? { site } : {}),
});
/** 적어 둔 것을 지금 목록의 부품으로. 같은 파일에서 찾지 못한 것은 숨긴 것이다 */
export function seatLoads(rec: LoadRec | undefined, now: Pieces): Load[] {
  if (!rec) return [];
  const at = new Map<string, string>();
  now.rows.forEach(({ no, count }, row) => { for (let k = 0; k < count; k++) { const id = now.id(row, k); at.set(id.at, keyOf(row, k)); if (id.path) at.set(`~${no} ${id.path}`, keyOf(row, k)); } });
  const seen = new Set<string>();
  return rec.loads.map(({ spots, ...x }) => {
    const [parts, moved, hid]: [string[], string[], LoadSpot[]] = [[], [], []];
    for (const s of spots) {
      const key = at.get(s.at || `~${s.no} ${s.path}`);
      if (key === undefined || seen.has(key)) hid.push(s);
      else {
        seen.add(key);
        parts.push(key);
        if (s.by) moved.push(key);
      }
    }
    return { ...x, over: {}, parts, ...(moved.length ? { moved } : {}), ...(hid.length ? { hid } : {}) };
  });
}
/** 번호와 가구 번호를 지금 것으로(가구를 다시 나눴다) */
export function renewLoads(rec: LoadRec, now: Pieces): LoadRec {
  const at = new Map<string, LoadSpot>();
  now.rows.forEach(({ no, count }, row) => { for (let k = 0; k < count; k++) { const id = now.id(row, k); at.set(id.at, { ...id, no, unit: now.unit(row, k) }); } });
  return { ...rec, loads: rec.loads.map((x) => { const spots = x.spots.map((s) => ({ ...(at.get(s.at) ?? s), ...(s.by ? { by: true as const } : {}) })); return { ...x, spots, unit: unitOf(x, spots) }; }) };
}
/** 든 부품이 모두 한 가구의 것이면 그 가구 */
const unitOf = (x: Pick<SavedLoad, 'unit'>, spots: readonly LoadSpot[]): number => (spots.length && x.unit !== -1 && spots.every((s) => s.unit === spots[0]!.unit) ? spots[0]!.unit : x.unit);
/** 앞 판에서 적은 것을 고친 파일로. 표시와 같은 차례로 잇되 실은 묶음의 것이 먼저다. 인자는 carryMarks와 같다. unit: 앞 판의 가구 번호 → 지금 번호(없으면 −2) */
export function carryLoads(rec: LoadRec, from: readonly number[], sizes: ReadonlyMap<number, readonly number[]>, now: Pieces, unseen: (x: PieceId) => boolean, unit: (no: number) => number): LoadRec {
  const all = rec.loads.map((x) => x.spots.map((s): DonePiece => ({ ...s, unit: s.unit && unit(s.unit), mask: x.on ? 3 : 1 })));
  const { to, hid } = carryMarks({ list: all.flat() }, from, sizes, now, unseen);
  return {
    ...rec,
    loads: rec.loads.map((x, i) => {
      const gone = new Map<number, number>(x.gone);
      const spots = all[i]!.flatMap(({ mask: _, ...s }, k): LoadSpot[] => {
        void _;
        const p = all[i]![k]!;
        const key = to.get(p);
        if (key === undefined && !hid.has(p)) {
          gone.set(s.no, (gone.get(s.no) ?? 0) + 1);
          return [];
        }
        const by = x.spots[k]!.by ? { by: true as const } : {};
        if (key === undefined) return [{ ...s, at: '', unit: Math.max(0, s.unit), ...by }];
        const [row, nth] = cell(key);
        return [{ ...now.id(row, nth), no: now.rows[row]!.no, unit: now.unit(row, nth), ...by }];
      });
      return { ...x, spots, unit: unitOf({ unit: x.unit > 0 ? unit(x.unit) : x.unit }, spots), ...(gone.size ? { gone: [...gone] } : {}) };
    }),
  };
}
/** 두 기기의 것을 더한다. 같은 묶음들이면 실은 것을 모으고, 다르면 이 기기의 것을 쓴다. other: 저쪽에서 실은 것을 쓰지 못했다 */
export function mergeLoads(mine: LoadRec | undefined, theirs: LoadRec | undefined): { load: LoadRec | undefined; other: boolean } {
  if (!theirs || !mine) return { load: mine ?? theirs, other: false };
  const id = (x: SavedLoad): string => [x.no, ...x.spots.map((s) => s.at || s.path).sort(inOrder), saidGoods(x.goods)].join('|');
  const of = new Map(theirs.loads.map((x) => [id(x), x]));
  if (mine.loads.length === theirs.loads.length && mine.loads.every((x) => of.has(id(x)))) return { load: { ...mine, loads: mine.loads.map((x) => { const y = of.get(id(x))!; return { ...x, ...(y.on ? { on: true as const } : {}), ...(y.out ? { out: true as const } : {}) }; }) }, other: false };
  return anyLoaded(mine) || !anyLoaded(theirs) ? { load: mine, other: anyLoaded(theirs) } : { load: theirs, other: false };
}

// ───────────────────────── 적는 꼴 ─────────────────────────

const KINDS = ['whole', 'flat', 'solo', 'goods'] as const;
const fine = (v: number): number => Math.round(1000 * v) / 1000;
export const packLoads = ({ sign, loads, site }: LoadRec): unknown => [sign, loads.map((x) => [x.no, KINDS.indexOf(x.kind), x.unit, (x.on ? 1 : 0) + (x.out ? 2 : 0), x.size?.map(fine) ?? 0, x.kg === null ? 0 : fine(x.kg), x.goods, x.spots.map((s) => [s.no, s.at, s.path, s.own, s.unit, ...(s.by ? [1] : [])]), ...(x.gone || x.goods.length ? [x.gone ?? []] : []), ...(x.goods.length ? [x.bare ?? 0] : [])]), ...(site ? [site] : [])];
const list = (v: unknown): unknown[] => (Array.isArray(v) ? v : []);
const whole = (v: unknown, from = 0): v is number => Number.isSafeInteger(v) && (v as number) >= from;
const isMark = (v: unknown): v is string => typeof v === 'string' && /^(?:[0-9a-f]{8})?$/.test(v);
const real = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v) && v >= 0;
/** 읽은 값은 하나씩 확인한다. 하나라도 읽지 못하면 번호가 어긋나므로 모두 버린다 */
export function readLoads(v: unknown): LoadRec | null {
  const [sign, all, site] = list(v);
  const nos = new Set<number>();
  const loads = list(all).map((x): SavedLoad | null => {
    const [no, kind, unit, flags, size, kg, goods, spots, gone, bare] = list(x);
    const g = list(goods).map((y) => list(y));
    const s = list(spots).map((y): LoadSpot | null => { const [n, at, path, own, u, by] = list(y); return whole(n, 1) && typeof at === 'string' && at.length < 60 && isMark(path) && isMark(own) && whole(u) ? { no: n, at, path, own, unit: u, ...(by === 1 ? { by: true as const } : {}) } : null; });
    const lost = list(gone).map((y) => list(y));
    if (!whole(no, 1) || nos.has(no) || !whole(kind) || !KINDS[kind] || !whole(unit, -2) || !whole(flags) || flags > 3 || (size !== 0 && !(list(size).length === 3 && list(size).every(real))) || !real(kg) || g.some((y) => !isMark(y[0]) || !whole(y[1], 1)) || s.some((y) => !y) || lost.some((y) => !whole(y[0]) || !whole(y[1], 1)) || (bare !== undefined && !whole(bare))) return null;
    nos.add(no);
    return { no, kind: KINDS[kind], unit, spots: s as LoadSpot[], goods: g as [string, number][], size: size === 0 ? null : (size as number[]), kg: kg || null, /* 612차 전에 적은 무게에는 철물이 들지 않았다 */ ...((bare ?? g.length) ? { bare: bare ?? g.length } : {}), ...(flags & 1 ? { on: true as const } : {}), ...(flags & 2 ? { out: true as const } : {}), ...(lost.length ? { gone: lost as [number, number][] } : {}) };
  });
  return typeof sign === 'string' && sign.length < 100 && loads.length && loads.every((x) => x) ? { sign, loads: loads as SavedLoad[], ...(site && isMark(site) ? { site } : {}) } : null;
}
export const packRules = (r: LoadRules): unknown => [r.how, r.other, r.solo, r.kg, r.size, ...(r.site ? [r.site] : [])];
export function readRules(v: unknown): LoadRules | null {
  const [how, other, solo, kg, size, site] = list(v);
  if (typeof how !== 'string' || !Object.hasOwn(HOWS, how) || !real(kg) || list(size).length !== 3 || !list(size).every(real)) return null;
  return { how: how as How, other: list(other).filter((x): x is number => whole(x)), solo: list(solo).filter((x): x is string => typeof x === 'string' && /^(?:p\d{1,9}|g[0-9a-f]{8})$/.test(x)), kg, size: size as [number, number, number], site: typeof site === 'string' ? site.slice(0, SITE) : '' };
}
