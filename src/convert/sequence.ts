/**
 * 612차: 원판을 켜는 차례(순수 셈, DOM 없음) — 앉힌 자리(nest.ts)를 톱 앞에서 하나씩 켜는 걸음으로 바꾼다. 걸음마다 어느 조각을, 조기대를 몇 mm로 두고, 어느 변을 대고 켜면 무엇이 나오는지다. 글과 그림은 app/sawview.ts, 화면은 nestview.ts · shopview.ts다. 길이는 모두 mm이다.
 *
 * - 조기대의 치수는 조기대와 톱날 사이에 드는 조각의 크기 그대로다. 톱날 폭은 반대쪽에서만 없어진다
 * - 늘 이미 켠 변(배치도의 왼쪽이나 아래)을 조기대에 댄다. 가장자리 여유가 있으면 먼저 왼쪽과 아래의 여유를 걷어 곧은 변을 만든다(lead). 그때만 반대쪽 변을 댄다
 * - 부품은 두 쪽 모두 조기대로 켠다: 마지막 부품도 반대쪽의 여유를 걷는다. 켜고 남은 크기가 바로 부품인 것은 걷을 것이 없을 때뿐이다
 * - 남는 토막도 부품처럼 떼어 낸다. 가장자리에 붙은 여유까지 걷을지는 고른다(tidy)
 * - 나누는 줄은 자리에서 다시 찾는다. 길이로 켤 것과 폭으로 켤 것 가운데 고른 쪽을 먼저 보고, 톱이 못 하는 켜기면 할 수 있는 쪽을 먼저 본다. auto면 두 가지를 모두 지어 못 하는 켜기 · 조기대를 옮기는 수 · 켜는 수가 적은 것을 쓴다.
 *   끝까지 자를 수 있게 놓인 네모들은 어느 줄로 먼저 나눠도 나머지가 여전히 끝까지 잘리므로, 되돌아가 다시 찾지 않는다
 * - 620차: 그렇게 놓은 것이 조각을 하나씩 끝까지 켤 때보다 많이 옮기면 하나씩 켠다
 * - 조기대를 덜 옮기기: 지금 켤 수 있는 것 가운데 조기대가 그대로인 것을 먼저 켠다. 옮겨야 하면 그 치수로 켤 것이 지금 모두 끝나는 치수를, 없으면 지금 가장 많이 켤 수 있는 치수를 고른다. 같으면 큰 조각부터다
 * - 같은 치수인지는 적히는 자릿수까지로 본다(step): 글이 같으면 옮기지 않고, 글이 다르면 옮긴다
 * - 끝까지 자를 수 없게 놓였으면 짓지 않고 서로 물린 것들을 준다(stuck)
 * - 자르기 시작한 원판은 그때 본 걸음(marks)을 그대로 따라간 다음, 새로 앉힌 자리만 이어서 켠다
 * - 일의 양: 네모의 수의 제곱까지(걸음마다 지금 켤 수 있는 것을 훑는다). 한 장에 든 부품의 수다
 */

