/**
 * 574차: 옆면에 칠한 재질이 어느 변의 어디에 얼마나 있나(src/convert/rims.ts) — 손으로 아는 판과, 답을 함께 짓는 무작위 판(tests/riments.ts — 큰 수는 따로 한 번 견주었다: README).
 */
import { describe, expect, it } from 'vitest';
import type { PlateList, PlateRim, PlateRow } from '../../src/app/protocol';
import { openingScope, sceneToPlates } from '../../src/convert/platesjob';
import { skpToScene } from '../../src/index';
import { bigIn } from '../bigsize';
import { I, MIRROR, type P2, rect, spin, T } from '../plateents';
import { type Paint, panelEnts, rimCase, rimDiff } from '../riments';
import { type Ents, mfcOf, type Model, type V, vffOf } from '../twowriters';
import { compared, scene } from '../versusents';

const NAMES = ['오크', '흰띠', '검은띠'];
const MATS = { materials: NAMES.map((name) => ({ name, rgb: [180, 150, 100] as V })) };
const [OAK, WHITE, BLACK] = [0, 1, 2];
/** 네모난 판(길이 × 폭 × 18): sides는 아래·오른쪽·위·왼쪽 변의 재질 */
type Sides = readonly (number | undefined)[];
const box = (w: number, d: number, sides: Sides, face: number | undefined = OAK, how: Partial<Paint> = {}): Ents =>
  panelEnts({ outline: rect(w, d), levels: [{ z: 0 }, { z: 18 }], paint: sides.map((out) => [{ out, ...how }]), top: { out: face, ...how }, bottom: { out: face, ...how } });
const list = (m: Model, bytes = vffOf(m)): PlateList => {
  const s = skpToScene(bytes, { name: 'a.skp', outline: true, extras: true, smooth: true });
  return sceneToPlates(s, 'a.skp', { ...openingScope(s), plates: { label: '{0} {1}', guess: false } }).plates as PlateList;
};
const SIDE = ['왼', '오', '위', '아래', '비스듬', '휨'];
const brief = (l: readonly PlateRim[] = []): string[] =>
  l.map((r) => [r.mat, r.around ? '둘레' : r.spans.map((s) => `${SIDE[s.side]}${+s.len.toFixed(1)}${Math.abs(s.edge - s.len) > 0.1 ? `/${+s.edge.toFixed(1)}` : ''}${s.thin ? '얇게' : ''}`).join(' '), `모두 ${+r.all.toFixed(1)}`, r.vary ? '다름' : '', r.inner ? `안쪽 ${+r.inner.toFixed(1)}` : ''].filter(Boolean).join(' · '));
const one = (e: Ents, at: number[] = T(I)): string[] => {
  const { rows } = list(scene([['가', e, at]], MATS));
  expect(rows).toHaveLength(1);
  return brief(rows[0]!.rims);
};

