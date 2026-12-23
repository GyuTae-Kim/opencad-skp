/**
 * 565차: 재단 배치 — 판 부품을 원판에 앉힌다(순수 셈, DOM 없음). 「판 부품」 탭이 쓴다. 길이는 모두 mm이다.
 *
 * - 묶음: 두께(차이 0.1 mm까지)와 넓은 두 면의 재질이 같은 부품끼리 같은 원판에 앉힌다.
 *   566차: 묶음마다 원판의 길이·폭과 돌려도 되는지를 따로 줄 수 있다(주지 않은 것은 모두의 값). 톱날 폭과 가장자리 여유는 하나다.
 * - 끝까지 자르는 재단(톱): 부품을 감싸는 네모를 빈 네모의 왼쪽 아래 모퉁이에 두고, 남은 자리를 한쪽 끝에서 다른 쪽 끝까지 가는 두 번의 자르기로 나눈다. 나눈 자리마다 되풀이하므로
 *   늘 끝까지 자를 수 있는 배치가 된다. 자를 때마다 톱날 폭만큼 없어진다. 가장자리 여유는 원판 네 변에서 먼저 뺀다.
 * - 결: 원판의 길이 방향이 결이고 부품의 긴 쪽을 거기에 맞춘다. turn이면 90° 돌려도 된다. 568차: 줄마다 따로 정할 수 있다(정하지 않은 줄은 묶음의 것).
 * - 고르기: 빈 네모에 드는 것 가운데 가장 긴 것과 가장 넓은 것만 견준다. 고르는 법 셋 × 나누는 법 셋으로 앉혀 장수가 가장 적은 것을, 같으면 마지막 장을 덜 쓴 것을 남긴다.
 *   돌려도 되면 돌리지 않는 배치와 모두 돌린 배치(566차 — 폭이 길이보다 긴 원판에서 똑같은 부품이 바둑판보다 많이 들던 것)도 함께 해 본다(어림이라 돌린 배치가 더 들 때가 있다 — 돌려도 되게 했다고 장수가 늘지 않는다). 어림이라 더 적은 장수가 있을 수 있다.
 *   돌려도 되는 줄이 일부뿐이면 그 줄만 돌린다. 그때도 아무것도 돌리지 않는 배치를 늘 해 보고, 바로 앞의 배치가 지금 조건에도 맞고 장수가 더 적으면 그것을 쓰므로, 부품을 하나씩 풀어 주었다고 장수가 늘지 않는다.
 *   묶음의 원판이 모두의 원판보다 크면 모두의 원판만큼 먼저 잘라 낸 배치도 해 본다(566차 — 큰 원판을 주었다고 장수가 늘지 않는다). 모두의 원판 자체를 바꿔 다시 앉힐 때는
 *   큰 원판이 한 장 더 드는 일이 드물게 있다(작은 무작위 600개 가운데 길이를 60 mm 늘려 아홉 개).
 * - 셈의 양: 빈 네모마다 한 번만 찾고(부품은 줄기만 하므로 한 번 비면 끝까지 빈다) 찾기는 종류 수의 로그라, 부품 수의 제곱으로 늘지 않는다. 부르는 쪽이 멈출 수 있게 조금씩 셈한다.
 */
import type { PlateRow } from '../app/protocol';

