/**
 * 561차: 앞 판과 견주기 — 두 SketchUp 모형(앞 판 a, 지금 문서 b)에서 놓인 그룹·컴포넌트를 짝지어 달라진 것을 센다.
 *
 * 장면(펼친 삼각형)이 아니라 해석기의 중간 모형(인치, f64)끼리 견준다: 그룹·컴포넌트의 짝을 겹친 단계마다 짓고, 정의 하나는 짝마다 한 번만 본다.
 *
 * 짝을 짓는 차례(앞에서 지어지면 뒤는 보지 않는다):
 *   1. 영구 번호(2017부터 파일에 남는다)나 인스턴스 GUID가 같고, 정의·자리·이름·겹친 부피 가운데 하나가 받쳐 줄 때
 *   2. 같은 정의가 같은 자리에 있거나 같은 상자를 차지할 때
 *   3. 그룹이 같은 자리에 있거나 서로 절반 넘게 겹칠 때(고친 그룹)
 *   4. 같은 정의가 양쪽에 하나씩만 남았거나, 이름이 하나씩만 같거나, 남은 것이 모두 같은 거리만큼 옮겨졌을 때(번호도 GUID도 이어지지 않는 파일만)
 * 그 밖은 옮긴 것으로 우기지 않고 빠짐과 더해짐으로 적는다.
 * 같은 정의: 컴포넌트는 이름(모형 안에서 하나뿐) → GUID → 모양, 그룹은 GUID → 모양.
 *
 * 562차: 그 짝 안의 글·치수·단면 평면·안내선과 모형의 장면도 견준다(comparenotes.ts) — 줄은 형상 줄 뒤에 따로 둔다.
 * 572차: 짝지은 면·모서리가 화면에 그려지는지(숨김·부드러움)와 이어 칠한 음영, 글·치수의 지시선·화살표·글을 놓는 법도 본다. 값만 다르고 화면이 같은 것은 적지 않는다.
 * 564차: 글·치수의 글꼴·색, 장면의 그림자·그리기 축·켜진 단면, 스타일도 견준다(comparelooks.ts).
 *
 * 자리·치수는 TOL(0.1 mm) 안쪽이면 같은 것이다 — 좌표를 반올림해 적은 파일에서도 답이 갈리지 않게, 격자에 맞춰 자르지 않고 가장 가까운 점을 찾는다.
 */
import { modelStyle, noteLook, pageLooks, type Styles } from './comparelooks';
import { noteLines, noteRow, notesOf, pairNotes, pairScenes, sceneRow, titleOf, type Note } from './comparenotes';
import { BLIND, CMP, LAYERS, type CmpBlind, type CmpLayer, type CmpMesh, type CmpResult, type CmpRow } from './comparetypes';
import { Grid, MM, point, TOL, type M4 } from './grid';
import { F64, U32 } from './grow';
import type { SkpMaterialInfo } from './materials';
import { FLAG_HIDDEN, FLAG_SMOOTH, FLAG_SOFT_SMOOTH, type SkpDefinition, type SkpDimension, type SkpEntities, type SkpInstance, type SkpModel, type SkpPage, type SkpSectionPlane, type SkpText } from './model';
import { faceArea, modelTree, mul4, repairFaceNormals, triangulateFace } from './scene';
import { unitsFor } from './scene-meta';
import { cornerNormals, type CornerNormals } from './scene-smooth';
import { solidInfo } from './solid';

export * from './comparetypes';
export { TOL } from './grid';

/** 한 파일 안에서 같은 점으로 보는 거리(인치) */
const SAME = 1e-4;

export interface CmpSide {
  model: SkpModel;
  materials: Map<string, SkpMaterialInfo>;
  /** 스타일 글을 푼 것(없으면 렌더링 설정에 적힌 값만 본다) */
  styles?: Styles;
}

interface Box {
  lo: [number, number, number];
  hi: [number, number, number];
}
/** 놓인 것 하나 */
interface Item {
  inst: SkpInstance;
  def: SkpDefinition;
  /** 윗단계 기준 배치(b는 a의 윗단계 틀로 옮긴 것) */
  m: M4;
  /** 윗단계의 자식 차례 */
  at: number;
  box: Box | null;
}
interface Own {
  /** 짝 없는 면·모서리(표 차례) */
  fa: number[];
  fb: number[];
  ea: number[];
  eb: number[];
  /** 재질이 다른 면: [b 면, 앞면 재질 앞·뒤 판, 뒷면 재질 앞·뒤 판] */
  paint: [number, string, string, string, string][];
  flips: number;
  /** 572차: 짝은 맞지만 안 보이게 된 면·모서리(a 차례)와 보이게 된 것(b 차례), 이어 칠한 음영이 달라진 면(b 차례) */
  off: { faces: number[]; edges: number[] };
  on: { faces: number[]; edges: number[] };
  shade: number[];
  /** 태그가 다른 면·모서리: 앞 판 이름 → 지금 이름마다 수 */
  tagged: Map<string, Map<string, number>>;
}
interface Kid {
  a: Item;
  b: Item;
  pair: Pair;
  row: number;
  /** 놓인 것 통째로 칠한다(면 몇 개만 바뀐 것은 그 면만) */
  full: boolean;
}
/** 짝지은 두 묶음(정의 또는 모형) */
interface Pair {
  A: SkpEntities;
  B: SkpEntities;
  da: SkpDefinition | null;
  db: SkpDefinition | null;
  /** b의 자기 좌표 → a의 자기 좌표(축만 바뀐 정의·통째로 옮긴 모형이 아니면 null = 그대로) */
  f: M4 | null;
  own: Own;
  kids: Kid[];
  gone: Item[];
  come: Item[];
  goneRow: number[];
  comeRow: number[];
  /** 이 짝을 놓은 자리(윗짝의 자식 줄) 수와 놓인 것 수 */
  uses: number;
  placed: number;
  path: string[];
  row: number;
  /** 자기나 안쪽에 줄이 있다 */
  dirty: boolean;
  /** 달라진 주석과 그 줄 */
  notes: { a: Note | null; b: Note | null; row: number }[];
}

const IDENT: M4 = Float64Array.of(1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1);

/** 나눔수(마지막 칸)를 1로 */
function unit(m: M4): M4 {
  const w = m[15]!;
  return w === 1 || !w ? m : m.map((v) => v / w);
}
const det3 = (m: M4): number =>
  m[0]! * (m[5]! * m[10]! - m[9]! * m[6]!) - m[4]! * (m[1]! * m[10]! - m[9]! * m[2]!) + m[8]! * (m[1]! * m[6]! - m[5]! * m[2]!);

/** 아핀 변환의 역(납작하게 눌린 변환이면 null) */
function invert(m: M4): M4 | null {
  const d = det3(m);
  const c = [m[5]! * m[10]! - m[9]! * m[6]!, m[9]! * m[2]! - m[1]! * m[10]!, m[1]! * m[6]! - m[5]! * m[2]!, m[8]! * m[6]! - m[4]! * m[10]!, m[0]! * m[10]! - m[8]! * m[2]!, m[4]! * m[2]! - m[0]! * m[6]!, m[4]! * m[9]! - m[8]! * m[5]!, m[8]! * m[1]! - m[0]! * m[9]!, m[0]! * m[5]! - m[4]! * m[1]!];
  if (!(Math.abs(d) > 1e-30)) return null;
  const o = new Float64Array(16);
  for (let i = 0; i < 3; i++) for (let k = 0; k < 3; k++) o[4 * i + k] = c[3 * i + k]! / d;
  for (let k = 0; k < 3; k++) o[12 + k] = -(o[k]! * m[12]! + o[4 + k]! * m[13]! + o[8 + k]! * m[14]!);
  o[15] = 1;
  return o.every(Number.isFinite) ? o : null;
}

const corner = (b: Box, i: number): [number, number, number] => [i & 1 ? b.hi[0] : b.lo[0], i & 2 ? b.hi[1] : b.lo[1], i & 4 ? b.hi[2] : b.lo[2]];
const POINT: Box = { lo: [0, 0, 0], hi: [0, 0, 0] };

function grow(b: Box | null, x: number, y: number, z: number): Box {
  if (!b) return { lo: [x, y, z], hi: [x, y, z] };
  const p = [x, y, z];
  for (let k = 0; k < 3; k++) {
    if (p[k]! < b.lo[k]!) b.lo[k] = p[k]!;
    if (p[k]! > b.hi[k]!) b.hi[k] = p[k]!;
  }
  return b;
}
function through(b: Box | null, m: M4, into: Box | null = null): Box | null {
  if (b) for (let i = 0; i < 8; i++) into = grow(into, ...point(m, ...corner(b, i)));
  return into;
}

/** 두 배치에서 상자의 모든 꼭짓점이 같은 자리인지(회전 칸의 반올림이 큰 상자에서 벌어지는 몫을 조금 봐준다) */
function near(a: M4, b: M4, box: Box | null): boolean {
  const c = box ?? POINT;
  const span = Math.max(1, ...[0, 1, 2].map((k) => Math.max(Math.abs(c.lo[k]!), Math.abs(c.hi[k]!))));
  const tol = TOL + 1e-6 * span;
  for (let i = 0; i < 8; i++) {
    const p = corner(c, i);
    const u = point(a, ...p);
    const v = point(b, ...p);
    if (!(Math.hypot(u[0] - v[0], u[1] - v[1], u[2] - v[2]) <= tol)) return false;
  }
  return true;
}

/** 두 상자가 겹친 부피 ÷ 합친 부피(납작한 상자도 셈할 수 있게 조금 부풀린다) */
function overlap(a: Box | null, b: Box | null): number {
  if (!a || !b) return 0;
  let both = 1;
  let va = 1;
  let vb = 1;
  for (let k = 0; k < 3; k++) {
    const d = Math.min(a.hi[k]!, b.hi[k]!) - Math.max(a.lo[k]!, b.lo[k]!) + 2 * TOL;
    if (!(d > 0)) return 0;
    both *= d;
    va *= a.hi[k]! - a.lo[k]! + 2 * TOL;
    vb *= b.hi[k]! - b.lo[k]! + 2 * TOL;
  }
  return both / (va + vb - both);
}

