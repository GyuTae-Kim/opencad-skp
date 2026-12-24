// @vitest-environment jsdom
/**
 * 578차: 네모나지 않은 장부의 줄(src/app/joinview.ts) — 모퉁이 반지름 · 좁아진 끝 · 겹친 모퉁이 · 두 끝을 더한 깊이. 셈은 convert/pegs578이 본다.
 * 목록 · CSV · 3D 보기의 표시가 같은 것을 말하는지, 「살필 것」의 기준이 네모난 장부와 같은지와 네 언어
 */
import { afterEach, describe, expect, it } from 'vitest';
import { createDoc, type SkpDoc } from '../../src/app/doc';
import { exportScope } from '../../src/app/exportparts';
import { installLocalization, mixText } from '../../src/app/i18n';
import { joinDetails, joinRows, joinsCsv, JoinsView } from '../../src/app/joinview';
import { frameFor, svgEl, type Overlay, type Painter } from '../../src/app/overlay';
import type { PlateJoin, PlateList, PlateTenon } from '../../src/app/protocol';
import { sceneToPlates } from '../../src/convert/platesjob';
import { skpToScene } from '../../src/index';
import { scene } from '../mateents';
import { looseParts, type LooseSpec } from '../pegents';
import { type Model, vffOf } from '../twowriters';

type Made = { list: PlateList; d: SkpDoc };
function made(m: Model): Made {
  const b = vffOf(m);
  const d = createDoc('장.skp', b.length, { scene: skpToScene(b, { name: '장.skp', outline: true, extras: true, smooth: true }), ms: 1 });
  const r = sceneToPlates(d.scene, '장.skp', { ...exportScope(d, { sel: null, pictures: false, edges: false }), plates: { label: '{0}개 · 두께 {1}', guess: false } });
  return { list: r.plates as PlateList, d };
}
const names = ['Low', 'High', 'Tenon'];
const loose = (o: Partial<LooseSpec> = {}): Made => made(scene(looseParts({ hole: [40.2, 10.2], deep: [21, 21], peg: [40, 10, 40], own: 5, inside: 20, ...o }).map(([, e, at], k): [string, typeof e, number[]] => [names[k]!, e, at])));
const n1 = (v: number): string => String(+v.toFixed(1)), n2 = (v: number): string => String(+v.toFixed(2));
/** 장부가 든 줄의 글(꼴과 자리의 크기는 빼고) */
const said = (list: PlateList): string[] => joinRows(list).flatMap((x) => ('join' in x && x.join.tenons ? [`${x.look ? '!' : ' '}${joinDetails(list, x, n1, n2, 'mm').map(mixText).slice(2).join(' · ')}`] : []));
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
afterEach(() => document.body.replaceChildren());

