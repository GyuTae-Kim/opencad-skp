/**
 * 594차: 부품의 지문(순수) — 앞에 뽑은 이름표의 번호를 고친 파일에서도 이어 가려면 그때의 부품과 지금의 부품이 같은지 알아야 한다. 앞 파일은 다시 읽을 수 없으므로 견주는 셈(alike.ts)에 드는 값만 적어 둔다.
 *
 * - 하나로 줄인 글(해시)이 아니다: 0.1 mm 안의 차이를 같은 것으로 보는 셈은 반올림한 값의 해시로는 할 수 없다(반올림이 갈리는 데에 걸친 치수가 늘 있다)
 * - 자리는 0.001 mm까지 적는다. 거의 곧은 자리의 점(weak)은 견줄 때 없어도 되는 것이라 적지 않는다: 둥글게 그린 다각형 구멍 하나가 스물네 점이다
 * - 재질은 이름의 지문만 둔다(파일의 글을 이 브라우저에 남기지 않는다)
 * - 595차: 판에는 성한 네모(clear.ts)도 둔다. 설계가 바뀌어 남았을 때 새 부품의 재료로 쓴다. 598차: 각재에는 단면이 통째로 성한 가장 긴 데
 */
import { lotMark } from '../app/neststore';
import type { PartPrint, PartPrints, PlateBarWork } from '../app/protocol';
import { barWays, barWorks } from './bars';
import { barClearOf, clearOf } from './clear';
import type { Plate, PlateSheet } from './plates';

const round = (v: number): number => Math.round(1000 * v) / 1000;

function printOf(p: Plate, mm: number, mat: (list: string) => string, works?: PlateBarWork[]): PartPrint {
  const by = new Map<string, PartPrint['marks'][number]>();
  for (const m of p.marks) {
    if (m.weak) continue;
    const head = [m.kind.startsWith('mat') ? `mat${mat(m.kind.slice(3))}` : m.kind, round(m.z * mm), round(m.size * mm), m.up] as const;
    const key = head.join('|');
    let l = by.get(key);
    if (!l) by.set(key, (l = [...head]));
    l.push(round(m.p[0] * mm), round(m.p[1] * mm));
  }
  return { still: [...p.size, p.deep, p.spin, ...p.far].map((v) => round(v * mm)), mats: p.mats.map(mat) as PartPrint['mats'], cut: [p.holes, p.cuts.length], marks: [...by.values()], ...(p.bar ? { bar: true } : {}), ...(works ? { works } : {}) };
}
/** 목록의 줄마다. 각재는 이웃한 면을 앞으로 삼아 읽은 것과, 상자째 돌려 놓을 수 있는 자세마다의 가공도 */
export function partPrints({ reps, paints, same }: Pick<PlateSheet, 'reps' | 'paints' | 'same'>, mm: number): PartPrints {
  const marks = paints.map((s) => (s ? lotMark(s) : '0'));
  const mat = (l: string): string => (l ? l.split(',').map((x) => marks[Number(x)]!).sort((p, q) => (p < q ? -1 : 1)).join() : l);
  return {
    same: same * mm,
    rows: reps.map((p) => {
      const plain = !!p.bar && !p.side && !p.cavity && !p.marks.some((m) => m.kind.startsWith('mat'));
      const clear = p.bar ? barClearOf(p, mm) : clearOf(p, mm, (id) => marks[id]!);
      return { one: { ...printOf(p, mm, mat, plain ? barWorks(p, mm) : undefined), ...(clear ? { clear } : {}) }, ...(p.bar && p.turn ? { turn: printOf({ ...p.turn, bar: true }, mm, mat) } : {}), ...(plain ? { ways: barWays(p, mm) } : {}) };
    }),
  };
}
