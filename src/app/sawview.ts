/**
 * 612차: 원판을 켜는 차례(convert/sequence.ts)의 글과 그림 — 「원판에 앉히기」의 목록과 인쇄(nestview.ts), 작업장 화면의 한 걸음(shopview.ts)이 함께 쓴다. 전에는 배치도에 부품의 자리와 점선뿐이라, 톱 앞에서 어느 것부터 몇 mm로 켤지를 사람이 다시 셈했다.
 *
 * - 크기는 톱으로 켜는 크기(엣지의 두께를 넣었으면 재단 크기)뿐이다. 마감 크기를 함께 적으면 잘못 본다
 * - 변은 배치도에서 본 이름으로 부른다: 조각을 돌려 놓아도 어느 변인지 배치도로 알 수 있다. 원판은 뒤집지 않는다
 * - 조각은 그것을 낸 걸음의 번호로 부른다. 새 이름을 붙이면 무늬의 묶음(A, B)이나 부품 번호와 헷갈린다
 * - 그림은 켤 조각만 크게 그리고, 원판의 어디인지를 옆에 작게 보인다. 조기대와 톱날은 색이 아니라 굵기와 빗금으로 가른다
 */
import type { SawLine } from '../convert/nestdxf';
import type { Room, SawBoard, SawOut, SawPlan, SawStep } from '../convert/sequence';
import { SLIM } from '../convert/sequence';
import { fileText as F, joinMixed, mix, type Mixed } from './filetext';
import { fmtCount } from './format';
import { mixText } from './i18n';

/** 원판 한 장의 차례와 그것을 부르는 법 */
export interface SawTold {
  board: SawBoard;
  plan: SawPlan;
  /** 적히는 가장 작은 자리(mm)와, 그 자리까지 적은 길이, 단위 */
  step: number;
  len(mm: number): string;
  unit: string;
  /** 네모마다의 이름(부품이면 번호와 이름, 놓인 법까지)과 그림에 적을 번호 */
  name(i: number): Mixed;
  no(i: number): string;
  /** 조기대의 가장 먼 자리와 톱의 가장 긴 켜기의 글(없으면 빈 글) */
  far: string;
  long: string;
}
/** 걸음 하나의 글 */
export interface SawSaid {
  /** 조기대의 치수만(곧은 자로 켜면 빈 글)과, 「조기대 400 mm」 */
  bare: string;
  fence: Mixed;
  moved: boolean;
  /** 어느 쪽으로 얼마나 · 어느 조각을 · 어느 변을 대고 */
  cut: Mixed;
  piece: Mixed;
  hold: Mixed;
  /** 조기대 쪽에 나오는 것과 반대쪽에 남는 것 */
  kept: Mixed;
  left: Mixed | null;
  notes: Mixed[];
}

/** 재는 쪽(0: 가로, 1: 세로)마다 대는 변과 걷는 가장자리 */
const HOLD = [
  '왼쪽 변을 조기대에 댐',
  '아래쪽 변을 조기대에 댐',
] as const;
const LEAD = [
  '오른쪽 변을 조기대에 대고 왼쪽 가장자리를 걷음',
  '위쪽 변을 조기대에 대고 아래쪽 가장자리를 걷음',
] as const;
const RULER = [
  '왼쪽 가장자리를 걷음',
  '아래쪽 가장자리를 걷음',
] as const;
const areaText = (t: SawTold, r: Room): string => `${t.len(r[2] - r[0])} × ${t.len(r[3] - r[1])} ${t.unit}`;
/** 조기대의 치수: 적히는 자릿수까지 맺은 것. 옮기는지를 이것으로 본다 */
export const fenceText = (t: SawTold, s: Pick<SawStep, 'fence'>): string => t.len(Math.round(s.fence / t.step) * t.step);

