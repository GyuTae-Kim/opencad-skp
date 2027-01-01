/**
 * 632차: 가구 속의 조명을 그림 · 종이 · CSV로(화면은 lightview.ts, 셈은 lightjob.ts).
 *
 * - 판의 그림은 홈이나 프로파일의 두 끝과 가운데의 자리, 뚫을 구멍을 판의 끝에서 잰 수로 적는다. 그림을 보는 쪽의 뒷면에 있는 것은 파선이다
 * - 전선의 그림은 가구를 앞에서 본 것이다: 판의 윤곽, 굵은 선이 조명, 파란 선이 전선, 네모가 안정기, 동그라미가 뚫을 구멍이다
 * - 일의 양: 판의 삼각형과 조명, 구멍, 전선의 수
 */
import { h } from './dom';
import { uiText } from './i18n';
import { table, text } from './partscsv';

/** 판의 그림에 적을 것: 가로 u와 세로 v는 판의 처음 끝에서 잰 것 */
export interface PicMark {
  u0: number;
  u1: number;
  v0: number;
  v1: number;
  /** 보는 쪽의 뒷면에 있다 */
  back: boolean;
  bad: boolean;
}
export interface PicHole { u: number; v: number; d: number; bad: boolean }
const n1 = (q: number): string => q.toFixed(1);
/** flat: 판의 면의 삼각형들(판의 끝에서 잰 가로 · 세로) */
export function boardPic(flat: readonly (readonly [number, number])[], [w, tall]: readonly [number, number], marks: readonly PicMark[], holes: readonly PicHole[], n: (mm: number) => string): string {
  const f = Math.max(w, tall) / 24;
  const y = (q: number): string => n1(tall - q);
  const color = (bad: boolean): string => (bad ? '#c2410c' : '#1d4ed8');
  let body = '';
  for (let k = 0; k + 2 < flat.length; k += 3) body += `M${flat.slice(k, k + 3).map((p) => `${n1(p[0])} ${y(p[1])}`).join('L')}z`;
  const texts: string[] = [];
  const say = (u: number, v: number, s: string, anchor = 'middle'): void => { texts.push(`<text x="${n1(u)}" y="${y(v)}" text-anchor="${anchor}">${s}</text>`); };
  const drawn = marks.map((m) => {
    const flatWise = m.u1 - m.u0 >= m.v1 - m.v0;
    const [cu, cv] = [(m.u0 + m.u1) / 2, (m.v0 + m.v1) / 2];
    // 가는 쪽의 두 끝과, 가까운 끝에서 가운데까지
    if (flatWise) { say(m.u0, m.v1 + f / 3, n(m.u0), 'start'); say(m.u1, m.v1 + f / 3, n(m.u1), 'end'); say(cu, m.v1 + f / 3, `↕ ${n(cv)}`); }
    else { say(m.u1 + f / 3, m.v0, n(m.v0), 'start'); say(m.u1 + f / 3, m.v1 - 0.8 * f, n(m.v1), 'start'); say(m.u1 + f / 3, cv, `↔ ${n(cu)}`, 'start'); }
    return `<rect x="${n1(m.u0)}" y="${y(m.v1)}" width="${n1(m.u1 - m.u0)}" height="${n1(m.v1 - m.v0)}" fill="${m.back ? 'none' : '#fde68a'}" stroke="${color(m.bad)}" stroke-width="${n1(f / 8)}"${m.back ? ` stroke-dasharray="${n1(f / 3)}"` : ''}/>`;
  });
  /** 구멍의 수를 적을 높이: 구멍의 밑. 판의 밑에 가까우면 위로, 거기에 조명의 수가 있으면 한 줄 더 위로 */
  const rowOf = ({ v, d }: PicHole): number => {
    if (v >= 2 * f) return v - d / 2 - f;
    const up = v + d / 2 + f / 2;
    return marks.reduce((m, { v1 }) => (Math.abs(v1 + f / 3 - m) < f ? v1 + 1.4 * f : m), up);
  };
  const bored = holes.map((x) => { say(x.u, rowOf(x), `${n(x.u)}, ${n(x.v)}`, x.u > 0.85 * w ? 'end' : x.u < 0.15 * w ? 'start' : 'middle'); return `<circle cx="${n1(x.u)}" cy="${y(x.v)}" r="${n1(Math.max(x.d / 2, f / 4))}" fill="#ffffff" stroke="${color(x.bad)}" stroke-width="${n1(f / 7)}"/>`; });
  const pad = 1.6 * f;
  return `<svg viewBox="${n1(-pad)} ${n1(-pad)} ${n1(w + 2 * pad)} ${n1(tall + 2 * pad)}" font-size="${n1(0.9 * f)}" fill="#334155"><path d="${body}" fill="#e2e8f0"/><rect width="${n1(w)}" height="${n1(tall)}" fill="none" stroke="#334155" stroke-width="${n1(f / 10)}"/>${drawn.join('')}${bored.join('')}${texts.join('')}</svg>`;
}

