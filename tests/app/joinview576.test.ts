// @vitest-environment jsdom
/**
 * 576차: 서로 파여 물린 자리의 줄(src/app/joinview.ts) — 손가락은 판마다 한 마디로 묶고, 반턱과 턱은 자리마다. 셈은 convert/laps576이 본다.
 * 목록 · CSV · 이름표가 부르는 이름 · 3D 보기의 네모 · 붙는 변의 엣지가 같은 것을 말하는지와 네 언어
 */
import { afterEach, describe, expect, it } from 'vitest';
import { createDoc, type SkpDoc } from '../../src/app/doc';
import { exportScope } from '../../src/app/exportparts';
import { installLocalization, mixText } from '../../src/app/i18n';
import { joinDetails, joinName, joinRows, joinsCsv, JoinsView } from '../../src/app/joinview';
import { frameFor, svgEl, type Overlay, type Painter } from '../../src/app/overlay';
import type { PlateJoin, PlateList, PlateTooth } from '../../src/app/protocol';
import { sceneToPlates } from '../../src/convert/platesjob';
import { skpToScene } from '../../src/index';
import { crossCase, fingerCase, type LapCase, lapScene, rabbetCase } from '../lapents';
import { drilled, scene } from '../mateents';
import { type Model, type V, vffOf } from '../twowriters';

type Made = { list: PlateList; d: SkpDoc };
function made(m: Model): Made {
  const b = vffOf(m);
  const d = createDoc('장.skp', b.length, { scene: skpToScene(b, { name: '장.skp', outline: true, extras: true, smooth: true }), ms: 1 });
  const r = sceneToPlates(d.scene, '장.skp', { ...exportScope(d, { sel: null, pictures: false, edges: false }), plates: { label: '{0}개 · 두께 {1}', guess: false } });
  return { list: r.plates as PlateList, d };
}
/** 두 판의 이름을 정하고, mats: 판마다 온 면에 칠한 재질 */
const of = (c: LapCase, names = ['Side', 'Top'], mats: (number | undefined)[] = []): Made => {
  const m = lapScene(c);
  return made({ ...m, materials: ['Birch', 'White'].map((name) => ({ name, rgb: [200, 180, 150] as V })), defs: m.defs!.map((d, k) => ({ ...d, name: names[k]!, ents: { ...d.ents, faces: d.ents.faces!.map((f) => (mats[k] === undefined ? f : { ...f, mat: mats[k] })) } })) });
};
const n1 = (v: number): string => String(+v.toFixed(1)), n2 = (v: number): string => String(+v.toFixed(2));
const said = ({ list }: Made, edging: string[] = []): string[] => joinRows(list).map((x) => [x.look ? '!' : ' ', mixText(joinName(list, x)), joinDetails(list, x, n1, n2, 'mm', new Set(edging)).map(mixText).join(' · ')].join('|'));
async function inLanguage<T>(code: string, run: () => T): Promise<T> {
  const was = location.pathname + location.search;
  const root = document.body.appendChild(document.createElement('div'));
  let dispose: (() => void) | undefined;
  try {
    history.replaceState(null, '', `/opencad-skp/${code}/`);
    dispose = await installLocalization(root);
    return run();
  } finally {
    dispose?.();
    root.remove();
    history.replaceState(null, '', was);
  }
}
const T: [number, number] = [18, 18];
const FIVE = [0, 40, 80, 120, 160, 200];
const flat = { wide: [60, 80] as [number, number], high: T, dig: [9, 9] as [number, number] };
afterEach(() => document.body.replaceChildren());