export interface NestBoard {
  /** 원판의 길이(결 방향)와 폭 */
  length: number;
  width: number;
  /** 부품을 90° 돌려도 된다 */
  turn: boolean;
}
export interface NestSetup extends NestBoard {
  kerf: number;
  trim: number;
}
/** 566차: 같은 원판에 앉힐 줄들. key: 두께(0.1 mm까지)와 재질 이름 — 다시 찾아도 같다 */
export interface NestLot {
  key: string;
  rows: number[];
  thick: number;
  mats: string[];
}
/** 앉힌 부품 하나: 원판의 왼쪽 아래에서 부품을 감싸는 네모의 왼쪽 아래까지, 그 네모의 가로·세로 */
export interface NestPiece {
  /** 목록의 줄(0부터) */
  row: number;
  x: number;
  y: number;
  dx: number;
  dy: number;
  turned: boolean;
}
export interface NestSheet {
  pieces: NestPiece[];
  /** 자르는 차례대로의 줄(두 끝). 가장자리 여유를 잘라 내는 것은 넣지 않는다 */
  cuts: [x0: number, y0: number, x1: number, y1: number][];
  /** 부품을 감싸는 네모들의 넓이 */
  area: number;
}
export interface NestGroup {
  thick: number;
  mats: string[];
  board: NestBoard;
  sheets: NestSheet[];
  /** 다른 줄과 앞뒤 재질이 뒤바뀐 줄: 같은 재질이 위로 오게 뒤집어 놓는다 */
  over: Set<number>;
}
/** 앉히지 못한 줄. big: 원판의 쓸 수 있는 자리보다 크다, grain: 돌리면 들지만 결을 지켜야 한다 */
export interface NestLeft {
  row: number;
  count: number;
  why: 'big' | 'grain';
  board: NestBoard;
}
export interface NestPlan {
  setup: NestSetup;
  /** 566차: 원판을 따로 준 묶음이 있다 */
  own: boolean;
  groups: NestGroup[];
  left: NestLeft[];
  sheets: number;
  /** 앉힌 부품 수 */
  count: number;
  /** 앉힌 네모의 넓이 / 원판의 넓이 */
  share: number;
}

/** 치수는 0.001 mm로 반올림한 것이라 딱 맞는 것이 끝자리 때문에 밀려나지 않게 넘겨 볼 거리(mm) */
const SLACK = 0.02;
const fits = (part: number, room: number): boolean => part <= room + SLACK;
/** 같은 두께로 볼 차이(mm) */
const SAME = 0.1001;
/** 이만큼 앉힐 때마다 부르는 쪽에 돌려준다 */
const STEP = 256;

/** 두 값을 가진 것들에서 「앞 값이 k에 들고 뒤 값이 v에 드는 것 가운데 앞 값이 가장 큰 것」을 로그로 찾는다(앞 값 차례의 나무에 뒤 값의 최솟값) */
class Fits {
  private readonly ids: number[];
  private readonly low: Float64Array;
  private readonly leaves: number;
  private readonly at: number[] = [];
  /** on: 찾을 것(없으면 모두) */
  constructor(
    private readonly key: readonly number[],
    other: readonly number[],
    on: (id: number) => boolean = () => true,
  ) {
    this.ids = key.map((_, i) => i).sort((a, b) => key[a]! - key[b]! || other[a]! - other[b]! || b - a);
    // 끝 잎 하나는 비워 둔다(오른쪽 끝을 가리킬 자리)
    this.leaves = 2 ** Math.ceil(Math.log2(key.length + 1));
    this.low = new Float64Array(2 * this.leaves).fill(Infinity);
    this.ids.forEach((id, k) => {
      this.at[id] = this.leaves + k;
      this.low[this.leaves + k] = on(id) ? other[id]! : Infinity;
    });
    for (let i = this.leaves - 1; i > 0; i--) this.low[i] = Math.min(this.low[2 * i]!, this.low[2 * i + 1]!);
  }
  last(k: number, v: number): number {
    const { ids, key, low, leaves } = this;
    let [a, b] = [0, ids.length];
    while (a < b) {
      const m = (a + b) >> 1;
      if (fits(key[ids[m]!]!, k)) a = m + 1;
      else b = m;
    }
    // r: 볼 자리의 오른쪽 끝(넣지 않음). 홀수면 바로 왼쪽 마디가 통째로 안에 든다
    for (let r = leaves + a; r > 1; r >>= 1)
      if (r & 1 && fits(low[r - 1]!, v)) {
        let i = r - 1;
        while (i < leaves) i = fits(low[2 * i + 1]!, v) ? 2 * i + 1 : 2 * i;
        return ids[i - leaves]!;
      }
    return -1;
  }
  drop(id: number): void {
    let i = this.at[id]!;
    this.low[i] = Infinity;
    for (i >>= 1; i > 0; i >>= 1) this.low[i] = Math.min(this.low[2 * i]!, this.low[2 * i + 1]!);
  }
}

