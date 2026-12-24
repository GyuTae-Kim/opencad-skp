/**
 * 577차 시험 도우미: 옆면에 구멍과 홈이 난 판들로 가구를 짓고(선반·서랍·문틀·칸막이 격자·꺾인 판), 변마다 다른 엣지를 칠하고, 재단한 판에서의 자리와 깊이의 답을 함께 낸다 — 앱(src/convert/sidecuts.ts)의 셈을 쓰지 않는다.
 *
 * - 답은 판에 붙인 좌표의 점으로 센다: 재단한 판은 변마다 테이프만큼 들인 줄들이 만나는 점(연립 방정식)이고, 구멍은 들어간 점에서 마감 모형의 바닥까지(맞은편까지 뚫렸으면 재단한 판의 맞은편 줄까지)다
 * - 접시 자리와 V홈의 입구는 지을 때 넣은 단면을 테이프의 깊이에서 자른 폭이다
 * - 막힌 끝은 마주 보는 줄(face)이 재단한 뒤에 어디로 오는지로 센다: 바닥보다 얕으면 뚫렸고, 뾰족한 끝만 넘으면 걸렸다
 * - 앱이 판을 어느 쪽으로 놓았는지는 저마다라, 마감 크기로 적은 것이 모두 맞는 자세(뒤집기 · 돌리기 열여섯)마다 재단한 것도 맞나 본다
 */
import type { PlateLoop, PlateRow } from '../src/app/protocol';
import type { PlateCut } from '../src/app/edgeview';
import { carving, type Drawn, drill, sunk, tee, type Turned, vee } from './carveents';
import { moved } from './mateents';
import { type Bite, board, bored, domino, halfslot, type P2, rect, type Tube } from './plateents';
import type { Ents, Model, V } from './twowriters';

export interface Feature {
  /** 둘레(0: 바깥, 1…: 구멍)와 그 몇째 변 */
  e: number;
  /** 변의 시작에서 잰 자리: 구멍은 가운데 둘 다 같고, 홈은 두 끝 */
  s: P2;
  /** 아랫면에서: 구멍은 가운데, 홈은 단면의 가운데 */
  z: number;
  /** 옆면에서의 깊이와 반지름(홈은 폭의 반)의 차례 */
  prof: [number, number][];
  kind: 'bore' | 'slot';
  /** 맞은편 벽까지: 몇째 둘레의 몇째 변 */
  far?: [ring: number, edge: number];
  /** 막힌 끝이 마주 보는 벽 */
  face?: [ring: number, edge: number];
  /** 홈의 둥근 끝(시작 쪽, 끝 쪽) */
  round?: [boolean, boolean];
}
export interface Part {
  name: string;
  T: number;
  /** 반시계 방향의 바깥 둘레와 시계 방향의 구멍들 */
  rings: { pts: P2[]; mats: (number | undefined)[] }[];
  features: Feature[];
  /** 넓은 면의 홈의 두 끝(가운데 줄) */
  grooves: [P2, P2][];
  ents: Ents;
}
const sub = (a: P2, b: P2): P2 => [a[0] - b[0], a[1] - b[1]];
const len = (a: P2): number => Math.hypot(a[0], a[1]);
const near = (a: number, b: number, tol: number): boolean => Math.abs(a - b) <= tol;
/** 줄 셋: 점, 나아가는 쪽, 살 쪽(왼쪽) */
const lineOf = (pts: readonly P2[], i: number, by = 0): { p: P2; d: P2; n: P2; l: number } => {
  const [a, b] = [pts[i]!, pts[(i + 1) % pts.length]!];
  const l = len(sub(b, a));
  const d: P2 = [(b[0] - a[0]) / l, (b[1] - a[1]) / l];
  const n: P2 = [-d[1], d[0]];
  return { p: [a[0] + n[0] * by, a[1] + n[1] * by], d, n, l };
};
/** 두 줄이 만나는 점: d×x = d×p의 연립 방정식 */
const meet = (p: P2, d: P2, q: P2, e: P2): P2 => {
  const [a, b, c, f] = [-d[1], d[0], -e[1], e[0]];
  const [r, s] = [a * p[0] + b * p[1], c * q[0] + f * q[1]];
  const det = a * f - b * c;
  return [(r * f - b * s) / det, (a * s - r * c) / det];
};
/** 테이프를 붙이기 전의 둘레 */
export const blank = (pts: readonly P2[], by: readonly number[]): P2[] =>
  pts.map((_, i) => {
    const j = (i + pts.length - 1) % pts.length;
    const [x, y] = [lineOf(pts, j, by[j]), lineOf(pts, i, by[i])];
    return meet(x.p, x.d, y.p, y.d);
  });
/** 단면의 깊이 t에서의 반지름과, 거기부터의 단면 */
const slice = (prof: Feature['prof'], t: number): Feature['prof'] => {
  const out: Feature['prof'] = [];
  prof.forEach(([d, r], k) => {
    const next = prof[k + 1];
    if (d >= t - 1e-9) out.push([d - t, r]);
    if (next && d < t - 1e-9 && next[0] > t + 1e-9) out.push([0, r + ((next[1] - r) * (t - d)) / (next[0] - d)]);
  });
  // 같은 깊이에서 폭이 바뀌면(T홈의 어깨) 그 뒤의 것이 입구다
  while (out.length > 1 && out[0]![0] < 1e-9 && out[1]![0] < 1e-9) out.shift();
  return out;
};

/** 단면을 깊이 d까지만 */
const upto = (prof: Feature['prof'], d: number): Feature['prof'] => {
  const k = prof.findIndex((p) => p[0] > d - 1e-9);
  if (k < 0) return prof;
  const [[a, r], [b, q]] = [prof[k - 1]!, prof[k]!];
  return [...prof.slice(0, k), [d, r + ((q - r) * (d - a)) / (b - a)]];
};

