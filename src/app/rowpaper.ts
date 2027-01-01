/**
 * 634차: 이어진 장의 폭을 나눈 것을 그림 · 종이 · CSV로(화면은 rowview.ts, 셈은 rowjob.ts).
 *
 * - 그림은 앞에서 본 줄 둘이다: 위가 처음, 아래가 바꾼 뒤. 이 줄의 것은 아래에, 다른 줄(벽장)의 것은 위에 폭을 적는다. 폭이 달라진 것은 푸르게 칠하고, 빈 자리는 파선이다. 상판 같은 함께 쓰는 판은 가는 네모, 그 판의 구멍은 붉은 줄이다
 * - 이름은 파일의 글이라 그림에 넣지 않는다. 그림에는 수와 표의 번호만 있다
 * - 달라진 부품은 모형의 부품표가 아니라 이 줄에서 바뀐 것만이다: 무엇을 다시 잘라야 하는지 본다
 */
import { h } from './dom';
import { uiText } from './i18n';
import { table, text } from './partscsv';
import type { Placed, Row, RowPlan } from './rowjob';

/** 함께 쓰는 판의 구멍 하나(줄의 왼쪽 끝에서, mm) */
export interface Mark { at: number; by: number; wide: number; z: number; /** 635차: 판과 함께 올라갈 만큼 */ up?: number }
const s = (v: number): string => v.toFixed(1);
/** 높이가 그대로인 것 */
const STAY: readonly [number, number] = [0, 0];
/** 그림 하나. boards: 함께 쓰는 판마다 처음과 지금의 두 끝과 높이 */
export function rowSvg(row: Row, plan: RowPlan, boards: readonly { was: readonly [number, number]; now: readonly [number, number]; z0: number; z1: number; up?: readonly [number, number] }[], marks: readonly Mark[], n: (mm: number) => string, /** 635차: 높이가 달라지는 것마다 밑과 위가 옮겨 갈 만큼 */ ups: ReadonlyMap<string, readonly [number, number]> = new Map()): string {
  const all = [...plan.main, ...plan.others];
  const least = all.reduce((m, p) => Math.min(m, p.m.x0, p.m.x0 + p.at), boards.reduce((m, b) => Math.min(m, b.was[0], b.now[0]), 0));
  const most = all.reduce((m, p) => Math.max(m, p.m.x1, p.m.x1 + p.at + p.by), boards.reduce((m, b) => Math.max(m, b.was[1], b.now[1]), 0));
  const solid = all.filter((p) => p.m.kind !== 'gap');
  const upOf = (key: string): readonly [number, number] => ups.get(key) ?? STAY;
  const [z0, z1] = [solid.reduce((m, p) => Math.min(m, p.m.box.z0, p.m.box.z0 + upOf(p.m.key)[0]), Infinity), solid.reduce((m, p) => Math.max(m, p.m.box.z1, p.m.box.z1 + upOf(p.m.key)[1]), boards.reduce((m, b) => Math.max(m, b.z1 + (b.up?.[1] ?? 0)), -Infinity))];
  const wide = most - least;
  const f = wide / 27;
  const pad = 0.6 * f;
  const tall = z1 - z0 + 3.4 * f;
  const scene = (after: boolean, top: number): string => {
    const y = (z: number): number => top + 1.7 * f + z1 - z;
    const box = (x0: number, x1: number, a: number, b: number, more: string): string => `<rect x="${s(x0)}" y="${s(y(b))}" width="${s(Math.max(0, x1 - x0))}" height="${s(b - a)}" ${more}/>`;
    const one = (p: Placed, k: number, under: boolean, no: boolean): string => {
      const { m } = p;
      const [x0, x1] = after ? [m.x0 + p.at, m.x1 + p.at + p.by] : [m.x0, m.x1];
      const on = Math.abs(p.by) > 0.01;
      const [b0, b1] = after ? upOf(m.key).map((v, e) => v + (e ? m.box.z1 : m.box.z0)) as [number, number] : [m.box.z0, m.box.z1];
      const line = `stroke="${on ? '#1d4ed8' : '#334155'}" stroke-width="${s(f / (on ? 9 : 14))}"`;
      const mid = (x0 + x1) / 2;
      const say = n(x1 - x0);
      // 좁은 칸의 글은 세운다
      const room = x1 - x0 > 0.62 * f * say.length;
      const at = under ? y(z0) + 1.1 * f : y(z1) - 0.5 * f;
      const word = room ? `<text x="${s(mid)}" y="${s(at)}" text-anchor="middle"${on ? ' fill="#1d4ed8" font-weight="700"' : ''}>${say}</text>` : `<text transform="translate(${s(mid + 0.35 * f)} ${s(under ? y(z0) + 0.3 * f : y(z1) - 0.2 * f)}) rotate(-90)" text-anchor="${under ? 'end' : 'start'}" font-size="${s(0.8 * f)}"${on ? ' fill="#1d4ed8" font-weight="700"' : ''}>${say}</text>`;
      return box(x0, x1, b0, b1, `${line} fill="${on ? '#dbeafe' : m.kind === 'gap' ? 'none' : '#f1f5f9'}"${m.kind === 'gap' ? ` stroke-dasharray="${s(f / 3)}"` : ''}`) + word + (no ? `<text x="${s(mid)}" y="${s(y((b0 + b1) / 2) + 0.4 * f)}" text-anchor="middle" fill="#64748b" font-size="${s(Math.min(1.1 * f, 0.8 * (x1 - x0)))}">${k + 1}</text>` : '');
    };
    const shelf = boards.map((b) => { const [p, q] = after ? b.now : b.was; const [u0, u1] = (after && b.up) || STAY; return box(p, q, b.z0 + u0, b.z1 + u1, `fill="#fff" stroke="#64748b" stroke-width="${s(f / 16)}"`); }).join('');
    const cuts = marks.map((m) => { const c = m.at + (after ? m.by : 0); return `<path d="M${s(c - m.wide / 2)} ${s(y(m.z + (after ? (m.up ?? 0) : 0)))}H${s(c + m.wide / 2)}" stroke="#dc2626" stroke-width="${s(f / 4)}"/>`; }).join('');
    const low = row.tier === 'floor';
    return shelf + plan.others.map((p, k) => one(p, k, !low, false)).join('') + plan.main.map((p, k) => one(p, k, low, true)).join('') + cuts;
  };
  const view = `${s(least - pad)} 0 ${s(wide + 2 * pad)} ${s(2 * tall + f)}`;
  return `<svg viewBox="${view}" font-size="${s(f)}" fill="#0f172a" aria-hidden="true">${scene(false, 0)}<path d="M${s(least - pad)} ${s(tall + 0.5 * f)}H${s(most + pad)}" stroke="#cbd5e1" stroke-width="${s(f / 20)}"/>${scene(true, tall + f)}</svg>`;
}