describe('576차: 물린 자리의 줄', () => {
  it('손가락은 판마다 한 마디: 여유가 서로 다르면 가장 작은 것과 큰 것', () => {
    expect(said(of(fingerCase({ cuts: FIVE, gaps: [0, 0, 0, 0], thick: T, long: T })))).toEqual([' |1. Side ↔ 2. Top|손가락 장부로 물림 · 200 × 18 mm · 1. Side의 손가락 3개(폭 40, 깊이 18 mm): 여유 폭 쪽 0 mm · 2. Top의 손가락 2개(폭 40, 깊이 18 mm): 여유 폭 쪽 0 mm']);
    expect(said(of(fingerCase({ cuts: [0, 30, 80, 110, 200], gaps: [0.2, 0.4, 0.2], thick: T, long: T })))).toEqual([' |1. Side ↔ 2. Top|손가락 장부로 물림 · 200 × 18 mm · 1. Side의 손가락 2개(폭 29.7~29.9, 깊이 18 mm): 여유 폭 쪽 0.6 mm · 2. Top의 손가락 2개(폭 49.7~89.9, 깊이 18 mm): 여유 폭 쪽 0.6 mm']);
    expect(said(of(fingerCase({ cuts: FIVE, gaps: [0.2, 0.4, 0, 0.6], thick: T, long: T })))[0]).toContain('2. Top의 손가락 2개(폭 39.7, 깊이 18 mm): 여유 폭 쪽 0.6 mm');
    expect(said(of(fingerCase({ cuts: FIVE, gaps: [0, 0.2, 0.3, 0], thick: T, long: T })))[0]).toContain('2. Top의 손가락 2개(폭 39.9, 깊이 18 mm): 여유 폭 쪽 0.2~0.3 mm');
  });
  it('살필 것: 들어가지 않음 · 한쪽이 겹침 · 덜 들어감 · 빈 자리의 기준이 꼴에 따라 달라지지 않는다', () => {
    const look = (c: LapCase): string => said(of(c))[0]!;
    // 넓다: 손가락, 십자, 따로 적는 곁의 겹침
    expect(look(fingerCase({ cuts: [0, 40, 80, 120], gaps: [-0.4, -0.2], thick: T, long: T }))).toBe('!|1. Side ↔ 2. Top|손가락 장부로 물림 · 120 × 18 mm · 0.4 mm 파고듦 · 2. Top의 들어가지 않는 손가락 1개(폭 40.3, 깊이 18 mm): 모자람 폭 쪽 0.6 mm · 1. Side의 한쪽이 겹친 손가락 2개(폭 40.1~40.2, 깊이 18 mm): 겹침 폭 쪽 0.2~0.4 mm');
    expect(look(crossCase({ ...flat, room: [-0.4, 0.2] }))).toBe('!|1. Top ↔ 2. Side|십자 반턱으로 물림 · 80 × 60 mm · 1. Top의 들어가지 않는 자리 1곳(폭 80, 깊이 9 mm): 모자람 폭 쪽 0.4 mm · 2. Side의 물린 자리 1곳(폭 60, 깊이 9 mm): 여유 폭 0.2, 깊이 0 mm');
    expect(look(rabbetCase({ size: [12, 9], thick: [18, 12], off: [-0.4, 0.2] }))).toBe('!|2. Top → 1. Side|턱에 놓음 · 180 × 11.6 mm · 0.4 mm 파고듦 · 턱(폭 12, 깊이 9 mm): 겹침 폭 쪽 0.4 mm');
    // 치우쳤다
    expect(look(fingerCase({ cuts: [0, 40, 80, 120], gaps: [-0.3, 0.9], thick: T, long: T }))).toContain('2. Top의 한쪽이 겹친 손가락 1개(폭 39.7, 깊이 18 mm): 겹침 폭 쪽 0.3 mm, 여유 폭 쪽 0.6 mm');
    expect(look(crossCase({ ...flat, room: [0.6, 0], by: [0.6, 0] }))).toContain('1. Top의 한쪽이 겹친 자리 1곳(폭 80, 깊이 9 mm): 겹침 폭 쪽 0.3 mm, 여유 폭 0.6, 깊이 0 mm');
    // 덜 들어갔다: 여유와 겹침은 살필 것을 바꾸지 않는다
    expect(look(fingerCase({ cuts: FIVE, gaps: [0, 0, 0, 0], thick: T, long: T, rise: [0, 1.5] }))).toBe('!|1. Side ↔ 2. Top|손가락 장부로 물림 · 200 × 18 mm · 2. Top의 덜 들어간 손가락 2개(폭 40, 깊이 16.5 mm): 어깨까지 1.5 mm 남음, 여유 폭 쪽 0 mm · 1. Side의 손가락 3개(폭 40, 깊이 18 mm): 여유 폭 쪽 0 mm');
    expect(look(fingerCase({ cuts: [0, 40, 80, 120], gaps: [0, 0], thick: T, long: T, rise: [1.5, 0] }))).toContain('Side의 덜 들어간 손가락 2개(폭 40, 깊이 16.5 mm): 어깨까지 1.5 mm 남음 ·');
    expect(look(crossCase({ ...flat, end: [null, 1.5] }))).toBe('!|2. Top → 1. Side|T자 반턱으로 물림 · 80 × 60 mm · 2. Top의 덜 들어간 자리 1곳(폭 80, 깊이 9 mm): 어깨까지 1.5 mm 남음, 여유 폭 0, 깊이 0 mm');
    expect(look(crossCase({ ...flat, end: [0, 1.5] }))).toContain('1. Top의 덜 들어간 자리 1곳(폭 80, 깊이 9 mm): 어깨까지 1.5 mm 남음, 여유 깊이 쪽 0 mm');
    // 깊이의 여유, 턱의 벽과 바닥까지의 거리, 빠진 손가락은 적기만 한다
    expect(look(crossCase({ ...flat, room: [0.2, 0.2], gap: 1.5 }))).toBe(' |1. Top ↔ 2. Side|십자 반턱으로 물림 · 80 × 60 mm · 1. Top의 물린 자리 1곳(폭 80, 깊이 7.5 mm): 여유 폭 0.2, 깊이 1.5 mm · 2. Side의 물린 자리 1곳(폭 60, 깊이 7.5 mm): 여유 폭 0.2, 깊이 1.5 mm');
    expect(look(rabbetCase({ size: [12, 9], thick: [18, 12], off: [3, 0.5] }))).toBe(' |2. Top → 1. Side|턱에 놓음 · 180 × 9 mm · 0.5 mm 떨어짐 · 턱(폭 12, 깊이 9 mm): 벽까지 3, 바닥까지 0.5 mm');
    expect(look(fingerCase({ cuts: [...FIVE, 240, 280], gaps: [0, 0, 0, 0, 0, 0], thick: T, long: T, lost: 3 }))).toContain(' · 1. Side에서 손가락이 들지 않은 빈 자리 1곳');
  });
  it('CSV의 붙는 꼴과 세부도 같은 말이고, 물린 자리의 뜻은 물린 자리가 있을 때만 알린다', () => {
    const m = of(fingerCase({ cuts: FIVE, gaps: [0, 0.2, 0.3, 0], thick: T, long: T }));
    const line = joinsCsv(m.list, m.d.units, 'ko').split('\r\n')[1]!;
    expect(line).toBe('1,"",1,1,"Side",2,1,"Top","손가락 장부로 물림",200,18,,,"mm",0,0,0,0,0,"1. Side의 손가락 3개(폭 39.75~40, 깊이 18 mm): 여유 폭 쪽 0.5 mm · 2. Top의 손가락 2개(폭 39.85~39.9, 깊이 18 mm): 여유 폭 쪽 0.2~0.3 mm"');
    const hinted = ({ list, d }: Made): boolean => {
      const v = new JoinsView({ overlay: () => null, track: () => undefined }, d);
      v.set(list);
      const host = document.body.appendChild(document.createElement('div'));
      v.render(host, () => undefined);
      return host.textContent!.includes('서로 파여 물린 자리에는');
    };
    const plain = made(scene([['가', drilled([300, 200, 18]), [0, 0, 0]], ['나', drilled([18, 200, 100]), [0, 0, 18]]]));
    expect([hinted(m), hinted(plain)]).toEqual([true, false]);
  });
  it('붙는 변의 엣지는 물린 자리에서 어느 판의 변인지도 적는다', () => {
    const m = of(fingerCase({ cuts: FIVE, gaps: [0, 0, 0, 0], thick: T, long: T }), ['Side', 'Top'], [0, 1]);
    expect(m.list.joins![0]!.rims).toEqual({ a: ['Birch'], b: ['White'] });
    expect(said(m)[0]).not.toContain('엣지');
    expect(said(m, ['White'])[0]).toMatch(/ · 붙는 변에 엣지 White: 2\. Top/);
    expect(said(m, ['White'])[0]).not.toContain('Birch');
  });
  it('줄을 누르면 물린 자리를 감싸는 네모를 그린다', () => {
    const m = of(fingerCase({ cuts: FIVE, gaps: [0, 0, 0, 0], thick: [18, 12], long: [12, 18] }));
    // 가의 겉면 위, 손가락이 늘어선 y 0~200 × 나의 두께 x 300~312
    const at = m.list.joins![0]!.at;
    const pts = [0, 1, 2, 3].map((k) => at.slice(3 * k, 3 * k + 3).map((v) => +v.toFixed(3)));
    expect([...new Set(pts.map((p) => p[2]))]).toHaveLength(1);
    expect(pts.map((p) => p.slice(0, 2).join()).sort()).toEqual(['300,0', '300,200', '312,0', '312,200']);
    const painters = new Map<string, Painter>();
    const svg = svgEl('svg', {});
    const overlay = { svg, set: (k: string, p: Painter | null) => void (p ? painters.set(k, p) : painters.delete(k)) } as unknown as Overlay;
    const v = new JoinsView({ overlay: () => overlay, track: () => undefined }, m.d);
    v.set(m.list);
    const body = document.body.appendChild(document.createElement('div'));
    v.render(body, (k) => v.show(k));
    body.querySelector<HTMLElement>('.join-row')!.click();
    for (const p of painters.values()) p(frameFor({ target: [300, 100, 9], distance: 1500, yaw: 0.6, pitch: 0.4, fovY: 0.8, projection: 'perspective' }, 800, 600));
    expect(svg.querySelector('path:last-child')!.getAttribute('d')!.match(/L/g)).toHaveLength(4);
    v.clear();
  });
  it('네 언어: 모든 글에 한국어가 남지 않는다', async () => {
    const m = of(fingerCase({ cuts: FIVE, gaps: [0, 0, 0, 0], thick: T, long: T }));
    const base = m.list.joins![0]!;
    const t = (o: Partial<PlateTooth>): PlateTooth => ({ of: 'a', size: [40, 18], room: [0.2, null], ...o });
    /** 크기와 여유, 어깨까지의 거리가 서로 다른 둘 */
    const two = ({ room = [0.2, null], ...o }: Partial<PlateTooth>): PlateTooth[] => [t({ ...o, room }), t({ ...o, size: [30, 17], room: [room[0] === null ? null : 2 * room[0], null], ...(o.up ? { up: 3 } : {}) })];
    const finger = [two({}), two({ room: [null, null] }), two({ room: [-0.2, null] }), two({ over: 0.3 }), two({ over: 0.3, room: [null, null] }), two({ up: 1 }), two({ up: 1, room: [null, null] }), [t({ up: 1 })], [t({}), t({ size: [30, 18] })], [t({}), t({ size: [40, 17] })]];
    const lap = [t({ room: [0.2, 1] }), t({ room: [-0.2, -1] }), t({ room: [0.6, 1], over: 0.3 }), t({ room: [null, 1], up: 2 })];
    const joins: PlateJoin[] = [
      ...finger.map((teeth) => ({ ...base, teeth, bare: [1, 2] as [number, number] })),
      ...(['cross', 'tee', 'corner'] as const).flatMap((kind) => lap.map((x) => ({ ...base, kind, teeth: [x] }))),
      ...[{ wall: 1 }, { wall: 1, up: 2 }, { wall: 0, over: 0.4 }].map((o) => ({ ...base, kind: 'rabbet' as const, teeth: [t({ room: [null, 0.5], ...o })] })),
    ];
    const list: PlateList = { ...m.list, joins };
    for (const code of ['en', 'de', 'ja', 'zh-CN'] as const)
      await inLanguage(code, () => {
        expect([code, said({ ...m, list }).filter((s) => /[가-힣]/.test(s))]).toEqual([code, []]);
        expect([code, /[가-힣]/.exec(joinsCsv(list, m.d.units, code))]).toEqual([code, null]);
      });
    const line = (code: string, k: number): Promise<string> => inLanguage(code, () => joinDetails(list, { join: joins[k]!, look: false }, n1, n2, 'mm').map(mixText).slice(2).join(' | '));
    expect(await line('en', 0)).toBe('Fingers of 1. Side: 2 (width 30–40, depth 17–18 mm) – clearance: width 0.2–0.4 mm | Empty sockets in 1. Side: 1 | Empty sockets in 2. Top: 2');
    expect(await line('de', 5)).toBe('Nicht ganz eingesteckte Zinken an 1. Side: 2 (Breite 30–40, Tiefe 17–18 mm) – bis zur Schulter fehlen 1–3 mm, Spiel: in der Breite 0.2–0.4 mm | Leere Zinkenlücken in 1. Side: 1 | Leere Zinkenlücken in 2. Top: 2');
    expect(await line('ja', 2)).toBe('1. Sideの入らない組手 2個（幅 30〜40、深さ 17〜18 mm）: 不足 幅方向 0.2〜0.4 mm | 1. Sideの組手が入っていない欠き 1か所 | 2. Topの組手が入っていない欠き 2か所');
    expect(await line('zh-CN', finger.length + 2)).toBe('1. Side 单侧重叠 1 处（宽 40，深 18 mm）：重叠 宽度方向 0.3 mm，间隙 宽 0.6，深 1 mm');
  });
});
