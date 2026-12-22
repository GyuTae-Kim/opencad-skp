/**
 * 562차: 평평한 면과 단면의 2D 윤곽을 DXF로(src/convert/outline.ts · dxf.ts · outlinejob.ts). 저장한 글을 따로 쓴 읽개(tests/dxfread)로 다시 읽어 손셈·앱의 면 넓이와 견준다.
 * (ㄱ) 구멍 넷 난 판·둥근 모서리·긴 홈·창을 낸 벽: 고리 수·원과 호의 반지름·넓이·크기·끝점 틈
 * (ㄴ) 어느 쪽에서 본 것인지: 위·아래·앞·뒤·옆, 거울 배치, 돌리고 옮기고 배율 준 그룹, 눌린 원
 * (ㄷ) 부드럽게·숨겨·굳은 모서리로 나눈 면, 뒤집힌 면, 겹친 그룹, 휜 면
 * (ㄹ) 단면: 판·기둥·비스듬한 기둥·두 단면·열린 형상
 * (ㅁ) 인치 파일, 소수 셋째 자리로 반올림한 좌표, 토막을 나눈 호·일부만 남은 호·안쪽으로 파인 호
 */
import { describe, expect, it } from 'vitest';
import type { Scene3d } from 'opencad-viewer3d/types';
import { createDoc, type SkpDoc } from '../../src/app/doc';
import { exportScope } from '../../src/app/exportparts';
import { faceGeometry } from '../../src/app/faces';
import type { MeshCut, OutlineAsk, OutlineInfo } from '../../src/app/protocol';
import { mmPerSceneUnit } from '../../src/app/units';
import { cutScene } from '../../src/convert/cut';
import { sceneToOutline } from '../../src/convert/outlinejob';
import { skpToScene } from '../../src/index';
import { readDxf, type DxfFile } from '../dxfread';
import { mfcOf, vffOf, type EdgeProps, type Ents, type FaceSpec, type Model, type V } from '../twowriters';

type P2 = [number, number];
/** 한 고리: 점(mm)과, 그 점에서 다음 점으로 가는 변이 든 호의 번호 */
interface Path {
  p: P2[];
  arc: (number | undefined)[];
}
let arcs = 0;
const start = (): Path => ({ p: [], arc: [] });
const to = (l: Path, ...p: P2[]): Path => {
  for (const x of p) {
    l.p.push(x);
    l.arc.push(undefined);
  }
  return l;
};
/** 가운데 c, 반지름 r, a0 → a1(도)을 n토막으로(끝점은 다음 조각이 적는다) */
const arc = (l: Path, c: P2, r: number, a0: number, a1: number, n: number): Path => {
  const id = arcs++;
  for (let k = 0; k < n; k++) {
    const t = ((a0 + ((a1 - a0) * k) / n) * Math.PI) / 180;
    l.p.push([c[0] + r * Math.cos(t), c[1] + r * Math.sin(t)]);
    l.arc.push(id);
  }
  return l;
};
const rect = (x0: number, y0: number, x1: number, y1: number): Path => to(start(), [x0, y0], [x1, y0], [x1, y1], [x0, y1]);
const back = (l: Path): Path => ({ p: [...l.p].reverse(), arc: [...l.arc.slice(0, -1).reverse(), l.arc[l.arc.length - 1]] });
const circle = (c: P2, r: number, n = 24, a = 0): Path => arc(start(), c, r, a, a + 360, n);
/** 안쪽(구멍)은 시계 방향으로 */
const hole = (c: P2, r: number, n = 24, a = 0): Path => back(circle(c, r, n, a));