export interface WirePic {
  /** 판들의 네모(가로 두 끝, 높이 두 끝) */
  boards: readonly (readonly [number, number, number, number])[];
  lamps: readonly (readonly [number, number, number, number])[];
  places: readonly { box: readonly [number, number, number, number]; text: string }[];
  /** 전선마다 앞에서 본 점들 */
  wires: readonly (readonly (readonly [number, number])[])[];
  holes: readonly (readonly [number, number])[];
}
export function wirePic({ boards, lamps, places, wires, holes }: WirePic): string {
  const all = [...boards, ...lamps, ...places.map((p) => p.box)];
  const [x0, x1, z0, z1] = all.reduce(([a, b, c, d], q) => [Math.min(a, q[0]), Math.max(b, q[1]), Math.min(c, q[2]), Math.max(d, q[3])], [Infinity, -Infinity, Infinity, -Infinity]);
  const f = Math.max(x1 - x0, z1 - z0) / 28;
  const x = (q: number): string => n1(q - x0);
  const y = (q: number): string => n1(z1 - q);
  const rect = (q: readonly [number, number, number, number], more: string): string => `<rect x="${x(q[0])}" y="${y(q[3])}" width="${n1(q[1] - q[0])}" height="${n1(q[3] - q[2])}" ${more}/>`;
  /** 가는 조명도 보이게 넓힌다 */
  const fat = (q: readonly [number, number, number, number]): [number, number, number, number] => { const g = f / 5; const [a, b] = q[1] - q[0] < 2 * g ? [(q[0] + q[1]) / 2 - g, (q[0] + q[1]) / 2 + g] : [q[0], q[1]]; const [c, d] = q[3] - q[2] < 2 * g ? [(q[2] + q[3]) / 2 - g, (q[2] + q[3]) / 2 + g] : [q[2], q[3]]; return [a, b, c, d]; };
  const pad = 1.2 * f;
  return `<svg viewBox="${n1(-pad)} ${n1(-pad)} ${n1(x1 - x0 + 2 * pad)} ${n1(z1 - z0 + 2 * pad)}" font-size="${n1(0.95 * f)}" fill="#334155"><g fill="#e2e8f0" stroke="#64748b" stroke-width="${n1(f / 14)}">${boards.map((q) => rect(q, '')).join('')}</g><g fill="#f59e0b">${lamps.map((q) => rect(fat(q), '')).join('')}</g><g fill="none" stroke="#1d4ed8" stroke-width="${n1(f / 6)}" stroke-linejoin="round">${wires.map((l) => `<path d="${l.map((p, k) => `${k ? 'L' : 'M'}${x(p[0])} ${y(p[1])}`).join('')}"/>`).join('')}</g>${places.map((p) => `${rect(p.box, `fill="#ffffff" stroke="#334155" stroke-width="${n1(f / 8)}"`)}<text x="${x(p.box[1] + f / 3)}" y="${n1(z1 - p.box[3] + 0.8 * f)}">${p.text}</text>`).join('')}${holes.map((p) => `<circle cx="${x(p[0])}" cy="${y(p[1])}" r="${n1(f / 3)}" fill="#ffffff" stroke="#1d4ed8" stroke-width="${n1(f / 7)}"/>`).join('')}</svg>`;
}

