/**
 * 572차: 두 판의 부품 견주기(src/convert/versus.ts) — 손으로 셈한 표로(답을 아는 무작위 가구는 versusmix572.test.ts).
 * 표의 줄은 부품의 바뀜, 칸은 놓인 꼴이다. 어느 꼴로 놓아도 갈래와 다른 점은 같아야 한다
 */
import { describe, expect, it } from 'vitest';
import type { PlateWork, VersusItem } from '../../src/app/protocol';
import { better } from '../../src/convert/versus';
import { MIRROR, T } from '../plateents';
import { answer, carved, compared, drilled, moved, painted, said, scene, work, type Drill, type Ents, type Model, type V } from '../versusents';

const H = (x: number, y: number, r = 4, depth = 0): Drill => ({ on: 'z+', at: [x, y], r, ...(depth ? { depth } : {}) });
const MATS = { materials: ['참나무', '흰색', '검정'].map((name) => ({ name, rgb: [200, 180, 150] as V })) };
type Part = [name: string, ents: Ents, ...at: (V | number[])[]];
const STAY: Part[] = [['측판', drilled([18, 300, 700]), [0, 0, 0], [618, 0, 0]], ['뒤판', drilled([600, 6, 700]), [18, 300, 0]]];
const room = (parts: Part[], unit = 2): Model => scene([...STAY, ...parts], MATS, unit);
/** 막힌 구멍 하나와 뚫린 구멍 둘: 거울로 놓으면 다른 부품이다 */
const HOLES = [H(50, 40, 4, 10), H(550, 40), H(300, 100, 6)];
const shelf = (size: V = [600, 280, 18], holes: Drill[] = HOLES, front = 0, side = 0): Ents => painted(drilled(size, holes), front, side);
const BASE = shelf();

/** 바뀜: 길이 x인 선반의 뒤의 모양 → 갈래 | 다른 점 | 다른 구멍·홈(자리는 뺀다). 앞의 모양은 shelf([x, 280, 18]) */
const CHANGES: [name: string, now: (x: number) => Ents, want: string][] = [
  ['그대로', (x) => shelf([x, 280, 18]), 'same||'],
  ['허용치 안(0.08 mm)', (x) => shelf([x + 0.08, 280, 18]), 'same||'],
  ['길이', (x) => shelf([x + 40, 280, 18]), 'cut|size|'],
  ['허용치 밖(0.15 mm)', (x) => shelf([x + 0.15, 280, 18]), 'cut|size|'],
  ['두께', (x) => shelf([x, 280, 22]), 'cut|thick|'],
  ['윤곽', (x) => moved(shelf([x, 280, 18]), ([a, b, c]) => [a, a > x - 1 && b > 279 ? 250 : b, c]), 'cut|form|notch 1100x30? 0→1'],
  ['재질', (x) => shelf([x, 280, 18], HOLES, 1, 0), 'cut|mats|'],
  ['옆면 재질', (x) => shelf([x, 280, 18], HOLES, 0, 1), 'edge|edges|'],
  ['구멍 더함', (x) => shelf([x, 280, 18], [...HOLES, H(400, 200, 5)]), 'drill||hole d10 0→1 더'],
  ['구멍 뺌', (x) => shelf([x, 280, 18], HOLES.slice(0, 2)), 'drill||hole d12 1→0'],
  ['구멍 옮김', (x) => shelf([x, 280, 18], [HOLES[0]!, HOLES[1]!, H(300, 130, 6)]), 'drill||hole d12 1→1 옮김'],
  ['구멍 커짐', (x) => shelf([x, 280, 18], [HOLES[0]!, HOLES[1]!, H(300, 100, 8)]), 'drill||hole d12 ⇒ hole d16'],
  ['깊어짐', (x) => shelf([x, 280, 18], [H(50, 40, 4, 13), HOLES[1]!, HOLES[2]!]), 'drill||pocket d8h10 ⇒ pocket d8h13'],
  ['옆면 구멍 더함', (x) => shelf([x, 280, 18], [...HOLES, { on: 'x-', at: [140, 9], r: 4, depth: 30 }]), 'drill||bore d8h30 0→1 더'],
  ['길이와 구멍', (x) => shelf([x + 40, 280, 18], [...HOLES, H(400, 200, 5)]), 'cut|size|hole d10 0→1'],
];
/** 놓인 꼴: 놓은 자리들(앞뒤 같다), 곁에 둘 같은 크기의 다른 부품(한 줄 걸러) */
const PLACES: [name: string, at: ((x: number, y: number, long: number) => V | number[])[], near?: true][] = [
  ['한 번', [(x, y) => [x, y, 0]]],
  ['두 번 놓은 정의', [0, 200].map((z) => (x: number, y: number): V => [x, y, z])],
  ['거울', [(x, y, long) => T(MIRROR, x + long, y, 0)]],
  ['두께로 두 배 늘임', [(x, y) => T([1, 0, 0, 0, 1, 0, 0, 0, 2], x, y, 0)]],
  ['같은 크기의 다른 부품이 곁에', [(x, y) => [x, y, 0]], true],
];
/** 두께로 늘인 것: 깊이는 두 배, 옆면 구멍은 타원이 되어 크기를 적지 못하므로 24각형의 면마다 하나 */
const spec = (s: string, tall: boolean): string => (tall ? s.replace('bore d8h30 0→1', 'dark  0→24').replace(/(d8)h(\d+)/g, (_, d, h) => `${d}h${2 * h}`) : s);
/** 자리를 뺀 한 줄 */
const brief = (x: VersusItem): string => {
  const bare = (w: PlateWork): string => work({ ...w, at: undefined, bore: undefined, slot: undefined, back: undefined });
  const works = [...(x.works ?? []).map((w) => `${bare(w.spec)} ${w.was}→${w.now}${x.add ? ' 더' : w.lost && w.more ? ' 옮김' : ''}`), ...(x.resized ?? []).map(([a, b]) => `${bare(a)} ⇒ ${bare(b)}`)];
  return `${x.was.reduce((n, p) => n + p.n, 0)}→${x.now.reduce((n, p) => n + p.n, 0)} ${x.what}|${Object.keys(x.diff ?? {}).join('+')}|${works.join(' ')}`;
};

