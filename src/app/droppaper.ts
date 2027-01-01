/**
 * 633차: 상판에 놓을 기구의 자리를 그림 · 종이 · CSV로(화면은 dropview.ts, 셈은 dropjob.ts).
 *
 * - 그림은 셋이다: 위에서(아래가 앞. 가는 선은 상판 바로 밑을 자른 판들이고 바탕은 상판), 앞에서, 오른쪽 옆에서(왼쪽이 앞) 본 것. 굵은 선이 구멍, 푸른 네모가 본체, 점선이 밑과 둘레에 비울 자리와 배수구, 가장 바깥의 가는 네모가 테두리, 붉은 네모가 걸린 데다
 * - 이름은 파일의 글이라 그림에 넣지 않는다. 그림에는 수만 있다
 * - 일의 양: 둘레의 삼각형 × 단면 셋
 */
import type { Obstacle } from '../convert/roomy';
import type { Box, DropGot } from './dropjob';
import { h } from './dom';
import { uiText } from './i18n';
import { sectionOf } from './nichepaper';
import { table, text } from './partscsv';
import type { P2 } from './holejob';

/** 그림 셋. rings: 그 틀에서 본 상판의 윤곽들, hits: 걸린 데의 상자들, n: mm → 화면의 수 */
export function dropSvgs(x: DropGot, all: readonly Obstacle[], rings: readonly (readonly P2[])[], hits: readonly Box[], n: (mm: number) => string): string[] {
  const { hole, z, boxes } = x;
  if (!hole) return [];
  const cut: Box = { lo: [hole.lo[0], hole.lo[1], z[0]], hi: [hole.hi[0], hole.hi[1], z[1]] };
  const body = boxes.body ?? cut;
  const own = [cut, ...Object.values(boxes)];
  const mid = [0, 1, 2].map((c) => (body.lo[c]! + body.hi[c]!) / 2);
  return ([[2, 0, 1], [1, 0, 2], [0, 1, 2]] as const).map(([c, u, v]) => {
    const pad = 90;
    const [x0, x1] = [own.reduce((m, b) => Math.min(m, b.lo[u]), u ? Infinity : x.cab[0]) - pad, own.reduce((m, b) => Math.max(m, b.hi[u]), u ? -Infinity : x.cab[1]) + pad];
    const [y0, y1] = [own.reduce((m, b) => Math.min(m, b.lo[v]), v === 2 ? x.floor : Infinity) - pad, own.reduce((m, b) => Math.max(m, b.hi[v]), -Infinity) + pad];
    const f = Math.max(x1 - x0, y1 - y0) / 24;
    const s = (q: number): string => q.toFixed(1);
    const y = (q: number): string => s(y1 + y0 - q);
    const [lo, hi] = [[0, 0, 0], [0, 0, 0]];
    [lo[u], hi[u], lo[v], hi[v]] = [x0, x1, y0, y1];
    const lines = sectionOf(all, c, c === 2 ? z[0] - 4 : mid[c]!, lo, hi);
    const box = (b: Box, more: string): string => `<rect x="${s(b.lo[u])}" y="${y(b.hi[v])}" width="${s(b.hi[u] - b.lo[u])}" height="${s(b.hi[v] - b.lo[v])}" ${more}/>`;
    const dash = `fill="none" stroke="#b45309" stroke-width="${s(f / 10)}" stroke-dasharray="${s(f / 3)}"`;
    const say = (at: number, up: number, t: string, anchor = 'middle'): string => `<text x="${s(at)}" y="${s(y1 + y0 - up + 0.35 * f)}" text-anchor="${anchor}">${t}</text>`;
    const [cx, cy] = [(hole.lo[0] + hole.hi[0]) / 2, (hole.lo[1] + hole.hi[1]) / 2];
    const m = x.margins;
    const num = (k: keyof typeof m): string => (m[k] ? n(m[k].by) : '');
    const words = c === 2
      ? say(hole.lo[0] + 0.3 * f, cy, num('left'), 'start') + say(hole.hi[0] - 0.3 * f, cy, num('right'), 'end') + say(cx, hole.lo[1] + 0.8 * f, num('front')) + say(cx, hole.hi[1] - 0.8 * f, num('back'))
      : c === 1 ? say((body.lo[0] + body.hi[0]) / 2, (body.lo[2] + Math.min(body.hi[2], z[0])) / 2, boxes.body ? n(z[1] - body.lo[2]) : '') : '';
    const plan = c === 2 ? `<path d="${rings.map((l) => `M${l.map((p) => `${s(p[0])} ${y(p[1])}`).join('L')}Z`).join('')}" fill="#f1f5f9" fill-rule="evenodd" stroke="#64748b" stroke-width="${s(f / 12)}"/>` : '';
    const dot = ([x.drain, x.wire] as const).map((p, k) => (p ? `<circle cx="${s(p[u])}" cy="${y(p[v])}" r="${s(f / 4)}" fill="${k ? '#1d4ed8' : '#b45309'}"/>` : '')).join('');
    return `<svg viewBox="${s(x0)} ${s(y0)} ${s(x1 - x0)} ${s(y1 - y0)}" font-size="${s(f)}" fill="#0f172a" aria-hidden="true"><svg x="${s(x0)}" y="${s(y0)}" width="${s(x1 - x0)}" height="${s(y1 - y0)}" viewBox="${s(x0)} ${s(y0)} ${s(x1 - x0)} ${s(y1 - y0)}">${plan}${boxes.body ? box(boxes.body, `fill="#dbeafe" stroke="#1d4ed8" stroke-width="${s(f / 12)}"`) : ''}${([boxes.air, boxes.under, boxes.drain] as const).map((b) => (b ? box(b, dash) : '')).join('')}${boxes.rim ? box(boxes.rim, `fill="none" stroke="#64748b" stroke-width="${s(f / 12)}"`) : ''}<path d="${lines.map(([a, b, d, e]) => `M${s(a)} ${y(b)}L${s(d)} ${y(e)}`).join('')}" stroke="#334155" stroke-width="${s(f / 12)}" fill="none"/>${box(cut, `fill="none" stroke="#0f172a" stroke-width="${s(f / 5)}"`)}${hits.map((b) => box(b, `fill="#dc2626" fill-opacity="0.45" stroke="#b91c1c" stroke-width="${s(f / 10)}"`)).join('')}${dot}${words}</svg></svg>`;
  });
}
/** 그림의 이름들. 차례는 dropSvgs와 같다 */
export const PICS = ['위에서 본 모양(아래가 앞)', '앞에서 본 모양', '오른쪽에서 본 모양'] as const;