interface Opt {
  /** 좌표를 인치 소수 이 자리로 */
  digits?: number;
  /** 옆면의 세로 모서리: 호 위는 부드럽게(기본) */
  hard?: boolean;
  face?: (i: number) => Partial<FaceSpec>;
}
/** 판: 고리들(첫째가 바깥, 반시계) × 두께 h(mm). 호의 옆면 모서리는 부드럽다. 파일 좌표는 인치 */
function board(loops: Path[], h: number, o: Opt = {}): Ents {
  const inch = (v: number): number => (o.digits === undefined ? v / 25.4 : +(v / 25.4).toFixed(o.digits));
  const pts: V[] = [];
  const faces: FaceSpec[] = [];
  const low: number[][] = [];
  const props = new Map<string, EdgeProps>();
  const key = (a: number, b: number): string => `${Math.min(a, b)},${Math.max(a, b)}`;
  const ids = new Map<string, number>();
  for (const l of loops) {
    const at = pts.length, n = l.p.length;
    for (const z of [0, h]) l.p.forEach(([x, y]) => pts.push([inch(x), inch(y), inch(z)]));
    low.push(l.p.map((_, i) => at + i));
    l.p.forEach((_, i) => {
      const j = (i + 1) % n;
      faces.push({ loops: [[at + i, at + j, at + n + j, at + n + i]] });
      const k = l.arc[i];
      if (k !== undefined)
        for (const z of [0, 1]) {
          let id = ids.get(`${k}/${z}`);
          if (id === undefined) ids.set(`${k}/${z}`, (id = ids.size));
          props.set(key(at + z * n + i, at + z * n + j), { arc: id });
        }
      if (!o.hard && (k !== undefined || l.arc[(i + n - 1) % n] !== undefined)) props.set(key(at + i, at + n + i), { soft: true, smooth: true });
    });
  }
  faces.push({ loops: low.map((l) => [...l].reverse()) }, { loops: low.map((l, i) => l.map((v) => v + loops[i]!.p.length)) });
  return {
    pts,
    faces: faces.map((f, i) => ({ ...f, ...o.face?.(i) })),
    edge: (a, b) => props.get(key(a, b)) ?? {},
    ...(ids.size ? { arcs: [...ids].map(() => ({ center: [0, 0, 0] as V, normal: [0, 0, 1] as V, xaxis: [1, 0, 0] as V, start: 0, end: 1 })) } : {}),
  };
}
const T = (m: number[], x = 0, y = 0, z = 0): number[] => [...m, x / 25.4, y / 25.4, z / 25.4, 1];
const I = [1, 0, 0, 0, 1, 0, 0, 0, 1];
/** 그룹 하나를 이 배치들로. unit: 0 인치 · 1 피트 · 2 mm · 3 cm · 4 m */
const model = (ents: Ents, unit = 2, ...m: number[][]): Model => ({
  defs: [{ name: '판', kind: 'group', ents }],
  root: { insts: (m.length ? m : [T(I)]).map((x, i) => ({ kind: 'group' as const, def: 0, m: x, name: `판 ${i}` })) },
  options: [['UnitsOptions', [['LengthUnit', { i32: unit }]]]],
});
const TOP: OutlineAsk['from'] = [0, 0, 1, 0];

interface Saved {
  dxf: DxfFile;
  info: OutlineInfo;
  text: string;
}
const docOf = (m: Model, of: (m: Model) => Uint8Array): SkpDoc => {
  const b = of(m);
  return createDoc('m.skp', b.length, { scene: skpToScene(b, { name: 'm.skp', outline: true, extras: true, smooth: true }), ms: 1 });
};
/** 저장해 다시 읽는다. 만들지 못하면 그 까닭 */
function save(d: SkpDoc, ask: Partial<OutlineAsk> = {}, cuts?: MeshCut[], picked = false): Saved | string {
  const scope = { ...exportScope(d, { sel: picked ? d.selection : null, pictures: false, edges: false }), outline: { from: TOP, ...ask }, ...(cuts ? { cuts } : {}) };
  const r = sceneToOutline(d.scene, 'm.skp', scope, cuts ? cutScene : undefined);
  if (typeof r.outline !== 'object') {
    expect(r.data.byteLength).toBe(0);
    return r.outline!;
  }
  const text = new TextDecoder().decode(r.data);
  const dxf = readDxf(text);
  // 어느 파일이든: 끝점의 틈 0, 왼쪽 아래가 0, 적은 크기와 같다
  expect(dxf.gap).toBeLessThan(1e-9);
  expect(dxf.box[0]).toBeCloseTo(0, 3);
  expect(dxf.box[1]).toBeCloseTo(0, 3);
  expect(dxf.box[2]).toBeCloseTo(r.outline.size[0], 3);
  expect(dxf.box[3]).toBeCloseTo(r.outline.size[1], 3);
  expect(dxf.rings.filter((x) => x.closed).map((x) => x.layer)).toEqual([...Array<string>(r.outline.outer).fill('OUTLINE'), ...Array<string>(r.outline.holes).fill('HOLES')]);
  return { dxf, info: r.outline, text };
}
const ok = (r: Saved | string): Saved => {
  if (typeof r === 'string') throw new Error(`만들지 못함: ${r}`);
  return r;
};
/** 바깥 − 구멍 */
const net = (d: DxfFile): number => d.rings.reduce((s, r) => s + (r.layer === 'HOLES' ? -1 : 1) * r.area, 0);
const cutAt = (s: Scene3d, normal: V, mm: number): MeshCut => ({ normal, offset: mm / mmPerSceneUnit(s.units), node: -1 });
/** n토막으로 그린 원의 넓이 */
const gon = (r: number, n: number): number => (n / 2) * r * r * Math.sin((2 * Math.PI) / n);

