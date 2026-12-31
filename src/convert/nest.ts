/**
 * 565차: 재단 배치 — 판 부품을 원판에 앉힌다(순수 셈, DOM 없음). 「판 부품」 탭이 쓴다. 길이는 모두 mm이다.
 *
 * - 묶음: 두께(차이 0.1 mm까지)와 넓은 두 면의 재질이 같은 부품끼리 같은 원판에 앉힌다.
 *   566차: 묶음마다 원판의 길이·폭과 돌려도 되는지를 따로 줄 수 있다(주지 않은 것은 모두의 값). 569차: 톱날 폭과 가장자리 여유도 — 원판이 다르면 톱과 가장자리의 상태도 다르다.
 * - 끝까지 자르는 재단(톱): 부품을 감싸는 네모를 빈 네모의 왼쪽 아래 모퉁이에 두고, 남은 자리를 한쪽 끝에서 다른 쪽 끝까지 가는 두 번의 자르기로 나눈다. 나눈 자리마다 되풀이하므로
 *   늘 끝까지 자를 수 있는 배치가 된다. 자를 때마다 톱날 폭만큼 없어진다. 가장자리 여유는 원판 네 변에서 먼저 뺀다.
 * - 결: 원판의 길이 방향이 결이고 부품의 긴 쪽을 거기에 맞춘다. turn이면 90° 돌려도 된다. 568차: 줄마다 따로 정할 수 있다(정하지 않은 줄은 묶음의 것).
 * - 고르기: 빈 네모에 드는 것 가운데 가장 긴 것과 가장 넓은 것만 견준다. 고르는 법 셋 × 나누는 법 셋으로 앉혀 장수가 가장 적은 것을, 같으면 마지막 장을 덜 쓴 것을 남긴다.
 *   돌려도 되면 돌리지 않는 배치와 모두 돌린 배치(566차 — 폭이 길이보다 긴 원판에서 똑같은 부품이 바둑판보다 많이 들던 것)도 함께 해 본다(어림이라 돌린 배치가 더 들 때가 있다 — 돌려도 되게 했다고 장수가 늘지 않는다). 어림이라 더 적은 장수가 있을 수 있다.
 *   돌려도 되는 줄이 일부뿐이면 그 줄만 돌린다. 그때도 아무것도 돌리지 않는 배치를 늘 해 보고, 바로 앞의 배치가 지금 조건에도 맞고 장수가 더 적으면 그것을 쓰므로, 부품을 하나씩 풀어 주었다고 장수가 늘지 않는다.
 *   묶음의 원판이 모두의 원판보다 크면 모두의 원판만큼 먼저 잘라 낸 배치도 해 본다(566차 — 큰 원판을 주었다고 장수가 늘지 않는다). 모두의 원판 자체를 바꿔 다시 앉힐 때는
 *   큰 원판이 한 장 더 드는 일이 드물게 있다(작은 무작위 600개 가운데 길이를 60 mm 늘려 아홉 개).
 * - 569차: 남은 토막: 묶음마다 가진 토막의 크기와 장수를 주면 그 토막부터 앉히고 모자라는 만큼만 새 원판을 쓴다. 끝까지 자르기·톱날·가장자리 여유·결·돌리기는 원판과 같은 규칙이다(토막도 네 변에서 여유를 뺀다).
 *   토막이 끼면 새 원판에 남는 것들의 어림이 달라져 장수가 도리어 늘 수 있다. 그래서 토막 없이 앉힌 배치와, 토막을 하나씩 빼고 앉힌 배치들도 함께 해 보고 새 원판이 가장 적은 것을 고른다(같으면 토막을 더 채운 것).
 *   그래도 새 원판을 더 줄일 수 있어 보이면(넓이로 셈한 하한) 장마다 법을 바꿔 가며 정해진 수만큼 더 해 본다(MIX). 토막마다 어울리는 부품이 다른 꼴에서 새 원판이 준다(작은 무작위 300개의 새 원판 655 → 646장쯤).
 *   토막을 하나 더 주었을 때 새 원판이 늘지 않게 바로 앞의 배치도 견준다(568차와 같은 규칙).
 *   원판에는 들지 않아도 토막에 드는 부품은 토막에 앉힌다. 토막을 주지 않은 묶음은 이 셈을 하지 않는다 — 배치가 전과 한 글자도 다르지 않다.
 * - 570차: 자르고 남는 토막: 아무 부품도 들지 않은 채 끝난 빈 네모를 장마다 남긴다(rest). 그림의 자르는 줄대로 자르면 그대로 떨어져 나오는 네모라 톱날 폭과 가장자리 여유가 이미 빠져 있고, 가로가 결 방향이다.
 *   배치를 고르는 데는 쓰지 않는다(전과 같은 배치다). 다시 쓸 만한 것(OFFCUT)만 추리는 것은 offcutsOf다.
 * - 595차: 남은 부품도 토막이다. 어디가 성한지를 네모 하나로 주면(room) 그 안에만 앉히고 가장자리 여유는 빼지 않는다. 자르는 줄은 판의 끝에서 끝까지로 적는다: 성한 네모의 왼쪽과 아래를 먼저 켜고,
 *   오른쪽과 위는 부품이 그 끝까지 차 있을 때만 켠다(아니면 부품을 자르는 줄이 못 쓰는 데까지 지나간다)
 * - 602차: 자르기 시작한 원판은 셈하지 않는다. 적어 둔 자리(app/laid.ts)를 그대로 장으로 만들어 새로 앉힌 것과 합치고(NestSheet.laid), 번호도 적어 둔 것을 쓴다. 굳은 것이 없으면 배치와 번호는 전과 같다
 * - 609차: 여러 현장의 부품을 함께 앉힌다(poolSteps). 현장마다 따로 앉힌 배치를 늘 후보로 넣어 그보다 장수가 많아지지 않는다. 급한 현장을 먼저 앉히거나 현장마다 이어서 앉힐 때는
 *   앞에서 앉힌 장의 남는 네모(rest)를 토막처럼 먼저 채운다: 그 네모는 이미 끝까지 자르는 줄로 떨어져 나온 것이라, 그 안을 또 끝까지 잘라도 온 장이 끝까지 자르는 배치다
 * - 611차: 무늬를 이을 묶음은 덩이 하나로 앉힌 다음 그 판들로 푼다(match.ts). 여기서는 돌리지 않는 부품 하나일 뿐이다
 * - 셈의 양: 빈 네모마다 한 번만 찾고(부품은 줄기만 하므로 한 번 비면 끝까지 빈다) 찾기는 종류 수의 로그라, 부품 수의 제곱으로 늘지 않는다. 부르는 쪽이 멈출 수 있게 조금씩 셈한다.
 */