function outText(t: SawTold, o: SawOut): Mixed {
  const size = areaText(t, o.room);
  if (!o.ids.length) return [`버리는 것 ${size}`];
  if (!o.done) return [`더 켤 조각 ${size}`];
  const [i] = o.ids as [number];
  const { what, dx, dy } = t.board.boxes[i]!;
  if (what !== 'rest') return t.name(i);
  // 여유를 걷지 않은 토막은 목록의 크기보다 크다
  const more = o.room[2] - o.room[0] > dx + 0.05 || o.room[3] - o.room[1] > dy + 0.05;
  return more ? [`자르고 남는 토막 ${size}(가장자리 여유가 붙은 채)`] : [`자르고 남는 토막 ${size}`];
}
/** 638차: 곧은 자로 걷는 켜기에서 얼마를 걷고, 얼마를 더 걷어도 뒤의 부품이 모자라지 않는지. 「조금 달라도 된다」고만 하면 딱 맞게 놓인 조각에서 마지막 부품이 좁아진다 */
function rulerText(t: SawTold, s: SawStep): string {
  const { axis } = s;
  const out = s.room[axis + 2]! - s.room[axis]! - (s.kept.room[axis + 2]! - s.kept.room[axis]!);
  const end = s.kept.ids.reduce((m, i) => { const b = t.board.boxes[i]!; return b.what === 'rest' ? m : Math.max(m, axis ? b.y + b.dy : b.x + b.dx); }, -Infinity);
  const more = Math.floor((s.room[axis + 2]! - end) / t.step + 1e-6) * t.step;
  if (more === Infinity) return `조기대가 ${t.far}까지라 닿지 않습니다. 걷어 내는 켜기라 크기가 조금 달라도 됩니다.`;
  if (more < 0.5) return `조기대가 ${t.far}까지라 닿지 않습니다. 이 가장자리에서 꼭 ${t.len(out)} ${t.unit}만 걷으세요. 더 걷으면 뒤의 부품이 모자랍니다.`;
  return `조기대가 ${t.far}까지라 닿지 않습니다. 이 가장자리에서 걷을 폭은 ${t.len(out)} ${t.unit}입니다. ${t.len(more)} ${t.unit}까지는 더 걷어도 되지만, 그보다 더 걷으면 뒤의 부품이 모자랍니다.`;
}
export function sawSaid(t: SawTold, k: number): SawSaid {
  const s = t.plan.steps[k]!;
  const ruler = s.lead && s.far;
  const bare = ruler ? '' : fenceText(t, s);
  const idle = !s.kept.ids.length && !s.left?.ids.length;
  return {
    bare,
    fence: ruler ? ['조기대 없이 곧은 자로'] : [`조기대 ${fenceText(t, s)} ${t.unit}`],
    moved: s.moved,
    cut: joinMixed([[s.axis ? '길이로 켬(결 따라)' : '폭으로 켬(결을 가로질러)'], [`켤 길이 ${t.len(s.long)} ${t.unit}`]]),
    piece: s.from < 0 ? [`온 원판 ${areaText(t, s.room)}`] : [s.side === 'kept' ? `${fmtCount(s.from + 1)}번에서 조기대 쪽에 나온 조각 ${areaText(t, s.room)}` : `${fmtCount(s.from + 1)}번에서 반대쪽에 남은 조각 ${areaText(t, s.room)}`],
    hold: [(ruler ? RULER : s.lead ? LEAD : HOLD)[s.axis]],
    kept: outText(t, s.kept),
    left: s.left && outText(t, s.left),
    notes: [
      ...(s.over ? [[`톱의 가장 긴 켜기(${t.long})보다 길어 이 톱으로는 켤 수 없습니다.`]] : []),
      ...(ruler ? [[rulerText(t, s)]] : s.far ? [[`조기대가 ${t.far}까지라 이 크기에 맞출 수 없습니다. 자로 재어 금을 긋고 곧은 자를 대고 켜세요.`]] : []),
      ...(idle ? [['지금은 부품이 없는 자리라 켜지 않아도 됩니다.']] : s.slim && !ruler ? [[`조기대와 톱날 사이가 ${t.len(SLIM)} ${t.unit}보다 좁습니다. 밀대로 미세요.`]] : []),
    ],
  };
}
/** 걸음과 조기대를 옮기는 수. 하나씩 끝까지 켤 때보다 얼마나 적은지도 */
export function sawSum({ steps, moves, plain, cant }: Pick<SawPlan, 'moves' | 'plain' | 'cant'> & { steps: { readonly length: number } }): Mixed {
  return joinMixed([
    [`걸음 ${fmtCount(steps.length)}번`],
    [`조기대를 옮기는 수 ${fmtCount(moves)}번`],
    ...(plain > moves ? [[`조각을 하나씩 끝까지 켤 때(${fmtCount(plain)}번)보다 ${fmtCount(plain - moves)}번 적음`]] : []),
    ...(cant ? [[`이 톱으로 못 하는 켜기 ${fmtCount(cant)}번`]] : []),
  ]);
}
/** 끝까지 자를 수 없는 배치 */
export const stuckText = (t: SawTold): Mixed => mix`끝에서 끝까지 잘라 나눌 수 없게 놓여 켜는 차례를 짓지 않았습니다. 서로 물린 것: ${F(t.plan.stuck!.map((i) => mixText(t.name(i))).join(', '))}`;

