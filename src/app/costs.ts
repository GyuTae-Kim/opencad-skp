/**
 * 598차: 재료비 셈(DOM 없음) — 원판 · 각재 · 엣지 · 철물 · 가공을 센 것(줄)에 사람이 넣은 값을 곱해 더하고, 가구마다 나눈다. 화면(costview.ts)과 인쇄, CSV가 모두 이 답 하나를 쓴다.
 *
 * - 값은 짐작하지 않는다. 값이 없는 줄은 더하지 않고 몇 줄인지 센다(blank). 가공은 값을 넣은 것만 고른 것으로 본다(some): 값이 없어도 빠진 것으로 세지 않는다
 * - 줄마다 화면에 적는 수량에 값을 곱해 반올림하고 더한다(money.ts). 배송이나 인건비처럼 사람이 이름을 적은 것(more)은 가구로 나누지 않는다
 * - 몫(by)은 정수다: 원판은 쓴 넓이, 각재는 길이, 엣지와 홈은 길이, 철물과 구멍은 개수. 가구마다의 것과 가구로 나누지 않은 것을 더하면 모두의 합이다
 * - 일의 양: 줄의 수 × 가구의 수
 */
import type { Mixed } from './filetext';
import { amountOf, type Currency, split } from './money';
import type { Unit } from './owners';
import type { WorkItem } from './worksum';

export const GROUPS = { board: '원판', bar: '각재', edge: '엣지', goods: '철물', paint: '도료', work: '가공' } as const;
export type Group = keyof typeof GROUPS;
export const GROUP_KEYS = Object.keys(GROUPS) as Group[];
/** 수량을 세는 말과 값의 이름 */
export const PERS = { sheet: ['장', '한 장 값'], each: ['개', '한 개 값'], can: ['통', '한 통 값'], m: ['m', '1 m 값'], ft: ['ft', '1 ft 값'] } as const;
export type Per = keyof typeof PERS;
export const perOf = (p: Per): 1 | 100 => (p === 'm' || p === 'ft' ? 100 : 1);

/** 가공의 갈래: 무엇을 세나(worksum.ts의 갈래), 길이로 세나. contour는 바깥 윤곽과 둥글지 않은 구멍의 둘레만이다(둥근 구멍은 드릴로 뚫는 것으로 이미 세었다). 610차: 모은 현장(pool.ts)도 쓴다 */
export const WORKS = {
  hole: ['구멍 뚫기', ['through', 'blind', 'bore', 'barHole']],
  sink: ['접시 자리', ['sink']],
  groove: ['홈 파기', ['groove', 'slot', 'barSlot']],
  pocket: ['네모 자리 파기', ['pocket', 'mortise', 'barPocket', 'odd']],
  tenon: ['각재의 장부', ['tenon']],
  miter: ['각재의 비스듬히 자른 끝', ['miter']],
  contour: ['윤곽을 도는 길이', ['contour']],
} as const;
export type WorkKind = keyof typeof WORKS;
export const WORK_KINDS = Object.keys(WORKS) as WorkKind[];
export const longWork = (kind: WorkKind): boolean => kind === 'groove' || kind === 'contour';
export const SAW = '원판을 톱질하는 길이';
/** 값을 매기는 어느 갈래인가(없으면 undefined) */
export const workOf = (x: Pick<WorkItem, 'kind' | 'exact'>): WorkKind | undefined => WORK_KINDS.find((k) => (WORKS[k][1] as readonly string[]).includes(x.kind) && !(k === 'contour' && x.exact === '2'));

export interface CostLine {
  key: string;
  group: Group;
  say: Mixed;
  /** 수량: 개수나 0.01 m(ft)로 센 길이 */
  n: number;
  per: Per;
  /** 가구마다의 몫(null은 어느 가구에도 들지 않은 것) */
  by: ReadonlyMap<Unit | null, number>;
  /** 값을 넣은 것만 고른 것으로 본다 */
  some?: true;
}
export interface Costed {
  /** 줄마다의 값과 금액(값이 없으면 null) */
  lines: { line: CostLine; price: string | null; amount: bigint | null; shares: bigint[] }[];
  /** 가구로 나누지 않는 것. 값을 읽지 못한 것은 amount가 null이다 */
  more: { name: string; price: string; amount: bigint | null }[];
  total: bigint;
  /** 값이 있는 줄과 없는 줄(고르지 않은 가공은 빼고) */
  priced: number;
  blank: number;
  /** 가구마다: 갈래마다의 합과 모두의 합. 어느 가구에도 들지 않은 것이 있으면 끝에 null */
  units: { unit: Unit | null; groups: Map<Group, bigint>; total: bigint }[];
  /** 가구로 나누지 않은 것의 합 */
  apart: bigint;
}
const add = (l: readonly bigint[]): bigint => l.reduce((s, v) => s + v, 0n);

/** units: 나눈 가구들(나누지 않았으면 빈 목록) */
export function costed(lines: readonly CostLine[], price: (key: string) => string | null, more: readonly (readonly [name: string, price: string])[], units: readonly Unit[], currency: Currency): Costed {
  const seats: (Unit | null)[] = units.length ? [...units, ...(lines.some((x) => x.by.get(null)) ? [null] : [])] : [];
  const out = lines.map((line): Costed['lines'][number] => {
    const own = price(line.key);
    const amount = own === null ? null : amountOf(own, line.n, perOf(line.per), currency);
    return { line, price: own, amount, shares: amount === null ? [] : split(amount, seats.map((u) => line.by.get(u) ?? 0)) };
  });
  const rest = more.map(([name, own]): Costed['more'][number] => ({ name, price: own, amount: own === '' ? null : amountOf(own, 1, 1, currency) }));
  const apart = add(rest.map((x) => x.amount ?? 0n));
  return {
    lines: out,
    more: rest,
    apart,
    total: add(out.map((x) => x.amount ?? 0n)) + apart,
    priced: out.filter((x) => x.amount !== null).length + rest.filter((x) => x.amount !== null).length,
    blank: out.filter((x) => x.amount === null && !x.line.some).length + rest.filter((x) => x.amount === null).length,
    units: seats.map((unit, i) => {
      const groups = new Map<Group, bigint>();
      for (const { line, shares } of out) if (shares.length) groups.set(line.group, (groups.get(line.group) ?? 0n) + shares[i]!);
      return { unit, groups, total: add([...groups.values()]) };
    }),
  };
}
