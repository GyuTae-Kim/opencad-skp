/**
 * 611차: 놓인 판 하나하나의 자세(순수 셈, DOM 없음) — 그 줄의 도면(shapes · DXF)이 모형의 어디에 어느 쪽으로 놓였는지. 나란한 문짝의 무늬를 이을 때(app/matchjob.ts) 판을 앞에서 본 대로 원판에 놓는 데 쓴다. platesjob.ts가 목록을 만든 뒤 부른다.
 *
 * - 같은 줄의 판은 돌리거나 뒤집어 포개지는 것이다: 오른쪽 문은 왼쪽 문을 반 바퀴 돌린 것이고, 재단할 때는 같은 번호지만 무늬를 이을 때는 다르다. 목록을 묶으며 이미 찾은 포개는 법(plates.ts Plate.over)을 거꾸로 풀어, 본의 좌표를 그 판의 좌표로, 그것을 놓인 자리로 옮긴다
 * - 거울로 놓았어도 같은 부품으로 센 판(뚫린 구멍뿐이고 앞뒤 재질이 같은 것)은 뒤집은 것으로 나온다. 앞면의 도면을 거기에 대면 구멍이 맞는다
 * - 늘려 놓은 것은 이미 놓인 크기로 읽혀 축의 길이는 늘 1이다
 * - 일의 양: 판의 수
 */
import type { PlateLay } from '../app/protocol';
import type { P2 } from './dxf';
import { reachOf } from './outline';
import type { PlateSheet } from './plates';

/** 줄마다(각재의 줄은 빈 목록), 놓인 판마다의 자세 */
export function laysOf({ reps, rings, pieces }: Pick<PlateSheet, 'reps' | 'rings' | 'pieces'>): PlateLay[][] {
  return reps.map((rep, row) => {
    if (rep.bar) return [];
    const [x0, y0] = reachOf(rings[row]!);
    return pieces[row]!.map((p): PlateLay => {
      const { flip, turn } = p.over ?? { flip: false, turn: 0 };
      const [c, s] = [Math.cos(turn), Math.sin(turn)];
      const { u, v, n, o, at } = p.pose;
      /** 본의 도면의 점(앞면에서 back만큼 뒤) → 놓인 자리 */
      const world = ([x, y]: P2, back: number): number[] => {
        const [dx, dy] = [x - rep.mid[0], y - rep.mid[1]];
        const [a, b] = [dx * c + dy * s, dy * c - dx * s];
        const T = p.size[2];
        const l = [(flip ? -a : a) + p.mid[0] - at[0], b + p.mid[1] - at[1], (flip ? back : T - back) - at[2]];
        return [0, 1, 2].map((k) => o[k]! + l[0]! * u[k]! + l[1]! * v[k]! + l[2]! * n[k]!);
      };
      const home = world([x0, y0], 0);
      const way = (to: number[]): number[] => { const d = to.map((q, k) => q - home[k]!); const long = Math.hypot(...d); return d.map((q) => q / long); };
      const long = rep.size[0];
      return [...home, ...way(world([x0 + long, y0], 0)), ...way(world([x0, y0 + long], 0)), ...way(world([x0, y0], long)).map((q) => -q)] as unknown as PlateLay;
    });
  });
}