const n = (v: number): string => String(+v.toFixed(2));
/** 배치도에 겹칠 켜는 줄(끝까지 가는 두 끝)과, 그 가운데에 적을 차례 번호 */
export const sawCuts = ({ steps }: SawPlan): [number, number, number, number][] => steps.map(({ axis, at, room: r }) => (axis ? [r[0], at, r[2], at] : [at, r[1], at, r[3]]));
/** 614차: DXF에 둘 켜는 줄: 톱날의 가운데 */
export const sawLines = ({ steps }: SawPlan, kerf: number): SawLine[] => steps.map(({ axis, at, room: r }) => {
  const v = at + kerf / 2;
  const [a, b] = axis ? [[r[0], v], [r[2], v]] as const : [[v, r[1]], [v, r[3]]] as const;
  return { a: [...a], b: [...b], no: [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2] };
});
export function sawNumbers({ steps }: SawPlan, length: number, width: number): string {
  const most = Math.max(length, width) / 42;
  return steps.map(({ axis, at, room: r }, k) => {
    const [x, y] = axis ? [(r[0] + r[2]) / 2, at] : [at, (r[1] + r[3]) / 2];
    const size = Math.min(most, 0.5 * Math.max(r[2] - r[0], r[3] - r[1]));
    const [cx, cy] = [Math.min(length - size, Math.max(size, x)), Math.min(width - 0.7 * size, Math.max(0.7 * size, y))];
    return `<text class="saw-no" x="${n(cx)}" y="${n(width - cy + 0.36 * size)}" font-size="${n(size)}">${k + 1}</text>`;
  }).join('');
}