describe('578차: 네모나지 않은 장부의 줄', () => {
  const shown = (list: PlateList, tenons: Partial<PlateTenon>[]): string => said({ ...list, joins: [{ ...list.joins!.find((j) => j.tenons)!, tenons: tenons.map((t) => ({ of: 'a', size: [50, 10], long: 25, room: [0.4, 0.2, 2], ...t })) }] })[0]!;
  it('파일에서 읽은 조각: 반지름과 두 끝을 더한 깊이, 각진 조각은 살필 것', () => {
    expect(said(loose().list)).toEqual(Array.from({ length: 2 }, () => ' 끼운 자리 1곳(40 × 10 mm, 모퉁이 반지름 5 mm): 여유 폭 0.2, 두께 0.2, 깊이 1 mm, 두 끝을 더한 깊이의 여유 2 mm'));
    expect(said(loose({ own: 0 }).list)[0]).toBe('!들어가지 않는 자리 1곳(40 × 10 mm): 모퉁이 4개가 1.97 mm 겹침(자리의 모퉁이 반지름 5.1 mm), 여유 폭 0.2, 두께 0.2, 깊이 1 mm, 두 끝을 더한 깊이의 여유 2 mm');
    expect(said(loose({ inside: 22 }).list)[0]).toBe('!1 mm 파고듦 · 한쪽이 겹친 자리 1곳(40 × 10 mm, 모퉁이 반지름 5 mm): 겹침 깊이 쪽 1 mm, 여유 폭 0.2, 두께 0.2, 깊이 2 mm');
    expect(said(loose({ round: false }).list)[0]).toBe(' 끼운 자리 1곳(40 × 10 mm, 모퉁이 반지름 5 mm): 여유 폭 0.2, 두께 0.2, 깊이 1 mm, 두 끝을 더한 깊이의 여유 2 mm, 자리의 모퉁이에 틈이 남음');
  });
  it('살필 것: 모퉁이의 겹침만으로도 살필 것이고, 틈 · 좁아진 끝 · 반지름은 적기만 한다', () => {
    const { list } = loose();
    const jut = { n: 2, by: 0.7, r: 5, at: [] };
    expect(shown(list, [{ jut: { ...jut, never: true } }])).toBe('!들어가지 않는 자리 1곳(50 × 10 mm): 모퉁이 2개가 0.7 mm 겹침(자리의 모퉁이 반지름 5 mm), 여유 폭 0.4, 두께 0.2, 깊이 2 mm');
    expect(shown(list, [{ jut }])).toBe('!한쪽이 겹친 자리 1곳(50 × 10 mm): 모퉁이 2개가 0.7 mm 겹침(자리의 모퉁이 반지름 5 mm), 여유 폭 0.4, 두께 0.2, 깊이 2 mm');
    expect(shown(list, [{ jut: { ...jut, never: true }, room: [-0.6, 0.2, 2] }])).toBe('!들어가지 않는 자리 1곳(50 × 10 mm): 모자람 폭 쪽 0.6 mm, 모퉁이 2개가 0.7 mm 겹침(자리의 모퉁이 반지름 5 mm)');
    expect(shown(list, [{ jut, over: [0.3, 0] }])).toBe('!한쪽이 겹친 자리 1곳(50 × 10 mm): 겹침 폭 쪽 0.3 mm, 모퉁이 2개가 0.7 mm 겹침(자리의 모퉁이 반지름 5 mm), 여유 폭 0.4, 두께 0.2, 깊이 2 mm');
    expect(shown(list, [{ jut, room: [null, null, null] }])).toBe('!한쪽이 겹친 자리 1곳(50 × 10 mm): 모퉁이 2개가 0.7 mm 겹침(자리의 모퉁이 반지름 5 mm)');
    expect(shown(list, [{ tip: 3, r: [2, 5], loose: true }])).toBe(' 끼운 자리 1곳(50 × 10 mm, 모퉁이 반지름 2~5 mm, 끝에서 3 mm까지 좁아짐): 여유 폭 0.4, 두께 0.2, 깊이 2 mm, 자리의 모퉁이에 틈이 남음');
    expect(shown(list, [{ up: 1.5, r: [5, 5] }])).toBe('!덜 들어간 자리 1곳(50 × 10 mm, 모퉁이 반지름 5 mm): 어깨까지 1.5 mm 남음, 여유 폭 0.4, 두께 0.2, 깊이 2 mm');
  });
  it('같은 글끼리만 한 마디로 묶는다', () => {
    const { list } = loose();
    const jut = { n: 4, by: 1.9, r: 5, never: true as const, at: [] };
    const parts = (l: Partial<PlateTenon>[]): number => shown(list, l).split(' · ').length;
    expect(shown(list, [{ r: [5, 5] }, { r: [5, 5] }])).toContain('끼운 자리 2곳(');
    for (const o of [{ r: [5, 5] }, { tip: 3 }, { loose: true }, { both: 3 }, { jut }] as Partial<PlateTenon>[]) expect([Object.keys(o)[0], parts([{}, o])]).toEqual([Object.keys(o)[0], 2]);
    expect(parts([{ jut }, { jut: { ...jut, by: 1.7 } }])).toBe(2);
    expect(parts([{ jut }, { jut: { ...jut, at: [1, 2, 3] } }])).toBe(1);
  });
  it('CSV의 살필 것과 세부도 같은 말이고, 뜻은 그런 장부가 있을 때만 알린다', () => {
    const m = loose({ own: 0 });
    const row = joinsCsv(m.list, m.d.units, 'ko').split('\r\n')[1]!;
    expect(row.slice(0, 8)).toBe('1,"살필 것"');
    expect(row.split(',"').at(-1)).toBe(`${said(m.list)[0]!.slice(1)}"`);
    const hinted = ({ list, d }: Made): boolean => {
      const v = new JoinsView({ overlay: () => null, track: () => undefined }, d);
      v.set(list);
      const host = document.body.appendChild(document.createElement('div'));
      v.render(host, () => undefined);
      return host.textContent!.includes('모퉁이 반지름은 끝의 단면에서 잰 것이고');
    };
    const square = { ...m.list, joins: m.list.joins!.map((j): PlateJoin => ({ ...j, ...(j.tenons ? { tenons: j.tenons.map(({ of, size, long, room }) => ({ of, size, long, room })) } : {}) })) };
    expect([hinted(m), hinted({ ...m, list: square })]).toEqual([true, false]);
  });
  it('줄을 누르면 겹친 모퉁이마다 가위표를 그린다. 맞는 조각에는 없다', () => {
    const marks = (m: Made): number => {
      const painters = new Map<string, Painter>();
      const svg = svgEl('svg', {});
      const overlay = { svg, set: (k: string, p: Painter | null) => void (p ? painters.set(k, p) : painters.delete(k)) } as unknown as Overlay;
      const v = new JoinsView({ overlay: () => overlay, track: () => undefined }, m.d);
      v.set(m.list);
      v.show(joinRows(m.list).findIndex((x) => 'join' in x && x.join.tenons));
      for (const p of painters.values()) p(frameFor({ target: [250, 60, 36], distance: 600, yaw: 0.6, pitch: 0.4, fovY: 0.8, projection: 'perspective' }, 800, 600));
      const d = svg.querySelector('path:last-child')!.getAttribute('d')!;
      v.clear();
      return d.split('l7 7m0 -7l-7 7').length - 1;
    };
    const bad = loose({ own: 0 });
    expect([marks(bad), marks(loose())]).toEqual([4, 0]);
    // 겹친 점은 자리의 둥근 데를 넘은 장부의 모퉁이다
    const { at } = bad.list.joins!.find((j) => j.tenons)!.tenons![0]!.jut!;
    const pts = [0, 1, 2, 3].map((k) => at.slice(3 * k, 3 * k + 3).map((v) => +v.toFixed(2)).join()).sort();
    expect(pts).toEqual(['230,55,36', '230,65,36', '270,55,36', '270,65,36']);
  });
  it('네 언어: 모든 글에 한국어가 남지 않는다', async () => {
    const m = loose();
    const base = m.list.joins!.find((j) => j.tenons)!;
    const jut = { n: 4, by: 1.9, r: 5, at: [] };
    const t = (o: Partial<PlateTenon>): PlateTenon => ({ of: 'a', size: [50, 10], long: 25, room: [0.4, 0.2, 2], ...o });
    const joins = [t({ r: [5, 5], tip: 3, both: 3 }), t({ r: [2, 5], loose: true }), t({ jut: { ...jut, never: true } }), t({ jut: { ...jut, never: true }, room: [-0.6, 0.2, 2] }), t({ jut }), t({ jut, over: [0.3, 0] }), t({ over: [0, 0, 1], both: 2 })].map((x): PlateJoin => ({ ...base, tenons: [x] }));
    const list: PlateList = { ...m.list, joins };
    for (const code of ['en', 'de', 'ja', 'zh-CN'] as const)
      await inLanguage(code, () => {
        expect([code, said(list).filter((s) => /[가-힣]/.test(s))]).toEqual([code, []]);
        expect([code, /[가-힣]/.exec(joinsCsv(list, m.d.units, code))]).toEqual([code, null]);
      });
    const line = (code: string, k: number): Promise<string> => inLanguage(code, () => mixText(joinDetails(list, { join: joins[k]!, look: false }, n1, n2, 'mm')[2]!));
    expect(await line('en', 0)).toBe('Fitted ends: 1 (50 × 10 mm, corner radius 5 mm, narrows over the last 3 mm) – clearance: width 0.4, thickness 0.2, depth 2 mm, depth clearance over both ends 3 mm');
    expect(await line('en', 2)).toBe('Ends that do not fit: 1 (50 × 10 mm) – corners overlapping by 1.9 mm: 4 (corner radius of the hole 5 mm), clearance: width 0.4, thickness 0.2, depth 2 mm');
    expect(await line('de', 3)).toBe('Nicht passende Enden: 1 (50 × 10 mm) – zu groß um: in der Breite 0.6 mm, Ecken mit Überlappung um 1.9 mm: 4 (Eckenradius der Aussparung 5 mm)');
    expect(await line('ja', 4)).toBe('片側が重なる箇所 1か所（50 × 10 mm）: 角 4か所が 1.9 mm 重なる（穴の角の半径 5 mm）、すき間 幅 0.4、厚さ 0.2、深さ 2 mm');
    expect(await line('zh-CN', 1)).toBe('插接处 1 处（50 × 10 mm，圆角半径 2–5 mm）：间隙 宽 0.4，厚 0.2，深 2 mm，孔的四角留有空隙');
  });
});