/** 화면의 단위로 바꾸고 이미 옮긴 글들 */
export interface RowSheet {
  title: string;
  /** 줄의 이름과 길이 */
  line: string;
  state: string;
  /** 번호 · 이름 · 처음 폭 · 바꾼 폭 · 옮긴 거리 */
  widths: readonly (readonly [string, string, string, string, string])[];
  /** 635차: 번호 · 이름 · 처음 높이 · 바꾼 높이 · 처음 깊이 · 바꾼 깊이. 바꾸지 않으면 비었다 */
  sizes: readonly (readonly [string, string, string, string, string, string])[];
  /** 부품 · 개수 · 처음 크기 · 새 크기 */
  parts: readonly (readonly [string, string, string, string])[];
  /** 판 · 구멍 · 옮긴 거리 */
  holes: readonly (readonly [string, string, string])[];
  notes: readonly string[];
  svg: string;
}
export const HEADS = {
  widths: ['번호', '줄에 선 것', '처음 폭', '바꾼 폭', '옮긴 거리'],
  sizes: ['번호', '줄에 선 것', '높이', '몸통의 깊이'],
  parts: ['다시 자를 부품', '개수', '처음 크기', '새 크기'],
  holes: ['함께 쓰는 판', '구멍이나 따낸 자리', '옮긴 거리'],
} as const;
export const TITLES = { widths: '줄의 폭', sizes: '줄의 높이와 깊이', parts: '크기가 달라진 부품', holes: '함께 쓰는 판의 구멍' } as const;
const KEYS = ['widths', 'sizes', 'parts', 'holes'] as const;
/** 처음과 바꾼 것을 한 칸에: 여섯 칸이면 좁은 탭에서 넘친다 */
export const sizeRows = (l: RowSheet['sizes']): string[][] => l.map(([no, name, tall, high, was, now]) => [no, name, ...([[tall, high], [was, now]] as const).map(([p, q]) => (q ? `${p} → ${q}` : p))]);
export const tableOf = (key: (typeof KEYS)[number], rows: readonly (readonly string[])[]): HTMLElement => h('table', {}, h('thead', {}, h('tr', {}, ...HEADS[key].map((x) => h('th', { scope: 'col' }, uiText(x))))), h('tbody', {}, ...rows.map((r) => h('tr', {}, ...r.map((c, k) => h('td', k ? {} : { class: 'is-name' }, c))))));
/** 셋을 한 표에: 갈래와 그 머리 글을 줄마다 앞세운다 */
export const rowCsv = (x: RowSheet, comma: boolean): string => table(['갈래', '이름', '개수나 번호', '처음', '바꾼 뒤', '옮긴 거리'], [
  ...x.widths.map(([no, name, was, now, by]) => [TITLES.widths, name, no, was, now, by]),
  ...x.sizes.flatMap(([no, name, tall, high, was, now]) => [...(high ? [['줄의 높이', name, no, tall, high, '']] : []), ...(now ? [['줄의 깊이', name, no, was, now, '']] : [])]),
  ...x.parts.map(([name, count, was, now]) => [TITLES.parts, name, count, was, now, '']),
  ...x.holes.map(([name, what, by]) => [TITLES.holes, name, '', what, '', by]),
].map(([kind, ...l]) => [uiText(kind!), ...l].map(text)), comma);
export const rowPage = (x: RowSheet): HTMLElement =>
  h('section', { class: 'step-doc' },
    h('p', { class: 'draw-doc' }, `${x.title} · ${new Date().toLocaleDateString(document.documentElement.lang || undefined)}`),
    h('h1', {}, uiText('이어진 장의 폭 나누기')),
    h('p', {}, h('b', {}, x.line)), h('p', {}, x.state), ...x.notes.map((t) => h('p', {}, t)),
    h('div', { class: 'row-pic', html: x.svg }),
    ...KEYS.flatMap((k) => (x[k].length ? [h('h2', {}, uiText(TITLES[k])), tableOf(k, k === 'sizes' ? sizeRows(x.sizes) : x[k])] : [])));