/** 구멍 넷 난 판 400 × 300 × 18: 자리가 서로 달라 거울이면 드러난다 */
const HOLES: [P2, number][] = [[[50, 40], 5], [[350, 40], 8], [[60, 260], 10], [[300, 220], 17.5]];
const plate = (o?: Opt): Ents => board([rect(0, 0, 400, 300), ...HOLES.map(([c, r]) => hole(c, r))], 18, o);
const near = (a: number, b: number, tol: number): void => expect(Math.abs(a - b)).toBeLessThanOrEqual(tol);
const holesAt = (r: Saved, want: [P2, number][], tol = 2e-3): void => {
  const got = r.dxf.circles.filter((c) => c.layer === 'HOLES');
  expect(got.length).toBe(want.length);
  for (const [c, rad] of want) {
    const k = got.find((x) => Math.hypot(x.c[0] - c[0], x.c[1] - c[1]) <= 2 * tol);
    expect(k, `구멍 ${c}`).toBeDefined();
    near(k!.r, rad, tol);
  }
};

describe.each([['2021 이후', vffOf], ['2020 이하', mfcOf]] as const)('면의 윤곽(%s)', (_, of) => {
  const doc = (m: Model): SkpDoc => docOf(m, of);

  it('구멍 넷 난 판: 바깥 하나와 원 넷, 지름·자리·넓이·크기가 손셈과 같다', () => {
    const d = doc(model(plate()));
    const r = ok(save(d));
    expect(r.info).toMatchObject({ outer: 1, holes: 4, open: 0, circles: 4, arcs: 0, rough: 0, size: [400, 300], unit: 'mm', cuts: 0 });
    expect(r.info.inner).toBeFalsy();
    holesAt(r, HOLES);
    near(net(r.dxf), 400 * 300 - HOLES.reduce((s, [, x]) => s + Math.PI * x * x, 0), 0.5);
    // 앱이 말하는 면 넓이는 24토막 원이다 — 원과 24각형의 차이만큼만 다르다
    const m = d.scene.meshes[0]!;
    const runs = (d.scene.meta!.faceRuns as Uint32Array[])[0]!;
    const areas = [...runs].map((s, i) => faceGeometry(m, s, (runs[i + 1] ?? m.indices!.length / 3) - s).area);
    near(Math.max(...areas), net(r.dxf) + HOLES.reduce((s, [, x]) => s + Math.PI * x * x - gon(x, 24), 0), 0.5);
    expect(r.dxf.header.get('$INSUNITS')).toBe('4');
    expect(r.dxf.header.get('$ACADVER')).toBe('AC1015');
    expect(r.dxf.layers).toEqual(['0', 'HOLES', 'OPEN', 'OUTLINE']);
  });

  it('아래에서 보면 거울이 된다(아래에서 본 모양) — 위에서 본 것과 섞이지 않는다', () => {
    const d = doc(model(plate()));
    holesAt(ok(save(d, { from: [0, 0, -1, 0] })), HOLES.map(([[x, y], r]) => [[x, 300 - y], r]));
    // 원근: 눈이 판 위에 있으면 위에서
    holesAt(ok(save(d, { from: [9000, 9000, 40, 1] })), HOLES);
  });

  it('둥근 모서리 판: 곧은 변 넷과 호 넷이 틈 없이 이어진다', () => {
    const l = start();
    arc(l, [30, 30], 30, 180, 270, 6);
    arc(l, [170, 30], 30, 270, 360, 6);
    arc(l, [170, 70], 30, 0, 90, 6);
    arc(l, [30, 70], 30, 90, 180, 6);
    // 호의 끝점마다 곧은 변이 시작한다
    const p = start();
    for (let k = 0; k < 4; k++) {
      p.p.push(...l.p.slice(6 * k, 6 * k + 6));
      p.arc.push(...l.arc.slice(6 * k, 6 * k + 6));
      const e: P2 = ([[30, 0], [200, 30], [170, 100], [0, 70]] as P2[])[k]!;
      to(p, e);
    }
    const r = ok(save(doc(model(board([p], 18)))));
    expect(r.info).toMatchObject({ outer: 1, holes: 0, arcs: 4, circles: 0, rough: 0, size: [200, 100] });
    expect(r.dxf.arcs.map((a) => +a.r.toFixed(3))).toEqual([30, 30, 30, 30]);
    near(net(r.dxf), 200 * 100 - (4 - Math.PI) * 900, 0.2);
  });

  it('긴 홈: 곧은 변 둘과 반원 둘이 구멍 하나를 이룬다', () => {
    const slot = start();
    to(slot, [50, 40]);
    arc(slot, [150, 50], 10, -90, 90, 12);
    to(slot, [150, 60]);
    arc(slot, [50, 50], 10, 90, 270, 12);
    const r = ok(save(doc(model(board([rect(0, 0, 200, 100), back(slot)], 18)))));
    expect(r.info).toMatchObject({ outer: 1, holes: 1, arcs: 2, rough: 0 });
    expect(r.dxf.rings.map((x) => x.types.split(' ').sort().join(' '))).toEqual(['LWPOLYLINE', 'ARC ARC LINE LINE']);
    near(r.dxf.rings[1]!.area, 100 * 20 + Math.PI * 100, 0.1);
    expect(r.dxf.arcs.every((a) => Math.abs(a.r - 10) < 1e-3)).toBe(true);
  });

  it('창을 낸 벽: 앞에서 보면 창이 왼쪽, 뒤에서 보면 오른쪽 — 위가 위로 온다', () => {
    // 벽을 눕혀 그린 뒤 세운다(x, y, z) → (x, −z, y)
    const wall = board([rect(0, 0, 3000, 2400), back(rect(400, 900, 1400, 2100))], 200);
    const stand = T([1, 0, 0, 0, 0, -1, 0, 1, 0], 500, 700, 0);
    const d = doc(model(wall, 2, stand));
    const m0 = d.scene.meshes[0]!;
    const zs = [...m0.positions].filter((_, i) => i % 3 === 2).map((v) => Math.round(v + (m0.origin?.[2] ?? 0)));
    expect([Math.min(...zs), Math.max(...zs)]).toEqual([0, 2400]);
    const win = (r: Saved): number[] => {
      const p = r.text.split('HOLES\r\n100\r\nAcDbPolyline')[1]!;
      const xs = [...p.matchAll(/\r\n 10\r\n(\S+)\r\n 20\r\n(\S+)/g)].slice(0, 4).map((m) => [Number(m[1]), Number(m[2])] as P2);
      return [Math.min(...xs.map((q) => q[0])), Math.min(...xs.map((q) => q[1])), Math.max(...xs.map((q) => q[0])), Math.max(...xs.map((q) => q[1]))].map((v) => Math.round(v * 100) / 100);
    };
    const front = ok(save(d, { from: [0, -1, 0, 0] }));
    expect(front.info).toMatchObject({ outer: 1, holes: 1, circles: 0, arcs: 0, size: [3000, 2400] });
    expect(net(front.dxf)).toBeCloseTo(3000 * 2400 - 1000 * 1200, 0);
    expect(win(front)).toEqual([400, 900, 1400, 2100]);
    expect(win(ok(save(d, { from: [0, 1, 0, 0] })))).toEqual([1600, 900, 2600, 2100]);
    // 바로 위에서 보고 있으면 어느 쪽도 아니다 — 앞에서 본 것으로
    expect(win(ok(save(d)))).toEqual([400, 900, 1400, 2100]);
  });

  it('돌리고 옮기고 두 배로 키운 그룹: 실제 크기로, 긴 변이 축에 맞게', () => {
    const [c, s] = [2 * Math.cos(0.4), 2 * Math.sin(0.4)];
    const r = ok(save(doc(model(plate(), 2, T([c, s, 0, -s, c, 0, 0, 0, 2], 12345, -6789, 500)))));
    expect(r.info).toMatchObject({ outer: 1, holes: 4, circles: 4, rough: 0, size: [expect.closeTo(800, 2), expect.closeTo(600, 2)] });
    holesAt(r, HOLES.map(([[x, y], k]) => [[2 * x, 2 * y], 2 * k]), 4e-3);
  });

  it('거울 배치는 거울 모양 그대로(실제 부품의 모양)', () => {
    holesAt(ok(save(doc(model(plate(), 2, T([-1, 0, 0, 0, 1, 0, 0, 0, 1], 900))))), HOLES.map(([[x, y], r]) => [[400 - x, y], r]));
  });

  it('한 방향으로만 늘여 눌린 원은 꺾은선으로 두고 수를 말한다', () => {
    const r = ok(save(doc(model(plate(), 2, T([2, 0, 0, 0, 1, 0, 0, 0, 1])))));
    expect(r.info).toMatchObject({ outer: 1, holes: 4, circles: 0, arcs: 0, rough: 4, size: [800, 300] });
    near(net(r.dxf), 2 * (400 * 300 - HOLES.reduce((n, [, x]) => n + gon(x, 24), 0)), 1);
  });

  it('인치 모형은 인치로($INSUNITS 1), 미터 모형은 mm로', () => {
    const r = ok(save(doc(model(board([rect(0, 0, 254, 127), hole([50.8, 50.8], 12.7)], 25.4), 0))));
    expect(r.info).toMatchObject({ unit: 'in', size: [10, 5], circles: 1 });
    expect(r.dxf.header.get('$INSUNITS')).toBe('1');
    expect(r.dxf.circles[0]).toMatchObject({ c: [2, 2], r: 0.5 });
    const m = ok(save(doc(model(plate(), 4))));
    expect(m.info).toMatchObject({ unit: 'mm', size: [400, 300], circles: 4 });
    holesAt(m, HOLES);
  });

  it.each([3, 4, 5])('좌표를 인치 소수 %d자리로 반올림해도 원·호와 고리 수가 같다', (digits) => {
    const r = ok(save(doc(model(plate({ digits })))));
    expect(r.info).toMatchObject({ outer: 1, holes: 4, circles: 4, rough: 0 });
    holesAt(r, HOLES, 0.03);
    const turned = ok(save(doc(model(plate({ digits }), 2, T([0.6, 0.8, 0, -0.8, 0.6, 0, 0, 0, 1], 77)))));
    expect(turned.info).toMatchObject({ outer: 1, holes: 4, circles: 4, rough: 0 });
    // 53°를 돌려 놓았으므로 덜 돌리는 쪽(37°)으로 맞춘다: 가로가 300
    near(turned.info.size[0], 300, 0.03);
    near(turned.info.size[1], 400, 0.03);
  });

  it('짧은 변이 반올림으로 조금 기울어도 가장 긴 변이 축에 맞는다', () => {
    // 한 변 8 mm 네모 구멍: 넷째 자리로 반올림하면 변의 각이 0.0003 rad까지 어긋난다. 500 mm 변에서는 0.1 mm가 넘는다
    const small = Array.from({ length: 12 }, (_, i): Path => {
      const [x, y, a] = [40.37 + 37.13 * i, 30.71 + 19.57 * i, 0.0002 * (i % 2 ? 1 : -1)];
      return back(to(start(), ...([[0, 0], [8, 0], [8, 8], [0, 8]] as P2[]).map(([u, v]): P2 => [x + u - a * v, y + v + a * u])));
    });
    const r = ok(save(doc(model(board([rect(0, 0, 500, 300), ...small], 18), 2, T([Math.cos(1), Math.sin(1), 0, -Math.sin(1), Math.cos(1), 0, 0, 0, 1], 812, -455)))));
    expect(r.info).toMatchObject({ outer: 1, holes: 12, rough: 0 });
    near(Math.max(...r.info.size), 500, 0.004);
    near(Math.min(...r.info.size), 300, 0.004);
  });

  it('안쪽으로 파인 호, 시작점이 어긋난 원, 짧게 남은 호', () => {
    const l = start();
    to(l, [0, 0], [100, 0], [100, 20]);
    // 오른쪽에서 안으로 파인 반원(시계 방향)
    arc(l, [100, 50], 30, 270, 90, 16);
    to(l, [100, 80], [100, 100], [0, 100]);
    const r = ok(save(doc(model(board([l, hole([30, 50], 9, 36, 7)], 10)))));
    expect(r.info).toMatchObject({ outer: 1, holes: 1, arcs: 1, circles: 1, rough: 0, size: [100, 100] });
    near(net(r.dxf), 100 * 100 - Math.PI * 450 - Math.PI * 81, 0.1);
    near(r.dxf.arcs[0]!.r, 30, 1e-3);
  });

  it('둘로 나눠 그린 원(호 번호가 둘)도 같은 자리의 원이고, 구멍 안에 따로 놓인 판은 바깥 윤곽이 하나 더다', () => {
    const two = start();
    arc(two, [100, 100], 40, 0, 180, 12);
    arc(two, [100, 100], 40, 180, 360, 12);
    const whole = ok(save(doc(model(board([rect(0, 0, 300, 200), back(two)], 18)))));
    expect(whole.info).toMatchObject({ outer: 1, holes: 1, rough: 0 });
    near(net(whole.dxf), 300 * 200 - Math.PI * 1600, 0.2);
    // 구멍 안의 섬: 같은 높이의 다른 그룹(지름 40)
    const m = model(board([rect(0, 0, 300, 200), back(two)], 18));
    m.defs!.push({ name: '섬', kind: 'group', ents: board([circle([100, 100], 20)], 18) });
    m.root!.insts!.push({ kind: 'group', def: 1, m: T(I), name: '섬' });
    const isle = ok(save(doc(m)));
    expect(isle.info).toMatchObject({ outer: 2, holes: 1, rough: 0, size: [300, 200] });
    near(net(isle.dxf), 300 * 200 - Math.PI * 1600 + Math.PI * 400, 0.3);
  });
});