/** 왼쪽 · 아래 · 오른쪽 · 위 */
export type Room = readonly [number, number, number, number];
/** 원판에 놓인 네모. part: 부품, gone: 지금은 부품이 없는 자리(이미 잘라 냈거나 못 쓰거나 숨겼다), rest: 남는 토막 */
export interface SawBox {
  what: 'part' | 'gone' | 'rest';
  x: number;
  y: number;
  dx: number;
  dy: number;
}
export interface SawBoard {
  size: readonly [length: number, width: number];
  kerf: number;
  /** 원판의 끝에 남은 엣지 테이프의 두께(재료로 켜는 남은 부품): 그만큼은 걷지 않는다 */
  tape: number;
  boxes: readonly SawBox[];
}
export interface SawRules {
  /** 먼저 볼 쪽. rip: 길이로(줄이 결을 따라감), cross: 폭으로 */
  first: 'auto' | 'rip' | 'cross';
  /** 조기대의 가장 먼 자리와 톱의 가장 긴 켜기(0은 한계 없음) */
  far: number;
  long: number;
  /** 남는 토막의 가장자리 여유까지 걷는다 */
  tidy: boolean;
  /** 적히는 가장 작은 자리(mm) */
  step: number;
}
/** 켜서 나온 것 하나. ids: 든 네모들(없으면 버리는 것), done: 더 켤 것이 없다 */
export interface SawOut {
  room: Room;
  ids: readonly number[];
  done: boolean;
}
export interface SawStep {
  /** 조기대로 재는 쪽. 0: 가로의 크기(줄은 폭 방향), 1: 세로의 크기(줄은 길이 방향) */
  axis: 0 | 1;
  /** 톱날의 왼쪽이나 아래 끝 */
  at: number;
  /** 왼쪽이나 아래 변을 조기대에 댄다(아니면 오른쪽이나 위) */
  low: boolean;
  /** 켤 조각과, 그것을 낸 걸음(−1은 원판). side: 조기대 쪽에 있던 것인가 */
  room: Room;
  from: number;
  side: 'kept' | 'left';
  /** 조기대의 치수와 켤 길이 */
  fence: number;
  long: number;
  /** 조기대를 옮긴다 */
  moved: boolean;
  /** 가장자리를 걷어 곧은 변을 만드는 켜기 */
  lead: boolean;
  /** 조기대가 닿지 않는다 · 톱보다 길다 · 조기대와 톱날 사이가 좁다 */
  far: boolean;
  over: boolean;
  slim: boolean;
  /** 조기대 쪽에 남는 것과 반대쪽에 남는 것(톱밥뿐이면 없다) */
  kept: SawOut;
  left: SawOut | null;
}
export interface SawPlan {
  steps: SawStep[];
  /** 조기대를 옮기는 수(처음 맞추는 것도 센다)와, 조각을 하나씩 끝까지 켤 때의 수 */
  moves: number;
  plain: number;
  /** 이 톱으로 못 하는 켜기의 수 */
  cant: number;
  first: 'rip' | 'cross';
  /** 네모마다 그것이 다 나오는 걸음(켤 것이 없으면 −1) */
  when: number[];
  /** 끝까지 자를 수 없는 네모들 */
  stuck: readonly number[] | null;
}

/** 치수를 맺은 끝자리 때문에 어긋난 것으로 보지 않을 거리(mm) */
const TOL = 0.03;
/** 조기대와 톱날 사이가 이보다 좁으면 손을 대지 말라고 한다(mm — 스스로 정한 값이라 화면에 적는다) */
export const SLIM = 60;
const AXES = { rip: 1, cross: 0 } as const;

interface Cut {
  axis: 0 | 1;
  at: number;
  low: boolean;
  lead: boolean;
}
/** 켤 조각 하나와 거기서 이어지는 것. cuts가 둘이면 어느 것을 먼저 켜도 된다 */
interface Node {
  room: Room;
  ids: readonly number[];
  cuts: Cut[];
  kept: Node | null;
  left: Node | null;
  /** 이 치수 그대로 이어서 켤 수 있는 수 */
  run: number;
}
/** 0.001 mm까지. 7 13/16 in(198.4375 mm)처럼 꼭 반에서 끝나는 크기가 빼고 더한 끝자리에 따라 갈리지 않게 조금 올려 맺는다 */
const fine = (v: number): number => Math.round(1000 * v + 1e-4) / 1000;
const fenceOf = ({ axis, at, low }: Cut, room: Room, kerf: number): number => fine(low ? at - room[axis] : room[axis + 2]! - at - kerf);
const sizeOf = (r: Room, axis: 0 | 1): number => r[axis + 2]! - r[axis];
const areaOf = (r: Room): number => sizeOf(r, 0) * sizeOf(r, 1);
const trimmed = (r: Room, axis: 0 | 1, end: 0 | 2, v: number): Room => { const out = [...r] as [number, number, number, number]; out[axis + end] = v; return out; };
/** 켠 다음의 두 조각 */
const halves = ({ axis, at, low }: Cut, room: Room, kerf: number): [kept: Room, left: Room | null] => {
  const [a, b] = [trimmed(room, axis, 2, at), trimmed(room, axis, 0, at + kerf)];
  const [kept, left] = low ? [a, b] : [b, a];
  return [kept, sizeOf(left, axis) > TOL ? left : null];
};

