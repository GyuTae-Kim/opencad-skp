/**
 * 624차: 라우터 프로그램의 그림과 세팅 종이(화면은 routeview.ts, 셈은 routejob.ts).
 *
 * - 그림은 배치도와 같은 쪽으로 놓은 것이다(원판의 긴 쪽이 가로). 굵은 선은 공구의 가운데가 가는 길이고 공구마다 색과 선의 꼴이 다르다: 흑백으로 인쇄해도 가를 수 있다. 붉은 짧은 선은 남기는 다리, 꺾인 화살은 원점이다
 * - 그림에는 부품의 번호와 좌표만 있다(파일의 글은 넣지 않는다)
 */
import { CORNERS, type GcodeStyle, placer } from '../convert/gcode';
import type { P2 } from '../convert/dxf';
import { between, lengthOf, pointAt } from '../convert/offset';
import type { Part } from '../convert/outline';
import type { RouteOp, RouteTool } from '../convert/route';
import { h } from './dom';
import { uiText } from './i18n';
import { MARGIN } from './printscale';

/** 공구마다의 색과 선의 꼴. 색은 흰 바탕과 어두운 화면에서 모두 보이는 것 */
export const TOOL_LOOKS = [['#2563eb', ''], ['#c2410c', '3 1.5'], ['#15803d', '1 1'], ['#a21caf', '5 1.5 1 1.5'], ['#0e7490', '6 2'], ['#a16207', '2 2']] as const;
const lookOf = (tool: number): (typeof TOOL_LOOKS)[number] => TOOL_LOOKS[tool % TOOL_LOOKS.length]!;

const n = (v: number): string => String(+v.toFixed(2));
/** 공구의 선의 본 */
export function lookSvg(tool: number): string {
  const [color, dash] = lookOf(tool);
  return `<svg viewBox="0 0 24 6"><path d="M0 3H24" stroke="${color}"${dash ? ` stroke-dasharray="${dash.split(' ').map((v) => 2 * Number(v)).join(' ')}"` : ''}/></svg>`;
}
/** 길의 토막들 → svg의 글(위가 +y인 좌표를 뒤집는다). 이어지지 않으면 옮긴다 */
function pathText(parts: readonly Part[], high: number): string {
  let at: P2 | null = null;
  return parts.map((p) => {
    const start = at && Math.hypot(at[0] - p.a[0], at[1] - p.a[1]) < 0.05 ? '' : `M${n(p.a[0])} ${n(high - p.a[1])}`;
    at = p.b;
    if (!p.round) return `${start}L${n(p.b[0])} ${n(high - p.b[1])}`;
    // 한 바퀴는 두 토막으로 적는다
    const steps = Math.max(1, Math.ceil(Math.abs(p.round.sweep) / 3));
    return start + Array.from({ length: steps }, (_, k) => { const [x, y] = pointAt(p, (k + 1) / steps); return `A${n(p.round!.r)} ${n(p.round!.r)} 0 0 ${p.round!.sweep > 0 ? 0 : 1} ${n(x)} ${n(high - y)}`; }).join('');
  }).join('');
}
/** 프로그램 하나의 그림. parts: 부품마다의 네모와 번호 */
export function routeSvg([L, W]: readonly [number, number], ops: readonly RouteOp[], tools: readonly RouteTool[], parts: readonly { x: number; y: number; dx: number; dy: number; no: string }[], style: Pick<GcodeStyle, 'corner' | 'axis'>): string {
  const most = Math.max(L, W) / 27;
  const pad = 1.6 * most;
  const lines = new Map<number, string[]>();
  const dots = new Map<number, string[]>();
  const tabs: string[] = [];
  for (const op of ops) {
    if (!op.path.length) { const r = tools[op.tool]!.d / 2; const l = dots.get(op.tool) ?? []; dots.set(op.tool, l); l.push(`<circle cx="${n(op.at[0])}" cy="${n(W - op.at[1])}" r="${n(r)}"/>`); continue; }
    const l = lines.get(op.tool) ?? [];
    lines.set(op.tool, l);
    l.push(pathText(op.path, W));
    for (const [s0, s1] of op.tabs?.at ?? []) {
      let from = 0;
      for (const p of op.path) { const long = lengthOf(p); const [a, b] = [Math.max(0, (s0 - from) / long), Math.min(1, (s1 - from) / long)]; if (b > a) tabs.push(pathText([between(p, a, b)], W)); from += long; }
    }
  }
  const boxes = parts.map((p) => `M${n(p.x)} ${n(W - p.y - p.dy)}h${n(p.dx)}v${n(p.dy)}h${n(-p.dx)}z`).join('');
  const nos = parts.map((p) => { const size = Math.min(most, 0.5 * p.dy, (1.2 * p.dx) / p.no.length); return size > 0.4 * most ? `<text x="${n(p.x + p.dx / 2)}" y="${n(W - p.y - p.dy / 2 + 0.36 * size)}" font-size="${n(size)}">${p.no}</text>` : ''; }).join('');
  // 원점과, 프로그램의 X · Y가 느는 쪽
  const back = placer([L, W], style);
  const zero = ([[0, 0], [L, 0], [0, W], [L, W]] as P2[]).find((p) => { const q = back(p); return Math.abs(q[0]) < 1e-6 && Math.abs(q[1]) < 1e-6; })!;
  const [x0, y0] = [zero[0], W - zero[1]];
  const long = 2.6 * most;
  const arrow = (dx: number, dy: number, name: string): string => { const [ex, ey] = [x0 + dx * long, y0 + dy * long]; const w = 0.3 * most; return `<path d="M${n(x0)} ${n(y0)}L${n(ex)} ${n(ey)}M${n(ex - dx * w - dy * w)} ${n(ey - dy * w + dx * w)}L${n(ex)} ${n(ey)}L${n(ex - dx * w + dy * w)} ${n(ey - dy * w - dx * w)}"/><text x="${n(ex + dx * 0.7 * most)}" y="${n(ey + dy * 0.7 * most + 0.3 * most)}" font-size="${n(0.9 * most)}">${name}</text>`; };
  const axes = style.axis === 'x' ? arrow(1, 0, 'X') + arrow(0, -1, 'Y') : arrow(0, 1, 'X') + arrow(1, 0, 'Y');
  const strokes = [...lines].map(([t, l]) => { const [color, dash] = lookOf(t); return `<path class="route-path" stroke="${color}"${dash ? ` stroke-dasharray="${dash}"` : ''} d="${l.join('')}"/>`; }).join('');
  const holes = [...dots].map(([t, l]) => `<g fill="none" stroke="${lookOf(t)[0]}" class="route-path">${l.join('')}</g>`).join('');
  return `<svg viewBox="${n(-pad)} ${n(-pad)} ${n(L + 2 * pad)} ${n(W + 2 * pad)}" aria-hidden="true"><rect class="nest-board" width="${n(L)}" height="${n(W)}"/><path class="nest-part" d="${boxes}"/>${nos}${strokes}${holes}<path class="route-tab" d="${tabs.join('')}"/><g class="route-zero"><circle cx="${n(x0)}" cy="${n(y0)}" r="${n(0.28 * most)}"/>${axes}</g></svg>`;
}
export const CORNER_NAMES: Readonly<Record<(typeof CORNERS)[number], string>> = { fl: '왼쪽 앞', fr: '오른쪽 앞', bl: '왼쪽 뒤', br: '오른쪽 뒤' };

