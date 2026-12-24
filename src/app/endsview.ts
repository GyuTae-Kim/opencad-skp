/**
 * 580차: 두 판 견주기에서 크기나 윤곽이 바뀐 부품의 구멍·홈을 적고 가리킨다(셈은 convert/ends.ts, 줄은 versusview.ts).
 *
 * - 가까운 끝에서의 거리가 달라진 것을 먼저: 「오른쪽 끝에서의 거리 37 → 87 mm: …」. 목록·CSV·인쇄와 3D 보기의 치수선이 같은 머리글(shiftHead)을 쓴다
 * - 그다음에 바뀐 변마다 지킨 것의 수. 달라진 것이 없으면 그것만 적어 무엇을 견줬는지 알게 한다
 * - 끝의 이름은 판은 DXF에서 본 쪽(왼쪽 끝 · 아래 끝 · 앞면), 각재는 가공을 적는 면(platetext.ts FACES)과 같다
 */
import type { ViewFrame } from 'opencad-viewer3d/camera';
import { estimateEm } from './annotations';
import { joinMixed, mix, type Mixed } from './filetext';
import { fmtCount } from './format';
import { mixText } from './i18n';
import { screenSegment, svgEl, type Overlay } from './overlay';
import { app, barWork, put } from './platetext';
import type { PlateBarWork, PlateWork, VersusEnds, VersusShift } from './protocol';

type Num = (mm: number) => string;
type Put = ReturnType<typeof put>;
/** 축(길이·폭·두께)마다 낮은 끝과 높은 끝 */
const FROM = [['왼쪽 끝에서의 거리', '오른쪽 끝에서의 거리'], ['아래 끝에서의 거리', '위 끝에서의 거리'], ['앞면에서의 거리', '뒷면에서의 거리']] as const;
const BAR_FROM = [FROM[0], ['아래쪽 면에서의 거리', '위쪽 면에서의 거리'], ['앞쪽 면에서의 거리', '뒤쪽 면에서의 거리']] as const;
const MID = ['길이의 가운데에서의 거리', '폭의 가운데에서의 거리', '두께의 가운데에서의 거리'] as const;
/** 지킨 것을 잰 끝 */
const HELD = [['왼쪽 끝에서 잰 것', '오른쪽 끝에서 잰 것'], ['아래 끝에서 잰 것', '위 끝에서 잰 것'], ['앞면에서 잰 것', '뒷면에서 잰 것']] as const;
const BAR_HELD = [HELD[0], ['아래쪽 면에서 잰 것', '위쪽 면에서 잰 것'], ['앞쪽 면에서 잰 것', '뒤쪽 면에서 잰 것']] as const;

/** 무엇이 얼마에서 얼마로 */
export function shiftHead({ axis, end, how, was, now }: Pick<VersusShift, 'axis' | 'end' | 'how' | 'was' | 'now'>, bar: boolean, n: Num, unit: string): Mixed {
  const what = how === 'deep' ? '깊이' : how === 'off' ? MID[axis] : how === 'gap' ? '한 쌍의 간격' : (bar ? BAR_FROM : FROM)[axis][end];
  return mix`${put(app(what))} ${n(was)} → ${n(now)} ${unit}`;
}
/** 거리(a)와 무엇(b) 뒤에 까닭: 맞은편 끝에서는 어떤가. 문장부호는 언어마다 다르므로 저마다 한 틀이다 */
const because = ({ how, was, now }: VersusShift, a: Put, b: Put): Mixed =>
  how === 'stop' ? (was < now ? mix`${a}: ${b}, 끝까지 이어지던 것이 멈춤` : mix`${a}: ${b}, 이제 끝까지 이어짐`)
  : how === 'far' ? mix`${a}: ${b}, 맞은편 끝에서의 거리는 그대로`
  : how === 'mid' ? mix`${a}: ${b}, 가운데에서의 거리는 그대로`
  : how === 'part' ? mix`${a}: ${b}, 비율대로 옮겨짐`
  : how === 'deep' ? mix`${a}: ${b}, 남은 두께는 그대로`
  : how === 'off' ? (was < now ? mix`${a}: ${b}, 정가운데에서 벗어남` : mix`${a}: ${b}, 정가운데로 옴`)
  : how === 'gap' ? mix`${a}: ${b}, 하나만 옮겼거나 둘을 다르게 옮김`
  : mix`${a}: ${b}, 맞은편 끝에서의 거리도 달라짐`;

/** 크기나 윤곽이 바뀐 부품의 구멍·홈. moved: 가까운 끝에서의 거리가 달라진 것, kept: 지킨 것 */
export function endTexts({ moved = [], kept = [], still = 0, bent }: VersusEnds, bar: boolean, name: (w: PlateWork) => Mixed, n: Num, unit: string): { moved: Mixed[]; kept: Mixed[] } {
  return {
    moved: moved.map((x): Mixed => {
      const what = bar ? barWork(x.spec as PlateBarWork, x.n, n, unit) : mix`구멍·홈 ${fmtCount(x.n)}개(${put(name(x.spec as PlateWork))})`;
      const row = x.gap === undefined ? what : mix`${put(what)}, ${fmtCount(x.row!)}개씩 간격 ${n(x.gap)} ${unit}`;
      return because(x, put(shiftHead(x, bar, n, unit)), put(row));
    }),
    kept: [
      ...kept.map(({ axis, low, high, mid, part, both }): Mixed => {
        const from = (bar ? BAR_HELD : HELD)[axis];
        const l = put(joinMixed(([[from[0], low], [from[1], high], ['가운데에서 잰 것', mid], ['비율대로 놓인 것', part], ['두 끝에 맞춰 늘어나거나 다시 나눈 것', both]] as const).flatMap(([s, k]): Mixed[] => (k ? [[put(mix`${put(app(s))}(${fmtCount(k)}개)`)]] : [])), ', '));
        return axis === 0 ? mix`길이가 바뀌어도 자리를 지킨 것: ${l}` : axis === 1 ? mix`폭이 바뀌어도 자리를 지킨 것: ${l}` : mix`두께가 바뀌어도 자리를 지킨 것: ${l}`;
      }),
      ...(still && !kept.length && !moved.length ? [[`구멍·홈 ${fmtCount(still)}개는 자리와 크기가 그대로`]] : []),
      ...(bent ? [['비스듬하거나 휜 윤곽은 견주지 않음(DXF에서 확인)']] : []),
    ],
  };
}