class Saw {
  constructor(
    private readonly b: SawBoard,
    private readonly r: SawRules,
  ) {}
  private lo(i: number, axis: 0 | 1): number {
    const x = this.b.boxes[i]!;
    return axis ? x.y : x.x;
  }
  private hi(i: number, axis: 0 | 1): number {
    const x = this.b.boxes[i]!;
    return axis ? x.y + x.dy : x.x + x.dx;
  }
  /** 걷지 않는 끝: 원판의 끝에 남은 테이프 */
  private tol(v: number, axis: 0 | 1): number {
    return v < TOL || v > this.b.size[axis] - TOL ? this.b.tape + TOL : TOL;
  }
  key(cut: Cut, room: Room): number {
    return this.keyOf(fenceOf(cut, room, this.b.kerf));
  }
  keyOf(fence: number): number {
    return Math.round(fence / this.r.step);
  }
  flags(cut: Cut, room: Room): Pick<SawStep, 'fence' | 'long' | 'far' | 'over' | 'slim'> {
    const { far, long } = this.r;
    const [fence, by] = [fenceOf(cut, room, this.b.kerf), sizeOf(room, (1 - cut.axis) as 0 | 1)];
    return { fence, long: by, far: far > 0 && fence > far + TOL, over: long > 0 && by > long + TOL, slim: fence < SLIM };
  }
  /** 톱이 할 수 있는 것부터: 0은 할 수 있음, 1은 조기대가 닿지 않아 금을 긋고 켬, 2는 톱보다 김. 가장자리를 걷는 것은 치수가 조금 달라도 되므로 조기대가 닿지 않아도 곧은 자로 켠다 */
  private rank(cut: Cut, room: Room): number {
    const { far, over } = this.flags(cut, room);
    return over ? 2 : far && !cut.lead ? 1 : 0;
  }
  private best(l: readonly Cut[], room: Room): Cut | undefined {
    return l.reduce<Cut | undefined>((a, b) => (a && this.rank(a, room) <= this.rank(b, room) ? a : b), undefined);
  }
  /** 그 조각에서 다음에 켤 것. 더 켤 것이 없으면 빈 목록, 나눌 수 없으면 null */
  next(room: Room, ids: readonly number[], first: 0 | 1): Cut[] | null {
    if (!ids.length) return [];
    const { kerf, boxes } = this.b;
    // 남는 토막뿐이면 가장자리 여유는 고른 때만 걷는다
    const bare = !this.r.tidy && ids.every((i) => boxes[i]!.what === 'rest');
    const axes = [first, (1 - first) as 0 | 1] as const;
    const leads = axes.flatMap((axis): Cut[] => {
      const low = ids.reduce((m, i) => Math.min(m, this.lo(i, axis)), Infinity);
      return !bare && low - room[axis] > this.tol(room[axis], axis) ? [{ axis, at: low - kerf, low: false, lead: true }] : [];
    });
    if (ids.length === 1) {
      const [i] = ids as [number];
      if (leads.length) return [this.best(leads, room)!];
      return bare ? [] : axes.flatMap((axis): Cut[] => (room[axis + 2]! - this.hi(i, axis) > this.tol(room[axis + 2]!, axis) ? [{ axis, at: this.hi(i, axis), low: true, lead: false }] : []));
    }
    // 곧은 변이 없는 쪽으로는 재지 않는다
    const strips = axes.flatMap((axis): Cut[] => {
      if (leads.some((c) => c.axis === axis)) return [];
      const l = [...ids].sort((p, q) => this.lo(p, axis) - this.lo(q, axis));
      let end = -Infinity;
      for (const i of l) {
        if (end > -Infinity && this.lo(i, axis) >= end + kerf - TOL) return [{ axis, at: end, low: true, lead: false }];
        end = Math.max(end, this.hi(i, axis));
      }
      return [];
    });
    // 나란한 것들의 끝이 모두 같으면 나누기 전에 한 번에 걷는다: 나눈 다음 저마다 켜는 것과 치수가 같고 켜는 수만 준다
    const ends = axes.flatMap((axis): Cut[] => {
      const end = ids.reduce((m, i) => Math.max(m, this.hi(i, axis)), -Infinity);
      const own = ids.filter((i) => this.hi(i, axis) > end - TOL && this.lo(i, axis) < room[axis] + TOL);
      return !bare && own.length > 1 && room[axis + 2]! - end > this.tol(room[axis + 2]!, axis) && !leads.some((c) => c.axis === axis) ? [{ axis, at: end, low: true, lead: false }] : [];
    });
    const all = [...leads, ...(strips.length ? ends : []), ...strips];
    // 여유를 걷기만 하고 나눌 수 없는 것도 막힌 것이다
    const best = this.best(all, room);
    return best ? [best] : null;
  }
  /** 든 네모를 두 조각으로 가른다. 톱날이 네모를 지나면 null */
  part(cut: Cut, ids: readonly number[]): [kept: number[], left: number[]] | null {
    const [low, high]: [number[], number[]] = [[], []];
    for (const i of ids) {
      if (this.hi(i, cut.axis) <= cut.at + TOL) low.push(i);
      else if (this.lo(i, cut.axis) >= cut.at + this.b.kerf - TOL) high.push(i);
      else return null;
    }
    return cut.low ? [low, high] : [high, low];
  }
  /** 그 조각에서 이어지는 것을 모두. 막히면 그 네모들 */
  tree(room: Room, ids: readonly number[], first: 0 | 1): Node | { stuck: readonly number[] } {
    const { kerf } = this.b;
    const top: Node = { room, ids, cuts: [], kept: null, left: null, run: 0 };
    const all: Node[] = [];
    for (const todo = [top]; todo.length; ) {
      const n = todo.pop()!;
      const cuts = this.next(n.room, n.ids, first);
      if (!cuts) return { stuck: n.ids };
      n.cuts = cuts;
      all.push(n);
      if (!cuts.length || (n.ids.length === 1 && !cuts[0]!.lead)) continue;
      const [cut] = cuts as [Cut];
      const [a, b] = halves(cut, n.room, kerf);
      const [kept, left] = this.part(cut, n.ids)!;
      const kid = (r: Room | null, own: number[]): Node | null => { if (!r || !own.length) return null; const x: Node = { room: r, ids: own, cuts: [], kept: null, left: null, run: 0 }; todo.push(x); return x; };
      [n.kept, n.left] = [kid(a, kept), kid(b, left)];
    }
    for (const n of all.reverse()) {
      if (!n.cuts.length) continue;
      const key = this.key(n.cuts[0]!, n.room);
      n.run = 1 + this.runs(n.kept, key) + this.runs(n.left, key);
    }
    return top;
  }
  /** 그 치수 그대로 이어서 켤 수 있는 수 */
  runs(n: Node | null, key: number): number {
    if (!n?.cuts.length) return 0;
    return n.kept || n.left ? (this.key(n.cuts[0]!, n.room) === key ? n.run : 0) : n.cuts.filter((c) => this.key(c, n.room) === key).length;
  }
}