/** 종이 한 쪽: 프로그램 하나 */
export interface RouteSheet {
  title: string;
  /** 파일의 이름들 */
  files: readonly string[];
  /** 이름과 값 */
  facts: readonly (readonly [string, string])[];
  tools: readonly (readonly string[])[];
  steps: readonly string[];
  undone: readonly string[];
  svg: string;
}
export const TOOL_HEADS = ['공구', '지름', '날 길이', '회전수', '깎는 이송', '내려가는 이송', '깎는 길이', '시간'] as const;
export function routePages(doc: string, sheets: readonly RouteSheet[], notes: readonly string[]): HTMLElement {
  return h('section', { class: 'step-doc' }, ...sheets.map((s) => {
    const pic = h('div', { class: 'route-pic' });
    // 수와 좌표뿐이다(파일 글 없음)
    pic.innerHTML = s.svg;
    const list = (title: string, l: readonly string[]): HTMLElement[] => (l.length ? [h('h2', {}, uiText(title)), h('ul', {}, ...l.map((x) => h('li', {}, x)))] : []);
    return h('section', { class: 'route-card' },
      h('p', { class: 'draw-doc' }, `${doc} · ${new Date().toLocaleDateString(document.documentElement.lang || undefined)}`),
      h('h1', {}, s.title),
      h('p', { class: 'route-files' }, s.files.join(' · ')),
      pic,
      h('dl', {}, ...s.facts.flatMap(([k, v]) => [h('dt', {}, k), h('dd', {}, v)])),
      h('table', {}, h('thead', {}, h('tr', {}, ...TOOL_HEADS.map((x) => h('th', { scope: 'col' }, uiText(x))))), h('tbody', {}, ...s.tools.map((r) => h('tr', {}, ...r.map((v) => h('td', {}, v)))))),
      ...list('차례', s.steps),
      ...list('이 프로그램이 하지 않는 것', s.undone),
      ...list('돌리기 전에', notes));
  }));
}
export const routeStyle = (w: number, tall: number): string => `@page{size:${w}mm ${tall}mm;margin:${MARGIN}mm}`;
