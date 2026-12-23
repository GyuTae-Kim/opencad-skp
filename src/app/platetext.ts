/** 판 부품의 이름과 옆면 구멍·홈을 적는 글(목록의 세부와 CSV — platesview.ts, 두 판 견주기 — versusview.ts). 572차에 platesview.ts에서 옮겼다 */
import { fileText as F, joinMixed, mix, nameText, type Mixed } from './filetext';
import { fmtCount } from './format';
import { mixText } from './i18n';
import type { PlateBore, PlateRow, PlateSlot } from './protocol';

/** 이름들(앞의 셋까지) */
export function names(r: PlateRow): Mixed {
  const first = joinMixed(r.names.slice(0, 3).map((n) => [nameText(n)]), ', ');
  return r.names.length > 3 ? mix`${first} 외 ${fmtCount(r.names.length - 3)}개` : first;
}
export const app = (s: string): Mixed => [{ file: s, ui: true }];
/** 변의 이름(PlateBore.side 차례) */
const SIDES = ['왼쪽 변', '오른쪽 변', '위쪽 변', '아래쪽 변', '비스듬한 변'] as const;
/** 적는 글이 같은 것끼리 */
export function alike<T extends object>(l: readonly T[], key: (x: T) => unknown[]): T[][] {
  const by = new Map<string, T[]>();
  for (const x of l) {
    const k = key(x).join('|');
    const same = by.get(k);
    if (same) same.push(x);
    else by.set(k, [x]);
  }
  return [...by.values()];
}
// 틀 안의 틀은 옮겨지지 않는다 — 먼저 옮겨서 끼운다
export const put = (m: Mixed): ReturnType<typeof F> => F(mixText(m));
/** 변의 이름. 변이 판의 길이·폭보다 짧으면(꺾인 판) 어느 변인지 길이로 알린다 */
const sideName = ({ size }: Pick<PlateRow, 'size'>, { side, edge }: Pick<PlateBore, 'side' | 'edge'>, n: (mm: number) => string): Mixed | ReturnType<typeof F> =>
  side < 4 && Math.abs(edge - size[side < 2 ? 1 : 0]) < 0.15 ? app(SIDES[side]) : put(mix`${app(SIDES[side])}(길이 ${n(edge)})`);
