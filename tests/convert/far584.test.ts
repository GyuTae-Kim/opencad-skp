/**
 * 584차: 원점에서 먼 데에 비스듬히 놓은 판(SkpOptions.fine — 부품과 윤곽을 재는 워커는 좌표를 64비트로 받는다). 멀리 있는 것과 원점에 있는 것의 답이 글자까지 같다.
 * 전에는 32비트 좌표가 40 m에서 0.003 mm씩 어긋나, 칠이 바뀌는 데에서 한 변이 둘로 나뉘었다. 꼴과 거리를 넓힌 견줌은 따로 한 번 했다(README)
 */
import { describe, expect, it, vi } from 'vitest';
import type { MeshResult, PlateList, PlateLoop } from '../../src/app/protocol';
import { cutScene } from '../../src/convert/cut';
import { sceneToOutline } from '../../src/convert/outlinejob';
import { openingScope, sceneToPlates } from '../../src/convert/platesjob';
import { skpToScene } from '../../src/index';
import { lapScene, rolledLap } from '../lapents';
import { spin, T } from '../plateents';
import { type Ents, type Model, vffOf } from '../twowriters';
import { scene } from '../versusents';
import { wholeEnts } from '../wholeents';

const one = (m: number | undefined) => [m, m] as const;
/** 네 변을 0.6까지만 칠한 판. 거기에 점이 하나씩 있다 */
const board = (k: number): Ents => {
  const [L, D] = [400 + 13.7 * k, 200 + 7.1 * k];
  return wholeEnts({ corners: [[0, 0], [L, 0], [L, D], [0, D]], thick: 18, tags: [], sides: [0, 1, 2, 3].map(() => ({ cuts: [0.6], mats: [one(1), one(undefined)] })) }, 0);
};
const read = (k: number, m: number) => skpToScene(vffOf(scene([['P', board(k), T(spin(15 * k + 7), m * 1000, m * 700)]], { materials: ['O', 'W'].map((name) => ({ name, rgb: [1, 2, 3] })) })), { name: 'a.skp', outline: true, extras: true, smooth: true, fine: true });
const near = (_: string, v: unknown): unknown => (typeof v === 'number' ? +v.toFixed(3) + 0 : v);
/** 목록과 도형. 놓인 자리(장면 좌표)와 고리를 어느 귀에서 시작했는지는 빼고 */
function told(k: number, m: number): { text: string; edges: number } {
  const s = read(k, m);
  const r = sceneToPlates(s, 'a.skp', { ...openingScope(s), plates: { label: '{0}', guess: false } });
  const { rows } = r.plates as PlateList;
  const loops = (l: readonly PlateLoop[]): string[] => l.map((x) => { const g = x.segs.map((v) => JSON.stringify(v, near)); const i = g.indexOf([...g].sort()[0]!); return `${x.layer} ${[...g.slice(i), ...g.slice(0, i)].join()}`; });
  return { text: JSON.stringify([rows.map(({ nodes: _, ...x }) => x), r.shapes!.map(loops)], near), edges: r.shapes![0]!.find((l) => l.layer === 'OUTLINE')!.segs.length };
}
/** 「2D 윤곽(DXF)」의 꼭짓점. cut: 두께 5 mm에서 자른 단면 */
function outline(k: number, m: number, cut: boolean): string[] {
  const s = read(k, m);
  const r = sceneToOutline(s, 'a.skp', { ...openingScope(s), outline: { from: [0, 0, 1, 0] }, ...(cut ? { cuts: [{ normal: [0, 0, 1], offset: 5 / 25.4 }] } : {}) } as Parameters<typeof sceneToOutline>[2], cut ? cutScene : undefined);
  return [...new TextDecoder().decode(r.data).matchAll(/\n 10\r?\n(-?[\d.]+)\r?\n 20\r?\n(-?[\d.]+)/g)].map((x) => [x[1], x[2]].map((v) => String(+(+v!).toFixed(2) + 0)).join()).sort();
}

