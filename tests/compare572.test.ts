/**
 * 572차: 앞 판과 견주기 — 글·치수의 지시선·화살표·글을 놓는 법, 면·모서리의 숨김과 부드러움(src/compare.ts · comparenotes.ts · comparelooks.ts).
 * 화면이 달라지는 것만 적는다. 답은 앱의 셈이 아니라 두 판을 저마다 장면으로 펼친 것(그려지는 선과 꼭짓점 법선)에서 얻는다
 */
import { computeFrame, DEFAULT_FOV } from 'opencad-viewer3d/camera';
import { describe, expect, it } from 'vitest';
import { annotationCandidates, layoutAnnotations, prepareDimensions } from '../src/app/annotations';
import { CMP, compareModels, type CmpResult, type CmpRow, type CmpSide } from '../src/compare';
import { skpToScene } from '../src/index';
import type { SkpDimension, SkpModel } from '../src/model';
import { buildSceneParts } from '../src/scene';
import { mfcOf, vffOf, type EdgeProps, type Ents, type Model, type V } from './twowriters';

const read = (bytes: Uint8Array): CmpSide => {
  let got: CmpSide | undefined;
  skpToScene(bytes, { takeModel: (m, materials, styles) => (got = { model: m, materials, ...(styles ? { styles } : {}) }) });
  return got!;
};
const NEW = (m: Model): CmpSide => read(vffOf(m));
const OLD = (m: Model): CmpSide => read(mfcOf(m));
const FORMS = [['2021 이후끼리', NEW, NEW], ['2020 이하끼리', OLD, OLD], ['2020 이하 → 2021 이후', OLD, NEW]] as const;
const bits = (x: CmpRow): string => Object.entries(CMP).filter(([, b]) => x.what & b).map(([k]) => k).join('+');
/** 줄마다 갈래, 달라진 것, 새 칸들 */
const said = (r: CmpResult): unknown[] => r.rows.map((x) => [x.kind, bits(x), ...(x.count ? [x.count] : []), ...[x.leader, x.arrow, x.place, x.drawn && [...x.drawn.faces, ...x.drawn.edges], x.shaded].filter((v) => v !== undefined)]);

type Text = NonNullable<Ents['texts']>[number];
type Dim = NonNullable<Ents['dims']>[number];
interface Notes { text?: Partial<Text>; dim?: Partial<Dim>; every?: { arrow?: number; dimArrow?: number; aligned?: boolean; textPos?: number }; screen?: number }
const notes = ({ text, dim, every = {}, screen = 2 }: Notes = {}): Model => ({
  fonts: [{ face: 'Arial', points: 12 }],
  textDefaults: { font: 0, color: [0, 0, 0], leaderColor: [0, 0, 0], leaderType: 2, arrow: every.arrow ?? 2 },
  dimDefaults: { font: 0, color: [0, 0, 0], arrow: every.dimArrow ?? 3, aligned: every.aligned ?? false, textPos: every.textPos ?? 1 },
  root: {
    pts: [[0, 0, 0], [40, 0, 0], [40, 20, 0], [0, 20, 0]],
    faces: [{ loops: [[0, 1, 2, 3]] }],
    texts: [{ text: '상부장', type: 1, at: [10, 0, 30], leader: [4, -4, 6], font: 0, arrow: 2, ...text }, { text: '도면 제목', type: 0, screen: [0.1, 0.1], font: 0, arrow: screen }],
    dims: [
      { start: [0, 0, 0], end: [40, 0, 0], normal: [0, 0, 1], xaxis: [1, 0, 0], alignment: 0, offset: -8, font: 0, arrow: every.dimArrow ?? 3, aligned: every.aligned ?? false, textPos: every.textPos ?? 1, ...dim },
      { start: [0, 0, 0], end: [0, 20, 0], normal: [0, 0, 1], xaxis: [0, 1, 0], alignment: 0, offset: -8, font: 0, arrow: every.dimArrow ?? 3, aligned: every.aligned ?? false, textPos: every.textPos ?? 1 },
    ],
  },
});