describe('572차 부품의 바뀜 × 놓인 꼴', () => {
  it.each(PLACES)('%s', async (place, at, near) => {
    // 바뀜마다 길이가 100 mm씩 다른 선반을 저마다 떨어진 칸에
    const all = (now: boolean): Part[] =>
      CHANGES.flatMap(([name, make], i): Part[] => {
        const [long, x, y] = [600 + 100 * i, 2500 * (i % 4), 400 * Math.floor(i / 4)];
        const size: V = [long, 280, 18];
        return [
          [name, now ? make(long) : shelf(size), ...at.map((f) => f(x, y, long))],
          ...(near && i % 2 ? ([['받침', shelf(size, [H(100, 60), H(200, 60)]), [x, y, 200]], ['받침', shelf(size, [H(100, 60), H(420, 60)]), [x, y, 400]]] satisfies Part[]) : []),
        ];
      });
    const r = await compared(scene(all(false), MATS), scene(all(true), MATS));
    const name = (x: VersusItem): string => (x.now[0] ? r.now[x.now[0].row]! : r.rows[x.was[0]!.row]!).names.join();
    const rest = r.items.filter((x) => name(x) === '받침');
    const got = r.items.filter((x) => !rest.includes(x)).map((x) => `${name(x)}: ${brief(x)}`);
    expect(got.sort()).toEqual(CHANGES.map(([name, , want]) => `${name}: ${at.length}→${at.length} ${spec(want, place.startsWith('두께'))}`).sort());
    // 짝은 이름과 자리로, 곁의 것은 언제나 그대로다
    expect(r.items.flatMap((x) => (x.by ? [x.by.join()] : [])).every((s) => s === 'name,place')).toBe(true);
    expect(rest.map((x) => x.what)).toEqual(near ? CHANGES.flatMap((_, i) => (i % 2 ? ['same', 'same'] : [])) : []);
  });
});