import type { PlateRow } from '../app/protocol';
import type { Matched } from './match';

export interface NestBoard {
  /** 원판의 길이(결 방향)와 폭 */
  length: number;
  width: number;
  /** 부품을 90° 돌려도 된다 */
  turn: boolean;
  /** 569차: 묶음에 따로 준 톱날 폭과 가장자리 여유(없으면 모두의 값) */
  kerf?: number;
  trim?: number;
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
  /** 611차: 무늬를 이은 묶음의 것(match.ts). 이 판은 어느 부품인지와 뒤집고 돌린 것까지 정해져 있다 */
  match?: Matched;
}
/** 569차: 먼저 쓸 남은 토막(length가 결 방향)과 가진 장수 */
export interface NestScrap {
  length: number;
  width: number;
  count: number;
  /** 595차: 남은 부품이면 그 이름(어느 것인지)과, 성한 네모(왼쪽 아래에서의 자리와 길이 · 폭). tape: 네모의 둘레에서 뺀 엣지 테이프의 가장 두꺼운 것 */
  part?: string;
  tape?: number;
  room?: readonly [x: number, y: number, length: number, width: number];
  /** 613차: 굳은 장의 자리면 그 장의 톱날 폭. 지금 톱날보다 넓으면 이만큼 띄운다: 그 장의 켜는 차례는 처음의 톱날로 셈한다 */
  kerf?: number;
}
/** 602차: 적어 둔 배치에서 지금 부품이 없는 자리. no: 거기 있던 부품의 번호. gone — cut: 이미 잘라 냈다(그 부품은 지금 설계에 없다), bad: 잘못 잘라 못 쓴다, free: 자르지 않은 채 부품만 없어졌다. 없으면 숨긴 부품의 자리다 */
export interface NestPlace {
  no: number;
  x: number;
  y: number;
  dx: number;
  dy: number;
  gone?: 'cut' | 'free' | 'bad';
}
/** 602차: 적어 둔 배치에서 온 장: 그때의 원판과 톱날, 뒤집어 놓은 줄, 쓸 수 없는 자리와 빈 자리 */
export interface NestLaid {
  board: Pick<NestSetup, 'length' | 'width' | 'kerf' | 'trim'>;
  over: ReadonlySet<number>;
  used: NestPlace[];
  free: NestPlace[];
  /** 재료로 켠 남은 부품이면 그 번호와 든 가구, 켰다고 기억했나 */
  from?: { no: number; unit?: number; burnt?: true };
}
export interface NestSheet {
  /** 602차: 장의 번호(굳은 장이 있을 때만. 없으면 차례대로다)와, 사람이 굳히거나 푼 것 */
  no?: number;
  hand?: 'on' | 'off';
  laid?: NestLaid;
  /** 612차: 자르기 시작할 때 본 켜는 차례(sequence.ts marksOf). 굳은 장은 이것을 그대로 따라간다 */
  saw?: readonly number[];
  /** 569차: 새 원판이 아니라 남은 토막이면 그 크기 */
  scrap?: Omit<NestScrap, 'count'>;
  pieces: NestPiece[];
  /** 자르는 차례대로의 줄(두 끝). 가장자리 여유를 잘라 내는 것은 넣지 않는다 */
  cuts: [x0: number, y0: number, x1: number, y1: number][];
  /** 부품을 감싸는 네모들의 넓이 */
  area: number;
  /** 570차: 자르고 남는 네모(원판의 왼쪽 아래에서의 자리와 가로·세로). 가로가 결 방향이다 */
  rest: Room[];
}
export interface NestGroup {
  /** 602차: 묶음의 열쇠(NestLot.key) */
  key?: string;
  thick: number;
  mats: string[];
  board: NestBoard;
  sheets: NestSheet[];
  /** 다른 줄과 앞뒤 재질이 뒤바뀐 줄: 같은 재질이 위로 오게 뒤집어 놓는다 */
  over: Set<number>;
}
/** 615차: 그 줄을 어떻게 놓나. true: 90° 돌려도 된다, false: 긴 쪽이 결, cross: 짧은 쪽이 결(늘 돌려 놓는다) */
export type Turn = boolean | 'cross';
/** 사람이 줄마다 고른 것. 1: 돌려도 됨, 0: 결을 지킴, 2: 다른 쪽이 결(긴 쪽이 결이던 것은 짧은 쪽, 짧은 쪽이 결이던 것은 긴 쪽) */
export type TurnPick = '1' | '0' | '2';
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
  /** 토막까지 센 장수 */
  sheets: number;
  /** 569차: 그 가운데 남은 토막(하나도 쓰지 않았으면 없다) */
  scraps?: number;
  /** 앉힌 부품 수 */
  count: number;
  /** 앉힌 네모의 넓이 / 원판(쓴 토막도)의 넓이 */
  share: number;
}