interface Kind {
  row: number;
  l: number;
  w: number;
  n: number;
  /** 돌려야만 원판에 드는 줄이나 모두 돌려 보는 배치의 줄: l과 w를 바꿔 담았다 */
  over: boolean;
  /** 돌려도 된다(568차 — 줄마다) */
  free: boolean;
}
type Room = [x: number, y: number, w: number, h: number];
/** 돌려도 되고 그 자리에 들면 돌려 놓은 것 */
const swapped = (k: Kind, [long, wide]: readonly [number, number]): Kind => (k.free && fits(k.w, long) && fits(k.l, wide) ? { ...k, l: k.w, w: k.l, over: !k.over } : k);
/** 가장자리 여유를 뺀 자리의 길이와 폭 */
export const usable = (b: Pick<NestBoard, 'length' | 'width'>, { trim }: Pick<NestSetup, 'trim'>): [number, number] => [b.length - 2 * trim, b.width - 2 * trim];
/** 고르는 법(값이 큰 것): 넓은 것 · 한쪽이 꼭 맞는 것 · 긴 것. 값이 같으면 넓은 것 */
const PICKS: readonly ((dx: number, dy: number, w: number, h: number) => number)[] = [(dx, dy) => dx * dy, (dx, dy, w, h) => -Math.min(w - dx, h - dy), (dx, dy) => Math.max(dx, dy)];
/** 나누는 법: 가로로 먼저 · 세로로 먼저 · 더 넓은 자리가 남는 쪽으로 */
const RULES = [0, 1, 2] as const;

/** 한 묶음을 한 가지 법으로 앉힌다. turn: 돌려도 되는 줄은 놓을 때마다 돌린 것도 견준다. 모든 것이 빈 원판에 든다는 것은 미리 봤다. part: 원판에서 먼저 잘라 내어 앉힐 자리의 길이와 폭(가장자리 여유를 뺀 것) */
function* fill(kinds: readonly Kind[], s: NestSetup, turn: boolean, pick: (typeof PICKS)[number], rule: (typeof RULES)[number], part?: readonly [number, number]): Generator<void, NestSheet[]> {
  const [length, width] = usable(s, s);
  const [l, w] = part ?? [length, width];
  const first: NestSheet['cuts'] = [
    ...(length - l > SLACK ? [[s.trim + l, s.trim, s.trim + l, s.trim + width] as [number, number, number, number]] : []),
    ...(width - w > SLACK ? [[s.trim, s.trim + w, s.trim + l, s.trim + w] as [number, number, number, number]] : []),
  ];
  const n = kinds.map((k) => k.n);
  let rest = n.reduce((a, b) => a + b, 0);
  const [L, W] = [kinds.map((k) => k.l), kinds.map((k) => k.w)];
  const [long, wide] = [new Fits(L, W), new Fits(W, L)];
  // 돌린 것으로 찾을 나무: 모두 돌려도 되면 같은 나무로 찾는다
  const few = turn && kinds.some((k) => !k.free);
  const [long2, wide2] = few ? [new Fits(L, W, (i) => kinds[i]!.free), new Fits(W, L, (i) => kinds[i]!.free)] : [long, wide];
  const sheets: NestSheet[] = [];
  let seen = 0;
  while (rest) {
    const sheet: NestSheet = { pieces: [], cuts: [...first], area: 0 };
    const rooms: Room[] = [[s.trim, s.trim, l, w]];
    for (let room = rooms.pop(); room; room = rooms.pop()) {
      const [x, y, w, h] = room;
      if (++seen % STEP === 0) yield;
      let best = -1, turned = false, most = -Infinity, area = 0;
      const see = (i: number, over: boolean): void => {
        if (i < 0) return;
        const [dx, dy] = over ? [W[i]!, L[i]!] : [L[i]!, W[i]!];
        const v = pick(dx, dy, w, h);
        if (v > most || (v === most && dx * dy > area)) [best, turned, most, area] = [i, over, v, dx * dy];
      };
      see(long.last(w, h), false);
      see(wide.last(h, w), false);
      if (turn) {
        see(long2.last(h, w), true);
        see(wide2.last(w, h), true);
      }
      if (best < 0) continue;
      const [dx, dy] = turned ? [W[best]!, L[best]!] : [L[best]!, W[best]!];
      sheet.pieces.push({ row: kinds[best]!.row, x, y, dx, dy, turned: turned !== kinds[best]!.over });
      sheet.area += dx * dy;
      rest--;
      if (!--n[best]!) {
        for (const t of few ? [long, wide, long2, wide2] : [long, wide]) t.drop(best);
      }
      // 남은 자리: 먼저 자르는 쪽이 끝에서 끝까지 간다
      const [right, up] = [w - dx - s.kerf, h - dy - s.kerf];
      const area2 = (a: number, b: number): number => Math.max(0, a) * Math.max(0, b);
      const across = rule === 2 ? Math.max(area2(w, up), area2(right, dy)) >= Math.max(area2(right, h), area2(dx, up)) : rule === 0;
      const next: Room[] = across ? [[x + dx + s.kerf, y, right, dy], [x, y + dy + s.kerf, w, up]] : [[x, y + dy + s.kerf, dx, up], [x + dx + s.kerf, y, right, h]];
      const level = (to: number): void => void (h - dy > SLACK && sheet.cuts.push([x, y + dy, x + to, y + dy]));
      const upright = (to: number): void => void (w - dx > SLACK && sheet.cuts.push([x + dx, y, x + dx, y + to]));
      if (across) {
        level(w);
        upright(dy);
      } else {
        upright(h);
        level(dx);
      }
      // 넓은 자리부터 채운다(나중에 넣은 것을 먼저 꺼낸다)
      next.sort((a, b) => area2(a[2], a[3]) - area2(b[2], b[3]));
      for (const r of next) if (r[2] > SLACK && r[3] > SLACK) rooms.push(r);
    }
    if (!sheet.pieces.length) throw new Error('빈 원판에도 들지 않는 부품이 있습니다');
    sheets.push(sheet);
  }
  return sheets;
}