/** 570차: 다른 홈·구멍과 이어진 것 */
const tied = (x: { joined?: true }, said: Mixed): Mixed => (x.joined ? mix`${put(said)}(이어짐)` : said);
/** 옆면 구멍: 변과 크기, 앞면에서의 거리가 같은 것끼리 한 마디 */
export function boreTexts(r: Pick<PlateRow, 'size'>, bores: readonly PlateBore[], n: (mm: number) => string, unit: string, sep = ', '): Mixed[] {
  return alike(bores, (x) => [x.side, n(x.edge), n(x.d), n(x.depth), n(x.z), !!x.through, !!x.joined]).map((l) => {
    const { side, d, depth, z, through } = l[0]!;
    const name = sideName(r, l[0]!, n);
    const deep = through ? put(mix`${n(depth)}(관통)`) : n(depth);
    const at = l.map((x) => n(x.at)).join(sep);
    return tied(l[0]!, side < 2
      ? mix`${name} 구멍 ${fmtCount(l.length)}개: 지름 ${n(d)}, 깊이 ${deep}, 앞면에서 ${n(z)}, 아래 끝에서 ${at} ${unit}`
      : mix`${name} 구멍 ${fmtCount(l.length)}개: 지름 ${n(d)}, 깊이 ${deep}, 앞면에서 ${n(z)}, 왼쪽 끝에서 ${at} ${unit}`);
  });
}
/** 566차: 옆면의 네모난 홈과 구멍: 변과 크기, 앞면에서의 거리가 같은 것끼리 한 마디. 끝이 트인 것은 그 끝부터의 길이로 */
export function slotTexts(r: Pick<PlateRow, 'size'>, slots: readonly PlateSlot[], n: (mm: number) => string, unit: string, sep = ', '): Mixed[] {
  const say = (l: readonly PlateSlot[]): Mixed => {
    const { side, len, wide, depth, z, open, through, round, tip } = l[0]!;
    const name = sideName(r, l[0]!, n);
    const long = n(len);
    const deep = through ? put(mix`${n(depth)}(관통)`) : n(depth);
    if (open) {
      const from: Mixed =
        open === 3 ? ['끝에서 끝까지']
        : side < 2 ? (open === 1 ? [`아래 끝부터 길이 ${long}`] : [`위 끝부터 길이 ${long}`])
        : open === 1 ? [`왼쪽 끝부터 길이 ${long}`] : [`오른쪽 끝부터 길이 ${long}`];
      // 570차: 바닥이 반원인 것 — 깊이는 가장 깊은 데까지
      if (round === 'floor') return mix`${name} 바닥이 둥근 홈 ${fmtCount(l.length)}개: ${put(from)}, 폭 ${n(wide)}, 깊이 ${deep}, 앞면에서 홈까지 ${n(z)} ${unit}`;
      // 569차: 트이지 않은 끝만 반원인 것 — 길이는 트인 끝에서 둥근 끝까지
      if (round) return mix`${name} 한쪽 끝만 둥근 홈 ${fmtCount(l.length)}개: ${put(from)}, 폭 ${n(wide)}, 깊이 ${deep}, 앞면에서 홈까지 ${n(z)} ${unit}`;
      return mix`${name} 홈 ${fmtCount(l.length)}개: ${put(from)}, 폭 ${n(wide)}, 깊이 ${deep}, 앞면에서 홈까지 ${n(z)} ${unit}`;
    }
    const at = l.map((x) => n(x.at)).join(sep);
    if (round === 'floor')
      return side < 2
        ? mix`${name} 바닥이 둥근 홈 ${fmtCount(l.length)}개: 길이 ${long}, 폭 ${n(wide)}, 깊이 ${deep}, 앞면에서 홈까지 ${n(z)}, 아래 끝에서 홈까지 ${at} ${unit}`
        : mix`${name} 바닥이 둥근 홈 ${fmtCount(l.length)}개: 길이 ${long}, 폭 ${n(wide)}, 깊이 ${deep}, 앞면에서 홈까지 ${n(z)}, 왼쪽 끝에서 홈까지 ${at} ${unit}`;
    // 570차: 두 끝이 막힌 채 한쪽만 반원인 것 — 길이는 곧은 끝에서 둥근 끝까지
    if (round === 'end') {
      const end = put([side < 2 ? (tip === 1 ? '아래쪽 끝' : '위쪽 끝') : tip === 1 ? '왼쪽 끝' : '오른쪽 끝']);
      return side < 2
        ? mix`${name} 한쪽 끝만 둥근 홈 ${fmtCount(l.length)}개: 길이 ${long}, 폭 ${n(wide)}, 깊이 ${deep}, 앞면에서 홈까지 ${n(z)}, 아래 끝에서 홈까지 ${at} ${unit}, 둥근 쪽은 ${end}`
        : mix`${name} 한쪽 끝만 둥근 홈 ${fmtCount(l.length)}개: 길이 ${long}, 폭 ${n(wide)}, 깊이 ${deep}, 앞면에서 홈까지 ${n(z)}, 왼쪽 끝에서 홈까지 ${at} ${unit}, 둥근 쪽은 ${end}`;
    }
    // 567차: 두 끝이 반원인 것(도미노) — 길이는 둥근 끝에서 끝까지
    if (round)
      return side < 2
        ? mix`${name} 끝이 둥근 홈 ${fmtCount(l.length)}개: 길이 ${long}, 폭 ${n(wide)}, 깊이 ${deep}, 앞면에서 홈까지 ${n(z)}, 아래 끝에서 홈까지 ${at} ${unit}`
        : mix`${name} 끝이 둥근 홈 ${fmtCount(l.length)}개: 길이 ${long}, 폭 ${n(wide)}, 깊이 ${deep}, 앞면에서 홈까지 ${n(z)}, 왼쪽 끝에서 홈까지 ${at} ${unit}`;
    return side < 2
      ? mix`${name} 홈 ${fmtCount(l.length)}개: 길이 ${long}, 폭 ${n(wide)}, 깊이 ${deep}, 앞면에서 홈까지 ${n(z)}, 아래 끝에서 홈까지 ${at} ${unit}`
      : mix`${name} 홈 ${fmtCount(l.length)}개: 길이 ${long}, 폭 ${n(wide)}, 깊이 ${deep}, 앞면에서 홈까지 ${n(z)}, 왼쪽 끝에서 홈까지 ${at} ${unit}`;
  };
  return alike(slots, (x) => [x.side, n(x.edge), n(x.len), n(x.wide), n(x.depth), n(x.z), x.open, !!x.through, x.round, x.tip, !!x.joined]).map((l) => tied(l[0]!, say(l)));
}