/** 치수는 0.001 mm로 반올림한 것이라 딱 맞는 것이 끝자리 때문에 밀려나지 않게 넘겨 볼 거리(mm) */
const SLACK = 0.02;
const fits = (part: number, room: number): boolean => part <= room + SLACK;
/** 604차: 원판의 쓸 수 있는 자리에 들지 않으면 그 까닭(만들기 전 점검도 쓴다) */
export const misfit = ([a, b]: readonly number[], [long, wide]: readonly number[], turn: Turn): NestLeft['why'] | null => { const [l, w] = turn === 'cross' ? [b, a] : [a, b]; return fits(l!, long!) && fits(w!, wide!) ? null : fits(w!, long!) && fits(l!, wide!) ? (turn === true ? null : 'grain') : 'big'; };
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
  /** 돌려야만 원판에 드는 줄이나 모두 돌려 보는 배치의 줄: l과 w를 바꿔 담았다. 615차: 돌려도 되지 않는데(free가 아닌데) 바꿔 담은 것은 짧은 쪽이 결인 줄이다 */
  over: boolean;
  /** 돌려도 된다(568차 — 줄마다) */
  free: boolean;
  /** 569차: 원판에는 들지 않고 토막에만 든다 */
  odd?: true;
}
type Room = [x: number, y: number, w: number, h: number];
/** 돌려도 되고 그 자리에 들면 돌려 놓은 것 */
const swapped = (k: Kind, [long, wide]: readonly [number, number]): Kind => (k.free && fits(k.w, long) && fits(k.l, wide) ? { ...k, l: k.w, w: k.l, over: !k.over } : k);
/** 570차: 다시 쓸 만한 토막으로 치는 짧은 쪽과 긴 쪽(mm 모형은 100 · 300 mm, 인치 모형은 4 · 12 in — 스스로 정한 값이라 화면에 적는다) */
export const OFFCUT = { mm: [100, 300], in: [4, 12] } as const;
/** 자르고 남는 네모 가운데 다시 쓸 만한 것(mm), 넓은 것부터 */
export function offcutsOf({ rest, laid }: Pick<NestSheet, 'rest' | 'laid'>, unit: 'mm' | 'in'): { x: number; y: number; length: number; width: number }[] {
  const [short, long] = OFFCUT[unit].map((v) => v * (unit === 'in' ? 25.4 : 1)) as [number, number];
  return [...rest, ...(laid?.free ?? []).map((p): Room => [p.x, p.y, p.dx, p.dy])]
    .filter(([, , w, h]) => fits(short, Math.min(w, h)) && fits(long, Math.max(w, h)))
    .map(([x, y, length, width]) => ({ x, y, length, width }))
    .sort((a, b) => b.length * b.width - a.length * a.width || a.x - b.x || a.y - b.y);
}
/** 가장자리 여유를 뺀 자리의 길이와 폭 */
export const usable = (b: Pick<NestBoard, 'length' | 'width'>, { trim }: Pick<NestSetup, 'trim'>): [number, number] => [b.length - 2 * trim, b.width - 2 * trim];
/** 앉힐 수 있는 자리: 원판과 토막은 가장자리 여유를 뺀 것, 남은 부품은 성한 네모 */
const roomIn = (b: Pick<NestScrap, 'length' | 'width' | 'room'>, s: Pick<NestSetup, 'trim'>): Room => (b.room ? [...b.room] : [s.trim, s.trim, ...usable(b, s)]);
/** 같은 갈래의 토막인가 */
const alike = (a: Omit<NestScrap, 'count'>, b: Omit<NestScrap, 'count'>): boolean => a.length === b.length && a.width === b.width && a.part === b.part;
/** 595차: 성한 네모 안에서 자른 줄들을 남은 부품의 끝에서 끝까지로. 톱날은 줄의 오른쪽과 위로 지나간다(왼쪽과 아래에 톱날 폭이 들지 않는 얇은 끝은 부품의 변에 적는다). 엣지 테이프뿐인 끝은 켜지 않는다 */
function across({ length: L, width: W, tape = 0 }: Omit<NestScrap, 'count'>, [x, y, l, w]: Room, { pieces, cuts }: { pieces: readonly Pick<NestPiece, 'x' | 'y' | 'dx' | 'dy'>[]; cuts: NestSheet['cuts'] }, kerf: number): NestSheet['cuts'] {
  const [right, top] = [x + l, y + w];
  // 그 끝까지 찬 부품이 있으면 거기도 켜야 한다
  const cut = (v: number): boolean => v > tape + SLACK;
  const r = cut(L - right) && pieces.some((p) => p.x + p.dx > right - SLACK);
  const t = cut(W - top) && pieces.some((p) => p.y + p.dy > top - SLACK);
  const [left, base] = [cut(x), cut(y)];
  const [x0, y0, x1, y1] = [left ? x : 0, base ? y : 0, r ? right : L, t ? top : W];
  const out: NestSheet['cuts'] = [];
  const edge = (v: number): number => (v > kerf + SLACK ? v - kerf : v);
  if (left) out.push([edge(x), 0, edge(x), W]);
  if (r) out.push([right, 0, right, W]);
  if (base) out.push([x0, edge(y), x1, edge(y)]);
  if (t) out.push([x0, top, x1, top]);
  const end = (v: number, from: number, to: number, lo: number, hi: number): number => (Math.abs(v - from) < SLACK / 2 ? lo : Math.abs(v - to) < SLACK / 2 ? hi : v);
  for (const [a, b, c, d] of cuts) out.push([end(a, x, right, x0, x1), end(b, y, top, y0, y1), end(c, x, right, x0, x1), end(d, y, top, y0, y1)]);
  return out;
}
/** 622차: 남은 부품 하나에 바로 앉힌 것(app/remakejob.ts)의 자르는 줄. 배치에서 앉힌 것과 같은 꼴이다 */
export const crossed = (b: Omit<NestScrap, 'count'> & { room: Room | readonly [number, number, number, number] }, pieces: readonly Pick<NestPiece, 'x' | 'y' | 'dx' | 'dy'>[], cuts: NestSheet['cuts'], kerf: number): NestSheet['cuts'] => across(b, [...b.room] as Room, { pieces, cuts }, kerf);
/** 고르는 법(값이 큰 것): 넓은 것 · 한쪽이 꼭 맞는 것 · 긴 것. 값이 같으면 넓은 것 */
const PICKS: readonly ((dx: number, dy: number, w: number, h: number) => number)[] = [(dx, dy) => dx * dy, (dx, dy, w, h) => -Math.min(w - dx, h - dy), (dx, dy) => Math.max(dx, dy)];
/** 나누는 법: 가로로 먼저 · 세로로 먼저 · 더 넓은 자리가 남는 쪽으로 */
const RULES = [0, 1, 2] as const;