/** 판의 윗면을 한 줄로 나눈 것: 왼쪽 60 × 50, 오른쪽 40 × 50 */
const split = (edge: EdgeProps, flip = false): Ents => {
  const i = (v: number): number => v / 25.4;
  return {
    pts: ([[0, 0], [60, 0], [100, 0], [100, 50], [60, 50], [0, 50]] as P2[]).map(([x, y]): V => [i(x), i(y), 0]),
    faces: [{ loops: [[0, 1, 4, 5]] }, { loops: [flip ? [1, 4, 3, 2] : [1, 2, 3, 4]] }],
    edge: (a, b) => (a === 1 && b === 4 ? edge : {}),
  };
};
const pickFace = (d: SkpDoc, n: number): OutlineAsk['face'] => [0, (d.scene.meta!.faceRuns as Uint32Array[])[0]![n]!];

describe('면을 고르는 규칙', () => {
  const doc = (m: Model): SkpDoc => docOf(m, vffOf);

  it.each([
    ['부드러운', { soft: true, smooth: true }],
    ['숨긴', { hidden: true }],
  ])('%s 모서리로 나뉜 평평한 두 면은 한 윤곽(하나를 골라도)', (_, edge) => {
    const d = doc(model(split(edge)));
    for (const ask of [{}, { face: pickFace(d, 0)! }]) {
      const r = ok(save(d, ask));
      expect(r.info).toMatchObject({ outer: 1, holes: 0, size: [100, 50] });
      expect(r.info.inner).toBeFalsy();
      expect(r.dxf.rings.map((x) => x.area)).toEqual([5000]);
    }
  });

  it('굳은 모서리로 나뉜 면: 고른 면은 그 면만, 가장 넓은 쪽은 합치고 나눈 선을 뺀 것을 말한다', () => {
    const d = doc(model(split({})));
    const left = ok(save(d, { face: pickFace(d, 0)! }));
    expect(left.info).toMatchObject({ outer: 1, size: [60, 50] });
    expect(left.info.inner).toBeFalsy();
    expect(ok(save(d)).info).toMatchObject({ outer: 1, size: [100, 50], inner: true });
  });

  it('이웃 면이 뒤집혀 있어도 한 윤곽이고 두 번 나오지 않는다', () => {
    expect(ok(save(doc(model(split({ soft: true, smooth: true }, true))))).dxf.rings.map((x) => x.area)).toEqual([5000]);
  });

  it('같은 자리에 겹쳐 놓인 그룹은 한 번만, 나란한 그룹은 제자리에', () => {
    const e = board([rect(0, 0, 100, 50), hole([20, 20], 6)], 18);
    expect(ok(save(doc(model(e, 2, T(I), T(I))))).info).toMatchObject({ outer: 1, holes: 1, circles: 1 });
    const two = ok(save(doc(model(e, 2, T(I), T(I, 130, 0, 0)))));
    expect(two.info).toMatchObject({ outer: 2, holes: 2, circles: 2, size: [230, 50] });
    expect(two.dxf.circles.map((c) => c.c)).toEqual([[20, 20], [150, 20]]);
    // 높이가 다르면 한 평면이 아니다 — 보는 이에게 가까운 쪽만
    expect(ok(save(doc(model(e, 2, T(I), T(I, 130, 0, 40))))).info).toMatchObject({ outer: 1, holes: 1, size: [100, 50] });
  });

  it('기둥: 옆면은 휜 면이라 고르면 까닭을 말하고, 가장 넓은 평평한 쪽은 마구리', () => {
    const d = doc(model(board([circle([0, 0], 40)], 300)));
    const r = ok(save(d));
    expect(r.info).toMatchObject({ outer: 1, circles: 1, size: [80, 80] });
    near(r.dxf.circles[0]!.r, 40, 1e-3);
    expect(save(d, { face: pickFace(d, 0)! })).toBe('bent');
  });

  it('마구리 없는 관은 평평한 면이 없다고, 굳은 모서리의 각기둥은 옆면을 낸다', () => {
    const tube = board([circle([0, 0], 40)], 300);
    expect(save(doc(model({ ...tube, faces: tube.faces!.slice(0, 24) })))).toBe('bent');
    const hex: Path = { ...circle([0, 0], 40, 6), arc: Array<undefined>(6).fill(undefined) };
    expect(ok(save(doc(model(board([hex], 300))), { from: [0, -1, 0, 0] })).info).toMatchObject({ outer: 1, arcs: 0, size: [40, 300] });
  });

  it('둥글린 옆면이 부드럽게 이어진 판의 윗면은 휜 면이 아니다', () => {
    // 윗면의 네 변이 모두 부드럽고 이웃은 좁은 경사면
    const i = (v: number): number => v / 25.4;
    const top = [[10, 10], [190, 10], [190, 90], [10, 90]], low = [[0, 0], [200, 0], [200, 100], [0, 100]];
    const ents: Ents = {
      pts: [...top.map(([x, y]): V => [i(x!), i(y!), i(10)]), ...low.map(([x, y]): V => [i(x!), i(y!), 0])],
      faces: [{ loops: [[0, 1, 2, 3]] }, ...[0, 1, 2, 3].map((k) => ({ loops: [[4 + k, 4 + ((k + 1) % 4), (k + 1) % 4, k]] }))],
      edge: () => ({ soft: true, smooth: true }),
    };
    expect(ok(save(doc(model(ents)))).info).toMatchObject({ outer: 1, size: [180, 80] });
  });
});

