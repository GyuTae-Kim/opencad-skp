/**
 * 562차: 앞 판과 견주기의 주석(글·치수·단면 평면·안내선)과 장면. 짝지은 묶음(compare.ts) 안에서 견주므로 그룹만 옮긴 것은 안쪽 주석의 줄이 되지 않는다. 길이는 인치.
 *
 * 짝을 짓는 차례: 같은 글이 같은 자리에 → 영구 번호 → 같은 자리(글만 고친 것) → 같은 글이 양쪽에 하나씩만 남음(옮긴 것). 그 밖은 빠짐과 더해짐이다.
 * 자리는 형상과 같이 TOL(0.1 mm) 안이면 같다. 글꼴과 색은 화면이 쓰는 것끼리 견준다(564차 — comparelooks.ts). 572차부터 화면에 보이는 지시선과 화살표, 치수 글을 놓는 법도 본다.
 * 장면은 이름과 카메라, 숨긴 태그와 564차부터 그림자·그리기 축·켜진 단면·스타일(comparelooks.ts)을 본다. 카메라는 화면에 같은 그림이 나오면 같은 것이다(눈과 보는 방향 — 원근에서 대상점의 거리는 그림을 바꾸지 않는다).
 */
import { sameFont, type NoteLook, type PageLooks } from './comparelooks';
import { CMP, type CmpBlind, type CmpRow } from './comparetypes';
import { Grid, MM, point, TOL, type M4 } from './grid';
import { FLAG_HIDDEN, type SkpCamera, type SkpDimension, type SkpEntities, type SkpModel, type SkpPage, type SkpSectionPlane, type SkpText } from './model';