interface Stand { side: number; edge: number; at: number; to: number }
/** 자세 k에서 본 변과 자리: 재는 끝은 세로 변이면 아래, 그 밖은 왼쪽 */
function stand(k: number, size: P2, a: P2, b: P2, s: readonly P2[], [w0, h0]: P2 = [0, 0]): Stand & { all: number[] } {
  const put = (p: P2): P2 => {
    let [x, y] = p;
    let [w, h] = size;
    if (k & 1) [x, y, w, h] = [y, x, h, w];
    return [(k & 2 ? w - x : x) - w0, (k & 4 ? h - y : y) - h0];
  };
  // 거울로 옮기면 도는 쪽이 바뀌므로 바깥은 뒤집은 수로 가린다
  const odd = [1, 2, 4].filter((v) => k & v).length % 2;
  const [p, q] = [put(a), put(b)];
  const d = sub(q, p);
  const out: P2 = odd ? [-d[1], d[0]] : [d[1], -d[0]];
  const l = len(d);
  const flat = (v: number): boolean => Math.abs(v) < 1e-6 * l;
  const side = flat(d[0]) ? (out[0] < 0 ? 0 : 1) : flat(d[1]) ? (out[1] > 0 ? 2 : 3) : 4;
  const ref = side < 2 ? (p[1] < q[1] ? p : q) : p[0] < q[0] ? p : q;
  const all = s.map((v) => len(sub(put(v), ref)));
  return { side, edge: l, at: Math.min(...all), to: Math.max(...all), all };
}
type Said = number[];
/** 단면 → 구멍의 값들(지름, 깊이, 뾰족한 끝까지, 끝의 각, 접시 자리의 지름과 각) */
function boreNums(prof: Feature['prof']): number[] {
  const angle = ([d, r]: [number, number], [e, q]: [number, number]): number => Math.round((360 / Math.PI) * Math.atan(Math.abs(r - q) / (e - d)));
  const pointed = prof.at(-1)![1] === 0;
  const body = pointed ? prof.slice(0, -1) : prof;
  const last = body.at(-1)!;
  const flared = body.length > 1 && body[0]![1] > last[1] + 1e-6;
  return [2 * last[1], last[0], pointed ? prof.at(-1)![0] : 0, pointed ? angle(last, prof.at(-1)!) : 0, flared ? 2 * body[0]![1] : 0, flared ? angle(body[0]!, body[1]!) : 0];
}
/** 단면 → 홈의 값들(폭, 깊이, 꼴, 바닥의 폭, 목) */
function slotNums(prof: Feature['prof']): number[] {
  const [mouth, foot] = [prof[0]!, prof.at(-1)!];
  if (prof.length > 5) return [2 * mouth[1], foot[0], 0, 0, 0];
  if (prof.length > 2) return [2 * mouth[1], foot[0], 3, 2 * foot[1], prof[1]![0]];
  return [2 * mouth[1], foot[0], foot[1] < mouth[1] - 1e-6 ? 1 : foot[1] > mouth[1] + 1e-6 ? 2 : 0, near(foot[1], mouth[1], 1e-6) ? 0 : 2 * foot[1], 0];
}
const boreGot = (x: NonNullable<PlateRow['bores']>[number]): Said => [x.side, x.edge, x.at, x.z, x.d, x.depth, x.tip?.depth ?? 0, x.tip?.angle ?? 0, x.sink?.d ?? 0, x.sink?.angle ?? 0, x.through ? 1 : 0];
const slotGot = (x: NonNullable<PlateRow['slots']>[number]): Said => [x.side, x.edge, x.at, x.len, x.open ?? 0, x.z, x.wide, x.depth, x.shape ? ['vee', 'dove', 'tee'].indexOf(x.shape.form) + 1 : 0, x.shape?.foot ?? 0, x.shape?.neck ?? 0, x.through ? 1 : 0];
/** 수의 줄들이 차례와 상관없이 같나. 답에 or가 있으면 둘 가운데 하나(맞은편까지 뚫린 구멍은 어느 쪽에서 재어도 맞다) */
function fits(a: readonly Said[], b: readonly (Said & { or?: Said })[], tol: number): boolean {
  if (a.length !== b.length) return false;
  const left = [...b];
  return a.every((x) => {
    const i = left.findIndex((y) => [y, y.or ?? y].some((w) => x.every((v, k) => near(v, w[k]!, tol))));
    return i >= 0 && left.splice(i, 1).length > 0;
  });
}
export interface Truth { bores: (Said & { or?: Said })[]; slots: (Said & { or?: Said })[]; gone: number; edge: number; grooves: number[]; boxes: number[][]; tags: string[]; skip: number }
/** 자세 k에서의 답. thick: 재질 → 테이프의 두께(없으면 마감) */
export function truth(p: Part, k: number, up: boolean, thick: readonly number[] = []): Truth {
  const by = p.rings.map((r) => r.mats.map((m) => (m === undefined ? 0 : (thick[m] ?? 0))));
  const rings = p.rings.map((r, i) => blank(r.pts, by[i]!));
  const whole: P2 = [0, 1].map((c) => Math.max(...p.rings[0]!.pts.map((q) => q[c]!))) as P2;
  const out: Truth = { bores: [], slots: [], gone: 0, edge: 0, grooves: [], boxes: [], tags: [], skip: 0 };
  /** 재단한 판을 두른 네모의 왼쪽 아래(자세를 옮긴 뒤) */
  const laid = rings[0]!.map((q) => { let [x, y] = q; let [w, h] = whole; if (k & 1) [x, y, w, h] = [y, x, h, w]; return [k & 2 ? w - x : x, k & 4 ? h - y : y] as P2; });
  const base = [0, 1].map((c) => Math.min(...laid.map((q) => q[c]!))) as P2;
  const move = (q: P2): P2 => { let [x, y] = q; let [w, h] = whole; if (k & 1) [x, y, w, h] = [y, x, h, w]; return [(k & 2 ? w - x : x) - base[0], (k & 4 ? h - y : y) - base[1]]; };
  for (const f of p.features) {
    const was = lineOf(p.rings[0]!.pts, f.e);
    const t = by[0]![f.e]!;
    const [a, b] = [rings[0]![f.e]!, rings[0]![(f.e + 1) % rings[0]!.length]!];
    const on = (s: number, deep: number): P2 => [was.p[0] + was.d[0] * s + was.n[0] * deep, was.p[1] + was.d[1] * s + was.n[1] * deep];
    /** 재단한 변의 두 끝(마감 변의 시작에서 잰 자리) */
    const [lo, hi] = [a, b].map((q) => (q[0] - was.p[0]) * was.d[0] + (q[1] - was.p[1]) * was.d[1]) as [number, number];
    let prof = slice(f.prof, t);
    /** 맞은편 줄까지 */
    const reach = (s: number, [i, j] = f.far!): number => {
      const g = rings[i]!;
      const q = meet(on(s, 0), was.n, g[j]!, sub(g[(j + 1) % g.length]!, g[j]!));
      return (q[0] - was.p[0]) * was.n[0] + (q[1] - was.p[1]) * was.n[1] - t;
    };
    const floor = f.prof.length > 5;
    if (f.far && prof.length) prof[prof.length - 1]![0] = f.kind === 'bore' ? Math.max(...[-1, 0, 1].map((g) => reach(f.s[0] + g * f.prof.at(-1)![1]))) : reach((f.s[0] + f.s[1]) / 2);
    /** 막힌 끝이 재단한 맞은편을 넘었나: 바닥까지 모두(open), 끝의 일부만(half) */
    let end = '';
    if (f.face && prof.length) {
      const all = (f.kind === 'bore' ? [-1, 0, 1].map((g) => f.s[0] + g * Math.max(...f.prof.slice(-2).map((q) => q[1]))) : [(f.s[0] + f.s[1]) / 2]).map((s) => reach(s, f.face));
      const [least, most] = [Math.min(...all), Math.max(...all)];
      const flat = prof.at(-1)![1] ? prof.at(-1)![0] : prof.at(-2)?.[0] ?? 0;
      if (most <= flat + 1e-6) end = 'open';
      else if (least < flat + 1e-6 || (all[1] ?? least) < prof.at(-1)![0] - 1e-6) end = 'half';
      if (end) prof = most > 1e-6 ? upto(prof, most) : [];
    }
    // 뾰족한 모퉁이의 옆 변(테이프만큼 들어온다)으로 축이 먼저 나간다
    const turns = p.rings[0]!.pts.length;
    if (f.kind === 'bore' && !f.far && !end && prof.length && [f.e + 1, f.e + turns - 1].map((j) => reach(f.s[0], [0, j % turns])).some((h) => h > 1e-6 && h < prof.at(-1)![0])) end = 'half';
    // 안쪽 구멍의 벽까지 간 것은 관통이라 적지 않는다
    const past = f.far?.[0] === 0 || (end === 'open' && f.face![0] === 0) ? 1 : 0;
    const [z, half] = [up ? p.T - f.z : f.z, prof[0]?.[1] ?? 0];
    const wide = f.kind === 'bore' ? f.prof.at(-1)![1] || f.prof.at(-2)![1] : 0;
    if (!prof.length || prof.at(-1)![0] <= 1e-6 || (f.kind === 'bore' ? f.s[0] + wide <= lo + 1e-6 || f.s[0] - wide >= hi - 1e-6 : f.s[1] <= lo + 1e-6 || f.s[0] >= hi - 1e-6)) {
      out.gone++;
      out.tags.push('테이프에만');
      continue;
    }
    if (f.kind === 'bore') {
      const nums = boreNums(prof);
      const cone = Math.max(half, wide);
      const clear = f.s[0] - cone > lo && f.s[0] + cone < hi;
      if (!clear && prof.length === 2 && prof[1]![1]) out.boxes.push(boxOf([Math.max(lo, f.s[0] - half), Math.min(hi, f.s[0] + half)].flatMap((v) => [on(v, t), on(v, t + prof[1]![0])]).map(move)));
      else if (!clear) out.skip++;
      else out.boxes.push(boxOf([...prof.flatMap(([d, r]) => [on(f.s[0] - r, t + d), on(f.s[0] + r, t + d)])].map(move)));
      if (end === 'half') {
        out.edge++;
        out.tags.push('끝이 맞은편에 걸림');
        continue;
      }
      if (f.s[0] <= lo || f.s[0] >= hi) {
        out.edge++;
        out.tags.push('구멍이 끝에 걸림');
        continue;
      }
      const w = stand(k, whole, a, b, [on(f.s[0], t)]);
      const said: Truth['bores'][number] = [w.side, w.edge, w.at, z, ...nums, past];
      if (f.far?.[0] === 0) {
        const g = rings[0]!;
        const [c, e] = [g[f.far[1]]!, g[(f.far[1] + 1) % g.length]!];
        const v = stand(k, whole, c, e, [on(f.s[0], t + nums[1]!)]);
        said.or = [v.side, v.edge, v.at, z, ...nums, past];
      }
      out.bores.push(said);
      out.tags.push(end ? `재단하면 뚫리는 ${['', '안쪽 구멍까지 '][f.face![0]]}구멍${f.prof.at(-1)![1] ? '' : '(뾰족한 끝)'}` : f.far ? (f.far[0] ? '안쪽 구멍까지 뚫린 구멍' : Math.abs(lineOf(rings[0]!, f.far[1]).d[0] * was.d[1] - lineOf(rings[0]!, f.far[1]).d[1] * was.d[0]) > 1e-3 ? '비낀 맞은편까지 뚫린 구멍' : '뚫린 구멍') : nums[2] && !nums[1] ? '곧은 데가 테이프 안' : nums[2] ? '뾰족한 구멍' : f.prof.length > 2 ? (nums[4] ? '접시 자리' : '접시 자리가 테이프 안') : '구멍');
      continue;
    }
    const [s0, s1] = [Math.max(f.s[0], lo), Math.min(f.s[1], hi)];
    // 둥근 끝은 재단한 끝에 꼭 닿아도 트이지 않는다
    const [head, tail] = [!f.round?.[0] && f.s[0] <= lo + 1e-6, !f.round?.[1] && f.s[1] >= hi - 1e-6];
    out.boxes.push(boxOf([on(s0, t), on(s1, t), on(s0, t + prof.at(-1)![0]), on(s1, t + prof.at(-1)![0])].map(move)));
    if ((f.round?.[0] && f.s[0] < lo - 1e-6) || (f.round?.[1] && f.s[1] > hi + 1e-6)) {
      out.edge++;
      out.tags.push('둥근 끝이 걸림');
      continue;
    }
    const w = stand(k, whole, a, b, [on(s0, t), on(s1, t)]);
    const [first, last] = w.all[0]! < w.all[1]! ? [head, tail] : [tail, head];
    const [wide1, ...rest] = slotNums(prof);
    const told = (v: ReturnType<typeof stand>, near0: boolean, near1: boolean): Said => [v.side, v.edge, near0 ? 0 : v.at, s1 - s0, (near0 ? 1 : 0) + (near1 ? 2 : 0), z - half, wide1!, ...rest, past];
    const said: Truth['slots'][number] = told(w, first, last);
    if (f.far?.[0] === 0) {
      const g = rings[0]!;
      const v = stand(k, whole, g[f.far[1]]!, g[(f.far[1] + 1) % g.length]!, [on(s0, t + rest[0]!), on(s1, t + rest[0]!)]);
      said.or = v.all[0]! < v.all[1]! ? told(v, head, tail) : told(v, tail, head);
    }
    out.slots.push(said);
    out.tags.push(`${end ? '재단하면 뚫리는 ' : ''}${floor ? '바닥이 둥근 ' : ''}${['네모', 'V', '주먹장', 'T'][rest[1]!]}홈${f.round ? '(둥근 끝)' : ''}${head !== f.s[0] <= 1e-6 || tail !== f.s[1] >= was.l - 1e-6 ? ' 끝이 트임' : ''}${!floor && f.prof.length > 2 && prof.length < 3 ? ' 목이 테이프 안' : ''}${f.far ? (f.far[0] ? ' 안쪽 구멍까지' : ' 맞은편까지') : ''}`);
  }
  const [x, y] = [0, 1].map((c) => [Math.min(...rings[0]!.map((q) => q[c]!)), Math.max(...rings[0]!.map((q) => q[c]!))]) as [P2, P2];
  for (const [a, b] of p.grooves) out.grooves.push(near(a[1], b[1], 1e-9) ? Math.min(Math.max(a[0], b[0]), x[1]) - Math.max(Math.min(a[0], b[0]), x[0]) : Math.min(Math.max(a[1], b[1]), y[1]) - Math.max(Math.min(a[1], b[1]), y[0]));
  p.grooves.forEach(([a, b], i) => near(out.grooves[i]!, len(sub(a, b)), 1e-6) || out.tags.push('짧아진 넓은 면 홈'));
  return out;
}
const boxOf = (l: readonly P2[]): number[] => [Math.min(...l.map((p) => p[0])), Math.min(...l.map((p) => p[1])), Math.max(...l.map((p) => p[0])), Math.max(...l.map((p) => p[1]))];
/** 옆면 구멍·홈의 도면층(두 배로 넓은 면의 것은 아니다) */
const SIDE = /^(SIDE|SLOT|OBLONG|HALFROUND|ROUNDBOTTOM)/;
/** 앱의 답이 맞나: ok, 셈하지 못함(까닭), 다른 점. loops: 원판에 앉힐 고리들(재단 윤곽의 왼쪽 아래가 0, 0), per: 고리의 단위 하나의 mm */
export function sawnDiff(p: Part, row: PlateRow, cut: PlateCut | null, loops: readonly PlateLoop[], names: readonly string[], thick: readonly number[], per: number, tol: number): { said: string; tags: string[] } {
  if (row.side) return { said: '옆면을 다 읽지 못함', tags: [] };
  const whole: P2 = [0, 1].map((c) => Math.max(...p.rings[0]!.pts.map((q) => q[c]!))) as P2;
  const rims = (row.rims ?? []).filter((r) => r.mat !== names[0]).flatMap((r) => r.spans.map((s): Said => [s.side, s.len, names.indexOf(r.mat)]));
  let best = '마감 크기부터 다름';
  for (let k = 0; k < 16; k++) {
    const up = k >= 8;
    const was = truth(p, k & 7, up);
    if (!near(row.size[0], whole[k & 1]!, tol) || !fits((row.bores ?? []).map(boreGot), was.bores, tol) || !fits((row.slots ?? []).map(slotGot), was.slots, tol)) continue;
    const edges = p.rings[0]!.mats.flatMap((m, i): Said[] => (m === undefined ? [] : [(() => { const { pts } = p.rings[0]!; const w = stand(k & 7, whole, pts[i]!, pts[(i + 1) % pts.length]!, [pts[i]!]); return [w.side, w.edge, m]; })()]));
    if (!fits(rims, edges, tol)) continue;
    if (!cut) return { said: 'ok', tags: ['두께 없음'] };
    if ('why' in cut) return { said: `셈하지 못함: ${cut.why}`, tags: [] };
    const now = truth(p, k & 7, up, thick);
    const got = cut.sides ?? row;
    const whole2 = <X,>(l: readonly (X | string)[] = []): X[] => l.filter((x): x is X => typeof x === 'object');
    const count = (what: string): number => [...(got.bores ?? []), ...(got.slots ?? [])].filter((x) => x === what).length;
    const boxes = loops.filter((l) => SIDE.test(l.layer)).map((l) => boxOf(l.segs.flatMap((s): P2[] => (s.kind === 'line' ? [s.a, s.b] : []))).map((v) => v * per));
    best =
      !fits(whole2(got.bores).map(boreGot), now.bores, tol) ? `구멍이 다름 ${JSON.stringify([whole2(got.bores).map(boreGot), now.bores])}`
      : !fits(whole2(got.slots).map(slotGot), now.slots, tol) ? `홈이 다름 ${JSON.stringify([whole2(got.slots).map(slotGot), now.slots])}`
      : count('gone') !== now.gone || count('edge') !== now.edge ? `없어진 수가 다름 ${count('gone')},${count('edge')} ≠ ${now.gone},${now.edge}`
      : !fits((got.carves ?? []).flatMap((x) => (typeof x === 'object' && x.kind === 'groove' ? [[x.len!]] : [])), now.grooves.map((v) => [v]), tol) ? '넓은 면 홈의 길이가 다름'
      : !now.boxes.every((b) => boxes.some((c) => fits([b], [c], tol))) || now.boxes.length + now.skip !== boxes.length ? `네모가 다름 ${JSON.stringify([boxes, now.boxes])}`
      : 'ok';
    if (best === 'ok') return { said: 'ok', tags: now.tags };
  }
  return { said: best, tags: [] };
}