/** 면의 고리(정점 번호) → 방향·시작 자리와 상관없는 열쇠 */
function faceKey(e: SkpEntities, k: number, id: Int32Array): string {
  const { loopStart, cornerStart, vertex } = e.faces;
  const loops: number[][] = [];
  for (let l = loopStart[k]!; l < loopStart[k + 1]!; l++) {
    const v: number[] = [];
    for (let c = cornerStart[l]!; c < cornerStart[l + 1]!; c++) {
      const n = id[vertex[c]!]!;
      if (n !== v[v.length - 1]) v.push(n);
    }
    while (v.length > 1 && v[0] === v[v.length - 1]) v.pop();
    const n = v.length;
    let at = 0;
    for (let i = 1; i < n; i++) if (v[i]! < v[at]!) at = i;
    const dir = n > 2 && v[(at + n - 1) % n]! < v[(at + 1) % n]! ? n - 1 : 1;
    loops.push(v.map((_, i) => v[(at + i * dir) % n]!));
  }
  // 고리 차례는 점 번호로(말과 상관없는 차례)
  if (loops.length > 1) loops.sort((a, b) => a.length - b.length || a.reduce((d, x, i) => d || x - b[i]!, 0));
  return loops.join('|');
}

const hex = (c: readonly number[]): string => `#${[0, 1, 2].map((k) => Math.round(255 * Math.min(1, Math.max(0, c[k]!))).toString(16).padStart(2, '0')).join('')}`;

class Side {
  readonly mats = new Map<number, string>();
  readonly info = new Map<string, SkpMaterialInfo>();
  readonly tagSet: Set<string>;
  readonly off = new Set<string>();
  private readonly boxes = new Map<SkpEntities, Box | null>();
  private readonly lists = new Map<SkpEntities, Item[]>();
  constructor(readonly model: SkpModel, materials: Map<string, SkpMaterialInfo>) {
    for (const [id, folder] of model.materials) {
      const i = materials.get(folder);
      const name = i?.name || folder;
      this.mats.set(id, name);
      if (i) this.info.set(name, i);
    }
    this.tagSet = new Set([...model.layers].filter(([id]) => id !== model.defaultLayer).map(([, n]) => n));
    const folders = model.tagFolders ?? [];
    const shut = (f: number | undefined): boolean => {
      for (let i = f ?? -1, n = 0; i >= 0 && folders[i] && n < 64; i = folders[i]!.parent, n++) if (!folders[i]!.visible) return true;
      return false;
    };
    for (const t of model.tags ?? []) if (!t.visible || shut(t.folder)) this.off.add(t.id === model.defaultLayer ? '' : t.name);
  }
  mat(id: number | undefined): string {
    return id === undefined || id !== id ? '' : (this.mats.get(id) ?? '');
  }
  /** 재질의 색(모르는 재질이면 없음) */
  tint(id: number): string | undefined {
    const i = this.info.get(this.mats.get(id) ?? '');
    return i && hex(i.color);
  }
  /** 영구 번호 → 모형에 놓인 단면 평면 */
  planes(): Map<number, SkpSectionPlane> {
    const out = new Map<number, SkpSectionPlane>();
    const seen = new Set<SkpEntities>();
    const visit = (e: SkpEntities): void => {
      if (seen.has(e)) return;
      seen.add(e);
      for (const s of e.sections ?? []) if (s.pid !== undefined && !out.has(s.pid)) out.set(s.pid, s);
      for (const i of this.items(e)) visit(i.def.entities);
    };
    visit(this.model.root);
    return out;
  }
  /** 태그 이름(기본 태그·없음은 '') */
  tag(id: number | undefined): string {
    return id === undefined || id !== id || id === this.model.defaultLayer ? '' : (this.model.layers.get(id) ?? '');
  }
  /** 자식 인스턴스(정의가 없거나 자기를 품은 것은 뺀다 — scene.ts childrenOf와 같은 차례) */
  items(e: SkpEntities): Item[] {
    let l = this.lists.get(e);
    if (!l) {
      l = [];
      for (const inst of e.instances) {
        const def = this.model.definitions.get(inst.definition);
        if (!def || def.entities === e) continue;
        const m = unit(inst.matrix);
        l.push({ inst, def, m, at: l.length, box: through(this.box(def.entities), m) });
      }
      this.lists.set(e, l);
    }
    return l;
  }
  /** 묶음의 자기 좌표 상자(안쪽까지) */
  box(e: SkpEntities): Box | null {
    const had = this.boxes.get(e);
    if (had !== undefined) return had;
    // 순환하는 깨진 정의는 빈 상자로
    this.boxes.set(e, null);
    let b: Box | null = null;
    const p = e.points;
    for (let i = 0; i < p.length; i += 3) b = grow(b, p[i]!, p[i + 1]!, p[i + 2]!);
    for (const inst of e.instances) {
      const def = this.model.definitions.get(inst.definition);
      if (def) b = through(this.box(def.entities), unit(inst.matrix), b);
    }
    this.boxes.set(e, b);
    return b;
  }
}

/** 이보다 덜 기운 음영은 같은 것으로 본다(1° — 좌표를 반올림해 적은 파일) */
const SAME_SHADE = Math.cos(Math.PI / 180);
/** 572차: 이어 칠한 꼭짓점 법선(화면과 같은 셈 — scene-smooth.ts)이 달라진 b 면. 매끈한 모서리가 바뀐 묶음만 부른다. ia·ib: 점 → 두 표에 함께 쓰는 번호(null = 표가 같다) */
function shaded(A: SkpEntities, B: SkpEntities, mate: Int32Array, ia: Int32Array | null, ib: Int32Array | null, turn: (n: [number, number, number]) => [number, number, number]): number[] {
  const [ca, cb] = [cornerNormals(A), cornerNormals(B)];
  const out: number[] = [];
  /** 면 k의 꼭짓점 번호 → 단위 법선(한 면이 같은 점을 두 번 쓰면 처음 것 — cornerNormals가 잇는 것) */
  const corners = (e: SkpEntities, cn: CornerNormals | null, k: number, id: Int32Array | null): Map<number, [number, number, number]> => {
    const m = new Map<number, [number, number, number]>();
    const [s, t] = [e.faces.cornerStart[e.faces.loopStart[k]!]!, e.faces.cornerStart[e.faces.loopStart[k + 1]!]!];
    const at = cn && cn.faceIndex[k]! >= 0 ? cn.start[cn.faceIndex[k]!]! : -1;
    for (let c = s; c < t; c++) {
      const v = id ? id[e.faces.vertex[c]!]! : e.faces.vertex[c]!;
      if (m.has(v)) continue;
      const [n, o] = at < 0 ? [e.faces.normal, 3 * k] : [cn!.normals, 3 * (at + c - s)];
      m.set(v, [n[o]!, n[o + 1]!, n[o + 2]!]);
    }
    return m;
  };
  for (let k = 0; k < mate.length; k++) {
    const i = mate[k]!;
    if (i < 0 || (!(ca && ca.faceIndex[i]! >= 0) && !(cb && cb.faceIndex[k]! >= 0))) continue;
    const was = corners(A, ca, i, ia);
    for (const [v, n] of corners(B, cb, k, ib)) {
      const [p, q] = [was.get(v), turn(n)];
      if (!p || p[0] * q[0] + p[1] * q[1] + p[2] * q[2] >= SAME_SHADE * Math.hypot(...p) * Math.hypot(...q)) continue;
      out.push(k);
      break;
    }
  }
  return out;
}
/** 화면에 그려지는지나 음영이 달라진 것의 수 */
const drawnIn = (o: Own): number => o.off.faces.length + o.off.edges.length + o.on.faces.length + o.on.edges.length + o.shade.length;

/** 면·모서리 표가 자리까지 그대로인지(대부분의 정의 — 점을 찾지 않고 끝낸다) */
function sameTables(A: SkpEntities, B: SkpEntities): boolean {
  if (A.points.length !== B.points.length || A.faces.length !== B.faces.length || A.edges.length !== B.edges.length) return false;
  for (let i = 0; i < A.points.length; i += 3)
    if (!(Math.hypot(A.points[i]! - B.points[i]!, A.points[i + 1]! - B.points[i + 1]!, A.points[i + 2]! - B.points[i + 2]!) <= TOL)) return false;
  const eq = (x: ArrayLike<number>, y: ArrayLike<number>): boolean => {
    if (x.length !== y.length) return false;
    for (let i = 0; i < x.length; i++) if (x[i] !== y[i]) return false;
    return true;
  };
  return eq(A.faces.loopStart, B.faces.loopStart) && eq(A.faces.cornerStart, B.faces.cornerStart) && eq(A.faces.vertex, B.faces.vertex) && eq(A.edges.a, B.edges.a) && eq(A.edges.b, B.edges.b);
}

type Tally = Map<string, Map<string, number>>;
function tally(t: Tally, from: string, to: string, n: number): void {
  let m = t.get(from);
  if (!m) t.set(from, (m = new Map()));
  m.set(to, (m.get(to) ?? 0) + n);
}
/** 이름만 통째로 바뀐 태그·재질: 앞 판에만 있던 이름이 모두 지금만 있는 한 이름으로 바뀐 것(그 이름을 다른 것이 함께 받지 않을 때) */
function renames(t: Tally, A: Set<string>, B: Set<string>): Map<string, [string, number]> {
  const out = new Map<string, [string, number]>();
  const got = new Map<string, number>();
  for (const m of t.values()) for (const n of m.keys()) got.set(n, (got.get(n) ?? 0) + 1);
  for (const [from, m] of t) {
    const [to, n] = [...m][0]!;
    if (from && to && m.size === 1 && got.get(to) === 1 && !B.has(from) && !A.has(to)) out.set(from, [to, n]);
  }
  return out;
}

class Comparer {
  readonly a: Side;
  readonly b: Side;
  readonly pairs: Pair[] = [];
  private readonly byKey = new Map<string, Pair>();
  /** 컴포넌트 정의의 짝: 정의 → 양쪽에서 같은 번호 */
  private readonly comp = new Map<SkpDefinition, number>();
  /** 모양 갈래 */
  private readonly shapes = new Map<SkpDefinition, number>();
  private readonly reps = new Map<string, { grid: Grid; list: [SkpDefinition, Side][] }>();
  private classes = 0;
  /** 두 파일이 영구 번호·인스턴스 GUID를 함께 쓴다 */
  ids = false;
  private guids = false;

  constructor(a: CmpSide, b: CmpSide) {
    this.a = new Side(a.model, a.materials);
    this.b = new Side(b.model, b.materials);
    for (const s of [a, b]) for (const e of [s.model.root, ...[...s.model.definitions.values()].map((d) => d.entities)]) repairFaceNormals(e.points, e.faces);
    this.pairComponents();
    this.ids = this.share((i) => (i.pid! > 0 ? i.pid : undefined));
    this.guids = this.share((i) => i.guid || undefined);
  }

  private sideOf(d: SkpDefinition): Side {
    return this.a.model.definitions.get(d.id) === d ? this.a : this.b;
  }