/** 목록의 줄들 → 같은 원판에 앉힐 묶음들(첫 줄의 차례로) */
export function nestLots(rows: readonly Pick<PlateRow, 'size' | 'mats'>[]): NestLot[] {
  // 재질이 같은 줄끼리(앞뒤가 뒤바뀐 것도), 그 안에서 두께가 같은 것끼리
  const by = new Map<string, number[]>();
  rows.forEach((r, i) => {
    const key = JSON.stringify([...r.mats].sort((a, b) => (a < b ? -1 : a > b ? 1 : 0)));
    const l = by.get(key);
    if (l) l.push(i);
    else by.set(key, [i]);
  });
  const lots: NestLot[] = [];
  for (const [mats, list] of by) {
    let lot: number[] = [];
    const put = (): void => {
      const top = rows[lot[0]!]!.size[2];
      lot.sort((a, b) => a - b);
      const { size, mats: names } = rows[lot[0]!]!;
      lots.push({ key: `${top.toFixed(1)}|${mats}`, rows: lot, thick: size[2], mats: names });
      lot = [];
    };
    for (const i of [...list].sort((a, b) => rows[b]!.size[2] - rows[a]!.size[2] || a - b)) {
      if (lot.length && rows[lot[0]!]!.size[2] - rows[i]!.size[2] > SAME) put();
      lot.push(i);
    }
    put();
  }
  return lots.sort((a, b) => a.rows[0]! - b.rows[0]!);
}

/** 568차: 바로 앞의 배치가 지금 조건에도 맞나 — 원판이 같고, 같은 부품이 같은 수로 들었고, 돌린 것은 지금도 돌려도 된다 */
function still(g: NestGroup, was: NestSetup, now: NestSetup, kinds: readonly Kind[]): boolean {
  if (g.board.length !== now.length || g.board.width !== now.width || was.kerf !== now.kerf || was.trim !== now.trim) return false;
  const rest = new Map(kinds.map((k) => [k.row, k.n]));
  const free = new Set(kinds.filter((k) => k.free).map((k) => k.row));
  for (const { pieces } of g.sheets)
    for (const p of pieces) {
      if (p.turned && !free.has(p.row)) return false;
      rest.set(p.row, (rest.get(p.row) ?? 0) - 1);
    }
  return [...rest.values()].every((n) => !n);
}