describe('단면의 윤곽', () => {
  const doc = (m: Model): SkpDoc => docOf(m, vffOf);

  it('판을 눕혀 자르면 윗면과 같은 윤곽, 구멍은 원으로', () => {
    const d = doc(model(plate()));
    const r = ok(save(d, {}, [cutAt(d.scene, [0, 0, 1], 9)]));
    expect(r.info).toMatchObject({ outer: 1, holes: 4, circles: 4, rough: 0, cuts: 1, size: [400, 300] });
    holesAt(r, HOLES, 4e-3);
    // 자르는 쪽을 뒤집으면 아래에서 본 것
    holesAt(ok(save(d, {}, [cutAt(d.scene, [0, 0, -1], -9)])), HOLES.map(([[x, y], k]) => [[x, 300 - y], k]), 4e-3);
  });

  it('구멍 둘을 지나게 세워 자르면 네모 셋', () => {
    const d = doc(model(plate()));
    const r = ok(save(d, {}, [cutAt(d.scene, [0, -1, 0], -40)]));
    expect(r.info).toMatchObject({ outer: 3, holes: 0, circles: 0, arcs: 0, rough: 0, cuts: 1, size: [400, 18] });
    expect(r.dxf.rings.map((x) => +x.area.toFixed(1)).sort((a, b) => a - b)).toEqual([42 * 18, 45 * 18, (342 - 55) * 18]);
  });

  it('반올림한 좌표의 판도 단면에서 원 넷', () => {
    const d = doc(model(plate({ digits: 3 })));
    expect(ok(save(d, {}, [cutAt(d.scene, [0, 0, 1], 9)])).info).toMatchObject({ outer: 1, holes: 4, circles: 4, rough: 0 });
  });

  it('둥근 모서리 판의 단면은 호 넷, 비스듬히 자른 기둥은 꺾은선 하나', () => {
    const l = start();
    ([[30, 30, 180], [170, 30, 270], [170, 70, 0], [30, 70, 90]] as const).forEach(([x, y, a], k) => {
      arc(l, [x, y], 30, a, a + 90, 6);
      to(l, ([[30, 0], [200, 30], [170, 100], [0, 70]] as P2[])[k]!);
    });
    const d = doc(model(board([l], 18)));
    expect(ok(save(d, {}, [cutAt(d.scene, [0, 0, 1], 9)])).info).toMatchObject({ outer: 1, arcs: 4, rough: 0, size: [200, 100] });
    const pole = doc(model(board([circle([0, 0], 40)], 300)));
    const s = Math.SQRT1_2;
    const slant = ok(save(pole, {}, [cutAt(pole.scene, [s, 0, s], 150 * s)]));
    expect(slant.info).toMatchObject({ outer: 1, circles: 0, arcs: 0, rough: 1 });
    near(net(slant.dxf), gon(40, 24) * Math.SQRT2, 0.5);
    expect(ok(save(pole, {}, [cutAt(pole.scene, [0, 0, 1], 100)])).info).toMatchObject({ outer: 1, circles: 1, rough: 0, size: [80, 80] });
  });

  it('단면이 둘이면 나란히 놓고 수를 말한다', () => {
    const d = doc(model(board([rect(0, 0, 100, 60)], 40)));
    const r = ok(save(d, {}, [cutAt(d.scene, [0, 0, 1], 30), cutAt(d.scene, [1, 0, 0], 70)]));
    // 뒤 단면이 앞 단면의 막은 면도 자른다: 70 × 60, 60 × 30, 사이 10
    expect(r.info).toMatchObject({ outer: 2, cuts: 2, size: [140, 60] });
    expect(r.dxf.rings.map((x) => +x.area.toFixed(1))).toEqual([4200, 1800]);
  });

  it('자른 자리에 딱 맞게 끝난 입체는 그 끝 면, 아무것도 지나지 않으면 까닭', () => {
    const d = doc(model(board([rect(0, 0, 100, 60)], 40)));
    expect(ok(save(d, {}, [cutAt(d.scene, [0, 0, 1], 40)])).info).toMatchObject({ outer: 1, size: [100, 60] });
    expect(save(d, {}, [cutAt(d.scene, [0, 0, 1], 90)])).toBe('uncut');
  });

  it('열린 형상: 닫힌 고리는 겹친 수로 바깥·구멍, 이어지지 않은 선은 OPEN', () => {
    // 바닥 없는 상자 안에 바닥 없는 상자(벽 두 겹) + 홑벽 하나
    const walls = (x0: number, y0: number, x1: number, y1: number): Ents => {
      const b = board([rect(x0, y0, x1, y1)], 40);
      return { ...b, faces: b.faces!.slice(0, 4) };
    };
    const a = walls(0, 0, 100, 60), b = walls(10, 10, 90, 50);
    const one: Ents = { pts: [...a.pts!, ...b.pts!], faces: [...a.faces!, ...b.faces!.map((f) => ({ loops: f.loops.map((l) => l.map((i) => i + 8)) }))] };
    const d = doc(model(one));
    expect(ok(save(d, {}, [cutAt(d.scene, [0, 0, 1], 20)])).info).toMatchObject({ outer: 1, holes: 1, open: 0, size: [100, 60] });
    const corner = doc(model({ pts: a.pts!.filter((_, i) => i % 4 !== 3), faces: [{ loops: [[0, 1, 4, 3]] }, { loops: [[1, 2, 5, 4]] }] }));
    const r = ok(save(corner, {}, [cutAt(corner.scene, [0, 0, 1], 20)]));
    expect(r.info).toMatchObject({ outer: 0, holes: 0, open: 1, size: [100, 60] });
    expect(r.dxf.open.map((p) => p.length)).toEqual([3]);
    expect(r.dxf.rings[0]!.layer).toBe('OPEN');
  });
});

describe('DXF 글', () => {
  it('뼈대의 차례와 핸들: 되풀이 없는 핸들, 가리키는 임자가 모두 있다', () => {
    const { dxf, text } = ok(save(docOf(model(plate()), vffOf)));
    expect(dxf.sections).toEqual(['HEADER', 'CLASSES', 'TABLES', 'BLOCKS', 'ENTITIES', 'OBJECTS']);
    expect(new Set(dxf.handles).size).toBe(dxf.handles.length);
    expect(dxf.owners.filter((h) => h !== '0' && !dxf.handles.includes(h))).toEqual([]);
    expect(parseInt(dxf.header.get('$HANDSEED')!, 16)).toBeGreaterThan(Math.max(...dxf.handles.map((h) => parseInt(h, 16))));
    expect(text.endsWith('  0\r\nEOF\r\n')).toBe(true);
    // 지수 꼴·NaN이 없다
    expect(/\d[eE][+-]?\d|NaN|Infinity/.test(text.split('AcDbLayout')[0]!)).toBe(false);
  });
});