describe('574차 옆면 재질의 변', () => {
  it('변마다의 길이를 재질끼리 모으고 개수를 곱한다. 옆면을 칠하지 않은 판에는 없다', () => {
    const e = box(1200, 400, [WHITE, BLACK, WHITE, undefined]);
    const { rows } = list(scene([['선반', e, T(I), T(spin(30), 0, 900), T(I, 0, 0, 300)], ['민판', box(700, 300, [undefined, undefined, undefined, undefined]), T(I, 2000)], ['통판', box(600, 300, [OAK, OAK, OAK, OAK]), T(I, 4000)]], MATS));
    expect(rows.map((r) => [r.names[0], r.count, r.edges, brief(r.rims)])).toEqual([
      ['선반', 3, ['흰띠', '검은띠'], ['흰띠 · 위1200 아래1200 · 모두 7200', '검은띠 · 오400 · 모두 1200']],
      ['민판', 1, [], []],
      ['통판', 1, [], ['오크 · 둘레 · 모두 1800']],
    ]);
    expect(['rims' in rows[1]!, rows[2]!.rims![0]!.len]).toEqual([false, 1800]);
  });
  it('앞뒤가 뒤집힌 면은 바깥을 보는 쪽의 재질이다(재질·옆면 재질 칸도). 안쪽만 칠했으면 안쪽을 본다', () => {
    for (const rev of [false, true]) {
      const e = box(1000, 300, [WHITE, undefined, undefined, undefined], OAK, { in: BLACK, rev });
      const r = list(scene([['가', e, T(MIRROR, 1000)]], MATS)).rows[0]!;
      expect([rev, r.mats, r.edges, r.rims?.find((x) => x.mat === '흰띠')?.len]).toEqual([rev, ['오크'], expect.arrayContaining(['흰띠']), 1000]);
    }
  });
  it('재질이 바뀌거나 턱으로 끊긴 데서 나뉘고, 두께를 나눠 칠한 것은 일부만이다', () => {
    const paint = (...l: (number | undefined)[]): Paint[] => l.map((out) => ({ out }));
    // 아래 변의 600에서 재질이 바뀌고(한 줄의 두 토막), 위 변은 두께를 반씩 칠했다
    const outline: P2[] = [[0, 0], [600, 0], [1000, 0], [1000, 300], [0, 300]];
    const e = panelEnts({ outline, levels: [{ z: 0 }, { z: 9 }, { z: 18 }], paint: [paint(WHITE, WHITE), paint(BLACK, BLACK), paint(undefined, undefined), paint(WHITE, BLACK), paint(undefined, undefined)], one: [true, true, true, false, true], top: { out: OAK }, bottom: { out: OAK } });
    const [white, black] = one(e);
    // 어느 쪽이 위로 놓이는지는 앱이 정한다(앞뒤가 같은 판)
    expect([white, black].map((s) => s!.replace(/위|아래/g, '긴'))).toEqual(['흰띠 · 긴1000얇게 긴600/1000 · 모두 1600', '검은띠 · 긴1000얇게 긴400/1000 · 모두 1400']);
    // ㄴ자로 꺾인 판의 같은 쪽을 보는 두 변은 저마다
    const el: P2[] = [[0, 0], [900, 0], [900, 200], [300, 200], [300, 500], [0, 500]];
    const l = one(panelEnts({ outline: el, levels: [{ z: 0 }, { z: 18 }], paint: el.map(() => paint(WHITE)), top: { out: OAK }, bottom: { out: OAK } }));
    expect(l).toEqual(['흰띠 · 둘레 · 모두 2800']);
    const some = one(panelEnts({ outline: el, levels: [{ z: 0 }, { z: 18 }], paint: el.map((_, i) => paint(i === 2 || i === 4 ? WHITE : undefined)), top: { out: OAK }, bottom: { out: OAK } }));
    expect(some[0]!.replace(/위|아래/g, '긴').split(' · ')).toEqual(['흰띠', '긴600 긴300', '모두 900']);
  });
  it('관통 구멍의 둘레는 따로 적고 합에 넣지 않는다', () => {
    const e = panelEnts({
      outline: rect(800, 500), levels: [{ z: 0 }, { z: 18 }], paint: [[{ out: WHITE }], [{}], [{}], [{}]], top: { out: OAK }, bottom: { out: OAK },
      holes: [{ pts: [[200, 200], [200, 300], [400, 300], [400, 200]], paint: [WHITE, WHITE, WHITE, WHITE].map((out) => ({ out })) }],
    });
    expect(one(e)[0]).toMatch(/^흰띠 · (위|아래)800 · 모두 800 · 안쪽 600$/);
  });
  it('정사각 판: 칠한 변이 돌려서 맞으면 한 줄이고, 이웃한 두 변과 마주 본 두 변은 다른 줄이다', () => {
    const { rows } = list(scene([['가', box(600, 600, [WHITE, WHITE, undefined, undefined]), T(I), T(spin(90), 2000)], ['나', box(600, 600, [undefined, undefined, WHITE, WHITE]), T(I, 0, 900)], ['다', box(600, 600, [WHITE, undefined, WHITE, undefined]), T(I, 3000)]], MATS));
    expect(rows.map((r) => [r.count, r.rims!.map((x) => [x.spans.length, x.all])]).sort()).toEqual([[1, [[2, 1200]]], [3, [[2, 3600]]]]);
  });
  it('연귀로 깎은 변: 엣지의 재질이 다르면 다른 부품이고, 칠하지 않은 것이나 넓은 면의 재질로는 가르지 않는다', () => {
    const miter = (mat: number | undefined): Ents =>
      panelEnts({ outline: rect(900, 300), levels: [{ z: 0, in: [18, 0, 0, 0] }, { z: 18 }], paint: [[{ out: mat }], [{ out: WHITE }], [{}], [{}]], top: { out: OAK }, bottom: { out: OAK } });
    const rows = (...mats: (number | undefined)[]): PlateRow[] => list(scene(mats.map((m, i) => ['가', miter(m), T(I, 0, 500 * i)]), MATS)).rows;
    expect(rows(WHITE, BLACK).map((r) => r.count)).toEqual([1, 1]);
    expect(rows(WHITE, WHITE).map((r) => [r.count, r.slope, brief(r.rims)])).toEqual([[2, true, [expect.stringMatching(/^흰띠 · (왼|오)300 (위|아래)900 · 모두 2400$/)]]]);
    expect(rows(OAK, undefined).map((r) => r.count)).toEqual([2]);
  });
});