type V3 = [number, number, number];
type Row = Omit<CmpRow, 'nodes'>;
const sub = (a: ArrayLike<number>, b: ArrayLike<number>): V3 => [a[0]! - b[0]!, a[1]! - b[1]!, a[2]! - b[2]!];
const plus = (a: ArrayLike<number>, b: ArrayLike<number>, t = 1): V3 => [a[0]! + b[0]! * t, a[1]! + b[1]! * t, a[2]! + b[2]! * t];
const dot = (a: ArrayLike<number>, b: ArrayLike<number>): number => a[0]! * b[0]! + a[1]! * b[1]! + a[2]! * b[2]!;
const len = (a: ArrayLike<number>): number => Math.hypot(a[0]!, a[1]!, a[2]!);
const unit = (a: ArrayLike<number>): V3 => {
  const l = len(a) || 1;
  return [a[0]! / l, a[1]! / l, a[2]! / l];
};
/** 두 방향이 벌어진 각(라디안, 부호를 보지 않으면 90°까지) */
const angle = (a: V3, b: V3, both = false): number => {
  const c: V3 = [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  return Math.atan2(len(c), both ? Math.abs(dot(a, b)) : dot(a, b));
};
/** 같은 방향으로 볼 각(라디안, 0.06°): 소수 셋째 자리로 반올림해 적은 단위 벡터까지 */
const SAME_TURN = 1e-3;

export interface Note {
  kind: 'text' | 'dim' | 'section' | 'guide';
  /** 서로 짝이 될 수 있는 것끼리의 갈래(치수의 종류, 끝없는 안내선, 화면에 붙은 글) */
  sort: string;
  name: string;
  pid: number;
  layer: number | undefined;
  flags: number;
  /** 자기 좌표의 점들(짝지을 때는 앞 판 틀로 옮긴 at) */
  pts: V3[];
  at: V3[];
  /** 끝없는 선의 방향이나 평면의 법선 */
  way?: V3;
  /** 치수가 잰 값(인치) */
  value?: number;
  /** 564차: 화면이 쓰는 글꼴·색(글·치수, 572차부터 지시선·화살표·글을 놓는 법) · 파일의 단면 평면 */
  look?: NoteLook;
  plane?: SkpSectionPlane;
}

/** 묶음의 주석. f: 이 묶음의 좌표 → 앞 판의 좌표(그대로면 null). look: 글·치수의 글꼴·색·지시선·화살표 */
export function notesOf(e: SkpEntities, f: M4 | null, look?: (n: SkpText | SkpDimension) => NoteLook): Note[] {
  const out: Note[] = [];
  const add = (n: Omit<Note, 'pid' | 'at' | 'way'> & { way?: V3 }, pid: number | undefined): void => {
    const way = n.way && f ? unit([0, 1, 2].map((r) => f[r]! * n.way![0] + f[4 + r]! * n.way![1] + f[8 + r]! * n.way![2]) as V3) : n.way;
    out.push({ ...n, pid: pid ?? 0, at: f && n.sort !== 'screen' ? n.pts.map((p) => point(f, ...p)) : n.pts, ...(way ? { way } : {}) });
  };
  for (const t of e.texts ?? []) {
    const { layer, flags, point: p } = t;
    const own = look ? { look: look(t) } : {};
    // 화면 글은 화면 비율(0~1)의 자리 — 0.001이 TOL이 되게 늘려 같은 격자에서 찾는다
    if (p) add({ kind: 'text', sort: 'at', name: t.text, layer, flags, ...own, pts: t.leader ? [[...p] as V3, plus(p, t.leader)] : [[...p] as V3] }, t.pid);
    else add({ kind: 'text', sort: 'screen', name: t.text, layer, flags, ...own, pts: [[(t.screen?.[0] ?? 0) * 1000 * TOL, (t.screen?.[1] ?? 0) * 1000 * TOL, 0]] }, t.pid);
  }
  for (const d of e.dimensions ?? []) {
    const { layer, flags, kind } = d;
    const own = look ? { look: look(d) } : {};
    const name = /^\s*(?:<>)?\s*$/.test(d.text) ? '' : d.text;
    if (d.start && d.end) add({ kind: 'dim', sort: kind, name, layer, flags, ...own, pts: [[...d.start] as V3, [...d.end] as V3, plus(d.start, d.offset ?? [0, 0, 0]), plus(d.end, d.offset ?? [0, 0, 0])], value: d.measureAxis ? Math.abs(dot(sub(d.end, d.start), d.measureAxis)) : len(sub(d.end, d.start)) }, d.pid);
    else if (d.center && d.arcPoint) add({ kind: 'dim', sort: kind, name, layer, flags, ...own, pts: [[...d.arcPoint] as V3, [...d.center] as V3, [...(d.attach ?? d.arcPoint)] as V3], value: len(sub(d.arcPoint, d.center)) * (kind === 'diameter' ? 2 : 1) }, d.pid);
  }
  for (const s of e.sections ?? []) {
    const n = unit(s.plane);
    // 법선은 단위 벡터로 적혀 있다 — 반올림으로 길이가 조금 다르면 거리는 적힌 그대로 읽는다
    const l = len(s.plane);
    const d = Math.abs(l - 1) < 2e-3 ? s.plane[3] : s.plane[3] / (l || 1);
    add({ kind: 'section', sort: '', name: titleOf(s), layer: s.layer, flags: s.flags, plane: s, pts: [n.map((v) => -v * d) as V3], way: n }, s.pid);
  }
  for (const g of e.guides ?? []) {
    const { layer, flags } = g;
    if (g.kind === 'line' && !(g.start && g.end)) add({ kind: 'guide', sort: 'line', name: '', layer, flags, pts: [[...g.point] as V3], way: unit(g.direction ?? [1, 0, 0]) }, g.pid);
    else add({ kind: 'guide', sort: g.kind === 'line' ? 'ends' : 'point', name: '', layer, flags, pts: g.kind === 'line' ? [[...g.start!] as V3, [...g.end!] as V3] : [[...g.point] as V3, [...(g.start ?? g.point)] as V3] }, g.pid);
  }
  return out;
}
export const titleOf = (s: SkpSectionPlane): string => s.name || s.symbol;

/** 평면이 원점에서 떨어진 거리(법선 쪽) */
const depth = (n: Note): number => dot(n.at[0]!, n.way!);
/** 끝없는 선에서 원점에 가장 가까운 점 */
const foot = (n: Note): V3 => plus(n.at[0]!, n.way!, -dot(n.at[0]!, n.way!));
/** 자리가 같은가 */
function still(a: Note, b: Note): boolean {
  if (a.at.length !== b.at.length) return false;
  if (!a.way || !b.way) {
    const same = (l: V3[]): boolean => l.every((p, i) => len(sub(p, b.at[i]!)) <= TOL);
    // 두 끝을 바꿔 적은 선분은 같은 것이다
    return same(a.at) || (a.sort === 'ends' && same([a.at[1]!, a.at[0]!]));
  }
  if (angle(a.way, b.way, a.kind === 'guide') > SAME_TURN) return false;
  return a.kind === 'section' ? Math.abs(depth(b) - depth(a)) <= TOL + 1e-6 * Math.abs(depth(a)) : off(a, b) <= TOL + 2e-5 * len(sub(b.at[0]!, a.at[0]!));
}
/** 끝없는 선 a에서 b의 점까지 */
function off(a: Note, b: Note): number {
  const d = sub(b.at[0]!, a.at[0]!);
  return len(plus(d, a.way!, -dot(d, a.way!)));
}

/** 주석끼리 짝짓기. ids: 두 파일이 영구 번호를 함께 쓴다 */
export function pairNotes(A: readonly Note[], B: readonly Note[], ids: boolean): [Note | null, Note | null][] {
  const out: [Note | null, Note | null][] = [];
  if (!A.length || !B.length) return [...A.map((a) => [a, null] as [Note, null]), ...B.map((b) => [null, b] as [null, Note])];
  const used = new Set<Note>();
  const join = (a: Note, b: Note): void => {
    used.add(a).add(b);
    out.push([a, b]);
  };
  const sort = (n: Note): string => `${n.kind} ${n.sort}`;
  /** 글과 자리가 똑같은 것은 한 뭉치로 찾는다 — 한 자리에 아주 많이 겹쳐도 찾기가 제곱으로 늘지 않는다 */
  interface Bunch {
    list: Note[];
    n: number;
  }
  const bunches = (l: readonly Note[]): Bunch[] => {
    const by = new Map<string, Bunch>();
    for (const x of l) {
      if (used.has(x)) continue;
      const key = `${sort(x)} ${x.at.join(' ')} ${x.way?.join(' ') ?? ''} ${x.name}`;
      const g = by.get(key);
      if (g) g.list.push(x);
      else by.set(key, { list: [x], n: 0 });
    }
    return [...by.values()];
  };
  /** 자리로: name이면 글도 같아야 한다. spot: 찾기에 쓰는 점 */
  const place = (name: boolean, spot: (n: Note) => V3 | null): void => {
    const spots = new Map<string, { g: Grid; list: Bunch[] }>();
    const key = (n: Note): string => (name ? `${sort(n)} ${n.name}` : sort(n));
    for (const b of bunches(B)) {
      const at = spot(b.list[0]!);
      if (!at) continue;
      let s = spots.get(key(b.list[0]!));
      if (!s) spots.set(key(b.list[0]!), (s = { g: new Grid(), list: [] }));
      s.g.add(...at);
      s.list.push(b);
    }
    for (const a of bunches(A)) {
      const s = spots.get(key(a.list[0]!));
      const at = s && spot(a.list[0]!);
      if (!at) continue;
      s.g.each(...at, TOL * (1 + Math.min(8, len(at) * 1e-3)), (i) => {
        const b = s.list[i]!;
        if (a.n < a.list.length && b.n < b.list.length && still(a.list[0]!, b.list[0]!)) while (a.n < a.list.length && b.n < b.list.length) join(a.list[a.n++]!, b.list[b.n++]!);
      });
    }
  };
  /** 열쇠가 양쪽에 하나씩만 있는 것 */
  const only = (key: (n: Note) => string, ok: (a: Note, b: Note) => boolean): void => {
    const [m, n] = [A, B].map((l) => {
      const by = new Map<string, Note | null>();
      for (const x of l) if (!used.has(x) && key(x)) by.set(key(x), by.has(key(x)) ? null : x);
      return by;
    }) as [Map<string, Note | null>, Map<string, Note | null>];
    for (const [k, a] of m) {
      const b = n.get(k);
      if (a && b && ok(a, b)) join(a, b);
    }
  };
  // 평면은 원점에서의 거리로(법선의 반올림이 먼 점을 크게 옮긴다), 끝없는 선은 적힌 점으로 찾고 남으면 원점에 가까운 점으로
  const spot = (n: Note): V3 => (n.kind === 'section' ? [depth(n), 0, 0] : n.at[0]!);
  place(true, spot);
  // 끝을 바꿔 적은 선분
  place(true, (n) => (n.sort === 'line' ? foot(n) : n.sort === 'ends' ? plus(n.at[0]!, sub(n.at[1]!, n.at[0]!), 0.5) : null));
  // 그룹이 없는 모형: 그대로인 주석의 번호가 거의 이어지면 번호를 함께 쓰는 파일이다
  const kept = out.filter(([a, b]) => a!.pid > 0 && b!.pid > 0);
  ids ||= 2 * kept.filter(([a, b]) => a!.pid === b!.pid).length > kept.length;
  // 번호를 함께 쓰지 않는 파일에서는 우연히 같은 번호일 수 있다 — 글이나 한 점이라도 같아야 한다
  only((n) => (n.pid > 0 ? `${sort(n)} ${n.pid}` : ''), (a, b) => ids || (!!a.name && a.name === b.name) || a.at.some((p, i) => !!b.at[i] && len(sub(p, b.at[i]!)) <= TOL));
  place(false, spot);
  only((n) => (n.name ? `${sort(n)} ${n.name}` : ''), () => true);
  for (const a of A) if (!used.has(a)) out.push([a, null]);
  for (const b of B) if (!used.has(b)) out.push([null, b]);
  return out;
}

/** 짝 하나 → 줄(같으면 null). sameMat: 두 재질이 같은 것인가(그 재질의 색이 바뀌었으면 재질의 줄이 말한다) */
export function noteRow(
  a: Note | null,
  b: Note | null,
  tagA: (l: number | undefined) => string,
  tagB: (l: number | undefined) => string,
  now: (tag: string) => string,
  sameMat?: (a: number, b: number) => boolean,
  blind: CmpBlind = {},
): Omit<Row, 'path' | 'placed'> | null {
  const n = (b ?? a)!;
  const r: Omit<Row, 'path' | 'placed'> = { what: a && b ? 0 : b ? CMP.ADDED : CMP.REMOVED, kind: n.kind, name: n.name, def: '' };
  if (!a || !b) {
    if (n.value !== undefined) r.value = [n.value * MM];
    return r;
  }
  if (a.name !== b.name) {
    // 단면은 이름, 글·치수는 적은 글
    r.what |= n.kind === 'section' ? CMP.NAME : CMP.TEXT;
    r[n.kind === 'section' ? 'rename' : 'text'] = [a.name, b.name];
  }
  if (a.value !== undefined && b.value !== undefined && Math.abs(a.value - b.value) > TOL) {
    r.what |= CMP.SIZE;
    r.value = [a.value * MM, b.value * MM];
  }
  if (!still(a, b)) {
    r.what |= CMP.MOVED;
    if (a.way && b.way) {
      const t = angle(a.way, b.way, n.kind === 'guide');
      if (t > SAME_TURN) r.turn = (t * 180) / Math.PI;
      else r.moved = MM * (n.kind === 'section' ? Math.abs(depth(b) - depth(a)) : off(a, b));
    } else if (n.sort !== 'screen') {
      const go = a.at.map((p, i) => sub(b.at[i] ?? b.at[0]!, p));
      const far = go.reduce((x, y) => (len(y) > len(x) ? y : x));
      r.moved = MM * len(far);
      // 모두 같은 만큼 움직였을 때만 방향을 적는다
      if (a.at.length === b.at.length && go.every((d) => len(sub(d, far)) <= 2 * TOL)) r.shift = far.map((v) => v * MM) as V3;
    }
  }
  if (now(tagA(a.layer)) !== tagB(b.layer)) {
    r.what |= CMP.TAG;
    r.tag = [tagA(a.layer), tagB(b.layer)];
  }
  const hid = [a, b].map((x) => (x.flags & FLAG_HIDDEN) !== 0) as [boolean, boolean];
  if (hid[0] !== hid[1]) {
    r.what |= CMP.HIDDEN;
    r.hidden = hid;
  }
  const [p, q] = [a.look ?? {}, b.look ?? {}];
  const same = p.font && q.font ? sameFont(p.font, q.font) : !p.font === !q.font || null;
  if (same === null) blind.font = (blind.font ?? 0) + 1;
  else if (!same) {
    r.what |= CMP.FONT;
    r.font = [p.font!, q.font!];
  }
  if (p.leader !== undefined && q.leader !== undefined && p.leader !== q.leader) {
    r.what |= CMP.MARK;
    r.leader = [p.leader, q.leader];
  }
  for (const [key, bit] of [['arrow', CMP.MARK], ['place', CMP.PLACE]] as const) {
    const [u, v] = [p[key], q[key]];
    // 지시선이 한쪽에만 있으면 그 끝 표시는 견주지 않는다
    if (u === undefined || v === undefined || u === v) continue;
    if (u === null || v === null) blind[key] = (blind[key] ?? 0) + 1;
    else {
      r.what |= bit;
      Object.assign(r, { [key]: [u, v] });
    }
  }
  if (p.mat !== undefined && q.mat !== undefined && sameMat?.(p.mat, q.mat)) return r.what ? r : null;
  if (p.color && q.color) {
    if (p.color !== q.color) {
      r.what |= CMP.COLOR;
      r.color = [p.color, q.color];
    }
  } else if (p.color || q.color) blind.color = (blind.color ?? 0) + 1;
  return r.what ? r : null;
}

/** 주석 하나를 3D에 보일 선분(자기 좌표). box: 든 묶음의 상자 — 끝없는 것의 길이와 글 자리 표시의 크기 */
export function noteLines(n: Note, box: { lo: V3; hi: V3 }): [V3, V3][] {
  const size = len(sub(box.hi, box.lo)) || 10;
  const cross = (p: V3): [V3, V3][] => [0, 1, 2].map((k) => [plus(p, [0, 1, 2].map((i) => (i === k ? -size / 60 : 0))), plus(p, [0, 1, 2].map((i) => (i === k ? size / 60 : 0)))]);
  const [p, q, r, s] = n.pts as [V3, V3, V3, V3];
  if (n.sort === 'screen') return [];
  if (n.kind === 'section') {
    const mid = plus(box.lo, sub(box.hi, box.lo), 0.5);
    const o = plus(mid, n.way!, dot(sub(p, mid), n.way!));
    const e: V3 = Math.abs(n.way![2]) > 0.9 ? [1, 0, 0] : [0, 0, 1];
    const u = unit(plus(e, n.way!, -dot(e, n.way!)));
    const w = n.way!;
    const v: V3 = [w[1] * u[2] - w[2] * u[1], w[2] * u[0] - w[0] * u[2], w[0] * u[1] - w[1] * u[0]];
    const c = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([x, y]) => plus(plus(o, u, (x! * size) / 2), v, (y! * size) / 2));
    return c.map((x, i) => [x, c[(i + 1) % 4]!]);
  }
  if (n.sort === 'line') {
    const mid = plus(box.lo, sub(box.hi, box.lo), 0.5);
    const o = plus(p, n.way!, dot(sub(mid, p), n.way!));
    return [[plus(o, n.way!, -size), plus(o, n.way!, size)]];
  }
  if (n.sort === 'linear') return [[p, r], [r, s], [s, q]];
  if (n.kind === 'dim') return [[q, p], [p, r]];
  return q && len(sub(p, q)) > 0 ? [[p, q], ...(n.sort === 'ends' ? [] : cross(p))] : cross(p);
}

