/**
 * 603차: 조립 설명서의 차례(src/convert/assemble.ts). 네모 덩이의 표로 지은 가구에서, 단계마다 들어갈 길이 비어 있는지를 덩이끼리의 겹침으로 따로 셈한다(앱의 셈을 쓰지 않는다).
 * 화면과 종이, 기억은 tests/app/steps603.test.ts
 */
import { describe, expect, it } from 'vitest';
import { assemble, type Group, hardAt, type Item, leavesOf, lookAt, reachable, tiesOf } from '../src/convert/assemble';
import { part as at, unmake } from '../src/convert/unmake';

type B = readonly [x0: number, y0: number, z0: number, x1: number, y1: number, z1: number];
interface Part { name: string; boxes: B[]; path?: number[]; kind?: number }
/** 네모에서 네모들을 파낸 나머지 */
const cut = (from: B, ...holes: B[]): B[] => holes.reduce<B[]>((l, h) => l.flatMap((b) => {
  const lo = [0, 1, 2].map((c) => Math.max(b[c]!, h[c]!));
  const hi = [0, 1, 2].map((c) => Math.min(b[c + 3]!, h[c + 3]!));
  if (lo.some((v, c) => v >= hi[c]!)) return [b];
  const out: B[] = [];
  const r = [...b];
  for (let c = 0; c < 3; c++) {
    if (r[c]! < lo[c]!) out.push(r.with(c + 3, lo[c]!) as unknown as B);
    r[c] = lo[c]!;
    if (r[c + 3]! > hi[c]!) out.push(r.with(c, hi[c]!) as unknown as B);
    r[c + 3] = hi[c]!;
  }
  return out;
}), [from]);
const part = (name: string, box: B, ...holes: B[]): Part => ({ name, boxes: cut(box, ...holes) });
/** 겉면의 삼각형 */
function mesh({ boxes }: Part): Float64Array {
  const cuts = [0, 1, 2].map((c) => [...new Set(boxes.flatMap((b) => [b[c]!, b[c + 3]!]))].sort((a, b) => a - b));
  const full = (at: readonly number[]): boolean => at.every((v, c) => v >= 0 && v + 1 < cuts[c]!.length) && boxes.some((b) => at.every((v, c) => cuts[c]![v]! >= b[c]! && cuts[c]![v + 1]! <= b[c + 3]!));
  const out: number[] = [];
  for (let i = 0; i + 1 < cuts[0]!.length; i++) for (let j = 0; j + 1 < cuts[1]!.length; j++) for (let k = 0; k + 1 < cuts[2]!.length; k++) {
    const at = [i, j, k];
    if (!full(at)) continue;
    for (let a = 0; a < 3; a++) for (const s of [0, 1]) {
      if (full(at.with(a, at[a]! + (s ? 1 : -1)))) continue;
      const [b, c] = [(a + 1) % 3, (a + 2) % 3];
      const p = (u: number, v: number): number[] => { const q = [0, 0, 0]; q[a] = cuts[a]![at[a]! + s]!; q[b] = cuts[b]![at[b]! + u]!; q[c] = cuts[c]![at[c]! + v]!; return q; };
      const q = [p(0, 0), p(1, 0), p(1, 1), p(0, 1)];
      if (!s) q.reverse();
      out.push(...q[0]!, ...q[1]!, ...q[2]!, ...q[0]!, ...q[2]!, ...q[3]!);
    }
  }
  return Float64Array.from(out);
}
const run = <T,>(g: Generator<void, T>): T => { for (;;) { const r = g.next(); if (r.done) return r.value; } };
/** w쪽에서 와서 제자리에 놓일 때 지나는 데가 겹치나 */
const hits = (p: Part, q: Part, w: readonly number[]): boolean => p.boxes.some((a) => q.boxes.some((b) => [0, 1, 2].every((c) => {
  const [lo, hi] = [a[c]! + Math.min(0, 1e5 * Math.round(w[c]!)), a[c + 3]! + Math.max(0, 1e5 * Math.round(w[c]!))];
  return Math.min(hi, b[c + 3]!) - Math.max(lo, b[c]!) > 0.35;
})));
/** 차례의 글과, 어긋난 것들 */
function plan(parts: readonly Part[], iron: readonly Part[] = []) {
  const all = [...parts, ...iron];
  const ties = run(tiesOf(all.map((p) => ({ tris: mesh(p), path: p.path ?? [] })), parts.length));
  const kinds = [...new Set(parts.map((p) => p.name))];
  const top = run(assemble(ties, parts.map((p) => p.path ?? []), (i) => kinds.indexOf(parts[i]!.name)));
  const say = (x: Item): string => (typeof x === 'number' ? parts[x]!.name : `[${text(x)}]`);
  const text = (g: Group): string => g.steps.map((l) => l.map(say).join('+')).join(' → ');
  const wrong: string[] = [];
  const see = (g: Group): void => g.steps.forEach((l, at) => {
    for (const x of l) if (typeof x !== 'number') see(x);
    if (!at) return;
    const placed = leavesOf(g.steps.slice(0, at).flat());
    const look = lookAt(ties, l, placed);
    l.forEach((x, k) => { for (const i of leavesOf([x])) for (const j of placed) if (hits(parts[i]!, parts[j]!, look.ways[k]!.dir)) wrong.push(`${parts[i]!.name} ← ${parts[j]!.name}`); });
    if (look.walls.length) wrong.push(`막힘 ${say(l[0]!)}`);
  });
  see(top);
  if (leavesOf(top.steps.flat()).sort((a, b) => a - b).join() !== parts.map((_, i) => i).join()) wrong.push('부품마다 한 번이 아님');
  return { ties, top, text: text(top), wrong };
}

