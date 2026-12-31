/**
 * 616차: 잰 벽이 그려진 설치도의 그림(순수 셈, DOM 없음) — 벽을 마주 보고 선 입면과 위에서 본 평면. 셈은 fitjob.ts, 종이와 화면은 fitview.ts, 선과 글을 SVG와 DXF로 적는 것은 installlay.ts(laySvg · puttingDxf)다.
 *
 * - 벽과 바닥, 천장은 잰 점을 이은 선이다. 모르는 데는 그리지 않는다. 가구는 상자이고, 필러와 걸레받이는 제 모양대로 파선이다
 * - 틈은 자리마다 적는다: 입면에는 잰 높이마다 왼쪽과 오른쪽, 바닥에서 밑판까지와 천장까지, 평면에는 뒤와 앞. 1 mm의 차이도 보이게 0.1 mm까지 적는다
 * - 구멍과 기둥도 그 자리에 그린다
 * - 일의 양: 가구와 잰 점의 수
 */
import type { FitReport, FitUnit, Lines, P2 as Pt, Site } from './fitjob';
import { Walls } from './fitjob';
import { type Lay, wideOf } from './installlay';
import { SCALES, Taken } from './drawlay';

type P2 = readonly [number, number];
export interface FitLayAsk {
  site: Site;
  /** 629차: 함께 맞출 때 이 벽의 줄(없으면 잰 그대로) */
  walls?: Lines;
  report: FitReport;
  units: readonly FitUnit[];
  names: readonly { text: string; on: boolean }[];
  room: P2;
  /** 길이의 글(모형의 단위) */
  n: (mm: number) => string;
}
const [TALL, WORD, PAD] = [2.6, 3.2, 13];
/** 617차: 채운 벽의 그림(runview.ts)도 이것으로 그린다 */
export class Pen {
  readonly out: Lay;
  private readonly taken = new Taken();
  constructor(readonly room: P2, private readonly box: readonly [number, number, number, number], pad = PAD, /** 631차: 축척을 도면의 것으로 맞추지 않고 칸에 꽉 채운다 */ full = false) {
    const [x0, y0, x1, y1] = box;
    const need = Math.max((x1 - x0) / (room[0] - 2 * pad), (y1 - y0) / (room[1] - 2 * pad));
    const scale = full ? need : (SCALES.find((s) => s >= need - 1e-9) ?? Math.ceil(need / 1000) * 1000);
    this.out = { size: [room[0], Math.min(room[1], (y1 - y0) / scale + 2 * pad)], scale, light: [], dark: [], dash: [], dims: [], words: [], marks: [], lost: 0 };
    this.left = (room[0] - (x1 - x0) / scale) / 2;
    this.pad = pad;
  }
  private readonly left: number;
  private readonly pad: number;
  at([x, y]: P2): [number, number] {
    return [this.left + (x - this.box[0]) / this.out.scale, this.pad + (this.box[3] - y) / this.out.scale];
  }
  line(to: number[], l: readonly P2[], shut = false): void {
    l.forEach((p, k) => { if (!k && !shut) return; const [a, b] = [this.at(l[(k + l.length - 1) % l.length]!), this.at(p)]; to.push(a[0], a[1], b[0], b[1]); });
  }
  rect(to: number[], x0: number, y0: number, x1: number, y1: number): void {
    this.line(to, [[x0, y0], [x1, y0], [x1, y1], [x0, y1]], true);
  }
  /** 글을 그 자리 둘레의 빈 데에. 자리가 없으면 센다 */
  say(at: P2, text: string, ways: readonly P2[], tall = TALL): void {
    const [x, y] = this.at(at);
    const [a, b] = [wideOf(text, tall) / 2 + 0.3, tall / 2 + 0.2];
    for (const [dx, dy] of ways) {
      const c: [number, number] = [x + dx * (a + 0.7), y - dy * (b + 0.7)];
      const box = [c[0] - a, c[1] - b, c[0] + a, c[1] + b] as const;
      if (box[0] < 0 || box[1] < 0 || box[2] > this.out.size[0] || box[3] > this.out.size[1] || this.taken.hits(box) === null) continue;
      this.taken.add(box, true);
      this.out.words.push({ at: c, tall, text });
      return;
    }
    this.out.lost++;
  }
  mark(at: P2, { text, on }: { text: string; on: boolean }): void {
    if (!text) return;
    const [x, y] = this.at(at);
    const [w, h] = [Math.max(WORD * 1.5, wideOf(text, WORD) + 2), WORD * 1.5];
    this.taken.add([x - w / 2, y - h / 2, x + w / 2, y + h / 2], true);
    this.out.marks.push({ x, y, w, h, of: this.out.marks.length, spot: 0, text, on });
  }
}
const chain = (l: readonly (readonly [number | null, number | null])[]): Pt[][] => { const out: Pt[][] = [[]]; for (const [a, b] of l) { if (a === null || b === null) out.push([]); else out.at(-1)!.push([a, b]); } return out.filter((x) => x.length > 1); };
const steps = (lo: number, hi: number, more: readonly number[]): number[] => [...new Set([lo, ...more.filter((v) => v > lo && v < hi), hi])].sort((a, b) => a - b);