/** 목록의 줄들 → 배치. own: 묶음의 열쇠마다 따로 준 원판(없는 값은 setup의 것), turns: 줄마다 따로 정한 돌리기(568차 — 없는 줄은 묶음의 것), last: 같은 목록의 바로 앞 배치. 셈을 나눠 하도록 조금씩 돌려준다 */
export function* nestSteps(rows: readonly PlateRow[], setup: NestSetup, own: ReadonlyMap<string, Partial<NestBoard>> = new Map(), turns: ReadonlyMap<number, boolean> = new Map(), last: NestPlan | null = null): Generator<void, NestPlan> {
  const left: NestLeft[] = [];
  const groups: NestGroup[] = [];
  let mine = false;
  for (const { key, rows: lot } of nestLots(rows)) {
    const o = own.get(key);
    const board: NestBoard = { length: o?.length ?? setup.length, width: o?.width ?? setup.width, turn: o?.turn ?? setup.turn };
    mine ||= !!o;
    const [length, width] = usable(board, setup);
    /** 그 자리에 드는 줄. 들지 않는 줄은 out으로 */
    const kindsIn = (long: number, wide: number, out: (row: number, why: NestLeft['why']) => void): Kind[] =>
      lot.flatMap((row): Kind[] => {
        const { size: [l, w], count: n } = rows[row]!;
        const free = turns.get(row) ?? board.turn;
        if (fits(l, long) && fits(w, wide)) return [{ row, l, w, n, over: false, free }];
        const grain = fits(w, long) && fits(l, wide);
        if (grain && free) return [{ row, l: w, w: l, n, over: true, free }];
        out(row, grain ? 'grain' : 'big');
        return [];
      });
    const kinds = kindsIn(length, width, (row, why) => left.push({ row, count: rows[row]!.count, why, board }));
    if (!kinds.length) continue;
    const ways: [Kind[], (readonly [number, number])?][] = [[kinds]];
    // 모두의 원판보다 큰 원판이면 모두의 원판만큼만 쓰는 배치도
    const part = usable(setup, setup);
    if (part[0] <= length && part[1] <= width && (part[0] < length || part[1] < width)) {
      const same = kindsIn(...part, () => undefined);
      if (same.length === kinds.length) ways.push([same, part]);
    }
    let best: NestSheet[] | null = null;
    for (const [list, from] of ways)
      for (const turn of kinds.some((k) => k.free) ? ['no', 'all', 'mix'] : ['no'])
        for (const pick of PICKS)
          for (const rule of RULES) {
            const made: NestSheet[] = yield* fill(turn === 'all' ? list.map((k) => swapped(k, from ?? [length, width])) : list, { ...setup, ...board }, turn === 'mix', pick, rule, from);
            if (!best || made.length < best.length || (!from && made.length === best.length && made[made.length - 1]!.area < best[best.length - 1]!.area - 1)) best = made;
          }
    // 한 줄은 한 묶음에만 든다
    const before = last?.groups.find((g) => kinds.some((k) => k.row === g.sheets[0]!.pieces[0]!.row));
    if (before && before.sheets.length < best!.length && still(before, last!.setup, { ...setup, ...board }, kinds)) best = before.sheets;
    // 앞뒤 재질이 다른 판: 위로 올 재질은 깎을 홈이 있는 부품이 많은 쪽, 없으면 첫 줄의 것
    const faces = (i: number): string => JSON.stringify(rows[i]!.mats);
    const votes = new Map<string, number>();
    for (const { row, n } of kinds) votes.set(faces(row), (votes.get(faces(row)) ?? 0) + (rows[row]!.depths.length ? n : 0));
    const [top] = [...votes].sort((a, b) => b[1] - a[1])[0]!;
    const lead = kinds.find((k) => faces(k.row) === top)!.row;
    groups.push({ thick: rows[lead]!.size[2], mats: rows[lead]!.mats, board, sheets: best!, over: new Set(kinds.filter((k) => faces(k.row) !== top).map((k) => k.row)) });
  }
  const all = groups.flatMap((g) => g.sheets);
  return {
    setup,
    own: mine,
    groups,
    left: left.sort((a, b) => a.row - b.row),
    sheets: all.length,
    count: all.reduce((n, s) => n + s.pieces.length, 0),
    share: all.length ? all.reduce((n, s) => n + s.area, 0) / groups.reduce((n, { board: b, sheets }) => n + sheets.length * b.length * b.width, 0) : 0,
  };
}