describe('584차: 원점에서 먼 판', () => {
  it('40 · 80 · 500 m에 비스듬히 놓은 판의 변은 넷이고, 목록과 도형은 원점에 있는 것과 같다', () => {
    const off: string[] = [];
    // 32비트로는 3 · 4 · 28번이 80 m에서, 8 · 13번이 40 m에서 변이 다섯이나 여섯으로 나뉘었다
    for (const k of [0, 3, 4, 8, 13, 28]) {
      const here = told(k, 0);
      for (const m of [40, 80, 500]) {
        const far = told(k, m);
        if (far.edges !== 4) off.push(`${k}/${m} m: 변 ${far.edges}`);
        else if (far.text !== here.text) off.push(`${k}/${m} m: 글이 다름`);
      }
    }
    expect(off).toEqual([]);
  });
  it('홈이 0.4 mm 모자라 양쪽으로 꼭 0.2 mm씩 겹친 반턱은 어디에 놓였든 같은 말을 한다(검토)', () => {
    // rolledLap의 이 씨가 그런 반턱이다. 0.2 mm는 붙은 것으로 칠 거리와 같아, 끝자리의 어림으로 25 m에서만 「파고듦」이라 했다
    let seed = 7919 * 7001 + 13;
    const roll = (): number => (seed = (seed * 48271) % 2147483647) / 2147483647;
    for (let i = 0; i < 5; i++) roll();
    const { c, look } = rolledLap(roll);
    const m = lapScene(c, look) as Model;
    const [here, far] = [0, 25].map((at) => {
      const defs = [...(m.defs ?? []), { name: '한동', kind: 'group' as const, ents: m.root }];
      const s = skpToScene(vffOf({ ...m, defs, root: { insts: [{ kind: 'group', def: defs.length - 1, m: T(spin(33), at * 1000, at * 700) }] } }), { name: 'a.skp', outline: true, extras: true, smooth: true, fine: true });
      return JSON.stringify((sceneToPlates(s, 'a.skp', { ...openingScope(s), plates: { label: '{0}', guess: false } }).plates as PlateList).joins!.map(({ bite, teeth }) => ({ bite, room: teeth?.map((t) => t.room) })), near);
    });
    expect(here).toMatch(/-0\.4/);
    expect(far).toBe(here);
  });
  it('면과 단면의 2D 윤곽도 같다', () => {
    const off: string[] = [];
    for (const cut of [false, true])
      for (const k of [3, 8, 13]) {
        const here = outline(k, 0, cut);
        expect(here.length).toBeGreaterThan(4);
        for (const m of [40, 80]) if (outline(k, m, cut).join() !== here.join()) off.push(`${cut ? '단면' : '면'} ${k}/${m} m`);
      }
    expect(off).toEqual([]);
  });
  it('해석 워커가 부품과 윤곽을 재는 요청에서 이 선택을 쓴다', async () => {
    // 워커 모듈을 이 스레드에서 불러 요청 하나를 보낸다(풀기 워커는 만들지 못해 같은 스레드에서 푼다)
    const got: { result?: MeshResult; message?: string }[] = [];
    const scope: { onmessage?: (ev: { data: unknown }) => Promise<void>; postMessage: (m: (typeof got)[number] & { type: string }) => void } = { postMessage: (m) => void (m.type === 'progress' || got.push(m)) };
    vi.stubGlobal('self', scope);
    try {
      await import('../../src/worker/parse.worker');
    } finally {
      vi.unstubAllGlobals();
    }
    const bytes = vffOf(scene([['P', board(8), T(spin(127), 40000, 28000)]], { materials: ['O', 'W'].map((name) => ({ name, rgb: [1, 2, 3] })) }));
    const s = read(8, 40);
    const ask = (extra: object) => scope.onmessage!({ data: { id: 1, type: 'mesh', file: new Blob([bytes as BlobPart]), name: 'a.skp', format: 'dxf', scope: { ...openingScope(s), ...extra } } });
    await ask({ plates: { label: '{0}', guess: false } });
    await ask({ outline: { from: [0, 0, 1, 0] } });
    expect(got.map((m) => m.message)).toEqual([undefined, undefined]);
    // 32비트로 읽으면 이 판의 변은 여섯이다
    expect(got[0]!.result!.shapes![0]!.find((l) => l.layer === 'OUTLINE')!.segs.length).toBe(4);
    expect(new TextDecoder().decode(got[1]!.result!.data)).toBe(new TextDecoder().decode(sceneToOutline(s, 'a.skp', { ...openingScope(s), outline: { from: [0, 0, 1, 0] } }).data));
  });
  it('좌표는 고른 때만 64비트다. 화면에 넘기는 장면은 전과 같은 32비트', () => {
    const bytes = vffOf(scene([['P', board(1), T(spin(22), 40000, 28000)]]));
    const [plain, fine] = [{}, { fine: true }].map((o) => skpToScene(bytes, { name: 'a.skp', outline: true, extras: true, smooth: true, ...o })) as [ReturnType<typeof skpToScene>, ReturnType<typeof skpToScene>];
    for (const [s, C] of [[plain, Float32Array], [fine, Float64Array]] as const) expect([...s.meshes, ...s.lines].every((x) => x.positions instanceof C)).toBe(true);
    // 값은 같은 수를 32비트로 적은 것이다
    expect(Float32Array.from(fine.meshes[0]!.positions)).toEqual(plain.meshes[0]!.positions);
  });
});
