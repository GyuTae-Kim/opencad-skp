/**
 * 578차: 네모나지 않은 장부의 맞춤(src/convert/pegs.ts · tenons.ts · mates.ts) — 넣은 수로만 셈한 답(tests/pegents.ts)과 견준다.
 * (ㄱ) 꼴마다: 둥근 자리의 각진 장부 · 각진 자리의 둥근 장부 · 도미노 · 끝을 깎거나 둥글린 장부 · 판의 끝을 통째로 · 반턱은 전과 같다
 * (ㄴ) 따로 만든 조각: 두 자리를 더한 깊이
 * (ㄷ) 가구를 통째로: 문틀 · 책장 · 서랍
 * (ㄹ) 무작위: 임의의 자세 · 거울 · 늘임 · 차례 · 뒤집힌 면 · 나눈 면 · 겹 그룹 · 인치
 */
import { describe, expect, it } from 'vitest';
import type { PlateList } from '../../src/app/protocol';
import { openingScope, sceneToPlates } from '../../src/convert/platesjob';
import { skpToScene } from '../../src/index';
import { drilled, scene } from '../mateents';
import { bookcase, drawer, frame, looseParts, type LooseSpec, peg, pegCase, pegDiff, pegParts, pegSkip, type PegSpec, section } from '../pegents';
import { type Ents, mfcOf, type Model, vffOf } from '../twowriters';