describe('574차 무작위 판: 답과 같은 변, 같은 길이, 같은 자리', () => {
  it('임의 각도·거울·늘임, 뒤집힌 면, 안팎이 다른 재질, 물려받은 재질, 나뉜 면, 턱·홈·구멍·연귀·휜 변', () => {
    let seed = 1187;
    const roll = (): number => (seed = (seed * 48271) % 2147483647) / 2147483647;
    const all = bigIn(200, 60);
    const [bad, tags, skipped]: [string[], Set<string>, string[]] = [[], new Set(), []];
    let spans = 0;
    for (let k = 0; k < all; k++) {
      const from = seed;
      const c = rimCase(roll);
      const s = skpToScene(k % 2 ? mfcOf(c.m) : vffOf(c.m), { name: 'a.skp', outline: true, extras: true, smooth: true });
      const r = sceneToPlates(s, 'a.skp', { ...openingScope(s), plates: { label: '{0} {1}', guess: false } });
      const { rows, other } = r.plates as PlateList;
      if (rows.length !== 1) {
        skipped.push(`${from} ${other.map((o) => o.why).join()} ${c.tags.includes('연귀')}`);
        continue;
      }
      spans += c.truth.wants.length;
      for (const t of c.tags) tags.add(t);
      const say = rimDiff(rows[0]!, r.shapes![0]!, c.truth, c.names);
      if (say) bad.push(`${from} ${c.tags.join()}: ${say.slice(0, 200)}`);
    }
    expect(bad).toEqual([]);
    // 답을 짓지 못한 것(연귀의 안쪽 윤곽이 스스로 엇갈린 모형)은 없다
    expect(skipped).toEqual([]);
    expect(spans).toBeGreaterThan(5 * all);
    expect([...tags].sort()).toEqual(expect.arrayContaining(['거울', '그룹에 칠함', '꺾인 판', '늘임', '둥근 모서리', '뒤집힌 면', '비스듬한 변', '안팎이 다름', '연귀', '파낸 상자']));
  });
});

