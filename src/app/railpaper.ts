/**
 * 625차: 서랍마다의 상자와 레일을 그림 · 종이 · CSV로(화면은 railview.ts, 셈은 railjob.ts).
 *
 * - 그림은 위에서 본 서랍이다. 아래가 앞이고, 양옆의 굵은 선이 장의 몸통, 위의 굵은 선이 뒤판, 네모가 서랍의 상자, 옆의 막대가 레일이다. 붉은 막대는 들어가지 않는 레일이다. 수는 양쪽의 틈과 상자의 폭 × 깊이, 상자의 뒤에 남는 거리(↑), 레일의 길이(↕, 막대의 색)다
 * - 이름과 재질은 파일의 글이라 그림에 넣지 않는다. 그림에는 수만 있다
 */
import { h } from './dom';
import type { Pulled } from './railjob';
import { uiText } from './i18n';
import { num, table, text } from './partscsv';
import { MARGIN } from './printscale';

/** 서랍 하나를 위에서 본 그림. 속 폭이나 깊이를 재지 못했으면 상자만. n: mm → 화면의 수 */
export function drawerSvg(x: Pulled, n: (mm: number) => string): string {
  const [w, deep] = x.box;
  const l = x.gaps ? x.gaps[0] : 0;
  const r = x.gaps ? x.gaps[1] : 0;
  const open = x.open ?? w;
  // 상자의 앞 끝을 0으로 놓고 뒤가 위로 가게
  const back = x.behind ?? 0;
  const tall = Math.max(deep + back, x.rail?.long ?? 0, x.drawn ?? 0);
  const f = Math.max(open, tall) / 22;
  const v = (q: number): string => q.toFixed(1);
  const y = (q: number): string => v(tall - q);
  const wall = (a: number, b: number, c: number, d: number): string => `<path d="M${v(a)} ${y(b)}L${v(c)} ${y(d)}" stroke="#334155" stroke-width="${v(f / 3)}"/>`;
  const long = x.drawn ?? x.rail?.long ?? 0;
  const bad = x.flags.includes('back') || x.flags.includes('wide');
  const bar = (a: number, b: number): string => (long && b - a > 1 ? `<rect x="${v(a + 0.15 * (b - a))}" y="${y(long)}" width="${v(0.7 * (b - a))}" height="${v(long)}" fill="${bad ? '#fecaca' : '#bfdbfe'}" stroke="${bad ? '#b91c1c' : '#1d4ed8'}" stroke-width="${v(f / 12)}"${x.drawn === null ? ` stroke-dasharray="${v(f / 3)}"` : ''}/>` : '');
  const say = (at: number, up: number, s: string, anchor = 'middle'): string => `<text x="${v(at)}" y="${v(tall - up + 0.35 * f)}" text-anchor="${anchor}">${s}</text>`;
  const pad = 3 * f;
  return `<svg viewBox="${v(-pad)} ${v(-1.5 * f)} ${v(open + 2 * pad)} ${v(tall + 3 * f)}" font-size="${v(f)}" fill="#334155" aria-hidden="true">${x.gaps ? wall(0, 0, 0, tall) + wall(open, 0, open, tall) : ''}${x.behind === null ? '' : wall(0, deep + back, open, deep + back)}<rect x="${v(l)}" y="${y(deep)}" width="${v(w)}" height="${v(deep)}" fill="#f8fafc" stroke="#334155" stroke-width="${v(f / 8)}"/>${x.gaps ? bar(0, l) + bar(open - r, open) : ''}${say(l + w / 2, deep / 2, `${n(w)} × ${n(deep)}`)}${x.gaps ? say(-0.4 * f, deep / 2, n(l), 'end') + say(open + 0.4 * f, deep / 2, n(r), 'start') : ''}${x.behind !== null && back > 0.05 ? say(l + w / 2, deep - 0.9 * f, `↑ ${n(back)}`) : ''}${long ? `<g fill="${bad ? '#b91c1c' : '#1d4ed8'}">${say(open - r - 0.5 * f, 0.18 * deep, `↕ ${n(long)}`, 'end')}</g>` : ''}</svg>`;
}

/** 표의 한 줄: 화면의 단위로 바꾼 글 */
export interface RailLine {
  name: string;
  where: string;
  count: number;
  box: string;
  room: string;
  self: string;
  goods: string;
  open: string;
  gaps: string;
  depth: string;
  drawn: string;
  best: string;
  width: string;
  force: string;
  press: string;
  sag: string;
  flags: readonly string[];
  svg: string;
}
export interface RailSheet {
  title: string;
  lines: readonly RailLine[];
  /** 살 레일 */
  buy: readonly string[];
  notes: readonly string[];
}
export const HEADS = ['서랍의 이름', '상자의 바깥', '상자의 안', '서랍의 무게', '실은 물건', '장의 속 폭', '왼쪽과 오른쪽 틈', '레일이 들어갈 깊이', '그린 레일', '맞는 레일', '맞는 상자의 폭', '레일 하나가 지는 힘', '다 뺐을 때 레일의 앞 끝을 누르는 힘', '바닥판의 처짐', '살필 것'] as const;
const cells = (r: RailLine): string[] => [r.box, r.room, r.self, r.goods, r.open, r.gaps, r.depth, r.drawn, r.best, r.width, r.force, r.press, r.sag, r.flags.join(' · ')];
export const railCsv = (x: RailSheet, comma: boolean): string => table([HEADS[0], '든 곳', '개수', ...HEADS.slice(1)], [...x.lines.map((r) => [text(r.name), text(r.where), num(r.count, 0, comma), ...cells(r).map(text)]), ...x.buy.map((s) => [text(uiText('살 레일')), text(s), '', ...HEADS.slice(1).map(() => '')])], comma);

/** 인쇄할 쪽: 서랍마다 그림 하나와 값들. 표는 칸이 많아 좁은 종이에 들지 않는다 */
export function railPage(x: RailSheet): HTMLElement {
  return h('section', { class: 'step-doc' },
    h('p', { class: 'draw-doc' }, `${x.title} · ${new Date().toLocaleDateString(document.documentElement.lang || undefined)}`),
    h('h1', {}, uiText('서랍과 레일')),
    ...x.notes.map((s) => h('p', {}, s)),
    ...(x.buy.length ? [h('section', { class: 'hinge-card' }, h('h2', {}, uiText('살 레일')), h('ul', {}, ...x.buy.map((s) => h('li', {}, s))))] : []),
    ...x.lines.map((r) => {
      const pic = h('div', { class: 'hinge-pic' });
      // 수와 좌표뿐이다(파일 글 없음)
      pic.innerHTML = r.svg;
      return h('section', { class: 'hinge-card' }, h('h2', {}, r.name, ...(r.count > 1 ? [` × ${r.count}`] : []), ...(r.where ? [h('small', {}, ` ${r.where}`)] : [])), h('div', { class: 'hinge-body' }, pic, h('dl', {}, ...cells(r).flatMap((v, k) => (v ? [h('dt', {}, uiText(HEADS[k + 1]!)), h('dd', {}, v)] : [])))));
    }));
}
export const railStyle = (w: number, tall: number): string => `@page{size:${w}mm ${tall}mm;margin:${MARGIN}mm}`;