/** 두 그림에 함께 드는 것 */
function setting({ site, report, units, walls }: FitLayAsk): { w: Lines; X: (u: number) => number; box: [number, number, number, number]; deep: number } {
  const w: Lines = walls ?? new Walls(site);
  const dx = report.dx ?? 0;
  const X = (u: number): number => u + dx;
  const top = units.reduce((m, x) => Math.max(m, x.box.z1), 0);
  const [a, b] = [units.reduce((m, x) => Math.min(m, X(x.box.u0)), Infinity), units.reduce((m, x) => Math.max(m, X(x.box.u1)), -Infinity)];
  const deep = units.reduce((m, x) => Math.max(m, x.face), 0) + report.dy;
  const sides = steps(0, top, w.heights(0, top)).flatMap((z) => [w.left(z, 0), w.left(z, deep), w.right(z, 0), w.right(z, deep)]).flatMap((v) => (v === null ? [] : [v]));
  return { w, X, deep, box: [[a, ...sides].reduce((m, v) => Math.min(m, v)), 0, [b, ...sides].reduce((m, v) => Math.max(m, v)), top] };
}

/** 벽을 마주 보고 선 그림. 틈은 가구의 앞줄에서 잰 것이다 */
export function frontLay(ask: FitLayAsk): Lay {
  const { report, units, names, n, site } = ask;
  const { w, X, box, deep } = setting(ask);
  const [x0, , x1, top] = box;
  const low = [...w.along('front', x0, x1), ...w.along('back', x0, x1), x0, x1].reduce((m, x) => Math.min(m, w.floor(x, 'front') ?? w.floor(x, 'back') ?? 0), 0);
  const roofs = [x0, ...w.along('high', x0, x1), x1].flatMap((x) => { const z = w.ceil(x); return z === null ? [] : [z]; });
  const high = roofs.reduce((m, v) => Math.max(m, v), top);
  const pen = new Pen(ask.room, [x0, low, x1, high]);
  const { out } = pen;
  const zs = steps(low, high, w.heights(low, high));
  for (const side of ['left', 'right'] as const) for (const l of chain(zs.map((z) => [w[side](z, deep) ?? w[side](z, 0), z]))) pen.line(out.light, l);
  for (const l of chain(steps(x0, x1, w.along('front', x0, x1)).map((x) => [x, w.floor(x, 'front') ?? w.floor(x, 'back')]))) pen.line(out.light, l);
  for (const l of chain(steps(x0, x1, w.along('high', x0, x1)).map((x) => [x, w.ceil(x)]))) pen.line(out.light, l);
  units.forEach((x) => pen.rect(out.dark, X(x.box.u0), x.box.z0, X(x.box.u1), x.box.z1));
  for (const s of report.strips) if (s.ring) pen.line(out.dash, s.ring, true);
  units.forEach((x, i) => { if (!x.slab) pen.mark([(X(x.box.u0) + X(x.box.u1)) / 2, (x.box.z0 + x.box.z1) / 2], names[i]!); });
  // 구멍과 기둥
  report.holes.forEach(({ box: [a0, a1, z0, z1], on, round }) => { if (on !== 'back') return; if (!round) return pen.rect(out.dark, X(a0), z0, X(a1), z1); const [cx, cz, r] = [X((a0 + a1) / 2), (z0 + z1) / 2, (a1 - a0) / 2]; pen.line(out.dark, Array.from({ length: 24 }, (_, k): P2 => [cx + r * Math.cos((Math.PI * k) / 12), cz + r * Math.sin((Math.PI * k) / 12)]), true); });
  site.things.forEach((t) => { if (t.kind !== 'post' || t.on !== 'back' || t.x === null || t.z === null || t.w === null || t.h === null) return; const x = w.inFrom(t.x, t.z + t.h / 2); if (x === null) return; pen.rect(out.light, x, t.z, x + t.w, t.z + t.h); pen.line(out.light, [[x, t.z], [x + t.w, t.z + t.h]]); });
  // 틈: 잰 높이와 가구의 위아래마다
  if (report.dx !== null) for (const s of report.strips) {
    if ((s.kind !== 'left' && s.kind !== 'right') || !s.ring) continue;
    const { box: b } = units[s.units[0]!]!;
    const inner = X(s.kind === 'left' ? b.u0 : b.u1);
    for (const z of steps(b.z0, b.z1, w.heights(b.z0, b.z1))) {
      const wall = s.kind === 'left' ? w.left(z, Math.max(0, s.y)) : w.right(z, Math.max(0, s.y));
      if (wall === null) continue;
      pen.line(out.dims, [[wall, z], [inner, z]]);
      pen.say([wall, z], n(Math.abs(inner - wall)), s.kind === 'left' ? [[-1, 0], [-1, 1], [-1, -1]] : [[1, 0], [1, 1], [1, -1]]);
    }
  }
  for (const s of report.strips) if (s.kind === 'kick' && s.ring) for (const [x, z] of s.ring) if (z < units[s.units[0]!]!.low! - 0.5) pen.say([x, z], n(units[s.units[0]!]!.low! - z), [[0, -1], [0.6, -1], [-0.6, -1]]);
  for (const s of report.strips) if (s.kind === 'top' && s.ring) { const z = units[s.units[0]!]!.box.z1; for (const [x, zz] of s.ring) if (zz > z + 0.05) pen.say([x, zz], n(zz - z), [[0, 1], [0.6, 1], [-0.6, 1]]); }
  return out;
}

