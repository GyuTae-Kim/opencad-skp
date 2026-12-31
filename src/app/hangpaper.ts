/**
 * 631차: 벽에 다는 장의 고정을 그림 · 종이 · CSV로(화면은 hangview.ts, 셈은 hangjob.ts).
 *
 * - 그림은 벽을 마주 보고 선 모양이다. 진한 네모는 거는 장, 옅은 네모는 벽의 다른 가구, 파선은 각재의 가운데, 가새표가 고정의 자리다. 위의 수는 벽의 왼쪽 끝에서, 왼쪽의 수는 바닥에서 잰 것이다
 * - 줄자로 이어 잴 때 틀린 만큼 쌓이지 않게, 수는 모두 한 끝에서부터 잰다
 * - 먹줄용 DXF는 이 그림을 실제 크기로 적은 것이다(installlay.ts puttingDxf)
 * - 일의 양: 벽의 가구와 고정, 각재의 수
 */
import { h } from './dom';
import { Pen } from './fitlay';
import type { Dot, Rect } from './hangjob';
import { uiText } from './i18n';
import type { Lay } from './installlay';
import { table, text } from './partscsv';

export interface HangLayAsk {
  /** 벽의 왼쪽 끝과 오른쪽 끝, 그릴 아래 끝과 위 끝 */
  wall: Rect;
  /** 높이를 재는 바닥 */
  floor: number;
  hung: readonly { box: Rect; text: string }[];
  rest: readonly Rect[];
  /** 콘센트와 배관(띄울 거리는 빼고) */
  things: readonly Rect[];
  studs: readonly number[] | null;
  dots: readonly Dot[];
  room: readonly [number, number];
  n: (mm: number) => string;
}
/** 글의 높이, 글끼리의 거리, 가새표의 팔(종이의 mm) */
const [TALL, STEP, ARM, PAD] = [2.6, 3.4, 1.4, 16];
export function hangLay({ wall: [u0, u1, z0, z1], floor, hung, rest, things, studs, dots, room, n }: HangLayAsk): Lay {
  const pen = new Pen(room, [u0, z0, u1, z1], PAD, true);
  const { out } = pen;
  pen.rect(out.light, u0, z0, u1, z1);
  for (const r of rest) if (r[3] > z0) pen.line(out.light, [[r[0], Math.max(z0, r[2])], [r[0], r[3]], [r[1], r[3]], [r[1], Math.max(z0, r[2])]], r[2] > z0);
  for (const u of studs ?? []) if (u > u0 && u < u1) pen.line(out.dash, [[u, z0], [u, z1]]);
  for (const { box: r } of hung) pen.rect(out.dark, r[0], r[2], r[1], r[3]);
  for (const r of things) { pen.rect(out.dims, r[0], r[2], r[1], r[3]); pen.line(out.dims, [[r[0], r[2]], [r[1], r[3]]]); }
  const arm = ARM * out.scale;
  for (const { u, z } of dots) { pen.line(out.dark, [[u - arm, z - arm], [u + arm, z + arm]]); pen.line(out.dark, [[u - arm, z + arm], [u + arm, z - arm]]); }
  /** 같은 자리는 한 번만 적는다 */
  const once = (l: readonly number[]): number[] => [...l].sort((a, b) => a - b).filter((v, k, all) => !k || v - all[k - 1]! > 0.05);
  // 위의 수: 벽의 왼쪽 끝에서. 겹치면 오른쪽으로 밀고 줄로 잇는다
  const top = pen.at([u0, z1])[1];
  let last = -Infinity;
  for (const u of once(dots.map((p) => p.u))) {
    const x = pen.at([u, z1])[0];
    const at = Math.max(x, last + STEP);
    last = at;
    out.dims.push(x, top, at, top - 2);
    if (at > out.size[0] - 1) { out.lost++; continue; }
    out.words.push({ at: [at, top - 8], tall: TALL, text: n(u - u0), deg: -90 });
  }
  // 왼쪽의 수: 바닥에서. 겹치면 위로 민다
  const side = pen.at([u0, z0])[0];
  last = Infinity;
  for (const z of once(dots.map((p) => p.z))) {
    const y = pen.at([u0, z])[1];
    const at = Math.min(y, last - STEP);
    last = at;
    const first = dots.filter((p) => Math.abs(p.z - z) < 0.05).reduce((m, p) => Math.min(m, p.u), Infinity);
    out.dims.push(side - 2, at, side, y, side, y, pen.at([first, z])[0], y);
    out.words.push({ at: [side - 8, at], tall: TALL, text: n(z - floor) });
  }
  for (const { box: r, text: name } of hung) pen.mark([(r[0] + r[1]) / 2, (r[2] + r[3]) / 2], { text: name, on: true });
  return out;
}

