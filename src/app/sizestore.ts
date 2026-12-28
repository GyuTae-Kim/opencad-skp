/**
 * 630차: 「크기를 바꾼 가구」(resizeview.ts)에 넣은 것의 기억(DOM 없음). 전에는 이 창에서만 쥐고 있어, 새 크기로 지은 가구를 벽에 맞추거나 구멍을 낼 수 없었다(함께 고치기 — deeds.ts).
 *
 * - 길이는 mm다. 넣지 않은 치수는 null이다
 * - 부품의 줄과 구멍의 열쇠는 이 파일의 목록에서만 맞는다: 고친 파일로 잇지 않는다
 * - 읽은 값은 하나씩 확인한다
 */
import type { SizeRule, SizeSplit, Thick } from './protocol';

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
export const packSize = (k: KeptSize): Obj => ({ n: k.no, t: k.to, s: k.split.map(packSplit), p: Object.entries(k.parts), g: Object.entries(k.groups), a: k.snap, h: k.thick });
export function readSize(v: unknown): KeptSize | null {
  if (typeof v !== 'object' || v === null || Array.isArray(v)) return null;
  const e = v as Obj;
  const [to, split] = [list(e.t), list(e.s)];
  const out: KeptSize = {
    no: count(e.n) ? e.n : 0, to: [long(to[0]), long(to[1]), long(to[2])], split: [readSplit(split[0]), readSplit(split[1]), readSplit(split[2])], parts: rules(e.p), groups: rules(e.g), snap: list(e.a).filter(count),
    thick: list(e.h).flatMap((x): KeptSize['thick'] => { const [key, v, keep] = list(x); const mm = long(v); return typeof key === 'string' && /^(?:\d{1,9}|t\d{1,6}\.\d)$/.test(key) && mm !== null ? [[key, mm, keep === 'lo' || keep === 'mid' || keep === 'hi' ? keep : '']] : []; }),
  };
  return out.to.some((x) => x !== null) || out.thick.length || out.split.some((x) => x.how === 'own') ? out : null;
}