  /** 컴포넌트 정의끼리 짝: 이름 → GUID → 모양(양쪽에 하나씩일 때만) */
  private pairComponents(): void {
    const list = (s: Side): SkpDefinition[] => [...s.model.definitions.values()].filter((d) => (d.kind ?? 'component') === 'component');
    let left = [list(this.a), list(this.b)] as [SkpDefinition[], SkpDefinition[]];
    let n = 0;
    const by = (key: (d: SkpDefinition) => string | number | undefined): void => {
      const maps = left.map((l) => {
        const m = new Map<string | number, SkpDefinition | null>();
        for (const d of l) {
          const k = key(d);
          if (k !== undefined && k !== '') m.set(k, m.has(k) ? null : d);
        }
        return m;
      });
      for (const [k, d] of maps[0]!) {
        const e = maps[1]!.get(k);
        if (!d || !e) continue;
        this.comp.set(d, ++n);
        this.comp.set(e, n);
      }
      left = left.map((l) => l.filter((d) => !this.comp.has(d))) as typeof left;
    };
    by((d) => d.name);
    by((d) => d.guid);
    // 빈 정의는 모양으로 짝짓지 않는다
    by((d) => (d.entities.points.length ? this.shape(d) : undefined));
    for (const l of left) for (const d of l) this.comp.set(d, ++n);
  }

  /** 모양이 같으면(자리 TOL 안, 안쪽 배치까지) 같은 번호. 태그·재질·이름은 보지 않는다 */
  private shape(d: SkpDefinition): number {
    const had = this.shapes.get(d);
    if (had !== undefined) return had;
    // 순환하는 깨진 정의가 자기를 다시 물으면 다른 것으로
    this.shapes.set(d, -1);
    const s = this.sideOf(d);
    const e = d.entities;
    const b = s.box(e);
    const sig = `${e.faces.length}|${e.edges.length}|${e.instances.length}`;
    let r = this.reps.get(sig);
    if (!r) this.reps.set(sig, (r = { grid: new Grid(), list: [] }));
    const at = b ? ([0, 1, 2].map((k) => b.hi[k]! - b.lo[k]!) as [number, number, number]) : ([-1, -1, -1] as [number, number, number]);
    let found: SkpDefinition | null = null;
    r.grid.each(...at, 3 * TOL, (n) => {
      if (!found && this.alike(r.list[n]![0], r.list[n]![1], d, s)) found = r.list[n]![0];
    });
    const id = found ? this.shapes.get(found)! : this.classes++;
    if (!found) {
      r.grid.add(...at);
      r.list.push([d, s]);
    }
    this.shapes.set(d, id);
    return id;
  }

  private alike(d: SkpDefinition, s: Side, e: SkpDefinition, t: Side): boolean {
    if (d.guid && d.guid === e.guid) return true;
    const x = s.box(d.entities);
    const y = t.box(e.entities);
    if (x && y && ![0, 1, 2].every((k) => Math.abs(x.lo[k]! - y.lo[k]!) <= 2 * TOL && Math.abs(x.hi[k]! - y.hi[k]!) <= 2 * TOL)) return false;
    const o = this.own(d.entities, s, e.entities, t, null);
    if (o.fa.length || o.fb.length || o.ea.length || o.eb.length) return false;
    const q = t.items(e.entities);
    const used = new Uint8Array(q.length);
    const g = new Grid();
    for (const i of q) g.add(i.m[12]!, i.m[13]!, i.m[14]!);
    return s.items(d.entities).every((i) => {
      let hit = -1;
      g.each(i.m[12]!, i.m[13]!, i.m[14]!, TOL, (n) => {
        if (hit < 0 && !used[n] && near(i.m, q[n]!.m, s.box(i.def.entities)) && this.shape(i.def) === this.shape(q[n]!.def)) hit = n;
      });
      if (hit >= 0) used[hit] = 1;
      return hit >= 0;
    });
  }

  /** 두 정의가 같은 것인지의 열쇠 */
  private key(d: SkpDefinition): string {
    return (d.kind ?? 'component') === 'component' ? `c${this.comp.get(d)}` : `${d.kind![0]}${this.shape(d)}`;
  }

  /** 앞 판의 번호(영구 번호·GUID)가 지금 파일에도 (같은 갈래로) 절반 넘게 남아 있는지 */
  private share(id: (i: SkpInstance) => number | string | undefined): boolean {
    const all = (s: Side): Map<number | string, SkpInstance> => {
      const m = new Map<number | string, SkpInstance>();
      for (const e of [s.model.root, ...[...s.model.definitions.values()].map((d) => d.entities)])
        for (const i of e.instances) {
          const k = id(i);
          if (k !== undefined) m.set(k, i);
        }
      return m;
    };
    const A = all(this.a);
    const B = all(this.b);
    let hit = 0;
    for (const [pid, i] of A) {
      const j = B.get(pid);
      const d = this.a.model.definitions.get(i.definition);
      const e = j && this.b.model.definitions.get(j.definition);
      if (d && e && (d.name === e.name || d.guid === e.guid)) hit++;
    }
    return hit > 0 && 2 * hit >= Math.min(A.size, B.size);
  }

  /** 자기 면·모서리(안쪽 배치는 빼고) 견주기. f: b → a 좌표 */
  private own(A: SkpEntities, sa: Side, B: SkpEntities, sb: Side, f: M4 | null): Own {
    const o: Own = { fa: [], fb: [], ea: [], eb: [], paint: [], flips: 0, off: { faces: [], edges: [] }, on: { faces: [], edges: [] }, shade: [], tagged: new Map() };
    /** b 면 → 짝지은 a 면(뒤집힌 면, 숨긴 면, 짝 없는 면은 -1) */
    const mate = new Int32Array(B.faces.length).fill(-1);
    let smooth = false;
    const sign = f && det3(f) < 0 ? -1 : 1;
    const N = (e: SkpEntities, k: number): number[] => [e.faces.normal[3 * k]!, e.faces.normal[3 * k + 1]!, e.faces.normal[3 * k + 2]!];
    const face = (i: number, k: number): void => {
      const u = N(A, i);
      const v = N(B, k);
      const w = f ? [0, 1, 2].map((r) => f[r]! * v[0]! + f[4 + r]! * v[1]! + f[8 + r]! * v[2]!) : v;
      const flip = sign * (u[0]! * w[0]! + u[1]! * w[1]! + u[2]! * w[2]!) < 0;
      const [x, y] = [A.faces.flags[i]! & FLAG_HIDDEN, B.faces.flags[k]! & FLAG_HIDDEN];
      if (x !== y) (x ? o.on : o.off).faces.push(x ? k : i);
      if (!flip && !x && !y) mate[k] = i;
      if (flip) o.flips++;
      // 뒤집힌 면은 앞뒤 재질도 함께 바뀌어 보인다 — 뒤집힘 하나로 적는다
      else {
        const p = [sa.mat(A.faces.front[i]), sa.mat(A.faces.back[i]), sb.mat(B.faces.front[k]), sb.mat(B.faces.back[k])] as const;
        if (p[0] !== p[2] || p[1] !== p[3]) o.paint.push([k, p[0], p[2], p[1], p[3]]);
      }
      tag(A.faces.layer[i], B.faces.layer[k]);
    };
    const tag = (x: number | undefined, y: number | undefined): void => {
      const u = sa.tag(x);
      const v = sb.tag(y);
      if (u !== v) tally(o.tagged, u, v, 1);
    };
    const edge = (i: number, k: number): void => {
      tag(A.edges.layer[i], B.edges.layer[k]);
      const [x, y] = [A.edges.flags[i]!, B.edges.flags[k]!];
      if (x === y) return;
      const [u, v] = [!(x & (FLAG_HIDDEN | FLAG_SOFT_SMOOTH)), !(y & (FLAG_HIDDEN | FLAG_SOFT_SMOOTH))];
      if (u !== v) (u ? o.off : o.on).edges.push(u ? i : k);
      if ((x ^ y) & FLAG_SMOOTH) smooth = true;
    };
    if (!f && sameTables(A, B)) {
      for (let k = 0; k < A.faces.length; k++) face(k, k);
      for (let k = 0; k < A.edges.length; k++) edge(k, k);
      if (smooth) o.shade = shaded(A, B, mate, null, null, (n) => n);
      return o;
    }
    const g = new Grid();
    const ia = new Int32Array(A.points.length / 3);
    const ib = new Int32Array(B.points.length / 3);
    for (let i = 0; i < ia.length; i++) {
      const [x, y, z] = [A.points[3 * i]!, A.points[3 * i + 1]!, A.points[3 * i + 2]!];
      const n = g.near(x, y, z, SAME);
      ia[i] = n >= 0 ? n : g.add(x, y, z);
    }
    for (let i = 0; i < ib.length; i++) {
      const p: [number, number, number] = [B.points[3 * i]!, B.points[3 * i + 1]!, B.points[3 * i + 2]!];
      const q = f ? point(f, ...p) : p;
      const n = g.near(...q, TOL);
      ib[i] = n >= 0 ? n : g.add(...q);
    }
    const take = <K>(m: Map<K, number | number[]>, k: K): number | undefined => {
      const v = m.get(k);
      if (typeof v !== 'object') {
        m.delete(k);
        return v;
      }
      const i = v.pop();
      if (!v.length) m.delete(k);
      return i;
    };
    const put = <K>(m: Map<K, number | number[]>, k: K, i: number): void => {
      const v = m.get(k);
      if (v === undefined) m.set(k, i);
      else if (typeof v === 'object') v.unshift(i);
      else m.set(k, [i, v]);
    };
    const F = new Map<string, number | number[]>();
    for (let k = 0; k < A.faces.length; k++) put(F, faceKey(A, k, ia), k);
    for (let k = 0; k < B.faces.length; k++) {
      const i = take(F, faceKey(B, k, ib));
      if (i === undefined) o.fb.push(k);
      else face(i, k);
    }
    for (const v of F.values()) for (const i of typeof v === 'object' ? v : [v]) o.fa.push(i);
    const n = g.size;
    const line = (e: SkpEntities, id: Int32Array, k: number): number => {
      const u = id[e.edges.a[k]!]!;
      const v = id[e.edges.b[k]!]!;
      return u < v ? u * n + v : v * n + u;
    };
    const E = new Map<number, number | number[]>();
    for (let k = 0; k < A.edges.length; k++) put(E, line(A, ia, k), k);
    for (let k = 0; k < B.edges.length; k++) {
      const i = take(E, line(B, ib, k));
      if (i === undefined) o.eb.push(k);
      else edge(i, k);
    }
    for (const v of E.values()) for (const i of typeof v === 'object' ? v : [v]) o.ea.push(i);
    if (smooth) o.shade = shaded(A, B, mate, ia, ib, (n) => (f ? ([0, 1, 2].map((r) => sign * (f[r]! * n[0] + f[4 + r]! * n[1] + f[8 + r]! * n[2])) as [number, number, number]) : n));
    return o;
  }