function made(m: Model, of: (m: Model) => Uint8Array = vffOf): PlateList {
  const s = skpToScene(of(m), { name: 'm.skp', outline: true, extras: true, smooth: true });
  const r = sceneToPlates(s, 'm.skp', { ...openingScope(s), plates: { label: '{0}개 · 두께 {1}', guess: true } });
  if (typeof r.plates !== 'object') throw new Error('목록이 없음');
  return r.plates;
}
const two = (v: number): number => +v.toFixed(2);
/** 맞춤 하나: 크기 · 모퉁이 반지름 · 좁아진 끝 · 여유 · 겹침 */
const tenons = (l: PlateList, j: NonNullable<PlateList['joins']>[number]): string[] => (j.tenons ?? []).map((t) => [
  `${l.rows[j[t.of][0]]!.names[0]} ${[...t.size, t.long].map(two).join('×')}`, ...(t.r ? [`R${[...new Set(t.r.map(two))].join('~')}`] : []), ...(t.tip ? [`끝 ${two(t.tip)}`] : []), `여유 ${t.room.map((v) => (v === null ? '-' : two(v))).join('/')}`,
  ...(t.up ? [`뜸 ${two(t.up)}`] : []), ...(t.over ? [`겹침 ${t.over.map((v) => two(v!)).join('/')}`] : []), ...(t.jut ? [`모퉁이 ${t.jut.n}개 ${two(t.jut.by)}(R${two(t.jut.r)})${t.jut.never ? ' 크기' : ' 자리'}`] : []), ...(t.loose ? ['틈'] : []), ...(t.both === undefined ? [] : [`두 끝 ${two(t.both)}`]),
].join(' '));
const said = (l: PlateList): string[] => (l.joins ?? []).map((j) => [j.kind, ...(j.bite ? [`파고듦 ${two(j.bite)}`] : []), ...j.pairs.map((p) => p.what), ...tenons(l, j)].join(' · '));
const FLAT = [1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0, 1];
const pair = (s: PegSpec): PlateList => {
  const { hole, peg: tenon, at } = pegParts(s);
  const m = (k: number): number[] => [at[k]!, at[3 + k]!, at[6 + k]!];
  return made(scene([['가', hole, FLAT], ['나', tenon, [...m(0), ...m(1), ...m(2), ...at.slice(9).map((v) => v / 25.4), 1]]]));
};
const R = (r: number): PegSpec['r'] => [r, r, r, r];
const base: PegSpec = { at: 'face', hole: [50.4, 10.2, 27], r: R(5.1), peg: [50, 10, 25], own: 5, body: 'all' };
const CASES: [name: string, spec: Partial<PegSpec>, said: string][] = [
  ['둥근 장부가 둥근 자리에', {}, 'groove · 나 50×10×25 R5 여유 0.4/0.2/2'],
  ['각진 장부가 둥근 자리에: 네 모퉁이가 파고든다', { own: 0 }, 'groove · 나 50×10×25 여유 0.4/0.2/2 모퉁이 4개 1.9(R5.1) 크기'],
  ['각진 장부가 둥근 데를 피해 짧으면 맞는다', { own: 0, peg: [40.2, 10, 25] }, 'groove · 나 40.2×10×25 여유 10.2/0.2/2'],
  ['그 장부가 한쪽 끝으로 치우치면 두 모퉁이만, 옮기면 되는 것으로', { own: 0, peg: [40.2, 10, 25], by: [3, 0] }, 'groove · 나 40.2×10×25 여유 10.2/0.2/2 모퉁이 2개 0.73(R5.1) 자리'],
  ['둥근 장부가 각진 자리에: 살필 것이 아니고 틈만 남는다', { r: R(0) }, 'groove · 나 50×10×25 R5 여유 0.4/0.2/2 틈'],
  ['모퉁이를 자리와 같은 반지름으로 둥글린 장부', { r: R(3), own: 3 }, 'groove · 나 50×10×25 R3 여유 0.4/0.2/2'],
  ['모퉁이를 비스듬히 깎은 장부가 둥근 자리에', { own: 3, cut: true }, 'groove · 나 50×10×25 여유 0.4/0.2/2 모퉁이 4개 0.25(R5.1) 크기'],
  ['끝의 네 변을 3 깎았다', { r: R(0), own: 0, tip: { c: 3, by: [2, 2] } }, 'groove · 나 50×10×25 끝 3 여유 0.4/0.2/2'],
  ['끝의 폭 쪽만, 두께의 한쪽만 깎아도 깎지 않은 데에서', { r: R(0), own: 0, tip: { c: 3, by: [0, 4], one: true } }, 'groove · 나 50×10×25 끝 3 여유 0.4/0.2/2'],
  ['끝을 둥글렸다', { r: R(0), own: 0, tip: { c: 3, by: [3, 3], soft: true } }, 'groove · 나 50×10×25 끝 3 여유 0.4/0.2/2'],
  ['깎은 데만 들어 입구에 걸쳐도 크기는 깎지 않은 데의 것이다', { r: R(0), own: 0, tip: { c: 3, by: [2, 2] }, up: 23.5, body: 'none', hole: [50.4, 10.2, 1.5] }, 'groove · 나 50×10×1.5 끝 3 여유 0.4/0.2/0'],
  ['45°보다 눕혀 깎은 끝이 얕은 홈에', { r: R(0), own: 0, tip: { c: 1.5, by: [3, 3] }, up: 23.8, body: 'none', hole: [50.4, 10.2, 1.2] }, 'groove · 나 50×10×1.2 끝 1.5 여유 0.4/0.2/0'],
  ['판의 끝을 통째로, 옆이 둥근 판', { at: 'edge', body: 'none' }, 'groove · 나 50×10×25 R5 여유 0.4/0.2/2'],
  ['몸통과 두께가 같은 장부', { body: 'wide' }, 'groove · 나 50×10×25 R5 여유 0.4/0.2/2'],
  ['뚫린 둥근 자리를 지나 5 나온 장부', { at: 'through', peg: [50, 10, 41] }, 'groove · 나 50×10×41 R5 여유 0.4/0.2/-'],
  ['뒤가 둥근 홈에 각진 끝을 끝까지 밀었다: 앞으로 물리면 된다', { at: 'open', r: [0, 5.1, 5.1, 0], own: 0, by: [0.2, 0] }, 'groove · 나 50×10×25 여유 -/0.2/2 모퉁이 2개 2.04(R5.1) 자리'],
  ['크기가 모자라면서 모퉁이도 파고든다', { own: 0, peg: [51, 10, 25] }, 'groove · 나 51×10×25 여유 -0.6/0.2/2 모퉁이 4개 2.26(R5.1) 크기'],
  ['둥근 장부가 옆으로 치우친 것은 모퉁이로 거듭 말하지 않는다', { by: [0.8, 0] }, 'groove · 파고듦 0.59 · 나 50×10×25 R5 여유 0.4/0.2/2 겹침 0.6/0'],
  ['옆 벽에 겹친 채라 지금은 걸린 모퉁이가 없어도, 벽 사이 어디에서도 걸리면 들어가지 않는 것이다', { r: [0, 5.1, 5.1, 0], own: 4, peg: [50.3, 10, 25], by: [-1, 0] }, 'groove · 파고듦 0.95 · 나 50.3×10×25 R4 여유 0.1/0.2/2 겹침 0.95/0 모퉁이 2개 0.31(R5.1) 크기 틈'],
  ['어깨가 뜬 둥근 장부', { up: 1.5 }, 'groove · 나 50×10×23.5 R5 여유 0.4/0.2/2 뜸 1.5'],
];
describe('578차: 네모나지 않은 장부의 맞춤', () => {
  it.each(CASES)('%s', (_, spec, want) => {
    expect(said(pair({ ...base, ...spec })).join()).toBe(want);
  });
  it('옆면의 둥근 자리에 장부가 들면 붙은 판이 없는 구멍도, 짝이 없는 구멍도 아니다', () => {
    const l = pair({ ...base, at: 'edge', hole: [40.4, 10.2, 27], peg: [22, 10, 25], by: [9, 0] });
    expect([said(l), l.lone]).toEqual([['groove · 나 22×10×25 R5 여유 18.4/0.2/2'], undefined]);
    // 장부 없이 덮기만 한 판에서는 전과 같이 짝이 없는 구멍이다
    const lid = made(scene([['가', drilled([300, 36, 90], [{ on: 'z+', at: [150, 18], r: 5, half: 15, along: 0, depth: 20 }]), [0, 0, 0]], ['나', drilled([300, 90, 18]), [0, 0, 90]]]));
    expect(said(lid)).toEqual(['edge · only']);
  });
});