/** 걸음의 그림: 켤 조각을 크게(조기대 · 톱날 · 나오는 것)와, 원판의 어디인지 */
export function sawPic(t: SawTold, k: number): string {
  const { board: b, plan } = t;
  const s = plan.steps[k]!;
  const r = s.room;
  const [w, tall] = [r[2] - r[0], r[3] - r[1]];
  const big = Math.max(w, tall);
  const [m, size] = [0.11 * big, big / 19];
  // 그림의 세로는 아래로 간다
  const y = (v: number): number => r[3] - v;
  const rect = (cls: string, [x0, y0, x1, y1]: Room): string => `<rect class="${cls}" x="${n(x0 - r[0])}" y="${n(y(y1))}" width="${n(x1 - x0)}" height="${n(y1 - y0)}"/>`;
  const inside = b.boxes.flatMap((x, i) => { const [cx, cy] = [x.x + x.dx / 2, x.y + x.dy / 2]; return cx > r[0] && cx < r[2] && cy > r[1] && cy < r[3] ? [{ ...x, i }] : []; });
  const boxes = inside.map((x) => {
    const no = x.what === 'rest' ? '' : t.no(x.i);
    const tall_ = Math.min(size, 0.7 * x.dy, (1.4 * x.dx) / Math.max(1, no.length));
    return `${rect(x.what === 'part' ? 'nest-part' : 'nest-rest', [x.x, x.y, x.x + x.dx, x.y + x.dy])}${no && tall_ > 0.3 * size ? `<text${x.what === 'gone' ? ' class="nest-gone"' : ''} x="${n(x.x + x.dx / 2 - r[0])}" y="${n(y(x.y + x.dy / 2) + 0.36 * tall_)}" font-size="${n(tall_)}">${no}</text>` : ''}`;
  }).join('');
  const { axis } = s;
  const blade: Room = axis ? [r[0], Math.max(r[1], s.at), r[2], Math.min(r[3], s.at + b.kerf)] : [Math.max(r[0], s.at), r[1], Math.min(r[2], s.at + b.kerf), r[3]];
  // 톱날은 가는 원판에서도 보이게 줄로도 긋는다
  const mid = (blade[axis] + blade[axis + 2]!) / 2;
  const line = axis ? `M${n(-0.4 * m)} ${n(y(mid))}h${n(w + 0.8 * m)}` : `M${n(mid - r[0])} ${n(-0.4 * m)}v${n(tall + 0.8 * m)}`;
  const thick = 0.32 * m;
  const ruler = s.lead && s.far;
  const [fx, fy, fw, fh] = axis ? [0, s.low ? tall : -thick, w, thick] : [s.low ? -thick : w, 0, thick, tall];
  const set = fenceText(t, s);
  const word = ruler ? '' : mixText([`조기대 ${set} ${t.unit}`]);
  const [tx, ty] = axis ? [w / 2, s.low ? tall + thick + 1.15 * size : -thick - 0.4 * size] : [s.low ? -thick - 0.5 * size : w + thick + 1.2 * size, tall / 2];
  const kept = rect('saw-kept', s.kept.room);
  // 톱날이 조각 밖으로 나온 만큼과, 조기대 쪽에만 조기대와 그 글의 자리
  const [ends, back, front] = [0.5 * m, 0.15 * m, ruler ? 0.15 * m : thick + 1.8 * size];
  const [near, away] = s.low ? [front, back] : [back, front];
  // 좁고 긴 조각에서도 조기대의 글이 그림 밖으로 잘리지 않게
  const em = [...word].reduce((sum, c) => sum + (c.codePointAt(0)! >= 0x1100 ? 1 : 0.64), 0);
  const text = Math.min(size, (0.95 * ((axis ? w : tall) + 2 * ends)) / Math.max(1, em));
  const view = (axis ? [-ends, -away, w + 2 * ends, tall + near + away] : [-near, -ends, w + near + away, tall + 2 * ends]).map(n).join(' ');
  // 좌표와 부품 번호, 앱이 적은 글뿐이다(파일 글 없음)
  const main = `<svg class="saw-main" viewBox="${view}" aria-hidden="true"><rect class="nest-board" width="${n(w)}" height="${n(tall)}"/>${kept}${boxes}<path class="saw-blade" d="${line}"/>${ruler ? '' : `<rect class="saw-fence" x="${n(fx)}" y="${n(fy)}" width="${n(fw)}" height="${n(fh)}"/><text class="saw-word" x="${n(tx)}" y="${n(ty)}" font-size="${n(text)}"${axis ? '' : ` transform="rotate(-90 ${n(tx)} ${n(ty)})"`}>${word}</text>`}</svg>`;
  const [L, W] = b.size;
  const map = `<svg class="saw-map" viewBox="0 0 ${n(L)} ${n(W)}" aria-hidden="true"><rect class="nest-board" width="${n(L)}" height="${n(W)}"/><rect class="saw-here" x="${n(r[0])}" y="${n(W - r[3])}" width="${n(w)}" height="${n(tall)}"/></svg>`;
  return main + (s.from < 0 ? '' : map);
}
/** 걸음의 이름: 「7번 걸음 / 17」 */
export const sawTitle = (k: number, all: number): string => mixText([`${fmtCount(k + 1)}번 걸음 / ${fmtCount(all)}`]);