/** 위에서 본 그림: 뒤벽의 배부름과 두 귀, 가구, 뒤와 앞의 틈 */
export function planLay(ask: FitLayAsk): Lay {
  const { report, units, names, n, site } = ask;
  const { w, X, box, deep } = setting(ask);
  const [x0, , x1] = box;
  const far = site.corners.reduce((m, c) => Math.max(m, Math.min(c.long ?? 0, deep + 600)), deep);
  // 옆벽은 가구가 선 바닥의 높이에서
  const z = units.reduce((m, x) => Math.min(m, x.box.z0), Infinity);
  const floorZ = Number.isFinite(z) ? z : 0;
  const wall = steps(x0, x1, w.rears(x0, x1, floorZ)).map((x) => [x, w.bowed ? w.rear(x, floorZ) : null] as const);
  const back = wall.reduce((m, [, y]) => Math.min(m, y ?? 0), 0);
  // 벽이 위로 가게: 앞이 아래다
  const pen = new Pen(ask.room, [x0, 0 - far, x1, 0 - back]);
  const { out } = pen;
  for (const l of chain(wall.map(([x, y]) => [x, y === null ? null : 0 - y]))) pen.line(out.light, l);
  if (!w.bowed) pen.line(out.light, [[x0, 0], [x1, 0]]);
  for (const side of ['left', 'right'] as const) for (const l of chain(steps(0, far, w.turns(side === 'left' ? 0 : 1, 0, far)).map((y) => [w[side](floorZ, y), 0 - y]))) pen.line(out.light, l);
  const down = units.map((_, i) => i).filter((i) => !units[i]!.slab);
  for (const i of down) { const { box: b, how } = units[i]!; pen.rect(how === 'floor' ? out.dark : out.dash, X(b.u0), 0 - (b.v1 + report.dy), X(b.u1), 0 - (b.v0 + report.dy)); }
  for (const i of down) { const { box: b, how } = units[i]!; pen.mark([X(b.u0) + (how === 'floor' ? 0.5 : 0.75) * (b.u1 - b.u0), 0 - report.dy - (how === 'floor' ? 0.65 : 0.3) * b.v1], names[i]!); }
  site.things.forEach((t) => { if (t.kind !== 'post' || t.on !== 'back' || t.x === null || t.w === null || t.d === null || t.z === null || t.h === null) return; const x = w.inFrom(t.x, t.z + t.h / 2); if (x !== null) pen.rect(out.light, x, 0 - t.d, x + t.w, 0); });
  if (report.dx !== null) for (const s of report.strips) {
    if ((s.kind !== 'left' && s.kind !== 'right') || units[s.units[0]!]!.how !== 'floor') continue;
    const { box: b } = units[s.units[0]!]!;
    const inner = X(s.kind === 'left' ? b.u0 : b.u1);
    for (const v of [b.v0, b.v1]) {
      const y = v + report.dy;
      const on = s.kind === 'left' ? w.left(b.z0, Math.max(0, y)) : w.right(b.z0, Math.max(0, y));
      if (on === null) continue;
      pen.line(out.dims, [[on, 0 - y], [inner, 0 - y]]);
      pen.say([on, 0 - y], n(Math.abs(inner - on)), s.kind === 'left' ? [[-1, 0], [-1, 1], [-1, -1]] : [[1, 0], [1, 1], [1, -1]]);
    }
  }
  // 뒤벽까지의 틈
  for (const [x, y] of wall) if (y !== null) pen.say([x, 0 - y], n(report.dy - y), [[0, 1], [0.7, 1], [-0.7, 1]]);
  return out;
}