// ───────────────────────── 장면 ─────────────────────────

/** 장면끼리: 이름과 영구 번호가 모두 같은 것 → 이름 → 영구 번호(이름을 바꾼 것 — 번호를 함께 쓰지 않는 파일이면 카메라도 같아야 한다) */
export function pairScenes(A: readonly SkpPage[], B: readonly SkpPage[], ids: boolean): [SkpPage | null, SkpPage | null][] {
  const out: [SkpPage | null, SkpPage | null][] = [];
  const used = new Set<SkpPage>();
  const keys = [(p: SkpPage) => (p.pid ? `${p.pid} ${p.name}` : ''), (p: SkpPage) => p.name, (p: SkpPage) => (p.pid ? String(p.pid) : '')];
  for (const key of keys) {
    const by = new Map<string, SkpPage[]>();
    // 같은 이름이 여럿이면 적힌 차례대로
    for (const b of [...B].reverse()) {
      const k = used.has(b) ? '' : key(b);
      if (!k) continue;
      const l = by.get(k);
      if (l) l.push(b);
      else by.set(k, [b]);
    }
    for (const a of A) {
      const l = used.has(a) || !key(a) ? undefined : by.get(key(a));
      const b = l?.[l.length - 1];
      if (!b || (key === keys[2] && !ids && !sameView(a.camera, b.camera))) continue;
      l!.pop();
      used.add(a).add(b);
      out.push([a, b]);
    }
  }
  for (const a of A) if (!used.has(a)) out.push([a, null]);
  for (const b of B) if (!used.has(b)) out.push([null, b]);
  return out;
}

