/**
 * 627차: 나눈 상판의 그림과 종이, CSV(화면은 topview.ts, 셈은 topjob.ts).
 *
 * - 그림은 위에서 본 모습이고 아래가 앞이다. 굵은 선이 앞 변, 붉은 선이 이음(동그라미의 수), 점선이 밑에서 받치는 선 판, 흰 데가 구멍, 가운데의 수가 토막의 번호다
 * - 이름과 재질은 파일의 글이라 그림에 넣지 않는다. 그림에는 수만 있다
 */
import type { P2 } from '../convert/dxf';
import { h } from './dom';
import { uiText } from './i18n';
import { table, text } from './partscsv';
import { MARGIN } from './printscale';
import type { Leg, Plan, Top } from './topjob';

const dot = (a: P2, b: P2): number => a[0] * b[0] + a[1] * b[1];
/** n: mm → 화면의 수. plan이 없으면 상판만 */
export function topSvg(top: Top, legs: readonly Leg[], plan: Plan | null, n: (mm: number) => string): string {
  const main = legs.reduce((m, l) => (l.long > m.long + 1e-6 ? l : m));
  const flat = (p: P2): P2 => [dot(p, main.d), dot(p, main.n)];
  const all = top.ring.map(flat);
  const [x0, x1, y0, y1] = all.reduce(([a, b, c, d], [x, y]) => [Math.min(a, x), Math.max(b, x), Math.min(c, y), Math.max(d, y)] as const, [Infinity, -Infinity, Infinity, -Infinity] as readonly [number, number, number, number]);
  const f = Math.max(x1 - x0, y1 - y0) / 34;
  const v = (q: number): string => q.toFixed(1);
  const at = (p: P2): string => { const [x, y] = flat(p); return `${v(x - x0)} ${v(y1 - y)}`; };
  const ring = (l: readonly P2[]): string => `${l.map((p, i) => `${i ? 'L' : 'M'}${at(p)}`).join('')}z`;
  const say = (p: P2, s: string, more = ''): string => { const [x, y] = flat(p); return `<text x="${v(x - x0)}" y="${v(y1 - y + 0.35 * f)}" text-anchor="middle"${more}>${s}</text>`; };
  /** 토막의 가운데: 구멍을 피해 가장 넓은 자리를 성긴 칸에서 고른다 */
  const middle = (l: readonly P2[], holes: readonly number[]): P2 => {
    const q = l.map(flat);
    const inside = (r: readonly P2[], [x, y]: P2): boolean => { let on = false; r.forEach((a, k) => { const b = r[(k + 1) % r.length]!; if (a[1] > y !== b[1] > y && x < a[0] + ((b[0] - a[0]) * (y - a[1])) / (b[1] - a[1])) on = !on; }); return on; };
    const [a, b, c, d] = q.reduce(([p, r, s, t], [x, y]) => [Math.min(p, x), Math.max(r, x), Math.min(s, y), Math.max(t, y)] as const, [Infinity, -Infinity, Infinity, -Infinity] as readonly [number, number, number, number]);
    const walls = [q, ...holes.map((k) => top.holes[k]!.map(flat))];
    let best: { p: P2; r: number } = { p: [(a + b) / 2, (c + d) / 2], r: -1 };
    for (let i = 1; i < 12; i++) for (let j = 1; j < 8; j++) {
      const p: P2 = [a + ((b - a) * i) / 12, c + ((d - c) * j) / 8];
      if (!inside(q, p) || walls.slice(1).some((w) => inside(w, p))) continue;
      const r = walls.reduce((m, w) => w.reduce((o, u, k) => { const t = w[(k + 1) % w.length]!; const s: P2 = [t[0] - u[0], t[1] - u[1]]; const z = dot(s, s); const g = z ? Math.min(1, Math.max(0, ((p[0] - u[0]) * s[0] + (p[1] - u[1]) * s[1]) / z)) : 0; return Math.min(o, Math.hypot(u[0] + g * s[0] - p[0], u[1] + g * s[1] - p[1])); }, m), Infinity);
      if (r > best.r + 1e-6) best = { p, r };
    }
    // flat의 거꾸로
    return [best.p[0] * main.d[0] + best.p[1] * main.n[0], best.p[0] * main.d[1] + best.p[1] * main.n[1]];
  };
  const pad = 2.2 * f;
  const seams = (plan?.seams ?? []).map(({ line: [a, b], why, seam }, i) => {
    const color = why.length ? '#b91c1c' : '#c2410c';
    const [p, q] = [flat(a), flat(b)];
    const len = Math.hypot(q[0] - p[0], q[1] - p[1]) || 1;
    // 동그라미는 앞 변의 바깥에, 잰 거리는 그 곁에
    const out: P2 = [p[0] - ((q[0] - p[0]) / len) * 1.1 * f, p[1] - ((q[1] - p[1]) / len) * 1.1 * f];
    const [cx, cy] = [v(out[0] - x0), v(y1 - out[1])];
    return `<path d="M${at(a)}L${at(b)}" stroke="${color}" stroke-width="${v(f / 5)}"${why.length ? ` stroke-dasharray="${v(f / 2)}"` : ''}/><circle cx="${cx}" cy="${cy}" r="${v(0.75 * f)}" fill="#ffffff" stroke="${color}" stroke-width="${v(f / 10)}"/><text x="${cx}" y="${v(y1 - out[1] + 0.35 * f)}" text-anchor="middle" fill="${color}">${i + 1}</text>${'leg' in seam ? `<text x="${v(out[0] - x0 - 0.95 * f)}" y="${v(y1 - out[1] + 0.35 * f)}" text-anchor="end">${n(seam.s)}</text>` : ''}`;
  });
  const fronts = legs.map(({ p, d, long }) => `M${at(p)}L${at([p[0] + d[0] * long, p[1] + d[1] * long])}`).join('');
  const pieces = (plan?.pieces ?? []).map((x, i) => say(middle(x.ring, x.holes), String(i + 1), ` font-size="${v(1.5 * f)}" font-weight="700"`));
  return `<svg viewBox="${v(-2 * pad)} ${v(-pad)} ${v(x1 - x0 + 3 * pad)} ${v(y1 - y0 + 2 * pad)}" font-size="${v(f)}" fill="#334155" aria-hidden="true"><path d="${ring(top.ring)}" fill="#e2e8f0" stroke="#334155" stroke-width="${v(f / 10)}"/><g fill="none" stroke="#64748b" stroke-width="${v(f / 12)}" stroke-dasharray="${v(f / 3)}">${top.posts.map((p) => `<path d="${ring(p)}"/>`).join('')}</g>${top.holes.map((p) => `<path d="${ring(p)}" fill="#ffffff" stroke="#334155" stroke-width="${v(f / 10)}"/>`).join('')}<path d="${fronts}" stroke="#0f172a" stroke-width="${v(f / 3)}"/>${seams.join('')}${pieces.join('')}</svg>`;
}

