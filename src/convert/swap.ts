/**
 * 640차: 문이 달린 칸을 서랍으로(순수 셈, DOM 없음) — 문이 덮은 자리와 그 뒤의 칸, 떼어 낼 것(문짝과 손잡이 · 경첩 · 문 받이와 자석)과 메울 구멍(경첩의 받침)을 읽는다. 서랍을 짓는 것은 stack.ts의 것이다.
 * 전에는 서랍이 하나도 없는 칸에 서랍을 넣을 수 없어, 「이 장은 문 말고 서랍으로」는 SketchUp에서 문과 경첩, 옆판의 구멍을 모두 다시 그려야 했다.
 *
 * - 한 자리: 문 하나나, 맞닿은 두 문 뒤에 칸막이가 없으면 둘이 하나다(양문). 문이 칸막이를 가로지르면 바꾸지 않는다(post). 문 뒤에 이미 서랍이 있거나(drawer), 문이 칸의 폭을 다 덮지 않아도(part) 그렇다
 * - 받침의 구멍: 컵의 높이를 사이에 두고 마주 본 둘이나 컵의 높이에 난 하나, 그린 경첩이 닿은 것. 위로 여는 문이면 윗판에서 좌우로 본다. 컵 둘레에 있어도 짝이 맞지 않는 것은 무엇의 것인지 모르므로 그대로 두고 수를 말한다(odd)
 * - 메우지 않는 것: 다른 문의 경첩이 함께 쓰는 구멍(칸막이를 뚫고 마주 본 받침), 줄 구멍, 선반의 이음, 서랍의 레일
 * - 일의 양: 문의 수 × 그 옆에 선 판의 구멍의 수
 */
import type { InsideHalt } from '../app/protocol';
import { claimOf, fixes, twinOf } from './covered';
import { type Box, hull } from './resize';
import { type Chest, type Hole, runOf, type Room, upright } from './stack';

const mid = (b: Box, c: 0 | 1 | 2): number => (b[0][c] + b[1][c]) / 2;
const long = (b: Box, c: 0 | 1 | 2): number => b[1][c] - b[0][c];
const lap = (a: Box, b: Box, c: 0 | 1 | 2): number => Math.min(a[1][c], b[1][c]) - Math.max(a[0][c], b[0][c]);
const meet = (a: Box, b: Box, by = 0): boolean => ([0, 1, 2] as const).every((c) => a[0][c] <= b[1][c] + by && a[1][c] >= b[0][c] - by);
/** 맞닿은 두 문 사이로 볼 틈 · 문의 뒤에서 판의 앞 끝까지 · 문이 옆판 밖으로 나갈 만큼 · 컵에서 받침의 구멍까지(높이) · 문의 뒤에서 받침의 구멍까지 · 경첩 쪽 변에서 받침을 단 면까지 · 컵으로 볼 가장 작은 지름과 큰 지름 · 문 받이로 볼 가장 큰 것과 문의 뒤에서 거기까지 · 칸의 폭에서 문이 덜 덮을 수 있는 가장 넓은 틈(안으로 든 문) */
const [SEAM, FRONT, OUT, PLATE, REACH, NEAR, CUP, WIDE, STOP, TOUCH, SHY] = [12, 60, 30, 45, 120, 80, 20, 60, 80, 3, 8];