/** 화면에 같은 그림이 나오는 카메라인가 */
export function sameView(a: SkpCamera | undefined, b: SkpCamera | undefined, f: M4 | null = null): boolean {
  if (!a || !b) return !a === !b;
  if (a.perspective !== b.perspective || a.twoPoint !== b.twoPoint) return false;
  const go = (v: V3): V3 => (f ? sub(point(f, ...v), point(f, 0, 0, 0)) : v);
  const [ea, eb] = [a.eye as V3, f ? point(f, ...(b.eye as V3)) : (b.eye as V3)];
  const [da, db] = [sub(a.target, a.eye), go(sub(b.target, b.eye))];
  const [wa, wb] = [unit(da), unit(db)];
  const up = (u: V3, w: V3): V3 => unit(plus(u, w, -dot(u, w)));
  // 눈의 어림은 보는 거리에 견줘 본다(먼 카메라는 좌표의 끝자리가 거칠다)
  const tol = TOL + 1e-4 * Math.max(len(da), len(db));
  const move = sub(eb, ea);
  // 평행 투영은 보는 방향으로 물러나도 그림이 같다
  if (len(a.perspective ? move : plus(move, wa, -dot(move, wa))) > tol) return false;
  if (angle(wa, wb) > 1e-3 || angle(up(a.up as V3, wa), up(go(b.up as V3), wb)) > 1e-3) return false;
  return a.perspective ? Math.abs((a.fov ?? 0) - (b.fov ?? 0)) <= 0.02 : Math.abs((a.height ?? 0) - (b.height ?? 0)) <= 1e-3 * Math.max(a.height ?? 0, b.height ?? 0);
}