const loose = (o: Partial<LooseSpec>): string[] => {
  const l = made(scene(looseParts({ hole: [40.2, 10.2], deep: [21, 21], peg: [40, 10, 40], own: 5, inside: 20, ...o })));
  return said(l).filter((s) => s.startsWith('groove'));
};
describe('578차: 따로 만든 조각', () => {
  const at = 'groove · 조각 40×10×';
  it('두 자리를 더한 깊이에서 조각의 길이를 뺀 것이 여유다', () => {
    expect(loose({})).toEqual([`${at}20 R5 여유 0.2/0.2/1 두 끝 2`, `${at}20 R5 여유 0.2/0.2/1 두 끝 2`]);
    expect(loose({ deep: [30, 12], inside: 28.5 })).toEqual([`${at}28.5 R5 여유 0.2/0.2/1.5 두 끝 2`, `${at}11.5 R5 여유 0.2/0.2/0.5 두 끝 2`]);
    // 한쪽 바닥에 닿았으면 다른 쪽의 여유가 그대로 모두다
    expect(loose({ inside: 21 })).toEqual([`${at}21 R5 여유 0.2/0.2/0 두 끝 2`, `${at}19 R5 여유 0.2/0.2/2`]);
  });
  it('한쪽 바닥에 겹쳤어도 옮기면 들어가는 것과, 아예 긴 것을 가른다', () => {
    expect(loose({ inside: 22 })).toEqual([`groove · 파고듦 1 · 조각 40×10×22 R5 여유 0.2/0.2/2 겹침 0/0/1`, `${at}18 R5 여유 0.2/0.2/3 두 끝 2`]);
    expect(loose({ peg: [40, 10, 44], inside: 20 })).toEqual([`${at}20 R5 여유 0.2/0.2/-2`, `groove · 파고듦 3 · 조각 40×10×24 R5 여유 0.2/0.2/-2`]);
  });
  it('각진 조각은 두 자리에서 모퉁이가 파고들고, 각진 자리의 둥근 조각은 틈만 남는다', () => {
    expect(loose({ own: 0 })).toEqual(Array.from({ length: 2 }, () => `${at}20 여유 0.2/0.2/1 모퉁이 4개 1.97(R5.1) 크기 두 끝 2`));
    expect(loose({ round: false })).toEqual(Array.from({ length: 2 }, () => `${at}20 R5 여유 0.2/0.2/1 틈 두 끝 2`));
  });
});