describe.each(FORMS)('572차 글과 치수(%s)', (_, was, now) => {
  const cmp = (a: Notes, b: Notes): CmpResult => compareModels(was(notes(a)), now(notes(b)));
  const CASES: [string, Notes, Notes, unknown[]][] = [
    ['같은 것', {}, {}, []],
    ['글 지시선의 화살표', {}, { text: { arrow: 3 } }, [['text', 'MARK', ['dot', 'closed']]]],
    ['화면에 붙은 글에는 지시선이 없다', {}, { screen: 4 }, []],
    ['지시선 종류 둘은 화면이 같다', {}, { text: { type: 2 } }, []],
    ['지시선을 없앤 글은 붙은 점으로 옮겨 보인다', {}, { text: { type: 0, leader: undefined } }, [['text', 'MOVED+MARK', [true, false]]]],
    ['지시선이 생긴 글', { text: { type: 0, leader: undefined } }, { text: { arrow: 4 } }, [['text', 'MOVED+MARK', [false, true]]]],
    ['치수선의 화살표', {}, { dim: { arrow: 1 } }, [['dim', 'MARK', ['closed', 'slash']]]],
    ['치수 글을 치수선에 맞춤', {}, { dim: { aligned: true, textPos: 0 } }, [['dim', 'PLACE', ['screen', 'above']]]],
    ['화면에 맞춘 글에는 위 · 바깥이 걸리지 않는다', {}, { dim: { textPos: 0 } }, []],
    ['맞춘 글을 위에서 바깥으로', { dim: { aligned: true, textPos: 0 } }, { dim: { aligned: true, textPos: 3 } }, [['dim', 'PLACE', ['above', 'outside']]]],
    ['띄움이 없으면 바깥은 위와 같다', { dim: { aligned: true, textPos: 0, offset: 0 } }, { dim: { aligned: true, textPos: 3, offset: 0 } }, []],
    ['모든 치수를 똑같이 바꾸면 한 줄', {}, { every: { dimArrow: 4 } }, [['dim', 'MARK', 2, ['closed', 'open']]]],
    ['화살표와 놓는 법을 함께', {}, { dim: { arrow: 0, aligned: true, textPos: 1 } }, [['dim', 'MARK+PLACE', ['closed', 'none'], ['screen', 'center']]]],
  ];
  it.each(CASES)('%s', (_, a, b, want) => {
    const r = cmp(a, b);
    expect([said(r), r.blind?.arrow, r.blind?.place]).toEqual([want, undefined, undefined]);
  });
});

describe('572차 치수 글을 놓는 법과 화면', () => {
  /** 치수 하나를 네 방향에서 볼 때 글이 놓이는 자리 */
  const picture = (side: CmpSide): string => {
    const items = prepareDimensions(buildSceneParts(side.model, side.materials).dimensions);
    const sphere = { center: [0, 0, 0], radius: 60 };
    return JSON.stringify(
      [[-Math.PI / 2, 1.5], [0.4, 0.5], [2.2, -0.7], [1.1, 0.1]].map(([yaw, pitch]) => {
        const f = computeFrame({ target: [0, 0, 0], yaw: yaw!, pitch: pitch!, distance: 200, projection: 'perspective', fovY: DEFAULT_FOV }, 800, 600, sphere);
        const cand = annotationCandidates(items, { texts: true, dimensions: true, hiddenTags: new Set<string>(), showHidden: false, section: null, isNodeHidden: null });
        return layoutAnnotations(items, cand, f, { crowd: 'off' }).map((p) => [p.x, p.y, p.angle, p.align, p.gap ?? null]);
      }),
      (_, v: unknown) => (typeof v === 'number' ? +v.toFixed(3) : v),
    );
  };
  const base = OLD(notes());
  const one = (d: Omit<SkpDimension, 'flags' | 'text' | 'pid'>): CmpSide => ({ ...base, model: { ...base.model, root: { ...base.model.root, texts: [], dimensions: [{ flags: 0, text: '', pid: 7, ...d }] } } as SkpModel });
  const arc = { center: [0, 0, 0], arcPoint: [10, 0, 0], normal: [0, 0, 1] } as const;
  const SPOTS: [string, Omit<SkpDimension, 'flags' | 'text'>][] = [
    ['선형', { kind: 'linear', start: [0, 0, 0], end: [30, 0, 0], measureAxis: [1, 0, 0], offset: [0, -8, 0] }],
    ['띄움이 없는 선형', { kind: 'linear', start: [0, 0, 0], end: [30, 0, 0], measureAxis: [1, 0, 0], offset: [0, 0, 0] }],
    ['글이 호 밖에 놓인 반지름', { kind: 'radial', ...arc, attach: [18, 0, 0] } as never],
    ['글이 호 안에 놓인 반지름', { kind: 'radial', ...arc, attach: [4, 0, 0] } as never],
    ['글이 호 위에 놓인 지름', { kind: 'diameter', ...arc, attach: [10, 0, 0] } as never],
    ['글이 맞은편에 놓인 지름', { kind: 'diameter', ...arc, attach: [-4, 0, 0] } as never],
    ['글이 선에서 벗어난 반지름', { kind: 'radial', ...arc, attach: [14, 5, 0] } as never],
  ];
  it('화면의 글 자리가 달라지는 것만 다르다고 한다(치수 일곱 × 놓는 법 넷의 모든 짝)', () => {
    const WAYS = [{ alignedText: false }, ...(['center', 'above', 'outside'] as const).map((textAlignment) => ({ alignedText: true, textAlignment }))];
    let [same, differ] = [0, 0];
    for (const [name, d] of SPOTS)
      for (const a of WAYS)
        for (const b of WAYS) {
          const [x, y] = [one({ ...d, ...a }), one({ ...d, ...b })];
          const seen = picture(x) !== picture(y);
          if (seen) differ++;
          else same++;
          expect([name, a, b, compareModels(x, y).rows.map(bits)]).toEqual([name, a, b, seen ? ['PLACE'] : []]);
        }
    expect([same, differ]).toEqual([48, 64]);
  });
  it('한쪽에서 값을 읽지 못했으면 다르다고 하지 않고 견주지 못한 것으로 센다', () => {
    const bare = (s: CmpSide): CmpSide => ({ ...s, model: { ...s.model, annotationDefaults: undefined } as unknown as SkpModel });
    const d = SPOTS[0]![1];
    const r = compareModels(bare(one({ ...d, arrow: 'dot', alignedText: true, textAlignment: 'above' })), bare(one(d)));
    expect([r.rows, r.blind]).toEqual([[], { arrow: 1, place: 1 }]);
  });
});

