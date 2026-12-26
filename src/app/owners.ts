/**
 * 593차: 부품 하나하나가 어느 가구의 것인지를 이름표(labelview.ts)와 원판 배치(nestview.ts)에 적는 글과 셈(DOM 없음). 가구를 나눈 답은 furnview.ts의 것을 그대로 쓴다: 따로 셈하지 않는다.
 *
 * - 똑같은 부품이 여러 가구에 들면 줄의 몇째 부품인지로 하나씩 정한다. 이름표의 「몇째/모두」와 같은 차례이므로 개수가 가구마다의 부품 수와 같다
 * - 원판에 앉힌 판은 셈이 줄만 알고 몇째인지는 모른다. 같은 줄의 판은 서로 바꿔도 같으므로 앞 원판부터 가구 번호의 차례로 준다. 배치는 바뀌지 않는다
 */
import type { NestLeft, NestPiece, NestPlan } from '../convert/nest';
import { fileText as F, joinMixed, mix, type Mixed } from './filetext';
import { fmtCount } from './format';
import type { FurnView, Kind, Unit } from './furnview';
import { mixText } from './i18n';
import type { Picks } from './recut';
import { keyOf } from './shopmarks';

export type Owners = Pick<FurnView, 'units' | 'owner'> & Partial<Pick<FurnView, 'pin' | 'pinParts' | 'spent' | 'spend' | 'desk' | 'lay'>>;
export type { Unit };

/** 종이와 화면에서 가구를 부르는 글: 「가구 2, 4 · 옷장 × 2」 */
export const kindName = (k: Kind): Mixed => (k[0].site ? k[0].name : joinMixed([mix`가구 ${F(k.map((u) => u.no).join(', '))}`, k.length > 1 ? [...k[0].name, ` × ${k.length}`] : k[0].name]));
const NONE = '어느 가구에도 들지 않음';
/** 부품 하나의 가구: 「가구 2 · 옷장」. 609차: 모은 목록에서는 현장의 이름 */
export const unitText = (u: Unit | null): string => mixText(u ? kindName([u]) : [NONE]);
/** 번호만: 「가구 2」. 어느 가구에도 들지 않았으면 빈 글. 609차: 현장은 부품 번호의 글자로 알아보므로 적지 않는다 */
export const unitNo = (u: Unit | null): string => (u && !u.site ? mixText(mix`가구 ${F(String(u.no))}`) : '');
/** 부품 여럿의 가구: 「가구 1, 1, 3」. 번호 하나가 부품 하나다 */
export function unitNos(l: readonly (Unit | null)[]): string {
  const sites = [...new Set(l)].filter((u) => u?.site);
  if (sites.length) return sites.map(unitText).join(', ');
  const nos = l.flatMap((u) => (u ? [u.no] : []));
  return mixText(joinMixed([...(nos.length ? [mix`가구 ${F(nos.join(', '))}`] : []), ...(nos.length < l.length ? [[l.length - nos.length > 1 ? `어느 가구에도 들지 않음 ${fmtCount(l.length - nos.length)}개` : NONE]] : [])]));
}

export interface Seats {
  of: ReadonlyMap<NestPiece, Unit | null>;
  /** 앉히지 못한 줄마다 */
  left: ReadonlyMap<NestLeft, (Unit | null)[]>;
  /** 595차: 앉힌 판마다 그 줄의 몇째 부품인가(이름표의 몇째와 같다) */
  nth: ReadonlyMap<NestPiece, number>;
}
/** 598차: 줄마다 다음 부품이 그 줄의 몇째이고 어느 가구의 것인지. 가구 번호의 차례이고, 어느 가구에도 들지 않은 것이 끝이다 */
export function seater(count: (row: number) => number, picks: Picks | null, o: Pick<Owners, 'owner'> | null, /** 602차: 이미 자리가 정해진 부품(keyOf) */ taken: ReadonlySet<string> = new Set()): (row: number) => { k: number; u: Unit | null } {
  const lines = new Map<number, { k: number; u: Unit | null }[]>();
  return (row) => {
    let l = lines.get(row);
    if (!l) {
      const nths = (picks ? (picks.get(row) ?? []) : Array.from({ length: count(row) }, (_, k) => k)).filter((k) => !taken.has(keyOf(row, k)));
      // 뒤에서 꺼낸다: 큰 번호가 앞에, 어느 가구에도 들지 않은 것은 맨 앞에
      lines.set(row, (l = nths.map((k) => ({ k, u: o?.owner(row, k) ?? null })).sort((a, b) => (b.u?.no ?? Infinity) - (a.u?.no ?? Infinity) || 0)));
    }
    return l.pop() ?? { k: -1, u: null };
  };
}
/** 앉힌 판과 앉히지 못한 부품마다의 가구. fixed(602차): 몇째인지 정해진 판(적어 둔 배치에서 온 것). rows: 배치에 쓴 줄(고른 부품만이면 그 개수). o가 null이면 가구를 나누지 않은 것이다 */
export function seatsOf(plan: NestPlan, rows: readonly { count: number }[], picks: Picks | null, o: Pick<Owners, 'owner'> | null, fixed: ReadonlyMap<NestPiece, number> = new Map()): Seats {
  const next = seater((row) => rows[row]!.count, picks, o, new Set([...fixed].map(([p, k]) => keyOf(p.row, k))));
  const [of, nth] = [new Map<NestPiece, Unit | null>(), new Map<NestPiece, number>()];
  for (const { sheets } of plan.groups)
    for (const { pieces } of sheets)
      for (const p of pieces) {
        const k0 = fixed.get(p);
        const { k, u } = k0 === undefined ? next(p.row) : { k: k0, u: o?.owner(p.row, k0) ?? null };
        of.set(p, u);
        nth.set(p, k);
      }
  return { of, nth, left: new Map(plan.left.map((x) => [x, Array.from({ length: x.count }, () => next(x.row).u)])) };
}