const KEY = 'versus-shifts';
/** 이름을 붙이는 수(더 많으면 앞의 것에만 — 선은 모두 긋고, 말은 모두 목록에 있다) */
const LABELS = 12;
/** 이름의 글자 크기(px): 본문의 것을 물려받는다(styles.css의 body) */
const FONT_PX = 13;
/** 3D 보기의 치수선: 잰 끝에서 그 구멍·홈까지, 목록과 같은 머리글로. 같은 말은 한 번만 적는다 */
export class ShiftMarks {
  private g: SVGGElement | null = null;

  constructor(private readonly overlay: () => Overlay | null) {}

  draw(moved: readonly VersusShift[], bar: boolean, n: Num, unit: string): void {
    this.clear();
    const o = this.overlay();
    if (!o || !moved.length) return;
    const g = (this.g = svgEl('g', { class: 'ver-marks' }));
    const by = new Map<string, number[]>();
    for (const x of moved) {
      const said = mixText(shiftHead(x, bar, n, unit));
      const l = by.get(said);
      if (l) for (const v of x.seg) l.push(v);
      else by.set(said, [...x.seg]);
    }
    const [back, front] = [0, 1].map((k) => svgEl('path', { fill: 'none', stroke: k ? 'currentColor' : '#ffffff', 'stroke-width': k ? 2 : 4.5, 'stroke-linecap': 'round' }));
    g.append(back!, front!);
    const marks = [...by].map(([said, seg], i) => {
      if (i >= LABELS) return { seg };
      const name = svgEl('text', { fill: 'currentColor', stroke: '#ffffff', 'stroke-width': 4, 'stroke-linejoin': 'round', 'paint-order': 'stroke', 'text-anchor': 'middle' });
      name.textContent = said;
      g.append(name);
      // 한글과 한자는 로마자의 두 배쯤 넓다
      return { seg, name, half: (FONT_PX / 2) * estimateEm(said)[0] + 6 };
    });
    o.svg.append(g);
    o.set(KEY, (view: ViewFrame) => {
      const d: string[] = [];
      /** 앞에 놓은 글의 자리: 겹치면 아래로 민다 */
      const taken: [x: number, y: number, half: number][] = [];
      const at = (a: number, b: number): string => `${a.toFixed(1)} ${b.toFixed(1)}`;
      for (const { seg, name, half = 0 } of marks) {
        /** 글은 보기에 든 첫 선에 붙인다 */
        let first: [number, number, number, number] | null = null;
        for (let i = 0; i < seg.length; i += 6) {
          const s = screenSegment(view, seg.slice(i, i + 3), seg.slice(i + 3, i + 6));
          if (!s) continue;
          first ??= s;
          const [x, y, u, v] = s;
          const l = Math.hypot(u - x, v - y);
          // 두 끝에 짧은 금을 그은 치수선. 거리가 0이 된 것(끝까지 이어짐, 정가운데로 옴)은 그 자리의 동그라미로
          if (l < 1) d.push(`M${at(x - 6, y)}a6 6 0 1 0 12 0a6 6 0 1 0 -12 0`);
          else {
            const [dx, dy] = [(5 * (v - y)) / l, (5 * (x - u)) / l];
            d.push(`M${at(x - dx, y - dy)}L${at(x + dx, y + dy)}M${at(x, y)}L${at(u, v)}M${at(u - dx, v - dy)}L${at(u + dx, v + dy)}`);
          }
        }
        if (!name) continue;
        name.setAttribute('visibility', first ? 'visible' : 'hidden');
        if (!first) continue;
        const [x, y, u, v] = first;
        // 전화 화면에서도 글이 보기 밖으로 나가지 않게
        const mid = (x + u) / 2;
        const c = 2 * half < view.width && mid > 0 && mid < view.width ? Math.min(view.width - half, Math.max(half, mid)) : mid;
        // 비스듬한 선이면 글의 폭만큼에서 선이 오르는 높이를 더해 띄운다
        let t = (y + v) / 2 - 9 - (Math.abs(v - y) / 2) * Math.min(1, (2 * half) / Math.abs(u - x));
        while (taken.some(([a, b, w]) => Math.abs(a - c) < w + half && Math.abs(b - t) < 17)) t += 17;
        taken.push([c, t, half]);
        name.setAttribute('x', c.toFixed(1));
        name.setAttribute('y', t.toFixed(1));
      }
      for (const p of [back!, front!]) p.setAttribute('d', d.join(''));
    });
  }
  clear(): void {
    if (!this.g) return;
    this.g.remove();
    this.overlay()?.set(KEY, null);
    this.g = null;
  }
}