/** 면마다: 둘레의 변에 놓였으면 그 변의 재질, 아니면 바탕. rev: 몇몇 면을 뒤집는다(바깥이 뒷면이 된다) */
export function dress(e: Ents, rings: Part['rings'], base: number | undefined, rev: () => boolean = () => false): Ents {
  const lines = rings.flatMap(({ pts, mats }) => pts.map((p, i) => ({ p, q: pts[(i + 1) % pts.length]!, mat: mats[i] })));
  return {
    ...e,
    faces: e.faces!.map((f) => {
      const pts = f.loops[0]!.map((v) => e.pts![v]!.map((c) => c * 25.4) as V);
      const flat = Math.max(...pts.map((p) => p[2])) - Math.min(...pts.map((p) => p[2])) < 1e-6;
      const edge = flat ? undefined : lines.find(({ p, q }) => pts.every((v) => { const l = len(sub(q, p)); const [x, y] = [v[0] - p[0], v[1] - p[1]]; const s = (x * (q[0] - p[0]) + y * (q[1] - p[1])) / l; return Math.abs(x * (q[1] - p[1]) - y * (q[0] - p[0])) / l < 1e-3 && s > -1e-3 && s < l + 1e-3; }));
      const mat = edge ? (edge.mat ?? base) : base;
      const paint = mat === undefined ? {} : { mat };
      return rev() ? { loops: f.loops.map((l) => [...l].reverse()), ...(mat === undefined ? {} : { back: mat }) } : { loops: f.loops, ...paint };
    }),
  };
}

