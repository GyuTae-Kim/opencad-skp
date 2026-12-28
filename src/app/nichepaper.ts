/**
 * 630차: 칸에 놓은 가전을 그림 · 종이 · CSV로(화면은 nicheview.ts, 셈은 nichejob.ts).
 *
 * - 그림은 셋이다: 앞에서, 오른쪽 옆에서(왼쪽이 앞), 위에서(아래가 앞) 본 것. 가는 선은 몸의 가운데를 자른 단면의 판, 점선은 비어 있는 자리, 푸른 네모는 몸, 짙은 네모는 닫은 문, 그 앞의 점선은 다 연 문이다. 수는 몸에서 막는 것까지의 틈이다
 * - 이름은 파일의 글이라 그림에 넣지 않는다. 그림에는 수만 있다
 * - 일의 양: 칸 둘레의 삼각형 × 단면 셋
 */
import type { Motion } from '../convert/clash';
import type { V3 } from '../convert/remesh';
import type { Obstacle } from '../convert/roomy';
import { h } from './dom';
import { uiText } from './i18n';
import { doorAt, type Placed } from './nichejob';
import { table, text } from './partscsv';
import { MARGIN } from './printscale';

type Seg = readonly [a: number, b: number, c: number, d: number];
/** c = at에서 자른 단면의 선분들(나머지 두 축의 자리) */
export function sectionOf(all: readonly Obstacle[], c: 0 | 1 | 2, at: number, lo: ArrayLike<number>, hi: ArrayLike<number>): Seg[] {
  const [u, v] = c === 0 ? [1, 2] : c === 1 ? [0, 2] : [0, 1];
  const out: Seg[] = [];
  for (const { seen: { q, lo: a, hi: b } } of all) {
    if (a[c] > at || b[c] < at || a[u] > hi[u]! || b[u] < lo[u]! || a[v] > hi[v]! || b[v] < lo[v]!) continue;
    for (let k = 0; k < q.length; k += 9) {
      const p: number[] = [];
      for (let e = 0; e < 3; e++) {
        const [i, j] = [k + 3 * e, k + 3 * ((e + 1) % 3)];
        const [s, t] = [q[i + c]! - at, q[j + c]! - at];
        if (s > 0 === t > 0) continue;
        const r = s / (s - t);
        p.push(q[i + u]! + r * (q[j + u]! - q[i + u]!), q[i + v]! + r * (q[j + v]! - q[i + v]!));
      }
      if (p.length === 4 && Math.max(p[0]!, p[2]!) > lo[u]! && Math.min(p[0]!, p[2]!) < hi[u]! && Math.max(p[1]!, p[3]!) > lo[v]! && Math.min(p[1]!, p[3]!) < hi[v]!) out.push([p[0]!, p[1]!, p[2]!, p[3]!]);
    }
  }
  return out;
}
/** 다 연 문의 네 귀(위나 옆에서 본 것. 가로는 문의 폭 쪽, 세로는 앞뒤) */
export function openQuad(door: { lo: V3; hi: V3 }, side: 'left' | 'right' | 'down', half: boolean, out: number, deg: number): [number, number][] {
  const a = side === 'down' ? 2 : 0;
  const mid = (door.lo[a] + door.hi[a]) / 2;
  const [from, to] = [side === 'right' && half ? mid : door.lo[a], side === 'left' && half ? mid : door.hi[a]];
  const s = side === 'right' ? -1 : 1;
  const u0 = s > 0 ? from : to;
  const thick = door.hi[1] - door.lo[1];
  const m = { side, axis: a === 0 ? 2 : 0, a, s, u0, v0: door.hi[1], thick, pin: null } as Motion;
  const go = doorAt(m, side === 'down' ? 0 : out, deg);
  return ([[0, 0], [to - from, 0], [to - from, 0 - thick], [0, 0 - thick]] as const).map(([u, v]) => { const [p, q] = go(u, v); return [u0 + s * p, door.hi[1] + q]; });
}
/** 세 그림. n: mm → 화면의 수, names: 그림마다의 이름(이미 옮긴 글) */
export function placeSvgs(x: Placed, all: readonly Obstacle[], n: (mm: number) => string): string[] {
  const { room, niche, body, door, gaps, item } = x;
  const pad = 70;
  const r = { lo: [room.lo[0], niche.front, room.lo[2]] as V3, hi: room.hi };
  const b = body ?? r;
  const c = [0, 1, 2].map((k) => (b.lo[k]! + b.hi[k]!) / 2) as V3;
  const swings = door ? x.swing.map(({ side }) => ({ side, quad: openQuad(door, side, item.swing === 'both', item.out ?? 0, x.swing.find((q) => q.side === side)!.deg) })) : [];
  return ([[1, 0, 2], [0, 1, 2], [2, 0, 1]] as const).map(([cut, u, v]) => {
    const box = [Math.min(r.lo[u], b.lo[u], door?.lo[u] ?? Infinity), Math.max(r.hi[u], b.hi[u], door?.hi[u] ?? -Infinity), Math.min(r.lo[v], b.lo[v], door?.lo[v] ?? Infinity), Math.max(r.hi[v], b.hi[v], door?.hi[v] ?? -Infinity)] as [number, number, number, number];
    /** 문이 도는 것이 보이는 그림 */
    const seen = swings.filter((s) => (cut === 2 && s.side !== 'down') || (cut === 0 && s.side === 'down')).map((s) => (cut === 2 ? s.quad : s.quad.map(([z, y]): [number, number] => [y, z])));
    for (const q of seen) for (const [p, w] of q) { box[0] = Math.min(box[0], p); box[1] = Math.max(box[1], p); box[2] = Math.min(box[2], w); box[3] = Math.max(box[3], w); }
    const [x0, x1, y0, y1] = [box[0] - pad, box[1] + pad, box[2] - pad, box[3] + pad];
    const f = Math.max(x1 - x0, y1 - y0) / 22;
    const s = (q: number): string => q.toFixed(1);
    const y = (q: number): string => s(y1 + y0 - q);
    const [lo, hi] = [[0, 0, 0], [0, 0, 0]] as [V3, V3];
    [lo[u], hi[u], lo[v], hi[v]] = [x0, x1, y0, y1];
    const lines = sectionOf(all, cut, c[cut], lo, hi);
    const rect = (p: { lo: V3; hi: V3 }, style: string): string => `<rect x="${s(p.lo[u])}" y="${y(p.hi[v])}" width="${s(p.hi[u] - p.lo[u])}" height="${s(p.hi[v] - p.lo[v])}" ${style}/>`;
    const say = (at: number, up: number, t: string, anchor = 'middle'): string => `<text x="${s(at)}" y="${s(y1 + y0 - up + 0.35 * f)}" text-anchor="${anchor}">${t}</text>`;
    const gap = (face: 'left' | 'right' | 'top' | 'back', at: number, up: number, anchor?: string): string => { const v0 = gaps?.[face]; return v0 === undefined || v0 === null ? '' : say(at, up, n(v0), anchor); };
    const mu = (b.lo[u] + b.hi[u]) / 2, mv = (b.lo[v] + b.hi[v]) / 2;
    const marks = cut === 1 ? gap('left', b.lo[0] + 0.3 * f, mv, 'start') + gap('right', b.hi[0] - 0.3 * f, mv, 'end') + gap('top', mu, b.hi[2] - 0.8 * f) : cut === 0 ? gap('back', b.hi[1] - 0.3 * f, mv, 'end') + gap('top', mu, b.hi[2] - 0.8 * f) : gap('left', b.lo[0] + 0.3 * f, mv, 'start') + gap('right', b.hi[0] - 0.3 * f, mv, 'end') + gap('back', mu, b.hi[1] - 0.8 * f);
    const quad = (q: [number, number][]): string => `<path d="M${q.map(([p, w]) => `${s(p)} ${y(w)}`).join('L')}Z" fill="none" stroke="#1d4ed8" stroke-width="${s(f / 10)}" stroke-dasharray="${s(f / 3)}"/>`;
    return `<svg viewBox="${s(x0)} ${s(y0)} ${s(x1 - x0)} ${s(y1 - y0)}" font-size="${s(f)}" fill="#0f172a" aria-hidden="true">${body ? rect(body, `fill="#dbeafe" stroke="#1d4ed8" stroke-width="${s(f / 8)}"`) : ''}${door ? rect(door, `fill="${cut === 1 ? 'none' : '#93c5fd'}" stroke="#1d4ed8" stroke-width="${s(f / 12)}"`) : ''}${rect(r, `fill="none" stroke="#b45309" stroke-width="${s(f / 10)}" stroke-dasharray="${s(f / 2)}"`)}<path d="${lines.map(([p, q, w, z]) => `M${s(p)} ${y(q)}L${s(w)} ${y(z)}`).join('')}" fill="none" stroke="#475569" stroke-width="${s(f / 12)}"/>${seen.map(quad).join('')}${marks}</svg>`;
  });
}

