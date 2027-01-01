/**
 * 630차: 「크기를 바꾼 가구」(resizeview.ts)에 넣은 것의 기억(DOM 없음). 전에는 이 창에서만 쥐고 있어, 새 크기로 지은 가구를 벽에 맞추거나 구멍을 낼 수 없었다(함께 고치기 — deeds.ts).
 *
 * - 길이는 mm다. 넣지 않은 치수는 null이다
 * - 부품의 줄과 구멍의 열쇠는 이 파일의 목록에서만 맞는다: 고친 파일로 잇지 않는다
 * - 읽은 값은 하나씩 확인한다
 */
import type { SizeAxis, SizeReport, SizeRule, SizeSplit, Thick } from './protocol';

export type N = number | null;
type Three<T> = [T, T, T];
export interface KeptSize {
  /** 가구 번호(나누지 않은 모형이면 0) */
  no: number;
  /** 새 폭 · 깊이 · 높이 */
  to: Three<N>;
  split: Three<SizeSplit>;
  parts: Record<string, SizeRule>;
  groups: Record<string, SizeRule>;
  /** 가까운 다보 구멍에 맞출 선반들 */
  snap: number[];
  /** 줄(또는 「t18.0」처럼 두께)마다 새 두께와 그대로 둘 면 */
  thick: [key: string, to: number, keep: '' | NonNullable<Thick['keep']>][];
  /** 631차: 파일의 나머지는 빼고 이 가구만 */
  only?: true;
}
type Obj = Record<string, unknown>;
const list = (v: unknown): unknown[] => (Array.isArray(v) ? v : []);
const long = (v: unknown): N => (typeof v === 'number' && v > 0 && v <= 1e5 ? v : null);
const count = (v: unknown): v is number => typeof v === 'number' && Number.isInteger(v) && v >= 0 && v < 1e9;
const RULES: readonly SizeRule[] = ['lo', 'hi', 'mid', 'fill'];
const packSplit = (s: SizeSplit): unknown[] => (s.how === 'one' ? [s.how, s.k] : s.how === 'own' ? [s.how, ...s.grow] : [s.how]);
function readSplit(v: unknown): SizeSplit {
  const [how, ...l] = list(v);
  if (how === 'ratio') return { how };
  if (how === 'one' && count(l[0])) return { how, k: l[0] };
  if (how === 'own' && l.length && l.every((x): x is number => typeof x === 'number' && Math.abs(x) < 1e5)) return { how, grow: l };
  return { how: 'even' };
}
const rules = (v: unknown): Record<string, SizeRule> => Object.fromEntries(list(v).flatMap((x): [string, SizeRule][] => { const [key, rule] = list(x); const to = RULES.find((r) => r === rule); return typeof key === 'string' && key.length < 400 && to ? [[key, to]] : []; }));
export const packSize = (k: KeptSize): Obj => ({ n: k.no, t: k.to, s: k.split.map(packSplit), p: Object.entries(k.parts), g: Object.entries(k.groups), a: k.snap, h: k.thick, ...(k.only ? { o: 1 } : {}) });
export function readSize(v: unknown): KeptSize | null {
  if (typeof v !== 'object' || v === null || Array.isArray(v)) return null;
  const e = v as Obj;
  const [to, split] = [list(e.t), list(e.s)];
  const out: KeptSize = {
    no: count(e.n) ? e.n : 0, to: [long(to[0]), long(to[1]), long(to[2])], split: [readSplit(split[0]), readSplit(split[1]), readSplit(split[2])], parts: rules(e.p), groups: rules(e.g), snap: list(e.a).filter(count),
    thick: list(e.h).flatMap((x): KeptSize['thick'] => { const [key, v, keep] = list(x); const mm = long(v); return typeof key === 'string' && /^(?:\d{1,9}|t\d{1,6}\.\d)$/.test(key) && mm !== null ? [[key, mm, keep === 'lo' || keep === 'mid' || keep === 'hi' ? keep : '']] : []; }), ...(e.o === 1 ? { only: true as const } : {}),
  };
  return out.to.some((x) => x !== null) || out.thick.length || out.split.some((x) => x.how === 'own') ? out : null;
}