/** 지금 켤 수 있는 조각 */
interface Piece {
  node: Node;
  room: Room;
  cuts: Cut[];
  from: number;
  side: SawStep['side'];
}
/** 조각들에서 이어지는 켜기를 차례로 놓는다. steps에 이어 적는다. one: 조각을 하나씩 끝까지(plainMoves의 차례) */
function arrange(saw: Saw, kerf: number, open: Piece[], steps: SawStep[], now: number | null, one = false): void {
  /** 치수마다 아직 켤 것의 수 */
  const left = new Map<number, number>();
  const count = (n: Node | null): void => {
    for (const todo = n ? [n] : []; todo.length; ) {
      const x = todo.pop()!;
      for (const c of x.cuts) { const k = saw.key(c, x.room); left.set(k, (left.get(k) ?? 0) + 1); }
      for (const y of [x.kept, x.left]) if (y) todo.push(y);
    }
  };
  for (const p of open) count(p.node);
  let list = open.filter((p) => p.cuts.length);
  let last: Piece | null = null;
  /** 조기대 없이 켜는 것 */
  const free = (c: Cut, p: Piece): boolean => c.lead && saw.flags(c, p.room).far;
  while (list.length) {
    const all = list.flatMap((p) => p.cuts.map((cut) => ({ p, cut, key: free(cut, p) ? null : saw.key(cut, p.room) })));
    let some = one ? all.slice(0, 1) : all.filter((x) => x.key === null || x.key === now);
    if (!some.length) {
      const by = new Map<number, { run: number; area: number }>();
      for (const { p, key } of all) {
        const x = by.get(key!) ?? { run: 0, area: 0 };
        // 두 쪽을 모두 걷을 조각은 켤 것마다 한 번씩 센다
        by.set(key!, { run: x.run + (p.node.kept || p.node.left ? p.node.run : 1), area: Math.max(x.area, areaOf(p.room)) });
      }
      const best = [...by].map(([key, x]) => ({ key, ...x, over: x.run >= left.get(key)! })).sort((a, b) => Number(b.over) - Number(a.over) || (a.over ? b.area - a.area || b.run - a.run : b.run - a.run || b.area - a.area) || b.key - a.key)[0]!;
      some = all.filter((x) => x.key === best.key);
    }
    // 켜던 조각의 나머지를 이어서, 아니면 큰 조각부터
    const { p, cut, key } = some.find((x) => x.p === last) ?? some.reduce((a, b) => (areaOf(b.p.room) > areaOf(a.p.room) + TOL ? b : a));
    const moved = key !== null && key !== now;
    if (key !== null) now = key;
    left.set(saw.key(cut, p.room), left.get(saw.key(cut, p.room))! - 1);
    const [a, b] = halves(cut, p.room, kerf);
    const no = steps.length;
    const lone = !p.node.kept && !p.node.left;
    const out = (room: Room | null, node: Node | null, side: SawStep['side']): SawOut | null => {
      if (!room) return null;
      // 부품 하나에 남은 두 쪽을 걷는 중이면 같은 조각이 이어진다
      const cuts = lone ? (side === 'kept' ? p.cuts.filter((c) => c !== cut) : []) : (node?.cuts ?? []);
      const ids = lone ? (side === 'kept' ? p.node.ids : []) : (node?.ids ?? []);
      if (cuts.length) {
        const x: Piece = { node: lone ? p.node : node!, room, cuts, from: no, side };
        list.push(x);
        if (side === 'left') last = x;
      }
      return { room, ids, done: ids.length > 0 && !cuts.length };
    };
    list = list.filter((x) => x !== p);
    const rest_ = list.length;
    last = null;
    const kept = out(a, p.node.kept, 'kept')!;
    const rest = out(b, p.node.left, 'left');
    if (one) list = [...list.slice(rest_), ...list.slice(0, rest_)];
    steps.push({ axis: cut.axis, at: cut.at, low: cut.low, room: p.room, from: p.from, side: p.side, ...saw.flags(cut, p.room), moved, lead: cut.lead, kept, left: rest });
  }
}
/** 조각을 하나씩 끝까지 켤 때 조기대를 옮기는 수 */
function plainMoves(saw: Saw, tops: readonly Node[], now: number | null): number {
  let n = 0;
  for (const todo = [...tops].reverse(); todo.length; ) {
    const x = todo.pop()!;
    for (const c of x.cuts) {
      if (c.lead && saw.flags(c, x.room).far) continue;
      const key = saw.key(c, x.room);
      if (key !== now) n++;
      now = key;
    }
    if (x.left) todo.push(x.left);
    if (x.kept) todo.push(x.kept);
  }
  return n;
}