/** 장면이 숨기는 태그 이름(기억하지 않는 장면이면 null) */
function hiddenTags(p: SkpPage, m: SkpModel): Set<string> | null {
  if (!(p.flags & 0x20)) return null;
  const out = new Set<string>();
  const folders = m.tagFolders ?? [];
  const shut = new Set(p.hiddenFolders ?? []);
  const off = (f: number | undefined): boolean => {
    for (let i = f ?? -1, n = 0; i >= 0 && folders[i] && n < 64; i = folders[i]!.parent, n++) if (shut.has(i)) return true;
    return false;
  };
  const list = new Set(p.hiddenTags);
  (m.tags ?? []).forEach((t, i) => (list.has(i) || off(t.folder)) && out.add(t.id === m.defaultLayer ? '' : t.name));
  return out;
}

/** 장면 짝 하나 → 줄(같으면 null). f: 통째로 옮긴 모형이면 지금 → 앞 판 좌표. looks: 그림자·축·켜진 단면·스타일(comparelooks.ts pageLooks) */
export function sceneRow(a: SkpPage | null, b: SkpPage | null, ma: SkpModel, mb: SkpModel, now: (tag: string) => string, f: M4 | null, looks?: PageLooks | null): Row | null {
  const r: Row = { what: a && b ? 0 : b ? CMP.ADDED : CMP.REMOVED, kind: 'scene', name: (b ?? a)!.name, def: '', path: [], placed: 1 };
  if (!a || !b) return r;
  if (a.name !== b.name) {
    r.what |= CMP.NAME;
    r.rename = [a.name, b.name];
  }
  const cam = (p: SkpPage): SkpCamera | undefined => (p.flags & 1 ? p.camera : undefined);
  // 통째로 옮긴 모형: 함께 옮긴 카메라도, 손대지 않은 카메라도 바뀐 것이 아니다
  if (!sameView(cam(a), cam(b), f) && !(f && sameView(cam(a), cam(b)))) r.what |= CMP.VIEW;
  const [x, y] = [hiddenTags(a, ma), hiddenTags(b, mb)];
  if (x && y) {
    // 한쪽 파일에만 있는 태그는 태그가 더해지거나 빠진 것이지 장면이 바뀐 것이 아니다
    const has = (m: SkpModel): Set<string> => new Set((m.tags ?? []).map((t) => (t.id === m.defaultLayer ? '' : t.name)));
    const [ha, hb] = [new Set([...has(ma)].map(now)), has(mb)];
    const was = new Set([...x].map(now));
    const seen = [...was].filter((t) => !y.has(t) && hb.has(t));
    const unseen = [...y].filter((t) => !was.has(t) && ha.has(t));
    if (seen.length || unseen.length) {
      r.what |= CMP.SHOW;
      if (seen.length) r.seen = seen;
      if (unseen.length) r.unseen = unseen;
    }
  }
  for (const [k, bit] of [['shadow', CMP.SHADOW], ['axes', CMP.AXES], ['cut', CMP.CUT], ['style', CMP.STYLE]] as const) {
    const l = looks?.[k].looks;
    if (!l?.length) continue;
    r.what |= bit;
    r.looks = (r.looks ?? []).concat(l);
  }
  return r.what ? r : null;
}
