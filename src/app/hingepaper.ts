/**
 * 623차: 문마다의 경첩과 쇼바를 그림 · 종이 · CSV로(화면은 hingeview.ts, 셈은 hingejob.ts).
 *
 * - 그림은 앞에서 본 문이다. 채운 네모는 찾은 경첩, 빈 네모는 더 달 자리, 십자는 무게중심이다. 옆의 수는 문의 아래 끝(위아래로 여는 문은 왼쪽 끝)에서 잰 것이다
 * - 이름과 재질은 파일의 글이라 그림에 넣지 않는다. 그림에는 수만 있다
 */
import { h } from './dom';
import { upright, type Swing } from './hingejob';
import { uiText } from './i18n';
import { num, table, text } from './partscsv';
import { MARGIN } from './printscale';

/** 문 하나의 앞모습. n: mm → 화면의 수 */
export function doorSvg(x: Swing, n: (mm: number) => string): string {
  const [w, tall] = x.size;
  const { side } = x;
  const f = Math.max(w, tall) / 20;
  const v = (q: number): string => q.toFixed(1);
  const flat = !side || upright(side);
  // 경첩은 몸통에 단 짝에 있다: 접는 문이면 그 짝의 끝에서 잰다
  const root = x.doors[0]!.leaf;
  const [x0, z0, z1] = x.doors.reduce(([a, b, c], { leaf: l }) => [Math.min(a, l.lo[0]), Math.min(b, l.lo[2]), Math.max(c, l.hi[2])], [Infinity, Infinity, -Infinity]) as [number, number, number];
  const from = flat ? root.lo[2] - z0 : root.lo[0] - x0;
  const at = (s: number): [number, number] => (flat ? [side === 'right' ? w - f : 0, tall - from - s - f / 2] : [from + s - f / 2, side === 'up' ? 0 : tall - f]);
  const box = (s: number, on: boolean): string => { const [px, py] = at(s); return `<rect x="${v(px)}" y="${v(py)}" width="${v(f)}" height="${v(f)}" fill="${on ? '#1d4ed8' : '#ffffff'}" stroke="${on ? '#1d4ed8' : '#c2410c'}" stroke-width="${v(f / 6)}"${on ? '' : ` stroke-dasharray="${v(f / 4)}"`}/>`; };
  const said = (s: number, on: boolean): string => { const [px, py] = at(s); const [tx, ty, anchor] = flat ? [side === 'right' ? w + f / 2 : 0 - f / 2, py + 0.85 * f, side === 'right' ? 'start' : 'end'] : [px + f / 2, side === 'up' ? 0 - f / 2 : tall + 1.4 * f, 'middle']; return `<text x="${v(tx)}" y="${v(ty)}" text-anchor="${anchor}" font-size="${v(f)}" fill="${on ? '#1d4ed8' : '#c2410c'}">${n(s)}</text>`; };
  const marks = side ? [...x.spots.map((s) => [s.at, true] as const), ...x.more.map((s) => [s, false] as const)] : [];
  const mid = x.mid && ((): string => { const [cx, cy] = [x.mid![0], tall - x.mid![1]]; return `<path d="M${v(cx - f)} ${v(cy)}H${v(cx + f)}M${v(cx)} ${v(cy - f)}V${v(cy + f)}" stroke="#15803d" stroke-width="${v(f / 6)}"/><circle cx="${v(cx)}" cy="${v(cy)}" r="${v(f / 2)}" fill="none" stroke="#15803d" stroke-width="${v(f / 8)}"/>`; })();
  const leaves = x.doors.map(({ leaf: l }) => `<rect x="${v(l.lo[0] - x0)}" y="${v(z1 - l.hi[2])}" width="${v(l.hi[0] - l.lo[0])}" height="${v(l.hi[2] - l.lo[2])}" fill="#f8fafc" stroke="#334155" stroke-width="${v(f / 8)}"/>`).join('');
  const pad = 4.5 * f;
  return `<svg viewBox="${v(-pad)} ${v(-2 * f)} ${v(w + 2 * pad)} ${v(tall + 4 * f)}" aria-hidden="true">${leaves}${marks.map(([s, on]) => box(s, on) + said(s, on)).join('')}${mid ?? ''}</svg>`;
}

/** 표의 한 줄: 화면의 단위로 바꾼 글 */
export interface HingeLine {
  name: string;
  where: string;
  count: number;
  side: string;
  size: string;
  kg: string;
  mid: string;
  have: string;
  need: string;
  /** 경첩의 자리들과 더 달 자리들 */
  at: string;
  more: string;
  pull: string;
  lift: string;
  stay: string;
  flags: readonly string[];
  svg: string;
}
export interface HingeSheet {
  title: string;
  lines: readonly HingeLine[];
  notes: readonly string[];
}
export const HEADS = ['문의 이름', '여는 쪽', '크기', '무게', '무게중심', '찾은 경첩', '표의 경첩', '경첩의 자리', '더 달 자리', '맨 위 경첩이 당겨지는 힘', '문 끝을 드는 힘', '쇼바', '살필 것'] as const;
const cells = (r: HingeLine): string[] => [r.side, r.size, r.kg, r.mid, r.have, r.need, r.at, r.more, r.pull, r.lift, r.stay, r.flags.join(' · ')];
export const hingeCsv = (x: HingeSheet, comma: boolean): string => table([HEADS[0], '든 곳', '개수', ...HEADS.slice(1)], x.lines.map((r) => [text(r.name), text(r.where), num(r.count, 0, comma), ...cells(r).map(text)]), comma);

/** 인쇄할 쪽: 문마다 그림 하나와 값들. 표는 칸이 많아 좁은 종이에 들지 않는다 */
export function hingePage(x: HingeSheet): HTMLElement {
  return h('section', { class: 'step-doc' },
    h('p', { class: 'draw-doc' }, `${x.title} · ${new Date().toLocaleDateString(document.documentElement.lang || undefined)}`),
    h('h1', {}, uiText('문의 경첩과 쇼바')),
    ...x.notes.map((s) => h('p', {}, s)),
    ...x.lines.map((r) => {
      const pic = h('div', { class: 'hinge-pic' });
      // 수와 좌표뿐이다(파일 글 없음)
      pic.innerHTML = r.svg;
      return h('section', { class: 'hinge-card' }, h('h2', {}, r.name, ...(r.count > 1 ? [` × ${r.count}`] : []), ...(r.where ? [h('small', {}, ` ${r.where}`)] : [])), h('div', { class: 'hinge-body' }, pic, h('dl', {}, ...cells(r).flatMap((v, k) => (v ? [h('dt', {}, uiText(HEADS[k + 1]!)), h('dd', {}, v)] : [])))));
    }));
}
export const hingeStyle = (w: number, tall: number): string => `@page{size:${w}mm ${tall}mm;margin:${MARGIN}mm}`;