/** 상판 하나: 화면의 말로 바꾼 것 */
export interface TopSaid {
  name: string;
  size: string;
  svg: string;
  /** 이음마다의 자리와 잰 것, 토막마다의 크기와 무게, 원판마다 든 것 */
  seams: readonly (readonly [at: string, told: string, bad: string])[];
  pieces: readonly (readonly [size: string, kg: string, bad: string])[];
  sheets: readonly string[];
  notes: readonly string[];
}
export interface TopSheet {
  title: string;
  /** 넣은 한도와, 앱이 정한 처음 값 */
  given: readonly (readonly [name: string, value: string])[];
  notes: readonly string[];
  tops: readonly TopSaid[];
}
export const topCsv = (x: TopSheet, comma: boolean): string => table(['상판', '크기', '갈래', '번호', '자리나 크기', '잰 것', '살필 것'], [
  ...x.tops.flatMap((t) => [
    ...t.seams.map(([at, told, bad], i) => [text(t.name), text(t.size), '이음', String(i + 1), text(at), text(told), text(bad)]),
    ...t.pieces.map(([size, kg, bad], i) => [text(t.name), text(t.size), '토막', String(i + 1), text(size), text(kg), text(bad)]),
    ...t.sheets.map((s, i) => [text(t.name), text(t.size), '원판', String(i + 1), text(s), '', '']),
  ]),
  ...x.given.map(([k, v]) => ['', '', '넣은 값', '', text(k), text(v), '']),
], comma);
export function topPage(x: TopSheet): HTMLElement {
  const list = (head: string, l: readonly string[]): HTMLElement[] => (l.length ? [h('h3', {}, uiText(head)), h('ol', {}, ...l.map((s) => h('li', {}, s)))] : []);
  const said = (l: readonly string[]): string => l.filter(Boolean).join(' · ');
  return h('section', { class: 'step-doc' },
    h('p', { class: 'draw-doc' }, `${x.title} · ${new Date().toLocaleDateString(document.documentElement.lang || undefined)}`),
    h('h1', {}, uiText('나눈 상판')),
    ...x.notes.map((s) => h('p', {}, s)),
    ...x.tops.map((t) => {
      const pic = h('div', { class: 'hinge-pic top-pic' });
      // 수와 좌표뿐이다(파일 글 없음)
      pic.innerHTML = t.svg;
      return h('section', { class: 'hinge-card' }, h('h2', {}, t.name, h('small', {}, ` ${t.size}`)), pic, ...list('이음', t.seams.map(said)), ...list('토막', t.pieces.map(said)), ...list('원판', t.sheets), ...t.notes.map((s) => h('p', {}, s)));
    }),
    h('section', { class: 'hinge-card' }, h('h2', {}, uiText('넣은 값')), h('dl', {}, ...x.given.flatMap(([k, v]) => [h('dt', {}, k), h('dd', {}, v)]))));
}
export const topStyle = (w: number, tall: number): string => `@page{size:${w}mm ${tall}mm;margin:${MARGIN}mm}`;