/** 한 장의 글: 화면의 단위로 바꾼 것 */
export interface HangLine {
  name: string;
  wall: string;
  state: string;
  kg: string;
  goods: string;
  fix: string;
  /** 자세 가운데 가장 큰 것 */
  worst: string;
  count: string;
  /** 기준과 바닥에서 잰 자리 */
  at: string;
  /** 고정마다: 벽의 왼쪽 끝에서, 바닥에서, 아래로 끄는 힘, 뽑는 힘, 몫(%). CSV의 수 */
  dots: readonly (readonly [string, string, string, string, string])[];
  finds: readonly string[];
  blinds: readonly string[];
  /** 묶은 장마다의 고정과 넘어가는 힘. 묶지 않았으면 비었다 */
  parts: readonly string[];
}
export interface HangSheet {
  title: string;
  lines: readonly HangLine[];
  notes: readonly string[];
  pics: readonly { name: string; svg: string }[];
  /** 고정마다의 표의 머리(단위까지, 이미 옮긴 글) */
  heads: readonly string[];
}
export const HEADS = ['가구', '벽', '셈한 답', '장의 무게', '물건의 무게', '고정하는 법', '고정의 수', '고정의 자리', '가장 많이 받는 몫', '살필 것', '보지 않은 것', '묶은 장마다'] as const;
/** 고정마다의 자리와 힘 */
export const DOTS = ['몇째 고정', '기준에서 오른쪽으로', '바닥에서', '아래로 끄는 힘', '벽에서 뽑는 힘', '받는 몫'] as const;
const cells = (r: HangLine): string[] => [r.name, r.wall, r.state, r.kg, r.goods, r.fix, r.count, r.at, r.worst, r.finds.join('\n'), r.blinds.join('\n'), r.parts.join('\n')];
/** 묶은 장이 없으면 그 칸도 없다 */
const colsOf = (x: HangSheet): number => HEADS.length - (x.lines.some((r) => r.parts.length) ? 0 : 1);
export const hangCsv = (x: HangSheet, comma: boolean): string =>
  table([...HEADS.slice(0, colsOf(x)), ...x.heads.map((raw) => ({ raw }))],
    x.lines.flatMap((r) => { const own = cells(r).slice(0, colsOf(x)).map((s) => text(s.replaceAll('\n', ' · '))); return r.dots.length ? r.dots.map((d, k) => [...own, String(k + 1), ...d]) : [[...own, '', '', '', '', '', '']]; }), comma);
/** 표: 장마다 한 줄. 묶은 것은 다는 사람이 알아야 할 것을 그 밑에 적는다 */
export const hangTable = (x: HangSheet, cls: string): HTMLElement =>
  h('div', { class: cls }, h('h2', {}, uiText('벽에 다는 장의 고정')), h('table', {}, h('thead', {}, h('tr', {}, ...[0, 1, 3, 4, 5, 6, 7, 8, 2].map((k) => h('th', {}, uiText(HEADS[k]!))))), h('tbody', {}, ...x.lines.flatMap((r) => { const l = cells(r); return [h('tr', {}, ...[0, 1, 3, 4, 5, 6, 7, 8, 2].map((k) => h('td', { class: 'is-name' }, l[k]!))), ...(r.parts.length ? [h('tr', {}, h('td', { class: 'is-name', colspan: '9' }, ...[...r.finds, ...r.parts, ...r.blinds].map((s) => h('p', {}, s))))] : [])]; }))));
/** 인쇄할 쪽: 벽마다의 그림, 표, 장마다의 자리 */
export const hangPage = (x: HangSheet): HTMLElement =>
  h('section', { class: 'step-doc' },
    h('p', { class: 'draw-doc' }, `${x.title} · ${new Date().toLocaleDateString(document.documentElement.lang || undefined)}`),
    h('h1', {}, uiText('벽에 다는 장의 고정')),
    ...x.notes.map((s) => h('p', {}, s)),
    ...x.pics.map(({ name, svg }) => h('section', { class: 'hinge-card' }, h('h2', {}, name), h('div', { class: 'hang-pic', html: svg }))),
    ...x.lines.map((r) => h('section', { class: 'hinge-card' }, h('h2', {}, r.name, h('small', {}, ` ${r.wall}`)), h('p', {}, h('b', {}, r.state)),
      h('dl', {}, ...cells(r).slice(3).flatMap((v, k) => (v ? [h('dt', {}, uiText(HEADS[k + 3]!)), h('dd', {}, ...v.split('\n').map((s) => h('p', {}, s)))] : []))),
      ...(r.dots.length ? [h('table', { class: 'hang-dots' }, h('thead', {}, h('tr', {}, ...x.heads.map((s) => h('th', {}, s)))), h('tbody', {}, ...r.dots.map((d, k) => h('tr', {}, h('td', {}, String(k + 1)), ...d.map((s) => h('td', {}, s))))))] : []))));