  /** 놓인 것끼리 짝짓기(차례는 파일 머리 글) */
  private match(A: Item[], B: Item[]): { pairs: [Item, Item][]; gone: Item[]; come: Item[] } {
    const pairs: [Item, Item][] = [];
    const ua = new Uint8Array(A.length);
    const ub = new Uint8Array(B.length);
    const join = (i: number, j: number): void => {
      ua[i] = ub[j] = 1;
      pairs.push([A[i]!, B[j]!]);
    };
    const kind = (x: Item): string => x.def.kind ?? 'component';
    const boxOf = (x: Item): Box | null => this.sideOf(x.def).box(x.def.entities);
    const kin = (x: Item, y: Item): boolean => {
      if (kind(x) !== kind(y)) return false;
      if (kind(x) === 'component') return this.key(x.def) === this.key(y.def);
      return near(x.m, y.m, boxOf(x)) || (!!x.inst.name && x.inst.name === y.inst.name) || (!!x.def.guid && x.def.guid === y.def.guid) || overlap(x.box, y.box) >= 0.5 || this.key(x.def) === this.key(y.def);
    };
    // 1. 영구 번호·GUID
    for (const id of [(i: SkpInstance) => (i.pid! > 0 ? i.pid : undefined), (i: SkpInstance) => i.guid || undefined]) {
      const m = new Map<number | string, number>();
      B.forEach((y, j) => {
        const k = id(y.inst);
        if (k !== undefined && !ub[j]) m.set(k, m.has(k) ? -1 : j);
      });
      const seen = new Map<number | string, number>();
      A.forEach((x, i) => {
        const k = id(x.inst);
        if (k !== undefined && !ua[i]) seen.set(k, seen.has(k) ? -1 : i);
      });
      for (const [k, i] of seen) {
        const j = m.get(k);
        if (i >= 0 && j !== undefined && j >= 0 && kin(A[i]!, B[j]!)) join(i, j);
      }
    }
    // 2. 같은 정의·같은 자리, 3의 앞부분: 같은 자리의 그룹
    const g = new Grid();
    for (const y of B) g.add(y.m[12]!, y.m[13]!, y.m[14]!);
    for (const same of [true, false])
      A.forEach((x, i) => {
        if (ua[i]) return;
        let hit = -1;
        let best = Infinity;
        g.each(x.m[12]!, x.m[13]!, x.m[14]!, 2 * TOL, (j, d) => {
          const y = B[j]!;
          if (ub[j] || kind(x) !== kind(y) || (!same && kind(x) !== 'group') || d > best || !near(x.m, y.m, boxOf(x))) return;
          if (same ? this.key(x.def) !== this.key(y.def) : x.def.name !== y.def.name && overlap(x.box, y.box) < 0.5) return;
          hit = j;
          best = d;
        });
        if (hit >= 0) join(i, hit);
      });
    // 2의 뒷부분: 같은 정의가 같은 상자를 차지한다(정의의 축만 바꿨거나 제자리에서 돌린 것)
    const h = new Grid();
    const mid = (x: Item): [number, number, number] => (x.box ? [0, 1, 2].map((k) => (x.box!.lo[k]! + x.box!.hi[k]!) / 2) : [NaN, NaN, NaN]) as [number, number, number];
    for (const y of B) h.add(...mid(y));
    A.forEach((x, i) => {
      if (ua[i] || !x.box) return;
      let hit = -1;
      h.each(...mid(x), 2 * TOL, (j) => {
        const b = B[j]!.box!;
        if (hit < 0 && !ub[j] && this.key(x.def) === this.key(B[j]!.def) && [0, 1, 2].every((k) => Math.abs(x.box!.lo[k]! - b.lo[k]!) <= 2 * TOL && Math.abs(x.box!.hi[k]! - b.hi[k]!) <= 2 * TOL)) hit = j;
      });
      if (hit >= 0) join(i, hit);
    });
    const left = (l: Item[], u: Uint8Array): number[] => l.map((_, i) => i).filter((i) => !u[i]);
    // 두 파일이 번호를 함께 쓰면, 번호가 있는데 짝을 못 찾은 것은 지운 것·새로 놓은 것이다
    const known = (x: Item): boolean => (this.ids && x.inst.pid! > 0) || (this.guids && !!x.inst.guid);
    // 3. 절반 넘게 겹치는 그룹(서로에게 가장 많이 겹치는 것)
    {
      const G = left(A, ua).filter((i) => kind(A[i]!) === 'group' && A[i]!.box && !known(A[i]!));
      const H = left(B, ub).filter((j) => kind(B[j]!) === 'group' && B[j]!.box && !known(B[j]!)).sort((p, q) => B[p]!.box!.lo[0] - B[q]!.box!.lo[0]);
      const top = new Map<number, [number, number]>();
      const back = new Map<number, [number, number]>();
      for (const i of G)
        for (const j of H) {
          if (B[j]!.box!.lo[0] > A[i]!.box!.hi[0]) break;
          const o = overlap(A[i]!.box, B[j]!.box);
          if (o < 0.5) continue;
          if (o > (top.get(i)?.[1] ?? 0)) top.set(i, [j, o]);
          if (o > (back.get(j)?.[1] ?? 0)) back.set(j, [i, o]);
        }
      for (const [i, [j]] of top) if (back.get(j)?.[0] === i) join(i, j);
    }
    // 4. 같은 정의가 남은 것
    const by = new Map<string, [number[], number[]]>();
    [A, B].forEach((l, s) =>
      left(l, s ? ub : ua).forEach((i) => {
        if (known(l[i]!)) return;
        const k = this.key(l[i]!.def);
        let e = by.get(k);
        if (!e) by.set(k, (e = [[], []]));
        e[s as 0 | 1].push(i);
      }),
    );
    for (const [p, q] of by.values()) {
      const names = [p, q].map((l, s) => {
        const m = new Map<string, number>();
        for (const i of l) {
          const n = (s ? B : A)[i]!.inst.name;
          if (n) m.set(n, m.has(n) ? -1 : i);
        }
        return m;
      });
      for (const [n, i] of names[0]!) {
        const j = names[1]!.get(n);
        if (i >= 0 && j !== undefined && j >= 0) join(i, j);
      }
      const x = p.filter((i) => !ua[i]);
      const y = q.filter((j) => !ub[j]);
      if (x.length === 1 && y.length === 1) join(x[0]!, y[0]!);
      else if (x.length === y.length && x.length > 1) {
        const t = invert(A[x[0]!]!.m);
        const [from, to] = [x.map((i) => A[i]!), y.map((k) => B[k]!)];
        const spots = new Grid();
        for (const k of to) spots.add(k.m[12]!, k.m[13]!, k.m[14]!);
        for (const j of y) {
          const all = t && this.carry(from, to, spots, mul4(B[j]!.m, t));
          if (!all) continue;
          all.forEach((k, i) => join(x[i]!, y[k]!));
          break;
        }
      }
    }
    return { pairs, gone: left(A, ua).map((i) => A[i]!), come: left(B, ub).map((j) => B[j]!) };
  }

  /** 변환 t로 A의 것이 모두 B의 것(같은 정의)에 하나씩 맞으면 그 차례, 아니면 null. g: B의 원점들 */
  private carry(A: Item[], B: Item[], g: Grid, t: M4): number[] | null {
    const used = new Uint8Array(B.length);
    const out: number[] = [];
    for (const x of A) {
      const m = mul4(t, x.m);
      let hit = -1;
      g.each(m[12]!, m[13]!, m[14]!, 2 * TOL, (j) => {
        if (hit < 0 && !used[j] && near(m, B[j]!.m, this.a.box(x.def.entities))) hit = j;
      });
      if (hit < 0) return null;
      used[hit] = 1;
      out.push(hit);
    }
    return out;
  }

  /** 두 묶음을 짝짓는다(정의 짝마다 한 번). ma·mb: 처음 만난 자리의 배치(축만 바뀐 정의를 알아보려고) */
  private pair(A: SkpEntities, B: SkpEntities, da: SkpDefinition | null, db: SkpDefinition | null, path: string[], ma: M4 | null, mb: M4 | null, whole: M4 | null = null): Pair {
    const key = `${da?.id ?? 'r'}|${db?.id ?? 'r'}`;
    const had = this.byKey.get(key);
    if (had) return had;
    const P: Pair = { A, B, da, db, f: null, own: null!, kids: [], gone: [], come: [], goneRow: [], comeRow: [], uses: 0, placed: 0, path, row: -1, dirty: false, notes: [] };
    this.byKey.set(key, P);
    this.pairs.push(P);
    const tryAt = (f: M4 | null): { own: Own; hit: ReturnType<Comparer['match']>; bad: number } => {
      const own = this.own(A, this.a, B, this.b, f);
      const kidsB = this.b.items(B).map((i) => (f ? { ...i, m: mul4(f, i.m), box: through(this.b.box(i.def.entities), mul4(f, i.m)) } : i));
      const hit = this.match(this.a.items(A), kidsB);
      return { own, hit, bad: own.fa.length + own.fb.length + own.ea.length + own.eb.length + hit.gone.length + hit.come.length + hit.pairs.filter(([x, y]) => !near(x.m, y.m, this.a.box(x.def.entities))).length };
    };
    let r = tryAt(whole);
    P.f = whole;
    // 축(원점)만 바꾼 정의: 놓인 것의 배치가 거꾸로 바뀌어 보이는 자리는 그대로다 — 그 틀에서 모두 맞으면 바뀐 것이 아니다
    if (r.bad && ma && mb && !near(ma, mb, this.a.box(A))) {
      const inv = invert(ma);
      const f = inv && mul4(inv, mb);
      const s = f && tryAt(f);
      if (s && !s.bad) {
        r = s;
        P.f = f;
      }
    }
    P.own = r.own;
    P.gone = r.hit.gone;
    P.come = r.hit.come;
    for (const [x, y] of r.hit.pairs.sort((p, q) => p[1].at - q[1].at)) {
      const inner = this.pair(x.def.entities, y.def.entities, x.def, y.def, [...path, y.inst.name || y.def.name], x.m, y.m);
      inner.uses++;
      P.kids.push({ a: x, b: y, pair: inner, row: -1, full: false });
    }
    return P;
  }