const [W, D, H, S] = [600, 400, 700, 18];
/** 네 판의 홈에 갇힌 뒤판 */
const SLOT: B = [S - 8, 374, S - 8, W - S + 8, 380, H - S + 8];
const carcass = (...holes: B[]): Part[] => [
  part('왼옆판', [0, 0, 0, S, D, H], SLOT, ...holes),
  part('오른옆판', [W - S, 0, 0, W, D, H], SLOT, ...holes),
  part('밑판', [S, 0, 0, W - S, D, S], SLOT),
  part('윗판', [S, 0, H - S, W - S, D, H], SLOT),
  part('뒤판', SLOT),
];
const drawer = (path: number[]): Part[] => ([['서랍옆', [31, 20, 60, 43, 360, 200]], ['서랍옆', [557, 20, 60, 569, 360, 200]], ['서랍앞', [43, 20, 60, 557, 32, 200]], ['서랍뒤', [43, 348, 60, 557, 360, 200]], ['서랍밑', [43, 32, 68, 557, 348, 74]]] as [string, B][]).map(([name, box]) => ({ ...part(name, box), path }));

describe('603차: 붙이는 차례', () => {
  it('홈에 갇힌 뒤판은 마지막 판을 닫기 전에, 따로 맞춘 서랍은 몸통 다음에, 문은 맨 나중에', () => {
    const shelf: B = [S - 7, 15, 400, W - S + 7, 370, 418];
    const got = plan([...drawer([1]), part('문', [1, -20, 1, W - 1, -2, H - 1]), ...carcass(shelf), part('선반', shelf)]);
    expect(got.wrong).toEqual([]);
    const at = (name: string): number => got.top.steps.findIndex((l) => leavesOf(l).some((i) => [...drawer([1]), { name: '문' }, ...carcass(), { name: '선반' }][i]!.name === name));
    const last = Math.max(at('왼옆판'), at('오른옆판'));
    expect([at('뒤판') < Math.max(last, at('윗판'), at('밑판')), at('선반') < last, at('서랍밑') > last, at('문')]).toEqual([true, true, true, got.top.steps.length - 1]);
    // 서랍은 한 단계로 들어가고 그 안에 저의 차례가 있다
    expect(got.top.steps[at('서랍밑')]!.map((x) => typeof x)).toEqual(['object']);
  });
  it('서로 닿지 않는 속서랍도 서랍과 함께 넣고, 문만 모은 묶음은 저마다 붙인다', () => {
    const inner = drawer([1, 2]).map((p): Part => ({ ...p, boxes: p.boxes.map((b) => b.map((v, c) => (c % 3 === 0 ? 300 + (v - 300) * 0.9 : c % 3 === 1 ? 190 + (v - 190) * 0.85 : v + 20)) as unknown as B) }));
    const doors = ([[1, -20, 1, 299, -2, H - 1], [301, -20, 1, W - 1, -2, H - 1]] as B[]).map((b): Part => ({ ...part('문', b), path: [3] }));
    const got = plan([...drawer([1]), ...inner, ...doors, ...carcass()]);
    expect(got.wrong).toEqual([]);
    expect(leavesOf(got.top.steps.at(-1)!).sort((a, b) => a - b)).toEqual([10, 11]);
    const [pack] = got.top.steps.at(-2)!;
    expect(leavesOf([pack!]).sort((a, b) => a - b)).toEqual([0, 1, 2, 3, 4, 5, 6, 7, 8, 9]);
  });
  it('장부로 물린 탁자는 두 다리와 가로대를 먼저 맞춰 통째로 넣는다', () => {
    const T = 60;
    const legs = [0, 540].flatMap((x) => [0, 340].map((y): B => [x, y, 0, x + T, y + T, 700]));
    const long = [19, 359].map((y): B => [T - 20, y, 620, 560, y + 22, 680]);
    const short = [19, 559].map((x): B => [x, T - 20, 500, x + 22, 360, 560]);
    const got = plan([...legs.map((b) => part('다리', b, ...long, ...short)), ...long.map((b) => part('긴대', b)), ...short.map((b) => part('짧은대', b)), part('상판', [-20, -20, 700, 620, 420, 724])]);
    expect(got.wrong).toEqual([]);
    expect(got.text).toMatch(/\[다리 → \S+대 → 다리\] → 상판$/);
  });
  it('장부로 물린 탁자의 조립 그림: 다리가 가로대를 뚫고 빠지지 않는다', () => {
    // 줄을 네모 면의 대각선 위에 그으면 두 삼각형에 함께 닿아 장부의 살이 없는 것이 됐다
    const T = 60;
    const rails = ([[[60, 19, 630, 1690, 41, 720], 0], [[60, 459, 630, 1690, 481, 720], 0], [[19, 60, 630, 41, 440, 720], 1], [[1709, 60, 630, 1731, 440, 720], 1]] as [B, 0 | 1][]).map(([b, a]) => {
      const tenon = (from: number, to: number): B => (a ? [b[0] + 6, from, 642, b[3] - 6, to, 708] : [from, b[1] + 6, 642, to, b[4] - 6, 708]);
      return { body: b, tens: [tenon(b[a] - 20, b[a]), tenon(b[a + 3]!, b[a + 3]! + 20)] };
    });
    const holes = rails.flatMap((r) => r.tens);
    const parts = [...[0, 1690].flatMap((x) => [0, 440].map((y) => part('다리', [x, y, 0, x + T, y + T, 720], ...holes))), ...rails.map((r): Part => ({ name: '가로대', boxes: [r.body, ...r.tens] })), part('상판', [-30, -30, 720, 1780, 530, 744])];
    const { moves, phases } = run(unmake(parts.map((p) => ({ tris: mesh(p), path: [] }))));
    // 단계마다: 움직이는 것이 그때 멈춰 있는 것을 지나나
    const move = (p: Part, by: readonly number[]): Part => ({ ...p, boxes: p.boxes.map((b) => b.map((v, c) => v + by[c % 3]!) as unknown as B) });
    const through: string[] = [];
    for (let k = 1; k <= phases; k++) {
      const [from, to] = [k - 1, k].map((v) => moves.map((m) => at(m, phases, v / phases)));
      const go = moves.map((_, i) => to[i]!.map((v, c) => Math.round(v - from[i]![c]!)));
      parts.forEach((p, i) => parts.forEach((q, j) => {
        const swept = (a: B): B => a.map((v, c) => v + (c < 3 ? Math.min(0, go[i]![c]!) : Math.max(0, go[i]![c - 3]!))) as unknown as B;
        if (go[i]!.some(Boolean) && !go[j]!.some(Boolean) && hits({ ...move(p, from[i]!), boxes: move(p, from[i]!).boxes.map(swept) }, move(q, from[j]!), [0, 0, 0])) through.push(`${p.name}${i} → ${q.name}${j}`);
      }));
    }
    expect([phases > 1, through]).toEqual([true, []]);
  });
  it('어느 쪽으로도 빠지지 않는 것은 한꺼번에 두고, 사람이 고친 차례의 막힌 길은 무엇이 막는지 말한다', () => {
    // 바탕의 T자 홈은 앞뒤로만, 기둥의 T자 홈은 위로만 빠진다
    const slide: B[] = [[140, 0, 20, 160, 400, 300], [130, 0, 10, 170, 400, 20], [140, 400, 40, 160, 420, 300], [130, 420, 40, 170, 430, 300]];
    const post: Part = { name: '바탕', boxes: [...cut([0, 0, 0, 400, 400, 30], [140, -1, 20, 160, 401, 30], [130, -1, 10, 170, 401, 20]), ...cut([120, 400, 0, 180, 440, 400], [140, 399, 40, 160, 420, 401], [130, 420, 40, 170, 430, 401])] };
    const stuck = plan([post, { name: '끼운판', boxes: slide }, part('선반', [160, 0, 100, 400, 390, 118])]);
    expect(stuck.text).toMatch(/^(바탕\+끼운판|끼운판\+바탕) → 선반$/);
    expect(lookAt(stuck.ties, stuck.top.steps[0]!, []).together).toBe(true);
    const box = plan(carcass());
    // 다 닫은 뒤에 뒤판을 넣으려 하면
    expect(lookAt(box.ties, [4], [0, 1, 2, 3]).walls.length).toBeGreaterThan(0);
    expect(lookAt(box.ties, [1], [0, 2, 3, 4])).toMatchObject({ walls: [], ways: [{ dir: [1, 0, 0].map((v) => expect.closeTo(v)) }] });
  });
  it('닿는 것 없이 떨어져 있는 것은 떨어져 있는 쪽에서 온다', () => {
    const away: [string, B][] = [['앞', [10, -80, 10, 590, -60, 690]], ['아래', [10, 10, -60, 590, 390, -42]], ['오른쪽', [660, 10, 10, 680, 390, 690]], ['위', [10, 10, 760, 590, 390, 780]]];
    const parts = [...carcass(), ...away.map(([name, box]) => part(name, box))];
    const { ties, wrong } = plan(parts);
    const from = away.map((_, k) => lookAt(ties, [5 + k], [0, 1, 2, 3, 4]).ways[0]!.dir.map((v) => Math.round(v) + 0));
    expect([wrong, from]).toEqual([[], [[0, -1, 0], [0, 0, -1], [1, 0, 0], [0, 0, 1]]]);
  });
  it('철물은 닿는 부품이 모두 놓이는 단계의 것이고, 그 뒤로 넣을 길이 없는 것을 안다', () => {
    const rod: B = [S - 8, 188, 588, W - S + 8, 212, 612];
    const got = plan([...carcass(rod), part('문', [1, -20, 1, W - 1, -2, H - 1])], [part('옷봉', rod), part('손잡이', [500, -40, 300, 510, -20, 400]), part('뜬 것', [900, 0, 0, 910, 10, 10])]);
    expect(got.wrong).toEqual([]);
    const homes = hardAt(got.ties, got.top);
    const names = homes.map((x) => x && leavesOf(x.group.steps[x.step]!).map((i) => ['왼옆판', '오른옆판', '밑판', '윗판', '뒤판', '문'][i]).join());
    expect([/옆판$/.test(names[0]!), names[1], names[2]]).toEqual([true, '문', null]);
    expect([reachable(got.ties, 6, [0, 2, 3, 4]), reachable(got.ties, 6, [0, 1, 2, 3, 4]), reachable(got.ties, 7, [0, 1, 2, 3, 4, 5])]).toEqual([true, false, true]);
  });
});