/** 한 자리의 글: 화면의 단위로 바꾸고 이미 옮긴 것 */
export interface DropLine {
  name: string;
  where: string;
  state: string;
  hole: string;
  body: string;
  /** 구멍의 자리, 상판 끝까지, 배수구와 전선의 자리 */
  at: string;
  edges: string;
  pipes: string;
  finds: readonly string[];
  moves: string;
  digs: readonly string[];
  blinds: readonly string[];
  notes: readonly string[];
  svgs: readonly string[];
}
export interface DropSheet {
  title: string;
  lines: readonly DropLine[];
  notes: readonly string[];
}
const HEADS = ['기구', '밑의 장과 상판', '셈한 답', '상판의 구멍', '본체', '구멍의 자리', '상판 끝까지', '배수구와 전선', '살필 것', '옮길 거리', '파낼 것', '보지 않은 것', '함께 볼 것'] as const;
const cells = (x: DropLine): string[] => [x.hole, x.body, x.at, x.edges, x.pipes, x.finds.join('\n'), x.moves, x.digs.join('\n'), x.blinds.join('\n'), x.notes.join('\n')];
/** 답의 줄들: 이름과 값(빈 것은 뺀다) */
export const rowsOf = (x: DropLine): (readonly [string, string])[] => cells(x).flatMap((v, k) => (v ? [[uiText(HEADS[k + 3]!), v] as const] : []));
export const dropCsv = (x: DropSheet, comma: boolean): string => table([...HEADS], x.lines.map((r) => [r.name, r.where, r.state, ...cells(r).map((s) => s.replaceAll('\n', ' · '))].map(text)), comma);
/** 수와 좌표뿐이다(파일 글 없음) */
export const picture = (svg: string, k: number): HTMLElement => h('figure', { class: 'niche-pic' }, h('div', { html: svg }), h('figcaption', {}, uiText(PICS[k]!)));
export const listOf = (x: DropLine): HTMLElement => h('dl', {}, ...rowsOf(x).flatMap(([k, v]) => [h('dt', {}, k), h('dd', {}, ...v.split('\n').map((s) => h('p', {}, s)))]));
/** 인쇄할 쪽: 기구마다 그림 셋과 값들 */
export const dropPage = (x: DropSheet): HTMLElement =>
  h('section', { class: 'step-doc' },
    h('p', { class: 'draw-doc' }, `${x.title} · ${new Date().toLocaleDateString(document.documentElement.lang || undefined)}`),
    h('h1', {}, uiText('위에서 놓는 인덕션과 개수대')),
    ...x.notes.map((s) => h('p', {}, s)),
    ...x.lines.map((r) => h('section', { class: 'hinge-card' }, h('h2', {}, r.name, h('small', {}, ` ${r.where}`)), h('p', {}, h('b', {}, r.state)), h('div', { class: 'niche-pics' }, ...r.svgs.map(picture)), listOf(r))));
/** 설치도에 넣을 표: 기구마다 한 줄 */
export const dropTable = (x: DropSheet, cls: string): HTMLElement =>
  h('div', { class: cls }, h('h2', {}, uiText('위에서 놓는 인덕션과 개수대')), h('table', {}, h('thead', {}, h('tr', {}, ...[0, 1, 3, 5, 7, 2].map((k) => h('th', {}, uiText(HEADS[k]!))))), h('tbody', {}, ...x.lines.map((r) => h('tr', {}, ...[r.name, r.where, r.hole, r.at, r.pipes, r.state].map((s) => h('td', { class: 'is-name' }, s)))))));