/** 고르는 법과 나누는 법 */
type Way = readonly [pick: (typeof PICKS)[number], rule: (typeof RULES)[number]];
const WAYS: readonly Way[] = PICKS.flatMap((pick) => RULES.map((rule): Way => [pick, rule]));

/** 한 묶음을 앉힌다. way: 다음 장을 어떤 법으로(장마다 부른다). turn: 돌려도 되는 줄은 놓을 때마다 돌린 것도 견준다. 모든 것이 빈 원판에 든다는 것은 미리 봤다. part: 원판에서 먼저 잘라 내어 앉힐 자리의 길이와 폭(가장자리 여유를 뺀 것). stock: 원판보다 먼저 쓸 토막(이 차례로) */
function* fill(kinds: readonly Kind[], s: NestSetup, turn: boolean, way: () => Way, part?: readonly [number, number], stock: readonly NestScrap[] = []): Generator<void, NestSheet[]> {
  const [length, width] = usable(s, s);
  const [l, w] = part ?? [length, width];
  const first: NestSheet['cuts'] = [
    ...(length - l > SLACK ? [[s.trim + l, s.trim, s.trim + l, s.trim + width] as [number, number, number, number]] : []),
    ...(width - w > SLACK ? [[s.trim, s.trim + w, s.trim + l, s.trim + w] as [number, number, number, number]] : []),
  ];
  // 먼저 잘라 낸 몫도 톱날 폭을 빼면 남는 네모다
  const spare: Room[] = ([[s.trim + l + s.kerf, s.trim, length - l - s.kerf, width], [s.trim, s.trim + w + s.kerf, l, width - w - s.kerf]] as Room[]).filter((r) => r[2] > SLACK && r[3] > SLACK);
  const n = kinds.map((k) => k.n);
  let rest = n.reduce((a, b) => a + b, 0);
  const [L, W] = [kinds.map((k) => k.l), kinds.map((k) => k.w)];
  const [long, wide] = [new Fits(L, W), new Fits(W, L)];
  // 돌린 것으로 찾을 나무: 모두 돌려도 되면 같은 나무로 찾는다
  const few = turn && kinds.some((k) => !k.free);
  const [long2, wide2] = few ? [new Fits(L, W, (i) => kinds[i]!.free), new Fits(W, L, (i) => kinds[i]!.free)] : [long, wide];
  const sheets: NestSheet[] = [];
  let seen = 0;
  /** 한 장을 채운다. from: 앉힐 자리 */
  function* one(from: Room, sheet: NestSheet): Generator<void, void> {
    const [pick, rule] = way();
    const kerf = Math.max(s.kerf, sheet.scrap?.kerf ?? 0);
    const rooms: Room[] = [from];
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
      if (best < 0) {
        sheet.rest.push(room);
        continue;
      }
      const [dx, dy] = turned ? [W[best]!, L[best]!] : [L[best]!, W[best]!];
      sheet.pieces.push({ row: kinds[best]!.row, x, y, dx, dy, turned: turned !== kinds[best]!.over });
      sheet.area += dx * dy;
      rest--;
      if (!--n[best]!) {
        for (const t of few ? [long, wide, long2, wide2] : [long, wide]) t.drop(best);
      }
      // 남은 자리: 먼저 자르는 쪽이 끝에서 끝까지 간다
      const [right, up] = [w - dx - kerf, h - dy - kerf];
      const area2 = (a: number, b: number): number => Math.max(0, a) * Math.max(0, b);
      const across = rule === 2 ? Math.max(area2(w, up), area2(right, dy)) >= Math.max(area2(right, h), area2(dx, up)) : rule === 0;
      const next: Room[] = across ? [[x + dx + kerf, y, right, dy], [x, y + dy + kerf, w, up]] : [[x, y + dy + kerf, dx, up], [x + dx + kerf, y, right, h]];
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
  }
  for (const { count, ...scrap } of stock)
    for (let i = 0; i < count && rest; i++) {
      const sheet: NestSheet = { scrap, pieces: [], cuts: [], area: 0, rest: [] };
      yield* one(roomIn(scrap, s), sheet);
      if (scrap.room) sheet.cuts = across(scrap, roomIn(scrap, s), sheet, s.kerf);
      // 빈 토막에 드는 것이 없으면 같은 토막에는 끝까지 없다
      if (!sheet.pieces.length) break;
      sheets.push(sheet);
    }
  if (stock.length)
    for (const [i, k] of kinds.entries())
      if (k.odd && n[i]) {
        rest -= n[i]!;
        for (const t of few ? [long, wide, long2, wide2] : [long, wide]) t.drop(i);
      }
  while (rest) {
    const sheet: NestSheet = { pieces: [], cuts: [...first], area: 0, rest: [...spare] };
    yield* one([s.trim, s.trim, l, w], sheet);
    if (!sheet.pieces.length) throw new Error('빈 원판에도 들지 않는 부품이 있습니다');
    sheets.push(sheet);
  }
  return sheets;
}