  run(): Pair {
    const whole = this.wholeMove();
    this.whole = whole;
    const back = whole && invert(whole);
    const root = this.pair(this.a.model.root, this.b.model.root, null, null, [], null, null, back);
    root.uses = 1;
    // 놓인 것 수: 윗짝을 모두 센 뒤 안쪽으로
    const need = new Map(this.pairs.map((p) => [p, p.uses]));
    root.placed = 1;
    const ready = [root];
    for (let p = ready.pop(); p; p = ready.pop())
      for (const k of p.kids) {
        k.pair.placed += p.placed;
        const n = need.get(k.pair)! - 1;
        need.set(k.pair, n);
        if (!n) ready.push(k.pair);
      }
    return root;
  }

  whole: M4 | null = null;

  /** 지금 문서에 놓인 것이 쓰는 재질 이름(쓰지 않는 재질의 색이 바뀐 것은 적지 않는다) */
  usedMats(): Set<string> {
    const out = new Set<string>();
    const seen = new Set<SkpEntities>();
    const visit = (e: SkpEntities): void => {
      if (seen.has(e)) return;
      seen.add(e);
      for (const l of [e.faces.front, e.faces.back]) for (let k = 0; k < l.length; k++) if (l[k] === l[k]) out.add(this.b.mat(l[k]));
      for (const i of this.b.items(e)) {
        out.add(this.b.mat(i.inst.material));
        visit(i.def.entities);
      }
    };
    visit(this.b.model.root);
    return out;
  }

  /**
   * 모형이 통째로 옮겨졌는지(원점을 바꿔 다시 보낸 파일). 제자리에 남은 것이 없고 절반 넘게 같은 변환으로 맞을 때만 — 그 밖은 하나씩 옮긴 것이다.
   * 제자리에도 맞는 것이 있는 되풀이 배열은 양쪽이 모두 맞을 때만
   */
  private wholeMove(): M4 | null {
    const A = this.a.items(this.a.model.root);
    const B = this.b.items(this.b.model.root);
    const ra = this.a.model.root;
    const rb = this.b.model.root;
    const loose = ra.faces.length + ra.edges.length > 0;
    // 그룹 밖 형상이 맞는지는 점부터 본다: 아닌 후보는 첫 점 몇 개에서 끝난다(면·모서리까지 견주기는 점이 모두 있을 때만)
    let spots: Grid | null = null;
    const ends = new Uint8Array(ra.points.length / 3);
    const fits = (t: M4 | null): boolean => {
      const inv = t && invert(t);
      if (t && !inv) return false;
      if (!spots) {
        spots = new Grid();
        for (let i = 0; i < rb.points.length; i += 3) spots.add(rb.points[i]!, rb.points[i + 1]!, rb.points[i + 2]!);
        for (const l of [ra.edges.a, ra.edges.b, ra.faces.vertex]) for (let i = 0; i < l.length; i++) ends[l[i]!] = 1;
      }
      for (let i = 0; i < ends.length; i++)
        if (ends[i] && spots.near(...point(t ?? IDENT, ra.points[3 * i]!, ra.points[3 * i + 1]!, ra.points[3 * i + 2]!), 2 * TOL) < 0) return false;
      const o = this.own(ra, this.a, rb, this.b, inv);
      return !(o.fa.length || o.ea.length);
    };
    if (loose && fits(null)) return null;
    const cand: M4[] = [];
    const from = (m: M4, n: M4): void => {
      const inv = invert(m);
      if (inv && cand.length < 64) cand.push(mul4(n, inv));
    };
    const pid = new Map(B.filter((y) => y.inst.pid! > 0).map((y) => [y.inst.pid!, y]));
    const pairs = this.ids ? A.flatMap((x) => (pid.has(x.inst.pid!) && this.key(x.def) === this.key(pid.get(x.inst.pid!)!.def) ? [[x, pid.get(x.inst.pid!)!] as const] : [])) : [];
    const keysA = A.map((x) => this.key(x.def));
    const byKey = new Map<string, Item[]>();
    for (const y of B) {
      const k = this.key(y.def);
      const l = byKey.get(k);
      if (l) l.push(y);
      else byKey.set(k, [y]);
    }
    if (pairs.length) for (const [x, y] of pairs) from(x.m, y.m);
    else {
      // 가장 드문 정의부터: 그 하나가 갈 수 있는 자리들이 후보다
      const order = A.map((_, i) => i).filter((i) => byKey.has(keysA[i]!)).sort((i, j) => byKey.get(keysA[i]!)!.length - byKey.get(keysA[j]!)!.length);
      for (const i of order.slice(0, 4)) for (const y of byKey.get(keysA[i]!)!) from(A[i]!.m, y.m);
    }
    if (loose && ra.points.length === rb.points.length) {
      // 그룹 밖 형상뿐인 모형: 첫 점이 아니라 상자 모서리끼리(점의 차례는 바뀔 수 있다)
      const own = (e: SkpEntities): Box | null => {
        let b: Box | null = null;
        for (let i = 0; i < e.points.length; i += 3) b = grow(b, e.points[i]!, e.points[i + 1]!, e.points[i + 2]!);
        return b;
      };
      const p = own(ra);
      const q = own(rb);
      if (p && q) cand.push(Float64Array.of(1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, q.lo[0] - p.lo[0], q.lo[1] - p.lo[1], q.lo[2] - p.lo[2], 1));
    }
    const box = this.a.box(ra);
    // 정의마다 놓인 자리(상자 가운데가 가는 곳)를 묶어 두고 이웃만 본다 — 같은 부품이 수천 개여도 후보마다 한 바퀴다
    const middle = (e: SkpEntities): [number, number, number] => {
      const b = this.a.box(e) ?? POINT;
      return [(b.lo[0] + b.hi[0]) / 2, (b.lo[1] + b.hi[1]) / 2, (b.lo[2] + b.hi[2]) / 2];
    };
    const placed = new Map<string, { c: [number, number, number]; g: Grid; list: Item[] }>();
    A.forEach((x, i) => {
      const list = byKey.get(keysA[i]!);
      if (!list || placed.has(keysA[i]!)) return;
      const c = middle(x.def.entities);
      const g = new Grid();
      for (const y of list) g.add(...point(y.m, ...c));
      placed.set(keysA[i]!, { c, g, list });
    });
    const count = (t: M4): number => {
      if (pairs.length) return pairs.filter(([x, y]) => near(mul4(t, x.m), y.m, this.a.box(x.def.entities))).length;
      let n = 0;
      A.forEach((x, i) => {
        const p = placed.get(keysA[i]!);
        if (!p) return;
        const m = mul4(t, x.m);
        let hit = false;
        p.g.each(...point(m, ...p.c), 3 * TOL, (j) => {
          hit ||= near(m, p.list[j]!.m, this.a.box(x.def.entities));
        });
        if (hit) n++;
      });
      return n;
    };
    const stay = count(IDENT);
    if (stay && (pairs.length || A.length !== B.length)) return null;
    const total = pairs.length || A.length;
    let best: M4 | null = null;
    let most = 0;
    for (const t of cand) {
      if (near(t, IDENT, box) || best === t) continue;
      const n = count(t) + (loose && fits(t) ? 1 : 0);
      if (n > most) {
        most = n;
        best = t;
      }
      if (n === total + (loose ? 1 : 0)) break;
    }
    if (!best) return null;
    const parts = total + (loose ? 1 : 0);
    if (parts > 1 ? most < 2 || 2 * most < parts : !loose || most < 1) return null;
    if (stay && most < parts) return null;
    return best;
  }
}

/** 배치의 차이 → 옮긴 거리·돌린 각·거울·크기(같으면 null) */
export function placing(a: M4, b: M4, box: Box | null): Pick<CmpRow, 'moved' | 'shift' | 'turn' | 'axis' | 'mirror' | 'size'> | null {
  if (near(a, b, box)) return null;
  const c = box ?? POINT;
  const out: ReturnType<typeof placing> = {};
  const mid = [0, 1, 2].map((k) => (c.lo[k]! + c.hi[k]!) / 2) as [number, number, number];
  const p = point(a, ...mid);
  const q = point(b, ...mid);
  const d = [0, 1, 2].map((k) => (q[k]! - p[k]!) * MM) as [number, number, number];
  const far = Math.hypot(...d);
  if (far > TOL * MM) {
    out.moved = far;
    out.shift = d;
  }
  const dim = [0, 1, 2].map((k) => c.hi[k]! - c.lo[k]!);
  const len = (m: M4, k: number): number => Math.hypot(m[4 * k]!, m[4 * k + 1]!, m[4 * k + 2]!);
  const la = [0, 1, 2].map((k) => len(a, k));
  const lb = [0, 1, 2].map((k) => len(b, k));
  if (dim.some((v, k) => Math.abs(la[k]! - lb[k]!) * v > TOL + 1e-6 * v)) out.size = [dim.map((v, k) => v * la[k]! * MM), dim.map((v, k) => v * lb[k]! * MM)];
  out.mirror = det3(a) < 0 !== det3(b) < 0;
  // 회전 R = Ub·Uaᵀ. 거울이면 정의의 한 축을 뒤집은 것 가운데 가장 적게 돌린 것으로 읽는다
  let best: number[] | null = null;
  for (const flip of out.mirror ? [0, 1, 2] : [-1]) {
    const R = new Array<number>(9).fill(0);
    for (let r = 0; r < 3; r++)
      for (let s = 0; s < 3; s++) for (let k = 0; k < 3; k++) R[3 * r + s]! += ((k === flip ? -1 : 1) * b[4 * k + r]! * a[4 * k + s]!) / (lb[k]! * la[k]! || 1);
    if (!best || R[0]! + R[4]! + R[8]! > best[0]! + best[4]! + best[8]! + 1e-9) best = R;
  }
  if (!out.mirror) delete out.mirror;
  const v = [best![7]! - best![5]!, best![2]! - best![6]!, best![3]! - best![1]!];
  const s = Math.hypot(...v);
  const turn = Math.atan2(s, best![0]! + best![4]! + best![8]! - 1);
  // 각은 상자 끝이 TOL 넘게 도는 것만(반올림한 행렬의 떨림은 각이 아니다)
  const reach = Math.hypot(...dim.map((x, k) => x * Math.max(la[k]!, lb[k]!))) / 2;
  if (turn * reach > TOL + 1e-6 * reach || (!reach && turn > 1e-6)) {
    let axis = v.map((x) => x / (s || 1));
    // 반 바퀴는 반대칭 칸이 0이라 축을 대각 칸에서
    if (s < 1e-6) axis = [0, 4, 8].map((k) => Math.sqrt(Math.max(0, (best![k]! + 1) / 2)));
    const k = [0, 1, 2].reduce((m, i) => (Math.abs(axis[i]!) > Math.abs(axis[m]!) ? i : m), 0);
    const along = Math.abs(axis[k]!) > 1 - 1e-6;
    out.turn = ((along && axis[k]! < 0 ? -1 : 1) * turn * 180) / Math.PI;
    out.axis = along ? 'XYZ'[k]! : '';
  }
  return out.moved || out.size || out.mirror || out.turn ? out : null;
}