/** 적어 둔 걸음: 걸음마다 [재는 쪽과 대는 변, 톱날의 자리, 그 조각의 가운데(줄 방향), 조기대의 치수]. 치수까지 적는 것은 맺은 자리에서 다시 빼면 끝자리가 달라져, 어제 본 글과 다를 수 있어서다 */
export const MARK = 4;
export const marksOf = ({ steps }: Pick<SawPlan, 'steps'>): number[] => steps.flatMap((s) => [s.axis + (s.low ? 2 : 0) + (s.lead ? 4 : 0), fine(s.at), fine((s.room[1 - s.axis]! + s.room[3 - s.axis]!) / 2), s.fence]);

/** 적어 둔 걸음을 그대로 따라간다. 부품이 없어진 자리를 켜는 걸음도 둔다: 빼면 번호가 밀린다. 지금 자리와 맞지 않으면 null */
function follow(saw: Saw, b: SawBoard, marks: readonly number[]): { steps: SawStep[]; open: { room: Room; ids: readonly number[]; from: number; side: SawStep['side'] }[]; now: number | null } | null {
  let open: { room: Room; ids: readonly number[]; from: number; side: SawStep['side'] }[] = [{ room: [0, 0, ...b.size], ids: b.boxes.map((_, i) => i), from: -1, side: 'kept' }];
  const steps: SawStep[] = [];
  let now: number | null = null;
  if (marks.length % MARK) return null;
  for (let k = 0; k < marks.length; k += MARK) {
    const [how, at, mid, fence] = marks.slice(k, k + MARK) as [number, number, number, number];
    const cut: Cut = { axis: (how & 1) as 0 | 1, at, low: !!(how & 2), lead: !!(how & 4) };
    const other = (1 - cut.axis) as 0 | 1;
    const [v, room] = [cut.low ? at : at + b.kerf, (r: Room): boolean => mid > r[other] && mid < r[other + 2]!];
    const p = open.find((x) => room(x.room) && v > x.room[cut.axis] - TOL && v < x.room[cut.axis + 2]! + TOL && fenceOf(cut, x.room, b.kerf) > 0);
    const own = p && Math.abs(fenceOf(cut, p.room, b.kerf) - fence) < TOL && saw.part(cut, p.ids);
    if (!own) return null;
    const flags = { ...saw.flags(cut, p.room), fence };
    const key = cut.lead && flags.far ? null : saw.keyOf(fence);
    const [a, c] = halves(cut, p.room, b.kerf);
    open = open.filter((x) => x !== p);
    const put = (r: Room | null, ids: readonly number[], side: SawStep['side']): SawOut | null => { if (!r) return null; open.push({ room: r, ids, from: steps.length, side }); return { room: r, ids, done: false }; };
    steps.push({ axis: cut.axis, at, low: cut.low, room: p.room, from: p.from, side: p.side, ...flags, moved: key !== null && key !== now, lead: cut.lead, kept: put(a, own[0], 'kept')!, left: put(c, own[1], 'left') });
    if (key !== null) now = key;
  }
  return { steps, open, now };
}