/** 목록의 줄들 → 같은 원판에 앉힐 묶음들(첫 줄의 차례로) */
export function nestLots(rows: readonly Pick<PlateRow, 'size' | 'mats' | 'bar' | 'lot'>[]): NestLot[] {
  // 재질이 같은 줄끼리(앞뒤가 뒤바뀐 것도), 그 안에서 두께가 같은 것끼리
  const by = new Map<string, number[]>();
  rows.forEach((r, i) => {
    // 579차: 각재는 판에서 켜지 않는다(원재 길이로 따로 자른다 — lengths.ts)
    if (r.bar) return;
    const key = JSON.stringify([...r.mats].sort((a, b) => (a < b ? -1 : a > b ? 1 : 0))) + (r.lot ?? '');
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

/** 602차: 그 장의 크기(토막이나, 굳은 때의 원판이나, 묶음의 원판)와 뒤집어 놓은 줄 */
export const sizeOf = ({ board }: Pick<NestGroup, 'board'>, { scrap, laid }: Pick<NestSheet, 'scrap' | 'laid'>): Pick<NestBoard, 'length' | 'width'> => scrap ?? laid?.board ?? board;
export const overOf = ({ over }: Pick<NestGroup, 'over'>, { laid }: Pick<NestSheet, 'laid'>): ReadonlySet<number> => laid?.over ?? over;
/** 611차: 그 판을 뒤집어 놓았나. 무늬를 이은 것은 판마다 정해져 있고, 나머지는 줄마다다 */
export const isOver = (over: ReadonlySet<number>, { row, match }: Pick<NestPiece, 'row' | 'match'>): boolean => match?.over ?? over.has(row);
/** 602차: 모든 장을 번호의 차례로. g: 묶음의 차례 */
export function ordered({ groups }: Pick<NestPlan, 'groups'>): { group: NestGroup; g: number; sheet: NestSheet; no: number }[] {
  let k = 0;
  const all = groups.flatMap((group, g) => group.sheets.map((sheet) => ({ group, g, sheet, no: sheet.no ?? ++k })));
  return all.some((x) => x.sheet.no !== undefined) ? all.sort((a, b) => a.no - b.no) : all;
}
/** 장과 부품의 수, 쓴 넓이의 몫 */
export function totals(groups: readonly NestGroup[]): Pick<NestPlan, 'sheets' | 'scraps' | 'count' | 'share'> {
  const all = groups.flatMap((g) => g.sheets);
  const used = all.length - freshOf(all);
  return {
    sheets: all.length,
    ...(used ? { scraps: used } : {}),
    count: all.reduce((n, s) => n + s.pieces.length, 0),
    share: all.length ? all.reduce((n, s) => n + s.area, 0) / groups.reduce((n, g) => n + g.sheets.reduce((m, s) => { const b = sizeOf(g, s); return m + b.length * b.width; }, 0), 0) : 0,
  };
}
/** 새 원판의 수 */
export const freshOf = (sheets: readonly NestSheet[]): number => sheets.reduce((n, s) => n + (s.scrap ? 0 : 1), 0);

/** 토막을 빼고 앉혀 보는 갈래의 수: 부품이 많으면 줄인다(부품 수 × 갈래의 수가 이쯤을 넘지 않게) */
const TRIES = 64;
const WORK = 30000;
/** 609차: 앞에서 앉힌 장의 남는 네모만 채울 때. 현장마다 되풀이하므로 적게 해 본다 */
const BRIEF = 2000;
/** 장마다 법을 바꿔 앉혀 보는 수(갈래의 수에 곱한다) */
const MIX = 16;
/** 늘 같은 차례의 난수(mulberry32): n보다 작은 정수 */
function dice(): (n: number) => number {
  let a = 569;
  return (n) => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return Math.floor((((t ^ (t >>> 14)) >>> 0) / 4294967296) * n);
  };
}
/** 배치가 얼마나 나은가: 원판에 들지 않는 부품 가운데 앉히지 못한 수 · 새 원판의 수(작은 것이 낫다) · 토막에 앉힌 넓이(큰 것) · 마지막 새 원판에 앉힌 넓이 · 쓴 토막의 수(작은 것) */
function scoreOf(sheets: readonly NestSheet[], kinds: readonly Kind[]): number[] {
  const odd = new Map(kinds.flatMap((k): [number, number][] => (k.odd ? [[k.row, k.n]] : [])));
  let [area, scraps, left] = [0, 0, 0];
  for (const s of sheets)
    if (s.scrap) {
      scraps++;
      area += s.area;
      if (odd.size) for (const p of s.pieces) if (odd.has(p.row)) odd.set(p.row, odd.get(p.row)! - 1);
    }
  for (const n of odd.values()) left += n;
  return [left, sheets.length - scraps, -area, sheets.length > scraps ? sheets[sheets.length - 1]!.area : 0, scraps];
}
/** a가 b보다 나은가. 넓이는 1 mm² 안이면 같다 */
function better(a: readonly number[], b: readonly number[], first = a.length): boolean {
  for (let i = 0; i < first; i++) if (Math.abs(a[i]! - b[i]!) > (i === 2 || i === 3 ? 1 : 0)) return a[i]! < b[i]!;
  return false;
}
/** 가진 토막의 장수들에서 하나씩 뺀 갈래 most개까지(적게 뺀 것부터, 같은 갈래는 한 번만. 모두 뺀 것은 토막 없는 배치라 넣지 않는다) */
function* fewer(counts: readonly number[], most: number): Generator<readonly number[], void> {
  const line: [number[], number][] = [[[...counts], 0]];
  for (const [now, from] of line) {
    if (now.some((c) => c)) yield now;
    for (let j = from; j < now.length && line.length <= most; j++) if (now[j]) line.push([now.map((c, i) => (i === j ? c - 1 : c)), j]);
  }
}

/** 569차: 토막부터 앉힌다. base: 토막 없이 앉힌 배치. 새 원판이 그보다 많아지는 배치는 고르지 않는다 */
function* onScraps(ways: readonly [Kind[], (readonly [number, number])?][], stock: readonly NestScrap[], s: NestSetup, base: NestSheet[]): Generator<void, NestSheet[]> {
  const kinds = ways[0]![0];
  const total = kinds.reduce((n, k) => n + k.n, 0);
  const size = (b: Pick<NestScrap, 'length' | 'width' | 'room'>): number => { const [, , l, w] = roomIn(b, s); return l * w; };
  let [best, most] = [base, scoreOf(base, kinds)];
  // 넓이로 보아 이보다 적은 새 원판으로는 앉힐 수 없다
  const need = kinds.reduce((n, k) => n + (k.odd ? 0 : k.n * k.l * k.w), 0) - stock.reduce((n, b) => n + b.count * size(b), 0);
  const least = Math.max(0, Math.ceil(need / size(s) - 1e-3));
  const turns = ways.map(([k]) => (k.some((x) => x.free) ? ['no', 'all', 'mix'] : ['no']));
  function* go(j: number, turn: string, way: () => Way, list: readonly NestScrap[]): Generator<void, void> {
    const [k, from] = ways[j]!;
    const made: NestSheet[] = yield* fill(turn === 'all' ? k.map((x) => swapped(x, from ?? usable(s, s))) : k, s, turn === 'mix', way, from, list);
    const score = scoreOf(made, kinds);
    if (score[1]! <= base.length && better(score, most)) [best, most] = [made, score];
  }
  const tries = stock.every((b) => b.part?.startsWith('^')) ? Math.max(1, Math.min(TRIES, Math.floor(BRIEF / total))) : Math.max(4, Math.min(TRIES, Math.floor(WORK / total)));
  const lists: NestScrap[][] = [];
  const done = (): boolean => !most[0] && most[1]! <= least;
  for (const counts of fewer(stock.map((b) => b.count), tries)) {
    const has = stock.flatMap((b, i) => (counts[i] ? [{ ...b, count: counts[i]! }] : []));
    // 큰 토막부터, 작은 토막부터
    const both = has.length > 1 ? [has, [...has].reverse()] : [has];
    for (const list of both) {
      lists.push(list);
      for (const j of ways.keys()) for (const turn of turns[j]!) for (const way of WAYS) yield* go(j, turn, () => way, list);
    }
    if (done()) return best;
  }
  // 장마다 법을 바꿔 가며 더 찾는다(한 가지 법으로는 토막마다 다른 부품이 어울리는 꼴을 놓친다). 차례가 정해져 있어 같은 것을 넣으면 늘 같은 배치다
  const roll = dice();
  for (let t = 0; t < MIX * tries && !done(); t++) {
    const j = roll(ways.length);
    yield* go(j, turns[j]![roll(turns[j]!.length)]!, () => WAYS[roll(WAYS.length)]!, lists[Math.min(roll(lists.length), roll(lists.length))]!);
  }
  return best;
}

/** 568차: 바로 앞의 배치가 지금 조건에도 맞나 — 원판이 같고, 같은 부품이 같은 수로 들었고, 돌린 것은 지금도 돌려도 된다. 569차: 쓴 토막은 지금도 그만큼 있다 */
function still({ board, sheets }: NestGroup, setup: NestSetup, now: NestSetup, kinds: readonly Kind[], stock: readonly NestScrap[]): boolean {
  const was = { ...setup, ...board };
  if (was.length !== now.length || was.width !== now.width || was.kerf !== now.kerf || was.trim !== now.trim) return false;
  const rest = new Map(kinds.map((k) => [k.row, k.n]));
  const of = new Map(kinds.map((k) => [k.row, k]));
  const have = stock.map((b) => b.count);
  for (const { pieces, scrap } of sheets) {
    if (scrap) {
      const i = stock.findIndex((b) => alike(b, scrap));
      if (i < 0 || --have[i]! < 0) return false;
    }
    for (const p of pieces) {
      const k = of.get(p.row);
      if (!k || (!k.free && p.turned !== k.over)) return false;
      rest.set(p.row, (rest.get(p.row) ?? 0) - 1);
    }
  }
  // 원판에 들지 않는 부품은 앉히지 못한 것이 있을 수 있다
  const odd = new Set(kinds.filter((k) => k.odd).map((k) => k.row));
  return [...rest].every(([row, n]) => (odd.has(row) ? n >= 0 : !n));
}

/** 목록의 줄들 → 배치. own: 묶음의 열쇠마다 따로 준 원판(없는 값은 setup의 것), turns: 줄마다 따로 정한 돌리기(568차 — 없는 줄은 묶음의 것), last: 같은 목록의 바로 앞 배치(595차: 견줄 배치가 여럿이면 모두), scraps: 묶음의 열쇠마다 먼저 쓸 토막(569차). 셈을 나눠 하도록 조금씩 돌려준다 */
export function* nestSteps(rows: readonly PlateRow[], setup: NestSetup, own: ReadonlyMap<string, Partial<NestBoard>> = new Map(), turns: ReadonlyMap<number, Turn> = new Map(), last: NestPlan | readonly (NestPlan | null)[] | null = null, scraps: ReadonlyMap<string, readonly NestScrap[]> = new Map()): Generator<void, NestPlan> {
  const left: NestLeft[] = [];
  const groups: NestGroup[] = [];
  let mine = false;
  for (const { key, rows: every } of nestLots(rows)) {
    // 578차: 앉힐 개수가 0인 줄은 번호만 지킨다
    const lot = every.filter((row) => rows[row]!.count);
    if (!lot.length) continue;
    const o = own.get(key);
    const board: NestBoard = { length: o?.length ?? setup.length, width: o?.width ?? setup.width, turn: o?.turn ?? setup.turn, ...(o?.kerf === undefined ? {} : { kerf: o.kerf }), ...(o?.trim === undefined ? {} : { trim: o.trim }) };
    mine ||= !!o;
    /** 이 묶음에 쓸 값 */
    const s: NestSetup = { ...setup, ...board };
    const [length, width] = usable(s, s);
    /** 그 자리에 드는 줄. 들지 않는 줄은 out으로 */
    const kindsIn = (long: number, wide: number, out: (row: number, why: NestLeft['why']) => void): Kind[] =>
      lot.flatMap((row): Kind[] => {
        const { size: [l, w], count: n } = rows[row]!;
        const turn = turns.get(row) ?? board.turn;
        const why = misfit([l, w], [long, wide], turn);
        if (!why) return [turn !== 'cross' && fits(l, long) && fits(w, wide) ? { row, l, w, n, over: false, free: turn } : { row, l: w, w: l, n, over: true, free: turn === true }];
        out(row, why);
        return [];
      });
    /** 원판에 들지 않는 줄 */
    const outs: NestLeft[] = [];
    const kinds = kindsIn(length, width, (row, why) => outs.push({ row, count: rows[row]!.count, why, board }));
    // 드는 부품이 있는 토막만, 큰 것부터. 같은 크기는 한 갈래로
    const stock: NestScrap[] = [];
    const holds = (b: NestScrap, row: number, over: boolean): boolean => {
      const [, , long, wide] = roomIn(b, s);
      const [l, w] = rows[row]!.size;
      const turn = turns.get(row) ?? board.turn;
      return over ? turn !== false && fits(w, long) && fits(l, wide) : turn !== 'cross' && fits(l, long) && fits(w, wide);
    };
    const total = lot.reduce((n, row) => n + rows[row]!.count, 0);
    for (const b of scraps.get(key) ?? []) {
      if (!(b.count > 0) || roomIn(b, s).slice(2).some((v) => v <= 0) || !lot.some((row) => holds(b, row, false) || holds(b, row, true))) continue;
      const same = stock.find((x) => alike(x, b));
      if (same) same.count = Math.min(total, same.count + b.count);
      else stock.push({ length: b.length, width: b.width, count: Math.min(total, b.count), ...(b.room ? { room: b.room, part: b.part!, ...(b.tape ? { tape: b.tape } : {}), ...(b.kerf ? { kerf: b.kerf } : {}) } : {}) });
    }
    const area = (b: NestScrap): number => (b.room ? b.room[2] * b.room[3] : b.length * b.width);
    stock.sort((a, b) => area(b) - area(a) || b.length - a.length);
    const odd = outs.flatMap(({ row, count: n }): Kind[] => {
      const { size: [l, w] } = rows[row]!;
      const free = (turns.get(row) ?? board.turn) === true;
      if (stock.some((b) => holds(b, row, false))) return [{ row, l, w, n, over: false, free, odd: true }];
      return stock.some((b) => holds(b, row, true)) ? [{ row, l: w, w: l, n, over: true, free, odd: true }] : [];
    });
    if (!kinds.length && !odd.length) {
      for (const x of outs) left.push(x);
      continue;
    }
    const ways: [Kind[], (readonly [number, number])?][] = [[kinds]];
    // 모두의 원판보다 큰 원판이면 모두의 원판만큼만 쓰는 배치도
    const part = usable(setup, s);
    if (part[0] <= length && part[1] <= width && (part[0] < length || part[1] < width)) {
      const same = kindsIn(...part, () => undefined);
      if (same.length === kinds.length) ways.push([same, part]);
    }
    let best: NestSheet[] | null = kinds.length ? null : [];
    for (const [list, from] of kinds.length ? ways : [])
      for (const turn of kinds.some((k) => k.free) ? ['no', 'all', 'mix'] : ['no'])
        for (const way of WAYS) {
          const made: NestSheet[] = yield* fill(turn === 'all' ? list.map((k) => swapped(k, from ?? [length, width])) : list, s, turn === 'mix', () => way, from);
          if (!best || made.length < best.length || (!from && made.length === best.length && made[made.length - 1]!.area < best[best.length - 1]!.area - 1)) best = made;
        }
    for (const k of odd) kinds.push(k);
    if (stock.length) best = yield* onScraps([[kinds], ...ways.slice(1).map(([list, from]): (typeof ways)[number] => [[...list, ...odd], from])], stock, s, best!);
    // 한 줄은 한 묶음에만 든다
    for (const was of [last].flat() as (NestPlan | null)[]) {
      const before = was?.groups.find((g) => kinds.some((k) => k.row === g.sheets[0]!.pieces[0]!.row));
      if (before && better(scoreOf(before.sheets, kinds), scoreOf(best!, kinds), 2) && still(before, was!.setup, s, kinds, stock)) best = before.sheets;
    }
    // 앉히지 못한 것: 원판에 들지 않는 줄 가운데 토막에도 남지 않은 만큼
    const put = new Map<number, number>();
    if (odd.length) for (const { pieces } of best!) for (const { row } of pieces) put.set(row, (put.get(row) ?? 0) + 1);
    for (const x of outs) if (x.count > (put.get(x.row) ?? 0)) left.push({ ...x, count: x.count - (put.get(x.row) ?? 0) });
    if (!best!.length) continue;
    // 앞뒤 재질이 다른 판: 위로 올 재질은 깎을 홈이 있는 부품이 많은 쪽, 없으면 첫 줄의 것
    const faces = (i: number): string => JSON.stringify(rows[i]!.mats);
    const votes = new Map<string, number>();
    for (const { row, n } of kinds) if (put.has(row) || !odd.some((k) => k.row === row)) votes.set(faces(row), (votes.get(faces(row)) ?? 0) + (rows[row]!.depths.length ? n : 0));
    const [top] = [...votes].sort((a, b) => b[1] - a[1])[0]!;
    const lead = kinds.find((k) => faces(k.row) === top)!.row;
    groups.push({ key, thick: rows[lead]!.size[2], mats: rows[lead]!.mats, board, sheets: best!, over: new Set(kinds.filter((k) => faces(k.row) !== top).map((k) => k.row)) });
  }
  return { setup, own: mine, groups, left: left.sort((a, b) => a.row - b.row), ...totals(groups) };
}

// ───────────────────────── 609차: 여러 현장을 함께 ─────────────────────────

/** 현장마다의 줄을 어떻게 앉히나. job: 줄 → 현장, rush: 먼저 자를 현장의 줄인가, each: 현장마다 되도록 이어서 */
export interface PoolWay {
  job(row: number): number;
  rush(row: number): boolean;
  each: boolean;
}
/** 앞에서 앉힌 장의 몇째 남는 네모인가 */
const spot = (k: number, i: number): string => `^${k} ${i}`;
type Asked = Parameters<typeof nestSteps>;

/** 줄들을 차례(phase)대로 앉힌다. 앞의 장에 남는 네모를 먼저 채운다. rooms: 앞의 모든 장(all) · 묶음마다 마지막 장만(last) · 쓰지 않음(none). side: 한 차례에 든 현장이 여럿이면 저마다 따로 앉힌 것도 견준다 */
function* chain([rows, setup, own, turns, last, scraps = new Map()]: Asked, phase: (row: number) => number, rooms: 'all' | 'last' | 'none', side: ((row: number) => number) | null): Generator<void, NestPlan> {
  const has = [...rows.keys()].filter((i) => rows[i]!.count > 0 && !rows[i]!.bar);
  const order = [...new Set(has.map(phase))].sort((a, b) => a - b);
  const stock = new Map([...scraps].map(([key, l]) => [key, l.map((b) => ({ ...b }))]));
  const groups = new Map<string, NestGroup>();
  const left: NestLeft[] = [];
  let mine = false;
  for (const p of order) {
    const now = rows.map((r, i) => (r.count && phase(i) !== p ? { ...r, count: 0 } : r));
    const all = [...groups.values()].flatMap((g) => g.sheets.map((sheet, i) => ({ key: g.key!, sheet, open: rooms === 'all' || (rooms === 'last' && i === g.sheets.length - 1) })));
    const more = new Map([...stock].map(([key, l]) => [key, l.filter((b) => b.count > 0)]));
    all.forEach(({ key, sheet, open }, k) => {
      if (open) sheet.rest.forEach(([, , w, h], i) => more.set(key, [...(more.get(key) ?? []), { length: w, width: h, count: 1, part: spot(k, i), room: [0, 0, w, h] }]));
    });
    const both = side && new Set(has.filter((i) => phase(i) === p).map(side)).size > 1 ? yield* chain([now, setup, own, turns], side, 'none', null) : null;
    const got: NestPlan = yield* nestSteps(now, setup, own, turns, [both, ...[last ?? null].flat()], more);
    mine ||= got.own;
    for (const x of got.left) left.push(x);
    const filled = new Map<NestSheet, Set<number>>();
    for (const g of got.groups) {
      let to = groups.get(g.key!);
      if (!to) groups.set(g.key!, (to = { ...g, sheets: [], over: new Set() }));
      for (const s of g.sheets) {
        const part = s.scrap?.part;
        if (part?.startsWith('^')) {
          const [k, i] = part.slice(1).split(' ').map(Number) as [number, number];
          const { sheet } = all[k]!;
          const [x, y] = sheet.rest[i]!;
          for (const q of s.pieces) sheet.pieces.push({ ...q, x: q.x + x, y: q.y + y });
          for (const [a, b, c, d] of s.cuts) sheet.cuts.push([a + x, b + y, c + x, d + y]);
          sheet.area += s.area;
          filled.set(sheet, (filled.get(sheet) ?? new Set()).add(i));
          // 새로 남는 네모는 채운 것을 뺀 다음에
          for (const [a, b, c, d] of s.rest) sheet.rest.push([a + x, b + y, c, d]);
          continue;
        }
        const used = s.scrap && stock.get(g.key!)?.find((b) => b.count > 0 && alike(b, s.scrap!));
        if (used) used.count--;
        // 배치의 장은 다른 후보와 나눠 가질 수 있다: 고칠 것은 베낀 것이다
        to.sheets.push({ ...s, pieces: [...s.pieces], cuts: [...s.cuts], rest: [...s.rest] });
      }
    }
    for (const [sheet, own] of filled) sheet.rest = sheet.rest.filter((_, i) => !own.has(i));
  }
  // 위로 올 재질은 먼저 앉힌 묶음의 것이다. 앞뒤가 뒤바뀐 줄은 모두 거기에 맞춰 뒤집는다
  for (const g of groups.values()) {
    g.over = new Set(g.sheets.flatMap((s) => s.pieces.flatMap((p) => (rows[p.row]!.mats.every((m, i) => m === g.mats[i]) ? [] : [p.row]))));
  }
  const at = new Map(nestLots(rows).map((x, i) => [x.key, i]));
  const l = [...groups.values()].filter((g) => g.sheets.length).sort((a, b) => at.get(a.key!)! - at.get(b.key!)!);
  return { setup, own: mine, groups: l, left: left.sort((a, b) => a.row - b.row), ...totals(l) };
}
/** 여러 현장의 줄을 함께 앉힌다. alone: 현장마다 따로 앉히면(남은 토막 없이) 드는 원판의 수. 셈의 양은 nestSteps를 현장의 수만큼, 그리고 두 번 더 부르는 것이다 */
export function* poolSteps(asked: Asked, way: PoolWay, /** 631차: 따로 앉힌 수는 셈하지 않는다(0) */ bare = false): Generator<void, { plan: NestPlan; alone: number }> {
  const [rows, setup, own, turns] = asked;
  const alone = bare ? 0 : (yield* chain([rows, setup, own, turns], way.job, 'none', null)).sheets;
  const plan = way.each
    ? yield* chain(asked, (row) => (way.rush(row) ? 0 : 1e6) + way.job(row), 'last', null)
    : yield* chain(asked, (row) => (way.rush(row) ? 0 : 1), 'all', way.job);
  return { plan, alone };
}
/** 장의 번호를 rank가 작은 것부터 매긴다(같으면 놓인 차례). 급한 현장의 부품이 든 장이 묶음을 넘어 앞에 온다 */
export function rankSheets(plan: Pick<NestPlan, 'groups'>, rank: (sheet: NestSheet) => number): void {
  plan.groups.flatMap((g) => g.sheets).map((s, i) => ({ s, i, r: rank(s) })).sort((a, b) => a.r - b.r || a.i - b.i).forEach(({ s }, i) => { s.no = i + 1; });
}