function put6(g: F64, ...v: [number, number, number, number, number, number]): void {
  g.reserve(6);
  for (let i = 0; i < 6; i++) g.a[g.n++] = v[i]!;
}

/** 덧그림 쌓기 */
class Layer {
  readonly pos = new F64(1024);
  readonly idx = new U32(1024);
  readonly seg = new F64(1024);
  readonly tris: number[] = [];
  readonly segs: number[] = [];
  mark(row: number): void {
    if (this.tris[this.tris.length - 1] !== row) this.tris.push(this.idx.n / 3, row);
    if (this.segs[this.segs.length - 1] !== row) this.segs.push(this.seg.n / 6, row);
  }
  done(o: readonly number[], scale: number): CmpMesh {
    const f = (a: F64): Float32Array => {
      const r = new Float32Array(a.n);
      for (let i = 0; i < a.n; i++) r[i] = a.a[i]! * scale - o[i % 3]!;
      return r;
    };
    return { positions: f(this.pos), indices: this.idx.done(), edges: f(this.seg), tris: Uint32Array.from(this.tris), segs: Uint32Array.from(this.segs) };
  }
}

/** 두 모형을 견준다. b가 지금 문서다 */
export function compareModels(a: CmpSide, b: CmpSide): CmpResult {
  const c = new Comparer(a, b);
  const root = c.run();
  const rows: CmpRow[] = [];
  const A = c.a;
  const B = c.b;
  const add = (r: Omit<CmpRow, 'nodes'>): number => rows.push({ ...r, nodes: [] }) - 1;
  const kindOf = (d: SkpDefinition): CmpRow['kind'] => d.kind ?? 'component';
  // 이름만 바뀐 태그·재질은 놓인 것마다가 아니라 한 줄로 적는다
  const tags: Tally = new Map();
  const mats: Tally = new Map();
  for (const p of c.pairs) {
    for (const [u, m] of p.own.tagged) for (const [v, n] of m) tally(tags, u, v, n * p.placed);
    for (const [, u, v, x, y] of p.own.paint) for (const [f, t] of [[u, v], [x, y]] as const) if (f !== t) tally(mats, f, t, p.placed);
    for (const k of p.kids) {
      const [u, v] = [A.tag(k.a.inst.layer), B.tag(k.b.inst.layer)];
      const [x, y] = [A.mat(k.a.inst.material), B.mat(k.b.inst.material)];
      if (u !== v) tally(tags, u, v, p.placed);
      if (x !== y) tally(mats, x, y, p.placed);
    }
  }
  const tagTo = renames(tags, A.tagSet, B.tagSet);
  const matTo = renames(mats, new Set(A.mats.values()), new Set(B.mats.values()));
  const nowTag = (n: string): string => tagTo.get(n)?.[0] ?? n;
  const nowMat = (n: string): string => matTo.get(n)?.[0] ?? n;
  for (const [kind, bit, m] of [['tags', CMP.TAG, tagTo], ['mats', CMP.MATERIAL, matTo]] as const) for (const [from, [to, n]] of m) add({ what: bit | CMP.NAME, kind, name: '', def: '', path: [], placed: n, rename: [from, to] });
  /** 그 정의의 자기 형상이 달라졌는지(이름만 바뀐 재질·태그는 빼고) */
  const changed = (p: Pair): boolean => {
    const o = p.own;
    return o.fa.length + o.fb.length + o.ea.length + o.eb.length + o.flips + o.paint.length + o.tagged.size + drawnIn(o) > 0;
  };
  for (const p of c.pairs) {
    const o = p.own;
    if (matTo.size) o.paint = o.paint.filter(([, u, v, x, y]) => nowMat(u) !== v || nowMat(x) !== y);
    for (const [u, m] of o.tagged) if (m.has(nowTag(u))) o.tagged.delete(u);
  }
  const label = (i: Item): Pick<CmpRow, 'kind' | 'name' | 'def'> => ({ kind: kindOf(i.def), name: i.inst.name ?? '', def: i.def.name });

  /** 정의 자체가 달라진 것(모양·면 재질·면 태그·이름)을 줄에 적는다 */
  const inner = (p: Pair, r: Omit<CmpRow, 'nodes'>, ma = IDENT, mb = IDENT): void => {
    const o = p.own;
    if (o.fa.length || o.fb.length || o.ea.length || o.eb.length || o.flips) {
      r.what |= CMP.SHAPE;
      const area = (e: SkpEntities): number => {
        let s = 0;
        for (let k = 0; k < e.faces.length; k++) s += faceArea(e.points, e.faces, k, e.faces.normal.subarray(3 * k, 3 * k + 3));
        return s * MM * MM;
      };
      r.shape = { faces: [p.A.faces.length, p.B.faces.length], edges: [p.A.edges.length, p.B.edges.length], lost: [o.fa.length, o.ea.length], got: [o.fb.length, o.eb.length], area: [area(p.A), area(p.B)] };
      const v = [p.A, p.B].map((e) => solidInfo(e).volume);
      if (v[0] !== undefined && v[1] !== undefined) r.shape.volume = [v[0] * MM ** 3, v[1] * MM ** 3];
      if (o.flips) r.shape.flips = o.flips;
      // 모양이 바뀌며 차지하는 크기도 바뀌었으면 함께 적는다(놓인 배율까지)
      const dim = (b: Box | null, m: M4): number[] => [0, 1, 2].map((k) => (b ? (b.hi[k]! - b.lo[k]!) * Math.hypot(m[4 * k]!, m[4 * k + 1]!, m[4 * k + 2]!) * MM : 0));
      const [x, y] = [dim(A.box(p.A), ma), dim(B.box(p.B), mb)];
      if (!r.size && p.db && x.some((v, k) => Math.abs(v - y[k]!) > TOL * MM)) r.size = [x, y];
    }
    if (o.paint.length) {
      r.what |= CMP.MATERIAL;
      r.faces = o.paint.length;
      // 앞면이 그대로면 뒷면 재질
      const at = o.paint.map(([, u, v, x, y]) => (nowMat(u) !== v ? [u, v] : [x, y]) as [string, string]);
      if (!r.mat && at.every((q) => q[0] === at[0]![0] && q[1] === at[0]![1])) r.mat = at[0]!;
    }
    if (drawnIn(o) > o.shade.length) {
      r.what |= CMP.DRAWN;
      r.drawn = { faces: [o.off.faces.length, o.on.faces.length], edges: [o.off.edges.length, o.on.edges.length] };
    }
    if (o.shade.length) {
      r.what |= CMP.SHADE;
      r.shaded = o.shade.length;
    }
    if (o.tagged.size) {
      r.what |= CMP.TAG;
      r.tagged = [...o.tagged.values()].reduce((t, m) => t + [...m.values()].reduce((x, y) => x + y, 0), 0);
      const [u, m] = [...o.tagged][0]!;
      if (!r.tag && o.tagged.size === 1 && m.size === 1) r.tag = [u, [...m.keys()][0]!];
    }
    if (p.da && p.db && p.da.name !== p.db.name && kindOf(p.da) === 'component') {
      r.what |= CMP.NAME;
      r.rename ??= [p.da.name, p.db.name];
    }
  };

  if (c.whole) add({ what: CMP.MOVED, kind: 'whole', name: '', def: '', path: [], placed: 1, ...placing(IDENT, c.whole, A.box(A.model.root)) });
  let same = 0;
  for (const p of c.pairs) {
    if (p === root || p.uses > 1) {
      const r: Omit<CmpRow, 'nodes'> = { what: 0, kind: p.db ? kindOf(p.db) : 'loose', name: '', def: p.db?.name ?? '', path: [], placed: p.placed };
      inner(p, r);
      if (r.what) p.row = add(r);
    }
    p.gone.forEach((i) => p.goneRow.push(add({ what: CMP.REMOVED, ...label(i), path: p.path, placed: p.placed })));
    p.come.forEach((i) => p.comeRow.push(add({ what: CMP.ADDED, ...label(i), path: p.path, placed: p.placed })));
    for (const k of p.kids) {
      const { a: x, b: y } = k;
      const r: Omit<CmpRow, 'nodes'> = { what: 0, ...label(y), path: p.path, placed: p.placed };
      // 정의의 축만 바뀐 몫은 뺀다
      const f = k.pair.f && invert(k.pair.f);
      const d = placing(x.m, f ? mul4(y.m, f) : y.m, A.box(x.def.entities));
      if (d) {
        Object.assign(r, d);
        if (d.size) r.what |= CMP.SIZE;
        if (d.moved || d.turn || d.mirror) r.what |= CMP.MOVED;
      }
      const two = <K extends 'mat' | 'tag' | 'rename'>(key: K, bit: number, u: string, v: string): void => {
        if (u === v) return;
        r.what |= bit;
        r[key] = [u, v];
      };
      if (nowMat(A.mat(x.inst.material)) !== B.mat(y.inst.material)) two('mat', CMP.MATERIAL, A.mat(x.inst.material), B.mat(y.inst.material));
      if (nowTag(A.tag(x.inst.layer)) !== B.tag(y.inst.layer)) two('tag', CMP.TAG, A.tag(x.inst.layer), B.tag(y.inst.layer));
      two('rename', CMP.NAME, x.inst.name ?? '', y.inst.name ?? '');
      const hid = [x, y].map((i) => (i.inst.flags & FLAG_HIDDEN) !== 0) as [boolean, boolean];
      if (hid[0] !== hid[1]) {
        r.what |= CMP.HIDDEN;
        r.hidden = hid;
      }
      // 한 번만 놓인 정의는 놓인 것과 한 줄로
      k.full = r.what !== 0;
      if (k.pair.uses === 1) {
        inner(k.pair, r, x.m, y.m);
        if (r.tagged || r.what & CMP.NAME) k.full = true;
      }
      if (r.what) k.row = add(r);
      else if (!changed(k.pair)) same += p.placed;
    }
  }
  // 562차: 짝지은 묶음마다 그 안의 주석, 끝으로 장면
  const used = c.usedMats();
  const blind: CmpBlind = {};
  const look = (s: Side) => (n: SkpText | SkpDimension) => noteLook(s.model, n, (id) => s.tint(id));
  const sameMat = (x: number, y: number): boolean => nowMat(A.mat(x)) === B.mat(y) && used.has(B.mat(y));
  /** 글꼴·색·화살표·글을 놓는 법만 똑같이 바뀐 글·치수의 줄(모형의 글꼴을 한꺼번에 바꾸면 수백 줄이 되어 다른 줄을 묻는다) */
  const alike = new Map<string, number>();
  /** 켜진 단면을 견줄 때 두 파일에서 같은 단면 평면끼리 같은 번호 */
  const plane = new Map<SkpSectionPlane, number>();
  for (const p of c.pairs)
    for (const [x, y] of pairNotes(notesOf(p.A, null, look(A)), notesOf(p.B, p.f, look(B)), c.ids)) {
      if (x?.plane && y?.plane) {
        const n = plane.get(x.plane) ?? plane.get(y.plane) ?? plane.size;
        plane.set(x.plane, n).set(y.plane, n);
      }
      const t = noteRow(x, y, (l) => A.tag(l), (l) => B.tag(l), nowTag, sameMat, blind);
      if (!t) continue;
      const key = t.what & ~(CMP.FONT | CMP.COLOR | CMP.MARK | CMP.PLACE) || t.leader ? '' : JSON.stringify([t.kind, t.font, t.color, t.arrow, t.place]);
      const at = key ? alike.get(key) : undefined;
      if (at !== undefined) {
        const r = rows[at]!;
        if (!r.count) Object.assign(r, { name: '', path: [], count: r.placed, placed: 1 });
        r.count! += p.placed;
        p.notes.push({ a: x, b: y, row: at });
        continue;
      }
      const row = add({ ...t, path: p.path, placed: p.placed });
      if (key) alike.set(key, row);
      p.notes.push({ a: x, b: y, row });
    }
  const planes = [A, B].map((s) => (s.model.pages?.some((p) => p.sectionIds.length) ? s.planes() : null));
  /** 장면이 켠 단면들. 파일에 없거나 놓이지 않은 정의의 것은 화면처럼 뺀다. 짝 없는 것은 자기만의 번호 */
  const cutsOf = (p: SkpPage, k: 0 | 1): [number, string][] =>
    p.sectionIds.flatMap((pid) => {
      const s = planes[k]?.get(pid);
      if (!s) return [];
      if (!plane.has(s)) plane.set(s, plane.size);
      return [[plane.get(s)!, titleOf(s)] as [number, string]];
    });
  const missed = (k: keyof CmpBlind): void => void (blind[k] = (blind[k] ?? 0) + 1);
  for (const [x, y] of pairScenes(A.model.pages ?? [], B.model.pages ?? [], c.ids)) {
    const l = x && y ? pageLooks(x, y, a.styles, b.styles, [cutsOf(x, 0), cutsOf(y, 1)], root.f) : null;
    if (l) for (const k of ['shadow', 'axes', 'cut', 'style'] as const) if (l[k].blind) missed(k);
    const t = sceneRow(x, y, A.model, B.model, nowTag, root.f, l);
    if (t) add(t);
  }
  const st = modelStyle(A.model, a.styles, B.model, b.styles);
  if (st.blind) missed('style');
  if (st.looks.length) add({ what: CMP.STYLE, kind: 'style', name: B.model.rendering?.activeName ?? B.model.rendering?.styleName ?? '', def: '', path: [], placed: 1, looks: st.looks });
  for (const [name, y] of B.info) {
    const was = [...matTo].find(([, [n]]) => n === name)?.[0] ?? name;
    const x = A.info.get(was);
    if (!x || !used.has(name)) continue;
    const r: Omit<CmpRow, 'nodes'> = { what: CMP.MATERIAL, kind: 'mat', name, def: '', path: [], placed: 1 };
    const al = [x, y].map((i) => i.opacity ?? i.color[3] ?? 1) as [number, number];
    const col = [x, y].map((i) => hex(i.color)) as [string, string];
    const tex = [x, y].map((i) => (i.texture ? `${i.texture.file ?? ''} ${Math.round(i.texture.width * MM * 10) / 10} × ${Math.round(i.texture.height * MM * 10) / 10} mm`.trim() : '')) as [string, string];
    if (col[0] !== col[1]) r.color = col;
    if (Math.abs(al[0] - al[1]) > 0.002) r.alpha = al;
    if (tex[0] !== tex[1]) r.tex = tex;
    if (r.color || r.alpha || r.tex) add(r);
  }

  const drawn = draw(c, root, rows);
  const order = rows.map((_, i) => i);
  const late = ['text', 'dim', 'section', 'guide', 'style', 'scene'];
  const rank = (r: CmpRow): number => ['whole', 'tags', 'mats', 'mat'].indexOf(r.kind) + 1 || 20 * (late.indexOf(r.kind) + 1) + 5 + [CMP.ADDED, CMP.REMOVED, CMP.SHAPE, CMP.SIZE, CMP.MOVED, CMP.MATERIAL, CMP.TAG, CMP.NAME, CMP.HIDDEN, CMP.TEXT, CMP.VIEW, CMP.SHOW, CMP.FONT, CMP.COLOR, CMP.SHADOW, CMP.AXES, CMP.CUT, CMP.STYLE].findIndex((b) => r.what & b);
  order.sort((i, j) => rank(rows[i]!) - rank(rows[j]!) || i - j);
  const to = new Int32Array(rows.length).fill(-1);
  order.forEach((i, n) => (to[i] = n));
  for (const m of Object.values(drawn.layers)) for (const l of [m.tris, m.segs]) for (let i = 1; i < l.length; i += 2) l[i] = to[l[i]!]!;
  const total = (s: Side): number => {
    const memo = new Map<SkpEntities, number>();
    const n = (e: SkpEntities): number => {
      let v = memo.get(e);
      if (v === undefined) {
        memo.set(e, 0);
        v = s.items(e).reduce((t, i) => t + 1 + n(i.def.entities), 0);
        memo.set(e, v);
      }
      return v;
    };
    return n(s.model.root);
  };
  return {
    rows: order.map((i) => rows[i]!),
    same,
    count: [total(A), total(B)],
    units: [unitsFor(A.model.lengthUnit).label, unitsFor(B.model.lengthUnit).label],
    ids: c.ids,
    ...drawn,
    ...(A.model.damaged || B.model.damaged ? { damaged: true } : {}),
    ...(BLIND.some((k) => blind[k]) ? { blind } : {}),
  };
}

