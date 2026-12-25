/** 판 부품을 하나씩 줄지어 놓는 자리와 글(순수) — 판 부품 DXF. 워커(plates.ts)와, 엣지를 고른 뒤의 DXF를 만드는 화면(app/edgeview.ts — 574차)이 함께 쓴다 */
import type { PlateRow } from '../app/protocol';
import { type DxfText, type P2, wide } from './dxf';

/** 그룹에 넣지 않은 것의 이름(화면 언어로 옮긴다) */
export const LOOSE = '모형에 바로 놓인 형상';
/** 579차: 각재의 둘째 줄(화면 언어로 옮긴다) */
export const BAR_LABEL = '{0}개 · 단면 {1}';
/** 부품 아래의 두 줄: 번호·이름과, 개수·두께(579차: 각재는 개수·단면). label: 「{0}개 · 두께 {1}」을, bar: 「{0}개 · 단면 {1}」을, loose: LOOSE를 화면 언어로 */
export function plateNames(rows: readonly Pick<PlateRow, 'names' | 'count' | 'size' | 'bar' | 'no'>[], unit: 'mm' | 'in', label: string, loose: string, bar = BAR_LABEL): string[][] {
  return rows.map((r, i) => {
    const n = (v: number): string => String(Number((v / (unit === 'in' ? 25.4 : 1)).toFixed(unit === 'in' ? 4 : 2)));
    const thick = r.bar ? `${n(r.size[1])} × ${n(r.size[2])}` : n(r.size[2]);
    return [`${r.no ?? i + 1}. ${r.names[0] === LOOSE ? loose : r.names[0]!}${r.names.length > 1 ? ` +${r.names.length - 1}` : ''}`, (r.bar ? bar : label).replace('{0}', () => String(r.count)).replace('{1}', () => `${thick} ${unit}`)];
  });
}
/** cells: 부품마다의 길이와 폭(파일 단위), fine: 좌표를 적는 눈금 → 부품마다의 왼쪽 아래 자리, 글, 두른 네모, 글자 높이. legend(574차): 맨 위에 적을 줄들 */
export function layPlates(cells: readonly P2[], names: readonly (readonly string[])[], unit: 'mm' | 'in', fine: number, legend: readonly string[] = []): { spots: P2[]; texts: DxfText[]; size: P2 } {
  // 글자 높이: 가운데 크기 부품 길이의 1/25(3~30 mm)
  const mid = cells.map((c) => c[0]).sort((a, b) => a - b)[cells.length >> 1] ?? 0;
  const least = unit === 'in' ? 0.125 : 3;
  const h = Math.min(10 * least, Math.max(least, mid / 25));
  const widest = (l: readonly string[], from: number): number => l.reduce((w, s) => Math.max(w, wide(s) * h), from);
  // 글 두 줄에 4 h, 줄이 더 있으면(575차 재단 크기) 그만큼 더
  const room = cells.map((c, i): P2 => [widest(names[i]!, c[0]), c[1] + 4 * h + 1.7 * h * Math.max(0, names[i]!.length - 2)]);
  const space = 2 * h;
  const row = Math.max(room.reduce((w, c) => Math.max(w, c[0]), 0), Math.sqrt(room.reduce((s, c) => s + (c[0] + space) * (c[1] + space), 0) * 1.5));
  // 위에서 아래로 놓는다: 첫 줄이 맨 위
  const at: P2[] = [];
  let [x, y, tall, right] = [0, 0, 0, 0];
  room.forEach((c, i) => {
    if (x && x + c[0] > row) [x, y, tall] = [0, y - tall - space, 0];
    at[i] = [x, y - cells[i]![1]];
    tall = Math.max(tall, c[1]);
    x += c[0] + space;
    right = Math.max(right, x - space);
  });
  const bottom = y - tall;
  const put = (v: number): number => Math.round(v * fine) / fine;
  const spots = at.map(([left, base]): P2 => [left, base - bottom]);
  const texts = spots.flatMap(([left, base], i) => names[i]!.map((text, k): DxfText => ({ at: [put(left), put(base - (1.6 + 1.7 * k) * h)], h: put(h), text })));
  legend.forEach((text, k) => texts.push({ at: [0, put(-bottom + (1 + 1.7 * (legend.length - 1 - k)) * h)], h: put(h), text }));
  const over = legend.length ? (1 + 1.7 * legend.length) * h : 0;
  return { spots, texts, size: [put(widest(legend, right)), put(-bottom + over)] };
}