/** n각기둥(각 면이 서로 다른 평면). mix: 점을 적는 차례, shift: 정의의 원점을 옮긴 만큼(놓는 자리로 되돌린다) */
const prism = (n: number, edge: (k: string) => EdgeProps, hidden: (f: number) => boolean, mix = false, shift = 0): Model => {
  const order = Array.from({ length: 2 * n }, (_, i) => (mix ? 2 * n - 1 - i : i));
  const where = order.map((_, i) => order.indexOf(i));
  const P = (i: number): V => [20 * Math.cos((2 * Math.PI * (i % n)) / n) + shift, 20 * Math.sin((2 * Math.PI * (i % n)) / n), i < n ? 0 : 30];
  const ring = Array.from({ length: n }, (_, i) => i);
  const loops = [ring.slice().reverse(), ring.map((i) => i + n), ...ring.map((i) => [i, (i + 1) % n, ((i + 1) % n) + n, i + n])];
  const key = (a: number, b: number): string => [order[a]!, order[b]!].sort((x, y) => x - y).join('-');
  return {
    defs: [{ name: '기둥', kind: 'component', ents: { pts: order.map(P), faces: loops.map((l, f) => ({ loops: [l.map((i) => where[i]!)], ...(hidden(f) ? { hidden: true } : {}) })), edge: (a, b) => edge(key(a, b)) } }],
    root: { insts: [{ kind: 'component', def: 0, m: [1, 0, 0, 0, 1, 0, 0, 0, 1, -shift, 0, 0, 1], name: '' }] },
  };
};
/** 장면으로 펼쳐 그려지는 선과, 면(평면)마다 꼭짓점 법선 */
const drawn = (s: CmpSide): { lines: Set<string>; faces: Map<string, Map<string, V>> } => {
  const p = buildSceneParts(s.model, s.materials, 1, { smooth: true });
  const r = (v: ArrayLike<number>, i: number): string => [0, 1, 2].map((c) => (Math.round(v[3 * i + c]! * 100) / 100 + 0).toFixed(2)).join();
  const lines = new Set<string>();
  for (const l of p.lines) for (let i = 0; i < l.positions.length / 6; i++) lines.add([r(l.positions, 2 * i), r(l.positions, 2 * i + 1)].sort().join(' '));
  const faces = new Map<string, Map<string, V>>();
  for (const m of p.meshes)
    for (let t = 0, ix = m.indices!; t < ix.length; t += 3) {
      const at = [0, 1, 2].map((c) => ix[t + c]!);
      const [a, b, c] = at.map((i) => [0, 1, 2].map((k) => m.positions[3 * i + k]!)) as [V, V, V];
      const [u, v] = [b.map((x, k) => x - a[k]!), c.map((x, k) => x - a[k]!)] as [V, V];
      const n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]] as V;
      const l = Math.hypot(...n);
      const key = n.map((x) => (Math.round((x / l) * 100) / 100 + 0).toFixed(2)).join();
      const f = faces.get(key) ?? new Map<string, V>();
      faces.set(key, f);
      for (const i of at) f.set(r(m.positions, i), (m.normals ? [0, 1, 2].map((k) => m.normals![3 * i + k]!) : n.map((x) => x / l)) as V);
    }
  return { lines, faces };
};
/** 두 장면에서 [안 보이게 된 면, 보이게 된 면, 안 보이게 된 모서리, 보이게 된 모서리, 음영이 달라진 면] */
const truth = (a: CmpSide, b: CmpSide): number[] => {
  const [x, y] = [drawn(a), drawn(b)];
  const only = (p: Iterable<string>, q: { has(k: string): boolean }): number => [...p].filter((k) => !q.has(k)).length;
  const shade = [...x.faces].filter(([k, f]) => y.faces.has(k) && [...f].some(([at, n]) => ((m) => n[0] * m[0] + n[1] * m[1] + n[2] * m[2] < Math.cos(Math.PI / 180))(y.faces.get(k)!.get(at)!))).length;
  return [only(x.faces.keys(), y.faces), only(y.faces.keys(), x.faces), only(x.lines, y.lines), only(y.lines, x.lines), shade];
};
const FLAGS: EdgeProps[] = [{}, { hidden: true }, { soft: true }, { smooth: true }, { soft: true, smooth: true }];
const seen = (r: CmpResult): number[] => {
  const x = r.rows[0];
  return [...(x?.drawn?.faces ?? [0, 0]), ...(x?.drawn?.edges ?? [0, 0]), x?.shaded ?? 0];
};