/** 문짝 하나: front는 문의 판(울거미면 대와 알판), own은 거기 단 손잡이까지 */
export interface Door { front: number[]; own: number[]; irons: number[]; side: 'left' | 'right' | null; still?: boolean }
export interface Doorway {
  /** 든 문짝들(ask.leaves의 차례)과 떼어 낼 부품 모두 */
  doors: number[];
  gone: number[];
  zone: Box;
  sides: [number, number];
  /** 메울 구멍 */
  plates: Hole[];
  /** 다른 문과 함께 써서 두는 것 · 줄 구멍이라 두는 것 · 무엇의 것인지 모르는 것 */
  shared: number;
  rowed: number;
  odd: Hole[];
  /** 다른 문과 함께 쓰는 구멍과 그 문들: 그 문들도 모두 떼면 메운다 */
  common: { h: Hole; doors: number[] }[];
  /** 그린 경첩이나 컵이 하나도 없다 */
  bare: boolean;
  held?: Omit<InsideHalt, 'i'>;
}
/** 문짝마다: 받침의 구멍 · 줄 구멍이라 세지 않은 수 · 무엇의 것인지 모르는 것 · 그 가운데 컵과 짝이 맞는데 선반의 이음으로도 보이는 것 */
export interface Plates { own: Hole[]; rowed: number; odd: Hole[]; vague: Hole[]; bare: boolean }
const zoneIn = ({ box }: Pick<Room, 'box'>, d: Door): Box => hull(d.front.map(box));
export function platesOf(room: Room, doors: readonly Door[], chests: readonly Chest[], /** 선반의 이음이 쓰는 구멍인가 */ shelved: (k: number, id: number) => boolean): Plates[] {
  const { bodies, box, holesOf, boards } = room;
  const posts = boards.filter((k) => upright(bodies[k]!, box(k)));
  return doors.map((d): Plates => {
    const got: Plates = { own: [], rowed: 0, odd: [], vague: [], bare: true };
    if (!d.front.length || d.still) return got;
    const z = zoneIn(room, d);
    const cups = d.front.flatMap((k) => holesOf(k).filter((h) => long(h.box, 0) >= CUP && long(h.box, 0) <= WIDE && Math.abs(long(h.box, 0) - long(h.box, 2)) < 1).map((h) => [mid(h.box, 0), mid(h.box, 2)] as const));
    const metal = d.irons.map(box);
    got.bare = !cups.length && !metal.length;
    const lined = (h: Hole): boolean => !!runOf(h, holesOf(h.k));
    const seen = new Set<Hole>();
    /** 컵의 높이로 짝을 찾은 것(줄 구멍까지) */
    const paired = new Set<Hole>();
    const take = (h: Hole, sure: boolean, /** 선반이 덮었다: 선반의 이음으로 읽혔어도 모른다고 말한다 */ over = false): void => {
      if (seen.has(h)) { const n = sure ? got.odd.indexOf(h) : -1; if (n >= 0) { got.odd.splice(n, 1); got.own.push(h); } return; }
      seen.add(h);
      if ((!over && shelved(h.k, h.ids[0]!)) || chests.some((c) => c.claims.some((x) => x.k === h.k && x.ids[0] === h.ids[0]))) return;
      if (lined(h)) got.rowed += sure ? 1 : 0; else if (sure) got.own.push(h); else got.odd.push(h);
    };
    // 눕힌 판(위로 여는 문의 경첩을 단 윗판)까지
    for (const k of boards.filter((q) => posts.includes(q) || (bodies[q]!.still[2] && !bodies[q]!.still[0] && long(box(q), 1) >= REACH / 2))) {
      const b = box(k);
      const near = holesOf(k).filter((h) => mid(h.box, 1) > z[1][1] - 1 && mid(h.box, 1) < z[1][1] + REACH);
      for (const cup of cups) {
        // 경첩은 문의 가까운 변에 단다. 여는 쪽은 경첩이 모인 변에서 읽는데, 경첩을 그리지 않고 자석만 그린 문에서는 자석의 쪽이 된다: 컵이 있으면 컵이 가까운 변이다
        const far = ([0, 2] as const).flatMap((a) => ([0, 1] as const).map((e) => ({ a, e, v: Math.abs(cup[a / 2]! - z[e][a]) })));
        const sides = far.filter((x) => x.a === 0);
        const { a, e } = Math.abs(sides[0]!.v - sides[1]!.v) < 5 && d.side ? sides[d.side === 'left' ? 0 : 1]! : far.reduce((m, x) => (x.v < m.v - 1 ? x : m));
        const t = (2 - a) as 0 | 2;
        if (a ? posts.includes(k) : !posts.includes(k)) continue;
        // 문의 안쪽을 보는 면에 입이 난 것만
        const [x, v] = [cup[a / 2]!, cup[t / 2]!];
        const face = e ? b[0][a] : b[1][a];
        if (Math.abs(face - z[e][a]) > NEAR || (e ? face < x : face > x)) continue;
        const beside = (o: number): boolean => (e ? box(o)[1][a] < face + 1 : box(o)[0][a] > face - 1);
        // 선반의 마구리가 덮은 구멍도 본다: 받침이 선반과 같은 높이에 오면 둘 가운데 하나가 선반에 걸친다. 선반에 맞댄 것만 뺀다
        const whose = new Map(near.filter((h) => Math.abs(mid(h.box, t) - v) <= PLATE && (e ? h.box[0][a] < face + 0.1 : h.box[1][a] > face - 0.1)).map((h) => [h, claimOf(room, h, beside)] as const));
        const mine = [...whose.keys()].filter((h) => whose.get(h) !== 'mate');
        const twin = (h: Hole): Hole | undefined => twinOf(h, mine, v, t);
        // 컵의 높이에 난 하나는 가로로 놓인 받침의 것이다. 다른 짝이 있으면 그것도 앞뒤로 둘일 때만: 우연히 그 높이에 온 자석의 구멍이 있었다
        const level = (h: Hole): boolean => Math.abs(mid(h.box, t) - v) < 1;
        const pairs = mine.some((h) => twin(h));
        const sure = (h: Hole): boolean => {
          const q = twin(h);
          // 줄 구멍은 어느 쪽의 것이든 메우지 않는다
          if (q) return lined(h) || (!fixes(whose.get(h)) && !fixes(whose.get(q)));
          const c = whose.get(h);
          return level(h) && c !== 'joint' && c !== 'facing' && (!pairs || mine.some((x) => x !== h && level(x) && Math.abs(long(x.box, t) - long(h.box, t)) < 0.3));
        };
        // 따로 낸 짝이 있으면 거기 지나가는 줄 구멍은 받침의 것이 아니다
        const apart = mine.some((h) => sure(h) && !lined(h));
        for (const h of mine) {
          const [q, c] = [twin(h), whose.get(h)];
          if (apart && lined(h) && !(q && !lined(q))) continue;
          const ok = sure(h);
          // 덮은 판의 이음으로 볼 까닭이 하나라도 있고 컵과는 맞지 않는 것은 그 판의 것이다
          if (!ok && c && c !== 'none' && !q && !level(h)) continue;
          if (ok) paired.add(h);
          if (!ok && q && !lined(h)) got.vague.push(h);
          take(h, ok, !!c);
        }
      }
    }
    for (const m of metal) {
      const hits = boards.flatMap((k) => holesOf(k).filter((h) => meet(m, h.box, 0.5) && !boards.some((o) => o !== k && meet(box(o), h.box, 0.5) && holesOf(o).some((x) => ([0, 1, 2] as const).filter((c) => Math.abs(mid(x.box, c) - mid(h.box, c)) < 1).length >= 2))));
      // 컵의 높이로 짝을 찾은 것이 그 경첩에 있으면, 경첩에 가렸을 뿐인 다른 구멍(칸막이 너머의 문의 것)은 제 것이 아니다
      const known = hits.some((h) => got.own.includes(h) || paired.has(h));
      for (const h of hits) if (known) take(h, false); else if (!lined(h) || hits.every(lined)) take(h, true);
    }
    return got;
  });
}
export function doorwaysOf(room: Room, doors: readonly Door[], chests: readonly Chest[], irons: readonly { own: number[]; box: Box }[], shelved: (k: number, id: number) => boolean): Doorway[] {
  const claims = platesOf(room, doors, chests, shelved);
  const { bodies, box, holesOf, boards } = room;
  const no = (k: number): number => bodies[k]!.i;
  const posts = boards.filter((k) => upright(bodies[k]!, box(k)));
  const zoneOf = (d: Door): Box => zoneIn(room, d);
  /** 그 자리의 앞까지 나온 세운 판 */
  const behind = (z: Box): number[] => posts.filter((k) => { const b = box(k); return b[0][1] < z[1][1] + FRONT && b[1][1] > z[1][1] + FRONT && lap(b, z, 2) > 0.5 * Math.min(long(b, 2), long(z, 2)); });
  // ── 맞닿은 두 문 ──
  const list = doors.flatMap((d, n) => (d.front.length && !d.still ? [{ n, z: zoneOf(d) }] : [])).sort((p, q) => p.z[0][0] - q.z[0][0]);
  const groups: (typeof list)[] = [];
  for (const d of list) {
    const pal = groups.find((g) => { const p = g.at(-1)!.z; const gap = d.z[0][0] - p[1][0]; const seam = (d.z[0][0] + p[1][0]) / 2; return gap > -1 && gap <= SEAM && Math.abs(p[0][2] - d.z[0][2]) < 3 && Math.abs(p[1][2] - d.z[1][2]) < 3 && Math.abs(p[0][1] - d.z[0][1]) < 3 && !behind(d.z).some((k) => box(k)[0][0] < seam + 2 && box(k)[1][0] > seam - 2); });
    if (pal) pal.push(d); else groups.push([d]);
  }
  return groups.map((g): Doorway => {
    const zone = hull(g.map((d) => d.z));
    const own = new Set(g.map((d) => d.n));
    const centre = mid(zone, 0);
    const near = behind(zone);
    const pick = (e: 0 | 1): number => near.filter((k) => (e ? box(k)[0][0] > centre : box(k)[1][0] < centre)).reduce((m, k) => (m < 0 || (e ? box(k)[0][0] < box(m)[0][0] : box(k)[1][0] > box(m)[1][0]) ? k : m), -1);
    const sides: [number, number] = [pick(0), pick(1)];
    const split = near.find((k) => box(k)[0][0] <= centre && box(k)[1][0] >= centre) ?? (sides.every((k) => k >= 0) ? (box(sides[0])[0][0] > zone[0][0] + OUT ? sides[0] : box(sides[1])[1][0] < zone[1][0] - OUT ? sides[1] : undefined) : undefined);
    // 나란한 문이 하나 더 있는데 높이가 달라 한 자리로 묶지 못한 것: 이 문만 떼면 통은 칸의 폭인데 앞판은 반쪽이다
    const open = sides.some((k) => k < 0) ? 0 : Math.max(zone[0][0] - box(sides[0])[1][0], box(sides[1])[0][0] - zone[1][0]);
    const inner = chests.find((c) => !c.front.length && lap(c.shell, zone, 0) > 5 && lap(c.shell, zone, 2) > 5);
    const held: Doorway['held'] = split !== undefined ? { why: 'post', j: no(split), by: 0 } : sides.some((k) => k < 0) ? { why: 'wall', by: 0 } : open > SHY ? { why: 'part', by: open } : inner ? { why: 'drawer', j: no(inner.box[0]!), by: 0 } : undefined;
    const key = (h: Hole): string => `${h.k} ${h.ids[0]}`;
    const others = new Map<string, number[]>();
    claims.forEach((c, n) => { if (!own.has(n)) for (const h of [...c.own, ...c.vague]) others.set(key(h), [...(others.get(key(h)) ?? []), n]); });
    // 닫은 문의 뒤에 닿는 작은 것: 문 받이와 자석
    const stops = irons.filter(({ box: b }) => ([0, 1, 2] as const).every((c) => long(b, c) <= STOP) && Math.abs(b[0][1] - zone[1][1]) <= TOUCH && lap(b, zone, 0) > 0 && lap(b, zone, 2) > 0 && !doors.some((d, n) => !own.has(n) && d.front.length && lap(b, zoneOf(d), 0) > 0 && lap(b, zoneOf(d), 2) > 0));
    const mine = g.map((d) => claims[d.n]!);
    const all = [...new Map([...mine.flatMap((c) => c.own), ...boards.flatMap((k) => holesOf(k).filter((h) => stops.some((s) => meet(s.box, h.box, 0.5)) && !shelved(h.k, h.ids[0]!) && !runOf(h, holesOf(k))))].map((h) => [key(h), h] as const)).values()];
    const gone = [...new Set([...g.flatMap((d) => [...doors[d.n]!.own, ...doors[d.n]!.irons]), ...stops.flatMap((s) => s.own)])];
    return {
      doors: [...own], gone, zone, sides, plates: all.filter((h) => !others.has(key(h))), shared: all.filter((h) => others.has(key(h))).length, rowed: mine.reduce((n, c) => n + c.rowed, 0),
      common: all.flatMap((h) => { const l = others.get(key(h)); return l ? [{ h, doors: l }] : []; }),
      odd: [...new Map(mine.flatMap((c) => c.odd).map((h) => [key(h), h] as const)).values()].filter((h) => !others.has(key(h)) && !all.some((x) => key(x) === key(h))), bare: mine.every((c) => c.bare), ...(held ? { held } : {}),
    };
  });
}