/** 줄마다 덧그림과 나무 노드·상자를 모은다(두 짝 나무를 놓인 자리마다 따라 내려간다 — 달라진 것이 없는 가지는 건너뛴다) */
function draw(c: Comparer, root: Pair, rows: CmpRow[]): Pick<CmpResult, 'origin' | 'layers' | 'hide'> {
  const A = c.a;
  const B = c.b;
  const u = unitsFor(B.model.lengthUnit).scale;
  const layers = Object.fromEntries(LAYERS.map((k) => [k, new Layer()])) as Record<CmpLayer, Layer>;
  const tree = modelTree(B.model, true);
  const hide: number[] = [];
  const boxes = new Map<number, Box>();
  const free = new Set<number>();
  const whole = through(B.box(B.model.root), IDENT, through(A.box(A.model.root), c.whole ?? IDENT));
  // 바뀐 면만 칠하는 줄(노드를 가리지 않는다)은 면을 바깥쪽으로 조금 띄워 같은 자리의 원래 면과 겹쳐 깜박이지 않게(빠진 면은 그 절반)
  const lift = whole ? 1e-4 * Math.hypot(...[0, 1, 2].map((k) => whole.hi[k]! - whole.lo[k]!)) : 0;

  const dirty = new Map<Pair, boolean>();
  const isDirty = (p: Pair): boolean => {
    let d = dirty.get(p);
    if (d === undefined) {
      dirty.set(p, false);
      d = p.row >= 0 || p.notes.length > 0 || p.goneRow.length > 0 || p.comeRow.length > 0 || p.kids.some((k) => k.row >= 0) || p.kids.some((k) => isDirty(k.pair));
      dirty.set(p, d);
    }
    return d;
  };
  const reach = (row: number, b: Box | null, m: M4): void => {
    const x = through(b, m, boxes.get(row) ?? null);
    if (x) boxes.set(row, x);
  };
  const faces = (e: SkpEntities, m: M4, L: Layer, list: Iterable<number>, off: number): void => {
    const flip = det3(m) < 0;
    for (const k of list) {
      if (e.faces.flags[k]! & FLAG_HIDDEN) continue;
      const at = L.pos.n;
      const tri = L.idx.n;
      if (!triangulateFace(e.points, e.faces, k, L.pos, L.idx)) continue;
      const P = L.pos.a;
      const n = [0, 1, 2].map((r) => m[r]! * e.faces.normal[3 * k]! + m[4 + r]! * e.faces.normal[3 * k + 1]! + m[8 + r]! * e.faces.normal[3 * k + 2]!);
      const l = Math.hypot(...n) || 1;
      for (let i = at; i < L.pos.n; i += 3) {
        const p = point(m, P[i]!, P[i + 1]!, P[i + 2]!);
        for (let r = 0; r < 3; r++) P[i + r] = p[r]! + (off * n[r]!) / l;
      }
      if (flip)
        for (let t = tri; t < L.idx.n; t += 3) {
          const x = L.idx.a[t + 1]!;
          L.idx.a[t + 1] = L.idx.a[t + 2]!;
          L.idx.a[t + 2] = x;
        }
    }
  };
  /** 선분 하나. dash: 점선 한 토막 길이(0 = 실선), run: 앞 모서리들이 쓴 길이 → 다음 모서리에 넘길 길이 */
  const stroke = (L: Layer, p: readonly number[], q: readonly number[], dash: number, run = 0): number => {
    if (!dash) {
      put6(L.seg, p[0]!, p[1]!, p[2]!, q[0]!, q[1]!, q[2]!);
      return 0;
    }
    const d = [0, 1, 2].map((c) => q[c]! - p[c]!);
    const len = Math.hypot(...d);
    // 긴 모서리는 토막에서 시작해 토막으로 끝나게(홀수 칸), 짧은 모서리(곡선)는 앞 모서리에 이어 센다
    const long = len > 3 * dash;
    const step = long ? len / (2 * Math.round(len / dash / 2) + 1) : dash;
    const from = long ? 0 : run;
    for (let n = Math.floor(from / step); n * step < from + len - 1e-9 * step; n++) {
      if (n % 2) continue;
      const s = Math.max(0, n * step - from) / (len || 1);
      const t = Math.min(len, (n + 1) * step - from) / (len || 1);
      put6(L.seg, p[0]! + d[0]! * s, p[1]! + d[1]! * s, p[2]! + d[2]! * s, p[0]! + d[0]! * t, p[1]! + d[1]! * t, p[2]! + d[2]! * t);
    }
    return long ? 0 : run + len;
  };
  const lines = (e: SkpEntities, m: M4, L: Layer, list: Iterable<number>, dash: number): void => {
    let run = 0;
    for (const k of list) {
      if (e.edges.flags[k]! & (FLAG_HIDDEN | FLAG_SOFT_SMOOTH)) continue;
      const i = 3 * e.edges.a[k]!;
      const j = 3 * e.edges.b[k]!;
      run = stroke(L, point(m, e.points[i]!, e.points[i + 1]!, e.points[i + 2]!), point(m, e.points[j]!, e.points[j + 1]!, e.points[j + 2]!), dash, run);
    }
  };
  const span = (n: number): number[] => Array.from({ length: n }, (_, i) => i);
  const dashOf = (b: Box | null, m: M4): number => {
    const w = through(b, m);
    return w ? Math.hypot(...[0, 1, 2].map((k) => w.hi[k]! - w.lo[k]!)) / 40 : 0;
  };
  const shown = (s: Side, i: Item): boolean => !(i.inst.flags & FLAG_HIDDEN) && !s.off.has(s.tag(i.inst.layer));

  /** 놓인 것 통째로(안쪽까지) */
  const all = (s: Side, i: Item, m: M4, layer: CmpLayer, row: number, on: boolean, dash: number, deep = 0): void => {
    if (deep > 64) return;
    on &&= shown(s, i);
    const L = layers[on ? layer : 'off'];
    L.mark(row);
    const e = i.def.entities;
    if (on && layer !== 'old') faces(e, m, L, span(e.faces.length), 0);
    lines(e, m, L, span(e.edges.length), dash);
    for (const k of s.items(e)) all(s, k, mul4(m, k.m), layer, row, on, dash, deep + 1);
  };

  /** wa·wb: 두 짝의 자기 좌표 → 세계(지금 문서) 인치. tint: 이 가지를 통째로 바뀐 것(그 줄)으로 칠한다(-1 = 아님) */
  const walk = (p: Pair, wa: M4, wb: M4, node: number, row: number, tint: number, on: boolean): void => {
    const o = p.own;
    const mine = p.row >= 0 ? p.row : row;
    if (p.row >= 0 && p.db && tint < 0 && rows[p.row]!.what & (CMP.TAG | CMP.NAME)) {
      tint = p.row;
      if (on && node >= 0) hide.push(node);
    }
    if (mine >= 0 && (o.fa.length || o.fb.length || o.ea.length || o.eb.length || o.paint.length || o.flips || drawnIn(o))) {
      const d = dashOf(A.box(p.A), wa);
      const put = (name: CmpLayer): Layer => {
        const L = layers[on ? name : 'off'];
        L.mark(mine);
        return L;
      };
      // 572차: 보이게 된 것은 더해진 것처럼, 안 보이게 된 것은 빠진 것처럼 그린다
      if (o.fb.length || o.eb.length || o.on.faces.length || o.on.edges.length) {
        const L = put('add');
        if (on) faces(p.B, wb, L, [...new Set([...o.fb, ...o.on.faces])], tint < 0 ? lift : 0);
        lines(p.B, wb, L, [...new Set([...o.eb, ...o.on.edges])], 0);
      }
      if (o.fa.length || o.ea.length || o.off.faces.length || o.off.edges.length) {
        const L = put('rem');
        if (on) faces(p.A, wa, L, [...new Set([...o.fa, ...o.off.faces])], lift / 2);
        lines(p.A, wa, L, [...new Set([...o.ea, ...o.off.edges])], d);
      }
      if ((o.paint.length || o.shade.length) && tint < 0 && on) faces(p.B, wb, put('chg'), [...new Set([...o.paint.map((x) => x[0]), ...o.shade])], lift);
    }
    if (p.row >= 0) {
      if (node >= 0) rows[p.row]!.nodes.push(node);
      // 그룹 밖 형상·한 정의의 자기 형상은 바뀐 것만큼만(짝 없는 면·모서리가 없으면 정의 전체)
      reach(p.row, p.db ? B.box(p.B) : looseBox(p), p.db ? wb : IDENT);
    }
    if (tint >= 0) {
      const L = layers[on ? 'chg' : 'off'];
      L.mark(tint);
      const fresh = new Set([...o.fb, ...o.on.faces]);
      if (on) faces(p.B, wb, L, span(p.B.faces.length).filter((k) => !fresh.has(k)), 0);
      const freshE = new Set([...o.eb, ...o.on.edges]);
      lines(p.B, wb, L, span(p.B.edges.length).filter((k) => !freshE.has(k)), 0);
    }
    for (const { a: x, b: y, row: k } of p.notes) {
      if (node >= 0) rows[k]!.nodes.push(node);
      else if (rows[k]!.count) free.add(k);
      for (const [n, side, m, e] of [[x, A, wa, p.A], [y, B, wb, p.B]] as const) {
        if (!n) continue;
        const see = on && !(n.flags & FLAG_HIDDEN) && !side.off.has(side.tag(n.layer));
        // 놓인 자리(묶은 줄이면 그 글들)가 모두 숨었을 때만 숨은 것이다
        if (n === y || !y) rows[k]!.off = rows[k]!.off !== false && !see;
        const name = !y ? 'rem' : !x ? 'add' : n === y ? 'chg' : 'old';
        const L = layers[see ? name : 'off'];
        L.mark(k);
        const b = side.box(e) ?? POINT;
        // 자기 좌표(짝짓느라 옮기지 않은 것)로 그린다
        for (const [u, v] of noteLines(n, b)) {
          const [p1, p2] = [point(m, ...u), point(m, ...v)];
          // 빠진 것과 앞 자리는 형상처럼 점선
          stroke(L, p1, p2, name === 'rem' || name === 'old' ? dashOf(b, m) : 0);
          boxes.set(k, grow(grow(boxes.get(k) ?? null, ...p1), ...p2));
        }
      }
    }
    p.gone.forEach((i, n) => {
      const m = mul4(wa, i.m);
      const b = A.box(i.def.entities);
      all(A, i, m, 'rem', p.goneRow[n]!, on, dashOf(b, m));
      reach(p.goneRow[n]!, b, m);
    });
    const childNode = (i: Item): number => {
      const n = (node < 0 ? (p === root ? 0 : -1) : tree.firstChild[node]!) + i.at;
      const ok = p === root ? n < tree.rootCount : node >= 0 && tree.firstChild[node]! >= 0 && i.at < tree.childCount[node]!;
      return ok && tree.inst[n] === i.inst ? n : -1;
    };
    p.come.forEach((i, n) => {
      const r = p.comeRow[n]!;
      const m = mul4(wb, unit(i.inst.matrix));
      const b = B.box(i.def.entities);
      const at = childNode(i);
      if (at >= 0) {
        rows[r]!.nodes.push(at);
        if (on && shown(B, i)) hide.push(at);
      }
      all(B, i, m, 'add', r, on, 0);
      reach(r, b, m);
    });
    for (const k of p.kids) {
      if (k.row < 0 && tint < 0 && !isDirty(k.pair)) continue;
      const ma = mul4(wa, k.a.m);
      const mb = mul4(wb, unit(k.b.inst.matrix));
      const at = childNode(k.b);
      const see = on && shown(B, k.b);
      let t = tint;
      if (k.row >= 0) {
        const r = rows[k.row]!;
        // 모양·면 재질만 바뀐 것은 그 면만, 그 밖(옮김·크기·재질·태그·이름)은 놓인 것 통째로 칠한다
        if (k.full) {
          t = k.row;
          if (see && at >= 0 && tint < 0) hide.push(at);
          if (r.what & (CMP.MOVED | CMP.SIZE)) all(A, k.a, ma, 'old', k.row, on, dashOf(A.box(k.a.def.entities), ma));
        }
        if (at >= 0) r.nodes.push(at);
        reach(k.row, B.box(k.b.def.entities), mb);
        if (r.what & (CMP.MOVED | CMP.SIZE | CMP.SHAPE)) reach(k.row, A.box(k.a.def.entities), ma);
        if (!see) r.off = true;
      }
      walk(k.pair, ma, mb, at, k.row, t, see);
    }
  };
  /** 그룹 밖 형상에서 바뀐 것의 상자(세계) */
  const looseBox = (p: Pair): Box | null => {
    let b: Box | null = null;
    const of = (e: SkpEntities, m: M4, fs: number[], es: number[]): void => {
      const v = (i: number): void => void (b = grow(b, ...point(m, e.points[3 * i]!, e.points[3 * i + 1]!, e.points[3 * i + 2]!)));
      for (const k of fs) for (let q = e.faces.cornerStart[e.faces.loopStart[k]!]!; q < e.faces.cornerStart[e.faces.loopStart[k + 1]!]!; q++) v(e.faces.vertex[q]!);
      for (const k of es) {
        v(e.edges.a[k]!);
        v(e.edges.b[k]!);
      }
    };
    const { own: o } = p;
    of(p.A, c.whole ?? IDENT, [...o.fa, ...o.off.faces], [...o.ea, ...o.off.edges]);
    of(p.B, IDENT, [...o.fb, ...o.on.faces, ...o.paint.map((x) => x[0]), ...o.shade], [...o.eb, ...o.on.edges]);
    return b ?? B.box(p.B);
  };
  walk(root, c.whole ?? IDENT, IDENT, -1, -1, -1, true);
  // 묶은 줄: 그룹 밖의 글이 하나라도 있으면 그룹을 모두 숨겨도 남는다
  rows.forEach((r, i) => r.count && (r.nodes = free.has(i) ? [] : [...new Set(r.nodes)]));

  if (whole) rows.forEach((r) => r.kind === 'whole' && (r.box = { min: whole.lo.map((v) => v * u) as [number, number, number], max: whole.hi.map((v) => v * u) as [number, number, number] }));
  for (const [i, b] of boxes) rows[i]!.box = { min: b.lo.map((v) => v * u) as [number, number, number], max: b.hi.map((v) => v * u) as [number, number, number] };
  const home = B.box(B.model.root) ?? whole;
  const origin = (home ? [0, 1, 2].map((k) => Math.round(((home.lo[k]! + home.hi[k]!) / 2) * u)) : [0, 0, 0]) as [number, number, number];
  return { origin, layers: Object.fromEntries(LAYERS.map((k) => [k, layers[k].done(origin, u)])) as Record<CmpLayer, CmpMesh>, hide };
}