describe('578차: 가구를 통째로', () => {
  const whole = (parts: [string, Ents, ...number[][]][]): string[] => {
    const l = made(scene(parts));
    return (l.joins ?? []).flatMap((j) => tenons(l, j).map((s) => `${l.rows[j.b[0]]!.names[0]} ← ${s}`)).sort();
  };
  it('문틀: 맞는 조각 둘, 각진 조각, 5 긴 조각', () => {
    const fits = '조각 40×10×20 R5 여유 0.2/0.2/1 두 끝 2';
    const bad = ['각진 조각 40×10×20 여유 0.2/0.2/1 모퉁이 4개 1.97(R5.1) 크기 두 끝 2', '긴 조각 40×10×22.5 R5 여유 0.2/0.2/-3'];
    expect(whole(frame())).toEqual(['가로대', '세로대'].flatMap((b) => [...bad, fits, fits].map((s) => `${b} ← ${s}`)).sort());
  });
  it('책장: 뒤가 둥근 홈의 끝까지 민 선반은 두 모퉁이가 파고들고, 그 앞에서 끝난 선반은 맞는다', () => {
    expect(whole(bookcase())).toEqual(['선반 250×18×7.5', '선반 250×18×7.5', '선반 250×18×7.5', '선반 250×18×7.5', '짧은 선반 240×18×7.5', '짧은 선반 240×18×7.5'].map((s) => `옆판 ← ${s} 여유 -/0.2/0.5${s.startsWith('짧') ? '' : ' 모퉁이 2개 3.7(R9.1) 자리'} 두 끝 1`));
  });
  it('서랍: 밑판의 네 변은 마주 보는 끝끼리 더한다', () => {
    expect(whole(drawer())).toEqual(['앞 ← 밑판 380×6×4 여유 -/0.2/2 두 끝 1', '앞 ← 밑판 380×6×7 여유 -/0.2/1 겹침 0/0/1', '옆 ← 밑판 281×6×5 여유 -/0.2/1 두 끝 2', '옆 ← 밑판 281×6×5 여유 -/0.2/1 두 끝 2']);
  });
});

describe('578차: 무작위', () => {
  it('적은 크기 · 여유 · 겹침 · 모퉁이가 넣은 수로 셈한 답과 같다', () => {
    let seed = 57821;
    const roll = (): number => (seed = (seed * 48271) % 2147483647) / 2147483647;
    const bad: string[] = [];
    const tally: Record<string, number> = {}, left: Record<string, number> = {};
    for (let k = 0; k < 50; k++) {
      const c = pegCase(roll);
      const l = made(c.model, k % 3 ? vffOf : mfcOf);
      const why = pegSkip(c, l);
      if (why) {
        left[why] = (left[why] ?? 0) + 1;
        continue;
      }
      for (const t of c.tags.slice(13)) tally[t] = (tally[t] ?? 0) + 1;
      const diff = pegDiff(l, c.want, c.slack);
      if (diff) bad.push(`${k} ${c.tags.join()} ${diff}`);
    }
    expect(bad).toEqual([]);
    expect(tally).toEqual({ 들어감: 8, '덜 들어감': 5, '한쪽이 겹침': 4, '들어가지 않음': 18, '모퉁이가 치우쳐 겹침': 3, '모퉁이가 커서 들어가지 않음': 4, '모퉁이에 틈': 12, '끼운 것이 아님': 3 });
    expect(left).toEqual({ '모퉁이의 겹침이 있고 없음의 경계에 있음': 2, '옆면에 낸 모퉁이만 둥근 자리를 읽지 못함(edge, 자리 part)': 2, '옆면에 낸 모퉁이만 둥근 자리를 읽지 못함(edge, 자리 some)': 1 });
  });
  it('단면을 나눈 토막의 수가 달라도 반지름과 여유는 같다', () => {
    const [w, t] = [40, 10];
    for (const n of [4, 6, 24, 48]) {
      const parts = looseParts({ hole: [40.2, 10.2], deep: [21, 21], peg: [w, t, 40], own: 5, inside: 20 });
      parts[2]![1] = peg([[0, section(w, t, 5, n)], [40, section(w, t, 5, n)]]);
      expect([n, said(made(scene(parts))).filter((s) => s.startsWith('groove'))[0]]).toEqual([n, 'groove · 조각 40×10×20 R5 여유 0.2/0.2/1 두 끝 2']);
    }
  });
});