/** 처음에 닿은 것으로 볼 사이와, 달라졌다고 볼 만큼(mm) */
export const [BESIDE, APART] = [3, 0.5];
/** 새로 겹치거나(by > 0) 벌어진(by < 0) 가구 하나. side가 null이면 겹쳤는데 처음에 어느 쪽에 있었는지 알 수 없는 것(둘러싸거나 걸친 것)이라 얼마나 옮길지 말하지 않는다 */
export interface Beside<K> {
  who: K;
  axis: SizeAxis;
  side: 0 | 1 | null;
  by: number;
}
/**
 * 631차: 부품마다의 사이를 가구끼리로. of: 그 부품이 든 가구(어느 가구에도 들지 않은 것은 저마다)
 * 634차: 어느 쪽에 있었는지는 둘레(near)의 부품만이 아니라 그 가구의 모든 부품(rest)으로 본다. 전에는 밑의 장보다 넓어 양옆으로 내민 위 장에서, 밑의 장의 바로 곁에 선 옆판 하나만 보고 「옆에서 2 mm 겹침」이라고 했다(위에서 20 mm)
 */
export function besideOf<K>({ near = [], rest }: Pick<SizeReport, 'near' | 'rest'>, of: (i: number) => K): Beside<K>[] {
  const whole = new Map<K, number[]>();
  const close = new Set(near.map((x) => x.i));
  if (rest && near.length) { const keys = new Set(near.map((x) => of(x.i))); for (let i = 0; 6 * i < rest.boxes.length; i++) if (!Number.isNaN(rest.boxes[6 * i]!)) { const key = of(i); if (!keys.has(key)) continue; const l = whole.get(key); if (l) l.push(i); else whole.set(key, [i]); } }
  /** 그 가구가 통째로 그 쪽 밖에 있었나 */
  const beyond = (key: K, a: SizeAxis, side: 0 | 1): boolean => !rest || (whole.get(key) ?? []).every((i) => (side ? rest.boxes[6 * i + a]! >= rest.was[3 + a]! - BESIDE : rest.boxes[6 * i + 3 + a]! <= rest.was[a]! + BESIDE));
  /** 둘레 밖에서 이 가구를 마주 보던 부품: 그 쪽에 있었고 그만큼 떨어져 있었다 */
  const faced = (key: K, a: SizeAxis): [number, number] => (rest ? (whole.get(key) ?? []) : []).reduce<[number, number]>((m, i) => {
    const b = (k: number): number => rest!.boxes[6 * i + k]!;
    const apart = [0, 1, 2].some((c) => c !== a && (b(c) >= rest!.was[3 + c]! - APART || b(3 + c) <= rest!.was[c]! + APART));
    if (apart || close.has(i)) return m;
    const [lo, hi] = [b(3 + a) - rest!.was[a]!, rest!.was[3 + a]! - b(a)];
    return [Math.max(m[0], lo), Math.max(m[1], hi)];
  }, [-Infinity, -Infinity]);
  type Way = { axis: SizeAxis; was: [number, number]; by: [number, number]; at: Set<0 | 1 | null> };
  const all = new Map<K, { ways: Map<SizeAxis, Way>; bite: boolean }>();
  for (const { i, axis, was, by, at, bite } of near) {
    const key = of(i);
    const x = all.get(key) ?? { ways: new Map<SizeAxis, Way>(), bite: false };
    all.set(key, x);
    x.bite ||= !!bite;
    const had = x.ways.get(axis);
    const most = (p: readonly number[] | undefined, q: readonly number[]): [number, number] => [Math.max(p?.[0] ?? -Infinity, q[0]!), Math.max(p?.[1] ?? -Infinity, q[1]!)];
    x.ways.set(axis, { axis, was: most(had?.was, was), by: most(had?.by, by), at: (had?.at ?? new Set<0 | 1 | null>()).add(at) });
  }
  return [...all].flatMap(([key, { ways, bite }]): Beside<K>[] => {
    const on = [...ways.values()].flatMap(({ axis, was: own, by, at }): Beside<K>[] => {
      const far = faced(key, axis);
      const was = [Math.max(own[0], far[0]), Math.max(own[1], far[1])] as const;
      // 처음에 어느 쪽에 있었나: 마주 보는 데가 있었으면 그 사이로, 없었으면 모두 같은 쪽 밖에 있던 것만
      const [only] = at;
      const side = was[1] > -Infinity || was[0] > -Infinity ? (was[1] <= BESIDE ? 1 : was[0] <= BESIDE ? 0 : null) : at.size === 1 && only !== null && beyond(key, axis, only!) ? only! : null;
      if (side === null || by[side] === -Infinity) return [];
      // 겹쳤으면 옮겨서 비킬 만큼, 아니면 닿아 있던 것이 벌어진 만큼
      return (bite ? by[side] > APART : was[side] >= 0 - BESIDE && by[side] < was[side] - APART) ? [{ who: key, axis, side, by: by[side] }] : [];
    });
    const [best] = on.sort((p, q) => Math.abs(p.by) - Math.abs(q.by));
    // 겹친 것은 어느 쪽인지 몰라도 말한다
    return best ? [best] : bite ? [{ who: key, axis: 0, side: null, by: 0 }] : [];
  });
}