describe('572차 짝 짓기', () => {
  const at: V = [18, 0, 300];
  const [LOW, HIGH]: V[] = [[18, 0, 100], [18, 0, 500]] as [V, V];
  const one = async (a: Part[], b: Part[], unit?: [number, number]): Promise<string[]> => said(await compared(room(a, unit?.[0]), room(b, unit?.[1])));
  const short = shelf([500, 280, 18], [H(50, 40, 4, 10), H(450, 40), H(300, 100, 6)]);
  it('번호는 저마다의 목록과 같고, 구멍의 자리는 지금 목록의 왼쪽 끝과 아래 끝에서', async () => {
    const r = await compared(room([['선반', BASE, at]]), room([['선반', shelf(undefined, [HOLES[0]!, HOLES[1]!, H(300, 130, 6)]), at], ['상판', shelf([900, 500, 30]), [0, 0, 700]]]));
    expect([r.rows, r.now].map((l) => l.map((x) => x.names[0]))).toEqual([['측판', '선반', '뒤판'], ['상판', '측판', '선반', '뒤판']]);
    expect(said(r)).toEqual(['drill | 선반(600x280x18)×1 → 선반(600x280x18)×1 | name+place |  | hole d12 1→1 -[hole d12@300,100] +[hole d12@300,130]', 'new | - → 상판(900x500x30)×1']);
    expect(r.items.map((x) => [x.was.map((p) => p.row), x.now.map((p) => p.row)])).toEqual([[[1], [2]], [[], [0]], [[0], [1]], [[2], [3]]]);
  });
  it('개수만 다른 것, 새로 생긴 것과 없어진 것, 이름이나 자리만 바꾼 것', async () => {
    expect(await one([['선반', BASE, at]], [['선반', BASE, at, LOW, HIGH]])).toEqual(['count | 선반(600x280x18)×1 → 선반(600x280x18)×3']);
    expect(await one([['선반', BASE, at, LOW, HIGH]], [['선반', BASE, at]])).toEqual(['count | 선반(600x280x18)×3 → 선반(600x280x18)×1']);
    expect(await one([['서랍', shelf([400, 200, 12], []), at]], [['문', shelf([700, 400, 22], []), [0, -30, 0]]])).toEqual(['new | - → 문(700x400x22)×1', 'gone | 서랍(400x200x12)×1 → -']);
    expect(await one([['선반', BASE, at]], [['중간 선반', BASE, at]])).toEqual([]);
    expect(await one([['선반', BASE, at]], [['선반', BASE, [18, 0, 420]]])).toEqual([]);
  });
  it('하나가 둘로 갈라진 것과 둘이 하나로 모인 것: 이름과 자리로 갈래마다 짝을 짓는다', async () => {
    const was: Part[] = [['선반', BASE, LOW, at, HIGH]];
    const some: Part[] = [['선반', BASE, LOW], ['선반#1', short, at, HIGH]];
    expect(await one(was, some)).toEqual(['cut | 선반(600x280x18)×2 → 선반#1(500x280x18)×2 | name+place | size']);
    expect(await one(some, was)).toEqual(['cut | 선반#1(500x280x18)×2 → 선반(600x280x18)×2 | name+place | size']);
    const both: Part[] = [['선반', shelf([640, 280, 18]), LOW], ['선반#1', short, at, HIGH]];
    expect(await one(was, both)).toEqual(['cut | 선반(600x280x18)×1 → 선반(640x280x18)×1 | name+place | size', 'cut | 선반(600x280x18)×2 → 선반#1(500x280x18)×2 | name+place | size']);
  });
  it('하나로 정해지지 않으면 짝을 짓지 않고 까닭과 함께 따로 둔다', async () => {
    const hole = (x: number, y = 60): Ents => shelf(undefined, [H(x, y)]);
    // 이름이 없고 모두 다른 자리로 옮겼으며 구멍도 모두 다르다
    expect(await one([['', hole(100), at], ['', hole(200), LOW]], [['', hole(300), [18, 0, 420]], ['', hole(250, 70), [18, 0, 560]]])).toEqual([
      'unsure | (이름 없음)(600x280x18)×1 + (이름 없음)(600x280x18)×1 → (이름 없음)(600x280x18)×1 + (이름 없음)(600x280x18)×1 | many | 바탕은 같음',
    ]);
    // 이름은 이쪽을, 자리는 저쪽을 가리킨다
    expect(await one([['가', hole(100), at], ['나', hole(200), LOW]], [['나', hole(300), at], ['가', hole(250, 70), LOW]])).toEqual([
      'unsure | 가(600x280x18)×1 + 나(600x280x18)×1 → 나(600x280x18)×1 + 가(600x280x18)×1 | clash | 바탕은 같음',
    ]);
  });
  it('거울 모양으로 바뀐 것, 넓은 면의 재질이 앞뒤로 다른 것, 홈의 폭과 턱', async () => {
    const mirror = shelf(undefined, HOLES.map((h) => ({ ...h, at: [600 - h.at[0], h.at[1]] as [number, number] })));
    // 판은 네모라 그대로 쓰고, 막힌 구멍을 다른 면에서 판다
    expect(await one([['선반', BASE, at]], [['선반', mirror, at]])).toEqual(['drill | 선반(600x280x18)×1 → 선반(600x280x18)×1 | name+place | mirror | pocket d8h10뒤@550,40 ⇒ pocket d8h10@550,40']);
    // 앞면은 흰색, 뒷면은 참나무 → 앞면은 참나무, 뒷면은 흰색(구멍 없는 네모 판은 뒤집으면 같다)
    const two = (e: Ents, top: boolean): Ents => ({ ...e, faces: e.faces!.map((f) => ({ ...f, mat: f.loops[0]!.every((v) => (top ? e.pts![v]![2] > 0.7 : e.pts![v]![2] < 0.01)) ? 1 : 0 })) });
    const plain = drilled([600, 280, 18]);
    expect(await one([['선반', two(plain, true), at]], [['선반', two(plain, false), at]])).toEqual([]);
    const cut = carved([600, 280, 18], [[0, 0, 0, 60, 50, 18]]);
    expect(await one([['선반', two(cut, true), at]], [['선반', two(cut, false), at]])).toEqual(['cut | 선반(600x280x18)×1 → 선반(600x280x18)×1 | name+place | swap']);
    const side = (...bites: [number, number, number, number, number, number][]): Part[] => [['옆판', carved([600, 280, 18], bites), at]];
    expect(await one(side([0, 40, 12, 600, 46, 18]), side([0, 40, 12, 600, 49, 18]))).toEqual([
      'drill | 옆판(600x280x18)×1 → 옆판(600x280x18)×1 | name+place |  | pocket 600x6h6 1→0 -[pocket 600x6h6@300,43] | pocket 600x9h6 0→1 +[pocket 600x9h6@300,44.5]',
    ]);
    expect(await one(side(), side([0, 260, 9, 600, 280, 18]))).toEqual(['drill | 옆판(600x280x18)×1 → 옆판(600x280x18)×1 | name+place |  | pocket 600x20h9 0→1 +[pocket 600x20h9@300,270] | 더 뚫기만']);
  });
  it('단위가 다른 두 파일과, 모형을 통째로 옮긴 것', async () => {
    const [a, b] = [room([['선반', BASE, at]], 0), room([['선반', shelf([640, 280, 18]), at]], 2)];
    const want = 'cut | 선반(600x280x18)×1 → 선반(640x280x18)×1 | name+place | size';
    const r = await compared(a, b);
    expect([said(r), r.units, r.moved]).toEqual([[want], ['inch', 'mm'], undefined]);
    // 앞 판의 선은 지금 장면의 좌표로(mm 파일이면 mm): 앞 선반은 x 18~618, z 300~318
    const line = r.items[0]!.lines!;
    const span = (l: Float64Array, c: number): number[] => l.reduce(([p, q], v, i) => (i % 3 === c ? [Math.min(p!, v), Math.max(q!, v)] : [p!, q!]), [Infinity, -Infinity]).map((v) => +v.toFixed(3));
    expect([span(line, 0), span(line, 2)]).toEqual([[18, 618], [300, 318]]);
    const far = (m: Model): Model => ({ ...m, root: { insts: m.root!.insts!.map((x) => ({ ...x, m: x.m!.map((v, i) => (i === 9 ? v + 200 : v)) })) } });
    const s = await compared(a, far(b));
    expect([said(s), s.moved]).toEqual([[want.replace('name+place', 'name')], true]);
  });
  it('더 나은 짝: 자리와 이름이 못하지 않고 하나는 낫거나(모양이 더 멀면 둘 다 나을 때만), 둘이 같으면 바뀐 것이 그 일부일 때', () => {
    const [P, N, L, W] = [4096, 256, 2, 4];
    expect([better(P | N, N), better(P, N), better(N, P), better(N | L, N | L | W), better(N | L, N | W), better(P | L, W), better(P | L | W, L), better(P | N | L | W, L), better(N, N)]).toEqual([true, false, false, true, false, true, false, true, false]);
  });
});