function orderOf(b: SawBoard, r: SawRules, first: 'rip' | 'cross', marks: readonly number[]): SawPlan {
  const saw = new Saw(b, r);
  const had = marks.length ? follow(saw, b, marks) : null;
  const starts = had?.open ?? [{ room: [0, 0, ...b.size] as Room, ids: b.boxes.map((_, i) => i), from: -1, side: 'kept' as const }];
  const steps = had?.steps ?? [];
  const when = b.boxes.map(() => -1);
  const pieces: Piece[] = [];
  const stop = (stuck: readonly number[]): SawPlan => ({ steps: [], moves: 0, plain: 0, cant: 0, first, when, stuck });
  for (const x of starts) {
    const node = saw.tree(x.room, x.ids, AXES[first]);
    if ('stuck' in node) return stop(node.stuck);
    pieces.push({ node, room: x.room, cuts: node.cuts, from: x.from, side: x.side });
  }
  // 따라간 걸음에서 이미 다 나온 것
  for (const p of pieces) if (!p.cuts.length && p.node.ids.length && p.from >= 0) { const s = steps[p.from]!; s[p.side] = { ...s[p.side]!, done: true }; }
  const before = had ? steps.reduce((n, s) => n + Number(s.moved), 0) : 0;
  // 따라간 원판도 처음부터 하나씩 켰을 때와 견준다
  const whole = had && saw.tree([0, 0, ...b.size], b.boxes.map((_, i) => i), AXES[first]);
  const plain = whole && !('stuck' in whole) ? plainMoves(saw, [whole], null) : before + plainMoves(saw, pieces.map((p) => p.node), had?.now ?? null);
  // 620차: 지금 가장 많이 켤 치수부터 고른 것이 드물게는 하나씩 끝까지 켜는 것보다 많이 옮긴다(9 대 8). 그러면 하나씩 켠다
  const known = steps.length;
  arrange(saw, b.kerf, pieces, steps, had?.now ?? null);
  if (steps.slice(known).reduce((n, s) => n + Number(s.moved), 0) > plainMoves(saw, pieces.map((p) => p.node), had?.now ?? null)) {
    steps.length = known;
    arrange(saw, b.kerf, pieces, steps, had?.now ?? null, true);
  }
  steps.forEach((s, k) => { for (const o of [s.kept, s.left]) if (o?.done) for (const i of o.ids) when[i] = k; });
  return { steps, moves: steps.reduce((n, s) => n + Number(s.moved), 0), plain, cant: steps.filter((s) => s.over || (s.far && !s.lead)).length, first, when, stuck: null };
}
/** 켜는 차례. marks: 자르기 시작한 원판에 적어 둔 걸음 */
export function sawOrder(b: SawBoard, r: SawRules, marks: readonly number[] = []): SawPlan {
  if (r.first !== 'auto') return orderOf(b, r, r.first, marks);
  const [rip, cross] = (['rip', 'cross'] as const).map((first) => orderOf(b, r, first, marks)) as [SawPlan, SawPlan];
  const worse = [rip.cant - cross.cant, rip.moves - cross.moves, rip.steps.length - cross.steps.length].find((v) => v) ?? 0;
  return !rip.stuck && worse > 0 ? cross : rip;
}