/** 한 자리의 글: 화면의 단위로 바꾼 것 */
export interface NicheLine {
  name: string;
  where: string;
  state: string;
  room: string;
  need: string;
  body: string;
  gaps: string;
  finds: readonly string[];
  blinds: readonly string[];
  more: readonly string[];
  svgs: readonly string[];
}
export interface NicheSheet {
  title: string;
  lines: readonly NicheLine[];
  notes: readonly string[];
}
const HEADS = ['가전', '칸', '셈한 답', '칸의 폭 × 높이 × 깊이', '필요한 자리', '몸의 크기', '남는 틈', '살필 것', '보지 않은 것', '잰 것'] as const;
const cells = (x: NicheLine): string[] => [x.room, x.need, x.body, x.gaps, x.finds.join('\n'), x.blinds.join('\n'), x.more.join('\n')];
export const nicheCsv = (x: NicheSheet, comma: boolean): string => table([...HEADS], x.lines.map((r) => [r.name, r.where, r.state, ...cells(r).map((s) => s.replaceAll('\n', ' · '))].map(text)), comma);
/** 그림의 이름들. 차례는 placeSvgs와 같다 */
export const PICS = ['앞에서 본 모양', '오른쪽에서 본 모양', '위에서 본 모양'] as const;
/** 수와 좌표뿐이다(파일 글 없음) */
export const picture = (svg: string, k: number): HTMLElement => h('figure', { class: 'niche-pic' }, h('div', { html: svg }), h('figcaption', {}, uiText(PICS[k]!)));
/** 인쇄할 쪽: 가전마다 그림 셋과 값들 */
export const nichePage = (x: NicheSheet): HTMLElement =>
  h('section', { class: 'step-doc' },
    h('p', { class: 'draw-doc' }, `${x.title} · ${new Date().toLocaleDateString(document.documentElement.lang || undefined)}`),
    h('h1', {}, uiText('가전이 들어갈 자리')),
    ...x.notes.map((s) => h('p', {}, s)),
    ...x.lines.map((r) => h('section', { class: 'hinge-card' }, h('h2', {}, r.name, h('small', {}, ` ${r.where}`)), h('p', {}, h('b', {}, r.state)), h('div', { class: 'niche-pics' }, ...r.svgs.map(picture)), h('dl', {}, ...cells(r).flatMap((v, k) => (v ? [h('dt', {}, uiText(HEADS[k + 3]!)), h('dd', {}, ...v.split('\n').map((s) => h('p', {}, s)))] : []))))));
/** 설치도와 제안서에 넣을 표: 가전마다 한 줄 */
export const nicheTable = (x: NicheSheet, cls: string): HTMLElement =>
  h('div', { class: cls }, h('h2', {}, uiText('가전이 들어갈 자리')), h('table', {}, h('thead', {}, h('tr', {}, ...[0, 1, 3, 5, 6, 2].map((k) => h('th', {}, uiText(HEADS[k]!))))), h('tbody', {}, ...x.lines.map((r) => h('tr', {}, ...[r.name, r.where, r.room, r.body, r.gaps, r.state].map((s) => h('td', { class: 'is-name' }, s)))))));
export const nicheStyle = (w: number, tall: number): string => `@page{size:${w}mm ${tall}mm;margin:${MARGIN}mm}`;