describe.each(FORMS)('572차 면·모서리의 숨김과 부드러움(%s)', (_, was, now) => {
  it('무작위 각기둥: 화면에서 달라진 것과 같다. 점의 차례와 정의의 원점이 달라도 같다', () => {
    let seed = 572;
    const roll = (n: number): number => Math.floor((n * (seed = (seed * 48271) % 2147483647)) / 2147483647);
    const got = { quiet: 0, shaded: 0, faces: 0 };
    for (let k = 0; k < 14; k++) {
      const n = 3 + roll(9);
      const flags = (some: number): ((key: string) => EdgeProps) => {
        const m = new Map<string, EdgeProps>();
        return (key) => m.get(key) ?? (m.set(key, roll(some) ? FLAGS[k % 2 ? 4 : 0]! : FLAGS[roll(5)]!), m.get(key)!);
      };
      const hide = [roll(3) ? -1 : roll(n + 2), roll(3) ? -1 : roll(n + 2)];
      const a = was(prism(n, flags(3), (f) => f === hide[0]));
      const b = now(prism(n, flags(3), (f) => f === hide[1], k % 3 === 1, k % 3 === 2 ? 7 : 0));
      const want = truth(a, b);
      const r = compareModels(a, b);
      expect([k, n, seen(r), r.rows.length]).toEqual([k, n, want, want.some((v) => v) ? 1 : 0]);
      expect(compareModels(a, a).rows).toEqual([]);
      if (!want[4]) got.quiet++;
      else got.shaded++;
      if (want[0]! + want[1]!) got.faces++;
    }
    expect(got).toEqual({ quiet: 6, shaded: 8, faces: 9 });
  });
  it('안 보이는 까닭만 바뀐 것과 각진 모서리를 매끈하게만 한 것은 적지 않는다', () => {
    const all = (e: EdgeProps) => (): EdgeProps => e;
    const none = (): boolean => false;
    expect(compareModels(was(prism(6, all({ hidden: true }), none)), now(prism(6, all({ soft: true }), none))).rows).toEqual([]);
    // 삼각기둥은 이웃한 면이 120°, 90°로 꺾여 이어 칠하지 않는다
    expect(said(compareModels(was(prism(3, all({ soft: true }), none)), now(prism(3, all({ soft: true, smooth: true }), none))))).toEqual([]);
    expect(said(compareModels(was(prism(12, all({ soft: true }), none)), now(prism(12, all({ soft: true, smooth: true }), none))))).toEqual([['component', 'SHADE', 12]]);
  });
  it('안 보이게 된 모서리는 앞 판의 점선으로, 보이게 된 모서리는 더해진 것처럼 덧그린다', () => {
    const top = (e: EdgeProps) => (k: string): EdgeProps => (k.split('-').every((i) => +i >= 6) ? e : {});
    const [a, b] = [was(prism(6, top({}), () => false)), now(prism(6, top({ soft: true }), () => false))];
    const segs = (r: CmpResult): number[] => (['add', 'rem', 'chg', 'old'] as const).map((l) => r.layers[l].edges.length / 6);
    const [r, back] = [compareModels(a, b), compareModels(b, a)];
    expect([said(r), said(back)]).toEqual([[['component', 'DRAWN', [0, 0, 6, 0]]], [['component', 'DRAWN', [0, 0, 0, 6]]]]);
    const [x, y] = [segs(r), segs(back)];
    expect([x[0], x[1]! > 6, x[2], x[3], y, r.hide]).toEqual([0, true, 0, 0, [6, 0, 0, 0], []]);
  });
});