/** 한 장의 글: 화면의 단위로 바꾸고 이미 옮긴 것 */
export interface LightSheet {
  title: string;
  notes: readonly string[];
  /** 갈래마다의 표: 이름, 머리, 줄들. nums: 수로 적을 칸(0부터) */
  tables: readonly { name: string; heads: readonly string[]; rows: readonly (readonly string[])[]; nums: ReadonlySet<number>; /** 화면에서 첫 칸에 모아 적을 칸의 수 */ lead: number }[];
  pics: readonly { name: string; svg: string }[];
}
export const HEADS = {
  strips: ['조명', '부품', '단 면', '몇째 토막', '프로파일을 자를 길이', '띠를 자를 길이', '불이 들어오지 않는 길이', '용량', '살필 것'],
  places: ['안정기', '부품', '물린 용량', '쓸 수 있는 용량', '남는 용량', '살필 것'],
  wires: ['전선', '안정기', '길이', '지나는 구멍', '살필 것'],
  holes: ['구멍', '부품', '뚫을 자리', '지름', '전선의 수', '살필 것'],
  buys: ['살 것', '자를 길이', '개수', '살 수'],
} as const;
export const NAMES = { strips: '조명마다 자를 길이', places: '안정기마다', wires: '전선마다', holes: '뚫을 구멍', buys: '사 올 것' } as const;
/** 갈래마다의 표를 한 줄씩 비우고 이어 적는다 */
export function lightCsv(x: LightSheet, comma: boolean): string {
  const [first, ...rest] = x.tables.filter((t) => t.rows.length);
  if (!first) return '';
  const head = (t: LightSheet['tables'][number]): string[] => [t.name, ...t.heads];
  const lines = (t: LightSheet['tables'][number]): string[][] => t.rows.map((r) => ['', ...r.map((s, k) => (t.nums.has(k) ? s : text(s.replaceAll('\n', ' · '))))]);
  return table(head(first).map((raw) => ({ raw })), [...lines(first), ...rest.flatMap((t) => [[''], head(t).map(text), ...lines(t)])], comma);
}
/** 화면과 종이의 표: 이름과 부품 같은 앞의 칸들은 첫 칸에 모으고, 살필 것은 표의 폭으로 그 밑에 적는다 */
export function tableOf({ heads, rows, nums, lead }: LightSheet['tables'][number], cls = ''): HTMLElement {
  const last = heads.length - 1;
  const finds = heads[last] === uiText('살필 것');
  const end = finds ? last : heads.length;
  return h('table', cls ? { class: cls } : {}, h('thead', {}, h('tr', {}, ...heads.slice(0, end).filter((_, k) => !k || k >= lead).map((s) => h('th', { scope: 'col' }, s)))), h('tbody', {}, ...rows.flatMap((r) => [
    h('tr', {}, h('th', { scope: 'row' }, r[0]!, ...(lead > 1 ? [h('small', {}, r.slice(1, lead).filter(Boolean).join(' · '))] : [])), ...r.slice(lead, end).map((s, k) => h('td', nums.has(k + lead) ? { class: 'num' } : {}, s || '–'))),
    ...(finds && r[last] ? [h('tr', { class: 'paint-open' }, h('td', { colspan: String(end - lead + 1) }, h('div', {}, ...r[last]!.split('\n').map((s) => h('p', { class: 'hinge-odd' }, s)))))] : []),
  ])));
}
export const lightPage = (x: LightSheet): HTMLElement =>
  h('section', { class: 'step-doc' },
    h('p', { class: 'draw-doc' }, `${x.title} · ${new Date().toLocaleDateString(document.documentElement.lang || undefined)}`),
    h('h1', {}, uiText('가구 속의 조명')),
    ...x.notes.map((s) => h('p', {}, s)),
    ...x.tables.filter((t) => t.rows.length).map((t) => h('section', { class: 'hinge-card' }, h('h2', {}, t.name), tableOf(t, 'hang-dots light-dots'))),
    ...x.pics.map(({ name, svg }) => h('section', { class: 'hinge-card' }, h('h2', {}, name), h('div', { class: 'hinge-pic', html: svg }))));