describe('574차 두 판에서 달라진 옆면 재질', () => {
  it('자리만 옮긴 것도 안다. 앞 판의 변은 지금 판에서 본 쪽으로 옮겨 적는다', async () => {
    const at = (k: number): V => [0, 700 * k, 0];
    const parts = (sides: Sides[], turn: (k: number) => number[] | V): Model => scene(sides.map((s, k) => [`판${k}`, box(1000 + 50 * k, 400, s), turn(k)]), MATS);
    const none = undefined;
    const r = await compared(
      parts([[WHITE, none, none, none], [WHITE, none, none, none], [WHITE, none, none, none], [WHITE, none, WHITE, none]], at),
      // 그대로를 180° 돌려 놓음, 긴 변에서 짧은 변으로, 재질이 바뀜, 하나를 뗌
      parts([[WHITE, none, none, none], [none, WHITE, none, none], [BLACK, none, none, none], [WHITE, none, none, none]], (k) => (k ? at(k) : T(spin(180), 1000, 400))),
    );
    const got = r.items.map((x) => [r.now[x.now[0]!.row]!.names[0], x.what, x.diff?.edges, brief(x.rims).map((s) => s.replace(/ · 모두.*/, '').replace(/위|아래/g, '긴')), brief(r.now[x.now[0]!.row]!.rims).map((s) => s.replace(/ · 모두.*/, '').replace(/위|아래/g, '긴').replace(/왼|오/g, '짧은'))]);
    expect(got.sort()).toEqual([
      ['판0', 'same', undefined, [], ['흰띠 · 긴1000']],
      ['판1', 'edge', true, ['흰띠 · 긴1050'], ['흰띠 · 짧은400']],
      ['판2', 'edge', true, ['흰띠 · 긴1100'], ['검은띠 · 긴1100']],
      ['판3', 'edge', true, ['흰띠 · 긴1150 긴1150'], ['흰띠 · 긴1150']],
    ]);
  });
  it('무작위: 돌려서 맞으면 그대로이고, 아니면 가장 길게 맞는 쪽으로 포갠다', async () => {
    let seed = 505;
    const roll = (): number => (seed = (seed * 48271) % 2147483647) / 2147483647;
    const pick = (): number | undefined => [undefined, WHITE, BLACK][Math.floor(3 * roll())];
    const sides = (): Sides => [pick(), pick(), pick(), pick()];
    const n = 40;
    const all = Array.from({ length: n }, (_, k) => {
      const was = sides();
      // 셋에 하나는 넷 가운데 하나만 바꾸고, 셋에 하나는 그대로, 나머지는 새로
      const now = k % 3 === 0 ? was : k % 3 === 1 ? was.map((m, i) => (i === k % 4 ? pick() : m)) : sides();
      return { was, now, w: 700 + 30 * k, turn: [0, 90, 180, 30][Math.floor(4 * roll())]! };
    });
    const model = (what: 'was' | 'now'): Model => scene(all.map((x, k) => [`판${k}`, box(x.w, 300, x[what]), what === 'now' ? T(spin(x.turn), 3000 * k, 0) : T(I, 3000 * k, 0)]), MATS);
    const r = await compared(model('was'), model('now'));
    expect(r.items).toHaveLength(n);
    let changed = 0;
    for (const x of r.items) {
      const row = r.now[x.now[0]!.row]!;
      const { was, now, w } = all[Number(row.names[0]!.slice(1))]!;
      const long = [w, 300, w, 300];
      // 아래·오른쪽·위·왼쪽 → 네 가지로 포개기
      const turns = [[0, 1, 2, 3], [2, 1, 0, 3], [0, 3, 2, 1], [2, 3, 0, 1]].map((t) => t.map((i) => was[i]));
      const agree = (t: Sides): number => t.reduce<number>((s, m, i) => s + (m !== undefined && m === now[i] ? long[i]! : 0), 0);
      const same = turns.some((t) => t.every((m, i) => m === now[i]));
      expect([row.names[0], x.what]).toEqual([row.names[0], same ? 'same' : 'edge']);
      if (same) continue;
      changed++;
      const seats = new Map(row.rims?.flatMap((m) => m.spans.map((s): [string, number] => [`${m.mat}${s.side}`, s.len])));
      const got = (x.rims ?? []).reduce((v, m) => v + m.spans.reduce((a, s) => a + (seats.get(`${m.mat}${s.side}`) ?? 0), 0), 0);
      expect([row.names[0], Math.round(got)]).toEqual([row.names[0], Math.max(...turns.map(agree))]);
    }
    expect(changed).toBeGreaterThan(10);
  });
});