describe('572차 목록의 같은 부품 규칙', () => {
  it('깊이가 0.1 mm 안에서 다른 홈 둘은 적는 깊이가 하나로 모이든 둘로 갈리든 같은 부품이다', async () => {
    // 한쪽은 5.04 · 5.06(적으면 5와 5.1), 다른 쪽은 5.04 둘(적으면 5 하나)
    const e = (d: number): Ents => shelf(undefined, [H(100, 60, 4, 5.04), H(300, 90, 4, d)]);
    const r = await compared(room([['가', e(5.04), [18, 0, 300]], ['나', e(5.06), [18, 0, 500]]]), room([['가', e(5.06), [18, 0, 300]], ['나', e(5.04), [18, 0, 500]]]));
    expect([r.rows.filter((x) => x.depths.length).map((x) => x.count), said(r)]).toEqual([[2], []]);
  });
});

describe('572차 견주지 못하는 앞 판', () => {
  it('부품이 없는 앞 판이면 모두 새로 생긴 것이고, 그릴 것이 없으면 까닭을 알린다', async () => {
    const block = scene([['덩어리', drilled([100, 100, 100]), [0, 0, 0]]]);
    expect(said(await compared(block, room([]))).map((s) => s.slice(0, 14))).toEqual(['new | - → 측판(7', 'new | - → 뒤판(7']);
    const r = await answer({ root: {} }, room([]));
    expect([typeof r.plates, Object.keys(r.versus!)]).toEqual(['object', ['refused']]);
  });
});