export interface Furniture { m: Model; parts: Part[]; inch: boolean; tol: number; pose: string[] }
/** 무작위 가구 하나: 부품 너덧 개. 재질 0은 바탕, 1~4는 엣지. 좁은 판: 구멍과 홈이 맞은편 가까이까지 들어가 테이프의 두께에 따라 재단한 판에서는 뚫리는 것 */
export function furniture(roll: () => number, only?: '좁은 판'): Furniture {
  const ri = (a: number, b: number): number => a + Math.floor(roll() * (b - a + 1));
  const pick = <X,>(l: readonly X[]): X => l[ri(0, l.length - 1)]!;
  const kind = only ?? pick(['책장', '서랍', '문틀', '격자', '꺾임', '도미노', '비낌', '턱']);
  const T = pick([18, 25]);
  const digits = roll() < 0.2 ? 5 : undefined;
  const parts: Part[] = [];
  const rev = (): (() => boolean) => (roll() < 0.3 ? () => roll() < 0.4 : () => false);
  /** 한·두·세·네 변이나 아무 변에도 없음 */
  const mats = (n: number): (number | undefined)[] => { const some = pick([0, 0.3, 0.6, 1]); return Array.from({ length: n }, () => (roll() < some ? ri(1, 4) : undefined)); };
  const add = (name: string, rings: Part['rings'], ents: Ents, features: Feature[], grooves: Part['grooves'] = [], thick = T): void => void parts.push({ name, T: thick, rings, features, grooves, ents: dress(ents, rings, 0, rev()) });
  /** n개 가운데 k째의 자리. 몇은 변의 끝에 바싹(입구의 반지름 r이 판 안에 드는 데까지) */
  const at = (long: number, k: number, n: number, r: number): number => +(k === 0 && roll() < 0.35 ? r + ri(1, 4) : k === n - 1 && roll() < 0.35 ? long - r - ri(1, 4) : (long * (k + 0.5)) / n + ri(-4, 4)).toFixed(1);
  const SIDES = ['y-', 'x+', 'y+', 'x-'] as const;
  /** 네모난 판에 옆면 구멍과 홈, 넓은 면의 홈을 */
  const milled = (name: string, size: V, plan: (e: number, long: number) => { turned?: Pick<Turned, 'prof' | 'through'>[]; cut?: Omit<Drawn, 'on' | 'along'>; round?: true }[], open?: 'u' | 'v'): void => {
    const [w, d] = size;
    const turned: Turned[] = [];
    const cuts: Drawn[] = [];
    const features: Feature[] = [];
    const grooves: Part['grooves'] = [];
    if (open) {
      const [mid, whole, along] = open === 'u' ? [d - 20, w, 'u' as const] : [w - 40, d, 'v' as const];
      const s = pick([[0, whole], [0, whole - 60], [60, whole]] as P2[]);
      const form = pick(['vee', 'dove', 'tee'] as const);
      const [wide, foot, deep] = [6, form === 'vee' ? 0 : 9, 4];
      cuts.push({ on: 'top', along, s, prof: form === 'tee' ? tee(mid, wide, foot, 2, deep) : vee(mid, wide, foot, deep) });
      grooves.push(open === 'u' ? [[s[0], mid], [s[1], mid]] : [[mid, s[0]], [mid, s[1]]]);
    }
    const plans = SIDES.map((_, e) => plan(e, e % 2 ? d : w));
    // 옆 변의 홈과 만나지 않게
    const room = Math.max(0, ...plans.flat().map((x) => (x.cut ? Math.max(...x.cut.prof.map((q) => q[0])) : 0)));
    SIDES.forEach((on, e) => {
      const long = e % 2 ? d : w;
      for (const { turned: l = [], cut } of plans[e]!) {
        l.forEach((t, k) => {
          const [s, z] = [at(long, k, l.length, room + Math.max(...t.prof.map((p) => p[1]))), +(size[2] / 2 + pick([0, 0, 0.5, -0.5])).toFixed(1)];
          turned.push({ on, at: [s, z], ...t, n: pick([12, 24, 48]), phase: pick([0, 7]), plain: roll() < 0.3 });
          features.push({ kind: 'bore', e, s: [s, s], z, prof: t.through ? [...t.prof.slice(0, -1), [e % 2 ? w : d, t.prof.at(-1)![1]]] : t.prof, ...(t.through ? { far: [0, (e + 2) % 4] as [number, number] } : {}) });
        });
        if (!cut) continue;
        cuts.push({ on, along: 'u', ...cut });
        const mid = (cut.prof[0]![1] + cut.prof.at(-1)![1]) / 2;
        const right = cut.prof.filter((p) => p[1] >= mid - 1e-9).map(([t, v]): [number, number] => [t, v - mid]).sort((p, q) => p[0] - q[0] || p[1] - q[1]);
        const seen = right.filter((p, k) => p[1] > 1e-9 || !right.some((q, j) => j !== k && q[0] === p[0] && q[1] > p[1]));
        features.push({ kind: 'slot', e, s: cut.s, z: mid, prof: seen });
      }
    });
    add(name, [{ pts: rect(w, d), mats: mats(4) }], carving(size, turned, cuts, digits ? { digits } : {}), features, grooves, size[2]);
  };
  const dowel = (): Pick<Turned, 'prof'> => { const r = pick([2.5, 4]); const deep = pick([0.8, 12, 25, 30, 35]); return pick([{ prof: [[0, r], [deep, r]] as [number, number][] }, { prof: drill(r, Math.max(6, deep), 118) }, { prof: sunk(r + 2.5, r, 90, Math.max(12, deep)) }]); };
  const groove = (long: number, z: number, ends: boolean): Omit<Drawn, 'on' | 'along'> => {
    const s = (ends ? pick([[0, long], [0, long - 40], [40, long]]) : pick([[ri(3, 9), long - ri(3, 9)], [40, long - 30], [ri(3, 9), long / 2]])) as P2;
    const [wide, deep] = [6, pick([1.5, 6, 9])];
    const form = pick(['box', 'box', 'vee', 'flat', 'dove', 'tee']);
    return { s, prof: form === 'box' ? vee(z, wide, wide, deep) : form === 'vee' ? vee(z, wide, 0, deep) : form === 'flat' ? vee(z, wide, 3, deep) : form === 'dove' ? vee(z, wide, 9, deep) : tee(z, wide, 9, deep / 3, deep) };
  };
  const some = (n: number): Pick<Turned, 'prof'>[] => Array.from({ length: n }, dowel);
  if (kind === '책장') {
    const [w, d] = [pick([400, 600, 764]), pick([200, 280])];
    for (let i = 0; i < 2; i++) milled(`선반${i}`, [w + i * 2, d, T], (e, long) => (e % 2 ? [{ turned: some(ri(2, 3)) }] : roll() < 0.4 ? [{ cut: groove(long, T / 2, false) }] : []), roll() < 0.4 ? 'u' : undefined);
    milled('옆판', [900, d, T], (e, long) => (e === 1 ? [{ turned: some(3) }] : e === 0 ? [{ cut: groove(long, T / 2, roll() < 0.5) }] : []), 'v');
    // 맞은편까지 뚫어 봉을 끼우는 세로판
    milled('세로판', [500, 120, T], (e) => (e === 0 ? [{ turned: Array.from({ length: 2 }, () => ({ prof: [[0, 4], [120, 4]] as [number, number][], through: true })) }] : e === 1 ? [{ turned: some(1) }] : []));
  } else if (kind === '서랍') {
    milled('앞판', [450, 140, T], (e) => (e % 2 ? [{ turned: some(2) }] : []), 'u');
    milled('서랍 옆', [400, 120, T], (e, long) => (e % 2 ? [{ turned: some(2) }] : e === 2 ? [{ cut: groove(long, T / 2, false) }] : []), 'u');
    milled('뒤판', [414, 110, T], (e, long) => (e % 2 ? [{ turned: some(2) }] : e === 0 ? [{ cut: groove(long, T / 2, false) }] : []));
  } else if (kind === '문틀') {
    milled('선대', [700, 70, T], (e, long) => (e === 2 ? [{ cut: groove(long, T / 2, true) }] : e === 0 ? [{ turned: some(3) }] : []));
    milled('막이', [320, 80, T], (e, long) => (e === 2 ? [{ cut: groove(long, T / 2, true) }] : e === 0 ? [{ turned: some(1) }] : []));
    milled('가운데 막이', [318, 90, T], (e, long) => (e % 2 ? [{ turned: some(2) }] : e === 0 ? [{ cut: groove(long, T / 2, false) }] : []));
  } else if (kind === '격자') {
    for (let i = 0; i < 2; i++) {
      // 앞쪽 변에서 파낸 홈(반턱) 둘, 그 사이의 앞 변에 옆면 홈, 뒤쪽 변에서 홈 바닥까지와 안쪽 구멍까지 뚫린 구멍
      const [w, d, h] = [480 + 10 * i, 160, T];
      const [n0, n1] = [140, 340];
      const [dp, tw] = [70, T + pick([0, 1])];
      const outline: P2[] = [[0, 0], [n0, 0], [n0, dp], [n0 + tw, dp], [n0 + tw, 0], [n1, 0], [n1, dp], [n1 + tw, dp], [n1 + tw, 0], [w, 0], [w, d], [0, d]];
      const front = roll() < 0.8 ? ri(1, 4) : undefined;
      const wall = roll() < 0.2 ? ri(1, 4) : undefined;
      const [right, back, left] = mats(3);
      const om = [front, undefined, wall, undefined, front, undefined, wall, undefined, front, right, back, left];
      const boxes: Bite[] = [[n0, 0, 0, n0 + tw, dp, h], [n1, 0, 0, n1 + tw, dp, h]];
      const tubes: Tube[] = [];
      const features: Feature[] = [];
      const rings: Part['rings'] = [{ pts: outline, mats: om }];
      const hole = roll() < 0.7;
      const hm = roll() < 0.7 ? ri(1, 4) : undefined;
      if (hole) {
        boxes.push([200, 60, 0, 300, 110, h]);
        rings.push({ pts: [[200, 60], [200, 110], [300, 110], [300, 60]], mats: [hm, hm, hm, hm] });
      }
      const bore = (cx: number, r: number, y0: number, y1: number, far?: [number, number]): void => {
        const fore = y0 === 0;
        tubes.push({ cx, cz: h / 2, r, s: 0, y0, y1, n: 24 });
        const e = fore ? (cx < n0 ? 0 : cx < n1 ? 4 : 8) : 10;
        features.push({ kind: 'bore', e, s: [fore ? cx - outline[e]![0] : w - cx, 0].map((v, _, l) => v || l[0]!) as P2, z: h / 2, prof: [[0, r], [y1 - y0, r]], ...(far ? { far } : {}) });
      };
      if (hole && roll() < 0.7) bore(ri(212, 240), 3, 0, 60, [1, 3]);
      if (hole && roll() < 0.7) bore(ri(212, 288), 3, 110, d, [1, 1]);
      if (roll() < 0.7) bore(n0 + tw / 2, 3, dp, d, [0, 2]);
      if (roll() < 0.6) bore(pick([6, 40, 120]), 4, 0, pick([20, 30]));
      if (roll() < 0.6) bore(pick([w - 6, 400]), 4, d - 25, d);
      // 앞 변의 옆면 홈: 반턱의 벽까지 트인 것, 막힌 것
      const [a, b] = pick([[250, n1], [250, 330], [n0 + tw, 190]] as P2[]);
      const deep = pick([1.5, 8, 10]);
      boxes.push([a, 0, 6, b, deep, 12]);
      features.push({ kind: 'slot', e: 4, s: [a - n0 - tw, b - n0 - tw], z: 9, prof: [[0, 3], [deep, 3]] });
      // 왼쪽 변의 홈
      const [y0, y1] = pick([[0, 60], [4, 60], [40, 156], [0, d]] as P2[]);
      if (features.some((f) => f.e === 0 && f.s[0] < 20)) { /* 앞 변의 구멍과 만난다 */ } else {
        boxes.push([0, y0, 6, 8, y1, 12]);
        features.push({ kind: 'slot', e: 11, s: [d - y1, d - y0], z: 9, prof: [[0, 3], [8, 3]] });
      }
      add(`칸막이${i}`, rings, bored([w, d, h], tubes, boxes, digits ? { digits } : {}), features);
    }
  } else if (kind === '꺾임') {
    const shapes: P2[][] = [
      [[0, 0], [500, 0], [500, 150], [300, 150], [300, 350], [0, 350]],
      [[0, 0], [600, 0], [520, 240], [0, 240]],
      [[0, 0], [440, 0], [500, 60], [500, 300], [0, 300]],
      [[0, 40], [40, 0], [560, 0], [520, 260], [60, 260]],
    ];
    for (let i = 0; i < 3; i++) {
      const pts = pick(shapes).map(([x, y]): P2 => [x + (x > 250 ? i * 10 : 0), y]);
      const features: Feature[] = [];
      const holes = pts.flatMap((_, e) => {
        const { l } = lineOf(pts, e);
        if (l < 70 || roll() < 0.4) return [];
        const s = pick([ri(6, 9), l / 2, l - ri(6, 9)]);
        // 모퉁이에 가까운 구멍은 얕게(둔각과 예각의 옆 변에 닿지 않게)
        const deep = s < 30 || s > l - 30 ? 3 : pick([10, 25, 30]);
        const r = 2.5;
        features.push({ kind: 'bore', e, s: [s, s], z: T / 2, prof: [[0, r], [deep, r]] });
        return [{ edge: e, at: s, z: T / 2, r, depth: deep, phase: 7 }];
      });
      add(`꺾은 판${i}`, [{ pts, mats: mats(pts.length) }], board(pts, T, holes, digits ? { digits } : {}), features);
    }
  } else if (kind === '비낌') {
    // 뒤쪽 변이 비스듬한 판: 네모난 판을 y로 밀어 짓는다(뚫린 구멍의 벽은 그대로 원통이다)
    for (let i = 0; i < 3; i++) {
      const [w, d] = [300 + 10 * i, 150];
      const lean = pick([0.1, -0.2, 0.5]);
      const far = (x: number): number => d + lean * (x - w / 2);
      const holes = [40, 150, 260].filter(() => roll() < 0.7).map((v) => v + ri(-9, 9));
      const ents = moved(bored([w, d, T], holes.map((cx): Tube => ({ cx, cz: T / 2, r: 4, s: 0, y0: 0, y1: d })), []), ([x, y, z]) => [x, (y * far(x)) / d, z]);
      add(`비낀 판${i}`, [{ pts: [[0, 0], [w, 0], [w, far(w)], [0, far(0)]], mats: mats(4) }], ents, holes.map((cx): Feature => ({ kind: 'bore', e: 0, s: [cx, cx], z: T / 2, prof: [[0, 4], [far(cx) + Math.abs(lean) * 4, 4]], far: [0, 2] })));
    }
  } else if (kind === '좁은 판') {
    /** 남긴 살 */
    const left = (): number => pick([0.4, 0.8, 1.5, 2, 3, 5, 8, 12]);
    for (let i = 0; i < 2; i++) {
      const [w, d] = [300 + 10 * i, pick([40, 60])];
      const deep = d - left();
      const r = pick([2.5, 4]);
      const n = pick([24, 48]);
      const e = pick([0, 2]);
      const on = SIDES[e]!;
      const form = pick(['box', 'flat', 'dove', 'tee', '']);
      const [s, face]: [P2, [number, number]] = [pick([[180, 260], [180, w]]) as P2, [0, 2 - e]];
      const turned = [40, 110].map((at, k): Turned => ({ on, at: [at, T / 2], prof: k ? drill(r, deep - pick([0.1, 1.1, 2.5]) - r, 118) : pick([[[0, r], [deep, r]] as [number, number][], sunk(r + 2.5, r, 90, deep)]), n, plain: roll() < 0.3 }));
      const prof = form === 'tee' ? tee(T / 2, 5, 9, pick([4, deep - 3]), deep) : vee(T / 2, 6, form === 'flat' ? 3 : form === 'dove' ? 9 : 6, deep);
      const half = prof.filter((q) => q[1] >= T / 2).map(([t, v]): [number, number] => [t, v - T / 2]).sort((p, q) => p[0] - q[0] || p[1] - q[1]);
      add(`좁은 판${i}`, [{ pts: rect(w, d), mats: mats(4) }], carving([w, d, T], turned, form ? [{ on, along: 'u', s, prof }] : [], digits ? { digits } : {}), [...turned.map((t): Feature => ({ kind: 'bore', e, s: [t.at[0], t.at[0]], z: T / 2, prof: t.prof, face })), ...(form ? [{ kind: 'slot' as const, e, s, z: T / 2, prof: half, face }] : [])]);
    }
    // 뒤쪽 변이 비스듬한 판
    const lean = pick([0.02, -0.05, 0.3]);
    const pts: P2[] = [[0, 0], [310, 0], [310, 50 + 310 * lean + 20], [0, 70]];
    const holes = [50, 150, 260].map((at) => ({ edge: 0, at, z: T / 2, r: 4, depth: +(70 + lean * at - Math.abs(lean) * 4 - left()).toFixed(1), phase: 7 }));
    add('비스듬한 판', [{ pts, mats: mats(4) }], board(pts, T, holes, digits ? { digits } : {}), holes.map(({ at, depth }): Feature => ({ kind: 'bore', e: 0, s: [at, at], z: T / 2, prof: [[0, 4], [depth, 4]], face: [0, 2] })));
    // 안쪽 구멍 앞에서 멈춘 구멍과 홈
    const [y1, y2, hm] = [50 - left(), 50 - left(), ri(1, 4)];
    add('창이 난 판', [{ pts: rect(330, 150), mats: mats(4) }, { pts: [[60, 50], [60, 100], [280, 100], [280, 50]], mats: [hm, hm, hm, hm] }], bored([330, 150, T], [{ cx: 100, cz: T / 2, r: 3, s: 0, y0: 0, y1 }], [[60, 50, 0, 280, 100, T], [150, 0, T / 2 - 3, 220, y2, T / 2 + 3]], digits ? { digits } : {}), [
      { kind: 'bore', e: 0, s: [100, 100], z: T / 2, prof: [[0, 3], [y1, 3]], face: [1, 3] },
      { kind: 'slot', e: 0, s: [150, 220], z: T / 2, prof: [[0, 3], [y2, 3]], face: [1, 3] },
    ]);
  } else if (kind === '턱') {
    // 단이 진 홈과 구멍, 안쪽 구멍의 벽과 맞은편까지 뚫린 네모난 홈, 바닥이 둥근 홈
    for (let i = 0; i < 3; i++) {
      const [w, d] = [420 + 10 * i, 150];
      const hm = roll() < 0.8 ? ri(1, 4) : undefined;
      const [boxes, tubes, features]: [Bite[], Tube[], Feature[]] = [[[180, 50, 0, 250, 100, T]], [], []];
      const slot = (s: P2, deep: number, half: number, far?: [number, number]): void => {
        boxes.push([s[0], 0, T / 2 - half, s[1], deep, T / 2 + half]);
        features.push({ kind: 'slot', e: 0, s, z: T / 2, prof: [[0, half], [deep, half]], ...(far ? { far } : {}) });
      };
      if (roll() < 0.6) {
        const deep = pick([1.5, 5]);
        slot([30, 110], deep, 5);
        slot([50, 90], deep + pick([5, 20]), 3);
      }
      // 앱이 읽지 못한다고 적는 꼴이다(안쪽 구멍의 벽으로 트인 네모난 홈)
      if (roll() < 0.08) slot([200, 230], 50, 3, [1, 3]);
      if (roll() < 0.6) slot([280, 310], d, 3, [0, 2]);
      if (roll() < 0.6) {
        const deep = pick([1.5, 6]);
        for (const [r, y1] of [[6, deep], [3, 40]] as const) {
          tubes.push({ cx: 350, cz: T / 2, r, s: 0, y0: 0, y1 });
          features.push({ kind: 'bore', e: 0, s: [350, 350], z: T / 2, prof: [[0, r], [y1, r]] });
        }
      }
      // 왼쪽 변을 따라 앞뒤로 뚫린, 바닥이 반원인 홈
      const cove = roll() < 0.6;
      if (cove) {
        tubes.push({ cx: -10, cz: T / 2, r: 4, s: 20, y0: 0, y1: d, n: 48 });
        features.push({ kind: 'slot', e: 3, s: [0, d], z: T / 2, prof: [[0, 4], ...Array.from({ length: 25 }, (_, k): [number, number] => [10 + 4 * Math.sin((Math.PI * k) / 48), 4 * Math.cos((Math.PI * k) / 48)])] });
      }
      add(`턱진 판${i}`, [{ pts: rect(w, d), mats: mats(4) }, { pts: [[180, 50], [180, 100], [250, 100], [250, 50]], mats: [hm, hm, hm, hm] }], bored([w, d, T], tubes, boxes, digits ? { digits } : {}), features);
    }
  } else {
    for (let i = 0; i < 3; i++) {
      const [w, d] = [320 + 10 * i, 140];
      const [tall, deep, long] = [pick([8, 10]), pick([1.5, 15, 20]), pick([28, 40])];
      const mid = pick([w / 2, long / 2 + ri(2, 7), w - long / 2 - ri(2, 7)]);
      const shut = roll() < 0.6;
      const stop = ri(60, 200);
      const blind = shut || roll() < 0.5 ? 0 : ri(3, 9);
      const e = shut ? domino([w, d, T], mid, T / 2, long, tall, deep, { arcs: roll() < 0.6 }) : halfslot([w, d, T], stop, T / 2 - tall / 2, tall, deep, { arcs: roll() < 0.6, blind });
      add(`도미노 판${i}`, [{ pts: rect(w, d), mats: mats(4) }], e, [{ kind: 'slot', e: 0, s: shut ? [mid - long / 2, mid + long / 2] : [blind, stop], z: T / 2, prof: [[0, tall / 2], [deep, tall / 2]], round: shut ? [true, true] : [false, true] }]);
    }
  }
  // 놓기: 임의의 각도, 거울, 늘임(미리 줄여 짓는다), 차례 섞기, 그룹 안의 그룹
  const pose: string[] = [kind];
  const rot = (): number[] => { const [a, b, c] = pick([[0, 0, 0], [ri(1, 359), 0, 0], [ri(1, 359), ri(1, 89), ri(1, 359)]]).map((v) => (v * Math.PI) / 180) as V; const [ca, sa, cb, sb, cc, sc] = [Math.cos(a), Math.sin(a), Math.cos(b), Math.sin(b), Math.cos(c), Math.sin(c)]; return [ca * cb, sa * cb, -sb, ca * sb * sc - sa * cc, sa * sb * sc + ca * cc, cb * sc, ca * sb * cc + sa * sc, sa * sb * cc - ca * sc, cb * cc]; };
  const defs: Model['defs'] = [];
  const insts: NonNullable<Ents['insts']> = [];
  [...parts].sort(() => roll() - 0.5).forEach((p, i) => {
    const m = rot();
    const mirror = roll() < 0.3;
    const wide = roll() < 0.25 && !digits ? pick([0.5, 2]) : 1;
    if (mirror) pose.push('거울');
    if (wide !== 1) pose.push('늘임');
    const by = wide * (mirror ? -1 : 1);
    const def = defs.push({ name: p.name, kind: 'component', ents: wide === 1 ? p.ents : moved(p.ents, ([x, y, z]) => [x / wide, y, z]) }) - 1;
    insts.push({ kind: 'component', def, m: [...m.map((v, j) => (j % 3 ? v : v * by)), (i * 1500) / 25.4, 0, 0, 1] });
  });
  let root: Ents = { insts };
  for (let deep = pick([0, 0, 1, 2]); deep > 0; deep--) {
    pose.push('여러 겹');
    const m = rot();
    root = { insts: [{ kind: 'component', def: defs.push({ name: `묶음${deep}`, kind: 'component', ents: root }) - 1, m: [...m, 3, 4, 5, 1] }] };
  }
  const inch = roll() < 0.3;
  if (inch) pose.push('인치');
  if (digits) pose.push('다섯 자리');
  if (parts.some((p) => p.grooves.length)) pose.push('넓은 면 홈');
  return { m: { defs, root, options: [['UnitsOptions', [['LengthUnit', { i32: inch ? 0 : 2 }]]]] }, parts, inch, tol: digits ? 0.03 : 0.012, pose };
}
